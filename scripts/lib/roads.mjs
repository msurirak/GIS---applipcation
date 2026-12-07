// Shared by the road builds (Bangkok's model in build-roads.mjs, Thailand's in build-thailand.mjs): roads from
// the OpenStreetMap extract (osmium-tool), turned into chains of grid pixels with the height of the road.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { download } from './copernicus.mjs';
import { encodePack } from '../../src/sim/pack.ts';
import { ABOVE_ROAD, RAISE_CAP, RAISE_MIN, ROAD_CLASSES, roadClass, WAY_BRIDGE, WAY_EMBANKMENT, WAY_TUNNEL } from '../../src/sim/roads.ts';

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 }).toString().trim();

/** The Thailand extract filtered to roads; returns its path and the extract's date. */
export async function osmRoads(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const pbf = path.join(dir, 'thailand-latest.osm.pbf');
  await download('https://download.geofabrik.de/asia/thailand-latest.osm.pbf', pbf);
  let date = '';
  try { date = run('osmium', ['fileinfo', '-g', 'header.option.osmosis_replication_timestamp', pbf]).slice(0, 10); } catch { /* unknown */ }
  const out = path.join(dir, 'roads.osm.pbf');
  const tags = ROAD_CLASSES.flatMap((c) => [c, `${c}_link`]).join(',');
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(pbf).mtimeMs) run('osmium', ['tags-filter', pbf, `w/highway=${tags}`, '-o', out, '--overwrite']);
  return { pbf: out, date, dir };
}

