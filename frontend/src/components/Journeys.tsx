import { useState } from 'react';
import { dayIst, timeIst } from '../lib/format';
import type { Lang, RouteCheck } from '../lib/storage';
import { IconTrash } from './Icons';

interface Props {
  recent: RouteCheck[];
  lang: Lang;
  busy: boolean;
  onReplan: (r: RouteCheck) => void;
  onRemove: (key: string) => void;
}

/** Recently planned routes on this device, with re-plan and a side-by-side compare of two. */
export default function Journeys({ recent, lang, busy, onReplan, onRemove }: Props) {
  const hi = lang === 'hi';
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (key: string) =>
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p.slice(-1), key]));
  const compare = picked.map((k) => recent.find((r) => r.key === k)).filter((r): r is RouteCheck => !!r);

  const rows: { label: string; get: (r: RouteCheck) => string; better?: (a: RouteCheck, b: RouteCheck) => number }[] = [
    { label: hi ? 'तय प्रस्थान' : 'Planned start', get: (r) => `${timeIst(r.plannedStartS)}, ${dayIst(r.plannedStartS)}` },
    { label: hi ? 'सबसे अच्छा प्रस्थान' : 'Best start', get: (r) => timeIst(r.bestStartS) },
    {
      label: hi ? 'सबसे अच्छे समय पर कोहरा' : 'Fog at best start',
      get: (r) => `${r.bestFogKm} km (${r.bestHighKm} ${hi ? 'घना' : 'thick'})`,
      better: (a, b) => a.bestFogKm - b.bestFogKm,
    },
    {
      label: hi ? 'तय समय पर कोहरा' : 'Fog at planned start',
      get: (r) => `${r.plannedFogKm} km`,
      better: (a, b) => a.plannedFogKm - b.plannedFogKm,
    },
    { label: hi ? 'दूरी' : 'Distance', get: (r) => `${r.distanceKm} km`, better: (a, b) => a.distanceKm - b.distanceKm },
    { label: hi ? 'अधिकतम कोहरा स्कोर' : 'Peak fog score', get: (r) => `${r.worstScore}/100`, better: (a, b) => a.worstScore - b.worstScore },
    { label: hi ? 'औसत तापमान' : 'Avg temperature', get: (r) => (r.avgTempC == null ? '—' : `${r.avgTempC} °C`) },
    { label: hi ? 'आखिरी जाँच' : 'Last checked', get: (r) => `${timeIst(r.checkedAtS)}, ${dayIst(r.checkedAtS)}` },
  ];

  return (
    <section className="ww-card rounded-2xl p-5">
      <h3 className="text-base font-bold text-white">{hi ? 'हाल की यात्राएँ' : 'Recent journeys'}</h3>
      <p className="text-xs text-slate-400">
        {hi
          ? 'इस डिवाइस पर प्लान किए गए मार्ग। दोबारा प्लान करें या दो चुनकर तुलना करें।'
          : 'Routes you planned on this device. Re-plan one, or tick two to compare.'}
      </p>

      {recent.length === 0 ? (
        <p className="mt-4 rounded-xl border border-slate-400/10 bg-slate-950/60 p-5 text-center text-sm text-slate-300">
          {hi ? 'अभी कोई यात्रा नहीं। पहले एक रूट प्लान करें।' : 'No journeys yet. Plan a route first.'}
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {recent.map((r) => (
            <li
              key={r.key}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                picked.includes(r.key) ? 'border-cyan-400/50 bg-cyan-500/8' : 'border-slate-400/12 bg-slate-950/60'
              }`}
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={picked.includes(r.key)}
                  onChange={() => toggle(r.key)}
                  className="accent-cyan-500"
                  aria-label={hi ? 'तुलना के लिए चुनें' : 'Select to compare'}
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-white">
                    {r.from.name} → {r.to.name}
                  </span>
                  <span className="block text-xs text-slate-400">
                    {dayIst(r.plannedStartS)} · {hi ? 'सबसे अच्छा' : 'best'} {timeIst(r.bestStartS)} · {r.bestFogKm} km{' '}
                    {hi ? 'कोहरा' : 'fog'}
                  </span>
                </span>
              </label>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onReplan(r)}
                  className="cursor-pointer rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/30 hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  {hi ? 'फिर से प्लान करें' : 'Re-plan'}
                </button>
                <button
                  type="button"
                  aria-label={hi ? 'हटाएँ' : 'Remove'}
                  onClick={() => {
                    setPicked((p) => p.filter((k) => k !== r.key));
                    onRemove(r.key);
                  }}
                  className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {compare.length === 2 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-xs">
            <thead>
              <tr className="text-slate-400">
                <th className="py-1.5 pr-3 font-semibold">{hi ? 'तुलना' : 'Compare'}</th>
                {compare.map((r) => (
                  <th key={r.key} className="py-1.5 pr-3 font-semibold text-white">
                    {r.from.name} → {r.to.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const d = row.better ? row.better(compare[0]!, compare[1]!) : 0;
                return (
                  <tr key={row.label} className="border-t border-slate-400/10">
                    <td className="py-1.5 pr-3 text-slate-400">{row.label}</td>
                    {compare.map((r, i) => {
                      const wins = d !== 0 && ((i === 0 && d < 0) || (i === 1 && d > 0));
                      return (
                        <td key={r.key} className={`py-1.5 pr-3 tabular-nums ${wins ? 'font-bold text-emerald-300' : 'text-slate-200'}`}>
                          {row.get(r)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {hi ? 'हरा = बेहतर। आँकड़े आखिरी जाँच के समय के हैं।' : 'Green = better. Figures are from each route’s last check.'}
          </p>
        </div>
      )}
    </section>
  );
}
