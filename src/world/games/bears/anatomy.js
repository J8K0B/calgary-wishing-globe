import { Flesh, flowField } from '../../creatures/beasts/flesh.js';
import { clamp, lerp, noise3, smoothstep } from '../../../core/random.js';
import { armShare, four, mix3, rgb } from '../../creatures/lib/parts.js';

// The body that Hidy and Howdy share: round, soft, short in the leg, 0.47 from the snow to the top of the head, and half as broad. Nose toward +z, left is +x.
// Where the bones are, the volumes it is pressed from, the colours of the coat and which way it lies. What they wear: clothes.js.
export const EYE = [0.0405, 0.3905, 0.0655],
  ER = 0.0166;
export const ARM = { shoulder: [0.084, 0.264, -0.004], elbow: [0.127, 0.213, 0], wrist: [0.147, 0.159, 0.02] };
export const HAND = [0.151, 0.134, 0.03];
export const NOSE = [0, 0.3725, 0.1015];
export const HAT_AT = [0, 0.4505, -0.008];
export const HEAD = { size: 1.13, drop: -0.012 }; // how much larger the head is than it was pressed, and how low it sits: set on its bone (bear.js)
export const WAIST = 0.196; // where a skirt begins

const M = (p, s) => [p[0] * s, p[1], p[2]];
export const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.112, 0]],
  belly: ['hips', [0, 0.166, 0.01]],
  chest: ['hips', [0, 0.216, -0.004]],
  head: ['chest', [0, 0.317, -0.002]],
  jaw: ['head', [0, 0.351, 0.036]],
  tail: ['hips', [0, 0.118, -0.082]],
  hat: ['head', HAT_AT],
  bloom: ['hat', [0.046, 0.468, 0.05]],
  scarf: ['chest', [0, 0.286, 0.066]],
  skirtF: ['hips', [0, WAIST, 0.09]],
  skirtB: ['hips', [0, WAIST, -0.08]],
  skirtL: ['hips', [0.095, WAIST, 0]],
  skirtR: ['hips', [-0.095, WAIST, 0]],
};
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`cheek${c}`] = ['head', M([0.046, 0.354, 0.058], s)];
  BONES[`eye${c}`] = ['head', M(EYE, s)];
  BONES[`lid${c}`] = ['head', M(EYE, s)];
  BONES[`under${c}`] = ['head', M(EYE, s)];
  BONES[`brow${c}`] = ['head', M([0.04, 0.4195, 0.068], s)];
  BONES[`ear${c}`] = ['head', M([0.081, 0.421, -0.008], s)];
  BONES[`arm${c}`] = ['chest', M(ARM.shoulder, s)];
  BONES[`bend${c}`] = [`arm${c}`, M(ARM.elbow, s)];
  BONES[`fore${c}`] = [`arm${c}`, M(ARM.elbow, s)];
  BONES[`hand${c}`] = [`fore${c}`, M(ARM.wrist, s)];
  BONES[`leg${c}`] = ['hips', M([0.052, 0.098, 0], s)];
  BONES[`foot${c}`] = [`leg${c}`, M([0.058, 0.034, 0], s)];
  BONES[`skate${c}`] = [`foot${c}`, M([0.06, 0.004, 0.012], s)];
}

/** The smile: how high the line between the lips lies, x from the middle, and where it ends. Two soft curves under the nose that go up into the cheeks. */
export const CORNER = 0.0325;
export const seam = (x) => {
  const t = Math.min(1.25, Math.abs(x) / CORNER);
  return 0.3418 + 0.0112 * t ** 2.3 - 0.0042 * Math.sin(Math.min(1, t * 1.5) * Math.PI);
};

