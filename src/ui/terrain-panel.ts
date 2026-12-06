// Sidebar for Terrain mode: how the height colours are spread, hill shading, an optional
// "land below this height" tint, quick places to go, and where the heights come from.
import { h } from './dom.ts';
import { pick } from '../i18n.ts';
import { type Ctx, fmt } from '../ctx.ts';
import { sec, slider, renderPanel } from './panels.ts';
import type { RangeMode } from '../map/terrain.ts';

const L = (en: string, th: string) => pick({ en, th });
let statsEl: HTMLElement | null = null;
let lastCtx: Ctx | null = null;
let waterLevel = 2; // remembered while the tint is off

const m = (v: number, d = 0) => `${fmt(v, d)} ${L('m', 'ม.')}`;
const mh = (v: number) => m(v, Math.abs(v) < 10 ? 1 : 0);

function statsBody(ctx: Ctx): Node[] {
  const s = ctx.maps.terrain.shown;
  if (!s) return [h('p', { class: 'note' }, L('Loading heights…', 'กำลังโหลดความสูง…'))];
  if (!Number.isFinite(s.min)) return [h('p', { class: 'note' }, L('Only sea on screen.', 'บนจอมีแต่ทะเล'))];
  return [h('dl', { class: 'kv' },
    h('dt', null, L('Lowest ground on screen', 'พื้นต่ำสุดบนจอ')), h('dd', null, mh(s.min)),
    h('dt', null, L('Highest ground on screen', 'พื้นสูงสุดบนจอ')), h('dd', null, mh(s.max)),
    h('dt', null, L('Colours run from', 'ช่วงสี')), h('dd', null, `${fmt(s.lo)}–${m(s.hi)}`))];
}

/** Called after every new terrain picture, so the numbers follow the map without redrawing the panel. */
export function updateTerrainStats() {
  if (statsEl?.isConnected && lastCtx) statsEl.replaceChildren(...statsBody(lastCtx));
}

