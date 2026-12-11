import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCashierDto } from './dto/create-cashier.dto';
import { CreateManagerDto } from './dto/create-manager.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuditService } from '../audit/audit.service';
import * as bcrypt from 'bcryptjs';
import { EventsService } from '../events/events.service';
import { TokenRevocationRegistry } from '../../common/guards/tenant-auth.guard';

@Injectable()
export class UsersService implements OnApplicationBootstrap {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly eventsService?: EventsService,
  ) {}

  async onApplicationBootstrap() {
    if (process.env.NODE_ENV !== 'test' && process.env.DEV_EMAIL) {
      try {
        await this.ensureMasterDevAndLinkAllTenants();
      } catch (err) {
        console.warn('Erro ao sincronizar vínculos do usuário DEV master:', (err as Error).message);
      }
    }
  }

  /**
   * Garante que o usuário DEV master configurado via DEV_EMAIL exista (quando DEV_PASSWORD
   * for informada ou usuário já existir) e esteja vinculado com papel 'DEV' a todos os comércios.
   */
  async ensureMasterDevAndLinkAllTenants(masterEmail?: string, masterPassword?: string) {
    const email = (masterEmail ?? process.env.DEV_EMAIL)?.toLowerCase().trim();
    if (!email) {
      return null;
    }

    let devUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!devUser) {
      const rawPassword = masterPassword ?? process.env.DEV_PASSWORD;
      if (!rawPassword) {
        return null;
      }
      const passwordHash = await bcrypt.hash(rawPassword, 12);
      devUser = await this.prisma.user.create({
        data: {
          name: 'Administrador DEV',
          email,
          passwordHash,
          isActive: true,
        },
      });
    }

    const tenants = await this.prisma.tenant.findMany({
      select: { id: true },
    });

    for (const t of tenants) {
      await this.prisma.membership.upsert({
        where: {
          tenantId_userId: {
            tenantId: t.id,
            userId: devUser.id,
          },
        },
        update: { role: 'DEV' },
        create: {
          tenantId: t.id,
          userId: devUser.id,
          role: 'DEV',
        },
      });
    }

    return devUser;
  }

  /**
   * Lista usuários da equipe:
   * - Gerenciador/Owner: Apenas usuários do seu próprio comércio
   * - Dev: Todos os usuários da plataforma (ou filtrado)
   */
  async findTeamMembers(tenantId: string, isDev = false) {
    if (isDev) {
      return this.prisma.user.findMany({
        where: { memberships: { some: {} } },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          createdAt: true,
          memberships: {
            select: {
              role: true,
              tenant: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    const memberships = await this.prisma.membership.findMany({
      where: { tenantId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const userIds = memberships.map((m) => m.user.id);
    let activeSessions: any[] = [];
    if (this.prisma.cashSession?.findMany) {
      activeSessions = await this.prisma.cashSession.findMany({
        where: {
          tenantId,
          operatorId: { in: userIds },
          status: 'OPEN',
        },
        select: {
          id: true,
          operatorId: true,
          openedAt: true,
          initialFloat: true,
          expectedCash: true,
        },
      });
    }

    const sessionMap = new Map(activeSessions.map((s: any) => [s.operatorId, s]));

    return memberships.map((m) => {
      const active = sessionMap.get(m.user.id);
      return {
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        role: m.role,
        isActive: m.user.isActive,
        createdAt: m.user.createdAt,
        activeSession: active
          ? {
              id: active.id,
              openedAt: active.openedAt,
              initialFloat: active.initialFloat ? active.initialFloat.toString() : '0.00',
              expectedCash: active.expectedCash ? active.expectedCash.toString() : '0.00',
            }
          : null,
      };
    });
  }

  /**
   * DEV: Cadastra um novo usuário Gerenciador para um comércio
   */
  async createManager(dto: CreateManagerDto) {
    const email = dto.email.toLowerCase().trim();

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: dto.tenantId },
    });

    if (!tenant) {
      throw new NotFoundException(`Comércio de ID "${dto.tenantId}" não encontrado.`);
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    let user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (user) {
      const existingMembership = await this.prisma.membership.findUnique({
        where: {
          tenantId_userId: {
            tenantId: dto.tenantId,
            userId: user.id,
          },
        },
      });

      if (existingMembership) {
        throw new ConflictException('Este usuário já possui vínculo com este comércio.');
      }

      const membership = await this.prisma.membership.create({
        data: {
          tenantId: dto.tenantId,
          userId: user.id,
          role: 'GERENCIADOR',
        },
      });

      const result = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: membership.role,
        isActive: user.isActive,
      };

      if (this.eventsService) {
        this.eventsService.publishUserCreated(dto.tenantId, {
          id: result.id,
          name: result.name,
          email: result.email,
          role: result.role,
          createdAt: new Date(),
        });
      }

      return result;
    }

    const txResult = await this.prisma.$transaction(async (tx) => {
      user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash,
        },
      });

      const membership = await tx.membership.create({
        data: {
          tenantId: dto.tenantId,
          userId: user.id,
          role: 'GERENCIADOR',
        },
      });

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: membership.role,
        isActive: user.isActive,
      };
    });

    if (this.eventsService && txResult) {
      this.eventsService.publishUserCreated(dto.tenantId, {
        id: txResult.id,
        name: txResult.name,
        email: txResult.email,
        role: txResult.role,
        createdAt: new Date(),
      });
    }

    return txResult;
  }

  /**
   * Cadastra um novo operador de caixa para um comércio (Gerenciador ou DEV)
   */
  async createCashier(tenantId: string, dto: CreateCashierDto) {
    const email = dto.email.toLowerCase().trim();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException(
        'Este e-mail já está cadastrado para outro operador ou usuário. Cada operador de caixa deve ser exclusivo de um único estabelecimento.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const txResult = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash,
        },
      });

      const membership = await tx.membership.create({
        data: {
          tenantId,
          userId: user.id,
          role: 'CAIXA',
        },
      });

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: membership.role,
        isActive: user.isActive,
      };
    });

    if (this.eventsService && txResult) {
      this.eventsService.publishUserCreated(tenantId, {
        id: txResult.id,
        name: txResult.name,
        email: txResult.email,
        role: txResult.role,
        createdAt: new Date(),
      });
    }

    return txResult;
  }

  /**
   * DEV ou Gerenciador: Atualiza dados do usuário (nome, e-mail e senha)
   */
  async updateUser(
    targetUserId: string,
    dto: UpdateUserDto,
    currentUserId: string,
    isDev: boolean,
    tenantId?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { memberships: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    if (!isDev) {
      if (tenantId) {
        const belongsToTenant = user.memberships.some((m) => m.tenantId === tenantId);
        if (!belongsToTenant) {
          throw new NotFoundException('Usuário não pertence a este comércio.');
        }
      }

      const isTargetDev = user.memberships.some((m) => m.role === 'DEV');
      if (isTargetDev) {
        throw new ForbiddenException('Gerenciadores não podem alterar dados de usuários Dev.');
      }
    }

    // Se email foi alterado, checar duplicidade e impedir apropriação do DEV_EMAIL por não-DEV
    const configuredDevEmail = process.env.DEV_EMAIL?.toLowerCase().trim();
    if (dto.email && dto.email.toLowerCase().trim() !== user.email) {
      const nextEmail = dto.email.toLowerCase().trim();
      if (!isDev && configuredDevEmail && nextEmail === configuredDevEmail) {
        throw new ForbiddenException('Não é permitido utilizar este endereço de e-mail.');
      }
      const emailTaken = await this.prisma.user.findUnique({
        where: { email: nextEmail },
      });
      if (emailTaken) {
        throw new ConflictException('Este endereço de e-mail já está sendo utilizado.');
      }
    }

    const dataToUpdate: any = {};
    if (dto.name) dataToUpdate.name = dto.name.trim();
    if (dto.email) dataToUpdate.email = dto.email.toLowerCase().trim();
    if (dto.password) {
      dataToUpdate.passwordHash = await bcrypt.hash(dto.password, 12);
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: dataToUpdate,
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        updatedAt: true,
      },
    });

    if (dto.password) {
      TokenRevocationRegistry.revokeUserSessions(targetUserId);
      if (this.eventsService) {
        this.eventsService.disconnectUser(targetUserId, 'Senha atualizada pelo administrador');
      }
    }

    return updated;
  }

  /**
   * Atualiza o perfil do próprio usuário autenticado (e-mail e senha)
   */
  async updateProfile(userId: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    // Impede que usuário não-DEV altere o próprio e-mail para o DEV_EMAIL configurado
    const configuredDevEmail = process.env.DEV_EMAIL?.toLowerCase().trim();
    const isAlreadyDev =
      (Array.isArray((user as any).memberships) &&
        (user as any).memberships.some((m: any) => m.role === 'DEV')) ||
      (!!configuredDevEmail && user.email === configuredDevEmail);

    // Se email foi alterado, checar duplicidade
    if (dto.email && dto.email.toLowerCase().trim() !== user.email) {
      const nextEmail = dto.email.toLowerCase().trim();
      if (!isAlreadyDev && configuredDevEmail && nextEmail === configuredDevEmail) {
        throw new ForbiddenException('Não é permitido utilizar este endereço de e-mail.');
      }
      const emailTaken = await this.prisma.user.findUnique({
        where: { email: nextEmail },
      });
      if (emailTaken) {
        throw new ConflictException('Este endereço de e-mail já está sendo utilizado por outro usuário.');
      }
    }

    const dataToUpdate: any = {};
    if (dto.name) dataToUpdate.name = dto.name.trim();
    if (dto.email) dataToUpdate.email = dto.email.toLowerCase().trim();
    if (dto.password) {
      dataToUpdate.passwordHash = await bcrypt.hash(dto.password, 12);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: dataToUpdate,
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        updatedAt: true,
      },
    });

    // Se a senha foi alterada, invalida sessões emitidas anteriormente
    if (dto.password) {
      TokenRevocationRegistry.revokeUserSessions(userId);
    }

    return updated;
  }

  /**
   * Ativa ou desativa um usuário da equipe
   */
  async toggleStatus(
    tenantId: string,
    currentUserId: string,
    targetUserId: string,
    isDev = false,
    actor?: { id: string; name: string; role: string },
  ) {
    if (currentUserId === targetUserId) {
      throw new ForbiddenException('Não é permitido alterar o status da própria conta.');
    }

    if (!isDev) {
      const membership = await this.prisma.membership.findUnique({
        where: {
          tenantId_userId: {
            tenantId,
            userId: targetUserId,
          },
        },
      });

      if (!membership) {
        throw new NotFoundException('Usuário não pertence a este comércio.');
      }

      if (membership.role === 'DEV') {
        throw new ForbiddenException('Gerenciadores não podem alterar o status de usuários Dev.');
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { memberships: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    const nextIsActive = !user.isActive;

    // Bloqueia desativação do único administrador DEV da plataforma (Prompt 10)
    const configuredDevEmail = process.env.DEV_EMAIL?.toLowerCase().trim();
    const isTargetDev =
      (!!configuredDevEmail && user.email === configuredDevEmail) ||
      (Array.isArray(user.memberships) && user.memberships.some((m) => m.role === 'DEV'));

    if (isTargetDev && !nextIsActive) {
      const activeDevsCount = this.prisma.membership?.count
        ? await this.prisma.membership.count({
            where: { role: 'DEV', user: { isActive: true } },
          })
        : 1;

      if (activeDevsCount <= 1) {
        throw new ForbiddenException(
          'Operação não permitida: Não é possível desativar o único administrador DEV da plataforma.',
        );
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isActive: nextIsActive },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
      },
    });

    // Se o usuário foi desativado, revoga imediatamente todos os tokens JWT emitidos (IAM)
    if (!nextIsActive) {
      TokenRevocationRegistry.revokeUserSessions(targetUserId);
    }

    if (this.auditService && actor) {
      const action = nextIsActive ? 'USER_ACTIVATE' : 'USER_DEACTIVATE';
      await this.auditService.log({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action,
        targetType: 'USER',
        targetId: user.id,
        targetName: user.name,
        details: `Conta do usuário "${user.name}" (${user.email}) ${nextIsActive ? 'reativada' : 'desativada'}. Sessões operacionais ${nextIsActive ? 'liberadas' : 'invalidadas'}.`,
        status: 'SUCCESS',
      });
    }

    if (!nextIsActive && this.eventsService) {
      this.eventsService.publishUserDeactivated(
        tenantId,
        user.id,
        'Conta de usuário desativada pelo administrador',
      );
      this.eventsService.disconnectUser(user.id, 'Conta desativada pelo administrador');
    }

    return updated;
  }

  /**
   * Redefine a senha de um usuário com hash bcrypt (salt 12) e registro seguro de auditoria
   */
  async resetPassword(
    targetUserId: string,
    newPassword: string,
    actor: { id: string; name: string; role: string },
    tenantId?: string,
  ) {
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('A nova senha deve possuir no mínimo 6 caracteres.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { memberships: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    if (actor.role !== 'DEV') {
      if (tenantId) {
        const belongsToTenant = user.memberships.some((m) => m.tenantId === tenantId);
        if (!belongsToTenant) {
          throw new ForbiddenException('Usuário não pertence ao seu estabelecimento.');
        }
      }
      const isTargetDev = user.memberships.some((m) => m.role === 'DEV');
      if (isTargetDev) {
        throw new ForbiddenException('Gerenciadores não podem redefinir senha de usuários Dev.');
      }
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    });

    // Invalida sessões e tokens já emitidos em cache/store (IAM - Prompt 10)
    TokenRevocationRegistry.revokeUserSessions(targetUserId);

    // Desconecta sessões WebSocket ativas do usuário
    if (this.eventsService) {
      this.eventsService.disconnectUser(targetUserId, 'Senha redefinida pelo administrador');
    }

    if (this.auditService) {
      await this.auditService.log({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'PASSWORD_RESET',
        targetType: 'USER',
        targetId: user.id,
        targetName: user.name,
        details: `Senha do usuário "${user.name}" (${user.email}) redefinida com segurança por ${actor.name} (${actor.role}).`,
        status: 'SUCCESS',
      });
    }

    return {
      message: 'Senha redefinida com sucesso.',
      userId: user.id,
    };
  }

  /**
   * DEV ou Gerenciador: Deleta um usuário do sistema
   */
  async deleteUser(
    targetUserId: string,
    currentUserId: string,
    isDev = false,
    tenantId?: string,
    actor?: { id: string; name: string; role: string },
  ) {
    if (currentUserId === targetUserId) {
      throw new ForbiddenException('Não é permitido deletar a própria conta em uso.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { memberships: true },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    if (!isDev) {
      if (tenantId) {
        const belongsToTenant = user.memberships.some((m) => m.tenantId === tenantId);
        if (!belongsToTenant) {
          throw new NotFoundException('Usuário não pertence a este comércio.');
        }
      }

      const hasDevRole = user.memberships.some((m) => m.role === 'DEV');
      if (hasDevRole) {
        throw new ForbiddenException('Não é permitido excluir usuários com perfil Dev.');
      }
    }

    const historyCount =
      (await this.prisma.sale.count({ where: { operatorId: targetUserId } })) +
      (await this.prisma.cashSession.count({ where: { operatorId: targetUserId } }));

    if (historyCount > 0) {
      // Usuário possui histórico fiscal (vendas/caixas): preserva o histórico,
      // mas remove todo o acesso (desativa, remove vínculos e libera o e-mail).
      await this.prisma.$transaction([
        this.prisma.membership.deleteMany({ where: { userId: targetUserId } }),
        this.prisma.user.update({
          where: { id: targetUserId },
          data: {
            isActive: false,
            email: `excluido+${user.id}@comerciofacil.local`,
          },
        }),
      ]);
    } else {
      await this.prisma.user.delete({
        where: { id: targetUserId },
      });
    }

    // Invalida imediatamente tokens e sessões emitidas (IAM)
    TokenRevocationRegistry.revokeUserSessions(targetUserId);

    if (this.auditService && actor) {
      await this.auditService.log({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'USER_DELETE',
        targetType: 'USER',
        targetId: user.id,
        targetName: user.name,
        details: `Usuário "${user.name}" (${user.email}) excluído por ${actor.name} (${actor.role}).`,
        status: 'SUCCESS',
      });
    }

    if (this.eventsService) {
      const tenantToNotify = tenantId || user.memberships[0]?.tenantId || '';
      this.eventsService.publishUserDeleted(
        tenantToNotify,
        user.id,
        'Conta de usuário excluída pelo administrador',
      );
      this.eventsService.publishUserDeactivated(
        tenantToNotify,
        user.id,
        'Conta de usuário excluída pelo administrador',
      );
    }

    return {
      message: `Usuário "${user.name}" excluído com sucesso.`,
      id: user.id,
    };
  }
}
