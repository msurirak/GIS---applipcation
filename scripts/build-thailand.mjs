// Builds the whole-Thailand flood model (public/sim/th/):
//  - country.bin: the country at 0.025° (~2.8 km) cells, each with a fill table and face heights from the
//    90 m Copernicus GLO-90 elevation, rivers cut in along HydroRIVERS, the sea held at 0 m
//  - patch-<id>.bin: 30 m ground (Copernicus GLO-30, rivers cut in) for the areas where floods are most
//    common; the app turns each into 180 m cells when it is used
//  - index.json: grid, patches, rivers flowing in from beyond the map, sources
// Where floods are common: share of land within 2 m above a nearby large river (a HAND-style estimate
// from the elevation data). Downloads are cached (TH_CACHE, default data/th).
// Usage: node scripts/build-thailand.mjs   (needs the "shapefile" package and unzip; ~6 GB of memory)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fromFile } from 'geotiff';
import { buildLevel, NO_DATA } from '../src/sim/level.ts';
import { W_SEA } from '../src/sim/terrain.ts';
import { rasterizeRings } from '../src/sim/engine.ts';
import { encodePack } from '../src/sim/pack.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'sim', 'th');
const CACHE = path.resolve(process.env.TH_CACHE || path.join(ROOT, 'data', 'th'));
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(CACHE, { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...a);

// ---------------------------------------------------------------- grid
const B = { lon0: 97.3, lat1: 20.5, lon1: 105.7, lat0: 5.6 };
const C90 = 1 / 1200, C30 = 1 / 3600;
const FX = Math.round((B.lon1 - B.lon0) / C90), FY = Math.round((B.lat1 - B.lat0) / C90); // 90 m pixels
const CF = 30, CX = FX / CF, CY = FY / CF; // country cells (0.025°)
const CELL = CF * C90;
const LATM = (B.lat0 + B.lat1) / 2;
const MY = 111320 * C90, MX = MY * Math.cos((LATM * Math.PI) / 180); // metres per 90 m pixel
const PATCH = 20; // country cells per patch side (0.5°)
const PATCH_F = 6; // 30 m pixels per patch cell (180 m)
const MIN_Q_COUNTRY = 50, MIN_Q_PATCH = 10, MIN_Q_HAND = 50; // m3/s mean flow of rivers that are cut in
const HAND_M = 2, HAND_R = 160; // flood-prone: at most 2 m above a large river within 160 pixels (~15 km)
const N_PATCH = 8, MIN_PATCH_KM2 = 300;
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

// ---------------------------------------------------------------- rivers (HydroRIVERS v1.0, Asia)
async function rivers() {
  const zip = path.join(CACHE, 'HydroRIVERS_v10_as_shp.zip');
  await download('https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_as_shp.zip', zip);
  const dir = path.join(CACHE, 'hydrorivers');
  if (!fs.existsSync(dir)) { fs.mkdirSync(dir); execFileSync('unzip', ['-q', '-o', zip, '-d', dir]); }
  const find = (d, ext) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { const r = find(p, ext); if (r) return r; } else if (e.name.endsWith(ext)) return p; } return null; };
  const shp = find(dir, '.shp'), dbf = find(dir, '.dbf');
  const mod = await import('shapefile');
  const src = await (mod.default ?? mod).open(shp, dbf);
  const out = [];
  for (let r = await src.read(); !r.done; r = await src.read()) {
    const p = r.value.properties;
    if (p.DIS_AV_CMS < MIN_Q_PATCH) continue;
    const c = r.value.geometry.coordinates;
    if (!c.some(([lo, la]) => lo >= B.lon0 - 0.1 && lo <= B.lon1 + 0.1 && la >= B.lat0 - 0.1 && la <= B.lat1 + 0.1)) continue;
    out.push({ id: p.HYRIV_ID, next: p.NEXT_DOWN, dn: p.DIST_DN_KM, q: p.DIS_AV_CMS, c });
  }
  out.sort((a, b) => b.dn - a.dn); // upstream first
  return out;
}

