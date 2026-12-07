// Sidebar for Thailand mode: the whole country on ~2.8 km cells, with fine 180 m cells in the areas where
// floods are common. Rain from the live ThaiWater gauges or the same everywhere; run; step through time.
import { h } from './dom.ts';
import { pick } from '../i18n.ts';
import { state, remember, type CountryCfg } from '../store.ts';
import { type Ctx, fmt, fmtDepth } from '../ctx.ts';
import { sec, renderPanel } from './panels.ts';
import { loadRain24h, loadThaiPumps } from '../data/live.ts';
import { DEPTH_STOPS } from '../map/country-layer.ts';
import { patchLabel, type CountryPatchInfo, type CountryScenario } from '../sim/country.ts';

const L = (en: string, th: string) => pick({ en, th });

const save = () => remember('bfs.country', JSON.stringify(state.countryCfg));

let frame = 0;
let playTimer: number | null = null;
let liveNote = '';
let lastCtx: Ctx | null = null;

function seg<T extends string | number>(options: { v: T; label: string }[], value: T, onPick: (v: T) => void) {
  return h('div', { class: 'seg full' }, ...options.map((o) => h('button', { type: 'button', 'aria-pressed': String(o.v === value), onclick: () => onPick(o.v) }, o.label)));
}
const field = (label: string, ...body: (Node | null)[]) => h('div', { class: 'field' }, h('div', { class: 'lbl' }, label), ...body);
let allPatches: CountryPatchInfo[] = [];
const patchName = (p: CountryPatchInfo) => patchLabel(p, allPatches, state.lang);
const timeLabel = (t: number) => {
  const d = Math.floor(t / 86400) + 1, hh = Math.floor((t % 86400) / 3600), mm = Math.floor((t % 3600) / 60);
  return L(`Day ${d} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, `วันที่ ${d} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} น.`);
};

/** Shows a saved moment of the latest run on the map. */
export function showCountryFrame(ctx: Ctx, k = frame) {
  const r = ctx.country.run;
  if (!r || !r.frames.length) { ctx.maps.country.draw([], null); return; }
  frame = Math.max(0, Math.min(k, r.frames.length - 1));
  while (frame > 0 && !r.frames[frame]) frame--;
  ctx.maps.country.draw(r.info, r.frames[frame] ?? null);
}

// ---------------------------------------------------------------- pumping stations
// Drainage-type stations (drainage, mobile units, pumping gates, mixed use) with an exact location drain at
// their listed rate, or at a typical rate taken from the listed ones; the rest are shown on the map only.
const DRAINS = new Set(['drainage', 'gate', 'mixed', 'mobile']);
interface PumpPlan { list: { lon: number; lat: number; q: number }[]; listed: number; typical: number; median: number; small: number; approx: number; shownOnly: number; total: number; failed: string[] }
let plan: PumpPlan | null = null;
let planErr = '';
async function pumpPlan(): Promise<PumpPlan | null> {
  if (plan) return plan;
  try {
    const d = await loadThaiPumps();
    const caps = d.features.filter((f) => f.properties.kind === 'drainage' && (f.properties.cap ?? 0) > 0).map((f) => f.properties.cap!).sort((a, b) => a - b);
    const median = caps.length ? caps[caps.length >> 1] : 3, small = caps.length ? caps[Math.floor(caps.length / 4)] : 1;
    const p: PumpPlan = { list: [], listed: 0, typical: 0, median, small, approx: 0, shownOnly: 0, total: 0, failed: d.sources.filter((s) => !s.ok).map((s) => s.title || s.id) };
    for (const f of d.features) {
      const x = f.properties, count = x.count || 1;
      p.total += count;
      if (!DRAINS.has(x.kind)) { p.shownOnly += count; continue; }
      if (x.loc !== 'exact') { p.approx += count; continue; }
      const listed = (x.cap ?? 0) > 0;
      const q = listed ? x.cap! : x.kind === 'mobile' ? small : median;
      if (listed) p.listed += count; else p.typical += count;
      p.list.push({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], q: q * count });
    }
    plan = p;
    return p;
  } catch (e) {
    planErr = String((e as Error)?.message || e);
    return null;
  }
}

function pumpNote(): string {
  if (!plan) return planErr ? L(`The pumping stations could not be loaded: ${planErr}`, `โหลดสถานีสูบน้ำไม่ได้: ${planErr}`) : L('Loading the pumping stations…', 'กำลังโหลดสถานีสูบน้ำ…');
  const p = plan, drain = p.listed + p.typical;
  const en = `${fmt(drain)} drainage stations drain: ${fmt(p.listed)} at their listed rate, ${fmt(p.typical)} at a typical rate (${fmt(p.median, 1)} m³/s, the median of the listed ones; mobile units ${fmt(p.small, 2)} m³/s, the lowest quarter). ${fmt(p.shownOnly)} irrigation, water-supply or unknown-use stations and ${fmt(p.approx)} with only an approximate location are on the map but do not drain. They pump new flood water out to the rivers.`;
  const th = `สถานีระบายน้ำ ${fmt(drain)} แห่งสูบน้ำออก: ${fmt(p.listed)} แห่งตามอัตราที่ระบุ ${fmt(p.typical)} แห่งใช้อัตราทั่วไป (${fmt(p.median, 1)} ลบ.ม./วินาที ค่ากลางของที่ระบุ; หน่วยเคลื่อนที่ ${fmt(p.small, 2)} ลบ.ม./วินาที ค่าควอร์ไทล์ล่าง) สถานีชลประทาน ประปา หรือไม่ทราบการใช้งาน ${fmt(p.shownOnly)} แห่ง และ ${fmt(p.approx)} แห่งที่ทราบตำแหน่งโดยประมาณ แสดงบนแผนที่แต่ไม่สูบ สถานีสูบน้ำท่วมใหม่ลงแม่น้ำ`;
  return L(en, th) + (p.failed.length ? L(` (Not loaded right now: ${p.failed.join(', ')}.)`, ` (ขณะนี้โหลดไม่ได้: ${p.failed.join(', ')})`) : '');
}

function stopPlay() { if (playTimer !== null) { clearInterval(playTimer); playTimer = null; } }

async function scenarioFor(ctx: Ctx): Promise<CountryScenario | null> {
  const c = state.countryCfg;
  const hours = c.days * 24;
  if (c.rain === 'live') {
    try {
      const gauges = (await loadRain24h()).map((g) => ({ lon: g.lon, lat: g.lat, mm: g.mm }));
      const wet = gauges.filter((g) => g.mm > 0);
      const top = wet.reduce((a, g) => (g.mm > a ? g.mm : a), 0);
      liveNote = L(`${fmt(gauges.length)} gauges, ${fmt(wet.length)} with rain, wettest ${fmt(top)} mm`, `สถานีวัดฝน ${fmt(gauges.length)} แห่ง มีฝน ${fmt(wet.length)} แห่ง มากสุด ${fmt(top)} มม.`);
      return { hours, rain: { kind: 'live', gauges }, ground: c.ground, patch: c.patch, pumps: c.pumps ? (await pumpPlan())?.list : undefined };
    } catch {
      liveNote = L('Could not load the live rain from ThaiWater just now.', 'โหลดฝนสดจาก ThaiWater ไม่ได้ในขณะนี้');
      renderPanel();
      void ctx;
      return null;
    }
  }
  return { hours, rain: { kind: 'uniform', mm: c.rain, overH: 24 }, ground: c.ground, patch: c.patch, pumps: c.pumps ? (await pumpPlan())?.list : undefined };
}

export function countryPanel(ctx: Ctx): HTMLElement {
  lastCtx = ctx;
  if (!plan && !planErr) void pumpPlan().then(() => renderPanel());
  const cc = ctx.country, st = cc.status, idx = cc.index, c = state.countryCfg;
  allPatches = idx?.patches ?? [];
  const frag = h('div', null);
  if (st.phase === 'off' || st.phase === 'loading') {
    frag.append(sec(L('Whole Thailand', 'ทั้งประเทศไทย'), h('p', { class: 'note' }, L('Loading the country model (about 6 MB, once)…', 'กำลังโหลดแบบจำลองทั้งประเทศ (ประมาณ 6 MB ครั้งเดียว)…'))));
    return frag;
  }
  if (!idx) {
    frag.append(sec(L('Whole Thailand', 'ทั้งประเทศไทย'), h('p', { class: 'note' }, st.message || L('The country model could not be loaded.', 'โหลดแบบจำลองทั้งประเทศไม่ได้'))));
    return frag;
  }
  const running = st.phase === 'running';
  const engineName = st.engine === 'gpu' ? L('graphics card', 'การ์ดจอ') : L('processor', 'ซีพียู');

  // ---- set-up
  const patchSel = h('select', {
    onchange: (e: Event) => { c.patch = (e.target as HTMLSelectElement).value || null; save(); cc.prepare(c.patch); ctx.maps.country.showPatches(idx.patches, c.patch, state.lang); renderPanel(); },
  }, h('option', { value: '' }, L('None (country cells only)', 'ไม่มี (เฉพาะช่องทั้งประเทศ)')),
  ...idx.patches.map((p) => h('option', { value: p.id, selected: p.id === c.patch || undefined }, `${patchName(p)} · ${fmt(p.proneKm2)} km²`)));
  const prepNote = c.patch ? (cc.prepared === c.patch ? L('Built and on the graphics card: ready.', 'สร้างเสร็จและอยู่บนการ์ดจอแล้ว พร้อมใช้') : st.phase === 'preparing' ? L('Building its fine cells…', 'กำลังสร้างช่องละเอียด…') : '') : '';
  frag.append(sec(L('Whole Thailand', 'ทั้งประเทศไทย'),
    h('p', { class: 'note' }, L(
      `The country on ${fmt(idx.grid.dx / 1000, 1)} km cells, with rivers, the sea and rivers flowing in from beyond. Areas where floods are common can run with fine 180 m cells inside it. Runs on the ${engineName}.`,
      `ทั้งประเทศบนช่องขนาด ${fmt(idx.grid.dx / 1000, 1)} กม. มีแม่น้ำ ทะเล และน้ำที่ไหลเข้าจากนอกประเทศ พื้นที่ที่น้ำท่วมบ่อยใช้ช่องละเอียด 180 ม. ซ้อนอยู่ข้างในได้ คำนวณด้วย${engineName}`)),
    field(L('Rain', 'ฝน'), seg<CountryCfg['rain']>([
      { v: 'live', label: L('Live 24 h', 'ฝนจริง 24 ชม.') }, { v: 50, label: '50 mm' }, { v: 100, label: '100 mm' }, { v: 200, label: '200 mm' },
    ], c.rain, (v) => { c.rain = v; save(); renderPanel(); }),
    h('p', { class: 'note' }, c.rain === 'live'
      ? (liveNote || L('The last 24 hours at the ThaiWater rain gauges, spread up to 50 km around each, falling evenly over the first day.', 'ฝน 24 ชม. ล่าสุดจากสถานีวัดฝน ThaiWater กระจายรอบสถานีไม่เกิน 50 กม. ตกสม่ำเสมอในวันแรก'))
      : L(`${c.rain} mm over the first day, the same everywhere (made up, to compare places).`, `${c.rain} มม. ในวันแรก เท่ากันทุกที่ (สมมติ เพื่อเทียบพื้นที่)`))),
    field(L('Ground before the rain', 'ดินก่อนฝนตก'), seg<CountryCfg['ground']>([
      { v: 'dry', label: L('Dry', 'แห้ง') }, { v: 'normal', label: L('Normal', 'ปกติ') }, { v: 'wet', label: L('Soaked', 'ชุ่มน้ำ') },
    ], c.ground, (v) => { c.ground = v; save(); renderPanel(); }),
    h('p', { class: 'note' }, L('Assumed: how much rain soaks in (curve number 70 / 80 / 90).', 'สมมติ: ปริมาณฝนที่ซึมลงดิน (ค่า CN 70 / 80 / 90)'))),
    field(L('Fine area (180 m cells)', 'พื้นที่ละเอียด (ช่อง 180 ม.)'), patchSel,
      h('p', { class: 'note' }, prepNote || L('Orange squares on the map: where the most land lies within 2 m of a big river. Click one to pick it.', 'กรอบสีส้มบนแผนที่: พื้นที่ที่มีที่ดินสูงไม่เกิน 2 ม. จากแม่น้ำใหญ่มากที่สุด คลิกเพื่อเลือก'))),
    field(L('Pumping stations', 'สถานีสูบน้ำ'), seg<'on' | 'off'>([
      { v: 'on', label: L('Drainage pumps on', 'เปิดเครื่องสูบระบายน้ำ') }, { v: 'off', label: L('Off', 'ปิด') },
    ], c.pumps ? 'on' : 'off', (v) => { c.pumps = v === 'on'; save(); renderPanel(); }),
    h('p', { class: 'note' }, c.pumps ? pumpNote() : L('Pumps off: see how far the water goes without them.', 'ปิดเครื่องสูบ: ดูว่าน้ำจะท่วมแค่ไหนถ้าไม่มีการสูบ'))),
    field(L('How long', 'ระยะเวลา'), seg<CountryCfg['days']>([
      { v: 1, label: L('1 day', '1 วัน') }, { v: 2, label: L('2 days', '2 วัน') }, { v: 3, label: L('3 days', '3 วัน') },
    ], c.days, (v) => { c.days = v; save(); renderPanel(); })),
    h('div', { class: 'row', style: 'gap:8px;margin-top:8px' },
      h('button', {
        type: 'button', class: 'btn primary', disabled: running || undefined,
        onclick: async () => { stopPlay(); frame = 0; const s = await scenarioFor(ctx); if (s) cc.simulate(s, c.days * 24); },
      }, L('Run Thailand', 'จำลองทั้งประเทศ')),
      running ? h('button', { type: 'button', class: 'btn', onclick: () => cc.cancel() }, L('Stop', 'หยุด')) : null),
  ));

  // ---- progress and results
  const r = cc.run;
  if (st.phase === 'error') frag.append(sec(L('Problem', 'เกิดปัญหา'), h('p', { class: 'note' }, st.message || '')));
  if (r && r.frames.length) {
    const have = r.frames.filter(Boolean).length - 1;
    if (frame > have) frame = have;
    const f = r.frames[frame] ?? r.frames[0];
    const s = f.stats;
    const slider = h('input', { type: 'range', min: '0', max: String(Math.max(0, have)), value: String(frame), style: 'width:100%',
      oninput: (e: Event) => { stopPlay(); showCountryFrame(ctx, +(e.target as HTMLInputElement).value); renderPanel(); } });
    const play = h('button', { type: 'button', class: 'btn', onclick: () => {
      if (playTimer !== null) { stopPlay(); renderPanel(); return; }
      if (frame >= have) frame = 0;
      playTimer = window.setInterval(() => { if (frame >= (lastCtx!.country.run?.frames.length ?? 1) - 1) { stopPlay(); renderPanel(); return; } showCountryFrame(lastCtx!, frame + 1); renderPanel(); }, 450);
      renderPanel();
    } }, playTimer !== null ? L('Pause', 'หยุดชั่วคราว') : L('Play', 'เล่น'));
    const status = running ? L(`Running… ${Math.round(st.share * 100)}% · ${fmt(st.elapsed / 1000, 1)} s`, `กำลังคำนวณ… ${Math.round(st.share * 100)}% · ${fmt(st.elapsed / 1000, 1)} วินาที`)
      : st.phase === 'done' ? L(`Finished in ${fmt(st.elapsed / 1000, 1)} s on the ${engineName}`, `เสร็จใน ${fmt(st.elapsed / 1000, 1)} วินาที ด้วย${engineName}`) : '';
    const patch = r.scenario.patch ? idx.patches.find((p) => p.id === r.scenario.patch) : null;
    frag.append(sec(L('Results', 'ผลลัพธ์'),
      h('p', { class: 'note' }, status),
      h('div', { class: 'row', style: 'gap:8px;align-items:center' }, play, h('strong', null, timeLabel(s.t))),
      slider,
      h('div', { class: 'grid2' },
        h('div', { class: 'stat' }, h('div', { class: 'k' }, L('Newly flooded land in Thailand', 'พื้นที่น้ำท่วมใหม่ในไทย')), h('div', { class: 'v' }, `${fmt(s.floodedKm2)} km²`)),
        h('div', { class: 'stat' }, h('div', { class: 'k' }, L('Water depth: 9 in 10 flooded places under', 'ความลึกน้ำ: 9 ใน 10 ของพื้นที่ท่วมไม่เกิน')), h('div', { class: 'v' }, s.floodedKm2 > 1 || (s.patchKm2 ?? 0) > 1 ? fmtDepth(s.depth90) : '–')),
        patch && s.patchKm2 !== null ? h('div', { class: 'stat' }, h('div', { class: 'k' }, L(`In ${patchName(patch)} (fine cells)`, `ใน${patchName(patch)} (ช่องละเอียด)`)), h('div', { class: 'v' }, `${fmt(s.patchKm2, 1)} km²`)) : null,
        h('div', { class: 'stat' }, h('div', { class: 'k' }, L('Rain so far', 'ฝนสะสม')), h('div', { class: 'v' }, `${fmt(s.rainM3 / 1e9, 2)} ${L('km³', 'ลบ.กม.')}`)),
        r.scenario.pumps?.length ? h('div', { class: 'stat' }, h('div', { class: 'k' }, patch ? L(`Pumped out in ${patchName(patch)}`, `สูบออกใน${patchName(patch)}`) : L('Pumped out by stations', 'สถานีสูบน้ำสูบออก')), h('div', { class: 'v' }, `${fmt(s.pumpedM3 / 1e6, 1)} ${L('million m³', 'ล้าน ลบ.ม.')}`)) : null,
      ),
      h('div', { class: 'note', style: 'margin-top:8px' }, L('Water depth on newly flooded land (more than 10 cm; rivers at their usual level are not counted). Paler cells are only partly under water.', 'ความลึกน้ำบนพื้นที่ที่ท่วมใหม่ (เกิน 10 ซม. ไม่นับแม่น้ำที่ระดับปกติ) ช่องสีจางคือท่วมบางส่วน')),
      h('div', { class: 'row', style: 'gap:4px;flex-wrap:wrap;margin-top:4px' }, ...DEPTH_STOPS.map((d) => h('span', { class: 'chip', style: `background:${d.css};color:${d.m >= 1 ? '#fff' : '#0b2540'}` }, d.m >= 1 ? `${d.m} m` : `${Math.round(d.m * 100)} cm`))),
    ));
  } else if (running) {
    frag.append(sec(L('Results', 'ผลลัพธ์'), h('p', { class: 'note' }, L('Setting up the country…', 'กำลังเตรียมแบบจำลองทั้งประเทศ…'))));
  }

  // ---- how it works
  frag.append(h('details', { class: 'sec' }, h('summary', null, L('How the country model works, and its limits', 'แบบจำลองทั้งประเทศทำงานอย่างไร และข้อจำกัด')),
    h('ul', { class: 'note' },
      h('li', null, L('Ground: Copernicus elevation (90 m for the country, 30 m for the fine areas). It is a surface model, so trees and buildings can make land look higher than it is.', 'พื้นดิน: ความสูงจาก Copernicus (90 ม. ทั้งประเทศ 30 ม. ในพื้นที่ละเอียด) เป็นแบบจำลองพื้นผิว ต้นไม้และอาคารอาจทำให้พื้นดูสูงกว่าจริง')),
      h('li', null, L('Rivers: traced from the elevation; their mean flow from upstream area (~437 mm of runoff a year, FAO AQUASTAT) sets their width and depth. The Mekong brings its mean flow at Chiang Saen (GRDC). Rivers start at their usual level and get no other base flow.', 'แม่น้ำ: ลากจากความสูงพื้นที่ อัตราการไหลเฉลี่ยจากพื้นที่รับน้ำ (น้ำท่า ~437 มม./ปี จาก FAO AQUASTAT) กำหนดความกว้างและความลึก แม่น้ำโขงมีน้ำไหลเข้าเท่าค่าเฉลี่ยที่เชียงแสน (GRDC) แม่น้ำเริ่มที่ระดับปกติ')),
      h('li', null, L('Not in this model yet: dams and reservoirs, pumping stations, flood walls and city drains outside Bangkok, tides.', 'ยังไม่รวมในแบบจำลองนี้: เขื่อนและอ่างเก็บน้ำ สถานีสูบน้ำ คันกั้นน้ำและท่อระบายน้ำนอกกรุงเทพฯ น้ำขึ้นน้ำลง')),
      h('li', null, L(`Model files built ${idx.built}. Sources: ${idx.sources.map((x) => x.name).join('; ')}.`, `สร้างไฟล์แบบจำลองเมื่อ ${idx.built} แหล่งข้อมูล: ${idx.sources.map((x) => x.name).join('; ')}`)),
    )));
  return frag;
}
