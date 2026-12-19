import type { PlanResponse } from '../lib/api';
import { timeIst } from '../lib/format';

type Lang = 'en' | 'hi';

const fogKm = (x: { highKm: number; mediumKm: number }) => x.highKm + x.mediumKm;

/** Other roads between the same places, compared at the planned start and at their own best start. */
export default function Alternatives({ plan, lang }: { plan: PlanResponse; lang: Lang }) {
  const hi = lang === 'hi';
  if (!plan.alternatives?.length) return null;
  const main = plan.result;
  const rows = [
    {
      name: hi ? 'मुख्य मार्ग' : 'Main route',
      distanceKm: Math.round(plan.route.distanceKm),
      planned: main.planned,
      best: main.best,
      main: true,
    },
    ...plan.alternatives.map((a, i) => ({
      name:
        (hi ? `मार्ग ${String.fromCharCode(66 + i)}` : `Route ${String.fromCharCode(66 + i)}`) +
        (a.via ? (hi ? ` (${a.viaHi ?? a.via} होकर)` : ` via ${a.via}`) : ''),
      distanceKm: a.distanceKm,
      planned: a.planned,
      best: a.best,
      main: false,
    })),
  ];
  const leastAtPlanned = Math.min(...rows.map((r) => fogKm(r.planned)));
  const better = rows.filter((r) => !r.main && fogKm(r.planned) + 10 <= fogKm(main.planned));

  return (
    <div className="ww-card rounded-2xl p-5">
      <h3 className="text-sm font-semibold text-white">{hi ? 'दूसरे रास्ते' : 'Other roads'}</h3>
      <p className="mt-0.5 text-xs text-slate-400">
        {better.length
          ? hi
            ? `आपके समय पर ${better[0]!.name} में ${fogKm(main.planned) - fogKm(better[0]!.planned)} किमी कम कोहरा है।`
            : `At your time, ${better[0]!.name} has ${fogKm(main.planned) - fogKm(better[0]!.planned)} km less fog.`
          : hi
            ? 'आपके समय पर मुख्य मार्ग ही सबसे ठीक है; समय बदलना ज़्यादा मदद करता है।'
            : 'At your time the main route is as good as any; changing the start time helps more.'}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-xs">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1.5 pr-2 font-medium">{hi ? 'रास्ता' : 'Road'}</th>
              <th className="py-1.5 pr-2 font-medium">{hi ? 'दूरी' : 'Distance'}</th>
              <th className="py-1.5 pr-2 font-medium">
                {hi ? `कोहरा @ ${timeIst(main.planned.startS)}` : `Fog @ ${timeIst(main.planned.startS)}`}
              </th>
              <th className="py-1.5 font-medium">{hi ? 'सबसे अच्छा समय' : 'Its best start'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {rows.map((r) => (
              <tr key={r.name} className="text-slate-200">
                <td className="py-2 pr-2 font-semibold">{r.name}</td>
                <td className="py-2 pr-2">{r.distanceKm} km</td>
                <td className={`py-2 pr-2 ${fogKm(r.planned) === leastAtPlanned ? 'text-emerald-300 font-semibold' : ''}`}>
                  {fogKm(r.planned)} km <span className="text-slate-500">({r.planned.highKm} {hi ? 'घना' : 'high'})</span>
                </td>
                <td className="py-2">
                  {timeIst(r.best.startS)} · {fogKm(r.best)} km
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
