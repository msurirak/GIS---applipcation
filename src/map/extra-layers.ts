// Extra layers on the simulation map: official BMA drainage data (pumping stations, gates, ponds, tunnels,
// pipes, canals, gauges, weak points, Traffy flood reports) and Thailand-wide data (ThaiWater water levels
// and rain, OpenStreetMap rivers and pumping stations). Each layer loads the first time it is switched on.
import MapView from '@arcgis/core/views/MapView.js';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import GroupLayer from '@arcgis/core/layers/GroupLayer.js';
import Graphic from '@arcgis/core/Graphic.js';
import Point from '@arcgis/core/geometry/Point.js';
import Polyline from '@arcgis/core/geometry/Polyline.js';
import type Polygon from '@arcgis/core/geometry/Polygon.js';

import { pick, getLang } from '../i18n.ts';
import { fmt } from '../ctx.ts';
import type { GridMeta } from '../sim/scenario.ts';
import { BMA_DRAIN, BMA_GI, BMA_KAMLING, BMA_MONITOR, BMA_TRAFFY, OSM_WATERWAYS, PAGE } from '../data/sources.ts';
import { arcQuery, arcStats, cached, getJSON, kmBetween, loadRain24h, loadThaiPumps, loadWaterLevels, type ArcFeature, type RainStation, type ThPumpProps, type WaterLevelStation } from '../data/live.ts';
import { rainClass } from '../data/rain-pattern.ts';

const L = (en: string, th: string) => pick({ en, th });
const WGS84 = { wkid: 4326 };

export type ExtraKey = 'bmaPumps' | 'bmaGates' | 'bmaPonds' | 'bmaTunnels' | 'bmaPipes' | 'bmaCanals' | 'bmaGauges' | 'bmaWeak' | 'traffy' | 'pastFlood'
  | 'twLevels' | 'twRain' | 'osmRivers' | 'thPumps';
/** The monitoring-station layers (live water level and rain), which Terrain mode can show. */
export const MONITOR_KEYS: ExtraKey[] = ['twLevels', 'twRain', 'bmaGauges'];

export const EXTRA_GROUPS: { en: string; th: string; items: { key: ExtraKey; en: string; th: string }[] }[] = [
  {
    en: 'Bangkok · official BMA data', th: 'กรุงเทพฯ · ข้อมูลทางการ กทม.', items: [
      { key: 'bmaPumps', en: 'Pumping stations (capacity)', th: 'สถานีสูบน้ำ (อัตราสูบ)' },
      { key: 'bmaGates', en: 'Floodgates (BMA, RID)', th: 'ประตูระบายน้ำ (กทม., ชป.)' },
      { key: 'bmaPonds', en: 'Retention ponds, monkey cheeks, tanks', th: 'บึงรับน้ำ แก้มลิง บ่อหน่วงน้ำ' },
      { key: 'bmaTunnels', en: 'Drainage tunnels, flood walls', th: 'อุโมงค์ระบายน้ำ แนวคันกั้นน้ำ' },
      { key: 'bmaCanals', en: 'Canals (BMA register)', th: 'คลอง (ทะเบียน กทม.)' },
      { key: 'bmaPipes', en: 'Drain pipes (zoom in)', th: 'ท่อระบายน้ำ (ซูมเข้า)' },
      { key: 'bmaGauges', en: 'Rain, canal and road-flood gauges', th: 'สถานีวัดฝน ระดับน้ำคลอง น้ำท่วมถนน' },
      { key: 'bmaWeak', en: 'Flood weak points', th: 'จุดอ่อนน้ำท่วม' },
      { key: 'traffy', en: 'Flood reports since 25 Sep 2026 (Traffy)', th: 'แจ้งน้ำท่วมตั้งแต่ 25 ก.ย. 69 (Traffy)' },
      { key: 'pastFlood', en: 'Districts by flood reports per km²', th: 'เขตตามจำนวนแจ้งน้ำท่วมต่อ ตร.กม.' },
    ],
  },
  {
    en: 'Thailand · live and open data', th: 'ทั่วประเทศ · ข้อมูลสดและข้อมูลเปิด', items: [
      { key: 'thPumps', en: 'All pumping stations in Thailand (open data)', th: 'สถานีสูบน้ำทั่วประเทศ (ข้อมูลเปิด)' },
      { key: 'twLevels', en: 'River and canal water levels (live)', th: 'ระดับน้ำแม่น้ำ/คลอง (สด)' },
      { key: 'twRain', en: 'Rain, last 24 h (live)', th: 'ฝน 24 ชม. ล่าสุด (สด)' },
      { key: 'osmRivers', en: 'Rivers and canals (OpenStreetMap)', th: 'แม่น้ำและคลอง (OpenStreetMap)' },
    ],
  },
];

export type Tag = 'observed' | 'derived' | 'model';
export interface CardRow { k: string; v: string; tag?: Tag }
export interface InfoCard {
  title: string; kind: string; rows: CardRow[]; source: string; lon: number; lat: number;
  /** every field as the source gives it, shown folded away */
  more?: CardRow[];
  link?: { href: string; text: string }; note?: string; action?: { label: string; run: () => void };
}
export interface LayerStatus { state: 'loading' | 'ok' | 'error'; text?: string }

/** What the district card shows about past flooding and drainage (all observed counts or simple derived figures). */
export interface DistrictEvidence {
  traffy: number; risk: number; weak: number; pipeKm: number; pipeDia: number | null; pumpCap: number; pumps: number; pondM3: number;
}

interface PumpRec { name: string; agency: 'BMA' | 'RID'; type: string; cap: number | null; capText: string; group: string; area: string; stream: string; project: string; srcs: string[]; lon: number; lat: number }
interface GateRec { name: string; agency: 'BMA' | 'RID'; type: string; size: string; place: string; cap: number | null; src: string; lon: number; lat: number }
interface PondRec { name: string; type: 'monkey' | 'pond' | 'tank'; m3: number | null; serves: string; district: string; owner: string; extra: string; srcs: string[]; lon: number; lat: number }
interface LineRec { name: string; kind: 'tunnel' | 'wall' | 'weak'; rows: CardRow[]; lon: number; lat: number; src: string }
interface GaugeRec { code: string; name: string; khet: string; kind: 'rain' | 'flow' | 'road' | 'canal'; lon: number; lat: number }

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const n = (v: unknown) => { const x = typeof v === 'number' ? v : parseFloat(s(v).replace(/,/g, '')); return Number.isFinite(x) ? x : null; };
const normName = (x: string) => x.replace(/\s+|\(.*?\)|สถานีสูบน้ำ|บ่อสูบน้ำ|ประตูระบายน้ำ|ปตร\.?|สน\.?/g, '').toLowerCase();
const geoXY = (g?: ArcFeature['geometry']): [number, number] | null => {
  if (!g) return null;
  if (typeof g.x === 'number' && typeof g.y === 'number') return [g.x, g.y];
  const p = g.paths?.[0] || g.rings?.[0];
  if (p?.length) { const m = p[Math.floor(p.length / 2)]; return [m[0], m[1]]; }
  return null;
};

/** ThaiWater colours for how full a river is (share of bank height). */
export function levelColor(pct: number | null): [number, number, number] {
  if (pct === null) return [148, 163, 184];
  if (pct > 100) return [220, 38, 38];
  if (pct > 70) return [37, 99, 235];
  if (pct > 30) return [22, 163, 74];
  if (pct > 10) return [234, 179, 8];
  return [127, 29, 29];
}
export function levelText(pct: number | null) {
  if (pct === null) return L('No bank level', 'ไม่มีระดับตลิ่ง');
  if (pct > 100) return L('Over the banks', 'ล้นตลิ่ง');
  if (pct > 70) return L('High', 'น้ำมาก');
  if (pct > 30) return L('Normal', 'น้ำปกติ');
  if (pct > 10) return L('Low', 'น้ำน้อย');
  return L('Very low', 'น้ำน้อยวิกฤต');
}
export function levelEffect(pct: number | null) {
  if (pct === null) return '';
  if (pct > 100) return L('Water is above the bank here, so it spills onto low land nearby and drains that empty into it cannot get water out.', 'น้ำสูงกว่าตลิ่ง จึงล้นเข้าพื้นที่ต่ำใกล้เคียง และท่อ/คลองที่ระบายลงมาที่นี่ระบายไม่ได้');
  if (pct > 70) return L('Little room left: canals and pumps that empty into this river drain slower, and gates may have to stay shut.', 'เหลือพื้นที่รับน้ำน้อย คลองและเครื่องสูบที่ระบายลงที่นี่ระบายได้ช้าลง และอาจต้องปิดประตูระบายน้ำ');
  if (pct > 30) return L('Normal: there is room to take drainage water.', 'ปกติ ยังรับน้ำที่ระบายมาได้');
  return L('Low: plenty of room to take drainage water.', 'น้ำน้อย รับน้ำที่ระบายมาได้มาก');
}

