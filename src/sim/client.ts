// Main-thread side of the simulator: talks to the simulation and render workers and keeps the
// (small) results of the current run. Per-cell water levels live only in the render worker.
import type { WorkerIn, WorkerOut } from './worker.ts';
import type { RenderIn, RenderOut, View } from '../render/render.worker.ts';
import type { PointInfo, Overlay, GroundOptions } from '../render/flood-render.ts';
import type { FrameInfo, LevelInfo, LevelResult, Summary } from './run.ts';
import type { RunFileData, RunFileHeader } from './runfile.ts';
import type { AreaRequest } from './grid.ts';
import type { GridMeta } from './scenario.ts';
import type { Scenario } from './presets.ts';
import type { Theme } from '../colors.ts';
import type { RoadMeta } from './roads.ts';
import type { RoadStats } from '../render/road-render.ts';

export type { FrameInfo as Frame };

export interface RunResult {
  id: number;
  mode: 'city' | 'detail';
  area: AreaRequest;
  scenario: Scenario;
  levels: LevelInfo[]; // [city] or [city, detail]
  focus: number[]; // districts the figures are about
  frameCount: number;
  duration: number;
  cells: number;
  frames: FrameInfo[];
  done: boolean;
  elapsed: number;
  steps: number;
  summary?: Summary;
  /** set for a saved or ready-made run that was opened instead of simulated */
  name?: { en: string; th: string };
  savedKey?: string; // key in the browser's saved runs
  preset?: string;
}

export interface RunStatus { running: boolean; phase: 'idle' | 'loading' | 'running' | 'opening' | 'done' | 'error' | 'cancelled'; share: number; elapsed: number; message?: string }

export interface ImageReply { data: Uint8ClampedArray; width: number; height: number; view: View; run: number; frame: number; ms: number }

type Listener = () => void;

export class SimClient {
  meta: GridMeta | null = null;
  result: RunResult | null = null;
  status: RunStatus = { running: false, phase: 'loading', share: 0, elapsed: 0 };
  /** where runs are simulated: the graphics card or the CPU */
  engine: 'gpu' | 'cpu' = 'cpu';
  /** the roads of the model area (names, classes); null without a road file */
  roads: RoadMeta | null = null;
  private tests = new Map<number, (r: unknown) => void>();
  /** frames the render worker already has for the current run */
  available = { run: 0, frames: 0, done: false };
  private worker: Worker;
  private render: Worker;
  private nextId = 1;
  private nextReq = 1;
  private pending: { scenario: Scenario; area: AreaRequest } | null = null;
  private readyResolvers: { resolve: (m: GridMeta) => void; reject: (e: Error) => void }[] = [];
  private listeners = { status: new Set<Listener>(), frame: new Set<Listener>(), start: new Set<Listener>(), done: new Set<Listener>(), available: new Set<Listener>(), ready: new Set<Listener>() };
  private imageWaiters = new Map<number, (r: ImageReply | null) => void>();
  private pointWaiters = new Map<number, (r: PointInfo | null) => void>();
  private roadWaiters = new Map<number, (r: RoadStats | null) => void>();
  private exportWaiters = new Map<number, (r: { frames: Int16Array[][]; results: LevelResult[] } | null) => void>();
  private replayData: { header: RunFileHeader; data: RunFileData; savedKey?: string } | null = null;

