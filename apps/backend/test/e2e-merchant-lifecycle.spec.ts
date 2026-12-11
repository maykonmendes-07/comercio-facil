import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CashService } from '../src/modules/cash/cash.service';
import { SalesService } from '../src/modules/sales/sales.service';
import { ReceivablesService } from '../src/modules/receivables/receivables.service';
import { ProductsService } from '../src/modules/products/products.service';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';
import {
  CashSessionStatus,
  CashMovementType,
  SaleStatus,
  ReceivableStatus,
  StockMovementType,
  PaymentMethod,
  ProductUnit,
  Prisma,
} from '@prisma/client';
import Decimal from 'decimal.js';

describe('E2E — Ciclo de Vida Operacional Completo do Pequeno Comércio', () => {
  let mockPrisma: any;
  let cashService: CashService;
  let salesService: SalesService;
  let receivablesService: ReceivablesService;
  let productsService: ProductsService;
  let dashboardService: DashboardService;

  const TENANT_ID = 'tenant-hortifruti-sao-jose';
  const OPERATOR_ID = 'user-operador-caixa-1';
  const OWNER_ID = 'user-dono-proprietario-1';
  const CASH_SESSION_ID = 'session-caixa-01';
  const CUSTOMER_ID = 'customer-dona-maria';
  const PROD_BANANA_ID = 'prod-banana-prata';
  const PROD_TOMATE_ID = 'prod-tomate-italiano';

  beforeEach(() => {
    mockPrisma = {
      cashSession: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      cashMovement: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      product: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      stockMovement: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      sale: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        aggregate: vi.fn(),
      },
      saleItem: {
        create: vi.fn(),
        groupBy: vi.fn(),
      },
      payment: {
        create: vi.fn(),
      },
      customer: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      receivable: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        aggregate: vi.fn(),
      },
      receivablePayment: {
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    cashService = new CashService(mockPrisma);
    salesService = new SalesService(mockPrisma);
    receivablesService = new ReceivablesService(mockPrisma);
    productsService = new ProductsService(mockPrisma);
    dashboardService = new DashboardService(mockPrisma);
  });

  it('deve executar o fluxo comercial diário completo sem quebras ou inconsistências', async () => {
    // =========================================================================
    // PASSO 1: Abertura da Sessão de Caixa com Fundo de Troco (R$ 200,00)
    // =========================================================================
    mockPrisma.cashSession.findFirst.mockResolvedValueOnce(null); // Nenhum caixa aberto
    mockPrisma.cashSession.create.mockResolvedValue({
      id: CASH_SESSION_ID,
      tenantId: TENANT_ID,
      operatorId: OPERATOR_ID,
      initialFloat: new Prisma.Decimal('200.00'),
      expectedCash: new Prisma.Decimal('200.00'),
      status: CashSessionStatus.OPEN,
      openedAt: new Date(),
    });

    const openSession = await cashService.openSession(TENANT_ID, OPERATOR_ID, {
      initialFloat: 200.0,
      notes: 'Abertura de caixa com R$ 200 em notas miúdas para troco',
    });

    expect(openSession.id).toBe(CASH_SESSION_ID);
    expect(new Decimal(openSession.expectedCash.toString()).toFixed(2)).toBe('200.00');
    expect(openSession.status).toBe(CashSessionStatus.OPEN);

    // =========================================================================
    // PASSO 2: Venda à Vista no PDV com Troco e Baixa Fracionada de Estoque
    // Banana: 2,350 kg × R$ 7,99/kg = R$ 18,78
    // Estoque inicial: 50,000 kg -> Estoque final: 47,650 kg
    // Pagamento em Dinheiro: R$ 18,78 -> Gaveta passa a esperar R$ 218,78
    // =========================================================================
    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: CASH_SESSION_ID,
      tenantId: TENANT_ID,
      status: CashSessionStatus.OPEN,
      expectedCash: new Prisma.Decimal('200.00'),
    });

    const mockBanana = {
      id: PROD_BANANA_ID,
      tenantId: TENANT_ID,
      name: 'Banana Prata',
      unit: ProductUnit.KG,
      price: new Prisma.Decimal('7.99'),
      currentStock: new Prisma.Decimal('50.000'),
      isActive: true,
    };
    mockPrisma.product.findFirst.mockResolvedValue(mockBanana);

    mockPrisma.sale.create.mockResolvedValue({
      id: 'sale-001',
      tenantId: TENANT_ID,
      saleNumber: 101,
      total: new Prisma.Decimal('18.78'),
      status: SaleStatus.COMPLETED,
    });
    mockPrisma.sale.findUnique.mockResolvedValueOnce({
      id: 'sale-001',
      tenantId: TENANT_ID,
      saleNumber: 101,
      total: new Prisma.Decimal('18.78'),
      status: SaleStatus.COMPLETED,
      items: [],
      payments: [],
    });

    const saleResult = await salesService.createSale(
      TENANT_ID,
      OPERATOR_ID,
      {
        items: [{ productId: PROD_BANANA_ID, quantity: 2.35 }],
        payments: [{ method: 'CASH' as any, amount: 18.78 }],
      },
    );

    expect(new Decimal(saleResult.total.toString()).toFixed(2)).toBe('18.78');

    // Verifica que o estoque da Banana baixou com precisão de 3 casas
    expect(mockPrisma.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: PROD_BANANA_ID },
      }),
    );
    const prodUpdate = mockPrisma.product.update.mock.calls.find((c: any) => c[0].where.id === PROD_BANANA_ID)[0];
    expect(new Decimal(prodUpdate.data.currentStock.toString()).toFixed(3)).toBe('47.650');

    // Verifica que a gaveta foi incrementada com o dinheiro recebido
    expect(mockPrisma.cashSession.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CASH_SESSION_ID },
      }),
    );
    const cashUpdate = mockPrisma.cashSession.update.mock.calls[0][0];
    expect(new Decimal(cashUpdate.data.expectedCash.toString()).toFixed(2)).toBe('218.78');

    // =========================================================================
    // PASSO 3: Venda a Prazo (Fiado) para Dona Maria
    // Tomate Italiano: 3,000 kg × R$ 8,50/kg = R$ 25,50
    // Dívida da cliente sobe de R$ 50,00 para R$ 75,50
    // Cria título a receber com remainingBalance = R$ 25,50
    // =========================================================================
    const mockTomate = {
      id: PROD_TOMATE_ID,
      tenantId: TENANT_ID,
      name: 'Tomate Italiano',
      unit: ProductUnit.KG,
      price: new Prisma.Decimal('8.50'),
      costPrice: new Prisma.Decimal('4.50'),
      currentStock: new Prisma.Decimal('30.000'),
      isActive: true,
    };
    mockPrisma.product.findFirst.mockResolvedValue(mockTomate);

    const mockCustomer = {
      id: CUSTOMER_ID,
      tenantId: TENANT_ID,
      name: 'Dona Maria',
      creditLimit: new Prisma.Decimal('200.00'),
      currentDebt: new Prisma.Decimal('50.00'),
    };
    mockPrisma.customer.findFirst.mockResolvedValue(mockCustomer);

    mockPrisma.sale.create.mockResolvedValue({
      id: 'sale-002',
      tenantId: TENANT_ID,
      saleNumber: 102,
      total: new Prisma.Decimal('25.50'),
      status: SaleStatus.COMPLETED,
    });
    mockPrisma.sale.findUnique.mockResolvedValueOnce({
      id: 'sale-002',
      tenantId: TENANT_ID,
      saleNumber: 102,
      total: new Prisma.Decimal('25.50'),
      status: SaleStatus.COMPLETED,
      items: [],
      payments: [],
    });

    await salesService.createSale(
      TENANT_ID,
      OPERATOR_ID,
      {
        customerId: CUSTOMER_ID,
        items: [{ productId: PROD_TOMATE_ID, quantity: 3.0 }],
        payments: [{ method: 'FIADO' as any, amount: 25.5 }],
      },
    );

    // Valida que o título a receber foi gerado
    expect(mockPrisma.receivable.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: TENANT_ID,
          customerId: CUSTOMER_ID,
          saleId: 'sale-002',
          status: ReceivableStatus.PENDING,
        }),
      }),
    );
    const recCreate = mockPrisma.receivable.create.mock.calls[0][0];
    expect(new Decimal(recCreate.data.originalAmount.toString()).toFixed(2)).toBe('25.50');
    expect(new Decimal(recCreate.data.remainingBalance.toString()).toFixed(2)).toBe('25.50');

    // Valida que a dívida corrente da cliente subiu
    expect(mockPrisma.customer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CUSTOMER_ID },
      }),
    );
    const custUpdate = mockPrisma.customer.update.mock.calls[0][0];
    expect(new Decimal(custUpdate.data.currentDebt.toString()).toFixed(2)).toBe('75.50');

    // =========================================================================
    // PASSO 4: Quitação Parcial de Fiado em Dinheiro na Boca do Caixa
    // Dona Maria paga R$ 15,50 em dinheiro para abater o título
    // Saldo remanescente do título passa para R$ 10,00 (PARTIALLY_PAID)
    // Dívida da cliente cai para R$ 60,00
    // Dinheiro na gaveta passa de R$ 218,78 para R$ 234,28
    // =========================================================================
    const mockReceivable = {
      id: 'rec-001',
      tenantId: TENANT_ID,
      customerId: CUSTOMER_ID,
      originalAmount: new Prisma.Decimal('25.50'),
      remainingBalance: new Prisma.Decimal('25.50'),
      status: ReceivableStatus.PENDING,
      customer: {
        id: CUSTOMER_ID,
        name: 'Dona Maria',
        currentDebt: new Prisma.Decimal('75.50'),
      },
    };
    mockPrisma.receivable.findFirst.mockResolvedValue(mockReceivable);

    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: CASH_SESSION_ID,
      tenantId: TENANT_ID,
      status: CashSessionStatus.OPEN,
      expectedCash: new Prisma.Decimal('218.78'),
    });

    mockPrisma.receivable.update.mockResolvedValue({
      ...mockReceivable,
      remainingBalance: new Prisma.Decimal('10.00'),
      status: ReceivableStatus.PARTIALLY_PAID,
    });
    mockPrisma.customer.update.mockResolvedValue({
      id: CUSTOMER_ID,
      name: 'Dona Maria',
      currentDebt: new Prisma.Decimal('60.00'),
    });

    const paymentResult = await receivablesService.payReceivable(
      TENANT_ID,
      'rec-001',
      {
        amount: 15.5,
        paymentMethod: PaymentMethod.CASH,
        notes: 'Abatimento em dinheiro no balcão',
      },
      OPERATOR_ID,
    );

    expect(new Decimal(paymentResult.receivable.remainingBalance.toString()).toFixed(2)).toBe('10.00');
    expect(new Decimal(paymentResult.customer.currentDebt.toString()).toFixed(2)).toBe('60.00');

    // Valida incremento na gaveta de caixa
    expect(mockPrisma.cashSession.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CASH_SESSION_ID },
      }),
    );
    const cashUpdate2 = mockPrisma.cashSession.update.mock.calls[1][0];
    expect(new Decimal(cashUpdate2.data.expectedCash.toString()).toFixed(2)).toBe('234.28');

    // =========================================================================
    // PASSO 5: Descarte Auditado de Perecíveis (Perda por Apodrecimento)
    // 2,000 kg de Tomate apodreceram por calor excessivo
    // Estoque baixa de 27,000 para 25,000 kg
    // Custo financeiro apurado: 2 kg * R$ 4,50 (custo) = R$ 9,00 de prejuízo
    // =========================================================================
    mockPrisma.product.findFirst.mockResolvedValue({
      ...mockTomate,
      currentStock: new Prisma.Decimal('27.000'),
    });
    mockPrisma.product.update.mockResolvedValue({
      ...mockTomate,
      currentStock: new Prisma.Decimal('25.000'),
    });
    mockPrisma.stockMovement.create.mockResolvedValue({
      id: 'mov-loss-01',
      productId: PROD_TOMATE_ID,
      type: StockMovementType.LOSS,
      quantity: new Prisma.Decimal('-2.000'),
      reason: 'Perda/Avaria: Apodrecimento por calor',
      createdAt: new Date(),
    });

    const lossResult = await productsService.adjustLoss(TENANT_ID, PROD_TOMATE_ID, {
      quantity: 2.0,
      reason: 'Apodrecimento por calor',
    });

    expect(lossResult.product.previousStock).toBe('27.000');
    expect(lossResult.product.currentStock).toBe('25.000');
    expect(lossResult.loss.financialLoss).toBe('9.00');

    // =========================================================================
    // PASSO 6: Cancelamento Auditado de Venda pelo Proprietário
    // Venda #101 (R$ 18,78) é estornada
    // Banana (2,350 kg) é devolvida ao estoque (47,650 -> 50,000 kg)
    // Sangria de estorno no caixa: R$ 234,28 - R$ 18,78 = R$ 215,50
    // =========================================================================
    mockPrisma.sale.findFirst.mockResolvedValue({
      id: 'sale-001',
      tenantId: TENANT_ID,
      saleNumber: 101,
      total: new Prisma.Decimal('18.78'),
      status: SaleStatus.COMPLETED,
      items: [
        {
          productId: PROD_BANANA_ID,
          quantity: new Prisma.Decimal('2.350'),
          product: { id: PROD_BANANA_ID, currentStock: new Prisma.Decimal('47.650') },
        },
      ],
      payments: [
        {
          method: 'CASH',
          amount: new Prisma.Decimal('18.78'),
        },
      ],
    });

    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: CASH_SESSION_ID,
      tenantId: TENANT_ID,
      status: CashSessionStatus.OPEN,
      expectedCash: new Prisma.Decimal('234.28'),
    });

    mockPrisma.product.findUnique.mockResolvedValueOnce({
      id: PROD_BANANA_ID,
      tenantId: TENANT_ID,
      name: 'Banana Prata',
      unit: ProductUnit.KG,
      currentStock: new Prisma.Decimal('47.650'),
    });

    mockPrisma.sale.update.mockResolvedValueOnce({
      id: 'sale-001',
      tenantId: TENANT_ID,
      saleNumber: 101,
      total: new Prisma.Decimal('18.78'),
      status: SaleStatus.CANCELLED,
      cancellationReason: 'Cliente desistiu antes de embalar',
      cancelledAt: new Date(),
    });

    const cancelResult = await salesService.cancelSale(
      TENANT_ID,
      'sale-001',
      { reason: 'Cliente desistiu antes de embalar' },
      OWNER_ID,
    );

    expect(cancelResult.status).toBe(SaleStatus.CANCELLED);
    expect(cancelResult.cancellationReason).toBe('Cliente desistiu antes de embalar');

    // Valida estorno de estoque em StockMovement
    expect(mockPrisma.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'RETURN',
          productId: PROD_BANANA_ID,
        }),
      }),
    );

    // Valida sangria de estorno no caixa
    expect(mockPrisma.cashMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'BLEED',
          cashSessionId: CASH_SESSION_ID,
        }),
      }),
    );

    // =========================================================================
    // PASSO 7: Fechamento Cego de Caixa (Contagem sem ver o esperado)
    // O operador conta R$ 215,50 na gaveta
    // Sistema compara: Contado (R$ 215,50) - Esperado (R$ 215,50) = Diferença R$ 0,00
    // Caixa é encerrado (CLOSED) sem quebra
    // =========================================================================
    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: CASH_SESSION_ID,
      tenantId: TENANT_ID,
      operatorId: OPERATOR_ID,
      status: CashSessionStatus.OPEN,
      expectedCash: new Prisma.Decimal('215.50'),
    });

    mockPrisma.cashSession.update.mockResolvedValue({
      id: CASH_SESSION_ID,
      status: CashSessionStatus.CLOSED,
      countedCash: new Prisma.Decimal('215.50'),
      expectedCash: new Prisma.Decimal('215.50'),
      difference: new Prisma.Decimal('0.00'),
      closedAt: new Date(),
    });

    const closeResult = await cashService.closeSession(
      TENANT_ID,
      CASH_SESSION_ID,
      {
        countedCash: 215.5,
        notes: 'Fechamento perfeito sem quebra de caixa',
      },
    );

    expect(closeResult.status).toBe(CashSessionStatus.CLOSED);
    expect(new Decimal(closeResult.difference.toString()).toFixed(2)).toBe('0.00');

    // =========================================================================
    // PASSO 8: Consulta Consolidada do Dashboard Gerencial
    // =========================================================================
    mockPrisma.sale.findMany.mockResolvedValue([{ total: new Prisma.Decimal('25.50') }]);
    mockPrisma.sale.aggregate.mockResolvedValue({
      _sum: { total: new Prisma.Decimal('25.50') },
      _count: { _all: 1 },
    });
    mockPrisma.receivable.aggregate.mockResolvedValue({
      _sum: { remainingBalance: new Prisma.Decimal('10.00') },
      _count: { _all: 1 },
    });
    mockPrisma.cashSession.findFirst.mockResolvedValue(null); // Caixa agora fechado
    mockPrisma.product.findMany.mockResolvedValueOnce([
      {
        id: PROD_BANANA_ID,
        name: 'Banana Prata',
        unit: ProductUnit.KG,
        currentStock: new Prisma.Decimal('50.000'),
        minStock: new Prisma.Decimal('15.000'),
      },
      {
        id: PROD_TOMATE_ID,
        name: 'Tomate Italiano',
        unit: ProductUnit.KG,
        currentStock: new Prisma.Decimal('25.000'),
        minStock: new Prisma.Decimal('10.000'),
      },
    ]).mockResolvedValueOnce([
      { id: PROD_TOMATE_ID, name: 'Tomate Italiano', unit: ProductUnit.KG },
    ]);
    mockPrisma.saleItem.groupBy.mockResolvedValue([
      {
        productId: PROD_TOMATE_ID,
        _sum: {
          quantity: new Prisma.Decimal('3.000'),
          totalPrice: new Prisma.Decimal('25.50'),
        },
      },
    ]);

    const dashboard = await dashboardService.getSummary(TENANT_ID);

    expect(dashboard.today.revenue).toBe('25.50');
    expect(dashboard.today.salesCount).toBe(1);
    expect(dashboard.receivables.totalPending).toBe('10.00');
    expect(dashboard.cashSession).toBeNull(); // Caixa já fechado
    expect(dashboard.topSellingProducts[0].name).toBe('Tomate Italiano');
    expect(dashboard.topSellingProducts[0].totalRevenue).toBe('25.50');
  });
});
