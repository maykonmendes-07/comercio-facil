import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterTenantDto } from './dto/register-tenant.dto';
import { UserRole } from '../../common/decorators/roles.decorator';

export interface JwtAuthPayload {
  sub: string;
  userId: string;
  tenantId: string;
  role: UserRole;
  email: string;
  name: string;
}

@Injectable()
export class AuthService {
  // Controle de tentativas consecutivas de login para mitigação de força bruta (Prompt 11)
  // Mapa de controle de tentativas de login (em memória)
  private readonly failedLogins = new Map<string, { attempts: number; lockUntil?: number }>();
  private readonly MAX_FAILED_ATTEMPTS = 5;
  private readonly LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutos

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Registra falha de autenticação e aplica lockout se o limite for atingido
   */
  private handleFailedAttempt(email: string) {
    const record = this.failedLogins.get(email) || { attempts: 0 };
    const newAttempts = record.attempts + 1;

    if (newAttempts >= this.MAX_FAILED_ATTEMPTS) {
      this.failedLogins.set(email, {
        attempts: newAttempts,
        lockUntil: Date.now() + this.LOCKOUT_DURATION_MS,
      });
      throw new UnauthorizedException(
        'Limite de tentativas de login excedido. Conta temporariamente bloqueada por 15 minutos por segurança.',
      );
    }

    this.failedLogins.set(email, { attempts: newAttempts });
    throw new UnauthorizedException('Credenciais inválidas.');
  }

  /**
   * Autentica usuário e gera JWT com isolamento estrito de tenantId
   */
  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();

    // 1. Verificação de bloqueio por força bruta (Prompt 11)
    const failedRecord = this.failedLogins.get(normalizedEmail);
    if (failedRecord?.lockUntil) {
      if (Date.now() < failedRecord.lockUntil) {
        const remainingMinutes = Math.ceil((failedRecord.lockUntil - Date.now()) / 60000);
        throw new UnauthorizedException(
          `Conta temporariamente bloqueada por excesso de tentativas. Tente novamente em ${remainingMinutes} minuto(s).`,
        );
      } else {
        // Bloqueio expirado
        this.failedLogins.delete(normalizedEmail);
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        memberships: {
          include: {
            tenant: true,
          },
        },
      },
    });

    if (!user) {
      this.handleFailedAttempt(normalizedEmail);
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user!.passwordHash);
    if (!isPasswordValid) {
      this.handleFailedAttempt(normalizedEmail);
    }

    if (!user!.isActive) {
      throw new UnauthorizedException('Usuário desativado. Procure o responsável pelo seu acesso.');
    }

    // Sucesso na autenticação: limpa tentativas falhas registradas
    this.failedLogins.delete(normalizedEmail);

    // DEV é perfil de plataforma: não depende de vínculo com um comércio específico
    const configuredDevEmail = process.env.DEV_EMAIL?.toLowerCase().trim();
    const isPlatformDev =
      user.memberships.some((m) => m.role === 'DEV') ||
      (!!configuredDevEmail && user.email === configuredDevEmail);

    const activeMembership = isPlatformDev
      ? (user.memberships.find((m) => m.role === 'DEV') ?? user.memberships.find((m) => m.tenant && m.tenant.isActive))
      : user.memberships.find((m) => m.tenant && m.tenant.isActive);

    if (!activeMembership && !isPlatformDev) {
      throw new UnauthorizedException('Usuário não possui vínculo ativo com nenhum estabelecimento.');
    }

    const effectiveRole = isPlatformDev ? 'DEV' : activeMembership!.role;
    const effectiveTenantId = activeMembership?.tenantId ?? 'global-dev';

    const payload: JwtAuthPayload = {
      sub: user.id,
      userId: user.id,
      tenantId: effectiveTenantId,
      role: effectiveRole,
      email: user.email,
      name: user.name,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
      },
      tenant: {
        id: activeMembership?.tenant?.id ?? 'global-dev',
        name: activeMembership?.tenant?.name ?? 'Administração Global',
        slug: activeMembership?.tenant?.slug ?? 'plataforma-dev',
      },
    };
  }

  /**
   * Cadastra novo estabelecimento comercial (Tenant) e seu primeiro OWNER
   */
  async registerTenant(dto: RegisterTenantDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    if (existingUser) {
      throw new ConflictException('Já existe um usuário cadastrado com este e-mail.');
    }

    const existingSlug = await this.prisma.tenant.findUnique({
      where: { slug: dto.slug.toLowerCase().trim() },
    });

    if (existingSlug) {
      throw new ConflictException('Este identificador (slug) de loja já está em uso.');
    }

    // Diretriz 17: Criptografia de senhas com bcrypt (salt factor 12)
    const passwordHash = await bcrypt.hash(dto.password, 12);

    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: dto.tenantName,
          tradeName: dto.tradeName || dto.tenantName,
          slug: dto.slug.toLowerCase().trim(),
        },
      });

      const user = await tx.user.create({
        data: {
          name: dto.userName,
          email: dto.email.toLowerCase().trim(),
          passwordHash,
        },
      });

      const membership = await tx.membership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role: 'OWNER',
        },
      });

      // Vincula automaticamente o usuário DEV Master configurado (se já existir no banco) ao novo estabelecimento
      const configuredDevEmail = process.env.DEV_EMAIL?.toLowerCase().trim();
      if (configuredDevEmail) {
        try {
          const devUser = await tx.user.findUnique({ where: { email: configuredDevEmail } });
          if (devUser) {
            if (tx.membership?.upsert) {
              await tx.membership.upsert({
                where: {
                  tenantId_userId: {
                    tenantId: tenant.id,
                    userId: devUser.id,
                  },
                },
                update: { role: 'DEV' },
                create: {
                  tenantId: tenant.id,
                  userId: devUser.id,
                  role: 'DEV',
                },
              });
            } else if (tx.membership?.create) {
              await tx.membership.create({
                data: {
                  tenantId: tenant.id,
                  userId: devUser.id,
                  role: 'DEV',
                },
              });
            }
          }
        } catch {
          // Tolerância para mocks ou vínculos prévios
        }
      }

      const payload: JwtAuthPayload = {
        sub: user.id,
        userId: user.id,
        tenantId: tenant.id,
        role: membership.role,
        email: user.email,
        name: user.name,
      };

      const accessToken = await this.jwtService.signAsync(payload);

      return {
        accessToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: membership.role,
        },
        tenant: {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
        },
      };
    });
  }

  /**
   * Valida o token JWT e retorna o payload autenticado
   */
  async verifyToken(token: string): Promise<JwtAuthPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtAuthPayload>(token);
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado.');
    }
  }
}
