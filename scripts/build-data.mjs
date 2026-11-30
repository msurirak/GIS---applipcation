// Turns the raw files in data/ into compact simulation grids and display layers in public/sim/.
// Run with: npm run data
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fromFile } from 'geotiff';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'public', 'sim');
fs.mkdirSync(OUT, { recursive: true });

const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
const writeJSON = (f, obj) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(obj));
const log = (...a) => console.log('[data]', ...a);

// ---------------------------------------------------------------- grid definition
const CELL = 1 / 3600; // 1 arc-second, the native Copernicus resolution (~30 m)
const LON0 = 100.30, LON1 = 100.96, LAT0 = 13.47, LAT1 = 13.98;
const NX = Math.round((LON1 - LON0) / CELL);
const NY = Math.round((LAT1 - LAT0) / CELL);
const MID_LAT = (LAT0 + LAT1) / 2;
const M_PER_DEG = 111320;
const DX = CELL * M_PER_DEG * Math.cos((MID_LAT * Math.PI) / 180); // metres east-west
const DY = CELL * 110574; // metres north-south
const COARSE = 6; // coarse cells are 6x6 fine cells (~180 m)
const CNX = Math.floor(NX / COARSE), CNY = Math.floor(NY / COARSE);
const N = NX * NY;
log(`fine grid ${NX}x${NY} (${(N / 1e6).toFixed(2)}M cells, ${DX.toFixed(1)}x${DY.toFixed(1)} m), coarse ${CNX}x${CNY}`);

const toCol = (lon) => (lon - LON0) / CELL;
const toRow = (lat) => (LAT1 - lat) / CELL;

// ---------------------------------------------------------------- terrain
const tiff = await fromFile(path.join(RAW, 'dem.tif'));
const img = await tiff.getImage();
const [W, , , NORTH] = img.getBoundingBox();
const [rx, ry] = img.getResolution();
const wx0 = Math.round((LON0 - W) / rx), wy0 = Math.round((LAT1 - NORTH) / ry);
const [raw] = await img.readRasters({ window: [wx0, wy0, wx0 + NX, wy0 + NY] });
const dsm = Float32Array.from(raw);
let z = Float32Array.from(dsm);

// The Copernicus model is a surface model: roofs and trees sit on top of the ground.
// A morphological opening (min filter then max filter) keeps low water surfaces (ponds, canals)
// and is only used here to find ponds and the sea; the ground itself is estimated further down.
function filter1D(src, horizontal, radius, isMin) {
  const dst = new Float32Array(N);
  const len = horizontal ? NX : NY, lines = horizontal ? NY : NX;
  for (let l = 0; l < lines; l++) {
    for (let i = 0; i < len; i++) {
      let v = isMin ? Infinity : -Infinity;
      const a = Math.max(0, i - radius), b = Math.min(len - 1, i + radius);
      for (let k = a; k <= b; k++) {
        const s = horizontal ? src[l * NX + k] : src[k * NX + l];
        v = isMin ? (s < v ? s : v) : (s > v ? s : v);
      }
      dst[horizontal ? l * NX + i : i * NX + l] = v;
    }
  }
  return dst;
}
const R = 4; // 9 cells ~ 270 m
z = filter1D(filter1D(z, true, R, true), false, R, true);
z = filter1D(filter1D(z, true, R, false), false, R, false);
// light 3x3 smoothing
{
  const s = new Float32Array(N);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    let sum = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < NX && yy < NY) { sum += z[yy * NX + xx]; n++; }
    }
    s[y * NX + x] = sum / n;
  }
  z = s;
}
for (let i = 0; i < N; i++) z[i] = Math.max(-3, Math.min(40, z[i]));
const zOpen = z; // lower envelope of the surface model (keeps water surfaces low)

