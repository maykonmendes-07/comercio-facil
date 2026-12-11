import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PayReceivableDto } from './dto/pay-receivable.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { PayCustomerDebtDto } from './dto/pay-customer-debt.dto';
import {
  ReceivableStatus,
  PaymentMethod,
  CashSessionStatus,
  CashMovementType,
  Prisma,
} from '@prisma/client';
import Decimal from 'decimal.js';
import { EventsService } from '../events/events.service';

@Injectable()
export class ReceivablesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventsService?: EventsService,
  ) {}

  /**
   * Cadastrar novo cliente para compras a fiado
   */
  async createCustomer(tenantId: string, dto: CreateCustomerDto) {
    const trimmedName = dto.name?.trim();
    if (!trimmedName) {
      throw new BadRequestException('O nome do cliente é obrigatório.');
    }

    return this.prisma.customer.create({
      data: {
        tenantId,
        name: trimmedName,
        phone: dto.phone?.trim() || null,
        document: dto.document?.trim() || null,
        creditLimit: dto.creditLimit ? new Decimal(dto.creditLimit) : new Decimal(0),
      },
    });
  }

  /**
   * Listar todos os clientes cadastrados do tenant (para uso no PDV / Fiado)
   */
  async listCustomers(tenantId: string) {
    return this.prisma.customer.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Listar títulos de fiado do tenant com filtros opcionais
   */
  async listReceivables(
    tenantId: string,
    customerId?: string,
    status?: ReceivableStatus,
  ) {
    const where: Prisma.ReceivableWhereInput = { tenantId };
    if (customerId) where.customerId = customerId;
    if (status) where.status = status;

    return this.prisma.receivable.findMany({
      where,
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
  }

  /**
   * Obter detalhes de um título específico
   */
  async getReceivableById(tenantId: string, id: string) {
    const receivable = await this.prisma.receivable.findFirst({
      where: { id, tenantId },
      include: {
        customer: true,
        payments: {
          orderBy: { paidAt: 'desc' },
        },
        sale: {
          include: {
            items: {
              include: {
                product: {
                  select: { name: true, unit: true },
                },
              },
            },
          },
        },
      },
    });

    if (!receivable) {
      throw new NotFoundException('Título de fiado não encontrado.');
    }

    return receivable;
  }

  /**
   * Quitação total ou parcial de um título de fiado
   * Executa em transação ACID estrita com atualização do saldo, dívida do cliente e caixa
   */
  async payReceivable(
    tenantId: string,
    id: string,
    dto: PayReceivableDto,
    _userId: string,
  ) {
    const paymentAmount = new Decimal(dto.amount);
    if (paymentAmount.lte(0)) {
      throw new BadRequestException('O valor do pagamento deve ser estritamente maior que zero.');
    }

    const txResult = await this.prisma.$transaction(async (tx) => {
      // 1. Obter e bloquear o título
      const receivable = await tx.receivable.findFirst({
        where: { id, tenantId },
        include: { customer: true },
      });

      if (!receivable) {
        throw new NotFoundException('Título de fiado não encontrado.');
      }

      if (receivable.status === ReceivableStatus.PAID) {
        throw new BadRequestException('Este título já está completamente quitado.');
      }

      if (receivable.status === ReceivableStatus.CANCELLED) {
        throw new BadRequestException('Este título foi cancelado e não aceita pagamentos.');
      }

      const currentRemaining = new Decimal(receivable.remainingBalance);
      if (paymentAmount.gt(currentRemaining)) {
        throw new BadRequestException(
          `O valor do pagamento (R$ ${paymentAmount.toFixed(2)}) não pode ser superior ao saldo devedor do título (R$ ${currentRemaining.toFixed(2)}).`,
        );
      }

      // 2. Se pagamento em dinheiro, vincular à sessão aberta de caixa e atualizar expectedCash
      let cashSessionId: string | null = null;
      if (dto.paymentMethod === PaymentMethod.CASH) {
        const activeCash = await tx.cashSession.findFirst({
          where: { tenantId, status: CashSessionStatus.OPEN },
        });

        if (!activeCash) {
          throw new BadRequestException(
            'Não há sessão de caixa aberta para receber pagamento em dinheiro.',
          );
        }

        cashSessionId = activeCash.id;

        // Atualizar saldo esperado da gaveta
        await tx.cashSession.update({
          where: { id: activeCash.id },
          data: {
            expectedCash: new Decimal(activeCash.expectedCash).plus(paymentAmount),
          },
        });

        // Registrar movimentação de suprimento auditada no caixa
        await tx.cashMovement.create({
          data: {
            tenantId,
            cashSessionId: activeCash.id,
            type: CashMovementType.SUPPLY,
            amount: paymentAmount,
            reason: `Recebimento de Fiado — Cliente: ${receivable.customer.name} (Título #${receivable.id.slice(0, 8)})`,
          },
        });
      }

      // 3. Atualizar saldo restante e status do título
      const newRemaining = currentRemaining.minus(paymentAmount);
      const newStatus = newRemaining.isZero()
        ? ReceivableStatus.PAID
        : ReceivableStatus.PARTIALLY_PAID;

      const updatedReceivable = await tx.receivable.update({
        where: { id },
        data: {
          remainingBalance: newRemaining,
          status: newStatus,
        },
      });

      // 4. Criar registro de pagamento do título
      const payment = await tx.receivablePayment.create({
        data: {
          tenantId,
          receivableId: id,
          cashSessionId,
          amount: paymentAmount,
          paymentMethod: dto.paymentMethod,
          notes: dto.notes,
        },
      });

      // 5. Abater a dívida corrente do cliente
      const newCustomerDebt = Decimal.max(
        0,
        new Decimal(receivable.customer.currentDebt).minus(paymentAmount),
      );

      const updatedCustomer = await tx.customer.update({
        where: { id: receivable.customerId },
        data: {
          currentDebt: newCustomerDebt,
        },
      });

      return {
        message:
          newStatus === ReceivableStatus.PAID
            ? 'Título de fiado quitado integralmente com sucesso!'
            : 'Pagamento parcial registrado com sucesso!',
        receivable: updatedReceivable,
        payment,
        customer: {
          id: updatedCustomer.id,
          name: updatedCustomer.name,
          currentDebt: updatedCustomer.currentDebt,
        },
      };
    });

    if (this.eventsService && txResult?.payment) {
      this.eventsService.publishPaymentCreated(tenantId, {
        saleId: txResult.receivable.saleId || txResult.receivable.id,
        saleNumber: 0,
        method: dto.paymentMethod,
        amount: Number(dto.amount),
        createdAt: new Date().toISOString(),
      });
    }

    return txResult;
  }

  /**
   * Pagamento/Abatimento direto na dívida total consolidada do cliente (FIFO)
   */
  async payCustomerDebt(
    tenantId: string,
    customerId: string,
    dto: PayCustomerDebtDto,
    _userId: string,
  ) {
    const paymentAmount = new Decimal(dto.amount);
    if (paymentAmount.lte(0)) {
      throw new BadRequestException('O valor do pagamento deve ser estritamente maior que zero.');
    }

    const txResult = await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: customerId, tenantId },
      });

      if (!customer) {
        throw new NotFoundException('Cliente não encontrado.');
      }

      const totalDebt = new Decimal(customer.currentDebt);
      if (totalDebt.lte(0)) {
        throw new BadRequestException('Este cliente não possui dívida pendente de fiado.');
      }

      if (paymentAmount.gt(totalDebt)) {
        throw new BadRequestException(
          `O valor informado (R$ ${paymentAmount.toFixed(2)}) é maior que a dívida total do cliente (R$ ${totalDebt.toFixed(2)}).`,
        );
      }

      // Se pagamento em dinheiro, vincular ao caixa aberto
      let cashSessionId: string | null = null;
      if (dto.paymentMethod === PaymentMethod.CASH) {
        const activeCash = await tx.cashSession.findFirst({
          where: { tenantId, status: CashSessionStatus.OPEN },
        });

        if (!activeCash) {
          throw new BadRequestException(
            'Não há sessão de caixa aberta para receber pagamento em dinheiro.',
          );
        }

        cashSessionId = activeCash.id;

        await tx.cashSession.update({
          where: { id: activeCash.id },
          data: {
            expectedCash: new Decimal(activeCash.expectedCash).plus(paymentAmount),
          },
        });

        await tx.cashMovement.create({
          data: {
            tenantId,
            cashSessionId: activeCash.id,
            type: CashMovementType.SUPPLY,
            amount: paymentAmount,
            reason: `Recebimento de Fiado — Cliente: ${customer.name}`,
          },
        });
      }

      // Buscar títulos pendentes ou parcialmente pagos em ordem cronológica
      const pendingReceivables = await tx.receivable.findMany({
        where: {
          tenantId,
          customerId,
          status: { in: [ReceivableStatus.PENDING, ReceivableStatus.PARTIALLY_PAID] },
        },
        orderBy: { createdAt: 'asc' },
      });

      let remainingToApply = new Decimal(paymentAmount);
      const paymentsCreated = [];

      for (const rec of pendingReceivables) {
        if (remainingToApply.lte(0)) break;

        const recRemaining = new Decimal(rec.remainingBalance);
        const applyToThis = Decimal.min(recRemaining, remainingToApply);

        const newRecRemaining = recRemaining.minus(applyToThis);
        const newRecStatus = newRecRemaining.isZero()
          ? ReceivableStatus.PAID
          : ReceivableStatus.PARTIALLY_PAID;

        await tx.receivable.update({
          where: { id: rec.id },
          data: {
            remainingBalance: newRecRemaining,
            status: newRecStatus,
          },
        });

        const recPayment = await tx.receivablePayment.create({
          data: {
            tenantId,
            receivableId: rec.id,
            cashSessionId,
            amount: applyToThis,
            paymentMethod: dto.paymentMethod,
            notes: dto.notes || `Abatimento de dívida do cliente`,
          },
        });

        paymentsCreated.push(recPayment);
        remainingToApply = remainingToApply.minus(applyToThis);
      }

      // Atualizar dívida consolidada do cliente
      const newCustomerDebt = Decimal.max(0, totalDebt.minus(paymentAmount));
      const updatedCustomer = await tx.customer.update({
        where: { id: customerId },
        data: { currentDebt: newCustomerDebt },
      });

      return {
        message:
          newCustomerDebt.isZero()
            ? 'Dívida total do cliente quitada com sucesso!'
            : `Abatimento de R$ ${paymentAmount.toFixed(2)} registrado com sucesso! Restante: R$ ${newCustomerDebt.toFixed(2)}`,
        customer: {
          id: updatedCustomer.id,
          name: updatedCustomer.name,
          currentDebt: updatedCustomer.currentDebt,
        },
        paymentsCreated,
      };
    });

    if (this.eventsService) {
      this.eventsService.publishPaymentCreated(tenantId, {
        saleId: customerId,
        saleNumber: 0,
        method: dto.paymentMethod,
        amount: Number(dto.amount),
        createdAt: new Date().toISOString(),
      });
    }

    return txResult;
  }

  /**
   * Extrato e histórico completo de compras a fiado e pagamentos do cliente
   */
  async getCustomerStatement(tenantId: string, customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId },
      include: {
        receivables: {
          include: {
            sale: {
              include: {
                items: {
                  include: {
                    product: {
                      select: { name: true, unit: true, barcode: true },
                    },
                  },
                },
              },
            },
            payments: {
              orderBy: { paidAt: 'desc' },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Cliente não encontrado.');
    }

    return customer;
  }

  /**
   * Anonimização de Dados Pessoais do Cliente (LGPD - Direito ao Esquecimento)
   * Art. 18 da Lei Geral de Proteção de Dados (Lei 13.709/2018).
   * Valida se não há dívida em aberto. Anonimiza nome, telefone e documento,
   * preservando o histórico de vendas para conformidade fiscal e contábil.
   */
  async anonymizeCustomer(tenantId: string, customerId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId },
    });

    if (!customer) {
      throw new NotFoundException('Cliente não encontrado.');
    }

    if (new Decimal(customer.currentDebt).gt(0)) {
      throw new BadRequestException(
        `Não é possível anonimizar cliente com saldo devedor em aberto (R$ ${Number(customer.currentDebt).toFixed(2)}). Quite a dívida antes de proceder.`,
      );
    }

    const anonymized = await this.prisma.customer.update({
      where: { id: customerId },
      data: {
        name: `Cliente Anonimizado #${customerId.slice(0, 8)}`,
        phone: null,
        document: null,
        creditLimit: 0,
      },
    });

    return {
      message: 'Dados pessoais do cliente foram anonimizados com sucesso em conformidade com a LGPD.',
      customer: anonymized,
    };
  }
}
