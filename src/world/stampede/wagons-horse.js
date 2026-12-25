import { TAU, clamp, lerp, noise3, smoothstep } from '../../core/random.js';

// The horses that run: twelve before the wagons, three under the outriders, and the bronc of the infield (rodeo.js). Lean, long in the leg, deep in the chest,
// 0.38 high at the withers, the nose toward +z. The one at the hitching rail is a different animal (creatures/beasts/horse.js) and never hurries.
//
//   horse(k, B, { coat, gear, color, trim })     B: name of a joint -> number of its bone. gear: 'harness' | 'saddle' | 'bronc' | null
//   gallop(b, t, { k, g, turn, seed })           t: strides. k: 0 stands .. 1 runs. g: 1 trots. turn: how far it bends to its left, in radians
//                                                b: the joints of BONES at rest (creatures/lib/crowd.js, Joints)
//   buck(b, u, { k })                            u: jumps. The forehand goes up, then the hind legs fly out behind
//   FALLS                                        when in a stride which hoof comes down, for the snow
//
// The legs are written down as the directions of their bones in the world, moment by moment as in Muybridge's plates, so a planted hoof stays planted whatever the back does.
const { sin, cos, max, min, abs, atan2, hypot, floor, PI } = Math;

export const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.32, -0.1]],
  chest: ['hips', [0, 0.315, 0.0]],
  neck: ['chest', [0, 0.35, 0.13]],
  head: ['neck', [0, 0.488, 0.224]],
  tail: ['hips', [0, 0.362, -0.196]],
  tail2: ['tail', [0, 0.27, -0.236]],
};
const FORE = [
    [0.285, 0.11],
    [0.148, 0.114],
    [0.052, 0.108],
    [0.0, 0.126],
  ], // prettier-ignore      elbow, knee, fetlock, toe: [y, z]
  HIND = [
    [0.325, -0.122],
    [0.245, -0.1],
    [0.163, -0.167],
    [0.053, -0.156],
    [0.0, -0.14],
  ]; // prettier-ignore      hip, stifle, hock, fetlock, toe
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  // prettier-ignore
  BONES[`fore${c}`] = ['chest', [s * 0.043, ...FORE[0]]];
  BONES[`knee${c}`] = [`fore${c}`, [s * 0.042, ...FORE[1]]];
  BONES[`pas${c}`] = [`knee${c}`, [s * 0.041, ...FORE[2]]];
  BONES[`hind${c}`] = ['hips', [s * 0.044, ...HIND[0]]];
  BONES[`gask${c}`] = [`hind${c}`, [s * 0.05, ...HIND[1]]];
  BONES[`hock${c}`] = [`gask${c}`, [s * 0.046, ...HIND[2]]];
  BONES[`heel${c}`] = [`hock${c}`, [s * 0.046, ...HIND[3]]];
}
/** Where a rider sits, and where the traces begin. */
export const SEAT = [0, 0.392, 0.0],
  BIT = [0.019, 0.416, 0.3],
  TRACE = [0.062, 0.29, 0.1];

/** The four hooves, in the order of FALLS: the bone, and where on it the snow is touched. */
export const HOOF = [['heelL', [0.046, 0, -0.14]], ['heelR', [-0.046, 0, -0.14]], ['pasL', [0.041, 0, 0.126]], ['pasR', [-0.041, 0, 0.126]]]; // prettier-ignore

export const COATS = {
  grey: { coat: 'canvasDark', legs: 'steel', hair: 'silver', nose: 'slate', dark: 0.1 },
  gold: { coat: 'amber', legs: 'canvasDark', hair: 'canvas', nose: 'leatherDark', blaze: 'felt', dark: 0.42 },
  bay: { coat: 'leather', legs: 'ink', hair: 'ink', nose: 'leatherDark', blaze: 'felt', dark: 0.18 },
  black: { coat: 'leatherDark', legs: 'ink', hair: 'ink', nose: 'ink', blaze: 'felt', socks: 'felt', dark: 0.2 },
  dun: { coat: 'strawDark', legs: 'leatherDark', hair: 'leatherDark', nose: 'leatherDark', dark: 0.25 },
};

/** The designs that run with the wagons: four in harness and one under a saddle for each team. */
export const STABLE = {
  'wagons:chinook': { coat: 'grey', gear: 'harness', color: 'turquoise', trim: 'canvas', seed: 1 },
  'wagons:flapjack': { coat: 'bay', gear: 'harness', color: 'amber', trim: 'riverBlue', seed: 2 },
  'wagons:supper': { coat: 'black', gear: 'harness', color: 'pineLight', trim: 'canvas', seed: 3 },
  'wagons:chinook-rider': { coat: 'dun', gear: 'saddle', color: 'turquoise', trim: 'canvas', seed: 4 },
  'wagons:flapjack-rider': { coat: 'gold', gear: 'saddle', color: 'riverBlue', trim: 'amber', seed: 5 },
  'wagons:supper-rider': { coat: 'bay', gear: 'saddle', color: 'pineLight', trim: 'canvas', seed: 6 },
};
const NUMBER = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i]));
/** One of the stable, its bones numbered in the order of BONES. */
export const stabled = (k, id) => horse(k, NUMBER, STABLE[id]);

