// Turns a place name into coordinates and a time zone, using Open-Meteo's free
// geocoding service (no key, no account, data from GeoNames).
// This is the only request the site makes; the sun times are all worked out in the browser.

export interface Place {
  name: string;
  /** Region and country, e.g. "Québec, Canada". */
  detail: string;
  latitude: number;
  longitude: number;
  timeZone: string;
}

export const GEOCODER = 'https://geocoding-api.open-meteo.com';

interface ApiResult {
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  country?: string;
  admin1?: string;
}

export function toPlaces(results: ApiResult[] | undefined): Place[] {
  return (results ?? [])
    .filter((r) => r.timezone)
    .map((r) => ({
      name: r.name,
      detail: [r.admin1, r.country].filter((x) => x && x !== r.name).join(', '),
      latitude: r.latitude,
      longitude: r.longitude,
      timeZone: r.timezone!,
    }));
}

export async function searchPlaces(query: string, language: string, signal?: AbortSignal): Promise<Place[]> {
  const url = new URL('/v1/search', GEOCODER);
  url.searchParams.set('name', query.trim());
  url.searchParams.set('count', '6');
  url.searchParams.set('language', language);
  url.searchParams.set('format', 'json');
  const response = await fetch(url, { signal, referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`Search failed: ${response.status}`);
  const body = (await response.json()) as { results?: ApiResult[] };
  return toPlaces(body.results);
}
