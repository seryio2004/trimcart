import {
  defaultConstraints, matchOffer, offerKey, optimize, originalOffer,
  type CartLine, type CartSnapshot, type MatchRequirements, type Offer, type OrderRule, type ProviderStatus, type UserConstraints,
} from '@cp/core';
import { CATALOG, DEMO_LINES, DEMO_RULES, MARKETPLACES, SYNTHETIC } from './catalog';
import { totalContext, TOTAL_TTL_MS } from './manual-total';
import { listingUrl, marketplaceForUrl } from './winners';

// El panel inyecta el proveedor sin red. OAuth y Node quedan fuera del bundle MV3.
interface Provider {
  mode: 'synthetic' | 'ebay-api';
  env: 'sandbox' | 'production';
  budget(): { remaining: number };
  search(line: CartLine, budget: { remaining: number }): Promise<{ offers: Offer[]; status: ProviderStatus }>;
}
const offline: Provider = {
  mode: 'synthetic', env: 'sandbox', budget: () => ({ remaining: 0 }),
  search: async () => ({ offers: [], status: 'not-queried' }),
};
export const responseLabel = (ebay: Provider) => ebay.mode === 'ebay-api' ? 'eBay Browse API + otras tiendas SINTÉTICO' : SYNTHETIC;
export function marketplaces(ebay: Provider = offline) {
  return MARKETPLACES.map(m => m.id === 'ebay-es' ? { ...m, mode: ebay.mode, env: ebay.env,
    status: ebay.mode === 'ebay-api' ? 'not-queried' as const : 'manual' as const,
    note: ebay.mode === 'ebay-api' ? 'Browse API; búsqueda y detalle acotados, total final pendiente de cotización.' : 'Sin credenciales eBay: asistido/manual; ejemplo SINTÉTICO.' } : m);
}
export async function collectOffers(line: CartLine, now: string, ebay: Provider, budget: { remaining: number }, enabled = true) {
  const synthetic = findOffers(line, now);
  if (ebay.mode === 'synthetic') return { offers: synthetic, status: 'manual' as const };
  const result = enabled ? await ebay.search(line, budget) : { offers: [], status: 'not-queried' as const };
  return { ...result, offers: [...synthetic.filter(o => o.marketplaceId !== 'ebay-es'), ...result.offers] };
}

const MAX_LINES = 50;


export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown, max = 500): v is string => typeof v === 'string' && v.length <= max && !!v.trim();
const isStore = (v: unknown): v is string => isString(v, 50) && !Object.hasOwn(Object.prototype, v);
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000_000;
const optionalString = (v: unknown, max = 500) => v === undefined || (typeof v === 'string' && v.length <= max);

/** Valida y copia solo los campos del contrato; descarta cualquier otro (no aceptar datos personales). */
export function parseLine(v: unknown): CartLine {
  if (!isRecord(v)) throw new HttpError(400, 'Línea inválida');
  if (v.currency !== undefined && v.currency !== 'EUR') throw new HttpError(400, 'Solo se admite EUR');
  if (v.packSize !== undefined && (!Number.isSafeInteger(v.packSize) || Number(v.packSize) < 1)) throw new HttpError(400, 'Pack inválido');
  if (v.condition !== undefined && (typeof v.condition !== 'string' || !['new', 'used', 'refurbished'].includes(v.condition))) throw new HttpError(400, 'Estado inválido');
  const { lineId, marketplaceId, productId, title, quantity, selected, locked, url, unitPriceCents, variant } = v;
  if (!isString(lineId, 100) || !isStore(marketplaceId) || !isString(productId, 200) || !isString(title) || !isString(url, 2000))
    throw new HttpError(400, 'Línea sin identificadores obligatorios');
  if ((selected !== undefined && typeof selected !== 'boolean') || (locked !== undefined && typeof locked !== 'boolean'))
    throw new HttpError(400, 'Selección o bloqueo inválido');
  if (!Number.isSafeInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 999) throw new HttpError(400, 'Cantidad inválida');
  if (unitPriceCents !== undefined && !isAmount(unitPriceCents)) throw new HttpError(400, 'Precio inválido');
  if (v.shippingCents !== undefined && !isAmount(v.shippingCents)) throw new HttpError(400, 'Envío inválido');
  if (!isRecord(variant ?? {}) || Object.values(variant ?? {}).some(x => typeof x !== 'string')) throw new HttpError(400, 'Variante inválida');
  for (const key of ['skuId', 'sellerId', 'gtin', 'mpn', 'brand', 'imageUrl'] as const) {
    if (!optionalString(v[key], key === 'imageUrl' ? 2000 : 200)) throw new HttpError(400, `Campo inválido: ${key}`);
  }
  const line: CartLine = { lineId, marketplaceId, productId, title, url: publicUrl(url), quantity: quantity as number,
    selected: selected !== false, locked: locked === true, variant: { ...(variant as Record<string, string> | undefined) } };
  if (unitPriceCents !== undefined) line.unitPriceCents = unitPriceCents as number;
  for (const key of ['skuId', 'sellerId', 'gtin', 'mpn', 'brand', 'imageUrl'] as const) {
    const value = v[key];
    if (typeof value === 'string' && value) line[key] = key === 'imageUrl' ? publicUrl(value) : value;
  }
  return line;
}

