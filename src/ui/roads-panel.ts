// Roads in the results: how much of the road network is under water, and which roads are cut off.
// The figures come from the render worker (it holds the water levels); they fill in when they arrive.
import { h } from './dom.ts';
import { t, pick, type Key } from '../i18n.ts';
import { state } from '../store.ts';
import { type Ctx, fmt, fmtDepth } from '../ctx.ts';
import { ROAD_CLASSES, ROAD_STATUS, roadName } from '../sim/roads.ts';
import type { RoadStats } from '../render/road-render.ts';

const Lx = (en: string, th: string) => pick({ en, th });
let ctx: Ctx;
export function initRoadsPanel(c: Ctx) { ctx = c; }

/** 'now' = the timeline's moment; 'worst' = the deepest water of the whole run */
let when: 'now' | 'worst' = 'worst';
let showAll = false;
/** the section follows the timeline (main.ts redraws the panel when the time moves) */
export const roadsFollowTime = () => when === 'now';
const cache = new Map<string, RoadStats>();

export const CLASS_NAMES: Record<string, { en: string; th: string }> = {
  motorway: { en: 'Motorway', th: 'ทางพิเศษ/มอเตอร์เวย์' },
  trunk: { en: 'Highway', th: 'ทางหลวงสายหลัก' },
  primary: { en: 'Main road', th: 'ถนนสายหลัก' },
  secondary: { en: 'Secondary road', th: 'ถนนสายรอง' },
  tertiary: { en: 'Local road', th: 'ถนนสายย่อย' },
  unclassified: { en: 'Minor road', th: 'ถนนทั่วไป' },
  residential: { en: 'Soi / residential street', th: 'ซอย / ถนนในชุมชน' },
};
export const className = (cls: number) => pick(CLASS_NAMES[ROAD_CLASSES[cls]] ?? CLASS_NAMES.residential);

/** The roads section of the results (null when there is no road file or no run). */
export function roadsSection(rerender: () => void): HTMLElement | null {
  const r = ctx.client.result, meta = ctx.client.roads;
  if (!r || !r.frames.length || !meta) return null;
  const sel: number | 'max' = when === 'worst' && r.done ? 'max' : Math.min(state.frame, r.frames.length - 1);
  const key = `${r.id}/${sel}`;
  const box = h('div', null);
  const fill = (st: RoadStats | null) => {
    if (!st) { box.replaceChildren(h('p', { class: 'note' }, Lx('Working out the roads…', 'กำลังคำนวณถนน…'))); return; }
    const total = st.km.reduce((a, b) => a + b, 0) || 1;
    const bar = h('div', { class: 'road-bar', title: Lx('Share of all roads in the model area', 'สัดส่วนของถนนทั้งหมดในพื้นที่จำลอง') },
      ...ROAD_STATUS.map((s, i) => h('i', { style: `width:${(st.km[i] / total) * 100}%;background:rgb(${s.colour.join(',')})` })));
    const rows = ROAD_STATUS.slice(1).map((s, j) => {
      const i = j + 1;
      return h('div', { class: 'row', style: 'gap:7px;font-size:12px;margin:2px 0' },
        h('span', { style: `width:14px;height:0;border-top:3px solid rgb(${s.colour.join(',')})` }),
        h('span', { style: 'flex:1' }, t(`road.${s.key}` as Key)),
        h('b', null, `${fmt(st.km[i], st.km[i] < 10 ? 1 : 0)} ${Lx('km', 'กม.')}`),
        h('span', { class: 'note', style: 'width:64px;text-align:right' }, st.mainKm[i] > 0.05 ? Lx(`${fmt(st.mainKm[i], 1)} main`, `สายหลัก ${fmt(st.mainKm[i], 1)}`) : ''));
    });
    const list = (showAll ? st.roads : st.roads.slice(0, 12)).map((x) => h('tr', { class: 'click', title: Lx('Show on the map', 'ดูบนแผนที่'), onclick: () => ctx.maps.goBoth({ center: [x.lon, x.lat], zoom: 16 }) },
      h('td', null, h('div', null, roadName(meta.roads[x.id], state.lang) || Lx('(no name)', '(ไม่มีชื่อ)')), h('div', { class: 'note' }, className(x.cls))),
      h('td', { class: 'num' }, fmtDepth(x.deepest / 100)),
      h('td', { class: 'num' }, x.km30 >= 0.05 ? `${fmt(x.km30, 1)}` : '–'),
      h('td', { class: 'num' }, `${fmt(x.km15, 1)}`)));
    box.replaceChildren(
      bar, ...rows,
      st.roads.length ? h('table', { class: 't', style: 'margin-top:8px' },
        h('thead', null, h('tr', null, h('th', null, Lx('Road', 'ถนน')), h('th', { class: 'num' }, Lx('Deepest', 'ลึกสุด')), h('th', { class: 'num', title: Lx('Length under 30 cm or more: closed to cars', 'ความยาวที่น้ำ 30 ซม. ขึ้นไป: รถเล็กผ่านไม่ได้') }, Lx('≥30 cm km', '≥30 ซม. กม.')), h('th', { class: 'num', title: Lx('Length under 15 cm or more', 'ความยาวที่น้ำ 15 ซม. ขึ้นไป') }, Lx('≥15 cm km', '≥15 ซม. กม.')))),
        h('tbody', null, ...list)) : h('p', { class: 'note', style: 'margin-top:6px' }, Lx('No road has 15 cm of water or more.', 'ไม่มีถนนที่น้ำลึก 15 ซม. ขึ้นไป')),
      st.roads.length > 12 ? h('button', { class: 'btn small', type: 'button', style: 'margin-top:6px', onclick: () => { showAll = !showAll; rerender(); } }, showAll ? Lx('Show fewer', 'แสดงน้อยลง') : Lx(`Show ${st.roads.length} roads`, `แสดง ${st.roads.length} สาย`)) : '',
    );
  };
  if (cache.has(key)) fill(cache.get(key)!);
  else {
    fill(null);
    // the water levels may still be on their way to the render worker: ask again shortly
    const ask = (tries: number) => ctx.client.roadStats(sel).then((st) => {
      if (!st) { if (tries > 0 && ctx.client.result?.id === r.id) setTimeout(() => ask(tries - 1), 400); return; }
      if (cache.size > 30) cache.clear();
      cache.set(key, st);
      if (box.isConnected) fill(st);
    });
    ask(15);
  }
  const seg = h('div', { class: 'seg', style: 'margin-bottom:8px' },
    ...(['worst', 'now'] as const).map((w) => h('button', { type: 'button', 'aria-pressed': String(when === w), disabled: w === 'worst' && !r.done, onclick: () => { when = w; rerender(); } },
      w === 'worst' ? Lx('Worst of the run', 'แย่ที่สุดของการจำลอง') : Lx('At the timeline time', 'ณ เวลาบนแถบเวลา'))));
  const used = r.scenario.roadBanks === true;
  return h('section', { class: 'sec' }, h('h3', null, Lx('Roads', 'ถนน')),
    seg, box,
    h('p', { class: 'note', style: 'margin-top:8px' }, Lx(
      `Depth on the road surface, ${used ? 'with raised roads holding water' : 'on bare ground (raised roads were off)'}. Roads © OpenStreetMap contributors (${meta.osmDate || ''}); road height: Copernicus 30 m elevation. Limits for people and cars: US National Weather Service. Bridges are taken as dry; underpasses can be deeper than shown.`,
      `ความลึกบนผิวถนน ${used ? 'โดยถนนที่ยกสูงกั้นน้ำ' : 'บนพื้นดินเปล่า (ปิดถนนยกสูง)'} ถนน © ผู้ร่วมพัฒนา OpenStreetMap (${meta.osmDate || ''}) ความสูงถนน: ข้อมูลความสูง Copernicus 30 ม. เกณฑ์สำหรับคนเดินและรถ: กรมอุตุนิยมวิทยาสหรัฐฯ (NWS) สะพานถือว่าแห้ง ทางลอดอาจลึกกว่าที่แสดง`)));
}

