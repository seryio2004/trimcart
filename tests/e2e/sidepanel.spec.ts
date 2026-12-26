import { handle } from '../../apps/api/src/app';
import { EbayProvider } from '../../apps/api/src/ebay';
import { ALIEXPRESS_SELECTORS, captureAliExpressCart } from '../../apps/extension/src/adapters/cart-capture';
import { safeCheck } from '../../apps/extension/src/shared/messages';
import { captureProductOffer } from '../../apps/extension/src/adapters/offer-capture';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { resolve, sep, extname } from 'node:path';
import { chromium, test, expect } from '@playwright/test';

const root = resolve(import.meta.dirname, '../..');
const dist = resolve(root, 'apps/extension/dist');
let api: Server;
let apiBase: string;
let panelServer: Server | undefined;
let panelUrl: string;

test.beforeAll(async () => {
  const ebay = new EbayProvider({ env: {} });
  api = createServer((req, res) => void handle(req, res, ebay));
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const bound = api.address();
  if (!bound || typeof bound === 'string') throw new Error('Puerto de prueba no disponible');
  apiBase = 'http://127.0.0.1:' + bound.port;

  // Servir exactamente el build local. file:// bloquea los módulos ES y envía
  // Origin: null a la API; no se relaja CORS ni se carga una extensión real.
  const contentTypes: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
  };
  panelServer = createServer((req, res) => {
    void (async () => {
      try {
        const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
        const file = resolve(dist, `.${pathname}`);
        if (!file.startsWith(`${dist}${sep}`)) {
          res.writeHead(403).end();
          return;
        }
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream' });
        res.end(body);
      } catch {
        res.writeHead(404).end('Archivo no encontrado; ejecuta npm run build -w apps/extension.');
      }
    })();
  });
  panelServer.listen(0, '127.0.0.1');
  await once(panelServer, 'listening');
  const address = panelServer.address();
  if (!address || typeof address === 'string') throw new Error('No se pudo abrir el servidor del panel');
  panelUrl = `http://127.0.0.1:${address.port}/sidepanel.html?demo`;
});

test.afterAll(async () => {
  try {
    if (panelServer?.listening) {
      await new Promise<void>((resolveClose, reject) => {
        panelServer!.close(error => error ? reject(error) : resolveClose());
        panelServer!.closeAllConnections();
      });
    }
  } finally {
    api?.closeAllConnections();
    api?.close();
  }
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(base => localStorage.setItem('settings.v1', JSON.stringify({ apiBase: base, apiEnabled: true })), apiBase);
});

test('demo SINTÉTICA: resumen y propuestas con la API local', async ({ page }) => {
  await page.goto(panelUrl);

  const summary = page.locator('section.summary');
  await expect(summary.getByText('Mejor combinación', { exact: true })).toBeVisible();
  // El título aparece antes de recibir los datos: exigir también un total y
  // la etiqueta final evita dar por válida una demo aún vacía o analizando.
  await expect(summary.locator('.value.strong')).toContainText('€');
  await expect(summary).toContainText('combinaciones evaluadas');
  await expect(summary).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.cards button.card').first()).toBeVisible();
  await expect(page.getByRole('note')).toContainText('SINTÉTICO');
  await expect(page.getByRole('note')).toContainText('Nivel fiscal C · Sin cálculo automático de aranceles');
  await expect(page.getByRole('note')).toBeVisible();
});

test('SINTÉTICO · panel distingue error de catálogo 405, pausa y límite de consultas', async ({ page }) => {
  const demo = await (await page.request.get(apiBase + '/api/demo-cart')).json();
  const response = await page.request.post(apiBase + '/api/analyze', { data: { demo: true, snapshot: demo.snapshot } });
  expect(response.ok()).toBe(true);
  const data = await response.json();
  data.aliQueries = {
    l1: { status:'error', attempted:true, diagnostic:'provider-empty-response' },
    l2: { status:'not-queried', attempted:false, skipped:'cooldown' },
    l3: { status:'not-queried', attempted:false, skipped:'budget' },
  };
  data.skippedAliLines = ['l3'];
  await page.route(apiBase + '/api/analyze', route => route.fulfill({ json: data }));
  await page.goto(panelUrl);
  await expect(page.getByText('The result is empty', { exact: false })).toBeVisible();
  await expect(page.getByText('Hay productos que no se han consultado por pausa temporal', { exact: false })).toBeVisible();
  await expect(page.getByText('AliExpress ha alcanzado el límite de cinco consultas', { exact: false })).toBeVisible();
  await page.getByRole('tab', { name: /Productos/ }).click();
  await expect(page.getByText('Error de catálogo: respuesta vacía no verificada.')).toBeVisible();
  const prioritize = page.getByRole('button', { name: 'AliExpress no consultado · Buscar primero tras la pausa' });
  await expect(prioritize).toBeVisible();
  for (let i=0; i<2; i++) {
    const request = page.waitForRequest(req => req.url() === apiBase + '/api/analyze' && req.method() === 'POST');
    await prioritize.click();
    expect((await request).postDataJSON().priorityLineId).toBe('l2');
    await expect(prioritize).toBeVisible();
  }
});

test('SINTÉTICO · siguiente tanda es explícita, revalida captura y no repite durante pausa', async ({ page }) => {
  const lines = Array.from({ length: 17 }, (_,i) => ({ lineId:`l${i}`, productId:String(1000+i), marketplaceId:'aliexpress',
    title:`SINTÉTICO Modelo ${i}`, url:`https://es.aliexpress.com/item/${1000+i}.html`, quantity:1,
    unitPriceCents:1000, variant:{}, selected:true, locked:false }));
  const snapshot = { lines, fingerprint:'SINTETICO', market:'ES-peninsula', capturedAt:new Date().toISOString() };
  const raw = await page.request.post(apiBase+'/api/analyze',{ data:{ demo:false,snapshot } });
  expect(raw.ok()).toBe(true);
  const response = await raw.json();
  response.label = 'SINTÉTICO';
  await page.clock.install();
  await page.addInitScript(snapshot => {
    Object.assign(window, { chrome: {
      windows: { getCurrent: async () => ({ id:5 }) },
      storage: { session: { get: async()=>({}), onChanged:{ addListener(){},removeListener(){} } } },
      runtime: { id:'SINTETICO', sendMessage: async()=>({ ok:true,source:'aliexpress',snapshot:{ ...snapshot,
        capturedAt:new Date().toISOString(), lines:snapshot.lines.map((l,i)=>i===0 && sessionStorage.getItem('changed') ? {...l,quantity:2}:l),
      } }) },
    } });
  },snapshot);
  const token='12345678-1234-4234-8234-123456789012';
  const expiresAt = new Date(Date.now()+300_000).toISOString();
  let requests=0, clears=0, originalCapture: string | undefined;
  await page.route(apiBase+'/api/clear-optimized-cart',route=>{ clears++; return route.fulfill({ json:{ ok:true } }); });
  await page.route(apiBase+'/api/analyze',route=>{
    const body=route.request().postDataJSON(); requests++;
    if(requests===1) { expect(body.aliBatch).toBe(true); expect(body.aliBatchId).toBeUndefined(); originalCapture=body.snapshot.capturedAt; }
    else { expect(body.aliBatchId).toBe(token); expect(body.snapshot.capturedAt).toBe(originalCapture); }
    const first=requests===1;
    return route.fulfill({ json:{ ...response, aliBatch:{ id:token,expiresAt,total:17,consulted:first?5:7,
      successful:first?5:6,errors:first?0:1,remaining:first?12:10,otherNotQueried:0,requestsThisBatch:first?5:2,
      cooldown:!first,...(!first?{ resumeAfter:new Date(Date.now()+60_000).toISOString() }:{}) } } });
  });
  await page.goto(panelUrl.replace('?demo',''));
  await page.getByRole('button',{name:'Optimizar cesta'}).click();
  await expect(page.getByText('AliExpress · 5 de 17 líneas consultadas')).toBeVisible();
  expect(requests).toBe(1);
  const next=page.getByRole('button',{name:'Buscar siguiente tanda'});
  await next.click();
  await expect(page.getByText('AliExpress · 7 de 17 líneas consultadas')).toBeVisible();
  await expect(next).toBeDisabled();
  expect(requests).toBe(2);
  await page.clock.fastForward(61_000);
  await expect(next).toBeEnabled();
  expect(requests).toBe(2); // El temporizador no envía búsquedas.
  await page.evaluate(()=>sessionStorage.setItem('changed','1'));
  await next.click();
  await expect(page.getByText('No se pudo confirmar la misma cesta')).toBeVisible();
  await expect.poll(()=>clears).toBe(1);
  expect(requests).toBe(2); // Incluso con huella igual, la cantidad distinta impide reusar resultados.
});

