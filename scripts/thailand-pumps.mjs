// Every pumping station in Thailand that open data lists, in one GeoJSON: official provincial
// datasets (Government Data Catalog of each province), BMA and RID stations from the BMA GIS server,
// and OpenStreetMap. Used by api/thailand-pumps.js (served from Singapore, cached for a day) and by
// `npm run pumps`, which writes public/thailand/pumps.json for running the app locally.
//
// No extra packages: zip, xlsx, dbf and shp are read with the small readers at the bottom.
import zlib from 'node:zlib';

const UA = { 'User-Agent': 'bangkok-flood-simulator (github.com/msurirak/GIS---applipcation)' };

// ---------------------------------------------------------------- sources
/** Official datasets found on data.go.th (Dec 2026) that list pumping stations by name and place. */
export const DATASETS = [
  { id: 'lampang', host: 'lampang', pkg: 'lp69_fd0023', province: 'ลำปาง', title: 'สถานีสูบน้ำ (จ.ลำปาง)' },
  { id: 'samutsakhon', host: 'samutsakhon', pkg: 'skn_rid7', province: 'สมุทรสาคร', title: 'ที่ตั้งสถานีสูบน้ำ (โครงการชลประทานสมุทรสาคร)' },
  { id: 'sisaket', host: 'sisaket', pkg: 'electric-pumping-station', province: 'ศรีสะเกษ', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.ศรีสะเกษ)' },
  { id: 'mahasarakham', host: 'mahasarakham', pkg: 'msk44_07', province: 'มหาสารคาม', title: 'รายชื่อสถานีสูบน้ำด้วยพลังไฟฟ้า (จ.มหาสารคาม)', join: { host: 'mahasarakham', pkg: 'mhk44_08' } },
  { id: 'khonkaen', host: 'khonkaen', pkg: 'dataset_21_552', uuid: 'c9e49ecc-5195-48e4-8c3c-fe4acd8ed6d5', province: 'ขอนแก่น', title: 'สถานีสูบน้ำ (จ.ขอนแก่น)' },
  { id: 'chumphon', host: 'chumphon', pkg: 'dataset_40_364', uuid: 'd2a12d85-6cd9-4a31-bd47-7f3ac8578393', province: 'ชุมพร', title: 'สถานีสูบน้ำ (จ.ชุมพร)' },
  { id: 'saraburi', host: 'saraburi', pkg: 'pump-station', province: 'สระบุรี', title: 'สถานีสูบน้ำ (จ.สระบุรี)' },
  { id: 'nakhonratchasima', host: 'nakhonratchasima', pkg: 'canal2', uuid: 'a2ffea31-198c-441f-a4b9-6be7bb998b04', province: 'นครราชสีมา', title: 'พิกัดสถานที่ตั้งสถานีสูบน้ำด้วยไฟฟ้า (จ.นครราชสีมา)' },
  { id: 'phetchaburi', host: 'phetchaburi', pkg: 'dataset_67_05', province: 'เพชรบุรี', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.เพชรบุรี)' },
  { id: 'nan', host: 'nan', pkg: 'dataset_60_131', uuid: 'ad571cb6-e049-4596-9e75-e600e25c2eaf', province: 'น่าน', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.น่าน, จำนวนต่อตำบล)' },
  { id: 'nongbualamphu', host: 'nongbualamphu', pkg: 'dataset_02_18', province: 'หนองบัวลำภู', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.หนองบัวลำภู)' },
  { id: 'phrae', host: 'phrae', pkg: 'phrae_043', province: 'แพร่', title: 'อ่างเก็บน้ำ ฝาย สถานีสูบน้ำด้วยไฟฟ้า (จ.แพร่)' },
  { id: 'nonthaburi', host: 'nonthaburi', pkg: 'flowrate', province: 'นนทบุรี', title: 'จุดติดตั้งสถานีสูบน้ำ (จ.นนทบุรี)' },
  { id: 'nakhonphanom', host: 'nakhonphanom', pkg: 'wf_data2_1_1', province: 'นครพนม', title: 'ตำแหน่งที่ตั้งเครื่องสูบน้ำ (จ.นครพนม)' },
  { id: 'roiet', host: 'roiet', pkg: 'data_c6', province: 'ร้อยเอ็ด', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.ร้อยเอ็ด)' },
  { id: 'amnatcharoen', host: 'amnatcharoen', pkg: 'my-dopa', province: 'อำนาจเจริญ', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.อำนาจเจริญ, จำนวนต่ออำเภอ)' },
  { id: 'sukhothai', host: 'sukhothai', pkg: 'skt66_02_4003', province: 'สุโขทัย', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.สุโขทัย, จำนวนต่ออำเภอ)' },
  { id: 'phetchabun', host: 'phetchabun', pkg: 'dataset_69_052', uuid: '7c8a93e1-144c-40d6-8ccf-e131533d78be', province: 'เพชรบูรณ์', title: 'สถานีสูบน้ำด้วยไฟฟ้า (จ.เพชรบูรณ์)' },
  // added 7 Dec 2026
  { id: 'chumphon_mobile', host: 'chumphon', pkg: 'dataset_40_355', uuid: '398f562d-c099-4946-b493-f2794b06fc73', province: 'ชุมพร', title: 'จุดติดตั้งเครื่องสูบน้ำและเครื่องผลักดันน้ำช่วงน้ำหลาก (จ.ชุมพร)' },
  { id: 'ubon_mobile', host: 'ubonratchathani', pkg: '2-2569-81', uuid: '56b4e5b5-8ed5-478e-91aa-d74f802b6a60', province: 'อุบลราชธานี', title: 'เครื่องสูบน้ำเคลื่อนที่ แต่ละขนาด (โครงการชลประทานอุบลราชธานี)' },
  { id: 'sakonnakhon_city', host: 'sakonnakhon', pkg: 'snk_skc_67_add1', uuid: '2759c674-89b2-4b19-b57e-1a309c276e9e', province: 'สกลนคร', title: 'สถานีและเครื่องสูบน้ำ เทศบาลนครสกลนคร' },
];
const BMA_DRAIN = 'https://cpudgiapp.bangkok.go.th/arcgis/rest/services/Thematic/Drainage/MapServer';
const BMA_GI = encodeURI('https://cpudgiportal.bangkok.go.th/arcgis/rest/services/GI_Platform/แผนที่ภูมิศาสตร์ตามด้าน/MapServer');
const HDX = 'https://data.humdata.org/api/3/action/package_show?id=cod-ab-tha';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

