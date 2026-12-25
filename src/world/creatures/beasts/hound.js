import { Vector3 } from 'three';
import { clamp, smoothstep as ss, lerp, makeRng, TAU } from '../../../core/random.js';
import { Flesh, flowField, mix3 } from './flesh.js';
import { lay, pose, mirrored, norm, cross, eyeAxes, eyeball, lid, turned } from './parts.js';
import { bump, hide, mark, plant, tuft } from './pelt.js';
import { through, strand, limb, grid } from '../lib/sculpt.js';

// The hound: a great white shaggy dog, as high as a grown-up's belt and twice as wide, with brown ears down to his chin, one brown eye patch, a brown saddle and a
// bell on his collar. Nose toward +z, feet at y = 0, left is +x. His tongue is not in here: it has a life, and a file, of its own (tongue.js).
const TILT = 0.16,
  cT = Math.cos(TILT),
  sT = Math.sin(TILT);
const POLL = [0, 0.318, 0.15];
/** A point of the head: s along the face toward the nose, up from its axis, x to the left. */
export const F = (s, up, x = 0) => [x, POLL[1] - sT * s + cT * up, POLL[2] + cT * s + sT * up];
const unF = (x, y, z) => {
  const dy = y - POLL[1],
    dz = z - POLL[2];
  return [cT * dz - sT * dy, cT * dy + sT * dz, x];
};
const headward = (s, up, x = 0) => F(s, up, x).map((q, i) => q - POLL[i]); // a direction in the frame of the head
const EYE_R = 0.0092,
  eyeAt = (s) => F(0.0585, 0.0175, s * 0.0238),
  EYE_OUT = [0.5, 0.14, 0.86],
  SLIT = [-0.46, 0.12, 0.42], // the outer corners hang a little: nobody can be cross with him
  NOSE = [0.137, 0.0035];
export const HOUND_HINGE = [1, -1].map(
  (s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]).h),
);
export const HOUND_MOUTH = [0, -sT, cT, cT * POLL[2] - sT * POLL[1] + 0.03]; // the plane across the head at the corner of the mouth
/** Where the tongue lies: its root, and the place where it leaves over the lower lip. Both belong to the jaw. */
export const TONGUE_ROOT = F(0.03, -0.0205),
  TONGUE_LIP = F(0.1255, -0.0225);

const EAR = [-0.004, 0.0285, 0.0365]; // s, up, x of its root
const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.222, -0.12]],
  spine: ['hips', [0, 0.232, -0.04]],
  chest: ['spine', [0, 0.226, 0.046]],
  neck: ['chest', [0, 0.25, 0.098]],
  neck2: ['neck', [0, 0.284, 0.128]],
  head: ['neck2', POLL],
  jaw: ['head', F(0.008, -0.022)],
  tail: ['hips', [0, 0.234, -0.168]],
  tail2: ['tail', [0, 0.242, -0.21]],
  tail3: ['tail2', [0, 0.252, -0.252]],
  tail4: ['tail3', [0, 0.264, -0.293]],
  tail5: ['tail4', [0, 0.278, -0.332]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`ear${c}`] = ['head', F(EAR[0], EAR[1], s * EAR[2])];
  BONES[`flap${c}`] = [`ear${c}`, F(EAR[0] + 0.002, EAR[1] - 0.044, s * (EAR[2] + 0.0265))];
  BONES[`eye${c}`] = ['head', eyeAt(s)];
  BONES[`lid${c}`] = ['head', eyeAt(s)];
}
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
])
  BONES[`ham${c}`] = ['hips', [s * 0.036, 0.204, -0.118]];
for (const [s, c] of [
  [1, 'l'],
  [-1, 'r'],
]) {
  BONES[`f${c}1`] = ['chest', [s * 0.042, 0.196, 0.078]];
  BONES[`f${c}2`] = [`f${c}1`, [s * 0.0465, 0.144, 0.048]];
  BONES[`f${c}3`] = [`f${c}2`, [s * 0.0455, 0.058, 0.056]];
  BONES[`f${c}4`] = [`f${c}3`, [s * 0.0445, 0.023, 0.062]];
  BONES[`h${c}1`] = ['hips', [s * 0.042, 0.208, -0.126]];
  BONES[`h${c}2`] = [`h${c}1`, [s * 0.0535, 0.14, -0.086]];
  BONES[`h${c}3`] = [`h${c}2`, [s * 0.0515, 0.079, -0.157]];
  BONES[`h${c}4`] = [`h${c}3`, [s * 0.0505, 0.023, -0.137]];
}
export const HOUND_BONES = BONES;
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])); // makeRig keeps this order

export const SIT = { tilt: 0.9, drop: 0.148, back: 0.034 }; // when he sits: how far the hips lean back, sink and slide

// ---- the sculpture ------------------------------------------------------------------------------
// across and along, from the middle of the paw
const TOES = {
  f: [
    [-0.0122, 0.0862],
    [-0.0042, 0.0925],
    [0.0042, 0.0925],
    [0.0122, 0.0862],
  ],
  h: [
    [-0.0118, -0.1128],
    [-0.004, -0.107],
    [0.004, -0.107],
    [0.0118, -0.1128],
  ],
};
const NECK = [
  [0, 0.2, 0.074, 0.052, 0.062],
  [0, 0.236, 0.106, 0.047, 0.054],
  [0, 0.27, 0.13, 0.042, 0.046],
  [0, 0.302, 0.145, 0.037, 0.036],
];
const neck = (c) =>
  c.chain(NECK, {
    bones: [
      [0, B.chest],
      [1, B.neck],
      [2, B.neck2],
      [3, B.head],
    ],
    blend: 0.044,
    skinBlend: 0.05,
  });
