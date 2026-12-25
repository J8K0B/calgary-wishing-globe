// Snow as it lies on small things, and ice as it is pushed up round them. The bench, the boat, the footbridge and the banks share it.
import { mixColor } from '../../../core/kit.js';
import { TAU, clamp, lerp } from '../../../core/random.js';

const { abs, cos, hypot, max, sin, PI } = Math;

/**
 * A loaf of snow along a way. at(t) gives { p, side, w, h }: the middle of its foot, the way across, how wide and how high it is there. Its edges tuck
 * under a little, and it settles by its own height when little snow has fallen. n steps along, m across.
 */
export function loaf(k, at, n, m, o = {}) {
  const rows = Array.from({ length: n + 1 }, (_, i) => at(i / n)),
    raw = { p: [], n: [], g: [], i: [] },
    sink = [],
    w = n + 1;
  for (let j = 0; j <= m; j++) {
    const a = (j / m - 0.5) * 3.9;
    for (const q of rows) {
      const y = q.h * (cos(a) * 0.74 + 0.26),
        s = sin(a) * q.w * 0.5;
      raw.p.push(q.p[0] + q.side[0] * s, q.p[1] + q.side[1] * s + y, q.p[2] + q.side[2] * s);
      raw.n.push(0, 0, 0);
      raw.g.push(0, 0);
      sink.push(max(0, y));
    }
  }
  const P = raw.p,
    face = (a, b, c) => {
      const x = [0, 1, 2].map((e) => P[b * 3 + e] - P[a * 3 + e]),
        y = [0, 1, 2].map((e) => P[c * 3 + e] - P[a * 3 + e]),
        q = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      for (const v of [a, b, c]) for (let e = 0; e < 3; e++) raw.n[v * 3 + e] += q[e];
      raw.i.push(a, b, c);
    };
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const a = j * w + i,
        b = a + 1,
        c = a + w,
        d = c + 1;
      face(a, b, d);
      face(a, d, c);
    }
  // whichever way its path runs, it faces up
  let up = 0;
  for (let i = 1; i < raw.n.length; i += 3) up += raw.n[i];
  if (up < 0) {
    for (let i = 0; i < raw.n.length; i++) raw.n[i] = -raw.n[i];
    for (let i = 0; i < raw.i.length; i += 3) [raw.i[i + 1], raw.i[i + 2]] = [raw.i[i + 2], raw.i[i + 1]];
  }
  for (let i = 0; i < raw.n.length; i += 3) {
    const l = hypot(raw.n[i], raw.n[i + 1], raw.n[i + 2]);
    if (l < 1e-12) raw.n[i + 1] = 1;
    else for (let e = 0; e < 3; e++) raw.n[i + e] /= l;
  }
  const from = k.count;
  k.emit(raw, { kind: 'snow', color: 'snow', ...o });
  sink.forEach((y, i) => (k.mov.a[(from + i) * 4 + 3] = Math.round(255 * clamp((y + 0.012) / 0.25))));
  return k;
}
/** A mound of snow at the foot of something: a loaf that begins and ends in nothing. from, to: [x, y, z] */
export function drift(k, from, to, w, h, n = [3, 7, 22][k.d], m = [2, 4, 10][k.d]) {
  const dx = to[0] - from[0],
    dz = to[2] - from[2],
    l = hypot(dx, dz) || 1,
    side = [dz / l, 0, -dx / l],
    a = k.rng() * 9,
    b = k.rng() * 9;
  return loaf(
    k,
    (t) => {
      const e = max(0, 1 - (2 * t - 1) ** 2) ** 0.5,
        u = 0.86 + 0.2 * sin(t * 7 + a) + 0.1 * sin(t * 17 + b);
      return {
        p: [lerp(from[0], to[0], t), lerp(from[1], to[1], t) - 0.004, lerp(from[2], to[2], t)],
        side,
        w: w * (0.04 + 0.96 * e) * u,
        h: h * e * u,
      };
    },
    n,
    m,
  );
}
/** A plate of ice that has been pushed up. at: its foot, r: its size, lean: 0 flat .. 1.5 upright, toward: the way it leans, as a heading */
export function plate(k, at, r, lean, toward) {
  const g = k.rng,
    n = 5 + ((g() * 3) | 0),
    out = [];
  for (let j = 0; j < n; j++) {
    const a = ((j + 0.7 * (g() - 0.5)) / n) * TAU,
      q = r * (0.72 + 0.36 * g());
    out.push([-sin(a) * q, cos(a) * q * 0.78 + r * 0.5]);
  }
  k.at(at, [0, toward + PI, 0], () =>
    k.extrude(out, 0.009 + 0.009 * g(), {
      kind: 'ice',
      color: mixColor(mixColor('riverBlue', 'verdigris', 0.4), 'snow', 0.48 + 0.3 * g()),
      rot: [-PI / 2 + lean, 0, 0.5 * (g() - 0.5)],
      bevel: k.d === 2 ? 0.0024 : 0,
      snow: 0.45,
    }),
  );
}
/** Round in the way a hull or a pillow is: |x|^p + |y|^p = 1. */
export const squircle = (a, p = 4) => {
  const c = cos(a),
    s = sin(a),
    q = (abs(c) ** p + abs(s) ** p) ** (-1 / p);
  return [c * q, s * q];
};