  constructor(base: string) {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.render = new Worker(new URL('../render/render.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<WorkerOut>) => this.handle(e.data);
    this.render.onmessage = (e: MessageEvent<RenderOut>) => this.handleRender(e.data);
    const fail = (e: ErrorEvent) => this.setStatus({ running: false, phase: 'error', share: 0, elapsed: 0, message: e.message || 'Worker error' });
    this.worker.onerror = fail;
    this.render.onerror = fail;
    const ch = new MessageChannel();
    this.render.postMessage({ type: 'init', port: ch.port2 } satisfies RenderIn, [ch.port2]);
    this.worker.postMessage({ type: 'init', base, port: ch.port1 } satisfies WorkerIn, [ch.port1]);
  }

  /** The description of the model area. It arrives first; the terrain and roads follow (the 'ready' event).
   *  A run asked for in between starts as soon as they are there. */
  grid(): Promise<GridMeta> {
    if (this.meta) return Promise.resolve(this.meta);
    return new Promise((resolve, reject) => this.readyResolvers.push({ resolve, reject }));
  }

  on(kind: keyof SimClient['listeners'], fn: Listener) {
    this.listeners[kind].add(fn);
    return () => this.listeners[kind].delete(fn);
  }

  run(scenario: Scenario, area: AreaRequest, frames = 120) {
    if (this.status.running) this.cancel();
    this.replayData = null;
    const id = this.nextId++;
    // keep a deep copy so later edits do not change what this run used
    this.pending = { scenario: structuredClone(scenario), area: { ...area, districts: [...area.districts] } };
    this.activeId = id;
    this.setStatus({ running: true, phase: 'running', share: 0, elapsed: 0 });
    this.send({ type: 'run', id, scenario: this.pending.scenario, area: this.pending.area, frames });
  }

  /** Shows a saved or ready-made run: the levels are rebuilt from the terrain, the water comes from the file. */
  open(header: RunFileHeader, data: RunFileData, savedKey?: string) {
    if (this.status.running) this.cancel();
    const id = this.nextId++;
    this.pending = { scenario: header.scenario, area: header.area };
    this.replayData = { header, data, savedKey };
    this.activeId = id;
    this.setStatus({ running: true, phase: 'opening', share: 0, elapsed: 0 });
    this.send({ type: 'replay', id, scenario: header.scenario, area: header.area, frames: header.frameCount });
  }

  /** Copy of the current (finished) run's water levels, for saving it. */
  exportRun(): Promise<RunFileData | null> {
    const r = this.result;
    if (!r || !r.done) return Promise.resolve(null);
    const req = this.nextReq++;
    return new Promise((resolve) => {
      this.exportWaiters.set(req, (x) => resolve(x ? { frames: x.frames, results: x.results } : null));
      this.render.postMessage({ type: 'export', req, run: r.id } satisfies RenderIn);
    });
  }

  cancel() {
    if (!this.status.running) return;
    this.send({ type: 'cancel', id: this.activeId });
    this.setStatus({ ...this.status, running: false, phase: 'cancelled' });
  }

  /** Ask the render worker for a picture of the flood. Resolves null if a newer request replaced it. */
  draw(frame: number, overlay: Overlay, theme: Theme, view: View, ground?: GroundOptions): Promise<ImageReply | null> {
    const r = this.result;
    if (!r && overlay !== 'ground') return Promise.resolve(null);
    const req = this.nextReq++;
    // only the newest picture matters: older waiting requests are answered with null
    for (const [k, fn] of this.imageWaiters) { fn(null); this.imageWaiters.delete(k); }
    return new Promise((resolve) => {
      this.imageWaiters.set(req, resolve);
      this.render.postMessage({ type: 'render', req, run: r ? r.id : 0, frame, overlay, theme, view, ground } satisfies RenderIn);
    });
  }

  /** Water, ground and timing at a point (from the render worker, which holds the per-cell data). */
  query(frame: number, lon: number, lat: number): Promise<PointInfo | null> {
    const r = this.result;
    if (!r) return Promise.resolve(null);
    const req = this.nextReq++;
    return new Promise((resolve) => {
      this.pointWaiters.set(req, resolve);
      this.render.postMessage({ type: 'query', req, run: r.id, frame, lon, lat } satisfies RenderIn);
    });
  }

  /** Road figures at one moment ('max' = the worst of the run), from the render worker. */
  roadStats(frame: number | 'max'): Promise<RoadStats | null> {
    const r = this.result;
    if (!r || !this.roads) return Promise.resolve(null);
    const req = this.nextReq++;
    return new Promise((resolve) => {
      this.roadWaiters.set(req, resolve);
      this.render.postMessage({ type: 'roads', req, run: r.id, frame } satisfies RenderIn);
    });
  }

  private activeId = 0;
  private send(m: WorkerIn) { this.worker.postMessage(m); }

  /** Runs a scenario on the CPU and on the graphics card and compares them (for checking the GPU engine). */
  selfTest(scenario: Extract<WorkerIn, { type: 'selftest' }>['scenario'], area: Extract<WorkerIn, { type: 'selftest' }>['area'], frames = 24): Promise<unknown> {
    const id = 1e6 + Math.floor(Math.random() * 1e6);
    return new Promise((r) => { this.tests.set(id, r); this.send({ type: 'selftest', id, scenario, area, frames }); });
  }
  private emit(kind: keyof SimClient['listeners']) { for (const f of this.listeners[kind]) f(); }
  private setStatus(s: RunStatus) { this.status = s; this.emit('status'); }

  private handleRender(m: RenderOut) {
    if (m.type === 'image') {
      const fn = this.imageWaiters.get(m.req);
      this.imageWaiters.delete(m.req);
      fn?.({ data: m.data, width: m.width, height: m.height, view: m.view, run: m.run, frame: m.frame, ms: m.ms });
    } else if (m.type === 'empty') {
      const fn = this.imageWaiters.get(m.req);
      this.imageWaiters.delete(m.req);
      fn?.(null);
    } else if (m.type === 'point') {
      const fn = this.pointWaiters.get(m.req);
      this.pointWaiters.delete(m.req);
      fn?.(m.info ? { ...m.info, road: m.road } : null);
    } else if (m.type === 'roads') {
      const fn = this.roadWaiters.get(m.req);
      this.roadWaiters.delete(m.req);
      fn?.(m.stats);
    } else if (m.type === 'exported') {
      const fn = this.exportWaiters.get(m.req);
      this.exportWaiters.delete(m.req);
      fn?.(m.frames && m.results ? { frames: m.frames, results: m.results } : null);
    } else if (m.type === 'available') {
      this.available = { run: m.run, frames: m.frames, done: m.done };
      this.emit('available');
    }
  }

  /** The levels of a saved run are built: hand its water levels to the render worker. */
  private finishReplay(id: number, levels: LevelInfo[]) {
    const rp = this.replayData, r = this.result;
    if (!rp || !r) return;
    const bad = rp.header.levels.length !== levels.length || rp.header.levels.some((l, i) => l.nx !== levels[i].nx || l.ny !== levels[i].ny || l.M !== levels[i].M);
    if (bad) { this.setStatus({ running: false, phase: 'error', share: 0, elapsed: 0, message: 'This saved run does not fit the current map data' }); return; }
    const h = rp.header;
    Object.assign(r, { name: h.name, preset: h.preset, savedKey: rp.savedKey, focus: h.focus, duration: h.duration, cells: h.cells });
    this.emit('start');
    const frames = rp.data.frames;
    for (let k = 0; k < frames.length; k++) {
      // copies: the render worker takes the buffers, the file data stays usable for saving again
      const lv = frames[k].map((a) => a.slice());
      this.render.postMessage({ type: 'feed', feed: { type: 'frame', id, index: k, levels: lv } } satisfies RenderIn, lv.map((a) => a.buffer));
    }
    const res = rp.data.results.map((x) => ({ maxLevel: x.maxLevel.slice(), bandStart: x.bandStart.slice(), bandTime: x.bandTime.slice(), causes: x.causes.slice() }));
    this.render.postMessage({ type: 'feed', feed: { type: 'done', id, results: res } } satisfies RenderIn);
    r.frames = h.frames.slice(0, frames.length);
    r.frameCount = frames.length - 1;
    Object.assign(r, { done: true, summary: h.summary, elapsed: h.elapsed, steps: h.steps });
    this.emit('frame');
    this.setStatus({ running: false, phase: 'done', share: 1, elapsed: h.elapsed });
    this.emit('done');
  }

  private handle(m: WorkerOut) {
    if (m.type === 'grid') {
      this.meta = m.meta;
      for (const r of this.readyResolvers) r.resolve(m.meta);
      this.readyResolvers = [];
      return;
    }
    if (m.type === 'ready') {
      this.engine = m.engine;
      this.roads = m.roads;
      // a run may already be waiting for the terrain
      if (this.status.phase === 'loading' || this.status.phase === 'cancelled') this.setStatus({ running: false, phase: 'idle', share: 0, elapsed: 0 });
      this.emit('ready');
      return;
    }
    if (m.type === 'selftest') { this.tests.get(m.id)?.(m.report); this.tests.delete(m.id); return; }
    if ('id' in m && m.id !== this.activeId && m.type !== 'error') return;
    switch (m.type) {
      case 'progress':
        if (this.status.running) this.setStatus({ running: true, phase: 'running', share: m.share, elapsed: m.elapsed });
        break;
      case 'start':
        this.result = {
          id: m.id, mode: this.pending!.area.mode, area: this.pending!.area, scenario: this.pending!.scenario, levels: m.levels, focus: m.focus,
          frameCount: m.frames, duration: m.duration, cells: m.cells, frames: [], done: false, elapsed: 0, steps: 0,
        };
        if (m.replay) { this.finishReplay(m.id, m.levels); break; }
        this.emit('start');
        break;
      case 'frame': {
        const r = this.result;
        if (!r || r.id !== m.id) return;
        r.frames[m.index] = m.info;
        r.elapsed = m.elapsed;
        r.steps = m.info.steps;
        this.emit('frame');
        break;
      }
      case 'done': {
        const r = this.result;
        if (!r || r.id !== m.id) return;
        Object.assign(r, { done: true, summary: m.summary, elapsed: m.elapsed, steps: m.steps });
        this.engine = m.engine;
        this.setStatus({ running: false, phase: 'done', share: 1, elapsed: m.elapsed });
        this.emit('done');
        break;
      }
      case 'cancelled':
        break;
      case 'error':
        if (m.id && m.id !== this.activeId) return;
        for (const r of this.readyResolvers) r.reject(new Error(m.message));
        this.readyResolvers = [];
        this.setStatus({ running: false, phase: 'error', share: 0, elapsed: 0, message: m.message });
        break;
    }
  }
}
