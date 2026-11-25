import type { UserConstraints } from '@cp/core';

/** Solo preferencias. Nada de carrito, direcciones ni identificadores de sesión. */
export interface Settings {
  apiBase: string;
  constraints: Pick<UserConstraints, 'exactMatchesOnly' | 'includeEuWarehouses' | 'minSavingsCents' | 'enabledMarketplaces' | 'ownedMemberships'> & {
    minSellerRating?: number; maxDeliveryDate?: string;
  };
}

export const DEFAULT_SETTINGS: Settings = {
  apiBase: 'http://127.0.0.1:8787',
  constraints: { exactMatchesOnly: true, includeEuWarehouses: true, minSavingsCents: 0,
    enabledMarketplaces: ['aliexpress', 'amazon-es', 'ebay-es'], ownedMemberships: [] },
};

const KEY = 'settings.v1';
const hasChromeStorage = () => typeof chrome !== 'undefined' && !!chrome.storage?.local;

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = hasChromeStorage() ? (await chrome.storage.local.get(KEY))[KEY] : JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const s = raw as Partial<Settings>;
      return { apiBase: typeof s.apiBase === 'string' ? s.apiBase : DEFAULT_SETTINGS.apiBase,
        constraints: { ...DEFAULT_SETTINGS.constraints, ...s.constraints, exactMatchesOnly: true } };
    }
  } catch { /* preferencias corruptas: se usan las predeterminadas */ }
  return DEFAULT_SETTINGS;
}

export async function saveSettings(settings: Settings): Promise<void> {
  if (hasChromeStorage()) await chrome.storage.local.set({ [KEY]: settings });
  else localStorage.setItem(KEY, JSON.stringify(settings));
}
