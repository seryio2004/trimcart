import type { CartLine, CartSnapshot } from '@cp/core';

export const TOTAL_TTL_MS = 15 * 60_000;
export interface ManualTotal {
  totalCents: number;
  observedAt: string;
  context: string;
}

// Solo identifica la selección original. No reparte cupones o portes entre líneas.
export function totalContext(snapshot: CartSnapshot): string {
  return JSON.stringify([snapshot.market, snapshot.capturedAt, snapshot.lines.filter(l => l.selected !== false).map(
    (l: CartLine & { packSize?: number; condition?: string; importDutyNotice?: boolean }) =>
      [l.lineId, l.marketplaceId, l.productId, l.sellerId, l.skuId, l.variant, l.quantity, l.unitPriceCents,
        l.brand, l.mpn, l.gtin, l.packSize, l.condition, l.importDutyNotice])]);
}
