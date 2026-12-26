import type { CartLine } from '@cp/core';

const STOP_WORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'en', 'con', 'sin', 'para', 'por', 'al', 'a',
  'uds','ud','unids','unidades','piezas','lote','unid','unidad','nuevo','nueva','the', 'for', 'with', 'and', 'or', 'of', 'to', 'in', 'on', 'new', 'original', 'hot', 'pcs', 'lot', 'set', 'kit',
]);

const UNIT_TOKEN = /^(?:\d+(?:[.,]\d+)?(?:[-/x*]\d+(?:[.,]\d+)?)*(?:v|mv|a|ma|w|mw|hz|khz|mhz|ghz|mm|cm|m|g|kg|mb|gb|tb|kb|mah|ah|ohm|ohms|k|uf|nf|pf|bit|pin|pins|ch|pcs|awg|vdc|vac|db|rpm|ω)|(?:v|mv|a|ma|w|mw)\/\d+(?:[.,]\d+)?(?:v|mv|a|ma|w|mw)|\d+(?:[x×]\d+)+)$/i;

/** Solo abrevia títulos largos. La coincidencia se valida con la línea original. */
export function titleKeywords(title: string, limit = 3): string {
  const clean = title.replace(/\s+/gu, ' ').trim();
  if (clean.length <= 60) return clean;
  const tokens = clean.match(/[\p{L}\p{N}]+(?:[.+/-][\p{L}\p{N}]+)*/gu) ?? [];
  const seen = new Set<string>();
  const models: string[] = [];
  const words: string[] = [];
  for (const token of tokens) {
    const key = token.toLowerCase();
    if (seen.has(key) || STOP_WORDS.has(key) || UNIT_TOKEN.test(key) || /^\d+(?:[.,/+*-]\d+)*$/.test(key) || /^(?:unids?|uds?|pcs)\/(?:lote|set)$/.test(key)) continue;
    seen.add(key);
    if (token.length >= 4 && /\p{L}/u.test(token) && /\d/.test(token)) models.push(token);
    else words.push(token);
  }
  const picked: string[] = [];
  for (const token of [...models.slice(0, limit === 3 ? limit : Math.max(1,limit-2)), ...words]) {
    if ([...picked, token].join(' ').length > 60) continue;
    picked.push(token);
    if (picked.length === limit) break;
  }
  return picked.join(' ') || clean.slice(0, 60);
}

// Solo atributos de una variante comercial de modelo inequívoco ya presente
// en el título. Nunca añadir texto de grabados, nombres ni otros campos libres.
const SKU_WORDS = new Set([
  'module', 'modulo', 'board', 'placa', 'kit', 'sensor', 'cable', 'with', 'con',
  'black', 'negro', 'blue', 'azul', 'red', 'rojo', 'white', 'blanco', 'green', 'verde',
]);
export function selectedSkuKeywords(line: Pick<CartLine,'title'|'variant'>): string | undefined {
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

const unsafeQuery = (text:string) => /@|https?:|www\.|(?:[a-z0-9-]+\.)+(?:com|net|org|es|io|invalid|info|dev)(?:\b|\/)|\d[\d ()+-]{7,}\d|personaliz|custom|gravado|grabado|engraving|nombre|name:|direcci[oó]n|address/i.test(text);

/** Consulta pública mínima, no título/atributos libres del comprador. Un código
 * sirve para encontrar una ficha, nunca para certificar su identidad. */
export function commercialSearchTerm(line: Pick<CartLine, 'title'|'variant'|'gtin'|'brand'|'mpn'>): string | undefined {
  const gtin = line.gtin?.replace(/[ -]/g, '');
  if (gtin && /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(gtin)) return gtin;
  const cleanField = (s?: string) => s?.normalize('NFKC').trim();
  const brand = cleanField(line.brand), mpn = cleanField(line.mpn);
  if (brand && mpn && !unsafeQuery(brand) && !unsafeQuery(mpn) && /^[\p{L}\p{N}.-]+(?: [\p{L}\p{N}.-]+){0,2}$/u.test(brand) && brand.length <= 40 &&
      /^[A-Z0-9][A-Z0-9.+/-]*(?: [A-Z0-9][A-Z0-9.+/-]*){0,2}$/i.test(mpn) && mpn.length <= 40 && !/\d{8,}/.test(mpn) && !UNIT_TOKEN.test(mpn)) return `${brand} ${mpn}`;
  const title = line.title.normalize('NFKC').trim();
  // No deducir búsquedas de títulos con texto personalizado, datos de contacto o enlaces.
  if (unsafeQuery(title)) return undefined;
  const sku = selectedSkuKeywords(line);
  if (sku) return sku;
  // Acortar el título público con el mismo selector de términos del catálogo.
  // En referencias ambiguas se retienen varios modelos; el matching sigue sin
  // autorizar sustitución hasta confirmar identidad/variante de la ficha.
  const query = titleKeywords(title.replace(/[^\p{L}\p{N} .+\/-]/gu,' ').replace(/\s+/gu,' ').trim(),6);
  const tokens = query.match(/[\p{L}\p{N}]+(?:[.+/-][\p{L}\p{N}]+)*/gu) ?? [];
  if (!tokens.some(token => /\p{L}/u.test(token) && !UNIT_TOKEN.test(token) && !STOP_WORDS.has(token.toLowerCase()) && !/^(?:awg|ohm|v|mv|a|ma|w|mw|hz|khz|mhz|ghz|mm|cm|m|g|kg|mb|gb|tb|kb|mah|uf|nf|pf|bit|pin|pins|ch|pcs|db|rpm)$/i.test(token))) return undefined;
  return query;
}

export const EXTERNAL_STORES = ['amazon-es', 'pccomponentes', 'ebay-es'] as const;
export type ExternalStore = typeof EXTERNAL_STORES[number];
/** Los enlaces son rutas de navegación de las tiendas que ya usa el panel,
 * no peticiones de API. Solo se abren por decisión explícita del operador. */
export function externalSearchTargets(line: Pick<CartLine,'title'|'variant'|'gtin'|'brand'|'mpn'>, enabled: readonly string[] = EXTERNAL_STORES) {
  const query = commercialSearchTerm(line);
  const q = query ? encodeURIComponent(query) : undefined;
  const urls = { 'amazon-es': q ? `https://www.amazon.es/s?k=${q}` : 'https://www.amazon.es/',
    pccomponentes: q ? `https://www.pccomponentes.com/buscar/?query=${q}` : 'https://www.pccomponentes.com/',
    'ebay-es': q ? `https://www.ebay.es/sch/i.html?_nkw=${q}&_sop=15&LH_BIN=1&LH_PrefLoc=3` : 'https://www.ebay.es/' };
  return EXTERNAL_STORES.filter(id => enabled.includes(id)).map(marketplaceId => ({ marketplaceId, url: urls[marketplaceId],
    query: query ?? null, mode:'assisted' as const, status:'not-queried' as const }));
}
