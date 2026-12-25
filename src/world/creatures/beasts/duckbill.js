import { Vector3 } from 'three';
import { clamp, lerp, noise3, smoothstep as ss } from '../../../core/random.js';
import { Flesh, mix3 } from './flesh.js';
import { eyeAxes, eyeball, lay, lid } from './parts.js';

// A neighbour from about 75 million years ago: a duck-billed dinosaur with a long hollow crest (Parasaurolophus). Its bones lie in the banks of the Red Deer River,
// two hours' drive from here. The crest is thought to have been its trombone.
// Sculpted at the size of a dog, because quad.js knows how to walk that, and shown much larger. Nose toward +z, feet at y = 0, left is +x.
const TILT = 0.4, // the head hangs a little
  cT = Math.cos(TILT),
  sT = Math.sin(TILT);
const POLL = [0, 0.347, 0.272];
/** A point of the head: s along the face toward the bill, up from its axis, x to the left. */
const F = (s, up, x = 0) => [x, POLL[1] - sT * s + cT * up, POLL[2] + cT * s + sT * up];
const unF = (x, y, z) => {
  const dy = y - POLL[1],
    dz = z - POLL[2];
  return [cT * dz - sT * dy, cT * dy + sT * dz, x];
};
const EYE_R = 0.0066,
  eyeAt = (s) => F(0.045, 0.0165, s * 0.0215),
  EYE_OUT = [0.93, 0.18, 0.32],
  SLIT = [-0.3, -0.05, 0.95];
export const BILL = F(0.142, -0.026); // the tip of the bill: what touches the water

const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.305, -0.115]],
  spine: ['hips', [0, 0.312, -0.02]],
  chest: ['spine', [0, 0.285, 0.085]],
  neck: ['chest', [0, 0.276, 0.158]],
  neck2: ['neck', [0, 0.304, 0.216]],
  head: ['neck2', POLL],
  jaw: ['head', F(0.012, -0.024)],
  tail: ['hips', [0, 0.303, -0.21]],
  tail2: ['tail', [0, 0.301, -0.32]],
  tail3: ['tail2', [0, 0.292, -0.44]],
  tail4: ['tail3', [0, 0.28, -0.56]],
  tail5: ['tail4', [0, 0.268, -0.67]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`ear${c}`] = ['head', F(0.01, 0.01, s * 0.02)]; // it has none, but quad.js would like to move them
  BONES[`eye${c}`] = ['head', eyeAt(s)];
  BONES[`lid${c}`] = ['head', eyeAt(s)];
}
for (const [s, c] of [
  [1, 'l'],
  [-1, 'r'],
]) {
  BONES[`f${c}1`] = ['chest', [s * 0.045, 0.222, 0.128]];
  BONES[`f${c}2`] = [`f${c}1`, [s * 0.0555, 0.138, 0.09]];
  BONES[`f${c}3`] = [`f${c}2`, [s * 0.0535, 0.056, 0.108]];
  BONES[`f${c}4`] = [`f${c}3`, [s * 0.052, 0.02, 0.119]];
  BONES[`h${c}1`] = ['hips', [s * 0.043, 0.288, -0.12]];
  BONES[`h${c}2`] = [`h${c}1`, [s * 0.066, 0.18, -0.055]];
  BONES[`h${c}3`] = [`h${c}2`, [s * 0.061, 0.08, -0.147]];
  BONES[`h${c}4`] = [`h${c}3`, [s * 0.059, 0.028, -0.113]];
}
export const DUCKBILL_BONES = BONES;
export const DUCKBILL_HINGE = [1, -1].map(
  (s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]).h),
);
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])); // makeRig keeps this order

// ---- the sculpture ------------------------------------------------------------------------------
const NECK = [
  [0, 0.262, 0.118, 0.05, 0.068],
  [0, 0.278, 0.166, 0.04, 0.054],
  [0, 0.306, 0.216, 0.0325, 0.042],
  [0, 0.334, 0.25, 0.028, 0.034],
  [0, 0.346, 0.274, 0.0255, 0.03],
];
const TAIL = [
  [0, 0.302, -0.17, 0.056, 0.078],
  [0, 0.303, -0.235, 0.042, 0.066],
  [0, 0.301, -0.32, 0.03, 0.054],
  [0, 0.292, -0.44, 0.021, 0.042],
  [0, 0.28, -0.56, 0.014, 0.03],
  [0, 0.268, -0.67, 0.0088, 0.019],
  [0, 0.262, -0.78, 0.0045, 0.0085],
];
const neck = (c) =>
  c.chain(NECK, {
    bones: [
      [0, B.chest],
      [1, B.neck],
      [2, B.neck2],
      [3.4, B.head],
    ],
    blend: 0.045,
    skinBlend: 0.06,
  });
