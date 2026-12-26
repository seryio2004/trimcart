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

export interface AliExpressSelectors {
  kind: 'aliexpress';
  container: string;
  list: string;
  empty: string;
  shopGroup: string;
  storeLink: string;
  line: string;
  checkbox: string;
  checkboxChecked: string;
  titleLink: string;
  sku: string;
  price: string;
  quantity: string;
  shipping: string;
  tax: string;
  unavailable: string;
  listEnd: string;
  listCount: string;
  storeSelected: string;
  storeAmounts: string;
  storeRow: string;
  storeLabel: string;
}

/** Contraste con el resumen que muestra la tienda. El código no incluye importes, títulos ni identificadores. */
export interface CaptureCheck {
  storeSelected?: number;
  /** Envío conjunto que muestra la tienda para esta selección. Nunca se reparte entre líneas. */
  storeShippingCents?: number;
  subtotal: 'match' | 'differs' | 'unknown';
  code: string;
}

export type CaptureResult =
  /** unavailable: filas agotadas que la propia tienda retira de la compra. Se cuentan, nunca se omiten en silencio. */
  | { kind: 'ok'; market: string; lines: RawLine[]; unavailable?: number; check?: CaptureCheck }
  | { kind: 'empty' | 'too-large' }
  | { kind: 'unavailable'; unavailable: number }
  /** partial: la lista se carga por páginas al bajar y aún faltan. loaded/total son filas. */
  | { kind: 'incomplete'; issue: 'partial'; loaded: number; total?: number; diagnostic: string }
  | { kind: 'incomplete'; issue?: 'no-rows' | 'quantity'; row?: number; diagnostic?: string }
  | { kind: 'not-a-cart' };

export interface RawLine {
  lineId: string; productId: string; title: string; url: string; quantity: number;
  sellerId?: string; brand?: string; mpn?: string; gtin?: string; unitPriceCents?: number;
  shippingCents?: number; importDutyNotice?: boolean;
  variant: Record<string, string>; selected?: boolean;
}

/** Página de prueba local servida por apps/api (SINTÉTICA). */
export const FIXTURE_SELECTORS: CartSelectors = {
  container: '[data-cp-cart]', line: '[data-cp-line]', title: '[data-cp-title]', variant: '[data-cp-variant]',
  attr: { lineId: 'data-line-id', productId: 'data-product-id', sellerId: 'data-seller-id', brand: 'data-brand', mpn: 'data-mpn',
    gtin: 'data-gtin', priceCents: 'data-price-cents', quantity: 'data-quantity', url: 'data-url' },
};

/**
 * Selectores verificados en sesión real de AliExpress España (es.aliexpress.com/p/shoppingcart/index.html).
 * Acota la lectura a `.cart-list` dentro de `.cart-wrap` para excluir `.cart-recommend` («Seguro que te gusta»).
 */
export const ALIEXPRESS_SELECTORS: AliExpressSelectors = {
  kind: 'aliexpress',
  container: '.cart-wrap',
  list: '.cart-list',
  empty: '.cart-empty-group, .cart-empty-wrap',
  shopGroup: '.group-shop-container',
  storeLink: 'a[href*="/store/"]',
  line: '.cart-product',
  checkbox: '.cart-product-checkbox input[type="checkbox"]',
  checkboxChecked: '.cart-product-checkbox .comet-v2-checkbox-checked',
  titleLink: 'a.cart-product-name-title',
  sku: '.cart-product-sku',
  price: '.cart-product-price-buynow',
  quantity: '.comet-v2-input-number-input',
  shipping: '.cart-product-ship-freight',
  tax: '.cart-product-block-tax',
  // Contrastado con el código público de la página (ae-dida/shoppingcart 1.0.70, 26/12/2026).
  // Un producto agotado usa otro componente: sin casilla, precio, cantidad ni enlace en el título.
  unavailable: '.activity_cart_invalid_product',
  // La lista añade este nodo solo cuando ya no quedan páginas por cargar.
  listEnd: '.fixed-title',
  // «Carrito (13)»: filas de toda la cesta, incluidas las agotadas.
  listCount: '.cart-header-title',
  // «Continuar (11)»: líneas marcadas. Solo se lee, nunca se pulsa.
  storeSelected: '.cart-summary-button',
  storeAmounts: '.cart-summary .cart-summary-item-wrapStyle-content',
  storeRow: '.cart-summary .cart-summary-item-wrapStyle',
  storeLabel: '.cart-summary-item-wrapStyle-label',
};

