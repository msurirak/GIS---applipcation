// Summaries computed from a run: flooded area over time, worst districts and causes.
// The worker sends small figures per frame (district shares, depths, totals) and a summary at
// the end; nothing here needs the per-cell water levels.
import type { RunResult } from './sim/client.ts';
import { EVENT_DAYS } from './data/sept2026.ts';

export interface DistrictRow { id: number; peakDepth: number; peakFlooded: number; cause: number }
export interface Summary {
  floodedKm2: number[]; // per frame (focus area)
  peakKm2: number;
  peakFrame: number;
  deepest: number; // m
  deepestAt: [number, number] | null;
  rainMcm: number;
  pumpedMcm: number;
  districts: DistrictRow[];
  causeShare: number[]; // 5 values summing to 1 (of flooded land)
}

export function floodedKm2(r: RunResult, index: number): number {
  return r.frames[index]?.floodedKm2 ?? 0;
}

export function summarize(r: RunResult): Summary {
  const km2: number[] = [];
  let peakKm2 = 0, peakFrame = 0;
  for (let k = 0; k < r.frames.length; k++) {
    const f = r.frames[k];
    if (!f) continue;
    km2[k] = f.floodedKm2;
    if (f.floodedKm2 > peakKm2) { peakKm2 = f.floodedKm2; peakFrame = k; }
  }
  const rows: DistrictRow[] = [];
  const cause = r.summary?.districtCause;
  for (const d of r.focus) {
    let pd = 0, pf = 0;
    for (const f of r.frames) if (f) { if (f.districtDepth[d] > pd) pd = f.districtDepth[d]; if (f.districtFlooded[d] > pf) pf = f.districtFlooded[d]; }
    rows.push({ id: d, peakDepth: pd, peakFlooded: pf, cause: cause ? cause[d] : -1 });
  }
  let last: RunResult["frames"][number] | null = null;
  for (let k = r.frames.length - 1; k >= 0 && !last; k--) last = r.frames[k] ?? null;
  return {
    floodedKm2: km2, peakKm2, peakFrame,
    deepest: r.summary?.deepest ?? 0,
    deepestAt: r.summary?.deepestAt ?? null,
    rainMcm: last ? (last.totals.rain || 0) / 1e6 : 0,
    pumpedMcm: last ? (last.totals.pumped || 0) / 1e6 : 0,
    districts: rows.sort((a, b) => b.peakFlooded - a.peakFlooded || b.peakDepth - a.peakDepth),
    causeShare: r.summary?.causeShare ?? [0, 0, 0, 0, 0],
  };
}

// ---------------------------------------------------------------- match with the real September 2026 flood

/** Reported level per district: the worst level on any day (0 none … 3 severe). */
export function reportedLevels(nd = 51) {
  const lv = new Array(nd).fill(0);
  for (const day of EVENT_DAYS) for (const [id, v] of Object.entries(day.severity)) lv[+id] = Math.max(lv[+id], v);
  return lv;
}

/** Share of a district's land under more than 10 cm, turned into the same 0-3 scale as the
 *  reports: a few streets (0.5%), widespread street flooding (4%), large areas (15%). */
export const LEVEL_CUTS = [0.005, 0.04, 0.15];
export const shareToLevel = (s: number) => (s >= LEVEL_CUTS[2] ? 3 : s >= LEVEL_CUTS[1] ? 2 : s >= LEVEL_CUTS[0] ? 1 : 0);

function ranks(v: number[]) {
  const idx = v.map((x, i) => [x, i] as [number, number]).sort((a, b) => a[0] - b[0]);
  const r = new Array(v.length).fill(0);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

export function spearman(a: number[], b: number[]) {
  const ra = ranks(a), rb = ranks(b), n = a.length;
  const ma = ra.reduce((s, x) => s + x, 0) / n, mb = rb.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export interface EventMatch {
  rho: number; // rank agreement, -1..1 (1 = same order as the reports)
  exact: number; // share of districts on exactly the reported level
  within1: number; // share within one level
  rows: { id: number; real: number; sim: number; share: number }[];
}

/** Compares the peak flooded share of each district with the reported September 2026 levels. */
export function matchEvent(peakShare: ArrayLike<number>, ids: number[]): EventMatch {
  const real = reportedLevels();
  const rows = ids.map((id) => ({ id, real: real[id], share: peakShare[id], sim: shareToLevel(peakShare[id]) }));
  const rho = spearman(rows.map((r) => r.real), rows.map((r) => r.share));
  const exact = rows.filter((r) => r.real === r.sim).length / rows.length;
  const within1 = rows.filter((r) => Math.abs(r.real - r.sim) <= 1).length / rows.length;
  return { rho, exact, within1, rows };
}

/** Event match for a finished run of the September 2026 replay (null for other storms). */
export function matchRun(r: RunResult): EventMatch | null {
  if (r.scenario.rainPreset !== 'sept2026' || !r.frames.length) return null;
  const nd = r.frames[0].districtFlooded.length;
  const peak = new Float32Array(nd);
  for (const f of r.frames) if (f) for (let d = 1; d < nd; d++) if (f.districtFlooded[d] > peak[d]) peak[d] = f.districtFlooded[d];
  return matchEvent(peak, r.focus);
}