/** Cuts the rivers into a height grid (z, m; changed in place). Returns the channel mask and the river's
 *  water surface on channel pixels. The water surface follows the ground along the river (a running median
 *  of 7 samples), never rising downstream; the bed is one river depth below it. */
function cutRivers(g, z, sea, reaches, minQ, mx) {
  const n = g.nx * g.ny, chan = new Uint8Array(n), ws = new Float32Array(n).fill(NaN);
  const capIn = new Map();
  const lat0 = g.lat1 - g.ny * g.cell, lon1 = g.lon0 + g.nx * g.cell;
  const near = (lo, la) => lo >= g.lon0 - 0.05 && lo <= lon1 + 0.05 && la >= lat0 - 0.05 && la <= g.lat1 + 0.05;
  for (const r of reaches) {
    if (r.q < minQ || !r.c.some(([lo, la]) => near(lo, la))) continue;
    const samples = [];
    for (let k = 0; k + 1 < r.c.length; k++) {
      const [ax, ay] = r.c[k], [bx, by] = r.c[k + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (g.cell / 3)));
      for (let s = 0; s < steps; s++) {
        const lo = ax + ((bx - ax) * s) / steps, la = ay + ((by - ay) * s) / steps;
        if (lo < g.lon0 || lo >= lon1 || la <= lat0 || la > g.lat1) { samples.push(-1); continue; }
        const p = Math.floor((g.lat1 - la) / g.cell) * g.nx + Math.floor((lo - g.lon0) / g.cell);
        if (samples.length && samples[samples.length - 1] === p) continue;
        samples.push(p);
      }
    }
    const zs = samples.map((p) => (p < 0 || sea[p] ? NaN : chan[p] ? ws[p] : z[p]));
    let cap = capIn.get(r.id) ?? Infinity;
    const W = width(r.q), D = depth(r.q), rad = Math.max(0, Math.floor((W / mx - 1) / 2));
    for (let k = 0; k < samples.length; k++) {
      const p = samples[k];
      if (p < 0) continue;
      if (sea[p]) { cap = Math.min(cap, 0); continue; }
      const win = [];
      for (let j = Math.max(0, k - 3); j <= Math.min(samples.length - 1, k + 3); j++) if (!Number.isNaN(zs[j])) win.push(zs[j]);
      win.sort((a, b) => a - b);
      const med = win.length ? win[win.length >> 1] : z[p];
      cap = Math.min(cap, med);
      const bed = cap - D;
      const x = p % g.nx, y = (p / g.nx) | 0;
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= g.nx || yy >= g.ny) continue;
        const q = yy * g.nx + xx;
        if (sea[q]) continue;
        if (!chan[q] || bed < z[q]) z[q] = Math.min(z[q], bed);
        ws[q] = chan[q] ? Math.min(ws[q], cap) : cap;
        chan[q] = 1;
      }
    }
    if (r.next) capIn.set(r.next, Math.min(capIn.get(r.next) ?? Infinity, cap));
  }
  return { chan, ws };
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

// ---------------------------------------------------------------- 1. country ground, sea, rivers
const reaches = await rivers();
log(`rivers: ${reaches.length} reaches with ≥ ${MIN_Q_PATCH} m3/s in the area`);
const G90 = { lon0: B.lon0, lat1: B.lat1, nx: FX, ny: FY, cell: C90 };
const z90 = await mosaic(90, G90);
log(`90 m ground: ${FX} x ${FY}`);
const sea90 = seaMask(z90, FX, FY);
const { chan: chan90, ws: ws90 } = cutRivers(G90, z90, sea90, reaches, MIN_Q_COUNTRY, MX);
log('rivers cut into the 90 m ground');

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

