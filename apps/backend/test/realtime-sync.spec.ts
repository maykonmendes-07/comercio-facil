import 'reflect-metadata';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { EventsGateway } from '../src/modules/events/events.gateway';
import { EventsService } from '../src/modules/events/events.service';
import { SalesService } from '../src/modules/sales/sales.service';
import { CashService } from '../src/modules/cash/cash.service';
import { ProductsService } from '../src/modules/products/products.service';
import { UsersService } from '../src/modules/users/users.service';
import { TenantsService } from '../src/modules/tenants/tenants.service';
import { ReceivablesService } from '../src/modules/receivables/receivables.service';
import { Prisma } from '@prisma/client';
import { TokenRevocationRegistry } from '../src/common/guards/tenant-auth.guard';

describe('Sincronização em Tempo Real via WebSockets (PROMPT 08)', () => {
  const JWT_SECRET = 'test-realtime-jwt-secret-key-32chars';
  let jwtService: JwtService;
  let mockPrisma: any;
  let gateway: EventsGateway;
  let eventsService: EventsService;
  let mockSocketServer: any;

  beforeEach(() => {
    TokenRevocationRegistry.clear();
    jwtService = new JwtService({ secret: JWT_SECRET });

    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      tenant: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
      product: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      cashSession: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      sale: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
      stockMovement: {
        create: vi.fn(),
      },
      cashMovement: {
        create: vi.fn(),
      },
      customer: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      receivable: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      receivablePayment: {
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => (typeof cb === 'function' ? cb(mockPrisma) : cb)),
    };

    gateway = new EventsGateway(jwtService, mockPrisma);
    eventsService = new EventsService(gateway);

    // Mock do servidor Socket.IO
    const emittedToRooms: { room: string; event: string; data: any }[] = [];
    mockSocketServer = {
      to: vi.fn((room: string) => ({
        emit: vi.fn((event: string, data: any) => {
          emittedToRooms.push({ room, event, data });
        }),
      })),
      _emitted: emittedToRooms,
    };
    gateway.server = mockSocketServer;
  });

  function createMockSocket(token?: string) {
    const emittedEvents: { event: string; data: any }[] = [];
    const joinedRooms: string[] = [];
    let disconnected = false;

    const socket: any = {
      id: `sock-${Math.random().toString(36).substring(2, 7)}`,
      handshake: {
        auth: token ? { token } : {},
        headers: {},
      },
      data: {},
      join: vi.fn((room: string) => {
        joinedRooms.push(room);
      }),
      emit: vi.fn((event: string, data: any) => {
        emittedEvents.push({ event, data });
      }),
      disconnect: vi.fn((close?: boolean) => {
        disconnected = true;
      }),
      _emitted: emittedEvents,
      _rooms: joinedRooms,
      _isDisconnected: () => disconnected,
    };

    return socket;
  }

  describe('1. Autenticação, Isolamento e Atribuição de Salas', () => {
    it('deve rejeitar e desconectar cliente sem token de autenticação', async () => {
      const socket = createMockSocket(undefined);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(true);
      expect(socket._emitted).toContainEqual(
        expect.objectContaining({ event: 'error', data: expect.objectContaining({ code: 'UNAUTHORIZED' }) }),
      );
    });

    it('deve rejeitar e desconectar cliente com token JWT inválido ou adulterado', async () => {
      const socket = createMockSocket('invalid.jwt.token');
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(true);
      expect(socket._emitted).toContainEqual(
        expect.objectContaining({ event: 'error', data: expect.objectContaining({ code: 'INVALID_TOKEN' }) }),
      );
    });

    it('deve rejeitar e emitir auth:revoked para usuário inativo no banco de dados', async () => {
      const token = jwtService.sign({
        sub: 'user-bloqueado',
        userId: 'user-bloqueado',
        role: 'CAIXA',
        tenantId: 'tenant-01',
      });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-bloqueado',
        name: 'Operador Suspenso',
        email: 'suspenso@loja.com',
        isActive: false, // Inativo!
        memberships: [],
      });

      const socket = createMockSocket(token);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(true);
      expect(socket._emitted).toContainEqual(
        expect.objectContaining({ event: 'auth:revoked', data: expect.objectContaining({ reason: 'Conta de usuário desativada.' }) }),
      );
    });

    it('deve rejeitar e emitir tenant:suspended se o estabelecimento estiver bloqueado', async () => {
      const token = jwtService.sign({
        sub: 'user-caixa-01',
        userId: 'user-caixa-01',
        role: 'CAIXA',
        tenantId: 'tenant-hortifruti',
      });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-caixa-01',
        name: 'Operador 1',
        email: 'caixa1@loja.com',
        isActive: true,
        memberships: [{ tenantId: 'tenant-hortifruti', role: 'CAIXA' }],
      });

      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'tenant-hortifruti',
        name: 'Hortifruti',
        isActive: false,
        status: 'SUSPENDED',
      });

      const socket = createMockSocket(token);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(true);
      expect(socket._emitted).toContainEqual(
        expect.objectContaining({ event: 'tenant:suspended' }),
      );
    });

    it('deve autenticar com sucesso e vincular estritamente às salas tenant: e user:', async () => {
      const token = jwtService.sign({
        sub: 'user-gerente-01',
        userId: 'user-gerente-01',
        role: 'GERENCIADOR',
        tenantId: 'tenant-loja-01',
      });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-gerente-01',
        name: 'Gerente Carlos',
        email: 'carlos@loja01.com',
        isActive: true,
        memberships: [{ tenantId: 'tenant-loja-01', role: 'GERENCIADOR' }],
      });

      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'tenant-loja-01',
        name: 'Loja 01 Super',
        isActive: true,
        status: 'ACTIVE',
      });

      const socket = createMockSocket(token);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(false);
      expect(socket._rooms).toContain('user:user-gerente-01');
      expect(socket._rooms).toContain('tenant:tenant-loja-01');
      expect(socket._rooms).not.toContain('global:dev');
      expect(socket._emitted).toContainEqual(
        expect.objectContaining({
          event: 'connection:ready',
          data: expect.objectContaining({
            authenticated: true,
            tenantId: 'tenant-loja-01',
            role: 'GERENCIADOR',
          }),
        }),
      );
    });

    it('deve vincular usuário DEV à sala global:dev', async () => {
      const token = jwtService.sign({
        sub: 'user-dev-admin',
        userId: 'user-dev-admin',
        role: 'DEV',
      });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-dev-admin',
        name: 'Desenvolvedor Master',
        email: 'dev@plataforma.com',
        isActive: true,
        memberships: [{ tenantId: 'global', role: 'DEV' }],
      });

      const socket = createMockSocket(token);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(false);
      expect(socket._rooms).toContain('global:dev');
      expect(socket._rooms).toContain('user:user-dev-admin');
    });

    it('deve rejeitar token de usuário com sessão revogada no TokenRevocationRegistry', async () => {
      const token = jwtService.sign({
        sub: 'user-revogado',
        userId: 'user-revogado',
        role: 'CAIXA',
        tenantId: 'tenant-01',
        iat: Math.floor(Date.now() / 1000) - 30,
      });

      TokenRevocationRegistry.revokeUserSessions('user-revogado');

      const socket = createMockSocket(token);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(true);
      expect(socket._emitted).toContainEqual(
        expect.objectContaining({ event: 'auth:revoked' }),
      );
    });

    it('não deve conceder sala global:dev a token forjado com role DEV se usuário for CAIXA no banco', async () => {
      const forgedToken = jwtService.sign({
        sub: 'user-caixa-forjado',
        userId: 'user-caixa-forjado',
        role: 'DEV',
        tenantId: 'tenant-loja-01',
      });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-caixa-forjado',
        name: 'Caixa Comum',
        email: 'caixa@loja01.com',
        isActive: true,
        memberships: [{ tenantId: 'tenant-loja-01', role: 'CAIXA' }],
      });

      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'tenant-loja-01',
        name: 'Loja 01 Super',
        isActive: true,
        status: 'ACTIVE',
      });

      const socket = createMockSocket(forgedToken);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(false);
      expect(socket._rooms).not.toContain('global:dev');
      expect(socket._rooms).toContain('tenant:tenant-loja-01');
      expect(socket.data.user.role).toBe('CAIXA');
    });
  });

  describe('2. Disparo de Eventos e Isolamento Multi-Tenant', () => {
    it('deve encapsular o evento com eventId único para de-duplicação e timestamp', () => {
      const envelope = gateway.emitToTenant('tenant-hortifruti', 'sale.created', {
        saleId: 'sale-123',
        total: 100,
      });

      expect(envelope.eventId).toMatch(/^evt-\d+-[a-z0-9]+$/);
      expect(envelope.event).toBe('sale.created');
      expect(envelope.tenantId).toBe('tenant-hortifruti');
      expect(envelope.timestamp).toBeDefined();

      expect(mockSocketServer.to).toHaveBeenCalledWith('tenant:tenant-hortifruti');
      expect(mockSocketServer.to).toHaveBeenCalledWith('global:dev');
    });

    it('publishSaleCreated: deve emitir sale.created e payment.created higienizados', () => {
      eventsService.publishSaleCreated('tenant-hortifruti', {
        id: 'sale-999',
        saleNumber: 105,
        subtotal: new Prisma.Decimal('50.00'),
        total: new Prisma.Decimal('50.00'),
        operatorId: 'user-caixa-1',
        operatorName: 'João Caixa',
        itemsCount: 2,
        createdAt: new Date('2026-10-09T10:00:00Z'),
        payments: [{ method: 'PIX', amount: new Prisma.Decimal('50.00') }],
      });

      const calls = mockSocketServer._emitted;
      const saleEvent = calls.find((c: any) => c.event === 'sale.created');
      expect(saleEvent).toBeDefined();
      expect(saleEvent.room).toBe('tenant:tenant-hortifruti');
      expect(saleEvent.data.data.saleId).toBe('sale-999');
      expect(saleEvent.data.data.total).toBe(50.0);
      expect(saleEvent.data.data.operatorName).toBe('João Caixa');

      // Verifica que o evento payment.created também foi despachado
      const paymentEvent = calls.find((c: any) => c.event === 'payment.created');
      expect(paymentEvent).toBeDefined();
      expect(paymentEvent.data.data.method).toBe('PIX');
      expect(paymentEvent.data.data.amount).toBe(50.0);
    });

    it('publishSaleCancelled: deve emitir sale.cancelled com motivo do cancelamento', () => {
      eventsService.publishSaleCancelled('tenant-hortifruti', {
        id: 'sale-999',
        saleNumber: 105,
        total: 50.0,
        reason: 'Cliente desistiu da compra',
        cancelledAt: new Date(),
        operatorId: 'user-dono',
      });

      const cancelledEvent = mockSocketServer._emitted.find((c: any) => c.event === 'sale.cancelled');
      expect(cancelledEvent).toBeDefined();
      expect(cancelledEvent.data.data.reason).toBe('Cliente desistiu da compra');
      expect(cancelledEvent.data.data.saleId).toBe('sale-999');
    });

    it('publishCashOpened e publishCashClosed: devem emitir eventos com números formatados', () => {
      eventsService.publishCashOpened('tenant-hortifruti', {
        id: 'session-01',
        operatorId: 'user-caixa-1',
        operatorName: 'Operador',
        initialFloat: new Prisma.Decimal('100.00'),
        openedAt: new Date(),
      });

      const cashOpened = mockSocketServer._emitted.find((c: any) => c.event === 'cash.opened');
      expect(cashOpened).toBeDefined();
      expect(cashOpened.data.data.initialFloat).toBe(100.0);

      eventsService.publishCashClosed('tenant-hortifruti', {
        id: 'session-01',
        operatorId: 'user-caixa-1',
        expectedCash: new Prisma.Decimal('250.00'),
        countedCash: new Prisma.Decimal('250.00'),
        difference: new Prisma.Decimal('0.00'),
        closedAt: new Date(),
      });

      const cashClosed = mockSocketServer._emitted.find((c: any) => c.event === 'cash.closed');
      expect(cashClosed).toBeDefined();
      expect(cashClosed.data.data.expectedCash).toBe(250.0);
      expect(cashClosed.data.data.difference).toBe(0.0);
    });

    it('publishStockUpdated: deve emitir evento com estoque atualizado', () => {
      eventsService.publishStockUpdated('tenant-hortifruti', [
        {
          productId: 'prod-banana',
          productName: 'Banana Prata',
          newStock: 148.5,
          quantityChanged: -2.5,
          reason: 'Venda #101',
        },
      ]);

      const stockEvt = mockSocketServer._emitted.find((c: any) => c.event === 'stock.updated');
      expect(stockEvt).toBeDefined();
      expect(stockEvt.data.data.productId).toBe('prod-banana');
      expect(stockEvt.data.data.newStock).toBe(148.5);
      expect(stockEvt.data.data.quantityChanged).toBe(-2.5);
    });

    it('publishProductUpdated: deve emitir dados do produto sem campos internos', () => {
      eventsService.publishProductUpdated('tenant-hortifruti', {
        id: 'prod-maca',
        name: 'Maçã Fuji',
        price: new Prisma.Decimal('8.99'),
        unit: 'KG',
        currentStock: 50,
      });

      const prodEvt = mockSocketServer._emitted.find((c: any) => c.event === 'product.updated');
      expect(prodEvt).toBeDefined();
      expect(prodEvt.data.data.name).toBe('Maçã Fuji');
      expect(prodEvt.data.data.price).toBe(8.99);
    });

    it('publishProductCreated: deve emitir product.created com dados do novo produto', () => {
      eventsService.publishProductCreated('tenant-hortifruti', {
        id: 'prod-novo',
        name: 'Pera Williams',
        price: 9.50,
        unit: 'KG',
        currentStock: 10,
      });

      const prodEvt = mockSocketServer._emitted.find((c: any) => c.event === 'product.created');
      expect(prodEvt).toBeDefined();
      expect(prodEvt.data.data.name).toBe('Pera Williams');
      expect(prodEvt.data.data.price).toBe(9.50);
    });

    it('publishProductDeleted: deve emitir product.deleted ao remover produto', () => {
      eventsService.publishProductDeleted('tenant-hortifruti', 'prod-antigo', 'Produto Antigo');

      const prodEvt = mockSocketServer._emitted.find((c: any) => c.event === 'product.deleted');
      expect(prodEvt).toBeDefined();
      expect(prodEvt.data.data.productId).toBe('prod-antigo');
      expect(prodEvt.data.data.name).toBe('Produto Antigo');
    });
  });

  describe('3. Revogação de Sessões em Tempo Real (Regra 9)', () => {
    it('deve desconectar imediatamente o socket quando o usuário for desativado', async () => {
      const token = jwtService.sign({
        sub: 'user-funcionario-demitido',
        userId: 'user-funcionario-demitido',
        role: 'CAIXA',
        tenantId: 'tenant-01',
      });

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-funcionario-demitido',
        name: 'Funcionário Demitido',
        email: 'demitido@loja.com',
        isActive: true,
        memberships: [{ tenantId: 'tenant-01', role: 'CAIXA' }],
      });

      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'tenant-01',
        name: 'Loja',
        isActive: true,
        status: 'ACTIVE',
      });

      const socket = createMockSocket(token);
      await gateway.handleConnection(socket);

      expect(socket._isDisconnected()).toBe(false);

      // Desativação do usuário
      eventsService.publishUserDeactivated('tenant-01', 'user-funcionario-demitido', 'Demitido da empresa');

      expect(socket._isDisconnected()).toBe(true);
      expect(socket._emitted).toContainEqual(
        expect.objectContaining({ event: 'auth:revoked', data: { reason: 'Demitido da empresa' } }),
      );
    });

    it('deve desconectar todas as conexões da loja quando o estabelecimento for bloqueado', async () => {
      const token1 = jwtService.sign({
        sub: 'caixa-1',
        userId: 'caixa-1',
        role: 'CAIXA',
        tenantId: 'tenant-bloqueado',
      });
      const token2 = jwtService.sign({
        sub: 'caixa-2',
        userId: 'caixa-2',
        role: 'CAIXA',
        tenantId: 'tenant-bloqueado',
      });

      mockPrisma.user.findUnique
        .mockResolvedValueOnce({
          id: 'caixa-1',
          name: 'Caixa 1',
          email: 'c1@loja.com',
          isActive: true,
          memberships: [{ tenantId: 'tenant-bloqueado', role: 'CAIXA' }],
        })
        .mockResolvedValueOnce({
          id: 'caixa-2',
          name: 'Caixa 2',
          email: 'c2@loja.com',
          isActive: true,
          memberships: [{ tenantId: 'tenant-bloqueado', role: 'CAIXA' }],
        });

      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'tenant-bloqueado',
        name: 'Loja Inadimplente',
        isActive: true,
        status: 'ACTIVE',
      });

      const socket1 = createMockSocket(token1);
      const socket2 = createMockSocket(token2);

      await gateway.handleConnection(socket1);
      await gateway.handleConnection(socket2);

      expect(socket1._isDisconnected()).toBe(false);
      expect(socket2._isDisconnected()).toBe(false);

      // Bloqueio do tenant
      eventsService.publishTenantSuspended('tenant-bloqueado', 'Mensalidade pendente');

      expect(socket1._isDisconnected()).toBe(true);
      expect(socket2._isDisconnected()).toBe(true);
      expect(socket1._emitted).toContainEqual(
        expect.objectContaining({ event: 'tenant:suspended', data: { reason: 'Mensalidade pendente' } }),
      );
      expect(socket2._emitted).toContainEqual(
        expect.objectContaining({ event: 'tenant:suspended', data: { reason: 'Mensalidade pendente' } }),
      );
    });

    it('publishTenantReactivated: deve emitir tenant.reactivated para o estabelecimento', () => {
      eventsService.publishTenantReactivated('tenant-bloqueado');

      const reactivatedEvt = mockSocketServer._emitted.find((c: any) => c.event === 'tenant.reactivated');
      expect(reactivatedEvt).toBeDefined();
      expect(reactivatedEvt.data.data.tenantId).toBe('tenant-bloqueado');
      expect(reactivatedEvt.data.data.status).toBe('ACTIVE');
    });
  });

  describe('4. Integração dos Serviços com Publicação de Eventos (Pós-Commit ACID)', () => {
    it('CashService.openSession deve persistir e publicar cash.opened', async () => {
      const publishSpy = vi.spyOn(eventsService, 'publishCashOpened');

      mockPrisma.cashSession.create.mockResolvedValue({
        id: 'sess-new',
        tenantId: 'tenant-hortifruti',
        operatorId: 'op-1',
        initialFloat: new Prisma.Decimal('150.00'),
        status: 'OPEN',
        openedAt: new Date(),
        operator: { name: 'Operador Teste' },
      });

      const cashService = new CashService(mockPrisma, eventsService);
      await cashService.openSession('tenant-hortifruti', 'op-1', { initialFloat: 150 });

      expect(publishSpy).toHaveBeenCalledWith(
        'tenant-hortifruti',
        expect.objectContaining({
          id: 'sess-new',
          operatorId: 'op-1',
          operatorName: 'Operador Teste',
        }),
      );
    });

    it('ProductsService.adjustLoss deve persistir baixa e publicar stock.updated após o commit', async () => {
      const publishSpy = vi.spyOn(eventsService, 'publishStockUpdated');

      mockPrisma.product.findFirst.mockResolvedValue({
        id: 'prod-morango',
        tenantId: 'tenant-hortifruti',
        name: 'Morango Caixa',
        price: new Prisma.Decimal('12.00'),
        currentStock: new Prisma.Decimal('20.000'),
        isActive: true,
      });

      mockPrisma.product.update.mockResolvedValue({
        id: 'prod-morango',
        name: 'Morango Caixa',
        unit: 'UN',
        currentStock: new Prisma.Decimal('18.000'),
      });

      mockPrisma.stockMovement.create.mockResolvedValue({
        id: 'mov-1',
        createdAt: new Date(),
      });

      const productsService = new ProductsService(mockPrisma, eventsService);
      await productsService.adjustLoss('tenant-hortifruti', 'prod-morango', {
        quantity: 2,
        reason: 'Caixas amassadas',
      });

      expect(publishSpy).toHaveBeenCalledWith(
        'tenant-hortifruti',
        expect.arrayContaining([
          expect.objectContaining({
            productId: 'prod-morango',
            productName: 'Morango Caixa',
            quantityChanged: -2,
            reason: 'Perda/Avaria: Caixas amassadas',
          }),
        ]),
      );
    });

    it('TenantsService.setTenantStatus deve persistir e publicar tenant.suspended', async () => {
      const publishSpy = vi.spyOn(eventsService, 'publishTenantSuspended');

      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 'tenant-hortifruti',
        name: 'Hortifruti',
        isActive: true,
      });
      mockPrisma.tenant.update.mockResolvedValue({
        id: 'tenant-hortifruti',
        name: 'Hortifruti',
        isActive: false,
        status: 'SUSPENDED',
      });

      const tenantsService = new TenantsService(mockPrisma, undefined, eventsService);
      await tenantsService.setTenantStatus('tenant-hortifruti', 'SUSPENDED', undefined, 'Inadimplência');

      expect(publishSpy).toHaveBeenCalledWith('tenant-hortifruti', 'Inadimplência');
    });

    it('ReceivablesService.payReceivable deve persistir quitação e publicar payment.created após o commit', async () => {
      const publishSpy = vi.spyOn(eventsService, 'publishPaymentCreated');

      mockPrisma.receivable.findFirst.mockResolvedValue({
        id: 'rec-1',
        tenantId: 'tenant-hortifruti',
        customerId: 'cust-1',
        saleId: 'sale-1',
        originalAmount: new Prisma.Decimal('100.00'),
        remainingBalance: new Prisma.Decimal('100.00'),
        status: 'PENDING',
        customer: { name: 'João', currentDebt: new Prisma.Decimal('100.00') },
      });

      mockPrisma.receivable.update.mockResolvedValue({
        id: 'rec-1',
        remainingBalance: new Prisma.Decimal('50.00'),
        status: 'PARTIALLY_PAID',
        saleId: 'sale-1',
      });

      mockPrisma.receivablePayment.create.mockResolvedValue({
        id: 'pay-1',
        amount: new Prisma.Decimal('50.00'),
      });

      mockPrisma.customer.update.mockResolvedValue({
        id: 'cust-1',
        name: 'João',
        currentDebt: new Prisma.Decimal('50.00'),
      });

      const receivablesService = new ReceivablesService(mockPrisma, eventsService);
      await receivablesService.payReceivable(
        'tenant-hortifruti',
        'rec-1',
        { amount: 50, paymentMethod: 'PIX' as any },
        'user-1',
      );

      expect(publishSpy).toHaveBeenCalledWith(
        'tenant-hortifruti',
        expect.objectContaining({
          saleId: 'sale-1',
          method: 'PIX',
          amount: 50,
        }),
      );
    });
  });
});
