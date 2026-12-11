import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { UnauthorizedException, ForbiddenException, ExecutionContext } from '@nestjs/common';
import { TenantAuthGuard, TokenRevocationRegistry } from '../src/common/guards/tenant-auth.guard';
import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { DashboardService } from '../src/modules/dashboard/dashboard.service';
import * as bcrypt from 'bcryptjs';

describe('PROMPTS 09 A 13 — Validações de Dashboard, IAM, Hardening Multi-Tenant e Desempenho', () => {
  const jwtSecret = 'test-secret-security-hardening-prompts-09-13';
  const jwtService = new JwtService({ secret: jwtSecret });
  const reflector = new Reflector();

  beforeEach(() => {
    TokenRevocationRegistry.clear();
    vi.clearAllMocks();
  });

  // =========================================================================
  // PROMPT 09 — Atualização Automática do Dashboard e Isolamento Financeiro
  // =========================================================================
  describe('PROMPT 09: Dashboard do Gerenciador & Indicadores Consistentes', () => {
    it('deve calcular métricas do dia, mês, top produtos e estoque baixo respeitando estritamente o tenant', async () => {
      const mockPrisma: any = {
        sale: {
          findMany: vi.fn().mockResolvedValue([
            { total: '150.00' },
            { total: '50.00' },
          ]),
          aggregate: vi.fn().mockResolvedValue({
            _sum: { total: '2000.00' },
            _count: { _all: 10 },
          }),
        },
        receivable: {
          aggregate: vi.fn().mockResolvedValue({
            _sum: { remainingBalance: '350.00' },
            _count: { _all: 3 },
          }),
        },
        cashSession: {
          findFirst: vi.fn().mockResolvedValue({
            id: 'cs-1',
            status: 'OPEN',
            openedAt: new Date(),
            expectedCash: '200.00',
            operator: { id: 'u-1', name: 'Caixa Operador' },
          }),
        },
        product: {
          findMany: vi.fn().mockImplementation((args) => {
            if (args.where?.id) {
              return Promise.resolve([
                { id: 'p-1', name: 'Arroz 5kg', unit: 'UN' },
              ]);
            }
            return Promise.resolve([
              { id: 'p-1', name: 'Arroz 5kg', unit: 'UN', currentStock: '2.000', minStock: '5.000' },
              { id: 'p-2', name: 'Feijão 1kg', unit: 'UN', currentStock: '20.000', minStock: '10.000' },
            ]);
          }),
        },
        saleItem: {
          groupBy: vi.fn().mockResolvedValue([
            { productId: 'p-1', _sum: { quantity: 15, totalPrice: 300 } },
          ]),
        },
      };

      const dashboardService = new DashboardService(mockPrisma);
      const summary = await dashboardService.getSummary('tenant-comercio-a');

      expect(summary.today.revenue).toBe('200.00');
      expect(summary.today.salesCount).toBe(2);
      expect(summary.today.averageTicket).toBe('100.00');
      expect(summary.lowStockAlerts.length).toBe(1);
      expect(summary.lowStockAlerts[0].name).toBe('Arroz 5kg');
      expect(summary.topSellingProducts.length).toBe(1);
      expect(summary.topSellingProducts[0].name).toBe('Arroz 5kg');
      expect(mockPrisma.sale.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ tenantId: 'tenant-comercio-a' }),
        }),
      );
    });
  });

  // =========================================================================
  // PROMPT 10 — Desativação de contas e sessões ativas (IAM)
  // =========================================================================
  describe('PROMPT 10: Desativação de Contas, Sessões Ativas e Proteção ao Admin Único', () => {
    async function createContext(token: string, headers: Record<string, string> = {}, query = {}, body = {}) {
      const request: any = {
        headers: { authorization: `Bearer ${token}`, ...headers },
        query,
        body,
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => () => {},
        getClass: () => class {},
      } as unknown as ExecutionContext;
      return { context, request };
    }

    it('deve revogar imediatamente token já emitido após redefinição de senha', async () => {
      // 1. Gera token emitido no timestamp atual
      const token = await jwtService.signAsync({
        userId: 'user-alvo',
        tenantId: 'tenant-1',
        role: 'CAIXA',
        iat: Math.floor(Date.now() / 1000) - 10, // emitido 10 segundos atrás
      });

      const mockPrisma: any = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'user-alvo',
            name: 'Funcionário',
            email: 'func@loja.com',
            isActive: true,
            memberships: [{ tenantId: 'tenant-1', role: 'CAIXA', tenant: { isActive: true } }],
          }),
          update: vi.fn().mockResolvedValue({}),
        },
      };

      const eventsServiceMock: any = {
        disconnectUser: vi.fn(),
      };

      const usersService = new UsersService(mockPrisma, undefined, eventsServiceMock);
      const guard = new TenantAuthGuard(jwtService, reflector, mockPrisma);

      // Antes do reset de senha, o token tem permissão
      const { context: ctxBefore } = await createContext(token);
      await expect(guard.canActivate(ctxBefore)).resolves.toBe(true);

      // 2. Gerenciador redefine a senha do funcionário
      await usersService.resetPassword('user-alvo', 'novaSenha123', {
        id: 'gerente-1',
        name: 'Gerente Carlos',
        role: 'GERENCIADOR',
      }, 'tenant-1');

      expect(eventsServiceMock.disconnectUser).toHaveBeenCalledWith('user-alvo', expect.any(String));

      // 3. Usuário tenta continuar usando o token antigo -> DEVE ser barrado com 401
      const { context: ctxAfter } = await createContext(token);
      await expect(guard.canActivate(ctxAfter)).rejects.toThrow(/Sessão revogada/);
    });

    it('deve impedir a desativação do único administrador DEV da plataforma', async () => {
      const mockPrisma: any = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'dev-master',
            name: 'Dev Master',
            email: 'dev@comerciofacil.com',
            isActive: true,
            memberships: [{ role: 'DEV', tenantId: 'global' }],
          }),
        },
        membership: {
          count: vi.fn().mockResolvedValue(1), // Apenas 1 DEV ativo no sistema
        },
      };

      const usersService = new UsersService(mockPrisma);

      await expect(
        usersService.toggleStatus('global', 'outro-admin', 'dev-master', true),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deve desconectar conexões ativas e invalidar tokens quando um usuário é desativado', async () => {
      const token = await jwtService.signAsync({
        userId: 'user-caixa-1',
        tenantId: 'tenant-1',
        role: 'CAIXA',
        iat: Math.floor(Date.now() / 1000) - 5,
      });

      const mockPrisma: any = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'user-caixa-1',
            name: 'Caixa 1',
            email: 'caixa1@loja.com',
            isActive: true,
            memberships: [{ role: 'CAIXA', tenantId: 'tenant-1' }],
          }),
          update: vi.fn().mockResolvedValue({ id: 'user-caixa-1', isActive: false }),
        },
        membership: {
          findUnique: vi.fn().mockResolvedValue({ role: 'CAIXA' }),
        },
      };

      const eventsServiceMock: any = {
        publishUserDeactivated: vi.fn(),
        disconnectUser: vi.fn(),
      };

      const usersService = new UsersService(mockPrisma, undefined, eventsServiceMock);
      const guard = new TenantAuthGuard(jwtService, reflector, mockPrisma);

      await usersService.toggleStatus('tenant-1', 'gerente-1', 'user-caixa-1', false);

      expect(eventsServiceMock.publishUserDeactivated).toHaveBeenCalled();
      expect(eventsServiceMock.disconnectUser).toHaveBeenCalledWith('user-caixa-1', expect.any(String));

      // Token antigo deve ser recusado
      const request: any = { headers: { authorization: `Bearer ${token}` }, query: {}, body: {} };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => () => {},
        getClass: () => class {},
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(context)).rejects.toThrow(/Sessão revogada/);
    });
  });

  // =========================================================================
  // PROMPT 11 — Auditoria, Hardening e Isolamento Multi-Tenant
  // =========================================================================
  describe('PROMPT 11: Proteção Contra Força Bruta & Isolamento Multi-Tenant', () => {
    it('deve bloquear temporariamente conta após 5 tentativas de login consecutivas incorretas', async () => {
      const passwordHash = await bcrypt.hash('senhaCorreta123', 10);
      const mockPrisma: any = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'u-target',
            email: 'vitima@comercio.com',
            passwordHash,
            isActive: true,
            memberships: [{ role: 'CAIXA', tenant: { isActive: true } }],
          }),
        },
      };

      const authService = new AuthService(mockPrisma, jwtService);

      // 4 tentativas falhas devem lançar erro de credenciais inválidas
      for (let i = 0; i < 4; i++) {
        await expect(
          authService.login({ email: 'vitima@comercio.com', password: 'senhaErrada' }),
        ).rejects.toThrow('Credenciais inválidas.');
      }

      // 5ª tentativa falha deve disparar o lockout por força bruta
      await expect(
        authService.login({ email: 'vitima@comercio.com', password: 'senhaErrada' }),
      ).rejects.toThrow(/Limite de tentativas de login excedido/);

      // 6ª tentativa mesmo com senha correta DEVE continuar bloqueada pelo lockout
      await expect(
        authService.login({ email: 'vitima@comercio.com', password: 'senhaCorreta123' }),
      ).rejects.toThrow(/temporariamente bloqueada/);
    });

    it('deve barrar tentativa de spoofing injetando tenantId via query string (403 Forbidden)', async () => {
      const token = await jwtService.signAsync({
        userId: 'u-gerente',
        tenantId: 'tenant-comercio-a',
        role: 'GERENCIADOR',
      });

      const guard = new TenantAuthGuard(jwtService, reflector);
      const request: any = {
        headers: { authorization: `Bearer ${token}` },
        query: { tenantId: 'tenant-comercio-b' }, // Tentativa maliciosa de spoofing
        body: {},
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => () => {},
        getClass: () => class {},
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('deve barrar tentativa de alternar comércio com x-tenant-id se o usuário não for DEV', async () => {
      const token = await jwtService.signAsync({
        userId: 'u-gerente',
        tenantId: 'tenant-comercio-a',
        role: 'GERENCIADOR',
      });

      const mockPrisma: any = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'u-gerente',
            isActive: true,
            memberships: [{ tenantId: 'tenant-comercio-a', role: 'GERENCIADOR', tenant: { isActive: true } }],
          }),
        },
      };

      const guard = new TenantAuthGuard(jwtService, reflector, mockPrisma);
      const request: any = {
        headers: {
          authorization: `Bearer ${token}`,
          'x-tenant-id': 'tenant-comercio-b', // Proibido para não-DEV
        },
        query: {},
        body: {},
      };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => () => {},
        getClass: () => class {},
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(context)).rejects.toThrow(/não possuem permissão para alternar estabelecimentos/);
    });
  });
});
