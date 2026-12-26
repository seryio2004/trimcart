import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sumOrderTotals, type CartLine, type CartSnapshot, type MarketplaceId, type PlanSelection, type PurchasePlan } from '@cp/core';
import { api, ApiError, type ManualOffer, type AnalyzeResponse } from './api';
import { COVERAGE_LABELS, FISCAL_NOTICE, KIND_LABELS, STATUS_LABELS, money, shippingLabel, shortDate, signedMoney, storeName, time } from './format';
import { activeApi, clearSettings, DEFAULT_SETTINGS, isLocalApi, loadSettings, saveSettings, type Settings } from './storage';
import { winningCart, productLink } from '../../../api/src/winners';
import { commercialSearchTerm, externalSearchTargets } from '../../../api/src/search-terms';
import { Product, Manual, OfferGroups } from './Product';
import { OriginalReview, CartTotal, reviewedCart, type Reviews } from './CartReview';
import { TOTAL_TTL_MS, type ManualTotal } from '../../../api/src/manual-total';
import type { ProductDetails } from './Fields';
import { Icon } from './Icon';
import type { CapturedCartLine, CaptureResponse } from '../shared/messages';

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
  'not-a-cart': { title: 'Esta página no es un carrito compatible', body: 'Abre tu cesta en AliExpress España (es.aliexpress.com/p/shoppingcart/index.html) o usa el carrito de ejemplo.' },
  empty: { title: 'El carrito está vacío', body: 'Añade productos al carrito y vuelve a analizarlo.' },
  incomplete: { title: 'La cesta aún no se puede leer completa', body: 'Espera a que se carguen los productos y comprueba las cantidades antes de volver a optimizar.' },
  'too-large': { title: 'La cesta supera las 50 líneas', body: 'Para evitar totales parciales, compara los productos de uno en uno en «Producto individual».' },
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
  const [capture, setCapture] = useState<CartSnapshot>();
  const [reviews, setReviews] = useState<Reviews>(new Map());
  const [manualTotal, setManualTotal] = useState<ManualTotal>();
  const [priority, setPriority] = useState<string>();
  const [priorityAttempt, retryPriority] = useState(0);
  const [expiryNote, setExpiryNote] = useState(false);
  const snapshot = useMemo(() => capture && reviewedCart(capture, reviews), [capture, reviews]);
  const [source, setSource] = useState<'fixture' | 'aliexpress' | 'demo'>();
  const [manual, setManual] = useState<ManualOffer[]>([]);
  const [locked, setLocked] = useState<string[]>([]);
  const [data, setData] = useState<AnalyzeResponse>();
  const [single, setSingle] = useState(() => !inExtension && !new URLSearchParams(location.search).has('demo'));
  const [view, setView] = useState<View>('plans');
  const [selectedPlanId, setSelectedPlanId] = useState<string>();
  const [online, setOnline] = useState<boolean>();
  const request = useRef(0);
  const base = activeApi(settings);
  const previousBase = useRef(base);
  const [batchClock, setBatchClock] = useState(Date.now);
  useEffect(() => {
    if (previousBase.current && previousBase.current !== base) void api.clearOptimizedCart(previousBase.current);
    previousBase.current = base;
  }, [base]);
  useEffect(() => {
    if (!data?.aliBatch) return;
    const now = Date.now();
    const future = [data.aliBatch.expiresAt, data.aliBatch.resumeAfter].flatMap(value => {
      const n = value ? Date.parse(value) : NaN;
      return n > now ? [n] : [];
    });
    if (!future.length) return;
    const timer = setTimeout(() => setBatchClock(Date.now()), Math.min(...future) - now + 5);
    return () => clearTimeout(timer);
  }, [data?.aliBatch, batchClock]);

  useEffect(() => {
    const expiry = Math.min(...manual.flatMap(o => o.finalOrder ? [Date.parse(o.finalOrder.observedAt) + TOTAL_TTL_MS] : []));
    if (!Number.isFinite(expiry)) return;
    const timeout = setTimeout(() => {
      const now = Date.now();
      setExpiryNote(true);
      setManual(current => current.map(offer => {
        if (!offer.finalOrder || Date.parse(offer.finalOrder.observedAt) + TOTAL_TTL_MS > now) return offer;
        const { finalOrder: _expired, ...pending } = offer;
        return pending;
      }));
    }, expiry - Date.now());
    return () => clearTimeout(timeout);
  }, [manual]);

  function review(id: string, next?: ProductDetails) {
    const updated = new Map(reviews);
    if (next) updated.set(id, next);
    else updated.delete(id);
    setReviews(updated);
    setManualTotal(undefined);
  }
  useEffect(() => {
    if (!manualTotal) return;
    const timeout = setTimeout(() => {
      setExpiryNote(true);
      setManualTotal(undefined);
    }, Date.parse(manualTotal.observedAt) + TOTAL_TTL_MS - Date.now());
    return () => clearTimeout(timeout);
  }, [manualTotal]);

  useEffect(() => {
    setOnline(undefined);
    if (!loaded || !base) return;
    let active = true;
    api.health(base).then(() => { if (active) setOnline(true); }, () => { if (active) setOnline(false); });
    return () => { active = false; };
  }, [loaded, base]);

  const analyze = useCallback(async (snap: CartSnapshot, lockedIds: string[], s: Settings, aliBatchId?: string) => {
    const id = ++request.current;
    setPhase({ kind: 'analyzing' });
    try {
      const response = await api.analyze(activeApi(s), snap, { ...s.constraints, lockedLineIds: lockedIds }, manual, source !== 'aliexpress', reviews, manualTotal, priority, aliBatchId);
      if (id !== request.current) return;
      setData(response);
      setSelectedPlanId(response.result.plans[0]?.id);
      setPhase({ kind: 'ready' });
      setOnline(!response.offline);
    } catch (error) {
      if (id !== request.current) return;
      const offline = error instanceof ApiError && error.offline;
      if (offline) setOnline(false);
      setData(undefined);
      setPhase({ kind: 'problem', action: 'retry',
        title: offline ? 'El servidor local no responde' : 'No se ha podido analizar el carrito',
        body: offline ? 'Arráncalo con «npm run dev -w apps/api» y vuelve a intentarlo.' : (error as Error).message });
    }
  }, [manual, source, reviews, manualTotal, priority, priorityAttempt]);

  const continueAliBatch = async () => {
    if (!capture || !snapshot || !data?.aliBatch || !base) return;
    const batch = data.aliBatch;
    if (Date.parse(batch.expiresAt) <= Date.now() || (batch.resumeAfter && Date.parse(batch.resumeAfter) > Date.now())) return;
    const id = ++request.current;
    setPhase({ kind: 'capturing' });
    // Cada continuación es un nuevo gesto de lectura; si la página cambió o
    // el permiso ya no existe, invalidar el contexto sin enviar otra búsqueda.
    try {
      const current = await chrome.runtime.sendMessage<{ type: 'capture-cart' }, CaptureResponse>({ type: 'capture-cart' });
      if (id !== request.current) return;
      if (current.ok && current.source === source && current.snapshot.fingerprint === capture.fingerprint &&
        current.snapshot.market === capture.market && JSON.stringify(current.snapshot.lines) === JSON.stringify(capture.lines)) {
        await analyze(snapshot,locked,settings,batch.id);
        return;
      }
    } catch { /* No se puede comparar la cesta actual con la captura conservada. */ }
    if (id !== request.current) return;
    void api.clearOptimizedCart(base);
    setData(undefined); setCapture(undefined); setReviews(new Map()); setManualTotal(undefined); setManual([]);
    setPhase({ kind: 'problem', action: 'demo', title: 'No se pudo confirmar la misma cesta',
      body: 'La cesta cambió o ya no se puede leer. Vuelve a optimizarla desde su pestaña para iniciar una tanda nueva.' });
  };

  // Al cambiar restricciones o bloqueos, se vuelve a analizar el mismo carrito (sin releer la página).
  useEffect(() => {
    if (!snapshot || !loaded) return;
    request.current++;
    setData(undefined);
    setPhase({ kind: 'analyzing' });
    const t = setTimeout(() => void analyze(snapshot, locked, settings), 250);
    return () => clearTimeout(t);
  }, [snapshot, locked, settings, loaded, analyze]);

  const start = (snap: CartSnapshot, from: typeof source) => {
    setPhase({ kind: 'analyzing' });
    setManual([]); setLocked([]); setData(undefined);
    setReviews(new Map()); setManualTotal(undefined); setPriority(undefined); setExpiryNote(false);
    setView(snap.lines.some(line => line.selected) ? 'plans' : 'products');
    setSource(from); setCapture(snap);
  };

  const captureFromTab = async () => {
    setSingle(false);
    window.scrollTo(0, 0);
    const captureId = ++request.current;
    setCapture(undefined); setData(undefined); setReviews(new Map()); setManualTotal(undefined); setManual([]);
    setPhase({ kind: 'capturing' });
    try {
      const response = await chrome.runtime.sendMessage<{ type: 'capture-cart' }, CaptureResponse>({ type: 'capture-cart' });
      if (captureId !== request.current) return;
      if (!response.ok) {
        if (base) void api.clearOptimizedCart(base);
        const p = CAPTURE_PROBLEMS[response.reason];
        setPhase({ kind: 'problem', ...p, body: response.reason === 'incomplete' && response.detail ? response.detail + ' ' + p.body : p.body, action: 'demo' });
        return;
      }
      start(response.snapshot, response.source);
    } catch {
      if (captureId !== request.current) return;
      if (base) void api.clearOptimizedCart(base);
      setPhase({ kind: 'problem', ...CAPTURE_PROBLEMS.error, action: 'demo' });
    }
  };

  // Un clic en la barra basta, tanto con el panel abierto como al arrancarlo.
  useEffect(() => {
    if (!loaded || !inExtension) return;
    let active = true;
    let key = '';
    let consumed = 0;
    async function consume() {
      const click = (await chrome.storage.session.get(key))[key] as { at: number; tabId: number } | undefined;
      if (!active || !click || click.at <= consumed) return;
      consumed = click.at;
      await chrome.storage.session.remove(key);
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (active && Date.now() - click.at < 10000 && tab?.id === click.tabId) await captureFromTab();
    }
    const changed = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes[key]?.newValue) void consume();
    };
    void chrome.windows.getCurrent().then(window => {
      if (!active) return;
      key = 'optimize:' + window.id;
      chrome.storage.session.onChanged.addListener(changed);
      void consume();
    });
    return () => { active = false; chrome.storage.session.onChanged.removeListener(changed); };
  }, [loaded, base]);

  const useDemoCart = async () => {
    setSingle(false);
    window.scrollTo(0, 0);
    setPhase({ kind: 'capturing' });
    try { start(await api.demoCart(), 'demo'); }
    catch { setOnline(false); setPhase({ kind: 'problem', action: 'retry', title: 'El servidor local no responde', body: 'Arráncalo con «npm run dev -w apps/api» y vuelve a intentarlo.' }); }
  };

  // Vista previa fuera de la extensión (sidepanel.html?demo): carga el carrito de ejemplo automáticamente.
  useEffect(() => {
    if (loaded && !inExtension && new URLSearchParams(location.search).has('demo')) void useDemoCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  if (!loaded) return null;
  const busy = phase.kind === 'capturing' || phase.kind === 'analyzing';

  const selectedCount = snapshot?.lines.filter(line => line.selected).length ?? 0;
  const demo = <button className={inExtension || snapshot || single ? 'secondary' : 'primary'}
    disabled={busy} onClick={() => void useDemoCart()}>Usar carrito de ejemplo</button>;

  return (
    <main className="app">
      <header className="top">
        <div className="brand"><img src="./icons/icon-48.png" width="30" height="30" alt="" />TrimCart</div>
        {base ? <ServerPill online={online} /> :
          <span className="pill" role="status">Solo navegador</span>}
      </header>

      <div className="modes" role="group" aria-label="Qué comparar">
        <button aria-pressed={!single} onClick={() => setSingle(false)}><Icon name="cart" />Carrito</button>
        <button aria-pressed={single} onClick={() => setSingle(true)}><Icon name="box" />Producto individual</button>
      </div>

      <div hidden={!single}>
        <Product settings={settings} connected={setOnline} />
      </div>
      <div hidden={single}>
        {phase.kind === 'problem' && (
          <div className="problem" role="alert">
            <strong>{phase.title}</strong>
            <p>{phase.body}</p>
            {phase.action === 'retry' && snapshot && <button className="link" onClick={() => void analyze(snapshot, locked, settings)}>Reintentar</button>}
          </div>
        )}
        {!snapshot && <>
          {phase.kind === 'idle' && <section className="welcome">
            <h1>Compara tu cesta</h1>
            <p>{inExtension ? 'Abre tu carrito de AliExpress España y compara el coste con envío en otras tiendas.' :
              'Prueba el comparador con una cesta de ejemplo. Para leer tu carrito, abre TrimCart en Chrome.'}</p>
          </section>}
          <div className="actions">
            {inExtension && <button className="primary" disabled={busy} onClick={() => void captureFromTab()}>
              <Icon name="cart" />{busy ? 'Leyendo carrito…' : 'Optimizar cesta'}</button>}
            {!single && demo}
          </div>
          <p className="privacy"><Icon name="shield" />Solo lectura. Tu carrito queda intacto.</p>
        </>}
        {snapshot && <>
          <div className="context">
            <h1>{source === 'demo' ? 'Carrito de ejemplo' : source === 'fixture' ? 'Página de prueba' : 'AliExpress España'}</h1>
            {inExtension && <button className="link" disabled={busy} onClick={() => void captureFromTab()}>
              <Icon name="refresh" />Volver a optimizar</button>}
          </div>
          {selectedCount === 0 ? <p className="warn" role="status">Selecciona al menos un producto en el carrito y vuelve a optimizar la cesta.</p> :
            <Summary data={data} analyzing={busy} snapshot={snapshot} count={selectedCount} />}
        </>}
        <div className="demo-note" role="note">
          {data ? <>Origen de ofertas: <b>{data.label}</b></> :
            snapshot && source !== 'aliexpress' ? 'Carrito de ejemplo · SINTÉTICO' : 'Modo asistido'}
          <span>{FISCAL_NOTICE}</span>
        </div>
        {snapshot && <>
          <CartAudit snapshot={snapshot} source={source} />
          {source === 'aliexpress' && selectedCount > 0 && <CartTotal key={snapshot.capturedAt}
            snapshot={snapshot} value={manualTotal} change={setManualTotal} />}
          {expiryNote && <p className="warn" role="status">Caducó un total manual. Comprueba los importes antes de usar la comparación. <button className="link" onClick={() => setExpiryNote(false)}>Entendido</button></p>}
          {!!data?.skippedAliLines?.length && <p className="warn">AliExpress ha alcanzado el límite de cinco consultas.
            Artículos sin consultar: {data.skippedAliLines.length}. Puedes priorizarlos en Productos.</p>}
          {data?.aliBatch && (() => {
            const batch = data.aliBatch, now = Math.max(batchClock,Date.now());
            const expired = Date.parse(batch.expiresAt) <= now;
            const paused = !!batch.resumeAfter && Date.parse(batch.resumeAfter) > now;
            return <section className="fine" aria-label="Cobertura acumulada de AliExpress">
              <strong>AliExpress · {batch.consulted} de {batch.total} líneas consultadas</strong>
              <p>{batch.successful} búsquedas válidas · {batch.errors} con error · {batch.remaining} por consultar · {batch.otherNotQueried} sin consulta por otras causas.</p>
              <p>{batch.requestsThisBatch} peticiones en esta tanda (máximo 5). Resultados del mismo contexto, válidos hasta {time(batch.expiresAt)}.</p>
              {expired ? <p className="warn">La tanda ha caducado. Vuelve a optimizar la cesta.</p> : batch.remaining > 0 && <>
                {paused && <p>Espera a que termine la pausa de protección. No se realizan reintentos automáticos.</p>}
                <button className="primary" disabled={busy || paused} onClick={() => void continueAliBatch()}>Buscar siguiente tanda</button>
              </>}
            </section>;
          })()}
          {Object.values(data?.aliQueries ?? {}).some(q => q.diagnostic === 'provider-empty-response') && <p className="warn">AliExpress devolvió «The result is empty» (error de catálogo, no ausencia verificada de ofertas). La pausa de protección se mantiene.</p>}
          {Object.values(data?.aliQueries ?? {}).some(q => q.skipped === 'cooldown') && <p className="warn">Hay productos que no se han consultado por pausa temporal del proveedor. Espera al menos un minuto antes de priorizar otra línea; no se confirma que carezcan de ofertas.</p>}
          {source === 'aliexpress' && selectedCount > 0 && !busy && data && <p className="fine">
            {base && data.offline ? 'Sin servidor local. ' : ''}
            <button type="button" className="link" onClick={() => {
              setView('products');
              document.getElementById('tab-products')?.focus();
            }}>Ver productos y comparar ofertas</button>
          </p>}
          <nav className="tabs" role="tablist" aria-label="Análisis del carrito">
            {(['plans', 'products', 'settings'] as const).map(v => (
              <button key={v} id={'tab-' + v} role="tab" aria-selected={view === v} tabIndex={view === v ? 0 : -1}
                aria-controls={'panel-' + v} className={view === v ? 'tab on' : 'tab'} onClick={event => {
                  setView(v);
                  if (event.currentTarget.parentElement!.getBoundingClientRect().top <= 0) {
                    document.getElementById('panel-' + view)?.scrollIntoView();
                  }
                }}
                onKeyDown={event => {
                  const tabs = Array.from(event.currentTarget.parentElement!.querySelectorAll('button'));
                  const index = tabs.indexOf(event.currentTarget);
                  const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  const tab = tabs[(next + tabs.length) % tabs.length]!;
                  tab.focus();
                  tab.click();
                }}>
                {v === 'plans' ? 'Propuestas' : v === 'products' ? `Productos (${snapshot.lines.length})` : 'Preferencias'}
              </button>
            ))}
          </nav>
          <div id="panel-plans" role="tabpanel" aria-labelledby="tab-plans" hidden={view !== 'plans'}>
            {selectedCount === 0 && <p className="fine">Sin propuestas hasta que selecciones productos en la tienda.</p>}
            {data && selectedCount !== 0 && <Plans data={data} selectedId={selectedPlanId} onSelect={setSelectedPlanId} />}
          </div>
          <div id="panel-products" role="tabpanel" aria-labelledby="tab-products" hidden={view !== 'products'}>
            {view === 'products' && <Products enabledMarketplaces={settings.constraints.enabledMarketplaces} review={source === 'aliexpress' ? review : undefined} reviews={reviews}
              priority={priority} prioritize={id => { setPriority(id); retryPriority(v => v + 1); }} manual={manual} setManual={setManual} snapshot={snapshot} data={data} planId={selectedPlanId} locked={locked}
              onToggleLock={id => setLocked(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id]))} />}
          </div>
          <div id="panel-settings" role="tabpanel" aria-labelledby="tab-settings" hidden={view !== 'settings'}>
            {!single && view === 'settings' && <Preferences settings={settings} update={update} />}
          </div>
        </>}
      </div>
      {(single || snapshot) && <div className="actions">{demo}</div>}
      {(!snapshot || single) && <>
        {base && online === false && <p className="fine offline">Sin servidor puedes usar ofertas manuales y el catálogo de ejemplo.</p>}
        <details><summary>Cómo comparar un carrito</summary><Intro /></details>
        <details className="server-settings"><summary>Preferencias y servidor local</summary>
          <Preferences settings={settings} update={update} /></details>
      </>}
    </main>
  );
}

