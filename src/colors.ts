// Colour ramps for the flood overlays. Each returns [r, g, b, a] with a in 0..255.
// Following the data-viz method: magnitudes use one hue, light -> dark (flipped on the dark
// map so "a little" recedes into the background); causes use three validated categorical hues,
// with a hatch pattern as the second cue (5 causes cannot all be told apart by colour on a map).
export type RGBA = [number, number, number, number];
export type Theme = 'light' | 'dark';
type Stop = [number, string, number]; // value, colour, alpha 0..255

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export function ramp(stops: Stop[]) {
  const s = stops.map(([v, c, a]) => [v, ...hex(c), a] as [number, number, number, number, number]);
  return (v: number): RGBA => {
    if (v <= s[0][0]) return [s[0][1], s[0][2], s[0][3], s[0][4]];
    for (let k = 1; k < s.length; k++) {
      if (v <= s[k][0]) {
        const a = s[k - 1], b = s[k], f = (v - a[0]) / (b[0] - a[0]);
        return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f, a[4] + (b[4] - a[4]) * f];
      }
    }
    const l = s[s.length - 1];
    return [l[1], l[2], l[3], l[4]];
  };
}

// water depth in metres (blue ramp, steps 200 -> 700 on light, 600 -> 150 on dark)
export const DEPTH_STOPS: Record<Theme, Stop[]> = {
  light: [[0.03, '#9ec5f4', 150], [0.1, '#6da7ec', 180], [0.3, '#3987e5', 205], [0.5, '#256abf', 220], [1.0, '#184f95', 232], [2.0, '#0d366b', 242]],
  dark: [[0.03, '#184f95', 185], [0.1, '#256abf', 200], [0.3, '#3987e5', 215], [0.5, '#5598e7', 225], [1.0, '#86b6ef', 235], [2.0, '#b7d3f6', 245]],
};
export const DEPTH_MIN = 0.03; // m: shallower water is not drawn
export const DEPTH_TICKS = ['3', '10', '30', '50', '100', '200+'];

// hours until flooding starts: earliest is strongest (orange ramp)
export const START_STOPS: Record<Theme, Stop[]> = {
  light: [[0, '#8a3314', 235], [3, '#c14b1e', 225], [6, '#eb6834', 210], [12, '#f6a37f', 195], [24, '#fbd3c0', 185]],
  dark: [[0, '#fbd3c0', 235], [3, '#f6a37f', 225], [6, '#eb6834', 210], [12, '#c14b1e', 200], [24, '#8a3314', 195]],
};
export const START_TICKS = ['0', '3', '6', '12', '24+'];

// hours under water (blue ramp)
export const DURATION_STOPS: Record<Theme, Stop[]> = {
  light: [[0, '#b7d3f6', 170], [2, '#6da7ec', 195], [6, '#3987e5', 210], [12, '#1c5cab', 225], [24, '#0d366b', 240]],
  dark: [[0, '#184f95', 185], [2, '#256abf', 200], [6, '#3987e5', 212], [12, '#6da7ec', 225], [24, '#b7d3f6', 240]],
};
export const DURATION_TICKS = ['0', '2', '6', '12', '24+'];

// share of a district flooded (0..1), for the district summary overlay (blue ramp)
export const SHARE_STOPS: Record<Theme, Stop[]> = {
  light: [[0, '#cde2fb', 60], [0.05, '#9ec5f4', 130], [0.15, '#5598e7', 165], [0.3, '#256abf', 195], [0.5, '#0d366b', 215]],
  dark: [[0, '#104281', 70], [0.05, '#184f95', 140], [0.15, '#2a78d6', 170], [0.3, '#6da7ec', 195], [0.5, '#b7d3f6', 215]],
};

const memo = new Map<string, (v: number) => RGBA>();
const get = (name: string, stops: Stop[]) => { let f = memo.get(name); if (!f) memo.set(name, (f = ramp(stops))); return f; };
export const depthColor = (v: number, th: Theme) => get(`d${th}`, DEPTH_STOPS[th])(v);
export const startColor = (h: number, th: Theme) => get(`s${th}`, START_STOPS[th])(h);
export const durationColor = (h: number, th: Theme) => get(`u${th}`, DURATION_STOPS[th])(h);
export const shareColor = (v: number, th: Theme) => get(`h${th}`, SHARE_STOPS[th])(v);

// Causes: rain, clogged drains, canals full / pumps too slow, river, low ground.
// Three hues (blue = too much rain for the drains, orange = canal/river system full,
// aqua = low ground); clogged drains and the river are the hatched variants.
const CAUSE_HUES: Record<Theme, string[]> = {
  light: ['#2a78d6', '#2a78d6', '#eb6834', '#eb6834', '#1baf7a'],
  dark: ['#3987e5', '#3987e5', '#d95926', '#d95926', '#199e70'],
};
export const CAUSE_HATCHED = [false, true, false, true, false];
export const causeHex = (c: number, th: Theme) => CAUSE_HUES[th][c] || '#888888';
export const causeColor = (c: number, th: Theme): RGBA => [...hex(causeHex(c, th)), 220];
/** CSS background for a cause swatch (hatched where the map is hatched). */
export function causeCss(c: number, th: Theme) {
  const col = causeHex(c, th);
  return CAUSE_HATCHED[c] ? `repeating-linear-gradient(135deg, ${col} 0 3px, transparent 3px 6px), ${col}55` : col;
}

// reported severity of the real event (ordinal: one red hue, light -> dark)
export const SEVERITY_COLORS = ['rgba(0,0,0,0)', '#f4b4b3', '#e34948', '#9e2524'];

export const css = (c: RGBA, alpha?: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${((alpha ?? c[3]) / 255).toFixed(2)})`;
export const gradientCss = (stops: Stop[]) => `linear-gradient(90deg, ${stops.map(([, c, a], i) => `${c}${Math.round(a).toString(16).padStart(2, '0')} ${(i / (stops.length - 1)) * 100}%`).join(', ')})`;
