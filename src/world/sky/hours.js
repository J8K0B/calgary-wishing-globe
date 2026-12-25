import { Color } from 'three';
import { clamp, smoothstep, lerp } from '../../core/random.js';

// The colour of every hour, keyed by the true altitude of the sun.
//
// All colours here are written as they should LOOK on the screen. display() runs them backwards through the film curve
// of core/post.js, so a swatch goes in and that swatch comes out, at any exposure. Between keys everything is
// mixed in square-root space, which keeps the brightness of the steps even and the mixtures clean.
//
//   sky    from the land up: horizon, low, middle, high, crown (toward the sun)
//   far    horizon, low, middle on the side away from the sun (the earth's shadow, and the pink belt over it)
//   shade  what white snow looks like in open shade: this fixes the strength and hue of the ambient light
//   cloud  in the light, in the shade
//   roof   the underside of a chinook: by itself, and lit from under its edge
//   sun    the key light itself, linear; disc  the sun on the dome, linear, much brighter than white so that it glows
//   am, pm override for the morning and the evening: dawn is rose and pale gold, for the sun comes up over the prairie and its light goes the long way
//          to the mountains; the evening is orange behind blue peaks, with purple above
const HOURS = [
  {
    alt: -16,
    expo: 1.5,
    sun: [0, 0, 0],
    disc: [0, 0, 0],
    shade: '#24346a',
    cloud: ['#4b5f92', '#1b2950'],
    roof: ['#0f1730', '#2b3252'],
    sky: ['#34507a', '#22406f', '#142d5b', '#0a1a40', '#040a1f'],
    far: ['#2d4772', '#1d3763', '#122855'],
  },
  {
    alt: -9,
    expo: 1.38,
    sun: [0, 0, 0],
    disc: [0, 0, 0],
    shade: '#374a8e',
    cloud: ['#8d8dbd', '#33467f'],
    roof: ['#1a2348', '#5b4a68'],
    am: { sky: ['#8f7ba0', '#566a9e', '#2e4f8d', '#193570', '#0a1840'] },
    pm: { sky: ['#a9605f', '#6b568a', '#2f4588', '#162b62', '#081537'], cloud: ['#8f6888', '#262f61'], roof: ['#1a2046', '#8a4350'] },
    far: ['#40598c', '#365287', '#263f7e'],
  },
  {
    alt: -5.5,
    expo: 1.22,
    sun: [0.08, 0.06, 0.1],
    disc: [1, 0.3, 0.1],
    shade: '#5468ab',
    cloud: ['#dc9a9c', '#545f9c'],
    roof: ['#37406e', '#e09a94'],
    am: { sky: ['#ea8f78', '#b688a2', '#5d74ad', '#2a4a88', '#0f2656'] },
    pm: {
      sky: ['#f0682e', '#cb6664', '#5f5c9c', '#22397c', '#0c1c4a'],
      sun: [0.16, 0.07, 0.09],
      cloud: ['#ee7a4e', '#3f3f78'],
      roof: ['#2d2d57', '#f5693a'],
    },
    far: ['#5d72a8', '#8582b2', '#4a62a0'],
  },
  {
    alt: -2.5,
    expo: 1.12,
    sun: [0.7, 0.34, 0.3],
    disc: [2.6, 0.9, 0.34],
    shade: '#7285c4',
    cloud: ['#f0b2a6', '#7d86b6'],
    roof: ['#535d88', '#f3ab92'],
    am: { sky: ['#f7977a', '#e8a9a3', '#92a2c8', '#486eae', '#1a3b73'] },
    pm: {
      sky: ['#f8742a', '#ec8450', '#8c7ba6', '#36549b', '#153069'],
      sun: [0.86, 0.3, 0.17],
      disc: [3.2, 0.95, 0.24],
      cloud: ['#ff8c50', '#595388'],
      roof: ['#443f64', '#ff7c36'],
    },
    far: ['#7389bb', '#c39bb2', '#7d90c0'],
  },
  {
    alt: 0.5,
    expo: 1.05,
    sun: [3.5, 1.65, 0.9],
    disc: [5.2, 2.5, 1.15],
    shade: '#8a9fd4',
    cloud: ['#f6cfba', '#98a3c8'],
    roof: ['#666e8e', '#f7c4a8'],
    am: { sky: ['#fcae84', '#f4c1a9', '#a9bad4', '#5989c3', '#214f8d'] },
    pm: {
      sky: ['#fc8a34', '#f6a660', '#a99fb8', '#4a71b3', '#1a4081'],
      sun: [4.4, 1.62, 0.5],
      disc: [6.4, 2.55, 0.72],
      cloud: ['#ffae6a', '#756d98'],
      roof: ['#58526f', '#ff9c4e'],
    },
    far: ['#9badcd', '#dcb6ba', '#9fb1cf'],
  },
  {
    alt: 5,
    expo: 1.0,
    sun: [3.9, 2.65, 1.6],
    disc: [7.6, 5.2, 2.9],
    shade: '#8ba6dc',
    cloud: ['#f7e5d3', '#a9b7d2'],
    roof: ['#69758e', '#f1d6bd'],
    am: { sky: ['#fdd19e', '#f4dabe', '#b0cce0', '#609ace', '#2061a3'] },
    pm: {
      sky: ['#fdb364', '#f8ce92', '#b9c4cd', '#588ec7', '#1d579b'],
      sun: [4.5, 2.6, 1.15],
      disc: [7.6, 4.4, 1.75],
      cloud: ['#fcdcb4', '#9b9cb8'],
      roof: ['#61687f', '#f8c98e'],
    },
    far: ['#c6d2d8', '#e2cfc8', '#a9c3d8'],
  },
  {
    alt: 14,
    expo: 1.0,
    sun: [3.5, 2.92, 2.15],
    disc: [8.6, 7.1, 4.9],
    shade: '#82a5e0',
    cloud: ['#f8f4ec', '#b4c4dc'],
    roof: ['#63728a', '#e4eaec'],
    sky: ['#f4e7d3', '#e2e7e8', '#9cc7e8', '#3e8ccb', '#13599f'],
    far: ['#e2e4e8', '#cfdeec', '#93c0e2'],
  },
  {
    alt: 30,
    expo: 1.0,
    sun: [2.95, 2.66, 2.24],
    disc: [9, 8, 6.2],
    shade: '#789fdb',
    cloud: ['#fafaf8', '#bccde6'],
    roof: ['#6a7b92', '#e8eff4'],
    sky: ['#eff1ec', '#d6e5f0', '#84bbe4', '#2d7fc3', '#0c4e95'],
    far: ['#e4eaf1', '#cbddee', '#7cb5df'],
  },
];

