import { getJson } from './http';

export interface Place {
  name: string;
  /** e.g. "Uttar Pradesh" */
  region: string;
  lat: number;
  lon: number;
}

interface OmGeo {
  results?: { name: string; admin1?: string; latitude: number; longitude: number; country_code?: string }[];
}

/** Search Indian places by name (Open-Meteo geocoding, free, no key). */
export async function searchPlaces(query: string, count = 5): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}` +
    `&count=${count}&language=en&format=json&countryCode=IN`;
  const data = await getJson<OmGeo>('geocoding', url);
  return (data.results ?? []).map((r) => ({
    name: r.name,
    region: r.admin1 ?? '',
    lat: r.latitude,
    lon: r.longitude,
  }));
}
