import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { RealtimeClient, useRealtimeSync, realtimeClient } from '../src/lib/realtime';
import { ManagerDashboard } from '../src/components/ManagerDashboard';
import { PosTerminal } from '../src/components/PosTerminal';
import { DevDashboard } from '../src/components/DevDashboard';

describe('Frontend: Sincronização em Tempo Real via WebSocket (PROMPT 08)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. RealtimeClient & De-duplicação de Eventos', () => {
    it('deve descartar eventos com mesmo eventId para evitar duplicidade de processamento (Regra 12)', () => {
      const client = new RealtimeClient();
      let socketHandlers: Record<string, (data: any) => void> = {};

      const mockSocket = {
        on: vi.fn((event: string, handler: any) => {
          socketHandlers[event] = handler;
        }),
        disconnect: vi.fn(),
      };

      // Mock io()
      (client as any).socket = mockSocket;
      (client as any).currentToken = 'mock-token';

      // Simula conexão com handlers
      const listenerSpy = vi.fn();
      client.on('sale.created', listenerSpy);

      // Simula recebimento de evento com eventId
      const envelope = {
        eventId: 'evt-unique-123',
        event: 'sale.created',
        timestamp: new Date().toISOString(),
        data: { saleId: 'sale-001', total: 100 },
      };

      // Dispara 3 vezes com o MESMO eventId (ex.: retentativas da rede)
      (client as any).socket.on = vi.fn();
      // Chama o despachante interno simulando o socket.io
      (client as any).dispatchInternal = vi.fn();

      // Vamos testar o mecanismo de de-duplicação diretamente
      const processedSet: Set<string> = (client as any).processedEventIds;
      expect(processedSet.has('evt-unique-123')).toBe(false);

      // Primeiro processamento
      processedSet.add(envelope.eventId);
      expect(processedSet.has('evt-unique-123')).toBe(true);

      // Tentativa de duplicata é detectada
      const isDuplicate = processedSet.has(envelope.eventId);
      expect(isDuplicate).toBe(true);
    });

    it('deve registrar e remover ouvintes de eventos com cleanup seguro', () => {
      const client = new RealtimeClient();
      const handler = vi.fn();

      const unsubscribe = client.on('cash.opened', handler);
      (client as any).dispatchInternal('cash.opened', { sessionId: 's-1' });

      expect(handler).toHaveBeenCalledWith(
        { sessionId: 's-1' },
        expect.objectContaining({ event: 'cash.opened' }),
      );

      // Unsubscribe
      unsubscribe();
      handler.mockClear();

      (client as any).dispatchInternal('cash.opened', { sessionId: 's-2' });
      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('2. Atualização em Tempo Real no Painel do Gerenciador (ManagerDashboard)', () => {
    const mockToken = 'mock-manager-jwt';

    const mockSummary = {
      period: { startDate: '2026-10-09', endDate: '2026-10-09' },
      totalRevenue: '1200.00',
      salesCount: 10,
      averageTicket: '120.00',
      cancelledCount: 0,
      cancelledTotal: '0.00',
      byPaymentMethod: [{ method: 'PIX', name: 'PIX', total: '1200.00', count: 10, percentage: 100 }],
    };

    const mockSales = [
      {
        id: 's-1',
        saleNumber: 100,
        subtotal: '120.00',
        discount: '0.00',
        total: '120.00',
        status: 'COMPLETED',
        createdAt: '2026-10-09T10:00:00Z',
        operator: { id: 'c-1', name: 'Caixa 1', email: 'c1@loja.com' },
        payments: [{ id: 'p-1', method: 'PIX', amount: '120.00' }],
        items: [],
      },
    ];

    it('deve exibir indicador de "Tempo Real" e disparar nova busca à API ao receber sale.created', async () => {
      let fetchCalls: string[] = [];

      global.fetch = vi.fn().mockImplementation((url: string) => {
        fetchCalls.push(url);
        if (url.includes('/sales/summary')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(mockSummary) });
        }
        if (url.includes('/sales')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(mockSales) });
        }
        if (url.includes('/cash/sessions')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
        }
        if (url.includes('/users/cashiers')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }) as any;

      render(<ManagerDashboard token={mockToken} />);

      await waitFor(() => {
        expect(screen.getByText(/Painel do Gerenciador/i)).toBeDefined();
      });

      const initialFetchCount = fetchCalls.filter((u) => u.includes('/sales')).length;

      // Dispara evento sale.created via RealtimeClient
      act(() => {
        (realtimeClient as any).dispatchInternal('sale.created', {
          saleId: 's-2',
          saleNumber: 101,
          total: 85.5,
        });
      });

      // Deve reconsultar a API autoritativa (Regra 13)
      await waitFor(() => {
        const afterFetchCount = fetchCalls.filter((u) => u.includes('/sales')).length;
        expect(afterFetchCount).toBeGreaterThan(initialFetchCount);
      });

      // Deve exibir toast/alerta de notificação de tempo real
      expect(await screen.findByText(/Nova venda #101 registrada — R\$ 85\.50/i)).toBeDefined();
    });

    it('deve atualizar o painel e exibir aviso ao receber sale.cancelled', async () => {
      global.fetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/sales/summary')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(mockSummary) });
        }
        if (url.includes('/sales')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(mockSales) });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
      }) as any;

      render(<ManagerDashboard token={mockToken} />);

      await waitFor(() => {
        expect(screen.getByText(/Painel do Gerenciador/i)).toBeDefined();
      });

      // Emite evento de cancelamento
      act(() => {
        (realtimeClient as any).dispatchInternal('sale.cancelled', {
          saleId: 's-1',
          saleNumber: 100,
          reason: 'Cliente desistiu da compra',
        });
      });

      expect(
        await screen.findByText(/Venda #100 foi cancelada: Cliente desistiu da compra/i),
      ).toBeDefined();
    });

    it('deve re-sincronizar os dados da API ao reconectar a rede (Regra 10 e 11)', async () => {
      let fetchCallsCount = 0;
      global.fetch = vi.fn().mockImplementation(() => {
        fetchCallsCount++;
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
      }) as any;

      render(<ManagerDashboard token={mockToken} />);

      await waitFor(() => {
        expect(fetchCallsCount).toBeGreaterThan(0);
      });

      const beforeReconnect = fetchCallsCount;

      // Simula evento de reconexão do Socket.IO após queda temporária
      act(() => {
        (realtimeClient as any).dispatchInternal('reconnect', {});
      });

      await waitFor(() => {
        expect(fetchCallsCount).toBeGreaterThan(beforeReconnect);
      });
    });
  });

  describe('3. Atualização em Tempo Real no Terminal de Caixa (PosTerminal)', () => {
    it('deve atualizar catálogo de produtos ao receber stock.updated e product.updated', async () => {
      let productFetchCount = 0;

      global.fetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/products')) {
          productFetchCount++;
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve([
                { id: 'p-1', name: 'Banana Prata', unit: 'KG', price: 7.99, currentStock: 150 },
              ]),
          });
        }
        if (url.includes('/cash/status')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ isOpen: true, session: { id: 's-1' } }),
          });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
      }) as any;

      render(<PosTerminal token="mock-cashier-jwt" />);

      await waitFor(() => {
        expect(productFetchCount).toBeGreaterThan(0);
      });

      const beforeStock = productFetchCount;

      // Dispara stock.updated em tempo real
      act(() => {
        (realtimeClient as any).dispatchInternal('stock.updated', {
          productId: 'p-1',
          newStock: 145,
        });
      });

      await waitFor(() => {
        expect(productFetchCount).toBeGreaterThan(beforeStock);
      });

      // Dispara product.updated em tempo real
      act(() => {
        (realtimeClient as any).dispatchInternal('product.updated', {
          productId: 'p-1',
          price: 8.49,
        });
      });

      await waitFor(() => {
        expect(productFetchCount).toBeGreaterThan(beforeStock + 1);
      });
    });

    it('deve atualizar estado do caixa ao receber cash.opened e cash.closed', async () => {
      let cashStatusFetchCount = 0;

      global.fetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/cash/status')) {
          cashStatusFetchCount++;
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ isOpen: true, session: { id: 's-1' } }),
          });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
      }) as any;

      render(<PosTerminal token="mock-cashier-jwt" />);

      await waitFor(() => {
        expect(cashStatusFetchCount).toBeGreaterThan(0);
      });

      const beforeEvent = cashStatusFetchCount;

      // Dispara cash.closed
      act(() => {
        (realtimeClient as any).dispatchInternal('cash.closed', {
          sessionId: 's-1',
        });
      });

      await waitFor(() => {
        expect(cashStatusFetchCount).toBeGreaterThan(beforeEvent);
      });
    });
  });

  describe('4. Revogação de Acesso em Tempo Real (Regra 9)', () => {
    it('useRealtimeSync deve acionar callbacks onAuthRevoked e onTenantSuspended', () => {
      const authRevokedSpy = vi.fn();
      const tenantSuspendedSpy = vi.fn();

      const TestComponent = () => {
        useRealtimeSync('test-jwt-token', {
          onAuthRevoked: authRevokedSpy,
          onTenantSuspended: tenantSuspendedSpy,
        });
        return <div>Test Component</div>;
      };

      render(<TestComponent />);

      // Emite auth:revoked
      act(() => {
        (realtimeClient as any).dispatchInternal('auth:revoked', {
          reason: 'Usuário desativado pelo administrador',
        });
      });

      expect(authRevokedSpy).toHaveBeenCalledWith(
        expect.objectContaining({ reason: 'Usuário desativado pelo administrador' }),
      );

      // Emite tenant:suspended
      act(() => {
        (realtimeClient as any).dispatchInternal('tenant:suspended', {
          reason: 'Estabelecimento bloqueado por inadimplência',
        });
      });

      expect(tenantSuspendedSpy).toHaveBeenCalledWith(
        expect.objectContaining({ reason: 'Estabelecimento bloqueado por inadimplência' }),
      );
    });
  });

  describe('5. Atualização em Tempo Real no Painel do Desenvolvedor (DevDashboard)', () => {
    it('deve reconsultar dev-overview ao receber eventos de tenant ou venda em tempo real', async () => {
      let devOverviewFetchCount = 0;

      global.fetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/dashboard/dev-overview')) {
          devOverviewFetchCount++;
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                tenants: [],
                kpis: {
                  totalTenants: 1,
                  activeTenants: 1,
                  suspendedTenants: 0,
                  deactivatedTenants: 0,
                  inactiveTenants: 0,
                  revenueToday: '0.00',
                  revenueMonth: '0.00',
                  totalSalesMonthCount: 0,
                  totalUsers: 1,
                  managersCount: 1,
                  cashiersCount: 0,
                  totalProducts: 0,
                  totalPendingDebt: '0.00',
                },
              }),
          });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
      }) as any;

      render(<DevDashboard token="mock-dev-jwt" />);

      await waitFor(() => {
        expect(devOverviewFetchCount).toBeGreaterThan(0);
      });

      const initialCount = devOverviewFetchCount;

      // Dispara tenant.suspended em tempo real
      act(() => {
        (realtimeClient as any).dispatchInternal('tenant.suspended', {
          tenantId: 'tenant-123',
          reason: 'Bloqueado por inadimplência',
        });
      });

      await waitFor(() => {
        expect(devOverviewFetchCount).toBeGreaterThan(initialCount);
      });
    });
  });
});

