// One simulation run: the whole city at 180 m, plus (optionally) a detailed level for the chosen
// districts at 90, 60 or 30 m. Both use the 30 m terrain through their subgrid tables. The city
// level runs a little ahead and hands its water levels to the edge of the detailed level, so
// water from neighbouring districts still flows in. Used by the browser worker and the Node tests.
import { DRY_LEVEL, FloodEngine, FLOOD_DEPTH, NO_LEVEL, type EngineStats, type FrameStats, type Totals } from './engine.ts';
import { buildAnyLevel, levelDtMax, levelMetres, maxCells, type Factor, type Level, type Sub } from './level.ts';
import { areaGeom, buildCity, districtShare, edgeLevels, edgeLinks, type AreaRequest } from './grid.ts';
import { districtSigma, engineConfig, type GridMeta } from './scenario.ts';
import type { Fine } from './terrain.ts';
import type { Scenario } from './presets.ts';
import { GpuFloodEngine } from './gpu.ts';

export interface LevelInfo {
  name: Level['name']; factor: Factor; sub: Sub; metres: number;
  fx0: number; fy0: number; nx: number; ny: number; M: number;
  lon0: number; lat1: number; cell: number; dx: number; dy: number;
}

/** What the main thread needs per saved moment (small: no per-cell arrays). */
export interface FrameInfo {
  t: number;
  districtFlooded: Float32Array; // share of each district's land under > 10 cm (detailed level where it exists)
  districtDepth: Float32Array; // mean depth on that flooded land (m)
  districtFill: Float32Array;
  districtPump: Float32Array;
  districtRain: Float32Array;
  floodedKm2: number; // in the focus area (chosen districts, or all of Bangkok)
  totals: Totals; // focus level
  steps: number;
  // canal system of every district (city level), averaged since the previous moment
  districtStorage: Float32Array; // m3
  districtInflow: Float32Array; // m3/s street drains -> canals
  districtSpill: Float32Array; // m3/s full canals -> streets
  linkFlow: Float32Array; // m3/s between neighbouring districts (see canalLinks), + = a to b
  /** solver figures per level (for the engine view) */
  engine: (EngineStats & { totals: Totals })[];
}

export interface Summary {
  deepest: number; // m, deepest water on land at the 10th-percentile height of a cell (ignores single-pixel holes)
  deepestAt: [number, number] | null;
  causeShare: number[]; // of the flooded land, by main cause
  districtCause: Int8Array; // main cause per district (-1 none)
}

/** Data the map renderer needs at the end of a run, per level. */
export interface LevelResult { maxLevel: Int16Array; bandStart: Float32Array; bandTime: Float32Array; causes: Uint8Array }

const SUB = 300; // s: how often the city level hands its edge water levels to the detailed level

// Built levels (fine cells with their storage tables and face sills) are kept between runs: a level only
// depends on its area, the flood-wall height and the street concentration, so changing the rain, drains or
// river starts the next run straight away. The city level is built ahead, as soon as the terrain loads.
const levelCache = new Map<string, Level>();
const MAX_CACHED_CELLS = 1_200_000;
function cachedLevel(key: string, build: () => Level): Level {
  const have = levelCache.get(key);
  if (have) { levelCache.delete(key); levelCache.set(key, have); return have; }
  const level = build();
  levelCache.set(key, level);
  let cells = 0;
  for (const l of levelCache.values()) cells += l.n;
  for (const [k, l] of levelCache) {
    if (cells <= MAX_CACHED_CELLS || levelCache.size <= 1) break;
    if (k === key) continue;
    levelCache.delete(k);
    cells -= l.n;
  }
  return level;
}
const levelKey = (geom: { name: string; factor: number; fx0: number; fy0: number; nx: number; ny: number; sub?: number }, crest: number, sigma: Float32Array, fine: Fine) =>
  `${geom.name}|${geom.factor}|${geom.sub || 1}|${geom.fx0},${geom.fy0},${geom.nx},${geom.ny}|${crest}|${fine.roads ? 'roads' : 'bare'}|${Array.from(sigma, (v) => v.toFixed(4)).join(',')}`;

/** Builds the city level for a scenario ahead of time (so the first run starts at once). */
export function prebuildCity(fine: Fine, meta: GridMeta, scenario: Scenario): Level {
  const sigma = districtSigma(meta, scenario), crest = scenario.river.dikeCrest;
  return cachedLevel(levelKey({ name: 'city', factor: 6, fx0: 0, fy0: 0, nx: meta.fine.nx, ny: meta.fine.ny }, crest, sigma, fine), () => buildCity(fine, meta, crest, sigma));
}

