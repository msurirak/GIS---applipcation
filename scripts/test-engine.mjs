// Runs the flood engine headless and checks it. Any failed check makes the script exit with an error.
// Usage: node scripts/test-engine.mjs [presetId | fine | paint | lod | tables ...]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { CAUSES, NO_LEVEL } from '../src/sim/engine.ts';
import { levelOf, volumeAt, shareBelow, levelMetres } from '../src/sim/level.ts';
import { encodeRun, decodeRun } from '../src/sim/runfile.ts';
import { parseTerrain } from '../src/sim/terrain.ts';
import { Simulation } from '../src/sim/run.ts';
import { RAIN_PRESETS, defaultScenario, D, newZoneId } from '../src/sim/presets.ts';

const SIM = path.resolve(import.meta.dirname, '..', 'public', 'sim');
const meta = JSON.parse(fs.readFileSync(path.join(SIM, 'grid.json'), 'utf8'));
const packed = fs.readFileSync(path.join(SIM, 'terrain.bin'));
const raw = zlib.gunzipSync(packed);
const fine = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const name = (id) => meta.districts[id - 1].en;
const failures = [];
const fmt = (v) => (v / 1e6).toFixed(2) + 'M';
const want = process.argv.slice(2);
const wants = (k) => !want.length || want.includes(k);

function check(label, ok, what) { if (!ok) { failures.push(`${label}: ${what}`); console.log(`  FAIL ${what}`); } }

/** Mass balance and sanity of one level after a run. */
function checkLevel(label, eng) {
  const T = eng.totals;
  const start = eng.c.districts.reduce((s, d) => s + d.storageCap * d.initialFill, 0) - eng.c.districts[0].storageCap * eng.c.districts[0].initialFill;
  const surface = eng.V.reduce((s, v, i) => (eng.fixed[i] ? s : s + v), 0) * eng.g.dx * eng.g.dy;
  const storage = eng.storage.reduce((s, v, d) => (d ? s + v : s), 0);
  const balance = T.rain - T.soaked + start + T.inflow - (surface + storage + T.pumped + T.outflow + T.river + T.sink);
  const scale = Math.max(1, T.rain + T.inflow);
  console.log(`  ${label}: rain ${fmt(T.rain)} soaked ${fmt(T.soaked)} drained ${fmt(T.drained)} pumped ${fmt(T.pumped)} spilled ${fmt(T.spilled)} edge-in ${fmt(T.inflow)} edge-out ${fmt(T.outflow)} river ${fmt(T.river)} | end surface ${fmt(surface)} canals ${fmt(storage)} | mass error ${(balance / scale * 100).toFixed(4)}%`);
  check(label, Math.abs(balance) <= scale * 1e-4, `water balance off by ${(balance / scale * 100).toFixed(4)}%`);
  let bad = 0, neg = 0, badEta = 0;
  const g = eng.g;
  for (let i = 0; i < eng.n; i++) {
    const v = eng.V[i];
    if (!Number.isFinite(v)) bad++; else if (v < 0) neg++;
    if (!eng.fixed[i] && (!Number.isFinite(eng.eta[i]) || Math.abs(levelOf(g, i, v) - eng.eta[i]) > 1e-6)) badEta++;
  }
  check(label, bad === 0, `${bad} cells with invalid water`);
  check(label, neg === 0, `${neg} cells with negative water`);
  check(label, badEta === 0, `${badEta} cells whose level does not match their volume`);
  for (const f of eng.frame().districtFill) check(label, f >= -1e-6 && f <= 1 + 1e-6, `canal fill outside 0-100% (${f})`);
  // deepest water on land (at the 10th-percentile height of each cell) should stay believable
  const ml = eng.maxLevel(), deep = [];
  for (let i = 0; i < eng.n; i++) if (!eng.fixed[i] && g.sN[i] && g.district[i] && ml[i] > -32000) deep.push(ml[i] / 100 - g.zRef[i]);
  deep.sort((a, b) => a - b);
  const p999 = deep.length ? deep[Math.floor(deep.length * 0.999)] : 0;
  check(label, p999 < 2.5, `depth spikes: 99.9th percentile of deepest water is ${p999.toFixed(2)} m`);
  return { p999 };
}