// ---- the film curve of post/grade.js, and the way back -----------------------------------------
const SAT = 1.04,
  CON = 1.03 - 1;
const curve = (x) => (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
const sRGB = (y) => (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055),
  linear = (y) => (y <= 0.04045 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4);
/** What the screen shows for an exposed linear colour, as linear light again. */
function shown(c, out) {
  const r = c[0] * 0.78,
    g = c[1] * 0.78,
    b = c[2] * 0.78,
    m = Math.max(r, g, b, 1e-4),
    mm = curve(m),
    k = smoothstep(1.4, 9, m) * 0.7;
  out[0] = (curve(r) + lerp((r / m) * mm, mm, k)) / 2;
  out[1] = (curve(g) + lerp((g / m) * mm, mm, k)) / 2;
  out[2] = (curve(b) + lerp((b / m) * mm, mm, k)) / 2;
  const l = out[0] * 0.2126 + out[1] * 0.7152 + out[2] * 0.0722;
  for (let i = 0; i < 3; i++) {
    const s = sRGB(clamp(l + (out[i] - l) * SAT));
    out[i] = linear(lerp(s, s * s * (3 - 2 * s), CON * 1.6));
  }
  return out;
}
/** Scene-linear light that appears as `hex` once exposed and graded. */
const solved = new Map();
export function display(hex, exposure = 1) {
  const known = solved.get(hex + exposure);
  if (known) return known;
  const c = new Color(hex),
    want = [c.r, c.g, c.b].map((v) => clamp(v, 1e-4, 0.985)),
    x = want.slice(),
    y = [0, 0, 0];
  for (let k = 0; k < 26; k++) {
    shown(x, y);
    for (let i = 0; i < 3; i++) x[i] = clamp(x[i] * (want[i] / Math.max(y[i], 1e-5)) ** 0.85, 1e-6, 40);
  }
  for (let i = 0; i < 3; i++) x[i] /= exposure;
  solved.set(hex + exposure, x);
  return x;
}

// ---- the table, solved once into flat rows ----------------------------------------------------
// row: 0 sky (15) | 15 far (9) | 24 shade (3) | 27 cloud lit (3) | 30 cloud shade (3) | 33 roof (3) | 36 light under the roof (3) | 39 sun (3) | 42 disc (3) | 45 exposure
const W = 46;
function row(key, half) {
  const o = { ...key, ...key[half] },
    out = new Float32Array(W);
  let n = 0;
  const put = (rgb) => {
    for (const v of rgb) out[n++] = Math.sqrt(Math.max(0, v));
  };
  for (const h of [...o.sky, ...o.far, o.shade, ...o.cloud, ...o.roof]) put(display(h, o.expo));
  put(o.sun);
  put(o.disc);
  out[n] = o.expo;
  return out;
}
let table = null;
const solve = () => (table ??= HOURS.map((k) => ({ alt: k.alt, am: row(k, 'am'), pm: row(k, 'pm') })));

/** A palette to be filled by sample(): plain arrays of linear rgb. */
export function makePalette() {
  return { v: new Float32Array(W), exposure: 1 };
}
export const AT = { sky: 0, far: 15, shade: 24, cloudLit: 27, cloudShade: 30, roofLow: 33, roofLit: 36, sun: 39, disc: 42 };
/** Fill palette `p` for a sun altitude in degrees and an hour of day. */
export function sample(p, alt, hour) {
  const T = solve(),
    n = T.length,
    pm = smoothstep(11, 13, hour) * (1 - smoothstep(25, 26, hour));
  let i = 0;
  while (i < n - 2 && alt > T[i + 1].alt) i++;
  const a = T[i],
    b = T[i + 1],
    t = clamp((alt - a.alt) / (b.alt - a.alt)),
    v = p.v;
  for (let k = 0; k < W; k++) {
    const x = lerp(lerp(a.am[k], a.pm[k], pm), lerp(b.am[k], b.pm[k], pm), t);
    v[k] = k === W - 1 ? x : x * x;
  }
  p.exposure = v[W - 1];
  return p;
}
