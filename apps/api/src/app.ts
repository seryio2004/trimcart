/**
 * Servidor local de demostración (ADR-0003). Solo escucha en 127.0.0.1, no guarda nada y no hace peticiones a tiendas.
 * Todas las ofertas proceden del catálogo SINTÉTICO hasta que haya APIs autorizadas (eBay Browse API vía proxy).
 */
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import {
  defaultConstraints, matchOffer, optimize,
  type CartLine, type CartSnapshot, type MatchRequirements, type Offer, type ProviderStatus, type UserConstraints,
} from '@cp/core';
import { CATALOG, DEMO_RULES, MARKETPLACES, SYNTHETIC, demoSnapshot } from './catalog';

const MAX_BODY = 256 * 1024;
const MAX_LINES = 50;
const PUBLIC_DIR = fileURLToPath(new URL('../public/', import.meta.url));

export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown, max = 500): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const optionalString = (v: unknown, max = 500) => v === undefined || (typeof v === 'string' && v.length <= max);

/** Valida y copia solo los campos del contrato; descarta cualquier otro (no aceptar datos personales). */
export function parseLine(v: unknown): CartLine {
  if (!isRecord(v)) throw new HttpError(400, 'Línea inválida');
  const { lineId, marketplaceId, productId, title, quantity, selected, locked, url, unitPriceCents, variant } = v;
  if (!isString(lineId, 100) || !isString(marketplaceId, 50) || !isString(productId, 200) || !isString(title) || !isString(url, 2000))
    throw new HttpError(400, 'Línea sin identificadores obligatorios');
  if (!Number.isSafeInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 999) throw new HttpError(400, 'Cantidad inválida');
  if (unitPriceCents !== undefined && (!Number.isSafeInteger(unitPriceCents) || (unitPriceCents as number) < 0)) throw new HttpError(400, 'Precio inválido');
  if (!isRecord(variant ?? {}) || Object.values(variant ?? {}).some(x => typeof x !== 'string')) throw new HttpError(400, 'Variante inválida');
  for (const key of ['skuId', 'sellerId', 'gtin', 'mpn', 'brand', 'imageUrl'] as const) {
    if (!optionalString(v[key], key === 'imageUrl' ? 2000 : 200)) throw new HttpError(400, `Campo inválido: ${key}`);
  }
  const line: CartLine = { lineId, marketplaceId, productId, title, url, quantity: quantity as number,
    selected: selected !== false, locked: locked === true, variant: { ...(variant as Record<string, string> | undefined) } };
  if (unitPriceCents !== undefined) line.unitPriceCents = unitPriceCents as number;
  for (const key of ['skuId', 'sellerId', 'gtin', 'mpn', 'brand', 'imageUrl'] as const) {
    const value = v[key];
    if (typeof value === 'string' && value) line[key] = value;
  }
  return line;
}

export function parseSnapshot(v: unknown): CartSnapshot {
  if (!isRecord(v) || !Array.isArray(v.lines)) throw new HttpError(400, 'Carrito inválido');
  if (v.lines.length > MAX_LINES) throw new HttpError(413, `Máximo ${MAX_LINES} líneas`);
  const lines = v.lines.map(parseLine);
  if (new Set(lines.map(l => l.lineId)).size !== lines.length) throw new HttpError(400, 'lineId duplicado');
  const capturedAt = isString(v.capturedAt, 40) && Number.isFinite(Date.parse(v.capturedAt)) ? v.capturedAt : new Date().toISOString();
  return { fingerprint: isString(v.fingerprint, 200) ? v.fingerprint : `captura-${capturedAt}`, lines,
    market: isString(v.market, 40) ? v.market : 'ES-peninsula', capturedAt };
}

