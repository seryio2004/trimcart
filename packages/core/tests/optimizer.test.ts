import { describe, expect, it, vi } from 'vitest';
import type { CartSnapshot, Offer, PlanSelection, Quote, QuoteProvider } from '../src/domain/types';
import { confirmedGroupCount, defaultConstraints, evaluatePlan, groupOrders, offerKey, optimize, orderFingerprint, originalOffer, type OptimizerOptions, type OrderRule } from '../src/optimizer';
import { capturedAt, line, offer, syntheticFixture, syntheticProviders } from '../../../tests/fixtures/core.synthetic';

function setup() {
  const a = line('a', 1000), b = line('b', 1000);
  const snapshot: CartSnapshot = { fingerprint: 'SINTETICO', market: 'ES-peninsula', capturedAt, lines: [a, b] };
  const alternatives = { a: [offer(a, 'amazon-a', 500, 'amazon-es')], b: [offer(b, 'ali-b', 600)] };
  const rules: OrderRule[] = [
    { marketplaceId: 'aliexpress', shippingCents: 0, finalCostsKnown: true },
    { marketplaceId: 'amazon-es', shippingCents: 0, finalCostsKnown: true },
  ];
  const options: OptimizerOptions = { rules, matching: { a: { packSize: 1, condition: 'new' }, b: { packSize: 1, condition: 'new' } } };
  return { a, b, snapshot, alternatives, rules, options };
}
const first = async (fixture: ReturnType<typeof setup>) => (await optimize(fixture.snapshot, fixture.alternatives, defaultConstraints, fixture.options)).plans[0]!;
function checkout(snapshot: CartSnapshot, selections: PlanSelection[], options: OptimizerOptions = {}, overrides: Partial<Quote> = {}): Quote {
  const group = groupOrders(selections, options)[0]!;
  return { marketplaceId: selections[0]!.offer.marketplaceId, orderGroupId: group.key, fingerprint: orderFingerprint(snapshot, group, options),
    market: snapshot.market, currency: 'EUR', totalCents: 1234, status: 'checkout-observed', breakdownComplete: false, observedAt: capturedAt, ...overrides };
}
describe('optimizer: ejemplos y restricciones', () => {
  it('§7.3/7.4 SINTÉTICO: original 3750, Ali 2360, mixto 1950', async () => {
    const f = syntheticFixture();
    const result = await optimize(f.snapshot, f.offers, f.constraints, f.options);
    expect(result.original.totalCents).toBe(3750);
    expect(result.plans[0]).toMatchObject({ kind: 'mixed', totalCents: 1950, status: 'estimated' });
    expect(result.plans.find(p => p.kind === 'aliexpress-optimized')?.totalCents).toBe(2360);
    expect(result.label).toBe('mejor combinación evaluada');
    expect(result.plans.length).toBeLessThanOrEqual(4);
    expect(result.plans.some(p => p.kind === 'fewest-groups')).toBe(false);
  });
  it.each(['shipping', 'minimum', 'stock', 'coupon'] as const)('§7.4 pierde el mixto por %s', async variant => {
    const f = syntheticFixture(variant);
    const result = await optimize(f.snapshot, f.offers, f.constraints, f.options);
    expect(result.plans[0]!.totalCents).toBe(2360);
    expect(result.plans[0]!.selections.every(s => s.offer.marketplaceId === 'aliexpress')).toBe(true);
  });
  it('preserva original, cantidad, líneas bloqueadas y no seleccionadas', async () => {
    const f = setup(); f.a.locked = true; f.b.quantity = 3;
    const excluded = line('not-selected', 99999); excluded.selected = false; f.snapshot.lines.push(excluded);
    const best = await first(f);
    expect(best.totalCents).toBe(2800);
    expect(best.selections).toHaveLength(2);
    expect(best.selections.find(s => s.lineId === 'a')!.offer.productId).toBe(f.a.productId);
    expect(best.selections.find(s => s.lineId === 'b')!.quantity).toBe(3);
    const result = await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, lockedLineIds: ['b'] }, f.options);
    expect(result.plans[0]!.totalCents).toBe(4000);
  });
  it('no cambia con ahorro negativo ni si no supera ahorro mínimo', async () => {
    const f = setup(); f.alternatives.a[0]!.unitPriceCents = 1500; f.alternatives.b[0]!.unitPriceCents = 1600;
    expect((await first(f)).kind).toBe('original');
    const result = await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, minSavingsCents: 3000 }, f.options);
    expect(result.plans[0]!.kind).toBe('original');
  });
  it('uncertain necesita aprobación por línea y permiso de coincidencia no exacta', async () => {
    const f = setup(); f.alternatives.a[0]!.variant = {};
    expect((await first(f)).totalCents).toBe(1600);
    f.options.approvedOffers = { a: [offerKey(f.alternatives.a[0]!)] };
    expect((await first(f)).totalCents).toBe(1600);
    const result = await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, exactMatchesOnly: false }, f.options);
    expect(result.plans[0]!.totalCents).toBe(1100);
    f.alternatives.a[0]!.variant = { voltage: '12 V' };
    expect((await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, exactMatchesOnly: false }, f.options)).plans[0]!.totalCents).toBe(1600);
  });
  it.each(['rating', 'delivery', 'disabled', 'eu', 'stock', 'membership'] as const)('restricción %s', async restriction => {
    const f = setup(), constraints = { ...defaultConstraints };
    if (restriction === 'rating') constraints.minSellerRating = 4;
    if (restriction === 'delivery') constraints.maxDeliveryDate = '2026-12-01';
    if (restriction === 'disabled') constraints.enabledMarketplaces = ['aliexpress'];
    if (restriction === 'eu') { constraints.includeEuWarehouses = false; f.alternatives.a[0]!.shipFrom = 'ES'; }
    if (restriction === 'stock') f.alternatives.a[0]!.availableQuantity = 0;
    if (restriction === 'membership') f.alternatives.a[0]!.conditions = ['amazon-prime'];
    const result = await optimize(f.snapshot, f.alternatives, constraints, f.options);
    expect(result.plans[0]!.selections.find(s => s.lineId === 'a')!.offer.productId).toBe(f.a.productId);
  });
  it('el filtro UE incluye Irlanda sin excluir orígenes ajenos a la UE', async () => {
    const f = setup();
    f.alternatives.a[0]!.shipFrom = 'IE';
    f.alternatives.b[0]!.shipFrom = 'CN';
    expect((await first(f)).totalCents).toBe(1100);
    const result = await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, includeEuWarehouses: false }, f.options);
    expect(result.plans[0]!.totalCents).toBe(1600);
    expect(result.plans[0]!.selections.some(s => s.offer.shipFrom === 'CN')).toBe(true);
    expect(result.evaluatedPlans.some(p => p.selections.some(s => s.offer.shipFrom === 'IE'))).toBe(false);
  });
  it('membresía de precio solo se usa cuando es propia', async () => {
    const f = setup(); f.alternatives.a[0]!.conditions = ['amazon-prime'];
    const result = await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, ownedMemberships: ['amazon-prime'] }, f.options);
    expect(result.plans[0]!.totalCents).toBe(1100);
  });
  it('cargos desconocidos no son cero ni ganador verificado', async () => {
    const f = setup(); delete f.rules[1]!.shippingCents;
    const result = await optimize(f.snapshot, f.alternatives, defaultConstraints, f.options);
    expect(result.plans[0]!.totalCents).toBe(1600);
    f.rules.length = 0;
    const unknown = await first(f);
    expect(unknown.totalCents).toBeUndefined(); expect(unknown.status).toBe('incomplete'); expect(unknown.missingCosts.length).toBeGreaterThan(0);
  });
  it('duplicados no multiplican candidatos y lineId duplicado se rechaza', async () => {
    const f = setup(); f.alternatives.a.push({ ...f.alternatives.a[0]! });
    expect((await optimize(f.snapshot, f.alternatives, defaultConstraints, f.options)).evaluated).toBe(4);
    f.snapshot.lines.push(f.a);
    await expect(first(f)).rejects.toThrow('lineId duplicado');
  });
  it('empates deterministas con entrada de ofertas invertida', async () => {
    const f = setup(); f.alternatives.a.push(offer(f.a, 'another', 500, 'amazon-es'));
    const x = await first(f); f.alternatives.a.reverse(); const y = await first(f);
    expect(x.id).toBe(y.id);
  });
  it('cesta vacía vale cero y no hace solicitudes', async () => {
    const f = setup(); f.snapshot.lines = [];
    expect((await first(f)).totalCents).toBe(0);
  });
  it('conserva una tienda con cobertura completa como escenario', async () => {
    const f = setup(); f.alternatives.b.push(offer(f.b, 'amazon-b', 400, 'amazon-es'));
    expect((await first(f))).toMatchObject({ kind: 'single-external', totalCents: 900 });
  });
});
describe('AC12: costes conjuntos por pedido', () => {
  it('portes por pedido, umbral de envío gratis y membresías reales', async () => {
    const f = setup(); f.alternatives.b = [offer(f.b, 'amazon-b', 500, 'amazon-es')];
    Object.assign(f.rules[1]!, { shippingCents: 900, freeShippingAtCents: 1000 });
    expect((await first(f)).totalCents).toBe(1000);
    f.rules[1]!.freeShippingMembership = 'amazon-prime';
    expect((await first(f)).totalCents).toBe(1900);
    expect((await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, ownedMemberships: ['amazon-prime'] }, f.options)).plans[0]!.totalCents).toBe(1000);
  });
  it('IVA/importación, descuentos por pedido no aditivos y pérdida de cupón', async () => {
    const f = setup(); f.alternatives.b = [offer(f.b, 'amazon-b', 500, 'amazon-es')];
    Object.assign(f.rules[1]!, { vatCents: 210, dutyCents: 300, handlingCents: 200, discounts: [
      { id: 'a', amountCents: 300, minimumItemsCents: 1000 }, { id: 'b', amountCents: 400, minimumItemsCents: 1000 },
    ] });
    expect((await first(f)).totalCents).toBe(1310); // 1000 + 710 - 400, no -700
    f.rules[1]!.discounts!.push({ id: 'prime', amountCents: 600, requiredMembership: 'amazon-prime' });
    expect((await first(f)).totalCents).toBe(1310);
    const own = await optimize(f.snapshot, f.alternatives, { ...defaultConstraints, ownedMemberships: ['amazon-prime'] }, f.options);
    expect(own.plans[0]!.totalCents).toBe(1110);
  });
  it('stock compartido se agrega para líneas duplicadas del mismo anuncio', async () => {
    const f = setup();
    const a = offer(f.a, 'shared', 100, 'amazon-es'); a.availableQuantity = 1;
    const selections = [{ lineId: 'a', offer: a, quantity: 1 }, { lineId: 'b', offer: a, quantity: 1 }];
    const result = await evaluatePlan(f.snapshot, selections, defaultConstraints, f.options);
    expect(result.status).toBe('incomplete'); expect(result.totalCents).toBeUndefined();
  });
  it('agrupa siempre por tienda y vendedor; logística distinta genera otro pedido', () => {
    const f = setup(), a = f.alternatives.a[0]!, b = offer(f.b, 'other', 1, 'amazon-es');
    const selections = [{ lineId: 'a', offer: a, quantity: 1 }, { lineId: 'b', offer: b, quantity: 1 }];
    expect(groupOrders(selections)).toHaveLength(1);
    expect(groupOrders(selections, { orderGroup: s => s.lineId })).toHaveLength(2);
    b.sellerId = 'another'; expect(groupOrders(selections)).toHaveLength(2);
    delete a.sellerId; delete b.sellerId; expect(groupOrders(selections)).toHaveLength(2);
  });
});
describe('cotizaciones, contexto y grupos', () => {
  it('cotización final observada, nunca suma de nuevo IVA incluido', async () => {
    const f = setup(); const selections = f.snapshot.lines.map(l => ({ lineId: l.lineId, offer: originalOffer(l, f.snapshot), quantity: l.quantity }));
    const quote = checkout(f.snapshot, selections, f.options, { vatCents: 210, includedInTotal: ['vat'] });
    const result = await evaluatePlan(f.snapshot, selections, defaultConstraints, { quoteProviders: [{ marketplaceId: 'aliexpress', quote: async () => quote }] });
    expect(result).toMatchObject({ status: 'checkout-observed', totalCents: 1234 });
  });
  it.each(['market', 'fingerprint', 'date', 'future', 'group', 'currency'] as const)('invalida cotización por cambio de %s', async change => {
    const f = setup(), selections = [{ lineId: 'a', offer: originalOffer(f.a, f.snapshot), quantity: 1 }, { lineId: 'b', offer: originalOffer(f.b, f.snapshot), quantity: 1 }];
    const q = checkout(f.snapshot, selections);
    if (change === 'market') q.market = 'other';
    if (change === 'fingerprint') q.fingerprint = 'old';
    if (change === 'date') q.observedAt = '2026-11-24T12:00:00Z';
    if (change === 'future') q.observedAt = '2026-11-26T12:00:00Z';
    if (change === 'group') q.orderGroupId = 'other';
    if (change === 'currency') (q as { currency: string }).currency = 'USD';
    const result = await evaluatePlan(f.snapshot, selections, defaultConstraints, { quoteProviders: [{ marketplaceId: 'aliexpress', quote: async () => q }] });
    expect(result.status).toBe('incomplete'); expect(result.totalCents).toBeUndefined();
  });
  it('cambio de promoción o cantidad invalida fingerprint', () => {
    const f = setup(), selections = [{ lineId: 'a', offer: originalOffer(f.a, f.snapshot), quantity: 1 }];
    const a = orderFingerprint(f.snapshot, groupOrders(selections)[0]!);
    expect(orderFingerprint(f.snapshot, groupOrders(selections)[0]!, { contextKey: 'coupon-changed' })).not.toBe(a);
    selections[0]!.quantity = 2;
    expect(orderFingerprint(f.snapshot, groupOrders(selections)[0]!)).not.toBe(a);
  });
  it('baseline observada requiere contexto y fecha', async () => {
    const f = setup(); const selections = f.snapshot.lines.map(l => ({ lineId: l.lineId, offer: originalOffer(l, f.snapshot), quantity: 1 }));
    f.snapshot.baseline = checkout(f.snapshot, selections, {}, { fingerprint: f.snapshot.fingerprint, totalCents: 4000 });
    expect((await optimize(f.snapshot, {}, defaultConstraints)).original.totalCents).toBe(4000);
    f.snapshot.fingerprint = 'changed';
    expect((await optimize(f.snapshot, {}, defaultConstraints)).original.status).toBe('incomplete');
  });
  it('máximo 5 solicitudes por defecto incluso con fallo; sin ganador verificado con costes pendientes', async () => {
    const f = syntheticFixture(); const calls = vi.fn(async () => undefined);
    const quoteProviders: QuoteProvider[] = ['aliexpress', 'amazon-es'].map(marketplaceId => ({ marketplaceId, quote: calls }));
    const result = await optimize(f.snapshot, f.offers, f.constraints, { ...f.options, quoteProviders });
    expect(calls.mock.calls.length).toBeLessThanOrEqual(5); expect(result.quoteRequests).toBe(calls.mock.calls.length);
    expect(result.plans[0]!.status).toBe('incomplete');
  });
  it.each([0, 5])('no usa un total provisional si la recotización no está disponible (presupuesto %d)', async maxQuoteRequests => {
    const f = setup();
    f.snapshot.lines = [f.a]; // Estimación local de 1000 céntimos.
    const alternative = offer(f.a, 'alternativa', 1100, 'amazon-es');
    const quote = vi.fn(async () => undefined);
    const result = await optimize(f.snapshot, { a: [alternative] }, defaultConstraints, {
      ...f.options, maxQuoteRequests, quoteProviders: [{ marketplaceId: 'aliexpress', quote }],
    });
    expect(quote).toHaveBeenCalledTimes(maxQuoteRequests === 0 ? 0 : 1);
    expect(result.original.status).toBe('incomplete');
    expect(result.original).not.toHaveProperty('totalCents');
    expect(result.plans[0]).toMatchObject({ kind: 'single-external', totalCents: 1100 });
  });
  it('proveedor sintético reproduce §7.4 cuando se autoriza presupuesto suficiente', async () => {
    const f = syntheticFixture();
    const result = await optimize(f.snapshot, f.offers, f.constraints, { ...f.options, quoteProviders: syntheticProviders(f), maxQuoteRequests: 20 });
    expect(result.plans[0]).toMatchObject({ totalCents: 1950, status: 'checkout-observed' });
  });
  it('fallo del proveedor devuelve incompleto sin fallar toda la comparación', async () => {
    const f = setup();
    const result = await optimize(f.snapshot, f.alternatives, defaultConstraints, { ...f.options,
      quoteProviders: [{ marketplaceId: 'amazon-es', quote: async () => { throw new Error('SINTÉTICO'); } }] });
    expect(result.plans[0]!.totalCents).toBe(1600);
  });
  it('grupos se acotan a envío y tienda; unknown o inferido no cuenta como confirmado', async () => {
    const f = setup(), selections = f.snapshot.lines.map(l => ({ lineId: l.lineId, offer: originalOffer(l, f.snapshot), quantity: 1 }));
    const result = await evaluatePlan(f.snapshot, selections, defaultConstraints, f.options);
    expect(confirmedGroupCount(result)).toBeUndefined();
    result.quotes[0]!.groups = ['shipment-a', 'shipment-b'].map(consignmentId => ({ consignmentId, groupId: 'same-category', evidence: 'explicit', source: 'SINTÉTICO', observedAt: capturedAt }));
    expect(confirmedGroupCount(result)).toBe(2);
    result.quotes[0]!.groups[0]!.evidence = 'inferred'; expect(confirmedGroupCount(result)).toBeUndefined();
  });
});
describe('AC03: referencia independiente de fuerza bruta y límites', () => {
  it('40 cestas pequeñas: mínimo frente a enumeración independiente con envío, cupón y mínimos', async () => {
    for (let seed = 1; seed <= 40; seed++) {
      const lines = Array.from({ length: 3 }, (_, i) => line(`l${i}`, 400 + ((seed * (i + 1) * 37) % 800)));
      const snapshot: CartSnapshot = { fingerprint: `SINTETICO-${seed}`, market: 'ES-peninsula', capturedAt, lines };
      const offers: Record<string, Offer[]> = {};
      const matching: NonNullable<OptimizerOptions['matching']> = {};
      for (const [i, l] of lines.entries()) {
        offers[l.lineId] = [offer(l, `external-${i}`, 100 + ((seed * (i + 2) * 17) % 900), 'amazon-es'), offer(l, `ali-${i}`, 200 + ((seed * (i + 3) * 29) % 700))];
        matching[l.lineId] = { packSize: 1, condition: 'new' };
      }
      const shipping = (seed % 4) * 150, threshold = 500 + (seed % 5) * 200, minimum = (seed % 3) * 200, coupon = (seed % 4) * 50;
      let expected = Infinity;
      const choices = lines.map(l => [originalOffer(l, snapshot), ...offers[l.lineId]!]);
      for (const a of choices[0]!) for (const b of choices[1]!) for (const c of choices[2]!) {
        let ali = 0, amazon = 0; let usesAmazon = false;
        for (const o of [a, b, c]) { if (o.marketplaceId === 'amazon-es') { amazon += o.unitPriceCents!; usesAmazon = true; } else ali += o.unitPriceCents!; }
        if (usesAmazon && amazon < minimum) continue;
        const total = ali + (usesAmazon ? amazon + (amazon >= threshold ? 0 : shipping) - (amazon >= 1000 ? coupon : 0) : 0);
        expected = Math.min(expected, total);
      }
      const result = await optimize(snapshot, offers, defaultConstraints, { matching, rules: [
        { marketplaceId: 'aliexpress', shippingCents: 0, finalCostsKnown: true },
        { marketplaceId: 'amazon-es', shippingCents: shipping, freeShippingAtCents: threshold, minimumItemsCents: minimum, finalCostsKnown: true,
          discounts: [{ id: 'SINTETICO', amountCents: coupon, minimumItemsCents: 1000 }] },
      ] });
      expect(result.algorithm).toBe('exhaustive'); expect(result.evaluated).toBe(27); expect(result.plans[0]!.totalCents, `seed ${seed}`).toBe(expected);
    }
  });
  it('beam es acotado y etiqueta heurística; no presupone óptimo global', async () => {
    const f = setup();
    const result = await optimize(f.snapshot, f.alternatives, defaultConstraints, { ...f.options, exhaustiveLimit: 1, beamWidth: 2, maxEvaluations: 2 });
    expect(result.algorithm).toBe('beam'); expect(result.evaluated).toBeLessThanOrEqual(2);
    expect(result.plans[0]!.explanation.join(' ')).toContain('no demuestra óptimo global');
    for (const value of [0, -1, 1.5]) await expect(optimize(f.snapshot, {}, defaultConstraints, { maxEvaluations: value })).rejects.toThrow();
  });
  it('SINTÉTICO · carrito grande (10 líneas): beam minimiza categorías aduaneras agrupando vendedor mismo HS y almacén UE', async () => {
    // Basado en la regla empírica observada en AliExpress ES (605 cént./categoría por envío no UE; 0 en almacén UE).
    const DUTY_PER_GROUP_CENTS = 605;
    const families = [
      { id: 'c1', hs: 'hs-8542', hub: 'seller-chips', base: 220 },
      { id: 'c2', hs: 'hs-8542', hub: 'seller-chips', base: 250 },
      { id: 'c3', hs: 'hs-8542', hub: 'seller-chips', base: 310 },
      { id: 'c4', hs: 'hs-8542', hub: 'seller-chips', base: 190 },
      { id: 'k1', hs: 'hs-8544', hub: 'seller-cables', base: 180 },
      { id: 'k2', hs: 'hs-8544', hub: 'seller-cables', base: 210 },
      { id: 'k3', hs: 'hs-8544', hub: 'seller-cables', base: 240 },
      { id: 's1', hs: 'hs-8536', hub: 'seller-switches', base: 160 },
      { id: 's2', hs: 'hs-8536', hub: 'seller-switches', base: 175 },
      { id: 's3', hs: 'hs-8536', hub: 'seller-switches', base: 205 },
    ];
    const hsByLine = Object.fromEntries(families.map(f => [f.id, f.hs]));
    const lines = families.map(f => ({ ...line(f.id, f.base), sellerId: `scattered-${f.id}` }));
    const snapshot: CartSnapshot = { fingerprint: 'SINTETICO-10-CAT', market: 'ES-peninsula', capturedAt, lines };
    const alternatives: Record<string, Offer[]> = {};
    const matching: NonNullable<OptimizerOptions['matching']> = {};
    for (const [i, f] of families.entries()) {
      const l = lines[i]!;
      alternatives[f.id] = [
        // Vendedor consolidado no UE (precio +40 cént., pero comparte envío y subpartida HS con su familia)
        { ...offer(l, f.hub, f.base + 40, 'aliexpress'), sellerId: f.hub, shipFrom: 'CN' },
        // Alternativa desde almacén europeo (+180 cént., pero 0 cént. de arancel de importación)
        { ...offer(l, `eu-${f.id}`, f.base + 180, 'amazon-es'), sellerId: 'eu-warehouse', shipFrom: 'ES' },
      ];
      matching[f.id] = { packSize: 1, condition: 'new' };
    }

    const aliQuoteProvider = {
      marketplaceId: 'aliexpress' as const,
      quote: async (selections: PlanSelection[]) => {
        const group = groupOrders(selections)[0]!;
        const itemsCents = selections.reduce((s, x) => s + x.offer.unitPriceCents! * x.quantity, 0);
        const consignmentId = selections[0]!.offer.sellerId ?? group.key;
        const uniqueHs = [...new Set(selections.map(x => hsByLine[x.lineId]!))];
        const dutyCents = uniqueHs.length * DUTY_PER_GROUP_CENTS;
        return checkout(snapshot, selections, {}, {
          itemsCents,
          shippingCents: 0,
          dutyCents,
          includedInTotal: ['items', 'shipping', 'duty'],
          totalCents: itemsCents + dutyCents,
          breakdownComplete: true,
          groups: uniqueHs.map(groupId => ({ consignmentId, groupId, evidence: 'observed' as const, source: 'SINTÉTICO', observedAt: capturedAt })),
        });
      },
    };

    const result = await optimize(snapshot, alternatives, defaultConstraints, {
      matching,
      beamWidth: 24,
      maxEvaluations: 400,
      maxQuoteRequests: 500,
      rules: [{ marketplaceId: 'amazon-es', shippingCents: 0, finalCostsKnown: true }],
      quoteProviders: [aliQuoteProvider],
    });

    const origGroups = confirmedGroupCount(result.original);
    const best = result.plans[0]!;
    const bestGroups = confirmedGroupCount(best);

    expect(result.algorithm).toBe('beam');
    expect(origGroups).toBe(10);
    // Original: 2140 productos + 10 * 605 = 8190 céntimos (81,90 €)
    expect(result.original.totalCents).toBe(8190);
    // Consolidado: 3 vendedores agrupados (3 * 605 = 1815) + 2540 = 4355 cént. o aún menos con almacén UE (3940 cént.)
    expect(best.totalCents).toBeLessThan(4400);
    expect(result.original.totalCents! - best.totalCents!).toBeGreaterThan(3800);
    // Verifica que todas las líneas se mantienen exactas y los grupos caen drásticamente (de 10 a <= 3 o 0 si todo UE)
    expect(best.selections).toHaveLength(10);
    if (bestGroups !== undefined) expect(bestGroups).toBeLessThanOrEqual(3);
  });
});
