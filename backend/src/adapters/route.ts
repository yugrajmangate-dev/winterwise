import type { LonLat } from '../core/geo';
import { getJson, UpstreamError } from './http';

export interface Route {
  line: LonLat[];
  distanceKm: number;
  durationS: number;
  source: string;
}

export interface RouteProvider {
  route(from: { lat: number; lon: number }, to: { lat: number; lon: number }): Promise<Route>;
  /** Main route first, then up to `max - 1` alternatives, if the provider offers them. */
  routes?(from: { lat: number; lon: number }, to: { lat: number; lon: number }, max: number): Promise<Route[]>;
}

interface OsrmResponse {
  code: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: LonLat[] } }[];
}

async function osrmRoutes(from: { lat: number; lon: number }, to: { lat: number; lon: number }, alternatives: boolean): Promise<Route[]> {
  const url =
    `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}` +
    `?overview=full&geometries=geojson${alternatives ? '&alternatives=true' : ''}`;
  const data = await getJson<OsrmResponse>('route', url, 15000);
  if (data.code !== 'Ok' || !data.routes?.length) throw new UpstreamError('route', `no route found (${data.code})`);
  return data.routes.map((r) => ({
    line: r.geometry.coordinates,
    distanceKm: r.distance / 1000,
    durationS: r.duration,
    source: 'OSRM',
  }));
}

/** Public OSRM demo server. Fine for development and a demo; not for heavy traffic. */
export const osrm: RouteProvider = {
  async route(from, to) {
    return (await osrmRoutes(from, to, false))[0]!;
  },
  async routes(from, to, max) {
    return (await osrmRoutes(from, to, max > 1)).slice(0, max);
  },
};

/** Keep at most `max` points of a line for drawing on a map (always keeps both ends). */
export function thinLine(line: LonLat[], max = 400): LonLat[] {
  if (line.length <= max) return line;
  const step = (line.length - 1) / (max - 1);
  const out: LonLat[] = [];
  for (let i = 0; i < max; i++) out.push(line[Math.round(i * step)]!);
  return out;
}
