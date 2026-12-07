// Flood engine: 2D surface flow on one level of detail, coupled to a simple per-district drainage system.
//
// Surface: local-inertial shallow-water scheme (Bates et al. 2010) with subgrid terrain
// (see level.ts): each cell stores a volume of water and gets its water level from the 30 m
// ground inside it; each face lets water through the 30 m lanes that are below the level.
// Drainage: every district has one "drainage bucket" = canals + pipes + retention ponds.
//   rain -> runoff on the surface (SCS curve number: the wetter the ground, the more runs off)
//   -> street drains (limited by pipe capacity and clogging)
//   -> canal storage -> pumps / tunnels (limited by pump capacity and river level)
//   canals exchange water with neighbouring districts; full canals spill back onto the streets.
// The engine has no browser imports so it runs unchanged in the worker and in Node tests.
import { breakRanks as ranksFor, type Level } from './level.ts';

export const G = 9.81;
export const FLOOD_DEPTH = 0.1; // m, counted as "flooded" from here
export const NO_LEVEL = -32768; // map value for river and sea cells
export const DRY_LEVEL = -32767; // map value for cells without water
const BIG = 1e3; // stand-in volume for river/sea cells, which never run dry
const CANAL_RATE = 1200 / 3.6e6; // m/s a canal bank takes in (spread over ~75 m around canals)
const STATS_DT = 60; // s between updates of flood timing and causes
// theta weighting (de Almeida et al. 2012): each face's old flow is blended with its two
// neighbours in the flow direction. This damps the chequerboard oscillation the plain local
// inertial scheme shows in deep, low-friction water, at almost no cost.
const THETA = 0.8;
const SIDE = (1 - THETA) / 2;
// Depth used for the time step is capped: a few deep ponds would otherwise force tiny steps
// everywhere. Tested: 2 m keeps deep water free of oscillation (1 m and 0.6 m do not).
const H_CAP = 2.0;

export interface EngineDistrict {
  runoff: number; // typical runoff share, used to size street drains for their design rain
  cn: number; // SCS curve number of the ground (higher = less soaks in)
  inletCap: number; // street drain capacity, m/s of water depth (already reduced by clogging)
  pipeCapClean: number; // same before clogging, used for cause analysis
  clog: number; // 0..1
  pumpCap: number; // m3/s leaving the district (pumps + tunnels + gates)
  storageCap: number; // m3 of canal + pond storage
  initialFill: number; // 0..1
}

export interface EngineRainZone {
  mask: Uint8Array | null; // 1 where the zone covers a cell; null = everywhere
  rateMap?: Float32Array | null; // painted rain: mm/h per cell (then `rate` is a multiplier, normally 1)
  rate: number; // mm/h (peak rate for the "peak" profile)
  start: number; // seconds
  duration: number; // seconds
  profile: 'steady' | 'peak';
}

/** Water levels held on the edge of a detailed area, taken from the coarser level around it. */
export interface EngineBoundary {
  cells: Uint32Array; // edge cells of this level
  times: number[]; // seconds, growing as the coarser level runs ahead
  levels: Float32Array[]; // water level (m) per time per edge cell; below -50 = nothing comes in
}

export interface EngineConfig {
  duration: number; // seconds
  frames: number; // number of saved snapshots (plus the initial one)
  riverStage: number; // m MSL in the Chao Phraya
  seaLevel: number; // m MSL in the Gulf
  dikeCrest: number; // m MSL top of the river flood walls
  manning: number;
  pumpRiverLoss: number; // share of pump flow lost per metre of river above 1 m
  dtMax: number;
  districts: EngineDistrict[]; // index = district id, 0 = outside Bangkok
  links: { a: number; b: number; w: number }[]; // canal links between neighbouring districts
  rain: EngineRainZone[];
  boundary?: EngineBoundary | null;
  /** street drains on cells outside Bangkok's districts (m/s); default 20 mm/h, 0 for the country model */
  outsideDrain?: number;
  /** SCS curve number per cell, overriding the district's (0 = use the district's) */
  cellCN?: Uint8Array | null;
  /** water level per cell at the start (m; NaN or below the ground = dry), e.g. rivers at their usual level */
  startLevel?: Float32Array | null;
  /** water flowing in per cell (m/s over the cell), e.g. rivers entering from beyond the map */
  sources?: Float32Array | null;
}

export const CAUSES = ['rain', 'clog', 'canal', 'river', 'lowland'] as const;

export interface Totals { rain: number; soaked: number; drained: number; pumped: number; spilled: number; outflow: number; river: number; sink: number; inflow: number; surface: number; storage: number }

export interface FrameStats {
  t: number;
  level: Int16Array; // water level per cell (cm above sea level; NO_LEVEL on river and sea, DRY_LEVEL without water)
  districtFloodedM2: Float64Array; // land (not ponds) under more than 10 cm, m2
  districtDepth: Float32Array; // mean depth on that flooded land (m)
  districtFill: Float32Array; // canal storage fill 0..1
  districtPump: Float32Array; // m3/s pumped out right now
  districtRain: Float32Array; // mm/h falling right now (district average)
  districtStorage: Float32Array; // m3 of water in the district's canals and ponds now
  // averages since the previous snapshot (m3/s)
  districtInflow: Float32Array; // street drains -> canals
  districtSpill: Float32Array; // full canals -> back onto the streets
  districtPumpAvg: Float32Array; // pumps and tunnels -> river
  linkFlow: Float32Array; // canal exchange per link in config.links, + = from a to b
  engine: EngineStats;
  totals: Totals;
}

