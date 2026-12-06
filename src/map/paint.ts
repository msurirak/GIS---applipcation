// Rain paint brush: drag on the map to paint rain (mm/h). Each stroke adds on top of the
// earlier ones, so painting over the same place again makes the rain heavier.
import MapView from '@arcgis/core/views/MapView.js';
import MediaLayer from '@arcgis/core/layers/MediaLayer.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import ImageElement from '@arcgis/core/layers/support/ImageElement.js';
import ExtentAndRotationGeoreference from '@arcgis/core/layers/support/ExtentAndRotationGeoreference.js';
import Extent from '@arcgis/core/geometry/Extent.js';
import Polygon from '@arcgis/core/geometry/Polygon.js';
import Graphic from '@arcgis/core/Graphic.js';
import { rasterizeRings } from '../sim/engine.ts';
import type { RainPaint } from '../sim/presets.ts';

export type BrushTool = 'paint' | 'erase' | 'move';
export interface Brush { tool: BrushTool; sizeKm: number; strength: number }

const MAX_RATE = 300; // mm/h
const KM_X = 108.0; // km per degree of longitude at Bangkok
const KM_Y = 110.6; // km per degree of latitude

// radar-style colours, so painted rain never looks like flood water
const STOPS: [number, number, number, number, number][] = [
  [0.5, 140, 220, 140, 90],
  [5, 80, 190, 90, 150],
  [20, 240, 220, 60, 170],
  [50, 245, 150, 20, 185],
  [80, 230, 50, 50, 195],
  [130, 190, 30, 170, 205],
  [200, 100, 20, 140, 215],
];
export const RAIN_STOPS = STOPS;
function color(v: number): [number, number, number, number] {
  if (v < STOPS[0][0]) return [0, 0, 0, 0];
  for (let k = 1; k < STOPS.length; k++) {
    if (v <= STOPS[k][0]) {
      const a = STOPS[k - 1], b = STOPS[k], f = (v - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f, a[4] + (b[4] - a[4]) * f];
    }
  }
  const l = STOPS[STOPS.length - 1];
  return [l[1], l[2], l[3], l[4]];
}

export class RainPainter {
  readonly nx: number;
  readonly ny: number;
  readonly lon0: number;
  readonly lat1: number;
  readonly cell: number;
  data: Float32Array;
  private add: Float32Array;
  private erase: Float32Array;
  private stroking = false;
  private last: [number, number] | null = null;
  private undoStack: Float32Array[] = [];
  private layer = new MediaLayer({ source: [], title: 'painted rain', opacity: 0.85 });
  private cursor = new GraphicsLayer({ title: 'brush' });
  private georef: ExtentAndRotationGeoreference;
  private raf = 0;
  active = false; // painting is possible (Simple mode, step 2)
  brush: Brush = { tool: 'paint', sizeKm: 2.5, strength: 40 };
  onChange: (() => void) | null = null;

  constructor(private view: MapView, grid: { nx: number; ny: number; lon0: number; lat1: number; cell: number }) {
    this.nx = grid.nx; this.ny = grid.ny; this.lon0 = grid.lon0; this.lat1 = grid.lat1; this.cell = grid.cell;
    const n = this.nx * this.ny;
    this.data = new Float32Array(n);
    this.add = new Float32Array(n);
    this.erase = new Float32Array(n);
    const R = 6378137, X = (lon: number) => (lon * Math.PI / 180) * R, Y = (lat: number) => R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    this.georef = new ExtentAndRotationGeoreference({
      extent: new Extent({ xmin: X(this.lon0), xmax: X(this.lon0 + this.nx * this.cell), ymin: Y(this.lat1 - this.ny * this.cell), ymax: Y(this.lat1), spatialReference: { wkid: 102100 } }),
    });
    const map = view.map!;
    const floodIdx = map.layers.findIndex((l) => l.title === 'flood');
    map.layers.add(this.layer, floodIdx >= 0 ? floodIdx + 1 : 1);
    map.layers.add(this.cursor);

    view.on('drag', (e) => {
      if (!this.active || this.brush.tool === 'move') return;
      e.stopPropagation(); // paint instead of panning the map
      const p = this.lonLat(e.x, e.y);
      if (e.action === 'start') this.begin();
      if (p) this.strokeTo(p);
      if (e.action === 'end') this.end();
    });
    view.on('pointer-move', (e) => this.showCursor(e.x, e.y));
    view.on('pointer-leave', () => this.cursor.removeAll());
  }

