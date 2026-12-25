// Things that float over the maps: legend, layer list, click inspector, mode hint and the real-event card.
import { h, svg, ICONS } from './dom.ts';
import { t, pick, type Key } from '../i18n.ts';
import { state, emit, compareNow } from '../store.ts';
import { updateTerrainStations } from './terrain-panel.ts';
import { type Ctx, districtName, fmt, fmtDepth, fmtHours } from '../ctx.ts';
import { GROUND_STOPS, GROUND_TICKS } from '../render/flood-render.ts';
import { DEPTH_STOPS, DEPTH_TICKS, DURATION_STOPS, DURATION_TICKS, START_STOPS, START_TICKS, SHARE_STOPS, SEVERITY_COLORS, causeCss, gradientCss } from '../colors.ts';
import { CAUSES } from '../sim/engine.ts';
import { MEASURED_CLASSES, ROAD_STATUS, roadName, roadStatus } from '../sim/roads.ts';
import { className } from './roads-panel.ts';
import type { PointInfo } from '../render/flood-render.ts';
import { districtSettings } from '../sim/scenario.ts';
import { TUNNELS } from '../sim/presets.ts';
import { EVENT_DAYS, eventDayAt } from '../data/sept2026.ts';
import type { MapHit } from '../map/maps.ts';
import { timeLabel } from './timeline.ts';
import { renderPanel } from './panels.ts';
import { EXTRA_GROUPS, type CardRow, type InfoCard } from '../map/extra-layers.ts';
import { addPin, moreEl, rowsEl } from './pins.ts';
import { floodRecurrence } from '../data/live.ts';
import { BAND_COLORS, BREAKS, rampCss, rgb, seaCss } from '../map/terrain.ts';

const Lx = (en: string, th: string) => pick({ en, th });

/** Rows of the click card for the road under the point (OpenStreetMap; height from the 30 m elevation). */
function roadRows(rd: PointInfo['road']): [string, string][] {
  const meta = ctx.client.roads;
  if (!rd || !meta) return [];
  const name = roadName(meta.roads[rd.id], state.lang) || Lx('(no name)', '(ไม่มีชื่อ)');
  const st = ROAD_STATUS[roadStatus(rd.depth)];
  const rows: [string, string][] = [[Lx('Road', 'ถนน'), `${name} · ${className(rd.cls)}`]];
  if (rd.bridge) rows.push([Lx('On the road', 'บนถนน'), Lx('Bridge or flyover: above the water', 'สะพานหรือทางยกระดับ: อยู่เหนือน้ำ')]);
  else {
    rows.push([Lx('Water on the road', 'น้ำบนถนน'), `${fmtDepth(rd.depth)} · ${t(`road.${st.key}` as Key)}`]);
    if (rd.maxDepth !== null) rows.push([Lx('Deepest on the road (run)', 'ลึกสุดบนถนน (ทั้งการจำลอง)'), `${fmtDepth(rd.maxDepth)} · ${t(`road.${ROAD_STATUS[roadStatus(rd.maxDepth)].key}` as Key)}`]);
    const up = rd.surface - rd.ground;
    rows.push([Lx('Road surface', 'ระดับผิวถนน'), `${rd.surface.toFixed(2)} ${t('unit.m')} · ${rd.raised ? Lx(`${up.toFixed(1)} m above the ground`, `สูงกว่าพื้นดิน ${up.toFixed(1)} ม.`) : rd.cls > MEASURED_CLASSES ? Lx('taken at ground level (too narrow to measure at 30 m)', 'ถือว่าอยู่ระดับพื้นดิน (แคบเกินกว่าจะวัดได้ที่ 30 ม.)') : Lx('at ground level', 'ระดับเดียวกับพื้นดิน')}`]);
    if (rd.tunnel) rows.push(['', Lx('Underpass or tunnel: it can be deeper than shown', 'ทางลอดหรืออุโมงค์: อาจลึกกว่าที่แสดง')]);
  }
  return rows;
}
const PIN_ICON = '<path d="M9 3h6l-1 6 3 3H7l3-3zM12 12v9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>';

let ctx: Ctx;
let layersOpen = false;
export let realDayOverride: number | null = null;
let simpleNext: (() => void) | null = null;
let paintToggle: { moving: () => boolean; toggle: () => void } | null = null;
export const setPaintToggle = (p: { moving: () => boolean; toggle: () => void }) => { paintToggle = p; };
let compareSetter: ((m: 'swipe' | 'side' | 'off') => void) | null = null;
export const setCompareSetter = (fn: (m: 'swipe' | 'side' | 'off') => void) => { compareSetter = fn; };
/** Switch between Split, Swipe and Off (Terrain mode keeps its own choice). */
export const chooseView = (m: 'swipe' | 'side' | 'off') => compareSetter?.(m);
export const setSimpleNext = (fn: () => void) => { simpleNext = fn; };
let realCardMin = typeof innerWidth !== 'undefined' && innerWidth < 1100;

export function initOverlays(c: Ctx) {
  ctx = c;
  renderLayers();
  renderLegend();
  renderModeHint();
  renderRealCard();
  ctx.maps.extra.onStatus = () => { if (layersOpen) renderLayers(); if (state.terrain) updateTerrainStations(); };
}