/** Numbers about the solver itself, for the engine view. */
export interface EngineStats {
  dt: number; // s, last time step
  dtMean: number; // s, mean time step since the previous snapshot
  stepsSince: number; // steps since the previous snapshot
  wetCells: number; // cells with water on them
  faceDepthMax: number; // m, deepest water crossing a face (sets the time step)
  pumpEff: number; // 0..1 pump efficiency (lower when the river is high)
  cells: number;
  startStorage: number; // m3 in the canals before the rain (for the water balance)
}

interface RowFlags { wet: Uint8Array; fixed: Uint8Array; rain: Uint8Array; src: Uint8Array; dirtyX: Uint8Array; dirtyY: Uint8Array }

export class FloodEngine {
  readonly g: Level;
  readonly c: EngineConfig;
  readonly n: number;
  V: Float64Array; // water volume per cell, as metres over the whole cell
  eta: Float64Array; // water level (m above sea level)
  seg: Uint8Array; // storage-table segment the level is in
  tInv: Float64Array; // d(level)/d(volume) per table segment
  // the current segment of each cell's table, kept side by side so the hot loop reads 4 numbers
  segLo: Float64Array; // volume at the segment start
  segHi: Float64Array; // volume at the segment end (Infinity for the last one)
  segE: Float64Array; // level at the segment start
  segS: Float64Array; // level per volume in the segment
  cumQ: Float64Array; // SCS runoff produced so far per cell (m)
  qx: Float64Array;
  qy: Float64Array;
  fixed: Uint8Array; // 1 river, 2 sea: water level held by the boundary
  rainNow: Float32Array; // m/s
  inletBase: Float32Array; // m/s per cell, before canal back-up
  storage: Float64Array;
  inflowStep: Float64Array;
  pumpedNow: Float64Array;
  districtCells: Int32Array; // cell count per district
  districtLand: Float64Array; // land area (not ponds) per district in this level, m2
  spillCells: Uint32Array[]; // per district: cells where full canals overflow
  maxV: Float64Array;
  bandStart: Float32Array; // n*M: first time land at each breakpoint height was under > 10 cm (-1 never)
  bandTime: Float32Array; // n*M: seconds it spent under > 10 cm
  causeScore: Uint16Array; // 5 per cell
  prevEta: Float32Array; // level at the previous cause check
  soilS: Float32Array; // SCS potential retention S per cell (m)
  cumRain: Float32Array; // rain fallen on each cell so far (m)
  fixedList: Uint32Array;
  rows: RowFlags;
  t = 0;
  steps = 0;
  faceDepthMax = 0;
  lastDt = 0;
  readonly startStorage: number;
  // sums since the previous snapshot (m3), for averaged rates
  protected accIn: Float64Array;
  protected accSpill: Float64Array;
  protected accPump: Float64Array;
  protected accLink: Float64Array;
  protected accT = 0;
  protected accSteps = 0;
  totals: Totals = { rain: 0, soaked: 0, drained: 0, pumped: 0, spilled: 0, outflow: 0, river: 0, sink: 0, inflow: 0, surface: 0, storage: 0 };
  private sums = new Float64Array(6);
  /** pumping stations: capacity per cell (m/s over the cell) and the volume they pump down to (new water only) */
  protected pumpRate: Float32Array | null = null;
  protected pumpBase: Float32Array | null = null;
  /** Turns pumps on: they take water above `base` (volume per cell, m) at up to `rate` (m/s over the cell). */
  setPumps(rate: Float32Array, base: Float32Array) { this.pumpRate = rate; this.pumpBase = base; }
  private causeQueue: Uint32Array;
  protected pumpEff: number;
  protected backflow: Float32Array;
  protected cellArea: number;
  private rainZoneActive: boolean[] = [];
  protected statsClock = 0;
  private bndIndex = 0;

