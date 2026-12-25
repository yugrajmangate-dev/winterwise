/**
 * Lambda entry points behind API Gateway (HTTP API, payload v2).
 *   POST /plan          -> plan a trip
 *   GET  /places?q=Agra -> search places in India
 *   POST /reports, GET /reports?minLat=..  -> drivers' fog/hazard reports
 *   POST /chat          -> trip assistant (Gemini)
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { amazonLocationRoutes, withFallback } from '../adapters/amazonRoutes';
import { bedrockExplainer } from '../adapters/bedrock';
import { parseSpeakRequest, pollySpeaker, type Speaker } from '../adapters/polly';
import { cachedByPoint, TtlCache } from '../adapters/cache';
import { hourlyAir, type PointAir } from '../adapters/airQuality';
import {
  dynamoReportStore, dynamoStore, eventBridgeScheduler, logMailer, logScheduler, memoryStore, sesMailer,
} from '../adapters/tripInfra';
import { searchPlaces } from '../adapters/geocode';
import { latestAirportReports } from '../adapters/airports';
import { UpstreamError } from '../adapters/http';
import { osrm } from '../adapters/route';
import { hourlyForecasts } from '../adapters/weather';
import type { PointForecast } from '../core/planner';
import { BadRequest, parsePlanRequest, planTrip, type PlanDeps } from '../service/planTrip';
import {
  memoryReportStore, parseBox, parseReport, RateLimiter, REPORT_TTL_S, type ReportStore,
} from '../service/reports';
import { answerChat, parseChatRequest, type ChatModel } from '../service/chat';
import { geminiModel } from '../adapters/gemini';
import { createTrip, publicTrip, recheckTrip, stopTrip, type TripDeps } from '../service/trips';

const CORS = {
  'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN ?? '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

function json(statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
    body: JSON.stringify(body),
  };
}

const BEDROCK_MODEL_ID = process.env.BEDROCK_MODEL_ID;
const explain = BEDROCK_MODEL_ID ? bedrockExplainer(BEDROCK_MODEL_ID) : undefined;

// Forecasts change once an hour at most; airport reports every 30 minutes.
const forecastCache = cachedByPoint((pts) => hourlyForecasts(pts), new TtlCache<PointForecast>(30 * 60 * 1000));
const airportCache = new TtlCache<Awaited<ReturnType<typeof latestAirportReports>>>(10 * 60 * 1000, 200);
async function cachedAirports(box: Parameters<typeof latestAirportReports>[0]) {
  // Round the box outwards to half a degree so nearby routes share one call.
  const b = {
    minLat: Math.floor(box.minLat * 2) / 2,
    minLon: Math.floor(box.minLon * 2) / 2,
    maxLat: Math.ceil(box.maxLat * 2) / 2,
    maxLon: Math.ceil(box.maxLon * 2) / 2,
  };
  const key = `${b.minLat},${b.minLon},${b.maxLat},${b.maxLon}`;
  const hit = airportCache.get(key);
  if (hit) return hit;
  const r = await latestAirportReports(b);
  if (r.length) airportCache.set(key, r);
  return r;
}

const routes =
  process.env.ROUTE_PROVIDER === 'amazon'
    ? withFallback(amazonLocationRoutes(), osrm, (e) => console.warn('Amazon Location failed, using OSRM:', String(e)))
    : osrm;

const airCache = cachedByPoint((pts) => hourlyAir(pts), new TtlCache<PointAir>(60 * 60 * 1000));

export const defaultDeps = (): PlanDeps => ({
  air: airCache,
  routes,
  forecasts: forecastCache,
  airports: cachedAirports,
  ...(explain ? { explain } : {}),
  now: () => Math.floor(Date.now() / 1000),
});

function errorResponse(e: unknown): APIGatewayProxyStructuredResultV2 {
  if (e instanceof BadRequest) return json(400, { error: e.message });
  if (e instanceof UpstreamError) {
    console.error('upstream', e.source, e.message);
    return json(502, { error: `Could not reach the ${e.source} service. Please try again in a minute.` });
  }
  console.error(e);
  return json(500, { error: 'Something went wrong on our side.' });
}

export async function planHandler(
  event: APIGatewayProxyEventV2,
  deps: PlanDeps = defaultDeps(),
): Promise<APIGatewayProxyStructuredResultV2> {
  if (event.requestContext?.http?.method === 'OPTIONS') return json(204, '');
  try {
    let body: unknown;
    try {
      const raw = event.isBase64Encoded && event.body ? Buffer.from(event.body, 'base64').toString() : event.body;
      body = raw ? JSON.parse(raw) : null;
    } catch {
      throw new BadRequest('Body is not valid JSON.');
    }
    const req = parsePlanRequest(body, deps.now());
    return json(200, await planTrip(req, deps));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function placesHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  try {
    const q = event.queryStringParameters?.q ?? '';
    return json(200, { places: await searchPlaces(q) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Lambda entry points. Lambda passes (event, context): keep the context away from the deps argument. */
