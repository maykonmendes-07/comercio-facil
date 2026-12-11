import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenRevocationRegistry } from '../../common/guards/tenant-auth.guard';

export interface AuthenticatedUserPayload {
  userId: string;
  email: string;
  role: string;
  tenantId?: string;
  name?: string;
}

export interface RealtimeEnvelope<T = any> {
  eventId: string;
  event: string;
  timestamp: string;
  tenantId?: string;
  data: T;
}

@WebSocketGateway({
  cors: {
    origin: (requestOrigin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!requestOrigin) {
        return callback(null, true);
      }
      const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173';
      const configuredOrigins = rawOrigins
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin && origin !== '*');
      const isProd = process.env.NODE_ENV === 'production';

      if (
        configuredOrigins.includes(requestOrigin) ||
        (!isProd &&
          (requestOrigin === 'http://localhost:5173' ||
            requestOrigin === 'http://127.0.0.1:5173'))
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  },
  namespace: '/',
})
@Injectable()
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);

  // Mapeamento de conexões ativas: socketId -> { socket, user }
  private readonly clients = new Map<string, { socket: Socket; user: AuthenticatedUserPayload }>();

  // Índices para busca rápida: userId -> Set<socketId>, tenantId -> Set<socketId>
  private readonly userSockets = new Map<string, Set<string>>();
  private readonly tenantSockets = new Map<string, Set<string>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Autenticação e vinculação segura na conexão do WebSocket.
   * REGRAS:
   * 3. Associar as conexões autenticadas ao estabelecimento correto.
   * 4. Não permitir que o cliente escolha livremente a sala ou o tenant.
   * 5. Autorizar a inscrição em canais no servidor.
   * 8. Validar novamente as permissões de eventos sensíveis no banco.
   * 9. Invalidar sessões de contas desativadas e estabelecimentos suspensos.
   */
  async handleConnection(client: Socket) {
    try {
      // 1. Extração do token JWT do handshake auth ou header
      const rawToken =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!rawToken) {
        this.logger.warn(`Conexão rejeitada [${client.id}]: Token ausente.`);
        client.emit('error', { code: 'UNAUTHORIZED', message: 'Token de autenticação obrigatório.' });
        client.disconnect(true);
        return;
      }

      // 2. Verificação criptográfica do JWT utilizando o segredo configurado no JwtModule
      let payload: any;
      try {
        payload = this.jwtService.verify(rawToken);
      } catch (err: any) {
        this.logger.warn(`Conexão rejeitada [${client.id}]: Token inválido ou expirado.`);
        client.emit('error', { code: 'INVALID_TOKEN', message: 'Sessão expirada. Faça login novamente.' });
        client.disconnect(true);
        return;
      }

      const userId = payload.sub || payload.userId || payload.id;
      let tenantId = payload.tenantId;

      if (TokenRevocationRegistry.isRevoked(userId, payload.iat)) {
        this.logger.warn(`Conexão rejeitada [${client.id}]: Sessão revogada para '${userId}'.`);
        client.emit('auth:revoked', {
          reason: 'Sessão revogada após alteração de credenciais ou desativação.',
        });
        client.disconnect(true);
        return;
      }

      // 3. Validação do estado e papel real no banco de dados (Regras 8 e 9)
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          memberships: {
            include: { tenant: true },
          },
        },
      });

      if (!user || !user.isActive) {
        this.logger.warn(`Conexão rejeitada [${client.id}]: Usuário '${userId}' desativado ou inexistente.`);
        client.emit('auth:revoked', { reason: 'Conta de usuário desativada.' });
        client.disconnect(true);
        return;
      }

      const configuredDevEmail = process.env.DEV_EMAIL?.toLowerCase().trim();
      const memberships = Array.isArray(user.memberships) ? user.memberships : [];
      const isPlatformDev =
        memberships.some((m) => m.role === 'DEV') ||
        (!!configuredDevEmail && user.email === configuredDevEmail);

      let role: string;

      if (isPlatformDev) {
        role = 'DEV';
      } else {
        const matchedMembership = tenantId
          ? memberships.find((m) => m.tenantId === tenantId)
          : memberships[0];

        if (!matchedMembership) {
          this.logger.warn(`Conexão rejeitada [${client.id}]: Usuário sem vínculo válido com estabelecimento.`);
          client.emit('auth:revoked', { reason: 'Vínculo com o estabelecimento não encontrado.' });
          client.disconnect(true);
          return;
        }

        tenantId = matchedMembership.tenantId;
        role = matchedMembership.role;

        if (!tenantId) {
          this.logger.warn(`Conexão rejeitada [${client.id}]: Usuário sem estabelecimento associado.`);
          client.disconnect(true);
          return;
        }

        const tenant = await this.prisma.tenant.findUnique({
          where: { id: tenantId },
        });

        if (!tenant || !tenant.isActive || (tenant as any).status === 'SUSPENDED') {
          this.logger.warn(`Conexão rejeitada [${client.id}]: Estabelecimento '${tenantId}' suspenso.`);
          client.emit('tenant:suspended', { reason: 'Estabelecimento suspenso ou inativo.' });
          client.disconnect(true);
          return;
        }
      }

      const authenticatedUser: AuthenticatedUserPayload = {
        userId,
        email: user.email,
        role,
        tenantId,
        name: user.name,
      };

      // 4. Associação estrita do cliente às salas no servidor (Regra 4)
      client.data.user = authenticatedUser;
      this.clients.set(client.id, { socket: client, user: authenticatedUser });

      // Sala do usuário individual
      client.join(`user:${userId}`);
      if (!this.userSockets.has(userId)) {
        this.userSockets.set(userId, new Set());
      }
      this.userSockets.get(userId)!.add(client.id);

      // Sala do estabelecimento (somente para quem pertence a ele)
      if (tenantId) {
        client.join(`tenant:${tenantId}`);
        if (!this.tenantSockets.has(tenantId)) {
          this.tenantSockets.set(tenantId, new Set());
        }
        this.tenantSockets.get(tenantId)!.add(client.id);
      }

      // Sala global exclusiva para DEV
      if (role === 'DEV') {
        client.join('global:dev');
      }

      this.logger.log(
        `Cliente conectado [${client.id}]: ${user.name} (${role}) -> Tenant: ${tenantId || 'GLOBAL:DEV'}`,
      );

      // Emite confirmação de autenticação bem-sucedida
      client.emit('connection:ready', {
        authenticated: true,
        tenantId,
        role,
        userId,
        timestamp: new Date().toISOString(),
      });
    } catch (error: any) {
      this.logger.error(`Erro ao autenticar conexão WebSocket [${client.id}]: ${error.message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const record = this.clients.get(client.id);
    if (record) {
      const { user } = record;
      if (this.userSockets.has(user.userId)) {
        this.userSockets.get(user.userId)!.delete(client.id);
        if (this.userSockets.get(user.userId)!.size === 0) {
          this.userSockets.delete(user.userId);
        }
      }
      if (user.tenantId && this.tenantSockets.has(user.tenantId)) {
        this.tenantSockets.get(user.tenantId)!.delete(client.id);
        if (this.tenantSockets.get(user.tenantId)!.size === 0) {
          this.tenantSockets.delete(user.tenantId);
        }
      }
      this.clients.delete(client.id);
      this.logger.log(`Cliente desconectado [${client.id}]: ${user.name}`);
    }
  }

  /**
   * Envia evento para todas as conexões autenticadas de um estabelecimento.
   * Também replica para a sala global:dev para observabilidade.
   * REGRA 6: Não transmitir senhas, tokens ou dados desnecessários.
   * REGRA 12: Gera eventId único para de-duplicação no cliente.
   */
  emitToTenant<T>(tenantId: string, event: string, data: T) {
    const envelope: RealtimeEnvelope<T> = {
      eventId: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      event,
      timestamp: new Date().toISOString(),
      tenantId,
      data,
    };

    if (this.server) {
      this.server.to(`tenant:${tenantId}`).emit(event, envelope);
      // Notifica administradores DEV se necessário
      this.server.to('global:dev').emit(event, envelope);
    }

    return envelope;
  }

  /**
   * Envia evento específico para as conexões de um usuário.
   */
  emitToUser<T>(userId: string, event: string, data: T) {
    const envelope: RealtimeEnvelope<T> = {
      eventId: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      event,
      timestamp: new Date().toISOString(),
      data,
    };

    if (this.server) {
      this.server.to(`user:${userId}`).emit(event, envelope);
    }

    return envelope;
  }

  /**
   * Desconecta forçadamente todas as conexões de um usuário desativado (Regra 9).
   */
  disconnectUser(userId: string, reason: string) {
    const socketIds = this.userSockets.get(userId);
    if (!socketIds || socketIds.size === 0) return;

    for (const socketId of Array.from(socketIds)) {
      const clientRecord = this.clients.get(socketId);
      if (clientRecord) {
        clientRecord.socket.emit('auth:revoked', { reason });
        clientRecord.socket.disconnect(true);
      }
    }
    this.userSockets.delete(userId);
  }

  /**
   * Desconecta forçadamente todas as conexões de um estabelecimento suspenso (Regra 9).
   */
  disconnectTenant(tenantId: string, reason: string) {
    const socketIds = this.tenantSockets.get(tenantId);
    if (!socketIds || socketIds.size === 0) return;

    for (const socketId of Array.from(socketIds)) {
      const clientRecord = this.clients.get(socketId);
      if (clientRecord && clientRecord.user.role !== 'DEV') {
        clientRecord.socket.emit('tenant:suspended', { reason });
        clientRecord.socket.disconnect(true);
      }
    }
    this.tenantSockets.delete(tenantId);
  }

  /**
   * Retorna o número de conexões ativas por tenant (para diagnósticos).
   */
  getActiveConnectionsCount(tenantId?: string): number {
    if (tenantId) {
      return this.tenantSockets.get(tenantId)?.size || 0;
    }
    return this.clients.size;
  }
}
