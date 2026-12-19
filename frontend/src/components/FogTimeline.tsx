import type { PlanResponse, StartOption } from '../lib/api';
import { timeIst } from '../lib/format';
import type { Lang } from '../lib/storage';

interface Props {
  plan: PlanResponse;
  option: StartOption;
  lang: Lang;
  compact?: boolean;
}

const HIGH_AT = 65;
const MEDIUM_AT = 45;

function barColor(score: number): string {
  if (score >= HIGH_AT) return 'bg-red-500';
  if (score >= MEDIUM_AT) return 'bg-amber-400';
  return 'bg-emerald-500';
}

/** Weighted fog on the route at one hour: high counts double. */
const load = (h: PlanResponse['timeline'][number]) => h.highShare * 2 + h.mediumShare;

/** Start times whose cost is within 1 km-equivalent of the best, as one or more windows. */
function goodWindows(options: StartOption[], best: StartOption): { from: number; to: number }[] {
  const good = options.filter((o) => o.cost <= best.cost + 1).map((o) => o.startS).sort((a, b) => a - b);
  const out: { from: number; to: number }[] = [];
  for (const s of good) {
    const last = out[out.length - 1];
    if (last && s - last.to <= 1800) last.to = s;
    else out.push({ from: s, to: s });
  }
  return out;
}

export default function FogTimeline({ plan, option, lang, compact }: Props) {
  const hi = lang === 'hi';
  const tl = plan.timeline ?? [];
  if (tl.length === 0) {
    return (
      <p className="text-sm text-slate-400">
        {hi ? 'इस समय के लिए घंटेवार पूर्वानुमान उपलब्ध नहीं है।' : 'Hourly forecast is not available for this window.'}
      </p>
    );
  }

  const windows = goodWindows(plan.result.options, plan.result.best);
  const inTrip = (t: number) => t + 3600 > option.startS && t < option.arriveS;
  const peak = tl.reduce((a, b) => (b.worst > a.worst ? b : a));

  // Trend: route fog in the hour you start vs the following 3 hours.
  const startIdx = tl.findIndex((h) => h.t + 3600 > option.startS);
  const now = startIdx >= 0 ? tl[startIdx]! : tl[0]!;
  const next = tl.slice(startIdx + 1, startIdx + 4);
  const nextLoad = next.length ? next.reduce((s, h) => s + load(h), 0) / next.length : load(now);
  const trend = nextLoad < load(now) - 0.1 ? 'better' : nextLoad > load(now) + 0.1 ? 'worse' : 'steady';
  const trendText = {
    better: hi ? 'कोहरा घट रहा है' : 'Fog is clearing',
    worse: hi ? 'कोहरा बढ़ रहा है' : 'Fog is getting worse',
    steady: hi ? 'लगभग एक जैसा' : 'Holding steady',
  }[trend];
  const trendColor = { better: 'text-emerald-300', worse: 'text-red-300', steady: 'text-slate-300' }[trend];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-white">{hi ? 'कोहरे की समय-रेखा' : 'Fog timeline'}</h3>
        <span className={`text-xs font-semibold ${trendColor}`}>
          {trend === 'better' ? '↓ ' : trend === 'worse' ? '↑ ' : '→ '}
          {trendText} {hi ? `(${timeIst(option.startS)} के बाद)` : `after ${timeIst(option.startS)}`}
        </span>
      </div>

      <div className="flex h-28 items-end gap-[3px]" role="img" aria-label={hi ? 'घंटेवार कोहरा जोखिम' : 'Hourly fog risk on the route'}>
        {tl.map((h) => (
          <div key={h.t} className="group relative flex h-full flex-1 flex-col justify-end">
            <div
              className={`w-full rounded-t ${barColor(h.worst)} ${inTrip(h.t) ? 'opacity-100 ring-2 ring-cyan-300' : 'opacity-55'}`}
              style={{ height: `${Math.max(6, h.worst)}%` }}
              title={`${timeIst(h.t)} · ${hi ? 'अधिकतम' : 'worst'} ${h.worst}/100 · ${Math.round(h.highShare * 100)}% ${hi ? 'मार्ग पर उच्च' : 'of route high'}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px] text-[10px] tabular-nums text-slate-500">
        {tl.map((h, i) => (
          <div key={h.t} className="flex-1 text-center">
            {i % (compact ? 4 : 3) === 0 ? timeIst(h.t).replace(':00', '') : ''}
          </div>
        ))}
      </div>

      <div className="mt-3 space-y-1.5 text-xs text-slate-300">
        <p>
          <span className="font-semibold text-emerald-300">{hi ? 'सबसे अच्छा समय: ' : 'Best window to leave: '}</span>
          {windows.map((w) => (w.from === w.to ? timeIst(w.from) : `${timeIst(w.from)}–${timeIst(w.to)}`)).join(', ')}
        </p>
        {!compact && (
          <p>
            <span className="font-semibold text-red-300">{hi ? 'सबसे घना कोहरा: ' : 'Worst fog: '}</span>
            {timeIst(peak.t)} ({hi ? 'स्कोर' : 'score'} {peak.worst}/100, {Math.round(peak.highShare * 100)}%{' '}
            {hi ? 'मार्ग पर उच्च जोखिम' : 'of the route at high risk'})
          </p>
        )}
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-red-500" />{hi ? 'उच्च' : 'High'}</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-amber-400" />{hi ? 'मध्यम' : 'Medium'}</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-emerald-500" />{hi ? 'कम' : 'Low'}</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-sm ring-2 ring-cyan-300" />{hi ? 'आपकी यात्रा के घंटे' : 'Hours you drive'}</span>
        </p>
      </div>
    </div>
  );
}
