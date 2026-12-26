import type { Cents, MarketplaceId, PurchasePlan } from '@cp/core';

import { locale, t } from '../i18n';

const euro = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
const whole = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
export const percent = (value: number) => whole.format(value / 100);
/** Ausente se muestra como «—», nunca como 0 €. */
export const money = (cents: Cents | undefined) => (cents === undefined ? '—' : euro.format(cents / 100));
export const shippingLabel = (cents: Cents | undefined) => cents === undefined ? t('pendiente') : cents === 0 ? t('gratis') : money(cents);
export const signedMoney = (cents: Cents) => (cents > 0 ? `−${euro.format(cents / 100)}` : cents < 0 ? `+${euro.format(-cents / 100)}` : euro.format(0));

export const STORE_NAMES: Record<string, string> = { pccomponentes: 'PcComponentes', aliexpress: 'AliExpress', 'amazon-es': 'Amazon.es', 'ebay-es': 'eBay.es',
  reference: t('Precio de partida'), other: t('Otra tienda') };
export const storeName = (id: MarketplaceId) => STORE_NAMES[id] ?? id;

// Compartido por los dos modos del panel y por la lista que se copia.
export const FISCAL_NOTICE = t('Nivel fiscal C · Sin cálculo automático de aranceles');

export const KIND_LABELS: Record<PurchasePlan['kind'], string> = {
  original: t('Carrito actual'),
  'aliexpress-optimized': t('Solo AliExpress'),
  'single-external': t('Una sola tienda'),
  mixed: t('Combinación multitienda'),
  'fewest-changes': t('Menos cambios'),
  'fewest-groups': t('Menos grupos con evidencia'),
};

export const STATUS_LABELS: Record<PurchasePlan['status'], string> = {
  estimated: t('Estimado'),
  'checkout-observed': t('Visto en checkout'),
  incomplete: t('Costes pendientes'),
};

export const MATCH_LABELS = { exact: t('Mismo producto'), compatible: t('Compatible'), uncertain: t('Sin confirmar'), rejected: t('Descartado') } as const;

export const COVERAGE_LABELS = { ok: t('consultada'), 'not-queried': t('no consultada'), blocked: t('bloqueada'), manual: t('manual o demo'), error: t('error') } as const;

export function shortDate(iso: string | undefined) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return undefined;
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
export const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
