import { Vector3 } from 'three';
import { mixColor } from '../../../core/kit.js';
import { P } from '../../../core/palette.js';
import { clamp, smoothstep, lerp, makeRng, TAU } from '../../../core/random.js';
import { Flesh, flowField, mix3, hex } from './flesh.js';
import { lay as put, ear, pose, mirrored, norm, cross, eyeAxes, eyeball, lid, lidEdge, hoof, turned } from './parts.js';
import { lock, hang, curtain } from './hair.js';
import { through, strand, limb } from '../lib/sculpt.js';

// A bay quarter horse with a western saddle. Nose toward +z, feet at y = 0, left is +x.
//
// She is modelled at a size of her own (withers at .61) and then set on longer legs and made as big as the people of the globe need her: stand() is that step.
// Everything this file exports for others is in the world's measure, except what is said to be a place of the model (H, ATLAS): send those through stand().
const KNEE = 0.33, //  below this the model is stretched: a riding horse has more leg than a sculptor's block of clay
  LEG = 1.16;
export const SIZE = 0.63;
const tall = (y) => (y < KNEE ? y * LEG : y + KNEE * (LEG - 1)) * SIZE;
export const stand = ([x, y, z]) => [x * SIZE, tall(y), z * SIZE];
/** lay() of parts.js for this animal: whatever a callback is told about a place, it is told in the measure of the model. */
function lay(k, raw, o) {
  const P = raw.p,
    n = P.length / 3,
    p = new Array(n * 3),
    N = new Array(n * 3),
    at = (fn) => (typeof fn === 'function' ? (x, y, z, i, ...more) => fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], i, ...more) : fn);
  for (let i = 0; i < n; i++) {
    const a = i * 3,
      q = stand([P[a], P[a + 1], P[a + 2]]);
    p[a] = q[0];
    p[a + 1] = q[1];
    p[a + 2] = q[2];
    const nx = raw.n[a],
      ny = P[a + 1] < KNEE ? raw.n[a + 1] / LEG : raw.n[a + 1],
      nz = raw.n[a + 2],
      l = Math.hypot(nx, ny, nz) || 1;
    N[a] = nx / l;
    N[a + 1] = ny / l;
    N[a + 2] = nz / l;
  }
  const { bones, paint, shade, loft, flow, aux } = o;
  let f = 0,
    e = 0;
  put(
    k,
    { ...raw, p, n: N },
    {
      ...o,
      bones: at(bones),
      paint: at(paint),
      shade: at(shade),
      loft: loft && ((i) => loft(i, P[i * 3], P[i * 3 + 1], P[i * 3 + 2])),
      flow: flow && ((x, y, z, nx, ny, nz) => (f++, flow(P[f * 3 - 3], P[f * 3 - 2], P[f * 3 - 1], nx, ny, nz))),
      aux: typeof aux === 'function' ? () => (e++, aux(P[e * 3 - 3], P[e * 3 - 2], P[e * 3 - 1])) : aux,
    },
  );
}

// ---- the skeleton at rest -----------------------------------------------------------------------
const TILT = 0.92,
  cT = Math.cos(TILT),
  sT = Math.sin(TILT); // the slope of the face at rest
export const ATLAS = [0, 0.812, 0.398];
/** A point of the head: s along the face toward the nose, up from its axis, x to the left. */
export const H = (s, up, x = 0) => [x, ATLAS[1] - sT * s + cT * up, ATLAS[2] + cT * s + sT * up];
export const unH = (x, y, z) => {
  const dy = y - ATLAS[1],
    dz = z - ATLAS[2];
  return [cT * dz - sT * dy, cT * dy + sT * dz, x];
};
const m = (p, s) => [p[0] * s, p[1], p[2]];
export const HORSE_MOUTH = [0, -sT, cT, SIZE * (cT * ATLAS[2] - sT * ATLAS[1] + 0.2 - sT * KNEE * (LEG - 1))]; // the plane across the head at the corner of the mouth
export const EYE_R = 0.0148,
  eyeAt = (s) => H(0.083, 0.0165, s * 0.0405);

const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.525, -0.205]],
  spine: ['hips', [0, 0.535, -0.06]],
  chest: ['spine', [0, 0.525, 0.1]],
  neck: ['chest', [0, 0.58, 0.205]],
  neck2: ['neck', [0, 0.7, 0.318]],
  head: ['neck2', ATLAS],
  jaw: ['head', H(0.036, -0.03)],
  tail: ['hips', [0, 0.556, -0.312]],
  tail2: ['tail', [0, 0.52, -0.362]],
  tail3: ['tail2', [0, 0.41, -0.386]],
  tail4: ['tail3', [0, 0.28, -0.392]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`ear${c}`] = ['head', H(-0.004, 0.046, s * 0.026)];
  BONES[`eye${c}`] = ['head', eyeAt(s)];
  BONES[`lid${c}`] = ['head', eyeAt(s)];
}
const FORE = [
    [0.072, 0.448, 0.24],
    [0.079, 0.356, 0.16],
    [0.073, 0.198, 0.169],
    [0.072, 0.082, 0.16],
  ],
  HIND = [
    [0.07, 0.492, -0.205],
    [0.098, 0.374, -0.128],
    [0.078, 0.234, -0.284],
    [0.075, 0.086, -0.262],
  ];
for (const [s, c] of [
  [1, 'l'],
  [-1, 'r'],
])
  (FORE.forEach((p, i) => {
    BONES[`f${c}${i + 1}`] = [i ? `f${c}${i}` : 'chest', m(p, s)];
  }),
    HIND.forEach((p, i) => {
      BONES[`h${c}${i + 1}`] = [i ? `h${c}${i}` : 'hips', m(p, s)];
    }));
/** The skeleton as it stands in the world. */
export const HORSE_BONES = Object.fromEntries(Object.entries(BONES).map(([n, [up, p]]) => [n, [up, stand(p)]]));
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i]));

