// Builds the whole-Thailand flood model (public/sim/th/):
//  - country.bin: the country at 0.025° (~2.8 km) cells, each with a fill table and face heights from the
//    90 m Copernicus GLO-90 elevation, rivers cut in, the sea held at 0 m
//  - patch-<id>.bin: 30 m ground (Copernicus GLO-30, rivers cut in) for the areas where floods are most
//    common; the app turns each into 180 m cells when it is used
//  - index.json: grid, patches, rivers flowing in, sources
// Rivers come from the elevation itself: every pixel drains to its lowest way out (priority-flood), the
// upstream area gives the mean flow, and the mean flow the river's width and depth. Where floods are
// common: land at most 2 m above the large river it drains to (HAND). Downloads are cached (TH_CACHE,
// default data/th).
// Usage: node scripts/build-thailand.mjs   (~5 GB of memory)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { buildLevel, NO_DATA, roadWeirs } from '../src/sim/level.ts';
import { W_SEA, W_POND, W_RIVER } from '../src/sim/terrain.ts';
import { MEASURED_CLASSES, WAY_BRIDGE, WAY_TUNNEL } from '../src/sim/roads.ts';
import { lowGround, osmRoads, packRoads, roadLog, roadsIn, roadsOnGrid, splitWays } from './lib/roads.mjs';
import { rasterizeRings } from '../src/sim/engine.ts';
import { encodePack } from '../src/sim/pack.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'sim', 'th');
const CACHE = path.resolve(process.env.TH_CACHE || path.join(ROOT, 'data', 'th'));
fs.mkdirSync(OUT, { recursive: true });
if (!process.env.TH_SELFTEST) for (const f of fs.readdirSync(OUT)) if (/^patch-.*\.bin$|^preview/.test(f)) fs.rmSync(path.join(OUT, f));
fs.mkdirSync(CACHE, { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...a);

// roads (OpenStreetMap, needs osmium-tool; TH_ROADS=0 skips them)
let osm = null;
const roadLines = [];
if (process.env.TH_ROADS !== '0') {
  try { osm = await osmRoads(path.resolve(process.env.OSM_CACHE || path.join(ROOT, 'data', 'osm'))); log(`OpenStreetMap roads of ${osm.date || '(date unknown)'}`); }
  catch (e) { log(`roads skipped: ${e.message}`); }
}
/** pixels within r of a marked pixel */
function dilate(mark, nx, ny, r) {
  const tmp = new Uint8Array(nx * ny), out = new Uint8Array(nx * ny);
  for (let y = 0; y < ny; y++) { let last = -1e9; for (let x = 0; x < nx; x++) { if (mark(y * nx + x)) last = x; if (x - last <= r) tmp[y * nx + x] = 1; } last = 1e9; for (let x = nx - 1; x >= 0; x--) { if (mark(y * nx + x)) last = x; if (last - x <= r) tmp[y * nx + x] = 1; } }
  for (let x = 0; x < nx; x++) { let last = -1e9; for (let y = 0; y < ny; y++) { if (tmp[y * nx + x]) last = y; if (y - last <= r) out[y * nx + x] = 1; } last = 1e9; for (let y = ny - 1; y >= 0; y--) { if (tmp[y * nx + x]) last = y; if (last - y <= r) out[y * nx + x] = 1; } }
  return out;
}

// ---------------------------------------------------------------- grid
const B = { lon0: 97.3, lat1: 21.5, lon1: 105.7, lat0: 5.6 }; // Thailand plus the upper Kok, Ing and Mekong valleys
const C90 = 1 / 1200, C30 = 1 / 3600;
const FX = Math.round((B.lon1 - B.lon0) / C90), FY = Math.round((B.lat1 - B.lat0) / C90); // 90 m pixels
const CF = 30, CX = FX / CF, CY = FY / CF; // country cells (0.025°)
const CELL = CF * C90;
const LATM = (B.lat0 + B.lat1) / 2;
const MX0 = 111320 * C90; // metres per 90 m pixel east-west at the equator (times cos(latitude) per row)
const MX0_TEST = MX0;
const MY = 111320 * C90, MX = MY * Math.cos((LATM * Math.PI) / 180); // metres per 90 m pixel
const PATCH = 20; // country cells per patch side (0.5°)
const PATCH_F = 6; // 30 m pixels per patch cell (180 m)
// mean flow from upstream area: Thailand's internal renewable water, about 224 km3 a year (AQUASTAT: 439 km3 in
// total, 49% from outside) over 513,120 km2 = ~437 mm a year = 0.0139 m3/s per km2
const Q_SPEC = 0.0139;
const MIN_Q_COUNTRY = 50, MIN_Q_PATCH = 10, MIN_Q_HAND = 50; // m3/s mean flow of rivers that are cut in
const HAND_M = 2; // flood-prone: at most 2 m above the large river the land drains to
// the Mekong brings water from China, Myanmar and Laos: GRDC station 2969010 Chiang Saen, 189,000 km2, mean 2,711 m3/s
const MEKONG = { lat: 20.27, lon: 100.08, km2: 189000, q: 2711 };
const N_TOP = 6, MIN_PATCH_KM2 = 300;
// regions, only to spread the fine areas over the country (rough boxes)
const region = (lon, lat) => (lat < 11.8 ? 'south' : lon >= 101.6 && lat >= 14 ? 'northeast' : lat >= 17.5 ? 'north' : lon >= 100.9 && lat < 14 ? 'east' : 'central');
// river size from mean flow (Andreadis, Schumann & Pavelsky 2013): width 7.2 Q^0.5, depth 0.27 Q^0.39
const width = (q) => 7.2 * Math.sqrt(q), depth = (q) => 0.27 * Math.pow(q, 0.39);

// ---------------------------------------------------------------- downloads
async function download(url, file) {
  if (fs.existsSync(file)) return true;
  for (let k = 0; k < 4; k++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'bangkok-flood-simulator data build (github.com/msurirak/GIS---applipcation)' } });
      if (r.status === 404 || r.status === 403) return false;
      if (!r.ok) throw new Error(`${r.status}`);
      fs.writeFileSync(file + '.part', Buffer.from(await r.arrayBuffer()));
      fs.renameSync(file + '.part', file);
      return true;
    } catch (e) { log(`retry ${url}: ${e.message}`); await new Promise((r) => setTimeout(r, 2000 * (k + 1))); }
  }
  throw new Error(`could not download ${url}`);
}

