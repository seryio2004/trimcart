import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CartLine, CartSnapshot, MarketplaceId, Offer, PlanSelection, PurchasePlan } from '@cp/core';
import { api, ApiError, type AnalyzeResponse } from './api';
import { COVERAGE_LABELS, KIND_LABELS, MATCH_LABELS, STATUS_LABELS, money, shortDate, signedMoney, storeName, time } from './format';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from './storage';
import type { CaptureResponse } from '../shared/messages';

type Phase =
  | { kind: 'idle' }
  | { kind: 'capturing' }
  | { kind: 'analyzing' }
  | { kind: 'ready' }
  | { kind: 'problem'; title: string; body: string; action?: 'demo' | 'retry' };

type View = 'plans' | 'products' | 'settings';

const inExtension = typeof chrome !== 'undefined' && !!chrome.runtime?.id;

const CAPTURE_PROBLEMS: Record<Exclude<CaptureResponse, { ok: true }>['reason'], { title: string; body: string }> = {
  'no-tab': { title: 'No hay ninguna pestaña activa', body: 'Abre el carrito en una pestaña y vuelve a intentarlo.' },
  'no-permission': { title: 'Falta permiso para leer esta pestaña', body: 'Pulsa el icono de la extensión estando en la página del carrito: así das permiso solo para esa pestaña.' },
  'not-a-cart': { title: 'Esta página no es un carrito compatible', body: 'En esta demo, abre el carrito de prueba del servidor local o usa el carrito de ejemplo.' },
  empty: { title: 'El carrito está vacío', body: 'Añade productos al carrito y vuelve a analizarlo.' },
  assisted: { title: 'Modo asistido en AliExpress', body: 'La lectura automática del carrito real aún no está validada. Mientras tanto, prueba con el carrito de ejemplo.' },
  error: { title: 'No se ha podido leer la página', body: 'Recarga la pestaña del carrito y vuelve a intentarlo.' },
};

const isOriginal = (s: PlanSelection, line: CartLine | undefined) =>
  !!line && s.offer.marketplaceId === line.marketplaceId && s.offer.productId === line.productId && (s.offer.sellerId ?? '') === (line.sellerId ?? '');

function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { void loadSettings().then(s => { setSettings(s); setLoaded(true); }); }, []);
  const update = useCallback((patch: (s: Settings) => Settings) => {
    setSettings(prev => { const next = patch(prev); void saveSettings(next); return next; });
  }, []);
  return { settings, loaded, update };
}

