import type { PlanResponse } from '../lib/api';
import { dayIst, timeIst } from '../lib/format';
import type { Lang } from '../lib/storage';
import { IconMap, IconPlane } from './Icons';

interface Props {
  plan: PlanResponse | null;
  lang: Lang;
  onInspectAirport: (station: string) => void;
  onGoPlanner: () => void;
}

export default function AirportVisibilityView({ plan, lang, onInspectAirport, onGoPlanner }: Props) {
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

  const airports = plan.airports;
  const foggyCount = airports.filter((a) => a.fog || (a.visibilityM ?? 99999) < 1000).length;
  const clearCount = airports.length - foggyCount;

  return (
    <div className="space-y-5">
      {/* KPI summary strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="ww-card rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'hi' ? 'समीपवर्ती स्टेशन' : 'Nearby Stations'}
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-white tabular-nums">{airports.length}</div>
          <div className="mt-0.5 text-xs text-slate-400">aviationweather.gov METAR</div>
        </div>
        <div className="ww-card rounded-2xl p-4 border-red-500/20">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
            {lang === 'hi' ? 'कोहरा रिपोर्ट' : 'Reporting Fog (<1 km)'}
          </div>
          <div className={`mt-1.5 text-2xl font-extrabold tabular-nums ${foggyCount > 0 ? 'text-fog-high' : 'text-emerald-400'}`}>
            {foggyCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            {foggyCount > 0
              ? lang === 'hi'
                ? 'मार्ग पर कोहरे की पुष्टि'
                : 'Active fog along corridor'
              : lang === 'hi'
                ? 'अभी कोई कोहरा रिपोर्ट नहीं'
                : 'No dense fog reported'}
          </div>
        </div>
        <div className="ww-card rounded-2xl p-4 border-emerald-500/20">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            {lang === 'hi' ? 'साफ़ / सामान्य दृश्यता' : 'Clear / Moderate'}
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-400 tabular-nums">{clearCount}</div>
          <div className="mt-0.5 text-xs text-slate-400">
            {plan.from.name} → {plan.to.name}
          </div>
        </div>
      </div>

      {airports.length === 0 ? (
        <div className="ww-card rounded-2xl p-6 text-center text-sm text-slate-300">
          {lang === 'hi'
            ? 'इस मार्ग के पास कोई लाइव एयरपोर्ट रिपोर्ट उपलब्ध नहीं थी।'
            : 'No live airport METAR reports were returned near this corridor.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {airports.map((a) => {
            const foggy = a.fog || (a.visibilityM ?? 99999) < 1000;
            const vis =
              a.visibilityM != null ? (a.visibilityM >= 10000 ? '10+ km' : `${a.visibilityM} m`) : 'Unavailable';
            return (
              <article
                key={`${a.station}-${a.timeS}`}
                className={`ww-card rounded-2xl p-5 flex flex-col justify-between gap-4 border ${
                  foggy ? 'border-red-500/30' : 'border-slate-400/14'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] font-bold tracking-wider text-cyan-300 ring-1 ring-cyan-400/25 font-mono">
                          {a.station}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            foggy
                              ? 'bg-red-500/20 text-red-300 ring-1 ring-red-400/35'
                              : 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                          }`}
                        >
                          {foggy
                            ? lang === 'hi'
                              ? 'कोहरा रिपोर्ट'
                              : 'Fog reported'
                            : lang === 'hi'
                              ? 'कोई कोहरा नहीं'
                              : 'No fog flag'}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-white leading-snug">{a.name}</h3>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        {lang === 'hi' ? 'दृश्यता' : 'Visibility'}
                      </div>
                      <div className={`text-xl font-extrabold tabular-nums ${foggy ? 'text-fog-high' : 'text-cyan-300'}`}>
                        {vis}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span>
                      {lang === 'hi' ? 'समय:' : 'Observed:'}{' '}
                      <span className="text-slate-200 font-medium">
                        {timeIst(a.timeS)} · {dayIst(a.timeS)}
                      </span>
                    </span>
                    {a.weather && (
                      <span>
                        {lang === 'hi' ? 'मौसम कोड:' : 'Weather:'}{' '}
                        <span className="text-amber-300 font-mono">{a.weather}</span>
                      </span>
                    )}
                  </div>

                  {a.raw && (
                    <div className="mt-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Raw METAR
                      </div>
                      <code className="block rounded-xl bg-slate-950/90 px-3 py-2 text-[11px] leading-relaxed text-cyan-200 break-all font-mono border border-slate-400/12">
                        {a.raw}
                      </code>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onInspectAirport(a.station)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20 cursor-pointer"
                  >
                    <IconMap className="h-3.5 w-3.5" />
                    {lang === 'hi' ? 'मानचित्र पर देखें' : 'Inspect on Map'}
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
