// The main menu: a drawer with the modes, the view, tools, settings and a short guide.
import { h, svg, ICONS } from './dom.ts';
import { pick, t, type Key } from '../i18n.ts';
import { compareNow, state, type Tab } from '../store.ts';

export type Mode = 'simple' | 'pro' | 'engine' | 'terrain' | 'thailand';
export interface MenuActions {
  mode(): Mode;
  setMode(m: Mode): void;
  setCompare(m: 'swipe' | 'side' | 'off'): void;
  setLanguage(l: 'en' | 'th'): void;
  setTheme(theme: 'light' | 'dark'): void;
  setSidebar(open: boolean): void;
  openLayers(): void;
  openTab(tab: Tab): void;
  zoomTo(where: 'bangkok' | 'thailand'): void;
}

const L = (en: string, th: string) => pick({ en, th });
const REPO = 'https://github.com/msurirak/GIS---applipcation';

let act: MenuActions;
let drawer: HTMLDialogElement;
let guide: HTMLDialogElement;

export function initMenu(a: MenuActions) {
  act = a;
  drawer = h('dialog', { class: 'menu' });
  guide = h('dialog', { class: 'guide' });
  // a click outside the box lands on the dialog element itself
  for (const d of [drawer, guide]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(drawer, guide);
}

export function openMenu() {
  render();
  drawer.showModal();
  drawer.scrollTop = 0;
}

/** Closes the menu, then does the thing. */
const go = (fn: () => void) => () => { drawer.close(); fn(); };

function seg<T extends string>(label: string, options: [T, string][], now: T, set: (v: T) => void) {
  return h('div', { class: 'menu-row' }, h('span', null, label),
    h('div', { class: 'seg', role: 'group', 'aria-label': label }, ...options.map(([v, text]) =>
      h('button', { type: 'button', 'aria-pressed': String(v === now), 'data-v': v, onclick: () => {
        set(v);
        render();
        // the menu was drawn again: keep the keyboard on the same button
        drawer.querySelector<HTMLElement>(`[aria-label="${CSS.escape(label)}"] [data-v="${v}"]`)?.focus();
      } }, text))));
}

const item = (icon: string, text: string, fn: () => void) => h('button', { type: 'button', class: 'menu-item', onclick: go(fn) }, svg(icon, 18), h('span', null, text));
const group = (title: string, ...kids: (Node | null)[]) => h('section', null, h('h3', null, title), ...kids);

function render() {
  const mode = act.mode();
  const modes: [Mode, string, string][] = [
    ['simple', ICONS.pick, L('Pick districts, paint rain, run', 'เลือกเขต วาดฝน แล้วจำลอง')],
    ['pro', ICONS.sliders, L('All rain, drain and pump settings', 'ตั้งค่าฝน ท่อ และปั๊มได้ทั้งหมด')],
    ['engine', ICONS.engine, L('See what the flood model is doing', 'ดูการทำงานของแบบจำลอง')],
    ['terrain', ICONS.area, L('Ground height beside the flood map', 'ความสูงพื้นดินคู่กับแผนที่น้ำท่วม')],
    ['thailand', ICONS.layers, L('Flood model of the whole country', 'แบบจำลองน้ำท่วมทั้งประเทศ')],
  ];
  drawer.setAttribute('aria-label', t('header.mainMenu'));
  drawer.replaceChildren(h('div', { class: 'menu-in' },
    h('header', null, h('h2', null, t('header.mainMenu')), closeBtn(drawer)),
    group(t('mode.label'), ...modes.map(([m, icon, note]) =>
      h('button', { type: 'button', class: 'menu-item mode', 'aria-pressed': String(m === mode), onclick: go(() => act.setMode(m)) },
        svg(icon, 18), h('span', null, h('b', null, t(`mode.${m}` as Key)), h('small', null, note))))),
    group(L('Map', 'แผนที่'),
      mode === 'thailand' ? null : seg(t('header.compare'), [['swipe', t('cmp.swipe')], ['side', t('cmp.side')], ['off', t('cmp.off')]], compareNow(), act.setCompare),
      item(ICONS.layers, L('Map layers', 'ชั้นข้อมูลแผนที่'), () => { if (innerWidth <= 900) act.setSidebar(false); act.openLayers(); }),
      item(ICONS.city, L('Go to Bangkok', 'ไปที่กรุงเทพฯ'), () => act.zoomTo('bangkok')),
      item(ICONS.area, L('Go to all of Thailand', 'ดูทั้งประเทศไทย'), () => act.zoomTo('thailand')),
      item(ICONS.sliders, state.sidebar ? L('Hide the controls (bigger map)', 'ซ่อนแผงควบคุม (แผนที่ใหญ่ขึ้น)') : L('Show the controls', 'แสดงแผงควบคุม'), () => act.setSidebar(!state.sidebar))),
    group(L('Results and data', 'ผลลัพธ์และข้อมูล'),
      item(ICONS.compare, L('Compare runs', 'เปรียบเทียบผลจำลอง'), () => act.openTab('compare')),
      item(ICONS.chart, L('Pumps, rivers and past floods', 'ปั๊ม แม่น้ำ และน้ำท่วมในอดีต'), () => act.openTab('data'))),
    group(L('Settings', 'การตั้งค่า'),
      seg(L('Language', 'ภาษา'), [['en', 'EN'], ['th', 'ไทย']], state.lang, act.setLanguage),
      seg(L('Colours', 'สี'), [['light', L('Light', 'สว่าง')], ['dark', L('Dark', 'มืด')]], state.theme, act.setTheme)),
    group(L('Help', 'ช่วยเหลือ'),
      item(ICONS.open, L('Quick guide', 'คู่มือย่อ'), openGuide),
      h('a', { class: 'menu-item', href: `${REPO}/blob/main/docs/data-sources.md`, target: '_blank', rel: 'noopener' }, svg(ICONS.download, 18), h('span', null, L('Data sources (GitHub)', 'แหล่งข้อมูล (GitHub)')))),
    h('p', { class: 'note' }, L('A simplified simulation for trying out ideas, not a flood forecast.', 'แบบจำลองอย่างง่ายสำหรับทดลองแนวคิด ไม่ใช่การพยากรณ์น้ำท่วม')),
  ));
}

const closeBtn = (d: HTMLDialogElement) => h('button', { type: 'button', class: 'icon-btn', title: L('Close', 'ปิด'), 'aria-label': L('Close', 'ปิด'), onclick: () => d.close() }, svg(ICONS.close, 16));

function openGuide() {
  const keys: [string, string][] = [
    [L('Space', 'Space'), L('Play or pause the result', 'เล่นหรือหยุดผลลัพธ์')],
    ['← →', L('Step back or forward in time', 'ย้อนหรือเดินเวลา')],
    ['Esc', L('Close a card or stop drawing', 'ปิดการ์ดหรือเลิกวาด')],
    [L('Shift + click', 'Shift + คลิก'), L('Pin a card on the map', 'ปักหมุดการ์ดบนแผนที่')],
  ];
  guide.setAttribute('aria-label', L('Quick guide', 'คู่มือย่อ'));
  guide.replaceChildren(h('div', { class: 'menu-in' },
    h('header', null, h('h2', null, L('Quick guide', 'คู่มือย่อ')), closeBtn(guide)),
    h('ol', null,
      h('li', null, L('In Simple mode, click the districts you want on the map.', 'ในโหมดง่าย คลิกเขตที่ต้องการบนแผนที่')),
      h('li', null, L('Pick ready-made rain, or paint it. Painting over a place again makes the rain heavier.', 'เลือกฝนสำเร็จรูปหรือวาดเอง วาดซ้ำที่เดิมฝนจะแรงขึ้น')),
      h('li', null, L('Press Run simulation, then drag the time slider to replay the flood.', 'กดเริ่มจำลอง แล้วเลื่อนแถบเวลาเพื่อดูน้ำท่วมย้อนหลัง')),
      h('li', null, L('Click the map to see the depth, the timing and why it flooded there.', 'คลิกแผนที่เพื่อดูความลึก เวลา และสาเหตุที่น้ำท่วมตรงนั้น'))),
    h('h3', null, L('Keys', 'ปุ่มลัด')),
    h('dl', { class: 'keys-list' }, ...keys.flatMap(([k, v]) => [h('dt', null, h('kbd', null, k)), h('dd', null, v)])),
  ));
  guide.showModal();
}
