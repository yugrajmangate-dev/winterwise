import { useState } from 'react';
import type { AirportReport, PlanResponse } from '../lib/api';
import { dayIst, timeIst } from '../lib/format';
import type { Lang } from '../lib/storage';
import { IconMap, IconPlane } from './Icons';

interface Props {
  plan: PlanResponse | null;
  lang: Lang;
  onInspectAirport: (station: string) => void;
  onGoPlanner: () => void;
}

type Band = 'critical' | 'warning' | 'normal' | 'unknown';

/** Visibility bands: under 1 km (or a fog code) is fog by the METAR definition. */
export function visibilityBand(a: AirportReport): Band {
  if (a.fog || (a.visibilityM != null && a.visibilityM < 1000)) return 'critical';
  if (a.visibilityM == null) return 'unknown';
  if (a.visibilityM < 3000) return 'warning';
  return 'normal';
}

const BAND_STYLE: Record<Band, { badge: string; text: string; border: string; en: string; hi: string }> = {
  critical: { badge: 'bg-red-500/20 text-red-300 ring-red-400/35', text: 'text-fog-high', border: 'border-red-500/30', en: 'Critical · fog', hi: 'गंभीर · कोहरा' },
  warning: { badge: 'bg-amber-500/20 text-amber-300 ring-amber-400/35', text: 'text-amber-300', border: 'border-amber-500/30', en: 'Warning · 1–3 km', hi: 'चेतावनी · 1–3 किमी' },
  normal: { badge: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30', text: 'text-cyan-300', border: 'border-slate-400/14', en: 'Normal · 3 km+', hi: 'सामान्य · 3 किमी+' },
  unknown: { badge: 'bg-slate-500/20 text-slate-300 ring-slate-400/30', text: 'text-slate-300', border: 'border-slate-400/14', en: 'Not reported', hi: 'रिपोर्ट नहीं' },
};

const STALE_S = 2 * 3600;

function ageText(timeS: number, nowS: number, lang: 'en' | 'hi'): string {
  const m = Math.max(0, Math.round((nowS - timeS) / 60));
  if (m < 60) return lang === 'hi' ? `${m} मिनट पहले` : `${m} min ago`;
  const h = Math.floor(m / 60);
  return lang === 'hi' ? `${h} घंटे पहले` : `${h} h ago`;
}

export default function AirportVisibilityView({ plan, lang, onInspectAirport, onGoPlanner }: Props) {
  const [poorOnly, setPoorOnly] = useState(false);
  if (!plan) {
    return (
      <div className="ww-card rounded-2xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/12 text-cyan-300 ring-1 ring-cyan-400/25">
          <IconPlane className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-lg font-bold text-white">
          {lang === 'hi' ? 'लाइव एयरपोर्ट रिपोर्ट देखने के लिए रूट चुनें' : 'Plan a route to view live airport reports'}
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
          {lang === 'hi'
            ? 'हम मार्ग के आसपास के हवाई अड्डों से वास्तविक METAR दृश्यता रिपोर्ट लाते हैं।'
            : 'WinterWise pulls live METAR observations from aviationweather.gov for airports near your selected corridor.'}
        </p>
        <button
          type="button"
          onClick={onGoPlanner}
          className="mt-5 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 cursor-pointer"
        >
          {lang === 'hi' ? 'रूट प्लानर खोलें' : 'Open Route Planner'}
        </button>
      </div>
    );
  }

  const nowS = Math.floor(Date.now() / 1000);
  const order: Record<Band, number> = { critical: 0, warning: 1, unknown: 2, normal: 3 };
  const all = [...plan.airports].sort(
    (a, b) => order[visibilityBand(a)] - order[visibilityBand(b)] || (a.visibilityM ?? 1e9) - (b.visibilityM ?? 1e9),
  );
  const count = (b: Band) => all.filter((a) => visibilityBand(a) === b).length;
  const airports = poorOnly ? all.filter((a) => ['critical', 'warning'].includes(visibilityBand(a))) : all;
  const hi = lang === 'hi';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['critical', hi ? 'गंभीर (<1 किमी)' : 'Critical (<1 km)', 'text-fog-high'],
            ['warning', hi ? 'चेतावनी (1–3 किमी)' : 'Warning (1–3 km)', 'text-amber-300'],
            ['normal', hi ? 'सामान्य (3 किमी+)' : 'Normal (3 km+)', 'text-emerald-400'],
          ] as const
        ).map(([b, label, color]) => (
          <div key={b} className="ww-card rounded-2xl p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</div>
            <div className={`mt-1.5 text-2xl font-extrabold tabular-nums ${count(b) > 0 ? color : 'text-slate-500'}`}>{count(b)}</div>
          </div>
        ))}
        <div className="ww-card rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{hi ? 'कुल स्टेशन' : 'Stations'}</div>
          <div className="mt-1.5 text-2xl font-extrabold text-white tabular-nums">{all.length}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">aviationweather.gov METAR</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          {hi
            ? `${plan.from.name} → ${plan.to.name} मार्ग के पास के हवाई अड्डे, सबसे खराब दृश्यता पहले। 2 घंटे से पुरानी रिपोर्ट "पुरानी" दिखती है।`
            : `Airports near ${plan.from.name} → ${plan.to.name}, worst visibility first. Reports older than 2 h are marked stale.`}
        </p>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200">
          <input type="checkbox" checked={poorOnly} onChange={(e) => setPoorOnly(e.target.checked)} className="accent-cyan-500" />
          {hi ? 'सिर्फ़ कम दृश्यता' : 'Only poor visibility'}
        </label>
      </div>

      {airports.length === 0 ? (
        <div className="ww-card rounded-2xl p-6 text-center text-sm text-slate-300">
          {all.length === 0
            ? hi
              ? 'इस मार्ग के पास कोई लाइव एयरपोर्ट रिपोर्ट उपलब्ध नहीं थी।'
              : 'No live airport METAR reports were returned near this corridor.'
            : hi
              ? 'अभी किसी एयरपोर्ट पर कम दृश्यता नहीं है।'
              : 'No airport near this route reports poor visibility right now.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {airports.map((a) => {
            const band = visibilityBand(a);
            const st = BAND_STYLE[band];
            const stale = nowS - a.timeS > STALE_S;
            const vis =
              a.visibilityM != null ? (a.visibilityM >= 10000 ? '10+ km' : `${a.visibilityM} m`) : hi ? 'उपलब्ध नहीं' : 'Unavailable';
            return (
              <article key={`${a.station}-${a.timeS}`} className={`ww-card flex flex-col justify-between gap-4 rounded-2xl border p-5 ${st.border}`}>
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-cyan-300 ring-1 ring-cyan-400/25">
                          {a.station}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ${st.badge}`}>
                          {hi ? st.hi : st.en}
                        </span>
                        {stale && (
                          <span className="rounded-full bg-slate-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300 ring-1 ring-slate-400/30">
                            {hi ? 'पुरानी रिपोर्ट' : 'Stale'}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base font-bold leading-snug text-white">{a.name}</h3>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">{hi ? 'दृश्यता' : 'Visibility'}</div>
                      <div className={`text-xl font-extrabold tabular-nums ${st.text}`}>{vis}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span>
                      {hi ? 'समय:' : 'Observed:'}{' '}
                      <span className="font-medium text-slate-200">
                        {timeIst(a.timeS)} · {dayIst(a.timeS)} ({ageText(a.timeS, nowS, lang)})
                      </span>
                    </span>
                    {a.weather && (
                      <span>
                        {hi ? 'मौसम कोड:' : 'Weather:'} <span className="font-mono text-amber-300">{a.weather}</span>
                      </span>
                    )}
                  </div>

                  {a.raw && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200">
                        {hi ? 'पूरी METAR रिपोर्ट' : 'Full METAR report'}
                      </summary>
                      <code className="mt-1.5 block break-all rounded-xl border border-slate-400/12 bg-slate-950/90 px-3 py-2 font-mono text-[11px] leading-relaxed text-cyan-200">
                        {a.raw}
                      </code>
                    </details>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onInspectAirport(a.station)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
                  >
                    <IconMap className="h-3.5 w-3.5" />
                    {hi ? 'मानचित्र पर देखें' : 'Inspect on Map'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
