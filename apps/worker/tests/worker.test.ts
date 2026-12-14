import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleRequest, resetWorkerState, type WorkerEnv } from '../src/index';

const env: WorkerEnv = {
  ALIEXPRESS_APP_KEY: 'SINTETICO-key',
  ALIEXPRESS_APP_SECRET: 'SINTETICO-secret',
  ALIEXPRESS_TRACKING_ID: 'default',
  ALIEXPRESS_AFFILIATE_LINKS: 'enabled',
  ALLOWED_ORIGIN: 'https://trimcart.example',
};

const sampleAliResponse = () => Response.json({
  aliexpress_affiliate_product_query_response: {
    resp_result: {
      resp_code: 200,
      result: {
        products: {
          product: [
            {
              product_id: 1005013061579867,
              product_title: 'Sensor BME280 3.3V',
              target_sale_price: '0.69',
              target_sale_price_currency: 'EUR',
              product_detail_url: 'https://www.aliexpress.com/item/1005013061579867.html?tracking=drop',
              promotion_link: 'https://s.click.aliexpress.com/e/_SINTETICO',
            },
            {
              product_id: 1005000000000002,
              product_title: 'Sensor USD ignorado',
              target_sale_price: '1.20',
              target_sale_price_currency: 'USD',
              product_detail_url: 'https://www.aliexpress.com/item/1005000000000002.html',
            },
          ],
        },
      },
    },
  },
});

beforeEach(() => resetWorkerState());

describe('@cp/worker (Cloudflare Worker proxy)', () => {
  it('responde /health y valida CORS estricto', async () => {
    const ok = await handleRequest(new Request('https://worker.invalid/health', { headers: { Origin: 'https://trimcart.example' } }), env);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://trimcart.example');
    expect(await ok.json()).toMatchObject({ ok: true, aliexpress: true });

    const bad = await handleRequest(new Request('https://worker.invalid/health', { headers: { Origin: 'https://evil.invalid' } }), env);
    expect(bad.status).toBe(403);
  });

  it('firma con Web Crypto HMAC-SHA256, filtra EUR y usa promotion_link si está habilitado', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => sampleAliResponse());
    const req = new Request('https://worker.invalid/api/search-aliexpress?q=BME280', {
      headers: { Origin: 'chrome-extension://' + 'a'.repeat(32) },
    });
    const res = await handleRequest(req, env, fetcher);
    expect(res.status).toBe(200);
    const body = await res.json() as { offers: Array<{ unitPriceCents: number; url: string; affiliate: boolean }> };
    expect(body.offers).toHaveLength(1);
    expect(body.offers[0]).toMatchObject({
      unitPriceCents: 69,
      url: 'https://s.click.aliexpress.com/e/_SINTETICO',
      affiliate: true,
    });
    const params = fetcher.mock.calls[0]![1]!.body as URLSearchParams;
    expect(params.get('sign_method')).toBe('sha256');
    expect(params.get('sign')).toMatch(/^[A-F0-9]{64}$/);
    expect(params.get('tracking_id')).toBe('default');
  });

  it('aplica rate-limit por IP y tope diario suave', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => sampleAliResponse());
    const limitedEnv: WorkerEnv = { ...env, DAILY_LIMIT: '2' };
    for (let i = 0; i < 2; i++) {
      const r = await handleRequest(new Request(`https://worker.invalid/api/search-aliexpress?q=item${i}`, {
        headers: { 'CF-Connecting-IP': '1.2.3.4' },
      }), limitedEnv, fetcher);
      expect(r.status).toBe(200);
    }
    const overQuota = await handleRequest(new Request('https://worker.invalid/api/search-aliexpress?q=item3', {
      headers: { 'CF-Connecting-IP': '1.2.3.4' },
    }), limitedEnv, fetcher);
    expect(overQuota.status).toBe(429);
    expect(await overQuota.json()).toMatchObject({ quotaExhausted: true });
  });
});
