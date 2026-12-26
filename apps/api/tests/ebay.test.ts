import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EbayProvider, euroCents, loadEbayEnv, mapEbayItem } from '../src/ebay';
import { analyze, handle, marketplaces } from '../src/app';
import { DEMO_LINES, demoSnapshot } from '../src/catalog';

// All data and credentials here are SINTÉTICO. No test uses real network services.
const env = { EBAY_CLIENT_ID: 'SINTETICO-id', EBAY_CLIENT_SECRET: 'SINTETICO-secret' };
const line = DEMO_LINES[0]!;
const item = { itemId: 'v1|SINTETICO|0', title: 'SINTÉTICO USB cable', itemWebUrl: 'https://www.ebay.es/itm/123?tracking=test',
  price: { value: '12.34', currency: 'EUR' }, condition: 'New', conditionId: '1000',
  seller: { username: 'SINTETICO-seller', feedbackPercentage: '99.5' }, itemLocation: { country: 'DE', postalCode: 'NEVER-COPY' },
  shippingOptions: [{ shippingCost: { value: '2.50', currency: 'EUR' }, maxEstimatedDeliveryDate: '2026-12-01T00:00:00Z' }] };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const mockFetch = () => vi.fn<typeof fetch>().mockImplementation(async url => String(url).includes('/oauth2/')
  ? json({ access_token: 'SINTETICO-token', expires_in: 120 }) : json({ itemSummaries: [item] }));
afterEach(() => vi.restoreAllMocks());

