import { describe, expect, it } from 'vitest';
import { parseAmazonRoute, withFallback } from '../src/adapters/amazonRoutes';
import type { RouteProvider } from '../src/adapters/route';

describe('parseAmazonRoute', () => {
  it('joins legs, drops repeated join points, reads the summary', () => {
    const r = parseAmazonRoute({
      Routes: [
        {
          Summary: { Distance: 202000, Duration: 9000 },
          Legs: [
            { Geometry: { LineString: [[77.2, 28.6], [77.5, 28.0]] } },
            { Geometry: { LineString: [[77.5, 28.0], [78.0, 27.2]] } },
          ],
        },
      ],
    } as never);
    expect(r.line).toEqual([[77.2, 28.6], [77.5, 28.0], [78.0, 27.2]]);
    expect(r.distanceKm).toBe(202);
    expect(r.durationS).toBe(9000);
    expect(r.source).toMatch(/Amazon Location/);
  });

  it('falls back to leg summaries when the route summary is missing', () => {
    const r = parseAmazonRoute({
      Routes: [
        {
          Legs: [
            {
              Geometry: { LineString: [[77.2, 28.6], [78.0, 27.2]] },
              VehicleLegDetails: { Summary: { Overview: { Distance: 1000, Duration: 60 } } },
            },
          ],
        },
      ],
    } as never);
    expect(r.distanceKm).toBe(1);
    expect(r.durationS).toBe(60);
  });

  it('rejects an empty response', () => {
    expect(() => parseAmazonRoute({ Routes: [] } as never)).toThrow(/no route/);
  });
});

describe('withFallback', () => {
  const ok = (source: string): RouteProvider => ({
    route: async () => ({ line: [[0, 0], [1, 1]], distanceKm: 1, durationS: 60, source }),
  });
  const bad: RouteProvider = { route: async () => { throw new Error('down'); } };
  it('uses the primary when it works', async () => {
    expect((await withFallback(ok('a'), ok('b')).route({ lat: 0, lon: 0 }, { lat: 1, lon: 1 })).source).toBe('a');
  });
  it('uses the fallback when the primary fails, and reports it', async () => {
    const seen: unknown[] = [];
    const r = await withFallback(bad, ok('b'), (e) => seen.push(e)).route({ lat: 0, lon: 0 }, { lat: 1, lon: 1 });
    expect(r.source).toBe('b');
    expect(seen).toHaveLength(1);
  });
});
