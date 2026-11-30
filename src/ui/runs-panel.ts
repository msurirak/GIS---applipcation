// Ready-made September 2026 results, saving a finished run and the list of saved runs.
import { h, svg, ICONS } from './dom.ts';
import { t, pick } from '../i18n.ts';
import { type Ctx, fmt } from '../ctx.ts';
import { renderPanel, renderTabs, sec } from './panels.ts';
import { state } from '../store.ts';
import { PRESETS, loadPreset, saveRun, savedRuns, deleteSaved, openSaved, renameSaved, packedSaved, importFile } from '../saved.ts';
import type { RunFileHeader } from '../sim/runfile.ts';
import { summarize } from '../analysis.ts';

let loading: { id: string; share: number } | null = null;
let loadError: string | null = null;
let presetsOpen = false;

/** Ready-made results of the September 2026 flood (city + every district named in the reports). */
export function presetsSection(ctx: Ctx, collapsible: boolean) {
  const items = PRESETS.map((p) => {
    const busy = loading?.id === p.id;
    const opened = ctx.client.result?.preset === p.id;
    return h('button', {
      class: `preset${opened ? ' on' : ''}`, type: 'button', disabled: !!loading,
      onclick: async () => {
        loading = { id: p.id, share: 0 }; loadError = null; renderPanel();
        try {
          const run = await loadPreset(p, ctx.base, (share) => {
            if (loading) loading.share = share;
            const bar = document.querySelector<HTMLElement>(`[data-preset="${p.id}"] i`);
            if (bar) bar.style.width = `${Math.round(share * 100)}%`;
          });
          loading = null;
          ctx.open(run.header, run.data);
        } catch (err) {
          loading = null;
          loadError = String((err as Error)?.message || err);
          renderPanel();
        }
      },
    },
    h('b', null, pick(p.name)), h('span', { class: 'note' }, pick(p.note)),
    busy ? h('span', { class: 'pbar', 'data-preset': p.id }, h('i', { style: `width:${Math.round((loading?.share || 0) * 100)}%` })) : null);
  });
  const body = [
    h('p', { class: 'help' }, t('runs.readyHelp')),
    h('div', { class: 'presets' }, ...items),
    loadError ? h('p', { class: 'help up' }, loadError) : null,
  ];
  if (!collapsible) return sec(t('runs.ready'), ...body);
  const det = h('details', { class: 'sec ready', open: presetsOpen || !!loading },
    h('summary', null, svg(ICONS.open, 15), t('runs.ready')), ...body);
  det.addEventListener('toggle', () => { presetsOpen = det.open; });
  return det;
}

/** "Save this run" for a finished run. */
export function saveSection(ctx: Ctx) {
  const r = ctx.client.result;
  if (!r || !r.done) return null;
  if (r.preset) return sec(t('runs.save'), h('p', { class: 'help' }, t('runs.presetAlways')), h('button', { class: 'btn small', type: 'button', onclick: () => goCompare(ctx) }, svg(ICONS.compare, 15), t('runs.compareThis')));
  if (r.savedKey) return sec(t('runs.save'), h('p', { class: 'help' }, `✓ ${t('runs.isSaved')}`), h('button', { class: 'btn small', type: 'button', onclick: () => goCompare(ctx) }, svg(ICONS.compare, 15), t('runs.compareThis')));
  const sum = summarize(r);
  const def = `${r.mode === 'detail' ? r.area.districts.slice(0, 3).map((d) => ctx.meta.districts[d - 1][document.documentElement.lang === 'th' ? 'th' : 'en']).join(', ') : t('runs.wholeCity')} · ${fmt(sum.peakKm2, 1)} ${t('res.km2')}`;
  const name = h('input', { class: 'text', value: def, 'aria-label': t('runs.name') });
  const msg = h('p', { class: 'help' });
  const btn = h('button', { class: 'btn primary small', type: 'button' }, svg(ICONS.save, 15), t('runs.saveBtn'));
  btn.addEventListener('click', async () => {
    btn.disabled = true; msg.textContent = t('runs.saving');
    try {
      const data = await ctx.client.exportRun();
      if (!data) throw new Error(t('runs.cannotSave'));
      const header: RunFileHeader = {
        version: 1, name: { en: name.value || def, th: name.value || def }, savedAt: new Date().toISOString(),
        scenario: r.scenario, area: r.area, levels: r.levels, focus: r.focus, frameCount: data.frames.length - 1, duration: r.duration,
        cells: r.cells, elapsed: r.elapsed, steps: r.steps, frames: r.frames.slice(0, data.frames.length), summary: r.summary!,
      };
      const s = await saveRun(header, data);
      r.savedKey = s.key; r.name = header.name;
      renderPanel();
    } catch (err) {
      btn.disabled = false;
      msg.textContent = String((err as Error)?.message || err);
    }
  });
  return sec(t('runs.save'), h('p', { class: 'help' }, t('runs.saveHelp')), h('div', { class: 'row' }, name, btn), msg);
}

