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

export type PublicTrip = Omit<import('../../../backend/src/service/tripTypes').Trip, 'email'> & { email: string };

export function saveTrip(from: Spot, to: Spot, plannedStartS: number, email: string) {
  return call<{ trip: PublicTrip; plan: PlanResponse; emailStatus?: 'ok' | 'verification-sent' | 'verification-pending' }>('/trips', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, plannedStart: plannedStartS, email }),
  });
}

export function getTrip(id: string) {
  return call<{ trip: PublicTrip }>(`/trips/${encodeURIComponent(id)}`);
}

export function recheckNow(id: string) {
  return call<{ trip: PublicTrip; changed: boolean; plan: PlanResponse }>(`/trips/${encodeURIComponent(id)}/recheck`, {
    method: 'POST',
  });
}

export function stopEmails(id: string) {
  return call<{ trip: PublicTrip }>(`/trips/${encodeURIComponent(id)}/stop`, { method: 'POST' });
}

export function speakText(text: string, lang: 'hi' | 'en') {
  return call<{ audio: string; format: string }>('/speak', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, lang }),
  });
}

export type { AltRoute } from '../../../backend/src/service/planTrip';
export type { Report, ReportKind } from '../../../backend/src/service/reports';
type Report = import('../../../backend/src/service/reports').Report;

/** Drivers' reports from the last 6 hours inside a box around the route. */
export async function listReports(box: { minLat: number; minLon: number; maxLat: number; maxLon: number }) {
  const q = new URLSearchParams(Object.entries(box).map(([k, v]) => [k, v.toFixed(3)]));
  return (await call<{ reports: Report[] }>(`/reports?${q}`)).reports;
}

export async function sendReport(r: { lat: number; lon: number; kind: Report['kind']; note: string }) {
  return (
    await call<{ report: Report }>('/reports', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(r),
    })
  ).report;
}

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export async function askTrip(question: string, lang: 'en' | 'hi', context: string, history: ChatTurn[]) {
  const r = await call<{ reply: string }>('/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question, lang, context, history }),
  });
  return r.reply;
}
