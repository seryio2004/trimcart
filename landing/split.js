(() => {
  const es = document.documentElement.lang.startsWith('es');
  const eur = cents => new Intl.NumberFormat(es ? 'es-ES' : 'en-IE', {style:'currency', currency:'EUR'}).format(cents / 100);
  const quotes = [[850, 200], [950, 0], [775, 500]];
  const ticket = document.querySelector('.split-ticket');
  function compare() {
    const [item, shipping] = quotes[Number(ticket.querySelector(':checked').value)];
    const total = 1800 + item + shipping;
    const delta = total - 3000;
    ticket.querySelector('#split-math').textContent =
      'AliExpress ' + eur(1800) + ' + ' + eur(item) + (es ? ' + envío ' : ' + shipping ') + eur(shipping);
    ticket.querySelector('#split-result').textContent = eur(total) + ' · ' + eur(Math.abs(delta)) +
      (delta > 0 ? (es ? ' más' : ' more') : (es ? ' menos' : ' less'));
  }
  ticket.addEventListener('change', compare);
  compare();
})();
