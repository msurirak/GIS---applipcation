// Draws the flood images off the main thread. Water levels arrive straight from the simulation
// worker; the page asks for an image of the part of the map that is on screen.
import { displayGround, pointInfo, renderGroundMagnified, renderGroundNative, renderMagnified, renderNative, RenderRun, type FineData, type GroundOptions, type Overlay, type PointInfo } from './flood-render.ts';
import type { RenderFeed } from '../sim/worker.ts';
import type { Theme } from '../colors.ts';
import type { LevelResult } from '../sim/run.ts';

/** What the page wants drawn. Native = 30 m pixels x0..x1, y0..y1 averaged k x k; magnified =
 *  a lon/lat window at a given pixel size. */
export type View =
  | { kind: 'native'; x0: number; y0: number; x1: number; y1: number; k: number }
  | { kind: 'magnified'; lon0: number; lon1: number; latN: number; latS: number; width: number; height: number };

export type RenderIn =
  | { type: 'init'; port: MessagePort }
  | { type: 'render'; req: number; run: number; frame: number; overlay: Overlay; theme: Theme; view: View; ground?: GroundOptions }
  | { type: 'query'; req: number; run: number; frame: number; lon: number; lat: number }
  // water levels of a saved run, sent by the page instead of the simulation worker
  | { type: 'feed'; feed: RenderFeed }
  // copy of the current run's water levels, for saving it
  | { type: 'export'; req: number; run: number };

export type RenderOut =
  | { type: 'image'; req: number; run: number; frame: number; data: Uint8ClampedArray; width: number; height: number; view: View; ms: number }
  | { type: 'empty'; req: number; run: number }
  | { type: 'point'; req: number; info: PointInfo | null }
  | { type: 'available'; run: number; frames: number; done: boolean }
  | { type: 'exported'; req: number; frames: Int16Array[][] | null; results: LevelResult[] | null };

const ctx = self as unknown as { postMessage(m: RenderOut, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<RenderIn>) => void) | null };
let fine: FineData | null = null;
let bank: Float32Array | null = null;
let run: RenderRun | null = null;
let runId = 0;
let available = 0;
let done = false;
// the newest request waits here until its data has arrived
let pending: Extract<RenderIn, { type: 'render' }> | null = null;
// saved-run data that arrived before the levels it belongs to
let early: RenderFeed[] = [];

function onFeed(m: RenderFeed) {
  if (m.type === 'terrain') {
    fine = { nx: m.nx, ny: m.ny, lon0: m.lon0, lat1: m.lat1, cell: m.cell, z: m.z, w: m.w, d: m.d };
    bank = displayGround(fine);
    return;
  }
  if (!fine || !bank) return;
  if (m.type === 'start') {
    run = new RenderRun(fine, bank, m.levels, m.crest, m.focus);
    runId = m.id; available = 0; done = false;
    const waiting = early.filter((x) => 'id' in x && x.id === m.id);
    early = [];
    for (const x of waiting) onFeed(x);
  } else if ((m.type === 'frame' || m.type === 'done') && m.id > runId) {
    early.push(m);
    return;
  } else if (m.type === 'frame' && m.id === runId && run) {
    run.frames[m.index] = m.levels;
    available = Math.max(available, m.index + 1);
  } else if (m.type === 'done' && m.id === runId && run) {
    run.results = m.results;
    done = true;
  } else return;
  ctx.postMessage({ type: 'available', run: runId, frames: available, done });
  if (pending) tryRender();
}

function canDraw(r: Extract<RenderIn, { type: 'render' }>) {
  if (r.overlay === 'ground') return !!fine && (!r.run || !run || r.run !== runId || !r.ground?.water || !!run.frames[r.frame]);
  if (!run || r.run !== runId) return false;
  return r.overlay === 'depth' ? !!run.frames[r.frame] : done;
}

function tryRender() {
  const r = pending;
  if (!r) return;
  if (r.run !== runId && run && r.overlay !== 'ground') { pending = null; ctx.postMessage({ type: 'empty', req: r.req, run: r.run }); return; }
  if (!canDraw(r)) return; // wait for the data
  pending = null;
  const t0 = performance.now();
  const v = r.view;
  if (r.overlay === 'ground') {
    const rr = run && r.run === runId ? run : null;
    const opt = r.ground || { water: true, grid: true };
    // without a run, the grid of the 180 m city level is drawn
    const lv = rr ? rr.levels.map((l) => l.info) : [{ name: 'city', factor: 6, sub: 1, metres: 180, fx0: 0, fy0: 0, nx: Math.floor(fine!.nx / 6), ny: Math.floor(fine!.ny / 6), M: 10, lon0: fine!.lon0, lat1: fine!.lat1, cell: fine!.cell * 6, dx: 180, dy: 180 } as const];
    const im = v.kind === 'native'
      ? renderGroundNative(fine!, bank!, rr, r.frame, r.theme, v.x0, v.y0, v.x1, v.y1, v.k, opt)
      : renderGroundMagnified(fine!, bank!, rr, r.frame, r.theme, v.lon0, v.lon1, v.latN, v.latS, v.width, v.height, opt, lv);
    ctx.postMessage({ type: 'image', req: r.req, run: r.run, frame: r.frame, data: im.data, width: im.width, height: im.height, view: v, ms: performance.now() - t0 }, [im.data.buffer]);
    return;
  }
  const img = v.kind === 'native'
    ? renderNative(run!, r.frame, r.overlay, r.theme, v.x0, v.y0, v.x1, v.y1, v.k)
    : renderMagnified(run!, r.frame, r.overlay, r.theme, v.lon0, v.lon1, v.latN, v.latS, v.width, v.height);
  ctx.postMessage({ type: 'image', req: r.req, run: r.run, frame: r.frame, data: img.data, width: img.width, height: img.height, view: v, ms: performance.now() - t0 }, [img.data.buffer]);
}

ctx.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { m.port.onmessage = (ev: MessageEvent<RenderFeed>) => onFeed(ev.data); return; }
  if (m.type === 'render') {
    pending = m; // a newer request replaces an older one that is still waiting
    // let queued water levels arrive first, then draw
    setTimeout(tryRender, 0);
  } else if (m.type === 'feed') {
    onFeed(m.feed);
  } else if (m.type === 'export') {
    const ok = run && m.run === runId && done;
    ctx.postMessage({ type: 'exported', req: m.req, frames: ok ? run!.frames.slice(0, available) as Int16Array[][] : null, results: ok ? run!.results : null });
  } else if (m.type === 'query') {
    const ok = run && m.run === runId;
    ctx.postMessage({ type: 'point', req: m.req, info: ok ? pointInfo(run!, Math.min(m.frame, Math.max(0, available - 1)), m.lon, m.lat) : null });
  }
};