/** Pumping-station types used by the nationwide layer. */
export const PUMP_KINDS: Record<string, { en: string; th: string; color: [number, number, number] }> = {
  drainage: { en: 'Flood drainage pumping station', th: 'สถานีสูบน้ำระบายน้ำท่วม', color: [2, 132, 199] },
  irrigation: { en: 'Electric irrigation pumping station', th: 'สถานีสูบน้ำด้วยไฟฟ้า (ชลประทาน)', color: [22, 163, 74] },
  gate: { en: 'Floodgate with pumps', th: 'ประตูระบายน้ำและสถานีสูบน้ำ', color: [124, 58, 237] },
  mixed: { en: 'RID pumping station (irrigation and drainage)', th: 'สถานีสูบน้ำ กรมชลประทาน (ส่งน้ำและระบายน้ำ)', color: [192, 38, 211] },
  mobile: { en: 'Mobile pump point', th: 'จุดติดตั้งเครื่องสูบน้ำ', color: [234, 88, 12] },
  water: { en: 'Water-supply pumping station', th: 'สถานีสูบน้ำประปา', color: [100, 116, 139] },
  wastewater: { en: 'Wastewater pumping station', th: 'สถานีสูบน้ำเสีย', color: [120, 53, 15] },
  other: { en: 'Pumping station (use not stated)', th: 'สถานีสูบน้ำ (ไม่ระบุการใช้งาน)', color: [71, 85, 105] },
};
const NOTE_TH: Record<string, string> = {
  'coordinates in the source did not match its subdistrict, so the subdistrict centre is used': 'พิกัดในแหล่งข้อมูลไม่ตรงกับตำบลที่ระบุ จึงใช้กลางตำบลแทน',
  'coordinates in the source were outside Thailand': 'พิกัดในแหล่งข้อมูลอยู่นอกประเทศไทย',
};
const LOC_TEXT: Record<string, { en: string; th: string }> = {
  exact: { en: 'Exact, from the source', th: 'ตำแหน่งจริงจากแหล่งข้อมูล' },
  tambon: { en: 'Subdistrict centre (no coordinates in the source)', th: 'กลางตำบล (แหล่งข้อมูลไม่มีพิกัด)' },
  amphoe: { en: 'District centre (no coordinates in the source)', th: 'กลางอำเภอ (แหล่งข้อมูลไม่มีพิกัด)' },
  province: { en: 'Province centre (the source gives no place)', th: 'กลางจังหวัด (แหล่งข้อมูลไม่ระบุที่ตั้ง)' },
};

export class ExtraLayers {
  layers = new Map<ExtraKey, GraphicsLayer | FeatureLayer | GroupLayer>();
  status = new Map<ExtraKey, LayerStatus>();
  onStatus: (() => void) | null = null;
  /** Called when someone picks "use this river level" on a Chao Phraya station. */
  onUseRiver: ((stage: number, label: string) => void) | null = null;
  private recs = new Map<ExtraKey, unknown[]>();
  private leaves = new Map<FeatureLayer, ExtraKey>();

  constructor(
    private view: MapView,
    private meta: GridMeta,
    private host: { districtPolys: Map<number, Polygon>; districtAt(lon: number, lat: number): number | null; insertIndex(kind: 'area' | 'other'): number },
  ) {}

  // ---------------------------------------------------------------- visibility
  isOn(key: ExtraKey) { return !!this.layers.get(key)?.visible; }

  /** Copies of the monitoring-station layers on a second map (the left map when it shows terrain). */
  private mirrors = new Map<ExtraKey, GraphicsLayer>();
  setMirror(view: MapView | null) {
    for (const key of MONITOR_KEYS) {
      const src = this.layers.get(key);
      const want = !!view && src instanceof GraphicsLayer && src.visible;
      let m = this.mirrors.get(key);
      if (!want) { if (m) m.visible = false; continue; }
      if (!m) {
        const copy = new GraphicsLayer({ title: `${key} (copy)` });
        const source = src as GraphicsLayer;
        let timer = 0;
        const sync = () => { clearTimeout(timer); timer = window.setTimeout(() => { copy.removeAll(); copy.addMany(source.graphics.toArray().map((g) => g.clone())); }, 150); };
        source.graphics.on('change', sync);
        sync();
        view!.map!.add(copy);
        this.mirrors.set(key, copy);
        m = copy;
      }
      m.visible = true;
    }
  }
  mirrorHittable() { return [...this.mirrors.values()].filter((m) => m.visible); }

  setVisible(key: ExtraKey, on: boolean) {
    let l = this.layers.get(key);
    if (!on) { if (l) l.visible = false; return; }
    if (!l) {
      l = this.create(key);
      this.layers.set(key, l);
      this.view.map!.add(l, this.host.insertIndex(key === 'pastFlood' ? 'area' : 'other'));
    }
    l.visible = true;
  }

  /** Layers the map should hit-test on click. */
  hittable() {
    const out: (GraphicsLayer | FeatureLayer)[] = [];
    for (const l of this.layers.values()) {
      if (!l.visible) continue;
      if (l instanceof GroupLayer) l.layers.forEach((c) => { if (c.visible) out.push(c as FeatureLayer); });
      else if (!(l instanceof FeatureLayer && this.leaves.get(l) === 'traffy')) out.push(l);
    }
    return out;
  }

  private setStatus(key: ExtraKey, st: LayerStatus) { this.status.set(key, st); this.onStatus?.(); }

  private create(key: ExtraKey): GraphicsLayer | FeatureLayer | GroupLayer {
    if (key === 'bmaPipes') return this.feature(key, this.pipesLayer());
    if (key === 'bmaCanals') return this.feature(key, this.canalsLayer());
    if (key === 'traffy') return this.feature(key, this.traffyLayer());
    if (key === 'osmRivers') {
      const rivers = this.osmLayer("waterway = 'river'", 0, [37, 99, 235, 0.8], 1.6);
      const canals = this.osmLayer("waterway = 'canal'", 400000, [14, 116, 144, 0.75], 1);
      const g = new GroupLayer({ title: 'osmRivers', layers: [canals, rivers] });
      this.leaves.set(rivers, key); this.leaves.set(canals, key);
      Promise.all([rivers.when(), canals.when()]).then(() => this.setStatus(key, { state: 'ok', text: L('loads as you move the map', 'โหลดตามพื้นที่ที่ดู') }), (e) => this.setStatus(key, { state: 'error', text: String(e?.message || e) }));
      this.setStatus(key, { state: 'loading' });
      return g;
    }
    const g = new GraphicsLayer({ title: key });
    this.setStatus(key, { state: 'loading' });
    const loaders: Record<string, (g: GraphicsLayer) => Promise<string>> = {
      bmaPumps: (x) => this.drawPumps(x), bmaGates: (x) => this.drawGates(x), bmaPonds: (x) => this.drawPonds(x), bmaTunnels: (x) => this.drawTunnels(x),
      bmaGauges: (x) => this.drawGauges(x), bmaWeak: (x) => this.drawWeak(x), pastFlood: (x) => this.drawPastFlood(x),
      twLevels: (x) => this.drawLevels(x), twRain: (x) => this.drawRain(x), thPumps: (x) => this.drawThPumps(x),
    };
    loaders[key](g).then((text) => this.setStatus(key, { state: 'ok', text }), (e) => this.setStatus(key, { state: 'error', text: String((e as Error)?.message || e) }));
    return g;
  }

  private feature(key: ExtraKey, l: FeatureLayer) {
    this.leaves.set(l, key);
    this.setStatus(key, { state: 'loading' });
    l.when(() => this.setStatus(key, { state: 'ok', text: key === 'bmaPipes' ? L('shown when zoomed in', 'แสดงเมื่อซูมเข้า') : undefined }), (e: Error) => this.setStatus(key, { state: 'error', text: e?.message || 'error' }));
    return l;
  }

  // ---------------------------------------------------------------- BMA: pumping stations
  /** BMA (water-control buildings and the GI pumping-station layer) and RID pumping stations, merged. */
  pumpRecords(): Promise<PumpRec[]> {
    return cached('bma-pumps', 3600e3, async () => {
      const [d7, gi, rid] = await Promise.allSettled([arcQuery(`${BMA_DRAIN}/7`), arcQuery(`${BMA_GI}/66`), arcQuery(`${BMA_DRAIN}/0`)]);
      const list: PumpRec[] = [];
      const add = (r: PumpRec) => {
        const dup = list.find((o) => o.agency === r.agency && ((normName(o.name) && normName(o.name) === normName(r.name)) || kmBetween([o.lon, o.lat], [r.lon, r.lat]) < 0.12));
        if (!dup) { list.push(r); return; }
        if (dup.cap === null && r.cap !== null) { dup.cap = r.cap; dup.capText = r.capText; }
        dup.area ||= r.area; dup.group ||= r.group; dup.srcs.push(...r.srcs);
      };
      if (d7.status === 'fulfilled') for (const f of d7.value) {
        const a = f.attributes, p = geoXY(f.geometry);
        if (!p || !/สูบ/.test(s(a['ชนิด']))) continue;
        const cap = n(a.POWER);
        add({ name: s(a['ชื่ออาคารบังคับน้ำ']), agency: 'BMA', type: s(a['ชนิด']), cap: cap && cap > 0 ? cap : null, capText: cap ? `${cap} m³/s` : '', group: s(a['กลุ่มงาน']), area: '', stream: '', project: '', srcs: ['BMA Drainage/7'], lon: p[0], lat: p[1] });
      }
      if (gi.status === 'fulfilled') for (const f of gi.value) {
        const a = f.attributes, p = geoXY(f.geometry);
        if (!p) continue;
        const txt = s(a.POWER), m = txt.match(/([\d.]+)\s*ลบ/);
        const cap = m ? parseFloat(m[1]) : null;
        add({ name: s(a.NAME), agency: 'BMA', type: s(a.TYPE) === '2' ? 'บ่อสูบน้ำ' : 'สถานีสูบน้ำ', cap, capText: txt, group: '', area: s(a['CPUDGITHEMATIC.PUMP.AREA']), stream: '', project: '', srcs: ['BMA GI/66'], lon: p[0], lat: p[1] });
      }
      if (rid.status === 'fulfilled') for (const f of rid.value) {
        const a = f.attributes, p = geoXY(f.geometry);
        if (!p) continue;
        add({ name: s(a.PUMP_NAME), agency: 'RID', type: s(a.PUMP_TYPE) === 'EP' ? 'สถานีสูบน้ำด้วยไฟฟ้า' : s(a.PUMP_TYPE), cap: null, capText: '', group: '', area: '', stream: s(a.STREAM), project: s(a.PRJ_NAME), srcs: ['BMA Drainage/0 (RID)'], lon: p[0], lat: p[1] });
      }
      if (!list.length) throw new Error(L('BMA GIS server did not answer', 'เซิร์ฟเวอร์ GIS กทม. ไม่ตอบ'));
      return list;
    });
  }

