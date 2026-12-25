import { BufferGeometry, BufferAttribute } from 'three';
import { TAU, DEG } from '../../../core/random.js';

// The base as it comes off the lathe, from the glass down to the desk and round to the underside. Radius of the glass 10, its rim at y = -3.75.
// A strip is a run of [radius, y] points in one substance; normals are soft inside a strip and break where strips meet. Each begins at the very
// point where the one before it ends: a gap of a hair's breadth lets the light behind it through as a row of dots.
//
//   brass collar that grips the glass, and round it a brass rope
//   round shoulder                       walnut
//   a broad belt, leaning back a little  saddle leather; its cut edges are waxed round
//   a bead, an ogee, the foot            walnut, open in three places. The openings have the line of the roof under the glass: high at both ends, low in the middle
export const BRASS = 0,
  WOOD = 1,
  SKIN = 2,
  EDGE = 3,
  INSIDE = 4,
  ROPE = 5;

const arc = (cx, cy, rx, ry, a0, a1, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
const bez = (a, b, c, d, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      s = 1 - t;
    return [0, 1].map((k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]);
  });

export const BODY_TOP = -4.7,
  BODY_LOW = -6.9;
const BODY_CURVE = bez([10.3, BODY_TOP], [10.4, -5.3], [10.47, -6.15], [10.52, BODY_LOW], 7);
/** Radius of the belt at height y, and its slope dr/dy there. */
export function bodyAt(y) {
  const c = BODY_CURVE;
  let i = 0;
  while (i < c.length - 2 && c[i + 1][1] > y) i++;
  const [a, b] = [c[i], c[i + 1]],
    t = (y - a[1]) / (b[1] - a[1]);
  return { r: a[0] + (b[0] - a[0]) * t, slope: (b[0] - a[0]) / (b[1] - a[1]) };
}
/** Length along the belt from its lower edge up to height y: the "up" of what is carved there. */
export function bodyS(y) {
  let s = 0;
  const c = BODY_CURVE;
  for (let i = c.length - 1; i > 0; i--) {
    const a = c[i],
      b = c[i - 1],
      l = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (y <= b[1]) return s + (l * (y - a[1])) / (b[1] - a[1]);
    s += l;
  }
  return s;
}
export const BODY_LEN = bodyS(BODY_TOP);
/** World height of a point s up the belt. */
export function heightAt(s) {
  let a = BODY_LOW,
    b = BODY_TOP;
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (bodyS(m) < s) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

// wear: how far hands and cloths have rubbed; ao: how closed in a place is
const near = (t, at, w) => Math.max(0, 1 - Math.abs(t - at) / w);
const STRIPS = [
  {
    kind: BRASS,
    p: [...arc(9.37, -3.785, 0.115, 0.115, 190, 0, 7), [9.485, -3.895], ...arc(9.535, -3.905, 0.05, 0.05, 180, 270, 3), [9.704, -3.965]],
    ao: (t) => (t < 0.12 ? 0.35 + t * 5 : 1 - near(t, 0.72, 0.14) * 0.5 - near(t, 1, 0.12) * 0.7),
  },
  { kind: ROPE, p: arc(9.8, -4.045, 0.125, 0.125, 140, -90, 10), ao: (t) => 1 - near(t, 0, 0.2) * 0.6 - near(t, 1, 0.35) * 0.85 },
  {
    kind: WOOD,
    p: [[9.8, -4.17], [9.79, -4.187], [9.805, -4.2], [9.86, -4.202], ...arc(9.98, -4.475, 0.4, 0.273, 90, -24, 11), [10.32, -4.612], [10.23, -4.63], [10.168, -4.645]], // prettier-ignore
    wear: (t) => near(t, 0.55, 0.22) * 0.6,
    ao: (t) => 1 - near(t, 0, 0.16) * 0.85 - near(t, 1, 0.2) * 0.9,
  },
  { kind: EDGE, p: [[10.168, -4.645], ...arc(10.222, -4.7, 0.078, 0.05, 125, 0, 5)], ao: (t) => 0.25 + 0.75 * t },
  { kind: SKIN, p: BODY_CURVE },
  { kind: EDGE, p: arc(10.442, BODY_LOW, 0.078, 0.05, 0, -90, 5), ao: (t) => 1 - 0.8 * t },
  {
    kind: WOOD,
    p: [[10.442, -6.95], [10.46, -6.966], ...arc(10.6, -7.045, 0.085, 0.07, 108, -84, 8), [10.625, -7.128], ...bez([10.645, -7.142], [10.72, -7.31], [11.1, -7.235], [11.14, -7.42], 9)], // prettier-ignore
    wear: (t) => near(t, 0.2, 0.14) * 0.7 + near(t, 1, 0.2) * 0.8,
    ao: (t) => 1 - near(t, 0, 0.1) * 0.8 - near(t, 0.38, 0.09) * 0.45,
  },
];

// ---- the foot -------------------------------------------------------------------------------
const FOOT_TOP = -7.42,
  FLOOR = -8.095,
  WALL = 0.36,
  HALF = 27.5 * DEG;
const footR = (y) => {
  const t = Math.max(0, (FOOT_TOP - y) / (FOOT_TOP - FLOOR));
  return 11.14 - 0.2 * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.5) ** 1.5 + 0.1 * Math.max(0, t - 0.68) ** 2 * 9;
};
const TIP = 0.84;
/** Upper edge of an opening, x 0 middle .. 1 end: the saddle of the roof between two round ends. */
function saddle(x) {
  if (x >= 1) return 0;
  if (x > TIP) return Math.sqrt(1 - ((x - TIP) / (1 - TIP)) ** 2);
  return 0.52 + 0.48 * Math.sin((x / TIP) ** 1.8 * Math.PI * 0.5);
}
const RISE = 0.47;

