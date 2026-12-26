import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'test', version: '1' });
beforeAll(async () => {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ['--import','tsx','src/index.ts','--extension'],
    env: { TRIMCART_SKIP_LOCAL_ENV: '1', ALICART_PORT: '0', ALIEXPRESS_APP_KEY: '', ALIEXPRESS_APP_SECRET: '', EBAY_CLIENT_ID: '', EBAY_CLIENT_SECRET: '' } }));
});
afterAll(() => client.close());
const call = (name: string, args = {}) => client.callTool({ name, arguments: args });
const product = { title: 'SINTÉTICO Z', brand: 'A', mpn: 'Z', packSize: 1, condition: 'new' };
const offer = { ...product, marketplaceId: 'amazon-es', url: 'https://example.invalid/z', unitPriceCents: 90 };
it('expone trece herramientas con esquema y evidencia C', async () => {
  const { tools } = await client.listTools();
  expect(tools).toHaveLength(13);
  expect(tools.every(t => t.annotations?.readOnlyHint === (t.name !== 'open_aliexpress_review') && t.outputSchema)).toBe(true);
  expect((await call('get_status')).structuredContent).toMatchObject({ fiscalLevel: 'C', marketplaces: expect.arrayContaining([expect.objectContaining({ mode: 'synthetic' })]) });
});
it('reproduce demo_cart con descartes y resumen', async () => {
  const { contents } = await client.readResource({ uri: 'alicart://demo_cart' });
  const resource = contents[0]!;
  if (!('text' in resource)) throw new Error('Recurso sin texto');
  const result = await call('analyze_cart', JSON.parse(resource.text));
  expect(result.content).toContainEqual(expect.objectContaining({ text: expect.stringContaining('Ahorro') }));
  expect(result.structuredContent).toMatchObject({ label: 'SINTÉTICO', offersByLine: { l1: expect.arrayContaining([expect.objectContaining({ match: 'rejected' })]) } });
});
it('no hereda portes de Amazon ni confunde precio ausente con cero', async () => {
  for (const extra of [offer, { ...offer, unitPriceCents: undefined, shippingCents: 0 }]) {
    expect((await call('compare_product', { product, customOffers: [extra] })).structuredContent).toMatchObject({ cheapest: null });
  }
});
it('optimiza cantidades y portes solo con ofertas aportadas', async () => {
  const result = await call('optimize_with_custom_offers', { lines: [{ ...product, quantity: 2, unitPriceCents: 120, shippingCents: 10 }],
    customOffers: [{ ...offer, shippingCents: 20 }] });
  expect(result.structuredContent).toMatchObject({ label: 'MANUAL', result: { original: { totalCents: 250 }, plans: expect.arrayContaining([expect.objectContaining({ totalCents: 200 })]) } });
});
it('rechaza divisas, URL insegura y línea desconocida sin filtrar entrada privada', async () => {
  for (const extra of [{ currency: 'USD' }, { url: 'javascript:void(0)' }, { lineId: 'privado' }]) {
    const result = await call('compare_product', { product, customOffers: [{ ...offer, ...extra }] });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain('privado');
  }
});
it('compatible requiere permiso general y aprobación individual, un pack distinto nunca gana', async () => {
  const base = { title: 'SINTÉTICO Z', packSize: 1, condition: 'new' };
  const alternative = { ...base, url: offer.url, marketplaceId: 'amazon-es', unitPriceCents: 90, shippingCents: 0 };
  for (const [allowCompatible, approved, packSize, wins] of [
    [false,true,1,false], [true,false,1,false], [true,true,1,true], [true,true,2,false],
  ] as const) {
    const result = await call('compare_product', { allowCompatible, product: base, customOffers: [{ ...alternative, approved, packSize }] });
    expect(result.structuredContent).toMatchObject({ cheapest: wins ? { totalCents: 90 } : null });
  }
});
it('filtra alternativas por origen UE, Prime y portes, incluso más allá de tres resultados', async () => {
  const customOffers = [1,2,3,4,5,6].map(n => ({ ...offer, unitPriceCents: n, shipFrom: n === 1 ? 'CN' : 'ES',
    conditions: n === 2 ? ['amazon-prime'] : [], shippingCents: n <= 2 || n === 6 ? 0 : 100 - n }));
  const result = await call('compare_product', { product, customOffers, euOnly: true, asOf: '2026-12-01T12:00:00Z' });
  expect(result.structuredContent).toMatchObject({ cheapest: { totalCents: 6 } });
});

