// Simple mode: 1) choose districts, 2) paint the rain, 3) pick drain condition and run.
import { h, svg, ICONS } from './dom.ts';
import { t, pick, type Key } from '../i18n.ts';
import { state, emit } from '../store.ts';
import { type Ctx, districtName, fmt } from '../ctx.ts';
import { lodPicker, quickRainButtons, renderPanel, resultsPanel, sec, setSimpleRenderer, slider } from './panels.ts';
import { observed24h } from '../data/rain-pattern.ts';
import { toast } from './data-panel.ts';

const Ls = (en: string, th: string) => pick({ en, th });
/** Longest rain Simple mode offers (hours). */
const MAX_RAIN_H = 72;
import { presetsSection } from './runs-panel.ts';
import { defaultScenario, DRAINAGE_PRESETS, RIVER_PRESETS, newZoneId, type Scenario } from '../sim/presets.ts';
import { tooBig } from '../sim/grid.ts';
import { RAIN_STOPS } from '../map/paint.ts';

let ctx: Ctx;

export function initSimple(c: Ctx) {
  ctx = c;
  setSimpleRenderer(simplePanel);
  ctx.painter.onChange = () => { if (state.simple && state.simpleCfg.step === 2) renderPanel(); };
}

/** Puts the map into the right interaction for the current step. */
export function applySimpleStep() {
  const cfg = state.simpleCfg;
  const on = state.simple;
  ctx.painter.active = on && cfg.step === 2;
  ctx.painter.setVisible(on && (cfg.step < 3 || !ctx.client.result));
  if (on) state.mapMode = cfg.step === 1 ? { kind: 'simpleDistricts' } : cfg.step === 2 ? { kind: 'paint' } : { kind: 'inspect' };
  else if (state.mapMode.kind === 'simpleDistricts' || state.mapMode.kind === 'paint') state.mapMode = { kind: 'inspect' };
  emit('mode');
}

export function goStep(step: 1 | 2 | 3) {
  const cfg = state.simpleCfg;
  if (step > 1 && !cfg.districts.length) step = 1;
  if (step > 2 && !ctx.painter.hasRain()) step = 2;
  const from = cfg.step;
  cfg.step = step;
  applySimpleStep();
  if (from === 1 && step === 2 && cfg.districts.length) ctx.maps.zoomToDistricts(cfg.districts);
  renderPanel();
}

/** Hours a Simple-mode run covers: the rain plus time for the water to drain away. */
export const simpleHours = () => Math.min(MAX_RAIN_H * 2, Math.ceil(state.simpleCfg.durationH + Math.max(3, Math.min(24, state.simpleCfg.durationH))));

/** The scenario a Simple-mode run uses: painted rain + three easy drain choices. */
export function simpleScenario(): Scenario {
  const cfg = state.simpleCfg;
  const s = defaultScenario();
  s.rainPreset = 'custom';
  s.rain = [{ id: newZoneId(), kind: 'paint', paint: ctx.painter.snapshot(), rate: 1, startH: 0, durationH: cfg.durationH, profile: cfg.profile, color: '#3b82f6', label: t('simple.step2') }];
  // keep simulating a while after the rain stops so the water can drain away
  s.durationH = simpleHours();
  s.clog = cfg.drains === 'clean' ? 0 : cfg.drains === 'normal' ? 0.2 : 0.6;
  s.clogPreset = cfg.drains === 'clean' ? 'clean' : cfg.drains === 'normal' ? 'typical' : 'custom';
  s.drainage = { ...DRAINAGE_PRESETS[0].v };
  if (cfg.pumps === 'some') { s.drainage.pumpTotal = 600; s.drainagePreset = 'custom'; }
  const river = RIVER_PRESETS.find((r) => r.id === (cfg.river === 'high' ? 'hightide' : 'normal'))!;
  s.river = { ...river.v };
  s.riverPreset = river.id;
  // a level measured by ThaiWater, picked on the map or in the Data tab
  if (cfg.riverStage) { s.river.stage = cfg.riverStage.stage; s.riverPreset = 'custom'; }
  return s;
}

