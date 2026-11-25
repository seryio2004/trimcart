import { describe, expect, it } from 'vitest';
import { DUTY_RULES, fiscalEligibility, rulesAt, type FiscalContext } from '../src/duties';
import { defaultConstraints, evaluatePlan, optimize, type OptimizerOptions } from '../src/optimizer';
import { nextOperation, planTransaction, transitionOperation, type TransactionAuthorization } from '../src/transactions';
import { capturedAt, line, offer, syntheticFixture } from '../../../tests/fixtures/core.synthetic';

const fiscal: FiscalContext = {
  market: 'ES-peninsula', intrinsicValueCents: 10000, eligibleIossOrPostal: true, specialRegime: false,
  categories: [{ consignmentId: 'SINTETICO-S1', tariffCategory: 'SINTETICO-categoria-no-HS', evidence: 'explicit' }],
};
describe('duties: datos versionados; modo fiscal desactivado', () => {
  it('no aplica reglas ni calcula un recargo universal por defecto', () => {
    expect(rulesAt('2026-11-25', 'ES-peninsula')).toEqual([]);
    expect(fiscalEligibility(fiscal)).toBe('disabled');
    expect(Object.isFrozen(DUTY_RULES)).toBe(true);
    expect(DUTY_RULES.every(Object.isFrozen)).toBe(true);
  });
  it.each([
    ['2026-06-30', []], ['2026-07-01', [300]], ['2026-10-31', [300]],
    ['2026-11-01', [300, 200]], ['2028-06-30', [300, 200]], ['2028-07-01', [200]],
  ])('vigencia en %s (fin exclusivo)', (date, expected) => {
    expect(rulesAt(date, 'ES-peninsula', true).map(r => r.centsPerCategory)).toEqual(expected);
  });
  it('no traslada reglas a otros mercados ni acepta fechas inválidas', () => {
    expect(rulesAt('2026-11-25', 'ES-Canarias', true)).toEqual([]);
    for (const d of ['x', '2026-02-30', '2026-13-01']) expect(() => rulesAt(d, 'ES-peninsula', true)).toThrow();
  });
  it.each([
    { market: 'ES-Canarias' }, { intrinsicValueCents: 15001 }, { eligibleIossOrPostal: false }, { specialRegime: true },
  ])('régimen no soportado %j', patch => expect(fiscalEligibility({ ...fiscal, ...patch }, true)).toBe('unsupported'));
  it('umbral por envío: 150 EUR incluido, no se infiere del total de cesta', () => {
    expect(fiscalEligibility({ ...fiscal, intrinsicValueCents: 15000 }, true)).toBe('eligible');
    const context = { ...fiscal }; delete context.intrinsicValueCents;
    expect(fiscalEligibility(context, true)).toBe('unknown');
  });
  it('grupo desconocido o comercial no acredita clasificación', () => {
    expect(fiscalEligibility({ ...fiscal, categories: [] }, true)).toBe('unknown');
    expect(fiscalEligibility({ ...fiscal, categories: [{ ...fiscal.categories![0]!, evidence: 'inferred' }] }, true)).toBe('unknown');
  });
});
describe('transactions: planificación pura y registro seguro', () => {
  async function setup() {
    const fixture = syntheticFixture();
    const result = await optimize(fixture.snapshot, fixture.offers, fixture.constraints, fixture.options);
    const authorization: TransactionAuthorization = { confirmed: true, authorizedFingerprint: fixture.snapshot.fingerprint, currentFingerprint: fixture.snapshot.fingerprint };
    return { ...fixture, result, authorization };
  }
  it('añade/verifica sustituto antes de retirar/verificar original', async () => {
    const f = await setup(), plan = f.result.plans.find(p => p.kind === 'aliexpress-optimized')!;
    const before = JSON.stringify({ snapshot: f.snapshot, plan });
    const transaction = planTransaction(f.snapshot, plan, f.authorization);
    expect(transaction.operations.map(o => o.kind)).toEqual([
      'add-substitute', 'verify-substitute', 'remove-original', 'verify-removal',
      'add-substitute', 'verify-substitute', 'remove-original', 'verify-removal',
    ]);
    expect(transaction.operations.every(o => o.status === 'pending')).toBe(true);
    expect(JSON.stringify({ snapshot: f.snapshot, plan })).toBe(before);
    expect(transaction).toEqual(planTransaction(f.snapshot, plan, f.authorization));
  });
  it('compras externas solo lista; retirada requiere confirmación separada', async () => {
    const f = await setup(), mixed = f.result.plans[0]!;
    const transaction = planTransaction(f.snapshot, mixed, f.authorization);
    expect(transaction.externalShoppingList).toHaveLength(1);
    expect(transaction.operations.filter(o => o.lineId === 'b')).toEqual([]);
    const approved = planTransaction(f.snapshot, mixed, { ...f.authorization, confirmedExternalRemovalLineIds: ['b'] });
    expect(approved.operations.filter(o => o.lineId === 'b').map(o => o.kind)).toEqual(['remove-original', 'verify-removal']);
    expect(approved.operations.some(o => o.selection.offer.marketplaceId !== 'aliexpress')).toBe(false);
  });
  it.each(['confirmation', 'current', 'authorized', 'incomplete', 'locked', 'quantity', 'duplicate'] as const)('rechaza %s', async violation => {
    const f = await setup(), plan = structuredClone(f.result.plans[0]!);
    if (violation === 'confirmation') f.authorization.confirmed = false;
    if (violation === 'current') f.authorization.currentFingerprint = 'changed';
    if (violation === 'authorized') f.authorization.authorizedFingerprint = 'changed';
    if (violation === 'incomplete') plan.status = 'incomplete';
    if (violation === 'locked') f.snapshot.lines[0]!.locked = true;
    if (violation === 'quantity') plan.selections[0]!.quantity++;
    if (violation === 'duplicate') plan.selections[1]!.lineId = plan.selections[0]!.lineId;
    expect(() => planTransaction(f.snapshot, plan, f.authorization)).toThrow();
  });
  it('transiciones inmutables, ordenadas, idempotentes; fallo detiene', async () => {
    const f = await setup();
    let tx = planTransaction(f.snapshot, f.result.plans[0]!, f.authorization);
    const id = tx.operations[0]!.id;
    expect(nextOperation(tx)?.id).toBe(id);
    expect(() => transitionOperation(tx, id, 'verified')).toThrow();
    expect(() => transitionOperation(tx, tx.operations[1]!.id, 'applied')).toThrow();
    const old = tx;
    tx = transitionOperation(tx, id, 'applied');
    expect(old.operations[0]!.status).toBe('pending');
    expect(transitionOperation(tx, id, 'applied')).toBe(tx);
    tx = transitionOperation(tx, id, 'verified');
    expect(nextOperation(tx)?.id).toBe(tx.operations[1]!.id);
    tx = transitionOperation(tx, tx.operations[1]!.id, 'failed', 'SINTÉTICO: falta stock');
    expect(nextOperation(tx)).toBeUndefined();
    expect(tx.operations[1]!.error).toContain('SINTÉTICO');
    expect(() => transitionOperation(tx, tx.operations[2]!.id, 'applied')).toThrow('parcial');
    expect(() => transitionOperation(tx, 'missing', 'applied')).toThrow();
  });
  it('no permite modificaciones de otro carrito externo', async () => {
    const f = await setup(); f.snapshot.lines[0]!.marketplaceId = 'amazon-es';
    expect(() => planTransaction(f.snapshot, f.result.plans[0]!, f.authorization)).toThrow('externas');
  });
});
describe('verificación adicional de límites y evidencia', () => {
  it('beam con 50 líneas mantiene presupuesto y selección completa', async () => {
    const lines = Array.from({ length: 50 }, (_, i) => line(`a${i}`, 1000));
    const snapshot = { fingerprint: 'SINTETICO-BEAM', market: 'ES-peninsula', capturedAt, lines };
    const offers = Object.fromEntries(lines.map(l => [l.lineId, [offer(l, `cheap-${l.lineId}`, 100)]]));
    const options: OptimizerOptions = { matching: Object.fromEntries(lines.map(l => [l.lineId, { packSize: 1, condition: 'new' as const }])),
      beamWidth: 8, maxEvaluations: 5, rules: [{ marketplaceId: 'aliexpress', shippingCents: 0, finalCostsKnown: true }] };
    const result = await optimize(snapshot, offers, defaultConstraints, options);
    expect(result.algorithm).toBe('beam'); expect(result.evaluated).toBeLessThanOrEqual(5);
    expect(result.plans[0]!.selections).toHaveLength(50); expect(result.original.totalCents).toBe(50000);
  });
  it('no reduce grupos por encima del coste como objetivo primario; cuarto plan solo evidencia', async () => {
    const f = syntheticFixture();
    const qOptions: OptimizerOptions = { ...f.options, maxQuoteRequests: 20, quoteProviders: ['aliexpress', 'amazon-es'].map(marketplaceId => ({ marketplaceId,
      async quote(selections) {
        const { syntheticProviders } = await import('../../../tests/fixtures/core.synthetic');
        const q = await syntheticProviders(f).find(p => p.marketplaceId === marketplaceId)!.quote(selections, f.snapshot.market);
        if (!q) return undefined;
        const count = selections.every(s => s.offer.productId.startsWith('original-')) ? 1 : 3;
        q.groups = Array.from({ length: count }, (_, i) => ({ groupId: `SINTETICO-${i}`, consignmentId: 'SINTETICO-envio', evidence: 'observed', source: 'SINTÉTICO', observedAt: capturedAt }));
        return q;
      },
    })) };
    const result = await optimize(f.snapshot, f.offers, defaultConstraints, qOptions);
    expect(result.plans[0]!.totalCents).toBe(1950);
    expect(result.plans.find(p => p.kind === 'fewest-groups')!.totalCents).toBe(3750);
  });
  it('evaluar plan rechaza sustitución bloqueada, omisión y cantidades alteradas', async () => {
    const f = syntheticFixture();
    await expect(evaluatePlan(f.snapshot, [], defaultConstraints, f.options)).rejects.toThrow();
    f.snapshot.lines[0]!.locked = true;
    await expect(evaluatePlan(f.snapshot, [{ lineId: 'a', offer: f.aAlt, quantity: 1 }, { lineId: 'b', offer: f.bAlt, quantity: 1 }], defaultConstraints, f.options)).rejects.toThrow('bloqueada');
  });
});