function grid(out, cols, rows, at) {
  // at(i, j) -> { p, n, uv: [theta, s], a: [kind, wear, ao, edge] }
  const base = out.p.length / 3;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = at(i, j);
      out.p.push(...v.p);
      out.n.push(...v.n);
      out.u.push(...v.uv);
      out.a.push(...v.a);
    }
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = base + j * cols + i,
        b = a + 1,
        c = a + cols,
        d = c + 1;
      out.i.push(a, c, b, b, c, d);
    }
}

/** The whole body as one geometry: position, normal, uv (angle, length along the profile), aPart (substance, wear, openness, distance to the edge of an opening). */
export function buildBase(SEG = 124) {
  const out = { p: [], n: [], u: [], a: [], i: [] };
  for (const { kind, p, wear = () => 0, ao = () => 1 } of STRIPS) {
    const n = p.map((q, i) => {
      const a = p[Math.max(0, i - 1)],
        b = p[Math.min(p.length - 1, i + 1)];
      const dr = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dr, dy) || 1;
      return [-dy / l, dr / l];
    });
    const len = [0];
    for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const L = len[len.length - 1];
    grid(out, SEG + 1, p.length, (i, j) => {
      const th = -Math.PI + (i / SEG) * TAU,
        s = Math.sin(th),
        c = Math.cos(th),
        t = len[j] / L;
      return {
        p: [p[j][0] * s, p[j][1], p[j][0] * c],
        n: [n[j][0] * s, n[j][1], n[j][0] * c],
        uv: [th, kind === SKIN ? bodyS(p[j][1]) : len[j]],
        a: [kind, wear(t), ao(t), 9],
      };
    });
  }
  // columns of the foot, closer together where the outline turns
  const xs = [
    ...Array.from({ length: 11 }, (_, i) => (i / 11) * TIP),
    ...Array.from({ length: 9 }, (_, i) => TIP + (1 - TIP) * Math.sin((i / 9) * Math.PI * 0.5)),
    0.9995,
    1.002,
    1.015,
    1.05,
    1.17,
  ];
  const half = [
    ...xs
      .slice(1)
      .reverse()
      .map((x) => -x),
    ...xs,
  ];
  const cols = [];
  for (let k = 0; k < 3; k++) {
    const mid = (k - 1) * (TAU / 3);
    for (const x of half) cols.push([mid + x * HALF, RISE * saddle(Math.abs(x))]);
    const from = mid + 1.17 * HALF,
      to = mid + TAU / 3 - 1.17 * HALF;
    for (let i = 1; i < 17; i++) cols.push([from + ((to - from) * i) / 17, 0]);
  }
  cols.push([cols[0][0] + TAU, cols[0][1]]);
  const edge = cols.map(([a, h]) => [a * 11, FLOOR + h]);
  const far = (x, y) => {
    let m = 9;
    for (let i = 0; i < edge.length - 1; i++) {
      const [ax, ay] = edge[i],
        [bx, by] = edge[i + 1];
      if (Math.min(Math.abs(ax - x), Math.abs(bx - x)) > 1) continue;
      const dx = bx - ax,
        dy = by - ay,
        t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      m = Math.min(m, Math.hypot(x - ax - dx * t, y - ay - dy * t));
    }
    return m;
  };
  // out of the wood, into the opening
  const into = edge.map((e, i) => {
    const a = edge[Math.max(0, i - 1)],
      b = edge[Math.min(edge.length - 1, i + 1)];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    return [dy / l, -dx / l];
  });
  const V = [0, 0.3, 0.55, 0.75, 0.88, 0.96, 1],
    C = cols.length;
  const on = (th, r, y) => [Math.sin(th) * r, y, Math.cos(th) * r];
  grid(out, C, V.length, (i, j) => {
    const [th, h] = cols[i],
      y = FOOT_TOP + (FLOOR + h + 0.02 - FOOT_TOP) * V[j],
      e = 0.01,
      sl = (footR(y + e) - footR(y - e)) / (2 * e),
      l = Math.hypot(1, sl);
    const d = far(th * 11, y);
    return {
      p: on(th, footR(y), y),
      n: [Math.sin(th) / l, -sl / l, Math.cos(th) / l],
      uv: [th, y - FOOT_TOP],
      a: [WOOD, 0.75 * Math.max(0, 1 - d * 14), 1, d],
    };
  });
  // the rounded lip and the thickness of the wood
  const LIP = [
    [0, 0.02, 1],
    [0.014, 0.006, 0.7],
    [0.034, 0, 0],
    [WALL, 0, 0],
  ];
  grid(out, C, LIP.length, (i, j) => {
    const [th, h] = cols[i],
      [back, up, face] = LIP[j],
      y = FLOOR + h + up,
      [nx, ny] = into[i],
      k = Math.sqrt(1 - face * face),
      s = Math.sin(th),
      c = Math.cos(th);
    return {
      p: on(th, footR(FLOOR + h + 0.02) - back, y),
      n: [s * face + c * nx * k, ny * k, c * face - s * nx * k],
      uv: [th, j * 0.1],
      a: [j < 3 ? WOOD : INSIDE, j < 3 ? 0.9 : 0, j < 3 ? 1 : 0.4, 0],
    };
  });
  grid(out, C, 2, (i, j) => {
    const [th, h] = cols[i];
    return {
      p: on(th, footR(FLOOR + h + 0.02) - WALL, j ? FOOT_TOP : FLOOR + h),
      n: [-Math.sin(th), 0, -Math.cos(th)],
      uv: [th, j],
      a: [INSIDE, 0, j ? 0.25 : 0.5, 9],
    };
  });
  // Closed from below with a plain board, a hair above the finer one (under.js). That one is made ready late, and whoever tips the globe
  // before then would look straight through it at the wall. Few and wide triangles: splinters would get wrong depths, and the lens blurs whatever is near them.
  const mid = out.p.length / 3,
    N = 24;
  for (let i = 0; i <= N; i++) {
    out.p.push(...on((i / N) * TAU, i ? 10.95 : 0, FOOT_TOP));
    out.n.push(0, -1, 0);
    out.u.push(0, 0);
    out.a.push(WOOD, 1, i ? 0.4 : 1, 9);
    if (i) out.i.push(mid, mid + (i % N) + 1, mid + i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(out.p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(out.n), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(out.u), 2));
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(out.a), 4));
  g.setIndex(out.i);
  g.name = 'base';
  return g;
}