function seg<T extends string>(options: { v: T; key: Key }[], value: T, onPick: (v: T) => void) {
  return h('div', { class: 'seg full' }, ...options.map((o) => h('button', {
    type: 'button', 'aria-pressed': String(o.v === value), onclick: () => onPick(o.v),
  }, t(o.key))));
}

function steps() {
  const cfg = state.simpleCfg;
  const items: { n: 1 | 2 | 3; key: Key }[] = [{ n: 1, key: 'simple.step1' }, { n: 2, key: 'simple.step2' }, { n: 3, key: 'simple.step3' }];
  return h('ol', { class: 'steps' }, ...items.map((it) => h('li', { class: cfg.step === it.n ? 'on' : cfg.step > it.n ? 'done' : '' },
    h('button', { type: 'button', onclick: () => goStep(it.n) }, h('span', { class: 'num' }, String(it.n)), t(it.key)))));
}

function simplePanel(): HTMLElement {
  const cfg = state.simpleCfg;
  const body = cfg.step === 1 ? step1() : cfg.step === 2 ? step2() : step3();
  return h('div', { class: 'simple' }, steps(), body);
}

// ---------------------------------------------------------------- 1. districts
function step1() {
  const cfg = state.simpleCfg;
  const big = cfg.districts.length > 0 && tooBig(ctx.meta, cfg.districts, cfg.factor, cfg.sub);
  return h('div', null,
    presetsSection(ctx, true),
    sec(t('simple.s1title'), h('p', { class: 'help' }, t('simple.s1help')),
      h('div', { class: 'chips', style: 'margin-bottom:10px' },
        ...(cfg.districts.length ? cfg.districts.map((id) => h('span', { class: 'chip' }, districtName(ctx.meta, id),
          h('button', { class: 'x', type: 'button', 'aria-label': 'remove', onclick: () => { cfg.districts = cfg.districts.filter((x) => x !== id); emit('area'); renderPanel(); } }, svg(ICONS.close, 12))))
          : [h('span', { class: 'note' }, t('simple.pickHint'))])),
      lodPicker(cfg.districts, cfg.factor, simpleHours(), (f, sb) => { cfg.factor = f; cfg.sub = sb; renderPanel(); }, cfg.sub),
      h('p', { class: 'help' }, t('simple.detailHelp'))),
    h('button', { class: 'btn primary block', type: 'button', disabled: !cfg.districts.length || big, onclick: () => goStep(2) }, t('simple.next'), ' →'),
  );
}