/** Smooth ~1 km neighbourhood quantile of a surface (blocks of 32 cells, bilinear between block centres). */
function neighbourhood(src, q) {
  const B = 32;
  const bx = Math.ceil(NX / B), by = Math.ceil(NY / B);
  const med = new Float32Array(bx * by);
  const tmp = [];
  for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
    tmp.length = 0;
    for (let y = j * B; y < Math.min(NY, (j + 1) * B); y += 2) for (let x = i * B; x < Math.min(NX, (i + 1) * B); x += 2) tmp.push(src[y * NX + x]);
    tmp.sort((a, b) => a - b);
    med[j * bx + i] = tmp[Math.floor(tmp.length * q)];
  }
  const at = (i, j) => med[Math.max(0, Math.min(by - 1, j)) * bx + Math.max(0, Math.min(bx - 1, i))];
  const out = new Float32Array(N);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const fx = x / B - 0.5, fy = y / B - 0.5, i0 = Math.floor(fx), j0 = Math.floor(fy), ax = fx - i0, ay = fy - j0;
    out[y * NX + x] = (at(i0, j0) * (1 - ax) + at(i0 + 1, j0) * ax) * (1 - ay) + (at(i0, j0 + 1) * (1 - ax) + at(i0 + 1, j0 + 1) * ax) * ay;
  }
  return out;
}
// cells well below their surroundings are ponds, lakes and retention basins (e.g. Bueng Nong Bon)
const pond = new Uint8Array(N);
{
  const m = neighbourhood(zOpen, 0.4);
  let n = 0;
  for (let k = 0; k < N; k++) if (zOpen[k] < m[k] - 0.8) { pond[k] = 1; n++; }
  log(`ponds and lakes: ${(n * DX * DY / 1e6).toFixed(1)} km²`);
}

// ---------------------------------------------------------------- districts
const URBAN_CLASS = {
  // 0 = dense core, 1 = urban, 2 = suburban, 3 = semi-rural (fields, ponds)
  'Phra Nakhon': 0, 'Pom Prap Sattru Phai': 0, 'Samphanthawong': 0, 'Pathum Wan': 0, 'Bang Rak': 0,
  'Sathon': 0, 'Khlong Toei': 0, 'Vadhana': 0, 'Ratchathewi': 0, 'Phaya Thai': 0, 'Din Daeng': 0,
  'Huai Khwang': 0, 'Khlong San': 0, 'Thon Buri': 0, 'Bangkok Yai': 0, 'Bangkok Noi': 0,
  'Dusit': 1, 'Bang Kho Laem': 1, 'Yan Nawa': 1, 'Chatuchak': 1, 'Bang Sue': 1, 'Lat Phrao': 1,
  'Wang Thonglang': 1, 'Bang Kapi': 1, 'Phra Khanong': 1, 'Bang Na': 1, 'Suan Luang': 1,
  'Bueng Kum': 1, 'Bang Khen': 1, 'Lak Si': 1, 'Don Mueang': 1, 'Bang Phlat': 1, 'Rat Burana': 1,
  'Chom Thong': 1, 'Phasi Charoen': 1, 'Bang Khae': 1,
  'Sai Mai': 2, 'Khan Na Yao': 2, 'Saphan Sung': 2, 'Prawet': 2, 'Min Buri': 2, 'Thung Khru': 2,
  'Bang Bon': 2, 'Taling Chan': 2, 'Nong Khaem': 2, 'Thawi Watthana': 2,
  'Nong Chok': 3, 'Khlong Sam Wa': 3, 'Lat Krabang': 3, 'Bang Khun Thian': 3,
};

const distFC = readJSON('districts.geojson');
const districtGrid = new Uint8Array(N);
const districts = distFC.features.map((f, i) => ({
  id: i + 1,
  pcode: f.properties.ADM2_PCODE,
  en: f.properties.ADM2_EN,
  th: f.properties.ADM2_TH,
  urban: URBAN_CLASS[f.properties.ADM2_EN] ?? 1,
}));
for (const d of districts) if (!(d.en in URBAN_CLASS)) log('WARNING no urban class for', d.en);

function fillPolygon(rings, value, grid) {
  // even-odd scanline fill of polygon rings given in lon/lat
  let minR = Infinity, maxR = -Infinity;
  for (const ring of rings) for (const [, lat] of ring) { const r = toRow(lat); minR = Math.min(minR, r); maxR = Math.max(maxR, r); }
  const r0 = Math.max(0, Math.floor(minR)), r1 = Math.min(NY - 1, Math.ceil(maxR));
  for (let row = r0; row <= r1; row++) {
    const cy = row + 0.5; // cell centre in row units
    const xs = [];
    for (const ring of rings) {
      for (let k = 0; k < ring.length - 1; k++) {
        const ay = toRow(ring[k][1]), by = toRow(ring[k + 1][1]);
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) {
          const ax = toCol(ring[k][0]), bx = toCol(ring[k + 1][0]);
          xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
        }
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil(xs[k] - 0.5)), c1 = Math.min(NX - 1, Math.floor(xs[k + 1] - 0.5));
      for (let c = c0; c <= c1; c++) grid[row * NX + c] = value;
    }
  }
}
distFC.features.forEach((f, i) => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const rings of polys) fillPolygon(rings, i + 1, districtGrid);
});

