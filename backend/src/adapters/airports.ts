import { parseAirportJson, type AirportReport } from '../core/metar';
import { getJson } from './http';

/**
 * Latest airport reports inside a box around the route (aviationweather.gov, free, no key).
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
      `https://aviationweather.gov/api/data/metar?bbox=${b}&format=json&hours=2`,
      8000,
    );
    // Keep the newest report per station.
    const byStation = new Map<string, AirportReport>();
    for (const rec of data) {
      const r = parseAirportJson(rec);
      if (!r) continue;
      const prev = byStation.get(r.station);
      if (!prev || r.timeS > prev.timeS) byStation.set(r.station, r);
    }
    return [...byStation.values()];
  } catch {
    return [];
  }
}
