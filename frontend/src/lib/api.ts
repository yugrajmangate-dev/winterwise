import type { PlanResponse, Spot } from '../../../backend/src/service/planTrip';
import type { Place } from '../../../backend/src/adapters/geocode';

export type { PlanResponse, Spot, Place };
export type { StartOption } from '../../../backend/src/core/planner';
export type { AirportReport } from '../../../backend/src/core/metar';

/** Base URL of the API. In development Vite forwards /api to the local server. */
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error('The server sent an unexpected reply. Please try again.');
  }
  if (!res.ok) {
    const msg = (data as { error?: string })?.error;
    throw new Error(msg ?? `Request failed (${res.status}).`);
  }
  return data as T;
}

export function planTrip(from: Spot, to: Spot, plannedStart: Date): Promise<PlanResponse> {
  return call<PlanResponse>('/plan', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, plannedStart: plannedStart.toISOString() }),
  });
}

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const r = await call<{ places: Place[] }>(`/places?q=${encodeURIComponent(q)}`, { signal });
  return r.places;
}
