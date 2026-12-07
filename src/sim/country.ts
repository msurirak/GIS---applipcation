// The whole-Thailand model: the country on ~2.8 km cells (pre-built fill tables and face heights from
// 90 m elevation, rivers cut in), and optionally one fine area (180 m cells built here from 30 m ground)
// where floods are common, nested inside it. Built by scripts/build-thailand.mjs into public/sim/th/.
import { FloodEngine, shareBelowFast, depthSumFast, type EngineConfig, type EngineDistrict } from './engine.ts';
import { GpuFloodEngine } from './gpu.ts';
import { buildLevel, NO_DATA, type Factor, type Level } from './level.ts';
import { decodePack } from './pack.ts';
import { gunzipIfNeeded, type Fine } from './terrain.ts';
import { edgeLevels } from './grid.ts';

export interface CountryPatchInfo {
  id: string; name: { en: string | null; th: string | null }; lon0: number; lat1: number; size: number;
  cx0: number; cy0: number; cells: number; proneKm2: number; bytes: number; biggestRiverKm2: number;
}
export interface CountryIndex {
  built: string;
  grid: { lon0: number; lat1: number; cell: number; nx: number; ny: number; dx: number; dy: number };
  patches: CountryPatchInfo[];
  inflows: { lon: number; lat: number; q: number; mekong?: boolean }[];
  settings: Record<string, string>;
  sources: { name: string; by: string; url: string }[];
}

/** A fine area's name; two areas in the same province are told apart by where they lie. */
export function patchLabel(p: CountryPatchInfo, all: CountryPatchInfo[], lang: 'en' | 'th') {
  const name = (lang === 'th' ? p.name.th : p.name.en) || p.name.en || p.id;
  const twin = all.find((o) => o !== p && o.name.en === p.name.en);
  if (!twin) return name;
  const dx = p.lon0 - twin.lon0, dy = p.lat1 - twin.lat1;
  const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? ['east', 'ตะวันออก'] : ['west', 'ตะวันตก']) : dy > 0 ? ['north', 'เหนือ'] : ['south', 'ใต้'];
  return lang === 'th' ? `${name} (${dir[1]})` : `${name} (${dir[0]})`;
}

export interface Gauge { lon: number; lat: number; mm: number }
export interface CountryScenario {
  hours: number; // how long to simulate
  /** live: the last 24 h at the rain gauges, spread between them and falling evenly over the first 24 h;
   *  uniform: the same rain everywhere in the model area */
  rain: { kind: 'live'; gauges: Gauge[] } | { kind: 'uniform'; mm: number; overH: number };
  ground: 'dry' | 'normal' | 'wet'; // how much the ground soaks up (assumed curve numbers)
  patch: string | null; // fine area to run inside the country
  /** drainage pumping stations: where, and how much they pump (m3/s) */
  pumps?: { lon: number; lat: number; q: number }[];
}
/** SCS curve numbers assumed for mixed farmland, forest and towns, by how wet the ground already is */
export const GROUND_CN = { dry: 70, normal: 80, wet: 90 } as const;
const MANNING = 0.035; // rivers and open floodplain
const SUB = 600; // s: how often the country hands water levels to the fine area
const GAUGE_KM = 50; // rain is spread up to 50 km from the nearest gauge
/** s run without rain before the scenario, so rivers settle from their starting level and the water
 *  flowing in; flooding is counted from there */
export const SPIN = 12 * 3600;

export interface CountryLevelInfo { name: 'country' | 'patch'; id?: string; lon0: number; lat1: number; cell: number; nx: number; ny: number }
export interface CountryStats {
  t: number;
  floodedKm2: number; // newly flooded land in Thailand on the country cells (more than 10 cm of water)
  patchKm2: number | null; // the same inside the fine area, from its own cells
  deepest: number; // m, deepest new water on river plains (fine area if any, else country)
  depth90: number; // m, 9 in 10 km2 of newly flooded land are under less than this (fine area if any, else Thailand)
  rainM3: number; inflowM3: number; outflowM3: number; surfaceM3: number;
  pumpedM3: number; // taken out by pumping stations (country cells; fine area cells when one ran)
}
/** Per cell: share of the land newly under more than 10 cm of water (0-255), mean depth there (dm). */
export interface CountryFrameLevel { flooded: Uint8Array; depth: Uint8Array }

// ---------------------------------------------------------------- data
export interface CountryData { index: CountryIndex; level: Level; start: Float32Array; sources: Float32Array; prone: Uint8Array; thai: Uint8Array }
export interface PatchData { info: CountryPatchInfo; level: Level; start: Float32Array }

async function getBin(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return gunzipIfNeeded(await r.arrayBuffer());
}

