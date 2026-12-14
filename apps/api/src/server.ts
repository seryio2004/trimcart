import { createServer } from 'node:http';
import { handle } from './app';
import { AliCatalog, loadAliEnv } from './aliexpress';
import { loadEbayEnv } from './ebay';

loadEbayEnv();
loadAliEnv();
const ali = new AliCatalog();

const port = Number(process.env.PORT ?? 8787);
// Solo loopback: no exponer el servidor de demostración a la red local.
createServer((req, res) => { void handle(req, res, undefined, undefined, ali); }).listen(port, '127.0.0.1', () => {
  console.log(`TrimCart · API local en http://127.0.0.1:${port}`);
  console.log(`Carrito de prueba: http://127.0.0.1:${port}/demo/carrito-aliexpress`);
});
