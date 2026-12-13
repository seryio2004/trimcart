import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { compare, item, quote } from './assisted';

const sessionInput = z.strictObject({
  title: z.string().trim().min(1).max(100),
  lines: z.array(item).min(1).max(50),
  synthetic: z.boolean().default(false),
  openBrowser: z.boolean().default(false).describe('Solo con petición expresa del usuario en el equipo local.'),
});
const observations = z.strictObject({
  original: quote, alternative: quote, originalAgain: quote, sameContext: z.literal(true),
});
const statusSchema = z.strictObject({
  source: z.enum(['MANUAL','SINTÉTICO']), step: z.enum(['pending','unstable','compared']),
  groups: z.literal('unknown'), next: z.string(), savingsCents: z.int().optional(),
  surchargeSavingsCents: z.int().optional(), observed: observations.optional(), updatedAt: z.string().optional(),
});
type Status = z.infer<typeof statusSchema>;
const template = readFileSync(new URL('../review.html', import.meta.url), 'utf8');
const ttl = 60 * 60 * 1000;

async function launch(url: string) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer.exe' : 'xdg-open';
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
  return new Promise<boolean>(resolve => {
    const child = spawn(cmd, [url], { stdio: 'ignore', shell: false });
    child.once('error', () => resolve(false));
    child.once('exit', code => resolve(code === 0));
    const timer = setTimeout(() => { child.unref(); resolve(false); }, 3000);
    timer.unref();
  });
}

export async function createReview(input: z.infer<typeof sessionInput>) {
  const reviewId = randomUUID();
  const expiresAt = new Date(Date.now() + ttl).toISOString();
  const { lines, source } = compare(input);
  const pending: Status = { source, step: 'pending', groups: 'unknown', next: 'Pendiente de importes manuales en el navegador.' };
  let status = pending;
  let origin = '';
  const path = '/' + reviewId;
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const fail = (code: number) => res.writeHead(code).end();
    if (Date.now() >= Date.parse(expiresAt) || 'http://' + req.headers.host !== origin || req.url !== path) return fail(404);
    if (req.method === 'GET') {
      const json = JSON.stringify({ title: input.title, lines, status, expiresAt }).replaceAll('<', '\\u003c');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(template.replace('/*REVIEW_DATA*/', () => json));
    }
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return fail(403);
    if (req.method === 'DELETE') {
      status = pending;
      return res.writeHead(204).end();
    }
    if (req.method !== 'POST') return fail(405);
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 2048) return fail(413);
      }
      const observed = observations.parse(JSON.parse(body));
      const { step, next, groups, savingsCents, surchargeSavingsCents } = compare({ ...input, ...observed });
      status = statusSchema.parse({ step, next, groups, source, savingsCents, surchargeSavingsCents,
        observed, updatedAt: new Date().toISOString() });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(status));
    } catch { return fail(400); }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Puerto local no disponible');
  origin = 'http://127.0.0.1:' + address.port;
  server.unref();
  return { reviewId, expiresAt, url: origin + path, read: () => status, close: () => server.close() };
}

export function registerReview(server: McpServer) {
  const sessions = new Map<string, Awaited<ReturnType<typeof createReview>>>();
  const error = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] });
  server.registerTool('open_aliexpress_review', {
    description: 'Crea una página local de revisión con enlaces aportados y comparación manual A/B/A en EUR. Caduca en una hora o al cerrar el MCP. No añade productos ni compra.',
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    inputSchema: sessionInput, outputSchema: { reviewId: z.uuid(), url: z.url(), expiresAt: z.string(), launchRequested: z.boolean() },
  }, async args => {
    if (sessions.size >= 8) return error('Hay ocho revisiones activas. Espera a que caduquen antes de abrir otra.');
    const session = await createReview(args);
    const { reviewId, expiresAt, url } = session;
    sessions.set(reviewId, session);
    setTimeout(() => { sessions.delete(reviewId); session.close(); }, ttl).unref();
    const launchRequested = args.openBrowser && await launch(url);
    return { structuredContent: { reviewId, expiresAt, url, launchRequested },
      content: [{ type: 'text', text: '[Revisar cesta en este equipo](' + url + ') · ' + args.lines.length + ' partidas. Mantén abierto el MCP.' }] };
  });
  server.registerTool('get_aliexpress_review', {
    description: 'Consulta la última comparación enviada explícitamente desde el navegador. Los importes son manuales.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    inputSchema: { reviewId: z.uuid() }, outputSchema: statusSchema,
  }, ({ reviewId }) => {
    const data = sessions.get(reviewId)?.read();
    if (!data) return error('Revisión inexistente o caducada.');
    const amount = (n: number) => (n / 100).toFixed(2) + ' €';
    const text = [data.source, data.next, data.savingsCents !== undefined && 'Diferencia total ' + amount(data.savingsCents),
      data.surchargeSavingsCents !== undefined && 'Diferencia de recargo incluido ' + amount(data.surchargeSavingsCents),
      'Grupos desconocidos.'].filter(Boolean).join(' · ');
    return { structuredContent: data, content: [{ type: 'text', text }] };
  });
}
