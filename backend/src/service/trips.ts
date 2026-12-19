/**
 * Saved trips: plan now, then re-check automatically the evening before and
 * two hours before the start, and email the family the fresh answer.
 */
import { randomUUID } from 'node:crypto';
import { renderTripEmail } from './email';
import { BadRequest, parsePlanRequest, planTrip, type PlanDeps, type PlanResponse } from './planTrip';
import type { CheckSummary, Trip } from './tripTypes';

export type { CheckSummary, Trip } from './tripTypes';

export interface TripStore {
  put(t: Trip): Promise<void>;
  get(id: string): Promise<Trip | null>;
}

export interface Scheduler {
  /** Ask for `recheck(tripId)` to run at `atS`. */
  scheduleRecheck(tripId: string, atS: number, label: string): Promise<void>;
}

/** Can we email this address right now? */
export type EmailStatus = 'ok' | 'verification-sent' | 'verification-pending';

export interface Mailer {
  send(to: string, subject: string, text: string, html: string, headers?: Record<string, string>): Promise<void>;
  /**
   * Make sure mail to this address can be delivered. While the sender account may only
   * mail confirmed addresses, this asks the address owner to confirm once.
   */
  ensureRecipient?(email: string): Promise<EmailStatus>;
}

export interface TripDeps extends PlanDeps {
  store: TripStore;
  scheduler: Scheduler;
  mailer: Mailer;
  /** Base URL of the web app, for links in emails. */
  appUrl: string;
  /** Base URL of the API, for the one-click unsubscribe header. Optional. */
  apiUrl?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_LEAD_S = 10 * 60;

function summarise(p: PlanResponse, nowS: number): CheckSummary {
  const { planned, best, confidence } = p.result;
  return {
    checkedAtS: nowS,
    bestStartS: best.startS,
    plannedHighKm: planned.highKm,
    plannedFogKm: planned.highKm + planned.mediumKm,
    bestFogKm: best.highKm + best.mediumKm,
    confidence,
    answerEn: p.answer.en,
    answerHi: p.answer.hi,
    plannedLevels: planned.levels,
    bestLevels: best.levels,
    plannedStartS: planned.startS,
    bestHighKm: best.highKm,
    distanceKm: Math.round(p.route.distanceKm),
  };
}

/** The evening before (8 PM India time on the previous day) and 2 hours before the start. */
export function recheckTimes(plannedStartS: number, nowS: number): { atS: number; label: string }[] {
  const ist = 5.5 * 3600;
  const startDayMidnightIst = Math.floor((plannedStartS + ist) / 86400) * 86400 - ist;
  const eveningBefore = startDayMidnightIst - 4 * 3600; // 20:00 IST the day before
  const twoHoursBefore = plannedStartS - 2 * 3600;
  const out: { atS: number; label: string }[] = [];
  if (eveningBefore > nowS + MIN_LEAD_S && eveningBefore < twoHoursBefore - 3600) out.push({ atS: eveningBefore, label: 'evening' });
  if (twoHoursBefore > nowS + MIN_LEAD_S) out.push({ atS: twoHoursBefore, label: 'before' });
  return out;
}

/** Did the advice change enough to tell the family? */
export function adviceChanged(prev: CheckSummary, next: CheckSummary): boolean {
  return (
    Math.abs(prev.bestStartS - next.bestStartS) >= 30 * 60 ||
    Math.abs(prev.plannedHighKm - next.plannedHighKm) >= 20 ||
    (prev.bestFogKm === 0) !== (next.bestFogKm === 0)
  );
}

export async function createTrip(
  body: unknown,
  deps: TripDeps,
): Promise<{ trip: Trip; plan: PlanResponse; emailStatus: EmailStatus }> {
  const nowS = deps.now();
  const req = parsePlanRequest(body, nowS);
  const email = String((body as { email?: unknown }).email ?? '').trim();
  if (!EMAIL_RE.test(email) || email.length > 200) throw new BadRequest('Please give a valid email address for the reminder.');

  const plan = await planTrip(req, deps);
  const times = recheckTimes(req.plannedStartS, nowS);
  const trip: Trip = {
    id: randomUUID(),
    from: req.from,
    to: req.to,
    plannedStartS: req.plannedStartS,
    email,
    createdAtS: nowS,
    rechecksAtS: times.map((t) => t.atS),
    checks: [summarise(plan, nowS)],
    expiresAtS: req.plannedStartS + 2 * 86400,
  };
  await deps.store.put(trip);
  for (const t of times) await deps.scheduler.scheduleRecheck(trip.id, t.atS, t.label);
  let emailStatus: EmailStatus = 'ok';
  try {
    emailStatus = (await deps.mailer.ensureRecipient?.(email)) ?? 'ok';
  } catch (e) {
    console.error('ensureRecipient failed', e);
  }
  return { trip, plan, emailStatus };
}

/** Public view of a trip: never send the email address back. */
export function publicTrip(t: Trip) {
  const { email: _email, ...rest } = t;
  return { ...rest, email: t.email.replace(/^(.).*(@.*)$/, '$1…$2') };
}

export async function recheckTrip(id: string, deps: TripDeps): Promise<{ trip: Trip; changed: boolean; plan: PlanResponse }> {
  const trip = await deps.store.get(id);
  if (!trip) throw new BadRequest('Trip not found.');
  const nowS = deps.now();
  const plan = await planTrip({ from: trip.from, to: trip.to, plannedStartS: trip.plannedStartS }, deps);
  const check = summarise(plan, nowS);
  const prev = trip.checks[trip.checks.length - 1];
  const changed = prev ? adviceChanged(prev, check) : true;
  trip.checks = [...trip.checks, check].slice(-10);
  await deps.store.put(trip);
  if (!trip.stopped) {
    const mail = renderTripEmail(trip, check, prev ?? null, changed, deps.appUrl, deps.apiUrl);
    try {
      await deps.mailer.send(trip.email, mail.subject, mail.text, mail.html, mail.headers);
    } catch (e) {
      // An unconfirmed address must not make the scheduler retry the whole re-check.
      console.error(JSON.stringify({ tripId: trip.id, mailError: (e as Error).name, message: (e as Error).message }));
    }
  }
  return { trip, changed, plan };
}

/** Stop all further emails for a trip (one-click unsubscribe). */
export async function stopTrip(id: string, deps: Pick<TripDeps, 'store'>): Promise<Trip | null> {
  const trip = await deps.store.get(id);
  if (!trip) return null;
  if (!trip.stopped) {
    trip.stopped = true;
    await deps.store.put(trip);
  }
  return trip;
}
