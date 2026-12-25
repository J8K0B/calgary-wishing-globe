import { TAU, clamp } from '../../../core/random.js';

// Striped canvas, the skin of the midway: awnings, round tops, walls, bunting, pennants. Everything is a list of stripes, each a sheet of its own in its own
// colour, so an edge between two stripes stays sharp at any distance.
//
//   awning(k, { at, rot, w, run, drop, colors, n, sag, valance })      a sloping roof. Its upper edge lies at the origin along x, and it comes down toward +z
//   valance(k, { at, rot, w, h, colors, n })                           only the scalloped edge that hangs in front
//   bigTop(k, { at, r, high, n, colors, sag, valance, plain })         a round top: the eave at y = 0, the peak at y = high. plain: a small one, with a third of the triangles
//   wall(k, { at, rot, w, h, colors, n, ripple })                      upright, from the foot at y = 0
//   bunting(k, a, b, { n, sag, size, colors })                         little flags on a line from a to b
//   pennant(k, at, { rot, long, h, color })                            one long flag that streams along its own +x
//
// aux: how much the lamps under the canvas shine through it, 0 all of it .. 1 nothing (kind 'tent', core/material.js).
export const STRIPES = {
  red: ['canvas', 'crimson'], //      the classic one
  teal: ['canvas', 'turquoise'],
  gold: ['canvas', 'amber'],
  blue: ['canvas', 'riverBlue'],
  berry: ['canvas', 'wine'],
};
const { sin, cos, PI, sqrt, max, round } = Math;
/** One of three numbers, by detail. */
const by = (k, list) => list[k.d];
const cloth = (kind, aux) => ({ kind, snow: 0.3, aux, two: true, exact: true }); // a dusting only, or nobody would see the stripes: put a cap on top where there should be more

/** The hanging edge: a flap for every stripe, round below. x runs from -w/2 to w/2, the upper edge lies at y = 0. bend(x) gives the place of a point of the edge, for round tops. */
export function valance(k, o = {}) {
  const { at, rot, w = 0.5, h = 0.045, colors = STRIPES.red, n = 9, kind = 'tent', aux = 0.35, round: soft = 0.55, blow = 0.22, bend = null } = o; // prettier-ignore
  k.at(at, rot, () => {
    const s = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + i * s;
      k.sheet(
        (u, v) => {
          const x = x0 + u * s,
            y = -h * (1 - v) * (1 - soft + soft * sqrt(max(0, 1 - (2 * u - 1) ** 2)));
          return bend ? bend(x, y) : [x, y, 0];
        },
        by(k, [2, 4, 8]),
        by(k, [1, 1, 2]),
        { ...cloth(kind, aux), color: colors[i % colors.length], snow: 0, wind: (x, y) => clamp(-y / h) * blow, phase: (i * 0.13) % 1 },
      );
    }
  });
}

export function awning(k, o = {}) {
  const { at, rot, w = 0.5, run = 0.3, drop = 0.12, colors = STRIPES.red, n = 9, sag = 0.02, kind = 'tent', aux = 0.15, valance: flap = 0.045, snow } = o; // prettier-ignore
  k.at(at, rot, () => {
    const s = w / n;
    for (let i = 0; i < n; i++)
      k.sheet(
        (u, v) => {
          const x = -w / 2 + (i + u) * s,
            t = 1 - v;
          return [x, -drop * t - sag * 4 * t * (1 - t) * (0.72 + 0.28 * cos(((x / w) * 2 + 1) * TAU)), run * t];
        },
        by(k, [1, 1, 2]),
        by(k, [1, 2, 6]),
        { ...cloth(kind, aux), color: colors[i % colors.length], phase: 0.3, ...(snow == null ? null : { snow }) },
      );
    if (flap) valance(k, { at: [0, -drop, run], w, h: flap, colors, n, kind, aux: aux + 0.15 });
  });
}

