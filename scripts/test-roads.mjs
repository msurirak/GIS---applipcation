// Checks the roads in the Bangkok model: the road file, the raised roads in the ground and as weirs on
// coarse cells, and the same storm with and without raised roads (water balance, flooded area, roads cut off).
// Needs public/sim/roads.bin (scripts/build-roads.mjs). Usage: node scripts/test-roads.mjs [hours]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseTerrain } from '../src/sim/terrain.ts';
import { Simulation } from '../src/sim/run.ts';
import { RAIN_PRESETS, defaultScenario } from '../src/sim/presets.ts';
import { markRaised, parseRoads, roadStatus, withRoads, ROAD_CLASSES, ROAD_STATUS } from '../src/sim/roads.ts';
import { buildLevel, cityGeom } from '../src/sim/level.ts';
import { districtSigma } from '../src/sim/scenario.ts';
import { displayGround, RenderRun } from '../src/render/flood-render.ts';
import { paintRoads, raisedGround, roadAt, RoadIndex, roadStats } from '../src/render/road-render.ts';

const SIM = path.resolve(import.meta.dirname, '..', 'public', 'sim');
const gunzip = (f) => { const b = fs.readFileSync(f); const r = b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b; return r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength); };
const meta = JSON.parse(fs.readFileSync(path.join(SIM, 'grid.json'), 'utf8'));
const fine = parseTerrain(gunzip(path.join(SIM, 'terrain.bin')));
const failures = [];
const check = (ok, what) => { if (!ok) { failures.push(what); console.log(`  FAIL ${what}`); } };

// ---- the road file
const t0 = performance.now();
const net = parseRoads(gunzip(path.join(SIM, 'roads.bin')));
const raised = markRaised(net, fine);
console.log(`roads: ${net.roads.length} roads, ${net.wayRoad.length} pieces, ${net.pix.length} pixels (~${Math.round(net.pix.length * meta.fine.dx / 1000)} km), ${raised} raised (${(100 * raised / net.pix.length).toFixed(1)}%), OSM ${net.osmDate}; read in ${(performance.now() - t0).toFixed(0)} ms`);
check(net.grid.nx === fine.nx && net.grid.ny === fine.ny, 'road grid does not match the terrain');
let jumps = 0, outside = 0;
for (let w = 0; w < net.wayRoad.length; w++) for (let k = net.wayOff[w]; k < net.wayOff[w] + net.wayLen[w]; k++) {
  const p = net.pix[k];
  if (p < 0 || p >= fine.nx * fine.ny) outside++;
  if (k > net.wayOff[w]) { const q = net.pix[k - 1], dx = Math.abs((p % fine.nx) - (q % fine.nx)), dy = Math.abs(Math.floor(p / fine.nx) - Math.floor(q / fine.nx)); if (dx > 1 || dy > 1 || (!dx && !dy)) jumps++; }
}
check(outside === 0, `${outside} road pixels outside the grid`);
check(jumps === 0, `${jumps} road steps that are not to a neighbouring pixel`);
let below = 0, tooHigh = 0;
for (let k = 0; k < net.pix.length; k++) { const up = net.z[k] - fine.z[net.pix[k]]; if (up < -1) below++; if (up > 301) tooHigh++; }
check(below === 0, `${below} road samples below the ground`);
check(tooHigh === 0, `${tooHigh} road samples more than 3 m above the ground`);
const perClass = ROAD_CLASSES.map(() => [0, 0]);
for (let w = 0; w < net.wayRoad.length; w++) { const c = net.roads[net.wayRoad[w]][3]; for (let k = net.wayOff[w]; k < net.wayOff[w] + net.wayLen[w]; k++) { perClass[c][0]++; if (net.raised[k]) perClass[c][1]++; } }
ROAD_CLASSES.forEach((c, i) => console.log(`  ${c.padEnd(13)} ${String(perClass[i][0]).padStart(8)} px, ${(100 * perClass[i][1] / Math.max(1, perClass[i][0])).toFixed(0)}% raised`));
const named = net.roads.filter((r) => r[0] || r[1] || r[2]).length;
console.log(`  named roads: ${named} of ${net.roads.length}`);

