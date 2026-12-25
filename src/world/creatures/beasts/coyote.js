import { Vector3 } from 'three';
import { clamp, smoothstep as ss, lerp, makeRng, TAU } from '../../../core/random.js';
import { Flesh, flowField, mix3 } from './flesh.js';
import { lay, ear, pose, mirrored, norm, cross, eyeAxes, eyeball, lid, turned } from './parts.js';
import { lock } from './hair.js';
import { bump, hide, mark, plant, tuft } from './pelt.js';
import { through, strand, limb, grid } from '../lib/sculpt.js';

// The coyote: all leg and ear, 0.38 from nose to rump, in his winter coat. Grizzled grey-brown on top, rust on the legs and behind the ears, a pale throat, and a
// brush with a black end that he carries low. Nose toward +z, feet at y = 0, left is +x. The lower jaw is a piece of its own, so that he can sing.
const TILT = 0.34,
  cT = Math.cos(TILT),
  sT = Math.sin(TILT);
const POLL = [0, 0.294, 0.134];
/** A point of the head: s along the face toward the nose, up from its axis, x to the left. */
export const F = (s, up, x = 0) => [x, POLL[1] - sT * s + cT * up, POLL[2] + cT * s + sT * up];
const unF = (x, y, z) => {
  const dy = y - POLL[1],
    dz = z - POLL[2];
  return [cT * dz - sT * dy, cT * dy + sT * dz, x];
};
const headward = (s, up, x = 0) => F(s, up, x).map((q, i) => q - POLL[i]); // a direction in the frame of the head
const EYE_R = 0.006,
  eyeAt = (s) => F(0.0425, 0.0082, s * 0.0152),
  EYE_OUT = [0.6, 0.2, 0.78],
  SLIT = [-0.42, -0.3, 0.8],
  NOSE = [0.0985, -0.0034],
  LETTER = [0.0835, -0.0135]; // where he holds what he carries
export const COYOTE_MOUTH = [0, -sT, cT, cT * POLL[2] - sT * POLL[1] + 0.038]; // the plane across the head at the corner of the mouth
export const COYOTE_HINGE = [1, -1].map(
  (s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]).h),
);

const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.213, -0.112]],
  spine: ['hips', [0, 0.219, -0.038]],
  chest: ['spine', [0, 0.214, 0.036]],
  neck: ['chest', [0, 0.234, 0.082]],
  neck2: ['neck', [0, 0.265, 0.109]],
  head: ['neck2', POLL],
  jaw: ['head', F(0.016, -0.0105)],
  tongue: ['jaw', F(0.05, -0.0125)],
  note: ['head', F(...LETTER)],
  tail: ['hips', [0, 0.214, -0.154]],
  tail2: ['tail', [0, 0.209, -0.202]],
  tail3: ['tail2', [0, 0.204, -0.251]],
  tail4: ['tail3', [0, 0.199, -0.3]],
  tail5: ['tail4', [0, 0.195, -0.347]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`ear${c}`] = ['head', F(0.004, 0.0165, s * 0.0165)];
  BONES[`eye${c}`] = ['head', eyeAt(s)];
  BONES[`lid${c}`] = ['head', eyeAt(s)];
}
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
])
  BONES[`ham${c}`] = ['hips', [s * 0.025, 0.199, -0.113]];
for (const [s, c] of [
  [1, 'l'],
  [-1, 'r'],
]) {
  BONES[`f${c}1`] = ['chest', [s * 0.0275, 0.187, 0.068]];
  BONES[`f${c}2`] = [`f${c}1`, [s * 0.0312, 0.138, 0.04]];
  BONES[`f${c}3`] = [`f${c}2`, [s * 0.0294, 0.054, 0.0475]];
  BONES[`f${c}4`] = [`f${c}3`, [s * 0.029, 0.0185, 0.0525]];
  BONES[`h${c}1`] = ['hips', [s * 0.0285, 0.201, -0.119]];
  BONES[`h${c}2`] = [`h${c}1`, [s * 0.0372, 0.134, -0.082]];
  BONES[`h${c}3`] = [`h${c}2`, [s * 0.0348, 0.076, -0.151]];
  BONES[`h${c}4`] = [`h${c}3`, [s * 0.0346, 0.0185, -0.1325]];
}
export const COYOTE_BONES = BONES;
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])); // makeRig keeps this order

export const SIT = { tilt: 0.96, drop: 0.154, back: 0.03 }; // when he sits: how far the hips lean back, sink and slide

// ---- the sculpture ------------------------------------------------------------------------------
// across and along, from the middle of the paw
const TOES = {
  f: [
    [-0.0066, 0.069],
    [-0.0022, 0.0732],
    [0.0024, 0.073],
    [0.0067, 0.0685],
  ],
  h: [
    [-0.0062, -0.1148],
    [-0.0021, -0.1108],
    [0.0023, -0.111],
    [0.0063, -0.1153],
  ],
};
const NECK = [
  [0, 0.207, 0.054, 0.034, 0.05],
  [0, 0.239, 0.086, 0.0305, 0.041],
  [0, 0.27, 0.112, 0.027, 0.0335],
  [0, 0.292, 0.13, 0.0238, 0.0252],
];
const neck = (c) =>
  c.chain(NECK, {
    bones: [
      [0, B.chest],
      [1, B.neck],
      [2, B.neck2],
      [3, B.head],
    ],
    blend: 0.032,
    skinBlend: 0.038,
  });
