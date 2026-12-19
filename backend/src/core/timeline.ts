/**
 * Fog timeline: how foggy the whole route is, hour by hour, over the
 * planning window. Uses the same score as the planner (RiskLookup), so the
 * timeline, the start options and the map always agree.
 */
import type { RoutePoint } from './geo';
import { foggyMornings, type AirportReport } from './metar';
import { RiskLookup, type PointForecast } from './planner';

export interface TimelineHour {
  /** Hour start, UTC epoch seconds. */
  t: number;
  /** Highest fog score on the route at this hour, 0–100. */
  worst: number;
  /** Share of route points at high risk, 0–1. */
  highShare: number;
  /** Share of route points at medium risk, 0–1. */
  mediumShare: number;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export function fogTimeline(
  points: RoutePoint[],
  forecasts: PointForecast[],
  airports: AirportReport[],
  fromS: number,
  toS: number,
): TimelineHour[] {
  const lookup = new RiskLookup(forecasts, points, foggyMornings(airports));
  const out: TimelineHour[] = [];
  // Follow the forecast's own hour grid (it may start on the half hour in UTC).
  const grid = forecasts[0]?.times[0] ?? 0;
  for (let t = grid + Math.floor((fromS - grid) / 3600) * 3600; t <= toS; t += 3600) {
    let worst = 0;
    let high = 0;
    let medium = 0;
    let n = 0;
    for (let p = 0; p < points.length; p++) {
      const r = lookup.at(p, t);
      if (!r) continue;
      n++;
      if (r.score > worst) worst = r.score;
      if (r.level === 'high') high++;
      else if (r.level === 'medium') medium++;
    }
    // Skip hours the forecast covers for less than half the route.
    if (n === 0 || n < points.length / 2) continue;
    out.push({ t, worst, highShare: round2(high / n), mediumShare: round2(medium / n) });
  }
  return out;
}
