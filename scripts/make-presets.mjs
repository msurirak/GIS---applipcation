// Runs the September 2026 replay for the whole city and for every district named in the reports
// (in groups that fit the 30 m level) and saves each as a ready-made result in public/presets/.
// Usage: node scripts/make-presets.mjs [id ...]   (no ids: all of them)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseTerrain } from '../src/sim/terrain.ts';
import { Simulation } from '../src/sim/run.ts';
import { RAIN_PRESETS, defaultScenario } from '../src/sim/presets.ts';
import { encodeRun } from '../src/sim/runfile.ts';
import { PRESET_GROUPS } from '../src/data/presets.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const SIM = path.join(ROOT, 'public', 'sim');
const OUT = path.join(ROOT, 'public', 'presets');
const meta = JSON.parse(fs.readFileSync(path.join(SIM, 'grid.json'), 'utf8'));
const raw = zlib.gunzipSync(fs.readFileSync(path.join(SIM, 'terrain.bin')));
const fine = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
fs.mkdirSync(OUT, { recursive: true });

const FRAMES = 84; // one saved moment per hour of the 84-hour replay
const want = process.argv.slice(2);

for (const g of PRESET_GROUPS) {
  if (want.length && !want.includes(g.id)) continue;
  const s = defaultScenario();
  const p = RAIN_PRESETS.find((x) => x.id === 'sept2026');
  s.rain = p.zones(); s.rainPreset = 'sept2026'; s.durationH = p.hours;
  const area = g.districts.length ? { mode: 'detail', districts: g.districts, factor: 1 } : { mode: 'city', districts: [], factor: 2 };
  const t0 = performance.now();
  const sim = new Simulation(fine, meta, s, area, FRAMES);
  const frames = [], infos = [];
  const keep = () => { const { stats, info } = sim.snapshot(); frames.push(stats.map((x) => x.level)); infos.push(info); };
  keep();
  for (let k = 1; k <= FRAMES; k++) {
    sim.advance(k * sim.frameDt);
    keep();
    if (k % 6 === 0) console.log(`${g.id}: ${k}/${FRAMES} h, ${((performance.now() - t0) / 1000).toFixed(0)} s, ${infos[k].floodedKm2.toFixed(1)} km² flooded`);
  }
  const results = sim.results();
  const summary = sim.summary(results);
  const elapsed = performance.now() - t0;
  const header = {
    version: 1, name: g.name, note: g.note, savedAt: new Date().toISOString(), preset: g.id,
    scenario: s, area, levels: sim.info(), focus: [...sim.focus], frameCount: FRAMES, duration: sim.duration,
    cells: sim.cells, elapsed, steps: sim.steps, frames: infos, summary,
  };
  const packed = await encodeRun(header, { frames, results });
  fs.writeFileSync(path.join(OUT, `${g.id}.bfsrun`), packed);
  console.log(`${g.id}: done in ${(elapsed / 60000).toFixed(1)} min, ${sim.cells.toLocaleString()} cells, file ${(packed.length / 1e6).toFixed(1)} MB`);
}
