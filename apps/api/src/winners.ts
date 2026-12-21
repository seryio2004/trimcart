import { offerKey, originalOffer, type CartSnapshot, type OptimizationResult } from '@cp/core';

/** Solo se admite el enlace de campaña de AliExpress o la propia ficha del mismo anuncio. */
export function promotionLink(raw: unknown, productId: string): string | undefined {
  if (typeof raw !== 'string' || raw.length > 2000 || /[\s\\]/.test(raw)) return;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return;
    if (url.hostname === 's.click.aliexpress.com' && /^\/e\/[\w-]+\/?$/.test(url.pathname)) return url.href;
    if (/(^|\.)aliexpress\.com$/.test(url.hostname) && url.pathname === '/item/' + productId + '.html' && url.search)
      return url.href;
  } catch { /* Si el enlace es ilegible se conserva la ficha directa. */ }
  return;
}

export const affiliateNotice = 'TrimCart puede recibir una comisión sin coste extra para ti.';

/** Una ficha introducida manualmente debe poder abrirse sin parámetros privados. */
export function listingUrl(raw: string): string | undefined {
  let u: URL;
  let path: string;
  try { u = new URL(raw); path = decodeURIComponent(u.pathname); } catch { return undefined; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.pathname === '/' ||
    !u.hostname.includes('.') || /(^|\.)(localhost|local|\d+)\.?$/.test(u.hostname) ||
    /\/(cart|shoppingcart|carrito|checkout|confirm|pay|payment|order|orders|login|search|w|s|sch|buscar)(\/|\.|$)/i.test(path)) return undefined;
  if (/(^|\.)aliexpress\.com$/.test(u.hostname) && !/^\/item\/\d+\.html$/.test(u.pathname)) return undefined;
  return u.origin + u.pathname;
}

/** Etiqueta una ficha por su dominio; no identifica ni verifica un anuncio. */
export function marketplaceForUrl(url: URL): string {
  const host = url.hostname.replace(/\.$/, '');
  const domains = [
    ['aliexpress.com', 'aliexpress'], ['amazon.es', 'amazon-es'],
    ['ebay.es', 'ebay-es'], ['pccomponentes.com', 'pccomponentes'],
  ] as const;
  for (const [domain, id] of domains) if (host === domain || host.endsWith('.' + domain)) return id;
  const name = host.replace(/^www\./, '');
  return name.includes('.') && name.length <= 50 ? name : 'other';
}

/** Excluir también los marcadores de demo de las listas de compra. */
export function productLink(raw: string): string | undefined {
  const url = listingUrl(raw);
  if (!url || /(^|\.)(invalid|example\.com|example\.org|example\.net)\.?$/.test(new URL(url).hostname)) return undefined;
  return url;
}

export function winningCart({ snapshot, result, label }: {
  snapshot: CartSnapshot; result: OptimizationResult; label: string;
}) {
  const best = result.plans[0];
  const current = result.original.totalCents;
  const total = best?.status !== 'incomplete' ? best?.totalCents : undefined;
  const savings = total !== undefined && current !== undefined ? current - total : undefined;
  const status = !best?.selections.length || total === undefined ? 'incomplete'
    : current === undefined ? 'no-baseline' : savings! > 0 ? 'cheaper' : 'unchanged';
  const lines = !best || status === 'incomplete' ? [] : best.selections.map(s => {
    const original = snapshot.lines.find(l => l.lineId === s.lineId)!;
    const keep = offerKey(originalOffer(original, snapshot)) === offerKey(s.offer);
    const url = keep || s.offer.match !== 'exact' || status === 'unchanged' ? undefined : productLink(s.offer.url);
    return { lineId: s.lineId, title: s.offer.title, quantity: s.quantity, variant: s.offer.variant,
      marketplaceId: s.offer.marketplaceId, unitPriceCents: s.offer.unitPriceCents,
      action: keep ? 'keep' : 'replace', ...(url ? { url } : {}) };
  });
  return { label, status, capturedAt: snapshot.capturedAt, originalCents: current, totalCents: total,
    savingsCents: savings, coverage: result.original.coverage, lines,
    links: lines.filter(l => l.url).map(l => ({ ...l, url: l.url! })) };
}
