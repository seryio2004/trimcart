// Desde la raíz: node landing/scripts/verificar.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const local = path => fileURLToPath(new URL('../' + path, import.meta.url));
const hasVideo = ['', '-en'].every(l => existsSync(local(`assets/trimcart-trailer${l}-720p.mp4`)));
const hasPoster = ['', '-en'].every(l => existsSync(local(`assets/portada-x${l}.jpg`)));

// WCAG AA for visible, solid-colour text against its nearest opaque background.
function textContrast() {
  const rgb = color => color.match(/[\d.]+/g).map(Number);
  const luminance = color => rgb(color).slice(0, 3).reduce((sum, channel, i) => {
    const value = channel / 255;
    const linear = value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    return sum + linear * [.2126, .7152, .0722][i];
  }, 0);
  let min = Infinity;
  for (const el of document.body.querySelectorAll('*')) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (![...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue;
    const style = getComputedStyle(el);
    let background = el;
    while (background && rgb(getComputedStyle(background).backgroundColor)[3] === 0) background = background.parentElement;
    if (!background) continue;
    const fg = luminance(style.color);
    const bg = luminance(getComputedStyle(background).backgroundColor);
    const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.67 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) throw Error(el.textContent + ' · contraste ' + ratio);
    min = Math.min(min, ratio);
  }
  return min;
}

const browser = await chromium.launch();
try {
  for (const prefix of ['', 'es/']) for (const slug of ['privacy', 'support']) {
    const guide = await browser.newPage({ viewport: {width:360,height:740} });
    await guide.goto(new URL('../' + prefix + slug + '/index.html', import.meta.url).href);
    assert.equal(await guide.locator('html').getAttribute('lang'), prefix ? 'es' : 'en');
    assert.equal(await guide.evaluate(() => document.documentElement.scrollWidth), 360);
    if (slug === 'support') assert.equal(new URL(await guide.locator('[download]').evaluate(a => a.href)).pathname, local('trimcart.zip'));
    await guide.close();
  }
  const pages = [
    { path: '', switchTo: '/es/', measured: ['MEASURED 26 DEC 2026', 'MEASURED 26 DEC 2026', 'MEASURED 14 DEC 2026'], illustrative: 'ILLUSTRATIVE · LEVEL C',
      synthetic: /SYNTHETIC/, totals: ['€46.68', '€40.63', '€160.47', '€0'] },
    { path: 'es/', switchTo: '/', measured: ['MEDIDO 26/12/2026', 'MEDIDO 26/12/2026', 'MEDIDO 14/12/2026'], illustrative: 'ILUSTRATIVO · NIVEL C',
      synthetic: /SINTÉTICO/, totals: ['46,68 €', '40,63 €', '160,47 €', '0 €'] },
  ];
  for (const lang of pages) for (const [width, height] of [[1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844], [360, 740]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(5000);
    const errors = [];
    let requests = 0;
    let simulateMissing = !hasVideo;
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    // Serve files locally in Playwright. Empty media exercises the player's error handler.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      assert.equal(url.origin, 'https://trimcart.test');
      const path = url.pathname.slice(1).replace(/(^|\/)$/, '$1index.html');
      if (path.endsWith('.mp4')) {
        requests++;
        if (simulateMissing) return route.fulfill({ contentType: 'video/mp4', body: '' });
      }
      if (!hasPoster && path.startsWith('assets/portada-x')) return route.fulfill({ path: local('assets/og-trimcart.png') });
      return route.fulfill({ path: local(path) });
    });
    await page.goto('https://trimcart.test/' + lang.path);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => { img.loading = 'eager'; return img.decode(); }));
    });
    const checkWidth = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await checkWidth();
    const radio = page.locator('.split-ticket input');
    for (const [i, expected] of ['28.50','27.50','30.75'].entries()) {
      await radio.nth(i).check();
      assert((await page.locator('#split-result').innerText()).includes(lang.path ? expected.replace('.', ',') : expected));
    }
    await page.evaluate(() => window.scrollTo(0,0));
    assert.equal(requests, 0);
    assert.equal(await page.locator('video').getAttribute('src'), null);
    assert(await page.locator('[data-replay="optimize"]').isHidden());
    assert.equal(await page.locator('.cut img').evaluate(img => img.getAnimations().length), 0);
    const ticket = page.locator('#customs-ticket');
    const choices = page.locator('.routes button');
    assert.equal(await choices.count(), 4);
    for (const i of [1, 2, 3, 0]) {
      await choices.nth(i).press('Enter');
      assert.equal(await page.locator('.routes [aria-pressed=true]').count(), 1);
      assert.equal(await choices.nth(i).getAttribute('aria-pressed'), 'true');
      assert.equal((await ticket.locator('strong').innerText()).replaceAll('\u00a0', ' '), lang.totals[i]);
      assert.equal(await ticket.locator('.origin').innerText(), i === 3 ? lang.illustrative : lang.measured[i]);
      if (i === 3) assert.match(await ticket.innerText(), lang.synthetic);
      await checkWidth();
    }
    const ratio = await page.evaluate(textContrast);
    const modal = page.locator('#trailer-modal');
    const openers = page.locator('[aria-controls="trailer-modal"]');
    assert.equal(await openers.count(), 3);
    for (const i of [0, 1, 2]) {
      if (i === 2) simulateMissing = true;
      const opener = openers.nth(i);
      await opener.click();
      await modal.waitFor();
      if (simulateMissing) await modal.locator('[role=status]').waitFor();
      else await page.waitForFunction(() => document.querySelector('video').currentTime > 0);
      await checkWidth();
      if (i === 0) await page.keyboard.press('Escape');
      if (i === 1) await page.mouse.click(2, 2);
      if (i === 2) await modal.locator('button').click();
      await modal.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => {
        const video = document.querySelector('video');
        return video.paused && video.currentTime === 0 && !video.hasAttribute('src');
      });
      assert(await opener.evaluate(el => el === document.activeElement));
    }
    assert(requests > 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('[data-replay="optimize"]').click();
    assert(await page.locator('.hero-demo .reels').isVisible());
    await checkWidth();
    // Every in-page link must have a target, and the language link must reach the other page.
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')]
      .filter(a => !document.getElementById(a.hash.slice(1))).map(a => a.hash)), []);
    await page.locator('.mast .lang').click();
    await page.waitForURL('https://trimcart.test' + lang.switchTo);
    assert.deepEqual(errors, []);
    console.log(lang.path || '/', width + '×' + height, 'OK · contraste mínimo', ratio.toFixed(2), '· 0 errores');
    await page.close();
  }
  console.log(hasVideo ? 'Vídeo local + fallback probado.' : 'Sin MP4 local. Solo fallback probado con vídeo vacío.');
  if (!hasPoster) console.log('Sin portada local. Se usó la tarjeta OG en la prueba.');
} finally {
  await browser.close();
}
