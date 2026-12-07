import type { Maps } from './map/maps.ts';
import type { SimClient } from './sim/client.ts';
import type { GridMeta } from './sim/scenario.ts';
import type { RainPainter } from './map/paint.ts';
import type { CountryClient } from './sim/country-client.ts';
import { getLang } from './i18n.ts';
import type { RunFileData, RunFileHeader } from './sim/runfile.ts';

export interface Ctx {
  meta: GridMeta;
  maps: Maps;
  client: SimClient;
  painter: RainPainter;
  run(): void;
  /** show a saved or ready-made run on the map */
  open(header: RunFileHeader, data: RunFileData, savedKey?: string): void;
  base: string; // address of the site, for the data files
  country: CountryClient; // the whole-Thailand model
}

export function districtName(meta: GridMeta, id: number) {
  const d = meta.districts[id - 1];
  return d ? (getLang() === 'th' ? d.th : d.en) : '';
}

export const fmt = (v: number, digits = 0) => v.toLocaleString(getLang() === 'th' ? 'th-TH' : 'en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function fmtDepth(m: number) {
  if (m < 0.995) return `${Math.round(m * 100)} ${getLang() === 'th' ? 'ซม.' : 'cm'}`;
  return `${m.toFixed(2)} ${getLang() === 'th' ? 'ม.' : 'm'}`;
}

export function fmtHours(h: number) {
  const th = getLang() === 'th';
  if (h < 1) return `${Math.round(h * 60)} ${th ? 'นาที' : 'min'}`;
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  return mm ? `${hh} ${th ? 'ชม.' : 'h'} ${mm} ${th ? 'นาที' : 'min'}` : `${hh} ${th ? 'ชม.' : 'h'}`;
}
