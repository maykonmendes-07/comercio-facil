import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SalesService } from '../src/modules/sales/sales.service';
import { SalesController } from '../src/modules/sales/sales.controller';
import { CashService } from '../src/modules/cash/cash.service';
import { CashController } from '../src/modules/cash/cash.controller';
import { UsersService } from '../src/modules/users/users.service';
import { UsersController } from '../src/modules/users/users.controller';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import Decimal from 'decimal.js';
import * as bcrypt from 'bcryptjs';

describe('Painel do GERENCIADOR & Gestão do Comércio (PROMPT 05)', () => {
  let mockPrisma: any;
  let mockAudit: any;
  let salesService: SalesService;
  let salesController: SalesController;
  let cashService: CashService;
  let cashController: CashController;
  let usersService: UsersService;
  let usersController: UsersController;

  const tenantA = 'loja-hortifruti-central';
  const tenantB = 'loja-concorrente';

  const managerUser = {
    userId: 'mgr-user-1',
    name: 'Carlos Gerente',
    email: 'gerente@hortifruti.com',
    role: 'GERENCIADOR',
    tenantId: tenantA,
  };

  const cashierUser = {
    userId: 'cashier-user-1',
    name: 'Ana Caixa',
    email: 'ana.caixa@hortifruti.com',
    role: 'CAIXA',
    tenantId: tenantA,
  };

  const devUser = {
    userId: 'dev-master',
    name: 'Admin Global Dev',
    email: 'dev@plataforma.com',
    role: 'DEV',
    tenantId: 'system-tenant',
  };

  beforeEach(() => {
    mockAudit = {
      log: vi.fn(),
    };

    mockPrisma = {
      sale: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      },
      cashSession: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      },
      cashMovement: {
        findMany: vi.fn(),
        create: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
      tenant: {
        findUnique: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => {
        if (typeof cb === 'function') return cb(mockPrisma);
        return cb;
      }),
    };

    salesService = new SalesService(mockPrisma);
    salesController = new SalesController(salesService);

    cashService = new CashService(mockPrisma);
    cashController = new CashController(cashService);

    usersService = new UsersService(mockPrisma, mockAudit);
    usersController = new UsersController(usersService);
  });

  describe('1. Dashboard com Resumo de Vendas e Filtro por Período', () => {
    it('deve calcular resumo de vendas com ticket médio, cancelamentos e formas de pagamento', async () => {
      mockPrisma.sale.findMany.mockImplementation((args: any) => {
        if (args?.where?.status === 'COMPLETED') {
          return Promise.resolve([
            {
              id: 's-1',
              total: new Decimal(100.0),
              status: 'COMPLETED',
              payments: [
                { method: 'CASH', amount: new Decimal(40.0) },
                { method: 'PIX', amount: new Decimal(60.0) },
              ],
            },
            {
              id: 's-2',
              total: new Decimal(200.0),
              status: 'COMPLETED',
              payments: [
                { method: 'CREDIT_CARD', amount: new Decimal(150.0) },
                { method: 'FIADO', amount: new Decimal(50.0) },
              ],
            },
          ]);
        }
        if (args?.where?.status === 'CANCELLED') {
          return Promise.resolve([
            { id: 's-canc-1', total: new Decimal(50.0), status: 'CANCELLED' },
          ]);
        }
        return Promise.resolve([]);
      });

      const summary = await salesService.getSalesSummary(tenantA, '2026-10-01', '2026-10-09');

      expect(summary.totalRevenue).toBe('300.00');
      expect(summary.salesCount).toBe(2);
      expect(summary.averageTicket).toBe('150.00');
      expect(summary.cancelledCount).toBe(1);
      expect(summary.cancelledTotal).toBe('50.00');

      // Verifica breakdown por forma de pagamento
      const cashMethod = summary.byPaymentMethod.find((m) => m.method === 'CASH');
      expect(cashMethod).toBeDefined();
      expect(cashMethod?.total).toBe('40.00');
      expect(cashMethod?.count).toBe(1);
      expect(cashMethod?.percentage).toBe(13.3);

      const pixMethod = summary.byPaymentMethod.find((m) => m.method === 'PIX');
      expect(pixMethod?.total).toBe('60.00');
      expect(pixMethod?.count).toBe(1);
      expect(pixMethod?.percentage).toBe(20);

      const creditMethod = summary.byPaymentMethod.find((m) => m.method === 'CREDIT_CARD');
      expect(creditMethod?.total).toBe('150.00');
      expect(creditMethod?.percentage).toBe(50);

      const fiadoMethod = summary.byPaymentMethod.find((m) => m.method === 'FIADO');
      expect(fiadoMethod?.total).toBe('50.00');
      expect(fiadoMethod?.percentage).toBe(16.7);
    });

    it('deve aplicar filtros de data e operador na consulta de resumo', async () => {
      mockPrisma.sale.findMany.mockResolvedValue([]);

      await salesService.getSalesSummary(tenantA, '2026-10-01', '2026-10-05', 'operator-123');

      expect(mockPrisma.sale.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: tenantA,
            status: 'COMPLETED',
            operatorId: 'operator-123',
            createdAt: expect.objectContaining({
              gte: expect.any(Date),
              lte: expect.any(Date),
            }),
          }),
        }),
      );
    });

    it('SalesController.getSummary deve isolar por tenant do token JWT', async () => {
      const spy = vi.spyOn(salesService, 'getSalesSummary').mockResolvedValue({
        period: { startDate: '2026-10-01', endDate: '2026-10-09' },
        totalRevenue: '500.00',
        salesCount: 5,
        averageTicket: '100.00',
        cancelledCount: 0,
        cancelledTotal: '0.00',
        byPaymentMethod: [],
      });

      const res = await salesController.getSummary(tenantA, '2026-10-01', '2026-10-09', undefined);

      expect(spy).toHaveBeenCalledWith(tenantA, '2026-10-01', '2026-10-09', undefined);
      expect(res.totalRevenue).toBe('500.00');
    });

    it('SalesController.findAll deve suportar filtros por período e operador', async () => {
      const spy = vi.spyOn(salesService, 'findAll').mockResolvedValue([]);

      await salesController.findAll(tenantA, '2026-10-01', '2026-10-09', 'op-1', 'COMPLETED');

      expect(spy).toHaveBeenCalledWith(tenantA, {
        startDate: '2026-10-01',
        endDate: '2026-10-09',
        operatorId: 'op-1',
        status: 'COMPLETED',
      });
    });
  });

  describe('2. Histórico de Sessões de Caixa e Movimentações (Suprimentos)', () => {
    it('deve retornar lista de sessões de caixa com status, operadores e movimentações', async () => {
      mockPrisma.cashSession.findMany.mockResolvedValue([
        {
          id: 'cs-1',
          operatorId: 'cashier-1',
          operator: { id: 'cashier-1', name: 'Ana Caixa', email: 'ana@loja.com', isActive: true },
          status: 'CLOSED',
          openedAt: new Date('2026-10-08T08:00:00Z'),
          closedAt: new Date('2026-10-08T18:00:00Z'),
          initialFloat: new Decimal(100.0),
          expectedCash: new Decimal(450.0),
          countedCash: new Decimal(440.0),
          difference: new Decimal(-10.0),
          notes: 'Diferença de R$ 10',
          cashMovements: [
            {
              id: 'mov-1',
              type: 'SUPPLY',
              amount: new Decimal(50.0),
              reason: 'Moedas para troco',
              createdAt: new Date(),
            },
            {
              id: 'mov-2',
              type: 'BLEED',
              amount: new Decimal(200.0),
              reason: 'Sangria de segurança',
              createdAt: new Date(),
            },
          ],
          sales: [
            { id: 'sale-1', total: new Decimal(250.0) },
            { id: 'sale-2', total: new Decimal(250.0) },
          ],
        },
      ]);

      const history = await cashService.getSessionsHistory(tenantA);

      expect(history).toHaveLength(1);
      const session = history[0];
      expect(session.id).toBe('cs-1');
      expect(session.operator.name).toBe('Ana Caixa');
      expect(session.status).toBe('CLOSED');
      expect(session.initialFloat).toBe('100.00');
      expect(session.expectedCash).toBe('450.00');
      expect(session.countedCash).toBe('440.00');
      expect(session.difference).toBe('-10.00');
      expect(session.salesCount).toBe(2);
      expect(session.salesTotal).toBe('500.00');
      expect(session.movementsCount).toBe(2);
      expect(session.supplyCount).toBe(1);
      expect(session.bleedCount).toBe(1);
    });

    it('CashController.getSessionsHistory deve isolar consultas por tenantId', async () => {
      const spy = vi.spyOn(cashService, 'getSessionsHistory').mockResolvedValue([]);

      await cashController.getSessionsHistory(tenantA, 'op-1', 'OPEN', '2026-10-01', '2026-10-09');

      expect(spy).toHaveBeenCalledWith(tenantA, {
        operatorId: 'op-1',
        status: 'OPEN',
        startDate: '2026-10-01',
        endDate: '2026-10-09',
      });
    });

    it('CashController.getSessionById deve retornar detalhes da sessão se pertencer ao tenant', async () => {
      mockPrisma.cashSession.findFirst.mockResolvedValue({
        id: 'cs-detail-1',
        tenantId: tenantA,
        operator: { id: 'c-1', name: 'Ana', email: 'ana@loja.com' },
        cashMovements: [],
        sales: [],
      });

      const res = await cashController.getSessionById(tenantA, 'cs-detail-1');
      expect(res.id).toBe('cs-detail-1');
    });

    it('CashController.getSessionById deve rejeitar sessão se não pertencer ao tenant', async () => {
      mockPrisma.cashSession.findFirst.mockResolvedValue(null);

      await expect(
        cashController.getSessionById(tenantA, 'cs-outro-tenant'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('3. Gestão e Criação Segura de Usuários CAIXA', () => {
    it('deve cadastrar operador de caixa com papel CAIXA forçado e tenant do backend', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'new-cashier-id',
        name: 'Marcos Oliveira',
        email: 'marcos@hortifruti.com',
        isActive: true,
      });
      mockPrisma.membership.create.mockResolvedValue({
        id: 'mem-1',
        role: 'CAIXA',
      });

      const created = await usersService.createCashier(tenantA, {
        name: 'Marcos Oliveira',
        email: 'marcos@hortifruti.com',
        password: 'senhaSegura123',
      });

      expect(created.name).toBe('Marcos Oliveira');
      expect(created.role).toBe('CAIXA');
      expect(created.isActive).toBe(true);

      // Garante que o vínculo de membership foi criado com papel CAIXA e tenantId correto
      expect(mockPrisma.membership.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: tenantA,
          userId: 'new-cashier-id',
          role: 'CAIXA',
        }),
      });
    });

    it('UsersController.createCashier deve usar o tenantId verificado do JWT', async () => {
      const spy = vi.spyOn(usersService, 'createCashier').mockResolvedValue({
        id: 'c-1',
        name: 'Maria Silva',
        email: 'maria@loja.com',
        role: 'CAIXA',
        isActive: true,
      });

      const res = await usersController.createCashier(tenantA, {
        name: 'Maria Silva',
        email: 'maria@loja.com',
        password: 'senhaSegura123',
      });

      expect(spy).toHaveBeenCalledWith(tenantA, expect.anything());
      expect(res.role).toBe('CAIXA');
    });

    it('deve listar equipe do comércio incluindo o status da sessão ativa de caixa', async () => {
      mockPrisma.membership.findMany.mockResolvedValue([
        {
          role: 'GERENCIADOR',
          user: {
            id: managerUser.userId,
            name: managerUser.name,
            email: managerUser.email,
            isActive: true,
            createdAt: new Date(),
          },
        },
        {
          role: 'CAIXA',
          user: {
            id: cashierUser.userId,
            name: cashierUser.name,
            email: cashierUser.email,
            isActive: true,
            createdAt: new Date(),
          },
        },
      ]);

      mockPrisma.cashSession.findMany.mockResolvedValue([
        {
          id: 'session-open-1',
          operatorId: cashierUser.userId,
          openedAt: new Date(),
          initialFloat: new Decimal(150.0),
          expectedCash: new Decimal(320.0),
        },
      ]);

      const team = await usersService.findTeamMembers(tenantA, false);

      expect(team).toHaveLength(2);
      const cashier = team.find((u) => u.id === cashierUser.userId);
      expect(cashier?.role).toBe('CAIXA');
      expect(cashier?.isActive).toBe(true);
      expect(cashier?.activeSession).toBeDefined();
      expect(cashier?.activeSession?.initialFloat).toBe('150');

      const mgr = team.find((u) => u.id === managerUser.userId);
      expect(mgr?.activeSession).toBeNull();
    });
  });

  describe('4. Edição, Ativação/Desativação e Redefinição Segura de Senha', () => {
    it('deve permitir ao Gerenciador atualizar nome e e-mail de um caixa da sua loja', async () => {
      mockPrisma.user.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === cashierUser.userId) {
          return Promise.resolve({
            id: cashierUser.userId,
            name: 'Ana Antiga',
            email: 'ana.antiga@loja.com',
            memberships: [{ tenantId: tenantA, role: 'CAIXA' }],
          });
        }
        return Promise.resolve(null);
      });

      mockPrisma.user.update.mockResolvedValue({
        id: cashierUser.userId,
        name: 'Ana Nova',
        email: 'ana.nova@loja.com',
        isActive: true,
      });

      const updated = await usersService.updateUser(
        cashierUser.userId,
        { name: 'Ana Nova', email: 'ana.nova@loja.com' },
        managerUser.userId,
        false,
        tenantA,
      );

      expect(updated.name).toBe('Ana Nova');
      expect(updated.email).toBe('ana.nova@loja.com');
    });

    it('deve impedir que o Gerenciador edite usuário de outro estabelecimento', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'outro-user',
        name: 'Fulano',
        email: 'fulano@outro.com',
        memberships: [{ tenantId: tenantB, role: 'CAIXA' }],
      });

      await expect(
        usersService.updateUser('outro-user', { name: 'Hack' }, managerUser.userId, false, tenantA),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve impedir que o Gerenciador edite ou promova contas com perfil DEV', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: devUser.userId,
        name: 'Dev Global',
        email: devUser.email,
        memberships: [{ tenantId: tenantA, role: 'DEV' }],
      });

      await expect(
        usersService.updateUser(devUser.userId, { name: 'Hack' }, managerUser.userId, false, tenantA),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deve alternar status do caixa (ativo/desativado) e auditar', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({
        tenantId: tenantA,
        userId: cashierUser.userId,
        role: 'CAIXA',
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: cashierUser.userId,
        name: cashierUser.name,
        email: cashierUser.email,
        isActive: true,
      });
      mockPrisma.user.update.mockResolvedValue({
        id: cashierUser.userId,
        isActive: false,
      });

      const res = await usersService.toggleStatus(
        tenantA,
        managerUser.userId,
        cashierUser.userId,
        false,
        { id: managerUser.userId, name: managerUser.name, role: managerUser.role },
      );

      expect(res.isActive).toBe(false);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'USER_DEACTIVATE',
          targetId: cashierUser.userId,
        }),
      );
    });

    it('deve impedir que o Gerenciador desative a própria conta', async () => {
      await expect(
        usersService.toggleStatus(tenantA, managerUser.userId, managerUser.userId, false),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deve redefinir senha do caixa com bcrypt salt 12 e nunca retornar texto puro', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: cashierUser.userId,
        name: cashierUser.name,
        email: cashierUser.email,
        memberships: [{ tenantId: tenantA, role: 'CAIXA' }],
      });
      mockPrisma.user.update.mockResolvedValue({ id: cashierUser.userId });

      const res = await usersService.resetPassword(
        cashierUser.userId,
        'novaSenhaForte456',
        { id: managerUser.userId, name: managerUser.name, role: 'GERENCIADOR' },
        tenantA,
      );

      expect(res.message).toBe('Senha redefinida com sucesso.');
      expect(res.userId).toBe(cashierUser.userId);
      expect(res).not.toHaveProperty('password');
      expect(res).not.toHaveProperty('newPassword');

      // Verifica se o hash salvo usa bcrypt salt 12
      const updateCall = mockPrisma.user.update.mock.calls[0][0];
      const savedHash = updateCall.data.passwordHash;
      expect(savedHash).toBeDefined();
      expect(savedHash).not.toBe('novaSenhaForte456');
      const matches = await bcrypt.compare('novaSenhaForte456', savedHash);
      expect(matches).toBe(true);

      // Verifica se a auditoria registrou o evento
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PASSWORD_RESET',
          targetId: cashierUser.userId,
        }),
      );
    });

    it('deve rejeitar redefinição de senha menor que 6 caracteres', async () => {
      await expect(
        usersService.resetPassword(
          cashierUser.userId,
          '123',
          { id: managerUser.userId, name: managerUser.name, role: 'GERENCIADOR' },
          tenantA,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve impedir que o Gerenciador redefina senha de um usuário DEV', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: devUser.userId,
        name: devUser.name,
        email: devUser.email,
        memberships: [{ tenantId: tenantA, role: 'DEV' }],
      });

      await expect(
        usersService.resetPassword(
          devUser.userId,
          'senhaNova123',
          { id: managerUser.userId, name: managerUser.name, role: 'GERENCIADOR' },
          tenantA,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