export const plan = (event: APIGatewayProxyEventV2) => planHandler(event);
export const places = (event: APIGatewayProxyEventV2) => placesHandler(event);

// ---- Saved trips ----------------------------------------------------------

const env = process.env;
const store = env.TRIPS_TABLE ? dynamoStore(env.TRIPS_TABLE, env.DYNAMODB_ENDPOINT || undefined) : memoryStore();
const scheduler =
  env.RECHECK_FUNCTION_ARN && env.SCHEDULER_ROLE_ARN
    ? eventBridgeScheduler(env.RECHECK_FUNCTION_ARN, env.SCHEDULER_ROLE_ARN)
    : logScheduler();
const mailer = env.SENDER_EMAIL ? sesMailer(env.SENDER_EMAIL) : logMailer();

export const tripDeps = (): TripDeps => ({
  ...defaultDeps(),
  store,
  scheduler,
  mailer,
  appUrl: env.APP_URL ?? 'http://localhost:5173',
  apiUrl: env.API_URL || undefined,
});

/** A manual "check again now" is allowed once every 10 minutes per trip (it sends an email). */
const MANUAL_GAP_S = 10 * 60;

/** 10 new trips per address per hour: each one can send emails. */
const tripLimiter = new RateLimiter(10, 3600);

function parseBody(event: APIGatewayProxyEventV2): unknown {
  try {
    const raw = event.isBase64Encoded && event.body ? Buffer.from(event.body, 'base64').toString() : event.body;
    return raw ? JSON.parse(raw) : null;
  } catch {
    throw new BadRequest('Body is not valid JSON.');
  }
}

