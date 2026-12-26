const menu = document.querySelector('.menu');
const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
menu.onclick = () => menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', event => { if (!menu.contains(event.target)) closeMenu(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const travel = 'cubic-bezier(.45,0,.1,1)';
const settle = 'cubic-bezier(.25,.8,.25,1)';

const modal = document.querySelector('#trailer-modal');
const video = modal.querySelector('video');
const fallback = modal.querySelector('[role="status"]');
for (const opener of document.querySelectorAll('[aria-controls="trailer-modal"]')) {
  opener.onclick = () => {
    fallback.hidden = true;
    video.hidden = false;
    modal.showModal();
    video.poster = video.dataset.poster;
    video.src = video.dataset.src;
    video.play().catch(() => {
      // If autoplay is blocked, leave native controls available.
      if (modal.open && video.error) showFallback();
    });
  };
}
function showFallback() {
  if (!modal.open) return;
  video.hidden = true;
  fallback.hidden = false;
}
video.onerror = showFallback;
modal.querySelector('button').onclick = () => modal.close();
modal.onclick = event => {
  if (event.target === modal) modal.close();
};
modal.onclose = () => {
  video.pause();
  video.removeAttribute('src');
  video.load(); // Reset the timeline and stop any pending download.
};

for (const mascot of document.querySelectorAll('.mascot')) {
  mascot.onerror = () => { mascot.style.visibility = 'hidden'; };
  if (mascot.complete && !mascot.naturalWidth) mascot.onerror();
}

// Checkout quotes AB and BB (docs/ENSAYO-REAL-ALIEXPRESS-2026-12-26.md) and T6 (docs/discovery.md, §8). The last case is SINTÉTICO.
// Amounts in cents. Import charges are recorded as displayed, never inferred or split.
const customsText = {
  en: {
    locale: 'en-IE', measured: { ab: 'MEASURED 26 DEC 2026', t6: 'MEASURED 14 DEC 2026' }, illustrative: 'ILLUSTRATIVE · LEVEL C',
    pending: 'Pending', fees: 'Import charges', zero: '€0',
    receipts: [
      ['estimated', 'One module from each seller, with free shipping. AliExpress shows a single import amount.'],
      ['estimated', 'Both units from the same listing: €6.05 less. Same subtotal and free shipping.'],
      ['estimated', 'Seven items. Import charges came to about a third of the price of the goods. AliExpress doesn’t itemise them.'],
      ['No charge', 'SYNTHETIC example. Delivered in 3–7\u00a0days from the EU. Without a confirmed price or shipping, the total stays pending.']
    ]
  },
  es: {
    locale: 'es-ES', measured: { ab: 'MEDIDO 26/12/2026', t6: 'MEDIDO 14/12/2026' }, illustrative: 'ILUSTRATIVO · NIVEL C',
    pending: 'Pendiente', fees: 'Gastos de importación', zero: '0 €',
    receipts: [
      ['estimada', 'Un módulo de cada vendedor, con envío gratis. AliExpress muestra un único importe de importación.'],
      ['estimada', 'Las dos unidades en el mismo anuncio: 6,05 € menos. Mismo subtotal y envío gratis.'],
      ['estimada', 'Siete artículos. La importación equivale a un tercio del precio de las piezas. AliExpress no la desglosa.'],
      ['Sin recargo', 'Ejemplo SINTÉTICO. Entrega en 3–7\u00a0días desde la UE. Sin precio ni portes confirmados, el total queda pendiente.']
    ]
  }
};

