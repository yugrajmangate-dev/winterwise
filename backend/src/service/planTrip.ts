/**
 * The whole "When should we leave?" flow: route -> points -> forecasts and
 * live airport reports -> plan -> answer. Outside services come in as
 * arguments so tests and the cloud build can swap them.
 */
import { templateAnswer, fogStretches, type Answer, type FogStretch } from '../core/explain';
import { alongTheWay, type AirSeries, type Stop } from '../core/alongTheWay';
import { sampleRoute, type LonLat, type RoutePoint } from '../core/geo';
import { latestPerStation, type AirportReport } from '../core/metar';
import { plan, type PlanResult, type PointForecast } from '../core/planner';
import { thinLine, type RouteProvider } from '../adapters/route';
import { fogTimeline, type TimelineHour } from '../core/timeline';

export interface Spot {
  name: string;
  lat: number;
  lon: number;
}

export interface PlanRequest {
  from: Spot;
  to: Spot;
  /** Planned start, UTC epoch seconds. */
  plannedStartS: number;
}

export interface PlanDeps {
  /** Hourly PM2.5 per point; optional (smog column is hidden without it). */
  air?: (points: { lat: number; lon: number }[]) => Promise<AirSeries[]>;
  routes: RouteProvider;
  forecasts: (points: { lat: number; lon: number }[]) => Promise<PointForecast[]>;
  airports: (box: { minLat: number; minLon: number; maxLat: number; maxLon: number }) => Promise<AirportReport[]>;
  /** Optional AI rewrite of the answer; must only use the facts given. */
  explain?: (facts: AnswerFacts, fallback: Answer) => Promise<Answer & { by: string }>;
  now: () => number;
}

export interface AnswerFacts {
  from: string;
  to: string;
  plannedStart: string;
  bestStart: string;
  planned: { highKm: number; mediumKm: number };
  best: { highKm: number; mediumKm: number };
  plannedStretches: FogStretch[];
  bestStretches: FogStretch[];
  confidence: string;
  confidenceReason: string;
}

export interface PlanResponse {
  from: Spot;
  to: Spot;
  route: { line: LonLat[]; distanceKm: number; durationS: number; source: string };
  points: RoutePoint[];
  result: PlanResult;
  plannedStretches: FogStretch[];
  bestStretches: FogStretch[];
  airports: AirportReport[];
  alongTheWay: Stop[];
  /** Route-wide fog by hour over the planning window (same score as the planner). */
  timeline: TimelineHour[];
  answer: Answer & { by: string };
  generatedAtS: number;
}

export class BadRequest extends Error {}

function isSpot(x: unknown): x is Spot {
  const s = x as Spot;
  return (
    !!s &&
    typeof s.name === 'string' &&
    Number.isFinite(s.lat) &&
    Number.isFinite(s.lon) &&
    Math.abs(s.lat) <= 90 &&
    Math.abs(s.lon) <= 180
  );
}

/** Check and normalise a request body. Throws BadRequest with a user-readable message. */
export function parsePlanRequest(body: unknown, nowS: number): PlanRequest {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object') throw new BadRequest('Send a JSON body with from, to and plannedStart.');
  if (!isSpot(b.from) || !isSpot(b.to)) throw new BadRequest('from and to need a name, lat and lon.');
  let start: number;
  if (typeof b.plannedStart === 'number') start = b.plannedStart;
  else if (typeof b.plannedStart === 'string') start = Date.parse(b.plannedStart) / 1000;
  else throw new BadRequest('plannedStart is missing.');
  if (!Number.isFinite(start)) throw new BadRequest('plannedStart is not a valid time.');
  if (start < nowS - 3600) throw new BadRequest('plannedStart is in the past.');
  if (start > nowS + 2.5 * 86400) throw new BadRequest('Fog forecasts only make sense up to about 2 days ahead.');
  return { from: b.from, to: b.to, plannedStartS: Math.round(start) };
}

export async function planTrip(req: PlanRequest, deps: PlanDeps): Promise<PlanResponse> {
  const nowS = deps.now();
  const route = await deps.routes.route(req.from, req.to);
  if (route.distanceKm > 1500) throw new BadRequest('That trip is too long for one plan; try a shorter leg.');
  const points = sampleRoute(route.line, route.durationS);

  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const box = {
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
    minLon: Math.min(...lons),
    maxLon: Math.max(...lons),
  };
  const [forecasts, airports, air] = await Promise.all([
    deps.forecasts(points),
    deps.airports(box),
    deps.air ? deps.air(points).catch(() => [] as AirSeries[]) : Promise.resolve([] as AirSeries[]),
  ]);

  const result = plan({ points, forecasts, plannedStartS: req.plannedStartS, nowS, airports });
  if (!result) throw new BadRequest('The forecast does not cover that whole trip yet. Try a start within the next 2 days.');

  const plannedStretches = fogStretches(result.plannedSegments, points);
  const bestStretches = fogStretches(result.bestSegments, points);
  const fallback = templateAnswer(result, points);
  let answer: Answer & { by: string } = { ...fallback, by: 'template' };
  if (deps.explain) {
    const facts: AnswerFacts = {
      from: req.from.name,
      to: req.to.name,
      plannedStart: new Date(result.planned.startS * 1000).toISOString(),
      bestStart: new Date(result.best.startS * 1000).toISOString(),
      planned: { highKm: result.planned.highKm, mediumKm: result.planned.mediumKm },
      best: { highKm: result.best.highKm, mediumKm: result.best.mediumKm },
      plannedStretches,
      bestStretches,
      confidence: result.confidence,
      confidenceReason: result.confidenceReason,
    };
    try {
      answer = await deps.explain(facts, fallback);
    } catch {
      answer = { ...fallback, by: 'template' };
    }
  }

  return {
    from: req.from,
    to: req.to,
    route: { line: thinLine(route.line), distanceKm: route.distanceKm, durationS: route.durationS, source: route.source },
    points,
    result,
    plannedStretches,
    bestStretches,
    airports: latestPerStation(airports),
    alongTheWay: alongTheWay(
      points,
      forecasts,
      air,
      req.from.name,
      req.to.name,
      result.options[0]?.startS ?? result.planned.startS,
      result.options[result.options.length - 1]?.startS ?? result.planned.startS,
    ),
    timeline: fogTimeline(
      points,
      forecasts,
      airports,
      result.options[0]?.startS ?? result.planned.startS,
      result.options[result.options.length - 1]?.arriveS ?? result.planned.arriveS,
    ),
    answer,
    generatedAtS: nowS,
  };
}