// ---- clay ---------------------------------------------------------------------------------------
const CREST = [
  [0, 0.606, 0.12, 0.034, 0.026],
  [0, 0.69, 0.172, 0.031, 0.031],
  [0, 0.776, 0.234, 0.029, 0.032],
  [0, 0.838, 0.304, 0.027, 0.028],
  [0, 0.86, 0.366, 0.025, 0.022],
  [0, 0.852, 0.404, 0.023, 0.018],
];
/** The neck belongs to both sculptures, so that the seam between them falls where they are the same. */
const neck = (c) => {
  c.chain(
    [
      [0, 0.5, 0.13, 0.082, 0.136],
      [0, 0.592, 0.225, 0.067, 0.118],
      [0, 0.681, 0.295, 0.053, 0.089],
      [0, 0.754, 0.347, 0.044, 0.067],
      [0, 0.806, 0.381, 0.039, 0.053],
    ],
    {
      bones: [
        [0, B.chest],
        [1, B.chest],
        [2, B.neck],
        [3, B.neck2],
        [4, B.neck2],
      ],
      blend: 0.07,
      skinBlend: 0.09,
    },
  );
  c.chain(CREST, {
    bones: [
      [0, B.chest],
      [1, B.neck],
      [2, B.neck],
      [3, B.neck2],
      [4.4, B.neck2],
      [5, B.head],
    ],
    blend: 0.055,
    skinBlend: 0.09,
  });
};
export function bodyClay() {
  const c = new Flesh({ blend: 0.05, color: 'horse' });
  // the trunk: ribs, chest, quarters. A deep girth that tucks up toward the flank, and a lot of engine behind.
  c.ball([0, 0.466, -0.05], 0.1, { scale: [1.3, 1.32, 2.25], bone: B.spine, skinBlend: 0.12 });
  c.ball([0, 0.468, 0.115], 0.1, { scale: [1.17, 1.54, 1.62], bone: B.chest, blend: 0.07, skinBlend: 0.12 });
  c.ball([0, 0.5, -0.205], 0.1, { scale: [1.18, 1.13, 1.25], bone: B.hips, blend: 0.07, skinBlend: 0.12 });
  // back line: withers, loin, croup
  c.chain(
    [
      [0, 0.59, 0.215, 0.034, 0.03],
      [0, 0.601, 0.15, 0.032, 0.026],
      [0, 0.584, 0.06, 0.046, 0.026],
      [0, 0.571, -0.035, 0.056, 0.024],
      [0, 0.585, -0.13, 0.058, 0.03],
      [0, 0.584, -0.215, 0.062, 0.032],
    ],
    {
      bones: [
        [0, B.chest],
        [2, B.chest],
        [3, B.spine],
        [4, B.hips],
      ],
      blend: 0.05,
    },
  );
  neck(c);
  c.both((s) => {
    const f = (i) => B[`f${s > 0 ? 'l' : 'r'}${i}`],
      h = (i) => B[`h${s > 0 ? 'l' : 'r'}${i}`],
      X = (x) => s * x;
    c.spindle([X(0.042), 0.598, 0.13], [X(0.076), 0.428, 0.266], 0.064, { flat: 0.68, belly: 0.62, bone: B.chest, blend: 0.05 }); // shoulder blade
    c.ball([X(0.068), 0.44, 0.24], 0.052, { scale: [0.9, 1.05, 0.94], bone: B.chest, blend: 0.045, skinBlend: 0.05 }); // point of the shoulder
    c.ball([X(0.038), 0.398, 0.256], 0.048, { scale: [0.98, 1.22, 0.8], bone: B.chest, blend: 0.03 }); // breast
    // triceps, down to the elbow
    c.spindle([X(0.07), 0.53, 0.11], [X(0.088), 0.335, 0.148], 0.064, {
      flat: 0.62,
      belly: 0.55,
      bone: f(1),
      blend: 0.045,
      skinBlend: 0.06,
    });
    // foreleg
    c.chain(
      [
        [X(0.078), 0.425, 0.208, 0.044, 0.062],
        [X(0.08), 0.352, 0.178, 0.043, 0.055],
        [X(0.077), 0.29, 0.171, 0.0345, 0.0425],
        [X(0.0745), 0.232, 0.169, 0.0272, 0.031],
        [X(0.0735), 0.2, 0.1685, 0.0276, 0.0285],
        [X(0.073), 0.172, 0.1655, 0.0238, 0.0252],
        [X(0.0725), 0.13, 0.1625, 0.0208, 0.022],
        [X(0.072), 0.094, 0.1595, 0.0218, 0.0238],
      ],
      {
        bones: [
          [0, f(1)],
          [1, f(2)],
          [3, f(2)],
          [4, f(3)],
          [6.3, f(3)],
          [7, f(4)],
        ],
        blend: 0.045,
        skinBlend: 0.035,
      },
    );
    c.ball([X(0.073), 0.2, 0.177], 0.022, { scale: [1.14, 1.15, 0.85], bone: f(3), blend: 0.014, skinBlend: 0.03 }); // knee
    c.ball([X(0.0735), 0.208, 0.146], 0.0125, { bone: f(2), blend: 0.014 });
    // tendons
    c.chain(
      [
        [X(0.073), 0.176, 0.1495, 0.0125, 0.0105],
        [X(0.072), 0.092, 0.143, 0.0135, 0.012],
      ],
      { bone: f(3), blend: 0.01 },
    );
    c.ball([X(0.072), 0.082, 0.1565], 0.0262, { scale: [1.02, 0.95, 1.05], bone: f(4), blend: 0.012, skinBlend: 0.024 }); // fetlock
    // pastern
    c.chain(
      [
        [X(0.072), 0.076, 0.163, 0.0232, 0.0228],
        [X(0.072), 0.03, 0.186, 0.0262, 0.0262],
      ],
      { bone: f(4), blend: 0.012 },
    );
    // hind leg
    c.ball([X(0.06), 0.543, -0.195], 0.074, { scale: [0.96, 0.84, 1.52], rot: [0.12, 0, 0], bone: B.hips, blend: 0.05, skinBlend: 0.07 }); // croup
    // thigh
    c.chain(
      [
        [X(0.066), 0.51, -0.215, 0.06, 0.104],
        [X(0.087), 0.432, -0.194, 0.062, 0.106],
        [X(0.095), 0.374, -0.168, 0.051, 0.079],
      ],
      { bone: h(1), blend: 0.05, skinBlend: 0.07 },
    );
    // gaskin, hock, cannon
    c.chain(
      [
        [X(0.096), 0.378, -0.142, 0.047, 0.059],
        [X(0.091), 0.322, -0.188, 0.039, 0.0545],
        [X(0.083), 0.268, -0.246, 0.0282, 0.0365],
        [X(0.079), 0.236, -0.282, 0.0282, 0.0328],
        [X(0.078), 0.205, -0.28, 0.0258, 0.0288],
        [X(0.0765), 0.142, -0.271, 0.0228, 0.0246],
        [X(0.075), 0.098, -0.264, 0.0238, 0.026],
      ],
      {
        bones: [
          [0, h(2)],
          [2.2, h(2)],
          [3, h(3)],
          [5.3, h(3)],
          [6, h(4)],
        ],
        blend: 0.045,
        skinBlend: 0.05,
      },
    );
    c.ball([X(0.101), 0.376, -0.128], 0.041, { scale: [0.84, 1.1, 0.9], bone: h(1), blend: 0.035, skinBlend: 0.045 }); // stifle
    // hamstrings
    c.spindle([X(0.052), 0.525, -0.292], [X(0.087), 0.318, -0.236], 0.057, {
      flat: 0.88,
      belly: 0.42,
      bone: h(1),
      blend: 0.045,
      skinBlend: 0.06,
    });
    // the great tendon
    c.chain(
      [
        [X(0.084), 0.345, -0.246, 0.015, 0.018],
        [X(0.079), 0.262, -0.306, 0.0118, 0.0118],
      ],
      { bone: h(2), blend: 0.022 },
    );
    c.ball([X(0.079), 0.256, -0.307], 0.0145, { scale: [0.9, 1.25, 1], bone: h(3), blend: 0.014, skinBlend: 0.024 }); // point of the hock
    c.chain(
      [
        [X(0.077), 0.215, -0.299, 0.0122, 0.011],
        [X(0.075), 0.096, -0.281, 0.0135, 0.0122],
      ],
      { bone: h(3), blend: 0.01 },
    );
    c.ball([X(0.075), 0.086, -0.2655], 0.0266, { scale: [1.02, 0.95, 1.05], bone: h(4), blend: 0.012, skinBlend: 0.024 });
    c.chain(
      [
        [X(0.075), 0.078, -0.259, 0.0234, 0.023],
        [X(0.075), 0.03, -0.239, 0.0264, 0.0264],
      ],
      { bone: h(4), blend: 0.012 },
    );
  });
  // dock
  c.chain(
    [
      [0, 0.556, -0.29, 0.034, 0.034],
      [0, 0.549, -0.326, 0.025, 0.025],
      [0, 0.512, -0.344, 0.014, 0.014],
    ],
    {
      bones: [
        [0, B.hips],
        [1, B.tail],
        [2, B.tail2],
      ],
      blend: 0.03,
    },
  );
  return c;
}
const EYE_OUT = [0.9, 0.13, 0.34],
  SLIT = [0, -0.56, 0.83],
  LID = 0.59; // where the left eye looks at rest; its slit lies flatter than the face
export const HORSE_HINGE = [1, -1].map((s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], SLIT).h));

