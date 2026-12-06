// Data tab: Thailand's rivers right now, Bangkok districts by past flooding and drainage, measured
// conditions to start a simulation from, and where the data comes from.
import Point from '@arcgis/core/geometry/Point.js';
import { h } from './dom.ts';
import { pick } from '../i18n.ts';
import { state, emit } from '../store.ts';
import { type Ctx, districtName, fmt } from '../ctx.ts';
import { sec, renderPanel } from './panels.ts';
import { showInspector } from './overlays.ts';
import { levelColor, levelText, PUMP_KINDS, type InfoCard } from '../map/extra-layers.ts';
import { gistdaEnabled, type WaterLevelStation } from '../data/live.ts';
import { observed24h, fieldGrid } from '../data/rain-pattern.ts';
import { newZoneId } from '../sim/presets.ts';
import { PAGE } from '../data/sources.ts';

const L = (en: string, th: string) => pick({ en, th });
let ctx: Ctx;
let sortKey: 'dens' | 'risk' | 'weak' | 'pipes' | 'pumps' | 'model' = 'dens';

export function initDataPanel(c: Ctx) {
  ctx = c;
  ctx.maps.extra.onUseRiver = (stage, label) => useRiverStage(stage, label);
}

/** Puts a measured Chao Phraya level into the scenario (Pro) and the Simple-mode choice. */
export function useRiverStage(stage: number, label: string) {
  const s = state.scenario;
  s.river = { ...s.river, stage: Math.round(stage * 100) / 100 };
  s.riverPreset = 'custom';
  state.simpleCfg.riverStage = { stage: s.river.stage, label };
  emit('scenario');
  renderPanel();
  toast(L(`River level set to ${fmt(stage, 2)} m (${label}). It is used in the next run.`, `ตั้งระดับแม่น้ำเป็น ${fmt(stage, 2)} ม. (${label}) ใช้ในการจำลองครั้งถัดไป`));
}

export function toast(text: string) {
  const el = h('div', { class: 'toast', role: 'status' }, text);
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 3800);
  setTimeout(() => el.remove(), 4400);
}

/** Zooms to a place and opens its card. */
export function focusCard(card: InfoCard, zoom = 13) {
  const v = ctx.maps.sim;
  v.goTo({ center: [card.lon, card.lat], zoom: Math.max(v.zoom, zoom) }).then(() => {
    const p = v.toScreen(new Point({ longitude: card.lon, latitude: card.lat }));
    showInspector({ lon: card.lon, lat: card.lat, district: ctx.maps.districtAt(card.lon, card.lat), screen: { x: p?.x ?? v.width / 2, y: p?.y ?? v.height / 2 }, card });
  }).catch(() => {});
}

function showLayer(key: Parameters<Ctx['maps']['extra']['setVisible']>[0]) {
  state.extra[key] = true;
  ctx.maps.extra.setVisible(key, true);
  emit('layers');
}

export function dataPanel(): HTMLElement {
  return h('div', null, pumpsSection(), riversNow(), districtsSection(), measuredSection(), sourcesSection());
}

