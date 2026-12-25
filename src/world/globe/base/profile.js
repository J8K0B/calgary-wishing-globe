import { BufferGeometry, BufferAttribute } from 'three';
import { TAU, DEG } from '../../../core/random.js';

// The turned wooden base, from the glass down to the desk and round to the underside. Radius of the glass 10, rim at y = -3.75.
// A strip is a run of [radius, y] points in one substance; normals are soft inside a strip and break where strips meet. Each begins at the very
// point where the one before it ends: a gap of a hair's breadth lets the light behind it through as a row of dots.
//
//   gilt collar, two steps, gripping the glass      vermilion shows inside every step
//   round shoulder                                  black
//   gently hollow body                              black, the maki-e lives here
//   narrow vermilion band
//   foot: an ogee, then a wall with three low kozama (格狭間), the cloud-shaped openings of temple furniture
export const GILT = 0,
  BLACK = 1,
  RED = 2,
  BODY = 3,
  INSIDE = 4,
  LID = 5;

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

export const BODY_TOP = -4.86,
  BODY_LOW = -6.86;
const BODY_CURVE = bez([10.3, BODY_TOP], [9.98, -5.25], [9.95, -6.15], [10.62, BODY_LOW], 13);
/** Outer radius of the hollow body at height y, and the outward slope dr/dy there. */
export function bodyAt(y) {
  const c = BODY_CURVE;
  let i = 0;
  while (i < c.length - 2 && c[i + 1][1] > y) i++;
  const [a, b] = [c[i], c[i + 1]],
    t = (y - a[1]) / (b[1] - a[1]);
  return { r: a[0] + (b[0] - a[0]) * t, slope: (b[0] - a[0]) / (b[1] - a[1]) };
}
/** Length along the hollow body from its lower edge up to height y: the "up" of the maki-e. */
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