let countryLoad: Promise<CountryData> | null = null;
/** The country model (loaded once). */
export function loadCountry(base: string): Promise<CountryData> {
  return (countryLoad ??= (async () => {
    const r = await fetch(`${base}sim/th/index.json`);
    if (!r.ok) throw new Error('The Thailand model files are not there yet');
    return parseCountry((await r.json()) as CountryIndex, await getBin(`${base}sim/th/country.bin`));
  })().catch((e) => { countryLoad = null; throw e; }));
}

/** The country model from its index and (unzipped) country.bin. */
export function parseCountry(index: CountryIndex, buf: ArrayBuffer): CountryData {
  const { meta, arrays: a } = decodePack(buf);
  const m = meta as { lon0: number; lat1: number; cell: number; nx: number; ny: number; dx: number; dy: number; M: number; L: number; factor: number };
  const n = m.nx * m.ny;
  const level: Level = {
    name: 'country', factor: m.factor as Factor, sub: 1, fx0: 0, fy0: 0, nx: m.nx, ny: m.ny, n, M: m.M, L: m.L,
    dx: m.dx, dy: m.dy, lon0: m.lon0, lat1: m.lat1, cell: m.cell,
    district: new Uint8Array(n), fixed: a.fixed as Uint8Array, canalFrac: new Float32Array(n), sig: new Float32Array(n).fill(1),
    zLow: a.zLow as Float32Array, tEta: a.tEta as Float32Array, tVol: a.tVol as Float32Array, top: a.top as Float32Array,
    sN: a.sN as Uint16Array, sEta: a.sEta as Float32Array, zRef: a.zRef as Float32Array, landArea: a.landArea as Float32Array,
    sillX: a.sillX as Float32Array, sillY: a.sillY as Float32Array,
  };
  return { index, level, start: a.start as Float32Array, sources: a.sources as Float32Array, prone: a.prone as Uint8Array, thai: a.thai as Uint8Array };
}

const patchLoads = new Map<string, Promise<PatchData>>();
/** A fine area: its 30 m ground turned into 180 m cells (built once, then kept). */
export function loadPatch(base: string, info: CountryPatchInfo): Promise<PatchData> {
  let p = patchLoads.get(info.id);
  if (!p) {
    p = (async () => parsePatch(info, await getBin(`${base}sim/th/patch-${info.id}.bin`)))().catch((e) => { patchLoads.delete(info.id); throw e; });
    patchLoads.set(info.id, p);
  }
  return p;
}

/** A fine area from its (unzipped) patch file: 30 m ground turned into 180 m cells. */
export function parsePatch(info: CountryPatchInfo, buf: ArrayBuffer): PatchData {
  const { meta, arrays: a } = decodePack(buf);
  const m = meta as { lon0: number; lat1: number; cell: number; nx: number; ny: number; dx: number; dy: number; factor: number };
  const n = m.nx * m.ny;
  const fine: Fine = { nx: m.nx, ny: m.ny, z: a.z as Int32Array, w: a.w as Uint8Array, d: new Uint8Array(n), cf: new Uint8Array(n) };
  const level = buildLevel(fine, { nx: m.nx, ny: m.ny, lon0: m.lon0, lat1: m.lat1, cell: m.cell, dx: m.dx, dy: m.dy },
    { name: 'patch', factor: m.factor as Factor, fx0: 0, fy0: 0, nx: m.nx / m.factor, ny: m.ny / m.factor },
    { crest: -100, sigma: Float32Array.of(1), coastWall: null });
  return { info, level, start: a.start as Float32Array };
}

// ---------------------------------------------------------------- rain
/** mm/h per cell: live gauges spread by inverse distance (up to 50 km away) over 24 h, or uniform rain. */
export function rainMap(level: Level, s: CountryScenario): { rate: Float32Array; hours: number } {
  const n = level.n, rate = new Float32Array(n);
  if (s.rain.kind === 'uniform') {
    const r = s.rain.mm / s.rain.overH;
    for (let i = 0; i < n; i++) if (!level.fixed[i]) rate[i] = r;
    return { rate, hours: s.rain.overH };
  }
  // gauges binned by 0.5° for the search
  const B = 0.5, bins = new Map<string, Gauge[]>();
  for (const g of s.rain.gauges) { const k = `${Math.floor(g.lon / B)},${Math.floor(g.lat / B)}`; let l = bins.get(k); if (!l) bins.set(k, (l = [])); l.push(g); }
  const kmLat = 111.32;
  for (let y = 0; y < level.ny; y++) {
    const lat = level.lat1 - (y + 0.5) * level.cell, kmLon = kmLat * Math.cos((lat * Math.PI) / 180);
    for (let x = 0; x < level.nx; x++) {
      const i = y * level.nx + x;
      if (level.fixed[i]) continue;
      const lon = level.lon0 + (x + 0.5) * level.cell;
      const bx = Math.floor(lon / B), by = Math.floor(lat / B);
      let wsum = 0, vsum = 0, nearest = Infinity;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        for (const g of bins.get(`${bx + dx},${by + dy}`) || []) {
          const d = Math.hypot((g.lon - lon) * kmLon, (g.lat - lat) * kmLat);
          if (d > GAUGE_KM) continue;
          nearest = Math.min(nearest, d);
          const w = 1 / Math.max(1, d * d);
          wsum += w; vsum += w * g.mm;
        }
      }
      if (wsum > 0) rate[i] = vsum / wsum / 24;
    }
  }
  return { rate, hours: 24 };
}

