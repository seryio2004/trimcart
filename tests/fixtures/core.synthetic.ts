/** SINTÉTICO — ejemplos matemáticos §7.3/§7.4; no es evidencia de ninguna tienda. */
import type { CartLine, CartSnapshot, Offer, QuoteProvider } from '../../packages/core/src/domain/types';
import { defaultConstraints, groupOrders, offerKey, orderFingerprint, type OptimizerOptions } from '../../packages/core/src/optimizer';
export const SYNTHETIC = 'SINTÉTICO' as const;
export const capturedAt = '2026-11-25T12:00:00Z';
export function line(id = 'a', price = 1000): CartLine {
  return { lineId: id, marketplaceId: 'aliexpress', productId: `original-${id}`, sellerId: 'seller-a',
    title: `Modelo ${id}`, mpn: `MPN-${id}`, brand: 'Marca Sintética', variant: { voltage: '5 V' },
    quantity: 1, selected: true, locked: false, unitPriceCents: price, url: `https://example.invalid/original-${id}` };
}
export function offer(original: CartLine, id: string, price: number, marketplaceId = 'aliexpress'): Offer {
  return { marketplaceId, productId: id, sellerId: marketplaceId === 'aliexpress' ? 'seller-a' : 'seller-b',
    title: original.title, mpn: original.mpn!, brand: original.brand!, variant: { ...original.variant },
    packSize: 1, condition: 'new', availableQuantity: 20, unitPriceCents: price, match: 'exact',
    retrievedAt: capturedAt, evidence: 'explicit', url: `https://example.invalid/${id}` };
}
export function syntheticFixture(variant?: 'shipping' | 'minimum' | 'stock' | 'coupon') {
  const a = line('a', 625), b = line('b', 625);
  const snapshot: CartSnapshot = { fingerprint: 'SINTETICO-context-v1', lines: [a, b], market: 'ES-peninsula', capturedAt };
  const aAlt = offer(a, 'alt-a', 680), bAlt = offer(b, 'alt-b', 680);
  const external = offer(b, 'amazon-b', 800, 'amazon-es');
  if (variant === 'stock') external.availableQuantity = 0;
  const offers = { a: [aAlt], b: [bAlt, external] };
  const options: OptimizerOptions = {
    matching: { a: { packSize: 1, condition: 'new' }, b: { packSize: 1, condition: 'new' } },
    // Totales de pedido ficticios: ya incluyen todos los componentes aplicables.
    rules: [
      ...Array.from({ length: 5 }, (_, i) => ({
        marketplaceId: 'aliexpress', shippingCents: 0, finalCostsKnown: true,
        appliesTo: (selections: readonly import('../../packages/core/src/domain/types').PlanSelection[]) => {
          const originals = selections.filter(s => s.offer.productId.startsWith('original-')).length;
          return i < 3 ? selections.length === 2 && originals === i : selections.length === 1 && originals === i - 3;
        },
        // 2 líneas: 1360+1000, 1305+1695, 1250+2500. Una línea: 680+470 o 625+1375.
        otherCents: [1000, 1695, 2500, variant === 'coupon' ? 1320 : 470, 1375][i]!,
      })),
      { marketplaceId: 'amazon-es', shippingCents: variant === 'shipping' ? 1000 : 0,
        ...(variant === 'minimum' ? { minimumItemsCents: 1500 } : {}), finalCostsKnown: true },
    ],
  };
  return { label: SYNTHETIC, snapshot, offers, options, constraints: { ...defaultConstraints }, aAlt, bAlt, external };
}
/** Cotización determinista local, no red: fuerza los totales simplificados del ejemplo. */
export function syntheticProviders(fixture: ReturnType<typeof syntheticFixture>, variant?: 'shipping' | 'minimum' | 'stock' | 'coupon'): QuoteProvider[] {
  return ['aliexpress', 'amazon-es'].map(marketplaceId => ({ marketplaceId,
    async quote(selections) {
      const group = groupOrders(selections, fixture.options)[0]!;
      const originals = selections.filter(s => s.offer.productId.startsWith('original-')).length;
      let total: number;
      if (marketplaceId === 'aliexpress') {
        if (selections.length === 2) total = originals === 2 ? 3750 : originals === 0 ? 2360 : 3000;
        else total = selections[0]!.offer.productId.startsWith('alt-') ? (variant === 'coupon' ? 2000 : 1150) : 2000;
      } else {
        if (variant === 'minimum') return undefined;
        total = variant === 'shipping' ? 1800 : 800;
      }
      return { marketplaceId, orderGroupId: group.key, fingerprint: orderFingerprint(fixture.snapshot, group, fixture.options),
        market: fixture.snapshot.market, currency: 'EUR', totalCents: total, breakdownComplete: true,
        status: 'checkout-observed', observedAt: capturedAt };
    },
  }));
}
/** Referencia independiente para §7.3: productos 1250/1360 y recargos 2500/1000. */
export const section73 = { label: SYNTHETIC, original: { itemsCents: 1250, chargesCents: 2500, totalCents: 3750 },
  alternative: { itemsCents: 1360, chargesCents: 1000, totalCents: 2360 }, savingsCents: 1390 } as const;
export const fixtureOfferKey = offerKey;