  private async drawPumps(g: GraphicsLayer) {
    const list = await this.pumpRecords();
    this.recs.set('bmaPumps', list);
    list.forEach((r, i) => {
      const size = r.cap ? Math.min(20, 6 + Math.sqrt(r.cap) * 2) : 6;
      const color = r.agency === 'RID' ? [124, 58, 237] : [5, 150, 105];
      g.add(new Graphic({
        geometry: new Point({ longitude: r.lon, latitude: r.lat }),
        symbol: { type: 'simple-marker', style: r.type.includes('บ่อ') ? 'square' : 'circle', size, color: r.cap ? [...color, 0.9] : [255, 255, 255, 0.95], outline: { color: [...color, 1], width: r.cap ? 1 : 1.6 } } as never,
        attributes: { xk: 'bmaPumps', xi: i },
      }));
    });
    const withCap = list.filter((r) => r.cap);
    const total = withCap.reduce((a, r) => a + (r.cap || 0), 0);
    return L(`${list.length} stations, ${withCap.length} with a rated capacity (${fmt(total)} m³/s)`, `${list.length} แห่ง มีอัตราสูบ ${withCap.length} แห่ง (${fmt(total)} ลบ.ม./วิ)`);
  }

  private pumpCard(r: PumpRec): InfoCard {
    const model = this.meta.pumps.map((p) => ({ p, d: kmBetween([p.lon, p.lat], [r.lon, r.lat]) })).sort((a, b) => a.d - b.d)[0];
    const rows: CardRow[] = [
      { k: L('Operator', 'หน่วยงาน'), v: r.agency === 'BMA' ? L('BMA Drainage and Sewerage Dept.', 'สำนักการระบายน้ำ กทม.') : L('Royal Irrigation Department', 'กรมชลประทาน') },
      { k: L('Type', 'ประเภท'), v: r.type || '–' },
      { k: L('Rated capacity', 'อัตราสูบที่ติดตั้ง'), v: r.cap ? `${fmt(r.cap, r.cap < 10 ? 2 : 1)} m³/s` : L('not published', 'ไม่มีข้อมูล'), tag: 'observed' },
    ];
    if (r.capText && !/^[\d.]+ m³\/s$/.test(r.capText)) rows.push({ k: L('BMA record', 'ข้อมูล กทม.'), v: r.capText, tag: 'observed' });
    if (r.group) rows.push({ k: L('System', 'กลุ่มงาน'), v: r.group });
    if (r.area) rows.push({ k: L('Area', 'พื้นที่'), v: r.area });
    if (r.stream) rows.push({ k: L('Waterway', 'ลำน้ำ'), v: r.stream });
    if (r.project) rows.push({ k: L('RID project', 'โครงการ ชป.'), v: r.project });
    rows.push({ k: L('Pumping right now', 'สูบอยู่ตอนนี้'), v: L('not published', 'ไม่มีข้อมูลเปิด') });
    if (model && model.d < 0.4) rows.push({ k: L('Nearest pump in the model', 'เครื่องสูบใกล้สุดในแบบจำลอง'), v: `${model.p.name || model.p.id}${model.p.cap ? ` · ${fmt(model.p.cap, 1)} m³/s` : ''}`, tag: 'model' });
    return {
      title: r.name || L('Pumping station', 'สถานีสูบน้ำ'), kind: 'pump', rows, lon: r.lon, lat: r.lat,
      source: `BMA GIS (${[...new Set(r.srcs)].join(', ')})`,
      note: L('Rated capacity is what the pumps are built for, not what they pump at a given moment.', 'อัตราสูบที่ติดตั้งคือความสามารถสูงสุดที่ออกแบบ ไม่ใช่ปริมาณที่สูบจริงในขณะนั้น'),
    };
  }

  // ---------------------------------------------------------------- BMA: gates
  private async drawGates(g: GraphicsLayer) {
    const [d1, d2, d7] = await Promise.allSettled([arcQuery(`${BMA_DRAIN}/1`), arcQuery(`${BMA_DRAIN}/2`), arcQuery(`${BMA_DRAIN}/7`)]);
    const list: GateRec[] = [];
    if (d1.status === 'fulfilled') for (const f of d1.value) {
      const a = f.attributes, p = geoXY(f.geometry);
      if (p) list.push({ name: s(a.NAME), agency: 'BMA', type: L('Floodgate', 'ประตูระบายน้ำ') + (n(a.NO_GATE) ? ` × ${n(a.NO_GATE)}` : ''), size: s(a.SIZE_), place: s(a.LOCATION), cap: null, src: 'BMA Drainage/1', lon: p[0], lat: p[1] });
    }
    if (d7.status === 'fulfilled') for (const f of d7.value) {
      const a = f.attributes, p = geoXY(f.geometry);
      if (!p || !/ประตู/.test(s(a['ชนิด']))) continue;
      const dup = list.find((o) => kmBetween([o.lon, o.lat], p) < 0.12);
      const cap = n(a.POWER);
      if (dup) { if (cap) dup.cap = cap; continue; }
      list.push({ name: s(a['ชื่ออาคารบังคับน้ำ']), agency: 'BMA', type: s(a['ชนิด']), size: '', place: s(a['กลุ่มงาน']), cap: cap || null, src: 'BMA Drainage/7', lon: p[0], lat: p[1] });
    }
    if (d2.status === 'fulfilled') for (const f of d2.value) {
      const a = f.attributes, p = geoXY(f.geometry);
      if (p) list.push({ name: s(a.NAME), agency: 'RID', type: s(a.TYPEFULL) || s(a.TYPE_), size: '', place: [s(a.SUBDISTRICT), s(a.DISTRICT), s(a.PROVINCE)].filter(Boolean).join(', '), cap: null, src: 'BMA Drainage/2 (RID)', lon: p[0], lat: p[1] });
    }
    if (!list.length) throw new Error(L('BMA GIS server did not answer', 'เซิร์ฟเวอร์ GIS กทม. ไม่ตอบ'));
    this.recs.set('bmaGates', list);
    list.forEach((r, i) => g.add(new Graphic({
      geometry: new Point({ longitude: r.lon, latitude: r.lat }),
      symbol: { type: 'simple-marker', style: 'square', size: 7, color: r.agency === 'RID' ? [146, 64, 14, 0.9] : [51, 65, 85, 0.9], outline: { color: [255, 255, 255, 0.9], width: 0.8 } } as never,
      attributes: { xk: 'bmaGates', xi: i },
    })));
    return L(`${list.length} gates`, `${list.length} แห่ง`);
  }

  private gateCard(r: GateRec): InfoCard {
    const rows: CardRow[] = [
      { k: L('Operator', 'หน่วยงาน'), v: r.agency === 'BMA' ? L('BMA', 'กทม.') : L('Royal Irrigation Department', 'กรมชลประทาน') },
      { k: L('Type', 'ประเภท'), v: r.type || '–' },
    ];
    if (r.size) rows.push({ k: L('Opening', 'ขนาดช่องเปิด'), v: r.size, tag: 'observed' });
    if (r.cap) rows.push({ k: L('Rated flow', 'อัตราการระบาย'), v: `${fmt(r.cap, 2)} m³/s`, tag: 'observed' });
    if (r.place) rows.push({ k: L('Where', 'ที่ตั้ง'), v: r.place });
    rows.push({ k: L('Open or shut now', 'สถานะเปิด/ปิด'), v: L('not published', 'ไม่มีข้อมูลเปิด') });
    return { title: r.name || L('Floodgate', 'ประตูระบายน้ำ'), kind: 'gate', rows, lon: r.lon, lat: r.lat, source: `BMA GIS (${r.src})` };
  }

  // ---------------------------------------------------------------- BMA: retention
  pondRecords(): Promise<PondRec[]> {
    return cached('bma-ponds', 3600e3, async () => {
      const [k, gi, tanks] = await Promise.allSettled([arcQuery(BMA_KAMLING), arcQuery(`${BMA_GI}/65`), arcQuery(`${BMA_DRAIN}/8`)]);
      const list: PondRec[] = [];
      if (gi.status === 'fulfilled') for (const f of gi.value) {
        const a = f.attributes, p = geoXY(f.geometry);
        if (p) list.push({ name: s(a.MAS_NAME), type: 'pond', m3: n(a.VOLUME), serves: s(a.SOLVE_AREA), district: '', owner: s(a.AGENCIES), extra: '', srcs: ['BMA GI/65'], lon: p[0], lat: p[1] });
      }
      if (k.status === 'fulfilled') for (const f of k.value) {
        const a = f.attributes;
        const p = geoXY(f.geometry) || (n(a.longtitude) && n(a.lattitude) ? [n(a.longtitude)!, n(a.lattitude)!] as [number, number] : null);
        if (!p) continue;
        const name = s(a.name_th);
        const dup = list.find((o) => (normName(o.name) && normName(o.name) === normName(name)) || kmBetween([o.lon, o.lat], p) < 0.3);
        if (dup) { dup.district ||= s(a.district); dup.m3 ??= n(a.volume); dup.srcs.push('BMA แก้มลิง'); if (dup.type === 'pond') dup.type = 'monkey'; continue; }
        list.push({ name, type: 'monkey', m3: n(a.volume), serves: '', district: s(a.district), owner: s(a.owner), extra: '', srcs: ['BMA แก้มลิง'], lon: p[0], lat: p[1] });
      }
      if (tanks.status === 'fulfilled') for (const f of tanks.value) {
        const a = f.attributes, p = geoXY(f.geometry);
        if (p) list.push({ name: s(a.NAME), type: 'tank', m3: n(a.VOLUME), serves: '', district: s(a.DISTRICT_T), owner: s(a.OWNER), extra: [n(a.WIDTH), n(a.LENGTH), n(a.DEPTH)].every((x) => x) ? `${a.WIDTH} × ${a.LENGTH} × ${a.DEPTH} m` : '', srcs: ['BMA Drainage/8'], lon: p[0], lat: p[1] });
      }
      if (!list.length) throw new Error(L('BMA GIS server did not answer', 'เซิร์ฟเวอร์ GIS กทม. ไม่ตอบ'));
      return list;
    });
  }