test('un presupuesto parcial no se muestra como total de la tienda', async ({ page }) => {
  // Escenario SINTÉTICO: dos vendedores en la misma tienda, solo uno con portes confirmados.
  const snapshot = { lines: [
    { lineId: '1', productId: '1', marketplaceId: 'aliexpress', title: 'SINTÉTICO A',
      unitPriceCents: 1000, shippingCents: 0, quantity: 1, url: 'https://example.invalid/a' },
    { lineId: '2', productId: '2', marketplaceId: 'aliexpress', title: 'SINTÉTICO B',
      unitPriceCents: 2000, quantity: 1, url: 'https://example.invalid/b' },
  ] };
  const response = await page.request.post(apiBase + '/api/analyze', { data: { demo: false, snapshot } });
  expect(response.ok()).toBe(true);
  const data = await response.json();
  expect(data.result.original.status).toBe('incomplete');
  expect(data.result.original.quotes).toHaveLength(1);
  await page.route(apiBase + '/api/analyze', route => route.fulfill({ json: data }));
  await page.goto(panelUrl);
  const store = page.locator('.store-head').filter({ hasText: 'AliExpress' });
  await expect(store).toContainText('Total pendiente');
  await expect(store).not.toContainText('10,00');
  await expect(store).not.toContainText('Envío gratis');
});

