import { describe, expect, it } from 'vitest';
import { haversineKm, sampleRoute, type LonLat } from '../src/core/geo';
import { floorToMinutes, formatIst, formatIstHindi, istHour } from '../src/core/time';
import { nearestTown } from '../src/core/towns';

describe('haversineKm', () => {
  it('Delhi to Agra is about 180 km in a straight line', () => {
    const d = haversineKm(28.61, 77.21, 27.18, 78.01);
    expect(d).toBeGreaterThan(170);
    expect(d).toBeLessThan(185);
  });
});

describe('sampleRoute', () => {
  const line: LonLat[] = [
    [77.21, 28.61],
    [77.67, 27.49],
    [78.01, 27.18],
  ];
  it('includes start and end and spreads time by distance', () => {
    const pts = sampleRoute(line, 9000, 15);
    expect(pts[0]).toMatchObject({ km: 0, offsetS: 0 });
    const last = pts[pts.length - 1]!;
    expect(last.offsetS).toBeCloseTo(9000);
    expect(last.lat).toBeCloseTo(27.18);
    for (let i = 1; i < pts.length; i++) {
      expect(pts[i]!.km).toBeGreaterThan(pts[i - 1]!.km);
      expect(pts[i]!.km - pts[i - 1]!.km).toBeLessThanOrEqual(15.01 + 15 * 0.3);
    }
  });
  it('caps the number of points on long routes', () => {
    const long: LonLat[] = [
      [74.87, 31.63],
      [85.14, 25.59],
    ];
    expect(sampleRoute(long, 60000, 5, 20).length).toBeLessThanOrEqual(20);
  });
  it('handles empty and single-point lines', () => {
    expect(sampleRoute([], 100)).toEqual([]);
    expect(sampleRoute([[77, 28]], 100)).toHaveLength(1);
  });
});

describe('India time helpers', () => {
  // 2026-12-17 00:30 UTC = 06:00 IST
  const t = Date.UTC(2026, 11, 17, 0, 30) / 1000;
  it('istHour and formatIst', () => {
    expect(istHour(t)).toBe(6);
    expect(formatIst(t)).toBe('6:00 AM');
    expect(formatIst(t + 7 * 3600)).toBe('1:00 PM');
    expect(formatIst(t + 18 * 3600)).toBe('12:00 AM');
  });
  it('formatIstHindi', () => {
    expect(formatIstHindi(t)).toBe('सुबह 6:00');
    expect(formatIstHindi(t + 12 * 3600)).toBe('शाम 6:00');
  });
  it('floorToMinutes', () => {
    expect(floorToMinutes(t + 17 * 60, 30)).toBe(t);
  });
});

describe('nearestTown', () => {
  it('finds Mathura near the expressway', () => {
    expect(nearestTown(27.5, 77.68)?.name).toBe('Mathura');
  });
  it('returns null far from any town', () => {
    expect(nearestTown(20, 70)).toBeNull();
  });
});
