import { lerp, smoothstep as ss } from '../../../core/random.js';
import { cross, norm } from './parts.js';

// Feathers for small birds.

/** One feather. It grows from root along dir and turns its face to up. w(u): half its width, u from quill to tip.
 *  camber: how round it is across; sag: how far its tip hangs, in lengths; twist: one edge higher than the other; lead: where the shaft runs, -1..1;
 *  bend: how far it curves sideways, in lengths; both: seen from both sides.
 *  Besides the shape it returns u (along), e (across, -1..1) and face (1 upper side, -1 lower) for whoever paints it. */
export function vane(
  root,
  dir,
  up,
  len,
  w,
  { segs = 3, cols = 2, camber = 0.16, sag = 0, twist = 0, lead = 0, bend = 0, both = false, thick = 0.00025 } = {},
) {
  const D = norm(dir),
    X = norm(cross(D, up)),
    U = cross(X, D),
    o = { p: [], n: [], g: [], i: [], u: [], e: [], face: [] },
    W = cols + 1;
  for (const f of both ? [1, -1] : [1]) {
    const b = o.p.length / 3;
    for (let j = 0; j <= segs; j++)
      for (let i = 0; i <= cols; i++) {
        const u = j / segs,
          e = (i / cols) * 2 - 1,
          h = w(u),
          x = e * h - lead * h * 0.35 + bend * len * u * u,
          y = camber * h * (1 - e * e) - sag * len * u * u + twist * x + f * thick * (1 - 0.6 * e * e);
        for (let q = 0; q < 3; q++) o.p.push(root[q] + D[q] * len * u + X[q] * x + U[q] * y);
        o.n.push(...norm([0, 1, 2].map((q) => f * (U[q] + X[q] * (2 * camber * e - twist) + D[q] * 2 * sag * u))));
        o.g.push(u, e);
        o.u.push(u);
        o.e.push(e);
        o.face.push(f);
      }
    for (let j = 0; j < segs; j++)
      for (let i = 0; i < cols; i++) {
        const a = b + j * W + i;
        if (f > 0) o.i.push(a, a + W + 1, a + 1, a, a + W, a + W + 1);
        else o.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
      }
  }
  return upright(o);
}
/** Turns every triangle so that it looks the way its first corner's normal does. */
export function upright(o) {
  const P = (v) => [o.p[v * 3], o.p[v * 3 + 1], o.p[v * 3 + 2]];
  for (let f = 0; f < o.i.length; f += 3) {
    const [a, b, c] = [P(o.i[f]), P(o.i[f + 1]), P(o.i[f + 2])],
      m = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]),
      v = o.i[f] * 3;
    if (m[0] * o.n[v] + m[1] * o.n[v + 1] + m[2] * o.n[v + 2] < 0) [o.i[f + 1], o.i[f + 2]] = [o.i[f + 2], o.i[f + 1]];
  }
  return o;
}
/** Outlines: a broad feather with a round end, and one that narrows toward its tip. */
export const round =
  (w, base = 0.55, tip = 0.3, square = 6) =>
  (u) =>
    w * lerp(base, 1, ss(0, 0.35, u)) * Math.max(tip, Math.pow(Math.max(0, 1 - Math.pow(u, square)), 0.65));
export const finger = (w) => (u) =>
  w * lerp(0.6, 1, ss(0, 0.25, u)) * lerp(1, 0.62, ss(0.45, 0.8, u)) * Math.max(0.22, Math.pow(Math.max(0, 1 - Math.pow(u, 7)), 0.6));
