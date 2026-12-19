import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../src/core/geo';
import type { PointForecast } from '../src/core/planner';
import { fogTimeline } from '../src/core/timeline';

const points: RoutePoint[] = Array.from({ length: 5 }, (_, i) => ({ lat: 28 - i * 0.1, lon: 77, km: i * 10, offsetS: i * 600 }));
const T0 = Date.UTC(2026, 11, 16, 18, 30) / 1000; // Dec 17 00:00 IST
const HOURS = 24;

/** Fog on the last 3 points between IST 04:00 and 08:00, clear otherwise. */
const forecasts: PointForecast[] = points.map((_, p) => {
  const times = Array.from({ length: HOURS }, (_, h) => T0 + h * 3600);
  const foggy = (h: number) => p >= 2 && h >= 4 && h < 8;
  return {
    times,
    tempC: times.map(() => 9),
    dewPointC: times.map((_, h) => (foggy(h) ? 8.2 : 2)),
    humidity: times.map((_, h) => (foggy(h) ? 95 : 60)),
    windKmh: times.map((_, h) => (foggy(h) ? 2 : 12)),
  };
});

describe('fogTimeline', () => {
  it('gives one entry per hour with the share of foggy route points', () => {
    const tl = fogTimeline(points, forecasts, [], T0 + 2 * 3600, T0 + 10 * 3600);
    expect(tl.map((h) => h.t)).toEqual(Array.from({ length: 9 }, (_, i) => T0 + (2 + i) * 3600));
    const at = (h: number) => tl.find((x) => x.t === T0 + h * 3600)!;
    expect(at(5).highShare).toBe(0.6);
    expect(at(5).worst).toBeGreaterThanOrEqual(65);
    expect(at(10).highShare).toBe(0);
    expect(at(10).worst).toBeLessThan(45);
  });

  it('skips hours the forecast does not cover', () => {
    const tl = fogTimeline(points, forecasts, [], T0 + 20 * 3600, T0 + 30 * 3600);
    expect(tl.every((h) => h.t < T0 + HOURS * 3600)).toBe(true);
    expect(tl).toHaveLength(4);
  });
});
