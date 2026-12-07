// Keeps the flood picture on the simulation map in step with the view: zoomed out it shows 30 m
// pixels averaged to the screen, zoomed in it draws per screen pixel with smooth shorelines.
// The picture covers what is on screen plus a margin and is redrawn when the map stops moving,
// when the time changes and when the overlay or theme changes.
import MapView from '@arcgis/core/views/MapView.js';
import MediaLayer from '@arcgis/core/layers/MediaLayer.js';
import ImageElement from '@arcgis/core/layers/support/ImageElement.js';
import ExtentAndRotationGeoreference from '@arcgis/core/layers/support/ExtentAndRotationGeoreference.js';
import Extent from '@arcgis/core/geometry/Extent.js';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils.js';
import type { SimClient } from '../sim/client.ts';
import type { GridMeta } from '../sim/scenario.ts';
import type { View } from '../render/render.worker.ts';
import { invMercX, invMercY, mercX, mercY, type Overlay } from '../render/flood-render.ts';
import type { Theme } from '../colors.ts';
import { state } from '../store.ts';

const MARGIN = 0.25; // share of the view added on every side
const MAX_SIDE = 2600; // px: largest picture side
const MAX_ZOOM_IN = 6; // output pixels per 30 m pixel when zoomed far in (more adds nothing)

export class FloodOverlay {
  private want: { frame: number; overlay: Overlay; theme: Theme } | null = null;
  private busy = false;
  private again = false;
  lastMs = 0; // how long the last picture took to draw (for checks)
  private retries = 0;

  constructor(private view: MapView, private layer: MediaLayer, private client: SimClient, private meta: GridMeta) {
    reactiveUtils.when(() => view.stationary, () => { if (this.want) this.refresh(); });
    view.when(() => { if (this.want) this.refresh(); });
    client.on('available', () => { if (this.want) this.refresh(); });
  }

  show(frame: number, overlay: Overlay, theme: Theme) {
    this.want = { frame, overlay, theme };
    this.refresh();
  }

  clear() {
    this.want = null;
    this.setImage(null);
  }

  private async refresh() {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      do { this.again = false; await this.drawOnce(); } while (this.again);
    } finally { this.busy = false; }
  }

  private async drawOnce() {
    const w = this.want, r = this.client.result;
    if (!w || (!r && w.overlay !== 'ground')) { this.setImage(null); return; }
    const plan = this.plan();
    if (!plan) {
      this.setImage(null);
      // the map may not know its size yet (first load): try again shortly
      if (this.retries++ < 20) setTimeout(() => this.refresh(), 300);
      return;
    }
    this.retries = 0;
    const img = await this.client.draw(w.frame, w.overlay, w.theme, plan.view, { water: true, grid: state.layers.grid, roads: state.layers.roads && !!this.client.roads });
    if (!img || (this.client.result?.id ?? 0) !== img.run || this.want !== w) return;
    this.lastMs = img.ms;
    this.setImage(img.data, img.width, img.height, plan.extent);
  }

  /** Which part to draw and how finely. */
  private plan(): { view: View; extent: Extent } | null {
    const v = this.view;
    const ext = v.extent;
    if (!ext || !v.width || !v.height) return null;
    const F = this.meta.fine;
    const gx0 = mercX(F.lon0), gx1 = mercX(F.lon0 + F.nx * F.cell), gy1 = mercY(F.lat1), gy0 = mercY(F.lat1 - F.ny * F.cell);
    const mw = ext.xmax - ext.xmin, mh = ext.ymax - ext.ymin;
    const xa = Math.max(gx0, ext.xmin - mw * MARGIN), xb = Math.min(gx1, ext.xmax + mw * MARGIN);
    const ya = Math.max(gy0, ext.ymin - mh * MARGIN), yb = Math.min(gy1, ext.ymax + mh * MARGIN);
    if (xb <= xa || yb <= ya) return null;
    const density = Math.min(globalThis.devicePixelRatio || 1, 1.5);
    const res = v.resolution / density; // map units per output pixel
    const fineUnits = (gx1 - gx0) / F.nx; // map units per 30 m pixel
    const pxPerFine = fineUnits / res;
    if (pxPerFine <= 1) {
      // zoomed out: 30 m pixels averaged k x k
      const k = Math.max(1, Math.floor(1 / pxPerFine));
      const x0 = Math.max(0, Math.floor((invMercX(xa) - F.lon0) / F.cell)), x1 = Math.min(F.nx, Math.ceil((invMercX(xb) - F.lon0) / F.cell));
      const y0 = Math.max(0, Math.floor((F.lat1 - invMercY(yb)) / F.cell)), y1 = Math.min(F.ny, Math.ceil((F.lat1 - invMercY(ya)) / F.cell));
      if (x1 <= x0 || y1 <= y0) return null;
      const extent = new Extent({
        xmin: mercX(F.lon0 + x0 * F.cell), xmax: mercX(F.lon0 + x1 * F.cell),
        ymin: mercY(F.lat1 - y1 * F.cell), ymax: mercY(F.lat1 - y0 * F.cell), spatialReference: { wkid: 102100 },
      });
      return { view: { kind: 'native', x0, y0, x1, y1, k }, extent };
    }
    // zoomed in: one sample per output pixel, but no more than MAX_ZOOM_IN per 30 m pixel
    let scale = 1 / res;
    if (pxPerFine > MAX_ZOOM_IN) scale = MAX_ZOOM_IN / fineUnits;
    let width = Math.round((xb - xa) * scale), height = Math.round((yb - ya) * scale);
    const shrink = Math.min(1, MAX_SIDE / Math.max(width, height));
    width = Math.max(1, Math.round(width * shrink)); height = Math.max(1, Math.round(height * shrink));
    const extent = new Extent({ xmin: xa, xmax: xb, ymin: ya, ymax: yb, spatialReference: { wkid: 102100 } });
    return { view: { kind: 'magnified', lon0: invMercX(xa), lon1: invMercX(xb), latN: invMercY(yb), latS: invMercY(ya), width, height }, extent };
  }

  /** MediaLayer does not redraw when an element's image changes, so swap in a new element. */
  private setImage(data: Uint8ClampedArray | null, width = 0, height = 0, extent?: Extent) {
    const src = this.layer.source;
    const els = src && 'elements' in src ? src.elements : null;
    if (!els) return;
    if (!data || !extent) { els.removeAll(); return; }
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    c.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
    const el = new ImageElement({ image: c, georeference: new ExtentAndRotationGeoreference({ extent }) });
    if (els.length) els.splice(0, els.length, el); else els.add(el);
  }
}