/** blunt: for the coarse meshes, whose facets would miss a thin lower lip. */
export function headClay(blunt = false) {
  const c = new Flesh({ blend: 0.018, color: 'horse', bone: B.head, skinBlend: 0.04 }),
    rot = [TILT, 0, 0],
    h = (s, up, x, ...r) => [...H(s, up, x), ...r];
  neck(c);
  // the long skull
  c.chain(
    [
      h(0.012, -0.002, 0, 0.044, 0.05),
      h(0.06, 0.002, 0, 0.047, 0.052),
      h(0.105, 0.002, 0, 0.0425, 0.046),
      h(0.155, -0.002, 0, 0.033, 0.0385),
      h(0.205, -0.004, 0, 0.0285, 0.033),
      h(0.244, -0.005, 0, 0.0275, 0.03),
    ],
    { cap: 1, blend: 0.03 },
  );
  // forehead and the straight bridge of the nose
  c.chain(
    [
      h(0.036, 0.034, 0, 0.034, 0.016),
      h(0.092, 0.037, 0, 0.028, 0.013),
      h(0.16, 0.0275, 0, 0.018, 0.01),
      h(0.225, 0.0185, 0, 0.015, 0.0085),
    ],
    { blend: 0.02 },
  );
  c.both((s) => {
    c.ball(H(0.064, -0.027, s * 0.0195), 0.049, { scale: [0.6, 1.0, 1.08], rot, blend: 0.02 }); // jowl
    c.spindle(H(0.092, 0.006, s * 0.0355), H(0.176, -0.002, s * 0.0265), 0.0085, { blend: 0.014 }); // facial crest
    c.spindle(H(0.052, 0.03, s * 0.037), H(0.11, 0.026, s * 0.0365), 0.0125, { flat: 0.9, blend: 0.012 }); // brow
    c.ball(eyeAt(s), EYE_R * 1.26, { blend: 0.01 });
  });
  // lower jaw
  c.chain(
    [
      h(0.056, -0.052, 0, 0.027, 0.02),
      h(0.12, -0.04, 0, 0.024, 0.019),
      h(0.185, -0.031, 0, 0.0205, 0.016),
      h(0.226, -0.031, 0, 0.019, 0.014),
    ],
    { blend: 0.02 },
  );
  c.ball(H(0.244, -0.0005), 0.0335, { scale: [0.88, 0.84, 0.86], rot, blend: 0.022 }); // muzzle
  c.both((s) => {
    c.ball(H(0.248, 0.007, s * 0.0185), 0.0165, { scale: [0.84, 0.98, 1.12], rot, blend: 0.012 }); // flare of the nostril
    c.ball(H(0.262, -0.012, s * 0.01), 0.0168, { scale: [1.05, 0.92, 0.78], rot, blend: 0.012 }); // upper lip
  });
  // lower lip
  c.ball(H(0.246, blunt ? -0.032 : -0.035), blunt ? 0.0235 : 0.0186, {
    scale: [1.0, blunt ? 0.86 : 0.7, 0.98],
    rot,
    blend: blunt ? 0.012 : 0.005,
    bone: B.jaw,
    skinBlend: 0.012,
  });
  // chin
  c.ball(H(0.224, blunt ? -0.036 : -0.04), blunt ? 0.0205 : 0.015, {
    scale: [1.08, 0.8, 1.25],
    rot,
    blend: 0.01,
    bone: B.jaw,
    skinBlend: 0.03,
  });
  c.both((s) => {
    c.ball(H(0.158, -0.014, s * 0.0455), 0.022, { scale: [0.5, 0.5, 2.0], rot, cut: true, blend: 0.024 }); // the hollow below the crest
    c.ball(H(0.046, 0.042, s * 0.05), 0.0115, { scale: [0.6, 0.8, 1.3], rot, cut: true, blend: 0.012 }); // the hollow over the eye
    c.ball(
      eyeAt(s).map((q, i) => q + [s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]][i] * 0.015),
      0.0165,
      { cut: true, blend: 0.004 },
    );
    // nostril
    c.limb(
      [
        [...H(0.26, 0.001, s * 0.0235), 0.0032],
        [...H(0.26, 0.01, s * 0.0262), 0.0058],
        [...H(0.25, 0.0165, s * 0.0285), 0.003],
      ],
      { cut: true, blend: 0.004 },
    );
  });
  return c;
}

// ---- colour -------------------------------------------------------------------------------------
const C = {
  base: [126, 62, 30],
  back: [84, 40, 22],
  light: [172, 98, 50],
  leg: [27, 20, 20],
  muzzle: [40, 29, 29],
  lip: [104, 78, 74],
  rim: [30, 20, 19],
  white: [240, 234, 222],
  hoof: [150, 128, 104],
  hoofDark: [58, 47, 42],
  mane: [24, 18, 19],
  maneLight: [66, 40, 30],
  maneHex: 0x191314,
  inner: [150, 108, 80],
};
const ss = smoothstep,
  bump = (x, a, w) => Math.exp(-(((x - a) / w) ** 2));
/** Bay: dark over the back, warm and pale in the flanks and behind the elbow, black from the knee down. */
export function coatOf(x, y, z) {
  const ax = Math.abs(x);
  let c = mix3(C.base, C.back, 0.85 * ss(0.5, 0.63, y) * (1 - 0.6 * ss(0.2, 0.32, z)));
  c = mix3(
    c,
    C.light,
    0.6 * bump(y, 0.37, 0.06) * ss(0.02, 0.09, ax) * (bump(z, -0.08, 0.05) + 0.8 * bump(z, 0.075, 0.045)) +
      0.5 * (1 - ss(0.31, 0.37, y)) * ss(0.3, 0.33, y) * bump(z, -0.03, 0.12),
  );
  c = mix3(c, C.light, 0.38 * ss(0.5, 0.4, y) * bump(z, -0.33, 0.05)); // the pale inside of the quarters
  c = mix3(c, C.mane, 0.9 * ss(-0.312, -0.336, z) * ss(0.45, 0.5, y) * ss(0.045, 0.022, ax)); // the dock, under its long hair
  return mix3(c, C.leg, 0.96 * ss(0.3, 0.2, y + 0.02 * Math.sin(z * 40)));
}
export function faceOf(x, y, z) {
  const [s, up] = unH(x, y, z),
    ax = Math.abs(x),
    own = ss(0.805, 0.865, SEAM(y, z)),
    hide = coatOf(x, y, z);
  let c = mix3(C.base, C.back, 0.35 * ss(0.01, 0.045, up) * ss(0.05, 0.12, s));
  c = mix3(c, C.light, 0.45 * bump(s, 0.15, 0.05) * bump(up, -0.022, 0.018) + 0.35 * bump(s, 0.035, 0.03) * bump(up, -0.05, 0.03));
  c = mix3(hide, c, own); // near the seam it is the colour of the neck
  c = mix3(c, C.muzzle, 0.92 * ss(0.205, 0.245, s + 0.1 * Math.max(0, -up - 0.012)));
  const e = eyeAt(1),
    d = Math.hypot(ax - e[0], y - e[1], z - e[2]);
  c = mix3(c, C.rim, 0.85 * ss(0.0235, 0.017, d)); // dark skin round the eye
  const n = H(0.257, 0.0095, 0.027),
    dn = Math.hypot(ax - n[0], y - n[1], z - n[2]);
  c = mix3(c, C.rim, 0.95 * ss(0.0115, 0.0045, dn));
  return mix3(c, C.lip, 0.35 * bump(up, -0.024, 0.006) * ss(0.225, 0.25, s));
}
// Markings are kept as a distance to their edge, so the shader can draw a sharp, hairy border on a coarse mesh.
const WHITE = 8,
  mark = (d) => clamp(0.5 + d * WHITE);
/** Two white socks, both behind. */
const socks = (x, y, z) => (z > 0 ? 0 : mark((x > 0 ? 0.138 : 0.108) + 0.016 * Math.sin(z * 31 + (x > 0 ? 1 : 4)) - y));
const blaze = (x, y, z) => {
  const [s, up] = unH(x, y, z);
  const w = 0.0165 * bump(s, 0.05, 0.026) + 0.009 * ss(0.05, 0.09, s) + 0.0045 * bump(s, 0.205, 0.05);
  return mark(Math.min(w - Math.abs(x - 0.002 * Math.sin(s * 40)), (s - 0.012) * 0.8, 0.25 - s, up + 0.004));
};