export function App() {
  const { settings, loaded, update } = useSettings();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [snapshot, setSnapshot] = useState<CartSnapshot>();
  const [source, setSource] = useState<'fixture' | 'aliexpress' | 'demo'>();
  const [locked, setLocked] = useState<string[]>([]);
  const [data, setData] = useState<AnalyzeResponse>();
  const [view, setView] = useState<View>('plans');
  const [selectedPlanId, setSelectedPlanId] = useState<string>();
  const [online, setOnline] = useState<boolean>();
  const request = useRef(0);

  useEffect(() => {
    if (!loaded) return;
    setOnline(undefined);
    api.health(settings.apiBase).then(() => setOnline(true), () => setOnline(false));
  }, [loaded, settings.apiBase]);

  const analyze = useCallback(async (snap: CartSnapshot, lockedIds: string[], s: Settings) => {
    const id = ++request.current;
    setPhase({ kind: 'analyzing' });
    try {
      const response = await api.analyze(s.apiBase, snap, { ...s.constraints, lockedLineIds: lockedIds });
      if (id !== request.current) return;
      setData(response);
      setSelectedPlanId(response.result.plans[0]?.id);
      setPhase({ kind: 'ready' });
      setOnline(true);
    } catch (error) {
      if (id !== request.current) return;
      const offline = error instanceof ApiError && error.offline;
      if (offline) setOnline(false);
      setPhase({ kind: 'problem', action: 'retry',
        title: offline ? 'El servidor local no responde' : 'No se ha podido analizar el carrito',
        body: offline ? 'Arráncalo con «npm run dev -w apps/api» y vuelve a intentarlo.' : (error as Error).message });
    }
  }, []);

  // Al cambiar restricciones o bloqueos, se vuelve a analizar el mismo carrito (sin releer la página).
  useEffect(() => {
    if (!snapshot || !loaded) return;
    const t = setTimeout(() => void analyze(snapshot, locked, settings), 250);
    return () => clearTimeout(t);
  }, [snapshot, locked, settings, loaded, analyze]);

  const start = (snap: CartSnapshot, from: typeof source) => {
    setLocked([]); setData(undefined); setView('plans'); setSource(from); setSnapshot(snap);
  };

  const captureFromTab = async () => {
    setPhase({ kind: 'capturing' });
    try {
      const response = await chrome.runtime.sendMessage<{ type: 'capture-cart' }, CaptureResponse>({ type: 'capture-cart' });
      if (!response.ok) {
        const p = CAPTURE_PROBLEMS[response.reason];
        setPhase({ kind: 'problem', ...p, action: 'demo' });
        return;
      }
      start(response.snapshot, response.source);
    } catch {
      setPhase({ kind: 'problem', ...CAPTURE_PROBLEMS.error, action: 'demo' });
    }
  };

  const useDemoCart = async () => {
    setPhase({ kind: 'capturing' });
    try { start(await api.demoCart(settings.apiBase), 'demo'); }
    catch { setOnline(false); setPhase({ kind: 'problem', action: 'retry', title: 'El servidor local no responde', body: 'Arráncalo con «npm run dev -w apps/api» y vuelve a intentarlo.' }); }
  };

  // Vista previa fuera de la extensión (sidepanel.html?demo): carga el carrito de ejemplo automáticamente.
  useEffect(() => {
    if (loaded && !inExtension && new URLSearchParams(location.search).has('demo')) void useDemoCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const busy = phase.kind === 'capturing' || phase.kind === 'analyzing';

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><span className="logo" aria-hidden>◆</span> AliCart</div>
        <ServerPill online={online} />
      </header>

      <div className="demo-note" role="note">Demo: las ofertas de otras tiendas son <b>datos sintéticos</b>, no precios reales.</div>

      <div className="actions">
        {inExtension && <button className="primary" disabled={busy} onClick={() => void captureFromTab()}>
          {phase.kind === 'capturing' ? 'Leyendo carrito…' : snapshot ? 'Volver a leer el carrito' : 'Analizar carrito'}</button>}
        <button className={inExtension ? 'secondary' : 'primary'} disabled={busy} onClick={() => void useDemoCart()}>Usar carrito de ejemplo</button>
      </div>

      {phase.kind === 'idle' && !snapshot && <Intro apiBase={settings.apiBase} />}
      {phase.kind === 'problem' && (
        <div className="problem" role="alert">
          <strong>{phase.title}</strong>
          <p>{phase.body}</p>
          {phase.action === 'retry' && snapshot && <button className="link" onClick={() => void analyze(snapshot, locked, settings)}>Reintentar</button>}
        </div>
      )}

      {snapshot && (
        <>
          <Summary data={data} analyzing={phase.kind === 'analyzing'} snapshot={snapshot} source={source} />
          <nav className="tabs" role="tablist">
            {(['plans', 'products', 'settings'] as const).map(v => (
              <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'tab on' : 'tab'} onClick={() => setView(v)}>
                {v === 'plans' ? 'Propuestas' : v === 'products' ? `Productos (${snapshot.lines.length})` : 'Preferencias'}
              </button>
            ))}
          </nav>
          {view === 'plans' && data && <Plans data={data} selectedId={selectedPlanId} onSelect={setSelectedPlanId} />}
          {view === 'products' && <Products snapshot={snapshot} data={data} planId={selectedPlanId} locked={locked}
            onToggleLock={id => setLocked(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id]))} />}
          {view === 'settings' && <Preferences settings={settings} update={update} />}
        </>
      )}
      {!snapshot && <details className="server-settings"><summary>Servidor local</summary>
        <ApiBaseField settings={settings} update={update} /></details>}
    </div>
  );
}

function ServerPill({ online }: { online: boolean | undefined }) {
  const label = online === undefined ? 'Comprobando…' : online ? 'Servidor local conectado' : 'Servidor local apagado';
  return <span className={`pill ${online ? 'ok' : online === false ? 'off' : ''}`} title={label}><span className="dot" />{online ? 'Conectado' : online === false ? 'Sin servidor' : '…'}</span>;
}

function Intro({ apiBase }: { apiBase: string }) {
  return (
    <section className="intro">
      <h1>¿Te sale más barato en otra tienda?</h1>
      <ol>
        <li>Abre tu carrito. Para la demo: <a href={`${apiBase}/demo/carrito-aliexpress`} target="_blank" rel="noreferrer">carrito de prueba</a>.</li>
        <li>Pulsa <b>Analizar carrito</b>. Solo se leen los productos, nunca tus datos de pago ni tu dirección.</li>
        <li>Compara el total con envío por tienda y elige. La extensión no compra ni paga nada por ti.</li>
      </ol>
    </section>
  );
}

