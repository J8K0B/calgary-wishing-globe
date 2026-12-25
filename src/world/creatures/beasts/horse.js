import { Vector3 } from 'three';
import { clamp, smoothstep, lerp, makeRng, TAU } from '../../../core/random.js';
import { Flesh, flowField, mix3, hex } from './flesh.js';
import { lay, ear, pose, mirrored, norm, cross, eyeAxes, eyeball, lid, lidEdge, hoof, cord, turned } from './parts.js';
import { lock, hang, curtain } from './hair.js';
import { through, strand, limb } from '../lib/sculpt.js';

// The horse of 2026: a stocky mountain horse of the Kiso kind, 0.62 at the shoulder. Nose toward +z, feet at y = 0, left is +x.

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
export const HORSE_MOUTH = [0, -sT, cT, cT * ATLAS[2] - sT * ATLAS[1] + 0.2]; // the plane across the head at the corner of the mouth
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
export const HORSE_BONES = BONES;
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
      [0, 0.5, 0.13, 0.084, 0.14],
      [0, 0.59, 0.225, 0.071, 0.128],
      [0, 0.678, 0.294, 0.057, 0.1],
      [0, 0.752, 0.346, 0.047, 0.074],
      [0, 0.806, 0.381, 0.04, 0.055],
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
  // the trunk: ribs, chest, quarters. A deep belly and short legs: that is a mountain horse.
  c.ball([0, 0.456, -0.05], 0.1, { scale: [1.36, 1.46, 2.25], bone: B.spine, skinBlend: 0.12 });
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
    c.ball([X(0.056), 0.545, -0.19], 0.07, { scale: [0.94, 0.82, 1.55], rot: [0.12, 0, 0], bone: B.hips, blend: 0.05, skinBlend: 0.07 }); // croup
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
  base: [124, 69, 42],
  back: [84, 45, 29],
  light: [164, 107, 68],
  leg: [70, 39, 28],
  muzzle: [74, 52, 48],
  lip: [150, 108, 98],
  rim: [40, 25, 22],
  white: [240, 234, 222],
  hoof: [196, 176, 146],
  hoofDark: [92, 74, 62],
  mane: [44, 28, 24],
  maneLight: [92, 52, 34],
  maneHex: 0x2a1a16,
  inner: [178, 138, 106],
};
const ss = smoothstep,
  bump = (x, a, w) => Math.exp(-(((x - a) / w) ** 2));
/** Chestnut: dark over the back, warm and pale in the flanks and behind the elbow, darker again down the legs. */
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
  return mix3(c, C.leg, 0.75 * ss(0.27, 0.18, y));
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
const socks = (x, y, z) => mark(0.118 + 0.022 * Math.sin(z * 31 + (x > 0 ? 1 : 4)) - y);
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
  const c0 = pick(0.095, 0.062, 0.0348),
    c1 = pick(0.041, 0.0318, 0.0174),
    c2 = pick(0.0385, 0.0228, 0.0128),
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
      0.007,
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
    const e = ear({ len: 0.074, w: 0.0195, roll: [4.3, 2.2], bend: -0.05, back: -0.1, fat: 0.55 }, pick(2, 4, 8), pick(2, 3, 6)),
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
      const raw = hoof({ top: 0.0275, foot: 0.035, high: 0.046, lean: 0.55 }, pick(5, 8, 14), pick(1, 1, 3)),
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