describe('eBay Browse (SINTÉTICO / fetch inyectado)', () => {
  it('OAuth exacto, cabeceras, GTIN y caché; no envía carrito ni datos del comprador', async () => {
    const fetch = mockFetch(); const ebay = new EbayProvider({ env, fetch });
    const input = { ...line, gtin: '1234567890123', quantity: 99, url: 'https://private.invalid', variant: { private: 'NO-SEND' } };
    const first = await ebay.search(input); await ebay.search(input);
    expect(fetch).toHaveBeenCalledTimes(2);
    const [tokenUrl, tokenInit] = fetch.mock.calls[0]!;
    expect(tokenUrl).toBe('https://api.sandbox.ebay.com/identity/v1/oauth2/token');
    expect(tokenInit?.method).toBe('POST');
    expect(new URLSearchParams(String(tokenInit?.body)).get('scope')).toBe('https://api.ebay.com/oauth/api_scope');
    expect(new URLSearchParams(String(tokenInit?.body)).get('grant_type')).toBe('client_credentials');
    expect(tokenInit?.headers).toMatchObject({ Authorization: `Basic ${Buffer.from(`${env.EBAY_CLIENT_ID}:${env.EBAY_CLIENT_SECRET}`).toString('base64')}` });
    const [url, init] = fetch.mock.calls[1]!;
    expect(new URL(String(url)).searchParams.get('gtin')).toBe(input.gtin);
    expect(new URL(String(url)).searchParams.has('q')).toBe(false);
    expect(init?.headers).toMatchObject({ 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_ES', Authorization: 'Bearer SINTETICO-token' });
    expect(JSON.stringify(fetch.mock.calls[1])).not.toMatch(/NO-SEND|private.invalid|quantity|lineId/);
    expect(JSON.stringify(first)).not.toMatch(/SINTETICO-secret|SINTETICO-token|NEVER-COPY/);
  });
  it('renueva token antes de expirar y caduca la caché de búsquedas', async () => {
    let now = Date.UTC(2026, 10, 25); const fetch = mockFetch();
    const ebay = new EbayProvider({ env, fetch, now: () => now });
    await ebay.search(line); now += 61000; await ebay.search(line);
    expect(fetch).toHaveBeenCalledTimes(3); // still-valid token
    now += 61000; await ebay.search(line);
    expect(fetch).toHaveBeenCalledTimes(5); // token renewed
  });
  it('comparte el token entre búsquedas concurrentes', async () => {
    const fetch = mockFetch(); const ebay = new EbayProvider({ env, fetch });
    await Promise.all([ebay.search(line), ebay.search({ ...line, mpn: 'OTHER' })]);
    expect(fetch.mock.calls.filter(([u]) => String(u).includes('oauth2'))).toHaveLength(1);
  });
  it('usa marca + MPN o título normalizado y el entorno de producción', async () => {
    const fetch = mockFetch(); const ebay = new EbayProvider({ env: { ...env, EBAY_ENV: 'production', EBAY_MARKETPLACE_ID: 'EBAY_DE' }, fetch });
    await ebay.search(line); const { brand, mpn, ...withoutIds } = line;
    await ebay.search({ ...withoutIds, title: ' USB   cable! ' });
    expect(String(fetch.mock.calls[1]![0])).toContain('https://api.ebay.com/');
    expect(new URL(String(fetch.mock.calls[1]![0])).searchParams.get('q')).toBe(`${brand} ${mpn}`);
    expect(new URL(String(fetch.mock.calls[2]![0])).searchParams.get('q')).toBe('USB cable');
    expect(fetch.mock.calls[1]![1]?.headers).toMatchObject({ 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_DE' });
  });
  it('mapea solo evidencia documentada; no copia identidad, pack ni variantes de la consulta', () => {
    const offer = mapEbayItem(item, line, '2026-11-25T00:00:00Z')!;
    expect(offer).toMatchObject({ unitPriceCents: 1234, shippingCents: 250, shipFrom: 'DE', sellerId: 'SINTETICO-seller',
      condition: 'new', conditionText: 'New', sellerFeedbackPercentage: 99.5, url: 'https://www.ebay.es/itm/123', variant: {} });
    expect(offer.mpn).toBeUndefined(); expect(offer.gtin).toBeUndefined(); expect(offer.packSize).toBeUndefined(); expect(offer.rating).toBeUndefined();
    expect(offer.match).not.toBe('exact');
  });
  it('precio/envío ausente o no EUR no se convierten en cero; cero explícito sí', () => {
    const { price, shippingOptions, ...missing } = item;
    expect(mapEbayItem(missing, line, '')?.unitPriceCents).toBeUndefined();
    expect(mapEbayItem(missing, line, '')?.shippingCents).toBeUndefined();
    for (const value of ['-1', '1.001', '', 'NaN', '1e2', '9007199254740991']) expect(euroCents({ value, currency: 'EUR' })).toBeUndefined();
    expect(euroCents({ value: '1', currency: 'USD' })).toBeUndefined();
    expect(euroCents({ value: '0.00', currency: 'EUR' })).toBe(0);
    expect(mapEbayItem({ ...item, priceDisplayCondition: 'ONLY_SHOW_ON_REQUEST' }, line, '')?.unitPriceCents).toBeUndefined();
  });
  it.each([429, 500, 401])('HTTP %s: cobertura incompleta, sin reintentos ni filtración del cuerpo', async status => {
    const fetch = mockFetch().mockImplementation(async url => String(url).includes('oauth2') ? json({ access_token: 'SINTETICO-token', expires_in: 120 }) : json({ error: env.EBAY_CLIENT_SECRET }, status));
    const ebay = new EbayProvider({ env, fetch });
    const first = await ebay.search(line); const second = await ebay.search(line);
    expect(first).toMatchObject({ status: 'error', offers: [] }); expect(second.status).toBe('error');
    expect(fetch).toHaveBeenCalledTimes(2); expect(JSON.stringify(first)).not.toContain(env.EBAY_CLIENT_SECRET);
  });
  it('excepción fetch/token inválido no filtra secretos ni registra errores', async () => {
    const log = vi.spyOn(console, 'error');
    for (const fetch of [vi.fn<typeof globalThis.fetch>().mockRejectedValue(new Error(env.EBAY_CLIENT_SECRET)), vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ access_token: env.EBAY_CLIENT_SECRET }))]) {
      const result = await new EbayProvider({ env, fetch }).search(line);
      expect(result.status).toBe('error'); expect(JSON.stringify(result)).not.toContain(env.EBAY_CLIENT_SECRET);
    }
    expect(log).not.toHaveBeenCalled();
  });
  it('presupuesto por análisis máximo 5, incluyendo OAuth; no consulta eBay desactivado', async () => {
    const fetch = mockFetch(); const ebay = new EbayProvider({ env, fetch });
    const snapshot = demoSnapshot(); snapshot.lines = Array.from({ length: 8 }, (_, i) => ({ ...line, lineId: String(i), mpn: `MPN${i}` }));
    const result = await analyze({ snapshot }, ebay);
    expect(fetch).toHaveBeenCalledTimes(5); expect(result.result.original.coverage['ebay-es']).toBe('error');
    fetch.mockClear();
    await analyze({ snapshot, constraints: { enabledMarketplaces: ['aliexpress'] } }, ebay);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('contador diario acota a 4900 y se reinicia al cambiar día UTC', async () => {
    let now = Date.UTC(2026, 10, 25); const fetch = mockFetch(); const ebay = new EbayProvider({ env, fetch, now: () => now });
    for (let i = 0; i < 4900; i++) await ebay.search({ ...line, mpn: String(i) });
    expect(ebay.dailyCalls).toBe(4900); expect(fetch).toHaveBeenCalledTimes(4900);
    now += 86400000; expect(ebay.dailyCalls).toBe(0);
    expect((await ebay.search(line)).status).toBe('ok'); expect(ebay.dailyCalls).toBe(2);
  });
  it('modo real sustituye las ofertas ficticias eBay y mantiene cobertura explícita', async () => {
    const fetch = mockFetch(); const ebay = new EbayProvider({ env, fetch });
    const result = await analyze({ snapshot: demoSnapshot() }, ebay);
    expect(result.label).toContain('eBay Browse API');
    expect(result.result.original.coverage['ebay-es']).toBe('ok');
    for (const offers of Object.values(result.offersByLine)) {
      const external = offers.filter(o => o.marketplaceId === 'ebay-es');
      expect(external).toHaveLength(1);
      expect(external[0]?.productId).toBe(item.itemId);
    }
    expect(JSON.stringify(ebay)).not.toContain(env.EBAY_CLIENT_SECRET);
  });
  it('sin credenciales conserva eBay SINTÉTICO y publica modo/env sin secretos', async () => {
    const fetch = mockFetch(); const ebay = new EbayProvider({ env: {}, fetch });
    expect((await ebay.search(line)).status).toBe('manual');
    const result = await analyze({ snapshot: demoSnapshot() }, ebay);
    expect(result.offersByLine['l1']?.some(o => o.productId === 'ebay-esp8266')).toBe(true);
    expect(marketplaces(ebay).find(m => m.id === 'ebay-es')).toMatchObject({ mode: 'synthetic', env: 'sandbox' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('GET /api/marketplaces publica ebay-api/env sin exponer credenciales', async () => {
    const ebay = new EbayProvider({ env, fetch: mockFetch() });
    const req = { method: 'GET', url: '/api/marketplaces', headers: {} } as IncomingMessage;
    const end = vi.fn();
    const res = { writeHead: vi.fn(), end, setHeader: vi.fn() } as unknown as ServerResponse;
    await handle(req, res, ebay);
    expect(res.writeHead).toHaveBeenCalledWith(200, expect.any(Object));
    const text = String(end.mock.calls[0]![0]);
    expect(text).toContain('ebay-api'); expect(text).toContain('sandbox'); expect(text).not.toContain(env.EBAY_CLIENT_SECRET);
  });
  it('.env opcional, solo claves permitidas y prioridad del entorno; sin interpolación', () => {
    const dir = mkdtempSync(`${tmpdir()}/cp-ebay-`);
    try {
      const path = pathToFileURL(`${dir}/.env`); const target: NodeJS.ProcessEnv = { EBAY_CLIENT_ID: 'existing' };
      loadEbayEnv(target, path);
      writeFileSync(path, 'EBAY_CLIENT_ID=ignored\nEBAY_CLIENT_SECRET="SINTETICO-${NOT_EXPANDED}"\nEBAY_ENV=production # comment\nOTHER=ignored\n');
      loadEbayEnv(target, path);
      expect(target).toEqual({ EBAY_CLIENT_ID: 'existing', EBAY_CLIENT_SECRET: 'SINTETICO-${NOT_EXPANDED}', EBAY_ENV: 'production' });
    } finally { rmSync(dir, { recursive: true }); }
  });
});

it('SINTÉTICO · eBay descarta dominios engañosos, rutas de pago y consultas con URL o correo', async () => {
  for (const itemWebUrl of ['https://ebay.es.invalid/itm/123', 'https://www.ebay.es/checkout', 'https://www.ebay.es:1234/itm/123']) {
    expect(mapEbayItem({ ...item, itemWebUrl }, line, '')).toBeUndefined();
  }
  const fetch = mockFetch();
  const ebay = new EbayProvider({ env, fetch });
  for (const mpn of ['nombre@example.invalid', 'https://example.invalid/']) {
    expect((await ebay.search({ ...line, mpn })).status).toBe('not-queried');
  }
  expect(fetch).not.toHaveBeenCalled();
  expect((await ebay.search(line, ebay.budget(0))).status).toBe('error');
  expect((await ebay.search(line)).status).toBe('ok');
});

it('SINTÉTICO · getItem exacto en Browse dentro del presupuesto; identidad, aspecto y estimaciones sin inventar pack ni total', async () => {
  const summary={ ...item,itemId:'v1|123456789012|987654321012',itemWebUrl:'https://www.ebay.es/itm/123456789012?tracking=remove' };
  const detail={ ...summary,brand:'A',mpn:'MODEL-42',gtin:'4006381333931',localizedAspects:[
    { name:'Color',type:'STRING',value:'azul' },{ name:'Size',type:'STRING',value:'M' },
    { name:'Personalization',type:'STRING',value:'DO-NOT-RETAIN' },{ name:'Material',type:'STRING_ARRAY',value:'[\"a\",\"b\"]' },
    { name:'Length',type:'STRING',value:'1m' },{ name:'Length',type:'STRING',value:'2m' },
    { localizedName:'Voltage',localizedValues:['5V'] }],lotSize:2,
    buyingOptions:['FIXED_PRICE'],estimatedAvailabilities:[{ estimatedAvailabilityStatus:'IN_STOCK',estimatedAvailableQuantity:12 }] };
  const fetch=vi.fn<typeof globalThis.fetch>().mockImplementation(async url => String(url).includes('oauth2') ? json({ access_token:'SINTETICO-token',expires_in:120 })
    : String(url).includes('/item_summary/') ? json({ itemSummaries:[summary] }) : json(detail));
  const provider=new EbayProvider({ env,fetch });
  const budget=provider.budget();
  const input={ ...line,gtin:'4006381333931',variant:{ color:'azul' } };
  const result=await provider.search(input,budget);
  expect(fetch).toHaveBeenCalledTimes(3); expect(budget.remaining).toBe(2);
  expect(fetch.mock.calls[2]![0]).toBe('https://api.sandbox.ebay.com/buy/browse/v1/item/v1%7C123456789012%7C987654321012');
  expect(result).toMatchObject({ status:'ok',offers:[{ detail:'retrieved',gtin:'4006381333931',mpn:'MODEL-42',brand:'A',variant:{ color:'azul',size:'M' },
    reportedLotSize:2,availabilityEstimate:'IN_STOCK',estimatedAvailableQuantity:12 }] });
  expect(result.offers[0]?.variant).toEqual({ color:'azul',size:'M' });
  expect(result.offers[0]).not.toHaveProperty('packSize'); expect(result.offers[0]).not.toHaveProperty('availableQuantity');
  expect(result.offers[0]?.match).not.toBe('exact'); expect(JSON.stringify(result)).not.toContain('DO-NOT-RETAIN');
  await provider.search(input,budget); expect(fetch).toHaveBeenCalledTimes(3);
  const noBudget=provider.budget(1);
  const fresh=await provider.search({ ...input,gtin:'4006381333932' },noBudget);
  expect(noBudget.remaining).toBe(0); expect(fetch).toHaveBeenCalledTimes(4); expect(fresh.offers[0]?.detail).toBeUndefined();
});

it('SINTÉTICO · detalle de variante diferente no se acepta; conserva resumen y pausa tras fallo', async () => {
  const summary={ ...item,itemId:'v1|123456789012|987654321012',itemWebUrl:'https://www.ebay.es/itm/123456789012' };
  const fetch=vi.fn<typeof globalThis.fetch>().mockImplementation(async url => String(url).includes('oauth2') ? json({ access_token:'SINTETICO-token',expires_in:120 })
    : String(url).includes('/item_summary/') ? json({ itemSummaries:[summary] }) : json({ ...summary,itemId:'v1|123456789012|0',buyingOptions:['FIXED_PRICE'],brand:'WRONG' }));
  const provider=new EbayProvider({ env,fetch });
  const result=await provider.search(line);
  expect(result.status).toBe('error'); expect(result.offers[0]?.detail).toBeUndefined(); expect(result.offers[0]?.brand).toBeUndefined();
  expect((await provider.search({ ...line,mpn:'OTHER' })).status).toBe('error'); expect(fetch).toHaveBeenCalledTimes(3);
  expect((await provider.search(line)).status).toBe('error'); expect(fetch).toHaveBeenCalledTimes(3);
});
