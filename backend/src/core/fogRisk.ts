/**
 * Fog-risk score for one place at one hour.
 *
 * Radiation fog (the common winter fog of north India) forms on long, calm,
 * clear nights when the air cools to its dew point. Global models rarely put
 * that fog into their "visibility" output, but they do forecast its
 * ingredients well enough. The score adds up points for each ingredient and
 * keeps the reason for every point, so the result can always be explained.
 */

export type RiskLevel = 'low' | 'medium' | 'high';

export interface HourWeather {
  /** Air temperature at 2 m, °C. */
  tempC: number;
  /** Dew point at 2 m, °C. */
  dewPointC: number;
  /** Relative humidity at 2 m, %. */
  humidity: number;
  /** Wind speed at 10 m, km/h. */
  windKmh: number;
  /** Local hour of day, 0–23 (India time). */
  localHour: number;
  /** Model visibility in metres, if the model gives one. Used only as a small extra signal. */
  modelVisibilityM?: number | null;
  /** WMO weather code from the model, if any (45 and 48 mean fog). */
  weatherCode?: number | null;
  /**
   * Did a nearby airport report fog on the previous morning? Fog in north India comes in
   * spells of several days, so this is a strong hint. null/undefined when no airport is near.
   */
  fogPreviousMorning?: boolean | null;
}

export interface FogRisk {
  level: RiskLevel;
  /** 0–100. */
  score: number;
  /** Short reasons, most important first, in plain English. */
  reasons: string[];
}

export const HIGH_AT = 65;
export const MEDIUM_AT = 45;
/** Chosen with last winter's airport records (see docs/BACKTEST.md). */
export const PERSISTENCE_POINTS = 15;

function spreadPoints(spread: number): number {
  if (spread <= 1.0) return 45;
  if (spread <= 1.5) return 40;
  if (spread <= 2.0) return 32;
  if (spread <= 2.5) return 25;
  if (spread <= 3.0) return 15;
  if (spread <= 4.0) return 6;
  return 0;
}

function windPoints(wind: number): number {
  if (wind <= 3) return 25;
  if (wind <= 6) return 18;
  if (wind <= 10) return 8;
  if (wind <= 15) return 2;
  if (wind > 20) return -10;
  return 0;
}

function humidityPoints(rh: number): number {
  if (rh >= 95) return 15;
  if (rh >= 90) return 12;
  if (rh >= 85) return 8;
  if (rh >= 80) return 4;
  return 0;
}

function hourPoints(hour: number): number {
  if (hour >= 3 && hour <= 8) return 12;
  if (hour <= 2 || hour === 9) return 10;
  if (hour >= 21) return 6;
  if (hour === 10) return 3;
  return 0;
}

export function levelFor(score: number): RiskLevel {
  if (score >= HIGH_AT) return 'high';
  if (score >= MEDIUM_AT) return 'medium';
  return 'low';
}

export function fogRisk(w: HourWeather): FogRisk {
  const spread = Math.max(0, w.tempC - w.dewPointC);
  const parts: { points: number; reason: string }[] = [];

  const sp = spreadPoints(spread);
  if (sp > 0) {
    parts.push({
      points: sp,
      reason: `air only ${spread.toFixed(1)} °C above its dew point`,
    });
  }

  const wp = windPoints(w.windKmh);
  if (wp > 0) {
    const word = w.windKmh <= 6 ? 'nearly calm wind' : 'light wind';
    parts.push({ points: wp, reason: `${word} (${Math.round(w.windKmh)} km/h)` });
  } else if (wp < 0) {
    parts.push({ points: wp, reason: `strong wind (${Math.round(w.windKmh)} km/h) mixes fog away` });
  }

  const hp = humidityPoints(w.humidity);
  if (hp > 0) parts.push({ points: hp, reason: `humidity ${Math.round(w.humidity)}%` });

  const tp = hourPoints(w.localHour);
  if (tp > 0) parts.push({ points: tp, reason: 'late night or early morning' });

  if (w.weatherCode === 45 || w.weatherCode === 48) {
    parts.push({ points: 15, reason: 'weather model also shows fog' });
  }
  if (w.modelVisibilityM != null) {
    if (w.modelVisibilityM < 1000) {
      parts.push({ points: 15, reason: `model visibility under 1 km` });
    } else if (w.modelVisibilityM < 3000) {
      parts.push({ points: 5, reason: `model visibility under 3 km` });
    }
  }

  if (w.fogPreviousMorning === true) {
    parts.push({ points: PERSISTENCE_POINTS, reason: 'fog was reported nearby the previous morning' });
  } else if (w.fogPreviousMorning === false) {
    parts.push({ points: -PERSISTENCE_POINTS, reason: 'no fog reported nearby the previous morning' });
  }

  const raw = parts.reduce((sum, p) => sum + p.points, 0);
  const score = Math.max(0, Math.min(100, raw));
  const reasons = parts
    .filter((p) => p.points > 0)
    .sort((a, b) => b.points - a.points)
    .map((p) => p.reason);

  return { level: levelFor(score), score, reasons };
}
