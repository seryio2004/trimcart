import { t } from '../i18n';
import { analyze, compareProduct, type AliQueryStatus } from '../../../api/src/comparison';
import type { ManualTotal } from '../../../api/src/manual-total';
import type { AliBatchSummary } from '../../../api/src/ali-batches';
import type { Reviews } from './CartReview';
import { demoSnapshot } from '../../../api/src/catalog';
import type { CapturedCartLine } from '../shared/messages';
import type { CartLine, CartSnapshot, MarketplaceId, Offer, OptimizationResult, ProviderStatus, UserConstraints } from '@cp/core';

export interface MarketplaceInfo { id: MarketplaceId; name: string; mode: 'manual' | 'assisted' | 'api' | 'synthetic' | 'ebay-api'; status: ProviderStatus; note: string }
export interface AnalyzeResponse {
  sharedWithMcp?: boolean;
  skippedAliLines?: string[];
  aliQueries?: Record<string, AliQueryStatus>;
  aliBatch?: AliBatchSummary;
  offline?: boolean;
  label: string;
  snapshot: CartSnapshot;
  constraints: UserConstraints;
  offersByLine: Record<string, Offer[]>;
  marketplaces: MarketplaceInfo[];
  result: OptimizationResult;
}
export interface CompareProductRequest {
  demo?: boolean;
  product: {
    shippingCents?: number;
    title: string;
    quantity?: number;
    unitPriceCents?: number;
    marketplaceId?: string;
    productId?: string;
    sellerId?: string;
    url?: string;
    gtin?: string;
    mpn?: string;
    brand?: string;
    variant?: Record<string, string>;
    packSize?: number;
    condition?: 'new' | 'used' | 'refurbished';
  };
  customOffers?: Array<{
    lineId?: string;
    finalOrder?: { totalCents: number; quantity: number; observedAt: string };
    marketplaceId: string;
    title: string;
    url: string;
    unitPriceCents?: number;
    shippingCents?: number;
    shipFrom?: string;
    variant?: Record<string, string>;
    gtin?: string;
    mpn?: string;
    brand?: string;
    packSize?: number;
    condition?: 'new' | 'used' | 'refurbished';
    conditions?: string[];
  }>;
  constraints?: Partial<UserConstraints>;
}
export interface CompareProductResponse {
  offline?: boolean;
  label: string;
  line: CartLine;
  offers: Offer[];
  cheapest: { offer: Offer; totalCents: number; status: 'estimated' | 'checkout-observed'; savingsCents?: number } | null;
  result: OptimizationResult;
  marketplaces: MarketplaceInfo[];
}

export class ApiError extends Error {
  constructor(message: string, readonly offline = false) { super(message); }
}

async function call<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base.replace(/\/$/, '')}${path}`, { ...init, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ApiError(t('No se puede conectar con el servidor local.'), true);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(typeof body?.error === 'string' ? body.error : `Error ${res.status}`, res.status >= 500);
  const compatible = path === '/health' || path === '/api/clear-optimized-cart' ? body?.ok === true :
    body?.result?.original?.coverage && Array.isArray(body.result.plans) && Array.isArray(body.result.evaluatedPlans) &&
    (path === '/api/analyze' ? body.snapshot && body.offersByLine && Array.isArray(body.marketplaces) : Array.isArray(body.offers));
  if (!compatible) throw new ApiError(t('El servidor local devolvió una respuesta incompatible.'), true);
  return body as T;
}

export type ManualOffer = NonNullable<CompareProductRequest['customOffers']>[number];

async function withFallback<T>(remote: (() => Promise<T>) | undefined, local: () => Promise<T>): Promise<T & { offline: boolean }> {
  if (!remote) return { ...await local(), offline: true };
  try { return { ...await remote(), offline: false }; }
  catch (error) {
    if (!(error instanceof ApiError && error.offline)) throw error;
    return { ...await local(), offline: true };
  }
}
function post<T>(base: string, path: string, body: unknown) {
  return call<T>(base, path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
export const api = {
  clearOptimizedCart: (base: string) => post(base, '/api/clear-optimized-cart', {}).catch(() => undefined),
  health: (base: string) => call<{ ok: boolean; mode: string }>(base, '/health'),
  demoCart: async () => demoSnapshot(),
  analyze(base: string | undefined, snapshot: CartSnapshot, constraints: Partial<UserConstraints>, customOffers: ManualOffer[] = [], demo = true,
    reviews: Reviews = new Map(), manualTotal?: ManualTotal, priorityLineId?: string, aliBatchId?: string) {
    // Los portes leídos por línea pueden ser compartidos. Solo los del formulario
    // manual acreditan que precio + envío cubren el total del pedido.
    const lines = snapshot.lines.map(({ shippingCents: _observed, ...line }: CapturedCartLine) => {
      const shippingCents = reviews.get(line.lineId)?.shippingCents;
      return shippingCents === undefined || line.importDutyNotice ? line : { ...line, shippingCents };
    });
    const body = { snapshot: { ...snapshot, lines }, constraints, customOffers, demo, manualTotal, priorityLineId,
      ...(base && !demo ? { aliBatch: true } : {}), ...(aliBatchId ? { aliBatchId } : {}) };
    if (aliBatchId) {
      if (!base) return Promise.reject(new ApiError(t('El servidor de la tanda no está conectado.'), true));
      // Una continuación nunca puede degradarse a un cálculo local ni perder en silencio su contexto.
      return post<AnalyzeResponse>(base, '/api/analyze', body).then(data => ({ ...data, offline: false }));
    }
    return withFallback<AnalyzeResponse>(base ? () => post(base, '/api/analyze', body) : undefined, () => analyze(body));
  },
  compareProduct: (base: string | undefined, body: CompareProductRequest) =>
    withFallback<CompareProductResponse>(base ? () => post(base, '/api/compare-product', body) : undefined, () => compareProduct(body)),
};
