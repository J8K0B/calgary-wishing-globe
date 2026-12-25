import { Vector3 } from 'three';
import { lerp, makeRng, smoothstep as ss } from '../../../core/random.js';
import { limb, through } from '../lib/sculpt.js';
import { Flesh, flowField, mix3 } from './flesh.js';
import { lock } from './hair.js';
import { closed, cross, ear, eyeAxes, eyeball, lay, lid, mirrored, norm, pose, turned } from './parts.js';
import { bump, hide, plant, tuft } from './pelt.js';

// A white-tailed jackrabbit in her winter coat. People here say "white rabbit", but she is a hare: brown all summer, white when the snow comes, all but the black
// ends of her ears. Built as she sits, on her long hind feet, for that is how one sees her. Nose toward +z, feet at y = 0, left is +x.
const TILT = 0.26,
  cT = Math.cos(TILT),
  sT = Math.sin(TILT),
  POLL = [0, 0.1425, 0.05];
/** A point of the head: s along the face toward the nose, up from its axis, x to the left. */
const K = 1.1, // her head is a little too big for her, as it is in every picture book
  F = (s, up, x = 0) => [x * K, POLL[1] + K * (cT * up - sT * s), POLL[2] + K * (cT * s + sT * up)];
const unF = (x, y, z) => {
  const dy = (y - POLL[1]) / K,
    dz = (z - POLL[2]) / K;
  return [cT * dz - sT * dy, cT * dy + sT * dz, x / K];
};
const headward = (s, up, x = 0) => F(s, up, x).map((q, i) => q - POLL[i]);
const EYE_R = 0.0076,
  eyeAt = (s) => F(0.0265, 0.0108, s * 0.0137),
  EYE_OUT = [0.93, 0.16, 0.34], // she sees nearly all round
  SLIT = [-0.3, -0.24, 0.92],
  EAR = 0.112, //  how long they are
  earAt = (s) => F(0.0015, 0.0142, s * 0.0078),
  EAR_W = 0.0168,
  EAR_Y = norm([0.2, 0.97, -0.1]);
export const HARE_HINGE = [1, -1].map(
  (s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]).h),
);
export const HARE_NOSE = F(0.0625, 0.0012);

const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.062, -0.05]],
  spine: ['hips', [0, 0.08, -0.018]],
  chest: ['spine', [0, 0.082, 0.018]],
  neck: ['chest', [0, 0.101, 0.035]],
  head: ['neck', POLL],
  nose: ['head', F(0.05, -0.001)],
  tail: ['hips', [0, 0.054, -0.083]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  const a = earAt(s);
  BONES[`lid${c}`] = ['head', eyeAt(s)];
  BONES[`ear${c}`] = ['head', a];
  BONES[`tip${c}`] = [`ear${c}`, a.map((q, i) => q + EAR_Y[i] * (i ? 1 : s) * EAR * 0.45)];
}
for (const [s, c] of [
  [1, 'l'],
  [-1, 'r'],
]) {
  BONES[`f${c}1`] = ['chest', [s * 0.0195, 0.082, 0.033]];
  BONES[`f${c}2`] = [`f${c}1`, [s * 0.0212, 0.0555, 0.0325]];
  BONES[`f${c}3`] = [`f${c}2`, [s * 0.0198, 0.0165, 0.0468]];
  BONES[`h${c}1`] = ['hips', [s * 0.024, 0.071, -0.049]];
  BONES[`h${c}2`] = [`h${c}1`, [s * 0.0345, 0.037, 0.006]];
  BONES[`h${c}3`] = [`h${c}2`, [s * 0.0325, 0.0125, -0.057]];
  BONES[`h${c}4`] = [`h${c}3`, [s * 0.0325, 0.0068, -0.004]];
}
export const HARE_BONES = BONES;
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])); // makeRig keeps this order

