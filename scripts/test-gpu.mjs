// Runs the same storms with the flood engine on the CPU and on the graphics card (WebGPU) and compares them.
// Needs a WebGPU implementation for Node: `npm i --no-save webgpu` (Google's Dawn), and a GPU driver; on a
// machine without a graphics card the Mesa "lavapipe" Vulkan driver works (slowly).
// Usage: node scripts/test-gpu.mjs [city | river | detail | sub ...]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { CAUSES } from '../src/sim/engine.ts';
import { parseTerrain } from '../src/sim/terrain.ts';
import { Simulation } from '../src/sim/run.ts';
import { RAIN_PRESETS, RIVER_PRESETS, defaultScenario, D } from '../src/sim/presets.ts';

let dawn;
try { dawn = await import('webgpu'); } catch { console.log('Needs the "webgpu" package: npm i --no-save webgpu'); process.exit(2); }
Object.assign(globalThis, dawn.globals);
Object.defineProperty(globalThis.navigator, 'gpu', { value: dawn.create([]), configurable: true });
const { floodGpu } = await import('../src/sim/gpu.ts');
const device = await floodGpu();
if (!device) { console.log('No WebGPU device (or the kernels did not compile)'); process.exit(1); }
console.log('GPU:', device.adapterInfo ? `${device.adapterInfo.vendor} ${device.adapterInfo.architecture} ${device.adapterInfo.description}` : 'ready');

const SIM = path.resolve(import.meta.dirname, '..', 'public', 'sim');
const meta = JSON.parse(fs.readFileSync(path.join(SIM, 'grid.json'), 'utf8'));
const raw = zlib.gunzipSync(fs.readFileSync(path.join(SIM, 'terrain.bin')));
const fine = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const want = process.argv.slice(2);
const wants = (k) => !want.length || want.includes(k);
const failures = [];
const check = (label, ok, what) => { if (!ok) { failures.push(`${label}: ${what}`); console.log(`  FAIL ${what}`); } };
const M = (v) => (v / 1e6).toFixed(2) + 'M';

async function runOn(dev, scenario, area, frames) {
  const t0 = performance.now();
  const sim = new Simulation(fine, meta, scenario, area, frames, false, dev);
  const peak = new Float32Array(meta.districts.length + 1);
  for (let k = 1; k <= frames; k++) {
    while (await sim.advanceChunkAsync(k * sim.frameDt));
    await sim.sync();
    const { info } = sim.snapshot();
    for (let d = 1; d < peak.length; d++) peak[d] = Math.max(peak[d], info.districtFlooded[d]);
  }
  await sim.sync(true);
  const ms = performance.now() - t0;
  const res = sim.results();
  const out = {
    ms, res, peak, summary: sim.summary(res), focus: [...sim.focus],
    levels: sim.engines.map((e) => {
      const surface = e.V.reduce((s, v, i) => (e.fixed[i] ? s : s + v), 0) * e.g.dx * e.g.dy;
      const storage = e.storage.reduce((s, v, d) => (d ? s + v : s), 0);
      const start = e.c.districts.reduce((s, d, i) => (i ? s + d.storageCap * d.initialFill : s), 0);
      const T = e.totals;
      const balance = T.rain - T.soaked + start + T.inflow - (surface + storage + T.pumped + T.outflow + T.river + T.sink);
      return { name: e.g.name, steps: e.steps, totals: { ...T }, surface, storage, massError: balance / Math.max(1, T.rain + T.inflow), zRef: e.g.zRef, sN: e.g.sN, fixed: e.fixed, district: e.g.district };
    }),
  };
  sim.destroy();
  return out;
}

