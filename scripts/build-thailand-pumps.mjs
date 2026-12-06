// npm run pumps: writes public/thailand/pumps.json, the same data /api/thailand-pumps serves, for running the app locally.
import fs from 'node:fs';
import { buildThailandPumps } from './thailand-pumps.mjs';

const out = await buildThailandPumps();
fs.mkdirSync('public/thailand', { recursive: true });
fs.writeFileSync('public/thailand/pumps.json', JSON.stringify(out));
const listed = out.provinces.reduce((a, p) => a + p.stations, 0);
console.log(`${out.features.length} map points, ${listed} official stations in ${out.provinces.filter((p) => p.stations).length} provinces`);
for (const s of out.sources) console.log(`${s.ok ? 'ok ' : 'ERR'} ${String(s.records).padStart(4)}  ${s.id}${s.error ? `  (${s.error})` : ''}`);
