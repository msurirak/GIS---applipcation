// Sidebar for Terrain mode, which is a split screen: the height of the ground on the left map and the
// flood simulation on the right map. Each map has its own section with a few big, simple controls.
import { h, svg, ICONS } from './dom.ts';
import { pick, t, type Key } from '../i18n.ts';
import { state, emit, type Overlay } from '../store.ts';
import { type Ctx, fmt } from '../ctx.ts';
import { sec, renderPanel, quickRainButtons } from './panels.ts';
import { newZoneId } from '../sim/presets.ts';
import { TMD_CLASSES, fieldGrid } from '../data/rain-pattern.ts';

const L = (en: string, th: string) => pick({ en, th });
let statsEl: HTMLElement | null = null;
let runEl: HTMLElement | null = null;
let lastCtx: Ctx | null = null;
let waterLevel = 2; // remembered while the tint is off

const m = (v: number, d = 0) => `${fmt(v, d)} ${L('m', 'ม.')}`;
const mh = (v: number) => m(v, Math.abs(v) < 10 ? 1 : 0);

function seg<T extends string | number>(options: { v: T; label: string }[], value: T, onPick: (v: T) => void) {
  return h('div', { class: 'seg full big' }, ...options.map((o) => h('button', {
    type: 'button', 'aria-pressed': String(o.v === value), onclick: () => onPick(o.v),
  }, o.label)));
}
const field = (label: string, ...body: (Node | null)[]) => h('div', { class: 'field' }, h('div', { class: 'lbl' }, label), ...body);
const sideHead = (side: 'left' | 'right', title: string) => h('span', { class: 'side-head' },
  h('span', { class: `side-icon ${side}` }, side === 'left' ? '◧' : '◨'), title);

function statsBody(ctx: Ctx): Node[] {
  const s = ctx.maps.terrain.shown;
  if (!s) return [h('p', { class: 'note' }, L('Loading heights…', 'กำลังโหลดความสูง…'))];
  if (!Number.isFinite(s.min)) return [h('p', { class: 'note' }, L('Only sea on screen.', 'บนจอมีแต่ทะเล'))];
  return [h('p', { class: 'note', style: 'margin:0' }, L(`On screen: lowest ${mh(s.min)}, highest ${mh(s.max)}`, `บนจอ: ต่ำสุด ${mh(s.min)} สูงสุด ${mh(s.max)}`))];
}

function runBody(ctx: Ctx): Node[] {
  const st = ctx.client.status, r = ctx.client.result;
  const rain = state.scenario.rain[0]?.label;
  const text = st.phase === 'running' ? L(`Running… ${Math.round(st.share * 100)}%`, `กำลังจำลอง… ${Math.round(st.share * 100)}%`)
    : r && r.frames.length ? L(`Showing: ${r.scenario.rain[0]?.label || 'last run'}. Move the time slider under the maps.`, `แสดง: ${r.scenario.rain[0]?.label || 'ผลล่าสุด'} เลื่อนแถบเวลาใต้แผนที่ได้`)
      : L(`No run yet${rain ? ` (rain set: ${rain})` : ''}. Pick a rain above.`, `ยังไม่ได้จำลอง${rain ? ` (ฝนที่ตั้งไว้: ${rain})` : ''} เลือกฝนด้านบน`);
  return [
    h('p', { class: 'note', style: 'margin:0 0 6px' }, text),
    h('div', { style: 'display:flex;gap:6px' },
      h('button', { class: `btn ${st.running ? 'danger' : 'primary'}`, type: 'button', style: 'flex:1', onclick: () => (st.running ? ctx.client.cancel() : ctx.run()) },
        svg(st.running ? ICONS.stop : ICONS.run, 15), st.running ? L('Stop', 'หยุด') : L('Run again', 'จำลองอีกครั้ง'))),
  ];
}

/** Called after the terrain changes, so the numbers follow the map without redrawing the panel. */
export function updateTerrainStats() {
  if (statsEl?.isConnected && lastCtx) statsEl.replaceChildren(...statsBody(lastCtx));
}
/** Called when the simulation starts, moves on or finishes. */
export function updateTerrainRun() {
  if (runEl?.isConnected && lastCtx) runEl.replaceChildren(...runBody(lastCtx));
}