function ServerPill({ online }: { online: boolean | undefined }) {
  const label = online === undefined ? 'Comprobando…' : online ? 'Servidor local conectado' : 'Servidor local no disponible';
  return <span role="status" className={`pill ${online ? 'ok' : online === false ? 'off' : ''}`} title={label}><span className="dot" />{online ? 'Conectado' : online === false ? 'Sin servidor' : 'Comprobando…'}</span>;
}

function Intro() {
  return (
    <section className="intro">
      <h2>¿Te sale más barato en otra tienda?</h2>
      <ol>
        <li>Abre tu carrito de AliExpress España o pulsa «Usar carrito de ejemplo».</li>
        <li>Pulsa <b>Optimizar cesta</b>. Solo se leen los productos, nunca tus datos de pago ni tu dirección.</li>
        <li>Compara el total con envío por tienda y elige. La extensión no compra ni paga nada por ti.</li>
      </ol>
    </section>
  );
}

function Summary({ data, analyzing, snapshot, count }: { data: AnalyzeResponse | undefined; analyzing: boolean; snapshot: CartSnapshot; count: number }) {
  const original = data?.result.original.totalCents;
  const best = data?.result.plans[0];
  const total = best?.totalCents;
  const diff = original !== undefined && total !== undefined ? original - total : undefined;
  const shippingKnown = best?.quotes.length && best.quotes.every(quote => quote.shippingCents !== undefined);
  const largeAmounts = Math.max(original ?? 0, total ?? 0) >= 100_000;
  return (
    <section className={`summary ${analyzing ? 'busy' : ''}`} aria-busy={analyzing} aria-live="polite">
      <div className={largeAmounts ? 'totals stacked' : 'totals'}>
        <div><span className="label">Carrito actual</span><span className="value">{money(original)}</span></div>
        <Icon name="arrow" />
        <div><span className="label">Mejor combinación</span><span className="value strong">{money(total)}</span></div>
      </div>
      {analyzing ? <p className="savings neutral">Buscando alternativas…</p> :
        diff !== undefined && diff > 0 && original !== undefined && original > 0 ? <p className="savings">
          <span><Icon name="savings" />Ahorro estimado</span>
          <b>{money(diff)} <span>({Math.round(100 * diff / original)} %)</span></b>
        </p> : <p className="savings neutral">{diff === undefined ? 'Faltan costes para comparar los totales.' :
          diff < 0 ? 'La propuesta supera el total actual.' : 'Sin ahorro con estas preferencias.'}</p>}
      <div className="summary-meta">
        <span>{count} {count === 1 ? 'producto' : 'productos'}{!analyzing && ` · ${STATUS_LABELS[best?.status ?? 'incomplete']}`}</span>
        <time dateTime={snapshot.capturedAt}>{time(snapshot.capturedAt)}</time>
        {data && !analyzing && <span>{data.result.evaluated} {data.result.evaluated === 1 ? 'combinación evaluada' : 'combinaciones evaluadas'}
          {total !== undefined && !!shippingKnown && ' · Con envío'}</span>}
      </div>
    </section>
  );
}