function bodyClay() {
  const c = new Flesh({ blend: 0.024, color: 'coyote' });
  c.ball([0, 0.187, 0.036], 0.056, { scale: [0.68, 1.06, 1.2], bone: B.chest, skinBlend: 0.05 });
  c.ball([0, 0.195, -0.024], 0.055, { scale: [0.66, 0.84, 1.4], bone: B.spine, blend: 0.032, skinBlend: 0.05 });
  c.ball([0, 0.203, -0.08], 0.052, { scale: [0.56, 0.62, 1.2], bone: B.spine, blend: 0.032, skinBlend: 0.05 });
  c.ball([0, 0.202, -0.122], 0.052, { scale: [0.67, 0.8, 0.86], bone: B.hips, blend: 0.032, skinBlend: 0.046 });
  // the back
  c.chain(
    [
      [0, 0.237, 0.066, 0.0215, 0.02],
      [0, 0.232, 0.01, 0.0205, 0.0165],
      [0, 0.23, -0.064, 0.0195, 0.0155],
      [0, 0.225, -0.138, 0.0175, 0.0175],
    ],
    {
      bones: [
        [0, B.chest],
        [1, B.chest],
        [2, B.spine],
        [3, B.hips],
      ],
      blend: 0.026,
    },
  );
  neck(c);
  c.ball([0, 0.208, 0.091], 0.034, { scale: [0.86, 1.22, 0.76], bone: B.chest, blend: 0.03, skinBlend: 0.042 }); // the breast
  c.both((s) => {
    const f = (i) => B[`f${s > 0 ? 'l' : 'r'}${i}`],
      h = (i) => B[`h${s > 0 ? 'l' : 'r'}${i}`],
      X = (x) => s * x;
    c.spindle([X(0.015), 0.234, 0.042], [X(0.0275), 0.177, 0.074], 0.027, { flat: 0.58, belly: 0.6, bone: B.chest, blend: 0.022 });
    c.chain(
      [
        [X(0.027), 0.184, 0.064, 0.0155, 0.027],
        [X(0.0302), 0.14, 0.0435, 0.0126, 0.0182],
        [X(0.03), 0.1, 0.044, 0.0086, 0.0106],
        [X(0.0293), 0.057, 0.047, 0.0075, 0.0083],
        [X(0.029), 0.02, 0.0518, 0.0077, 0.0084],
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
        blend: 0.022,
        skinBlend: 0.018,
      },
    );
    c.ball([X(0.029), 0.0108, 0.058], 0.0118, { scale: [0.96, 0.86, 1.36], bone: f(4), blend: 0.008, skinBlend: 0.012 }); // paw
    for (const [a, b] of TOES.f)
      c.ball([X(0.029) + a, 0.0068, b], 0.005, { scale: [0.82, 1.0, 1.35], bone: f(4), blend: 0.0024, skinBlend: 0.004 });
    // thigh
    c.chain(
      [
        [X(0.022), 0.212, -0.119, 0.021, 0.036],
        [X(0.0315), 0.173, -0.106, 0.0205, 0.0375],
        [X(0.0355), 0.135, -0.087, 0.0156, 0.0252],
      ],
      { bone: h(1), blend: 0.024, skinBlend: 0.03 },
    );
    c.chain(
      [
        [X(0.036), 0.137, -0.084, 0.0146, 0.0194],
        [X(0.0357), 0.106, -0.1145, 0.0103, 0.0143],
        [X(0.0349), 0.077, -0.149, 0.0078, 0.0098],
        [X(0.0347), 0.048, -0.1415, 0.007, 0.0084],
        [X(0.0346), 0.02, -0.1325, 0.0074, 0.0083],
      ],
      {
        bones: [
          [0, h(2)],
          [1.5, h(2)],
          [2, h(3)],
          [3.6, h(3)],
          [4, h(4)],
        ],
        blend: 0.019,
        skinBlend: 0.018,
      },
    );
    c.ball([X(0.0349), 0.0805, -0.1552], 0.0066, { bone: h(3), blend: 0.007, skinBlend: 0.01 }); // hock
    c.ball([X(0.0346), 0.0108, -0.1262], 0.0114, { scale: [0.96, 0.86, 1.36], bone: h(4), blend: 0.008, skinBlend: 0.012 });
    for (const [a, b] of TOES.h)
      c.ball([X(0.0346) + a, 0.0066, b], 0.0047, { scale: [0.82, 1.0, 1.35], bone: h(4), blend: 0.0024, skinBlend: 0.004 });
  });
  c.chain(
    [
      [0, 0.218, -0.137, 0.0205, 0.0185],
      [0, 0.2125, -0.172, 0.0155, 0.0155],
      [0, 0.2095, -0.198, 0.0135, 0.0135],
    ],
    {
      bones: [
        [0, B.hips],
        [1, B.tail],
        [2, B.tail2],
      ],
      blend: 0.019,
    },
  );
  return c;
}
const rot = [TILT, 0, 0],
  h = (s, up, x, ...r) => [...F(s, up, x), ...r];
function headClay() {
  const c = new Flesh({ blend: 0.009, color: 'coyote', bone: B.head, skinBlend: 0.018 });
  neck(c);
  // skull and upper jaw
  c.chain(
    [
      h(0.0, 0.0025, 0, 0.0245, 0.0215),
      h(0.022, 0.004, 0, 0.0252, 0.0198),
      h(0.04, 0.0012, 0, 0.0192, 0.0152),
      h(0.054, -0.0032, 0, 0.0116, 0.0102),
      h(0.075, -0.0058, 0, 0.0082, 0.0074),
      h(0.0935, -0.0064, 0, 0.0062, 0.0058),
    ],
    { cap: 0.9, blend: 0.013 },
  );
  c.chain([h(0.032, 0.0118, 0, 0.0128, 0.0066), h(0.055, 0.0042, 0, 0.0066, 0.0046), h(0.0905, -0.0016, 0, 0.0044, 0.0034)], {
    blend: 0.007,
  }); // the bridge of the nose
  c.both((s) => {
    c.spindle(F(0.038, -0.0065, s * 0.0135), F(-0.008, -0.0125, s * 0.029), 0.0158, { flat: 0.8, belly: 0.62, blend: 0.013 }); // the ruff of the cheek
    c.ball(F(0.0355, 0.0154, s * 0.0132), 0.0072, { scale: [1.2, 0.74, 1.25], rot, blend: 0.0075 }); // brow
    c.ball(F(0.006, 0.0165, s * 0.0155), 0.0115, { scale: [1.0, 0.8, 0.9], rot, blend: 0.01 }); // where the ear stands
    c.ball(eyeAt(s), EYE_R * 1.2, { blend: 0.0045 });
    c.ball(F(0.0815, -0.0085, s * 0.0046), 0.0054, { scale: [0.9, 0.78, 1.9], rot, blend: 0.005 }); // where the whiskers grow
  });
  c.ball(F(NOSE[0] - 0.0022, NOSE[1] - 0.0006), 0.005, { scale: [1.08, 0.86, 0.9], rot, blend: 0.003 }); // nose
  c.both((s) => {
    c.ball(
      eyeAt(s).map((q, i) => q + [s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]][i] * 0.0064),
      0.0066,
      { cut: true, blend: 0.0018 },
    );
  });
  return c;
}
/** The lower jaw. Closed, its upper half is inside the muzzle and the two lips meet; that is the line one sees. */
function jawClay() {
  const c = new Flesh({ blend: 0.006, color: 'coyotePale', bone: B.jaw, skinBlend: 0.01 });
  c.chain([
    h(0.012, -0.0112, 0, 0.0145, 0.0088),
    h(0.036, -0.0138, 0, 0.0106, 0.0066),
    h(0.06, -0.0132, 0, 0.0072, 0.0052),
    h(0.0885, -0.0112, 0, 0.0046, 0.0038),
  ]);
  return c;
}

