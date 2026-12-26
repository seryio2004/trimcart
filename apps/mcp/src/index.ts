#!/usr/bin/env node
import { AliCatalog, loadAliEnv } from '../../api/src/aliexpress';
import { registerExtension, directLinks } from './extension';
import { winningCart, productLink, affiliateNotice } from '../../api/src/winners';
import { registerReview } from './review';
import { registerAssisted } from './assisted';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { DUTY_RULES, type Offer, type OptimizationResult } from '@cp/core';
import { analyze, compareProduct, marketplaces, HttpError } from '../../api/src/comparison';
import { demoSnapshot } from '../../api/src/catalog';
import { EbayProvider, loadEbayEnv } from '../../api/src/ebay';

if (process.env.TRIMCART_SKIP_LOCAL_ENV !== '1') {
  const config = new URL('../../api/.env', import.meta.url);
  loadEbayEnv(process.env, config);
  loadAliEnv(process.env, config);
}
const ebay = new EbayProvider();
const ali = new AliCatalog();
const server = new McpServer({ name: 'alicart', title: 'TrimCart', version: '0.1.0' });
const annotations = { readOnlyHint: true, destructiveHint: false };
const text = z.string().trim().min(1).max(500);
const cents = z.int().min(0).max(1_000_000_000);
const identity = {
  title: text.optional(), gtin: text.optional(), brand: text.optional(), mpn: text.optional(),
  url: z.url({ protocol: /^https$/ }).max(2000).optional(),
  variant: z.record(text, text).optional(), packSize: z.int().positive().optional(),
  condition: z.enum(['new','used','refurbished']).optional(),
  currency: z.literal('EUR').optional(), unitPriceCents: cents.optional(),
  shippingCents: cents.optional().describe('Portes del pedido independiente. Indicar solo si precio y portes cubren todos los costes.'),
};
const product = { ...identity, quantity: z.int().min(1).max(999).optional(), marketplaceId: text.optional() };
const line = z.strictObject({ ...product, title: text, lineId: text.optional(), productId: text.optional(),
  sellerId: text.optional(), selected: z.boolean().optional(), locked: z.boolean().optional() });
const offers = z.array(z.strictObject({ ...identity, title: text, marketplaceId: text, url: z.url({ protocol: /^https$/ }),
  lineId: text.optional().describe('Obligatorio con varias líneas'), shipFrom: text.optional(),
  approved: z.boolean().optional().describe('Solo si el usuario ha aprobado esta oferta compatible para esta línea'),
  conditions: z.array(text).max(20).optional() })).max(30);