const lines = [{ title: 'SINTÉTICO Z', quantity: 2, variant: { color: 'azul' }, url: 'https://es.aliexpress.com/item/123.html?tracking=remove' }];
const original = { totalCents: 1500, surchargeCents: 300 };
const alternative = { totalCents: 1600, surchargeCents: 0 };
const assisted = (args = {}) => call('assist_aliexpress', { synthetic: true, lines, ...args });
it('el prompt guía al agente y la verificación interrumpe el flujo sin exponer parámetros', async () => {
  const prompt = await client.getPrompt({ name: 'comprar_en_aliexpress', arguments: { lista: 'dos unidades Z' } });
  expect(JSON.stringify(prompt)).toContain('assist_aliexpress');
  const response = await assisted({ blocked: true, original, alternative, originalAgain: original, sameContext: true });
  expect(response.structuredContent).toMatchObject({ step: 'verification', source: 'SINTÉTICO', lines: [{ quantity: 2, variant: { color: 'azul' } }] });
  expect(response.structuredContent).not.toHaveProperty('savingsCents');
  expect(JSON.stringify(response)).not.toContain('tracking');
});
it('solo devuelve enlaces de producto públicos de AliExpress', async () => {
  for (const url of ['https://aliexpress.com.example.org/item/123.html', 'https://es.aliexpress.com/checkout', 'https://user@es.aliexpress.com/item/123.html']) {
    const response = await assisted({ lines: [{ ...lines[0], url }] });
    expect(response.structuredContent).toMatchObject({ step: 'find_items' });
    expect(JSON.stringify(response)).not.toContain(url);
  }
});
it('retoma A/B/A sin atribuir categorías ni sumar dos veces un menor recargo', async () => {
  for (const [step, args] of Object.entries({
    original: {}, alternative: { original }, repeat: { original, alternative },
    confirm: { original, alternative, originalAgain: original },
    unstable: { original, alternative, originalAgain: alternative, sameContext: true },
  })) {
    const result = await assisted(args);
    expect(result.structuredContent).toMatchObject({ step });
    expect(result.structuredContent).not.toHaveProperty('savingsCents');
  }
  const result = await assisted({ original, alternative, originalAgain: original, sameContext: true });
  expect(result.structuredContent).toMatchObject({ step: 'compared', savingsCents: -100, surchargeSavingsCents: 300, groups: 'unknown' });
});
it('la ausencia de recargo no implica cero y un recargo incluido no puede exceder el total', async () => {
  const result = await assisted({ original, alternative: { totalCents: 1400 }, originalAgain: original, sameContext: true });
  expect(result.structuredContent).toMatchObject({ savingsCents: 100 });
  expect(result.structuredContent).not.toHaveProperty('surchargeSavingsCents');
  expect((await assisted({ original: { totalCents: 1, surchargeCents: 2 } })).isError).toBe(true);
});