export function parseSnapshot(v: unknown): CartSnapshot {
  if (!isRecord(v) || !Array.isArray(v.lines)) throw new HttpError(400, 'Carrito inválido');
  if (v.lines.length > MAX_LINES) throw new HttpError(413, `Máximo ${MAX_LINES} líneas`);
  const lines = v.lines.map(parseLine);
  if (new Set(lines.map(l => l.lineId)).size !== lines.length) throw new HttpError(400, 'lineId duplicado');
  const capturedAt = isString(v.capturedAt, 40) && Number.isFinite(Date.parse(v.capturedAt)) ? v.capturedAt : new Date().toISOString();
  return { fingerprint: isString(v.fingerprint, 200) ? v.fingerprint : `captura-${capturedAt}`, lines,
    market: isString(v.market, 40) ? v.market : 'ES-peninsula', capturedAt };
}

export function parseConstraints(v: unknown): UserConstraints {
  const c: UserConstraints = { ...defaultConstraints, enabledMarketplaces: MARKETPLACES.map(m => m.id) };
  if (!isRecord(v)) return c;
  if (typeof v.exactMatchesOnly === 'boolean') c.exactMatchesOnly = v.exactMatchesOnly;
  if (typeof v.includeEuWarehouses === 'boolean') c.includeEuWarehouses = v.includeEuWarehouses;
  if (Number.isSafeInteger(v.minSavingsCents) && (v.minSavingsCents as number) >= 0) c.minSavingsCents = v.minSavingsCents as number;
  if (typeof v.minSellerRating === 'number' && v.minSellerRating >= 0 && v.minSellerRating <= 5) c.minSellerRating = v.minSellerRating;
  if (isString(v.maxDeliveryDate, 40) && Number.isFinite(Date.parse(v.maxDeliveryDate))) c.maxDeliveryDate = v.maxDeliveryDate;
  const strings = (x: unknown) => Array.isArray(x) ? x.filter((s): s is string => isString(s, 100)).slice(0, 100) : undefined;
  c.lockedLineIds = strings(v.lockedLineIds) ?? [];
  const known = new Set(MARKETPLACES.map(m => m.id));
  c.enabledMarketplaces = (strings(v.enabledMarketplaces) ?? c.enabledMarketplaces).filter(id => known.has(id));
  c.ownedMemberships = strings(v.ownedMemberships) ?? [];
  return c;
}

const findCatalogEntry = (line: CartLine) => {
  if (line.mpn) return CATALOG.find(e => e.mpn.toLowerCase() === line.mpn!.toLowerCase());
  const titleUpper = line.title.toUpperCase();
  return CATALOG.find(e => new RegExp(`(^|[^A-Z0-9])${e.mpn.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Z0-9]|$)`).test(titleUpper));
};

const requirementsFor = (line: CartLine): MatchRequirements | undefined => {
  const entry = findCatalogEntry(line);
  return entry ? { packSize: entry.packSize, condition: entry.condition } : undefined;
};

/** Proveedor de ofertas SINTÉTICO: el nivel de coincidencia lo decide el motor, no el catálogo. */
export function findOffers(line: CartLine, retrievedAt: string): Offer[] {
  const entry = findCatalogEntry(line);
  if (!entry) return [];
  return entry.offers.map(raw => {
    const offer: Offer = { ...raw, match: 'uncertain', retrievedAt, evidence: 'inferred' };
    const result = matchOffer(line, offer, requirementsFor(line));
    return { ...offer, match: result.level, matchReasons: result.reasons };
  });
}

function publicUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.origin + url.pathname;
    if (url.protocol === 'http:' && !url.username && !url.password && ['localhost', '127.0.0.1'].includes(url.hostname)) return url.origin + url.pathname;
  } catch { /* Error sin reproducir datos de entrada */ }
  throw new HttpError(400, 'Usa una URL pública HTTPS de producto');
}

function parseCustomOffer(v: unknown, idx: number, retrievedAt: string): { offer: Offer; shippingCents?: number } {
  if (!isRecord(v)) throw new HttpError(400, 'Oferta manual inválida');
  if (v.currency !== undefined && v.currency !== 'EUR') throw new HttpError(400, 'Solo se admite EUR');
  const { marketplaceId, title, url, unitPriceCents, shippingCents, variant, packSize, condition, shipFrom, conditions } = v;
  if (!isStore(marketplaceId) || !isString(title) || !isString(url, 2000)) {
    throw new HttpError(400, 'Oferta manual sin tienda, título o URL');
  }
  if (unitPriceCents !== undefined && !isAmount(unitPriceCents)) {
    throw new HttpError(400, 'Precio de oferta manual inválido');
  }
  if (shippingCents !== undefined && !isAmount(shippingCents)) {
    throw new HttpError(400, 'Envío de oferta manual inválido');
  }
  if (!isRecord(variant ?? {}) || Object.values(variant ?? {}).some(x => typeof x !== 'string')) {
    throw new HttpError(400, 'Variante de oferta manual inválida');
  }
  if (packSize !== undefined && (!Number.isSafeInteger(packSize) || (packSize as number) < 1)) {
    throw new HttpError(400, 'packSize de oferta manual inválido');
  }
  if (condition !== undefined && condition !== 'new' && condition !== 'used' && condition !== 'refurbished') {
    throw new HttpError(400, 'Estado de oferta manual inválido');
  }
  const sellerId = `manual-${idx + 1}`;
  const listing = listingUrl(url);
  if (!listing) throw new HttpError(400, 'Usa una ficha pública HTTPS de producto');
  const offer: Offer = {
    marketplaceId,
    productId: isString(v.productId, 200) ? v.productId : `manual-offer-${idx + 1}`,
    sellerId,
    title,
    url: listing,
    variant: { ...(variant as Record<string, string> | undefined) },
    match: 'uncertain',
    retrievedAt,
    evidence: 'observed',
  };
  if (unitPriceCents !== undefined) offer.unitPriceCents = unitPriceCents as number;
  if (packSize !== undefined) offer.packSize = packSize as number;
  if (condition !== undefined) offer.condition = condition;
  if (isString(shipFrom, 20)) offer.shipFrom = shipFrom;
  if (conditions !== undefined) {
    if (!Array.isArray(conditions) || conditions.length > 20 || !conditions.every(x => isString(x, 100)))
      throw new HttpError(400, 'Condiciones inválidas');
    offer.conditions = conditions;
  }
  for (const key of ['gtin', 'mpn', 'brand'] as const) {
    const val = v[key];
    if (isString(val, 200)) offer[key] = val;
  }
  return shippingCents !== undefined ? { offer, shippingCents: shippingCents as number } : { offer };
}

const eu = new Set('AT BE BG HR CY CZ DE DK EE ES FI FR GR HU IE IT LT LU LV MT NL PL PT RO SE SI SK EU'.split(' '));