// ---- the sculpture ------------------------------------------------------------------------------
const NECK = [
  [0, 0.088, 0.027, 0.0265, 0.032],
  [0, 0.112, 0.039, 0.0212, 0.0262],
  [0, 0.135, 0.0475, 0.0168, 0.0205],
];
const neck = (c) =>
  c.chain(NECK, {
    bones: [
      [0, B.chest],
      [1, B.neck],
      [2, B.head],
    ],
    blend: 0.018,
    skinBlend: 0.024,
  });
function bodyClay() {
  const c = new Flesh({ blend: 0.016, color: 'snow' });
  c.chain(
    [
      [0, 0.049, -0.077, 0.0195, 0.0205],
      [0, 0.0655, -0.062, 0.031, 0.034],
      [0, 0.0735, -0.034, 0.0362, 0.0402],
      [0, 0.0752, -0.004, 0.0345, 0.0385],
      [0, 0.0775, 0.02, 0.0305, 0.0355],
      [0, 0.082, 0.036, 0.0245, 0.0305],
    ],
    {
      bones: [
        [0, B.hips],
        [1.1, B.hips],
        [2.5, B.spine],
        [4, B.chest],
        [5, B.chest],
      ],
      blend: 0.02,
      skinBlend: 0.026,
      sub: 5,
    },
  );
  neck(c);
  for (const [s, l] of [
    [1, 'l'],
    [-1, 'r'],
  ]) {
    // the haunch: most of what a hare is
    c.spindle([s * 0.02, 0.09, -0.066], [s * 0.0325, 0.026, 0.008], 0.0335, {
      flat: 0.46,
      belly: 0.5,
      bone: B[`h${l}1`],
      blend: 0.013,
      skinBlend: 0.018,
    });
    c.chain(
      [
        [s * 0.0345, 0.035, 0.0045, 0.0092, 0.0132],
        [s * 0.0338, 0.0225, -0.026, 0.0076, 0.0102],
        [s * 0.0326, 0.0125, -0.053, 0.0062, 0.0074],
      ],
      {
        bones: [
          [0, B[`h${l}2`]],
          [2, B[`h${l}2`]],
        ],
        blend: 0.007,
        skinBlend: 0.01,
      },
    );
    // a foot like a snowshoe
    c.chain(
      [
        [s * 0.0325, 0.0125, -0.0572, 0.0066, 0.0078],
        [s * 0.0325, 0.0084, -0.036, 0.0072, 0.0068],
        [s * 0.0325, 0.0074, -0.006, 0.0088, 0.0068],
        [s * 0.0325, 0.0066, 0.0125, 0.0082, 0.0058],
      ],
      {
        bones: [
          [0, B[`h${l}3`]],
          [1.6, B[`h${l}3`]],
          [2.3, B[`h${l}4`]],
          [3, B[`h${l}4`]],
        ],
        blend: 0.005,
        skinBlend: 0.008,
      },
    );
    c.chain(
      [
        [s * 0.0195, 0.086, 0.032, 0.0125, 0.0185],
        [s * 0.0212, 0.0605, 0.0335, 0.0088, 0.0122],
        [s * 0.0205, 0.0375, 0.0402, 0.0064, 0.0076],
        [s * 0.0198, 0.018, 0.0465, 0.0057, 0.0063],
        [s * 0.0198, 0.0066, 0.0535, 0.0068, 0.0058],
      ],
      {
        bones: [
          [0, B[`f${l}1`]],
          [0.8, B[`f${l}1`]],
          [1.4, B[`f${l}2`]],
          [2.6, B[`f${l}2`]],
          [3.3, B[`f${l}3`]],
          [4, B[`f${l}3`]],
        ],
        blend: 0.009,
        skinBlend: 0.012,
      },
    );
  }
  c.ball([0, 0.0545, -0.0885], 0.0135, { scale: [0.86, 1.1, 0.9], bone: B.tail, blend: 0.006, skinBlend: 0.008 });
  return c;
}
function headClay() {
  const c = new Flesh({ blend: 0.009, color: 'snow' });
  neck(c);
  c.chain(
    [
      [...F(-0.004, 0.0038), 0.0146 * K, 0.0162 * K],
      [...F(0.0125, 0.0062), 0.0172 * K, 0.0192 * K],
      [...F(0.0295, 0.0045), 0.0154 * K, 0.0178 * K],
      [...F(0.043, 0.0014), 0.0118 * K, 0.0148 * K],
      [...F(0.0522, -0.0004), 0.0094 * K, 0.0118 * K],
    ],
    {
      bones: [
        [0, B.head],
        [4, B.head],
      ],
      blend: 0.012,
      sub: 5,
    },
  );
  for (const s of [1, -1]) {
    c.ball(F(0.0195, -0.008, s * 0.0088), 0.0122 * K, { bone: B.head, blend: 0.01 }); // the cheek
    c.ball(F(0.0255, 0.0142, s * 0.0098), 0.0084 * K, { bone: B.head, blend: 0.006 }); // the brow over the eye
    c.ball(F(0.0522, -0.0044, s * 0.0052), 0.0083 * K, { bone: B.nose, blend: 0.005, skinBlend: 0.006 }); // where the whiskers grow
    c.ball(eyeAt(s), EYE_R * 1.02, { cut: true, blend: 0.0035 });
  }
  c.ball(F(0.0445, -0.0132), 0.0072 * K, { bone: B.head, blend: 0.006 });
  c.ball(F(0.0562, 0.0034), 0.0062 * K, { scale: [1.1, 0.8, 0.8], bone: B.nose, blend: 0.005, skinBlend: 0.006 });
  return c;
}
// the head begins where the neck is halfway up
const SEAM = (y, z) => y * 0.93 + z * 0.37,
  CUT = 0.116 * 0.93 + 0.041 * 0.37;