// ---------------------------------------------------------------- Thailand: every pumping station open data lists
let pumpQuery = '';
let pumpProvSort: 'stations' | 'name' = 'stations';
function pumpsSection() {
  const body = h('div', null, h('p', { class: 'note' }, L('Collecting pumping stations from provincial open data, BMA and OpenStreetMap (up to a minute the first time each day)…', 'กำลังรวบรวมสถานีสูบน้ำจากข้อมูลเปิดของจังหวัด กทม. และ OpenStreetMap (ครั้งแรกของวันอาจใช้เวลาถึง 1 นาที)…')));
  ctx.maps.extra.thPumps().then((d) => {
    const ex = ctx.maps.extra;
    const list = d.features.map((f) => ({ ...f.properties, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
    const official = d.provinces.reduce((a, p) => a + p.stations, 0), exact = d.provinces.reduce((a, p) => a + p.exact, 0);
    const osm = d.provinces.reduce((a, p) => a + p.osm, 0);
    const covered = d.provinces.filter((p) => p.stations);
    const missing = d.provinces.filter((p) => !p.stations && !p.osm);
    const stat = (k: string, v: string) => h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v));
    // search by name, subdistrict, district or province
    const results = h('ol', { class: 'rank' });
    const search = h('input', { class: 'pump-search', type: 'search', value: pumpQuery, placeholder: L('Find a station, subdistrict, district or province…', 'ค้นหาสถานี ตำบล อำเภอ หรือจังหวัด…'), 'aria-label': L('Find a pumping station', 'ค้นหาสถานีสูบน้ำ') });
    const showResults = () => {
      const q = pumpQuery.trim().toLowerCase();
      if (q.length < 2) { results.replaceChildren(); return; }
      const hits = list.filter((r) => [r.name, r.tam, r.tamEn, r.amp, r.ampEn, r.prov, r.provEn, r.village].some((x) => x && x.toLowerCase().includes(q))).slice(0, 12);
      results.replaceChildren(...(hits.length ? hits.map((r) => h('li', null, h('button', { type: 'button', class: 'linkish', onclick: () => { showLayer('thPumps'); focusCard(ex.thPumpCard(r), 13); } },
        h('span', { class: 'dot', style: `background:rgb(${(PUMP_KINDS[r.kind] || PUMP_KINDS.other).color.join(',')})` }),
        h('span', { class: 'nm' }, `${r.name} · ${[r.tam, r.amp, r.prov].filter(Boolean).join(', ')}`), h('span', { class: 'vv' }, r.cap ? `${fmt(r.cap, 1)} m³/s` : '')))) : [h('li', { class: 'note' }, L('Nothing found.', 'ไม่พบ'))]));
    };
    search.addEventListener('input', () => { pumpQuery = search.value; showResults(); });
    showResults();
    const rows = [...d.provinces].filter((p) => p.stations || p.osm).sort((a, b) => (pumpProvSort === 'name' ? (pick(a) || a.en).localeCompare(pick(b) || b.en) : b.stations + b.osm - (a.stations + a.osm)));
    const th = (k: typeof pumpProvSort, text: string) => h('th', null, h('button', { type: 'button', class: pumpProvSort === k ? 'on' : '', onclick: () => { pumpProvSort = k; renderPanel(); } }, text));
    const table = h('table', { class: 'dtable' },
      h('thead', null, h('tr', null, th('name', L('Province', 'จังหวัด')), th('stations', L('Official', 'ทางการ')), h('th', { title: L('Located exactly', 'มีพิกัดจริง') }, L('Exact', 'มีพิกัด')), h('th', null, 'OSM'))),
      h('tbody', null, ...rows.map((p) => h('tr', { onclick: () => { showLayer('thPumps'); ctx.maps.sim.goTo({ center: [p.lon, p.lat], zoom: 9 }).catch(() => {}); } },
        h('td', null, pick(p) || p.en), h('td', null, fmt(p.stations)), h('td', null, fmt(p.exact)), h('td', null, p.osm ? fmt(p.osm) : '–')))));
    const kinds = [...new Set(list.map((r) => r.kind))];
    body.replaceChildren(
      h('div', { class: 'stats' }, stat(L('Official stations listed', 'สถานีทางการที่มีรายชื่อ'), fmt(official)), stat(L('Provinces with a list', 'จังหวัดที่มีรายชื่อ'), `${covered.length} / 77`),
        stat(L('Placed exactly', 'มีพิกัดจริง'), fmt(exact)), stat(L('OpenStreetMap only', 'เฉพาะ OpenStreetMap'), fmt(osm))),
      h('div', { class: 'pump-legend' }, ...kinds.map((k) => h('span', null, h('span', { class: 'dot', style: `background:rgb(${(PUMP_KINDS[k] || PUMP_KINDS.other).color.join(',')})` }), pick(PUMP_KINDS[k] || PUMP_KINDS.other)))),
      h('div', { class: 'grid2', style: 'margin-bottom:8px' },
        h('button', { class: 'btn small', type: 'button', onclick: () => { showLayer('thPumps'); ctx.maps.zoomTo('thailand'); } }, L('Show all on the map', 'แสดงทั้งหมดบนแผนที่')),
        h('button', { class: 'btn small', type: 'button', onclick: () => showLayer('thPumps') }, L('Show layer only', 'เปิดชั้นข้อมูล'))),
      search, results,
      h('div', { class: 'dtable-wrap' }, table),
      h('p', { class: 'help' }, L(
        `No province publishes a full pumping-station register, and the Royal Irrigation Department has no open national list, so this is everything that open data gives: ${covered.length} provinces have an official list (most give a subdistrict, not coordinates). ${missing.length} provinces have none yet.`,
        `ยังไม่มีทะเบียนสถานีสูบน้ำครบทั้งประเทศที่เปิดเผย และกรมชลประทานไม่มีรายชื่อระดับประเทศแบบข้อมูลเปิด ข้อมูลนี้จึงเป็นทั้งหมดที่หาได้จากข้อมูลเปิด: ${covered.length} จังหวัดมีรายชื่อทางการ (ส่วนใหญ่ระบุตำบล ไม่มีพิกัด) อีก ${missing.length} จังหวัดยังไม่มี`)),
      h('details', { class: 'more' }, h('summary', null, L(`Provinces with no open list (${missing.length})`, `จังหวัดที่ยังไม่มีข้อมูลเปิด (${missing.length})`)), h('p', { class: 'note' }, missing.map((p) => pick(p) || p.en).join(', '))),
      h('details', { class: 'more' }, h('summary', null, L(`Sources (${d.sources.length}) · updated ${d.generated.slice(0, 16).replace('T', ' ')} UTC`, `แหล่งข้อมูล (${d.sources.length}) · ปรับปรุง ${d.generated.slice(0, 16).replace('T', ' ')} UTC`)),
        h('ul', { class: 'srcs' }, ...d.sources.map((x) => h('li', null, h('a', { href: x.page, target: '_blank', rel: 'noopener' }, x.title), ` · ${x.ok ? L(`${fmt(x.records)} records`, `${fmt(x.records)} รายการ`) : L(`did not answer (${x.error})`, `ไม่ตอบ (${x.error})`)}`)))),
    );
  }, (e) => body.replaceChildren(h('p', { class: 'note' }, L(`Could not collect the stations (${e.message}). The list is built by the site's server, so it is not available in \`npm run dev\` unless you run \`npm run pumps\` first.`, `รวบรวมข้อมูลสถานีไม่ได้ (${e.message})`))));
  return sec(L('Pumping stations across Thailand', 'สถานีสูบน้ำทั่วประเทศ'), body);
}

// ---------------------------------------------------------------- Thailand: rivers now
function riversNow() {
  const body = h('div', null, h('p', { class: 'note' }, L('Loading ThaiWater…', 'กำลังโหลด ThaiWater…')));
  ctx.maps.extra.waterLevels().then((list) => {
    const known = list.filter((r) => r.pct !== null);
    const count = (f: (p: number) => boolean) => known.filter((r) => f(r.pct!)).length;
    const top = [...known].sort((a, b) => b.pct! - a.pct!).slice(0, 10);
    const latest = list.map((r) => r.time).sort().at(-1) || '';
    const chip = (n: number, pct: number, text: string) => h('div', { class: 'stat' }, h('div', { class: 'k' }, h('span', { class: 'dot', style: `background:rgb(${levelColor(pct).join(',')})` }), text), h('div', { class: 'v' }, fmt(n)));
    body.replaceChildren(
      h('div', { class: 'stats four' },
        chip(count((p) => p > 100), 101, levelText(101)), chip(count((p) => p > 70 && p <= 100), 80, levelText(80)),
        chip(count((p) => p > 30 && p <= 70), 50, levelText(50)), chip(count((p) => p <= 30), 20, L('Low', 'น้อย'))),
      h('p', { class: 'help' }, L(`${list.length} telemetered stations across Thailand, latest reading ${latest}. Fullest rivers now:`, `${list.length} สถานีโทรมาตรทั่วประเทศ ข้อมูลล่าสุด ${latest} ลำน้ำที่มีน้ำมากที่สุดตอนนี้:`)),
      h('ol', { class: 'rank' }, ...top.map((r) => h('li', null, h('button', { type: 'button', class: 'linkish', onclick: () => { showLayer('twLevels'); focusCard(ctx.maps.extra.levelCard(r), 11); } },
        h('span', { class: 'dot', style: `background:rgb(${levelColor(r.pct).join(',')})` }),
        h('span', { class: 'nm' }, `${pick(r.name)} · ${r.river || pick(r.province)}`), h('span', { class: 'vv' }, `${fmt(r.pct!)}%`))))),
      h('div', { class: 'grid2' },
        h('button', { class: 'btn small', type: 'button', onclick: () => showLayer('twLevels') }, L('Show on map', 'แสดงบนแผนที่')),
        h('button', { class: 'btn small', type: 'button', onclick: () => { showLayer('twLevels'); ctx.maps.zoomTo('thailand'); } }, L('Zoom to Thailand', 'ซูมทั้งประเทศ'))),
    );
  }, (e) => body.replaceChildren(h('p', { class: 'note' }, L(`ThaiWater did not answer (${e.message}).`, `ThaiWater ไม่ตอบ (${e.message})`))));
  return sec(L('Thailand: rivers and canals now', 'ทั่วประเทศ: ระดับน้ำในลำน้ำตอนนี้'), body);
}

// ---------------------------------------------------------------- Bangkok districts: past flooding and drainage
/** Spearman rank correlation. */
function spearman(a: number[], b: number[]) {
  const rank = (v: number[]) => { const idx = v.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]); const r = new Array(v.length); let i = 0; while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2; i = j + 1; } return r as number[]; };
  const ra = rank(a), rb = rank(b), n = a.length, ma = ra.reduce((x, y) => x + y, 0) / n, mb = rb.reduce((x, y) => x + y, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (ra[i] - ma) * (rb[i] - mb); saa += (ra[i] - ma) ** 2; sbb += (rb[i] - mb) ** 2; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}

