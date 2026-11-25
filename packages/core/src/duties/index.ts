/** Datos normativos de la especificación v1.1; no acreditan costes repercutidos por una tienda.
 * No se consultan ni aplican automáticamente. G0 y la validación fiscal real siguen pendientes.
 */
export interface DutyRule {
  id: string;
  version: string;
  market: 'ES-peninsula';
  startsOn: string;
  endsBefore?: string;
  centsPerCategory: number;
  kind: 'duty' | 'handling';
  source: string;
}
export const DUTY_RULES: readonly Readonly<DutyRule>[] = Object.freeze([
  Object.freeze({ id: 'eu-temporary-category', version: 'spec-1.1-2026-11-25', market: 'ES-peninsula',
    startsOn: '2026-07-01', endsBefore: '2028-07-01', centsPerCategory: 300, kind: 'duty',
    source: 'https://eur-lex.europa.eu/eli/reg/2026/382/oj/eng' }),
  Object.freeze({ id: 'aeat-category-handling', version: 'spec-1.1-2026-11-25', market: 'ES-peninsula',
    startsOn: '2026-11-01', centsPerCategory: 200, kind: 'handling',
    source: 'https://sede.agenciatributaria.gob.es/Sede/aduanas/comercio-electronico-pipe-envios-particulares/compras-internet-envios-particulares/envios-valor-hasta-150-euros.html' }),
]);
export function rulesAt(date: string, market: string, enabled = false): readonly Readonly<DutyRule>[] {
  if (!enabled) return [];
  const day = date.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day) throw new RangeError('Fecha inválida');
  return DUTY_RULES.filter(rule => rule.market === market && rule.startsOn <= day && (!rule.endsBefore || day < rule.endsBefore));
}
export interface FiscalContext {
  market: string;
  intrinsicValueCents?: number;
  eligibleIossOrPostal?: boolean;
  specialRegime?: boolean;
  /** Solo evidencia corroborada por envío. Las categorías comerciales no sirven. */
  categories?: { consignmentId: string; tariffCategory: string; evidence: 'explicit' | 'observed' | 'inferred' | 'unknown' }[];
}
/** Puerta de datos, no estimador de lo que cobra el checkout. No se integra en optimizer. */
export function fiscalEligibility(context: FiscalContext, enabled = false): 'disabled' | 'unsupported' | 'unknown' | 'eligible' {
  if (!enabled) return 'disabled';
  if (context.market !== 'ES-peninsula' || context.specialRegime || context.eligibleIossOrPostal === false ||
    (context.intrinsicValueCents !== undefined && context.intrinsicValueCents > 15000)) return 'unsupported';
  if (context.intrinsicValueCents === undefined || !Number.isSafeInteger(context.intrinsicValueCents) || context.intrinsicValueCents < 0 ||
    context.eligibleIossOrPostal !== true || context.specialRegime === undefined || !context.categories?.length || context.categories.some(c => !c.consignmentId || !c.tariffCategory || !['explicit', 'observed'].includes(c.evidence))) return 'unknown';
  return 'eligible';
}
