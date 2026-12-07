// Draws the flood on the 30 m terrain. Each level only stores one water level per cell; the
// depth at a 30 m pixel is that level minus the pixel's ground (exactly what the subgrid
// tables assume), so even the 180 m city level shows water on the low streets.
// Two ways of drawing:
//  - native: one value per 30 m pixel, averaged down to the screen (zoomed out)
//  - magnified: per screen pixel with smoothly interpolated ground (zoomed in past 30 m)
// Dry cells are skipped whole, so the cost follows the amount of water on screen.
// No browser APIs here: it runs in the render worker and in Node tests.
import type { LevelInfo, LevelResult } from '../sim/run.ts';
import { DRY_LEVEL } from '../sim/engine.ts';
import { W_CLASS, W_DIKE, W_POND, W_RIVER, W_SEA } from '../sim/terrain.ts';
import { causeColor, CAUSE_HATCHED, DEPTH_MIN, depthColor, durationColor, startColor, type RGBA, type Theme } from '../colors.ts';

export const DRY = DRY_LEVEL; // cell without water (map value); NO_LEVEL (-32768) = river / sea cell
export type Overlay = 'depth' | 'max' | 'start' | 'duration' | 'cause' | 'ground';

export interface FineData { nx: number; ny: number; lon0: number; lat1: number; cell: number; z: Int16Array; w: Uint8Array; d: Uint8Array }

/** Ground for drawing, per 30 m pixel (m): the model ground, except that ponds and lakes get the
 *  height of their banks (filled in from the shore), so a flood that rises over the banks is
 *  drawn across the pond instead of leaving a hole. NaN on the river and the sea. */
export function displayGround(f: { nx: number; ny: number; z: Int16Array; w: Uint8Array }): Float32Array {
  const { nx } = f, n = nx * f.ny;
  const out = new Float32Array(n);
  const queue = new Int32Array(n);
  const NONE = 1e9;
  for (let p = 0; p < n; p++) {
    const w = f.w[p];
    if ((w & W_CLASS) === W_RIVER || (w & W_SEA)) out[p] = NaN;
    else if (w & W_POND) out[p] = NONE;
    else out[p] = f.z[p] / 100;
  }
  const known = (q: number) => out[q] === out[q] && out[q] !== NONE;
  // breadth-first from the shore: each pond pixel takes the mean of its already known neighbours
  let head = 0, tail = 0;
  const seen = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (out[p] !== NONE) continue;
    const x = p % nx;
    if ((x > 0 && known(p - 1)) || (x < nx - 1 && known(p + 1)) || (p >= nx && known(p - nx)) || (p < n - nx && known(p + nx))) { queue[tail++] = p; seen[p] = 1; }
  }
  while (head < tail) {
    const p = queue[head++], x = p % nx;
    let s = 0, c = 0;
    for (let k = 0; k < 4; k++) {
      const q = k === 0 ? (x > 0 ? p - 1 : -1) : k === 1 ? (x < nx - 1 ? p + 1 : -1) : k === 2 ? (p >= nx ? p - nx : -1) : (p < n - nx ? p + nx : -1);
      if (q < 0) continue;
      const v = out[q];
      if (v === v && v !== NONE) { s += v; c++; }
      else if (v === NONE && !seen[q]) { seen[q] = 1; queue[tail++] = q; }
    }
    if (c) out[p] = s / c;
  }
  for (let p = 0; p < n; p++) if (out[p] === NONE) out[p] = f.z[p] / 100;
  return out;
}
export interface RenderLevel { info: LevelInfo; sEta: Float32Array; sN: Uint8Array | Uint16Array }

const isMasked = (w: number) => (w & W_CLASS) === W_RIVER || (w & W_SEA) !== 0;

export class RenderRun {
  readonly fine: FineData;
  readonly bank: Float32Array; // displayGround(fine)
  readonly levels: RenderLevel[];
  readonly crest: number;
  readonly focus = new Uint8Array(256); // 1 = district drawn from the detailed level
  frames: (Int16Array[] | undefined)[] = [];
  results: LevelResult[] | null = null;
  private fields = new Map<string, Field>();

  constructor(fine: FineData, bank: Float32Array, levels: RenderLevel[], crest: number, focus: number[]) {
    this.fine = fine; this.bank = bank; this.levels = levels; this.crest = crest;
    if (levels.length > 1) for (const d of focus) this.focus[d] = 1;
  }

