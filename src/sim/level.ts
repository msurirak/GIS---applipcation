// Simulation levels of detail. A level is a grid of square cells, each made of f x f pixels of
// the 30 m terrain (f = 6, 3, 2 or 1: 180, 90, 60 or 30 m cells).
//
// Coarse cells are not flat. Every cell keeps a small table of how its 30 m ground fills up
// ("subgrid" tables, as in SFINCS and other modern flood models): with little water only the
// lowest pixels are wet and deep, with more water the level rises and spreads. Faces between
// cells keep the sill height of each 30 m lane water has to cross. So a 180 m run still puts
// water on the low streets and stops at walls, and all levels describe the same ground.
import { W_CLASS, W_DIKE, W_POND, W_RIVER, W_SEA, type Fine, type RoadLines } from './terrain.ts';

export type Factor = 1 | 2 | 3 | 6;

export interface FineMeta { nx: number; ny: number; lon0: number; lat1: number; cell: number; dx: number; dy: number }

/** Where a level sits on the 30 m terrain. `sub` > 1 = cells smaller than a 30 m pixel (15 m or
 *  10 m): the level then runs on ground interpolated from the 30 m pixels, `factor` is 1 and a
 *  cell covers 1/sub of a pixel side. */
export interface LevelGeom { name: 'city' | 'detail' | 'country' | 'patch'; factor: Factor; fx0: number; fy0: number; nx: number; ny: number; sub?: Sub }
export type Sub = 1 | 2 | 3;

export interface Level extends LevelGeom {
  sub: Sub;
  n: number;
  dx: number; // metres between cell centres east-west
  dy: number;
  lon0: number; // west edge (degrees)
  lat1: number; // north edge
  cell: number; // cell size in degrees
  M: number; // breakpoints per storage table
  L: number; // lanes per face (= factor)
  district: Uint8Array; // majority district id
  fixed: Uint8Array; // 1 = river (held at the river stage), 2 = sea
  canalFrac: Float32Array; // 0..1 share of nearby canals (fast drainage)
  sig: Float32Array; // usable share of the surface (1 / street concentration)
  zLow: Float32Array; // lowest land pixel (m)
  tEta: Float32Array; // n*M water levels at the breakpoints (m)
  tVol: Float32Array; // n*M water volume at those levels, as metres over the whole cell
  top: Float32Array; // volume added per metre of rise once every pixel is wet
  // land that is not pond, lake or river: used for flooded area, depth figures and the map
  sN: Uint8Array | Uint16Array; // number of such pixels in the cell
  sEta: Float32Array; // n*M their heights at the breakpoint ranks (m)
  zRef: Float32Array; // 10th percentile of their heights (m); "flooded" = level 10 cm above it
  landArea: Float32Array; // m2 of such land in the cell
  sillX: Float32Array; // (nx+1)*ny*L lane sills of the west faces, sorted low to high
  sillY: Float32Array; // nx*(ny+1)*L lane sills of the north faces
}

export const FACTOR_M: Record<Factor, number> = { 6: 10, 3: 9, 2: 4, 1: 1 };
export const LEVEL_METRES: Record<Factor, number> = { 6: 180, 3: 90, 2: 60, 1: 30 };
/** Largest detailed area per level (cells); bigger areas would take too long or use too much memory. */
export const MAX_CELLS: Record<Factor, number> = { 6: 200_000, 3: 600_000, 2: 450_000, 1: 500_000 };
/** Same for the levels finer than the terrain (15 m and 10 m). */
export const MAX_SUB_CELLS: Record<Sub, number> = { 1: 500_000, 2: 400_000, 3: 400_000 };
export const levelMetres = (factor: Factor, sub: Sub = 1) => (sub > 1 ? 30 / sub : LEVEL_METRES[factor]);
export const maxCells = (factor: Factor, sub: Sub = 1) => (sub > 1 ? MAX_SUB_CELLS[sub] : MAX_CELLS[factor]);
/** Longest time step per level (s); the actual step is usually set by the water depth. */
export const levelDtMax = (factor: Factor, sub: Sub = 1) => (sub === 3 ? 3 : sub === 2 ? 5 : factor === 1 ? 10 : factor === 2 ? 20 : factor === 3 ? 30 : 60);
export const NO_DATA = 1e9;