/** Roads inside a box (classes up to maxClass), as { c: [[lon, lat]...], cls, name, en, ref, bridge, tunnel, emb }. */
export async function roadsIn(osm, box, label, maxClass = ROAD_CLASSES.length - 1) {
  const cut = path.join(osm.dir, `roads-${label}.osm.pbf`), seq = path.join(osm.dir, `roads-${label}.geojsonseq`);
  run('osmium', ['extract', '-b', `${box.lon0},${box.lat0},${box.lon1},${box.lat1}`, osm.pbf, '-o', cut, '--overwrite', '-s', 'complete_ways']);
  run('osmium', ['export', cut, '-f', 'geojsonseq', '-o', seq, '--overwrite', '--geometry-types=linestring', '-x', 'print_record_separator=false']);
  const out = [];
  const rl = readline.createInterface({ input: fs.createReadStream(seq), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    const f = JSON.parse(line.replace(/^\x1e/, ''));
    const p = f.properties || {};
    const cls = roadClass(p.highway);
    if (cls < 0 || cls > maxClass || f.geometry?.type !== 'LineString') continue;
    const layer = Number(p.layer) || 0;
    out.push({
      c: f.geometry.coordinates, cls, name: p.name || '', en: p['name:en'] || '', ref: p.ref || '',
      bridge: (p.bridge && p.bridge !== 'no') || layer > 0, tunnel: (p.tunnel && p.tunnel !== 'no') || p.covered === 'yes' || layer < 0,
      emb: p.embankment === 'yes',
    });
  }
  fs.rmSync(cut, { force: true }); fs.rmSync(seq, { force: true });
  return out;
}

/** The q-th lowest of the finite values in `vals` (sorted in place). */
const low = (vals, q) => { vals.sort((a, b) => a - b); return vals.length ? vals[Math.min(vals.length - 1, q)] : NaN; };

/** Low ground around a pixel (m): the 15th percentile of the elevation in a (2r+1)^2 window. Like the
 *  ground of Bangkok's model, this sees the open ground between trees and buildings. */
export function lowGround(dsm, g, p, r, scale = 1) {
  const x = p % g.nx, y = (p / g.nx) | 0, vals = [];
  for (let yy = Math.max(0, y - r); yy <= Math.min(g.ny - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(g.nx - 1, x + r); xx++) {
    const v = dsm[yy * g.nx + xx] * scale;
    if (Number.isFinite(v)) vals.push(v);
  }
  return low(vals, Math.floor(vals.length * 0.15));
}

/**
 * Roads as chains of grid pixels (split where they leave the grid), with:
 *  - z: the road surface (cm) = ground + up
 *  - up: how far the road stands above the ground (cm; 0 = at ground level)
 * Options:
 *  - ground(p): the ground under a pixel (m) to measure against (Bangkok: the model ground; elsewhere lowGround)
 *  - dsm: elevation the road height is read from (Float32 on the same grid; times `scale` gives metres)
 *  - win: pixels on each side along the road (road surface = 2nd lowest of 2*win+1)
 *  - maxMeasured: classes up to this index are measured (or tagged embankment=yes); others stay at ground level
 *  - minRaise: below this (m) the road counts as at ground level
 *  - noRaise(p): pixels where the road never holds water (river channels: the road bridges them)
 * Motorway stretches that read more than ABOVE_ROAD over the ground along most of the window are viaducts
 * (made bridges); on other classes such readings are something over the road, and the road is at ground level.
 */
export function roadsOnGrid(roads, g, o) {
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
  const W = o.win ?? 4;
  const surfAt = (s, k) => { const v = []; for (let j = Math.max(0, k - W); j <= Math.min(s.length - 1, k + W); j++) if (Number.isFinite(s[j])) v.push(s[j]); return v.length >= 3 ? low(v, 1) : low(v, 0); };
  // motorway viaducts
  let viaduct = 0;
  for (let i = ways.length - 1; i >= 0; i--) {
    const w = ways[i];
    if (w.r.cls !== 0 || w.r.bridge || w.r.tunnel) continue;
    const s = w.pix.map((p) => o.dsm[p] * (o.scale ?? 1));
    const up = w.pix.map((p, k) => surfAt(s, k) - o.ground(p) > ABOVE_ROAD);
    for (let k = 0; k < up.length; ) { let e = k; while (e < up.length && up[e] === up[k]) e++; if (e - k < 3 && k > 0) for (let j = k; j < e; j++) up[j] = up[k - 1]; k = e; }
    if (!up.some(Boolean)) continue;
    const parts = [];
    for (let k = 0; k < up.length; ) {
      let e = k; while (e < up.length && up[e] === up[k]) e++;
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
    const n = w.pix.length, s = w.pix.map((p) => o.dsm[p] * (o.scale ?? 1)), cls = w.r.cls;
    w.z = new Int32Array(n); w.up = new Uint8Array(n);
    const measured = cls <= o.maxMeasured || w.r.emb;
    for (let k = 0; k < n; k++) {
      const p = w.pix[k], gnd = o.ground(p);
      let up = 0;
      if (measured && !w.r.bridge && !w.r.tunnel && !(o.noRaise && o.noRaise(p))) {
        const surf = surfAt(s, k);
        up = Number.isFinite(surf) ? surf - gnd : 0;
        if (up < (o.minRaise ?? RAISE_MIN) || up > ABOVE_ROAD) up = 0;
        up = Math.min(up, RAISE_CAP[cls]);
      }
      w.z[k] = Math.round((gnd + up) * 100);
      w.up[k] = Math.min(255, Math.round((up * 100) / 5));
      byClass[cls].n++;
      if (up > 0) { raised++; byClass[cls].up++; byClass[cls].sum += up; }
      samples++;
    }
  }
  return { ways, raised, samples, byClass, viaduct };
}

/** Splits long road pieces into stretches of at most `max` pixels (sharing their end pixel), so the map can
 *  colour each stretch by its own water. */
export function splitWays(ways, max) {
  const out = [];
  for (const w of ways) {
    if (w.pix.length <= max) { out.push(w); continue; }
    for (let a = 0; a < w.pix.length - 1; a += max - 1) {
      const b = Math.min(w.pix.length, a + max);
      out.push({ r: w.r, pix: w.pix.slice(a, b), z: w.z.slice(a, b), up: w.up.slice(a, b) });
    }
  }
  return out;
}

const DIR = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const dirCode = (dx, dy) => DIR.findIndex(([a, b]) => a === dx && b === dy);

/** The road file (see src/sim/roads.ts): road names in the header, then per piece its road, flags and pixel chain. */
export function packRoads(ways, g, meta) {
  const ids = new Map(), roads = [];
  const n = ways.length, wayRoad = new Int32Array(n), wayFlags = new Uint8Array(n), wayStart = new Int32Array(n), wayLen = new Int32Array(n);
  let total = 0;
  ways.forEach((w, i) => {
    const key = `${w.r.cls}|${w.r.name}|${w.r.ref}`;
    let id = ids.get(key);
    if (id === undefined) { id = roads.length; ids.set(key, id); roads.push([w.r.name, w.r.en, w.r.ref, w.r.cls]); }
    wayRoad[i] = id; wayFlags[i] = (w.r.bridge ? WAY_BRIDGE : 0) | (w.r.tunnel ? WAY_TUNNEL : 0) | (w.r.emb ? WAY_EMBANKMENT : 0); wayStart[i] = w.pix[0]; wayLen[i] = w.pix.length;
    total += w.pix.length;
  });
  const dirs = new Uint8Array(total), z = new Int32Array(total), up = new Uint8Array(total);
  let o = 0;
  for (const w of ways) {
    for (let k = 0; k < w.pix.length; k++) {
      dirs[o + k] = k ? dirCode((w.pix[k] % g.nx) - (w.pix[k - 1] % g.nx), Math.floor(w.pix[k] / g.nx) - Math.floor(w.pix[k - 1] / g.nx)) : 255;
      z[o + k] = w.z[k]; up[o + k] = w.up[k];
    }
    o += w.pix.length;
  }
  let zmin = Infinity, zmax = -Infinity;
  for (const v of z) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  const scale = Math.max(1, Math.ceil((zmax - zmin) / 65000)), z0 = Math.round((zmax + zmin) / 2);
  return encodePack({ ...meta, grid: { lon0: g.lon0, lat1: g.lat1, cell: g.cell, nx: g.nx, ny: g.ny }, roads, classes: ROAD_CLASSES }, [
    { name: 'wayRoad', type: 'i32', n, data: wayRoad },
    { name: 'wayFlags', type: 'u8', n, data: wayFlags },
    { name: 'wayStart', type: 'i32', n, data: wayStart },
    { name: 'wayLen', type: 'i32', n, data: wayLen },
    { name: 'dirs', type: 'u8', n: total, data: dirs },
    { name: 'z', type: 'z16', n: total, run: total, scale, z0, data: z },
    { name: 'up', type: 'u8', n: total, data: up },
  ]);
}

/** Lines for a build log. */
export function roadLog(label, osmDate, res, extra = []) {
  const { ways, raised, samples, byClass, viaduct } = res;
  return [
    `${label} (OpenStreetMap ${osmDate || 'date unknown'}): ${ways.length} pieces, ${samples} road pixels`,
    `road pixels standing above the ground: ${((100 * raised) / Math.max(1, samples)).toFixed(1)}%; motorway pixels on a viaduct not tagged as a bridge: ${viaduct}`,
    ...ROAD_CLASSES.map((c, i) => `  ${c.padEnd(13)} ${String(byClass[i].n).padStart(8)} pixels, ${Math.round((100 * byClass[i].up) / Math.max(1, byClass[i].n))}% raised, mean raise ${(byClass[i].sum / Math.max(1, byClass[i].up)).toFixed(2)} m (cap ${RAISE_CAP[i]} m)`),
    ...extra,
  ];
}
