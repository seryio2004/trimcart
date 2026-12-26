import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { CartLine, Offer, ProviderStatus } from '@cp/core';
import { euroCents } from './ebay';
import { promotionLink } from './winners';
import { selectedSkuKeywords, titleKeywords } from './search-terms';

type CatalogOffer = Offer & { affiliate?: true; directUrl?: string };

export function loadAliEnv(env: NodeJS.ProcessEnv = process.env, path = new URL('../.env', import.meta.url)): void {
  let content: string;
  try { content = readFileSync(path, 'utf8'); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw new Error('No se puede leer la configuración local de AliExpress');
  }
  for (const line of content.split(/\r?\n/)) {
    const m = /^\s*(ALIEXPRESS_APP_KEY|ALIEXPRESS_APP_SECRET|ALIEXPRESS_GATEWAY|ALIEXPRESS_LEGACY_TOP|ALIEXPRESS_TRACKING_ID|ALIEXPRESS_AFFILIATE_LINKS)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || env[m[1]!] !== undefined) continue;
    let value = m[2]!;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    env[m[1]!] = value;
  }
}

// AliExpress Open Platform oficial (https://api-sg.aliexpress.com/sync, HMAC-SHA256)
// y compatibilidad opcional con pasarela TOP heredada (eco.taobao.com/router/rest).
// No requiere sesión del comprador. Solo habilitar con acceso autorizado de aplicación.
export class AliCatalog {
  #key: string;
  #secret: string;
  #trackingId: string;
  #affiliateLinks: boolean;
  #gateway: 'open-platform' | 'legacy-top' | null;
  #until = 0;
  #fetch: typeof fetch;
  constructor(env = process.env, request = globalThis.fetch) {
    const gateway = env.ALIEXPRESS_GATEWAY?.trim().toLowerCase();
    const legacy = env.ALIEXPRESS_LEGACY_TOP === 'enabled';
    this.#gateway = gateway === 'open-platform' ? 'open-platform' : legacy ? 'legacy-top' : null;
    this.#key = this.#gateway ? env.ALIEXPRESS_APP_KEY?.trim() ?? '' : '';
    this.#secret = env.ALIEXPRESS_APP_SECRET?.trim() ?? '';
    this.#trackingId = env.ALIEXPRESS_TRACKING_ID?.trim() ?? '';
    this.#affiliateLinks = env.ALIEXPRESS_AFFILIATE_LINKS === 'enabled' && !!this.#trackingId;
    this.#fetch = request;
  }
  get enabled() { return !!(this.#gateway && this.#key && this.#secret); }

  async search(line: CartLine, budget: {remaining: number}): Promise<{offers: CatalogOffer[]; status: ProviderStatus; skipped?: 'budget' | 'cooldown'; diagnostic?: 'provider-empty-response'}> {
    const rawKeywords = (line.gtin || (line.mpn ? [line.brand,line.mpn].filter(Boolean).join(' ') : line.title)).trim();
    if (!this.enabled || !rawKeywords || /https?:|@|www\.|Producto por URL/i.test(rawKeywords)) return { offers: [], status: 'not-queried' };
    const keywords = line.gtin || line.mpn ? rawKeywords.slice(0, 100) : selectedSkuKeywords(line) ?? titleKeywords(rawKeywords);
    // Conserva el circuito de protección. No confundir una petición omitida
    // con otra petición realmente rechazada por el proveedor.
    if (Date.now() < this.#until) return { offers: [], status: 'error', skipped: 'cooldown' };
    if (budget.remaining <= 0) return { offers: [], status: 'error', skipped: 'budget' };
    budget.remaining--;
    const retrievedAt = new Date().toISOString();
    try {
      const isOpen = this.#gateway === 'open-platform';
      const params: Record<string,string> = isOpen ? {
        method: 'aliexpress.affiliate.product.query', app_key: this.#key, sign_method: 'sha256',
        timestamp: String(Date.now()),
        keywords, page_size: '3', sort: 'SALE_PRICE_ASC',
        ship_to_country: 'ES', target_currency: 'EUR', target_language: 'ES',
      } : {
        method: 'aliexpress.affiliate.product.query', app_key: this.#key, format: 'json', v: '2.0', sign_method: 'hmac',
        timestamp: new Date(Date.now() + 8 * 3600000).toISOString().slice(0,19).replace('T',' '),
        keywords, page_size: '3', sort: 'SALE_PRICE_ASC',
        ship_to_country: 'ES', target_currency: 'EUR', target_language: 'ES',
      };
      if (this.#trackingId) params.tracking_id = this.#trackingId;
      const payload = Object.keys(params).sort().map(k => k + params[k]).join('');
      params.sign = createHmac(isOpen ? 'sha256' : 'md5', this.#secret).update(payload).digest('hex').toUpperCase();
      const endpoint = isOpen ? 'https://api-sg.aliexpress.com/sync' : 'https://eco.taobao.com/router/rest';
      const response = await this.#fetch(endpoint, {
        method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(6000),
        redirect: 'error', credentials: 'omit',
      });
      if (!response.ok) throw new Error();
      const data = (await response.json()).aliexpress_affiliate_product_query_response?.resp_result;
      // El 405 de negocio con este mensaje se observó en una petición real.
      // Su semántica no está documentada: sigue siendo ERROR y conserva pausa.
      // No copiar el mensaje arbitrario de la API ni confundirlo con HTTP 405.
      if ((data?.resp_code === 405 || data?.resp_code === '405') && data?.resp_msg === 'The result is empty') {
        this.#until = Date.now() + 60_000;
        return { offers: [], status: 'error', diagnostic: 'provider-empty-response' };
      }
      if (data?.resp_code !== 200) throw new Error();
      const products = data.result?.products?.product;
      if (!Array.isArray(products) && data.result?.current_record_count !== 0) throw new Error();
      const offers: CatalogOffer[] = [];
      for (const product of (products ?? []).slice(0,3)) {
        const raw = product?.product_detail_url;
        if (typeof raw !== 'string' || typeof product.product_title !== 'string' || !product.product_title.trim()) continue;
        const id = /^https:\/\/(?:[a-z0-9-]+\.)*aliexpress\.com\/item\/(\d+)\.html(?:[?#].*)?$/i.exec(raw)?.[1];
        if (!id || id !== String(product.product_id) || id === line.productId) continue;
        const price = euroCents({ value: product.target_sale_price, currency: product.target_sale_price_currency });
        if (price === undefined) continue;
        const directUrl = raw.split(/[?#]/)[0]!;
        const promo = this.#affiliateLinks ? promotionLink(product.promotion_link, id) : undefined;
        offers.push({ marketplaceId:'aliexpress', productId:id, title:product.product_title.slice(0,500),
          ...(promo ? { url: promo, affiliate: true, directUrl } : { url: directUrl }),
          unitPriceCents:price, variant:{}, match:'uncertain', evidence:'explicit', retrievedAt });
      }
      return { offers, status: 'ok' };
    } catch {
      this.#until = Date.now() + 60000;
      return { offers: [], status:'error' };
    }
  }
}
