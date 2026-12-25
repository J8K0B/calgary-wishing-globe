import { Vector3 } from 'three';
import { clamp, smoothstep as ss, lerp, makeRng, TAU } from '../../../core/random.js';
import { Flesh, flowField, mix3 } from './flesh.js';
import { lay, ear, pose, mirrored, norm, cross, eyeAxes, eyeball, lid, cord, turned } from './parts.js';
import { lock, hang } from './hair.js';
import { through, strand, limb } from '../lib/sculpt.js';

// The living fox (狐): slim, 0.36 from nose to rump, black stockings, a white bib and a great brush. Nose toward +z, feet at y = 0, left is +x.
const TILT = 0.36,
  cT = Math.cos(TILT),
  sT = Math.sin(TILT);
const POLL = [0, 0.252, 0.124];
/** A point of the head: s along the face toward the nose, up from its axis, x to the left. */
export const F = (s, up, x = 0) => [x, POLL[1] - sT * s + cT * up, POLL[2] + cT * s + sT * up];
const unF = (x, y, z) => {
  const dy = y - POLL[1],
    dz = z - POLL[2];
  return [cT * dz - sT * dy, cT * dy + sT * dz, x];
};
const EYE_R = 0.0055,
  eyeAt = (s) => F(0.0385, 0.0072, s * 0.0142),
  EYE_OUT = [0.66, 0.22, 0.72],
  SLIT = [-0.36, -0.36, 0.8];
export const FOX_MOUTH = [0, -sT, cT, cT * POLL[2] - sT * POLL[1] + 0.036]; // the plane across the head at the corner of the mouth
export const FOX_HINGE = [1, -1].map(
  (s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]).h),
);

const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.18, -0.105]],
  spine: ['hips', [0, 0.186, -0.035]],
  chest: ['spine', [0, 0.182, 0.034]],
  neck: ['chest', [0, 0.198, 0.076]],
  neck2: ['neck', [0, 0.226, 0.102]],
  head: ['neck2', POLL],
  jaw: ['head', F(0.02, -0.012)],
  note: ['head', F(0.066, -0.0135)],
  tail: ['hips', [0, 0.184, -0.146]],
  tail2: ['tail', [0, 0.181, -0.198]],
  tail3: ['tail2', [0, 0.178, -0.253]],
  tail4: ['tail3', [0, 0.175, -0.31]],
  tail5: ['tail4', [0, 0.172, -0.369]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`ear${c}`] = ['head', F(0.005, 0.016, s * 0.015)];
  BONES[`eye${c}`] = ['head', eyeAt(s)];
  BONES[`lid${c}`] = ['head', eyeAt(s)];
}
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
])
  BONES[`ham${c}`] = ['hips', [s * 0.024, 0.166, -0.106]];
for (const [s, c] of [
  [1, 'l'],
  [-1, 'r'],
]) {
  BONES[`f${c}1`] = ['chest', [s * 0.026, 0.158, 0.064]];
  BONES[`f${c}2`] = [`f${c}1`, [s * 0.03, 0.112, 0.038]];
  BONES[`f${c}3`] = [`f${c}2`, [s * 0.0285, 0.043, 0.046]];
  BONES[`f${c}4`] = [`f${c}3`, [s * 0.028, 0.016, 0.0505]];
  BONES[`h${c}1`] = ['hips', [s * 0.028, 0.17, -0.112]];
  BONES[`h${c}2`] = [`h${c}1`, [s * 0.036, 0.118, -0.084]];
  BONES[`h${c}3`] = [`h${c}2`, [s * 0.034, 0.062, -0.142]];
  BONES[`h${c}4`] = [`h${c}3`, [s * 0.034, 0.016, -0.1255]];
}
export const FOX_BONES = BONES;
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])); // makeRig keeps this order

const SIT_TILT = 0.95; // how far the hips lean back when it sits, in fox-moves.js

// ---- the sculpture ------------------------------------------------------------------------------
// across and along, from the middle of the paw
const TOES = {
  f: [
    [-0.0066, 0.0665],
    [-0.0022, 0.0705],
    [0.0024, 0.0703],
    [0.0067, 0.066],
  ],
  h: [
    [-0.0062, -0.1088],
    [-0.0021, -0.105],
    [0.0023, -0.1052],
    [0.0063, -0.1093],
  ],
};
const NECK = [
  [0, 0.176, 0.052, 0.0275, 0.04],
  [0, 0.206, 0.082, 0.023, 0.031],
  [0, 0.233, 0.107, 0.02, 0.025],
  [0, 0.251, 0.123, 0.0195, 0.021],
];
const neck = (c) =>
  c.chain(NECK, {
    bones: [
      [0, B.chest],
      [1, B.neck],
      [2, B.neck2],
      [3, B.head],
    ],
    blend: 0.03,
    skinBlend: 0.035,
  });
