import type { CartSnapshot, PlanSelection, Quote, QuoteProvider, UserConstraints } from '../domain/types';
import { cents, multiplyCents, quoteTotal, sumCents } from '../pricing';

export interface DiscountRule {
  id: string;
  amountCents: number;
  minimumItemsCents?: number;
  requiredMembership?: string;
}
/** Datos aportados por adaptador/operador; nunca se infieren del dominio de la tienda. */
export interface OrderRule {
  marketplaceId: string;
  sellerId?: string;
  orderGroupId?: string;
  appliesTo?: (selections: readonly PlanSelection[]) => boolean;
  shippingCents?: number;
  minimumItemsCents?: number;
  freeShippingAtCents?: number;
  freeShippingMembership?: string;
  /** Confirma que precio + portes + cargos explícitos cubren todos los costes. */
  finalCostsKnown: boolean;
  /** Importe íntegro de un pedido concreto, sin sumar de nuevo su desglose. */
  finalOrder?: { totalCents: number; observedAt: string };
  vatCents?: number;
  dutyCents?: number;
  handlingCents?: number;
  otherCents?: number;
  discounts?: DiscountRule[]; // no acumulables: se usa el mejor descuento elegible
}
export interface EvaluationOptions {
  rules?: readonly OrderRule[];
  quoteProviders?: readonly QuoteProvider[];
  /** Clave logística adicional documentada; siempre acotada por plataforma y vendedor. */
  orderGroup?: (selection: PlanSelection) => string;
  contextKey?: string;
  asOf?: string;
  maxQuoteAgeMs?: number;
}
export interface OrderGroup { key: string; selections: PlanSelection[] }
export const offerKey = (offer: PlanSelection['offer']): string => JSON.stringify([
  offer.marketplaceId, offer.sellerId ?? null, offer.productId, offer.skuId ?? null,
  Object.entries(offer.variant).sort(([a], [b]) => a.localeCompare(b)),
]);
export const selectionKey = (selections: readonly PlanSelection[]): string => JSON.stringify(
  [...selections].sort((a, b) => a.lineId.localeCompare(b.lineId)).map(s => [s.lineId, offerKey(s.offer), s.quantity]),
);
export function groupOrders(selections: readonly PlanSelection[], options: EvaluationOptions = {}): OrderGroup[] {
  const groups = new Map<string, PlanSelection[]>();
  for (const selection of selections) {
    // Vendedor desconocido: no presumir que anuncios distintos se consolidan.
    const key = JSON.stringify([selection.offer.marketplaceId,
      selection.offer.sellerId ?? `unknown:${offerKey(selection.offer)}`, options.orderGroup?.(selection) ?? 'default']);
    const group = groups.get(key) ?? [];
    group.push(selection);
    groups.set(key, group);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, selections]) => ({ key, selections }));
}
/** Incluye contexto original, promociones, precios y cantidades; no incluye datos personales. */
export function orderFingerprint(snapshot: CartSnapshot, group: OrderGroup, options: EvaluationOptions = {}): string {
  return JSON.stringify([snapshot.fingerprint, snapshot.market, options.contextKey ?? '', group.key,
    selectionKey(group.selections), [...group.selections].sort((a, b) => a.lineId.localeCompare(b.lineId)).map(s => [s.lineId, s.offer.unitPriceCents ?? null, [...(s.offer.conditions ?? [])].sort()])]);
}
function nonnegative(value: number): number {
  if (cents(value) < 0) throw new RangeError('Coste negativo');
  return value;
}
function ruleQuote(snapshot: CartSnapshot, group: OrderGroup, constraints: UserConstraints, options: EvaluationOptions): Quote | undefined {
  const first = group.selections[0]!;
  const rules = (options.rules ?? []).filter(rule => rule.marketplaceId === first.offer.marketplaceId &&
    (rule.sellerId === undefined || rule.sellerId === first.offer.sellerId) &&
    (rule.appliesTo === undefined || rule.appliesTo(group.selections)) &&
    (rule.orderGroupId === undefined || rule.orderGroupId === group.key));
  rules.sort((a, b) => Number(b.orderGroupId !== undefined) - Number(a.orderGroupId !== undefined) || Number(b.sellerId !== undefined) - Number(a.sellerId !== undefined));
  const rule = rules[0];
  if (!rule?.finalCostsKnown || group.selections.some(s => s.offer.unitPriceCents === undefined)) return undefined;
  const items = sumCents(group.selections.map(s => multiplyCents(nonnegative(s.offer.unitPriceCents!), s.quantity)));
  if (rule.minimumItemsCents !== undefined && items < nonnegative(rule.minimumItemsCents)) return undefined;
  if (rule.finalOrder) {
    if (!rule.appliesTo) return undefined;
    return { marketplaceId: first.offer.marketplaceId, orderGroupId: group.key, market: snapshot.market, currency: 'EUR',
      fingerprint: orderFingerprint(snapshot, group, options), totalCents: nonnegative(rule.finalOrder.totalCents),
      observedAt: rule.finalOrder.observedAt, breakdownComplete: false, status: 'estimated' };
  }
  if (rule.shippingCents === undefined) return undefined;
  const eligibleFree = rule.freeShippingMembership === undefined || constraints.ownedMemberships.includes(rule.freeShippingMembership);
  const shipping = eligibleFree && rule.freeShippingAtCents !== undefined && items >= nonnegative(rule.freeShippingAtCents) ? 0 : nonnegative(rule.shippingCents);
  const discounts = (rule.discounts ?? []).filter(d =>
    (d.minimumItemsCents === undefined || items >= nonnegative(d.minimumItemsCents)) &&
    (d.requiredMembership === undefined || constraints.ownedMemberships.includes(d.requiredMembership)));
  const discount = Math.min(items, Math.max(0, ...discounts.map(d => nonnegative(d.amountCents))));
  const total = sumCents([items, shipping, nonnegative(rule.vatCents ?? 0), nonnegative(rule.dutyCents ?? 0),
    nonnegative(rule.handlingCents ?? 0), nonnegative(rule.otherCents ?? 0), -discount]);
  return { marketplaceId: first.offer.marketplaceId, orderGroupId: group.key, market: snapshot.market, currency: 'EUR',
    fingerprint: orderFingerprint(snapshot, group, options), totalCents: total, itemsCents: items, shippingCents: shipping,
    discountsCents: discount,
    ...(rule.vatCents === undefined ? {} : { vatCents: rule.vatCents }),
    ...(rule.dutyCents === undefined ? {} : { dutyCents: rule.dutyCents }),
    ...(rule.handlingCents === undefined ? {} : { handlingCents: rule.handlingCents }),
    ...(rule.otherCents === undefined ? {} : { otherCents: rule.otherCents }),
    includedInTotal: ['items', 'shipping', 'vat', 'duty', 'handling', 'discounts', 'other'],
    // El total está cubierto, pero el IVA ya incorporado al precio de producto puede no estar desglosado.
    breakdownComplete: false,
    status: 'estimated', observedAt: options.asOf ?? snapshot.capturedAt };
}
export function validQuote(quote: Quote, snapshot: CartSnapshot, group: OrderGroup, options: EvaluationOptions): boolean {
  const now = Date.parse(options.asOf ?? snapshot.capturedAt), at = Date.parse(quote.observedAt);
  return quote.marketplaceId === group.selections[0]!.offer.marketplaceId && quote.orderGroupId === group.key &&
    quote.market === snapshot.market && quote.currency === 'EUR' && quote.fingerprint === orderFingerprint(snapshot, group, options) &&
    Number.isFinite(now) && Number.isFinite(at) && at <= now && now - at <= (options.maxQuoteAgeMs ?? 900_000);
}
export async function evaluateOrders(snapshot: CartSnapshot, selections: readonly PlanSelection[], constraints: UserConstraints,
  options: EvaluationOptions = {}): Promise<{ quotes: Quote[]; missingCosts: string[] }> {
  const quotes: Quote[] = [], missingCosts: string[] = [];
  const stock = new Map<string, { quantity: number; available: number | undefined }>();
  for (const s of selections) {
    multiplyCents(0, s.quantity);
    const key = offerKey(s.offer), previous = stock.get(key);
    const available = s.offer.availableQuantity;
    if (available !== undefined && (!Number.isSafeInteger(available) || available < 0)) throw new RangeError('Stock inválido');
    stock.set(key, { quantity: (previous?.quantity ?? 0) + s.quantity,
      available: previous?.available === undefined ? available : available === undefined ? previous.available : Math.min(previous.available, available) });
  }
  for (const [key, value] of stock) if (value.available !== undefined && value.quantity > value.available) missingCosts.push(`Stock insuficiente: ${key}`);
  for (const group of groupOrders(selections, options)) {
    const provider = options.quoteProviders?.find(p => p.marketplaceId === group.selections[0]!.offer.marketplaceId);
    try {
      const quote = provider ? await provider.quote(group.selections, snapshot.market) : ruleQuote(snapshot, group, constraints, options);
      if (!quote || !validQuote(quote, snapshot, group, options)) missingCosts.push(`Coste o contexto no confirmado: ${group.key}`);
      else { quoteTotal(quote); quotes.push(quote); }
    } catch {
      missingCosts.push(`Error de cotización: ${group.key}`);
    }
  }
  return { quotes, missingCosts };
}
