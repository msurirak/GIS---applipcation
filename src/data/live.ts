// Fetching the extra data: ArcGIS layers (BMA, OpenStreetMap), ThaiWater live readings, OpenStreetMap
// pumping stations (Overpass) and GISTDA flood recurrence. Results are cached for the session.
import { GISTDA_RECURRENCE, OVERPASS, THAIWATER } from './sources.ts';

const mem = new Map<string, { t: number; v: Promise<unknown> }>();

/** Runs `make` once per `ttlMs`; failures are not cached. */
export function cached<T>(key: string, ttlMs: number, make: () => Promise<T>): Promise<T> {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v as Promise<T>;
  const v = make();
  mem.set(key, { t: Date.now(), v });
  v.catch(() => { if (mem.get(key)?.v === v) mem.delete(key); });
  return v;
}

export async function getJSON<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), init.timeoutMs ?? 30000);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal });
    if (!r.ok) throw new Error(`${r.status} ${r.statusText || 'error'}`);
    return (await r.json()) as T;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('timed out');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- ArcGIS REST
export interface ArcGeometry { x?: number; y?: number; paths?: number[][][]; rings?: number[][][] }
export interface ArcFeature { attributes: Record<string, unknown>; geometry?: ArcGeometry }

/** All features of a layer (pages through results), with geometry in WGS84. */
export async function arcQuery(layerUrl: string, params: Record<string, string | number | boolean> = {}): Promise<ArcFeature[]> {
  const out: ArcFeature[] = [];
  let offset = 0;
  for (let page = 0; page < 30; page++) {
    const p = new URLSearchParams({ where: '1=1', outFields: '*', returnGeometry: 'true', outSR: '4326', f: 'json' });
    for (const [k, v] of Object.entries(params)) p.set(k, String(v));
    if (page > 0) p.set('resultOffset', String(offset));
    const j = await getJSON<{ features?: ArcFeature[]; exceededTransferLimit?: boolean; error?: { message?: string } }>(`${layerUrl}/query?${p}`);
    if (j.error) throw new Error(j.error.message || 'query failed');
    const f = j.features || [];
    out.push(...f);
    if (!j.exceededTransferLimit || !f.length) break;
    offset += f.length;
  }
  return out;
}

/** Server-side statistics grouped by one field: { groupValue: { outName: value } }. */
export async function arcStats(layerUrl: string, groupBy: string, stats: { type: 'count' | 'sum' | 'avg' | 'max' | 'min'; field: string; out: string }[], where = '1=1') {
  const p = new URLSearchParams({
    where, groupByFieldsForStatistics: groupBy, f: 'json',
    outStatistics: JSON.stringify(stats.map((s) => ({ statisticType: s.type, onStatisticField: s.field, outStatisticFieldName: s.out }))),
  });
  const j = await getJSON<{ features?: ArcFeature[]; error?: { message?: string } }>(`${layerUrl}/query?${p}`);
  if (j.error) throw new Error(j.error.message || 'statistics failed');
  const res: Record<string, Record<string, number>> = {};
  for (const f of j.features || []) {
    const a = f.attributes;
    // services differ in the case they return the output names in
    const lower: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(a)) lower[k.toLowerCase()] = v;
    const key = String(lower[groupBy.toLowerCase()] ?? '');
    res[key] = Object.fromEntries(stats.map((s) => [s.out, Number(lower[s.out.toLowerCase()] ?? 0)]));
  }
  return res;
}

// ---------------------------------------------------------------- ThaiWater
type TW = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : null; };
const both = (o: TW | undefined) => ({ th: String(o?.th || o?.en || '').trim(), en: String(o?.en || o?.th || '').trim() });

export interface WaterLevelStation {
  id: number; code: string; name: { th: string; en: string }; lon: number; lat: number;
  msl: number | null; prev: number | null; bank: number | null; ground: number | null; pct: number | null;
  situation: number | null; diffBank: number | null; river: string; basin: { th: string; en: string };
  province: { th: string; en: string }; amphoe: { th: string; en: string }; tambon: { th: string; en: string };
  agency: { th: string; en: string }; time: string;
}

/** Latest reading of every telemetered water-level station in Thailand (about 800). */
export function loadWaterLevels(): Promise<WaterLevelStation[]> {
  return cached('tw-wl', 10 * 60e3, async () => {
    const j = await getJSON<{ data?: TW[] }>(`${THAIWATER}/provinces/waterlevel`, { timeoutMs: 40000 });
    const out: WaterLevelStation[] = [];
    for (const x of j.data || []) {
      const s = x.station || {};
      const lat = num(s.tele_station_lat), lon = num(s.tele_station_long);
      if (lat === null || lon === null || lat < 4 || lat > 22 || lon < 96 || lon > 107) continue;
      out.push({
        id: Number(s.id ?? x.id), code: String(s.tele_station_oldcode || ''), name: both(s.tele_station_name), lon, lat,
        msl: num(x.waterlevel_msl), prev: num(x.waterlevel_msl_previous), bank: num(s.min_bank), ground: num(s.ground_level),
        pct: num(x.storage_percent), situation: num(x.situation_level), diffBank: num(x.diff_wl_bank),
        river: String(x.river_name || ''), basin: both(x.basin?.basin_name), province: both(x.geocode?.province_name),
        amphoe: both(x.geocode?.amphoe_name), tambon: both(x.geocode?.tumbon_name), agency: both(x.agency?.agency_shortname), time: String(x.waterlevel_datetime || ''),
      });
    }
    return out;
  });
}

