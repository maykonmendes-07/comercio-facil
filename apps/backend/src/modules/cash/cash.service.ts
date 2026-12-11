import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { Prisma, CashSessionStatus } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { OpenCashDto } from './dto/open-cash.dto';
import { CashMovementDto, CashMovementTypeDto } from './dto/cash-movement.dto';
import { CloseCashDto } from './dto/close-cash.dto';
import { EventsService } from '../events/events.service';

@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventsService?: EventsService,
  ) {}

  /**
   * Obtém a sessão de caixa atualmente aberta para o tenant
   */
  async getActiveSession(tenantId: string) {
    return this.prisma.cashSession.findFirst({
      where: {
        tenantId,
        status: 'OPEN',
      },
      include: {
        operator: {
          select: { id: true, name: true, email: true },
        },
        cashMovements: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  /**
   * Abre uma nova sessão de caixa com fundo de troco inicial
   */
  async openSession(tenantId: string, operatorId: string, dto: OpenCashDto) {
    const active = await this.prisma.cashSession.findFirst({
      where: { tenantId, status: 'OPEN' },
    });

    if (active) {
      throw new ConflictException(
        'Já existe uma sessão de caixa aberta para este estabelecimento comercial.',
      );
    }

    const initialFloat = new Prisma.Decimal(dto.initialFloat);

    const createdSession = await this.prisma.cashSession.create({
      data: {
        tenantId,
        operatorId,
        initialFloat,
        expectedCash: initialFloat, // Inicialmente, o esperado em dinheiro é o fundo de troco
        status: 'OPEN',
        notes: dto.notes?.trim(),
      },
      include: {
        operator: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    if (this.eventsService) {
      this.eventsService.publishCashOpened(tenantId, {
        id: createdSession.id,
        operatorId: createdSession.operatorId,
        operatorName: (createdSession as any).operator?.name,
        initialFloat: createdSession.initialFloat,
        openedAt: (createdSession as any).openedAt || new Date(),
      });
    }

    return createdSession;
  }

  /**
   * Registra suprimento (entrada) ou sangria (retirada) no caixa
   */
  async addMovement(tenantId: string, _operatorId: string, dto: CashMovementDto) {
    const session = await this.getActiveSession(tenantId);
    if (!session) {
      throw new NotFoundException(
        'Nenhuma sessão de caixa aberta encontrada para registrar movimentação.',
      );
    }

    const currentExpected = new Decimal(session.expectedCash.toString());
    const movementAmount = new Decimal(dto.amount);

    let newExpected: Decimal;
    if (dto.type === CashMovementTypeDto.SUPPLY) {
      newExpected = currentExpected.plus(movementAmount);
    } else {
      if (currentExpected.lessThan(movementAmount)) {
        throw new BadRequestException(
          `Saldo insuficiente em gaveta para sangria de R$ ${movementAmount.toFixed(2)}. Saldo atual em dinheiro: R$ ${currentExpected.toFixed(2)}.`,
        );
      }
      newExpected = currentExpected.minus(movementAmount);
    }

    return this.prisma.$transaction(async (tx) => {
      const movement = await tx.cashMovement.create({
        data: {
          tenantId,
          cashSessionId: session.id,
          type: dto.type,
          amount: new Prisma.Decimal(dto.amount),
          reason: dto.reason.trim(),
        },
      });

      const updatedSession = await tx.cashSession.update({
        where: { id: session.id },
        data: {
          expectedCash: new Prisma.Decimal(newExpected.toFixed(2)),
        },
      });

      return {
        movement,
        session: updatedSession,
      };
    });
  }

  /**
   * Realiza o fechamento de caixa com conferência cega:
   * Diferença = Dinheiro Contado - Dinheiro Esperado
   */
  async closeSession(tenantId: string, _operatorId: string, dto: CloseCashDto) {
    const session = await this.getActiveSession(tenantId);
    if (!session) {
      throw new NotFoundException('Nenhuma sessão de caixa aberta para fechar.');
    }

    const counted = new Decimal(dto.countedCash);
    const expected = new Decimal(session.expectedCash.toString());
    // Regra da Seção 9: Diferença = Dinheiro Contado - Dinheiro Esperado
    const difference = counted.minus(expected);

    const closedSession = await this.prisma.cashSession.update({
      where: { id: session.id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        countedCash: new Prisma.Decimal(counted.toFixed(2)),
        difference: new Prisma.Decimal(difference.toFixed(2)),
        notes: dto.notes ? `${session.notes || ''} | Fechamento: ${dto.notes}`.trim() : session.notes,
      },
    });

    if (this.eventsService) {
      this.eventsService.publishCashClosed(tenantId, {
        id: closedSession.id,
        operatorId: closedSession.operatorId,
        expectedCash: expected,
        countedCash: counted,
        difference,
        closedAt: closedSession.closedAt || new Date(),
      });
    }

    return closedSession;
  }

  /**
   * Valida se existe caixa ativo.
   * Regra da Seção 26 (Prompt 05): Bloqueia a emissão de vendas se não houver sessão aberta.
   */
  async assertCashOpen(tenantId: string) {
    const session = await this.getActiveSession(tenantId);
    if (!session) {
      throw new BadRequestException(
        'Operação bloqueada: Não existe sessão de caixa aberta no momento. Abra o caixa com fundo de troco para prosseguir.',
      );
    }
    return session;
  }

  /**
   * Consulta histórico de sessões de caixa do estabelecimento comercial (apenas para GERENCIADOR / DEV)
   */
  async getSessionsHistory(
    tenantId: string,
    filters?: {
      operatorId?: string;
      status?: CashSessionStatus;
      startDate?: string;
      endDate?: string;
      limit?: number;
    },
  ) {
    const where: Prisma.CashSessionWhereInput = { tenantId };

    if (filters?.operatorId) {
      where.operatorId = filters.operatorId;
    }

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.startDate || filters?.endDate) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (filters.startDate) {
        const start = new Date(filters.startDate);
        if (!isNaN(start.getTime())) {
          dateFilter.gte = start;
        }
      }
      if (filters.endDate) {
        const end = new Date(filters.endDate);
        if (!isNaN(end.getTime())) {
          if (filters.endDate.length <= 10) {
            end.setHours(23, 59, 59, 999);
          }
          dateFilter.lte = end;
        }
      }
      where.openedAt = dateFilter;
    }

    const sessions = await this.prisma.cashSession.findMany({
      where,
      orderBy: { openedAt: 'desc' },
      take: filters?.limit ? Math.min(filters.limit, 100) : 50,
      include: {
        operator: {
          select: { id: true, name: true, email: true, isActive: true },
        },
        cashMovements: {
          orderBy: { createdAt: 'desc' },
        },
        sales: {
          where: { status: 'COMPLETED' },
          select: { id: true, total: true },
        },
      },
    });

    return sessions.map((s) => {
      const salesCount = s.sales ? s.sales.length : 0;
      const salesTotal = s.sales
        ? s.sales.reduce(
            (acc, sale) => acc.plus(new Decimal(sale.total.toString())),
            new Decimal(0),
          )
        : new Decimal(0);

      const movements = s.cashMovements || [];
      const supplyCount = movements.filter((m) => m.type === 'SUPPLY').length;
      const bleedCount = movements.filter((m) => m.type === 'BLEED').length;

      return {
        id: s.id,
        operatorId: s.operatorId,
        operator: s.operator,
        status: s.status,
        openedAt: s.openedAt,
        closedAt: s.closedAt,
        initialFloat: new Decimal(s.initialFloat.toString()).toFixed(2),
        expectedCash: new Decimal(s.expectedCash.toString()).toFixed(2),
        countedCash: s.countedCash ? new Decimal(s.countedCash.toString()).toFixed(2) : null,
        difference: s.difference ? new Decimal(s.difference.toString()).toFixed(2) : null,
        notes: s.notes,
        salesCount,
        salesTotal: salesTotal.toFixed(2),
        movementsCount: movements.length,
        supplyCount,
        bleedCount,
        cashMovements: movements.map((m) => ({
          id: m.id,
          type: m.type,
          amount: new Decimal(m.amount.toString()).toFixed(2),
          reason: m.reason,
          createdAt: m.createdAt,
        })),
      };
    });
  }

  /**
   * Consulta uma sessão de caixa específica com movimentos detalhados
   */
  async getSessionById(tenantId: string, sessionId: string) {
    const session = await this.prisma.cashSession.findFirst({
      where: { id: sessionId, tenantId },
      include: {
        operator: {
          select: { id: true, name: true, email: true, isActive: true },
        },
        cashMovements: {
          orderBy: { createdAt: 'desc' },
        },
        sales: {
          where: { status: 'COMPLETED' },
          select: { id: true, saleNumber: true, total: true, createdAt: true },
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Sessão de caixa não encontrada.');
    }

    const salesCount = session.sales ? session.sales.length : 0;
    const salesTotal = session.sales
      ? session.sales.reduce(
          (acc, sale) => acc.plus(new Decimal(sale.total.toString())),
          new Decimal(0),
        )
      : new Decimal(0);

    return {
      ...session,
      salesCount,
      salesTotal: salesTotal.toFixed(2),
    };
  }
}
