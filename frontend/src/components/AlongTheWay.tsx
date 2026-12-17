import type { PlanResponse, StartOption } from '../lib/api';
import { timeIst } from '../lib/format';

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
  if (pm <= 60) return { label: 'clean', cls: 'bg-emerald-100 text-emerald-800' };
  if (pm <= 90) return { label: 'moderate', cls: 'bg-yellow-100 text-yellow-800' };
  if (pm <= 250) return { label: 'poor', cls: 'bg-orange-100 text-orange-800' };
  return { label: 'severe', cls: 'bg-red-100 text-red-800' };
}

const FOG = {
  H: { label: 'high', cls: 'bg-fog-high text-white' },
  M: { label: 'medium', cls: 'bg-fog-medium text-white' },
  L: { label: 'low', cls: 'bg-fog-low/15 text-emerald-800' },
} as const;

export default function AlongTheWay({ plan, option }: { plan: PlanResponse; option: StartOption }) {
  const stops = plan.alongTheWay ?? [];
  if (stops.length === 0) return null;
  const hasSmog = stops.some((s) => s.hours.some((h) => h.pm25 != null));
  const levels = option.levels;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-semibold">Along the way · leaving at {timeIst(option.startS)}</h3>
      <p className="mt-0.5 text-xs text-slate-500">Weather at each town when you reach it. Move the slider to change the start.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-1 pr-1.5 font-medium">Town</th>
              <th className="py-1 pr-1.5 font-medium">Reach</th>
              <th className="py-1 pr-1.5 font-medium">Temp</th>
              <th className="py-1 pr-1.5 font-medium">Humid</th>
              <th className="py-1 pr-1.5 font-medium">Wind</th>
              <th className="py-1 pr-1.5 font-medium">Fog</th>
              {hasSmog && <th className="py-1 font-medium">Smog</th>}
            </tr>
          </thead>
          <tbody>
            {stops.map((s) => {
              const h = hourAt(s, option.startS);
              const letter = (levels[Math.min(s.point, levels.length - 1)] ?? 'L') as keyof typeof FOG;
              const fog = FOG[letter] ?? FOG.L;
              const sm = smog(h?.pm25 ?? null);
              return (
                <tr key={`${s.name}-${s.km}`} className="border-t border-slate-100">
                  <td className="py-1.5 pr-1.5">
                    <div className="font-medium leading-tight">{s.name}</div>
                    <div className="text-xs text-slate-400">{s.km} km</div>
                  </td>
                  <td className="py-1.5 pr-1.5">{timeIst(option.startS + s.offsetS)}</td>
                  <td className="py-1.5 pr-1.5">{h ? `${h.tempC}°` : '–'}</td>
                  <td className="py-1.5 pr-1.5">{h ? `${h.humidity}%` : '–'}</td>
                  <td className="py-1.5 pr-1.5">{h ? `${h.windKmh}` : '–'}<span className="text-xs text-slate-400"> km/h</span></td>
                  <td className="py-1.5 pr-1.5">
                    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${fog.cls}`}>{fog.label}</span>
                  </td>
                  {hasSmog && (
                    <td className="py-1.5">
                      {sm ? (
                        <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${sm.cls}`} title={`PM2.5 ${h?.pm25} µg/m³`}>
                          {sm.label}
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
      {hasSmog && <p className="mt-2 text-xs text-slate-500">Smog: PM2.5 forecast (Open-Meteo air quality), Indian AQI bands. Smog plus fog cuts visibility further.</p>}
    </section>
  );
}
