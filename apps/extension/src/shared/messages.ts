import type { CartLine, CartSnapshot } from '@cp/core';
import type { CaptureCheck, CaptureResult, RawLine } from '../adapters/cart-capture';
import type { CapturedOffer } from '../adapters/offer-capture';

/** Mensajes Side Panel → service worker. Cualquier otra forma se rechaza. */
export type Request = { type: 'capture-cart' } | { type: 'capture-offer' };

export type CaptureResponse =
  | { ok: true; snapshot: CartSnapshot; source: 'fixture' | 'aliexpress'; unavailable?: number; check?: CaptureCheck }
  | { ok: false; reason: 'no-tab' | 'not-a-cart' | 'empty' | 'unavailable' | 'incomplete' | 'too-large' | 'assisted' | 'no-permission' | 'error'; detail?: string; diagnostic?: string; partial?: true };

export type OfferCaptureResponse =
  | { ok: true; offer: CapturedOffer }
  | { ok: false; reason: 'no-tab' | 'no-permission' | 'unsupported' | 'error'; detail?: string };

export function isRequest(value: unknown): value is Request {
  if (typeof value !== 'object' || value === null || Object.keys(value).length !== 1) return false;
  const type = (value as { type?: unknown }).type;
  return type === 'capture-cart' || type === 'capture-offer';
}

/** Copia solo valores acotados: la respuesta viene de una página no confiable. */
export function safeCheck(check: CaptureCheck | undefined): CaptureCheck | undefined {
  if (!check || typeof check.code !== 'string' || !/^L01-v2(?: [a-z]{3,8}=[a-z0-9]{1,8}){17}$/.test(check.code) ||
    !['match', 'differs', 'unknown'].includes(check.subtotal)) return undefined;
  const n = check.storeSelected;
  const ship = check.storeShippingCents;
  return { code: check.code, subtotal: check.subtotal, ...(Number.isInteger(n) && n! >= 0 && n! <= 9999 ? { storeSelected: n! } : {}),
    ...(Number.isSafeInteger(ship) && ship! >= 0 ? { storeShippingCents: ship! } : {}) };
}

export interface CapturedCartLine extends CartLine {
  shippingCents?: number;
  importDutyNotice?: boolean;
}

/** Convierte la captura cruda (dato no confiable de la página) en un CartSnapshot del contrato. */
export function toSnapshot(result: Extract<CaptureResult, { kind: 'ok' }>, now = new Date().toISOString()): CartSnapshot {
  const seen = new Set<string>();
  const lines: CapturedCartLine[] = result.lines.slice(0, 50).map((raw: RawLine, i) => {
    let lineId = raw.lineId;
    if (seen.has(lineId)) lineId = `${lineId}-${i}`;
    seen.add(lineId);
    const line: CapturedCartLine = { lineId, marketplaceId: 'aliexpress', productId: raw.productId, title: raw.title, url: raw.url,
      quantity: raw.quantity, variant: raw.variant, selected: raw.selected ?? true, locked: false };
    if (raw.unitPriceCents !== undefined) line.unitPriceCents = raw.unitPriceCents;
    if (raw.shippingCents !== undefined) line.shippingCents = raw.shippingCents;
    if (raw.importDutyNotice) line.importDutyNotice = true;
    for (const key of ['sellerId', 'brand', 'mpn', 'gtin'] as const) if (raw[key]) line[key] = raw[key];
    return line;
  });
  const fingerprint = JSON.stringify([result.market, lines.map(l => [l.productId, l.sellerId, l.variant, l.quantity,
    l.unitPriceCents, l.shippingCents, l.importDutyNotice, l.selected])]);
  return { fingerprint, lines, market: result.market, capturedAt: now };
}