function bodyClay() {
  const c = new Flesh({ blend: 0.034, color: 'wool' });
  c.ball([0, 0.192, 0.044], 0.079, { scale: [0.92, 1.0, 1.1], bone: B.chest, skinBlend: 0.06 });
  c.ball([0, 0.197, -0.028], 0.078, { scale: [0.92, 0.9, 1.3], bone: B.spine, blend: 0.045, skinBlend: 0.06 });
  c.ball([0, 0.199, -0.09], 0.07, { scale: [0.9, 0.86, 1.15], bone: B.spine, blend: 0.045, skinBlend: 0.06 });
  c.ball([0, 0.202, -0.13], 0.066, { scale: [0.88, 0.92, 0.86], bone: B.hips, blend: 0.042, skinBlend: 0.056 });
  // the back: broad and level, one could put a child on it
  c.chain(
    [
      [0, 0.244, 0.07, 0.034, 0.026],
      [0, 0.244, 0.01, 0.034, 0.024],
      [0, 0.242, -0.064, 0.032, 0.022],
      [0, 0.236, -0.146, 0.028, 0.024],
    ],
    {
      bones: [
        [0, B.chest],
        [1, B.chest],
        [2, B.spine],
        [3, B.hips],
      ],
      blend: 0.034,
    },
  );
  neck(c);
  c.ball([0, 0.2, 0.102], 0.05, { scale: [0.94, 1.22, 0.78], bone: B.chest, blend: 0.04, skinBlend: 0.05 }); // the breast
  c.both((s) => {
    const f = (i) => B[`f${s > 0 ? 'l' : 'r'}${i}`],
      h = (i) => B[`h${s > 0 ? 'l' : 'r'}${i}`],
      X = (x) => s * x;
    c.spindle([X(0.026), 0.24, 0.05], [X(0.043), 0.176, 0.084], 0.036, { flat: 0.6, belly: 0.6, bone: B.chest, blend: 0.03 });
    c.chain(
      [
        [X(0.041), 0.195, 0.076, 0.026, 0.04],
        [X(0.0462), 0.146, 0.05, 0.0225, 0.029],
        [X(0.0458), 0.104, 0.051, 0.0178, 0.0195],
        [X(0.0452), 0.06, 0.0555, 0.0165, 0.0172],
        [X(0.0445), 0.024, 0.0615, 0.0168, 0.0175],
      ],
      {
        bones: [
          [0, f(1)],
          [1, f(2)],
          [2.6, f(2)],
          [3, f(3)],
          [3.7, f(3)],
          [4, f(4)],
        ],
        blend: 0.03,
        skinBlend: 0.026,
      },
    );
    c.ball([X(0.0445), 0.0145, 0.07], 0.0192, { scale: [1.04, 0.8, 1.3], bone: f(4), blend: 0.012, skinBlend: 0.016 }); // paw
    for (const [a, b] of TOES.f)
      c.ball([X(0.0445) + a, 0.0096, b], 0.0084, { scale: [0.86, 1.04, 1.25], bone: f(4), blend: 0.0034, skinBlend: 0.006 });
    // thigh
    c.chain(
      [
        [X(0.034), 0.212, -0.126, 0.034, 0.052],
        [X(0.0475), 0.176, -0.112, 0.032, 0.052],
        [X(0.053), 0.138, -0.09, 0.0245, 0.035],
      ],
      { bone: h(1), blend: 0.032, skinBlend: 0.04 },
    );
    c.chain(
      [
        [X(0.0535), 0.14, -0.088, 0.023, 0.028],
        [X(0.0525), 0.108, -0.121, 0.0182, 0.0225],
        [X(0.0515), 0.079, -0.155, 0.0152, 0.0172],
        [X(0.051), 0.05, -0.148, 0.0142, 0.0156],
        [X(0.0505), 0.023, -0.138, 0.0156, 0.0164],
      ],
      {
        bones: [
          [0, h(2)],
          [1.5, h(2)],
          [2, h(3)],
          [3.6, h(3)],
          [4, h(4)],
        ],
        blend: 0.026,
        skinBlend: 0.025,
      },
    );
    c.ball([X(0.0515), 0.083, -0.162], 0.0112, { bone: h(3), blend: 0.011, skinBlend: 0.014 }); // hock
    c.ball([X(0.0505), 0.0145, -0.129], 0.0186, { scale: [1.04, 0.8, 1.3], bone: h(4), blend: 0.012, skinBlend: 0.016 });
    for (const [a, b] of TOES.h)
      c.ball([X(0.0505) + a, 0.0094, b], 0.008, { scale: [0.86, 1.04, 1.25], bone: h(4), blend: 0.0034, skinBlend: 0.006 });
  });
  c.chain(
    [
      [0, 0.229, -0.15, 0.027, 0.025],
      [0, 0.2355, -0.186, 0.021, 0.021],
      [0, 0.2425, -0.212, 0.0175, 0.0175],
    ],
    {
      bones: [
        [0, B.hips],
        [1, B.tail],
        [2, B.tail2],
      ],
      blend: 0.026,
    },
  );
  return c;
}
const rot = [TILT, 0, 0],
  h = (s, up, x, ...r) => [...F(s, up, x), ...r];