// ---------------------------------------------------------------- small helpers
async function fetchBuf(url, ms = 30000, init = {}) {
  const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return Buffer.from(await r.arrayBuffer());
}
const fetchJSON = async (url, ms, init) => JSON.parse((await fetchBuf(url, ms, init)).toString('utf8'));

function decodeText(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); } catch { return new TextDecoder('windows-874').decode(buf); }
}
/** CSV with quotes and line breaks inside quotes; returns objects keyed by the trimmed header. */
function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = (rows.shift() || []).map((h) => h.replace(/\s+/g, ' ').trim());
  return rows.filter((r) => r.some((x) => x.trim())).map((r) => Object.fromEntries(head.map((h, i) => [h || `col${i}`, (r[i] ?? '').trim()])));
}
const num = (v) => { const x = parseFloat(String(v ?? '').replace(/,/g, '').replace(/[^\d.\-]/g, '')); return Number.isFinite(x) ? x : null; };
const str = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const pick = (row, re) => { for (const [k, v] of Object.entries(row)) if (re.test(k) && str(v) && str(v) !== '-') return str(v); return ''; };
const kmBetween = (a, b) => Math.hypot((a[0] - b[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180), (a[1] - b[1]) * 110.57);
const rawOf = (row) => Object.fromEntries(Object.entries(row).filter(([k, v]) => str(v) && str(v) !== '-' && !/^__EMPTY|^col\d+$/.test(k)).map(([k, v]) => [k.replace(/\s+/g, ' ').trim(), str(v)]));

// ---------------------------------------------------------------- coordinates
const WGS = { a: 6378137, f: 1 / 298.257223563 };
/** UTM (WGS84, northern hemisphere) to [lon, lat]. */
export function utmToLonLat(E, N, zone) {
  const { a, f } = WGS, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const x = E - 500000, M = N / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const fp = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const s = Math.sin(fp), c = Math.cos(fp), t = Math.tan(fp);
  const C1 = ep2 * c * c, T1 = t * t, N1 = a / Math.sqrt(1 - e2 * s * s), R1 = (a * (1 - e2)) / (1 - e2 * s * s) ** 1.5, D = x / (N1 * k0);
  const lat = fp - ((N1 * t) / R1) * (D * D / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4) / 24 + ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6) / 720);
  const lon = (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5) / 120) / c;
  return [((zone - 1) * 6 - 180 + 3) + (lon * 180) / Math.PI, (lat * 180) / Math.PI];
}
function meridianArc(latDeg) {
  const { a, f } = WGS, e2 = f * (2 - f), p = (latDeg * Math.PI) / 180;
  return a * ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) + ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
}
/** MGRS square and digits (e.g. zone 47, band Q, "PA", 233, 439 at 100 m) to [lon, lat]. */
export function mgrsToLonLat(zone, band, sq, e, n, digits) {
  const set = ((zone - 1) % 6) + 1;
  const col = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'][(set - 1) % 3].indexOf(sq[0]) + 1;
  let row = 'ABCDEFGHJKLMNPQRSTUV'.indexOf(sq[1]);
  if (col < 1 || row < 0) return null;
  if (set % 2 === 0) row = (row - 5 + 20) % 20;
  const scale = 10 ** (5 - digits);
  const E = col * 100000 + e * scale;
  let N = row * 100000 + n * scale;
  const latMin = -80 + 'CDEFGHJKLMNPQRSTUVWX'.indexOf(band) * 8;
  const minN = meridianArc(latMin) * 0.9996 - 50000;
  while (N < minN) N += 2000000;
  return utmToLonLat(E, N, zone);
}

// ---------------------------------------------------------------- places: provinces, districts and subdistricts (OCHA COD-AB)
const norm = (s) => str(s).replace(/^(จังหวัด|จ\.|กิ่งอำเภอ|กิ่ง อ\.|อำเภอ|อ\.|เขต|ตำบล|ต\.|แขวง)\s*/, '').replace(/\s+/g, '').replace(/ฯ$/, '');

export async function loadPlaces() {
  const pkg = await fetchJSON(HDX, 30000);
  const res = pkg.result.resources.find((r) => /xlsx/i.test(r.format) || /\.xlsx$/i.test(r.url));
  const book = readXlsx(await fetchBuf(res.url, 60000));
  const table = (name) => { const rows = book[name]?.() || []; const head = rows.shift() || []; return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))); };
  const prov = table('tha_admin1').map((r) => ({ th: r.adm1_name1, en: r.adm1_name, pcode: r.adm1_pcode, lat: +r.center_lat, lon: +r.center_lon }));
  const amp = table('tha_admin2').map((r) => ({ th: r.adm2_name1, en: r.adm2_name, pcode: r.adm2_pcode, p: r.adm1_pcode, lat: +r.center_lat, lon: +r.center_lon }));
  const tam = table('tha_admin3').map((r) => ({ th: r.adm3_name1, en: r.adm3_name, pcode: r.adm3_pcode, a: r.adm2_pcode, p: r.adm1_pcode, lat: +r.center_lat, lon: +r.center_lon }));
  if (!prov.length || !tam.length) throw new Error('subdistrict table not found');
  const provBy = new Map(prov.map((p) => [norm(p.th), p]));
  provBy.set('กรุงเทพ', provBy.get('กรุงเทพมหานคร'));
  const byP = new Map(prov.map((p) => [p.pcode, p]));
  const byA = new Map(amp.map((a) => [a.pcode, a]));
  const ampIn = (pc, name) => {
    const nm = norm(name);
    const list = amp.filter((a) => a.p === pc);
    if (!nm) return null;
    return list.find((a) => norm(a.th) === nm)
      || (nm === 'เมือง' ? list.find((a) => norm(a.th).startsWith('เมือง')) : null)
      || list.find((a) => norm(a.th).replace(/^เมือง/, '') === nm.replace(/^เมือง/, ''))
      || null;
  };
  const tamIn = (pc, ac, name) => {
    const nm = norm(name);
    if (!nm) return null;
    const inA = ac ? tam.filter((t) => t.a === ac && norm(t.th) === nm) : [];
    if (inA.length) return inA[0];
    const inP = tam.filter((t) => t.p === pc && norm(t.th) === nm);
    return inP.length === 1 ? inP[0] : null;
  };
  /** Best place for names (province required); level says how precise it is. */
  function geocode(province, amphoe, tambon) {
    const p = provBy.get(norm(province));
    if (!p) return null;
    const a = ampIn(p.pcode, amphoe);
    const t = tamIn(p.pcode, a?.pcode, tambon);
    if (t) return { lon: t.lon, lat: t.lat, level: 'tambon', p, a: a || byA.get(t.a), t };
    if (a) return { lon: a.lon, lat: a.lat, level: 'amphoe', p, a, t: null };
    return { lon: p.lon, lat: p.lat, level: 'province', p, a: null, t: null };
  }
  // nearest subdistrict centre, on a 0.1° grid for speed
  const grid = new Map();
  for (const t of tam) { const k = `${Math.floor(t.lon * 10)},${Math.floor(t.lat * 10)}`; (grid.get(k) || grid.set(k, []).get(k)).push(t); }
  function nearest(lon, lat) {
    let best = null, bd = Infinity;
    for (let r = 0; r <= 3 && !best; r++) {
      const gx = Math.floor(lon * 10), gy = Math.floor(lat * 10);
      for (let x = gx - r; x <= gx + r; x++) for (let y = gy - r; y <= gy + r; y++) for (const t of grid.get(`${x},${y}`) || []) { const d = kmBetween([lon, lat], [t.lon, t.lat]); if (d < bd) { bd = d; best = t; } }
    }
    return best ? { t: best, a: byA.get(best.a), p: byP.get(best.p), km: bd } : null;
  }
  return { prov, geocode, nearest, byP };
}

