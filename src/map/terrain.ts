// Terrain: the ground of all of Thailand coloured by height above sea level, with hill shading.
// Heights come from Esri's World Elevation (Terrain 3D) tiles, which are served from a fast CDN.
// Each map tile is coloured on its own as it arrives, so the map fills in piece by piece and keeps
// the previous picture while moving, like any basemap.
import BaseTileLayer from '@arcgis/core/layers/BaseTileLayer.js';
import ElevationLayer from '@arcgis/core/layers/ElevationLayer.js';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer.js';
import type MapView from '@arcgis/core/views/MapView.js';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils.js';

export const TERRAIN_URL = 'https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer';
export const TERRAIN_SOURCE = 'Esri World Elevation (Terrain 3D)';
const MAX_LEVEL = 16; // finest elevation tiles; closer views enlarge these
const NODATA = -32767;
const SEA = -2; // below this the tiles are sea floor
const R = 6378137;
const HALF = Math.PI * R;
const CACHE = 120; // elevation tiles kept in memory

export type ColourMode = 'bands' | 'fit';
export interface TerrainSettings { colours: ColourMode; shade: number; water: number | null }

/** Height bands: lower edges (m) and colours. The first band is land just below sea level. */
export const BREAKS = [0, 2, 5, 10, 20, 50, 100, 200, 400, 700, 1000, 1500, 2000];
export const BAND_COLORS: [number, number, number][] = [
  [20, 112, 104], [36, 146, 98], [88, 178, 92], [150, 204, 104], [204, 226, 128], [245, 237, 160], [246, 214, 138],
  [237, 185, 108], [217, 151, 86], [191, 119, 70], [160, 96, 62], [126, 86, 74], [162, 142, 136], [242, 238, 234],
];
/** Smooth colours used when they are stretched over the heights on screen. */
const STOPS: [number, number, number, number][] = [
  [0, 20, 112, 104], [0.12, 46, 150, 96], [0.3, 140, 200, 100], [0.48, 238, 234, 150],
  [0.64, 240, 190, 110], [0.8, 186, 116, 70], [0.92, 128, 92, 80], [1, 246, 244, 240],
];
const WATER: [number, number, number] = [37, 99, 235];
export const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
export const rampCss = () => `linear-gradient(90deg, ${STOPS.map(([t, r, g, b]) => `rgb(${r},${g},${b}) ${t * 100}%`).join(', ')})`;
export const seaCss = 'rgb(150,200,236)';

function ramp(t: number, out: number[]) {
  if (t <= 0) { out[0] = STOPS[0][1]; out[1] = STOPS[0][2]; out[2] = STOPS[0][3]; return; }
  for (let k = 1; k < STOPS.length; k++) {
    const b = STOPS[k];
    if (t <= b[0]) {
      const a = STOPS[k - 1], f = (t - a[0]) / (b[0] - a[0]);
      out[0] = a[1] + (b[1] - a[1]) * f; out[1] = a[2] + (b[2] - a[2]) * f; out[2] = a[3] + (b[3] - a[3]) * f;
      return;
    }
  }
  const l = STOPS[STOPS.length - 1];
  out[0] = l[1]; out[1] = l[2]; out[2] = l[3];
}
function band(h: number) {
  let k = 0;
  while (k < BREAKS.length && h >= BREAKS[k]) k++;
  return BAND_COLORS[k];
}

const lonToX = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const latToY = (lat: number, z: number) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
const yToLat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

interface Grid { v: Float32Array; w: number; h: number; vertex: boolean; soft?: Grid }

/** The same grid averaged over 5×5 points, for calmer colours close up (worked out once per tile). */
function softened(g: Grid): Grid {
  if (g.soft) return g.soft;
  const { w, h } = g, r = 2;
  const pass = (src: Float32Array, dx: number, dy: number) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sum = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k * dx)), yy = Math.min(h - 1, Math.max(0, y + k * dy));
        const q = src[yy * w + xx];
        if (q === q) { sum += q; n++; }
      }
      out[y * w + x] = n ? sum / n : NaN;
    }
    return out;
  };
  g.soft = { v: pass(pass(g.v, 1, 0), 0, 1), w, h, vertex: g.vertex };
  return g.soft;
}

