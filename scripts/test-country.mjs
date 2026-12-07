// Runs the whole-Thailand model headlessly from public/sim/th and checks it: water is conserved, rivers
// start at their usual level without flooding, uniform rain floods the plains, and (with the "webgpu"
// package installed) the graphics-card engine agrees with the processor.
// Usage: node scripts/test-country.mjs [patch-id]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { CountrySimulation, parseCountry, parsePatch } from '../src/sim/country.ts';

const TH = path.resolve(import.meta.dirname, '..', 'public', 'sim', 'th');
const read = (f) => { const b = zlib.gunzipSync(fs.readFileSync(path.join(TH, f))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const index = JSON.parse(fs.readFileSync(path.join(TH, 'index.json'), 'utf8'));
let t = performance.now();
const country = parseCountry(index, read('country.bin'));
console.log(`country: ${country.level.nx} x ${country.level.ny} cells, M ${country.level.M}, L ${country.level.L}, read in ${Math.round(performance.now() - t)} ms`);
const pid = process.argv[2] || index.patches[0]?.id;
const info = index.patches.find((p) => p.id === pid);
t = performance.now();
const patch = info ? parsePatch(info, read(`patch-${info.id}.bin`)) : null;
if (patch) console.log(`fine area ${info.id} (${info.name.en}): ${patch.level.nx} x ${patch.level.ny} cells, built in ${Math.round(performance.now() - t)} ms`);

let device = null;
try {
  const dawn = await import('webgpu');
  Object.assign(globalThis, dawn.globals);
  Object.defineProperty(globalThis.navigator, 'gpu', { value: dawn.create([]), configurable: true });
  device = await (await import('../src/sim/gpu.ts')).floodGpu();
} catch { /* CPU only */ }

const failures = [];
const check = (ok, what) => { if (!ok) { failures.push(what); console.log(`  FAIL ${what}`); } };

async function run(label, scenario, frames, dev) {
  const t0 = performance.now();
  const sim = new CountrySimulation(country, scenario.patch ? patch : null, scenario, frames, dev);
  const startSurface = sim.engines.map((e) => e.startSurface);
  await sim.spinUp();
  const first = sim.snapshot().stats;
  let last = first;
  const curve = [];
  for (let k = 1; k <= frames; k++) {
    while (await sim.advanceChunkAsync(sim.t0 + k * sim.frameDt));
    await sim.sync();
    last = sim.snapshot().stats;
    curve.push(Math.round(last.floodedKm2));
  }
  const ms = performance.now() - t0;
  const e = sim.engines[0], T = e.totals;
  let surface = 0;
  for (let i = 0; i < e.n; i++) if (!e.fixed[i]) surface += e.V[i];
  surface *= e.g.dx * e.g.dy;
  const balance = T.rain - T.soaked + startSurface[0] + T.inflow - (surface + T.outflow + T.river + T.drained + T.pumped);
  const err = balance / Math.max(1, T.rain + T.inflow + startSurface[0]);
  console.log(`${label}: ${(ms / 1000).toFixed(1)} s, ${sim.steps} steps on the ${dev ? 'GPU' : 'CPU'}; at start ${Math.round(first.floodedKm2)} km2 flooded; flooded km2 by frame ${curve.join(' ')}; deepest ${last.deepest.toFixed(2)} m; fine area ${last.patchKm2 === null ? '-' : Math.round(last.patchKm2) + ' km2'}; water balance error ${(err * 100).toFixed(3)}%`);
  console.log(`  rain ${(T.rain / 1e9).toFixed(2)} km3, soaked ${(T.soaked / 1e9).toFixed(2)}, rivers in ${(T.inflow / 1e9).toFixed(2)}, out ${((T.outflow + T.river) / 1e9).toFixed(2)}, on the ground at the end ${(surface / 1e9).toFixed(2)} (start ${(startSurface[0] / 1e9).toFixed(2)})`);
  const out = { ms, last, first, err, curve, V: Float64Array.from(e.V) };
  sim.destroy();
  return out;
}

const none = { hours: 24, rain: { kind: 'uniform', mm: 0, overH: 24 }, ground: 'normal', patch: null };
const dry = await run("no rain, 1 day", none, 4, null);
check(dry.first.floodedKm2 < 50, `rivers at their usual level should not count as flooding (got ${Math.round(dry.first.floodedKm2)} km2)`);
check(dry.last.floodedKm2 < 2000, `no rain should flood little (got ${Math.round(dry.last.floodedKm2)} km2)`);
check(Math.abs(dry.err) < 2e-3, 'water balance (no rain)');

const wet = { hours: 48, rain: { kind: 'uniform', mm: 150, overH: 24 }, ground: 'wet', patch: pid || null };
const cpu = await run(`150 mm in a day, soaked ground, 2 days${pid ? ` + fine area ${pid}` : ''}`, wet, 8, null);
check(Math.abs(cpu.err) < 2e-3, 'water balance (150 mm)');
check(cpu.last.floodedKm2 > dry.last.floodedKm2 + 500, '150 mm should flood clearly more than no rain');
if (device) {
  const gpu = await run('same on the graphics card', wet, 8, device);
  const d = Math.abs(gpu.last.floodedKm2 - cpu.last.floodedKm2) / Math.max(100, cpu.last.floodedKm2);
  console.log(`  GPU vs CPU: flooded ${Math.round(gpu.last.floodedKm2)} vs ${Math.round(cpu.last.floodedKm2)} km2 (${(d * 100).toFixed(1)}%); ${(cpu.ms / gpu.ms).toFixed(1)}x`);
  check(d < 0.05, 'GPU and CPU flooded area within 5%');
  check(Math.abs(gpu.err) < 2e-3, 'water balance on the GPU');
}
// pumping stations: 30 stations of 3 m3/s spread over the fine area take water out, and it is all accounted for
if (info) {
  const pumps = [];
  for (let k = 0; k < 30; k++) pumps.push({ lon: info.lon0 + ((k % 6) + 0.5) * (info.size / 6), lat: info.lat1 - (Math.floor(k / 6) + 0.5) * (info.size / 5), q: 3 });
  const withPumps = await run('same with 30 test pumps of 3 m3/s in the fine area', { ...wet, pumps }, 8, null);
  check(Math.abs(withPumps.err) < 2e-3, 'water balance with pumps');
  check(withPumps.last.pumpedM3 > 0, 'pumps took water out');
  check(withPumps.last.patchKm2 <= cpu.last.patchKm2 + 0.5, `pumps should not add flooding (${withPumps.last.patchKm2} vs ${cpu.last.patchKm2} km2)`);
  console.log(`  pumped ${(withPumps.last.pumpedM3 / 1e6).toFixed(1)} million m3 (at most ${(30 * 3 * 48 * 3600 / 1e6).toFixed(1)}); fine area flooded ${withPumps.last.patchKm2.toFixed(1)} vs ${cpu.last.patchKm2.toFixed(1)} km2 without`);
}
if (failures.length) { console.log(`\n${failures.length} check(s) failed`); process.exit(1); }
console.log('\nCountry model checks passed.');
