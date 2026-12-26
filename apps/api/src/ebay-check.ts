import { EbayProvider, loadEbayEnv } from './ebay';

try {
  loadEbayEnv();
  const ebay = new EbayProvider();
  if (ebay.mode === 'synthetic') {
    console.log('Sin credenciales eBay: configurar EBAY_CLIENT_ID y EBAY_CLIENT_SECRET. No se ha llamado a la red.');
    process.exitCode = 1;
  } else {
    // One Browse search (plus OAuth if needed), no cart/customer data.
    const result = await ebay.search({ lineId: 'check', marketplaceId: 'ebay-es', productId: 'check',
      title: 'USB cable', variant: {}, quantity: 1, selected: true, locked: false, url: 'https://www.ebay.es/' },ebay.budget(2));
    console.log(JSON.stringify({ mode: ebay.mode, env: ebay.env, status: result.status, offers: result.offers.length,
      pricedOffers: result.offers.filter(o => o.unitPriceCents !== undefined).length, calls: ebay.dailyCalls }));
    if (result.status !== 'ok') process.exitCode = 1;
  }
} catch {
  console.error('No se pudo comprobar eBay. Revisar configuración local.');
  process.exitCode = 1;
}