// ---- the build ----------------------------------------------------------------------------------
const lipLine = (x, y, z) => {
  const [s, up] = unH(x, y, z),
    t = -0.0235 + 0.0045 * ss(0.225, 0.2, s) - 0.0015 * bump(s, 0.235, 0.012);
  return clamp(0.5 + ((up - t) * 0.72) / 0.04);
};
let moulds = null;
const mould = (d) => {
  moulds ??= { body: bodyClay() };
  return { body: moulds.body, head: d === 2 ? (moulds.head ??= headClay()) : (moulds.blunt ??= headClay(true)) };
};
export const dropHorse = () => {
  moulds = null;
};
const FLOW = flowField([
  [0.02, 0.62, 0.15, 0, -0.35, -1],
  [0.1, 0.5, 0.1, 0.1, -0.7, -1],
  [0.12, 0.46, -0.05, 0, -0.55, -1],
  [0.09, 0.55, -0.2, 0.2, -0.6, -1],
  [0.08, 0.45, -0.32, 0, -1, -0.2],
  [0.05, 0.42, 0.29, 0.5, -1, 0.1],
  [0.05, 0.7, 0.28, 0, -0.9, -0.75],
  [0.05, 0.6, 0.3, 0, -1, -0.35],
  [0.04, 0.8, 0.36, 0, -0.8, -0.7],
  [0.075, 0.3, 0.17, 0, -1, 0],
  [0.072, 0.12, 0.16, 0, -1, 0],
  [0.09, 0.33, -0.18, 0, -1, -0.6],
  [0.076, 0.15, -0.27, 0, -1, 0],
  [0, 0.31, 0, 0, 0, -1],
  ...[
    [0.05, 0.05],
    [0.1, 0.04],
    [0.16, 0.03],
  ].map(([s, up]) => [...H(s, up, 0.02), ...H(-1, 0.1, 0.3).map((q, i) => q - ATLAS[i])]),
  ...[
    [0.06, -0.03],
    [0.13, -0.02],
    [0.21, 0],
  ].map(([s, up]) => [...H(s, up, 0.04), ...H(-1, -0.7, 0).map((q, i) => q - ATLAS[i])]),
]);
const SEAM = (y, z) => 0.83 * y + 0.55 * z; // height along the neck