function bodyClay() {
  const c = new Flesh({ blend: 0.045 });
  // a deep, narrow body, hung from the hips like a bridge
  c.chain(
    [
      [0, 0.304, -0.175, 0.056, 0.08],
      [0, 0.297, -0.12, 0.071, 0.094],
      [0, 0.284, -0.045, 0.083, 0.101],
      [0, 0.267, 0.03, 0.084, 0.1],
      [0, 0.25, 0.092, 0.074, 0.09],
      [0, 0.248, 0.142, 0.054, 0.068],
    ],
    {
      bones: [
        [0, B.hips],
        [1, B.hips],
        [2, B.spine],
        [3, B.chest],
      ],
      blend: 0.04,
      skinBlend: 0.07,
    },
  );
  // the high spines over the hips
  c.chain(
    [
      [0, 0.335, -0.25, 0.017, 0.036],
      [0, 0.362, -0.15, 0.022, 0.04],
      [0, 0.363, -0.07, 0.023, 0.038],
      [0, 0.342, 0.02, 0.022, 0.032],
      [0, 0.318, 0.09, 0.02, 0.026],
    ],
    {
      bones: [
        [0, B.tail],
        [1, B.hips],
        [2, B.spine],
        [3.4, B.chest],
      ],
      blend: 0.036,
    },
  );
  neck(c);
  c.chain(TAIL, {
    bones: [
      [0, B.hips],
      [1, B.tail],
      [2, B.tail2],
      [3, B.tail3],
      [4, B.tail4],
      [5, B.tail5],
    ],
    blend: 0.04,
    skinBlend: 0.05,
  });
  c.both((s) => {
    const f = (i) => B[`f${s > 0 ? 'l' : 'r'}${i}`],
      h = (i) => B[`h${s > 0 ? 'l' : 'r'}${i}`],
      X = (x) => s * x;
    c.spindle([X(0.03), 0.29, 0.085], [X(0.049), 0.2, 0.134], 0.042, { flat: 0.55, belly: 0.62, bone: B.chest, blend: 0.03 }); // shoulder blade
    c.chain(
      [
        [X(0.045), 0.222, 0.126, 0.026, 0.042],
        [X(0.0555), 0.14, 0.091, 0.0205, 0.0275],
        [X(0.0545), 0.098, 0.099, 0.0162, 0.0195],
        [X(0.0535), 0.056, 0.108, 0.014, 0.0158],
        [X(0.052), 0.022, 0.119, 0.015, 0.0162],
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
        skinBlend: 0.03,
      },
    );
    c.ball([X(0.052), 0.013, 0.127], 0.0168, { scale: [1.02, 0.8, 1.3], bone: f(4), blend: 0.012, skinBlend: 0.016 });
    // the thigh: a ham the size of a cow
    c.chain(
      [
        [X(0.036), 0.302, -0.128, 0.042, 0.082],
        [X(0.054), 0.24, -0.1, 0.04, 0.069],
        [X(0.065), 0.182, -0.06, 0.03, 0.043],
      ],
      { bone: h(1), blend: 0.036, skinBlend: 0.05 },
    );
    c.chain(
      [
        [X(0.066), 0.184, -0.058, 0.029, 0.036],
        [X(0.0645), 0.136, -0.102, 0.0245, 0.034],
        [X(0.061), 0.08, -0.146, 0.018, 0.022],
        [X(0.06), 0.053, -0.131, 0.0172, 0.0205],
        [X(0.059), 0.028, -0.113, 0.0205, 0.021],
      ],
      {
        bones: [
          [0, h(2)],
          [1.6, h(2)],
          [2, h(3)],
          [3.5, h(3)],
          [4, h(4)],
        ],
        blend: 0.03,
        skinBlend: 0.03,
      },
    );
    c.ball([X(0.059), 0.017, -0.1], 0.026, { scale: [1.1, 0.68, 1.15], bone: h(4), blend: 0.016, skinBlend: 0.02 });
    // three toes: that is where the brand comes from
    for (const a of [-0.46, 0, 0.46]) {
      const l = a ? 0.056 : 0.068,
        at = (d, y) => [X(0.059) + Math.sin(a) * d, y, -0.103 + Math.cos(a) * d];
      c.chain(
        [
          [...at(0.01, 0.017), 0.0125, 0.0135],
          [...at(l * 0.6, 0.0125), 0.0115, 0.0112],
          [...at(l, 0.0088), 0.0112, 0.0082],
        ],
        { bone: h(4), blend: 0.009, skinBlend: 0.012, cap: 0.7 },
      );
    }
  });
  return c;
}
const h = (s, up, x, ...r) => [...F(s, up, x), ...r];
function headClay() {
  const c = new Flesh({ blend: 0.014, bone: B.head, skinBlend: 0.026 });
  neck(c);
  c.chain(
    [
      h(-0.01, 0.0, 0, 0.0245, 0.0285),
      h(0.028, 0.002, 0, 0.0255, 0.0285),
      h(0.06, -0.0015, 0, 0.0205, 0.0235),
      h(0.092, -0.0085, 0, 0.0148, 0.0158),
      h(0.115, -0.0135, 0, 0.0172, 0.0112), // and there it widens into the bill
      h(0.133, -0.0178, 0, 0.0205, 0.0072),
      h(0.142, -0.0215, 0, 0.0185, 0.005),
    ],
    { cap: 0.6, blend: 0.016 },
  );
  c.both((s) => {
    c.spindle(F(-0.004, -0.013, s * 0.015), F(0.076, -0.013, s * 0.0125), 0.0185, { flat: 0.7, belly: 0.42, blend: 0.016 }); // the cheek, full of teeth
    c.ball(eyeAt(s), EYE_R * 1.3, { blend: 0.007 });
    c.ball(F(0.044, 0.0245, s * 0.0185), 0.0072, { scale: [0.8, 0.6, 1.6], rot: [TILT, 0, 0], blend: 0.008 }); // brow
    c.ball(F(0.113, -0.0055, s * 0.0098), 0.0046, { scale: [0.9, 0.7, 1.8], rot: [TILT, 0, 0], cut: true, blend: 0.004 }); // nostril
  });
  // the crest: up the face, over the eyes, and as far again behind the head
  c.chain(CREST, { cap: 0.9, blend: 0.011, skinBlend: 0.012 });
  c.both((s) => {
    c.ball(
      eyeAt(s).map((q, i) => q + [s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]][i] * 0.0068),
      0.0074,
      { cut: true, blend: 0.0022 },
    );
  });
  return c;
}
const CREST = [
  h(0.092, 0.006, 0, 0.0075, 0.0075),
  h(0.062, 0.0225, 0, 0.0096, 0.0105),
  h(0.026, 0.0425, 0, 0.0106, 0.0125),
  h(-0.018, 0.0655, 0, 0.0108, 0.0132),
  h(-0.066, 0.0845, 0, 0.0108, 0.0134),
  h(-0.114, 0.0955, 0, 0.0106, 0.0132),
  h(-0.156, 0.0965, 0, 0.0098, 0.0122),
  h(-0.181, 0.0925, 0, 0.0082, 0.0098),
];
function jawClay() {
  const c = new Flesh({ blend: 0.01, bone: B.jaw, skinBlend: 0.014 });
  c.chain([h(0.004, -0.027, 0, 0.0182, 0.0125), h(0.05, -0.0295, 0, 0.0142, 0.0108), h(0.094, -0.0285, 0, 0.0115, 0.0078), h(0.12, -0.0285, 0, 0.0155, 0.0056), h(0.133, -0.0295, 0, 0.0155, 0.0042)]); // prettier-ignore
  return c;
}

