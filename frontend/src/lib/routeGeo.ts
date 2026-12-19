/**
 * Colour the route line by fog risk: the line is split at the sample points'
 * km marks, and each piece takes the risk letter of its stretch.
 */
type LonLat = [number, number];

function km(a: LonLat, b: LonLat): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(s));
}

export type Level = 'L' | 'M' | 'H';

export interface ColoredPiece {
  type: 'Feature';
  properties: {
    level: Level;
    segIndex: number;
    fromKm: number;
    toKm: number;
  };
  geometry: { type: 'LineString'; coordinates: LonLat[] };
}

/**
 * Split the route line into one GeoJSON LineString feature per stretch so each
 * segment can be styled and clicked independently.
 * @param line route line
 * @param breaksKm km mark of each sample point (first is 0)
 * @param levels one letter per stretch (breaksKm.length - 1 letters)
 */
export function colorRoute(line: LonLat[], breaksKm: number[], levels: string) {
  const features: ColoredPiece[] = [];
  if (line.length < 2 || levels.length === 0) return { type: 'FeatureCollection' as const, features };
  // The drawn line is a thinned copy, so scale its length to the route's length.
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1]! + km(line[i - 1]!, line[i]!));
  const scale = (breaksKm[breaksKm.length - 1] ?? 1) / (cum[cum.length - 1] || 1);

  let seg = 0;
  let current: LonLat[] = [line[0]!];
  const push = (segIndex: number, coords: LonLat[]) => {
    if (coords.length < 2) return;
    const rawLevel = levels[segIndex];
    const level: Level = rawLevel === 'H' || rawLevel === 'M' || rawLevel === 'L' ? rawLevel : 'L';
    const fromKm = breaksKm[segIndex] ?? 0;
    const toKm = breaksKm[segIndex + 1] ?? fromKm;
    features.push({
      type: 'Feature',
      properties: { level, segIndex, fromKm, toKm },
      geometry: { type: 'LineString', coordinates: coords },
    });
  };
  for (let i = 1; i < line.length; i++) {
    const d = cum[i]! * scale;
    current.push(line[i]!);
    while (seg < levels.length - 1 && d >= breaksKm[seg + 1]!) {
      push(seg, current);
      current = [line[i]!];
      seg++;
    }
  }
  if (current.length > 1) push(seg, current);
  return { type: 'FeatureCollection' as const, features };
}
