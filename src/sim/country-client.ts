// The page's side of the whole-Thailand model: starts its worker when Thailand mode is first opened,
// keeps the frames of the latest run, and tells the panel and the map when something changes.
import type { CountryIn, CountryOut } from './country.worker.ts';
import type { CountryFrameLevel, CountryIndex, CountryLevelInfo, CountryScenario, CountryStats } from './country.ts';

export interface CountryStatus { phase: 'off' | 'loading' | 'ready' | 'preparing' | 'running' | 'done' | 'error'; message?: string; share: number; elapsed: number; engine: 'gpu' | 'cpu' }
export interface CountryRun { id: number; scenario: CountryScenario; info: CountryLevelInfo[]; frames: { levels: CountryFrameLevel[]; stats: CountryStats }[]; total: number; elapsed?: number }

export class CountryClient {
  index: CountryIndex | null = null;
  status: CountryStatus = { phase: 'off', share: 0, elapsed: 0, engine: 'cpu' };
  run: CountryRun | null = null;
  /** fine area already built and on the graphics card */
  prepared: string | null = null;
  private worker: Worker | null = null;
  private nextId = 1;
  private t0 = 0;
  private listeners = new Set<() => void>();
  constructor(private base: string) {}

  on(f: () => void) { this.listeners.add(f); return () => this.listeners.delete(f); }
  private emit() { for (const f of this.listeners) f(); }
  private set(s: Partial<CountryStatus>) { this.status = { ...this.status, ...s }; this.emit(); }
  private send(m: CountryIn) { this.worker!.postMessage(m); }

  /** Starts the worker and loads the country cells (once). */
  start() {
    if (this.worker) return;
    this.worker = new Worker(new URL('./country.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<CountryOut>) => this.handle(e.data);
    this.worker.onerror = (e) => this.set({ phase: 'error', message: e.message || 'Worker error' });
    this.set({ phase: 'loading', message: undefined });
    this.send({ type: 'init', base: this.base });
  }

  /** Builds a fine area ahead of the run (null: none). */
  prepare(patch: string | null) {
    if (!this.worker || this.status.phase === 'running' || patch === this.prepared) return;
    if (!patch) { this.prepared = null; return; }
    this.set({ phase: 'preparing' });
    this.send({ type: 'prepare', patch });
  }

  simulate(scenario: CountryScenario, frames = 24) {
    if (!this.worker) this.start();
    const id = this.nextId++;
    this.run = { id, scenario, info: [], frames: [], total: frames };
    this.t0 = performance.now();
    this.set({ phase: 'running', share: 0, elapsed: 0, message: undefined });
    this.send({ type: 'run', id, scenario, frames });
  }

  cancel() {
    if (this.run && this.status.phase === 'running') { this.send({ type: 'cancel', id: this.run.id }); this.set({ phase: 'ready', share: 0 }); }
  }

  private handle(m: CountryOut) {
    if (m.type === 'ready') { this.index = m.index; this.set({ phase: 'ready', engine: m.engine }); return; }
    if (m.type === 'prepared') { this.prepared = m.patch; if (this.status.phase === 'preparing') this.set({ phase: this.run?.frames.length ? 'done' : 'ready' }); else this.emit(); return; }
    if (m.type === 'error') { if (!m.id || m.id === this.run?.id) this.set({ phase: 'error', message: m.message }); return; }
    const r = this.run;
    if (!r || m.id !== r.id) return;
    if (m.type === 'start') { r.info = m.info; this.emit(); }
    else if (m.type === 'frame') {
      r.frames[m.index] = { levels: m.levels, stats: m.stats };
      this.set({ share: m.index / r.total, elapsed: performance.now() - this.t0 });
    } else if (m.type === 'done') { r.elapsed = m.elapsed; this.set({ phase: 'done', share: 1, elapsed: m.elapsed, engine: m.engine }); }
  }
}
