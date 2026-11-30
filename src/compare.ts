// Comparing one district in one run with a district in another run (or the same run), and
// explaining the difference from the things that drive flooding in the model.
import type { FrameInfo, Summary } from './sim/run.ts';
import type { Scenario } from './sim/presets.ts';
import type { GridMeta } from './sim/scenario.ts';
import { districtSettings } from './sim/scenario.ts';
import { reportedLevels } from './analysis.ts';

/** What a comparison needs from a run (a live run, a saved one or a ready-made one). */
export interface RunLike {
  key: string; // 'current', a saved key or a preset id
  name: string;
  scenario: Scenario;
  focus: number[];
  frames: FrameInfo[];
  summary?: Summary;
  duration: number;
  levelsText: string; // e.g. "180 m + 30 m"
}

export interface DistrictMetrics {
  id: number;
  inFocus: boolean;
  peakShare: number; // share of land under > 10 cm at the worst moment
  peakKm2: number;
  peakDepth: number; // m, mean depth on the flooded land at its deepest
  peakAtH: number | null; // hours from the start
  floodedHours: number; // hours with more than 1 % of the land flooded
  rainMm: number;
  rainPeak: number; // mm/h
  fillPeak: number; // 0..1 canals
  fullHours: number; // hours with canals at 95 % or more
  pumpedMcm: number; // million m3 pumped out of the district
  spilledMcm: number; // million m3 that came back out of full canals
  cause: number; // main cause (-1 none)
  reported: number; // September 2026 reports (0-3), -1 if not that event
  // fixed properties of the district and the settings of the run
  lowZ: number; meanZ: number; urban: number; areaKm2: number;
  storagePerKm2: number; // m3 of canal + pond storage per km2
  pumpPerKm2: number; // m3/s of pumping per km2
  pipeDesign: number; // mm/h street drains are built for
  clog: number;
  riverside: boolean; riverStage: number; wallTop: number;
}

export function metrics(meta: GridMeta, run: RunLike, id: number): DistrictMetrics {
  const d = meta.districts[id - 1];
  const fr = run.frames.filter(Boolean);
  const dtH = fr.length > 1 ? (fr[1].t - fr[0].t) / 3600 : 1;
  let peakShare = 0, peakDepth = 0, peakAt: number | null = null, floodedH = 0, rain = 0, rainPeak = 0, fill = 0, fullH = 0, pumped = 0, spilled = 0;
  for (let k = 0; k < fr.length; k++) {
    const f = fr[k];
    const sh = f.districtFlooded[id] || 0;
    if (sh > peakShare) { peakShare = sh; peakAt = f.t / 3600; }
    if (f.districtDepth[id] > peakDepth) peakDepth = f.districtDepth[id];
    if (sh > 0.01) floodedH += dtH;
    if (k > 0) {
      // rain: mean of the two moments around each step; flows are already averages over the step
      rain += ((f.districtRain[id] + fr[k - 1].districtRain[id]) / 2) * dtH;
      pumped += (f.districtPump[id] || 0) * dtH * 3600;
      spilled += (f.districtSpill?.[id] || 0) * dtH * 3600;
    }
    rainPeak = Math.max(rainPeak, f.districtRain[id] || 0);
    fill = Math.max(fill, f.districtFill[id] || 0);
    if ((f.districtFill[id] || 0) >= 0.95) fullH += dtH;
  }
  const ds = districtSettings(meta, run.scenario)[id];
  const area = d.areaKm2 || 1;
  return {
    id, inFocus: run.focus.includes(id),
    peakShare, peakKm2: peakShare * area, peakDepth, peakAtH: peakShare > 0.001 ? peakAt : null, floodedHours: floodedH,
    rainMm: rain, rainPeak, fillPeak: fill, fullHours: fullH, pumpedMcm: pumped / 1e6, spilledMcm: spilled / 1e6,
    cause: run.summary?.districtCause?.[id] ?? -1,
    reported: run.scenario.rainPreset === 'sept2026' ? reportedLevels()[id] : -1,
    lowZ: d.lowZ, meanZ: d.meanZ, urban: d.urban, areaKm2: d.areaKm2,
    storagePerKm2: ds.storageCap / area, pumpPerKm2: ds.pumpCap / area, pipeDesign: ds.pipeDesign, clog: ds.clog,
    riverside: d.riverside, riverStage: run.scenario.river.stage, wallTop: run.scenario.river.dikeCrest,
  };
}

/** One reason, with how much it likely explains (bigger = more). */
export interface Reason { key: string; weight: number; vars: Record<string, string | number> }

const ratio = (a: number, b: number) => (Math.max(a, b) + 1e-9) / (Math.min(a, b) + 1e-9);