// ---------------------------------------------------------------- 2. paint the rain
function step2() {
  const cfg = state.simpleCfg;
  const p = ctx.painter;
  const b = p.brush;
  const st = p.stats();
  const totalText = (hours: number) => (st.max ? t('simple.total', { mm: fmt(cfg.profile === 'peak' ? (st.max * hours) / 2 : st.max * hours) }) : '');
  const totalEl = h('p', { class: 'help', style: 'margin-top:6px' }, totalText(cfg.durationH));
  const fillBtn = h('button', { class: 'btn small block', type: 'button', disabled: !cfg.districts.length, onclick: () => {
    const polys = cfg.districts.map((id) => ctx.maps.districtPolys.get(id)).filter((x) => !!x);
    p.fill(polys as Parameters<typeof p.fill>[0], b.strength);
  } }, t('simple.fill', { mm: b.strength }));
  const legend = `linear-gradient(90deg, ${RAIN_STOPS.map(([, r, g, bl], i) => `rgb(${r},${g},${bl}) ${(i / (RAIN_STOPS.length - 1)) * 100}%`).join(', ')})`;
  const tools = seg([{ v: 'paint', key: 'simple.paint' }, { v: 'erase', key: 'simple.erase' }, { v: 'move', key: 'simple.move' }] as const, b.tool, (v) => { b.tool = v; emit('mode'); renderPanel(); });
  const g = ctx.meta.coarse;
  const obsBtn = h('button', { class: 'btn small block', type: 'button', style: 'margin-top:6px' }, Ls('Last 24 h of measured rain (ThaiWater)', 'ฝนที่วัดได้ 24 ชม. ล่าสุด (ThaiWater)'));
  obsBtn.addEventListener('click', async () => {
    obsBtn.setAttribute('disabled', '');
    obsBtn.textContent = Ls('Loading rain gauges…', 'กำลังโหลดข้อมูลสถานีวัดฝน…');
    try {
      const o = await observed24h([g.lon0, g.lat1 - g.ny * g.cell, g.lon0 + g.nx * g.cell, g.lat1]);
      if (o.max.mm < 12) { toast(Ls(`Hardly any rain in the last 24 h (most ${fmt(o.max.mm, 1)} mm at ${pick(o.max.name)}), so there is nothing to paint.`, `แทบไม่มีฝนใน 24 ชม. ล่าสุด (มากสุด ${fmt(o.max.mm, 1)} มม. ที่ ${pick(o.max.name)}) จึงไม่มีฝนให้วาด`)); obsBtn.removeAttribute('disabled'); obsBtn.textContent = Ls('Last 24 h of measured rain (ThaiWater)', 'ฝนที่วัดได้ 24 ชม. ล่าสุด (ThaiWater)'); return; }
      p.setField((lon, lat) => o.field(lon, lat) / 24);
      cfg.durationH = 24; cfg.profile = 'steady';
      toast(Ls(`Rain from ${o.gauges} gauges up to ${o.time}; most ${fmt(o.max.mm, 1)} mm. Spread over 24 h.`, `ฝนจาก ${o.gauges} สถานี ถึง ${o.time} มากสุด ${fmt(o.max.mm, 1)} มม. กระจายใน 24 ชม.`));
      renderPanel();
    } catch (e) {
      obsBtn.removeAttribute('disabled');
      obsBtn.textContent = Ls(`Could not load rain (${(e as Error).message})`, `โหลดข้อมูลฝนไม่ได้ (${(e as Error).message})`);
    }
  });
  return h('div', null,
    sec(Ls('Ready-made rain (no painting)', 'ฝนสำเร็จรูป (ไม่ต้องวาด)'),
      quickRainButtons((q, field) => { p.setField(field); cfg.durationH = q.hours; cfg.profile = q.profile; renderPanel(); }),
      obsBtn,
      h('p', { class: 'help' }, Ls('Covers all of Bangkok and the edges. You can still paint on top, erase or undo.', 'ครอบคลุมทั้งกรุงเทพฯ และพื้นที่รอบ ๆ ยังวาดเพิ่ม ลบ หรือย้อนกลับได้'))),
    sec(t('simple.s2title'), h('p', { class: 'help' }, t('simple.s2help')),
      h('div', { class: 'field' }, tools),
      slider(t('simple.size'), b.sizeKm, 0.5, 8, 0.5, (v) => `${v} km`, (v) => { b.sizeKm = v; }),
      slider(t('simple.strength'), b.strength, 5, 120, 5, (v) => `${v} ${t('unit.mmh')}`, (v) => { b.strength = v; fillBtn.textContent = t('simple.fill', { mm: v }); }),
      h('div', { class: 'grid2', style: 'margin-bottom:8px' },
        h('button', { class: 'btn small', type: 'button', disabled: !p.canUndo(), onclick: () => p.undo() }, t('simple.undo')),
        h('button', { class: 'btn small', type: 'button', disabled: !st.max, onclick: () => p.clear() }, t('simple.clear'))),
      fillBtn,
    ),
    sec(t('simple.rainLegend'),
      h('div', { style: `height:10px;border-radius:4px;background:${legend}` }),
      h('div', { style: 'display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:3px' }, ...['1', '5', '20', '50', '80', '130', '200'].map((v) => h('span', null, v))),
      st.max ? h('div', { class: 'stats', style: 'margin-top:10px' },
        h('div', { class: 'stat' }, h('div', { class: 'k' }, t('simple.heaviest')), h('div', { class: 'v' }, fmt(st.max), h('small', null, t('unit.mmh')))),
        h('div', { class: 'stat' }, h('div', { class: 'k' }, t('simple.area')), h('div', { class: 'v' }, fmt(st.areaKm2), h('small', null, t('res.km2')))))
        : h('p', { class: 'note', style: 'margin-top:8px' }, t('simple.noRain')),
    ),
    sec(t('simple.howLong'),
      slider(t('simple.howLong'), cfg.durationH, 0.5, MAX_RAIN_H, 0.5, (v) => `${v} ${t('unit.h')}`, (v) => { cfg.durationH = v; totalEl.textContent = totalText(v); }),
      h('div', { class: 'field' }, h('div', { class: 'lbl' }, t('simple.storm')),
        seg([{ v: 'steady', key: 'rain.steady' }, { v: 'peak', key: 'rain.peak' }] as const, cfg.profile, (v) => { cfg.profile = v; renderPanel(); })),
      totalEl,
    ),
    h('div', { class: 'grid2' },
      h('button', { class: 'btn', type: 'button', onclick: () => goStep(1) }, '← ', t('simple.back')),
      h('button', { class: 'btn primary', type: 'button', disabled: !st.max, onclick: () => goStep(3) }, t('simple.next'), ' →')),
  );
}