/** 1-based ranks of the breakpoints: denser at the low end, where shallow water decides what floods. */
const rankCache = new Map<string, Int32Array>();
export function breakRanks(N: number, M: number): Int32Array {
  const key = `${N}/${M}`;
  let r = rankCache.get(key);
  if (r) return r;
  r = new Int32Array(M);
  if (N <= M) {
    for (let k = 0; k < M; k++) r[k] = Math.max(1, Math.min(N, k + 1));
  } else {
    for (let k = 0; k < M; k++) r[k] = Math.round(1 + (N - 1) * Math.pow(k / (M - 1), 1.7));
    for (let k = 1; k < M; k++) if (r[k] <= r[k - 1]) r[k] = r[k - 1] + 1;
    for (let k = M - 1; k > 0; k--) if (r[k] > N - (M - 1 - k)) r[k] = N - (M - 1 - k);
  }
  rankCache.set(key, r);
  return r;
}

export function cityGeom(fm: FineMeta): LevelGeom {
  return { name: 'city', factor: 6, fx0: 0, fy0: 0, nx: Math.floor(fm.nx / 6), ny: Math.floor(fm.ny / 6) };
}

/** Detailed level around some districts: their bounding box (30 m pixels) plus a margin,
 *  snapped to the 180 m city grid so the two levels line up exactly. */
