import { ALIEXPRESS_SELECTORS, captureAliExpressCart, captureCart, FIXTURE_SELECTORS, pageKind } from '../adapters/cart-capture';
import { captureProductOffer } from '../adapters/offer-capture';
import { t } from '../i18n';
import { isRequest, safeCheck, toSnapshot, type CaptureResponse, type OfferCaptureResponse } from '../shared/messages';

// El gesto abre el panel y deja un aviso efímero, sin almacenar los productos.
chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
});
chrome.action.onClicked.addListener(tab => {
  if (tab.id === undefined) return;
  const key = 'optimize:' + tab.windowId;
  const kind = pageKind(tab.url);
  const cart = kind === 'fixture' || (kind === 'aliexpress' && new URL(tab.url!).pathname === '/p/shoppingcart/index.html');
  // En una ficha, el gesto concede activeTab sin reemplazar la cesta ni cerrar el formulario.
  void chrome.sidePanel.open({ windowId: tab.windowId }).then(() => {
    if (cart) return chrome.storage.session.set({ [key]: { tabId: tab.id, at: Date.now() } });
    return chrome.storage.session.remove(key);
  });
});

async function capture(): Promise<CaptureResponse> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) return { ok: false, reason: 'no-tab' };
  const kind = pageKind(tab.url);
  if (kind === 'other' && tab.url === undefined) return { ok: false, reason: 'no-permission' };
  if (kind === 'other') return { ok: false, reason: 'not-a-cart' };
  try {
    const [injection] = kind === 'aliexpress'
      ? await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureAliExpressCart, args: [ALIEXPRESS_SELECTORS] })
      : await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureCart, args: [FIXTURE_SELECTORS] });
    const result = injection?.result;
    if (!result || typeof result !== 'object') return { ok: false, reason: 'error', detail: 'Sin respuesta de la página' };
    if (result.kind === 'incomplete') {
      const count = (n: number | undefined) => Number.isInteger(n) && n! >= 0 && n! <= 9999;
      const detail = result.issue === 'partial'
        ? count(result.loaded) && count(result.total)
          ? t('AliExpress solo ha cargado {0} de {1} productos.', result.loaded, result.total!)
          : t('AliExpress no ha terminado de cargar la lista.')
        : result.issue === 'quantity' && Number.isInteger(result.row) && result.row! >= 1 && result.row! <= 50
        ? t('No se pudo leer una cantidad válida en la línea {0}.', result.row!)
        : result.issue === 'no-rows' ? t('Todavía no se encontraron líneas comerciales en la cesta.') : undefined;
      return { ok: false, reason: 'incomplete', ...(result.issue === 'partial' ? { partial: true } : {}), ...(detail ? { detail } : {}),
        ...(result.diagnostic ? { diagnostic: result.diagnostic } : {}) };
    }
    if (result.kind === 'empty' || result.kind === 'unavailable' || result.kind === 'too-large') return { ok: false, reason: result.kind };
    if (result.kind !== 'ok') return { ok: false, reason: 'not-a-cart' };
    const check = safeCheck(result.check);
    return { ok: true, snapshot: toSnapshot(result), source: kind === 'fixture' ? 'fixture' : 'aliexpress',
      ...(result.unavailable && Number.isInteger(result.unavailable) ? { unavailable: result.unavailable } : {}), ...(check ? { check } : {}) };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    // Sin gesto reciente o sin permiso de host: pedir al usuario que vuelva a pulsar el icono.
    return { ok: false, reason: /permission|access/i.test(detail) ? 'no-permission' : 'error' };
  }
}

async function captureOffer(): Promise<OfferCaptureResponse> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) return { ok: false, reason: 'no-tab' };
  if (tab.url === undefined) return { ok: false, reason: 'no-permission' };
  if (!tab.url.startsWith('https://')) return { ok: false, reason: 'unsupported' };
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureProductOffer });
    const result = injection?.result;
    if (!result || typeof result !== 'object') return { ok: false, reason: 'error', detail: 'Sin respuesta de la página' };
    if (result.kind !== 'ok') return { ok: false, reason: 'unsupported' };
    return { ok: true, offer: result.offer };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: /permission|access/i.test(detail) ? 'no-permission' : 'error' };
  }
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  // Solo mensajes de páginas de la propia extensión (el Side Panel), nunca de content scripts.
  if (sender.id !== chrome.runtime.id || sender.tab || !isRequest(message)) return false;
  void (message.type === 'capture-offer' ? captureOffer() : capture()).then(sendResponse, () => sendResponse({ ok: false, reason: 'error' }));
  return true;
});