it('conecta la página local con el MCP, aísla el origen y permite borrar importes', async () => {
  const page = await call('open_aliexpress_review', { title: '</script><img src=x>', lines, synthetic: true });
  const { url, reviewId } = page.structuredContent as { url: string; reviewId: string };
  const read = () => call('get_aliexpress_review', { reviewId });
  const html = await (await fetch(url)).text();
  expect(html).not.toContain('<img src=x>');
  expect(html).not.toContain('tracking=remove');
  expect((await read()).structuredContent).toMatchObject({ step: 'pending' });
  const headers = { 'content-type': 'application/json', origin: new URL(url).origin };
  const body = JSON.stringify({ original, alternative, originalAgain: original, sameContext: true });
  expect((await fetch(url, { method:'POST', headers: { ...headers, origin:'https://example.invalid' }, body })).status).toBe(403);
  expect((await fetch(url, { method:'POST', headers, body:'{}' })).status).toBe(400);
  expect((await fetch(url, { method:'POST', headers, body })).status).toBe(200);
  expect((await read()).structuredContent).toMatchObject({ source: 'SINTÉTICO', step: 'compared', savingsCents: -100, surchargeSavingsCents: 300 });
  expect((await fetch(url, { method:'DELETE', headers })).status).toBe(204);
  expect((await read()).structuredContent).not.toHaveProperty('observed');
});
it('no acepta URLs de búsqueda de otros sitios ni rutas de pago', async () => {
  for (const link of ['https://example.invalid/w/wholesale-abc.html','https://www.aliexpress.com/checkout']) {
    expect((await call('open_aliexpress_review',{ title:'SINTÉTICO', lines:[{ ...lines[0], searchUrls:[link] }] })).isError).toBe(true);
  }
});

it('SINTÉTICO · devuelve únicamente la sustitución ganadora, también desde la extensión', async () => {
  const input = { ...product, lineId:'one', quantity:2, unitPriceCents:200, shippingCents:0 };
  const winner = { ...offer, url:'https://www.amazon.es/dp/SINTETICO1?tag=remove', shippingCents:50 };
  const customOffers = [winner, { ...offer, url:'https://www.amazon.es/dp/SINTETICO2', unitPriceCents:1 },
    { ...winner, unitPriceCents:10, packSize:2, url:'https://www.amazon.es/dp/SINTETICO3' }];
  const expected = { status:'cheaper', totalCents:230, savingsCents:170,
    links:[expect.objectContaining({ url:'https://www.amazon.es/dp/SINTETICO1', quantity:2 })] };
  const direct = await call('analyze_cart', { lines:[input], customOffers });
  expect(direct.structuredContent).toMatchObject({ optimizedCart: expected });
  expect(JSON.stringify(direct.content)).not.toContain('SINTETICO2');
  const current = async () => (await call('get_optimized_cart')).structuredContent as { port: number; cart: unknown };
  const { port } = await current();
  const url = 'http://127.0.0.1:' + port + '/api/analyze';
  const body = JSON.stringify({ demo:false, snapshot:{ lines:[{ ...input, productId:'a', marketplaceId:'aliexpress',
    url:'https://www.aliexpress.com/item/123.html' }] }, customOffers });
  const post = (origin: string, value = body) => fetch(url,{ method:'POST', headers:{ origin,'content-type':'application/json' }, body:value });
  await post('http://localhost:3000');
  expect((await current()).cart).toBeNull();
  const origin = 'chrome-extension://' + 'a'.repeat(32);
  expect((await post(origin)).status).toBe(200);
  expect((await current()).cart).toMatchObject(expected);
  await post(origin,'{}');
  expect((await current()).cart).toBeNull();
});
it('SINTÉTICO · no presenta URLs ficticias ni ganadores sin portes', async () => {
  const demo = await client.readResource({uri:'alicart://demo_cart'});
  const data = demo.contents[0]!;
  if (!('text' in data)) throw Error('sin texto');
  expect((await call('analyze_cart',JSON.parse(data.text))).structuredContent).toMatchObject({optimizedCart:{links:[]}});
  expect((await call('analyze_cart',{lines:[product],customOffers:[offer]})).structuredContent)
    .toMatchObject({optimizedCart:{status:'incomplete',links:[]}});
});
it('expone reglas empíricas de reducción de costes y tasas UE en recurso y prompt', async () => {
  const rulesRes = await client.readResource({ uri: 'alicart://cost_reduction_rules' });
  const text = 'text' in rulesRes.contents[0]! ? rulesRes.contents[0]!.text : '';
  expect(text).toContain('mismo vendedor');
  expect(text).toContain('6,05 €');
  expect(text).toContain('3–7 días');
  const prompt = await client.getPrompt({ name: 'comprar_en_aliexpress', arguments: { lista: '2 ESP32 y 1 BME280' } });
  const promptText = prompt.messages[0]!.content.type === 'text' ? prompt.messages[0]!.content.text : '';
  expect(promptText).toContain('mismo vendedor');
  expect(promptText).toContain('Se desconocen los grupos aduaneros');
  expect(promptText).toContain('sin coste extra');
  expect(text).not.toContain('evita por completo');
  expect(promptText).toContain('euOnly=true');
});