  constructor(level: Level, config: EngineConfig) {
    this.g = level;
    this.c = config;
    const n = (this.n = level.n);
    const { nx, ny, M } = level;
    this.cellArea = level.dx * level.dy;
    this.V = new Float64Array(n);
    this.eta = new Float64Array(n);
    this.seg = new Uint8Array(n);
    this.qx = new Float64Array((nx + 1) * ny);
    this.qy = new Float64Array(nx * (ny + 1));
    this.fixed = level.fixed;
    this.rainNow = new Float32Array(n);
    this.inletBase = new Float32Array(n);
    this.maxV = new Float64Array(n);
    this.bandStart = new Float32Array(n * M).fill(-1);
    this.bandTime = new Float32Array(n * M);
    this.causeScore = new Uint16Array(n * 5);
    this.prevEta = new Float32Array(n);
    const nd = config.districts.length;
    this.storage = new Float64Array(nd);
    this.inflowStep = new Float64Array(nd);
    this.pumpedNow = new Float64Array(nd);
    this.districtCells = new Int32Array(nd);
    this.districtLand = new Float64Array(nd);
    this.backflow = new Float32Array(nd);
    this.accIn = new Float64Array(nd);
    this.accSpill = new Float64Array(nd);
    this.accPump = new Float64Array(nd);
    this.accLink = new Float64Array(config.links.length);
    this.pumpEff = Math.max(0.2, 1 - config.pumpRiverLoss * Math.max(0, config.riverStage - 1));

    // inverse slopes of the storage tables
    const tE = level.tEta, tV = level.tVol;
    this.tInv = new Float64Array(n * M);
    for (let i = 0; i < n; i++) {
      const b = i * M;
      for (let k = 0; k < M - 1; k++) {
        const dv = tV[b + k + 1] - tV[b + k];
        this.tInv[b + k] = dv > 0 ? (tE[b + k + 1] - tE[b + k]) / dv : 0;
      }
      this.tInv[b + M - 1] = 1 / level.top[i];
    }

    const { district, canalFrac } = level;
    const spillLists: number[][] = Array.from({ length: nd }, () => []);
    const allLists: number[][] = Array.from({ length: nd }, () => []);
    const fixedIdx: number[] = [];
    this.soilS = new Float32Array(n);
    this.cumRain = new Float32Array(n);
    this.cumQ = new Float64Array(n);
    this.segLo = new Float64Array(n);
    this.segHi = new Float64Array(n);
    this.segE = new Float64Array(n);
    this.segS = new Float64Array(n);
    for (let i = 0; i < n; i++) setSeg(i, 0, M, tE, tV, this.tInv, this.segLo, this.segHi, this.segE, this.segS);
    for (let i = 0; i < n; i++) {
      const d = district[i];
      this.soilS[i] = 25.4 / (config.cellCN?.[i] || config.districts[d].cn) - 0.254; // S = 25400/CN - 254 mm, in metres
      if (this.fixed[i]) {
        fixedIdx.push(i);
        this.eta[i] = this.fixed[i] === 1 ? config.riverStage : config.seaLevel;
        continue;
      }
      this.eta[i] = level.zLow[i];
      this.prevEta[i] = level.zLow[i];
      this.districtCells[d]++;
      this.districtLand[d] += level.landArea[i];
      const dd = config.districts[d];
      const cf = canalFrac[i];
      // canals take water much faster than street drains
      this.inletBase[i] = d === 0 ? (config.outsideDrain ?? 20 / 3.6e6) : dd.inletCap * (1 - cf) + CANAL_RATE * cf;
      if (d) {
        allLists[d].push(i);
        if (cf > 0.05) spillLists[d].push(i);
      }
    }
    this.spillCells = spillLists.map((l, d) => Uint32Array.from(l.length ? l : allLists[d]));
    for (let d = 1; d < nd; d++) this.storage[d] = config.districts[d].storageCap * config.districts[d].initialFill;
    this.startStorage = this.storage.reduce((a, b) => a + b, 0);
    this.fixedList = Uint32Array.from(fixedIdx);
    this.causeQueue = new Uint32Array(n);
    this.rows = { wet: new Uint8Array(ny), fixed: new Uint8Array(ny), rain: new Uint8Array(ny), src: new Uint8Array(ny), dirtyX: new Uint8Array(ny).fill(1), dirtyY: new Uint8Array(ny + 1).fill(1) };
    if (config.sources) for (let i = 0; i < n; i++) if (config.sources[i] > 0 && !this.fixed[i]) this.rows.src[(i / nx) | 0] = 1;
    // river and sea cells only matter for their neighbours when they can spill over the walls
    const canSpill = config.riverStage > config.dikeCrest - 0.01 || config.seaLevel > 1.19;
    if (canSpill) for (const i of fixedIdx) this.rows.fixed[(i / nx) | 0] = 1;
    this.rows.wet.set(this.rows.fixed);
    // water already there at the start (rivers at their usual level)
    const sl = config.startLevel;
    if (sl) for (let i = 0; i < n; i++) {
      if (this.fixed[i] || !(sl[i] > level.zLow[i])) continue;
      const v = this.volumeFor(i, sl[i]);
      if (v > 0) { this.setVolume(i, v); this.startSurface += v * this.cellArea; }
    }
  }

  /** water on the ground at the start (m3), for the water balance */
  startSurface = 0;

  private updateRain() {
    const { rain } = this.c;
    const t = this.t;
    const r = this.rainNow;
    let changed = false;
    const active: boolean[] = [];
    for (let k = 0; k < rain.length; k++) {
      const z = rain[k];
      const on = t >= z.start && t < z.start + z.duration;
      active.push(on);
      if (on && z.profile === 'peak') changed = true;
      if (on !== this.rainZoneActive[k]) changed = true;
    }
    if (!changed) return;
    this.rainZoneActive = active;
    r.fill(0);
    const rr = this.rows.rain;
    rr.fill(0);
    const nx = this.g.nx;
    for (let k = 0; k < rain.length; k++) {
      if (!active[k]) continue;
      const z = rain[k];
      let rate = z.rate;
      if (z.profile === 'peak') {
        // triangle: rises to the peak at 1/3 of the duration, then falls; total = rate * duration / 2
        const x = (t - z.start) / z.duration;
        rate = x < 1 / 3 ? z.rate * (x * 3) : z.rate * ((1 - x) * 1.5);
      }
      const v = rate / 3.6e6;
      const m = z.mask;
      const pm = z.rateMap;
      if (pm) { for (let i = 0; i < r.length; i++) if (pm[i] > 0) { r[i] += pm[i] * v; rr[(i / nx) | 0] = 1; } }
      else if (!m) { for (let i = 0; i < r.length; i++) r[i] += v; rr.fill(1); }
      else for (let i = 0; i < r.length; i++) if (m[i]) { r[i] += v; rr[(i / nx) | 0] = 1; }
    }
  }

  /** Advance the simulation until time `until` (seconds). */
  advance(until: number) {
    const { dx, dy } = this.g;
    const minD = Math.min(dx, dy);
    while (this.t < until - 1e-6) {
      this.updateRain();
      // the fastest wave runs where the water crossing a face is deepest
      const hRef = Math.min(Math.max(this.faceDepthMax, 0.05), H_CAP);
      const dt = Math.min(this.c.dtMax, (0.7 * minD) / Math.sqrt(G * hRef), until - this.t);
      if (dt <= 0) break;
      this.step(dt);
    }
  }

  /** Sets a cell's volume and keeps its level in step (used outside the main kernel). */
  private setVolume(i: number, v: number) {
    const g = this.g, M = g.M, base = i * M;
    this.V[i] = v;
    if (v > this.maxV[i]) this.maxV[i] = v;
    const tV = g.tVol;
    let k = this.seg[i];
    while (k < M - 1 && v >= tV[base + k + 1]) k++;
    while (k > 0 && v < tV[base + k]) k--;
    if (k !== this.seg[i]) { this.seg[i] = k; setSeg(i, k, M, g.tEta, tV, this.tInv, this.segLo, this.segHi, this.segE, this.segS); }
    this.eta[i] = v > 0 ? this.segE[i] + (v - this.segLo[i]) * this.segS[i] : g.tEta[base];
    this.rows.wet[(i / g.nx) | 0] = 1;
  }

