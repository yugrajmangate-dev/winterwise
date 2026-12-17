/**
 * Accuracy check: how well does the fog-risk score, fed with forecasts made
 * ONE DAY AHEAD, match the fog that airports actually reported last winter?
 *
 *   npx tsx scripts/backtest.ts            (downloads once, caches in scripts/data/)
 *
 * Observed: hourly airport visibility from the Iowa Environmental Mesonet METAR archive.
 * Forecast: Open-Meteo "previous runs" API, values from the model run one day before.
 * Compared with: the model's own visibility output (< 1 km = fog), the usual shortcut.
 * Only night and morning hours (00:00–10:59 India time) are scored, when radiation fog occurs.
 */
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fogRisk } from '../backend/src/core/fogRisk';
import { istHour } from '../backend/src/core/time';

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, 'data');
const START = '2025-12-01';
const END = '2026-01-31';
const STATIONS = [
  { id: 'VIDP', name: 'Delhi' },
  { id: 'VILK', name: 'Lucknow' },
  { id: 'VIAR', name: 'Amritsar' },
  { id: 'VIJP', name: 'Jaipur' },
  { id: 'VIPT', name: 'Pantnagar' },
];
const FOG_M = 1000;

async function cached(file: string, url: string): Promise<string> {
  const path = join(CACHE, file);
  if (existsSync(path)) return readFileSync(path, 'utf8');
  let text = '';
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(180000), headers: { 'User-Agent': 'WinterWise backtest' } });
    if (res.ok) {
      text = await res.text();
      break;
    }
    // Be polite to the free archives: wait and retry when they ask us to slow down.
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      console.log(`  ${res.status} from ${new URL(url).host}, waiting ${attempt * 20} s`);
      await new Promise((r) => setTimeout(r, attempt * 20000));
      continue;
    }
    throw new Error(`${url} -> HTTP ${res.status}`);
  }
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(path, text);
  return text;
}

/** Hour (UTC epoch, floored) -> visibility in metres, plus the station position. */
async function observed(id: string) {
  const [y1, m1, d1] = START.split('-').map(Number);
  // The archive's end date is exclusive: ask up to the day after END.
  const after = new Date(Date.parse(`${END}T00:00:00Z`) + 86400000);
  const [y2, m2, d2] = [after.getUTCFullYear(), after.getUTCMonth() + 1, after.getUTCDate()];
  const url =
    `https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=${id}&data=vsby` +
    `&year1=${y1}&month1=${m1}&day1=${d1}&year2=${y2}&month2=${m2}&day2=${d2}` +
    `&tz=Etc/UTC&format=onlycomma&latlon=yes&missing=M&report_type=3`;
  const csv = await cached(`obs-${id}.csv`, url);
  const vis = new Map<number, number>();
  let lat = NaN;
  let lon = NaN;
  for (const line of csv.trim().split('\n').slice(1)) {
    const [, valid, lo, la, vsby] = line.split(',');
    if (!valid || !vsby || vsby === 'M') continue;
    lon = Number(lo);
    lat = Number(la);
    const t = Math.floor(Date.parse(`${valid.replace(' ', 'T')}:00Z`) / 1000 / 3600) * 3600;
    // Round to the 50 m steps airports report in (0.62 mi = 1000 m).
    vis.set(t, Math.round((Number(vsby) * 1609.34) / 50) * 50);
  }
  return { vis, lat, lon };
}

interface Hourly {
  time: number[];
  [k: string]: (number | null)[];
}

async function forecastDay1(id: string, lat: number, lon: number): Promise<Hourly> {
  const vars = ['temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'wind_speed_10m', 'visibility', 'weather_code']
    .map((v) => `${v}_previous_day1`)
    .join(',');
  const url =
    `https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&hourly=${vars}&start_date=${START}&end_date=${END}&timeformat=unixtime&timezone=GMT`;
  const data = JSON.parse(await cached(`fc-${id}.json`, url));
  if (!data.hourly) throw new Error(`forecast for ${id}: ${JSON.stringify(data).slice(0, 200)}`);
  return data.hourly as Hourly;
}

interface Tally {
  fogHours: number;
  clearHours: number;
  hitsMed: number; // fog seen, score said medium or high
  hitsHigh: number; // fog seen, score said high
  falseMed: number; // no fog, score said medium or high
  falseHigh: number;
  hitsModel: number; // fog seen, model visibility < 1 km
  falseModel: number;
  hitsNoHint: number; // same score without the fog-spell hint, medium or high
  falseNoHint: number;
}

const empty = (): Tally => ({ fogHours: 0, clearHours: 0, hitsMed: 0, hitsHigh: 0, falseMed: 0, falseHigh: 0, hitsModel: 0, falseModel: 0, hitsNoHint: 0, falseNoHint: 0 });

function add(a: Tally, b: Tally) {
  for (const k of Object.keys(a) as (keyof Tally)[]) a[k] += b[k];
}

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '–');