test('sin servidor compara y recupera la API en la próxima búsqueda', async ({ page }) => {
  await page.route(apiBase + '/**', route => route.abort());
  await page.goto(panelUrl);
  await expect(page.locator('.summary')).toContainText('combinaciones evaluadas');
  await expect(page.locator('.pill')).toHaveText('Sin servidor');
  await page.getByText('Producto individual', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Producto', exact: true }).fill('BME280');
  await page.getByLabel(/Catálogo SINTÉTICO/).check();
  const search = page.getByRole('button', { name: 'Buscar opción más barata' });
  await search.click();
  await expect(page.locator('.winner')).toContainText('3,80');
  await expect(page.locator('.alternatives')).toContainText('Variante incompatible');
  await page.unroute(apiBase + '/**');
  await search.click();
  await expect(page.locator('.pill')).toHaveText('Conectado');
  await expect(page.locator('.winner')).toContainText('3,80');
});

test('oferta manual solo gana con evidencia y costes completos', async ({ page }) => {
  await page.goto(panelUrl.split('?')[0]!);
  const product = page.locator('.product');
  await product.getByLabel('Producto', { exact: true }).fill('SINTÉTICO Z');
  await product.getByText(/Identificación, variante/).click();
  const identify = async (index: number) => {
    const fields = product.locator('.inputs').nth(index);
    await fields.getByLabel('Marca').fill('MarcaZ');
    await fields.getByLabel('Modelo / MPN').fill('Z1');
    await fields.getByLabel('Unidades por pack').fill('1');
    await fields.getByLabel('Estado').selectOption('new');
  };
  await identify(0);
  await product.getByText(/Añadir oferta manual/).click();
  const manual = product.locator('.manual');
  await manual.getByLabel('URL de la oferta').fill('https://example.org/z?tracking=remove');
  await manual.getByLabel('Título del anuncio').fill('SINTÉTICO Z');
  await identify(1);
  await manual.getByLabel(/Precio unitario/).fill('8,99');
  await manual.getByLabel(/Envío total/).fill('1');
  await manual.getByText('Guardar y recalcular').click();
  await expect(product.locator('.winner')).toContainText('9,99');
  await expect(product.locator('.winner')).toContainText('example.org');
  await expect(product.getByText('Abrir opción')).toHaveAttribute('href','https://example.org/z');
  await manual.getByText('Quitar').click();
  await expect(product.locator('.winner')).toContainText('Sin opción confirmada');
});

test('una ficha de origen Amazon.es no se atribuye a AliExpress', async ({ page }) => {
  await page.goto(panelUrl.split('?')[0]!);
  const product = page.locator('.product');
  await product.getByLabel('Producto', { exact: true }).fill('https://www.amazon.es/dp/B000000000?tracking=remove');
  await product.getByLabel('Nombre o modelo (no leemos la ficha)').fill('SINTÉTICO Z');
  await product.getByText(/Identificación, variante/).click();
  const referenceForm = product.locator(':scope > form');
  await referenceForm.getByLabel(/Precio unitario/).fill('5');
  await product.getByLabel(/Catálogo SINTÉTICO/).check();
  const search = product.getByRole('button', { name: 'Buscar opción más barata' });
  await search.click();
  await expect(product.locator('.winner')).toContainText('Sin opción confirmada');
  await referenceForm.getByLabel(/Envío total/).fill('1');
  await search.click();
  await expect(product.locator('.winner')).toContainText('Amazon.es');
  await expect(product.locator('.winner')).toContainText('6,00');
  await expect(product.getByText('Abrir opción')).toHaveAttribute('href', 'https://www.amazon.es/dp/B000000000');
});

test('URL individual necesita una referencia, la oferta manual detecta la tienda y rechaza variantes contradictorias', async ({ page }) => {
  await page.goto(panelUrl.split('?')[0]!);
  const product = page.locator('.product');
  await product.getByLabel('Producto', { exact: true }).fill('https://www.pccomponentes.com/sensor-demo');
  await product.getByRole('button', { name: 'Buscar opción más barata' }).click();
  await expect(product.locator('.winner')).toHaveCount(0);
  await expect(product.getByLabel(/Nombre o modelo/)).toBeFocused();
  await product.getByLabel(/Nombre o modelo/).fill('Sensor de prueba');
  await product.getByText('Añadir oferta manual').click();
  const manual = product.locator('.manual');
  await manual.getByLabel('URL de la oferta').fill('https://www.ebay.es/itm/1234567890');
  await manual.getByLabel('Título del anuncio').fill('Sensor de prueba');
  await manual.getByLabel('Tienda').selectOption('amazon-es');
  await manual.getByRole('button', { name: 'Guardar y recalcular' }).click();
  await expect(manual.getByText(/La tienda seleccionada no coincide/)).toBeVisible();
  await manual.getByLabel('Tienda').selectOption('');
  await manual.getByLabel('Variante').fill('voltaje=3 V;voltage=5 V');
  await manual.getByRole('button', { name: 'Guardar y recalcular' }).click();
  await expect(manual.getByText('La variante contiene datos contradictorios. Revisa las opciones.')).toBeVisible();
  await expect(manual.locator('.saved')).toHaveCount(0);
  await manual.getByLabel('Variante').fill('voltaje=5 V;voltage=5000 mV');
  await manual.getByRole('button', { name: 'Guardar y recalcular' }).click();
  await expect(manual.locator('.saved')).toContainText('eBay.es');
});

test('MV3 descomprimida arranca sin servidor y recalcula un carrito manual', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, viewport: { width: 360, height: 800 },
    args: ['--disable-extensions-except=' + dist, '--load-extension=' + dist, '--lang=es'],
    env: { ...process.env, LANGUAGE: 'es' },
  });
  try {
    const calls: string[] = [];
    await context.route('http://127.0.0.1:8787/**', route => {
      calls.push(route.request().url());
      return route.abort();
    });
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const page = await context.newPage();
    await page.goto(new URL('/sidepanel.html', worker.url()).href);
    await page.getByRole('button', { name: 'Usar carrito de ejemplo' }).click();
    const total = page.locator('.summary .strong');
    await expect(total).toContainText('€');
    const before = await total.innerText();
    await page.getByRole('tab', { name: /Productos/ }).click();
    const manual = page.locator('.line .manual').first();
    await manual.locator(':scope > summary').click();
    await manual.getByLabel('Tienda').selectOption('amazon-es');
    await manual.getByLabel('URL de la oferta').fill('https://example.invalid/test');
    await manual.getByLabel('Título del anuncio').fill('Placa ESP32-DevKitC V4');
    await manual.getByLabel('Marca').fill('Espressif');
    await manual.getByLabel('Modelo / MPN').fill('ESP32-DEVKITC-32E');
    await manual.getByLabel('Unidades por pack').fill('1');
    await manual.getByLabel('Estado').selectOption('new');
    await manual.getByLabel('Variante').fill('módulo=WROOM-32E');
    await manual.getByLabel(/Precio unitario/).fill('1');
    await manual.getByLabel(/Envío total/).fill('0');
    await manual.getByText('Guardar y recalcular').click();
    await expect(total).not.toHaveText(before);
    await expect(page.locator('.line').first()).toContainText('Amazon.es a 1,00');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('.pill')).toHaveText('Solo navegador');
    await page.getByText('Producto individual', { exact: true }).click();
    await page.getByLabel('Producto', { exact: true }).fill('BME280');
    await page.getByLabel(/Catálogo SINTÉTICO/).check();
    await page.getByRole('button', { name: 'Buscar opción más barata' }).click();
    await expect(page.locator('.winner')).toContainText('3,80');
    await expect(page.locator('.product').getByRole('note')).toContainText('Nivel fiscal C · Sin cálculo automático de aranceles');
    await expect(page.locator('.product').getByRole('note')).toContainText('SINTÉTICO');
    expect(calls).toEqual([]);

    await page.locator('.server-settings summary').click();
    await page.getByLabel('Dirección del servidor local').fill(apiBase);
    const toggle = page.getByLabel('Usar API local o puente MCP');
    const sent = page.waitForResponse(apiBase + '/api/analyze');
    await toggle.check();
    expect((await sent).ok()).toBe(true);
    await expect(page.locator('.pill')).toHaveText('Conectado');
    await page.reload();
    await expect(page.locator('.pill')).toHaveText('Conectado');
    await page.locator('.server-settings summary').click();
    await toggle.uncheck();
    await expect(page.locator('.pill')).toHaveText('Solo navegador');
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), page.getByText('Borrar datos del panel').click()]);
    await expect(page.locator('.pill')).toHaveText('Solo navegador');
    await page.locator('.server-settings summary').click();
    await expect(page.getByLabel('Dirección del servidor local')).toHaveValue('http://127.0.0.1:8787');
    expect(calls).toEqual([]);
  } finally { await context.close(); }
});

test('SINTÉTICO · el aviso del icono optimiza una sola vez sin pedir otra acción', async ({page}) => {
  const snapshot = await (await page.request.get(apiBase + '/api/demo-cart')).json();
  await page.addInitScript(snap => {
    const click = { at:Date.now(), tabId:10 };
    let consumed = false;
    Object.assign(window, { chrome: {
      windows: { getCurrent: async () => ({ id:5 }) },
      tabs: { query: async () => [{ id:10 }] },
      storage: { session: {
        get:async () => consumed ? {} : { 'optimize:5':click },
        remove:async () => { consumed = true; },
        onChanged:{ addListener:()=>{}, removeListener:()=>{} },
      } },
      runtime: { id:'SINTETICO', sendMessage:async () => {
        sessionStorage.setItem('captures', String(Number(sessionStorage.getItem('captures'))+1));
        return {ok:true, source:'fixture', snapshot:snap};
      } },
    } });
  }, snapshot.snapshot);
  await page.goto(panelUrl.split('?')[0]!);
  await expect(page.locator('.direct')).toContainText('Cesta optimizada');
  await expect(page.locator('.summary')).toContainText('3,31');
  await expect(page.locator('.direct a')).toHaveCount(0);
  expect(await page.evaluate(()=>sessionStorage.getItem('captures'))).toBe('1');
});