  /** Volume needed for level `e` in cell i. */
  private volumeFor(i: number, e: number) {
    const g = this.g, M = g.M, base = i * M, tE = g.tEta, tV = g.tVol;
    if (e <= tE[base]) return 0;
    let k = 0;
    while (k < M - 1 && e >= tE[base + k + 1]) k++;
    if (k === M - 1) return tV[base + k] + (e - tE[base + k]) * g.top[i];
    const de = tE[base + k + 1] - tE[base + k];
    return de > 0 ? tV[base + k] + ((e - tE[base + k]) * (tV[base + k + 1] - tV[base + k])) / de : tV[base + k];
  }

  private step(dt: number) {
    const g = this.g, c = this.c;
    const { nx, ny, dx, dy, L, M } = g;
    const { districts } = c;
    const nd = districts.length;
    const area = this.cellArea;
    const rows = this.rows;
    const V = this.V, eta = this.eta, fixed = this.fixed;

    const dx1 = fluxX(nx, ny, L, dx, dt, c.manning, eta, V, g.sillX, g.sig, this.qx, fixed, rows);
    const dy1 = fluxY(nx, ny, L, dy, dt, c.manning, eta, V, g.sillY, g.sig, this.qy, fixed, rows);
    this.faceDepthMax = dx1 > dy1 ? dx1 : dy1;

    // district canal fill decides how well street drains work (full canals back up)
    const backflow = this.backflow;
    for (let d = 1; d < nd; d++) {
      const cap = districts[d].storageCap;
      const fill = cap > 0 ? this.storage[d] / cap : 1;
      backflow[d] = Math.max(0, Math.min(1, (1 - fill) / 0.08));
    }
    backflow[0] = 1;
    const inflow = this.inflowStep;
    inflow.fill(0);

    const sums = this.sums;
    continuity(nx, ny, M, dx, dy, dt, V, eta, this.seg, g.tEta, g.tVol, this.tInv, this.segLo, this.segHi, this.segE, this.segS, this.maxV, this.qx, this.qy, fixed, this.rainNow, this.soilS, this.cumRain, this.cumQ, this.inletBase, g.district, backflow, inflow, sums, rows, c.sources ?? null, this.pumpRate, this.pumpBase);
    for (let d = 0; d < nd; d++) inflow[d] *= area;
    let outVol = 0;
    const qx = this.qx, qy = this.qy;
    for (let y = 0; y < ny; y++) outVol += (qx[y * (nx + 1) + nx] - qx[y * (nx + 1)]) * dt * dy;
    for (let x = 0; x < nx; x++) outVol += (qy[ny * nx + x] - qy[x]) * dt * dx;

    // water coming in from outside the detailed area: hold the coarser level's water LEVEL at the
    // edge, so higher ground at the edge gets less water and lower ground more
    const boundary = c.boundary;
    if (boundary && boundary.times.length) {
      const bt = boundary.times;
      let k = Math.min(this.bndIndex, bt.length - 1);
      while (k > 0 && bt[k] > this.t) k--;
      while (k + 1 < bt.length && bt[k + 1] <= this.t) k++;
      this.bndIndex = k;
      const k2 = Math.min(k + 1, bt.length - 1);
      const a = bt[k2] > bt[k] ? Math.max(0, Math.min(1, (this.t - bt[k]) / (bt[k2] - bt[k]))) : 0;
      const l0 = boundary.levels[k], l1 = boundary.levels[k2];
      const cells = boundary.cells;
      for (let m = 0; m < cells.length; m++) {
        const v0 = l0[m], v1 = l1[m];
        if (v0 < -50 && v1 < -50) continue;
        const lv = v0 < -50 ? v1 : v1 < -50 ? v0 : v0 * (1 - a) + v1 * a;
        const i = cells[m];
        if (fixed[i] || lv <= eta[i]) continue;
        const target = this.volumeFor(i, lv);
        if (target > V[i]) { this.totals.inflow += (target - V[i]) * area; this.setVolume(i, target); }
      }
    }

    // canals, pumps and exchange between districts
    let pumped = 0, spilled = 0;
    const storage = this.storage;
    const accIn = this.accIn, accPump = this.accPump, accSpill = this.accSpill, accLink = this.accLink;
    for (let d = 1; d < nd; d++) {
      storage[d] += inflow[d];
      accIn[d] += inflow[d];
      const out = Math.min(storage[d], districts[d].pumpCap * this.pumpEff * dt);
      storage[d] -= out;
      this.pumpedNow[d] = out / dt;
      accPump[d] += out;
      pumped += out;
    }
    for (let li = 0; li < c.links.length; li++) {
      const l = c.links[li];
      const A = districts[l.a], B = districts[l.b];
      if (A.storageCap <= 0 || B.storageCap <= 0) continue;
      const fa = storage[l.a] / A.storageCap, fb = storage[l.b] / B.storageCap;
      let move = (fa - fb) * Math.min(A.storageCap, B.storageCap) * l.w * (dt / 7200);
      move = move > 0 ? Math.min(move, storage[l.a]) : Math.max(move, -storage[l.b]);
      storage[l.a] -= move;
      storage[l.b] += move;
      accLink[li] += move;
    }
    for (let d = 1; d < nd; d++) {
      const cap = districts[d].storageCap;
      const excess = storage[d] - cap;
      if (excess > 0) {
        storage[d] = cap;
        const cells = this.spillCells[d];
        if (cells.length) {
          const add = excess / (cells.length * area);
          for (let m = 0; m < cells.length; m++) { const i = cells[m]; this.setVolume(i, V[i] + add); }
          spilled += excess;
          accSpill[d] += excess;
        }
      }
    }

    this.t += dt;
    this.steps++;
    this.lastDt = dt;
    this.accT += dt;
    this.accSteps++;
    const tot = this.totals;
    tot.rain += sums[0] * area; tot.soaked += sums[1] * area; tot.drained += sums[2] * area; tot.river += sums[3] * area; tot.inflow += sums[4] * area; tot.pumped += sums[5] * area;
    tot.pumped += pumped; tot.spilled += spilled; tot.outflow += outVol; tot.sink += inflow[0];

    this.statsClock += dt;
    if (this.statsClock >= STATS_DT) { this.floodStats(this.statsClock); this.statsClock = 0; }
  }