// ---------------------------------------------------------------- 2. country level
const fine = { nx: FX, ny: FY, z: new Float32Array(FX * FY), d: new Uint8Array(FX * FY), w: new Uint8Array(FX * FY), cf: new Uint8Array(FX * FY) };
for (let p = 0; p < FX * FY; p++) { fine.z[p] = z90[p] * 100; if (sea90[p]) fine.w[p] = W_SEA; }
const fm = { nx: FX, ny: FY, lon0: B.lon0, lat1: B.lat1, cell: C90, dx: MX, dy: MY };
const country = buildLevel(fine, fm, { name: 'country', factor: CF, fx0: 0, fy0: 0, nx: CX, ny: CY }, { crest: -100, sigma: Float32Array.of(1), M: 8, lanes: 10, coastWall: null });
fine.z = null;
const M = country.M, n = country.n;
for (let i = 0; i < n; i++) {
  if (active[i] || country.fixed[i]) continue;
  country.fixed[i] = 2; // beyond the model area
  const b = i * M;
  for (let k = 0; k < M; k++) { country.tEta[b + k] = country.zLow[i]; country.tVol[b + k] = 0; country.sEta[b + k] = NO_DATA; }
  country.top[i] = 1; country.zRef[i] = NO_DATA; country.sN[i] = 0; country.landArea[i] = 0;
}
log(`country level: ${CX} x ${CY} cells, ${active.reduce((a, b) => a + b, 0)} in the model area`);

// rivers at their usual level at the start; rivers flowing in from beyond the model area
const startLevel = new Float32Array(n).fill(NaN);
const minWs = new Float32Array(n).fill(Infinity), minLand = new Float32Array(n).fill(Infinity);
for (let y = 0; y < FY; y++) for (let x = 0; x < FX; x++) {
  const p = y * FX + x, i = Math.floor(y / CF) * CX + Math.floor(x / CF);
  if (sea90[p]) continue;
  if (chan90[p]) minWs[i] = Math.min(minWs[i], ws90[p]); else minLand[i] = Math.min(minLand[i], z90[p]);
}
for (let i = 0; i < n; i++) if (!country.fixed[i] && Number.isFinite(minWs[i])) startLevel[i] = Math.min(minWs[i], minLand[i]);
const cellArea = country.dx * country.dy;
const sources = new Float32Array(n), inflows = [];
for (const r of reaches) {
  if (r.q < MIN_Q_COUNTRY) continue;
  let wasIn = null;
  for (const [lo, la] of r.c) {
    const cx = Math.floor((lo - B.lon0) / CELL), cy = Math.floor((B.lat1 - la) / CELL);
    const i = cx >= 0 && cy >= 0 && cx < CX && cy < CY ? cy * CX + cx : -1;
    const inside = i >= 0 && !country.fixed[i];
    if (inside && wasIn === false) { sources[i] += r.q / cellArea; inflows.push({ lon: +lo.toFixed(4), lat: +la.toFixed(4), q: Math.round(r.q) }); }
    wasIn = inside;
  }
}
log(`rivers flowing in: ${inflows.length} (${inflows.reduce((s, f) => s + f.q, 0)} m3/s on average)`);

// ---------------------------------------------------------------- 3. where floods are common
// nearest large river (by distance on the 90 m grid) and its water surface, for every land pixel
const near = new Float32Array(FX * FY).fill(NaN);
let front = [];
for (let p = 0; p < FX * FY; p++) if (chan90[p] && !sea90[p]) { near[p] = ws90[p]; front.push(p); }
for (let step = 0; step < HAND_R && front.length; step++) {
  const next = [];
  for (const p of front) {
    const x = p % FX;
    for (const r of [x > 0 ? p - 1 : -1, x < FX - 1 ? p + 1 : -1, p - FX, p + FX]) {
      if (r < 0 || r >= FX * FY || !Number.isNaN(near[r]) || sea90[r]) continue;
      near[r] = near[p]; next.push(r);
    }
  }
  front = next;
}
const prone = new Float32Array(n); // km2 of flood-prone land per country cell
const pixKm2 = (MX * MY) / 1e6;
for (let y = 0; y < FY; y++) for (let x = 0; x < FX; x++) {
  const p = y * FX + x;
  if (sea90[p] || chan90[p] || Number.isNaN(near[p])) continue;
  const h = z90[p] - near[p];
  if (h <= HAND_M && h >= -5) prone[Math.floor(y / CF) * CX + Math.floor(x / CF)] += pixKm2;
}
const proneShare = new Uint8Array(n);
for (let i = 0; i < n; i++) proneShare[i] = country.fixed[i] ? 0 : Math.min(255, Math.round((prone[i] / (cellArea / 1e6)) * 255));
log(`flood-prone land: ${Math.round(prone.reduce((a, b, i) => a + (country.fixed[i] ? 0 : b), 0))} km2`);