// ---------------------------------------------------------------- 3. drains and run
function step3() {
  const cfg = state.simpleCfg;
  const st = ctx.painter.stats();
  const r = ctx.client.result;
  const running = ctx.client.status.running;
  return h('div', null,
    h('div', { class: 'card', style: 'padding:10px 12px;margin-bottom:14px;font-size:12.5px;display:flex;justify-content:space-between;gap:8px;align-items:center' },
      h('div', null,
        h('div', null, cfg.districts.map((d) => districtName(ctx.meta, d)).join(', ')),
        h('div', { class: 'note' }, t('simple.summary', { n: cfg.districts.length, h: cfg.durationH, mm: fmt(st.max) }))),
      h('button', { class: 'btn small', type: 'button', onclick: () => goStep(2) }, t('simple.edit'))),
    sec(t('simple.s3title'),
      h('div', { class: 'field' }, h('div', { class: 'lbl' }, t('simple.drains')),
        seg([{ v: 'clean', key: 'simple.clean' }, { v: 'normal', key: 'simple.normal' }, { v: 'blocked', key: 'simple.blocked' }] as const, cfg.drains, (v) => { cfg.drains = v; renderPanel(); })),
      h('div', { class: 'field' }, h('div', { class: 'lbl' }, t('simple.pumps')),
        seg([{ v: 'ok', key: 'simple.pumpsOk' }, { v: 'some', key: 'simple.pumpsSome' }] as const, cfg.pumps, (v) => { cfg.pumps = v; renderPanel(); })),
      h('div', { class: 'field' }, h('div', { class: 'lbl' }, t('simple.river')),
        cfg.riverStage
          ? h('div', { class: 'chips' }, h('span', { class: 'chip', 'aria-pressed': 'true' }, Ls(`Measured: ${fmt(cfg.riverStage.stage, 2)} m (${cfg.riverStage.label})`, `วัดจริง: ${fmt(cfg.riverStage.stage, 2)} ม. (${cfg.riverStage.label})`),
            h('button', { class: 'x', type: 'button', 'aria-label': 'remove', onclick: () => { cfg.riverStage = null; renderPanel(); } }, svg(ICONS.close, 12))))
          : seg([{ v: 'normal', key: 'simple.riverNormal' }, { v: 'high', key: 'simple.riverHigh' }] as const, cfg.river, (v) => { cfg.river = v; renderPanel(); })),
      h('button', { class: `btn ${running ? 'danger' : 'primary'} block`, type: 'button', style: 'height:42px;font-size:14px', onclick: () => (running ? ctx.client.cancel() : ctx.run()) },
        svg(running ? ICONS.stop : ICONS.run, 15), t(running ? 'tl.stop' : 'simple.run')),
    ),
    r && r.frames.length ? resultsPanel() : null,
  );
}

