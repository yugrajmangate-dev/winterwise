import { describe, expect, it } from 'vitest';
import { memoryStore, atExpression } from '../src/adapters/tripInfra';
import { tripsHandler } from '../src/handlers/api';
import { RateLimiter } from '../src/service/reports';
import { renderTripEmail, squeezeLevels } from '../src/service/email';
import type { LonLat } from '../src/core/geo';
import type { PointForecast } from '../src/core/planner';
import {
  adviceChanged, createTrip, publicTrip, recheckTimes, recheckTrip, stopTrip,
  type CheckSummary, type TripDeps,
} from '../src/service/trips';

const IST0 = Date.UTC(2026, 11, 17, 18, 30) / 1000; // Dec 18 00:00 IST
const ist = (h: number) => IST0 + h * 3600;

/** Fake world: straight 100 km road, foggy from 4 to 9 AM on the far half when `foggy` is true. */
function deps(nowS: number, foggy = { v: true }) {
  const scheduled: { id: string; atS: number; label: string }[] = [];
  const mails: { to: string; subject: string; html?: string; headers?: Record<string, string> }[] = [];
  const line: LonLat[] = [
    [77.2, 28.6],
    [77.6, 27.8],
  ];
  const d: TripDeps = {
    routes: { route: async () => ({ line, distanceKm: 100, durationS: 5400, source: 'test' }) },
    forecasts: async (pts) =>
      pts.map((_, p): PointForecast => {
        const times = Array.from({ length: 48 }, (_, h) => ist(-12) + h * 3600);
        const fog = (t: number) => foggy.v && p >= pts.length / 2 && ((t - IST0) / 3600 + 48) % 24 >= 4 && ((t - IST0) / 3600 + 48) % 24 < 9;
        return {
          times,
          tempC: times.map(() => 9),
          dewPointC: times.map((t) => (fog(t) ? 8.5 : 1)),
          humidity: times.map((t) => (fog(t) ? 96 : 55)),
          windKmh: times.map((t) => (fog(t) ? 2 : 12)),
        };
      }),
    airports: async () => [],
    now: () => nowS,
    store: memoryStore(),
    scheduler: { scheduleRecheck: async (id, atS, label) => void scheduled.push({ id, atS, label }) },
    mailer: { send: async (to, subject, _t, html, headers) => void mails.push({ to, subject, html, headers }) },
    appUrl: 'https://example.test',
  };
  return { d, scheduled, mails };
}

const body = (extra: object = {}) => ({
  from: { name: 'Delhi', lat: 28.6, lon: 77.2 },
  to: { name: 'Mathura', lat: 27.8, lon: 77.6 },
  plannedStart: new Date(ist(5) * 1000).toISOString(),
  email: 'family@example.com',
  ...extra,
});

describe('recheckTimes', () => {
  it('evening before at 8 PM IST and 2 hours before', () => {
    const t = recheckTimes(ist(5), ist(-14)); // asked at 10 AM the day before
    expect(t.map((x) => x.label)).toEqual(['evening', 'before']);
    expect(t[0]!.atS).toBe(ist(-4));
    expect(t[1]!.atS).toBe(ist(3));
  });
  it('skips times that are already past', () => {
    expect(recheckTimes(ist(5), ist(-2)).map((x) => x.label)).toEqual(['before']);
    expect(recheckTimes(ist(5), ist(4))).toEqual([]);
  });
});

describe('adviceChanged', () => {
  const base: CheckSummary = { checkedAtS: 0, bestStartS: ist(9), plannedHighKm: 50, plannedFogKm: 50, bestFogKm: 0, confidence: 'medium', answerEn: '', answerHi: '' };
  it('small moves are not a change', () => {
    expect(adviceChanged(base, { ...base, bestStartS: ist(9.25), plannedHighKm: 60 })).toBe(false);
  });
  it('a 30-minute shift, a big fog change or fog appearing at the best time are changes', () => {
    expect(adviceChanged(base, { ...base, bestStartS: ist(9.5) })).toBe(true);
    expect(adviceChanged(base, { ...base, plannedHighKm: 20 })).toBe(true);
    expect(adviceChanged(base, { ...base, bestFogKm: 10 })).toBe(true);
  });
});

