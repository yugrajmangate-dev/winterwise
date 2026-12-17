/**
 * "Along the way": the towns on the route with the weather at the hour you pass
 * them. Hourly values are sent for the whole planning window so the web app can
 * update the table when the start time changes, without another request.
 */
import type { RoutePoint } from './geo';
import type { PointForecast } from './planner';
import { nearestTown } from './towns';

export interface StopHour {
  t: number;
  tempC: number;
  humidity: number;
  windKmh: number;
  /** PM2.5, µg/m³; null when not available. */
  pm25: number | null;
}

export interface Stop {
  name: string;
  hi?: string;
  km: number;
  offsetS: number;
  /** Index into the route points (segment risk letters use the same index). */
  point: number;
  hours: StopHour[];
}

export interface AirSeries {
  times: number[];
  pm25: (number | null)[];
}

/** Indian NAQI bands for PM2.5 (µg/m³), used as a rough guide for hourly values. */
export function smogBand(pm25: number | null): { label: string; level: 0 | 1 | 2 | 3 } | null {
  if (pm25 == null) return null;
  if (pm25 <= 60) return { label: 'clean', level: 0 };
  if (pm25 <= 90) return { label: 'moderate', level: 1 };
  if (pm25 <= 250) return { label: 'poor', level: 2 };
  return { label: 'severe', level: 3 };
}

function pickStops(points: RoutePoint[], fromName: string, toName: string, max: number) {
  const chosen: { point: number; name: string; hi?: string }[] = [{ point: 0, name: fromName }];
  const seen = new Set([fromName.toLowerCase(), toName.toLowerCase()]);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const t = nearestTown(p.lat, p.lon, 15);
    if (!t || seen.has(t.name.toLowerCase())) continue;
    seen.add(t.name.toLowerCase());
    chosen.push({ point: i, name: t.name, hi: t.hi });
  }
  // Too many towns: keep an even spread.
  let middle = chosen.slice(1);
  const room = max - 2;
  if (middle.length > room) middle = Array.from({ length: room }, (_, k) => middle[Math.round(((k + 0.5) * middle.length) / room - 0.5)]!);
  return [chosen[0]!, ...middle, { point: points.length - 1, name: toName }];
}

export function alongTheWay(
  points: RoutePoint[],
  forecasts: PointForecast[],
  air: AirSeries[],
  fromName: string,
  toName: string,
  windowStartS: number,
  windowEndS: number,
  maxStops = 8,
): Stop[] {
  if (points.length < 2) return [];
  return pickStops(points, fromName, toName, maxStops).map(({ point, name, hi }) => {
    const f = forecasts[point]!;
    const a = air[point];
    const pmAt = new Map<number, number | null>();
    a?.times.forEach((t, k) => pmAt.set(t, a.pm25[k] ?? null));
    const p = points[point]!;
    const hours: StopHour[] = [];
    f.times.forEach((t, k) => {
      if (t < windowStartS + p.offsetS - 3600 || t > windowEndS + p.offsetS + 3600) return;
      const pm = pmAt.get(t);
      hours.push({
        t,
        tempC: Math.round(f.tempC[k]!),
        humidity: Math.round(f.humidity[k]!),
        windKmh: Math.round(f.windKmh[k]!),
        pm25: pm == null ? null : Math.round(pm),
      });
    });
    return { name, ...(hi ? { hi } : {}), km: Math.round(p.km), offsetS: p.offsetS, point, hours };
  });
}

/** The hour nearest to when you pass this stop. */
export function hourAt(stop: Stop, startS: number): StopHour | null {
  const t = startS + stop.offsetS;
  let best: StopHour | null = null;
  for (const h of stop.hours) if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h;
  return best;
}
