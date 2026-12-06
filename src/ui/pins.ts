// Pinned cards: keep several popups open at once and compare what was measured at each place with what
// the simulation gives there. The simulated part follows the timeline.
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import Graphic from '@arcgis/core/Graphic.js';
import Point from '@arcgis/core/geometry/Point.js';

import { h, svg, ICONS } from './dom.ts';
import { pick, t, type Key } from '../i18n.ts';
import { state } from '../store.ts';
import { type Ctx, districtName, fmt, fmtDepth, fmtHours } from '../ctx.ts';
import { CAUSES } from '../sim/engine.ts';
import type { CardRow, InfoCard } from '../map/extra-layers.ts';

const L = (en: string, th: string) => pick({ en, th });
const MAX = 8;

interface Pin { id: number; card: InfoCard; district: number | null; sim: HTMLElement }

let ctx: Ctx;
let pins: Pin[] = [];
let seq = 0;
let layer: GraphicsLayer;
let box: HTMLElement;
let collapsed = false;

export function initPins(c: Ctx) {
  ctx = c;
  box = document.getElementById('pins')!;
  layer = new GraphicsLayer({ title: 'pins' });
  ctx.maps.sim.map!.add(layer);
  render();
}

export const pinCount = () => pins.length;

export function addPin(card: InfoCard) {
  // the same place twice replaces the older card
  pins = pins.filter((p) => !(Math.abs(p.card.lon - card.lon) < 1e-6 && Math.abs(p.card.lat - card.lat) < 1e-6 && p.card.title === card.title));
  if (pins.length >= MAX) pins.shift();
  pins.push({ id: ++seq, card, district: ctx.maps.districtAt(card.lon, card.lat), sim: h('dl', { class: 'kv' }) });
  collapsed = false;
  render();
  refreshPins();
}

/** A small tag saying where a number comes from. */
export function tagEl(tag: CardRow['tag']) {
  if (!tag) return null;
  const text = tag === 'observed' ? L('measured', 'วัดจริง') : tag === 'derived' ? L('worked out', 'คำนวณ') : L('model', 'แบบจำลอง');
  return h('span', { class: `tag tag-${tag}`, title: tag === 'observed' ? L('Reported or measured by the source', 'ข้อมูลที่หน่วยงานรายงานหรือวัดได้') : tag === 'derived' ? L('Calculated here from the source data', 'คำนวณจากข้อมูลต้นทาง') : L('A model input or result, not a measurement', 'ค่าในแบบจำลอง ไม่ใช่ค่าที่วัดได้') }, text);
}

export const rowsEl = (rows: CardRow[]) => h('dl', { class: 'kv' }, ...rows.flatMap((r) => [h('dt', null, r.k), h('dd', null, r.v, tagEl(r.tag))]));

/** Every field as the source gives it, folded away. */
export const moreEl = (rows?: CardRow[]) => (rows?.length ? h('details', { class: 'more' }, h('summary', null, L(`All ${rows.length} fields in the source`, `ข้อมูลทั้งหมดจากแหล่ง (${rows.length} รายการ)`)), h('dl', { class: 'kv raw' }, ...rows.flatMap((r) => [h('dt', null, r.k), h('dd', null, r.v)]))) : null);

function render() {
  layer.removeAll();
  pins.forEach((p, i) => {
    const geometry = new Point({ longitude: p.card.lon, latitude: p.card.lat });
    layer.add(new Graphic({ geometry, symbol: { type: 'simple-marker', style: 'circle', size: 17, color: [15, 23, 42, 0.92], outline: { color: [255, 255, 255, 1], width: 1.5 } } as never }));
    layer.add(new Graphic({ geometry, symbol: { type: 'text', text: String(i + 1), color: [255, 255, 255, 1], yoffset: -3.5, font: { size: 9, weight: 'bold', family: 'sans-serif' } } as never }));
  });
  box.hidden = !pins.length;
  if (!pins.length) { box.replaceChildren(); return; }
  const head = h('div', { class: 'pins-head' },
    h('strong', null, L(`Pinned (${pins.length})`, `ปักหมุด (${pins.length})`)),
    h('span', { class: 'note' }, L('measured vs simulated', 'วัดจริง เทียบ แบบจำลอง')),
    h('button', { class: 'btn small ghost', type: 'button', onclick: () => { collapsed = !collapsed; render(); } }, collapsed ? L('Show', 'แสดง') : L('Hide', 'ซ่อน')),
    h('button', { class: 'btn small ghost', type: 'button', onclick: () => { pins = []; render(); } }, L('Clear', 'ล้าง')));
  box.replaceChildren(head, ...(collapsed ? [] : pins.map((p, i) => cardEl(p, i))));
}

