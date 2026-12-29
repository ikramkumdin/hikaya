'use client';
/**
 * Where your memories happened: coordinates typed in a memory ("9.08° N, 38.76° E"), or its place name looked up
 * once on OpenStreetMap (Nominatim) and remembered on this device.
 */
export type Spot = { lat: number; lon: number; country?: string; cc?: string };

/** "9.08° N, 38.76° E", "9.08, 38.76", "-1.29 36.82" → numbers */
export function parseCoords(s?: string): Spot | undefined {
  if (!s) return undefined;
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?[\s,;]+(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?/i);
  if (!m) return undefined;
  let lat = Number(m[1]), lon = Number(m[3]);
  if (m[2]?.toUpperCase() === 'S') lat = -Math.abs(lat);
  if (m[4]?.toUpperCase() === 'W') lon = -Math.abs(lon);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return undefined;
  return { lat, lon };
}
export const formatCoords = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? 'W' : 'E'}`;

const KEY = 'hk-geo';
let cache: Record<string, Spot | null> | null = null;
function load() {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { cache = {}; }
  return cache!;
}
function remember(q: string, v: Spot | null) {
  load()[q] = v;
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* full: looks it up again next time */ }
}
export const known = (q: string, cc?: string) => load()[q.trim().toLowerCase() + (cc ? `@${cc.toLowerCase()}` : '')];

// Nominatim asks for at most one request a second
let queue: Promise<unknown> = Promise.resolve();
/** `cc`: look only inside this country (two-letter code), for names that also exist elsewhere */
export function lookup(q: string, cc?: string): Promise<Spot | null> {
  const key = q.trim().toLowerCase() + (cc ? `@${cc.toLowerCase()}` : '');
  if (!key) return Promise.resolve(null);
  const hit = load()[key];
  if (hit !== undefined) return Promise.resolve(hit);
  const job = queue.then(async () => {
    const again = load()[key];
    if (again !== undefined) return again;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=en${cc ? `&countrycodes=${cc.toLowerCase()}` : ''}&q=${encodeURIComponent(q)}`);
      if (!r.ok) return null; // try again another time
      const [hitRow] = (await r.json()) as { lat: string; lon: string; address?: { country?: string; country_code?: string } }[];
      const v: Spot | null = hitRow ? { lat: Number(hitRow.lat), lon: Number(hitRow.lon), country: hitRow.address?.country, cc: hitRow.address?.country_code?.toUpperCase() } : null;
      remember(key, v);
      return v;
    } catch {
      return null;
    } finally {
      await new Promise((res) => setTimeout(res, 1100));
    }
  });
  queue = job;
  return job;
}

/** the country a point is in (for points you placed yourself), looked up once */
export async function countryAt(lat: number, lon: number): Promise<Pick<Spot, 'country' | 'cc'> | null> {
  const key = `@${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = load()[key];
  if (hit !== undefined) return hit;
  const job = queue.then(async () => {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=3&accept-language=en&lat=${lat}&lon=${lon}`);
      const d = r.ok ? ((await r.json()) as { address?: { country?: string; country_code?: string } }) : undefined;
      const v = d?.address?.country ? { lat, lon, country: d.address.country, cc: d.address.country_code?.toUpperCase() } : null;
      remember(key, v);
      return v;
    } catch {
      return null;
    } finally {
      await new Promise((res) => setTimeout(res, 1100));
    }
  });
  queue = job;
  return job;
}