// ---------------------------------------------------------------- reading the provincial datasets
/** Files of a dataset in a province's catalogue (by its id there, or the name data.go.th shows). */
async function resourcesOf(host, pkg, uuid) {
  let last;
  for (const id of [uuid, pkg].filter(Boolean)) {
    try { return (await fetchJSON(`https://${host}.gdcatalog.go.th/api/3/action/package_show?id=${encodeURIComponent(id)}`, 20000)).result.resources; } catch (e) { last = e; }
  }
  throw last;
}
async function csvsOf(host, pkg, uuid) {
  const out = [];
  for (const r of await resourcesOf(host, pkg, uuid)) {
    if (!/csv/i.test(r.format || '') && !/\.csv(\?|$)/i.test(r.url)) continue;
    try { out.push({ url: r.url, rows: parseCSV(decodeText(await fetchBuf(r.url, 30000))) }); } catch { /* one bad file does not stop the rest */ }
  }
  return out;
}

const K = { irrigation: 'irrigation', drainage: 'drainage', gate: 'gate', mobile: 'mobile', mixed: 'mixed', water: 'water', waste: 'wastewater', other: 'other' };
const kindOf = (text, fallback = K.other) => {
  const s = str(text);
  if (/น้ำเสีย|wastewater|sewage/i.test(s)) return K.waste;
  if (/ประปา|water ?works|water supply/i.test(s)) return K.water;
  if (/ปตร\.?\s*สน|ประตูระบายน้ำ.*สูบ/.test(s)) return K.gate;
  if (/ด้วยไฟฟ้า|พลังไฟฟ้า|ชลประทาน|irrigation|ปู่หลอด|พรด/i.test(s)) return K.irrigation;
  if (/ระบาย|drain|ระบายน้ำท่วม/i.test(s)) return K.drainage;
  return fallback;
};

