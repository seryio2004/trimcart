import { useEffect, useRef, useState } from 'react';
import type { Offer } from '@cp/core';
import { Icon } from './Icon';
import { DEMO_LINES } from '../../../api/src/catalog';
import { affiliateNotice, listingUrl, marketplaceForUrl, productLink, promotionLink } from '../../../api/src/winners';
import { api, type CompareProductRequest, type CompareProductResponse, type ManualOffer } from './api';
import { COVERAGE_LABELS, FISCAL_NOTICE, MATCH_LABELS, money, shippingLabel, storeName } from './format';
import type { OfferCaptureResponse } from '../shared/messages';
import { activeApi, type Settings } from './storage';
import { Fields, euros, field, identity, parseEuros } from './Fields';
import { t, tx } from '../i18n';

export function Manual({ offers, change, catalog = [], expected, quantity, enabledMarketplaces }: {
  enabledMarketplaces?:readonly string[]; offers: ManualOffer[]; change: (next: ManualOffer[]) => void; quantity?: number; catalog?: PanelOffer[]; expected?: Record<string, string>;
}) {
  const candidates = catalog.filter(o => o.match !== 'rejected' &&
    (o.source?.startsWith('AliExpress API') || o.source?.startsWith('eBay API (live)')) && productLink(o.directUrl ?? o.url));
  const [error, setError] = useState('');
  const [captured, setCaptured] = useState('');
  const [capturing, setCapturing] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const canCapture = typeof chrome !== 'undefined' && !!chrome.runtime?.id;

  const setField = (name: string, value: string | undefined) => {
    const el = formRef.current?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
    if (el && value !== undefined) el.value = value;
  };
  const centsToInput = (cents: number | undefined) => cents === undefined ? undefined : euros(cents);

  const captureTabOffer = async () => {
    setCapturing(true); setError(''); setCaptured('');
    try {
      const res = await chrome.runtime.sendMessage<{ type: 'capture-offer' }, OfferCaptureResponse>({ type: 'capture-offer' });
      if (!res?.ok) {
        setError(res?.reason === 'no-permission'
          ? t('Pulsa el icono de TrimCart estando en la ficha del producto para dar permiso puntual.')
          : t('Abre una ficha HTTPS de producto (AliExpress, Amazon.es, eBay.es, PcComponentes) e inténtalo de nuevo.'));
        return;
      }
      const o = res.offer;
      // Una segunda captura puede omitir precios o atributos de la primera.
      formRef.current?.reset();
      setCaptured([t(o.unitPriceCents === undefined ? 'Ficha sin precio único en euros.' : 'Ficha leída.'),
        ...(o.shippingCents === undefined ? [] : [t('Envío anunciado {0}.', shippingLabel(o.shippingCents))]),
        t('Revisa la variante y confirma los portes antes de guardar.')].join(' '));
      const known = ['amazon-es', 'pccomponentes', 'aliexpress', 'ebay-es'];
      setField('store', known.includes(o.marketplaceId) ? o.marketplaceId : '');
      setField('url', o.url);
      setField('title', o.title);
      setField('brand', o.brand);
      setField('mpn', o.mpn);
      setField('gtin', o.gtin);
      setField('condition', o.condition);
      setField('unitPriceCents', centsToInput(o.unitPriceCents));
    } catch {
      setError(t('No se pudo leer la pestaña actual.'));
    } finally {
      setCapturing(false);
    }
  };

  return <details className="manual">
    <summary>{t('Añadir oferta manual ({0})', offers.length)}</summary>
    {offers.map((o,i) => <p className={o.marketplaceId === 'ebay-es' ? 'saved ebay' : 'saved'} key={i}><span>{storeName(o.marketplaceId)} · {money(o.unitPriceCents)}{o.finalOrder && ' · ' + t('Total {0}', money(o.finalOrder.totalCents))}</span> <button className="link"
      onClick={() => change(offers.filter(x => x !== o))}>{t('Quitar')}</button>{enabledMarketplaces && ['aliexpress','amazon-es','ebay-es','pccomponentes'].includes(o.marketplaceId) && !enabledMarketplaces.includes(o.marketplaceId) && <small className="warn" role="status">{t('Oferta excluida: {0} está desactivada en Preferencias. Activa la tienda para compararla.',storeName(o.marketplaceId))}</small>}</p>)}
    {candidates.length > 0 && <label className="field">{t('Revisar oferta del catálogo')}
      <select value="" disabled={capturing} onChange={event => {
        if (!event.target.value) return;
        const offer = candidates[Number(event.target.value)];
        if (!offer) return;
        formRef.current?.reset();
        setField('store', offer.marketplaceId);
        setField('title', offer.title);
        setField('url', productLink(offer.directUrl ?? offer.url));
        setField('unitPriceCents', centsToInput(offer.unitPriceCents));
        setField('brand', offer.brand);
        setField('gtin', offer.gtin);
        setField('mpn', offer.mpn);
        setError('');
        setCaptured(t('Abre la ficha y comprueba la referencia, la variante, el pack, el estado, el precio y el envío antes de guardar.'));
      }}>
        <option value="">{t('Rellenar desde un anuncio…')}</option>
        {candidates.map((o, i) => <option key={i} value={i}>{storeName(o.marketplaceId)} · {money(o.unitPriceCents)} · {o.title}</option>)}
      </select>
    </label>}
    {canCapture && <button className="secondary" type="button" disabled={capturing} onClick={() => void captureTabOffer()}>
      {capturing ? t('Leyendo ficha…') : t('Capturar oferta de esta pestaña')}
    </button>}
    {captured && !error && <p role="status">{captured}</p>}
    {error && <p role="alert">{error}</p>}
    <form className="entry" ref={formRef} onSubmit={event => {
      event.preventDefault();
      const f = new FormData(event.currentTarget);
      try {
        const url = new URL(field(f,'url'));
        if (!listingUrl(url.href)) throw new Error(t('Pega el enlace HTTPS de una ficha de producto.'));
        const chosen = field(f, 'store');
        const detected = marketplaceForUrl(url);
        if (chosen && ['aliexpress', 'amazon-es', 'ebay-es', 'pccomponentes'].includes(detected) && chosen !== detected)
          throw new Error(t('La tienda seleccionada no coincide con el enlace. Elige la tienda correcta o detectar por el enlace.'));
        const shipFrom = field(f,'origin');
        const details = identity(f);
        const total = field(f, 'finalOrder');
        if (total && (details.shippingCents !== undefined || details.unitPriceCents === undefined))
          throw new Error(t('Para usar un total final, indica el precio unitario y deja vacío el envío.'));
        change([...offers, { ...details,
          ...(total && quantity ? { finalOrder: { totalCents: parseEuros(total), quantity, observedAt: new Date().toISOString() } } : {}),
          marketplaceId: chosen || detected, title: field(f,'title'),
          url: url.origin + url.pathname, ...(shipFrom ? { shipFrom } : {}), conditions: f.has('prime') ? ['amazon-prime'] : [] }]);
        event.currentTarget.reset(); setError(''); setCaptured('');
      } catch (e) { setError((e as Error).message); }
      event.currentTarget.closest('details')?.scrollIntoView({ block: 'start' });
    }}>
      <label>{t('Tienda')}<select name="store"><option value="">{t('Detectar por el enlace')}</option><option value="amazon-es">Amazon.es</option>
        <option value="pccomponentes">PcComponentes</option><option value="aliexpress">AliExpress</option><option value="ebay-es">eBay.es</option></select></label>
      <label>{t('URL de la oferta')}<input type="url" required name="url" placeholder="https://" /></label>
      <label>{t('Título del anuncio')}<input required name="title" /></label>
      {expected && Object.keys(expected).length > 0 && <small>{t('Variante del original: {0}. Indica los valores que veas en la alternativa con las mismas claves.',
        Object.entries(expected).map(([k,v]) => k + '=' + v).join('; '))}</small>}
      <Fields />
      {quantity && <details>
        <summary>{t('¿Hay cupones o recargos en esta oferta?')}</summary>
        <label>{t('Total final de la oferta para {0} ud. (€)', quantity)}<input name="finalOrder" inputMode="decimal" /></label>
        <small>{t('Copia el total que muestra el checkout para esta cantidad en un pedido independiente, con envío, cargos y descuentos incluidos. Deja vacío el envío anterior. Válido 15 minutos.')}</small>
      </details>}
      <label>{t('Origen')}<select name="origin"><option value="">{t('Desconocido')}</option><option value="EU">{t('UE')}</option><option value="non-EU">{t('Fuera de la UE')}</option></select></label>
      <label className="check"><input type="checkbox" name="prime" /> {t('Requiere Prime')}</label>
      {offers.length >= 30 && <p className="warn">{t('Has llegado al límite de 30 ofertas. Quita una para añadir otra.')}</p>}
      <button className="primary" disabled={capturing || offers.length >= 30}>{t('Guardar y recalcular')}</button>
    </form>
  </details>;
}