export function renderLegend() {
  const el = document.getElementById('legend')!;
  const o = state.overlay;
  const r = ctx.client.result;
  const th = state.theme;
  const effective = r && !r.done && o !== 'depth' && o !== 'district' && o !== 'ground' ? 'depth' : o;
  const ticks = (vals: string[], unit?: string) => h('div', { class: 'ticks' }, ...vals.map((v) => h('span', null, v)), unit ? h('span', null, unit) : null);
  renderTerrainLegend();
  let body: Node[];
  if (effective === 'depth' || effective === 'max') {
    body = [h('h4', null, t(effective === 'max' ? 'ov.max' : 'legend.depth')), h('div', { class: 'bar', style: `background:${gradientCss(DEPTH_STOPS[th])}` }), ticks(DEPTH_TICKS, t('unit.cm'))];
  } else if (effective === 'start') {
    body = [h('h4', null, t('legend.start')), h('div', { class: 'bar', style: `background:${gradientCss(START_STOPS[th])}` }), ticks(START_TICKS, t('unit.h'))];
  } else if (effective === 'duration') {
    body = [h('h4', null, t('legend.duration')), h('div', { class: 'bar', style: `background:${gradientCss(DURATION_STOPS[th])}` }), ticks(DURATION_TICKS, t('unit.h'))];
  } else if (effective === 'ground') {
    body = [h('h4', null, t('legend.ground')), h('div', { class: 'bar', style: `background:linear-gradient(90deg, ${GROUND_STOPS.map(([, c], i) => `${c} ${(i / (GROUND_STOPS.length - 1)) * 100}%`).join(', ')})` }), ticks(GROUND_TICKS),
      h('div', { class: 'row' }, h('span', { class: 'sw', style: 'background:#c026d3' }), t('eng.kWall')),
      r ? h('div', { class: 'lod' }, t('legend.groundWater')) : null].filter(Boolean) as Node[];
  } else if (effective === 'cause') {
    body = [h('h4', null, t('legend.cause')), ...CAUSES.map((c, i) => h('div', { class: 'row' }, h('span', { class: 'sw', style: `background:${causeCss(i, th)}` }), t(`cause.${c}` as Key)))];
  } else {
    body = [h('h4', null, t('legend.district')), h('div', { class: 'bar', style: `background:${gradientCss(SHARE_STOPS[th])}` }), ticks(['0', '5', '15', '30', '50%'])];
  }
  // flooded roads drawn on top of the picture
  if (r && state.layers.roads && ctx.client.roads && effective !== 'district' && effective !== 'cause') {
    body.push(h('div', { class: 'lod', style: 'margin-top:6px' }, effective === 'depth' || effective === 'ground' ? Lx('Roads now', 'ถนนตอนนี้') : Lx('Roads at their worst', 'ถนนช่วงที่แย่ที่สุด')),
      ...ROAD_STATUS.slice(1).map((st) => h('div', { class: 'row' }, h('span', { style: `width:14px;height:0;border-top:3px solid rgb(${st.colour.join(',')})` }), t(`road.${st.key}` as Key))));
  }
  // which level of detail the picture comes from
  if (r && effective !== 'district' && effective !== 'ground') {
    const lv = r.levels.map((l) => `${l.metres} m`).join(' + ');
    body.push(h('div', { class: 'lod' }, t(r.levels.length > 1 ? 'legend.lodDetail' : 'legend.lodCity', { lv })));
  }
  el.replaceChildren(...body);
}

