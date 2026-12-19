import type { PlanResponse, StartOption } from '../lib/api';
import { timeIst } from '../lib/format';
import { EMERGENCY, SAFETY_TIPS, SEVERE_STEPS, WINTER_TIPS } from '../lib/safety';
import type { Lang } from '../lib/storage';
import { visibilityBand } from './AirportVisibilityView';

interface Props {
  plan: PlanResponse | null;
  option: StartOption | null;
  lang: Lang;
  autoExpand: boolean;
  onGoPlanner: () => void;
}

interface Alert {
  level: 'high' | 'medium';
  en: string;
  hi: string;
}

/** Nearest along-the-way town to a km mark. */
function townAt(plan: PlanResponse, km: number, hi: boolean): string {
  let best: PlanResponse['alongTheWay'][number] | null = null;
  for (const s of plan.alongTheWay) if (!best || Math.abs(s.km - km) < Math.abs(best.km - km)) best = s;
  return best ? (hi && best.hi ? best.hi : best.name) : `${Math.round(km)} km`;
}

/** Alerts built only from this plan: thick-fog stretches at the chosen start, foggy airports, bad smog. */
function routeAlerts(plan: PlanResponse, option: StartOption): Alert[] {
  const out: Alert[] = [];
  const lv = option.levels;
  for (let i = 0; i < lv.length; i++) {
    if (lv[i] !== 'H') continue;
    let j = i;
    while (j + 1 < lv.length && lv[j + 1] === 'H') j++;
    const a = plan.points[i];
    const b = plan.points[j + 1];
    if (a && b) {
      const at = timeIst(option.startS + a.offsetS);
      out.push({
        level: 'high',
        en: `Thick fog likely from ${townAt(plan, a.km, false)} to ${townAt(plan, b.km, false)} (${Math.round(b.km - a.km)} km), around ${at}`,
        hi: `${townAt(plan, a.km, true)} से ${townAt(plan, b.km, true)} तक (${Math.round(b.km - a.km)} किमी) घना कोहरा संभव, लगभग ${at}`,
      });
    }
    i = j;
  }
  for (const ap of plan.airports) {
    if (visibilityBand(ap) !== 'critical') continue;
    const vis = ap.visibilityM != null ? `${ap.visibilityM} m` : 'fog';
    out.push({
      level: 'high',
      en: `${ap.name} (${ap.station}) airport reports fog: visibility ${vis} at ${timeIst(ap.timeS)}`,
      hi: `${ap.name} (${ap.station}) एयरपोर्ट पर कोहरा: दृश्यता ${vis}, ${timeIst(ap.timeS)} पर`,
    });
  }
  for (const s of plan.alongTheWay) {
    const t = option.startS + s.offsetS;
    let h: (typeof s.hours)[number] | null = null;
    for (const x of s.hours) if (!h || Math.abs(x.t - t) < Math.abs(h.t - t)) h = x;
    const pm = h?.pm25;
    if (pm != null && pm > 90) {
      const severe = pm > 250;
      out.push({
        level: severe ? 'high' : 'medium',
        en: `${severe ? 'Severe' : 'Poor'} air near ${s.name} when you pass (PM2.5 ${Math.round(pm)}): keep windows up, use recirculation`,
        hi: `${s.hi ?? s.name} के पास ${severe ? 'बहुत खराब' : 'खराब'} हवा (PM2.5 ${Math.round(pm)}): खिड़कियाँ बंद रखें`,
      });
    }
  }
  return out;
}

