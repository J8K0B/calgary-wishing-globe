import { Vector3 } from 'three';
import { clamp, lerp, makeRng, smoothstep as ss } from '../../../core/random.js';
import { Flesh, flowField, mix3 } from './flesh.js';
import { cross, eyeAxes, eyeball, lay, lid, mirrored, norm } from './parts.js';
import { finger, round, upright, vane } from './plumes.js';
import { limb } from '../lib/sculpt.js';

// The magpie, 0.2 from beak to the end of the tail, and more than half of that is tail. Beak toward +z, left side toward +x. At rest it stands level on both feet
// with its wings open. As in the hawk each wing exists twice, spread and closed.
//
// Black and white is what people remember. The black is only the base: on wing and tail it turns blue, green and violet with the light (coat.js, metal on a feather).
const EYE_R = 0.0029,
  EYE_OUT = [0.94, 0.1, 0.33],
  eyeAt = (s) => [s * 0.0081, 0.0694, 0.0428];
const BONES = {
  root: [null, [0, 0, 0]],
  body: ['root', [0, 0.046, -0.003]],
  neck: ['body', [0, 0.056, 0.02]],
  head: ['neck', [0, 0.0645, 0.0345]],
  bill: ['head', [0, 0.0645, 0.0465]],
  tail: ['body', [0, 0.0522, -0.033]],
  tail2: ['tail', [0, 0.0522, -0.078]],
  tailL: ['tail', [0.002, 0.0522, -0.036]],
  tailR: ['tail', [-0.002, 0.0522, -0.036]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`lid${c}`] = ['head', eyeAt(s)];
  BONES[`w1${c}`] = ['body', [s * 0.0125, 0.0588, 0.0165]];
  BONES[`w2${c}`] = [`w1${c}`, [s * 0.036, 0.0598, 0.008]];
  BONES[`w3${c}`] = [`w2${c}`, [s * 0.066, 0.0604, 0.022]];
  BONES[`w4${c}`] = [`w3${c}`, [s * 0.092, 0.0604, 0.012]];
  BONES[`shut${c}`] = ['body', [s * 0.012, 0.0575, 0.0165]];
  BONES[`leg${c}`] = ['root', [s * 0.0092, 0.042, 0.003]];
  BONES[`shin${c}`] = [`leg${c}`, [s * 0.0095, 0.0235, -0.0075]];
  BONES[`foot${c}`] = [`shin${c}`, [s * 0.0098, 0.0034, 0.0012]];
  BONES[`toes${c}`] = [`foot${c}`, [s * 0.0098, 0.0014, 0.0032]];
}
export const MAGPIE_BONES = BONES;
export const MAGPIE_HINGE = [1, -1].map((s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [0, -0.25, 0.97]).h));
/** Between the halves of the beak: where a teaspoon goes. */
export const MAGPIE_BILL = [0, 0.0632, 0.0585];
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i]));

const C = {
  black: [27, 27, 33],
  soot: [44, 45, 54],
  white: [240, 241, 244],
  grey: [172, 174, 182],
  blue: [22, 88, 142],
  teal: [14, 116, 126],
  green: [34, 112, 78],
  violet: [66, 52, 112],
  beak: [34, 34, 38],
  leg: [36, 35, 40],
};
const SHEEN = 0.85;

