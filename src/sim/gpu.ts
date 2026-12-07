// The flood engine on the graphics card (WebGPU). Same physics as engine.ts. Everything runs on the GPU:
// the per-cell work of every time step (flow across faces, water balance, rain and soaking, street drains,
// flood timing and causes), the choice of each time step, and once a simulated minute the district canal
// systems (storage, pumps, links between districts, overflow back onto the streets). The page's CPU only
// queues the work and reads back a few numbers every few simulated minutes, plus the water for each
// saved moment. Setup, snapshots and results reuse FloodEngine, so the two engines stay interchangeable.
import { FloodEngine, G, type EngineConfig } from './engine.ts';
import type { Level } from './level.ts';

const WG = 64; // threads per workgroup for the per-cell kernels
const MAX_ZONES = 16;
const MAX_DISTRICTS = 256;
const MAX_LINKS = 1024;
const STATS_DT = 60; // s between flood-timing updates (as in engine.ts)
const BATCH = 60; // s of simulated time between district canal updates
const MAX_SLOTS = 8; // batches per read-back
const SLOT_D = 10; // per district per batch: into drains, rain, soaked, drained, into river, out over the edge (m3), in from the edge, pumped from canals (m3), spilled (m3), taken by pumping stations
const SLOT = MAX_DISTRICTS * SLOT_D + MAX_LINKS + 4; // + water moved along each canal link, batch length

// shared numbers (one f32 each), then the rain zones and the per-district values
const O = {
  e: 0, dt: 1, eNew: 2, batchEnd: 3, dtMax: 4, minD: 5, statsClock: 6, statsElapsed: 7, statsFlag: 8, steps: 9, lastDt: 10, dtCfl: 11,
  manning: 12, pumpEff: 13, nz: 14, bT0: 15, bT1: 16, nb: 17, T0: 18, batchStart: 19, batchIdx: 20, area: 21, nLinks: 22, chunkEnd: 23,
};
const OZ = 24; // per zone: start, duration, rate (mm/h), peak profile
const OZR = OZ + MAX_ZONES * 4; // per zone: rain rate now (m/s)
const OBF = OZR + MAX_ZONES; // per district: how well street drains work (canals backing up)
const OSP = OBF + MAX_DISTRICTS; // per district: depth added to each overflow cell
const OPC = OSP + MAX_DISTRICTS; // per district: clean drain capacity (m/s)
const OIC = OPC + MAX_DISTRICTS; // per district: drain capacity with clogging (m/s)
const OST = OIC + MAX_DISTRICTS; // per district: water in the canals and ponds (m3)
const OPN = OST + MAX_DISTRICTS; // per district: pumped out right now (m3/s)
const GLOBALS_WORDS = OPN + MAX_DISTRICTS;

// ---------------------------------------------------------------- WGSL
const wgslO = Object.entries({ ...O, OZ, OZR, OBF, OSP, OPC, OIC, OST, OPN }).map(([k, v]) => `const O_${k} = ${v}u;`).join('\n');

const COMMON = /* wgsl */ `
const G = ${G};
const THETA = 0.8;
const SIDE = 0.1;
const H_CAP = 2.0;
const BIG = 1000.0;
const FLOOD_DEPTH = 0.1;
const SLOT = ${SLOT}u;
const SLOT_D = ${SLOT_D}u;
const MAX_D = ${MAX_DISTRICTS}u;
const MAX_SLOTS = ${MAX_SLOTS}u;
${wgslO}
struct Dims { nx: u32, ny: u32, n: u32, M: u32, L: u32, dx: f32, dy: f32, nd: u32 };
// per cell, changing: volume (m over the cell), level, cached table segment (start volume, end volume,
// start level, level per volume), highest volume, rain so far, runoff so far, rain now, level at the
// last cause check, segment index
struct Cell { V: f32, eta: f32, lo: f32, hi: f32, e: f32, s: f32, maxV: f32, cumRain: f32, cumQ: f32, rain: f32, prev: f32, seg: u32 };
// per cell, fixed: soil retention, drain intake, district, river/sea, usable share, lowest ground,
// overflow district, near a river wall, land pixels, reference height, volume per metre once all wet,
// water flowing in (m/s)
struct Stat { soilS: f32, inlet: f32, district: u32, fixed: u32, sig: f32, zLow: f32, spill: u32, nearRiver: u32, sN: u32, zRef: f32, top: f32, src: f32 };
// per cell, summed over a batch (m, except outV in m3); pumped = taken by pumping stations
struct Acc { inflow: f32, rain: f32, soak: f32, drain: f32, river: f32, outV: f32, bnd: f32, pumped: f32 };
@group(0) @binding(0) var<uniform> dims: Dims;
fn cellIndex(gid: vec3<u32>, nwg: vec3<u32>) -> u32 { return gid.x + gid.y * nwg.x * ${WG}u; }
`;
const GL_RW = /* wgsl */ `@group(0) @binding(1) var<storage, read_write> gl: array<f32>;\n`;
const GL_RO = /* wgsl */ `@group(0) @binding(1) var<storage, read> gl: array<f32>;\n`;

/** Level from volume through the cell's storage table (keeps the cached segment up to date). */
const TABLE_FNS = /* wgsl */ `
fn setV(i: u32, vIn: f32) {
  let v = max(vIn, 0.0);
  let M = dims.M;
  let base = i * M;
  var c = cells[i];
  if (v < c.lo || v >= c.hi) {
    var k = c.seg;
    loop { if (k < M - 1u && v >= tab[base + k + 1u].y) { k = k + 1u; } else { break; } }
    loop { if (k > 0u && v < tab[base + k].y) { k = k - 1u; } else { break; } }
    let b = base + k;
    c.seg = k;
    c.lo = tab[b].y;
    c.hi = select(3.0e38, tab[min(b + 1u, base + M - 1u)].y, k < M - 1u);
    c.e = tab[b].x;
    c.s = tab[b].z;
  }
  if (v > c.maxV) { c.maxV = v; }
  c.V = v;
  c.eta = select(tab[base].x, c.e + (v - c.lo) * c.s, v > 0.0);
  cells[i] = c;
}
fn volumeFor(i: u32, lv: f32) -> f32 {
  let M = dims.M;
  let base = i * M;
  if (lv <= tab[base].x) { return 0.0; }
  var k = 0u;
  loop { if (k < M - 1u && lv >= tab[base + k + 1u].x) { k = k + 1u; } else { break; } }
  if (k == M - 1u) { return tab[base + k].y + (lv - tab[base + k].x) * stat[i].top; }
  let de = tab[base + k + 1u].x - tab[base + k].x;
  if (de > 0.0) { return tab[base + k].y + ((lv - tab[base + k].x) * (tab[base + k + 1u].y - tab[base + k].y)) / de; }
  return tab[base + k].y;
}
`;

