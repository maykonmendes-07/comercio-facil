import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { Prisma, SaleStatus } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSaleDto, PaymentMethodDto } from './dto/create-sale.dto';
import { EventsService } from '../events/events.service';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventsService?: EventsService,
  ) {}

  // Cache em memória de vendas com chave de idempotência para proteção contra duplo envio / quedas de rede (10 min TTL)
  private readonly idempotencyMap = new Map<string, { sale: any; timestamp: number }>();

  // Bloqueio de requisições concorrentes com a mesma chave de idempotência
  private readonly inFlightKeys = new Set<string>();

  /**
   * Consulta se uma venda já foi processada anteriormente para uma chave de idempotência
   */
  async verifyIdempotency(tenantId: string, idempotencyKey: string) {
    const cached = this.idempotencyMap.get(`${tenantId}:${idempotencyKey}`);
    if (cached) {
      return cached.sale;
    }
    return null;
  }

  /**
   * Formata a venda enriquecendo os dados do operador com seu papel/cargo (Gerente/Caixa)
   */
  private formatSaleWithOperatorRole(sale: any) {
    if (!sale) return sale;
    if (sale.operator) {
      const role = sale.operator.memberships?.[0]?.role;
      return {
        ...sale,
        operator: {
          id: sale.operator.id,
          name: sale.operator.name,
          email: sale.operator.email,
          role: role || undefined,
        },
      };
    }
    return sale;
  }

  /**
   * REGRA CRÍTICA 16: Venda Transacional ACID
   * Executa em bloco único prisma.$transaction():
   * 1) Valida caixa ativo;
   * 2) Verifica validade dos produtos;
   * 3) Cria venda e itens;
   * 4) Abate estoque;
   * 5) Gera movimentações (StockMovement);
   * 6) Atualiza saldo de caixa.
   * Se qualquer etapa falhar, ocorre ROLLBACK integral.
   */
  async createSale(tenantId: string, operatorId: string, dto: CreateSaleDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('A venda deve conter pelo menos um item.');
    }
    if (!dto.payments || dto.payments.length === 0) {
      throw new BadRequestException('A venda deve conter pelo menos uma forma de pagamento.');
    }

    // Proteção de Idempotência e Concorrência: Evita duplicidade em duplo clique ou reenvio de rede
    const lockKey = dto.idempotencyKey ? `${tenantId}:${dto.idempotencyKey}` : null;
    if (lockKey) {
      const existing = this.idempotencyMap.get(lockKey);
      if (existing) {
        return existing.sale;
      }
      if (this.inFlightKeys.has(lockKey)) {
        throw new ConflictException(
          'Operação em processamento com esta chave de idempotência. Aguarde a confirmação da transação.',
        );
      }
      this.inFlightKeys.add(lockKey);
    }

    try {
      const saleResult = await this.prisma.$transaction(async (tx) => {
        // 1) Valida caixa ativo
        const activeSession = await tx.cashSession.findFirst({
          where: { tenantId, status: 'OPEN' },
        });

        if (!activeSession) {
          throw new BadRequestException(
            'Operação bloqueada: Não há sessão de caixa aberta no momento. Abra o caixa com fundo de troco para prosseguir.',
          );
        }

        // 2) Verifica validade dos produtos e calcula os totais com Decimal.js
        let calculatedSubtotal = new Decimal(0);
        const preparedItems: {
          productId: string;
          quantity: Decimal;
          unitPrice: Decimal;
          totalPrice: Decimal;
          productName: string;
          currentStock: Decimal;
        }[] = [];

        for (const itemInput of dto.items) {
          const qty = new Decimal(itemInput.quantity);
          if (qty.lessThanOrEqualTo(0)) {
            throw new BadRequestException('A quantidade de cada item deve ser maior que zero.');
          }

          const product = await tx.product.findFirst({
            where: {
              id: itemInput.productId,
              tenantId,
              isActive: true,
            },
          });

          if (!product) {
            throw new NotFoundException(
              `Produto '${itemInput.productId}' não encontrado ou inativo para este estabelecimento.`,
            );
          }

          const unitPrice = new Decimal(product.price.toString());
          const itemTotal = qty.times(unitPrice).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

          calculatedSubtotal = calculatedSubtotal.plus(itemTotal);

          preparedItems.push({
            productId: product.id,
            quantity: qty,
            unitPrice,
            totalPrice: itemTotal,
            productName: product.name,
            currentStock: new Decimal(product.currentStock.toString()),
          });
        }

        const discount = new Decimal(dto.discount || 0);
        if (discount.isNegative()) {
          throw new BadRequestException('O valor de desconto não pode ser negativo.');
        }
        if (discount.greaterThanOrEqualTo(calculatedSubtotal)) {
          throw new BadRequestException('O desconto não pode ser maior ou igual ao subtotal da venda.');
        }

        const calculatedTotal = calculatedSubtotal.minus(discount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

        if (calculatedTotal.lessThanOrEqualTo(0)) {
          throw new BadRequestException('O valor final da venda deve ser maior que zero.');
        }

        // Validação dos pagamentos informados vs Total da venda
        let sumPayments = new Decimal(0);
        let cashPaymentTotal = new Decimal(0);
        let fiadoPaymentTotal = new Decimal(0);

        for (const p of dto.payments) {
          const amount = new Decimal(p.amount);
          if (amount.lessThanOrEqualTo(0)) {
            throw new BadRequestException('O valor de cada pagamento deve ser maior que zero.');
          }

          sumPayments = sumPayments.plus(amount);

          if (p.method === PaymentMethodDto.CASH) {
            cashPaymentTotal = cashPaymentTotal.plus(amount);
          } else if (p.method === PaymentMethodDto.FIADO) {
            fiadoPaymentTotal = fiadoPaymentTotal.plus(amount);
          }
        }

        if (!sumPayments.equals(calculatedTotal)) {
          throw new BadRequestException(
            `A soma dos pagamentos (R$ ${sumPayments.toFixed(2)}) diverge do total da venda (R$ ${calculatedTotal.toFixed(2)}).`,
          );
        }

      // Validação de pagamento a FIADO
      let customer = null;
      if (fiadoPaymentTotal.greaterThan(0)) {
        if (!dto.customerId) {
          throw new BadRequestException(
            'Para vendas na modalidade Fiado (Caderno Digital), a seleção de um cliente cadastrado é obrigatória.',
          );
        }

        customer = await tx.customer.findFirst({
          where: { id: dto.customerId, tenantId },
        });

        if (!customer) {
          throw new NotFoundException('Cliente selecionado para o fiado não foi encontrado.');
        }
      }

      // 3) Cria venda (Sale)
      const sale = await tx.sale.create({
        data: {
          tenantId,
          cashSessionId: activeSession.id,
          operatorId,
          customerId: dto.customerId || null,
          subtotal: new Prisma.Decimal(calculatedSubtotal.toFixed(2)),
          discount: new Prisma.Decimal(discount.toFixed(2)),
          total: new Prisma.Decimal(calculatedTotal.toFixed(2)),
          status: 'COMPLETED',
        },
      });

      // 4 & 5) Cria itens de venda e abate estoque com registro de movimentações
      for (const item of preparedItems) {
        await tx.saleItem.create({
          data: {
            tenantId,
            saleId: sale.id,
            productId: item.productId,
            quantity: new Prisma.Decimal(item.quantity.toFixed(3)),
            unitPrice: new Prisma.Decimal(item.unitPrice.toFixed(2)),
            totalPrice: new Prisma.Decimal(item.totalPrice.toFixed(2)),
          },
        });

        // Abate o estoque exato (incluindo fracionado em kg)
        const updatedStock = item.currentStock.minus(item.quantity);
        await tx.product.update({
          where: { id: item.productId },
          data: {
            currentStock: new Prisma.Decimal(updatedStock.toFixed(3)),
          },
        });

        // Gera registro em StockMovement
        await tx.stockMovement.create({
          data: {
            tenantId,
            productId: item.productId,
            type: 'SALE',
            quantity: new Prisma.Decimal(item.quantity.negated().toFixed(3)),
            reason: `Venda #${sale.saleNumber}`,
          },
        });
      }

      // Registra os pagamentos efetuados
      for (const p of dto.payments) {
        await tx.payment.create({
          data: {
            tenantId,
            saleId: sale.id,
            method: p.method,
            amount: new Prisma.Decimal(new Decimal(p.amount).toFixed(2)),
          },
        });
      }

      // 6) Atualiza saldo de caixa se houver pagamento em DINHEIRO (alimenta gaveta física)
      if (cashPaymentTotal.greaterThan(0)) {
        const currentExpected = new Decimal(activeSession.expectedCash.toString());
        const newExpected = currentExpected.plus(cashPaymentTotal);

        await tx.cashSession.update({
          where: { id: activeSession.id },
          data: {
            expectedCash: new Prisma.Decimal(newExpected.toFixed(2)),
          },
        });
      }

      // Se houver fiado, alimenta o saldo devedor do cliente e gera o Receivable
      if (fiadoPaymentTotal.greaterThan(0) && customer) {
        await tx.receivable.create({
          data: {
            tenantId,
            customerId: customer.id,
            saleId: sale.id,
            originalAmount: new Prisma.Decimal(fiadoPaymentTotal.toFixed(2)),
            remainingBalance: new Prisma.Decimal(fiadoPaymentTotal.toFixed(2)),
            status: 'PENDING',
          },
        });

        const currentDebt = new Decimal(customer.currentDebt.toString());
        const updatedDebt = currentDebt.plus(fiadoPaymentTotal);

        await tx.customer.update({
          where: { id: customer.id },
          data: {
            currentDebt: new Prisma.Decimal(updatedDebt.toFixed(2)),
          },
        });
      }

      const registeredSale = await tx.sale.findUnique({
        where: { id: sale.id },
        include: {
          items: {
            include: { product: true },
          },
          payments: true,
          customer: true,
          operator: {
            select: {
              id: true,
              name: true,
              email: true,
              memberships: {
                where: { tenantId },
                select: { role: true },
              },
            },
          },
        },
      });

      return this.formatSaleWithOperatorRole(registeredSale);
    });

    if (this.eventsService && saleResult) {
      this.eventsService.publishSaleCreated(tenantId, {
        id: saleResult.id,
        saleNumber: saleResult.saleNumber,
        subtotal: saleResult.subtotal,
        discount: saleResult.discount,
        total: saleResult.total,
        operatorId: saleResult.operatorId,
        operatorName: (saleResult as any).operator?.name,
        operatorRole: (saleResult as any).operator?.role,
        itemsCount: (saleResult as any).items?.length || 0,
        createdAt: saleResult.createdAt,
        payments: dto.payments,
      });

      const stockUpdates = ((saleResult as any).items || []).map((it: any) => ({
        productId: it.productId,
        productName: it.product?.name,
        newStock: it.product?.currentStock ? Number(it.product.currentStock) : 0,
        quantityChanged: -Number(it.quantity),
        reason: `Venda #${saleResult.saleNumber}`,
      }));
      if (stockUpdates.length > 0) {
        this.eventsService.publishStockUpdated(tenantId, stockUpdates);
      }
    }

    if (dto.idempotencyKey && saleResult) {
      this.idempotencyMap.set(`${tenantId}:${dto.idempotencyKey}`, {
        sale: saleResult,
        timestamp: Date.now(),
      });

      // Limpeza de chaves antigas (> 10 minutos)
      const now = Date.now();
      for (const [k, v] of this.idempotencyMap.entries()) {
        if (now - v.timestamp > 10 * 60 * 1000) {
          this.idempotencyMap.delete(k);
        }
      }
    }

    return saleResult;
    } finally {
      if (lockKey) {
        this.inFlightKeys.delete(lockKey);
      }
    }
  }

  /**
   * Consulta histórico de vendas do tenant com filtros opcionais por período, operador e status
   */
  async findAll(
    tenantId: string,
    filters?: {
      startDate?: string;
      endDate?: string;
      operatorId?: string;
      status?: SaleStatus;
      limit?: number;
    },
  ) {
    const where: Prisma.SaleWhereInput = { tenantId };

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.operatorId) {
      where.operatorId = filters.operatorId;
    }

    if (filters?.startDate || filters?.endDate) {
      const createdAtFilter: Prisma.DateTimeFilter = {};
      if (filters.startDate) {
        const start = new Date(filters.startDate);
        if (!isNaN(start.getTime())) {
          createdAtFilter.gte = start;
        }
      }
      if (filters.endDate) {
        const end = new Date(filters.endDate);
        if (!isNaN(end.getTime())) {
          if (filters.endDate.length <= 10) {
            end.setHours(23, 59, 59, 999);
          }
          createdAtFilter.lte = end;
        }
      }
      where.createdAt = createdAtFilter;
    }

    const sales = await this.prisma.sale.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filters?.limit ? Math.min(filters.limit, 200) : 100,
      include: {
        items: {
          include: { product: true },
        },
        payments: true,
        customer: true,
        operator: {
          select: {
            id: true,
            name: true,
            email: true,
            memberships: {
              where: { tenantId },
              select: { role: true },
            },
          },
        },
      },
    });

    return sales.map((s) => this.formatSaleWithOperatorRole(s));
  }

  /**
   * Resumo de vendas com filtro por período e detalhamento por forma de pagamento
   */
  async getSalesSummary(
    tenantId: string,
    startDate?: string,
    endDate?: string,
    operatorId?: string,
  ) {
    const where: Prisma.SaleWhereInput = {
      tenantId,
      status: SaleStatus.COMPLETED,
    };

    if (operatorId) {
      where.operatorId = operatorId;
    }

    if (startDate || endDate) {
      const createdAtFilter: Prisma.DateTimeFilter = {};
      if (startDate) {
        const start = new Date(startDate);
        if (!isNaN(start.getTime())) {
          createdAtFilter.gte = start;
        }
      }
      if (endDate) {
        const end = new Date(endDate);
        if (!isNaN(end.getTime())) {
          if (endDate.length <= 10) {
            end.setHours(23, 59, 59, 999);
          }
          createdAtFilter.lte = end;
        }
      }
      where.createdAt = createdAtFilter;
    }

    const completedSales = await this.prisma.sale.findMany({
      where,
      include: {
        payments: true,
      },
    });

    const cancelledWhere: Prisma.SaleWhereInput = {
      tenantId,
      status: SaleStatus.CANCELLED,
    };
    if (operatorId) cancelledWhere.operatorId = operatorId;
    if (where.createdAt) cancelledWhere.createdAt = where.createdAt;

    const cancelledSales = await this.prisma.sale.findMany({
      where: cancelledWhere,
      select: { total: true },
    });

    const totalRevenue = completedSales.reduce(
      (acc, s) => acc.plus(new Decimal(s.total.toString())),
      new Decimal(0),
    );
    const salesCount = completedSales.length;
    const averageTicket =
      salesCount > 0
        ? totalRevenue.dividedBy(salesCount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        : new Decimal(0);

    const cancelledTotal = cancelledSales.reduce(
      (acc, s) => acc.plus(new Decimal(s.total.toString())),
      new Decimal(0),
    );
    const cancelledCount = cancelledSales.length;

    // Resumo por forma de pagamento
    const paymentMethodsMap: Record<
      string,
      { method: string; name: string; total: Decimal; count: number }
    > = {
      CASH: { method: 'CASH', name: 'Dinheiro', total: new Decimal(0), count: 0 },
      PIX: { method: 'PIX', name: 'PIX', total: new Decimal(0), count: 0 },
      DEBIT_CARD: { method: 'DEBIT_CARD', name: 'Cartão de Débito', total: new Decimal(0), count: 0 },
      CREDIT_CARD: { method: 'CREDIT_CARD', name: 'Cartão de Crédito', total: new Decimal(0), count: 0 },
      FIADO: { method: 'FIADO', name: 'Caderno Digital (Fiado)', total: new Decimal(0), count: 0 },
    };

    for (const sale of completedSales) {
      for (const p of sale.payments) {
        const methodKey = p.method as string;
        if (!paymentMethodsMap[methodKey]) {
          paymentMethodsMap[methodKey] = {
            method: methodKey,
            name: methodKey,
            total: new Decimal(0),
            count: 0,
          };
        }
        paymentMethodsMap[methodKey].total = paymentMethodsMap[methodKey].total.plus(
          new Decimal(p.amount.toString()),
        );
        paymentMethodsMap[methodKey].count += 1;
      }
    }

    const byPaymentMethod = Object.values(paymentMethodsMap).map((pm) => {
      const percentage = totalRevenue.greaterThan(0)
        ? pm.total
            .dividedBy(totalRevenue)
            .times(100)
            .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
            .toNumber()
        : 0;

      return {
        method: pm.method,
        name: pm.name,
        total: pm.total.toFixed(2),
        count: pm.count,
        percentage,
      };
    });

    return {
      period: {
        startDate: startDate || null,
        endDate: endDate || null,
      },
      totalRevenue: totalRevenue.toFixed(2),
      salesCount,
      averageTicket: averageTicket.toFixed(2),
      cancelledCount,
      cancelledTotal: cancelledTotal.toFixed(2),
      byPaymentMethod,
    };
  }

  /**
   * Consulta venda por ID com isolamento rigoroso por tenantId
   */
  async findOne(tenantId: string, id: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id, tenantId },
      include: {
        items: {
          include: { product: true },
        },
        payments: true,
        customer: true,
        operator: {
          select: {
            id: true,
            name: true,
            email: true,
            memberships: {
              where: { tenantId },
              select: { role: true },
            },
          },
        },
      },
    });

    if (!sale) {
      throw new NotFoundException(`Venda com ID '${id}' não encontrada.`);
    }

    return this.formatSaleWithOperatorRole(sale);
  }

  /**
   * REGRA CRÍTICA DO PROMPT 07: Cancelamento Auditado e Estorno de Estoque
   * Restrição: exclusivo para o perfil OWNER.
   * Não deleta registros:
   * - Altera o status da venda para CANCELLED;
   * - Reverte as baixas de estoque gerando movimentações de estorno (type: RETURN);
   * - Ajusta o caixa;
   * - Reverte títulos de fiado;
   * - Registra auditoria completa com motivo.
   */
  async cancelSale(
    tenantId: string,
    saleId: string,
    operatorId: string,
    reason: string,
    actor?: { name?: string; role?: string },
  ) {
    if (!reason || reason.trim().length < 3) {
      throw new BadRequestException('O motivo do cancelamento é obrigatório e deve ser informado.');
    }

    const cancelledSaleResult = await this.prisma.$transaction(async (tx) => {
      // 1) Busca a venda garantindo o isolamento multi-tenant
      const sale = await tx.sale.findFirst({
        where: { id: saleId, tenantId },
        include: {
          items: true,
          payments: true,
          cashSession: true,
          receivables: true,
        },
      });

      if (!sale) {
        throw new NotFoundException(`Venda com ID '${saleId}' não encontrada para cancelamento.`);
      }

      if (sale.status === 'CANCELLED') {
        throw new BadRequestException('Esta venda já foi cancelada anteriormente.');
      }

      if (sale.status !== 'COMPLETED') {
        throw new BadRequestException('Apenas vendas concluídas podem ser canceladas.');
      }

      // 2) Atualiza status da venda para CANCELLED com motivo de auditoria
      const cancelledSale = await tx.sale.update({
        where: { id: sale.id },
        data: {
          status: 'CANCELLED',
          cancellationReason: reason.trim(),
          cancelledAt: new Date(),
        },
        include: {
          items: {
            include: { product: true },
          },
        },
      });

      // 3) Reverte as baixas de estoque gerando movimentações de estorno (RETURN)
      for (const item of sale.items) {
        const product = await tx.product.findUnique({
          where: { id: item.productId },
        });

        if (product) {
          const currentStock = new Decimal(product.currentStock.toString());
          const itemQuantity = new Decimal(item.quantity.toString());
          const restoredStock = currentStock.plus(itemQuantity);

          await tx.product.update({
            where: { id: product.id },
            data: {
              currentStock: new Prisma.Decimal(restoredStock.toFixed(3)),
            },
          });

          await tx.stockMovement.create({
            data: {
              tenantId,
              productId: product.id,
              type: 'RETURN',
              quantity: new Prisma.Decimal(itemQuantity.toFixed(3)),
              reason: `Estorno de Venda #${sale.saleNumber}: ${reason.trim()}`,
            },
          });
        }
      }

      // 4) Ajusta o caixa se houver pagamentos em DINHEIRO (CASH)
      let cashTotal = new Decimal(0);
      let fiadoTotal = new Decimal(0);

      for (const payment of sale.payments) {
        const amt = new Decimal(payment.amount.toString());
        if (payment.method === 'CASH') {
          cashTotal = cashTotal.plus(amt);
        } else if (payment.method === 'FIADO') {
          fiadoTotal = fiadoTotal.plus(amt);
        }
      }

      if (cashTotal.greaterThan(0)) {
        // Encontra a sessão de caixa da venda (ou a sessão ativa)
        let sessionToAdjust = await tx.cashSession.findFirst({
          where: { id: sale.cashSessionId, tenantId },
        });

        if (!sessionToAdjust || sessionToAdjust.status !== 'OPEN') {
          sessionToAdjust = await tx.cashSession.findFirst({
            where: { tenantId, status: 'OPEN' },
          });
        }

        if (sessionToAdjust) {
          const expected = new Decimal(sessionToAdjust.expectedCash.toString());
          const newExpected = expected.minus(cashTotal);

          await tx.cashSession.update({
            where: { id: sessionToAdjust.id },
            data: {
              expectedCash: new Prisma.Decimal(newExpected.toFixed(2)),
            },
          });

          await tx.cashMovement.create({
            data: {
              tenantId,
              cashSessionId: sessionToAdjust.id,
              type: 'BLEED',
              amount: new Prisma.Decimal(cashTotal.toFixed(2)),
              reason: `Estorno de Venda #${sale.saleNumber}: ${reason.trim()}`,
            },
          });
        }
      }

      // 5) Reverte o título de fiado se houver
      if (fiadoTotal.greaterThan(0) && sale.customerId) {
        for (const receivable of sale.receivables) {
          await tx.receivable.update({
            where: { id: receivable.id },
            data: { status: 'CANCELLED' },
          });
        }

        const customer = await tx.customer.findFirst({
          where: { id: sale.customerId, tenantId },
        });

        if (customer) {
          const currentDebt = new Decimal(customer.currentDebt.toString());
          const newDebt = Decimal.max(0, currentDebt.minus(fiadoTotal));

          await tx.customer.update({
            where: { id: customer.id },
            data: {
              currentDebt: new Prisma.Decimal(newDebt.toFixed(2)),
            },
          });
        }
      }

      // 6) Registra auditoria formal do cancelamento (AuditLog)
      if (tx.auditLog) {
        await tx.auditLog.create({
          data: {
            actorId: operatorId,
            actorName: actor?.name || 'Administrador',
            actorRole: actor?.role || 'GERENCIADOR',
            action: 'SALE_CANCEL',
            targetType: 'SALE',
            targetId: sale.id,
            targetName: `Venda #${sale.saleNumber}`,
            details: JSON.stringify({
              saleNumber: sale.saleNumber,
              total: sale.total.toString(),
              reason: reason.trim(),
              tenantId,
            }),
            status: 'SUCCESS',
          },
        });
      }

      return cancelledSale;
    });

    // Atualiza cache de idempotência se presente
    for (const [k, v] of this.idempotencyMap.entries()) {
      if (v.sale && v.sale.id === saleId) {
        this.idempotencyMap.set(k, {
          sale: { ...v.sale, status: 'CANCELLED', cancellationReason: reason.trim() },
          timestamp: v.timestamp,
        });
      }
    }

    // REGRA 1 e 2: Publicar eventos somente depois do commit da transação
    if (this.eventsService && cancelledSaleResult) {
      this.eventsService.publishSaleCancelled(tenantId, {
        id: cancelledSaleResult.id,
        saleNumber: cancelledSaleResult.saleNumber,
        total: cancelledSaleResult.total,
        reason: reason.trim(),
        cancelledAt: cancelledSaleResult.cancelledAt || new Date(),
        operatorId,
      });

      if ((cancelledSaleResult as any).items && (cancelledSaleResult as any).items.length > 0) {
        const stockUpdates = (cancelledSaleResult as any).items.map((it: any) => ({
          productId: it.productId,
          productName: it.product?.name,
          newStock: Number(it.product?.currentStock || 0),
          quantityChanged: Number(it.quantity),
          reason: `Estorno de Venda #${cancelledSaleResult.saleNumber}`,
        }));
        this.eventsService.publishStockUpdated(tenantId, stockUpdates);
      }
    }

    return cancelledSaleResult;
  }
}