// ---- the body -----------------------------------------------------------------------------------
function clay() {
  const c = new Flesh({ blend: 0.008, color: 'horse', bone: B.body, skinBlend: 0.013 });
  c.chain(
    [
      [0, 0.0642, 0.035, 0.0104, 0.0106],
      [0, 0.0585, 0.0225, 0.0138, 0.0148],
      [0, 0.0508, 0.007, 0.0184, 0.0198],
      [0, 0.0488, -0.009, 0.0182, 0.0188],
      [0, 0.0514, -0.0235, 0.0122, 0.0116],
      [0, 0.0522, -0.036, 0.0072, 0.0056],
      [0, 0.0524, -0.046, 0.0044, 0.0026],
    ],
    {
      bones: [
        [0, B.head],
        [0.7, B.neck],
        [1.7, B.body],
        [4.2, B.body],
        [5, B.tail],
        [6, B.tail],
      ],
      blend: 0.009,
      skinBlend: 0.011,
    },
  );
  c.ball([0, 0.0678, 0.0372], 0.0121, { scale: [0.9, 0.9, 1.1], bone: B.head, blend: 0.008, skinBlend: 0.009 });
  c.ball([0, 0.0668, 0.0458], 0.0066, { scale: [0.86, 0.92, 1.05], bone: B.head, blend: 0.006 });
  c.both((s) => {
    c.ball([s * 0.0128, 0.0572, 0.016], 0.0086, { scale: [0.8, 0.9, 1.5], blend: 0.008 }); // shoulders
    c.ball([s * 0.0092, 0.0385, 0.0005], 0.0082, {
      scale: [0.82, 1.25, 1.05],
      blend: 0.008,
      bone: B[`leg${s > 0 ? 'L' : 'R'}`],
      skinBlend: 0.012,
    }); // trousers
    c.spindle([s * 0.0078, 0.0735, 0.0475], [s * 0.0092, 0.0738, 0.0375], 0.0021, { bone: B.head, blend: 0.003 }); // a brow, for the look of disapproval
    c.ball(
      eyeAt(s).map((q, i) => q + [s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]][i] * 0.0034),
      0.0033,
      { cut: true, blend: 0.001, bone: B.head },
    );
  });
  return c;
}
/** Black to the breast and black under the tail, white between them: a bib, not a line. */
const plumage = (x, y, z, i, nx, ny) => {
  const ax = Math.abs(x),
    ragged = 0.0011 * Math.sin(ax * 1900 + y * 700) + 0.0009 * Math.sin(ax * 4100 + 2),
    bib = ss(0.0105, 0.0078, z + 0.42 * (y - 0.045) + ragged),
    vent = ss(-0.0275, -0.0235, z + 0.25 * (y - 0.045) + ragged),
    side = ss(0.0565, 0.0525, y + ragged - 0.1 * (z + 0.005)) * ss(0.0, 0.002, 0.056 - y);
  let c = mix3(C.black, C.soot, 0.4 * ss(0.4, 1, ny));
  c = mix3(c, C.white, bib * vent * side);
  // a grey patch above the tail
  c = mix3(c, C.grey, 0.75 * ss(0.3, 0.8, ny) * ss(-0.0195, -0.0235, z + ragged) * ss(-0.036, -0.031, z));
  // trousers are black, whatever is around them
  c = mix3(c, C.black, ss(0.0352, 0.0322, y + ragged) * ss(0.0135, 0.0105, Math.hypot(ax - 0.0092, (z + 0.0015) * 0.8)));
  const e = eyeAt(1),
    d = Math.hypot(ax - e[0], y - e[1], z - e[2]);
  return mix3(c, [14, 14, 17], 0.8 * ss(0.0052, 0.0036, d));
};
const FLOW = flowField([
  [0, 0.07, 0.045, 0, 0.1, -1],
  [0.01, 0.058, 0.02, 0, -0.35, -1],
  [0.012, 0.045, 0.012, 0, -0.55, -0.8],
  [0.01, 0.04, -0.01, 0, -0.35, -1],
  [0, 0.055, -0.03, 0, 0, -1],
]);
let mould = null;
export const dropMagpie = () => {
  mould = null;
};