/** Runs a scenario on one or two levels and prints a summary. */
function run(label, scenario, area = { mode: 'city', districts: [], factor: 2 }, frames = 24, keep = null) {
  const t0 = performance.now();
  const sim = new Simulation(fine, meta, scenario, area, frames);
  const build = performance.now() - t0;
  let peak = { t: 0, km2: 0 }, peakShare = new Float32Array(meta.districts.length + 1);
  if (keep) { const s0 = sim.snapshot(); keep.frames.push(s0.stats.map((x) => x.level)); keep.infos.push(s0.info); }
  for (let k = 1; k <= frames; k++) {
    sim.advance(k * sim.frameDt);
    const { info, stats } = sim.snapshot();
    if (keep) { keep.frames.push(stats.map((x) => x.level)); keep.infos.push(info); }
    if (info.floodedKm2 > peak.km2) peak = { t: info.t / 3600, km2: info.floodedKm2 };
    for (let d = 1; d < peakShare.length; d++) peakShare[d] = Math.max(peakShare[d], info.districtFlooded[d]);
  }
  const ms = performance.now() - t0;
  const lv = sim.levels.map((l, i) => `${l.name} ${levelMetres(l.factor, l.sub)} m ${l.nx}x${l.ny} ${sim.engines[i].steps} steps`).join(', ');
  console.log(`\n=== ${label}: ${lv} | build ${(build / 1000).toFixed(2)} s, total ${(ms / 1000).toFixed(1)} s`);
  for (let i = 0; i < sim.engines.length; i++) checkLevel(sim.levels[i].name, sim.engines[i]);
  console.log(`  peak flooded ${peak.km2.toFixed(1)} km² at ${peak.t.toFixed(1)} h (focus area)`);
  const top = [...sim.focus].map((d) => [d, peakShare[d]]).sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log('  most flooded:', top.map(([d, s]) => `${name(d)} ${(s * 100).toFixed(0)}%`).join(', '));
  const res = sim.results(), sum = sim.summary(res);
  console.log(`  deepest ${sum.deepest.toFixed(2)} m; causes: ${CAUSES.map((c, i) => `${c} ${(sum.causeShare[i] * 100).toFixed(0)}%`).join(', ')}`);
  return { sim, peakShare, peak, ms };
}

// ---------------------------------------------------------------- 1. storage tables are consistent
if (wants('tables')) {
  console.log('\n=== subgrid tables');
  const s = defaultScenario();
  const sim = new Simulation(fine, meta, s, { mode: 'detail', districts: [D.LatPhrao], factor: 3 }, 4);
  for (const g of sim.levels) {
    let worst = 0, mono = 0, share = 0;
    for (let i = 0; i < g.n; i += 7) {
      if (g.fixed[i]) continue;
      let prev = -Infinity, prevS = -1;
      for (const V of [0, 0.001, 0.01, 0.05, 0.1, 0.3, 0.7, 1.5, 3]) {
        const e = levelOf(g, i, V);
        const back = volumeAt(g, i, e);
        if (V > 0) worst = Math.max(worst, Math.abs(back - V));
        if (e < prev - 1e-9) mono++;
        prev = e;
        const sh = shareBelow(g, i, e);
        if (sh < prevS - 1e-9 || sh < 0 || sh > 1) share++;
        prevS = sh;
      }
    }
    console.log(`  ${g.name} ${levelMetres(g.factor, g.sub)} m: volume -> level -> volume error ${worst.toExponential(2)} m, ${mono} non-rising levels, ${share} bad shares`);
    check('tables', worst < 1e-5, `${g.name}: table round trip error ${worst}`);
    check('tables', mono === 0, `${g.name}: level does not rise with volume`);
    check('tables', share === 0, `${g.name}: flooded share not between 0 and 1 or not rising`);
  }
}

// ---------------------------------------------------------------- 2. every rain preset on the city level
for (const p of RAIN_PRESETS) {
  if (!wants(p.id)) continue;
  const s = defaultScenario();
  s.rain = p.zones(); s.durationH = p.hours; s.rainPreset = p.id;
  run(p.id, s);
}

// ---------------------------------------------------------------- 3. detailed levels inside the city level
if (wants('fine')) {
  const s = defaultScenario();
  s.durationH = 5;
  run('cloudburst, Chatuchak + Lat Phrao at 60 m', s, { mode: 'detail', districts: [D.Chatuchak, D.LatPhrao], factor: 2 });
  run('cloudburst, Lat Phrao at 30 m', s, { mode: 'detail', districts: [D.LatPhrao], factor: 1 });
}