function CartAudit({ snapshot, source }: { snapshot: CartSnapshot; source: string | undefined }) {
  const lines: CapturedCartLine[] = snapshot.lines;
  const selected = lines.filter(l => l.selected);
  const withShip = selected.filter(l => l.shippingCents !== undefined);
  const importCount = selected.filter(l => l.importDutyNotice).length;
  if (source !== 'aliexpress' && !withShip.length && !importCount && selected.length === lines.length) return null;
  const totalShip = withShip.length === 1 ? withShip[0]!.shippingCents :
    withShip.length > 1 && withShip.every(l => l.shippingCents === 0) ? 0 : undefined;
  const itemsKnown = selected.length > 0 && selected.every(l => l.unitPriceCents !== undefined);
  const subtotal = itemsKnown ? selected.reduce((sum, l) => sum + l.unitPriceCents! * l.quantity, 0) : undefined;
  const partial = withShip.length < selected.length;
  return (
    <section className="audit" aria-label="Auditoría de la cesta">
      <h2><Icon name="receipt" />Auditoría rápida de la cesta</h2>
      <dl>
        <dt>Productos seleccionados</dt><dd>{selected.length} de {lines.length}</dd>
        <dt>Subtotal de artículos</dt><dd>{subtotal === undefined ? 'Pendiente' : money(subtotal)}</dd>
        <dt>Envío observado{partial && withShip.length > 0 && ' (parcial)'}</dt>
        <dd>{totalShip === undefined ? 'Pendiente' : totalShip === 0 && !partial ? 'Gratis' : money(totalShip)}</dd>
      </dl>
      {partial && <p className="fine">{selected.length === 1 ? 'Falta confirmar el envío de este producto.' :
        `Falta confirmar el envío de ${selected.length - withShip.length} de ${selected.length} productos.`}</p>}
      {withShip.length > 1 && totalShip === undefined && <p className="fine">La tienda puede combinar los portes. Revisa el envío conjunto en el resumen del pedido.</p>}
      {source === 'aliexpress' && selected.length > 0 && <p className="fine">Los importes por artículo son orientativos. Comprueba el total con envío e importación en el checkout; un ahorro estimado no es una rebaja de impuestos garantizada.</p>}
      {importCount > 0 && <p className="warn"><Icon name="alert" /><span>
        <b>Aviso de cargos de importación en {importCount} {importCount === 1 ? 'producto' : 'productos'}.</b> Es un aviso de la tienda, no un cargo por producto. Compara los gastos estimados en el resumen de cada cesta.
      </span></p>}
    </section>
  );
}

