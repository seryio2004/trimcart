import { it, expect, vi } from 'vitest';
import { AliCatalog } from '../src/aliexpress';
import { analyze } from '../src/comparison';
import { demoSnapshot } from '../src/catalog';
import { winningCart } from '../src/winners';

const env = { ALIEXPRESS_LEGACY_TOP:'enabled', ALIEXPRESS_APP_KEY:'SINTETICO-app', ALIEXPRESS_APP_SECRET:'SINTETICO-secret' };
const item = { product_title:'SINTÉTICO ESP32', product_id:123, target_sale_price:'3.02', target_sale_price_currency:'EUR',
  product_detail_url:'https://www.aliexpress.com/item/123.html?tracking=remove', promotion_link:'https://example.invalid/affiliate' };
const response = () => Response.json({ aliexpress_affiliate_product_query_response:{ resp_result:{resp_code:200,
  result:{products:{ product:[item,{...item,target_sale_price_currency:'USD'},{...item,product_detail_url:'https://fake.invalid/item/123.html'}] }} } } });
const snapshot = demoSnapshot();
snapshot.lines = [snapshot.lines[0]!];
it('SINTÉTICO · consulta mínima firmada, descarta otros dominios y monedas, catálogo sin total comparable', async () => {
  const request = vi.fn<typeof fetch>(async () => response());
  const provider = new AliCatalog(env,request);
  const data = await analyze({snapshot,demo:false},undefined,provider);
  const init = request.mock.calls[0]![1]!;
  const params = init.body as URLSearchParams;
  expect(params.get('sign')).toMatch(/^[A-F0-9]{32}$/);
  expect(params.get('ship_to_country')).toBe('ES');
  expect(params.get('target_currency')).toBe('EUR');
  expect(params.toString()).not.toContain('SINTETICO-secret');
  expect(params.has('quantity')).toBe(false);
  expect(data.offersByLine.l1).toMatchObject([{ unitPriceCents:302, match:'uncertain', url:'https://www.aliexpress.com/item/123.html' }]);
  expect(winningCart(data)).toMatchObject({ status:'incomplete', links:[] });
});
it('SINTÉTICO · sin configuración, demo, solo manual, presupuesto agotado o línea bloqueada no consulta', async () => {
  const request = vi.fn<typeof fetch>(async () => response());
  const provider = new AliCatalog(env,request);
  await analyze({snapshot,demo:false},undefined,new AliCatalog({},request));
  await analyze({snapshot,demo:false},undefined,new AliCatalog({...env, ALIEXPRESS_LEGACY_TOP:''},request));
  await analyze({snapshot,demo:true},undefined,provider);
  await analyze({snapshot,demo:false,manualOnly:true},undefined,provider);
  await analyze({snapshot,demo:false,constraints:{lockedLineIds:['l1']}},undefined,provider);
  await provider.search(snapshot.lines[0]!,{remaining:0});
  expect(request).not.toHaveBeenCalled();
});
it('SINTÉTICO · 429 suspende las consultas y no filtra respuestas',async () => {
  const request = vi.fn<typeof fetch>(async () => new Response('private',{status:429}));
  const provider = new AliCatalog(env,request);
  expect(await provider.search(snapshot.lines[0]!,{remaining:1})).toEqual({status:'error',offers:[]});
  expect(await provider.search(snapshot.lines[0]!,{remaining:1})).toEqual({status:'error',offers:[],skipped:'cooldown'});
  expect(request).toHaveBeenCalledTimes(1);
});
it('SINTÉTICO · pasarela oficial open-platform usa api-sg.aliexpress.com/sync con HMAC-SHA256', async () => {
  const request = vi.fn<typeof fetch>(async () => response());
  const provider = new AliCatalog({ ALIEXPRESS_GATEWAY: 'open-platform', ALIEXPRESS_APP_KEY: 'SINTETICO-app', ALIEXPRESS_APP_SECRET: 'SINTETICO-secret' }, request);
  const res = await provider.search(snapshot.lines[0]!, { remaining: 1 });
  expect(res.status).toBe('ok');
  expect(res.offers).toHaveLength(1);
  expect(request.mock.calls[0]![0]).toBe('https://api-sg.aliexpress.com/sync');
  const params = request.mock.calls[0]![1]!.body as URLSearchParams;
  expect(params.get('sign_method')).toBe('sha256');
  expect(params.get('sign')).toMatch(/^[A-F0-9]{64}$/);
  expect(params.get('ship_to_country')).toBe('ES');
  expect(params.get('target_currency')).toBe('EUR');
});
it('SINTÉTICO · con ALIEXPRESS_AFFILIATE_LINKS=enabled usa promotion_link oficial de AliExpress y tracking_id', async () => {
  const promoItem = { ...item, promotion_link: 'https://s.click.aliexpress.com/e/_SINTETICO123' };
  const request = vi.fn<typeof fetch>(async () => Response.json({
    aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 200, result: { products: { product: [promoItem] } } } },
  }));
  const provider = new AliCatalog({
    ALIEXPRESS_GATEWAY: 'open-platform',
    ALIEXPRESS_APP_KEY: 'SINTETICO-app',
    ALIEXPRESS_APP_SECRET: 'SINTETICO-secret',
    ALIEXPRESS_TRACKING_ID: 'trimcart',
    ALIEXPRESS_AFFILIATE_LINKS: 'enabled',
  }, request);
  const res = await provider.search(snapshot.lines[0]!, { remaining: 1 });
  const params = request.mock.calls[0]![1]!.body as URLSearchParams;
  expect(params.get('tracking_id')).toBe('trimcart');
  expect(res.offers[0]!.url).toBe('https://s.click.aliexpress.com/e/_SINTETICO123');
});

