import { handle } from '../../apps/api/src/app';
import { EbayProvider } from '../../apps/api/src/ebay';
import { ALIEXPRESS_SELECTORS, captureAliExpressCart } from '../../apps/extension/src/adapters/cart-capture';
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
  await expect(page.getByRole('note')).toBeVisible();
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

test('URL individual necesita una referencia y la oferta manual detecta la tienda', async ({ page }) => {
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
    args: ['--disable-extensions-except=' + dist, '--load-extension=' + dist],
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
    await manual.locator('summary').click();
    await manual.getByLabel('URL de la oferta').fill('https://www.amazon.es/dp/B000DEMO01');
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

test('SINTÉTICO · captureProductOffer extrae JSON-LD EUR y descarta USD', async ({ page }) => {
  await page.route('https://www.pccomponentes.com/sensor-bme280*', route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html><head>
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
          priceCurrency: 'EUR',
          itemCondition: 'https://schema.org/NewCondition',
          shippingDetails: { shippingRate: { value: '0', currency: 'EUR' } },
        },
      })}</script>
    </head><body><h1>Sensor BME280</h1></body></html>`,
  }));
  await page.goto('https://www.pccomponentes.com/sensor-bme280?tracking=drop');
  const res = await page.evaluate(captureProductOffer);
  expect(res).toEqual({
    kind: 'ok',
    offer: {
      marketplaceId: 'pccomponentes',
      title: 'Sensor BME280 I2C 3.3V',
      url: 'https://www.pccomponentes.com/sensor-bme280',
      unitPriceCents: 380,
      shippingCents: 0,
      brand: 'Bosch',
      mpn: 'BME280',
      gtin: '4012345678901',
      condition: 'new',
    },
  });
});