test('SINTÉTICO · captureAliExpressCart lee DOM real de AliExpress ES e ignora recomendados y USD', async ({ page }) => {
  await page.setContent(`
    <div class="cart-wrap">
      <div class="cart-main">
        <div class="cart-list">
          <div class="group-shop-container">
            <a href="//www.aliexpress.com/store/4704089">JINGLIN 3D Store</a>
            <div class="cart-product activity_cart_product">
              <div class="cart-product-checkbox">
                <label class="comet-v2-checkbox comet-v2-checkbox-checked"><input type="checkbox" checked /></label>
              </div>
              <a class="cart-product-name-title" href="https://www.aliexpress.com/item/1005007334673200.html?mp=1&pdp_npi=test">Bolsa Filamento 3D</a>
              <div class="cart-product-sku">2 hand pump</div>
              <div class="cart-product-price-buynow">4,09€</div>
              <div class="cart-product-block-tax">Precio con IVA incluido | Se aplicarán cargos de importación</div>
              <div class="cart-product-ship-freight">Gastos de envío: 1,36€</div>
              <input type="text" class="comet-v2-input-number-input" value="2" />
            </div>
          </div>
          <div class="group-shop-container">
            <a href="//www.aliexpress.com/store/1105388916">Shop1105388916 Store</a>
            <div class="cart-product activity_cart_product">
              <div class="cart-product-checkbox">
                <label class="comet-v2-checkbox"><input type="checkbox" /></label>
              </div>
              <a class="cart-product-name-title" href="https://www.aliexpress.com/item/1005013410896570.html?mp=1">Bolsa Vacío USB</a>
              <div class="cart-product-sku">Basic Sets 1</div>
              <div class="cart-product-price-buynow">US $11.36</div>
              <input type="text" class="comet-v2-input-number-input" value="1" />
            </div>
          </div>
          <div class="fixed-ceiling"><div class="fixed-title"></div></div>
        </div>
      </div>
    </div>
    <div class="cart-recommend">
      <div class="cart-product">
        <a class="cart-product-name-title" href="https://es.aliexpress.com/item/9999999999.html">Recomendado fuera de cesta</a>
        <div class="cart-product-price-buynow">9,99€</div>
      </div>
    </div>
  `);
  const result = await page.evaluate(captureAliExpressCart, ALIEXPRESS_SELECTORS);
  expect(result.kind).toBe('ok');
  if (result.kind !== 'ok') return;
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
    selected: false,
    quantity: 1,
    variant: { sku: 'Basic Sets 1' },
  });
  expect(result.lines[1]!.unitPriceCents).toBeUndefined();
});

test('SINTÉTICO · captureAliExpressCart distingue tiendas dentro de una agrupación logística y diagnostica cantidades faltantes', async ({ page }) => {
  await page.setContent(`
    <div class="cart-wrap"><div class="cart-list">
      <div class="group-shop-container">
        <div class="cart-product"><a href="//www.aliexpress.com/store/111">Tienda A</a>
          <a class="cart-product-name-title" href="https://es.aliexpress.com/item/1111.html">SINTÉTICO A</a>
          <div class="cart-product-checkbox"><input type="checkbox" checked></div>
          <input class="comet-v2-input-number-input" value="2"></div>
        <div class="cart-product"><a href="//www.aliexpress.com/store/222">Tienda B</a>
          <a class="cart-product-name-title" href="https://es.aliexpress.com/item/2222.html">SINTÉTICO B</a>
          <div class="cart-product-checkbox"><input type="checkbox" checked></div>
          <input class="comet-v2-input-number-input" value="5"></div>
        <div class="cart-product"><a class="cart-product-name-title" href="https://es.aliexpress.com/item/3333.html">SINTÉTICO C</a>
          <div class="cart-product-checkbox"><input type="checkbox"></div>
          <input class="comet-v2-input-number-input" value="1"></div>
      </div>
      <div class="group-shop-container"><a href="//www.aliexpress.com/store/444">Tienda D</a>
        <div class="cart-product"><a class="cart-product-name-title" href="https://es.aliexpress.com/item/4444.html">SINTÉTICO D</a>
          <div class="cart-product-checkbox"><input type="checkbox" checked></div>
          <input class="comet-v2-input-number-input" value="1"></div>
      </div>
      <div class="fixed-ceiling"><div class="fixed-title"></div></div>
    </div></div>`);
  const result = await page.evaluate(captureAliExpressCart, ALIEXPRESS_SELECTORS);
  if (result.kind !== 'ok') throw Error(result.kind);
  expect(result.lines.map(l => [l.sellerId, l.quantity, l.selected])).toEqual([
    ['111', 2, true], ['222', 5, true], [undefined, 1, false], ['444', 1, true],
  ]);
  await page.locator('.comet-v2-input-number-input').nth(1).fill('');
  expect(await page.evaluate(captureAliExpressCart, ALIEXPRESS_SELECTORS)).toMatchObject({ kind: 'incomplete', issue: 'quantity', row: 2,
    diagnostic: expect.stringContaining('row=2/4 qty=empty controls=1') });
});

test('SINTÉTICO · B-01 bloquea la fila 12 sin exponer texto, URL ni cantidad inválida', async ({ page }) => {
  const valid = '<div class="cart-product"><input class="comet-v2-input-number-input" value="2"></div>';
  await page.setContent(`<div class="cart-wrap"><div class="cart-list">${valid.repeat(11)}
    <div class="cart-product"><a class="cart-product-name-title" href="https://es.aliexpress.com/item/999999.html">PRIVADO</a>
    <div class="cart-product-checkbox"><input type="checkbox" disabled></div></div><div class="fixed-ceiling"><div class="fixed-title"></div></div></div></div>`);
  const capture = () => page.evaluate(captureAliExpressCart, ALIEXPRESS_SELECTORS);
  expect(await capture()).toEqual({ kind:'incomplete', issue:'quantity', row:12,
    diagnostic:'B01-v2 row=12/12 qty=missing controls=0 qtyBox=0 rowBox=1 selection=unchecked disabled=1 item=1 price=0 sku=0 group=0 nested=0 flagged=0 end=1' });
  await page.locator('.cart-product').last().evaluate(el => {
    el.insertAdjacentHTML('beforeend','<input class="comet-v2-input-number-input" value="PRIVADO" hidden>');
    el.querySelector('input')!.checked = true;
  });
  expect(await capture()).toEqual({ kind:'incomplete', issue:'quantity', row:12,
    diagnostic:'B01-v2 row=12/12 qty=invalid controls=1 qtyBox=0 rowBox=1 selection=checked disabled=1 item=1 price=0 sku=0 group=0 nested=0 flagged=0 end=1' });
  await page.locator('.cart-product').last().evaluate(el => el.querySelectorAll('input')[1]!.value = '3');
  const recovered = await capture();
  if (recovered.kind !== 'ok') throw Error(recovered.kind);
  expect(recovered.lines).toHaveLength(12);
  expect(recovered.lines[11]).toMatchObject({ quantity:3, selected:true });
});

// Estructura copiada de los componentes públicos de la página (ae-dida/shoppingcart 1.0.70), con datos SINTÉTICOS.
const aliRow = (i: number, checked = false) => `<div class="group-shop-container"><a href="//www.aliexpress.com/store/${100 + i}">Tienda</a>
  <div class="cart-product-wrap-group-new"><div class="cart-product activity_cart_product">
    <div class="cart-product-checkbox"><label class="comet-v2-checkbox"><input type="checkbox" ${checked ? 'checked' : ''}></label></div>
    <div class="cart-product-body"><a href="//es.aliexpress.com/item/${1000 + i}.html"><div class="cart-product-img"></div></a></div>
    <div class="cart-product-info"><div class="cart-product-name-new"><a class="cart-product-name-title" href="//es.aliexpress.com/item/${1000 + i}.html">SINTÉTICO ${i}</a></div>
      <div class="cart-product-price-buynow">1,00€</div><input class="comet-v2-input-number-input" value="${i}"></div></div></div></div>`;