// ---- colour -------------------------------------------------------------------------------------
const C = {
  base: [148, 127, 102],
  back: [100, 87, 73],
  light: [206, 189, 160],
  rust: [168, 118, 78],
  shin: [188, 152, 114],
  line: [84, 64, 54],
  dark: [62, 50, 44],
  black: [28, 22, 22],
  cream: [228, 213, 186],
  crown: [130, 114, 98],
  paw: [208, 182, 146],
  gum: [44, 26, 28],
  tongue: 0xd4707a,
};
const SEAM = (y, z) => 0.8 * y + 0.6 * z,
  CUT = 0.293; // height along the neck where head and body meet
function coatOf(x, y, z, i, nx = 0, ny = 0, nz = 0) {
  const ax = Math.abs(x);
  let c = mix3(C.base, C.back, 0.85 * ss(0.205, 0.24, y) * ss(0.036, 0.008, ax));
  c = mix3(c, C.light, 0.6 * bump(y, 0.166, 0.024) * ss(0.016, 0.036, ax) * ss(0.12, 0.0, z) * ss(-0.1, -0.05, z));
  const front = z > -0.03,
    leg = front ? ss(0.15, 0.085, y) : ss(0.15, 0.085, y) * ss(-0.02, -0.06, z);
  c = mix3(c, C.rust, 0.72 * leg);
  c = mix3(c, C.shin, 0.75 * ss(0.095, 0.03, y) * leg);
  if (front) c = mix3(c, C.line, 0.72 * leg * ss(0.55, 0.92, nz) * ss(0.0062, 0.0022, Math.abs(ax - 0.0293)) * ss(0.022, 0.05, y)); // a thin dark line down the shin
  c = mix3(c, C.light, 0.5 * leg * ss(0.2, 0.9, -nx * Math.sign(x))); // paler on the inside
  c = mix3(
    c,
    C.cream,
    0.85 *
      ss(0.022, 0.008, ax) *
      Math.max(ss(0.45, 0.85, -ny) * ss(0.12, 0.14, y), ss(0.055, 0.085, z) * ss(0.232, 0.19, y) * ss(0.13, 0.15, y) * 0.8),
  ); // breast and belly
  return mix3(c, C.paw, ss(0.024, 0.012, y));
}
/** How grizzled: most along the back and over the shoulders, nothing on legs and belly. */
const greyOf = (x, y, z) => {
  const chest = ss(0.075, 0.125, z) * ss(0.262, 0.215, y);
  return clamp(ss(0.158, 0.205, y) * lerp(0.82, 1, ss(0.036, 0.01, Math.abs(x))) * (1 - 0.7 * chest));
};
function faceOf(x, y, z, i, nx = 0, ny = 0, nz = 0) {
  const [s, up] = unF(x, y, z),
    ax = Math.abs(x);
  let c = mix3(C.crown, C.back, 0.35 * ss(0.01, -0.02, s));
  c = mix3(c, C.light, 0.55 * ss(0.012, -0.012, up) * ss(0.05, 0.02, s)); // cheeks
  c = mix3(coatOf(x, y, z, i, nx, ny, nz), c, ss(CUT - 0.004, CUT + 0.02, SEAM(y, z)));
  c = mix3(c, C.rust, 0.85 * ss(0.04, 0.056, s) * ss(-0.012, -0.002, up)); // the top of the muzzle
  c = mix3(c, C.dark, 0.5 * bump(s, 0.062, 0.012) * ss(0.004, 0.0085, ax) * bump(up, -0.0015, 0.0045)); // a smudge before the whiskers
  c = mix3(c, C.rust, 0.5 * bump(s, 0.018, 0.012) * bump(ax, 0.0, 0.012) * ss(0.012, 0.02, up)); // and on the forehead
  const e = eyeAt(1),
    d = Math.hypot(ax - e[0], y - e[1], z - e[2]);
  c = mix3(c, C.cream, 0.45 * ss(0.012, 0.0085, d)); // spectacles
  c = mix3(c, C.black, 0.94 * ss(0.008, 0.0064, d));
  const g = F(0.0525, 0.0014, 0.0096),
    dg = Math.hypot(ax - g[0], y - g[1], z - g[2]);
  c = mix3(c, C.black, 0.75 * ss(0.0042, 0.0014, dg)); // the tear line
  const n = F(NOSE[0] - 0.0016, NOSE[1]);
  c = mix3(c, C.black, ss(0.0072, 0.0056, Math.hypot(x, y - n[1], z - n[2])));
  // the roof of the mouth
  return mix3(c, C.gum, ss(0.5, 0.8, -(ny * cT + nz * sT)) * ss(0.036, 0.042, s) * ss(0.0078, 0.006, ax) * ss(-0.0095, -0.0112, up));
}
const greyFace = (x, y, z) => {
  const [s, up] = unF(x, y, z);
  return 0.72 * ss(0.05, 0.03, s) * ss(-0.012, 0.004, up) + greyOf(x, y, z) * ss(CUT + 0.02, CUT, SEAM(y, z)) * ss(-0.03, -0.01, up) * 0.4;
};
/** White of the face: under a line that runs along the lip, dips below the eye and turns down behind the cheek. */
const mask = (x, y, z, n) => {
  const [s, up] = unF(x, y, z),
    line = through(
      [
        [-0.014, -0.03],
        [0.002, -0.0165],
        [0.016, -0.0108],
        [0.03, -0.0112],
        [0.046, -0.0088],
        [0.062, -0.0082],
        [0.082, -0.0074],
        [0.102, -0.03],
      ],
      clamp((s + 0.014) / 0.116),
    )[1],
    roof = n
      ? ss(0.45, 0.7, -(n[1] * cT + n[2] * sT)) * ss(0.036, 0.042, s) * ss(-0.0095, -0.0112, up) * ss(0.008, 0.0062, Math.abs(x))
      : 0;
  return mark(line - up - roof * 0.06);
};
/** The throat is white, down to where the grey collar of the breast begins. */
const bib = (x, y, z, n) =>
  mark(z > 0.06 && y > 0.21 ? 0.03 * ss(0.212, 0.262, y) - Math.abs(x) - 0.009 + 0.004 * n[2] - 0.05 * clamp(n[1] - 0.1) : -1);