  /** Smoothed water levels of one level for one frame (or the maximum), cached. */
  field(li: number, frame: number | 'max'): Field | null {
    const key = `${li}/${frame}`;
    let f = this.fields.get(key);
    if (f) return f;
    const src = frame === 'max' ? this.results?.[li]?.maxLevel ?? null : this.frames[frame]?.[li] ?? null;
    if (!src) return null;
    f = makeField(this.levels[li].info, src);
    if (this.fields.size > 6) this.fields.delete(this.fields.keys().next().value!);
    this.fields.set(key, f);
    return f;
  }

  /** Which level draws a 30 m pixel: the detailed one inside the chosen districts. */
  levelOf(p: number, px: number, py: number) {
    if (this.levels.length < 2 || !this.focus[this.fine.d[p]]) return 0;
    return inBox(this.levels[1].info, px, py) ? 1 : 0;
  }

  /** Ground height for drawing a pixel (flood walls at least at their crest, ponds at bank height). */
  ground(p: number) {
    const v = this.bank[p];
    return (this.fine.w[p] & W_DIKE) && v < this.crest ? this.crest : v;
  }
}

/** 30 m pixels per cell side (below 1 for 15 m and 10 m cells). */
export const step = (g: LevelInfo) => g.factor / (g.sub || 1);
export const inBox = (g: LevelInfo, px: number, py: number) => px >= g.fx0 && py >= g.fy0 && px < g.fx0 + g.nx * step(g) && py < g.fy0 + g.ny * step(g);

/** Per-cell level (m; NaN = no water), the same smoothed onto cell corners, and which cells
 *  are worth visiting (wet, or next to a wet cell). */
export interface Field { own: Float32Array; corner: Float32Array; near: Uint8Array; nx: number; ny: number; factor: number }

const SMOOTH = 0.05; // m: interpolated levels stay within 5 cm of the cell's own level

export function makeField(g: LevelInfo, src: Int16Array): Field {
  const { nx, ny } = g, n = nx * ny;
  const own = new Float32Array(n), near = new Uint8Array(n);
  for (let i = 0; i < n; i++) own[i] = src[i] <= DRY ? NaN : src[i] / 100;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = y * nx + x;
    if (own[i] === own[i]) { near[i] = 1; continue; }
    if ((x > 0 && own[i - 1] === own[i - 1]) || (x < nx - 1 && own[i + 1] === own[i + 1]) || (y > 0 && own[i - nx] === own[i - nx]) || (y < ny - 1 && own[i + nx] === own[i + nx])) near[i] = 2;
  }
  const cx = nx + 1, corner = new Float32Array(cx * (ny + 1));
  for (let y = 0; y <= ny; y++) {
    for (let x = 0; x <= nx; x++) {
      let s = 0, c = 0;
      if (x > 0 && y > 0) { const v = own[(y - 1) * nx + x - 1]; if (v === v) { s += v; c++; } }
      if (x < nx && y > 0) { const v = own[(y - 1) * nx + x]; if (v === v) { s += v; c++; } }
      if (x > 0 && y < ny) { const v = own[y * nx + x - 1]; if (v === v) { s += v; c++; } }
      if (x < nx && y < ny) { const v = own[y * nx + x]; if (v === v) { s += v; c++; } }
      corner[y * cx + x] = c ? s / c : NaN;
    }
  }
  return { own, corner, near, nx, ny, factor: step(g) };
}

/** Water level at a point inside cell (cx, cy), u/v = position in the cell (0..1); NaN = dry. */
export function levelAt(f: Field, cx: number, cy: number, u: number, v: number) {
  const nx = f.nx, i = cy * nx + cx;
  const own = f.own[i];
  if (own !== own) return NaN;
  const W = nx + 1, b = cy * W + cx;
  let c00 = f.corner[b], c10 = f.corner[b + 1], c01 = f.corner[b + W], c11 = f.corner[b + W + 1];
  if (c00 !== c00) c00 = own; if (c10 !== c10) c10 = own; if (c01 !== c01) c01 = own; if (c11 !== c11) c11 = own;
  const e = (c00 * (1 - u) + c10 * u) * (1 - v) + (c01 * (1 - u) + c11 * u) * v;
  return e > own + SMOOTH ? own + SMOOTH : e < own - SMOOTH ? own - SMOOTH : e;
}

/** Zoomed in, the ground between two 30 m pixel centres is a blend of both. Where a dry cell
 *  borders water, the shoreline of that water may end on the dry side of the edge instead of
 *  being cut straight along it - but only if the water really reaches its own edge pixel
 *  (otherwise a ridge is in between and nothing crosses). */
