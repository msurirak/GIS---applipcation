// The header's theme and language: small enough to run before the map code has arrived.
import lightTheme from '@arcgis/core/assets/esri/themes/light/main.css?url';
import darkTheme from '@arcgis/core/assets/esri/themes/dark/main.css?url';

import { setLang, t, type Key } from './i18n.ts';
import { state } from './store.ts';
import { $, svg, ICONS } from './ui/dom.ts';

export function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const link = $('#esri-theme') as HTMLLinkElement, href = state.theme === 'dark' ? darkTheme : lightTheme;
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  const btn = $('#themeBtn');
  btn.replaceChildren(svg(state.theme === 'dark' ? ICONS.sun : ICONS.moon, 18));
  btn.title = t('header.theme');
  btn.setAttribute('aria-label', t('header.theme'));
}

export function applyStaticText() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset.i18n as Key);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#langSeg button')) b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang));
  for (const [id, icon, key] of [['#menuBtn', ICONS.menu, 'header.mainMenu'], ['#panelBtn', ICONS.sliders, 'header.menu']] as const) {
    const b = $(id);
    b.replaceChildren(svg(icon, 18));
    b.title = t(key);
    b.setAttribute('aria-label', t(key));
  }
  document.title = t('app.title');
}

export function applyShell() {
  setLang(state.lang);
  applyTheme();
  applyStaticText();
}

export function setSidebar(open: boolean) {
  state.sidebar = open;
  document.body.classList.toggle('sidebar-open', open);
}

export function showStartError(err: unknown) {
  console.error(err);
  const el = $('#loading');
  el.classList.remove('hide');
  el.textContent = `Could not start: ${(err as Error)?.message || err}`;
}
