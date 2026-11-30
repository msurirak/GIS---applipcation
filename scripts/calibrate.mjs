// Runs the September 2026 replay (first 48 h, all of Bangkok at 180 m) with a few model settings
// and scores each against the reported flood levels per district.
// Usage: node scripts/calibrate.mjs ['[{"name":"x","conc":1.2,"cn":[95,90,83,74],"fill":0.35}]']
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseTerrain } from '../src/sim/terrain.ts';
import { Simulation } from '../src/sim/run.ts';
import { RAIN_PRESETS, defaultScenario, CN } from '../src/sim/presets.ts';
import { matchEvent } from '../src/analysis.ts';

const SIM = path.resolve(import.meta.dirname, '..', 'public', 'sim');
const meta = JSON.parse(fs.readFileSync(path.join(SIM, 'grid.json'), 'utf8'));
const raw = zlib.gunzipSync(fs.readFileSync(path.join(SIM, 'terrain.bin')));
const fine = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const ids = meta.districts.map((d) => d.id);
const baseCN = [...CN];

const variants = JSON.parse(process.argv[2] || 'null') || [
  { name: 'defaults' },
  { name: 'no street concentration', conc: 1.0 },
  { name: 'strong concentration', conc: 1.6 },
  { name: 'canals start 55% full', fill: 0.55 },
];

for (const v of variants) {
  (v.cn || baseCN).forEach((x, i) => (CN[i] = x));
  const s = defaultScenario();
  const p = RAIN_PRESETS.find((x) => x.id === 'sept2026');
  s.rain = p.zones(); s.rainPreset = 'sept2026'; s.durationH = 48;
  if (v.conc) s.concentration = v.conc;
  if (v.fill) s.drainage.initialFill = v.fill;
  const sim = new Simulation(fine, meta, s, { mode: 'city', districts: [], factor: 2 }, 48);
  const peak = new Float32Array(51);
  const t0 = performance.now();
  for (let hr = 1; hr <= 48; hr++) {
    sim.advance(hr * 3600);
    const { info } = sim.snapshot();
    for (let d = 1; d < 51; d++) if (info.districtFlooded[d] > peak[d]) peak[d] = info.districtFlooded[d];
  }
  const m = matchEvent(peak, ids);
  const over = m.rows.filter((r) => r.sim - r.real >= 2).map((r) => meta.districts[r.id - 1].en);
  const under = m.rows.filter((r) => r.real - r.sim >= 2).map((r) => meta.districts[r.id - 1].en);
  const byLevel = [0, 1, 2, 3].map((lv) => { const sh = m.rows.filter((r) => r.real === lv).map((r) => r.share); return sh.length ? (sh.reduce((a, b) => a + b, 0) / sh.length * 100).toFixed(1) : '-'; });
  console.log(`${v.name.padEnd(26)} rho ${m.rho.toFixed(3)} exact ${(m.exact * 100).toFixed(0)}% within1 ${(m.within1 * 100).toFixed(0)}% | mean share by reported level 0-3: ${byLevel.join(' / ')} % | ${((performance.now() - t0) / 1000).toFixed(0)} s | too wet: ${over.join(', ') || '-'} | too dry: ${under.join(', ') || '-'}`);
}
CN.splice(0, CN.length, ...baseCN);