const tileName = (res, lat, lon) => `Copernicus_DSM_COG_${res === 90 ? 30 : 10}_${lat < 0 ? 'S' : 'N'}${String(Math.abs(lat)).padStart(2, '0')}_00_${lon < 0 ? 'W' : 'E'}${String(Math.abs(lon)).padStart(3, '0')}_00_DEM`;
const bucket = (res) => `https://copernicus-dem-${res}m.s3.amazonaws.com`;
const tileLists = {};
async function tileList(res) {
  if (tileLists[res]) return tileLists[res];
  const f = path.join(CACHE, `tiles-${res}.txt`);
  await download(`${bucket(res)}/tileList.txt`, f);
  return (tileLists[res] = new Set(fs.readFileSync(f, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)));
}

/** Heights (m) on a lon/lat grid from Copernicus tiles; NaN where no tile (open sea). */
async function mosaic(res, g) {
  const z = new Float32Array(g.nx * g.ny).fill(NaN);
  const list = await tileList(res);
  const lat0 = g.lat1 - g.ny * g.cell, lon1 = g.lon0 + g.nx * g.cell;
  for (let la = Math.floor(lat0); la < Math.ceil(g.lat1); la++) {
    for (let lo = Math.floor(g.lon0); lo < Math.ceil(lon1); lo++) {
      const name = tileName(res, la, lo);
      if (!list.has(name)) continue;
      const file = path.join(CACHE, `${name}.tif`);
      if (!(await download(`${bucket(res)}/${name}/${name}.tif`, file))) continue;
      const { fromFile } = await import('geotiff');
      const img = await (await fromFile(file)).getImage();
      const [w, s, e, n] = img.getBoundingBox();
      const W = img.getWidth(), H = img.getHeight();
      const ras = await img.readRasters({ interleave: true });
      const x0 = Math.max(0, Math.floor((w - g.lon0) / g.cell)), x1 = Math.min(g.nx, Math.ceil((e - g.lon0) / g.cell));
      const y0 = Math.max(0, Math.floor((g.lat1 - n) / g.cell)), y1 = Math.min(g.ny, Math.ceil((g.lat1 - s) / g.cell));
      for (let y = y0; y < y1; y++) {
        const lat = g.lat1 - (y + 0.5) * g.cell;
        const ty = Math.floor(((n - lat) / (n - s)) * H);
        if (ty < 0 || ty >= H) continue;
        for (let x = x0; x < x1; x++) {
          const lon = g.lon0 + (x + 0.5) * g.cell;
          const tx = Math.floor(((lon - w) / (e - w)) * W);
          if (tx < 0 || tx >= W) continue;
          const v = ras[ty * W + tx];
          if (v > -500) z[y * g.nx + x] = v;
        }
      }
    }
  }
  return z;
}

/** Sea: no tile, or at or below 0 m and connected to such pixels or to the edge. */
function seaMask(z, nx, ny) {
  const n = nx * ny, sea = new Uint8Array(n);
  let q = new Int32Array(1 << 20), qn = 0;
  const push = (p) => { if (qn === q.length) { const b = new Int32Array(q.length * 2); b.set(q); q = b; } q[qn++] = p; };
  const low = (p) => !(z[p] > 0);
  for (let p = 0; p < n; p++) {
    const x = p % nx, y = (p / nx) | 0;
    if (Number.isNaN(z[p]) || ((x === 0 || y === 0 || x === nx - 1 || y === ny - 1) && low(p))) { sea[p] = 1; push(p); }
  }
  while (qn) {
    const p = q[--qn], x = p % nx;
    for (const r of [x > 0 ? p - 1 : -1, x < nx - 1 ? p + 1 : -1, p - nx, p + nx]) {
      if (r < 0 || r >= n || sea[r] || !low(r)) continue;
      sea[r] = 1; push(r);
    }
  }
  for (let p = 0; p < n; p++) if (Number.isNaN(z[p])) z[p] = 0;
  return sea;
}

/** Lakes and reservoirs: Copernicus flattens water bodies to one exact height, so connected areas of at
 *  least minPix pixels with exactly the same height (not sea) are water, not land. */
function flatWater(z, sea, nx, ny, minPix) {
  const n = nx * ny, seen = new Uint8Array(n), water = new Uint8Array(n);
  let q = new Int32Array(1 << 16);
  for (let s0 = 0; s0 < n; s0++) {
    if (seen[s0] || sea[s0]) continue;
    const h = z[s0];
    let qn = 0, head = 0;
    q[qn++] = s0; seen[s0] = 1;
    while (head < qn) {
      const p = q[head++], x = p % nx;
      for (const r of [x > 0 ? p - 1 : -1, x < nx - 1 ? p + 1 : -1, p - nx, p + nx]) {
        if (r < 0 || r >= n || seen[r] || sea[r] || z[r] !== h) continue;
        seen[r] = 1;
        if (qn === q.length) { const b = new Int32Array(q.length * 2); b.set(q); q = b; }
        q[qn++] = r;
      }
    }
    if (qn >= minPix) for (let k = 0; k < qn; k++) water[q[k]] = 1;
  }
  return water;
}