export interface AliCatalogResult {
  offers: Offer[]; status: ProviderStatus; skipped?: 'budget' | 'cooldown'; diagnostic?: 'provider-empty-response';
}
interface CatalogSearch {
  enabled: boolean;
  search(line: CartLine, budget: {remaining: number}): Promise<AliCatalogResult>;
}
/** Estado interno del servidor; nunca se construye a partir del cuerpo del cliente. */
export type AliBatchState = Map<string, AliCatalogResult>;
// Estado observado de la consulta de catálogo por línea; no implica que la
// oferta exista ni que se conozca el coste total.
export interface AliQueryStatus {
  status: ProviderStatus;
  attempted: boolean;
  skipped?: 'budget' | 'cooldown';
  diagnostic?: 'provider-empty-response';
  reused?: true; // consulta anterior del mismo contexto, no nueva petición
}
export async function analyze(body: unknown, ebay: Provider = offline, ali?: CatalogSearch, batch?: AliBatchState) {
  if (!isRecord(body) || !isRecord(body.snapshot) || !Array.isArray(body.snapshot.lines)) throw new HttpError(400, 'Carrito inválido');
  const snapshot = parseSnapshot(body.snapshot);
  for (const key of ['manualOnly', 'demo', 'euOnly']) {
    if (body[key] !== undefined && typeof body[key] !== 'boolean') throw new HttpError(400, 'Opción inválida');
  }
  const constraints = parseConstraints(body.constraints);
  const demo = body.demo !== false;
  const now = new Date().toISOString();
  if (body.asOf !== undefined && (!isString(body.asOf, 40) || !Number.isFinite(Date.parse(body.asOf))))
    throw new HttpError(400, 'Fecha inválida');
  const asOf = isString(body.asOf, 40) ? new Date(body.asOf).toISOString() : now > snapshot.capturedAt ? now : snapshot.capturedAt;
  const manualTotal = body.manualTotal;
  if (manualTotal !== undefined) {
    const selected = snapshot.lines.filter(l => l.selected);
    if (demo || !selected.length || selected.some(l => l.marketplaceId !== 'aliexpress') ||
        !isRecord(manualTotal) || !isAmount(manualTotal.totalCents) || !isString(manualTotal.observedAt, 40) ||
        manualTotal.context !== totalContext({ ...snapshot, lines: body.snapshot.lines })) {
      throw new HttpError(400, 'El total manual no corresponde a esta selección.');
    }
    const observed = Date.parse(manualTotal.observedAt);
    const age = Date.parse(now) - observed;
    if (!Number.isFinite(observed) || observed < Date.parse(snapshot.capturedAt) || age < 0 || age >= TOTAL_TTL_MS)
      throw new HttpError(400, 'Revisa la fecha y vuelve a confirmar el total de la cesta.');
    snapshot.baseline = {
      marketplaceId: 'aliexpress', orderGroupId: 'manual-cart', market: snapshot.market,
      fingerprint: snapshot.fingerprint, currency: 'EUR', totalCents: manualTotal.totalCents,
      observedAt: manualTotal.observedAt, breakdownComplete: false, status: 'estimated',
    };
  }
  const offersByLine: Record<string, Offer[]> = Object.create(null);
  const aliQueries: Record<string, AliQueryStatus> = Object.create(null);
  const approvedOffers: Record<string, string[]> = Object.create(null);
  const matching: Record<string, MatchRequirements> = Object.create(null);
  const coverage: Record<string, ProviderStatus> = Object.fromEntries(MARKETPLACES.map(m => [m.id,
    demo && m.id !== 'pccomponentes' && constraints.enabledMarketplaces.includes(m.id) && !(m.id === 'ebay-es' && ebay.mode === 'ebay-api') ? 'manual' : 'not-queried']));
  const rules: OrderRule[] = demo ? DEMO_RULES.filter(r => r.marketplaceId !== 'ebay-es' || ebay.mode === 'synthetic')
    .map(r => ({ ...r, appliesTo: selections => selections.every(({ offer }) =>
      ('source' in offer && offer.source === SYNTHETIC) || DEMO_LINES.some(l => l.url === offer.url &&
        l.marketplaceId === offer.marketplaceId && l.productId === offer.productId && l.sellerId === offer.sellerId)) })) : [];
  const manual = body.customOffers ?? [];
  if (!Array.isArray(manual) || manual.length > 30) throw new HttpError(400, 'Máximo 30 ofertas manuales');
  const approved = new Set<Offer>();
  const extras = manual.map((raw, idx) => {
    const parsed = parseCustomOffer(raw, idx, now);
    const lineId = raw.lineId ?? (snapshot.lines.length === 1 ? snapshot.lines[0]!.lineId : undefined);
    const original = snapshot.lines.find(l => l.lineId === lineId);
    if (!original) throw new HttpError(400, 'Falta la línea de la oferta');
    const { marketplaceId, sellerId } = parsed.offer;
    if (!MARKETPLACES.some(m => m.id === marketplaceId) && !constraints.enabledMarketplaces.includes(marketplaceId))
      constraints.enabledMarketplaces.push(marketplaceId);
    if (constraints.enabledMarketplaces.includes(marketplaceId)) coverage[marketplaceId] = 'manual';
    const final = raw.finalOrder;
    if (final !== undefined) {
      if (!isRecord(final) || !isAmount(final.totalCents) || final.quantity !== original.quantity ||
          !isString(final.observedAt, 40) || !Number.isFinite(Date.parse(final.observedAt)) ||
          parsed.offer.unitPriceCents === undefined || parsed.shippingCents !== undefined)
        throw new HttpError(400, 'Revisa el importe final y la cantidad de la oferta manual.');
      const age = Date.parse(now) - Date.parse(final.observedAt);
      if (age < 0 || age >= TOTAL_TTL_MS) throw new HttpError(400, 'Vuelve a confirmar el total de la oferta manual.');
      const key = offerKey(parsed.offer);
      rules.push({ marketplaceId, sellerId: sellerId!, finalCostsKnown: true,
        finalOrder: { totalCents: final.totalCents, observedAt: final.observedAt },
        appliesTo: selections => selections.length === 1 && selections[0]!.lineId === lineId &&
          selections[0]!.quantity === final.quantity && offerKey(selections[0]!.offer) === key });
    } else if (parsed.shippingCents !== undefined) rules.push({
      marketplaceId, sellerId: sellerId!, shippingCents: parsed.shippingCents, finalCostsKnown: true,
      appliesTo: selections => selections.every(s => 'source' in s.offer && s.offer.source === 'MANUAL'),
    });
    const extra = { ...parsed.offer, lineId, shippingCents: parsed.shippingCents, source: 'MANUAL',
      ...(final ? { finalTotalCents: final.totalCents } : {}) };
    if (raw.approved === true) approved.add(extra);
    return extra;
  });
  const budget = ebay.budget();
  let queried = false, aliQueried = false;
  const aliBudget = { remaining: 5 };
  const skippedAliLines: string[] = [];
  const independent = new Map<string, string>();
  const entries = [...snapshot.lines.entries()];
  if (body.priorityLineId !== undefined) {
    const index = entries.findIndex(([, line]) => line.lineId === body.priorityLineId);
    if (index < 0) throw new HttpError(400, 'Prioridad de búsqueda inválida');
    entries.unshift(...entries.splice(index, 1));
  }
  for (const [i, line] of entries) {
    const raw = body.snapshot.lines[i];
    aliQueries[line.lineId] = { status: 'not-queried', attempted: false };
    const req: MatchRequirements = demo ? requirementsFor(line) ?? {} : {};
    if (Number.isSafeInteger(raw.packSize) && raw.packSize > 0) req.packSize = raw.packSize;
    if (['new','used','refurbished'].includes(raw.condition)) req.condition = raw.condition;
    matching[line.lineId] = req;
    if (raw.shippingCents !== undefined && !raw.importDutyNotice) {
      const key = offerKey(originalOffer(line, snapshot));
      independent.set(line.lineId, key);
      rules.push({ marketplaceId: line.marketplaceId, shippingCents: raw.shippingCents, finalCostsKnown: true,
        appliesTo: selections => selections.length === 1 && selections[0]!.lineId === line.lineId && offerKey(selections[0]!.offer) === key });
      coverage[line.marketplaceId] = 'manual';
    }
    const enabled = line.selected && !line.locked && !constraints.lockedLineIds.includes(line.lineId) &&
      constraints.enabledMarketplaces.includes('ebay-es') && !/^https?:\/\//i.test(line.title) && (line.title !== 'Producto por URL' || !!line.gtin || !!(line.brand && line.mpn));
    const candidates: Offer[] = demo ? findOffers(line, now)
      .filter(o => o.marketplaceId !== 'ebay-es' || ebay.mode === 'synthetic')
      .map(o => ({ ...o, source: SYNTHETIC })) : [];
    if (enabled && ebay.mode === 'ebay-api' && body.manualOnly !== true) {
      const response = await ebay.search(line, budget);
      if (response.status !== 'not-queried') {
        queried = true;
        if (coverage['ebay-es'] !== 'error') coverage['ebay-es'] = response.status;
      }
      candidates.push(...response.offers.map(o => ({ ...o, source: ebay.env === 'production' ? 'eBay API (live)' : 'eBay API (sandbox)' })));
    }
    if (!demo && ali?.enabled && body.manualOnly !== true && snapshot.market === 'ES-peninsula' &&
      line.selected && !line.locked && !constraints.lockedLineIds.includes(line.lineId) &&
      constraints.enabledMarketplaces.includes('aliexpress')) {
      const previous = batch?.get(line.lineId);
      if (!previous && aliBudget.remaining <= 0) {
        skippedAliLines.push(line.lineId);
        aliQueries[line.lineId] = { status: 'not-queried', attempted: false, skipped: 'budget' };
        coverage.aliexpress = 'error';
      } else {
        const response = previous ?? await ali.search(line, aliBudget);
        aliQueries[line.lineId] = response.skipped
          ? { status: 'not-queried', attempted: false, skipped: response.skipped }
          : { status: response.status, attempted: !previous && response.status !== 'not-queried',
            ...(previous ? { reused: true } : {}), ...(response.diagnostic ? { diagnostic: response.diagnostic } : {}) };
        if (!previous && !response.skipped && response.status !== 'not-queried') batch?.set(line.lineId, response);
        if (response.status !== 'not-queried') {
          aliQueried ||= !response.skipped;
          if (coverage.aliexpress !== 'error') coverage.aliexpress = response.status;
          candidates.push(...response.offers.map(o => ({ ...o, source: 'AliExpress API · catálogo' })));
        }
      }
    }
    candidates.push(...extras.filter(o => o.lineId === line.lineId));
    offersByLine[line.lineId] = candidates.filter(o => constraints.enabledMarketplaces.includes(o.marketplaceId) &&
      (!body.euOnly || eu.has(o.shipFrom?.toUpperCase() ?? ''))).map(o => {
      const match = matchOffer(line, o, req);
      // Solo un compatible revisado explícitamente en la misma línea. Nunca un incierto.
      if (match.level === 'compatible' && approved.has(o))
        (approvedOffers[line.lineId] ??= []).push(offerKey(o));
      return { ...o, match: match.level, matchReasons: match.reasons };
    });
  }
  const result = await optimize(snapshot, offersByLine, constraints, { rules, matching, approvedOffers, coverage, asOf,
    orderGroup: s => independent.get(s.lineId) === offerKey(s.offer) ? 'independent:' + s.lineId : 'default',
    maxAlternativesPerMarketplace: manual.length + 3 });
  const label = [demo && SYNTHETIC, aliQueried && 'AliExpress API · catálogo', (!demo || extras.length) && 'MANUAL', queried && 'eBay Browse API (' + (ebay.env === 'production' ? 'live' : 'sandbox') + ')'].filter(Boolean).join(' · ');
  return { label, snapshot, constraints, euOnly: body.euOnly === true, offersByLine, skippedAliLines, aliQueries, matchRequirements: matching, marketplaces: marketplaces(ebay), result };
}

