import { createServer } from 'node:http';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { handle } from '../../api/src/app';
import type { AliCatalog } from '../../api/src/aliexpress';
import type { EbayProvider } from '../../api/src/ebay';
import { winningCart } from '../../api/src/winners';

type Winners = ReturnType<typeof winningCart>;
const amount = (n: number) => (n / 100).toFixed(2) + ' €';
const plain = (s: string) => s.replace(/[\r\n\[\]<>*_`\\]/g, ' ');
export function directLinks(cart: Winners) {
  const header = cart.status === 'cheaper' ? 'Ahorro estimado ' + amount(cart.savingsCents!) + ' · Total ' + amount(cart.totalCents!)
    : cart.status === 'no-baseline' ? 'Total estimado ' + amount(cart.totalCents!) + ' · Sin total original comparable'
    : cart.status === 'unchanged' ? 'Mantén la cesta. Ningún cambio supera el umbral de ahorro.'
    : 'Sin cesta completa comparable. Faltan equivalencias o costes finales.';
  return [cart.label + ' · ' + header, ...cart.links.map(l =>
    '- ' + l.quantity + ' × [' + plain(l.title) + '](<' + l.url + '>) · ' + plain(l.marketplaceId) + ' · ' +
      amount(l.unitPriceCents!) + '/ud. ' + Object.values(l.variant).map(plain).join(' · ')),
    cart.lines.some(l => l.action === 'replace' && !l.url) ? 'Hay sustituciones sin enlace de producto válido.' : '',
  ].filter(Boolean).join('\n\n');
}

export async function registerExtension(mcp: McpServer, ebay: EbayProvider, port?: number, ali?: AliCatalog) {
  let latest: Winners | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let state = 'disabled';
  let boundPort: number | undefined;
  let generation = 0;
  function begin() {
    latest = undefined;
    clearTimeout(timer);
    const id = ++generation;
    return (cart: Winners) => {
      if (id !== generation) return;
      latest = cart;
      timer = setTimeout(() => { latest = undefined; }, 5 * 60_000);
      timer.unref();
    };
  }
  if (port !== undefined && (!Number.isInteger(port) || port < 0 || port > 65535)) {
    state = 'unavailable';
  } else if (port !== undefined) {
    const http = createServer((req, res) => void handle(req, res, ebay, begin, ali));
    await new Promise<void>(resolve => {
      http.once('error', () => { state = 'unavailable'; resolve(); });
      http.listen(port, '127.0.0.1', () => {
        const address = http.address();
        if (address && typeof address !== 'string') boundPort = address.port;
        state = 'connected';
        http.unref();
        resolve();
      });
    });
  }
  mcp.registerTool('get_optimized_cart', {
    description: 'Obtén directamente los enlaces ganadores y el ahorro de la última cesta optimizada en la extensión. No pide datos al usuario ni abre páginas.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    inputSchema: {}, outputSchema: { bridge: z.string(), port: z.int().optional(), cart: z.looseObject({ status: z.string(), links: z.array(z.looseObject({ url: z.url() })) }).nullable() },
  }, () => ({
    structuredContent: { bridge: state, ...(boundPort ? { port: boundPort } : {}), cart: latest ?? null },
    content: [{ type: 'text', text: latest ? directLinks(latest) : state === 'connected' ? 'Sin cesta reciente. Pulsa Optimizar cesta en la extensión.'
      : state === 'disabled' ? 'Conexión con la extensión desactivada. Usa --extension al iniciar el MCP.'
      : 'Puerto local no disponible. El MCP no ha recibido la cesta.' }],
  }));
}