export default function SafetyCenter({ plan, option, lang, autoExpand, onGoPlanner }: Props) {
  const hi = lang === 'hi';
  const alerts = plan && option ? routeAlerts(plan, option) : [];
  const severe = !!option && (option.highKm >= 20 || alerts.some((a) => a.level === 'high'));
  const caution = !severe && !!option && (option.highKm > 0 || option.mediumKm >= 20 || alerts.length > 0);

  return (
    <div className="space-y-5">
      {/* Status */}
      {plan && option ? (
        <section
          className={`rounded-2xl p-5 ring-1 ${
            severe
              ? 'bg-red-950/60 ring-red-400/40'
              : caution
                ? 'bg-amber-950/40 ring-amber-400/35'
                : 'bg-emerald-950/40 ring-emerald-400/30'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            {plan.from.name} → {plan.to.name} · {hi ? 'प्रस्थान' : 'leaving'} {timeIst(option.startS)}
          </div>
          <h2 className={`mt-1 text-xl font-extrabold ${severe ? 'text-red-200' : caution ? 'text-amber-200' : 'text-emerald-200'}`}>
            {severe
              ? hi
                ? 'गंभीर: मार्ग पर घना कोहरा'
                : 'Severe: thick fog on your route'
              : caution
                ? hi
                  ? 'सावधानी: कुछ हिस्सों में कोहरा'
                  : 'Caution: some fog on the way'
                : hi
                  ? 'इस समय कोई बड़ी चेतावनी नहीं'
                  : 'No major warnings for this start time'}
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            {hi
              ? `इस समय पर ${option.highKm} किमी घना और ${option.mediumKm} किमी हल्का कोहरा। सबसे सुरक्षित समय: ${timeIst(plan.result.best.startS)}।`
              : `${option.highKm} km in thick fog and ${option.mediumKm} km in light fog at this start. Safest start: ${timeIst(plan.result.best.startS)}.`}
          </p>

          {severe && (
            <details open={autoExpand} className="mt-4 rounded-xl bg-slate-950/60 p-3.5">
              <summary className="cursor-pointer text-sm font-bold text-red-200">
                {hi ? 'गंभीर कोहरे में क्या करें' : 'What to do in severe fog'}
              </summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-200">
                {SEVERE_STEPS[lang].map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </details>
          )}
        </section>
      ) : (
        <section className="ww-card rounded-2xl p-6 text-center">
          <h2 className="text-lg font-bold text-white">
            {hi ? 'अपने मार्ग की चेतावनियाँ देखने के लिए यात्रा प्लान करें' : 'Plan a trip to see warnings for your route'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            {hi
              ? 'नीचे दिए आपात नंबर और सुरक्षा सुझाव हमेशा उपलब्ध हैं।'
              : 'Emergency numbers and safety advice below are always available.'}
          </p>
          <button
            type="button"
            onClick={onGoPlanner}
            className="mt-4 cursor-pointer rounded-xl bg-cyan-500 px-4 py-2 text-sm font-bold text-slate-950 hover:brightness-110"
          >
            {hi ? 'रूट प्लानर खोलें' : 'Open Route Planner'}
          </button>
        </section>
      )}

      {/* Route alerts */}
      {plan && option && (
        <section className="ww-card rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white">{hi ? 'मार्ग की चेतावनियाँ' : 'Route alerts'}</h3>
          {alerts.length === 0 ? (
            <p className="mt-1 text-sm text-emerald-300">
              {hi ? 'इस प्रस्थान समय के लिए कोई चेतावनी नहीं।' : 'No alerts for this start time.'}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {alerts.map((a) => (
                <li
                  key={a.en}
                  className={`rounded-xl px-3 py-2 text-sm ring-1 ${
                    a.level === 'high' ? 'bg-red-500/10 text-red-100 ring-red-400/30' : 'bg-amber-500/10 text-amber-100 ring-amber-400/30'
                  }`}
                >
                  {hi ? a.hi : a.en}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Emergency */}
        <section className="ww-card rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white">{hi ? 'आपातकालीन नंबर' : 'Emergency numbers'}</h3>
          <ul className="mt-3 space-y-2">
            {EMERGENCY.map((e) => (
              <li key={e.number}>
                <a
                  href={`tel:${e.number}`}
                  className="flex items-center gap-3 rounded-xl bg-slate-950/60 px-3 py-2.5 ring-1 ring-slate-400/15 transition hover:ring-cyan-400/40"
                >
                  <span className="min-w-14 text-xl font-extrabold tabular-nums text-cyan-300">{e.number}</span>
                  <span className="text-sm text-slate-200">{hi ? e.hi : e.en}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">
            {hi ? 'फ़ोन पर नंबर पर टैप करके सीधे कॉल करें।' : 'On a phone, tap a number to call.'}
          </p>
        </section>

        {/* Fog precautions */}
        <section className="ww-card rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white">{hi ? 'कोहरे में ड्राइविंग' : 'Driving in fog'}</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-200">
            {SAFETY_TIPS[lang].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      </div>

      <section className="ww-card rounded-2xl p-5">
        <h3 className="text-sm font-bold text-white">{hi ? 'सर्दियों की यात्रा के सुझाव' : 'Winter travel tips'}</h3>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-200">
          {WINTER_TIPS[lang].map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