// one thread: picks the time step from the deepest water crossing a face, keeps the clock and the rain
const CLOCK = COMMON + GL_RW + /* wgsl */ `
@group(0) @binding(2) var<storage, read_write> fdm: atomic<u32>;
@compute @workgroup_size(1) fn main() {
  _ = dims.n;
  let t = gl[O_eNew];
  gl[O_e] = t;
  let hRef = min(max(bitcast<f32>(atomicLoad(&fdm)), 0.05), H_CAP);
  let cfl = min(gl[O_dtMax], (0.7 * gl[O_minD]) / sqrt(G * hRef));
  gl[O_dtCfl] = cfl;
  // a batch takes steps until its end is passed (the canal update then runs at the next step boundary);
  // only the end of the chunk cuts a step short
  var dt = 0.0;
  if (t < gl[O_batchEnd] - 1e-4) { dt = min(cfl, gl[O_chunkEnd] - t); }
  gl[O_dt] = dt;
  // rain per zone at the start of the step (m/s per unit of the zone's cell weight)
  let tabs = gl[O_T0] + t;
  let nz = u32(gl[O_nz]);
  for (var k = 0u; k < nz; k = k + 1u) {
    let st = gl[O_OZ + k * 4u]; let du = gl[O_OZ + k * 4u + 1u]; let rate = gl[O_OZ + k * 4u + 2u]; let prof = gl[O_OZ + k * 4u + 3u];
    var r = 0.0;
    if (dt > 0.0 && tabs >= st && tabs < st + du) {
      r = rate;
      if (prof > 0.5) { let x = (tabs - st) / du; r = select(rate * ((1.0 - x) * 1.5), rate * (x * 3.0), x < 1.0 / 3.0); }
    }
    gl[O_OZR + k] = r / 3.6e6;
  }
  gl[O_statsFlag] = 0.0;
  if (dt > 0.0) {
    atomicStore(&fdm, 0u);
    gl[O_eNew] = t + dt;
    gl[O_lastDt] = dt;
    gl[O_steps] = gl[O_steps] + 1.0;
    let sc = gl[O_statsClock] + dt;
    if (sc >= ${STATS_DT}.0) { gl[O_statsFlag] = 1.0; gl[O_statsElapsed] = sc; gl[O_statsClock] = 0.0; }
    else { gl[O_statsClock] = sc; }
  }
}`;

// flow across every face (x-faces first, then y-faces), from the old flows into the new buffer
const FLUX = COMMON + GL_RO + /* wgsl */ `
@group(0) @binding(2) var<storage, read_write> fdm: atomic<u32>;
@group(0) @binding(3) var<storage, read> cells: array<Cell>;
@group(0) @binding(4) var<storage, read> stat: array<Stat>;
@group(0) @binding(5) var<storage, read> sills: array<f32>;
@group(0) @binding(6) var<storage, read> qOld: array<f32>;
@group(0) @binding(7) var<storage, read_write> qNew: array<f32>;
fn edgeFlow(V: f32, sig: f32, limF: f32) -> f32 {
  let q = (sig * pow(V / sig, 5.0 / 3.0) * 0.03) / gl[O_manning];
  return min(q, V * limF);
}
fn edgeOut(i: u32, limF: f32) -> f32 {
  if (stat[i].fixed == 0u && cells[i].V > 1e-3) { return edgeFlow(cells[i].V, stat[i].sig, limF); }
  return 0.0;
}
fn faceFlow(sb: u32, a: u32, b: u32, qOldF: f32, qn1: f32, qn2: f32, dist: f32, dt: f32) -> f32 {
  let fa = stat[a].fixed; let fb = stat[b].fixed;
  if (fa != 0u && fb != 0u) { return 0.0; }
  let va = select(cells[a].V, BIG, fa != 0u); let vb = select(cells[b].V, BIG, fb != 0u);
  if (va <= 0.0 && vb <= 0.0) { return 0.0; }
  let ea = cells[a].eta; let eb = cells[b].eta;
  let ef = max(ea, eb);
  let L = dims.L;
  var S = sills[sb];
  if (ef <= S + 1e-4) { return 0.0; }
  var k = 1u;
  loop { if (k >= L) { break; } let s = sills[sb + k]; if (s >= ef) { break; } S = S + s; k = k + 1u; }
  let d = ef - S / f32(k);
  let wf = f32(k) * (0.5 / f32(L)) * (stat[a].sig + stat[b].sig);
  let nm = gl[O_manning];
  let gdt = G * dt;
  let q0 = (THETA * qOldF + SIDE * (qn1 + qn2)) / wf;
  var q = (q0 - gdt * d * ((eb - ea) / dist)) / (1.0 + (gdt * nm * nm * abs(q0)) / (d * d * pow(d, 1.0 / 3.0)));
  q = q * wf;
  let lim = select(vb, va, q > 0.0) * (dist / (4.0 * dt));
  q = clamp(q, -lim, lim);
  if (q != 0.0) { atomicMax(&fdm, bitcast<u32>(d)); }
  return q;
}
@compute @workgroup_size(${WG}) fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>) {
  let f = cellIndex(gid, nwg);
  let nx = dims.nx; let ny = dims.ny;
  let nX = (nx + 1u) * ny;
  if (f >= nX + nx * (ny + 1u)) { return; }
  let dt = gl[O_dt];
  if (dt <= 0.0) { qNew[f] = qOld[f]; return; }
  if (f < nX) {
    let y = f / (nx + 1u); let x = f % (nx + 1u);
    let row = y * nx;
    let limF = dims.dx / (4.0 * dt);
    if (x == 0u) { qNew[f] = -edgeOut(row, limF); return; }
    if (x == nx) { qNew[f] = edgeOut(row + nx - 1u, limF); return; }
    let a = row + x - 1u;
    qNew[f] = faceFlow(f * dims.L, a, a + 1u, qOld[f], qOld[f - 1u], qOld[f + 1u], dims.dx, dt);
  } else {
    let g = f - nX;
    let y = g / nx; let x = g % nx;
    let limF = dims.dy / (4.0 * dt);
    if (y == 0u) { qNew[f] = -edgeOut(x, limF); return; }
    if (y == ny) { qNew[f] = edgeOut((ny - 1u) * nx + x, limF); return; }
    let a = (y - 1u) * nx + x;
    var down = 0.0;
    if (y < ny - 1u) { down = qOld[f + nx]; }
    qNew[f] = faceFlow(f * dims.L, a, a + nx, qOld[f], qOld[f - nx], down, dims.dy, dt);
  }
}`;

