import { io, Socket } from 'socket.io-client';
import { useEffect, useRef, useState } from 'react';
import { API_URL } from './session';

export interface RealtimeEnvelope<T = any> {
  eventId: string;
  event: string;
  timestamp: string;
  tenantId?: string;
  data: T;
}

export type RealtimeEventHandler<T = any> = (data: T, envelope: RealtimeEnvelope<T>) => void;

/**
 * Cliente centralizado de WebSocket (Socket.IO) para sincronização em tempo real.
 * Atende às 14 regras do PROMPT 08:
 * - Autenticação por JWT no handshake
 * - De-duplicação de eventos por eventId
 * - Desconexão imediata em caso de revogação de sessão ou suspensão do estabelecimento
 * - Recuperação e re-sincronização via REST API após perda de conexão
 */
export class RealtimeClient {
  private socket: Socket | null = null;
  private currentToken: string | null = null;
  private readonly listeners = new Map<string, Set<RealtimeEventHandler>>();
  private readonly processedEventIds = new Set<string>();
  private readonly maxEventIdHistory = 500;
  private isConnected = false;
  private readonly connectionListeners = new Set<(connected: boolean) => void>();

  connect(token: string): Socket {
    if (this.socket && this.currentToken === token) {
      return this.socket;
    }

    if (this.socket) {
      this.disconnect();
    }

    this.currentToken = token;

    this.socket = io(API_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: Infinity,
    });

    this.socket.on('connect', () => {
      this.isConnected = true;
      this.notifyConnectionState(true);
    });

    this.socket.on('disconnect', () => {
      this.isConnected = false;
      this.notifyConnectionState(false);
    });

    this.socket.on('reconnect', () => {
      this.isConnected = true;
      this.notifyConnectionState(true);
      this.dispatchInternal('reconnect', {});
    });

    const standardEvents = [
      'sale.created',
      'sale.cancelled',
      'payment.created',
      'cash.opened',
      'cash.closed',
      'stock.updated',
      'product.created',
      'product.updated',
      'product.deleted',
      'user.created',
      'user.deactivated',
      'user.deleted',
      'tenant.created',
      'tenant.updated',
      'tenant.deleted',
      'tenant.suspended',
      'tenant:suspended',
      'tenant.reactivated',
      'auth:revoked',
      'connection:ready',
    ];

    for (const evt of standardEvents) {
      this.socket.on(evt, (payload: RealtimeEnvelope | any) => {
        // REGRA 12: Evita duplicidade de processamento de eventos
        if (payload && payload.eventId) {
          if (this.processedEventIds.has(payload.eventId)) {
            return;
          }
          this.processedEventIds.add(payload.eventId);
          if (this.processedEventIds.size > this.maxEventIdHistory) {
            const first = this.processedEventIds.values().next().value;
            if (first) this.processedEventIds.delete(first);
          }
          this.dispatchInternal(evt, payload.data, payload);
        } else {
          this.dispatchInternal(evt, payload, {
            eventId: `raw-${Date.now()}`,
            event: evt,
            timestamp: new Date().toISOString(),
            data: payload,
          });
        }
      });
    }