// ---- weirs on the 180 m city level
const fr = withRoads(fine, net);
const s0 = defaultScenario(), sigma = districtSigma(meta, s0);
const bare = buildLevel(fine, meta.fine, cityGeom(meta.fine), { crest: s0.river.dikeCrest, sigma });
const withR = buildLevel(fr, meta.fine, cityGeom(meta.fine), { crest: s0.river.dikeCrest, sigma });
let higher = 0, lower = 0;
for (const k of ['sillX', 'sillY']) for (let i = 0; i < bare[k].length; i++) { if (withR[k][i] > bare[k][i] + 1e-6) higher++; else if (withR[k][i] < bare[k][i] - 1e-6) lower++; }
console.log(`city level: ${higher} lane sills raised by roads, ${lower} lowered`);
check(lower === 0, `${lower} lane sills went down with roads`);
check(higher > 0, 'no lane sill was raised by the roads');

// ---- the same storm with and without raised roads
const hours = Number(process.argv[2]) || 3;
function storm(roadBanks) {
  const s = defaultScenario();
  const p = RAIN_PRESETS.find((x) => x.id === 'cloudburst') || RAIN_PRESETS[1];
  s.rainPreset = p.id; s.rain = p.zones(); s.durationH = hours; s.roadBanks = roadBanks;
  const t = performance.now();
  const sim = new Simulation(roadBanks ? fr : fine, meta, s, { mode: 'city', districts: [], factor: 2 }, 6);
  for (let k = 1; k <= 6; k++) while (sim.advanceChunk(k * sim.frameDt));
  const eng = sim.engines[0], T = eng.totals, g = eng.g;
  const surface = eng.V.reduce((a, v, i) => (eng.fixed[i] ? a : a + v), 0) * g.dx * g.dy;
  const storage = eng.storage.reduce((a, v, d) => (d ? a + v : a), 0);
  const start = eng.c.districts.reduce((a, d) => a + d.storageCap * d.initialFill, 0) - eng.c.districts[0].storageCap * eng.c.districts[0].initialFill;
  const balance = T.rain - T.soaked + start + T.inflow - (surface + storage + T.pumped + T.outflow + T.river + T.sink);
  const err = balance / Math.max(1, T.rain + T.inflow);
  const info = sim.snapshot().info;
  // depth on each road sample from the cell's water level (the render worker interpolates; the cell is enough here)
  const lvl = eng.eta, km = ROAD_STATUS.map(() => 0), f = 6;
  for (let w = 0; w < net.wayRoad.length; w++) {
    if (net.wayFlags[w] & 1) continue; // bridges
    for (let k = net.wayOff[w]; k < net.wayOff[w] + net.wayLen[w]; k++) {
      const p = net.pix[k], cx = Math.floor((p % fine.nx) / f), cy = Math.floor(Math.floor(p / fine.nx) / f);
      if (cx >= g.nx || cy >= g.ny) continue;
      const i = cy * g.nx + cx;
      if (eng.fixed[i]) continue;
      const surf = Math.max(net.z[k], (roadBanks ? fr : fine).z[p]) / 100;
      km[roadStatus(Math.max(0, lvl[i] - surf))] += meta.fine.dx / 1000;
    }
  }
  if (roadBanks) renderCheck(sim);
  console.log(`${roadBanks ? 'with raised roads' : 'bare ground      '}: ${(performance.now() - t).toFixed(0)} ms, flooded ${info.floodedKm2.toFixed(1)} km2, mass error ${(err * 100).toFixed(4)}%, roads km by status ${km.map((v) => v.toFixed(0)).join(' / ')}`);
  check(Math.abs(err) < 1e-4, `water balance off by ${(err * 100).toFixed(4)}% (${roadBanks ? 'roads' : 'bare'})`);
  return info.floodedKm2;
}
/** The render worker's road code on the last moment of a run: figures, drawing time, the road card. */
function renderCheck(sim) {
  const F = meta.fine;
  const fd = { nx: F.nx, ny: F.ny, lon0: F.lon0, lat1: F.lat1, cell: F.cell, z: fine.z, w: fine.w, d: fine.d };
  const feed = { type: 'roads', pix: net.pix, z: net.z, raised: net.raised, wayOff: net.wayOff, wayLen: net.wayLen, wayFlags: net.wayFlags, wayRoad: net.wayRoad, roadClass: Uint8Array.from(net.roads, (r) => r[3]), roadNamed: Uint8Array.from(net.roads, (r) => (r[0] || r[1] || r[2] ? 1 : 0)) };
  let t = performance.now();
  const idx = new RoadIndex(feed, F.nx, F.ny, F.dx, F.dy);
  const bank = raisedGround(displayGround(fd), idx);
  const info = sim.info();
  const run = new RenderRun(fd, bank, sim.levels.map((l, i) => ({ info: info[i], sEta: l.sEta, sN: l.sN })), sim.scenario.river.dikeCrest, []);
  run.frames[0] = sim.snapshot().stats.map((x) => x.level);
  const tIdx = performance.now() - t;
  t = performance.now();
  const st = roadStats(run, idx, 0);
  const tStats = performance.now() - t;
  const total = st.km.reduce((a, b) => a + b, 0);
  console.log(`  render worker: index ${tIdx.toFixed(0)} ms, figures ${tStats.toFixed(0)} ms; ${total.toFixed(0)} km of road, km by status ${st.km.map((v) => v.toFixed(1)).join(' / ')}, ${st.roads.length} roads listed`);
  check(Math.abs(total - net.pix.length * F.dx / 1000) / total < 0.5, 'road length in the figures is far from the pixel count');
  const name = (id) => net.roads[id][1] || net.roads[id][0] || net.roads[id][2] || '(no name)';
  for (const r of st.roads.slice(0, 6)) console.log(`    ${name(r.id)} [${ROAD_CLASSES[r.cls]}]: deepest ${r.deepest} cm, ${r.km30.toFixed(2)} km >= 30 cm, ${r.km15.toFixed(2)} km >= 15 cm at ${r.lon.toFixed(4)}, ${r.lat.toFixed(4)}`);
  // drawing: whole city zoomed out, and a 2 km window zoomed in
  for (const view of [{ kind: 'native', x0: 0, y0: 0, x1: F.nx, y1: F.ny, k: 3 }, { kind: 'native', x0: 0, y0: 0, x1: F.nx, y1: F.ny, k: 1 }, { kind: 'magnified', lon0: 100.52, lon1: 100.54, latN: 13.76, latS: 13.74, width: 900, height: 900 }]) {
    const w = view.kind === 'native' ? Math.ceil((view.x1 - view.x0) / view.k) : view.width, h = view.kind === 'native' ? Math.ceil((view.y1 - view.y0) / view.k) : view.height;
    const data = new Uint8ClampedArray(w * h * 4);
    t = performance.now();
    paintRoads(run, idx, 0, data, w, h, view);
    let painted = 0;
    for (let o = 3; o < data.length; o += 4) if (data[o]) painted++;
    console.log(`  paint ${view.kind}${view.k ? ` k=${view.k}` : ''} ${w}x${h}: ${(performance.now() - t).toFixed(0)} ms, ${painted} pixels`);
  }
  // the card for a raised main road pixel
  const k = net.raised.findIndex((v, i) => v && net.roads[net.wayRoad[0]] && i > 0);
  if (k > 0) {
    const p = net.pix[k];
    const rp = roadAt(run, idx, 0, p % F.nx, Math.floor(p / F.nx), fine.z);
    console.log('  road card:', JSON.stringify(rp));
    check(rp && rp.raised && rp.surface > rp.ground, 'road card of a raised road does not show it raised');
  }
}

const a = storm(false), b = storm(true);
console.log(`flooded area with roads / without: ${(b / Math.max(1e-9, a)).toFixed(3)}`);
check(b > 0 && a > 0, 'no flooding in the test storm');
check(b / a > 0.5 && b / a < 2, 'raised roads change the flooded area by more than a factor of 2');

console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nall road checks passed');
process.exit(failures.length ? 1 : 0);
