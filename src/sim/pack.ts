// A small container for the pre-built model files of the country model (public/sim/th/*.bin): a JSON
// header and typed arrays. Heights are stored as whole decimetres or centimetres, difference-coded so
// the gzip on top packs them well. The build script writes these files; the simulation worker reads them.
import { NO_DATA } from './level.ts';

export type PackArray = Float32Array | Uint8Array | Uint16Array | Int32Array;

/** How an array is stored:
 *  - f32 / u8 / u16 / i32: as is
 *  - dm16: heights (m) in whole decimetres, difference-coded within runs of `run` values (NO_DATA kept)
 *  - z16: ground heights (cm, Int32 in memory) as z0 + q * scale, difference-coded along rows of `run` values */
export interface PackField { name: string; type: 'f32' | 'u8' | 'u16' | 'i32' | 'dm16' | 'z16'; n: number; run?: number; scale?: number; z0?: number }

const MAGIC = 'BFTH';
const SENTINEL = 32767;

function align4(n: number) { return (n + 3) & ~3; }

/** Writes a pack (not compressed). `values` are the arrays as used in memory (metres for dm16, cm for z16). */
export function encodePack(meta: Record<string, unknown>, fields: (PackField & { data: ArrayLike<number> })[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const header: PackField[] = [];
  for (const f of fields) {
    const { data, ...spec } = f;
    if (data.length !== f.n) throw new Error(`${f.name}: ${data.length} values, expected ${f.n}`);
    let bytes: Uint8Array;
    if (f.type === 'f32') bytes = new Uint8Array(Float32Array.from(data).buffer);
    else if (f.type === 'u8') bytes = Uint8Array.from(data);
    else if (f.type === 'u16') bytes = new Uint8Array(Uint16Array.from(data).buffer);
    else if (f.type === 'i32') bytes = new Uint8Array(Int32Array.from(data).buffer);
    else if (f.type === 'dm16') {
      const run = f.run || 1, out = new Int16Array(f.n);
      for (let s = 0; s < f.n; s += run) {
        let prev = 0;
        for (let k = s; k < Math.min(f.n, s + run); k++) {
          const v = data[k];
          const q = v >= NO_DATA * 0.5 || !Number.isFinite(v) ? SENTINEL : Math.max(-32767, Math.min(32766, Math.round(v * 10)));
          out[k] = ((q - prev) << 16) >> 16;
          prev = q;
        }
      }
      bytes = new Uint8Array(out.buffer);
    } else {
      const run = f.run || 1, scale = f.scale || 1, z0 = f.z0 || 0, out = new Int16Array(f.n);
      for (let s = 0; s < f.n; s += run) {
        let prev = 0;
        for (let k = s; k < Math.min(f.n, s + run); k++) {
          const q = Math.max(-32768, Math.min(32767, Math.round((data[k] - z0) / scale)));
          out[k] = ((q - prev) << 16) >> 16;
          prev = q;
        }
      }
      bytes = new Uint8Array(out.buffer);
    }
    header.push(spec);
    const padded = new Uint8Array(align4(bytes.length));
    padded.set(bytes);
    parts.push(padded);
  }
  const head = new TextEncoder().encode(JSON.stringify({ meta, fields: header }));
  const headLen = align4(head.length);
  const total = 8 + headLen + parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  out.set(new TextEncoder().encode(MAGIC), 0);
  new DataView(out.buffer).setUint32(4, headLen, true);
  out.set(head, 8);
  let o = 8 + headLen;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Reads a pack (already unzipped). */
export function decodePack(buf: ArrayBuffer): { meta: Record<string, unknown>; arrays: Record<string, PackArray> } {
  const u8 = new Uint8Array(buf);
  if (new TextDecoder().decode(u8.subarray(0, 4)) !== MAGIC) throw new Error('Model file has an unknown format');
  const headLen = new DataView(buf).getUint32(4, true);
  const { meta, fields } = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + headLen)).replace(/\0+$/, '')) as { meta: Record<string, unknown>; fields: PackField[] };
  const arrays: Record<string, PackArray> = {};
  let o = 8 + headLen;
  for (const f of fields) {
    const size = f.type === 'u8' ? f.n : f.type === 'f32' || f.type === 'i32' ? f.n * 4 : f.n * 2;
    const raw = buf.slice(o, o + size);
    o += align4(size);
    if (f.type === 'f32') arrays[f.name] = new Float32Array(raw);
    else if (f.type === 'u8') arrays[f.name] = new Uint8Array(raw);
    else if (f.type === 'u16') arrays[f.name] = new Uint16Array(raw);
    else if (f.type === 'i32') arrays[f.name] = new Int32Array(raw);
    else {
      const d = new Int16Array(raw), run = f.run || 1;
      if (f.type === 'dm16') {
        const out = new Float32Array(f.n);
        for (let s = 0; s < f.n; s += run) {
          let q = 0;
          for (let k = s; k < Math.min(f.n, s + run); k++) { q = ((q + d[k]) << 16) >> 16; out[k] = q === SENTINEL ? NO_DATA : q / 10; }
        }
        arrays[f.name] = out;
      } else {
        const out = new Int32Array(f.n), scale = f.scale || 1, z0 = f.z0 || 0;
        for (let s = 0; s < f.n; s += run) {
          let q = 0;
          for (let k = s; k < Math.min(f.n, s + run); k++) { q = ((q + d[k]) << 16) >> 16; out[k] = z0 + q * scale; }
        }
        arrays[f.name] = out;
      }
    }
  }
  return { meta, arrays };
}