/** A smooth line through rows of numbers, v from 0 to 1. */
function through(rows, v, out) {
  const n = rows.length - 1,
    q = clamp(v) * n,
    i = min(n - 1, floor(q)),
    f = q - i,
    a = rows[max(0, i - 1)],
    b = rows[i],
    c = rows[i + 1],
    d = rows[min(n, i + 2)];
  for (let j = 0; j < b.length; j++)
    out[j] = b[j] + 0.5 * f * (c[j] - a[j] + f * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + f * (3 * (b[j] - c[j]) + d[j] - a[j])));
  return out;
}
/** A body along a line in the plane y, z. rows: [y, z, half as wide, half as high (across the line), x]. */
function loft(k, rows, [seg, steps], o) {
  const { bulge, ...more } = o,
    p = [],
    q = [];
  k.sheet(
    (u, v) => {
      const a = (1 - u) * TAU,
        s = sin(a),
        c = cos(a);
      through(rows, v, p);
      through(rows, min(1, v + 0.01), q);
      let ty = q[0] - p[0],
        tz = q[1] - p[1];
      if (v > 0.99) {
        through(rows, v - 0.01, q);
        ty = p[0] - q[0];
        tz = p[1] - q[1];
      }
      const l = hypot(ty, tz) || 1,
        x = (p[4] ?? 0) + s * max(0, p[2]),
        up = c * max(0, p[3]) + (bulge ? bulge(s, c, p) : 0);
      return [x, p[0] + (up * tz) / l, p[1] - (up * ty) / l];
    },
    seg,
    steps,
    { kind: 'fur', rough: 0.55, snow: 0, exact: true, grain: 'v', ...more },
  );
}

const TRUNK = [
    [0.352, -0.207, 0.002, 0.003],
    [0.347, -0.199, 0.026, 0.032],
    [0.333, -0.176, 0.052, 0.061],
    [0.321, -0.138, 0.067, 0.077],
    [0.314, -0.09, 0.0705, 0.076],
    [0.311, -0.038, 0.068, 0.067],
    [0.305, 0.02, 0.0715, 0.071],
    [0.301, 0.076, 0.07, 0.081],
    [0.309, 0.12, 0.062, 0.08],
    [0.323, 0.152, 0.046, 0.06],
    [0.334, 0.171, 0.022, 0.03],
    [0.336, 0.177, 0.002, 0.003],
  ],
  NECK = [
    [0.312, 0.105, 0.04, 0.06],
    [0.348, 0.137, 0.0395, 0.062],
    [0.394, 0.168, 0.031, 0.05],
    [0.436, 0.193, 0.0255, 0.041],
    [0.47, 0.211, 0.0225, 0.034],
    [0.495, 0.222, 0.0205, 0.027],
    [0.51, 0.228, 0.012, 0.015],
    [0.514, 0.23, 0.002, 0.002],
  ],
  HEAD = [
    [0.506, 0.21, 0.002, 0.002],
    [0.5, 0.217, 0.0165, 0.017],
    [0.486, 0.232, 0.0225, 0.0275],
    [0.468, 0.251, 0.0232, 0.031],
    [0.45, 0.271, 0.0195, 0.0255],
    [0.432, 0.29, 0.0155, 0.0192],
    [0.417, 0.306, 0.0148, 0.0162],
    [0.405, 0.3185, 0.016, 0.0158],
    [0.3965, 0.327, 0.0125, 0.0118],
    [0.3935, 0.33, 0.002, 0.002],
  ],
  ARM = [
    [0.33, 0.104, 0.026, 0.036, 0.03],
    [0.29, 0.11, 0.029, 0.041, 0.041],
    [0.247, 0.111, 0.0232, 0.032, 0.0425],
    [0.206, 0.1095, 0.0172, 0.0225, 0.0425],
    [0.171, 0.111, 0.0138, 0.0172, 0.042],
    [0.149, 0.1145, 0.0142, 0.0165, 0.042],
    [0.129, 0.1135, 0.0108, 0.0122, 0.042],
    [0.095, 0.1105, 0.0092, 0.0112, 0.0415],
    [0.069, 0.1085, 0.0102, 0.0124, 0.041],
    [0.052, 0.108, 0.0118, 0.0138, 0.041],
    [0.038, 0.1135, 0.0098, 0.0104, 0.041],
    [0.024, 0.1195, 0.0112, 0.0116, 0.041],
  ],
  THIGH = [
    [0.352, -0.128, 0.022, 0.034, 0.036],
    [0.313, -0.126, 0.036, 0.058, 0.041],
    [0.27, -0.114, 0.034, 0.05, 0.046],
    [0.236, -0.111, 0.0262, 0.037, 0.048],
    [0.204, -0.13, 0.0186, 0.0255, 0.047],
    [0.18, -0.151, 0.0142, 0.0188, 0.046],
    [0.161, -0.167, 0.0142, 0.0195, 0.046],
    [0.139, -0.1675, 0.0118, 0.0152, 0.046],
    [0.1, -0.162, 0.0102, 0.0128, 0.046],
    [0.071, -0.1575, 0.011, 0.0138, 0.046],
    [0.053, -0.156, 0.0126, 0.015, 0.046],
    [0.039, -0.151, 0.0104, 0.011, 0.046],
    [0.024, -0.1455, 0.0116, 0.0122, 0.046],
  ];