  /** Flood timing per breakpoint height and causes, every STATS_DT seconds. */
  private floodStats(elapsed: number) {
    const g = this.g, { nx, ny, M } = g;
    const eta = this.eta, sEta = g.sEta, zRef = g.zRef, bs = this.bandStart, btm = this.bandTime, prev = this.prevEta;
    const wet = this.rows.wet, t = this.t;
    let q = 0;
    for (let y = 0; y < ny; y++) {
      if (!wet[y]) continue;
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (this.fixed[i] || !g.sN[i]) continue;
        const e = eta[i];
        const base = i * M;
        for (let k = 0; k < M; k++) {
          if (e <= sEta[base + k] + FLOOD_DEPTH) break;
          if (bs[base + k] < 0) bs[base + k] = t;
          btm[base + k] += elapsed;
        }
        // blame the cause while the water is rising (that is when the problem happens)
        if (e > zRef[i] + 0.05 && e > prev[i] + 0.002) this.causeQueue[q++] = i;
        prev[i] = e;
      }
    }
    for (let m = 0; m < q; m++) this.scoreCause(this.causeQueue[m]);
  }

  private scoreCause(i: number) {
    const d = this.g.district[i];
    if (!d) return;
    const dd = this.c.districts[d];
    const backflow = this.backflow;
    // runoff rate right now = rain rate x dQ/dP of the curve-number relation
    const S = this.soilS[i], P = this.cumRain[i], Ia = 0.2 * S;
    const share = P > Ia ? 1 - (S / (P - Ia + S)) ** 2 : 0;
    const rainRunoff = this.rainNow[i] * share;
    const sc = this.causeScore, k = i * 5;
    const add = (c: number, w: number) => { const v = sc[k + c] + w; sc[k + c] = v > 65535 ? 65535 : v; };
    let any = false;
    // several things can go wrong at once; each one that applies gets points
    if (this.nearRiverOverflow(i)) { add(3, 4); any = true; } // river over the walls
    if (backflow[d] < 0.5) { add(this.pumpEff < 0.85 ? 3 : 2, 2); any = true; } // canals full (river high slows pumps)
    if (rainRunoff > dd.pipeCapClean * 0.98) { add(0, 3); any = true; } // more rain than drains are built for
    else if (rainRunoff > dd.inletCap) { add(1, 3); any = true; } // drains would cope if not clogged
    if (!any) add(4, 1); // water ran here from higher ground and pools
  }

  protected nearRiverOverflow(i: number) {
    if (this.c.riverStage <= this.c.dikeCrest - 0.05) return false;
    const { nx, ny } = this.g, x = i % nx, y = (i / nx) | 0, f = this.fixed;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < nx && yy < ny && f[yy * nx + xx] === 1) return true;
    }
    return false;
  }

  /** Snapshot of the current state. */
  frame(): FrameStats {
    const g = this.g, nd = this.c.districts.length, M = g.M;
    const level = new Int16Array(this.n);
    const flooded = new Float64Array(nd), depthSum = new Float64Array(nd), rain = new Float64Array(nd);
    const district = g.district, eta = this.eta, sEta = g.sEta;
    let surface = 0, wetCells = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.fixed[i]) { level[i] = NO_LEVEL; continue; }
      const e = eta[i];
      if (this.V[i] > 1e-6) { wetCells++; level[i] = Math.max(-32000, Math.min(32000, Math.round(e * 100))); } else level[i] = DRY_LEVEL;
      surface += this.V[i];
      const d = district[i];
      rain[d] += this.rainNow[i];
      if (!g.sN[i] || e - FLOOD_DEPTH <= sEta[i * M]) continue;
      const la = g.landArea[i];
      flooded[d] += shareBelowFast(g, i, e - FLOOD_DEPTH) * la;
      depthSum[d] += depthSumFast(g, i, e, FLOOD_DEPTH) * la;
    }
    const districtDepth = new Float32Array(nd), districtFill = new Float32Array(nd), districtPump = new Float32Array(nd), districtRain = new Float32Array(nd);
    let storage = 0;
    for (let d = 1; d < nd; d++) {
      districtDepth[d] = flooded[d] > 0 ? depthSum[d] / flooded[d] : 0;
      districtRain[d] = (rain[d] / (this.districtCells[d] || 1)) * 3.6e6;
      const cap = this.c.districts[d].storageCap;
      districtFill[d] = cap > 0 ? this.storage[d] / cap : 0;
      districtPump[d] = this.pumpedNow[d];
      storage += this.storage[d];
    }
    this.totals.surface = surface * this.cellArea;
    this.totals.storage = storage;
    const T = this.accT || 1;
    const avg = (a: Float64Array) => { const o = new Float32Array(a.length); for (let k = 0; k < a.length; k++) o[k] = a[k] / T; a.fill(0); return o; };
    const districtStorage = new Float32Array(nd);
    for (let d = 1; d < nd; d++) districtStorage[d] = this.storage[d];
    const engine: EngineStats = {
      dt: this.lastDt, dtMean: this.accSteps ? this.accT / this.accSteps : 0, stepsSince: this.accSteps,
      wetCells, faceDepthMax: this.faceDepthMax, pumpEff: this.pumpEff, cells: this.n, startStorage: this.startStorage,
    };
    const out: FrameStats = {
      t: this.t, level, districtFloodedM2: flooded, districtDepth, districtFill, districtPump, districtRain, districtStorage,
      districtInflow: avg(this.accIn), districtSpill: avg(this.accSpill), districtPumpAvg: avg(this.accPump), linkFlow: avg(this.accLink),
      engine, totals: { ...this.totals },
    };
    this.accT = 0; this.accSteps = 0;
    return out;
  }

  /** Highest water level each cell reached (cm; NO_LEVEL on river and sea). */
  maxLevel(): Int16Array {
    const out = new Int16Array(this.n);
    const g = this.g, M = g.M;
    for (let i = 0; i < this.n; i++) {
      if (this.fixed[i]) { out[i] = NO_LEVEL; continue; }
      const v = this.maxV[i], base = i * M;
      if (v <= 1e-6) { out[i] = DRY_LEVEL; continue; }
      let k = 0;
      while (k < M - 1 && v >= g.tVol[base + k + 1]) k++;
      const e = v > 0 ? g.tEta[base + k] + (v - g.tVol[base + k]) * this.tInv[base + k] : g.tEta[base];
      out[i] = Math.max(-32000, Math.min(32000, Math.round(e * 100)));
    }
    return out;
  }

  /** Dominant cause per cell (255 = never flooded). */
  causes(): Uint8Array {
    const out = new Uint8Array(this.n).fill(255);
    for (let i = 0; i < this.n; i++) {
      let best = -1, bestV = 0;
      for (let k = 0; k < 5; k++) {
        const v = this.causeScore[i * 5 + k];
        if (v > bestV) { bestV = v; best = k; }
      }
      if (best >= 0) out[i] = best;
    }
    return out;
  }
}