// ---------------------------------------------------------------- waterways
// cls: 1 = drain / ditch / culvert, 2 = canal / stream / minor river, 3 = Chao Phraya
const WATER = { NONE: 0, DRAIN: 1, CANAL: 2, RIVER: 3 };
const water = new Uint8Array(N);
const canalsFC = readJSON('canals.geojson');
const lenByDistrict = districts.map(() => ({ drain: 0, canal: 0 }));

function classOf(p) {
  if ((p['name:en'] || '').includes('Chao Phraya') || (p.name || '').includes('เจ้าพระยา')) return WATER.RIVER;
  if (p.waterway === 'canal' || p.waterway === 'stream' || p.waterway === 'river') return p.tunnel ? WATER.DRAIN : WATER.CANAL;
  return WATER.DRAIN;
}
function stamp(cx, cy, radius, cls) {
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    if (dx * dx + dy * dy > radius * radius + radius) continue;
    const x = cx + dx, y = cy + dy;
    if (x < 0 || y < 0 || x >= NX || y >= NY) continue;
    const i = y * NX + x;
    if (water[i] < cls) water[i] = cls;
  }
}
const segMetres = (a, b) => Math.hypot((b[0] - a[0]) * M_PER_DEG * Math.cos((MID_LAT * Math.PI) / 180), (b[1] - a[1]) * 110574);
for (const f of canalsFC.features) {
  const cls = classOf(f.properties);
  const radius = cls === WATER.RIVER ? 6 : cls === WATER.CANAL ? 0 : 0;
  const c = f.geometry.coordinates;
  for (let k = 0; k + 1 < c.length; k++) {
    const x0 = toCol(c[k][0]), y0 = toRow(c[k][1]), x1 = toCol(c[k + 1][0]), y1 = toRow(c[k + 1][1]);
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      stamp(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t), radius, cls);
    }
    if (cls !== WATER.RIVER) {
      const mx = Math.floor((x0 + x1) / 2), my = Math.floor((y0 + y1) / 2);
      if (mx >= 0 && my >= 0 && mx < NX && my < NY) {
        const d = districtGrid[my * NX + mx];
        if (d) lenByDistrict[d - 1][cls === WATER.CANAL ? 'canal' : 'drain'] += segMetres(c[k], c[k + 1]);
      }
    }
  }
}

// flood walls along the Chao Phraya: cells within 2 cells of the river that are not river
const FLAG = { DIKE: 4, SEA: 8, POND: 16 };
const flags = new Uint8Array(N);
for (let i = 0; i < N; i++) if (pond[i] && water[i] !== WATER.RIVER) flags[i] |= FLAG.POND;
for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
  const i = y * NX + x;
  if (water[i] === WATER.RIVER) continue;
  let near = false;
  for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < NX && yy < NY && water[yy * NX + xx] === WATER.RIVER) { near = true; break; }
  }
  if (near) flags[i] |= FLAG.DIKE;
}
// Gulf of Thailand: low cells south of the coast outside Bangkok's districts
for (let y = 0; y < NY; y++) {
  const lat = LAT1 - (y + 0.5) * CELL;
  if (lat > 13.56) continue;
  for (let x = 0; x < NX; x++) {
    const i = y * NX + x;
    if (!districtGrid[i] && zOpen[i] <= 0.6 && water[i] !== WATER.RIVER) flags[i] |= FLAG.SEA;
  }
}

