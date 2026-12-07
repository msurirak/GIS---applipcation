// Preset values for the simulator. Numbers come from public BMA figures where they exist
// (design rain 60 -> 80 mm/h, ~1,200 m3/s pumping, 7 tunnels ~155 m3/s, 13.71 million m3 retention)
// and are rough estimates otherwise. Everything here can be changed in the app.

export type Profile = 'steady' | 'peak';

export interface RainZoneDef {
  id: string;
  kind: 'city' | 'districts' | 'polygon' | 'paint';
  districts?: number[]; // district ids, for kind 'districts'
  rings?: number[][][]; // lon/lat rings, for kind 'polygon'
  paint?: RainPaint; // painted rain (mm/h per paint cell), for kind 'paint'
  label?: string;
  rate: number; // mm/h (peak rate for the 'peak' profile)
  startH: number;
  durationH: number;
  profile: Profile;
  color: string;
}

/** Rain painted with the brush: mm/h on a lon/lat grid (the same grid as the quick city model). */
export interface RainPaint { nx: number; ny: number; lon0: number; lat1: number; cell: number; data: Float32Array }

export interface DrainageSettings {
  pipeDesign: number; // mm/h of rain the street drains are built for
  pumpTotal: number; // m3/s, all pumps + tunnels + gates
  tunnelsOn: boolean;
  initialFill: number; // 0..1 canal level before the rain
}

export interface RiverSettings {
  stage: number; // Chao Phraya level, m above mean sea level
  sea: number; // Gulf level
  dikeCrest: number; // flood wall top
}

// Rain-zone outlines; no blues, because blue on the map means water.
export const ZONE_COLORS = ['#a855f7', '#f97316', '#14b8a6', '#ec4899', '#eab308', '#22c55e', '#ef4444', '#64748b'];

// District ids follow public/sim/grid.json (order of the source layer).
export const D = {
  PhraNakhon: 1, Dusit: 2, NongChok: 3, BangRak: 4, BangKhen: 5, BangKapi: 6, PathumWan: 7, PomPrap: 8,
  PhraKhanong: 9, MinBuri: 10, LatKrabang: 11, YanNawa: 12, Samphanthawong: 13, PhayaThai: 14, ThonBuri: 15,
  BangkokYai: 16, HuaiKhwang: 17, KhlongSan: 18, TalingChan: 19, BangkokNoi: 20, BangKhunThian: 21,
  PhasiCharoen: 22, NongKhaem: 23, RatBurana: 24, BangPhlat: 25, DinDaeng: 26, BuengKum: 27, Sathon: 28,
  BangSue: 29, Chatuchak: 30, BangKhoLaem: 31, Prawet: 32, KhlongToei: 33, SuanLuang: 34, ChomThong: 35,
  DonMueang: 36, Ratchathewi: 37, LatPhrao: 38, Vadhana: 39, BangKhae: 40, LakSi: 41, SaiMai: 42,
  KhanNaYao: 43, SaphanSung: 44, WangThonglang: 45, KhlongSamWa: 46, BangNa: 47, ThawiWatthana: 48,
  ThungKhru: 49, BangBon: 50,
} as const;

const EAST = [D.MinBuri, D.KhlongSamWa, D.SaphanSung, D.NongChok, D.LatKrabang, D.KhanNaYao, D.BuengKum, D.SuanLuang, D.Prawet, D.BangKapi];
const NORTH_CENTRAL = [D.Chatuchak, D.LatPhrao, D.BangKhen, D.DinDaeng, D.HuaiKhwang, D.PhayaThai, D.BangSue, D.WangThonglang];
const SUKHUMVIT = [D.KhlongToei, D.Vadhana, D.PhraKhanong, D.BangNa, D.SuanLuang, D.Prawet, D.PathumWan, D.HuaiKhwang];

export interface RainPreset { id: string; en: string; th: string; hours: number; zones: () => RainZoneDef[] }

let zoneCounter = 0;
export const newZoneId = () => `z${Date.now().toString(36)}${(zoneCounter++).toString(36)}`;
const zone = (p: Omit<RainZoneDef, 'id' | 'color'>, i: number): RainZoneDef => ({ id: newZoneId(), color: ZONE_COLORS[i % ZONE_COLORS.length], ...p });

