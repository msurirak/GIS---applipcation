// Builds the road files of the flood model from OpenStreetMap (Geofabrik's Thailand extract):
//  - public/sim/roads.bin: roads in Bangkok's model area, each as a chain of 30 m ground pixels with the
//    height of its surface, bridges and tunnels marked. The simulation raises the ground to the road where
//    the road is higher (roads as low banks) and reads the depth on every road.
// Road height (see src/sim/roads.ts): for roads wide enough to fill most of a 30 m pixel (motorway to
// secondary), Copernicus GLO-30 along the road, the second lowest of 9 pixels around each point (about 270 m
// of road; this drops cars, trees and buildings that fall into a pixel and matches the 15th percentile used
// for the model ground). Less than RAISE_MIN above the ground counts as at ground level, more than
// ABOVE_ROAD is something over the road (skytrain, expressway) and also counts as ground level; in between
// the road stands up to RAISE_CAP of its class above the ground. Narrower roads stay at ground level unless
// OpenStreetMap tags them embankment=yes.
// Needs osmium-tool. Downloads are cached in data/osm and data/th.
// Usage: node scripts/build-roads.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { setCache, download, mosaic } from './lib/copernicus.mjs';
import { parseTerrain } from '../src/sim/terrain.ts';
import { encodePack } from '../src/sim/pack.ts';
import { ABOVE_ROAD, MEASURED_CLASSES, RAISE_CAP, RAISE_MIN, ROAD_CLASSES, roadClass, WAY_BRIDGE, WAY_EMBANKMENT, WAY_TUNNEL } from '../src/sim/roads.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'sim');
const OSM = path.resolve(process.env.OSM_CACHE || path.join(ROOT, 'data', 'osm'));
fs.mkdirSync(OSM, { recursive: true });
setCache(path.resolve(process.env.TH_CACHE || path.join(ROOT, 'data', 'th')));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...a);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 }).toString().trim();

// ---------------------------------------------------------------- OpenStreetMap roads
const pbf = path.join(OSM, 'thailand-latest.osm.pbf');
await download('https://download.geofabrik.de/asia/thailand-latest.osm.pbf', pbf);
let osmDate = '';
try { osmDate = run('osmium', ['fileinfo', '-g', 'header.option.osmosis_replication_timestamp', pbf]).slice(0, 10); } catch { /* unknown */ }
log(`OpenStreetMap extract of ${osmDate || '(date unknown)'}`);
const roadsPbf = path.join(OSM, 'roads.osm.pbf');
const tags = ROAD_CLASSES.flatMap((c) => [c, `${c}_link`]).join(',');
if (!fs.existsSync(roadsPbf) || fs.statSync(roadsPbf).mtimeMs < fs.statSync(pbf).mtimeMs) {
  run('osmium', ['tags-filter', pbf, `w/highway=${tags}`, '-o', roadsPbf, '--overwrite']);
}

