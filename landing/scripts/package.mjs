// Package only the compiled, allowlisted extension files for direct downloads.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { unzipSync } from 'fflate';

const zip = readFileSync('comparador-precios-extension.zip');
const files = unzipSync(zip);
const root = 'apps/extension/dist';
const built = readdirSync(root, { recursive:true, withFileTypes:true })
  .filter(entry => entry.isFile())
  .map(entry => (entry.parentPath.replaceAll('\\','/') + '/' + entry.name).slice(root.length + 1));
assert.deepEqual(Object.keys(files).sort(), built.sort());
for (const name of built) assert(readFileSync(root + '/' + name).equals(files[name]), name);
const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']));
assert.deepEqual(manifest.permissions.toSorted(), ['activeTab','scripting','sidePanel','storage']);
assert(!manifest.host_permissions && !manifest.optional_host_permissions);
writeFileSync('landing/trimcart.zip', zip);
console.log('TrimCart', manifest.version, built.length, 'files verified');
