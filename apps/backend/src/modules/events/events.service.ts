import { Injectable, Logger } from '@nestjs/common';
import { EventsGateway } from './events.gateway';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(private readonly gateway: EventsGateway) {}

  /**
   * 1. Publica evento de Venda Concluída (sale.created)
   * REGRAS:
   * 1. Persistir a operação no banco antes de anunciar.
   * 6. Não transmitir senhas, tokens ou dados desnecessários.
   * 7. Emitir apenas os dados necessários para atualizar a interface.
   */
  publishSaleCreated(tenantId: string, sale: {
    id: string;
    saleNumber: number;
    subtotal: any;
    discount?: any;
    total: any;
    operatorId: string;
    operatorName?: string;
    operatorRole?: string;
    itemsCount: number;
    createdAt: Date | string;
    payments?: any[];
  }) {
    const payload = {
      saleId: sale.id,
      saleNumber: sale.saleNumber,
      total: Number(sale.total),
      subtotal: Number(sale.subtotal),
      discount: sale.discount ? Number(sale.discount) : 0,
      operatorId: sale.operatorId,
      operatorName: sale.operatorName,
      operatorRole: sale.operatorRole,
      itemsCount: sale.itemsCount,
      createdAt: typeof sale.createdAt === 'string' ? sale.createdAt : sale.createdAt.toISOString(),
      payments: sale.payments?.map((p) => ({
        method: p.method,
        amount: Number(p.amount),
      })) || [],
    };

    this.gateway.emitToTenant(tenantId, 'sale.created', payload);

    // Também emite evento específico para cada pagamento realizado
    if (sale.payments && sale.payments.length > 0) {
      for (const p of sale.payments) {
        this.publishPaymentCreated(tenantId, {
          saleId: sale.id,
          saleNumber: sale.saleNumber,
          method: p.method,
          amount: Number(p.amount),
          createdAt: payload.createdAt,
        });
      }
    }
  }

  /**
   * 2. Publica evento de Venda Cancelada (sale.cancelled)
   */
  publishSaleCancelled(tenantId: string, sale: {
    id: string;
    saleNumber: number;
    total: any;
    reason: string;
    cancelledAt: Date | string;
    operatorId?: string;
  }) {
    const payload = {
      saleId: sale.id,
      saleNumber: sale.saleNumber,
      total: Number(sale.total),
      reason: sale.reason,
      cancelledAt: typeof sale.cancelledAt === 'string' ? sale.cancelledAt : sale.cancelledAt.toISOString(),
      operatorId: sale.operatorId,
    };

    this.gateway.emitToTenant(tenantId, 'sale.cancelled', payload);
  }

  /**
   * 3. Publica evento de Pagamento Registrado (payment.created)
   */
  publishPaymentCreated(tenantId: string, payment: {
    saleId: string;
    saleNumber: number;
    method: string;
    amount: number;
    createdAt: string;
  }) {
    this.gateway.emitToTenant(tenantId, 'payment.created', payment);
  }

  /**
   * 4. Publica evento de Abertura de Caixa (cash.opened)
   */
  publishCashOpened(tenantId: string, session: {
    id: string;
    operatorId: string;
    operatorName?: string;
    initialFloat: any;
    openedAt: Date | string;
  }) {
    const payload = {
      sessionId: session.id,
      operatorId: session.operatorId,
      operatorName: session.operatorName,
      initialFloat: Number(session.initialFloat),
      openedAt: typeof session.openedAt === 'string' ? session.openedAt : session.openedAt.toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'cash.opened', payload);
  }

  /**
   * 5. Publica evento de Fechamento de Caixa (cash.closed)
   */
  publishCashClosed(tenantId: string, session: {
    id: string;
    operatorId: string;
    expectedCash: any;
    countedCash: any;
    difference: any;
    closedAt: Date | string;
  }) {
    const payload = {
      sessionId: session.id,
      operatorId: session.operatorId,
      expectedCash: Number(session.expectedCash),
      countedCash: Number(session.countedCash),
      difference: Number(session.difference),
      closedAt: typeof session.closedAt === 'string' ? session.closedAt : session.closedAt.toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'cash.closed', payload);
  }

  /**
   * 6. Publica evento de Atualização de Estoque (stock.updated)
   */
  publishStockUpdated(tenantId: string, updates: {
    productId: string;
    productName?: string;
    newStock: any;
    quantityChanged: any;
    reason: string;
  }[]) {
    for (const update of updates) {
      const payload = {
        productId: update.productId,
        productName: update.productName,
        newStock: Number(update.newStock),
        quantityChanged: Number(update.quantityChanged),
        reason: update.reason,
        updatedAt: new Date().toISOString(),
      };

      this.gateway.emitToTenant(tenantId, 'stock.updated', payload);
    }
  }

  /**
   * 7. Publica evento de Atualização de Produto (product.updated)
   */
  publishProductUpdated(tenantId: string, product: {
    id: string;
    name: string;
    price: any;
    unit: string;
    currentStock?: any;
    barcode?: string;
    code?: string;
  }) {
    const payload = {
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      unit: product.unit,
      currentStock: product.currentStock !== undefined ? Number(product.currentStock) : undefined,
      barcode: product.barcode,
      code: product.code,
      updatedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'product.updated', payload);
  }

  /**
   * 7.1. Publica evento de Criação de Produto (product.created)
   */
  publishProductCreated(tenantId: string, product: {
    id: string;
    name: string;
    price: any;
    unit: string;
    currentStock?: any;
    barcode?: string;
    code?: string;
  }) {
    const payload = {
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      unit: product.unit,
      currentStock: product.currentStock !== undefined ? Number(product.currentStock) : undefined,
      barcode: product.barcode,
      code: product.code,
      createdAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'product.created', payload);
  }

  /**
   * 7.2. Publica evento de Exclusão de Produto (product.deleted)
   */
  publishProductDeleted(tenantId: string, productId: string, productName?: string) {
    const payload = {
      productId,
      name: productName,
      deletedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'product.deleted', payload);
  }

  /**
   * 8. Publica evento de Criação de Usuário (user.created)
   */
  publishUserCreated(tenantId: string, user: {
    id: string;
    name: string;
    email: string;
    role: string;
    createdAt: Date | string;
  }) {
    const payload = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: typeof user.createdAt === 'string' ? user.createdAt : user.createdAt.toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'user.created', payload);
  }

  /**
   * 9. Publica evento de Desativação de Usuário e Encerra Conexão (user.deactivated)
   */
  publishUserDeactivated(tenantId: string, userId: string, reason: string) {
    const payload = {
      userId,
      reason,
      deactivatedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'user.deactivated', payload);
    this.gateway.disconnectUser(userId, reason);
  }

  /**
   * 10. Publica evento de Bloqueio/Suspensão de Estabelecimento (tenant.suspended)
   */
  publishTenantSuspended(tenantId: string, reason: string) {
    const payload = {
      tenantId,
      reason,
      suspendedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'tenant.suspended', payload);
    this.gateway.disconnectTenant(tenantId, reason);
  }

  /**
   * 11. Publica evento de Reativação de Estabelecimento (tenant.reactivated)
   */
  publishTenantReactivated(tenantId: string) {
    const payload = {
      tenantId,
      status: 'ACTIVE',
      reactivatedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'tenant.reactivated', payload);
  }

  /**
   * 12. Publica evento de Exclusão de Usuário (user.deleted)
   */
  publishUserDeleted(tenantId: string, userId: string, reason = 'Usuário excluído') {
    const payload = {
      userId,
      reason,
      deletedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'user.deleted', payload);
    this.gateway.disconnectUser(userId, reason);
  }

  /**
   * 13. Publica evento de Criação de Estabelecimento (tenant.created)
   */
  publishTenantCreated(tenant: any) {
    const payload = {
      tenantId: tenant.id,
      name: tenant.name,
      createdAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenant.id, 'tenant.created', payload);
  }

  /**
   * 14. Publica evento de Exclusão de Estabelecimento (tenant.deleted)
   */
  publishTenantDeleted(tenantId: string) {
    const payload = {
      tenantId,
      deletedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'tenant.deleted', payload);
    this.gateway.disconnectTenant(tenantId, 'Estabelecimento excluído');
  }

  /**
   * 15. Publica evento de Atualização Cadastral de Estabelecimento (tenant.updated)
   */
  publishTenantUpdated(tenantId: string, tenant: any) {
    const payload = {
      tenantId,
      id: tenantId,
      name: tenant.name,
      tradeName: tenant.tradeName,
      slug: tenant.slug,
      document: tenant.document,
      isActive: tenant.isActive,
      updatedAt: new Date().toISOString(),
    };

    this.gateway.emitToTenant(tenantId, 'tenant.updated', payload);
  }

  /**
   * Desconecta conexões ativas de um usuário (por exemplo, após redefinição de senha)
   */
  disconnectUser(userId: string, reason: string) {
    this.gateway.disconnectUser(userId, reason);
  }

  /**
   * Desconecta conexões ativas de um estabelecimento
   */
  disconnectTenant(tenantId: string, reason: string) {
    this.gateway.disconnectTenant(tenantId, reason);
  }
}