// ---- mane, tail, feathers -----------------------------------------------------------------------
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
  // the mane falls over from the crest: a dense sheet on each side, long locks over it on the near side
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
    [1, 0.15],
    [-1, 0.118],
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
    [1, pick(3, 7, 20), 0.172, 0.0075],
    [1, pick(0, 2, 11), 0.128, 0.0115],
    [-1, pick(0, 4, 9), 0.136, 0.0075],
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
  for (let i = 0, count = pick(3, 8, 23); i < count; i++) {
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
  // feathers: soft white hair that falls from the fetlocks over the hooves
  if (D)
    for (const s of [1, -1])
      for (const [n, x, z] of [
        ['f', 0.072, 0.1575],
        ['h', 0.075, -0.2645],
      ]) {
        const bone = B[`${n}${s > 0 ? 'l' : 'r'}4`],
          fallOf = (a, long, lift, steps) => {
            const back = Math.max(0, Math.cos(a)),
              dir = norm([Math.sin(a), 0, -Math.cos(a)]),
              root = body.cast([s * x, 0.078 + 0.03 * back, z], dir, -0.002);
            return hang(body, root, [dir[0] * 0.5, -0.9, dir[2] * 0.6], {
              len: (0.04 + 0.028 * back) * long,
              steps,
              stiff: 0.72,
              lift: lift + 0.004 * back,
              stick: 0.3,
              down: [dir[0] * 0.22, -1, dir[2] * 0.25],
            });
          };
        const N = pick(0, 8, 18),
          raw = curtain(
            Array.from({ length: N + 1 }, (_, i) =>
              fallOf(lerp(-2.5, 2.5, i / N), (i % 2 ? 1.06 : 0.74) * r.range(0.94, 1.06), 0.003, pick(0, 2, 3)),
            ),
          ),
          white = (x2, y, z2, v) => lerp(0.86, 1.02, raw.u[v]);
        lay(k, raw, {
          kind: 'wool',
          color: 0xeae2d4,
          bones: bone,
          loft: (v) => 0.1 * raw.u[v],
          fray: raw.u,
          shade: white,
          snow: 0.4,
          phase: r(),
        });
        for (let i = 0, M = pick(0, 0, 7); i < M; i++) {
          const l = lock(fallOf(lerp(-1.7, 1.7, i / (M - 1)) + r.range(-0.1, 0.1), r.range(1.0, 1.2), 0.0055, 4), 0.0062, 0.003, {
            sides: 3,
          });
          lay(k, l, {
            kind: 'wool',
            color: hex(mix3(C.white, [214, 200, 180], r() * 0.6)),
            bones: bone,
            loft: (v) => 0.12 * l.u[v],
            fray: l.u,
            shade: shine(l, 0.86, 1.03),
            snow: 0.4,
            phase: r(),
          });
        }
      }
}

// ---- dressed for the new year -------------------------------------------------------------------
const RED = 0xc8331f,
  GOLD = 0xd9a441,
  trunkOnly = (list) => {
    const t = list.filter(([b]) => b === B.chest || b === B.spine || b === B.hips),
      s = t.reduce((a, e) => a + e[1], 0);
    return s ? t.map(([b, w]) => [b, w / s]) : [[B.spine, 1]];
  };
