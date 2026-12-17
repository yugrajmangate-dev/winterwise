import { useState } from 'react';
import type { PlanResponse, StartOption } from '../lib/api';
import { dayIst, hoursMinutes, timeIst } from '../lib/format';

interface Props {
  plan: PlanResponse;
  selected: StartOption;
}

const CONF_STYLE: Record<string, string> = {
  high: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-slate-200 text-slate-700',
};

export default function AnswerCard({ plan, selected }: Props) {
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const { best, planned, confidence } = plan.result;
  const moved = best.startS !== planned.startS;
  const fogKm = (o: StartOption) => o.highKm + o.mediumKm;
  const viewingBest = selected.startS === best.startS;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">
            {plan.from.name} → {plan.to.name} · {Math.round(plan.route.distanceKm)} km · {hoursMinutes(plan.route.durationS)}
          </p>
          <h2 className="mt-1 text-2xl font-bold leading-tight">
            {moved ? <>Leave at {timeIst(best.startS)}</> : <>Your {timeIst(planned.startS)} start is the best choice</>}
          </h2>
          <p className="text-sm text-slate-500">{dayIst(best.startS)}{moved && <> · instead of {timeIst(planned.startS)}</>}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${CONF_STYLE[confidence]}`}>
          {confidence} confidence
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-xs text-slate-500">Your plan · {timeIst(planned.startS)}</div>
          <div className="text-xl font-bold text-fog-high">{fogKm(planned)} km</div>
          <div className="text-xs text-slate-500">in fog risk ({planned.highKm} km high)</div>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="text-xs text-slate-500">{viewingBest ? 'Best' : 'Selected'} · {timeIst(selected.startS)}</div>
          <div className={`text-xl font-bold ${fogKm(selected) === 0 ? 'text-fog-low' : 'text-fog-medium'}`}>{fogKm(selected)} km</div>
          <div className="text-xs text-slate-500">in fog risk ({selected.highKm} km high)</div>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-2 flex gap-1" role="tablist">
          {(['en', 'hi'] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={lang === l}
              onClick={() => setLang(l)}
              className={`rounded-md px-2.5 py-1 text-sm ${lang === l ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {l === 'en' ? 'English' : 'हिंदी'}
            </button>
          ))}
        </div>
        <p className="leading-relaxed text-slate-800" lang={lang}>
          {plan.answer[lang]}
        </p>
      </div>

      {fogKm(planned) > 0 && (
        <details className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-semibold">If you must drive in fog</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
            <li>Slow down so you can stop within the distance you can see.</li>
            <li>Use low beam and fog lamps; high beam bounces off fog and blinds you.</li>
            <li>Keep a long gap and follow the left edge line, not the car ahead's tail lights.</li>
            <li>Never stop on the carriageway; if you must stop, pull fully off the road with hazard lights on.</li>
          </ul>
        </details>
      )}
    </section>
  );
}
