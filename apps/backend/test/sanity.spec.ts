import { describe, it, expect } from 'vitest';
import Decimal from 'decimal.js';

describe('Sanidade do Backend - Regras Centrais de Engenharia', () => {
  it('deve calcular pesagem fracionada com precisão decimal sem erro de ponto flutuante', () => {
    // Exemplo do documento: 2,350 kg × R$ 7,99/kg = R$ 18,78
    const weightKg = new Decimal('2.350');
    const pricePerKg = new Decimal('7.99');
    const itemTotal = weightKg.times(pricePerKg).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    expect(itemTotal.toString()).toBe('18.78');
  });

  it('deve somar carrinho composto e calcular troco exato', () => {
    // Exemplo do terminal da especificação:
    // Banana Prata (2,350 kg × 7,99) = 18,78
    // Maçã Gala (1,000 kg × 12,00) = 12,00
    // Laranja Pera (3 un × 4,00) = 12,00
    // TOTAL: R$ 42,78 | ENTREGUE: R$ 50,00 | TROCO: R$ 7,22
    const item1 = new Decimal('2.350').times(new Decimal('7.99')).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const item2 = new Decimal('1.000').times(new Decimal('12.00')).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const item3 = new Decimal('3').times(new Decimal('4.00')).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const total = item1.plus(item2).plus(item3);
    expect(total.toString()).toBe('42.78');

    const givenCash = new Decimal('50.00');
    const change = givenCash.minus(total);
    expect(change.toString()).toBe('7.22');
  });

  it('deve auditar quebra de caixa na conferência cega (Diferença = Contado - Esperado)', () => {
    const expectedCash = new Decimal('420.50');
    const countedCash = new Decimal('415.00');
    const difference = countedCash.minus(expectedCash);

    expect(difference.toFixed(2)).toBe('-5.50');
  });

  it('deve calcular quitação parcial de fiado mantendo saldo devedor íntegro', () => {
    // Exemplo da especificação: deve R$ 50, paga R$ 20, novo saldo R$ 30
    const originalDebt = new Decimal('50.00');
    const payment = new Decimal('20.00');
    const newDebt = originalDebt.minus(payment);

    expect(newDebt.toFixed(2)).toBe('30.00');
  });
});