/** The height legend on the left map (Terrain mode only). */
export function renderTerrainLegend() {
  const el = document.getElementById('terrainLegend');
  if (!el) return;
  const on = !!ctx?.maps?.terrainShown;
  el.hidden = !on;
  if (!on) return;
  const tr = ctx.maps.activeTerrain, s = tr.shown, w = tr.settings.water;
  const sw = (css: string) => h('span', { class: 'sw', style: `background:${css}` });
  const k = (v: number) => (v >= 1000 ? fmt(v) : String(v));
  let body: Node[];
  if (tr.settings.colours === 'bands') {
    const labels = BAND_COLORS.map((_, i) => (i === 0 ? Lx('below 0', 'ต่ำกว่า 0') : i === BAND_COLORS.length - 1 ? Lx(`over ${k(BREAKS[i - 1])}`, `เกิน ${k(BREAKS[i - 1])}`) : `${k(BREAKS[i - 1])}–${k(BREAKS[i])}`));
    // only the bands on screen, highest at the top like a mountain
    const lo = s && Number.isFinite(s.min) ? s.min : -Infinity, hi = s && Number.isFinite(s.max) ? s.max : Infinity;
    const rows = BAND_COLORS.map((c, i) => ({ c, i, from: i === 0 ? -Infinity : BREAKS[i - 1], to: i < BREAKS.length ? BREAKS[i] : Infinity }))
      .filter((b) => b.to > lo && b.from <= hi);
    body = [h('div', { class: 'bands' }, ...rows.map((b) => h('div', { class: 'row' }, sw(rgb(b.c)), labels[b.i])).reverse())];
  } else {
    const lo = s?.lo ?? 0, hi = s?.hi ?? 20, span = hi - lo;
    const tick = (f: number) => fmt(lo + span * f, span < 10 ? 1 : 0);
    body = [h('div', { class: 'bar', style: `background:${rampCss()}` }),
      h('div', { class: 'ticks' }, ...[0, 0.25, 0.5, 0.75, 1].map((f) => h('span', null, tick(f))))];
  }
  el.replaceChildren(
    h('h4', null, Lx('Height above sea level (m)', 'ความสูงจากระดับทะเล (ม.)')),
    ...body,
    !s || s.sea ? h('div', { class: 'row' }, sw(seaCss), Lx('Sea', 'ทะเล')) : '',
    w !== null ? h('div', { class: 'row' }, sw('rgb(37,99,235)'), Lx(`Land at or below ${fmt(w, 1)} m`, `พื้นที่สูงไม่เกิน ${fmt(w, 1)} ม.`)) : '',
    h('div', { class: 'lod' }, s && Number.isFinite(s.min)
      ? Lx(`On screen ${fmt(s.min)}–${fmt(s.max)} m · Esri World Elevation`, `บนจอ ${fmt(s.min)}–${fmt(s.max)} ม. · Esri World Elevation`)
      : Lx('Esri World Elevation', 'Esri World Elevation')),
    // outside Terrain mode the colours and shading are set in Terrain mode
    state.terrain ? '' : h('a', { href: '#', class: 'lod', style: 'display:block', onclick: (e: Event) => { e.preventDefault(); document.querySelector<HTMLButtonElement>('#modeSeg button[data-mode="terrain"]')?.click(); } },
      Lx('Colours and shading: Terrain mode', 'สีและเงา: โหมดภูมิประเทศ')),
  );
}

/** Opens the layer list (from the main menu). */
export function openLayers() { layersOpen = true; renderLayers(); document.querySelector<HTMLElement>('#layersBox button')?.focus(); }

export function renderLayers() {
  const box = document.getElementById('layersBox')!;
  const btn = h('button', { type: 'button', 'aria-expanded': String(layersOpen), onclick: () => { layersOpen = !layersOpen; renderLayers(); } }, svg(ICONS.layers, 16), t('layers.title'));
  const items: [keyof typeof state.layers, Key][] = [
    ['canals', 'layers.canals'], ['infra', 'layers.infra'], ['zones', 'layers.zones'], ['districts', 'layers.districts'],
    ['flow', 'layers.flow'], ['links', 'layers.links'],
    ['risk', 'layers.risk'], ['subdistrict', 'layers.subdistrict'], ['flood2011', 'layers.flood2011'],
    ...(ctx.client.roads ? [['roads', 'layers.roads'] as [keyof typeof state.layers, Key]] : []),
  ];
  const cmp = (['swipe', 'side', 'off'] as const).map((m) => {
    const input = h('input', { type: 'radio', name: 'cmp', checked: compareNow() === m });
    input.addEventListener('change', () => { compareSetter?.(m); renderLayers(); });
    return h('label', { class: 'cmp-only' }, input, t(`cmp.${m}` as Key));
  });
  const ex = ctx.maps.extra;
  const extra = EXTRA_GROUPS.flatMap((g) => [h('div', { class: 'grp' }, pick(g)), ...g.items.map((it) => {
    const on = !!state.extra[it.key];
    const input = h('input', { type: 'checkbox', checked: on });
    input.addEventListener('change', () => { state.extra[it.key] = input.checked; ex.setVisible(it.key, input.checked); ctx.maps.refreshMirrors(); renderLayers(); });
    const st = ex.status.get(it.key);
    const stEl = on && st ? h('small', { class: `st ${st.state}` }, st.state === 'loading' ? Lx('loading…', 'กำลังโหลด…') : st.text || '') : null;
    return h('label', { class: 'x' }, input, h('span', null, pick(it), stEl));
  })]);
  const pop = layersOpen ? h('div', { class: 'card layers-pop' },
    h('div', { class: 'zoomto' }, h('span', null, Lx('Go to', 'ไปที่')),
      h('button', { type: 'button', class: 'chip', onclick: () => ctx.maps.zoomTo('bangkok') }, Lx('Bangkok', 'กรุงเทพฯ')),
      h('button', { type: 'button', class: 'chip', onclick: () => ctx.maps.zoomTo('thailand') }, Lx('Thailand', 'ทั้งประเทศ'))),
    h('div', { class: 'grp cmp-only' }, t('header.compare')), ...cmp,
    h('div', { class: 'grp' }, Lx('Simulation map', 'แผนที่จำลอง')),
    ...items.map(([k, key]) => {
      const input = h('input', { type: 'checkbox', checked: state.layers[k] });
      input.addEventListener('change', () => { state.layers[k] = input.checked; if (k === 'roads') emit('overlay', 'layers'); else emit('layers'); });
      return h('label', null, input, t(key));
    }),
    ...extra,
    h('p', { class: 'note', style: 'margin:8px 8px 2px' }, Lx('Click anything on the map for details; pin cards to compare them with the simulation (Shift+click pins straight away).', 'คลิกสิ่งใดบนแผนที่เพื่อดูรายละเอียด ปักหมุดการ์ดเพื่อเทียบกับผลจำลอง (Shift+คลิก ปักหมุดทันที)'))) : null;
  box.replaceChildren(btn, pop || '');
}

