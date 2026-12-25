import { Color } from 'three';
import { clamp, smoothstep, lerp } from '../../core/random.js';

// The colour of every hour, keyed by the true altitude of the sun.
//
// All colours here are written as they should LOOK on the screen. display() runs them backwards through the film curve
// of core/post.js, so a printer's swatch goes in and that swatch comes out, at any exposure. Between keys everything is
// mixed in square-root space, which keeps the brightness of the steps even and the mixtures clean.
//
//   sky    bokashi from the land up: horizon, low, middle, high, crown (toward the sun)
//   far    horizon, low, middle on the side away from the sun (the earth's shadow, the belt of Venus)
//   shade  what white snow looks like in open shade: this fixes the strength and hue of the ambient light
//   cloud  mist bands: in the light, in the shade
//   sun    the key light itself, linear; disc  the sun on the dome, linear
//   am, pm override for the morning and the evening: dawn is rose and pale gold, dusk is amber and vermilion
const HOURS = [
  {
    alt: -16,
    expo: 1.5,
    sun: [0, 0, 0],
    disc: '#dc3a20',
    shade: '#26376f',
    cloud: ['#7088bd', '#2a3f78'],
    sky: ['#3a5f8f', '#284a80', '#193767', '#0e204c', '#060d28'],
    far: ['#33558a', '#244478', '#183362'],
  },
  {
    alt: -9,
    expo: 1.38,
    sun: [0, 0, 0],
    disc: '#dc3a20',
    shade: '#3e5399',
    cloud: ['#8d8dbd', '#3b518e'],
    am: { sky: ['#8f7ba0', '#566a9e', '#2e4f8d', '#193570', '#0b1a43'] },
    pm: { sky: ['#a06f82', '#626495', '#31498a', '#1a306b', '#0b1840'] },
    far: ['#4a6699', '#3e5a92', '#2b4987'],
  },
  {
    alt: -5.5,
    expo: 1.22,
    sun: [0.08, 0.06, 0.1],
    disc: '#e03a20',
    shade: '#6276b6',
    cloud: ['#d08d92', '#5f6da6'],
    am: { sky: ['#e58670', '#ae86a0', '#5b71a9', '#2a4a88', '#102757'] },
    pm: { sky: ['#e0623a', '#b27288', '#5866a3', '#274180', '#0f2252'], cloud: ['#d9785f', '#5f64a0'] },
    far: ['#6c81b2', '#928fb8', '#586fa8'],
  },
  {
    alt: -2.5,
    expo: 1.12,
    sun: [0.7, 0.34, 0.3],
    disc: '#e83c20',
    shade: '#7d90ca',
    cloud: ['#e6aca0', '#8a90ba'],
    am: { sky: ['#f58e6a', '#e2a39b', '#8c9bc0', '#4469a8', '#19386d'] },
    pm: { sky: ['#ec5a2a', '#e58f62', '#9084a4', '#3f5b9c', '#173163'], sun: [0.8, 0.28, 0.16], cloud: ['#e78a5c', '#877fa8'] },
    far: ['#7e94c0', '#cba2b4', '#8b9cc4'],
  },
  {
    alt: 0.5,
    expo: 1.05,
    sun: [3.5, 1.65, 0.9],
    disc: '#ee4424',
    shade: '#8ea2d4',
    cloud: ['#e8c6b2', '#a5acca'],
    am: { sky: ['#fba876', '#f5bfa0', '#aebace', '#5c88bf', '#214b86'] },
    pm: { sky: ['#f56c2c', '#f6a862', '#b2a4ae', '#5174b0', '#1d4079'], sun: [4.3, 1.55, 0.45], cloud: ['#e9a673', '#a598b2'] },
    far: ['#a2b3cf', '#dfbcbc', '#a9b9d1'],
  },
  {
    alt: 5,
    expo: 1.0,
    sun: [3.9, 2.65, 1.6],
    disc: '#f5803a',
    shade: '#8ea8dc',
    cloud: ['#e8d9c4', '#b3bfd4'],
    am: { sky: ['#fdcb8f', '#f5d8b4', '#b6cfdb', '#669fce', '#25619f'] },
    pm: { sky: ['#fb9f4d', '#f9c883', '#c0c0be', '#5f8ec0', '#225692'], sun: [4.5, 2.6, 1.15], cloud: ['#e9c496', '#b5b2c4'] },
    far: ['#ccd6d8', '#e2d0c6', '#b2c9d8'],
  },
  {
    alt: 14,
    expo: 1.0,
    sun: [3.5, 2.92, 2.15],
    disc: [3.4, 2.35, 1.05],
    shade: '#85a8e0',
    cloud: ['#ede8e0', '#bccde4'],
    sky: ['#f7e3c8', '#e9e4de', '#a9cce6', '#4c96cb', '#1c62a4'],
    far: ['#e8e6e8', '#d5e0ec', '#9fc6e2'],
  },
  {
    alt: 30,
    expo: 1.0,
    sun: [2.95, 2.66, 2.24],
    disc: [3.7, 2.85, 1.55],
    shade: '#7aa2dd',
    cloud: ['#eeeeee', '#bed0ea'],
    sky: ['#f3ebdc', '#dae5ef', '#8dbfe3', '#3885c3', '#125598'],
    far: ['#e8ecf2', '#d0e0ef', '#84bae0'],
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
// row: 0 sky (15) | 15 far (9) | 24 shade (3) | 27 cloud lit (3) | 30 cloud shade (3) | 33 sun (3) | 36 disc (3) | 39 exposure
const W = 40;
function row(key, half) {
  const o = { ...key, ...key[half] },
    out = new Float32Array(W);
  let n = 0;
  const put = (rgb) => {
    for (const v of rgb) out[n++] = Math.sqrt(Math.max(0, v));
  };
  for (const h of [...o.sky, ...o.far, o.shade, ...o.cloud]) put(display(h, o.expo));
  put(o.sun);
  put(typeof o.disc === 'string' ? display(o.disc, o.expo) : o.disc);
  out[n] = o.expo;
  return out;
}
let table = null;
const solve = () => (table ??= HOURS.map((k) => ({ alt: k.alt, am: row(k, 'am'), pm: row(k, 'pm') })));

/** A palette to be filled by sample(): plain arrays of linear rgb. */
export function makePalette() {
  return { v: new Float32Array(W), exposure: 1 };
}
export const AT = { sky: 0, far: 15, shade: 24, cloudLit: 27, cloudShade: 30, sun: 33, disc: 36 };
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