  private async drawPonds(g: GraphicsLayer) {
    const list = await this.pondRecords();
    this.recs.set('bmaPonds', list);
    list.forEach((r, i) => g.add(new Graphic({
      geometry: new Point({ longitude: r.lon, latitude: r.lat }),
      symbol: { type: 'simple-marker', style: r.type === 'tank' ? 'diamond' : 'circle', size: r.m3 ? Math.min(24, 6 + Math.sqrt(r.m3 / 1e5) * 2.2) : 7, color: [6, 182, 212, 0.55], outline: { color: [14, 116, 144, 1], width: 1.4 } } as never,
      attributes: { xk: 'bmaPonds', xi: i },
    })));
    const total = list.reduce((a, r) => a + (r.m3 || 0), 0);
    return L(`${list.length} sites, ${fmt(total / 1e6, 1)} million m³ listed`, `${list.length} แห่ง รวม ${fmt(total / 1e6, 1)} ล้าน ลบ.ม.`);
  }

  private pondCard(r: PondRec): InfoCard {
    const typeText = r.type === 'tank' ? L('Underground retention tank', 'บ่อหน่วงน้ำใต้ดิน') : r.type === 'monkey' ? L('Monkey cheek (retention area)', 'แก้มลิง') : L('Retention pond', 'บึงรับน้ำ');
    const rows: CardRow[] = [{ k: L('Type', 'ประเภท'), v: typeText }];
    rows.push({ k: L('Storage capacity', 'ความจุ'), v: r.m3 ? `${fmt(r.m3)} m³` : L('not published', 'ไม่มีข้อมูล'), tag: 'observed' });
    if (r.extra) rows.push({ k: L('Size', 'ขนาด'), v: r.extra, tag: 'observed' });
    if (r.serves) rows.push({ k: L('Takes water from', 'รับน้ำจากพื้นที่'), v: r.serves, tag: 'observed' });
    const d = this.host.districtAt(r.lon, r.lat);
    const dm = d ? this.meta.districts[d - 1] : null;
    if (r.district || dm) rows.push({ k: L('District', 'เขต'), v: r.district || (dm ? (getLang() === 'th' ? dm.th : dm.en) : '') });
    if (r.owner) rows.push({ k: L('Owner', 'เจ้าของ'), v: r.owner });
    if (r.m3 && dm) rows.push({ k: L('Equals rain over the district', 'เทียบเท่าฝนทั้งเขต'), v: `${fmt((r.m3 / (dm.areaKm2 * 1e6)) * 1000, 1)} mm`, tag: 'derived' });
    rows.push({ k: L('Water in it now', 'ปริมาณน้ำตอนนี้'), v: L('see the BMA monkey-cheek site', 'ดูที่เว็บไซต์แก้มลิง กทม.') });
    return {
      title: r.name || typeText, kind: 'pond', rows, lon: r.lon, lat: r.lat, source: `BMA GIS (${r.srcs.join(', ')})`,
      link: { href: PAGE.bmaMonkey, text: 'monkeycheek.bangkok.go.th' },
      note: L('Current storage is shown only on the BMA site, which other apps cannot read. A full pond gives no extra room in a new storm.', 'ปริมาณน้ำปัจจุบันมีเฉพาะในเว็บไซต์ กทม. ซึ่งแอปอื่นอ่านไม่ได้ บึงที่เต็มอยู่แล้วจะรับน้ำฝนใหม่ไม่ได้'),
    };
  }

  // ---------------------------------------------------------------- BMA: tunnels and flood walls
  private async drawTunnels(g: GraphicsLayer) {
    const [tn, walls] = await Promise.allSettled([arcQuery(`${BMA_GI}/67`), arcQuery(`${BMA_DRAIN}/10`)]);
    const list: LineRec[] = [];
    const add = (f: ArcFeature, rec: Omit<LineRec, 'lon' | 'lat'>, color: number[], style: string, width: number) => {
      const paths = f.geometry?.paths;
      const p = geoXY(f.geometry);
      if (!paths?.length || !p) return;
      const i = list.push({ ...rec, lon: p[0], lat: p[1] }) - 1;
      g.add(new Graphic({ geometry: new Polyline({ paths, spatialReference: WGS84 }), symbol: { type: 'simple-line', color, width, style, cap: 'round' } as never, attributes: { xk: 'bmaTunnels', xi: i } }));
    };
    if (tn.status === 'fulfilled') for (const f of tn.value) {
      const a = f.attributes, open = !/ยังไม่|ก่อสร้าง|ออกแบบ/.test(s(a.STATUS));
      add(f, {
        name: s(a.NAME), kind: 'tunnel', src: 'BMA GI/67', rows: [
          { k: L('Diameter', 'เส้นผ่านศูนย์กลาง'), v: n(a.DIAMETER) ? `${a.DIAMETER} m` : '–', tag: 'observed' },
          { k: L('Length', 'ความยาว'), v: n(a.LENGHT) ? `${a.LENGHT} km` : '–', tag: 'observed' },
          { k: L('Status', 'สถานะ'), v: s(a.STATUS) || '–', tag: 'observed' },
          ...(s(a.REMARK) ? [{ k: L('Note', 'หมายเหตุ'), v: s(a.REMARK) }] : []),
        ],
      }, open ? [124, 58, 237, 0.95] : [148, 163, 184, 0.9], open ? 'solid' : 'dash', 4);
    }
    if (walls.status === 'fulfilled') for (const f of walls.value) add(f, { name: s(f.attributes.NAME) || L('Flood wall', 'แนวคันกั้นน้ำ'), kind: 'wall', src: 'BMA Drainage/10', rows: [{ k: L('Type', 'ประเภท'), v: L('Flood protection wall / dike', 'แนวป้องกันน้ำท่วม') }] }, [120, 53, 15, 0.9], 'short-dash', 2.5);
    if (!list.length) throw new Error(L('BMA GIS server did not answer', 'เซิร์ฟเวอร์ GIS กทม. ไม่ตอบ'));
    this.recs.set('bmaTunnels', list);
    return L(`${list.filter((r) => r.kind === 'tunnel').length} tunnels, ${list.filter((r) => r.kind === 'wall').length} wall lines`, `อุโมงค์ ${list.filter((r) => r.kind === 'tunnel').length} แนวกั้นน้ำ ${list.filter((r) => r.kind === 'wall').length}`);
  }

  // ---------------------------------------------------------------- BMA: pipes and canals (served by the BMA server as you pan)
  private pipesLayer() {
    const line = (c: number[], w: number) => ({ type: 'simple-line', color: c, width: w });
    return new FeatureLayer({
      url: `${BMA_DRAIN}/5`, title: 'bmaPipes', minScale: 25000,
      outFields: ['NAME', 'DIMENSION', 'DIM_TYPE', 'PIPE_TYPE', 'LENGTH', 'F_EL_BOTT', 'T_EL_BOTT', 'F_EL_GRND', 'T_EL_GRND', 'OWNER', 'YEAR'],
      renderer: { type: 'class-breaks', field: 'DIMENSION', defaultSymbol: line([148, 163, 184, 0.8], 1), classBreakInfos: [
        { minValue: 0, maxValue: 0.65, symbol: line([125, 211, 252, 0.9], 1.2) },
        { minValue: 0.65, maxValue: 1.05, symbol: line([56, 189, 248, 0.95], 2) },
        { minValue: 1.05, maxValue: 1.55, symbol: line([2, 132, 199, 1], 3) },
        { minValue: 1.55, maxValue: 99, symbol: line([12, 74, 110, 1], 4) },
      ] } as never,
    });
  }

  private canalsLayer() {
    return new FeatureLayer({
      url: `${BMA_DRAIN}/6`, title: 'bmaCanals', outFields: ['KHONG_NAME', 'WIDTH_M', 'DEEP_M', 'LENGTH_M', 'TYPE'],
      renderer: { type: 'simple', symbol: { type: 'simple-line', color: [3, 105, 161, 0.85], width: 1.4 } } as never,
      labelingInfo: [{ labelExpressionInfo: { expression: '$feature.KHONG_NAME' }, symbol: { type: 'text', color: [3, 105, 161, 1], haloColor: [255, 255, 255, 0.9], haloSize: 1, font: { size: 9 } }, minScale: 40000, labelPlacement: 'center-along' }] as never,
    });
  }

  private traffyLayer() {
    return new FeatureLayer({
      url: BMA_TRAFFY, title: 'traffy', outFields: [], popupEnabled: false,
      opacity: 0.8,
      renderer: { type: 'heatmap', radius: 7, maxDensity: 0.05, minDensity: 0, colorStops: [
        { ratio: 0, color: 'rgba(255,255,255,0)' }, { ratio: 0.15, color: 'rgba(253,224,71,0.55)' }, { ratio: 0.4, color: 'rgba(249,115,22,0.75)' },
        { ratio: 0.7, color: 'rgba(220,38,38,0.85)' }, { ratio: 1, color: 'rgba(127,29,29,0.95)' },
      ] } as never,
    });
  }

