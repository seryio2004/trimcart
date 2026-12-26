import type { CartLine } from '@cp/core';

const STOP_WORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'en', 'con', 'sin', 'para', 'por', 'al', 'a',
  'the', 'for', 'with', 'and', 'or', 'of', 'to', 'in', 'on', 'new', 'original', 'hot', 'pcs', 'lot', 'set', 'kit',
]);

const UNIT_TOKEN = /^\d+(?:\.\d+)?(?:v|mv|a|ma|w|mw|hz|khz|mhz|ghz|mm|cm|m|g|kg|mb|gb|tb|kb|mah|ohm|k|uf|nf|pf|bit|pin|pins|ch|pcs)$/i;

/** Solo abrevia títulos largos. La coincidencia se valida con la línea original. */
export function titleKeywords(title: string): string {
  const clean = title.replace(/\s+/gu, ' ').trim();
  if (clean.length <= 60) return clean;
  const tokens = clean.match(/[\p{L}\p{N}]+(?:[.+/-][\p{L}\p{N}]+)*/gu) ?? [];
  const seen = new Set<string>();
  const models: string[] = [];
  const words: string[] = [];
  for (const token of tokens) {
    const key = token.toLowerCase();
    if (seen.has(key) || STOP_WORDS.has(key) || UNIT_TOKEN.test(key)) continue;
    seen.add(key);
    if (token.length >= 4 && /\p{L}/u.test(token) && /\d/.test(token)) models.push(token);
    else words.push(token);
  }
  const picked: string[] = [];
  for (const token of [...models, ...words]) {
    if ([...picked, token].join(' ').length > 60) continue;
    picked.push(token);
    if (picked.length === 3) break;
  }
  return picked.join(' ') || clean.slice(0, 60);
}

// Solo atributos de una variante comercial de modelo inequívoco ya presente
// en el título. Nunca añadir texto de grabados, nombres ni otros campos libres.
const SKU_WORDS = new Set([
  'module', 'modulo', 'board', 'placa', 'kit', 'sensor', 'cable', 'with', 'con',
  'black', 'negro', 'blue', 'azul', 'red', 'rojo', 'white', 'blanco', 'green', 'verde',
]);
export function selectedSkuKeywords(line: CartLine): string | undefined {
  const skus = Object.entries(line.variant).filter(([k]) => k.trim().toLowerCase() === 'sku');
  if (skus.length !== 1) return undefined;
  const sku = skus[0]![1].normalize('NFKC').trim();
  // Rechazar contenido libre, email, enlaces, teléfonos y puntuación no comercial.
  if (!sku || sku.length > 60 || !/^[a-zA-Z0-9 .-]+$/.test(sku)) return undefined;
  const tokens = sku.split(/ +/);
  if (tokens.length > 3) return undefined;
  const titleTokens = new Set((line.title.match(/[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*/g) ?? []).map(t => t.toLowerCase()));
  const model = (token: string) => token.length >= 4 && /[a-z]/i.test(token) && /\d/.test(token) &&
    !UNIT_TOKEN.test(token) && titleTokens.has(token.toLowerCase());
  // Modelo seleccionado inequívoco + términos de una lista comercial cerrada.
  // Si aparece un modificador desconocido, no hay forma segura de enviarlo.
  if (!tokens.some(model) || tokens.some(t => !model(t) && !SKU_WORDS.has(t.toLowerCase()) && !(t.length <= 8 && UNIT_TOKEN.test(t)))) return undefined;
  return tokens.join(' ');
}
