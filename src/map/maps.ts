// The two map views (real event on the left, simulation on the right) and everything drawn on them.
import { CountryLayer } from './country-layer.ts';
import esriConfig from '@arcgis/core/config.js';
import ArcMap from '@arcgis/core/Map.js';
import MapView from '@arcgis/core/views/MapView.js';
import Basemap from '@arcgis/core/Basemap.js';
import BasemapStyle from '@arcgis/core/support/BasemapStyle.js';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer.js';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import MediaLayer from '@arcgis/core/layers/MediaLayer.js';
import Polygon from '@arcgis/core/geometry/Polygon.js';
import Polyline from '@arcgis/core/geometry/Polyline.js';
import Point from '@arcgis/core/geometry/Point.js';
import Extent from '@arcgis/core/geometry/Extent.js';
import Graphic from '@arcgis/core/Graphic.js';
import type SketchViewModel from '@arcgis/core/widgets/Sketch/SketchViewModel.js';
import type Swipe from '@arcgis/core/widgets/Swipe.js';
import * as webMercatorUtils from '@arcgis/core/geometry/support/webMercatorUtils.js';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils.js';

import { t, pick, getLang } from '../i18n.ts';
import { state, type Overlay } from '../store.ts';
import { shareColor, SEVERITY_COLORS } from '../colors.ts';
import type { RunResult, SimClient } from '../sim/client.ts';
import { FloodOverlay } from './flood-overlay.ts';
import { canalLinks, type GridMeta, type PumpMeta } from '../sim/scenario.ts';
import type { FrameInfo } from '../sim/run.ts';
import { TUNNELS, type RainZoneDef } from '../sim/presets.ts';
import { eventDayAt, EVENT_ROADS } from '../data/sept2026.ts';
import { ExtraLayers, type InfoCard } from './extra-layers.ts';
import { TerrainLayer } from './terrain.ts';

// Big parts of the map library that the first picture does not need: fetched when they are first used.
type UnionOperator = typeof import('@arcgis/core/geometry/operators/unionOperator.js');
let unionOperator: UnionOperator | null = null;
let SwipeWidget: typeof Swipe | null = null;

const BASE = import.meta.env.BASE_URL;
const WGS84 = { wkid: 4326 };
const API_KEY = (import.meta.env.VITE_ARCGIS_API_KEY as string | undefined)?.trim();
const hasKey = !!API_KEY && API_KEY.length > 20 && !API_KEY.includes('paste-your-key');
if (hasKey) esriConfig.apiKey = API_KEY!;

interface GeoFeature { type: 'Feature'; properties: Record<string, any> | null; geometry: { type: string; coordinates: any } }
interface GeoCollection { type: 'FeatureCollection'; features: GeoFeature[] }
interface ClickEvent { mapPoint?: Point | null; x: number; y: number; native?: { shiftKey?: boolean } | null }

/** Where a pumping station takes water from and puts it (worked out from the canal map). */
export interface PumpRoute { station: [number, number]; to: [number, number] | null; toText: string; fromText: string }

export interface MapHit {
  /** 'left' when the click was on the left map (Terrain mode) */
  side?: 'left';
  lon: number;
  lat: number;
  district: number | null;
  pumpId?: string;
  gate?: Record<string, unknown>;
  risk?: Record<string, unknown>;
  tunnelId?: string;
  /** a feature from one of the extra data layers, already turned into a card */
  card?: InfoCard;
  /** shift-click: pin the card straight away */
  pin?: boolean;
  screen: { x: number; y: number };
}

function basemap(theme: 'light' | 'dark') {
  if (hasKey) return new Basemap({ style: new BasemapStyle({ id: theme === 'dark' ? 'arcgis/dark-gray' : 'arcgis/light-gray' }) });
  // Esri's public canvas tiles work without an API key
  const name = theme === 'dark' ? 'Dark_Gray' : 'Light_Gray';
  const tiles = (kind: 'Base') => new WebTileLayer({
    urlTemplate: `https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${name}_${kind}/MapServer/tile/{level}/{row}/{col}`,
    copyright: 'Esri, HERE, Garmin, © OpenStreetMap contributors',
  });
  return new Basemap({ baseLayers: [tiles('Base')] });
}

const themeInk = () => (state.theme === 'dark' ? [226, 232, 240] : [30, 41, 59]);
const themeHalo = () => (state.theme === 'dark' ? [15, 23, 42, 0.85] : [255, 255, 255, 0.9]);

export class Maps {
  sim!: MapView;
  real!: MapView;
  /** official BMA and Thailand-wide data layers */
  extra!: ExtraLayers;
  /** Terrain mode: height of the ground across Thailand */
  terrain!: TerrainLayer;
  /** the same heights on the simulation map, for the Swipe view */
  swipeTerrain!: TerrainLayer;
  private swipeWithTerrain = false;
  meta: GridMeta;
  districtPolys = new Map<number, Polygon>();
  private cityOutline: Polygon | null = null;
  private zoneOutlines = new Map<string, Polygon | null>();
  private districtGeo: GeoCollection | null = null;
  private layers: Record<string, GeoJSONLayer | GraphicsLayer | MediaLayer> = {};
  private realLayers: Record<string, GeoJSONLayer | GraphicsLayer> = {};
  // the real event drawn on the simulation map, for the swipe comparison
  private swipeSeverity = new GraphicsLayer({ title: 'real event (swipe)', visible: false, opacity: 0.72 });
  private swipeRoads = new GraphicsLayer({ title: 'real roads (swipe)', visible: false });
  private swipe: Swipe | null = null;
  private swipeWatch: { remove(): void } | null = null;
  onSwipeMove: ((position: number) => void) | null = null;
  private flood = new MediaLayer({ source: [], opacity: 1, title: 'flood' });
  private floodOverlay: FloodOverlay | null = null;
  private sketch: SketchViewModel | null = null;
  private clickHandler: ((h: MapHit) => void) | null = null;

  constructor(meta: GridMeta) {
    this.meta = meta;
  }