// ---------------------------------------------------------------- statistics helpers (same maths as level.ts, inlined for speed)

export function shareBelowFast(g: Level, i: number, e: number) {
  const M = g.M, base = i * M, sE = g.sEta, ns = g.sN[i];
  if (e >= sE[base + M - 1]) return 1;
  let k = 0;
  while (k < M - 2 && e >= sE[base + k + 1]) k++;
  const rk = ranksFor(ns, M);
  const z0 = sE[base + k], z1 = sE[base + k + 1];
  const r = z1 > z0 ? rk[k] + ((e - z0) / (z1 - z0)) * (rk[k + 1] - rk[k]) : rk[k + 1];
  return r >= ns ? 1 : r / ns;
}

export function depthSumFast(g: Level, i: number, eta: number, thr: number) {
  const M = g.M, base = i * M, sE = g.sEta, ns = g.sN[i];
  const e = eta - thr;
  const rk = ranksFor(ns, M);
  let sum = 0, prevR = 0, prevZ = sE[base];
  for (let k = 0; k < M; k++) {
    const r = rk[k], z = sE[base + k];
    if (r <= prevR) continue;
    if (z <= e) { sum += (r - prevR) * (eta - (prevZ + z) / 2); prevR = r; prevZ = z; }
    else { const rc = prevR + ((e - prevZ) / (z - prevZ)) * (r - prevR); sum += (rc - prevR) * (eta - (prevZ + e) / 2); return sum / ns; }
  }
  return sum / ns;
}


// ---------------------------------------------------------------- numerical kernels
// Plain functions over typed arrays keep the hot loops simple for the JavaScript optimiser.

// Friction needs depth^(7/3) = d^2 * cbrt(d) on every wet face every step, and Math.cbrt is slow.
// cbrt(d) = (sqrt d)^(2/3): a table over sqrt(d) in [0, 2] (d up to 4 m) with linear
// interpolation is accurate to better than 1e-4 relative from 0.1 mm up.
const CBRT_K = 4096;
const CBRT_T = new Float64Array(2 * CBRT_K + 2);
for (let j = 0; j < CBRT_T.length; j++) CBRT_T[j] = Math.pow(j / CBRT_K, 2 / 3);
export function fastCbrt(d: number) {
  if (d >= 4) return Math.cbrt(d);
  const x = Math.sqrt(d) * CBRT_K;
  const j = x | 0;
  return CBRT_T[j] + (x - j) * (CBRT_T[j + 1] - CBRT_T[j]);
}