/** Between two joints the skin belongs to both. */
const two = (a, b, w) => (w <= 0 ? [[a, 1]] : w >= 1 ? [[b, 1]] : [[a, 1 - w], [b, w]]); // prettier-ignore

export function horse(k, B, { coat = 'bay', gear = 'harness', color = 'turquoise', trim = 'canvas', seed = 0 } = {}) {
  const c = COATS[coat],
    by = (...l) => l[k.d],
    below = (y0, y1, a, b) => (x, y) => two(a, b, smoothstep(y0, y1, y)), //      y0 > y1: from a into b on the way down
    dapple = (x, y, z) =>
      1 - c.dark * (0.35 * smoothstep(0.3, 0.23, y) + 0.45 * noise3(x * 26 + seed, y * 26, z * 26) * smoothstep(0.2, 0.3, y));
  loft(k, TRUNK, by([6, 7], [12, 13], [24, 32]), {
    color: c.coat,
    shade: dapple,
    // withers, the groove along the back, the shoulder and the stifle under the skin
    bulge: (s, e, p) => {
      const z = p[1],
        top = max(0, e);
      return (
        0.014 * Math.exp(-(((z - 0.078) / 0.036) ** 2)) * top ** 5 -
        0.0035 * top ** 24 * smoothstep(-0.03, -0.1, z) +
        0.004 * Math.exp(-(((z - 0.105) / 0.03) ** 2)) * abs(s) ** 3
      );
    },
    skin: (x, y, z) => two(B.hips, B.chest, smoothstep(-0.07, 0.05, z)),
  });
  loft(k, NECK, by([5, 4], [10, 9], [20, 20]), {
    color: c.coat,
    shade: dapple,
    skin: (x, y, z) => {
      const w = smoothstep(0.02, 0.085, (y - 0.31) * 0.8 + (z - 0.12) * 0.6),
        q = smoothstep(0.47, 0.505, y);
      return q > 0 ? two(B.neck, B.head, q) : two(B.chest, B.neck, w);
    },
  });
  const nose = (x, y) => smoothstep(0.425, 0.4, y);
  loft(k, HEAD, by([5, 5], [10, 11], [18, 24]), {
    color: c.coat,
    // the jowl is deep and flat, the nose dark
    bulge: (s, e, p) => -0.0065 * max(0, -e) ** 2 * Math.exp(-(((p[1] - 0.247) / 0.018) ** 2)),
    tint: (x, y, z) => (nose(x, y) > 0.5 ? c.nose : c.coat),
    bone: B.head,
  });
  for (const [s, e] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    // prettier-ignore
    const side = (rows) => rows.map(([y, z, w, h, x]) => [y, z, w, h, x * s]),
      legs = (hi, lo, sock) => (x, y) => (sock && y < 0.088 + 0.012 * noise3(x * 120, 1, 8) ? sock : y < lo ? c.legs : y < hi && noise3(x * 90, y * 60, 3) < (hi - y) / (hi - lo) ? c.legs : c.coat);
    loft(k, side(ARM), by([4, 6], [7, 14], [12, 28]), {
      color: c.coat,
      shade: dapple,
      tint: k.d ? legs(0.19, 0.145) : (x, y) => (y < 0.16 ? c.legs : c.coat),
      skin: (x, y) => (y > 0.2 ? two(B.chest, B[`fore${e}`], smoothstep(0.315, 0.262, y)) : y > 0.1 ? two(B[`fore${e}`], B[`knee${e}`], smoothstep(0.16, 0.136, y)) : two(B[`knee${e}`], B[`pas${e}`], smoothstep(0.06, 0.044, y))), // prettier-ignore
    });
    loft(k, side(THIGH), by([4, 7], [7, 15], [12, 30]), {
      color: c.coat,
      shade: dapple,
      tint: k.d ? legs(0.18, 0.13, s > 0 && c.socks) : (x, y) => (y < 0.16 ? c.legs : c.coat),
      skin: (x, y, z) =>
        y > 0.275 ? two(B.hips, B[`hind${e}`], smoothstep(0.35, 0.3, y))
        : y > 0.205 ? two(B[`hind${e}`], B[`gask${e}`], smoothstep(0.262, 0.226, y))
        : y > 0.105 ? two(B[`gask${e}`], B[`hock${e}`], smoothstep(0.176, 0.148, y))
        : two(B[`hock${e}`], B[`heel${e}`], smoothstep(0.061, 0.045, y)), // prettier-ignore
    });
    for (const [n, x, z] of [[`pas${e}`, 0.041, 0.1235], [`heel${e}`, 0.046, -0.1415]]) k.cyl(0.0172, 0.0122, 0.025, { at: [s * x, 0.0125, z], rot: [0.06, 0, 0], seg: by(16, 11, 14), open: !k.d, kind: 'leather', color: 'leatherDark', snow: 0, bone: B[n] }); // prettier-ignore
    // ears that listen forward, and a kind eye
    k.at([s * 0.0125, 0.507, 0.2225], [0.18, s * 0.25, -s * 0.24], () =>
      k.cyl(0.0075, 0.0008, 0.034, {
        at: [0, 0.016, 0],
        scale: [1, 1, 0.62],
        seg: by(11, 9, 9),
        open: true,
        kind: 'fur',
        color: c.coat,
        snow: 0,
        bone: B.head,
      }),
    );
    if (k.d)
      k.ball(0.0056, { at: [s * 0.0208, 0.4765, 0.2535], sub: k.d, kind: 'skin', color: 'black', rough: 0.12, snow: 0, bone: B.head });
    if (k.d === 2)
      k.ball(0.0034, { at: [s * 0.0125, 0.4015, 0.3215], scale: [0.5, 1, 0.8], sub: 1, kind: 'skin', color: 'ink', snow: 0, bone: B.head });
  }
  if (c.blaze && k.d) k.sheet((u, v) => { const p = through(HEAD, 0.27 + 0.52 * (1 - v), []), w = (0.0052 + 0.004 * v) * (1 + 0.3 * sin(v * 9)); return [(u - 0.5) * 2 * w, p[0] + p[3] * 0.72 + 0.0006 - 0.0012 * (2 * u - 1) ** 2, p[1] + p[3] * 0.69 + 0.0006]; }, by(1, 2, 4), by(2, 6, 14), { exact: true, kind: 'fur', color: c.blaze, snow: 0, bone: B.head }); // prettier-ignore
  // mane and tail stream by themselves: the bones do the large part, the wind of the material the rest
  const hair = { kind: 'fur', color: c.hair, snow: 0, rough: 0.7 },
    crest = (v) => [lerp(0.4, 0.508, v), lerp(0.098, 0.205, v) - 0.006 * sin(v * PI)];
  if (k.d < 1)
    k.sheet((u, v) => { const [y, z] = crest(v); return [0.004 + 0.03 * (1 - u), y - 0.046 * (1 - u) + 0.006, z - 0.006 - 0.012 * (1 - u)]; }, 1, 2, { two: true, exact: true, ...hair, bone: B.neck }); // prettier-ignore
  else {
    const n = by(0, 11, 22);
    for (let i = 0; i < n; i++) {
      const v = (i + 0.4) / n,
        [y, z] = crest(v),
        j = noise3(i * 2.7, seed, 4) - 0.5,
        l = 0.05 + 0.03 * j;
      k.tube([[0, y + 0.004, z + 0.004], [0.013, y + 0.008, z - 0.004], [0.031, y - l * 0.55, z - 0.012 + 0.012 * j], [0.034 + 0.006 * j, y - l, z - 0.026 + 0.02 * j]], (t) => (k.d === 1 ? 0.0088 : 0.0058) * (1 - 0.72 * t), { steps: by(2, 3, 5), seg: by(3, 5.5, 5), ...hair, wind: 0.12, skin: () => (v > 0.88 ? [[B.head, 1]] : two(B.chest, B.neck, smoothstep(-0.05, 0.2, v))) }); // prettier-ignore
    }
    for (const x of [-0.005, 0.006]) k.tube([[x, 0.512, 0.214], [x * 1.4, 0.511, 0.238], [x * 2, 0.484, 0.262]], (t) => 0.0062 * (1 - 0.66 * t), { steps: by(2, 3, 5), seg: by(3, 5.5, 6), ...hair, bone: B.head }); // prettier-ignore
  }
  // a tail in locks: a full one in the middle, thinner ones that part from it at the end
  const locks = by([[0, 1, 1]], [[0, 1, 0.95], [0.007, 0.92, 0.6], [-0.007, 1.04, 0.55]], [[0, 1, 0.8], [0.008, 0.9, 0.55], [-0.008, 0.95, 0.5], [0.004, 1.06, 0.5], [-0.005, 1.1, 0.42]]); // prettier-ignore
  locks.forEach(([x, long, fat], i) =>
    k.tube(
      [
        [x * 0.4, 0.358, -0.188],
        [x * 0.8, 0.354, -0.214],
        [x * 1.2, 0.35 - 0.055 * long, -0.236 - 0.004 * (i % 2)],
        [x * 1.7, 0.35 - 0.14 * long, -0.243 + 0.005 * (i % 3)],
        [x * 2.1, 0.35 - 0.24 * long, -0.23 - 0.006 * (i % 2)],
      ],
      (t) => fat * (0.0085 + 0.0165 * sin(PI * min(1, t * 1.02)) ** 0.9) * (1 - 0.55 * t ** 3) * (t > 0.96 ? 0.3 : 1),
      { steps: by(4, 6, 14), seg: by(14, 9, 9), ...hair, wind: (px, y) => 0.25 * clamp((0.33 - y) / 0.2), skin: (px, y) => two(B.tail, B.tail2, smoothstep(0.33, 0.2, y)) }, // prettier-ignore
    ),
  );
  if (gear) tack(k, B, { gear, color, trim, by });
}

