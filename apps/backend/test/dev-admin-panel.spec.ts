import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuditService } from '../src/modules/audit/audit.service';
import { AuditController } from '../src/modules/audit/audit.controller';
import { TenantsService } from '../src/modules/tenants/tenants.service';
import { TenantsController } from '../src/modules/tenants/tenants.controller';
import { UsersService } from '../src/modules/users/users.service';
import { UsersController } from '../src/modules/users/users.controller';
import { TenantAuthGuard, AccessRevokedException } from '../src/common/guards/tenant-auth.guard';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

describe('Painel Administrativo DEV & Auditoria Global (PROMPT 04)', () => {
  let mockPrisma: any;
  let auditService: AuditService;
  let auditController: AuditController;
  let tenantsService: TenantsService;
  let tenantsController: TenantsController;
  let usersService: UsersService;
  let usersController: UsersController;

  const devUser = {
    userId: 'dev-master-id',
    name: 'Super Dev Master',
    email: 'dev@comerciofacil.com',
    role: 'DEV',
    tenantId: 'dev-tenant-id',
  };

  const managerUser = {
    userId: 'mgr-id',
    name: 'Gerente Carlos',
    email: 'carlos@loja.com',
    role: 'GERENCIADOR',
    tenantId: 'loja-1',
  };

  const cashierUser = {
    userId: 'cashier-id',
    name: 'Caixa Ana',
    email: 'ana@loja.com',
    role: 'CAIXA',
    tenantId: 'loja-1',
  };

  beforeEach(() => {
    mockPrisma = {
      auditLog: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      tenant: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
      sale: {
        count: vi.fn(),
      },
      cashSession: {
        count: vi.fn(),
      },
    };

    auditService = new AuditService(mockPrisma);
    auditController = new AuditController(auditService);
    tenantsService = new TenantsService(mockPrisma, auditService);
    usersService = new UsersService(mockPrisma, auditService);
    tenantsController = new TenantsController(tenantsService, {} as any, usersService);
    usersController = new UsersController(usersService);
  });

  describe('1. Auditoria Administrativa Global (AuditLog)', () => {
    it('deve registrar corretamente ator, alvo, data, operação e resultado', async () => {
      mockPrisma.auditLog.create.mockResolvedValue({
        id: 'log-1',
        actorId: devUser.userId,
        actorName: devUser.name,
        actorRole: devUser.role,
        action: 'TENANT_BLOCK',
        targetType: 'TENANT',
        targetId: 'loja-1',
        targetName: 'Supermercado Central',
        details: 'Bloqueio por inadimplência',
        status: 'SUCCESS',
        createdAt: new Date(),
      });

      const res = await auditService.log({
        actorId: devUser.userId,
        actorName: devUser.name,
        actorRole: devUser.role,
        action: 'TENANT_BLOCK',
        targetType: 'TENANT',
        targetId: 'loja-1',
        targetName: 'Supermercado Central',
        details: 'Bloqueio por inadimplência',
        status: 'SUCCESS',
      });

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: {
          actorId: devUser.userId,
          actorName: devUser.name,
          actorRole: devUser.role,
          action: 'TENANT_BLOCK',
          targetType: 'TENANT',
          targetId: 'loja-1',
          targetName: 'Supermercado Central',
          details: 'Bloqueio por inadimplência',
          ipAddress: null,
          status: 'SUCCESS',
        },
      });
      expect(res?.status).toBe('SUCCESS');
    });

    it('deve permitir ao DEV consultar o histórico de ações com filtros e limites', async () => {
      mockPrisma.auditLog.findMany.mockResolvedValue([
        { id: 'log-1', action: 'TENANT_BLOCK', targetId: 'loja-1' },
        { id: 'log-2', action: 'PASSWORD_RESET', targetId: 'user-2' },
      ]);

      const logs = await auditController.findAll('loja-1', undefined, 'TENANT_BLOCK', '50');
      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith({
        where: { targetId: 'loja-1', action: 'TENANT_BLOCK' },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      expect(logs).toHaveLength(2);
    });
  });

  describe('2. Informações Administrativas de Suporte com Auditoria de Acesso', () => {
    it('deve retornar dados de suporte do estabelecimento e registrar log SUPPORT_DATA_ACCESS', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'loja-1',
        name: 'Hortifruti São José',
        tradeName: 'Hortifruti São José',
        slug: 'hortifruti-sao-jose',
        document: '12.345.678/0001-90',
        status: 'ACTIVE',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: {
          products: 25,
          sales: 150,
          cashSessions: 10,
          memberships: 3,
          customers: 12,
        },
        cashSessions: [
          {
            id: 'cs-1',
            status: 'OPEN',
            openedAt: new Date(),
            initialFloat: 100,
            operator: { id: 'u-1', name: 'Ana', email: 'ana@loja.com' },
          },
        ],
        memberships: [
          {
            user: {
              id: 'u-1',
              name: 'Ana',
              email: 'ana@loja.com',
              isActive: true,
              createdAt: new Date(),
            },
            role: 'CAIXA',
          },
        ],
      });

      const overview = await tenantsController.getSupportOverview('loja-1', devUser);

      expect(overview.id).toBe('loja-1');
      expect(overview.stats.totalProducts).toBe(25);
      expect(overview.stats.totalSales).toBe(150);
      expect(overview.openCashSessions).toHaveLength(1);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'SUPPORT_DATA_ACCESS',
            actorId: devUser.userId,
            targetId: 'loja-1',
          }),
        }),
      );
    });
  });

  describe('3. Bloqueio e Reativação de Estabelecimentos (Controle de Status)', () => {
    it('deve suspender um comércio, alterando status para SUSPENDED, isActive false e registrando TENANT_BLOCK', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'loja-1',
        name: 'Loja Teste',
        slug: 'loja-teste',
        isActive: true,
        status: 'ACTIVE',
      });
      mockPrisma.tenant.update.mockResolvedValue({
        id: 'loja-1',
        name: 'Loja Teste',
        slug: 'loja-teste',
        isActive: false,
        status: 'SUSPENDED',
      });

      const result = await tenantsController.setTenantStatus(
        'loja-1',
        { status: 'SUSPENDED', reason: 'Falta de pagamento mensal' },
        devUser,
      );

      expect(mockPrisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 'loja-1' },
        data: { status: 'SUSPENDED', isActive: false },
        select: expect.any(Object),
      });
      expect(result.status).toBe('SUSPENDED');
      expect(result.isActive).toBe(false);

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'TENANT_BLOCK',
            actorId: devUser.userId,
            targetId: 'loja-1',
            status: 'SUCCESS',
          }),
        }),
      );
    });

    it('deve reativar um comércio suspenso com status ACTIVE e registrar TENANT_UNBLOCK', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'loja-1',
        name: 'Loja Teste',
        slug: 'loja-teste',
        isActive: false,
        status: 'SUSPENDED',
      });
      mockPrisma.tenant.update.mockResolvedValue({
        id: 'loja-1',
        name: 'Loja Teste',
        slug: 'loja-teste',
        isActive: true,
        status: 'ACTIVE',
      });

      const result = await tenantsController.setTenantStatus(
        'loja-1',
        { status: 'ACTIVE', reason: 'Pagamento regularizado' },
        devUser,
      );

      expect(mockPrisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 'loja-1' },
        data: { status: 'ACTIVE', isActive: true },
        select: expect.any(Object),
      });
      expect(result.isActive).toBe(true);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'TENANT_UNBLOCK',
            actorId: devUser.userId,
          }),
        }),
      );
    });

    it('deve impedir acesso operacional de usuários quando o comércio está suspenso via TenantAuthGuard', async () => {
      const jwtServiceMock: any = {
        verifyAsync: vi.fn().mockResolvedValue({
          userId: cashierUser.userId,
          tenantId: cashierUser.tenantId,
          role: cashierUser.role,
        }),
      };
      const reflectorMock: any = {
        getAllAndOverride: vi.fn().mockReturnValue(['CAIXA']),
      };

      // Mock user vinculado a comércio suspenso
      mockPrisma.user.findUnique.mockResolvedValue({
        id: cashierUser.userId,
        isActive: true,
        memberships: [
          {
            tenantId: 'loja-1',
            role: 'CAIXA',
            tenant: { isActive: false, status: 'SUSPENDED' },
          },
        ],
      });

      const guard = new TenantAuthGuard(jwtServiceMock, reflectorMock, mockPrisma);
      const contextMock: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: { authorization: 'Bearer token-valido' },
            query: {},
            body: {},
          }),
        }),
        getHandler: () => ({}),
        getClass: () => ({}),
      };

      await expect(guard.canActivate(contextMock)).rejects.toThrow(
        'O comércio vinculado ao seu usuário está suspenso.',
      );
    });
  });

  describe('4. Gestão de Usuários Vinculados ao Estabelecimento', () => {
    it('deve listar todos os usuários (gerentes e caixas) de um comércio via GET /tenants/:id/members', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: 'loja-1', name: 'Loja 1' });
      mockPrisma.membership.findMany.mockResolvedValue([
        {
          user: {
            id: managerUser.userId,
            name: managerUser.name,
            email: managerUser.email,
            isActive: true,
            createdAt: new Date(),
          },
          role: 'GERENCIADOR',
        },
        {
          user: {
            id: cashierUser.userId,
            name: cashierUser.name,
            email: cashierUser.email,
            isActive: true,
            createdAt: new Date(),
          },
          role: 'CAIXA',
        },
      ]);

      const members = await tenantsController.findTenantMembers('loja-1');
      expect(members).toHaveLength(2);
      expect(members[0].role).toBe('GERENCIADOR');
      expect(members[1].role).toBe('CAIXA');
    });

    it('deve desativar um usuário, registrar USER_DEACTIVATE na auditoria e impedir novas operações', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: cashierUser.userId,
        name: cashierUser.name,
        email: cashierUser.email,
        isActive: true,
      });
      mockPrisma.user.update.mockResolvedValue({
        id: cashierUser.userId,
        name: cashierUser.name,
        email: cashierUser.email,
        isActive: false,
      });

      const res = await usersController.toggleStatus('loja-1', devUser, cashierUser.userId);
      expect(res.isActive).toBe(false);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'USER_DEACTIVATE',
            targetId: cashierUser.userId,
            targetName: cashierUser.name,
          }),
        }),
      );
    });

    it('não deve permitir que um usuário altere o status da própria conta', async () => {
      await expect(
        usersController.toggleStatus('loja-1', devUser, devUser.userId),
      ).rejects.toThrow('Não é permitido alterar o status da própria conta.');
    });
  });

  describe('5. Redefinição Segura de Senha (Sem Texto Puro)', () => {
    it('deve redefinir senha com hash bcrypt (salt 12) e nunca expor texto puro', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: cashierUser.userId,
        name: cashierUser.name,
        email: cashierUser.email,
        memberships: [{ tenantId: 'loja-1', role: 'CAIXA' }],
      });
      mockPrisma.user.update.mockResolvedValue({ id: cashierUser.userId });

      const res = await usersController.resetPassword(
        'loja-1',
        devUser,
        cashierUser.userId,
        { newPassword: 'NovaSenhaForte@2026' },
      );

      expect(res.message).toBe('Senha redefinida com sucesso.');
      expect(res.userId).toBe(cashierUser.userId);
      // Nenhuma senha em texto puro no retorno
      expect((res as any).password).toBeUndefined();
      expect((res as any).newPassword).toBeUndefined();

      // Confere que mockPrisma.user.update recebeu um hash bcrypt válido
      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: cashierUser.userId },
          data: expect.objectContaining({
            passwordHash: expect.stringMatching(/^\$2[aby]\$\d+\$/),
          }),
        }),
      );

      // Confere que a senha passada confere com o hash gerado
      const updateCall = mockPrisma.user.update.mock.calls[0][0];
      const isValid = await bcrypt.compare('NovaSenhaForte@2026', updateCall.data.passwordHash);
      expect(isValid).toBe(true);

      // Confere auditoria registrada
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'PASSWORD_RESET',
            actorId: devUser.userId,
            targetId: cashierUser.userId,
            status: 'SUCCESS',
          }),
        }),
      );
    });

    it('deve rejeitar redefinição com senha menor que 6 caracteres', async () => {
      await expect(
        usersController.resetPassword(
          'loja-1',
          devUser,
          cashierUser.userId,
          { newPassword: '123' },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('não deve permitir que GERENCIADOR redefina senha de usuário DEV', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: devUser.userId,
        name: devUser.name,
        email: devUser.email,
        memberships: [{ tenantId: 'loja-1', role: 'DEV' }],
      });

      await expect(
        usersController.resetPassword(
          'loja-1',
          managerUser,
          devUser.userId,
          { newPassword: 'senhaGerenciador123' },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
