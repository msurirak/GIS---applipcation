// Compare tab: one district in one run against a district in another run (or the same run),
// with the reasons for the difference, plus the list of saved runs.
import { h } from './dom.ts';
import { t, pick, type Key } from '../i18n.ts';
import { type Ctx, districtName, fmt, fmtDepth, fmtHours } from '../ctx.ts';
import { renderPanel, sec } from './panels.ts';
import { savedSection } from './runs-panel.ts';
import { savedRuns, openedPresets, PRESETS } from '../saved.ts';
import { metrics, reasons, type DistrictMetrics, type RunLike } from '../compare.ts';
import { CAUSES } from '../sim/engine.ts';

interface Pick { run: string; d: number }
const sel: { a: Pick | null; b: Pick | null } = { a: null, b: null };

/** Every run that can be compared: the one on screen, saved ones and ready-made ones opened. */
function sources(ctx: Ctx): RunLike[] {
  const out: RunLike[] = [];
  const r = ctx.client.result;
  if (r && r.done && r.frames.length) {
    out.push({ key: 'current', name: r.name ? pick(r.name) : t('cmp2.thisRun'), scenario: r.scenario, focus: r.focus, frames: r.frames, summary: r.summary, duration: r.duration, levelsText: r.levels.map((l) => `${l.metres} m`).join(' + ') });
  }
  for (const s of savedRuns) {
    if (r?.savedKey === s.key) continue;
    const hd = s.header;
    out.push({ key: s.key, name: pick(hd.name), scenario: hd.scenario, focus: hd.focus, frames: hd.frames, summary: hd.summary, duration: hd.duration, levelsText: hd.levels.map((l) => `${l.metres} m`).join(' + ') });
  }
  for (const [id, hd] of openedPresets) {
    if (r?.preset === id) continue;
    const p = PRESETS.find((x) => x.id === id);
    out.push({ key: `preset:${id}`, name: `${t('runs.readyShort')}: ${p ? pick(p.name) : id}`, scenario: hd.scenario, focus: hd.focus, frames: hd.frames, summary: hd.summary, duration: hd.duration, levelsText: hd.levels.map((l) => `${l.metres} m`).join(' + ') });
  }
  return out;
}

function worstDistricts(run: RunLike) {
  const peak = new Map<number, number>();
  for (const f of run.frames) if (f) for (const d of run.focus) peak.set(d, Math.max(peak.get(d) || 0, f.districtFlooded[d] || 0));
  return [...peak].sort((a, b) => b[1] - a[1]).map(([d]) => d);
}

