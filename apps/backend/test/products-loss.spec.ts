import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProductsService } from '../src/modules/products/products.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { StockMovementType, ProductUnit, Prisma } from '@prisma/client';
import Decimal from 'decimal.js';

describe('ProductsService — Gestão de Perdas, Avarias e Perecíveis', () => {
  let service: ProductsService;
  let mockPrisma: any;

  const TENANT_A = 'tenant-hortifruti-uuid-1';
  const TENANT_B = 'tenant-outro-mercado-uuid-2';
  const PRODUCT_ID = 'product-tomate-uuid-1';

  beforeEach(() => {
    mockPrisma = {
      product: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      stockMovement: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => {
        return cb(mockPrisma);
      }),
    };

    service = new ProductsService(mockPrisma);
  });

  describe('adjustLoss', () => {
    it('deve registrar perda com baixa de estoque, movimentação LOSS e cálculo financeiro por custo', async () => {
      const mockProduct = {
        id: PRODUCT_ID,
        tenantId: TENANT_A,
        name: 'Tomate Italiano',
        unit: ProductUnit.KG,
        price: new Prisma.Decimal('8.50'),
        costPrice: new Prisma.Decimal('4.50'),
        currentStock: new Prisma.Decimal('20.000'),
        isActive: true,
      };

      mockPrisma.product.findFirst.mockResolvedValue(mockProduct);
      mockPrisma.product.update.mockResolvedValue({
        ...mockProduct,
        currentStock: new Prisma.Decimal('17.500'),
      });
      mockPrisma.stockMovement.create.mockResolvedValue({
        id: 'movement-loss-1',
        productId: PRODUCT_ID,
        type: StockMovementType.LOSS,
        quantity: new Prisma.Decimal('-2.500'),
        reason: 'Perda/Avaria: Apodrecimento por umidade',
        createdAt: new Date('2026-10-08T10:00:00Z'),
      });

      const result = await service.adjustLoss(TENANT_A, PRODUCT_ID, {
        quantity: 2.5,
        reason: 'Apodrecimento por umidade',
      });

      // Valida estoque anterior e atualizado
      expect(result.product.previousStock).toBe('20.000');
      expect(result.product.currentStock).toBe('17.500');

      // Valida impacto financeiro (2.5 kg * R$ 4.50 custo = R$ 11.25)
      expect(result.loss.quantity).toBe('2.500');
      expect(result.loss.unitCost).toBe('4.50');
      expect(result.loss.financialLoss).toBe('11.25');

      // Valida persistência no banco
      expect(mockPrisma.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: PRODUCT_ID },
        }),
      );
      const updateCall = mockPrisma.product.update.mock.calls[0][0];
      expect(new Decimal(updateCall.data.currentStock.toString()).toFixed(3)).toBe('17.500');

      expect(mockPrisma.stockMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: TENANT_A,
            productId: PRODUCT_ID,
            type: StockMovementType.LOSS,
            reason: 'Perda/Avaria: Apodrecimento por umidade',
          }),
        }),
      );
      const movementCall = mockPrisma.stockMovement.create.mock.calls[0][0];
      expect(new Decimal(movementCall.data.quantity.toString()).toFixed(3)).toBe('-2.500');
    });

    it('deve usar o preço de venda como custo base se costPrice for nulo', async () => {
      const mockProduct = {
        id: PRODUCT_ID,
        tenantId: TENANT_A,
        name: 'Banana Prata',
        unit: ProductUnit.KG,
        price: new Prisma.Decimal('7.99'),
        costPrice: null,
        currentStock: new Prisma.Decimal('10.000'),
        isActive: true,
      };

      mockPrisma.product.findFirst.mockResolvedValue(mockProduct);
      mockPrisma.product.update.mockResolvedValue({
        ...mockProduct,
        currentStock: new Prisma.Decimal('9.000'),
      });
      mockPrisma.stockMovement.create.mockResolvedValue({
        id: 'movement-loss-2',
        createdAt: new Date(),
      });

      const result = await service.adjustLoss(TENANT_A, PRODUCT_ID, {
        quantity: 1.0,
        reason: 'Fruta machucada',
      });

      // 1 kg * R$ 7.99 = R$ 7.99
      expect(result.loss.unitCost).toBe('7.99');
      expect(result.loss.financialLoss).toBe('7.99');
    });

    it('deve rejeitar perda superior ao estoque atual disponível', async () => {
      mockPrisma.product.findFirst.mockResolvedValue({
        id: PRODUCT_ID,
        tenantId: TENANT_A,
        currentStock: new Prisma.Decimal('5.000'),
        isActive: true,
      });

      await expect(
        service.adjustLoss(TENANT_A, PRODUCT_ID, {
          quantity: 5.001,
          reason: 'Perda excessiva',
        }),
      ).rejects.toThrow('não pode ser superior ao estoque atual');
    });

    it('deve rejeitar quantidade menor ou igual a zero', async () => {
      await expect(
        service.adjustLoss(TENANT_A, PRODUCT_ID, {
          quantity: 0,
          reason: 'Quantidade zerada',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve rejeitar ajuste em produto pertencente a outro tenant', async () => {
      mockPrisma.product.findFirst.mockResolvedValue(null);

      await expect(
        service.adjustLoss(TENANT_B, PRODUCT_ID, {
          quantity: 1.0,
          reason: 'Tentativa indevida',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getLossesReport', () => {
    it('deve consolidar o relatório analítico de perdas com soma do impacto financeiro', async () => {
      mockPrisma.stockMovement.findMany.mockResolvedValue([
        {
          id: 'mov-1',
          productId: 'prod-1',
          quantity: new Prisma.Decimal('-3.000'),
          reason: 'Perda/Avaria: Vencido',
          createdAt: new Date('2026-10-08T09:00:00Z'),
          product: {
            id: 'prod-1',
            name: 'Leite Integral 1L',
            unit: ProductUnit.UN,
            costPrice: new Prisma.Decimal('3.50'),
            price: new Prisma.Decimal('5.49'),
          },
        },
        {
          id: 'mov-2',
          productId: 'prod-2',
          quantity: new Prisma.Decimal('-2.000'),
          reason: 'Perda/Avaria: Apodrecimento',
          createdAt: new Date('2026-10-08T09:30:00Z'),
          product: {
            id: 'prod-2',
            name: 'Tomate Italiano',
            unit: ProductUnit.KG,
            costPrice: new Prisma.Decimal('4.00'),
            price: new Prisma.Decimal('8.50'),
          },
        },
      ]);

      const report = await service.getLossesReport(TENANT_A);

      // Total de itens perdidos: 3 un + 2 kg = 5.000
      expect(report.summary.totalMovements).toBe(2);
      expect(report.summary.totalItemsLost).toBe('5.000');

      // Impacto financeiro total: (3 * 3.50 = 10.50) + (2 * 4.00 = 8.00) = R$ 18.50
      expect(report.summary.totalFinancialLoss).toBe('18.50');

      expect(report.items).toHaveLength(2);
      expect(report.items[0].productName).toBe('Leite Integral 1L');
      expect(report.items[0].financialLoss).toBe('10.50');
      expect(report.items[1].productName).toBe('Tomate Italiano');
      expect(report.items[1].financialLoss).toBe('8.00');
    });
  });
});