function Winners({ data, plan }: { data: AnalyzeResponse; plan: PurchasePlan | undefined }) {
  // Los enlaces deben corresponder a la propuesta elegida, igual que la lista por tienda.
  const alternative = plan && plan.id !== data.result.plans[0]?.id;
  const best = winningCart(alternative ? { ...data, result: { ...data.result, plans: [plan] } } : data);
  return <section className="direct">
    <h2>{alternative ? 'Propuesta seleccionada' : best.status === 'cheaper' ? 'Cesta optimizada' : best.status === 'unchanged' ? 'Mantén tu cesta'
      : best.status === 'no-baseline' ? 'Alternativas sin ahorro confirmado' : 'Faltan costes o equivalencias'}</h2>
    {best.links.map(item => <a className={item.marketplaceId === 'ebay-es' ? 'ebay' : ''} key={item.lineId} href={item.url} target="_blank" rel="noreferrer">
      <span>{item.quantity} × {item.title}
        <small>{storeName(item.marketplaceId)} · {money(item.unitPriceCents)}/ud. {Object.values(item.variant).join(' · ')}</small>
      </span>
      <Icon name="external" />
    </a>)}
    {best.status === 'cheaper' && !best.links.length && <small>{data.label.includes('SINTÉTICO')
      ? 'El ejemplo no incluye enlaces de compra reales.' : 'Sin enlaces de compra verificados para esta propuesta.'}</small>}
    <small className="privacy"><Icon name="shield" />El carrito original sigue intacto.{data.sharedWithMcp ? ' Resultado disponible en el MCP durante 5 min. Líneas seleccionadas y candidatos disponibles con get_cart_evidence.' : ''}</small>
  </section>;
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
      list.push({ plan, title: plan.status === 'incomplete' ? 'Costes pendientes' : plan.id === original.id ? 'Carrito actual' :
        i === 0 && original.totalCents !== undefined ? 'Más barato' : KIND_LABELS[plan.kind] });
    }
    return list;
  }, [result.plans, original.id, original.totalCents]);
  const selected = result.evaluatedPlans.find(p => p.id === selectedId) ?? result.plans[0];

  return (
    <div className="stack">
      <section>
        <Winners data={data} plan={selected} />
        <div className="cards">
          {cards.map(({ plan, title }) => {
            const changes = plan.selections.filter(s => !isOriginal(s, snapshot.lines.find(l => l.lineId === s.lineId))).length;
            const diff = original.totalCents !== undefined && plan.totalCents !== undefined ? original.totalCents - plan.totalCents : undefined;
            return (
              <button key={plan.id + title} className={`card ${plan.id === selected?.id ? 'on' : ''}`} onClick={() => onSelect(plan.id)} aria-pressed={plan.id === selected?.id}>
                <span className="choice" aria-hidden="true">{plan.id === selected?.id && <Icon name="check" />}</span>
                <span className="card-title">{title}</span>
                <span className="card-total">{money(plan.totalCents)}</span>
                <span className="card-meta">{changes === 0 ? 'Sin cambios' : `${changes} ${changes === 1 ? 'cambio' : 'cambios'}`}</span>
                <span className="delta">{diff === undefined ? 'Pendiente' : diff === 0 ? 'Sin diferencia' :
                  <b className={diff > 0 ? 'good' : 'bad'}>{signedMoney(diff)}</b>}</span>
                <span className="stores">{storesOf(plan).map(storeName).join(' + ')}</span>
              </button>
            );
          })}
        </div>
      </section>

      {selected && <ShoppingList key={selected.id} plan={selected} snapshot={snapshot} label={data.label} />}
      <Comparison data={data} />
    </div>
  );
}