export function buildMagpie(k) {
  const D = k.d,
    c = (mould ??= clay()),
    r = makeRng('magpie'),
    pick = (...a) => a[D],
    bones = (x, y, z) => c.bonesAt(x, y, z),
    lo = [-0.026, 0.026, -0.05],
    hi = [0.026, 0.084, 0.056],
    skin = (raw, rough) => {
      const open = c.openness(raw, 0.003, 0.009);
      lay(k, raw, {
        kind: 'fur',
        bones,
        paint: plumage,
        shade: (x, y, z, i) => 0.6 + 0.4 * open[i],
        flow: FLOW,
        rough,
        aux: 1,
        wind: 0,
        phase: 0.2,
        snow: 0.4,
      });
    };
  if (D === 2) {
    const at = 0.028,
      cell = 0.0036;
    skin(
      c.skin(cell, lo, hi, (x, y, z) => z < at + cell * 0.6),
      0.16,
    );
    skin(
      c.skin(
        0.0021,
        lo,
        hi,
        Object.assign((x, y, z) => z > at, { zone: (x, y, z, q) => z > at - q }),
      ),
      0.1,
    );
  } else skin(c.skin(pick(0.0105, 0.0062), lo, hi), 0.16);
  face(k, D, pick);
  if (D === 2) coverlet(k, c, bones);
  for (const s of [1, -1]) {
    wing(k, D, s, r, pick);
    shut(k, D, s, pick);
    foot(k, D, s, pick);
  }
  tail(k, D, pick);
}
/** Rows of small feathers over breast, flank and back, so that white meets black in points. */
function coverlet(k, c, bones) {
  const r = makeRng('magpie-breast');
  for (const [z, tone, a0, a1, n, len, w, way] of [
    [0.0195, C.black, -1.25, 1.25, 11, 0.0115, 0.0036, [0, -0.75, -0.75]],
    [0.0135, C.black, -1.15, 1.15, 11, 0.0105, 0.0036, [0, -0.6, -0.9]],
    [0.0015, C.white, -1.0, 1.0, 9, 0.0125, 0.004, [0, -0.25, -1]],
    [-0.0075, C.white, -1.0, 1.0, 9, 0.0125, 0.004, [0, 0, -1]],
    [-0.0155, C.white, -0.9, 0.9, 7, 0.0115, 0.0036, [0, 0.25, -1]],
  ])
    for (let i = 0; i < n; i++) {
      const a = lerp(a0, a1, (i + 0.5 + r.range(-0.2, 0.2)) / n),
        p = c.cast([0, 0.05, z + r.range(-0.0012, 0.0012)], [Math.sin(a), -Math.cos(a), 0], 0.00015),
        q = c.out(...p),
        d = norm(way.map((e, j) => e - q[j] * (way[0] * q[0] + way[1] * q[1] + way[2] * q[2]) + q[j] * 0.06));
      lay(k, vane(p, d, q, len * r.range(0.9, 1.1), round(w, 0.6, 0.2, 4), { segs: 2, camber: 0.2, sag: 0.06 }), {
        kind: 'leaf',
        bones: bones(...p),
        paint: () => tone,
        shade: (x, y, e, v) => 0.94 + 0.06 * (v % 3 === 1 ? 1 : 0),
        loft: () => 0,
        rough: 0.7,
        phase: r(),
        snow: 0.2,
      });
    }
}
function face(k, D, pick) {
  // a stout black beak whose upper half bends over the lower one
  const up = [
      [0, 0.0672, 0.0482, 0.0044, 0.0048],
      [0, 0.0671, 0.0525, 0.0035, 0.0042],
      [0, 0.0663, 0.0572, 0.0025, 0.0032],
      [0, 0.0645, 0.0614, 0.0014, 0.0018],
      [0, 0.0624, 0.0642, 0.0003, 0.0004],
    ],
    low = [
      [0, 0.0634, 0.0478, 0.0034, 0.0023],
      [0, 0.0627, 0.0545, 0.0025, 0.0018],
      [0, 0.0622, 0.0612, 0.0006, 0.0006],
    ],
    o = { kind: 'skin', paint: (x, y, z) => mix3(C.beak, [62, 62, 68], 0.5 * ss(0.056, 0.064, z)), rough: 0.24, phase: 0.2, snow: 0 };
  lay(k, D ? limb(up, pick(3, 5, 10), pick(3, 4, 9)) : limb([up[0], up[2], up[4]], 3, 2), { ...o, bones: B.head });
  if (D) lay(k, limb(low, pick(3, 4, 8), pick(2, 2, 5)), { ...o, bones: B.bill });
  if (!D) return;
  for (const s of [1, -1]) {
    const A = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [0, -0.25, 0.97]),
      at = eyeAt(s),
      n = s > 0 ? 'L' : 'R';
    lay(k, eyeball(at, EYE_R, A, pick(0, 2, 5), pick(0, 6, 14)), {
      kind: 'ice',
      color: 0x2c1a10,
      bones: B.head,
      phase: 0.45,
      rough: 0.06,
      snow: 0,
    });
    lay(k, lid(at, EYE_R * 1.12, A, pick(0, 3, 8), pick(0, 1, 3), { from: 0.42, to: 2.1, half: 1.3 }), {
      kind: 'fur',
      bones: B[`lid${n}`],
      paint: () => [64, 64, 74],
      flow: FLOW,
      rough: 0.05,
      aux: 1,
      wind: 0,
      snow: 0,
    });
  }
  if (D === 2) {
    // bristles over the root of the beak
    const r = makeRng('magpie-bristles');
    for (const s of [1, -1])
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        lay(
          k,
          vane(
            [s * lerp(0.0012, 0.0052, t), lerp(0.0722, 0.0655, t), lerp(0.0468, 0.0462, t)],
            [s * lerp(0.02, 0.14, t), lerp(-0.18, -0.02, t), 1],
            norm([s * lerp(0.2, 1, t), lerp(1, 0.25, t), 0.2]),
            r.range(0.0068, 0.0086),
            round(0.0011, 0.9, 0.1, 1.6),
            { segs: 2, camber: 0.3, sag: 0.05 },
          ),
          { kind: 'leaf', bones: B.head, paint: () => C.black, loft: () => 0, rough: 0.5, phase: r(), snow: 0.2 },
        );
      }
  }
}

