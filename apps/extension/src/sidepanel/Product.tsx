import { useEffect, useRef, useState } from 'react';
import type { Offer } from '@cp/core';
import { Icon } from './Icon';
import { DEMO_LINES } from '../../../api/src/catalog';
import { api, type CompareProductRequest, type CompareProductResponse, type ManualOffer } from './api';
import { COVERAGE_LABELS, MATCH_LABELS, money, shippingLabel, storeName } from './format';
import type { OfferCaptureResponse } from '../shared/messages';
import type { Settings } from './storage';

const field = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
function amount(form: FormData, key: string) {
  const value = field(form, key);
  if (!value) return {};
  const [whole, fraction = ''] = value.split(/[.,]/);
  if (!/^\d+([.,]\d{1,2})?$/.test(value)) throw new Error('Introduce euros con dos decimales como máximo.');
  return { [key]: Number(whole) * 100 + Number(fraction.padEnd(2, '0')) };
}
function identity(form: FormData) {
  const pack = field(form, 'pack');
  const condition = field(form, 'condition') as ManualOffer['condition'];
  const variant = Object.fromEntries(field(form, 'variant').split(';').filter(Boolean).map(pair => {
    const [key, value] = pair.split('=');
    if (!key?.trim() || !value?.trim()) throw new Error('Usa el formato color=rojo; talla=M');
    return [key.trim(), value.trim()];
  }));
  return {
    ...Object.fromEntries(['gtin','brand','mpn'].map(k => [k, field(form,k)]).filter(([,v]) => v)),
    ...amount(form, 'unitPriceCents'), ...amount(form, 'shippingCents'),
    ...(pack ? { packSize: Number(pack) } : {}), ...(condition ? { condition } : {}), variant,
  };
}
function Fields() {
  return <div className="inputs">
    <label>Marca<input name="brand" /></label><label>Modelo / MPN<input name="mpn" /></label>
    <label>GTIN<input name="gtin" inputMode="numeric" /></label>
    <label>Unidades por pack<input name="pack" type="number" min="1" /></label>
    <label>Estado<select name="condition"><option value="">Sin confirmar</option><option value="new">Nuevo</option>
      <option value="used">Usado</option><option value="refurbished">Reacondicionado</option></select></label>
    <label>Variante<input name="variant" placeholder="color=rojo" /></label>
    <label>Precio unitario (€)<input name="unitPriceCents" inputMode="decimal" /></label>
    <label>Envío total (€)<input name="shippingCents" inputMode="decimal" placeholder="Sin confirmar" /></label>
    <small>Solo indica envío si precio y portes cubren el total final. Escribe 0 si es gratis.</small>
  </div>;
}

