// Desde la raíz: node landing/scripts/generar-social.mjs
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const asset = name => new URL('../assets/' + name, import.meta.url);
const mascot = asset('mascot-snip.png');
const illustration = existsSync(mascot) ? mascot : asset('trimcart-logo.svg');
if (illustration !== mascot) console.warn('Falta mascot-snip.png. Se usará el logotipo provisionalmente.');

const browser = await chromium.launch();
try {
  for (const [id, width, height, scale] of [
    ['og-trimcart', 1200, 630, 1],
    ['og-trimcart-en', 1200, 630, 1],
    ['readme-hero', 800, 340, 2],
    ['readme-hero-en', 800, 340, 2],
    ['readme-customs', 800, 320, 2],
    ['readme-customs-en', 800, 320, 2],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    await page.goto(new URL('tarjeta.html#' + id, import.meta.url).href);
    const card = page.locator('main:target');
    await card.evaluate(async (element, src) => {
      const img = element.querySelector('.mascot');
      if (img) img.src = src;
      await Promise.all([...element.querySelectorAll('img')].map(image => image.decode()));
      await document.fonts.ready;
      if (element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight) {
        throw new Error('Contenido desbordado en ' + element.id);
      }
    }, illustration.href);
    const path = fileURLToPath(asset(id + '.png'));
    await card.screenshot({ path, scale: 'device' });
    console.log(path, width * scale, '×', height * scale);
    await page.close();
  }
} finally {
  await browser.close();
}