// ---------------------------------------------------------------- drainage from the elevation data
// Priority-flood (Barnes et al. 2014) from the sea and the map edge: every pixel drains to the neighbour it
// was reached from, depressions are filled to their spill height, and the pop order is a valid
// downstream-first order for upstream areas and heights above the river (HAND).
const KEY0 = 2000, NK = 36000;
const key = (v) => Math.max(0, Math.min(NK - 1, Math.round(v * 10) + KEY0));
const REV = [1, 0, 3, 2, 7, 6, 5, 4];
function drainage(z, sea, nx, ny) {
  const n = nx * ny, dir = new Uint8Array(n), fz = new Int16Array(n), order = new Int32Array(n), next = new Int32Array(n);
  const heads = new Int32Array(NK).fill(-1);
  const OFF = [-1, 1, -nx, nx, -nx - 1, -nx + 1, nx - 1, nx + 1], DX = [-1, 1, 0, 0, -1, 1, -1, 1];
  const push = (p, k) => { fz[p] = k - KEY0; next[p] = heads[k]; heads[k] = p; };
  for (let p = 0; p < n; p++) if (sea[p]) dir[p] = 9;
  for (let p = 0; p < n; p++) {
    const x = p % nx, y = (p / nx) | 0;
    if (sea[p]) {
      let shore = false;
      for (let k = 0; k < 8 && !shore; k++) { const dx = DX[k]; if ((dx < 0 && x === 0) || (dx > 0 && x === nx - 1)) continue; const r = p + OFF[k]; if (r >= 0 && r < n && !sea[r]) shore = true; }
      if (shore) push(p, key(0));
    } else if (x === 0 || y === 0 || x === nx - 1 || y === ny - 1) { dir[p] = 10; push(p, key(z[p])); }
  }
  let cur = 0, count = 0;
  for (;;) {
    while (cur < NK && heads[cur] < 0) cur++;
    if (cur >= NK) break;
    const p = heads[cur];
    heads[cur] = next[p];
    order[count++] = p;
    const x = p % nx;
    for (let k = 0; k < 8; k++) {
      const dx = DX[k];
      if ((dx < 0 && x === 0) || (dx > 0 && x === nx - 1)) continue;
      const r = p + OFF[k];
      if (r < 0 || r >= n || dir[r]) continue;
      dir[r] = REV[k] + 1;
      push(r, Math.max(key(z[r]), cur));
    }
  }
  return { dir, fz, order, count, OFF };
}

/** Upstream area (km2) of every pixel; `extra` (optional) adds area flowing in at a pixel. */
function upstream(d, nx, ny, lat1, cell, mx0, my, extra = null) {
  const acc = new Float32Array(nx * ny);
  const rowKm2 = new Float32Array(ny);
  for (let y = 0; y < ny; y++) rowKm2[y] = (mx0 * Math.cos(((lat1 - (y + 0.5) * cell) * Math.PI) / 180) * my) / 1e6;
  for (let k = d.count - 1; k >= 0; k--) {
    const p = d.order[k];
    acc[p] += rowKm2[(p / nx) | 0] + (extra ? extra[p] : 0);
    const dd = d.dir[p];
    if (dd >= 1 && dd <= 8) acc[p + d.OFF[dd - 1]] += acc[p];
  }
  return acc;
}

/** Pixels that carry a river: upstream area ≥ minKm2, and either a big river (≥ 50,000 km2) or ground at
 *  least 0.3 m below the median of the 7 x 7 pixels around it - a channel the elevation shows - so the
 *  straight paths the drainage step draws across flat fields are not cut in as rivers. */
function riverLines(z, sea, acc, nx, ny, minKm2) {
  const line = new Uint8Array(nx * ny), win = new Float32Array(49);
  for (let p = 0; p < nx * ny; p++) {
    if (acc[p] < minKm2 || sea[p]) continue;
    if (acc[p] >= 50000) { line[p] = 1; continue; }
    const x = p % nx, y = (p / nx) | 0;
    let k = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= nx || yy >= ny) continue;
      const r = yy * nx + xx;
      if (!sea[r]) win[k++] = z[r];
    }
    const m = win.subarray(0, k).sort()[k >> 1];
    if (z[p] <= m - 0.3) line[p] = 1;
  }
  return line;
}

/** Cuts the river lines into the ground (z, m; changed in place): water surface = the filled drainage
 *  height (never rising downstream), bed one river depth below, width from the mean flow.
 *  onChannel(p, ws) is called for every channel pixel. */
function cutChannels(z, sea, d, acc, nx, ny, line, mx, onChannel) {
  const chan = new Uint8Array(nx * ny);
  for (let p = 0; p < nx * ny; p++) {
    if (!line[p]) continue;
    const q = Q_SPEC * acc[p], ws = d.fz[p] / 10, bed = ws - depth(q);
    const rad = Math.max(0, Math.floor((width(q) / mx - 1) / 2));
    const x = p % nx, y = (p / nx) | 0;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= nx || yy >= ny) continue;
      const r = yy * nx + xx;
      if (sea[r]) continue;
      if (bed < z[r]) z[r] = bed;
      chan[r] = 1;
      onChannel(r, ws);
    }
  }
  return chan;
}

// ---------------------------------------------------------------- PNG previews (for checking)
function png(file, w, h, rgb) {
  const crc = (buf) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = rgb[y * w * 3 + x]; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// quick check of the drainage steps on a made-up valley: TH_SELFTEST=1 node scripts/build-thailand.mjs
if (process.env.TH_SELFTEST) {
  const nx = 200, ny = 150, z = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) z[y * nx + x] = 2 + Math.abs(x - 100) * 0.05 + y * 0.02 + ((x * 7 + y * 13) % 5) * 0.03 - (x === 60 && y === 40 ? 3 : 0);
  for (let x = 0; x < nx; x++) z[x] = -1; // sea along the top
  const sea = seaMask(z, nx, ny), d = drainage(z, sea, nx, ny);
  const acc = upstream(d, nx, ny, 14, C90, MX0_TEST, MY);
  let land = 0, area = 0, toSea = 0;
  for (let p = 0; p < nx * ny; p++) if (!sea[p]) { land++; area += acc[p] && 0; }
  for (let p = 0; p < nx * ny; p++) { const dd = d.dir[p]; if (!sea[p] && dd >= 1 && dd <= 8 && sea[p + d.OFF[dd - 1]]) toSea += acc[p]; if (!sea[p] && dd === 10) toSea += acc[p]; }
  const total = (() => { let s = 0; for (let y = 1; y < ny; y++) s += (MX0_TEST * Math.cos(((14 - (y + 0.5) * C90) * Math.PI) / 180) * MY) / 1e6 * nx; return s; })();
  const before = Float32Array.from(z);
  let mono = 0, cut = 0;
  cutChannels(z, sea, d, acc, nx, ny, riverLines(z, sea, acc, nx, ny, 20), MX, () => { cut++; });
  for (let p = 0; p < nx * ny; p++) { const dd = d.dir[p]; if (acc[p] >= 20 && dd >= 1 && dd <= 8 && !sea[p + d.OFF[dd - 1]] && d.fz[p + d.OFF[dd - 1]] > d.fz[p]) mono++; }
  console.log({ land, ordered: d.count, drainedToSeaOrEdgeKm2: Math.round(toSea), landKm2: Math.round(total), channelPixels: cut, risingDownstream: mono, pitFilled: before[40 * nx + 60] < d.fz[40 * nx + 60] / 10 });
  process.exit(0);
}