function districtsSection() {
  const body = h('div', null, h('p', { class: 'note' }, L('Loading BMA data…', 'กำลังโหลดข้อมูล กทม.…')));
  const r = ctx.client.result;
  // simulated peak flooded share per district, when a run is on screen
  const peak = new Map<number, number>();
  if (r && r.frames.length) for (const d of ctx.meta.districts) { let m = 0; for (const f of r.frames) m = Math.max(m, f.districtFlooded[d.id] || 0); peak.set(d.id, m); }
  ctx.maps.extra.districtEvidence().then((ev) => {
    const rows = ctx.meta.districts.map((d) => {
      const e = ev.get(d.id)!;
      return { d, e, dens: e.traffy / d.areaKm2, pipes: e.pipeKm / d.areaKm2, model: peak.get(d.id) ?? null };
    });
    const val = (x: (typeof rows)[number]) => sortKey === 'dens' ? x.dens : sortKey === 'risk' ? x.e.risk : sortKey === 'weak' ? x.e.weak : sortKey === 'pipes' ? -x.pipes : sortKey === 'pumps' ? -x.e.pumpCap : (x.model ?? -1);
    rows.sort((a, b) => val(b) - val(a));
    const th = (k: typeof sortKey, text: string, title: string) => h('th', { title }, h('button', { type: 'button', class: sortKey === k ? 'on' : '', onclick: () => { sortKey = k; renderPanel(); } }, text));
    const table = h('table', { class: 'dtable' },
      h('thead', null, h('tr', null, h('th', null, L('District', 'เขต')),
        th('dens', L('Reports /km²', 'แจ้ง/ตร.กม.'), L('Traffy flood reports since 25 Sep 2026 per km²', 'จำนวนแจ้งน้ำท่วม Traffy ตั้งแต่ 25 ก.ย. 69 ต่อ ตร.กม.')),
        th('risk', L('Risk pts', 'จุดเสี่ยง'), L('BMA flood-risk points', 'จุดเสี่ยงน้ำท่วมของ กทม.')),
        th('weak', L('Weak', 'จุดอ่อน'), L('BMA flood weak points', 'จุดอ่อนน้ำท่วมของ กทม.')),
        th('pipes', L('Pipes km/km²', 'ท่อ กม./ตร.กม.'), L('Drain-pipe length per km² (sorted: least first)', 'ความยาวท่อระบายน้ำต่อ ตร.กม. (เรียงจากน้อยไปมาก)')),
        th('pumps', L('Pumps m³/s', 'สูบ ลบ.ม./วิ'), L('Rated capacity of BMA pumping stations in the district (least first)', 'อัตราสูบรวมของสถานีสูบน้ำ กทม. ในเขต (น้อยไปมาก)')),
        ...(peak.size ? [th('model', L('Model %', 'จำลอง %'), L('Simulated peak flooded share of land', 'สัดส่วนพื้นที่น้ำท่วมสูงสุดจากแบบจำลอง'))] : []))),
      h('tbody', null, ...rows.map((x) => h('tr', { onclick: () => { ctx.maps.zoomToDistricts([x.d.id]); } },
        h('td', null, districtName(ctx.meta, x.d.id)),
        h('td', { style: `background:linear-gradient(90deg, rgba(239,68,68,.28) ${Math.min(100, x.dens * 2.5)}%, transparent ${Math.min(100, x.dens * 2.5)}%)` }, fmt(x.dens, 1)),
        h('td', null, fmt(x.e.risk)), h('td', null, fmt(x.e.weak)),
        h('td', null, x.e.pipeKm ? fmt(x.pipes, 1) : '–'), h('td', null, x.e.pumps ? fmt(x.e.pumpCap, x.e.pumpCap < 10 ? 1 : 0) : '0'),
        ...(peak.size ? [h('td', null, x.model !== null ? `${fmt(x.model * 100, 1)}` : '–')] : [])))));
    let agree: HTMLElement | null = null;
    if (peak.size && r?.scenario.rainPreset !== 'sept2026') {
      agree = h('p', { class: 'help' }, L('The run on screen is not the September 2026 replay, so the reports are not a check of it. Open a ready-made Sept 2026 result (Rain tab) to compare.', 'ผลบนจอไม่ใช่การจำลองเหตุการณ์ ก.ย. 2569 จึงเทียบกับการแจ้งน้ำท่วมไม่ได้ เปิดผลสำเร็จรูป ก.ย. 2569 (แท็บฝน) เพื่อเปรียบเทียบ'));
    } else if (peak.size) {
      const rho = spearman(rows.map((x) => x.dens), rows.map((x) => x.model ?? 0));
      agree = h('p', { class: 'help' }, L(
        `Rank agreement between this Sept 2026 replay and flood reports per km²: ${fmt(rho, 2)} (1 = same order, 0 = unrelated). The reports were not used to tune the model, but they follow where people live and report, and run from 25 Sep 2026, after the peak. Districts with many reports and little simulated flooding are where the model is weakest.`,
        `ความสอดคล้องของลำดับระหว่างการจำลอง ก.ย. 2569 กับจำนวนแจ้งน้ำท่วมต่อ ตร.กม.: ${fmt(rho, 2)} (1 = ลำดับเดียวกัน 0 = ไม่สัมพันธ์) ข้อมูลแจ้งไม่ได้ใช้ปรับแบบจำลอง แต่ขึ้นกับจำนวนคนที่อยู่และแจ้ง และนับตั้งแต่ 25 ก.ย. 69 หลังช่วงสูงสุด เขตที่มีแจ้งมากแต่จำลองท่วมน้อยคือจุดที่แบบจำลองอ่อนที่สุด`));
    }
    body.replaceChildren(
      h('p', { class: 'help' }, L('Observed counts and simple densities, not a flood probability. Click a column to sort, a row to zoom.', 'เป็นจำนวนที่สังเกตได้และความหนาแน่นอย่างง่าย ไม่ใช่ความน่าจะเป็นของน้ำท่วม คลิกหัวตารางเพื่อเรียง คลิกแถวเพื่อซูม')),
      h('div', { class: 'grid2', style: 'margin-bottom:8px' },
        h('button', { class: 'btn small', type: 'button', onclick: () => showLayer('pastFlood') }, L('Colour districts on the map', 'ระบายสีเขตบนแผนที่')),
        h('button', { class: 'btn small', type: 'button', onclick: () => showLayer('traffy') }, L('Show the reports', 'แสดงจุดที่แจ้ง'))),
      h('div', { class: 'dtable-wrap' }, table), ...(agree ? [agree] : []),
    );
  }, (e) => body.replaceChildren(h('p', { class: 'note' }, L(`BMA GIS did not answer (${e.message}).`, `GIS กทม. ไม่ตอบ (${e.message})`))));
  return sec(L('Bangkok districts: past flooding and drainage', 'เขตในกรุงเทพฯ: น้ำท่วมที่ผ่านมาและระบบระบายน้ำ'), body);
}