// ---- colour -------------------------------------------------------------------------------------
const C = {
  back: [104, 92, 52],
  flank: [158, 142, 88],
  belly: [226, 208, 160],
  dark: [54, 46, 34],
  rust: [178, 74, 36],
  ember: [222, 132, 52],
  bill: [84, 76, 66],
  foot: [70, 62, 48],
  haw: [188, 120, 84],
};
/** 0..1..0 once in every 1. */
const tri = (x) => Math.abs((((x % 1) + 1) % 1) - 0.5) * 2;
const wave = (x, y, z) => noise3(x * 26 + 3, y * 26, z * 26) - 0.5;
/** Dark over the back and light below, as everything that would rather not be seen, and stripes that lean toward the tail. */
function hideOf(x, y, z, i, nx, ny) {
  const w = wave(x, y, z),
    top = z > 0.1 ? lerp(0.33, 0.37, ss(0.1, 0.28, z)) : lerp(0.31, 0.4, ss(-0.75, -0.15, z)), // how high the back is here
    low = z > 0.1 ? lerp(0.17, 0.3, ss(0.1, 0.28, z)) : lerp(0.25, 0.18, ss(-0.55, -0.1, z)),
    t = clamp((y - low) / (top - low) + w * 0.22);
  let c = mix3(C.belly, C.flank, ss(0.05, 0.38, t));
  c = mix3(c, C.back, ss(0.42, 0.85, t));
  const legs = ss(0.2, 0.1, y);
  c = mix3(c, mix3(C.flank, C.back, 0.45), legs * 0.8);
  c = mix3(c, C.dark, ss(0.52, 0.8, tri((z - (y - 0.3) * 0.55) * 17 + w * 0.9)) * ss(0.28, 0.62, t) * (1 - legs) * 0.82);
  c = mix3(c, C.dark, legs * ss(0.55, 0.85, tri(y * 26 + w)) * 0.3);
  c = mix3(c, C.foot, ss(0.034, 0.016, y) * 0.85);
  return mix3(c, C.belly, ss(-0.55, -0.95, ny) * (1 - legs) * 0.6);
}
function faceOf(x, y, z, i, nx, ny, nz) {
  const [s, up] = unF(x, y, z),
    w = wave(x, y, z),
    e = eyeAt(1),
    d = Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]);
  let c = hideOf(x, y, z, i, nx, ny, nz);
  const face = ss(-0.014, 0.01, s);
  c = mix3(c, mix3(C.belly, C.flank, ss(-0.02, 0.012, up + w * 0.012)), face);
  // the crest glows: rust, with dark bands, and paler underneath
  let line = 1e9;
  for (let k = 0; k < CREST.length - 1; k++) {
    const a = CREST[k],
      b = CREST[k + 1],
      u = clamp(((y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / ((b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2)),
      q = Math.hypot(x, y - lerp(a[1], b[1], u), z - lerp(a[2], b[2], u)) - lerp(a[4], b[4], u);
    if (q < line) {
      line = q;
      i = k + u;
    }
  }
  const crest = ss(0.004, -0.0015, line) * ss(0.4, 1.6, i),
    band = ss(0.5, 0.72, tri(i * 1.15 + w * 0.5));
  c = mix3(c, mix3(mix3(C.rust, C.ember, ss(0.1, -0.7, ny)), C.dark, band * 0.8), crest);
  c = mix3(c, C.bill, ss(0.098, 0.112, s + w * 0.01));
  if (s > 0.02)
    c = mix3(c, C.dark, ss(0.0032, 0.0008, Math.abs(up + 0.0205 + (s > 0.1 ? (s - 0.1) * 0.12 : 0))) * ss(0.105, 0.09, s) * 0.4); // the corner of the mouth
  c = mix3(c, C.dark, ss(0.0115, 0.0085, d) * 0.85);
  return mix3(c, C.ember, ss(0.02, 0.012, d) * ss(0.009, 0.012, d) * 0.7);
}

/** Along the middle of the body, from the nape to the end of the tail: how high it lies. */
const MIDDLE = [[0.274, 0.346], [0.25, 0.334], [0.216, 0.306], [0.166, 0.278], [0.118, 0.262], [0.03, 0.267], [-0.12, 0.297], [-0.235, 0.303], [-0.32, 0.301], [-0.44, 0.292], [-0.56, 0.28], [-0.67, 0.268], [-0.78, 0.262]]; // prettier-ignore
const middle = (z) => {
  const i = Math.max(
      1,
      MIDDLE.findIndex(([q]) => q <= z),
    ),
    [a, b] = [MIDDLE[i - 1], MIDDLE[i]];
  return lerp(a[1], b[1], clamp((z - a[0]) / (b[0] - a[0])));
};

let clays = null;
export const dropDuckbill = () => {
  clays = null;
};
const SEAM = (y, z) => 0.62 * y + 0.78 * z,
  CUT = 0.62 * 0.33 + 0.78 * 0.246; // where head and body meet on the neck

/** One size will do: nobody ever gets nearer to it than the river lets them. */
export function buildDuckbill(k) {
  const { body, head, jaw } = (clays ??= { body: bodyClay(), head: headClay(), jaw: jawClay() }),
    c0 = [0.034, 0.0265, 0.0135][k.d],
    c1 = [0.016, 0.0128, 0.0068][k.d],
    skin = (clay, raw, paint) =>
      lay(
        k,
        { ...raw, g: new Array((raw.p.length / 3) * 2).fill(0) },
        { kind: 'skin', bones: (x, y, z) => clay.bonesAt(x, y, z), paint, rough: 0.62, snow: 0, wind: 0, aux: 0 },
      );
  skin(
    body,
    body.skin(c0, [-0.12, 0, -0.83], [0.12, 0.42, 0.29], (x, y, z) => SEAM(y, z) < CUT + c0 * 0.6 || y < 0.24),
    hideOf,
  );
  skin(
    head,
    head.skin(c1, [-0.05, 0.24, 0.07], [0.05, 0.5, 0.44], (x, y, z) => SEAM(y, z) > CUT - c1 * 0.6 || unF(x, y, z)[1] > 0.05),
    faceOf,
  );
  skin(jaw, jaw.skin(c1, [-0.03, 0.22, 0.25], [0.03, 0.34, 0.41]), (x, y, z) => {
    const [s, up] = unF(x, y, z);
    return mix3(mix3(C.belly, C.bill, ss(0.094, 0.11, s)), C.dark, ss(-0.0235, -0.0195, up) * 0.8);
  });
  for (const s of [1, -1]) {
    const at = eyeAt(s),
      ax = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [s * SLIT[0], SLIT[1], SLIT[2]]),
      c = s > 0 ? 'L' : 'R';
    lay(k, eyeball(at, EYE_R, ax, k.d ? 5 : 3, k.d ? 14 : 8), {
      kind: 'skin',
      bones: B[`eye${c}`],
      color: 'amber',
      rough: 0.05,
      snow: 0,
      wind: 0,
      aux: 1,
    });
    lay(k, lid(at, EYE_R * 1.12, ax, k.d ? 9 : 5, 3, { from: 0.42, to: 2.2 }), { kind: 'skin', bones: B[`lid${c}`], paint: () => C.haw, rough: 0.6, snow: 0, wind: 0, aux: 0 }); // prettier-ignore
  }
  // a low frill of horny plates from the nape to the tail
  const n = [16, 26, 46][k.d],
    raw = { p: [], n: [], g: [], i: [] },
    who = [];
  for (let j = 0; j < n; j++) {
    const z = lerp(0.225, -0.7, j / (n - 1)),
      step = 0.92 / n,
      high = 0.0125 * Math.sin(Math.PI * clamp((j + 1.5) / (n + 1)) ** 0.8) + 0.003,
      foot = [z + step * 0.46, z - step * 0.46].map((q) => body.cast([0, middle(q), q], [0, 1, 0])),
      top = foot.map((q, e) => [0, q[1] + high * (e ? 1 : 0.72), q[2] - step * (e ? 0.12 : 0.3)]),
      w = body.bonesAt(0, foot[0][1], z);
    for (const s of [1, -1]) {
      const o = raw.p.length / 3,
        W = 0.0032 + high * 0.12;
      for (const [q, x] of [
        [foot[0], W],
        [foot[1], W],
        [top[1], 0.0008],
        [top[0], 0.0008],
      ]) {
        raw.p.push(s * x, q[1] - (x === W ? 0.002 : 0), q[2]);
        raw.n.push(s * 0.97, 0.24, 0);
        raw.g.push(0, 0);
        who.push(w);
      }
      raw.i.push(...(s > 0 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
    }
  }
  lay(k, raw, {
    kind: 'skin',
    bones: (x, y, z, i) => who[i],
    paint: (x, y, z, i) => (i % 4 > 1 ? C.ember : C.rust),
    rough: 0.5,
    snow: 0,
    wind: 0,
    aux: 0,
  });
}
