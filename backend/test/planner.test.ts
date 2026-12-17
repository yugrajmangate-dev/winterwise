import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../src/core/geo';
import type { AirportReport } from '../src/core/metar';
import { plan, type PointForecast, type SegmentRisk } from '../src/core/planner';
import { templateAnswer, fogStretches } from '../src/core/explain';

// A 150 km straight route along the Yamuna Expressway area, 10 points, 2.5 h.
const points: RoutePoint[] = Array.from({ length: 11 }, (_, i) => ({
  lat: 28.4 - i * 0.12,
  lon: 77.5 + i * 0.02,
  km: i * 15,
  offsetS: i * 900,
}));

// Forecast starts 2026-12-16 18:30 UTC (= Dec 17 00:00 IST), 36 hours.
const T0 = Date.UTC(2026, 11, 16, 18, 30) / 1000;
const HOURS = 36;
const IST = (h: number) => T0 + h * 3600; // h hours after Dec 17 00:00 IST

/** Fog (gap 0.8 °C, calm, humid) on points >= fogFrom between IST hours [startH, endH). Clear otherwise. */
function forecasts(fogFrom: number, startH: number, endH: number): PointForecast[] {
  return points.map((_, p) => {
    const times = Array.from({ length: HOURS }, (_, h) => T0 + h * 3600);
    const foggy = (h: number) => p >= fogFrom && h % 24 >= startH && h % 24 < endH;
    return {
      times,
      tempC: times.map(() => 9),
      dewPointC: times.map((_, h) => (foggy(h) ? 8.2 : 2)),
      humidity: times.map((_, h) => (foggy(h) ? 95 : 60)),
      windKmh: times.map((_, h) => (foggy(h) ? 2 : 12)),
    };
  });
}

const nowS = IST(-6); // the evening before

describe('plan', () => {
  it('moves the start later when fog sits on the route in the early morning', () => {
    const r = plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(5), nowS })!;
    expect(r.planned.highKm).toBeGreaterThan(0);
    expect(r.best.highKm).toBe(0);
    expect(r.best.startS).toBeGreaterThan(r.planned.startS);
    expect(r.planned.levels).toMatch(/^L{4}H{6}$/); // the stretch into the fog takes its worse end
    expect(r.best.levels).not.toMatch(/H/);
    for (const o of r.options) expect(o.levels).toHaveLength(points.length - 1);
    // Should not drift far beyond the end of the fog.
    expect(r.best.startS).toBeLessThanOrEqual(IST(9));
  });

  it('keeps the planned time when there is no fog', () => {
    const r = plan({ points, forecasts: forecasts(99, 4, 9), plannedStartS: IST(6), nowS })!;
    expect(r.best.startS).toBe(r.planned.startS);
    expect(r.planned.highKm + r.planned.mediumKm).toBe(0);
  });

  it('may suggest leaving earlier to get ahead of the fog', () => {
    // Fog on the far half from 7 AM to 1 PM; planned 7 AM; leaving at 4 AM arrives at 6:30, before it forms.
    const r = plan({
      points, forecasts: forecasts(5, 7, 13), plannedStartS: IST(7), nowS, windowBeforeS: 3 * 3600,
    })!;
    expect(r.best.startS).toBeLessThan(r.planned.startS);
    expect(r.best.highKm).toBe(0);
  });

  it('does not offer start times in the past', () => {
    const r = plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(5), nowS: IST(4.2) })!;
    expect(Math.min(...r.options.map((o) => o.startS))).toBeGreaterThanOrEqual(IST(4.5));
  });

  it('returns null when the forecast does not cover the trip', () => {
    expect(plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(40), nowS })).toBeNull();
  });

  it('a live airport fog report near the route raises risk for the next hour', () => {
    const airport: AirportReport = {
      station: 'VIAG', name: 'Agra, UP, IN', lat: points[0]!.lat, lon: points[0]!.lon,
      timeS: IST(2), visibilityM: 400, fog: true, weather: 'FG', raw: '',
    };
    const r = plan({
      points, forecasts: forecasts(99, 4, 9), plannedStartS: IST(2) + 600, nowS: IST(2), airports: [airport],
    })!;
    expect(r.plannedSegments[0]!.level).toBe('high');
    expect(r.plannedSegments[0]!.live).toMatch(/Agra airport reports 400 m/);
    // Live fog only covers the next 90 minutes, so the best start moves past it.
    expect(r.best.startS).toBeGreaterThan(r.planned.startS);
  });

  it('confidence is high when the recommended trip itself is backed by live reports', () => {
    const airport: AirportReport = {
      station: 'VIAG', name: 'Agra, UP, IN', lat: points[0]!.lat, lon: points[0]!.lon,
      timeS: IST(2), visibilityM: 8000, fog: false, weather: '', raw: '',
    };
    const r = plan({
      points, forecasts: forecasts(0, 0, 24), plannedStartS: IST(2) + 600, nowS: IST(2), airports: [airport],
      windowAfterS: 0,
    })!;
    expect(r.plannedSegments[0]!.live).toMatch(/clear air/);
    expect(r.confidence).toBe('high');
  });

  it('confidence is medium within a day and low further out', () => {
    const r1 = plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(5), nowS })!;
    expect(r1.confidence).toBe('medium');
    // Tomorrow 5 AM asked at 9 AM today (20 h ahead) is still medium.
    const r3 = plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(29), nowS: IST(9) })!;
    expect(r3.confidence).toBe('medium');
    const r2 = plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(28), nowS: IST(-6) })!;
    expect(r2.confidence).toBe('low');
  });
});