export const RAIN_PRESETS: RainPreset[] = [
  {
    id: 'shower', en: 'Light shower (20 mm/h, 1 h)', th: 'ฝนเบา (20 มม./ชม. 1 ชม.)', hours: 4,
    zones: () => [zone({ kind: 'city', rate: 20, startH: 0, durationH: 1, profile: 'steady', label: 'Bangkok' }, 0)],
  },
  {
    id: 'cloudburst', en: 'Afternoon cloudburst (90 mm/h peak, north-central)', th: 'พายุฝนช่วงบ่าย (สูงสุด 90 มม./ชม. เขตเหนือ-กลาง)', hours: 8,
    zones: () => [
      zone({ kind: 'districts', districts: NORTH_CENTRAL, rate: 90, startH: 0.5, durationH: 2, profile: 'peak', label: 'Storm cell' }, 0),
      zone({ kind: 'city', rate: 8, startH: 0, durationH: 3, profile: 'steady', label: 'Light rain everywhere' }, 1),
    ],
  },
  {
    id: 'extreme', en: 'Extreme storm (130 mm/h peak, Sukhumvit)', th: 'พายุรุนแรง (สูงสุด 130 มม./ชม. ย่านสุขุมวิท)', hours: 10,
    zones: () => [zone({ kind: 'districts', districts: SUKHUMVIT, rate: 130, startH: 0.5, durationH: 3, profile: 'peak', label: 'Sukhumvit storm' }, 0)],
  },
  {
    id: 'monsoon', en: 'Monsoon day (25 mm/h for 6 h, city-wide)', th: 'ฝนมรสุม (25 มม./ชม. 6 ชม. ทั้งเมือง)', hours: 18,
    zones: () => [zone({ kind: 'city', rate: 25, startH: 0, durationH: 6, profile: 'steady', label: 'Bangkok' }, 0)],
  },
  {
    id: 'sept2026', en: 'Sept 2026 replay (~300 mm in 48 h east)', th: 'จำลองเหตุการณ์ ก.ย. 2569 (~300 มม. ใน 48 ชม. ฝั่งตะวันออก)', hours: 84,
    // Zones stack, so the east zones are the EXTRA rain on top of the city-wide rain:
    // city ~154 mm (5 mm/h x 24 h + 2 mm/h x 17 h); east +130 mm -> ~284 mm; core east +45 mm -> ~330 mm
    zones: () => [
      zone({ kind: 'city', rate: 5, startH: 0, durationH: 24, profile: 'steady', label: 'Bangkok, day 1' }, 0),
      zone({ kind: 'city', rate: 2, startH: 24, durationH: 17, profile: 'steady', label: 'Bangkok, day 2' }, 1),
      zone({ kind: 'districts', districts: EAST, rate: 4, startH: 0, durationH: 24, profile: 'steady', label: 'Extra in the east, day 1' }, 2),
      zone({ kind: 'districts', districts: EAST, rate: 2, startH: 24, durationH: 17, profile: 'steady', label: 'Extra in the east, day 2' }, 3),
      zone({ kind: 'districts', districts: [D.MinBuri, D.KhlongSamWa, D.SaphanSung, D.KhanNaYao], rate: 45, startH: 14, durationH: 2, profile: 'peak', label: 'Night downpour' }, 4),
    ],
  },
];

export interface DrainagePreset { id: string; en: string; th: string; v: DrainageSettings }
export const DRAINAGE_PRESETS: DrainagePreset[] = [
  { id: 'current', en: 'Current system (80 mm/h, 1,200 m³/s)', th: 'ระบบปัจจุบัน (80 มม./ชม., 1,200 ลบ.ม./วิ)', v: { pipeDesign: 80, pumpTotal: 1200, tunnelsOn: true, initialFill: 0.35 } },
  { id: 'old', en: 'Old design (60 mm/h, 1,000 m³/s)', th: 'มาตรฐานเดิม (60 มม./ชม., 1,000 ลบ.ม./วิ)', v: { pipeDesign: 60, pumpTotal: 1000, tunnelsOn: true, initialFill: 0.35 } },
  { id: 'upgraded', en: 'Upgrade plan (100 mm/h, 2,400 m³/s)', th: 'แผนปรับปรุง (100 มม./ชม., 2,400 ลบ.ม./วิ)', v: { pipeDesign: 100, pumpTotal: 2400, tunnelsOn: true, initialFill: 0.3 } },
  { id: 'power', en: 'Power cut (pumps at 35%, tunnels off)', th: 'ไฟฟ้าดับ (เครื่องสูบ 35%, อุโมงค์ปิด)', v: { pipeDesign: 80, pumpTotal: 420, tunnelsOn: false, initialFill: 0.35 } },
  { id: 'prefilled', en: 'Canals already high (75% full)', th: 'คลองน้ำเต็มอยู่แล้ว (75%)', v: { pipeDesign: 80, pumpTotal: 1200, tunnelsOn: true, initialFill: 0.75 } },
];

export interface ClogPreset { id: string; en: string; th: string; v: number }
export const CLOG_PRESETS: ClogPreset[] = [
  { id: 'clean', en: 'Clean drains (0%)', th: 'ท่อสะอาด (0%)', v: 0 },
  { id: 'typical', en: 'Typical (20% blocked)', th: 'ปกติ (อุดตัน 20%)', v: 0.2 },
  { id: 'poor', en: 'Poor maintenance (45%)', th: 'ดูแลไม่ทั่วถึง (45%)', v: 0.45 },
  { id: 'severe', en: 'Severe blockage (70%)', th: 'อุดตันรุนแรง (70%)', v: 0.7 },
];

