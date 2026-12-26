import { totalContext } from '../src/manual-total';
import { describe, expect, it } from 'vitest';
import { allowedOrigin, analyze as analyzeWithProvider, compareProduct as compareWithProvider, findOffers, parseLine } from '../src/app';
import { DEMO_LINES, demoSnapshot } from '../src/catalog';
import { EbayProvider } from '../src/ebay';

// The demo suite always stays offline, even when the developer exports real credentials.
const analyze = (body: unknown) => analyzeWithProvider(body, new EbayProvider({ env: {} }));
const compareProduct = (body: unknown) => compareWithProvider(body, new EbayProvider({ env: {} }));

describe('API de demostración (SINTÉTICO)', () => {
  it('el motor decide la coincidencia: rechaza ESP8266, pack de 2 y 5 V', () => {
    const now = '2026-11-25T12:00:00Z';
    const level = (lineId: string, productId: string) =>
      findOffers(DEMO_LINES.find(l => l.lineId === lineId)!, now).find(o => o.productId === productId)!.match;
    expect(level('l1', 'ebay-esp8266')).toBe('rejected');
    expect(level('l2', 'ebay-usbc-2')).toBe('rejected');
    expect(level('l3', 'amz-bme280-5v')).toBe('rejected');
    expect(level('l3', 'ali-bme280-b')).toBe('exact'); // 3300 mV = 3.3 V
    expect(level('l1', 'amz-esp32')).toBe('exact');
  });

  it('analiza el carrito de demostración y encuentra un plan más barato que el original', async () => {
    const { result } = await analyze({ snapshot: demoSnapshot() });
    expect(result.original.status).toBe('estimated');
    const best = result.plans[0]!;
    expect(best.status).not.toBe('incomplete');
    expect(best.totalCents!).toBeLessThan(result.original.totalCents!);
    // Precio ausente en eBay → ningún plan con esa oferta es completo.
    for (const plan of result.evaluatedPlans) {
      if (plan.selections.some(s => s.offer.productId === 'ebay-an8008')) expect(plan.totalCents).toBeUndefined();
    }
  });

  it('no usa precios Prime sin membresía declarada', async () => {
    const without = await analyze({ snapshot: demoSnapshot() });
    expect(without.result.evaluatedPlans.some(p => p.selections.some(s => s.offer.productId === 'amz-usbc-prime'))).toBe(false);
    const withPrime = await analyze({ snapshot: demoSnapshot(), constraints: { ownedMemberships: ['amazon-prime'] } });
    expect(withPrime.result.evaluatedPlans.some(p => p.selections.some(s => s.offer.productId === 'amz-usbc-prime'))).toBe(true);
  });

  it('respeta líneas bloqueadas y tiendas desactivadas', async () => {
    const { result } = await analyze({ snapshot: demoSnapshot(), constraints: { lockedLineIds: ['l4'], enabledMarketplaces: ['aliexpress'] } });
    for (const plan of result.evaluatedPlans) {
      expect(plan.selections.find(s => s.lineId === 'l4')!.offer.productId).toBe('ali-an8008');
      expect(plan.selections.every(s => s.offer.marketplaceId === 'aliexpress')).toBe(true);
    }
    expect(result.original.coverage['amazon-es']).toBe('not-queried');
  });

  it('valida la entrada y descarta campos fuera del contrato', () => {
    const line = parseLine({ ...DEMO_LINES[0], cookie: 'x', address: 'calle' }) as unknown as Record<string, unknown>;
    expect(line.cookie).toBeUndefined();
    expect(line.address).toBeUndefined();
    expect(() => parseLine({ ...DEMO_LINES[0], quantity: 0 })).toThrow();
    expect(() => parseLine({ ...DEMO_LINES[0], unitPriceCents: 1.5 })).toThrow();
  });

  it('CORS solo para la extensión y localhost', () => {
    expect(allowedOrigin('chrome-extension://abcdefghijklmnopabcdefghijklmnop')).toBeDefined();
    expect(allowedOrigin('http://127.0.0.1:5173')).toBeDefined();
    expect(allowedOrigin('https://evil.example')).toBeUndefined();
  });

  it('compareProduct encuentra la opción más barata y descarta incompatibles', async () => {
    // Por título libre sin MPN/GTIN: encuentra candidatos pero el motor mantiene criterio conservador ('uncertain').
    const byTitle = await compareProduct({
      product: {
        title: 'Sensor BME280 I2C',
        brand: 'Bosch',
        variant: { tensión: '3.3 V' },
        unitPriceCents: 412,
        sellerId: 'ali-sensores',
      },
    });
    expect(byTitle.offers.length).toBeGreaterThan(0);
    expect(byTitle.offers.find(o => o.productId === 'amz-bme280-5v')?.match).toBe('rejected');

    // Con MPN verificado: eBay SINTÉTICO (380 céntimos + 0 envío) gana frente a AliExpress (412 + 199 = 611).
    const res = await compareProduct({
      product: {
        title: 'Sensor BME280 I2C',
        brand: 'Bosch',
        mpn: 'BME280',
        variant: { tensión: '3.3 V' },
        unitPriceCents: 412,
        sellerId: 'ali-sensores',
      },
    });
    expect(res.cheapest).not.toBeNull();
    expect(res.cheapest!.offer.marketplaceId).toBe('ebay-es');
    expect(res.cheapest!.totalCents).toBe(380);
    expect(res.offers.find(o => o.productId === 'amz-bme280-5v')?.match).toBe('rejected');
  });

  it('compareProduct acepta ofertas manuales de otras tiendas y elige la más barata verificada', async () => {
    const res = await compareProduct({
      product: {
        title: 'Placa ESP32-DevKitC V4',
        brand: 'Espressif',
        mpn: 'ESP32-DEVKITC-32E',
        variant: { módulo: 'WROOM-32E' },
        unitPriceCents: 690,
        sellerId: 'ali-tienda-norte',
        packSize: 1,
        condition: 'new',
      },
      customOffers: [
        {
          marketplaceId: 'pccomponentes',
          title: 'Placa ESP32-DevKitC V4',
          brand: 'Espressif',
          mpn: 'ESP32-DEVKITC-32E',
          variant: { módulo: 'WROOM-32E' },
          packSize: 1,
          condition: 'new',
          unitPriceCents: 550,
          shippingCents: 0,
          url: 'https://www.pccomponentes.com/ejemplo-esp32',
        },
        {
          // Debe descartarse por familia ESP8266 aunque sea más barata.
          marketplaceId: 'pccomponentes',
          title: 'Placa ESP8266 NodeMCU',
          brand: 'Espressif',
          mpn: 'ESP32-DEVKITC-32E',
          variant: { módulo: 'WROOM-32E' },
          packSize: 1,
          condition: 'new',
          unitPriceCents: 200,
          shippingCents: 0,
          url: 'https://www.pccomponentes.com/ejemplo-esp8266',
        },
      ],
    });
    expect(res.cheapest).not.toBeNull();
    expect(res.cheapest!.offer.marketplaceId).toBe('pccomponentes');
    expect(res.cheapest!.totalCents).toBe(550);
    expect(res.result.original.coverage['pccomponentes']).toBe('manual');
  });

  it.each([
    ['https://www.amazon.es/dp/B000000000', 'amazon-es'],
    ['https://www.ebay.es/itm/123', 'ebay-es'],
    ['https://www.pccomponentes.com/ejemplo', 'pccomponentes'],
    ['https://es.aliexpress.com/item/123.html', 'aliexpress'],
    ['https://www.tienda.example/ficha', 'tienda.example'],
  ])('compareProduct conserva la tienda de la referencia %s (SINTÉTICO)', async (url, marketplaceId) => {
    const res = await compareProduct({ demo: false, product: {
      title: 'SINTÉTICO Z', url: url + '?tracking=eliminar', unitPriceCents: 500, shippingCents: 100,
    } });
    expect(res.line).toMatchObject({ marketplaceId, url });
    expect(res.cheapest).toMatchObject({ totalCents: 600, offer: { marketplaceId, url } });
  });

  it('un precio de partida sin enlace no se atribuye a AliExpress (SINTÉTICO)', async () => {
    const res = await compareProduct({ demo: false, product: {
      title: 'SINTÉTICO Z', unitPriceCents: 500, shippingCents: 0,
    } });
    expect(res.cheapest).toMatchObject({ totalCents: 500, offer: { marketplaceId: 'reference', url: 'https://example.invalid/referencia' } });
  });

  it('conserva una tienda indicada explícitamente por el cliente (SINTÉTICO)', async () => {
    const product = { title: 'SINTÉTICO Z', marketplaceId: 'amazon-es', unitPriceCents: 500, shippingCents: 0 };
    const res = await compareProduct({ demo: false, product });
    expect(res.cheapest).toMatchObject({ totalCents: 500, offer: { marketplaceId: 'amazon-es' } });
  });

  it('activar el catálogo de demo no rellena los portes de una referencia manual', async () => {
    const product = { title: 'SINTÉTICO Z', marketplaceId: 'amazon-es', url: 'https://www.amazon.es/dp/B000000000', unitPriceCents: 500 };
    const { cheapest, result } = await compareProduct({ demo: true, product });
    expect(cheapest).toBeNull();
    expect(result.original.status).toBe('incomplete');
    expect(result.original.totalCents).toBeUndefined();
  });

  it('compareProduct no inventa un total barato si faltan precio o envío', async () => {
    const res = await compareProduct({
      product: { title: 'Producto único sin catálogo' },
      customOffers: [
        {
          marketplaceId: 'amazon-es',
          title: 'Producto único sin catálogo',
          url: 'https://www.amazon.es/dp/B000000000',
          unitPriceCents: 999,
        },
      ],
    });
    expect(res.cheapest).toBeNull();
  });
});