function bodyClay() {
  const c = new Flesh({ blend: 0.022, color: 'horse' });
  c.ball([0, 0.158, 0.036], 0.05, { scale: [0.66, 1.02, 1.2], bone: B.chest, skinBlend: 0.05 });
  c.ball([0, 0.164, -0.02], 0.05, { scale: [0.64, 0.8, 1.35], bone: B.spine, blend: 0.03, skinBlend: 0.05 });
  c.ball([0, 0.171, -0.072], 0.05, { scale: [0.54, 0.6, 1.2], bone: B.spine, blend: 0.03, skinBlend: 0.05 });
  c.ball([0, 0.17, -0.114], 0.05, { scale: [0.66, 0.78, 0.86], bone: B.hips, blend: 0.03, skinBlend: 0.045 });
  // the back
  c.chain(
    [
      [0, 0.202, 0.064, 0.018, 0.016],
      [0, 0.198, 0.01, 0.018, 0.014],
      [0, 0.197, -0.06, 0.018, 0.014],
      [0, 0.192, -0.13, 0.016, 0.016],
    ],
    {
      bones: [
        [0, B.chest],
        [1, B.chest],
        [2, B.spine],
        [3, B.hips],
      ],
      blend: 0.024,
    },
  );
  neck(c);
  c.ball([0, 0.176, 0.084], 0.028, { scale: [0.82, 1.18, 0.74], bone: B.chest, blend: 0.026, skinBlend: 0.04 }); // the bib
  c.both((s) => {
    const f = (i) => B[`f${s > 0 ? 'l' : 'r'}${i}`],
      h = (i) => B[`h${s > 0 ? 'l' : 'r'}${i}`],
      X = (x) => s * x;
    c.spindle([X(0.014), 0.2, 0.04], [X(0.026), 0.15, 0.07], 0.024, { flat: 0.58, belly: 0.6, bone: B.chest, blend: 0.02 });
    c.chain(
      [
        [X(0.026), 0.156, 0.06, 0.0145, 0.025],
        [X(0.029), 0.114, 0.042, 0.0122, 0.0172],
        [X(0.029), 0.08, 0.0425, 0.0088, 0.011],
        [X(0.0284), 0.046, 0.0455, 0.0076, 0.0086],
        [X(0.0282), 0.018, 0.05, 0.0078, 0.0086],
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
        blend: 0.02,
        skinBlend: 0.018,
      },
    );
    c.ball([X(0.0282), 0.0108, 0.056], 0.0118, { scale: [0.98, 0.86, 1.3], bone: f(4), blend: 0.008, skinBlend: 0.012 }); // paw
    for (const [a, b] of TOES.f)
      c.ball([X(0.0282) + a, 0.0068, b], 0.005, { scale: [0.82, 1.0, 1.35], bone: f(4), blend: 0.0024, skinBlend: 0.004 });
    // thigh
    c.chain(
      [
        [X(0.021), 0.18, -0.112, 0.02, 0.034],
        [X(0.0305), 0.146, -0.102, 0.0195, 0.0355],
        [X(0.0345), 0.118, -0.09, 0.0155, 0.025],
      ],
      { bone: h(1), blend: 0.022, skinBlend: 0.028 },
    );
    c.chain(
      [
        [X(0.035), 0.12, -0.086, 0.0145, 0.0195],
        [X(0.0348), 0.092, -0.112, 0.0104, 0.0145],
        [X(0.0342), 0.063, -0.14, 0.008, 0.01],
        [X(0.034), 0.04, -0.1335, 0.0072, 0.0086],
        [X(0.034), 0.018, -0.1255, 0.0076, 0.0084],
      ],
      {
        bones: [
          [0, h(2)],
          [1.5, h(2)],
          [2, h(3)],
          [3.6, h(3)],
          [4, h(4)],
        ],
        blend: 0.018,
        skinBlend: 0.018,
      },
    );
    c.ball([X(0.0342), 0.0665, -0.1465], 0.0066, { bone: h(3), blend: 0.007, skinBlend: 0.01 }); // hock
    c.ball([X(0.034), 0.0108, -0.119], 0.0114, { scale: [0.98, 0.86, 1.32], bone: h(4), blend: 0.008, skinBlend: 0.012 });
    for (const [a, b] of TOES.h)
      c.ball([X(0.034) + a, 0.0066, b], 0.0047, { scale: [0.82, 1.0, 1.35], bone: h(4), blend: 0.0024, skinBlend: 0.004 });
  });
  c.chain(
    [
      [0, 0.186, -0.13, 0.02, 0.018],
      [0, 0.183, -0.165, 0.015, 0.015],
      [0, 0.181, -0.19, 0.0135, 0.0135],
    ],
    {
      bones: [
        [0, B.hips],
        [1, B.tail],
        [2, B.tail2],
      ],
      blend: 0.018,
    },
  );
  return c;
}
function headClay() {
  const c = new Flesh({ blend: 0.008, color: 'horse', bone: B.head, skinBlend: 0.018 }),
    rot = [TILT, 0, 0],
    h = (s, up, x, ...r) => [...F(s, up, x), ...r];
  neck(c);
  c.chain(
    [
      h(0.002, 0.001, 0, 0.0225, 0.0195),
      h(0.022, 0.0025, 0, 0.0235, 0.0185),
      h(0.037, 0.0, 0, 0.0178, 0.0142),
      h(0.05, -0.004, 0, 0.0104, 0.0094),
      h(0.068, -0.0065, 0, 0.0068, 0.0066),
      h(0.0835, -0.007, 0, 0.005, 0.0051),
    ],
    { cap: 1, blend: 0.012 },
  );
  c.chain([h(0.03, 0.01, 0, 0.0115, 0.0062), h(0.05, 0.0028, 0, 0.0056, 0.0042), h(0.079, -0.003, 0, 0.0036, 0.003)], { blend: 0.007 }); // the straight bridge of the nose
  c.both((s) => {
    c.spindle(F(0.034, -0.0075, s * 0.013), F(-0.004, -0.01, s * 0.0255), 0.0135, { flat: 0.8, belly: 0.6, blend: 0.011 }); // the ruff of the cheek
    c.ball(F(0.033, 0.014, s * 0.012), 0.0068, { scale: [1.15, 0.72, 1.2], rot, blend: 0.007 }); // brow
    c.ball(eyeAt(s), EYE_R * 1.22, { blend: 0.0042 });
    c.ball(F(0.071, -0.0096, s * 0.0042), 0.0048, { scale: [0.88, 0.8, 1.75], rot, blend: 0.0048 }); // where the whiskers grow
  });
  // lower jaw
  c.chain([h(0.026, -0.0165, 0, 0.011, 0.006), h(0.05, -0.0155, 0, 0.0066, 0.004), h(0.075, -0.0138, 0, 0.004, 0.003)], {
    bones: [
      [0, B.head],
      [0.7, B.jaw],
      [2, B.jaw],
    ],
    blend: 0.004,
  });
  c.ball(F(0.0865, -0.0042), 0.0042, { scale: [1.06, 0.84, 0.86], rot, blend: 0.0024 }); // nose
  c.both((s) => {
    c.ball(
      eyeAt(s).map((q, i) => q + [s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]][i] * 0.006),
      0.0062,
      { cut: true, blend: 0.0016 },
    );
    c.ball(F(0.0898, -0.004, s * 0.0024), 0.001, { cut: true, blend: 0.0008 });
  });
  return c;
}

