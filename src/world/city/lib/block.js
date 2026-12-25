// Tall things on a footprint: walls whose panes line up round every corner, and a roof that may slope.
//
//   block(k, foot, y0, y1, wall, roof, { soft })
//     foot: corners [[x, z], ...] of the plan, either way round; rect(w, d, cut) is a rectangle, its corners cut off by `cut`
//     y1: a number, or (x, z) => height for a roof that slopes
//     wall, roof: options as for any part of the kit; roof: null leaves it open
//     soft: walls that meet at a small angle are one curved wall
//   taper(k, footA, y0, footB, y1, wall): walls that lean, from one plan to another with as many corners
//   ribs(k, foot, y0, y1, step, [w, t], o): uprights along the walls; beads(k, points, r, o): lamps in a row
//
// The substance `facade` is a wall of stone with windows in the same grid as those of `tower`.
//
// The substance `tower` has panes 0.05 wide and 0.075 high (gs stretches them): sides that are multiples of that look built, others look cut.
// Which of them are lit is drawn by lot from the number of the pane. `lot` in the options of a wall gives every house its own draw: it counts the panes from
// another corner of the sheet. The phase stays 0, because only a nought arrives in every pixel exactly as it was sent, and a lit pane must not flicker.
import { ShapeUtils, Vector2 } from 'three';

export const rect = (w, d, cut = 0) => {
  const x = w / 2,
    z = d / 2,
    c = cut;
  return c
    ? [
        [-x + c, z],
        [x - c, z],
        [x, z - c],
        [x, -z + c],
        [x - c, -z],
        [-x + c, -z],
        [-x, -z + c],
        [-x, z - c],
      ]
    : [
        [-x, z],
        [x, z],
        [x, -z],
        [-x, -z],
      ];
};
const areaOf = (foot) => foot.reduce((s, [x, z], i) => s + x * foot[(i + 1) % foot.length][1] - foot[(i + 1) % foot.length][0] * z, 0);

export function block(k, foot, y0, y1, wall, roof = {}, { soft = false } = {}) {
  const n = foot.length,
    top = typeof y1 === 'function' ? y1 : () => y1,
    way = areaOf(foot) < 0 ? 1 : -1, // seen from outside the wall runs from left to right, or from right to left
    raw = { p: [], n: [], g: [], i: [] },
    N = foot.map(([ax, az], i) => {
      const [bx, bz] = foot[(i + 1) % n],
        l = Math.hypot(bx - ax, bz - az);
      return [(-way * (bz - az)) / l, (way * (bx - ax)) / l, l];
    });
  const mean = (p, q) => {
    const x = p[0] + q[0],
      z = p[1] + q[1],
      l = Math.hypot(x, z) || 1;
    return soft && p[0] * q[0] + p[1] * q[1] > 0.6 ? [x / l, z / l] : null;
  };
  const lot = wall.lot ?? 0,
    gs = wall.gs ?? 1,
    up = (lot * 7 * 0.075) / gs;
  let run = (lot * 53 * 0.05) / gs;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      a = foot[i],
      b = foot[j],
      na = mean(N[i], N[(i - 1 + n) % n]) ?? N[i],
      nb = mean(N[i], N[j]) ?? N[i],
      base = raw.p.length / 3,
      ya = top(a[0], a[1]),
      yb = top(b[0], b[1]),
      l = N[i][2];
    raw.p.push(a[0], y0, a[1], b[0], y0, b[1], b[0], yb, b[1], a[0], ya, a[1]);
    raw.n.push(na[0], 0, na[1], nb[0], 0, nb[1], nb[0], 0, nb[1], na[0], 0, na[1]);
    raw.g.push(way * run, y0 + up, way * (run + l), y0 + up, way * (run + l), yb + up, way * run, ya + up);
    if (way > 0) raw.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else raw.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
    run += l;
  }
  k.emit(raw, wall);
  if (!roof) return;
  const r = { p: [], n: [], g: [], i: [] };
  for (const [x, z] of foot) {
    const y = top(x, z),
      e = 0.01,
      gx = (top(x + e, z) - y) / e,
      gz = (top(x, z + e) - y) / e,
      l = Math.hypot(gx, 1, gz);
    r.p.push(x, y, z);
    r.n.push(-gx / l, 1 / l, -gz / l);
    r.g.push(x, z);
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(
    foot.map(([x, z]) => new Vector2(x, z)),
    [],
  )) {
    const up = (foot[b][1] - foot[a][1]) * (foot[c][0] - foot[a][0]) - (foot[b][0] - foot[a][0]) * (foot[c][1] - foot[a][1]);
    if (up > 0) r.i.push(a, b, c);
    else r.i.push(a, c, b);
  }
  k.emit(r, { kind: 'concrete', color: 'concreteDark', aux: 1, ...roof });
}

/** Walls that lean, from one plan to another with as many corners: a crown, a hat. */
export function taper(k, A, y0, B, y1, o) {
  const n = A.length,
    way = areaOf(A) < 0 ? 1 : -1,
    raw = { p: [], n: [], g: [], i: [] };
  let run = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      [ax, az] = A[i],
      [bx, bz] = A[j],
      [cx, cz] = B[j],
      [dx, dz] = B[i],
      l = Math.hypot(bx - ax, bz - az),
      m = Math.hypot(cx - dx, cz - dz),
      ox = (-way * (bz - az)) / l,
      oz = (way * (bx - ax)) / l,
      back = ((ax + bx - cx - dx) / 2) * ox + ((az + bz - cz - dz) / 2) * oz, // how far the wall leans in on its way up
      h = y1 - y0,
      s = Math.hypot(back, h),
      base = raw.p.length / 3;
    raw.p.push(ax, y0, az, bx, y0, bz, cx, y1, cz, dx, y1, dz);
    for (let q = 0; q < 4; q++) raw.n.push((ox * h) / s, back / s, (oz * h) / s);
    raw.g.push(way * run, y0, way * (run + l), y0, way * (run + (l + m) / 2), y0 + s, way * (run + (l - m) / 2), y0 + s);
    if (way > 0) raw.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else raw.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
    run += l;
  }
  k.emit(raw, o);
}

