/** Local persistence for real user-saved trip references and UI preferences. */

export type Lang = 'en' | 'hi';

export interface SavedTripEntry {
  id: string;
  fromName: string;
  toName: string;
  plannedStartS: number;
  savedAtS: number;
  email: string;
}

export interface UserSettings {
  defaultLang: Lang;
  autoExpandSafety: boolean;
  sidebarCollapsed: boolean;
}

const TRIPS_KEY = 'winterwise.savedTrips.v1';
const SETTINGS_KEY = 'winterwise.settings.v1';

export const DEFAULT_SETTINGS: UserSettings = {
  defaultLang: 'en',
  autoExpandSafety: true,
  sidebarCollapsed: false,
};

export function loadSavedTrips(): SavedTripEntry[] {
  try {
    const raw = window.localStorage.getItem(TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordSavedTrip(entry: SavedTripEntry): SavedTripEntry[] {
  const existing = loadSavedTrips().filter((t) => t.id !== entry.id);
  const next = [entry, ...existing].slice(0, 12);
  try {
    window.localStorage.setItem(TRIPS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  return next;
}

export function removeSavedTrip(id: string): SavedTripEntry[] {
  const next = loadSavedTrips().filter((t) => t.id !== id);
  try {
    window.localStorage.setItem(TRIPS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function clearSavedTrips(): void {
  try {
    window.localStorage.removeItem(TRIPS_KEY);
  } catch {
    /* ignore */
  }
}

export function loadSettings(): UserSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      defaultLang: parsed.defaultLang === 'hi' ? 'hi' : 'en',
      autoExpandSafety: typeof parsed.autoExpandSafety === 'boolean' ? parsed.autoExpandSafety : true,
      sidebarCollapsed: typeof parsed.sidebarCollapsed === 'boolean' ? parsed.sidebarCollapsed : false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

/** One planned route as it looked at one check: feeds "My Journeys" and the forecast change tracker. */
export interface RouteCheck {
  /** Same route and same planned day share a key. */
  key: string;
  from: { name: string; lat: number; lon: number };
  to: { name: string; lat: number; lon: number };
  plannedStartS: number;
  checkedAtS: number;
  bestStartS: number;
  bestHighKm: number;
  bestFogKm: number;
  plannedHighKm: number;
  plannedFogKm: number;
  distanceKm: number;
  /** Highest route fog score in the timeline, 0–100. */
  worstScore: number;
  /** Average temperature along the route at the best start, °C; null if unknown. */
  avgTempC: number | null;
}

const RECENT_KEY = 'winterwise.recentRoutes.v1';

export function routeKey(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  plannedStartS: number,
): string {
  const day = new Date((plannedStartS + 5.5 * 3600) * 1000).toISOString().slice(0, 10);
  return `${from.lat.toFixed(2)},${from.lon.toFixed(2)}>${to.lat.toFixed(2)},${to.lon.toFixed(2)}@${day}`;
}

export function loadRecentRoutes(): RouteCheck[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Store the newest check for a route; returns the previous check for the same key (if any) and the new list. */
export function recordRouteCheck(check: RouteCheck): { previous: RouteCheck | null; list: RouteCheck[] } {
  const all = loadRecentRoutes();
  const previous = all.find((r) => r.key === check.key) ?? null;
  const list = [check, ...all.filter((r) => r.key !== check.key)].slice(0, 20);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return { previous, list };
}

export function removeRecentRoute(key: string): RouteCheck[] {
  const list = loadRecentRoutes().filter((r) => r.key !== key);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

export function clearRecentRoutes(): void {
  try {
    window.localStorage.removeItem(RECENT_KEY);
  } catch {
    /* ignore */
  }
}
