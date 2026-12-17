/**
 * Departure planner: for each possible start time, work out when the car
 * passes each point of the route, look up the fog risk there at that hour,
 * and add up the kilometres driven in high and medium risk. Recommend the
 * start time with the least fog driving, preferring times close to the plan.
 */
import { fogRisk, type FogRisk } from './fogRisk';
import { haversineKm, type RoutePoint } from './geo';
import { foggyMornings, istDay, latestPerStation, shortAirportName, type AirportReport, type StationMornings } from './metar';
import { istHour } from './time';

/** Hourly forecast for one route point, arrays aligned with `times` (UTC epoch seconds, hour start). */
export interface PointForecast {
  times: number[];
  tempC: number[];
  dewPointC: number[];
  humidity: number[];
  windKmh: number[];
  visibilityM?: (number | null)[];
  weatherCode?: (number | null)[];
}

export interface SegmentRisk extends FogRisk {
  fromKm: number;
  toKm: number;
  /** When the car is in the middle of this stretch, UTC epoch seconds. */
  timeS: number;
  /** Set when a live airport report changed the forecast level. */
  live?: string;
}

export interface StartOption {
  startS: number;
  arriveS: number;
  highKm: number;
  mediumKm: number;
  lowKm: number;
  /** Lower is better. */
  cost: number;
  /** Risk per stretch of road for this start, one letter each: L, M or H. */
  levels: string;
}

export interface PlanInput {
  points: RoutePoint[];
  forecasts: PointForecast[];
  plannedStartS: number;
  /** "Now", used to drop start times in the past and to judge live reports. */
  nowS: number;
  /** Airport reports from the last ~36 hours (several per station is fine). */
  airports?: AirportReport[];
  /** Options to compare, relative to the planned start. Defaults: 2 h before to 8 h after. */
  windowBeforeS?: number;
  windowAfterS?: number;
  stepS?: number;
}

export type Confidence = 'low' | 'medium' | 'high';

export interface PlanResult {
  planned: StartOption;
  best: StartOption;
  options: StartOption[];
  plannedSegments: SegmentRisk[];
  bestSegments: SegmentRisk[];
  confidence: Confidence;
  confidenceReason: string;
}

/** Each hour away from the planned start "costs" as much as this many km of medium-risk fog. */
const SHIFT_COST_PER_HOUR = 2;
const HIGH_WEIGHT = 3;
const LIVE_RADIUS_KM = 40;
const LIVE_WINDOW_S = 90 * 60;

function hourIndex(f: PointForecast, t: number): number | null {
  const first = f.times[0];
  if (first === undefined) return null;
  const i = Math.floor((t - first) / 3600);
  if (i < 0 || i >= f.times.length) return null;
  return i;
}

const PERSISTENCE_RADIUS_KM = 60;

export class RiskLookup {
  private cache = new Map<string, FogRisk | null>();
  constructor(
    private forecasts: PointForecast[],
    private points: RoutePoint[] = [],
    private stations: StationMornings[] = [],
  ) {}

  /** Did the airport nearest to point `p` see fog on the morning before time `t`? null if unknown. */
  fogPreviousMorning(p: number, t: number): boolean | null {
    const pt = this.points[p];
    if (!pt || this.stations.length === 0) return null;
    const prevDay = istDay(t - 86400);
    let best: { d: number; v: boolean } | null = null;
    for (const s of this.stations) {
      const v = s.mornings.get(prevDay);
      if (v === undefined) continue;
      const d = haversineKm(pt.lat, pt.lon, s.lat, s.lon);
      if (d <= PERSISTENCE_RADIUS_KM && (!best || d < best.d)) best = { d, v };
    }
    return best ? best.v : null;
  }

