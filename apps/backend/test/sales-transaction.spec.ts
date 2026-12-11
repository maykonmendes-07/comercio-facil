import 'reflect-metadata';
import { describe, it, expect, beforeEach } from 'vitest';
import { SalesService } from '../src/modules/sales/sales.service';
import { PaymentMethodDto } from '../src/modules/sales/dto/create-sale.dto';
import { Prisma } from '@prisma/client';

describe('Fluxo Transacional de Vendas ACID (Prompt 06 - Fase 5)', () => {
  let mockPrisma: any;
  let service: SalesService;

  // Estado simulado do banco
  let activeCashSession: any;
  let productsDb: any[];
  let customersDb: any[];
  let salesDb: any[];
  let stockMovementsDb: any[];
  let receivablesDb: any[];

  beforeEach(() => {
    activeCashSession = {
      id: 'session-caixa-01',
      tenantId: 'tenant-hortifruti-1',
      operatorId: 'user-caixa',
      status: 'OPEN',
      expectedCash: new Prisma.Decimal('200.00'),
    };

    productsDb = [
      {
        id: 'prod-banana',
        tenantId: 'tenant-hortifruti-1',
        name: 'Banana Prata',
        unit: 'KG',
        price: new Prisma.Decimal('7.99'),
        currentStock: new Prisma.Decimal('152.350'),
        isActive: true,
      },
      {
        id: 'prod-maca',
        tenantId: 'tenant-hortifruti-1',
        name: 'Maçã Gala',
        unit: 'KG',
        price: new Prisma.Decimal('12.00'),
        currentStock: new Prisma.Decimal('100.000'),
        isActive: true,
      },
      {
        id: 'prod-laranja',
        tenantId: 'tenant-hortifruti-1',
        name: 'Laranja Pera',
        unit: 'UN',
        price: new Prisma.Decimal('4.00'),
        currentStock: new Prisma.Decimal('300.000'),
        isActive: true,
      },
    ];

    customersDb = [
      {
        id: 'customer-maria',
        tenantId: 'tenant-hortifruti-1',
        name: 'Dona Maria',
        currentDebt: new Prisma.Decimal('0.00'),
      },
    ];

    salesDb = [];
    stockMovementsDb = [];
    receivablesDb = [];

    mockPrisma = {
      cashSession: {
        findFirst: async ({ where }: any) => {
          if (where.tenantId === activeCashSession.tenantId && where.status === activeCashSession.status) {
            return activeCashSession;
          }
          return null;
        },
        update: async ({ data }: any) => {
          activeCashSession.expectedCash = data.expectedCash;
          return activeCashSession;
        },
      },
      product: {
        findFirst: async ({ where }: any) => {
          return productsDb.find(
            (p) => p.id === where.id && p.tenantId === where.tenantId && p.isActive,
          ) || null;
        },
        update: async ({ where, data }: any) => {
          const p = productsDb.find((item) => item.id === where.id);
          if (p) p.currentStock = data.currentStock;
          return p;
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
      sale: {
        create: async ({ data }: any) => {
          const s = {
            id: 'sale-001',
            saleNumber: 1,
            ...data,
            items: [],
            payments: [],
          };
          salesDb.push(s);
          return s;
        },
        findUnique: async () => {
          return salesDb[0];
        },
      },
      saleItem: {
        create: async ({ data }: any) => data,
      },
      payment: {
        create: async ({ data }: any) => data,
      },
      stockMovement: {
        create: async ({ data }: any) => {
          stockMovementsDb.push(data);
          return data;
        },
      },
      receivable: {
        create: async ({ data }: any) => {
          receivablesDb.push(data);
          return data;
        },
      },
      $transaction: async (callback: any) => callback(mockPrisma),
    };

    service = new SalesService(mockPrisma);
  });

  it('deve processar venda transacional com sucesso e calcular itens com pesagem fracionada (Exemplo R$ 42,78)', async () => {
    // Banana (2,350 kg × 7,99) = 18,78
    // Maçã (1,000 kg × 12,00) = 12,00
    // Laranja (3 un × 4,00) = 12,00
    // TOTAL: R$ 42,78 pago em DINHEIRO (CASH)
    const dto = {
      items: [
        { productId: 'prod-banana', quantity: 2.350 },
        { productId: 'prod-maca', quantity: 1.000 },
        { productId: 'prod-laranja', quantity: 3 },
      ],
      payments: [
        { method: PaymentMethodDto.CASH, amount: 42.78 },
      ],
    };

    const sale = await service.createSale('tenant-hortifruti-1', 'user-caixa', dto);

    expect(sale).toBeDefined();
    expect(sale?.total.toFixed(2)).toBe('42.78');

    // Abate de estoque
    const banana = productsDb.find((p) => p.id === 'prod-banana');
    expect(banana?.currentStock.toFixed(3)).toBe('150.000'); // 152.350 - 2.350 = 150.000 kg

    // Movimentações de estoque geradas
    expect(stockMovementsDb.length).toBe(3);
    expect(stockMovementsDb[0].quantity.toFixed(3)).toBe('-2.350');

    // Atualização de dinheiro em caixa (fundo de troco 200 + venda 42.78 = 242.78)
    expect(activeCashSession.expectedCash.toFixed(2)).toBe('242.78');
  });

  it('deve processar venda no Fiado incrementando saldo devedor do cliente e criando Receivable', async () => {
    const dto = {
      items: [
        { productId: 'prod-maca', quantity: 2.000 }, // 2 kg × R$ 12,00 = R$ 24,00
      ],
      payments: [
        { method: PaymentMethodDto.FIADO, amount: 24.00 },
      ],
      customerId: 'customer-maria',
    };

    const sale = await service.createSale('tenant-hortifruti-1', 'user-caixa', dto);

    expect(sale).toBeDefined();

    // Valida que o saldo devedor da cliente subiu para R$ 24,00
    const maria = customersDb.find((c) => c.id === 'customer-maria');
    expect(maria?.currentDebt.toFixed(2)).toBe('24.00');

    // Valida criação do registro de fiado
    expect(receivablesDb.length).toBe(1);
    expect(receivablesDb[0].originalAmount.toFixed(2)).toBe('24.00');

    // O dinheiro em caixa não deve ter sido alterado
    expect(activeCashSession.expectedCash.toFixed(2)).toBe('200.00');
  });

  it('REGRA CRÍTICA 16: deve bloquear a venda se não houver sessão de caixa aberta', async () => {
    activeCashSession.status = 'CLOSED';

    const dto = {
      items: [{ productId: 'prod-banana', quantity: 1 }],
      payments: [{ method: PaymentMethodDto.CASH, amount: 7.99 }],
    };

    await expect(service.createSale('tenant-hortifruti-1', 'user-caixa', dto)).rejects.toThrow(
      'Não há sessão de caixa aberta no momento',
    );
  });

  it('deve rejeitar se a soma dos pagamentos divergir do total da venda', async () => {
    const dto = {
      items: [{ productId: 'prod-maca', quantity: 1 }], // Total R$ 12,00
      payments: [{ method: PaymentMethodDto.CASH, amount: 10.00 }], // Pago apenas R$ 10,00
    };

    await expect(service.createSale('tenant-hortifruti-1', 'user-caixa', dto)).rejects.toThrow(
      'A soma dos pagamentos',
    );
  });

  it('deve exigir seleção de cliente quando houver pagamento em FIADO', async () => {
    const dto = {
      items: [{ productId: 'prod-maca', quantity: 1 }],
      payments: [{ method: PaymentMethodDto.FIADO, amount: 12.00 }],
      // customerId ausente
    };

    await expect(service.createSale('tenant-hortifruti-1', 'user-caixa', dto)).rejects.toThrow(
      'Para vendas na modalidade Fiado (Caderno Digital), a seleção de um cliente cadastrado é obrigatória.',
    );
  });
});
