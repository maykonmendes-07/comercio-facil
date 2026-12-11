import { describe, it, expect } from 'vitest';
import Decimal from 'decimal.js';
import {
  calcItemTotal,
  calcChange,
  calcCashDiscrepancy,
  formatBRL,
  formatWeight,
} from '../src/lib/calculations';

describe('Sanidade do Frontend - Cálculos do Terminal PDV', () => {
  it('deve calcular o valor do item com peso fracionado e 3 casas decimais (Exemplo da Fruteira)', () => {
    // 2,350 kg × R$ 7,99/kg = R$ 18,78
    const total = calcItemTotal('2.350', '7.99');
    expect(total.toString()).toBe('18.78');
  });

  it('deve calcular troco sem erro de arredondamento de float', () => {
    // Total R$ 42,78, Entregue R$ 50,00 -> Troco R$ 7,22
    const total = new Decimal('42.78');
    const change = calcChange(total, '50.00');
    expect(change.toString()).toBe('7.22');
  });

  it('deve auditar conferência cega no fechamento do caixa', () => {
    // Contado R$ 390,00 - Esperado R$ 400,00 = Quebra de -R$ 10,00
    const discrepancy = calcCashDiscrepancy('390.00', '400.00');
    expect(discrepancy.toFixed(2)).toBe('-10.00');
  });

  it('deve formatar valores monetários em formato brasileiro BRL', () => {
    const formatted = formatBRL('18.78');
    expect(formatted).toContain('18,78');
  });

  it('deve formatar pesos com 3 decimais', () => {
    const weightStr = formatWeight('2.35');
    expect(weightStr).toBe('2.350 kg');
  });
});
