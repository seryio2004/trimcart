import { z } from 'zod';
import { EXTERNAL_STORES, type ExternalStore } from '../../api/src/search-terms';
import { productLink } from '../../api/src/winners';
import { reviewCartCandidate, reviewInput, type PublishedEvidence } from './evidence';
import { attrsEqual, assertCaptured, checkoutQuote, index, sameLine, time, type QuoteLine } from './checkout-evidence';

const text = z.string().trim().min(1).max(200);
const fail = (message: string): never => { throw new Error(message); };
const stores = z.enum(EXTERNAL_STORES);
const eu = new Set('AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '));
export const externalReviewInput = reviewInput.omit({ candidateId:true }).extend({
  candidateId: text.optional().describe('ID de candidato de catálogo de esta revisión, si existe. Omitir para una búsqueda pública aportada.'),
  marketplaceId: stores, currency: z.literal('EUR'),
  candidate: reviewInput.shape.candidate.extend({ title: text, sellerId: text.refine(v=>!/@|https?:|www\./i.test(v),'Solo vendedor comercial visible').describe('Vendedor comercial efectivo visible, no cuenta del comprador.'),
    shipFrom: z.string().regex(/^[A-Z]{2}$/).optional(), sellerRating: z.number().min(0).max(5).optional(),
    deliveryEstimate: z.iso.datetime({ offset:true }).optional() }),
  operatorConfirmsConditions: z.literal(true).describe('Confirmación de oferta comprable para España peninsular y EUR, cantidades/variante y elegibilidad real de descuentos/membresías; no se ha pedido ni pagado.'),
});
type ExternalReview = z.infer<typeof externalReviewInput>;

/** Reconoce solo fichas públicas de estas tiendas. Un identificador por URL
 * no es GTIN ni prueba de que exista la ficha, importe o stock. */
export function externalListing(raw: string, store: ExternalStore): { url:string; listingKey:string } | undefined {
  const clean = productLink(raw);
  if (!clean) return undefined;
  const u = new URL(clean), host = u.hostname.replace(/^www\./,'');
  if (store === 'amazon-es' && host === 'amazon.es') {
    const id = /^(?:\/[^/]+)?\/dp\/([A-Z0-9]{10})\/?$|^\/gp\/product\/([A-Z0-9]{10})\/?$/i.exec(u.pathname);
    if (id) { const listingKey = (id[1] ?? id[2])!.toUpperCase(); return { listingKey, url:`https://www.amazon.es/dp/${listingKey}` }; }
  } else if (store === 'ebay-es' && host === 'ebay.es') {
    const id = /^\/itm\/(?:[^/]+\/)?(\d{6,16})\/?$/.exec(u.pathname);
    if (id) return { listingKey:id[1]!, url:`https://www.ebay.es/itm/${id[1]}` };
  } else if (store === 'pccomponentes' && host === 'pccomponentes.com') {
    // PcComponentes presenta fichas como slug. No interpretar rutas de cuenta,
    // categorías ni parámetros como identificadores de producto.
    const id = /^\/([a-z0-9]+(?:-[a-z0-9]+){1,30})\/?$/.exec(u.pathname);
    if (id && !/^(?:mi-|mis-|ayuda-|contacto-|politica-|condiciones-|black-friday|ofertas-|tarjetas-regalo)/.test(id[1]!))
      return { listingKey:id[1]!, url:`https://www.pccomponentes.com/${id[1]}` };
  }
  return undefined;
}