// ---- colour -------------------------------------------------------------------------------------
const C = {
  base: [172, 84, 40],
  back: [132, 58, 30],
  light: [200, 124, 68],
  sock: [36, 27, 27],
  toe: [45, 31, 29],
  black: [30, 23, 24],
  white: [240, 234, 222],
  cream: [222, 196, 160],
  ember: [120, 52, 28],
};
const bump = (x, a, w) => Math.exp(-(((x - a) / w) ** 2)),
  SEAM = (y, z) => 0.8 * y + 0.6 * z,
  CUT = 0.258; // height along the neck where head and body meet
function coatOf(x, y, z) {
  const ax = Math.abs(x);
  let c = mix3(C.base, C.back, 0.75 * ss(0.186, 0.212, y) * ss(0.03, 0.006, ax));
  c = mix3(c, C.light, 0.55 * bump(y, 0.142, 0.02) * ss(0.016, 0.034, ax) * ss(0.1, 0.0, z));
  const leg = z > -0.03 ? ss(0.128, 0.072, y) : ss(0.105, 0.052, y) * ss(-0.02, -0.06, z);
  c = mix3(c, C.ember, 0.5 * leg * (1 - leg) * 4 * 0.5);
  return mix3(c, C.sock, leg);
}
function faceOf(x, y, z) {
  const [s, up] = unF(x, y, z),
    ax = Math.abs(x);
  let c = mix3(
    coatOf(x, y, z),
    mix3(C.base, C.light, 0.2 + 0.45 * bump(s, 0.026, 0.012) * bump(ax, 0.004, 0.006)),
    ss(CUT - 0.004, CUT + 0.022, SEAM(y, z)),
  );
  c = mix3(c, C.ember, 0.62 * bump(s, 0.0545, 0.0085) * bump(up, -0.001, 0.005) * ss(0.003, 0.0075, ax)); // the dark smudge between eye and whiskers
  const e = eyeAt(1),
    d = Math.hypot(ax - e[0], y - e[1], z - e[2]);
  c = mix3(c, C.black, 0.92 * ss(0.0076, 0.006, d));
  const g = F(0.0468, 0.0012, 0.0092),
    dg = Math.hypot(ax - g[0], y - g[1], z - g[2]);
  c = mix3(c, C.black, 0.7 * ss(0.0038, 0.0014, dg)); // eyeliner, and its tear line
  return mix3(
    c,
    C.black,
    ss(
      0.006,
      0.0048,
      Math.hypot(
        x,
        ...(() => {
          const n = F(0.0865, -0.0042);
          return [y - n[1], z - n[2]];
        })(),
      ),
    ),
  );
}
const mark = (d) => clamp(0.5 + d * 8);
/** White of the face: everything below a line that runs from the nose along the lip, dips under the eye and climbs over the cheek. */
const mask = (x, y, z) => {
  const [s, up] = unF(x, y, z),
    line = through(
      [
        [-0.012, -0.022],
        [0.004, -0.0065],
        [0.016, -0.002],
        [0.028, -0.0075],
        [0.042, -0.0062],
        [0.056, -0.0068],
        [0.0765, -0.0062],
        [0.092, -0.03],
      ],
      clamp((s + 0.012) / 0.104),
    )[1];
  return mark(line - up);
};
/** Bib, belly, and the inside of the thighs. */
const bib = (x, y, z, n) => {
  const front = 0.0215 * ss(0.12, 0.165, y) - Math.abs(x) - 0.012 * ss(0.095, 0.06, z) + 0.004 - 0.075 * clamp(n[1] + 0.1),
    low = Math.min((-n[1] - 0.55) * 0.03, 0.0165 - Math.abs(x)) - 0.02 * ss(0.115, 0.095, y);
  return mark(Math.max(z > 0.05 ? front + 0.006 * n[2] : -1, y > 0.1 ? low : -1));
};