export class Simulation {
  readonly levels: Level[] = [];
  readonly engines: FloodEngine[] = [];
  readonly focus: Set<number>;
  readonly frameDt: number;
  private links: { cells: Uint32Array; parent: Uint32Array } | null = null;

  readonly fine: Fine;
  readonly meta: GridMeta;
  readonly scenario: Scenario;
  readonly area: AreaRequest;
  readonly frames: number;

  /** levelsOnly: build the levels but no engines (to show a saved run). gpu: run on the graphics card. */
  constructor(fine: Fine, meta: GridMeta, scenario: Scenario, area: AreaRequest, frames: number, levelsOnly = false, gpu: GPUDevice | null = null) {
    this.fine = fine; this.meta = meta; this.scenario = scenario; this.area = area; this.frames = frames;
    const sigma = districtSigma(meta, scenario);
    const crest = scenario.river.dikeCrest;
    const city = prebuildCity(fine, meta, scenario);
    this.levels.push(city);
    const engine = (lv: Level, cfg: ReturnType<typeof engineConfig>) => (gpu ? new GpuFloodEngine(gpu, lv, cfg) : new FloodEngine(lv, cfg));
    if (!levelsOnly) this.engines.push(engine(city, engineConfig(meta, scenario, city, { frames, dtMax: 60 })));
    if (area.mode === 'detail') {
      if (!area.districts.length) throw new Error('Pick at least one district for the detailed area');
      const sub = area.sub || 1;
      const factor = sub > 1 ? 1 : area.factor;
      const geom = areaGeom(meta, area.districts, factor, sub);
      if (!geom) throw new Error('Selected districts not found');
      const cells = geom.nx * geom.ny;
      if (cells > maxCells(factor, sub)) throw new Error(`The selected area is too big for ${levelMetres(factor, sub)} m (${cells.toLocaleString()} cells). Pick fewer districts or a coarser level.`);
      const detail = cachedLevel(levelKey(geom, crest, sigma, fine), () => buildAnyLevel(fine, meta.fine, geom, { crest, sigma }));
      const share = districtShare(fine, meta, geom);
      const dtMax = levelDtMax(factor, sub);
      this.levels.push(detail);
      if (!levelsOnly) {
        const cfg = engineConfig(meta, scenario, detail, { frames, dtMax, cellShare: share });
        this.links = edgeLinks(detail, city);
        cfg.boundary = { cells: this.links.cells, times: [0], levels: [edgeLevels(this.engines[0], this.links.parent)] };
        this.engines.push(engine(detail, cfg));
      }
      this.focus = new Set(area.districts);
    } else {
      this.focus = new Set(meta.districts.map((d) => d.id));
    }
    this.frameDt = (scenario.durationH * 3600) / frames;
  }

  get t() { return this.engines[0]?.t ?? 0; }
  get duration() { return this.scenario.durationH * 3600; }
  get steps() { return this.engines.reduce((s, e) => s + e.steps, 0); }
  get cells() { return this.levels.reduce((s, l) => s + l.n, 0); }

  info(): LevelInfo[] {
    return this.levels.map((l) => ({
      name: l.name, factor: l.factor, sub: l.sub, metres: levelMetres(l.factor, l.sub), fx0: l.fx0, fy0: l.fy0, nx: l.nx, ny: l.ny, M: l.M,
      lon0: l.lon0, lat1: l.lat1, cell: l.cell, dx: l.dx, dy: l.dy,
    }));
  }

  /** Advances every level by at most SUB seconds towards `until`; returns false when there. */
  advanceChunk(until: number) {
    const city = this.engines[0];
    if (city.t >= until - 1e-6) return false;
    const next = Math.min(until, city.t + SUB);
    city.advance(next);
    const det = this.engines[1];
    if (det && this.links) {
      const b = det.c.boundary!;
      b.times.push(city.t);
      b.levels.push(edgeLevels(city, this.links.parent));
      det.advance(next);
      // only the last two samples are needed from here on
      if (b.times.length > 2) { b.times.splice(0, b.times.length - 2); b.levels.splice(0, b.levels.length - 2); }
    }
    return city.t < until - 1e-6;
  }