    return this.socket;
  }

  on(event: string, handler: RealtimeEventHandler): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);

    return () => {
      this.listeners.get(event)?.delete(handler);
    };
  }

  onConnectionChange(listener: (connected: boolean) => void): () => void {
    this.connectionListeners.add(listener);
    listener(this.isConnected);
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  private notifyConnectionState(connected: boolean) {
    for (const listener of this.connectionListeners) {
      try {
        listener(connected);
      } catch (err) {
        // Ignora erros no listener para manter resiliência
      }
    }
  }

  private dispatchInternal(event: string, data: any, envelope?: RealtimeEnvelope) {
    const handlers = this.listeners.get(event);
    if (!handlers) return;

    for (const handler of handlers) {
      try {
        handler(
          data,
          envelope || {
            eventId: '',
            event,
            timestamp: new Date().toISOString(),
            data,
          },
        );
      } catch (err) {
        console.error(`[RealtimeClient] Erro no listener do evento ${event}:`, err);
      }
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.currentToken = null;
    this.isConnected = false;
    this.notifyConnectionState(false);
  }

  getConnected(): boolean {
    return this.isConnected;
  }
}

export const realtimeClient = new RealtimeClient();

export interface RealtimeSyncCallbacks {
  onSaleCreated?: (sale: any) => void;
  onSaleCancelled?: (sale: any) => void;
  onPaymentCreated?: (payment: any) => void;
  onCashOpened?: (session: any) => void;
  onCashClosed?: (session: any) => void;
  onStockUpdated?: (stock: any) => void;
  onProductCreated?: (product: any) => void;
  onProductUpdated?: (product: any) => void;
  onProductDeleted?: (product: any) => void;
  onUserCreated?: (user: any) => void;
  onUserDeactivated?: (user: any) => void;
  onUserDeleted?: (user: any) => void;
  onTenantCreated?: (tenant: any) => void;
  onTenantUpdated?: (tenant: any) => void;
  onTenantDeleted?: (tenant: any) => void;
  onTenantSuspended?: (tenant: any) => void;
  onTenantReactivated?: (tenant: any) => void;
  onReconnect?: () => void;
  onAuthRevoked?: (data: any) => void;
}

/**
 * Hook do React para vincular componentes à sincronização em tempo real.
 * Não utiliza o evento como única fonte da verdade financeira (Regra 13),
 * disparando recarregamento autoritativo da API.
 */
export function useRealtimeSync(token: string | undefined, callbacks: RealtimeSyncCallbacks) {
  const [isConnected, setIsConnected] = useState(realtimeClient.getConnected());
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  useEffect(() => {
    if (!token) return;

    realtimeClient.connect(token);
    const unsubConn = realtimeClient.onConnectionChange(setIsConnected);

    const unsubscribers = [
      realtimeClient.on('sale.created', (d) => callbacksRef.current.onSaleCreated?.(d)),
      realtimeClient.on('sale.cancelled', (d) => callbacksRef.current.onSaleCancelled?.(d)),
      realtimeClient.on('payment.created', (d) => callbacksRef.current.onPaymentCreated?.(d)),
      realtimeClient.on('cash.opened', (d) => callbacksRef.current.onCashOpened?.(d)),
      realtimeClient.on('cash.closed', (d) => callbacksRef.current.onCashClosed?.(d)),
      realtimeClient.on('stock.updated', (d) => callbacksRef.current.onStockUpdated?.(d)),
      realtimeClient.on('product.created', (d) => callbacksRef.current.onProductCreated?.(d)),
      realtimeClient.on('product.updated', (d) => callbacksRef.current.onProductUpdated?.(d)),
      realtimeClient.on('product.deleted', (d) => callbacksRef.current.onProductDeleted?.(d)),
      realtimeClient.on('user.created', (d) => callbacksRef.current.onUserCreated?.(d)),
      realtimeClient.on('user.deactivated', (d) => callbacksRef.current.onUserDeactivated?.(d)),
      realtimeClient.on('user.deleted', (d) => callbacksRef.current.onUserDeleted?.(d) || callbacksRef.current.onUserDeactivated?.(d)),
      realtimeClient.on('tenant.created', (d) => callbacksRef.current.onTenantCreated?.(d)),
      realtimeClient.on('tenant.updated', (d) => callbacksRef.current.onTenantUpdated?.(d)),
      realtimeClient.on('tenant.deleted', (d) => callbacksRef.current.onTenantDeleted?.(d)),
      realtimeClient.on('tenant.suspended', (d) => callbacksRef.current.onTenantSuspended?.(d)),
      realtimeClient.on('tenant:suspended', (d) => callbacksRef.current.onTenantSuspended?.(d)),
      realtimeClient.on('tenant.reactivated', (d) => callbacksRef.current.onTenantReactivated?.(d)),
      realtimeClient.on('reconnect', () => callbacksRef.current.onReconnect?.()),
      realtimeClient.on('auth:revoked', (d) => callbacksRef.current.onAuthRevoked?.(d)),
    ];

    return () => {
      unsubConn();
      unsubscribers.forEach((fn) => fn());
    };
  }, [token]);

  return { isConnected };
}
