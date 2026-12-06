// Ready-made rain so nobody has to paint: the usual spatial pattern of rain over Bangkok, or the rain
// actually measured in the last 24 hours, at the Thai Meteorological Department's intensity classes.
import { loadRain24h } from './live.ts';

/** 2025 annual rainfall (mm) at rain gauges in and around Bangkok: BMA and HII stations, from ThaiWater
 *  (public/rain_yearly, read 6 Dec 2026). Gauges below 55% or above 180% of the median (1,440 mm) were
 *  left out as broken or incomplete, which leaves 120 of 150. One year only, so this is "where it rained
 *  more in 2025", not a long-term climate normal. [lon, lat, mm] */
export const RAIN_2025: [number, number, number][] = [
  [100.510, 13.737, 1644], [100.524, 13.731, 1620], [100.526, 13.708, 1691], [100.502, 13.693, 1389], [100.542, 13.696, 1657],
  [100.522, 13.745, 1230], [100.520, 13.777, 806], [100.537, 13.810, 1296], [100.575, 13.810, 1705], [100.579, 13.887, 1607],
  [100.595, 13.911, 1594], [100.596, 13.873, 1698], [100.579, 13.777, 1894], [100.731, 13.814, 1549], [100.377, 13.722, 1316],
  [100.695, 13.717, 1566], [100.669, 13.786, 1627], [100.602, 13.702, 2063], [100.486, 13.725, 1386], [100.505, 13.794, 1514],
  [100.457, 13.777, 1503], [100.435, 13.661, 1279], [100.349, 13.706, 1074], [100.564, 13.892, 1721], [100.627, 13.938, 1711],
  [100.542, 13.840, 1446], [100.548, 13.757, 1815], [100.396, 13.715, 1323], [100.555, 13.769, 1797], [100.634, 13.923, 1585],
  [100.687, 13.921, 1440], [100.729, 13.860, 1169], [100.587, 13.858, 1454], [100.661, 13.836, 1564], [100.747, 13.821, 1641],
  [100.510, 13.817, 1521], [100.518, 13.800, 1755], [100.705, 13.797, 1606], [100.589, 13.794, 1852], [100.508, 13.785, 1611],
  [100.615, 13.762, 1694], [100.501, 13.772, 2194], [100.648, 13.765, 1825], [100.599, 13.748, 1655], [100.596, 13.741, 1639],
  [100.514, 13.730, 1566], [100.750, 13.724, 1766], [100.690, 13.724, 1749], [100.515, 13.718, 1329], [100.641, 13.715, 1311],
  [100.555, 13.709, 1215], [100.595, 13.709, 1668], [100.588, 13.706, 1617], [100.590, 13.692, 1634], [100.516, 13.687, 1509],
  [100.593, 13.682, 1476], [100.588, 13.675, 1875], [100.639, 13.661, 1782], [100.595, 13.648, 1474], [100.873, 13.855, 1515],
  [100.549, 13.695, 1488], [100.591, 13.689, 1694], [100.540, 13.671, 1306], [100.557, 13.830, 1723], [100.536, 13.748, 1746],
  [100.567, 13.732, 1621], [100.792, 13.920, 1554], [100.862, 13.914, 1215], [100.937, 13.813, 1326], [100.788, 13.800, 1456],
  [100.835, 13.792, 1372], [100.784, 13.724, 1496], [100.851, 13.701, 1423], [100.654, 13.695, 1875], [100.330, 13.800, 1445],
  [100.416, 13.800, 1295], [100.465, 13.779, 1437], [100.428, 13.742, 1481], [100.490, 13.740, 1590], [100.469, 13.722, 1338],
  [100.426, 13.708, 1480], [100.496, 13.707, 1302], [100.465, 13.701, 1420], [100.488, 13.695, 1438], [100.381, 13.692, 1555],
  [100.446, 13.673, 1330], [100.521, 13.676, 1468], [100.502, 13.635, 1381], [100.413, 13.607, 1219], [100.395, 13.604, 1467],
  [100.439, 13.628, 1211], [100.497, 13.707, 1384], [100.371, 13.802, 1441], [100.460, 13.744, 1533], [100.354, 13.750, 1136],
  [100.380, 13.643, 1319], [100.448, 13.638, 1254], [100.485, 13.747, 1588], [100.804, 13.851, 1411], [100.530, 13.773, 1434],
  [100.616, 13.761, 844], [100.493, 13.700, 1370], [100.439, 13.800, 1102], [100.332, 13.796, 1609], [100.319, 13.974, 1436],
  [100.535, 13.947, 1679], [100.603, 13.966, 1846], [100.626, 13.986, 1174], [100.775, 13.942, 1679], [100.970, 13.905, 1320],
  [100.994, 13.479, 1825], [100.291, 13.882, 1536], [100.274, 13.808, 1715], [100.366, 13.582, 1843], [100.606, 13.981, 1659],
  [100.555, 13.690, 855], [100.553, 13.676, 998], [100.567, 13.661, 1275], [100.571, 13.665, 1088], [100.574, 13.679, 1334],
];
const MEDIAN_2025 = 1440;

