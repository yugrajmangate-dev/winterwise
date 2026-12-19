/** Device location helpers. The position never leaves the device unless the user sends a report. */
import { haversineKm } from '../../../backend/src/core/geo';
import { nearestTown } from '../../../backend/src/core/towns';
import type { PlanResponse, StartOption } from './api';

export interface Fix {
  lat: number;
  lon: number;
  accuracyM: number;
}

export function locateOnce(): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This browser cannot share location.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'Location permission was denied.' : 'Could not get your location.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

/** Name a spot by the nearest known town, else by its coordinates. */
export function nameSpot(lat: number, lon: number): string {
  const t = nearestTown(lat, lon, 15);
  return t ? `${t.name} (my location)` : `My location ${lat.toFixed(3)}, ${lon.toFixed(3)}`;
}

export interface Progress {
  /** Index of the nearest route point. */
  index: number;
  /** Km along the route at that point. */
  km: number;
  /** Straight-line distance from the route. */
  offKm: number;
}

/** Cumulative km along the drawn route line, cached per plan. */
const cumCache = new WeakMap<PlanResponse, number[]>();
function lineKm(plan: PlanResponse): number[] {
  let cum = cumCache.get(plan);
  if (!cum) {
    const line = plan.route.line;
    cum = [0];
    for (let i = 1; i < line.length; i++) {
      cum.push(cum[i - 1]! + haversineKm(line[i - 1]![1], line[i - 1]![0], line[i]![1], line[i]![0]));
    }
    // Scale to the routed distance so km match the rest of the app.
    const total = cum[cum.length - 1] || 1;
    cum = cum.map((k) => (k * plan.route.distanceKm) / total);
    cumCache.set(plan, cum);
  }
  return cum;
}

/** Where a position is on the route: km along it, distance off it, and the nearest forecast point. */
export function routeProgress(plan: PlanResponse, lat: number, lon: number): Progress {
  const line = plan.route.line;
  let near = { i: 0, d: Infinity };
  line.forEach(([plon, plat], i) => {
    const d = haversineKm(lat, lon, plat, plon);
    if (d < near.d) near = { i, d };
  });
  const km = lineKm(plan)[near.i] ?? 0;
  let index = 0;
  plan.points.forEach((p, i) => {
    if (Math.abs(p.km - km) < Math.abs(plan.points[index]!.km - km)) index = i;
  });
  return { index, km, offKm: near.d };
}

export interface FogAhead {
  /** Km from here to where the fog starts (0 = already in it). */
  inKm: number;
  /** Length of the stretch. */
  lengthKm: number;
  level: 'H' | 'M';
}

/** The next medium or high fog stretch at or after the given point, for the chosen start. */
export function nextFog(plan: PlanResponse, option: StartOption, index: number, hereKm?: number): FogAhead | null {
  const lv = option.levels;
  for (let i = index; i < plan.points.length; i++) {
    const l = lv[i];
    if (l !== 'H' && l !== 'M') continue;
    let j = i;
    let level: 'H' | 'M' = l;
    while (j + 1 < plan.points.length && (lv[j + 1] === 'H' || lv[j + 1] === 'M')) {
      j++;
      if (lv[j] === 'H') level = 'H';
    }
    const here = hereKm ?? plan.points[index]!.km;
    return {
      inKm: Math.max(0, Math.round(plan.points[i]!.km - here)),
      lengthKm: Math.max(1, Math.round(plan.points[j]!.km - plan.points[i]!.km)),
      level,
    };
  }
  return null;
}

/** 'granted' | 'denied' | 'prompt' | 'unknown' (old browsers have no Permissions API). */
export async function locationPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    const s = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    return (s?.state as 'granted' | 'denied' | 'prompt' | undefined) ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

/** A short place name for a point: the nearest known town, or null. */
export function placeName(lat: number, lon: number, lang: 'en' | 'hi' = 'en'): string | null {
  const t = nearestTown(lat, lon, 25);
  return t ? (lang === 'hi' ? t.hi : t.name) : null;
}
