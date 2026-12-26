import { z } from 'zod';
import { matchOffer, normalizeAttribute, normalizeText, normalizeVariantKey, type CartLine, type Offer } from '@cp/core';
import type { CartEvidence } from '../../api/src/cart-evidence';
import { productLink } from '../../api/src/winners';

export const EVIDENCE_TTL_MS = 5 * 60_000;
export type PublishedEvidence = CartEvidence & { revisionId: string; sharedAt: string; expiresAt: string };
const text = z.string().trim().min(1).max(200);
const cents = z.int().min(0).max(1_000_000_000);
const attributes = z.record(text, text).refine(v => Object.keys(v).length <= 30, 'Demasiados atributos');
const observation = {
  productId: text, url: z.url({ protocol: /^https$/ }).max(2000),
  observedAt: z.iso.datetime({ offset: true }), quantity: z.int().min(1).max(999),
  variant: attributes, packSize: z.int().min(1).max(999), condition: z.enum(['new', 'used', 'refurbished']),
  gtin: text.optional(), brand: text.optional(), mpn: text.optional(), unitPriceCents: cents,
};
export const reviewInput = z.strictObject({
  revisionId: z.uuid(), lineId: text, candidateId: text, market: z.literal('ES-peninsula'),
  original: z.strictObject(observation),
  candidate: z.strictObject({ ...observation, availableQuantity: z.int().min(0).max(1_000_000_000).optional().describe('Cantidad de packs comerciales de la variante seleccionada según la ficha.'),
    shippingCents: cents.optional().describe('Porte observado para la cantidad. No es un total final; omite si es desconocido.') }),
});
type Input = z.infer<typeof reviewInput>;
type Observation = Input['original'];
const invalid = (message: string): never => { throw new Error(message); };

export function exactListing(a: string | undefined, b: string): boolean {
  if (!a) return false;
  const url = productLink(b);
  if (!url) return false;
  if (a === url) return true;
  const x = new URL(a), y = new URL(url);
  const ali = (u: URL) => /(^|\.)aliexpress\.com$/.test(u.hostname) && /^\/item\/\d+\.html$/.test(u.pathname);
  // AliExpress redirige una ficha pública entre www y el idioma local.
  return ali(x) && ali(y) && x.pathname === y.pathname;
}
export function variantValues(v: Record<string, string>) {
  const found = new Map<string, string>();
  for (const [k, raw] of Object.entries(v)) {
    const key = normalizeVariantKey(k), value = normalizeAttribute(raw);
    if (!key || !value || (found.has(key) && found.get(key) !== value)) invalid('Atributos de variante ambiguos');
    found.set(key, value);
  }
  return found;
}
function ensureSameKnown(known: { variant: Record<string, string>; brand?: string | undefined; mpn?: string | undefined; gtin?: string | undefined;
  packSize?: number | undefined; condition?: Offer['condition'] }, observed: Observation) {
  const expected = variantValues(known.variant), actual = variantValues(observed.variant);
  if ([...expected].some(([k, v]) => actual.get(k) !== v)) invalid('La evidencia contradice u omite la variante conocida');
  for (const key of ['brand', 'mpn', 'gtin'] as const) {
    if (known[key] && (!observed[key] || normalizeText(known[key]!) !== normalizeText(observed[key]!)))
      invalid('La evidencia contradice u omite una referencia conocida');
  }
  if ((known.packSize !== undefined && known.packSize !== observed.packSize) ||
    (known.condition && known.condition !== 'unknown' && known.condition !== observed.condition)) invalid('La evidencia contradice pack o estado conocidos');
}
function fresh(observedAt: string, earliest: number, now: number) {
  const observed = Date.parse(observedAt);
  return Number.isFinite(observed) && observed >= earliest && observed <= now && now - observed < EVIDENCE_TTL_MS;
}