const FLOW = flowField([
  [0.01, 0.21, 0.04, 0, -0.2, -1],
  [0.04, 0.17, 0.02, 0.1, -0.5, -1],
  [0.04, 0.16, -0.05, 0, -0.35, -1],
  [0.035, 0.17, -0.12, 0.1, -0.7, -0.8],
  [0.02, 0.2, 0.09, 0.1, -0.5, -0.8],
  [0.012, 0.18, 0.115, 0.25, -1, -0.15],
  [0.02, 0.24, 0.12, 0.2, -0.5, -0.9],
  [0.03, 0.09, 0.045, 0, -1, 0],
  [0.028, 0.03, 0.05, 0, -1, 0.1],
  [0.04, 0.12, -0.1, 0, -1, -0.5],
  [0.035, 0.04, -0.135, 0, -1, 0.1],
  [0, 0.12, 0, 0, -0.1, -1],
  ...[
    [0.07, 0.002, 0.004],
    [0.05, 0.006, 0.006],
    [0.03, 0.014, 0.008],
    [0.008, 0.018, 0.01],
  ].map(([s, up, x]) => [...F(s, up, x), ...F(-1, 0.05, 0.25).map((q, i) => q - POLL[i])]),
  ...[
    [0.066, -0.008, 0.008],
    [0.035, -0.01, 0.018],
    [0.012, -0.008, 0.026],
  ].map(([s, up, x]) => [...F(s, up, x), ...F(-1, -0.35, 0.55).map((q, i) => q - POLL[i])]),
]);

// ---- the build ----------------------------------------------------------------------------------
let moulds = null;
const mould = () => (moulds ??= { body: bodyClay(), head: headClay() });
export const dropFox = () => {
  moulds = null;
};
/** A tuft of the coat: shaded like the skin it grows from, so only the outline tells. */
function tuft(k, pts, w, t, o) {
  const raw = lock(
      pts,
      (u) => w * lerp(0.6, 1, ss(0, 0.35, u)) * (1 - u) ** 0.42,
      (u) => t * lerp(0.5, 1, ss(0, 0.3, u)) * (1 - u) ** 0.5,
      { sides: o.sides ?? 3 },
    ),
    a = pts[0],
    b = pts[pts.length - 1],
    d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
    S = o.sides ?? 3;
  for (let v = 0; v < raw.u.length; v++) {
    const q = pts[Math.min(pts.length - 1, Math.floor(v / S))],
      n = norm([0, 1, 2].map((i) => q[3 + i] + raw.n[v * 3 + i] * 0.45));
    raw.n[v * 3] = n[0];
    raw.n[v * 3 + 1] = n[1];
    raw.n[v * 3 + 2] = n[2];
  }
  lay(k, raw, {
    kind: 'fur',
    bones: o.bones,
    paint: o.paint,
    shade: (x, y, z, v) => lerp(o.dark ?? 0.72, 1.04, ss(0, 0.6, raw.u[v])),
    loft: o.white,
    flow: () => d,
    fray: raw.u,
    rough: 0.8,
    phase: 0.8,
    snow: 0.5,
  });
}
// the bone of the brush
const line = (t) => {
  const p = through(
    [
      [0, 0.1845, -0.14],
      [0, 0.182, -0.198],
      [0, 0.179, -0.256],
      [0, 0.176, -0.314],
      [0, 0.173, -0.372],
      [0, 0.171, -0.43],
    ],
    t,
  );
  return p;
};
const fat = (t) => 0.0125 + 0.03 * Math.sin(Math.PI * clamp(0.04 + t * 0.92) ** 0.86) ** 0.9 * (1 - 0.45 * ss(0.72, 1, t));

