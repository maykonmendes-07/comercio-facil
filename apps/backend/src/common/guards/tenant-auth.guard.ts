import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Registro de tokens e sessões revogadas em tempo de execução (IAM).
 * Invalida imediatamente tokens emitidos antes da redefinição de credenciais ou desativação.
 */
export class TokenRevocationRegistry {
  private static readonly revokedUsers = new Map<string, number>();

  static revokeUserSessions(userId: string) {
    this.revokedUsers.set(userId, Math.floor(Date.now() / 1000));
  }

  static isRevoked(userId: string, tokenIat?: number): boolean {
    const revokedAt = this.revokedUsers.get(userId);
    if (!revokedAt) return false;
    if (!tokenIat || tokenIat <= revokedAt) {
      return true;
    }
    return false;
  }

  static clear() {
    this.revokedUsers.clear();
  }
}

/**
 * Erro específico para sessões revogadas (usuário desativado/excluído).
 * Mantém status 401 para que o frontend encerre a sessão imediatamente.
 */
export class AccessRevokedException extends UnauthorizedException {
  constructor(message: string) {
    super({ statusCode: 401, error: 'ACCESS_REVOKED', message });
  }
}

@Injectable()
export class TenantAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // REGRA DE SEGURANÇA 17: Bloquear tentativas de injetar tenantId via query param ou body
    if (request.query && request.query.tenantId) {
      throw new ForbiddenException(
        'Violação de segurança Multi-Tenant: Proibido fornecer tenantId via query string.',
      );
    }
    if (request.body && typeof request.body === 'object' && 'tenantId' in request.body) {
      throw new ForbiddenException(
        'Violação de segurança Multi-Tenant: Proibido fornecer tenantId no payload da requisição.',
      );
    }

    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autenticação ausente ou inválido.');
    }

    const token = authHeader.split(' ')[1];

    try {
      const payload = await this.jwtService.verifyAsync(token);

      if (!payload.tenantId || !payload.userId) {
        throw new UnauthorizedException('Payload do token inválido: tenantId e userId são obrigatórios.');
      }

      // Verificação de sessões revogadas (IAM - Prompt 10)
      if (TokenRevocationRegistry.isRevoked(payload.userId, payload.iat)) {
        throw new AccessRevokedException(
          'Sessão revogada após alteração de credenciais ou desativação. Faça login novamente.',
        );
      }

      // Validação em tempo real no banco: usuário desativado ou excluído perde o acesso imediatamente
      const role = await this.validateAccessInDatabase(payload);

      // Bloqueio rigoroso: apenas DEV pode alternar estabelecimentos via cabeçalho
      if (role !== 'DEV' && request.headers['x-tenant-id']) {
        throw new ForbiddenException(
          'Violação de segurança Multi-Tenant: Usuários não-DEV não possuem permissão para alternar estabelecimentos.',
        );
      }

      // Injeta os dados estritamente a partir do JWT autenticado e validado no banco
      request.tenantId = (role === 'DEV' && request.headers['x-tenant-id'])
        ? String(request.headers['x-tenant-id'])
        : payload.tenantId;

      request.user = {
        userId: payload.userId,
        tenantId: request.tenantId,
        role: role || 'OPERATOR',
        email: payload.email,
        name: payload.name,
      };

      // Validação de RBAC com árvore hierárquica de permissões
      const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);

      if (requiredRoles && requiredRoles.length > 0) {
        const userRole = request.user.role;
        const isAuthorized = this.checkRoleHierarchy(userRole, requiredRoles);

        if (!isAuthorized) {
          throw new ForbiddenException(
            `Acesso negado: Perfil ${userRole} não possui privilégios para esta operação. Perfis autorizados: ${requiredRoles.join(', ')}.`,
          );
        }
      }

      return true;
    } catch (err) {
      if (err instanceof ForbiddenException || err instanceof AccessRevokedException) {
        throw err;
      }
      throw new UnauthorizedException('Token inválido ou expirado.');
    }
  }

  /**
   * Confere no PostgreSQL se o usuário ainda existe, está ativo e mantém vínculo
   * com um comércio ativo. Retorna o perfil atual vindo do banco.
   */
  private async validateAccessInDatabase(payload: any): Promise<string> {
    if (!this.prisma) {
      return payload.role;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        email: true,
        isActive: true,
        memberships: {
          select: { tenantId: true, role: true, tenant: { select: { isActive: true, status: true } } },
        },
      },
    });

    if (!user) {
      throw new AccessRevokedException('Seu usuário foi excluído. O acesso ao sistema foi encerrado.');
    }

    if (!user.isActive) {
      throw new AccessRevokedException('Seu usuário foi desativado. O acesso ao sistema foi encerrado.');
    }

    const configuredDevEmail = process.env.DEV_EMAIL?.toLowerCase().trim();
    const isPlatformDev =
      (!!configuredDevEmail && user.email === configuredDevEmail) ||
      user.memberships.some((m) => m.role === 'DEV');

    if (isPlatformDev) {
      return 'DEV';
    }

    const membership = user.memberships.find((m) => m.tenantId === payload.tenantId);

    if (!membership) {
      throw new AccessRevokedException('Seu vínculo com o comércio foi removido. O acesso foi encerrado.');
    }

    if (membership.role !== 'DEV') {
      const tenantStatus = (membership.tenant as any)?.status;
      if (!membership.tenant?.isActive || tenantStatus === 'SUSPENDED' || tenantStatus === 'DEACTIVATED') {
        if (tenantStatus === 'SUSPENDED') {
          throw new AccessRevokedException('O comércio vinculado ao seu usuário está suspenso.');
        }
        throw new AccessRevokedException('O comércio vinculado ao seu usuário foi desativado.');
      }
    }

    return membership.role;
  }

  /**
   * Valida hierarquia de perfis:
   * 1. DEV: Acesso total a todas as rotas e sistemas.
   * 2. GERENCIADOR / OWNER: Acesso às rotas gerenciais e também às operacionais (caixa).
   * 3. CAIXA / OPERATOR: Acesso estritamente restrito às rotas de frente de caixa e vendas.
   */
  private checkRoleHierarchy(userRole: string, requiredRoles: string[]): boolean {
    if (userRole === 'DEV') {
      return true;
    }

    return requiredRoles.some((required) => {
      if (required === userRole) {
        return true;
      }

      // Equivalência entre GERENCIADOR e OWNER
      if (
        (required === 'GERENCIADOR' || required === 'OWNER') &&
        (userRole === 'GERENCIADOR' || userRole === 'OWNER')
      ) {
        return true;
      }

      // Equivalência entre CAIXA e OPERATOR
      if (
        (required === 'CAIXA' || required === 'OPERATOR') &&
        (userRole === 'CAIXA' || userRole === 'OPERATOR')
      ) {
        return true;
      }

      // GERENCIADOR / OWNER herda permissões de CAIXA / OPERATOR
      if (
        (required === 'CAIXA' || required === 'OPERATOR') &&
        (userRole === 'GERENCIADOR' || userRole === 'OWNER')
      ) {
        return true;
      }

      return false;
    });
  }
}