export function renderModeHint() {
  const el = document.getElementById('modeHint')!;
  const m = state.mapMode;
  if (m.kind === 'inspect') { el.hidden = true; return; }
  const done = () => {
    if (m.kind === 'draw') ctx.maps.cancelDraw();
    state.mapMode = { kind: 'inspect' };
    if (m.kind === 'infra') state.selectedDistrict = null;
    emit('mode');
  };
  if (m.kind === 'simpleDistricts' || m.kind === 'paint') {
    el.hidden = false;
    const next = h('button', { type: 'button', onclick: () => simpleNext?.() }, `${t('simple.next')} →`);
    const move = m.kind === 'paint' && paintToggle ? h('button', { type: 'button', class: 'ghost', onclick: () => { paintToggle!.toggle(); renderModeHint(); } }, t(paintToggle.moving() ? 'simple.paint' : 'simple.move')) : null;
    el.replaceChildren(h('span', null, t(m.kind === 'paint' ? 'simple.paintHint' : 'simple.pickHint')), ...(move ? [move] : []), next);
    return;
  }
  const text = m.kind === 'draw' ? t(m.shape === 'circle' ? 'rain.circleHint' : 'rain.drawHint')
    : m.kind === 'zoneDistricts' ? t('rain.pickHint')
      : m.kind === 'areaDistricts' ? t('area.pickHint')
        : t('drain.editHint');
  el.hidden = false;
  el.replaceChildren(h('span', null, text), h('button', { type: 'button', class: m.kind === 'draw' ? 'ghost' : '', onclick: done }, t(m.kind === 'draw' ? 'common.cancel' : 'common.done')));
}

// ---------------------------------------------------------------- click inspector
let inspectSeq = 0;
export function hideInspector() { inspectSeq++; document.getElementById('inspector')!.hidden = true; ctx?.maps.showPumpRoute(null); }

function place(el: HTMLElement, hit: MapHit) {
  // the card opens on the map that was clicked
  const wrap = document.getElementById(hit.side === 'left' ? 'realWrap' : 'simWrap')!;
  if (el.parentElement !== wrap) wrap.appendChild(el);
  el.hidden = false;
  const W = wrap.clientWidth, H = wrap.clientHeight;
  const w = 300, hgt = el.offsetHeight || 200;
  let x = hit.screen.x + 14, y = hit.screen.y - 20;
  if (x + w > W - 8) x = hit.screen.x - w - 14;
  if (x < 8) x = 8;
  if (y + hgt > H - 8) y = H - hgt - 8;
  if (y < 52) y = 52;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}

const pinButton = (card: InfoCard) => h('button', { class: 'btn small', type: 'button', title: Lx('Keep this card open and compare it with the simulation', 'เก็บการ์ดนี้ไว้และเทียบกับผลจำลอง'), onclick: () => { addPin(card); hideInspector(); } }, svg(PIN_ICON, 14), Lx('Pin', 'ปักหมุด'));

/** A card from one of the data layers. */
function showCard(card: InfoCard, hit: MapHit) {
  const el = document.getElementById('inspector')!;
  ctx.maps.showPumpRoute(null);
  el.replaceChildren(
    h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: hideInspector }, svg(ICONS.close, 14)),
    h('h4', null, card.title),
    rowsEl(card.rows),
    ...(card.more?.length ? [moreEl(card.more)!] : []),
    ...(card.note ? [h('p', { class: 'note', style: 'margin:8px 0 0' }, card.note)] : []),
    h('div', { class: 'actions' }, pinButton(card), ...(card.action ? [h('button', { class: 'btn small primary', type: 'button', onclick: () => { card.action!.run(); hideInspector(); } }, card.action.label)] : [])),
    h('div', { class: 'src' }, card.source, card.link ? [' · ', h('a', { href: card.link.href, target: '_blank', rel: 'noopener' }, card.link.text)] : null),
  );
  place(el, hit);
  if (hit.pin) { addPin(card); hideInspector(); }
}