/** Roads inside a box, as { c: [[lon, lat]...], cls, name, en, ref, bridge, tunnel }. */
async function roadsIn(box, label) {
  const cut = path.join(OSM, `roads-${label}.osm.pbf`), seq = path.join(OSM, `roads-${label}.geojsonseq`);
  run('osmium', ['extract', '-b', `${box.lon0},${box.lat0},${box.lon1},${box.lat1}`, roadsPbf, '-o', cut, '--overwrite', '-s', 'complete_ways']);
  run('osmium', ['export', cut, '-f', 'geojsonseq', '-o', seq, '--overwrite', '--geometry-types=linestring', '-x', 'print_record_separator=false']);
  const out = [];
  const rl = readline.createInterface({ input: fs.createReadStream(seq), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    const f = JSON.parse(line.replace(/^\x1e/, ''));
    const p = f.properties || {};
    const cls = roadClass(p.highway);
    if (cls < 0 || f.geometry?.type !== 'LineString') continue;
    const layer = Number(p.layer) || 0;
    out.push({
      c: f.geometry.coordinates, cls, name: p.name || '', en: p['name:en'] || '', ref: p.ref || '',
      bridge: (p.bridge && p.bridge !== 'no') || layer > 0, tunnel: (p.tunnel && p.tunnel !== 'no') || p.covered === 'yes' || layer < 0,
      emb: p.embankment === 'yes',
    });
  }
  log(`${label}: ${out.length} road pieces`);
  return out;
}

// ---------------------------------------------------------------- roads on a pixel grid
const DIR = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const dirCode = (dx, dy) => DIR.findIndex(([a, b]) => a === dx && b === dy);

/** Chains of pixels along each road (split where it leaves the grid), with the road surface the model uses. */
function onGrid(roads, g, ground, dsm) {
  const ways = [];
  for (const r of roads) {
    let cur = null;
    const flush = () => { if (cur && cur.pix.length >= 2) ways.push(cur); cur = null; };
    for (let k = 0; k + 1 < r.c.length; k++) {
      const [ax, ay] = r.c[k], [bx, by] = r.c[k + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (g.cell / 3)));
      for (let s = 0; s <= steps; s++) {
        const lon = ax + ((bx - ax) * s) / steps, lat = ay + ((by - ay) * s) / steps;
        const x = Math.floor((lon - g.lon0) / g.cell), y = Math.floor((g.lat1 - lat) / g.cell);
        if (x < 0 || y < 0 || x >= g.nx || y >= g.ny) { flush(); continue; }
        const p = y * g.nx + x;
        if (!cur) cur = { r, pix: [p] };
        const last = cur.pix[cur.pix.length - 1];
        if (p === last) continue;
        const dx = x - (last % g.nx), dy = y - Math.floor(last / g.nx);
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { flush(); cur = { r, pix: [p] }; continue; }
        cur.pix.push(p);
      }
    }
    flush();
  }
  // Bangkok's expressways are motorways on viaducts, and not every stretch is tagged as a bridge. Where a
  // motorway reads more than ABOVE_ROAD over the ground along at least 8 of 9 pixels, the motorway itself is
  // up there: that stretch becomes a bridge (above the water, no bank). Other roads that read this high run
  // under a skytrain or an expressway and stay at ground level (below).
  const surfAt = (s, k) => {
    const win = [];
    for (let j = Math.max(0, k - 4); j <= Math.min(s.length - 1, k + 4); j++) if (Number.isFinite(s[j])) win.push(s[j]);
    win.sort((a, b) => a - b);
    return win.length >= 3 ? win[1] : win.length ? win[0] : NaN;
  };
  let viaduct = 0;
  for (let i = ways.length - 1; i >= 0; i--) {
    const w = ways[i];
    if (w.r.cls !== 0 || w.r.bridge || w.r.tunnel) continue;
    const s = w.pix.map((p) => dsm[p]);
    const up = w.pix.map((p, k) => surfAt(s, k) - ground[p] / 100 > ABOVE_ROAD);
    // runs shorter than 3 pixels follow their neighbours
    for (let k = 0; k < up.length; ) { let e = k; while (e < up.length && up[e] === up[k]) e++; if (e - k < 3 && k > 0) for (let j = k; j < e; j++) up[j] = up[k - 1]; k = e; }
    if (!up.some(Boolean)) continue;
    const parts = [];
    for (let k = 0; k < up.length; ) {
      let e = k; while (e < up.length && up[e] === up[k]) e++;
      // pieces overlap by one pixel so the road stays joined
      const pix = w.pix.slice(Math.max(0, k - 1), e);
      if (pix.length >= 2) parts.push({ r: up[k] ? { ...w.r, bridge: true } : w.r, pix });
      if (up[k]) viaduct += e - k;
      k = e;
    }
    ways.splice(i, 1, ...parts);
  }
  let raised = 0, samples = 0;
  const byClass = ROAD_CLASSES.map(() => ({ n: 0, up: 0, sum: 0 }));
  for (const w of ways) {
    const n = w.pix.length, s = w.pix.map((p) => dsm[p]), cls = w.r.cls;
    w.z = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      const surf = surfAt(s, k);
      const gnd = ground[w.pix[k]] / 100;
      const measured = cls <= MEASURED_CLASSES || w.r.emb;
      let up = w.r.bridge || w.r.tunnel || !measured || !Number.isFinite(surf) ? 0 : surf - gnd;
      if (up < RAISE_MIN || up > ABOVE_ROAD) up = 0;
      up = Math.min(up, RAISE_CAP[cls]);
      w.z[k] = Math.round((gnd + up) * 100);
      byClass[cls].n++;
      if (up > 0) { raised++; byClass[cls].up++; byClass[cls].sum += up; }
      samples++;
    }
  }
  return { ways, raised, samples, byClass, viaduct };
}