type PanelOffer = Offer & { source?: string; finalTotalCents?: number; shippingCents?: number; affiliate?: boolean; directUrl?: string; detail?: 'retrieved'; reportedLotSize?: number; estimatedAvailableQuantity?: number; availabilityEstimate?: string };

function OfferLinks({ offer }: { offer: PanelOffer }) {
  const promo = offer.affiliate && offer.marketplaceId === 'aliexpress' && promotionLink(offer.url, offer.productId);
  const direct = productLink(offer.directUrl ?? offer.url);
  return <>
    {promo && <>
      <small>{tx(affiliateNotice)}</small>
      <a href={promo} target="_blank" rel="noreferrer sponsored">{t('Abrir oferta de afiliado')}<Icon name="external" /></a>
    </>}
    {direct && <a href={direct} target="_blank" rel="noreferrer">{promo ? t('Abrir sin afiliación') : t('Abrir oferta')}<Icon name="external" /></a>}
  </>;
}

export function OfferGroups({ offers }: { offers: PanelOffer[] }) {
  return <>{[false, true].map(ebay => {
    const group = offers.filter(o => (o.marketplaceId === 'ebay-es') === ebay);
    if (!group.length) return null;
    return <section key={String(ebay)} className={ebay ? 'ebay' : 'alternatives'}>
      <h2>{ebay ? 'eBay.es' : t('Ofertas evaluadas')}</h2>
      {group.map((o,i) => <article key={i} className="candidate">
        <small>{[storeName(o.marketplaceId), o.source && tx(o.source)].filter(Boolean).join(' · ')}</small>
        <div className="line-head"><strong>{o.title}</strong><b>{money(o.unitPriceCents)}</b></div>
        <span className={'match ' + o.match}>{MATCH_LABELS[o.match]}</span>
        {o.match !== 'exact' && <span>{o.matchReasons?.map(tx).join(' · ')}</span>}
        {o.conditions?.includes('amazon-prime') && <span>{t('Precio condicionado a Prime')}</span>}
        {o.detail === 'retrieved' && <span>{t('Detalle eBay')} · {[o.brand,o.mpn,o.gtin].filter(Boolean).join(' · ') || t('Referencia pendiente')}{o.reportedLotSize !== undefined ? ' · ' + t('Lote anunciado {0} (pack pendiente)',o.reportedLotSize) : ''}{o.estimatedAvailableQuantity !== undefined ? ' · ' + t('Disponibilidad estimada {0} (confirmar variante)',o.estimatedAvailableQuantity) : ''}{o.availabilityEstimate === 'ENDED' || o.availabilityEstimate === 'OUT_OF_STOCK' ? ' · ' + t('Oferta posiblemente no disponible') : ''}</span>}
        {o.source === 'MANUAL' && <span>{o.finalTotalCents === undefined ? t('Envío {0}', shippingLabel(o.shippingCents)) : t('Total manual del pedido {0}', money(o.finalTotalCents))}</span>}
        {(o.source?.startsWith('eBay API') || o.source?.startsWith('AliExpress API')) && <span>{t('Total pendiente de confirmar')}</span>}
        {o.source !== 'SINTÉTICO' && <OfferLinks offer={o} />}
      </article>)}
    </section>;
  })}</>;
}