export function buildFox(k) {
  const D = k.d,
    { body, head } = mould(),
    r = makeRng('fox'),
    pick = (...a) => a[D];
  const hide = (clay, cell, lo, hi, keep, paint, mk, long, lip, snow) => {
    const raw = clay.skin(cell, lo, hi, keep),
      open = clay.openness(raw, 0.006, 0.022, clay === body ? head : body),
      nor = (i) => [raw.n[i * 3], raw.n[i * 3 + 1], raw.n[i * 3 + 2]];
    lay(k, raw, {
      kind: 'fur',
      bones: (x, y, z) => clay.bonesAt(x, y, z),
      paint,
      shade: (x, y, z, i) => 0.55 + 0.45 * open[i],
      loft: (i, x, y, z) => mk(x, y, z, nor(i)),
      flow: FLOW,
      rough: long,
      aux: lip,
      phase: 0.2,
      snow,
    });
  };
  const lip = (x, y, z) => {
    const [s, up] = unF(x, y, z),
      t = -0.012 + 0.0014 * ss(0.05, 0.036, s) + 0.0008 * ss(0.07, 0.085, s);
    return clamp(0.5 + ((up - t) / 0.04) * 2.0);
  };
  const c0 = pick(0.029, 0.0218, 0.0126),
    c1 = pick(0.0145, 0.0129, 0.0072),
    c2 = pick(0.016, 0.0106, 0.0056),
    low = 0.118,
    up = (y, z) => SEAM(y, z) > CUT - c2 * 0.55;
  hide(
    body,
    c0,
    [-0.052, 0.09, -0.17],
    [0.052, 0.262, 0.125],
    (x, y, z) => !(SEAM(y, z) > CUT + c0 * 0.55) && y > low - c0 * 0.55 && !(z < -0.16 - c0 * 0.4),
    coatOf,
    bib,
    0.55,
    1,
    0.8,
  );
  if (D) hide(body, c1, [-0.056, 0, -0.158], [0.056, 0.14, 0.082], (x, y) => y < low + c1 * 0.55, coatOf, bib, 0.25, 1, 0.5);
  else
    for (const s of [1, -1])
      for (const rows of [
        [
          [0.028, 0.135, 0.05, 0.013, 0.02],
          [0.029, 0.08, 0.043, 0.0095, 0.0115],
          [0.0284, 0.04, 0.046, 0.008, 0.009],
          [0.0282, 0.006, 0.056, 0.0115, 0.015],
        ],
        [
          [0.031, 0.138, -0.1, 0.018, 0.031],
          [0.0348, 0.092, -0.112, 0.0108, 0.015],
          [0.0342, 0.062, -0.141, 0.008, 0.01],
          [0.034, 0.006, -0.119, 0.0115, 0.015],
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
          phase: 0.2,
          snow: 0.5,
          wind: 0,
        });
      }
  const near = (x, y, z, m) => {
      const e = eyeAt(1),
        [s] = unF(x, y, z);
      return s > 0.052 + m || Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]) < 0.0115 - m;
    },
    lo = [-0.036, 0.195, 0.085],
    hi = [0.036, 0.285, 0.218];
  if (D === 2) {
    hide(head, c2, lo, hi, (x, y, z) => up(y, z) && !near(x, y, z, c2 * 0.7), faceOf, mask, 0.4, 1, 0.3);
    hide(
      head,
      0.0028,
      lo,
      hi,
      Object.assign((x, y, z) => near(x, y, z, 0), { zone: (x, y, z, r) => near(x, y, z, -r) }),
      faceOf,
      mask,
      0.1,
      lip,
      0,
    );
  } else hide(head, c2, lo, hi, (x, y, z) => up(y, z), faceOf, mask, 0.3, lip, 0.2);

  // eyes: narrow, golden, a slit for a pupil
  for (const s of [1, -1]) {
    const c = s > 0 ? 'L' : 'R',
      at = eyeAt(s),
      A = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]);
    if (D) {
      lay(k, eyeball(at, EYE_R, A, pick(0, 2, 4), pick(0, 6, 12)), {
        kind: 'ice',
        color: 0xe09a1e,
        bones: B[`eye${c}`],
        phase: 0.3,
        rough: 0.06,
        snow: 0,
      });
      const top = lid(at, EYE_R * 1.12, A, pick(0, 3, 8), pick(0, 1, 3), { from: 0.48, to: 1.9, half: 1.32, corner: 0.99 }),
        bot = lid(at, EYE_R * 1.1, { ...A, v: A.v.map((q) => -q) }, pick(0, 3, 8), pick(0, 1, 2), {
          from: 0.5,
          to: 1.7,
          half: 1.32,
          corner: 0.99,
        });
      const rim = (e) => (x, y, z, i) => mix3(C.black, C.base, 0.8 * ss(0.25, 0.8, e.g[i * 2] / (EYE_R * 1.6)));
      lay(k, top, { kind: 'fur', bones: B[`lid${c}`], paint: rim(top), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
      lay(k, bot, { kind: 'fur', bones: B.head, paint: rim(bot), flow: FLOW, rough: 0.05, aux: 1, wind: 0, snow: 0 });
    }
    // sharp ears, black behind, pale silk within
    const e = ear(
        { len: 0.043, w: 0.0172, roll: [3.0, 1.5], bend: 0.04, back: -0.04, fat: 0.95, thick: 0.09 },
        pick(2, 3, 7),
        pick(2, 3, 6),
      ),
      Y = norm([0.36, 0.92, 0.0]),
      Z0 = [0.42, -0.1, 0.9],
      X = norm(cross(Y, Z0)),
      Z = cross(X, Y);
    let m = pose(e, F(0.004, 0.0115, 0.0145), X, Y, Z);
    if (s < 0) m = mirrored(m);
    lay(k, m, {
      kind: 'fur',
      bones: B[`ear${c}`],
      paint: (x, y, z, i) => {
        const v = e.v[i];
        return e.inner[i] === 1 ? mix3(C.cream, C.black, 0.55 * ss(0.35, 0.0, v)) : mix3(C.base, C.black, ss(0.1, 0.42, v));
      },
      flow: () => (s > 0 ? Y : [-Y[0], Y[1], Y[2]]),
      rough: 0.2,
      aux: 1,
      wind: 0,
      snow: 0.3,
    });
    if (D === 2)
      for (let i = 0; i < 7; i++) {
        const v = 0.06 + i * 0.075,
          q = (j) => {
            const a = F(0.004, 0.0115, 0.0145),
              x = (i % 2 ? 1 : -1) * (0.0052 - 0.0036 * j) * (1 - 0.3 * v),
              p = [0, 1, 2].map((t) => a[t] + Y[t] * (v + 0.3 * j) * 0.043 + X[t] * x + Z[t] * (0.004 + 0.0022 * j));
            if (s < 0) p[0] *= -1;
            return [...p, ...(s > 0 ? Z : [-Z[0], Z[1], Z[2]])];
          };
        tuft(k, [q(0), q(0.5), q(1)], 0.0026, 0.001, { bones: B[`ear${c}`], paint: () => [236, 214, 184], white: () => 0, dark: 0.8 });
      }
    if (D === 2)
      for (let i = 0; i < 4; i++) {
        // whiskers
        const a = F(0.0715 - 0.0028 * i, -0.0085 - 0.0012 * (i % 2), s * 0.0072),
          len = 0.02 + 0.004 * (i % 3),
          d = norm([s * 0.86, 0.04 + 0.09 * (i - 1.5), -0.3 - 0.12 * i]),
          P = [0, 0.5, 1].map((u) => [a[0] + d[0] * len * u, a[1] + d[1] * len * u - 0.0036 * u * u, a[2] + d[2] * len * u, 0, 1, 0]);
        lay(k, lock(P, 0.00042, 0.00042, { sides: 3 }), { kind: 'wool', color: 0x2a201e, bones: B.head, wind: 0, snow: 0 });
      }
  }
  if (D) {
    const N = F(0.0872, -0.0036),
      Q = turned(
        [
          [0.0003, 0.0046],
          [0.0032, 0.0038],
          [0.005, 0.0014],
          [0.0046, -0.0012],
          [0.003, -0.003],
        ],
        pick(0, 6, 12),
        { flat: 0.8 },
      );
    lay(
      k,
      pose(
        Q,
        [N[0], N[1] - 0.0002, N[2] - 0.0012],
        [1, 0, 0],
        norm(F(1, 0.1).map((q, i) => q - POLL[i])),
        norm(cross([1, 0, 0], norm(F(1, 0.1).map((q, i) => q - POLL[i])))),
      ),
      { kind: 'skin', color: 0x1a1416, bones: B.head, rough: 0.28, phase: 0.2, snow: 0 },
    );
  }
  if (D === 2)
    for (const s of [1, -1])
      for (const [leg, X0, R] of [
        ['f', 0.0282, 0.0048],
        ['h', 0.034, 0.0045],
      ]) {
        // four toes to a paw: the skin of the leg is too coarse for them
        const Y = norm([0, -0.2, 1]),
          dome = turned(
            [
              [0.0002, R * 1.75],
              [R * 0.7, R * 1.32],
              [R * 0.98, -R * 0.1],
            ],
            6,
          );
        for (const [a, b] of TOES[leg])
          lay(k, pose(dome, [s * X0 + a, 0.007, b], [1, 0, 0], Y, cross([1, 0, 0], Y)), {
            kind: 'fur',
            paint: () => C.toe,
            bones: B[`${leg}${s > 0 ? 'l' : 'r'}4`],
            flow: () => Y,
            rough: 0.12,
            aux: 1,
            wind: 0,
            snow: 0,
          });
      }
  haunch(k, D, pick);
  fluff(k, D, body, head, r, pick);
  brush(k, D, r, pick);
  note(k, D, pick);
}
/** The thigh of a fox that sits: folded, it is twice as thick. Its bone has no size until then. Shaped where it will be, then turned back into the pose at rest. */
function haunch(k, D, pick) {
  if (!D) return;
  const a = SIT_TILT,
    back = ([x, y, z]) => {
      const dy = y - 0.055,
        dz = z + 0.135;
      return [x, 0.18 + dy * Math.cos(a) - dz * Math.sin(a), -0.105 + dy * Math.sin(a) + dz * Math.cos(a)];
    },
    turn = ([x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  for (const s of [1, -1]) {
    const c = new Flesh({ blend: 0.016, color: 'horse' });
    c.ball([s * 0.035, 0.056, -0.124], 0.034, { scale: [0.66, 1.14, 1.32], rot: [-0.42, 0, 0] });
    c.ball([s * 0.0385, 0.037, -0.086], 0.022, { scale: [0.76, 1.0, 1.22], rot: [0.35, 0, 0] });
    const raw = c.skin(pick(0, 0.0205, 0.011), [-0.075, 0, -0.18], [0.075, 0.105, -0.05]),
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
      paint: () => C.base,
      shade: (x, y, z, i) => 0.74 + 0.26 * clamp(raw.n[i * 3 + 1] + raw.n[i * 3 + 2] * 0.5 + 0.6),
      flow: () => dir,
      rough: 0.55,
      aux: 1,
      wind: 0,
      snow: 0.5,
    });
  }
}