export interface RiverPreset { id: string; en: string; th: string; v: RiverSettings }
export const RIVER_PRESETS: RiverPreset[] = [
  { id: 'normal', en: 'Normal river (1.0 m)', th: 'แม่น้ำปกติ (1.0 ม.)', v: { stage: 1.0, sea: 0.4, dikeCrest: 2.8 } },
  { id: 'hightide', en: 'High tide (1.8 m)', th: 'น้ำทะเลหนุน (1.8 ม.)', v: { stage: 1.8, sea: 1.2, dikeCrest: 2.8 } },
  { id: 'north', en: 'Northern runoff + tide (2.5 m)', th: 'น้ำเหนือ + น้ำหนุน (2.5 ม.)', v: { stage: 2.5, sea: 1.3, dikeCrest: 2.8 } },
  { id: 'overtop', en: 'River over the walls (3.0 m)', th: 'น้ำล้นแนวคันกั้น (3.0 ม.)', v: { stage: 3.0, sea: 1.4, dikeCrest: 2.8 } },
];

// Main drainage tunnels. Capacities and routes are approximate (public reports give ~155 m3/s for 7 tunnels).
export interface Tunnel { id: string; en: string; th: string; cap: number; serves: number[]; path: number[][] }
export const TUNNELS: Tunnel[] = [
  { id: 'bangsue', en: 'Khlong Bang Sue tunnel', th: 'อุโมงค์คลองบางซื่อ', cap: 60, serves: [D.Chatuchak, D.BangSue, D.LatPhrao, D.HuaiKhwang], path: [[100.574, 13.823], [100.553, 13.821], [100.532, 13.815], [100.515, 13.812]] },
  { id: 'rama9', en: 'Rama 9 – Ramkhamhaeng tunnel', th: 'อุโมงค์พระราม 9 - รามคำแหง', cap: 60, serves: [D.BangKapi, D.WangThonglang, D.SuanLuang, D.Vadhana, D.HuaiKhwang], path: [[100.612, 13.757], [100.603, 13.737], [100.594, 13.716], [100.582, 13.700]] },
  { id: 'makkasan', en: 'Bueng Makkasan tunnel', th: 'อุโมงค์บึงมักกะสัน', cap: 15, serves: [D.Ratchathewi, D.PathumWan, D.DinDaeng], path: [[100.561, 13.752], [100.547, 13.745], [100.531, 13.741]] },
  { id: 'prem', en: 'Khlong Prem Prachakorn tunnel', th: 'อุโมงค์คลองเปรมประชากร', cap: 20, serves: [D.DonMueang, D.LakSi, D.BangKhen, D.SaiMai], path: [[100.585, 13.905], [100.567, 13.885], [100.547, 13.866], [100.523, 13.853]] },
];

// Urban class per district comes from grid.json: 0 dense core, 1 urban, 2 suburban, 3 semi-rural.
export const RUNOFF = [0.9, 0.78, 0.6, 0.42]; // typical runoff share, used to size street drains
// SCS curve numbers (dense core, urban, suburban, semi-rural fields and ponds); CN_OUTSIDE for land outside Bangkok
export const CN = [95, 90, 83, 74];
export const CN_OUTSIDE = 74;
export const PIPE_FACTOR = [1, 1, 0.75, 0.45];
// How strongly buildings cover the ground per district type, for the street-concentration
// setting: usable surface = 1 / (1 + (concentration - 1) x BUILT)
export const BUILT = [1, 0.85, 0.55, 0.25];

export interface Scenario {
  durationH: number;
  rainPreset: string;
  rain: RainZoneDef[];
  drainagePreset: string;
  drainage: DrainageSettings;
  clogPreset: string;
  clog: number;
  riverPreset: string;
  river: RiverSettings;
  concentration: number; // 1.00 - 2.00: real surface / usable surface where water can stand
  districtOverrides: Record<number, { clog?: number; pumpPct?: number; pipePct?: number }>;
  pumpOverrides: Record<string, number>; // station id -> working share 0..1
  tunnelOverrides: Record<string, boolean>;
  /** raised roads (OpenStreetMap, height from the 30 m elevation) hold and steer water; off = bare ground.
   *  Missing in runs saved before roads were added: those ran on bare ground. */
  roadBanks?: boolean;
}

export function defaultScenario(): Scenario {
  const r = RAIN_PRESETS[1];
  return {
    durationH: r.hours,
    rainPreset: r.id,
    rain: r.zones(),
    drainagePreset: 'current',
    drainage: { ...DRAINAGE_PRESETS[0].v },
    clogPreset: 'typical',
    clog: 0.2,
    riverPreset: 'normal',
    river: { ...RIVER_PRESETS[0].v },
    concentration: 1.5,
    districtOverrides: {},
    pumpOverrides: {},
    tunnelOverrides: {},
    roadBanks: true,
  };
}

/** Rain a zone puts down (mm); for painted rain, at its wettest spot. */
export const totalRainMm = (z: RainZoneDef) => {
  let rate = z.rate;
  if (z.kind === 'paint' && z.paint) { let m = 0; for (const v of z.paint.data) if (v > m) m = v; rate *= m; }
  return z.profile === 'peak' ? (rate * z.durationH) / 2 : rate * z.durationH;
};
