import Decimal from 'decimal.js';

/**
 * Calcula o total do item no carrinho com precisão monetária (arredondamento bancário/padrão comercial)
 * Exemplo da especificação: 2,350 kg × R$ 7,99 = R$ 18,78
 */
export function calcItemTotal(
  quantity: number | string | Decimal,
  unitPrice: number | string | Decimal,
): Decimal {
  const qty = quantity instanceof Decimal ? quantity : new Decimal(quantity || 0);
  const price = unitPrice instanceof Decimal ? unitPrice : new Decimal(unitPrice || 0);
  return qty.times(price).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Calcula o troco do cliente
 * Regra: Montante entregue - Total da compra
 */
export function calcChange(total: number | string | Decimal, amountGiven: number | string | Decimal): Decimal {
  const tot = total instanceof Decimal ? total : new Decimal(total || 0);
  const given = amountGiven instanceof Decimal ? amountGiven : new Decimal(amountGiven || 0);
  return given.minus(tot).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Calcula quebra de caixa na conferência cega de fechamento
 * Regra: Dinheiro Contado - Dinheiro Esperado
 */
export function calcCashDiscrepancy(
  counted: number | string | Decimal,
  expected: number | string | Decimal,
): Decimal {
  const c = counted instanceof Decimal ? counted : new Decimal(counted || 0);
  const e = expected instanceof Decimal ? expected : new Decimal(expected || 0);
  return c.minus(e).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Formata valor em Real Brasileiro (R$)
 */
export function formatBRL(value: number | string | Decimal): string {
  const d = value instanceof Decimal ? value : new Decimal(value || 0);
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(d.toNumber());
}

/**
 * Formata peso em quilogramas com 3 casas decimais
 */
export function formatWeight(kg: number | string | Decimal): string {
  const d = kg instanceof Decimal ? kg : new Decimal(kg || 0);
  return `${d.toFixed(3)} kg`;
}
