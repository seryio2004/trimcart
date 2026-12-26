// npm run package && node docs/store/capture.mjs
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
const browser = await chromium.launch();
try {
for (const lang of ['en','es']) {
  const es = lang === 'es';
  const page = await browser.newPage({locale:es?'es-ES':'en-US',viewport:{width:440,height:740},reducedMotion:'reduce'});
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://panel.test') return route.abort();
    return route.fulfill({ path:resolve('apps/extension/dist', '.'+url.pathname) });
  });
  await page.goto('https://panel.test/sidepanel.html?demo');
  await page.waitForSelector('.summary .value.strong',{timeout:5000});
  const dir='docs/store/'+lang;
  await mkdir(dir,{recursive:true});
  const slides = es ? [
    ['Compara la cesta','Revisa el total de tu selección y las combinaciones evaluadas.'],
    ['Elige una propuesta','Comprueba cuánto cuesta cada opción antes de decidir.'],
    ['Revisa cada pieza','Contrasta el modelo y la variante. Bloquea lo que quieras conservar.'],
    ['Busca en otras tiendas','Abre la búsqueda y confirma vendedor, cantidad y envío en la ficha.'],
    ['Tú eliges las tiendas','Activa solo las que quieras comparar. Empieza sin servidor ni claves.']
  ] : [
    ['Compare your basket','Check the total for your selection and the combinations evaluated.'],
    ['Choose a plan','See what each option costs before you decide.'],
    ['Check every item','Review the model and variant. Lock anything you want to keep.'],
    ['Explore other stores','Open a search and check the seller, quantity and shipping on the listing.'],
    ['Pick your stores','Choose which stores to compare. Get started without a server or API keys.']
  ];
  const frame=await browser.newPage({viewport:{width:1280,height:800}});
  await frame.goto('file://'+resolve('landing/index.html'));
  for (const [i,[title,body]] of slides.entries()) {
    const tab=[null,'plans','products',null,'settings'][i];
    if(tab) await page.locator('#tab-'+tab).click();
    if(i===3) { await page.locator(".line details summary").first().click(); await page.locator(".search-links").first().evaluate(el=>el.scrollIntoView({block:"start"})); }
    else if(i===1) await page.locator("#tab-plans").evaluate(el=>el.scrollIntoView({block:"start"}));
    else await page.evaluate(()=>window.scrollTo(0,0));
    const shot=await page.screenshot({animations:'disabled'});
    await frame.setContent(`<base href="file://${resolve('landing/assets')}/"><style>
    @font-face{font-family:B;src:url(bricolage-grotesque.woff2)}body{margin:0;background:#f8f6ee;color:#122e26;font:28px B}main{position:absolute;left:92px;top:76px;width:610px}
    header{display:flex;align-items:center;gap:14px;font-weight:800;font-size:38px}h1{font-size:82px;line-height:1;letter-spacing:-4px;margin:64px 0 24px}p{line-height:1.3;max-width:530px}small{position:absolute;left:92px;bottom:60px;font:bold 17px sans-serif;color:#08684f;letter-spacing:2px}
    aside{background:#08684f;position:absolute;right:0;top:0;width:500px;height:800px}aside img{margin:30px 0 0 -43px;border-radius:16px;box-shadow:0 12px 48px #122e2633}footer{position:absolute;bottom:18px;left:475px}</style>
    <main><header><img src="trimcart-logo.svg" width="56">TrimCart</header><h1>${title}</h1><p>${body}</p></main><footer><img width="220" src="mascot-${['wave','snip','inspect','inspect','wave'][i]}.png"></footer><aside><img src="data:image/png;base64,${shot.toString('base64')}"></aside><small>0${i+1} / 05　·　${es?'SINTÉTICO':'SYNTHETIC DEMO'}</small>`);
    await frame.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()))});
    await frame.screenshot({path:dir+'/'+(i+1)+'.png'});
  }
  await frame.close(); await page.close();
}
} finally { await browser.close(); }
