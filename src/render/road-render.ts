// Roads in the render worker: water depth on every road sample, the roads drawn in their flood status on
// top of the flood picture, the figures per road for the side panel, and the road under a clicked point.
import { levelAt, mercY, step, type Field, type RenderRun } from './flood-render.ts';
import { ROAD_STATUS, roadStatus, WAY_BRIDGE, WAY_TUNNEL } from '../sim/roads.ts';
import type { View } from './render.worker.ts';
import type { RenderFeed } from '../sim/worker.ts';

export type RoadFeed = Extract<RenderFeed, { type: 'roads' }>;

export class RoadIndex {
  readonly f: RoadFeed;
  /** road sample + 1 on each 30 m pixel (0 = none); where roads meet, the bigger road */
  readonly at: Int32Array;
  /** per sample: its way, and the road length it stands for (m) */
  readonly way: Int32Array;
  readonly len: Float32Array;
  constructor(f: RoadFeed, nx: number, ny: number, dx: number, dy: number) {
    this.f = f;
    const n = f.pix.length;
    this.at = new Int32Array(nx * ny);
    this.way = new Int32Array(n);
    this.len = new Float32Array(n);
    const diag = Math.hypot(dx, dy);
    for (let w = 0; w < f.wayOff.length; w++) {
      const o = f.wayOff[w], end = o + f.wayLen[w], cls = f.roadClass[f.wayRoad[w]];
      for (let k = o; k < end; k++) {
        this.way[k] = w;
        // half of the step to each neighbour along the road
        let L = 0;
        for (const q of [k - 1, k + 1]) {
          if (q < o || q >= end) continue;
          const d = Math.abs(f.pix[q] - f.pix[k]);
          L += (d === 1 ? dx : d === nx ? dy : diag) / 2;
        }
        this.len[k] = L;
        // where roads cross, the pixel belongs to the road at ground level, then to the bigger road
        const p = f.pix[k], have = this.at[p];
        if (!have || this.rank(w) < this.rank(this.way[have - 1])) this.at[p] = k + 1;
      }
    }
  }
  /** lower = shown first: roads at ground level before bridges, then by class */
  rank(w: number) { return ((this.f.wayFlags[w] & WAY_BRIDGE) !== 0 ? 16 : 0) + this.f.roadClass[this.f.wayRoad[w]]; }
  cls(k: number) { return this.f.roadClass[this.f.wayRoad[this.way[k]]]; }
  bridge(k: number) { return (this.f.wayFlags[this.way[k]] & WAY_BRIDGE) !== 0; }
  tunnel(k: number) { return (this.f.wayFlags[this.way[k]] & WAY_TUNNEL) !== 0; }
}

/** Water depth on road sample k (m; 0 = dry), from the field of the level that draws its pixel. Bridges
 *  are taken to stay above the water. */
function depthOn(run: RenderRun, idx: RoadIndex, fields: (Field | null)[], k: number): number {
  if (idx.bridge(k)) return 0;
  const F = run.fine, p = idx.f.pix[k], px = p % F.nx, py = (p / F.nx) | 0;
  const li = run.levelOf(p, px, py), g = run.levels[li].info, fld = fields[li];
  if (!fld) return 0;
  const s = step(g), ux = (px + 0.5 - g.fx0) / s, uy = (py + 0.5 - g.fy0) / s;
  const cx = Math.max(0, Math.min(g.nx - 1, Math.floor(ux))), cy = Math.max(0, Math.min(g.ny - 1, Math.floor(uy)));
  const e = levelAt(fld, cx, cy, ux - cx, uy - cy);
  if (e !== e) return 0;
  const surface = Math.max(idx.f.z[k] / 100, run.ground(p));
  return Math.max(0, e - surface);
}

const fieldsFor = (run: RenderRun, frame: number | 'max') => run.levels.map((_, li) => run.field(li, frame));

/** Paints the flooded roads (from 'wet' up) over a flood picture, in the colour of their status. Lines join
 *  the centres of the road's 30 m pixels; main roads are drawn wider. Dry roads are left to the base map. */