/** One handler per dataset: turns rows into stations (or counts for a district). */
const HANDLERS = {
  lampang: (rows) => rows.map((r) => ({ name: withPrefix(r['ชื่อสถานีสูบน้ำ']), prov: r['จังหวัด'], amp: r['อำเภอ'], tam: r['ตำบล'], moo: r['หมู่ที่'], kind: K.other, raw: rawOf(r) })),
  samutsakhon: (rows) => rows.map((r) => ({ name: r['ชื่ออาคารชลประทาน'], project: r['ชื่อโครงการ'], amp: r['อำเภอ'], tam: r['ตำบล'], lat: num(r['ละติจูด']), lon: num(r['ลองจิจูด']), agency: 'กรมชลประทาน', kind: kindOf(r['ชื่ออาคารชลประทาน'], K.mixed), raw: rawOf(r) })),
  sisaket: (rows) => rows.map((r) => ({ name: `สถานีสูบน้ำด้วยไฟฟ้าบ้าน${str(r['บ้าน']).replace(/^บ้าน/, '')}`, village: r['บ้าน'], tam: r['ตำบล'], amp: r['อำเภอ'], prov: r['จังหวัด'], cap: num(r['อัตราสูบ']), area: num(r['พื้นที่ไร่']), bank: r['ฝั่งลำน้ำ'], kind: K.irrigation, raw: rawOf(r) })),
  mahasarakham: (rows, joined) => {
    const area = new Map();
    for (const r of joined || []) if (/สูบ/.test(r['รายการ'] || '')) area.set(`${norm(r['ตำบล'])}|${str(r['หมู่บ้าน'])}`, num(r['ข้อมูล']));
    return rows.map((r) => ({ name: r['ชื่อโครงการ'], prov: r['จังหวัด'], amp: r['อำเภอ'], tam: r['ตำบล'], moo: r['หมู่ที่'], village: r['หมู่บ้าน'], year: num(r['ปี']), operator: r['ที่มา'], area: area.get(`${norm(r['ตำบล'])}|${str(r['หมู่บ้าน'])}`) ?? null, kind: kindOf(r['การจัดจำแนก'] + r['ชื่อโครงการ'], K.irrigation), raw: rawOf(r) }));
  },
  khonkaen: (rows) => rows.map((r) => ({ name: withPrefix(pick(r, /^Pump_stati/i), 'สถานีสูบน้ำด้วยไฟฟ้า'), amp: pick(r, /^Ampher/i), tam: pick(r, /^Tambon/i), moo: pick(r, /^Moo/i), village: pick(r, /^Village/i), operator: pick(r, /^Local/i), motor: num(pick(r, /Motor/i)), households: num(pick(r, /Household/i)), people: num(pick(r, /Citizen/i)), area: num(pick(r, /^Irr_area/i)) ?? num(pick(r, /^Benefic/i)), kind: K.irrigation, raw: rawOf(r) })),
  chumphon: (rows) => rows.map((r) => ({ name: r['สถานที่'], prov: r['จังหวัด'], amp: r['อำเภอ'], tam: r['ตำบล'], lat: num(r['Latitude']), lon: num(r['Longitude']), operator: r['ที่มา'], kind: kindOf(r['ที่มา'] + r['รายการ'], K.irrigation), raw: rawOf(r) })),
  saraburi: (rows) => rows.map((r) => ({ name: withPrefix(r['ชื่อสถานีสูบน้ำ']), amp: r['อำเภอ'], tam: r['ตำบล'], source: r['แหล่งน้ำ'], transfer: /ถ่ายโอน/.test(r['หมายเหตุ'] || '') ? 'ถ่ายโอนให้องค์กรปกครองส่วนท้องถิ่นแล้ว' : str(r['หมายเหตุ']), kind: K.irrigation, raw: rawOf(r) })),
  nakhonratchasima: (rows) => rows.map((r) => {
    const m = String(pick(r, /UTM/) || '').match(/(\d{5,7})\s*[, ]\s*(\d{6,8})/);
    let lon = null, lat = null;
    if (m) { const E = +m[1], N = +m[2]; [lon, lat] = utmToLonLat(E, N, E >= 400000 ? 47 : 48); }
    return { name: r['ชื่อโครงการ'], village: r['บ้าน'], tam: r['ตำบล'], amp: r['อำเภอ'], prov: r['จังหวัด'], source: r['ลำน้ำ'], bank: pick(r, /ฝั่ง/), lon, lat, kind: K.irrigation, raw: rawOf(r) };
  }),
  phetchaburi: (rows) => rows.map((r) => ({ name: r['ชื่อสถานี'], tam: r['ตำบล'], amp: r['อำเภอ'], prov: r['จังหวัด'], operator: r['สังกัด'], lat: num(r['Latitude']), lon: num(r['Longitude']), source: pick(r, /ลุ่มน้ำ|แหล่งน้ำ/), kind: kindOf(r['ประเภท'], K.irrigation), raw: rawOf(r) })),
  nan: (rows) => rows.filter((r) => num(r['จำนวน'])).map((r) => ({ name: `สถานีสูบน้ำด้วยไฟฟ้า ${num(r['จำนวน'])} แห่ง`, amp: r['อำเภอ'], tam: r['ตำบล'], count: num(r['จำนวน']), kind: K.irrigation, raw: rawOf(r) })),
  nongbualamphu: (rows) => {
    const groups = new Map();
    for (const r of rows) {
      const key = `${str(r['ชื่อ'])}|${str(r['บ้าน'])}|${str(r['ตำบล'])}`;
      const g = groups.get(key) || { name: r['ชื่อ'], moo: r['หมู่'], village: r['บ้าน'], tam: r['ตำบล'], amp: r['อำเภอ'], prov: r['จังหวัด'], lat: num(r['ละติจูด']), lon: num(r['ลองจิจูด']), year: num(r['ก่อสร้างเสร็จ']), operator: r['ผู้ดูแล'], source: [r['ลุ่มน้ำย่อย2'] || r['ลุ่มน้ำย่อย'], r['ลุ่มน้ำหลัก']].filter(Boolean).join(', '), kind: K.irrigation, raw: rawOf(r) };
      const item = str(r['รายการข้อมูล']), v = num(r['จำนวน']);
      if (/มอเตอร์/.test(item)) g.motor = v; else if (/ครัวเรือน/.test(item)) g.households = v; else if (/พื้นที่/.test(item)) g.area = v;
      g.raw[`${item} (${str(r['หน่วย'])})`] = str(r['จำนวน']);
      delete g.raw['รายการข้อมูล']; delete g.raw['จำนวน']; delete g.raw['หน่วย'];
      groups.set(key, g);
    }
    return [...groups.values()];
  },
  phrae: (rows) => rows.filter((r) => /สูบ/.test(`${r['ประเภท']}${r['โครงการ']}`)).map((r) => {
    let lon = null, lat = null;
    const key = Object.keys(r).find((k) => /พิกัด/.test(k)) || '';
    const zb = key.match(/(\d{2})\s*([C-X])/), m = String(r[key] || '').match(/([A-Z]{2})\s*(\d{2,5})\s*-\s*(\d{2,5})/);
    if (zb && m && m[2].length === m[3].length) [lon, lat] = mgrsToLonLat(+zb[1], zb[2], m[1], +m[2], +m[3], m[2].length) || [null, null];
    return { name: withPrefix(r['โครงการ'], 'สถานีสูบน้ำด้วยไฟฟ้า'), moo: r['หมู่ที่'], village: r['บ้าน'], tam: r['ตำบล'], amp: r['อำเภอ'], lon, lat, area: num(pick(r, /ชลประทาน \(ไร่\)/)) ?? num(pick(r, /โครงการ \(ไร่\)/)), cost: num(pick(r, /ค่าก่อสร้าง/)), year: num(pick(r, /สร้างเสร็จ/)), kind: K.irrigation, raw: rawOf(r) };
  }),
  nonthaburi: (rows, _j, all) => {
    const out = [];
    const seen = new Map();
    for (const { rows: rs } of all) {
      const head = Object.keys(rs[0] || {}).join('|');
      if (/อัตราสูบ/.test(head)) for (const r of rs) {
        const s = { name: r['ชื่อสถานีสูบน้ำ'], pumps: num(r['จำนวนเครื่องสูบ']), cap: num(r['อัตราสูบ/วินาที']), capText: r['อัตราสูบ/วินาที'], kind: K.drainage, raw: rawOf(r) };
        seen.set(norm(s.name), s); out.push(s);
      } else if (/ชนิดเครื่องสูบน้ำ/.test(head) && /สถานีสูบน้ำ/.test(head)) for (const r of rs) {
        const old = seen.get(norm(r['สถานีสูบน้ำ']));
        const extra = { pumpType: r['ชนิดเครื่องสูบน้ำ'], size: r['ขนาดเครื่องสูบน้ำ'], pumps: num(r['จำนวนเครื่องสูบน้ำ']) };
        if (old) Object.assign(old, { pumpType: extra.pumpType, size: extra.size }, { raw: { ...old.raw, ...rawOf(r) } });
        else { const s = { name: r['สถานีสูบน้ำ'], ...extra, kind: K.drainage, raw: rawOf(r) }; seen.set(norm(s.name), s); out.push(s); }
      } else if (/จุดติดตั้งเครื่อง/.test(head)) for (const r of rs) out.push({ name: `จุดติดตั้งเครื่องสูบน้ำ ${str(r['จุดติดตั้งเครื่อง'])}`, pumpType: r['ชนิดเครื่องสูบน้ำ'], size: r['ขนาดเครื่องสูบน้ำ'], pumps: num(r['จำนวนเครื่องสูบ']), status: r['สถานะของอุปกรณ์'], kind: K.mobile, raw: rawOf(r) });
    }
    return out;
  },
  // pumps and water pushers placed at flood-risk spots for the flood season, with coordinates
  chumphon_mobile: (rows) => rows.filter((r) => (num(r['เครื่องสูบน้ำ']) || 0) + (num(r['เครื่องผลักดันน้ำ']) || 0) > 0).map((r) => {
    const pumps = num(r['เครื่องสูบน้ำ']) || 0, pushers = num(r['เครื่องผลักดันน้ำ']) || 0;
    const tam = str(r['ตำบล']), amp = str(r['อำเภอ']);
    return {
      name: `${pumps ? 'จุดติดตั้งเครื่องสูบน้ำ' : 'จุดติดตั้งเครื่องผลักดันน้ำ'} ${str(r['จุดเสี่ยง']).replace(/^บริเวณ\s*/, '')}`,
      prov: 'ชุมพร', amp: amp === 'เมือง' ? 'เมืองชุมพร' : amp, tam: /\s|ต\./.test(tam) ? '' : tam,
      lat: num(r['Lat']), lon: num(r['Long']), pumps: pumps || undefined, size: str(r['ขนาดเครื่องสูบน้ำ']),
      pumpType: pushers ? `เครื่องผลักดันน้ำ ${pushers} เครื่อง` : '', agency: str(r['ที่มา']) || 'โครงการชลประทานชุมพร',
      status: `ติดตั้งช่วงน้ำหลาก ปี ${str(r['ปี'])}`, kind: K.mobile, raw: rawOf(r),
    };
  }),
  // mobile pumps kept at the irrigation project office (UTM zone 48 coordinates)
  ubon_mobile: (rows) => {
    const g = new Map();
    for (const r of rows) {
      const place = str(r['ตำแหน่งที่ติดตั้ง']), E = num(r['พิกัด48PE']), N = num(r['พิกัด48PN']);
      const key = `${place}|${E}|${N}`;
      let it = g.get(key);
      if (!it) {
        const [lon, lat] = E && N ? utmToLonLat(E, N, 48) : [null, null];
        it = { name: `เครื่องสูบน้ำเคลื่อนที่ ${place}`, prov: 'อุบลราชธานี', lon, lat, agency: str(r['ที่มา']), pumps: 0, sizes: [], kind: K.mobile, raw: {} };
        g.set(key, it);
      }
      const n = num(r['จำนวน']) || 0, size = str(r['ขนาดเครื่องสูบน้ำนิ้ว']);
      it.pumps += n; it.sizes.push(`${size} นิ้ว × ${n}`);
      it.raw[`ขนาด ${size} นิ้ว`] = `${n} ${str(r['หน่วย'])}`;
    }
    return [...g.values()].map(({ sizes, ...it }) => ({ ...it, size: sizes.join(', ') }));
  },
  // the city's wastewater and rainwater pump stations and mobile pumps (place names only)
  sakonnakhon_city: (rows) => {
    const latest = Math.max(...rows.map((r) => num(r['ปี']) || 0));
    const g = new Map(), seen = new Set();
    for (const r of rows.filter((x) => (num(x['ปี']) || 0) === latest)) {
      const place = str(r['สถานที่ติดตั้ง']), sys = str(r['ประเภทระบบ']), what = str(r['เครื่องจักร_อุปกรณ์']);
      const n = num(r['จำนวน']) || 0, power = `${str(r['กำลัง'])} ${str(r['หน่วยนับ_กำลัง'])}`.trim();
      const dup = `${place}|${what}|${n}|${power}`;
      if (seen.has(dup)) continue;
      seen.add(dup);
      let it = g.get(place);
      if (!it) {
        it = { name: /^สถานี/.test(place) ? `${place} เทศบาลนครสกลนคร` : `${/น้ำเสีย/.test(sys) ? 'สถานีสูบน้ำเสีย' : 'จุดสูบน้ำ'}${place}`, prov: 'สกลนคร', amp: 'เมืองสกลนคร', operator: str(r['หน่วยงานเจ้าของข้อมูล']), pumps: 0, lines: [], kinds: new Set(), rates: [], raw: {} };
        g.set(place, it);
      }
      it.pumps += n;
      it.lines.push(`${what.replace(/\s*\(.*?\)\s*/g, ' ').trim()} ${n} ${str(r['หน่วยนับ'])}${power ? ` (${power})` : ''}`);
      const rate = str(r['หมายเหตุ']).match(/อัตราสูบ\s*([\d,.]+\s*ลบ\.?\s*ม\.?\s*\/\s*ชม\.?)/);
      if (rate) it.rates.push(rate[1].replace(/\s+/g, ' '));
      it.kinds.add(/น้ำเสีย/.test(sys + what) ? K.waste : /เคลื่อนที่/.test(sys + what) ? K.mobile : K.drainage);
      it.raw[what] = [`${n} ${str(r['หน่วยนับ'])}`, power, str(r['ยี่ห้อ']), str(r['หมายเหตุ'])].filter(Boolean).join(', ');
    }
    return [...g.values()].map(({ lines, kinds, rates, ...it }) => ({
      ...it, pumpType: lines.join('; '), capText: rates.join('; '),
      kind: kinds.has(K.drainage) ? K.drainage : kinds.has(K.waste) ? K.waste : K.mobile,
    }));
  },
  nakhonphanom: (rows) => rows.map((r) => ({ name: r['ที่ตั้งเครื่องสูบน้ำ'], prov: r['จังหวัด'], amp: r['อำเภอ'], tam: r['ตำบล'], pumpType: r['ประเภท'], size: r['ขนาดเครื่องสูบน้ำ'] ? `${r['ขนาดเครื่องสูบน้ำ']} ${str(r['หน่วยนับ'])}` : '', kind: K.drainage, raw: rawOf(r) })),
  roiet: (rows) => {
    const groups = new Map();
    for (const r of rows) {
      const key = str(r['สถานีสูบน้ำ']);
      const g = groups.get(key) || { name: key, prov: r['จังหวัด'], amp: r['อำเภอ'], tam: r['ตำบล'], area: 0, tambons: [], kind: kindOf(r['รายการ'], K.irrigation), raw: rawOf(r) };
      g.area += num(r['จำนวน']) || 0;
      g.tambons.push(`${str(r['ตำบล'])} (${str(r['จำนวน'])} ไร่)`);
      groups.set(key, g);
    }
    return [...groups.values()].map((g) => ({ ...g, raw: { ...g.raw, 'พื้นที่โครงการตามตำบล': g.tambons.join(', ') } }));
  },
  amnatcharoen: (_rows, _j, all) => {
    const rs = all.find(({ rows: r }) => Object.keys(r[0] || {}).some((k) => /จำนวนสถานี/.test(k)))?.rows || [];
    return rs.filter((r) => num(pick(r, /จำนวนสถานี/))).map((r) => ({ name: `${str(r['สถานี'])} ${num(pick(r, /จำนวนสถานี/))} แห่ง`, amp: r['อำเภอ'], count: num(pick(r, /จำนวนสถานี/)), area: num(pick(r, /พื้นที่ชลประทาน/)), households: num(pick(r, /ครัวเรือน/)), kind: K.irrigation, raw: rawOf(r) }));
  },
  sukhothai: (rows) => {
    const r = rows[rows.length - 1] || {};
    return Object.entries(r).filter(([k, v]) => k !== 'ปี' && num(v)).map(([amp, v]) => ({ name: `สถานีสูบน้ำด้วยไฟฟ้า ${num(v)} แห่ง`, amp, count: num(v), kind: K.irrigation, raw: { 'ปี': str(r['ปี']), 'อำเภอ': amp, 'จำนวน (แห่ง)': str(v) } }));
  },
};
const withPrefix = (name, prefix = 'สถานีสูบน้ำ') => { const n = str(name); return !n ? prefix : /สถานี|สูบ|โครงการ/.test(n) ? n : `${prefix}${n.startsWith('บ้าน') ? '' : ' '}${n}`; };

