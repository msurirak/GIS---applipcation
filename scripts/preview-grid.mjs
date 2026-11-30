// Draws the 30 m ground (with rivers, canals, ponds, flood walls and districts) to a PNG so it can
// be checked by eye. Every 3rd pixel by default.
// Usage: node scripts/preview-grid.mjs <out.png> [step]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseTerrain } from '../src/sim/terrain.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const raw = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public', 'sim', 'terrain.bin')));
const { nx: NX, ny: NY, z, d, w } = parseTerrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const step = Math.max(1, +(process.argv[3] || 3));
const nx = Math.floor(NX / step), ny = Math.floor(NY / step);

const rgb = Buffer.alloc(nx * ny * 3);
for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
  const X = x * step, Y = y * step, i = Y * NX + X;
  const t = Math.max(0, Math.min(1, (z[i] / 100 + 0.5) / 4.5));
  let r = 40 + 200 * t, g = 120 + 100 * t, b = 60 + 60 * t;
  if (!d[i]) { r *= 0.45; g *= 0.45; b *= 0.45; }
  const cls = w[i] & 3;
  if (cls === 3) [r, g, b] = [20, 60, 200];
  else if (cls === 2) [r, g, b] = [60, 140, 255];
  if (w[i] & 16) [r, g, b] = [0, 190, 190];
  if (w[i] & 4) [r, g, b] = [230, 40, 40];
  if (w[i] & 8) [r, g, b] = [10, 30, 90];
  if (d[i] && ((X + step < NX && d[i + step] !== d[i]) || (Y + step < NY && d[i + step * NX] !== d[i]))) [r, g, b] = [0, 0, 0];
  const o = (y * nx + x) * 3;
  rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b;
}

function png(width, height, data) {
  const crcTable = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (buf) => { let c = -1; for (const v of buf) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, body) => { const len = Buffer.alloc(4); len.writeUInt32BE(body.length); const tb = Buffer.concat([Buffer.from(type), body]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(tb)); return Buffer.concat([len, tb, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) data.copy(rows, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const out = process.argv[2] || 'grid.png';
fs.writeFileSync(out, png(nx, ny, rgb));
console.log('wrote', out, nx, 'x', ny);
