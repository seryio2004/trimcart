import { z } from 'zod';
import { EVIDENCE_TTL_MS, exactListing, reviewCartCandidate, reviewInput, variantValues, type PublishedEvidence } from './evidence';

const text = z.string().trim().min(1).max(200);
const cents = z.int().min(0).max(1_000_000_000);
export const checkoutLine = z.strictObject({
  lineId: text, productId: text, url: z.url({ protocol: /^https$/ }).max(2000),
  quantity: z.int().min(1).max(999), packSize: z.int().min(1).max(999), condition: z.enum(['new','used','refurbished']),
  variant: z.record(text,text).refine(v => Object.keys(v).length <= 30, 'Demasiados atributos'),
  sellerId: text.optional().describe('Identificador comercial observado, si se conoce.'),
});
export const checkoutQuote = z.strictObject({
  observedAt: z.iso.datetime({ offset: true }), market: z.literal('ES-peninsula'), currency: z.literal('EUR'),
  finalTotalConfirmed: z.literal(true).describe('El operador confirma que el total incluye portes, descuentos, IVA y recargos aplicables.'),
  lines: z.array(checkoutLine).min(1).max(50),
  totalCents: cents, subtotalCents: cents.optional(), shippingCents: cents.optional(),
  importCents: cents.optional().describe('Gastos de importación estimados desglosados, ya incluidos en el total.'),
  discountCents: cents.optional(),
}).refine(q => q.importCents === undefined || q.importCents <= q.totalCents, 'El recargo incluido no puede superar el total');
export const checkoutEvidenceInput = z.strictObject({
  review: reviewInput,
  scope: z.enum(['selected-cart','single-line']).describe('Cesta completa seleccionada, o solamente la línea sustituida.'),
  synthetic: z.boolean().default(false).describe('Marcar true para ejemplos y pruebas, nunca para una cotización real.'),
  operatorConfirmsSameContext: z.literal(true).describe('El operador confirma destino, moneda, contexto temporal y elegibilidad comparable de descuentos; mantiene productos/cantidades salvo el candidato equivalente, sin pedir ni pagar.'),
  original: checkoutQuote, alternative: checkoutQuote, originalAgain: checkoutQuote,
});
type Input = z.infer<typeof checkoutEvidenceInput>;
export type Quote = z.infer<typeof checkoutQuote>;
export type QuoteLine = z.infer<typeof checkoutLine>;
const fail = (message: string): never => { throw new Error(message); };
export const attrsEqual = (a: Record<string,string>, b: Record<string,string>) => {
  const x = variantValues(a), y = variantValues(b);
  return x.size === y.size && [...x].every(([k,v]) => y.get(k) === v);
};
export const sameLine = (a: QuoteLine, b: QuoteLine) => a.productId === b.productId && exactListing(a.url,b.url) &&
  a.quantity === b.quantity && a.packSize === b.packSize && a.condition === b.condition && a.sellerId === b.sellerId && attrsEqual(a.variant,b.variant);
export function assertCaptured(actual: QuoteLine, known: { productId: string; url?: string | undefined; quantity: number;
  variant: Record<string,string>; packSize?: number | undefined; condition?: string | undefined; sellerId?: string | undefined }) {
  const variant = variantValues(actual.variant);
  if (actual.productId !== known.productId || !exactListing(known.url, actual.url) || actual.quantity !== known.quantity ||
    [...variantValues(known.variant)].some(([k,v]) => variant.get(k) !== v) ||
    (known.packSize !== undefined && actual.packSize !== known.packSize) ||
    (known.condition && known.condition !== 'unknown' && actual.condition !== known.condition) ||
    (known.sellerId && actual.sellerId !== known.sellerId)) fail('Partida de checkout no corresponde a la selección/evidencia');
}
export function index(quote: Quote, expected: Set<string>) {
  const lines = new Map(quote.lines.map(line => [line.lineId, line]));
  if (quote.lines.length !== lines.size || lines.size !== expected.size || [...lines.keys()].some(id => !expected.has(id)))
    return fail('La cotización no contiene exactamente las partidas requeridas');
  return lines;
}
export function time(quote: Quote, now: number, earliest: number) {
  const instant = Date.parse(quote.observedAt);
  if (!Number.isFinite(instant) || instant < earliest || instant > now || now - instant >= EVIDENCE_TTL_MS)
    return fail('Cotización caducada o anterior a la captura');
  return instant;
}