describe('fog-spell hint', () => {
  it('a foggy previous morning at a nearby airport raises the next morning', () => {
    // Borderline humid morning everywhere (medium-ish), no live window (asked the evening before).
    const borderline: PointForecast[] = points.map(() => {
      const times = Array.from({ length: HOURS }, (_, h) => T0 + h * 3600);
      return { times, tempC: times.map(() => 9), dewPointC: times.map(() => 6.8), humidity: times.map(() => 86), windKmh: times.map(() => 5) };
    });
    const prevMorning = IST(-24 + 6); // 06:00 IST the day before the trip
    const report = (vis: number): AirportReport => ({
      station: 'VIDP', name: 'Delhi', lat: points[3]!.lat, lon: points[3]!.lon, timeS: prevMorning, visibilityM: vis,
      fog: vis < 1000, weather: '', raw: '',
    });
    const withFog = plan({ points, forecasts: borderline, plannedStartS: IST(6), nowS: IST(-6), airports: [report(300)], windowAfterS: 0, windowBeforeS: 0 })!;
    const clear = plan({ points, forecasts: borderline, plannedStartS: IST(6), nowS: IST(-6), airports: [report(6000)], windowAfterS: 0, windowBeforeS: 0 })!;
    expect(withFog.planned.highKm).toBeGreaterThan(clear.planned.highKm);
    expect(withFog.plannedSegments[3]!.reasons.join(' ')).toMatch(/previous morning/);
  });
});

describe('explanation', () => {
  it('names the change of time in both languages', () => {
    const r = plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(5), nowS })!;
    const a = templateAnswer(r, points);
    expect(a.en).toMatch(/^Leave at .* instead of 5:00 AM\./);
    expect(a.hi).toMatch(/सुबह 5:00 की जगह/);
    expect(a.en).toMatch(/Confidence: medium/);
  });

  it('says the plan is fine when there is no fog', () => {
    const r = plan({ points, forecasts: forecasts(99, 4, 9), plannedStartS: IST(6), nowS })!;
    expect(templateAnswer(r, points).en).toMatch(/looks fine/);
  });

  it('keeps high and medium stretches apart', () => {
    const segs: SegmentRisk[] = [
      { fromKm: 0, toKm: 15, level: 'medium', score: 50, reasons: [], timeS: 0 },
      { fromKm: 15, toKm: 30, level: 'high', score: 70, reasons: [], timeS: 1 },
      { fromKm: 30, toKm: 45, level: 'high', score: 70, reasons: [], timeS: 2 },
      { fromKm: 45, toKm: 60, level: 'low', score: 10, reasons: [], timeS: 3 },
    ];
    const st = fogStretches(segs, points);
    expect(st.map((x) => [x.level, x.fromKm, x.toKm])).toEqual([
      ['medium', 0, 15],
      ['high', 15, 45],
    ]);
  });

  it('merges neighbouring foggy stretches', () => {
    const r = plan({ points, forecasts: forecasts(5, 4, 9), plannedStartS: IST(5), nowS })!;
    const st = fogStretches(r.plannedSegments, points);
    expect(st.length).toBe(1);
    expect(st[0]!.level).toBe('high');
  });

  it('never claims the road is safe', () => {
    for (const [from, s, e, start] of [[5, 4, 9, 5], [99, 4, 9, 6], [0, 0, 24, 6]] as const) {
      const r = plan({ points, forecasts: forecasts(from, s, e), plannedStartS: IST(start), nowS })!;
      expect(templateAnswer(r, points).en.toLowerCase()).not.toMatch(/\bsafe\b/);
    }
  });
});