  setVisible(v: boolean) { this.layer.visible = v; if (!v) this.cursor.removeAll(); }

  hasRain() { for (let i = 0; i < this.data.length; i++) if (this.data[i] > 0.5) return true; return false; }

  snapshot(): RainPaint { return { nx: this.nx, ny: this.ny, lon0: this.lon0, lat1: this.lat1, cell: this.cell, data: this.data.slice() }; }

  stats() {
    let max = 0, cells = 0;
    for (let i = 0; i < this.data.length; i++) { const v = this.data[i]; if (v > max) max = v; if (v > 0.5) cells++; }
    const cellKm2 = this.cell * KM_X * this.cell * KM_Y;
    return { max, areaKm2: cells * cellKm2 };
  }

  canUndo() { return this.undoStack.length > 0; }
  undo() { const prev = this.undoStack.pop(); if (prev) { this.data = prev; this.render(); this.onChange?.(); } }
  clear() { if (!this.hasRain()) return; this.pushUndo(); this.data.fill(0); this.render(); this.onChange?.(); }

  /** Add rain over whole districts (polygons in lon/lat). */
  fill(polys: Polygon[], mmh: number) {
    this.pushUndo();
    const mask = new Uint8Array(this.nx * this.ny);
    for (const p of polys) rasterizeRings(this, p.rings, mask);
    for (let i = 0; i < mask.length; i++) if (mask[i]) this.data[i] = Math.min(MAX_RATE, this.data[i] + mmh);
    this.render();
    this.onChange?.();
  }

  /** Replace the painted rain with a field: mm/h at each cell centre (ready-made and measured rain). */
  setField(f: (lon: number, lat: number) => number) {
    this.pushUndo();
    for (let y = 0; y < this.ny; y++) {
      const lat = this.lat1 - (y + 0.5) * this.cell;
      for (let x = 0; x < this.nx; x++) this.data[y * this.nx + x] = Math.max(0, Math.min(MAX_RATE, f(this.lon0 + (x + 0.5) * this.cell, lat)));
    }
    this.render();
    this.onChange?.();
  }

  /** A single dab, e.g. from a click without dragging. */
  dab(lon: number, lat: number) {
    if (this.brush.tool === 'move') return;
    this.begin();
    this.strokeTo([lon, lat]);
    this.end();
  }

  // ---------------------------------------------------------------- strokes
  private pushUndo() {
    this.undoStack.push(this.data.slice());
    if (this.undoStack.length > 25) this.undoStack.shift();
  }

  private begin() {
    this.pushUndo();
    this.add.fill(0);
    this.erase.fill(0);
    this.stroking = true;
    this.last = null;
  }

