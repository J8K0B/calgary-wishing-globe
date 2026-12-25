// Floors on which something is played: quarters of the round floor, and the lines painted on them. Everything flat, in the units of the building.
import { FLOOR } from '../../shape.js';

const { sin, cos, max, min, hypot, atan2, ceil, sqrt, PI } = Math,
  Y = FLOOR.y;

/** A flat polygon with holes nowhere: a fan round its middle. pts: [[x, z], ...] in either sense. */
export function field(k, pts, y, o = {}) {
  const n = pts.length,
    area = pts.reduce((s, p, i) => s + (p[1] * pts[(i + 1) % n][0] - p[0] * pts[(i + 1) % n][1]), 0),
    c = pts.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]),
    raw = { p: [c[0], Y + y, c[1]], n: [0, 1, 0], g: [c[0], c[1]], i: [] };
  for (const [x, z] of pts) {
    raw.p.push(x, Y + y, z);
    raw.n.push(0, 1, 0);
    raw.g.push(x, z);
  }
  for (let i = 0; i < n; i++) area > 0 ? raw.i.push(0, 1 + i, 1 + ((i + 1) % n)) : raw.i.push(0, 1 + ((i + 1) % n), 1 + i);
  k.emit(raw, { snow: 0, ...o });
}
/** The quarter of the floor between two ways: sx, sz say which, r how far out, gap how wide the way is on this side. */
export function quarter(k, sx, sz, r, gap, y, o) {
  const a0 = Math.asin(gap / r),
    n = [5, 12, 22][k.d],
    pts = [[sx * gap, sz * gap]];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((PI / 2 - 2 * a0) * i) / n;
    pts.push([sx * sin(a) * r, sz * cos(a) * r]);
  }
  field(k, pts, y, o);
}
/** A stripe along points, w wide. */
export function stripe(k, pts, w, y, o = {}, closed = false) {
  const raw = { p: [], n: [], g: [], i: [] },
    n = pts.length,
    m = closed ? n + 1 : n;
  for (let i = 0; i < m; i++) {
    const p = pts[i % n],
      a = closed ? pts[(i - 1 + n) % n] : pts[max(0, i - 1)],
      b = closed ? pts[(i + 1) % n] : pts[min(n - 1, i + 1)];
    let ax = p[0] - a[0], az = p[1] - a[1], bx = b[0] - p[0], bz = b[1] - p[1]; // prettier-ignore
    const la = hypot(ax, az) || 1,
      lb = hypot(bx, bz) || 1;
    if (la === 1 && !ax && !az) ((ax = bx / lb), (az = bz / lb));
    else ((ax /= la), (az /= la));
    if (lb === 1 && !bx && !bz) ((bx = ax), (bz = az));
    else ((bx /= lb), (bz /= lb));
    const tx = ax + bx,
      tz = az + bz,
      l = hypot(tx, tz) || 1,
      nx = tz / l,
      nz = -tx / l,
      e = w / 2 / max(0.5, nx * az - nz * ax || 1); // corners keep their width
    for (const s of [-1, 1]) {
      raw.p.push(p[0] + nx * e * s, Y + y, p[1] + nz * e * s);
      raw.n.push(0, 1, 0);
      raw.g.push(p[0], p[1]);
    }
  }
  for (let i = 0; i + 1 < m; i++) raw.i.push(i * 2, i * 2 + 3, i * 2 + 1, i * 2, i * 2 + 2, i * 2 + 3);
  // whichever way the points went round, it looks up
  const [a, b, c] = [raw.i[0], raw.i[1], raw.i[2]].map((q) => [raw.p[q * 3], raw.p[q * 3 + 2]]);
  if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0)
    for (let i = 0; i < raw.i.length; i += 3) [raw.i[i + 1], raw.i[i + 2]] = [raw.i[i + 2], raw.i[i + 1]];
  k.emit(raw, { kind: 'skin', color: 'felt', rough: 0.45, snow: 0, ...o });
}
export const arc = (x, z, r, a0, a1, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => [x + sin(a0 + ((a1 - a0) * i) / n) * r, z + cos(a0 + ((a1 - a0) * i) / n) * r]);
export const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; // prettier-ignore
/** Soft bricks along points, two colours in turn: what separates two games. */
export function bricks(k, pts, { w = 0.03, h = 0.045, long = 0.11, colors = ['signal', 'felt'], ...o } = {}) {
  let q = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]],
      l = hypot(b[0] - a[0], b[1] - a[1]),
      n = max(1, ceil(l / (long * (k.d ? 1 : 3)) - 0.3));
    for (let j = 0; j < n; j++, q++) {
      const t = (j + 0.5) / n;
      k.box(w, h, (l / n) * 0.985, { at: [a[0] + (b[0] - a[0]) * t, Y + h / 2, a[1] + (b[1] - a[1]) * t], rot: [0, atan2(b[0] - a[0], b[1] - a[1]), 0], bevel: 0.005, kind: 'skin', rough: 0.55, snow: 0, color: colors[q % colors.length], ...o }); // prettier-ignore
    }
  }
}
/** A goal with its net: w wide, h high, d deep, its mouth toward +z, in a frame of the building. */
export function goal(k, { w = 0.2, h = 0.11, d = 0.07, r = 0.0042, color = 'felt', net = 'canvas' } = {}) {
  const o = { kind: 'skin', color, rough: 0.35, snow: 0, seg: 7 };
  k.tube([[-w / 2, 0, 0], [-w / 2, h, 0], [w / 2, h, 0], [w / 2, 0, 0]], r, { straight: true, steps: 3, ...o }); // prettier-ignore
  if (!k.d) return;
  k.tube([[-w / 2, 0.002, 0], [-w / 2, 0.002, -d], [w / 2, 0.002, -d], [w / 2, 0.002, 0]], r * 0.7, { straight: true, steps: 3, ...o }); // prettier-ignore
  for (const s of [-1, 1]) k.tube([[(s * w) / 2, h, 0], [(s * w) / 2, 0, -d]], r * 0.6, { straight: true, steps: 1, ...o }); // prettier-ignore
  const thread = { kind: 'cloth', color: net, snow: 0, bevel: 0 },
    n = k.d === 2 ? 14 : 7,
    m = k.d === 2 ? 9 : 4,
    l = hypot(h, d),
    q = atan2(d, h),
    t = k.d === 2 ? 0.0011 : 0.0017;
  k.at([0, h, 0], [q, 0, 0], () => {
    for (let i = 1; i < n; i++) k.box(t, l, t, { at: [(i / n - 0.5) * w, -l / 2, 0], ...thread });
    for (let j = 1; j < m; j++) k.box(w, t, t, { at: [0, (-j / m) * l, 0], ...thread });
  });
}
export { sqrt };