const aliSoldOut = `<div class="cart-product-wrap-group-invalid"><div class="cart-product-wrap-group-new"><div class="cart-product activity_cart_invalid_product">
  <div class="cart-product-body"><div><div class="cart-product-img"></div></div></div>
  <div class="cart-product-info"><div class="cart-product-info-top"><div class="cart-product-name-new"><div class="cart-product-name-title">PRIVADO</div>
    <div class="cart-product-name-ope"><span class="cart-product-name-ope-trashCan"></span></div></div></div>
    <div class="cart-product-tip">Agotado</div><div class="cart-product-block"><div class="cart-product-ship"></div></div></div></div></div></div>`;
const aliCart = (rows: string, { total, end = true }: { total?: number; end?: boolean } = {}) => `<div class="cart-wrap">
  ${total === undefined ? '' : `<div class="cart-header-content"><div class="cart-header-title"><div>Carrito (${total})</div></div></div>`}
  <div class="cart-list">${rows}${end ? '<div class="fixed-ceiling"><div class="fixed-title" style="height:1px"></div></div>' : ''}</div></div>`;
const aliRows = (n: number, checked = 0) => Array.from({ length: n }, (_, i) => aliRow(i + 1, i < checked)).join('');

test('SINTÉTICO · B-01: 11 productos y 2 agotados se leen con cero, uno u once marcados', async ({ page }) => {
  const capture = () => page.evaluate(captureAliExpressCart, ALIEXPRESS_SELECTORS);
  for (const checked of [0, 1, 11]) {
    await page.setContent(aliCart(aliRows(11, checked) + aliSoldOut.repeat(2), { total: 13 }));
    const result = await capture();
    if (result.kind !== 'ok') throw Error(JSON.stringify(result));
    expect(result.unavailable).toBe(2);
    expect(result.lines.map(l => l.quantity)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(result.lines.filter(l => l.selected)).toHaveLength(checked);
    expect(JSON.stringify(result)).not.toContain('PRIVADO');
  }
  await page.setContent(aliCart(aliSoldOut.repeat(2), { total: 2 }));
  expect(await capture()).toEqual({ kind: 'unavailable', unavailable: 2 });
  // Sin la marca de la tienda, o si se puede marcar, una fila ilegible sigue bloqueando.
  await page.setContent(aliCart(aliRows(11) + aliSoldOut.replace('activity_cart_invalid_product', ''), { total: 12 }));
  expect(await capture()).toMatchObject({ kind: 'incomplete', issue: 'quantity', row: 12, diagnostic: expect.stringContaining('flagged=0') });
  await page.setContent(aliCart(aliRows(1) + aliSoldOut.replace('<div class="cart-product-body">', '<div class="cart-product-checkbox"><input type="checkbox"></div><div class="cart-product-body">'), { total: 2 }));
  expect(await capture()).toMatchObject({ kind: 'incomplete', issue: 'quantity', row: 2, diagnostic: expect.stringContaining('flagged=1') });
});

test('SINTÉTICO · B-02: una cesta cargada a medias no se acepta como completa', async ({ page }) => {
  const capture = () => page.evaluate(captureAliExpressCart, ALIEXPRESS_SELECTORS);
  await page.setContent(aliCart(aliRows(10), { total: 13, end: false }));
  expect(await capture()).toEqual({ kind: 'incomplete', issue: 'partial', loaded: 10, total: 13, diagnostic: 'B01-v2 rows=10 total=13 end=0' });
  await page.setContent(aliCart(aliRows(10), { end: false }));
  expect(await capture()).toMatchObject({ kind: 'incomplete', issue: 'partial', loaded: 10 });
  // Basta una de las dos pruebas: el final de la lista o el contador de la tienda.
  await page.setContent(aliCart(aliRows(10), { total: 10, end: false }));
  expect(await capture()).toMatchObject({ kind: 'ok' });
  await page.setContent(aliCart(aliRows(10)));
  expect(await capture()).toMatchObject({ kind: 'ok' });
  // El límite de 50 cuenta productos comprables, no filas agotadas.
  await page.setContent(aliCart(aliRows(50) + aliSoldOut.repeat(3), { total: 53 }));
  expect(await capture()).toMatchObject({ kind: 'ok', unavailable: 3 });
  await page.setContent(aliCart(aliRows(51), { total: 51 }));
  expect(await capture()).toEqual({ kind: 'too-large' });
});

test('SINTÉTICO · portes separados de la fecha de entrega y contraste con el resumen de la tienda', async ({ page }) => {
  const freight = (cost: string, eta = 'Entrega: 4 - 11 ene.') => `<div class="cart-product-ship-freight"><span>${cost}</span><span>${eta}</span></div>`;
  const row = (i: number, ship: string) => aliRow(i, true).replace('<div class="cart-product-price-buynow">', ship + '<div class="cart-product-price-buynow">');
  const summary = (count: number, amount: string) => `<div class="cart-summary"><div class="cart-summary-item-wrapStyle"><div class="cart-summary-item-wrapStyle-label">Subtotal</div>
    <div class="cart-summary-item-wrapStyle-content"><span>${amount}</span></div></div><button class="cart-summary-button">Continuar (${count})</button></div>`;
  const rows = row(1, freight('Envío gratis')) + row(2, freight('Envío: 1,36€')) + row(3, freight('Envío gratis a partir de 10,00€')) + row(4, freight('')) + row(5, '');
  const read = async (tail: string) => {
    await page.setContent(aliCart(rows + aliSoldOut, { total: 6 }) + tail);
    const result = await page.evaluate(captureAliExpressCart, ALIEXPRESS_SELECTORS);
    if (result.kind !== 'ok') throw Error(result.kind);
    return result;
  };
  const ok = await read(summary(5, '15,00€'));
  expect(ok.lines.map(l => l.shippingCents)).toEqual([0, 136, undefined, undefined, undefined]);
  expect(ok.check).toEqual({ storeSelected: 5, subtotal: 'match',
    code: 'L01-v2 rows=6 total=6 end=1 lines=5 soldout=1 selected=5 store=5 price=5 sku=0 item=5 free=1 paid=1 other=1 blank=1 none=1 ship=none subtotal=match' });
  expect(safeCheck(ok.check)).toEqual(ok.check);
  expect(safeCheck({ ...ok.check!, code: ok.check!.code + ' PRIVADO' })).toBeUndefined();
  expect((await read(summary(4, '14,00€'))).check).toMatchObject({ storeSelected: 4, subtotal: 'differs' });
  expect((await read('')).check).toMatchObject({ subtotal: 'unknown', code: expect.stringContaining('store=unknown') });
  // Portes de grupo: solo la fila «Envío» del resumen, y solo si la selección coincide.
  const item = (label: string, amount: string) => `<div class="cart-summary-item-wrapStyle"><div class="cart-summary-item-wrapStyle-label">${label}</div>
    <div class="cart-summary-item-wrapStyle-content"><span>${amount}</span></div></div>`;
  const withRows = (extra: string, count = 5) => summary(count, '15,00€').replace('<button', extra + '<button');
  for (const [extra, count, cents, state] of [
    [item('Envío', '2,72€') + item('Descuento de envío', '1,00€'), 5, 272, 'read'],
    [item('Gastos de envío', 'Gratis'), 5, 0, 'read'],
    [item('Envío', '2,72€'), 4, undefined, 'read'],
    [item('Descuento de envío', '1,00€'), 5, undefined, 'none'],
    [item('Envío', 'Por calcular'), 5, undefined, 'unread'],
    [item('Envío', '2,72€') + item('Envío', '1,00€'), 5, undefined, 'unread'],
  ] as const) {
    const result = await read(withRows(extra, count));
    expect(result.check!.storeShippingCents).toBe(cents);
    expect(result.check!.code).toContain(` ship=${state} `);
    expect(safeCheck(result.check)).toEqual(result.check);
    // El importe conjunto nunca se reparte entre líneas.
    expect(result.lines.map(l => l.shippingCents)).toEqual([0, 136, undefined, undefined, undefined]);
  }
});

test('SINTÉTICO · el panel avisa de carga parcial y cuenta los agotados', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.removeItem('settings.v1');
    let calls = 0;
    Object.assign(window, { chrome: { windows: { getCurrent: async () => ({ id: 5 }) },
      storage: { session: { get: async () => ({}), onChanged: { addListener() {}, removeListener() {} } } },
      runtime: { id: 'SINTETICO', sendMessage: async () => calls++ === 0
        ? { ok: false, reason: 'incomplete', partial: true, detail: 'AliExpress solo ha cargado 10 de 13 productos.', diagnostic: 'B01-v2 rows=10 total=13 end=0' }
        : { ok: true, source: 'aliexpress', unavailable: 2, check: { storeSelected: calls === 2 ? 2 : 1, storeShippingCents: 272, subtotal: 'differs', code: 'L01-v2 SINTETICO' }, snapshot: { fingerprint: 'S', market: 'ES-peninsula', capturedAt: new Date().toISOString(),
          lines: [{ lineId: 'a', productId: '123', marketplaceId: 'aliexpress', title: 'SINTÉTICO', quantity: 1, unitPriceCents: 100,
            variant: {}, selected: true, locked: false, url: 'https://es.aliexpress.com/item/123.html' }] } } } } });
  });
  await page.goto(panelUrl.split('?')[0]!);
  await page.getByRole('button', { name: 'Optimizar cesta' }).click();
  await expect(page.getByRole('alert')).toContainText('10 de 13 productos. Baja hasta el final del carrito');
  await page.getByRole('button', { name: 'Optimizar cesta' }).click();
  await expect(page.locator('.audit')).toContainText('2 productos agotados en AliExpress quedan fuera de la comparación.');
  await expect(page.locator('.audit')).toContainText('AliExpress indica 2 seleccionados y aquí hay 1.');
  await page.locator('.audit summary').click();
  await expect(page.getByLabel('Comprobación de lectura')).toHaveValue('L01-v2 SINTETICO');
  await expect(page.locator('.audit')).not.toContainText('Envío según AliExpress');
  await page.getByRole('button', { name: /^(Optimizar cesta|Actualizar|Volver a)/ }).first().click();
  await expect(page.locator('.audit')).toContainText('Envío según AliExpress2,72');
  await expect(page.locator('.audit')).not.toContainText('Falta confirmar el envío');
});

