/** Official references: https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search
 * https://developer.ebay.com/api-docs/static/oauth-client-credentials-grant.html
 * getItem: https://developer.ebay.com/api-docs/buy/browse/resources/item/methods/getItem
 * Contrato OAS v1.20.4: https://developer.ebay.com/api-docs/master/buy/browse/openapi/3/buy_browse_v1_oas3.json
 * No buyer context/address, checkout, scraping, telemetry or raw upstream errors.
 */
import { readFileSync } from 'node:fs';
import { matchOffer, normalizeVariantKey, type CartLine, type Offer, type ProviderStatus } from '@cp/core';
import { commercialSearchTerm } from './search-terms';

export function loadEbayEnv(env: NodeJS.ProcessEnv = process.env, path = new URL('../.env', import.meta.url)): void {
  let content: string;
  try { content = readFileSync(path, 'utf8'); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw new Error('No se puede leer la configuración local de eBay');
  }
  for (const line of content.split(/\r?\n/)) {
    const m = /^\s*(EBAY_CLIENT_ID|EBAY_CLIENT_SECRET|EBAY_ENV|EBAY_MARKETPLACE_ID)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || env[m[1]!] !== undefined) continue;
    let value = m[2]!;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    env[m[1]!] = value; // No interpolation, shell execution or logging.
  }
}
export interface EbayOffer extends Offer {
  /** Browse summary estimate only; never an order quote or finalCostsKnown guarantee. */
  shippingCents?: number;
  conditionText?: string;
  sellerFeedbackPercentage?: number;
  detail?: 'retrieved';
  /** Estimates and number of sale units per lot; never exact stock or physical pack size. */
  estimatedAvailableQuantity?: number;
  availabilityEstimate?: 'IN_STOCK'|'LIMITED_STOCK'|'OUT_OF_STOCK'|'ENDED';
  reportedLotSize?: number;
}
export interface SearchResult { offers: EbayOffer[]; status: ProviderStatus; reason?: string }
export interface CallBudget { remaining: number }
const record = (x: unknown): Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : {};
const str = (x: unknown): string | undefined => typeof x === 'string' && x.trim() ? x : undefined;
/** EUR only. Reject malformed/negative/non-cent amounts instead of rounding or converting FX. */
export function euroCents(x: unknown): number | undefined {
  const a = record(x);
  if (a.currency !== 'EUR' || typeof a.value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(a.value)) return undefined;
  const [whole, fraction = ''] = a.value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : undefined;
}
function itemUrl(x: unknown): string | undefined {
  try {
    const u = new URL(String(x));
    if (u.protocol !== 'https:' || u.username || u.password || u.port ||
        !/(^|\.)ebay\.(es|com|de|fr|it|co\.uk|com\.au|ca|at|be|ch|ie|nl|pl)$/.test(u.hostname) ||
        !/^\/itm\/(?:[^/]+\/)?\d+\/?$/.test(u.pathname)) return undefined;
    u.search = ''; u.hash = ''; return u.href;
  } catch { return undefined; }
}
export function mapEbayItem(raw: unknown, line: CartLine, retrievedAt: string): EbayOffer | undefined {
  const item = record(raw), seller = record(item.seller);
  const productId = str(item.itemId), title = str(item.title), url = itemUrl(item.itemWebUrl);
  if (!productId || !title || !url) return undefined;
  const offer: EbayOffer = { marketplaceId: 'ebay-es', productId, title, url, variant: {}, match: 'uncertain', evidence: 'explicit', retrievedAt };
  const price = item.priceDisplayCondition && item.priceDisplayCondition !== 'ALWAYS_SHOW' ? undefined : euroCents(item.price);
  if (price !== undefined) offer.unitPriceCents = price;
  const sellerId = str(seller.username); if (sellerId) offer.sellerId = sellerId;
  const percentage = typeof seller.feedbackPercentage === 'string' && seller.feedbackPercentage.trim() ? Number(seller.feedbackPercentage) : NaN;
  if (Number.isFinite(percentage) && percentage >= 0 && percentage <= 100) offer.sellerFeedbackPercentage = percentage;
  // eBay feedback percent is not a 0..5 product/seller rating: do not fabricate a conversion.
  const country = str(record(item.itemLocation).country); if (country) offer.shipFrom = country;
  const conditionText = str(item.condition); if (conditionText) offer.conditionText = conditionText;
  if (item.conditionId === '1000') offer.condition = 'new';
  else if (['2000', '2010', '2020', '2030', '2500'].includes(String(item.conditionId))) offer.condition = 'refurbished';
  else if (['3000', '4000', '5000', '6000'].includes(String(item.conditionId))) offer.condition = 'used';
  const options = Array.isArray(item.shippingOptions) ? item.shippingOptions.map(record) : [];
  const known = options.map(o => ({ cost: euroCents(o.shippingCost), date: str(o.maxEstimatedDeliveryDate) })).filter(o => o.cost !== undefined).sort((a, b) => a.cost! - b.cost!);
  if (known[0]) {
    offer.shippingCents = known[0].cost!;
    if (known[0].date && Number.isFinite(Date.parse(known[0].date))) offer.deliveryEstimate = known[0].date;
  }
  const match = matchOffer(line, offer);
  offer.match = match.level; offer.matchReasons = match.reasons;
  return offer;
}
// Detail is fetched for a concrete REST itemId, not a title or a parent group.
// Match the exact itemId including variation and legacy ID in the direct URL.
function detailKey(offer: EbayOffer): string | undefined {
  const id = /^v1\|(\d{6,16})\|(\d{1,16})$/.exec(offer.productId);
  return id && new URL(offer.url).pathname.replace(/\/$/,'').split('/').at(-1) === id[1] ? offer.productId : undefined;
}
const commercialValue = (x: unknown) => typeof x === 'string' && x.length <= 100 && /^[\p{L}\p{N} .,()+/.-]+$/u.test(x) &&
  !/^(?:does not apply|not applicable|n\/?a|no aplica|sin marca|unbranded|desconocido|unknown)$/i.test(x.trim()) ? x.trim() || undefined : undefined;