  private osmLayer(where: string, minScale: number, color: number[], width: number) {
    return new FeatureLayer({
      url: OSM_WATERWAYS, definitionExpression: where, minScale, outFields: ['name', 'name_en', 'waterway', 'width', 'intermittent'],
      renderer: { type: 'simple', symbol: { type: 'simple-line', color, width } } as never,
    });
  }

  // ---------------------------------------------------------------- BMA: gauges
  private async drawGauges(g: GraphicsLayer) {
    const kinds: GaugeRec['kind'][] = ['rain', 'flow', 'road', 'canal'];
    const res = await Promise.allSettled(kinds.map((_, i) => arcQuery(`${BMA_MONITOR}/${i}`)));
    const list: GaugeRec[] = [];
    res.forEach((r, i) => {
      if (r.status !== 'fulfilled') return;
      for (const f of r.value) {
        const a = f.attributes;
        const p = geoXY(f.geometry) || (n(a.LONGTITUDE) && n(a.LATITUDE) ? [n(a.LONGTITUDE)!, n(a.LATITUDE)!] as [number, number] : null);
        if (p) list.push({ code: s(a.CODE), name: s(a.NAME), khet: s(a.KHET), kind: kinds[i], lon: p[0], lat: p[1] });
      }
    });
    if (!list.length) throw new Error(L('BMA GIS server did not answer', 'เซิร์ฟเวอร์ GIS กทม. ไม่ตอบ'));
    this.recs.set('bmaGauges', list);
    const sym: Record<GaugeRec['kind'], object> = {
      rain: { type: 'simple-marker', style: 'triangle', size: 8, color: [22, 163, 74, 0.9], outline: { color: [255, 255, 255, 0.9], width: 0.6 } },
      flow: { type: 'simple-marker', style: 'diamond', size: 9, color: [13, 148, 136, 0.95], outline: { color: [255, 255, 255, 0.9], width: 0.6 } },
      road: { type: 'simple-marker', style: 'square', size: 6, color: [234, 88, 12, 0.9], outline: { color: [255, 255, 255, 0.9], width: 0.5 } },
      canal: { type: 'simple-marker', style: 'circle', size: 5, color: [30, 64, 175, 0.85], outline: { color: [255, 255, 255, 0.9], width: 0.5 } },
    };
    list.forEach((r, i) => g.add(new Graphic({ geometry: new Point({ longitude: r.lon, latitude: r.lat }), symbol: sym[r.kind] as never, attributes: { xk: 'bmaGauges', xi: i } })));
    const c = (k: GaugeRec['kind']) => list.filter((x) => x.kind === k).length;
    return L(`${c('rain')} rain · ${c('flow')} flow · ${c('canal')} canal level · ${c('road')} road flood`, `ฝน ${c('rain')} · อัตราไหล ${c('flow')} · ระดับน้ำคลอง ${c('canal')} · น้ำท่วมถนน ${c('road')}`);
  }

  private async gaugeCard(r: GaugeRec): Promise<InfoCard> {
    const kindText = { rain: L('Rain gauge', 'สถานีวัดน้ำฝน'), flow: L('Canal flow station', 'สถานีวัดอัตราการไหล'), road: L('Road flooding sensor', 'สถานีตรวจวัดน้ำท่วมถนน'), canal: L('Canal water-level station', 'สถานีวัดระดับน้ำในคลอง') }[r.kind];
    const rows: CardRow[] = [{ k: L('Type', 'ประเภท'), v: kindText }, { k: L('Code', 'รหัส'), v: r.code || '–' }, { k: L('District', 'เขต'), v: r.khet || '–' }];
    if (r.kind === 'rain') {
      try {
        const rain = await loadRain24h();
        const near = rain.filter((x) => kmBetween([x.lon, x.lat], [r.lon, r.lat]) < 0.25).sort((a, b) => kmBetween([a.lon, a.lat], [r.lon, r.lat]) - kmBetween([b.lon, b.lat], [r.lon, r.lat]))[0];
        if (near) rows.push({ k: L('Rain, last 24 h', 'ฝน 24 ชม.'), v: `${fmt(near.mm, 1)} mm · ${near.time}`, tag: 'observed' });
      } catch { /* live rain not available */ }
    } else {
      rows.push({ k: L('Reading now', 'ค่าล่าสุด'), v: L('on the BMA site', 'ดูที่เว็บไซต์ กทม.') });
    }
    return {
      title: r.name || kindText, kind: 'gauge', rows, lon: r.lon, lat: r.lat, source: 'BMA GIS (MornitorSystem)',
      link: { href: r.kind === 'flow' ? PAGE.bmaFlow : PAGE.bmaWeather, text: r.kind === 'flow' ? 'weather.bangkok.go.th/flow' : 'weather.bangkok.go.th' },
      note: r.kind === 'flow' ? L('A single flow reading is not the canal\'s capacity: low flow can also mean little water or closed gates.', 'อัตราการไหลครั้งเดียวไม่ใช่ความจุของคลอง การไหลน้อยอาจเกิดจากน้ำน้อยหรือประตูปิด') : undefined,
    };
  }

  // ---------------------------------------------------------------- BMA: flood weak points
  private async drawWeak(g: GraphicsLayer) {
    const [gi, d4] = await Promise.allSettled([arcQuery(`${BMA_GI}/68`), arcQuery(`${BMA_DRAIN}/4`)]);
    const list: LineRec[] = [];
    const add = (f: ArcFeature, rec: Omit<LineRec, 'lon' | 'lat'>) => {
      const p = geoXY(f.geometry);
      if (!p) return;
      const i = list.push({ ...rec, lon: p[0], lat: p[1] }) - 1;
      const geom = f.geometry?.paths?.length ? new Polyline({ paths: f.geometry.paths, spatialReference: WGS84 }) : new Point({ longitude: p[0], latitude: p[1] });
      g.add(new Graphic({
        geometry: geom,
        symbol: (geom.type === 'polyline' ? { type: 'simple-line', color: [220, 38, 38, 0.9], width: 4, cap: 'round' } : { type: 'simple-marker', size: 8, color: [220, 38, 38, 0.9] }) as never,
        attributes: { xk: 'bmaWeak', xi: i },
      }));
    };
    if (gi.status === 'fulfilled') for (const f of gi.value) {
      const a = f.attributes, lo = n(a.LOW_CM), hi = n(a.HIGHT_CM), rain = n(a.CONTRAINMM), len = n(a.LONG_AREAM);
      add(f, {
        name: s(a.AREA_NAME2) || s(a.AREA_NAME1), kind: 'weak', src: 'BMA GI/68', rows: [
          { k: L('District', 'เขต'), v: s(a.KHET_NAME) || '–' },
          ...(s(a.KHET_ZONE) ? [{ k: L('Zone', 'กลุ่มเขต'), v: s(a.KHET_ZONE) }] : []),
          ...(hi ? [{ k: L('Water depth when flooded', 'ระดับน้ำท่วม'), v: `${lo || 0}–${hi} cm`, tag: 'observed' as Tag }] : []),
          ...(rain ? [{ k: L('Floods with rain of', 'ท่วมเมื่อฝนตก'), v: `${rain} mm`, tag: 'observed' as Tag }] : []),
          ...(len ? [{ k: L('Length', 'ความยาว'), v: `${fmt(len)} m`, tag: 'observed' as Tag }] : []),
        ],
      });
    }
    if (d4.status === 'fulfilled') for (const f of d4.value) {
      const a = f.attributes;
      add(f, { name: s(a.LOCATION) || s(a.LOCATION2), kind: 'weak', src: 'BMA Drainage/4', rows: [{ k: L('Type', 'ประเภท'), v: s(a.TYPE) || '–' }, { k: L('District', 'เขต'), v: s(a.DISTRICT) || '–' }] });
    }
    if (!list.length) throw new Error(L('BMA GIS server did not answer', 'เซิร์ฟเวอร์ GIS กทม. ไม่ตอบ'));
    this.recs.set('bmaWeak', list);
    return L(`${list.length} places`, `${list.length} จุด`);
  }