// ---- a wing, spread -----------------------------------------------------------------------------
const RAD = Math.PI / 180,
  LEAD = [
    [0.006, 0.0245],
    [0.02, 0.0242],
    [0.036, 0.0222],
    [0.052, 0.0272],
    [0.066, 0.0302],
    [0.08, 0.0262],
    [0.09, 0.02],
  ],
  edge = (x) => {
    let i = 0;
    while (i < LEAD.length - 2 && x > LEAD[i + 1][0]) i++;
    const [a, b] = [LEAD[i], LEAD[i + 1]];
    return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0])));
  };
const blend = (...list) => list.filter((e) => e[1] > 0.02);
const arm = (x, c) => {
  const a = ss(0.007, 0.019, x),
    b = ss(0.029, 0.043, x),
    d = ss(0.06, 0.072, x);
  return blend([B.body, 1 - a], [B[`w1${c}`], a * (1 - b)], [B[`w2${c}`], b * (1 - d)], [B[`w3${c}`], d]);
};
const armY = (x) => lerp(0.0588, 0.0604, ss(0.01, 0.066, x)),
  /** Primaries: white, with black tips and a black edge. Nothing else flashes like that over snow. */
  hand = (raw, t) => (x, y, z, v) =>
    mix3(C.white, C.black, Math.max(ss(0.66, 0.76, raw.u[v] + 0.1 * t), ss(0.28, 0.5, -raw.e[v]) * 0.92, ss(0.16, 0.02, raw.u[v]) * 0.6)),
  flight = (u) => mix3(C.blue, C.teal, ss(0.35, 1, u));