it('SINTÉTICO · conserva la ficha limpia y marca solo la promoción autorizada', async () => {
  const valid = 'https://s.click.aliexpress.com/e/_SINTETICO123';
  const directUrl = 'https://www.aliexpress.com/item/123.html';
  for (const [enabled, promo] of [
    [false, valid], [true, valid], [true, 'https://s.click.aliexpress.com.invalid/e/_SINTETICO'],
    [true, 'https://www.aliexpress.com/checkout'], [true, 'https://www.aliexpress.com/item/999.html?tag=test'],
    [true, 'https://user@s.click.aliexpress.com/e/_SINTETICO'],
  ] as const) {
    const provider = new AliCatalog({ ...env, ALIEXPRESS_TRACKING_ID: 'SINTETICO', ALIEXPRESS_AFFILIATE_LINKS: enabled ? 'enabled' : '' },
      async () => Response.json({ aliexpress_affiliate_product_query_response: { resp_result: {
        resp_code: 200, result: { products: { product: [{ ...item, promotion_link: promo }] } },
      } } }));
    const data = await analyze({ snapshot, demo: false }, undefined, provider);
    const candidate = data.offersByLine.l1![0]!;
    if (enabled && promo === valid) expect(candidate).toMatchObject({ url: valid, affiliate: true, directUrl });
    else {
      expect(candidate.url).toBe(directUrl);
      expect(candidate).not.toHaveProperty('affiliate');
    }
    expect(winningCart(data).links).toEqual([]);
  }
});

it('SINTÉTICO · acorta títulos largos priorizando modelos y conserva referencias explícitas y títulos cortos', async () => {
  const request = vi.fn<typeof fetch>(async () => response());
  const provider = new AliCatalog(env, request);
  const { gtin: _gtin, mpn: _mpn, brand: _brand, ...base } = snapshot.lines[0]!;
  const title = 'Placa de desarrollo con alimentación 3.3V para proyectos de electrónica ESP32-S3 esp32-s3 N16R8';
  const lines = [
    { ...base, title },
    { ...base, title: 'Kit ESP32-S3 3.3V con cable' },
    { ...base, title, brand: 'Marca', mpn: 'ESP32-S3 N16R8' },
    { ...base, title, gtin: '4012345678901' },
  ];
  const budget = { remaining: 5 };
  for (const line of lines) await provider.search(line, budget);
  expect(request.mock.calls.map(([, init]) => (init?.body as URLSearchParams).get('keywords'))).toEqual([
    'ESP32-S3 N16R8 Placa', 'Kit ESP32-S3 3.3V con cable', 'Marca ESP32-S3 N16R8', '4012345678901',
  ]);
  await provider.search({ ...base, title: title + ' https://example.invalid' }, budget);
  expect(budget.remaining).toBe(1);
});

it('SINTÉTICO · una respuesta de proveedor 405 no acredita una búsqueda correcta', async () => {
  const provider = new AliCatalog({ ...env, ALIEXPRESS_GATEWAY: 'open-platform' }, async () =>
    Response.json({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 405 } } }));
  expect(await provider.search(snapshot.lines[0]!, { remaining: 1 })).toEqual({ status: 'error', offers: [] });
});

it('SINTÉTICO · prioriza una línea sin reordenar la cesta ni superar cinco búsquedas', async () => {
  const request = vi.fn<typeof fetch>(async () => response());
  const provider = new AliCatalog(env, request);
  const lines = Array.from({ length: 7 }, (_, i) => ({
    ...snapshot.lines[0]!, lineId: String(i), productId: String(i), gtin: '', mpn: 'Z' + i, locked: i === 1,
  }));
  const result = await analyze({ snapshot: { ...snapshot, lines }, demo: false, priorityLineId: '6' }, undefined, provider);
  expect(request).toHaveBeenCalledTimes(5);
  expect((request.mock.calls[0]![1]!.body as URLSearchParams).get('keywords')).toContain('Z6');
  expect(result.skippedAliLines).toEqual(['5']);
  expect(result.snapshot.lines.map(l => l.lineId)).toEqual(lines.map(l => l.lineId));
});