// patches: the 0.5° squares with the most flood-prone land, not overlapping, outside Bangkok's own model
const grid = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'sim', 'grid.json'), 'utf8')).fine;
const bkk = { lon0: grid.lon0, lon1: grid.lon0 + grid.nx * grid.cell, lat1: grid.lat1, lat0: grid.lat1 - grid.ny * grid.cell };
const sat = new Float64Array((CX + 1) * (CY + 1));
for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) sat[(y + 1) * (CX + 1) + x + 1] = (country.fixed[y * CX + x] ? 0 : prone[y * CX + x]) + sat[y * (CX + 1) + x + 1] + sat[(y + 1) * (CX + 1) + x] - sat[y * (CX + 1) + x];
const winSum = (x, y) => sat[(y + PATCH) * (CX + 1) + x + PATCH] - sat[y * (CX + 1) + x + PATCH] - sat[(y + PATCH) * (CX + 1) + x] + sat[y * (CX + 1) + x];
const taken = new Uint8Array(n), patches = [];
while (patches.length < N_PATCH) {
  let best = null;
  for (let y = 0; y + PATCH <= CY; y += 2) for (let x = 0; x + PATCH <= CX; x += 2) {
    const clon = B.lon0 + (x + PATCH / 2) * CELL, clat = B.lat1 - (y + PATCH / 2) * CELL;
    if (clon > bkk.lon0 && clon < bkk.lon1 && clat > bkk.lat0 && clat < bkk.lat1) continue;
    let clash = false;
    for (let yy = y; yy < y + PATCH && !clash; yy++) for (let xx = x; xx < x + PATCH; xx++) if (taken[yy * CX + xx]) { clash = true; break; }
    if (clash) continue;
    const s = winSum(x, y);
    if (!best || s > best.s) best = { x, y, s };
  }
  if (!best || best.s < MIN_PATCH_KM2) break;
  for (let yy = best.y; yy < best.y + PATCH; yy++) for (let xx = best.x; xx < best.x + PATCH; xx++) taken[yy * CX + xx] = 1;
  patches.push({ cx: best.x, cy: best.y, proneKm2: Math.round(best.s) });
}
log(`patches: ${patches.map((p) => `${p.cx},${p.cy} ${p.proneKm2} km2`).join('; ')}`);

