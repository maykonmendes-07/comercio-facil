import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { TenantAuthGuard } from '../src/common/guards/tenant-auth.guard';
import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator';
import * as bcrypt from 'bcryptjs';

describe('Segurança e Hierarquia de Usuários: DEV, GERENCIADOR e CAIXA (Prompt 03)', () => {
  let jwtService: JwtService;
  let reflector: Reflector;
  let mockPrisma: any;
  let guard: TenantAuthGuard;
  let authService: AuthService;
  let usersService: UsersService;
  let originalDevEmail: string | undefined;

  const JWT_SECRET = 'ultra-secure-test-jwt-secret-key-32chars';

  beforeEach(() => {
    originalDevEmail = process.env.DEV_EMAIL;
    delete process.env.DEV_EMAIL;
    jwtService = new JwtService({ secret: JWT_SECRET });
    reflector = new Reflector();
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        findMany: vi.fn(),
      },
      tenant: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        findMany: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
        findMany: vi.fn(),
      },
      sale: {
        count: vi.fn().mockResolvedValue(0),
      },
      cashSession: {
        count: vi.fn().mockResolvedValue(0),
      },
      $transaction: vi.fn(async (arg) => (typeof arg === 'function' ? arg(mockPrisma) : Promise.all(arg))),
    };

    guard = new TenantAuthGuard(jwtService, reflector, mockPrisma);
    authService = new AuthService(mockPrisma, jwtService);
    usersService = new UsersService(mockPrisma);
  });

  afterEach(() => {
    if (originalDevEmail === undefined) {
      delete process.env.DEV_EMAIL;
    } else {
      process.env.DEV_EMAIL = originalDevEmail;
    }
  });

  function createMockContext(token: string, options: {
    requiredRoles?: string[];
    headers?: Record<string, string>;
    query?: Record<string, any>;
    body?: Record<string, any>;
  } = {}): { context: ExecutionContext; request: any } {
    const request: any = {
      headers: {
        authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
      query: options.query || {},
      body: options.body || {},
    };

    const handler = () => {};
    const targetClass = class {};

    if (options.requiredRoles) {
      Reflect.defineMetadata(ROLES_KEY, options.requiredRoles, handler);
    }

    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => handler,
      getClass: () => targetClass,
    } as unknown as ExecutionContext;

    return { context, request };
  }

  // --------------------------------------------------------------------------
  // 1. LOGIN DE CADA PAPEL (DEV, GERENCIADOR, CAIXA)
  // --------------------------------------------------------------------------
  describe('1. Login de cada papel', () => {
    it('deve realizar login de usuário DEV retornando role DEV e dados do estabelecimento', async () => {
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-dev-id',
        name: 'Dev Master',
        email: 'dev@comerciofacil.com',
        passwordHash,
        isActive: true,
        memberships: [
          {
            role: 'DEV',
            tenantId: 'tenant-global',
            tenant: { id: 'tenant-global', name: 'Plataforma Global', slug: 'global', isActive: true },
          },
        ],
      });

      const res = await authService.login({ email: 'dev@comerciofacil.com', password: '123456' });

      expect(res.user.role).toBe('DEV');
      expect(res.user.email).toBe('dev@comerciofacil.com');
      expect(res.accessToken).toBeDefined();

      const decoded: any = jwtService.verify(res.accessToken);
      expect(decoded.role).toBe('DEV');
      expect(decoded.userId).toBe('user-dev-id');
    });

    it('deve realizar login do usuário DEV configurado via DEV_EMAIL com role DEV mesmo sem tenantId prévio', async () => {
      process.env.DEV_EMAIL = 'admin@comerciofacil.local';
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-admin-dev',
        name: 'Administrador DEV',
        email: 'admin@comerciofacil.local',
        passwordHash,
        isActive: true,
        memberships: [],
      });

      const res = await authService.login({ email: 'admin@comerciofacil.local', password: '123456' });

      expect(res.user.role).toBe('DEV');
      expect(res.user.email).toBe('admin@comerciofacil.local');
      expect(res.accessToken).toBeDefined();

      const decoded: any = jwtService.verify(res.accessToken);
      expect(decoded.role).toBe('DEV');
      expect(decoded.userId).toBe('user-admin-dev');
    });

    it('deve realizar login de usuário GERENCIADOR retornando role GERENCIADOR', async () => {
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-gerente-id',
        name: 'Seu José',
        email: 'dono@hortifruti.com',
        passwordHash,
        isActive: true,
        memberships: [
          {
            role: 'GERENCIADOR',
            tenantId: 'tenant-hortifruti',
            tenant: { id: 'tenant-hortifruti', name: 'Hortifruti Central', slug: 'hortifruti', isActive: true },
          },
        ],
      });

      const res = await authService.login({ email: 'dono@hortifruti.com', password: '123456' });

      expect(res.user.role).toBe('GERENCIADOR');
      expect(res.tenant.id).toBe('tenant-hortifruti');
      expect(res.accessToken).toBeDefined();
    });

    it('deve realizar login de usuário CAIXA retornando role CAIXA', async () => {
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-caixa-id',
        name: 'Carlos Silva',
        email: 'caixa@hortifruti.com',
        passwordHash,
        isActive: true,
        memberships: [
          {
            role: 'CAIXA',
            tenantId: 'tenant-hortifruti',
            tenant: { id: 'tenant-hortifruti', name: 'Hortifruti Central', slug: 'hortifruti', isActive: true },
          },
        ],
      });

      const res = await authService.login({ email: 'caixa@hortifruti.com', password: '123456' });

      expect(res.user.role).toBe('CAIXA');
      expect(res.tenant.id).toBe('tenant-hortifruti');
      expect(res.accessToken).toBeDefined();
    });

    it('deve permitir login de DEV via DEV_EMAIL mesmo sem nenhum vínculo de estabelecimento (memberships vazio)', async () => {
      process.env.DEV_EMAIL = 'dev@comerciofacil.com';
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-dev-global-id',
        name: 'Dev Global',
        email: 'dev@comerciofacil.com',
        passwordHash,
        isActive: true,
        memberships: [],
      });

      const res = await authService.login({ email: 'dev@comerciofacil.com', password: '123456' });

      expect(res.user.role).toBe('DEV');
      expect(res.user.email).toBe('dev@comerciofacil.com');
      expect(res.tenant.id).toBe('global-dev');
      expect(res.accessToken).toBeDefined();

      const decoded: any = jwtService.verify(res.accessToken);
      expect(decoded.role).toBe('DEV');
      expect(decoded.tenantId).toBe('global-dev');
    });

    it('NÃO deve conceder acesso DEV por e-mail hardcoded quando DEV_EMAIL não estiver configurada', async () => {
      delete process.env.DEV_EMAIL;
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-fake-dev',
        name: 'Falso Dev',
        email: 'dev@comerciofacil.com',
        passwordHash,
        isActive: true,
        memberships: [],
      });

      await expect(
        authService.login({ email: 'dev@comerciofacil.com', password: '123456' }),
      ).rejects.toThrow(new UnauthorizedException('Usuário não possui vínculo ativo com nenhum estabelecimento.'));
    });

    it('deve bloquear usuário não-DEV que não possua vínculo ativo com estabelecimento', async () => {
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-sem-loja-id',
        name: 'Usuário Sem Loja',
        email: 'semloja@exemplo.com',
        passwordHash,
        isActive: true,
        memberships: [],
      });

      await expect(
        authService.login({ email: 'semloja@exemplo.com', password: '123456' }),
      ).rejects.toThrow(new UnauthorizedException('Usuário não possui vínculo ativo com nenhum estabelecimento.'));
    });
  });

  // --------------------------------------------------------------------------
  // 2. ACESSO AUTORIZADO
  // --------------------------------------------------------------------------
  describe('2. Acesso autorizado por hierarquia', () => {
    it('deve autorizar DEV a acessar rotas de DEV, GERENCIADOR e CAIXA', async () => {
      const token = jwtService.sign({ userId: 'dev-1', tenantId: 't-1', role: 'DEV' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'dev-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'DEV', tenant: { isActive: true } }],
      });

      const reqDev = createMockContext(token, { requiredRoles: ['DEV'] });
      await expect(guard.canActivate(reqDev.context)).resolves.toBe(true);

      const reqManager = createMockContext(token, { requiredRoles: ['GERENCIADOR'] });
      await expect(guard.canActivate(reqManager.context)).resolves.toBe(true);

      const reqCashier = createMockContext(token, { requiredRoles: ['CAIXA'] });
      await expect(guard.canActivate(reqCashier.context)).resolves.toBe(true);
    });

    it('deve autorizar DEV via DEV_EMAIL mesmo com tenantId global e sem vínculo de estabelecimento no banco', async () => {
      process.env.DEV_EMAIL = 'dev@comerciofacil.com';
      const token = jwtService.sign({ userId: 'dev-global', tenantId: 'global-dev', role: 'DEV' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'dev-global',
        email: 'dev@comerciofacil.com',
        isActive: true,
        memberships: [],
      });

      const reqDev = createMockContext(token, { requiredRoles: ['DEV'] });
      await expect(guard.canActivate(reqDev.context)).resolves.toBe(true);
    });

    it('NÃO deve escalar usuário CAIXA para DEV pelo e-mail dev@comerciofacil.com sem role DEV no banco', async () => {
      delete process.env.DEV_EMAIL;
      const token = jwtService.sign({ userId: 'cx-fake-dev', tenantId: 't-1', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'cx-fake-dev',
        email: 'dev@comerciofacil.com',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
      });

      const { context, request } = createMockContext(token, { requiredRoles: ['CAIXA'] });
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.user.role).toBe('CAIXA');

      const { context: devCtx } = createMockContext(token, { requiredRoles: ['DEV'] });
      await expect(guard.canActivate(devCtx)).rejects.toThrow(ForbiddenException);
    });

    it('deve autorizar GERENCIADOR a acessar rotas de GERENCIADOR e rotas de CAIXA', async () => {
      const token = jwtService.sign({ userId: 'mgr-1', tenantId: 't-1', role: 'GERENCIADOR' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'mgr-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'GERENCIADOR', tenant: { isActive: true } }],
      });

      const reqManager = createMockContext(token, { requiredRoles: ['GERENCIADOR'] });
      await expect(guard.canActivate(reqManager.context)).resolves.toBe(true);

      const reqCashier = createMockContext(token, { requiredRoles: ['CAIXA'] });
      await expect(guard.canActivate(reqCashier.context)).resolves.toBe(true);
    });

    it('deve autorizar CAIXA a acessar rotas operacionais de CAIXA', async () => {
      const token = jwtService.sign({ userId: 'cx-1', tenantId: 't-1', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'cx-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
      });

      const reqCashier = createMockContext(token, { requiredRoles: ['CAIXA'] });
      await expect(guard.canActivate(reqCashier.context)).resolves.toBe(true);
    });
  });

  // --------------------------------------------------------------------------
  // 3. ACESSO NEGADO
  // --------------------------------------------------------------------------
  describe('3. Acesso negado (403 Forbidden)', () => {
    it('deve bloquear CAIXA ao tentar acessar rota exclusiva de GERENCIADOR', async () => {
      const token = jwtService.sign({ userId: 'cx-1', tenantId: 't-1', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'cx-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
      });

      const { context } = createMockContext(token, { requiredRoles: ['GERENCIADOR'] });
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('deve bloquear CAIXA ao tentar acessar rota exclusiva de DEV', async () => {
      const token = jwtService.sign({ userId: 'cx-1', tenantId: 't-1', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'cx-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
      });

      const { context } = createMockContext(token, { requiredRoles: ['DEV'] });
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('deve bloquear GERENCIADOR ao tentar acessar rota exclusiva de DEV', async () => {
      const token = jwtService.sign({ userId: 'mgr-1', tenantId: 't-1', role: 'GERENCIADOR' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'mgr-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'GERENCIADOR', tenant: { isActive: true } }],
      });

      const { context } = createMockContext(token, { requiredRoles: ['DEV'] });
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });
  });

  // --------------------------------------------------------------------------
  // 4. TENTATIVA DE ALTERAÇÃO DE PAPEL / ELEVAÇÃO DE PRIVILÉGIOS
  // --------------------------------------------------------------------------
  describe('4. Tentativa de alteração de papel e elevação de privilégios', () => {
    it('deve ignorar role manipulada no token JWT e obter a role verdadeira do banco', async () => {
      // Cliente forja no token role="DEV", mas no PostgreSQL ele é "CAIXA"
      const forgedToken = jwtService.sign({ userId: 'cx-1', tenantId: 't-1', role: 'DEV' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'cx-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
      });

      const { context, request } = createMockContext(forgedToken, { requiredRoles: ['CAIXA'] });
      await guard.canActivate(context);

      // O guard deve forçar a role consultada no PostgreSQL
      expect(request.user.role).toBe('CAIXA');
    });

    it('deve bloquear usuário com role forjada ao tentar acessar rota restrita', async () => {
      const forgedToken = jwtService.sign({ userId: 'cx-1', tenantId: 't-1', role: 'DEV' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'cx-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
      });

      // Rota exige DEV
      const { context } = createMockContext(forgedToken, { requiredRoles: ['DEV'] });
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('GERENCIADOR não pode modificar usuário DEV nem se auto-promover', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'dev-master',
        memberships: [{ tenantId: 't-1', role: 'DEV' }],
      });

      // Gerenciador tentando alterar dev-master
      await expect(
        usersService.updateUser('dev-master', { name: 'Tentativa Hacker' }, 'mgr-1', false, 't-1'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // --------------------------------------------------------------------------
  // 5. TENTATIVA DE ACESSO A OUTRO ESTABELECIMENTO
  // --------------------------------------------------------------------------
  describe('5. Tentativa de acesso a outro estabelecimento', () => {
    it('deve rejeitar com ForbiddenException se cliente enviar tenantId via query string', async () => {
      const token = jwtService.sign({ userId: 'mgr-1', tenantId: 't-1', role: 'GERENCIADOR' });
      const { context } = createMockContext(token, {
        query: { tenantId: 'tenant-concorrente-999' },
      });

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('deve rejeitar com ForbiddenException se cliente enviar tenantId no corpo da requisição', async () => {
      const token = jwtService.sign({ userId: 'mgr-1', tenantId: 't-1', role: 'GERENCIADOR' });
      const { context } = createMockContext(token, {
        body: { tenantId: 'tenant-concorrente-999', name: 'Item' },
      });

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('deve rejeitar com ForbiddenException se usuário não-DEV tentar enviar cabeçalho x-tenant-id', async () => {
      const token = jwtService.sign({ userId: 'mgr-1', tenantId: 't-1', role: 'GERENCIADOR' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'mgr-1',
        isActive: true,
        memberships: [{ tenantId: 't-1', role: 'GERENCIADOR', tenant: { isActive: true } }],
      });

      const { context } = createMockContext(token, {
        headers: { 'x-tenant-id': 'tenant-concorrente-999' },
      });

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('GERENCIADOR não pode alterar usuário de outro estabelecimento', async () => {
      // Usuário pertence ao tenant-concorrente, mas o gerenciador é do tenant-loja-1
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-outro-tenant',
        memberships: [{ tenantId: 'tenant-concorrente', role: 'CAIXA' }],
      });

      await expect(
        usersService.updateUser('user-outro-tenant', { name: 'Teste' }, 'mgr-1', false, 'tenant-loja-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('GERENCIADOR não pode excluir usuário de outro estabelecimento', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-outro-tenant',
        memberships: [{ tenantId: 'tenant-concorrente', role: 'CAIXA' }],
      });

      await expect(
        usersService.deleteUser('user-outro-tenant', 'mgr-1', false, 'tenant-loja-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // --------------------------------------------------------------------------
  // 6. USUÁRIO SEM ESTABELECIMENTO VÁLIDO
  // --------------------------------------------------------------------------
  describe('6. Usuário sem estabelecimento válido', () => {
    it('deve bloquear login de usuário sem nenhum vínculo com loja ativa', async () => {
      const passwordHash = await bcrypt.hash('123456', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-sem-loja',
        email: 'orfa@loja.com',
        passwordHash,
        isActive: true,
        memberships: [], // Sem vínculos
      });

      await expect(
        authService.login({ email: 'orfa@loja.com', password: '123456' }),
      ).rejects.toThrow('Usuário não possui vínculo ativo com nenhum estabelecimento.');
    });

    it('deve bloquear requisição de usuário cujo vínculo foi removido posteriormente', async () => {
      const token = jwtService.sign({ userId: 'u-1', tenantId: 't-removido', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        isActive: true,
        memberships: [], // Vínculo foi removido
      });

      const { context } = createMockContext(token);
      await expect(guard.canActivate(context)).rejects.toThrow('Seu vínculo com o comércio foi removido. O acesso foi encerrado.');
    });

    it('deve bloquear requisição se o estabelecimento do usuário foi desativado', async () => {
      const token = jwtService.sign({ userId: 'u-1', tenantId: 't-inativo', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-1',
        isActive: true,
        memberships: [{ tenantId: 't-inativo', role: 'CAIXA', tenant: { isActive: false } }],
      });

      const { context } = createMockContext(token);
      await expect(guard.canActivate(context)).rejects.toThrow('O comércio vinculado ao seu usuário foi desativado.');
    });
  });

  // --------------------------------------------------------------------------
  // 7. SESSÃO INVÁLIDA OU EXPIRADA
  // --------------------------------------------------------------------------
  describe('7. Sessão inválida ou expirada', () => {
    it('deve rejeitar requisição sem header Authorization', async () => {
      const request: any = { headers: {}, query: {}, body: {} };
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => () => {},
        getClass: () => class {},
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(context)).rejects.toThrow('Token de autenticação ausente ou inválido.');
    });

    it('deve rejeitar token com assinatura corrompida ou inválida', async () => {
      const invalidToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token-adulterado.assinatura-falsa';
      const { context } = createMockContext(invalidToken);

      await expect(guard.canActivate(context)).rejects.toThrow('Token inválido ou expirado.');
    });

    it('deve rejeitar token expirado', async () => {
      const expiredToken = jwtService.sign(
        { userId: 'u-1', tenantId: 't-1', role: 'CAIXA' },
        { expiresIn: '-1s' }, // Já expirado
      );
      const { context } = createMockContext(expiredToken);

      await expect(guard.canActivate(context)).rejects.toThrow('Token inválido ou expirado.');
    });

    it('deve rejeitar token de usuário que foi desativado no banco de dados', async () => {
      const token = jwtService.sign({ userId: 'u-desativado', tenantId: 't-1', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'u-desativado',
        isActive: false, // Desativado no banco
        memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
      });

      const { context } = createMockContext(token);
      await expect(guard.canActivate(context)).rejects.toThrow('Seu usuário foi desativado. O acesso ao sistema foi encerrado.');
    });

    it('deve rejeitar token de usuário que foi excluído do banco de dados', async () => {
      const token = jwtService.sign({ userId: 'u-excluido', tenantId: 't-1', role: 'CAIXA' });
      mockPrisma.user.findUnique.mockResolvedValue(null); // Excluído do banco

      const { context } = createMockContext(token);
      await expect(guard.canActivate(context)).rejects.toThrow('Seu usuário foi excluído. O acesso ao sistema foi encerrado.');
    });
  });
});