// ---------------------------------------------------------------- 1. country ground, sea, drainage, rivers
const G90 = { lon0: B.lon0, lat1: B.lat1, nx: FX, ny: FY, cell: C90 };
const z90 = await mosaic(90, G90);
log(`90 m ground: ${FX} x ${FY}`);
const sea90 = seaMask(z90, FX, FY);
const lake90 = flatWater(z90, sea90, FX, FY, 30); // 30 pixels = ~0.25 km2
log(`lakes and reservoirs: ${Math.round(lake90.reduce((a, b) => a + b, 0) * MX * MY / 1e6)} km2`);
const d90 = drainage(z90, sea90, FX, FY);
log(`drainage: ${d90.count} pixels ordered`);
let acc90 = upstream(d90, FX, FY, B.lat1, C90, MX0, MY);
// the Mekong's water from beyond the map, added where it passes Chiang Saen
{
  const gx = Math.round((MEKONG.lon - B.lon0) / C90), gy = Math.round((B.lat1 - MEKONG.lat) / C90);
  let g = -1;
  for (let y = gy - 40; y <= gy + 40; y++) for (let x = gx - 40; x <= gx + 40; x++) { const p = y * FX + x; if (g < 0 || acc90[p] > acc90[g]) g = p; }
  const extra = Math.max(0, MEKONG.km2 - acc90[g]);
  log(`Mekong at Chiang Saen: ${Math.round(acc90[g])} km2 drain to it on the map; ${Math.round(extra)} km2 added from beyond`);
  for (let p = g; ; ) { acc90[p] += extra; const dd = d90.dir[p]; if (dd < 1 || dd > 8) break; p += d90.OFF[dd - 1]; }
  MEKONG.pixel = g; MEKONG.extraKm2 = extra;
}
const A_COUNTRY = MIN_Q_COUNTRY / Q_SPEC, A_PATCH = MIN_Q_PATCH / Q_SPEC, A_HAND = MIN_Q_HAND / Q_SPEC;

// where floods are common: land at most HAND_M above the large river it drains to (before the rivers are cut in)
const CELLKM2 = (MX * MY * CF * CF) / 1e6;
const prone = new Float32Array(CX * CY);
{
  const dl = new Float32Array(FX * FY).fill(NaN);
  const rowKm2 = (y) => (MX0 * Math.cos(((B.lat1 - (y + 0.5) * C90) * Math.PI) / 180) * MY) / 1e6;
  for (let k = 0; k < d90.count; k++) {
    const p = d90.order[k];
    if (acc90[p] >= A_HAND && !sea90[p]) { dl[p] = d90.fz[p] / 10; continue; }
    const dd = d90.dir[p];
    if (dd >= 1 && dd <= 8) dl[p] = dl[p + d90.OFF[dd - 1]];
  }
  for (let p = 0; p < FX * FY; p++) {
    if (sea90[p] || lake90[p] || Number.isNaN(dl[p]) || acc90[p] >= A_HAND) continue;
    const h = z90[p] - dl[p];
    if (h <= HAND_M) { const y = (p / FX) | 0, x = p % FX; prone[Math.floor(y / CF) * CX + Math.floor(x / CF)] += rowKm2(y); }
  }
}

// rivers cut into the 90 m ground; lowest river surface per country cell (for the start)
const minWs = new Float32Array(CX * CY).fill(Infinity);
const line90 = riverLines(z90, sea90, acc90, FX, FY, A_PATCH);
const lineCountry = new Uint8Array(FX * FY);
for (let p = 0; p < FX * FY; p++) if (line90[p] && acc90[p] >= A_COUNTRY) lineCountry[p] = 1;
log(`river lines: ${line90.reduce((a, b) => a + b, 0)} pixels from ${MIN_Q_PATCH} m3/s, ${lineCountry.reduce((a, b) => a + b, 0)} from ${MIN_Q_COUNTRY} m3/s`);
const chan90 = cutChannels(z90, sea90, d90, acc90, FX, FY, lineCountry, MX, (p, ws) => {
  const i = Math.floor(((p / FX) | 0) / CF) * CX + Math.floor((p % FX) / CF);
  if (ws < minWs[i]) minWs[i] = ws;
});
log(`rivers cut in: ${chan90.reduce((a, b) => a + b, 0)} pixels`);
// the model area: Thailand (Natural Earth) plus ~22 km; beyond it cells hold 0 m and take any outflow
const neFile = path.join(CACHE, 'ne_10m_admin_0_countries.geojson');
await download('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson', neFile);
const tha = JSON.parse(fs.readFileSync(neFile, 'utf8')).features.find((f) => f.properties.ADM0_A3 === 'THA');
const polys = tha.geometry.type === 'Polygon' ? [tha.geometry.coordinates] : tha.geometry.coordinates;
const inTha = new Uint8Array(CX * CY);
for (const poly of polys) rasterizeRings({ nx: CX, ny: CY, lon0: B.lon0, lat1: B.lat1, cell: CELL }, poly, inTha);
const active = new Uint8Array(CX * CY);
const DIL = 8;
for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) {
  if (!inTha[y * CX + x]) continue;
  for (let dy = -DIL; dy <= DIL; dy++) for (let dx = -DIL; dx <= DIL; dx++) {
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < CX && yy < CY && dx * dx + dy * dy <= DIL * DIL) active[yy * CX + xx] = 1;
  }
}