function lineAmount(s: PlanSelection) {
  if ('finalTotalCents' in s.offer && typeof s.offer.finalTotalCents === 'number')
    return money(s.offer.finalTotalCents) + ' (total manual)';
  return money(s.offer.unitPriceCents === undefined ? undefined : s.offer.unitPriceCents * s.quantity);
}

function planToMarkdown(plan: PurchasePlan, label?: string): string {
  const lines: string[] = [
    `# TrimCart — Plan recomendado`,
    `- **Total:** ${money(plan.totalCents)} (${STATUS_LABELS[plan.status]})`,
    `- ${FISCAL_NOTICE}. Comprueba los importes en la tienda.`,
  ];
  if (label) lines.push(`- **Origen de datos:** ${label}`);
  lines.push('');
  const byStore = new Map<MarketplaceId, PlanSelection[]>();
  for (const s of plan.selections) byStore.set(s.offer.marketplaceId, [...(byStore.get(s.offer.marketplaceId) ?? []), s]);
  for (const [store, selections] of byStore) {
    lines.push(`## ${storeName(store)}`);
    for (const s of selections) {
      const price = lineAmount(s);
      const link = productLink(s.offer.url);
      const description = [s.offer.title, ...Object.values(s.offer.variant)].join(' · ');
      lines.push(`- ${s.quantity}× ${description} — ${price}` + (link ? ' (' + link + ')' : ''));
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

function ShoppingList({ plan, snapshot, label }: { plan: PurchasePlan; snapshot: CartSnapshot; label?: string }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'error'>('idle');
  useEffect(() => {
    if (copied === 'idle') return;
    const timer = setTimeout(() => setCopied('idle'), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  const byStore = new Map<MarketplaceId, PlanSelection[]>();
  for (const s of plan.selections) byStore.set(s.offer.marketplaceId, [...(byStore.get(s.offer.marketplaceId) ?? []), s]);
  const copyMd = async () => {
    try {
      await navigator.clipboard.writeText(planToMarkdown(plan, label));
      setCopied('done');
    } catch { setCopied('error'); }
  };
  return (
    <section>
      <div className="section-title">
        <h2>Cómo comprarlo</h2>
        <button className="link" type="button" onClick={() => void copyMd()}><Icon name={copied === 'done' ? 'check' : 'copy'} />{copied === 'done' ? 'Copiado' : 'Copiar Markdown'}</button>
      </div>
      {copied === 'error' && <p role="alert">No se pudo copiar. Revisa el permiso del portapapeles.</p>}
      {plan.status === 'incomplete' && <p className="warn">Faltan costes por confirmar: este plan no se puede comparar todavía.</p>}
      {[...byStore].map(([store, selections]) => {
        const quotes = plan.quotes.filter(q => q.marketplaceId === store);
        // Una cotización parcial no acredita ni el total ni los portes de la tienda.
        const complete = plan.status !== 'incomplete';
        const shipping = complete && quotes.length ? quotes.reduce<number | undefined>((sum, q) => (sum === undefined || q.shippingCents === undefined ? undefined : sum + q.shippingCents), 0) : undefined;
        const total = complete ? sumOrderTotals(quotes) : undefined;
        return (
          <div className={store === 'ebay-es' ? 'store ebay' : 'store'} key={store}>
            <div className="store-head">
              <strong>{storeName(store)}</strong>
              <strong>{total === undefined ? 'Total pendiente' : money(total)}</strong>
              {complete && quotes.some(q => q.orderGroupId === 'manual-cart') ? <small>Total manual · grupos desconocidos</small> :
              <small>{shipping === undefined && total !== undefined ? 'Envío sin desglose' : 'Envío ' + shippingLabel(shipping)}{complete && quotes.length > 0 && ` · ${quotes.length} ${quotes.length === 1 ? 'pedido' : 'pedidos'}`}</small>}
            </div>
            <ul>
              {selections.map(s => {
                const line = snapshot.lines.find(l => l.lineId === s.lineId);
                const keep = isOriginal(s, line);
                return (
                  <li key={s.lineId}>
                    <span className={`tag ${keep ? 'keep' : 'swap'}`}>{keep ? 'Mantener' : store === 'aliexpress' ? 'Cambiar vendedor' : 'Comprar aquí'}</span>
                    <span className="item">{s.quantity} × {s.offer.title}</span>
                    <span className="price">{lineAmount(s)}</span>
                    <small className="open">{['source' in s.offer ? String(s.offer.source) : 'Original', ...Object.values(s.offer.variant)].join(' · ')}</small>
                    {!keep && productLink(s.offer.url) && <a className="open" href={productLink(s.offer.url)} target="_blank" rel="noreferrer">Abrir oferta</a>}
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
  const included = snapshot.lines.filter(l => l.selected);
  const complete = result.evaluatedPlans.filter(p => p.status !== 'incomplete');
  const rows: Array<{ ebay?: boolean; label: string; plan?: PurchasePlan | undefined; note?: string }> = [
    { label: 'AliExpress, carrito actual', plan: result.original },
    { label: 'AliExpress, optimizado', plan: complete.find(p => storesOf(p).every(s => s === 'aliexpress')) },
  ];
  for (const m of marketplaces.filter(m => m.id !== 'aliexpress')) {
    const status = result.original.coverage[m.id];
    const missing = included.filter(l => !(data.offersByLine[l.lineId] ?? []).some(o => o.marketplaceId === m.id && o.match === 'exact')).length;
    const plan = complete.find(p => storesOf(p).length === 1 && storesOf(p)[0] === m.id);
    rows.push({ ebay: m.id === 'ebay-es', label: `Todo en ${m.name}`, ...(plan ? { plan } : {}), ...(!plan ? { note: status && !['ok','manual'].includes(status) ? COVERAGE_LABELS[status] : missing ? `sin oferta para ${missing} de ${included.length}` : 'no comparable' } : {}) });
  }
  rows.push({ label: 'Multitienda', plan: complete.find(p => storesOf(p).length > 1) });
  const coverage = result.original.coverage;
  return (
    <section>
      <h2>Por tienda</h2>
      <table className="compare">
        <tbody>
          {rows.map(r => (
            <tr className={r.ebay ? 'ebay' : ''} key={r.label}>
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

function Products({ manual, setManual, snapshot, data, planId, locked, onToggleLock, review, reviews, priority, prioritize, enabledMarketplaces }: {
  enabledMarketplaces: string[];
  review: ((id: string, next?: ProductDetails) => void) | undefined; reviews: Reviews;
  priority: string | undefined; prioritize: (id?: string) => void;
  manual: ManualOffer[]; setManual: (v: ManualOffer[]) => void; snapshot: CartSnapshot; data: AnalyzeResponse | undefined; planId: string | undefined; locked: string[]; onToggleLock: (id: string) => void }) {
  const plan = data?.result.evaluatedPlans.find(p => p.id === planId) ?? data?.result.plans[0];
  return (
    <section className="stack">
      {snapshot.lines.map(line => {
        const chosen = plan?.selections.find(s => s.lineId === line.lineId);
        const swap = chosen && !isOriginal(chosen, line) ? chosen.offer : undefined;
        const offers = data?.offersByLine[line.lineId] ?? [];
        const isLocked = locked.includes(line.lineId);
        const extra: CapturedCartLine = line;
        const term = commercialSearchTerm(line);
        const q = term ? encodeURIComponent(term) : undefined;
        const targets = externalSearchTargets(line,enabledMarketplaces);
        return (
          <article className="line" key={line.lineId}>
            <div className="line-head">
              <div>
                <strong>{line.title}</strong>
                <span className="muted">{[
                  ...Object.entries(line.variant).map(([k, v]) => `${k}: ${v}`),
                  `${line.quantity} ud.`,
                  ...(extra.shippingCents !== undefined ? [extra.shippingCents === 0 ? 'envío gratis' : `envío ${money(extra.shippingCents)}`] : []),
                  ...(line.sellerId ? [`Vendedor ${line.sellerId}`] : []),
                ].join(' · ')}</span>
              </div>
              <span className="price">{money(line.unitPriceCents)}</span>
            </div>
            {extra.importDutyNotice && <p className="warn"><Icon name="alert" />Aviso de importación. Comprueba el país de envío y los recargos en la tienda.</p>}
            {!line.selected ? <p className="reco keep">Producto sin seleccionar. Se excluye del cálculo.</p> :
              swap ? <p className={swap.marketplaceId === 'ebay-es' ? 'reco ebay' : 'reco'}><Icon name="arrow" />{storeName(swap.marketplaceId)} a {chosen && 'finalTotalCents' in swap ? lineAmount(chosen) : money(swap.unitPriceCents)} {shortDate(swap.deliveryEstimate) ? `· llega ~${shortDate(swap.deliveryEstimate)}` : ''}</p>
              : <p className="reco keep">Se mantiene en el carrito</p>}
            {line.selected && review && <OriginalReview line={line} saved={reviews.get(line.lineId)} change={next => review(line.lineId, next)} />}
            {data?.aliQueries?.[line.lineId]?.skipped === 'cooldown' && (data.aliBatch
              ? <p className="fine">AliExpress no consultado · pendiente de siguiente tanda después de la pausa.</p>
              : <button className="link" onClick={() => prioritize(line.lineId)}>AliExpress no consultado · Buscar primero tras la pausa</button>)}
            {data?.aliQueries?.[line.lineId]?.diagnostic === 'provider-empty-response' && <p className="fine">Error de catálogo: respuesta vacía no verificada.</p>}
            {data?.skippedAliLines?.includes(line.lineId) && (data.aliBatch
              ? <p className="fine">Sin consultar en AliExpress · pendiente de siguiente tanda.</p>
              : <button className="link" onClick={() => prioritize(line.lineId)}>Sin consultar en AliExpress · Buscar primero</button>)}
            {data?.aliBatch && data.aliQueries?.[line.lineId]?.status === 'error' && !data.aliQueries[line.lineId]?.skipped &&
              <button className="link" disabled={!!data.aliBatch.resumeAfter && Date.parse(data.aliBatch.resumeAfter) > Date.now()}
                onClick={() => prioritize(line.lineId)}>Reintentar consulta (reinicia la tanda)</button>}
            {priority === line.lineId && <button className="link" onClick={() => prioritize()}>Quitar prioridad de búsqueda</button>}
            {line.selected && !isLocked && <p className="search-links">
              <span>Buscar alternativa · Búsqueda asistida; confirma variante, vendedor y origen</span>
              {!q && <span>Sin referencia comercial segura. Abre la tienda y escribe solo tu búsqueda de producto.</span>}
              <a href={q ? `https://es.aliexpress.com/wholesale?SearchText=${q}&shipFromCountry=ES&SortType=price_asc` : 'https://es.aliexpress.com/'} target="_blank" rel="noreferrer">AliExpress desde España<Icon name="external" /></a>
              <a href={q ? `https://es.aliexpress.com/wholesale?SearchText=${q}&SortType=price_asc` : 'https://es.aliexpress.com/'} target="_blank" rel="noreferrer">AliExpress ES<Icon name="external" /></a>
              {targets.map(target => <a key={target.marketplaceId} href={target.url} target="_blank" rel="noreferrer">{storeName(target.marketplaceId)}<Icon name="external" /></a>)}
            </p>}
            <label className="check"><input type="checkbox" checked={isLocked} onChange={() => onToggleLock(line.lineId)} /> No cambiar este producto</label>
            <Manual {...(review ? { quantity: line.quantity } : {})} catalog={offers} expected={line.variant} offers={manual.filter(o => o.lineId === line.lineId)} change={next =>
              setManual([...manual.filter(o => o.lineId !== line.lineId), ...next.map(o => ({ ...o, lineId: line.lineId }))])} />
            {offers.length > 0 && <details>
              <summary>{offers.length} {offers.length === 1 ? 'oferta encontrada' : 'ofertas encontradas'}</summary>
              <OfferGroups offers={offers} />
            </details>}
          </article>
        );
      })}
    </section>
  );
}

function ApiBaseField({ settings, update }: { settings: Settings; update: (p: (s: Settings) => Settings) => void }) {
  const [address, setAddress] = useState(settings.apiBase);
  const invalid = !isLocalApi(address.trim());
  return (
    <fieldset>
      <legend>Conexión</legend>
      <label className="field">Dirección del servidor local
        <input type="url" disabled={settings.apiEnabled} value={address} aria-invalid={invalid}
          onChange={e => setAddress(e.target.value)}
          onBlur={() => {
            const apiBase = address.trim();
            if (!invalid && apiBase !== settings.apiBase) update(s => ({ ...s, apiBase }));
          }} />
      {invalid && <small role="alert">Usa HTTP con localhost o 127.0.0.1 y un puerto válido. Sigue activo {settings.apiBase}.</small>}
      </label>
      <p className="fine" id="connection-note">
        Al activar la conexión se envían la cesta abierta, las búsquedas, las ofertas y los filtros al servidor indicado.
        Puede consultar tiendas y, con el puente MCP, compartir el resultado, las líneas seleccionadas y sus candidatos durante 5 minutos.
      </p>
      <label className="check"><input type="checkbox" checked={settings.apiEnabled} disabled={invalid}
        aria-describedby="connection-note" onChange={e => {
          const apiEnabled = e.target.checked;
          update(s => ({ ...s, apiEnabled, apiBase: address.trim() }));
        }} /> Usar API local o puente MCP</label>
      {settings.apiEnabled && <small>Desactiva la conexión para cambiar la dirección o calcular solo en el navegador.</small>}
    </fieldset>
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
        {['amazon-es', 'ebay-es', 'pccomponentes'].map(id => (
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
      <ApiBaseField settings={settings} update={update} />
      <button className="secondary" type="button" onClick={async () => {
        if (!window.confirm('¿Borrar las preferencias y cerrar los resultados y formularios de este panel? Los resultados ya enviados al MCP caducan por separado.')) return;
        await clearSettings();
        location.reload();
      }}>Borrar datos del panel</button>
    </section>
  );
}
