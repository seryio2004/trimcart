import type { Cents, Quote } from '../domain/types';

export function cents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new RangeError('Importe no entero o fuera del rango seguro');
  return value;
}
export function sumCents(values: readonly Cents[]): Cents {
  return values.reduce((sum, value) => cents(sum + cents(value)), 0);
}
export function multiplyCents(value: Cents, quantity: number): Cents {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new RangeError('Cantidad inválida');
  return cents(cents(value) * quantity);
}
/** Decimal EUR exacto: nunca usa redondeo binario ni interpreta ausencia como cero. */
export function parseEuro(value: string): Cents {
  const match = /^(-?)(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new RangeError('Importe EUR inválido');
  const whole = Number(match[2]);
  const fraction = Number((match[3] ?? '').padEnd(2, '0'));
  return cents((whole * 100 + fraction) * (match[1] === '-' ? -1 : 1));
}
const components = ['items', 'shipping', 'vat', 'duty', 'handling', 'discounts', 'other'] as const;
/** totalCents es la base autoritativa. Solo se incorporan componentes explícitamente excluidos. */
export function quoteTotal(quote: Quote): Cents {
  if (cents(quote.totalCents) < 0) throw new RangeError('Total base negativo');
  const additional = components.flatMap(component => {
    const value = quote[`${component}Cents`];
    if (value === undefined) return [];
    cents(value);
    if (value < 0) throw new RangeError('Componentes negativos: usar discountsCents positivo');
    if (!quote.includedInTotal) throw new Error('Desglose sin metadatos includedInTotal');
    if (quote.includedInTotal.includes(component)) return [];
    return [component === 'discounts' ? -value : value];
  });
  const total = sumCents([quote.totalCents, ...additional]);
  if (total < 0) throw new RangeError('Total negativo');
  return total;
}
export function sumOrderTotals(quotes: readonly Quote[]): Cents | undefined {
  if (!quotes.length) return undefined;
  const ids = new Set<string>();
  for (const quote of quotes) {
    const id = JSON.stringify([quote.marketplaceId, quote.orderGroupId]);
    if (ids.has(id)) throw new Error('Pedido duplicado');
    ids.add(id);
  }
  return sumCents(quotes.map(quoteTotal));
}
export function savings(original: Cents | undefined, proposed: Cents | undefined): Cents | undefined {
  return original === undefined || proposed === undefined ? undefined : cents(cents(original) - cents(proposed));
}