function fluxX(nx: number, ny: number, L: number, dx: number, dt: number, manning: number, eta: Float64Array, V: Float64Array, sill: Float32Array, sig: Float32Array, qx: Float64Array, fixed: Uint8Array, rows: RowFlags) {
  const n2 = manning * manning;
  const gdt = G * dt;
  const limF = dx / (4 * dt);
  const wet = rows.wet, dirty = rows.dirtyX;
  const halfInvL = 0.5 / L;
  let dMax = 0;
  for (let y = 0; y < ny; y++) {
    // a dry row whose faces were already zeroed needs no work
    if (wet[y] === 0 && dirty[y] === 0) continue;
    dirty[y] = wet[y];
    const row = y * nx;
    const frow = y * (nx + 1);
    let qLeft = qx[frow]; // old flow of the face to the left (faces are updated in place)
    for (let x = 1; x < nx; x++) {
      const a = row + x - 1, b = a + 1, f = frow + x;
      const qOld = qx[f], ql = qLeft;
      qLeft = qOld;
      const fa = fixed[a], fb = fixed[b];
      if (fa !== 0 && fb !== 0) { qx[f] = 0; continue; } // both held (river/sea)
      const va = fa !== 0 ? BIG : V[a], vb = fb !== 0 ? BIG : V[b];
      if (va <= 0 && vb <= 0) { qx[f] = 0; continue; } // dry
      const ea = eta[a], eb = eta[b];
      const ef = ea > eb ? ea : eb;
      const sb = f * L;
      let S = sill[sb];
      if (ef <= S + 1e-4) { qx[f] = 0; continue; } // below every lane sill
      let k = 1;
      while (k < L) { const s = sill[sb + k]; if (s >= ef) break; S += s; k++; }
      const d = ef - S / k; // mean water depth over the wet lanes
      const wf = k * halfInvL * (sig[a] + sig[b]); // wet share of the face width
      const q0 = (THETA * qOld + SIDE * (ql + qx[f + 1])) / wf;
      let q = (q0 - gdt * d * ((eb - ea) / dx)) / (1 + (gdt * n2 * (q0 < 0 ? -q0 : q0)) / (d * d * fastCbrt(d)));
      q *= wf;
      const lim = (q > 0 ? va : vb) * limF; // never move more water than the upstream cell holds
      if (q > lim) q = lim; else if (q < -lim) q = -lim;
      qx[f] = q;
      if (q !== 0 && d > dMax) dMax = d; // only faces that really carry water set the time step
    }
    // open edges: water may leave the grid, never enters
    const iw = row, ie = row + nx - 1;
    qx[frow] = fixed[iw] === 0 && V[iw] > 1e-3 ? -edgeFlow(V[iw], sig[iw], manning, limF) : 0;
    qx[frow + nx] = fixed[ie] === 0 && V[ie] > 1e-3 ? edgeFlow(V[ie], sig[ie], manning, limF) : 0;
  }
  return dMax;
}

let rowBufA = new Float64Array(0), rowBufB = new Float64Array(0);

function fluxY(nx: number, ny: number, L: number, dy: number, dt: number, manning: number, eta: Float64Array, V: Float64Array, sill: Float32Array, sig: Float32Array, qy: Float64Array, fixed: Uint8Array, rows: RowFlags) {
  const n2 = manning * manning;
  const gdt = G * dt;
  const limF = dy / (4 * dt);
  const wet = rows.wet, dirty = rows.dirtyY;
  const halfInvL = 0.5 / L;
  let dMax = 0;
  if (rowBufA.length < nx) { rowBufA = new Float64Array(nx); rowBufB = new Float64Array(nx); }
  // old flows of the face row above (faces are updated in place, row by row)
  let above = rowBufA, cur = rowBufB, aboveSaved = false;
  for (let y = 1; y < ny; y++) {
    const active = wet[y - 1] | wet[y];
    if (active === 0 && dirty[y] === 0) { aboveSaved = false; continue; }
    dirty[y] = active;
    const row = (y - 1) * nx;
    const fr = y * nx;
    cur.set(qy.subarray(fr, fr + nx));
    const upRow = (y - 1) * nx;
    for (let x = 0; x < nx; x++) {
      const a = row + x, b = a + nx, f = b; // face index y*nx + x
      const qOld = cur[x];
      const qUp = aboveSaved ? above[x] : qy[upRow + x];
      const qDown = y < ny - 1 ? qy[f + nx] : 0;
      const fa = fixed[a], fb = fixed[b];
      if (fa !== 0 && fb !== 0) { qy[f] = 0; continue; }
      const va = fa !== 0 ? BIG : V[a], vb = fb !== 0 ? BIG : V[b];
      if (va <= 0 && vb <= 0) { qy[f] = 0; continue; }
      const ea = eta[a], eb = eta[b];
      const ef = ea > eb ? ea : eb;
      const sb = f * L;
      let S = sill[sb];
      if (ef <= S + 1e-4) { qy[f] = 0; continue; }
      let k = 1;
      while (k < L) { const s = sill[sb + k]; if (s >= ef) break; S += s; k++; }
      const d = ef - S / k;
      const wf = k * halfInvL * (sig[a] + sig[b]);
      const q0 = (THETA * qOld + SIDE * (qUp + qDown)) / wf;
      let q = (q0 - gdt * d * ((eb - ea) / dy)) / (1 + (gdt * n2 * (q0 < 0 ? -q0 : q0)) / (d * d * fastCbrt(d)));
      q *= wf;
      const lim = (q > 0 ? va : vb) * limF;
      if (q > lim) q = lim; else if (q < -lim) q = -lim;
      qy[f] = q;
      if (q !== 0 && d > dMax) dMax = d;
    }
    const t = above; above = cur; cur = t; aboveSaved = true;
  }
  for (let x = 0; x < nx; x++) {
    const it = x, ib = (ny - 1) * nx + x;
    qy[x] = fixed[it] === 0 && V[it] > 1e-3 ? -edgeFlow(V[it], sig[it], manning, limF) : 0;
    qy[ny * nx + x] = fixed[ib] === 0 && V[ib] > 1e-3 ? edgeFlow(V[ib], sig[ib], manning, limF) : 0;
  }
  return dMax;
}

/** Outflow over an open edge: normal flow on a gentle slope, never more than a quarter of the cell. */
function edgeFlow(V: number, sig: number, manning: number, limF: number) {
  const du = V / sig;
  const q = (sig * Math.pow(du, 5 / 3) * 0.03) / manning;
  const lim = V * limF;
  return q < lim ? q : lim;
}

/** Water balance per cell plus the new water level. sums = [rain, soaked, drained, into river] in metres. */
/** Points a cell's cached segment at table segment k. */
function setSeg(i: number, k: number, M: number, tEta: Float32Array, tVol: Float32Array, tInv: Float64Array, lo: Float64Array, hi: Float64Array, e: Float64Array, sl: Float64Array) {
  const b = i * M + k;
  lo[i] = tVol[b];
  hi[i] = k < M - 1 ? tVol[b + 1] : Infinity;
  e[i] = tEta[b];
  sl[i] = tInv[b];
}