  private strokeTo(p: [number, number]) {
    if (!this.stroking) return;
    const from = this.last || p;
    // stamp along the segment so fast drags leave a continuous stroke
    const distKm = Math.hypot((p[0] - from[0]) * KM_X, (p[1] - from[1]) * KM_Y);
    const steps = Math.max(1, Math.ceil(distKm / (this.brush.sizeKm / 4)));
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      this.stamp(from[0] + (p[0] - from[0]) * f, from[1] + (p[1] - from[1]) * f);
    }
    this.last = p;
    this.scheduleRender();
  }

  private stamp(lon: number, lat: number) {
    const r = this.brush.sizeKm;
    const rx = Math.ceil(r / (this.cell * KM_X)), ry = Math.ceil(r / (this.cell * KM_Y));
    const cx = Math.floor((lon - this.lon0) / this.cell), cy = Math.floor((this.lat1 - lat) / this.cell);
    const erase = this.brush.tool === 'erase';
    for (let y = Math.max(0, cy - ry); y <= Math.min(this.ny - 1, cy + ry); y++) {
      const dy = (this.lat1 - (y + 0.5) * this.cell - lat) * KM_Y;
      for (let x = Math.max(0, cx - rx); x <= Math.min(this.nx - 1, cx + rx); x++) {
        const dx = (this.lon0 + (x + 0.5) * this.cell - lon) * KM_X;
        const d = Math.hypot(dx, dy) / r;
        if (d >= 1) continue;
        const w = (1 - d * d) * (1 - d * d); // soft edge
        const i = y * this.nx + x;
        if (erase) { if (w > this.erase[i]) this.erase[i] = w; }
        else { const v = this.brush.strength * w; if (v > this.add[i]) this.add[i] = v; }
      }
    }
  }

  private end() {
    if (!this.stroking) return;
    this.stroking = false;
    for (let i = 0; i < this.data.length; i++) {
      // one stroke counts once, however often it passes the same spot; separate strokes stack
      this.data[i] = Math.min(MAX_RATE, this.data[i] * (1 - this.erase[i]) + this.add[i]);
    }
    this.add.fill(0);
    this.erase.fill(0);
    this.render();
    this.onChange?.();
  }

  // ---------------------------------------------------------------- drawing
  private scheduleRender() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }

  render() {
    const img = new ImageData(this.nx, this.ny);
    const px = img.data;
    for (let i = 0; i < this.data.length; i++) {
      const v = this.stroking ? Math.min(MAX_RATE, this.data[i] * (1 - this.erase[i]) + this.add[i]) : this.data[i];
      if (v < 0.5) continue;
      const c = color(v), o = i * 4;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = c[3];
    }
    const els = this.layer.source && 'elements' in this.layer.source ? this.layer.source.elements : null;
    if (!els) return;
    const c = document.createElement('canvas');
    c.width = this.nx; c.height = this.ny;
    c.getContext('2d')!.putImageData(img, 0, 0);
    // MediaLayer does not redraw when an image changes in place, so swap the element
    const el = new ImageElement({ image: c, georeference: this.georef });
    if (els.length) els.splice(0, els.length, el); else els.add(el);
  }

  private lonLat(x: number, y: number): [number, number] | null {
    const p = this.view.toMap({ x, y });
    if (!p || p.longitude == null || p.latitude == null) return null;
    return [p.longitude, p.latitude];
  }

  private cursorBusy = false;
  private showCursor(x: number, y: number) {
    if (!this.active || this.brush.tool === 'move') { this.cursor.removeAll(); return; }
    if (this.cursorBusy) return;
    this.cursorBusy = true;
    requestAnimationFrame(() => {
      this.cursorBusy = false;
      const p = this.lonLat(x, y);
      this.cursor.removeAll();
      if (!p) return;
      const ring: number[][] = [];
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        ring.push([p[0] + (Math.cos(a) * this.brush.sizeKm) / KM_X, p[1] - (Math.sin(a) * this.brush.sizeKm) / KM_Y]);
      }
      const erase = this.brush.tool === 'erase';
      this.cursor.add(new Graphic({
        geometry: new Polygon({ rings: [ring], spatialReference: { wkid: 4326 } }),
        symbol: { type: 'simple-fill', color: erase ? [255, 255, 255, 0.15] : [59, 130, 246, 0.12], outline: { color: erase ? [220, 38, 38, 0.9] : [30, 64, 175, 0.9], width: 1.5, style: erase ? 'dash' : 'solid' } } as never,
      }));
    });
  }
}