function tassel(k, D, at, dir, len, bones, r, w = 0.0062) {
  // a gilt cap and a skirt of silk
  const n = pickD(D, 4, 5, 7),
    Y = norm(dir.map((q) => -q)),
    X = norm(cross(Y, Math.abs(Y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])),
    Z = cross(X, Y),
    put = (raw) => pose(raw, at, X, Y, Z);
  if (D > 1)
    lay(
      k,
      put(
        turned(
          [
            [0.001, 0],
            [w * 0.8, -w * 0.55],
            [w * 0.5, -w * 1.5],
          ],
          n,
        ),
      ),
      { kind: 'metal', color: GOLD, bones, rough: 0.32, snow: 0.2, phase: r() },
    );
  const raw = put(
    turned(
      [
        [w * 0.55, D > 1 ? -w * 1.3 : 0],
        [w * 1.02, -w * 2.3],
        [w * 1.05, -len],
        [0.0005, -len * 0.92],
      ],
      n,
    ),
  );
  lay(k, raw, { kind: 'wool', color: RED, bones, loft: (v) => clamp(raw.g[v * 2] / len) * 0.16, snow: 0.1, phase: r(), wind: 0 });
}
const pickD = (D, ...a) => a[D];
function bell(k, D, at, R, bones, r) {
  // 鈴: a round jingle bell with its slit below
  const raw = turned(
    D === 2
      ? [
          [0.0004, R * 1.05],
          [R * 0.66, R * 0.76],
          [R * 0.98, R * 0.16],
          [R * 1.05, 0],
          [R * 0.98, -R * 0.16],
          [R * 0.62, -R * 0.78],
          [R * 0.14, -R * 0.96],
          [R * 0.1, -R * 0.7],
        ]
      : [
          [0.0004, R * 1.05],
          [R, 0],
          [R * 0.6, -R * 0.8],
          [0.0004, -R],
        ],
    pickD(D, 4, 6, 11),
  );
  for (let v = 0; v < raw.p.length; v += 3) {
    raw.p[v] += at[0];
    raw.p[v + 1] += at[1];
    raw.p[v + 2] += at[2];
  }
  lay(k, raw, { kind: 'metal', color: GOLD, bones, rough: 0.22, jingle: 0.6, snow: 0.2, phase: r(), loft: () => 0.1 });
}
function dress(k, D, body, head, r, pick) {
  // the saddle cloth: brocade that lies on the back and hangs straight from the widest part of the barrel
  const U = 0.292,
    V2 = 0.28,
    KNEE = 0.72;
  const cloth = (u, v, lift) => {
    const a = Math.abs(u),
      s = u < 0 ? -1 : 1,
      z = 0.108 - V2 * (0.5 + (v - 0.5) * (1 - 0.14 * ss(0.84, 1, a) ** 2)),
      w = Math.min(1, a / KNEE) * 1.5,
      q = body.cast([0, 0.462, z], [s * Math.sin(w), Math.cos(w), 0], lift);
    if (a > KNEE) {
      q[1] -= ((a - KNEE) / (1 - KNEE)) * 0.088;
      const e = body.cast([0, q[1], z], [s, 0, 0], lift);
      q[0] = s * Math.max(Math.abs(q[0]) + 0.004 * ((a - KNEE) / (1 - KNEE)), Math.abs(e[0]));
      q[0] += s * 0.0022 * Math.sin(v * 17 + s) * ss(KNEE, 1, a);
    }
    return q;
  };
  const nu = pick(8, 12, 22),
    nv = pick(2, 4, 8),
    over = pick(0.02, 0.013, 0.012),
    raw = { p: [], n: [], g: [], i: [] },
    W = nu + 1,
    edge = [],
    bonesOn = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1,
        v = j / nv,
        q = cloth(u, v, over),
        e = 0.02,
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
      raw.g.push(u * U, (v - 0.5) * V2);
      edge.push(Math.min((1 - Math.abs(u)) * U, v * V2, (1 - v) * V2));
      bonesOn.push(trunkOnly(body.bonesAt(...q)));
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * W + i;
      raw.i.push(a, a + W, a + W + 1, a, a + W + 1, a + 1);
    }
  lay(k, turnOut(raw), {
    kind: 'cloth',
    color: 0xc4301e,
    bones: (x, y, z, v) => bonesOn[v],
    loft: (v) => clamp(edge[v] / 0.06),
    snow: 0.9,
    phase: 0.4,
  });
  if (D) {
    // a gold cord sewn round the edge
    const N = pick(0, 16, 44),
      at = (t) => {
        const e = (((t % 1) + 1) % 1) * 4,
          f = e % 1,
          c = [
            [lerp(-1, 1, f), 0],
            [1, f],
            [lerp(1, -1, f), 1],
            [-1, 1 - f],
          ][Math.floor(e)];
        return c;
      },
      pts = Array.from({ length: N + 1 }, (_, i) => cloth(...at(i / N), over + pick(0, 0.0045, 0))),
      c = cord(pts, 0.0036, pick(3, 3, 4));
    lay(k, c, {
      kind: 'goldleaf',
      color: GOLD,
      bones: (x, y, z) => trunkOnly(body.bonesAt(x, y, z)),
      rough: 0.4,
      metal: 0.8,
      snow: 0.3,
      phase: 0.2,
    });
  }
  // the fringe: single gold threads
  for (const s of [1, -1]) {
    if (D === 0) {
      const c = Array.from({ length: 4 }, (_, i) => {
        const q = cloth(s, i / 3, over);
        return [
          [...q, s, 0.2, 0],
          [q[0], q[1] - 0.03, q[2], s, 0.2, 0],
        ];
      });
      lay(k, curtain(c), {
        kind: 'goldleaf',
        color: GOLD,
        bones: (x, y, z) => trunkOnly(body.bonesAt(x, 0.45, z)),
        rough: 0.5,
        metal: 0.6,
        phase: 0.2,
      });
      continue;
    }
    const N = pick(0, 11, 42),
      sway = pick(0, 0.011, 0.0033);
    for (let i = 0; i < N; i++) {
      const v = (i + 0.5 + r.range(-0.2, 0.2)) / N,
        q = cloth(s, v, over),
        L = 0.031 * r.range(0.92, 1.06),
        b = trunkOnly(body.bonesAt(q[0], 0.45, q[2])),
        dz = r.range(-0.0016, 0.0016),
        rw = lock(
          [
            [q[0], q[1] + 0.001, q[2], s, 0, 0],
            [q[0] + s * 0.0012, q[1] - L * 0.55, q[2] + dz * 0.5, s, 0, 0],
            [q[0] + s * 0.0006, q[1] - L, q[2] + dz, s, 0, 0],
          ],
          () => sway,
          () => sway * 0.8,
          { sides: 2 },
        );
      lay(k, rw, {
        kind: 'goldleaf',
        color: 0xe0b050,
        bones: b,
        loft: (w) => 0.07 * rw.u[w],
        shade: (x, y, z, w) => lerp(0.66, 1.08, rw.u[w]),
        rough: 0.5,
        metal: 0.65,
        snow: 0,
        phase: r(),
      });
    }
  }
  // the breast strap, with its bells
  const ring = (a, lift = 0.0042) =>
      body.cast([0, 0.47 - 0.012 * Math.cos(a), 0.15], [Math.sin(a), 0.055 * (1 - Math.cos(a)) - 0.12, Math.cos(a)], lift),
    A = 1.95;
  {
    const N = pick(4, 10, 24),
      c = cord(
        Array.from({ length: N + 1 }, (_, i) => ring(lerp(-A, A, i / N))),
        pick(0.007, 0.0062, 0.0056),
        pick(3, 3, 5),
      );
    lay(k, c, { kind: 'straw', color: RED, bones: (x, y, z) => trunkOnly(body.bonesAt(x, y, z)), phase: 0.9, snow: 0.3 });
  }
  for (const a of [0, -0.62, 0.62]) {
    const q = ring(a, 0.01),
      dir = [Math.sin(a), 0, Math.cos(a)];
    bell(k, D, [q[0] + dir[0] * 0.004, q[1] - 0.0175, q[2] + dir[2] * 0.004], pick(0.014, 0.0135, 0.013), trunkOnly(body.bonesAt(...q)), r);
  }
  if (D)
    for (const a of [-1.12, 1.12, -0.31, 0.31]) {
      const q = ring(a, 0.009);
      tassel(k, D, [q[0], q[1] - 0.003, q[2]], [Math.sin(a) * 0.12, -1, Math.cos(a) * 0.12], 0.04, trunkOnly(body.bonesAt(...q)), r, 0.007);
    }
  // two cords over the croup, tied at the tail
  if (D)
    for (const s of [1, -1]) {
      const N = pick(0, 4, 9),
        path = Array.from({ length: N + 1 }, (_, i) => {
          const u = i / N,
            x = s * lerp(0.07, 0.02, u ** 1.3);
          return body.cast([x, 0.47, lerp(-0.166, -0.3, u)], [0, 1, 0], 0.003);
        });
      lay(k, cord(path, 0.0044, pick(0, 3, 4)), {
        kind: 'straw',
        color: RED,
        bones: (x, y, z) => trunkOnly(body.bonesAt(x, y, z)),
        phase: 0.9,
        snow: 0.3,
      });
      const q = path[Math.round(N * 0.45)];
      tassel(k, D, [q[0] + s * 0.004, q[1] - 0.001, q[2]], [s * 0.8, -0.75, -0.1], 0.034, [[B.hips, 1]], r, 0.0062);
    }
  // the halter: red and white cord, plaited, laid round the nose and behind the ears
  const on = (s, a, lift = 0.0034) =>
      head.cast(H(s, -0.004), [Math.sin(a), ...[0, 1].map((j) => H(0, Math.cos(a))[j + 1] - ATLAS[j + 1])], lift),
    R = pick(0.006, 0.0052, 0.0044),
    sd = pick(3, 3, 5),
    tie = { kind: 'straw', color: RED, bones: B.head, phase: 0.1, snow: 0.3 };
  {
    const N = pick(4, 8, 18);
    lay(
      k,
      cord(
        Array.from({ length: N + 1 }, (_, i) => on(0.158 + 0.004 * Math.cos((i / N) * TAU), (i / N) * TAU)),
        R,
        sd,
      ),
      tie,
    );
  }
  for (const s of [1, -1]) {
    const N = pick(2, 5, 12),
      path = Array.from({ length: N + 1 }, (_, i) => {
        const u = i / N,
          [a, b] = through(
            [
              [0.158, 1.62],
              [0.118, 1.74],
              [0.072, 1.8],
              [0.03, 1.42],
              [0.008, 0.95],
              [-0.012, 0.42],
            ],
            u,
          );
        return on(a, s * b);
      });
    lay(k, cord(path, R, sd), tie);
    if (D) {
      const M = pick(0, 3, 7);
      // brow band
      lay(
        k,
        cord(
          Array.from({ length: M + 1 }, (_, i) => on(lerp(0.024, 0.034, i / M), s * lerp(1.25, 0, i / M))),
          R * 0.95,
          sd,
        ),
        tie,
      );
      const q = on(0.158, s * 1.62, 0.0066);
      lay(
        k,
        turnTo(
          turned(
            [
              [0.0004, 0.0034],
              [0.005, 0.0026],
              [0.0074, 0.0004],
              [0.0062, -0.002],
            ],
            pick(0, 5, 10),
          ),
          q,
          [s, 0, 0.1],
        ),
        { kind: 'metal', color: GOLD, bones: B.head, rough: 0.28, phase: 0.3, snow: 0 },
      );
      tassel(k, D, [q[0] + s * 0.001, q[1] - 0.004, q[2]], [s * 0.05, -1, 0.05], 0.04, [[B.head, 1]], r, 0.0062);
    }
  }
}
const turnTo = (raw, at, dir) => {
  const Y = norm(dir),
    X = norm(cross(Y, [0, 1, 0])),
    Z = cross(X, Y);
  return pose(raw, at, X, Y, Z);
};
/** Make the winding agree with the normals. */
const turnOut = (raw) => pose(raw, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