export function Manual({ offers, change }: { offers: ManualOffer[]; change: (next: ManualOffer[]) => void }) {
  const [error, setError] = useState('');
  const [captured, setCaptured] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const canCapture = typeof chrome !== 'undefined' && !!chrome.runtime?.id;

  const setField = (name: string, value: string | undefined) => {
    const el = formRef.current?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
    if (el && value !== undefined) el.value = value;
  };
  const centsToInput = (cents: number | undefined) => cents === undefined ? undefined : (cents / 100).toFixed(2).replace('.', ',');

  const captureTabOffer = async () => {
    setCapturing(true); setError(''); setCaptured(false);
    try {
      const res = await chrome.runtime.sendMessage<{ type: 'capture-offer' }, OfferCaptureResponse>({ type: 'capture-offer' });
      if (!res?.ok) {
        setError(res?.reason === 'no-permission'
          ? 'Pulsa el icono de TrimCart estando en la ficha del producto para dar permiso puntual.'
          : 'Abre una ficha HTTPS de producto (AliExpress, Amazon.es, eBay.es, PcComponentes) e inténtalo de nuevo.');
        return;
      }
      const o = res.offer;
      // Una segunda captura puede omitir precios o atributos de la primera.
      formRef.current?.reset();
      setCaptured(true);
      const known = ['amazon-es', 'pccomponentes', 'aliexpress', 'ebay-es'];
      setField('store', known.includes(o.marketplaceId) ? o.marketplaceId : '');
      setField('url', o.url);
      setField('title', o.title);
      setField('brand', o.brand);
      setField('mpn', o.mpn);
      setField('gtin', o.gtin);
      setField('condition', o.condition);
      setField('unitPriceCents', centsToInput(o.unitPriceCents));
      setField('shippingCents', centsToInput(o.shippingCents));
    } catch {
      setError('No se pudo leer la pestaña actual.');
    } finally {
      setCapturing(false);
    }
  };

  return <details className="manual">
    <summary>Añadir oferta manual ({offers.length})</summary>
    {offers.map((o,i) => <p className={o.marketplaceId === 'ebay-es' ? 'saved ebay' : 'saved'} key={i}><span>{storeName(o.marketplaceId)} · {money(o.unitPriceCents)}</span> <button className="link"
      onClick={() => change(offers.filter(x => x !== o))}>Quitar</button></p>)}
    {canCapture && <button className="secondary" type="button" disabled={capturing} onClick={() => void captureTabOffer()}>
      {capturing ? 'Leyendo ficha…' : 'Capturar oferta de esta pestaña'}
    </button>}
    {captured && !error && <p role="status">Ficha leída. Revisa los datos antes de guardar.</p>}
    {error && <p role="alert">{error}</p>}
    <form className="entry" ref={formRef} onSubmit={event => {
      event.preventDefault();
      const f = new FormData(event.currentTarget);
      try {
        const url = new URL(field(f,'url'));
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Usa una URL pública HTTPS.');
        const shipFrom = field(f,'origin');
        change([...offers, { ...identity(f), marketplaceId: field(f,'store') || url.hostname, title: field(f,'title'),
          url: url.origin + url.pathname, ...(shipFrom ? { shipFrom } : {}), conditions: f.has('prime') ? ['amazon-prime'] : [] }]);
        event.currentTarget.reset(); setError(''); setCaptured(false);
      } catch (e) { setError((e as Error).message); }
      event.currentTarget.closest('details')?.scrollIntoView({ block: 'start' });
    }}>
      <label>Tienda<select name="store"><option value="amazon-es">Amazon.es</option><option value="pccomponentes">PcComponentes</option>
        <option value="aliexpress">AliExpress</option><option value="ebay-es">eBay.es</option><option value="">Otra (dominio del enlace)</option></select></label>
      <label>URL de la oferta<input type="url" required name="url" placeholder="https://" /></label>
      <label>Título del anuncio<input required name="title" /></label>
      <Fields />
      <label>Origen<select name="origin"><option value="">Desconocido</option><option value="EU">UE</option><option value="non-EU">Fuera de la UE</option></select></label>
      <label className="check"><input type="checkbox" name="prime" /> Requiere Prime</label>
      {offers.length >= 30 && <p className="warn">Has llegado al límite de 30 ofertas. Quita una para añadir otra.</p>}
      <button className="primary" disabled={capturing || offers.length >= 30}>Guardar y recalcular</button>
    </form>
  </details>;
}