/** Hips, belly, chest and neck, without arms and legs: clothes are cut to fit this. */
export function trunk(B, she, c = new Flesh({ blend: 0.034, bone: B.hips })) {
  c.ball([0, 0.121, -0.006], 0.085, { scale: [she ? 1.17 : 1.13, 0.86, 1.02], bone: B.hips });
  c.ball([0, 0.17, 0.014], she ? 0.091 : 0.0965, { scale: [1.06, 1.04, 1], bone: B.belly, blend: 0.034 });
  c.ball([0, 0.243, -0.002], she ? 0.07 : 0.074, { scale: [1.13, 0.96, 0.97], bone: B.chest, blend: 0.04 });
  c.ball([0, 0.29, -0.002], 0.056, { scale: [1.18, 0.86, 1.03], bone: B.chest, blend: 0.034 });
  return c;
}

const FINGERS = [
    [-0.0195, 0.021, 0.0105],
    [-0.0068, 0.0262, 0.0115],
    [0.0068, 0.0262, 0.0115],
    [0.0195, 0.021, 0.0105],
  ],
  TOES = [
    [-0.0235, 0.056],
    [-0.0082, 0.0655],
    [0.0082, 0.0655],
    [0.0235, 0.056],
  ];
export { FINGERS, TOES };

/** Everything in clay, in pieces of their own fineness: { body, head, arms: [L, R], hands, feet }. */
export function sculpt(B, she) {
  const body = trunk(B, she),
    head = new Flesh({ blend: 0.022, bone: B.head }),
    arms = [],
    hands = [],
    feet = [],
    L = (s, n) => B[n + (s > 0 ? 'L' : 'R')];
  body.ball([0, 0.315, -0.002], 0.05, { bone: B.head, blend: 0.03 }); // the neck reaches into the head
  body.ball([0, 0.118, -0.092], 0.024, { bone: B.tail, blend: 0.012, skinBlend: 0.012 });
  body.both((s) => {
    // arms of their own, as a teddy bear has them: they can go anywhere without pulling at the rest
    const { shoulder: a, elbow: e, wrist: w } = ARM,
      m = new Flesh({ blend: 0.018, bone: L(s, 'arm') });
    body.ball([s * a[0] * 0.8, a[1] - 0.001, a[2]], 0.0325, { bone: B.chest, blend: 0.022 });
    m.chain(
      [
        [s * (a[0] - 0.004), a[1] + 0.001, a[2], 0.032, 0.0345],
        [s * 0.106, 0.2405, -0.003, 0.0325, 0.0345],
        [s * e[0], e[1], e[2], 0.031, 0.0325],
        [s * 0.139, 0.185, 0.009, 0.0292, 0.0305],
        [s * w[0], w[1], w[2], 0.026, 0.0275],
      ],
      { blend: 0.018 },
    );
    arms.push(m);
    body.chain(
      [
        [s * 0.05, 0.1, 0, 0.05, 0.056],
        [s * 0.057, 0.06, 0.003, 0.043, 0.046],
        [s * 0.058, 0.03, 0.002, 0.0365, 0.039],
      ],
      {
        bones: [
          [0, B.hips],
          [0.75, L(s, 'leg')],
          [1.5, L(s, 'leg')],
          [2, L(s, 'foot')],
        ],
        blend: 0.026,
      },
    );
    // a mitten of a paw: four short fingers and a thumb, all of them round
    const p = new Flesh({ blend: 0.006, bone: L(s, 'hand') }),
      h = HAND;
    p.limb(
      [
        [s * w[0], w[1] + 0.006, w[2] - 0.001, 0.0268],
        [s * h[0], h[1] + 0.004, h[2], 0.0275],
      ],
      { blend: 0.016 },
    );
    p.ball([s * h[0], h[1] - 0.001, h[2] + 0.001], 0.031, { scale: [0.78, 1, 1.05], blend: 0.012 });
    for (const [z, len, q] of FINGERS)
      p.limb(
        [
          [s * h[0], h[1] - 0.01, h[2] + z * 0.86 + 0.002, q],
          [s * (h[0] - 0.003), h[1] - 0.012 - len * 0.82, h[2] + z * 1.06 + 0.004, q * 0.93],
        ],
        { blend: 0.0034 },
      );
    p.limb(
      [
        [s * (h[0] - 0.006), h[1] + 0.006, h[2] + 0.024, 0.0105],
        [s * (h[0] - 0.013), h[1] - 0.006, h[2] + 0.0355, 0.0098],
      ],
      { blend: 0.007 },
    );
    hands.push(p);
    const f = new Flesh({ blend: 0.012, bone: L(s, 'foot') });
    f.chain(
      [
        [s * 0.058, 0.046, 0.002, 0.036, 0.038],
        [s * 0.0585, 0.022, 0.001, 0.036, 0.036],
      ],
      { blend: 0.012 },
    );
    f.chain(
      [
        [s * 0.058, 0.021, -0.014, 0.0315, 0.0205],
        [s * 0.061, 0.0205, 0.024, 0.0355, 0.0205],
        [s * 0.0645, 0.0175, 0.05, 0.0355, 0.0168],
      ],
      { blend: 0.016 },
    );
    for (const [x, z] of TOES) f.ball([s * (0.0645 + x), 0.0145, z], 0.0132, { scale: [0.86, 1, 1.25], blend: 0.0032 });
    f.shape((x, y) => y - 0.0012, { cut: true, blend: 0.006, bounds: [s * 0.06, 0, 0.02, 0.12] }); // flat soles
    feet.push(f);
  });

  // the head: a broad skull, plump cheeks, a short soft muzzle, a little shelf for the brows
  head.ball([0, 0.39, -0.003], 0.0835, { scale: [1.19, 0.99, 1.015] });
  head.both((s) => {
    head.ball([s * 0.056, 0.3565, 0.026], 0.0425, { scale: [1.04, 0.92, 1], blend: 0.026 });
    head.ball([s * 0.036, 0.4185, 0.058], 0.017, { scale: [1.5, 0.62, 0.9], blend: 0.018 });
  });
  head.ball([0, 0.3595, 0.0655], 0.0375, { scale: [1.17, 0.86, 1], blend: 0.016 });
  head.both((s) => head.ball([s * 0.0155, 0.3545, 0.0815], 0.0185, { scale: [1.05, 0.86, 1], blend: 0.012 }));
  head.ball([0, 0.334, 0.03], 0.033, { scale: [1.2, 0.7, 1.05], blend: 0.02 });
  head.both((s) => head.ball([s * (EYE[0] + 0.001), EYE[1], EYE[2] + 0.0045], 0.0178, { cut: true, blend: 0.0055 }));
  head.ball([0, 0.3345, 0.058], 0.0245, { scale: [1.2, 0.66, 1], blend: 0.014 }); // the chin
  return { body, head, arms, hands, feet };
}