it('SINTÉTICO · sin selección no anuncia un total gratuito ni enlaces ganadores', async () => {
  const response = await call('analyze_cart', { lines: [{ ...product, selected: false }] });
  expect(response.structuredContent).toMatchObject({ optimizedCart: { status: 'incomplete', links: [] } });
  expect(JSON.stringify(response.content)).toContain('Sin productos seleccionados');
});


it('SINTÉTICO · puente de evidencia: solo seleccionados, procedencia, identidad, stock, revisión y limpieza', async () => {
  const state = async () => (await call('get_cart_evidence')).structuredContent as { evidence: unknown };
  const { port } = (await call('get_optimized_cart')).structuredContent as { port: number };
  const base = 'http://127.0.0.1:' + port;
  const origin = 'chrome-extension://' + 'a'.repeat(32);
  const selected = { ...product, lineId: 'original', productId: '1001', marketplaceId: 'aliexpress',
    url: 'https://es.aliexpress.com/item/1001.html?tracking=PRIVATE_TEST', variant: { sku: 'DHT22 MODULE BLACK' },
    quantity: 5, selected: true, unitPriceCents: 144, address: 'PRIVATE_TEST_ADDRESS' };
  const custom = { ...product, productId: '2002', lineId: selected.lineId, marketplaceId: 'aliexpress',
    url: 'https://www.aliexpress.com/item/2002.html?tracking=PRIVATE_TEST', variant: selected.variant, unitPriceCents: 77 };
  const body = JSON.stringify({ demo: false, snapshot: { fingerprint: 'PRIVATE_TEST_FINGERPRINT', lines: [selected,
    { ...selected, lineId: 'unselected', productId: '1003', title: 'PRIVATE_TEST_UNSELECTED', selected: false }] }, customOffers: [custom] });
  const post = (body: string, from = origin, path = '/api/analyze') => fetch(base + path, { method: 'POST', headers: { origin: from, 'content-type': 'application/json' }, body });
  await post('{}', origin, '/api/clear-optimized-cart');
  expect(await state()).toMatchObject({ evidence: null });
  await post(body, 'http://localhost:3000');
  expect(await state()).toMatchObject({ evidence: null });
  expect((await post(body)).status).toBe(200);
  const shared = (await state())?.evidence as { revisionId: string; lines: Array<{ candidates: Array<{ candidateId: string; productId: string }> }> };
  expect(shared).toMatchObject({ fiscalLevel: 'C', lines: [{ original: { lineId: 'original', quantity: 5, packSize: 1, condition: 'new',
    url: 'https://es.aliexpress.com/item/1001.html' }, aliQuery: { attempted: false }, candidates: [{
      productId: '2002', source: 'MANUAL', url: 'https://www.aliexpress.com/item/2002.html', reportedUnitPriceCents: 77, requiresReview: true,
    }] }] });
  expect(shared.lines).toHaveLength(1);
  expect(JSON.stringify(shared)).not.toContain('PRIVATE_TEST');
  const observedAt = new Date().toISOString();
  const reviewed = { productId: '1001', url: 'https://www.aliexpress.com/item/1001.html', quantity: 5, observedAt,
    variant: selected.variant, condition: 'new', packSize: 1, brand: 'A', mpn: 'Z', unitPriceCents: 144 };
  const candidate = { ...reviewed, productId: '2002', url: 'https://es.aliexpress.com/item/2002.html', unitPriceCents: 142, availableQuantity: 12 };
  const review = { revisionId: shared.revisionId, lineId: 'original', candidateId: shared.lines[0]!.candidates[0]!.candidateId,
    market: 'ES-peninsula', original: reviewed, candidate };
  const verified = await call('review_catalog_candidate', review);
  expect(verified.structuredContent).toMatchObject({ status: 'ready-for-quote', match: 'exact', discoverySource: 'MANUAL',
    observationSource: 'AGENTE/USUARIO · APORTADA', candidateUnitPriceCents: 142, reportedStock: 12, totalCents: null, savingsCents: null });
  expect(verified.structuredContent).not.toHaveProperty('observedShippingCents');
  expect((await call('review_catalog_candidate', { ...review, candidate: { ...candidate, availableQuantity: 4 } })).structuredContent).toMatchObject({ status: 'rejected' });
  const { availableQuantity: _, ...withoutStock } = candidate;
  expect((await call('review_catalog_candidate', { ...review, candidate: withoutStock })).structuredContent).toMatchObject({ status: 'pending', savingsCents: null });
  for (const patch of [{ productId: '2003' }, { url: 'https://es.aliexpress.com/item/9999.html' }, { quantity: 4 },
    { variant: { sku: 'DHT11' } }, { packSize: 2 }, { observedAt: '2026-01-01T00:00:00Z' }]) {
    expect((await call('review_catalog_candidate', { ...review, candidate: { ...candidate, ...patch } })).isError).toBe(true);
  }
  expect((await call('review_catalog_candidate', { ...review, original: { ...reviewed, variant: { sku: 'DHT11' } } })).isError).toBe(true);
  expect((await post(body)).status).toBe(200);
  expect((await call('review_catalog_candidate', review)).isError).toBe(true);
  await post('{}', origin, '/api/clear-optimized-cart');
  expect(await state()).toMatchObject({ evidence: null });
});


