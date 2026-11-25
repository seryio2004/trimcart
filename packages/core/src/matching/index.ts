import type { CartLine, MatchLevel, Offer } from '../domain/types';

export interface MatchRequirements {
  criticalAttributes?: string[];
  packSize?: number;
  condition?: Offer['condition'];
}
export interface MatchResult { level: MatchLevel; reasons: string[] }
export function normalizeText(text: string): string {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2').replace(/[^\p{L}\p{N}.]+/gu, ' ').trim().replace(/\s+/g, ' ');
}
/** Unidades físicas normalizadas, sin convertir unidades ambiguas ni categorías comerciales. */
export function normalizeAttribute(value: string): string {
  const factors: Record<string, [string, number]> = {
    mm: ['mm', 1], cm: ['mm', 10], m: ['mm', 1000],
    mv: ['mv', 1], v: ['mv', 1000], ma: ['ma', 1], a: ['ma', 1000],
    g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000],
  };
  return normalizeText(value.replace(/(^|[\s(])-(?=\d)/g, '$1negative ')).replace(/(\d+(?:\.\d+)?)\s*(mm|cm|mv|ma|kg|ml|m|v|a|g|l)\b/g, (_, n: string, unit: string) => {
    const [base, factor] = factors[unit]!;
    return `${Number((Number(n) * factor).toPrecision(12))}${base}`;
  });
}
const reference = (s: string) => normalizeText(s).replace(/[^\p{L}\p{N}]/gu, '');
const gtin = (s: string) => s.replace(/[\s-]/g, '').padStart(14, '0');
function validGtin(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '');
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(digits) || /^0+$/.test(digits)) return false;
  const data = digits.slice(0, -1).split('').reverse();
  const sum = data.reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - sum % 10) % 10 === Number(digits.at(-1));
}
function attributes(variant: Record<string, string>): Map<string, string> {
  return new Map(Object.entries(variant).map(([key, value]) => [normalizeText(key), normalizeAttribute(value)]));
}
export function matchOffer(line: CartLine, offer: Offer, requirements: MatchRequirements = {}): MatchResult {
  const rejected: string[] = [], missing: string[] = [];
  let identified = false;
  if (line.gtin && offer.gtin) {
    if (!validGtin(line.gtin) || !validGtin(offer.gtin)) missing.push('GTIN inválido');
    else if (gtin(line.gtin) !== gtin(offer.gtin)) rejected.push('GTIN diferente');
    else identified = true;
  }
  if (line.brand && offer.brand && reference(line.brand) !== reference(offer.brand)) rejected.push('Marca diferente');
  if (line.mpn && offer.mpn) {
    if (!reference(line.mpn) || !reference(offer.mpn)) missing.push('MPN inválido');
    else if (reference(line.mpn) !== reference(offer.mpn)) rejected.push('MPN diferente');
    else if (line.brand && offer.brand && reference(line.brand) && reference(offer.brand)) identified = true;
    else missing.push('Marca ausente para validar MPN');
  }
  const models = (text: string) => normalizeText(text).match(/\besp\s*[- ]?\s*(32|8266)\b/g)?.map(reference) ?? [];
  const a = models(line.title), b = models(offer.title);
  if (a.length && b.length && !a.some(model => b.includes(model))) rejected.push('Familia incompatible ESP32/ESP8266');
  const expected = attributes(line.variant), candidate = attributes(offer.variant);
  const critical = new Set([...expected.keys(), ...(requirements.criticalAttributes ?? []).map(normalizeText)]);
  for (const key of critical) {
    if (!expected.get(key) || !candidate.get(key)) missing.push(`Atributo crítico ausente: ${key}`);
    else if (expected.get(key) !== candidate.get(key)) rejected.push(`Variante incompatible: ${key}`);
  }
  if (offer.packSize === undefined || requirements.packSize === undefined) missing.push('Pack sin confirmar');
  else if (!Number.isSafeInteger(offer.packSize) || offer.packSize <= 0 || offer.packSize !== requirements.packSize) rejected.push('Pack incompatible');
  if (!requirements.condition || requirements.condition === 'unknown' || !offer.condition || offer.condition === 'unknown') missing.push('Estado sin confirmar');
  else if (offer.condition !== requirements.condition) rejected.push('Estado incompatible');
  if (rejected.length) return { level: 'rejected', reasons: rejected };
  if (missing.length) return { level: 'uncertain', reasons: missing };
  if (identified) return { level: 'exact', reasons: ['Referencia universal y atributos confirmados'] };
  const sameText = normalizeText(line.title) === normalizeText(offer.title);
  return { level: sameText ? 'compatible' : 'uncertain', reasons: ['Sin referencia universal inequívoca; requiere selección manual'] };
}
