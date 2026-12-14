import { ALIEXPRESS_SELECTORS, captureAliExpressCart, captureCart, FIXTURE_SELECTORS, pageKind } from '../adapters/cart-capture';
import { captureProductOffer } from '../adapters/offer-capture';
import { isRequest, toSnapshot, type CaptureResponse, type OfferCaptureResponse } from '../shared/messages';

// El gesto abre el panel y deja un aviso efímero, sin almacenar los productos.
chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
});
chrome.action.onClicked.addListener(tab => {
  if (tab.id === undefined) return;
  const key = 'optimize:' + tab.windowId;
  const click = { tabId: tab.id, at: Date.now() };
  void chrome.sidePanel.open({ windowId: tab.windowId }).then(() => chrome.storage.session.set({ [key]: click }));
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
    if (result.kind === 'empty') return { ok: false, reason: 'empty' };
    if (result.kind !== 'ok') return { ok: false, reason: 'not-a-cart' };
    return { ok: true, snapshot: toSnapshot(result), source: kind === 'fixture' ? 'fixture' : 'aliexpress' };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    // Sin gesto reciente o sin permiso de host: pedir al usuario que vuelva a pulsar el icono.
    return { ok: false, reason: /permission|access/i.test(detail) ? 'no-permission' : 'error', detail };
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
    return { ok: false, reason: /permission|access/i.test(detail) ? 'no-permission' : 'error', detail };
  }
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  // Solo mensajes de páginas de la propia extensión (el Side Panel), nunca de content scripts.
  if (sender.id !== chrome.runtime.id || sender.tab || !isRequest(message)) return false;
  void (message.type === 'capture-offer' ? captureOffer() : capture()).then(sendResponse);
  return true;
});
