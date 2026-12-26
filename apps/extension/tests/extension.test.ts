import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALIEXPRESS_SELECTORS, captureAliExpressCart, pageKind, selectorsFor } from '../src/adapters/cart-capture';
import { isRequest, toSnapshot } from '../src/shared/messages';

function mockAliExpressDom(opts: {
  hasCartWrap?: boolean;
  hasEmpty?: boolean;
  products?: Array<{
    title: string;
    href: string;
    storeHref?: string;
    rowStoreHref?: string;
    groupRowStoreHrefs?: string[];
    groupHeaderHrefs?: string[];
    sku?: string;
    price?: string;
    qty?: string;
    checked?: boolean;
    shipping?: string;
    tax?: string;
  }>;
}) {
  const makeEl = (text: string, attrs: Record<string, string> = {}, extra: Record<string, unknown> = {}) => ({
    textContent: text,
    getClientRects: () => [{}],
    getAttribute: (name: string) => attrs[name] ?? null,
    ...extra,
  });

  const productNodes = (opts.products ?? []).map(p => {
    const storeLink = (href: string, row: boolean) => makeEl('', { href }, {
      closest: (sel: string) => row && sel === ALIEXPRESS_SELECTORS.line ? {} : null,
    });
    const rowLinks = p.rowStoreHref ? [storeLink(p.rowStoreHref, true)] : [];
    const groupLinks = [
      ...(p.storeHref ? [storeLink(p.storeHref, false)] : []),
      ...(p.groupHeaderHrefs ?? []).map(href => storeLink(href, false)),
      ...(p.groupRowStoreHrefs ?? []).map(href => storeLink(href, true)),
      ...rowLinks,
    ];
    const shopNode = groupLinks.length ? {
      querySelector: (sel: string) => sel === ALIEXPRESS_SELECTORS.storeLink ? groupLinks[0] : null,
      querySelectorAll: (sel: string) => sel === ALIEXPRESS_SELECTORS.storeLink ? groupLinks : [],
    } : null;
    return {
      getClientRects: () => [{}],
      matches: () => false,
      querySelectorAll: (sel: string) => sel === ALIEXPRESS_SELECTORS.storeLink ? rowLinks : [],
      closest: (sel: string) => (sel === ALIEXPRESS_SELECTORS.shopGroup ? shopNode : null),
      querySelector: (sel: string) => {
        if (sel === ALIEXPRESS_SELECTORS.titleLink) return makeEl(p.title, { href: p.href });
        if (sel === ALIEXPRESS_SELECTORS.sku) return p.sku !== undefined ? makeEl(p.sku) : null;
        if (sel === ALIEXPRESS_SELECTORS.price) return p.price !== undefined ? makeEl(p.price) : null;
        if (sel === ALIEXPRESS_SELECTORS.quantity) return p.qty !== undefined ? makeEl('', { value: p.qty }, { value: p.qty }) : null;
        if (sel === ALIEXPRESS_SELECTORS.checkbox) return p.checked !== undefined ? makeEl('', {}, { checked: p.checked }) : null;
        if (sel === ALIEXPRESS_SELECTORS.checkboxChecked) return p.checked ? makeEl('') : null;
        if (sel === ALIEXPRESS_SELECTORS.shipping) return p.shipping !== undefined ? makeEl(p.shipping) : null;
        if (sel === ALIEXPRESS_SELECTORS.tax) return p.tax !== undefined ? makeEl(p.tax) : null;
        return null;
      },
    };
  });

  const listNode = opts.products ? { querySelector: (sel: string) => (sel === ALIEXPRESS_SELECTORS.listEnd ? makeEl('') : null), querySelectorAll: (sel: string) => (sel === ALIEXPRESS_SELECTORS.line ? productNodes : []) } : null;
  const rootNode = opts.hasCartWrap === false
    ? null
    : {
        querySelector: (sel: string) => {
          if (sel === ALIEXPRESS_SELECTORS.list) return listNode;
          if (sel === ALIEXPRESS_SELECTORS.empty) return opts.hasEmpty ? makeEl('') : null;
          return null;
        },
      };

  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { querySelector: (sel: string) => (sel === ALIEXPRESS_SELECTORS.container ? rootNode : null), querySelectorAll: () => [] },
  });
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: { href: 'https://es.aliexpress.com/p/shoppingcart/index.html', origin: 'https://es.aliexpress.com', pathname: '/p/shoppingcart/index.html' },
  });
  return () => {
    Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
    Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLoc });
  };
}

