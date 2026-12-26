// Desde la raíz: node landing/scripts/generar-iconos.mjs
// Dibuja el logotipo y genera todos los iconos de la web y de la extensión.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const asset = name => fileURLToPath(new URL('../assets/' + name, import.meta.url));
const extension = name => fileURLToPath(new URL('../../apps/extension/public/icons/' + name, import.meta.url));
const [green, ink, cream, lemon] = ['#087a5c', '#092f2b', '#fffdf5', '#ffda44'];

const wrap = (radius, content) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <title>TrimCart</title>
  <rect width="64" height="64" rx="${radius}" fill="${green}"/>
${content}</svg>
`;

const logo = (radius = 15) => wrap(radius, `  <g fill="${cream}" stroke="${cream}" stroke-linejoin="round" stroke-linecap="round">
    <path fill="none" stroke-width="5.5" d="M7.5 12.5h4.8c2.2 0 3.9 1.3 4.5 3.4L22.6 38.75q.9 3 3.9 3H29"/>
    <path stroke-width="3" d="M19.5 20.5h22L31.5 43H27Z"/>
  </g>
  <path fill="${lemon}" stroke="${lemon}" stroke-width="3" stroke-linejoin="round" d="M50.5 17.5h4c1.7 0 2.7 1.5 2.2 3.1l-5.2 15.9c-.8 2.4-2.6 3.5-5 3.5h-6Z"/>
  <g fill="${ink}"><ellipse cx="24.8" cy="27.3" rx="3.1" ry="4.5"/><ellipse cx="34.2" cy="27.3" rx="3.1" ry="4.5"/></g>
  <g fill="${cream}"><circle cx="25.9" cy="25.5" r="1.3"/><circle cx="35.3" cy="25.5" r="1.3"/></g>
  <path fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round" d="M26.5 37q2.7 1.9 5.4 0"/>
  <g fill="${cream}"><circle cx="25.5" cy="52.3" r="4.9"/><circle cx="43.5" cy="52.3" r="4.9"/></g>
`);

// 16 px and browser tabs. Eyes, edges and wheels sit on multiples of 4, so they land on whole pixels at 16 px.
const small = wrap(13, `  <path fill="${cream}" d="M6 8h8c3 0 4.5 1.2 5.2 4L21 20h23.5L34 44h-6.5c-3.2 0-5-1.5-5.9-4.5L14 16H6a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z"/>
  <path fill="${lemon}" d="M50 16h7c2 0 3.3 1.7 2.7 3.7L54 37c-.8 2.2-2.5 3-4.7 3H39.5Z"/>
  <g fill="${ink}"><rect x="24" y="24" width="4" height="10" rx="1.5"/><rect x="32" y="24" width="4" height="10" rx="1.5"/></g>
  <g fill="${cream}"><circle cx="24" cy="52" r="4.6"/><circle cx="44" cy="52" r="4.6"/></g>
`);

writeFileSync(asset('trimcart-logo.svg'), logo());
writeFileSync(asset('favicon.svg'), small);

const browser = await chromium.launch();
async function png(size, svg) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  const image = await page.screenshot({ omitBackground: true });
  await page.close();
  return image;
}
try {
  for (const [path, size, svg = logo()] of [
    [extension('icon-16.png'), 16, small],
    [extension('icon-48.png'), 48],
    [extension('icon-128.png'), 128],
    [asset('trimcart-logo-512.png'), 512],
    [asset('apple-touch-icon.png'), 180, logo(0)], // iOS rounds the corners itself.
  ]) writeFileSync(path, await png(size, svg));

  // favicon.ico: directory of embedded PNGs for clients without SVG favicons.
  const sizes = [16, 32, 48];
  const images = [];
  for (const size of sizes) images.push(await png(size, size === 16 ? small : logo()));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  images.forEach((image, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(sizes[i], at);
    head.writeUInt8(sizes[i], at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(image.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += image.length;
  });
  writeFileSync(fileURLToPath(new URL('../favicon.ico', import.meta.url)), Buffer.concat([head, ...images]));
} finally {
  await browser.close();
}