/** The road setting of the scenario (Drainage tab). */
export function roadSetting(toggle: (label: string, checked: boolean, onChange: (v: boolean) => void) => HTMLElement, changed: () => void): HTMLElement {
  const meta = ctx.client.roads, s = state.scenario;
  return h('section', { class: 'sec' }, h('h3', null, Lx('Roads', 'ถนน')),
    meta ? toggle(Lx('Raised roads hold and steer water', 'ถนนที่ยกสูงกั้นและบังคับทางน้ำ'), s.roadBanks === true, (v) => { s.roadBanks = v; changed(); }) : null,
    h('p', { class: 'help' }, meta
      ? Lx(`${fmt(meta.km)} km of road from OpenStreetMap (${meta.osmDate || 'date unknown'}). Where a road stands above the ground (heights from the 30 m elevation, ${fmt((meta.raised / Math.max(1, meta.samples)) * 100)}% of road length), it works as a low bank: water crosses it only once it is higher than the road. Bridges, underpasses and canal crossings let water through. Heights are read only for roads wide enough to fill a 30 m elevation pixel (motorway to secondary road, at most 1.5–3 m above the ground); narrower roads are taken at ground level unless OpenStreetMap marks an embankment, and readings over 4 m are taken as a viaduct (a motorway on it is treated as a bridge; a road under it stays at ground level).`,
        `ถนน ${fmt(meta.km)} กม. จาก OpenStreetMap (${meta.osmDate || 'ไม่ทราบวันที่'}) ถนนที่สูงกว่าพื้นดิน (ความสูงจากข้อมูล 30 ม. คิดเป็น ${fmt((meta.raised / Math.max(1, meta.samples)) * 100)}% ของความยาวถนน) ทำหน้าที่เป็นคันกั้นน้ำเตี้ย ๆ น้ำข้ามได้เมื่อสูงกว่าถนน สะพาน ทางลอด และจุดที่ถนนข้ามคลองให้น้ำผ่าน วัดความสูงเฉพาะถนนที่กว้างพอเต็มช่องข้อมูล 30 ม. (มอเตอร์เวย์ถึงถนนสายรอง สูงกว่าพื้นดินได้ไม่เกิน 1.5–3 ม.) ถนนที่แคบกว่าถือว่าอยู่ระดับพื้นดิน เว้นแต่ OpenStreetMap ระบุว่าอยู่บนคันดิน ค่าที่สูงเกิน 4 ม. ถือเป็นทางยกระดับ (มอเตอร์เวย์บนนั้นถือเป็นสะพาน ถนนที่อยู่ข้างใต้ถือว่าอยู่ระดับพื้นดิน)`)
      : Lx('Road data is not built yet (scripts/build-roads.mjs). The model runs on bare ground.', 'ยังไม่มีข้อมูลถนน (scripts/build-roads.mjs) แบบจำลองใช้พื้นดินเปล่า')));
}