export function paintRoads(run: RenderRun, idx: RoadIndex, frame: number | 'max', data: Uint8ClampedArray, width: number, height: number, view: View) {
  const fields = fieldsFor(run, frame);
  if (!fields.some(Boolean)) return;
  const F = run.fine, f = idx.f;
  // where a 30 m pixel centre lands in the picture
  let toX: (px: number) => number, toY: (py: number) => number, scale: number;
  if (view.kind === 'native') {
    toX = (px) => (px + 0.5 - view.x0) / view.k; toY = (py) => (py + 0.5 - view.y0) / view.k; scale = 1 / view.k;
  } else {
    const yN = mercY(view.latN), yS = mercY(view.latS), sx = width / (view.lon1 - view.lon0);
    toX = (px) => (F.lon0 + (px + 0.5) * F.cell - view.lon0) * sx;
    toY = (py) => ((mercY(F.lat1 - (py + 0.5) * F.cell) - yN) / (yS - yN)) * height;
    scale = F.cell * sx;
  }
  // pixels per 30 m pixel decides how wide and which roads: zoomed out, only the main roads and the worst water
  const minStatus = scale < 0.34 ? 3 : scale < 0.7 ? 2 : 1;
  const rank = new Uint8Array(width * height);
  const dot = (x: number, y: number, r: number, st: number) => {
    const c = ROAD_STATUS[st].colour, round = r >= 1.5, r2 = (r + 0.25) * (r + 0.25);
    const xa = Math.max(0, Math.floor(x - r)), xb = Math.min(width - 1, Math.floor(x + r)), ya = Math.max(0, Math.floor(y - r)), yb = Math.min(height - 1, Math.floor(y + r));
    for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) {
      if (round && (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2 > r2) continue;
      const o = yy * width + xx;
      if (rank[o] > st) continue;
      rank[o] = st;
      data[o * 4] = c[0]; data[o * 4 + 1] = c[1]; data[o * 4 + 2] = c[2]; data[o * 4 + 3] = 255;
    }
  };
  const line = (ax: number, ay: number, bx: number, by: number, r: number, st: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / Math.max(0.5, r * 0.7)));
    for (let j = 0; j <= n; j++) dot(ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n, r, st);
  };
  const x0 = view.kind === 'native' ? view.x0 : Math.floor((view.lon0 - F.lon0) / F.cell) - 1;
  const x1 = view.kind === 'native' ? view.x1 : Math.ceil((view.lon1 - F.lon0) / F.cell) + 1;
  const y0 = view.kind === 'native' ? view.y0 : Math.floor((F.lat1 - view.latN) / F.cell) - 1;
  const y1 = view.kind === 'native' ? view.y1 : Math.ceil((F.lat1 - view.latS) / F.cell) + 1;
  const status = new Uint8Array(f.pix.length);
  for (let w = 0; w < f.wayOff.length; w++) {
    const o = f.wayOff[w], end = o + f.wayLen[w], cls = f.roadClass[f.wayRoad[w]];
    if (scale < 0.34 && cls > 3) continue;
    const r = Math.max(0.5, Math.min(6, (cls <= 2 ? 0.3 : cls <= 4 ? 0.22 : 0.16) * scale));
    let any = false;
    for (let k = o; k < end; k++) {
      const p = f.pix[k], px = p % F.nx, py = (p / F.nx) | 0;
      if (px < x0 - 1 || px > x1 || py < y0 - 1 || py > y1) { status[k] = 0; continue; }
      status[k] = roadStatus(depthOn(run, idx, fields, k));
      if (status[k] >= minStatus) any = true;
    }
    if (!any) continue;
    // each flooded pixel is the stretch of road from halfway to the previous pixel to halfway to the next
    const X = (k: number) => toX(f.pix[k] % F.nx), Y = (k: number) => toY((f.pix[k] / F.nx) | 0);
    for (let k = o; k < end; k++) {
      const st = status[k];
      if (st < minStatus) continue;
      const ax = X(k), ay = Y(k);
      if (k > o) line((X(k - 1) + ax) / 2, (Y(k - 1) + ay) / 2, ax, ay, r, st);
      if (k + 1 < end) line(ax, ay, (X(k + 1) + ax) / 2, (Y(k + 1) + ay) / 2, r, st);
      if (k === o && k + 1 >= end) dot(ax, ay, r, st);
    }
  }
}

