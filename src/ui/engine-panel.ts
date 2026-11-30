// Engine view: the height map the model runs on and what the solver is doing while it simulates.
import { h, svg, ICONS } from './dom.ts';
import { t, type Key } from '../i18n.ts';
import { state, emit } from '../store.ts';
import { type Ctx, districtName, fmt } from '../ctx.ts';
import { sec } from './panels.ts';
import { canalLinks } from '../sim/scenario.ts';
import { GROUND_STOPS, GROUND_TICKS } from '../render/flood-render.ts';
import type { FrameInfo } from '../sim/run.ts';

const mcm = (v: number) => `${fmt(v / 1e6, 2)} ${t('res.mcm')}`;

function toggle(label: string, on: boolean, set: (v: boolean) => void) {
  const input = h('input', { type: 'checkbox', checked: on });
  input.addEventListener('change', () => set(input.checked));
  return h('label', { class: 'check' }, input, label);
}

export function enginePanel(ctx: Ctx) {
  const r = ctx.client.result;
  const f: FrameInfo | undefined = r?.frames[Math.min(state.frame, (r?.frames.length || 1) - 1)];
  const showGround = state.overlay === 'ground';
  const view = sec(t('eng.view'),
    h('p', { class: 'help' }, t('eng.viewHelp')),
    h('div', { class: 'seg full', style: 'margin-bottom:10px' },
      h('button', { type: 'button', 'aria-pressed': String(showGround), onclick: () => { state.overlay = 'ground'; emit('overlay'); } }, t('eng.heightMap')),
      h('button', { type: 'button', 'aria-pressed': String(!showGround), onclick: () => { state.overlay = 'depth'; emit('overlay'); } }, t('eng.waterOnly'))),
    h('div', { class: 'ground-legend' }, h('div', { class: 'bar', style: `background:linear-gradient(90deg, ${GROUND_STOPS.map(([, c], i) => `${c} ${(i / (GROUND_STOPS.length - 1)) * 100}%`).join(', ')})` }),
      h('div', { class: 'ticks' }, ...GROUND_TICKS.map((v) => h('span', null, v)))),
    h('div', { class: 'keys' },
      h('span', null, h('i', { style: 'background:#1e5ac8' }), t('eng.kCanal')), h('span', null, h('i', { style: 'background:#4678aa' }), t('eng.kRiver')),
      h('span', null, h('i', { style: 'background:#c026d3' }), t('eng.kWall')), h('span', null, h('i', { style: 'background:#8cc0dc' }), t('eng.kPond'))),
    h('div', { class: 'checks' },
      toggle(t('eng.grid'), state.layers.grid, (v) => { state.layers.grid = v; emit('overlay', 'layers'); }),
      toggle(t('eng.flow'), state.layers.flow, (v) => { state.layers.flow = v; emit('layers'); }),
      toggle(t('eng.links'), state.layers.links, (v) => { state.layers.links = v; emit('layers'); })),
    h('p', { class: 'note' }, t('eng.groundNote')));

  if (!r || !f) {
    return h('div', null, view,
      sec(t('eng.solver'), h('p', { class: 'help' }, t('eng.noRun')), gridFacts(ctx)),
      howItWorks());
  }

  // ---- solver now
  const dur = r.duration || 1;
  const speed = r.elapsed > 0 ? (f.t / (r.elapsed / 1000)) : 0;
  const levelRows = r.levels.map((lv, i) => {
    const e = f.engine?.[i];
    return h('tr', null,
      h('td', null, `${t(lv.name === 'city' ? 'eng.city' : 'eng.detail')} ${lv.metres} m`),
      h('td', { class: 'num' }, `${fmt(lv.nx)}×${fmt(lv.ny)}`),
      h('td', { class: 'num' }, e ? `${fmt(e.wetCells)} (${fmt((e.wetCells / e.cells) * 100, 1)}%)` : '–'),
      h('td', { class: 'num' }, e ? `${e.dt.toFixed(1)} / ${e.dtMean.toFixed(1)} ${t('unit.s')}` : '–'),
      h('td', { class: 'num' }, e ? `${e.faceDepthMax.toFixed(2)} ${t('unit.m')}` : '–'));
  });
  const solver = sec(t('eng.solver'),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('div', { class: 'k' }, t('eng.simTime')), h('div', { class: 'v' }, fmt(f.t / 3600, 1), h('small', null, `/ ${fmt(dur / 3600)} ${t('unit.h')}`))),
      h('div', { class: 'stat' }, h('div', { class: 'k' }, t('eng.steps')), h('div', { class: 'v' }, fmt(f.steps))),
      h('div', { class: 'stat' }, h('div', { class: 'k' }, t('eng.wall')), h('div', { class: 'v' }, fmt(r.elapsed / 1000, 1), h('small', null, t('unit.s')))),
      h('div', { class: 'stat' }, h('div', { class: 'k' }, t('eng.speed')), h('div', { class: 'v' }, speed ? fmt(speed) : '–', h('small', null, '×')))),
    h('table', { class: 't eng' },
      h('thead', null, h('tr', null, h('th', null, t('eng.level')), h('th', { class: 'num' }, t('eng.cells')), h('th', { class: 'num' }, t('eng.wet')), h('th', { class: 'num' }, t('eng.dt')), h('th', { class: 'num' }, t('eng.faceDepth')))),
      h('tbody', null, ...levelRows)),
    h('p', { class: 'note' }, t('eng.dtNote')),
    f.engine?.[0] && f.engine[0].pumpEff < 0.99 ? h('p', { class: 'note' }, t('eng.pumpEff', { p: Math.round(f.engine[0].pumpEff * 100) })) : null,
    r.name ? h('p', { class: 'note' }, t('eng.replayNote')) : null);

  // ---- water balance per level
  const balRows: [Key, (x: NonNullable<FrameInfo['engine']>[number]) => number, number][] = [
    ['eng.bRain', (e) => e.totals.rain, 1], ['eng.bSoaked', (e) => e.totals.soaked, -1], ['eng.bDrained', (e) => e.totals.drained, 0],
    ['eng.bPumped', (e) => e.totals.pumped, -1], ['eng.bSpilled', (e) => e.totals.spilled, 0], ['eng.bRiver', (e) => e.totals.river, -1],
    ['eng.bIn', (e) => e.totals.inflow, 1], ['eng.bOut', (e) => e.totals.outflow, -1], ['eng.bSink', (e) => e.totals.sink, -1],
    ['eng.bSurface', (e) => e.totals.surface, 0], ['eng.bCanals', (e) => e.totals.storage, 0],
  ];
  const engines = f.engine || [];
  const err = engines.map((e) => {
    if (e.startStorage === undefined) return null;
    const T = e.totals;
    const bal = T.rain - T.soaked + e.startStorage + T.inflow - (T.surface + T.storage + T.pumped + T.outflow + T.river + T.sink);
    return bal / Math.max(1, T.rain + T.inflow);
  });
  const balance = sec(t('eng.balance'),
    h('p', { class: 'help' }, t('eng.balanceHelp')),
    h('table', { class: 't eng' },
      h('thead', null, h('tr', null, h('th', null, ''), ...r.levels.map((lv) => h('th', { class: 'num' }, `${lv.metres} m`)))),
      h('tbody', null,
        ...balRows.map(([k, get]) => h('tr', null, h('td', null, t(k)), ...engines.map((e) => h('td', { class: 'num' }, mcm(get(e)))))),
        h('tr', { class: 'sum' }, h('td', null, t('eng.bError')), ...err.map((x) => h('td', { class: `num ${x !== null && Math.abs(x) > 1e-4 ? 'up' : 'down'}` }, x === null ? '–' : `${(x * 100).toFixed(4)}%`))))));

  // ---- canal stores
  const nd = ctx.meta.districts.length;
  const stores: { d: number; fill: number; m3: number; inn: number; out: number; spill: number }[] = [];
  for (let d = 1; d <= nd; d++) stores.push({ d, fill: f.districtFill[d] || 0, m3: f.districtStorage?.[d] || 0, inn: f.districtInflow?.[d] || 0, out: f.districtPump[d] || 0, spill: f.districtSpill?.[d] || 0 });
  stores.sort((a, b) => b.fill - a.fill || b.inn - a.inn);
  const storeRows = stores.slice(0, 14).map((s) => h('tr', { class: 'click', onclick: () => ctx.maps.zoomToDistricts([s.d]) },
    h('td', null, districtName(ctx.meta, s.d)),
    h('td', null, h('div', { class: 'fillbar' }, h('i', { style: `width:${Math.round(s.fill * 100)}%;background:${s.fill >= 0.95 ? 'var(--danger)' : s.fill >= 0.7 ? 'var(--warn)' : 'var(--accent-2)'}` }), h('span', null, `${Math.round(s.fill * 100)}%`))),
    h('td', { class: 'num' }, fmt(s.inn, 1)), h('td', { class: 'num' }, fmt(s.out, 1)), h('td', { class: `num ${s.spill > 0.01 ? 'up' : ''}` }, fmt(s.spill, 1))));
  const canals = sec(t('eng.stores'),
    h('p', { class: 'help' }, t('eng.storesHelp')),
    h('table', { class: 't eng' },
      h('thead', null, h('tr', null, h('th', null, t('res.colDistrict')), h('th', null, t('eng.fill')), h('th', { class: 'num' }, t('eng.in')), h('th', { class: 'num' }, t('eng.out')), h('th', { class: 'num' }, t('eng.spill')))),
      h('tbody', null, ...storeRows)),
    h('p', { class: 'note' }, t('eng.unitsNote')));

  // ---- exchange between districts
  const links = canalLinks(ctx.meta);
  const lf = f.linkFlow;
  const moves = lf ? links.map((l, i) => ({ l, q: lf[i] || 0 })).filter((x) => Math.abs(x.q) > 0.05).sort((a, b) => Math.abs(b.q) - Math.abs(a.q)).slice(0, 8) : [];
  const exchange = sec(t('eng.links'),
    h('p', { class: 'help' }, t('eng.linksHelp')),
    moves.length ? h('table', { class: 't eng' }, h('tbody', null, ...moves.map(({ l, q }) => {
      const [from, to] = q > 0 ? [l.a, l.b] : [l.b, l.a];
      return h('tr', null, h('td', null, `${districtName(ctx.meta, from)} → ${districtName(ctx.meta, to)}`), h('td', { class: 'num' }, `${fmt(Math.abs(q), 1)} ${t('unit.m3s')}`));
    }))) : h('p', { class: 'note' }, t('eng.noLinks')));

  return h('div', null, view, solver, balance, canals, exchange, howItWorks(), gridFacts(ctx));
}

function gridFacts(ctx: Ctx) {
  const F = ctx.meta.fine, C = ctx.meta.coarse;
  return h('dl', { class: 'kv', style: 'margin-top:8px' },
    h('dt', null, t('eng.terrain')), h('dd', null, `${fmt(F.nx)} × ${fmt(F.ny)} ${t('eng.px')} · ${F.dx.toFixed(1)} × ${F.dy.toFixed(1)} ${t('unit.m')}`),
    h('dt', null, t('eng.cityGrid')), h('dd', null, `${fmt(C.nx)} × ${fmt(C.ny)} · ${C.dx.toFixed(0)} ${t('unit.m')}`),
    h('dt', null, t('eng.districts')), h('dd', null, `${ctx.meta.districts.length} · ${canalLinks(ctx.meta).length} ${t('eng.canalLinks')}`));
}

function howItWorks() {
  const steps: Key[] = ['eng.s1', 'eng.s2', 'eng.s3', 'eng.s4', 'eng.s5', 'eng.s6', 'eng.s7'];
  return h('details', { class: 'sec how' }, h('summary', null, svg(ICONS.engine, 15), t('eng.how')), h('ol', { class: 'why' }, ...steps.map((k) => h('li', null, t(k)))));
}