export type PageKind = 'fixture' | 'aliexpress' | 'other';
export function pageKind(url: string | undefined): PageKind {
  if (!url) return 'other';
  let parsed: URL;
  try { parsed = new URL(url); } catch { return 'other'; }
  if (parsed.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(parsed.hostname) && parsed.pathname.startsWith('/demo/')) return 'fixture';
  if (parsed.protocol === 'https:' && (parsed.hostname === 'aliexpress.com' || parsed.hostname.endsWith('.aliexpress.com'))) return 'aliexpress';
  return 'other';
}

export function selectorsFor(kind: PageKind): CartSelectors | AliExpressSelectors | null {
  return kind === 'fixture' ? FIXTURE_SELECTORS : kind === 'aliexpress' ? ALIEXPRESS_SELECTORS : null;
}

/**
 * Lector autocontenido para la cesta real de AliExpress España.
 * Solo lee filas dentro de `.cart-list`, conserva selección/cantidad/variante/vendedor y solo acepta precios en EUR.
 */
export function captureAliExpressCart(s: AliExpressSelectors): CaptureResult {
  const root = document.querySelector(s.container);
  if (!root) return { kind: 'not-a-cart' };
  const list = root.querySelector(s.list);
  if (!list) return root.querySelector(s.empty) ? { kind: 'empty' } : { kind: 'not-a-cart' };

  const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const cleanUrl = (rawHref: string | null) => {
    try {
      if (!rawHref) throw 0;
      const u = new URL(rawHref, 'https://es.aliexpress.com/');
      if (u.protocol === 'https:' && !u.port && !u.username && !u.password &&
          /(^|\.)aliexpress\.com$/.test(u.hostname) && /^\/item\/\d+(\.html)?$/.test(u.pathname))
        return u.origin + u.pathname;
    } catch { /* No conservar enlaces externos ni parámetros. */ }
    return location.origin + location.pathname;
  };
  const parseEurCents = (raw: string): number | undefined => {
    // Solo un importe explícito. No extraer umbrales, plazos, rangos ni descuentos.
    const match = /^(?:(?:€|EUR)\s*(\d[\d., ]*)|(\d[\d., ]*)\s*(?:€|EUR))$/i.exec(raw);
    if (!match) return undefined;
    const value = (match[1] ?? match[2]!).trim();
    if (value.includes(' ') && !/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(value)) return undefined;
    const token = value.replaceAll(' ', '');
    let eurosStr: string;
    let centsStr: string;
    let m = token.match(/^(\d{1,3}(?:\.\d{3})*|\d+),(\d{1,2})$/);
    if (m) {
      eurosStr = m[1]!.replace(/\./g, '');
      centsStr = m[2]!.padEnd(2, '0');
    } else if ((m = token.match(/^(\d{1,3}(?:,\d{3})*|\d+)\.(\d{1,2})$/))) {
      eurosStr = m[1]!.replace(/,/g, '');
      centsStr = m[2]!.padEnd(2, '0');
    } else if ((m = token.match(/^(\d{1,3}(?:\.\d{3})*|\d+)$/))) {
      eurosStr = m[1]!.replace(/\./g, '');
      centsStr = '00';
    } else {
      return undefined;
    }
    const total = Number(eurosStr) * 100 + Number(centsStr);
    return Number.isSafeInteger(total) && total >= 0 ? total : undefined;
  };

  const parseShipping = (raw: string) => /^(?:gratis|gratuito|free|free shipping)$/i.test(raw) ? 0 : parseEurCents(raw);

  const lines: RawLine[] = [];
  const seen = { price: 0, sku: 0, item: 0, free: 0, paid: 0, other: 0, blank: 0, none: 0 };
  const rows = list.querySelectorAll(s.line);
  let unavailable = 0;
  if (!rows.length) return root.querySelector(s.empty) ? { kind: 'empty' } : { kind: 'incomplete', issue: 'no-rows' };
  // La tienda carga la cesta por páginas. Sin prueba de que está completa, no
  // hay totales: una cesta a medias parecería correcta y más barata.
  const declared = /\((\d{1,4})\)/.exec(text(root.querySelector(s.listCount)))?.[1];
  const total = declared === undefined ? undefined : Number(declared);
  const ended = !!list.querySelector(s.listEnd);
  if (!ended && !(total !== undefined && rows.length >= total))
    return { kind: 'incomplete', issue: 'partial', loaded: rows.length, ...(total !== undefined ? { total } : {}),
      diagnostic: `B01-v2 rows=${rows.length} total=${total ?? 'unknown'} end=0` };
  for (const [index, el] of Array.from(rows).entries()) {
    const titleEl = el.querySelector(s.titleLink);
    const title = text(titleEl).slice(0, 300) || 'Producto sin título';
    const url = cleanUrl(titleEl?.getAttribute('href') ?? null);
    const productMatch = url.match(/\/item\/(\d+)(?:\.html)?/i);
    const productId = productMatch?.[1] ?? `desconocido-${index + 1}`;

    // Una agrupación logística (p. ej. Choice) puede contener tiendas distintas.
    // Prioriza la tienda inequívoca de la propia fila. Solo usa una tienda de
    // cabecera si todas las referencias del grupo son coherentes y la cabecera
    // no pertenece a una fila hermana. Nunca atribuyas el primer enlace del grupo.
    const sellerIds = (links: Element[]) => [...new Set(links.flatMap(link => {
      try {
        // Los enlaces reales omiten el protocolo (//www.aliexpress.com/store/…).
        const u = new URL(link.getAttribute('href') ?? '', 'https://es.aliexpress.com/');
        const id = /^\/store\/(\d+)\/?$/.exec(u.pathname)?.[1];
        return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
          /(^|\.)aliexpress\.com$/.test(u.hostname) && id ? [id] : [];
      } catch { return []; }
    }))];
    const rowStores = sellerIds(Array.from(el.querySelectorAll(s.storeLink)));
    const group = el.closest(s.shopGroup);
    const groupLinks = group ? Array.from(group.querySelectorAll(s.storeLink)) : [];
    const groupStores = sellerIds(groupLinks);
    const headerStores = sellerIds(groupLinks.filter(link => !link.closest(s.line)));
    const sellerId = rowStores.length === 1 ? rowStores[0] :
      rowStores.length === 0 && groupStores.length === 1 && headerStores.length === 1 ?
        headerStores[0] : undefined;

    const skuText = text(el.querySelector(s.sku)).slice(0, 100);
    const variant: Record<string, string> = skuText ? { sku: skuText } : {};

    const qtyEl = el.querySelector(s.quantity) as HTMLInputElement | null;
    const qtyRaw = (qtyEl?.value ?? qtyEl?.getAttribute('value') ?? '').trim();
    const cbEl = el.querySelector(s.checkbox) as HTMLInputElement | null;
    const checkedMarker = Boolean(el.querySelector(s.checkboxChecked));
    const selected = cbEl ? Boolean(cbEl.checked) : checkedMarker;
    if (!/^[1-9]\d{0,2}$/.test(qtyRaw)) {
      // Solo se aparta con prueba positiva: la tienda la marca como no comprable
      // y no hay forma de seleccionarla. Cualquier otra fila ilegible bloquea.
      const flagged = el.matches(s.unavailable);
      if (flagged && !selected && (!cbEl || cbEl.disabled)) { unavailable++; continue; }
      // Only fixed codes, structural counts and flags. No DOM text, IDs, URLs or raw values.
      const state = !qtyEl ? 'missing' : !qtyRaw ? 'empty' : 'invalid';
      const selection = cbEl ? (cbEl.checked ? 'checked' : 'unchecked') : (checkedMarker ? 'marker' : 'unknown');
      const diagnostic = [
        'B01-v2', 'row=' + (index + 1) + '/' + rows.length, 'qty=' + state,
        'controls=' + el.querySelectorAll(s.quantity).length,
        'qtyBox=' + Number(!!qtyEl?.getClientRects().length),
        'rowBox=' + Number(!!el.getClientRects().length),
        'selection=' + selection, 'disabled=' + Number(!!cbEl?.disabled),
        'item=' + Number(!!productMatch), 'price=' + Number(!!el.querySelector(s.price)),
        'sku=' + Number(!!el.querySelector(s.sku)), 'group=' + Number(!!el.closest(s.shopGroup)),
        'nested=' + Number(!!el.parentElement?.closest(s.line)),
        'flagged=' + Number(flagged), 'end=' + Number(ended),
      ].join(' ');
      return { kind: 'incomplete', issue: 'quantity', row: index + 1, diagnostic };
    }
    const quantity = Number(qtyRaw);

    const line: RawLine = {
      lineId: `${productId}-${sellerId ?? 'sin-tienda'}-${index + 1}`,
      productId,
      title,
      url,
      quantity,
      variant,
      selected,
    };
    const priceCents = parseEurCents(text(el.querySelector(s.price)));
    if (priceCents !== undefined) line.unitPriceCents = priceCents;
    // La tienda pone en el mismo bloque dos <span> sin separación: portes y fecha
    // de entrega. Leerlos juntos convertía «Envío gratis» en un coste desconocido.
    const freight = el.querySelector(s.shipping);
    const shipText = text(freight?.firstElementChild ?? freight)
      .replace(/^(?:gastos de env[ií]o|env[ií]o|shipping)(?:\s*:\s*|\s+)/i, '');
    const shipCents = parseShipping(shipText);
    if (shipCents !== undefined) line.shippingCents = shipCents;
    const taxText = text(el.querySelector(s.tax));
    if (taxText && /(?:cargos?\s+de\s+importaci[oó]n|aranceles|import\s+(?:charges?|dut(?:y|ies)))/i.test(taxText)) {
      line.importDutyNotice = true;
    }
    if (sellerId) line.sellerId = sellerId;
    if (priceCents !== undefined) seen.price++;
    if (skuText) seen.sku++;
    if (productMatch) seen.item++;
    seen[line.shippingCents === 0 ? 'free' : line.shippingCents !== undefined ? 'paid' : shipText ? 'other' : freight ? 'blank' : 'none']++;
    lines.push(line);
  }
  if (!lines.length) return { kind: 'unavailable', unavailable };
  if (lines.length > 50) return { kind: 'too-large' };
  const chosen = lines.filter(line => line.selected);
  const button = /\((\d{1,4})\)/.exec(text(document.querySelector(s.storeSelected)))?.[1];
  const storeSelected = button === undefined ? undefined : Number(button);
  // El resumen puede restar descuentos o sumar portes. Que no coincida no prueba un error de lectura.
  const amounts = Array.from(document.querySelectorAll(s.storeAmounts)).map(node => parseEurCents(text(node))).filter(cents => cents !== undefined);
  const sum = chosen.length && chosen.every(line => line.unitPriceCents !== undefined)
    ? chosen.reduce((cents, line) => cents + line.unitPriceCents! * line.quantity, 0) : undefined;
  const subtotal = sum === undefined || !amounts.length ? 'unknown' : amounts.includes(sum) ? 'match' : 'differs';
  // En grupos como Choice la tienda no pone portes en cada fila: los calcula para
  // la selección y los muestra aquí. Solo vale una fila cuya etiqueta sea «Envío»
  // (nunca «Descuento de envío») y si la tienda y el lector cuentan lo mismo.
  const shipRows = Array.from(document.querySelectorAll(s.storeRow)).filter(row =>
    /^(?:(?:(?:gastos|costes?|tarifa) de )?env[ií]o(?: total| estimado)?|(?:total |estimated )?shipping(?: fees?| costs?)?)\s*:?$/i.test(text(row.querySelector(s.storeLabel))));
  const shipTotal = shipRows.length === 1 ? parseShipping(text(shipRows[0]!.querySelector(s.storeAmounts))) : undefined;
  const storeShippingCents = chosen.length && storeSelected === chosen.length ? shipTotal : undefined;
  const code = ['L01-v2', 'rows=' + rows.length, 'total=' + (total ?? 'unknown'), 'end=' + Number(ended), 'lines=' + lines.length,
    'soldout=' + unavailable, 'selected=' + chosen.length, 'store=' + (storeSelected ?? 'unknown'), 'price=' + seen.price,
    'sku=' + seen.sku, 'item=' + seen.item, 'free=' + seen.free, 'paid=' + seen.paid, 'other=' + seen.other, 'blank=' + seen.blank, 'none=' + seen.none,
    'ship=' + (!shipRows.length ? 'none' : shipTotal === undefined ? 'unread' : 'read'), 'subtotal=' + subtotal].join(' ');
  return { kind: 'ok', market: 'ES-peninsula', lines, ...(unavailable ? { unavailable } : {}),
    check: { ...(storeSelected !== undefined ? { storeSelected } : {}), ...(storeShippingCents !== undefined ? { storeShippingCents } : {}), subtotal, code } };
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