export function bigTop(k, o = {}) {
  const { at, rot, r = 0.45, high = 0.3, n = 16, colors = STRIPES.red, sag = 0.34, kind = 'tent', aux = 0.1, valance: flap = 0.055, flat = 0.02, arc = TAU, plain = false } = o, // prettier-ignore
    [u1, v1, u2, v2] = [[1, 2, 2, 1], plain ? [1, 2, 2, 1] : [2, 4, 4, 1], plain ? [2, 5, 6, 1] : [4, 8, 8, 2]][k.d];
  k.at(at, rot, () => {
    for (let i = 0; i < n; i++) {
      const color = colors[i % colors.length],
        a0 = (i / n) * arc;
      k.sheet(
        (u, v) => {
          const a = a0 + (u * arc) / n,
            q = r * (1 - v) + 0.004, //                       the canvas hangs a little between its ropes, less toward the peak
            hang = 1 - flat * sin(u * PI) * (1 - v);
          return [sin(a) * q * hang, high * (v - sag * v * (1 - v)) - 0.4 * flat * r * sin(u * PI) * (1 - v), cos(a) * q * hang];
        },
        u1,
        v1,
        { ...cloth(kind, aux), color, phase: 0.6 },
      );
      if (flap)
        k.sheet(
          (u, v) => {
            const a = a0 + (u * arc) / n,
              q = r * (1 - flat * sin(u * PI)) + 0.002;
            return [
              sin(a) * q,
              -flap * (1 - v) * (0.45 + 0.55 * sqrt(max(0, 1 - (2 * u - 1) ** 2))) - 0.4 * flat * r * sin(u * PI) * v,
              cos(a) * q,
            ];
          },
          u2,
          v2,
          { ...cloth(kind, aux + 0.15), color, snow: 0, wind: (x, y) => clamp(-y / flap) * 0.18, phase: (i * 0.13) % 1 },
        );
    }
  });
}

export function wall(k, o = {}) {
  const { at, rot, w = 0.5, h = 0.4, colors = STRIPES.red, n = 8, kind = 'tent', aux = 0.3, ripple = 0.006, seed = 0 } = o,
    s = w / n;
  k.at(at, rot, () => {
    for (let i = 0; i < n; i++)
      k.sheet(
        (u, v) => {
          const x = -w / 2 + (i + u) * s;
          return [x, h * v, k.d ? ripple * sin((x / w) * n * 2.3 + seed) * (1 - v * 0.8) : 0];
        },
        by(k, [1, 1, 3]),
        by(k, [1, 1, 3]),
        { ...cloth(kind, aux), color: colors[i % colors.length], snow: 0.2, phase: 0.4 },
      );
  });
}

const FLAG = { n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], i: [0, 2, 1, 3, 4, 5] };
/** A three-cornered flag that hangs from the middle of its upper edge, seen from both sides. */
export function flag(k, at, turn, w, h, color, o = {}) {
  const p = [-w / 2, 0, 0, w / 2, 0, 0, 0, -h, 0];
  k.emit({ p: [...p, ...p], n: [...FLAG.n], g: [0, 0, w, 0, w / 2, h, 0, 0, w, 0, w / 2, h], i: [...FLAG.i] }, { at, rot: [0, turn, 0], kind: 'cloth', color, snow: 0, wind: (x, y) => (y < -h * 0.5 ? 0.3 : 0.03), ...o }); // prettier-ignore
}

export function bunting(k, a, b, o = {}) {
  const { n = 9, sag = 0.04, size = 0.045, colors = ['signal', 'canvas', 'turquoise', 'amber'], line = 'canvasDark', bow = 0 } = o,
    turn = Math.atan2(-(b[2] - a[2]), b[0] - a[0]),
    N = k.d ? n : max(2, round(n * 0.6)),
    on = (t) => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
      a[2] + (b[2] - a[2]) * t + bow * 4 * t * (1 - t),
    ];
  if (k.d) k.tube(Array.from({ length: 9 }, (_, i) => on(i / 8)), 0.0016, { straight: true, seg: by(k, [3, 5.5, 5]), kind: 'cloth', color: line, snow: 0, caps: false }); // prettier-ignore
  for (let i = 0; i < N; i++) flag(k, on((i + 0.5) / N), turn, size * (k.d ? 1 : 1.35), size * (k.d ? 1.25 : 1.6), colors[i % colors.length], { phase: (i * 0.29) % 1 }); // prettier-ignore
}

export function pennant(k, at, o = {}) {
  const { rot, long = 0.16, h = 0.06, color = 'signal', tail = 0.12 } = o;
  k.at(at, rot, () => {
    k.sheet(
      (u, v) => [u * long, (v - 0.5) * h * (1 - (1 - tail) * u), k.d ? 0.012 * sin(u * 7) * u : 0],
      by(k, [1, 3, 10]),
      by(k, [1, 1, 3]),
      { kind: 'cloth', color, two: true, exact: true, snow: 0, wind: (x) => clamp(x / long) * 0.7, phase: 0.2 },
    );
  });
}
