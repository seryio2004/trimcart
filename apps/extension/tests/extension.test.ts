import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALIEXPRESS_SELECTORS, pageKind, selectorsFor } from '../src/adapters/cart-capture';
import { isRequest, toSnapshot } from '../src/shared/messages';

describe('adaptador de carrito', () => {
  it('distingue página de prueba, AliExpress y otras', () => {
    expect(pageKind('http://127.0.0.1:8787/demo/carrito-aliexpress')).toBe('fixture');
    expect(pageKind('https://es.aliexpress.com/p/shoppingcart/index.html')).toBe('aliexpress');
    expect(pageKind('https://aliexpress.com.evil.example/')).toBe('other');
    expect(pageKind('http://es.aliexpress.com/')).toBe('other');
    expect(pageKind(undefined)).toBe('other');
  });
  it('no inventa selectores de AliExpress hasta G0 (modo asistido)', () => {
    expect(ALIEXPRESS_SELECTORS).toBeNull();
    expect(selectorsFor('aliexpress')).toBeNull();
  });
});

describe('mensajería', () => {
  it('acepta solo la forma exacta del mensaje', () => {
    expect(isRequest({ type: 'capture-cart' })).toBe(true);
    expect(isRequest({ type: 'capture-cart', tabId: 3 })).toBe(false);
    expect(isRequest({ type: 'buy' })).toBe(false);
    expect(isRequest(null)).toBe(false);
  });
  it('normaliza la captura: precio ausente sigue ausente, ids duplicados se separan, máximo 50 líneas', () => {
    const raw = { lineId: 'x', productId: 'p', title: 't', url: 'https://example.invalid', quantity: 1, variant: {} };
    const snap = toSnapshot({ kind: 'ok', market: 'ES-peninsula', lines: [raw, { ...raw, unitPriceCents: 100 }, ...Array(60).fill(raw)] }, '2026-11-25T12:00:00Z');
    expect(snap.lines).toHaveLength(50);
    expect(snap.lines[0]!.unitPriceCents).toBeUndefined();
    expect(new Set(snap.lines.map(l => l.lineId)).size).toBe(50);
    expect(snap.lines.every(l => l.marketplaceId === 'aliexpress' && l.selected && !l.locked)).toBe(true);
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
