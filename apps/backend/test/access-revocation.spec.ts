import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { TenantAuthGuard } from '../src/common/guards/tenant-auth.guard';
import { UsersService } from '../src/modules/users/users.service';

describe('Revogação de acesso: usuário desativado ou excluído perde acesso imediatamente', () => {
  const jwtService = new JwtService({ secret: 'test-secret-revogacao' });
  const reflector = new Reflector();
  let mockPrisma: any;
  let guard: TenantAuthGuard;

  beforeEach(() => {
    mockPrisma = { user: { findUnique: vi.fn() } };
    guard = new TenantAuthGuard(jwtService, reflector, mockPrisma);
  });

  async function contextFor(payload: Record<string, any>): Promise<{ context: ExecutionContext; request: any }> {
    const token = await jwtService.signAsync(payload);
    const request: any = { headers: { authorization: `Bearer ${token}` }, query: {}, body: {} };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => () => {},
      getClass: () => class {},
    } as unknown as ExecutionContext;
    return { context, request };
  }

  const payload = { userId: 'u-caixa', tenantId: 't-1', role: 'CAIXA' };

  it('permite acesso quando o usuário está ativo e vinculado a comércio ativo', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      isActive: true,
      memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
    });
    const { context, request } = await contextFor(payload);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user.role).toBe('CAIXA');
  });

  it('bloqueia token ainda válido de usuário desativado no banco', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      isActive: false,
      memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: true } }],
    });
    const { context } = await contextFor(payload);
    await expect(guard.canActivate(context)).rejects.toThrow(/desativado/);
  });

  it('bloqueia token ainda válido de usuário excluído do banco', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const { context } = await contextFor(payload);
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('bloqueia usuário cujo vínculo com o comércio foi removido', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ isActive: true, memberships: [] });
    const { context } = await contextFor(payload);
    await expect(guard.canActivate(context)).rejects.toThrow(/vínculo/);
  });

  it('bloqueia usuário de comércio desativado', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      isActive: true,
      memberships: [{ tenantId: 't-1', role: 'CAIXA', tenant: { isActive: false } }],
    });
    const { context } = await contextFor(payload);
    await expect(guard.canActivate(context)).rejects.toThrow(/comércio/);
  });

  it('exclusão de usuário com histórico de vendas revoga acesso preservando o histórico', async () => {
    const prisma: any = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'u-1', name: 'Caixa', memberships: [{ role: 'CAIXA' }] }),
        update: vi.fn().mockResolvedValue({}),
        delete: vi.fn(),
      },
      membership: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      sale: { count: vi.fn().mockResolvedValue(3) },
      cashSession: { count: vi.fn().mockResolvedValue(1) },
      $transaction: vi.fn(async (ops: any[]) => Promise.all(ops)),
    };
    const service = new UsersService(prisma);

    await service.deleteUser('u-1', 'gerente-1', false);

    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(prisma.membership.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u-1' } });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ isActive: false }) }),
    );
  });
});