// wear: how thin the black has been rubbed; ao: how closed in a place is
const STRIPS = [
  {
    kind: GILT,
    p: [
      ...arc(9.37, -3.785, 0.115, 0.115, 190, 0, 7),
      [9.485, -3.9],
      ...arc(9.535, -3.905, 0.05, 0.05, 180, 270, 3),
      [9.79, -3.968],
      ...arc(9.79, -4.046, 0.082, 0.078, 90, -90, 6),
    ],
    ao: (t) => (t < 0.12 ? 0.35 + t * 5 : t > 0.42 && t < 0.56 ? 0.62 : t > 0.95 ? 0.08 : t > 0.9 ? 0.6 : 1),
  },
  // the floor of the groove is a fifth of a pixel high from the desk: in the dark it does not glitter
  {
    kind: RED,
    p: [
      [9.79, -4.124],
      [9.735, -4.126],
      [9.735, -4.205],
      [9.77, -4.21],
    ],
    ao: (t) => (t < 0.7 ? 0.42 : t < 0.9 ? 0.1 : 0),
  },
  // and so does the inner edge of the lip beside it
  {
    kind: BLACK,
    p: [[9.77, -4.21], ...arc(9.99, -4.49, 0.43, 0.283, 90, -38, 11)],
    wear: (t) => Math.max(0, 1 - Math.abs(t - 0.42) * 4.5) * 0.55,
    ao: (t) => (t < 0.1 ? 0.08 + t * 9 : 1 - Math.max(0, t - 0.82) * 2.2),
  },
  {
    kind: RED,
    p: [
      [10.3, -4.666],
      [10.19, -4.685],
      [10.19, -4.79],
      [10.22, -4.8],
    ],
    ao: (t) => (t < 0.8 ? 0.4 : t < 0.95 ? 0.1 : 0),
  },
  {
    kind: BODY,
    p: [[10.22, -4.8], [10.285, -4.808], ...BODY_CURVE.map(([r, y], i) => [r + (i === 0 ? 0.012 : 0), y])],
    wear: (t) => (t < 0.05 ? 0.8 : t > 0.985 ? 0.75 : 0),
    ao: (t) => (t < 0.03 ? 0.7 : 1),
  },
  { kind: BLACK, p: [[10.62, -6.86], ...arc(10.635, -6.925, 0.075, 0.063, 80, -90, 5)], wear: () => 0.7, ao: () => 1 },
  {
    kind: RED,
    p: [
      [10.635, -6.988],
      [10.592, -6.994],
      [10.592, -7.108],
      [10.63, -7.112],
    ],
    ao: () => 0.72,
  },
  {
    kind: BLACK,
    p: [
      [10.63, -7.112],
      ...arc(10.72, -7.16, 0.05, 0.046, 90, 10, 3),
      ...bez([10.8, -7.2], [10.83, -7.31], [11.13, -7.26], [11.14, -7.42], 8),
    ],
    wear: (t) => (t < 0.2 ? 0.75 : t > 0.8 ? (t - 0.8) * 3.4 : 0),
    ao: (t) => (t > 0.25 && t < 0.6 ? 0.8 : 1),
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
/** Outline of a kozama, x 0 middle .. 1 end: a pointed crown, then two lobes stepping down to the floor. */
function cloud(x) {
  const e = (c, w, h) => h * Math.sqrt(Math.max(0, 1 - ((x - c) / w) ** 2));
  if (x >= 1) return 0;
  if (x >= 0.6) return e(0.8, x > 0.8 ? 0.2 : 0.26, 0.56);
  if (x >= 0.26) return e(0.44, x > 0.44 ? 0.1788 : 0.3, 0.8);
  return 0.64 + 0.36 * (1 - x / 0.26) ** 2.1;
}
const RISE = 0.58;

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

/** The whole lacquered body as one geometry: position, normal, uv (angle, length along the profile), aPart (substance, wear, openness, distance to the edge of an opening). */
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
        uv: [th, kind === BODY ? bodyS(p[j][1]) : len[j]],
        a: [kind, wear(t), ao(t), 9],
      };
    });
  }
  // Columns of the foot, so spaced that the outline turns by the same few degrees at every one: even steps of angle round each lobe.
  const lobe = (c, wl, wr, from, to, n) =>
    Array.from({ length: n }, (_, i) => {
      const a = from + ((to - from) * (i + 1)) / n,
        k = Math.cos(a * DEG);
      return c + k * (k < 0 ? wl : wr);
    });
  const xs = [
    0,
    0.018,
    0.045,
    0.08,
    0.12,
    0.16,
    0.2,
    0.232,
    0.259,
    0.261,
    ...lobe(0.44, 0.3, 0.1788, 126, 90, 4),
    ...lobe(0.44, 0.3, 0.1788, 90, 28, 7),
    0.599,
    0.601,
    ...lobe(0.8, 0.26, 0.2, 139, 90, 5),
    ...lobe(0.8, 0.26, 0.2, 90, 9, 9),
    0.9995,
    1.001,
    1.012,
    1.04,
    1.1,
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
    for (const x of half) cols.push([mid + x * HALF, RISE * cloud(Math.abs(x))]);
    const from = mid + 1.17 * HALF,
      to = mid + TAU / 3 - 1.17 * HALF;
    for (let i = 1; i < 17; i++) cols.push([from + ((to - from) * i) / 17, 0]);
  }
  cols.push([cols[0][0] + TAU, cols[0][1]]);
  const edge = cols.map(([a, h]) => [a * 11, FLOOR + h]);
  const near = (x, y) => {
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
    const d = near(th * 11, y);
    return {
      p: on(th, footR(y), y),
      n: [Math.sin(th) / l, -sl / l, Math.cos(th) / l],
      uv: [th, y - FOOT_TOP],
      a: [BLACK, 0.62 * Math.max(0, 1 - d * 14), 1, d],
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
      a: [j < 3 ? BLACK : RED, j < 3 ? 0.9 : 0, j < 3 ? 1 : 0.4, 0],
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
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(out.p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(out.n), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(out.u), 2));
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(out.a), 4));
  g.setIndex(out.i);
  g.name = 'base';
  return g;
}