// ---------------------------------------------------------------- set-up
function config(level: Level, start: Float32Array, sources: Float32Array | null, s: CountryScenario, frames: number, dtMax: number, boundary: EngineConfig['boundary']): EngineConfig {
  const ground: EngineDistrict = { runoff: 0.5, cn: GROUND_CN[s.ground], inletCap: 0, pipeCapClean: 0, clog: 0, pumpCap: 0, storageCap: 0, initialFill: 0 };
  const { rate, hours } = rainMap(level, s);
  return {
    duration: SPIN + s.hours * 3600, frames, riverStage: 0, seaLevel: 0, dikeCrest: -100, manning: MANNING, pumpRiverLoss: 0, dtMax,
    districts: [ground], links: [],
    rain: [{ mask: null, rateMap: rate, rate: 1, start: SPIN, duration: hours * 3600, profile: 'steady' }],
    boundary, outsideDrain: 0, startLevel: start, sources,
  };
}

/** Edge cells of the fine area and the country cell over each of them. */
function patchLinks(patch: Level, country: Level) {
  const cells: number[] = [], parent: number[] = [];
  for (let y = 0; y < patch.ny; y++) for (let x = 0; x < patch.nx; x++) {
    if (x > 0 && y > 0 && x < patch.nx - 1 && y < patch.ny - 1) continue;
    const i = y * patch.nx + x;
    if (patch.fixed[i]) continue;
    const lon = patch.lon0 + (x + 0.5) * patch.cell, lat = patch.lat1 - (y + 0.5) * patch.cell;
    const cx = Math.floor((lon - country.lon0) / country.cell), cy = Math.floor((country.lat1 - lat) / country.cell);
    if (cx < 0 || cy < 0 || cx >= country.nx || cy >= country.ny) continue;
    cells.push(i); parent.push(cy * country.nx + cx);
  }
  return { cells: Uint32Array.from(cells), parent: Uint32Array.from(parent) };
}

/** Share of each cell's land under more than 10 cm of water. */
function floodedShares(e: FloodEngine) {
  const g = e.g, out = new Float32Array(g.n);
  for (let i = 0; i < g.n; i++) if (!e.fixed[i] && g.sN[i] && g.zRef[i] < NO_DATA * 0.5) out[i] = shareBelowFast(g, i, e.eta[i] - 0.1);
  return out;
}

export class CountrySimulation {
  readonly engines: FloodEngine[] = [];
  readonly info: CountryLevelInfo[] = [];
  readonly frameDt: number;
  private base: Float32Array[] = []; // flooded shares once the rivers have settled
  private links: { parent: Uint32Array } | null = null;
  private thai: Uint8Array;
  private prone: Uint8Array;

  constructor(country: CountryData, patch: PatchData | null, s: CountryScenario, frames: number, gpu: GPUDevice | null) {
    const make = (lv: Level, cfg: EngineConfig) => (gpu ? new GpuFloodEngine(gpu, lv, cfg) : new FloodEngine(lv, cfg));
    const c = country.level;
    this.thai = country.thai;
    this.prone = country.prone;
    this.engines.push(make(c, config(c, country.start, country.sources, s, frames, 300, null)));
    this.info.push({ name: 'country', lon0: c.lon0, lat1: c.lat1, cell: c.cell, nx: c.nx, ny: c.ny });
    if (patch) {
      const p = patch.level, l = patchLinks(p, c);
      this.links = { parent: l.parent };
      this.engines.push(make(p, config(p, patch.start, null, s, frames, 60, { cells: l.cells, times: [0], levels: [edgeLevels(this.engines[0], l.parent)] })));
      this.info.push({ name: 'patch', id: patch.info.id, lon0: p.lon0, lat1: p.lat1, cell: p.cell, nx: p.nx, ny: p.ny });
    }
    this.frameDt = (s.hours * 3600) / frames;
    this.pumps = s.pumps;
  }

  /** time the scenario starts (after the rivers have settled) */
  readonly t0 = SPIN;