async function readDataset(ds) {
  if (ds.id === 'phetchabun') return readShapefileDataset(ds);
  const files = await csvsOf(ds.host, ds.pkg, ds.uuid);
  if (!files.length) throw new Error('no CSV file');
  const joined = ds.join ? (await csvsOf(ds.join.host, ds.join.pkg))[0]?.rows : null;
  // the longest file is the main table
  const main = [...files].sort((a, b) => b.rows.length - a.rows.length)[0];
  return { items: HANDLERS[ds.id](main.rows, joined, files), url: main.url };
}

async function readShapefileDataset(ds) {
  for (const r of await resourcesOf(ds.host, ds.pkg, ds.uuid)) {
    let z;
    try { z = unzip(await fetchBuf(r.url, 30000)); } catch { continue; }
    const name = Object.keys(z).find((n) => /\.shp$/i.test(n));
    if (!name) continue;
    const base = name.slice(0, -4);
    const get = (ext) => { const k = Object.keys(z).find((n) => n.toLowerCase() === (base + ext).toLowerCase()); return k ? z[k]() : null; };
    const pts = readShpPoints(get('.shp'));
    const recs = readDbf(get('.dbf'), get('.cpg')?.toString().trim());
    const prj = get('.prj')?.toString() || '';
    const zm = prj.match(/zone[_ ]?(\d{2})N/i) || prj.match(/UTM[^"]*?(\d{2})N/i);
    const items = pts.map(([x, y], i) => {
      const row = recs[i] || {};
      let lon = x, lat = y;
      if (Math.abs(x) > 180) [lon, lat] = utmToLonLat(x, y, zm ? +zm[1] : 47);
      return { name: pick(row, /ชื่อ|NAME|STATION|โครงการ|สถานี/i) || 'สถานีสูบน้ำด้วยไฟฟ้า', tam: pick(row, /ตำบล|TAMBON|TAM/i), amp: pick(row, /อำเภอ|AMPHOE|AMP/i), lon, lat, kind: K.irrigation, raw: rawOf(row) };
    });
    return { items, url: r.url };
  }
  throw new Error('no shapefile');
}

// ---------------------------------------------------------------- Bangkok: BMA and RID stations on the BMA GIS server
async function arcAll(layerUrl) {
  const p = new URLSearchParams({ where: '1=1', outFields: '*', returnGeometry: 'true', outSR: '4326', f: 'json' });
  const j = await fetchJSON(`${layerUrl}/query?${p}`, 30000);
  if (j.error) throw new Error(j.error.message || 'query failed');
  return j.features || [];
}
async function readBangkok() {
  const [d7, gi, rid] = await Promise.allSettled([arcAll(`${BMA_DRAIN}/7`), arcAll(`${BMA_GI}/66`), arcAll(`${BMA_DRAIN}/0`)]);
  const items = [];
  const nn = (s) => str(s).replace(/\s+|\(.*?\)|สถานีสูบน้ำ|บ่อสูบน้ำ/g, '');
  const add = (it) => {
    const dup = items.find((o) => o.agency === it.agency && ((nn(o.name) && nn(o.name) === nn(it.name)) || kmBetween([o.lon, o.lat], [it.lon, it.lat]) < 0.12));
    if (!dup) { items.push(it); return; }
    if (dup.cap == null && it.cap != null) dup.cap = it.cap;
    dup.raw = { ...it.raw, ...dup.raw };
  };
  if (d7.status === 'fulfilled') for (const f of d7.value) {
    const a = f.attributes, g = f.geometry;
    if (!g || !/สูบ/.test(str(a['ชนิด']))) continue;
    const cap = num(a.POWER);
    add({ name: str(a['ชื่ออาคารบังคับน้ำ']), lon: g.x, lat: g.y, cap: cap && cap > 0 ? cap : null, agency: 'กรุงเทพมหานคร (สำนักการระบายน้ำ)', system: str(a['กลุ่มงาน']), kind: K.drainage, raw: rawOf({ 'ชนิด': a['ชนิด'], 'กลุ่มงาน': a['กลุ่มงาน'], 'อัตราสูบ (ลบ.ม./วินาที)': a.POWER }), src: 'bma' });
  }
  if (gi.status === 'fulfilled') for (const f of gi.value) {
    const a = f.attributes, g = f.geometry;
    if (!g) continue;
    const m = str(a.POWER).match(/([\d.]+)\s*ลบ/);
    add({ name: str(a.NAME), lon: g.x, lat: g.y, cap: m ? +m[1] : null, agency: 'กรุงเทพมหานคร (สำนักการระบายน้ำ)', kind: K.drainage, raw: rawOf({ 'ประเภท': str(a.TYPE) === '2' ? 'บ่อสูบน้ำ' : 'สถานีสูบน้ำ', 'ขนาด': a.POWER, 'พื้นที่': a['CPUDGITHEMATIC.PUMP.AREA'] }), src: 'bma' });
  }
  if (rid.status === 'fulfilled') for (const f of rid.value) {
    const a = f.attributes, g = f.geometry;
    if (!g) continue;
    add({ name: str(a.PUMP_NAME), lon: g.x, lat: g.y, agency: 'กรมชลประทาน', project: str(a.PRJ_NAME), source: str(a.STREAM), kind: K.mixed, raw: rawOf({ 'รหัส': a.PUMP_CODE, 'ประเภท': str(a.PUMP_TYPE) === 'EP' ? 'สถานีสูบน้ำด้วยไฟฟ้า' : a.PUMP_TYPE, 'โครงการ': a.PRJ_NAME, 'ลำน้ำ': a.STREAM }), src: 'rid' });
  }
  if (!items.length) throw new Error('BMA GIS server did not answer');
  return items;
}

// ---------------------------------------------------------------- OpenStreetMap
async function readOsm() {
  const q = '[out:json][timeout:120][bbox:5.6,97.3,20.5,105.7];(nwr["man_made"="pumping_station"];nwr["name"~"สถานีสูบ|สูบน้ำ|โรงสูบ|บ่อสูบ|[Pp]umping [Ss]tation|[Pp]ump [Ss]tation"];);out center tags;';
  let last;
  for (const server of OVERPASS) {
    try {
      const j = await fetchJSON(server, 40000, { method: 'POST', body: `data=${encodeURIComponent(q)}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (!j.elements) throw new Error('busy');
      return j.elements.filter((e) => {
        const t = e.tags || {};
        return t.man_made === 'pumping_station' || (!t.highway && !t.shop && !t.amenity && !t.public_transport);
      }).map((e) => {
        const t = e.tags || {};
        const name = t.name || t['name:th'] || t['name:en'] || '';
        const kind = t.substance === 'wastewater' || t.substance === 'sewage' || t.man_made === 'wastewater_plant' ? K.waste : t.substance === 'water' || t.man_made === 'water_works' ? K.water : kindOf(`${name} ${t.operator || ''}`, K.other);
        return { name: name || 'สถานีสูบน้ำ (ไม่มีชื่อ)', lon: e.lon ?? e.center?.lon, lat: e.lat ?? e.center?.lat, agency: t.operator || '', kind, raw: Object.fromEntries(Object.entries(t).filter(([k]) => !/^name:|^source/.test(k))), osm: `${e.type}/${e.id}`, src: 'osm' };
      }).filter((x) => x.lon != null);
    } catch (e) { last = e; }
  }
  throw new Error(`OpenStreetMap servers are busy (${last?.message || 'error'})`);
}

// ---------------------------------------------------------------- putting it together
let memo = null;
export function buildThailandPumps() {
  if (memo && Date.now() - memo.t < memo.ttl) return memo.v;
  const v = build();
  memo = { t: Date.now(), v, ttl: 6 * 3600e3 };
  const mine = memo;
  // a source that did not answer is tried again within the hour
  v.then((out) => { if (!out.complete) mine.ttl = 3600e3; }, () => { if (memo === mine) memo = null; });
  return v;
}

async function build() {
  const placesP = loadPlaces();
  const sources = [];
  const items = [];
  const jobs = [
    ...DATASETS.map((ds) => ({ meta: { id: ds.id, title: ds.title, org: `สำนักงานจังหวัด${ds.province}`, page: `https://data.go.th/dataset/${ds.pkg}`, kind: 'official' }, run: () => readDataset(ds).then((r) => r.items.map((it) => ({ ...it, prov: it.prov || ds.province, src: ds.id }))) })),
    { meta: { id: 'bma', title: 'สถานีสูบน้ำ กทม. และกรมชลประทาน (ระบบ GIS กรุงเทพมหานคร)', org: 'กรุงเทพมหานคร', page: 'https://cpudgiportal.bangkok.go.th/portal/home/', kind: 'official' }, run: () => readBangkok() },
    { meta: { id: 'osm', title: 'OpenStreetMap (man_made=pumping_station and named pumping stations)', org: 'OpenStreetMap contributors (ODbL)', page: 'https://www.openstreetmap.org/', kind: 'volunteer' }, run: () => readOsm() },
  ];
  const results = await Promise.allSettled(jobs.map((j) => j.run()));
  const places = await placesP;
  results.forEach((r, i) => {
    const meta = { ...jobs[i].meta, records: 0, ok: r.status === 'fulfilled' };
    if (r.status === 'fulfilled') { meta.records = r.value.length; items.push(...r.value); } else meta.error = String(r.reason?.message || r.reason);
    sources.push(meta);
  });

  // place every station: exact where the source has coordinates (checked against its subdistrict), otherwise the subdistrict centre
  const feats = [];
  const officialPts = [];
  for (const it of items) {
    const named = it.prov ? places.geocode(it.prov, it.amp, it.tam) : null;
    let lon = Number.isFinite(it.lon) ? it.lon : null, lat = Number.isFinite(it.lat) ? it.lat : null;
    let loc = 'exact', note = '';
    if (lon !== null && (lon < 97 || lon > 106 || lat < 5 || lat > 21)) { lon = lat = null; note = 'coordinates in the source were outside Thailand'; }
    if (lon !== null && named && named.level !== 'province' && kmBetween([lon, lat], [named.lon, named.lat]) > (named.level === 'tambon' ? 25 : 45)) {
      note = 'coordinates in the source did not match its subdistrict, so the subdistrict centre is used'; lon = lat = null;
    }
    if (lon === null) {
      if (!named) continue;
      lon = named.lon; lat = named.lat; loc = named.level;
    }
    const near = places.nearest(lon, lat);
    if (it.src === 'osm' && (!near || near.km > 15)) continue; // outside Thailand
    const P = named?.p || near?.p, A = (named && named.a) || (loc === 'exact' ? near?.a : null), T = (named && named.t) || (loc === 'exact' ? near?.t : null);
    if (it.src === 'osm' && officialPts.some((o) => kmBetween(o, [lon, lat]) < 0.2)) continue; // already listed officially
    if (it.src !== 'osm' && loc === 'exact') officialPts.push([lon, lat]);
    feats.push({
      type: 'Feature', geometry: { type: 'Point', coordinates: [round(lon), round(lat)] },
      properties: clean({
        name: str(it.name), kind: it.kind, src: it.src, loc, note: note || undefined, count: it.count || undefined,
        agency: str(it.agency) || undefined, operator: str(it.operator) || undefined, project: str(it.project) || undefined, system: str(it.system) || undefined,
        prov: P?.th, provEn: P?.en, pcode: P?.pcode, amp: A?.th || str(it.amp) || undefined, ampEn: A?.en, tam: T?.th || str(it.tam) || undefined, tamEn: T?.en,
        village: str(it.village) || undefined, moo: str(it.moo) || undefined,
        cap: it.cap ?? undefined, capText: str(it.capText) || undefined, pumps: it.pumps ?? undefined, pumpType: str(it.pumpType) || undefined, size: str(it.size) || undefined,
        motor: it.motor ?? undefined, area: it.area || undefined, households: it.households ?? undefined, people: it.people ?? undefined,
        source: str(it.source) || undefined, bank: str(it.bank) || undefined, year: it.year ?? undefined, cost: it.cost ?? undefined,
        transfer: str(it.transfer) || undefined, status: str(it.status) || undefined, osm: it.osm, raw: it.raw,
      }),
    });
  }
  // stations that share a subdistrict centre are fanned out a little so each can be clicked
  const stacks = new Map();
  for (const f of feats) if (f.properties.loc !== 'exact') { const k = f.geometry.coordinates.join(','); (stacks.get(k) || stacks.set(k, []).get(k)).push(f); }
  for (const list of stacks.values()) if (list.length > 1) list.forEach((f, i) => {
    const a = i * 2.39996, r = 0.0016 * Math.sqrt(i + 0.5);
    f.geometry.coordinates = [round(f.geometry.coordinates[0] + r * Math.cos(a)), round(f.geometry.coordinates[1] + r * Math.sin(a))];
  });

  // per province
  const byProv = new Map(places.prov.map((p) => [p.pcode, { pcode: p.pcode, th: p.th, en: p.en, lon: round(p.lon), lat: round(p.lat), stations: 0, exact: 0, approx: 0, osm: 0, sources: new Set() }]));
  for (const f of feats) {
    const p = byProv.get(f.properties.pcode);
    if (!p) continue;
    const n = f.properties.count || 1;
    if (f.properties.src === 'osm') p.osm += n; else { p.stations += n; if (f.properties.loc === 'exact') p.exact += n; else p.approx += n; }
    p.sources.add(f.properties.src);
  }
  return {
    generated: new Date().toISOString(),
    complete: sources.every((x) => x.ok),
    sources,
    provinces: [...byProv.values()].map((p) => ({ ...p, sources: [...p.sources] })),
    type: 'FeatureCollection', features: feats,
  };
}
const round = (x) => Math.round(x * 1e5) / 1e5;
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && !Number.isFinite(v))));

// ---------------------------------------------------------------- file readers (zip, xlsx, dbf, shp)
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let k = 0; k < n && buf.readUInt32LE(p) === 0x02014b50; k++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nl).toString('latin1');
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const data = buf.subarray(start, start + size);
    files[name] = () => (method === 0 ? data : zlib.inflateRawSync(data));
    p += 46 + nl + xl + cl;
  }
  return files;
}

