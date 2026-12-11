import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ReceivablesService } from '../src/modules/receivables/receivables.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  ReceivableStatus,
  PaymentMethod,
  CashSessionStatus,
  CashMovementType,
  Prisma,
} from '@prisma/client';
import Decimal from 'decimal.js';

describe('ReceivablesService — Gestão de Fiado e Conta-Corrente de Clientes', () => {
  let service: ReceivablesService;
  let mockPrisma: any;

  const TENANT_A = 'tenant-hortifruti-uuid-1';
  const TENANT_B = 'tenant-outro-mercado-uuid-2';
  const CUSTOMER_ID = 'customer-dona-maria-uuid-1';
  const RECEIVABLE_ID = 'receivable-uuid-1';
  const CASH_SESSION_ID = 'cash-session-open-uuid-1';

  beforeEach(() => {
    mockPrisma = {
      receivable: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      customer: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      receivablePayment: {
        create: vi.fn(),
      },
      cashSession: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      cashMovement: {
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => {
        return cb(mockPrisma);
      }),
    };

    service = new ReceivablesService(mockPrisma);
  });

  describe('listReceivables', () => {
    it('deve listar títulos filtrados estritamente pelo tenantId', async () => {
      mockPrisma.receivable.findMany.mockResolvedValue([
        {
          id: RECEIVABLE_ID,
          tenantId: TENANT_A,
          originalAmount: new Prisma.Decimal('100.00'),
          remainingBalance: new Prisma.Decimal('60.00'),
          status: ReceivableStatus.PARTIALLY_PAID,
          customer: { id: CUSTOMER_ID, name: 'Dona Maria', currentDebt: new Prisma.Decimal('60.00') },
          payments: [],
        },
      ]);

      const result = await service.listReceivables(TENANT_A, CUSTOMER_ID, ReceivableStatus.PARTIALLY_PAID);

      expect(mockPrisma.receivable.findMany).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_A,
          customerId: CUSTOMER_ID,
          status: ReceivableStatus.PARTIALLY_PAID,
        },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              phone: true,
              currentDebt: true,
              creditLimit: true,
            },
          },
          payments: {
            orderBy: { paidAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toHaveLength(1);
    });
  });

  describe('payReceivable', () => {
    it('deve processar quitação parcial com baixa correta no saldo e dívida do cliente (PIX)', async () => {
      const mockReceivable = {
        id: RECEIVABLE_ID,
        tenantId: TENANT_A,
        customerId: CUSTOMER_ID,
        originalAmount: new Prisma.Decimal('100.00'),
        remainingBalance: new Prisma.Decimal('100.00'),
        status: ReceivableStatus.PENDING,
        customer: {
          id: CUSTOMER_ID,
          name: 'Dona Maria',
          currentDebt: new Prisma.Decimal('100.00'),
        },
      };

      mockPrisma.receivable.findFirst.mockResolvedValue(mockReceivable);
      mockPrisma.receivable.update.mockResolvedValue({
        ...mockReceivable,
        remainingBalance: new Prisma.Decimal('60.00'),
        status: ReceivableStatus.PARTIALLY_PAID,
      });
      mockPrisma.receivablePayment.create.mockResolvedValue({
        id: 'payment-1',
        receivableId: RECEIVABLE_ID,
        amount: new Prisma.Decimal('40.00'),
        paymentMethod: PaymentMethod.PIX,
      });
      mockPrisma.customer.update.mockResolvedValue({
        id: CUSTOMER_ID,
        name: 'Dona Maria',
        currentDebt: new Prisma.Decimal('60.00'),
      });

      const result = await service.payReceivable(
        TENANT_A,
        RECEIVABLE_ID,
        {
          amount: 40.0,
          paymentMethod: PaymentMethod.PIX,
          notes: 'Pagamento parcial via PIX',
        },
        'user-caixa-1',
      );

      expect(result.message).toContain('Pagamento parcial registrado com sucesso');
      expect(new Decimal(result.receivable.remainingBalance.toString()).toFixed(2)).toBe('60.00');
      expect(new Decimal(result.customer.currentDebt.toString()).toFixed(2)).toBe('60.00');
      expect(mockPrisma.cashMovement.create).not.toHaveBeenCalled();
    });

    it('deve processar quitação total alterando status para PAID e zerando dívida', async () => {
      const mockReceivable = {
        id: RECEIVABLE_ID,
        tenantId: TENANT_A,
        customerId: CUSTOMER_ID,
        originalAmount: new Prisma.Decimal('50.00'),
        remainingBalance: new Prisma.Decimal('50.00'),
        status: ReceivableStatus.PENDING,
        customer: {
          id: CUSTOMER_ID,
          name: 'Dona Maria',
          currentDebt: new Prisma.Decimal('50.00'),
        },
      };

      mockPrisma.receivable.findFirst.mockResolvedValue(mockReceivable);
      mockPrisma.receivable.update.mockResolvedValue({
        ...mockReceivable,
        remainingBalance: new Prisma.Decimal('0.00'),
        status: ReceivableStatus.PAID,
      });
      mockPrisma.receivablePayment.create.mockResolvedValue({
        id: 'payment-full-1',
        receivableId: RECEIVABLE_ID,
        amount: new Prisma.Decimal('50.00'),
        paymentMethod: PaymentMethod.DEBIT_CARD,
      });
      mockPrisma.customer.update.mockResolvedValue({
        id: CUSTOMER_ID,
        name: 'Dona Maria',
        currentDebt: new Prisma.Decimal('0.00'),
      });

      const result = await service.payReceivable(
        TENANT_A,
        RECEIVABLE_ID,
        {
          amount: 50.0,
          paymentMethod: PaymentMethod.DEBIT_CARD,
        },
        'user-caixa-1',
      );

      expect(result.message).toContain('quitado integralmente');
      expect(mockPrisma.receivable.update).toHaveBeenCalledWith({
        where: { id: RECEIVABLE_ID },
        data: {
          remainingBalance: new Decimal(0),
          status: ReceivableStatus.PAID,
        },
      });
      expect(new Decimal(result.customer.currentDebt.toString()).toFixed(2)).toBe('0.00');
    });

    it('deve alimentar a gaveta do caixa aberto e gerar movimentação ao receber em DINHEIRO', async () => {
      const mockReceivable = {
        id: RECEIVABLE_ID,
        tenantId: TENANT_A,
        customerId: CUSTOMER_ID,
        originalAmount: new Prisma.Decimal('80.00'),
        remainingBalance: new Prisma.Decimal('80.00'),
        status: ReceivableStatus.PENDING,
        customer: {
          id: CUSTOMER_ID,
          name: 'Seu Antônio',
          currentDebt: new Prisma.Decimal('80.00'),
        },
      };

      mockPrisma.receivable.findFirst.mockResolvedValue(mockReceivable);
      mockPrisma.cashSession.findFirst.mockResolvedValue({
        id: CASH_SESSION_ID,
        tenantId: TENANT_A,
        status: CashSessionStatus.OPEN,
        expectedCash: new Prisma.Decimal('200.00'),
      });
      mockPrisma.receivable.update.mockResolvedValue({
        ...mockReceivable,
        remainingBalance: new Prisma.Decimal('30.00'),
        status: ReceivableStatus.PARTIALLY_PAID,
      });
      mockPrisma.receivablePayment.create.mockResolvedValue({
        id: 'payment-cash-1',
        receivableId: RECEIVABLE_ID,
        amount: new Prisma.Decimal('50.00'),
        paymentMethod: PaymentMethod.CASH,
        cashSessionId: CASH_SESSION_ID,
      });
      mockPrisma.customer.update.mockResolvedValue({
        id: CUSTOMER_ID,
        name: 'Seu Antônio',
        currentDebt: new Prisma.Decimal('30.00'),
      });

      await service.payReceivable(
        TENANT_A,
        RECEIVABLE_ID,
        {
          amount: 50.0,
          paymentMethod: PaymentMethod.CASH,
          notes: 'Pagou em dinheiro na boca do caixa',
        },
        'user-caixa-1',
      );

      // Verifica incremento do saldo em dinheiro esperado no caixa
      expect(mockPrisma.cashSession.update).toHaveBeenCalledWith({
        where: { id: CASH_SESSION_ID },
        data: {
          expectedCash: new Decimal('250.00'),
        },
      });

      // Verifica movimentação auditada de entrada no caixa
      expect(mockPrisma.cashMovement.create).toHaveBeenCalledWith({
        data: {
          tenantId: TENANT_A,
          cashSessionId: CASH_SESSION_ID,
          type: CashMovementType.SUPPLY,
          amount: new Decimal('50.00'),
          reason: expect.stringContaining('Recebimento de Fiado — Cliente: Seu Antônio'),
        },
      });
    });

    it('deve rejeitar pagamento em dinheiro se não houver caixa aberto', async () => {
      mockPrisma.receivable.findFirst.mockResolvedValue({
        id: RECEIVABLE_ID,
        tenantId: TENANT_A,
        remainingBalance: new Prisma.Decimal('80.00'),
        status: ReceivableStatus.PENDING,
        customer: { name: 'Seu Antônio', currentDebt: new Prisma.Decimal('80.00') },
      });
      mockPrisma.cashSession.findFirst.mockResolvedValue(null);

      await expect(
        service.payReceivable(
          TENANT_A,
          RECEIVABLE_ID,
          { amount: 50.0, paymentMethod: PaymentMethod.CASH },
          'user-caixa-1',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve rejeitar valor superior ao saldo devedor do título', async () => {
      mockPrisma.receivable.findFirst.mockResolvedValue({
        id: RECEIVABLE_ID,
        tenantId: TENANT_A,
        remainingBalance: new Prisma.Decimal('50.00'),
        status: ReceivableStatus.PENDING,
        customer: { name: 'Cliente', currentDebt: new Prisma.Decimal('50.00') },
      });

      await expect(
        service.payReceivable(
          TENANT_A,
          RECEIVABLE_ID,
          { amount: 50.01, paymentMethod: PaymentMethod.PIX },
          'user-caixa-1',
        ),
      ).rejects.toThrow('não pode ser superior ao saldo devedor');
    });

    it('deve rejeitar pagamento em título já quitado ou cancelado', async () => {
      mockPrisma.receivable.findFirst.mockResolvedValue({
        id: RECEIVABLE_ID,
        tenantId: TENANT_A,
        remainingBalance: new Prisma.Decimal('0.00'),
        status: ReceivableStatus.PAID,
        customer: { name: 'Cliente', currentDebt: new Prisma.Decimal('0.00') },
      });

      await expect(
        service.payReceivable(
          TENANT_A,
          RECEIVABLE_ID,
          { amount: 10.0, paymentMethod: PaymentMethod.PIX },
          'user-caixa-1',
        ),
      ).rejects.toThrow('já está completamente quitado');
    });

    it('deve isolar o tenant rejeitando pagamento em título de outro tenant', async () => {
      mockPrisma.receivable.findFirst.mockResolvedValue(null);

      await expect(
        service.payReceivable(
          TENANT_B,
          RECEIVABLE_ID,
          { amount: 10.0, paymentMethod: PaymentMethod.PIX },
          'user-caixa-1',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