const FLOW = flowField([
  [0.01, 0.246, 0.04, 0, -0.2, -1],
  [0.04, 0.2, 0.02, 0.1, -0.5, -1],
  [0.04, 0.19, -0.05, 0, -0.35, -1],
  [0.035, 0.2, -0.13, 0.1, -0.7, -0.8],
  [0.022, 0.236, 0.092, 0.1, -0.6, -0.8],
  [0.012, 0.21, 0.122, 0.2, -1, -0.15],
  [0.024, 0.278, 0.126, 0.2, -0.6, -0.8],
  [0.03, 0.11, 0.045, 0, -1, 0],
  [0.029, 0.03, 0.05, 0, -1, 0.1],
  [0.04, 0.15, -0.105, 0, -1, -0.5],
  [0.035, 0.045, -0.142, 0, -1, 0.1],
  [0, 0.145, 0, 0, -0.1, -1],
  ...[
    [0.08, 0.002, 0.004],
    [0.056, 0.006, 0.006],
    [0.034, 0.016, 0.008],
    [0.008, 0.02, 0.01],
  ].map(([s, up, x]) => [...F(s, up, x), ...headward(-1, 0.05, 0.25)]),
  ...[
    [0.075, -0.008, 0.008],
    [0.038, -0.01, 0.019],
    [0.012, -0.01, 0.028],
  ].map(([s, up, x]) => [...F(s, up, x), ...headward(-1, -0.35, 0.55)]),
]);

// ---- the build ----------------------------------------------------------------------------------
let moulds = null;
const mould = () => (moulds ??= { body: bodyClay(), head: headClay(), jaw: jawClay() });
export const dropCoyote = () => {
  moulds = null;
};
// the bone of the brush
const line = (t) =>
  through(
    [
      [0, 0.2145, -0.146],
      [0, 0.2095, -0.196],
      [0, 0.205, -0.246],
      [0, 0.2, -0.296],
      [0, 0.1955, -0.346],
      [0, 0.192, -0.392],
    ],
    t,
  );
const LONG = 0.246,
  fat = (t) => 0.0125 + 0.0245 * Math.sin(Math.PI * clamp(0.03 + t * 0.92) ** 0.8) ** 0.9 * (1 - 0.55 * ss(0.66, 1, t));

