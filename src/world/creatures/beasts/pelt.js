import { clamp, lerp, smoothstep as ss } from '../../../core/random.js';
import { lay, norm } from './parts.js';
import { lock, hang } from './hair.js';

// What the furred ones wear: the skin of a sculpture as a coat, and tufts where the winter coat stands away from it. coat.js draws the single hairs.

/** Part of a sculpture as a coat.
 *  paint(x, y, z, i, nx, ny, nz) => [r, g, b]   white(x, y, z, n) => 0..1, .5 at the edge of a white marking   grey(x, y, z) => 0..1: how many of the hairs have black ends
 *  lip(x, y, z) => 0..1: height over the line between the lips (instead of grey)   near: another sculpture that keeps the light off it   long: length of the hair */
export function hide(k, clay, { cell, lo, hi, keep, paint, white, grey, lip = 1, flow, long, snow = 0.4, near = null, deep = 0.55 }) {
  const raw = clay.skin(cell, lo, hi, keep),
    open = clay.openness(raw, 0.006, 0.022, near),
    out = [0, 0, 0];
  lay(k, raw, {
    kind: 'fur',
    bones: (x, y, z) => clay.bonesAt(x, y, z),
    paint,
    shade: (x, y, z, i) => deep + (1 - deep) * open[i],
    loft: white
      ? (i, x, y, z) => {
          for (let a = 0; a < 3; a++) out[a] = raw.n[i * 3 + a];
          return white(x, y, z, out);
        }
      : undefined,
    wind: 0,
    flow,
    rough: long,
    aux: grey ?? lip,
    phase: grey ? 0.4 : 0.2,
    snow,
  });
}

/** A tuft: shaded like the skin it grows from, so only the outline tells. pts: [x, y, z, nx, ny, nz] from root to end. */
export function tuft(k, pts, w, t, { bones, paint, white = () => 0, dark = 0.72, grey = 0, sides = 3, snow = 0.5, rough = 0.8 }) {
  const raw = lock(
      pts,
      (u) => w * lerp(0.6, 1, ss(0, 0.35, u)) * (1 - u) ** 0.42,
      (u) => t * lerp(0.5, 1, ss(0, 0.3, u)) * (1 - u) ** 0.5,
      { sides },
    ),
    a = pts[0],
    b = pts[pts.length - 1],
    d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  for (let v = 0; v < raw.u.length; v++) {
    const q = pts[Math.min(pts.length - 1, Math.floor(v / sides))],
      n = norm([0, 1, 2].map((i) => q[3 + i] + raw.n[v * 3 + i] * 0.45));
    for (let i = 0; i < 3; i++) raw.n[v * 3 + i] = n[i];
  }
  lay(k, raw, {
    kind: 'fur',
    bones,
    paint,
    shade: (x, y, z, v) => lerp(dark, 1.04, ss(0, 0.6, raw.u[v])),
    loft: white,
    flow: () => d,
    fray: raw.u,
    rough,
    metal: grey,
    phase: 0.8,
    snow,
  });
}

/** Let one grow out of a sculpture at p in direction d. */
export function plant(
  k,
  clay,
  p,
  d,
  { len, w, steps, lift = 0.0016, stiff = 0.82, stick = 0.25, down, others = null, thick = 0.55, ...o },
) {
  const pts = hang(clay, p, d, { len, steps, stiff, lift, stick, down, others });
  tuft(k, pts, w, w * thick, { bones: clay.bonesAt(p[0], p[1], p[2]), ...o });
}

/** Distance from the edge of a white marking, as the material wants it. */
export const mark = (d) => clamp(0.5 + d * 8);
export const bump = (x, a, w) => Math.exp(-(((x - a) / w) ** 2));