// ---------------------------------------------------------------- ground surface
// The opening above leaves 270 m square plateaus wherever one low pixel (often radar noise)
// sits among buildings, and those squares trap water like fake pits. The ground used by the
// flood model is instead a robust lower envelope: the 15th percentile of the land pixels in a
// 270 m window (roofs and trees are the upper part of the distribution), then smoothed.
// Canals, drains and ponds are left out of the window: canals belong to the drainage store,
// so the street surface runs across them at bank level.
{
  const R = 4, P = 0.15;
  const skip = (i) => water[i] !== WATER.NONE || pond[i] || (flags[i] & FLAG.SEA);
  const g = new Float32Array(N).fill(NaN);
  const buf = new Float32Array((2 * R + 1) ** 2);
  const kth = (a, n, k) => { // quickselect: k-th smallest of a[0..n)
    let lo = 0, hi = n - 1;
    while (lo < hi) {
      const piv = a[(lo + hi) >> 1];
      let i = lo, j = hi;
      while (i <= j) { while (a[i] < piv) i++; while (a[j] > piv) j--; if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
      if (k <= j) hi = j; else if (k >= i) lo = i; else return a[k];
    }
    return a[k];
  };
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    let n = 0;
    for (let dy = -R; dy <= R; dy++) {
      const yy = y + dy; if (yy < 0 || yy >= NY) continue;
      for (let dx = -R; dx <= R; dx++) {
        const xx = x + dx; if (xx < 0 || xx >= NX) continue;
        const j = yy * NX + xx;
        if (!skip(j)) buf[n++] = dsm[j];
      }
    }
    if (n >= 12) g[y * NX + x] = kth(buf, n, Math.floor(n * P));
  }
  // wide water (river, big lakes, sea): fill from the banks by repeated neighbour averaging
  for (let pass = 0, left = 1; pass < 400 && left; pass++) {
    left = 0;
    const src = Float32Array.from(g);
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const i = y * NX + x;
      if (!Number.isNaN(src[i])) continue;
      let s = 0, c = 0;
      if (x > 0 && !Number.isNaN(src[i - 1])) { s += src[i - 1]; c++; }
      if (x < NX - 1 && !Number.isNaN(src[i + 1])) { s += src[i + 1]; c++; }
      if (y > 0 && !Number.isNaN(src[i - NX])) { s += src[i - NX]; c++; }
      if (y < NY - 1 && !Number.isNaN(src[i + NX])) { s += src[i + NX]; c++; }
      if (c) g[i] = s / c; else left++;
    }
  }
  for (let i = 0; i < N; i++) if (Number.isNaN(g[i])) g[i] = zOpen[i];
  // smooth with two box blurs of radius 2 (about a 50 m Gaussian)
  const box = (src, r) => {
    const tmp = new Float32Array(N), out = new Float32Array(N);
    for (let y = 0; y < NY; y++) {
      const row = y * NX; let s = 0, c = 0;
      for (let x = -r; x < NX + r; x++) {
        const a = x + r, b = x - r - 1;
        if (a >= 0 && a < NX) { s += src[row + a]; c++; }
        if (b >= 0 && b < NX) { s -= src[row + b]; c--; }
        if (x >= 0 && x < NX) tmp[row + x] = s / c;
      }
    }
    for (let x = 0; x < NX; x++) {
      let s = 0, c = 0;
      for (let y = -r; y < NY + r; y++) {
        const a = y + r, b = y - r - 1;
        if (a >= 0 && a < NY) { s += tmp[a * NX + x]; c++; }
        if (b >= 0 && b < NY) { s -= tmp[b * NX + x]; c--; }
        if (y >= 0 && y < NY) out[y * NX + x] = s / c;
      }
    }
    return out;
  };
  let ground = box(box(g, 2), 2);
  for (let i = 0; i < N; i++) ground[i] = Math.max(-3, Math.min(40, ground[i]));
  // Large malls and expressway ramps can still stand out; Bangkok is flat, so keep the ground
  // within a band around its ~1 km neighbourhood median.
  const m = neighbourhood(ground, 0.4);
  let lowered = 0, raised = 0;
  for (let i = 0; i < N; i++) {
    if (ground[i] > m[i] + 1.5) { ground[i] = m[i] + 1.5; lowered++; } else if (ground[i] < m[i] - 1.2) { ground[i] = m[i] - 1.2; raised++; }
  }
  // final heights: ponds keep their (lower) water surface as storage below the banks,
  // the river keeps its own level (river cells are held at the river stage anyway)
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const gv = ground[i];
    if (water[i] === WATER.RIVER) out[i] = Math.min(gv, zOpen[i]);
    else if (pond[i]) out[i] = Math.max(gv - 1.2, Math.min(gv, zOpen[i]));
    else out[i] = gv;
  }
  z = out;
  const a = Float32Array.from(z).sort();
  const p = (q) => a[Math.floor(q * (a.length - 1))].toFixed(2);
  log(`ground (m): p5 ${p(0.05)} p25 ${p(0.25)} median ${p(0.5)} p75 ${p(0.75)} p95 ${p(0.95)}; clamped ${lowered} high, ${raised} low cells`);
}

