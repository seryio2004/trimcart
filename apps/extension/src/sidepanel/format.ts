import type { Cents, MarketplaceId, PurchasePlan } from '@cp/core';

const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
/** Ausente se muestra como «—», nunca como 0 €. */
export const money = (cents: Cents | undefined) => (cents === undefined ? '—' : euro.format(cents / 100));
export const shippingLabel = (cents: Cents | undefined) => cents === undefined ? 'pendiente' : cents === 0 ? 'gratis' : money(cents);
export const signedMoney = (cents: Cents) => (cents > 0 ? `−${euro.format(cents / 100)}` : cents < 0 ? `+${euro.format(-cents / 100)}` : euro.format(0));

export const STORE_NAMES: Record<string, string> = { pccomponentes: 'PcComponentes', aliexpress: 'AliExpress', 'amazon-es': 'Amazon.es', 'ebay-es': 'eBay.es',
  reference: 'Precio de partida', other: 'Otra tienda' };
export const storeName = (id: MarketplaceId) => STORE_NAMES[id] ?? id;

// Compartido por los dos modos del panel y por la lista que se copia.
export const FISCAL_NOTICE = 'Nivel fiscal C · Sin cálculo automático de aranceles';

export const KIND_LABELS: Record<PurchasePlan['kind'], string> = {
  original: 'Carrito actual',
  'aliexpress-optimized': 'Solo AliExpress',
  'single-external': 'Una sola tienda',
  mixed: 'Combinación multitienda',
  'fewest-changes': 'Menos cambios',
  'fewest-groups': 'Menos grupos con evidencia',
};

export const STATUS_LABELS: Record<PurchasePlan['status'], string> = {
  estimated: 'Estimado',
  'checkout-observed': 'Visto en checkout',
  incomplete: 'Costes pendientes',
};

export const MATCH_LABELS = { exact: 'Mismo producto', compatible: 'Compatible', uncertain: 'Sin confirmar', rejected: 'Descartado' } as const;

export const COVERAGE_LABELS = { ok: 'consultada', 'not-queried': 'no consultada', blocked: 'bloqueada', manual: 'manual o demo', error: 'error' } as const;

export function shortDate(iso: string | undefined) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return undefined;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
export const time = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