function continuity(
  nx: number, ny: number, M: number, dx: number, dy: number, dt: number, V: Float64Array, eta: Float64Array, seg: Uint8Array,
  tEta: Float32Array, tVol: Float32Array, tInv: Float64Array, segLo: Float64Array, segHi: Float64Array, segE: Float64Array, segS: Float64Array,
  maxV: Float64Array, qx: Float64Array, qy: Float64Array, fixed: Uint8Array,
  rainNow: Float32Array, soilS: Float32Array, cumRain: Float32Array, cumQ: Float64Array, inlet: Float32Array, district: Uint8Array, backflow: Float32Array, inflow: Float64Array, sums: Float64Array,
  rows: RowFlags, src: Float32Array | null, pumpRate: Float32Array | null, pumpBase: Float32Array | null,
) {
  const wet = rows.wet, fixedRow = rows.fixed, rainRow = rows.rain, srcRow = rows.src, dX = rows.dirtyX, dY = rows.dirtyY;
  let rainVol = 0, soakVol = 0, drainVol = 0, riverVol = 0, srcVol = 0, pumpVol = 0;
  const kx = dt / dx, ky = dt / dy;
  const M1 = M - 1;
  for (let y = 0; y < ny; y++) {
    // rows with no water, no rain and no water arriving from a neighbouring row stay dry
    if (wet[y] === 0 && rainRow[y] === 0 && srcRow[y] === 0 && dX[y] === 0 && dY[y] === 0 && dY[y + 1] === 0) continue;
    let rowWet = fixedRow[y];
    const row = y * nx, frow = y * (nx + 1);
    for (let x = 0; x < nx; x++) {
      const i = row + x, fx = frow + x;
      const div = (qx[fx] - qx[fx + 1]) * kx + (qy[i] - qy[i + nx]) * ky;
      if (fixed[i] !== 0) { riverVol += div; continue; }
      let v = V[i] + div;
      if (src !== null && src[i] > 0) { const sv = src[i] * dt; v += sv; srcVol += sv; }
      const r = rainNow[i];
      if (r > 0) {
        // SCS curve number: Q(P) = (P - 0.2S)^2 / (P + 0.8S); this step's runoff is Q(P+dP) - Q(P)
        const rr = r * dt;
        const S = soilS[i], Ia = 0.2 * S;
        const p1 = cumRain[i] + rr;
        cumRain[i] = p1;
        const q1 = p1 > Ia ? ((p1 - Ia) * (p1 - Ia)) / (p1 - Ia + S) : 0;
        const run = q1 - cumQ[i];
        cumQ[i] = q1;
        v += run;
        rainVol += rr;
        soakVol += rr - run;
      }
      if (v > 0) {
        const cap = inlet[i] * backflow[district[i]] * dt;
        if (cap > 0) {
          const take = v < cap ? v : cap;
          v -= take;
          inflow[district[i]] += take;
          drainVol += take;
        }
      }
      // pumping stations take new flood water (above the level they pump down to) out to the rivers
      if (pumpRate !== null && pumpRate[i] > 0 && v > pumpBase![i]) {
        const take = Math.min(v - pumpBase![i], pumpRate[i] * dt);
        v -= take;
        pumpVol += take;
      }
      if (v > 0) {
        if (v > maxV[i]) maxV[i] = v;
        rowWet = 1;
      } else v = 0;
      // water level from the cell's storage table; the segment rarely changes between steps
      if (v < segLo[i] || v >= segHi[i]) {
        const base = i * M;
        let k = seg[i];
        while (k < M1 && v >= tVol[base + k + 1]) k++;
        while (k > 0 && v < tVol[base + k]) k--;
        seg[i] = k;
        setSeg(i, k, M, tEta, tVol, tInv, segLo, segHi, segE, segS);
      }
      eta[i] = segE[i] + (v - segLo[i]) * segS[i];
      V[i] = v;
    }
    wet[y] = rowWet;
  }
  sums[0] = rainVol; sums[1] = soakVol; sums[2] = drainVol; sums[3] = riverVol; sums[4] = srcVol; sums[5] = pumpVol;
}

/** Fill a mask with the cells whose centres fall inside the polygon rings (lon/lat). */
export function rasterizeRings(grid: { nx: number; ny: number; lon0: number; lat1: number; cell: number }, rings: number[][][], mask: Uint8Array) {
  const { nx, ny, lon0, lat1, cell } = grid;
  const toCol = (lon: number) => (lon - lon0) / cell;
  const toRow = (lat: number) => (lat1 - lat) / cell;
  let minR = Infinity, maxR = -Infinity;
  for (const ring of rings) for (const p of ring) { const r = toRow(p[1]); if (r < minR) minR = r; if (r > maxR) maxR = r; }
  const r0 = Math.max(0, Math.floor(minR)), r1 = Math.min(ny - 1, Math.ceil(maxR));
  for (let row = r0; row <= r1; row++) {
    const cy = row + 0.5;
    const xs: number[] = [];
    for (const ring of rings) {
      for (let k = 0; k < ring.length - 1; k++) {
        const ay = toRow(ring[k][1]), by = toRow(ring[k + 1][1]);
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) {
          const ax = toCol(ring[k][0]), bx = toCol(ring[k + 1][0]);
          xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
        }
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil(xs[k] - 0.5)), c1 = Math.min(nx - 1, Math.floor(xs[k + 1] - 0.5));
      for (let c = c0; c <= c1; c++) mask[row * nx + c] = 1;
    }
  }
}

