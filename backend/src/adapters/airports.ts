import { parseAirportJson, type AirportReport } from '../core/metar';
import { getJson } from './http';

/**
 * Airport reports from the last 36 hours inside a box around the route (aviationweather.gov, free, no key).
 * The newest one per station is the live layer; the previous morning's ones feed the fog-spell hint.
 * Failures are not fatal: the plan still works from the forecast alone.
 */
export async function latestAirportReports(
  box: { minLat: number; minLon: number; maxLat: number; maxLon: number },
  marginDeg = 0.4,
): Promise<AirportReport[]> {
  const b = [
    box.minLat - marginDeg,
    box.minLon - marginDeg,
    box.maxLat + marginDeg,
    box.maxLon + marginDeg,
  ]
    .map((x) => x.toFixed(2))
    .join(',');
  try {
    const data = await getJson<Record<string, unknown>[]>(
      'airports',
      `https://aviationweather.gov/api/data/metar?bbox=${b}&format=json&hours=36`,
      8000,
    );
    return data.map(parseAirportJson).filter((r): r is AirportReport => r !== null);
  } catch {
    return [];
  }
}
