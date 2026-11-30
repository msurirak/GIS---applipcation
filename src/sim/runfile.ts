// A finished run as one file: what the page needs to show it again without simulating.
// Used for saved runs (kept in the browser) and the ready-made September 2026 results.
//
// Layout (all of it gzip-compressed):
//   "BFR1" | uint32 header length | header JSON (UTF-8) | binary blocks
// Binary blocks, per level: every saved moment's water levels (Int16, cm; each moment stored as
// the difference from the one before, which compresses very well), then the end-of-run data:
// highest level (Int16), first time under water per breakpoint height (Int16 minutes, -1 never),
// time under water (Uint16 minutes) and main cause (Uint8).
// The levels themselves are not stored: they are rebuilt from the terrain (same result).
// No browser-only APIs: also used by the Node script that makes the ready-made results.
import type { FrameInfo, LevelInfo, LevelResult, Summary } from './run.ts';
import type { AreaRequest } from './grid.ts';
import type { Scenario } from './presets.ts';

export interface RunFileHeader {
  version: 1;
  name: { en: string; th: string };
  note?: { en: string; th: string };
  savedAt: string; // ISO date
  scenario: Scenario;
  area: AreaRequest;
  levels: LevelInfo[];
  focus: number[];
  frameCount: number;
  duration: number;
  cells: number;
  elapsed: number;
  steps: number;
  frames: FrameInfo[];
  summary: Summary;
  preset?: string; // id of a ready-made result
}

export interface RunFileData {
  frames: Int16Array[][]; // [moment][level]
  results: LevelResult[];
}

const MAGIC = 'BFR1';

// ---------------------------------------------------------------- typed arrays <-> JSON
const TYPED = '__t';
function toJSON(v: unknown): unknown {
  if (v instanceof Float32Array || v instanceof Float64Array) return { [TYPED]: v instanceof Float32Array ? 'f32' : 'f64', d: Array.from(v, (x) => Math.round(x * 1e5) / 1e5) };
  if (v instanceof Int8Array || v instanceof Uint8Array || v instanceof Int16Array || v instanceof Uint16Array || v instanceof Int32Array || v instanceof Uint32Array) {
    const k = v instanceof Int8Array ? 'i8' : v instanceof Uint8Array ? 'u8' : v instanceof Int16Array ? 'i16' : v instanceof Uint16Array ? 'u16' : v instanceof Int32Array ? 'i32' : 'u32';
    return { [TYPED]: k, d: Array.from(v) };
  }
  if (Array.isArray(v)) return v.map(toJSON);
  if (v && typeof v === 'object') { const o: Record<string, unknown> = {}; for (const [k, x] of Object.entries(v)) o[k] = toJSON(x); return o; }
  return v;
}
const CTOR: Record<string, { from(a: number[]): unknown }> = { f32: Float32Array, f64: Float64Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array };
function fromJSON(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(fromJSON);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o[TYPED] === 'string' && Array.isArray(o.d)) return CTOR[o[TYPED] as string].from(o.d as number[]);
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) out[k] = fromJSON(x);
    return out;
  }
  return v;
}

// ---------------------------------------------------------------- compression
async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
const gzip = (d: Uint8Array) => pipe(d, new CompressionStream('gzip'));
const gunzip = (d: Uint8Array) => pipe(d, new DecompressionStream('gzip'));

// ---------------------------------------------------------------- encode / decode
export async function encodeRun(header: RunFileHeader, data: RunFileData): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const nLevels = header.levels.length;
  for (let li = 0; li < nLevels; li++) {
    let prev: Int16Array | null = null;
    for (let k = 0; k < data.frames.length; k++) {
      const cur = data.frames[k][li];
      const d = new Int16Array(cur.length);
      if (prev) for (let i = 0; i < cur.length; i++) d[i] = (cur[i] - prev[i]) << 16 >> 16;
      else d.set(cur);
      parts.push(new Uint8Array(d.buffer));
      prev = cur;
    }
    const r = data.results[li];
    parts.push(new Uint8Array(r.maxLevel.buffer.slice(r.maxLevel.byteOffset, r.maxLevel.byteOffset + r.maxLevel.byteLength)));
    const bs = new Int16Array(r.bandStart.length), bt = new Uint16Array(r.bandTime.length);
    for (let i = 0; i < bs.length; i++) bs[i] = r.bandStart[i] < 0 ? -1 : Math.min(32767, Math.round(r.bandStart[i] / 60));
    for (let i = 0; i < bt.length; i++) bt[i] = Math.min(65535, Math.round(r.bandTime[i] / 60));
    parts.push(new Uint8Array(bs.buffer), new Uint8Array(bt.buffer), r.causes.slice());
  }
  const head = new TextEncoder().encode(JSON.stringify(toJSON({ ...header, frameCount: data.frames.length - 1 })));
  const total = 8 + head.length + parts.reduce((s, p) => s + p.length, 0);
  const buf = new Uint8Array(total);
  for (let i = 0; i < 4; i++) buf[i] = MAGIC.charCodeAt(i);
  new DataView(buf.buffer).setUint32(4, head.length, true);
  buf.set(head, 8);
  let o = 8 + head.length;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  return gzip(buf);
}

export async function decodeRun(packed: Uint8Array): Promise<{ header: RunFileHeader; data: RunFileData }> {
  const buf = packed[0] === 0x1f && packed[1] === 0x8b ? await gunzip(packed) : packed;
  const magic = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]);
  if (magic !== MAGIC) throw new Error('This is not a Bangkok Flood Simulator run file');
  const hl = new DataView(buf.buffer, buf.byteOffset).getUint32(4, true);
  const header = fromJSON(JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + hl)))) as RunFileHeader;
  if (header.version !== 1) throw new Error('This run file was made by a newer version of the simulator');
  let o = 8 + hl;
  const take = (bytes: number) => { const s = buf.slice(o, o + bytes); o += bytes; if (s.length < bytes) throw new Error('The run file is incomplete'); return s.buffer; };
  const F = header.frameCount + 1;
  const frames: Int16Array[][] = Array.from({ length: F }, () => []);
  const results: LevelResult[] = [];
  for (const lv of header.levels) {
    const n = lv.nx * lv.ny, nm = n * lv.M;
    let prev: Int16Array | null = null;
    for (let k = 0; k < F; k++) {
      const d = new Int16Array(take(n * 2));
      if (prev) for (let i = 0; i < n; i++) d[i] = (d[i] + prev[i]) << 16 >> 16;
      frames[k].push(d);
      prev = d;
    }
    const maxLevel = new Int16Array(take(n * 2));
    const bs = new Int16Array(take(nm * 2)), bt = new Uint16Array(take(nm * 2));
    const causes = new Uint8Array(take(n));
    const bandStart = new Float32Array(nm), bandTime = new Float32Array(nm);
    for (let i = 0; i < nm; i++) { bandStart[i] = bs[i] < 0 ? -1 : bs[i] * 60; bandTime[i] = bt[i] * 60; }
    results.push({ maxLevel, bandStart, bandTime, causes });
  }
  return { header, data: { frames, results } };
}