function edgeLevel(run: RenderRun, f: Field, e: number, cx: number, cy: number, u: number, v: number, p: number) {
  // only for a dry cell: between two wet cells the corner blend already joins their levels, and
  // borrowing the higher one there draws stripes along every cell edge
  if (e === e || f.factor < 1) return e; // cells finer than the terrain: nothing to borrow
  const m = 0.5 / f.factor, nx = f.nx, FX = run.fine.nx;
  // the neighbour's water as drawn at the centre of its edge pixel, and that pixel's ground
  const try1 = (ncx: number, ncy: number, nu: number, nv: number, q: number) => {
    const o = levelAt(f, ncx, ncy, nu, nv);
    if (o === o && !(o <= e) && run.ground(q) < o) e = o;
  };
  if (u < m && cx > 0) try1(cx - 1, cy, 1 - m, v, p - 1);
  else if (u > 1 - m && cx < nx - 1) try1(cx + 1, cy, m, v, p + 1);
  if (v < m && cy > 0) try1(cx, cy - 1, u, 1 - m, p - FX);
  else if (v > 1 - m && cy < f.ny - 1) try1(cx, cy + 1, u, m, p + FX);
  return e;
}

// ---------------------------------------------------------------- colours

const lutCache = new Map<string, Uint8ClampedArray>();
function lut(kind: 'depth' | 'start' | 'duration', theme: Theme) {
  const key = kind + theme;
  let t = lutCache.get(key);
  if (t) return t;
  const n = kind === 'depth' ? 301 : 241; // depth: cm 0..300; time: 0.1 h steps 0..24
  t = new Uint8ClampedArray(n * 4);
  for (let k = 0; k < n; k++) {
    const c: RGBA = kind === 'depth' ? depthColor(k / 100, theme) : kind === 'start' ? startColor(k / 10, theme) : durationColor(k / 10, theme);
    t[k * 4] = c[0]; t[k * 4 + 1] = c[1]; t[k * 4 + 2] = c[2]; t[k * 4 + 3] = c[3];
  }
  lutCache.set(key, t);
  return t;
}

/** Start time or time under water for a pixel, interpolated between the cell's breakpoint heights. */
function bandValue(lv: RenderLevel, arr: Float32Array, cell: number, z: number, isStart: boolean) {
  const M = lv.info.M, base = cell * M, sE = lv.sEta;
  if (!lv.sN[cell]) return -1;
  let k = 0;
  while (k < M - 1 && z >= sE[base + k + 1]) k++;
  const a = arr[base + k];
  if (k === M - 1 || (isStart && a < 0)) return a;
  const b = arr[base + k + 1];
  const z0 = sE[base + k], z1 = sE[base + k + 1];
  if (z1 <= z0 || (isStart && b < 0)) return a; // higher land never flooded: no earlier than the band below
  const t = Math.max(0, Math.min(1, (z - z0) / (z1 - z0)));
  return a + (b - a) * t;
}

/** Everything one drawing needs, looked up once instead of per pixel. */
interface Prep {
  run: RenderRun;
  overlay: Overlay;
  fields: Field[]; // per level: this frame (depth) or the maximum (everything else)
  res: (LevelResult | null)[];
  lut: Uint8ClampedArray | null;
  causeRGB: Uint8Array; // 5 causes x rgb
  out: Uint8Array; // r, g, b, a of the last shaded sample
}

function prepare(run: RenderRun, frame: number, overlay: Overlay, theme: Theme): Prep | null {
  const fields: Field[] = [];
  for (let li = 0; li < run.levels.length; li++) {
    const f = run.field(li, overlay === 'depth' ? frame : 'max');
    if (!f) return null;
    fields.push(f);
  }
  const res = run.levels.map((_, li) => run.results?.[li] ?? null);
  if (overlay !== 'depth' && overlay !== 'max' && !res[0]) return null;
  const causeRGB = new Uint8Array(15);
  for (let c = 0; c < 5; c++) { const col = causeColor(c, theme); causeRGB[c * 3] = col[0]; causeRGB[c * 3 + 1] = col[1]; causeRGB[c * 3 + 2] = col[2]; }
  return {
    run, overlay, fields, res, causeRGB, out: new Uint8Array(4),
    lut: overlay === 'depth' || overlay === 'max' ? lut('depth', theme) : overlay === 'start' ? lut('start', theme) : overlay === 'duration' ? lut('duration', theme) : null,
  };
}

