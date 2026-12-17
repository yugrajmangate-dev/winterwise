import type { PointForecast } from '../core/planner';
import { getJson, UpstreamError } from './http';

interface OmHourly {
  time: number[];
  temperature_2m: (number | null)[];
  dew_point_2m: (number | null)[];
  relative_humidity_2m: (number | null)[];
  wind_speed_10m: (number | null)[];
  visibility?: (number | null)[];
  weather_code?: (number | null)[];
}

interface OmLocation {
  hourly?: OmHourly;
}

const VARS = 'temperature_2m,dew_point_2m,relative_humidity_2m,wind_speed_10m,visibility,weather_code';

/** Fill gaps in a numeric series with the nearest earlier value (or the next one at the start). */
export function fillGaps(xs: (number | null)[]): number[] {
  const firstReal = xs.find((x): x is number => x !== null) ?? 0;
  let last = firstReal;
  return xs.map((x) => {
    if (x === null) return last;
    last = x;
    return x;
  });
}

export function toPointForecast(h: OmHourly): PointForecast {
  return {
    times: h.time,
    tempC: fillGaps(h.temperature_2m),
    dewPointC: fillGaps(h.dew_point_2m),
    humidity: fillGaps(h.relative_humidity_2m),
    windKmh: fillGaps(h.wind_speed_10m),
    visibilityM: h.visibility,
    weatherCode: h.weather_code,
  };
}

/**
 * Hourly forecast for many points in one call (Open-Meteo, free, no key).
 * Times come back as UTC epoch seconds.
 */
export async function hourlyForecasts(
  points: { lat: number; lon: number }[],
  forecastDays = 3,
): Promise<PointForecast[]> {
  if (points.length === 0) return [];
  const lat = points.map((p) => p.lat.toFixed(3)).join(',');
  const lon = points.map((p) => p.lon.toFixed(3)).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&hourly=${VARS}&timeformat=unixtime&timezone=GMT&forecast_days=${forecastDays}&past_days=1`;
  const data = await getJson<OmLocation | OmLocation[]>('forecast', url, 15000);
  const list = Array.isArray(data) ? data : [data];
  if (list.length !== points.length) {
    throw new UpstreamError('forecast', `expected ${points.length} locations, got ${list.length}`);
  }
  return list.map((loc) => {
    if (!loc.hourly) throw new UpstreamError('forecast', 'missing hourly data');
    return toPointForecast(loc.hourly);
  });
}
