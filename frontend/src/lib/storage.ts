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
