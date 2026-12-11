import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SaleStatus, ReceivableStatus, CashSessionStatus } from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resumo consolidado de indicadores do estabelecimento (hoje, mês, fiado, caixa, estoque e produtos mais vendidos)
   */
  async getSummary(tenantId: string) {
    const now = new Date();

    // Início do dia atual (00:00:00.000)
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

    // Início do mês atual
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    // 1. Vendas de Hoje
    const salesToday = await this.prisma.sale.findMany({
      where: {
        tenantId,
        status: SaleStatus.COMPLETED,
        createdAt: { gte: todayStart },
      },
      select: { total: true },
    });

    const todayRevenue = salesToday.reduce(
      (acc, s) => acc.plus(new Decimal(s.total)),
      new Decimal(0),
    );
    const todaySalesCount = salesToday.length;
    const averageTicket =
      todaySalesCount > 0
        ? todayRevenue.dividedBy(todaySalesCount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        : new Decimal(0);

    // 2. Faturamento do Mês
    const salesMonth = await this.prisma.sale.aggregate({
      where: {
        tenantId,
        status: SaleStatus.COMPLETED,
        createdAt: { gte: monthStart },
      },
      _sum: { total: true },
      _count: { _all: true },
    });

    const monthRevenue = salesMonth._sum.total
      ? new Decimal(salesMonth._sum.total)
      : new Decimal(0);
    const monthSalesCount = salesMonth._count._all;

    // 3. Total em Fiado Pendente (Caderno Digital)
    const pendingReceivables = await this.prisma.receivable.aggregate({
      where: {
        tenantId,
        status: { in: [ReceivableStatus.PENDING, ReceivableStatus.PARTIALLY_PAID] },
      },
      _sum: { remainingBalance: true },
      _count: { _all: true },
    });

    const totalReceivables = pendingReceivables._sum.remainingBalance
      ? new Decimal(pendingReceivables._sum.remainingBalance)
      : new Decimal(0);

    // 4. Status da Sessão de Caixa Ativa
    const activeCash = await this.prisma.cashSession.findFirst({
      where: { tenantId, status: CashSessionStatus.OPEN },
      include: { operator: { select: { id: true, name: true } } },
    });

    // 5. Alerta de Estoque Baixo ou Esgotado (currentStock <= minStock)
    const allProducts = await this.prisma.product.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        name: true,
        unit: true,
        currentStock: true,
        minStock: true,
      },
      orderBy: { currentStock: 'asc' },
    });

    const lowStockAlerts = allProducts
      .filter((p) => new Decimal(p.currentStock).lte(new Decimal(p.minStock)))
      .map((p) => {
        const current = new Decimal(p.currentStock);
        const min = new Decimal(p.minStock);
        return {
          id: p.id,
          name: p.name,
          unit: p.unit,
          currentStock: current.toFixed(3),
          minStock: min.toFixed(3),
          isOutOfStock: current.lte(0),
        };
      });

    // 6. Curva de Saída — Top 5 Produtos Mais Vendidos (no Mês)
    const topSalesItems = await this.prisma.saleItem.groupBy({
      by: ['productId'],
      where: {
        tenantId,
        sale: {
          status: SaleStatus.COMPLETED,
          createdAt: { gte: monthStart },
        },
      },
      _sum: {
        quantity: true,
        totalPrice: true,
      },
      orderBy: {
        _sum: {
          totalPrice: 'desc',
        },
      },
      take: 5,
    });

    // Buscar nomes dos produtos correspondentes
    const productIds = topSalesItems.map((item) => item.productId);
    const productsDetails = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, unit: true },
    });

    const productsMap = new Map(productsDetails.map((p) => [p.id, p]));

    const topSellingProducts = topSalesItems.map((item) => {
      const prod = productsMap.get(item.productId);
      const totalQty = item._sum.quantity ? new Decimal(item._sum.quantity) : new Decimal(0);
      const totalVal = item._sum.totalPrice ? new Decimal(item._sum.totalPrice) : new Decimal(0);

      return {
        productId: item.productId,
        name: prod?.name || 'Produto Não Identificado',
        unit: prod?.unit || 'UN',
        totalQuantity: totalQty.toFixed(3),
        totalRevenue: totalVal.toFixed(2),
      };
    });

    return {
      today: {
        revenue: todayRevenue.toFixed(2),
        salesCount: todaySalesCount,
        averageTicket: averageTicket.toFixed(2),
      },
      month: {
        revenue: monthRevenue.toFixed(2),
        salesCount: monthSalesCount,
      },
      receivables: {
        totalPending: totalReceivables.toFixed(2),
        pendingCount: pendingReceivables._count._all,
      },
      cashSession: activeCash
        ? {
            id: activeCash.id,
            status: activeCash.status,
            openedAt: activeCash.openedAt,
            operatorName: activeCash.operator.name,
            expectedCash: new Decimal(activeCash.expectedCash).toFixed(2),
          }
        : null,
      topSellingProducts,
      lowStockAlerts,
    };
  }

  /**
   * DEV: Dashboard geral e macro de todos os comércios do ecossistema
   */
  async getDevOverview() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const [
      allTenants,
      salesToday,
      salesMonth,
      allUsers,
      totalProductsCount,
      pendingReceivables,
    ] = await Promise.all([
      this.prisma.tenant.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          memberships: {
            include: {
              user: {
                select: { id: true, name: true, email: true, isActive: true },
              },
            },
          },
          _count: {
            select: {
              products: { where: { isActive: true } },
              sales: true,
            },
          },
          sales: {
            where: { status: SaleStatus.COMPLETED },
            select: { total: true, createdAt: true },
          },
          receivables: {
            where: { status: { in: [ReceivableStatus.PENDING, ReceivableStatus.PARTIALLY_PAID] } },
            select: { remainingBalance: true },
          },
        },
      }),
      this.prisma.sale.findMany({
        where: { status: SaleStatus.COMPLETED, createdAt: { gte: todayStart } },
        select: { total: true },
      }),
      this.prisma.sale.findMany({
        where: { status: SaleStatus.COMPLETED, createdAt: { gte: monthStart } },
        select: { total: true },
      }),
      this.prisma.user.findMany({
        where: {
          isActive: true,
          NOT: {
            email: { startsWith: 'excluido+' },
          },
        },
        select: {
          id: true,
          isActive: true,
          memberships: { select: { role: true } },
        },
      }),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.receivable.aggregate({
        where: { status: { in: [ReceivableStatus.PENDING, ReceivableStatus.PARTIALLY_PAID] } },
        _sum: { remainingBalance: true },
      }),
    ]);

    // Totais Consolidados da Plataforma
    const globalRevenueToday = salesToday.reduce(
      (acc, s) => acc.plus(new Decimal(s.total)),
      new Decimal(0),
    );
    const globalRevenueMonth = salesMonth.reduce(
      (acc, s) => acc.plus(new Decimal(s.total)),
      new Decimal(0),
    );
    const globalTotalReceivables = pendingReceivables._sum.remainingBalance
      ? new Decimal(pendingReceivables._sum.remainingBalance)
      : new Decimal(0);

    const activeTenantsCount = allTenants.filter((t) => t.isActive).length;
    const suspendedTenantsCount = allTenants.filter(
      (t) => (t as any).status === 'SUSPENDED',
    ).length;
    const deactivatedTenantsCount = allTenants.filter(
      (t) => !t.isActive && (t as any).status !== 'SUSPENDED',
    ).length;
    const inactiveTenantsCount = allTenants.length - activeTenantsCount;

    const devsCount = allUsers.filter((u) =>
      u.memberships.some((m) => m.role === 'DEV'),
    ).length;
    const managersCount = allUsers.filter((u) =>
      u.memberships.some((m) => m.role === 'GERENCIADOR' || m.role === 'OWNER'),
    ).length;
    const cashiersCount = allUsers.filter((u) =>
      u.memberships.some((m) => m.role === 'CAIXA' || m.role === 'OPERATOR'),
    ).length;

    // Resumo por Comércio
    const tenantsList = allTenants.map((t) => {
      const managerMembership = t.memberships.find(
        (m) => m.role === 'GERENCIADOR' || m.role === 'OWNER',
      );
      const tenantCashiers = t.memberships.filter(
        (m) =>
          (m.role === 'CAIXA' || m.role === 'OPERATOR') &&
          m.user.isActive &&
          !m.user.email.startsWith('excluido+'),
      );

      const storeRevenueToday = t.sales
        .filter((s) => s.createdAt >= todayStart)
        .reduce((acc, s) => acc.plus(new Decimal(s.total)), new Decimal(0));

      const storeRevenueMonth = t.sales
        .filter((s) => s.createdAt >= monthStart)
        .reduce((acc, s) => acc.plus(new Decimal(s.total)), new Decimal(0));

      const storePendingDebt = t.receivables.reduce(
        (acc, r) => acc.plus(new Decimal(r.remainingBalance)),
        new Decimal(0),
      );

      return {
        id: t.id,
        name: t.name,
        tradeName: t.tradeName || t.name,
        slug: t.slug,
        document: t.document,
        isActive: t.isActive,
        status: (t as any).status || (t.isActive ? 'ACTIVE' : 'DEACTIVATED'),
        createdAt: t.createdAt,
        manager: managerMembership
          ? {
              id: managerMembership.user.id,
              name: managerMembership.user.name,
              email: managerMembership.user.email,
              isActive: managerMembership.user.isActive,
            }
          : null,
        cashiersCount: tenantCashiers.length,
        productsCount: t._count.products,
        salesCount: t._count.sales,
        revenueToday: storeRevenueToday.toFixed(2),
        revenueMonth: storeRevenueMonth.toFixed(2),
        pendingDebt: storePendingDebt.toFixed(2),
      };
    });

    return {
      kpis: {
        totalTenants: allTenants.length,
        activeTenants: activeTenantsCount,
        suspendedTenants: suspendedTenantsCount,
        deactivatedTenants: deactivatedTenantsCount,
        inactiveTenants: inactiveTenantsCount,
        revenueToday: globalRevenueToday.toFixed(2),
        revenueMonth: globalRevenueMonth.toFixed(2),
        totalSalesTodayCount: salesToday.length,
        totalSalesMonthCount: salesMonth.length,
        totalUsers: devsCount + managersCount + cashiersCount,
        devsCount,
        managersCount,
        cashiersCount,
        totalProducts: totalProductsCount,
        totalPendingDebt: globalTotalReceivables.toFixed(2),
      },
      tenants: tenantsList,
    };
  }
}
