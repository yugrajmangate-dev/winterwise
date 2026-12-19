import type { StartOption } from '../lib/api';
import { timeIst } from '../lib/format';
import type { Lang } from '../lib/storage';

interface Props {
  options: StartOption[];
  selected: number;
  bestStartS: number;
  plannedStartS: number;
  onSelect: (i: number) => void;
  lang?: Lang;
  compact?: boolean;
}

/** Interactive stacked bar chart: km of high (red) and medium (amber) fog risk per start time. */
export default function StartChart({
  options,
  selected,
  bestStartS,
  plannedStartS,
  onSelect,
  lang = 'en',
  compact = false,
}: Props) {
  const total = Math.max(1, ...options.map((o) => o.highKm + o.mediumKm + o.lowKm));
  const H = compact ? 76 : 136;
  const activeOpt = options[selected];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            {lang === 'hi' ? 'प्रस्थान समय के अनुसार कोहरा' : 'Fog Risk by Departure Time'}
          </h3>
          {activeOpt && (
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              <span className="font-semibold text-cyan-300">{timeIst(activeOpt.startS)}</span> ·{' '}
              <span className="text-red-300">{activeOpt.highKm} km {lang === 'hi' ? 'घना' : 'high'}</span> ·{' '}
              <span className="text-amber-300">{activeOpt.mediumKm} km {lang === 'hi' ? 'मध्यम' : 'med'}</span> ·{' '}
              <span className="text-emerald-300">{activeOpt.lowKm} km {lang === 'hi' ? 'कम' : 'low'}</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <i className="inline-block h-2 w-2 rounded-sm bg-fog-high" />
            {lang === 'hi' ? 'अधिक' : 'high'}
          </span>
          <span className="flex items-center gap-1">
            <i className="inline-block h-2 w-2 rounded-sm bg-fog-medium" />
            {lang === 'hi' ? 'मध्यम' : 'medium'}
          </span>
          <span className="flex items-center gap-1">
            <i className="inline-block h-2 w-2 rounded-sm bg-fog-low" />
            {lang === 'hi' ? 'कम' : 'low'}
          </span>
        </div>
      </div>

      <div
        className="mt-4 flex items-end gap-1 rounded-xl bg-slate-950/60 p-2.5 pt-6 border border-slate-400/10"
        style={{ height: H + 34 }}
        role="listbox"
        aria-label="Start times"
      >
        {options.map((o, i) => {
          const hi = (o.highKm / total) * H;
          const me = (o.mediumKm / total) * H;
          const isSel = i === selected;
          const isBest = o.startS === bestStartS;
          const isPlan = o.startS === plannedStartS;
          return (
            <button
              key={o.startS}
              type="button"
              role="option"
              aria-selected={isSel}
              title={`${timeIst(o.startS)}: ${o.highKm} km high, ${o.mediumKm} km medium, ${o.lowKm} km low`}
              onClick={() => onSelect(i)}
              className={`relative flex h-full flex-1 flex-col justify-end rounded-md transition cursor-pointer ${
                isSel ? 'bg-cyan-500/15 ring-1 ring-cyan-400/50' : 'hover:bg-slate-800/70'
              }`}
            >
              <span
                className="mx-auto block w-[78%] rounded-t-sm bg-fog-medium transition-all"
                style={{ height: me }}
              />
              <span
                className="mx-auto block w-[78%] rounded-b-sm bg-fog-high transition-all"
                style={{ height: hi }}
              />
              {o.highKm + o.mediumKm === 0 && (
                <span className="mx-auto block h-1.5 w-[78%] rounded-full bg-fog-low/80" />
              )}
              {isBest && (
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs text-cyan-300" title="Recommended">
                  ★
                </span>
              )}
              {isPlan && (
                <span
                  className="absolute -bottom-1.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white ring-2 ring-slate-950"
                  title="Your plan"
                />
              )}
            </button>
          );
        })}
      </div>

      <input
        type="range"
        min={0}
        max={Math.max(0, options.length - 1)}
        value={selected}
        onChange={(e) => onSelect(Number(e.target.value))}
        className="ww-slider mt-3.5 w-full"
        aria-label="Start time"
      />
      <div className="mt-1.5 flex justify-between text-[11px] text-slate-400 tabular-nums">
        <span>{options[0] && timeIst(options[0].startS)}</span>
        <span>
          <span className="text-cyan-300">★</span> {lang === 'hi' ? 'सर्वोत्तम' : 'best'} ·{' '}
          <span className="text-white">●</span> {lang === 'hi' ? 'योजना' : 'planned'}
        </span>
        <span>{options[options.length - 1] && timeIst(options[options.length - 1]!.startS)}</span>
      </div>
    </div>
  );
}