async function main() {
  const rows: { name: string; t: Tally }[] = [];
  const total = empty();
  for (const s of STATIONS) {
    const obs = await observed(s.id);
    if (!Number.isFinite(obs.lat)) {
      console.log(`${s.id}: no observations, skipped`);
      continue;
    }
    const fc = await forecastDay1(s.id, obs.lat, obs.lon);
    const t = empty();
    fc.time.forEach((time, i) => {
      if (istHour(time) > 10) return;
      const seen = obs.vis.get(time);
      if (seen === undefined) return;
      const get = (k: string) => fc[`${k}_previous_day1`]?.[i] ?? null;
      const temp = get('temperature_2m');
      const dew = get('dew_point_2m');
      const rh = get('relative_humidity_2m');
      const wind = get('wind_speed_10m');
      if (temp === null || dew === null || rh === null || wind === null) return;
      const modelVis = get('visibility');
      // Fog-spell hint, exactly as the app gets it live: was there fog at this airport
      // between 00:00 and 10:59 India time on the previous day?
      const prevMidnight = time - istHour(time) * 3600 - 86400;
      let fogPreviousMorning: boolean | null = null;
      for (let k = 0; k < 11; k++) {
        const v = obs.vis.get(prevMidnight + k * 3600);
        if (v === undefined) continue;
        fogPreviousMorning = (fogPreviousMorning ?? false) || v < FOG_M;
      }
      const input = {
        tempC: temp, dewPointC: dew, humidity: rh, windKmh: wind, localHour: istHour(time),
        modelVisibilityM: modelVis, weatherCode: get('weather_code'),
      };
      const r = fogRisk({ ...input, fogPreviousMorning });
      const rNoHint = fogRisk(input);
      const fog = seen < FOG_M;
      const med = r.level !== 'low';
      const high = r.level === 'high';
      const modelFog = modelVis !== null && modelVis < FOG_M;
      if (fog) {
        t.fogHours++;
        if (med) t.hitsMed++;
        if (high) t.hitsHigh++;
        if (modelFog) t.hitsModel++;
        if (rNoHint.level !== 'low') t.hitsNoHint++;
      } else {
        t.clearHours++;
        if (med) t.falseMed++;
        if (high) t.falseHigh++;
        if (modelFog) t.falseModel++;
        if (rNoHint.level !== 'low') t.falseNoHint++;
      }
    });
    rows.push({ name: `${s.name} (${s.id})`, t });
    add(total, t);
  }
  rows.push({ name: '**All airports**', t: total });

  const lines = [
    `| Airport | Hours scored | Fog hours seen | Caught (medium or high) | Caught as high | Caught by model visibility | Clear hours correctly "low" | Wrong warnings (medium or high) | Wrong warnings if you warned every hour |`,
    `|---|---|---|---|---|---|---|---|---|`,
    ...rows.map(({ name, t }) =>
      `| ${name} | ${t.fogHours + t.clearHours} | ${t.fogHours} | ${pct(t.hitsMed, t.fogHours)} | ${pct(t.hitsHigh, t.fogHours)} | ${pct(t.hitsModel, t.fogHours)} | ${pct(t.clearHours - t.falseMed, t.clearHours)} | ${pct(t.falseMed, t.hitsMed + t.falseMed)} | ${pct(t.clearHours, t.fogHours + t.clearHours)} |`,
    ),
  ];
  const T = total;
  const pss = (h: number, f: number) => (h / T.fogHours - f / T.clearHours).toFixed(2);
  lines.push(
    '',
    `| All airports | Caught | Clear hours wrongly warned | Wrong warnings | Skill (caught minus wrongly warned) |`,
    `|---|---|---|---|---|`,
    `| Forecast ingredients only | ${pct(T.hitsNoHint, T.fogHours)} | ${pct(T.falseNoHint, T.clearHours)} | ${pct(T.falseNoHint, T.hitsNoHint + T.falseNoHint)} | ${pss(T.hitsNoHint, T.falseNoHint)} |`,
    `| + fog-spell hint (WinterWise) | ${pct(T.hitsMed, T.fogHours)} | ${pct(T.falseMed, T.clearHours)} | ${pct(T.falseMed, T.hitsMed + T.falseMed)} | ${pss(T.hitsMed, T.falseMed)} |`,
    `| WinterWise, "high" only | ${pct(T.hitsHigh, T.fogHours)} | ${pct(T.falseHigh, T.clearHours)} | ${pct(T.falseHigh, T.hitsHigh + T.falseHigh)} | ${pss(T.hitsHigh, T.falseHigh)} |`,
    `| Model visibility under 1 km | ${pct(T.hitsModel, T.fogHours)} | ${pct(T.falseModel, T.clearHours)} | ${pct(T.falseModel, T.hitsModel + T.falseModel)} | ${pss(T.hitsModel, T.falseModel)} |`,
    `| Warn every night | 100% | 100% | ${pct(T.clearHours, T.fogHours + T.clearHours)} | 0.00 |`,
  );
  console.log(lines.join('\n'));
  writeFileSync(join(CACHE, 'result.json'), JSON.stringify({ rows, generated: new Date().toISOString() }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
