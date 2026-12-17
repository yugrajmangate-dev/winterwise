/**
 * Turns a plan into short facts and a plain-language answer (English and Hindi).
 * The template answer is always available; an AI model may rewrite it later,
 * but only from these same facts.
 */
import type { RoutePoint } from './geo';
import type { PlanResult, SegmentRisk } from './planner';
import { formatIst, formatIstHindi } from './time';
import { nearestTown } from './towns';

export interface FogStretch {
  fromKm: number;
  toKm: number;
  level: 'medium' | 'high';
  fromS: number;
  toS: number;
  /** Town names near the start and end of the stretch, if known. */
  fromTown?: string;
  toTown?: string;
  fromTownHi?: string;
  toTownHi?: string;
}

/** Join neighbouring stretches of the same risk level (medium or high) into longer ones. */
export function fogStretches(segs: SegmentRisk[], points: RoutePoint[]): FogStretch[] {
  const out: FogStretch[] = [];
  const pointAtKm = (km: number) => points.reduce((a, b) => (Math.abs(b.km - km) < Math.abs(a.km - km) ? b : a));
  for (const s of segs) {
    if (s.level === 'low') continue;
    const last = out[out.length - 1];
    if (last && last.level === s.level && Math.abs(last.toKm - s.fromKm) < 0.01) {
      last.toKm = s.toKm;
      last.toS = s.timeS;
    } else {
      out.push({ fromKm: s.fromKm, toKm: s.toKm, level: s.level, fromS: s.timeS, toS: s.timeS });
    }
  }
  for (const st of out) {
    const a = pointAtKm(st.fromKm);
    const b = pointAtKm(st.toKm);
    const ta = nearestTown(a.lat, a.lon);
    const tb = nearestTown(b.lat, b.lon);
    if (ta) {
      st.fromTown = ta.name;
      st.fromTownHi = ta.hi;
    }
    if (tb) {
      st.toTown = tb.name;
      st.toTownHi = tb.hi;
    }
  }
  return out;
}

function placeEn(s: FogStretch): string {
  if (s.fromTown && s.toTown && s.fromTown !== s.toTown) return `between ${s.fromTown} and ${s.toTown}`;
  const t = s.fromTown ?? s.toTown;
  return t ? `near ${t}` : `from km ${Math.round(s.fromKm)} to km ${Math.round(s.toKm)}`;
}

function placeHi(s: FogStretch): string {
  if (s.fromTownHi && s.toTownHi && s.fromTownHi !== s.toTownHi) return `${s.fromTownHi} और ${s.toTownHi} के बीच`;
  const t = s.fromTownHi ?? s.toTownHi;
  return t ? `${t} के पास` : `${Math.round(s.fromKm)} से ${Math.round(s.toKm)} किमी के बीच`;
}

/** The worst stretch: longest high-risk one, else the longest medium one. */
function worst(stretches: FogStretch[]): FogStretch | undefined {
  const len = (s: FogStretch) => s.toKm - s.fromKm;
  const high = stretches.filter((s) => s.level === 'high').sort((a, b) => len(b) - len(a));
  if (high[0]) return high[0];
  return [...stretches].sort((a, b) => len(b) - len(a))[0];
}

export interface Answer {
  en: string;
  hi: string;
}

const CONF_HI: Record<string, string> = { low: 'कम', medium: 'मध्यम', high: 'अच्छा' };

export function templateAnswer(result: PlanResult, points: RoutePoint[]): Answer {
  const { planned, best } = result;
  const plannedStretches = fogStretches(result.plannedSegments, points);
  const bestStretches = fogStretches(result.bestSegments, points);
  const w = worst(plannedStretches);
  const confEn = `Confidence: ${result.confidence} — ${result.confidenceReason}.`;
  const confHi = `भरोसा: ${CONF_HI[result.confidence]}। निकलने से पहले एक बार फिर देख लें।`;
  const fogKm = (o: typeof planned) => o.highKm + o.mediumKm;

  if (fogKm(planned) === 0) {
    return {
      en: `Your start at ${formatIst(planned.startS)} looks fine: low fog risk along the whole route. ${confEn}`,
      hi: `${formatIstHindi(planned.startS)} पर निकलना ठीक लगता है: पूरे रास्ते कोहरे का खतरा कम है। ${confHi}`,
    };
  }

  const plannedLineEn = w
    ? `Starting at ${formatIst(planned.startS)}, you would drive about ${fogKm(planned)} km in fog risk (${planned.highKm} km high), worst ${placeEn(w)} around ${formatIst(w.fromS)}–${formatIst(w.toS)}.`
    : '';
  const plannedLineHi = w
    ? `${formatIstHindi(planned.startS)} पर निकलने से लगभग ${fogKm(planned)} किमी कोहरे वाले रास्ते पर चलना होगा (${planned.highKm} किमी घना), सबसे ज़्यादा ${placeHi(w)}, ${formatIstHindi(w.fromS)} से ${formatIstHindi(w.toS)} तक।`
    : '';

  if (best.startS === planned.startS) {
    return {
      en: `Your planned start at ${formatIst(planned.startS)} is already the best choice in the next hours. ${plannedLineEn} If you go, drive slowly with low-beam and fog lights, keep a long gap, and never stop on the road. ${confEn}`,
      hi: `${formatIstHindi(planned.startS)} ही आने वाले घंटों में सबसे अच्छा समय है। ${plannedLineHi} धीरे चलें, लो-बीम और फॉग लाइट रखें, आगे वाली गाड़ी से दूरी रखें और सड़क पर गाड़ी न रोकें। ${confHi}`,
    };
  }

  const bestFog = fogKm(best);
  const bestLineEn =
    bestFog === 0
      ? `Starting at ${formatIst(best.startS)}, fog risk drops to almost nothing.`
      : `Starting at ${formatIst(best.startS)}, that drops to about ${bestFog} km (${best.highKm} km high)${bestStretches[0] ? `, mostly ${placeEn(worst(bestStretches)!)}` : ''}.`;
  const bestLineHi =
    bestFog === 0
      ? `${formatIstHindi(best.startS)} पर निकलने से कोहरे का खतरा लगभग खत्म हो जाता है।`
      : `${formatIstHindi(best.startS)} पर निकलने से यह घटकर लगभग ${bestFog} किमी (${best.highKm} किमी घना) रह जाता है।`;

  return {
    en: `Leave at ${formatIst(best.startS)} instead of ${formatIst(planned.startS)}. ${plannedLineEn} ${bestLineEn} ${confEn}`,
    hi: `${formatIstHindi(planned.startS)} की जगह ${formatIstHindi(best.startS)} पर निकलें। ${plannedLineHi} ${bestLineHi} ${confHi}`,
  };
}