// ---- how the coat lies, and its colours -----------------------------------------------------------
export const flow = flowField([
  [0, 0.396, 0.088, 0, 1, -0.5],
  [0.012, 0.377, 0.1, 0.9, 0.5, -0.7],
  [0.03, 0.362, 0.093, 1, 0, -0.7],
  [0.018, 0.334, 0.09, 0.5, -0.6, -0.8],
  [0.066, 0.378, 0.06, 1, -0.1, -0.6],
  [0.083, 0.35, 0.032, 0.6, -0.9, -0.5],
  [0.05, 0.325, 0.045, 0.6, -0.9, -0.4],
  [0.04, 0.42, 0.07, 0.4, 0.9, -0.5],
  [0, 0.45, 0.05, 0, 0.7, -1],
  [0.04, 0.462, -0.01, 0.4, 0.1, -1],
  [0.09, 0.42, 0, 0.7, 0.2, -0.8],
  [0.06, 0.4, -0.07, 0.4, -1, -0.4],
  [0, 0.4, -0.085, 0, -1, -0.2],
  [0, 0.27, 0.066, 0, -1, 0.4],
  [0.05, 0.25, 0.055, 0.5, -1, 0.2],
  [0, 0.17, 0.11, 0, -1, 0.1],
  [0.08, 0.17, 0.05, 0.3, -1, -0.1],
  [0, 0.1, 0.08, 0, -1, -0.5],
  [0, 0.24, -0.07, 0, -1, -0.3],
  [0.07, 0.17, -0.06, 0.3, -1, -0.2],
  [0, 0.118, -0.115, 0, -0.5, -1],
  [0.12, 0.236, 0, 0.6, -1, 0],
  [0.155, 0.19, 0.01, 0.35, -1, 0.15],
  [0.165, 0.15, 0.03, 0.1, -1, 0.15],
  [0.152, 0.11, 0.035, 0, -1, 0.1],
  [0.09, 0.07, 0.01, 0.25, -1, 0.1],
  [0.06, 0.045, 0.045, 0, -0.7, 1],
  [0.0645, 0.025, 0.07, 0, -0.6, 1],
  [0.058, 0.04, -0.035, 0, -1, -0.4],
]);
export const C = {
  white: rgb(0xf6ecd9),
  cream: rgb(0xead6b2),
  deep: rgb(0xc9a67c),
  bright: rgb(0xfdf6ea),
  blush: rgb(0xeba58c),
  inner: rgb(0xe3ab93),
  mouth: rgb(0x5a1a1c),
  tongue: rgb(0xd9726c),
  pad: rgb(0x6b524d),
  nose: 0x1d1819,
  line: 0x3a2420,
};
/** The colour of the coat at a place of the skin, open: how much sky it sees. */
export function coatAt(x, y, z, open = 1) {
  const ax = Math.abs(x),
    nse = noise3(x * 34 + 3, y * 34, z * 34) - 0.5;
  let c = mix3(C.white, C.cream, clamp(0.34 + nse * 0.9));
  if (y > 0.31) {
    const muzzle = smoothstep(0.07, 0.092, z + 0.18 * (0.362 - y) - 0.12 * ax);
    c = mix3(c, C.bright, muzzle * 0.8);
    const eye = Math.hypot(ax - EYE[0], (y - EYE[1]) * 1.05, (z - EYE[2] - 0.008) * 0.8);
    c = mix3(c, C.deep, 0.36 * smoothstep(0.029, 0.0165, eye));
    const cheek = Math.exp(-(((ax - 0.0665) / 0.02) ** 2 + ((y - 0.3575) / 0.0165) ** 2)) * smoothstep(0.02, 0.045, z);
    c = mix3(c, C.blush, 0.42 * cheek);
  } else c = mix3(c, C.bright, 0.45 * smoothstep(0.09, 0.02, Math.hypot(x, y - 0.18)) * smoothstep(0, 0.06, z));
  return mix3(C.deep, c, lerp(0.42, 1, open)).map((v) => v * lerp(0.8, 1, open));
}

