import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';
import { SaleStatus, ReceivableStatus, CashSessionStatus, ProductUnit, Prisma } from '@prisma/client';

describe('DashboardService — Indicadores Gerenciais e Agregações', () => {
  let service: DashboardService;
  let mockPrisma: any;

  const TENANT_ID = 'tenant-hortifruti-1';

  beforeEach(() => {
    mockPrisma = {
      sale: {
        findMany: vi.fn(),
        aggregate: vi.fn(),
      },
      receivable: {
        aggregate: vi.fn(),
      },
      cashSession: {
        findFirst: vi.fn(),
      },
      product: {
        findMany: vi.fn(),
      },
      saleItem: {
        groupBy: vi.fn(),
      },
    };

    service = new DashboardService(mockPrisma);
  });

  it('deve calcular métricas consolidadas de hoje, mês, fiado e caixa ativo com precisão', async () => {
    // 1. Vendas de Hoje
    mockPrisma.sale.findMany.mockResolvedValue([
      { total: new Prisma.Decimal('100.50') },
      { total: new Prisma.Decimal('49.50') },
    ]);

    // 2. Faturamento Mês
    mockPrisma.sale.aggregate.mockResolvedValue({
      _sum: { total: new Prisma.Decimal('42350.00') },
      _count: { _all: 350 },
    });

    // 3. Fiado Pendente
    mockPrisma.receivable.aggregate.mockResolvedValue({
      _sum: { remainingBalance: new Prisma.Decimal('2410.00') },
      _count: { _all: 18 },
    });

    // 4. Caixa Ativo
    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: 'session-open-1',
      status: CashSessionStatus.OPEN,
      openedAt: new Date('2026-10-08T08:00:00Z'),
      expectedCash: new Prisma.Decimal('350.00'),
      operator: { id: 'user-1', name: 'Carlos Caixa' },
    });

    // 5. Produtos para Alerta de Estoque
    mockPrisma.product.findMany
      .mockResolvedValueOnce([
        {
          id: 'prod-1',
          name: 'Tomate Italiano',
          unit: ProductUnit.KG,
          currentStock: new Prisma.Decimal('2.500'),
          minStock: new Prisma.Decimal('10.000'),
        },
        {
          id: 'prod-2',
          name: 'Cebola Roxa',
          unit: ProductUnit.KG,
          currentStock: new Prisma.Decimal('0.000'),
          minStock: new Prisma.Decimal('5.000'),
        },
        {
          id: 'prod-3',
          name: 'Banana Prata',
          unit: ProductUnit.KG,
          currentStock: new Prisma.Decimal('45.000'),
          minStock: new Prisma.Decimal('15.000'),
        },
      ])
      // 6. Produtos para Top Mais Vendidos
      .mockResolvedValueOnce([
        { id: 'prod-banana', name: 'Banana Prata', unit: ProductUnit.KG },
        { id: 'prod-maca', name: 'Maçã Gala', unit: ProductUnit.KG },
      ]);

    // Top itens vendidos
    mockPrisma.saleItem.groupBy.mockResolvedValue([
      {
        productId: 'prod-banana',
        _sum: {
          quantity: new Prisma.Decimal('120.500'),
          totalPrice: new Prisma.Decimal('962.80'),
        },
      },
      {
        productId: 'prod-maca',
        _sum: {
          quantity: new Prisma.Decimal('45.000'),
          totalPrice: new Prisma.Decimal('540.00'),
        },
      },
    ]);

    const result = await service.getSummary(TENANT_ID);

    // Verificação de Vendas Hoje
    expect(result.today.revenue).toBe('150.00');
    expect(result.today.salesCount).toBe(2);
    expect(result.today.averageTicket).toBe('75.00');

    // Verificação de Faturamento do Mês
    expect(result.month.revenue).toBe('42350.00');
    expect(result.month.salesCount).toBe(350);

    // Verificação de Fiado
    expect(result.receivables.totalPending).toBe('2410.00');
    expect(result.receivables.pendingCount).toBe(18);

    // Verificação de Caixa
    expect(result.cashSession).not.toBeNull();
    expect(result.cashSession?.operatorName).toBe('Carlos Caixa');
    expect(result.cashSession?.expectedCash).toBe('350.00');

    // Verificação de Alertas de Estoque Baixo (Tomate e Cebola)
    expect(result.lowStockAlerts).toHaveLength(2);
    expect(result.lowStockAlerts[0].name).toBe('Tomate Italiano');
    expect(result.lowStockAlerts[0].isOutOfStock).toBe(false);
    expect(result.lowStockAlerts[1].name).toBe('Cebola Roxa');
    expect(result.lowStockAlerts[1].isOutOfStock).toBe(true); // 0.000 kg

    // Verificação dos Top Produtos
    expect(result.topSellingProducts).toHaveLength(2);
    expect(result.topSellingProducts[0].name).toBe('Banana Prata');
    expect(result.topSellingProducts[0].totalRevenue).toBe('962.80');
    expect(result.topSellingProducts[0].totalQuantity).toBe('120.500');
  });

  it('deve retornar zeros seguros quando não houver vendas hoje ou mês', async () => {
    mockPrisma.sale.findMany.mockResolvedValue([]);
    mockPrisma.sale.aggregate.mockResolvedValue({
      _sum: { total: null },
      _count: { _all: 0 },
    });
    mockPrisma.receivable.aggregate.mockResolvedValue({
      _sum: { remainingBalance: null },
      _count: { _all: 0 },
    });
    mockPrisma.cashSession.findFirst.mockResolvedValue(null);
    mockPrisma.product.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    mockPrisma.saleItem.groupBy.mockResolvedValue([]);

    const result = await service.getSummary(TENANT_ID);

    expect(result.today.revenue).toBe('0.00');
    expect(result.today.salesCount).toBe(0);
    expect(result.today.averageTicket).toBe('0.00');
    expect(result.month.revenue).toBe('0.00');
    expect(result.month.salesCount).toBe(0);
    expect(result.receivables.totalPending).toBe('0.00');
    expect(result.cashSession).toBeNull();
    expect(result.lowStockAlerts).toHaveLength(0);
    expect(result.topSellingProducts).toHaveLength(0);
  });
});