function setupCustoms(stage) {
  const routes = stage.querySelector('.routes');
  const buttons = [...routes.querySelectorAll('button')];
  const ticket = stage.querySelector('.customs-ticket');
  const charges = ticket.querySelector('.charges');
  const amount = ticket.querySelector('strong');
  const note = ticket.querySelector('.route-note');
  const text = customsText[document.documentElement.lang];
  const euros = new Intl.NumberFormat(text.locale, { style: 'currency', currency: 'EUR' });
  const price = cents => euros.format(cents / 100);
  const receipts = [
    { test: 'ab', products: 3458, shipping: 0, fees: 1210 },
    { test: 'ab', products: 3458, shipping: 0, fees: 605 },
    { test: 't6', products: 10834, shipping: 1583, fees: 3630 },
    { synthetic: true, fees: 0 }
  ];
  buttons.forEach((button, index) => {
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      const { synthetic, test, products, shipping, fees } = receipts[index];
      const [detail, description] = text.receipts[index];
      ticket.querySelector('.origin').textContent = synthetic ? text.illustrative : text.measured[test];
      ticket.querySelector('h3').textContent = button.textContent;
      charges.querySelector('span').textContent = detail;
      charges.querySelectorAll('b').forEach((value, i) => {
        const cents = [products, shipping, fees][i];
        value.textContent = cents == null ? text.pending : price(cents);
      });
      ticket.querySelector('.surcharge span').textContent = synthetic ? text.fees : 'Total';
      amount.textContent = synthetic ? text.zero : price(products + shipping + fees);
      note.textContent = description;
      if (!reduced.matches) {
        ticket.animate([{ transform: 'translateY(-8px)' }, { transform: 'none' }], { duration: 400, easing: settle });
        amount.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 450, easing: settle });
      }
    };
  });
  routes.hidden = false;
}

setupCustoms(document.querySelector('.customs-demo'));

// Preserve the final frame in HTML. Build a descending strip only for digits that change.
function buildReels(amount) {
  const end = amount.textContent;
  const value = document.createElement('span');
  value.className = 'static-amount';
  value.textContent = end;
  const reels = document.createElement('span');
  reels.className = 'reels';
  reels.setAttribute('aria-hidden', 'true');
  amount.replaceChildren(value, reels);
  [...end].forEach((char, index) => {
    const start = amount.dataset.from[index];
    if (!start || char === start) {
      reels.append(char === ' ' ? '\u00a0' : char);
      return;
    }
    const digit = document.createElement('span');
    const rail = document.createElement('span');
    digit.className = 'digit';
    rail.className = 'rail';
    const steps = (Number(start) - Number(char) + 10) % 10;
    for (let step = 0; step <= steps; step++) {
      const row = document.createElement('span');
      row.textContent = (Number(char) + step) % 10;
      rail.append(row);
    }
    digit.append(rail);
    reels.append(digit);
  });
}