// rivers flowing into the model area (mean flow from their upstream area), and the Mekong from beyond the map
const cellIdx = (p) => Math.floor(((p / FX) | 0) / CF) * CX + Math.floor((p % FX) / CF);
const inflowAt = new Float64Array(CX * CY);
for (let p = 0; p < FX * FY; p++) {
  if (acc90[p] < A_COUNTRY || sea90[p]) continue;
  const dd = d90.dir[p];
  if (dd < 1 || dd > 8) continue;
  const i = cellIdx(p), j = cellIdx(p + d90.OFF[dd - 1]);
  if (!active[i] && active[j]) inflowAt[j] += Q_SPEC * acc90[p];
}
if (active[cellIdx(MEKONG.pixel)]) inflowAt[cellIdx(MEKONG.pixel)] += MEKONG.q * (MEKONG.extraKm2 / MEKONG.km2);
const lonOf = (i) => +(B.lon0 + ((i % CX) + 0.5) * CELL).toFixed(3), latOf = (i) => +(B.lat1 - (Math.floor(i / CX) + 0.5) * CELL).toFixed(3);
const inflows = [];
for (let i = 0; i < CX * CY; i++) if (inflowAt[i] > 0) inflows.push({ lon: lonOf(i), lat: latOf(i), q: Math.round(inflowAt[i]), mekong: i === cellIdx(MEKONG.pixel) || undefined });
log(`rivers flowing in: ${inflows.length}, ${Math.round(inflows.reduce((s, f) => s + f.q, 0))} m3/s on average`);

// ---------------------------------------------------------------- 2. country level
const minLand = new Float32Array(CX * CY).fill(Infinity);
for (let p = 0; p < FX * FY; p++) if (!sea90[p] && !chan90[p]) { const i = cellIdx(p); if (z90[p] < minLand[i]) minLand[i] = z90[p]; }
for (let p = 0; p < FX * FY; p++) z90[p] *= 100; // cm for the level builder
const fine = { nx: FX, ny: FY, z: z90, d: new Uint8Array(FX * FY), w: new Uint8Array(FX * FY), cf: new Uint8Array(FX * FY) };
for (let p = 0; p < FX * FY; p++) if (sea90[p]) fine.w[p] = W_SEA; else if (lake90[p]) fine.w[p] = W_POND;
const fm = { nx: FX, ny: FY, lon0: B.lon0, lat1: B.lat1, cell: C90, dx: MX, dy: MY };
const country = buildLevel(fine, fm, { name: 'country', factor: CF, fx0: 0, fy0: 0, nx: CX, ny: CY }, { crest: -100, sigma: Float32Array.of(1), M: 8, lanes: 10, coastWall: null });
const M = country.M, n = country.n;
for (let i = 0; i < n; i++) {
  if (active[i] || country.fixed[i]) continue;
  country.fixed[i] = 2; // beyond the model area
  const b = i * M;
  for (let k = 0; k < M; k++) { country.tEta[b + k] = country.zLow[i]; country.tVol[b + k] = 0; country.sEta[b + k] = NO_DATA; }
  country.top[i] = 1; country.zRef[i] = NO_DATA; country.sN[i] = 0; country.landArea[i] = 0;
}
log(`country level: ${CX} x ${CY} cells, ${active.reduce((a, b) => a + b, 0)} in the model area`);
const cellArea = country.dx * country.dy;
const startLevel = new Float32Array(n).fill(NaN), sources = new Float32Array(n);
for (let i = 0; i < n; i++) {
  if (country.fixed[i]) continue;
  if (Number.isFinite(minWs[i])) startLevel[i] = Math.min(minWs[i], minLand[i]);
  sources[i] = inflowAt[i] / cellArea;
}
const proneShare = new Uint8Array(n);
for (let i = 0; i < n; i++) proneShare[i] = country.fixed[i] ? 0 : Math.min(255, Math.round((prone[i] / CELLKM2) * 255));
log(`flood-prone land: ${Math.round(prone.reduce((a, b, i) => a + (country.fixed[i] ? 0 : b), 0))} km2`);

// ---------------------------------------------------------------- 3. patches where floods are common
// the 0.5° squares with the most flood-prone land, not overlapping, outside Bangkok's own model
const grid = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'sim', 'grid.json'), 'utf8')).fine;
const bkk = { lon0: grid.lon0, lon1: grid.lon0 + grid.nx * grid.cell, lat1: grid.lat1, lat0: grid.lat1 - grid.ny * grid.cell };
const sat = new Float64Array((CX + 1) * (CY + 1));
for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) sat[(y + 1) * (CX + 1) + x + 1] = (country.fixed[y * CX + x] ? 0 : prone[y * CX + x]) + sat[y * (CX + 1) + x + 1] + sat[(y + 1) * (CX + 1) + x] - sat[y * (CX + 1) + x];
const winSum = (x, y) => sat[(y + PATCH) * (CX + 1) + x + PATCH] - sat[y * (CX + 1) + x + PATCH] - sat[(y + PATCH) * (CX + 1) + x] + sat[y * (CX + 1) + x];
const taken = new Uint8Array(n), patches = [];
function bestWindow(inRegion, minKm2 = MIN_PATCH_KM2) {
  let best = null;
  for (let y = 0; y + PATCH <= CY; y += 2) for (let x = 0; x + PATCH <= CX; x += 2) {
    const clon = B.lon0 + (x + PATCH / 2) * CELL, clat = B.lat1 - (y + PATCH / 2) * CELL;
    if (clon > bkk.lon0 && clon < bkk.lon1 && clat > bkk.lat0 && clat < bkk.lat1) continue;
    if (!inTha[(y + PATCH / 2) * CX + x + PATCH / 2]) continue;
    if (inRegion && region(clon, clat) !== inRegion) continue;
    let clash = false;
    for (let yy = y; yy < y + PATCH && !clash; yy++) for (let xx = x; xx < x + PATCH; xx++) if (taken[yy * CX + xx]) { clash = true; break; }
    if (clash) continue;
    const sum = winSum(x, y);
    if (!best || sum > best.s) best = { x, y, s: sum };
  }
  if (!best || best.s < minKm2) return false;
  for (let yy = best.y; yy < best.y + PATCH; yy++) for (let xx = best.x; xx < best.x + PATCH; xx++) taken[yy * CX + xx] = 1;
  const clon = B.lon0 + (best.x + PATCH / 2) * CELL, clat = B.lat1 - (best.y + PATCH / 2) * CELL;
  patches.push({ cx: best.x, cy: best.y, proneKm2: Math.round(best.s), region: region(clon, clat) });
  return true;
}
while (patches.length < N_TOP && bestWindow(null));
// every region gets its most flood-prone square too, if it has at least 150 km2 of such land
for (const r of ['north', 'northeast', 'east', 'south', 'central']) if (!patches.some((p) => p.region === r)) bestWindow(r, 150);
log(`patches: ${patches.map((p) => `${p.cx},${p.cy} ${p.proneKm2} km2`).join('; ')}`);

