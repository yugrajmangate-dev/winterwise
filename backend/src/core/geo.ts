export type LonLat = [number, number];

export interface RoutePoint {
  lat: number;
  lon: number;
  /** Distance from the start along the route, km. */
  km: number;
  /** Driving time from the start to this point at normal speed, seconds. */
  offsetS: number;
}

const EARTH_KM = 6371;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(a));
}

/**
 * Pick points along a route line about every `stepKm`, always including the
 * start and the end. Time at each point is spread in proportion to distance.
 * If the route is long, the step grows so that no more than `maxPoints` come back.
 */
export function sampleRoute(
  line: LonLat[],
  totalDurationS: number,
  stepKm = 15,
  maxPoints = 50,
): RoutePoint[] {
  if (line.length === 0) return [];
  const cum: number[] = [0];
  for (let i = 1; i < line.length; i++) {
    const [lonA, latA] = line[i - 1]!;
    const [lonB, latB] = line[i]!;
    cum.push(cum[i - 1]! + haversineKm(latA, lonA, latB, lonB));
  }
  const total = cum[cum.length - 1]!;
  const [lon0, lat0] = line[0]!;
  if (total === 0) return [{ lat: lat0, lon: lon0, km: 0, offsetS: 0 }];

  let step = stepKm;
  if (total / step + 1 > maxPoints) step = total / (maxPoints - 1);

  const targets: number[] = [];
  for (let d = 0; d < total - step * 0.3; d += step) targets.push(d);
  targets.push(total);

  const points: RoutePoint[] = [];
  let seg = 1;
  for (const d of targets) {
    while (seg < cum.length - 1 && cum[seg]! < d) seg++;
    const dA = cum[seg - 1]!;
    const dB = cum[seg]!;
    const t = dB === dA ? 0 : (d - dA) / (dB - dA);
    const [lonA, latA] = line[seg - 1]!;
    const [lonB, latB] = line[seg]!;
    points.push({
      lat: latA + (latB - latA) * t,
      lon: lonA + (lonB - lonA) * t,
      km: d,
      offsetS: (d / total) * totalDurationS,
    });
  }
  return points;
}
