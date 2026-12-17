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
  properties: { level: Level };
  geometry: { type: 'LineString'; coordinates: LonLat[] };
}

/**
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
  const push = (level: Level, coords: LonLat[]) => {
    const last = features[features.length - 1];
    if (last && last.properties.level === level) last.geometry.coordinates.push(...coords.slice(1));
    else features.push({ type: 'Feature', properties: { level }, geometry: { type: 'LineString', coordinates: coords } });
  };
  for (let i = 1; i < line.length; i++) {
    const d = cum[i]! * scale;
    current.push(line[i]!);
    while (seg < levels.length - 1 && d >= breaksKm[seg + 1]!) {
      push(levels[seg] as Level, current);
      current = [line[i]!];
      seg++;
    }
  }
  if (current.length > 1) push(levels[seg] as Level, current);
  return { type: 'FeatureCollection' as const, features };
}