export async function compareProduct(body: unknown, ebay: Provider = offline, ali?: CatalogSearch) {
  if (!isRecord(body) || !isRecord(body.product)) throw new HttpError(400, 'Producto inválido');
  const p = body.product;
  const title = p.title || p.gtin || p.mpn || (p.url && 'Producto por URL');
  if (p.url !== undefined && !isString(p.url, 2000)) throw new HttpError(400, 'URL inválida');
  const url = p.url === undefined ? undefined : publicUrl(p.url);
  const input = { ...p, title, lineId: 'single-1', selected: true, locked: false, quantity: p.quantity ?? 1,
    marketplaceId: p.marketplaceId ?? (url ? marketplaceForUrl(new URL(url)) : 'reference'),
    productId: p.productId ?? 'custom-product', url: url ?? 'https://example.invalid/referencia' };
  const { label, snapshot, offersByLine, marketplaces, result } = await analyze({
    ...body, snapshot: { lines: [input], capturedAt: body.asOf },
  }, ebay, ali);
  const line = snapshot.lines[0]!;
  const best = result.plans[0];
  const cheapest = best && best.status !== 'incomplete' && best.totalCents !== undefined && best.selections[0]
    ? { offer: best.selections[0].offer, totalCents: best.totalCents, status: best.status,
        ...(result.original.totalCents === undefined ? {} : { savingsCents: result.original.totalCents - best.totalCents }) }
    : null;
  return { label, line, offers: offersByLine[line.lineId]!, cheapest, result, marketplaces };
}