export function buildHorse(k) {
  const D = k.d,
    { body, head } = mould(k.d),
    r = makeRng('horse'),
    pick = (...a) => a[D],
    bones = (c) => (x, y, z) => c.bonesAt(x, y, z);
  // --- skin
  const hide = (clay, cell, lo, hi, keep, paint, mk, long, lip, snow = 0.8) => {
    const raw = clay.skin(cell, lo, hi, keep),
      open = clay.openness(raw, 0.014, 0.05, clay === body ? head : body);
    // for a coat, rough is the length of the hair and aux the distance to the line between the lips
    lay(k, raw, {
      kind: 'fur',
      bones: bones(clay),
      paint,
      shade: (x, y, z, i) => 0.52 + 0.48 * open[i],
      loft: (i, x, y, z) => mk(x, y, z),
      flow: FLOW,
      rough: long,
      aux: lip,
      phase: 0.2,
      snow,
    });
  };
  const c0 = pick(0.1, 0.07, 0.04),
    c1 = pick(0.0415, 0.038, 0.0215),
    c2 = pick(0.0405, 0.0285, 0.0158),
    box = [-0.17, 0.27, -0.42]; // facets of the trunk, the legs, the head
  hide(
    body,
    c0,
    box,
    [0.17, 0.92, 0.42],
    (x, y, z) => SEAM(y, z) < 0.792 + c0 * 0.95 && y > 0.332 - c0 * 0.55,
    coatOf,
    () => 0,
    0.25,
    1,
  );
  if (!D)
    for (const s of [1, -1])
      for (const rows of [
        [
          [0.079, 0.4, 0.19, 0.04, 0.052],
          [0.077, 0.29, 0.171, 0.034, 0.041],
          [0.0735, 0.2, 0.169, 0.028, 0.03],
          [0.0725, 0.12, 0.162, 0.022, 0.024],
          [0.072, 0.026, 0.186, 0.027, 0.027],
        ],
        [
          [0.09, 0.4, -0.18, 0.054, 0.085],
          [0.09, 0.318, -0.19, 0.038, 0.052],
          [0.079, 0.236, -0.284, 0.028, 0.032],
          [0.0765, 0.14, -0.271, 0.023, 0.026],
          [0.075, 0.026, -0.239, 0.027, 0.027],
        ],
      ]) {
        const raw = limb(rows, 5, 5);
        for (let v = 0; v < raw.p.length; v += 3)
          if (s < 0) {
            raw.p[v] *= -1;
            raw.n[v] *= -1;
          }
        if (s < 0)
          for (let f = 0; f < raw.i.length; f += 3) {
            const t = raw.i[f + 1];
            raw.i[f + 1] = raw.i[f + 2];
            raw.i[f + 2] = t;
          }
        lay(k, raw, {
          kind: 'fur',
          bones: bones(body),
          paint: coatOf,
          shade: () => 0.92,
          loft: (i, x, y, z) => socks(x, y, z),
          flow: FLOW,
          rough: 0.25,
          aux: 1,
          phase: 0.2,
          snow: 0.8,
        });
      }
  else hide(body, c1, [-0.15, 0.0, -0.36], [0.15, 0.42, 0.27], (x, y) => y < 0.332 + c1 * 0.55, coatOf, socks, 0.25, 1);
  // the head's own clay, chin and all, but not the front of the neck; its muzzle and eyes in finer facets
  const eyeD = (x, y, z) => {
      const e = eyeAt(1);
      return Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]);
    },
    fine = (x, y, z, m) => unH(x, y, z)[0] > 0.198 + m || eyeD(x, y, z) < 0.0275 - m,
    upper = (x, y, z) => {
      if (SEAM(y, z) > 0.792 - c2 * 0.75) return true;
      const [s, up] = unH(x, y, z);
      return s > 0.12 && up > -0.1;
    },
    lo = [-0.075, 0.55, 0.2],
    hi = [0.075, 0.92, 0.64];
  if (D === 2) {
    hide(head, c2, lo, hi, (x, y, z) => upper(x, y, z) && !fine(x, y, z, c2 * 0.8), faceOf, blaze, 0.12, 1, 0.25);
    hide(
      head,
      0.0092,
      lo,
      hi,
      Object.assign((x, y, z) => fine(x, y, z, 0), { zone: (x, y, z, r) => fine(x, y, z, -r) }),
      faceOf,
      blaze,
      0.06,
      lipLine,
      0,
    );
  } else hide(head, c2, lo, hi, upper, faceOf, blaze, 0.12, lipLine, 0.2);

  // --- eyes, lids, ears, hooves
  for (const s of [1, -1]) {
    const c = s > 0 ? 'L' : 'R',
      at = eyeAt(s),
      A = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], SLIT);
    if (D) {
      lay(k, eyeball(at, EYE_R, A, pick(0, 2, 4), pick(0, 7, 14)), {
        kind: 'ice',
        color: 0x4a2412,
        bones: B[`eye${c}`],
        phase: 0.1,
        rough: 0.06,
        snow: 0,
      });
      const up = lid(at, EYE_R * 1.13, A, pick(0, 4, 9), pick(0, 1, 4), { from: LID, to: 2.1, half: 1.35, corner: 1.05 }),
        low = lid(at, EYE_R * 1.08, { ...A, v: A.v.map((q) => -q) }, pick(0, 4, 9), pick(0, 1, 2), {
          from: 0.76,
          to: 1.75,
          half: 1.35,
          corner: 1.05,
        });
      const skin = (e) => (x, y, z, i) => mix3(C.rim, C.base, 0.3 * ss(0.1, 0.9, e.g[i * 2] / (EYE_R * 1.6)));
      lay(k, up, { kind: 'fur', bones: B[`lid${c}`], paint: skin(up), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
      lay(k, low, { kind: 'fur', bones: B.head, paint: skin(low), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
      if (D === 2)
        for (let i = 0; i < 9; i++) {
          // lashes
          const u = lerp(-0.86, 0.8, i / 8),
            e0 = lidEdge(u, LID, 1.05),
            p = (e, R) =>
              [0, 1, 2].map((q) => at[q] + R * (A.h[q] * Math.sin(u) + Math.cos(u) * (A.a[q] * Math.cos(e) + A.v[q] * Math.sin(e)))),
            a = p(e0, EYE_R * 1.14),
            b = p(e0 - 0.1, EYE_R * 1.45),
            d = p(e0 + 0.02, EYE_R * 1.72);
          lay(
            k,
            lock(
              [
                [...a, ...A.v],
                [...b, ...A.v],
                [...d, ...A.v],
              ],
              0.0011,
              0.0006,
              { sides: 3 },
            ),
            { kind: 'wool', color: 0x1c1210, bones: B[`lid${c}`], wind: 0, snow: 0 },
          );
        }
    }
    // the ear: long, curled, its cup turned forward and out
    const e = ear({ len: 0.074, w: 0.0195, roll: [4.3, 2.2], bend: -0.05, back: -0.1, fat: 0.55 }, pick(2, 3, 6), pick(2, 3, 5)),
      Y = norm([0.24, 0.9, 0.2]),
      Z0 = [0.52, -0.15, 0.85],
      X = norm(cross(Y, Z0)),
      Z = cross(X, Y);
    let m = pose(e, H(-0.006, 0.036, 0.0255), X, Y, Z);
    if (s < 0) m = mirrored(m);
    lay(k, m, {
      kind: 'fur',
      bones: B[`ear${c}`],
      paint: (x, y, z, i) =>
        mix3(
          mix3(C.base, C.back, 0.5),
          e.inner[i] === 1 ? mix3(C.inner, C.rim, 0.75 * (1 - ss(0.0, 0.5, e.v[i]))) : C.rim,
          e.inner[i] === 1 ? 0.8 : e.inner[i] ? 0.75 : 0.8 * ss(0.7, 1, e.v[i]),
        ),
      flow: (x, y, z) => (s > 0 ? Y : [-Y[0], Y[1], Y[2]]),
      rough: 0.18,
      aux: 1,
      wind: 0,
      snow: 0.3,
    });
    if (D === 2)
      for (let i = 0; i < 6; i++) {
        // soft hair in the cup
        const v = 0.1 + i * 0.085,
          a = H(-0.006, 0.036, 0.0255),
          p = (j) =>
            [0, 1, 2].map(
              (q) => a[q] + Y[q] * (v + 0.1 * j) * 0.074 + Z[q] * (0.003 + 0.0045 * j) + X[q] * (i % 2 ? 1 : -1) * (0.0055 - 0.004 * j),
            ),
          P = [0, 0.5, 1].map((j) => {
            const q = p(j);
            if (s < 0) q[0] *= -1;
            return [...q, ...(s > 0 ? Z : [-Z[0], Z[1], Z[2]])];
          });
        lay(k, lock(P, 0.0034, 0.0016, { sides: 3 }), { kind: 'wool', color: 0xb08058, bones: B[`ear${c}`], wind: 0, snow: 0 });
      }
    for (const [n, x, z] of [
      ['f', 0.072, 0.188],
      ['h', 0.075, -0.237],
    ]) {
      const raw = hoof({ top: 0.0275, foot: 0.035, high: 0.046, lean: 0.55 }, pick(5, 7, 12), pick(1, 1, 2)),
        p = raw.p;
      for (let v = 0; v < p.length; v += 3) {
        p[v] += s * x;
        p[v + 2] += z;
      }
      lay(k, raw, {
        kind: 'skin',
        bones: B[`${n}${s > 0 ? 'l' : 'r'}4`],
        paint: (a, y) => mix3(C.hoofDark, C.hoof, ss(0.004, 0.034, y) * 0.75 + 0.1),
        rough: 0.42,
        snow: 0.2,
        phase: 0.6,
      });
    }
  }
  hair(k, D, body, head, r, pick);
  dress(k, D, body, head, r, pick);
}

// ---- mane and tail -----------------------------------------------------------------------
const dye = (r, a = C.mane, b = C.maneLight) => {
  const w = r();
  return hex(mix3(a, b, w * w * 0.8));
};
const mixBones = (a, b, t) => {
  const w = new Map();
  for (const [n, v] of a) w.set(n, v * (1 - t));
  for (const [n, v] of b) w.set(n, (w.get(n) || 0) + v * t);
  return [...w]
    .filter((e) => e[1] > 0.02)
    .sort((p, q) => q[1] - p[1])
    .slice(0, 4);
};
const rowOf = (S, n) => (x, y, z, v) => Math.min(n, Math.floor(v / S));
function hair(k, D, body, head, r, pick) {
  const S = pick(2, 3, 4),
    shine =
      (raw, a, b, to = 0.45) =>
      (x, y, z, v) =>
        lerp(a, b, ss(0, to, raw.u[v]));
  // the mane falls over from the crest, kept short: a dense sheet on each side, locks over it on the near side
  const fall = (side, t, long, lift, steps, w = 0, deep = 0.003) => {
    const c = through(CREST, t),
      a = through(CREST, Math.max(0, t - 0.02)),
      b = through(CREST, Math.min(1, t + 0.02)),
      T = norm([0, b[1] - a[1], b[2] - a[2]]),
      up = [0, T[2], -T[1]];
    const root = body.cast([side * 0.002, c[1], c[2]], [side * (0.12 + w), up[1], up[2]], -deep),
      full = 0.74 + 0.42 * Math.sin(Math.PI * clamp(t * 0.95 + 0.06));
    // neighbours wave alike
    const pts = hang(body, root, [side * 1.0, up[1] * 0.55, up[2] * 0.55], {
      len: long * full,
      steps,
      stiff: 0.45,
      lift,
      stick: 0.4,
      down: [side * 0.05, -1, -0.1 + 0.22 * (t - 0.4)],
      curl: side * w * 0.5,
      wave: D ? 0.15 : 0,
      phase: 7 * t + 2 * side + w * 3,
      others: [head],
    });
    return { pts, bones: pts.map((q) => mixBones(body.bonesAt(...root), body.bonesAt(q[0], q[1], q[2]), 0.6)) };
  };
  for (const [side, long] of [
    [1, 0.112],
    [-1, 0.07],
  ]) {
    const n = pick(6, 12, 20),
      steps = pick(2, 3, 4),
      cols = Array.from({ length: n + 1 }, (_, i) =>
        fall(side, i / n, long * (i % 2 ? 1.02 : 0.8) * r.range(0.92, 1.08), pick(0.014, 0.0055, 0.0035), steps),
      ),
      raw = curtain(cols.map((c) => c.pts));
    lay(k, raw, {
      kind: 'wool',
      color: C.maneHex,
      bones: (x, y, z, v) => cols[Math.floor(v / (steps + 1))].bones[v % (steps + 1)],
      shade: shine(raw, 0.62, 0.9),
      loft: (v) => raw.u[v] ** 1.6,
      fray: raw.u,
      snow: 0.5,
      phase: 0.31,
    });
  }
  for (const [side, n, long, lift] of [
    [1, pick(3, 5, 13), 0.126, 0.0075],
    [1, pick(0, 0, 7), 0.094, 0.0115],
    [-1, pick(0, 2, 5), 0.078, 0.0075],
  ])
    for (let i = 0; i < n; i++) {
      const t = clamp((i + 0.5 + (D ? r.range(-0.3, 0.3) : 0)) / n),
        steps = pick(2, 3, 5),
        { pts, bones } = fall(side, t, long * r.range(0.84, 1.12), lift, steps, r.range(-0.22, 0.22), D ? 0.01 : 0.004),
        W = pick(0.04, 0.0215, 0.0128) * r.range(0.8, 1.25),
        Tk = pick(0.01, 0.007, 0.005),
        raw = lock(
          pts,
          D ? (u) => W * lerp(0.3, 1, ss(0, 0.34, u)) * (1 - u) ** 0.45 : W,
          D ? (u) => Tk * lerp(0.35, 1, ss(0, 0.3, u)) * (1 - u) ** 0.5 : Tk,
          { sides: S },
        ),
        at = rowOf(S, steps);
      lay(k, raw, {
        kind: 'wool',
        color: dye(r),
        bones: (...a) => bones[at(...a)],
        shade: shine(raw, 0.66, 1.06),
        loft: (v) => raw.u[v] ** 1.5,
        fray: raw.u,
        snow: 0.5,
        phase: r(),
      });
    }
  // the forelock hangs between the ears and over the brow
  for (let i = 0, n = pick(1, 3, 8); i < n; i++) {
    const x = n > 1 ? lerp(-0.018, 0.02, i / (n - 1)) + r.range(-0.002, 0.002) : 0,
      d = (s, up, q) => H(s, up, q).map((e, j) => e - ATLAS[j]);
    const pts = hang(head, head.cast(H(-0.01, 0.02, x * 0.8), d(-0.1, 1, 0), -0.003), d(1, 0.55, x * 14), {
        len: r.range(0.082, 0.118) * (1 - 9 * Math.abs(x)),
        steps: pick(2, 3, 5),
        stiff: 0.5,
        lift: 0.0045 + 0.003 * (i % 2),
        stick: 0.55,
        down: d(1, 0.0, x * 5),
        curl: r.range(-0.15, 0.15),
      }),
      raw = lock(pts, pick(0.022, 0.0125, 0.008), pick(0.006, 0.0052, 0.0044), { sides: S });
    lay(k, raw, {
      kind: 'wool',
      color: dye(r),
      bones: B.head,
      loft: (v) => 0.35 * raw.u[v] ** 1.6,
      shade: shine(raw, 0.72, 1.06),
      fray: raw.u,
      snow: 0.4,
      phase: r(),
    });
  }
  // the tail: a thick core and long locks round it, from the top of the dock and from its sides
  const J = [0.556, 0.505, 0.4, 0.275],
    tb = (y) => {
      const w = [[B.hips, 1]];
      J.forEach((j, i) => {
        const f = ss(j + 0.035, j - 0.045, y),
          n = B[['tail', 'tail2', 'tail3', 'tail4'][i]];
        for (const a of w) a[1] *= 1 - f;
        w.push([n, f]);
      });
      return w.filter((a) => a[1] > 0.02).slice(-4);
    };
  const line = (u) => [
      0,
      0.566 - 0.445 * (0.1 * u + 0.9 * u ** 1.25),
      -0.318 - 0.066 * Math.sin(Math.PI * clamp(u * 1.05) * 0.5) - 0.01 * u,
    ],
    thick = (u) => 0.02 + 0.03 * Math.sin(Math.PI * clamp(u * 0.8 + 0.06));
  {
    const n = pick(4, 6, 9),
      raw = strand(
        Array.from({ length: n + 1 }, (_, j) => line((j / n) * 0.86)),
        (u) => thick(u * 0.86) * 0.86 * (1 - 0.75 * u ** 3),
        pick(4, 6, 8),
      );
    raw.u = raw.g.filter((_, i) => i % 2 === 0).map((q) => q / 0.4);
    lay(k, raw, {
      kind: 'wool',
      color: C.maneHex,
      bones: (x, y) => tb(y),
      shade: () => 0.72,
      loft: (v) => 0.5 * raw.u[v] ** 2,
      snow: 0.2,
      phase: 0.7,
    });
  }
  for (let i = 0, count = pick(3, 6, 14); i < count; i++) {
    const a = (i / count) * TAU + r.range(-0.12, 0.12),
      top = (i % 3) * 0.1,
      long = lerp(1, 0.9, (i % 3) / 2) * r.range(0.86, 1.06),
      steps = pick(2, 4, 7),
      pts = [],
      wave = 2 * Math.sin(a) + 1.5 * Math.cos(a) + r.range(-0.7, 0.7);
    for (let j = 0; j <= steps; j++) {
      const u = lerp(top, long, j / steps),
        c = line(u),
        R = thick(u) * (1.0 - 0.5 * (j / steps) ** 2.2);
      pts.push([
        c[0] + Math.sin(a) * R + 0.01 * Math.sin(u * 7.5 + wave) * u,
        c[1],
        c[2] - Math.cos(a) * R * 0.82 + 0.0065 * Math.cos(u * 6.5 + wave) * u,
        ...norm([Math.sin(a), 0.1, -Math.cos(a) * 0.9]),
      ]);
    }
    const raw = lock(
      pts,
      (u) => pick(0.034, 0.019, 0.0124) * (0.6 + 0.4 * Math.sin(Math.PI * clamp(u * 1.2 + 0.1))) * Math.pow(1 - u, 0.42),
      (u) => pick(0.01, 0.008, 0.0056) * Math.pow(1 - u, 0.4),
      { sides: S },
    );
    lay(k, raw, {
      kind: 'wool',
      color: dye(r),
      bones: (x, y) => tb(y),
      shade: (x, y, z, v) => lerp(0.68, 1.06, ss(0, 0.35, raw.u[v])) * (Math.cos(a) < -0.3 ? 0.72 : 1),
      loft: (v) => 0.5 * raw.u[v] ** 2,
      fray: raw.u,
      snow: 0.3,
      phase: r(),
    });
  }
}

// ---- saddle and bridle --------------------------------------------------------------------------
const TACK = P.leather,
  DARK = P.leatherDark,
  pickD = (D, ...a) => a[D],
  trunkOnly = (list) => {
    const t = list.filter(([b]) => b === B.chest || b === B.spine || b === B.hips),
      s = t.reduce((a, e) => a + e[1], 0);
    return s ? t.map(([b, w]) => [b, w / s]) : [[B.spine, 1]];
  },
  RIDES = [
    [B.spine, 0.55],
    [B.chest, 0.45],
  ]; // the saddle is one stiff thing: all of it goes with these two
/** Where the seat is lowest, in the measure of the model. */
export const SEAT = [0, 0.632, -0.012];

/** A flat strap along places [x, y, z, nx, ny, nz], w half as wide, blunt at its end. */
const strap = (k, pts, w, th, o) => {
  const n = pts.length - 1,
    a = pts[n - 1],
    b = pts[n],
    last = b.map((q, i) => lerp(a[i], q, 0.97)),
    raw = lock(
      [...pts.slice(0, n), last, b],
      () => w,
      () => th,
      { sides: o.sides ?? 4 },
    );
  lay(k, raw, { kind: 'skin', color: TACK, rough: 0.5, phase: 0.3, snow: 0.35, ...o });
};
/** A small domed disc of metal or leather that lies at q and looks along dir. */
const concho = (k, D, q, dir, r, o = {}) => {
  if (!D) return;
  lay(
    k,
    turnTo(
      turned(
        [
          [0.0004, r * 0.52],
          [r * 0.55, r * 0.42],
          [r, r * 0.08],
          [r * 0.9, -r * 0.2],
        ],
        pickD(D, 0, 6, 12),
      ),
      q,
      dir,
    ),
    { kind: 'metal', color: P.silver, rough: 0.3, phase: 0.3, snow: 0, ...o },
  );
};

function dress(k, D, body, head, r, pick) {
  const back = (z, w, lift) => body.cast([0, 0.462, z], [Math.sin(w), Math.cos(w), 0], lift),
    out = (q, y0 = 0.462) => norm([q[0], q[1] - y0, 0]);

  // --- a wool blanket, woven in stripes. It lies on the back and hangs straight from the widest part of the barrel
  const BEND = 0.8,
    long = 0.27,
    z0 = 0.12;
  const cloth = (u, v, lift) => {
    const a = Math.abs(u),
      s = u < 0 ? -1 : 1,
      z = z0 - long * v,
      q = back(z, s * Math.min(1, a / BEND) * 1.5, lift);
    if (a > BEND) {
      const f = (a - BEND) / (1 - BEND);
      q[1] -= f * 0.062;
      const e = body.cast([0, q[1], z], [s, 0, 0], lift);
      q[0] = s * Math.max(Math.abs(q[0]) + 0.003 * f, Math.abs(e[0])) + s * 0.0022 * Math.sin(v * 17 + s) * f;
    }
    return q;
  };
  const WEAVE = D
      ? [
          [0.05, 'canvas'],
          [0.035, 'riverBlue'],
          [0.05, 'amber'],
          [0.035, 'riverBlue'],
          [0.05, 'canvas'],
          [0.56, 'turquoise'],
          [0.05, 'canvas'],
          [0.035, 'riverBlue'],
          [0.05, 'amber'],
          [0.035, 'riverBlue'],
          [0.05, 'canvas'],
        ]
      : [
          [0.16, 'canvas'],
          [0.68, 'turquoise'],
          [0.16, 'canvas'],
        ],
    nu = pick(6, 10, 18),
    over = pick(0.014, 0.0085, 0.007);
  let run = 0;
  for (const [w, color] of WEAVE) {
    const v0 = run,
      v1 = (run += w),
      nv = w > 0.3 ? pick(1, 3, 5) : 1,
      raw = { p: [], n: [], g: [], i: [] },
      on = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1,
          v = lerp(v0, v1, j / nv),
          q = cloth(u, v, over),
          e = 0.03,
          a = cloth(Math.max(-1, u - e), v, over),
          b = cloth(Math.min(1, u + e), v, over),
          c = cloth(u, Math.max(0, v - e), over),
          d = cloth(u, Math.min(1, v + e), over),
          n = norm(
            cross(
              b.map((x, m2) => x - a[m2]),
              d.map((x, m2) => x - c[m2]),
            ),
          ),
          f = n[0] * q[0] + n[1] * (q[1] - 0.45) < 0 ? -1 : 1;
        raw.p.push(...q);
        raw.n.push(n[0] * f, n[1] * f, n[2] * f);
        raw.g.push(u * 0.3, v * long);
        on.push(trunkOnly(body.bonesAt(...q)));
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i;
        raw.i.push(a, a + nu + 1, a + nu + 2, a, a + nu + 2, a + 1);
      }
    lay(k, turnOut(raw), {
      kind: 'tent',
      color: P[color],
      bones: (x, y, z, v) => on[v],
      shade: (x, y, z, v) => 1 - 0.16 * ss(0.75, 1, Math.abs(raw.g[v * 2]) / 0.3),
      rough: 0.9,
      snow: 0.7,
      phase: 0.4,
    });
  }

  // --- the saddle. Built with the Kit's own shapes, all of it above the line where the legs are stretched
  k.at([0, KNEE * (LEG - 1) * SIZE, 0], null, () => {
    const hide = { kind: 'skin', color: TACK, rough: 0.46, phase: 0.3, snow: 0.3, skin: () => RIDES },
      dark = { ...hide, color: DARK },
      base = body.cast([0, 0.462, 0], [0, 1, 0], 0)[1];
    // the skirts, round at their corners
    const skirt = (s) => (u, v) => {
      const a = u,
        l = 0.21 * (1 - 0.17 * a ** 5),
        q = back(-0.014 - l * (v - 0.5), s * lerp(0.02, 1.16, u), pick(0.022, 0.0165, 0.0145));
      return q;
    };
    for (const s of [1, -1]) {
      const f = skirt(s);
      k.sheet(s > 0 ? (u, v) => f(u, v) : (u, v) => f(1 - u, v), pick(3, 4, 7), pick(2, 3, 5), { ...hide, exact: true, thick: D === 2 ? 0.005 : 0, shade: (x) => 1 - 0.28 * ss(0.105, 0.135, Math.abs(x)) }); // prettier-ignore
    }
    // the seat: from the fork down into the dip and up the cantle
    const seat = (u, v) => {
      const e = u * 2 - 1,
        c = ss(0.6, 1, v),
        f = 1 - ss(0, 0.3, v),
        w = lerp(0.05, 0.079, ss(0, 0.75, v)) * (1 - 0.1 * c);
      return [
        e * w,
        base + 0.028 + 0.016 * f + 0.062 * c - (0.034 - 0.006 * c + 0.012 * f) * Math.abs(e) ** 2.3,
        lerp(0.05, -0.088, v ** 0.94) - 0.016 * c * (1 - e * e),
      ];
    };
    k.sheet((u, v) => seat(1 - u, v), pick(3, 5, 10), pick(3, 6, 11), { ...hide, color: mixColor(TACK, DARK, 0.18), thick: 0.009, exact: true, shade: (x, y, z) => 0.86 + 0.2 * ss(0.02, 0.07, Math.abs(x)) }); // prettier-ignore
    if (D) k.tube(Array.from({ length: 9 }, (_, i) => { const q = seat(i / 8, 1); return [q[0], q[1] + 0.001, q[2]]; }), 0.0062, { steps: 12, seg: pick(3, 7, 5), ...dark }); // prettier-ignore
    // the fork, and the horn with its wrap of rawhide
    k.tube([[-0.058, base + 0.006, 0.056], [-0.046, base + 0.034, 0.058], [0, base + 0.05, 0.061], [0.046, base + 0.034, 0.058], [0.058, base + 0.006, 0.056]], (t) => 0.0125 + 0.0075 * Math.sin(Math.PI * t), { steps: 9, seg: 8, ...hide }); // prettier-ignore
    k.tube([[0, base + 0.05, 0.062], [0, base + 0.072, 0.067], [0, base + 0.088, 0.075]], (t) => 0.0098 - 0.0018 * t, { steps: 3, seg: 7, ...dark }); // prettier-ignore
    k.cyl(0.0172, 0.0166, 0.0105, { at: [0, base + 0.0905, 0.0775], rot: [0.32, 0, 0], seg: 13, bevel: 0.0036, ...dark });
    if (D === 2) k.cyl(0.0112, 0.0106, 0.019, { at: [0, base + 0.0725, 0.0675], rot: [0.2, 0, 0], seg: 10, open: true, kind: 'skin', color: P.rawhide, rough: 0.7, snow: 0, phase: 0.3, skin: () => RIDES });
    // on either side the fender, the stirrup leather and a wooden stirrup
    for (const s of [1, -1]) {
      const hang2 = (v) => {
        const w = lerp(0.62, 1.42, Math.min(1, v / 0.62)),
          q = back(0.004 + 0.012 * v, s * w, 0.026),
          d = Math.max(0, v - 0.62) / 0.38;
        return [q[0] + s * 0.004 * d, q[1] - 0.088 * d, q[2]];
      };
      const wide = (v) => lerp(0.021, 0.036, ss(0, 0.5, v)) * (1 - 0.52 * ss(0.62, 1, v));
      if (D) k.sheet((u, v) => { const q = hang2(1 - v); return [q[0] - s * 0.004 * (2 * u - 1) ** 2, q[1], q[2] + (s > 0 ? -1 : 1) * (u * 2 - 1) * wide(1 - v)]; }, pick(0, 2, 4), pick(0, 5, 9), { ...hide, exact: true, thick: D === 2 ? 0.0048 : 0, shade: (x, y) => 0.92 + 0.14 * ss(0.4, 0.55, y) }); // prettier-ignore
      const f = hang2(1),
        x = f[0] + s * 0.001,
        y = f[1];
      if (D) k.box(0.007, 0.034, 0.024, { at: [x, y - 0.012, f[2]], bevel: 0.002, ...dark });
      const ring = [[0, 0], [0.017, -0.006], [0.0265, -0.034], [0.029, -0.058], [0, -0.0605], [-0.029, -0.058], [-0.0265, -0.034], [-0.017, -0.006]]; // prettier-ignore
      if (D) k.tube(ring.map(([a, b]) => [x, y - 0.03 + b, f[2] + a]), 0.0052, { closed: true, steps: 16, seg: pick(3, 6, 5), kind: 'wood', color: P.board, rough: 0.6, phase: 0.2, snow: 0.2, skin: () => RIDES }); // prettier-ignore
      if (D) k.box(0.04, 0.008, 0.052, { at: [x, y - 0.0885, f[2]], bevel: 0.002, kind: 'wood', color: P.board, rough: 0.6, phase: 0.2, snow: 0.4, skin: () => RIDES }); // prettier-ignore
    }
    // a blanket roll behind the cantle, tied on twice
    const by = base + 0.031,
      bz = -0.133;
    for (const [w, h, c] of [[0.182, 0.0265, 'canvasDark'], [0.128, 0.0272, 'riverBlue'], [0.092, 0.0276, 'canvasDark']].slice(0, pick(1, 3, 3))) k.cyl(h, h, w, { at: [0, by + 0.004, bz], rot: [0, 0, Math.PI / 2], seg: 13, bevel: w > 0.15 ? 0.005 : 0, open: w < 0.15, kind: 'tent', color: P[c], rough: 0.9, phase: 0.6, snow: 0.8, skin: () => RIDES }); // prettier-ignore
    if (D) for (const x of [-0.032, 0.032]) k.tube(Array.from({ length: 10 }, (_, i) => [x, by + 0.004 + Math.cos((i / 10) * TAU) * 0.0295, bz + Math.sin((i / 10) * TAU) * 0.0295]), 0.0034, { closed: true, steps: 13, seg: 4, ...dark }); // prettier-ignore
    // a rope, coiled, on the right side of the fork
    if (D) for (let i = 0, n = pick(0, 1, 2); i < n; i++) {
      const R = 0.046 + 0.0035 * Math.sin(i * 2.4),
        tip = 0.18 * Math.sin(i * 1.9);
      k.tube(Array.from({ length: 12 }, (_, j) => { const a = (j / 12) * TAU; return [-0.128 - 0.006 * i + 0.026 * Math.cos(a), 0.55 + Math.cos(a) * R * 1.05, 0.082 + Math.sin(a) * R * 0.85 + tip * 0.02]; }), pick(0, 0.0085, 0.0052), { closed: true, steps: 18, seg: pick(3, 7, 5), kind: 'wood', color: P.straw, rough: 0.8, phase: 0.1 * i, snow: 0.2, skin: () => RIDES }); // prettier-ignore
    }
    // strings of leather hang from silver at the corners of the skirts
    for (const s of [1, -1])
      for (const z of [0.058, -0.096]) {
        const q = back(z, s * 0.78, 0.022),
          d = out(q);
        concho2(k, D, q, d);
        if (D === 2) for (const e of [-1, 1]) k.tube([q, [q[0] + s * 0.012, q[1] - 0.026, q[2] + e * 0.004], [q[0] + s * 0.018, q[1] - 0.062, q[2] + e * 0.007]], 0.0017, { steps: 3, seg: 3, ...dark }); // prettier-ignore
      }
  }, SIZE); // prettier-ignore

  // --- what holds it: the cinch round the belly, and the strap across the breast
  {
    const at = (a, z, lift) => {
      const q = back(z, a, lift);
      return [...q, ...out(q)];
    };
    const n = pick(4, 8, 14),
      z = 0.062;
    if (D) strap(k, Array.from({ length: n + 1 }, (_, i) => at(lerp(1.62, TAU - 1.62, i / n), z, 0.004)), 0.0165, 0.0042, { kind: 'tent', color: P.canvasDark, bones: (x, y, z2) => trunkOnly(body.bonesAt(x, y, z2)), rough: 0.9 }); // prettier-ignore
    for (const s of [1, -1]) {
      if (D) strap(k, Array.from({ length: 5 }, (_, i) => at(s * lerp(1.1, 1.66, i / 4), z, 0.0125)), 0.0082, 0.0036, { bones: (x, y, z2) => trunkOnly(body.bonesAt(x, y, z2)) }); // prettier-ignore
      const q = at(s * 1.64, z, 0.011);
      concho(k, D, q.slice(0, 3), q.slice(3), 0.0125, { bones: trunkOnly(body.bonesAt(...q.slice(0, 3))) });
    }
    const ring = (a, lift = 0.0044) => {
        const q = body.cast([0, 0.476 - 0.014 * Math.cos(a), 0.15], [Math.sin(a), 0.05 * (1 - Math.cos(a)) - 0.1, Math.cos(a)], lift);
        return [...q, ...norm([Math.sin(a), 0, Math.cos(a)])];
      },
      m = pick(4, 10, 16);
    strap(k, Array.from({ length: m + 1 }, (_, i) => ring(lerp(-1.98, 1.98, i / m))), pick(0.013, 0.0105, 0.0095), 0.0036, { bones: (x, y, z2) => trunkOnly(body.bonesAt(x, y, z2)) }); // prettier-ignore
    for (const a of [0, -0.85, 0.85]) {
      const q = ring(a, 0.008);
      concho(k, D, q.slice(0, 3), q.slice(3), a ? 0.0092 : 0.0135, { bones: trunkOnly(body.bonesAt(...q.slice(0, 3))) });
    }
  }

  // --- the bridle: over the ears, down the cheeks, a curb bit, and reins that lie looped over the horn
  const on = (s, a, lift = 0.003) => {
      const d = [Math.sin(a), ...[0, 1].map((j) => H(0, Math.cos(a))[j + 1] - ATLAS[j + 1])];
      return [...head.cast(H(s, -0.004), d, lift), ...norm(d)];
    },
    onHead = { bones: B.head },
    W = pick(0.0085, 0.0066, 0.0058);
  for (const s of [1, -1]) {
    const cheek = [[0.196, 1.78], [0.15, 1.7], [0.104, 1.74], [0.064, 1.66], [0.03, 1.36], [0.008, 0.95], [-0.012, 0.42], [-0.016, 0]], // prettier-ignore
      N = pick(3, 7, 11);
    strap(k, Array.from({ length: N + 1 }, (_, i) => { const [a, b] = through(cheek, i / N); return on(a, s * b); }), W, 0.0026, onHead); // prettier-ignore
    if (!D) continue;
    const M = pick(0, 4, 8);
    strap(
      k,
      Array.from({ length: M + 1 }, (_, i) => on(lerp(0.024, 0.035, i / M), s * lerp(1.28, 0, i / M))),
      W * 0.95,
      0.0026,
      onHead,
    );
    strap(k, Array.from({ length: M + 1 }, (_, i) => on(lerp(0.01, 0.034, i / M), s * lerp(1.05, Math.PI, i / M), 0.0055)), W * 0.62, 0.002, onHead); // prettier-ignore
    for (const [a, b] of [
      [0.026, 1.3],
      [0.188, 1.77],
    ]) {
      // prettier-ignore
      const q = on(a, s * b, 0.005);
      concho(k, D, q.slice(0, 3), q.slice(3), 0.0088, onHead);
    }
    const steel = { kind: 'metal', color: P.silver, rough: 0.3, phase: 0.2, snow: 0, ...onHead },
      shank = [on(0.2, s * 1.8, 0.004), H(0.214, -0.052, s * 0.037), H(0.206, -0.082, s * 0.038), H(0.212, -0.096, s * 0.038)];
    lay(k, strand(shank.map((q) => q.slice(0, 3)), () => 0.0032, pick(0, 4, 6)), steel); // prettier-ignore
  }
  {
    // the reins. They know the head at one end, the horn at the other and the neck in between
    const line = (s) => [H(0.212, -0.096, s * 0.038), [s * 0.066, 0.56, 0.41], [s * 0.084, 0.566, 0.315], [s * 0.082, 0.622, 0.215], [s * 0.05, 0.692, 0.125], [s * 0.004, 0.686, 0.084]], // prettier-ignore
      N = pick(3, 8, 14);
    for (const s of [1, -1]) {
      const raw = strand(Array.from({ length: N + 1 }, (_, i) => through(line(s), i / N)), () => pick(0.005, 0.0036, 0.003), pick(3, 3, 5)), // prettier-ignore
        row = pick(3, 3, 5) + 1;
      lay(k, raw, {
        kind: 'skin',
        color: DARK,
        rough: 0.55,
        phase: 0.3,
        snow: 0.2,
        bones: (x, y, z, v) => {
          const t = Math.min(1, Math.floor(v / row) / N),
            a = ss(0, 0.3, t),
            b = ss(0.2, 0.55, t),
            c = ss(0.5, 0.82, t);
          return [
            [B.head, (1 - a) * (1 - b) * (1 - c)],
            [B.neck2, a * (1 - b) * (1 - c)],
            [B.neck, b * (1 - c)],
            [B.chest, c],
          ].filter((e) => e[1] > 0.02);
        },
      });
    }
  }
}
/** The same disc inside the saddle, where the Kit itself does the measuring. */
const concho2 = (k, D, q, dir) => {
  if (!D) return;
  const raw = turnTo(turned([[0.0004, 0.0055], [0.006, 0.0044], [0.0105, 0.0008], [0.0095, -0.002]], pickD(D, 0, 6, 12)), q, dir); // prettier-ignore
  k.emit(raw, { kind: 'metal', color: P.silver, rough: 0.3, phase: 0.3, snow: 0, skin: () => RIDES });
};
const turnTo = (raw, at, dir) => {
  const Y = norm(dir),
    X = norm(cross(Y, [0, 1, 0])),
    Z = cross(X, Y);
  return pose(raw, at, X, Y, Z);
};
/** Make the winding agree with the normals. */
const turnOut = (raw) => pose(raw, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