const CELLS_RW = /* wgsl */ `
@group(0) @binding(2) var<storage, read_write> cells: array<Cell>;
@group(0) @binding(3) var<storage, read> stat: array<Stat>;
@group(0) @binding(4) var<storage, read> tab: array<vec4<f32>>; // per breakpoint: level, volume, level per volume, land height
`;

// water balance, rain and soaking, street drains, new level
const CONTINUITY = COMMON + GL_RO + CELLS_RW + TABLE_FNS + /* wgsl */ `
@group(0) @binding(5) var<storage, read> q: array<f32>;
@group(0) @binding(6) var<storage, read_write> acc: array<Acc>;
@group(0) @binding(7) var<storage, read> zoneW: array<f32>;
@group(0) @binding(8) var<storage, read> pumps: array<vec2<f32>>; // pumping stations: rate (m/s over the cell), volume they pump down to
@compute @workgroup_size(${WG}) fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>) {
  let i = cellIndex(gid, nwg);
  if (i >= dims.n) { return; }
  let dt = gl[O_dt];
  if (dt <= 0.0) { return; }
  let nx = dims.nx; let ny = dims.ny;
  let x = i % nx; let y = i / nx;
  let nX = (nx + 1u) * ny;
  let fx = y * (nx + 1u) + x;
  let qw = q[fx]; let qe = q[fx + 1u]; let qn = q[nX + i]; let qs = q[nX + i + nx];
  // water leaving over the open edges of the grid (m3)
  var leave = 0.0;
  if (x == 0u) { leave = leave - qw * dt * dims.dy; }
  if (x == nx - 1u) { leave = leave + qe * dt * dims.dy; }
  if (y == 0u) { leave = leave - qn * dt * dims.dx; }
  if (y == ny - 1u) { leave = leave + qs * dt * dims.dx; }
  if (leave != 0.0) { acc[i].outV = acc[i].outV + leave; }
  let div = (qw - qe) * (dt / dims.dx) + (qn - qs) * (dt / dims.dy);
  let st = stat[i];
  if (st.fixed != 0u) { acc[i].river = acc[i].river + div; return; }
  var v = cells[i].V + div;
  // rivers flowing in from beyond the map (counted with the water coming in over the edge)
  if (st.src > 0.0) { v = v + st.src * dt; acc[i].bnd = acc[i].bnd + st.src * dt; }
  // rain on this cell now
  let nz = u32(gl[O_nz]);
  var r = 0.0;
  for (var k = 0u; k < nz; k = k + 1u) { let w = gl[O_OZR + k]; if (w > 0.0) { r = r + w * zoneW[k * dims.n + i]; } }
  cells[i].rain = r;
  if (r > 0.0) {
    // SCS curve number: Q(P) = (P - 0.2S)^2 / (P + 0.8S); this step's runoff is Q(P+dP) - Q(P)
    let rr = r * dt;
    let S = st.soilS; let Ia = 0.2 * S;
    let p1 = cells[i].cumRain + rr;
    cells[i].cumRain = p1;
    var q1 = 0.0;
    if (p1 > Ia) { q1 = ((p1 - Ia) * (p1 - Ia)) / (p1 - Ia + S); }
    let runoff = q1 - cells[i].cumQ;
    cells[i].cumQ = q1;
    v = v + runoff;
    acc[i].rain = acc[i].rain + rr;
    acc[i].soak = acc[i].soak + (rr - runoff);
  }
  if (v > 0.0) {
    let cap = st.inlet * gl[O_OBF + st.district] * dt;
    if (cap > 0.0) {
      let take = min(v, cap);
      v = v - take;
      acc[i].inflow = acc[i].inflow + take;
      acc[i].drain = acc[i].drain + take;
    }
  }
  // pumping stations take new flood water (above the level they pump down to) out to the rivers
  let pm = pumps[i];
  if (pm.x > 0.0 && v > pm.y) {
    let take = min(v - pm.y, pm.x * dt);
    v = v - take;
    acc[i].pumped = acc[i].pumped + take;
  }
  setV(i, v);
}`;

// water held at the edge of a detailed area by the coarser level around it
const BOUNDARY = COMMON + GL_RO + CELLS_RW + TABLE_FNS + /* wgsl */ `
struct Bnd { cell: u32, l0: f32, l1: f32, pad: f32 };
@group(0) @binding(5) var<storage, read> bnd: array<Bnd>;
@group(0) @binding(6) var<storage, read_write> acc: array<Acc>;
@compute @workgroup_size(${WG}) fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let m = gid.x;
  if (m >= u32(gl[O_nb])) { return; }
  let dt = gl[O_dt];
  if (dt <= 0.0) { return; }
  let t = gl[O_e];
  let t0 = gl[O_bT0]; let t1 = gl[O_bT1];
  var a = 0.0;
  if (t1 > t0) { a = clamp((t - t0) / (t1 - t0), 0.0, 1.0); }
  let b = bnd[m];
  if (b.l0 < -50.0 && b.l1 < -50.0) { return; }
  var lv = b.l0 * (1.0 - a) + b.l1 * a;
  if (b.l0 < -50.0) { lv = b.l1; } else if (b.l1 < -50.0) { lv = b.l0; }
  let i = b.cell;
  if (stat[i].fixed != 0u || lv <= cells[i].eta) { return; }
  let goal = volumeFor(i, lv);
  if (goal > cells[i].V) { acc[i].bnd = acc[i].bnd + (goal - cells[i].V); setV(i, goal); }
}`;

// full canals spill back onto the streets (depth per district set by the district kernel)
const SPILL = COMMON + GL_RO + CELLS_RW + TABLE_FNS + /* wgsl */ `
@compute @workgroup_size(${WG}) fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>) {
  let i = cellIndex(gid, nwg);
  if (i >= dims.n) { return; }
  let d = stat[i].spill;
  if (d == 0u) { return; }
  let add = gl[O_OSP + d];
  if (add > 0.0) { setV(i, cells[i].V + add); }
}`;