const xmlText = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name.replace(':', '\\:')}="([^"]*)"`)) || [])[1];
/** Sheets of an .xlsx as lazily read arrays of rows (cell values as strings or numbers). */
function readXlsx(buf) {
  const z = unzip(buf);
  const get = (n) => (z[n] ? z[n]().toString('utf8') : '');
  const shared = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')));
  const rels = {};
  for (const m of get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) rels[attr(m[0], 'Id')] = attr(m[0], 'Target');
  const sheets = {};
  for (const m of get('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const target = rels[attr(m[0], 'r:id')] || '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    sheets[xmlText(attr(m[0], 'name') || '')] = () => {
      const rows = [];
      for (const r of get(path).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
        const row = [];
        for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const ref = attr(` ${c[1]}`, 'r') || '', t = attr(` ${c[1]}`, 't'), body = c[2] || '';
          let col = 0;
          for (const ch of ref.replace(/\d+/g, '')) col = col * 26 + (ch.charCodeAt(0) - 64);
          const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
          row[col - 1] = t === 's' ? shared[+v] : t === 'inlineStr' ? xmlText(body) : t === 'str' || t === 'b' ? xmlText(v || '') : v !== undefined ? +v : '';
        }
        rows.push(row);
      }
      return rows;
    };
  }
  return sheets;
}