export function terrainPanel(ctx: Ctx): HTMLElement {
  lastCtx = ctx;
  const tr = ctx.maps.terrain;
  const s = tr.settings;
  statsEl = h('div', null, ...statsBody(ctx));
  runEl = h('div', null, ...runBody(ctx));
  const redo = () => renderPanel();

  // ---- left map: terrain
  const waterOn = s.water !== null;
  const waterChoice = waterOn ? (([1, 2, 5, 10] as const).find((v) => v === s.water) ?? -1) : 0;
  const left = sec(sideHead('left', L('Left map · Height of the ground', 'แผนที่ซ้าย · ความสูงของพื้นดิน')),
    field(L('Colours', 'สี'),
      seg([{ v: 'bands', label: L('Height bands', 'แบ่งช่วงความสูง') }, { v: 'fit', label: L('More detail here', 'ละเอียดตามที่เห็น') }] as const, s.colours, (v) => { tr.set({ colours: v }); redo(); }),
      h('p', { class: 'help' }, s.colours === 'bands'
        ? L('Fixed bands from below sea level to mountain tops, the same everywhere. The legend is on the left map.', 'ช่วงสีคงที่ตั้งแต่ต่ำกว่าระดับทะเลถึงยอดเขา เหมือนกันทุกที่ ดูคำอธิบายสีบนแผนที่ซ้าย')
        : L('Colours stretch over the heights on screen, so small differences show. They change as you move.', 'สีปรับตามความสูงที่เห็นบนจอ จึงเห็นความต่างเล็ก ๆ ได้ และจะเปลี่ยนเมื่อเลื่อนแผนที่'))),
    field(L('Hill shading', 'เงาภูเขา'),
      seg([{ v: 0, label: L('Off', 'ปิด') }, { v: 0.6, label: L('Light', 'อ่อน') }, { v: 1.2, label: L('Strong', 'เข้ม') }], s.shade === 0 ? 0 : s.shade < 0.9 ? 0.6 : 1.2, (v) => { tr.set({ shade: v }); redo(); })),
    field(L('Paint low ground blue', 'ระบายพื้นที่ต่ำเป็นสีน้ำเงิน'),
      seg([{ v: 0, label: L('Off', 'ปิด') }, { v: 1, label: '≤ 1 m' }, { v: 2, label: '≤ 2 m' }, { v: 5, label: '≤ 5 m' }, { v: 10, label: '≤ 10 m' }], waterChoice, (v) => {
        if (v) waterLevel = v;
        tr.set({ water: v ? v : null }); redo();
      }),
      waterOn ? (() => {
        const val = h('span', { class: 'val' }, m(s.water!, 1));
        const input = h('input', { type: 'range', min: -1, max: 30, step: 0.5, value: s.water!, 'aria-label': L('Height', 'ระดับ') });
        let tmr = 0;
        input.addEventListener('input', () => {
          waterLevel = +input.value; val.textContent = m(waterLevel, 1);
          clearTimeout(tmr); tmr = window.setTimeout(() => tr.set({ water: waterLevel }), 120);
        });
        return h('div', { class: 'field', style: 'margin-top:6px' }, h('label', null, h('span', null, L('Exact height', 'ระดับที่ต้องการ')), val), input);
      })() : null,
      h('p', { class: 'help' }, L('Only compares heights: it ignores dikes, pumps and whether water can reach a place. The right map shows a real simulation.', 'เทียบความสูงเท่านั้น ไม่คิดคันกั้นน้ำ เครื่องสูบน้ำ หรือว่าน้ำไปถึงหรือไม่ แผนที่ขวาคือการจำลองจริง'))),
    statsEl,
  );

  // ---- right map: flood simulation
  const g = ctx.meta.coarse;
  const shows: { v: Overlay; key: Key }[] = [{ v: 'depth', key: 'ov.depth' }, { v: 'max', key: 'ov.max' }, { v: 'duration', key: 'ov.duration' }, { v: 'district', key: 'ov.district' }];
  const right = sec(sideHead('right', L('Right map · Flood simulation (Bangkok)', 'แผนที่ขวา · จำลองน้ำท่วม (กรุงเทพฯ)')),
    field(L('Rain — one click runs the simulation', 'ฝน — คลิกครั้งเดียวเริ่มจำลอง'),
      quickRainButtons((q, f) => {
        const sc = state.scenario;
        const cls = TMD_CLASSES.find((c) => c.id === q.id)!;
        sc.rain = [{ id: newZoneId(), kind: 'paint', paint: { nx: g.nx, ny: g.ny, lon0: g.lon0, lat1: g.lat1, cell: g.cell, data: fieldGrid(g, f) }, rate: 1, startH: 0, durationH: q.hours, profile: q.profile, color: '#0ea5e9', label: `${pick(cls)} · ${q.totalMm} mm` }];
        sc.rainPreset = 'custom';
        sc.durationH = Math.max(6, Math.ceil(q.hours * 3));
        emit('scenario');
        ctx.run();
        redo();
      })),
    field(L('Show', 'แสดง'),
      seg(shows.map((o) => ({ v: o.v, label: t(o.key) })), state.overlay, (v) => { state.overlay = v; emit('overlay'); redo(); })),
    runEl,
    h('button', { class: 'btn small', type: 'button', style: 'margin-top:8px', onclick: () => document.querySelector<HTMLButtonElement>('#modeSeg button[data-mode="pro"]')?.click() },
      L('More rain, drain and pump settings: Pro mode', 'ตั้งค่าฝน ท่อ และเครื่องสูบเพิ่มเติม: โหมดมืออาชีพ')),
  );

  // ---- both maps
  const go = (center: [number, number], zoom: number) => ctx.maps.goBoth({ center, zoom });
  const places = h('div', { class: 'chips' },
    h('button', { type: 'button', class: 'chip', onclick: () => ctx.maps.zoomTo('bangkok') }, L('Bangkok', 'กรุงเทพฯ')),
    h('button', { type: 'button', class: 'chip', onclick: () => ctx.maps.zoomTo('thailand') }, L('All of Thailand', 'ทั้งประเทศ')),
    h('button', { type: 'button', class: 'chip', onclick: () => go([100.35, 14.6], 8) }, L('Chao Phraya plain', 'ที่ราบเจ้าพระยา')),
    h('button', { type: 'button', class: 'chip', onclick: () => go([98.487, 18.588], 11) }, L('Doi Inthanon (highest peak)', 'ดอยอินทนนท์ (ยอดสูงสุด)')),
    h('button', { type: 'button', class: 'chip', onclick: () => go([102.6, 15.4], 7) }, L('Khorat Plateau', 'ที่ราบสูงโคราช')),
    h('button', { type: 'button', class: 'chip', onclick: () => go([98.95, 8.2], 8) }, L('Andaman coast', 'ชายฝั่งอันดามัน')));

  return h('div', null,
    h('p', { class: 'help', style: 'margin:2px 2px 12px' }, L(
      'Split screen: ground height on the left, the flood simulation on the right. The two maps move together. Click either map for details.',
      'แบ่งจอ: ความสูงพื้นดินด้านซ้าย การจำลองน้ำท่วมด้านขวา แผนที่ทั้งสองเลื่อนไปพร้อมกัน คลิกแผนที่ใดก็ได้เพื่อดูรายละเอียด')),
    left,
    right,
    sec(L('Both maps · Go to', 'ทั้งสองแผนที่ · ไปที่'), places),
    h('details', { class: 'more' }, h('summary', null, L('Where the heights come from', 'ที่มาของข้อมูลความสูง')),
      h('p', { class: 'help' }, L(
        'Esri World Elevation (Terrain 3D), compiled from several national and global sources and served as map tiles. On flat land such as the Chao Phraya plain the heights can be a few metres off, which is as large as the real differences, so read single numbers there with care. Engine mode shows the ground the Bangkok flood model itself uses.',
        'Esri World Elevation (Terrain 3D) รวบรวมจากแหล่งข้อมูลระดับประเทศและระดับโลกหลายแหล่ง ในที่ราบอย่างลุ่มเจ้าพระยาความสูงอาจคลาดเคลื่อนได้หลายเมตร ซึ่งใกล้เคียงกับความต่างจริง จึงควรอ่านค่าเดี่ยว ๆ อย่างระมัดระวัง โหมดเบื้องหลังแสดงพื้นดินที่แบบจำลองน้ำท่วมกรุงเทพฯ ใช้'))),
  );
}
