import './styles.css';
import lightTheme from '@arcgis/core/assets/esri/themes/light/main.css?url';
import darkTheme from '@arcgis/core/assets/esri/themes/dark/main.css?url';

import { setLang, t, type Key } from './i18n.ts';
import { state, on, emit, remember, compareNow } from './store.ts';
import { SimClient } from './sim/client.ts';
import { Maps } from './map/maps.ts';
import { $, svg, ICONS } from './ui/dom.ts';
import { initPanels, renderPanel, renderTabs } from './ui/panels.ts';
import { roadsFollowTime } from './ui/roads-panel.ts';
import { updateTerrainStats, updateTerrainRun } from './ui/terrain-panel.ts';
import { initSimple, applySimpleStep, simpleScenario, goStep } from './ui/simple.ts';
import { RainPainter } from './map/paint.ts';
import { initTimeline, build as buildTimeline, update as updateTimeline, setFrame, setPlaying, followLive, resetFollow } from './ui/timeline.ts';
import { initOverlays, renderLegend, renderTerrainLegend, renderLayers, renderModeHint, renderRealCard, showInspector, hideInspector, clearRealOverride, setSimpleNext, setCompareSetter, setPaintToggle } from './ui/overlays.ts';
import { summarize } from './analysis.ts';
import { CLOG_PRESETS, DRAINAGE_PRESETS, RAIN_PRESETS } from './sim/presets.ts';
import type { Ctx } from './ctx.ts';
import { loadSavedList, onSavedChange } from './saved.ts';
import type { RunFileData, RunFileHeader } from './sim/runfile.ts';
import { districtName, fmt } from './ctx.ts';
import { initPins, refreshPinsSoon, rerenderPins } from './ui/pins.ts';
import { initDataPanel } from './ui/data-panel.ts';
import { CountryClient } from './sim/country-client.ts';
import { showCountryFrame } from './ui/country-panel.ts';

// ---------------------------------------------------------------- theme + language (before anything renders)
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  ($('#esri-theme') as HTMLLinkElement).href = state.theme === 'dark' ? darkTheme : lightTheme;
  const btn = $('#themeBtn');
  btn.replaceChildren(svg(state.theme === 'dark' ? ICONS.sun : ICONS.moon, 18));
  btn.title = t('header.theme');
  btn.setAttribute('aria-label', t('header.theme'));
}
function applyStaticText() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset.i18n as Key);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#langSeg button')) b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang));
  const menu = $('#menuBtn');
  menu.replaceChildren(svg(ICONS.menu, 18));
  menu.title = t('header.menu');
  menu.setAttribute('aria-label', t('header.menu'));
  document.title = t('app.title');
}
setLang(state.lang);
applyTheme();
applyStaticText();
/** Real-event comparison: swipe over the simulation map, two maps side by side, or off. */
function applyCompare(maps?: Maps) {
  // while choosing districts and painting rain the real event would only get in the way
  const m = state.country ? 'off' : state.terrain ? state.terrainCompare : state.simple && state.simpleCfg.step < 3 ? 'off' : state.compare;
  for (const k of ['swipe', 'side', 'off']) document.body.classList.toggle(`compare-${k}`, m === k);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#compareSeg button')) b.setAttribute('aria-pressed', String(b.dataset.cmp === compareNow()));
  // the left map of the Split view, and the left of the Swipe line, show the real event or the height of the ground
  // (Terrain mode always shows terrain there, and with the view Off the one map shows terrain only)
  const leftTerrain = (m === 'side' || m === 'swipe') && (state.terrain || state.leftMap === 'terrain');
  const terrainOnly = state.terrain && m === 'off';
  document.body.classList.toggle('left-terrain', leftTerrain || terrainOnly);
  const legend = $('#terrainLegend'), legendHome = m === 'side' ? $('#realWrap') : $('#simWrap');
  if (legend.parentElement !== legendHome) legendHome.appendChild(legend);
  for (const b of document.querySelectorAll<HTMLButtonElement>('.left-pick button')) b.setAttribute('aria-pressed', String(b.dataset.left === (leftTerrain ? 'terrain' : 'real')));
  // the event card lives on whichever map shows the real event
  const card = $('#realCard');
  const home = m === 'side' ? $('#realWrap') : $('#simWrap');
  if (card.parentElement !== home) home.appendChild(card);
  if (maps) {
    maps.setLeftTerrain(m === 'side' && leftTerrain);
    maps.setSwipe(m === 'swipe', m === 'swipe' && leftTerrain);
    maps.setTerrainOnly(terrainOnly);
    maps.refreshMirrors();
    renderTerrainLegend();
    if (state.terrain) renderPanel();
    if (m === 'side') setTimeout(() => maps.syncFromSim(), 50);
  }
}
setLang(state.lang);
applyTheme();
applyStaticText();
applyCompare();
if (innerWidth <= 900) state.sidebar = false;
document.body.classList.toggle('sidebar-open', state.sidebar);