export function comparePanel(ctx: Ctx) {
  const runs = sources(ctx);
  const byKey = new Map(runs.map((r) => [r.key, r]));
  if (!runs.length) {
    return h('div', null, sec(t('cmp2.title'), h('p', { class: 'help' }, t('cmp2.empty'))), savedSection(ctx));
  }
  // sensible defaults: the two worst districts of the first run
  const fix = (p: Pick | null, fallbackRank: number): Pick => {
    if (p && byKey.has(p.run)) return p;
    const run = runs[0], w = worstDistricts(run);
    return { run: run.key, d: w[fallbackRank] ?? w[0] ?? run.focus[0] ?? 1 };
  };
  sel.a = fix(sel.a, 0);
  sel.b = fix(sel.b, 1);
  const A = byKey.get(sel.a.run)!, B = byKey.get(sel.b.run)!;
  const ma = metrics(ctx.meta, A, sel.a.d), mb = metrics(ctx.meta, B, sel.b.d);

  const picker = (which: 'a' | 'b', p: Pick) => {
    const run = byKey.get(p.run)!;
    const rs = h('select', { 'aria-label': t('cmp2.run') }, ...runs.map((r) => h('option', { value: r.key }, r.name)));
    rs.value = p.run;
    rs.addEventListener('change', () => { const nr = byKey.get(rs.value)!; sel[which] = { run: rs.value, d: nr.focus.includes(p.d) ? p.d : worstDistricts(nr)[which === 'a' ? 0 : 1] ?? nr.focus[0] ?? p.d }; renderPanel(); });
    const order = [...run.focus.slice().sort((x, y) => districtName(ctx.meta, x).localeCompare(districtName(ctx.meta, y))), ...ctx.meta.districts.map((d) => d.id).filter((id) => !run.focus.includes(id)).sort((x, y) => districtName(ctx.meta, x).localeCompare(districtName(ctx.meta, y)))];
    const ds = h('select', { 'aria-label': t('res.colDistrict') }, ...order.map((id) => h('option', { value: id }, `${districtName(ctx.meta, id)}${run.focus.includes(id) || run.focus.length >= 50 ? '' : ` (${t('cmp2.cityLevel')})`}`)));
    ds.value = String(p.d);
    ds.addEventListener('change', () => { sel[which] = { run: p.run, d: +ds.value }; renderPanel(); });
    return h('div', { class: `cmp-pick ${which}` }, h('div', { class: 'tag' }, which.toUpperCase()), rs, ds, h('div', { class: 'note' }, run.levelsText));
  };

  const pct = (v: number) => `${fmt(v * 100, v < 0.1 ? 1 : 0)}%`;
  type Row = [Key, (m: DistrictMetrics) => string, (m: DistrictMetrics) => number, boolean?];
  const rows: Row[] = [
    ['cmp2.peakShare', (m) => pct(m.peakShare), (m) => m.peakShare],
    ['cmp2.peakKm2', (m) => `${fmt(m.peakKm2, 1)} ${t('res.km2')}`, (m) => m.peakKm2],
    ['cmp2.peakDepth', (m) => fmtDepth(m.peakDepth), (m) => m.peakDepth],
    ['cmp2.peakAt', (m) => (m.peakAtH === null ? '–' : fmtHours(m.peakAtH)), () => 0, true],
    ['cmp2.floodedHours', (m) => fmtHours(m.floodedHours), (m) => m.floodedHours],
    ['cmp2.rain', (m) => `${fmt(m.rainMm)} mm`, (m) => m.rainMm],
    ['cmp2.rainPeak', (m) => `${fmt(m.rainPeak)} ${t('unit.mmh')}`, (m) => m.rainPeak],
    ['cmp2.fill', (m) => pct(m.fillPeak), (m) => m.fillPeak],
    ['cmp2.fullHours', (m) => fmtHours(m.fullHours), (m) => m.fullHours],
    ['cmp2.pumped', (m) => `${fmt(m.pumpedMcm, 2)} ${t('res.mcm')}`, (m) => m.pumpedMcm],
    ['cmp2.spilled', (m) => `${fmt(m.spilledMcm, 2)} ${t('res.mcm')}`, (m) => m.spilledMcm],
    ['cmp2.cause', (m) => (m.cause >= 0 ? t(`cause.${CAUSES[m.cause]}` as Key) : '–'), () => 0, true],
    ['cmp2.reported', (m) => (m.reported < 0 ? '–' : t(`sev.${m.reported}` as Key)), () => 0, true],
    ['cmp2.lowZ', (m) => `${m.lowZ.toFixed(2)} ${t('unit.m')}`, (m) => m.lowZ],
    ['cmp2.urban', (m) => t(`urban.${m.urban}` as Key), () => 0, true],
    ['cmp2.storage', (m) => `${fmt(m.storagePerKm2 / 1000)} ${t('cmp2.thousandM3')}`, (m) => m.storagePerKm2],
    ['cmp2.pump', (m) => `${fmt(m.pumpPerKm2, 2)} ${t('unit.m3s')}`, (m) => m.pumpPerKm2],
    ['cmp2.pipe', (m) => `${fmt(m.pipeDesign)} ${t('unit.mmh')}`, (m) => m.pipeDesign],
    ['cmp2.clog', (m) => pct(m.clog), (m) => m.clog],
  ];
  const table = h('table', { class: 't cmp' },
    h('thead', null, h('tr', null, h('th', null, ''), h('th', { class: 'num a' }, `A · ${districtName(ctx.meta, ma.id)}`), h('th', { class: 'num b' }, `B · ${districtName(ctx.meta, mb.id)}`))),
    h('tbody', null, ...rows.map(([key, show, val, plain]) => {
      const va = val(ma), vb = val(mb);
      const hi = plain || Math.abs(va - vb) < 1e-9 ? '' : va > vb ? 'a' : 'b';
      return h('tr', null, h('td', null, t(key)), h('td', { class: `num${hi === 'a' ? ' hi' : ''}` }, show(ma)), h('td', { class: `num${hi === 'b' ? ' hi' : ''}` }, show(mb)));
    })));

  const why = reasons(ma, mb);
  const wetName = why.wet === 'a' ? `A · ${districtName(ctx.meta, ma.id)}` : `B · ${districtName(ctx.meta, mb.id)}`;
  const dryName = why.wet === 'a' ? `B · ${districtName(ctx.meta, mb.id)}` : `A · ${districtName(ctx.meta, ma.id)}`;
  const whyBox = sec(t('cmp2.why'),
    why.wet === 'same' ? h('p', { class: 'help' }, t('cmp2.same'))
      : h('p', { class: 'help' }, t('cmp2.wetter', { w: wetName, d: dryName, x: pct(Math.max(ma.peakShare, mb.peakShare)), y: pct(Math.min(ma.peakShare, mb.peakShare)) })),
    why.list.length ? h('ol', { class: 'why' }, ...why.list.slice(0, 5).map((r) => {
      const v = r.key === 'why.moreRunoff' ? { ...r.vars, w: t(`urban.${r.vars.w}` as Key), d: t(`urban.${r.vars.d}` as Key) } : r.vars;
      return h('li', null, t(r.key as Key, { ...v, W: wetName, D: dryName }));
    })) : null,
    h('p', { class: 'note' }, t('cmp2.whyNote')));

  return h('div', null,
    sec(t('cmp2.title'), h('p', { class: 'help' }, t('cmp2.help')), h('div', { class: 'cmp-picks' }, picker('a', sel.a), picker('b', sel.b)),
      chart(A, sel.a.d, B, sel.b.d), table),
    whyBox,
    h('div', { class: 'row', style: 'margin:-4px 0 14px' },
      h('button', { class: 'btn small', type: 'button', onclick: () => { ctx.maps.zoomToDistricts([...new Set([ma.id, mb.id])]); } }, t('cmp2.showMap'))),
    savedSection(ctx),
  );
}