/** Uprights along the walls of a plan, about `step` apart and at every corner. */
export function ribs(k, foot, y0, y1, step, [w, t], o) {
  const n = foot.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = foot[i],
      [bx, bz] = foot[(i + 1) % n],
      m = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step)),
      turn = Math.atan2(-(bz - az), bx - ax);
    for (let j = 0; j < m; j++)
      k.box(w, y1 - y0, t, {
        at: [ax + ((bx - ax) * j) / m, (y0 + y1) / 2, az + ((bz - az) * j) / m],
        rot: [0, turn, 0],
        ...o,
      });
  }
}

/** Lamps in a row: at every point a ball, or from far away a line of light. */
export function beads(k, points, r, o) {
  if (k.d === 2) for (const p of points) k.ball(r, { at: p, sub: 1, kind: 'neon', snow: 0, ...o });
  else k.tube(points, r * 0.8, { straight: true, seg: 4, kind: 'neon', snow: 0, ...o });
}

/** A pointed roof on a footprint. */
export function spire(k, foot, y0, y1, o) {
  const n = foot.length,
    way = areaOf(foot) < 0 ? 1 : -1,
    cx = foot.reduce((s, p) => s + p[0], 0) / n,
    cz = foot.reduce((s, p) => s + p[1], 0) / n,
    raw = { p: [], n: [], g: [], i: [] };
  let run = 0;
  for (let i = 0; i < n; i++) {
    const [ax, az] = foot[i],
      [bx, bz] = foot[(i + 1) % n],
      l = Math.hypot(bx - ax, bz - az),
      ox = (-way * (bz - az)) / l,
      oz = (way * (bx - ax)) / l,
      away = ((ax + bx) / 2 - cx) * ox + ((az + bz) / 2 - cz) * oz,
      h = y1 - y0,
      s = Math.hypot(away, h),
      base = raw.p.length / 3;
    raw.p.push(ax, y0, az, bx, y0, bz, cx, y1, cz);
    for (let j = 0; j < 3; j++) raw.n.push((ox * h) / s, away / s, (oz * h) / s);
    raw.g.push(way * run, 0, way * (run + l), 0, way * (run + l / 2), s);
    if (way > 0) raw.i.push(base, base + 1, base + 2);
    else raw.i.push(base, base + 2, base + 1);
    run += l;
  }
  k.emit(raw, o);
}

/** A low wall round the edge of a flat roof. */
export function parapet(k, foot, y, h, t, o) {
  const n = foot.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = foot[i],
      [bx, bz] = foot[(i + 1) % n],
      l = Math.hypot(bx - ax, bz - az);
    k.box(l + t * 0.4, h, t, {
      at: [(ax + bx) / 2, y + h / 2 - 0.002, (az + bz) / 2],
      rot: [0, Math.atan2(-(bz - az), bx - ax), 0],
      bevel: 0.002,
      ...o,
    });
  }
}

/** A hipped roof over a rectangle: long eaves, a ridge along x. */
export function hip(k, w, d, y0, h, o) {
  const x = w / 2,
    z = d / 2,
    r = Math.max(0, x - z),
    raw = { p: [], n: [], g: [], i: [] },
    face = (pts, n) => {
      const base = raw.p.length / 3,
        l = Math.hypot(...n);
      for (const p of pts) {
        raw.p.push(...p);
        raw.n.push(n[0] / l, n[1] / l, n[2] / l);
        raw.g.push(n[0] ? p[2] : p[0], (Math.hypot(h, z) * (p[1] - y0)) / h);
      }
      for (let i = 1; i < pts.length - 1; i++) raw.i.push(base, base + i, base + i + 1);
    },
    T = y0 + h;
  face([[-x, y0, z], [x, y0, z], [r, T, 0], [-r, T, 0]], [0, z, h]); // prettier-ignore
  face([[x, y0, -z], [-x, y0, -z], [-r, T, 0], [r, T, 0]], [0, z, -h]); // prettier-ignore
  face([[x, y0, z], [x, y0, -z], [r, T, 0]], [h, x - r, 0]); // prettier-ignore
  face([[-x, y0, -z], [-x, y0, z], [-r, T, 0]], [-h, x - r, 0]); // prettier-ignore
  k.emit(raw, o);
}

/** A round face that something is written on, looking along +z. */
export function dial(k, r, n, o) {
  const raw = { p: [0, 0, 0], n: [0, 0, 1], g: [0, 0], i: [], t: [0.5, 0.5] };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      x = Math.cos(a),
      y = Math.sin(a);
    raw.p.push(x * r, y * r, 0);
    raw.n.push(0, 0, 1);
    raw.g.push(x * r, y * r);
    raw.t.push(0.5 + x / 2, 0.5 + y / 2);
    raw.i.push(0, i + 1, ((i + 1) % n) + 1);
  }
  k.emit(raw, o);
}

/** The outline of a window with a round top, its foot at y = 0. */
export const arched = (w, h, n = 8) => [
  [-w / 2, 0],
  [w / 2, 0],
  ...Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI;
    return [(Math.cos(a) * w) / 2, h - w / 2 + (Math.sin(a) * w) / 2];
  }),
];