/** Colour for water level e over ground z in cell (cx, cy) of level li; c.out[3] = 0 for no water. */
function shade(c: Prep, li: number, cx: number, cy: number, e: number, z: number, hatch: boolean) {
  const out = c.out;
  out[3] = 0;
  const depth = e - z;
  const ov = c.overlay;
  if (ov === 'depth' || ov === 'max') {
    if (!(depth >= DEPTH_MIN)) return;
    const t = c.lut!, k = (depth >= 3 ? 300 : Math.round(depth * 100)) * 4;
    out[0] = t[k]; out[1] = t[k + 1]; out[2] = t[k + 2]; out[3] = t[k + 3];
    return;
  }
  if (!(depth > 0.1)) return; // never under more than 10 cm
  const res = c.res[li];
  if (!res) return;
  const lv = c.run.levels[li];
  const cell = cy * lv.info.nx + cx;
  if (ov === 'cause') {
    const k = res.causes[cell];
    if (k > 4) return;
    out[0] = c.causeRGB[k * 3]; out[1] = c.causeRGB[k * 3 + 1]; out[2] = c.causeRGB[k * 3 + 2];
    out[3] = CAUSE_HATCHED[k] && hatch ? 70 : 220;
    return;
  }
  const isStart = ov === 'start';
  const val = bandValue(lv, isStart ? res.bandStart : res.bandTime, cell, z, isStart);
  if (isStart ? val < 0 : val <= 0) return;
  const t = c.lut!, k = Math.min(240, Math.round(val / 360)) * 4;
  out[0] = t[k]; out[1] = t[k + 1]; out[2] = t[k + 2]; out[3] = t[k + 3];
}

export interface Image { data: Uint8ClampedArray; width: number; height: number }

/** Native drawing: 30 m pixels [x0, x1) x [y0, y1), averaged in blocks of k x k. */
export function renderNative(run: RenderRun, frame: number, overlay: Overlay, theme: Theme, x0: number, y0: number, x1: number, y1: number, k: number): Image {
  const width = Math.ceil((x1 - x0) / k), height = Math.ceil((y1 - y0) / k);
  const data = new Uint8ClampedArray(width * height * 4);
  const c = prepare(run, frame, overlay, theme);
  if (!c) return { data, width, height };
  const acc = new Float32Array(width * height * 4); // premultiplied colour sums and alpha sums
  const F = run.fine, FX = F.nx, zArr = run.bank, wArr = F.w, dArr = F.d, crest = run.crest, focus = run.focus;
  const detail = run.levels.length > 1 ? run.levels[1].info : null;
  const out = c.out;
  for (let li = 0; li < run.levels.length; li++) {
    const g = run.levels[li].info, f = g.factor, fld = c.fields[li];
    if ((g.sub || 1) > 1) {
      // cells finer than 30 m: one sample per 30 m pixel, at its centre
      const sub = g.sub, [w30, h30] = [g.nx / sub, g.ny / sub];
      const pa = Math.max(x0, g.fx0), pb = Math.min(x1, g.fx0 + w30), qa = Math.max(y0, g.fy0), qb = Math.min(y1, g.fy0 + h30);
      for (let py = qa; py < qb; py++) {
        const oy = ((py - y0) / k) | 0, cyf = (py + 0.5 - g.fy0) * sub, cy = Math.min(g.ny - 1, cyf | 0);
        for (let px = pa; px < pb; px++) {
          const p = py * FX + px, w = wArr[p];
          if ((w & W_CLASS) === W_RIVER || (w & W_SEA)) continue;
          if (!(focus[dArr[p]] === 1)) continue;
          const cxf = (px + 0.5 - g.fx0) * sub, cx = Math.min(g.nx - 1, cxf | 0);
          if (!fld.near[cy * g.nx + cx]) continue;
          let z = zArr[p];
          if ((w & W_DIKE) && z < crest) z = crest;
          const ox = ((px - x0) / k) | 0;
          shade(c, li, cx, cy, levelAt(fld, cx, cy, cxf - cx, cyf - cy), z, (ox + oy) % 3 === 0);
          const a = out[3];
          if (!a) continue;
          const o = (oy * width + ox) * 4;
          acc[o] += out[0] * a; acc[o + 1] += out[1] * a; acc[o + 2] += out[2] * a; acc[o + 3] += a;
        }
      }
      continue;
    }
    const ca = Math.max(0, Math.floor((x0 - g.fx0) / f)), cb = Math.min(g.nx - 1, Math.floor((x1 - 1 - g.fx0) / f));
    const ra = Math.max(0, Math.floor((y0 - g.fy0) / f)), rb = Math.min(g.ny - 1, Math.floor((y1 - 1 - g.fy0) / f));
    for (let cy = ra; cy <= rb; cy++) {
      for (let cx = ca; cx <= cb; cx++) {
        if (!fld.near[cy * g.nx + cx]) continue; // dry and no wet neighbour: nothing to draw
        const pxa = Math.max(x0, g.fx0 + cx * f), pxb = Math.min(x1, g.fx0 + (cx + 1) * f);
        const pya = Math.max(y0, g.fy0 + cy * f), pyb = Math.min(y1, g.fy0 + (cy + 1) * f);
        for (let py = pya; py < pyb; py++) {
          const oy = ((py - y0) / k) | 0, v = (py + 0.5 - g.fy0) / f - cy;
          for (let px = pxa; px < pxb; px++) {
            const p = py * FX + px, w = wArr[p];
            if ((w & W_CLASS) === W_RIVER || (w & W_SEA)) continue;
            // each pixel is drawn by exactly one level
            if (detail) {
              const useDetail = focus[dArr[p]] === 1 && inBox(detail, px, py);
              if (useDetail !== (li === 1)) continue;
            }
            let z = zArr[p];
            if ((w & W_DIKE) && z < crest) z = crest;
            const ox = ((px - x0) / k) | 0;
            shade(c, li, cx, cy, levelAt(fld, cx, cy, (px + 0.5 - g.fx0) / f - cx, v), z, (ox + oy) % 3 === 0);
            const a = out[3];
            if (!a) continue;
            const o = (oy * width + ox) * 4;
            acc[o] += out[0] * a; acc[o + 1] += out[1] * a; acc[o + 2] += out[2] * a; acc[o + 3] += a;
          }
        }
      }
    }
  }
  for (let oy = 0; oy < height; oy++) {
    const rows = Math.min(k, y1 - y0 - oy * k);
    for (let ox = 0; ox < width; ox++) {
      const o = (oy * width + ox) * 4, a = acc[o + 3];
      if (!a) continue;
      const samples = rows * Math.min(k, x1 - x0 - ox * k); // edge blocks may be partial
      data[o] = acc[o] / a; data[o + 1] = acc[o + 1] / a; data[o + 2] = acc[o + 2] / a;
      data[o + 3] = a / samples;
    }
  }
  return { data, width, height };
}