// flood timing per breakpoint height and causes, every 60 s of simulated time
const STATS = COMMON + GL_RO + CELLS_RW + /* wgsl */ `
@group(0) @binding(5) var<storage, read_write> bands: array<vec2<f32>>; // first time under > 10 cm (-1 never), time spent
@group(0) @binding(6) var<storage, read_write> causes: array<u32>;
fn addCause(i: u32, c: u32, w: u32) { let k = i * 5u + c; causes[k] = min(causes[k] + w, 65535u); }
@compute @workgroup_size(${WG}) fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>) {
  if (gl[O_statsFlag] < 0.5) { return; }
  let i = cellIndex(gid, nwg);
  if (i >= dims.n) { return; }
  let st = stat[i];
  if (st.fixed != 0u || st.sN == 0u) { return; }
  let lv = cells[i].eta;
  let M = dims.M; let base = i * M;
  let t = gl[O_T0] + gl[O_eNew]; let elapsed = gl[O_statsElapsed];
  for (var k = 0u; k < M; k = k + 1u) {
    if (lv <= tab[base + k].w + FLOOD_DEPTH) { break; }
    if (bands[base + k].x < 0.0) { bands[base + k].x = t; }
    bands[base + k].y = bands[base + k].y + elapsed;
  }
  // blame the cause while the water is rising (that is when the problem happens)
  if (lv > st.zRef + 0.05 && lv > cells[i].prev + 0.002) {
    let d = st.district;
    if (d != 0u) {
      let S = st.soilS; let P = cells[i].cumRain; let Ia = 0.2 * S;
      var sh = 0.0;
      if (P > Ia) { let rr = S / (P - Ia + S); sh = 1.0 - rr * rr; }
      let rainRunoff = cells[i].rain * sh;
      var hit = false;
      if (st.nearRiver != 0u) { addCause(i, 3u, 4u); hit = true; }
      if (gl[O_OBF + d] < 0.5) { addCause(i, select(2u, 3u, gl[O_pumpEff] < 0.85), 2u); hit = true; }
      if (rainRunoff > gl[O_OPC + d] * 0.98) { addCause(i, 0u, 3u); hit = true; }
      else if (rainRunoff > gl[O_OIC + d]) { addCause(i, 1u, 3u); hit = true; }
      if (!hit) { addCause(i, 4u, 1u); }
    }
  }
  cells[i].prev = lv;
}`;

// sums per district over a batch (cells listed district by district), then the per-cell sums are cleared
const REDUCE = COMMON + GL_RO + /* wgsl */ `
@group(0) @binding(2) var<storage, read_write> acc: array<Acc>;
@group(0) @binding(3) var<storage, read> perm: array<u32>;
@group(0) @binding(4) var<storage, read> offs: array<u32>;
@group(0) @binding(5) var<storage, read_write> ring: array<f32>;
var<workgroup> part: array<f32, ${256 * 8}>;
@compute @workgroup_size(256) fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_id) lid: vec3<u32>) {
  _ = dims.n;
  let d = wid.x;
  let a = offs[d]; let b = offs[d + 1u];
  var s = array<f32, 8>(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  for (var m = a + lid.x; m < b; m = m + 256u) {
    let i = perm[m];
    let c = acc[i];
    s[0] = s[0] + c.inflow; s[1] = s[1] + c.rain; s[2] = s[2] + c.soak; s[3] = s[3] + c.drain; s[4] = s[4] + c.river; s[5] = s[5] + c.outV; s[6] = s[6] + c.bnd; s[7] = s[7] + c.pumped;
    acc[i] = Acc(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  }
  for (var k = 0u; k < 8u; k = k + 1u) { part[lid.x * 8u + k] = s[k]; }
  workgroupBarrier();
  var w = 128u;
  loop {
    if (w == 0u) { break; }
    if (lid.x < w) { for (var k = 0u; k < 8u; k = k + 1u) { part[lid.x * 8u + k] = part[lid.x * 8u + k] + part[(lid.x + w) * 8u + k]; } }
    workgroupBarrier();
    w = w / 2u;
  }
  if (lid.x == 0u) {
    let slot = min(u32(gl[O_batchIdx]), MAX_SLOTS - 1u) * SLOT;
    for (var k = 0u; k < 7u; k = k + 1u) { ring[slot + d * SLOT_D + k] = part[k]; }
    ring[slot + d * SLOT_D + 9u] = part[7]; // pumped by stations
  }
}`;

// the canal system of every district over one batch: storage, pumps, links between districts, overflow
const DISTRICT = COMMON + GL_RW + /* wgsl */ `
@group(0) @binding(2) var<storage, read_write> ring: array<f32>;
@group(0) @binding(3) var<storage, read> dpar: array<vec4<f32>>; // pump capacity (m3/s), canal capacity (m3), overflow cells, 0
@group(0) @binding(4) var<storage, read> links: array<vec4<f32>>; // district a, district b, weight, 0
@compute @workgroup_size(${MAX_DISTRICTS}) fn main(@builtin(local_invocation_id) lid: vec3<u32>) {
  let d = lid.x;
  let nd = dims.nd;
  let slot = min(u32(gl[O_batchIdx]), MAX_SLOTS - 1u) * SLOT;
  let T = gl[O_eNew] - gl[O_batchStart];
  let area = gl[O_area];
  let live = d >= 1u && d < nd && T > 0.0;
  var pumped = 0.0;
  var spilled = 0.0;
  gl[O_OSP + d] = 0.0;
  if (live) {
    let st = gl[O_OST + d] + ring[slot + d * SLOT_D] * area;
    pumped = min(st, dpar[d].x * gl[O_pumpEff] * T);
    gl[O_OST + d] = st - pumped;
    gl[O_OPN + d] = pumped / T;
  }
  storageBarrier();
  if (d == 0u && T > 0.0) {
    let nl = u32(gl[O_nLinks]);
    for (var li = 0u; li < nl; li = li + 1u) {
      let l = links[li]; let a = u32(l.x); let b = u32(l.y);
      let ca = dpar[a].y; let cb = dpar[b].y;
      var mv = 0.0;
      if (ca > 0.0 && cb > 0.0) {
        let sa = gl[O_OST + a]; let sb = gl[O_OST + b];
        mv = (sa / ca - sb / cb) * min(ca, cb) * l.z * (T / 7200.0);
        if (mv > 0.0) { mv = min(mv, sa); } else { mv = max(mv, -sb); }
        gl[O_OST + a] = sa - mv;
        gl[O_OST + b] = sb + mv;
      }
      ring[slot + MAX_D * SLOT_D + li] = mv;
    }
  }
  storageBarrier();
  if (live) {
    let cap = dpar[d].y;
    let excess = gl[O_OST + d] - cap;
    if (excess > 0.0) {
      gl[O_OST + d] = cap;
      if (dpar[d].z > 0.0) { gl[O_OSP + d] = excess / (dpar[d].z * area); spilled = excess; }
    }
  }
  if (d >= 1u && d < nd) {
    let cap = dpar[d].y;
    var fl = 1.0;
    if (cap > 0.0) { fl = gl[O_OST + d] / cap; }
    gl[O_OBF + d] = clamp((1.0 - fl) / 0.08, 0.0, 1.0);
  }
  ring[slot + d * SLOT_D + 7u] = pumped;
  ring[slot + d * SLOT_D + 8u] = spilled;
  storageBarrier();
  if (d == 0u) {
    ring[slot + SLOT - 4u] = T;
    gl[O_batchStart] = gl[O_eNew];
    gl[O_batchIdx] = gl[O_batchIdx] + 1.0;
  }
}`;

