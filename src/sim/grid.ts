// Builds the simulation levels for a run and links a detailed level to the city level around it.
import type { FloodEngine } from './engine.ts';
import { buildLevel, cityGeom, detailGeom, maxCells, pixelSpan, type Factor, type Level, type LevelGeom, type Sub } from './level.ts';
import type { Fine } from './terrain.ts';
import type { GridMeta } from './scenario.ts';

/** sub = 2 or 3 makes 15 m or 10 m cells (factor is then 1). */
export interface AreaRequest { mode: 'city' | 'detail'; districts: number[]; factor: Factor; sub?: Sub }

/** Detailed area for some districts at a given level (null for the whole-city run). */
export function areaGeom(meta: GridMeta, districts: number[], factor: Factor, sub: Sub = 1): LevelGeom | null {
  const boxes = districts.map((id) => meta.districts[id - 1]?.bbox).filter(Boolean) as [number, number, number, number][];
  const g = detailGeom(meta.fine, boxes, sub > 1 ? 1 : factor);
  if (!g || sub === 1) return g;
  return { ...g, nx: g.nx * sub, ny: g.ny * sub, sub };
}

/** Cells a detailed run would have (for the "too big" warning before running). */
export function areaCells(meta: GridMeta, districts: number[], factor: Factor, sub: Sub = 1) {
  const g = areaGeom(meta, districts, factor, sub);
  return g ? g.nx * g.ny : 0;
}
export const tooBig = (meta: GridMeta, districts: number[], factor: Factor, sub: Sub = 1) => areaCells(meta, districts, factor, sub) > maxCells(factor, sub);

export function buildCity(fine: Fine, meta: GridMeta, crest: number, sigma: Float32Array): Level {
  return buildLevel(fine, meta.fine, cityGeom(meta.fine), { crest, sigma });
}

/** Share of each district's pixels that fall inside a level (1 for the whole city). */
export function districtShare(fine: Fine, meta: GridMeta, g: LevelGeom): Float64Array {
  const inside = new Float64Array(meta.districts.length + 1);
  const [w, hh] = pixelSpan(g);
  const x1 = g.fx0 + w, y1 = g.fy0 + hh;
  for (let y = g.fy0; y < y1; y++) {
    const row = y * fine.nx;
    for (let x = g.fx0; x < x1; x++) inside[fine.d[row + x]]++;
  }
  for (const d of meta.districts) inside[d.id] = d.pixels ? Math.min(1, inside[d.id] / d.pixels) : 0;
  inside[0] = 0;
  return inside;
}

/** Edge cells of a detailed level and the city cell each one sits in. */
export function edgeLinks(detail: Level, city: Level) {
  const { nx, ny, factor } = detail;
  const step = factor / (detail.sub || 1); // 30 m pixels per detailed cell
  const cells: number[] = [], parent: number[] = [];
  const add = (x: number, y: number) => {
    cells.push(y * nx + x);
    const cx = Math.floor((detail.fx0 + (x + 0.5) * step) / city.factor), cy = Math.floor((detail.fy0 + (y + 0.5) * step) / city.factor);
    parent.push(Math.min(city.ny - 1, cy) * city.nx + Math.min(city.nx - 1, cx));
  };
  for (let x = 0; x < nx; x++) { add(x, 0); if (ny > 1) add(x, ny - 1); }
  for (let y = 1; y < ny - 1; y++) { add(0, y); if (nx > 1) add(nx - 1, y); }
  return { cells: Uint32Array.from(cells), parent: Uint32Array.from(parent) };
}

/** Water level of the city model at the detailed edge (-99 where the city cell is dry, river or sea). */
export function edgeLevels(city: FloodEngine, parent: Uint32Array) {
  const a = new Float32Array(parent.length);
  for (let m = 0; m < a.length; m++) {
    const c = parent[m];
    a[m] = city.fixed[c] || city.V[c] <= 1e-4 ? -99 : city.eta[c];
  }
  return a;
}
