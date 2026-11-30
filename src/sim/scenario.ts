// Turns a user scenario (presets + map edits) into engine settings for a given grid.
import { rasterizeRings, type EngineConfig, type EngineDistrict, type EngineRainZone } from './engine.ts';
import type { Level } from './level.ts';
import { BUILT, CN, CN_OUTSIDE, PIPE_FACTOR, RUNOFF, TUNNELS, type Scenario } from './presets.ts';

export interface DistrictMeta {
  id: number; pcode: string; en: string; th: string; urban: number; areaKm2: number; meanZ: number; lowZ: number;
  canalKm: number; drainKm: number; canalStorage: number; retention: number; knownPumpCap: number; riverside: boolean;
  neighbors: { id: number; edge: number }[]; pumpWeight: number;
  bbox: [number, number, number, number]; // 30 m pixels: x0, y0, x1, y1
  pixels: number; // 30 m pixels in the district
}
export interface PumpMeta { id: string; lon: number; lat: number; name: string; nameEn?: string; src: string; district: number; cap: number | null; units?: number | null; capText?: string; role?: string }
export interface GridLevelMeta { nx: number; ny: number; lon0: number; lat1: number; cell: number; dx: number; dy: number; factor?: number }
export interface GridMeta {
  fine: GridLevelMeta;
  coarse: GridLevelMeta;
  districts: DistrictMeta[];
  pumps: PumpMeta[];
  gates: { id: string; lon: number; lat: number; kind: string; name: string; nameEn: string; district: number }[];
}

const MMH = 1 / 3.6e6; // mm/h -> m/s

export interface DistrictSettings {
  runoff: number; cn: number; pipeDesign: number; clog: number; inletCap: number; pipeCapClean: number;
  pumpCap: number; tunnelCap: number; storageCap: number;
}

/** Per-district drainage numbers for the whole city (before cropping to a detailed area). */
export function districtSettings(meta: GridMeta, s: Scenario): DistrictSettings[] {
  const tunnelsOn = TUNNELS.filter((t) => s.tunnelOverrides[t.id] ?? s.drainage.tunnelsOn);
  const tunnelSum = tunnelsOn.reduce((a, t) => a + t.cap, 0);
  const stationTotal = Math.max(0, s.drainage.pumpTotal - tunnelSum);
  const out: DistrictSettings[] = [{ runoff: 0.4, cn: CN_OUTSIDE, pipeDesign: 20, clog: 0, inletCap: 20 * MMH, pipeCapClean: 20 * MMH, pumpCap: 0, tunnelCap: 0, storageCap: 0 }];
  for (const d of meta.districts) {
    const o = s.districtOverrides[d.id] || {};
    const runoff = RUNOFF[d.urban];
    const clog = o.clog ?? s.clog;
    const pipeDesign = s.drainage.pipeDesign * PIPE_FACTOR[d.urban] * (o.pipePct ?? 1);
    const pipeCapClean = pipeDesign * runoff * MMH;
    let pumpCap = stationTotal * d.pumpWeight;
    for (const p of meta.pumps) {
      const pct = s.pumpOverrides[p.id];
      if (p.district === d.id && pct !== undefined && pct < 1) pumpCap -= (p.cap ?? 5) * (1 - pct) * (s.drainage.pumpTotal / 1200);
    }
    pumpCap = Math.max(0, pumpCap) * (o.pumpPct ?? 1);
    let tunnelCap = 0;
    for (const t of tunnelsOn) if (t.serves.includes(d.id)) tunnelCap += t.cap / t.serves.length;
    out.push({
      runoff, cn: CN[d.urban], pipeDesign, clog, pipeCapClean,
      inletCap: pipeCapClean * (1 - clog),
      pumpCap: pumpCap + tunnelCap, tunnelCap,
      storageCap: d.canalStorage + d.retention,
    });
  }
  return out;
}

/** Share of the ground where water can stand (the rest is buildings), per district id.
 *  This is the reference formula point += flow x realSurface / usableSurface: the same rain
 *  volume on a smaller usable surface stands deeper. Water is not created, only concentrated. */