describe('createTrip and recheckTrip', () => {
  it('saves the trip, schedules two re-checks and does not email yet', async () => {
    const { d, scheduled, mails } = deps(ist(-14));
    const { trip, plan } = await createTrip(body(), d);
    expect(trip.checks).toHaveLength(1);
    expect(plan.result.best.startS).toBeGreaterThan(ist(5));
    expect(scheduled.map((s) => s.label)).toEqual(['evening', 'before']);
    expect(mails).toHaveLength(0);
    expect(await d.store.get(trip.id)).not.toBeNull();
  });

  it('asks an unconfirmed address to confirm once and reports it', async () => {
    const { d } = deps(ist(-14));
    const asked: string[] = [];
    d.mailer = { ...d.mailer, ensureRecipient: async (e) => (asked.push(e), 'verification-sent') };
    const r = await createTrip(body(), d);
    expect(asked).toEqual(['family@example.com']);
    expect(r.emailStatus).toBe('verification-sent');
  });

  it('a mail failure does not fail the re-check', async () => {
    const { d } = deps(ist(-14));
    const { trip } = await createTrip(body(), d);
    d.mailer = { send: async () => { throw new Error('Email address is not verified'); } };
    const r = await recheckTrip(trip.id, d);
    expect(r.trip.checks).toHaveLength(2);
  });

  it('rejects a bad email', async () => {
    const { d } = deps(ist(-14));
    await expect(createTrip(body({ email: 'nope' }), d)).rejects.toThrow(/valid email/);
  });

  it('re-check emails the fresh answer and flags a change when the fog clears', async () => {
    const foggy = { v: true };
    const { d, mails } = deps(ist(-14), foggy);
    const { trip } = await createTrip(body(), d);
    foggy.v = false; // the evening forecast drops the fog
    const r = await recheckTrip(trip.id, d);
    expect(r.changed).toBe(true);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.subject).toMatch(/^Fog update: now leave at/);
    expect(r.trip.checks).toHaveLength(2);
  });

  it('re-check says "still" when nothing changed', async () => {
    const { d, mails } = deps(ist(-14));
    const { trip } = await createTrip(body(), d);
    await recheckTrip(trip.id, d);
    expect(mails[0]!.subject).toMatch(/^Still best: leave at/);
  });

  it('stopped trips are re-checked but not emailed', async () => {
    const { d, mails } = deps(ist(-14));
    const { trip } = await createTrip(body(), d);
    await stopTrip(trip.id, d);
    await recheckTrip(trip.id, d);
    expect(mails).toHaveLength(0);
    expect((await d.store.get(trip.id))!.stopped).toBe(true);
  });

  it('the email carries both fog strips', async () => {
    const { d, mails } = deps(ist(-14));
    const { trip } = await createTrip(body(), d);
    await recheckTrip(trip.id, d);
    expect(mails[0]!.html).toContain('#dc2626'); // planned start has high-risk stretches
    expect(mails[0]!.html).toContain('Leave at');
  });

  it('public view hides the email', async () => {
    const { d } = deps(ist(-14));
    const { trip } = await createTrip(body(), d);
    expect(publicTrip(trip).email).toBe('f…@example.com');
  });
});

describe('email and schedule helpers', () => {
  it('escapes names in the html', () => {
    const trip = { id: 'x', plannedStartS: ist(5), from: { name: '<b>', lat: 0, lon: 0 }, to: { name: 'Agra', lat: 0, lon: 0 } } as never;
    const check = { checkedAtS: ist(-4), bestStartS: ist(9), plannedFogKm: 5, bestFogKm: 0, answerEn: 'a', answerHi: 'b' } as CheckSummary;
    const m = renderTripEmail(trip, check, null, false, 'https://x.test');
    expect(m.html).not.toContain('<b> →');
    expect(m.html).toContain('&lt;b&gt; →');
  });
  it('adds one-click unsubscribe headers only when the API url is known', () => {
    const trip = { id: 't-1', plannedStartS: ist(5), from: { name: 'Delhi', lat: 0, lon: 0 }, to: { name: 'Agra', lat: 0, lon: 0 } } as never;
    const check = { checkedAtS: ist(-4), bestStartS: ist(9), plannedFogKm: 5, bestFogKm: 0, answerEn: 'a', answerHi: 'b' } as CheckSummary;
    expect(renderTripEmail(trip, check, null, false, 'https://x.test').headers).toEqual({});
    const h = renderTripEmail(trip, check, null, false, 'https://x.test', 'https://api.test/').headers;
    expect(h['List-Unsubscribe']).toBe('<https://api.test/trips/t-1/stop>');
    expect(h['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });
  it('squeezes long fog strips keeping the worst level', () => {
    expect(squeezeLevels('LLLH', 2)).toBe('LH');
    expect(squeezeLevels('LMLL', 2)).toBe('ML');
    expect(squeezeLevels('LH', 30)).toBe('LH');
  });
  it('at() expression in UTC without milliseconds', () => {
    expect(atExpression(Date.UTC(2026, 11, 17, 14, 30) / 1000)).toBe('at(2026-12-17T14:30:00)');
  });
});

describe('trip creation limit', () => {
  it('stops one address after the limit and sends it no more email', async () => {
    const { d, mails } = deps(ist(-14));
    const limiter = new RateLimiter(1, 3600);
    const ev = (sourceIp: string) =>
      ({
        rawPath: '/trips',
        requestContext: { http: { method: 'POST', sourceIp } },
        body: JSON.stringify(body()),
      }) as unknown as Parameters<typeof tripsHandler>[0];

    expect((await tripsHandler(ev('203.0.113.1'), d, limiter)).statusCode).toBe(201);
    const sent = mails.length;
    expect((await tripsHandler(ev('203.0.113.1'), d, limiter)).statusCode).toBe(429);
    expect(mails.length).toBe(sent);
    expect((await tripsHandler(ev('203.0.113.2'), d, limiter)).statusCode).toBe(201);
  });
});