// ---------------------------------------------------------------- district statistics
const cellArea = DX * DY;
const counts = new Float64Array(districts.length + 1);
const zSum = new Float64Array(districts.length + 1);
const zLow = districts.map(() => []);
const bbox = districts.map(() => [Infinity, Infinity, -Infinity, -Infinity]); // 30 m pixels: x0, y0, x1, y1
for (let i = 0; i < N; i++) {
  const d = districtGrid[i];
  if (!d) continue;
  counts[d]++; zSum[d] += z[i];
  if ((i % 7) === 0) zLow[d - 1].push(z[i]);
  const b = bbox[d - 1], x = i % NX, y = (i / NX) | 0;
  if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
}
// neighbours: shared edge length between districts
const shared = new Map();
for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
  const a = districtGrid[y * NX + x];
  if (!a) continue;
  for (const [xx, yy] of [[x + 1, y], [x, y + 1]]) {
    if (xx >= NX || yy >= NY) continue;
    const b = districtGrid[yy * NX + xx];
    if (b && b !== a) {
      const k = a < b ? `${a}-${b}` : `${b}-${a}`;
      shared.set(k, (shared.get(k) || 0) + (xx !== x ? DY : DX));
    }
  }
}

// pumping stations: BMA open data plus OpenStreetMap
const pumpsBMA = readJSON('pumping_stations.geojson').features;
const infra = readJSON('osm_water_infrastructure.geojson').features;
const districtAt = (lon, lat) => {
  const c = Math.floor(toCol(lon)), r = Math.floor(toRow(lat));
  return c >= 0 && r >= 0 && c < NX && r < NY ? districtGrid[r * NX + c] : 0;
};
const pumps = [];
for (const f of pumpsBMA) {
  const [lon, lat] = f.geometry.coordinates;
  const p = f.properties;
  pumps.push({
    id: `bma-${p.id_pump}`, lon, lat, name: p.name, src: 'BMA',
    district: districtAt(lon, lat), units: p.pump_units, cap: p.capacity_m3s, capText: p.capacity, role: p.function,
  });
}
for (const f of infra) {
  const p = f.properties;
  if (p.man_made !== 'pumping_station') continue;
  const [lon, lat] = f.geometry.coordinates;
  if (pumps.some((q) => Math.hypot(q.lon - lon, q.lat - lat) < 0.004)) continue; // duplicate of a BMA station
  pumps.push({ id: `osm-${p.osm_id}`, lon, lat, name: p['name:th'] || p.name || p['name:en'] || '', nameEn: p['name:en'] || '', src: 'OSM', district: districtAt(lon, lat), cap: null });
}
const gates = infra
  .filter((f) => ['sluice_gate', 'lock_gate', 'floodgate', 'weir', 'dam'].includes(f.properties.waterway))
  .map((f) => ({ id: f.properties.osm_id, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], kind: f.properties.waterway, name: f.properties.name || '', nameEn: f.properties['name:en'] || '', district: districtAt(...f.geometry.coordinates) }))
  .filter((g) => g.district);

const knownCap = new Float64Array(districts.length + 1);
for (const p of pumps) if (p.district && p.cap) knownCap[p.district] += p.cap;