/** Terrain mode: the height of the ground where the map was clicked. */
function showTerrainCard(hit: MapHit) {
  const el = document.getElementById('inspector')!;
  ctx.maps.showPumpRoute(null);
  const ask = ++inspectSeq;
  const tr = ctx.maps.terrain;
  const d = hit.district;
  const title = d ? `${Lx('Ground height', 'ความสูงพื้นดิน')} · ${districtName(ctx.meta, d)}` : Lx('Ground height', 'ความสูงพื้นดิน');
  const card: InfoCard = {
    title, kind: 'terrain', rows: [], lon: hit.lon, lat: hit.lat,
    source: Lx('Esri World Elevation (Terrain 3D), several sources', 'Esri World Elevation (Terrain 3D) จากหลายแหล่ง'),
    note: Lx('On flat land these heights can be a few metres off.', 'ในที่ราบความสูงนี้อาจคลาดเคลื่อนได้หลายเมตร'),
  };
  const box = h('div', null, h('p', { class: 'note' }, Lx('Reading the height…', 'กำลังอ่านความสูง…')));
  const evBox = h('div', null);
  el.replaceChildren(
    h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: hideInspector }, svg(ICONS.close, 14)),
    h('h4', null, title), box, evBox,
    h('p', { class: 'note', style: 'margin:8px 0 0' }, card.note!),
    h('div', { class: 'actions' }, pinButton(card)),
    h('div', { class: 'src' }, card.source),
  );
  place(el, hit);
  const m = (v: number) => `${fmt(v, Math.abs(v) < 10 ? 1 : 0)} ${Lx('m', 'ม.')}`;
  const height = Promise.all([tr.heightAt(hit.lon, hit.lat), tr.rangeAround(hit.lon, hit.lat, 2)]).then(([z, rg]) => {
    const rows: CardRow[] = [];
    if (z === null) rows.push({ k: Lx('Height above sea level', 'ความสูงจากระดับทะเล'), v: Lx('could not load', 'โหลดไม่ได้') });
    else {
      rows.push({ k: Lx('Height above sea level', 'ความสูงจากระดับทะเล'), v: z < -2 ? `${m(z)} (${Lx('below sea level', 'ต่ำกว่าระดับทะเล')})` : m(z), tag: 'observed' });
      if (rg) {
        rows.push({ k: Lx('Lowest–highest within 2 km', 'ต่ำสุด–สูงสุดในรัศมี 2 กม.'), v: `${fmt(rg.min, Math.abs(rg.min) < 10 ? 1 : 0)}–${m(rg.max)}`, tag: 'observed' });
        rows.push({ k: Lx('Above the lowest ground within 2 km', 'สูงกว่าจุดต่ำสุดในรัศมี 2 กม.'), v: m(Math.max(0, z - rg.min)), tag: 'derived' });
      }
      const w = tr.settings.water;
      if (w !== null) rows.push({ k: Lx(`Against the ${fmt(w, 1)} m level you set`, `เทียบกับระดับ ${fmt(w, 1)} ม. ที่ตั้งไว้`), v: z <= w ? Lx(`${m(w - z)} below it`, `ต่ำกว่า ${m(w - z)}`) : Lx(`${m(z - w)} above it`, `สูงกว่า ${m(z - w)}`), tag: 'model' });
    }
    rows.push({ k: Lx('Location', 'พิกัด'), v: `${hit.lat.toFixed(4)}°N, ${hit.lon.toFixed(4)}°E` });
    card.rows.unshift(...rows);
    if (ask === inspectSeq && !el.hidden) { box.replaceChildren(rowsEl(rows)); place(el, hit); }
  });
  const near = ctx.maps.extra.nearbyRows(hit.lon, hit.lat).catch(() => [] as CardRow[]).then((ev) => {
    card.rows.push(...ev);
    if (ask !== inspectSeq || el.hidden || !ev.length) return;
    evBox.replaceChildren(h('div', { class: 'lbl', style: 'margin:8px 0 3px' }, Lx('Measured nearby', 'ข้อมูลที่วัดได้ใกล้เคียง')), rowsEl(ev));
    place(el, hit);
  });
  if (hit.pin) Promise.all([height, near]).then(() => { addPin(card); hideInspector(); }, () => {});
}