export interface RainStation { id: number; name: { th: string; en: string }; lon: number; lat: number; mm: number; time: string; agency: { th: string; en: string }; province: { th: string; en: string }; amphoe: { th: string; en: string } }

/** Rain in the last 24 hours at every rain gauge ThaiWater collects (about 5,000; a ~5 MB download). */
export function loadRain24h(): Promise<RainStation[]> {
  return cached('tw-rain', 10 * 60e3, async () => {
    const j = await getJSON<{ data?: TW[] }>(`${THAIWATER}/public/rain_24h`, { timeoutMs: 60000 });
    const out: RainStation[] = [];
    for (const x of j.data || []) {
      const s = x.station || {};
      const lat = num(s.tele_station_lat), lon = num(s.tele_station_long), mm = num(x.rain_24h);
      if (lat === null || lon === null || mm === null || mm < 0 || mm > 1000 || lat < 4 || lat > 22 || lon < 96 || lon > 107) continue;
      out.push({ id: Number(s.id ?? x.id), name: both(s.tele_station_name), lon, lat, mm, time: String(x.rainfall_datetime || ''), agency: both(x.agency?.agency_shortname), province: both(x.geocode?.province_name), amphoe: both(x.geocode?.amphoe_name) });
    }
    return out;
  });
}

// ---------------------------------------------------------------- OpenStreetMap pumping stations (Overpass)
export interface OsmPump { id: string; lon: number; lat: number; name: string; nameEn: string; kind: string; operator: string; capacity: string }
const OSM_KEY = 'bfs.osmPumps.v1';
const WEEK = 7 * 24 * 3600e3;

/** Every man_made=pumping_station in and around Thailand. Kept in the browser for a week, because the
 *  public Overpass servers are shared and often busy. */
export function loadOsmPumps(): Promise<OsmPump[]> {
  return cached('osm-pumps', 3600e3, async () => {
    try {
      const c = JSON.parse(localStorage.getItem(OSM_KEY) || 'null') as { t: number; items: OsmPump[] } | null;
      if (c && Date.now() - c.t < WEEK && c.items?.length) return c.items;
    } catch { /* storage unavailable */ }
    const q = '[out:json][timeout:90][bbox:5.6,97.3,20.5,105.7];nwr["man_made"="pumping_station"];out center tags;';
    let lastErr: unknown = null;
    for (const server of OVERPASS) {
      try {
        const j = await getJSON<{ elements?: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] }>(server, {
          method: 'POST', body: `data=${encodeURIComponent(q)}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeoutMs: 100000,
        });
        if (!j.elements) throw new Error('busy');
        const items: OsmPump[] = [];
        for (const e of j.elements) {
          const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
          if (lat == null || lon == null) continue;
          const tg = e.tags || {};
          const cap = Object.entries(tg).filter(([k]) => /capacity|flow|rate/.test(k)).map(([k, v]) => `${k}=${v}`).join('; ');
          items.push({ id: `${e.type}/${e.id}`, lon, lat, name: tg.name || tg['name:th'] || '', nameEn: tg['name:en'] || '', kind: tg.pumping_station || tg.substance || '', operator: tg.operator || '', capacity: cap });
        }
        try { localStorage.setItem(OSM_KEY, JSON.stringify({ t: Date.now(), items })); } catch { /* too big or unavailable */ }
        return items;
      } catch (e) { lastErr = e; }
    }
    console.warn('Overpass:', lastErr);
    throw new Error('the public OpenStreetMap servers are busy right now; switch the layer off and on again later');
  });
}

// ---------------------------------------------------------------- GISTDA flood recurrence (optional key)
const GISTDA_KEY = ((import.meta.env.VITE_GISTDA_API_KEY as string | undefined) || '').trim();
export const hasGistda = () => GISTDA_KEY.length > 10;

/** Flood recurrence at a point (GISTDA, 2011–2023). Returns the flattened answer, or null without a key. */
export function floodRecurrence(lon: number, lat: number): Promise<[string, string][] | null> {
  if (!hasGistda()) return Promise.resolve(null);
  const key = `gistda/${lon.toFixed(4)}/${lat.toFixed(4)}`;
  return cached(key, 3600e3, async () => {
    const j = await getJSON<unknown>(`${GISTDA_RECURRENCE}?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&api_key=${encodeURIComponent(GISTDA_KEY)}`, { timeoutMs: 20000 });
    const rows: [string, string][] = [];
    const walk = (o: unknown, path: string) => {
      if (rows.length >= 10) return;
      if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) walk(v, path ? `${path}.${k}` : k);
      else if (Array.isArray(o)) o.slice(0, 3).forEach((v, i) => walk(v, `${path}[${i}]`));
      else if (o !== null && o !== undefined && o !== '' && !/geom|coordinates|^type$/i.test(path)) rows.push([path.replace(/^(data|features\[0\]|properties)\.?/g, ''), String(o)]);
    };
    walk(j, '');
    return rows;
  });
}

// ---------------------------------------------------------------- small geometry helpers
export const kmBetween = (a: [number, number], b: [number, number]) => {
  const dx = (a[0] - b[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180), dy = (a[1] - b[1]) * 110.57;
  return Math.hypot(dx, dy);
};

/** Nearest item to a point (with its distance in km), or null when there is none within `maxKm`. */
export function nearest<T extends { lon: number; lat: number }>(items: T[], lon: number, lat: number, maxKm = Infinity): { item: T; km: number } | null {
  let best: T | null = null, bd = Infinity;
  for (const it of items) {
    const d = kmBetween([lon, lat], [it.lon, it.lat]);
    if (d < bd) { bd = d; best = it; }
  }
  return best && bd <= maxKm ? { item: best, km: bd } : null;
}