  async init(simEl: HTMLDivElement, realEl: HTMLDivElement) {
    const res = await fetch(`${BASE}sim/districts.geojson`);
    this.districtGeo = await res.json();
    for (const f of this.districtGeo!.features) {
      this.districtPolys.set(f.properties!.id, new Polygon({ rings: clockwise(f.geometry.coordinates as number[][][]), spatialReference: WGS84 }));
    }

    const center: [number, number] = [100.6, 13.76];
    const common = () => ({ center, zoom: 11, constraints: { minZoom: 5, maxZoom: 19, rotationEnabled: false }, ui: { components: ['zoom'] as 'zoom'[] } });

    // ---- simulation map
    const L = this.layers;
    L.districtsFill = new GraphicsLayer({ title: 'district summary' });
    L.flood2011 = new GeoJSONLayer({ url: `${BASE}sim/flood2011.geojson`, visible: false, opacity: 0.45, renderer: { type: 'simple', symbol: { type: 'simple-fill', color: [139, 92, 246, 0.35], outline: { color: [139, 92, 246, 0.6], width: 0.4 } } } });
    L.canals = new GeoJSONLayer({
      url: `${BASE}sim/canals.geojson`, outFields: ['cls', 'en', 'th'],
      renderer: {
        type: 'unique-value', field: 'cls',
        defaultSymbol: { type: 'simple-line', color: [56, 142, 220, 0.55], width: 0.6 },
        uniqueValueInfos: [{ value: 3, symbol: { type: 'simple-line', color: [37, 99, 235, 0.75], width: 3 } }],
      },
    });
    L.districts = new GeoJSONLayer({ url: `${BASE}sim/districts.geojson`, outFields: ['id', 'en', 'th'] });
    L.zones = new GraphicsLayer({ title: 'rain zones' });
    L.selection = new GraphicsLayer({ title: 'selection' });
    L.subdistrict = new GeoJSONLayer({
      url: `${BASE}sim/subdistrict_risk.geojson`, visible: false, outFields: ['*'],
      renderer: { type: 'class-breaks', field: 'floodedYears', classBreakInfos: [
        { minValue: 0, maxValue: 0.5, symbol: { type: 'simple-marker', size: 6, color: [148, 163, 184, 0.7], outline: { color: [255, 255, 255, 0.8], width: 0.5 } } },
        { minValue: 0.5, maxValue: 2.5, symbol: { type: 'simple-marker', size: 8, color: [251, 191, 36, 0.85], outline: { color: [255, 255, 255, 0.8], width: 0.5 } } },
        { minValue: 2.5, maxValue: 100, symbol: { type: 'simple-marker', size: 10, color: [220, 38, 38, 0.85], outline: { color: [255, 255, 255, 0.8], width: 0.5 } } },
      ] },
    });
    L.risk = new GeoJSONLayer({
      url: `${BASE}sim/risk_points.geojson`, visible: false, outFields: ['*'],
      renderer: { type: 'simple', symbol: { type: 'simple-marker', style: 'diamond', size: 6, color: [234, 88, 12, 0.85], outline: { color: [255, 255, 255, 0.8], width: 0.5 } } },
    });
    L.infra = new GraphicsLayer({ title: 'infrastructure' });
    L.links = new GraphicsLayer({ title: 'exchange between districts', visible: false });
    L.route = new GraphicsLayer({ title: 'pump route' });
    L.levelBox = new GraphicsLayer({ title: 'level boxes' });
    L.sketch = new GraphicsLayer({ title: 'sketch' });
    const simMap = new ArcMap({
      basemap: basemap(state.theme),
      layers: [L.flood2011, this.swipeSeverity, this.flood, L.districtsFill, L.canals, L.districts, L.levelBox, this.swipeRoads, L.zones, L.selection, L.subdistrict, L.risk, L.links, L.route, L.infra, L.sketch],
    });
    this.sim = new MapView({ container: simEl, map: simMap, ...common() });
    this.country = new CountryLayer(this.sim);
    this.extra = new ExtraLayers(this.sim, this.meta, {
      districtPolys: this.districtPolys,
      districtAt: (lon, lat) => this.districtAt(lon, lat),
      // area layers sit just above the district summary, everything else under the risk points and pumps
      insertIndex: (kind) => Math.max(0, kind === 'area' ? simMap.layers.indexOf(L.districtsFill) + 1 : simMap.layers.indexOf(L.risk)),
    });

    // ---- real event map
    const R = this.realLayers;
    R.severity = new GraphicsLayer({ title: 'reported flooding' });
    R.districts = new GeoJSONLayer({ url: `${BASE}sim/districts.geojson`, outFields: ['id', 'en', 'th'] });
    R.canals = new GeoJSONLayer({ url: `${BASE}sim/canals.geojson`, definitionExpression: 'cls = 3', renderer: { type: 'simple', symbol: { type: 'simple-line', color: [37, 99, 235, 0.7], width: 2.5 } } });
    R.roads = new GraphicsLayer({ title: 'roads' });
    const realMap = new ArcMap({ basemap: basemap(state.theme), layers: [R.severity, R.canals, R.districts, R.roads] });
    this.real = new MapView({ container: realEl, map: realMap, ...common() });
    // Terrain mode shows the height of the ground on the left map
    this.terrain = new TerrainLayer(this.real);
    this.swipeTerrain = new TerrainLayer(this.sim, this.terrain);

    this.styleDistricts();
    this.syncViews();
    this.sim.on('click', (e) => this.handleClick(e));
    this.real.on('click', (e) => this.handleRealClick(e));
    this.sim.on('pointer-move', (e) => this.handleHover(e));
    // the real-event map may be hidden (zero size) and only becomes ready once shown
    await this.sim.when();
    // the canal map for pump routes and flow arrows (1.4 MB to work through) can wait for a quiet moment
    const later = globalThis.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 500));
    later(() => { this.loadCanals().catch(() => { /* flow layers stay off */ }); }, { timeout: 4000 });
    this.real.when(() => this.syncFromSim());
  }

  onClick(fn: (h: MapHit) => void) { this.clickHandler = fn; }

  // ---------------------------------------------------------------- view sync
  private syncViews() {
    let driver: MapView | null = null;
    for (const [a, b] of [[this.sim, this.real], [this.real, this.sim]] as const) {
      const el = a.container as HTMLElement;
      const claim = () => { driver = a; };
      el.addEventListener('pointerdown', claim, true);
      el.addEventListener('wheel', claim, { capture: true, passive: true });
      el.addEventListener('touchstart', claim, { capture: true, passive: true });
      reactiveUtils.watch(() => a.viewpoint, (vp) => {
        if (driver === a && vp && b.ready) b.viewpoint = vp.clone();
      });
    }
  }

  syncFromSim() {
    if (this.real.ready && this.sim.viewpoint) this.real.viewpoint = this.sim.viewpoint.clone();
  }

  // ---------------------------------------------------------------- styling
  styleDistricts() {
    const ink = themeInk();
    const label = {
      labelExpressionInfo: { expression: getLang() === 'th' ? '$feature.th' : '$feature.en' },
      symbol: { type: 'text', color: [...ink, 0.85], haloColor: themeHalo(), haloSize: 1.2, font: { size: 9, family: 'sans-serif', weight: 'normal' } },
      minScale: 600000,
    } as const;
    const renderer = { type: 'simple', symbol: { type: 'simple-fill', color: [0, 0, 0, 0], outline: { color: [...ink, 0.35], width: 0.6 } } } as const;
    for (const l of [this.layers.districts, this.realLayers.districts] as GeoJSONLayer[]) {
      l.renderer = renderer as never;
      l.labelingInfo = [label as never];
      l.labelsVisible = true;
    }
    (this.layers.districts as GeoJSONLayer).labelsVisible = state.layers.districts;
  }

  setTheme() {
    this.sim.map!.basemap = basemap(state.theme);
    this.real.map!.basemap = basemap(state.theme);
    this.styleDistricts();
  }

  setLayers() {
    const L = this.layers, s = state.layers;
    L.canals.visible = s.canals && !s.flow;
    if (this.flowLines) { this.flowLines.visible = s.flow; this.flowArrows!.visible = s.flow; this.riverLine!.visible = s.flow; }
    L.links.visible = s.links;
    L.levelBox.visible = state.engine && !state.terrain;
    L.infra.visible = s.infra;
    L.zones.visible = s.zones && !state.simple && !state.terrain;
    if (L.zones.visible && this.zonesWaiting) this.loadUnion();
    L.risk.visible = s.risk;
    L.flood2011.visible = s.flood2011;
    L.subdistrict.visible = s.subdistrict;
    (L.districts as GeoJSONLayer).labelsVisible = s.districts;
  }

  // ---------------------------------------------------------------- flood overlay
  /** The flood picture is drawn by the render worker; call once the simulator client exists. */
  attachFlood(client: SimClient) {
    this.floodOverlay = new FloodOverlay(this.sim, this.flood, client, this.meta);
  }

  renderFlood(r: RunResult | null, frame: number, overlay: Overlay) {
    const fill = this.layers.districtsFill as GraphicsLayer;
    if (overlay === 'ground' && (!r || !r.frames.length)) { fill.removeAll(); this.floodOverlay?.show(0, 'ground', state.theme); return; }
    if (!r || !r.frames.length) {
      this.floodOverlay?.clear();
      fill.removeAll();
      return;
    }
    const f = r.frames[Math.min(frame, r.frames.length - 1)];
    if (overlay === 'district') {
      this.floodOverlay?.clear();
      this.renderDistrictSummary(r, f.districtFlooded);
      return;
    }
    fill.removeAll();
    // timing, cause and maximum need the finished run
    this.floodOverlay?.show(Math.min(frame, r.frames.length - 1), r.done || overlay === 'ground' ? overlay : 'depth', state.theme);
  }

  private renderDistrictSummary(r: RunResult, flooded: Float32Array) {
    const fill = this.layers.districtsFill as GraphicsLayer;
    fill.removeAll();
    for (const [id, poly] of this.districtPolys) {
      const c = shareColor(flooded[id] || 0, state.theme);
      fill.add(new Graphic({ geometry: poly, symbol: { type: 'simple-fill', color: [c[0], c[1], c[2], c[3] / 255], outline: { color: [255, 255, 255, 0.4], width: 0.5 } } as never }));
    }
  }

  // ---------------------------------------------------------------- canals: fill, drain direction, overflow
  private canalData: { river: number[][]; named: { pts: number[][]; en: string; th: string; cls: number }[] } | null = null;
  private flowLines: GeoJSONLayer | null = null;
  private flowArrows: GeoJSONLayer | null = null;
  private riverLine: GeoJSONLayer | null = null;
  private centroids = new Map<number, [number, number]>();
  private lastFlow = '';

  /** Reads the canal map once: river points for pump outlets, named canals, and a copy of every
   *  canal line pointing towards where its water goes (nearest pumping station or the river). */
  private async loadCanals() {
    const fc: GeoCollection = await (await fetch(`${BASE}sim/canals.geojson`)).json();
    const river: number[][] = [];
    const named: { pts: number[][]; en: string; th: string; cls: number }[] = [];
    for (const f of fc.features) {
      const pts = f.geometry.coordinates as number[][];
      const p = f.properties || {};
      if (p.cls === 3) { for (let i = 0; i < pts.length; i += 2) river.push(pts[i]); continue; }
      if (p.en || p.th) named.push({ pts, en: p.en || p.th, th: p.th || p.en, cls: p.cls });
    }
    this.canalData = { river, named };
    for (const [id, poly] of this.districtPolys) {
      const c = poly.centroid;
      this.centroids.set(id, c ? [c.longitude ?? c.x ?? 0, c.latitude ?? c.y ?? 0] : [poly.extent!.center.longitude ?? 0, poly.extent!.center.latitude ?? 0]);
    }
    const outlets = this.meta.pumps.map((p) => [p.lon, p.lat]);
    const flow: GeoFeature[] = [];
    const riverFeatures: GeoFeature[] = [];
    for (const f of fc.features) {
      const p = f.properties || {};
      const pts = f.geometry.coordinates as number[][];
      if (p.cls === 3) { riverFeatures.push(f); continue; }
      const mid = pts[Math.floor(pts.length / 2)];
      const d = this.quickDistrict(mid[0], mid[1]);
      if (!d) continue;
      // nearest outlet: a pumping station within ~6 km, else the river
      let best: number[] | null = null, bd = Infinity;
      for (const o of outlets) { const dd = dist2(o, mid); if (dd < bd) { bd = dd; best = o; } }
      if (bd > 0.055 * 0.055) { best = null; bd = Infinity; }
      if (!best) for (const o of river) { const dd = dist2(o, mid); if (dd < bd) { bd = dd; best = o; } }
      const a = pts[0], b = pts[pts.length - 1];
      const toward = best && dist2(a, best) < dist2(b, best) ? [...pts].reverse() : pts;
      flow.push({ type: 'Feature', properties: { district: d, cls: p.cls }, geometry: { type: 'LineString', coordinates: toward } });
    }
    const blob = (feats: GeoFeature[]) => URL.createObjectURL(new Blob([JSON.stringify({ type: 'FeatureCollection', features: feats })], { type: 'application/json' }));
    const url = blob(flow);
    this.flowLines = new GeoJSONLayer({ url, outFields: ['district', 'cls'], visible: state.layers.flow, title: 'canal fill' });
    this.flowArrows = new GeoJSONLayer({ url, outFields: ['district', 'cls'], definitionExpression: 'cls = 2', visible: state.layers.flow, minScale: 90000, title: 'drain direction' });
    this.riverLine = new GeoJSONLayer({ url: blob(riverFeatures), visible: state.layers.flow, title: 'river level' });
    const idx = this.sim.map!.layers.indexOf(this.layers.canals);
    this.sim.map!.addMany([this.flowLines, this.flowArrows, this.riverLine], idx + 1);
    this.lastFlow = '';
    this.onCanalsReady?.();
  }
  onCanalsReady: (() => void) | null = null;

  /** District of a point, with a bounding-box check first (fast enough for thousands of lines). */
  private quickDistrict(lon: number, lat: number): number | null {
    for (const [id, poly] of this.districtPolys) {
      const e = poly.extent!;
      if (lon < e.xmin || lon > e.xmax || lat < e.ymin || lat > e.ymax) continue;
      if (poly.contains(new Point({ longitude: lon, latitude: lat }))) return id;
    }
    return null;
  }

  /** Colours canals by how full their district's canals are, and the river by its level against the walls. */
  renderFlow(r: RunResult | null, frame: number) {
    if (!this.flowLines) return;
    const f = r?.frames[Math.min(frame, (r?.frames.length || 1) - 1)];
    const key = `${r?.id ?? 0}/${f ? f.t : -1}/${state.layers.flow}/${state.layers.links}/${state.theme}`;
    if (key === this.lastFlow) return;
    this.lastFlow = key;
    if (state.layers.flow) {
      const colourOf = (fill: number) => (fill >= 0.95 ? [220, 38, 38] : fill >= 0.7 ? [234, 140, 20] : fill >= 0.4 ? [37, 99, 235] : [56, 189, 248]);
      const infos = [...this.districtPolys.keys()].map((id) => {
        const fill = f ? f.districtFill[id] || 0 : state.scenario.drainage.initialFill;
        const c = colourOf(fill);
        return { id, c, full: fill >= 0.95 };
      });
      const line = (c: number[], w: number, full: boolean) => ({ type: 'simple-line', color: [...c, 0.9], width: w, style: full ? 'short-dash' : 'solid' });
      this.flowLines.renderer = {
        type: 'unique-value', valueExpression: 'Text($feature.district) + "-" + Text($feature.cls)',
        defaultSymbol: line([56, 189, 248], 0.6, false),
        uniqueValueInfos: infos.flatMap((x) => [{ value: `${x.id}-2`, symbol: line(x.c, 1.8, x.full) }, { value: `${x.id}-1`, symbol: line(x.c, 0.8, x.full) }]),
      } as never;
      this.flowArrows!.renderer = {
        type: 'unique-value', field: 'district',
        defaultSymbol: { type: 'simple-line', color: [0, 0, 0, 0], width: 1.8, marker: { style: 'arrow', placement: 'end', color: [56, 189, 248, 1] } },
        uniqueValueInfos: infos.map((x) => ({ value: x.id, symbol: { type: 'simple-line', color: [0, 0, 0, 0], width: 1.8, marker: { style: 'arrow', placement: 'end', color: [...x.c, 1] } } })),
      } as never;
      const sc = r ? r.scenario : state.scenario;
      const rc = sc.river.stage >= sc.river.dikeCrest - 0.02 ? [220, 38, 38] : sc.river.stage >= sc.river.dikeCrest - 0.6 ? [234, 140, 20] : [37, 99, 235];
      this.riverLine!.renderer = { type: 'simple', symbol: { type: 'simple-line', color: [...rc, 0.85], width: 3.5 } } as never;
    }
    const L = this.layers.links as GraphicsLayer;
    L.removeAll();
    if (state.layers.links && f?.linkFlow) {
      const links = canalLinks(this.meta);
      // the 40 biggest flows of at least 0.5 m3/s
      const order = links.map((_, i) => i).filter((i) => Math.abs(f.linkFlow![i] || 0) >= 0.5).sort((a, b) => Math.abs(f.linkFlow![b]) - Math.abs(f.linkFlow![a])).slice(0, 40);
      for (const i of order) {
        const q = f.linkFlow[i] || 0;
        const [a, b] = q > 0 ? [links[i].a, links[i].b] : [links[i].b, links[i].a];
        const pa = this.centroids.get(a), pb = this.centroids.get(b);
        if (!pa || !pb) continue;
        // stop short of the centres so neighbouring arrows do not overlap
        const s0 = [pa[0] + (pb[0] - pa[0]) * 0.18, pa[1] + (pb[1] - pa[1]) * 0.18], s1 = [pa[0] + (pb[0] - pa[0]) * 0.82, pa[1] + (pb[1] - pa[1]) * 0.82];
        L.add(new Graphic({
          geometry: new Polyline({ paths: [[s0, s1]], spatialReference: WGS84 }),
          symbol: { type: 'simple-line', color: [13, 148, 136, 0.85], width: Math.min(3.5, 1 + Math.sqrt(Math.abs(q)) * 0.35), cap: 'round', marker: { style: 'arrow', placement: 'end', color: [13, 148, 136, 1] } } as never,
          attributes: { q },
        }));
      }
    }
  }

  /** Net canal water flowing into district d from its neighbours (m3/s, negative = out). */
  netExchange(f: FrameInfo, d: number): number | null {
    if (!f.linkFlow) return null;
    const links = canalLinks(this.meta);
    let net = 0;
    for (let i = 0; i < links.length; i++) {
      const q = f.linkFlow[i] || 0;
      if (links[i].b === d) net += q; else if (links[i].a === d) net -= q;
    }
    return net;
  }

  /** Where a pumping station takes water from and where it pumps it to. */
  pumpRoute(p: PumpMeta): PumpRoute {
    const th = getLang() === 'th';
    const here = [p.lon, p.lat];
    const km = (d2: number) => Math.sqrt(d2) * 108; // degrees to km at Bangkok's latitude (roughly)
    const dist = (d2: number) => (km(d2) < 1 ? `${Math.round(km(d2) * 1000)} m` : `${km(d2).toFixed(1)} km`);
    const cd = this.canalData;
    if (!cd) return { station: [p.lon, p.lat], to: null, toText: '…', fromText: '…' };
    // from: the nearest named canal (BMA's own description, when there is one, is shown separately)
    let from: { n: (typeof cd.named)[number]; d: number } | null = null;
    for (const n of cd.named) for (const q of n.pts) { const d = dist2(q, here); if (!from || d < from.d) from = { n, d }; }
    const fromText = from && km(from.d) < 2 ? `${th ? from.n.th : from.n.en} (${dist(from.d)})` : t('insp.canalNetwork');
    // to: the Chao Phraya if it is close, otherwise the next bigger canal downstream (the model sends it out of Bangkok)
    let rv: { q: number[]; d: number } | null = null;
    for (const q of cd.river) { const d = dist2(q, here); if (!rv || d < rv.d) rv = { q, d }; }
    if (rv && km(rv.d) < 3.5) return { station: [p.lon, p.lat], to: [rv.q[0], rv.q[1]], toText: `${t('insp.chaoPhraya')} (${dist(rv.d)})`, fromText };
    let big: { n: (typeof cd.named)[number]; q: number[]; d: number } | null = null;
    for (const n of cd.named) {
      if (n === from?.n || n.cls < 2) continue;
      for (const q of n.pts) { const d = dist2(q, here); if (!big || d < big.d) big = { n, q, d }; }
    }
    if (big) return { station: [p.lon, p.lat], to: [big.q[0], big.q[1]], toText: `${th ? big.n.th : big.n.en} (${dist(big.d)}) → ${t('insp.outOfCity')}`, fromText };
    return { station: [p.lon, p.lat], to: null, toText: t('insp.outOfCity'), fromText };
  }

  /** Draws (or clears) an arrow from a pumping station to where it pumps. */
  showPumpRoute(route: PumpRoute | null) {
    const L = this.layers.route as GraphicsLayer;
    L.removeAll();
    if (!route || !route.to) return;
    L.add(new Graphic({
      geometry: new Polyline({ paths: [[route.station, route.to]], spatialReference: WGS84 }),
      symbol: { type: 'simple-line', color: [190, 18, 60, 0.95], width: 3, style: 'solid', cap: 'round', marker: { style: 'arrow', placement: 'end', color: [190, 18, 60, 1] } } as never,
    }));
    L.add(new Graphic({ geometry: new Point({ longitude: route.to[0], latitude: route.to[1] }), symbol: { type: 'simple-marker', style: 'circle', size: 9, color: [255, 255, 255, 1], outline: { color: [190, 18, 60, 1], width: 2.5 } } as never }));
  }

  /** Engine view: outline of the detailed level's area. */
  renderLevelBoxes(r: RunResult | null) {
    const L = this.layers.levelBox as GraphicsLayer;
    L.removeAll();
    if (!r || r.levels.length < 2) return;
    const g = r.levels[1], F = this.meta.fine;
    const w = (g.nx * g.factor) / (g.sub || 1), hh = (g.ny * g.factor) / (g.sub || 1);
    const x0 = F.lon0 + g.fx0 * F.cell, x1 = F.lon0 + (g.fx0 + w) * F.cell, y0 = F.lat1 - g.fy0 * F.cell, y1 = F.lat1 - (g.fy0 + hh) * F.cell;
    L.add(new Graphic({ geometry: new Polygon({ rings: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]], spatialReference: WGS84 }), symbol: { type: 'simple-fill', color: [0, 0, 0, 0], outline: { color: [192, 38, 211, 0.9], width: 2, style: 'dash' } } as never }));
  }

  // ---------------------------------------------------------------- rain zones, selection, infrastructure
  /** When results are on screen the zones are drawn as outlines only so the water colours stay clear. */
  zonesOutlineOnly = false;
  /** zones that need the outline of several districts, while the code for that is not loaded */
  private zonesWaiting: { zones: RainZoneDef[]; highlight?: string | null } | null = null;
  private unionLoading = false;
  private loadUnion() {
    if (this.unionLoading || unionOperator) return;
    this.unionLoading = true;
    import('@arcgis/core/geometry/operators/unionOperator.js').then((m) => {
      unionOperator = m;
      const w = this.zonesWaiting;
      if (w) this.renderZones(w.zones, w.highlight);
    }).catch((err) => console.warn('Zone outlines not loaded:', err)).finally(() => { this.unionLoading = false; });
  }

  renderZones(zones: RainZoneDef[], highlight?: string | null) {
    const layer = this.layers.zones as GraphicsLayer;
    layer.removeAll();
    this.zonesWaiting = !unionOperator && zones.some((z) => z.kind === 'city' || z.kind === 'districts') ? { zones, highlight } : null;
    if (this.zonesWaiting && layer.visible) this.loadUnion();
    const fillA = this.zonesOutlineOnly ? 0 : 1;
    for (const z of zones) {
      const col = hexToRgb(z.color);
      const strong = z.id === highlight;
      const sym = { type: 'simple-fill', color: [...col, (strong ? 0.28 : 0.14) * fillA], outline: { color: [...col, 0.95], width: strong ? 2.5 : 1.5, style: z.kind === 'city' ? 'dash' : 'solid' } };
      const polys: Polygon[] = [];
      if (!unionOperator && (z.kind === 'city' || z.kind === 'districts')) continue; // drawn when the code arrives
      if (z.kind === 'city') {
        if (!this.cityOutline) this.cityOutline = cityOutline([...this.districtPolys.values()]);
        if (this.cityOutline) polys.push(this.cityOutline);
      }
      else if (z.kind === 'districts') {
        // one outline around the zone's districts instead of every shared border
        const key = [...(z.districts || [])].sort((a, b) => a - b).join(',');
        let outline = this.zoneOutlines.get(key);
        if (outline === undefined) {
          const parts = (z.districts || []).map((d) => this.districtPolys.get(d)).filter(Boolean) as Polygon[];
          outline = parts.length ? cityOutline(parts, 0.2) : null;
          this.zoneOutlines.set(key, outline);
        }
        if (outline) polys.push(outline);
      }
      else if (z.rings) polys.push(new Polygon({ rings: clockwise(z.rings), spatialReference: WGS84 }));
      for (const p of polys) layer.add(new Graphic({ geometry: p, symbol: sym as never, attributes: { zoneId: z.id } }));
    }
  }

  renderSelection(ids: number[], color = [234, 88, 12]) {
    const layer = this.layers.selection as GraphicsLayer;
    layer.removeAll();
    for (const id of ids) {
      const p = this.districtPolys.get(id);
      if (p) layer.add(new Graphic({ geometry: p, symbol: { type: 'simple-fill', color: [...color, 0.05], outline: { color: [...color, 1], width: 2.5 } } as never }));
    }
  }

  renderInfra() {
    const layer = this.layers.infra as GraphicsLayer;
    layer.removeAll();
    const s = state.scenario;
    for (const tn of TUNNELS) {
      const on = s.tunnelOverrides[tn.id] ?? s.drainage.tunnelsOn;
      layer.add(new Graphic({
        geometry: new Polyline({ paths: [tn.path], spatialReference: WGS84 }),
        symbol: { type: 'simple-line', color: on ? [13, 148, 136, 0.95] : [148, 163, 184, 0.8], width: 4, style: on ? 'solid' : 'short-dash', cap: 'round' } as never,
        attributes: { tunnelId: tn.id },
      }));
    }
    for (const g of this.meta.gates) {
      layer.add(new Graphic({
        geometry: new Point({ longitude: g.lon, latitude: g.lat }),
        symbol: { type: 'simple-marker', style: 'square', size: 6, color: [100, 116, 139, 0.9], outline: { color: [255, 255, 255, 0.9], width: 0.6 } } as never,
        attributes: { gate: 1, kind: g.kind, name: g.name, nameEn: g.nameEn },
      }));
    }
    for (const p of this.meta.pumps) {
      const pct = s.pumpOverrides[p.id] ?? 1;
      const color = pct >= 1 ? [22, 163, 74] : pct > 0 ? [234, 179, 8] : [220, 38, 38];
      const size = p.cap ? Math.min(16, 8 + Math.sqrt(p.cap) * 1.2) : 9;
      layer.add(new Graphic({
        geometry: new Point({ longitude: p.lon, latitude: p.lat }),
        symbol: { type: 'simple-marker', style: 'circle', size, color: [...color, 0.95], outline: { color: [255, 255, 255, 1], width: 1.5 } } as never,
        attributes: { pumpId: p.id },
      }));
    }
  }

  // ---------------------------------------------------------------- real event (left map)
  renderReal(hours: number) {
    const day = eventDayAt(hours);
    // same picture on the left map (side by side) and on the simulation map (swipe)
    const targets: [GraphicsLayer, GraphicsLayer][] = [
      [this.realLayers.severity as GraphicsLayer, this.realLayers.roads as GraphicsLayer],
      [this.swipeSeverity, this.swipeRoads],
    ];
    for (const [sev, roads] of targets) {
      sev.removeAll();
      roads.removeAll();
      for (const [id, poly] of this.districtPolys) {
        const level = day.severity[id] || 0;
        if (!level) continue;
        sev.add(new Graphic({ geometry: poly, symbol: { type: 'simple-fill', color: SEVERITY_COLORS[level], outline: { color: [255, 255, 255, 0.5], width: 0.5 } } as never }));
      }
      sev.opacity = 0.72;
      if (hours >= 39) {
        for (const r of EVENT_ROADS) {
          roads.add(new Graphic({
            geometry: new Polyline({ paths: [r.path], spatialReference: WGS84 }),
            symbol: { type: 'simple-line', color: [190, 18, 60, 0.95], width: 3.5, style: 'short-dot', cap: 'round' } as never,
            attributes: { name: pick(r) },
          }));
        }
      }
    }
    return day;
  }

  // ---------------------------------------------------------------- swipe comparison
  /** Real event on the left of a draggable divider, simulated water on the right, on one map. */
  /** Terrain mode with the view set to Off: the one map shows the height of the ground only. */
  private terrainOnly = false;
  /** Thailand mode: the country model's water instead of Bangkok's */
  country!: CountryLayer;
  private countryOn = false;
  setCountry(on: boolean) {
    if (on === this.countryOn) return;
    this.countryOn = on;
    this.country.setOn(on);
    if (!this.swipe && !this.terrainOnly) { this.flood.visible = !on; (this.layers.districtsFill as GraphicsLayer).visible = !on; }
  }
  setTerrainOnly(on: boolean) {
    this.terrainOnly = on;
    if (on) this.swipeTerrain.setOn(true);
    else if (!(this.swipe && this.swipeWithTerrain)) this.swipeTerrain.setOn(false);
    if (!this.swipe) { this.flood.visible = !on; (this.layers.districtsFill as GraphicsLayer).visible = !on; }
  }

  /** Whether terrain is on screen (left map of Split, left of the Swipe line, or the whole map), and which layer shows it. */
  get terrainShown() { return this.leftTerrain || (!!this.swipe && this.swipeWithTerrain) || this.terrainOnly; }
  get activeTerrain() { return (this.swipe && this.swipeWithTerrain) || this.terrainOnly ? this.swipeTerrain : this.terrain; }
  /** Whether a click on the simulation map (x in pixels) landed on terrain rather than on the simulation. */
  terrainAt(x: number) { return this.terrainOnly || (!!this.swipe && this.swipeWithTerrain && x < (this.sim.width * this.swipePosition) / 100); }
  /** Monitoring stations also go on the left map when it shows terrain. */
  refreshMirrors() { this.extra.setMirror(this.leftTerrain ? this.real : null); }

  /** Swipe view; left of the line shows the real event, or the height of the ground when `terrain`. */
  setSwipe(on: boolean, terrain = false) {
    if (on && !SwipeWidget) {
      // the first time: fetch the divider, then ask for the current view again
      if (!this.swipeLoading) {
        this.swipeLoading = true;
        import('@arcgis/core/widgets/Swipe.js').then((m) => { SwipeWidget = m.default; this.onSwipeReady?.(); })
          .catch((err) => console.warn('Swipe not loaded:', err)).finally(() => { this.swipeLoading = false; });
      }
      return;
    }
    const leading = () => (terrain ? [this.swipeTerrain.layer, this.swipeTerrain.labels] : [this.swipeSeverity, this.swipeRoads]);
    if (on) {
      this.swipeSeverity.visible = !terrain;
      this.swipeRoads.visible = !terrain;
      this.swipeTerrain.setOn(terrain);
    }
    if (on && this.swipe && terrain !== this.swipeWithTerrain) {
      this.swipeWithTerrain = terrain;
      this.swipe.leadingLayers.removeAll();
      this.swipe.leadingLayers.addMany(leading());
      this.onSwipeMove?.(this.swipePosition);
    }
    if (on && !this.swipe) {
      this.swipeWithTerrain = terrain;
      this.swipe = new SwipeWidget!({
        view: this.sim,
        leadingLayers: leading(),
        trailingLayers: [this.flood, this.layers.districtsFill as GraphicsLayer],
        direction: 'horizontal',
        position: this.swipePosition,
      });
      this.sim.ui.add(this.swipe);
      this.swipeWatch = reactiveUtils.watch(() => this.swipe?.position, (p) => {
        if (typeof p === 'number') { this.swipePosition = p; this.onSwipeMove?.(p); }
      });
      this.onSwipeMove?.(this.swipePosition);
    } else if (!on && this.swipe) {
      this.swipeWatch?.remove();
      this.swipeWatch = null;
      this.sim.ui.remove(this.swipe);
      this.swipe.destroy();
      this.swipe = null;
      this.swipeSeverity.visible = false;
      this.swipeRoads.visible = false;
      this.swipeTerrain.setOn(false);
      this.swipeWithTerrain = false;
      // the widget hides trailing layers on one side; make sure they show everywhere again
      this.flood.visible = true;
      (this.layers.districtsFill as GraphicsLayer).visible = true;
    }
  }
  swipePosition = 50;
  private swipeLoading = false;
  /** called once, when the swipe divider's code has arrived */
  onSwipeReady: (() => void) | null = null;

  // ---------------------------------------------------------------- drawing
  private sketchResolve: ((rings: number[][][] | null) => void) | null = null;
  private async setupSketch(): Promise<SketchViewModel> {
    if (this.sketch) return this.sketch;
    const { default: Sketch } = await import('@arcgis/core/widgets/Sketch/SketchViewModel.js');
    if (this.sketch) return this.sketch;
    const sketch = new Sketch({
      view: this.sim,
      layer: this.layers.sketch as GraphicsLayer,
      polygonSymbol: { type: 'simple-fill', color: [59, 130, 246, 0.2], outline: { color: [59, 130, 246, 1], width: 2 } },
      defaultCreateOptions: { mode: 'click' },
    });
    sketch.on('create', (e) => {
      if (e.state === 'complete' && e.graphic?.geometry) {
        const g = webMercatorUtils.webMercatorToGeographic(e.graphic.geometry) as Polygon;
        (this.layers.sketch as GraphicsLayer).removeAll();
        const r = this.sketchResolve; this.sketchResolve = null;
        r?.(g.rings.map((ring) => ring.map((p) => [p[0], p[1]])));
      } else if (e.state === 'cancel') {
        const r = this.sketchResolve; this.sketchResolve = null;
        r?.(null);
      }
    });
    this.sketch = sketch;
    return sketch;
  }

  draw(shape: 'polygon' | 'circle'): Promise<number[][][] | null> {
    this.cancelDraw();
    return new Promise((resolve) => {
      this.sketchResolve = resolve;
      this.setupSketch().then(
        // cancelled or started again while the drawing tool was loading: leave it
        (sk) => { if (this.sketchResolve === resolve) sk.create(shape, shape === 'circle' ? { mode: 'freehand' } : { mode: 'click' }); },
        (err) => { console.warn('Drawing tool not loaded:', err); if (this.sketchResolve === resolve) this.sketchResolve = null; resolve(null); },
      );
    });
  }

  cancelDraw() {
    if (this.sketchResolve) { this.sketch?.cancel(); const r = this.sketchResolve; this.sketchResolve = null; r?.(null); }
  }

  // ---------------------------------------------------------------- clicks
  private async handleClick(e: ClickEvent) {
    if (this.sketchResolve) return;
    const mp = e.mapPoint;
    if (!mp) return;
    const hit: MapHit = { lon: mp.longitude ?? 0, lat: mp.latitude ?? 0, district: null, screen: { x: e.x, y: e.y }, pin: !!e.native?.shiftKey };
    try {
      const res = await this.sim.hitTest(e, { include: [this.layers.infra, this.layers.risk, ...this.extra.hittable(), this.layers.districts] as never });
      for (const r of res.results) {
        if (r.type !== 'graphic') continue;
        const a = r.graphic.attributes || {};
        if (r.graphic.layer === this.layers.districts) { if (a.id && !hit.district) hit.district = a.id; continue; }
        // the top-most thing under the click wins
        if (hit.pumpId || hit.tunnelId || hit.gate || hit.risk || hit.card) continue;
        if (a.pumpId) hit.pumpId = a.pumpId;
        else if (a.tunnelId) hit.tunnelId = a.tunnelId;
        else if (a.gate) hit.gate = a;
        else if (r.graphic.layer === this.layers.risk) hit.risk = a;
        else { const c = await this.extra.cardFor(r.graphic, hit.lon, hit.lat).catch(() => null); if (c) hit.card = c; }
      }
    } catch { /* hit test can fail while layers load */ }
    if (!hit.district) hit.district = this.districtAt(hit.lon, hit.lat);
    this.clickHandler?.(hit);
  }

  private hoverBusy = false;
  private async handleHover(e: { x: number; y: number }) {
    if (this.hoverBusy) return;
    this.hoverBusy = true;
    try {
      const res = await this.sim.hitTest(e, { include: [this.layers.infra, this.layers.risk, ...this.extra.hittable()] as never });
      (this.sim.container as HTMLElement).style.cursor = res.results.length ? 'pointer' : '';
    } catch { /* ignore */ } finally { this.hoverBusy = false; }
  }

  districtAt(lon: number, lat: number): number | null {
    for (const [id, poly] of this.districtPolys) if (poly.contains(new Point({ longitude: lon, latitude: lat }))) return id;
    return null;
  }

  /** whether the left map shows the height of the ground (Terrain mode, or Split with Terrain picked) */
  leftTerrain = false;
  /** The left map shows the height of the ground instead of the real event. */
  setLeftTerrain(on: boolean) {
    if (on === this.leftTerrain) return;
    this.leftTerrain = on;
    this.terrain.setOn(on);
    (this.realLayers.severity as GraphicsLayer).visible = !on;
    (this.realLayers.roads as GraphicsLayer).visible = !on;
  }

  /** Move both maps (the left one follows the right one). */
  goBoth(target: Parameters<MapView['goTo']>[0]) {
    this.sim.goTo(target).then(() => this.syncFromSim()).catch(() => {});
  }

  private async handleRealClick(e: ClickEvent) {
    if (!this.leftTerrain || !e.mapPoint) return;
    const lon = e.mapPoint.longitude ?? 0, lat = e.mapPoint.latitude ?? 0;
    const hit: MapHit = { side: 'left', lon, lat, district: this.districtAt(lon, lat), screen: { x: e.x, y: e.y }, pin: !!e.native?.shiftKey };
    // a monitoring station under the click opens its own card
    const mirrors = this.extra.mirrorHittable();
    if (mirrors.length) {
      try {
        const res = await this.real.hitTest(e, { include: mirrors as never });
        const r = res.results.find((x) => x.type === 'graphic');
        if (r && r.type === 'graphic') { const c = await this.extra.cardFor(r.graphic, lon, lat).catch(() => null); if (c) hit.card = c; }
      } catch { /* hit test can fail while layers load */ }
    }
    this.clickHandler?.(hit);
  }

  /** Bangkok (the simulated area) or the whole of Thailand. */
  zoomTo(where: 'bangkok' | 'thailand') {
    const target = where === 'thailand' ? new Extent({ xmin: 97.3, ymin: 5.6, xmax: 105.7, ymax: 20.5, spatialReference: WGS84 }) : { center: [100.6, 13.76], zoom: 11 };
    this.sim.goTo(target).then(() => this.syncFromSim()).catch(() => {});
  }

  zoomToDistricts(ids: number[]) {
    const polys = ids.map((i) => this.districtPolys.get(i)).filter(Boolean) as Polygon[];
    if (!polys.length) return;
    let ext = polys[0].extent!.clone();
    for (const p of polys.slice(1)) ext = ext.union(p.extent!);
    this.sim.goTo(ext.expand(1.4)).then(() => this.syncFromSim()).catch(() => {});
  }

}