/** No persiste candidatos nuevos ni permite asignarles procedencia de API. */
export function reviewExternalCandidate(latest: PublishedEvidence | undefined, args: ExternalReview, now = Date.now()) {
  if (!latest || latest.revisionId !== args.revisionId || Date.parse(latest.expiresAt) <= now)
    return fail('La revisión no existe o ha caducado. Vuelve a optimizar la cesta.');
  const line = latest.lines.find(l => l.original.lineId === args.lineId);
  if (!line || line.original.locked || line.original.marketplaceId !== 'aliexpress' || latest.market !== args.market ||
    !latest.enabledMarketplaces.includes(args.marketplaceId)) return fail('Línea, mercado o comercio no habilitado en esta revisión');
  const listing = externalListing(args.candidate.url,args.marketplaceId);
  if (!listing) return fail('Se necesita una ficha pública de producto del comercio elegido');
  const supplied = args.candidate;
  if (args.candidateId) {
    const known = line.candidates.find(c => c.candidateId === args.candidateId);
    if (!known || known.marketplaceId !== args.marketplaceId || known.productId !== supplied.productId ||
        !known.url || externalListing(known.url,args.marketplaceId)?.url !== listing.url ||
        (known.sellerId && known.source !== 'MANUAL' && known.sellerId !== supplied.sellerId))
      return fail('La ficha o vendedor no corresponde al candidato de catálogo de esta revisión');
  } else if (supplied.productId !== listing.listingKey) return fail('El identificador de ficha no corresponde a la URL pública');
  const requirements = latest.externalConstraints;
  if (requirements.euOnly && (!supplied.shipFrom || !eu.has(supplied.shipFrom))) return fail('Origen UE no aportado o incompatible con el filtro');
  if (!requirements.includeEuWarehouses && supplied.shipFrom && eu.has(supplied.shipFrom)) return fail('El origen aportado contradice el filtro de almacenes');
  if (requirements.minSellerRating !== undefined && (supplied.sellerRating === undefined || supplied.sellerRating < requirements.minSellerRating))
    return fail('Valoración aportada insuficiente o ausente');
  if (requirements.maxDeliveryDate && (!supplied.deliveryEstimate || Date.parse(supplied.deliveryEstimate) > Date.parse(requirements.maxDeliveryDate)))
    return fail('Fecha de entrega aportada incompatible o ausente');
  // Reutilizar exactamente el mismo contraste determinista, con la procedencia
  // de la ficha original o una referencia efímera derivada sin mutar el puente.
  const existing = args.candidateId ? line.candidates.find(c => c.candidateId === args.candidateId) : undefined;
  const candidate = existing ? { ...existing, url:listing.url } : {
    candidateId:'public:' + listing.listingKey, productId:listing.listingKey, marketplaceId:args.marketplaceId,
    sellerId:undefined, title:supplied.title, variant:{}, packSize:undefined, condition:undefined,
    reportedUnitPriceCents:undefined, availableQuantity:undefined, brand:undefined, mpn:undefined, gtin:undefined,
    match:'uncertain' as const, matchReasons:undefined, retrievedAt:latest.capturedAt, source:'AGENTE/USUARIO · BÚSQUEDA PÚBLICA', url:listing.url, requiresReview:true as const,
  };
  const bound: PublishedEvidence = { ...latest, lines:latest.lines.map(l => l.original.lineId === args.lineId ? { ...l, candidates:[candidate] } : l) };
  const data = reviewCartCandidate(bound,{ revisionId:args.revisionId, lineId:args.lineId, candidateId:candidate.candidateId,
    market:args.market, original:args.original, candidate:{ ...supplied, url:listing.url } },now);
  return { ...data, marketplaceId:args.marketplaceId, listingKey:listing.listingKey, publicUrl:listing.url,
    sellerId:supplied.sellerId, currency:'EUR' as const, market:args.market,
    ...(supplied.shipFrom ? { reportedShipFrom:supplied.shipFrom } : {}),
    next:data.status === 'ready-for-quote' ? 'Datos aportados coherentes, no autenticados. Cotiza A/B/A con todos los pedidos independientes y confirma costes/condiciones. Sin compra.' : data.next };
}

const storeQuote = checkoutQuote.safeExtend({ marketplaceId:z.enum(['aliexpress',...EXTERNAL_STORES]) });
export const multiStoreCheckoutInput = z.strictObject({
  review:externalReviewInput,
  scope:z.enum(['selected-cart','single-line']), synthetic:z.boolean().default(false),
  operatorConfirmsSameContext:z.literal(true).describe('Confirma misma selección, moneda, destino, precios y elegibilidad comparable; no pedidos/pagos. B incluye todos los pedidos necesarios, sin costes pendientes ni duplicados.'),
  original:checkoutQuote, alternativeOrders:z.array(storeQuote).min(1).max(2), originalAgain:checkoutQuote,
});
type MultiStoreInput = z.infer<typeof multiStoreCheckoutInput>;

/** A/B/A de UNA sustitución multitienda. B suma una cotización nueva por
 * comercio, no resta del carrito original el precio nominal de la línea. */
