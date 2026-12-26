import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { zipSync } from 'fflate';

const dist = join(import.meta.dirname, 'dist');
const files = {};
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  const name = relative(dist, path).split(sep).join('/');
  if (!/^(manifest\.json|background\.js|sidepanel\.html|icons\/icon-(16|48|128)\.png|_locales\/(en|es|ca)\/messages\.json|assets\/[\w.-]+\.(js|css))$/.test(name))
    throw new Error('Archivo inesperado en dist: ' + name);
  files[name] = readFileSync(path);
}
writeFileSync(new URL('../../comparador-precios-extension.zip', import.meta.url), zipSync(files));
