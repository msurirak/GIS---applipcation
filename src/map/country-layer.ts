// The whole-Thailand model on the simulation map: newly flooded land per cell (country cells, and the
// fine area on top when one ran), coloured by depth and faded by how much of the cell is under water,
// plus the outlines of the fine areas where floods are common.
import type MapView from '@arcgis/core/views/MapView.js';
import MediaLayer from '@arcgis/core/layers/MediaLayer.js';
import ImageElement from '@arcgis/core/layers/support/ImageElement.js';
import ExtentAndRotationGeoreference from '@arcgis/core/layers/support/ExtentAndRotationGeoreference.js';
import Extent from '@arcgis/core/geometry/Extent.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import Graphic from '@arcgis/core/Graphic.js';
import Polygon from '@arcgis/core/geometry/Polygon.js';
import TextSymbol from '@arcgis/core/symbols/TextSymbol.js';
import Point from '@arcgis/core/geometry/Point.js';
import { mercX, mercY, invMercY } from '../render/flood-render.ts';
import { patchLabel, type CountryFrameLevel, type CountryLevelInfo, type CountryPatchInfo } from '../sim/country.ts';

/** Depth colours (m): shallow light blue to deep navy. */
const DEPTH: [number, [number, number, number]][] = [[0.1, [158, 214, 245]], [0.5, [86, 170, 230]], [1, [40, 120, 205]], [2, [24, 72, 168]], [4, [16, 36, 110]]];
export function depthColour(m: number): [number, number, number] {
  if (m <= DEPTH[0][0]) return DEPTH[0][1];
  for (let k = 1; k < DEPTH.length; k++) {
    const [d1, c1] = DEPTH[k], [d0, c0] = DEPTH[k - 1];
    if (m <= d1) { const a = (m - d0) / (d1 - d0); return [0, 1, 2].map((j) => Math.round(c0[j] + a * (c1[j] - c0[j]))) as [number, number, number]; }
  }
  return DEPTH[DEPTH.length - 1][1];
}
export const DEPTH_STOPS = DEPTH.map(([m, c]) => ({ m, css: `rgb(${c.join(',')})` }));

const UP = 3; // screen-friendly blocks: each cell drawn as 3x3 pixels

export class CountryLayer {
  readonly water = new MediaLayer({ title: 'Thailand model', listMode: 'hide', opacity: 0.9, visible: false });
  readonly outlines = new GraphicsLayer({ title: 'Fine areas', listMode: 'hide', visible: false });
  /** names only once zoomed in enough to read them */
  readonly names = new GraphicsLayer({ title: 'Fine area names', listMode: 'hide', visible: false, minScale: 6_000_000 });

  /** called with a fine area's id when its square is clicked */
  onPick: ((id: string) => void) | null = null;

  constructor(private view: MapView) {
    view.map!.addMany([this.water, this.outlines, this.names]);
    view.on('click', async (e) => { if (!this.outlines.visible) return; const id = await this.patchAt(e); if (id) this.onPick?.(id); });
  }

  setOn(on: boolean) { this.water.visible = on; this.outlines.visible = on; this.names.visible = on; }

  /** Squares of the fine areas (the picked one stronger), named. */
  showPatches(patches: CountryPatchInfo[], picked: string | null, lang: 'en' | 'th') {
    this.outlines.removeAll();
    this.names.removeAll();
    for (const p of patches) {
      const on = p.id === picked;
      const ring = [[p.lon0, p.lat1], [p.lon0 + p.size, p.lat1], [p.lon0 + p.size, p.lat1 - p.size], [p.lon0, p.lat1 - p.size], [p.lon0, p.lat1]];
      this.outlines.add(new Graphic({
        geometry: new Polygon({ rings: [ring], spatialReference: { wkid: 4326 } }),
        symbol: { type: 'simple-fill', color: [234, 88, 12, 0.02], outline: { color: on ? [234, 88, 12, 1] : [234, 88, 12, 0.55], width: on ? 2.5 : 1.2, style: on ? 'solid' : 'dash' } },
        attributes: { patch: p.id },
      }));
      const name = patchLabel(p, patches, lang);
      this.names.add(new Graphic({
        geometry: new Point({ x: p.lon0 + p.size / 2, y: p.lat1 - 0.04, spatialReference: { wkid: 4326 } }),
        symbol: new TextSymbol({ text: name, color: [154, 52, 18], haloColor: [255, 255, 255], haloSize: 1.5, font: { size: 10, weight: on ? 'bold' : 'normal' }, verticalAlignment: 'top' }),
        attributes: { patch: p.id },
      }));
    }
  }

  /** The fine area under a screen point, if any. */
  async patchAt(screen: { x: number; y: number }): Promise<string | null> {
    if (!this.outlines.visible) return null;
    const hit = await this.view.hitTest(screen, { include: [this.outlines] });
    for (const r of hit.results) if (r.type === 'graphic' && r.graphic.attributes?.patch) return r.graphic.attributes.patch as string;
    return null;
  }

  /** Draws one saved moment (null clears). */
  draw(info: CountryLevelInfo[], frame: { levels: CountryFrameLevel[] } | null) {
    const src = this.water.source;
    const els = src && 'elements' in src ? src.elements : null;
    if (!els) return;
    if (!frame || !info.length) { els.removeAll(); return; }
    const out = info.map((lv, l) => this.image(lv, frame.levels[l]));
    els.removeAll();
    els.addMany(out);
  }

  private image(lv: CountryLevelInfo, f: CountryFrameLevel) {
    const W = lv.nx * UP, H = lv.ny * UP;
    const lat0 = lv.lat1 - lv.ny * lv.cell, y0 = mercY(lat0), y1 = mercY(lv.lat1);
    const px = new Uint8ClampedArray(W * H * 4);
    for (let r = 0; r < H; r++) {
      // rows are even in map (Mercator) units; pick the grid row at each
      const lat = invMercY(y1 - ((r + 0.5) / H) * (y1 - y0));
      const gy = Math.min(lv.ny - 1, Math.max(0, Math.floor((lv.lat1 - lat) / lv.cell)));
      for (let gx = 0; gx < lv.nx; gx++) {
        const i = gy * lv.nx + gx, s = f.flooded[i];
        if (!s) continue;
        const [cr, cg, cb] = depthColour(f.depth[i] / 10);
        const a = Math.min(255, 70 + s * 0.75);
        for (let k = 0; k < UP; k++) { const o = (r * W + gx * UP + k) * 4; px[o] = cr; px[o + 1] = cg; px[o + 2] = cb; px[o + 3] = a; }
      }
    }
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d')!.putImageData(new ImageData(px, W, H), 0, 0);
    const extent = new Extent({ xmin: mercX(lv.lon0), xmax: mercX(lv.lon0 + lv.nx * lv.cell), ymin: y0, ymax: y1, spatialReference: { wkid: 102100 } });
    return new ImageElement({ image: c, georeference: new ExtentAndRotationGeoreference({ extent }) });
  }
}