export function detailGeom(fm: FineMeta, boxes: [number, number, number, number][], factor: Factor, marginPx = 30): LevelGeom | null {
  if (!boxes.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
  const C = Math.floor(fm.nx / 6) * 6, R = Math.floor(fm.ny / 6) * 6;
  x0 = Math.max(0, Math.floor((x0 - marginPx) / 6) * 6);
  y0 = Math.max(0, Math.floor((y0 - marginPx) / 6) * 6);
  x1 = Math.min(C, Math.ceil((x1 + 1 + marginPx) / 6) * 6);
  y1 = Math.min(R, Math.ceil((y1 + 1 + marginPx) / 6) * 6);
  return { name: 'detail', factor, fx0: x0, fy0: y0, nx: (x1 - x0) / factor, ny: (y1 - y0) / factor };
}

/** Width and height of a level in 30 m pixels. */
export const pixelSpan = (g: { nx: number; ny: number; factor: number; sub?: number }) => [(g.nx * g.factor) / (g.sub || 1), (g.ny * g.factor) / (g.sub || 1)] as const;

/** Terrain for a level finer than 30 m: the 30 m pixels of the area, each split into sub x sub
 *  smaller pixels. Heights are blended between neighbouring land pixels (bilinear), so the
 *  ground gets smoother, not more detailed - the source data is 30 m. Water classes, districts
 *  and flood walls are copied from the pixel each small pixel lies in. */
export function refineTerrain(fine: Fine, fm: FineMeta, fx0: number, fy0: number, w30: number, h30: number, sub: Sub): { fine: Fine; fm: FineMeta } {
  const NX = w30 * sub, NY = h30 * sub, N = NX * NY, FX = fine.nx, FY = fine.ny;
  const z = new Int16Array(N), d = new Uint8Array(N), w = new Uint8Array(N), cf = new Uint8Array(N);
  const isWater = (p: number) => (fine.w[p] & W_CLASS) === W_RIVER || (fine.w[p] & W_SEA) !== 0;
  for (let Y = 0; Y < NY; Y++) {
    const fy = fy0 + (Y + 0.5) / sub; // continuous 30 m pixel coordinate (pixel edges at integers)
    const py = Math.min(FY - 1, Math.floor(fy));
    const gy = fy - 0.5, ya = Math.max(0, Math.min(FY - 2, Math.floor(gy))), ty = Math.max(0, Math.min(1, gy - ya));
    for (let X = 0; X < NX; X++) {
      const fx = fx0 + (X + 0.5) / sub;
      const px = Math.min(FX - 1, Math.floor(fx));
      const p = py * FX + px, q = Y * NX + X;
      d[q] = fine.d[p]; w[q] = fine.w[p]; cf[q] = fine.cf[p];
      if (isWater(p)) { z[q] = fine.z[p]; continue; }
      const gx = fx - 0.5, xa = Math.max(0, Math.min(FX - 2, Math.floor(gx))), tx = Math.max(0, Math.min(1, gx - xa));
      const own = fine.z[p];
      const at = (pp: number) => (isWater(pp) || (fine.w[pp] & W_DIKE) !== (fine.w[p] & W_DIKE) ? own : fine.z[pp]);
      const b = ya * FX + xa;
      const v = (at(b) * (1 - tx) + at(b + 1) * tx) * (1 - ty) + (at(b + FX) * (1 - tx) + at(b + FX + 1) * tx) * ty;
      z[q] = Math.round(v);
    }
  }
  return {
    fine: { nx: NX, ny: NY, z, d, w, cf },
    fm: { nx: NX, ny: NY, lon0: fm.lon0 + fx0 * fm.cell, lat1: fm.lat1 - fy0 * fm.cell, cell: fm.cell / sub, dx: fm.dx / sub, dy: fm.dy / sub },
  };
}

/** Builds a level; for 15 m / 10 m levels (geom.sub > 1) on interpolated ground. */
export function buildAnyLevel(fine: Fine, fm: FineMeta, geom: LevelGeom, opts: LevelOptions): Level {
  const sub = geom.sub || 1;
  if (sub === 1) return buildLevel(fine, fm, geom, opts);
  // geom is in 30 m pixels with factor 1; nx/ny count the small cells
  const r = refineTerrain(fine, fm, geom.fx0, geom.fy0, geom.nx / sub, geom.ny / sub, sub);
  const lv = buildLevel(r.fine, r.fm, { name: geom.name, factor: 1, fx0: 0, fy0: 0, nx: geom.nx, ny: geom.ny }, opts);
  return { ...lv, fx0: geom.fx0, fy0: geom.fy0, sub };
}

export interface LevelOptions {
  crest: number; // top of the river flood walls (m)
  sigma: Float32Array; // usable share of the surface per district id (index 0 = outside Bangkok)
  /** breakpoints per storage table (default by factor) */
  M?: number;
  /** lanes per face (default: one per pixel row). Fewer lanes keep the lowest sill of every group of
   *  pixel rows, so water starts to cross at the same height and the wet width is at most one group too wide. */
  lanes?: number;
  /** sill between sea and land cells (m); default 1.2 (Bangkok's coastal embankment), null = none */
  coastWall?: number | null;
}

export function buildLevel(fine: Fine, fm: FineMeta, geom: LevelGeom, opts: LevelOptions): Level {
  const f = geom.factor, f2 = f * f, M = opts.M ?? FACTOR_M[f as Factor], L = f;
  const { nx, ny } = geom, n = nx * ny;
  const FX = fine.nx;
  const cellArea = fm.dx * f * fm.dy * f;
  const district = new Uint8Array(n), fixed = new Uint8Array(n), canalFrac = new Float32Array(n), sig = new Float32Array(n);
  const zLow = new Float32Array(n), tEta = new Float32Array(n * M), tVol = new Float32Array(n * M), top = new Float32Array(n);
  const sN = f2 > 255 ? new Uint16Array(n) : new Uint8Array(n), sEta = new Float32Array(n * M), zRef = new Float32Array(n), landArea = new Float32Array(n);
  const crest = opts.crest;
  /** height the model uses for a pixel: flood walls are at least as high as their crest */
  const zAt = (p: number) => { const v = fine.z[p] / 100; return (fine.w[p] & W_DIKE) && v < crest ? crest : v; };

  const land = new Float64Array(f2), stat = new Float64Array(f2), votes = new Uint16Array(256);
  for (let cy = 0; cy < ny; cy++) {
    for (let cx = 0; cx < nx; cx++) {
      const i = cy * nx + cx;
      let nl = 0, ns = 0, river = 0, sea = 0, cfs = 0, best = 0;
      for (let dy = 0; dy < f; dy++) {
        const row = (geom.fy0 + cy * f + dy) * FX + geom.fx0 + cx * f;
        for (let dx = 0; dx < f; dx++) {
          const p = row + dx, w = fine.w[p];
          const dd = fine.d[p];
          if (++votes[dd] > votes[best]) best = dd;
          cfs += fine.cf[p];
          if ((w & W_CLASS) === W_RIVER) { river++; continue; }
          if (w & W_SEA) sea++;
          const zv = zAt(p);
          land[nl++] = zv;
          if (!(w & (W_POND | W_SEA))) stat[ns++] = zv;
        }
      }
      for (let dy = 0; dy < f; dy++) {
        const row = (geom.fy0 + cy * f + dy) * FX + geom.fx0 + cx * f;
        for (let dx = 0; dx < f; dx++) votes[fine.d[row + dx]] = 0;
      }
      district[i] = best;
      canalFrac[i] = cfs / (255 * f2);
      sig[i] = opts.sigma[best] ?? 1;
      if (river * 2 >= f2) fixed[i] = 1;
      else if (sea * 2 > f2) fixed[i] = 2;
      const base = i * M;
      if (fixed[i] || nl === 0) {
        zLow[i] = nl ? Math.min(...land.subarray(0, nl)) : 0;
        for (let k = 0; k < M; k++) { tEta[base + k] = zLow[i]; tVol[base + k] = 0; sEta[base + k] = NO_DATA; }
        top[i] = 1; zRef[i] = NO_DATA;
        continue;
      }
      const ls = land.subarray(0, nl).sort();
      zLow[i] = ls[0];
      const s = sig[i];
      const rk = breakRanks(nl, M);
      // prefix sums on the fly: V(level = z_r) = s * (r * z_r - sum of the r lowest) / f^2
      let r = 0, sum = 0;
      for (let k = 0; k < M; k++) {
        const rr = rk[k];
        while (r < rr) sum += ls[r++];
        const zr = ls[rr - 1];
        tEta[base + k] = zr;
        tVol[base + k] = (s * (rr * zr - sum)) / f2;
      }
      top[i] = (s * nl) / f2;
      sN[i] = ns;
      landArea[i] = (ns / f2) * cellArea;
      if (ns) {
        const ss = stat.subarray(0, ns).sort();
        const sk = breakRanks(ns, M);
        for (let k = 0; k < M; k++) sEta[base + k] = ss[sk[k] - 1];
        zRef[i] = ss[Math.max(0, Math.ceil(ns * 0.1) - 1)];
      } else {
        for (let k = 0; k < M; k++) sEta[base + k] = NO_DATA;
        zRef[i] = NO_DATA;
      }
    }
  }

  // Lane sills: one lane per pixel row crossing the face. Inside a cell the storage table already
  // lets water spread to every pixel below the level, so the only thing that can stop water
  // between two cells is the ground right at their shared edge: the higher of the two pixels
  // that touch across the face (for 30 m cells this is the usual max(zA, zB)).
  const sillX = new Float32Array((nx + 1) * ny * L).fill(NO_DATA);
  const sillY = new Float32Array(nx * (ny + 1) * L).fill(NO_DATA);
  const half0 = f - 1, half1 = 1;
  const lanes = new Float64Array(L);
  // A lane that runs through river pixels between two land cells would be a shortcut through the
  // river: block it. Next to a river cell, the river pixels are the river itself; the land side
  // (and the flood wall, see wallRule) decides.
  const laneSill = (landMax: number, river: boolean, byRiver: boolean) => {
    if (river && !byRiver) return NO_DATA;
    return landMax === -Infinity ? crest : landMax;
  };
  const wallRule = (a: number, b: number) => {
    const fa = fixed[a], fb = fixed[b];
    if ((fa === 1 && !fb) || (fb === 1 && !fa)) return crest; // continuous flood wall along the river
    if (opts.coastWall !== null && ((fa === 2 && !fb) || (fb === 2 && !fa))) return opts.coastWall ?? 1.2; // coastal embankment
    return -Infinity;
  };
  for (let cy = 0; cy < ny; cy++) {
    for (let x = 1; x < nx; x++) {
      const a = cy * nx + x - 1, b = a + 1;
      const fi = (cy * (nx + 1) + x) * L;
      if (fixed[a] && fixed[b]) continue;
      const xa = geom.fx0 + (x - 1) * f + half0, xb = geom.fx0 + x * f + half1 - 1;
      const byRiver = fixed[a] === 1 || fixed[b] === 1;
      for (let r = 0; r < L; r++) {
        const row = (geom.fy0 + cy * f + r) * FX;
        let m = -Infinity, river = false;
        for (let px = xa; px <= xb; px++) {
          const p = row + px;
          if ((fine.w[p] & W_CLASS) === W_RIVER) { river = true; continue; }
          const v = zAt(p); if (v > m) m = v;
        }
        lanes[r] = laneSill(m, river, byRiver);
      }
      lanes.sort();
      const wall = wallRule(a, b);
      for (let r = 0; r < L; r++) sillX[fi + r] = Math.max(lanes[r], wall);
    }
  }
  for (let y = 1; y < ny; y++) {
    for (let cx = 0; cx < nx; cx++) {
      const a = (y - 1) * nx + cx, b = a + nx;
      const fi = (y * nx + cx) * L;
      if (fixed[a] && fixed[b]) continue;
      const ya = geom.fy0 + (y - 1) * f + half0, yb = geom.fy0 + y * f + half1 - 1;
      const byRiver = fixed[a] === 1 || fixed[b] === 1;
      for (let r = 0; r < L; r++) {
        const col = geom.fx0 + cx * f + r;
        let m = -Infinity, river = false;
        for (let py = ya; py <= yb; py++) {
          const p = py * FX + col;
          if ((fine.w[p] & W_CLASS) === W_RIVER) { river = true; continue; }
          const v = zAt(p); if (v > m) m = v;
        }
        lanes[r] = laneSill(m, river, byRiver);
      }
      lanes.sort();
      const wall = wallRule(a, b);
      for (let r = 0; r < L; r++) sillY[fi + r] = Math.max(lanes[r], wall);
    }
  }

  if (fine.roads && f > 1) roadWeirs(fine.roads, geom, fine, sillX, sillY, L);

  const out = {
    ...geom, sub: 1 as Sub, n, M, L,
    dx: fm.dx * f, dy: fm.dy * f, lon0: fm.lon0 + geom.fx0 * fm.cell, lat1: fm.lat1 - geom.fy0 * fm.cell, cell: fm.cell * f,
    district, fixed, canalFrac, sig, zLow, tEta, tVol, top, sN, sEta, zRef, landArea, sillX, sillY,
  };
  return opts.lanes && opts.lanes < L ? fewerLanes(out, opts.lanes) : out;
}

/** Same level with `lanes` lanes per face: lane j takes the lowest sill of the j-th group of sorted sills. */
export function fewerLanes(lv: Level, lanes: number): Level {
  const L = lv.L;
  if (L % lanes) throw new Error(`lanes (${lanes}) must divide ${L}`);
  const g = L / lanes;
  const cut = (s: Float32Array) => {
    const faces = s.length / L, o = new Float32Array(faces * lanes);
    for (let f = 0; f < faces; f++) for (let j = 0; j < lanes; j++) o[f * lanes + j] = s[f * L + j * g];
    return o;
  };
  return { ...lv, L: lanes, sillX: cut(lv.sillX), sillY: cut(lv.sillY) };
}

// ---------------------------------------------------------------- table lookups (also used by the renderer)

/** Water level for a volume (m over the whole cell). */
export function levelOf(lv: Level, i: number, V: number): number {
  const M = lv.M, base = i * M, tE = lv.tEta, tV = lv.tVol;
  if (V <= 0) return tE[base];
  let k = 0;
  while (k < M - 1 && V >= tV[base + k + 1]) k++;
  if (k === M - 1) return tE[base + k] + (V - tV[base + k]) / lv.top[i];
  const dv = tV[base + k + 1] - tV[base + k];
  return tE[base + k] + (V - tV[base + k]) * ((tE[base + k + 1] - tE[base + k]) / dv);
}

/** Volume (m over the whole cell) needed to raise the water to `eta`. */
export function volumeAt(lv: Level, i: number, eta: number): number {
  const M = lv.M, base = i * M, tE = lv.tEta, tV = lv.tVol;
  if (eta <= tE[base]) return 0;
  let k = 0;
  while (k < M - 1 && eta >= tE[base + k + 1]) k++;
  if (k === M - 1) return tV[base + k] + (eta - tE[base + k]) * lv.top[i];
  const de = tE[base + k + 1] - tE[base + k];
  return de > 0 ? tV[base + k] + (eta - tE[base + k]) * ((tV[base + k + 1] - tV[base + k]) / de) : tV[base + k];
}

/** Land (not pond or river) below height `e`, as a share of that land (0..1). */
export function shareBelow(lv: Level, i: number, e: number): number {
  const ns = lv.sN[i];
  if (!ns) return 0;
  const M = lv.M, base = i * M, sE = lv.sEta;
  if (e < sE[base]) return 0;
  const rk = breakRanks(ns, M);
  if (e >= sE[base + M - 1]) return 1;
  let k = 0;
  while (k < M - 2 && e >= sE[base + k + 1]) k++;
  const z0 = sE[base + k], z1 = sE[base + k + 1];
  const r = z1 > z0 ? rk[k] + ((e - z0) / (z1 - z0)) * (rk[k + 1] - rk[k]) : rk[k + 1];
  return Math.min(1, r / ns);
}

/** Sum of water depth over the land deeper than `thr` (metres x share of land), for mean-depth figures. */
export function depthSumBelow(lv: Level, i: number, eta: number, thr: number): number {
  const ns = lv.sN[i];
  if (!ns) return 0;
  const M = lv.M, base = i * M, sE = lv.sEta;
  const e = eta - thr;
  if (e < sE[base]) return 0;
  const rk = breakRanks(ns, M);
  // integrate (eta - z) over the sorted heights, z piecewise linear in rank between breakpoints
  let sum = 0;
  let prevR = 0, prevZ = sE[base];
  for (let k = 0; k < M; k++) {
    const r = rk[k], z = sE[base + k];
    if (r <= prevR) continue;
    if (z <= e) {
      sum += (r - prevR) * (eta - (prevZ + z) / 2);
      prevR = r; prevZ = z;
    } else {
      const rCut = prevR + ((e - prevZ) / (z - prevZ)) * (r - prevR);
      sum += (rCut - prevR) * (eta - (prevZ + e) / 2);
      return sum / ns;
    }
  }
  return sum / ns;
}

/** Raised roads on coarse cells. Inside a 90 or 180 m cell a road embankment would not stop anything (the
 *  cell is one pool), so, as flood models do with levees and embankments ("weirs" in SFINCS), each raised
 *  road is moved onto the nearest cell edges: its pixel chain is snapped to cell corners and every edge
 *  between two snapped corners gets the road surface as its sill. Water crosses there only over the road,
 *  except through the lanes where a canal or river crosses the edge (the road bridges or culverts it):
 *  as many of the lowest lanes as there are water pixels along the edge stay as they were. */
export function roadWeirs(r: RoadLines, geom: LevelGeom, fine: Pick<Fine, 'nx' | 'ny' | 'w'>, sillX: Float32Array, sillY: Float32Array, L: number) {
  const f = geom.factor, { nx, ny } = geom, FX = fine.nx, FY = fine.ny;
  const crestX = new Map<number, number>(), crestY = new Map<number, number>();
  const put = (m: Map<number, number>, face: number, crest: number) => { const have = m.get(face); if (have === undefined || crest > have) m.set(face, crest); };
  for (let w = 0; w < r.wayOff.length; w++) {
    const o = r.wayOff[w], end = o + r.wayLen[w];
    for (let k = o; k + 1 < end; k++) {
      if (!r.raised[k] || !r.raised[k + 1]) continue;
      const p0 = r.pix[k], p1 = r.pix[k + 1];
      const i0 = Math.round(((p0 % FX) + 0.5 - geom.fx0) / f), j0 = Math.round((Math.floor(p0 / FX) + 0.5 - geom.fy0) / f);
      const i1 = Math.round(((p1 % FX) + 0.5 - geom.fx0) / f), j1 = Math.round((Math.floor(p1 / FX) + 0.5 - geom.fy0) / f);
      const crest = Math.min(r.z[k], r.z[k + 1]) / 100;
      // along a row of corners: the north face of cell (min(i0, i1), j0)
      if (i0 !== i1) { const i = Math.min(i0, i1); if (i >= 0 && i < nx && j0 >= 1 && j0 < ny) put(crestY, j0 * nx + i, crest); }
      // then along a column of corners: the west face of cell (i1, min(j0, j1))
      if (j0 !== j1) { const j = Math.min(j0, j1); if (j >= 0 && j < ny && i1 >= 1 && i1 < nx) put(crestX, j * (nx + 1) + i1, crest); }
    }
  }
  const wet = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= FX || py >= FY) return false;
    const w = fine.w[py * FX + px];
    return (w & W_CLASS) >= 2 || (w & (W_SEA | W_POND)) !== 0;
  };
  for (const [face, crest] of crestY) {
    const j = Math.floor(face / nx), i = face % nx, ya = geom.fy0 + j * f - 1;
    let wetPx = 0;
    for (let x = geom.fx0 + i * f; x < geom.fx0 + (i + 1) * f; x++) if (wet(x, ya) || wet(x, ya + 1)) wetPx++;
    const open = Math.ceil((wetPx * L) / f); // faces may keep fewer lanes than pixels (see fewerLanes)
    for (let q = face * L + open; q < face * L + L; q++) if (sillY[q] < crest) sillY[q] = crest;
  }
  for (const [face, crest] of crestX) {
    const j = Math.floor(face / (nx + 1)), i = face % (nx + 1), xa = geom.fx0 + i * f - 1;
    let wetPx = 0;
    for (let y = geom.fy0 + j * f; y < geom.fy0 + (j + 1) * f; y++) if (wet(xa, y) || wet(xa + 1, y)) wetPx++;
    const open = Math.ceil((wetPx * L) / f);
    for (let q = face * L + open; q < face * L + L; q++) if (sillX[q] < crest) sillX[q] = crest;
  }
  return crestX.size + crestY.size;
}
