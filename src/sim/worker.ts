// Runs the flood engine off the main thread. Small numbers (district figures, totals) go to
// the page; the water levels for the map go straight to the render worker through a port.
import { gunzipIfNeeded, parseTerrain, type Fine } from './terrain.ts';
import { prebuildCity, Simulation, type FrameInfo, type LevelInfo, type LevelResult, type Summary } from './run.ts';
import type { AreaRequest } from './grid.ts';
import type { GridMeta } from './scenario.ts';
import { defaultScenario, type Scenario } from './presets.ts';
import { floodGpu, levelOnGpu } from './gpu.ts';
import { markRaised, parseRoads, roadMeta, withRoads, type RoadMeta, type RoadNet } from './roads.ts';

export type WorkerIn =
  | { type: 'init'; base: string; port: MessagePort }
  | { type: 'run'; id: number; scenario: Scenario; area: AreaRequest; frames: number }
  // show a saved run: only the levels are built (from the terrain), nothing is simulated
  | { type: 'replay'; id: number; scenario: Scenario; area: AreaRequest; frames: number }
  | { type: 'cancel'; id: number }
  // runs a scenario on the CPU and on the graphics card and compares them
  | { type: 'selftest'; id: number; scenario: Scenario; area: AreaRequest; frames: number };

export type WorkerOut =
  // the description of the model area, before the terrain and roads have arrived
  | { type: 'grid'; meta: GridMeta }
  | { type: 'ready'; engine: 'gpu' | 'cpu'; roads: RoadMeta | null }
  | { type: 'progress'; id: number; share: number; elapsed: number }
  | { type: 'start'; id: number; levels: LevelInfo[]; focus: number[]; frames: number; duration: number; cells: number; replay?: boolean }
  | { type: 'frame'; id: number; index: number; info: FrameInfo; elapsed: number }
  | { type: 'done'; id: number; summary: Summary; elapsed: number; steps: number; engine: 'gpu' | 'cpu' }
  | { type: 'selftest'; id: number; report: unknown }
  | { type: 'cancelled'; id: number }
  | { type: 'error'; id: number; message: string };

/** Messages for the render worker. */
export type RenderFeed =
  | { type: 'terrain'; nx: number; ny: number; lon0: number; lat1: number; cell: number; z: Int16Array; w: Uint8Array; d: Uint8Array }
  | { type: 'start'; id: number; levels: { info: LevelInfo; sEta: Float32Array; sN: Uint8Array | Uint16Array }[]; crest: number; focus: number[]; frames: number; roads: boolean }
  // the road pixels (see roads.ts), once after the terrain
  | { type: 'roads'; pix: Int32Array; z: Int32Array; raised: Uint8Array; wayOff: Int32Array; wayLen: Int32Array; wayFlags: Uint8Array; wayRoad: Int32Array; roadClass: Uint8Array; roadNamed: Uint8Array }
  | { type: 'frame'; id: number; index: number; levels: Int16Array[] }
  | { type: 'done'; id: number; results: LevelResult[] };

const ctx = self as unknown as { postMessage(m: WorkerOut, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<WorkerIn>) => void) | null };
let base = '/';
let meta: GridMeta | null = null;
let fine: Fine | null = null;
/** the same ground with raised roads written in (null: no road file) */
let fineRoads: Fine | null = null;
/** the ground a scenario runs on: with raised roads unless switched off (runs saved before roads: bare) */
const groundFor = (s: Scenario) => (s.roadBanks && fineRoads ? fineRoads : fine!);
let port: MessagePort | null = null;
let activeId = 0;
/** the graphics card, when this browser offers WebGPU (null: CPU only) */
let gpu: GPUDevice | null = null;

const post = (m: WorkerOut, transfer: Transferable[] = []) => ctx.postMessage(m, transfer);
const feed = (m: RenderFeed, transfer: Transferable[] = []) => port?.postMessage(m, transfer);
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/** settles once the terrain and roads are in; runs asked for earlier wait for it */
let loaded: Promise<void> = Promise.resolve();

