// Roads in the flood model (OpenStreetMap): road classes, the road file (built by scripts/build-roads.mjs),
// writing raised roads into the ground, and what the water on a road means for people and cars.
import { decodePack } from './pack.ts';
import { W_CLASS, W_POND, W_SEA, type Fine, type RoadLines } from './terrain.ts';

export const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential'] as const;
export type RoadClass = (typeof ROAD_CLASSES)[number];
/** Class index of an OpenStreetMap highway tag (links count as their road), -1 if not a road we use. */
export function roadClass(highway?: string): number {
  if (!highway) return -1;
  return ROAD_CLASSES.indexOf(highway.replace(/_link$/, '') as RoadClass);
}
/** Highest a road of each class may stand above the ground in the model (m). (Assumption of this model.) */
export const RAISE_CAP = [3, 3, 2, 1.5, 1, 0.5, 0.5];
/** Below this a difference between road and ground is taken as noise of the elevation data (m). */
export const RAISE_MIN = 0.3;
/** Classes up to this index (motorway to secondary) are wide enough to fill most of a 30 m elevation pixel, so
 *  their height is read from it. Narrower roads would read the buildings and trees beside them: they stay at
 *  ground level unless OpenStreetMap marks them as on an embankment. */
export const MEASURED_CLASSES = 3;
/** More than this above the ground (m): on a motorway, the motorway itself is on a viaduct (Bangkok's
 *  expressways; that stretch is treated as a bridge); on other roads it is something over the road (a
 *  skytrain or expressway viaduct, trees) and the road is taken at ground level. */
export const ABOVE_ROAD = 4;

export const WAY_BRIDGE = 1;
export const WAY_TUNNEL = 2;
/** OpenStreetMap marks the road as on an embankment */
export const WAY_EMBANKMENT = 4;

export interface RoadGrid { lon0: number; lat1: number; cell: number; nx: number; ny: number }
export interface RoadNet extends RoadLines {
  grid: RoadGrid;
  /** per road: name (Thai), name (English), route number, class */
  roads: [string, string, string, number][];
  /** per piece of road: road, flags (WAY_BRIDGE, WAY_TUNNEL), first sample, number of samples */
  wayRoad: Int32Array; wayFlags: Uint8Array;
  /** per sample: how far the road stands above the ground the build measured against (5 cm steps); files
   *  built before this field hold only z, and the height above the model ground is used instead */
  up: Uint8Array | null;
  osmDate: string; built: string;
}
/** What the page keeps about the roads (no per-pixel arrays). */
export interface RoadMeta { roads: RoadNet['roads']; osmDate: string; built: string; ways: number; samples: number; raised: number; km: number }

const DIR = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** Reads a road file (already unzipped). `raised` stays empty until markRaised. */
export function parseRoads(buf: ArrayBuffer): RoadNet {
  const { meta, arrays: a } = decodePack(buf);
  const m = meta as { grid: RoadGrid; roads: RoadNet['roads']; osmDate: string; built: string };
  const wayStart = a.wayStart as Int32Array, wayLen = a.wayLen as Int32Array, dirs = a.dirs as Uint8Array;
  const nWays = wayStart.length, total = dirs.length, nx = m.grid.nx;
  const pix = new Int32Array(total), wayOff = new Int32Array(nWays);
  let o = 0;
  for (let w = 0; w < nWays; w++) {
    wayOff[w] = o;
    let p = wayStart[w];
    for (let k = 0; k < wayLen[w]; k++, o++) {
      if (k) { const [dx, dy] = DIR[dirs[o]]; p += dy * nx + dx; }
      pix[o] = p;
    }
  }
  return {
    grid: m.grid, roads: m.roads, wayRoad: a.wayRoad as Int32Array, wayFlags: a.wayFlags as Uint8Array, wayOff, wayLen, pix,
    z: a.z as Int32Array, up: (a.up as Uint8Array) ?? null, raised: new Uint8Array(total), osmDate: m.osmDate, built: m.built,
  };
}

const isWater = (w: number) => (w & W_CLASS) >= 2 || (w & (W_SEA | W_POND)) !== 0;

/** Marks the samples that stand at least RAISE_MIN above the model ground and can hold water: not bridges or
 *  tunnels, and not where the road crosses a canal, river, pond or the sea (there the water passes under it). */
export function markRaised(net: RoadNet, fine: Fine): number {
  let n = 0;
  for (let w = 0; w < net.wayRoad.length; w++) {
    const o = net.wayOff[w], open = !(net.wayFlags[w] & (WAY_BRIDGE | WAY_TUNNEL));
    for (let k = o; k < o + net.wayLen[w]; k++) {
      const p = net.pix[k];
      const above = net.up ? net.up[k] * 5 : net.z[k] - fine.z[p];
      const up = open && !isWater(fine.w[p]) && above >= RAISE_MIN * 100 - 0.5;
      net.raised[k] = up ? 1 : 0;
      if (up) n++;
    }
  }
  return n;
}

/** The same ground with the raised roads written in (a copy; the original stays as it is). */
export function withRoads(fine: Fine, net: RoadNet): Fine {
  const z = fine.z.slice() as Fine['z'];
  for (let k = 0; k < net.pix.length; k++) if (net.raised[k] && net.z[k] > z[net.pix[k]]) z[net.pix[k]] = net.z[k];
  return { ...fine, z, roads: net };
}

export function roadMeta(net: RoadNet, dx: number): RoadMeta {
  let raised = 0;
  for (const v of net.raised) raised += v;
  return { roads: net.roads, osmDate: net.osmDate, built: net.built, ways: net.wayRoad.length, samples: net.pix.length, raised, km: (net.pix.length * dx) / 1000 };
}

/** Display name of a road in the page's language. */
export function roadName(r: RoadNet['roads'][number] | undefined, lang: string): string {
  if (!r) return '';
  const [th, en, ref] = r;
  const name = lang === 'th' ? th || en : en || th;
  if (name && ref && !name.includes(ref)) return `${name} (${ref})`;
  return name || (ref ? (lang === 'th' ? `ทางหลวง ${ref}` : `Route ${ref}`) : '');
}

/** What water on a road means, by depth (US National Weather Service, "Turn Around Don't Drown": 6 inches of
 *  moving water can knock an adult over, 12 inches can carry off a small car, 18-24 inches larger vehicles). */
export const ROAD_STATUS = [
  { upTo: 0.05, key: 'dry', colour: [148, 163, 184] },
  { upTo: 0.15, key: 'wet', colour: [56, 189, 248] },
  { upTo: 0.3, key: 'walk', colour: [250, 204, 21] },
  { upTo: 0.6, key: 'cars', colour: [249, 115, 22] },
  { upTo: Infinity, key: 'closed', colour: [220, 38, 38] },
] as const;
export type RoadStatusKey = (typeof ROAD_STATUS)[number]['key'];
export function roadStatus(depthM: number) { const i = ROAD_STATUS.findIndex((s) => depthM < s.upTo); return i < 0 ? ROAD_STATUS.length - 1 : i; }