/** Contraste determinista de evidencia APORTADA, no lectura ni autenticación de la ficha. */
export function reviewCartCandidate(latest: PublishedEvidence | undefined, args: Input, now = Date.now()) {
  if (!latest || latest.revisionId !== args.revisionId || Date.parse(latest.expiresAt) <= now)
    return invalid('La revisión no existe o ha caducado. Vuelve a optimizar la cesta.');
  if (latest.market !== args.market) return invalid('Mercado de la observación distinto al de la cesta');
  const line = latest.lines.find(l => l.original.lineId === args.lineId);
  const candidate = line?.candidates.find(c => c.candidateId === args.candidateId);
  if (!line || !candidate || line.original.locked) return invalid('Línea o candidato no disponible en esta revisión');
  const original = line.original;
  if (args.original.productId !== original.productId || args.candidate.productId !== candidate.productId ||
    !exactListing(original.url, args.original.url) || !exactListing(candidate.url, args.candidate.url) ||
    args.original.quantity !== original.quantity || args.candidate.quantity !== original.quantity)
    return invalid('Los identificadores, enlaces o cantidades no corresponden a esta revisión');
  if (!fresh(args.original.observedAt, Date.parse(latest.capturedAt), now) ||
    !fresh(args.candidate.observedAt, Date.parse(candidate.retrievedAt), now))
    return invalid('Observación de ficha caducada o anterior a la captura/candidato');
  ensureSameKnown(original, args.original);
  ensureSameKnown(candidate, args.candidate);
  const originalLine: CartLine = { lineId: original.lineId, title: original.title, productId: original.productId,
    marketplaceId: original.marketplaceId, variant: args.original.variant, selected: true, locked: false, quantity: original.quantity,
    url: original.url!, unitPriceCents: args.original.unitPriceCents,
    ...(args.original.brand ? { brand: args.original.brand } : {}), ...(args.original.mpn ? { mpn: args.original.mpn } : {}),
    ...(args.original.gtin ? { gtin: args.original.gtin } : {}), ...(original.skuId ? { skuId: original.skuId } : {}),
    ...(original.sellerId ? { sellerId: original.sellerId } : {}) };
  const observedOffer: Offer = { marketplaceId: candidate.marketplaceId, productId: candidate.productId, title: candidate.title,
    url: candidate.url!, variant: args.candidate.variant,
    ...(args.candidate.brand ? { brand: args.candidate.brand } : {}), ...(args.candidate.mpn ? { mpn: args.candidate.mpn } : {}),
    ...(args.candidate.gtin ? { gtin: args.candidate.gtin } : {}),
    packSize: args.candidate.packSize, condition: args.candidate.condition, unitPriceCents: args.candidate.unitPriceCents,
    ...(args.candidate.availableQuantity === undefined ? {} : { availableQuantity: args.candidate.availableQuantity }),
    retrievedAt: args.candidate.observedAt, evidence: 'observed', match: 'uncertain' };
  const match = matchOffer(originalLine, observedOffer, { packSize: args.original.packSize, condition: args.original.condition });
  const stock = args.candidate.availableQuantity;
  const status = match.level === 'rejected' || (stock !== undefined && stock < original.quantity) ? 'rejected' as const
    : match.level === 'exact' && stock !== undefined ? 'ready-for-quote' as const : 'pending' as const;
  const reasons = [...match.reasons, ...(stock === undefined ? ['Stock no aportado'] : stock < original.quantity ? ['Stock insuficiente'] : [])];
  return {
    revisionId: latest.revisionId, lineId: original.lineId, candidateId: candidate.candidateId,
    productId: candidate.productId, discoverySource: candidate.source,
    observationSource: 'AGENTE/USUARIO · APORTADA' as const, fiscalLevel: 'C' as const,
    status, match: match.level, reasons, quantity: original.quantity,
    originalUnitPriceCents: args.original.unitPriceCents, candidateUnitPriceCents: args.candidate.unitPriceCents,
    ...(stock === undefined ? {} : { reportedStock: stock }),
    ...(args.candidate.shippingCents === undefined ? {} : { observedShippingCents: args.candidate.shippingCents }),
    totalCents: null, savingsCents: null,
    next: status === 'ready-for-quote'
      ? 'Los datos aportados son coherentes. Todavía no acreditan un total ni un ahorro. Contrasta A/B/A sin pedir ni pagar con confirmación del operador.'
      : 'No sustituir. Completa o descarta la evidencia antes de cotizar.',
  };
}