async function init() {
  const [m, packed, roadsRaw] = await Promise.all([
    fetch(`${base}sim/grid.json`).then((r) => { if (!r.ok) throw new Error(`Could not load grid.json (${r.status})`); return r.json() as Promise<GridMeta>; }).then((g) => { post({ type: 'grid', meta: g }); return g; }),
    fetch(`${base}sim/terrain.bin`).then((r) => { if (!r.ok) throw new Error(`Could not load the terrain (${r.status})`); return r.arrayBuffer(); }),
    // roads are optional: without the file the model runs on bare ground
    fetch(`${base}sim/roads.bin`).then((r) => (r.ok ? r.arrayBuffer() : null), () => null),
  ]);
  fine = parseTerrain(await gunzipIfNeeded(packed));
  if (fine.nx !== m.fine.nx || fine.ny !== m.fine.ny) throw new Error('Terrain and grid.json do not match; run "npm run data" again');
  meta = m;
  let net: RoadNet | null = null;
  if (roadsRaw) {
    try {
      net = parseRoads(await gunzipIfNeeded(roadsRaw));
      if (net.grid.nx !== fine.nx || net.grid.ny !== fine.ny) throw new Error('road file does not fit the terrain');
      markRaised(net, fine);
      fineRoads = withRoads(fine, net);
    } catch (err) { console.warn('Roads not loaded:', err); net = null; fineRoads = null; }
  }
  gpu = await floodGpu();
  const F = m.fine;
  // the renderer gets its own copy of the terrain (bare ground) and of the road pixels
  feed({ type: 'terrain', nx: F.nx, ny: F.ny, lon0: F.lon0, lat1: F.lat1, cell: F.cell, z: (fine.z as Int16Array).slice(), w: fine.w.slice(), d: fine.d.slice() });
  if (net) {
    const roadClass = Uint8Array.from(net.roads, (r) => r[3]), roadNamed = Uint8Array.from(net.roads, (r) => (r[0] || r[1] || r[2] ? 1 : 0));
    feed({ type: 'roads', pix: net.pix.slice(), z: net.z.slice(), raised: net.raised.slice(), wayOff: net.wayOff.slice(), wayLen: net.wayLen.slice(), wayFlags: net.wayFlags.slice(), wayRoad: net.wayRoad.slice(), roadClass, roadNamed });
  }
  post({ type: 'ready', engine: gpu ? 'gpu' : 'cpu', roads: net ? roadMeta(net, F.dx) : null });
  // build the city's fine cells (storage tables, face sills) ahead and put them on the graphics card,
  // so the first run starts at once
  setTimeout(() => {
    try {
      const s = defaultScenario();
      const city = prebuildCity(groundFor(s), m, s);
      if (gpu) levelOnGpu(gpu, city);
    } catch (err) { console.warn('Could not build the city level ahead:', err); }
  }, 0);
}

async function run(id: number, scenario: Scenario, area: AreaRequest, frames: number, replay = false) {
  activeId = id;
  await loaded;
  if (activeId !== id) { post({ type: 'cancelled', id }); return; }
  if (!meta || !fine) throw new Error('Simulator data is not loaded yet');
  const t0 = performance.now();
  const sim = new Simulation(groundFor(scenario), meta, scenario, area, frames, replay, replay ? null : gpu);
  try { await runSim(sim, id, scenario, area, frames, replay, t0); } finally { sim.destroy(); }
}

async function runSim(sim: Simulation, id: number, scenario: Scenario, area: AreaRequest, frames: number, replay: boolean, t0: number) {
  const levels = sim.info();
  // the render worker gets the levels first, then the page hears about the start
  feed({ type: 'start', id, levels: sim.levels.map((l, i) => ({ info: levels[i], sEta: l.sEta, sN: l.sN })), crest: scenario.river.dikeCrest, focus: area.mode === 'detail' ? area.districts : [], frames, roads: !!(scenario.roadBanks && fineRoads) });
  post({ type: 'start', id, levels, focus: [...sim.focus], frames, duration: sim.duration, cells: sim.cells, replay });
  if (replay) return;

  const send = async (index: number) => {
    await sim.sync();
    const { stats, info } = sim.snapshot();
    const maps = stats.map((s) => s.level);
    feed({ type: 'frame', id, index, levels: maps }, maps.map((a) => a.buffer));
    post({ type: 'frame', id, index, info, elapsed: performance.now() - t0 });
  };
  await send(0);
  let lastYield = performance.now();
  for (let k = 1; k <= frames; k++) {
    const target = k * sim.frameDt;
    while (await sim.advanceChunkAsync(target)) {
      // let a cancel message through now and then
      if (performance.now() - lastYield > 40) {
        await pause();
        lastYield = performance.now();
        if (activeId !== id) { post({ type: 'cancelled', id }); return; }
      }
    }
    await send(k);
    post({ type: 'progress', id, share: k / frames, elapsed: performance.now() - t0 });
    await pause();
    lastYield = performance.now();
    if (activeId !== id) { post({ type: 'cancelled', id }); return; }
  }
  await sim.sync(true);
  const results = sim.results();
  const summary = sim.summary(results);
  feed({ type: 'done', id, results }, results.flatMap((r) => [r.maxLevel.buffer, r.bandStart.buffer, r.bandTime.buffer, r.causes.buffer]));
  post({ type: 'done', id, summary, elapsed: performance.now() - t0, steps: sim.steps, engine: sim.gpu ? 'gpu' : 'cpu' });
}

