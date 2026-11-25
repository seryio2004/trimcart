import type { CartSnapshot, MarketplaceId, Offer, OptimizationResult, ProviderStatus, UserConstraints } from '@cp/core';

export interface MarketplaceInfo { id: MarketplaceId; name: string; mode: 'manual' | 'assisted' | 'api'; status: ProviderStatus; note: string }
export interface AnalyzeResponse {
  label: string;
  snapshot: CartSnapshot;
  constraints: UserConstraints;
  offersByLine: Record<string, Offer[]>;
  marketplaces: MarketplaceInfo[];
  result: OptimizationResult;
}

export class ApiError extends Error {
  constructor(message: string, readonly offline = false) { super(message); }
}

async function call<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base.replace(/\/$/, '')}${path}`, { ...init, credentials: 'omit', signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ApiError('No se puede conectar con el servidor local.', true);
  }
  const body = await res.json().catch(() => ({})) as { error?: string };
  if (!res.ok) throw new ApiError(body.error ?? `Error ${res.status}`);
  return body as T;
}

export const api = {
  health: (base: string) => call<{ ok: boolean; mode: string }>(base, '/health'),
  demoCart: (base: string) => call<{ snapshot: CartSnapshot }>(base, '/api/demo-cart').then(r => r.snapshot),
  analyze: (base: string, snapshot: CartSnapshot, constraints: Partial<UserConstraints>) =>
    call<AnalyzeResponse>(base, '/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot, constraints }) }),
};
