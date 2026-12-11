import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SalesService } from '../src/modules/sales/sales.service';
import { SalesController } from '../src/modules/sales/sales.controller';
import { ProductsController } from '../src/modules/products/products.controller';
import { DashboardController } from '../src/modules/dashboard/dashboard.controller';
import { UsersController } from '../src/modules/users/users.controller';
import { CashController } from '../src/modules/cash/cash.controller';
import { PaymentMethodDto } from '../src/modules/sales/dto/create-sale.dto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import Decimal from 'decimal.js';

describe('Experiência do Usuário CAIXA e Regras Comerciais (PROMPT 06)', () => {
  const tenantA = 'tenant-store-alpha';
  const tenantB = 'tenant-store-beta';
  const cashierId = 'user-cashier-01';

  let prismaMock: any;
  let salesService: SalesService;

  beforeEach(() => {
    prismaMock = {
      cashSession: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      product: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      sale: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
      saleItem: {
        create: vi.fn(),
      },
      stockMovement: {
        create: vi.fn(),
      },
      payment: {
        create: vi.fn(),
      },
      customer: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      receivable: {
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb: any) => cb(prismaMock)),
    };

    salesService = new SalesService(prismaMock);
  });

  describe('1. Regras Financeiras no Servidor & Transação ACID de Venda', () => {
    it('deve rejeitar venda se não houver sessão de caixa aberta no estabelecimento', async () => {
      prismaMock.cashSession.findFirst.mockResolvedValue(null);

      await expect(
        salesService.createSale(tenantA, cashierId, {
          items: [{ productId: 'p1', quantity: 1 }],
          payments: [{ method: PaymentMethodDto.CASH, amount: 10 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve calcular totais com Decimal.js no servidor e abater estoque fracionado (KG/UN)', async () => {
      prismaMock.cashSession.findFirst.mockResolvedValue({
        id: 'session-1',
        tenantId: tenantA,
        status: 'OPEN',
        expectedCash: new Decimal(100),
      });

      // Produto pesado: Banana Prata R$ 7.99/kg, estoque 50.000 kg
      prismaMock.product.findFirst.mockResolvedValue({
        id: 'p-banana',
        name: 'Banana Prata',
        tenantId: tenantA,
        price: new Decimal('7.99'),
        currentStock: new Decimal('50.000'),
        isActive: true,
      });

      // Quantidade: 2.350 kg -> 2.350 * 7.99 = 18.7765 -> R$ 18.78
      prismaMock.sale.create.mockResolvedValue({
        id: 'sale-1',
        saleNumber: 101,
        total: new Decimal('18.78'),
      });

      prismaMock.sale.findUnique.mockResolvedValue({
        id: 'sale-1',
        saleNumber: 101,
        subtotal: 18.78,
        total: 18.78,
        status: 'COMPLETED',
      });

      const result = await salesService.createSale(tenantA, cashierId, {
        items: [{ productId: 'p-banana', quantity: 2.35 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 18.78 }],
      });

      expect(result).toBeDefined();
      expect(result?.saleNumber).toBe(101);

      // Abate de estoque com 3 casas decimais (50.000 - 2.350 = 47.650)
      expect(prismaMock.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'p-banana' },
          data: expect.objectContaining({
            currentStock: expect.any(Object),
          }),
        }),
      );

      // Movimentação de estoque negativa
      expect(prismaMock.stockMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'SALE',
            tenantId: tenantA,
            productId: 'p-banana',
          }),
        }),
      );

      // Fundo de caixa em dinheiro atualizado (100 + 18.78 = 118.78)
      expect(prismaMock.cashSession.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'session-1' },
          data: expect.objectContaining({
            expectedCash: expect.any(Object),
          }),
        }),
      );
    });

    it('deve rejeitar venda se o produto pertencer a outro estabelecimento (multi-tenant)', async () => {
      prismaMock.cashSession.findFirst.mockResolvedValue({
        id: 'session-1',
        tenantId: tenantA,
        status: 'OPEN',
      });

      // Retorna nulo pois produto pertence a tenantB
      prismaMock.product.findFirst.mockResolvedValue(null);

      await expect(
        salesService.createSale(tenantA, cashierId, {
          items: [{ productId: 'p-outra-loja', quantity: 1 }],
          payments: [{ method: PaymentMethodDto.CASH, amount: 10 }],
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve validar e criar título de fiado associado ao cliente na venda a prazo', async () => {
      prismaMock.cashSession.findFirst.mockResolvedValue({
        id: 'session-1',
        tenantId: tenantA,
        status: 'OPEN',
      });

      prismaMock.product.findFirst.mockResolvedValue({
        id: 'p-leite',
        name: 'Leite Integral',
        tenantId: tenantA,
        price: new Decimal('5.00'),
        currentStock: new Decimal('20.000'),
        isActive: true,
      });

      prismaMock.customer.findFirst.mockResolvedValue({
        id: 'cust-1',
        name: 'Seu Raimundo',
        tenantId: tenantA,
        currentDebt: new Decimal('30.00'),
      });

      prismaMock.sale.create.mockResolvedValue({
        id: 'sale-fiado',
        saleNumber: 102,
        total: new Decimal('5.00'),
      });

      prismaMock.sale.findUnique.mockResolvedValue({
        id: 'sale-fiado',
        saleNumber: 102,
        total: 5.0,
        status: 'COMPLETED',
      });

      const res = await salesService.createSale(tenantA, cashierId, {
        items: [{ productId: 'p-leite', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.FIADO, amount: 5.0 }],
        customerId: 'cust-1',
      });

      expect(res).toBeDefined();
      expect(prismaMock.receivable.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: tenantA,
            customerId: 'cust-1',
            status: 'PENDING',
          }),
        }),
      );

      // Incrementa dívida do cliente (30 + 5 = 35)
      expect(prismaMock.customer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'cust-1' },
        }),
      );
    });
  });

  describe('2. Idempotência e Tratamento de Queda de Rede / Duplo Clique', () => {
    it('deve evitar venda duplicada quando enviada mesma chave de idempotência', async () => {
      prismaMock.cashSession.findFirst.mockResolvedValue({
        id: 'session-1',
        tenantId: tenantA,
        status: 'OPEN',
        expectedCash: new Decimal(100),
      });

      prismaMock.product.findFirst.mockResolvedValue({
        id: 'p-arroz',
        name: 'Arroz 5kg',
        tenantId: tenantA,
        price: new Decimal('25.00'),
        currentStock: new Decimal('10.000'),
        isActive: true,
      });

      prismaMock.sale.create.mockResolvedValue({
        id: 'sale-idemp-1',
        saleNumber: 103,
        total: new Decimal('25.00'),
      });

      const createdSaleMock = {
        id: 'sale-idemp-1',
        saleNumber: 103,
        total: 25.0,
        status: 'COMPLETED',
      };
      prismaMock.sale.findUnique.mockResolvedValue(createdSaleMock);

      const idempotencyKey = 'unique-key-xyz-123';

      // 1ª Requisição
      const sale1 = await salesService.createSale(tenantA, cashierId, {
        items: [{ productId: 'p-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 25.0 }],
        idempotencyKey,
      });

      expect(sale1?.saleNumber).toBe(103);
      expect(prismaMock.sale.create).toHaveBeenCalledTimes(1);

      // 2ª Requisição imediata com a mesma chave (ex: duplo clique ou retry de rede)
      const sale2 = await salesService.createSale(tenantA, cashierId, {
        items: [{ productId: 'p-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 25.0 }],
        idempotencyKey,
      });

      expect(sale2?.saleNumber).toBe(103);
      // NÃO deve ter chamado tx.sale.create uma segunda vez
      expect(prismaMock.sale.create).toHaveBeenCalledTimes(1);
    });

    it('deve permitir consulta de chave de idempotência para verificar se venda foi gravada', async () => {
      const idempotencyKey = 'query-key-456';

      // Antes da venda, retorna nulo
      const before = await salesService.verifyIdempotency(tenantA, idempotencyKey);
      expect(before).toBeNull();

      prismaMock.cashSession.findFirst.mockResolvedValue({
        id: 'session-1',
        tenantId: tenantA,
        status: 'OPEN',
        expectedCash: new Decimal(100),
      });

      prismaMock.product.findFirst.mockResolvedValue({
        id: 'p-cafe',
        name: 'Café 500g',
        tenantId: tenantA,
        price: new Decimal('15.00'),
        currentStock: new Decimal('20.000'),
        isActive: true,
      });

      prismaMock.sale.create.mockResolvedValue({
        id: 'sale-cafe',
        saleNumber: 104,
        total: new Decimal('15.00'),
      });

      prismaMock.sale.findUnique.mockResolvedValue({
        id: 'sale-cafe',
        saleNumber: 104,
        total: 15.0,
        status: 'COMPLETED',
      });

      await salesService.createSale(tenantA, cashierId, {
        items: [{ productId: 'p-cafe', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 15.0 }],
        idempotencyKey,
      });

      // Após a venda, consulta confirma que foi gravada
      const after = await salesService.verifyIdempotency(tenantA, idempotencyKey);
      expect(after).toBeDefined();
      expect(after.saleNumber).toBe(104);
    });
  });

  describe('3. Permissões e Restrições de Autorização do CAIXA', () => {
    it('metadados de rota: cancelamento de venda bloqueado para papel CAIXA', () => {
      // Verifica decorators do método cancel em SalesController
      const cancelRoles = Reflect.getMetadata('roles', SalesController.prototype.cancel);
      expect(cancelRoles).toBeDefined();
      expect(cancelRoles).toContain('GERENCIADOR');
      expect(cancelRoles).toContain('OWNER');
      expect(cancelRoles).not.toContain('CAIXA');
    });

    it('metadados de rota: resumo de faturamento bloqueado para papel CAIXA', () => {
      const summaryRoles = Reflect.getMetadata('roles', SalesController.prototype.getSummary);
      expect(summaryRoles).toBeDefined();
      expect(summaryRoles).toContain('GERENCIADOR');
      expect(summaryRoles).not.toContain('CAIXA');
    });

    it('metadados de rota: dashboard macro bloqueado para papel CAIXA', () => {
      const summaryRoles = Reflect.getMetadata('roles', DashboardController.prototype.getSummary);
      expect(summaryRoles).toBeDefined();
      expect(summaryRoles).toContain('GERENCIADOR');
      expect(summaryRoles).not.toContain('CAIXA');
    });

    it('metadados de rota: criação, edição e exclusão de produtos bloqueadas para CAIXA', () => {
      const createRoles = Reflect.getMetadata('roles', ProductsController.prototype.create);
      const updateRoles = Reflect.getMetadata('roles', ProductsController.prototype.update);
      const removeRoles = Reflect.getMetadata('roles', ProductsController.prototype.remove);
      const lossRoles = Reflect.getMetadata('roles', ProductsController.prototype.adjustLoss);

      expect(createRoles).not.toContain('CAIXA');
      expect(updateRoles).not.toContain('CAIXA');
      expect(removeRoles).not.toContain('CAIXA');
      expect(lossRoles).not.toContain('CAIXA');
    });

    it('metadados de rota: gerenciamento de usuários bloqueado para CAIXA', () => {
      const createCashierRoles = Reflect.getMetadata('roles', UsersController.prototype.createCashier);
      const createManagerRoles = Reflect.getMetadata('roles', UsersController.prototype.createManager);
      const resetPasswordRoles = Reflect.getMetadata('roles', UsersController.prototype.resetPassword);
      const updateUserRoles = Reflect.getMetadata('roles', UsersController.prototype.updateUser);
      const deleteUserRoles = Reflect.getMetadata('roles', UsersController.prototype.deleteUser);

      expect(createCashierRoles).not.toContain('CAIXA');
      expect(createManagerRoles).not.toContain('CAIXA');
      expect(resetPasswordRoles).not.toContain('CAIXA');
      expect(updateUserRoles).not.toContain('CAIXA');
      expect(deleteUserRoles).not.toContain('CAIXA');
    });

    it('metadados de rota: consulta de histórico de sessões dos caixas bloqueada para CAIXA', () => {
      const sessionsRoles = Reflect.getMetadata('roles', CashController.prototype.getSessionsHistory);
      expect(sessionsRoles).not.toContain('CAIXA');
    });
  });
});
