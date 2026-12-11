import { z } from 'zod';

export const productUnitEnum = z.enum(['UN', 'KG', 'L', 'PACK'], {
  errorMap: () => ({ message: 'Unidade deve ser UN, KG, L ou PACK.' }),
});

export const productSchema = z.object({
  name: z.string().min(2, 'O nome deve ter no mínimo 2 caracteres.'),
  code: z.string().optional(),
  barcode: z.string().optional(),
  unit: productUnitEnum,
  price: z.coerce.number().positive('O preço deve ser maior que zero.'),
  costPrice: z.coerce.number().min(0, 'O custo não pode ser negativo.').optional(),
  currentStock: z.coerce.number().optional().default(0),
  minStock: z.coerce.number().min(0, 'O estoque mínimo não pode ser negativo.').optional().default(0),
});

export type ProductFormData = z.infer<typeof productSchema>;

export const loginSchema = z.object({
  email: z.string().email('Insira um e-mail válido.'),
  password: z.string().min(6, 'A senha deve ter no mínimo 6 caracteres.'),
});

export type LoginFormData = z.infer<typeof loginSchema>;
