import { describe, expect, it } from 'vitest';
import { allowedOrigin, analyze, findOffers, parseLine } from '../src/app';
import { DEMO_LINES, demoSnapshot } from '../src/catalog';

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
});