const prefs = {
  ownedMemberships: z.array(text).optional(), euOnly: z.boolean().optional().describe('Filtrar alternativas por origen UE conocido'),
  allowCompatible: z.boolean().optional().describe('Mostrar compatibles para revisión. Sustituir exige aprobación por línea.'),
  minSavingsCents: cents.optional(), asOf: z.iso.datetime({ offset: true }).optional(),
  enabledMarketplaces: z.array(text).optional(), demo: z.boolean().optional().describe('Incluir catálogo SINTÉTICO (por defecto desactivado)'),
};
const cart = { ...prefs, lines: z.array(line).min(1).max(50) };
const preferences = z.object(prefs);
const common = (args: z.infer<typeof preferences>) => ({
  demo: args.demo === true, euOnly: args.euOnly, asOf: args.asOf && new Date(args.asOf).toISOString(),
  constraints: { ownedMemberships: args.ownedMemberships, enabledMarketplaces: args.enabledMarketplaces,
    minSavingsCents: args.minSavingsCents, exactMatchesOnly: !args.allowCompatible },
});
const money = (n?: number) => n === undefined ? 'pendiente' : (n / 100).toFixed(2) + ' €';
function summary({ label, result }: { label: string; result: OptimizationResult }, offers: Offer[]) {
  const best = result.plans[0];
  if (!best?.selections.length) return label + ' · Sin productos seleccionados. Selecciona al menos una línea.';
  const original = result.original.totalCents;
  const savings = original === undefined || best.totalCents === undefined ? undefined : original - best.totalCents;
  return [
    '### ' + label + ' · Nivel fiscal C',
    ...(offers.some(o => 'affiliate' in o && o.affiliate) ? ['Enlaces de afiliado marcados con affiliate=true. ' + affiliateNotice + ' Usa directUrl para abrir sin afiliación.'] : []),
    'Actual ' + money(original) + ' → **Mejor plan evaluado ' + money(best.totalCents) + '** · Ahorro ' + money(savings),
    ...best.selections.map(s => '- ' + s.offer.marketplaceId + ' · ' + s.quantity + ' × ' + s.offer.title),
    'Cobertura ' + Object.entries(best.coverage).map(([id, status]) => id + ' (' + status + ')').join(', '),
    result.evaluatedPlans.some(p => p.status === 'incomplete') ? 'Hay costes pendientes. Confirma los totales en tienda.' : 'Totales estimados.',
  ].join('\n\n');
}
function reply(data: Record<string, unknown>, message: string) {
  return { structuredContent: data, content: [{ type: 'text' as const, text: message }] };
}
async function safe(run: () => Promise<ReturnType<typeof reply>>) {
  try { return await run(); }
  catch (error) {
    return { isError: true, content: [{ type: 'text' as const, text: error instanceof HttpError ? error.message : 'No se pudo completar la comparación.' }] };
  }
}
const resultSchema = z.looseObject({ evaluated: z.int(), plans: z.array(z.object({ status: z.string() }).passthrough()), original: z.object({}).passthrough() });
const output = { label: text, result: resultSchema };
for (const manualOnly of [false, true]) {
  const inputSchema = z.strictObject({ ...cart, customOffers: manualOnly ? offers.min(1) : offers.optional() });
  server.registerTool(manualOnly ? 'optimize_with_custom_offers' : 'analyze_cart', {
    description: manualOnly ? 'Optimiza solo con las ofertas aportadas, sin red ni catálogo.' : 'Compara una cesta en EUR. Usa demo=true para el ejemplo.',
    annotations, inputSchema,
    outputSchema: z.looseObject({ ...output, offersByLine: z.record(text, z.array(z.unknown())) }),
  }, (args: z.infer<typeof inputSchema>) => safe(async () => {
    const lines = args.lines.map((l, i) => ({ lineId: String(i + 1), productId: String(i + 1),
      marketplaceId: 'aliexpress', quantity: 1, url: 'https://www.aliexpress.com/', ...l }));
    const options = common(args);
    const data = await analyze({ ...options, demo: !manualOnly && options.demo, manualOnly, customOffers: args.customOffers,
      snapshot: { lines, capturedAt: options.asOf } }, ebay, ali);
    const optimizedCart = winningCart(data);
    return reply({ ...data, optimizedCart }, directLinks(optimizedCart) + '\n\n' + summary(data, Object.values(data.offersByLine).flat()));
  }));
}
server.registerTool('compare_product', {
  description: 'Compara por título, GTIN, marca y MPN o URL pública sin rastrearla. Para verificar identidad, incluye pack, estado y variante.',
  annotations, inputSchema: z.strictObject({ ...prefs, product: z.strictObject(product), customOffers: offers.optional() }),
  outputSchema: z.looseObject({ ...output, cheapest: z.looseObject({ totalCents: z.int().nonnegative(), offer: z.looseObject({ title: text }) }).nullable() }),
}, args => safe(async () => {
  const data = await compareProduct({ ...common(args), product: args.product, customOffers: args.customOffers }, ebay, ali);
  const win = data.cheapest;
  const link = win && productLink(win.offer.url);
  const origin = win?.offer.marketplaceId === 'reference' ? 'Precio de partida' : win?.offer.marketplaceId;
  return reply(data, (win ? '**' + origin + ' · ' + money(win.totalCents) + '** ' + (link ?? 'Sin ficha directa') : 'Sin opción equivalente con coste completo.') + '\n\n' + summary(data, data.offers));
}));
server.registerTool('get_status', { description: 'Proveedores configurados y reglas cargadas, sin consultar tiendas.',
  annotations, inputSchema: {}, outputSchema: { aliCatalogConfigured: z.boolean(), fiscalLevel: z.literal('C'), rules: z.array(z.unknown()), marketplaces: z.array(z.unknown()) },
}, () => reply({ aliCatalogConfigured: ali.enabled, fiscalLevel: 'C', rules: [...DUTY_RULES], marketplaces: marketplaces(ebay) }, 'Nivel fiscal C · cálculo desactivado · eBay ' + ebay.mode + ' (' + ebay.env + ')'));
server.registerResource('demo_cart', 'alicart://demo_cart', { mimeType: 'application/json', description: 'SINTÉTICO · argumentos de analyze_cart' },
  uri => ({ contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify({ demo: true, lines: demoSnapshot().lines }) }] }));
const extensionPort = process.argv.includes('--extension') ? Number(process.env.ALICART_PORT ?? 8787) : undefined;
await registerExtension(server, ebay, extensionPort, ali);
registerAssisted(server);
registerReview(server);
await server.connect(new StdioServerTransport());
