// What a shell holds. Every shape is a list of stars, and a star is where it wants to be when it has stopped flying, seen from the middle of the burst:
//
//   { p: [x, y, z], c: 0 | 1, life, late }      p in units of the burst's radius, c: the first or the second colour of the shell, late: seconds after the burst
//
// Round shells are thrown into all directions. A picture is drawn on a plane, x to the right and y up, and turned to whoever is looking.
import { TAU, rng } from '../../../core/random.js';
import { DOME, saddleAt } from '../../../core/layout.js';

const { sin, cos, sqrt, PI, hypot, floor, max } = Math;
export const STARS = 128; // a shell has room for so many

/** n directions, evenly over a ball. */
const ball = (n, turn = 0) =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n,
      r = sqrt(1 - y * y),
      a = i * 2.39996 + turn;
    return [cos(a) * r, y, sin(a) * r];
  });
/** n places along a line of points, evenly. */
function along(points, n, closed = false) {
  const p = closed ? [...points, points[0]] : points,
    run = [0];
  for (let i = 1; i < p.length; i++)
    run.push(run[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], (p[i][2] ?? 0) - (p[i - 1][2] ?? 0)));
  const L = run.at(-1),
    out = [];
  for (let k = 0, i = 0; k < n; k++) {
    const s = (k / (closed ? n : n - 1)) * L;
    while (i < p.length - 2 && run[i + 1] < s) i++;
    const u = (s - run[i]) / (run[i + 1] - run[i]);
    out.push([0, 1, 2].map((j) => (p[i][j] ?? 0) + ((p[i + 1][j] ?? 0) - (p[i][j] ?? 0)) * u));
  }
  return out;
}
const arc = (x, y, rx, ry, a0, a1, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [x + cos(a) * rx, y + sin(a) * ry, 0];
  });
/** Digits as one pen would write them, each in a box from -0.5 to 0.5 across and -1 to 1 up. */
const DIGITS = {
  0: [arc(0, 0, 0.5, 0.95, PI / 2, PI / 2 + TAU)],
  1: [
    [
      [-0.28, 0.55],
      [0.08, 0.95],
      [0.08, -0.95],
    ],
  ],
  2: [[...arc(0, 0.45, 0.48, 0.5, PI * 0.92, -PI * 0.2, 16), [-0.48, -0.95], [0.5, -0.95]]],
  3: [[...arc(-0.02, 0.47, 0.44, 0.48, PI * 0.8, -PI * 0.5, 14), ...arc(-0.02, -0.47, 0.5, 0.48, PI * 0.5, -PI * 0.82, 16)]],
  4: [
    [
      [0.22, -0.95],
      [0.22, 0.95],
      [-0.5, -0.32],
      [0.5, -0.32],
    ],
  ],
  5: [[[0.42, 0.95], [-0.34, 0.95], [-0.42, 0.1], ...arc(-0.04, -0.34, 0.5, 0.6, PI * 0.62, -PI * 0.8, 16)]],
  6: [[[0.3, 0.95], ...arc(0, -0.4, 0.48, 0.55, PI * 0.78, PI * 0.78 + TAU, 22)]],
  7: [
    [
      [-0.48, 0.95],
      [0.5, 0.95],
      [-0.12, -0.95],
    ],
  ],
  8: [arc(0, 0.46, 0.4, 0.46, -PI / 2, TAU - PI / 2), arc(0, -0.48, 0.48, 0.48, PI / 2, TAU + PI / 2)],
  9: [[[-0.3, -0.95], ...arc(0, 0.4, 0.48, 0.55, -PI * 0.22, -PI * 0.22 + TAU, 22)]],
};
function number(text) {
  const signs = [...text].filter((c) => DIGITS[c]),
    n = signs.length,
    W = 1.42,
    size = 1 / max(1.05, (n * W) / 2.1),
    each = floor((n < 3 ? 88 : 116) / n);
  return signs.flatMap((c, i) => {
    const lines = DIGITS[c],
      len = lines.map((l) => along(l, 2).length && l.reduce((s, q, j) => (j ? s + hypot(q[0] - l[j - 1][0], q[1] - l[j - 1][1]) : 0), 0)),
      all = len.reduce((a, b) => a + b, 0);
    return lines.flatMap((l, j) => {
      const closed = hypot(l[0][0] - l.at(-1)[0], l[0][1] - l.at(-1)[1]) < 0.01;
      return along(closed ? l.slice(0, -1) : l, Math.max(4, Math.round((each * len[j]) / all)), closed).map(([x, y]) => ({
        p: [(x + (i - (n - 1) / 2) * W) * size, y * size, 0],
        c: i % 2,
        life: 1,
      }));
    });
  });
}