export function showInspector(hit: MapHit) {
  if (hit.card) { inspectSeq++; showCard(hit.card, hit); return; }
  // the left map, or the terrain side of the Swipe line, or the terrain-only view: the height of the ground
  if (hit.side === 'left' || (!hit.pumpId && !hit.tunnelId && ctx.maps.terrainAt(hit.screen.x))) { showTerrainCard(hit); return; }
  const el = document.getElementById('inspector')!;
  const r = ctx.client.result;
  const s = state.scenario;
  let title = '';
  const rows: [string, string][] = [];
  let actions: Node | null = null;
  let extraNote = '';
  const ask = ++inspectSeq;
  // what a pinned copy of this card shows (the simulation part is added by the pin itself)
  const pinCard: InfoCard = { title: '', kind: 'place', rows: [], lon: hit.lon, lat: hit.lat, source: hit.pumpId || hit.tunnelId ? Lx('Simulation model', 'แบบจำลอง') : Lx('BMA GIS · ThaiWater', 'GIS กทม. · ThaiWater') };
  let evidence: Promise<CardRow[]> | null = null;

  if (hit.pumpId) {
    const p = ctx.meta.pumps.find((x) => x.id === hit.pumpId)!;
    title = `${t('insp.pump')}: ${p.name || p.nameEn || p.id}`;
    const pct = s.pumpOverrides[p.id] ?? 1;
    const route = ctx.maps.pumpRoute(p);
    ctx.maps.showPumpRoute(route);
    // where the water comes from and where it goes
    rows.push([t('insp.pumpFrom'), route.fromText]);
    rows.push([t('insp.pumpTo'), route.toText]);
    rows.push([t('insp.capacity'), p.cap ? `${fmt(p.cap, 1)} ${t('unit.m3s')}${p.units ? ` · ${p.units} ${t('insp.units')}` : ''}` : `${p.units ? `${p.units} ${t('insp.units')} · ` : ''}${t('insp.capUnknown')}`]);
    if (p.capText && p.src === 'BMA') rows.push([t('insp.bmaRecord'), p.capText]);
    rows.push([t('insp.source'), p.src === 'BMA' ? t('insp.srcBma') : t('insp.srcOsm')]);
    if (p.district) rows.push([t('res.colDistrict'), districtName(ctx.meta, p.district)]);
    rows.push([t('insp.status'), pct >= 1 ? t('drain.pumpWorking') : pct > 0 ? t('drain.pumpHalf') : t('drain.pumpBroken')]);
    const d = p.district;
    if (d) {
      const ds = districtSettings(ctx.meta, r ? r.scenario : s)[d];
      const cap = (p.cap ?? 5) * ((r ? r.scenario : s).drainage.pumpTotal / 1200);
      if (r && r.frames.length) {
        const fi = Math.min(state.frame, r.frames.length - 1), f = r.frames[fi];
        const eff = f.engine?.[0]?.pumpEff ?? 1;
        const full = ds.pumpCap * eff;
        const use = full > 0 ? Math.min(1, f.districtPump[d] / full) : 0;
        const rate = use * cap * pct * eff;
        let vol = 0;
        for (let k = 1; k <= fi; k++) { const fr = r.frames[k], pr = r.frames[k - 1]; if (fr && pr && ds.pumpCap > 0) vol += (fr.districtPump[d] / ds.pumpCap) * cap * pct * (fr.t - pr.t); }
        rows.push([t('insp.pumpNow'), `${fmt(rate, 1)} ${t('unit.m3s')} (${Math.round(use * 100)}% ${t('insp.ofCap')})`]);
        rows.push([t('insp.pumpSoFar'), `${fmt(vol / 1e6, 2)} ${t('res.mcm')}`]);
        rows.push([t('insp.fill'), `${Math.round(f.districtFill[d] * 100)}%`]);
        if (eff < 0.99) rows.push([t('insp.riverSlow'), `${Math.round(eff * 100)}%`]);
      }
      rows.push([t('insp.districtPumps'), `${fmt(ds.pumpCap, 1)} ${t('unit.m3s')}${ds.tunnelCap ? ` (${t('insp.inclTunnels', { n: fmt(ds.tunnelCap, 1) })})` : ''}`]);
    }
    if (p.role) rows.push([t('insp.role'), p.role]);
    extraNote = t('insp.pumpNote');
    const setPct = (v: number) => () => { if (v >= 1) delete s.pumpOverrides[p.id]; else s.pumpOverrides[p.id] = v; s.drainagePreset = 'custom'; ctx.maps.renderInfra(); emit('scenario'); if (state.tab === 'drain') renderPanel(); showInspector(hit); };
    actions = h('div', { class: 'actions' },
      h('button', { class: 'btn small', type: 'button', 'aria-pressed': String(pct >= 1), onclick: setPct(1) }, t('drain.pumpWorking')),
      h('button', { class: 'btn small', type: 'button', 'aria-pressed': String(pct > 0 && pct < 1), onclick: setPct(0.5) }, t('drain.pumpHalf')),
      h('button', { class: 'btn small', type: 'button', 'aria-pressed': String(pct <= 0), onclick: setPct(0) }, t('drain.pumpBroken')));
  } else if (hit.tunnelId) {
    const tn = TUNNELS.find((x) => x.id === hit.tunnelId)!;
    const on = s.tunnelOverrides[tn.id] ?? s.drainage.tunnelsOn;
    title = `${t('insp.tunnel')}: ${pick(tn)}`;
    rows.push([t('insp.capacity'), `${tn.cap} ${t('unit.m3s')}`], [t('insp.status'), on ? t('common.on') : t('common.off')]);
    actions = h('div', { class: 'actions' }, h('button', { class: 'btn small', type: 'button', onclick: () => { s.tunnelOverrides[tn.id] = !on; s.drainagePreset = 'custom'; ctx.maps.renderInfra(); emit('scenario'); if (state.tab === 'drain') renderPanel(); showInspector(hit); } }, on ? t('common.off') : t('common.on')));
  } else if (hit.risk) {
    const a = hit.risk as Record<string, string>;
    title = t('insp.risk');
    rows.push(['', a.name || ''], [t('insp.problem'), a.problem || '–'], [t('res.colDistrict'), a.district || '–'], [t('insp.fixStatus'), a.status || '–']);
  } else if (hit.gate) {
    const a = hit.gate as Record<string, string>;
    title = `${t('insp.gate')}${a.name ? `: ${a.name}` : ''}`;
    rows.push(['', a.kind.replace('_', ' ')]);
  } else {
    const d = hit.district;
    title = d ? districtName(ctx.meta, d) : t('insp.outside');
    if (!d) {
      rows.push([Lx('Location', 'พิกัด'), `${hit.lat.toFixed(4)}°N, ${hit.lon.toFixed(4)}°E`]);
      extraNote = Lx('The flood simulation covers Bangkok; elsewhere the map shows measured data only.', 'การจำลองน้ำท่วมครอบคลุมกรุงเทพฯ พื้นที่อื่นแสดงเฉพาะข้อมูลที่วัดได้');
    }
    // past flooding and drainage (BMA), nearby live readings (ThaiWater) and GISTDA flood recurrence
    const ev = (d ? ctx.maps.extra.districtRows(d) : Promise.resolve([] as CardRow[])).catch(() => [] as CardRow[]);
    const near = ctx.maps.extra.nearbyRows(hit.lon, hit.lat).catch(() => [] as CardRow[]);
    const gis = floodRecurrence(hit.lon, hit.lat).then((places) => (places || []).slice(0, 1).map((p): CardRow => {
      const wet = p.years.filter((y) => y.freq > 0);
      const list = wet.map((y) => (y.freq > 1 ? `${y.year} ×${y.freq}` : String(y.year))).join(', ');
      const span = p.years.length || 13;
      return {
        k: Lx('Flooded in (GISTDA satellite, 2011–2023)', 'ปีที่น้ำท่วม (ดาวเทียม GISTDA 2554–2566)'),
        v: wet.length ? Lx(`${list} · ${wet.length} of ${span} years`, `${list} · ${wet.length} จาก ${span} ปี`) : Lx(`none of ${span} years`, `ไม่พบใน ${span} ปี`),
        tag: 'observed',
      };
    }), () => [] as CardRow[]);
    // in Terrain mode, the height of the ground from the left map too
    const ground = (ctx.maps.terrainShown ? ctx.maps.terrain.heightAt(hit.lon, hit.lat) : Promise.resolve(null)).then((z) => (z === null ? [] : [{ k: Lx('Ground height (terrain)', 'ความสูงพื้นดิน (ภูมิประเทศ)'), v: `${fmt(z, Math.abs(z) < 10 ? 1 : 0)} m`, tag: 'observed' as const }]), () => [] as CardRow[]);
    evidence = Promise.all([ground, ev, near, gis]).then(([z, a, b, c]) => [...z, ...a, ...b, ...c]);
    if (r && r.frames.length) {
      const f = r.frames[Math.min(state.frame, r.frames.length - 1)];
      // the per-pixel numbers live in the render worker; fill them in when they arrive
      ctx.client.query(state.frame, hit.lon, hit.lat).then((p) => {
        if (ask !== inspectSeq || el.hidden || !p || !p.inside) return;
        const extra: [string, string][] = [];
        if (p.water === 'river') extra.push([t('insp.water'), t('insp.river')]);
        else if (p.water === 'sea') extra.push([t('insp.water'), t('insp.sea')]);
        else {
          if (p.water === 'pond') extra.push([t('insp.water'), t('insp.pond')]);
          extra.push([t('insp.depth'), fmtDepth(p.depth ?? 0)]);
          if (p.maxDepth !== null) extra.push([t('insp.max'), fmtDepth(p.maxDepth)]);
          extra.push([t('insp.ground'), `${p.ground.toFixed(2)} ${t('unit.m')}`]);
          if (p.start !== null) extra.push([t('insp.start'), fmtHours(p.start / 3600)]);
          else if (p.maxDepth !== null && r.done) extra.push([t('insp.start'), t('insp.never')]);
          if (p.duration) extra.push([t('insp.duration'), fmtHours(p.duration / 3600)]);
          if (p.cause !== null) extra.push([t('insp.cause'), t(`cause.${CAUSES[p.cause]}` as Key)]);
        }
        extra.push(...roadRows(p.road));
        extra.push([t('insp.level'), `${p.metres} m${p.metres < 180 ? '' : ` · ${t('insp.terrain30')}`}`]);
        if (state.engine) {
          if (p.cell) extra.push([t('insp.cell'), `#${p.cell.x}, ${p.cell.y} · ${p.cell.size} m`]);
          if (p.waterLevel !== undefined) extra.push([t('insp.waterLevel'), p.waterLevel === null ? t('insp.dry') : `${p.waterLevel.toFixed(2)} ${t('unit.m')}`]);
          if (p.rawGround !== undefined) extra.push([t('insp.rawGround'), `${p.rawGround.toFixed(2)} ${t('unit.m')}`]);
          if (p.flags?.length) extra.push([t('insp.flags'), p.flags.map((x) => t(`flag.${x}` as Key)).join(', ')]);
        }
        const dl = el.querySelector('dl');
        if (dl) dl.prepend(...extra.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
      });
      if (d) {
        rows.push([t('insp.rain'), `${fmt(f.districtRain[d], 1)} ${t('unit.mmh')}`]);
        rows.push([t('insp.fill'), `${Math.round(f.districtFill[d] * 100)}%${f.districtStorage ? ` · ${fmt(f.districtStorage[d] / 1e6, 2)} ${t('res.mcm')}` : ''}`]);
        if (f.districtInflow) rows.push([t('insp.drainIn'), `${fmt(f.districtInflow[d], 1)} ${t('unit.m3s')}`]);
        rows.push([t('insp.pumps'), `${fmt(f.districtPump[d], 1)} ${t('unit.m3s')}`]);
        if (f.districtSpill && f.districtSpill[d] > 0.01) rows.push([t('insp.spill'), `${fmt(f.districtSpill[d], 1)} ${t('unit.m3s')}`]);
        const net = ctx.maps.netExchange(f, d);
        if (net !== null && Math.abs(net) > 0.05) rows.push([t(net > 0 ? 'insp.netIn' : 'insp.netOut'), `${fmt(Math.abs(net), 1)} ${t('unit.m3s')}`]);
      }
    } else {
      rows.push(['', t('insp.noRun')]);
      if (d) {
        const ds = districtSettings(ctx.meta, s)[d];
        rows.push([t('drain.pipe'), `${fmt(ds.pipeDesign)} ${t('unit.mmh')}`], [t('insp.pumps'), `${fmt(ds.pumpCap, 1)} ${t('unit.m3s')}`]);
      }
    }
  }
  pinCard.title = title;
  // a district card's simulated numbers are worked out again by the pin itself, as the timeline moves
  if (!evidence || !hit.district) pinCard.rows = rows.filter(([k, v]) => k || v).map(([k, v]) => ({ k, v }));
  const evBox = h('div', null);
  el.replaceChildren(
    h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: hideInspector }, svg(ICONS.close, 14)),
    h('h4', null, title),
    h('dl', { class: 'kv' }, ...rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    evBox,
    ...(actions ? [actions] : []),
    ...(extraNote ? [h('p', { class: 'note', style: 'margin:8px 0 0' }, extraNote)] : []),
    h('div', { class: 'actions' }, pinButton(pinCard)),
  );
  place(el, hit);
  if (evidence) {
    evidence.then((ev) => {
      pinCard.rows.push(...ev);
      if (hit.pin) { addPin(pinCard); hideInspector(); return; }
      if (ask !== inspectSeq || el.hidden || !ev.length) return;
      evBox.replaceChildren(h('div', { class: 'lbl', style: 'margin:8px 0 3px' }, hit.district ? Lx('Past flooding and drainage', 'น้ำท่วมที่ผ่านมาและระบบระบายน้ำ') : Lx('Measured nearby', 'ข้อมูลที่วัดได้ใกล้เคียง')), rowsEl(ev));
      place(el, hit);
    });
  } else if (hit.pin) { addPin(pinCard); hideInspector(); }
}

