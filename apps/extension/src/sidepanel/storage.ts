import type { UserConstraints } from '@cp/core';

/** Solo preferencias. Nada de carrito, direcciones ni identificadores de sesión. */
export interface Settings {
  apiEnabled: boolean;
  apiBase: string;
  constraints: Pick<UserConstraints, 'exactMatchesOnly' | 'includeEuWarehouses' | 'minSavingsCents' | 'enabledMarketplaces' | 'ownedMemberships'> & {
    minSellerRating?: number; maxDeliveryDate?: string;
  };
}

export const DEFAULT_SETTINGS: Settings = {
  apiEnabled: false,
  apiBase: 'http://127.0.0.1:8787',
  constraints: { exactMatchesOnly: true, includeEuWarehouses: true, minSavingsCents: 0,
    enabledMarketplaces: ['aliexpress', 'amazon-es', 'ebay-es', 'pccomponentes'], ownedMemberships: [] },
};

const KEY = 'settings.v1';
const hasChromeStorage = () => typeof chrome !== 'undefined' && !!chrome.storage?.local;
export function isLocalApi(value: unknown): value is string {
  if (typeof value !== 'string' || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(value)) return false;
  try { return new URL(value).port !== '0'; } catch { return false; }
}

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = hasChromeStorage() ? (await chrome.storage.local.get(KEY))[KEY] : JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const s = raw as Partial<Settings>;
      const defaults = DEFAULT_SETTINGS.constraints;
      const c = s.constraints;
      return { apiEnabled: s.apiEnabled === true && isLocalApi(s.apiBase),
        apiBase: isLocalApi(s.apiBase) ? s.apiBase : DEFAULT_SETTINGS.apiBase,
        constraints: {
          ...defaults,
          enabledMarketplaces: Array.isArray(c?.enabledMarketplaces) ? defaults.enabledMarketplaces.filter(id => c.enabledMarketplaces.includes(id)) : defaults.enabledMarketplaces,
          ownedMemberships: Array.isArray(c?.ownedMemberships) && c.ownedMemberships.includes('amazon-prime') ? ['amazon-prime'] : [],
          includeEuWarehouses: c?.includeEuWarehouses !== false,
          minSavingsCents: c && Number.isSafeInteger(c.minSavingsCents) && c.minSavingsCents >= 0 ? c.minSavingsCents : 0,
          ...(typeof c?.minSellerRating === 'number' && [4, 4.5].includes(c.minSellerRating) ? { minSellerRating: c.minSellerRating } : {}),
          ...(typeof c?.maxDeliveryDate === 'string' && Number.isFinite(Date.parse(c.maxDeliveryDate)) ? { maxDeliveryDate: c.maxDeliveryDate } : {}),
        } };
    }
  } catch { /* preferencias corruptas: se usan las predeterminadas */ }
  return DEFAULT_SETTINGS;
}

export async function saveSettings(settings: Settings): Promise<void> {
  if (hasChromeStorage()) await chrome.storage.local.set({ [KEY]: settings });
  else localStorage.setItem(KEY, JSON.stringify(settings));
}

export function activeApi(settings: Settings): string | undefined {
  return settings.apiEnabled ? settings.apiBase : undefined;
}

export async function clearSettings(): Promise<void> {
  if (hasChromeStorage()) await chrome.storage.local.remove(KEY);
  else localStorage.removeItem(KEY);
}
