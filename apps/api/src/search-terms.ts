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

/** Consulta pública mínima, no título/atributos libres del comprador. Un código
 * sirve para encontrar una ficha, nunca para certificar su identidad. */
export function commercialSearchTerm(line: Pick<CartLine, 'title'|'variant'|'gtin'|'brand'|'mpn'>): string | undefined {
  const gtin = line.gtin?.replace(/[ -]/g, '');
  if (gtin && /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(gtin)) return gtin;
  const cleanField = (s?: string) => s?.normalize('NFKC').trim();
  const brand = cleanField(line.brand), mpn = cleanField(line.mpn);
  if (brand && mpn && /^[\p{L}\p{N}.-]+(?: [\p{L}\p{N}.-]+){0,2}$/u.test(brand) && brand.length <= 40 &&
      /^[A-Z0-9][A-Z0-9.+/-]{0,39}$/i.test(mpn) && !/\d{8,}/.test(mpn)) return `${brand} ${mpn}`;
  const title = line.title.normalize('NFKC').trim();
  // No deducir búsquedas de títulos con texto personalizado, datos de contacto o enlaces.
  if (/@|https?:|www\.|\d[\d ()+-]{7,}\d|personaliz|custom|gravado|grabado|engraving|nombre|name:|direcci[oó]n|address/i.test(title)) return undefined;
  const sku = selectedSkuKeywords(line);
  if (sku) return sku;
  const tokens = title.match(/[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*/g) ?? [];
  const models = [...new Set(tokens.filter(t => t.length >= 4 && t.length <= 24 && /[a-z]/i.test(t) && /\d/.test(t) && !UNIT_TOKEN.test(t)))];
  if (models.length === 1) return models[0];
  // Títulos genéricos solo si todos sus términos son de vocabulario comercial cerrado.
  const words = new Set([...SKU_WORDS, 'usb','c','a','hdmi','cable','cables','adaptador','adapter','charger','cargador','power','fuente','alimentacion','alimentación','connector','conector','resistor','resistencia','capacitor','condensador','battery','bateria','batería','switch','interruptor','mouse','raton','ratón','keyboard','teclado']);
  if (tokens.length && tokens.length <= 5 && tokens.every(t => words.has(t.toLowerCase()) || STOP_WORDS.has(t.toLowerCase()) || UNIT_TOKEN.test(t))) return tokens.join(' ');
  return undefined;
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
    'ebay-es': q ? `https://www.ebay.es/sch/i.html?_nkw=${q}` : 'https://www.ebay.es/' };
  return EXTERNAL_STORES.filter(id => enabled.includes(id)).map(marketplaceId => ({ marketplaceId, url: urls[marketplaceId],
    query: query ?? null, mode:'assisted' as const, status:'not-queried' as const }));
}