/** Weights along an arm, from the shoulder to the paw. */
export function armWeights(B) {
  const share = armShare(ARM, 9, 8);
  return (x, y, z) => {
    const { S, arm, bend, fore, hand } = share(x, y, z);
    return four([
      [B[`arm${S}`], arm + 1e-3],
      [B[`bend${S}`], bend],
      [B[`fore${S}`], fore],
      [B[`hand${S}`], hand],
    ]);
  };
}
/** Under the smile the skin belongs to the jaw, less and less toward the corners. */
export const jawWeights = (B) => {
  const face = cheekWeights(B);
  return (x, y, z) => {
    const w = (1 - smoothstep(CORNER * 0.5, CORNER * 1.03, Math.abs(x))) * smoothstep(0.034, 0.058, z);
    return [...face(x, y, z).map(([b, q]) => [b, q * (1 - w)]), [B.jaw, w]];
  };
};
/** The cheeks lift when they smile. */
export const cheekWeights = (B) => (x, y, z) => {
  const s = x > 0 ? B.cheekL : B.cheekR,
    w = 0.86 * Math.exp(-((Math.abs(x) - 0.046) ** 2 + (y - 0.352) ** 2 + (z - 0.058) ** 2) / (0.021 * 0.021));
  return w > 0.02
    ? [
        [B.head, 1 - w],
        [s, w],
      ]
    : [[B.head, 1]];
};
