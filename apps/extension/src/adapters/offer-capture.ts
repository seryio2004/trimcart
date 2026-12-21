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
  if (location.protocol !== 'https:' || location.port || location.pathname === '/' ||
      /\/(checkout|confirm|order|orders|pay|payment|cart|shoppingcart|carrito|login|search|sch|s|w|buscar)(\/|\.|$)/i.test(location.pathname))
    return { kind: 'unsupported' };
  const host = location.hostname.toLowerCase();
  const marketplaceId = host === 'aliexpress.com' || host.endsWith('.aliexpress.com') ? 'aliexpress'
    : host === 'amazon.es' || host.endsWith('.amazon.es') ? 'amazon-es'
    : host === 'ebay.es' || host.endsWith('.ebay.es') ? 'ebay-es'
    : host === 'pccomponentes.com' || host.endsWith('.pccomponentes.com') ? 'pccomponentes'
    : undefined;
  if (!marketplaceId) return { kind: 'unsupported' };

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

  let products = 0;
  const inspectProduct = (node: unknown, depth = 0) => {
    if (depth > 8 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(child => inspectProduct(child, depth + 1)); return; }
    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj['@graph'])) inspectProduct(obj['@graph'], depth + 1);
    const t = obj['@type'];
    const isProduct = t === 'Product' || (Array.isArray(t) && t.includes('Product'));
    if (!isProduct || ++products > 1) return;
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
    // Los precios mínimos de un grupo no identifican una variante concreta.
    const rawOffers = Array.isArray(obj.offers) ? (obj.offers.length === 1 ? obj.offers[0] : undefined) : obj.offers;
    if (rawOffers && typeof rawOffers === 'object') {
      const o = rawOffers as Record<string, unknown>;
      const types = Array.isArray(o['@type']) ? o['@type'] : [o['@type']];
      if (types.some(t => typeof t === 'string' && /(?:^|[\/#:])AggregateOffer$/.test(t)) ||
          /(?:OutOfStock|SoldOut|Discontinued)$/i.test(String(o.availability))) return;
      unitPriceCents = parseEurAmount(o.price, o.priceCurrency);
      if (!condition) condition = parseCondition(o.itemCondition);
      const sd = Array.isArray(o.shippingDetails) ? (o.shippingDetails.length === 1 ? o.shippingDetails[0] : undefined) : o.shippingDetails;
      if (shippingCents === undefined && sd && typeof sd === 'object') {
        const details = sd as Record<string, unknown>;
        const rate = details.shippingRate as Record<string, unknown> | undefined;
        const destination = details.shippingDestination as Record<string, unknown> | undefined;
        // No extrapolar a España tarifas sin destino o para una región/código postal concreto.
        if (rate && (details.doesNotShip === undefined || details.doesNotShip === false) &&
            destination?.addressCountry === 'ES' && Object.keys(destination).every(k => ['@id', '@type', 'addressCountry'].includes(k))) {
          shippingCents = parseEurAmount(rate.value, rate.currency);
        }
      }
    }
  };

  document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
    try { inspectProduct(JSON.parse(script.textContent || '')); } catch { /* ignore malformed JSON-LD */ }
  });

  const meta = (sel: string) => clean(document.querySelector(sel)?.getAttribute('content'), 300);
  if (products > 1) return { kind: 'unsupported' };
  if (!title) title = meta('meta[property="og:title"]') || clean(document.querySelector('h1')?.textContent, 300) || clean(document.title, 300);
  if (!products) {
    const price = meta('meta[property="product:price:amount"]');
    const ogPrice = meta('meta[property="og:price:amount"]');
    if (!price && !ogPrice && meta('meta[property="og:type"]') !== 'product') return { kind: 'unsupported' };
    unitPriceCents = price ? parseEurAmount(price, meta('meta[property="product:price:currency"]'))
      : parseEurAmount(ogPrice, meta('meta[property="og:price:currency"]'));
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