export function compareMultiStoreCheckout(latest: PublishedEvidence | undefined, args: MultiStoreInput, now = Date.now()) {
  const review = reviewExternalCandidate(latest,args.review,now);
  if (review.status !== 'ready-for-quote' || review.match !== 'exact' || !latest) return fail('Candidato no apto: falta equivalencia exacta o disponibilidad');
  const selected = latest.lines.find(l => l.original.lineId === args.review.lineId)!;
  const relevant = args.scope === 'single-line' ? [selected] : latest.lines;
  if (relevant.some(l => l.original.marketplaceId !== 'aliexpress')) return fail('La cesta de origen debe ser AliExpress España');
  const ids = new Set(relevant.map(l => l.original.lineId));
  const a = index(args.original,ids), repeat = index(args.originalAgain,ids);
  const earliest = Date.parse(latest.capturedAt);
  const ta = time(args.original,now,Math.max(earliest,Date.parse(args.review.original.observedAt)));
  const tr = time(args.originalAgain,now,earliest);
  const expectedStores: (ExternalStore|'aliexpress')[] = ids.size === 1 ? [review.marketplaceId] : ['aliexpress',review.marketplaceId];
  const orders = new Map(args.alternativeOrders.map(o => [o.marketplaceId,o]));
  if (orders.size !== args.alternativeOrders.length || orders.size !== expectedStores.length || expectedStores.some(s => !orders.has(s)))
    return fail('Falta una cotización por comercio o hay pedidos sobrantes/duplicados');
  const b = new Map<string,QuoteLine>();
  for (const order of args.alternativeOrders) {
    const t = time(order,now,Math.max(earliest,Date.parse(args.review.candidate.observedAt)));
    if (!(ta < t && t < tr)) return fail('Las cotizaciones deben seguir A, pedidos B, A repetida en orden temporal');
    const expected = new Set(order.marketplaceId === review.marketplaceId ? [selected.original.lineId] : [...ids].filter(id => id !== selected.original.lineId));
    for (const [id,l] of index(order,expected)) b.set(id,l);
  }
  for (const { original } of relevant) {
    const la=a.get(original.lineId)!, lb=b.get(original.lineId)!, lr=repeat.get(original.lineId)!;
    assertCaptured(la,original); assertCaptured(lr,original);
    if (!sameLine(la,lr)) return fail('La partida original cambió entre A y A repetida');
    if (original.lineId === args.review.lineId) {
      assertCaptured(la,args.review.original);
      if (externalListing(lb.url,review.marketplaceId)?.url !== review.publicUrl) return fail('Ficha cotizada distinta a la revisada');
      assertCaptured({ ...lb,url:review.publicUrl },{ ...args.review.candidate, url:review.publicUrl });
      if (!attrsEqual(la.variant,args.review.original.variant) || !attrsEqual(lb.variant,args.review.candidate.variant)) return fail('Variante cotizada distinta a la revisada');
    } else if (!sameLine(la,lb)) return fail('Cambió otra partida distinta de la sustitución revisada');
  }
  // A estable, B incluye los nuevos portes/recargos aplicables por pedido, sin
  // sumar desgloses ya incluidos. No se infiere que importe ausencia = cero.
  const stable = (['totalCents','subtotalCents','shippingCents','importCents','discountCents'] as const).every(k => args.original[k] === args.originalAgain[k]);
  const total = args.alternativeOrders.reduce((sum,o) => sum + o.totalCents,0);
  const synthetic = args.synthetic || latest.label.includes('SINTÉTICO') || /sandbox|SINTÉTICO/i.test(review.discoverySource);
  return { revisionId:review.revisionId,lineId:review.lineId,candidateId:review.candidateId,productId:review.productId,
    discoverySource:review.discoverySource,marketplaceId:review.marketplaceId,scope:args.scope,market:'ES-peninsula' as const,currency:'EUR' as const,
    source:synthetic ? 'SINTÉTICO' as const : 'AGENTE/USUARIO · APORTADA' as const,fiscalLevel:'C' as const,groups:'unknown' as const,
    status:stable ? 'compared' as const : 'unstable' as const, originalTotalCents:args.original.totalCents,
    alternativeTotalCents:total,repeatedOriginalTotalCents:args.originalAgain.totalCents,differenceCents:stable ? args.original.totalCents-total : null,
    alternativeOrders:args.alternativeOrders.map(o => ({ marketplaceId:o.marketplaceId,totalCents:o.totalCents,observedAt:o.observedAt })),
    next:stable ? 'Diferencia entre cotizaciones completas aportadas por comercio. No autentica datos ni acredita códigos HS o ahorro futuro. No se ha comprado.' : 'La cotización original cambió: no se informa diferencia.' };
}
