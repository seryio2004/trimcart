import type { CartLine, CartSnapshot, Offer, PlanSelection, ProviderStatus, PurchasePlan, UserConstraints } from '../domain/types';
import { matchOffer, type MatchRequirements } from '../matching';
import { cents, multiplyCents, quoteTotal, savings, sumOrderTotals } from '../pricing';
import { evaluateOrders, groupOrders, offerKey, selectionKey, type EvaluationOptions } from './orders';
export * from './orders';

export interface OptimizerOptions extends EvaluationOptions {
  matching?: Record<string, MatchRequirements>;
  /** Aprobación explícita por línea para compatibles/inciertos. */
  approvedOffers?: Record<string, readonly string[]>;
  maxAlternativesPerMarketplace?: number;
  exhaustiveLimit?: number;
  beamWidth?: number;
  maxEvaluations?: number;
  maxQuoteRequests?: number;
  coverage?: Record<string, ProviderStatus>;
}
export interface OptimizationResult {
  original: PurchasePlan;
  plans: PurchasePlan[];
  /** Incluye incompletos y escenarios externos no seleccionados como propuesta. */
  evaluatedPlans: PurchasePlan[];
  evaluated: number;
  algorithm: 'exhaustive' | 'beam';
  quoteRequests: number;
  label: 'mejor combinación evaluada';
}
export const defaultConstraints: UserConstraints = {
  exactMatchesOnly: true, lockedLineIds: [], includeEuWarehouses: true, minSavingsCents: 0,
  enabledMarketplaces: ['aliexpress', 'amazon-es'], ownedMemberships: [],
};
export function originalOffer(line: CartLine, snapshot: CartSnapshot): Offer {
  const { lineId: _lineId, quantity: _quantity, selected: _selected, locked: _locked, ...fields } = line;
  return { ...fields, match: 'exact', retrievedAt: snapshot.capturedAt, evidence: 'observed' };
}
function isOriginal(s: PlanSelection, snapshot: CartSnapshot): boolean {
  const line = snapshot.lines.find(l => l.lineId === s.lineId)!;
  return offerKey(s.offer) === offerKey(originalOffer(line, snapshot));
}
export function countChanges(plan: PurchasePlan, snapshot: CartSnapshot): number {
  return plan.selections.filter(s => !isOriginal(s, snapshot)).length;
}
function naturalKind(selections: PlanSelection[], snapshot: CartSnapshot): PurchasePlan['kind'] {
  if (selections.every(s => isOriginal(s, snapshot))) return 'original';
  const stores = new Set(selections.map(s => s.offer.marketplaceId));
  return stores.size > 1 ? 'mixed' : stores.has('aliexpress') ? 'aliexpress-optimized' : 'single-external';
}
export async function evaluatePlan(snapshot: CartSnapshot, selections: PlanSelection[], constraints: UserConstraints = defaultConstraints,
  options: EvaluationOptions = {}): Promise<PurchasePlan> {
  const selected = snapshot.lines.filter(l => l.selected);
  const ids = new Set(selections.map(s => s.lineId));
  if (ids.size !== selections.length || selections.length !== selected.length ||
    selected.some(l => !selections.some(s => s.lineId === l.lineId && s.quantity === l.quantity))) throw new Error('Debe haber una oferta por línea seleccionada con su cantidad original');
  if (selections.some(s => {
    const line = selected.find(l => l.lineId === s.lineId)!;
    return (line.locked || constraints.lockedLineIds.includes(line.lineId)) && !isOriginal(s, snapshot);
  })) throw new Error('Línea bloqueada');
  const { quotes, missingCosts } = await evaluateOrders(snapshot, selections, constraints, options);
  const baseline = snapshot.baseline;
  if (baseline && selections.length > 0 && selections.every(s => isOriginal(s, snapshot)) &&
    selections.every(s => s.offer.marketplaceId === baseline.marketplaceId) &&
    !options.contextKey && baseline.fingerprint === snapshot.fingerprint && baseline.market === snapshot.market && baseline.currency === 'EUR') {
    const age = Date.parse(options.asOf ?? snapshot.capturedAt) - Date.parse(baseline.observedAt);
    if (Number.isFinite(age) && age >= 0 && age <= (options.maxQuoteAgeMs ?? 900_000) &&
      !missingCosts.some(reason => reason.startsWith('Stock insuficiente'))) {
      quoteTotal(baseline);
      quotes.splice(0, quotes.length, baseline); missingCosts.splice(0);
    }
  }
  const total = missingCosts.length ? undefined : selections.length ? sumOrderTotals(quotes) : 0;
  return { id: selectionKey(selections), kind: naturalKind(selections, snapshot), selections, quotes, missingCosts,
    ...(total === undefined ? {} : { totalCents: total }),
    status: total === undefined ? 'incomplete' : quotes.length && quotes.every(q => q.status === 'checkout-observed') ? 'checkout-observed' : 'estimated',
    coverage: { aliexpress: 'not-queried', 'amazon-es': 'not-queried' }, explanation: ['mejor combinación evaluada', 'Coste conjunto por pedido; sin garantía de cobertura exhaustiva.'] };
}
function candidates(line: CartLine, snapshot: CartSnapshot, offers: readonly Offer[], constraints: UserConstraints, options: OptimizerOptions): Offer[] {
  const original = originalOffer(line, snapshot);
  if (line.locked || constraints.lockedLineIds.includes(line.lineId)) return [original];
  const seen = new Set([offerKey(original)]), counts = new Map<string, number>();
  const result = [original];
  const valid = offers.filter(offer => {
    if (!constraints.enabledMarketplaces.includes(offer.marketplaceId) || offer.match === 'rejected') return false;
    if (offer.availableQuantity !== undefined && offer.availableQuantity < line.quantity) return false;
    if (constraints.minSellerRating !== undefined && (offer.rating === undefined || offer.rating < constraints.minSellerRating)) return false;
    if (constraints.maxDeliveryDate !== undefined && (!offer.deliveryEstimate || !Number.isFinite(Date.parse(offer.deliveryEstimate)) || Date.parse(offer.deliveryEstimate) > Date.parse(constraints.maxDeliveryDate))) return false;
    if (!constraints.includeEuWarehouses && offer.shipFrom && ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK', 'EU'].includes(offer.shipFrom.toUpperCase())) return false;
    if (offer.conditions?.some(c => !constraints.ownedMemberships.includes(c))) return false;
    const match = matchOffer(line, offer, options.matching?.[line.lineId]);
    if (match.level === 'rejected') return false;
    const approved = options.approvedOffers?.[line.lineId]?.includes(offerKey(offer));
    return (match.level === 'exact' && offer.match === 'exact') || (!constraints.exactMatchesOnly && approved === true);
  });
  // Igual identificador con precios contradictorios: conservar el más conservador, nunca el más barato por accidente.
  valid.sort((a, b) => (a.unitPriceCents ?? Infinity) - (b.unitPriceCents ?? Infinity) || offerKey(a).localeCompare(offerKey(b)));
  const dedup = new Map<string, Offer>();
  for (const offer of valid) {
    const key = offerKey(offer), previous = dedup.get(key);
    if (!previous || offer.unitPriceCents === undefined || (previous.unitPriceCents !== undefined && offer.unitPriceCents > previous.unitPriceCents)) dedup.set(key, offer);
  }
  for (const offer of [...dedup.values()].sort((a, b) => (a.unitPriceCents ?? Infinity) - (b.unitPriceCents ?? Infinity) || offerKey(a).localeCompare(offerKey(b)))) {
    const key = offerKey(offer), count = counts.get(offer.marketplaceId) ?? 0;
    if (!seen.has(key) && count < (options.maxAlternativesPerMarketplace ?? 3)) {
      seen.add(key); counts.set(offer.marketplaceId, count + 1); result.push(offer);
    }
  }
  return result;
}
function compare(a: PurchasePlan, b: PurchasePlan): number {
  return Number(a.status === 'incomplete') - Number(b.status === 'incomplete') ||
    (a.totalCents ?? Infinity) - (b.totalCents ?? Infinity) || a.id.localeCompare(b.id);
}
export function confirmedGroupCount(plan: PurchasePlan): number | undefined {
  const groups = new Set<string>();
  if (!plan.quotes.length || plan.status === 'incomplete') return undefined;
  for (const quote of plan.quotes) {
    if (!quote.groups?.length) return undefined;
    for (const group of quote.groups) {
      if (!group.groupId || !group.consignmentId || !['explicit', 'observed'].includes(group.evidence)) return undefined;
      groups.add(JSON.stringify([quote.marketplaceId, quote.orderGroupId, group.consignmentId, group.groupId]));
    }
  }
  return groups.size;
}
function positiveInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`Límite inválido: ${name}`);
  return value;
}
export async function optimize(snapshot: CartSnapshot, offersByLine: Readonly<Record<string, readonly Offer[]>>,
  constraints: UserConstraints = defaultConstraints, options: OptimizerOptions = {}): Promise<OptimizationResult> {
  if (new Set(snapshot.lines.map(l => l.lineId)).size !== snapshot.lines.length) throw new Error('lineId duplicado');
  if (cents(constraints.minSavingsCents) < 0) throw new RangeError('Ahorro mínimo negativo');
  if (constraints.maxDeliveryDate && !Number.isFinite(Date.parse(constraints.maxDeliveryDate))) throw new Error('Fecha límite inválida');
  const lines = snapshot.lines.filter(l => l.selected);
  for (const line of lines) multiplyCents(0, line.quantity);
  const limit = positiveInteger(options.exhaustiveLimit ?? 4096, 'exhaustiveLimit');
  const width = positiveInteger(options.beamWidth ?? 64, 'beamWidth');
  const budget = positiveInteger(options.maxEvaluations ?? 10_000, 'maxEvaluations');
  positiveInteger(options.maxAlternativesPerMarketplace ?? 3, 'maxAlternativesPerMarketplace');
  const quoteBudget = options.maxQuoteRequests ?? 5;
  if (!Number.isSafeInteger(quoteBudget) || quoteBudget < 0) throw new RangeError('Presupuesto de cotización inválido');
  const choices = lines.map(l => candidates(l, snapshot, offersByLine[l.lineId] ?? [], constraints, options));
  const combinations = choices.reduce((n, c) => Math.min(Number.MAX_SAFE_INTEGER, n * c.length), 1);
  const algorithm = combinations <= Math.min(limit, budget) ? 'exhaustive' : 'beam';
  let baskets: PlanSelection[][] = [[]];
  for (let i = 0; i < lines.length; i++) {
    const expanded = baskets.flatMap(basket => choices[i]!.map(offer => [...basket, { lineId: lines[i]!.lineId, offer, quantity: lines[i]!.quantity }]));
    if (algorithm === 'beam') {
      const score = (basket: PlanSelection[]) => basket.reduce((sum, s) => sum + (s.offer.unitPriceCents === undefined ? Number.MAX_SAFE_INTEGER / Math.max(1, lines.length) : multiplyCents(s.offer.unitPriceCents, s.quantity)), 0);
      expanded.sort((a, b) => score(a) - score(b) || selectionKey(a).localeCompare(selectionKey(b)));
      // Reservar diversidad de plataformas además del mejor precio publicitario parcial.
      const diverse = new Map<string, PlanSelection[]>();
      for (const basket of expanded) {
        const key = [...new Set(basket.map(s => s.offer.marketplaceId))].sort().join('|');
        if (!diverse.has(key)) diverse.set(key, basket);
      }
      baskets = [...new Map([...diverse.values(), ...expanded].map(b => [selectionKey(b), b])).values()].slice(0, Math.min(width, budget));
    } else baskets = expanded;
  }
  const originalSelections = lines.map(line => ({ lineId: line.lineId, offer: originalOffer(line, snapshot), quantity: line.quantity }));
  const originalId = selectionKey(originalSelections);
  const all = new Map([[originalId, originalSelections], ...baskets.map(b => [selectionKey(b), b] as const)]);
  const plans: PurchasePlan[] = [];
  // Evaluación en memoria: ninguna solicitud de red durante la enumeración.
  const localOptions = { ...options, quoteProviders: [] };
  for (const basket of [...all.values()].slice(0, algorithm === 'exhaustive' ? budget : Math.min(width, budget))) {
    plans.push(await evaluatePlan(snapshot, basket, constraints, localOptions));
  }
  let quoteRequests = 0;
  if (options.quoteProviders?.length) {
    const cached = new Map<string, Awaited<ReturnType<NonNullable<EvaluationOptions['quoteProviders']>[number]['quote']>>>();
    const providers = options.quoteProviders.map(provider => ({ marketplaceId: provider.marketplaceId,
      quote: async (selections: PlanSelection[], market: string) => {
        const key = JSON.stringify([provider.marketplaceId, market, options.contextKey, selectionKey(selections)]);
        if (cached.has(key)) return cached.get(key);
        if (quoteRequests >= quoteBudget) return undefined;
        quoteRequests++;
        const quote = await provider.quote(selections, market);
        cached.set(key, quote);
        return quote;
      } }));
    const indexByPlan = new Map(plans.map((plan, index) => [plan, index] as const));
    const ranked = [...plans].sort(compare);
    const shortlist = [...new Set([plans.find(p => p.id === originalId)!, ranked[0]!,
      ranked.find(p => p.selections.every(s => s.offer.marketplaceId === 'aliexpress')),
      ranked.find(p => p.kind === 'mixed'), ranked.find(p => p.kind === 'single-external'), ...ranked].filter((p): p is PurchasePlan => !!p))];
    // Todas las cestas que dependan del proveedor quedan incompletas si no se pudieron cotizar.
    for (const plan of shortlist) {
      if (!groupOrders(plan.selections, options).some(g => providers.some(p => p.marketplaceId === g.selections[0]!.offer.marketplaceId))) continue;
      // La evaluación reemplaza la provisional: una cotización incompleta ya no tiene total.
      plans[indexByPlan.get(plan)!] = await evaluatePlan(snapshot, plan.selections, constraints, { ...options, quoteProviders: providers });
    }
  }
  const coverage: PurchasePlan['coverage'] = { aliexpress: 'not-queried', 'amazon-es': 'not-queried', ...options.coverage };
  for (const store of constraints.enabledMarketplaces) coverage[store] ??= 'not-queried';
  for (const plan of plans) {
    plan.coverage = { ...coverage };
    plan.explanation.push(algorithm === 'beam' ? 'Búsqueda beam acotada; no demuestra óptimo global.' : 'Enumeración exhaustiva de los candidatos admitidos.');
    if (plan.status === 'incomplete') plan.explanation.push('Costes pendientes: no es ganador verificado.');
  }
  const original = plans.find(p => p.id === originalId)!;
  const sorted = [...plans].sort(compare);
  const complete = sorted.filter(p => p.status !== 'incomplete');
  const eligible = complete.filter(p => original.totalCents === undefined || (savings(original.totalCents, p.totalCents) ?? -Infinity) >= constraints.minSavingsCents);
  const best = eligible[0] ?? original;
  const ali = eligible.find(p => p.selections.every(s => s.offer.marketplaceId === 'aliexpress'));
  const fewChanges = [...eligible].sort((a, b) => countChanges(a, snapshot) - countChanges(b, snapshot) || compare(a, b))[0];
  const fewGroups = [...eligible].filter(p => confirmedGroupCount(p) !== undefined).sort((a, b) => confirmedGroupCount(a)! - confirmedGroupCount(b)! || compare(a, b))[0];
  const recommendations: PurchasePlan[] = [];
  for (const [plan, kind] of [[best, undefined], [ali, 'aliexpress-optimized'], [fewChanges, 'fewest-changes'], [fewGroups, 'fewest-groups']] as const) {
    if (!plan) continue;
    recommendations.push({ ...plan, kind: kind ?? plan.kind });
  }
  return { original, plans: recommendations, evaluatedPlans: sorted, evaluated: plans.length, algorithm, quoteRequests, label: 'mejor combinación evaluada' };
}
