import 'reflect-metadata';
import { describe, it, expect, beforeEach } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateProductDto, ProductUnitDto } from '../src/modules/products/dto/create-product.dto';
import { ProductsService } from '../src/modules/products/products.service';

describe('Catálogo de Produtos e Unidades Fracionadas (Prompt 04 - Fase 3)', () => {
  describe('Validações do DTO de Produtos', () => {
    it('deve aceitar produto válido fracionado em KG com 3 decimais de estoque', async () => {
      const input = {
        name: 'Banana Prata',
        unit: 'KG',
        price: 7.99,
        costPrice: 4.50,
        currentStock: 152.350,
        minStock: 20.000,
      };

      const dto = plainToInstance(CreateProductDto, input);
      const errors = await validate(dto);

      expect(errors.length).toBe(0);
    });

    it('deve aceitar unidades válidas: UN, KG, L e PACK', async () => {
      for (const unit of [ProductUnitDto.UN, ProductUnitDto.KG, ProductUnitDto.L, ProductUnitDto.PACK]) {
        const dto = plainToInstance(CreateProductDto, {
          name: `Item Teste ${unit}`,
          unit,
          price: 10.00,
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
      }
    });

    it('deve rejeitar unidade de medida inválida', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Item Inválido',
        unit: 'METRO', // Inválido
        price: 15.00,
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('unit');
    });

    it('deve rejeitar preço negativo ou igual a zero', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Item Grátis ou Negativo',
        unit: 'UN',
        price: -5.00,
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('price');
    });
  });

  describe('Isolamento Multi-Tenant em Consultas de Produtos', () => {
    let mockPrisma: any;
    let service: ProductsService;

    beforeEach(() => {
      mockPrisma = {
        product: {
          findMany: async (args: any) => {
            // Verifica que tenantId é obrigatoriamente filtrado
            expect(args.where.tenantId).toBeDefined();
            return [{ id: 'prod-1', name: 'Maçã', tenantId: args.where.tenantId }];
          },
          findFirst: async (args: any) => {
            expect(args.where.tenantId).toBeDefined();
            if (args.where.tenantId === 'tenant-loja-1' && args.where.id === 'prod-1') {
              return { id: 'prod-1', name: 'Maçã', tenantId: 'tenant-loja-1' };
            }
            return null;
          },
        },
      };

      service = new ProductsService(mockPrisma);
    });

    it('deve filtrar produtos estritamente pelo tenantId da sessão', async () => {
      const results = await service.findAll('tenant-loja-1');
      expect(results.length).toBe(1);
      expect(results[0].tenantId).toBe('tenant-loja-1');
    });

    it('deve impedir que uma loja acerte produto de outro tenant por ID', async () => {
      await expect(service.findOne('tenant-loja-concorrente', 'prod-1')).rejects.toThrow(
        "Produto com ID 'prod-1' não encontrado.",
      );
    });
  });
});