/** Outline of a group of districts (all of Bangkok by default). The district polygons are
 *  simplified separately, so their union has many tiny slivers and holes along shared borders;
 *  keep only rings bigger than `minKm2`. */
function cityOutline(polys: Polygon[], minKm2 = 2): Polygon | null {
  const u = unionOperator!.unionExecuteMany(polys) as Polygon | null;
  if (!u) return null;
  const km2 = (ring: number[][]) => {
    let a = 0;
    for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    return Math.abs(a / 2) * 111.32 * 108.1; // degrees squared to km2 at Bangkok's latitude
  };
  const rings = u.rings.filter((r) => km2(r) > minKm2);
  return rings.length ? new Polygon({ rings, spatialReference: WGS84 }) : u;
}

/** ArcGIS wants outer rings clockwise; GeoJSON stores them counter-clockwise. */
function clockwise(rings: number[][][]) {
  return rings.map((r, k) => {
    let a = 0;
    for (let i = 0; i < r.length - 1; i++) a += (r[i + 1][0] - r[i][0]) * (r[i + 1][1] + r[i][1]);
    const isCw = a > 0;
    return (k === 0) === isCw ? r : [...r].reverse();
  });
}

const dist2 = (a: number[], b: number[]) => { const dx = (a[0] - b[0]) * 0.972, dy = a[1] - b[1]; return dx * dx + dy * dy; };

function hexToRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

export { t };