// ---------------------------------------------------------------- measured conditions for a run
function measuredSection() {
  const river = h('div', null, h('p', { class: 'note' }, L('Loading…', 'กำลังโหลด…')));
  const g = ctx.meta.coarse;
  const bbox: [number, number, number, number] = [g.lon0, g.lat1 - g.ny * g.cell, g.lon0 + g.nx * g.cell, g.lat1];
  ctx.maps.extra.waterLevels().then((list) => {
    const cp = list.filter((r) => /เจ้าพระยา/.test(r.river) && r.msl !== null && r.lon > bbox[0] - 0.05 && r.lon < bbox[2] + 0.05 && r.lat > bbox[1] - 0.05 && r.lat < bbox[3] + 0.15)
      .sort((a, b) => b.lat - a.lat);
    if (!cp.length) { river.replaceChildren(h('p', { class: 'note' }, L('No Chao Phraya station near Bangkok is reporting.', 'ไม่มีสถานีแม่น้ำเจ้าพระยาใกล้กรุงเทพฯ รายงานข้อมูล'))); return; }
    const cur = state.scenario.river.stage;
    river.replaceChildren(
      h('p', { class: 'help' }, L(`The model holds the Chao Phraya at ${fmt(cur, 2)} m behind ${fmt(state.scenario.river.dikeCrest, 1)} m walls. Measured now (m above mean sea level):`, `แบบจำลองตั้งระดับเจ้าพระยาไว้ที่ ${fmt(cur, 2)} ม. หลังแนวกั้น ${fmt(state.scenario.river.dikeCrest, 1)} ม. ค่าที่วัดได้ตอนนี้ (ม.รทก.):`)),
      ...cp.map((r: WaterLevelStation) => h('div', { class: 'row', style: 'gap:8px;margin:4px 0' },
        h('span', { style: 'flex:1;font-size:12.5px' }, `${pick(r.name)} `, h('span', { class: 'note' }, r.time.slice(5))),
        h('strong', null, `${fmt(r.msl!, 2)} m`),
        h('button', { class: 'btn small', type: 'button', onclick: () => useRiverStage(r.msl!, pick(r.name)) }, L('Use', 'ใช้')))),
      h('p', { class: 'note' }, L('Both use mean sea level, but the model ground comes from a satellite height model (±1 m), so treat this as a rough match.', 'ทั้งสองอ้างอิงระดับทะเลปานกลาง แต่พื้นดินในแบบจำลองมาจากข้อมูลดาวเทียม (±1 ม.) จึงเป็นการเทียบโดยประมาณ')),
    );
  }, () => river.replaceChildren(h('p', { class: 'note' }, L('ThaiWater did not answer.', 'ThaiWater ไม่ตอบ'))));

  const rainBtn = h('button', { class: 'btn small block', type: 'button' }, L('Use the last 24 h of measured rain', 'ใช้ฝนที่วัดได้ใน 24 ชม. ล่าสุด'));
  const rainNote = h('p', { class: 'note' }, L('Spread evenly over 24 hours, so short bursts come out weaker than they were.', 'กระจายเท่า ๆ กันตลอด 24 ชม. ฝนที่ตกหนักช่วงสั้นจึงดูเบากว่าจริง'));
  rainBtn.addEventListener('click', async () => {
    rainBtn.setAttribute('disabled', '');
    rainBtn.textContent = L('Loading ThaiWater rain…', 'กำลังโหลดข้อมูลฝน…');
    try {
      const o = await observed24h(bbox);
      if (o.max.mm < 12) {
        toast(L(`Hardly any rain in the last 24 h around Bangkok (most ${fmt(o.max.mm, 1)} mm at ${pick(o.max.name)}).`, `แทบไม่มีฝนใน 24 ชม. ล่าสุดรอบกรุงเทพฯ (มากสุด ${fmt(o.max.mm, 1)} มม. ที่ ${pick(o.max.name)})`));
        rainBtn.removeAttribute('disabled'); rainBtn.textContent = L('Use the last 24 h of measured rain', 'ใช้ฝนที่วัดได้ใน 24 ชม. ล่าสุด');
        return;
      }
      if (state.simple) {
        ctx.painter.setField((lon, lat) => o.field(lon, lat) / 24);
        state.simpleCfg.durationH = 24; state.simpleCfg.profile = 'steady';
      } else {
        const s = state.scenario;
        s.rain = [{ id: newZoneId(), kind: 'paint', paint: { nx: g.nx, ny: g.ny, lon0: g.lon0, lat1: g.lat1, cell: g.cell, data: fieldGrid(g, (lon, lat) => o.field(lon, lat) / 24) }, rate: 1, startH: 0, durationH: 24, profile: 'steady', color: '#22c55e', label: L(`Measured rain to ${o.time}`, `ฝนที่วัดได้ถึง ${o.time}`) }];
        s.rainPreset = 'custom'; s.durationH = Math.max(s.durationH, 30);
        emit('scenario');
      }
      toast(L(`Rain from ${o.gauges} gauges (most: ${fmt(o.max.mm, 1)} mm at ${pick(o.max.name)}).`, `ฝนจาก ${o.gauges} สถานี (มากสุด ${fmt(o.max.mm, 1)} มม. ที่ ${pick(o.max.name)})`));
      state.tab = 'rain';
      renderPanel();
    } catch (e) {
      rainBtn.removeAttribute('disabled');
      rainBtn.textContent = L(`Could not load rain (${(e as Error).message})`, `โหลดข้อมูลฝนไม่ได้ (${(e as Error).message})`);
    }
  });
  return sec(L('Start a run from measured conditions', 'จำลองจากสภาพที่วัดได้จริง'),
    h('div', { class: 'lbl', style: 'margin-bottom:4px' }, L('Chao Phraya level', 'ระดับแม่น้ำเจ้าพระยา')), river,
    h('div', { class: 'lbl', style: 'margin:10px 0 4px' }, L('Rain', 'ฝน')), rainBtn, rainNote);
}