// Approximate design storage. Width and usable depth are typical values, not survey data.
const CANAL_W = 12, CANAL_D = 2.0, DRAIN_W = 3, DRAIN_D = 1.0;
const RETENTION_TOTAL = 13.71e6; // m3, BMA retention areas and water banks (2026 report)
const retWeight = districts.map((d) => counts[d.id] * [0.6, 1, 1.4, 1.6][d.urban]);
const retSum = retWeight.reduce((a, b) => a + b, 0);
for (const d of districts) {
  const L = lenByDistrict[d.id - 1];
  d.areaKm2 = +((counts[d.id] * cellArea) / 1e6).toFixed(2);
  d.meanZ = +(zSum[d.id] / counts[d.id]).toFixed(2);
  const lows = zLow[d.id - 1].sort((a, b) => a - b);
  d.lowZ = +lows[Math.floor(lows.length * 0.1)].toFixed(2);
  d.canalKm = +(L.canal / 1000).toFixed(1);
  d.drainKm = +(L.drain / 1000).toFixed(1);
  d.canalStorage = Math.round(L.canal * CANAL_W * CANAL_D + L.drain * DRAIN_W * DRAIN_D);
  d.retention = Math.round((RETENTION_TOTAL * retWeight[d.id - 1]) / retSum);
  d.knownPumpCap = +knownCap[d.id].toFixed(1);
  d.bbox = bbox[d.id - 1];
  d.pixels = counts[d.id];
  d.riverside = false;
  d.neighbors = [];
}
for (const [k, len] of shared) {
  const [a, b] = k.split('-').map(Number);
  if (len < 150) continue;
  districts[a - 1].neighbors.push({ id: b, edge: Math.round(len) });
  districts[b - 1].neighbors.push({ id: a, edge: Math.round(len) });
}
for (let i = 0; i < N; i++) if ((flags[i] & FLAG.DIKE) && districtGrid[i]) districts[districtGrid[i] - 1].riverside = true;
// Pump weight: half from known station capacity, half from canal storage (bigger networks have more pumps)
const capSum = knownCap.reduce((a, b) => a + b, 0);
const stoSum = districts.reduce((a, d) => a + d.canalStorage + d.retention, 0);
for (const d of districts) d.pumpWeight = +(0.4 * (knownCap[d.id] / capSum) + 0.6 * ((d.canalStorage + d.retention) / stoSum)).toFixed(5);
log(`canal storage total ${(stoSum / 1e6).toFixed(1)} million m3, known pump capacity ${capSum.toFixed(1)} m3/s`);

// ---------------------------------------------------------------- write the 30 m terrain pack
// One gzip file with a small header, heights (cm, stored as differences along each row so they
// compress well), district ids and water flags. Every simulation level (180/90/60/30 m) is
// built from it in the browser, so the 30 m ground detail is used at every level.
{
  const zcm = new Int16Array(N);
  for (let i = 0; i < N; i++) zcm[i] = Math.round(z[i] * 100);
  const delta = new Int16Array(N);
  for (let y = 0; y < NY; y++) {
    const row = y * NX;
    delta[row] = zcm[row];
    for (let x = 1; x < NX; x++) delta[row + x] = zcm[row + x] - zcm[row + x - 1];
  }
  const wf = new Uint8Array(N);
  for (let i = 0; i < N; i++) wf[i] = water[i] | flags[i];
  const header = Buffer.alloc(16);
  header.write('BFS2', 0, 'ascii');
  header.writeUInt32LE(NX, 4);
  header.writeUInt32LE(NY, 8);
  const body = Buffer.concat([header, Buffer.from(delta.buffer), Buffer.from(districtGrid.buffer), Buffer.from(wf.buffer)]);
  const gz = zlib.gzipSync(body, { level: 9 });
  fs.writeFileSync(path.join(OUT, 'terrain.bin'), gz);
  log(`terrain pack: ${(body.length / 1e6).toFixed(1)} MB -> ${(gz.length / 1e6).toFixed(2)} MB`);
  for (const old of ['fine_z.i16', 'fine_d.u8', 'fine_w.u8', 'coarse_z.f32', 'coarse_d.u8', 'coarse_w.u8', 'coarse_cf.u8']) {
    const f = path.join(OUT, old);
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
}

writeJSON('grid.json', {
  fine: { nx: NX, ny: NY, lon0: LON0, lat1: LAT1, cell: CELL, dx: +DX.toFixed(3), dy: +DY.toFixed(3) },
  coarse: { nx: CNX, ny: CNY, lon0: LON0, lat1: LAT1, cell: CELL * COARSE, dx: +(DX * COARSE).toFixed(3), dy: +(DY * COARSE).toFixed(3), factor: COARSE },
  water: WATER, flags: FLAG,
  districts,
  pumps,
  gates,
  notes: 'Ground = Copernicus GLO-30, 15th percentile of land pixels in 270 m windows, smoothed. Canal storage, retention split and pump weights are approximations.',
});

// ---------------------------------------------------------------- display layers
const round = (v) => Math.round(v * 1e5) / 1e5;
const roundCoords = (c) => (typeof c[0] === 'number' ? [round(c[0]), round(c[1])] : c.map(roundCoords));
function simplifyLine(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const L = Math.hypot(bx - ax, by - ay);
    for (let i = a + 1; i < b; i++) {
      // closed rings start and end on the same point: use plain distance there
      const d = L < 1e-9 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const inBox = ([lon, lat]) => lon >= LON0 && lon <= LON1 && lat >= LAT0 && lat <= LAT1;

writeJSON('districts.geojson', {
  type: 'FeatureCollection',
  features: distFC.features.map((f, i) => ({
    type: 'Feature',
    properties: { id: i + 1, en: districts[i].en, th: districts[i].th, pcode: districts[i].pcode },
    geometry: { type: 'Polygon', coordinates: f.geometry.coordinates.map((r) => roundCoords(simplifyLine(r, 0.0001))) },
  })),
});

writeJSON('canals.geojson', {
  type: 'FeatureCollection',
  features: canalsFC.features
    .map((f) => ({ f, cls: classOf(f.properties) }))
    .filter(({ f, cls }) => cls >= WATER.CANAL && !f.properties.tunnel && f.geometry.coordinates.some(inBox))
    .map(({ f, cls }) => ({
      type: 'Feature',
      properties: { cls, th: f.properties['name:th'] || f.properties.name || '', en: f.properties['name:en'] || '' },
      geometry: { type: 'LineString', coordinates: roundCoords(simplifyLine(f.geometry.coordinates, 0.00005)) },
    })),
});

const risk = readJSON('bma_flood_risk_points.geojson').features
  .filter((f) => f.geometry && inBox(f.geometry.coordinates))
  .map((f) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: roundCoords(f.geometry.coordinates) },
    properties: { name: f.properties.name, district: f.properties.district, problem: f.properties.problems, status: f.properties.status_detail, statusNum: f.properties.status_num },
  }));