function headClay() {
  const c = new Flesh({ blend: 0.014, color: 'wool', bone: B.head, skinBlend: 0.026 });
  neck(c);
  // a broad skull, a step before the eyes, and a square muzzle
  c.chain(
    [
      h(-0.012, 0.004, 0, 0.0435, 0.0395),
      h(0.02, 0.009, 0, 0.0485, 0.0405),
      h(0.047, 0.003, 0, 0.0405, 0.0345),
      h(0.07, -0.005, 0, 0.0285, 0.0255),
      h(0.1, -0.007, 0, 0.0262, 0.0222),
      h(0.127, -0.0085, 0, 0.0232, 0.0192),
    ],
    { cap: 0.75, blend: 0.02 },
  );
  c.chain([h(0.05, 0.0155, 0, 0.02, 0.012), h(0.08, 0.0085, 0, 0.0138, 0.0085), h(0.128, 0.006, 0, 0.0108, 0.0065)], { blend: 0.012 }); // the bridge of the nose
  c.both((s) => {
    c.spindle(F(0.05, -0.012, s * 0.024), F(-0.016, -0.02, s * 0.041), 0.027, { flat: 0.8, belly: 0.62, blend: 0.02 }); // cheek
    c.ball(F(0.0525, 0.0305, s * 0.0205), 0.0122, { scale: [1.2, 0.72, 1.1], rot, blend: 0.012 }); // brow
    c.ball(eyeAt(s), EYE_R * 1.22, { blend: 0.007 });
    c.spindle(F(0.06, -0.0135, s * 0.0215), F(0.1345, -0.0178, s * 0.0142), 0.02, { flat: 0.62, belly: 0.56, blend: 0.011 }); // the lips hang over the jaw
    c.ball(F(0.124, -0.0102, s * 0.0122), 0.0126, { scale: [0.95, 0.9, 1.15], rot, blend: 0.007 }); // where the whiskers grow
  });
  c.ball(F(0.09, -0.0385), 0.0148, { scale: [0.92, 0.86, 3.3], rot, cut: true, blend: 0.005 }); // the roof of the mouth
  c.ball(F(NOSE[0] - 0.004, NOSE[1] - 0.001), 0.0105, { scale: [1.1, 0.86, 0.9], rot, blend: 0.006 });
  c.both((s) => {
    c.ball(
      eyeAt(s).map((q, i) => q + [s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]][i] * 0.0094),
      0.0101,
      { cut: true, blend: 0.0026 },
    );
  });
  return c;
}
/** The lower jaw. Closed, its upper half lies inside the lips. */
function jawClay() {
  const c = new Flesh({ blend: 0.009, color: 'wool', bone: B.jaw, skinBlend: 0.014 });
  c.chain([
    h(0.004, -0.0285, 0, 0.0285, 0.0135),
    h(0.045, -0.0335, 0, 0.0215, 0.011),
    h(0.085, -0.0335, 0, 0.0172, 0.0092),
    h(0.1155, -0.032, 0, 0.0148, 0.0078),
  ]);
  c.ball(F(0.088, -0.0192), 0.0135, { scale: [0.98, 0.56, 4], rot, cut: true, blend: 0.004 }); // a bed for the tongue
  return c;
}

// ---- colour -------------------------------------------------------------------------------------
const C = {
  brown: [112, 68, 42],
  dark: [66, 40, 28],
  black: [26, 20, 20],
  white: [235, 226, 208],
  warm: [216, 198, 168],
  gum: [96, 34, 36],
  haw: [176, 74, 66],
  inner: [168, 118, 96],
};
const SEAM = (y, z) => 0.8 * y + 0.6 * z,
  CUT = 0.3165; // height along the neck where head and body meet
/** How far a place is from the nearest brown spot; inside of one it is negative. The edges are not drawn with a compass. */
const rag = (x, y, z) =>
  0.0035 * Math.sin(x * 210 + z * 90) + 0.003 * Math.sin(z * 170 - y * 130 + 1.7) + 0.0018 * Math.sin(y * 330 + x * 140);
const spot = (x, y, z, [a, b, c], [p, q, r]) => {
  const u = (x - a) / p,
    v = (y - b) / q,
    w = (z - c) / r,
    l = Math.hypot(u, v, w);
  return (l - 1) * Math.min(p, q, r);
};
const spots = (x, y, z) =>
  Math.min(
    spot(x, y, z, [0.026, 0.262, -0.05], [0.066, 0.056, 0.062]),
    spot(x, y, z, [-0.052, 0.222, -0.142], [0.04, 0.038, 0.034]),
    spot(x, y, z, [0, 0.24, -0.198], [0.05, 0.05, 0.03]),
  ) + rag(x, y, z);
const face = (s, up, x) =>
  Math.min(
    spot(s, up, x, [0.026, 0.016, 0.04], [0.05, 0.037, 0.031]), // one eye, and up to the ear
    spot(s, up, x, [-0.006, 0.026, -0.046], [0.024, 0.02, 0.018]),
  ) +
  rag(s, up, x) * 0.7;
const coatOf = () => C.brown;
/** Distance to what is not white: the spots, and on the head the lips and the rims of the eyes. */
const whiteness = (x, y, z) => {
  const [s, up] = unF(x, y, z);
  if (SEAM(y, z) < CUT - 0.012) return spots(x, y, z);
  const e = eyeAt(1),
    d = Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]);
  return Math.min(face(s, up, x), d - 0.0118, s > 0.034 ? up + 0.0312 : 1, Math.hypot(s - NOSE[0] + 0.001, up - NOSE[1], x) - 0.0112);
};
const white = (x, y, z) => mark(whiteness(x, y, z));
function faceOf(x, y, z, i, nx = 0, ny = 0, nz = 0) {
  const [s, up] = unF(x, y, z),
    e = eyeAt(1),
    d = Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]);
  let c = mix3(C.brown, C.dark, 0.5 * ss(0.03, 0.0, s));
  c = mix3(c, C.black, 0.95 * ss(0.0128, 0.0104, d));
  c = mix3(c, C.black, ss(0.0132, 0.0112, Math.hypot(s - NOSE[0] + 0.001, up - NOSE[1], x)));
  if (s > 0.03) c = mix3(c, C.black, 0.9 * ss(-0.0285, -0.0315, up));
  const under = -(ny * cT + nz * sT);
  return mix3(c, C.gum, ss(0.45, 0.75, under) * ss(0.03, 0.04, s) * ss(0.0155, 0.0125, Math.abs(x))); // the roof of the mouth
}

const FLOW = flowField([
  [0.01, 0.262, 0.04, 0, -0.2, -1],
  [0.05, 0.22, 0.02, 0.25, -0.9, -0.7],
  [0.055, 0.18, -0.04, 0.1, -1, -0.5],
  [0.05, 0.2, -0.13, 0.1, -0.9, -0.7],
  [0.03, 0.25, 0.09, 0.2, -0.7, -0.7],
  [0.012, 0.2, 0.135, 0.15, -1, 0.05],
  [0.036, 0.29, 0.128, 0.3, -0.8, -0.5],
  [0.046, 0.11, 0.052, 0, -1, -0.1],
  [0.0445, 0.03, 0.06, 0, -1, 0.15],
  [0.06, 0.15, -0.11, 0, -1, -0.4],
  [0.051, 0.045, -0.15, 0, -1, 0.1],
  [0, 0.125, 0, 0, -0.5, -1],
  ...[
    [0.115, 0.004, 0.006],
    [0.085, 0.012, 0.01],
  ].map(([s, up, x]) => [...F(s, up, x), ...headward(-1, 0.05, 0.35)]),
  ...[
    [0.045, 0.042, 0.008],
    [0.01, 0.048, 0.014],
  ].map(([s, up, x]) => [...F(s, up, x), ...headward(-0.6, -0.1, 1)]),
  ...[
    [0.12, -0.014, 0.018],
    [0.085, -0.018, 0.022],
    [0.045, -0.014, 0.036],
    [0.0, -0.016, 0.046],
  ].map(([s, up, x]) => [...F(s, up, x), ...headward(-0.9, -0.8, 0.3)]),
]);