function wing(k, D, s, r, pick) {
  const c = s > 0 ? 'L' : 'R',
    put = (raw, o) => lay(k, s > 0 ? raw : { ...raw, ...mirrored(raw) }, { kind: 'leaf', rough: 0.6, snow: 0.3, loft: () => 0, ...o }),
    way = (deg, lift = 0) => [Math.sin(deg * RAD), lift, -Math.cos(deg * RAD)],
    UP = [0, 1, 0];
  {
    // the arm, a thin airfoil under the smallest feathers
    const N = pick(3, 4, 7),
      M = pick(2, 2, 3),
      raw = { p: [], n: [], g: [], i: [] },
      W = 2 * M;
    for (let j = 0; j <= N; j++) {
      const x = lerp(0.005, 0.09, j / N),
        chord = lerp(0.026, 0.0105, ss(0.045, 0.09, x)),
        T = lerp(0.0052, 0.0019, ss(0.01, 0.09, x)) * (j === N ? 0.4 : 1);
      for (let i = 0; i < W; i++) {
        const over = i <= M,
          t = over ? i / M : 1 - (i - M) / M,
          h = T * Math.sqrt(Math.max(0, t * (1 - t) * 3.2)) * (1 - 0.45 * t);
        raw.p.push(x, armY(x) + (over ? h : -h * 0.55), edge(x) - chord * t);
        raw.n.push(...norm([0, over ? 1 : -1, t < 0.05 ? 3 : 0.35 - 0.3 * t]));
        raw.g.push(0, 0);
      }
    }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < W; i++) {
        const a = j * W + i,
          b = j * W + ((i + 1) % W);
        raw.i.push(a, b, b + W, a, b + W, a + W);
      }
    upright(raw);
    lay(k, s > 0 ? raw : mirrored(raw), {
      kind: 'fur',
      bones: (x) => arm(Math.abs(x), c),
      paint: () => C.black,
      flow: () => [s * 0.1, 0, -1],
      rough: 0.12,
      aux: 1,
      wind: 0,
      phase: 0.2,
      snow: 0.4,
    });
  }
  const P = pick(5, 9, 10),
    len = [0.045, 0.047, 0.049, 0.051, 0.0525, 0.053, 0.052, 0.049, 0.042, 0.03];
  for (let i = 0; i < P; i++) {
    const f = P === 10 ? i : (i * 9) / (P - 1),
      t = f / 9,
      raw = vane(
        [lerp(0.066, 0.0875, t), 0.06 + 0.0004 * t, lerp(0.0225, 0.0195, t)],
        way(8 + 74 * Math.pow(t, 1.1)),
        UP,
        lerp(len[Math.floor(f)], len[Math.ceil(f)], f % 1),
        finger(pick(0.0092, 0.0062, 0.006)),
        {
          segs: pick(2, 3, 5),
          cols: pick(1, 2, 4),
          sag: -0.04 * t,
          twist: -0.14,
          lead: 0.4,
          both: true,
        },
      );
    put(raw, {
      bones: (x, y, z, v) => {
        const e = ss(0.3, 1, raw.u[v]) * (0.35 + 0.65 * t);
        return blend([B[`w3${c}`], 1 - e], [B[`w4${c}`], e]);
      },
      paint: hand(raw, t),
      shade: (x, y, z, v) => (raw.face[v] > 0 ? 1 : lerp(0.8, 1, raw.u[v])),
      phase: (f * 0.137) % 1,
    });
  }
  const S = pick(4, 7, 10);
  for (let i = 0; i < S; i++) {
    const t = (i + 0.5) / S,
      x = lerp(0.063, 0.012, t),
      raw = vane(
        [x, 0.0592 - 0.0004 * t, edge(x) - 0.008],
        way(lerp(8, -8, t)),
        UP,
        0.042 + 0.004 * Math.sin(Math.PI * t),
        round(pick(0.0092, 0.0058, 0.0046), 0.7, 0.45, 10),
        {
          segs: pick(1, 2, 3),
          cols: pick(1, 1, 2),
          twist: -0.12,
          sag: 0.05,
          lead: 0.2,
          both: true,
        },
      );
    put(raw, {
      bones: arm(x, c),
      paint: (a, b, d, v) => (raw.face[v] > 0 ? flight(raw.u[v]) : C.soot),
      metal: SHEEN,
      phase: (i * 0.171 + 0.4) % 1,
    });
  }
  if (!D) return;
  const row = (n, x0, x1, off, y, l, w, tone, metal, under = false) => {
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, (i + 0.5) / n),
        back = off * lerp(1, 0.62, ss(0.045, 0.09, x)),
        deg = lerp(-4, 9, ss(0.014, 0.066, x)) + 46 * ss(0.066, 0.09, x);
      put(
        vane(
          [x, armY(x) + (under ? -y : y), edge(x) - back],
          way(deg, under ? 0.03 : -0.03),
          under ? [0, -1, 0] : UP,
          l * lerp(1, 0.72, ss(0.062, 0.09, x)),
          round(w),
          {
            segs: 2,
            cols: under ? 1 : pick(1, 1, 2),
            twist: under ? 0.1 : -0.1,
          },
        ),
        { bones: arm(x, c), paint: () => tone, metal, phase: r() },
      );
    }
  };
  row(pick(0, 7, 14), 0.09, 0.01, 0.012, 0.0013, 0.02, pick(0, 0.0064, 0.0039), C.blue, SHEEN * 0.8);
  row(pick(0, 0, 12), 0.087, 0.012, 0.007, 0.0026, 0.0135, 0.0042, C.black, 0);
  row(pick(0, 5, 12), 0.089, 0.012, 0.01, 0.0011, 0.02, pick(0, 0.0088, 0.0044), C.black, 0, true);
  // the white shoulder
  for (let i = 0; i < pick(0, 3, 6); i++)
    put(
      vane(
        [0.0045 + 0.0032 * i, 0.0652 - 0.0009 * i, 0.019 - 0.0014 * i],
        way(-8 + 5 * i, -0.12),
        norm([0.3, 1, 0]),
        0.027,
        round(pick(0, 0.0056, 0.0038)),
        { segs: 2 },
      ),
      {
        bones: blend([B.body, 0.7], [B[`w1${c}`], 0.3]),
        paint: () => C.white,
        phase: r(),
      },
    );
}
/** The same wing closed, along the flank: white shoulder, blue flight feathers, dark tips crossing over the root of the tail. */
const FOLDED = [
  [0.0118, 0.0588, 0.0255, 0.0018, 0.0026],
  [0.0148, 0.0578, 0.0205, 0.006, 0.0082],
  [0.0158, 0.0556, 0.0045, 0.0074, 0.0122],
  [0.0142, 0.0546, -0.0135, 0.0068, 0.0114],
  [0.0098, 0.0548, -0.0325, 0.0048, 0.0076],
  [0.0046, 0.055, -0.058, 0.0014, 0.003],
];
const folded = (z) => {
  let i = 0;
  while (i < FOLDED.length - 2 && z < FOLDED[i + 1][2]) i++;
  const [a, b] = [FOLDED[i], FOLDED[i + 1]],
    t = clamp((a[2] - z) / (a[2] - b[2]));
  return a.map((q, j) => lerp(q, b[j], t));
};
function shut(k, D, s, pick) {
  const bones = B[`shut${s > 0 ? 'L' : 'R'}`],
    turned = (raw) => (s > 0 ? raw : { ...raw, ...mirrored(raw) }),
    /** A place on the closed wing: h from -1 (lower edge) to 1 (upper edge), z along it. */
    on = (h, z, rise) => {
      const [cx, cy, , rx, ry] = folded(z),
        lift = rise + pick(0.0016, 0.0012, 0),
        a = h * 1.35,
        n = norm([Math.cos(a) / rx, Math.sin(a) / ry, 0]);
      return { p: [cx + rx * Math.cos(a) + n[0] * lift, cy + ry * Math.sin(a) + n[1] * lift, z], n };
    },
    stout = ([x, y, z, rx, ry]) => [x + 0.001, y, z, rx * 1.1, ry * 1.14];
  lay(
    k,
    turned(
      limb(
        D === 2 ? FOLDED : (D ? [FOLDED[0], FOLDED[1], FOLDED[3], FOLDED[5]] : [FOLDED[1], FOLDED[3], FOLDED[5]]).map(stout),
        pick(4, 6, 9),
        pick(2, 3, 7),
      ),
    ),
    {
      kind: 'fur',
      bones,
      paint: () => C.black,
      flow: () => [0, 0, -1],
      rough: 0.12,
      aux: 1,
      wind: 0,
      snow: 0.5,
    },
  );
  const lie = (n, h0, h1, z0, z1, len, w, lift, tone, metal, { end = 0.25, short = 0.9, both = false } = {}) => {
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0.5,
        h = lerp(h0, h1, t),
        z = lerp(z0, z1, t),
        l = len * lerp(1, short, t),
        a = on(h, z, lift),
        e = on(lerp(h, end, 0.4), z - l, lift * 0.6 + 0.0006),
        raw = vane(a.p, [e.p[0] - a.p[0], e.p[1] - a.p[1], e.p[2] - a.p[2]], a.n, l, round(w, 0.6, 0.3), {
          segs: pick(1, 2, 3),
          cols: pick(1, 1, 2),
          both,
          camber: 0.22,
          sag: -0.01,
        });
      lay(k, turned(raw), {
        kind: 'leaf',
        bones,
        rough: 0.6,
        snow: 0.5,
        paint: typeof tone === 'function' ? (x, y, q, v) => tone(raw.u[v], raw.e[v]) : () => tone,
        shade: (x, y, q, v) => lerp(0.84, 1.04, raw.u[v]),
        loft: () => 0,
        metal,
        phase: (i * 0.23 + len * 9) % 1,
      });
    }
  };
  lie(
    pick(1, 3, 5),
    -0.35,
    0.5,
    -0.012,
    -0.02,
    0.05,
    pick(0.005, 0.0038, 0.003),
    0.0003,
    (u) => mix3(C.black, C.blue, 0.5 * ss(0.8, 0.2, u)),
    0.35,
    { both: true },
  ); // the hand
  lie(pick(2, 5, 8), -0.95, 0.95, 0.007, -0.004, 0.036, pick(0.0066, 0.0042, 0.0032), 0.0007, flight, SHEEN); //  the blue
  if (D) lie(pick(0, 5, 8), -0.98, 0.7, 0.0145, 0.0105, 0.0165, pick(0, 0.0038, 0.0029), 0.0012, C.blue, SHEEN * 0.8);
  if (D) lie(pick(0, 0, 7), -1, 0.55, 0.0205, 0.0165, 0.0115, 0.0026, 0.0017, C.black, 0);
  lie(pick(2, 4, 7), 0.42, 1.22, 0.0195, 0.017, 0.0285, pick(0.0062, 0.0044, 0.0034), 0.0022, C.white, 0, { end: 0.8, short: 1.12 }); // the shoulder
}
/** Long and in steps: the two in the middle are the longest and lie on top. */
function tail(k, D, pick) {
  const N = pick(3, 5, 6),
    len = [0.107, 0.099, 0.087, 0.073, 0.058, 0.045],
    tone = (u, f) => {
      let c = mix3(C.teal, C.green, ss(0.1, 0.5, u));
      c = mix3(c, C.violet, ss(0.62, 0.78, u) * 0.9);
      return mix3(c, C.blue, ss(0.86, 0.96, u) * (f ? 0.6 : 0.9));
    };
  for (let i = N - 1; i >= 0; i--)
    for (const s of [1, -1]) {
      const f = N === 6 ? i : (i * 5) / (N - 1),
        t = f / 5,
        l = lerp(len[Math.floor(f)], len[Math.ceil(f)], f % 1),
        deg = s * (0.6 + 6.2 * t),
        raw = vane(
          [s * (0.0011 + 0.0022 * t), 0.0531 - 0.00055 * f, -0.036 + 0.002 * t],
          [Math.sin(deg * RAD), -0.004, -Math.cos(deg * RAD)],
          [s * (0.1 + 0.22 * t), 1, 0],
          l,
          round(pick(0.0062, 0.0054, 0.0052), 0.55, 0.3, 9),
          {
            segs: pick(3, 5, 9),
            cols: pick(1, 2, 4),
            camber: 0.12,
            lead: 0.5 * t * s,
            bend: 0.02 * s * t,
            both: true,
          },
        );
      lay(k, raw, {
        kind: 'leaf',
        bones: (x, y, z) => {
          const e = ss(-0.058, -0.1, z),
            q = 0.8 * t + 0.1;
          return blend([B.tail, (1 - e) * (1 - q)], [B[s > 0 ? 'tailL' : 'tailR'], q], [B.tail2, e * (1 - q)]);
        },
        paint: (x, y, z, v) => (raw.face[v] > 0 ? tone(raw.u[v], f) : C.soot),
        shade: (x, y, z, v) => lerp(0.8, 1.04, raw.u[v]),
        loft: () => 0,
        metal: SHEEN,
        rough: 0.6,
        phase: (f * 0.31 + (s > 0 ? 0.1 : 0.55)) % 1,
        snow: 0.4,
      });
    }
  if (D)
    for (const [n, y, l, up] of [
      [pick(0, 3, 5), 0.0556, 0.02, 1],
      [pick(0, 2, 4), 0.0488, 0.022, -1],
    ])
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
        lay(
          k,
          vane(
            [0.0036 * t, y - up * 0.0013 * t * t, -0.0275],
            [0.1 * t, -0.1 * up, -1],
            norm([0.4 * t, up, 0]),
            l,
            round(pick(0, 0.0042, 0.003)),
            { segs: pick(1, 2, 3) },
          ),
          {
            kind: 'leaf',
            bones: B.tail,
            paint: () => C.black,
            loft: () => 0,
            rough: 0.6,
            phase: (i * 0.37) % 1,
            snow: 0.3,
          },
        );
      }
}
/** Long black legs and black feet: three toes before, one behind. */
function foot(k, D, s, pick) {
  const c = s > 0 ? 'L' : 'R',
    x = s * 0.0096,
    seg = pick(3, 4, 7),
    o = { kind: 'skin', rough: 0.42, phase: 0.2, snow: 0.1, paint: () => C.leg };
  lay(
    k,
    limb(
      [
        [x, 0.031, -0.0032, 0.0026, 0.0028],
        [x, 0.0242, -0.0072, 0.0016, 0.0018],
        [x, 0.0215, -0.0068, 0.0015, 0.0016],
        [x, 0.012, -0.0026, 0.0012, 0.0013],
        [x, 0.0034, 0.0012, 0.0014, 0.0016],
      ],
      seg,
      pick(2, 5, 11),
    ),
    {
      ...o,
      bones: (a, y) => {
        const e = ss(0.0262, 0.0215, y);
        return blend([B[`leg${c}`], 1 - e], [B[`shin${c}`], e]);
      },
    },
  );
  if (!D) return;
  for (const [a, l, up] of [
    [-0.5, 0.0118, 0],
    [0, 0.0142, 0],
    [0.5, 0.0118, 0],
    [Math.PI, 0.0105, 0],
  ]) {
    const at = (u, r2, y) => [x + Math.sin(a) * l * u, y + up, 0.0014 + Math.cos(a) * l * u, r2, r2],
      F = B[`foot${c}`],
      T = a > 2 ? F : B[`toes${c}`],
      bend = (px, py, pz) => (Math.hypot(px - x, pz - 0.0014) > 0.003 ? [[T, 1]] : [[F, 1]]);
    lay(k, limb([at(0, 0.0013, 0.0028), at(0.3, 0.0012, 0.0021), at(0.6, 0.00105, 0.0012), at(0.86, 0.0009, 0.001)], seg, pick(1, 3, 6)), {
      ...o,
      bones: bend,
    });
    if (D === 2)
      lay(k, limb([at(0.84, 0.0008, 0.0011), at(1.0, 0.0006, 0.0014), at(1.16, 0.0001, 0.0002)], 5, 4), { ...o, rough: 0.25, bones: T });
  }
}
