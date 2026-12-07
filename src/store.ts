import type { Lang } from './i18n.ts';
import { defaultScenario, type Scenario } from './sim/presets.ts';

/** Thailand mode's settings */
export interface CountryCfg { rain: 'live' | 50 | 100 | 200; ground: 'dry' | 'normal' | 'wet'; days: 1 | 2 | 3; patch: string | null; pumps: boolean }
function readCountryCfg(): CountryCfg {
  const d: CountryCfg = { rain: 'live', ground: 'normal', days: 2, patch: null, pumps: true };
  try { return { ...d, ...JSON.parse(localStorage.getItem('bfs.country') || '{}') }; } catch { return d; }
}

export type Tab = 'rain' | 'drain' | 'area' | 'results' | 'compare' | 'engine' | 'data';
export type Overlay = 'depth' | 'max' | 'start' | 'duration' | 'cause' | 'district' | 'ground';
export type MapMode =
  | { kind: 'inspect' }
  | { kind: 'zoneDistricts'; zoneId: string }
  | { kind: 'draw'; shape: 'polygon' | 'circle' }
  | { kind: 'areaDistricts' }
  | { kind: 'infra' }
  | { kind: 'simpleDistricts' }
  | { kind: 'paint' };

export interface Layers { canals: boolean; infra: boolean; zones: boolean; risk: boolean; districts: boolean; flood2011: boolean; subdistrict: boolean; flow: boolean; links: boolean; grid: boolean; roads: boolean }

export interface HistoryRow { id: number; label: string; floodedKm2: number; deepest: number; pumped: number }

export interface SimpleCfg {
  step: 1 | 2 | 3;
  districts: number[];
  factor: 1 | 2 | 3; // detailed level: 30, 60 or 90 m cells
  sub: 1 | 2 | 3; // 2 or 3: 15 m or 10 m cells (factor is then 1)
  durationH: number;
  profile: 'steady' | 'peak';
  drains: 'clean' | 'normal' | 'blocked';
  pumps: 'ok' | 'some';
  river: 'normal' | 'high';
  /** a measured Chao Phraya level picked from ThaiWater (overrides the normal / high choice) */
  riverStage?: { stage: number; label: string } | null;
}

export interface AppState {
  lang: Lang;
  simple: boolean; // Simple mode (step by step, paint the rain) or Pro mode (all settings)
  engine: boolean; // Engine view: Pro mode plus the height map and what the solver is doing
  terrain: boolean; // Terrain mode: the ground of all of Thailand coloured by height
  country: boolean; // Thailand mode: the flood model of the whole country
  countryCfg: CountryCfg;
  simpleCfg: SimpleCfg;
  theme: 'light' | 'dark';
  compare: 'swipe' | 'side' | 'off';
  /** what the left map of the Split view shows outside Terrain mode */
  leftMap: 'real' | 'terrain';
  /** Terrain mode's own view: Split (two maps), Swipe (a line on one map) or Off (terrain only) */
  terrainCompare: 'swipe' | 'side' | 'off';
  sidebar: boolean;
  tab: Tab;
  scenario: Scenario;
  area: { mode: 'city' | 'detail'; districts: number[]; factor: 1 | 2 | 3; sub: 1 | 2 | 3 };
  overlay: Overlay;
  frame: number;
  playing: boolean;
  speed: number;
  mapMode: MapMode;
  layers: Layers;
  /** extra data layers (BMA, ThaiWater, OpenStreetMap) that are switched on */
  extra: Record<string, boolean>;
  selectedDistrict: number | null; // for per-district drainage settings
  history: HistoryRow[];
}

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const remember = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

const prefersDark = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;

export const state: AppState = {
  lang: (read('bfs.lang') as Lang) || 'en',
  simple: !['pro', 'engine', 'terrain', 'thailand'].includes(read('bfs.mode') || ''),
  engine: read('bfs.mode') === 'engine',
  terrain: read('bfs.mode') === 'terrain',
  country: read('bfs.mode') === 'thailand',
  countryCfg: readCountryCfg(),
  simpleCfg: { step: 1, districts: [], factor: 2, sub: 1, durationH: 2, profile: 'steady', drains: 'normal', pumps: 'ok', river: 'normal' },
  theme: (read('bfs.theme') as 'light' | 'dark') || (prefersDark ? 'dark' : 'light'),
  compare: (['swipe', 'side', 'off'].includes(read('bfs.compare2') || '') ? read('bfs.compare2') : 'swipe') as 'swipe' | 'side' | 'off',
  leftMap: (read('bfs.left') === 'terrain' ? 'terrain' : 'real') as 'real' | 'terrain',
  terrainCompare: (['swipe', 'side', 'off'].includes(read('bfs.tcompare') || '') ? read('bfs.tcompare') : 'side') as 'swipe' | 'side' | 'off',
  sidebar: true,
  tab: read('bfs.mode') === 'engine' ? 'engine' : 'rain',
  scenario: defaultScenario(),
  area: { mode: 'city', districts: [], factor: 2, sub: 1 },
  overlay: read('bfs.mode') === 'engine' ? 'ground' : 'depth',
  frame: 0,
  playing: false,
  speed: 1,
  mapMode: { kind: 'inspect' },
  layers: { canals: true, infra: true, zones: true, risk: false, districts: true, flood2011: false, subdistrict: false, flow: false, links: false, grid: true, roads: true },
  extra: {},
  selectedDistrict: null,
  history: [],
};

type Topic = 'ui' | 'scenario' | 'frame' | 'overlay' | 'theme' | 'lang' | 'layers' | 'mode' | 'area' | 'compare';
const subs = new Map<Topic, Set<() => void>>();

export function on(topic: Topic, fn: () => void) {
  if (!subs.has(topic)) subs.set(topic, new Set());
  subs.get(topic)!.add(fn);
}
export function emit(...topics: Topic[]) {
  const done = new Set<() => void>();
  for (const tp of topics) for (const fn of subs.get(tp) || []) if (!done.has(fn)) { done.add(fn); fn(); }
}

/** The Split/Swipe/Off choice of the current mode (Terrain mode keeps its own). */
export const compareNow = () => (state.country ? 'off' : state.terrain ? state.terrainCompare : state.compare);
