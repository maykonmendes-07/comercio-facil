import 'reflect-metadata';
import { describe, it, expect, beforeEach } from 'vitest';
import { SalesService } from '../src/modules/sales/sales.service';
import { PaymentMethodDto } from '../src/modules/sales/dto/create-sale.dto';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';

describe('PROMPT 07 — Integridade de Vendas, Pagamentos, Caixa e Estoque', () => {
  let mockPrisma: any;
  let service: SalesService;

  // Banco de dados simulado em memória
  let cashSessionsDb: any[];
  let productsDb: any[];
  let customersDb: any[];
  let salesDb: any[];
  let saleItemsDb: any[];
  let paymentsDb: any[];
  let stockMovementsDb: any[];
  let cashMovementsDb: any[];
  let receivablesDb: any[];
  let auditLogsDb: any[];

  const TENANT_A = 'tenant-mercado-central';
  const TENANT_B = 'tenant-padaria-b';
  const OPERATOR_ID = 'user-operador-01';

  beforeEach(() => {
    cashSessionsDb = [
      {
        id: 'session-caixa-01',
        tenantId: TENANT_A,
        operatorId: OPERATOR_ID,
        status: 'OPEN',
        initialFloat: new Prisma.Decimal('100.00'),
        expectedCash: new Prisma.Decimal('100.00'), // Fundo inicial de troco
      },
      {
        id: 'session-caixa-b',
        tenantId: TENANT_B,
        operatorId: 'user-b',
        status: 'OPEN',
        initialFloat: new Prisma.Decimal('50.00'),
        expectedCash: new Prisma.Decimal('50.00'),
      },
    ];

    productsDb = [
      {
        id: 'prod-arroz',
        tenantId: TENANT_A,
        name: 'Arroz 5kg',
        unit: 'PACK',
        price: new Prisma.Decimal('29.90'),
        currentStock: new Prisma.Decimal('50.000'),
        isActive: true,
      },
      {
        id: 'prod-banana',
        tenantId: TENANT_A,
        name: 'Banana Prata',
        unit: 'KG',
        price: new Prisma.Decimal('8.00'),
        currentStock: new Prisma.Decimal('100.000'),
        isActive: true,
      },
      {
        id: 'prod-outro-tenant',
        tenantId: TENANT_B,
        name: 'Pão Francês',
        unit: 'KG',
        price: new Prisma.Decimal('15.00'),
        currentStock: new Prisma.Decimal('20.000'),
        isActive: true,
      },
    ];

    customersDb = [
      {
        id: 'cust-joao',
        tenantId: TENANT_A,
        name: 'João Silva',
        currentDebt: new Prisma.Decimal('0.00'),
      },
      {
        id: 'cust-outro-tenant',
        tenantId: TENANT_B,
        name: 'Carlos Tenant B',
        currentDebt: new Prisma.Decimal('0.00'),
      },
    ];

    salesDb = [];
    saleItemsDb = [];
    paymentsDb = [];
    stockMovementsDb = [];
    cashMovementsDb = [];
    receivablesDb = [];
    auditLogsDb = [];

    mockPrisma = {
      cashSession: {
        findFirst: async ({ where }: any) => {
          return cashSessionsDb.find(
            (cs) =>
              cs.tenantId === where.tenantId &&
              (!where.status || cs.status === where.status) &&
              (!where.id || cs.id === where.id),
          ) || null;
        },
        update: async ({ where, data }: any) => {
          const s = cashSessionsDb.find((item) => item.id === where.id);
          if (s) Object.assign(s, data);
          return s;
        },
      },
      product: {
        findFirst: async ({ where }: any) => {
          return productsDb.find(
            (p) =>
              p.id === where.id &&
              p.tenantId === where.tenantId &&
              (where.isActive === undefined || p.isActive === where.isActive),
          ) || null;
        },
        findUnique: async ({ where }: any) => {
          return productsDb.find((p) => p.id === where.id) || null;
        },
        update: async ({ where, data }: any) => {
          const p = productsDb.find((item) => item.id === where.id);
          if (p) Object.assign(p, data);
          return p;
        },
      },
      customer: {
        findFirst: async ({ where }: any) => {
          return customersDb.find(
            (c) => c.id === where.id && c.tenantId === where.tenantId,
          ) || null;
        },
        update: async ({ where, data }: any) => {
          const c = customersDb.find((item) => item.id === where.id);
          if (c) Object.assign(c, data);
          return c;
        },
      },
      sale: {
        create: async ({ data }: any) => {
          const s = {
            id: `sale-${salesDb.length + 1}`,
            saleNumber: salesDb.length + 101,
            ...data,
            items: [],
            payments: [],
            receivables: [],
          };
          salesDb.push(s);
          return s;
        },
        findUnique: async ({ where }: any) => {
          const s = salesDb.find((item) => item.id === where.id);
          if (!s) return null;
          return {
            ...s,
            items: saleItemsDb.filter((it) => it.saleId === s.id),
            payments: paymentsDb.filter((p) => p.saleId === s.id),
          };
        },
        findFirst: async ({ where }: any) => {
          const s = salesDb.find(
            (item) => item.id === where.id && item.tenantId === where.tenantId,
          );
          if (!s) return null;
          return {
            ...s,
            items: saleItemsDb.filter((it) => it.saleId === s.id),
            payments: paymentsDb.filter((p) => p.saleId === s.id),
            receivables: receivablesDb.filter((r) => r.saleId === s.id),
          };
        },
        update: async ({ where, data }: any) => {
          const s = salesDb.find((item) => item.id === where.id);
          if (s) Object.assign(s, data);
          return s;
        },
      },
      saleItem: {
        create: async ({ data }: any) => {
          const it = { id: `item-${saleItemsDb.length + 1}`, ...data };
          saleItemsDb.push(it);
          return it;
        },
      },
      payment: {
        create: async ({ data }: any) => {
          const p = { id: `pay-${paymentsDb.length + 1}`, ...data };
          paymentsDb.push(p);
          return p;
        },
      },
      stockMovement: {
        create: async ({ data }: any) => {
          const sm = { id: `sm-${stockMovementsDb.length + 1}`, ...data };
          stockMovementsDb.push(sm);
          return sm;
        },
      },
      cashMovement: {
        create: async ({ data }: any) => {
          const cm = { id: `cm-${cashMovementsDb.length + 1}`, ...data };
          cashMovementsDb.push(cm);
          return cm;
        },
      },
      receivable: {
        create: async ({ data }: any) => {
          const r = { id: `rec-${receivablesDb.length + 1}`, ...data };
          receivablesDb.push(r);
          return r;
        },
        update: async ({ where, data }: any) => {
          const r = receivablesDb.find((item) => item.id === where.id);
          if (r) Object.assign(r, data);
          return r;
        },
      },
      auditLog: {
        create: async ({ data }: any) => {
          const log = { id: `log-${auditLogsDb.length + 1}`, ...data, createdAt: new Date() };
          auditLogsDb.push(log);
          return log;
        },
      },
      $transaction: async (callback: any) => callback(mockPrisma),
    };

    service = new SalesService(mockPrisma);
  });

  describe('1. Venda Válida e Cálculo Autoritativo de Totais', () => {
    it('deve calcular totais no backend com precisão decimal, abater estoque e atualizar dinheiro em caixa', async () => {
      // 2 Arroz (2 × 29.90 = 59.80) + 1.5 kg Banana (1.5 × 8.00 = 12.00) = 71.80
      // Desconto: R$ 1.80 -> Total calculado autoritativo no backend = R$ 70.00
      const dto = {
        items: [
          { productId: 'prod-arroz', quantity: 2 },
          { productId: 'prod-banana', quantity: 1.5 },
        ],
        payments: [
          { method: PaymentMethodDto.CASH, amount: 70.00 },
        ],
        discount: 1.80,
      };

      const sale = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      expect(sale).toBeDefined();
      expect(sale?.subtotal.toFixed(2)).toBe('71.80');
      expect(sale?.discount.toFixed(2)).toBe('1.80');
      expect(sale?.total.toFixed(2)).toBe('70.00');
      expect(sale?.status).toBe('COMPLETED');

      // Abate de estoque dos produtos
      const arroz = productsDb.find((p) => p.id === 'prod-arroz');
      const banana = productsDb.find((p) => p.id === 'prod-banana');
      expect(arroz?.currentStock.toFixed(3)).toBe('48.000'); // 50 - 2
      expect(banana?.currentStock.toFixed(3)).toBe('98.500'); // 100 - 1.5

      // Movimentações de estoque tipo SALE (negativas)
      expect(stockMovementsDb.length).toBe(2);
      expect(stockMovementsDb[0].type).toBe('SALE');
      expect(stockMovementsDb[0].quantity.toFixed(3)).toBe('-2.000');
      expect(stockMovementsDb[1].quantity.toFixed(3)).toBe('-1.500');

      // Atualização de saldo esperado de dinheiro na sessão de caixa (100 inicial + 70 recebido = 170)
      const session = cashSessionsDb.find((cs) => cs.id === 'session-caixa-01');
      expect(session?.expectedCash.toFixed(2)).toBe('170.00');
    });

    it('deve registrar venda no FIADO criando Receivable e atualizando o saldo devedor do cliente', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }], // R$ 29.90
        payments: [{ method: PaymentMethodDto.FIADO, amount: 29.90 }],
        customerId: 'cust-joao',
      };

      const sale = await service.createSale(TENANT_A, OPERATOR_ID, dto);
      expect(sale).toBeDefined();

      // Cliente com dívida atualizada
      const joao = customersDb.find((c) => c.id === 'cust-joao');
      expect(joao?.currentDebt.toFixed(2)).toBe('29.90');

      // Receivable criado com status PENDING
      expect(receivablesDb.length).toBe(1);
      expect(receivablesDb[0].customerId).toBe('cust-joao');
      expect(receivablesDb[0].originalAmount.toFixed(2)).toBe('29.90');
      expect(receivablesDb[0].status).toBe('PENDING');

      // Dinheiro em caixa inalterado
      const session = cashSessionsDb.find((cs) => cs.id === 'session-caixa-01');
      expect(session?.expectedCash.toFixed(2)).toBe('100.00');
    });
  });

  describe('2. Falha no Meio da Transação (ACID Rollback)', () => {
    it('deve reverter integralmente a transação se ocorrer erro no meio do processo', async () => {
      // Cria snapshot do estado antes da tentativa
      const initialStockArroz = productsDb[0].currentStock.toString();
      const initialCash = cashSessionsDb[0].expectedCash.toString();

      // Força um erro no mock no meio da transação (ex: ao criar itens de venda)
      let transactionStarted = false;
      mockPrisma.$transaction = async (cb: any) => {
        transactionStarted = true;
        const txMock = {
          ...mockPrisma,
          saleItem: {
            create: async () => {
              throw new Error('Falha de I/O de banco de dados ao persistir itens');
            },
          },
        };
        // Em um banco real, o callback lança exceção e desfaz (rollback)
        return cb(txMock);
      };

      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        'Falha de I/O de banco de dados ao persistir itens',
      );

      expect(transactionStarted).toBe(true);

      // Garante que o estoque não foi abatido no estado permanente
      expect(productsDb[0].currentStock.toString()).toBe(initialStockArroz);
      expect(cashSessionsDb[0].expectedCash.toString()).toBe(initialCash);
      expect(saleItemsDb.length).toBe(0);
    });
  });

  describe('3. Validação Rigorosa de Pagamento e Totais', () => {
    it('deve rejeitar se a soma dos pagamentos for MENOR que o total calculado pelo servidor', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }], // R$ 29.90
        payments: [{ method: PaymentMethodDto.CASH, amount: 20.00 }], // Informado 20.00
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        /A soma dos pagamentos .* diverge do total da venda/i,
      );
    });

    it('deve rejeitar se a soma dos pagamentos for MAIOR que o total calculado pelo servidor', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }], // R$ 29.90
        payments: [{ method: PaymentMethodDto.CASH, amount: 35.00 }], // Informado 35.00
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        /A soma dos pagamentos .* diverge do total da venda/i,
      );
    });

    it('deve rejeitar pagamento com valor menor ou igual a zero', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 0 }],
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        /O valor de cada pagamento deve ser maior que zero/i,
      );
    });

    it('deve rejeitar desconto negativo ou que anule/supere o total da venda', async () => {
      const dtoNegativo = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
        discount: -5.00,
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dtoNegativo)).rejects.toThrow(
        /O valor de desconto não pode ser negativo/i,
      );

      const dtoExcessivo = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 0 }],
        discount: 30.00, // Maior que 29.90
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dtoExcessivo)).rejects.toThrow(
        /O desconto não pode ser maior ou igual ao subtotal da venda/i,
      );
    });

    it('deve rejeitar pagamento em FIADO se cliente não for informado', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.FIADO, amount: 29.90 }],
        // Sem customerId
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        'Para vendas na modalidade Fiado (Caderno Digital), a seleção de um cliente cadastrado é obrigatória.',
      );
    });
  });

  describe('4. Estado do Caixa (Bloqueio quando Fechado)', () => {
    it('deve bloquear a venda se o caixa estiver fechado', async () => {
      // Fecha a sessão de caixa do Tenant A
      cashSessionsDb[0].status = 'CLOSED';

      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        /Não há sessão de caixa aberta no momento/i,
      );

      // Garante que o estoque não foi tocado
      expect(productsDb[0].currentStock.toFixed(3)).toBe('50.000');
    });

    it('deve bloquear a venda se não existir nenhuma sessão de caixa para o estabelecimento', async () => {
      cashSessionsDb = []; // Sem sessões

      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        /Não há sessão de caixa aberta no momento/i,
      );
    });
  });

  describe('5. Requisições Duplicadas e Idempotência', () => {
    it('deve retornar a mesma venda sem reprocessar estoque nem pagamentos em chamadas repetidas com idempotencyKey', async () => {
      const idempotencyKey = 'req-venda-uuid-12345';
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
        idempotencyKey,
      };

      // 1ª Chamada: Executa e cria a venda
      const primeiraVenda = await service.createSale(TENANT_A, OPERATOR_ID, dto);
      expect(primeiraVenda).toBeDefined();
      expect(salesDb.length).toBe(1);
      expect(productsDb[0].currentStock.toFixed(3)).toBe('49.000'); // 50 - 1

      // 2ª Chamada: Mesma chave de idempotência (ex: duplo clique ou reenvio de rede)
      const segundaVenda = await service.createSale(TENANT_A, OPERATOR_ID, dto);
      expect(segundaVenda.id).toBe(primeiraVenda.id);

      // Não deve ter criado nova venda nem abatido estoque duplicado!
      expect(salesDb.length).toBe(1);
      expect(productsDb[0].currentStock.toFixed(3)).toBe('49.000');
      expect(stockMovementsDb.length).toBe(1);
    });

    it('deve permitir verificar status da venda via verifyIdempotency em contingência de rede', async () => {
      const key = 'idem-contingencia-99';
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
        idempotencyKey: key,
      };

      const criada = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      // Operador consulta se a venda foi gravada
      const verificada = await service.verifyIdempotency(TENANT_A, key);
      expect(verificada).toBeDefined();
      expect(verificada.id).toBe(criada.id);

      // Consulta de chave inexistente retorna null
      const inexistente = await service.verifyIdempotency(TENANT_A, 'chave-inexistente');
      expect(inexistente).toBeNull();
    });
  });

  describe('6. Cancelamento Controlado e Auditoria', () => {
    it('deve cancelar venda concluída registrando motivo, data de cancelamento e trilha de auditoria (AuditLog)', async () => {
      // 1) Cria uma venda
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };
      const venda = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      // 2) Realiza o cancelamento com motivo formal
      const motivo = 'Cliente solicitou cancelamento por desistência no balcão';
      const cancelada = await service.cancelSale(
        TENANT_A,
        venda.id,
        'user-gerenciador-01',
        motivo,
        { name: 'Gerente Carlos', role: 'GERENCIADOR' },
      );

      expect(cancelada.status).toBe('CANCELLED');
      expect(cancelada.cancellationReason).toBe(motivo);
      expect(cancelada.cancelledAt).toBeDefined();

      // Registro formal na tabela AuditLog
      expect(auditLogsDb.length).toBe(1);
      expect(auditLogsDb[0].action).toBe('SALE_CANCEL');
      expect(auditLogsDb[0].actorId).toBe('user-gerenciador-01');
      expect(auditLogsDb[0].actorName).toBe('Gerente Carlos');
      expect(auditLogsDb[0].actorRole).toBe('GERENCIADOR');
      expect(auditLogsDb[0].targetId).toBe(venda.id);
    });

    it('deve impedir que uma venda já cancelada seja cancelada novamente (proteção contra duplo estorno)', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };
      const venda = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      // 1º Cancelamento: OK
      await service.cancelSale(TENANT_A, venda.id, OPERATOR_ID, 'Primeiro cancelamento');

      // 2º Cancelamento: Deve ser rejeitado
      await expect(
        service.cancelSale(TENANT_A, venda.id, OPERATOR_ID, 'Tentativa de segundo cancelamento'),
      ).rejects.toThrow('Esta venda já foi cancelada anteriormente.');
    });

    it('deve exigir motivo com pelo menos 3 caracteres no cancelamento', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };
      const venda = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      await expect(
        service.cancelSale(TENANT_A, venda.id, OPERATOR_ID, '  '),
      ).rejects.toThrow('O motivo do cancelamento é obrigatório');
    });
  });

  describe('7. Estorno de Estoque e Reversão Financeira', () => {
    it('deve restaurar o estoque dos produtos e gerar movimentações tipo RETURN ao cancelar', async () => {
      const dto = {
        items: [
          { productId: 'prod-arroz', quantity: 2 }, // 50 - 2 = 48
          { productId: 'prod-banana', quantity: 3.5 }, // 100 - 3.5 = 96.5
        ],
        payments: [{ method: PaymentMethodDto.CASH, amount: 87.80 }],
      };
      const venda = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      // Confere estoque abatido pós-venda
      expect(productsDb[0].currentStock.toFixed(3)).toBe('48.000');
      expect(productsDb[1].currentStock.toFixed(3)).toBe('96.500');

      // Cancela a venda
      await service.cancelSale(TENANT_A, venda.id, OPERATOR_ID, 'Devolução completa');

      // Estoque restaurado exatamente aos valores originais
      expect(productsDb[0].currentStock.toFixed(3)).toBe('50.000');
      expect(productsDb[1].currentStock.toFixed(3)).toBe('100.000');

      // Movimentações do tipo RETURN criadas
      const returnMovements = stockMovementsDb.filter((m) => m.type === 'RETURN');
      expect(returnMovements.length).toBe(2);
      expect(returnMovements[0].quantity.toFixed(3)).toBe('2.000');
      expect(returnMovements[1].quantity.toFixed(3)).toBe('3.500');

      // Saldo em dinheiro deduzido da gaveta com CashMovement tipo BLEED
      const session = cashSessionsDb.find((cs) => cs.id === 'session-caixa-01');
      expect(session?.expectedCash.toFixed(2)).toBe('100.00'); // Voltou a 100 inicial
      expect(cashMovementsDb.length).toBe(1);
      expect(cashMovementsDb[0].type).toBe('BLEED');
      expect(cashMovementsDb[0].amount.toFixed(2)).toBe('87.80');
    });

    it('deve reverter título de fiado e saldo devedor do cliente ao cancelar venda a fiado', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.FIADO, amount: 29.90 }],
        customerId: 'cust-joao',
      };
      const venda = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      const joao = customersDb.find((c) => c.id === 'cust-joao');
      expect(joao?.currentDebt.toFixed(2)).toBe('29.90');

      await service.cancelSale(TENANT_A, venda.id, OPERATOR_ID, 'Cancelamento de fiado');

      // Débito estornado de volta a R$ 0.00
      expect(joao?.currentDebt.toFixed(2)).toBe('0.00');
      // Receivable cancelado
      expect(receivablesDb[0].status).toBe('CANCELLED');
    });
  });

  describe('8. Isolamento Multi-Tenant (Segurança contra Cross-Tenant Access)', () => {
    it('deve rejeitar tentativa de consultar venda pertencente a outro estabelecimento', async () => {
      // Cria venda no Tenant A
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };
      const vendaA = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      // Usuário do Tenant B tenta consultar a venda do Tenant A
      await expect(service.findOne(TENANT_B, vendaA.id)).rejects.toThrow(
        `Venda com ID '${vendaA.id}' não encontrada.`,
      );
    });

    it('deve rejeitar tentativa de cancelar venda de outro estabelecimento', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.CASH, amount: 29.90 }],
      };
      const vendaA = await service.createSale(TENANT_A, OPERATOR_ID, dto);

      // Operador do Tenant B tenta cancelar venda do Tenant A
      await expect(
        service.cancelSale(TENANT_B, vendaA.id, 'user-tenant-b', 'Cancelamento indevido'),
      ).rejects.toThrow(`Venda com ID '${vendaA.id}' não encontrada para cancelamento.`);
    });

    it('deve rejeitar inclusão de produto de outro estabelecimento na venda', async () => {
      const dto = {
        items: [{ productId: 'prod-outro-tenant', quantity: 1 }], // Pertence a TENANT_B
        payments: [{ method: PaymentMethodDto.CASH, amount: 15.00 }],
      };

      // Tenant A tenta vender produto de Tenant B
      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        "Produto 'prod-outro-tenant' não encontrado ou inativo para este estabelecimento.",
      );
    });

    it('deve rejeitar vinculação de cliente de outro estabelecimento no fiado', async () => {
      const dto = {
        items: [{ productId: 'prod-arroz', quantity: 1 }],
        payments: [{ method: PaymentMethodDto.FIADO, amount: 29.90 }],
        customerId: 'cust-outro-tenant', // Cliente do Tenant B
      };

      await expect(service.createSale(TENANT_A, OPERATOR_ID, dto)).rejects.toThrow(
        'Cliente selecionado para o fiado não foi encontrado.',
      );
    });
  });
});
