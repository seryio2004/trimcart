import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { resolve, sep, extname } from 'node:path';
import { test, expect } from '@playwright/test';

const root = resolve(__dirname, '../..');
const dist = resolve(root, 'apps/extension/dist');
let api: ChildProcess | undefined;
let panelServer: Server | undefined;
let panelUrl: string;

test.beforeAll(async () => {
  // Proceso directo, sin watch ni shell: la limpieza solo termina nuestra API.
  api = spawn(process.execPath, ['--import', 'tsx', 'apps/api/src/server.ts'], {
    cwd: root,
    env: { ...process.env, PORT: '8787' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const child = api;
  await new Promise<void>((resolveReady, reject) => {
    let output = '';
    const timer = setTimeout(() => finish(new Error(`La API no arrancó en 10 s.\n${output}`)), 10_000);
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes('API de demostración (SINTÉTICO) en http://127.0.0.1:8787')) finish();
    };
    const onError = (error: Error) => finish(error);
    const onExit = (code: number | null) => finish(new Error(`La API terminó (${code}). ¿Está ocupado el puerto 8787?\n${output}`));
    function finish(error?: Error) {
      clearTimeout(timer);
      child.stdout?.off('data', onData);
      child.stderr?.off('data', onData);
      child.off('error', onError);
      child.off('exit', onExit);
      if (error) reject(error);
      else resolveReady();
    }
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.once('error', onError);
    child.once('exit', onExit);
  });

  // Servir exactamente el build local. file:// bloquea los módulos ES y envía
  // Origin: null a la API; no se relaja CORS ni se carga una extensión real.
  const contentTypes: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
  };
  panelServer = createServer((req, res) => {
    void (async () => {
      try {
        const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
        const file = resolve(dist, `.${pathname}`);
        if (!file.startsWith(`${dist}${sep}`)) {
          res.writeHead(403).end();
          return;
        }
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream' });
        res.end(body);
      } catch {
        res.writeHead(404).end('Archivo no encontrado; ejecuta npm run build -w apps/extension.');
      }
    })();
  });
  panelServer.listen(0, '127.0.0.1');
  await once(panelServer, 'listening');
  const address = panelServer.address();
  if (!address || typeof address === 'string') throw new Error('No se pudo abrir el servidor del panel');
  panelUrl = `http://127.0.0.1:${address.port}/sidepanel.html?demo`;
});

test.afterAll(async () => {
  try {
    if (panelServer?.listening) {
      await new Promise<void>((resolveClose, reject) => {
        panelServer!.close(error => error ? reject(error) : resolveClose());
        panelServer!.closeAllConnections();
      });
    }
  } finally {
    if (api?.pid && api.exitCode === null && api.signalCode === null) {
      const exited = once(api, 'exit');
      api.kill('SIGTERM');
      const timer = setTimeout(() => api?.kill('SIGKILL'), 3_000);
      try { await exited; }
      finally { clearTimeout(timer); }
    }
  }
});

test('demo SINTÉTICA: resumen y propuestas con la API local', async ({ page }) => {
  await page.goto(panelUrl);

  const summary = page.locator('section.summary');
  await expect(summary.getByText('Mejor combinación', { exact: true })).toBeVisible();
  // El título aparece antes de recibir los datos: exigir también un total y
  // la etiqueta final evita dar por válida una demo aún vacía o analizando.
  await expect(summary.locator('.value.strong')).toContainText('€');
  await expect(summary).toContainText('combinaciones evaluadas');
  await expect(summary).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.cards button.card').first()).toBeVisible();
  await expect(page.getByRole('note')).toContainText('datos sintéticos');
  await expect(page.getByRole('note')).toBeVisible();
});