export async function tripsHandler(
  event: APIGatewayProxyEventV2,
  deps: TripDeps = tripDeps(),
  limiter: RateLimiter = tripLimiter,
): Promise<APIGatewayProxyStructuredResultV2> {
  const method = event.requestContext?.http?.method ?? 'GET';
  const path = event.rawPath ?? '';
  const id = event.pathParameters?.id ?? path.match(/^\/trips\/([\w-]+)/)?.[1];
  try {
    if (method === 'POST' && !id) {
      const ip = event.requestContext?.http?.sourceIp ?? 'unknown';
      if (!limiter.allow(ip, deps.now())) return json(429, { error: 'Too many trips from here. Try again in an hour.' });
      const { trip, plan, emailStatus } = await createTrip(parseBody(event), deps);
      return json(201, { trip: publicTrip(trip), plan, emailStatus });
    }
    if (!id || !/^[\w-]{8,64}$/.test(id)) throw new BadRequest('Trip id is missing or malformed.');
    if (method === 'GET') {
      const trip = await deps.store.get(id);
      if (!trip) return json(404, { error: 'Trip not found.' });
      return json(200, { trip: publicTrip(trip) });
    }
    if (method === 'POST' && path.endsWith('/stop')) {
      // One-click unsubscribe (RFC 8058): mail apps POST here; the web app's "stop" button does too.
      const trip = await stopTrip(id, deps);
      if (!trip) return json(404, { error: 'Trip not found.' });
      return json(200, { trip: publicTrip(trip) });
    }
    if (method === 'POST' && path.endsWith('/recheck')) {
      const trip = await deps.store.get(id);
      if (!trip) return json(404, { error: 'Trip not found.' });
      const last = trip.checks[trip.checks.length - 1];
      if (last && deps.now() - last.checkedAtS < MANUAL_GAP_S) {
        throw new BadRequest('This trip was checked a few minutes ago. Try again in 10 minutes.');
      }
      const r = await recheckTrip(id, deps);
      return json(200, { trip: publicTrip(r.trip), changed: r.changed, plan: r.plan });
    }
    return json(404, { error: 'not found' });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Target of EventBridge Scheduler: { "tripId": "..." }. */
export async function recheckHandler(event: { tripId?: string }) {
  if (!event?.tripId) throw new Error('tripId missing');
  const r = await recheckTrip(event.tripId, tripDeps());
  console.log(JSON.stringify({ tripId: event.tripId, changed: r.changed, best: r.plan.result.best.startS }));
  return { changed: r.changed };
}

export const trips = (event: APIGatewayProxyEventV2) => tripsHandler(event);
export const recheck = (event: { tripId?: string }) => recheckHandler(event);

// ---- Read aloud (Amazon Polly) -------------------------------------------

let speaker: Speaker | null = null;

export async function speakHandler(
  event: APIGatewayProxyEventV2,
  speak: Speaker = (speaker ??= pollySpeaker()),
): Promise<APIGatewayProxyStructuredResultV2> {
  try {
    const req = parseSpeakRequest(parseBody(event));
    return json(200, { audio: await speak(req), format: 'mp3' });
  } catch (e) {
    return errorResponse(e);
  }
}

export const speak = (event: APIGatewayProxyEventV2) => speakHandler(event);

// ---- Drivers' road reports -----------------------------------------------

const reportStore: ReportStore = env.TRIPS_TABLE
  ? dynamoReportStore(env.TRIPS_TABLE, env.DYNAMODB_ENDPOINT || undefined)
  : memoryReportStore();
/** 5 reports per address per hour. */
const reportLimiter = new RateLimiter(5, 3600);

export async function reportsHandler(
  event: APIGatewayProxyEventV2,
  deps: { store: ReportStore; limiter: RateLimiter; now: () => number; newId: () => string } = {
    store: reportStore,
    limiter: reportLimiter,
    now: () => Math.floor(Date.now() / 1000),
    newId: () => crypto.randomUUID(),
  },
): Promise<APIGatewayProxyStructuredResultV2> {
  const method = event.requestContext?.http?.method ?? 'GET';
  const nowS = deps.now();
  try {
    if (method === 'POST') {
      const report = parseReport(parseBody(event), nowS, deps.newId());
      const ip = event.requestContext?.http?.sourceIp ?? 'unknown';
      if (!deps.limiter.allow(ip, nowS)) return json(429, { error: 'Too many reports from here. Try again in an hour.' });
      await deps.store.put(report);
      return json(201, { report });
    }
    const box = parseBox(event.queryStringParameters ?? {});
    return json(200, { reports: await deps.store.recent(box, nowS - REPORT_TTL_S) });
  } catch (e) {
    return errorResponse(e);
  }
}

export const reports = (event: APIGatewayProxyEventV2) => reportsHandler(event);

// ---- Trip chat (Gemini) ----

const GEMINI_KEY = env.GEMINI_API_KEY;
const chatModel = GEMINI_KEY ? geminiModel(GEMINI_KEY, env.GEMINI_MODEL || 'gemini-3.5-flash-lite') : undefined;
/** 20 questions per address per hour keeps the free key inside its quota. */
const chatLimiter = new RateLimiter(20, 3600);

export async function chatHandler(
  event: APIGatewayProxyEventV2,
  deps: { model?: ChatModel; limiter: RateLimiter; now: () => number } = {
    model: chatModel,
    limiter: chatLimiter,
    now: () => Math.floor(Date.now() / 1000),
  },
): Promise<APIGatewayProxyStructuredResultV2> {
  if (event.requestContext?.http?.method === 'OPTIONS') return json(204, '');
  try {
    if (!deps.model) return json(503, { error: 'The assistant is not set up yet.' });
    const req = parseChatRequest(parseBody(event));
    const ip = event.requestContext?.http?.sourceIp ?? 'unknown';
    if (!deps.limiter.allow(ip, deps.now())) return json(429, { error: 'Too many questions. Try again in an hour.' });
    return json(200, { reply: await answerChat(req, deps.model) });
  } catch (e) {
    return errorResponse(e);
  }
}

export const chat = (event: APIGatewayProxyEventV2) => chatHandler(event);
