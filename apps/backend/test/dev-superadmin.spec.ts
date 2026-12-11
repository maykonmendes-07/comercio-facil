import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TenantsService } from '../src/modules/tenants/tenants.service';
import { UsersService } from '../src/modules/users/users.service';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { TokenRevocationRegistry } from '../src/common/guards/tenant-auth.guard';

describe('Perfil DEV (Superadmin Master) - Gerenciamento de Comércios, Gerenciadores e Dashboard', () => {
  let tenantsService: TenantsService;
  let usersService: UsersService;
  let dashboardService: DashboardService;
  let mockPrisma: any;

  let originalDevEmail: string | undefined;

  beforeEach(() => {
    originalDevEmail = process.env.DEV_EMAIL;
    TokenRevocationRegistry.clear();
    mockPrisma = {
      tenant: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        findMany: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        findMany: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
      sale: {
        findMany: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      cashSession: {
        count: vi.fn().mockResolvedValue(0),
      },
      receivable: {
        aggregate: vi.fn(),
      },
      product: {
        count: vi.fn(),
      },
      $transaction: vi.fn(async (arg) => (typeof arg === 'function' ? arg(mockPrisma) : Promise.all(arg))),
    };

    tenantsService = new TenantsService(mockPrisma);
    usersService = new UsersService(mockPrisma);
    dashboardService = new DashboardService(mockPrisma);
  });

  afterEach(() => {
    if (originalDevEmail === undefined) {
      delete process.env.DEV_EMAIL;
    } else {
      process.env.DEV_EMAIL = originalDevEmail;
    }
    TokenRevocationRegistry.clear();
  });

  describe('1. Criação e Gestão de Comércios e Gerenciadores pelo DEV', () => {
    it('deve criar novo comércio com seu usuário Gerenciador inicial', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue(null);
      mockPrisma.tenant.create.mockResolvedValue({
        id: 'tenant-novo',
        name: 'Padaria Pão Quente',
        tradeName: 'Pão Quente',
        document: '22.333.444/0001-55',
        slug: 'padaria-pao-quente',
        isActive: true,
      });

      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'user-gerente',
        name: 'Roberto Gerente',
        email: 'roberto@paoquente.com',
      });

      mockPrisma.membership.create.mockResolvedValue({
        id: 'mem-1',
        tenantId: 'tenant-novo',
        userId: 'user-gerente',
        role: 'GERENCIADOR',
      });

      const result = await tenantsService.createTenantWithManager({
        name: 'Padaria Pão Quente',
        tradeName: 'Pão Quente',
        document: '22.333.444/0001-55',
        slug: 'padaria-pao-quente',
        managerName: 'Roberto Gerente',
        managerEmail: 'roberto@paoquente.com',
        managerPassword: 'SenhaSegura123!',
      });

      expect(result.id).toBe('tenant-novo');
      expect(result.manager.role).toBe('GERENCIADOR');
      expect(mockPrisma.tenant.create).toHaveBeenCalled();
      expect(mockPrisma.membership.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ role: 'GERENCIADOR' }),
        }),
      );
    });

    it('deve impedir criação de comércio com slug duplicado', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: 'existente', slug: 'padaria-duplicada' });

      await expect(
        tenantsService.createTenantWithManager({
          name: 'Padaria Duplicada',
          slug: 'padaria-duplicada',
          managerName: 'Roberto',
          managerEmail: 'roberto@teste.com',
          managerPassword: '123456',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('deve permitir ao DEV desativar ou ativar um comércio', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: 't-1', isActive: true });
      mockPrisma.tenant.update.mockResolvedValue({ id: 't-1', isActive: false });

      const updated = await tenantsService.toggleTenantStatus('t-1');
      expect(mockPrisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 't-1' },
        data: { isActive: false },
        select: expect.any(Object),
      });
      expect(updated.isActive).toBe(false);
    });

    it('deve permitir ao DEV excluir um comércio e seus registros', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: 't-delete', name: 'Loja Fechada' });
      mockPrisma.tenant.delete.mockResolvedValue({ id: 't-delete' });

      const res = await tenantsService.deleteTenant('t-delete');
      expect(res.id).toBe('t-delete');
      expect(mockPrisma.tenant.delete).toHaveBeenCalledWith({ where: { id: 't-delete' } });
    });
  });

  describe('2. Gestão de Usuários Gerenciadores pelo DEV', () => {
    it('deve permitir ao DEV cadastrar um novo Gerenciador para um comércio existente', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: 't-1', name: 'Loja 1' });
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'u-novo-gerente',
        name: 'Carlos Segundo Gerente',
        email: 'segundo@loja.com',
        isActive: true,
      });
      mockPrisma.membership.create.mockResolvedValue({
        id: 'm-2',
        tenantId: 't-1',
        userId: 'u-novo-gerente',
        role: 'GERENCIADOR',
      });

      const res = await usersService.createManager({
        tenantId: 't-1',
        name: 'Carlos Segundo Gerente',
        email: 'segundo@loja.com',
        password: 'SenhaGerente123!',
      });

      expect(res.role).toBe('GERENCIADOR');
      expect(res.name).toBe('Carlos Segundo Gerente');
    });

    it('deve permitir ao DEV atualizar os dados cadastrais e senha de qualquer usuário', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u-target', email: 'antigo@loja.com' }) // busca por ID
        .mockResolvedValueOnce(null); // verificação de novo email livre

      mockPrisma.user.update.mockResolvedValue({
        id: 'u-target',
        name: 'Nome Atualizado DEV',
        email: 'novo@loja.com',
        isActive: true,
      });

      const updated = await usersService.updateUser(
        'u-target',
        { name: 'Nome Atualizado DEV', email: 'novo@loja.com', password: 'NovaSenha123!' },
        'dev-user-id',
        true,
      );

      expect(updated.name).toBe('Nome Atualizado DEV');
      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'u-target' },
          data: expect.objectContaining({
            name: 'Nome Atualizado DEV',
            email: 'novo@loja.com',
            passwordHash: expect.any(String),
          }),
        }),
      );
    });

    it('deve permitir ao DEV excluir um usuário Gerenciador ou Caixa', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-excluir',
        name: 'Usuario Teste',
        memberships: [{ role: 'GERENCIADOR' }],
      });
      mockPrisma.user.delete.mockResolvedValue({ id: 'u-excluir' });

      const del = await usersService.deleteUser('u-excluir', 'dev-id', true);
      expect(del.id).toBe('u-excluir');
      expect(mockPrisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-excluir' } });
    });
  });

  describe('3. Dashboard Geral de Todos os Comércios (Dev Overview)', () => {
    it('deve consolidar os indicadores macro de todas as lojas e listar seus dados', async () => {
      mockPrisma.tenant.findMany.mockResolvedValue([
        {
          id: 't-1',
          name: 'Hortifruti Central',
          tradeName: 'Hortifruti Central',
          slug: 'hortifruti-central',
          document: '11.111.111/0001-11',
          isActive: true,
          createdAt: new Date(),
          memberships: [
            { role: 'GERENCIADOR', user: { id: 'u-1', name: 'Dono 1', email: 'd1@loja.com', isActive: true } },
            { role: 'CAIXA', user: { id: 'u-2', name: 'Caixa 1', email: 'c1@loja.com', isActive: true } },
          ],
          _count: { products: 50, sales: 120 },
          sales: [{ total: '150.00', createdAt: new Date() }],
          receivables: [{ remainingBalance: '40.00' }],
        },
      ]);

      mockPrisma.sale.findMany
        .mockResolvedValueOnce([{ total: '150.00' }]) // salesToday
        .mockResolvedValueOnce([{ total: '150.00' }]); // salesMonth

      mockPrisma.user.findMany.mockResolvedValue([
        { id: 'u-1', isActive: true, memberships: [{ role: 'DEV' }] },
        { id: 'u-2', isActive: true, memberships: [{ role: 'GERENCIADOR' }] },
        { id: 'u-3', isActive: true, memberships: [{ role: 'CAIXA' }] },
      ]);

      mockPrisma.product.count.mockResolvedValue(50);
      mockPrisma.receivable.aggregate.mockResolvedValue({
        _sum: { remainingBalance: '40.00' },
      });

      const overview = await dashboardService.getDevOverview();

      expect(overview.kpis.totalTenants).toBe(1);
      expect(overview.kpis.activeTenants).toBe(1);
      expect(overview.kpis.revenueToday).toBe('150.00');
      expect(overview.kpis.totalProducts).toBe(50);
      expect(overview.kpis.totalPendingDebt).toBe('40.00');
      expect(overview.tenants).toHaveLength(1);
      expect(overview.tenants[0].manager?.name).toBe('Dono 1');
      expect(overview.tenants[0].cashiersCount).toBe(1);
    });
  });

  describe('4. Usuário Master DEV e Vínculo Automático com Todos os Estabelecimentos', () => {
    it('deve garantir usuário DEV configurado via parâmetros explícitos e vincular a todos os estabelecimentos', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'dev-master-id',
        name: 'Administrador DEV',
        email: 'admin@comerciofacil.local',
        isActive: true,
      });
      mockPrisma.tenant.findMany.mockResolvedValue([
        { id: 'tenant-1' },
        { id: 'tenant-2' },
      ]);
      mockPrisma.membership.upsert = vi.fn().mockResolvedValue({});

      const devUser = await usersService.ensureMasterDevAndLinkAllTenants(
        'admin@comerciofacil.local',
        'SenhaForte123!',
      );

      expect(devUser?.email).toBe('admin@comerciofacil.local');
      expect(mockPrisma.membership.upsert).toHaveBeenCalledTimes(2);
      expect(mockPrisma.membership.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            tenantId_userId: {
              tenantId: 'tenant-1',
              userId: 'dev-master-id',
            },
          },
          create: expect.objectContaining({ role: 'DEV' }),
        }),
      );
    });

    it('não deve criar usuário DEV padrão quando DEV_EMAIL não estiver configurada', async () => {
      delete process.env.DEV_EMAIL;

      const devUser = await usersService.ensureMasterDevAndLinkAllTenants();

      expect(devUser).toBeNull();
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('deve revogar sessões ativas quando a senha do usuário for atualizada via updateUser', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-target',
        email: 'caixa@loja.com',
        memberships: [{ tenantId: 't-1', role: 'CAIXA' }],
      });
      mockPrisma.user.update.mockResolvedValue({
        id: 'u-target',
        name: 'Caixa',
        email: 'caixa@loja.com',
        isActive: true,
      });

      await usersService.updateUser(
        'u-target',
        { password: 'NovaSenhaForte123!' },
        'mgr-1',
        false,
        't-1',
      );

      const oldTokenIat = Math.floor(Date.now() / 1000) - 10;
      expect(TokenRevocationRegistry.isRevoked('u-target', oldTokenIat)).toBe(true);
    });

    it('deve impedir que usuário não-DEV altere o próprio e-mail para o DEV_EMAIL configurado', async () => {
      process.env.DEV_EMAIL = 'admin@comerciofacil.local';

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-caixa',
        email: 'caixa@loja.com',
        memberships: [{ tenantId: 't-1', role: 'CAIXA' }],
      });

      await expect(
        usersService.updateProfile('u-caixa', { email: 'admin@comerciofacil.local' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
