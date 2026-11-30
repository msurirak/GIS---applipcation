// Runs the flood engine off the main thread. Small numbers (district figures, totals) go to
// the page; the water levels for the map go straight to the render worker through a port.
import { gunzipIfNeeded, parseTerrain, type Fine } from './terrain.ts';
import { Simulation, type FrameInfo, type LevelInfo, type LevelResult, type Summary } from './run.ts';
import type { AreaRequest } from './grid.ts';
import type { GridMeta } from './scenario.ts';
import type { Scenario } from './presets.ts';

export type WorkerIn =
  | { type: 'init'; base: string; port: MessagePort }
  | { type: 'run'; id: number; scenario: Scenario; area: AreaRequest; frames: number }
  // show a saved run: only the levels are built (from the terrain), nothing is simulated
  | { type: 'replay'; id: number; scenario: Scenario; area: AreaRequest; frames: number }
  | { type: 'cancel'; id: number };

export type WorkerOut =
  | { type: 'ready'; meta: GridMeta }
  | { type: 'progress'; id: number; share: number; elapsed: number }
  | { type: 'start'; id: number; levels: LevelInfo[]; focus: number[]; frames: number; duration: number; cells: number; replay?: boolean }
  | { type: 'frame'; id: number; index: number; info: FrameInfo; elapsed: number }
  | { type: 'done'; id: number; summary: Summary; elapsed: number; steps: number }
  | { type: 'cancelled'; id: number }
  | { type: 'error'; id: number; message: string };

/** Messages for the render worker. */
export type RenderFeed =
  | { type: 'terrain'; nx: number; ny: number; lon0: number; lat1: number; cell: number; z: Int16Array; w: Uint8Array; d: Uint8Array }
  | { type: 'start'; id: number; levels: { info: LevelInfo; sEta: Float32Array; sN: Uint8Array }[]; crest: number; focus: number[]; frames: number }
  | { type: 'frame'; id: number; index: number; levels: Int16Array[] }
  | { type: 'done'; id: number; results: LevelResult[] };

const ctx = self as unknown as { postMessage(m: WorkerOut, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<WorkerIn>) => void) | null };
let base = '/';
let meta: GridMeta | null = null;
let fine: Fine | null = null;
let port: MessagePort | null = null;
let activeId = 0;

const post = (m: WorkerOut, transfer: Transferable[] = []) => ctx.postMessage(m, transfer);
const feed = (m: RenderFeed, transfer: Transferable[] = []) => port?.postMessage(m, transfer);
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

async function init() {
  const [m, packed] = await Promise.all([
    fetch(`${base}sim/grid.json`).then((r) => { if (!r.ok) throw new Error(`Could not load grid.json (${r.status})`); return r.json() as Promise<GridMeta>; }),
    fetch(`${base}sim/terrain.bin`).then((r) => { if (!r.ok) throw new Error(`Could not load the terrain (${r.status})`); return r.arrayBuffer(); }),
  ]);
  fine = parseTerrain(await gunzipIfNeeded(packed));
  if (fine.nx !== m.fine.nx || fine.ny !== m.fine.ny) throw new Error('Terrain and grid.json do not match; run "npm run data" again');
  meta = m;
  const F = m.fine;
  // the renderer gets its own copy of the terrain
  feed({ type: 'terrain', nx: F.nx, ny: F.ny, lon0: F.lon0, lat1: F.lat1, cell: F.cell, z: fine.z.slice(), w: fine.w.slice(), d: fine.d.slice() });
  post({ type: 'ready', meta: m });
}

async function run(id: number, scenario: Scenario, area: AreaRequest, frames: number, replay = false) {
  if (!meta || !fine) throw new Error('Simulator data is not loaded yet');
  activeId = id;
  const t0 = performance.now();
  const sim = new Simulation(fine, meta, scenario, area, frames, replay);
  const levels = sim.info();
  // the render worker gets the levels first, then the page hears about the start
  feed({ type: 'start', id, levels: sim.levels.map((l, i) => ({ info: levels[i], sEta: l.sEta, sN: l.sN })), crest: scenario.river.dikeCrest, focus: area.mode === 'detail' ? area.districts : [], frames });
  post({ type: 'start', id, levels, focus: [...sim.focus], frames, duration: sim.duration, cells: sim.cells, replay });
  if (replay) return;

  const send = (index: number) => {
    const { stats, info } = sim.snapshot();
    const maps = stats.map((s) => s.level);
    feed({ type: 'frame', id, index, levels: maps }, maps.map((a) => a.buffer));
    post({ type: 'frame', id, index, info, elapsed: performance.now() - t0 });
  };
  send(0);
  let lastYield = performance.now();
  for (let k = 1; k <= frames; k++) {
    const target = k * sim.frameDt;
    while (sim.advanceChunk(target)) {
      // let a cancel message through now and then
      if (performance.now() - lastYield > 40) {
        await pause();
        lastYield = performance.now();
        if (activeId !== id) { post({ type: 'cancelled', id }); return; }
      }
    }
    send(k);
    post({ type: 'progress', id, share: k / frames, elapsed: performance.now() - t0 });
    await pause();
    lastYield = performance.now();
    if (activeId !== id) { post({ type: 'cancelled', id }); return; }
  }
  const results = sim.results();
  const summary = sim.summary(results);
  feed({ type: 'done', id, results }, results.flatMap((r) => [r.maxLevel.buffer, r.bandStart.buffer, r.bandTime.buffer, r.causes.buffer]));
  post({ type: 'done', id, summary, elapsed: performance.now() - t0, steps: sim.steps });
}

ctx.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    base = m.base;
    port = m.port;
    init().catch((err) => post({ type: 'error', id: 0, message: String(err?.message || err) }));
  } else if (m.type === 'run') {
    run(m.id, m.scenario, m.area, m.frames).catch((err) => post({ type: 'error', id: m.id, message: String(err?.message || err) }));
  } else if (m.type === 'replay') {
    run(m.id, m.scenario, m.area, m.frames, true).catch((err) => post({ type: 'error', id: m.id, message: String(err?.message || err) }));
  } else if (m.type === 'cancel') {
    if (activeId === m.id) activeId = -1;
  }
};