// preview: ground shade, model area, flood-prone land, rivers, patches
{
  const s = 4, w = Math.floor(FX / s), h = Math.floor(FY / s), rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * s * FX + x * s, o = (y * w + x) * 3, i = Math.floor((y * s) / CF) * CX + Math.floor((x * s) / CF);
    if (sea90[p]) { rgb.set([170, 200, 230], o); continue; }
    if (chan90[p]) { rgb.set([20, 60, 200], o); continue; }
    const v = Math.max(0, Math.min(1, Math.log1p(Math.max(0, z90[p])) / Math.log1p(1500)));
    let c = [Math.round(120 + 120 * v), Math.round(170 + 60 * v), Math.round(110 + 120 * v)];
    if (!active[i]) c = c.map((u) => Math.round(u * 0.55));
    if (proneShare[i] > 40) c = [Math.round(c[0] * 0.5 + 255 * 0.5 * (proneShare[i] / 255)), Math.round(c[1] * 0.6), Math.round(c[2] * 0.6)];
    rgb.set(c, o);
  }
  for (const pt of patches) for (let k = 0; k < PATCH * CF / s; k++) for (const [xx, yy] of [[pt.cx * CF / s + k, pt.cy * CF / s], [pt.cx * CF / s + k, (pt.cy + PATCH) * CF / s - 1], [pt.cx * CF / s, pt.cy * CF / s + k], [(pt.cx + PATCH) * CF / s - 1, pt.cy * CF / s + k]]) if (xx < w && yy < h) rgb.set([255, 255, 0], (yy * w + xx) * 3);
  png(path.join(CACHE, 'preview-country.png'), w, h, rgb);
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
  const sea = seaMask(z, px, px);
  const mx = (MX / 3) * Math.cos(((lat1 - size / 2) * Math.PI) / 180) / Math.cos((LATM * Math.PI) / 180), my = MY / 3;
  const { chan, ws } = cutRivers(g, z, sea, reaches, MIN_Q_PATCH, mx);
  const zc = new Int32Array(px * px), w = new Uint8Array(px * px);
  let zmin = Infinity, zmax = -Infinity;
  for (let p = 0; p < px * px; p++) { zc[p] = Math.round(z[p] * 100); if (sea[p]) w[p] = W_SEA; zmin = Math.min(zmin, zc[p]); zmax = Math.max(zmax, zc[p]); }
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
  const meta = { id, name, lon0, lat1, cell: C30, nx: px, ny: px, dx: mx, dy: my, factor: PATCH_F, cx0: pt.cx, cy0: pt.cy, size: PATCH };
  const pack = encodePack(meta, [
    { name: 'z', type: 'z16', n: px * px, run: px, scale, z0, data: zc },
    { name: 'w', type: 'u8', n: px * px, data: w },
    { name: 'start', type: 'f32', n: nc * nc, data: start },
  ]);
  const gz = zlib.gzipSync(pack, { level: 9 });
  fs.writeFileSync(path.join(OUT, `patch-${id}.bin`), gz);
  patchMeta.push({ id, name, lon0: +lon0.toFixed(4), lat1: +lat1.toFixed(4), size, cx0: pt.cx, cy0: pt.cy, cells: nc * nc, proneKm2: pt.proneKm2, bytes: gz.length, rivers: chan.reduce((a, b) => a + b, 0) });
  log(`patch ${id} ${name.en} / ${name.th}: ${(gz.length / 1e6).toFixed(1)} MB`);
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
]);
const gz = zlib.gzipSync(pack, { level: 9 });
fs.writeFileSync(path.join(OUT, 'country.bin'), gz);
log(`country.bin ${(gz.length / 1e6).toFixed(1)} MB`);
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({
  built: new Date().toISOString().slice(0, 10),
  grid: { lon0: B.lon0, lat1: B.lat1, cell: CELL, nx: CX, ny: CY, dx: Math.round(country.dx), dy: Math.round(country.dy) },
  patches: patchMeta,
  inflows,
  settings: { minQCountry: MIN_Q_COUNTRY, minQPatch: MIN_Q_PATCH, floodProne: `≤ ${HAND_M} m above a river with ≥ ${MIN_Q_HAND} m3/s mean flow, within ${Math.round((HAND_R * MX) / 1000)} km`, riverSize: 'width 7.2 Q^0.5, depth 0.27 Q^0.39 (Andreadis et al. 2013)', modelArea: 'Thailand (Natural Earth) plus ~22 km' },
  sources: [
    { name: 'Copernicus DEM GLO-90 and GLO-30', by: 'ESA / European Union, Copernicus programme; produced using Copernicus WorldDEM data (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018)', url: 'https://registry.opendata.aws/copernicus-dem/' },
    { name: 'HydroRIVERS v1.0', by: 'Lehner & Grill 2013, www.hydrosheds.org', url: 'https://www.hydrosheds.org/products/hydrorivers' },
    { name: 'Natural Earth admin-0 countries (Thailand outline)', by: 'Natural Earth (public domain)', url: 'https://www.naturalearthdata.com/' },
    { name: 'Patch names', by: '© OpenStreetMap contributors (Nominatim)', url: 'https://nominatim.openstreetmap.org/' },
  ],
}, null, 1));
log('done');