  // ---------------------------------------------------------------- past flooding by district (Traffy reports)
  /** Observed evidence per district: flood reports, BMA risk and weak points, drain pipes, pumps, ponds. */
  districtEvidence(): Promise<Map<number, DistrictEvidence>> {
    return cached('evidence', 3600e3, async () => {
      const byCode = new Map(this.meta.districts.map((d) => [d.pcode.replace(/^TH/, ''), d.id]));
      const byTh = new Map(this.meta.districts.map((d) => [d.th.replace(/\s/g, ''), d.id]));
      const out = new Map<number, DistrictEvidence>(this.meta.districts.map((d) => [d.id, { traffy: 0, risk: 0, weak: 0, pipeKm: 0, pipeDia: null, pumpCap: 0, pumps: 0, pondM3: 0 }]));
      const [tr, pipes, weak, risk, pumps, ponds] = await Promise.allSettled([
        arcStats(BMA_TRAFFY, 'district_c', [{ type: 'count', field: 'objectid', out: 'n' }]),
        arcStats(`${BMA_DRAIN}/5`, 'DISTRICT_I', [{ type: 'sum', field: 'SHAPE.LEN', out: 'len' }, { type: 'avg', field: 'DIMENSION', out: 'dia' }]),
        arcStats(`${BMA_GI}/68`, 'KHET_NAME', [{ type: 'count', field: 'OBJECTID', out: 'n' }]),
        getJSON<{ features: { properties: { district?: string } }[] }>(new URL('sim/risk_points.geojson', new URL(import.meta.env.BASE_URL, location.href)).href),
        this.pumpRecords(), this.pondRecords(),
      ]);
      if (tr.status === 'fulfilled') for (const [k, v] of Object.entries(tr.value)) { const id = byCode.get(String(k)); if (id) out.get(id)!.traffy = v.n; }
      if (pipes.status === 'fulfilled') for (const [k, v] of Object.entries(pipes.value)) { const id = byCode.get(String(k)); if (id) { const e = out.get(id)!; e.pipeKm = v.len / 1000; e.pipeDia = v.dia || null; } }
      if (weak.status === 'fulfilled') for (const [k, v] of Object.entries(weak.value)) { const id = byTh.get(String(k).replace(/\s/g, '')); if (id) out.get(id)!.weak = v.n; }
      if (risk.status === 'fulfilled') for (const f of risk.value.features) { const id = byTh.get(String(f.properties.district || '').replace(/\s/g, '')); if (id) out.get(id)!.risk++; }
      if (pumps.status === 'fulfilled') for (const p of pumps.value) { if (p.agency !== 'BMA') continue; const id = this.host.districtAt(p.lon, p.lat); if (id) { const e = out.get(id)!; e.pumps++; e.pumpCap += p.cap || 0; } }
      if (ponds.status === 'fulfilled') for (const p of ponds.value) { const id = this.host.districtAt(p.lon, p.lat); if (id) out.get(id)!.pondM3 += p.m3 || 0; }
      if (tr.status === 'rejected' && pipes.status === 'rejected') throw new Error(L('BMA GIS server did not answer', 'เซิร์ฟเวอร์ GIS กทม. ไม่ตอบ'));
      return out;
    });
  }

  private async drawPastFlood(g: GraphicsLayer) {
    const ev = await this.districtEvidence();
    let total = 0;
    for (const [id, poly] of this.host.districtPolys) {
      const e = ev.get(id), dm = this.meta.districts[id - 1];
      if (!e || !dm) continue;
      total += e.traffy;
      const dens = e.traffy / dm.areaKm2;
      const c = dens >= 40 ? [127, 29, 29] : dens >= 20 ? [220, 38, 38] : dens >= 10 ? [249, 115, 22] : dens >= 4 ? [250, 204, 21] : dens > 0 ? [254, 243, 199] : [241, 245, 249];
      g.add(new Graphic({ geometry: poly, symbol: { type: 'simple-fill', color: [...c, 0.55], outline: { color: [255, 255, 255, 0.6], width: 0.6 } } as never, attributes: { xk: 'pastFlood', xi: id } }));
    }
    return L(`${fmt(total)} reports · per km²: <4, 4–10, 10–20, 20–40, 40+`, `${fmt(total)} รายการ · ต่อ ตร.กม.: <4, 4–10, 10–20, 20–40, 40+`);
  }

  /** Past-flood and drainage rows for a district card. */
  async districtRows(id: number): Promise<CardRow[]> {
    const ev = (await this.districtEvidence()).get(id);
    const dm = this.meta.districts[id - 1];
    if (!ev || !dm) return [];
    const rows: CardRow[] = [
      { k: L('Flood reports since 25 Sep 2026', 'แจ้งน้ำท่วมตั้งแต่ 25 ก.ย. 69'), v: `${fmt(ev.traffy)} (${fmt(ev.traffy / dm.areaKm2, 1)}/km²)`, tag: 'observed' },
      { k: L('BMA flood-risk points', 'จุดเสี่ยงน้ำท่วม กทม.'), v: fmt(ev.risk), tag: 'observed' },
      { k: L('BMA flood weak points', 'จุดอ่อนน้ำท่วม กทม.'), v: fmt(ev.weak), tag: 'observed' },
    ];
    if (ev.pipeKm) rows.push({ k: L('Drain pipes', 'ท่อระบายน้ำ'), v: `${fmt(ev.pipeKm)} km · ${fmt(ev.pipeKm / dm.areaKm2, 1)} km/km²${ev.pipeDia ? ` · ⌀ ${fmt(ev.pipeDia, 2)} m` : ''}`, tag: 'derived' });
    rows.push({ k: L('BMA pumping stations', 'สถานีสูบน้ำ กทม.'), v: ev.pumps ? `${ev.pumps} · ${fmt(ev.pumpCap, 1)} m³/s` : '0', tag: 'observed' });
    if (ev.pondM3) rows.push({ k: L('Retention listed', 'ความจุแก้มลิง/บึง'), v: `${fmt(ev.pondM3)} m³ (${fmt((ev.pondM3 / (dm.areaKm2 * 1e6)) * 1000, 1)} mm)`, tag: 'derived' });
    rows.push({ k: L('Mean ground (model)', 'ระดับพื้นเฉลี่ย (แบบจำลอง)'), v: `${fmt(dm.meanZ, 2)} m`, tag: 'model' });
    return rows;
  }

  // ---------------------------------------------------------------- Thailand: ThaiWater water levels and rain
  private async drawLevels(g: GraphicsLayer) {
    const list = await loadWaterLevels();
    this.recs.set('twLevels', list);
    list.forEach((r, i) => {
      const c = levelColor(r.pct);
      g.add(new Graphic({
        geometry: new Point({ longitude: r.lon, latitude: r.lat }),
        symbol: { type: 'simple-marker', style: 'circle', size: r.pct !== null && r.pct > 100 ? 11 : 8, color: [...c, 0.95], outline: { color: [255, 255, 255, 1], width: 1 } } as never,
        attributes: { xk: 'twLevels', xi: i },
      }));
    });
    const over = list.filter((r) => r.pct !== null && r.pct > 100).length, high = list.filter((r) => r.pct !== null && r.pct > 70 && r.pct <= 100).length;
    const latest = list.map((r) => r.time).sort().at(-1) || '';
    return L(`${list.length} stations · ${over} over the banks · ${high} high · ${latest}`, `${list.length} สถานี · ล้นตลิ่ง ${over} · น้ำมาก ${high} · ${latest}`);
  }

  levelCard(r: WaterLevelStation): InfoCard {
    const nm = getLang() === 'th' ? r.name.th : r.name.en;
    const rows: CardRow[] = [
      { k: L('River / canal', 'ลำน้ำ'), v: r.river || '–' },
      { k: L('Where', 'ที่ตั้ง'), v: [pick(r.tambon), pick(r.amphoe), pick(r.province)].filter(Boolean).join(', ') },
      { k: L('Water level', 'ระดับน้ำ'), v: r.msl !== null ? `${fmt(r.msl, 2)} m MSL` : '–', tag: 'observed' },
    ];
    if (r.msl !== null && r.prev !== null) { const d = r.msl - r.prev; rows.push({ k: L('Since the reading before', 'เทียบค่าก่อนหน้า'), v: `${d >= 0 ? '+' : ''}${fmt(d * 100)} cm ${d > 0.005 ? '↑' : d < -0.005 ? '↓' : '→'}`, tag: 'observed' }); }
    if (r.bank !== null) rows.push({ k: L('Lowest bank', 'ตลิ่งต่ำสุด'), v: `${fmt(r.bank, 2)} m MSL`, tag: 'observed' });
    if (r.pct !== null) rows.push({ k: L('Share of bank height', 'ร้อยละของความจุลำน้ำ'), v: `${fmt(r.pct)}% · ${levelText(r.pct)}`, tag: 'observed' });
    if (r.diffBank !== null && r.pct !== null && r.pct > 100) rows.push({ k: L('Above the bank by', 'สูงกว่าตลิ่ง'), v: `${fmt(r.diffBank, 2)} m`, tag: 'observed' });
    rows.push({ k: L('Measured', 'เวลาวัด'), v: r.time || '–' }, { k: L('Agency', 'หน่วยงาน'), v: pick(r.agency) || '–' });
    const card: InfoCard = {
      title: nm || L('Water-level station', 'สถานีวัดระดับน้ำ'), kind: 'level', rows, lon: r.lon, lat: r.lat,
      source: 'ThaiWater (HII) · api-v3.thaiwater.net', link: { href: PAGE.thaiwater, text: 'thaiwater.net' }, note: levelEffect(r.pct),
    };
    // a Chao Phraya reading inside the model area can drive the simulated river
    const inModel = r.lon > this.meta.coarse.lon0 && r.lon < this.meta.coarse.lon0 + this.meta.coarse.nx * this.meta.coarse.cell && r.lat < this.meta.coarse.lat1 + 0.08 && r.lat > this.meta.coarse.lat1 - this.meta.coarse.ny * this.meta.coarse.cell;
    if (inModel && /เจ้าพระยา/.test(r.river) && r.msl !== null && this.onUseRiver) {
      const stage = r.msl;
      card.action = { label: L(`Use ${fmt(stage, 2)} m as the river level`, `ใช้ ${fmt(stage, 2)} ม. เป็นระดับแม่น้ำ`), run: () => this.onUseRiver?.(stage, nm) };
    }
    return card;
  }

  private async drawRain(g: GraphicsLayer) {
    const list = await loadRain24h();
    this.recs.set('twRain', list);
    list.forEach((r, i) => {
      const c = rainClass(r.mm);
      g.add(new Graphic({
        geometry: new Point({ longitude: r.lon, latitude: r.lat }),
        symbol: (c ? { type: 'simple-marker', style: 'circle', size: c.id === 'light' ? 5 : c.id === 'moderate' ? 7 : 10, color: [...c.color, 0.9], outline: { color: [255, 255, 255, 0.9], width: 0.5 } }
          : { type: 'simple-marker', style: 'circle', size: 3, color: [148, 163, 184, 0.55], outline: { width: 0 } }) as never,
        attributes: { xk: 'twRain', xi: i },
      }));
    });
    const wet = list.filter((r) => r.mm >= 0.1).length, heavy = list.filter((r) => r.mm > 35).length;
    return L(`${list.length} gauges · ${wet} with rain · ${heavy} heavy (>35 mm)`, `${list.length} สถานี · มีฝน ${wet} · ฝนหนัก ${heavy} (>35 มม.)`);
  }