// ---------------------------------------------------------------- 3b. cells finer than the terrain, and saving a run
if (wants('sub')) {
  const s = defaultScenario();
  s.durationH = 3;
  const keep = { frames: [], infos: [] };
  const a = run('cloudburst, Din Daeng at 15 m', s, { mode: 'detail', districts: [D.DinDaeng], factor: 1, sub: 2 }, 12, keep);
  const b = run('cloudburst, Din Daeng at 30 m', s, { mode: 'detail', districts: [D.DinDaeng], factor: 1 }, 12);
  run('cloudburst, Din Daeng at 10 m', s, { mode: 'detail', districts: [D.DinDaeng], factor: 1, sub: 3 }, 6);
  const d = D.DinDaeng, v = [a.peakShare[d], b.peakShare[d]];
  console.log(`  Din Daeng peak flooded: 15 m ${(v[0] * 100).toFixed(1)}%, 30 m ${(v[1] * 100).toFixed(1)}%`);
  check('sub', Math.abs(v[0] - v[1]) < Math.max(0.04, 0.4 * Math.max(...v)), `15 m and 30 m disagree (${v.map((x) => (x * 100).toFixed(1)).join(' / ')} %)`);
  // save and reopen
  const sim = a.sim, res = sim.results();
  const header = { version: 1, name: { en: 'test', th: 'test' }, savedAt: new Date().toISOString(), scenario: s, area: sim.area, levels: sim.info(), focus: [...sim.focus], frameCount: 12, duration: sim.duration, cells: sim.cells, elapsed: 0, steps: sim.steps, frames: keep.infos, summary: sim.summary(res) };
  const packed = await encodeRun(header, { frames: keep.frames, results: res });
  const back = await decodeRun(packed);
  let diff = 0;
  for (let k = 0; k < keep.frames.length; k++) for (let li = 0; li < 2; li++) { const x = keep.frames[k][li], y = back.data.frames[k][li]; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) diff++; }
  for (let li = 0; li < 2; li++) { const x = res[li].maxLevel, y = back.data.results[li].maxLevel; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) diff++; }
  const fr = back.header.frames[6];
  console.log(`  run file ${(packed.length / 1e6).toFixed(2)} MB, ${diff} differences after reopening, frame 6 flooded ${fr.floodedKm2.toFixed(2)} km² (${fr.districtFlooded.constructor.name})`);
  check('sub', diff === 0, `${diff} water levels changed after save + reopen`);
  check('sub', fr.districtFlooded instanceof Float32Array && Math.abs(fr.floodedKm2 - keep.infos[6].floodedKm2) < 1e-9, 'figures changed after save + reopen');
}

// ---------------------------------------------------------------- 4. painted rain
if (wants('paint')) {
  const C = meta.coarse;
  const data = new Float32Array(C.nx * C.ny);
  const blob = (lon, lat, rKm, mmh) => {
    for (let y = 0; y < C.ny; y++) for (let x = 0; x < C.nx; x++) {
      const dx = (C.lon0 + (x + 0.5) * C.cell - lon) * 108, dy = (C.lat1 - (y + 0.5) * C.cell - lat) * 110.6;
      const d = Math.hypot(dx, dy) / rKm;
      if (d < 1) data[y * C.nx + x] += mmh * (1 - d * d) ** 2;
    }
  };
  blob(100.6, 13.81, 3, 70);
  blob(100.58, 13.8, 6, 25);
  const s = defaultScenario();
  s.rain = [{ id: newZoneId(), kind: 'paint', paint: { nx: C.nx, ny: C.ny, lon0: C.lon0, lat1: C.lat1, cell: C.cell, data }, rate: 1, startH: 0, durationH: 2, profile: 'steady', color: '#3b82f6' }];
  s.durationH = 5;
  run('painted storm (city)', s);
  run('painted storm (Lat Phrao 60 m)', s, { mode: 'detail', districts: [D.LatPhrao], factor: 2 });
}

// ---------------------------------------------------------------- 5. levels of detail agree with each other
if (wants('lod')) {
  console.log('\n=== levels of detail: same storm, same districts');
  const s = defaultScenario();
  s.durationH = 6;
  const ids = [D.Chatuchak, D.LatPhrao, D.HuaiKhwang, D.DinDaeng];
  const rows = [];
  const city = run('LOD city 180 m', s);
  rows.push(['180 m', city.peakShare, city.ms]);
  for (const f of [3, 2]) {
    const r = run(`LOD ${f === 3 ? 90 : 60} m`, s, { mode: 'detail', districts: ids, factor: f });
    rows.push([`${f === 3 ? 90 : 60} m`, r.peakShare, r.ms]);
  }
  console.log('  peak flooded share by level:');
  for (const d of ids) console.log(`   ${name(d).padEnd(16)} ${rows.map(([n, sh]) => `${n} ${(sh[d] * 100).toFixed(1).padStart(5)}%`).join('  ')}`);
  for (const d of ids) {
    const v = rows.map((r) => r[1][d]);
    const spread = Math.max(...v) - Math.min(...v);
    check('lod', spread < Math.max(0.04, 0.4 * Math.max(...v)), `${name(d)}: levels disagree (${v.map((x) => (x * 100).toFixed(1)).join(' / ')} %)`);
  }
}

if (failures.length) {
  console.log(`\n${failures.length} check(s) failed:`);
  for (const f of failures) console.log(' -', f);
  process.exit(1);
}
console.log('\nAll engine checks passed.');