/** Thai Meteorological Department classes of daily rain (mm in 24 h). */
export const TMD_CLASSES = [
  { id: 'light', min: 0.1, max: 10, en: 'Light', th: 'ฝนเล็กน้อย', color: [134, 239, 172] },
  { id: 'moderate', min: 10.1, max: 35, en: 'Moderate', th: 'ฝนปานกลาง', color: [250, 204, 21] },
  { id: 'heavy', min: 35.1, max: 90, en: 'Heavy', th: 'ฝนหนัก', color: [249, 115, 22] },
  { id: 'veryHeavy', min: 90.1, max: Infinity, en: 'Very heavy', th: 'ฝนหนักมาก', color: [220, 38, 38] },
] as const;
export type RainClassId = (typeof TMD_CLASSES)[number]['id'];
export const rainClass = (mm24: number) => (mm24 < 0.1 ? null : TMD_CLASSES.find((c) => mm24 <= c.max) || TMD_CLASSES[3]);

/** One ready-made storm per class: the total sits inside the class, falls in a typical time and shape. */
export const QUICK_RAIN: { id: RainClassId; totalMm: number; hours: number; profile: 'steady' | 'peak' }[] = [
  { id: 'light', totalMm: 8, hours: 2, profile: 'steady' },
  { id: 'moderate', totalMm: 25, hours: 2, profile: 'steady' },
  { id: 'heavy', totalMm: 60, hours: 3, profile: 'peak' },
  { id: 'veryHeavy', totalMm: 120, hours: 3, profile: 'peak' },
];

/** mm/h to paint so that `totalMm` falls in `hours` (the peak shape puts down half the peak rate on average). */
export const rateFor = (totalMm: number, hours: number, profile: 'steady' | 'peak') => (profile === 'peak' ? (2 * totalMm) / hours : totalMm / hours);

/** Inverse-distance weighting of point values (nearest `k` points, distances in km). */
export function idw(points: [number, number, number][], k = 8, power = 2) {
  return (lon: number, lat: number) => {
    const best: [number, number][] = []; // [distance, value]
    for (const [x, y, v] of points) {
      const d = Math.hypot((x - lon) * 108, (y - lat) * 110.6) + 0.3;
      if (best.length < k) { best.push([d, v]); best.sort((a, b) => a[0] - b[0]); }
      else if (d < best[k - 1][0]) { best[k - 1] = [d, v]; best.sort((a, b) => a[0] - b[0]); }
    }
    let sw = 0, s = 0;
    for (const [d, v] of best) { const w = 1 / d ** power; sw += w; s += w * v; }
    return sw ? s / sw : 0;
  };
}

const typical = idw(RAIN_2025.map(([x, y, v]) => [x, y, v / MEDIAN_2025]));
/** How much more (>1) or less (<1) rain a place got than the Bangkok median in 2025. */
export const typicalWeight = (lon: number, lat: number) => Math.max(0.6, Math.min(1.5, typical(lon, lat)));

/** Rain in the last 24 hours (mm) around Bangkok from ThaiWater, as a smooth field and its gauges. */
export async function observed24h(bbox: [number, number, number, number]) {
  const all = await loadRain24h();
  const [x0, y0, x1, y1] = bbox;
  const pad = 0.12;
  const pts = all.filter((r) => r.lon > x0 - pad && r.lon < x1 + pad && r.lat > y0 - pad && r.lat < y1 + pad);
  if (!pts.length) throw new Error('no rain gauges reported around Bangkok');
  const f = idw(pts.map((r) => [r.lon, r.lat, r.mm]), 6, 2);
  const max = pts.reduce((m, r) => (r.mm > m.mm ? r : m), pts[0]);
  const time = pts.map((r) => r.time).sort().at(-1) || '';
  return { field: f, gauges: pts.length, max, time };
}

/** A rain field (mm/h at each cell centre) on a lon/lat grid. */
export function fieldGrid(g: { nx: number; ny: number; lon0: number; lat1: number; cell: number }, f: (lon: number, lat: number) => number) {
  const data = new Float32Array(g.nx * g.ny);
  for (let y = 0; y < g.ny; y++) {
    const lat = g.lat1 - (y + 0.5) * g.cell;
    for (let x = 0; x < g.nx; x++) data[y * g.nx + x] = Math.max(0, Math.min(300, f(g.lon0 + (x + 0.5) * g.cell, lat)));
  }
  return data;
}