function readDbf(buf, cpg) {
  if (!buf) return [];
  const n = buf.readUInt32LE(4), hlen = buf.readUInt16LE(8), rlen = buf.readUInt16LE(10);
  const fields = [];
  for (let p = 32; p < hlen - 1 && buf[p] !== 0x0d; p += 32) fields.push({ name: buf.subarray(p, p + 11).toString('latin1').replace(/\0.*$/, ''), len: buf[p + 16] });
  const dec = (b) => (/utf-?8/i.test(cpg || '') ? new TextDecoder('utf-8').decode(b) : decodeText(b));
  const out = [];
  for (let i = 0; i < n; i++) {
    let p = hlen + i * rlen;
    if (buf[p] === 0x2a) continue; // deleted
    p++;
    const rec = {};
    for (const f of fields) { rec[dec(Buffer.from(f.name, 'latin1'))] = dec(buf.subarray(p, p + f.len)).trim(); p += f.len; }
    out.push(rec);
  }
  return out;
}

function readShpPoints(buf) {
  if (!buf) return [];
  const out = [];
  let p = 100;
  while (p + 12 <= buf.length) {
    const len = buf.readInt32BE(p + 4) * 2, type = buf.readInt32LE(p + 8);
    if (type === 1 || type === 11 || type === 21) out.push([buf.readDoubleLE(p + 12), buf.readDoubleLE(p + 20)]);
    else if (type !== 0) out.push([(buf.readDoubleLE(p + 12) + buf.readDoubleLE(p + 28)) / 2, (buf.readDoubleLE(p + 20) + buf.readDoubleLE(p + 36)) / 2]);
    else out.push([NaN, NaN]);
    p += 8 + len;
  }
  return out;
}
