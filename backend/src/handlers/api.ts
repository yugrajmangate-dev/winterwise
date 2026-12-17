/**
 * Lambda entry points behind API Gateway (HTTP API, payload v2).
 *   POST /plan          -> plan a trip
 *   GET  /places?q=Agra -> search places in India
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { bedrockExplainer } from '../adapters/bedrock';
import { searchPlaces } from '../adapters/geocode';
import { latestAirportReports } from '../adapters/airports';
import { UpstreamError } from '../adapters/http';
import { osrm } from '../adapters/route';
import { hourlyForecasts } from '../adapters/weather';
import { BadRequest, parsePlanRequest, planTrip, type PlanDeps } from '../service/planTrip';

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

export const defaultDeps = (): PlanDeps => ({
  routes: osrm,
  forecasts: (pts) => hourlyForecasts(pts),
  airports: (box) => latestAirportReports(box),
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
