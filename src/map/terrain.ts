// Terrain mode: the ground of all of Thailand coloured by height above sea level, with hill shading.
// Heights come from the open AWS Terrain Tiles (Mapzen "terrarium" PNGs: SRTM, GMTED2010 and others,
// about 30 m in Thailand). Tiles for the view are decoded in the browser, coloured, and shown as one
// picture on the map, redrawn whenever the map stops moving or a setting changes.
import MapView from '@arcgis/core/views/MapView.js';
import MediaLayer from '@arcgis/core/layers/MediaLayer.js';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer.js';
import ImageElement from '@arcgis/core/layers/support/ImageElement.js';
import ExtentAndRotationGeoreference from '@arcgis/core/layers/support/ExtentAndRotationGeoreference.js';
import Extent from '@arcgis/core/geometry/Extent.js';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils.js';

export const TERRAIN_SOURCE = 'AWS Terrain Tiles (Mapzen; SRTM, GMTED2010, ETOPO1)';
const URL_OF = (z: number, x: number, y: number) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const R = 6378137;
const HALF = Math.PI * R; // half the width of the Web Mercator world, metres
const MAX_TILES = 72;
const MAX_Z = 13; // finest tiles used for the picture (about 19 m per pixel at the equator)
const QUERY_Z = 14; // finest tiles used for a clicked height
const SEA = -2; // below this the tiles are sea floor

export type RangeMode = 'auto' | 'low' | 'plain' | 'all' | 'custom';
export interface TerrainSettings { range: RangeMode; min: number; max: number; shade: number; water: number | null }
export const RANGES: Record<Exclude<RangeMode, 'auto' | 'custom'>, [number, number]> = { low: [-1, 20], plain: [0, 200], all: [0, 2600] };

/** Height colours from low to high (position 0..1, rgb). */
export const TERRAIN_STOPS: [number, number, number, number][] = [
  [0, 24, 94, 64], [0.12, 46, 139, 74], [0.3, 120, 178, 92], [0.48, 214, 214, 128],
  [0.64, 222, 177, 104], [0.8, 168, 112, 72], [0.92, 128, 98, 92], [1, 246, 244, 240],
];
const WATER: [number, number, number] = [37, 99, 235];

function ramp(t: number): [number, number, number] {
  if (t <= 0) return [TERRAIN_STOPS[0][1], TERRAIN_STOPS[0][2], TERRAIN_STOPS[0][3]];
  for (let k = 1; k < TERRAIN_STOPS.length; k++) {
    const b = TERRAIN_STOPS[k];
    if (t <= b[0]) {
      const a = TERRAIN_STOPS[k - 1], f = (t - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
    }
  }
  const l = TERRAIN_STOPS[TERRAIN_STOPS.length - 1];
  return [l[1], l[2], l[3]];
}
export const rampCss = () => `linear-gradient(90deg, ${TERRAIN_STOPS.map(([t, r, g, b]) => `rgb(${r},${g},${b}) ${t * 100}%`).join(', ')})`;

const lonToX = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const latToY = (lat: number, z: number) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };

export class TerrainLayer {
  readonly layer = new MediaLayer({ source: [], title: 'terrain', visible: false });
  /** place names and borders drawn over the heights */
  readonly labels = new WebTileLayer({
    urlTemplate: 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{level}/{row}/{col}',
    copyright: 'Esri, HERE, Garmin', title: 'terrain labels', visible: false,
  });
  settings: TerrainSettings = { range: 'auto', min: 0, max: 20, shade: 1, water: null };
  /** Heights on screen and the colour range used, after each picture. */
  shown: { min: number; max: number; lo: number; hi: number; z: number } | null = null;
  onDrawn: (() => void) | null = null;
  onError: ((msg: string) => void) | null = null;
  private tiles = new Map<string, Promise<Float32Array | null>>();
  private busy = false;
  private again = false;
  private on = false;

  constructor(private view: MapView) {
    view.map!.add(this.layer, 0);
    view.map!.add(this.labels);
    reactiveUtils.when(() => view.stationary, () => { if (this.on) this.refresh(); });
  }

  setOn(on: boolean) {
    this.on = on;
    this.layer.visible = on;
    this.labels.visible = on;
    if (on) this.refresh();
  }

  set(s: Partial<TerrainSettings>) {
    Object.assign(this.settings, s);
    if (this.on) this.refresh();
  }

