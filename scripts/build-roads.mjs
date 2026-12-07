// Builds the road file of Bangkok's flood model from OpenStreetMap (Geofabrik's Thailand extract):
// public/sim/roads.bin, every road in the model area as a chain of 30 m ground pixels with the height of its
// surface, bridges and tunnels marked. The simulation raises the ground to the road where the road is higher
// (roads as low banks) and reads the depth on every road. The Thailand model's roads are built with the rest
// of that model (scripts/build-thailand.mjs) by the same code (scripts/lib/roads.mjs).
// Road height (see src/sim/roads.ts): for roads wide enough to fill most of a 30 m pixel (motorway to
// secondary), Copernicus GLO-30 along the road, the second lowest of 9 pixels around each point (about 270 m
// of road; this drops cars, trees and buildings that fall into a pixel and matches the 15th percentile used
// for the model ground). Less than RAISE_MIN above the ground counts as at ground level, more than
// ABOVE_ROAD is a motorway viaduct (a bridge) or something over the road (ground level); in between the road
// stands up to RAISE_CAP of its class above the ground. Narrower roads stay at ground level unless
// OpenStreetMap tags them embankment=yes.
// Needs osmium-tool. Downloads are cached in data/osm and data/th.
// Usage: node scripts/build-roads.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { setCache, mosaic } from './lib/copernicus.mjs';
import { osmRoads, packRoads, roadLog, roadsIn, roadsOnGrid } from './lib/roads.mjs';
import { parseTerrain } from '../src/sim/terrain.ts';
import { MEASURED_CLASSES } from '../src/sim/roads.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'sim');
setCache(path.resolve(process.env.TH_CACHE || path.join(ROOT, 'data', 'th')));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...a);

const osm = await osmRoads(path.resolve(process.env.OSM_CACHE || path.join(ROOT, 'data', 'osm')));
log(`OpenStreetMap extract of ${osm.date || '(date unknown)'}`);

const fm = JSON.parse(fs.readFileSync(path.join(OUT, 'grid.json'), 'utf8')).fine;
const g = { lon0: fm.lon0, lat1: fm.lat1, cell: fm.cell, nx: fm.nx, ny: fm.ny };
let raw = fs.readFileSync(path.join(OUT, 'terrain.bin'));
if (raw[0] === 0x1f && raw[1] === 0x8b) raw = zlib.gunzipSync(raw);
const fine = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const dsm = await mosaic(30, g);
log('Bangkok: ground and the 30 m elevation loaded');
const box = { lon0: g.lon0, lon1: g.lon0 + g.nx * g.cell, lat1: g.lat1, lat0: g.lat1 - g.ny * g.cell };
const roads = await roadsIn(osm, box, 'bangkok');
log(`bangkok: ${roads.length} road pieces`);
// Bangkok's model ground is already the open ground (15th percentile in 270 m windows): measure against it
const res = roadsOnGrid(roads, g, { dsm, ground: (p) => fine.z[p] / 100, win: 4, maxMeasured: MEASURED_CLASSES });
const bin = zlib.gzipSync(packRoads(res.ways, g, { name: 'bangkok', osmDate: osm.date, built: new Date().toISOString().slice(0, 10) }), { level: 9 });
fs.writeFileSync(path.join(OUT, 'roads.bin'), bin);
const lines = roadLog('Bangkok roads', osm.date, res, [`about ${Math.round((res.samples * fm.dx) / 1000)} km of 30 m road pixels; roads.bin ${(bin.length / 1e6).toFixed(1)} MB`]);
for (const l of lines) log(l);
fs.writeFileSync(path.join(OUT, 'roads-log.txt'), lines.join('\n') + '\n');
log('done');