/** The pack: road names in the header, then per piece its road, flags and pixel chain. */
function pack(ways, g, meta) {
  const ids = new Map(), roads = [];
  const wayRoad = new Int32Array(ways.length), wayFlags = new Uint8Array(ways.length), wayStart = new Int32Array(ways.length), wayLen = new Int32Array(ways.length);
  let total = 0;
  ways.forEach((w, i) => {
    const key = `${w.r.cls}|${w.r.name}|${w.r.ref}`;
    let id = ids.get(key);
    if (id === undefined) { id = roads.length; ids.set(key, id); roads.push([w.r.name, w.r.en, w.r.ref, w.r.cls]); }
    wayRoad[i] = id; wayFlags[i] = (w.r.bridge ? WAY_BRIDGE : 0) | (w.r.tunnel ? WAY_TUNNEL : 0) | (w.r.emb ? WAY_EMBANKMENT : 0); wayStart[i] = w.pix[0]; wayLen[i] = w.pix.length;
    total += w.pix.length;
  });
  const dirs = new Uint8Array(total), z = new Int32Array(total);
  let o = 0;
  for (const w of ways) {
    for (let k = 0; k < w.pix.length; k++) {
      dirs[o + k] = k ? dirCode((w.pix[k] % g.nx) - (w.pix[k - 1] % g.nx), Math.floor(w.pix[k] / g.nx) - Math.floor(w.pix[k - 1] / g.nx)) : 255;
      z[o + k] = w.z[k];
    }
    o += w.pix.length;
  }
  let zmin = Infinity, zmax = -Infinity;
  for (const v of z) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  const scale = Math.max(1, Math.ceil((zmax - zmin) / 65000)), z0 = Math.round((zmax + zmin) / 2);
  return encodePack({ ...meta, grid: g, roads, classes: ROAD_CLASSES }, [
    { name: 'wayRoad', type: 'i32', n: ways.length, data: wayRoad },
    { name: 'wayFlags', type: 'u8', n: ways.length, data: wayFlags },
    { name: 'wayStart', type: 'i32', n: ways.length, data: wayStart },
    { name: 'wayLen', type: 'i32', n: ways.length, data: wayLen },
    { name: 'dirs', type: 'u8', n: total, data: dirs },
    { name: 'z', type: 'z16', n: total, run: total, scale, z0, data: z },
  ]);
}

// ---------------------------------------------------------------- Bangkok's model area
{
  const fm = JSON.parse(fs.readFileSync(path.join(OUT, 'grid.json'), 'utf8')).fine;
  const g = { lon0: fm.lon0, lat1: fm.lat1, cell: fm.cell, nx: fm.nx, ny: fm.ny };
  let raw = fs.readFileSync(path.join(OUT, 'terrain.bin'));
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = zlib.gunzipSync(raw);
  const fine = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const dsm = await mosaic(30, g);
  log('Bangkok: ground and the 30 m elevation loaded');
  const box = { lon0: g.lon0, lon1: g.lon0 + g.nx * g.cell, lat1: g.lat1, lat0: g.lat1 - g.ny * g.cell };
  const roads = await roadsIn(box, 'bangkok');
  const { ways, raised, samples, byClass, viaduct } = onGrid(roads, g, fine.z, dsm);
  const bin = zlib.gzipSync(pack(ways, g, { name: 'bangkok', osmDate, built: new Date().toISOString().slice(0, 10) }), { level: 9 });
  fs.writeFileSync(path.join(OUT, 'roads.bin'), bin);
  const km = (samples * fm.dx) / 1000;
  const lines = [
    `Bangkok roads (OpenStreetMap ${osmDate || 'date unknown'}): ${ways.length} pieces, about ${Math.round(km)} km of 30 m road pixels; roads.bin ${(bin.length / 1e6).toFixed(1)} MB`,
    `road pixels at least ${RAISE_MIN} m above the model ground: ${Math.round((100 * raised) / samples)}%`,
    `motorway pixels on a viaduct not tagged as a bridge (read over ${ABOVE_ROAD} m): ${viaduct}`,
    ...ROAD_CLASSES.map((c, i) => `  ${c.padEnd(13)} ${String(byClass[i].n).padStart(8)} pixels, ${Math.round((100 * byClass[i].up) / Math.max(1, byClass[i].n))}% raised, mean raise ${(byClass[i].sum / Math.max(1, byClass[i].up)).toFixed(2)} m (cap ${RAISE_CAP[i]} m)`),
  ];
  for (const l of lines) log(l);
  fs.writeFileSync(path.join(OUT, 'roads-log.txt'), lines.join('\n') + '\n');
}
log('done');