  /** Runs the rivers without rain until the scenario starts; water then on the land is not counted as flooding. */
  async spinUp() {
    while (await this.advanceChunkAsync(this.t0));
    await this.sync();
    this.base = this.engines.map((e) => floodedShares(e));
    // pumping stations start with the rain and only take water above what is there now
    if (this.pumps?.length) for (const e of this.engines) {
      const g = e.g, rate = new Float32Array(g.n), area = g.dx * g.dy;
      let on = 0;
      for (const p of this.pumps) {
        const x = Math.floor((p.lon - g.lon0) / g.cell), y = Math.floor((g.lat1 - p.lat) / g.cell);
        if (x < 0 || y < 0 || x >= g.nx || y >= g.ny) continue;
        const i = y * g.nx + x;
        if (e.fixed[i]) continue;
        rate[i] += p.q / area; on++;
      }
      if (on) e.setPumps(rate, Float32Array.from(e.V, (v) => v + 1e-4));
      this.pumpsOn.push(on);
    }
  }
  /** pumping stations placed on each level */
  readonly pumpsOn: number[] = [];
  private pumps: CountryScenario['pumps'];

  get steps() { return this.engines.reduce((a, e) => a + e.steps, 0); }
  get gpu() { return this.engines[0] instanceof GpuFloodEngine; }

  private go(e: FloodEngine, t: number) { return e instanceof GpuFloodEngine ? e.advanceAsync(t) : Promise.resolve(e.advance(t)); }

  /** Advances by up to SUB seconds; false once `until` is reached. */
  async advanceChunkAsync(until: number) {
    const c = this.engines[0];
    if (c.t >= until - 1e-3) return false;
    const next = Math.min(until, c.t + SUB);
    await this.go(c, next);
    const p = this.engines[1];
    if (p && this.links) {
      const b = p.c.boundary!;
      b.times.push(c.t);
      b.levels.push(c instanceof GpuFloodEngine ? await c.edgeLevels(this.links.parent) : edgeLevels(c, this.links.parent));
      await this.go(p, next);
      if (b.times.length > 2) { b.times.splice(0, b.times.length - 2); b.levels.splice(0, b.levels.length - 2); }
    }
    return c.t < until - 1e-3;
  }

  async sync() { for (const e of this.engines) if (e instanceof GpuFloodEngine) await e.pull(); }

  /** The newly flooded land on every level, and the figures (after sync()). */
  snapshot(): { levels: CountryFrameLevel[]; stats: CountryStats } {
    const levels: CountryFrameLevel[] = [];
    let floodedKm2 = 0, patchKm2: number | null = null, deepest = 0, depth90 = 0;
    this.engines.forEach((e, l) => {
      const g = e.g, n = g.n, flooded = new Uint8Array(n), depth = new Uint8Array(n), base = this.base[l] ?? new Float32Array(n);
      let km2 = 0, deep = 0;
      const spread: [number, number][] = []; // depth, km2
      for (let i = 0; i < n; i++) {
        if (e.fixed[i] || !g.sN[i] || g.zRef[i] >= NO_DATA * 0.5) continue;
        const s = shareBelowFast(g, i, e.eta[i] - 0.1), extra = s - base[i];
        if (extra <= 0.004) continue;
        const d = depthSumFast(g, i, e.eta[i], 0.1) / Math.max(s, 1e-6);
        if (!(d > 0 && d < 100)) continue; // (dry cells: the depth sum is not defined)
        flooded[i] = Math.min(255, Math.round(extra * 255));
        depth[i] = Math.min(255, Math.round(d * 10));
        if (l > 0 || this.thai[i]) { const a = (extra * g.landArea[i]) / 1e6; km2 += a; spread.push([d, a]); }
        // deepest on river plains (country cells with low ground by a big river, or the fine area), over at
        // least 5% of the cell; mountain gorges and small pits would otherwise lead
        if (d > deep && extra >= 0.05 && (l > 0 || (this.thai[i] && this.prone[i] >= 26))) deep = d;
      }
      levels.push({ flooded, depth });
      spread.sort((a, b) => a[0] - b[0]);
      let acc = 0, d90 = 0;
      for (const [d, a] of spread) { acc += a; d90 = d; if (acc >= 0.9 * km2) break; }
      if (l === 0) { floodedKm2 = km2; deepest = deep; depth90 = d90; } else { patchKm2 = km2; deepest = deep; depth90 = d90; }
    });
    const T = this.engines[0].totals, last = this.engines[this.engines.length - 1].totals;
    let surface = 0;
    const c = this.engines[0];
    for (let i = 0; i < c.n; i++) if (!c.fixed[i]) surface += c.V[i];
    return {
      levels,
      stats: { t: c.t - this.t0, floodedKm2, patchKm2, deepest, depth90, rainM3: T.rain, inflowM3: T.inflow, outflowM3: T.outflow + T.river, surfaceM3: surface * c.g.dx * c.g.dy, pumpedM3: last.pumped },
    };
  }

  destroy() { for (const e of this.engines) if (e instanceof GpuFloodEngine) e.destroy(); }
}

