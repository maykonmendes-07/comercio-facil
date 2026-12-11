import { describe, it, expect, beforeEach } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { TenantAuthGuard } from '../src/common/guards/tenant-auth.guard';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator';

describe('Autenticação e Isolamento Multi-Tenant (Prompt 03 - Fase 2)', () => {
  let jwtService: JwtService;
  let reflector: Reflector;
  let guard: TenantAuthGuard;

  const JWT_SECRET = 'test-secret-key-comercio-facil-jwt';

  beforeEach(() => {
    jwtService = new JwtService({ secret: JWT_SECRET });
    reflector = new Reflector();
    guard = new TenantAuthGuard(jwtService, reflector);
  });

  function createMockExecutionContext(options: {
    headers?: Record<string, string>;
    query?: Record<string, any>;
    body?: Record<string, any>;
    roles?: string[];
  }): { context: ExecutionContext; request: any } {
    const request: any = {
      headers: options.headers || {},
      query: options.query || {},
      body: options.body || {},
    };

    const handler = () => {};
    const targetClass = class {};

    if (options.roles) {
      Reflect.defineMetadata(ROLES_KEY, options.roles, handler);
    }

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => handler,
      getClass: () => targetClass,
    } as unknown as ExecutionContext;

    return { context, request };
  }

  it('deve extrair tenantId e userId estritamente do token JWT válido', async () => {
    const tenantIdLoja1 = 'tenant-hortifruti-central-001';
    const userId = 'user-dono-001';

    const token = await jwtService.signAsync({
      sub: userId,
      userId,
      tenantId: tenantIdLoja1,
      role: 'OWNER',
      email: 'dono@hortifruti.com',
      name: 'Seu João',
    });

    const { context, request } = createMockExecutionContext({
      headers: { authorization: `Bearer ${token}` },
    });

    const allowed = await guard.canActivate(context);

    expect(allowed).toBe(true);
    expect(request.tenantId).toBe(tenantIdLoja1);
    expect(request.user.role).toBe('OWNER');
    expect(request.user.email).toBe('dono@hortifruti.com');
  });

  it('REGRA DE SEGURANÇA 17: deve rejeitar com erro Forbidden se o cliente tentar enviar tenantId via query string', async () => {
    const token = await jwtService.signAsync({
      userId: 'user-1',
      tenantId: 'tenant-loja-1',
      role: 'OWNER',
    });

    const { context } = createMockExecutionContext({
      headers: { authorization: `Bearer ${token}` },
      query: { tenantId: 'tenant-loja-concorrente-999' },
    });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('REGRA DE SEGURANÇA 17: deve rejeitar com erro Forbidden se o cliente tentar enviar tenantId no body', async () => {
    const token = await jwtService.signAsync({
      userId: 'user-1',
      tenantId: 'tenant-loja-1',
      role: 'OWNER',
    });

    const { context } = createMockExecutionContext({
      headers: { authorization: `Bearer ${token}` },
      body: { tenantId: 'tenant-loja-concorrente-999', name: 'Tentativa Hacker' },
    });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('deve garantir isolamento absoluto entre dois Tenants distintos (Tenant A vs Tenant B)', async () => {
    const tenantA = 'tenant-padaria-pao-quente';
    const tenantB = 'tenant-acougue-boi-gordo';

    const tokenTenantA = await jwtService.signAsync({
      userId: 'user-a',
      tenantId: tenantA,
      role: 'OPERATOR',
    });

    const tokenTenantB = await jwtService.signAsync({
      userId: 'user-b',
      tenantId: tenantB,
      role: 'OPERATOR',
    });

    const reqA = createMockExecutionContext({
      headers: { authorization: `Bearer ${tokenTenantA}` },
    });
    const reqB = createMockExecutionContext({
      headers: { authorization: `Bearer ${tokenTenantB}` },
    });

    await guard.canActivate(reqA.context);
    await guard.canActivate(reqB.context);

    // O contexto de requisição A tem estritamente o Tenant A
    expect(reqA.request.tenantId).toBe(tenantA);
    expect(reqA.request.tenantId).not.toBe(tenantB);

    // O contexto de requisição B tem estritamente o Tenant B
    expect(reqB.request.tenantId).toBe(tenantB);
    expect(reqB.request.tenantId).not.toBe(tenantA);
  });

  it('deve aplicar RBAC e bloquear OPERATOR em rotas restritas ao OWNER', async () => {
    const operatorToken = await jwtService.signAsync({
      userId: 'user-caixa',
      tenantId: 'tenant-1',
      role: 'OPERATOR',
    });

    const { context } = createMockExecutionContext({
      headers: { authorization: `Bearer ${operatorToken}` },
      roles: ['OWNER'], // Rota protegida apenas para proprietário
    });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('deve aplicar RBAC e permitir OWNER em rotas restritas ao OWNER', async () => {
    const ownerToken = await jwtService.signAsync({
      userId: 'user-proprietario',
      tenantId: 'tenant-1',
      role: 'OWNER',
    });

    const { context, request } = createMockExecutionContext({
      headers: { authorization: `Bearer ${ownerToken}` },
      roles: ['OWNER'],
    });

    const allowed = await guard.canActivate(context);
    expect(allowed).toBe(true);
    expect(request.user.role).toBe('OWNER');
  });

  it('deve rejeitar requisição sem header de autorização', async () => {
    const { context } = createMockExecutionContext({
      headers: {},
    });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });
});
