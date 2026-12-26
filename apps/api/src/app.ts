/**
 * Servidor local (ADR-0003): eBay Browse opcional y catálogo SINTÉTICO para los demás proveedores.
 */
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { SYNTHETIC, demoSnapshot } from './catalog';
import { AliCatalog } from './aliexpress';
import { winningCart } from './winners';
import { cartEvidence, type CartEvidence } from './cart-evidence';
import { AliBatches } from './ali-batches';
import { EbayProvider } from './ebay';
import { HttpError, isRecord, parseLine, collectOffers, responseLabel, analyze as runCart, compareProduct as runProduct, marketplaces as stores } from './comparison';
export { HttpError, parseLine, parseSnapshot, parseConstraints, findOffers } from './comparison';

const MAX_BODY = 256 * 1024;
const PUBLIC_DIR = fileURLToPath(new URL('../../api/public/', import.meta.url));
let defaultEbay: EbayProvider | undefined;
const ebayProvider = () => defaultEbay ??= new EbayProvider();
export const analyze = (body: unknown, ebay = ebayProvider(), catalog?: AliCatalog) => runCart(body, ebay, catalog);
const batches = new WeakMap<AliCatalog, AliBatches>();
function batchesFor(ali: AliCatalog | undefined) {
  if (!ali) return undefined;
  let cache = batches.get(ali);
  if (!cache) { cache = new AliBatches(); batches.set(ali, cache); }
  return cache;
}
export const compareProduct = (body: unknown, ebay = ebayProvider()) => runProduct(body, ebay);
export const marketplaces = (ebay = ebayProvider()) => stores(ebay);

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'Cuerpo demasiado grande');
    chunks.push(chunk as Buffer);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
  catch { throw new HttpError(400, 'JSON inválido'); }
}

/** Solo la extensión y páginas locales. Nunca credenciales (sin Allow-Credentials). */
export function allowedOrigin(origin: string | undefined): string | undefined {
  if (!origin) return undefined;
  if (/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) return origin;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return origin;
  return undefined;
}

function send(res: ServerResponse, status: number, body: unknown, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

export async function handle(req: IncomingMessage, res: ServerResponse, ebay = ebayProvider(), begin?: () => (cart: ReturnType<typeof winningCart>, evidence: CartEvidence) => void, ali?: AliCatalog): Promise<void> {
  if (req.headers.host && !/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.headers.host))
    return send(res, 403, { error: 'Servidor local únicamente' });
  const origin = allowedOrigin(req.headers.origin);
  if (req.headers.origin && !origin) return send(res, 403, { error: 'Origen no permitido' });
  if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.writeHead(204); res.end(); return;
  }
  const path = (req.url ?? '/').split('?')[0];
  try {
    if (req.method === 'GET' && path === '/health') return send(res, 200, { ok: true, mode: SYNTHETIC, version: 1 });
    if (req.method === 'GET' && path === '/api/marketplaces') return send(res, 200, { label: SYNTHETIC, marketplaces: marketplaces(ebay) });
    if (req.method === 'GET' && path === '/api/demo-cart') return send(res, 200, { label: SYNTHETIC, snapshot: demoSnapshot() });
    if (req.method === 'POST' && path === '/api/offers') {
      const body = await readBody(req);
      const line = parseLine(isRecord(body) ? body.line : undefined);
      return send(res, 200, { label: responseLabel(ebay), ...await collectOffers(line, new Date().toISOString(), ebay, ebay.budget()) });
    }
    if (req.method === 'POST' && path === '/api/clear-optimized-cart' && origin?.startsWith('chrome-extension://')) {
      begin?.();
      batchesFor(ali)?.clear(origin);
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && path === '/api/analyze') {
      const publish = origin?.startsWith('chrome-extension://') ? begin?.() : undefined;
      const body = await readBody(req);
      const cache = batchesFor(ali);
      if (!cache && isRecord(body) && body.aliBatchId !== undefined)
        throw new HttpError(409,'La tanda ya no está disponible. Vuelve a optimizar la cesta.');
      const batch = cache?.begin(body, origin, ali, ebay);
      try {
        const result = await runCart(body, ebay, ali, batch?.attempts);
        const summary = batch?.finish(result);
        if (publish) publish(winningCart(result), cartEvidence(result, summary));
        return send(res, 200, { ...result, ...(summary ? { aliBatch: summary } : {}), sharedWithMcp: !!publish });
      } catch (error) { batch?.abort(); throw error; }
    }
    if (req.method === 'POST' && path === '/api/compare-product') return send(res, 200, await runProduct(await readBody(req), ebay, ali));
    if (req.method === 'GET' && (path === '/' || path === '/demo/carrito-aliexpress')) {
      return send(res, 200, await readFile(`${PUBLIC_DIR}aliexpress-cart.html`, 'utf8'), 'text/html; charset=utf-8');
    }
    return send(res, 404, { error: 'No encontrado' });
  } catch (error) {
    if (error instanceof HttpError) return send(res, error.status, { error: error.message });
    // Do not log request/upstream errors: they may contain confidential data.
    return send(res, 500, { error: 'Error interno' });
  }
}