// ---------------------------------------------------------------- sources
function sourcesSection() {
  const a = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  const li = (...c: (Node | string)[]) => h('li', null, ...c);
  return sec(L('Where the data comes from', 'แหล่งข้อมูล'),
    h('ul', { class: 'srcs' },
      li(a(PAGE.bmaGis, L('BMA GIS portal', 'ระบบ GIS กทม.')), L(': pumping stations, gates, ponds, tunnels, canals, 81,000 drain pipes, gauges, weak points, Traffy flood reports. Read live.', ': สถานีสูบน้ำ ประตูระบายน้ำ บึง อุโมงค์ คลอง ท่อระบายน้ำ 81,000 เส้น สถานีตรวจวัด จุดอ่อน และการแจ้งน้ำท่วม Traffy (อ่านสด)')),
      li(a(PAGE.thaiwater, 'ThaiWater (HII)'), L(': water level at about 800 stations and 24-hour rain at about 5,000 gauges across Thailand. Read live; 2025 annual rain for the typical pattern.', ': ระดับน้ำราว 800 สถานี และฝน 24 ชม. ราว 5,000 สถานีทั่วประเทศ (อ่านสด) และฝนรายปี 2568 สำหรับรูปแบบฝนปกติ')),
      li(L('Provincial open data (Government Data Catalog of each province, via data.go.th): official pumping-station lists from 20 provinces, combined with BMA and RID stations and OpenStreetMap by this site\'s server.', 'ข้อมูลเปิดของจังหวัด (ระบบบัญชีข้อมูลจังหวัด ผ่าน data.go.th): รายชื่อสถานีสูบน้ำทางการ 20 จังหวัด รวมกับข้อมูล กทม. กรมชลประทาน และ OpenStreetMap โดยเซิร์ฟเวอร์ของเว็บไซต์นี้')),
      li(a(PAGE.osm, 'OpenStreetMap'), L(': rivers and canals across Thailand (Esri\'s OSM layer) and pumping stations. Volunteer-made; not complete.', ': แม่น้ำและคลองทั่วประเทศ และสถานีสูบน้ำ (อาสาสมัคร ไม่ครบถ้วน)')),
      li(a(PAGE.gistdaKey, 'GISTDA'), (() => {
        const s = h('span', null, L(': flood years 2011–2023 from satellite maps…', ': ปีที่น้ำท่วม 2554–2566 จากภาพดาวเทียม…'));
        gistdaEnabled().then((on) => { s.textContent = on
          ? L(': flood years 2011–2023 from satellite maps, at any clicked point in Thailand.', ': ปีที่น้ำท่วม 2554–2566 จากภาพดาวเทียม ณ จุดที่คลิกทั่วประเทศ')
          : L(': flood years 2011–2023 need a free GISTDA key, set as GISTDA_API_KEY in the Vercel project; not set yet.', ': ปีที่น้ำท่วม 2554–2566 ต้องใช้ API key ของ GISTDA (ตั้งเป็น GISTDA_API_KEY ในโปรเจกต์ Vercel) ยังไม่ได้ตั้ง'); });
        return s;
      })()),
      li(L('Not readable by other apps (linked instead): ', 'แอปอื่นอ่านไม่ได้ (ให้ลิงก์แทน): '), a(PAGE.bmaFlow, L('BMA canal flow', 'อัตราการไหลในคลอง กทม.')), ', ', a(PAGE.bmaMonkey, L('monkey-cheek storage now', 'ปริมาณน้ำในแก้มลิง')), ', ', a(PAGE.bmaNow, 'BMA NOW'), '.'),
    ),
    h('p', { class: 'help' }, a(PAGE.docs, L('Full list of datasets, fields, gaps and limitations', 'รายการข้อมูล ฟิลด์ ข้อจำกัด และข้อมูลที่ยังขาด'))));
}

