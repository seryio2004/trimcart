import { AliCatalog, loadAliEnv } from './aliexpress';

try {
  loadAliEnv();
  const ali = new AliCatalog();
  if (!ali.enabled) {
    console.log('Sin credenciales AliExpress: configurar ALIEXPRESS_GATEWAY=open-platform, ALIEXPRESS_APP_KEY y ALIEXPRESS_APP_SECRET en apps/api/.env. No se ha llamado a la red.');
    process.exitCode = 1;
  } else {
    const budget = { remaining: 1 };
    const result = await ali.search({
      lineId: 'check', marketplaceId: 'aliexpress', productId: 'check',
      title: 'USB cable', variant: {}, quantity: 1, selected: true, locked: false, url: 'https://es.aliexpress.com/',
    }, budget);
    console.log(JSON.stringify({
      gateway: process.env.ALIEXPRESS_GATEWAY || (process.env.ALIEXPRESS_LEGACY_TOP === 'enabled' ? 'legacy-top' : 'disabled'),
      status: result.status,
      offers: result.offers.length,
      pricedOffers: result.offers.filter(o => o.unitPriceCents !== undefined).length,
    }));
    if (result.status !== 'ok') process.exitCode = 1;
  }
} catch {
  console.error('No se pudo comprobar AliExpress. Revisar configuración local.');
  process.exitCode = 1;
}