it('SINTÉTICO · A/B/A vinculada por stdio a candidato, manifiesto y contexto de la revisión', async () => {
  const { port } = (await call('get_optimized_cart')).structuredContent as { port: number };
  const base = 'http://127.0.0.1:' + port;
  const headers = { origin: 'chrome-extension://' + 'a'.repeat(32), 'content-type': 'application/json' };
  const original = { ...product, lineId:'orig', productId:'1001', marketplaceId:'aliexpress', sellerId:'777', quantity:5,
    url:'https://es.aliexpress.com/item/1001.html', variant:{ sku:'Black' }, unitPriceCents:144, selected:true };
  const other = { ...original, lineId:'other', productId:'1003', sellerId:'888', quantity:2,
    url:'https://es.aliexpress.com/item/1003.html', variant:{ sku:'Blue' } };
  const alternative = { ...product, productId:'2002', lineId:'orig', marketplaceId:'aliexpress',
    url:'https://es.aliexpress.com/item/2002.html', variant:original.variant, unitPriceCents:120 };
  const body = JSON.stringify({ demo:false, snapshot:{ market:'ES-peninsula', lines:[original,other] }, customOffers:[alternative] });
  const post = (body: string, path = '/api/analyze') => fetch(base+path,{ method:'POST',headers,body });
  expect((await post(body)).status).toBe(200);
  const current = (await call('get_cart_evidence')).structuredContent as { evidence:{ revisionId:string; sharedAt:string; lines:Array<{ candidates:Array<{ candidateId:string }> }> } };
  const t = Date.now();
  const observedAt = new Date(t).toISOString();
  const obs = { productId:'1001', url:original.url, quantity:5, observedAt, variant:original.variant, packSize:1,
    condition:'new', brand:'A', mpn:'Z', unitPriceCents:144 };
  const review = { revisionId:current.evidence.revisionId, lineId:'orig', candidateId:current.evidence.lines[0]!.candidates[0]!.candidateId,
    market:'ES-peninsula', original:obs, candidate:{ ...obs, productId:'2002', url:alternative.url, unitPriceCents:120, availableQuantity:20 } };
  expect((await call('review_catalog_candidate',review)).structuredContent).toMatchObject({ status:'ready-for-quote' });
  const aLine = { lineId:'orig', productId:'1001', url:original.url, quantity:5, packSize:1, condition:'new', variant:original.variant, sellerId:'777' };
  const otherLine = { ...aLine, lineId:'other', productId:'1003', url:other.url, quantity:2, variant:other.variant, sellerId:'888' };
  const bLine = { ...aLine, productId:'2002', url:alternative.url, sellerId:'999' };
  const quote = { market:'ES-peninsula', currency:'EUR', finalTotalConfirmed:true, lines:[aLine,otherLine], totalCents:2500, importCents:600 };
  const args = { review, synthetic:true, scope:'selected-cart', operatorConfirmsSameContext:true,
    original:{ ...quote, observedAt:new Date(t+1).toISOString() },
    alternative:{ ...quote, observedAt:new Date(t+2).toISOString(), lines:[otherLine,bLine], totalCents:2200, importCents:300 },
    originalAgain:{ ...quote, observedAt:new Date(t+3).toISOString() } };
  // Los tres instantes SINTÉTICOS deben ser distintos y no futuros.
  await new Promise(resolve => setTimeout(resolve,10));
  const evaluate = (input = args) => call('compare_checkout_evidence',input);
  const compared = await evaluate();
  expect(compared.structuredContent).toMatchObject({ status:'compared', source:'SINTÉTICO', scope:'selected-cart', fiscalLevel:'C', groups:'unknown',
    originalTotalCents:2500, alternativeTotalCents:2200, repeatedOriginalTotalCents:2500, differenceCents:300, importDifferenceCents:300 });
  expect((await evaluate({ ...args, scope:'single-line', original:{ ...args.original, lines:[aLine] },
    alternative:{ ...args.alternative, lines:[bLine] }, originalAgain:{ ...args.originalAgain, lines:[aLine] } })).structuredContent).toMatchObject({ scope:'single-line', differenceCents:300 });
  const unstable = await evaluate({ ...args, originalAgain:{ ...args.originalAgain, totalCents:2501 } });
  expect(unstable.structuredContent).toMatchObject({ status:'unstable', differenceCents:null });
  expect(unstable.structuredContent).not.toHaveProperty('importDifferenceCents');
  const { importCents: unused, ...noImport } = args.alternative;
  const missingComponent = await evaluate({ ...args, alternative:noImport as typeof args.alternative });
  expect(missingComponent.structuredContent).toMatchObject({ status:'compared', differenceCents:300 });
  expect(missingComponent.structuredContent).not.toHaveProperty('importDifferenceCents');
  for (const bad of [
    { ...args, operatorConfirmsSameContext:false },
    { ...args, review:{ ...review, candidate:{ ...review.candidate, availableQuantity:4 } } },
    { ...args, alternative:{ ...args.alternative, lines:[bLine] } },
    { ...args, alternative:{ ...args.alternative, lines:[bLine,bLine] } },
    { ...args, alternative:{ ...args.alternative, lines:[bLine,{ ...otherLine, quantity:3 }] } },
    { ...args, alternative:{ ...args.alternative, lines:[{ ...bLine, url:'https://es.aliexpress.com/item/9999.html' },otherLine] } },
    { ...args, alternative:{ ...args.alternative, lines:[{ ...bLine, variant:{ sku:'Red' } },otherLine] } },
    { ...args, originalAgain:{ ...args.originalAgain, observedAt:args.original.observedAt } },
    { ...args, originalAgain:{ ...args.originalAgain, observedAt:'2026-01-01T00:00:00Z' } },
    { ...args, originalAgain:{ ...args.originalAgain, finalTotalConfirmed:false } },
  ]) expect((await call('compare_checkout_evidence',bad)).isError).toBe(true);
  expect((await post(body)).status).toBe(200);
  expect((await evaluate()).isError).toBe(true);
  await post('{}','/api/clear-optimized-cart');
});