function setup(stage) {
  const name = stage.dataset.demo;
  const one = selector => stage.querySelector(selector);
  const all = selector => [...stage.querySelectorAll(selector)];
  const target = id => one('[data-target="' + id + '"]');
  const replay = document.querySelector('[data-replay="' + name + '"]');
  const cursor = one('.cursor');
  const amount = one('.amount');
  const finalAmount = amount?.textContent;
  let clips = [];
  let visible = false;
  let running = false;
  let played = false;
  let runMode = 'tour';

  function animate(element, frames, delay, duration, easing = settle) {
    const clip = element.animate(frames, { delay, duration, easing, fill: 'both' });
    clip.pause();
    clips.push(clip);
    return clip;
  }
  function show(element, at, distance = 10) {
    animate(element, [
      { opacity: 0, transform: 'translateY(' + distance + 'px)' },
      { opacity: 1, transform: 'none' }
    ], at, 540);
  }
  function hide(element, at) {
    animate(element, [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateY(-7px)' }
    ], at, 200);
  }
  function roll(at) {
    all('.rail').reverse().forEach((rail, index) => {
      const offset = (1 / rail.children.length - 1) * 100;
      animate(rail, [
        { transform: 'translateY(' + offset + '%)' },
        { transform: 'translateY(.035em)', offset: .86 },
        { transform: 'none' }
      ], at + index * 75, 970, travel);
    });
  }
  function press(id, at) {
    animate(target(id), [{ transform: 'none' }, { transform: 'scale(.966)', offset: .4 }, { transform: 'none' }], at, 245);
  }

  // The target stays fixed. All positions are relative to the stage, even after reflow.
  function point(element, fraction) {
    const bounds = stage.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return 'translate(' + (rect.left - bounds.left + rect.width * fraction) + 'px,' +
      (rect.top - bounds.top + rect.height * .6) + 'px)';
  }
  function gesture(first, second) {
    const start = point(one(name === 'optimize' ? '.shop .vendor' : '.listing .sensor'), .6);
    const click = point(target(first), .93);
    const frames = [];
    function stop(time, transform, opacity = 1) {
      frames.push({ time, transform, opacity, easing: travel });
    }
    stop(0, start, 0);
    stop(310, start);
    stop(1110, click);
    stop(1250, click + ' scale(.84)');
    stop(1430, click);
    if (second) {
      const save = point(target(second), .91);
      stop(2300, click);
      stop(3250, save);
      stop(3390, save + ' scale(.84)');
      stop(3540, save);
      stop(3880, save, 0);
    } else {
      stop(1830, click, 0);
    }
    const duration = frames.at(-1).time;
    animate(cursor, frames.map(({ time, ...frame }) => ({ ...frame, offset: time / duration })), 340, duration, 'linear');
  }
  function compose() {
    const tour = runMode === 'tour';
    const click = tour ? 1500 : 0;
    if (name === 'optimize') {
      if (tour) gesture('optimize');
      press('optimize', click);
      all('.audit-value').forEach((value, i) => show(value, click + 180 + i * 190));
      hide(one('.review .before'), click + 1070);
      show(one('.review .arrive'), click + 1190);
      roll(click + 2200);
      hide(one('.saved .before'), click + 2720);
      show(one('.saved .arrive'), click + 2860);
      animate(one('.seal div'), [
        { opacity: 0, transform: 'scale(1.38) rotate(9deg)' },
        { opacity: 1, transform: 'scale(.94)', offset: .62 },
        { opacity: 1, transform: 'none' }
      ], click + 3200, 480, travel);
    } else if (name === 'capture') {
      if (tour) gesture('capture', 'save');
      if (runMode !== 'save') {
        press('capture', click);
        all('.fields span').forEach((field, i) => show(field, click + 180 + i * 100, 5));
        show(one('.source'), click + 740, 5);
      }
      const save = runMode === 'save' ? 0 : click + 2140;
      press('save', save);
      roll(save + 140);
    } else {
      show(one('.call'), 650);
      all('.return').forEach((row, i) => show(row, 1600 + [0, 220, 340, 1120, 1380][i]));
    }
  }

  function cancel() {
    clips.forEach(clip => clip.cancel());
    clips = [];
    if (amount) amount.textContent = finalAmount;
    running = false;
  }
  function sync() {
    if (!running) return;
    const play = visible && !document.hidden && !modal.open;
    for (const clip of clips) {
      if (clip.playState === 'finished') continue;
      if (play) clip.play();
      else clip.pause();
    }
  }
  function start(mode = 'tour', elapsed = 0) {
    cancel();
    if (reduced.matches) return;
    played = true;
    runMode = mode;
    if (amount) buildReels(amount);
    compose();
    running = true;
    clips.forEach(clip => { clip.currentTime = elapsed; });
    const last = clips.reduce((a, b) => a.effect.getComputedTiming().endTime > b.effect.getComputedTiming().endTime ? a : b);
    last.onfinish = () => { if (clips.includes(last)) cancel(); };
    sync();
  }
  function bind() {
    replay.onclick = () => {
      if (stage.getBoundingClientRect().bottom > innerHeight || stage.getBoundingClientRect().top < 0) {
        stage.scrollIntoView({ block: 'center' });
      }
      start();
    };
    all('[data-target]').forEach(button => {
      button.onclick = () => start(button.dataset.target);
    });
  }
  function motionPreference() {
    cancel();
    // With reduced motion all values are static. Hide transport controls and keep the illustrated labels.
    replay.hidden = reduced.matches;
    all('[data-target]').forEach(button => { button.disabled = reduced.matches; });
    if (visible && !played && !reduced.matches) start();
  }
  bind();
  motionPreference();
  reduced.addEventListener('change', motionPreference);
  document.addEventListener('visibilitychange', sync);
  modal.addEventListener('toggle', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .35;
    if (visible && !played && !reduced.matches) start();
    else sync();
  }, { threshold: [.35] }).observe(stage);
  new ResizeObserver(() => {
    if (running && cursor) start(runMode, Math.max(...clips.map(clip => clip.currentTime)));
  }).observe(stage);
}

document.fonts.ready.then(() => document.querySelectorAll('[data-demo]').forEach(setup));
