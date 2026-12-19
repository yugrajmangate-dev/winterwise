/**
 * Road reports from drivers: "thick fog here", "accident", "road blocked".
 * They are short-lived (6 hours), anonymous, and only a point, a kind and an
 * optional short note. Validation and rate limiting live here; storage comes
 * in as an argument.
 */
import { BadRequest } from './planTrip';

export type ReportKind = 'fog' | 'accident' | 'blocked';
export const REPORT_KINDS: ReportKind[] = ['fog', 'accident', 'blocked'];

export interface Report {
  id: string;
  lat: number;
  lon: number;
  kind: ReportKind;
  note: string;
  createdAtS: number;
  /** DynamoDB time-to-live. */
  expiresAtS: number;
}

export interface Box {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

export interface ReportStore {
  put(r: Report): Promise<void>;
  /** Reports created after `sinceS` inside the box. */
  recent(box: Box, sinceS: number): Promise<Report[]>;
}

export const REPORT_TTL_S = 6 * 3600;
export const MAX_NOTE = 80;

/** Roughly India, so a typo cannot drop a report in the sea on the other side of the world. */
const INDIA = { minLat: 6, maxLat: 37.5, minLon: 68, maxLon: 98 };

/** Keep a note to plain short text: no control characters or angle brackets. */
export function cleanNote(note: unknown): string {
  if (note == null) return '';
  if (typeof note !== 'string') throw new BadRequest('note must be text.');
  const s = note.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > MAX_NOTE) throw new BadRequest(`Keep the note under ${MAX_NOTE} characters.`);
  return s;
}

export function parseReport(body: unknown, nowS: number, id: string): Report {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object') throw new BadRequest('Send a JSON body with lat, lon and kind.');
  const lat = Number(b.lat);
  const lon = Number(b.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new BadRequest('lat and lon must be numbers.');
  if (lat < INDIA.minLat || lat > INDIA.maxLat || lon < INDIA.minLon || lon > INDIA.maxLon) {
    throw new BadRequest('Reports are for roads in India.');
  }
  if (!REPORT_KINDS.includes(b.kind as ReportKind)) throw new BadRequest('kind must be fog, accident or blocked.');
  return {
    id,
    lat: Math.round(lat * 1e4) / 1e4,
    lon: Math.round(lon * 1e4) / 1e4,
    kind: b.kind as ReportKind,
    note: cleanNote(b.note),
    createdAtS: nowS,
    expiresAtS: nowS + REPORT_TTL_S,
  };
}

export function parseBox(q: Record<string, string | undefined>): Box {
  const box = {
    minLat: Number(q.minLat),
    minLon: Number(q.minLon),
    maxLat: Number(q.maxLat),
    maxLon: Number(q.maxLon),
  };
  if (!Object.values(box).every(Number.isFinite)) throw new BadRequest('Give minLat, minLon, maxLat and maxLon.');
  if (box.maxLat < box.minLat || box.maxLon < box.minLon) throw new BadRequest('The box is upside down.');
  if (box.maxLat - box.minLat > 15 || box.maxLon - box.minLon > 15) throw new BadRequest('That area is too big.');
  return box;
}

export const inBox = (r: { lat: number; lon: number }, b: Box) =>
  r.lat >= b.minLat && r.lat <= b.maxLat && r.lon >= b.minLon && r.lon <= b.maxLon;

/** At most `max` actions per key in a sliding window. Per Lambda instance: a speed bump, not a wall. */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private max: number,
    private windowS: number,
  ) {}

  allow(key: string, nowS: number): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => t > nowS - this.windowS);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(nowS);
    this.hits.set(key, recent);
    return true;
  }
}

export function memoryReportStore(): ReportStore {
  const all: Report[] = [];
  return {
    async put(r) {
      all.push({ ...r });
    },
    async recent(box, sinceS) {
      return all.filter((r) => r.createdAtS > sinceS && inBox(r, box)).map((r) => ({ ...r }));
    },
  };
}