// preview (docs/thailand-model.png): ground shade, model area, flood-prone land, rivers, fine areas
{
  const s = 8, w = Math.floor(FX / s), h = Math.floor(FY / s), rgb = new Uint8Array(w * h * 3);
  const riv = new Uint8Array(w * h);
  for (let p = 0; p < FX * FY; p++) if (chan90[p]) { const x = Math.floor((p % FX) / s), y = Math.floor(((p / FX) | 0) / s); if (x < w && y < h) riv[y * w + x] = 1; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * s * FX + x * s, o = (y * w + x) * 3, i = Math.floor((y * s) / CF) * CX + Math.floor((x * s) / CF);
    if (sea90[p]) { rgb.set([170, 200, 230], o); continue; }
    if (riv[y * w + x]) { rgb.set([20, 60, 200], o); continue; }
    const v = Math.max(0, Math.min(1, Math.log1p(Math.max(0, z90[p] / 100)) / Math.log1p(1500)));
    let c = [Math.round(120 + 120 * v), Math.round(170 + 60 * v), Math.round(110 + 120 * v)];
    if (!active[i]) c = c.map((u) => Math.round(u * 0.55));
    if (proneShare[i] > 40) c = [Math.round(c[0] * 0.5 + 255 * 0.5 * (proneShare[i] / 255)), Math.round(c[1] * 0.6), Math.round(c[2] * 0.6)];
    rgb.set(c, o);
  }
  const k = CF / s;
  for (const pt of patches) for (let j = 0; j < PATCH * k; j++) for (const [xx, yy] of [[pt.cx * k + j, pt.cy * k], [pt.cx * k + j, (pt.cy + PATCH) * k - 1], [pt.cx * k, pt.cy * k + j], [(pt.cx + PATCH) * k - 1, pt.cy * k + j]]) if (xx < w && yy < h) rgb.set([200, 120, 0], (yy * w + xx) * 3);
  fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
  png(path.join(ROOT, 'docs', 'thailand-model.png'), w, h, rgb);
}

