/**
 * Routes from Amazon Location Service (GeoRoutes CalculateRoutes).
 * Switched on with ROUTE_PROVIDER=amazon; OSRM stays as the fallback.
 */
import { CalculateRoutesCommand, GeoRoutesClient, type CalculateRoutesResponse } from '@aws-sdk/client-geo-routes';
import type { LonLat } from '../core/geo';
import { haversineKm } from '../core/geo';
import { UpstreamError } from './http';
import type { Route, RouteProvider } from './route';

/** Turn a CalculateRoutes response into our Route (car, route `index`, all legs joined). */
export function parseAmazonRoute(resp: CalculateRoutesResponse, index = 0): Route {
  const r = resp.Routes?.[index];
  if (!r?.Legs?.length) throw new UpstreamError('route', 'Amazon Location returned no route');
  const line: LonLat[] = [];
  let legDistance = 0;
  let legDuration = 0;
  for (const leg of r.Legs) {
    const pts = (leg.Geometry?.LineString ?? []) as number[][];
    for (const p of pts) {
      const last = line[line.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) line.push([p[0]!, p[1]!]);
    }
    const s = leg.VehicleLegDetails?.Summary?.Overview;
    legDistance += s?.Distance ?? 0;
    legDuration += s?.Duration ?? 0;
  }
  if (line.length < 2) throw new UpstreamError('route', 'Amazon Location returned no geometry');
  let distanceM = r.Summary?.Distance ?? legDistance;
  if (!distanceM) {
    for (let i = 1; i < line.length; i++) distanceM += haversineKm(line[i - 1]![1], line[i - 1]![0], line[i]![1], line[i]![0]) * 1000;
  }
  const durationS = r.Summary?.Duration ?? legDuration;
  if (!durationS) throw new UpstreamError('route', 'Amazon Location returned no duration');
  return { line, distanceKm: distanceM / 1000, durationS, source: 'Amazon Location Service' };
}

export function amazonLocationRoutes(region = process.env.AWS_REGION ?? 'ap-south-1'): RouteProvider {
  const client = new GeoRoutesClient({ region });
  const call = (from: { lat: number; lon: number }, to: { lat: number; lon: number }, alternatives: number) =>
    client.send(
      new CalculateRoutesCommand({
        Origin: [from.lon, from.lat],
        Destination: [to.lon, to.lat],
        TravelMode: 'Car',
        LegGeometryFormat: 'Simple',
        LegAdditionalFeatures: ['Summary'],
        ...(alternatives > 0 ? { MaxAlternatives: alternatives } : {}),
      }),
      { abortSignal: AbortSignal.timeout(10000) },
    );
  return {
    async route(from, to) {
      return parseAmazonRoute(await call(from, to, 0));
    },
    async routes(from, to, max) {
      const resp = await call(from, to, Math.max(0, max - 1));
      const out: Route[] = [];
      for (let i = 0; i < (resp.Routes?.length ?? 0); i++) {
        try {
          out.push(parseAmazonRoute(resp, i));
        } catch {
          /* skip a broken alternative */
        }
      }
      if (out.length === 0) throw new UpstreamError('route', 'Amazon Location returned no route');
      return out;
    },
  };
}

/** Try the first provider; on any error use the second. */
export function withFallback(primary: RouteProvider, fallback: RouteProvider, onFallback?: (e: unknown) => void): RouteProvider {
  return {
    async route(from, to) {
      try {
        return await primary.route(from, to);
      } catch (e) {
        onFallback?.(e);
        return fallback.route(from, to);
      }
    },
    async routes(from, to, max) {
      try {
        return primary.routes ? await primary.routes(from, to, max) : [await primary.route(from, to)];
      } catch (e) {
        onFallback?.(e);
        return fallback.routes ? fallback.routes(from, to, max) : [await fallback.route(from, to)];
      }
    },
  };
}