function cardEl(p: Pin, i: number) {
  const c = p.card;
  return h('article', { class: 'pin' },
    h('header', null,
      h('span', { class: 'num' }, String(i + 1)),
      h('h4', null, c.title),
      h('button', { class: 'icon', type: 'button', title: L('Zoom to', 'ซูมไปที่'), 'aria-label': L('Zoom to', 'ซูมไปที่'), onclick: () => ctx.maps.sim.goTo({ center: [c.lon, c.lat], zoom: Math.max(ctx.maps.sim.zoom, 14) }).catch(() => {}) }, svg('<circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>', 14)),
      h('button', { class: 'icon', type: 'button', title: t('common.delete'), 'aria-label': t('common.delete'), onclick: () => { pins = pins.filter((x) => x !== p); render(); } }, svg(ICONS.close, 14))),
    c.rows.length ? rowsEl(c.rows) : null,
    moreEl(c.more),
    h('div', { class: 'pin-sim' }, h('div', { class: 'lbl' }, L('Simulation here', 'แบบจำลอง ณ จุดนี้')), p.sim),
    c.action ? h('button', { class: 'btn small block', type: 'button', style: 'margin-top:6px', onclick: c.action.run }, c.action.label) : null,
    h('div', { class: 'src' }, c.source, c.link ? [' · ', h('a', { href: c.link.href, target: '_blank', rel: 'noopener' }, c.link.text)] : null),
  );
}

let busy = false, again = false;
/** Fills in the simulated values at every pin for the frame on screen. */
export async function refreshPins() {
  if (!pins.length) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    const r = ctx.client.result;
    for (const p of pins) {
      if (!r || !r.frames.length) {
        p.sim.replaceChildren(h('dt', null, ''), h('dd', { class: 'note', style: 'text-align:left' }, L('Run a simulation (or open a ready-made result) to compare.', 'จำลองหรือเปิดผลสำเร็จรูปเพื่อเปรียบเทียบ')));
        continue;
      }
      const fi = Math.min(state.frame, r.frames.length - 1), f = r.frames[fi];
      const q = await ctx.client.query(fi, p.card.lon, p.card.lat);
      const rows: [string, string][] = [[L('Time', 'เวลา'), fmtHours(f.t / 3600)]];
      if (!q || !q.inside) rows.push(['', L('Outside the simulated area (Bangkok)', 'อยู่นอกพื้นที่จำลอง (กรุงเทพฯ)')]);
      else if (q.water === 'river' || q.water === 'sea') rows.push([L('Water', 'น้ำ'), q.water === 'river' ? `${t('insp.river')} · ${fmt(r.scenario.river.stage, 2)} m` : t('insp.sea')]);
      else {
        rows.push([t('insp.depth'), fmtDepth(q.depth ?? 0)]);
        if (q.maxDepth !== null) rows.push([t('insp.max'), fmtDepth(q.maxDepth)]);
        if (q.start !== null) rows.push([t('insp.start'), fmtHours(q.start / 3600)]);
        if (q.duration) rows.push([t('insp.duration'), fmtHours(q.duration / 3600)]);
        if (q.cause !== null) rows.push([t('insp.cause'), t(`cause.${CAUSES[q.cause]}` as Key)]);
        rows.push([t('insp.ground'), `${q.ground.toFixed(2)} ${t('unit.m')}`]);
      }
      if (p.district) rows.push([L(`${districtName(ctx.meta, p.district)} flooded`, `${districtName(ctx.meta, p.district)} น้ำท่วม`), `${fmt((f.districtFlooded[p.district] || 0) * 100, 1)}%`]);
      p.sim.replaceChildren(...rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
    }
  } finally {
    busy = false;
    if (again) { again = false; refreshPins(); }
  }
}

let timer = 0;
export function refreshPinsSoon() { clearTimeout(timer); timer = window.setTimeout(refreshPins, 250); }
export function rerenderPins() { render(); refreshPins(); }
