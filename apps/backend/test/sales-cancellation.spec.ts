import 'reflect-metadata';
import { describe, it, expect, beforeEach } from 'vitest';
import { SalesService } from '../src/modules/sales/sales.service';
import { Prisma } from '@prisma/client';

describe('Cancelamento Auditado e Estorno de Estoque (Prompt 07 - Fase 6)', () => {
  let mockPrisma: any;
  let service: SalesService;

  let activeCashSession: any;
  let productsDb: any[];
  let customersDb: any[];
  let salesDb: any[];
  let stockMovementsDb: any[];
  let cashMovementsDb: any[];
  let receivablesDb: any[];

  beforeEach(() => {
    activeCashSession = {
      id: 'session-caixa-01',
      tenantId: 'tenant-hortifruti-1',
      status: 'OPEN',
      expectedCash: new Prisma.Decimal('242.78'), // Inclui os R$ 42,78 da venda
    };

    productsDb = [
      {
        id: 'prod-banana',
        tenantId: 'tenant-hortifruti-1',
        name: 'Banana Prata',
        currentStock: new Prisma.Decimal('150.000'), // Após a venda (era 152.350)
      },
    ];

    customersDb = [
      {
        id: 'customer-maria',
        tenantId: 'tenant-hortifruti-1',
        currentDebt: new Prisma.Decimal('50.00'),
      },
    ];

    stockMovementsDb = [];
    cashMovementsDb = [];
    receivablesDb = [
      {
        id: 'rec-01',
        saleId: 'sale-002',
        status: 'PENDING',
        originalAmount: new Prisma.Decimal('50.00'),
      },
    ];

    salesDb = [
      {
        id: 'sale-001',
        tenantId: 'tenant-hortifruti-1',
        saleNumber: 101,
        cashSessionId: 'session-caixa-01',
        subtotal: new Prisma.Decimal('18.78'),
        total: new Prisma.Decimal('18.78'),
        status: 'COMPLETED',
        cancellationReason: null,
        cancelledAt: null,
        items: [
          {
            id: 'item-1',
            productId: 'prod-banana',
            quantity: new Prisma.Decimal('2.350'),
            unitPrice: new Prisma.Decimal('7.99'),
            totalPrice: new Prisma.Decimal('18.78'),
          },
        ],
        payments: [
          {
            id: 'pay-1',
            method: 'CASH',
            amount: new Prisma.Decimal('18.78'),
          },
        ],
        receivables: [],
      },
      {
        id: 'sale-002',
        tenantId: 'tenant-hortifruti-1',
        saleNumber: 102,
        cashSessionId: 'session-caixa-01',
        customerId: 'customer-maria',
        subtotal: new Prisma.Decimal('50.00'),
        total: new Prisma.Decimal('50.00'),
        status: 'COMPLETED',
        items: [],
        payments: [
          {
            id: 'pay-2',
            method: 'FIADO',
            amount: new Prisma.Decimal('50.00'),
          },
        ],
        receivables: [receivablesDb[0]],
      },
    ];

    mockPrisma = {
      sale: {
        findFirst: async ({ where }: any) => {
          return salesDb.find((s) => s.id === where.id && s.tenantId === where.tenantId) || null;
        },
        update: async ({ where, data }: any) => {
          const s = salesDb.find((item) => item.id === where.id);
          if (s) Object.assign(s, data);
          return s;
        },
      },
      product: {
        findUnique: async ({ where }: any) => {
          return productsDb.find((p) => p.id === where.id) || null;
        },
        update: async ({ where, data }: any) => {
          const p = productsDb.find((item) => item.id === where.id);
          if (p) p.currentStock = data.currentStock;
          return p;
        },
      },
      cashSession: {
        findFirst: async ({ where }: any) => {
          if (where.tenantId === activeCashSession.tenantId) return activeCashSession;
          return null;
        },
        update: async ({ data }: any) => {
          activeCashSession.expectedCash = data.expectedCash;
          return activeCashSession;
        },
      },
      customer: {
        findFirst: async ({ where }: any) => {
          return customersDb.find((c) => c.id === where.id && c.tenantId === where.tenantId) || null;
        },
        update: async ({ where, data }: any) => {
          const c = customersDb.find((item) => item.id === where.id);
          if (c) c.currentDebt = data.currentDebt;
          return c;
        },
      },
      receivable: {
        update: async ({ where, data }: any) => {
          const r = receivablesDb.find((item) => item.id === where.id);
          if (r) Object.assign(r, data);
          return r;
        },
      },
      stockMovement: {
        create: async ({ data }: any) => {
          stockMovementsDb.push(data);
          return data;
        },
      },
      cashMovement: {
        create: async ({ data }: any) => {
          cashMovementsDb.push(data);
          return data;
        },
      },
      auditLog: {
        create: async ({ data }: any) => data,
      },
      $transaction: async (cb: any) => cb(mockPrisma),
    };

    service = new SalesService(mockPrisma);
  });

  it('deve cancelar a venda com sucesso, registrar motivo, estornar estoque e deduzir dinheiro do caixa', async () => {
    const reason = 'Cliente desistiu da compra no ato';
    const cancelled = await service.cancelSale('tenant-hortifruti-1', 'sale-001', 'user-dono', reason);

    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancellationReason).toBe(reason);
    expect(cancelled.cancelledAt).toBeDefined();

    // Reversão de estoque: 150.000 + 2.350 = 152.350 kg
    const banana = productsDb.find((p) => p.id === 'prod-banana');
    expect(banana?.currentStock.toFixed(3)).toBe('152.350');

    // Movimentação de estoque do tipo RETURN (estorno)
    expect(stockMovementsDb.length).toBe(1);
    expect(stockMovementsDb[0].type).toBe('RETURN');
    expect(stockMovementsDb[0].quantity.toFixed(3)).toBe('2.350');

    // Dedução do dinheiro em caixa: 242.78 - 18.78 = 224.00
    expect(activeCashSession.expectedCash.toFixed(2)).toBe('224.00');
    expect(cashMovementsDb.length).toBe(1);
    expect(cashMovementsDb[0].type).toBe('BLEED');
    expect(cashMovementsDb[0].amount.toFixed(2)).toBe('18.78');
  });

  it('deve estornar venda a fiado cancelando receivable e deduzindo débito do cliente', async () => {
    const reason = 'Lançamento em duplicidade';
    const cancelled = await service.cancelSale('tenant-hortifruti-1', 'sale-002', 'user-dono', reason);

    expect(cancelled.status).toBe('CANCELLED');

    // Débito do cliente Maria deve ter retornado a R$ 0,00
    const maria = customersDb.find((c) => c.id === 'customer-maria');
    expect(maria?.currentDebt.toFixed(2)).toBe('0.00');

    // Título de fiado deve ter sido cancelado
    expect(receivablesDb[0].status).toBe('CANCELLED');
  });

  it('deve impedir o cancelamento duplo de uma venda já cancelada', async () => {
    salesDb[0].status = 'CANCELLED';

    await expect(
      service.cancelSale('tenant-hortifruti-1', 'sale-001', 'user-dono', 'Tentativa repetida'),
    ).rejects.toThrow('Esta venda já foi cancelada anteriormente.');
  });

  it('deve rejeitar se a venda pertencer a outro tenant', async () => {
    await expect(
      service.cancelSale('tenant-outro', 'sale-001', 'user-dono', 'Tentativa indevida'),
    ).rejects.toThrow('não encontrada para cancelamento');
  });
});