/** What it wears: light racing harness, or a saddle. */
function tack(k, B, { gear, color, trim, by }) {
  const leather = { kind: 'leather', color: 'leatherDark', snow: 0 },
    /** A strap round the trunk at z. */
    girth = (z, r, o = {}) => {
      const p = through(TRUNK, 0, []);
      let best = 9;
      for (let i = 0; i <= 60; i++) {
        const q = through(TRUNK, i / 60, []);
        if (abs(q[1] - z) < best) {
          best = abs(q[1] - z);
          for (let j = 0; j < 4; j++) p[j] = q[j];
        }
      }
      return Array.from({ length: by(6, 10, 16) }, (_, i, l = by(6, 10, 16)) => {
        const a = (i / l) * TAU,
          e = cos(a),
          wither = 0.014 * Math.exp(-(((z - 0.078) / 0.036) ** 2)) * max(0, e) ** 5;
        return [sin(a) * (p[2] + 0.0035 + (o.out ?? 0)), p[0] + e * (p[3] + 0.0035 + (o.out ?? 0)) + wither, z + (o.slant ?? 0) * -e];
      });
    },
    over = (r, z0, z1, wide, o) =>
      k.sheet(
        (u, v) => {
          const q = (0.5 - u) * 2 * wide,
            z = lerp(z0, z1, v),
            p = through(TRUNK, ((z + 0.207) / 0.384) * 0.9 + 0.05, []),
            a = min(PI, abs(q)) * Math.sign(q),
            low = 0.012 * Math.exp(-(((z - 0.078) / 0.036) ** 2)) * max(0, cos(a)) ** 5;
          return [-sin(a) * (0.0705 + r), 0.306 + cos(a) * (0.0745 + r) + low + 0 * p[0], z];
        },
        by(5, 10, 20),
        by(1, 3, 7),
        { exact: true, two: true, snow: 0, ...o }, // prettier-ignore
      );
  // bridle in the colours of the wagon
  const mark = { kind: 'leather', color, snow: 0, bone: B.head },
    round = (v, fat) => {
      const p = through(HEAD, v, []),
        q = through(HEAD, v + 0.02, []),
        ty = q[0] - p[0],
        tz = q[1] - p[1],
        l = hypot(ty, tz);
      return Array.from({ length: by(5, 8, 12) }, (_, i, n = by(5, 8, 12)) => {
        const a = (i / n) * TAU,
          up = cos(a) * (p[3] + fat);
        return [sin(a) * (p[2] + fat), p[0] + (up * tz) / l, p[1] - (up * ty) / l];
      });
    };
  if (k.d) {
    k.tube(round(0.2, 0.0022), 0.0026, { closed: true, steps: by(5, 10, 18), seg: by(3, 5.5, 5), ...mark });
    k.tube(round(0.6, 0.002), 0.0026, { closed: true, steps: by(5, 10, 18), seg: by(3, 5.5, 5), ...mark });
    for (const s of [-1, 1]) k.tube([[s * 0.0215, 0.494, 0.226], [s * 0.0238, 0.462, 0.262], [s * 0.0178, 0.4245, 0.297]], 0.0024, { steps: by(2, 3, 6), seg: by(3, 5.5, 5), ...mark }); // prettier-ignore
  }
  if (gear === 'harness') {
    // the collar lies on the shoulders, the hames on it in the colours of the wagon
    const collar = Array.from({ length: by(6, 10, 18) }, (_, i, n = by(6, 10, 18)) => {
      const a = (i / n) * TAU,
        e = cos(a);
      return [sin(a) * (0.052 - 0.008 * e), 0.327 + e * 0.071, 0.146 - e * 0.052];
    });
    k.tube(collar, by(0.013, 0.0105, 0.0105), { closed: true, steps: by(6, 14, 28), seg: by(11, 9, 9), ...leather, bone: B.chest });
    if (k.d) k.tube(collar.map(([x, y, z]) => [x * 1.09, y + 0.001, z + 0.009]), 0.0048, { closed: true, steps: by(6, 14, 28), seg: by(3, 7, 6), kind: 'lacquer', color, snow: 0, bone: B.chest }); // prettier-ignore
    // a pad on the back with the number cloth, a girth, the traces
    over(0.0045, -0.032, 0.036, 1.12, { kind: 'cloth', color, bone: B.chest });
    if (k.d) for (const z of [-0.032, 0.03]) over(0.0055, z, z + 0.006, 1.125, { kind: 'cloth', color: trim, bone: B.chest });
    if (k.d) k.tube(girth(0.042, 0.003), 0.0038, { closed: true, steps: by(6, 14, 28), seg: by(3, 5.5, 5), ...leather, bone: B.chest });
    for (const s of [-1, 1]) k.tube([[s * 0.056, 0.318, 0.135], [s * 0.0765, 0.296, 0.04], [s * 0.0765, 0.29, -0.08], [s * 0.072, 0.278, -0.205]], by(0.0052, 0.0038, 0.0036), { steps: by(2, 6, 12), seg: by(11, 5.5, 5), ...leather, skin: (x, y, z) => two(B.hips, B.chest, smoothstep(-0.08, 0.05, z)) }); // prettier-ignore
    if (k.d) for (const s of [-1, 1]) k.tube([[0, 0.402, -0.09], [s * 0.05, 0.37, -0.11], [s * 0.0745, 0.292, -0.115]], 0.0032, { steps: by(2, 5, 8), seg: by(3, 5.5, 5), ...leather, bone: B.hips }); // prettier-ignore
  } else {
    over(0.0045, -0.072, 0.066, 1.2, { kind: 'cloth', color, bone: B.chest });
    if (k.d) for (const z of [-0.072, 0.056]) over(0.0056, z, z + 0.01, 1.205, { kind: 'cloth', color: trim, bone: B.chest });
    over(0.0105, -0.052, 0.045, 0.72, { kind: 'leather', color: 'leather', bone: B.chest });
    k.tube([[-0.04, 0.368, -0.046], [-0.024, 0.404, -0.056], [0.024, 0.404, -0.056], [0.04, 0.368, -0.046]], by(0.01, 0.0075, 0.0072), { steps: by(3, 6, 12), seg: by(11, 9, 9), ...leather, bone: B.chest }); // prettier-ignore
    k.tube([[-0.024, 0.385, 0.044], [0, 0.41, 0.05], [0.024, 0.385, 0.044]], by(0.009, 0.007, 0.007), { steps: by(2, 5, 8), seg: by(11, 9, 9), ...leather, bone: B.chest }); // prettier-ignore
    if (k.d) {
      k.cyl(0.004, 0.0046, 0.018, { at: [0, 0.422, 0.052], rot: [0.2, 0, 0], seg: by(9, 9, 9), ...leather, bone: B.chest });
      k.ball(0.0085, { at: [0, 0.432, 0.054], scale: [1, 0.6, 1], sub: k.d, ...leather, bone: B.chest });
      k.tube(girth(0.052, 0.003), 0.0044, { closed: true, steps: by(6, 14, 28), seg: by(3, 5.5, 5), ...leather, bone: B.chest });
      k.tube([[-0.0775, 0.312, 0.05], [-0.0705, 0.314, 0.112], [-0.047, 0.316, 0.158], [0, 0.316, 0.182], [0.047, 0.316, 0.158], [0.0705, 0.314, 0.112], [0.0775, 0.312, 0.05]], 0.0042, { steps: by(4, 10, 18), seg: by(3, 5.5, 5), kind: 'leather', color: 'leather', snow: 0, bone: B.chest }); // prettier-ignore
    }
    if (gear === 'bronc' && k.d) k.tube(girth(-0.095, 0.003), 0.005, { closed: true, steps: by(6, 14, 28), seg: by(3, 5.5, 6), kind: 'wool', color: 'canvas', snow: 0, bone: B.hips }); // prettier-ignore
  }
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
// Directions of the bones of a leg at moments of a stride: 0 is where the hoof comes down. Radians, + is the lower end forward.
//                 moment, thigh or forearm, (gaskin,) cannon, pastern
const BACK = [
    [0.0, 0.78, -0.12, 0.4, 0.55],
    [0.13, 0.4, -0.5, 0.0, 0.95],
    [0.26, -0.05, -0.92, -0.55, -0.1],
    [0.36, -0.08, -1.2, -1.02, -1.35],
    [0.52, 0.42, -1.28, -0.3, -1.25],
    [0.7, 0.98, -0.88, 0.32, -0.45],
    [0.87, 1.06, -0.22, 0.72, 0.4],
  ],
  FRONT = [
    [0.0, 0.6, 0.52, 0.75],
    [0.12, 0.06, 0.0, 1.0],
    [0.25, -0.52, -0.62, -0.15],
    [0.35, -0.42, -1.4, -1.75],
    [0.51, 0.2, -1.85, -2.5],
    [0.7, 0.94, -1.05, -1.4],
    [0.87, 0.98, 0.42, 0.25],
  ];
const N = 96;
/** The moments, joined into a table of N steps, smooth all the way round. */
function plate(rows) {
  const m = rows[0].length - 1,
    out = new Float32Array(N * m);
  for (let i = 0; i < N; i++) {
    const p = i / N;
    let j = rows.length - 1;
    while (j > 0 && rows[j][0] > p) j--;
    const at = (n) => rows[(n + rows.length) % rows.length],
      time = (n) => at(n)[0] + (n < 0 ? -1 : n >= rows.length ? 1 : 0),
      t0 = time(j - 1),
      t1 = time(j),
      t2 = time(j + 1),
      t3 = time(j + 2), // prettier-ignore
      f = (p - t1) / (t2 - t1);
    for (let c = 1; c <= m; c++) {
      const a = at(j - 1)[c],
        b = at(j)[c],
        d = at(j + 1)[c],
        e = at(j + 2)[c], // prettier-ignore
        g = ((d - a) / (t2 - t0)) * (t2 - t1),
        h = ((e - b) / (t3 - t1)) * (t2 - t1),
        f2 = f * f,
        f3 = f2 * f;
      out[i * m + c - 1] = (2 * f3 - 3 * f2 + 1) * b + (f3 - 2 * f2 + f) * g + (3 * f2 - 2 * f3) * d + (f3 - f2) * h;
    }
  }
  return out;
}
const HINDS = plate(BACK),
  FORES = plate(FRONT),
  look = (table, m, p, c) => {
    const q = (p - floor(p)) * N,
      i = floor(q),
      f = q - i;
    return table[i * m + c] * (1 - f) + table[((i + 1) % N) * m + c] * f;
  };
const slope = ([y0, z0], [y1, z1]) => atan2(z1 - z0, y0 - y1),
  REST_F = [0, 1, 2].map((i) => slope(FORE[i], FORE[i + 1])),
  REST_H = [0, 1, 2, 3].map((i) => slope(HIND[i], HIND[i + 1]));

/** The four legs in the order in which they come down, and when: at a gallop one by one, at a trot in pairs across. */
export const FALLS = [['hindL', 0], ['hindR', 0.13], ['foreL', 0.43], ['foreR', 0.56]]; // prettier-ignore
const TROT = [0, 0.5, 0.5, 1];
export const falls = (i, g) => FALLS[i][1] + (TROT[i] - FALLS[i][1]) * g;

/** One leg from directions in the world. tilt: how far its body is turned forward already. */
function legF(b, e, tilt, a, c, p) {
  b[`fore${e}`].rx = -(a - REST_F[0]) - tilt;
  b[`knee${e}`].rx = -(c - REST_F[1]) + (a - REST_F[0]);
  b[`pas${e}`].rx = -(p - REST_F[2]) + (c - REST_F[1]);
}
function legH(b, e, tilt, a, g, c, p) {
  b[`hind${e}`].rx = -(a - REST_H[0]) - tilt;
  b[`gask${e}`].rx = -(g - REST_H[1]) + (a - REST_H[0]);
  b[`hock${e}`].rx = -(c - REST_H[2]) + (g - REST_H[1]);
  b[`heel${e}`].rx = -(p - REST_H[3]) + (c - REST_H[2]);
}

export function gallop(b, t = 0, { k = 1, g = 0, turn = 0, seed = 0, time = t, fresh = 0 } = {}) {
  const a = t * TAU,
    still = 1 - k,
    rock = 1 - 0.85 * g,
    q = seed * 9;
  // the back rocks: up in front while the hind legs come under, down when the forelegs carry
  const pitch = (-0.075 * sin(a + 0.35) - 0.012) * k * rock,
    bend = 0.085 * sin(a + 1.0) * k * rock; //            and it bends: rounded when the hind legs are far forward
  b.hips.y = (0.02 * sin(a - 1.75) - 0.012) * k * rock + 0.0085 * g * k * sin(2 * a + 0.9) + 0.0012 * still * sin(time * 1.3 + q);
  b.hips.rx = pitch - bend * 0.5;
  b.chest.rx = bend;
  const back = b.hips.rx,
    front = back + bend;
  // when it stands: a leg rested, the weight passed from side to side
  const rested = still * smoothstep(0.1, 0.5, sin(time * 0.13 + q * 3)),
    paw = still * fresh * max(0, sin(time * 1.1 + q)) ** 3;
  for (let i = 0; i < 4; i++) {
    const [name] = FALLS[i],
      e = name.slice(-1),
      p = t - falls(i, g);
    if (i < 2) {
      const o = i === 0 ? rested : 0;
      legH(b, e, back,
        lerp(REST_H[0] + 0.16 * o, look(HINDS, 4, p, 0), k), lerp(REST_H[1] - 0.2 * o, look(HINDS, 4, p, 1), k),
        lerp(REST_H[2] + 0.1 * o, look(HINDS, 4, p, 2), k), lerp(REST_H[3] - 0.7 * o, look(HINDS, 4, p, 3), k)); // prettier-ignore
    } else {
      const o = i === 2 ? paw : 0;
      legF(b, e, front, lerp(REST_F[0] + 0.55 * o, look(FORES, 3, p, 0), k), lerp(REST_F[1] - 0.75 * o, look(FORES, 3, p, 1), k), lerp(REST_F[2] - 1.0 * o, look(FORES, 3, p, 2), k)); // prettier-ignore
    }
  }
  b.root.rz = 0.012 * still * sin(time * 0.31 + q);
  // the neck reaches out and gives way with every stride
  b.neck.rx =
    (0.36 - 0.34 * g + 0.11 * rock * sin(a + 2.7)) * k -
    front +
    still * (0.05 * sin(time * 0.41 + q) + 0.12 * max(0, sin(time * 0.17 + q * 2)) ** 3 - 0.1 * fresh);
  b.neck.ry = 0.16 * still * sin(time * 0.29 + q) * sin(time * 0.11 + q * 2);
  b.head.rx = (-0.3 + 0.3 * g - 0.07 * rock * sin(a + 3.0)) * k + still * (0.05 * sin(time * 0.53 + q) + 0.1 * fresh * sin(time * 7 + q));
  b.head.ry = 0.14 * still * sin(time * 0.37 + q * 1.7);
  b.tail.rx = 0.05 + (0.92 - 0.5 * g + 0.13 * sin(a + 0.4)) * k - back;
  b.tail2.rx = (0.22 + 0.22 * sin(a - 0.9)) * k;
  b.tail.rz = 0.07 * sin(a * 0.5 + q) * k + 0.3 * still * sin(time * 1.25 + q) * max(0, sin(time * 0.33 + q)) ** 2;
  b.tail2.rz = b.tail.rz * 0.8;
  // into a bend it goes like a bow
  b.hips.ry -= 0.25 * turn;
  b.chest.ry += 0.5 * turn;
  b.neck.ry += 0.8 * turn;
  b.head.ry += 0.3 * turn;
  b.tail.ry = -0.5 * turn;
}

/** u: jumps, one a second or so. In the first half it stands on its hind legs, in the second it kicks at the sky. */
export function buck(b, u = 0, { k = 1, twist = 0, seed = 0 } = {}) {
  const p = u - floor(u),
    up = smoothstep(0.0, 0.2, p) * (1 - smoothstep(0.3, 0.46, p)), //      the forehand in the air
    kick = smoothstep(0.46, 0.6, p) * (1 - smoothstep(0.74, 0.97, p)), //  the hind legs
    air = sin(PI * clamp((p - 0.3) / 0.34)) * 0.75 + 0.55 * sin(PI * clamp((p - 0.78) / 0.32)),
    pitch = (-0.5 * up + 0.56 * kick) * k;
  // turned about the feet that carry: the hind ones first, then the fore ones
  b.root.rx = pitch;
  b.root.y = (0.16 * sin(max(0, pitch)) * 0.72 + 0.14 * sin(max(0, -pitch)) + 0.075 * air) * k;
  b.root.z = (0.05 * up - 0.03 * kick) * k;
  b.root.rz = twist * (0.16 * kick - 0.1 * up) * k;
  b.hips.rx = 0.1 * kick * k - 0.05 * up * k;
  b.chest.rx = (-0.22 * kick + 0.1 * up) * k; //      a round back
  b.hips.ry = twist * 0.2 * kick * k;
  const back = b.root.rx + b.hips.rx,
    front = back + b.chest.rx;
  const s = 0.12 * sin(u * TAU + 1),
    mix = (a, x, y) => a + (x - a) * up * k + (y - a) * kick * k;
  legH(b, 'L', back, mix(REST_H[0], 0.55, -1.15), mix(REST_H[1], -0.72, -1.5), mix(REST_H[2], 0.28, -1.72), mix(REST_H[3], 0.35, -2.1));
  legH(
    b,
    'R',
    back,
    mix(REST_H[0], 0.5 + s, -0.95 + s),
    mix(REST_H[1], -0.78, -1.62),
    mix(REST_H[2], 0.2, -1.95 + s),
    mix(REST_H[3], 0.3, -2.4),
  );
  legF(b, 'L', front, mix(REST_F[0], 1.0 + s, 0.18), mix(REST_F[1], -0.95 + s, 0.1), mix(REST_F[2], -1.6, 0.6));
  legF(b, 'R', front, mix(REST_F[0], 0.75 - s, 0.26), mix(REST_F[1], -1.25, 0.16), mix(REST_F[2], -1.9, 0.62));
  // the head goes down between the knees when the hind legs fly
  b.neck.rx = (0.35 * up + 0.95 * kick + 0.16) * k + 0.03 * sin(u * 3 + seed);
  b.neck.ry = twist * 0.28 * sin(u * TAU) * k;
  b.head.rx = (0.3 * up + 0.38 * kick + 0.1) * k;
  b.tail.rx = 0.2 + (0.95 * kick + 0.5 * up) * k + 0.2 * sin(u * TAU * 1 + 2) * k;
  b.tail2.rx = (0.5 * sin(u * TAU + 0.6) + 0.2) * k;
  b.tail.rz = 0.35 * twist * sin(u * TAU) * k;
}