async function compare(label, scenario, area = { mode: 'city', districts: [], factor: 2 }, frames = 24) {
  console.log(`\n=== ${label}`);
  const cpu = await runOn(null, scenario, area, frames);
  const gpu = await runOn(device, scenario, area, frames);
  console.log(`  time: CPU ${(cpu.ms / 1000).toFixed(1)} s, GPU ${(gpu.ms / 1000).toFixed(1)} s`);
  for (let l = 0; l < cpu.levels.length; l++) {
    const a = cpu.levels[l], b = gpu.levels[l];
    const rel = (k) => (b.totals[k] - a.totals[k]) / Math.max(1e3, Math.abs(a.totals[k]));
    console.log(`  ${a.name}: steps ${a.steps} / ${b.steps}; rain ${M(a.totals.rain)} / ${M(b.totals.rain)}, drained ${M(a.totals.drained)} / ${M(b.totals.drained)}, pumped ${M(a.totals.pumped)} / ${M(b.totals.pumped)}, spilled ${M(a.totals.spilled)} / ${M(b.totals.spilled)}, surface ${M(a.surface)} / ${M(b.surface)}; GPU mass error ${(b.massError * 100).toFixed(4)}%`);
    check(label, Math.abs(b.massError) < 1e-3, `${a.name}: GPU water balance off by ${(b.massError * 100).toFixed(3)}%`);
    check(label, Math.abs(rel('rain')) < 2e-3, `${a.name}: rain differs by ${(rel('rain') * 100).toFixed(2)}%`);
    const rainScale = Math.max(1, a.totals.rain);
    for (const k of ['drained', 'pumped', 'soaked']) {
      const d = Math.abs(b.totals[k] - a.totals[k]) / rainScale;
      check(label, d < 0.02, `${a.name}: ${k} differs by ${(d * 100).toFixed(2)}% of the rain`);
    }
    // highest water level per land cell
    const ma = cpu.res[l].maxLevel, mb = gpu.res[l].maxLevel;
    const diffs = [];
    let wetA = 0, wetB = 0;
    for (let i = 0; i < ma.length; i++) {
      if (a.fixed[i] || !a.sN[i] || !a.district[i]) continue;
      const fa = ma[i] > -32000 && ma[i] / 100 > a.zRef[i] + 0.1, fb = mb[i] > -32000 && mb[i] / 100 > a.zRef[i] + 0.1;
      wetA += fa; wetB += fb;
      if (fa || fb) diffs.push(Math.abs((fa ? ma[i] : a.zRef[i] * 100) - (fb ? mb[i] : a.zRef[i] * 100)) / 100);
    }
    diffs.sort((x, y) => x - y);
    const p = (q) => (diffs.length ? diffs[Math.min(diffs.length - 1, Math.floor(diffs.length * q))] : 0);
    console.log(`  ${a.name}: cells flooded > 10 cm ${wetA} / ${wetB}; highest-level difference median ${(p(0.5) * 100).toFixed(1)} cm, 95% ${(p(0.95) * 100).toFixed(1)} cm, 99% ${(p(0.99) * 100).toFixed(1)} cm`);
    check(label, Math.abs(wetB - wetA) <= Math.max(20, 0.05 * wetA), `${a.name}: flooded cells ${wetA} (CPU) vs ${wetB} (GPU)`);
    check(label, p(0.95) < 0.05, `${a.name}: 95% of highest levels within 5 cm (got ${(p(0.95) * 100).toFixed(1)} cm)`);
  }
  let worst = 0, at = 0;
  for (const d of cpu.focus) { const x = Math.abs(gpu.peak[d] - cpu.peak[d]); if (x > worst) { worst = x; at = d; } }
  console.log(`  peak flooded share per district: largest difference ${(worst * 100).toFixed(2)} points${at ? ` (${meta.districts[at - 1].en}: ${(cpu.peak[at] * 100).toFixed(1)}% / ${(gpu.peak[at] * 100).toFixed(1)}%)` : ''}`);
  check(label, worst < 0.015, `district flooded share differs by ${(worst * 100).toFixed(2)} points`);
  const ca = cpu.summary.causeShare, cb = gpu.summary.causeShare;
  console.log(`  deepest ${cpu.summary.deepest.toFixed(2)} / ${gpu.summary.deepest.toFixed(2)} m; causes ${CAUSES.map((c, i) => `${c} ${(ca[i] * 100).toFixed(0)}/${(cb[i] * 100).toFixed(0)}%`).join(', ')}`);
  check(label, Math.abs(cpu.summary.deepest - gpu.summary.deepest) < 0.1, 'deepest water differs by 10 cm or more');
  for (let i = 0; i < ca.length; i++) check(label, Math.abs(ca[i] - cb[i]) < 0.05, `cause "${CAUSES[i]}" share differs by ${(Math.abs(ca[i] - cb[i]) * 100).toFixed(1)} points`);
}

const scen = (preset, hours, river) => {
  const s = defaultScenario();
  const p = RAIN_PRESETS.find((r) => r.id === preset);
  s.rain = p.zones(); s.rainPreset = p.id; s.durationH = hours ?? p.hours;
  if (river) { const r = RIVER_PRESETS.find((x) => x.id === river); s.river = { ...r.v }; s.riverPreset = r.id; }
  return s;
};
if (wants('city')) await compare('cloudburst, whole city at 180 m', scen('cloudburst'));
if (wants('river')) await compare('extreme storm + river over the walls, city at 180 m', scen('extreme', 6, 'overtop'), undefined, 12);
if (wants('detail')) await compare('cloudburst, Chatuchak + Lat Phrao at 60 m', scen('cloudburst', 5), { mode: 'detail', districts: [D.Chatuchak, D.LatPhrao], factor: 2 }, 20);
if (wants('sub')) await compare('cloudburst, Din Daeng at 15 m', scen('cloudburst', 3), { mode: 'detail', districts: [D.DinDaeng], factor: 1, sub: 2 }, 12);

device.destroy();
if (failures.length) { console.log(`\n${failures.length} check(s) failed:\n  ${failures.join('\n  ')}`); process.exit(1); }
console.log('\nGPU and CPU engines agree.');