// ---------------------------------------------------------------- real event card
export function realHours() {
  if (realDayOverride !== null) return EVENT_DAYS[realDayOverride].at;
  const r = ctx.client.result;
  if (r && r.frames.length) {
    const tt = r.frames[Math.min(state.frame, r.frames.length - 1)].t / 3600;
    if (r.scenario.rainPreset === 'sept2026') return tt;
    return 39; // peak day when the run is not a replay of the event
  }
  return 39;
}

export function clearRealOverride() { realDayOverride = null; }

export function renderRealCard() {
  const el = document.getElementById('realCard')!;
  const hours = realHours();
  const day = ctx.maps.renderReal(hours);
  const r = ctx.client.result;
  const synced = realDayOverride === null && r?.scenario.rainPreset === 'sept2026';
  el.classList.toggle('min', realCardMin);
  el.replaceChildren(
    h('button', { class: 'collapse', type: 'button', 'aria-expanded': String(!realCardMin), title: realCardMin ? '+' : '–', onclick: () => { realCardMin = !realCardMin; renderRealCard(); } }, realCardMin ? '▴' : '▾'),
    h('h3', null, pick(day.date)),
    ...(synced ? [h('div', { class: 'note', style: 'margin:0' }, `${t('map.dayNote')}: ${timeLabel()}`)] : []),
    h('p', { class: 'note' }, pick(day.note)),
    h('div', { class: 'chips', style: 'margin-bottom:8px' }, ...EVENT_DAYS.map((d, i) => h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(d === eventDayAt(hours)),
      onclick: () => { realDayOverride = i; renderRealCard(); },
    }, pick(d.date).split(/[,(]/)[0].replace(/ ช่วงเย็น| evening/, '')))),
    ...[3, 2, 1].map((lv) => h('div', { class: 'row', style: 'gap:7px;font-size:12px;margin:2px 0' }, h('span', { style: `width:12px;height:12px;border-radius:3px;background:${SEVERITY_COLORS[lv]}` }), t(`sev.${lv}` as Key))),
    h('div', { class: 'row', style: 'gap:7px;font-size:12px;margin:2px 0' }, h('span', { style: 'width:12px;height:0;border-top:3px dotted #be123c' }), getLangRoads()),
    h('div', { class: 'src' }, t('map.realNote')),
  );
}

const getLangRoads = () => (document.documentElement.lang === 'th' ? 'ถนนที่มีรายงานน้ำท่วม (ตำแหน่งโดยประมาณ)' : 'Reported flooded roads (approx.)');
