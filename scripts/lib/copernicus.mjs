// Shared by the data builds: cached downloads and Copernicus DEM (GLO-30 / GLO-90) mosaics on a lon/lat grid.
import fs from 'node:fs';
import path from 'node:path';

const log = (...a) => console.log(...a);
let CACHE = path.resolve('data', 'th');
/** Where downloads are kept. */
export function setCache(dir) { CACHE = dir; fs.mkdirSync(CACHE, { recursive: true }); }

// ---------------------------------------------------------------- downloads
export async function download(url, file) {
  if (fs.existsSync(file)) return true;
  for (let k = 0; k < 4; k++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'bangkok-flood-simulator data build (github.com/msurirak/GIS---applipcation)' } });
      if (r.status === 404 || r.status === 403) return false;
      if (!r.ok) throw new Error(`${r.status}`);
      fs.writeFileSync(file + '.part', Buffer.from(await r.arrayBuffer()));
      fs.renameSync(file + '.part', file);
      return true;
    } catch (e) { log(`retry ${url}: ${e.message}`); await new Promise((r) => setTimeout(r, 2000 * (k + 1))); }
  }
  throw new Error(`could not download ${url}`);
}

export const tileName = (res, lat, lon) => `Copernicus_DSM_COG_${res === 90 ? 30 : 10}_${lat < 0 ? 'S' : 'N'}${String(Math.abs(lat)).padStart(2, '0')}_00_${lon < 0 ? 'W' : 'E'}${String(Math.abs(lon)).padStart(3, '0')}_00_DEM`;
const bucket = (res) => `https://copernicus-dem-${res}m.s3.amazonaws.com`;
const tileLists = {};
export async function tileList(res) {
  if (tileLists[res]) return tileLists[res];
  const f = path.join(CACHE, `tiles-${res}.txt`);
  await download(`${bucket(res)}/tileList.txt`, f);
  return (tileLists[res] = new Set(fs.readFileSync(f, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)));
}

/** Heights (m) on a lon/lat grid from Copernicus tiles; NaN where no tile (open sea). */
export async function mosaic(res, g) {
  const z = new Float32Array(g.nx * g.ny).fill(NaN);
  const list = await tileList(res);
  const lat0 = g.lat1 - g.ny * g.cell, lon1 = g.lon0 + g.nx * g.cell;
  for (let la = Math.floor(lat0); la < Math.ceil(g.lat1); la++) {
    for (let lo = Math.floor(g.lon0); lo < Math.ceil(lon1); lo++) {
      const name = tileName(res, la, lo);
      if (!list.has(name)) continue;
      const file = path.join(CACHE, `${name}.tif`);
      if (!(await download(`${bucket(res)}/${name}/${name}.tif`, file))) continue;
      const { fromFile } = await import('geotiff');
      const img = await (await fromFile(file)).getImage();
      const [w, s, e, n] = img.getBoundingBox();
      const W = img.getWidth(), H = img.getHeight();
      const ras = await img.readRasters({ interleave: true });
      const x0 = Math.max(0, Math.floor((w - g.lon0) / g.cell)), x1 = Math.min(g.nx, Math.ceil((e - g.lon0) / g.cell));
      const y0 = Math.max(0, Math.floor((g.lat1 - n) / g.cell)), y1 = Math.min(g.ny, Math.ceil((g.lat1 - s) / g.cell));
      for (let y = y0; y < y1; y++) {
        const lat = g.lat1 - (y + 0.5) * g.cell;
        const ty = Math.floor(((n - lat) / (n - s)) * H);
        if (ty < 0 || ty >= H) continue;
        for (let x = x0; x < x1; x++) {
          const lon = g.lon0 + (x + 0.5) * g.cell;
          const tx = Math.floor(((lon - w) / (e - w)) * W);
          if (tx < 0 || tx >= W) continue;
          const v = ras[ty * W + tx];
          if (v > -500) z[y * g.nx + x] = v;
        }
      }
    }
  }
  return z;
}