  /** Height (m above mean sea level) at a point, from the finest tiles. */
  async heightAt(lon: number, lat: number): Promise<number | null> {
    const fx = lonToX(lon, QUERY_Z), fy = latToY(lat, QUERY_Z);
    const tx = Math.floor(fx), ty = Math.floor(fy);
    const t = await this.tile(QUERY_Z, tx, ty);
    if (!t) return null;
    const px = Math.min(254.999, Math.max(0, (fx - tx) * 256 - 0.5)), py = Math.min(254.999, Math.max(0, (fy - ty) * 256 - 0.5));
    const x0 = Math.floor(px), y0 = Math.floor(py), dx = px - x0, dy = py - y0;
    const e = (x: number, y: number) => t[y * 256 + x];
    return e(x0, y0) * (1 - dx) * (1 - dy) + e(x0 + 1, y0) * dx * (1 - dy) + e(x0, y0 + 1) * (1 - dx) * dy + e(x0 + 1, y0 + 1) * dx * dy;
  }

  /** Lowest and highest ground within `km` of a point (from the picture's tile level). */
  async rangeAround(lon: number, lat: number, km: number): Promise<{ min: number; max: number } | null> {
    const z = 12;
    const dLat = km / 110.57, dLon = km / (111.32 * Math.cos((lat * Math.PI) / 180));
    const x0 = lonToX(lon - dLon, z), x1 = lonToX(lon + dLon, z), y0 = latToY(lat + dLat, z), y1 = latToY(lat - dLat, z);
    let min = Infinity, max = -Infinity;
    for (let ty = Math.floor(y0); ty <= Math.floor(y1); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1); tx++) {
      const t = await this.tile(z, tx, ty);
      if (!t) continue;
      for (let py = 0; py < 256; py += 2) {
        const fy = ty + (py + 0.5) / 256;
        if (fy < y0 || fy > y1) continue;
        for (let px = 0; px < 256; px += 2) {
          const fx = tx + (px + 0.5) / 256;
          if (fx < x0 || fx > x1) continue;
          const v = t[py * 256 + px];
          if (v <= SEA) continue;
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
    }
    return min <= max ? { min, max } : null;
  }

  // ---------------------------------------------------------------- tiles
  private tile(z: number, x: number, y: number): Promise<Float32Array | null> {
    const n = 2 ** z;
    if (y < 0 || y >= n) return Promise.resolve(null);
    x = ((x % n) + n) % n;
    const key = `${z}/${x}/${y}`;
    let p = this.tiles.get(key);
    if (!p) {
      p = (async () => {
        const r = await fetch(URL_OF(z, x, y));
        if (!r.ok) return null;
        const bmp = await createImageBitmap(await r.blob());
        const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
        const g = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
        g.drawImage(bmp, 0, 0);
        const d = g.getImageData(0, 0, 256, 256).data;
        const out = new Float32Array(256 * 256);
        for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
        return out;
      })().catch(() => null);
      this.tiles.set(key, p);
      if (this.tiles.size > 600) this.tiles.delete(this.tiles.keys().next().value!);
      p.then((v) => { if (!v) this.tiles.delete(key); });
    }
    return p;
  }

  // ---------------------------------------------------------------- drawing
  private async refresh() {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      do { this.again = false; await this.draw(); } while (this.again && this.on);
    } catch (e) {
      this.onError?.(String((e as Error)?.message || e));
    } finally { this.busy = false; }
  }