  rainCard(r: RainStation): InfoCard {
    const c = rainClass(r.mm);
    return {
      title: (getLang() === 'th' ? r.name.th : r.name.en) || L('Rain gauge', 'สถานีวัดน้ำฝน'), kind: 'rain', lon: r.lon, lat: r.lat,
      rows: [
        { k: L('Rain, last 24 h', 'ฝน 24 ชม.'), v: `${fmt(r.mm, 1)} mm`, tag: 'observed' },
        { k: L('TMD class', 'ระดับ (กรมอุตุฯ)'), v: c ? pick(c) : L('No rain', 'ไม่มีฝน') },
        { k: L('Where', 'ที่ตั้ง'), v: [pick(r.amphoe), pick(r.province)].filter(Boolean).join(', ') },
        { k: L('Until', 'ถึงเวลา'), v: r.time || '–' }, { k: L('Agency', 'หน่วยงาน'), v: pick(r.agency) || '–' },
      ],
      source: 'ThaiWater (HII) · api-v3.thaiwater.net', link: { href: PAGE.thaiwater, text: 'thaiwater.net' },
    };
  }

  // ---------------------------------------------------------------- Thailand: every pumping station open data lists
  private async drawThPumps(g: GraphicsLayer) {
    const data = await this.thPumps();
    const list = data.features.map((f) => ({ ...f.properties, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
    this.recs.set('thPumps', list);
    list.forEach((r, i) => {
      const c = PUMP_KINDS[r.kind]?.color || PUMP_KINDS.other.color;
      const geometry = new Point({ longitude: r.lon, latitude: r.lat });
      if (r.count) {
        g.add(new Graphic({ geometry, symbol: { type: 'simple-marker', style: 'square', size: Math.min(26, 13 + Math.sqrt(r.count) * 2), color: [...c, 0.85], outline: { color: [255, 255, 255, 1], width: 1.2 } } as never, attributes: { xk: 'thPumps', xi: i } }));
        g.add(new Graphic({ geometry, symbol: { type: 'text', text: String(r.count), color: [255, 255, 255, 1], yoffset: -3.5, font: { size: 9, weight: 'bold', family: 'sans-serif' } } as never, attributes: { xk: 'thPumps', xi: i } }));
        return;
      }
      const exact = r.loc === 'exact';
      const size = r.cap ? Math.min(20, 7 + Math.sqrt(r.cap) * 2) : exact ? 7 : 6.5;
      g.add(new Graphic({
        geometry,
        symbol: { type: 'simple-marker', style: 'circle', size, color: exact ? [...c, 0.92] : [255, 255, 255, 0.92], outline: { color: [...c, 1], width: exact ? 1 : 2 } } as never,
        attributes: { xk: 'thPumps', xi: i },
      }));
    });
    const official = data.provinces.reduce((a, p) => a + p.stations, 0);
    const provs = data.provinces.filter((p) => p.stations).length;
    const osm = data.provinces.reduce((a, p) => a + p.osm, 0);
    const down = data.sources.filter((x) => !x.ok).length;
    return L(`${fmt(official)} official stations in ${provs} of 77 provinces${osm ? ` + ${osm} OpenStreetMap` : ''} · filled = exact place, hollow = subdistrict centre, square = count only${down ? ` · ${down} source(s) did not answer` : ''}`,
      `สถานีทางการ ${fmt(official)} แห่ง ใน ${provs} จาก 77 จังหวัด${osm ? ` + OpenStreetMap ${osm}` : ''} · จุดทึบ = ตำแหน่งจริง จุดกลวง = กลางตำบล สี่เหลี่ยม = จำนวนเท่านั้น${down ? ` · ${down} แหล่งไม่ตอบ` : ''}`);
  }

  thPumpCard(r: ThPumpProps & { lon: number; lat: number }): InfoCard {
    const th = getLang() === 'th';
    const kind = PUMP_KINDS[r.kind] || PUMP_KINDS.other;
    const rows: CardRow[] = [{ k: L('Type', 'ประเภท'), v: pick(kind) }];
    if (r.count) rows.push({ k: L('Stations', 'จำนวนสถานี'), v: fmt(r.count), tag: 'observed' });
    const who = [r.agency, r.operator].filter(Boolean).join(' · ');
    if (who) rows.push({ k: L('Run by', 'หน่วยงาน / ผู้ดูแล'), v: who });
    if (r.project) rows.push({ k: L('Project', 'โครงการ'), v: r.project });
    if (r.system) rows.push({ k: L('System', 'กลุ่มงาน'), v: r.system });
    const place = [r.village ? `${r.village}${r.moo ? ` ${L('moo', 'หมู่')} ${r.moo}` : ''}` : '', th ? r.tam : r.tamEn || r.tam, th ? r.amp : r.ampEn || r.amp, th ? r.prov : r.provEn || r.prov].filter(Boolean).join(', ');
    if (place) rows.push({ k: L('Where', 'ที่ตั้ง'), v: place });
    rows.push({ k: L('Map position', 'ตำแหน่งบนแผนที่'), v: LOC_TEXT[r.loc] ? pick(LOC_TEXT[r.loc]) : r.loc, tag: r.loc === 'exact' ? 'observed' : 'derived' });
    if (r.cap) rows.push({ k: L('Pumping rate', 'อัตราสูบ'), v: `${fmt(r.cap, r.cap < 10 ? 2 : 1)} m³/s${r.capText && !/^[\d.]+$/.test(r.capText) ? ` (${r.capText})` : ''}`, tag: 'observed' });
    if (r.pumps) rows.push({ k: L('Pumps', 'จำนวนเครื่องสูบ'), v: fmt(r.pumps), tag: 'observed' });
    if (r.pumpType || r.size) rows.push({ k: L('Pump type, size', 'ชนิด / ขนาดเครื่องสูบ'), v: [r.pumpType, r.size].filter(Boolean).join(' · '), tag: 'observed' });
    if (r.motor) rows.push({ k: L('Motor', 'กำลังมอเตอร์'), v: `${fmt(r.motor)} kW`, tag: 'observed' });
    if (r.area) rows.push({ k: L('Area served', 'พื้นที่รับประโยชน์'), v: `${fmt(r.area)} ${L('rai', 'ไร่')} (${fmt(r.area * 0.0016, 1)} km²)`, tag: 'observed' });
    if (r.households) rows.push({ k: L('Households', 'ครัวเรือน'), v: fmt(r.households), tag: 'observed' });
    if (r.people) rows.push({ k: L('People', 'ประชากร'), v: fmt(r.people), tag: 'observed' });
    if (r.source || r.bank) rows.push({ k: L('Water from', 'แหล่งน้ำ'), v: [r.source, r.bank].filter(Boolean).join(' · ') });
    if (r.year) rows.push({ k: L('Built', 'สร้างเสร็จ'), v: r.year > 2400 ? `${r.year} (${r.year - 543})` : String(r.year), tag: 'observed' });
    if (r.cost) rows.push({ k: L('Construction cost', 'ค่าก่อสร้าง'), v: `${fmt(r.cost, 2)} ${L('million baht', 'ล้านบาท')}`, tag: 'observed' });
    if (r.transfer) rows.push({ k: L('Handed over', 'การถ่ายโอน'), v: r.transfer });
    if (r.status) rows.push({ k: L('Status', 'สถานะ'), v: r.status, tag: 'observed' });
    const src = this.thSources.get(r.src);
    const notes = [
      r.note ? L(`Note: ${r.note}.`, `หมายเหตุ: ${NOTE_TH[r.note] || r.note}`) : '',
      r.loc !== 'exact' && !r.count ? L('The source gives the place by name only, so the marker sits at that area\'s centre, not at the station.', 'แหล่งข้อมูลระบุเพียงชื่อพื้นที่ หมุดจึงอยู่กลางพื้นที่นั้น ไม่ใช่ที่ตั้งจริงของสถานี') : '',
      r.count ? L('The source gives only how many stations there are here.', 'แหล่งข้อมูลระบุเพียงจำนวนสถานีในพื้นที่นี้') : '',
      !r.cap && !r.count ? L('No pumping rate is published for this station.', 'ไม่มีข้อมูลอัตราสูบของสถานีนี้') : '',
    ].filter(Boolean).join(' ');
    return {
      title: r.name || pick(kind), kind: 'thPump', rows, lon: r.lon, lat: r.lat,
      more: Object.entries(r.raw || {}).map(([k, v]) => ({ k, v })),
      source: src ? `${src.title} · ${src.org}` : r.src,
      link: r.osm ? { href: `${PAGE.osm}${r.osm}`, text: `OSM ${r.osm}` } : src ? { href: src.page, text: new URL(src.page).host } : undefined,
      note: notes || undefined,
    };
  }
  /** Sources of the nationwide layer, by id (filled once it loads). */
  thSources = new Map<string, { title: string; org: string; page: string }>();
  thPumps() { return loadThaiPumps().then((d) => { for (const x of d.sources) this.thSources.set(x.id, x); if (!this.thSources.has('rid')) this.thSources.set('rid', this.thSources.get('bma')!); return d; }); }

  // ---------------------------------------------------------------- clicks
  /** A card for a graphic or feature the map hit, or null when it is not one of these layers. */
  async cardFor(graphic: Graphic, lon: number, lat: number): Promise<InfoCard | null> {
    const a = (graphic.attributes || {}) as Record<string, unknown>;
    const key = a.xk as ExtraKey | undefined;
    if (key) {
      const r = this.recs.get(key)?.[a.xi as number];
      if (key === 'pastFlood') {
        const id = a.xi as number, dm = this.meta.districts[id - 1];
        return { title: dm ? (getLang() === 'th' ? dm.th : dm.en) : '', kind: 'district', rows: await this.districtRows(id), lon, lat, source: 'BMA GIS · Traffy Fondue', note: L('Reports depend on how many people live and report there, so they show where flooding was noticed, not its depth.', 'จำนวนแจ้งขึ้นกับจำนวนคนที่อยู่และแจ้ง จึงบอกว่าพบน้ำท่วมที่ไหน ไม่ได้บอกความลึก') };
      }
      if (!r) return null;
      if (key === 'bmaPumps') return this.pumpCard(r as PumpRec);
      if (key === 'bmaGates') return this.gateCard(r as GateRec);
      if (key === 'bmaPonds') return this.pondCard(r as PondRec);
      if (key === 'bmaGauges') return this.gaugeCard(r as GaugeRec);
      if (key === 'twLevels') return this.levelCard(r as WaterLevelStation);
      if (key === 'twRain') return this.rainCard(r as RainStation);
      if (key === 'thPumps') return this.thPumpCard(r as ThPumpProps & { lon: number; lat: number });
      if (key === 'bmaTunnels' || key === 'bmaWeak') {
        const x = r as LineRec;
        const title = x.name || (x.kind === 'tunnel' ? L('Drainage tunnel', 'อุโมงค์ระบายน้ำ') : x.kind === 'wall' ? L('Flood wall', 'แนวคันกั้นน้ำ') : L('Flood weak point', 'จุดอ่อนน้ำท่วม'));
        return { title, kind: x.kind, rows: x.rows, lon, lat, source: `BMA GIS (${x.src})` };
      }
      return null;
    }
    const layer = graphic.layer as FeatureLayer | null;
    const lk = layer ? this.leaves.get(layer) : undefined;
    if (lk === 'bmaPipes') return this.pipeCard(a, lon, lat);
    if (lk === 'bmaCanals') {
      const w = n(a.WIDTH_M), d = n(a.DEEP_M), len = n(a.LENGTH_M);
      const rows: CardRow[] = [
        { k: L('Width', 'ความกว้าง'), v: w ? `${w} m` : L('not given', 'ไม่ระบุ'), tag: w ? 'observed' : undefined },
        { k: L('Depth', 'ความลึก'), v: d ? `${d} m` : L('not given', 'ไม่ระบุ'), tag: d ? 'observed' : undefined },
        ...(len ? [{ k: L('Length', 'ความยาว'), v: `${fmt(len / 1000, 1)} km`, tag: 'observed' as Tag }] : []),
      ];
      return { title: s(a.KHONG_NAME) || L('Canal', 'คลอง'), kind: 'canal', rows, lon, lat, source: 'BMA GIS (Drainage/6)', note: L('Canals carry street drainage to pumping stations; their capacity also depends on the water level downstream.', 'คลองรับน้ำจากท่อระบายไปยังสถานีสูบน้ำ ความสามารถระบายขึ้นกับระดับน้ำปลายทางด้วย') };
    }
    if (lk === 'osmRivers') {
      const name = getLang() === 'th' ? s(a.name) || s(a.name_en) : s(a.name_en) || s(a.name);
      const rows: CardRow[] = [{ k: L('Type', 'ประเภท'), v: s(a.waterway) || '–' }];
      if (s(a.width)) rows.push({ k: L('Width', 'ความกว้าง'), v: `${s(a.width)} m`, tag: 'observed' });
      if (s(a.intermittent) === 'yes') rows.push({ k: L('Flow', 'การไหล'), v: L('dries up at times', 'มีน้ำเป็นบางช่วง') });
      return { title: name || L('Waterway', 'ลำน้ำ'), kind: 'river', rows, lon, lat, source: '© OpenStreetMap contributors (Esri OSM Asia layer)', note: L('Switch on "water levels (live)" to see how full nearby rivers are now.', 'เปิดชั้น "ระดับน้ำ (สด)" เพื่อดูว่าแม่น้ำใกล้เคียงมีน้ำมากแค่ไหนตอนนี้') };
    }
    return null;
  }

  private pipeCard(a: Record<string, unknown>, lon: number, lat: number): InfoCard {
    const dia = n(a.DIMENSION), len = n(a.LENGTH), b1 = n(a.F_EL_BOTT), b2 = n(a.T_EL_BOTT);
    const rows: CardRow[] = [
      { k: L('Diameter', 'ขนาดท่อ'), v: dia ? `${fmt(dia, 2)} m${s(a.DIM_TYPE) ? ` (${s(a.DIM_TYPE)})` : ''}` : '–', tag: 'observed' },
      { k: L('Pipe', 'ประเภท'), v: s(a.PIPE_TYPE) || '–' },
      ...(len ? [{ k: L('Length', 'ความยาว'), v: `${fmt(len)} m`, tag: 'observed' as Tag }] : []),
    ];
    if (b1 !== null && b2 !== null) rows.push({ k: L('Pipe bottom, start → end', 'ระดับท้องท่อ ต้น → ปลาย'), v: `${fmt(b1, 2)} → ${fmt(b2, 2)} m`, tag: 'observed' });
    const g1 = n(a.F_EL_GRND);
    if (g1 !== null) rows.push({ k: L('Ground at start', 'ระดับพื้นต้นท่อ'), v: `${fmt(g1, 2)} m`, tag: 'observed' });
    // a full, clean pipe at its own slope (Manning, n = 0.013): only a rough upper bound
    if (dia && len && b1 !== null && b2 !== null && b1 > b2 && len > 5) {
      const S = (b1 - b2) / len, A = Math.PI * dia * dia / 4, R = dia / 4;
      const q = (1 / 0.013) * A * R ** (2 / 3) * Math.sqrt(S);
      rows.push({ k: L('Rough full-pipe capacity', 'ความจุท่อเต็มโดยประมาณ'), v: `${fmt(q, 2)} m³/s (${L('slope', 'ความชัน')} 1:${fmt(1 / S)})`, tag: 'derived' });
    }
    if (s(a.OWNER) || s(a.YEAR)) rows.push({ k: L('Owner, year', 'เจ้าของ, ปี'), v: [s(a.OWNER), s(a.YEAR)].filter(Boolean).join(', ') });
    return {
      title: s(a.NAME) || L('Drain pipe', 'ท่อระบายน้ำ'), kind: 'pipe', rows, lon, lat, source: 'BMA GIS (Drainage/5)',
      note: L('The capacity is a textbook estimate for a clean pipe running full; real flow depends on silt, inlets and the water level where it empties.', 'ความจุเป็นค่าประมาณตามสูตรสำหรับท่อสะอาดที่ไหลเต็มท่อ การไหลจริงขึ้นกับตะกอน ช่องรับน้ำ และระดับน้ำที่ปลายท่อ'),
    };
  }

  /** Nearby live readings for a point anywhere in Thailand. */
  async nearbyRows(lon: number, lat: number): Promise<CardRow[]> {
    const rows: CardRow[] = [];
    try {
      const wl = await loadWaterLevels();
      let best: WaterLevelStation | null = null, bd = Infinity;
      for (const r of wl) { const d = kmBetween([lon, lat], [r.lon, r.lat]); if (d < bd) { bd = d; best = r; } }
      if (best && bd < 40) rows.push({ k: L('Nearest river gauge', 'สถานีระดับน้ำใกล้สุด'), v: `${pick(best.name)} · ${fmt(bd, 1)} km · ${best.pct !== null ? `${fmt(best.pct)}% ${levelText(best.pct)}` : best.msl !== null ? `${fmt(best.msl, 2)} m` : '–'}`, tag: 'observed' });
    } catch { /* ThaiWater not available */ }
    const pumps = this.recs.get('thPumps') as (ThPumpProps & { lon: number; lat: number })[] | undefined;
    if (pumps?.length) {
      let best: (typeof pumps)[number] | null = null, bd = Infinity;
      for (const r of pumps) { if (r.count) continue; const d = kmBetween([lon, lat], [r.lon, r.lat]); if (d < bd) { bd = d; best = r; } }
      if (best && bd < 30) rows.push({ k: L('Nearest listed pumping station', 'สถานีสูบน้ำใกล้สุดที่มีรายชื่อ'), v: `${best.name} · ${fmt(bd, 1)} km${best.loc !== 'exact' ? L(' (approx.)', ' (โดยประมาณ)') : ''}`, tag: best.loc === 'exact' ? 'observed' : 'derived' });
    }
    if (this.status.get('twRain')?.state === 'ok') {
      const rain = this.recs.get('twRain') as RainStation[] | undefined;
      if (rain?.length) {
        let best: RainStation | null = null, bd = Infinity;
        for (const r of rain) { const d = kmBetween([lon, lat], [r.lon, r.lat]); if (d < bd) { bd = d; best = r; } }
        if (best && bd < 25) rows.push({ k: L('Nearest rain gauge, 24 h', 'ฝน 24 ชม. สถานีใกล้สุด'), v: `${fmt(best.mm, 1)} mm · ${fmt(bd, 1)} km`, tag: 'observed' });
      }
    }
    return rows;
  }

  /** Water-level stations and rain gauges for the Data tab. */
  waterLevels() { return loadWaterLevels(); }
}