function Summary({ data, analyzing, snapshot, source }: { data: AnalyzeResponse | undefined; analyzing: boolean; snapshot: CartSnapshot; source: string | undefined }) {
  const original = data?.result.original;
  const best = data?.result.plans[0];
  const diff = original?.totalCents !== undefined && best?.totalCents !== undefined ? original.totalCents - best.totalCents : undefined;
  return (
    <section className={`summary ${analyzing ? 'busy' : ''}`} aria-busy={analyzing}>
      <div className="row">
        <div><span className="label">Carrito actual</span><span className="value">{money(original?.totalCents)}</span></div>
        <div className="arrow" aria-hidden>→</div>
        <div><span className="label">Mejor combinación</span><span className="value strong">{money(best?.totalCents)}</span></div>
      </div>
      {diff !== undefined && (diff > 0
        ? <p className="savings">Ahorras <b>{money(diff)}</b> con envío incluido</p>
        : <p className="savings neutral">Tu carrito actual ya es la mejor opción evaluada</p>)}
      <p className="fine">
        {analyzing ? 'Buscando alternativas…' : data ? <>
          {STATUS_LABELS[best?.status ?? 'incomplete']} · {data.result.evaluated} combinaciones evaluadas · {time(snapshot.capturedAt)}
          {source === 'demo' ? ' · carrito de ejemplo' : source === 'fixture' ? ' · página de prueba' : ''}
        </> : '—'}
      </p>
    </section>
  );
}

function storesOf(plan: PurchasePlan) { return [...new Set(plan.selections.map(s => s.offer.marketplaceId))]; }

function Plans({ data, selectedId, onSelect }: { data: AnalyzeResponse; selectedId: string | undefined; onSelect: (id: string) => void }) {
  const { result, snapshot } = data;
  const original = result.original;
  const cards = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ plan: PurchasePlan; title: string }> = [];
    for (const [i, plan] of result.plans.entries()) {
      // El carrito actual ya aparece en el resumen y en «Por tienda»: no repetirlo como propuesta.
      if (seen.has(plan.id) || (i > 0 && plan.id === original.id)) continue;
      seen.add(plan.id);
      list.push({ plan, title: i === 0 ? 'Más barato' : KIND_LABELS[plan.kind] });
    }
    return list;
  }, [result.plans, original.id]);
  const selected = result.evaluatedPlans.find(p => p.id === selectedId) ?? result.plans[0];

  return (
    <div className="stack">
      <section>
        <div className="cards">
          {cards.map(({ plan, title }) => {
            const changes = plan.selections.filter(s => !isOriginal(s, snapshot.lines.find(l => l.lineId === s.lineId))).length;
            const diff = original.totalCents !== undefined && plan.totalCents !== undefined ? original.totalCents - plan.totalCents : undefined;
            return (
              <button key={plan.id + title} className={`card ${plan.id === selected?.id ? 'on' : ''}`} onClick={() => onSelect(plan.id)} aria-pressed={plan.id === selected?.id}>
                <span className="card-title">{title}</span>
                <span className="card-total">{money(plan.totalCents)}</span>
                <span className="card-meta">{diff !== undefined && diff !== 0 ? <b className={diff > 0 ? 'good' : 'bad'}>{signedMoney(diff)}</b> : 'Sin diferencia'}
                  {' · '}{changes === 0 ? 'sin cambios' : `${changes} ${changes === 1 ? 'cambio' : 'cambios'}`}{' · '}{storesOf(plan).map(storeName).join(' + ')}</span>
              </button>
            );
          })}
        </div>
      </section>

      {selected && <ShoppingList plan={selected} snapshot={snapshot} />}
      <Comparison data={data} />
    </div>
  );
}