export function OfferGroups({ offers }: { offers: Offer[] }) {
  return <>{[false, true].map(ebay => {
    const group = offers.filter(o => (o.marketplaceId === 'ebay-es') === ebay);
    if (!group.length) return null;
    return <section key={String(ebay)} className={ebay ? 'ebay' : 'alternatives'}>
      <h2>{ebay ? 'eBay.es' : 'Ofertas evaluadas'}</h2>
      {group.map((o: Offer & { source?: string; shippingCents?: number },i) => <article key={i} className="candidate">
        <small>{[storeName(o.marketplaceId), o.source].filter(Boolean).join(' · ')}</small>
        <div className="line-head"><strong>{o.title}</strong><b>{money(o.unitPriceCents)}</b></div>
        <span className={'match ' + o.match}>{MATCH_LABELS[o.match]}</span>
        {o.match !== 'exact' && <span>{o.matchReasons?.join(' · ')}</span>}
        {o.conditions?.includes('amazon-prime') && <span>Precio condicionado a Prime</span>}
        {o.source === 'MANUAL' && <span>Envío {shippingLabel(o.shippingCents)}</span>}
        {(o.source?.startsWith('eBay API') || o.source?.startsWith('AliExpress API')) && <span>Total pendiente de confirmar</span>}
        {o.source !== 'SINTÉTICO' && <a href={o.url} target="_blank" rel="noreferrer">Abrir oferta<Icon name="external" /></a>}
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
      if (url && (url.protocol !== 'https:' || url.username || url.password)) throw new Error('Usa un enlace público HTTPS.');
      const product: CompareProductRequest['product'] = example ? { ...example, quantity: 1 } :
        { title: url ? field(f,'reference') || 'Producto por URL' : value,
          ...(url ? { url: url.origin + url.pathname } : {}), ...(/^\d{8,14}$/.test(value) ? { gtin: value } : {}), ...identity(f) };
      const response = await api.compareProduct(settings.apiBase, { product, customOffers, demo, constraints: settings.constraints });
      if (id === version.current) { setData(response); connected(!response.offline); }
    } catch (e) { if (id === version.current) setError((e as Error).message); }
    finally { if (id === version.current) setBusy(false); }
  }
  const win = data?.cheapest;
  return <section className="product">
    <h1>Compara un producto</h1>
    <div className="demo-note" role="note">{data && <>Origen de ofertas: <b>{data.label}</b></>}
      <span>Nivel fiscal C · Sin estimación aduanera</span>
    </div>
    <form className="entry" ref={form} onChange={invalidate} onSubmit={e => { e.preventDefault(); void search(offers); }}>
      <input aria-label="Producto" required value={query} onChange={e => setQuery(e.target.value)} placeholder="Nombre, modelo, GTIN o URL" />
      {typeof chrome !== 'undefined' && chrome.tabs && <button className="link" type="button" onClick={async () => {
        invalidate();
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.url && /^https:\/\/([\w-]+\.)*aliexpress\.com\/item\//i.test(tab.url)) {
          const u = new URL(tab.url); setQuery(u.origin + u.pathname);
        } else setError('Abre una ficha de AliExpress y pulsa el icono de la extensión, o pega la URL.');
      }}>Usar pestaña actual</button>}
      {/^https?:/i.test(query) && <label>Nombre o modelo (no leemos la ficha)<input name="reference" /></label>}
      <details><summary>Identificación, variante y precio de partida</summary>
        <small>Indica el GTIN o la marca y el modelo (MPN). Comprueba que coincidan el pack y el estado en ambos anuncios.</small>
        <Fields />
      </details>
      <label className="check"><input name="demo" type="checkbox" /><span>Catálogo SINTÉTICO <small>Prueba con BME280</small></span></label>
      <button className="primary" disabled={busy} aria-busy={busy}><Icon name="search" />{busy ? 'Comparando…' : 'Buscar opción más barata'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {data && <div className={'winner' + (win?.offer.marketplaceId === 'ebay-es' ? ' ebay' : '')} role="status">
      <h2>Mejor opción evaluada</h2>
      {win ? <><div className="line-head"><b>{storeName(win.offer.marketplaceId)}</b><strong>{money(win.totalCents)}</strong></div>
        <span>{win.offer.title} · envío {shippingLabel(data.result.plans[0]?.quotes[0]?.shippingCents)}</span>
        {!win.offer.url.startsWith('https://example.invalid/') && win.offer.url !== 'https://www.aliexpress.com/' &&
          <a target="_blank" rel="noreferrer" href={win.offer.url}>Abrir opción<Icon name="external" /></a>}</> :
        <b>Sin opción confirmada. Revisa la referencia, el pack y los costes.</b>}
      <small>{data.label} · {win?.status === 'estimated' ? 'Total estimado' : win ? 'Visto en checkout' : 'Costes o equivalencia pendientes'}</small>
    </div>}
    <Manual offers={offers} change={next => { setOffers(next); if (query.trim()) void search(next); }} />
    {data && <OfferGroups offers={data.offers} />}
    {data && <div className="coverage"><h2>Cobertura</h2>
      <dl>{Object.entries(data.result.original.coverage).map(([k,v]) =>
        <div key={k}><dt>{storeName(k)}</dt><dd>{COVERAGE_LABELS[v]}</dd></div>)}</dl>
      <small>Amazon.es y PcComponentes requieren ofertas manuales. Una URL sola no confirma la equivalencia.</small>
    </div>}
  </section>;
}