// names (OpenStreetMap Nominatim, province level)
async function placeName(lat, lon) {
  const out = {};
  for (const lang of ['en', 'th']) {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=8&accept-language=${lang}`, { headers: { 'User-Agent': 'bangkok-flood-simulator data build (github.com/msurirak/GIS---applipcation)' } });
      const j = await r.json();
      out[lang] = j.address?.province || j.address?.state || j.name || null;
    } catch { out[lang] = null; }
    await new Promise((r) => setTimeout(r, 1100));
  }
  return out;
}

// ---------------------------------------------------------------- 4. patches on 30 m ground
const patchMeta = [];
for (let k = 0; k < patches.length; k++) {
  const pt = patches[k];
  const lon0 = B.lon0 + pt.cx * CELL, lat1 = B.lat1 - pt.cy * CELL, size = PATCH * CELL;
  const px = Math.round(size / C30);
  const g = { lon0, lat1, nx: px, ny: px, cell: C30 };
  const z = await mosaic(30, g);
  const dsm30 = osm ? z.slice() : null; // the elevation before rivers are cut in (road heights are read from it)
  const sea = seaMask(z, px, px);
  const lake = flatWater(z, sea, px, px, 200); // ~0.18 km2
  const mx = (MX / 3) * Math.cos(((lat1 - size / 2) * Math.PI) / 180) / Math.cos((LATM * Math.PI) / 180), my = MY / 3;
  // rivers: the 90 m river lines drawn onto the 30 m ground (centre to centre of each 90 m pixel and the
  // one it drains to), so the fine area has the same rivers, sizes and water surfaces as the country
  const X0 = pt.cx * CF, Y0 = pt.cy * CF, W90 = PATCH * CF;
  const ws = new Float32Array(px * px).fill(NaN), chan = new Uint8Array(px * px);
  let maxKm2 = 0;
  for (let y = Y0 - 1; y <= Y0 + W90; y++) for (let x = X0 - 1; x <= X0 + W90; x++) {
    if (x < 0 || y < 0 || x >= FX || y >= FY) continue;
    const P = y * FX + x;
    if (!line90[P]) continue;
    if (x >= X0 && y >= Y0 && x < X0 + W90 && y < Y0 + W90) maxKm2 = Math.max(maxKm2, acc90[P]);
    const q = Q_SPEC * acc90[P], wsP = d90.fz[P] / 10, bed = wsP - depth(q), rad = Math.max(0, Math.floor((width(q) / mx - 1) / 2));
    const cx = (x - X0) * 3 + 1, cy = (y - Y0) * 3 + 1;
    let tx = cx, ty = cy;
    const dd = d90.dir[P];
    if (dd >= 1 && dd <= 8) { const D = P + d90.OFF[dd - 1]; tx = ((D % FX) - X0) * 3 + 1; ty = (((D / FX) | 0) - Y0) * 3 + 1; }
    for (let st = 0; st <= 3; st++) {
      const ix = Math.round(cx + ((tx - cx) * st) / 3), iy = Math.round(cy + ((ty - cy) * st) / 3);
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        const xx = ix + dx, yy = iy + dy;
        if (xx < 0 || yy < 0 || xx >= px || yy >= px) continue;
        const r = yy * px + xx;
        if (sea[r]) continue;
        if (bed < z[r]) z[r] = bed;
        ws[r] = chan[r] ? Math.min(ws[r], wsP) : wsP;
        chan[r] = 1;
      }
    }
  }
  const zc = new Int32Array(px * px), w = new Uint8Array(px * px);
  let zmin = Infinity, zmax = -Infinity;
  for (let p = 0; p < px * px; p++) { zc[p] = Math.round(z[p] * 100); if (sea[p]) w[p] = W_SEA; else if (lake[p] && !chan[p]) w[p] = W_POND; zmin = Math.min(zmin, zc[p]); zmax = Math.max(zmax, zc[p]); }
  const scale = Math.max(1, Math.ceil((zmax - zmin) / 65000)), z0 = Math.round((zmax + zmin) / 2);
  // start levels per 180 m cell: rivers at their usual level
  const nc = px / PATCH_F, start = new Float32Array(nc * nc).fill(NaN);
  const mws = new Float32Array(nc * nc).fill(Infinity), mland = new Float32Array(nc * nc).fill(Infinity);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const p = y * px + x, i = Math.floor(y / PATCH_F) * nc + Math.floor(x / PATCH_F);
    if (sea[p]) continue;
    if (chan[p]) mws[i] = Math.min(mws[i], ws[p]); else mland[i] = Math.min(mland[i], z[p]);
  }
  for (let i = 0; i < nc * nc; i++) if (Number.isFinite(mws[i])) start[i] = Math.min(mws[i], mland[i]);
  const name = await placeName(lat1 - size / 2, lon0 + size / 2);
  const id = `p${k + 1}`;
  // roads: every class, heights from the 30 m elevation against the open ground around them (15th percentile
  // in 270 m, as Bangkok's model ground); never raised within 90 m of a river, lake or the sea (bridges)
  let roadsBytes = 0;
  if (osm) {
    const near = dilate((p) => chan[p] || sea[p] || lake[p], px, px, 3);
    const rs = await roadsIn(osm, { lon0, lon1: lon0 + size, lat1, lat0: lat1 - size }, `patch-${id}`);
    const res = roadsOnGrid(rs, g, { dsm: dsm30, ground: (p) => lowGround(dsm30, g, p, 4), win: 4, maxMeasured: MEASURED_CLASSES, noRaise: (p) => near[p] === 1 });
    const rb = zlib.gzipSync(packRoads(splitWays(res.ways, 24), g, { name: id, osmDate: osm.date, built: new Date().toISOString().slice(0, 10) }), { level: 9 });
    fs.writeFileSync(path.join(OUT, `roads-${id}.bin`), rb);
    roadsBytes = rb.length;
    roadLines.push(...roadLog(`fine area ${id} roads`, osm.date, res, [`  roads-${id}.bin ${(rb.length / 1e6).toFixed(2)} MB`]));
    log(roadLines.slice(-10).join('\n'));
  }
  const meta = { id, name, lon0, lat1, cell: C30, nx: px, ny: px, dx: mx, dy: my, factor: PATCH_F, cx0: pt.cx, cy0: pt.cy, size: PATCH };
  const pack = encodePack(meta, [
    { name: 'z', type: 'z16', n: px * px, run: px, scale, z0, data: zc },
    { name: 'w', type: 'u8', n: px * px, data: w },
    { name: 'start', type: 'f32', n: nc * nc, data: start },
  ]);
  const gz = zlib.gzipSync(pack, { level: 9 });
  fs.writeFileSync(path.join(OUT, `patch-${id}.bin`), gz);
  patchMeta.push({ id, name, region: pt.region, lon0: +lon0.toFixed(4), lat1: +lat1.toFixed(4), size, cx0: pt.cx, cy0: pt.cy, cells: nc * nc, proneKm2: pt.proneKm2, bytes: gz.length, biggestRiverKm2: Math.round(maxKm2), roadsBytes });
  log(`patch ${id} ${name.en} / ${name.th}: ${(gz.length / 1e6).toFixed(1)} MB; biggest river ${Math.round(maxKm2)} km2, ${chan.reduce((a, b) => a + b, 0)} river pixels`);
}

// ---------------------------------------------------------------- 4b. country roads
// Motorway to secondary roads on the 90 m grid. Heights (motorway, trunk, primary only, at least 0.5 m: a
// 90 m pixel only shows wide embankments) against the open ground around them (15th percentile in 450 m).
// Raised roads become weirs on the 2.8 km cell faces; the changed lane sills are stored apart, so the
// app can run with or without them.
const roadSill = { x: new Int32Array(0), xv: new Float32Array(0), y: new Int32Array(0), yv: new Float32Array(0) };
let countryRoads = null;
if (osm) {
  const G = { lon0: B.lon0, lat1: B.lat1, cell: C90, nx: FX, ny: FY };
  const near = dilate((p) => chan90[p] || sea90[p] || lake90[p], FX, FY, 2);
  const rs = await roadsIn(osm, { lon0: B.lon0, lon1: B.lon1, lat0: B.lat0, lat1: B.lat1 }, 'country', 3);
  const res = roadsOnGrid(rs, G, { dsm: z90, scale: 0.01, ground: (p) => lowGround(z90, G, p, 2, 0.01), win: 2, maxMeasured: 2, minRaise: 0.5, noRaise: (p) => near[p] === 1 });
  // keep roads in Thailand's cells
  const ways = res.ways.filter((w) => w.pix.some((p) => inTha[cellIdx(p)]));
  // weirs: raised samples of open roads in the model area
  let total = 0;
  for (const w of ways) total += w.pix.length;
  const lines = { pix: new Int32Array(total), z: new Int32Array(total), raised: new Uint8Array(total), wayOff: new Int32Array(ways.length), wayLen: new Int32Array(ways.length) };
  let o = 0, raised = 0;
  ways.forEach((w, i) => {
    lines.wayOff[i] = o; lines.wayLen[i] = w.pix.length;
    const open = !w.r.bridge && !w.r.tunnel;
    for (let k = 0; k < w.pix.length; k++, o++) {
      lines.pix[o] = w.pix[k]; lines.z[o] = w.z[k];
      const c = cellIdx(w.pix[k]);
      if (open && w.up[k] > 0 && active[c] && !country.fixed[c]) { lines.raised[o] = 1; raised++; }
    }
  });
  const w2 = fine.w.slice();
  for (let p = 0; p < FX * FY; p++) if (chan90[p]) w2[p] |= W_RIVER;
  const sx = country.sillX.slice(), sy = country.sillY.slice();
  const faces = roadWeirs(lines, { name: 'country', factor: CF, fx0: 0, fy0: 0, nx: CX, ny: CY }, { nx: FX, ny: FY, w: w2 }, sx, sy, country.L);
  const diff = (a, b) => { const idx = [], val = []; for (let q = 0; q < a.length; q++) if (b[q] !== a[q]) { idx.push(q); val.push(b[q]); } return [Int32Array.from(idx), Float32Array.from(val)]; };
  [roadSill.x, roadSill.xv] = diff(country.sillX, sx);
  [roadSill.y, roadSill.yv] = diff(country.sillY, sy);
  const rb = zlib.gzipSync(packRoads(splitWays(ways, 16), G, { name: 'country', osmDate: osm.date, built: new Date().toISOString().slice(0, 10) }), { level: 9 });
  fs.writeFileSync(path.join(OUT, 'roads-country.bin'), rb);
  countryRoads = { osmDate: osm.date, bytes: rb.length, km: Math.round((total * MY) / 1000), raisedPixels: raised, weirFaces: faces, lanesRaised: roadSill.x.length + roadSill.y.length };
  roadLines.push(...roadLog('country roads (motorway to secondary)', osm.date, res, [
    `  in Thailand: ${ways.length} pieces, ~${countryRoads.km} km; raised pixels used as weirs: ${raised}; ${faces} cell faces, ${countryRoads.lanesRaised} lane sills raised`,
    `  roads-country.bin ${(rb.length / 1e6).toFixed(2)} MB`,
  ]));
  log(roadLines.slice(-12).join('\n'));
  fs.writeFileSync(path.join(OUT, 'roads-log.txt'), roadLines.join('\n') + '\n');
}

// ---------------------------------------------------------------- 5. write the country pack and index
const nFx = (CX + 1) * CY * country.L, nFy = CX * (CY + 1) * country.L;
const pack = encodePack({ name: 'country', lon0: B.lon0, lat1: B.lat1, cell: CELL, nx: CX, ny: CY, dx: country.dx, dy: country.dy, M, L: country.L, factor: CF }, [
  { name: 'fixed', type: 'u8', n, data: country.fixed },
  { name: 'zLow', type: 'dm16', n, data: country.zLow },
  { name: 'tEta', type: 'dm16', n: n * M, run: M, data: country.tEta },
  { name: 'tVol', type: 'f32', n: n * M, data: country.tVol },
  { name: 'top', type: 'f32', n, data: country.top },
  { name: 'sN', type: 'u16', n, data: country.sN },
  { name: 'sEta', type: 'dm16', n: n * M, run: M, data: country.sEta },
  { name: 'zRef', type: 'dm16', n, data: country.zRef },
  { name: 'landArea', type: 'f32', n, data: country.landArea },
  { name: 'sillX', type: 'dm16', n: nFx, run: country.L, data: country.sillX },
  { name: 'sillY', type: 'dm16', n: nFy, run: country.L, data: country.sillY },
  { name: 'start', type: 'f32', n, data: startLevel },
  { name: 'sources', type: 'f32', n, data: sources },
  { name: 'prone', type: 'u8', n, data: proneShare },
  { name: 'thai', type: 'u8', n, data: inTha },
  // lane sills raised by roads (applied when roads are on)
  { name: 'roadLaneX', type: 'i32', n: roadSill.x.length, data: roadSill.x },
  { name: 'roadSillX', type: 'f32', n: roadSill.xv.length, data: roadSill.xv },
  { name: 'roadLaneY', type: 'i32', n: roadSill.y.length, data: roadSill.y },
  { name: 'roadSillY', type: 'f32', n: roadSill.yv.length, data: roadSill.yv },
]);
const gz = zlib.gzipSync(pack, { level: 9 });
fs.writeFileSync(path.join(OUT, 'country.bin'), gz);
log(`country.bin ${(gz.length / 1e6).toFixed(1)} MB`);
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({
  built: new Date().toISOString().slice(0, 10),
  grid: { lon0: B.lon0, lat1: B.lat1, cell: CELL, nx: CX, ny: CY, dx: Math.round(country.dx), dy: Math.round(country.dy) },
  patches: patchMeta,
  roads: countryRoads,
  inflows,
  settings: {
    rivers: `drainage from the elevation (priority-flood); rivers cut in from ${MIN_Q_COUNTRY} m3/s (country) and ${MIN_Q_PATCH} m3/s (patches) mean flow`,
    meanFlow: `${Q_SPEC} m3/s per km2 upstream (~437 mm a year: Thailand's internal renewable water, AQUASTAT)`,
    mekong: `GRDC 2969010 Chiang Saen: ${MEKONG.km2} km2, mean ${MEKONG.q} m3/s`,
    floodProne: `≤ ${HAND_M} m above the river (≥ ${MIN_Q_HAND} m3/s) the land drains to`,
    riverSize: 'width 7.2 Q^0.5, depth 0.27 Q^0.39 (Andreadis et al. 2013)',
    modelArea: 'Thailand (Natural Earth) plus ~22 km',
  },
  sources: [
    { name: 'Copernicus DEM GLO-90 and GLO-30', by: 'ESA / European Union, Copernicus programme; produced using Copernicus WorldDEM data (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018)', url: 'https://registry.opendata.aws/copernicus-dem/' },
    { name: 'Mekong mean flow at Chiang Saen (station 2969010)', by: 'Global Runoff Data Centre (GRDC)', url: 'https://www.compositerunoff.sr.unh.edu/html/Polygons/P2969010.html' },
    { name: 'Renewable water resources of Thailand', by: 'FAO AQUASTAT', url: 'https://www.fao.org/aquastat/' },
    { name: 'Natural Earth admin-0 countries (Thailand outline)', by: 'Natural Earth (public domain)', url: 'https://www.naturalearthdata.com/' },
    { name: 'Patch names', by: '© OpenStreetMap contributors (Nominatim)', url: 'https://nominatim.openstreetmap.org/' },
    ...(countryRoads ? [{ name: `Roads (extract of ${countryRoads.osmDate})`, by: '© OpenStreetMap contributors (ODbL), Geofabrik extract', url: 'https://download.geofabrik.de/asia/thailand.html' }] : []),
  ],
}, null, 1));
log('done');