// water levels of the cells around a detailed area, for its edge (-99: dry or river)
const GATHER = COMMON + /* wgsl */ `
@group(0) @binding(1) var<storage, read> cells: array<Cell>;
@group(0) @binding(2) var<storage, read> stat: array<Stat>;
@group(0) @binding(3) var<storage, read> idx: array<u32>;
@group(0) @binding(4) var<storage, read_write> outL: array<f32>;
@compute @workgroup_size(${WG}) fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  _ = dims.n;
  let m = gid.x;
  if (m >= arrayLength(&idx) || m >= arrayLength(&outL)) { return; }
  let c = idx[m];
  if (c >= dims.n) { return; }
  outL[m] = select(cells[c].eta, -99.0, stat[c].fixed != 0u || cells[c].V <= 1e-4);
}`;

// ---------------------------------------------------------------- device and kernels
type Kernel = 'clock' | 'flux' | 'cont' | 'bnd' | 'spill' | 'stats' | 'reduce' | 'district' | 'gather';
const SOURCES: Record<Kernel, string> = { clock: CLOCK, flux: FLUX, cont: CONTINUITY, bnd: BOUNDARY, spill: SPILL, stats: STATS, reduce: REDUCE, district: DISTRICT, gather: GATHER };
const pipelines = new WeakMap<GPUDevice, Record<Kernel, GPUComputePipeline>>();

