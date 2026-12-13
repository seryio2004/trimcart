import { offerKey, originalOffer, type CartSnapshot, type OptimizationResult } from '@cp/core';

/** Solo fichas navegables. No exportar búsquedas, marcadores de demo o páginas de pago. */
export function productLink(raw: string): string | undefined {
  let u: URL;
  try { u = new URL(raw); } catch { return undefined; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.pathname === '/' ||
    /(^|\.)(invalid|localhost|example\.com|example\.org|example\.net)$/.test(u.hostname) ||
    /\/(cart|checkout|pay|payment|order|login|search|w)(\/|\.|$)/i.test(u.pathname)) return undefined;
  if (/(^|\.)aliexpress\.com$/.test(u.hostname) && !/^\/item\/\d+\.html$/.test(u.pathname)) return undefined;
  return u.origin + u.pathname;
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
