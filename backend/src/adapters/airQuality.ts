/** Hourly PM2.5 (smog) for many points in one call (Open-Meteo air quality, free, no key). */
import { getJson } from './http';

export interface PointAir {
  times: number[];
  pm25: (number | null)[];
}

interface OmAir {
  hourly?: { time: number[]; pm2_5: (number | null)[] };
}

export function parseAir(data: OmAir | OmAir[], n: number): PointAir[] {
  const list = Array.isArray(data) ? data : [data];
  if (list.length !== n) return [];
  return list.map((l) => ({ times: l.hourly?.time ?? [], pm25: l.hourly?.pm2_5 ?? [] }));
}

export async function hourlyAir(points: { lat: number; lon: number }[]): Promise<PointAir[]> {
  if (points.length === 0) return [];
  const lat = points.map((p) => p.lat.toFixed(2)).join(',');
  const lon = points.map((p) => p.lon.toFixed(2)).join(',');
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&hourly=pm2_5&timeformat=unixtime&timezone=GMT&forecast_days=3&past_days=1`;
  return parseAir(await getJson<OmAir | OmAir[]>('air quality', url, 10000), points.length);
}