function loadSettings(): TerrainSettings {
  const d: TerrainSettings = { colours: 'bands', shade: 1, water: null };
  try { return { ...d, ...JSON.parse(localStorage.getItem('bfs.terrain') || '{}') }; } catch { return d; }
}

export class TerrainLayer {
  readonly elevation = new ElevationLayer({ url: TERRAIN_URL });
  readonly layer: BaseTileLayer;
  /** place names drawn over the heights */
  readonly labels = new WebTileLayer({
    urlTemplate: 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{level}/{row}/{col}',
    copyright: 'Esri, HERE, Garmin', title: 'terrain labels', visible: false,
  });
  settings = loadSettings();
  /** Heights on screen; lo/hi is the colour range when colours fit the view. */
  shown: { min: number; max: number; lo: number; hi: number; sea: boolean } | null = null;
  onDrawn: (() => void) | null = null;
  private grids = new Map<string, Promise<Grid | null>>();
  /** other terrain layers that share these settings (redrawn together) */
  private mirrors: TerrainLayer[] = [];
  private on = false;
  private fit = { lo: 0, hi: 20 };
  private statsSeq = 0;

  /** `shareWith`: another terrain layer whose settings and loaded heights this one uses too. */
  constructor(private view: MapView, shareWith?: TerrainLayer) {
    if (shareWith) { this.settings = shareWith.settings; this.grids = shareWith.grids; shareWith.mirrors.push(this); }
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const Tiles = (BaseTileLayer as unknown as { createSubclass(def: object): new (p?: object) => BaseTileLayer }).createSubclass({
      fetchTile(level: number, row: number, col: number) { return self.drawTile(level, row, col); },
    });
    this.layer = new Tiles({ title: 'terrain', visible: false });
    view.map!.add(this.layer, 0);
    view.map!.add(this.labels);
    reactiveUtils.when(() => view.stationary, () => { if (this.on) this.updateStats(); });
  }

  setOn(on: boolean) {
    this.on = on;
    this.layer.visible = on;
    this.labels.visible = on;
    if (on) this.view.when(() => this.updateStats());
  }

  set(s: Partial<TerrainSettings>) {
    Object.assign(this.settings, s);
    try { localStorage.setItem('bfs.terrain', JSON.stringify(this.settings)); } catch { /* storage unavailable */ }
    this.layer.refresh();
    for (const m of this.mirrors) if (m.on) m.layer.refresh();
    this.onDrawn?.();
  }

  // ---------------------------------------------------------------- elevation tiles
  private grid(level: number, row: number, col: number): Promise<Grid | null> {
    const n = 2 ** level;
    if (row < 0 || row >= n) return Promise.resolve(null);
    col = ((col % n) + n) % n;
    const key = `${level}/${row}/${col}`;
    let p = this.grids.get(key);
    if (p) { this.grids.delete(key); this.grids.set(key, p); return p; } // most recently used last
    p = this.elevation.fetchTile(level, row, col, { noDataValue: NODATA }).then((t) => {
      const v = Float32Array.from(t.values as ArrayLike<number>);
      for (let i = 0; i < v.length; i++) if (v[i] <= NODATA + 1) v[i] = NaN;
      return { v, w: t.width, h: t.height, vertex: t.width % 2 === 1 };
    }, () => null);
    this.grids.set(key, p);
    p.then((g) => { if (!g) this.grids.delete(key); });
    while (this.grids.size > CACHE) this.grids.delete(this.grids.keys().next().value!);
    return p;
  }

  /** Height at a position inside a tile (u, v from 0 to 1), smoothly between grid points. */
  private static at(g: Grid, u: number, v: number) {
    let x = g.vertex ? u * (g.w - 1) : u * g.w - 0.5;
    let y = g.vertex ? v * (g.h - 1) : v * g.h - 0.5;
    x = Math.max(0, Math.min(g.w - 1.0001, x)); y = Math.max(0, Math.min(g.h - 1.0001, y));
    const x0 = x | 0, y0 = y | 0, dx = x - x0, dy = y - y0, i = y0 * g.w + x0;
    const a = g.v[i], b = g.v[i + 1], c = g.v[i + g.w], d = g.v[i + g.w + 1];
    const s = a * (1 - dx) * (1 - dy) + b * dx * (1 - dy) + c * (1 - dx) * dy + d * dx * dy;
    if (s === s) return s;
    // a missing neighbour: use the nearest point that has a value
    const near = dx < 0.5 ? (dy < 0.5 ? a : c) : (dy < 0.5 ? b : d);
    return near === near ? near : [a, b, c, d].find((q) => q === q) ?? NaN;
  }