test('SINTÉTICO · captureProductOffer lee EUR y exige un destino ES para los portes', async ({ page }) => {
  await page.route('https://www.pccomponentes.com/sensor-bme280*', route => {
    const kind = new URL(route.request().url()).searchParams.get('caso');
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><head>
      <script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: 'Sensor BME280 I2C 3.3V',
        brand: { '@type': 'Brand', name: 'Bosch' },
        mpn: 'BME280',
        gtin13: '4012345678901',
        offers: {
          '@type': 'Offer',
          price: '3.80',
          priceCurrency: kind === 'USD' ? 'USD' : 'EUR',
          itemCondition: 'https://schema.org/NewCondition',
          shippingDetails: { shippingRate: { value: '0', currency: kind === 'USD' ? 'USD' : 'EUR' },
            ...(kind === 'ES' ? { shippingDestination: { addressCountry: 'ES' } } : {}) },
        },
      })}</script>
    </head><body><h1>Sensor BME280</h1></body></html>` });
  });
  for (const kind of ['ES', 'sin-destino', 'USD']) {
    await page.goto('https://www.pccomponentes.com/sensor-bme280?caso=' + kind);
    expect(await page.evaluate(captureProductOffer)).toEqual({
      kind: 'ok',
      offer: {
        marketplaceId: 'pccomponentes',
        title: 'Sensor BME280 I2C 3.3V',
        url: 'https://www.pccomponentes.com/sensor-bme280',
        ...(kind !== 'USD' ? { unitPriceCents: 380 } : {}),
        ...(kind === 'ES' ? { shippingCents: 0 } : {}),
        brand: 'Bosch',
        mpn: 'BME280',
        gtin: '4012345678901',
        condition: 'new',
      },
    });
  }
});

for (const connected of [false, true]) {
  test('SINTÉTICO · cesta AliExpress 10 € → 7 €, cupón y restauración ' + (connected ? 'con API' : 'local'), async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    if (!connected) await page.clock.install();
    await page.addInitScript(enabled => {
      if (!enabled) { localStorage.removeItem('settings.v1'); localStorage.removeItem('settings.v2'); }
      Object.assign(window, { chrome: {
        windows: { getCurrent: async () => ({ id: 5 }) },
        storage: { session: { get: async () => ({}), onChanged: { addListener() {}, removeListener() {} } } },
        runtime: { id: 'SINTETICO', sendMessage: async () => ({ ok: true, source: 'aliexpress', snapshot: {
          fingerprint: 'SINTETICO', market: 'ES-peninsula', capturedAt: new Date().toISOString(),
          lines: [{ lineId: 'a', productId: '123', sellerId: '456', marketplaceId: 'aliexpress',
            title: 'SINTÉTICO Z', unitPriceCents: 1000, shippingCents: 0, quantity: 1, variant: { sku: 'azul' },
            selected: true, locked: false, url: 'https://es.aliexpress.com/item/123.html' }],
        } }) },
      } });
    }, connected);
    await page.goto(panelUrl.split('?')[0]!);
    await page.getByRole('button', { name: 'Optimizar cesta' }).click();
    const summary = page.locator('.summary');
    await expect(summary).toContainText('Faltan costes');
    await expect(page.locator('.pill')).toHaveText(connected ? 'Conectado' : 'Solo navegador');
    await page.getByRole('tab', { name: /Productos/ }).click();
    const original = page.locator('.original-review');
    const manual = page.locator('.line .manual');
    await original.locator('summary').click();
    await expect(original.getByLabel(/Precio unitario/)).toHaveValue('10,00');
    await expect(original.getByLabel(/Envío total/)).toHaveValue('');
    for (const form of [original, manual]) {
      if (form === manual) {
        await manual.locator(':scope > summary').click();
        await manual.getByLabel('Tienda').selectOption('amazon-es');
        await manual.getByLabel('URL de la oferta').fill('https://example.org/z');
        await manual.getByLabel('Título del anuncio').fill('SINTÉTICO Z');
        await manual.getByLabel('Variante').fill('sku=azul');
        await manual.getByLabel(/Precio unitario/).fill('7');
      }
      await form.getByLabel('Marca').fill('MarcaZ');
      await form.getByLabel('Modelo / MPN').fill('Z1');
      await form.getByLabel('Unidades por pack').fill('1');
      await form.getByLabel('Estado').selectOption('new');
      await form.getByLabel(/Envío total/).fill('0');
      await form.getByRole('button', { name: /Guardar/ }).click();
    }
    await expect(summary.locator('.savings')).toContainText('3,00');
    await expect(summary.locator('.savings')).toContainText('30 %');
    await expect(page.locator('.reco')).toContainText('Amazon.es');
    await page.locator('.cart-total summary').click();
    await page.getByLabel('Total final en AliExpress').fill('8,25');
    await page.getByText('Confirmar total y recalcular').click();
    await expect(summary.locator('.savings')).toContainText('1,25');
    await expect(page.locator('.cart-total summary')).toContainText('8,25');
    await manual.getByRole('button', { name: 'Quitar', exact: true }).click();
    await manual.getByLabel('URL de la oferta').fill('https://example.org/z');
    await manual.getByLabel('Título del anuncio').fill('SINTÉTICO Z');
    await manual.getByLabel('Marca').fill('MarcaZ');
    await manual.getByLabel('Modelo / MPN').fill('Z1');
    await manual.getByLabel('Unidades por pack').fill('1');
    await manual.getByLabel('Estado').selectOption('new');
    await manual.getByLabel('Variante').fill('sku=azul');
    await manual.getByLabel(/Precio unitario/).fill('7');
    await manual.getByText(/Hay cupones/).click();
    await manual.getByLabel(/Total final de la oferta/).fill('6,50');
    await manual.getByText('Guardar y recalcular').click();
    await expect(summary.locator('.savings')).toContainText('1,75');
    if (!connected) {
      await page.clock.fastForward(16 * 60_000);
      await expect(page.locator('.cart-total summary')).toContainText('Confirmar total');
      await expect(summary).toContainText('Sin ahorro');
      await expect(manual.locator('.saved')).not.toContainText('Total');
    }
    await original.locator('summary').click();
    await original.getByLabel('Otros atributos').fill('SKU=rojo');
    await original.getByText('Guardar original y recalcular').click();
    await expect(original.getByRole('alert')).toContainText('se conservan');
    await original.getByText('Restaurar datos capturados').click();
    await expect(summary).toContainText('Faltan costes');
    await expect(page.locator('.cart-total summary')).toContainText('Confirmar total');
    await expect(page.locator('.line')).toContainText('Pack sin confirmar');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('SINTÉTICO · al revisar un anuncio se usa la ficha directa sin asumir portes ni equivalencia', async ({ page }) => {
  await page.route(apiBase + '/api/compare-product', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.offers = [{
      title: 'SINTÉTICO Z', marketplaceId: 'aliexpress', productId: '123', unitPriceCents: 720, shippingCents: 0,
      variant: {}, match: 'uncertain', evidence: 'explicit', retrievedAt: new Date().toISOString(),
      source: 'AliExpress API · catálogo', url: 'https://s.click.aliexpress.com/e/_SINTETICO',
      directUrl: 'https://es.aliexpress.com/item/123.html', affiliate: true,
    }];
    await route.fulfill({ response, json });
  });
  await page.goto(panelUrl.split('?')[0]!);
  const product = page.locator('.product');
  await product.getByLabel('Producto', { exact: true }).fill('SINTÉTICO Z');
  await product.getByRole('button', { name: 'Buscar opción más barata' }).click();
  const manual = product.locator('.manual');
  await manual.locator('summary').click();
  await manual.getByLabel(/Envío total/).fill('3');
  await manual.getByLabel('Estado').selectOption('used');
  await manual.getByLabel('Revisar oferta del catálogo').selectOption('0');
  await expect(manual.getByLabel('URL de la oferta')).toHaveValue('https://es.aliexpress.com/item/123.html');
  await expect(manual.getByLabel(/Precio unitario/)).toHaveValue('7,20');
  await expect(manual.getByLabel(/Envío total/)).toHaveValue('');
  await expect(manual.getByLabel('Estado')).toHaveValue('');
  await expect(manual.getByLabel('Unidades por pack')).toHaveValue('');
  await expect(manual.getByLabel('Variante')).toHaveValue('');
  await expect(product.locator('.winner')).toContainText('Sin opción confirmada');
});

test.describe('en inglés', () => {
  test.use({ locale: 'en-US' });
  const spanish = /[¿¡ñ]|\b(?:envío|tienda|carrito|cesta|oferta|pendiente|producto|ahorro|precio|buscar|sin|para|con)\b/i;

  test('SINTÉTICO · el panel completo se muestra en inglés', async ({ page }) => {
    await page.goto(panelUrl);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.summary')).toContainText('combinations evaluated');
    await expect(page.locator('.summary .strong')).toContainText(/^€\d+\.\d\d$/);
    // Los títulos y variantes son datos de la tienda y no se traducen.
    const chrome = () => page.locator('main').evaluate(main => {
      const copy = main.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('.item, .open, .line-head, .candidate strong, .direct a, .reco').forEach(node => node.remove());
      return [copy.textContent, ...[...copy.querySelectorAll('[aria-label],[placeholder],[title]')]
        .flatMap(node => ['aria-label', 'placeholder', 'title'].map(name => node.getAttribute(name)))].join(' | ');
    });
    for (const tab of ['Proposals', /^Products/, 'Preferences']) {
      await page.getByRole('tab', { name: tab }).click();
      expect(await chrome()).not.toMatch(spanish);
      if (tab instanceof RegExp) await expect(page.locator('.search-links').first()).toContainText('Assisted search; confirm variant, seller and origin');
    }
    await page.getByRole('button', { name: 'Single product' }).click();
    await page.getByRole('textbox', { name: 'Product', exact: true }).fill('BME280');
    await page.getByLabel(/SYNTHETIC catalogue/).check();
    await page.getByRole('button', { name: 'Find cheapest option' }).click();
    await expect(page.locator('.winner')).toContainText('€3.80');
    await expect(page.locator('.alternatives')).toContainText('Incompatible variant');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('la extensión MV3 sigue el idioma de Chrome', async () => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium', headless: true, viewport: { width: 360, height: 800 },
      args: ['--disable-extensions-except=' + dist, '--load-extension=' + dist, '--lang=en-US'],
      env: { ...process.env, LANGUAGE: 'en_US' },
    });
    try {
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
      const page = await context.newPage();
      await page.goto(new URL('/sidepanel.html', worker.url()).href);
      await page.getByRole('button', { name: 'Use example cart' }).click();
      await expect(page.locator('.summary')).toContainText('combinations evaluated');
      expect(await page.evaluate(() => chrome.runtime.getManifest().name)).toBe('TrimCart — Cart optimiser');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally { await context.close(); }
  });
});

test('SINTÉTICO · PcComponentes habilitable, búsqueda pública mínima por línea y sin consultas a las tiendas', async ({page}) => {
  const externalRequests:string[]=[];
  page.on('request',req=>{ if(/(?:amazon\.es|pccomponentes\.com|ebay\.es)\//.test(req.url())) externalRequests.push(req.url()); });
  await page.goto(panelUrl);
  await expect(page.locator('section.summary')).toHaveAttribute('aria-busy','false');
  await page.getByRole('tab',{name:/Productos/}).click();
  const links=page.locator('.line .search-links').first();
  await expect(links.getByRole('link',{name:'PcComponentes'})).toHaveAttribute('href',/^https:\/\/www\.pccomponentes\.com\//);
  await expect(links.getByRole('link',{name:'Amazon.es'})).toHaveAttribute('href',/^https:\/\/www\.amazon\.es\//);
  const ebayHref=await links.getByRole('link',{name:'eBay UE'}).getAttribute('href');
  const ebay=new URL(ebayHref!);expect(ebay.hostname).toBe('www.ebay.es');expect(ebay.searchParams.get('_nkw')).toBeTruthy();expect(ebay.searchParams.get('_sop')).toBe('15');expect(ebay.searchParams.get('LH_BIN')).toBe('1');expect(ebay.searchParams.get('LH_PrefLoc')).toBe('3');
  await page.locator('#tab-settings').click();
  const toggle=page.getByRole('checkbox',{name:'PcComponentes'});
  await expect(toggle).toBeChecked(); await toggle.uncheck();
  await page.getByRole('tab',{name:/Productos/}).click();
  await expect(links.getByRole('link',{name:'PcComponentes'})).toHaveCount(0);
  await expect(links.getByRole('link',{name:'Amazon.es'})).toHaveCount(1);
  expect(externalRequests).toEqual([]);

});

for (const locale of ['es-ES','en-US']) test.describe(`PcComponentes · ${locale}`,()=>{
  test.use({locale});
  test('SINTÉTICO · preferencias antiguas, oferta 10€ → 5€ y desactivación explícita',async({page})=>{
    const en=locale==='en-US';const tr=(es:string,english:string)=>en?english:es;
    await page.addInitScript(()=>{
      localStorage.removeItem('settings.v2');localStorage.setItem('settings.v1',JSON.stringify({apiEnabled:false,constraints:{enabledMarketplaces:['aliexpress','amazon-es','ebay-es']}}));
      Object.assign(window,{chrome:{windows:{getCurrent:async()=>({id:5})},storage:{session:{get:async()=>({}),onChanged:{addListener(){},removeListener(){}}}},runtime:{id:'SINTETICO',sendMessage:async()=>({ok:true,source:'aliexpress',snapshot:{
        fingerprint:'SINTETICO',market:'ES-peninsula',capturedAt:new Date().toISOString(),lines:[{lineId:'a',productId:'123',sellerId:'456',marketplaceId:'aliexpress',title:'SINTÉTICO Z42',unitPriceCents:1000,quantity:1,variant:{sku:'azul'},selected:true,locked:false,url:'https://es.aliexpress.com/item/123.html'}]}})}}});
    });
    await page.goto(panelUrl.split('?')[0]!);
    await page.getByRole('button',{name:tr('Optimizar cesta','Optimise basket')}).click();
    await page.getByRole('tab',{name:new RegExp(tr('Productos','Products'))}).click();
    const original=page.locator('.original-review'), manual=page.locator('.line .manual');
    await original.locator('summary').click();await manual.locator(':scope > summary').click();
    await manual.getByLabel(tr('Tienda','Store')).selectOption('pccomponentes');
    await manual.getByLabel(tr('URL de la oferta','Offer URL')).fill('https://www.pccomponentes.com/producto-z42');
    await manual.getByLabel(tr('Título del anuncio','Listing title')).fill('SINTÉTICO Z42');
    await manual.getByLabel(tr('Variante','Variant')).fill('sku=azul');
    await manual.getByLabel(new RegExp(tr('Precio unitario','Unit price'))).fill('5');
    for (const form of [original,manual]) {
      await form.getByLabel(tr('Marca','Brand'),{exact:true}).fill('MarcaZ');
      await form.getByLabel(tr('Modelo / MPN','Model / MPN')).fill('Z42');
      await form.getByLabel(tr('Unidades por pack','Units per pack')).fill('1');
      await form.getByLabel(tr('Estado','Condition')).selectOption('new');
      await form.getByLabel(new RegExp(tr('Envío total','Total shipping'))).fill('0');
      await form.getByRole('button',{ name:new RegExp(tr('Guardar','Save')) }).click();
    }
    await expect(page.locator('.reco')).toContainText('PcComponentes');
    await expect(page.locator('.summary .savings')).toContainText(tr('5,00','€5.00'));
    await page.getByRole('tab',{name:tr('Preferencias','Preferences')}).click();
    const toggle=page.getByRole('checkbox',{name:'PcComponentes'});await expect(toggle).toBeChecked();await toggle.uncheck();
    await page.getByRole('tab',{name:new RegExp(tr('Productos','Products'))}).click();
    await expect(manual).toContainText(tr('Oferta excluida: PcComponentes','Offer excluded: PcComponentes'));
    await expect(page.locator('.reco')).toContainText(tr('Se mantiene en el carrito','Stays in the cart'));
    const persisted=await page.evaluate(()=>JSON.parse(localStorage.getItem('settings.v2')??'null'));
    expect(persisted.constraints.enabledMarketplaces).not.toContain('pccomponentes');
  });
});

test('SINTÉTICO · B-01 permite copiar el diagnóstico y lo descarta al reintentar', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('settings.v2', JSON.stringify({ apiEnabled:false }));
    let first = true;
    Object.assign(window, { chrome: {
      windows: { getCurrent: async () => ({ id:5 }) },
      storage: { session: { get:async () => ({}), onChanged:{ addListener:()=>{}, removeListener:()=>{} } } },
      runtime: { id:'SINTETICO', sendMessage:async () => {
        if (!first) return { ok:false, reason:'empty' };
        first = false;
        return { ok:false, reason:'incomplete', diagnostic:'B01-v1 row=12/12 qty=missing' };
      } },
    } });
  });
  await page.goto(panelUrl.split('?')[0]!);
  const retry = page.getByRole('button', {name:'Optimizar cesta', exact:true});
  await retry.click();
  await page.locator('.problem summary').click();
  const code = page.locator('.problem textarea');
  await expect(code).toHaveValue('B01-v1 row=12/12 qty=missing');
  await code.focus();
  expect(await code.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)).toBe('B01-v1 row=12/12 qty=missing'.length);
  await retry.click();
  await expect(code).toHaveCount(0);
});
