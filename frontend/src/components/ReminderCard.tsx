import { useEffect, useRef, useState } from 'react';
import { recheckNow, saveTrip, stopEmails, type PlanResponse, type PublicTrip } from '../lib/api';
import { dayIst, timeIst } from '../lib/format';
import type { Lang } from '../lib/storage';
import { IconBell, IconCheck, IconRefresh } from './Icons';

interface Props {
  plan: PlanResponse;
  trip: PublicTrip | null;
  onSaved: (trip: PublicTrip) => void;
  onRechecked: (trip: PublicTrip, plan: PlanResponse, changed: boolean) => void;
  lang?: Lang;
}

/** "Re-check the evening before and email me", or, for a saved trip, its check history. */
export default function ReminderCard({ plan, trip, onSaved, onRechecked, lang = 'en' }: Props) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLElement>(null);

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
      setMsg(lang === 'hi' ? 'इस यात्रा के लिए ईमेल बंद कर दिए गए हैं।' : 'Done. We will not email you about this trip again.');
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
      const hi = lang === 'hi';
      if (r.emailStatus === 'verification-sent' || r.emailStatus === 'verification-pending') {
        setMsg(
          hi
            ? `एक बार पुष्टि ज़रूरी है: Amazon Web Services की ओर से ${email} पर "Email Address Verification Request" ईमेल आया है। उसमें दिए लिंक पर क्लिक करें, तभी कोहरे के अपडेट आपको मिलेंगे। (स्पैम फ़ोल्डर भी देखें।)`
            : `One step left: Amazon Web Services sent "Email Address Verification Request" to ${email}. Click the link in it once so our fog updates can reach you (check spam too).`,
        );
      } else {
        setMsg(hi ? 'यात्रा सहेजी गई। कोहरे के अपडेट इसी ईमेल पर आएँगे।' : 'Trip saved. Fog updates will come to this email.');
      }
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
      const sent = r.trip.stopped ? '' : lang === 'hi' ? ' ताज़ा सलाह ईमेल कर दी गई है।' : ' We emailed you the latest answer.';
      setMsg((r.changed ? (lang === 'hi' ? 'सलाह बदल गई है।' : 'The advice changed.') : lang === 'hi' ? 'कोई बड़ा बदलाव नहीं।' : 'No big change.') + sent);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not check again.');
    } finally {
      setBusy(false);
    }
  };

  if (!trip) {
    return (
      <section className="ww-card rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/25">
            <IconBell className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              {lang === 'hi' ? 'रात भर में कोहरा बदल सकता है' : 'Fog changes overnight'}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {lang === 'hi'
                ? 'हम पिछली शाम 8 बजे और निकलने से 2 घंटे पहले फिर जाँचेंगे और बदलाव होने पर ईमेल करेंगे।'
                : 'We re-check at 8 PM the evening before and 2 hours before departure, and email you if the best start time moves.'}
            </p>
          </div>
        </div>
        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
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
            className="min-w-0 flex-1 rounded-xl border border-slate-400/20 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
          />
          <button
            disabled={busy}
            className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {busy ? (lang === 'hi' ? 'सहेजा जा रहा है…' : 'Saving…') : lang === 'hi' ? 'याद दिलाएँ' : 'Remind me'}
          </button>
        </form>
        {err && <p className="mt-2 text-xs text-red-300">{err}</p>}
      </section>
    );
  }

  return (
    <section ref={box} className="ww-card rounded-2xl border border-emerald-500/25 p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30">
          <IconCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-emerald-200 break-words">
            {trip.stopped
              ? lang === 'hi'
                ? 'यात्रा सहेजी गई · ईमेल बंद हैं'
                : 'Trip saved · emails stopped'
              : lang === 'hi'
                ? `यात्रा सहेजी गई · रिमाइंडर: ${trip.email}`
                : `Trip saved · reminders to ${trip.email}`}
          </h3>
          {trip.stopped ? null : trip.rechecksAtS.length > 0 ? (
            <p className="mt-1 text-xs text-slate-300">
              {lang === 'hi' ? 'स्वचालित री-चेक: ' : 'Automatic re-checks: '}
              {trip.rechecksAtS.map((t) => `${dayIst(t)}, ${timeIst(t)}`).join(' · ')}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-400">
              {lang === 'hi'
                ? 'प्रस्थान का समय पास है, इसलिए और स्वचालित री-चेक निर्धारित नहीं हैं।'
                : 'Departure is close, so no further automatic re-checks are scheduled.'}
            </p>
          )}
        </div>
      </div>

      {/* Check History Timeline */}
      {trip.checks.length > 0 && (
        <ol className="mt-4 space-y-2 border-l border-emerald-400/25 pl-4">
          {trip.checks.map((c, idx) => {
            const prev = idx > 0 ? trip.checks[idx - 1] : null;
            const delta = prev ? c.plannedFogKm - prev.plannedFogKm : null;
            return (
              <li key={c.checkedAtS} className="relative text-xs text-slate-300">
                <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#0a1426]" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-400">
                    {dayIst(c.checkedAtS)}, {timeIst(c.checkedAtS)}
                  </span>
                  <span className="font-semibold text-white">
                    {lang === 'hi' ? 'सर्वोत्तम' : 'Best'}: {timeIst(c.bestStartS)}
                  </span>
                  <span className="rounded-md bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-200 tabular-nums">
                    {c.plannedFogKm} km {lang === 'hi' ? 'कोहरा' : 'fog'}
                  </span>
                  {delta !== null && delta !== 0 && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                        delta < 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                      }`}
                    >
                      {delta < 0 ? `${delta} km` : `+${delta} km`}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => void recheck()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
        >
          <IconRefresh className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
          {busy ? (lang === 'hi' ? 'जाँचा जा रहा है…' : 'Checking…') : lang === 'hi' ? 'अभी फिर से जाँचें' : 'Check again now'}
        </button>
        {!trip.stopped && (
          <button
            onClick={() => void stop()}
            disabled={busy}
            className="rounded-xl px-3 py-2 text-xs text-slate-400 transition hover:text-red-300 disabled:opacity-50 cursor-pointer"
          >
            {lang === 'hi' ? 'ईमेल बंद करें' : 'Stop emails for this trip'}
          </button>
        )}
      </div>
      {msg && <p className="mt-2.5 text-xs text-emerald-300">{msg}</p>}
      {err && <p className="mt-2.5 text-xs text-red-300">{err}</p>}
    </section>
  );
}