  // ---------------------------------------------------------------- drawing one map tile
  private async drawTile(level: number, row: number, col: number): Promise<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const src = Math.min(level, MAX_LEVEL), d = level - src;
    const pr = row >> d, pc = col >> d, oy = row - (pr << d), ox = col - (pc << d), sc = 1 / (1 << d);
    const g = await this.grid(src, pr, pc);
    if (!g) return canvas;
    // close up, colours come from the grid averaged over a few points: flat land then shows its broad
    // low and high areas instead of the speckle of single buildings and trees (shading keeps the detail)
    const gcol = level >= 10 ? softened(g) : g;
    const s = this.settings;
    const fitMode = s.colours === 'fit';
    const lo = this.fit.lo, span = Math.max(1, this.fit.hi - this.fit.lo);
    const k = s.shade, water = s.water;
    // ground size of one picture pixel, for slopes
    const lat = yToLat(row + 0.5, level);
    const px = ((2 * HALF) / 2 ** level / 256) * Math.cos((lat * Math.PI) / 180);
    const ex = k * Math.max(1.2, Math.min(3, 3 - (level - 8) * 0.3)); // shading is exaggerated so gentle slopes still show
    const Lx = -0.5, Ly = 0.5, Lz = Math.SQRT1_2; // light from the north-west, 45° up
    // positions of pixel centres and pixel edges inside the source tile
    const uc = new Float64Array(256), ue = new Float64Array(257);
    const vc = new Float64Array(256), ve = new Float64Array(257);
    for (let i = 0; i < 257; i++) {
      ue[i] = (ox + i / 256) * sc; ve[i] = (oy + i / 256) * sc;
      if (i < 256) { uc[i] = (ox + (i + 0.5) / 256) * sc; vc[i] = (oy + (i + 0.5) / 256) * sc; }
    }
    const img = new ImageData(256, 256);
    const out = img.data;
    const c = [0, 0, 0];
    const at = TerrainLayer.at;
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const e = at(g, uc[x], vc[y]);
        if (e !== e) continue;
        const o = (y * 256 + x) * 4;
        const eL = at(g, ue[x], vc[y]), eR = at(g, ue[x + 1], vc[y]), eT = at(g, uc[x], ve[y]), eB = at(g, uc[x], ve[y + 1]);
        let h = gcol === g ? e : at(gcol, uc[x], vc[y]);
        if (h !== h) h = e;
        if ((e <= SEA) !== (h <= SEA)) h = e; // keep coastlines sharp
        if (h <= SEA) {
          const dd = Math.min(1, -h / 120);
          c[0] = 168 - 110 * dd; c[1] = 212 - 100 * dd; c[2] = 240 - 70 * dd;
        } else if (fitMode) ramp((h - lo) / span, c);
        else { const b = band(h); c[0] = b[0]; c[1] = b[1]; c[2] = b[2]; }
        if (k > 0 && h > SEA) {
          const dzdx = ((eR - eL) / px) * ex, dzdy = ((eT - eB) / px) * ex; // east and north
          const n = Math.hypot(dzdx, dzdy, 1);
          const sh = Math.max(0, (-dzdx * Lx - dzdy * Ly + Lz) / n) / Lz; // 1 on flat ground
          const f = Math.max(0.3, Math.min(1.3, 1 + 0.65 * (sh - 1)));
          c[0] *= f; c[1] *= f; c[2] *= f;
        }
        if (water !== null && h > SEA && h <= water) { c[0] = c[0] * 0.25 + WATER[0] * 0.75; c[1] = c[1] * 0.25 + WATER[1] * 0.75; c[2] = c[2] * 0.25 + WATER[2] * 0.75; }
        out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
      }
    }
    canvas.getContext('2d')!.putImageData(img, 0, 0);
    return canvas;
  }

  // ---------------------------------------------------------------- heights on screen
  private async updateStats() {
    const v = this.view, ext = v.extent;
    if (!ext || !v.width) return;
    const seq = ++this.statsSeq;
    // the same tile level the map draws, so the numbers match the colours
    let z = Math.max(0, Math.min(MAX_LEVEL, Math.round(v.zoom)));
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    const toTiles = () => {
      const tw = (2 * HALF) / 2 ** z;
      x0 = Math.floor((ext.xmin + HALF) / tw); x1 = Math.floor((ext.xmax + HALF) / tw);
      y0 = Math.max(0, Math.floor((HALF - ext.ymax) / tw)); y1 = Math.min(2 ** z - 1, Math.floor((HALF - ext.ymin) / tw));
    };
    toTiles();
    while ((x1 - x0 + 1) * (y1 - y0 + 1) > 20 && z > 0) { z--; toTiles(); }
    const tw = (2 * HALF) / 2 ** z;
    const sample: number[] = [];
    let min = Infinity, max = -Infinity, sea = 0;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const g = await this.grid(z, ty, tx);
      if (seq !== this.statsSeq) return;
      if (!g) continue;
      for (let j = 2; j < 256; j += 4) for (let i = 2; i < 256; i += 4) {
        const mx = -HALF + (tx + i / 256) * tw, my = HALF - (ty + j / 256) * tw;
        if (mx < ext.xmin || mx > ext.xmax || my < ext.ymin || my > ext.ymax) continue;
        const h = TerrainLayer.at(z >= 10 ? softened(g) : g, i / 256, j / 256);
        if (h <= SEA) sea++;
        if (!(h > SEA)) continue;
        sample.push(h);
        if (h < min) min = h;
        if (h > max) max = h;
      }
    }
    sample.sort((a, b) => a - b);
    let lo = sample.length ? sample[Math.floor(sample.length * 0.02)] : 0;
    let hi = sample.length ? sample[Math.floor(sample.length * 0.98)] : 20;
    if (hi - lo < 4) { const m = (hi + lo) / 2; lo = m - 2; hi = m + 2; }
    lo = Math.floor(lo); hi = Math.ceil(hi);
    const moved = Math.abs(lo - this.fit.lo) + Math.abs(hi - this.fit.hi) > Math.max(1, (hi - lo) * 0.06);
    if (moved) this.fit = { lo, hi };
    this.shown = { min, max, lo: this.fit.lo, hi: this.fit.hi, sea: sea > 3 };
    if (moved && this.settings.colours === 'fit') this.layer.refresh();
    this.onDrawn?.();
  }

  // ---------------------------------------------------------------- reading heights
  /** Height (m above sea level) at a point. */
  async heightAt(lon: number, lat: number): Promise<number | null> {
    // one elevation tile (about 10 m detail), usually already loaded for the map
    const z = 14, fx = lonToX(lon, z), fy = latToY(lat, z);
    const g = await this.grid(z, Math.floor(fy), Math.floor(fx));
    if (!g) return null;
    const h = TerrainLayer.at(g, fx - Math.floor(fx), fy - Math.floor(fy));
    return h === h ? h : null;
  }

  /** Lowest and highest ground within `km` of a point. */
  async rangeAround(lon: number, lat: number, km: number): Promise<{ min: number; max: number } | null> {
    const z = 13;
    const dLat = km / 110.57, dLon = km / (111.32 * Math.cos((lat * Math.PI) / 180));
    const x0 = lonToX(lon - dLon, z), x1 = lonToX(lon + dLon, z), y0 = latToY(lat + dLat, z), y1 = latToY(lat - dLat, z);
    let min = Infinity, max = -Infinity;
    for (let ty = Math.floor(y0); ty <= Math.floor(y1); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1); tx++) {
      const g = await this.grid(z, ty, tx);
      if (!g) continue;
      for (let j = 1; j < 256; j += 2) {
        const fy = ty + j / 256;
        if (fy < y0 || fy > y1) continue;
        for (let i = 1; i < 256; i += 2) {
          const fx = tx + i / 256;
          if (fx < x0 || fx > x1) continue;
          const h = TerrainLayer.at(g, i / 256, j / 256);
          if (!(h > SEA)) continue;
          if (h < min) min = h;
          if (h > max) max = h;
        }
      }
    }
    return min <= max ? { min, max } : null;
  }
}
