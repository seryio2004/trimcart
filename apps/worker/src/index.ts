/**
 * Cloudflare Worker proxy público para TrimCart.
 * - Mantiene ALIEXPRESS_APP_KEY y ALIEXPRESS_APP_SECRET fuera de la extensión (wrangler secret put).
 * - Firma HMAC-SHA256 con Web Crypto (sin dependencias de Node).
 * - Caché compartida de 4 horas por consulta normalizada + rate-limit por IP + tope diario suave.
 */

export interface WorkerEnv {
  ALIEXPRESS_APP_KEY?: string;
  ALIEXPRESS_APP_SECRET?: string;
  ALIEXPRESS_TRACKING_ID?: string;
  ALIEXPRESS_AFFILIATE_LINKS?: string;
  ALLOWED_ORIGIN?: string;
  DAILY_LIMIT?: string;
}

export interface WorkerOffer {
  marketplaceId: 'aliexpress';
  productId: string;
  title: string;
  url: string;
  unitPriceCents: number;
  affiliate: boolean;
  retrievedAt: string;
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_IP = 20;
const CACHE_TTL_SECONDS = 4 * 3600; // 4 horas

const ipHits = new Map<string, { count: number; resetAt: number }>();
let daily = { day: '', count: 0 };

export function resetWorkerState(): void {
  ipHits.clear();
  daily = { day: '', count: 0 };
}

export function allowedOrigin(origin: string | null, extraOrigin?: string): string | undefined {
  if (!origin) return undefined;
  if (/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) return origin;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return origin;
  if (extraOrigin && origin === extraOrigin.trim()) return origin;
  return undefined;
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function parseEurCents(value: unknown, currency: unknown): number | undefined {
  if (String(currency ?? '').trim().toUpperCase() !== 'EUR') return undefined;
  const raw = String(value ?? '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return undefined;
  const [whole, frac = ''] = raw.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : undefined;
}

function checkRateLimit(ip: string, now = Date.now()): boolean {
  const entry = ipHits.get(ip);
  if (!entry || now >= entry.resetAt) {
    if (ipHits.size > 5000) ipHits.clear();
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_PER_IP) return false;
  entry.count++;
  return true;
}

function checkDailyQuota(limit: number, now = new Date()): boolean {
  const day = now.toISOString().slice(0, 10);
  if (daily.day !== day) daily = { day, count: 0 };
  if (daily.count >= limit) return false;
  daily.count++;
  return true;
}

function jsonResponse(body: unknown, status = 200, cors?: string, extraHeaders: Record<string, string> = {}): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
  if (cors) {
    headers['Access-Control-Allow-Origin'] = cors;
    headers['Vary'] = 'Origin';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export async function searchAliExpress(
  keywords: string,
  env: WorkerEnv,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<{ status: 'ok' | 'error'; offers: WorkerOffer[] }> {
  const key = env.ALIEXPRESS_APP_KEY?.trim() ?? '';
  const secret = env.ALIEXPRESS_APP_SECRET?.trim() ?? '';
  if (!key || !secret) return { status: 'error', offers: [] };
  const trackingId = env.ALIEXPRESS_TRACKING_ID?.trim() ?? '';
  const useAffiliate = env.ALIEXPRESS_AFFILIATE_LINKS === 'enabled' && !!trackingId;

  const params: Record<string, string> = {
    method: 'aliexpress.affiliate.product.query',
    app_key: key,
    sign_method: 'sha256',
    timestamp: String(Date.now()),
    keywords: keywords.slice(0, 100),
    page_size: '5',
    sort: 'SALE_PRICE_ASC',
    ship_to_country: 'ES',
    target_currency: 'EUR',
    target_language: 'ES',
    ...(trackingId ? { tracking_id: trackingId } : {}),
  };
  const payload = Object.keys(params).sort().map(k => k + params[k]).join('');
  params.sign = await hmacSha256Hex(secret, payload);

  const retrievedAt = new Date().toISOString();
  try {
    const res = await fetcher('https://api-sg.aliexpress.com/sync', {
      method: 'POST',
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (!res.ok) return { status: 'error', offers: [] };
    const data = (await res.json() as { aliexpress_affiliate_product_query_response?: { resp_result?: { resp_code?: number; result?: { products?: { product?: unknown[] } } } } })
      .aliexpress_affiliate_product_query_response?.resp_result;
    if (data?.resp_code !== 200) return { status: 'error', offers: [] };
    const products = data.result?.products?.product ?? [];
    const offers: WorkerOffer[] = [];
    for (const item of products.slice(0, 5)) {
      const p = item as Record<string, unknown>;
      const rawUrl = typeof p.product_detail_url === 'string' ? p.product_detail_url : '';
      const title = typeof p.product_title === 'string' ? p.product_title.trim() : '';
      const id = /^https:\/\/(?:[a-z0-9-]+\.)*aliexpress\.com\/item\/(\d+)\.html(?:[?#].*)?$/i.exec(rawUrl)?.[1];
      const cents = parseEurCents(p.target_sale_price, p.target_sale_price_currency);
      if (!id || !title || cents === undefined) continue;
      const promo = typeof p.promotion_link === 'string' && /^https:\/\/(?:s\.click\.aliexpress\.com|(?:[a-z0-9-]+\.)*aliexpress\.com)\//i.test(p.promotion_link)
        ? p.promotion_link : undefined;
      const affiliate = Boolean(useAffiliate && promo);
      offers.push({
        marketplaceId: 'aliexpress',
        productId: id,
        title: title.slice(0, 300),
        url: affiliate ? promo! : rawUrl.split(/[?#]/)[0]!,
        unitPriceCents: cents,
        affiliate,
        retrievedAt,
      });
    }
    return { status: 'ok', offers };
  } catch {
    return { status: 'error', offers: [] };
  }
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<Response> {
  const origin = request.headers.get('Origin');
  const cors = allowedOrigin(origin, env.ALLOWED_ORIGIN);
  if (origin && !cors) return jsonResponse({ error: 'Origen no permitido' }, 403);
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...(cors ? { 'Access-Control-Allow-Origin': cors, Vary: 'Origin' } : {}),
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  const url = new URL(request.url);
  if (request.method === 'GET' && url.pathname === '/health') {
    return jsonResponse({
      ok: true,
      service: 'trimcart-worker',
      aliexpress: Boolean(env.ALIEXPRESS_APP_KEY && env.ALIEXPRESS_APP_SECRET),
    }, 200, cors);
  }

  if (url.pathname === '/api/search-aliexpress' && (request.method === 'GET' || request.method === 'POST')) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (!checkRateLimit(ip)) {
      return jsonResponse({ error: 'Demasiadas consultas por minuto', rateLimited: true }, 429, cors);
    }

    let rawQuery = '';
    if (request.method === 'GET') {
      rawQuery = url.searchParams.get('q') ?? '';
    } else {
      try {
        const body = await request.json() as { q?: unknown; keywords?: unknown };
        rawQuery = String(body.q ?? body.keywords ?? '');
      } catch {
        return jsonResponse({ error: 'JSON inválido' }, 400, cors);
      }
    }
    const normalized = rawQuery.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 100);
    if (!normalized || /https?:|@/.test(normalized)) {
      return jsonResponse({ error: 'Consulta inválida' }, 400, cors);
    }

    // Caché compartida de Cloudflare Workers (si está disponible en el runtime)
    const cacheStorage = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
    const cacheKey = new Request(`https://trimcart-cache.internal/search?q=${encodeURIComponent(normalized)}`);
    if (cacheStorage) {
      const cached = await cacheStorage.match(cacheKey);
      if (cached) {
        const data = await cached.json();
        return jsonResponse({ ...data, cached: true }, 200, cors, { 'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}` });
      }
    }

    const limit = Number(env.DAILY_LIMIT ?? 4000);
    if (!checkDailyQuota(Number.isFinite(limit) && limit > 0 ? limit : 4000)) {
      return jsonResponse({ error: 'Cuota diaria temporal alcanzada', quotaExhausted: true }, 429, cors);
    }

    const result = await searchAliExpress(normalized, env, fetcher);
    if (result.status !== 'ok') {
      return jsonResponse({ error: 'Proveedor AliExpress no disponible temporalmente', status: 'error', offers: [] }, 502, cors);
    }

    const payload = { status: 'ok', query: normalized, offers: result.offers, cached: false };
    const response = jsonResponse(payload, 200, cors, { 'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}` });
    if (cacheStorage) {
      await cacheStorage.put(cacheKey, response.clone());
    }
    return response;
  }

  return jsonResponse({ error: 'No encontrado' }, 404, cors);
}

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};
