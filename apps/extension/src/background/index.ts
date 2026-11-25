import { captureCart, pageKind, selectorsFor } from '../adapters/cart-capture';
import { isRequest, toSnapshot, type CaptureResponse } from '../shared/messages';

// El icono abre el panel lateral; ese clic concede activeTab sobre la pestaña actual.
chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

async function capture(): Promise<CaptureResponse> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) return { ok: false, reason: 'no-tab' };
  const kind = pageKind(tab.url);
  if (kind === 'other' && tab.url === undefined) return { ok: false, reason: 'no-permission' };
  const selectors = selectorsFor(kind);
  if (kind === 'aliexpress' && !selectors) return { ok: false, reason: 'assisted', detail: 'Lectura automática pendiente de validar (G0).' };
  if (!selectors) return { ok: false, reason: 'not-a-cart' };
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureCart, args: [selectors] });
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

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  // Solo mensajes de páginas de la propia extensión (el Side Panel), nunca de content scripts.
  if (sender.id !== chrome.runtime.id || sender.tab || !isRequest(message)) return false;
  void capture().then(sendResponse);
  return true;
});