/** Figures for the side panel: road length in each status, and the roads with water on them, worst first. */
export interface RoadStats {
  /** km of road in each status (index as ROAD_STATUS) */
  km: number[];
  /** km of main roads (motorway to secondary) in each status */
  mainKm: number[];
  /** roads with at least 15 cm somewhere: road id, deepest (cm), km under 15 cm or more, km under 30 cm or more, where the deepest is */
  roads: { id: number; deepest: number; km15: number; km30: number; lon: number; lat: number; cls: number }[];
}

export function roadStats(run: RenderRun, idx: RoadIndex, frame: number | 'max', top = 60): RoadStats | null {
  const fields = fieldsFor(run, frame);
  if (!fields.some(Boolean)) return null;
  const F = run.fine, f = idx.f;
  const km = ROAD_STATUS.map(() => 0), mainKm = ROAD_STATUS.map(() => 0);
  const per = new Map<number, { id: number; deepest: number; km15: number; km30: number; at: number; cls: number }>();
  for (let k = 0; k < f.pix.length; k++) {
    const d = depthOn(run, idx, fields, k), st = roadStatus(d), L = idx.len[k] / 1000, cls = idx.cls(k);
    km[st] += L;
    if (cls <= 3) mainKm[st] += L;
    if (st < 2) continue;
    // a named road is one entry; streets without a name are listed piece by piece
    const w = idx.way[k], id = f.wayRoad[w], key = f.roadNamed[id] ? id : -(w + 1);
    let r = per.get(key);
    if (!r) { r = { id, deepest: 0, km15: 0, km30: 0, at: k, cls }; per.set(key, r); }
    r.km15 += L;
    if (st >= 3) r.km30 += L;
    if (d > r.deepest) { r.deepest = d; r.at = k; }
  }
  // main roads first, then by how much of them is cut off
  const roads = [...per.values()]
    .map((r) => { const p = f.pix[r.at]; return { id: r.id, deepest: Math.round(r.deepest * 100), km15: r.km15, km30: r.km30, cls: r.cls, lon: F.lon0 + ((p % F.nx) + 0.5) * F.cell, lat: F.lat1 - (((p / F.nx) | 0) + 0.5) * F.cell }; })
    // main roads with a real stretch closed to cars first, then everything by the length closed to cars
    .sort((a, b) => Number(b.cls <= 3 && b.km30 >= 0.5) - Number(a.cls <= 3 && a.km30 >= 0.5) || b.km30 - a.km30 || b.km15 - a.km15)
    .slice(0, top);
  return { km, mainKm, roads };
}

/** The road at or next to a 30 m pixel (the biggest road within one pixel), for the click card. */
export interface RoadPoint { id: number; cls: number; surface: number; ground: number; raised: boolean; bridge: boolean; tunnel: boolean; depth: number; maxDepth: number | null }

export function roadAt(run: RenderRun, idx: RoadIndex, frame: number, px: number, py: number, bareZ: Int16Array): RoadPoint | null {
  const F = run.fine;
  let best = -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = px + dx, y = py + dy;
    if (x < 0 || y < 0 || x >= F.nx || y >= F.ny) continue;
    const k = idx.at[y * F.nx + x] - 1;
    if (k < 0) continue;
    const a = idx.rank(idx.way[k]), b = best < 0 ? 99 : idx.rank(idx.way[best]);
    if (a < b || (a === b && dx === 0 && dy === 0)) best = k;
  }
  if (best < 0) return null;
  const k = best, p = idx.f.pix[k];
  const now = fieldsFor(run, frame), max = run.results ? fieldsFor(run, 'max') : null;
  return {
    id: idx.f.wayRoad[idx.way[k]], cls: idx.cls(k), surface: idx.f.z[k] / 100, ground: bareZ[p] / 100, raised: idx.f.raised[k] === 1,
    bridge: idx.bridge(k), tunnel: idx.tunnel(k), depth: depthOn(run, idx, now, k), maxDepth: max && max.some(Boolean) ? depthOn(run, idx, max, k) : null,
  };
}

/** Ground for drawing with the raised roads in (for runs that used them). */
export function raisedGround(bank: Float32Array, idx: RoadIndex): Float32Array {
  const out = bank.slice();
  const f = idx.f;
  for (let k = 0; k < f.pix.length; k++) {
    if (!f.raised[k]) continue;
    const p = f.pix[k], v = f.z[k] / 100;
    if (out[p] === out[p] && v > out[p]) out[p] = v;
  }
  return out;
}