function ShoppingList({ plan, snapshot }: { plan: PurchasePlan; snapshot: CartSnapshot }) {
  const byStore = new Map<MarketplaceId, PlanSelection[]>();
  for (const s of plan.selections) byStore.set(s.offer.marketplaceId, [...(byStore.get(s.offer.marketplaceId) ?? []), s]);
  return (
    <section>
      <h2>Cómo comprarlo</h2>
      {plan.status === 'incomplete' && <p className="warn">Faltan costes por confirmar: este plan no se puede comparar todavía.</p>}
      {[...byStore].map(([store, selections]) => {
        const quotes = plan.quotes.filter(q => q.marketplaceId === store);
        const shipping = quotes.reduce<number | undefined>((sum, q) => (sum === undefined || q.shippingCents === undefined ? undefined : sum + q.shippingCents), 0);
        const total = quotes.length ? quotes.reduce((sum, q) => sum + q.totalCents, 0) : undefined;
        return (
          <div className="store" key={store}>
            <div className="store-head">
              <strong>{storeName(store)}</strong>
              <span>{money(total)}<small> · envío {shipping === 0 ? 'gratis' : money(shipping)} · {quotes.length} {quotes.length === 1 ? 'pedido' : 'pedidos'}</small></span>
            </div>
            <ul>
              {selections.map(s => {
                const line = snapshot.lines.find(l => l.lineId === s.lineId);
                const keep = isOriginal(s, line);
                return (
                  <li key={s.lineId}>
                    <span className={`tag ${keep ? 'keep' : 'swap'}`}>{keep ? 'Mantener' : store === 'aliexpress' ? 'Cambiar vendedor' : 'Comprar aquí'}</span>
                    <span className="item">{s.quantity} × {s.offer.title}</span>
                    <span className="price">{money(s.offer.unitPriceCents === undefined ? undefined : s.offer.unitPriceCents * s.quantity)}</span>
                    {!keep && <a className="open" href={s.offer.url} target="_blank" rel="noreferrer">Abrir oferta</a>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <p className="fine">Precios {plan.status === 'checkout-observed' ? 'vistos en el checkout' : 'estimados'}: confírmalos en cada tienda antes de pagar. Los productos que sustituyes los retiras tú del carrito.</p>
    </section>
  );
}

function Comparison({ data }: { data: AnalyzeResponse }) {
  const { result, marketplaces, snapshot } = data;
  const complete = result.evaluatedPlans.filter(p => p.status !== 'incomplete');
  const rows: Array<{ label: string; plan?: PurchasePlan | undefined; note?: string }> = [
    { label: 'AliExpress, carrito actual', plan: result.original },
    { label: 'AliExpress, optimizado', plan: complete.find(p => storesOf(p).every(s => s === 'aliexpress')) },
  ];
  for (const m of marketplaces.filter(m => m.id !== 'aliexpress')) {
    const missing = snapshot.lines.filter(l => !(data.offersByLine[l.lineId] ?? []).some(o => o.marketplaceId === m.id && o.match === 'exact')).length;
    const plan = complete.find(p => storesOf(p).length === 1 && storesOf(p)[0] === m.id);
    rows.push({ label: `Todo en ${m.name}`, ...(plan ? { plan } : {}), ...(!plan ? { note: missing ? `sin oferta para ${missing} de ${snapshot.lines.length}` : 'no comparable' } : {}) });
  }
  rows.push({ label: 'Multitienda', plan: complete.find(p => storesOf(p).length > 1) });
  const coverage = result.original.coverage;
  return (
    <section>
      <h2>Por tienda</h2>
      <table className="compare">
        <tbody>
          {rows.map(r => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.plan ? money(r.plan.totalCents) : <span className="muted">{r.note ?? 'no comparable'}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fine">Tiendas: {Object.entries(coverage).map(([id, st]) => `${storeName(id)} (${COVERAGE_LABELS[st]})`).join(', ')}.
        Es la mejor combinación evaluada, no una garantía de que no exista algo más barato.</p>
    </section>
  );
}

function Products({ snapshot, data, planId, locked, onToggleLock }: { snapshot: CartSnapshot; data: AnalyzeResponse | undefined; planId: string | undefined; locked: string[]; onToggleLock: (id: string) => void }) {
  const plan = data?.result.evaluatedPlans.find(p => p.id === planId) ?? data?.result.plans[0];
  return (
    <section className="stack">
      {snapshot.lines.map(line => {
        const chosen = plan?.selections.find(s => s.lineId === line.lineId);
        const swap = chosen && !isOriginal(chosen, line) ? chosen.offer : undefined;
        const offers = data?.offersByLine[line.lineId] ?? [];
        const isLocked = locked.includes(line.lineId);
        return (
          <article className="line" key={line.lineId}>
            <div className="line-head">
              <div>
                <strong>{line.title}</strong>
                <span className="muted">{[...Object.entries(line.variant).map(([k, v]) => `${k}: ${v}`), `${line.quantity} ud.`].join(' · ')}</span>
              </div>
              <span className="price">{money(line.unitPriceCents)}</span>
            </div>
            {swap ? <p className="reco">→ {storeName(swap.marketplaceId)} a {money(swap.unitPriceCents)} {shortDate(swap.deliveryEstimate) ? `· llega ~${shortDate(swap.deliveryEstimate)}` : ''}</p>
              : <p className="reco keep">Se mantiene en el carrito</p>}
            <label className="check"><input type="checkbox" checked={isLocked} onChange={() => onToggleLock(line.lineId)} /> No cambiar este producto</label>
            {offers.length > 0 && <details>
              <summary>{offers.length} {offers.length === 1 ? 'oferta encontrada' : 'ofertas encontradas'}</summary>
              <ul className="offers">{offers.map(o => <OfferRow key={o.marketplaceId + o.productId} offer={o} />)}</ul>
            </details>}
          </article>
        );
      })}
    </section>
  );
}

function OfferRow({ offer }: { offer: Offer }) {
  const extra = [offer.conditions?.includes('amazon-prime') ? 'requiere Prime' : undefined, offer.shipFrom ? `desde ${offer.shipFrom}` : undefined].filter(Boolean);
  return (
    <li className={offer.match === 'rejected' ? 'rejected' : ''}>
      <span>{storeName(offer.marketplaceId)} · {money(offer.unitPriceCents)}{offer.unitPriceCents === undefined ? ' (precio no visible)' : ''}{extra.length ? ` · ${extra.join(' · ')}` : ''}</span>
      <span className={`match ${offer.match}`}>{MATCH_LABELS[offer.match]}</span>
      {offer.match !== 'exact' && offer.matchReasons?.length ? <small>{offer.matchReasons.join('; ')}</small> : null}
    </li>
  );
}

function ApiBaseField({ settings, update }: { settings: Settings; update: (p: (s: Settings) => Settings) => void }) {
  return (
    <label className="field">Dirección del servidor local
      <input type="url" defaultValue={settings.apiBase} key={settings.apiBase}
        onBlur={e => { const v = e.target.value.trim(); if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(v)) update(s => ({ ...s, apiBase: v })); else e.target.value = settings.apiBase; }} />
    </label>
  );
}

function Preferences({ settings, update }: { settings: Settings; update: (p: (s: Settings) => Settings) => void }) {
  const c = settings.constraints;
  const set = (patch: Partial<Settings['constraints']>) => update(s => ({ ...s, constraints: { ...s.constraints, ...patch } }));
  const toggleStore = (id: string) => set({ enabledMarketplaces: c.enabledMarketplaces.includes(id) ? c.enabledMarketplaces.filter(x => x !== id) : [...c.enabledMarketplaces, id] });
  return (
    <section className="stack prefs">
      <fieldset>
        <legend>Tiendas</legend>
        {['amazon-es', 'ebay-es'].map(id => (
          <label className="check" key={id}><input type="checkbox" checked={c.enabledMarketplaces.includes(id)} onChange={() => toggleStore(id)} /> {storeName(id)}</label>
        ))}
        <label className="check"><input type="checkbox" checked={c.includeEuWarehouses} onChange={e => set({ includeEuWarehouses: e.target.checked })} /> Incluir envíos desde almacenes de la UE</label>
      </fieldset>
      <fieldset>
        <legend>Condiciones</legend>
        <label className="check"><input type="checkbox" checked disabled /> Solo el mismo producto exacto</label>
        <label className="check"><input type="checkbox" checked={c.ownedMemberships.includes('amazon-prime')}
          onChange={e => set({ ownedMemberships: e.target.checked ? [...c.ownedMemberships, 'amazon-prime'] : c.ownedMemberships.filter(m => m !== 'amazon-prime') })} /> Tengo Amazon Prime</label>
        <label className="field">Ahorro mínimo para proponer un cambio (€)
          <input type="number" min={0} step={0.5} value={c.minSavingsCents / 100}
            onChange={e => { const v = Math.round(Number(e.target.value) * 100); if (Number.isSafeInteger(v) && v >= 0) set({ minSavingsCents: v }); }} /></label>
        <label className="field">Valoración mínima del vendedor
          <select value={c.minSellerRating ?? ''} onChange={e => { const { minSellerRating: _drop, ...rest } = c; update(s => ({ ...s, constraints: e.target.value ? { ...rest, minSellerRating: Number(e.target.value) } : rest })); }}>
            <option value="">Cualquiera</option><option value="4">4 o más</option><option value="4.5">4,5 o más</option>
          </select></label>
        <label className="field">Recibirlo antes de
          <input type="date" value={c.maxDeliveryDate?.slice(0, 10) ?? ''}
            onChange={e => { const { maxDeliveryDate: _drop, ...rest } = c; update(s => ({ ...s, constraints: e.target.value ? { ...rest, maxDeliveryDate: `${e.target.value}T23:59:59Z` } : rest })); }} /></label>
      </fieldset>
      <fieldset><legend>Avanzado</legend><ApiBaseField settings={settings} update={update} /></fieldset>
    </section>
  );
}