// ---- the build ----------------------------------------------------------------------------------
let moulds = null;
const mould = () => (moulds ??= { body: bodyClay(), head: headClay(), jaw: jawClay() });
export const dropHound = () => {
  moulds = null;
};

export function buildHound(k) {
  const D = k.d,
    { body, head, jaw } = mould(),
    r = makeRng('hound'),
    pick = (...a) => a[D];
  const c0 = pick(0.044, 0.0335, 0.0222),
    c1 = pick(0.02, 0.0205, 0.0142),
    c2 = pick(0.0245, 0.0165, 0.0094),
    low = 0.148,
    up = (y, z) => SEAM(y, z) > CUT - c2 * 0.55;
  hide(k, body, {
    cell: c0,
    lo: [-0.085, 0.1, -0.19],
    hi: [0.085, 0.3, 0.17],
    keep: (x, y, z) => !(SEAM(y, z) > CUT + c0 * 0.55) && y > low - c0 * 0.55 && !(z < -0.186 - c0 * 0.4),
    paint: coatOf,
    white,
    flow: FLOW,
    long: 0.95,
    snow: 0.7,
    near: head,
  });
  if (D)
    hide(k, body, {
      cell: c1,
      lo: [-0.085, 0, -0.19],
      hi: [0.085, 0.175, 0.115],
      keep: (x, y) => y < low + c1 * 0.55,
      paint: coatOf,
      white,
      flow: FLOW,
      long: 0.6,
      snow: 0.5,
      near: head,
    });
  else
    for (const s of [1, -1])
      for (const rows of [
        [
          [0.043, 0.17, 0.062, 0.024, 0.032],
          [0.046, 0.104, 0.051, 0.019, 0.0205],
          [0.0452, 0.055, 0.056, 0.0175, 0.018],
          [0.0445, 0.006, 0.07, 0.02, 0.026],
        ],
        [
          [0.049, 0.17, -0.11, 0.03, 0.047],
          [0.0525, 0.112, -0.118, 0.019, 0.0235],
          [0.0515, 0.078, -0.154, 0.016, 0.018],
          [0.0505, 0.006, -0.129, 0.02, 0.026],
        ],
      ]) {
        const raw = limb(rows, 4, 4);
        lay(k, s > 0 ? raw : mirrored(raw), {
          kind: 'fur',
          bones: (x, y, z) => body.bonesAt(x, y, z),
          paint: coatOf,
          loft: (i, x, y, z) => white(x, y, z),
          flow: FLOW,
          rough: 0.4,
          aux: 1,
          snow: 0.5,
          wind: 0,
        });
      }
  const near = (x, y, z, m) => {
      const e = eyeAt(1),
        [s, u] = unF(x, y, z);
      return (
        (s > 0.112 + m && u > -0.03) || (s > 0.07 + m && u < -0.017 - m) || Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]) < 0.019 - m
      );
    },
    lo = [-0.068, 0.23, 0.08],
    hi = [0.068, 0.376, 0.31],
    fine = { lo, hi, paint: faceOf, white, flow: FLOW, near: body };
  if (D === 2) {
    hide(k, head, { ...fine, cell: c2, keep: (x, y, z) => up(y, z) && !near(x, y, z, c2 * 0.7), long: 0.7, snow: 0.35 });
    hide(k, head, {
      ...fine,
      cell: 0.0043,
      keep: Object.assign((x, y, z) => near(x, y, z, 0), { zone: (x, y, z, R) => near(x, y, z, -R) }),
      long: 0.25,
      snow: 0,
      deep: 0.5,
    });
  } else hide(k, head, { ...fine, cell: c2, keep: (x, y, z) => up(y, z), long: 0.5, snow: 0.2 });

  mouth(k, D, jaw, pick);
  // eyes: brown, large, and pleased to see whoever it is
  for (const s of [1, -1]) {
    const c = s > 0 ? 'L' : 'R',
      at = eyeAt(s),
      A = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]);
    if (D) {
      lay(k, eyeball(at, EYE_R, A, pick(0, 2, 5), pick(0, 6, 16)), {
        kind: 'ice',
        color: 0x7a4620,
        bones: B[`eye${c}`],
        phase: 0.45,
        rough: 0.06,
        snow: 0,
      });
      const top = lid(at, EYE_R * 1.13, A, pick(0, 3, 9), pick(0, 1, 3), { from: 0.62, to: 1.9, half: 1.34, corner: 1.0 }),
        bot = lid(at, EYE_R * 1.1, { ...A, v: A.v.map((q) => -q) }, pick(0, 3, 9), pick(0, 1, 2), {
          from: 0.62,
          to: 1.7,
          half: 1.34,
          corner: 1.0,
        }),
        brown = s > 0,
        rim = (e, haw) => (x, y, z, i) => {
          const g = e.g[i * 2] / (EYE_R * 1.6);
          return mix3(haw ? mix3(C.black, C.haw, 0.75 * ss(0.3, 0.05, g)) : C.black, brown ? C.brown : C.white, 0.9 * ss(0.25, 0.7, g));
        };
      lay(k, top, { kind: 'fur', bones: B[`lid${c}`], paint: rim(top), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
      lay(k, bot, { kind: 'fur', bones: B.head, paint: rim(bot, true), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
    }
    leather(k, D, s, c, r, pick);
    if (D === 2)
      for (let i = 0; i < 5; i++) {
        // whiskers
        const a = F(0.125 - 0.004 * i, -0.011 - 0.002 * (i % 2), s * 0.0215),
          len = 0.028 + 0.005 * (i % 3),
          d = norm([s * 0.86, -0.1 + 0.09 * (i - 2), -0.2 - 0.1 * i]),
          P = [0, 0.5, 1].map((u) => [a[0] + d[0] * len * u, a[1] + d[1] * len * u - 0.006 * u * u, a[2] + d[2] * len * u, 0, 1, 0]);
        tuft(k, P, 0.0005, 0.0005, { bones: B.head, paint: () => [70, 58, 50], dark: 1, snow: 0, rough: 0.1 });
      }
  }
  if (D) {
    const N = F(...NOSE),
      Y = norm(headward(1, 0.16)),
      Q = turned(
        [
          [0.0004, 0.0096],
          [0.0066, 0.0084],
          [0.0114, 0.0042],
          [0.0114, -0.002],
          [0.0082, -0.007],
        ],
        pick(0, 7, 16),
        { flat: 0.76 },
      );
    lay(k, pose(Q, [N[0], N[1], N[2] + 0.0008], [1, 0, 0], Y, norm(cross([1, 0, 0], Y))), {
      kind: 'skin',
      color: 0x1b1416,
      bones: B.head,
      rough: 0.24,
      phase: 0.2,
      snow: 0,
    });
    if (D === 2)
      for (const s of [1, -1]) {
        // nostrils
        const at = F(NOSE[0] + 0.0088, NOSE[1] - 0.0012, s * 0.0054),
          d = turned(
            [
              [0.0002, 0.0008],
              [0.0022, 0.0003],
              [0.0028, -0.001],
            ],
            8,
            { flat: 0.72 },
          ),
          X = norm([1, 0, -0.5 * s]),
          Z = norm([0.35 * s, -sT, 1]);
        lay(k, pose(d, at, X, Z, norm(cross(X, Z))), {
          kind: 'skin',
          color: 0x050304,
          bones: B.head,
          rough: 0.8,
          phase: 0.2,
          snow: 0,
        });
      }
  }
  haunch(k, D, pick);
  collar(k, D, pick);
  fluff(k, D, body, head, jaw, r, pick);
  plume(k, D, r, pick);
}

/** An ear as long as his face: soft leather with hair on it, folded outward where it begins. */
function leather(k, D, s, c, r, pick) {
  const LINE = [
      [0, 0, 0],
      [0.013, -0.004, 0.0],
      [0.0235, -0.024, 0.0015],
      [0.0275, -0.054, 0.0045],
      [0.0265, -0.086, 0.0085],
      [0.021, -0.115, 0.0115],
    ],
    HALF = [[0.015], [0.0195], [0.0245], [0.028], [0.0265], [0.021]],
    end = (v) => Math.sqrt(Math.max(0, 1 - clamp((v - 0.78) / 0.22) ** 2 * 0.985)),
    at = (a, v) => {
      const p = through(LINE, v),
        w = through(HALF, v)[0] * end(v),
        co = Math.cos(a),
        t = 0.0036 * (1 - 0.35 * v) * lerp(1.5, 1, ss(0, 0.2, v)),
        wave = 0.0022 * Math.sin(v * 7 + co * 2.2) * ss(0.2, 0.6, v);
      return F(
        EAR[0] + p[2] + co * w,
        EAR[1] + p[1] + 0.006 * co * (1 - ss(0, 0.4, v)),
        s * (EAR[2] + p[0] + Math.sin(a) * t + 0.0085 * Math.max(0, co) ** 2 * ss(0, 0.3, v) * (1 - 0.5 * v) + wave),
      );
    },
    mid = (v) => {
      const p = through(LINE, v);
      return F(EAR[0] + p[2], EAR[1] + p[1], s * (EAR[2] + p[0]));
    },
    nu = pick(5, 8, 14),
    nv = pick(3, 5, 10),
    raw = grid((u, v) => at(u * TAU, v), nu, nv, { wrap: true, inside: (u, v) => mid(v) });
  const bones = (v) => {
      const t = ss(0.3, 0.55, v);
      return [
        [B[`flap${c}`], t],
        [B[`ear${c}`], 1 - t],
      ];
    },
    W = nu + 1,
    down = headward(0.05, -1);
  lay(k, raw, {
    kind: 'fur',
    bones: (x, y, z, i) => bones(Math.floor(i / W) / nv),
    paint: (x, y, z, i, nx) => {
      const v = Math.floor(i / W) / nv,
        inner = nx * s < -0.55;
      return inner ? mix3(C.inner, C.dark, 0.45 + 0.4 * v) : mix3(C.brown, C.dark, 0.35 + 0.5 * ss(0.3, 1, v));
    },
    flow: () => down,
    rough: 0.75,
    aux: 1,
    wind: 0,
    snow: 0.3,
  });
  if (!D) return;
  // and a fringe, down one edge and up the other
  for (let i = 0, n = pick(0, 7, 21); i < n; i++) {
    const u = i / (n - 1),
      front = u < 0.5,
      v = lerp(0.42, 0.97, 1 - Math.abs(2 * u - 1)),
      p = at(front ? 0.25 : Math.PI - 0.25, v),
      len = r.range(0.018, 0.026) * pick(0, 1.4, 1),
      d = norm(headward((front ? 0.5 : -0.5) * (1 - 0.8 * ss(0.8, 0.97, v)), -1, 0.06 * s)),
      pts = [-0.12, 0.45, 1].map((q) => [...p.map((e, j) => e + d[j] * len * q), s, 0, 0]);
    tuft(k, pts, pick(0, 0.0105, 0.0064), 0.0018, {
      bones: bones(v),
      paint: () => mix3(C.brown, C.dark, 0.35 + 0.5 * ss(0.3, 1, v)),
      dark: 0.95,
      snow: 0.2,
    });
  }
  // the fold at the top is hairy too
  if (D === 2)
    for (let i = 0; i < 7; i++) {
      const v = 0.05 + i * 0.07,
        p = at(Math.PI / 2 + (i % 2 ? 0.7 : -0.5), v),
        d = norm(headward(i % 2 ? -0.25 : 0.2, -1, 0.25 * s)),
        pts = [0, 0.5, 1].map((q) => [...p.map((e, j) => e + d[j] * 0.03 * q), s, 0.2, 0]);
      tuft(k, pts, 0.0072, 0.002, { bones: bones(v + 0.1), paint: () => mix3(C.brown, C.dark, 0.4), dark: 0.95, snow: 0.3 });
    }
}

/** Lower jaw and teeth. */
function mouth(k, D, jaw, pick) {
  if (!D) return;
  hide(k, jaw, {
    cell: pick(0, 0.0132, 0.0066),
    lo: [-0.034, 0.23, 0.13],
    hi: [0.034, 0.318, 0.3],
    keep: (x, y, z) => unF(x, y, z)[0] > 0.004,
    paint: (x, y, z, i, nx, ny, nz) => {
      const [, u] = unF(x, y, z),
        in1 = ny * cT + nz * sT;
      return mix3(mix3(C.black, C.gum, ss(0.35, 0.8, in1)), C.warm, 0);
    },
    white: (x, y, z, n) => {
      const [, u] = unF(x, y, z);
      return mark(-0.0315 - u - 0.02 * Math.max(0, n[1] * cT + n[2] * sT));
    },
    flow: () => headward(-1, -0.5),
    long: 0.3,
    snow: 0,
    deep: 0.7,
  });
  if (D < 2) return;
  const tooth = turned(
    [
      [0.0002, 0.0088],
      [0.0014, 0.0042],
      [0.0021, 0],
    ],
    6,
  );
  for (const s of [1, -1])
    for (const [a, b, x, dir, bone, size] of [
      [0.1205, -0.0225, 0.0118, -1, B.head, 1],
      [0.1205, -0.0278, 0.0128, 1, B.jaw, 0.9],
    ]) {
      const Y = norm(headward(0.1, dir, s * 0.12)),
        X = norm(cross(Y, [0, 0, 1])),
        Z = cross(X, Y);
      lay(k, pose(tooth, F(a, b, s * x), X, Y, Z, size), {
        kind: 'skin',
        color: 0xefe6d2,
        bones: bone,
        rough: 0.25,
        phase: 0.2,
        snow: 0,
      });
    }
}
/** The thigh of one who sits: folded, it is twice as thick. Its bone has no size until then. Shaped where it will be, then turned back into the pose at rest. */
function haunch(k, D, pick) {
  if (!D) return;
  const a = SIT.tilt,
    H = BONES.hips[1],
    low = H[1] - SIT.drop,
    behind = H[2] - SIT.back,
    back = ([x, y, z]) => {
      const dy = y - low,
        dz = z - behind;
      return [x, H[1] + dy * Math.cos(a) - dz * Math.sin(a), H[2] + dy * Math.sin(a) + dz * Math.cos(a)];
    },
    turn = ([x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  for (const s of [1, -1]) {
    const c = new Flesh({ blend: 0.024, color: 'wool' });
    c.ball([s * 0.053, 0.075, -0.137], 0.054, { scale: [0.7, 1.1, 1.3], rot: [-0.42, 0, 0] });
    c.ball([s * 0.0585, 0.052, -0.08], 0.036, { scale: [0.78, 1.0, 1.24], rot: [0.35, 0, 0] });
    const raw = c.skin(pick(0, 0.03, 0.02), [-0.12, 0, -0.23], [0.12, 0.15, -0.02]),
      dir = turn([s * 0.1, -0.8, -0.5]);
    const q = [];
    for (let v = 0; v < raw.p.length; v += 3) {
      q.push(raw.n[v + 1] + raw.n[v + 2] * 0.5);
      const p = back([raw.p[v], raw.p[v + 1], raw.p[v + 2]]),
        n = turn([raw.n[v], raw.n[v + 1], raw.n[v + 2]]);
      for (let i = 0; i < 3; i++) {
        raw.p[v + i] = p[i];
        raw.n[v + i] = n[i];
      }
    }
    lay(k, raw, {
      kind: 'fur',
      bones: B[`ham${s > 0 ? 'L' : 'R'}`],
      paint: coatOf,
      loft: (i, x, y, z) => white(x, y + 0.012, z),
      shade: (x, y, z, i) => 0.76 + 0.24 * clamp(q[i] + 0.6),
      flow: () => dir,
      rough: 0.95,
      aux: 1,
      wind: 0,
      snow: 0.5,
    });
  }
}
/** Blue leather, and a small brass bell: whoever sleeps on the stairs hears him coming. */
function collar(k, D, pick) {
  if (!D) return;
  const O = [0, 0.254, 0.121],
    Y = norm([0, 0.83, 0.56]), // along the neck
    Z = norm(cross([1, 0, 0], Y)),
    P = (a, up, d) => {
      const x = Math.sin(a) * (0.0555 + d),
        z = Math.cos(a) * (0.064 + d);
      return [0, 1, 2].map((i) => O[i] + (i ? 0 : x) + Z[i] * z + Y[i] * up);
    },
    n = pick(0, 14, 30),
    sec = [
      [-0.0085, 0],
      [-0.0085, 0.0032],
      [0, 0.0042],
      [0.0085, 0.0032],
      [0.0085, 0],
    ],
    bones = [
      [B.neck, 0.55],
      [B.neck2, 0.45],
    ];
  const raw = grid(
    (u, v) => {
      const q = through(sec, v);
      return P(u * TAU, q[0], q[1]);
    },
    n,
    pick(0, 2, 4),
    { wrap: true, inside: (u) => P(u * TAU, 0, -0.01) },
  );
  lay(k, raw, { kind: 'skin', color: 0x2a6f8c, bones, rough: 0.5, phase: 0.3, snow: 0, wind: 0 });
  const front = P(0, -0.006, 0.006),
    bell = turned(
      [
        [0.0004, 0.0005],
        [0.0052, -0.001],
        [0.0076, -0.005],
        [0.0084, -0.012],
        [0.0104, -0.0165],
        [0.0104, -0.018],
        [0.0084, -0.0175],
      ],
      pick(0, 8, 18),
    );
  lay(k, pose(bell, front, [1, 0, 0], norm([0, 1, -0.12]), norm(cross([1, 0, 0], norm([0, 1, -0.12])))), {
    kind: 'metal',
    color: 0xc89a3c,
    metal: 0.9,
    bones,
    rough: 0.28,
    phase: 0.3,
    snow: 0,
    wind: 0,
  });
}

/** What makes a dog a rug: ruff, flanks, skirt, trousers, moustache and eyebrows. */
function fluff(k, D, body, head, jaw, r, pick) {
  if (!D) return;
  const few = D === 1 ? 0.34 : 1,
    broad = D === 1 ? 1.9 : 1,
    paint = (clay) => (clay === head ? faceOf : coatOf),
    on = (clay, p, d, o) => {
      const q = mark(whiteness(...p));
      plant(k, clay, p, d, { steps: 2, others: [clay === head ? body : head], paint: paint(clay), white: () => q, ...o, w: o.w * broad });
    },
    row = (n, f) => {
      const N = Math.max(2, Math.round(n * few));
      for (let i = 0; i < N; i++) f(i / (N - 1), i);
    };
  // the ruff
  for (let j = 0, rows = pick(0, 3, 7); j < rows; j++) {
    const v = j / (rows - 1),
      from = through(
        [
          [0, 0.292, 0.126],
          [0, 0.264, 0.1],
          [0, 0.24, 0.072],
          [0, 0.222, 0.034],
        ],
        v,
      ),
      n = pick(0, 6, Math.round(lerp(13, 19, v)));
    for (let i = 0; i < n; i++) {
      const a = lerp(-2.5, 2.5, (i + (j % 2) * 0.5) / (n - 0.5)) + r.range(-0.07, 0.07), // 0: on top of the neck
        d = [Math.sin(a), Math.cos(a) * 0.9, -Math.cos(a) * 0.55],
        clay = v < 0.12 ? head : body,
        p = clay.cast(from, d, -0.003),
        side = Math.abs(Math.sin(a));
      on(clay, p, [d[0] * 0.5, 0.1 * Math.cos(a) - 0.95 * side - 0.1, -0.85], {
        len: lerp(0.044, 0.056, v) * r.range(0.8, 1.2),
        w: 0.0098,
        lift: 0.0028,
        stiff: 0.82,
        thick: 0.42,
        dark: 0.82,
      });
    }
  }
  // along the back it parts in the middle
  row(26, (u, i) => {
    const s = i % 2 ? 1 : -1,
      p = body.cast([0, 0.226, lerp(0.02, -0.14, u)], [s * r.range(0.15, 0.5), 1, 0], -0.003);
    on(body, p, [s * 0.75, 0.05, -0.75], {
      len: 0.046 * r.range(0.8, 1.2),
      w: 0.0092,
      lift: 0.0024,
      thick: 0.4,
      dark: 0.86,
    });
  });
  for (const s of [1, -1]) {
    // flanks, in three rows, and a skirt under them
    for (let j = 0; j < 3; j++)
      row(9, (u) => {
        const p = body.cast([0, 0.212 - 0.026 * j, lerp(0.03, -0.12, u) + r.range(-0.008, 0.008)], [s, 0.25 - 0.35 * j, 0], -0.003);
        on(body, p, [s * 0.18, -1, -0.45], {
          len: (0.044 + 0.006 * j) * r.range(0.85, 1.2),
          w: 0.0096,
          lift: 0.0022,
          thick: 0.4,
          dark: 0.84,
        });
      });
    row(12, (u) => {
      const p = body.cast([0, 0.18, lerp(0.05, -0.1, u)], [s * r.range(0.45, 0.8), -1, 0], -0.003);
      on(body, p, [s * 0.1, -1, -0.3], { len: 0.04 * r.range(0.8, 1.2), w: 0.0092, lift: 0.003, stiff: 0.7 });
    });
    // trousers
    row(17, (u, i) => {
      const p = body.cast([s * 0.047, lerp(0.216, 0.12, u), lerp(-0.126, -0.112, u)], [s * 0.45 * Math.sin(i * 2.4), -0.1, -1], -0.003);
      on(body, p, [s * 0.1, -1, -0.55], { len: 0.046 * r.range(0.85, 1.15), w: 0.0098, lift: 0.0026 });
    });
    // feathers behind the forelegs
    row(9, (u) => {
      const p = body.cast([s * 0.0455, lerp(0.168, 0.05, u), lerp(0.056, 0.054, u)], [s * 0.35, 0.05, -1], -0.0024);
      on(body, p, [s * 0.05, -1, -0.5], { len: lerp(0.036, 0.02, u), w: lerp(0.0086, 0.0058, u) });
    });
    // cheeks
    row(9, (u) => {
      const p = head.cast(F(0.012 - 0.022 * u, -0.006, 0), [s, ...headward(0, -0.35 - 0.7 * u).slice(1)], -0.0026);
      on(head, p, [s * 0.45, -0.95, -0.45], { len: 0.034 * r.range(0.85, 1.15), w: 0.0084, stiff: 0.88 });
    });
    // hair on the paws
    if (D === 2)
      for (const [x, z] of [
        [0.0445, 0.07],
        [0.0505, -0.129],
      ])
        for (let i = 0; i < 5; i++) {
          const p = body.cast([s * x, 0.02, z - 0.004], [(i - 2) * 0.34, 0.75, 0.75 - 0.12 * Math.abs(i - 2)], -0.002);
          on(body, p, [(i - 2) * 0.22, -0.55, 1], { len: 0.02, w: 0.0062, lift: 0.0014 });
        }
  }
  // the breast, in rows like shingles
  for (let j = 0, rows = pick(0, 3, 6); j < rows; j++)
    for (let i = 0, n = pick(0, 3, 6); i < n; i++) {
      const v = j / (rows - 1),
        x = (i + (j % 2) * 0.5 - (n - 0.5) / 2) / n,
        from = through(
          [
            [0, 0.262, 0.118],
            [0, 0.236, 0.096],
            [0, 0.2, 0.076],
            [0, 0.162, 0.062],
          ],
          v,
        ),
        p = body.cast(from, [x * 1.7, -0.3 - 0.1 * v, 1], -0.003);
      on(body, p, [x * 0.6, -1, 0.25 - 0.25 * v], { len: 0.048 * r.range(0.85, 1.2), w: 0.0104, lift: 0.0034, stiff: 0.84, dark: 0.86 });
    }
  // a mop between the ears that falls to both sides
  row(17, (u, i) => {
    const s = i % 2 ? 1 : -1,
      p = head.cast(F(lerp(0.042, -0.02, u), 0.006, 0), [s * r.range(0.06, 0.5), ...headward(0.1, 1).slice(1)], -0.0026);
    on(head, p, [s * 0.9, ...headward(lerp(0.75, -0.5, u), 0.35).slice(1)], {
      len: 0.036 * r.range(0.8, 1.2),
      w: 0.0082,
      lift: 0.0026,
      stiff: 0.76,
      dark: 0.88,
      snow: 0.6,
    });
  });
  for (const s of [1, -1]) {
    // eyebrows: they do most of the talking
    row(5, (u) => {
      const p = head.cast(F(0.05, 0.012, s * lerp(0.013, 0.031, u)), headward(0.62, 1, s * 0.1 * u), -0.002);
      on(head, p, [s * lerp(0.15, 0.9, u), ...headward(1, lerp(0.5, 0.05, u)).slice(1)], {
        len: 0.0165 * r.range(0.9, 1.1),
        w: 0.0052,
        stiff: 0.8,
        lift: 0.0022,
        snow: 0.3,
      });
    });
    // the moustache hangs over the lips
    row(8, (u, i) => {
      const p = head.cast(F(lerp(0.128, 0.072, u), -0.008 - 0.005 * (i % 2), 0), [s, ...headward(0.05, -0.25).slice(1)], -0.002);
      if (p)
        on(head, p, [s * 0.35, ...headward(-0.7, -0.9).slice(1)], {
          len: 0.023 * r.range(0.85, 1.15),
          w: 0.0056,
          stiff: 0.86,
          lift: 0.0012,
          snow: 0,
          white: () => mark(0.02),
        });
    });
  }
  // a small beard
  row(7, (u) => {
    const x = (u - 0.5) * 2,
      p = jaw.cast(F(0.098 - 0.02 * Math.abs(x), -0.033, 0), [x * 0.9, ...headward(0.25, -1).slice(1)], -0.0016);
    plant(k, jaw, p, [x * 0.25, ...headward(-0.35, -1).slice(1)], {
      steps: 2,
      paint: () => C.white,
      white: () => mark(0.02),
      len: 0.024 * r.range(0.85, 1.15),
      w: 0.0058 * broad,
      stiff: 0.86,
      lift: 0.0014,
      snow: 0,
    });
  });
}
const inTail = (t) => {
  const f = clamp(t * 5, 0, 4.999),
    i = Math.floor(f),
    e = f - i,
    n = ['tail', 'tail2', 'tail3', 'tail4', 'tail5'];
  if (e < 0.5)
    return i
      ? [
          [B[n[i]], 0.5 + e],
          [B[n[i - 1]], 0.5 - e],
        ]
      : [
          [B.tail, 0.6 + 0.8 * e],
          [B.hips, 0.4 - 0.8 * e],
        ];
  return i < 4
    ? [
        [B[n[i]], 1.5 - e],
        [B[n[i + 1]], e - 0.5],
      ]
    : [[B.tail5, 1]];
};
// the bone of the plume
const LONG = 0.212,
  line = (t) =>
    through(
      [
        [0, 0.234, -0.166],
        [0, 0.242, -0.209],
        [0, 0.252, -0.251],
        [0, 0.264, -0.292],
        [0, 0.278, -0.331],
        [0, 0.294, -0.368],
      ],
      t,
    );
/** The tail: a flag that is never at rest. Long hair hangs from it. */
function plume(k, D, r, pick) {
  const along = (z) => clamp((-0.166 - z) / 0.202),
    N = pick(5, 6, 10),
    M = pick(4, 6, 9),
    fat = (t) => 0.016 * (1 - 0.55 * t),
    hue = (t, y) => mark(0.03 * (t - 0.2) + 0.006 * Math.sin(t * 40 + y * 300));
  const raw = strand(
    Array.from({ length: N + 1 }, (_, i) => line((i / N) * 0.97)),
    (u) => fat(u) * (D ? 1 : 1.9) * (1 - 0.8 * ss(0.88, 1, u)),
    M,
  );
  lay(k, raw, {
    kind: 'fur',
    bones: (x, y, z) => inTail(along(z)),
    paint: coatOf,
    loft: (i, x, y, z) => hue(along(z), y),
    shade: () => (D ? 0.82 : 0.95),
    flow: () => [0, 0.3, -1],
    rough: 0.9,
    aux: 1,
    snow: 0.6,
  });
  if (!D) return;
  for (let j = 0, rows = pick(0, 5, 11); j < rows; j++)
    for (let i = 0, n = pick(0, 4, 8); i < n; i++) {
      const t = lerp(0.03, 0.96, j / (rows - 1)) + r.range(-0.02, 0.02),
        a = ((i + (j % 2) * 0.5) / n) * TAU + r.range(-0.15, 0.15),
        R = fat(clamp(t)),
        dir = [Math.cos(a), Math.sin(a), 0],
        under = 0.5 - 0.5 * dir[1], // what hangs from the lower side is longest
        len = lerp(0.045, 0.078, under * Math.sin(Math.PI * clamp(0.15 + t * 0.75))) * r.range(0.85, 1.15) * pick(0, 1.15, 1),
        steps = pick(0, 2, 3),
        o = line(clamp(t)),
        pts = Array.from({ length: steps + 1 }, (_, q) => {
          const u = q / steps,
            back = len * u * lerp(0.92, 0.62, under),
            e = line(clamp(t + back / LONG)),
            past = Math.max(0, t + back / LONG - 1) * LONG,
            out = R * lerp(0.7, 1, u) + 0.008 * Math.sin(Math.PI * u);
          return [
            lerp(o[0], e[0], 1) + dir[0] * out * (1 - 0.35 * u),
            e[1] + dir[1] * out - under * len * 0.72 * u * u + past * 0.35,
            e[2] - past,
            ...dir,
          ];
        }),
        q0 = hue(clamp(t), o[1]);
      tuft(k, pts, pick(0, 0.0165, 0.0094), pick(0, 0.0056, 0.0038), {
        bones: (x, y, z) => inTail(along(z)),
        paint: coatOf,
        white: () => q0,
        dark: 0.78,
      });
    }
}
