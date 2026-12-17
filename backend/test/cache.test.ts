import { describe, expect, it } from 'vitest';
import { cachedByPoint, snap, TtlCache } from '../src/adapters/cache';

describe('TtlCache', () => {
  it('expires entries after the ttl', () => {
    let t = 0;
    const c = new TtlCache<number>(1000, 10, () => t);
    c.set('a', 1);
    expect(c.get('a')).toBe(1);
    t = 1001;
    expect(c.get('a')).toBeUndefined();
  });
  it('drops the oldest entry when full', () => {
    const c = new TtlCache<number>(1000, 2);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    expect(c.get('a')).toBeUndefined();
    expect(c.get('c')).toBe(3);
  });
});

describe('cachedByPoint', () => {
  it('fetches only cells it has not seen, once per cell', async () => {
    const calls: number[] = [];
    const f = cachedByPoint(
      async (pts) => {
        calls.push(pts.length);
        return pts.map((p) => `${p.lat}|${p.lon}`);
      },
      new TtlCache<string>(60000),
    );
    const a = await f([{ lat: 28.61, lon: 77.21 }, { lat: 28.64, lon: 77.19 }, { lat: 27.18, lon: 78.01 }]);
    expect(a).toEqual(['28.6|77.2', '28.6|77.2', '27.2|78']);
    expect(calls).toEqual([2]); // two distinct cells
    await f([{ lat: 28.6, lon: 77.2 }, { lat: 26.85, lon: 80.95 }]);
    expect(calls).toEqual([2, 1]); // only Lucknow is new
  });
  it('snap rounds to 0.1 degree', () => {
    expect(snap(27.18)).toBe(27.2);
    expect(snap(-0.04)).toBe(-0);
  });
});