// ---------------------------------------------------------------- boot
// the worker lives in assets/, so give it an absolute address for the data files
const BASE = new URL(import.meta.env.BASE_URL, location.href).href;
const client = new SimClient(BASE);
const country = new CountryClient(BASE);

async function boot() {
  const meta = await client.ready();
  const maps = new Maps(meta);
  await maps.init($('#mapSim') as HTMLDivElement, $('#mapReal') as HTMLDivElement);
  maps.attachFlood(client);
  const painter = new RainPainter(maps.sim, meta.coarse);
  let runCfg = { ...state.simpleCfg }; // the Simple-mode choices the latest run used
  const ctx: Ctx = { meta, maps, client, painter, run, open, base: BASE, country };

  /** Shows a saved or ready-made run (switches to Pro mode, where its results and comparison live). */
  function open(header: RunFileHeader, data: RunFileData, savedKey?: string) {
    hideInspector();
    if (state.simple || state.country) setMode('pro');
    setPlaying(false);
    resetFollow();
    state.frame = 0;
    client.open(header, data, savedKey);
    if (state.tab !== 'engine' && state.tab !== 'compare') state.tab = 'results';
    renderTabs(); renderPanel();
    if (header.area.mode === 'detail') maps.zoomToDistricts(header.area.districts);
    updateTimeline();
  }

  function run() {
    hideInspector();
    if (state.simple) {
      const cfg = state.simpleCfg;
      if (!cfg.districts.length) { goStep(1); return; }
      if (!painter.hasRain()) { goStep(2); return; }
      if (cfg.step !== 3) goStep(3);
      setPlaying(false);
      resetFollow();
      state.frame = 0;
      const sc = simpleScenario();
      runCfg = { ...cfg, districts: [...cfg.districts] };
      client.run(sc, { mode: 'detail', districts: cfg.districts, factor: cfg.sub > 1 ? 1 : cfg.factor, sub: cfg.sub }, Math.min(240, Math.max(48, Math.round(sc.durationH * 6))));
      updateTimeline();
      renderPanel();
      return;
    }
    // Terrain mode has no area tab: without chosen districts, run the whole city
    if (state.terrain && state.area.mode === 'detail' && !state.area.districts.length) state.area.mode = 'city';
    if (state.area.mode === 'detail' && !state.area.districts.length) {
      state.tab = 'area';
      renderTabs(); renderPanel();
      return;
    }
    if (state.mapMode.kind !== 'inspect' && state.mapMode.kind !== 'infra') { maps.cancelDraw(); state.mapMode = { kind: 'inspect' }; emit('mode'); }
    setPlaying(false);
    resetFollow();
    state.frame = 0;
    const frames = Math.min(240, Math.max(48, Math.round(state.scenario.durationH * 4)));
    client.run(state.scenario, state.area, frames);
    updateTimeline();
  }

  initSimple(ctx);
  setSimpleNext(() => goStep(state.simpleCfg.step === 1 ? 2 : 3));
  setPaintToggle({ moving: () => painter.brush.tool === 'move', toggle: () => { painter.brush.tool = painter.brush.tool === 'move' ? 'paint' : 'move'; renderPanel(); } });
  initPanels(ctx);
  initTimeline(ctx);
  initOverlays(ctx);
  initPins(ctx);
  initDataPanel(ctx);
  maps.renderZones(state.scenario.rain);
  maps.renderInfra();
  maps.setLayers();
  applySimpleStep();
  renderSelection();

  function renderSelection() {
    const m = state.mapMode;
    if (state.simple) maps.renderSelection(state.simpleCfg.districts);
    else if (m.kind === 'zoneDistricts') {
      const z = state.scenario.rain.find((x) => x.id === m.zoneId);
      maps.renderSelection(z?.districts || [], [59, 130, 246]);
    } else if (state.area.mode === 'detail') maps.renderSelection(state.area.districts);
    else if (m.kind === 'infra' && state.selectedDistrict) maps.renderSelection([state.selectedDistrict], [13, 148, 136]);
    else maps.renderSelection([]);
  }

  // map clicks depend on the current mode
  maps.onClick((hit) => {
    if (state.country) return; // Thailand mode: clicks pick a fine area (country layer)
    const m = state.mapMode;
    if (m.kind === 'draw') return;
    if (m.kind === 'simpleDistricts') {
      if (hit.district) {
        const cfg = state.simpleCfg;
        cfg.districts = cfg.districts.includes(hit.district) ? cfg.districts.filter((x) => x !== hit.district) : [...cfg.districts, hit.district];
        renderSelection();
        renderPanel();
      }
      return;
    }
    if (m.kind === 'paint') {
      if (painter.brush.tool !== 'move') { painter.dab(hit.lon, hit.lat); return; }
    }
    if (m.kind === 'zoneDistricts') {
      const z = state.scenario.rain.find((x) => x.id === m.zoneId);
      if (z && hit.district) {
        const set = new Set(z.districts || []);
        if (set.has(hit.district)) set.delete(hit.district); else set.add(hit.district);
        z.districts = [...set];
        z.label = z.districts.length <= 2 ? z.districts.map((d) => districtName(meta, d)).join(', ') : t('rain.districts', { n: z.districts.length });
        state.scenario.rainPreset = 'custom';
        emit('scenario');
        renderPanel();
      }
      return;
    }
    if (m.kind === 'areaDistricts') {
      if (hit.district) {
        const a = state.area;
        a.districts = a.districts.includes(hit.district) ? a.districts.filter((x) => x !== hit.district) : [...a.districts, hit.district];
        emit('area');
        renderPanel();
      }
      return;
    }
    if (m.kind === 'infra' && !hit.pumpId && !hit.tunnelId && hit.district) {
      state.selectedDistrict = hit.district;
      state.tab = 'drain';
      renderTabs(); renderPanel(); renderSelection();
      if (innerWidth <= 900) { state.sidebar = true; document.body.classList.add('sidebar-open'); }
      return;
    }
    showInspector(hit);
  });

  // ---------------------------------------------------------------- reactions to state changes
  on('scenario', () => { maps.renderZones(state.scenario.rain); renderSelection(); });
  on('area', renderSelection);
  on('mode', () => { renderModeHint(); renderSelection(); maps.setLayers(); applyCompare(maps); if (!state.simple && (state.tab === 'drain' || state.tab === 'rain' || state.tab === 'area')) renderPanel(); });
  on('layers', () => { maps.setLayers(); renderLayers(); maps.renderFlow(client.result, state.frame); if (state.tab === 'engine') renderPanel(); });
  on('overlay', () => { drawFlood(); renderLegend(); updateTimeline(); if (state.tab === 'engine' && !state.simple) renderPanel(); });
  on('frame', () => { drawFlood(); updateTimeline(); renderRealCard(); refreshInspectorLater(); refreshPinsSoon(); maps.renderFlow(client.result, state.frame); if (!state.playing && !client.status.running && (state.tab === 'engine' || (state.tab === 'results' && roadsFollowTime())) && !state.simple) renderPanel(); });

  let rafPending = false;
  function drawFlood() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => { rafPending = false; maps.renderFlood(client.result, state.frame, state.overlay); });
  }
  let inspTimer = 0;
  function refreshInspectorLater() { clearTimeout(inspTimer); }

  client.on('status', () => { updateTimeline(); });
  client.on('done', refreshPinsSoon);
  client.on('start', () => { state.frame = 0; clearRealOverride(); renderLegend(); drawFlood(); maps.zonesOutlineOnly = true; maps.renderZones(state.scenario.rain); maps.renderLevelBoxes(client.result); if (state.simple) applySimpleStep(); });
  let lastPanel = 0;
  client.on('frame', () => {
    const r = client.result!;
    if (followLive) state.frame = r.frames.length - 1;
    emit('frame');
    const now = performance.now();
    if (!state.simple && (state.tab === 'results' || state.tab === 'engine') && now - lastPanel > (state.tab === 'engine' ? 700 : 1500)) { lastPanel = now; renderPanel(); }
  });
  maps.onCanalsReady = () => maps.renderFlow(client.result, state.frame);
  onSavedChange(() => { if (!state.simple && state.tab === 'compare') renderPanel(); });
  loadSavedList();
  client.on('done', () => {
    const r = client.result!;
    const sum = summarize(r);
    const rp = RAIN_PRESETS.find((p) => p.id === r.scenario.rainPreset);
    const dp = DRAINAGE_PRESETS.find((p) => p.id === r.scenario.drainagePreset);
    const cp = CLOG_PRESETS.find((p) => p.id === r.scenario.clogPreset);
    const name = (o: { en: string; th: string } | undefined, fallback: string) => (o ? (state.lang === 'th' ? o.th : o.en).split(' (')[0] : fallback);
    const cfg = runCfg;
    const simpleLabel = () => {
      const paint = r.scenario.rain.find((z) => z.kind === 'paint');
      let max = 0;
      if (paint?.paint) for (const v of paint.paint.data) if (v > max) max = v;
      return `${fmt(max)} ${t('unit.mmh')} × ${cfg.durationH} ${t('unit.h')} · ${t('simple.drains')}: ${t(`simple.${cfg.drains}` as Key)} · ${t(cfg.pumps === 'ok' ? 'simple.pumpsOk' : 'simple.pumpsSome')}${cfg.river === 'high' ? ` · ${t('simple.riverHigh')}` : ''} · ${r.area.districts.map((d) => districtName(meta, d)).join(', ')}`;
    };
    state.history.push({
      id: r.id,
      label: r.name ? (state.lang === 'th' ? r.name.th : r.name.en) : state.simple ? simpleLabel() : `${name(rp, t('rain.custom'))} · ${name(dp, t('rain.custom'))} · ${name(cp, `${Math.round(r.scenario.clog * 100)}%`)}${r.mode === 'detail' ? ` · ${r.area.districts.map((d) => districtName(meta, d)).join(', ')}` : ''}`,
      floodedKm2: sum.peakKm2, deepest: sum.deepest, pumped: sum.pumpedMcm,
    });
    if (state.history.length > 8) state.history.splice(1, 1);
    if (followLive) state.frame = sum.peakFrame;
    if (state.overlay === 'depth') emit('frame'); else drawFlood();
    renderLegend();
    if (!state.simple && (state.tab === 'results' || innerWidth > 900)) { state.tab = 'results'; renderTabs(); }
    renderPanel();
    document.title = `${fmt(sum.peakKm2, 1)} km² · ${t('app.title')}`;
  });

  // ---------------------------------------------------------------- header controls
  // Simple / Pro / Engine switch
  const modeNow = () => (state.country ? 'thailand' : state.terrain ? 'terrain' : state.simple ? 'simple' : state.engine ? 'engine' : 'pro');
  const applyModeSeg = () => {
    for (const b of document.querySelectorAll<HTMLButtonElement>('#modeSeg button')) b.setAttribute('aria-pressed', String(b.dataset.mode === modeNow()));
    document.body.classList.toggle('engine', state.engine && !state.simple);
    document.body.classList.toggle('terrain', state.terrain);
    document.body.classList.toggle('country', state.country);
  };
  // Thailand mode: the country model (its worker starts the first time the mode is opened)
  const enterCountry = () => {
    if (!state.country) return;
    country.start();
    maps.setCountry(true);
    // the pumping stations the model uses are on the map in this mode
    if (!state.extra.thPumps) { state.extra.thPumps = true; maps.extra.setVisible('thPumps', true); }
    if (country.index) maps.country.showPatches(country.index.patches, state.countryCfg.patch, state.lang);
    showCountryFrame(ctx);
  };
  country.on(() => {
    if (!state.country) return;
    if (country.index) maps.country.showPatches(country.index.patches, state.countryCfg.patch, state.lang);
    if (country.status.phase === 'ready' && state.countryCfg.patch && !country.prepared) country.prepare(state.countryCfg.patch);
    // follow the run as frames arrive
    const r = country.run;
    if (r && r.frames.length) showCountryFrame(ctx, r.frames.length - 1);
    renderPanel();
  });
  maps.country.onPick = (id) => {
    if (!state.country || !country.index) return;
    state.countryCfg.patch = state.countryCfg.patch === id ? null : id;
    remember('bfs.country', JSON.stringify(state.countryCfg));
    country.prepare(state.countryCfg.patch);
    maps.country.showPatches(country.index.patches, state.countryCfg.patch, state.lang);
    renderPanel();
  };
  applyModeSeg();
  function setMode(mode: 'simple' | 'pro' | 'engine' | 'terrain' | 'thailand') {
    if (mode === modeNow()) return;
    const wasSimple = state.simple;
    state.simple = mode === 'simple';
    state.engine = mode === 'engine';
    state.terrain = mode === 'terrain';
    const wasCountry = state.country;
    state.country = mode === 'thailand';
    remember('bfs.mode', mode);
    if (state.country && !wasCountry) maps.zoomTo('thailand');
    if (!state.country) maps.setCountry(false);
    // a Simple-mode run is set up differently; switching between Pro and Engine keeps the run going
    if (client.status.running && wasSimple !== state.simple) client.cancel();
    if (state.engine) { if (state.overlay === 'depth') state.overlay = 'ground'; state.tab = 'engine'; }
    else { if (state.overlay === 'ground') state.overlay = 'depth'; if (state.tab === 'engine') state.tab = 'results'; }
    applyCompare(maps);
    applyModeSeg();
    hideInspector();
    maps.cancelDraw();
    if (!state.simple) state.mapMode = { kind: 'inspect' };
    applySimpleStep();
    renderTabs(); renderPanel(); renderSelection(); maps.setLayers(); buildTimeline(); renderLegend(); drawFlood();
    maps.renderLevelBoxes(client.result);
    enterCountry();
    if (innerWidth <= 900) { state.sidebar = true; document.body.classList.add('sidebar-open'); }
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('#modeSeg button')) b.addEventListener('click', () => setMode(b.dataset.mode as 'simple' | 'pro' | 'engine' | 'terrain' | 'thailand'));
  maps.terrain.onDrawn = () => { if (maps.leftTerrain) { renderTerrainLegend(); if (state.terrain) updateTerrainStats(); } };
  maps.swipeTerrain.onDrawn = () => { if (maps.terrainShown) renderTerrainLegend(); };
  for (const b of document.querySelectorAll<HTMLButtonElement>('.left-pick button')) b.addEventListener('click', () => {
    state.leftMap = b.dataset.left === 'terrain' ? 'terrain' : 'real';
    remember('bfs.left', state.leftMap);
    hideInspector();
    applyCompare(maps);
  });
  for (const ev of ['status', 'start', 'done'] as const) client.on(ev, () => { if (state.terrain) updateTerrainRun(); });
  maps.onSwipeMove = (p) => {
    // labels at the top follow the divider, keep clear of the zoom and Layers buttons, and stack
    // when there is no room side by side (phones)
    const W = $('#simWrap').clientWidth;
    const real = $('.badge.swipe-real'), sim = $('.badge.swipe-sim');
    const x = (W * p) / 100, rw = real.offsetWidth, sw = sim.offsetWidth;
    const left = 56, right = W - 112, gap = 8;
    let rl = Math.max(left, Math.min(x - gap - rw, right - rw));
    let sl = Math.min(right - sw, Math.max(x + gap, left));
    let simTop = 12;
    if (sl < rl + rw + 6) { rl = Math.max(left, Math.min(x - rw / 2, right - rw)); sl = Math.max(left, Math.min(x - sw / 2, right - sw)); simTop = 48; }
    real.style.left = `${rl}px`;
    sim.style.left = `${sl}px`;
    sim.style.top = `${simTop}px`;
  };
  addEventListener('resize', () => { if (compareNow() === 'swipe') maps.onSwipeMove?.(maps.swipePosition); });
  applyCompare(maps);
  if (state.country) { maps.zoomTo('thailand'); enterCountry(); }
  // Terrain mode keeps its own Split/Swipe/Off choice
  const chooseCompare = (m: 'swipe' | 'side' | 'off') => {
    if (state.terrain) { state.terrainCompare = m; remember('bfs.tcompare', m); } else { state.compare = m; remember('bfs.compare2', m); }
    hideInspector();
    applyCompare(maps);
  };
  setCompareSetter(chooseCompare);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#compareSeg button')) {
    b.addEventListener('click', () => chooseCompare(b.dataset.cmp as 'swipe' | 'side' | 'off'));
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('#langSeg button')) {
    b.addEventListener('click', () => {
      state.lang = b.dataset.lang as 'en' | 'th';
      remember('bfs.lang', state.lang);
      setLang(state.lang);
      applyStaticText(); applyTheme();
      renderTabs(); renderPanel(); buildTimeline(); renderLegend(); renderLayers(); renderModeHint(); renderRealCard();
      maps.styleDistricts();
      hideInspector();
      rerenderPins();
    });
  }
  $('#themeBtn').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    remember('bfs.theme', state.theme);
    applyTheme();
    maps.setTheme();
    // colours of the flood picture, legend and results follow the theme
    drawFlood(); renderLegend(); renderPanel();
  });
  $('#menuBtn').addEventListener('click', () => {
    state.sidebar = !state.sidebar;
    document.body.classList.toggle('sidebar-open', state.sidebar);
  });
  addEventListener('keydown', (ev) => {
    const e = ev as KeyboardEvent;
    if ((e.target as HTMLElement).matches('input, select, textarea')) return;
    if (e.key === ' ' && client.result) { e.preventDefault(); setPlaying(!state.playing); }
    else if (e.key === 'ArrowRight') setFrame(state.frame + 1);
    else if (e.key === 'ArrowLeft') setFrame(state.frame - 1);
    else if (e.key === 'Escape') { hideInspector(); if (state.mapMode.kind !== 'inspect') { maps.cancelDraw(); state.mapMode = { kind: 'inspect' }; emit('mode'); } }
  });

  renderRealCard();
  renderModeHint();
  if (state.overlay === 'ground') drawFlood();
  $('#loading').classList.add('hide');
  // expose for debugging in the browser console
  (window as unknown as Record<string, unknown>).bfs = { state, client, maps, painter, goStep, ctx, showInspector, setMode };
  // ?layers=twLevels,bmaPumps switches data layers on from the address (handy for sharing a view)
  const want = new URLSearchParams(location.search).get('layers');
  if (want) for (const k of want.split(',')) { if (k) { state.extra[k] = true; maps.extra.setVisible(k as never, true); } }
  if (new URLSearchParams(location.search).get('view') === 'thailand') maps.zoomTo('thailand');
}

boot().catch((err) => {
  console.error(err);
  const el = $('#loading');
  el.classList.remove('hide');
  el.textContent = `Could not start: ${err?.message || err}`;
});
