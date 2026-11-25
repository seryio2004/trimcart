/**
 * Adaptador de lectura del carrito. Se inyecta con chrome.scripting.executeScript({ func }) tras un gesto del usuario
 * (activeTab), así que `captureCart` debe ser AUTOCONTENIDA: sin imports ni variables externas.
 *
 * Solo lee texto y atributos de las líneas del carrito. Nunca cookies, almacenamiento, formularios, direcciones ni pagos.
 */

export interface CartSelectors {
  container: string;
  line: string;
  title: string;
  variant: string;
  attr: { lineId: string; productId: string; sellerId: string; brand: string; mpn: string; gtin: string; priceCents: string; quantity: string; url: string };
}

export type CaptureResult =
  | { kind: 'ok'; market: string; lines: RawLine[] }
  | { kind: 'empty' }
  | { kind: 'not-a-cart' };

export interface RawLine {
  lineId: string; productId: string; title: string; url: string; quantity: number;
  sellerId?: string; brand?: string; mpn?: string; gtin?: string; unitPriceCents?: number; variant: Record<string, string>;
}

/** Página de prueba local servida por apps/api (SINTÉTICA). */
export const FIXTURE_SELECTORS: CartSelectors = {
  container: '[data-cp-cart]', line: '[data-cp-line]', title: '[data-cp-title]', variant: '[data-cp-variant]',
  attr: { lineId: 'data-line-id', productId: 'data-product-id', sellerId: 'data-seller-id', brand: 'data-brand', mpn: 'data-mpn',
    gtin: 'data-gtin', priceCents: 'data-price-cents', quantity: 'data-quantity', url: 'data-url' },
};

/** PENDIENTE G0: no se inventan selectores de AliExpress. Hasta tener evidencia, el carrito real va en modo asistido. */
export const ALIEXPRESS_SELECTORS: CartSelectors | null = null;

export type PageKind = 'fixture' | 'aliexpress' | 'other';
export function pageKind(url: string | undefined): PageKind {
  if (!url) return 'other';
  let parsed: URL;
  try { parsed = new URL(url); } catch { return 'other'; }
  if (parsed.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(parsed.hostname) && parsed.pathname.startsWith('/demo/')) return 'fixture';
  if (parsed.protocol === 'https:' && (parsed.hostname === 'aliexpress.com' || parsed.hostname.endsWith('.aliexpress.com'))) return 'aliexpress';
  return 'other';
}

export function selectorsFor(kind: PageKind): CartSelectors | null {
  return kind === 'fixture' ? FIXTURE_SELECTORS : kind === 'aliexpress' ? ALIEXPRESS_SELECTORS : null;
}

export function captureCart(s: CartSelectors): CaptureResult {
  const root = document.querySelector(s.container);
  if (!root) return { kind: 'not-a-cart' };
  const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const attr = (el: Element, name: string) => {
    const v = el.getAttribute(name)?.trim();
    return v ? v.slice(0, 500) : undefined;
  };
  const lines: RawLine[] = [];
  root.querySelectorAll(s.line).forEach((el, index) => {
    const variant: Record<string, string> = {};
    const dl = el.querySelector(s.variant);
    if (dl) {
      const terms = dl.querySelectorAll('dt');
      terms.forEach(dt => {
        const dd = dt.nextElementSibling;
        if (dd && dd.tagName === 'DD' && text(dt) && text(dd)) variant[text(dt).slice(0, 100)] = text(dd).slice(0, 100);
      });
    }
    const price = Number(attr(el, s.attr.priceCents));
    const quantity = Number(attr(el, s.attr.quantity) ?? '1');
    const line: RawLine = {
      lineId: attr(el, s.attr.lineId) ?? `linea-${index + 1}`,
      productId: attr(el, s.attr.productId) ?? `desconocido-${index + 1}`,
      title: text(el.querySelector(s.title)).slice(0, 300) || 'Producto sin título',
      url: attr(el, s.attr.url) ?? location.href,
      quantity: Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1,
      variant,
    };
    // Precio ausente o ilegible → undefined (nunca 0).
    if (Number.isSafeInteger(price) && price >= 0) line.unitPriceCents = price;
    for (const key of ['sellerId', 'brand', 'mpn', 'gtin'] as const) {
      const v = attr(el, s.attr[key]);
      if (v) line[key] = v;
    }
    lines.push(line);
  });
  if (!lines.length) return { kind: 'empty' };
  return { kind: 'ok', market: root.getAttribute('data-market') ?? 'ES-peninsula', lines };
}
