/**
 * Lector autocontenido de una ficha de producto en la pestaña activa (activeTab bajo clic del usuario).
 * Solo lee metadatos públicos (JSON-LD schema.org/Product, OpenGraph y título H1).
 * Nunca lee cookies, almacenamiento, formularios, direcciones ni datos de pago.
 */

export interface CapturedOffer {
  marketplaceId: string;
  title: string;
  url: string;
  unitPriceCents?: number;
  shippingCents?: number;
  brand?: string;
  mpn?: string;
  gtin?: string;
  condition?: 'new' | 'used' | 'refurbished';
}

export type OfferCaptureResult =
  | { kind: 'ok'; offer: CapturedOffer }
  | { kind: 'unsupported' };

export function captureProductOffer(): OfferCaptureResult {
  if (location.protocol !== 'https:') return { kind: 'unsupported' };
  const host = location.hostname.toLowerCase();
  const marketplaceId = host === 'aliexpress.com' || host.endsWith('.aliexpress.com') ? 'aliexpress'
    : host === 'amazon.es' || host.endsWith('.amazon.es') ? 'amazon-es'
    : host === 'ebay.es' || host.endsWith('.ebay.es') ? 'ebay-es'
    : host === 'pccomponentes.com' || host.endsWith('.pccomponentes.com') ? 'pccomponentes'
    : host;

  const clean = (v: unknown, max = 300) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const parseEurAmount = (val: unknown, currency: unknown): number | undefined => {
    if (String(currency ?? '').trim().toUpperCase() !== 'EUR') return undefined;
    const raw = String(val ?? '').replace(/\u00a0/g, ' ').trim();
    if (!raw || /[$£¥]/.test(raw)) return undefined;
    const m1 = raw.match(/^(\d{1,3}(?:\.\d{3})*|\d+),(\d{1,2})$/);
    const m2 = !m1 ? raw.match(/^(\d{1,3}(?:,\d{3})*|\d+)\.(\d{1,2})$/) : null;
    const m3 = !m1 && !m2 ? raw.match(/^(\d+)$/) : null;
    const euros = m1 ? Number(m1[1]!.replace(/\./g, '')) : m2 ? Number(m2[1]!.replace(/,/g, '')) : m3 ? Number(m3[1]!) : NaN;
    const cents = m1 ? Number(m1[2]!.padEnd(2, '0')) : m2 ? Number(m2[2]!.padEnd(2, '0')) : m3 ? 0 : NaN;
    const total = euros * 100 + cents;
    return Number.isSafeInteger(total) && total >= 0 ? total : undefined;
  };
  const parseCondition = (v: unknown): CapturedOffer['condition'] => {
    const s = String(v ?? '').toLowerCase();
    if (s.includes('newcondition') || s === 'new') return 'new';
    if (s.includes('refurbishedcondition') || s === 'refurbished') return 'refurbished';
    if (s.includes('usedcondition') || s === 'used') return 'used';
    return undefined;
  };

  let title = '';
  let brand = '';
  let mpn = '';
  let gtin = '';
  let unitPriceCents: number | undefined;
  let shippingCents: number | undefined;
  let condition: CapturedOffer['condition'];

  const inspectProduct = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(inspectProduct); return; }
    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj['@graph'])) inspectProduct(obj['@graph']);
    const t = obj['@type'];
    const isProduct = t === 'Product' || (Array.isArray(t) && t.includes('Product'));
    if (!isProduct) return;
    if (!title) title = clean(obj.name, 300);
    if (!brand) {
      const b = obj.brand;
      brand = typeof b === 'string' ? clean(b, 100) : (b && typeof b === 'object' ? clean((b as Record<string, unknown>).name, 100) : '');
    }
    if (!mpn) mpn = clean(obj.mpn, 100);
    if (!gtin) {
      for (const k of ['gtin13', 'gtin14', 'gtin12', 'gtin8', 'gtin']) {
        const g = clean(obj[k], 20);
        if (/^\d{8,14}$/.test(g)) { gtin = g; break; }
      }
    }
    const rawOffers = Array.isArray(obj.offers) ? obj.offers[0] : obj.offers;
    if (rawOffers && typeof rawOffers === 'object') {
      const o = rawOffers as Record<string, unknown>;
      if (unitPriceCents === undefined) {
        unitPriceCents = parseEurAmount(o.price ?? o.lowPrice, o.priceCurrency);
      }
      if (!condition) condition = parseCondition(o.itemCondition);
      const sd = Array.isArray(o.shippingDetails) ? o.shippingDetails[0] : o.shippingDetails;
      if (shippingCents === undefined && sd && typeof sd === 'object') {
        const rate = (sd as Record<string, unknown>).shippingRate as Record<string, unknown> | undefined;
        if (rate) shippingCents = parseEurAmount(rate.value, rate.currency);
      }
    }
  };

  document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
    try { inspectProduct(JSON.parse(script.textContent || '')); } catch { /* ignore malformed JSON-LD */ }
  });

  const meta = (sel: string) => clean(document.querySelector(sel)?.getAttribute('content'), 300);
  if (!title) title = meta('meta[property="og:title"]') || clean(document.querySelector('h1')?.textContent, 300) || clean(document.title, 300);
  if (unitPriceCents === undefined) {
    unitPriceCents = parseEurAmount(
      meta('meta[property="product:price:amount"]') || meta('meta[property="og:price:amount"]'),
      meta('meta[property="product:price:currency"]') || meta('meta[property="og:price:currency"]'),
    );
  }
  if (!title) return { kind: 'unsupported' };

  const offer: CapturedOffer = { marketplaceId, title, url: `${location.origin}${location.pathname}` };
  if (unitPriceCents !== undefined) offer.unitPriceCents = unitPriceCents;
  if (shippingCents !== undefined) offer.shippingCents = shippingCents;
  if (brand) offer.brand = brand;
  if (mpn) offer.mpn = mpn;
  if (gtin) offer.gtin = gtin;
  if (condition) offer.condition = condition;
  return { kind: 'ok', offer };
}