export function Product({ settings, connected }: { settings: Settings; connected: (v: boolean) => void }) {
  const [query, setQuery] = useState('');
  const [offers, setOffers] = useState<ManualOffer[]>([]);
  const [data, setData] = useState<CompareProductResponse>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const version = useRef(0);
  function invalidate() { version.current++; setData(undefined); setError(''); setBusy(false); }
  useEffect(() => { invalidate(); }, [settings]);
  async function search(customOffers: ManualOffer[]) {
    const id = ++version.current;
    setBusy(true); setData(undefined); setError('');
    try {
      const f = new FormData(form.current!);
      const value = query.trim();
      const demo = f.has('demo');
      const hasDetails = [...f.entries()].some(([k,v]) => k !== 'demo' && String(v).trim());
      const example = demo && !hasDetails && DEMO_LINES.find(l => [l.title, l.mpn].some(v => v?.toLowerCase() === value.toLowerCase()));
      const url = /^https?:\/\//i.test(value) ? new URL(value) : undefined;
      if (url && (url.protocol !== 'https:' || url.username || url.password)) throw new Error(t('Usa un enlace público HTTPS.'));
      if (url && !field(f, 'reference')) throw new Error(t('Añade el nombre o modelo: pegar una URL no lee la ficha.'));
      const product: CompareProductRequest['product'] = example ? { ...example, quantity: 1 } :
        { title: url ? field(f,'reference') : value,
          ...(url ? { url: url.origin + url.pathname } : {}), ...(/^\d{8,14}$/.test(value) ? { gtin: value } : {}), ...identity(f) };
      const response = await api.compareProduct(activeApi(settings), { product, customOffers, demo, constraints: settings.constraints });
      if (id === version.current) { setData(response); connected(!response.offline); }
    } catch (e) { if (id === version.current) setError((e as Error).message); }
    finally { if (id === version.current) setBusy(false); }
  }
  const win = data?.cheapest;
  const winnerUrl = win && !win.offer.url.startsWith('https://example.invalid/') && listingUrl(win.offer.url);
  return <section className="product">
    <h1>{t('Compara un producto')}</h1>
    <div className="demo-note" role="note">{data && <>{t('Origen de ofertas:')} <b>{tx(data.label)}</b></>}
      <span>{FISCAL_NOTICE}</span>
    </div>
    <form className="entry" ref={form} onChange={invalidate} onSubmit={e => { e.preventDefault(); void search(offers); }}>
      <input aria-label={t('Producto')} required value={query} onChange={e => setQuery(e.target.value)} placeholder={t('Nombre, modelo, GTIN o URL')} />
      {typeof chrome !== 'undefined' && chrome.tabs && <button className="link" type="button" onClick={async () => {
        invalidate();
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.url && /^https:\/\/([\w-]+\.)*aliexpress\.com\/item\//i.test(tab.url)) {
          const u = new URL(tab.url); setQuery(u.origin + u.pathname);
        } else setError(t('Abre una ficha de AliExpress y pulsa el icono de la extensión, o pega la URL.'));
      }}>{t('Usar pestaña actual')}</button>}
      {/^https?:/i.test(query) && <label>{t('Nombre o modelo (no leemos la ficha)')}<input name="reference" required /></label>}
      <details><summary>{t('Identificación, variante y precio de partida')}</summary>
        <small>{t('Indica el GTIN o la marca y el modelo (MPN). Comprueba que coincidan el pack y el estado en ambos anuncios.')}</small>
        <Fields />
      </details>
      <label className="check"><input name="demo" type="checkbox" /><span>{t('Catálogo SINTÉTICO')} <small>{t('Prueba con BME280')}</small></span></label>
      <button className="primary" disabled={busy} aria-busy={busy}><Icon name="search" />{busy ? t('Comparando…') : t('Buscar opción más barata')}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {data && <div className={'winner' + (win?.offer.marketplaceId === 'ebay-es' ? ' ebay' : '')} role="status">
      <h2>{t('Mejor opción evaluada')}</h2>
      {win ? <><div className="line-head"><b>{storeName(win.offer.marketplaceId)}</b><strong>{money(win.totalCents)}</strong></div>
        <span>{win.offer.title} · {t('envío {0}', shippingLabel(data.result.plans[0]?.quotes[0]?.shippingCents))}</span>
        {winnerUrl && <a target="_blank" rel="noreferrer" href={winnerUrl}>{t('Abrir opción')}<Icon name="external" /></a>}</> :
        <b>{t('Sin opción confirmada. Revisa la referencia, el pack y los costes.')}</b>}
      <small>{tx(data.label)} · {win?.status === 'estimated' ? t('Total estimado') : win ? t('Visto en checkout') : t('Costes o equivalencia pendientes')}</small>
    </div>}
    <Manual enabledMarketplaces={settings.constraints.enabledMarketplaces} catalog={data?.offers ?? []} offers={offers} change={next => { setOffers(next); if (query.trim()) void search(next); }} />
    {data && <OfferGroups offers={data.offers} />}
    {data && <div className="coverage"><h2>{t('Cobertura')}</h2>
      <dl>{Object.entries(data.result.original.coverage).map(([k,v]) =>
        <div key={k}><dt>{storeName(k)}</dt><dd>{COVERAGE_LABELS[v]}</dd></div>)}</dl>
      <small>{t('Amazon.es y PcComponentes requieren ofertas manuales. Una URL sola no confirma la equivalencia.')}</small>
    </div>}
  </section>;
}