writeJSON('risk_points.geojson', { type: 'FeatureCollection', features: risk });

const sub = readJSON('subdistrict_flood_risk.geojson').features
  .filter((f) => f.properties.province === 'Bangkok')
  .map((f) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: roundCoords(f.geometry.coordinates) },
    properties: { en: f.properties.name_en, th: f.properties.name_th, score: f.properties.flood_risk_score, level: f.properties.risk_level, elev: f.properties.srtm_elevation_m, floodedYears: f.properties.gistda_flooded_years, protection: f.properties.bma_flood_protection },
  }));
writeJSON('subdistrict_risk.geojson', { type: 'FeatureCollection', features: sub });

const flood2011 = [];
for (const [file, date] of [['flood_2011_oct10.geojson', '2011-10-10'], ['flood_2011_nov01.geojson', '2011-11-01']]) {
  for (const f of readJSON(file).features) {
    if (!f.geometry) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const rings of polys) {
      if (!rings[0].some(inBox)) continue;
      flood2011.push({ type: 'Feature', properties: { date }, geometry: { type: 'Polygon', coordinates: rings.map((r) => roundCoords(simplifyLine(r, 0.0002))) } });
    }
  }
}
writeJSON('flood2011.geojson', { type: 'FeatureCollection', features: flood2011 });

const asPoints = (arr, props) => ({ type: 'FeatureCollection', features: arr.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [round(p.lon), round(p.lat)] }, properties: props(p) })) });
writeJSON('pumps.geojson', asPoints(pumps, (p) => ({ id: p.id, name: p.name, nameEn: p.nameEn || '', src: p.src, district: p.district, cap: p.cap, units: p.units ?? null, capText: p.capText || '' })));
writeJSON('gates.geojson', asPoints(gates, (g) => ({ id: g.id, kind: g.kind, name: g.name, nameEn: g.nameEn, district: g.district })));

log(`districts ${districts.length}, pumps ${pumps.length}, gates ${gates.length}, risk points ${risk.length}, subdistricts ${sub.length}, 2011 polygons ${flood2011.length}`);
for (const f of fs.readdirSync(OUT)) log(f.padEnd(26), (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0).padStart(6), 'KB');