describe('adaptador de carrito', () => {
  it('distingue página de prueba, AliExpress y otras', () => {
    expect(pageKind('http://127.0.0.1:8787/demo/carrito-aliexpress')).toBe('fixture');
    expect(pageKind('https://es.aliexpress.com/p/shoppingcart/index.html')).toBe('aliexpress');
    expect(pageKind('https://aliexpress.com.evil.example/')).toBe('other');
    expect(pageKind('http://es.aliexpress.com/')).toBe('other');
    expect(pageKind(undefined)).toBe('other');
  });
  it('expone selectores verificados de AliExpress España', () => {
    expect(ALIEXPRESS_SELECTORS.container).toBe('.cart-wrap');
    expect(ALIEXPRESS_SELECTORS.list).toBe('.cart-list');
    expect(selectorsFor('aliexpress')).toEqual(ALIEXPRESS_SELECTORS);
  });
  it('lee líneas reales de AliExpress ES: EUR, vendedor, variante, cantidad, selección y URL limpia', () => {
    const restore = mockAliExpressDom({
      products: [
        {
          title: 'Bolsa Filamento 3D',
          href: 'https://www.aliexpress.com/item/1005007334673200.html?mp=1&pdp_npi=secret',
          storeHref: '//www.aliexpress.com/store/4704089',
          sku: '2 hand pump',
          price: '4,09€',
          qty: '2',
          checked: true,
          shipping: 'Gastos de envío: 1,36€',
          tax: 'Precio con IVA incluido | Se aplicarán cargos de importación',
        },
        {
          title: 'Bolsa Vacío USB',
          href: 'https://www.aliexpress.com/item/1005013410896570.html?mp=1',
          storeHref: '//www.aliexpress.com/store/1105388916',
          sku: 'Basic Sets 1',
          price: '1,94€',
          qty: '1',
          checked: false,
          shipping: 'Envío gratis',
        },
      ],
    });
    try {
      const result = captureAliExpressCart(ALIEXPRESS_SELECTORS);
      expect(result.kind).toBe('ok');
      if (result.kind !== 'ok') return;
      expect(result.market).toBe('ES-peninsula');
      expect(result.lines).toHaveLength(2);
      expect(result.lines[0]).toMatchObject({
        productId: '1005007334673200',
        sellerId: '4704089',
        url: 'https://www.aliexpress.com/item/1005007334673200.html',
        unitPriceCents: 409,
        shippingCents: 136,
        importDutyNotice: true,
        quantity: 2,
        selected: true,
        variant: { sku: '2 hand pump' },
      });
      expect(result.lines[1]).toMatchObject({
        productId: '1005013410896570',
        sellerId: '1105388916',
        unitPriceCents: 194,
        shippingCents: 0,
        quantity: 1,
        selected: false,
        variant: { sku: 'Basic Sets 1' },
      });
      expect(result.lines[1]!.importDutyNotice).toBeUndefined();
    } finally {
      restore();
    }
  });
  it('no atribuye a toda una agrupación logística la primera tienda de otra fila', () => {
    const row = { title: 'SINTÉTICO', href: 'https://es.aliexpress.com/item/123.html', qty: '1', checked: true };
    const a = 'https://www.aliexpress.com/store/111';
    const b = 'https://www.aliexpress.com/store/222';
    const restore = mockAliExpressDom({ products: [
      { ...row, rowStoreHref: a, groupRowStoreHrefs: [a, b] },
      { ...row, rowStoreHref: b, groupRowStoreHrefs: [a, b] },
      { ...row, groupRowStoreHrefs: [a, b] },
      { ...row, groupRowStoreHrefs: [a] },
      { ...row, groupHeaderHrefs: [a], groupRowStoreHrefs: [a] },
      { ...row, groupHeaderHrefs: [a], groupRowStoreHrefs: [b] },
      { ...row, rowStoreHref: 'https://example.invalid/store/333', groupRowStoreHrefs: [a] },
    ] });
    try {
      const result = captureAliExpressCart(ALIEXPRESS_SELECTORS);
      if (result.kind !== 'ok') throw Error(result.kind);
      expect(result.lines.map(l => l.sellerId)).toEqual(['111', '222', undefined, undefined, '111', undefined, undefined]);
    } finally { restore(); }
  });

  it('no interpreta USD u otras divisas como euros (precio ausente)', () => {
    const restore = mockAliExpressDom({
      products: [
        { title: 'Producto USD', href: 'https://es.aliexpress.com/item/1005000000000001.html', price: 'US $11.36', qty: '1', checked: true },
        { title: 'Producto sin precio', href: 'https://es.aliexpress.com/item/1005000000000002.html', price: '', qty: '1', checked: true },
      ],
    });
    try {
      const result = captureAliExpressCart(ALIEXPRESS_SELECTORS);
      expect(result.kind).toBe('ok');
      if (result.kind !== 'ok') return;
      expect(result.lines[0]!.unitPriceCents).toBeUndefined();
      expect(result.lines[1]!.unitPriceCents).toBeUndefined();
    } finally {
      restore();
    }
  });
  it('detecta cesta vacía y página que no es cesta', () => {
    const restoreEmpty = mockAliExpressDom({ hasCartWrap: true, hasEmpty: true });
    try {
      expect(captureAliExpressCart(ALIEXPRESS_SELECTORS)).toEqual({ kind: 'empty' });
    } finally {
      restoreEmpty();
    }
    const restoreOther = mockAliExpressDom({ hasCartWrap: false });
    try {
      expect(captureAliExpressCart(ALIEXPRESS_SELECTORS)).toEqual({ kind: 'not-a-cart' });
    } finally {
      restoreOther();
    }
  });
});

