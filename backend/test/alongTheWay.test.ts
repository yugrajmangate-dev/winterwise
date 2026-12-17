import { describe, expect, it } from 'vitest';
import { parseAir } from '../src/adapters/airQuality';
import { alongTheWay, hourAt, smogBand } from '../src/core/alongTheWay';
import type { RoutePoint } from '../src/core/geo';
import type { PointForecast } from '../src/core/planner';

const T0 = Date.UTC(2026, 11, 17, 23, 30) / 1000; // Dec 18 05:00 IST
// Delhi → Palwal → Mathura → Agra, one point each, 50 min apart.
const points: RoutePoint[] = [
  { lat: 28.61, lon: 77.21, km: 0, offsetS: 0 },
  { lat: 28.14, lon: 77.33, km: 60, offsetS: 3000 },
  { lat: 27.49, lon: 77.67, km: 145, offsetS: 6000 },
  { lat: 27.18, lon: 78.01, km: 202, offsetS: 9000 },
];
const fc = (temp: number): PointForecast => {
  const times = Array.from({ length: 24 }, (_, h) => T0 - 6 * 3600 + h * 3600);
  return { times, tempC: times.map(() => temp), dewPointC: times.map(() => 5), humidity: times.map((_, h) => 60 + h), windKmh: times.map(() => 4) };
};

describe('alongTheWay', () => {
  const stops = alongTheWay(points, [fc(8), fc(9), fc(10), fc(11)], [], 'Delhi', 'Agra', T0, T0 + 3 * 3600);
  it('lists start, towns on the way and the destination in order', () => {
    expect(stops.map((s) => s.name)).toEqual(['Delhi', 'Palwal', 'Mathura', 'Agra']);
    expect(stops[2]!.km).toBe(145);
  });
  it('keeps only the hours around the planning window', () => {
    for (const s of stops) for (const h of s.hours) expect(h.t).toBeGreaterThanOrEqual(T0 + s.offsetS - 3600);
  });
  it('hourAt picks the hour you pass the town for a given start', () => {
    const mathura = stops[2]!;
    expect(hourAt(mathura, T0)!.t).toBe(T0 + 7200); // 5:00 + 100 min → nearest whole hour 7:00
    expect(hourAt(mathura, T0)!.tempC).toBe(10);
    expect(hourAt(mathura, T0)!.pm25).toBeNull();
  });
  it('joins PM2.5 by time', () => {
    const air = points.map(() => ({ times: [T0 + 7200], pm25: [180.4] }));
    const s = alongTheWay(points, [fc(8), fc(9), fc(10), fc(11)], air, 'Delhi', 'Agra', T0, T0);
    expect(hourAt(s[2]!, T0)!.pm25).toBe(180);
  });
});

describe('air quality and smog bands', () => {
  it('parseAir handles one or many locations and rejects a count mismatch', () => {
    expect(parseAir({ hourly: { time: [1], pm2_5: [2] } }, 1)).toEqual([{ times: [1], pm25: [2] }]);
    expect(parseAir([{ hourly: { time: [1], pm2_5: [2] } }], 2)).toEqual([]);
  });
  it('bands follow the Indian PM2.5 scale', () => {
    expect(smogBand(null)).toBeNull();
    expect(smogBand(40)!.label).toBe('clean');
    expect(smogBand(75)!.label).toBe('moderate');
    expect(smogBand(180)!.label).toBe('poor');
    expect(smogBand(300)!.label).toBe('severe');
  });
});