  /** Same as advanceChunk for engines on the graphics card (which answer asynchronously). */
  async advanceChunkAsync(until: number) {
    const city = this.engines[0];
    if (city.t >= until - 1e-3) return false;
    const next = Math.min(until, city.t + SUB);
    const go = (e: FloodEngine, t: number) => (e instanceof GpuFloodEngine ? e.advanceAsync(t) : Promise.resolve(e.advance(t)));
    await go(city, next);
    const det = this.engines[1];
    if (det && this.links) {
      const b = det.c.boundary!;
      b.times.push(city.t);
      b.levels.push(city instanceof GpuFloodEngine ? await city.edgeLevels(this.links.parent) : edgeLevels(city, this.links.parent));
      await go(det, next);
      if (b.times.length > 2) { b.times.splice(0, b.times.length - 2); b.levels.splice(0, b.levels.length - 2); }
    }
    return city.t < until - 1e-3;
  }

  /** Brings the water of GPU engines back for a snapshot (and their end-of-run figures when `results`). */
  async sync(results = false) {
    for (const e of this.engines) if (e instanceof GpuFloodEngine) await (results ? e.pullResults() : e.pull());
  }

  get gpu() { return this.engines.some((e) => e instanceof GpuFloodEngine); }

  destroy() { for (const e of this.engines) if (e instanceof GpuFloodEngine) e.destroy(); }

  /** Runs straight to `until` (Node tests). */
  advance(until: number) { while (this.advanceChunk(until)); }

  /** Snapshot of every level plus the combined district figures. */
  snapshot(): { stats: FrameStats[]; info: FrameInfo } {
    const stats = this.engines.map((e) => e.frame());
    const nd = this.meta.districts.length + 1;
    const flooded = new Float32Array(nd), depth = new Float32Array(nd);
    const detail = stats.length > 1;
    for (let d = 1; d < nd; d++) {
      const k = detail && this.focus.has(d) ? 1 : 0;
      const land = this.engines[k].districtLand[d];
      const m2 = stats[k].districtFloodedM2[d];
      flooded[d] = land > 0 ? m2 / land : 0;
      depth[d] = stats[k].districtDepth[d];
    }
    const k = detail ? 1 : 0, s = stats[k];
    let km2 = 0;
    for (const d of this.focus) km2 += s.districtFloodedM2[d] / 1e6;
    return {
      stats,
      info: {
        t: this.t, districtFlooded: flooded, districtDepth: depth,
        // drainage figures come from the city level, which holds every district's whole canal system
        districtFill: stats[0].districtFill, districtPump: stats[0].districtPumpAvg, districtRain: stats[0].districtRain,
        floodedKm2: km2, totals: s.totals, steps: this.steps,
        districtStorage: stats[0].districtStorage, districtInflow: stats[0].districtInflow, districtSpill: stats[0].districtSpill, linkFlow: stats[0].linkFlow,
        engine: stats.map((st) => ({ ...st.engine, totals: st.totals })),
      },
    };
  }

  /** End-of-run data for the map, per level. */
  results(): LevelResult[] {
    return this.engines.map((e) => ({ maxLevel: e.maxLevel(), bandStart: e.bandStart, bandTime: e.bandTime, causes: e.causes() }));
  }

  /** Deepest water and causes in the focus area. */
  summary(res: LevelResult[]): Summary {
    const k = this.engines.length - 1;
    const lv = this.levels[k], r = res[k];
    let deepest = 0, at = -1;
    const area = [0, 0, 0, 0, 0];
    const byDistrict = new Map<number, number[]>();
    for (let i = 0; i < lv.n; i++) {
      const d = lv.district[i];
      if (!this.focus.has(d) || lv.fixed[i] || !lv.sN[i] || r.maxLevel[i] === NO_LEVEL || r.maxLevel[i] === DRY_LEVEL) continue;
      const depth = r.maxLevel[i] / 100 - lv.zRef[i];
      if (depth > deepest) { deepest = depth; at = i; }
      const c = r.causes[i];
      if (c < 5 && depth > FLOOD_DEPTH) {
        area[c] += lv.landArea[i];
        let arr = byDistrict.get(d);
        if (!arr) byDistrict.set(d, (arr = [0, 0, 0, 0, 0]));
        arr[c] += lv.landArea[i];
      }
    }
    const total = area.reduce((a, b) => a + b, 0) || 1;
    const districtCause = new Int8Array(this.meta.districts.length + 1).fill(-1);
    for (const [d, arr] of byDistrict) districtCause[d] = arr.indexOf(Math.max(...arr));
    return {
      deepest,
      deepestAt: at >= 0 ? [lv.lon0 + ((at % lv.nx) + 0.5) * lv.cell, lv.lat1 - (Math.floor(at / lv.nx) + 0.5) * lv.cell] : null,
      causeShare: area.map((a) => a / total),
      districtCause,
    };
  }
}
