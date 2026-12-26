import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureProductOffer } from '../src/adapters/offer-capture';
import { api } from '../src/sidepanel/api';
import { loadSettings, saveSettings, clearSettings } from '../src/sidepanel/storage';
import { toSnapshot } from '../src/shared/messages';

afterEach(() => vi.unstubAllGlobals());

describe('SINTÉTICO · ficha de producto', () => {
  const base = { '@type': 'Product', name: 'SINTÉTICO Z', brand: 'A' };
  const offer = { price: '2.30', priceCurrency: 'EUR' };
  function capture(json: unknown, url = 'https://www.amazon.es/dp/SINTETICO1?tag=quitar') {
    vi.stubGlobal('location', new URL(url));
    vi.stubGlobal('document', {
      title: 'SINTÉTICO',
      querySelector: () => null,
      querySelectorAll: () => [{ textContent: JSON.stringify(json) }],
    });
    return captureProductOffer();
  }

  it('rechaza páginas sin evidencia de producto, pagos, dominios ajenos y fichas mezcladas', () => {
    expect(capture({}).kind).toBe('unsupported');
    expect(capture(base, 'https://www.amazon.es/checkout').kind).toBe('unsupported');
    expect(capture(base, 'https://www.amazon.es.invalid/dp/a').kind).toBe('unsupported');
    expect(capture({ '@graph': [base, { ...base, offers: offer }] }).kind).toBe('unsupported');
  });

  it('no usa mínimos, ofertas agotadas ni el primer precio de varias variantes', () => {
    for (const offers of [[offer, offer], { ...offer, availability: 'https://schema.org/OutOfStock' },
      { '@type': 'AggregateOffer', priceCurrency: 'EUR', lowPrice: '0.01' }, { ...offer, priceCurrency: 'USD' }]) {
      const data = capture({ ...base, offers });
      expect(data).toMatchObject({ kind: 'ok', offer: { url: 'https://www.amazon.es/dp/SINTETICO1' } });
      expect(data).not.toHaveProperty('offer.unitPriceCents');
    }
  });

  it('no presenta como portes de España una tarifa de otro país o una de varias', () => {
    const rate = { shippingRate: { value: '0', currency: 'EUR' } };
    for (const shippingDetails of [[rate, rate], { ...rate, shippingDestination: { addressCountry: 'FR' } }]) {
      const data = capture({ ...base, offers: { ...offer, shippingDetails } });
      expect(data).toMatchObject({ kind: 'ok', offer: { unitPriceCents: 230 } });
      expect(data).not.toHaveProperty('offer.shippingCents');
    }
  });

  it('solo anuncia portes cuando el destino confirma España sin restricciones adicionales', () => {
    const shippingRate = { value: '0', currency: 'EUR' };
    for (const shippingDetails of [
      { shippingRate },
      { shippingRate, shippingDestination: { addressCountry: 'ES', postalCodeRange: { postalCodeBegin: '35000', postalCodeEnd: '38999' } } },
      { shippingRate, shippingDestination: { addressCountry: 'ES', addressRegion: 'Madrid' } },
      { shippingRate, shippingDestination: { addressCountry: 'ES' }, doesNotShip: true },
    ]) {
      const data = capture({ ...base, offers: { ...offer, shippingDetails } });
      expect(data).toMatchObject({ kind: 'ok', offer: { unitPriceCents: 230 } });
      expect(data).not.toHaveProperty('offer.shippingCents');
    }
    expect(capture({ ...base, offers: { ...offer, shippingDetails: {
      shippingRate, shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'ES' }, doesNotShip: false,
    } } })).toMatchObject({ kind: 'ok', offer: { unitPriceCents: 230, shippingCents: 0 } });
  });

  it('un precio de un grupo de variantes no se convierte en precio unitario si el tipo viene como lista', () => {
    const data = capture({ ...base, offers: { ...offer, '@type': ['Thing', 'AggregateOffer'] } });
    expect(data).toMatchObject({ kind: 'ok' });
    expect(data).not.toHaveProperty('offer.unitPriceCents');
  });

  it('un servidor incompatible activa el cálculo local y los portes observados no crean una cotización', async () => {
    vi.stubGlobal('fetch', async () => Response.json({}));
    const snapshot = toSnapshot({ kind: 'ok', market: 'ES-peninsula', lines: [{
      lineId: '1', productId: '1', title: 'SINTÉTICO', url: 'https://es.aliexpress.com/item/1.html',
      unitPriceCents: 100, shippingCents: 0, quantity: 1, variant: {},
    }] });
    const data = await api.analyze('http://localhost:8787', snapshot, {}, [], false);
    expect(data.offline).toBe(true);
    expect(data.result.original.totalCents).toBeUndefined();
    expect(snapshot.lines[0]).toHaveProperty('shippingCents', 0);
  });

  it('una dirección guardada antes del selector no autoriza el envío de la cesta', async () => {
    const apiBase = 'http://127.0.0.1:8788';
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ apiBase }) });
    expect(await loadSettings()).toMatchObject({ apiBase, apiEnabled: false });
  });

  it('ignora servidores externos y preferencias corruptas', async () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({
      apiEnabled: true, apiBase: 'https://example.invalid', constraints: { enabledMarketplaces: null, ownedMemberships: 42, exactMatchesOnly: false },
    }) });
    expect(await loadSettings()).toMatchObject({ apiEnabled: false, apiBase: 'http://127.0.0.1:8787', constraints: {
      enabledMarketplaces: expect.arrayContaining(['aliexpress']), ownedMemberships: [], exactMatchesOnly: true,
    } });
  });
});