const integer = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 && x <= 1_000_000_000 ? x : undefined;
export function mapEbayDetail(raw: unknown, summary: EbayOffer, line: CartLine, retrievedAt: string): EbayOffer | undefined {
  const d = record(raw);
  const offer = mapEbayItem(d,line,retrievedAt);
  if (!offer || detailKey(offer) !== detailKey(summary) || !detailKey(summary) ||
    !Array.isArray(d.buyingOptions) || !d.buyingOptions.includes('FIXED_PRICE') ||
    (summary.sellerId && offer.sellerId !== summary.sellerId)) return undefined;
  offer.detail = 'retrieved';
  const brand = commercialValue(d.brand), mpn = commercialValue(d.mpn), gtin = commercialValue(d.gtin);
  if (brand) offer.brand=brand;
  if (mpn) offer.mpn=mpn;
  if (gtin && /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(gtin)) offer.gtin=gtin;
  // localizedAspects describe the concrete variant. Exclude free text and
  // ambiguous multi-valued aspects. Never derive SKU or pack from the title.
  const keys = new Map<string,string[]>();
  const allowed = new Set(['color','colour','size','length','width','height','voltage','material','talla','tamano','capacidad','storage capacity','model','modelo']);
  for (const rawAspect of (Array.isArray(d.localizedAspects) ? d.localizedAspects.slice(0,100) : [])) {
    const aspect = record(rawAspect), name=normalizeVariantKey(str(aspect.name) ?? '');
    if (!allowed.has(name)) continue;
    // OAS Item.localizedAspects references TypedNameValue (name/type/value),
    // not the unrelated Aspect (localizedName/localizedValues). Reject arrays
    // and unknown types, and ambiguous duplicate values instead of guessing.
    const value=aspect.type === 'STRING' ? commercialValue(aspect.value) : undefined;
    const seen=keys.get(name) ?? [];
    keys.set(name,[...seen,value ?? '']);
  }
  for (const [key, values] of keys) if (values.length && values[0] && values.every(v => v===values[0])) offer.variant[key]=values[0];
  const lot = integer(d.lotSize); if (lot !== undefined && lot > 0) offer.reportedLotSize=lot;
  // A lot can comprise packaged items: even lotSize=1 does not prove a unit pack.
  const availabilities = Array.isArray(d.estimatedAvailabilities) ? d.estimatedAvailabilities.map(record) : [];
  const availability = availabilities.length === 1 ? availabilities[0] : undefined;
  const end = typeof d.itemEndDate === 'string' ? Date.parse(d.itemEndDate) : NaN;
  if (Number.isFinite(end) && end <= Date.parse(retrievedAt)) offer.availabilityEstimate='ENDED';
  else if (availability && ['IN_STOCK','LIMITED_STOCK','OUT_OF_STOCK'].includes(String(availability.estimatedAvailabilityStatus))) {
    offer.availabilityEstimate=availability.estimatedAvailabilityStatus as NonNullable<EbayOffer['availabilityEstimate']>;
    const qty=integer(availability.estimatedAvailableQuantity);
    if (qty !== undefined) offer.estimatedAvailableQuantity=qty;
  }
  // Neither estimated availability, a lot nor shipping estimate proves the
  // physical pack, availability at purchase or import-inclusive order total.
  const match=matchOffer(line,offer); offer.match=match.level; offer.matchReasons=match.reasons;
  return offer;
}
export class EbayProvider {
  readonly env: 'sandbox' | 'production';
  readonly marketplaceId: string;
  readonly mode: 'synthetic' | 'ebay-api';
  #clientId: string; #secret: string; #fetch: typeof fetch; #now: () => number;
  #token: { value: string; until: number } | undefined;
  #pendingToken: Promise<string> | undefined;
  #cache = new Map<string, { until: number; items: EbayOffer[]; retrievedAt: string; detailError?: true }>();
  #day = ''; #calls = 0; #cooldown = 0;
  constructor(options: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch; now?: () => number } = {}) {
    const env = options.env ?? process.env;
    this.env = env.EBAY_ENV === 'production' ? 'production' : 'sandbox';
    this.marketplaceId = /^EBAY_[A-Z_]+$/.test(env.EBAY_MARKETPLACE_ID ?? '') ? env.EBAY_MARKETPLACE_ID! : 'EBAY_ES';
    this.#clientId = env.EBAY_CLIENT_ID?.trim() ?? ''; this.#secret = env.EBAY_CLIENT_SECRET?.trim() ?? '';
    this.mode = this.#clientId && this.#secret ? 'ebay-api' : 'synthetic';
    this.#fetch = options.fetch ?? globalThis.fetch; this.#now = options.now ?? Date.now;
  }
  budget(calls = 5): CallBudget { return { remaining: Math.max(0, Math.min(5, Math.floor(calls) || 0)) }; }
  get dailyCalls(): number { this.#resetDay(); return this.#calls; }
  #resetDay() { const day = new Date(this.#now()).toISOString().slice(0, 10); if (day !== this.#day) { this.#day = day; this.#calls = 0; } }
  async #request(path: string, init: RequestInit, budget: CallBudget): Promise<Record<string, unknown>> {
    this.#resetDay();
    if (budget.remaining <= 0 || this.#calls >= 4900 || this.#now() < this.#cooldown) throw new Error('unavailable');
    budget.remaining--; this.#calls++;
    const response = await this.#fetch(`https://${this.env === 'sandbox' ? 'api.sandbox.ebay.com' : 'api.ebay.com'}${path}`, { ...init, redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      if (response.status === 401) this.#token = undefined;
      throw new Error('upstream'); // Never consume/forward eBay error payloads.
    }
    return record(await response.json());
  }
  async #accessToken(budget: CallBudget): Promise<string> {
    if (this.#token && this.#now() < this.#token.until) return this.#token.value;
    if (this.#pendingToken) return this.#pendingToken;
    this.#pendingToken = (async () => {
      const data = await this.#request('/identity/v1/oauth2/token', { method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${this.#clientId}:${this.#secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }).toString() }, budget);
      const token = str(data.access_token), expires = data.expires_in;
      if (!token || typeof expires !== 'number' || !Number.isFinite(expires) || expires <= 0) throw new Error('token');
      this.#token = { value: token, until: this.#now() + Math.max(0, expires * 1000 - Math.min(60000, expires * 100)) };
      return token;
    })();
    try { return await this.#pendingToken; } finally { this.#pendingToken = undefined; }
  }
  async search(line: CartLine, budget = this.budget()): Promise<SearchResult> {
    if (this.mode === 'synthetic') return { offers: [], status: 'manual', reason: 'Sin credenciales; usar catálogo SINTÉTICO' };
    if ([line.gtin,line.brand,line.mpn].some(v => v && /https?:|@|www\./i.test(v))) return { offers: [], status: 'not-queried' };
    const term = commercialSearchTerm(line);
    if (!term) return { offers: [], status: 'not-queried' };
    const params = new URLSearchParams({ limit: '3', filter: 'buyingOptions:{FIXED_PRICE}' });
    params.set(line.gtin && term === line.gtin.replace(/[ -]/g,'') ? 'gtin' : 'q',term);
    const key = params.toString();
    try {
      let cached = this.#cache.get(key);
      if (!cached || cached.until <= this.#now()) {
        // Agotar el presupuesto de una cesta no bloquea la siguiente ni prolonga la pausa.
        if (budget.remaining <= 0 || this.#now() < this.#cooldown) return { offers: [], status: 'error' };
        const token = await this.#accessToken(budget);
        if (budget.remaining <= 0) return { offers: [], status: 'error' };
        const data = await this.#request(`/buy/browse/v1/item_summary/search?${key}`, { method: 'GET', headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': this.marketplaceId, Accept: 'application/json' } }, budget);
        if (!Array.isArray(data.itemSummaries) && data.total !== 0) throw new Error('response');
        const retrievedAt=new Date(this.#now()).toISOString();
        cached = { until:this.#now()+60000,retrievedAt,items:(Array.isArray(data.itemSummaries) ? data.itemSummaries.slice(0,3) : [])
          .map(item => mapEbayItem(item,line,retrievedAt)).filter((item):item is EbayOffer => !!item) };
        // One detail on cache miss, only a concrete eligible candidate, in the
        // same 5-call analysis budget as search and OAuth. Keep summaries on error.
        const candidate=cached.items.find(o => o.match !== 'rejected' && detailKey(o));
        if (candidate && budget.remaining > 0 && this.#calls < 4900 && this.#now() >= this.#cooldown) {
          try {
            const full=await this.#request('/buy/browse/v1/item/'+encodeURIComponent(candidate.productId), { method:'GET',headers:{ Authorization:`Bearer ${token}`,'X-EBAY-C-MARKETPLACE-ID':this.marketplaceId,Accept:'application/json' } },budget);
            const detail=mapEbayDetail(full,candidate,line,new Date(this.#now()).toISOString());
            if (!detail) throw new Error('detail');
            cached.items[cached.items.indexOf(candidate)]=detail;
          } catch { cached.detailError=true; this.#cooldown=this.#now()+60000; }
        }
        // Bound memory; store whitelisted mapped data only, never raw location/address or seller extras.
        if (this.#cache.size >= 200) this.#cache.delete(this.#cache.keys().next().value!);
        this.#cache.set(key, cached);
      }
      return { status: cached.detailError ? 'error' : 'ok', ...(cached.detailError ? { reason:'Detalle eBay no disponible; se conservan candidatos parciales' } : {}), offers: cached.items.map(item => {
        const offer = structuredClone(item) as EbayOffer;
        const match = matchOffer(line, offer); return { ...offer, match: match.level, matchReasons: match.reasons };
      }) };
    } catch {
      this.#cooldown = this.#now() + 60000;
      return { offers: [], status: 'error', reason: 'eBay no disponible o límite alcanzado; resultados incompletos' };
    }
  }
}