/** Magnified drawing for a lon/lat window, one sample per output pixel; rows are spaced evenly in
 *  Web Mercator so the image lines up with the map exactly. Ground is interpolated between 30 m
 *  pixels so shorelines come out smooth instead of blocky. */
export function renderMagnified(run: RenderRun, frame: number, overlay: Overlay, theme: Theme, lon0: number, lon1: number, latN: number, latS: number, width: number, height: number): Image {
  const F = run.fine, FX = F.nx, FY = F.ny;
  const data = new Uint8ClampedArray(width * height * 4);
  const c = prepare(run, frame, overlay, theme);
  if (!c) return { data, width, height };
  const out = c.out;
  const yN = mercY(latN), yS = mercY(latS);
  for (let oy = 0; oy < height; oy++) {
    const lat = invMercY(yN + ((oy + 0.5) / height) * (yS - yN));
    const fy = (F.lat1 - lat) / F.cell; // continuous, pixel edges at integers
    const py = Math.floor(fy);
    if (py < 0 || py >= FY) continue;
    const gy = fy - 0.5, y0 = Math.max(0, Math.min(FY - 2, Math.floor(gy))), ty = Math.max(0, Math.min(1, gy - y0));
    for (let ox = 0; ox < width; ox++) {
      const lon = lon0 + ((ox + 0.5) / width) * (lon1 - lon0);
      const fx = (lon - F.lon0) / F.cell;
      const px = Math.floor(fx);
      if (px < 0 || px >= FX) continue;
      const p = py * FX + px;
      if (isMasked(F.w[p])) continue;
      const li = run.levelOf(p, px, py), g = run.levels[li].info, f = step(g), fld = c.fields[li];
      const ux = (fx - g.fx0) / f, uy = (fy - g.fy0) / f;
      const cx = Math.min(g.nx - 1, Math.max(0, Math.floor(ux))), cy = Math.min(g.ny - 1, Math.max(0, Math.floor(uy)));
      if (!fld.near[cy * g.nx + cx]) continue;
      // bilinear ground; river and sea neighbours take this pixel's height
      const gx = fx - 0.5, x0 = Math.max(0, Math.min(FX - 2, Math.floor(gx))), tx = Math.max(0, Math.min(1, gx - x0));
      const zp = run.ground(p);
      const q00 = y0 * FX + x0;
      const z00 = groundOr(run, q00, zp), z10 = groundOr(run, q00 + 1, zp), z01 = groundOr(run, q00 + FX, zp), z11 = groundOr(run, q00 + FX + 1, zp);
      const z = (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty;
      const e = edgeLevel(run, fld, levelAt(fld, cx, cy, ux - cx, uy - cy), cx, cy, ux - cx, uy - cy, p);
      shade(c, li, cx, cy, e, z, (ox + oy) % 3 === 0);
      if (!out[3]) continue;
      const q = (oy * width + ox) * 4;
      data[q] = out[0]; data[q + 1] = out[1]; data[q + 2] = out[2]; data[q + 3] = out[3];
    }
  }
  return { data, width, height };
}

function groundOr(run: RenderRun, p: number, fallback: number) {
  return isMasked(run.fine.w[p]) ? fallback : run.ground(p);
}

const R = 6378137;
export const mercX = (lon: number) => (lon * Math.PI / 180) * R;
export const mercY = (lat: number) => R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
export const invMercX = (x: number) => (x / R) * 180 / Math.PI;
export const invMercY = (y: number) => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI;

/** Everything known about one point, for the click inspector. */
export interface PointInfo {
  inside: boolean; level: number; metres: number; ground: number; water: 'river' | 'sea' | 'pond' | null;
  depth: number | null; maxDepth: number | null; start: number | null; duration: number | null; cause: number | null;
  /** engine view: the simulation cell under the point and what is stored for it */
  cell?: { x: number; y: number; size: number };
  waterLevel?: number | null; // m above sea level in that cell now
  rawGround?: number; // 30 m terrain pixel (m), before ponds get their bank height
  /** the road at the point (OpenStreetMap), filled in by the render worker */
  road?: import('./road-render.ts').RoadPoint | null;
  flags?: string[]; // canal, drain, river, pond, flood wall, sea
}

export function pointInfo(run: RenderRun, frame: number, lon: number, lat: number): PointInfo {
  const F = run.fine;
  const fx = (lon - F.lon0) / F.cell, fy = (F.lat1 - lat) / F.cell;
  const px = Math.floor(fx), py = Math.floor(fy);
  const none: PointInfo = { inside: false, level: 0, metres: 0, ground: 0, water: null, depth: null, maxDepth: null, start: null, duration: null, cause: null };
  if (px < 0 || py < 0 || px >= F.nx || py >= F.ny) return none;
  const p = py * F.nx + px, w = F.w[p];
  const li = run.levelOf(p, px, py), lv = run.levels[li], g = lv.info;
  const z = run.ground(p);
  const water = (w & W_CLASS) === W_RIVER ? 'river' : w & W_SEA ? 'sea' : w & W_POND ? 'pond' : null;
  const flags: string[] = [];
  const cls = w & W_CLASS;
  if (cls === 1) flags.push('drain'); else if (cls === 2) flags.push('canal'); else if (cls === 3) flags.push('river');
  if (w & W_POND) flags.push('pond');
  if (w & W_DIKE) flags.push('wall');
  if (w & W_SEA) flags.push('sea');
  const info: PointInfo = { ...none, inside: true, level: li, metres: g.metres, ground: z, water, rawGround: F.z[p] / 100, flags };
  if (water === 'river' || water === 'sea') return info;
  const ux = (fx - g.fx0) / step(g), uy = (fy - g.fy0) / step(g);
  const cx = Math.max(0, Math.min(g.nx - 1, Math.floor(ux))), cy = Math.max(0, Math.min(g.ny - 1, Math.floor(uy)));
  const cell = cy * g.nx + cx;
  info.cell = { x: cx, y: cy, size: g.metres };
  const cur = run.field(li, frame);
  if (cur) { const e = levelAt(cur, cx, cy, ux - cx, uy - cy); info.depth = e === e ? Math.max(0, e - z) : 0; info.waterLevel = cur.own[cell] === cur.own[cell] ? cur.own[cell] : null; }
  const res = run.results?.[li];
  const mx = run.field(li, 'max');
  if (res && mx) {
    const e = levelAt(mx, cx, cy, ux - cx, uy - cy);
    info.maxDepth = e === e ? Math.max(0, e - z) : 0;
    if (info.maxDepth > 0.1) {
      const st = bandValue(lv, res.bandStart, cell, z, true);
      info.start = st >= 0 ? st : null;
      info.duration = Math.max(0, bandValue(lv, res.bandTime, cell, z, false));
      info.cause = res.causes[cell] < 5 ? res.causes[cell] : null;
    }
  }
  return info;
}

// ---------------------------------------------------------------- engine view: height map

/** Ground colours, evenly spaced from 0 to 6 m above mean sea level (Bangkok's model ground:
 *  5 % of it is below 0.9 m, half below 2.3 m, 95 % below 4.5 m). */
export const GROUND_STOPS: [number, string][] = [[0, '#0b4f6c'], [0.75, '#1f8a8c'], [1.5, '#3fa34d'], [2.25, '#9acd32'], [3, '#f0e442'], [3.75, '#f5b041'], [4.5, '#e67e22'], [5.25, '#b35a1f'], [6, '#6e3b1f']];
export const GROUND_TICKS = ['0', '1.5', '3', '4.5', '6 m'];
let groundLut: Uint8Array | null = null;
function groundColour(z: number, out: Uint8Array) {
  if (!groundLut) {
    groundLut = new Uint8Array(1201 * 3);
    const hx = (s: string) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    for (let k = 0; k <= 1200; k++) {
      const v = -2 + k / 100;
      let j = 0;
      while (j < GROUND_STOPS.length - 2 && v > GROUND_STOPS[j + 1][0]) j++;
      const [z0, c0] = GROUND_STOPS[j], [z1, c1] = GROUND_STOPS[j + 1];
      const t = Math.max(0, Math.min(1, (v - z0) / (z1 - z0)));
      const a = hx(c0), b = hx(c1);
      for (let q = 0; q < 3; q++) groundLut[k * 3 + q] = Math.round(a[q] + (b[q] - a[q]) * t);
    }
  }
  const k = Math.max(0, Math.min(1200, Math.round((z + 2) * 100))) * 3;
  out[0] = groundLut[k]; out[1] = groundLut[k + 1]; out[2] = groundLut[k + 2];
}

export interface GroundOptions { water: boolean; grid: boolean; /** flooded roads drawn on top */ roads?: boolean }

/** Colour of one 30 m pixel in the engine view (out = r, g, b; 255 alpha). */
function groundPixel(fine: FineData, bank: Float32Array, p: number, zSmooth: number, out: Uint8Array) {
  const w = fine.w[p], cls = w & W_CLASS;
  if (cls === W_RIVER || (w & W_SEA)) { out[0] = 70; out[1] = 120; out[2] = 170; return; }
  if (w & W_DIKE) { out[0] = 192; out[1] = 38; out[2] = 211; return; } // flood wall
  groundColour(zSmooth, out);
  // light hill shading from the 30 m neighbours, so streets, ridges and pits show
  const FX = fine.nx, x = p % FX;
  const zl = x > 0 ? bank[p - 1] : bank[p], zr = x < FX - 1 ? bank[p + 1] : bank[p];
  const zu = p >= FX ? bank[p - FX] : bank[p], zd = p + FX < bank.length ? bank[p + FX] : bank[p];
  const slope = (zl === zl ? zl : bank[p]) - (zr === zr ? zr : bank[p]) + (zu === zu ? zu : bank[p]) - (zd === zd ? zd : bank[p]);
  const sh = Math.max(0.7, Math.min(1.3, 1 + slope * 0.35));
  out[0] = Math.min(255, out[0] * sh); out[1] = Math.min(255, out[1] * sh); out[2] = Math.min(255, out[2] * sh);
  if (cls === 2 || cls === 1) { // canal or drain: tint blue (canals are filled to bank level in the model ground)
    const a = cls === 2 ? 0.7 : 0.4;
    out[0] = out[0] * (1 - a) + 30 * a; out[1] = out[1] * (1 - a) + 90 * a; out[2] = out[2] * (1 - a) + 200 * a;
  } else if (w & W_POND) {
    out[0] = out[0] * 0.5 + 110 * 0.5; out[1] = out[1] * 0.5 + 180 * 0.5; out[2] = out[2] * 0.5 + 220 * 0.5;
  }
}

/** Water drawn over the height map: depth colour at 75 %. */
function waterOver(run: RenderRun | null, fields: (Field | null)[], lut: Uint8ClampedArray, p: number, px: number, py: number, fx: number, fy: number, z: number, out: Uint8Array) {
  if (!run) return;
  const li = run.levelOf(p, px, py), fld = fields[li];
  if (!fld) return;
  const g = run.levels[li].info, f = step(g);
  const ux = (fx - g.fx0) / f, uy = (fy - g.fy0) / f;
  const cx = Math.min(g.nx - 1, Math.max(0, Math.floor(ux))), cy = Math.min(g.ny - 1, Math.max(0, Math.floor(uy)));
  if (!fld.near[cy * g.nx + cx]) return;
  const e = levelAt(fld, cx, cy, ux - cx, uy - cy);
  const depth = e - z;
  if (!(depth >= DEPTH_MIN)) return;
  const k = (depth >= 3 ? 300 : Math.round(depth * 100)) * 4;
  const a = 0.75;
  out[0] = out[0] * (1 - a) + lut[k] * a; out[1] = out[1] * (1 - a) + lut[k + 1] * a; out[2] = out[2] * (1 - a) + lut[k + 2] * a;
}

/** Height map for 30 m pixels [x0, x1) x [y0, y1) averaged k x k (zoomed out). */
export function renderGroundNative(fine: FineData, bank: Float32Array, run: RenderRun | null, frame: number, theme: Theme, x0: number, y0: number, x1: number, y1: number, k: number, opt: GroundOptions): Image {
  const width = Math.ceil((x1 - x0) / k), height = Math.ceil((y1 - y0) / k);
  const data = new Uint8ClampedArray(width * height * 4);
  const acc = new Float32Array(width * height * 4);
  const fields = run && opt.water ? run.levels.map((_, li) => run.field(li, frame)) : [];
  const dl = lut('depth', theme);
  const out = new Uint8Array(3);
  const FX = fine.nx;
  for (let py = y0; py < y1; py++) {
    const oy = ((py - y0) / k) | 0;
    for (let px = x0; px < x1; px++) {
      const p = py * FX + px;
      const z = bank[p];
      groundPixel(fine, bank, p, z === z ? z : 0, out);
      if (run && z === z) waterOver(run, fields, dl, p, px, py, px + 0.5, py + 0.5, run.ground(p), out);
      const o = (oy * width + ((px - x0) / k | 0)) * 4;
      acc[o] += out[0]; acc[o + 1] += out[1]; acc[o + 2] += out[2]; acc[o + 3]++;
    }
  }
  for (let o = 0; o < acc.length; o += 4) {
    const n = acc[o + 3];
    if (!n) continue;
    data[o] = acc[o] / n; data[o + 1] = acc[o + 1] / n; data[o + 2] = acc[o + 2] / n; data[o + 3] = 255;
  }
  return { data, width, height };
}

/** Height map for a lon/lat window (zoomed in), with the simulation cells drawn as a grid. */
export function renderGroundMagnified(fine: FineData, bank: Float32Array, run: RenderRun | null, frame: number, theme: Theme, lon0: number, lon1: number, latN: number, latS: number, width: number, height: number, opt: GroundOptions, levels: LevelInfo[]): Image {
  const F = fine, FX = F.nx, FY = F.ny;
  const data = new Uint8ClampedArray(width * height * 4);
  const fields = run && opt.water ? run.levels.map((_, li) => run.field(li, frame)) : [];
  const dl = lut('depth', theme);
  const out = new Uint8Array(3);
  const yN = mercY(latN), yS = mercY(latS);
  const pxPerFine = width / ((lon1 - lon0) / F.cell);
  const detail = levels.length > 1 ? levels[1] : null;
  const focus = run ? run.focus : null;
  for (let oy = 0; oy < height; oy++) {
    const lat = invMercY(yN + ((oy + 0.5) / height) * (yS - yN));
    const fy = (F.lat1 - lat) / F.cell;
    const py = Math.floor(fy);
    if (py < 0 || py >= FY) continue;
    const gy = fy - 0.5, ya = Math.max(0, Math.min(FY - 2, Math.floor(gy))), ty = Math.max(0, Math.min(1, gy - ya));
    const latPx = (yS - yN) / height; // map units per output row
    for (let ox = 0; ox < width; ox++) {
      const lon = lon0 + ((ox + 0.5) / width) * (lon1 - lon0);
      const fx = (lon - F.lon0) / F.cell;
      const px = Math.floor(fx);
      if (px < 0 || px >= FX) continue;
      const p = py * FX + px;
      const zp = bank[p];
      let z = zp;
      if (zp === zp) {
        const gx = fx - 0.5, xa = Math.max(0, Math.min(FX - 2, Math.floor(gx))), tx = Math.max(0, Math.min(1, gx - xa));
        const b = ya * FX + xa;
        const at = (q: number) => (bank[q] === bank[q] ? bank[q] : zp);
        z = (at(b) * (1 - tx) + at(b + 1) * tx) * (1 - ty) + (at(b + FX) * (1 - tx) + at(b + FX + 1) * tx) * ty;
      }
      groundPixel(F, bank, p, z === z ? z : 0, out);
      if (run && zp === zp) waterOver(run, fields, dl, p, px, py, fx, fy, (F.w[p] & W_DIKE) && z < run.crest ? run.crest : z, out);
      // simulation cells as a grid (only when they are big enough on screen to tell apart)
      if (opt.grid && levels.length) {
        const g = detail && (!focus || focus[F.d[p]]) && inBox(detail, px, py) ? detail : levels[0];
        const f = step(g), cellPx = f * pxPerFine;
        if (cellPx >= 6) {
          const ux = (fx - g.fx0) / f, uy = (fy - g.fy0) / f;
          const du = (ux - Math.floor(ux)) * cellPx, dv = (uy - Math.floor(uy)) * cellPx;
          void latPx;
          if (du < 1 || dv < 1) { out[0] *= 0.55; out[1] *= 0.55; out[2] *= 0.55; }
        }
      }
      const q = (oy * width + ox) * 4;
      data[q] = out[0]; data[q + 1] = out[1]; data[q + 2] = out[2]; data[q + 3] = 255;
    }
  }
  return { data, width, height };
}