it('SINTÉTICO · el panel avisa de la comisión antes de abrir y conserva una alternativa limpia', async () => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { OfferGroups } = await import('../src/sidepanel/Product');
  const offer = {
    title: 'SINTÉTICO Z', marketplaceId: 'aliexpress', productId: '123', variant: {}, match: 'uncertain' as const,
    evidence: 'explicit' as const, retrievedAt: '2026-12-14T00:00:00Z', source: 'AliExpress API · catálogo',
    url: 'https://s.click.aliexpress.com/e/_SINTETICO', directUrl: 'https://es.aliexpress.com/item/123.html', affiliate: true,
  };
  const render = (affiliate: boolean) => renderToStaticMarkup(createElement(OfferGroups, {
    offers: [{ ...offer, affiliate, url: affiliate ? offer.url : offer.directUrl }],
  }));
  const html = render(true);
  expect(html).toContain('sin coste extra para ti');
  expect(html.indexOf('sin coste extra')).toBeLessThan(html.indexOf(offer.url));
  expect(html).toContain('noreferrer sponsored');
  expect(html).toContain(offer.directUrl);
  expect(render(false)).not.toMatch(/sponsored|comisión|s\.click/);
});

it('SINTÉTICO · migra v1 PcComponentes una vez; 10€ → 5€ y desactivación persistente con aviso', async()=>{
  const old={apiEnabled:false,apiBase:'http://127.0.0.1:8787',constraints:{enabledMarketplaces:['aliexpress','amazon-es'],ownedMemberships:[],minSavingsCents:0}};
  const storage=new Map([['settings.v1',JSON.stringify(old)]]);
  vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)});
  const migrated=await loadSettings();
  expect(migrated.constraints.enabledMarketplaces).toEqual(['aliexpress','amazon-es','pccomponentes']);
  expect(storage.has('settings.v2')).toBe(true);
  const common={title:'SINTÉTICO Z42',brand:'Marca',mpn:'Z42',packSize:1,condition:'new' as const,shippingCents:0};
  const product={...common,unitPriceCents:1000};
  const offer={...common,marketplaceId:'pccomponentes',url:'https://www.pccomponentes.com/producto-z42',unitPriceCents:500};
  const compare=(constraints:typeof migrated.constraints)=>api.compareProduct(undefined,{product,customOffers:[offer],constraints});
  expect((await compare(migrated.constraints)).cheapest).toMatchObject({totalCents:500,offer:{marketplaceId:'pccomponentes'}});
  await saveSettings({...migrated,constraints:{...migrated.constraints,enabledMarketplaces:['aliexpress','amazon-es']}});
  const disabled=await loadSettings();expect(disabled.constraints.enabledMarketplaces).not.toContain('pccomponentes');
  const decision=await compare(disabled.constraints);expect(decision.cheapest?.totalCents).toBe(1000);
  expect(decision.offers.some(o=>o.marketplaceId==='pccomponentes')).toBe(false);
  const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const {Manual}=await import('../src/sidepanel/Product');
  const props={offers:[offer],change:()=>{},enabledMarketplaces:disabled.constraints.enabledMarketplaces};
  expect(renderToStaticMarkup(createElement(Manual,props))).toContain('Oferta excluida: PcComponentes');
  expect(renderToStaticMarkup(createElement(Manual,{...props,enabledMarketplaces:migrated.constraints.enabledMarketplaces}))).not.toContain('Oferta excluida:');
  await clearSettings(); expect(storage.size).toBe(0);
});