  /** Fog risk at route point `p` at time `t`, or null if the forecast does not cover that hour. */
  at(p: number, t: number): FogRisk | null {
    const f = this.forecasts[p];
    if (!f) return null;
    const i = hourIndex(f, t);
    if (i === null) return null;
    const key = `${p}:${i}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const r = fogRisk({
      tempC: f.tempC[i]!,
      dewPointC: f.dewPointC[i]!,
      humidity: f.humidity[i]!,
      windKmh: f.windKmh[i]!,
      localHour: istHour(f.times[i]!),
      modelVisibilityM: f.visibilityM?.[i] ?? null,
      weatherCode: f.weatherCode?.[i] ?? null,
      fogPreviousMorning: this.fogPreviousMorning(p, f.times[i]!),
    });
    this.cache.set(key, r);
    return r;
  }
}

/** Apply a live airport report near the point, if it is recent enough for time `t`. */
function applyLive(
  risk: FogRisk,
  point: RoutePoint,
  t: number,
  nowS: number,
  airports: AirportReport[],
): { risk: FogRisk; live?: string } {
  if (t - nowS > LIVE_WINDOW_S) return { risk };
  let nearest: AirportReport | null = null;
  let nearestKm = Infinity;
  for (const a of latestPerStation(airports)) {
    if (Math.abs(a.timeS - nowS) > LIVE_WINDOW_S) continue;
    const d = haversineKm(point.lat, point.lon, a.lat, a.lon);
    if (d <= LIVE_RADIUS_KM && d < nearestKm) {
      nearest = a;
      nearestKm = d;
    }
  }
  if (!nearest || nearest.visibilityM === null) return { risk };
  const name = shortAirportName(nearest.name);
  if (nearest.fog || nearest.visibilityM < 1000) {
    const note = `${name} airport reports ${nearest.visibilityM} m visibility now`;
    return {
      risk: { level: 'high', score: Math.max(risk.score, 80), reasons: [note, ...risk.reasons] },
      live: note,
    };
  }
  if (nearest.visibilityM >= 3000 && risk.level === 'high') {
    const note = `${name} airport reports clear air (${nearest.visibilityM} m) now`;
    return { risk: { level: 'medium', score: Math.min(risk.score, 64), reasons: [note, ...risk.reasons] }, live: note };
  }
  return { risk };
}

/** Risk for every stretch of road when starting at `startS`. Null if the forecast does not cover the trip. */
export function segmentsFor(
  input: PlanInput,
  lookup: RiskLookup,
  startS: number,
): SegmentRisk[] | null {
  const { points, nowS, airports = [] } = input;
  const out: SegmentRisk[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const t = startS + (a.offsetS + b.offsetS) / 2;
    const ra = lookup.at(i, t);
    const rb = lookup.at(i + 1, t);
    if (!ra || !rb) return null;
    // Conservative: the stretch takes the worse of its two ends.
    const worseEnd = rb.score > ra.score ? i + 1 : i;
    const worse = worseEnd === i ? ra : rb;
    const { risk, live } = applyLive(worse, points[worseEnd]!, t, nowS, airports);
    out.push({ ...risk, fromKm: a.km, toKm: b.km, timeS: t, ...(live ? { live } : {}) });
  }
  return out;
}

function summarise(startS: number, plannedStartS: number, segs: SegmentRisk[], durationS: number): StartOption {
  let highKm = 0;
  let mediumKm = 0;
  let lowKm = 0;
  for (const s of segs) {
    const len = s.toKm - s.fromKm;
    if (s.level === 'high') highKm += len;
    else if (s.level === 'medium') mediumKm += len;
    else lowKm += len;
  }
  const shiftH = Math.abs(startS - plannedStartS) / 3600;
  const levels = segs.map((s) => (s.level === 'high' ? 'H' : s.level === 'medium' ? 'M' : 'L')).join('');
  return {
    startS,
    levels,
    arriveS: startS + durationS,
    highKm: Math.round(highKm),
    mediumKm: Math.round(mediumKm),
    lowKm: Math.round(lowKm),
    cost: highKm * HIGH_WEIGHT + mediumKm + shiftH * SHIFT_COST_PER_HOUR,
  };
}

function confidenceFor(input: PlanInput, bestSegs: SegmentRisk[]): {
  confidence: Confidence;
  reason: string;
} {
  // Judge by the planned start: that is the trip the family is deciding about.
  const leadH = (input.plannedStartS - input.nowS) / 3600;
  if (bestSegs.some((s) => s.live)) {
    return { confidence: 'high', reason: 'live airport reports near the route back up the forecast' };
  }
  if (leadH <= 30) {
    return {
      confidence: 'medium',
      reason: 'fog forecasts for the next 30 hours are useful but can be wrong by a few hours or a few km',
    };
  }
  return { confidence: 'low', reason: 'fog is hard to forecast more than a day ahead; check again the evening before' };
}

export function plan(input: PlanInput): PlanResult | null {
  const { points, plannedStartS, nowS } = input;
  if (points.length < 2) return null;
  const durationS = points[points.length - 1]!.offsetS;
  const lookup = new RiskLookup(input.forecasts, points, foggyMornings(input.airports ?? []));
  const before = input.windowBeforeS ?? 2 * 3600;
  const after = input.windowAfterS ?? 8 * 3600;
  const step = input.stepS ?? 30 * 60;

  const plannedSegments = segmentsFor(input, lookup, plannedStartS);
  if (!plannedSegments) return null;
  const planned = summarise(plannedStartS, plannedStartS, plannedSegments, durationS);

  const options: StartOption[] = [];
  const segsByStart = new Map<number, SegmentRisk[]>();
  const earliest = Math.max(plannedStartS - before, Math.ceil(nowS / step) * step);
  for (let s = plannedStartS - Math.floor(before / step) * step; s <= plannedStartS + after; s += step) {
    if (s < earliest && s !== plannedStartS) continue;
    const segs = s === plannedStartS ? plannedSegments : segmentsFor(input, lookup, s);
    if (!segs) continue;
    segsByStart.set(s, segs);
    options.push(s === plannedStartS ? planned : summarise(s, plannedStartS, segs, durationS));
  }

  let best = planned;
  for (const o of options) {
    const better =
      o.cost < best.cost - 1e-9 ||
      (Math.abs(o.cost - best.cost) <= 1e-9 &&
        Math.abs(o.startS - plannedStartS) < Math.abs(best.startS - plannedStartS));
    if (better) best = o;
  }
  const bestSegments = segsByStart.get(best.startS) ?? plannedSegments;
  const { confidence, reason } = confidenceFor(input, bestSegments);

  return {
    planned,
    best,
    options,
    plannedSegments,
    bestSegments,
    confidence,
    confidenceReason: reason,
  };
}