export function terrainPanel(ctx: Ctx): HTMLElement {
  lastCtx = ctx;
  const tr = ctx.maps.terrain;
  const s = tr.settings;
  statsEl = h('div', null, ...statsBody(ctx));

  // ---- colour range
  const ranges: { v: RangeMode; b: string; small: string }[] = [
    { v: 'auto', b: L('Auto', 'อัตโนมัติ'), small: L('fits the view', 'ตามที่เห็น') },
    { v: 'low', b: L('Low land', 'ที่ราบต่ำ'), small: '−1–20 m' },
    { v: 'plain', b: L('Plains', 'ที่ราบ'), small: '0–200 m' },
    { v: 'all', b: L('Country', 'ทั้งประเทศ'), small: '0–2,600 m' },
  ];
  const pickRange = (v: RangeMode) => { tr.set({ range: v }); renderPanel(); };
  const rangeSeg = h('div', { class: 'seg full lod' }, ...ranges.map((r) => h('button', {
    type: 'button', 'aria-pressed': String(s.range === r.v), onclick: () => pickRange(r.v),
  }, h('b', null, r.b), h('small', null, r.small))));
  const lo = h('input', { type: 'number', step: 1, value: s.range === 'custom' ? s.min : tr.shown?.lo ?? 0, 'aria-label': L('Lowest height', 'ความสูงต่ำสุด'), style: 'width:80px' });
  const hi = h('input', { type: 'number', step: 1, value: s.range === 'custom' ? s.max : tr.shown?.hi ?? 20, 'aria-label': L('Highest height', 'ความสูงสูงสุด'), style: 'width:80px' });
  const applyCustom = () => {
    const a = +lo.value, b = +hi.value;
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return;
    tr.set({ range: 'custom', min: a, max: b });
    renderPanel();
  };
  const custom = h('details', { class: 'more', open: s.range === 'custom' },
    h('summary', null, s.range === 'custom' ? L(`My own range: ${fmt(s.min)}–${fmt(s.max)} m`, `ช่วงที่กำหนดเอง: ${fmt(s.min)}–${fmt(s.max)} ม.`) : L('Set my own range', 'กำหนดช่วงเอง')),
    h('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px' },
      lo, h('span', null, '–'), hi, h('span', null, L('m', 'ม.')),
      h('button', { class: 'btn small', type: 'button', onclick: applyCustom }, L('Apply', 'ใช้'))));

  // ---- land below a water level
  const on = s.water !== null;
  const box = h('input', { type: 'checkbox', checked: on });
  box.addEventListener('change', () => { tr.set({ water: box.checked ? waterLevel : null }); renderPanel(); });
  const water = h('div', null,
    h('label', { class: 'check', style: 'display:flex;gap:8px;align-items:center;margin:4px 0' }, box, L('Paint land at or below a height in blue', 'ระบายสีน้ำเงินบนพื้นที่ต่ำกว่าหรือเท่ากับระดับที่เลือก')),
    on ? slider(L('Height', 'ระดับ'), waterLevel, -1, 30, 0.5, (v) => m(v, 1), (v) => { waterLevel = v; tr.set({ water: v }); }) : null,
    h('p', { class: 'help' }, L(
      'This only compares heights. It ignores dikes, pumps, canals and whether water can actually reach a place, so it is not a flood forecast. For a flood in Bangkok, use Simple or Pro mode.',
      'เป็นการเทียบความสูงเท่านั้น ไม่คิดคันกั้นน้ำ เครื่องสูบน้ำ คลอง หรือว่าน้ำไปถึงจริงหรือไม่ จึงไม่ใช่การพยากรณ์น้ำท่วม หากต้องการจำลองน้ำท่วมในกรุงเทพฯ ให้ใช้โหมดง่ายหรือมืออาชีพ')));

  // ---- quick places
  const go = (target: { center: [number, number]; zoom: number }) => ctx.maps.sim.goTo(target).catch(() => {});
  const places = h('div', { class: 'chips' },
    h('button', { type: 'button', class: 'chip', onclick: () => ctx.maps.zoomTo('thailand') }, L('All of Thailand', 'ทั้งประเทศ')),
    h('button', { type: 'button', class: 'chip', onclick: () => ctx.maps.zoomTo('bangkok') }, L('Bangkok', 'กรุงเทพฯ')),
    h('button', { type: 'button', class: 'chip', onclick: () => go({ center: [100.35, 14.6], zoom: 8 }) }, L('Chao Phraya plain', 'ที่ราบเจ้าพระยา')),
    h('button', { type: 'button', class: 'chip', onclick: () => go({ center: [98.487, 18.588], zoom: 11 }) }, L('Doi Inthanon (highest peak)', 'ดอยอินทนนท์ (ยอดสูงสุด)')),
    h('button', { type: 'button', class: 'chip', onclick: () => go({ center: [102.6, 15.4], zoom: 7 }) }, L('Khorat Plateau', 'ที่ราบสูงโคราช')),
    h('button', { type: 'button', class: 'chip', onclick: () => go({ center: [98.95, 8.2], zoom: 8 }) }, L('Andaman coast', 'ชายฝั่งอันดามัน')));

  return h('div', null,
    sec(L('Terrain: height of the ground', 'ภูมิประเทศ: ความสูงของพื้นดิน'),
      h('p', { class: 'help' }, L(
        'All of Thailand coloured by height above sea level, with hill shading. Click anywhere on the map to read the height there; pin the card to keep it.',
        'ทั้งประเทศไทยระบายสีตามความสูงจากระดับทะเล พร้อมเงาภูเขา คลิกที่ใดก็ได้บนแผนที่เพื่ออ่านความสูง และปักหมุดการ์ดไว้ได้')),
      statsEl),
    sec(L('Colours', 'สี'), rangeSeg, custom,
      slider(L('Hill shading', 'เงาภูเขา'), s.shade, 0, 2, 0.1, (v) => (v === 0 ? L('off', 'ปิด') : `×${v.toFixed(1)}`), (v) => tr.set({ shade: v }))),
    sec(L('Low ground', 'พื้นที่ต่ำ'), water),
    sec(L('Go to', 'ไปที่'), places),
    sec(L('Where the heights come from', 'ที่มาของข้อมูลความสูง'),
      h('p', { class: 'help' }, L(
        'Terrain Tiles on AWS (made by Mapzen), which blend open elevation data. In Thailand that is mainly the SRTM radar survey flown in February 2000 (about 30–90 m detail), with the sea floor from global bathymetry.',
        'Terrain Tiles บน AWS (จัดทำโดย Mapzen) ซึ่งรวมข้อมูลความสูงแบบเปิดหลายชุด สำหรับประเทศไทยส่วนใหญ่มาจากการสำรวจด้วยเรดาร์ SRTM เมื่อกุมภาพันธ์ 2543 (ละเอียดราว 30–90 ม.) และความลึกท้องทะเลจากข้อมูลระดับโลก')),
      h('p', { class: 'help' }, L(
        'The radar measured the top of whatever it saw, so forests and buildings add several metres. On flat land such as the Chao Phraya plain that error is as large as the real differences in height, so read single numbers there with care. Engine mode shows the ground the Bangkok flood model itself uses.',
        'เรดาร์วัดความสูงของสิ่งที่อยู่ด้านบนสุด ป่าและอาคารจึงทำให้ค่าสูงขึ้นหลายเมตร ในที่ราบอย่างลุ่มเจ้าพระยาความคลาดเคลื่อนนี้ใกล้เคียงกับความต่างของความสูงจริง จึงควรอ่านค่าเดี่ยว ๆ อย่างระมัดระวัง โหมดเบื้องหลังแสดงพื้นดินที่แบบจำลองน้ำท่วมกรุงเทพฯ ใช้')),
      h('p', { class: 'note' }, L('SRTM and GMTED2010 terrain data courtesy of the U.S. Geological Survey · Mapzen', 'ข้อมูล SRTM และ GMTED2010 โดย U.S. Geological Survey · Mapzen'))),
  );
}
