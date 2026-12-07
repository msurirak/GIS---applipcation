// The 30 m terrain pack (public/sim/terrain.bin): heights, district ids and water flags.
// Every simulation level is built from it, so every level knows the 30 m ground.

export interface Fine {
  nx: number;
  ny: number;
  z: Int16Array | Int32Array; // ground height in cm above mean sea level
  d: Uint8Array; // district id (0 = outside Bangkok)
  w: Uint8Array; // bits 0-1 water class (1 drain, 2 canal, 3 river), 4 flood wall, 8 sea, 16 pond
  cf: Uint8Array; // share of nearby canals/drains (0..255), smoothed so every level sees the same total
  /** raised roads already written into z (see roads.ts); coarse levels also turn them into weirs on cell faces */
  roads?: RoadLines;
}

/** Roads as chains of 30 m pixels with the height of the road surface (cm). `raised` marks the samples that
 *  stand above the ground and hold water (not bridges, tunnels or water pixels). */
export interface RoadLines { pix: Int32Array; z: Int32Array; raised: Uint8Array; wayOff: Int32Array; wayLen: Int32Array }

export const W_CLASS = 3;
export const W_RIVER = 3;
export const W_DIKE = 4;
export const W_SEA = 8;
export const W_POND = 16;

/** Unzips the pack if needed (some servers already do this for us). */
export async function gunzipIfNeeded(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const u8 = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack the terrain data (DecompressionStream missing). Please use a current browser.');
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** Reads the unzipped pack. */
export function parseTerrain(raw: ArrayBuffer): Fine {
  const head = new DataView(raw, 0, 16);
  const magic = String.fromCharCode(head.getUint8(0), head.getUint8(1), head.getUint8(2), head.getUint8(3));
  if (magic !== 'BFS2') throw new Error('Terrain data has an unknown format; run "npm run data" again');
  const nx = head.getUint32(4, true), ny = head.getUint32(8, true), n = nx * ny;
  if (raw.byteLength < 16 + n * 4) throw new Error('Terrain data is incomplete');
  const delta = new Int16Array(raw.slice(16, 16 + n * 2));
  const z = new Int16Array(n);
  for (let y = 0; y < ny; y++) {
    const row = y * nx;
    let v = 0;
    for (let x = 0; x < nx; x++) { v = (v + delta[row + x]) << 16 >> 16; z[row + x] = v; }
  }
  const d = new Uint8Array(raw.slice(16 + n * 2, 16 + n * 3));
  const w = new Uint8Array(raw.slice(16 + n * 3, 16 + n * 4));
  return { nx, ny, z, d, w, cf: canalShare(nx, ny, w) };
}

/** Canals take street water from roughly 75 m around them: spread each canal (1) or drain (0.4)
 *  pixel over a 5x5 window. The total stays the same, so coarse and fine levels drain alike. */
export function canalShare(nx: number, ny: number, w: Uint8Array) {
  const n = nx * ny;
  const src = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = w[i] & W_CLASS; src[i] = c === 2 ? 1 : c === 1 ? 0.4 : 0; }
  const r = 2, tmp = new Float32Array(n), out = new Uint8Array(n);
  for (let y = 0; y < ny; y++) {
    const row = y * nx;
    let s = 0;
    for (let x = -r; x < nx + r; x++) {
      if (x + r < nx) s += src[row + x + r];
      if (x - r - 1 >= 0) s -= src[row + x - r - 1];
      if (x >= 0 && x < nx) tmp[row + x] = s;
    }
  }
  const k = 1 / ((2 * r + 1) * (2 * r + 1));
  for (let x = 0; x < nx; x++) {
    let s = 0;
    for (let y = -r; y < ny + r; y++) {
      if (y + r < ny) s += tmp[(y + r) * nx + x];
      if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * nx + x];
      if (y >= 0 && y < ny) out[y * nx + x] = Math.min(255, Math.round(s * k * 255));
    }
  }
  return out;
}
