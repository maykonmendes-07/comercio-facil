import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TenantAuthGuard } from '../src/common/guards/tenant-auth.guard';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator';

describe('Árvore de Perfis e Permissões (DEV > GERENCIADOR > CAIXA)', () => {
  let guard: TenantAuthGuard;
  let jwtService: JwtService;
  let reflector: Reflector;

  beforeEach(() => {
    jwtService = new JwtService({ secret: 'test-secret' });
    reflector = new Reflector();
    guard = new TenantAuthGuard(jwtService, reflector);
  });

  const createMockContext = (tokenPayload: any, requiredRoles?: string[], headers: Record<string, string> = {}) => {
    const token = jwtService.sign(tokenPayload);
    const request: any = {
      headers: {
        authorization: `Bearer ${token}`,
        ...headers,
      },
      query: {},
      body: {},
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(requiredRoles);

    return { context, request };
  };

  describe('1. Usuário Dev (Super Admin / Master)', () => {
    const devPayload = {
      userId: 'dev-001',
      tenantId: 'tenant-001',
      role: 'DEV',
      email: 'dev@comerciofacil.com',
      name: 'Dev Master',
    };

    it('deve ter acesso irrestrito a rotas exclusivas de DEV', async () => {
      const { context } = createMockContext(devPayload, ['DEV']);
      const canActivate = await guard.canActivate(context);
      expect(canActivate).toBe(true);
    });

    it('deve herdar acesso a rotas do GERENCIADOR', async () => {
      const { context } = createMockContext(devPayload, ['GERENCIADOR']);
      const canActivate = await guard.canActivate(context);
      expect(canActivate).toBe(true);
    });

    it('deve herdar acesso a rotas do CAIXA', async () => {
      const { context } = createMockContext(devPayload, ['CAIXA']);
      const canActivate = await guard.canActivate(context);
      expect(canActivate).toBe(true);
    });

    it('deve permitir sobrepor tenant via cabeçalho x-tenant-id para suporte a múltiplos comércios', async () => {
      const { context, request } = createMockContext(
        devPayload,
        ['GERENCIADOR'],
        { 'x-tenant-id': 'tenant-999-cliente' },
      );
      await guard.canActivate(context);
      expect(request.tenantId).toBe('tenant-999-cliente');
      expect(request.user.tenantId).toBe('tenant-999-cliente');
    });
  });

  describe('2. Usuário Gerenciador (Dono da Loja)', () => {
    const managerPayload = {
      userId: 'manager-001',
      tenantId: 'tenant-001',
      role: 'GERENCIADOR',
      email: 'dono@hortifruti.com',
      name: 'Seu José Gerente',
    };

    it('deve ter acesso a rotas gerenciais da sua loja (GERENCIADOR / OWNER)', async () => {
      const { context } = createMockContext(managerPayload, ['GERENCIADOR', 'OWNER']);
      const canActivate = await guard.canActivate(context);
      expect(canActivate).toBe(true);
    });

    it('deve ter acesso operacional às rotas de venda e caixa (herança descendente)', async () => {
      const { context } = createMockContext(managerPayload, ['CAIXA', 'OPERATOR']);
      const canActivate = await guard.canActivate(context);
      expect(canActivate).toBe(true);
    });

    it('NÃO deve ter acesso a rotas restritas exclusivamente ao DEV (403 Forbidden)', async () => {
      const { context } = createMockContext(managerPayload, ['DEV']);
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('deve ter seu tenantId estritamente isolado ao payload do JWT', async () => {
      const { context, request } = createMockContext(managerPayload, ['GERENCIADOR']);
      await guard.canActivate(context);
      expect(request.tenantId).toBe('tenant-001');
      expect(request.user.role).toBe('GERENCIADOR');
    });
  });

  describe('3. Usuário Caixa (Operador PDV)', () => {
    const cashierPayload = {
      userId: 'cashier-001',
      tenantId: 'tenant-001',
      role: 'CAIXA',
      email: 'caixa@hortifruti.com',
      name: 'Carlos Caixa',
    };

    it('deve ter acesso somente às rotas operacionais de venda e caixa', async () => {
      const { context } = createMockContext(cashierPayload, ['CAIXA', 'OPERATOR']);
      const canActivate = await guard.canActivate(context);
      expect(canActivate).toBe(true);
    });

    it('deve ter acesso a rotas sem restrição de role específica', async () => {
      const { context } = createMockContext(cashierPayload, undefined);
      const canActivate = await guard.canActivate(context);
      expect(canActivate).toBe(true);
    });

    it('NÃO deve acessar rotas do GERENCIADOR (dashboard gerencial, usuários, edição)', async () => {
      const { context } = createMockContext(cashierPayload, ['GERENCIADOR', 'OWNER']);
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('NÃO deve acessar rotas do DEV (403 Forbidden)', async () => {
      const { context } = createMockContext(cashierPayload, ['DEV']);
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });
  });
});