  private async draw() {
    const v = this.view, ext = v.extent;
    if (!ext || !v.width) return;
    // tile level: about one tile pixel per screen pixel, fewer tiles when the view is large
    let z = Math.max(3, Math.min(MAX_Z, Math.round(v.zoom)));
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    const toTiles = () => {
      const n = 2 ** z, w = (2 * HALF) / n;
      x0 = Math.floor((ext.xmin + HALF) / w); x1 = Math.floor((ext.xmax + HALF) / w);
      y0 = Math.max(0, Math.floor((HALF - ext.ymax) / w)); y1 = Math.min(n - 1, Math.floor((HALF - ext.ymin) / w));
    };
    toTiles();
    while ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_TILES && z > 3) { z--; toTiles(); }
    const nx = x1 - x0 + 1, ny = y1 - y0 + 1, W = nx * 256, H = ny * 256;
    const list: Promise<Float32Array | null>[] = [];
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) list.push(this.tile(z, tx, ty));
    const tiles = await Promise.all(list);
    if (!this.on) return;
    if (tiles.every((t) => !t)) throw new Error('height tiles did not load');
    const e = new Float32Array(W * H).fill(NaN);
    tiles.forEach((t, k) => {
      if (!t) return;
      const ox = (k % nx) * 256, oy = Math.floor(k / nx) * 256;
      for (let y = 0; y < 256; y++) e.set(t.subarray(y * 256, y * 256 + 256), (oy + y) * W + ox);
    });

    // heights in view (for the legend and the automatic range)
    const tw = (2 * HALF) / 2 ** z / 256; // metres per picture pixel (Web Mercator)
    const left = -HALF + x0 * 256 * tw, top = HALF - y0 * 256 * tw;
    const vx0 = Math.max(0, Math.floor((ext.xmin - left) / tw)), vx1 = Math.min(W - 1, Math.ceil((ext.xmax - left) / tw));
    const vy0 = Math.max(0, Math.floor((top - ext.ymax) / tw)), vy1 = Math.min(H - 1, Math.ceil((top - ext.ymin) / tw));
    const sample: number[] = [];
    const step = Math.max(1, Math.floor(Math.sqrt(((vx1 - vx0) * (vy1 - vy0)) / 40000)));
    let vmin = Infinity, vmax = -Infinity;
    for (let y = vy0; y <= vy1; y += step) for (let x = vx0; x <= vx1; x += step) {
      const h = e[y * W + x];
      if (!(h > SEA)) continue;
      sample.push(h);
      if (h < vmin) vmin = h;
      if (h > vmax) vmax = h;
    }
    sample.sort((a, b) => a - b);
    const s = this.settings;
    let lo: number, hi: number;
    if (s.range === 'auto') {
      lo = sample.length ? sample[Math.floor(sample.length * 0.02)] : 0;
      hi = sample.length ? sample[Math.floor(sample.length * 0.98)] : 10;
      if (hi - lo < 4) { const m = (hi + lo) / 2; lo = m - 2; hi = m + 2; }
      lo = Math.floor(lo); hi = Math.ceil(hi);
    } else if (s.range === 'custom') { lo = s.min; hi = Math.max(s.min + 1, s.max); }
    else [lo, hi] = RANGES[s.range];

    // colour and shade
    const midLat = (Math.atan(Math.sinh((top - (H * tw) / 2) / R)) * 180) / Math.PI;
    const ground = tw * Math.cos((midLat * Math.PI) / 180); // metres on the ground per pixel
    const img = new ImageData(W, H);
    const px = img.data;
    const span = hi - lo, k = s.shade;
    const Lx = -0.5, Ly = 0.5, Lz = Math.SQRT1_2; // light from the north-west, 45° up
    const water = s.water;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x, h = e[i];
        if (h !== h) continue;
        const o = i * 4;
        let c: [number, number, number];
        if (h <= SEA) { const d = Math.min(1, -h / 60); c = [150 - 110 * d, 196 - 96 * d, 232 - 72 * d]; }
        else c = ramp((h - lo) / span);
        if (k > 0 && h > SEA) {
          const hl = e[i - (x > 0 ? 1 : 0)], hr = e[i + (x < W - 1 ? 1 : 0)], hu = e[i - (y > 0 ? W : 0)], hd = e[i + (y < H - 1 ? W : 0)];
          const ex = 3 * k; // shading is exaggerated so gentle slopes still show
          const dzdx = (((hr === hr ? hr : h) - (hl === hl ? hl : h)) / (2 * ground)) * ex;
          const dzdy = (((hu === hu ? hu : h) - (hd === hd ? hd : h)) / (2 * ground)) * ex; // northward
          const n = Math.hypot(dzdx, dzdy, 1);
          const sh = Math.max(0, (-dzdx * Lx - dzdy * Ly + Lz) / n) / Lz; // 1 on flat ground
          const f = Math.max(0.35, Math.min(1.35, 1 + 0.6 * (sh - 1)));
          c = [c[0] * f, c[1] * f, c[2] * f];
        }
        if (water !== null && h > SEA && h <= water) c = [c[0] * 0.3 + WATER[0] * 0.7, c[1] * 0.3 + WATER[1] * 0.7, c[2] * 0.3 + WATER[2] * 0.7];
        px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 235;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    canvas.getContext('2d')!.putImageData(img, 0, 0);
    const extent = new Extent({ xmin: left, xmax: left + W * tw, ymin: top - H * tw, ymax: top, spatialReference: { wkid: 102100 } });
    const el = new ImageElement({ image: canvas, georeference: new ExtentAndRotationGeoreference({ extent }) });
    const els = this.layer.source && 'elements' in this.layer.source ? this.layer.source.elements : null;
    if (els) { if (els.length) els.splice(0, els.length, el); else els.add(el); }
    this.shown = { min: vmin, max: vmax, lo, hi, z };
    this.onDrawn?.();
  }
}