export function parseConstraints(v: unknown): UserConstraints {
  const c: UserConstraints = { ...defaultConstraints, enabledMarketplaces: MARKETPLACES.map(m => m.id) };
  if (!isRecord(v)) return c;
  if (typeof v.exactMatchesOnly === 'boolean') c.exactMatchesOnly = v.exactMatchesOnly;
  if (typeof v.includeEuWarehouses === 'boolean') c.includeEuWarehouses = v.includeEuWarehouses;
  if (Number.isSafeInteger(v.minSavingsCents) && (v.minSavingsCents as number) >= 0) c.minSavingsCents = v.minSavingsCents as number;
  if (typeof v.minSellerRating === 'number' && v.minSellerRating >= 0 && v.minSellerRating <= 5) c.minSellerRating = v.minSellerRating;
  if (isString(v.maxDeliveryDate, 40) && Number.isFinite(Date.parse(v.maxDeliveryDate))) c.maxDeliveryDate = v.maxDeliveryDate;
  const strings = (x: unknown) => Array.isArray(x) ? x.filter((s): s is string => isString(s, 100)).slice(0, 100) : undefined;
  c.lockedLineIds = strings(v.lockedLineIds) ?? [];
  const known = new Set(MARKETPLACES.map(m => m.id));
  c.enabledMarketplaces = (strings(v.enabledMarketplaces) ?? c.enabledMarketplaces).filter(id => known.has(id));
  c.ownedMemberships = strings(v.ownedMemberships) ?? [];
  return c;
}

const requirementsFor = (line: CartLine): MatchRequirements | undefined => {
  const entry = line.mpn ? CATALOG.find(e => e.mpn === line.mpn) : undefined;
  return entry ? { packSize: entry.packSize, condition: entry.condition } : undefined;
};

/** Proveedor de ofertas SINTÉTICO: el nivel de coincidencia lo decide el motor, no el catálogo. */
export function findOffers(line: CartLine, retrievedAt: string): Offer[] {
  const entry = line.mpn ? CATALOG.find(e => e.mpn === line.mpn) : undefined;
  if (!entry) return [];
  return entry.offers.map(raw => {
    const offer: Offer = { ...raw, match: 'uncertain', retrievedAt, evidence: 'inferred' };
    const result = matchOffer(line, offer, requirementsFor(line));
    return { ...offer, match: result.level, matchReasons: result.reasons };
  });
}

export async function analyze(body: unknown) {
  if (!isRecord(body)) throw new HttpError(400, 'Cuerpo inválido');
  const snapshot = parseSnapshot(body.snapshot);
  const constraints = parseConstraints(body.constraints);
  const now = new Date().toISOString();
  const offersByLine: Record<string, Offer[]> = {};
  const matching: Record<string, MatchRequirements> = {};
  for (const line of snapshot.lines) {
    offersByLine[line.lineId] = findOffers(line, now);
    const req = requirementsFor(line);
    if (req) matching[line.lineId] = req;
  }
  const coverage: Record<string, ProviderStatus> = Object.fromEntries(MARKETPLACES.map(m => [m.id,
    constraints.enabledMarketplaces.includes(m.id) ? m.status : 'not-queried']));
  const result = await optimize(snapshot, offersByLine, constraints, {
    rules: DEMO_RULES, matching, coverage, asOf: now > snapshot.capturedAt ? now : snapshot.capturedAt,
  });
  return { label: SYNTHETIC, snapshot, constraints, offersByLine, marketplaces: MARKETPLACES, result };
}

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

export async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const origin = allowedOrigin(req.headers.origin);
  if (req.headers.origin && !origin) return send(res, 403, { error: 'Origen no permitido' });
  if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.writeHead(204); res.end(); return;
  }
  const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
  try {
    if (req.method === 'GET' && path === '/health') return send(res, 200, { ok: true, mode: SYNTHETIC, version: 1 });
    if (req.method === 'GET' && path === '/api/marketplaces') return send(res, 200, { label: SYNTHETIC, marketplaces: MARKETPLACES });
    if (req.method === 'GET' && path === '/api/demo-cart') return send(res, 200, { label: SYNTHETIC, snapshot: demoSnapshot() });
    if (req.method === 'POST' && path === '/api/offers') {
      const body = await readBody(req);
      const line = parseLine(isRecord(body) ? body.line : undefined);
      return send(res, 200, { label: SYNTHETIC, offers: findOffers(line, new Date().toISOString()) });
    }
    if (req.method === 'POST' && path === '/api/analyze') return send(res, 200, await analyze(await readBody(req)));
    if (req.method === 'GET' && (path === '/' || path === '/demo/carrito-aliexpress')) {
      return send(res, 200, await readFile(`${PUBLIC_DIR}aliexpress-cart.html`, 'utf8'), 'text/html; charset=utf-8');
    }
    return send(res, 404, { error: 'No encontrado' });
  } catch (error) {
    if (error instanceof HttpError) return send(res, error.status, { error: error.message });
    console.error(error);
    return send(res, 500, { error: 'Error interno' });
  }
}