const flat = { flat: true, drag: 3.3, fall: 0.1, life: 2.7, trail: 0.09 };
/** drag: how soon the stars are stopped. fall: how fast they sink in the end. life: seconds. trail: seconds of light behind each star. */
export const SHAPES = {
  chrysanthemum: {
    drag: 1.7,
    fall: 0.34,
    life: 2.5,
    trail: 0.46,
    stars(seed) {
      const r = rng(`chrysanthemum:${seed}`);
      return [
        ...ball(92, r() * TAU).map((d) => ({ p: d.map((v) => v * (0.95 + 0.08 * r())), c: 0, life: 0.86 + 0.2 * r() })),
        ...ball(34, r() * TAU).map((d) => ({ p: d.map((v) => v * (0.46 + 0.07 * r())), c: 1, life: 0.72 + 0.2 * r() })),
      ];
    },
  },
  willow: {
    drag: 1.15,
    fall: 0.62,
    life: 4.6,
    trail: 1.15,
    glitter: 0.6,
    stars(seed) {
      const r = rng(`willow:${seed}`);
      return ball(84, r() * TAU).map(([x, y, z]) => ({
        p: [x * (0.8 + 0.14 * r()), (y * 0.72 + 0.34) * (0.86 + 0.12 * r()), z * (0.8 + 0.14 * r())],
        c: r() < 0.8 ? 0 : 1,
        life: 0.72 + 0.32 * r(),
      }));
    },
  },
  /** Hung with the open side up, or the luck runs out. */
  horseshoe: {
    ...flat,
    stars() {
      const A = PI * 0.33, // how far round the arms reach
        shoe = (rx, ry) => arc(0, -0.08, rx, ry, PI + A, -A, 30).map(([x, y]) => [x, -y]),
        outer = shoe(0.84, 0.98),
        inner = shoe(0.5, 0.62);
      return [
        ...along(outer, 52).map((p) => ({ p, c: 0, life: 1 })),
        ...along(inner, 34).map((p) => ({ p, c: 0, life: 0.97 })),
        ...[0, -1].flatMap((i) =>
          along([outer.at(i), inner.at(i)], 5)
            .slice(1, -1)
            .map((p) => ({ p, c: 0, life: 1 })),
        ),
        ...along(shoe(0.67, 0.8), 10)
          .slice(1, -1)
          .map((p) => ({ p, c: 1, life: 1.12 })), // the nails
      ];
    },
  },
  star: {
    ...flat,
    stars() {
      const tip = (i, r) => [sin((i / 10) * TAU) * r, cos((i / 10) * TAU) * r],
        line = Array.from({ length: 10 }, (_, i) => tip(i, i % 2 ? 0.44 : 0.98));
      return [
        ...along(line, 80, true).map((p) => ({ p, c: 0, life: 1 })),
        // a sheriff's star has a ball on every tip
        ...Array.from({ length: 5 }, (_, i) => arc(...tip(i * 2, 1.06), 0.075, 0.075, 0, TAU * 0.8, 4)).flat().map((p) => ({ p, c: 1, life: 1.1 })), // prettier-ignore
        ...along(arc(0, 0, 0.2, 0.2, 0, TAU * 0.96, 12), 12).map((p) => ({ p, c: 1, life: 1.05 })),
      ];
    },
  },
  /** The line everybody knows: the ring of the Dome, high at both ends and low in the middle, with three cables hanging in it. */
  saddle: {
    ...flat,
    solid: true, // it has depth, but it is turned to the eye like a picture
    life: 3.3,
    stars() {
      const k = 1 / DOME.r,
        up = (x, z) => (saddleAt(DOME.x + x * DOME.r, DOME.z + z * DOME.r) - DOME.mid) * k * 1.25,
        rim = Array.from({ length: 72 }, (_, i) => {
          const a = (i / 72) * TAU,
            x = sin(a),
            z = cos(a);
          return [x, up(x, z), z * 0.62];
        }),
        cable = (z) => Array.from({ length: 13 }, (_, i) => { const x = (i / 6 - 1) * sqrt(1 - z * z) * 0.94; return [x, up(x, z), z * 0.62]; }); // prettier-ignore
      return [
        ...along(rim, 78, true).map((p) => ({ p, c: 0, life: 1 })),
        ...[-0.5, 0, 0.5].flatMap((z) => along(cable(z), 14)).map((p) => ({ p, c: 1, life: 0.86, late: 0.25 })),
      ];
    },
  },
};
/** The stars of a shell, and how they fly. A shape made of digits is written in the sky: '88', '2027'. */
export function shell(shape, seed) {
  if (/^\d{1,5}$/.test(String(shape))) return { ...flat, life: 3.1, list: number(String(shape)).slice(0, STARS) };
  const S = SHAPES[shape] ?? SHAPES.chrysanthemum;
  return { ...S, list: S.stars(seed).slice(0, STARS) };
}