function goCompare(ctx: Ctx) {
  void ctx;
  // the compare tab picks the current run by default; Simple mode has no tabs, so switch to Pro
  if (state.simple) document.querySelector<HTMLButtonElement>('#modeSeg button[data-mode="pro"]')?.click();
  state.tab = 'compare';
  renderTabs(); renderPanel();
}

/** Saved runs: open, rename, download, delete; upload a run file someone shared. */
export function savedSection(ctx: Ctx) {
  const file = h('input', { type: 'file', accept: '.bfsrun', style: 'display:none' });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try { await importFile(f); } catch (err) { alertLine.textContent = String((err as Error)?.message || err); }
    renderPanel();
  });
  const alertLine = h('p', { class: 'help up' });
  const rows = savedRuns.map((s) => {
    const name = h('input', { class: 'name', value: pick(s.header.name), 'aria-label': t('runs.name') });
    name.addEventListener('change', () => renameSaved(s.key, name.value));
    const cur = ctx.client.result?.savedKey === s.key;
    const sum = s.header.frames.reduce((m, f) => Math.max(m, f?.floodedKm2 || 0), 0);
    return h('div', { class: `saved${cur ? ' on' : ''}` },
      name,
      h('div', { class: 'note' }, `${new Date(s.header.savedAt).toLocaleString(document.documentElement.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${s.header.levels.map((l) => `${l.metres} m`).join(' + ')} · ${fmt(sum, 1)} ${t('res.km2')} · ${fmt(s.bytes / 1e6, 1)} MB`),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', type: 'button', disabled: cur, onclick: async () => { const run = await openSaved(s.key); ctx.open(run.header, run.data, s.key); } }, svg(ICONS.open, 14), t('runs.show')),
        h('button', { class: 'btn small', type: 'button', title: t('runs.downloadHelp'), onclick: async () => {
          const bytes = await packedSaved(s.key);
          if (!bytes) return;
          const a = h('a', { href: URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' })), download: `${pick(s.header.name).replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) || 'run'}.bfsrun` });
          document.body.appendChild(a); a.click(); a.remove();
        } }, svg(ICONS.download, 14), t('runs.download')),
        h('button', { class: 'btn small', type: 'button', onclick: async () => { if (confirmDelete(s.key)) { await deleteSaved(s.key); renderPanel(); } else renderPanel(); } }, svg(ICONS.trash, 14), pendingDelete === s.key ? t('runs.reallyDelete') : t('runs.delete'))));
  });
  return sec(t('runs.saved'),
    rows.length ? h('div', null, ...rows) : h('p', { class: 'note' }, t('runs.none')),
    h('button', { class: 'btn small', type: 'button', style: 'margin-top:8px', onclick: () => file.click() }, svg(ICONS.upload, 14), t('runs.upload')), file, alertLine);
}

// delete asks once: the first click arms it, the second deletes
let pendingDelete: string | null = null;
function confirmDelete(key: string) {
  if (pendingDelete === key) { pendingDelete = null; return true; }
  pendingDelete = key;
  setTimeout(() => { if (pendingDelete === key) { pendingDelete = null; renderPanel(); } }, 4000);
  return false;
}