ctx.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    base = m.base;
    port = m.port;
    loaded = init();
    loaded.catch((err) => post({ type: 'error', id: 0, message: String(err?.message || err) }));
  } else if (m.type === 'run') {
    run(m.id, m.scenario, m.area, m.frames).catch((err) => {
      // a problem on the graphics card: run it again on the CPU, and stay there
      if (gpu) { console.warn('GPU engine failed, using the CPU:', err); gpu = null; run(m.id, m.scenario, m.area, m.frames).catch((e2) => post({ type: 'error', id: m.id, message: String(e2?.message || e2) })); return; }
      post({ type: 'error', id: m.id, message: String(err?.message || err) });
    });
  } else if (m.type === 'selftest') {
    selfTest(m.id, m.scenario, m.area, m.frames).then((report) => post({ type: 'selftest', id: m.id, report }), (err) => post({ type: 'selftest', id: m.id, report: { error: String(err?.message || err) } }));
  } else if (m.type === 'replay') {
    run(m.id, m.scenario, m.area, m.frames, true).catch((err) => post({ type: 'error', id: m.id, message: String(err?.message || err) }));
  } else if (m.type === 'cancel') {
    if (activeId === m.id) activeId = -1;
  }
};

/** Runs one scenario on the CPU and on the graphics card and compares the water. */
async function selfTest(id: number, scenario: Scenario, area: AreaRequest, frames: number) {
  await loaded;
  if (!meta || !fine) throw new Error('Simulator data is not loaded yet');
  if (!gpu) return { error: 'No WebGPU on this browser' };
  const go = async (dev: GPUDevice | null) => {
    const t0 = performance.now();
    const sim = new Simulation(groundFor(scenario), meta!, scenario, area, frames, false, dev);
    for (let k = 1; k <= frames; k++) while (await sim.advanceChunkAsync(k * sim.frameDt));
    await sim.sync(true);
    const ms = performance.now() - t0;
    const snap = sim.snapshot();
    const res = sim.results();
    const out = { ms: Math.round(ms), steps: sim.engines.map((e) => e.steps), totals: snap.stats.map((s) => s.totals), flooded: Array.from(snap.info.districtFlooded), maxLevel: res.map((r) => r.maxLevel), V: sim.engines.map((e) => Float32Array.from(e.V)) };
    sim.destroy();
    return out;
  };
  const cpu = await go(null);
  const gpuRun = await go(gpu);
  // compare deepest levels on land and the district flood shares
  let maxDiff = 0, sumDiff = 0, cells = 0;
  for (let l = 0; l < cpu.maxLevel.length; l++) for (let i = 0; i < cpu.maxLevel[l].length; i++) {
    const a = cpu.maxLevel[l][i], b = gpuRun.maxLevel[l][i];
    if (a < -32000 || b < -32000) continue;
    const d = Math.abs(a - b) / 100; maxDiff = Math.max(maxDiff, d); sumDiff += d; cells++;
  }
  const shareDiff = Math.max(...cpu.flooded.map((f, d) => Math.abs(f - gpuRun.flooded[d])));
  const vol = (r: typeof cpu) => r.V.map((v) => v.reduce((a, b) => a + b, 0));
  return {
    id, cpuMs: cpu.ms, gpuMs: gpuRun.ms, speedup: +(cpu.ms / Math.max(1, gpuRun.ms)).toFixed(1), steps: { cpu: cpu.steps, gpu: gpuRun.steps },
    maxLevelDiffM: +maxDiff.toFixed(3), meanLevelDiffM: +(sumDiff / Math.max(1, cells)).toFixed(4), cellsCompared: cells, districtShareDiffMax: +shareDiff.toFixed(4),
    rain: [cpu.totals[0].rain, gpuRun.totals[0].rain].map((v) => Math.round(v)), pumped: [cpu.totals[0].pumped, gpuRun.totals[0].pumped].map((v) => Math.round(v)),
    surfaceVolume: [vol(cpu), vol(gpuRun)],
  };
}