/** Why A flooded more (or less) than B. `wet` = which side flooded more. */
export function reasons(a: DistrictMetrics, b: DistrictMetrics): { wet: 'a' | 'b' | 'same'; list: Reason[] } {
  const diff = a.peakShare - b.peakShare;
  const wet = Math.abs(diff) < 0.003 && Math.abs(a.peakDepth - b.peakDepth) < 0.03 ? 'same' : diff > 0 || (Math.abs(diff) < 0.003 && a.peakDepth > b.peakDepth) ? 'a' : 'b';
  const W = wet === 'b' ? b : a, D = wet === 'b' ? a : b; // wetter, drier
  const list: Reason[] = [];
  const pc = (x: number) => Math.round(x * 100);
  const r1 = (x: number) => Math.round(x * 10) / 10;
  // 1. rain
  if (W.rainMm > D.rainMm * 1.12 && W.rainMm - D.rainMm > 8) list.push({ key: 'why.moreRain', weight: 3 * Math.min(3, W.rainMm / Math.max(1, D.rainMm)), vars: { w: Math.round(W.rainMm), d: Math.round(D.rainMm), p: pc(W.rainMm / Math.max(1, D.rainMm) - 1) } });
  else if (D.rainMm > W.rainMm * 1.12 && D.rainMm - W.rainMm > 8) list.push({ key: 'why.lessRainStill', weight: 2.5, vars: { w: Math.round(W.rainMm), d: Math.round(D.rainMm) } });
  if (W.rainPeak > D.rainPeak * 1.3 && W.rainPeak - D.rainPeak > 5) list.push({ key: 'why.harderRain', weight: 1.5, vars: { w: Math.round(W.rainPeak), d: Math.round(D.rainPeak) } });
  // 2. canals full -> street drains back up
  if (W.fullHours > D.fullHours + 1 || (W.fillPeak > 0.95 && D.fillPeak < 0.9)) list.push({ key: 'why.canalsFull', weight: 2.5 + Math.min(2, (W.fullHours - D.fullHours) / 6), vars: { wh: r1(W.fullHours), wf: pc(W.fillPeak), df: pc(D.fillPeak), dh: r1(D.fullHours) } });
  // 3. pumping and storage per km2 (how fast and how much the canals can take away)
  if (D.pumpPerKm2 > W.pumpPerKm2 * 1.3) list.push({ key: 'why.lessPump', weight: 1.5 * Math.min(3, ratio(D.pumpPerKm2, W.pumpPerKm2)), vars: { w: r1(W.pumpPerKm2), d: r1(D.pumpPerKm2), x: r1(ratio(D.pumpPerKm2, W.pumpPerKm2)) } });
  if (D.storagePerKm2 > W.storagePerKm2 * 1.3) list.push({ key: 'why.lessStorage', weight: 1.2 * Math.min(3, ratio(D.storagePerKm2, W.storagePerKm2)), vars: { w: Math.round(W.storagePerKm2 / 1000), d: Math.round(D.storagePerKm2 / 1000) } });
  // 4. ground
  if (D.lowZ - W.lowZ > 0.25) list.push({ key: 'why.lowerGround', weight: 1.5 + (D.lowZ - W.lowZ), vars: { w: W.lowZ.toFixed(2), d: D.lowZ.toFixed(2), m: (D.lowZ - W.lowZ).toFixed(2) } });
  // 5. street drains and soil
  if (D.pipeDesign > W.pipeDesign * 1.15) list.push({ key: 'why.smallerDrains', weight: 1.2, vars: { w: Math.round(W.pipeDesign), d: Math.round(D.pipeDesign) } });
  if (W.clog > D.clog + 0.1) list.push({ key: 'why.moreClog', weight: 1.5, vars: { w: pc(W.clog), d: pc(D.clog) } });
  if (W.urban < D.urban) list.push({ key: 'why.moreRunoff', weight: 0.8 * (D.urban - W.urban), vars: { w: W.urban, d: D.urban } });
  // 6. river
  if (W.riverside && !D.riverside && W.riverStage >= W.wallTop - 0.05) list.push({ key: 'why.river', weight: 3, vars: { s: W.riverStage.toFixed(1), c: W.wallTop.toFixed(1) } });
  else if (W.riverStage > D.riverStage + 0.3) list.push({ key: 'why.riverHigh', weight: 1.2, vars: { w: W.riverStage.toFixed(1), d: D.riverStage.toFixed(1) } });
  // 7. bigger district with fields and ponds: same depth spreads less of the land
  if (D.areaKm2 > W.areaKm2 * 2 && D.urban >= 2) list.push({ key: 'why.bigRural', weight: 0.7, vars: { d: Math.round(D.areaKm2), w: Math.round(W.areaKm2) } });
  list.sort((x, y) => y.weight - x.weight);
  if (!list.length && wet !== 'same') list.push({ key: 'why.flow', weight: 0.5, vars: {} });
  return { wet, list };
}