const C = {
  white: [232, 228, 219],
  buff: [190, 168, 134],
  shade: [212, 204, 192],
  back: [198, 182, 157],
  black: [24, 20, 21],
  pink: [206, 170, 158],
  rim: [58, 44, 38],
};
/** White, but not the white of snow: along the back and on the face the summer still shines through. */
function coatOf(x, y, z, i, nx = 0, ny = 1, nz = 0) {
  let c = mix3(C.white, C.back, 0.85 * ss(0.2, 0.9, ny) * ss(0.07, 0.1, y));
  c = mix3(c, C.buff, 0.34 * bump(z, 0.004, 0.05) * bump(Math.abs(x), 0.03, 0.014) * bump(y, 0.078, 0.03));
  return mix3(c, C.shade, 0.6 * ss(0.03, 0.01, y));
}
function faceOf(x, y, z, i, nx = 0, ny = 1, nz = 0) {
  const [s, up] = unF(x, y, z),
    e = eyeAt(1),
    d = Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]);
  let c = mix3(C.white, C.back, 0.7 * ss(0.2, 0.9, ny));
  c = mix3(c, C.buff, 0.72 * ss(0.016, 0.05, s) * ss(-0.005, 0.006, up)); // the bridge of the nose
  c = mix3(c, C.white, 0.9 * ss(EYE_R * 2.15, EYE_R * 1.55, d)); // a pale ring round the eye
  c = mix3(c, C.rim, 0.3 * ss(EYE_R * 1.1, EYE_R * 0.97, d));
  return mix3(c, C.white, 0.8 * ss(-0.004, -0.009, up));
}
const greyOf = (x, y, z) => 0.42 * ss(0.07, 0.1, y) * ss(0.04, 0.012, Math.abs(x));
const greyFace = (x, y, z) => {
  const [s, up] = unF(x, y, z);
  return 0.3 * ss(0.002, 0.014, up) * ss(0.04, 0.02, s);
};

