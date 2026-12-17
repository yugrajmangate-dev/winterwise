import type { StartOption } from '../lib/api';
import { timeIst } from '../lib/format';

interface Props {
  options: StartOption[];
  selected: number;
  bestStartS: number;
  plannedStartS: number;
  onSelect: (i: number) => void;
}

/** One bar per start time: km of high (red) and medium (amber) fog risk. Click or slide to pick a time. */
export default function StartChart({ options, selected, bestStartS, plannedStartS, onSelect }: Props) {
  const total = Math.max(1, ...options.map((o) => o.highKm + o.mediumKm + o.lowKm));
  const H = 120;

  return (
    <div>
      <div className="mb-5 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">Fog on the way, by start time</h3>
        <div className="flex gap-3 text-xs text-slate-500">
          <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-fog-high" />high</span>
          <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-fog-medium" />medium</span>
        </div>
      </div>
      <div className="flex items-end gap-[3px]" style={{ height: H }} role="listbox" aria-label="Start times">
        {options.map((o, i) => {
          const hi = (o.highKm / total) * H;
          const me = (o.mediumKm / total) * H;
          const isSel = i === selected;
          return (
            <button
              key={o.startS}
              type="button"
              role="option"
              aria-selected={isSel}
              title={`${timeIst(o.startS)}: ${o.highKm} km high, ${o.mediumKm} km medium`}
              onClick={() => onSelect(i)}
              className={`relative flex h-full flex-1 flex-col justify-end rounded-sm ${isSel ? 'bg-slate-200' : 'hover:bg-slate-100'}`}
            >
              <span className="block w-full bg-fog-medium" style={{ height: me }} />
              <span className="block w-full rounded-b-sm bg-fog-high" style={{ height: hi }} />
              {o.highKm + o.mediumKm === 0 && <span className="block h-1 w-full rounded-sm bg-fog-low/60" />}
              {o.startS === bestStartS && <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-xs">★</span>}
              {o.startS === plannedStartS && (
                <span className="absolute -bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-slate-900" />
              )}
            </button>
          );
        })}
      </div>
      <input
        type="range"
        min={0}
        max={options.length - 1}
        value={selected}
        onChange={(e) => onSelect(Number(e.target.value))}
        className="mt-3 w-full accent-slate-900"
        aria-label="Start time"
      />
      <div className="flex justify-between text-xs text-slate-500">
        <span>{options[0] && timeIst(options[0].startS)}</span>
        <span>★ best · ● your plan</span>
        <span>{options[options.length - 1] && timeIst(options[options.length - 1]!.startS)}</span>
      </div>
    </div>
  );
}
