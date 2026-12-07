// Runs the whole-Thailand model off the page: loads the pre-built country cells (and builds a fine area
// when one is picked), puts them on the graphics card ahead of time, and streams the flooded land.
import { floodGpu, levelOnGpu } from './gpu.ts';
import { CountrySimulation, loadCountry, loadPatch, type CountryFrameLevel, type CountryIndex, type CountryLevelInfo, type CountryScenario, type CountryStats } from './country.ts';

export type CountryIn =
  | { type: 'init'; base: string }
  | { type: 'prepare'; patch: string | null }
  | { type: 'run'; id: number; scenario: CountryScenario; frames: number }
  | { type: 'cancel'; id: number };
export type CountryOut =
  | { type: 'ready'; index: CountryIndex; engine: 'gpu' | 'cpu'; cells: number }
  | { type: 'prepared'; patch: string | null; cells: number }
  | { type: 'error'; id?: number; message: string }
  | { type: 'start'; id: number; info: CountryLevelInfo[]; frames: number }
  | { type: 'frame'; id: number; index: number; levels: CountryFrameLevel[]; stats: CountryStats }
  | { type: 'done'; id: number; elapsed: number; steps: number; engine: 'gpu' | 'cpu' }
  | { type: 'cancelled'; id: number };

const ctx = self as unknown as { postMessage(m: CountryOut, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<CountryIn>) => void) | null };
const post = (m: CountryOut, transfer: Transferable[] = []) => ctx.postMessage(m, transfer);
let base = '';
let gpu: GPUDevice | null = null;
let gpuReady: Promise<GPUDevice | null> | null = null;
let active = 0;

async function device() {
  gpu = await (gpuReady ??= floodGpu());
  return gpu;
}

async function prepare(patch: string | null) {
  const country = await loadCountry(base);
  const dev = await device();
  if (dev) levelOnGpu(dev, country.level);
  let cells = 0;
  if (patch) {
    const info = country.index.patches.find((p) => p.id === patch);
    if (info) {
      const p = await loadPatch(base, info);
      if (dev) levelOnGpu(dev, p.level);
      cells = p.level.n;
    }
  }
  return cells;
}

async function run(id: number, s: CountryScenario, frames: number) {
  const t0 = performance.now();
  const country = await loadCountry(base);
  const info = s.patch ? country.index.patches.find((p) => p.id === s.patch) : null;
  const patch = info ? await loadPatch(base, info) : null;
  const sim = new CountrySimulation(country, patch, s, frames, await device());
  try {
    post({ type: 'start', id, info: sim.info, frames });
    const send = async (index: number) => {
      await sim.sync();
      const { levels, stats } = sim.snapshot();
      post({ type: 'frame', id, index, levels, stats }, levels.flatMap((l) => [l.flooded.buffer, l.depth.buffer]));
    };
    await sim.spinUp();
    if (active !== id) { post({ type: 'cancelled', id }); return; }
    await send(0);
    for (let k = 1; k <= frames; k++) {
      while (await sim.advanceChunkAsync(sim.t0 + k * sim.frameDt)) {
        if (!sim.gpu) await new Promise((r) => setTimeout(r, 0)); // let a cancel through
        if (active !== id) { post({ type: 'cancelled', id }); return; }
      }
      if (active !== id) { post({ type: 'cancelled', id }); return; }
      await send(k);
    }
    post({ type: 'done', id, elapsed: performance.now() - t0, steps: sim.steps, engine: sim.gpu ? 'gpu' : 'cpu' });
  } finally {
    sim.destroy();
  }
}

ctx.onmessage = (e: MessageEvent<CountryIn>) => {
  const m = e.data;
  if (m.type === 'init') {
    base = m.base;
    Promise.all([loadCountry(base), device()]).then(
      ([c, dev]) => {
        if (dev) levelOnGpu(dev, c.level);
        post({ type: 'ready', index: c.index, engine: dev ? 'gpu' : 'cpu', cells: c.level.n });
      },
      (err) => post({ type: 'error', message: String(err?.message || err) }),
    );
  } else if (m.type === 'prepare') {
    prepare(m.patch).then((cells) => post({ type: 'prepared', patch: m.patch, cells }), (err) => post({ type: 'error', message: String(err?.message || err) }));
  } else if (m.type === 'run') {
    active = m.id;
    run(m.id, m.scenario, m.frames).catch((err) => {
      if (gpu) {
        // a problem on the graphics card: run it again on the CPU, and stay there
        console.warn('Country model: GPU failed, using the CPU:', err);
        gpu = null; gpuReady = Promise.resolve(null);
        run(m.id, m.scenario, m.frames).catch((e2) => post({ type: 'error', id: m.id, message: String(e2?.message || e2) }));
        return;
      }
      post({ type: 'error', id: m.id, message: String(err?.message || err) });
    });
  } else if (m.type === 'cancel') {
    if (active === m.id) active = 0;
  }
};