it('SINTÉTICO · valida selección, costes y datos de todas las líneas antes de consultar', async () => {
  for (const extra of [{ locked: 'false' }, { selected: 'false' }, { marketplaceId: 'constructor' },
    { title: '   ' }, { shippingCents: -1 }, { unitPriceCents: Number.MAX_SAFE_INTEGER }]) {
    expect(() => parseLine({ ...DEMO_LINES[0], ...extra })).toThrow();
  }
  const snapshot = { lines: [{ ...DEMO_LINES[0], shippingCents: 0, importDutyNotice: true }] };
  expect((await analyze({ snapshot, demo: false })).result.original.totalCents).toBeUndefined();
  await expect(analyze({ snapshot, demo: 'false' })).rejects.toThrow();
});

describe('SINTÉTICO · confirmación de originales en el carrito', () => {
  const identity = { title: 'SINTÉTICO Z', brand: 'MarcaZ', mpn: 'Z1', packSize: 1, condition: 'new', variant: { sku: 'azul' } };
  const line = { ...identity, marketplaceId: 'aliexpress', sellerId: '42', quantity: 1, selected: true, locked: false,
    lineId: 'a', productId: '123', unitPriceCents: 1000, url: 'https://es.aliexpress.com/item/123.html' };
  const alternative = { ...identity, marketplaceId: 'amazon-es', lineId: 'a', url: 'https://example.org/z', unitPriceCents: 700, shippingCents: 0 };
  const snapshot = { fingerprint: 'SINTETICO', market: 'ES-peninsula', capturedAt: new Date(Date.now() - 3_600_000).toISOString(),
    lines: [line, { ...line, lineId: 'b', productId: '456', unitPriceCents: 300, quantity: 2, importDutyNotice: true }] };

  it('el total con cupón y recargos solo cubre la selección completa y no convierte un plan mixto en comparable', async () => {
    const manualTotal = { context: totalContext(snapshot), observedAt: new Date().toISOString(), totalCents: 1499 };
    const { result } = await analyze({ snapshot, demo: false, manualTotal, customOffers: [alternative] });
    expect(result.original).toMatchObject({ status: 'estimated', totalCents: 1499 });
    expect(result.original.quotes).toHaveLength(1);
    expect(result.evaluatedPlans.find(p => p.kind === 'mixed')?.status).toBe('incomplete');
    const changed = { ...snapshot, lines: [{ ...line, quantity: 2 }, snapshot.lines[1]] };
    await expect(analyze({ snapshot: changed, demo: false, manualTotal })).rejects.toThrow();
    for (const patch of [{ totalCents: -1 }, { totalCents: 1.5 }, { observedAt: snapshot.capturedAt },
      { observedAt: new Date(Date.now() + 60_000).toISOString() }]) {
      await expect(analyze({ snapshot, demo: false, manualTotal: { ...manualTotal, ...patch } })).rejects.toThrow();
    }
  });

  it('mantiene vendedor, packs, cantidades y portes independientes sin aplicar el coste a la alternativa', async () => {
    const basket = { ...snapshot, lines: [{ ...line, shippingCents: 100 }, { ...line, productId: '456', lineId: 'b', quantity: 2, shippingCents: 75 }] };
    const res = await analyze({ snapshot: basket, demo: false, customOffers: [alternative] });
    expect(res.snapshot.lines.map(l => l.sellerId)).toEqual(['42', '42']);
    expect(res.result.original.totalCents).toBe(3175);
    expect(res.result.plans[0]?.totalCents).toBe(2775);
    for (const patch of [{ packSize: 2 }, { variant: { sku: 'rojo' } }, { condition: 'used' }]) {
      const bad = await analyze({ snapshot: basket, demo: false, customOffers: [{ ...alternative, ...patch }] });
      expect(bad.offersByLine.a?.[0]?.match).toBe('rejected');
      expect(bad.result.plans[0]?.totalCents).toBe(3175);
    }
  });
  it('el total final de la alternativa sustituye el desglose solo para la cantidad indicada', async () => {
    const basket = { ...snapshot, lines: [{ ...line, quantity: 2, shippingCents: 0 }] };
    const { shippingCents: _remove, ...offer } = alternative;
    const finalOrder = { totalCents: 1395, quantity: 2, observedAt: new Date().toISOString() };
    const compare = (extra: object) => analyze({ snapshot: basket, demo: false, customOffers: [{ ...offer, ...extra }] });
    const data = await compare({ finalOrder });
    expect(data.result.original.totalCents).toBe(2000);
    expect(data.result.plans[0]).toMatchObject({ totalCents: 1395, status: 'estimated' });
    expect(data.result.plans[0]?.quotes[0]?.shippingCents).toBeUndefined();
    await expect(compare({ finalOrder, shippingCents: 0 })).rejects.toThrow();
    await expect(compare({ finalOrder: { ...finalOrder, quantity: 1 } })).rejects.toThrow();
    await expect(compare({ finalOrder: { ...finalOrder, observedAt: snapshot.capturedAt } })).rejects.toThrow();
  });

});