describe('mensajería', () => {
  it('acepta solo la forma exacta del mensaje', () => {
    expect(isRequest({ type: 'capture-cart' })).toBe(true);
    expect(isRequest({ type: 'capture-offer' })).toBe(true);
    expect(isRequest({ type: 'capture-cart', tabId: 3 })).toBe(false);
    expect(isRequest({ type: 'buy' })).toBe(false);
    expect(isRequest(null)).toBe(false);
  });
  it('normaliza la captura: precio ausente sigue ausente, ids duplicados se separan, máximo 50 líneas y respeta selected', () => {
    const raw = { lineId: 'x', productId: 'p', title: 't', url: 'https://example.invalid', quantity: 1, variant: {} };
    const snap = toSnapshot({
      kind: 'ok',
      market: 'ES-peninsula',
      lines: [raw, { ...raw, unitPriceCents: 100, selected: false }, ...Array(60).fill(raw)],
    }, '2026-11-25T12:00:00Z');
    expect(snap.lines).toHaveLength(50);
    expect(snap.lines[0]!.unitPriceCents).toBeUndefined();
    expect(snap.lines[0]!.selected).toBe(true);
    expect(snap.lines[1]!.selected).toBe(false);
    expect(new Set(snap.lines.map(l => l.lineId)).size).toBe(50);
    expect(snap.lines.every(l => l.marketplaceId === 'aliexpress' && !l.locked)).toBe(true);
  });
});

describe('manifest MV3', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'));
  it('usa solo permisos mínimos', () => {
    expect([...manifest.permissions].sort()).toEqual(['activeTab', 'scripting', 'sidePanel', 'storage']);
    expect(manifest.host_permissions).toBeUndefined();
    expect(JSON.stringify(manifest)).not.toMatch(/<all_urls>|cookies|debugger|unsafe-eval/);
  });
});

describe('SINTÉTICO · límites del carrito visible', () => {
  const product = { title: 'SINTÉTICO Z', qty: '1', href: 'https://es.aliexpress.com/item/123.html', checked: true };
  it('no cobra umbrales de portes ni confunde precios promocionales con un importe único', () => {
    const restore = mockAliExpressDom({ products: [
      { ...product, price: 'EUR 1 234,50', shipping: 'Envío gratis a partir de 10 €' },
      { ...product, price: '2,50 € – 5,00 €', shipping: 'Envío gratis con Choice' },
      { ...product, price: '-1,00 €', shipping: 'Envío en 3 días · 1,20 €' },
      { ...product, price: '€0.09', shipping: 'Free shipping' },
      { ...product, price: '1.234,56 EUR', shipping: 'Envío: 0,00 €' },
    ] });
    try {
      const result = captureAliExpressCart(ALIEXPRESS_SELECTORS);
      if (result.kind !== 'ok') throw Error(result.kind);
      expect(result.lines.map(l => [l.unitPriceCents, l.shippingCents])).toEqual([
        [123450, undefined], [undefined, undefined], [undefined, undefined], [9, 0], [123456, 0],
      ]);
    } finally { restore(); }
  });

  it('no inventa unidades ni analiza una cesta truncada o en carga', () => {
    for (const products of [[], [{ ...product, qty: '' }], [{ ...product, qty: '0' }], Array(51).fill(product)]) {
      const restore = mockAliExpressDom({ products });
      try {
        expect(captureAliExpressCart(ALIEXPRESS_SELECTORS).kind).toBe(products.length > 50 ? 'too-large' : 'incomplete');
      } finally { restore(); }
    }
  });

  it('cambia la huella al cambiar la variante o el mercado', () => {
    const snap = (sku: string, market: string) => toSnapshot({ kind: 'ok', market, lines: [{
      lineId: '1', productId: '1', title: 'SINTÉTICO', url: product.href, quantity: 1, variant: { sku },
    }] }).fingerprint;
    expect(new Set([snap('A', 'ES'), snap('B', 'ES'), snap('A', 'FR')]).size).toBe(3);
  });
});