it('SINTÉTICO · búsqueda asistida y A/B/A multitienda por pedido completo, ligado a revisión y vendedor',async () => {
  const { port }=(await call('get_optimized_cart')).structuredContent as { port:number };
  const origin='chrome-extension://'+'a'.repeat(32);
  const post=async (body:unknown)=>fetch(`http://127.0.0.1:${port}/api/analyze`,{method:'POST',headers:{ origin,'content-type':'application/json' },body:JSON.stringify(body)});
  const selected={ lineId:'one',productId:'1001',marketplaceId:'aliexpress',title:'SINTÉTICO modelo Z42',brand:'A',mpn:'Z42',quantity:2,
    url:'https://www.aliexpress.com/item/1001.html',sellerId:'777',variant:{ color:'azul' },unitPriceCents:500,packSize:1,condition:'new' };
  const other={ ...selected,lineId:'other',productId:'1002',url:'https://www.aliexpress.com/item/1002.html',sellerId:'888',quantity:1,variant:{color:'negro'} };
  const body={ demo:false,snapshot:{ lines:[selected,other,{...other,lineId:'unselected',selected:false,productId:'1003'},{...other,lineId:'locked',selected:true,locked:true,productId:'1004',url:'https://www.aliexpress.com/item/1004.html'}] },
    constraints:{enabledMarketplaces:['aliexpress','amazon-es','pccomponentes','ebay-es']} };
  expect((await post(body)).status).toBe(200);
  const { evidence }=(await call('get_cart_evidence')).structuredContent as { evidence:{revisionId:string;lines:Array<{original:{lineId:string};externalSearch:unknown[]}>} };
  expect(evidence.lines).toHaveLength(3);
  expect(evidence.lines.find(l=>l.original.lineId==='one')?.externalSearch).toMatchObject([
    {marketplaceId:'amazon-es',query:'A Z42',status:'not-queried'}, {marketplaceId:'pccomponentes',query:'A Z42'}, {marketplaceId:'ebay-es',query:'A Z42'} ]);
  expect(evidence.lines.find(l=>l.original.lineId==='locked')?.externalSearch).toEqual([]);
  const t=Date.now(); const ts=(delta:number)=>new Date(t+delta).toISOString();
  const { lineId,marketplaceId,title,sellerId,...base }=selected;
  const original={...base,observedAt:ts(0)};
  const aLine={ lineId,productId:selected.productId,url:selected.url,quantity:2,packSize:1,condition:'new',variant:selected.variant,sellerId };
  const otherLine={ ...aLine,lineId:'other',productId:other.productId,url:other.url,quantity:other.quantity,variant:other.variant,sellerId:other.sellerId };
  const lockedLine={ ...otherLine,lineId:'locked',productId:'1004',url:'https://www.aliexpress.com/item/1004.html' };
  const q={ market:'ES-peninsula',currency:'EUR',finalTotalConfirmed:true };
  for(const [marketplaceId,productId,url] of [
    ['amazon-es','B012345678','https://www.amazon.es/titulo/dp/B012345678?tag=remove'],
    ['pccomponentes','producto-z42','https://www.pccomponentes.com/producto-z42?tracking=remove'],
    ['ebay-es','123456789012','https://www.ebay.es/itm/titulo/123456789012?tracking=remove'],
  ]) {
    const candidate={ ...original,productId,url,title:'SINTÉTICO alternativa Z42',sellerId:'EXTERNAL-SELLER',unitPriceCents:400,availableQuantity:4 };
    const review={ revisionId:evidence.revisionId,lineId,market:'ES-peninsula',marketplaceId,currency:'EUR',original,candidate,operatorConfirmsConditions:true };
    const result=await call('review_external_candidate',review);
    expect(result.structuredContent).toMatchObject({ status:'ready-for-quote',match:'exact',discoverySource:'AGENTE/USUARIO · BÚSQUEDA PÚBLICA',marketplaceId,totalCents:null,savingsCents:null });
    expect(JSON.stringify(result)).not.toContain('tracking=remove');expect(JSON.stringify(result)).not.toContain('tag=remove');
    expect((await call('review_external_candidate',{...review,candidate:{...candidate,availableQuantity:1}})).structuredContent).toMatchObject({status:'rejected'});
    expect((await call('review_external_candidate',{...review,candidate:{...candidate,packSize:2}})).structuredContent).toMatchObject({status:'rejected'});
    expect((await call('review_external_candidate',{...review,candidate:{...candidate,availableQuantity:undefined}})).structuredContent).toMatchObject({status:'pending'});
    expect((await call('review_external_candidate',{...review,candidate:{...candidate,url:'https://www.evil.example.org/dp/B012345678'}})).isError).toBe(true);
    expect((await call('review_external_candidate',{...review,candidateId:'1'})).isError).toBe(true);
    const bLine={ ...aLine,productId,url,sellerId:candidate.sellerId };
    const args={ review,scope:'selected-cart',synthetic:true,operatorConfirmsSameContext:true,
      original:{...q,lines:[aLine,otherLine,lockedLine],totalCents:2500,observedAt:ts(1)},
      alternativeOrders:[{...q,marketplaceId:'aliexpress',lines:[otherLine,lockedLine],totalCents:1350,observedAt:ts(2)},
        {...q,marketplaceId,lines:[bLine],totalCents:900,observedAt:ts(3)}],
      originalAgain:{...q,lines:[aLine,otherLine,lockedLine],totalCents:2500,observedAt:ts(4)} };
    await new Promise(resolve=>setTimeout(resolve,10));
    const evaluate=(v=args)=>call('compare_multistore_checkout',v);
    expect((await evaluate()).structuredContent).toMatchObject({status:'compared',source:'SINTÉTICO',fiscalLevel:'C',differenceCents:250,alternativeTotalCents:2250,scope:'selected-cart'});
    expect((await evaluate({...args,originalAgain:{...args.originalAgain,totalCents:2501}})).structuredContent).toMatchObject({status:'unstable',differenceCents:null});
    for (const bad of [
      {...args,alternativeOrders:[args.alternativeOrders[1]!] },
      {...args,alternativeOrders:[args.alternativeOrders[0]!,{...args.alternativeOrders[1]!,lines:[{...bLine,sellerId:'DIFFERENT'}]}]},
      {...args,alternativeOrders:[args.alternativeOrders[0]!,{...args.alternativeOrders[1]!,finalTotalConfirmed:false}]},
      {...args,alternativeOrders:[args.alternativeOrders[0]!,{...args.alternativeOrders[1]!,currency:'USD'}]},
      {...args,alternativeOrders:[{...args.alternativeOrders[0]!,lines:[otherLine]},args.alternativeOrders[1]!]},
    ]) expect((await evaluate(bad)).isError).toBe(true);
    const single={...args,scope:'single-line',original:{...args.original,lines:[aLine],totalCents:1200},originalAgain:{...args.originalAgain,lines:[aLine],totalCents:1200},alternativeOrders:[args.alternativeOrders[1]!]};
    expect((await evaluate(single)).structuredContent).toMatchObject({scope:'single-line',differenceCents:300});
  }
  expect((await post({...body,constraints:{enabledMarketplaces:['aliexpress']}})).status).toBe(200);
  const { evidence:next }=(await call('get_cart_evidence')).structuredContent as { evidence:{ revisionId:string;lines:Array<{externalSearch:unknown[]}>} };
  expect(next.revisionId).not.toBe(evidence.revisionId);expect(next.lines.every(l=>l.externalSearch.length===0)).toBe(true);
});
