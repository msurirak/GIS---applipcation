// Sidebar: Rain, Drainage, Area and Results tabs.
import { h, svg, ICONS } from './dom.ts';
import { t, pick, type Key } from '../i18n.ts';
import { state, emit, type Tab } from '../store.ts';
import { type Ctx, districtName, fmt, fmtDepth } from '../ctx.ts';
import { CLOG_PRESETS, DRAINAGE_PRESETS, RAIN_PRESETS, RIVER_PRESETS, TUNNELS, ZONE_COLORS, newZoneId, totalRainMm, type RainZoneDef } from '../sim/presets.ts';
import { summarize, matchRun } from '../analysis.ts';
import { causeCss } from '../colors.ts';
import { CAUSES } from '../sim/engine.ts';
import { areaCells } from '../sim/grid.ts';
import { levelMetres, maxCells } from '../sim/level.ts';
import { comparePanel } from './compare-panel.ts';
import { enginePanel } from './engine-panel.ts';
import { presetsSection, saveSection } from './runs-panel.ts';
import { dataPanel } from './data-panel.ts';
import { terrainPanel } from './terrain-panel.ts';
import { countryPanel } from './country-panel.ts';
import { initRoadsPanel, roadSetting, roadsSection } from './roads-panel.ts';
import { QUICK_RAIN, TMD_CLASSES, fieldGrid, rateFor, typicalWeight } from '../data/rain-pattern.ts';

let ctx: Ctx;
let panel: HTMLElement;
let hoverZone: string | null = null;

export function initPanels(c: Ctx) {
  ctx = c;
  initRoadsPanel(c);
  panel = document.getElementById('panel')!;
  renderTabs();
  renderPanel();
}

const TABS: { id: Tab; icon: string; key: Key; engineOnly?: boolean }[] = [
  { id: 'engine', icon: ICONS.engine, key: 'tab.engine', engineOnly: true },
  { id: 'rain', icon: ICONS.rain, key: 'tab.rain' },
  { id: 'drain', icon: ICONS.pump, key: 'tab.drain' },
  { id: 'area', icon: ICONS.area, key: 'tab.area' },
  { id: 'results', icon: ICONS.chart, key: 'tab.results' },
  { id: 'compare', icon: ICONS.compare, key: 'tab.compare' },
  { id: 'data', icon: ICONS.layers, key: 'tab.data' },
];

let simpleRenderer: (() => HTMLElement) | null = null;
/** Simple mode draws its own step-by-step panel instead of the tabs. */
export function setSimpleRenderer(fn: () => HTMLElement) { simpleRenderer = fn; }

export function renderTabs() {
  const nav = document.getElementById('tabs')!;
  nav.hidden = state.simple || state.terrain || state.country;
  if (state.tab === 'engine' && !state.engine) state.tab = 'rain';
  nav.classList.toggle('many', state.engine);
  nav.replaceChildren(...TABS.filter((tb) => !tb.engineOnly || state.engine).map((tb) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(state.tab === tb.id),
    onclick: () => { state.tab = tb.id; renderTabs(); renderPanel(); },
  }, svg(tb.icon, 18), t(tb.key))));
}

export function renderPanel() {
  const scroll = panel.scrollTop;
  const body = state.country ? countryPanel(ctx) : state.terrain ? terrainPanel(ctx) : state.simple && simpleRenderer ? simpleRenderer()
    : state.tab === 'rain' ? rainPanel() : state.tab === 'drain' ? drainPanel() : state.tab === 'area' ? areaPanel()
      : state.tab === 'compare' ? comparePanel(ctx) : state.tab === 'engine' ? enginePanel(ctx) : state.tab === 'data' ? dataPanel() : resultsPanel();
  panel.replaceChildren(body);
  panel.scrollTop = scroll;
}

// ---------------------------------------------------------------- shared bits
const scenarioChanged = (rerender = false) => { emit('scenario'); if (rerender) renderPanel(); };

export function slider(label: string, value: number, min: number, max: number, step: number, show: (v: number) => string, onInput: (v: number) => void) {
  const val = h('span', { class: 'val' }, show(value));
  const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label });
  input.addEventListener('input', () => { const v = +input.value; val.textContent = show(v); onInput(v); });
  return h('div', { class: 'field' }, h('label', null, h('span', null, label), val), input);
}

