import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UsersService } from '../src/modules/users/users.service';
import { TenantsService } from '../src/modules/tenants/tenants.service';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('UsersService & TenantsService (Gerenciamento e Edição)', () => {
  let usersService: UsersService;
  let tenantsService: TenantsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      tenant: {
        findUnique: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    usersService = new UsersService(mockPrisma);
    tenantsService = new TenantsService(mockPrisma);
  });

  describe('TenantsService', () => {
    it('deve retornar dados do comércio com estatísticas consolidadas', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({
        id: 't-1',
        name: 'Mercadinho do Bairro',
        tradeName: 'Mercadinho VIP',
        document: '12.345.678/0001-90',
        slug: 'mercadinho-vip',
        isActive: true,
        _count: { products: 15, sales: 42, memberships: 3 },
      });

      const res = await tenantsService.getMyStore('t-1');
      expect(res.name).toBe('Mercadinho do Bairro');
      expect(res.stats.totalProducts).toBe(15);
      expect(res.stats.totalSales).toBe(42);
      expect(res.stats.totalTeamMembers).toBe(3);
    });

    it('deve atualizar dados do comércio quando chamado pelo Gerenciador', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: 't-1', name: 'Antigo Nome' });
      mockPrisma.tenant.update.mockResolvedValue({
        id: 't-1',
        name: 'Novo Nome Supermercado',
        tradeName: 'Supermercado Top',
        document: '99.888.777/0001-11',
        slug: 'super-top',
        isActive: true,
        updatedAt: new Date(),
      });

      const updated = await tenantsService.updateMyStore('t-1', {
        name: 'Novo Nome Supermercado',
        tradeName: 'Supermercado Top',
        document: '99.888.777/0001-11',
      });

      expect(updated.name).toBe('Novo Nome Supermercado');
      expect(mockPrisma.tenant.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 't-1' },
          data: expect.objectContaining({ name: 'Novo Nome Supermercado' }),
        }),
      );
    });
  });

  describe('UsersService (Gerenciador administrando Caixas)', () => {
    it('deve cadastrar um novo operador de caixa com role CAIXA', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'u-caixa-1',
        name: 'Maria Caixa',
        email: 'maria@loja.com',
        isActive: true,
      });
      mockPrisma.membership.create.mockResolvedValue({
        id: 'm-1',
        tenantId: 't-1',
        userId: 'u-caixa-1',
        role: 'CAIXA',
      });

      const cashier = await usersService.createCashier('t-1', {
        name: 'Maria Caixa',
        email: 'maria@loja.com',
        password: 'SenhaForte123!',
      });

      expect(cashier.name).toBe('Maria Caixa');
      expect(cashier.role).toBe('CAIXA');
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'maria@loja.com',
            passwordHash: expect.any(String),
          }),
        }),
      );
    });

    it('deve impedir criação de caixa se usuário já faz parte da equipe deste comércio', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'u-existente' });
      mockPrisma.membership.findUnique.mockResolvedValue({ id: 'm-existente' });

      await expect(
        usersService.createCashier('t-1', {
          name: 'Duplicado',
          email: 'duplicado@loja.com',
          password: '123456',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('não deve permitir que o usuário altere o status da sua própria conta', async () => {
      await expect(
        usersService.toggleStatus('t-1', 'user-self', 'user-self', false),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deve listar membros da equipe com papéis identificados', async () => {
      mockPrisma.membership.findMany.mockResolvedValue([
        {
          role: 'GERENCIADOR',
          user: {
            id: 'u-gerente',
            name: 'Gerente da Silva',
            email: 'gerente@loja.com',
            isActive: true,
            createdAt: new Date(),
          },
        },
        {
          role: 'CAIXA',
          user: {
            id: 'u-caixa',
            name: 'Caixa Santos',
            email: 'caixa@loja.com',
            isActive: true,
            createdAt: new Date(),
          },
        },
      ]);

      const team = await usersService.findTeamMembers('t-1', false);
      expect(team).toHaveLength(2);
      expect(team[0].role).toBe('GERENCIADOR');
      expect(team[1].role).toBe('CAIXA');
    });
  });
});