/** Flooded share of the two districts over time (each run's own clock). */
function chart(A: RunLike, da: number, B: RunLike, db: number) {
  const W = 320, H = 120, P = { l: 34, r: 8, t: 8, b: 20 };
  const series = [{ run: A, d: da, cls: 'a' }, { run: B, d: db, cls: 'b' }];
  const tMax = Math.max(A.duration, B.duration) / 3600 || 1;
  let yMax = 0.01;
  for (const s of series) for (const f of s.run.frames) if (f) yMax = Math.max(yMax, f.districtFlooded[s.d] || 0);
  yMax = Math.ceil(yMax * 20) / 20 || 0.05;
  const x = (h: number) => P.l + (h / tMax) * (W - P.l - P.r), y = (v: number) => H - P.b - (v / yMax) * (H - P.t - P.b);
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = document.createElementNS(NS, 'svg');
  svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svgEl.setAttribute('class', 'cmp-chart');
  svgEl.setAttribute('role', 'img');
  svgEl.setAttribute('aria-label', t('cmp2.chart'));
  const add = (tag: string, attrs: Record<string, string | number>, text?: string) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    if (text) e.textContent = text;
    svgEl.appendChild(e);
    return e;
  };
  for (const v of [0, yMax / 2, yMax]) {
    add('line', { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: 'grid' });
    add('text', { x: P.l - 4, y: y(v) + 3, 'text-anchor': 'end', class: 'lbl' }, `${Math.round(v * 100)}%`);
  }
  const ticks = tMax > 48 ? 24 : tMax > 12 ? 6 : tMax > 4 ? 2 : 1;
  for (let hh = 0; hh <= tMax + 1e-6; hh += ticks) add('text', { x: x(hh), y: H - 5, 'text-anchor': 'middle', class: 'lbl' }, `${hh} ${t('unit.h')}`);
  for (const s of series) {
    const pts = s.run.frames.filter(Boolean).map((f) => `${x(f.t / 3600).toFixed(1)},${y(f.districtFlooded[s.d] || 0).toFixed(1)}`).join(' ');
    add('polyline', { points: pts, class: `line ${s.cls}` });
  }
  return h('div', { class: 'cmp-chart-wrap' }, svgEl, h('div', { class: 'note' }, t('cmp2.chart')));
}

