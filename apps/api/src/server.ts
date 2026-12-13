import { createServer } from 'node:http';
import { handle } from './app';
import { loadAliEnv } from './aliexpress';
import { loadEbayEnv } from './ebay';

loadEbayEnv();
loadAliEnv();

const port = Number(process.env.PORT ?? 8787);
// Solo loopback: no exponer el servidor de demostración a la red local.
createServer((req, res) => { void handle(req, res); }).listen(port, '127.0.0.1', () => {
  console.log(`API de demostración (SINTÉTICO) en http://127.0.0.1:${port}`);
  console.log(`Carrito de prueba: http://127.0.0.1:${port}/demo/carrito-aliexpress`);
});
