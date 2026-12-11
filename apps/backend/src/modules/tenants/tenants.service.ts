import { Injectable, NotFoundException, ConflictException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { AuditService } from '../audit/audit.service';
import * as bcrypt from 'bcryptjs';
import Decimal from 'decimal.js';
import { SaleStatus } from '@prisma/client';
import { EventsService } from '../events/events.service';

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly eventsService?: EventsService,
  ) {}

  /**
   * Retorna os dados do comércio atual vinculado à sessão
   */
  async getMyStore(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        _count: {
          select: {
            products: { where: { isActive: true } },
            sales: true,
            memberships: true,
          },
        },
      },
    });

    if (!tenant) {
      throw new NotFoundException('Comércio não encontrado.');
    }

    return {
      id: tenant.id,
      name: tenant.name,
      tradeName: tenant.tradeName,
      document: tenant.document,
      slug: tenant.slug,
      isActive: tenant.isActive,
      stats: {
        totalProducts: tenant._count.products,
        totalSales: tenant._count.sales,
        totalTeamMembers: tenant._count.memberships,
      },
    };
  }

  /**
   * Atualiza dados cadastrais do comércio pelo Gerenciador ou Dev
   */
  async updateMyStore(tenantId: string, dto: UpdateTenantDto) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new NotFoundException('Comércio não encontrado.');
    }

    if (dto.slug && dto.slug.toLowerCase().trim() !== tenant.slug) {
      const existingSlug = await this.prisma.tenant.findUnique({
        where: { slug: dto.slug.toLowerCase().trim() },
      });
      if (existingSlug) {
        throw new ConflictException('Identificador (slug) de comércio já está em uso.');
      }
    }

    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.tradeName !== undefined ? { tradeName: dto.tradeName ? dto.tradeName.trim() : null } : {}),
        ...(dto.document !== undefined ? { document: dto.document ? dto.document.trim() : null } : {}),
        ...(dto.slug ? { slug: dto.slug.toLowerCase().trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      select: {
        id: true,
        name: true,
        tradeName: true,
        document: true,
        slug: true,
        isActive: true,
        updatedAt: true,
      },
    });

    if (this.eventsService) {
      this.eventsService.publishTenantUpdated(tenantId, updated);
      if (dto.isActive !== undefined) {
        if (dto.isActive) {
          this.eventsService.publishTenantReactivated(tenantId);
        } else {
          this.eventsService.publishTenantSuspended(tenantId, 'Status alterado pelo administrador.');
        }
      }
    }

    return updated;
  }

  /**
   * DEV: Cria um novo comércio e cadastra seu usuário Gerenciador inicial
   */
  async createTenantWithManager(dto: CreateTenantDto) {
    const slug = dto.slug.toLowerCase().trim();
    const managerEmail = dto.managerEmail.toLowerCase().trim();

    // 1. Validar slug único
    const existingSlug = await this.prisma.tenant.findUnique({
      where: { slug },
    });
    if (existingSlug) {
      throw new ConflictException(`O identificador "${slug}" já está em uso por outro comércio.`);
    }

    // 2. Hash seguro da senha com bcrypt salt factor 12
    const passwordHash = await bcrypt.hash(dto.managerPassword, 12);

    const result = await this.prisma.$transaction(async (tx) => {
      // Criação do Tenant
      const tenant = await tx.tenant.create({
        data: {
          name: dto.name.trim(),
          tradeName: dto.tradeName?.trim() || dto.name.trim(),
          document: dto.document?.trim() || null,
          slug,
          isActive: true,
        },
      });

      // Busca ou cria o usuário Gerenciador
      let user = await tx.user.findUnique({
        where: { email: managerEmail },
      });

      if (!user) {
        user = await tx.user.create({
          data: {
            name: dto.managerName.trim(),
            email: managerEmail,
            passwordHash,
          },
        });
      }

      // Cria a membership como GERENCIADOR
      const membership = await tx.membership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role: 'GERENCIADOR',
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
          // Garante tolerância sem interromper a transação se já existir
        }
      }

      return {
        id: tenant.id,
        name: tenant.name,
        tradeName: tenant.tradeName,
        slug: tenant.slug,
        document: tenant.document,
        isActive: tenant.isActive,
        manager: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: membership.role,
        },
      };
    });

    if (this.eventsService && result) {
      this.eventsService.publishTenantCreated(result);
      if (result.manager) {
        this.eventsService.publishUserCreated(result.id, {
          id: result.manager.id,
          name: result.manager.name,
          email: result.manager.email,
          role: result.manager.role,
          createdAt: new Date(),
        });
      }
    }

    return result;
  }

  /**
   * DEV: Lista todos os comércios com resumo detalhado, gerente, contagem de caixas e faturamento
   */
  async findAllTenants() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const tenants = await this.prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        memberships: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
              },
            },
          },
        },
        _count: {
          select: {
            products: { where: { isActive: true } },
            sales: true,
            cashSessions: true,
          },
        },
        sales: {
          where: { status: SaleStatus.COMPLETED },
          select: {
            total: true,
            createdAt: true,
          },
        },
        receivables: {
          where: { status: { in: ['PENDING', 'PARTIALLY_PAID'] } },
          select: { remainingBalance: true },
        },
      },
    });

    return tenants.map((tenant) => {
      const managerMembership = tenant.memberships.find(
        (m) => m.role === 'GERENCIADOR' || m.role === 'OWNER',
      );
      const cashiersCount = tenant.memberships.filter(
        (m) => m.role === 'CAIXA' || m.role === 'OPERATOR',
      ).length;

      // Cálculo de faturamento de hoje e do mês
      const revenueToday = tenant.sales
        .filter((s) => s.createdAt >= todayStart)
        .reduce((acc, s) => acc.plus(new Decimal(s.total)), new Decimal(0));

      const revenueMonth = tenant.sales
        .filter((s) => s.createdAt >= monthStart)
        .reduce((acc, s) => acc.plus(new Decimal(s.total)), new Decimal(0));

      const totalRevenue = tenant.sales.reduce(
        (acc, s) => acc.plus(new Decimal(s.total)),
        new Decimal(0),
      );

      const totalPendingReceivables = tenant.receivables.reduce(
        (acc, r) => acc.plus(new Decimal(r.remainingBalance)),
        new Decimal(0),
      );

      return {
        id: tenant.id,
        name: tenant.name,
        tradeName: tenant.tradeName,
        slug: tenant.slug,
        document: tenant.document,
        isActive: tenant.isActive,
        status: (tenant as any).status || (tenant.isActive ? 'ACTIVE' : 'DEACTIVATED'),
        createdAt: tenant.createdAt,
        manager: managerMembership
          ? {
              id: managerMembership.user.id,
              name: managerMembership.user.name,
              email: managerMembership.user.email,
              isActive: managerMembership.user.isActive,
              role: managerMembership.role,
            }
          : null,
        stats: {
          productsCount: tenant._count.products,
          cashiersCount,
          totalSalesCount: tenant._count.sales,
          cashSessionsCount: tenant._count.cashSessions,
          revenueToday: revenueToday.toFixed(2),
          revenueMonth: revenueMonth.toFixed(2),
          totalRevenue: totalRevenue.toFixed(2),
          totalPendingDebt: totalPendingReceivables.toFixed(2),
        },
      };
    });
  }

  /**
   * DEV: Retorna detalhes completos de um comércio específico
   */
  async getTenantDetails(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        products: {
          orderBy: { name: 'asc' },
          take: 50,
        },
        memberships: {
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
        },
        _count: {
          select: {
            products: { where: { isActive: true } },
            sales: true,
            cashSessions: true,
            receivables: true,
          },
        },
      },
    });

    if (!tenant) {
      throw new NotFoundException(`Comércio de ID "${id}" não encontrado.`);
    }

    return {
      ...tenant,
      status: (tenant as any).status || (tenant.isActive ? 'ACTIVE' : 'DEACTIVATED'),
    };
  }

  /**
   * DEV: Consulta informações administrativas necessárias ao suporte técnico (auditado)
   */
  async getSupportOverview(id: string, actor?: { id: string; name: string; role: string }) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            products: { where: { isActive: true } },
            sales: true,
            cashSessions: true,
            memberships: true,
            customers: true,
          },
        },
        cashSessions: {
          where: { status: 'OPEN' },
          include: {
            operator: {
              select: { id: true, name: true, email: true },
            },
          },
          take: 5,
        },
        memberships: {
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
        },
      },
    });

    if (!tenant) {
      throw new NotFoundException(`Comércio de ID "${id}" não encontrado.`);
    }

    // Registra auditoria do acesso a dados de suporte
    if (this.auditService && actor) {
      await this.auditService.log({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'SUPPORT_DATA_ACCESS',
        targetType: 'TENANT',
        targetId: tenant.id,
        targetName: tenant.name,
        details: `Acesso a dados de suporte do comércio "${tenant.name}" (${tenant.slug}).`,
        status: 'SUCCESS',
      });
    }

    return {
      id: tenant.id,
      name: tenant.name,
      tradeName: tenant.tradeName,
      slug: tenant.slug,
      document: tenant.document,
      status: (tenant as any).status || (tenant.isActive ? 'ACTIVE' : 'DEACTIVATED'),
      isActive: tenant.isActive,
      createdAt: tenant.createdAt,
      updatedAt: tenant.updatedAt,
      stats: {
        totalProducts: tenant._count.products,
        totalSales: tenant._count.sales,
        totalCashSessions: tenant._count.cashSessions,
        totalMembers: tenant._count.memberships,
        totalCustomers: tenant._count.customers,
      },
      openCashSessions: tenant.cashSessions.map((cs) => ({
        id: cs.id,
        operatorName: cs.operator.name,
        openedAt: cs.openedAt,
        initialFloat: cs.initialFloat,
      })),
      team: tenant.memberships.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        role: m.role,
        isActive: m.user.isActive,
        createdAt: m.user.createdAt,
      })),
    };
  }

  /**
   * DEV: Consulta todos os usuários vinculados a um estabelecimento específico
   */
  async findTenantMembers(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new NotFoundException(`Comércio de ID "${tenantId}" não encontrado.`);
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

    return memberships.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      isActive: m.user.isActive,
      createdAt: m.user.createdAt,
    }));
  }

  /**
   * DEV: Ativa ou bloqueia/desativa um comércio (auditado)
   */
  async toggleTenantStatus(id: string, actor?: { id: string; name: string; role: string }) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      throw new NotFoundException(`Comércio de ID "${id}" não encontrado.`);
    }

    const nextIsActive = !tenant.isActive;
    const updateData: any = { isActive: nextIsActive };
    if ((tenant as any).status !== undefined) {
      updateData.status = nextIsActive ? 'ACTIVE' : 'SUSPENDED';
    }

    const updated = await this.prisma.tenant.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
      },
    });

    if (this.auditService && actor) {
      const action = nextIsActive ? 'TENANT_UNBLOCK' : 'TENANT_BLOCK';
      await this.auditService.log({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action,
        targetType: 'TENANT',
        targetId: tenant.id,
        targetName: tenant.name,
        details: `Estabelecimento ${nextIsActive ? 'reativado' : 'suspenso/bloqueado'} pelo administrador DEV. Operações dos funcionários ${nextIsActive ? 'liberadas' : 'bloqueadas'}.`,
        status: 'SUCCESS',
      });
    }

    if (this.eventsService) {
      if (nextIsActive) {
        this.eventsService.publishTenantReactivated(id);
      } else {
        this.eventsService.publishTenantSuspended(id, 'Estabelecimento bloqueado pelo desenvolvedor.');
      }
    }

    return updated;
  }

  /**
   * DEV: Altera o estado da conta (ATIVO, SUSPENSO ou DESATIVADO) de forma explícita e auditada
   */
  async setTenantStatus(
    id: string,
    targetStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
    actor?: { id: string; name: string; role: string },
    reason?: string,
  ) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      throw new NotFoundException(`Comércio de ID "${id}" não encontrado.`);
    }

    const isActive = targetStatus === 'ACTIVE';

    const updated = await this.prisma.tenant.update({
      where: { id },
      data: {
        status: targetStatus,
        isActive,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        status: true,
      },
    });

    if (this.auditService && actor) {
      let action = 'TENANT_STATUS_CHANGE';
      if (targetStatus === 'SUSPENDED') action = 'TENANT_BLOCK';
      if (targetStatus === 'ACTIVE') action = 'TENANT_UNBLOCK';

      await this.auditService.log({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action,
        targetType: 'TENANT',
        targetId: tenant.id,
        targetName: tenant.name,
        details: `Estado alterado para "${targetStatus}". ${reason ? `Motivo: ${reason}` : ''}`,
        status: 'SUCCESS',
      });
    }

    if (this.eventsService) {
      if (targetStatus === 'ACTIVE') {
        this.eventsService.publishTenantReactivated(id);
      } else {
        this.eventsService.publishTenantSuspended(
          id,
          reason || `Estabelecimento marcado como ${targetStatus} pelo desenvolvedor.`,
        );
      }
    }

    return updated;
  }

  /**
   * DEV: Deleta um comércio com exclusão limpa em cascata (auditado)
   */
  async deleteTenant(id: string, actor?: { id: string; name: string; role: string }) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      throw new NotFoundException(`Comércio de ID "${id}" não encontrado.`);
    }

    await this.prisma.tenant.delete({
      where: { id },
    });

    if (this.auditService && actor) {
      await this.auditService.log({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'TENANT_DELETE',
        targetType: 'TENANT',
        targetId: tenant.id,
        targetName: tenant.name,
        details: `Comércio "${tenant.name}" (${tenant.slug}) excluído pelo administrador DEV.`,
        status: 'SUCCESS',
      });
    }

    if (this.eventsService) {
      this.eventsService.publishTenantDeleted(tenant.id);
    }

    return {
      message: `Comércio "${tenant.name}" e todos os seus registros foram excluídos com sucesso.`,
      id: tenant.id,
    };
  }
}
