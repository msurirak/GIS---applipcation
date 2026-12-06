// Bottom bar: run / stop, progress, playback and what to show on the map.
import { h, svg, ICONS } from './dom.ts';
import { t, getLang, type Key } from '../i18n.ts';
import { state, emit, type Overlay } from '../store.ts';
import type { Ctx } from '../ctx.ts';
import { EVENT_START } from '../data/sept2026.ts';

let ctx: Ctx;
let bar: HTMLElement;
let els: { runBtn: HTMLButtonElement; txt: HTMLElement; prog: HTMLElement; play: HTMLButtonElement; range: HTMLInputElement; time: HTMLElement; speed: HTMLSelectElement; overlay: HTMLSelectElement };
let timer: number | null = null;
export let followLive = true;

const OVERLAYS: { id: Overlay; key: Key }[] = [
  { id: 'depth', key: 'ov.depth' },
  { id: 'max', key: 'ov.max' },
  { id: 'start', key: 'ov.start' },
  { id: 'duration', key: 'ov.duration' },
  { id: 'cause', key: 'ov.cause' },
  { id: 'district', key: 'ov.district' },
  { id: 'ground', key: 'ov.ground' },
];

export function initTimeline(c: Ctx) {
  ctx = c;
  bar = document.getElementById('timeline')!;
  build();
}

export function build() {
  const runBtn = h('button', { class: 'btn primary', type: 'button' });
  runBtn.addEventListener('click', () => { if (ctx.client.status.running) ctx.client.cancel(); else ctx.run(); });
  const txt = h('div', { class: 'txt' });
  const prog = h('i');
  const play = h('button', { class: 'icon-btn', type: 'button' });
  play.addEventListener('click', () => setPlaying(!state.playing));
  const first = h('button', { class: 'icon-btn', type: 'button', title: '0', 'aria-label': 'Go to start' }, svg(ICONS.first, 15));
  first.addEventListener('click', () => { followLive = false; setFrame(0); });
  const range = h('input', { type: 'range', min: 0, max: 0, step: 1, value: 0, 'aria-label': 'Time' });
  range.addEventListener('input', () => { followLive = false; setPlaying(false); setFrame(+range.value); });
  const time = h('div', { class: 'time' });
  const speed = h('select', { 'aria-label': t('tl.speed') }, ...[1, 2, 4, 8].map((v) => h('option', { value: v }, `${v}×`)));
  speed.value = String(state.speed);
  speed.addEventListener('change', () => { state.speed = +speed.value; if (state.playing) { setPlaying(false); setPlaying(true); } });
  const overlay = h('select', { 'aria-label': t('tl.show') }, ...OVERLAYS.filter((o) => o.id !== 'ground' || (state.engine && !state.simple)).map((o) => h('option', { value: o.id }, t(o.key))));
  overlay.value = state.overlay;
  overlay.addEventListener('change', () => { state.overlay = overlay.value as Overlay; emit('overlay'); });
  els = { runBtn, txt, prog, play, range, time, speed, overlay };
  bar.replaceChildren(
    runBtn,
    h('div', { class: 'status' }, txt, h('div', { class: 'prog' }, prog)),
    h('div', { class: 'player' }, first, play, range, time),
    h('label', { class: 'tl-select' }, h('span', { class: 'lbl' }, t('tl.speed')), speed),
    h('label', { class: 'tl-select' }, h('span', { class: 'lbl' }, t('tl.show')), overlay),
  );
  update();
}

export function update() {
  if (!els) return;
  const st = ctx.client.status;
  const r = ctx.client.result;
  els.runBtn.replaceChildren(svg(st.running ? ICONS.stop : ICONS.run, 15), t(st.running ? 'tl.stop' : 'tl.run'));
  els.runBtn.className = `btn ${st.running ? 'danger' : 'primary'}`;
  const p = Math.round(st.share * 100);
  els.txt.textContent =
    st.phase === 'loading' ? t('tl.loading')
      : st.phase === 'opening' ? t('tl.opening')
      : st.phase === 'running' ? t('tl.running', { p })
          : st.phase === 'done' ? (r?.name ? t('tl.done', { s: (st.elapsed / 1000).toFixed(1) }) : t('tl.doneOn', { s: (st.elapsed / 1000).toFixed(1), engine: t(ctx.client.engine === 'gpu' ? 'eng.gpu' : 'eng.cpu') }))
            : st.phase === 'cancelled' ? t('tl.cancelled')
              : st.phase === 'error' ? t('tl.error', { msg: st.message || '' })
                : t('tl.idle');
  els.txt.title = els.txt.textContent;
  els.prog.style.width = `${st.running ? p : st.phase === 'done' ? 100 : 0}%`;
  const available = r ? r.frames.length : 0;
  els.range.max = String(Math.max(0, available - 1));
  els.range.disabled = available < 2;
  els.range.value = String(state.frame);
  els.play.replaceChildren(svg(state.playing ? ICONS.pause : ICONS.play, 16));
  els.play.title = t(state.playing ? 'tl.pause' : 'tl.play');
  els.play.setAttribute('aria-label', els.play.title);
  els.play.disabled = available < 2;
  els.time.textContent = timeLabel();
  els.overlay.value = state.overlay;
}

export function timeLabel(index = state.frame) {
  const r = ctx.client.result;
  const f = r?.frames[index];
  const sec = f ? f.t : 0;
  if (r && r.scenario.rainPreset === 'sept2026') {
    const d = new Date(EVENT_START + sec * 1000);
    return d.toLocaleString(getLang() === 'th' ? 'th-TH' : 'en-GB', { timeZone: 'Asia/Bangkok', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
  const day = Math.floor(hh / 24);
  const clock = `${String(hh % 24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  return `${t('time.day', { d: day + 1 })} · ${clock}`;
}

export function setFrame(i: number) {
  const r = ctx.client.result;
  const max = r ? r.frames.length - 1 : 0;
  state.frame = Math.max(0, Math.min(max, i));
  emit('frame');
}

export function setPlaying(on: boolean) {
  state.playing = on;
  if (timer) { clearInterval(timer); timer = null; }
  if (on) {
    const r = ctx.client.result;
    if (r && state.frame >= r.frames.length - 1 && r.done) setFrame(0);
    followLive = false;
    timer = window.setInterval(() => {
      const res = ctx.client.result;
      if (!res) return setPlaying(false);
      if (state.frame >= res.frames.length - 1) { if (res.done) setPlaying(false); return; }
      setFrame(state.frame + 1);
    }, 1000 / (5 * state.speed));
  }
  update();
}

export function resetFollow() { followLive = true; }
export function overlayKeys() { return OVERLAYS; }
