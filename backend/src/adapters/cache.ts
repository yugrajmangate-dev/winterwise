/**
 * Small in-memory cache with time-to-live. In Lambda it lives as long as the
 * warm container, which is enough to make repeat plans and re-checks fast and
 * to go easy on the free data services.
 */
export class TtlCache<V> {
  private items = new Map<string, { v: V; until: number }>();
  constructor(
    private ttlMs: number,
    private max = 5000,
    private now: () => number = Date.now,
  ) {}

  get(key: string): V | undefined {
    const it = this.items.get(key);
    if (!it) return undefined;
    if (it.until < this.now()) {
      this.items.delete(key);
      return undefined;
    }
    return it.v;
  }

  set(key: string, v: V): void {
    if (this.items.size >= this.max) {
      // Drop the oldest entry (Map keeps insertion order).
      const first = this.items.keys().next().value;
      if (first !== undefined) this.items.delete(first);
    }
    this.items.set(key, { v, until: this.now() + this.ttlMs });
  }
}

/** Snap a coordinate to a 0.1° grid (about 11 km), close to the weather model's own grid. */
export const snap = (x: number) => Math.round(x * 10) / 10;

/**
 * Wrap a many-points fetcher so each point is cached by its grid cell.
 * Only the cells not in the cache are fetched, in one call.
 */
export function cachedByPoint<T>(
  fetchMany: (pts: { lat: number; lon: number }[]) => Promise<T[]>,
  cache: TtlCache<T>,
) {
  return async (pts: { lat: number; lon: number }[]): Promise<T[]> => {
    const keys = pts.map((p) => `${snap(p.lat)},${snap(p.lon)}`);
    const missing = [...new Set(keys.filter((k) => cache.get(k) === undefined))];
    if (missing.length) {
      const fetched = await fetchMany(missing.map((k) => {
        const [lat, lon] = k.split(',').map(Number);
        return { lat: lat!, lon: lon! };
      }));
      missing.forEach((k, i) => cache.set(k, fetched[i]!));
    }
    return keys.map((k) => cache.get(k)!);
  };
}
