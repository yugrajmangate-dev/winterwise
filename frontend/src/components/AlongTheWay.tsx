import type { PlanResponse, StartOption } from '../lib/api';
import { timeIst } from '../lib/format';
import type { Lang } from '../lib/storage';
import { IconDroplet, IconThermo, IconWind } from './Icons';

type Stop = PlanResponse['alongTheWay'][number];

function hourAt(stop: Stop, startS: number) {
  const t = startS + stop.offsetS;
  let best: Stop['hours'][number] | null = null;
  for (const h of stop.hours) if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h;
  return best;
}

/** Indian NAQI bands for PM2.5 (rough guide for hourly values). */
function smog(pm: number | null) {
  if (pm == null) return null;
  if (pm <= 60) return { label: 'clean', cls: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25' };
  if (pm <= 90) return { label: 'moderate', cls: 'bg-yellow-500/15 text-yellow-300 ring-1 ring-yellow-400/25' };
  if (pm <= 250) return { label: 'poor', cls: 'bg-orange-500/15 text-orange-300 ring-1 ring-orange-400/25' };
  return { label: 'severe', cls: 'bg-red-500/15 text-red-300 ring-1 ring-red-400/25' };
}

const FOG = {
  H: { label: { en: 'High', hi: 'अधिक' }, cls: 'bg-red-500/20 text-red-300 ring-1 ring-red-400/35', bar: 'bg-fog-high' },
  M: { label: { en: 'Medium', hi: 'मध्यम' }, cls: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35', bar: 'bg-fog-medium' },
  L: { label: { en: 'Low', hi: 'कम' }, cls: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25', bar: 'bg-fog-low' },
} as const;

export default function AlongTheWay({
  plan,
  option,
  lang = 'en',
}: {
  plan: PlanResponse;
  option: StartOption;
  lang?: Lang;
}) {
  const stops = plan.alongTheWay ?? [];
  if (stops.length === 0) return null;
  const hasSmog = stops.some((s) => s.hours.some((h) => h.pm25 != null));
  const levels = option.levels;

  return (
    <section className="ww-card rounded-2xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            {lang === 'hi'
              ? `रास्ते का मौसम · ${timeIst(option.startS)} प्रस्थान`
              : `Along the Way · Leaving ${timeIst(option.startS)}`}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {lang === 'hi'
              ? 'हर कस्बे पर पहुँचने के समय का पूर्वानुमान।'
              : 'Forecast at each town when your route reaches it.'}
          </p>
        </div>
        <span className="text-xs font-medium text-cyan-300 tabular-nums">
          {Math.round(plan.route.distanceKm)} km
        </span>
      </div>

      {/* Visual Fog Risk Corridor Strip */}
      {levels.length > 0 && (
        <div className="mt-4">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-950/80 ring-1 ring-slate-400/15">
            {levels.split('').map((ch, idx) => {
              const lvl = (ch === 'H' || ch === 'M' || ch === 'L' ? ch : 'L') as keyof typeof FOG;
              const fromKm = plan.points[idx]?.km ?? 0;
              const toKm = plan.points[idx + 1]?.km ?? fromKm;
              const segLen = Math.max(1, toKm - fromKm);
              return (
                <div
                  key={idx}
                  className={`${FOG[lvl].bar} h-full border-r border-slate-950/30 last:border-r-0`}
                  style={{ flexGrow: segLen }}
                  title={`${Math.round(fromKm)}–${Math.round(toKm)} km: ${FOG[lvl].label[lang]}`}
                />
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] text-slate-400 tabular-nums">
            <span>{plan.from.name} (0 km)</span>
            <span>
              {plan.to.name} ({Math.round(plan.route.distanceKm)} km)
            </span>
          </div>
        </div>
      )}

      {/* Responsive town weather table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[460px] text-left text-xs tabular-nums">
          <thead className="border-b border-slate-400/12 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="py-2 pr-2 font-semibold">{lang === 'hi' ? 'कस्बा' : 'Town'}</th>
              <th className="py-2 pr-2 font-semibold">{lang === 'hi' ? 'पहुँच' : 'ETA'}</th>
              <th className="py-2 pr-2 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <IconThermo className="h-3 w-3 text-cyan-400" />
                  {lang === 'hi' ? 'ताप' : 'Temp'}
                </span>
              </th>
              <th className="py-2 pr-2 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <IconDroplet className="h-3 w-3 text-sky-400" />
                  {lang === 'hi' ? 'नमी' : 'Humid'}
                </span>
              </th>
              <th className="py-2 pr-2 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <IconWind className="h-3 w-3 text-emerald-400" />
                  {lang === 'hi' ? 'हवा' : 'Wind'}
                </span>
              </th>
              <th className="py-2 pr-2 font-semibold">{lang === 'hi' ? 'कोहरा' : 'Fog'}</th>
              {hasSmog && <th className="py-2 font-semibold">{lang === 'hi' ? 'स्मॉग' : 'PM2.5'}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-400/10">
            {stops.map((s) => {
              const h = hourAt(s, option.startS);
              const letter = (levels[Math.min(s.point, levels.length - 1)] ?? 'L') as keyof typeof FOG;
              const fog = FOG[letter] ?? FOG.L;
              const sm = smog(h?.pm25 ?? null);
              return (
                <tr key={`${s.name}-${s.km}`} className="transition hover:bg-slate-800/35">
                  <td className="py-2.5 pr-2">
                    <div className="font-semibold text-slate-100 leading-tight">{lang === 'hi' && s.hi ? s.hi : s.name}</div>
                    <div className="text-[11px] text-slate-400">{s.km} km</div>
                  </td>
                  <td className="py-2.5 pr-2 text-slate-200">{timeIst(option.startS + s.offsetS)}</td>
                  <td className="py-2.5 pr-2 text-slate-100">{h ? `${h.tempC}°C` : '–'}</td>
                  <td className="py-2.5 pr-2 text-slate-200">{h ? `${h.humidity}%` : '–'}</td>
                  <td className="py-2.5 pr-2 text-slate-200">
                    {h ? `${h.windKmh}` : '–'}
                    <span className="text-[10px] text-slate-400"> km/h</span>
                  </td>
                  <td className="py-2.5 pr-2">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${fog.cls}`}>
                      {fog.label[lang]}
                    </span>
                  </td>
                  {hasSmog && (
                    <td className="py-2.5">
                      {sm ? (
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${sm.cls}`}
                          title={`PM2.5 ${h?.pm25} µg/m³`}
                        >
                          {lang === 'hi' ? ({ clean: 'साफ़', moderate: 'मध्यम', poor: 'खराब', severe: 'बहुत खराब' } as Record<string, string>)[sm.label] : sm.label}
                        </span>
                      ) : (
                        '–'
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hasSmog && (
        <p className="mt-3 text-[11px] text-slate-400">
          {lang === 'hi'
            ? 'PM2.5 पूर्वानुमान (Open-Meteo air quality), भारतीय AQI श्रेणियों पर आधारित। स्मॉग और कोहरा मिलकर दृश्यता और कम करते हैं।'
            : 'PM2.5 forecast (Open-Meteo air quality) using Indian NAQI bands. Smog combined with fog lowers visibility further.'}
        </p>
      )}
    </section>
  );
}