export function buildCoyote(k) {
  const D = k.d,
    { body, head, jaw } = mould(),
    r = makeRng('coyote'),
    pick = (...a) => a[D];
  const lip = (x, y, z) => {
    const [s, up] = unF(x, y, z),
      t = -0.0119 + 0.0012 * ss(0.05, 0.036, s) + 0.0012 * ss(0.08, 0.096, s);
    return clamp(0.5 + ((up - t) / 0.04) * 2.0);
  };
  const c0 = pick(0.0315, 0.024, 0.015),
    c1 = pick(0.0158, 0.0138, 0.0094),
    c2 = pick(0.0165, 0.0112, 0.0064),
    low = 0.148,
    up = (y, z) => SEAM(y, z) > CUT - c2 * 0.55;
  hide(k, body, {
    cell: c0,
    lo: [-0.056, 0.115, -0.18],
    hi: [0.056, 0.3, 0.14],
    keep: (x, y, z) => !(SEAM(y, z) > CUT + c0 * 0.55) && y > low - c0 * 0.55 && !(z < -0.168 - c0 * 0.4),
    paint: coatOf,
    white: bib,
    grey: greyOf,
    flow: FLOW,
    long: 0.62,
    snow: 0.8,
    near: head,
  });
  if (D)
    hide(k, body, {
      cell: c1,
      lo: [-0.058, 0, -0.168],
      hi: [0.058, 0.17, 0.086],
      keep: (x, y) => y < low + c1 * 0.55,
      paint: coatOf,
      white: bib,
      flow: FLOW,
      long: 0.25,
      snow: 0.5,
      near: head,
    });
  else
    for (const s of [1, -1])
      for (const rows of [
        [
          [0.029, 0.165, 0.053, 0.0135, 0.021],
          [0.03, 0.1, 0.044, 0.0094, 0.0115],
          [0.0293, 0.05, 0.0475, 0.008, 0.009],
          [0.029, 0.006, 0.058, 0.0115, 0.015],
        ],
        [
          [0.0325, 0.166, -0.106, 0.0185, 0.033],
          [0.0355, 0.111, -0.1195, 0.0108, 0.015],
          [0.0349, 0.076, -0.15, 0.008, 0.01],
          [0.0346, 0.006, -0.1262, 0.0115, 0.015],
        ],
      ]) {
        const raw = limb(rows, 4, 4);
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
  const near = (x, y, z, m) => {
      const e = eyeAt(1),
        [s] = unF(x, y, z);
      return s > 0.052 + m || Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]) < 0.0135 - m;
    },
    lo = [-0.042, 0.228, 0.09],
    hi = [0.042, 0.334, 0.238],
    fine = { lo, hi, paint: faceOf, white: mask, flow: FLOW, near: body };
  if (D === 2) {
    hide(k, head, { ...fine, cell: c2, keep: (x, y, z) => up(y, z) && !near(x, y, z, c2 * 0.7), grey: greyFace, long: 0.42, snow: 0.35 });
    hide(k, head, {
      ...fine,
      cell: 0.0029,
      keep: Object.assign((x, y, z) => near(x, y, z, 0), { zone: (x, y, z, r) => near(x, y, z, -r) }),
      lip,
      long: 0.1,
      snow: 0,
      deep: 0.42,
    });
  } else hide(k, head, { ...fine, cell: c2, keep: (x, y, z) => up(y, z), lip, long: 0.3, snow: 0.2 });

  mouth(k, D, jaw, pick);
  // eyes: amber, the pupil round and small. Narrowed a little, as if he had heard that one before.
  for (const s of [1, -1]) {
    const c = s > 0 ? 'L' : 'R',
      at = eyeAt(s),
      A = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]);
    if (D) {
      lay(k, eyeball(at, EYE_R, A, pick(0, 2, 5), pick(0, 6, 14)), {
        kind: 'ice',
        color: 0xd9962a,
        bones: B[`eye${c}`],
        phase: 0.36,
        rough: 0.06,
        snow: 0,
      });
      const top = lid(at, EYE_R * 1.12, A, pick(0, 3, 9), pick(0, 1, 3), { from: 0.52, to: 1.9, half: 1.32, corner: 0.99 }),
        bot = lid(at, EYE_R * 1.1, { ...A, v: A.v.map((q) => -q) }, pick(0, 3, 9), pick(0, 1, 2), {
          from: 0.5,
          to: 1.7,
          half: 1.32,
          corner: 0.99,
        });
      const rim = (e) => (x, y, z, i) => mix3(C.black, C.crown, 0.8 * ss(0.12, 0.6, e.g[i * 2] / (EYE_R * 1.6)));
      lay(k, top, { kind: 'fur', bones: B[`lid${c}`], paint: rim(top), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
      lay(k, bot, { kind: 'fur', bones: B.head, paint: rim(bot), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
    }
    // big ears, wide apart: rust behind with a dark edge, pale silk within
    const LEN = 0.054,
      e = ear(
        { len: LEN, w: 0.0212, roll: [3.1, 1.55], bend: 0.03, back: -0.05, fat: 0.95, thick: 0.085, tip: 0.5 },
        pick(2, 3, 8),
        pick(2, 3, 7),
      ),
      Y = norm([0.44, 0.88, -0.04]),
      Z0 = [0.4, -0.1, 0.9],
      X = norm(cross(Y, Z0)),
      Z = cross(X, Y),
      root = F(0.0035, 0.0122, 0.0165);
    let m = pose(e, root, X, Y, Z);
    if (s < 0) m = mirrored(m);
    lay(k, m, {
      kind: 'fur',
      bones: B[`ear${c}`],
      paint: (x, y, z, i) => {
        const v = e.v[i];
        if (e.inner[i] === 1) return mix3(C.cream, C.dark, 0.6 * ss(0.4, 0.0, v));
        return mix3(mix3(C.back, C.rust, ss(0.0, 0.3, v)), C.dark, e.inner[i] ? 0.5 : 0.75 * ss(0.72, 1, v));
      },
      flow: () => (s > 0 ? Y : [-Y[0], Y[1], Y[2]]),
      rough: 0.2,
      aux: 1,
      wind: 0,
      snow: 0.3,
    });
    if (D === 2)
      for (let i = 0; i < 11; i++) {
        // the hair that keeps the snow out of them
        const v = 0.02 + i * 0.058,
          q = (j) => {
            const x = (i % 2 ? 1 : -1) * (0.0068 - 0.0046 * j) * (1 - 0.4 * v),
              p = [0, 1, 2].map((t) => root[t] + Y[t] * (v + 0.3 * j) * LEN + X[t] * x + Z[t] * (0.0046 + 0.0026 * j));
            if (s < 0) p[0] *= -1;
            return [...p, ...(s > 0 ? Z : [-Z[0], Z[1], Z[2]])];
          };
        tuft(k, [q(0), q(0.5), q(1)], 0.0031, 0.0011, { bones: B[`ear${c}`], paint: () => [232, 214, 186], dark: 0.78 });
      }
    if (D === 2)
      for (let i = 0; i < 5; i++) {
        // whiskers
        const a = F(0.0835 - 0.0028 * i, -0.0078 - 0.0012 * (i % 2), s * 0.0082),
          len = 0.021 + 0.004 * (i % 3),
          d = norm([s * 0.86, 0.04 + 0.08 * (i - 2), -0.3 - 0.1 * i]),
          P = [0, 0.5, 1].map((u) => [a[0] + d[0] * len * u, a[1] + d[1] * len * u - 0.004 * u * u, a[2] + d[2] * len * u, 0, 1, 0]);
        lay(k, lock(P, 0.00026, 0.00026, { sides: 3 }), { kind: 'wool', color: 0x40332e, bones: B.head, wind: 0, snow: 0 });
      }
  }
  if (D) {
    const N = F(...NOSE),
      Y = norm(headward(1, 0.1)),
      Q = turned(
        [
          [0.0003, 0.0052],
          [0.0036, 0.0043],
          [0.0057, 0.0016],
          [0.0052, -0.0014],
          [0.0034, -0.0034],
        ],
        pick(0, 6, 14),
        { flat: 0.8 },
      );
    lay(k, pose(Q, [N[0], N[1] - 0.0002, N[2] - 0.0014], [1, 0, 0], Y, norm(cross([1, 0, 0], Y))), {
      kind: 'skin',
      color: 0x1a1416,
      bones: B.head,
      rough: 0.28,
      phase: 0.2,
      snow: 0,
    });
    if (D === 2)
      for (const s of [1, -1]) {
        // nostrils
        const at = F(NOSE[0] + 0.0033, NOSE[1] - 0.0004, s * 0.0026),
          d = turned(
            [
              [0.0001, 0.0004],
              [0.0012, 0.0002],
              [0.0015, -0.0006],
            ],
            7,
            { flat: 0.7 },
          );
        lay(
          k,
          pose(
            d,
            at,
            norm([1, 0, -0.5 * s]),
            norm([0.35 * s, -sT * 0.9, 1]),
            norm(cross(norm([1, 0, -0.5 * s]), norm([0.35 * s, -sT * 0.9, 1]))),
          ),
          {
            kind: 'skin',
            color: 0x050304,
            bones: B.head,
            rough: 0.8,
            phase: 0.2,
            snow: 0,
          },
        );
      }
  }
  if (D === 2)
    for (const s of [1, -1])
      for (const [leg, X0, R] of [
        ['f', 0.029, 0.0048],
        ['h', 0.0346, 0.0045],
      ]) {
        // four toes to a paw: the skin of the leg is too coarse for them. And a claw on each: a coyote cannot draw them in
        const Y = norm([0, -0.2, 1]),
          Z = cross([1, 0, 0], Y),
          dome = turned(
            [
              [0.0002, R * 1.75],
              [R * 0.7, R * 1.32],
              [R * 0.98, -R * 0.1],
            ],
            6,
          ),
          claw = turned(
            [
              [0.0001, 0.0042],
              [0.0009, 0.0012],
              [0.0011, 0],
            ],
            4,
          ),
          bone = B[`${leg}${s > 0 ? 'l' : 'r'}4`];
        for (const [a, b] of TOES[leg]) {
          lay(k, pose(dome, [s * X0 + a, 0.007, b], [1, 0, 0], Y, Z), {
            kind: 'fur',
            paint: () => C.paw,
            bones: bone,
            flow: () => Y,
            rough: 0.12,
            aux: 1,
            wind: 0,
            snow: 0,
          });
          lay(k, pose(claw, [s * X0 + a, 0.0062, b + R * 1.62], [1, 0, 0], norm([0, -0.55, 1]), cross([1, 0, 0], norm([0, -0.55, 1]))), {
            kind: 'skin',
            color: 0x2a211e,
            bones: bone,
            rough: 0.4,
            phase: 0.2,
            snow: 0,
          });
        }
      }
  haunch(k, D, pick);
  fluff(k, D, body, head, r, pick);
  brush(k, D, r, pick);
  letter(k, D, pick);
}
/** Lower jaw, tongue and the four teeth one sees. */
function mouth(k, D, jaw, pick) {
  if (!D) return;
  hide(k, jaw, {
    cell: pick(0, 0.0095, 0.0046),
    lo: [-0.018, 0.236, 0.13],
    hi: [0.018, 0.296, 0.23],
    keep: (x, y, z) => unF(x, y, z)[0] > 0.014,
    paint: (x, y, z, i, nx, ny, nz) => mix3(C.cream, C.gum, ss(0.2, 0.6, ny * cT + nz * sT) + 0.8 * bump(unF(x, y, z)[1], -0.0112, 0.0012)),
    white: (x, y, z, n) => mark(0.02 - 0.1 * (n[1] * cT + n[2] * sT) - 0.06 * bump(unF(x, y, z)[1], -0.0112, 0.0012)), // as white as the throat it goes over into
    flow: () => headward(-1, -0.2),
    long: 0.12,
    snow: 0,
    deep: 0.7,
  });
  // the tongue lies in it; its front half has a bone of its own
  const n = pick(0, 3, 9),
    m = pick(0, 4, 8),
    T = (u, v) => {
      const s = lerp(0.03, 0.083, v),
        a = u * TAU,
        w = 0.0056 * Math.sqrt(Math.max(0, 1 - ((v - 0.62) / 0.4) ** 4 * (v > 0.62 ? 1 : 0))) * lerp(0.8, 1, ss(0, 0.3, v)),
        t = 0.0013,
        x = Math.cos(a) * w,
        groove = 0.0009 * Math.exp(-((x / 0.0016) ** 2));
      return F(s, -0.0098 + 0.0014 * v + Math.sin(a) * t - (Math.sin(a) > 0 ? groove : 0) + 0.12 * (x * x) * 10, x);
    };
  lay(k, grid(T, m, n, { wrap: true, inside: (u, v) => F(lerp(0.03, 0.083, v), -0.0098, 0) }), {
    kind: 'skin',
    color: C.tongue,
    bones: (x, y, z) => {
      const t = ss(0.046, 0.058, unF(x, y, z)[0]);
      return [
        [B.tongue, t],
        [B.jaw, 1 - t],
      ];
    },
    rough: 0.34,
    phase: 0.2,
    snow: 0,
  });
  if (D < 2) return;
  const tooth = turned(
    [
      [0.0001, 0.0062],
      [0.0008, 0.003],
      [0.0013, 0],
    ],
    6,
  );
  for (const s of [1, -1])
    for (const [a, b, dir, bone] of [
      [0.0848, -0.0098, -1, B.head],
      [0.088, -0.0112, 1, B.jaw],
    ]) {
      const Y = norm(headward(0.12, dir, s * 0.12)),
        X = norm(cross(Y, [0, 0, 1])),
        Z = cross(X, Y);
      lay(k, pose(tooth, F(a, b, s * 0.0042), X, Y, Z, dir > 0 ? 0.8 : 1), {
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
    const c = new Flesh({ blend: 0.017, color: 'coyote' });
    c.ball([s * 0.0365, 0.06, -0.13], 0.037, { scale: [0.66, 1.14, 1.32], rot: [-0.42, 0, 0] });
    c.ball([s * 0.04, 0.039, -0.087], 0.0235, { scale: [0.76, 1.0, 1.24], rot: [0.35, 0, 0] });
    const raw = c.skin(pick(0, 0.0215, 0.0155), [-0.08, 0, -0.192], [0.08, 0.114, -0.048]),
      dir = turn([s * 0.1, -0.55, -0.6]);
    for (let v = 0; v < raw.p.length; v += 3) {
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
      paint: () => mix3(C.base, C.rust, 0.25),
      shade: (x, y, z, i) => 0.74 + 0.26 * clamp(raw.n[i * 3 + 1] + raw.n[i * 3 + 2] * 0.5 + 0.6),
      flow: () => dir,
      rough: 0.6,
      phase: 0.4,
      aux: 0.4,
      wind: 0,
      snow: 0.5,
    });
  }
}

/** Where the winter coat stands away from the body: the ruff, the mane along the back, cheeks, breast, belly, elbows, the back of the thighs. */
function fluff(k, D, body, head, r, pick) {
  if (!D) return;
  const few = D === 1 ? 0.3 : 1,
    broad = D === 1 ? 2.1 : 1,
    on = (clay, p, d, o) =>
      plant(k, clay, p, d, {
        steps: 2,
        others: [clay === head ? body : head],
        paint: clay === head ? faceOf : coatOf,
        ...o,
        w: o.w * broad,
      }),
    row = (n, f) => {
      const N = Math.max(2, Math.round(n * few));
      for (let i = 0; i < N; i++) f(i / (N - 1), i);
    },
    // as white, and as grizzled, as the coat it grows from
    skin = (p, clay = body) => {
      const q = (clay === head ? mask : bib)(...p, clay.out(...p));
      return () => q;
    };
  // the ruff: rings of long hair round the neck and over the shoulders, each lying on the next. This is what makes him look twice his weight
  for (let j = 0, rows = pick(0, 3, 8); j < rows; j++) {
    const v = j / (rows - 1),
      from = through(
        [
          [0, 0.274, 0.115],
          [0, 0.252, 0.095],
          [0, 0.228, 0.068],
          [0, 0.214, 0.03],
        ],
        v,
      ),
      n = pick(0, 6, Math.round(lerp(15, 21, v)));
    for (let i = 0; i < n; i++) {
      const a = lerp(-2.4, 2.4, (i + (j % 2) * 0.5) / (n - 0.5)) + r.range(-0.07, 0.07), // 0: on top of the neck
        d = [Math.sin(a), Math.cos(a) * 0.9, -Math.cos(a) * 0.55],
        clay = v < 0.2 ? head : body,
        p = clay.cast(from, d, -0.0024),
        side = Math.abs(Math.sin(a));
      on(clay, p, [d[0] * 0.42, 0.2 * Math.cos(a) - 0.6 * side - 0.1, -1], {
        len: lerp(0.03, 0.04, v) * r.range(0.8, 1.2),
        w: 0.0062,
        lift: 0.0019,
        stiff: 0.84,
        thick: 0.45,
        dark: 0.82,
        white: Math.abs(a) > 2.05 ? skin(p, clay) : undefined,
        grey: greyOf(...p),
      });
    }
  }
  // along the back
  row(32, (u, i) => {
    const x = (i % 3) - 1,
      p = body.cast([0, 0.222, lerp(0.02, -0.13, u)], [x * 0.6 + r.range(-0.12, 0.12), 1, 0], -0.0024);
    on(body, p, [x * 0.14, 0.12, -1], {
      len: lerp(0.04, 0.03, u) * r.range(0.8, 1.2),
      w: 0.006,
      lift: 0.0017,
      thick: 0.45,
      dark: 0.84,
      grey: 0.95,
    });
  });
  for (const s of [1, -1]) {
    // flanks
    row(23, (u, i) => {
      const p = body.cast([0, lerp(0.218, 0.182, (i * 0.618) % 1), lerp(0.02, -0.11, u)], [s, r.range(-0.15, 0.2), 0], -0.0024);
      on(body, p, [s * 0.05, -0.3, -1], {
        len: 0.031 * r.range(0.8, 1.2),
        w: 0.0056,
        lift: 0.0014,
        thick: 0.4,
        dark: 0.86,
        grey: greyOf(...p),
      });
    });
    // cheeks
    row(13, (u) => {
      const a = lerp(-0.1, 1.9, u),
        [, dy, dz] = headward(0, -Math.sin(a - 0.5)),
        p = head.cast(F(0.006 - 0.004 * u, -0.004, 0), [s * Math.cos(a - 0.5), dy, dz], -0.002),
        q = mark(u < 0.3 ? -0.02 : 0.02);
      on(head, p, [s * 0.6, -0.35 - 0.55 * u, -0.62 + 0.25 * u], {
        len: 0.027 * r.range(0.85, 1.15),
        w: 0.0054,
        stiff: 0.9,
        white: () => q,
        grey: u < 0.3 ? 0.5 : 0,
      });
    });
    // belly
    row(12, (u) => {
      const p = body.cast([0, 0.18, lerp(0.03, -0.09, u)], [s * 0.75, -1, 0], -0.002);
      on(body, p, [s * 0.1, -0.55, -0.9], { len: 0.026 * r.range(0.8, 1.2), w: 0.0055, lift: 0.0018 });
    });
    // the back of the thighs
    row(15, (u, i) => {
      const p = body.cast([s * 0.031, lerp(0.212, 0.122, u), lerp(-0.119, -0.11, u)], [s * 0.35 * Math.sin(i * 2.4), -0.1, -1], -0.002);
      on(body, p, [s * 0.1, -1, -0.62], { len: 0.03 * r.range(0.85, 1.15), w: 0.0058, lift: 0.0018, grey: 0.6 * (1 - u) });
    });
    // elbows
    row(6, (u) => {
      const p = body.cast([s * 0.0295, 0.142 + 0.036 * u, 0.041], [s * 0.4, 0.05, -1], -0.002);
      on(body, p, [0, -1, -0.45], { len: 0.022, w: 0.0048 });
    });
  }
  // throat and breast, in rows like shingles
  for (let j = 0, rows = pick(0, 3, 7); j < rows; j++)
    for (let i = 0, n = pick(0, 2, 6); i < n; i++) {
      const v = j / (rows - 1),
        x = (i + (j % 2) * 0.5 - (n - 0.5) / 2) / n,
        clay = v < 0.3 ? head : body,
        from = through(
          [
            [0, 0.264, 0.114],
            [0, 0.238, 0.086],
            [0, 0.206, 0.064],
            [0, 0.174, 0.054],
          ],
          v,
        ),
        p = clay.cast(from, [x * 1.7, -0.35 - 0.1 * v, 1], -0.002);
      on(clay, p, [x * 0.6, -1, 0.35 - 0.35 * v], {
        len: 0.034 * r.range(0.85, 1.2),
        w: 0.0066,
        lift: 0.0022,
        stiff: 0.86,
        dark: 0.84,
        white: v < 0.45 ? () => mark(0.012 - 0.016 * v - Math.abs(x) * 0.02) : undefined,
        grey: 0.45 * ss(0.4, 0.6, v) * ss(1, 0.75, v),
      });
    }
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
/** The brush: a soft spindle under rows of long tufts, grizzled above, pale beneath, with a black end and a dark spot on top near the root. */
function brush(k, D, r, pick) {
  const along = (z) => clamp((-0.146 - z) / LONG),
    N = pick(5, 8, 13),
    M = pick(5, 7, 11),
    tip = (z, j = 0) => ss(0.84, 0.93, along(z) + j),
    hue = (x, y, z, j = 0) => {
      const t = along(z),
        o = y - line(t)[1];
      let c = mix3(mix3(C.base, C.light, 0.75 * ss(0.002, -0.022, o)), C.back, 0.7 * ss(0.002, 0.022, o));
      c = mix3(c, C.dark, 0.8 * bump(t, 0.27, 0.07) * ss(0.006, 0.02, o));
      return mix3(c, C.black, 0.96 * tip(z, j));
    };
  const raw = strand(
    Array.from({ length: N + 1 }, (_, i) => line((i / N) * 0.955)),
    (u) => fat(u * 0.955) * (D ? 0.86 : 1) * (1 - 0.86 * ss(0.86, 1, u)),
    M,
  );
  lay(k, raw, {
    kind: 'fur',
    bones: (x, y, z) => inTail(along(z)),
    paint: (x, y, z) => hue(x, y, z),
    shade: () => (D ? 0.74 : 0.95),
    wind: 0,
    flow: () => [0, 0, -1],
    rough: 0.8,
    phase: 0.4,
    aux: (x, y, z) => 0.8 * ss(-0.012, 0.012, y - line(along(z))[1]),
    snow: 0.6,
  });
  if (!D) return;
  for (let j = 0, rows = pick(0, 4, 8); j < rows; j++)
    for (let i = 0, n = pick(0, 5, 10); i < n; i++) {
      const t = lerp(0.02, 0.8, j / (rows - 1)) + r.range(-0.02, 0.02),
        a = ((i + (j % 2) * 0.5) / n) * TAU + r.range(-0.12, 0.12),
        R = fat(t),
        dir = [Math.cos(a), Math.sin(a), 0],
        len = pick(0, 0.074, 0.058) * r.range(0.85, 1.15) * (1 - 0.18 * t),
        steps = pick(0, 2, 3),
        jit = r.range(-0.045, 0.045);
      const pts = Array.from({ length: steps + 1 }, (_, q) => {
        const u = q / steps,
          tt = clamp(t + (u * len) / LONG),
          e = line(tt),
          past = Math.max(0, t + (u * len) / LONG - 1) * LONG,
          out =
            lerp(R * 0.7, fat(tt) * 1.06 + 0.0035 * (1 - tt), ss(0, 0.55, u)) *
            (1 - 0.35 * ss(0.55, 1, u) * ss(0.7, 1, tt)) *
            (1 - 5 * past);
        return [dir[0] * out + e[0], dir[1] * out + e[1] - 0.004 * u * u, e[2] - past, ...dir];
      });
      tuft(k, pts, pick(0, 0.019, 0.0112), pick(0, 0.006, 0.0042), {
        bones: (x, y, z) => inTail(along(z)),
        paint: (x, y, z) => hue(x, y, z, jit),
        dark: 0.66,
        grey: 0.15 + 0.75 * clamp(0.5 + dir[1]),
      });
    }
}
/** What he carries: an envelope, held by its upper edge. What is written on it is the business of whoever sends him (Looks.page). Its bone is as good as gone until then. */
export const ENVELOPE = [0.076, 0.05];
function letter(k, D, pick) {
  const [w, hgt] = ENVELOPE,
    at = F(...LETTER),
    // it hangs in front of the chin, leaning forward a little
    Y = norm(headward(-0.62, 0.78)),
    X = [1, 0, 0],
    Z = cross(X, Y),
    P = (x, y, z) => [0, 1, 2].map((i) => at[i] + X[i] * x + Y[i] * y + Z[i] * z),
    bow = (x, y) => 0.0032 * (1 - (x / (w / 2)) ** 2) - 0.0045 * ((y - 0.004) / hgt) ** 2,
    nx = pick(1, 4, 10),
    ny = pick(1, 2, 6);
  for (const face of [1, -1]) {
    const raw = { p: [], n: [], g: [], i: [] };
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          v = j / ny,
          x = (u - 0.5) * w,
          y = 0.0045 - hgt * (1 - v),
          swell = 0.0007 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        raw.p.push(...P(x, y, bow(x, y) + face * (0.0005 + swell)));
        const e = 0.001,
          n = norm([-(bow(x + e, y) - bow(x - e, y)) / (2 * e), -(bow(x, y + e) - bow(x, y - e)) / (2 * e), 1]);
        raw.n.push(...[0, 1, 2].map((q) => (X[q] * n[0] + Y[q] * n[1] + Z[q] * n[2]) * face));
        raw.g.push(...(face > 0 ? [0.002 + 0.996 * u, 0.002 + 0.996 * v] : [-1 - u, v]));
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i,
          q = [a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1];
        raw.i.push(...(face > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]));
      }
    lay(k, raw, { kind: 'paper', color: 0xf3ead6, bones: B.note, rough: 0.85, phase: 0.4, snow: 0, wind: 0 });
  }
  if (D < 2) return;
  // the flap at the back, and wax on it
  const f = (x, y, z = -0.0014) => P(x, y, bow(x, y) + z),
    flap = { p: [], n: [], g: [], i: [] };
  for (const [x, y] of [
    [-w / 2 + 0.001, 0.0045],
    [0, 0.0045],
    [w / 2 - 0.001, 0.0045],
    [0, -hgt * 0.52],
    [-w / 4, -hgt * 0.215],
    [w / 4, -hgt * 0.215],
  ]) {
    flap.p.push(...f(x, y, y < -0.01 ? -0.0019 : -0.0012));
    flap.n.push(...Z.map((q) => -q));
    flap.g.push(-1, 0);
  }
  flap.i.push(0, 4, 1, 1, 4, 3, 1, 3, 5, 1, 5, 2);
  lay(k, flap, { kind: 'paper', color: 0xe9dcc0, bones: B.note, rough: 0.85, phase: 0.4, snow: 0, wind: 0 });
  const wax = turned(
      [
        [0.0001, 0.0019],
        [0.0036, 0.0017],
        [0.0041, 0.0021],
        [0.0056, 0.0014],
        [0.0062, 0],
      ],
      14,
    ),
    c = f(0, -hgt * 0.46);
  lay(
    k,
    pose(
      wax,
      c,
      X,
      Z.map((q) => -q),
      cross(
        X,
        Z.map((q) => -q),
      ),
    ),
    {
      kind: 'skin',
      color: 0xb3202a,
      bones: B.note,
      rough: 0.32,
      phase: 0.2,
      snow: 0,
    },
  );
}