const FLOW = flowField([
  [0, 0.11, 0.0, 0, 0, -1],
  [0.03, 0.09, 0.01, 0.05, -0.35, -1],
  [0.034, 0.075, -0.03, 0.05, -0.6, -0.9],
  [0.034, 0.045, -0.02, 0, -0.75, -0.6],
  [0.02, 0.06, -0.085, 0, -0.9, -0.5],
  [0, 0.09, 0.062, 0, -1, 0.1],
  [0.015, 0.05, 0.05, 0, -1, 0.1],
  [0.02, 0.02, 0.05, 0, -1, 0.2],
  [0.0325, 0.01, -0.03, 0, -0.1, 1],
  [0, 0.04, 0.0, 0, -0.2, -1],
  ...[
    [0.055, 0.004, 0.004],
    [0.04, 0.014, 0.005],
    [0.02, 0.02, 0.006],
  ].map(([s, up, x]) => [...F(s, up, x), ...headward(-1, 0.1, 0.2)]),
  ...[
    [0.05, -0.006, 0.009],
    [0.025, -0.006, 0.018],
    [0.006, -0.004, 0.017],
  ].map(([s, up, x]) => [...F(s, up, x), ...headward(-1, -0.4, 0.4)]),
]);

// ---- the build ----------------------------------------------------------------------------------
let moulds = null;
const mould = () => (moulds ??= { body: bodyClay(), head: headClay() });
export const dropHare = () => {
  moulds = null;
};

