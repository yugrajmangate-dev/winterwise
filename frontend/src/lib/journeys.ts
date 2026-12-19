import type { PlanResponse } from './api';
import { routeKey, type RouteCheck } from './storage';

/** The facts we keep about one check of a route, all taken from the plan response. */
export function checkFromPlan(plan: PlanResponse): RouteCheck {
  const { best, planned } = plan.result;
  const temps = plan.alongTheWay
    .map((s) => {
      const t = best.startS + s.offsetS;
      let h: (typeof s.hours)[number] | null = null;
      for (const x of s.hours) if (!h || Math.abs(x.t - t) < Math.abs(h.t - t)) h = x;
      return h?.tempC;
    })
    .filter((x): x is number => typeof x === 'number');
  return {
    key: routeKey(plan.from, plan.to, planned.startS),
    from: plan.from,
    to: plan.to,
    plannedStartS: planned.startS,
    checkedAtS: plan.generatedAtS,
    bestStartS: best.startS,
    bestHighKm: best.highKm,
    bestFogKm: best.highKm + best.mediumKm,
    plannedHighKm: planned.highKm,
    plannedFogKm: planned.highKm + planned.mediumKm,
    distanceKm: Math.round(plan.route.distanceKm),
    worstScore: (plan.timeline ?? []).reduce((m, h) => Math.max(m, h.worst), 0),
    avgTempC: temps.length ? Math.round((temps.reduce((a, b) => a + b, 0) / temps.length) * 10) / 10 : null,
  };
}

export interface Change {
  en: string;
  hi: string;
  /** true when this change makes the trip riskier. */
  worse: boolean;
}

/** Real differences between two checks of the same route; empty when nothing meaningful moved. */
export function compareChecks(prev: RouteCheck, now: RouteCheck, fmtTime: (s: number) => string): Change[] {
  const out: Change[] = [];
  if (prev.bestStartS !== now.bestStartS) {
    out.push({
      en: `Best time to leave moved from ${fmtTime(prev.bestStartS)} to ${fmtTime(now.bestStartS)}`,
      hi: `निकलने का सबसे अच्छा समय ${fmtTime(prev.bestStartS)} से ${fmtTime(now.bestStartS)} हो गया`,
      worse: now.bestFogKm > prev.bestFogKm,
    });
  }
  const dHigh = now.plannedHighKm - prev.plannedHighKm;
  if (prev.plannedStartS === now.plannedStartS && Math.abs(dHigh) >= 5) {
    out.push({
      en: `At your planned time, thick-fog driving ${dHigh > 0 ? 'rose' : 'fell'} from ${prev.plannedHighKm} to ${now.plannedHighKm} km`,
      hi: `आपके तय समय पर घने कोहरे में ड्राइव ${prev.plannedHighKm} से ${now.plannedHighKm} किमी ${dHigh > 0 ? 'बढ़ी' : 'घटी'}`,
      worse: dHigh > 0,
    });
  }
  const dBest = now.bestFogKm - prev.bestFogKm;
  if (Math.abs(dBest) >= 5) {
    out.push({
      en: `Fog left at the best time ${dBest > 0 ? 'rose' : 'fell'} from ${prev.bestFogKm} to ${now.bestFogKm} km`,
      hi: `सबसे अच्छे समय पर बचा कोहरा ${prev.bestFogKm} से ${now.bestFogKm} किमी ${dBest > 0 ? 'बढ़ा' : 'घटा'}`,
      worse: dBest > 0,
    });
  }
  const dWorst = now.worstScore - prev.worstScore;
  if (Math.abs(dWorst) >= 10) {
    out.push({
      en: `Peak fog score on the route went ${dWorst > 0 ? 'up' : 'down'}: ${prev.worstScore} → ${now.worstScore}`,
      hi: `मार्ग पर सबसे ऊँचा कोहरा स्कोर ${dWorst > 0 ? 'बढ़ा' : 'घटा'}: ${prev.worstScore} → ${now.worstScore}`,
      worse: dWorst > 0,
    });
  }
  if (prev.avgTempC != null && now.avgTempC != null && Math.abs(now.avgTempC - prev.avgTempC) >= 2) {
    out.push({
      en: `Average temperature on the way: ${prev.avgTempC} → ${now.avgTempC} °C`,
      hi: `रास्ते का औसत तापमान: ${prev.avgTempC} → ${now.avgTempC} °C`,
      worse: false,
    });
  }
  return out;
}