export function districtSigma(meta: GridMeta, s: Scenario): Float32Array {
  const out = new Float32Array(meta.districts.length + 1);
  const c = Math.max(1, Math.min(2, s.concentration));
  out[0] = 1 / (1 + (c - 1) * BUILT[3]);
  for (const d of meta.districts) out[d.id] = 1 / (1 + (c - 1) * BUILT[d.urban]);
  return out;
}

export interface ConfigOptions {
  frames: number;
  dtMax: number;
  /** share of each district's cells that lie inside this grid (1 for the whole city) */
  cellShare?: Float64Array;
}

export function engineConfig(meta: GridMeta, s: Scenario, grid: Level, opts: ConfigOptions): EngineConfig {
  const ds = districtSettings(meta, s);
  const share = opts.cellShare;
  const districts: EngineDistrict[] = ds.map((d, id) => {
    const k = id === 0 ? 0 : share ? share[id] : 1;
    return {
      runoff: d.runoff, cn: d.cn, inletCap: d.inletCap, pipeCapClean: d.pipeCapClean, clog: d.clog,
      pumpCap: d.pumpCap * k, storageCap: d.storageCap * k, initialFill: s.drainage.initialFill,
    };
  });
  const links = canalLinks(meta);
  return {
    duration: s.durationH * 3600,
    frames: opts.frames,
    riverStage: s.river.stage,
    seaLevel: s.river.sea,
    dikeCrest: s.river.dikeCrest,
    manning: 0.045,
    pumpRiverLoss: 0.15,
    dtMax: opts.dtMax,
    districts,
    links,
    rain: rainZones(grid, s),
  };
}

/** Canal connections between neighbouring districts (same order as the engine's links). */
export function canalLinks(meta: GridMeta): EngineConfig['links'] {
  const links: EngineConfig['links'] = [];
  for (const d of meta.districts) for (const nb of d.neighbors) if (nb.id > d.id) links.push({ a: d.id, b: nb.id, w: Math.max(0.15, Math.min(1, nb.edge / 6000)) });
  return links;
}

export function rainZones(grid: Level, s: Scenario): EngineRainZone[] {
  const n = grid.nx * grid.ny;
  return s.rain.map((z) => {
    let mask: Uint8Array | null = null;
    if (z.kind === 'districts') {
      mask = new Uint8Array(n);
      const set = new Set(z.districts || []);
      for (let i = 0; i < n; i++) if (set.has(grid.district[i])) mask[i] = 1;
    } else if (z.kind === 'polygon' && z.rings) {
      mask = new Uint8Array(n);
      rasterizeRings(grid, z.rings, mask);
    } else if (z.kind === 'paint' && z.paint) {
      return { mask: null, rateMap: samplePaint(grid, z.paint), rate: z.rate, start: z.startH * 3600, duration: z.durationH * 3600, profile: z.profile };
    }
    return { mask, rate: z.rate, start: z.startH * 3600, duration: z.durationH * 3600, profile: z.profile };
  });
}

/** Painted rain (mm/h) looked up at the centre of every engine cell. */
export function samplePaint(grid: { nx: number; ny: number; lon0: number; lat1: number; cell: number }, p: { nx: number; ny: number; lon0: number; lat1: number; cell: number; data: Float32Array }) {
  const out = new Float32Array(grid.nx * grid.ny);
  for (let y = 0; y < grid.ny; y++) {
    const py = Math.floor((p.lat1 - (grid.lat1 - (y + 0.5) * grid.cell)) / p.cell);
    if (py < 0 || py >= p.ny) continue;
    for (let x = 0; x < grid.nx; x++) {
      const px = Math.floor((grid.lon0 + (x + 0.5) * grid.cell - p.lon0) / p.cell);
      if (px >= 0 && px < p.nx) out[y * grid.nx + x] = p.data[py * p.nx + px];
    }
  }
  return out;
}
