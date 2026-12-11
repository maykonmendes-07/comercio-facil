import { describe, it, expect } from 'vitest';
import { productSchema, loginSchema } from '../src/lib/schemas';

describe('Validações Zod do Frontend (Produtos e Autenticação)', () => {
  describe('Esquema de Produtos (productSchema)', () => {
    it('deve validar com sucesso produto fracionado em KG', () => {
      const validProduct = {
        name: 'Banana Prata',
        unit: 'KG',
        price: '7.99',
        costPrice: '4.50',
        currentStock: '152.350',
        minStock: '20.000',
      };

      const result = productSchema.safeParse(validProduct);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.unit).toBe('KG');
        expect(result.data.price).toBe(7.99);
      }
    });

    it('deve aceitar todas as unidades do sistema: UN, KG, L, PACK', () => {
      for (const unit of ['UN', 'KG', 'L', 'PACK']) {
        const result = productSchema.safeParse({
          name: `Item ${unit}`,
          unit,
          price: 15.50,
        });
        expect(result.success).toBe(true);
      }
    });

    it('deve rejeitar unidade desconhecida', () => {
      const result = productSchema.safeParse({
        name: 'Item Inválido',
        unit: 'CX', // Unidade não suportada
        price: 10,
      });
      expect(result.success).toBe(false);
    });

    it('deve rejeitar preço menor ou igual a zero', () => {
      const result = productSchema.safeParse({
        name: 'Preço Zero',
        unit: 'UN',
        price: 0,
      });
      expect(result.success).toBe(false);
    });
  });

  describe('Esquema de Login (loginSchema)', () => {
    it('deve validar credenciais válidas', () => {
      const result = loginSchema.safeParse({
        email: 'dono@hortifruti.com',
        password: 'password123',
      });
      expect(result.success).toBe(true);
    });

    it('deve rejeitar email malformatado', () => {
      const result = loginSchema.safeParse({
        email: 'email-invalido-sem-arroba',
        password: '123456',
      });
      expect(result.success).toBe(false);
    });

    it('deve rejeitar senha com menos de 6 caracteres', () => {
      const result = loginSchema.safeParse({
        email: 'dono@hortifruti.com',
        password: '123',
      });
      expect(result.success).toBe(false);
    });
  });
});
