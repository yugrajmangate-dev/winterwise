import { describe, expect, it } from 'vitest';
import type { Route, RouteProvider } from '../src/adapters/route';
import type { PointForecast } from '../src/core/planner';
import { overlapShare, planTrip, type PlanDeps } from '../src/service/planTrip';

const T0 = Date.UTC(2026, 11, 19, 18, 30) / 1000; // Dec 20 00:00 IST
const line = (via: [number, number]): Route['line'] => [[77.21, 28.61], via, [78.01, 27.18]];

const main: Route = { line: line([77.6, 27.9]), distanceKm: 200, durationS: 9000, source: 'test' };
const alt: Route = { line: line([77.3, 27.6]), distanceKm: 230, durationS: 10000, source: 'test' };
const tooLong: Route = { line: line([76.5, 27.5]), distanceKm: 400, durationS: 18000, source: 'test' };

const routes: RouteProvider = {
  route: async () => main,
  routes: async () => [main, alt, tooLong],
};

/** Fog east of lon 77.5 in the early morning, clear elsewhere. */
const forecasts: PlanDeps['forecasts'] = async (points) =>
  points.map((p): PointForecast => {
    const times = Array.from({ length: 36 }, (_, h) => T0 + h * 3600);
    const foggy = (h: number) => p.lon > 77.5 && h >= 3 && h < 9;
    return {
      times,
      tempC: times.map(() => 9),
      dewPointC: times.map((_, h) => (foggy(h) ? 8.4 : 2)),
      humidity: times.map((_, h) => (foggy(h) ? 96 : 60)),
      windKmh: times.map((_, h) => (foggy(h) ? 2 : 12)),
    };
  });

const deps: PlanDeps = { routes, forecasts, airports: async () => [], now: () => T0 - 6 * 3600 };

describe('alternative routes', () => {
  it('plans each useful alternative with the same start and drops very long ones', async () => {
    const r = await planTrip(
      { from: { name: 'Delhi', lat: 28.61, lon: 77.21 }, to: { name: 'Agra', lat: 27.18, lon: 78.01 }, plannedStartS: T0 + 5 * 3600 },
      deps,
    );
    expect(r.alternatives).toHaveLength(1);
    const a = r.alternatives[0]!;
    expect(a.distanceKm).toBe(230);
    expect(a.planned.startS).toBe(T0 + 5 * 3600);
    expect(a.planned.highKm).toBeLessThan(r.result.planned.highKm);
    expect(a.line.length).toBeGreaterThan(1);
  });

  it('gives no alternatives when the provider has only one route', async () => {
    const r = await planTrip(
      { from: { name: 'Delhi', lat: 28.61, lon: 77.21 }, to: { name: 'Agra', lat: 27.18, lon: 78.01 }, plannedStartS: T0 + 5 * 3600 },
      { ...deps, routes: { route: async () => main } },
    );
    expect(r.alternatives).toEqual([]);
  });

  it('treats a road that follows the main one as the same road', () => {
    const dense = (via: [number, number]) => {
      const pts: [number, number][] = [];
      const ends: [number, number][] = [[77.21, 28.61], via, [78.01, 27.18]];
      for (let k = 0; k < 2; k++) for (let t = 0; t < 50; t++) {
        const a = ends[k]!, b = ends[k + 1]!;
        pts.push([a[0] + ((b[0] - a[0]) * t) / 50, a[1] + ((b[1] - a[1]) * t) / 50]);
      }
      return pts;
    };
    expect(overlapShare(dense([77.6, 27.9]), dense([77.6, 27.9]))).toBe(1);
    expect(overlapShare(dense([77.2, 27.5]), dense([77.6, 27.9]))).toBeLessThan(0.5);
  });
});
