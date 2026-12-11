import 'reflect-metadata';
import { describe, it, expect, beforeEach } from 'vitest';
import { CashService } from '../src/modules/cash/cash.service';
import { CashMovementTypeDto } from '../src/modules/cash/dto/cash-movement.dto';
import { Prisma } from '@prisma/client';

describe('Gestão da Sessão de Caixa Diário (Prompt 05 - Fase 4)', () => {
  let mockPrisma: any;
  let service: CashService;
  let currentSession: any;

  beforeEach(() => {
    currentSession = {
      id: 'session-caixa-01',
      tenantId: 'tenant-loja-1',
      operatorId: 'user-caixa',
      initialFloat: new Prisma.Decimal('200.00'),
      expectedCash: new Prisma.Decimal('200.00'),
      status: 'OPEN',
      notes: null,
      createdAt: new Date(),
    };

    mockPrisma = {
      cashSession: {
        findFirst: async ({ where }: any) => {
          if (where.tenantId === currentSession.tenantId && where.status === currentSession.status) {
            return currentSession;
          }
          return null;
        },
        create: async ({ data }: any) => {
          currentSession = {
            id: 'session-nova',
            ...data,
          };
          return currentSession;
        },
        update: async ({ data }: any) => {
          currentSession = {
            ...currentSession,
            ...data,
          };
          return currentSession;
        },
      },
      cashMovement: {
        create: async ({ data }: any) => data,
      },
      $transaction: async (cb: any) => cb(mockPrisma),
    };

    service = new CashService(mockPrisma);
  });

  it('deve consultar o status do caixa aberto com sucesso', async () => {
    const session = await service.getActiveSession('tenant-loja-1');
    expect(session).toBeDefined();
    expect(session?.status).toBe('OPEN');
    expect(session?.expectedCash.toFixed(2)).toBe('200.00');
  });

  it('deve impedir abertura duplicada se já houver sessão aberta para o tenant', async () => {
    await expect(
      service.openSession('tenant-loja-1', 'user-caixa', { initialFloat: 150.0 }),
    ).rejects.toThrow('Já existe uma sessão de caixa aberta para este estabelecimento comercial.');
  });

  it('deve registrar suprimento e incrementar o saldo esperado de dinheiro em gaveta', async () => {
    const result = await service.addMovement('tenant-loja-1', 'user-caixa', {
      type: CashMovementTypeDto.SUPPLY,
      amount: 50.0,
      reason: 'Troco miúdo em moedas de R$ 1',
    });

    expect(result.session.expectedCash.toFixed(2)).toBe('250.00');
  });

  it('deve registrar sangria e decrementar o saldo esperado de gaveta', async () => {
    const result = await service.addMovement('tenant-loja-1', 'user-caixa', {
      type: CashMovementTypeDto.BLEED,
      amount: 100.0,
      reason: 'Pagamento de entrega de verduras com recibo #45',
    });

    expect(result.session.expectedCash.toFixed(2)).toBe('100.00');
  });

  it('deve bloquear sangria que exceda o saldo disponível em gaveta', async () => {
    await expect(
      service.addMovement('tenant-loja-1', 'user-caixa', {
        type: CashMovementTypeDto.BLEED,
        amount: 300.0, // Caixa possui apenas R$ 200,00
        reason: 'Tentativa de retirada acima do saldo',
      }),
    ).rejects.toThrow('Saldo insuficiente em gaveta');
  });

  it('deve realizar fechamento com conferência cega e calcular quebra matemática (Diferença = Contado - Esperado)', async () => {
    // Caixa esperava R$ 200. Operador contou R$ 195 (falta R$ 5)
    const closed = await service.closeSession('tenant-loja-1', 'user-caixa', {
      countedCash: 195.0,
      notes: 'Fechamento do turno da manhã',
    });

    expect(closed.status).toBe('CLOSED');
    expect(closed.countedCash?.toFixed(2)).toBe('195.00');
    expect(closed.difference?.toFixed(2)).toBe('-5.00');
  });

  it('deve bloquear operações se o caixa estiver fechado', async () => {
    currentSession.status = 'CLOSED';

    await expect(service.assertCashOpen('tenant-loja-1')).rejects.toThrow(
      'Operação bloqueada: Não existe sessão de caixa aberta no momento.',
    );
  });
});