/** A GPU device for the flood engine with its kernels compiled, or null where WebGPU is missing or fails. */
export async function floodGpu(): Promise<GPUDevice | null> {
  try {
    const gpu = (globalThis.navigator as Navigator | undefined)?.gpu;
    if (!gpu) return null;
    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    const L = adapter.limits;
    const device = await adapter.requestDevice({
      requiredLimits: { maxStorageBufferBindingSize: L.maxStorageBufferBindingSize, maxBufferSize: L.maxBufferSize },
    });
    device.pushErrorScope('validation');
    const entries = await Promise.all(
      (Object.keys(SOURCES) as Kernel[]).map(async (k) => {
        const module = device.createShaderModule({ code: SOURCES[k], label: k });
        return [k, await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' }, label: k })] as const;
      }),
    );
    const err = await device.popErrorScope();
    if (err) throw new Error(err.message);
    pipelines.set(device, Object.fromEntries(entries) as Record<Kernel, GPUComputePipeline>);
    if (typeof device.addEventListener === 'function') device.addEventListener('uncapturederror', (e) => console.warn('GPU error:', (e as GPUUncapturedErrorEvent).error.message));
    return device;
  } catch (err) {
    console.warn('Flood engine stays on the CPU:', err);
    return null;
  }
}

const STORAGE = 0x80, COPY_SRC = 0x04, COPY_DST = 0x08, UNIFORM = 0x40, MAP_READ = 0x01; // GPUBufferUsage

function makeBuffer(device: GPUDevice, data: ArrayBufferView | number, usage: number, label?: string): GPUBuffer {
  const size = typeof data === 'number' ? data : data.byteLength;
  const b = device.createBuffer({ size: Math.max(16, Math.ceil(size / 16) * 16), usage, mappedAtCreation: typeof data !== 'number', label });
  if (typeof data !== 'number') {
    new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    b.unmap();
  }
  return b;
}

/** Storage tables and face sills of a level on the GPU, built once per level and reused by every run on it. */
const levelBuffers = new WeakMap<Level, { device: GPUDevice; tab: GPUBuffer; sills: GPUBuffer }>();
export function levelOnGpu(device: GPUDevice, g: Level) {
  const have = levelBuffers.get(g);
  if (have && have.device === device) return have;
  const n = g.n, M = g.M;
  const tab = new Float32Array(n * M * 4);
  for (let i = 0; i < n; i++) {
    const b = i * M;
    for (let k = 0; k < M; k++) {
      const j = b + k, o = j * 4;
      tab[o] = g.tEta[j]; tab[o + 1] = g.tVol[j]; tab[o + 3] = g.sEta[j];
      if (k < M - 1) { const dv = g.tVol[j + 1] - g.tVol[j]; tab[o + 2] = dv > 0 ? (g.tEta[j + 1] - g.tEta[j]) / dv : 0; }
      else tab[o + 2] = 1 / g.top[i];
    }
  }
  const sills = new Float32Array(g.sillX.length + g.sillY.length);
  sills.set(g.sillX);
  sills.set(g.sillY, g.sillX.length);
  const out = { device, tab: makeBuffer(device, tab, STORAGE, 'tables'), sills: makeBuffer(device, sills, STORAGE, 'sills') };
  levelBuffers.set(g, out);
  return out;
}

// ---------------------------------------------------------------- the engine
type Groups = Record<'clock' | 'spill' | 'stats' | 'reduce' | 'district', GPUBindGroup> & { flux: GPUBindGroup[]; cont: GPUBindGroup[]; bnd: GPUBindGroup | null };

export class GpuFloodEngine extends FloodEngine {
  readonly device: GPUDevice;
  private pipes: Record<Kernel, GPUComputePipeline>;
  private own: GPUBuffer[] = [];
  private dimsBuf: GPUBuffer;
  private glBuf: GPUBuffer;
  private fdmBuf: GPUBuffer;
  private cellBuf: GPUBuffer;
  private statBuf: GPUBuffer;
  private bandBuf: GPUBuffer;
  private causeBuf: GPUBuffer;
  private ringBuf: GPUBuffer;
  private bndBuf: GPUBuffer | null = null;
  private pumpBuf: GPUBuffer;
  private readBack: GPUBuffer;
  private groups: Groups;
  private parity = 0; // which of the two face-flow buffers holds the latest flows
  private cellGrid: [number, number];
  private faceGrid: [number, number];
  private dtCfl: number;
  private bndKey = '';
  private gatherCache: { parent: Uint32Array; out: GPUBuffer; read: GPUBuffer; group: GPUBindGroup; count: number } | null = null;
  lost: string | null = null;

  constructor(device: GPUDevice, level: Level, config: EngineConfig) {
    super(level, config);
    const pipes = pipelines.get(device);
    if (!pipes) throw new Error('GPU kernels are not ready');
    this.device = device;
    this.pipes = pipes;
    device.lost.then((info) => { this.lost = info.message || 'GPU device lost'; });
    const g = this.g, c = this.c, n = this.n, nd = c.districts.length;
    const { nx, ny, M } = g;
    if (nd > MAX_DISTRICTS) throw new Error('Too many districts for the GPU engine');
    if (c.rain.length > MAX_ZONES) throw new Error('Too many rain zones for the GPU engine');
    if (c.links.length > MAX_LINKS) throw new Error('Too many canal links for the GPU engine');
    const nFaces = (nx + 1) * ny + nx * (ny + 1);
    const grid = (count: number): [number, number] => {
      const groups = Math.ceil(count / WG), max = device.limits.maxComputeWorkgroupsPerDimension;
      return groups <= max ? [groups, 1] : [max, Math.ceil(groups / max)];
    };
    this.cellGrid = grid(n);
    this.faceGrid = grid(nFaces);
    this.dtCfl = Math.min(c.dtMax, (0.7 * Math.min(g.dx, g.dy)) / Math.sqrt(G * 0.05));
    const buf = (data: ArrayBufferView | number, usage: number, label: string) => { const b = makeBuffer(device, data, usage, label); this.own.push(b); return b; };

    // sizes and shared numbers
    const dims = new ArrayBuffer(32), dv = new DataView(dims);
    [nx, ny, n, M, g.L].forEach((v, k) => dv.setUint32(k * 4, v, true));
    dv.setFloat32(20, g.dx, true); dv.setFloat32(24, g.dy, true); dv.setUint32(28, nd, true);
    this.dimsBuf = buf(new Uint8Array(dims), UNIFORM, 'dims');
    const gl = new Float32Array(GLOBALS_WORDS);
    gl[O.dtMax] = c.dtMax; gl[O.minD] = Math.min(g.dx, g.dy); gl[O.manning] = c.manning; gl[O.pumpEff] = this.pumpEff;
    gl[O.nz] = c.rain.length; gl[O.area] = this.cellArea; gl[O.nLinks] = c.links.length;
    c.rain.forEach((z, k) => { gl[OZ + k * 4] = z.start; gl[OZ + k * 4 + 1] = z.duration; gl[OZ + k * 4 + 2] = z.rate; gl[OZ + k * 4 + 3] = z.profile === 'peak' ? 1 : 0; });
    for (let d = 0; d < nd; d++) {
      const dd = c.districts[d];
      gl[OPC + d] = dd.pipeCapClean; gl[OIC + d] = dd.inletCap; gl[OST + d] = this.storage[d];
      const fill = dd.storageCap > 0 ? this.storage[d] / dd.storageCap : 1;
      gl[OBF + d] = d === 0 ? 1 : Math.max(0, Math.min(1, (1 - fill) / 0.08));
    }
    this.glBuf = buf(gl, STORAGE | COPY_DST | COPY_SRC, 'globals');
    this.fdmBuf = buf(4, STORAGE | COPY_SRC, 'deepest face');

    // cells (changing)
    const cell = new ArrayBuffer(n * 48), cf = new Float32Array(cell), cu = new Uint32Array(cell);
    for (let i = 0; i < n; i++) {
      const o = i * 12;
      cf[o] = this.V[i]; cf[o + 1] = this.eta[i]; cf[o + 2] = this.segLo[i]; cf[o + 3] = Math.min(this.segHi[i], 3e38); cf[o + 4] = this.segE[i]; cf[o + 5] = this.segS[i];
      cf[o + 6] = this.maxV[i]; cf[o + 7] = this.cumRain[i]; cf[o + 8] = this.cumQ[i]; cf[o + 9] = 0; cf[o + 10] = this.prevEta[i]; cu[o + 11] = this.seg[i];
    }
    this.cellBuf = buf(cf, STORAGE | COPY_SRC, 'cells');
    // cells (fixed)
    const spillOf = new Uint32Array(n);
    this.spillCells.forEach((list, d) => { if (d) for (const i of list) spillOf[i] = d; });
    const stat = new ArrayBuffer(n * 48), sf = new Float32Array(stat), su = new Uint32Array(stat);
    for (let i = 0; i < n; i++) {
      const o = i * 12;
      sf[o] = this.soilS[i]; sf[o + 1] = this.inletBase[i]; su[o + 2] = g.district[i]; su[o + 3] = this.fixed[i]; sf[o + 4] = g.sig[i]; sf[o + 5] = g.zLow[i];
      su[o + 6] = spillOf[i]; su[o + 7] = this.nearRiverOverflow(i) ? 1 : 0; su[o + 8] = g.sN[i]; sf[o + 9] = g.zRef[i]; sf[o + 10] = g.top[i];
      sf[o + 11] = this.fixed[i] ? 0 : (c.sources?.[i] ?? 0);
    }
    this.statBuf = buf(sf, STORAGE, 'cell constants');
    const { tab, sills } = levelOnGpu(device, g);
    const q = new Float32Array(nFaces);
    const qa = buf(q, STORAGE, 'flows A'), qb = buf(q, STORAGE, 'flows B');
    const acc = buf(n * 32, STORAGE, 'batch sums');
    // rain: each zone's weight per cell (1 inside the zone, the painted rate for painted rain)
    const zw = new Float32Array(Math.max(1, c.rain.length) * n);
    c.rain.forEach((z, k) => {
      const o = k * n;
      if (z.rateMap) for (let i = 0; i < n; i++) zw[o + i] = z.rateMap[i] > 0 ? z.rateMap[i] : 0;
      else if (!z.mask) zw.fill(1, o, o + n);
      else for (let i = 0; i < n; i++) zw[o + i] = z.mask[i] ? 1 : 0;
    });
    const zone = buf(zw, STORAGE, 'rain zones');
    this.pumpBuf = buf(n * 8, STORAGE | COPY_DST, 'pumping stations');
    const bands = new Float32Array(n * M * 2);
    for (let j = 0; j < n * M; j++) { bands[j * 2] = this.bandStart[j]; bands[j * 2 + 1] = this.bandTime[j]; }
    this.bandBuf = buf(bands, STORAGE | COPY_SRC, 'flood timing');
    this.causeBuf = buf(Uint32Array.from(this.causeScore), STORAGE | COPY_SRC, 'causes');
    // cells district by district, for the sums
    const counts = new Uint32Array(nd + 1);
    for (let i = 0; i < n; i++) counts[g.district[i] + 1]++;
    for (let d = 0; d < nd; d++) counts[d + 1] += counts[d];
    const perm = new Uint32Array(n), fill = counts.slice(0, nd);
    for (let i = 0; i < n; i++) perm[fill[g.district[i]]++] = i;
    const permBuf = buf(perm, STORAGE, 'cells by district'), offBuf = buf(counts, STORAGE, 'district offsets');
    this.ringBuf = buf(MAX_SLOTS * SLOT * 4, STORAGE | COPY_SRC, 'batch results');
    const dpar = new Float32Array(MAX_DISTRICTS * 4);
    for (let d = 0; d < nd; d++) { dpar[d * 4] = c.districts[d].pumpCap; dpar[d * 4 + 1] = c.districts[d].storageCap; dpar[d * 4 + 2] = d ? this.spillCells[d].length : 0; }
    const dparBuf = buf(dpar, STORAGE, 'district constants');
    const lk = new Float32Array(Math.max(1, c.links.length) * 4);
    c.links.forEach((l, k) => { lk[k * 4] = l.a; lk[k * 4 + 1] = l.b; lk[k * 4 + 2] = l.w; });
    const linkBuf = buf(lk, STORAGE, 'canal links');
    if (c.boundary) this.bndBuf = buf(c.boundary.cells.length * 16, STORAGE | COPY_DST, 'edge levels');
    this.readBack = device.createBuffer({ size: (GLOBALS_WORDS + 4 + MAX_SLOTS * SLOT) * 4, usage: MAP_READ | COPY_DST, label: 'read-back' });
    this.own.push(this.readBack);

    const bg = (k: Kernel, bufs: GPUBuffer[]) => device.createBindGroup({ layout: this.pipes[k].getBindGroupLayout(0), entries: bufs.map((buffer, binding) => ({ binding, resource: { buffer } })) });
    const D = this.dimsBuf, GL = this.glBuf, C = this.cellBuf, S = this.statBuf;
    this.groups = {
      clock: bg('clock', [D, GL, this.fdmBuf]),
      // parity p: flows read from buffer p, written to the other one (and the water balance reads that one)
      flux: [bg('flux', [D, GL, this.fdmBuf, C, S, sills, qa, qb]), bg('flux', [D, GL, this.fdmBuf, C, S, sills, qb, qa])],
      cont: [bg('cont', [D, GL, C, S, tab, qb, acc, zone, this.pumpBuf]), bg('cont', [D, GL, C, S, tab, qa, acc, zone, this.pumpBuf])],
      bnd: this.bndBuf ? bg('bnd', [D, GL, C, S, tab, this.bndBuf, acc]) : null,
      spill: bg('spill', [D, GL, C, S, tab]),
      stats: bg('stats', [D, GL, C, S, tab, this.bandBuf, this.causeBuf]),
      reduce: bg('reduce', [D, GL, acc, permBuf, offBuf, this.ringBuf]),
      district: bg('district', [D, GL, this.ringBuf, dparBuf, linkBuf]),
    };
  }

  // ---------------------------------------------------------------- running
  /** Turns pumps on (see FloodEngine.setPumps). */
  override setPumps(rate: Float32Array, base: Float32Array) {
    super.setPumps(rate, base);
    const d = new Float32Array(this.n * 2);
    for (let i = 0; i < this.n; i++) { d[i * 2] = rate[i]; d[i * 2 + 1] = base[i]; }
    this.device.queue.writeBuffer(this.pumpBuf, 0, d);
  }

  /** Synchronous stepping is not available on the GPU. */
  override advance(): void { throw new Error('Use advanceAsync with the GPU engine'); }

  private setGlobals(word: number, values: number[]) { this.device.queue.writeBuffer(this.glBuf, word * 4, new Float32Array(values)); }

  /** Advance the simulation until time `until` (seconds). */
  async advanceAsync(until: number) {
    const dev = this.device, c = this.c, P = this.pipes, G0 = this.groups;
    while (this.t < until - 1e-3) {
      if (this.lost) throw new Error(`Graphics card stopped: ${this.lost}`);
      const t0 = this.t;
      const len = Math.min(until - t0, MAX_SLOTS * BATCH);
      const nBatch = Math.max(1, Math.ceil(len / BATCH - 1e-6));
      // the chunk's clock starts at 0 (precise in 32-bit floats); T0 places it in the run
      this.setGlobals(O.e, [0, 0, 0]);
      this.setGlobals(O.T0, [t0, 0, 0]);
      this.setGlobals(O.chunkEnd, [len]);
      // the two latest water levels from the coarser level around a detailed area
      const b = c.boundary;
      let nbCells = 0;
      if (b && this.bndBuf && b.times.length) {
        const k1 = b.times.length - 1, k0 = Math.max(0, k1 - 1);
        const key = `${b.times[k0]}|${b.times[k1]}`;
        nbCells = b.cells.length;
        if (key !== this.bndKey) {
          const data = new ArrayBuffer(nbCells * 16), df = new Float32Array(data), du = new Uint32Array(data);
          for (let m = 0; m < nbCells; m++) { du[m * 4] = b.cells[m]; df[m * 4 + 1] = b.levels[k0][m]; df[m * 4 + 2] = b.levels[k1][m]; }
          dev.queue.writeBuffer(this.bndBuf, 0, data);
          this.bndKey = key;
        }
        // interpolation times relative to this chunk
        this.setGlobals(O.bT0, [b.times[k0] - t0, b.times[k1] - t0, nbCells]);
      }
      const bytes = (GLOBALS_WORDS + 4 + nBatch * SLOT) * 4;
      dev.pushErrorScope('validation');
      for (let j = 0; j < nBatch; j++) {
        const bEnd = Math.min(len, (j + 1) * BATCH);
        this.setGlobals(O.batchEnd, [bEnd]);
        // enough steps for the batch at the current step length, with room to spare (extra steps do nothing)
        const steps = Math.min(400, Math.ceil((bEnd - j * BATCH) / Math.min(this.dtCfl * 0.7, bEnd - j * BATCH)) + 2);
        const enc = dev.createCommandEncoder();
        const pass = enc.beginComputePass();
        for (let s = 0; s < steps; s++) {
          pass.setPipeline(P.clock); pass.setBindGroup(0, G0.clock); pass.dispatchWorkgroups(1);
          pass.setPipeline(P.flux); pass.setBindGroup(0, G0.flux[this.parity]); pass.dispatchWorkgroups(...this.faceGrid);
          pass.setPipeline(P.cont); pass.setBindGroup(0, G0.cont[this.parity]); pass.dispatchWorkgroups(...this.cellGrid);
          if (G0.bnd && nbCells) { pass.setPipeline(P.bnd); pass.setBindGroup(0, G0.bnd); pass.dispatchWorkgroups(Math.ceil(nbCells / WG)); }
          pass.setPipeline(P.stats); pass.setBindGroup(0, G0.stats); pass.dispatchWorkgroups(...this.cellGrid);
          this.parity ^= 1;
        }
        pass.setPipeline(P.reduce); pass.setBindGroup(0, G0.reduce); pass.dispatchWorkgroups(c.districts.length);
        pass.setPipeline(P.district); pass.setBindGroup(0, G0.district); pass.dispatchWorkgroups(1);
        pass.setPipeline(P.spill); pass.setBindGroup(0, G0.spill); pass.dispatchWorkgroups(...this.cellGrid);
        pass.end();
        if (j === nBatch - 1) {
          enc.copyBufferToBuffer(this.glBuf, 0, this.readBack, 0, GLOBALS_WORDS * 4);
          enc.copyBufferToBuffer(this.fdmBuf, 0, this.readBack, GLOBALS_WORDS * 4, 4);
          enc.copyBufferToBuffer(this.ringBuf, 0, this.readBack, (GLOBALS_WORDS + 4) * 4, nBatch * SLOT * 4);
        }
        dev.queue.submit([enc.finish()]);
      }
      const err = dev.popErrorScope();
      await this.readBack.mapAsync(1, 0, bytes);
      const raw = this.readBack.getMappedRange(0, bytes).slice(0);
      this.readBack.unmap();
      const e = await err;
      if (e) throw new Error(`GPU: ${e.message}`);
      this.afterChunk(new Float32Array(raw), t0, len);
    }
  }

  /** Takes in a chunk's results: clock, canal storage, and the per-batch district sums (added up in double). */
  private afterChunk(r: Float32Array, t0: number, len: number) {
    const c = this.c, nd = c.districts.length, area = this.cellArea, tot = this.totals;
    const reached = r[O.eNew];
    this.t = Math.abs(reached - len) < 1e-3 ? t0 + len : t0 + reached;
    const steps = Math.round(r[O.steps]);
    this.accSteps += steps - this.steps;
    this.steps = steps;
    this.lastDt = r[O.lastDt];
    this.dtCfl = r[O.dtCfl];
    this.faceDepthMax = r[GLOBALS_WORDS]; // the deepest-face value is kept as the bits of a float
    for (let d = 0; d < nd; d++) { this.storage[d] = r[OST + d]; this.pumpedNow[d] = r[OPN + d]; this.backflow[d] = r[OBF + d]; }
    const nb = Math.min(Math.round(r[O.batchIdx]), MAX_SLOTS);
    for (let j = 0; j < nb; j++) {
      const s = GLOBALS_WORDS + 4 + j * SLOT;
      for (let d = 0; d < nd; d++) {
        const o = s + d * SLOT_D;
        tot.rain += r[o + 1] * area; tot.soaked += r[o + 2] * area; tot.drained += r[o + 3] * area; tot.river += r[o + 4] * area;
        tot.outflow += r[o + 5]; tot.inflow += r[o + 6] * area; tot.pumped += r[o + 9] * area;
        if (d === 0) { tot.sink += r[o] * area; continue; } // drains outside Bangkok: the water leaves the model
        this.accIn[d] += r[o] * area;
        this.accPump[d] += r[o + 7]; tot.pumped += r[o + 7];
        this.accSpill[d] += r[o + 8]; tot.spilled += r[o + 8];
      }
      for (let li = 0; li < c.links.length; li++) this.accLink[li] += r[s + MAX_DISTRICTS * SLOT_D + li];
      this.accT += r[s + SLOT - 4];
    }
    // the next chunk starts a fresh batch count
    this.setGlobals(O.batchStart, [0, 0]);
  }

  private async read(src: GPUBuffer, bytes: number) {
    const size = Math.ceil(bytes / 4) * 4;
    const dst = this.device.createBuffer({ size, usage: MAP_READ | COPY_DST });
    const enc = this.device.createCommandEncoder();
    enc.copyBufferToBuffer(src, 0, dst, 0, size);
    this.device.queue.submit([enc.finish()]);
    await dst.mapAsync(1);
    const out = dst.getMappedRange().slice(0);
    dst.unmap();
    dst.destroy();
    return out;
  }

  /** Copies the water on the GPU into the engine's arrays (before a snapshot). */
  async pull() {
    const cf = new Float32Array(await this.read(this.cellBuf, this.n * 48));
    for (let i = 0; i < this.n; i++) {
      const o = i * 12;
      this.V[i] = cf[o]; this.eta[i] = cf[o + 1]; this.maxV[i] = cf[o + 6]; this.rainNow[i] = cf[o + 9];
    }
    for (const i of this.fixedList) this.eta[i] = this.fixed[i] === 1 ? this.c.riverStage : this.c.seaLevel;
  }

  /** Copies the end-of-run figures (deepest water, flood timing, causes) into the engine's arrays. */
  async pullResults() {
    await this.pull();
    const M = this.g.M, n = this.n;
    const bands = new Float32Array(await this.read(this.bandBuf, n * M * 8));
    for (let j = 0; j < n * M; j++) { this.bandStart[j] = bands[j * 2]; this.bandTime[j] = bands[j * 2 + 1]; }
    const cs = new Uint32Array(await this.read(this.causeBuf, n * 5 * 4));
    for (let j = 0; j < n * 5; j++) this.causeScore[j] = cs[j];
  }

  /** Water levels at the given cells, for the edge of a detailed area (-99 where dry or river). */
  async edgeLevels(parent: Uint32Array): Promise<Float32Array> {
    const dev = this.device;
    let gc = this.gatherCache;
    if (!gc || gc.parent !== parent) {
      const count = Math.max(4, parent.length);
      const padded = new Uint32Array(count).fill(0xffffffff);
      padded.set(parent);
      const idx = makeBuffer(dev, padded, STORAGE), out = makeBuffer(dev, count * 4, STORAGE | COPY_SRC);
      const read = dev.createBuffer({ size: count * 4, usage: MAP_READ | COPY_DST });
      this.own.push(idx, out, read);
      const group = dev.createBindGroup({ layout: this.pipes.gather.getBindGroupLayout(0), entries: [this.dimsBuf, this.cellBuf, this.statBuf, idx, out].map((buffer, binding) => ({ binding, resource: { buffer } })) });
      gc = this.gatherCache = { parent, out, read, group, count };
    }
    const enc = dev.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(this.pipes.gather); pass.setBindGroup(0, gc.group); pass.dispatchWorkgroups(Math.ceil(gc.count / WG));
    pass.end();
    enc.copyBufferToBuffer(gc.out, 0, gc.read, 0, gc.count * 4);
    dev.queue.submit([enc.finish()]);
    await gc.read.mapAsync(1);
    const levels = new Float32Array(gc.read.getMappedRange().slice(0, parent.length * 4));
    gc.read.unmap();
    return levels;
  }

  destroy() {
    for (const b of this.own) b.destroy();
    this.own = [];
  }
}