export function buildHare(k) {
  const D = k.d,
    { body, head } = mould(),
    r = makeRng('hare'),
    pick = (...a) => a[D];
  const c0 = pick(0.0185, 0.0108, 0.005),
    c1 = pick(0.0125, 0.0078, 0.0036);
  const below = (y, z) => SEAM(y, z) < CUT + c0 * 0.55;
  if (D)
    hide(k, body, {
      cell: c0,
      lo: [-0.054, 0, -0.104],
      hi: [0.054, 0.142, 0.075],
      keep: (x, y, z) => below(y, z) && !(z > 0.05 && y > 0.125),
      paint: coatOf,
      grey: greyOf,
      flow: FLOW,
      long: 0.5,
      snow: 0.9,
      near: head,
    });
  else {
    hide(k, body, {
      cell: c0,
      lo: [-0.054, 0.03, -0.104],
      hi: [0.054, 0.142, 0.075],
      keep: (x, y, z) => below(y, z) && y > 0.026,
      paint: coatOf,
      flow: FLOW,
      long: 0.5,
      snow: 0.9,
      near: head,
    });
    for (const s of [1, -1])
      for (const rows of [
        [
          [0.0205, 0.056, 0.035, 0.0088, 0.011],
          [0.0198, 0.02, 0.046, 0.0062, 0.0066],
          [0.0198, 0.0045, 0.0555, 0.0072, 0.0062],
        ],
        [
          [0.0325, 0.022, -0.05, 0.0085, 0.0105],
          [0.0325, 0.007, -0.03, 0.0085, 0.0068],
          [0.0325, 0.0055, 0.014, 0.0088, 0.0055],
        ],
      ]) {
        const raw = limb(rows, 4, 3);
        lay(k, s > 0 ? raw : mirrored(raw), {
          kind: 'fur',
          bones: (x, y, z) => body.bonesAt(x, y, z),
          paint: coatOf,
          flow: FLOW,
          rough: 0.25,
          aux: 1,
          snow: 0.5,
          wind: 0,
        });
      }
  }
  const fine = { lo: [-0.034, 0.095, 0.01], hi: [0.034, 0.184, 0.132], paint: faceOf, flow: FLOW, near: body },
    above = (y, z) => SEAM(y, z) > CUT - c1 * 0.55,
    face = (x, y, z, m) => {
      const e = eyeAt(1);
      return unF(x, y, z)[0] > 0.042 + m || Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]) < EYE_R * 1.85 - m;
    };
  if (D === 2) {
    hide(k, head, { ...fine, cell: c1, keep: (x, y, z) => above(y, z) && !face(x, y, z, c1 * 0.7), grey: greyFace, long: 0.28, snow: 0.6 });
    hide(k, head, {
      ...fine,
      cell: 0.0022,
      keep: Object.assign((x, y, z) => face(x, y, z, 0), { zone: (x, y, z, q) => face(x, y, z, -q) }),
      long: 0.16,
      snow: 0,
      deep: 0.45,
    });
  } else hide(k, head, { ...fine, cell: c1, keep: (x, y, z) => above(y, z), long: 0.3, snow: 0.4 });

  for (const s of [1, -1]) {
    const c = s > 0 ? 'L' : 'R',
      at = eyeAt(s),
      A = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]);
    if (D) {
      lay(k, eyeball(at, EYE_R, A, pick(0, 2, 5), pick(0, 6, 14)), {
        kind: 'ice',
        color: 0xa8702a,
        bones: B.head,
        phase: 0.45,
        rough: 0.05,
        snow: 0,
      });
      const top = lid(at, EYE_R * 1.1, A, pick(0, 3, 9), pick(0, 2, 4), { from: 0.74, to: 2.5, half: 1.32, corner: 1.12 }),
        bot = lid(at, EYE_R * 1.07, { ...A, v: A.v.map((q) => -q) }, pick(0, 3, 9), pick(0, 1, 2), {
          from: 0.62,
          to: 1.7,
          half: 1.32,
          corner: 1.12,
        }),
        rim = (e) => (x, y, z, i) => mix3(C.rim, C.white, 0.95 * ss(0.05, 0.4, e.g[i * 2] / (EYE_R * 1.6)));
      lay(k, top, { kind: 'fur', bones: B[`lid${c}`], paint: rim(top), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
      lay(k, bot, { kind: 'fur', bones: B.head, paint: rim(bot), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
    }
    // the ears: as long as the face and half as long again, black at the end
    const e = ear(
        { len: EAR, w: EAR_W, roll: [3.4, 1.8], bend: 0.04, back: 0.06, fat: 0.52, thick: 0.1, tip: 0.24 },
        pick(2, 3, 7),
        pick(4, 6, 15),
      ),
      Y = [EAR_Y[0], EAR_Y[1], EAR_Y[2]],
      Z0 = [0.6, 0.02, 0.8],
      X = norm(cross(Y, Z0)),
      Z = cross(X, Y),
      root = earAt(1);
    // it ends round, not cut off
    const end = e.v.reduce((a, v, i) => (v > 0.975 ? [...a, i] : a), []),
      mid = [0, 2].map((t) => end.reduce((a, i) => a + e.p[i * 3 + t], 0) / end.length);
    for (const i of end) {
      e.p[i * 3] = lerp(e.p[i * 3], mid[0], 0.62);
      e.p[i * 3 + 1] += 0.0022;
      e.p[i * 3 + 2] = lerp(e.p[i * 3 + 2], mid[1], 0.62);
    }
    let m = pose(e, root, X, Y, Z);
    if (s < 0) m = mirrored(m);
    m = closed(m, pick(2, 3, 7), pick(4, 6, 15));
    const lo = B[`ear${c}`],
      hi = B[`tip${c}`];
    lay(k, m, {
      kind: 'fur',
      bones: (x, y, z, i) => {
        const w = ss(0.28, 0.66, e.v[i]);
        return [
          [lo, 1 - w],
          [hi, w],
        ];
      },
      paint: (x, y, z, i) => {
        const v = e.v[i],
          end = ss(0.75, 0.83, v);
        if (e.inner[i] === 1) {
          // skin in the middle of the cup, white down toward its edges
          const across = Math.abs(3 - 2 * (e.g[i * 2 + 1] / EAR_W + 0.5));
          return mix3(mix3(C.pink, C.white, 0.2 + 0.75 * ss(0.3, 0.95, across)), C.black, end);
        }
        return mix3(mix3(C.white, C.buff, e.inner[i] ? 0.1 : 0.8 * bump(v, 0.45, 0.42)), C.black, end);
      },
      flow: () => (s > 0 ? Y : [-Y[0], Y[1], Y[2]]),
      rough: 0.18,
      aux: 1,
      wind: 0,
      snow: 0,
    });
    if (D === 2) {
      for (let i = 0; i < 7; i++) {
        // down where the ear begins
        const v = 0.015 + 0.035 * (i % 3),
          x0 = lerp(-0.0075, 0.0075, i / 6),
          q = (j) => {
            const p = [0, 1, 2].map(
              (t) => root[t] + Y[t] * (v + 0.13 * j) * EAR + X[t] * x0 * (1 - 0.35 * j) + Z[t] * (0.0062 - 0.0016 * j),
            );
            if (s < 0) p[0] *= -1;
            return [...p, ...(s > 0 ? Z : [-Z[0], Z[1], Z[2]])];
          };
        tuft(k, [q(0), q(0.5), q(1)], 0.0021, 0.0006, { bones: lo, paint: () => C.white, dark: 0.92 });
      }
      for (let i = 0; i < 6; i++) {
        // whiskers
        const a = F(0.0545 - 0.0024 * (i % 3), -0.003 - 0.0022 * (i % 2), s * 0.0114),
          len = 0.026 + 0.006 * (i % 3),
          d = norm([s * 0.9, 0.12 * (i - 2.5) * 0.5, -0.12 - 0.08 * i]),
          P = [0, 0.5, 1].map((u) => [a[0] + d[0] * len * u, a[1] + d[1] * len * u - 0.005 * u * u, a[2] + d[2] * len * u, 0, 1, 0]);
        lay(k, lock(P, 0.00016, 0.00016, { sides: 3 }), {
          kind: 'wool',
          color: i % 3 ? 0xd8d0c4 : 0x7d726a,
          bones: B.nose,
          wind: 0,
          snow: 0,
        });
      }
    }
  }
  if (D) {
    // the nose is a small Y, and never quite still
    const N = F(0.0607, 0.0026),
      Y = norm(headward(1, 0.25)),
      Q = turned(
        [
          [0.0002, 0.0024],
          [0.0025, 0.0018],
          [0.0039, 0],
          [0.0028, -0.0018],
        ],
        pick(0, 6, 12),
        { flat: 0.62 },
      );
    lay(k, pose(Q, [N[0], N[1], N[2] - 0.0002], [1, 0, 0], Y, norm(cross([1, 0, 0], Y))), {
      kind: 'skin',
      color: 0xb97f76,
      bones: B.nose,
      rough: 0.5,
      phase: 0.2,
      snow: 0,
    });
    if (D === 2) {
      for (const s of [1, -1]) {
        const P = [
          [0.0618, 0.0006, 0.0003],
          [0.0608, -0.0058, 0.0003],
          [0.0568, -0.0106, 0.0036],
        ].map(([a, b, x]) => [...F(a, b, s * x), ...headward(0.9, -0.3)]);
        lay(k, lock(P, 0.0003, 0.00022, { sides: 3 }), { kind: 'wool', color: 0x86635a, bones: B.nose, wind: 0, snow: 0 });
        const P2 = [
          [0.0632, 0.0024, 0.0008],
          [0.0622, 0.0038, 0.0028],
          [0.0594, 0.0036, 0.0046],
        ].map(([a, b, x]) => [...F(a, b, s * x), ...headward(0.9, 0.3)]);
        lay(k, lock(P2, 0.00042, 0.00034, { sides: 3 }), { kind: 'wool', color: 0x5a3c35, bones: B.nose, wind: 0, snow: 0 });
      }
    }
  }
  fluff(k, D, body, head, r, pick);
}

/** The winter coat where it stands away from her: breast, cheeks, haunches, the powder puff behind. */
function fluff(k, D, body, head, r, pick) {
  if (!D) return;
  const few = D === 1 ? 0.28 : 1,
    broad = D === 1 ? 2 : 1,
    on = (clay, p, d, o) =>
      plant(k, clay, p, d, {
        steps: 2,
        others: [clay === head ? body : head],
        paint: clay === head ? faceOf : coatOf,
        dark: 0.93,
        thick: 0.4,
        lift: 0.0012,
        ...o,
        w: o.w * broad,
      }),
    row = (n, f) => {
      const N = Math.max(2, Math.round(n * few));
      for (let i = 0; i < N; i++) f(i / (N - 1), i);
    };
  // breast and throat
  for (let j = 0, rows = pick(0, 2, 6); j < rows; j++)
    for (let i = 0, n = pick(0, 2, 5); i < n; i++) {
      const v = j / (rows - 1),
        x = (i + (j % 2) * 0.5 - (n - 0.5) / 2) / n,
        clay = v < 0.25 ? head : body,
        from = through(
          [
            [0, 0.128, 0.046],
            [0, 0.108, 0.038],
            [0, 0.086, 0.03],
            [0, 0.068, 0.024],
          ],
          v,
        ),
        p = clay.cast(from, [x * 1.9, -0.35, 1], -0.0014);
      on(clay, p, [x * 0.7, -1, 0.4 - 0.4 * v], { len: 0.019 * r.range(0.85, 1.2), w: 0.0044 });
    }
  // along the back
  row(20, (u, i) => {
    const x = (i % 3) - 1,
      p = body.cast([0, 0.08, lerp(0.026, -0.074, u)], [x * 0.6 + r.range(-0.1, 0.1), 1, 0], -0.0014);
    on(body, p, [x * 0.12, 0.16, -1], { len: 0.02 * r.range(0.8, 1.2), w: 0.0044, grey: 0.25 });
  });
  for (const s of [1, -1]) {
    row(9, (u) => {
      const a = lerp(0.1, 1.9, u),
        [, dy, dz] = headward(0, -Math.sin(a - 0.4)),
        p = head.cast(F(0.004 - 0.003 * u, -0.003, 0), [s * Math.cos(a - 0.4), dy, dz], -0.0014);
      on(head, p, [s * 0.5, -0.4 - 0.5 * u, -0.7], { len: 0.0155 * r.range(0.85, 1.15), w: 0.0036 });
    });
    // the haunch, and the edge where it lies on the flank
    row(18, (u, i) => {
      const a = lerp(-0.4, 3.0, u),
        q = 0.45 + 0.4 * ((i * 0.618) % 1),
        from = [s * 0.02, 0.058 + Math.sin(a) * 0.03 * q, -0.029 - Math.cos(a) * 0.036 * q],
        p = body.cast(from, [s, 0.05, 0], -0.0014);
      on(body, p, [s * 0.12, -0.62, -0.75], { len: 0.0185 * r.range(0.8, 1.2), w: 0.0042 });
    });
    row(7, (u) => {
      const p = body.cast([s * 0.012, 0.05, lerp(0.03, -0.07, u)], [s * 0.7, -1, 0], -0.0014);
      on(body, p, [s * 0.15, -0.5, -0.8], { len: 0.0155 * r.range(0.8, 1.2), w: 0.004 });
    });
    // hair between the toes: she walks on top of the snow
    if (D === 2)
      for (const [x, y, z, n, l] of [
        [0.0325, 0.0052, 0.0135, 4, 0.0078],
        [0.0198, 0.005, 0.0555, 3, 0.006],
      ])
        for (let i = 0; i < n; i++) {
          const a = lerp(-0.85, 0.85, i / (n - 1)),
            o = [s * x + Math.sin(a) * 0.0058, y, z + Math.cos(a) * 0.0028 - 0.002],
            P = [0, 0.5, 1].map((u) => [
              o[0] + Math.sin(a) * l * u * 0.7,
              o[1] + 0.0008 - 0.003 * u * u,
              o[2] + Math.cos(a) * l * u,
              0,
              1,
              0.2,
            ]);
          tuft(k, P, 0.0027, 0.0021, { bones: body.bonesAt(s * x, y + 0.002, z), paint: () => C.shade, dark: 0.92 });
        }
  }
  // the tail
  row(26, (u, i) => {
    const a = i * 2.4,
      e = Math.sqrt(u) * 1.35,
      d = [Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e) + 0.25, -Math.cos(e)],
      o = [0, 0.0545, -0.087];
    const P = [0, 0.5, 1].map((t) => [...o.map((q, j) => q + d[j] * (0.0095 + 0.015 * t) - (j === 1 ? 0.002 * t * t : 0)), ...norm(d)]);
    tuft(k, P, 0.0046 * broad, 0.0024, { bones: B.tail, paint: () => [240, 237, 230], dark: 0.9 });
  });
}
