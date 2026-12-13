import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'alicart-sampler', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath,
  args: [fileURLToPath(new URL('./cli.js', import.meta.url))], env: { EBAY_CLIENT_ID: '', EBAY_CLIENT_SECRET: '' } }));
const basket = JSON.parse(readFileSync(new URL('./examples/sampler-esp32.json', import.meta.url), 'utf8'));
const response = await client.callTool({ name: 'open_aliexpress_review', arguments: {
  ...basket, title: 'Sampler ESP32-S3 · 64 pasos', openBrowser: !process.argv.includes('--no-open'),
} });
if (response.isError || !response.structuredContent) {
  await client.close();
  throw new Error('No se pudo crear la revisión del sampler.');
}
const { url, expiresAt, reviewId } = response.structuredContent;
console.log(url);
console.log('Mantén este proceso abierto durante la revisión. Pulsa Intro para consultar el resultado y Ctrl+C para salir.');
process.stdin.on('data', async () => {
  const result = await client.callTool({ name: 'get_aliexpress_review', arguments: { reviewId } });
  console.log(result.content[0].text);
});
const stop = async () => { await client.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setTimeout(stop, Math.max(0, Date.parse(expiresAt) - Date.now()));