function select(label: string, options: { id: string; text: string }[], value: string, onChange: (id: string) => void) {
  const sel = h('select', { 'aria-label': label }, ...options.map((o) => h('option', { value: o.id }, o.text)));
  sel.value = value;
  sel.addEventListener('change', () => onChange(sel.value));
  return h('div', { class: 'field' }, h('div', { class: 'lbl' }, label), sel);
}

function toggle(label: string, checked: boolean, onChange: (v: boolean) => void) {
  const input = h('input', { type: 'checkbox', checked });
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'switch' }, input, h('span', { class: 'track' }, h('span', { class: 'thumb' })), h('span', { class: 'switch-label', style: 'display:inline' }, label));
}

export const sec = (title: string | Node, ...children: (Node | string | null | false)[]) => h('section', { class: 'sec' }, h('h3', null, title), ...children);
const mmh = (v: number) => `${fmt(v)} ${t('unit.mmh')}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

// ---------------------------------------------------------------- Rain
function rainPanel() {
  const s = state.scenario;
  const presetOpts = [...RAIN_PRESETS.map((p) => ({ id: p.id, text: pick(p) })), { id: 'custom', text: t('rain.custom') }];
  const dur = h('input', { type: 'number', min: 1, max: 240, step: 1, value: s.durationH, 'aria-label': t('rain.simulateFor') });
  dur.addEventListener('change', () => { s.durationH = Math.max(1, Math.min(240, +dur.value || 1)); scenarioChanged(); });

  const zones = s.rain.length ? s.rain.map((z) => zoneCard(z)) : [h('p', { class: 'help' }, t('rain.none'))];
  const add = (kind: RainZoneDef['kind'] | 'draw' | 'circle') => async () => {
    const zone: RainZoneDef = { id: newZoneId(), kind: 'city', rate: 60, startH: 0, durationH: 1, profile: 'steady', color: ZONE_COLORS[s.rain.length % ZONE_COLORS.length] };
    if (kind === 'draw' || kind === 'circle') {
      state.mapMode = { kind: 'draw', shape: kind === 'draw' ? 'polygon' : 'circle' };
      emit('mode');
      const rings = await ctx.maps.draw(kind === 'draw' ? 'polygon' : 'circle');
      state.mapMode = { kind: 'inspect' };
      emit('mode');
      if (!rings) return;
      zone.kind = 'polygon'; zone.rings = rings; zone.label = t('rain.shape');
    } else if (kind === 'districts') {
      zone.kind = 'districts'; zone.districts = [];
      state.mapMode = { kind: 'zoneDistricts', zoneId: zone.id };
    } else zone.label = t('rain.city');
    s.rain.push(zone);
    s.rainPreset = 'custom';
    scenarioChanged(true);
    emit('mode');
  };

  return h('div', null,
    presetsSection(ctx, true),
    quickRainSection(),
    sec(t('rain.preset'), select(t('rain.preset'), presetOpts, s.rainPreset, (id) => {
      const p = RAIN_PRESETS.find((x) => x.id === id);
      if (!p) return;
      s.rainPreset = id; s.rain = p.zones(); s.durationH = p.hours;
      scenarioChanged(true);
    }),
    h('div', { class: 'row' }, h('span', { style: 'flex:1' }, t('rain.simulateFor')), dur, h('span', { class: 'note' }, t('common.hours')))),
    sec(t('rain.zones'), h('p', { class: 'help' }, t('rain.zonesHelp')), ...zones,
      h('div', { class: 'grid2', style: 'margin-top:8px' },
        h('button', { class: 'btn small', type: 'button', onclick: add('city') }, svg(ICONS.city, 16), t('rain.addCity')),
        h('button', { class: 'btn small', type: 'button', onclick: add('districts') }, svg(ICONS.pick, 16), t('rain.addDistricts')),
        h('button', { class: 'btn small', type: 'button', onclick: add('draw') }, svg(ICONS.draw, 16), t('rain.addDraw')),
        h('button', { class: 'btn small', type: 'button', onclick: add('circle') }, svg(ICONS.circle, 16), t('rain.addCircle')),
      )),
    sec(t('rain.concentration'),
      slider(t('rain.concentration'), s.concentration, 1, 2, 0.05, (v) => v.toFixed(2), (v) => { s.concentration = v; scenarioChanged(); }),
      h('p', { class: 'help' }, t('rain.concentrationHelp'))),
  );
}

const Lq = (en: string, th: string) => pick({ en, th });
let quickPattern: 'typical' | 'even' = 'typical';

/** One-click rain at the Thai Meteorological Department's classes, spread where it usually rains more. */
export function quickRainButtons(onPick: (q: (typeof QUICK_RAIN)[number], field: (lon: number, lat: number) => number) => void) {
  const pattern = h('div', { class: 'seg full', style: 'margin-bottom:8px' },
    ...([['typical', Lq('Where it usually rains more', 'ตามพื้นที่ที่ฝนมักตกมาก')], ['even', Lq('Same everywhere', 'เท่ากันทุกที่')]] as const).map(([v, label]) => h('button', {
      type: 'button', 'aria-pressed': String(quickPattern === v), onclick: () => { quickPattern = v; renderPanel(); },
    }, label)));
  const grid = h('div', { class: 'grid2 quick' }, ...QUICK_RAIN.map((q) => {
    const cls = TMD_CLASSES.find((c) => c.id === q.id)!;
    const rate = rateFor(q.totalMm, q.hours, q.profile);
    return h('button', { class: 'btn small', type: 'button', onclick: () => onPick(q, (lon, lat) => rate * (quickPattern === 'typical' ? typicalWeight(lon, lat) : 1)) },
      h('span', { class: 'dot', style: `background:rgb(${cls.color.join(',')})` }), h('span', null, h('strong', null, pick(cls)), h('small', null, ` ${q.totalMm} ${Lq('mm in', 'มม. ใน')} ${q.hours} ${t('unit.h')}`)));
  }));
  return h('div', null, pattern, grid,
    h('p', { class: 'help' }, quickPattern === 'typical'
      ? Lq('Heavier where 2025 rain gauges (BMA, HII) caught more rain (×0.6–1.5). Classes: TMD daily rain — light up to 10 mm, moderate 10–35, heavy 35–90, very heavy over 90.', 'ฝนหนักขึ้นในพื้นที่ที่สถานีวัดฝนปี 2568 (กทม., สสน.) วัดได้มาก (×0.6–1.5) ระดับตามกรมอุตุนิยมวิทยา: เล็กน้อยไม่เกิน 10 มม. ปานกลาง 10–35 หนัก 35–90 หนักมากเกิน 90')
      : Lq('The same amount everywhere. Classes: TMD daily rain — light up to 10 mm, moderate 10–35, heavy 35–90, very heavy over 90.', 'ปริมาณเท่ากันทุกพื้นที่ ระดับตามกรมอุตุนิยมวิทยา: เล็กน้อยไม่เกิน 10 มม. ปานกลาง 10–35 หนัก 35–90 หนักมากเกิน 90')));
}

function quickRainSection() {
  const g = ctx.meta.coarse;
  return sec(Lq('Ready-made rain (no drawing)', 'ฝนสำเร็จรูป (ไม่ต้องวาด)'), quickRainButtons((q, field) => {
    const s = state.scenario;
    const cls = TMD_CLASSES.find((c) => c.id === q.id)!;
    s.rain = [{ id: newZoneId(), kind: 'paint', paint: { nx: g.nx, ny: g.ny, lon0: g.lon0, lat1: g.lat1, cell: g.cell, data: fieldGrid(g, field) }, rate: 1, startH: 0, durationH: q.hours, profile: q.profile, color: '#0ea5e9', label: `${pick(cls)} · ${q.totalMm} mm` }];
    s.rainPreset = 'custom';
    s.durationH = Math.max(6, Math.ceil(q.hours * 3));
    scenarioChanged(true);
  }));
}

function zoneCard(z: RainZoneDef) {
  const s = state.scenario;
  const total = h('span', { class: 'total' }, t('rain.total', { mm: fmt(totalRainMm(z)) }));
  const touch = () => { s.rainPreset = 'custom'; total.textContent = t('rain.total', { mm: fmt(totalRainMm(z)) }); emit('scenario'); };
  const name = h('input', { class: 'name', value: z.label || '', 'aria-label': 'Zone name' });
  name.addEventListener('change', () => { z.label = name.value; touch(); });
  const where = z.kind === 'city' ? t('rain.city') : z.kind === 'districts' ? t('rain.districts', { n: z.districts?.length || 0 }) : z.kind === 'paint' ? Lq('Rain pattern over the map', 'รูปแบบฝนทั่วแผนที่') : t('rain.shape');
  const num = (key: Key, v: number, set: (x: number) => void) => {
    const inp = h('input', { type: 'number', min: 0, max: 240, step: 0.5, value: v });
    inp.addEventListener('change', () => { set(Math.max(0, +inp.value || 0)); touch(); });
    return h('label', null, `${t(key)} (${t('common.hours')})`, inp);
  };
  const prof = h('div', { class: 'seg full' },
    ...(['steady', 'peak'] as const).map((p) => h('button', {
      type: 'button', 'aria-pressed': String(z.profile === p),
      onclick: () => { z.profile = p; touch(); renderPanel(); },
    }, t(p === 'steady' ? 'rain.steady' : 'rain.peak'))));
  const card = h('div', { class: `zone${hoverZone === z.id ? ' hl' : ''}` },
    h('div', { class: 'zone-head' },
      h('span', { class: 'sw', style: `background:${z.color}` }), name, total,
      h('button', { class: 'del', type: 'button', title: t('common.delete'), 'aria-label': t('common.delete'), onclick: () => {
        s.rain = s.rain.filter((x) => x.id !== z.id); s.rainPreset = 'custom';
        if (state.mapMode.kind === 'zoneDistricts' && state.mapMode.zoneId === z.id) { state.mapMode = { kind: 'inspect' }; emit('mode'); }
        scenarioChanged(true);
      } }, svg(ICONS.close, 15))),
    h('div', { class: 'meta' }, h('span', null, where),
      z.kind === 'districts' ? h('button', { class: 'btn small', type: 'button', onclick: () => { state.mapMode = { kind: 'zoneDistricts', zoneId: z.id }; emit('mode'); } }, t('rain.edit')) : null),
    z.kind === 'paint' ? slider(Lq('Strength', 'ความแรง'), z.rate, 0, 3, 0.05, (v) => `×${v.toFixed(2)}`, (v) => { z.rate = v; touch(); })
      : slider(t('rain.rate'), z.rate, 0, 200, 1, mmh, (v) => { z.rate = v; touch(); }),
    h('div', { class: 'times' }, num('rain.start', z.startH, (v) => { z.startH = v; }), num('rain.length', z.durationH, (v) => { z.durationH = Math.max(0.25, v); })),
    prof,
  );
  card.addEventListener('mouseenter', () => { hoverZone = z.id; ctx.maps.renderZones(s.rain, z.id); });
  card.addEventListener('mouseleave', () => { hoverZone = null; ctx.maps.renderZones(s.rain, null); });
  return card;
}

// ---------------------------------------------------------------- Drainage
function drainPanel() {
  const s = state.scenario;
  const custom = { id: 'custom', text: t('rain.custom') };
  const d = s.drainage;
  const sel = state.selectedDistrict;
  const changed = () => { s.drainagePreset = 'custom'; scenarioChanged(); };

  const overrides: Node[] = [];
  for (const [id, pctv] of Object.entries(s.pumpOverrides)) {
    const p = ctx.meta.pumps.find((x) => x.id === id);
    if (!p || pctv >= 1) continue;
    overrides.push(h('div', { class: 'override' }, h('span', null, `${t('insp.pump')}: ${p.name || p.nameEn}`), h('b', { class: pctv > 0 ? '' : 'up' }, pctv > 0 ? t('drain.pumpHalf') : t('drain.pumpBroken'))));
  }
  for (const [id, o] of Object.entries(s.districtOverrides)) {
    const parts = [o.clog !== undefined ? `${t('drain.clog')} ${pct(o.clog)}` : '', o.pumpPct !== undefined ? `${t('drain.districtPump')} ${pct(o.pumpPct)}` : '', o.pipePct !== undefined ? `${t('drain.districtPipe')} ${pct(o.pipePct)}` : ''].filter(Boolean);
    if (parts.length) overrides.push(h('div', { class: 'override' }, h('b', null, districtName(ctx.meta, +id)), h('span', { class: 'note' }, parts.join(' · '))));
  }

  const editing = state.mapMode.kind === 'infra';
  return h('div', null,
    sec(t('drain.preset'),
      select(t('drain.preset'), [...DRAINAGE_PRESETS.map((p) => ({ id: p.id, text: pick(p) })), custom], s.drainagePreset, (id) => {
        const p = DRAINAGE_PRESETS.find((x) => x.id === id); if (!p) return;
        s.drainagePreset = id; s.drainage = { ...p.v }; scenarioChanged(true);
      }),
      slider(t('drain.pipe'), d.pipeDesign, 20, 160, 5, mmh, (v) => { d.pipeDesign = v; changed(); }),
      slider(t('drain.pumps'), d.pumpTotal, 0, 3000, 50, (v) => `${fmt(v)} ${t('unit.m3s')}`, (v) => { d.pumpTotal = v; changed(); }),
      slider(t('drain.canalStart'), d.initialFill, 0, 1, 0.05, pct, (v) => { d.initialFill = v; changed(); }),
      h('div', { class: 'field' }, h('div', { class: 'lbl' }, t('drain.tunnels')),
        ...TUNNELS.map((tn) => h('div', { class: 'tunnel' }, h('span', null, `${pick(tn)} · ${tn.cap} ${t('unit.m3s')}`),
          toggle('', s.tunnelOverrides[tn.id] ?? d.tunnelsOn, (v) => { s.tunnelOverrides[tn.id] = v; changed(); ctx.maps.renderInfra(); })))),
    ),
    roadSetting(toggle, () => scenarioChanged()),
    sec(t('drain.clogPreset'),
      select(t('drain.clogPreset'), [...CLOG_PRESETS.map((p) => ({ id: p.id, text: pick(p) })), custom], s.clogPreset, (id) => {
        const p = CLOG_PRESETS.find((x) => x.id === id); if (!p) return;
        s.clogPreset = id; s.clog = p.v; scenarioChanged(true);
      }),
      slider(t('drain.clog'), s.clog, 0, 0.9, 0.05, pct, (v) => { s.clog = v; s.clogPreset = 'custom'; scenarioChanged(); }),
    ),
    sec(t('drain.riverPreset'),
      select(t('drain.riverPreset'), [...RIVER_PRESETS.map((p) => ({ id: p.id, text: pick(p) })), custom], s.riverPreset, (id) => {
        const p = RIVER_PRESETS.find((x) => x.id === id); if (!p) return;
        s.riverPreset = id; s.river = { ...p.v }; scenarioChanged(true);
      }),
      slider(t('drain.stage'), s.river.stage, 0.5, 3.5, 0.1, (v) => `${v.toFixed(1)} ${t('unit.m')}`, (v) => { s.river.stage = v; s.riverPreset = 'custom'; scenarioChanged(); }),
      slider(t('drain.sea'), s.river.sea, 0, 2.5, 0.1, (v) => `${v.toFixed(1)} ${t('unit.m')}`, (v) => { s.river.sea = v; s.riverPreset = 'custom'; scenarioChanged(); }),
      slider(t('drain.wall'), s.river.dikeCrest, 2, 4, 0.1, (v) => `${v.toFixed(1)} ${t('unit.m')}`, (v) => { s.river.dikeCrest = v; s.riverPreset = 'custom'; scenarioChanged(); }),
    ),
    sec(t('drain.editMap'),
      h('p', { class: 'help' }, t('drain.editHint')),
      h('button', { class: 'btn block', type: 'button', 'aria-pressed': String(editing), onclick: () => {
        state.mapMode = editing ? { kind: 'inspect' } : { kind: 'infra' };
        if (editing) state.selectedDistrict = null;
        emit('mode'); renderPanel();
      } }, svg(ICONS.pump, 16), t('drain.editMap')),
      sel ? districtCard(sel) : null,
      h('div', { style: 'margin-top:10px' }, h('div', { class: 'lbl', style: 'font-size:13px;margin-bottom:4px' }, t('drain.overrides')),
        ...(overrides.length ? overrides : [h('p', { class: 'note' }, t('drain.noOverrides'))])),
      overrides.length ? h('button', { class: 'btn small', type: 'button', style: 'margin-top:8px', onclick: () => {
        s.pumpOverrides = {}; s.districtOverrides = {}; s.tunnelOverrides = {}; state.selectedDistrict = null;
        ctx.maps.renderInfra(); scenarioChanged(true);
      } }, t('drain.resetAll')) : null,
      h('p', { class: 'note', style: 'margin-top:10px' }, t('drain.approx')),
    ),
  );
}

function districtCard(id: number) {
  const s = state.scenario;
  const o = (s.districtOverrides[id] ||= {});
  const set = () => { s.drainagePreset = 'custom'; emit('scenario'); };
  return h('div', { class: 'dcard', style: 'margin-top:10px' },
    h('h4', null, districtName(ctx.meta, id), h('button', { class: 'btn small', type: 'button', onclick: () => { delete s.districtOverrides[id]; state.selectedDistrict = null; scenarioChanged(true); } }, t('drain.useCity'))),
    slider(t('drain.districtClog'), o.clog ?? s.clog, 0, 0.9, 0.05, pct, (v) => { o.clog = v; set(); }),
    slider(t('drain.districtPump'), o.pumpPct ?? 1, 0, 2, 0.05, pct, (v) => { o.pumpPct = v; set(); }),
    slider(t('drain.districtPipe'), o.pipePct ?? 1, 0.25, 2, 0.05, pct, (v) => { o.pipePct = v; set(); }),
  );
}

// ---------------------------------------------------------------- Area
/** Rough run time in the browser (measured: ~75 ns per detailed cell and step, the 180 m city
 *  level alongside; typical time steps measured in the September 2026 replay). Only used to set
 *  expectations. */
export function estimateSeconds(cells: number, factor: 1 | 2 | 3 | 6, hours: number, sub: 1 | 2 | 3 = 1) {
  const dt = sub === 3 ? 2.2 : sub === 2 ? 3.5 : factor === 1 ? 7 : factor === 2 ? 13 : factor === 3 ? 20 : 45;
  const city = 121_176 * ((hours * 3600) / 45) * 60e-9;
  const detail = factor === 6 ? 0 : cells * ((hours * 3600) / dt) * 75e-9;
  return Math.max(1, Math.round((city + detail) * 1.3));
}

const fmtTime = (sec: number) => (sec < 120 ? `${fmt(sec)} ${t('unit.s')}` : sec < 7200 ? `${fmt(sec / 60)} ${t('unit.min')}` : `${fmt(sec / 3600, 1)} ${t('unit.h')}`);

/** Choice of the detailed level (90 / 60 / 30 / 15 / 10 m) with cell count, time and a size check. */
export function lodPicker(districts: number[], factor: 1 | 2 | 3, hours: number, onPick: (f: 1 | 2 | 3, sub: 1 | 2 | 3) => void, sub: 1 | 2 | 3 = 1) {
  const opts = [
    { f: 3, s: 1, key: 'lod.fast' }, { f: 2, s: 1, key: 'lod.normal' }, { f: 1, s: 1, key: 'lod.fine' },
    { f: 1, s: 2, key: 'lod.finer' }, { f: 1, s: 3, key: 'lod.finest' },
  ] as const;
  const seg = h('div', { class: 'seg full lod five' }, ...opts.map((o) => {
    const big = districts.length > 0 && areaCells(ctx.meta, districts, o.f, o.s) > maxCells(o.f, o.s);
    const on = factor === o.f && sub === o.s;
    return h('button', { type: 'button', 'aria-pressed': String(on), disabled: big, title: big ? t('area.tooBig') : '', onclick: () => onPick(o.f, o.s) },
      h('b', null, `${levelMetres(o.f, o.s)} m`), h('small', null, t(o.key)));
  }));
  const cells = areaCells(ctx.meta, districts, factor, sub);
  const big = cells > maxCells(factor, sub);
  return h('div', { class: 'field' }, h('div', { class: 'lbl' }, t('area.resolution')), seg,
    districts.length ? h('p', { class: big ? 'help up' : 'help', style: 'margin-top:8px' }, big ? t('area.tooBig') : t('area.estimate', { cells: fmt(cells), s: fmtTime(estimateSeconds(cells, factor, hours, sub)) })) : null,
    sub > 1 ? h('p', { class: 'note' }, t('lod.subNote')) : null);
}

function areaPanel() {
  const a = state.area;
  const opt = (mode: 'city' | 'detail', title: Key, help: Key) => {
    const input = h('input', { type: 'radio', name: 'area', checked: a.mode === mode });
    input.addEventListener('change', () => {
      a.mode = mode;
      if (mode === 'detail' && !a.districts.length) state.mapMode = { kind: 'areaDistricts' };
      if (mode === 'city' && state.mapMode.kind === 'areaDistricts') state.mapMode = { kind: 'inspect' };
      emit('area', 'mode'); renderPanel();
    });
    return h('label', { class: `opt${a.mode === mode ? ' on' : ''}` }, input, h('b', null, t(title)), h('p', null, t(help)));
  };
  const picking = state.mapMode.kind === 'areaDistricts';
  const hours = state.scenario.durationH;
  return h('div', null,
    sec(t('area.title'), opt('city', 'area.city', 'area.cityHelp'), opt('detail', 'area.detail', 'area.detailHelp'),
      a.mode === 'city' ? h('p', { class: 'help' }, t('area.cityEstimate', { s: fmtTime(estimateSeconds(0, 6, hours)) })) : null),
    a.mode === 'detail' ? sec(t('area.selected'),
      lodPicker(a.districts, a.factor, hours, (f, sb) => { a.factor = f; a.sub = sb; emit('area'); renderPanel(); }, a.sub),
      h('div', { class: 'chips', style: 'margin-bottom:10px' },
        ...(a.districts.length ? a.districts.map((id) => h('span', { class: 'chip' }, districtName(ctx.meta, id),
          h('button', { class: 'x', type: 'button', 'aria-label': 'remove', onclick: () => { a.districts = a.districts.filter((x) => x !== id); emit('area'); renderPanel(); } }, svg(ICONS.close, 12)))) : [h('span', { class: 'note' }, t('area.none'))])),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', type: 'button', 'aria-pressed': String(picking), onclick: () => { state.mapMode = picking ? { kind: 'inspect' } : { kind: 'areaDistricts' }; emit('mode'); renderPanel(); } }, svg(ICONS.pick, 15), t('area.pick')),
        a.districts.length ? h('button', { class: 'btn small', type: 'button', onclick: () => { a.districts = []; emit('area'); renderPanel(); } }, t('area.clear')) : null),
      h('p', { class: 'help' }, t('area.pickHint')),
    ) : null,
  );
}

// ---------------------------------------------------------------- Results
const FIX: Record<number, { key: Key; apply: () => void }> = {
  0: { key: 'fix.rain', apply: () => { const d = state.scenario.drainage; d.pipeDesign = Math.min(160, d.pipeDesign + 25); state.scenario.drainagePreset = 'custom'; } },
  1: { key: 'fix.clog', apply: () => { state.scenario.clog = 0; state.scenario.clogPreset = 'clean'; state.scenario.districtOverrides = Object.fromEntries(Object.entries(state.scenario.districtOverrides).map(([k, v]) => [k, { ...v, clog: 0 }])); } },
  2: { key: 'fix.canal', apply: () => { const d = state.scenario.drainage; d.pumpTotal = Math.min(4000, d.pumpTotal * 2); state.scenario.drainagePreset = 'custom'; } },
  3: { key: 'fix.river', apply: () => { state.scenario.river = { stage: 1.0, sea: 0.4, dikeCrest: Math.max(2.8, state.scenario.river.dikeCrest) }; state.scenario.riverPreset = 'normal'; } },
  4: { key: 'fix.lowland', apply: () => { state.scenario.drainage.initialFill = 0.2; state.scenario.drainagePreset = 'custom'; } },
};

// In Simple mode only the three easy choices can change, so only offer fixes that map onto them.
const SIMPLE_FIX: Record<number, { key: Key; can: () => boolean; apply: () => void }> = {
  1: { key: 'fix.clog', can: () => state.simpleCfg.drains !== 'clean', apply: () => { state.simpleCfg.drains = 'clean'; } },
  2: { key: 'fix.pumpsRepair', can: () => state.simpleCfg.pumps !== 'ok', apply: () => { state.simpleCfg.pumps = 'ok'; } },
  3: { key: 'fix.river', can: () => state.simpleCfg.river !== 'normal', apply: () => { state.simpleCfg.river = 'normal'; } },
};

function fixButton(c: number) {
  if (state.simple) {
    const f = SIMPLE_FIX[c];
    if (!f || !f.can()) return null;
    return h('button', { class: 'btn small', type: 'button', onclick: () => { f.apply(); ctx.run(); } }, `${t('res.tryFix')}: ${t(f.key)}`);
  }
  return h('button', { class: 'btn small', type: 'button', onclick: () => { FIX[c].apply(); emit('scenario'); ctx.maps.renderInfra(); ctx.run(); } }, `${t('res.tryFix')}: ${t(FIX[c].key)}`);
}

function matchSection(r: NonNullable<Ctx['client']['result']>) {
  if (!r.done) return null;
  const m = matchRun(r);
  if (!m) return null;
  const grade = m.rho >= 0.7 ? 'match.good' : m.rho >= 0.4 ? 'match.fair' : 'match.poor';
  const names = (rows: typeof m.rows) => rows.map((x) => districtName(ctx.meta, x.id)).join(', ');
  const wet = m.rows.filter((x) => x.sim - x.real >= 2), dry = m.rows.filter((x) => x.real - x.sim >= 2);
  return sec(t('match.title'),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('div', { class: 'k' }, t('match.rho')), h('div', { class: 'v' }, m.rho.toFixed(2), h('small', null, t(grade as Key)))),
      h('div', { class: 'stat' }, h('div', { class: 'k' }, t('match.within')), h('div', { class: 'v' }, pct(m.within1)))),
    wet.length ? h('p', { class: 'help' }, h('b', null, `${t('match.wet')}: `), names(wet)) : null,
    dry.length ? h('p', { class: 'help' }, h('b', null, `${t('match.dry')}: `), names(dry)) : null,
    h('p', { class: 'note' }, t('match.note')));
}

export function resultsPanel() {
  const r = ctx.client.result;
  if (!r || !r.frames.length) return h('div', null, h('div', { class: 'empty' }, t('res.empty')), presetsSection(ctx, false));
  const sum = summarize(r);
  const stat = (k: Key, v: string, unit = '') => h('div', { class: 'stat' }, h('div', { class: 'k' }, t(k)), h('div', { class: 'v' }, v, unit ? h('small', null, unit) : null));
  const worst = sum.districts.filter((d) => d.peakFlooded > 0.005 || d.peakDepth > 0.01).slice(0, 10);
  const rows = worst.map((d) => {
    const tr = h('tr', { class: 'click', onclick: () => ctx.maps.zoomToDistricts([d.id]) },
      h('td', null, districtName(ctx.meta, d.id)),
      h('td', { class: 'num' }, fmtDepth(d.peakDepth)),
      h('td', { class: 'num' }, pct(d.peakFlooded)),
      h('td', null, d.cause >= 0 ? h('span', { class: 'row', style: 'gap:5px' }, h('span', { class: 'sw', style: `width:9px;height:9px;border-radius:2px;background:${causeCss(d.cause, state.theme)}` }), t(`cause.${CAUSES[d.cause]}` as Key)) : '–'));
    return tr;
  });
  const causes = sum.causeShare.map((share, c) => ({ share, c })).filter((x) => x.share > 0.005).sort((a, b) => b.share - a.share);

  const hist = state.history;
  const base = hist[0];
  return h('div', null,
    r.name ? h('div', { class: 'opened' }, h('b', null, pick(r.name)), h('span', { class: 'note' }, t(r.preset ? 'runs.readyMade' : 'runs.savedRun'))) : null,
    !r.done ? h('p', { class: 'help' }, t('res.running')) : null,
    h('div', { class: 'stats' },
      stat('res.peakArea', fmt(sum.peakKm2, 1), t('res.km2')),
      stat('res.deepest', sum.deepest ? fmtDepth(sum.deepest) : '–'),
      stat('res.rainTotal', fmt(sum.rainMcm, 1), t('res.mcm')),
      stat('res.pumped', fmt(sum.pumpedMcm, 1), t('res.mcm'))),
    matchSection(r),
    worst.length ? sec(t('res.worst'), h('table', { class: 't' },
      h('thead', null, h('tr', null, h('th', null, t('res.colDistrict')), h('th', { class: 'num' }, t('res.colDepth')), h('th', { class: 'num' }, t('res.colFlooded')), h('th', null, t('res.colCause')))),
      h('tbody', null, ...rows))) : null,
    roadsSection(renderPanel),
    r.done && causes.length ? sec(t('res.why'), ...causes.map(({ share, c }) => h('div', { class: 'cause-row' },
      h('div', { class: 'top' }, h('span', { class: 'sw', style: `background:${causeCss(c, state.theme)}` }), t(`cause.${CAUSES[c]}` as Key), h('span', { class: 'pct' }, pct(share))),
      h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(share * 100)}%;background:${causeCss(c, state.theme)}` })),
      fixButton(c)))) : null,
    hist.length ? sec(t('res.history'), h('p', { class: 'help' }, t('res.historyHelp')), h('table', { class: 't' },
      h('thead', null, h('tr', null, h('th', null, t('res.colRun')), h('th', { class: 'num' }, t('res.colArea')), h('th', { class: 'num' }, t('res.colChange')))),
      h('tbody', null, ...hist.map((row) => {
        const ch = base && base !== row && base.floodedKm2 > 0 ? (row.floodedKm2 - base.floodedKm2) / base.floodedKm2 : null;
        return h('tr', null, h('td', null, h('div', null, `#${row.id}`), h('div', { class: 'note' }, row.label)),
          h('td', { class: 'num' }, `${fmt(row.floodedKm2, 1)} ${t('res.km2')}`),
          h('td', { class: `num ${ch === null ? '' : ch > 0 ? 'up' : 'down'}` }, ch === null ? '–' : `${ch > 0 ? '+' : ''}${Math.round(ch * 100)}%`));
      })))) : null,
    r.done ? saveSection(ctx) : null,
    h('p', { class: 'note' }, t('res.approxNote')),
  );
}