/** A/B/A vinculada a UNA sustitución exacta revisada. No autentica el checkout. */
export function compareCheckoutEvidence(latest: PublishedEvidence | undefined, args: Input, now = Date.now()) {
  const review = reviewCartCandidate(latest,args.review,now); // No confiar en estados de revisión aportados por el cliente.
  if (review.status !== 'ready-for-quote' || review.match !== 'exact') return fail('Candidato no apto: falta equivalencia exacta o disponibilidad');
  if (!latest) return fail('Sin revisión reciente');
  const selected = latest.lines.find(line => line.original.lineId === args.review.lineId)!;
  const candidate = selected.candidates.find(c => c.candidateId === args.review.candidateId)!;
  const relevant = args.scope === 'single-line' ? [selected] : latest.lines;
  if (candidate.marketplaceId !== 'aliexpress' || relevant.some(l => l.original.marketplaceId !== 'aliexpress'))
    return fail('Esta revisión de checkout solo admite partidas y candidato de AliExpress España');
  if (selected.original.productId === candidate.productId || (candidate.url && exactListing(selected.original.url,candidate.url)))
    return fail('La sustitución debe corresponder a otro anuncio, no a la misma ficha');
  const ids = new Set(relevant.map(l => l.original.lineId));
  const a = index(args.original,ids), b = index(args.alternative,ids), repeat = index(args.originalAgain,ids);
  const earliest = Date.parse(latest.capturedAt);
  const ta = time(args.original,now,Math.max(earliest,Date.parse(args.review.original.observedAt)));
  const tb = time(args.alternative,now,Math.max(earliest,Date.parse(args.review.candidate.observedAt)));
  const tr = time(args.originalAgain,now,earliest);
  if (!(ta < tb && tb < tr)) return fail('Se requieren tres observaciones A, B y A repetida cronológicamente distintas');
  for (const { original } of relevant) {
    const la = a.get(original.lineId)!, lb = b.get(original.lineId)!, lr = repeat.get(original.lineId)!;
    assertCaptured(la,original);
    assertCaptured(lr,original);
    if (!sameLine(la,lr)) return fail('La partida original cambió entre A y A repetida');
    if (original.lineId === args.review.lineId) {
      assertCaptured(la,args.review.original);
      // El vendedor manual-N es un identificador interno, no una tienda real.
      assertCaptured(lb,{ ...args.review.candidate,sellerId:candidate.source === 'MANUAL' ? undefined : candidate.sellerId });
      if (!attrsEqual(la.variant,args.review.original.variant) || !attrsEqual(lb.variant,args.review.candidate.variant))
        return fail('Las variantes cotizadas no coinciden con la revisión de fichas');
    } else if (!sameLine(la,lb)) return fail('Cambió otra partida distinta de la sustitución revisada');
  }
  const { original, alternative, originalAgain } = args;
  const components = ['totalCents','subtotalCents','shippingCents','importCents','discountCents'] as const;
  const stable = components.every(k => original[k] === originalAgain[k]);
  const synthetic = args.synthetic || latest.label.includes('SINTÉTICO');
  return {
    revisionId: review.revisionId, lineId: review.lineId, candidateId: review.candidateId, productId: review.productId,
    discoverySource: review.discoverySource, scope: args.scope,
    source: synthetic ? 'SINTÉTICO' as const : 'AGENTE/USUARIO · APORTADA' as const,
    fiscalLevel: 'C' as const, groups: 'unknown' as const,
    status: stable ? 'compared' as const : 'unstable' as const,
    originalTotalCents: original.totalCents, alternativeTotalCents: alternative.totalCents, repeatedOriginalTotalCents: originalAgain.totalCents,
    differenceCents: stable ? original.totalCents - alternative.totalCents : null,
    sameContextConfirmedByOperator: true as const,
    observations: [original,alternative,originalAgain].map(q => ({ observedAt:q.observedAt, totalCents:q.totalCents,
      subtotalCents:q.subtotalCents, shippingCents:q.shippingCents, importCents:q.importCents, discountCents:q.discountCents })),
    ...(stable && original.importCents !== undefined && alternative.importCents !== undefined
      ? { importDifferenceCents: original.importCents - alternative.importCents } : {}),
    next: stable ? 'Diferencia entre cotizaciones aportadas con contexto confirmado por el operador. No acredita códigos HS ni garantiza otro total. No se ha comprado.'
      : 'La cotización original cambió o el desglose no es comparable. No se informa diferencia; repite A/B/A.',
  };
}