/** Where the winter coat stands away from the body: cheeks, throat, bib, belly, elbows, the back of the thighs, the shoulders. */
function fluff(k, D, body, head, r, pick) {
  if (!D) return;
  const S = 3,
    plant = (clay, p, dir, len, w, { lift = 0.0016, stiff = 0.82, stick = 0.25, steps = pick(0, 2, 3), dark, down } = {}, white) => {
      const pts = hang(clay, p, dir, { len, steps, stiff, lift, stick, down, others: [clay === head ? body : head] }),
        at = clay.bonesAt(p[0], p[1], p[2]);
      tuft(k, pts, w * (D === 1 ? 1.7 : 1), w * 0.55, {
        bones: at,
        paint: (x, y, z) => (clay === head ? faceOf : coatOf)(x, y, z),
        white,
        dark,
        sides: S,
      });
    };
  const m = D === 1 ? 0.36 : 1;
  for (const s of [1, -1]) {
    const own = (d) => () => mark(d),
      // as white as the coat it grows from
      skin = (p) => {
        const m = bib(...p, body.out(...p));
        return () => m;
      };
    // cheeks
    for (let i = 0, n = Math.round(9 * m); i < n; i++) {
      const u = i / (n - 1),
        a = lerp(-0.1, 1.9, u),
        p = head.cast(
          F(0.006 - 0.004 * u, -0.004, 0),
          [
            s * Math.cos(a - 0.5),
            ...F(0, -Math.sin(a - 0.5) * 1)
              .slice(1)
              .map((q, j) => q - POLL[j + 1]),
          ],
          -0.002,
        );
      plant(
        head,
        p,
        [s * 0.6, -0.35 - 0.55 * u, -0.62 + 0.25 * u],
        0.0225 * r.range(0.85, 1.15),
        0.0058,
        { stiff: 0.9 },
        own(u < 0.12 ? -0.02 : 0.02),
      );
    }
    // belly
    for (let i = 0, n = Math.round(10 * m); i < n; i++) {
      const u = i / (n - 1),
        p = body.cast([0, 0.152, lerp(0.03, -0.085, u)], [s * 0.75, -1, 0], -0.002);
      plant(body, p, [s * 0.1, -0.55, -0.9], 0.022 * r.range(0.8, 1.2), 0.0056, { lift: 0.0018 }, skin(p));
    }
    // the back of the thighs
    for (let i = 0, n = Math.round(11 * m); i < n; i++) {
      const u = i / (n - 1),
        p = body.cast([s * 0.03, lerp(0.176, 0.098, u), lerp(-0.112, -0.104, u)], [s * 0.35 * Math.sin(i * 2.4), -0.1, -1], -0.002);
      plant(body, p, [s * 0.1, -1, -0.62], 0.025 * r.range(0.85, 1.15), 0.006, { lift: 0.0018 }, own(-0.05));
    }
    // elbows
    for (let i = 0, n = Math.round(4 * m); i < n; i++) {
      const p = body.cast([s * 0.028, 0.118 + 0.008 * i, 0.04], [s * 0.4, 0.05, -1], -0.002);
      plant(body, p, [0, -1, -0.45], 0.02, 0.005, {}, own(-0.05));
    }
  }
  for (let j = 0, rows = pick(0, 3, 5); j < rows; j++)
    for (let i = 0, n = pick(0, 2, 5); i < n; i++) {
      // the bib, in rows like shingles
      const v = j / (rows - 1),
        x = (i + (j % 2) * 0.5 - (n - 0.5) / 2) / n,
        clay = v < 0.3 ? head : body,
        from = through(
          [
            [0, 0.226, 0.108],
            [0, 0.202, 0.08],
            [0, 0.172, 0.06],
            [0, 0.146, 0.05],
          ],
          v,
        ),
        p = clay.cast(from, [x * 1.7, -0.35 - 0.1 * v, 1], -0.002);
      plant(clay, p, [x * 0.7, -1, 0.35 - 0.35 * v], 0.028 * r.range(0.85, 1.15), 0.0078, { lift: 0.0024, stiff: 0.86, dark: 0.8 }, () =>
        mark(0.016 - Math.abs(x) * 0.024),
      );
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
/** The brush: a soft spindle under rows of long tufts, russet, dark along the top, with a white tip. */
function brush(k, D, r, pick) {
  const along = (z) => clamp((-0.14 - z) / 0.29),
    N = pick(5, 8, 13),
    M = pick(5, 7, 11),
    white = (z, j = 0) => mark((-z - 0.366 + j) * 0.9),
    hue = (x, y, z) =>
      mix3(
        mix3(C.base, C.light, 0.35 * ss(0.0, -0.03, y - 0.178)),
        C.back,
        0.72 * ss(0.002, 0.026, y - 0.18) + 0.25 * ss(0.62, 0.78, along(z)),
      );
  const raw = strand(
    Array.from({ length: N + 1 }, (_, i) => line((i / N) * 0.955)),
    (u) => fat(u * 0.955) * (D ? 0.86 : 1) * (1 - 0.86 * ss(0.88, 1, u)),
    M,
  );
  lay(k, raw, {
    kind: 'fur',
    bones: (x, y, z) => inTail(along(z)),
    paint: hue,
    shade: () => (D ? 0.74 : 0.95),
    loft: (i, x, y, z) => white(z),
    flow: () => [0, 0, -1],
    rough: 0.8,
    aux: 1,
    phase: 0.2,
    snow: 0.6,
  });
  if (!D) return;
  for (let j = 0, rows = pick(0, 4, 9); j < rows; j++)
    for (let i = 0, n = pick(0, 5, 10); i < n; i++) {
      const t = lerp(0.02, 0.8, j / (rows - 1)) + r.range(-0.02, 0.02),
        a = ((i + (j % 2) * 0.5) / n) * TAU + r.range(-0.12, 0.12),
        R = fat(t),
        dir = [Math.cos(a), Math.sin(a), 0],
        len = pick(0, 0.084, 0.064) * r.range(0.85, 1.15) * (1 - 0.18 * t),
        steps = pick(0, 2, 3),
        jit = r.range(-0.012, 0.012);
      const pts = Array.from({ length: steps + 1 }, (_, q) => {
        const u = q / steps,
          tt = clamp(t + (u * len) / 0.29),
          e = line(tt),
          past = Math.max(0, t + (u * len) / 0.29 - 1) * 0.29,
          out =
            lerp(R * 0.7, fat(tt) * 1.06 + 0.0035 * (1 - tt), ss(0, 0.55, u)) *
            (1 - 0.35 * ss(0.55, 1, u) * ss(0.7, 1, tt)) *
            (1 - 5 * past);
        return [dir[0] * out + e[0], dir[1] * out + e[1] - 0.004 * u * u, e[2] - past, ...dir];
      });
      tuft(k, pts, pick(0, 0.02, 0.012), pick(0, 0.006, 0.0042), {
        bones: (x, y, z) => inTail(along(z)),
        paint: hue,
        white: (v, x, y, z) => white(z, jit),
        dark: 0.66,
        sides: 3,
      });
    }
}
/** 結び文: a letter folded into a strip and tied with red thread, held crosswise in the mouth. Its bone is as good as gone until somebody asks for it. */
function note(k, D, pick) {
  const at = F(0.066, -0.0135),
    w = 0.0225,
    X = [1, 0, 0],
    Z = norm(F(1, 0).map((q, i) => q - POLL[i])),
    Y = cross(Z, X),
    P = (x, y, z) => [0, 1, 2].map((i) => at[i] + X[i] * x + Y[i] * y + Z[i] * z),
    raw = { p: [], n: [], g: [], i: [] };
  const n = pick(2, 6, 12),
    // the strip in section: two flat folds
    rows = [
      [-0.0062, 0.0016],
      [-0.002, 0.0024],
      [0.0036, 0.002],
      [0.0066, 0.0004],
      [0.0036, -0.0012],
      [-0.0034, -0.0016],
    ];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i < rows.length; i++) {
      const u = (j / n) * 2 - 1,
        pinch = lerp(0.52, 1, ss(0.04, 0.3, Math.abs(u))),
        [z, y] = rows[i],
        x = u * w + 0.0016 * Math.sign(u) * (z / 0.006) * Math.abs(u);
      raw.p.push(...P(x, y * lerp(1.5, 1, ss(0, 0.3, Math.abs(u))) - 0.003 * u * u, z * pinch));
      const q = rows[(i + 1) % 6],
        b = rows[(i + 5) % 6],
        nz = q[1] - b[1],
        ny = -(q[0] - b[0]),
        l = Math.hypot(nz, ny) || 1;
      raw.n.push(...[0, 1, 2].map((e) => (Y[e] * -ny + Z[e] * -nz) / l));
      raw.g.push(x, z);
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 6; i++) {
      const a = j * 6 + i,
        b = j * 6 + ((i + 1) % 6);
      raw.i.push(a, b, b + 6, a, b + 6, a + 6);
    }
  for (const [j, f] of [
    [0, 1],
    [n, 0],
  ])
    for (let i = 1; i < 5; i++) {
      const o = j * 6;
      raw.i.push(o, o + (f ? i : i + 1), o + (f ? i + 1 : i));
    }
  lay(k, pose(raw, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]), {
    kind: 'paper',
    color: 0xf4eddd,
    bones: B.note,
    rough: 0.85,
    phase: 0.4,
    snow: 0,
  });
  if (!D) return;
  const red = { kind: 'straw', color: 0xc8261c, bones: B.note, phase: 0.9, snow: 0 },
    R = 0.0009,
    sd = pick(0, 3, 3),
    m = pick(0, 4, 8);
  for (const o of [-0.0011, 0.0011])
    for (const c of [0.0112, -0.0112])
      lay(
        k,
        cord(
          Array.from({ length: m + 1 }, (_, i) => {
            const a = (i / m) * TAU;
            return P(c + o + 0.0002 * Math.sin(a), 0.0004 + 0.003 * Math.sin(a), 0.0002 + 0.0068 * Math.cos(a));
          }),
          R,
          sd,
        ),
        red,
      );
  for (const s of [1, -1]) {
    lay(
      k,
      cord(
        Array.from({ length: m + 1 }, (_, i) => {
          const a = (i / m) * TAU;
          return P(0.0112 + s * (0.004 - 0.004 * Math.cos(a)), 0.0036 + 0.0004 * Math.sin(a), 0.004 + 0.0022 * Math.sin(a));
        }),
        R,
        sd,
      ),
      red,
    );
    lay(
      k,
      cord(
        [0, 0.4, 0.75, 1].map((u) => P(0.0112 + s * 0.003 * u, 0.0034 - 0.012 * u * u, 0.005 + 0.0058 * ss(0, 0.5, u))),
        R,
        sd,
      ),
      red,
    );
  }
}