it('SINTÉTICO · distingue error real, cooldown y no consultada por línea sin relajar el circuito', async () => {
  const request = vi.fn<typeof fetch>(async () =>
    Response.json({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 405 } } }));
  const provider = new AliCatalog({ ...env, ALIEXPRESS_GATEWAY: 'open-platform' }, request);
  const a = snapshot.lines[0]!;
  const lines = [a, { ...a, lineId: 'l2', title: 'Otro modelo', mpn: 'OTHER' },
    { ...a, lineId: 'l3', locked: true }];
  const data = await analyze({ snapshot: { ...snapshot, lines }, demo: false }, undefined, provider);
  expect(request).toHaveBeenCalledTimes(1);
  expect(data.aliQueries).toEqual({ l1: { status: 'error', attempted: true },
    l2: { status: 'not-queried', attempted: false, skipped: 'cooldown' },
    l3: { status: 'not-queried', attempted: false } });
  expect(data.result.original.coverage.aliexpress).toBe('error');
  expect(Object.values(data.offersByLine).flat()).toEqual([]);
  const again = await analyze({snapshot,demo:false}, undefined, provider);
  expect(request).toHaveBeenCalledTimes(1);
  expect(again.aliQueries.l1).toEqual({status:'not-queried',attempted:false,skipped:'cooldown'});
  expect(again.label).not.toContain('AliExpress API');
});

it('SINTÉTICO · conserva cinco consultas como máximo y marca la última omitida', async () => {
  const request = vi.fn<typeof fetch>(async () => response());
  const provider = new AliCatalog(env, request);
  const lines = Array.from({length:6}, (_, i) => ({...snapshot.lines[0]!, lineId:'budget-' + i}));
  const data = await analyze({snapshot:{...snapshot,lines},demo:false}, undefined, provider);
  expect(request).toHaveBeenCalledTimes(5);
  expect(data.aliQueries['budget-0']).toEqual({status:'ok',attempted:true});
  expect(data.aliQueries['budget-5']).toEqual({status:'not-queried',attempted:false,skipped:'budget'});
  expect(data.result.original.coverage.aliexpress).toBe('error');
  expect(data.offersByLine['budget-5']).toEqual([]);
});

it('SINTÉTICO · prioriza modelo de SKU seleccionado sin enviar personalización, texto libre ni referencias inventadas', async () => {
  const request = vi.fn<typeof fetch>(async () => response());
  const provider = new AliCatalog(env, request);
  const { gtin: _gtin, mpn: _mpn, brand: _brand, ...base } = snapshot.lines[0]!;
  const title = 'Placa de sensor digital humedad y temperatura DHT22 AM2302 DHT11/DHT12 para Arduino de alta precisión';
  const queries = [
    { sku: 'DHT22 Module Black' }, { sku: 'DHT22 PRIVATE_NAME' }, { sku: 'DHT22 personalizado' },
    { sku: 'DHT22 example@mail.invalid' }, { sku: 'XYZ123 Black' }, { sku: 'DHT22 Module Black', SKU: 'DHT11' },
  ];
  for (const variant of queries) await provider.search({ ...base, title, variant }, { remaining: 1 });
  const keywords = request.mock.calls.map(([, init]) => (init?.body as URLSearchParams).get('keywords'));
  expect(keywords[0]).toBe('DHT22 Module Black');
  expect(keywords.slice(1).every(q => q === 'DHT22 AM2302 DHT11/DHT12')).toBe(true);
  expect(JSON.stringify(keywords)).not.toMatch(/PRIVATE_NAME|personalizado|mail\.invalid|XYZ123/);
  await provider.search({ ...base, title, variant: { sku: 'DHT22 Module Black' }, brand: 'SINTÉTICO', mpn: 'DHT22-REF' }, { remaining: 1 });
  expect((request.mock.calls.at(-1)?.[1]?.body as URLSearchParams).get('keywords')).toBe('SINTÉTICO DHT22-REF');
});

it('SINTÉTICO · 405 de negocio con mensaje observado se distingue sin contabilizar éxito ni sortear pausa', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json({
    aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 405, resp_msg: 'The result is empty' } },
  }));
  const provider = new AliCatalog(env, request);
  const a = snapshot.lines[0]!;
  const result = await analyze({ snapshot: { ...snapshot, lines: [a, { ...a, lineId: 'other' }] }, demo: false }, undefined, provider);
  expect(request).toHaveBeenCalledTimes(1);
  expect(result.aliQueries).toEqual({ [a.lineId]: { status: 'error', attempted: true, diagnostic: 'provider-empty-response' },
    other: { status: 'not-queried', attempted: false, skipped: 'cooldown' } });
  expect(result.offersByLine[a.lineId]).toEqual([]);
  expect(result.result.original.coverage.aliexpress).toBe('error');
  expect(await provider.search(a, { remaining: 1 })).toEqual({ offers: [], status: 'error', skipped: 'cooldown' });
  expect(request).toHaveBeenCalledTimes(1);
});
