/**
 * Live airport weather reports (METAR) from aviationweather.gov.
 * Visibility is read from the raw report (metres, 4 digits) when present,
 * because the JSON "visib" field is in statute miles and may be "10+".
 */

export interface AirportReport {
  station: string;
  name: string;
  lat: number;
  lon: number;
  /** Observation time, UTC epoch seconds. */
  timeS: number;
  /** Prevailing visibility in metres, or null if unknown. */
  visibilityM: number | null;
  /** Fog codes in the report (FG, MIFG, BCFG, PRFG, FZFG). */
  fog: boolean;
  /** Present-weather text, e.g. "MIFG" or "BR". */
  weather: string;
  raw: string;
}

const FOG_CODES = /(^|\s|[-+])(FZFG|MIFG|BCFG|PRFG|FG)(\s|$)/;

/** Visibility in metres from a raw METAR, e.g. "... 00000KT 0600 R28/1800 ..." -> 600. */
export function visibilityFromRaw(raw: string): number | null {
  const parts = raw.trim().split(/\s+/);
  // Skip "METAR"/"SPECI", station, time; look for the first 4-digit group after the wind group.
  const windIdx = parts.findIndex((p) => /^(\d{3}|VRB)\d{2,3}(G\d{2,3})?(KT|MPS)$/.test(p));
  const start = windIdx >= 0 ? windIdx + 1 : 0;
  for (let i = start; i < Math.min(parts.length, start + 3); i++) {
    const p = parts[i]!;
    if (p === 'CAVOK') return 10000;
    if (/^\d{3}V\d{3}$/.test(p)) continue; // variable wind direction
    if (/^\d{4}$/.test(p)) return p === '9999' ? 10000 : Number(p);
  }
  return null;
}

function milesToMetres(visib: unknown): number | null {
  if (typeof visib === 'number') return Math.round(visib * 1609.34);
  if (typeof visib === 'string') {
    const n = parseFloat(visib.replace('+', ''));
    return Number.isFinite(n) ? Math.round(n * 1609.34) : null;
  }
  return null;
}

/** Turn one aviationweather.gov JSON record into an AirportReport, or null if unusable. */
export function parseAirportJson(rec: Record<string, unknown>): AirportReport | null {
  const raw = typeof rec.rawOb === 'string' ? rec.rawOb : '';
  const lat = Number(rec.lat);
  const lon = Number(rec.lon);
  const timeS = Number(rec.obsTime);
  if (!raw || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(timeS)) return null;
  const weather = typeof rec.wxString === 'string' ? rec.wxString : '';
  const visibilityM = visibilityFromRaw(raw) ?? milesToMetres(rec.visib);
  // Only the present-weather part of the report counts (not the forecast trend after BECMG/TEMPO).
  const body = raw.split(/\s(BECMG|TEMPO|NOSIG)\b/)[0] ?? raw;
  return {
    station: String(rec.icaoId ?? ''),
    name: String(rec.name ?? rec.icaoId ?? ''),
    lat,
    lon,
    timeS,
    visibilityM,
    fog: FOG_CODES.test(body) || FOG_CODES.test(weather),
    weather,
    raw,
  };
}

/** Short airport name: "New Delhi/Gandhi Intl, DL, IN" -> "New Delhi". */
export function shortAirportName(name: string): string {
  return (name.split(',')[0] ?? name).split('/')[0]!.trim();
}

/** India-date key "YYYY-MM-DD" for an epoch. */
export function istDay(epochS: number): string {
  return new Date((epochS + 5.5 * 3600) * 1000).toISOString().slice(0, 10);
}

export interface StationMornings {
  station: string;
  lat: number;
  lon: number;
  /** India date -> was there fog (visibility under 1 km or a fog code) between 00:00 and 10:59? */
  mornings: Map<string, boolean>;
}

/** Group reports by station and record, for each morning they cover, whether fog was seen. */
export function foggyMornings(reports: AirportReport[]): StationMornings[] {
  const byStation = new Map<string, StationMornings>();
  for (const r of reports) {
    const hour = Math.floor((((r.timeS + 5.5 * 3600) % 86400) + 86400) % 86400 / 3600);
    if (hour > 10) continue;
    let st = byStation.get(r.station);
    if (!st) {
      st = { station: r.station, lat: r.lat, lon: r.lon, mornings: new Map() };
      byStation.set(r.station, st);
    }
    const day = istDay(r.timeS);
    const foggy = r.fog || (r.visibilityM !== null && r.visibilityM < 1000);
    st.mornings.set(day, (st.mornings.get(day) ?? false) || foggy);
  }
  return [...byStation.values()];
}

/** Newest report per station. */
export function latestPerStation(reports: AirportReport[]): AirportReport[] {
  const m = new Map<string, AirportReport>();
  for (const r of reports) {
    const prev = m.get(r.station);
    if (!prev || r.timeS > prev.timeS) m.set(r.station, r);
  }
  return [...m.values()];
}
