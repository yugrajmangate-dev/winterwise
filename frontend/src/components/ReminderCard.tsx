import { useEffect, useRef, useState } from 'react';
import { recheckNow, saveTrip, stopEmails, type PlanResponse, type PublicTrip } from '../lib/api';
import { dayIst, timeIst } from '../lib/format';

interface Props {
  plan: PlanResponse;
  trip: PublicTrip | null;
  onSaved: (trip: PublicTrip) => void;
  onRechecked: (trip: PublicTrip, plan: PlanResponse, changed: boolean) => void;
}

/** "Re-check the evening before and email me", or, for a saved trip, its check history. */
export default function ReminderCard({ plan, trip, onSaved, onRechecked }: Props) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLElement>(null);

  // Arriving from the email's "Stop emails" link: bring this card into view.
  useEffect(() => {
    if (trip && window.location.hash === '#stop') box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [trip]);

  const stop = async () => {
    if (!trip) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await stopEmails(trip.id);
      onSaved(r.trip);
      setMsg('Done. We will not email you about this trip again.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not stop the emails.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await saveTrip(plan.from, plan.to, plan.result.planned.startS, email);
      onSaved(r.trip);
      window.history.replaceState(null, '', `?trip=${r.trip.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save the trip.');
    } finally {
      setBusy(false);
    }
  };

  const recheck = async () => {
    if (!trip) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await recheckNow(trip.id);
      onRechecked(r.trip, r.plan, r.changed);
      const sent = r.trip.stopped ? '' : ' We emailed you the latest answer.';
      setMsg((r.changed ? 'The advice changed.' : 'No big change.') + sent);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not check again.');
    } finally {
      setBusy(false);
    }
  };

  if (!trip) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold">Fog changes overnight</h3>
        <p className="mt-1 text-sm text-slate-600">
          We will check again at 8 PM the evening before and 2 hours before you start, and email you if the best time moves.
        </p>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="your@email.com"
            aria-label="Email for the re-check"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-900"
          />
          <button disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50">
            {busy ? 'Saving…' : 'Remind me'}
          </button>
        </form>
        {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      </section>
    );
  }

  return (
    <section ref={box} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
      <h3 className="font-semibold text-emerald-900">
        {trip.stopped ? 'Trip saved · emails stopped' : `Trip saved · reminders go to ${trip.email}`}
      </h3>
      {trip.stopped ? null : trip.rechecksAtS.length > 0 ? (
        <p className="mt-1 text-sm text-emerald-900">
          Automatic re-checks: {trip.rechecksAtS.map((t) => `${dayIst(t)}, ${timeIst(t)}`).join(' and ')}.
        </p>
      ) : (
        <p className="mt-1 text-sm text-emerald-900">The start is close, so no more automatic re-checks are planned.</p>
      )}
      <ol className="mt-3 space-y-1 text-sm text-slate-700">
        {trip.checks.map((c) => (
          <li key={c.checkedAtS}>
            Checked {dayIst(c.checkedAtS)}, {timeIst(c.checkedAtS)}: leave at <b>{timeIst(c.bestStartS)}</b>
            {' '}({c.plannedFogKm} km in fog at your planned time)
          </li>
        ))}
      </ol>
      <button
        onClick={() => void recheck()}
        disabled={busy}
        className="mt-3 rounded-lg border border-emerald-700 px-3 py-1.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
      >
        {busy ? 'Checking…' : 'Check again now'}
      </button>
      {!trip.stopped && (
        <button
          onClick={() => void stop()}
          disabled={busy}
          className="ml-2 mt-3 rounded-lg px-3 py-1.5 text-sm text-emerald-900 underline-offset-2 hover:underline disabled:opacity-50"
        >
          Stop emails for this trip
        </button>
      )}
      {msg && <p className="mt-2 text-sm text-emerald-900">{msg}</p>}
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
    </section>
  );
}
