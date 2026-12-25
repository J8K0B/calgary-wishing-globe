// People: figures of the kind one finds in a snow globe or on a model railway, 0.42 tall.
//
//   person(k, { at: [x, y, z], h, move: 'wave', t: .3, seed: 7, as: 'fan', ...look })      one who stands still, into any Kit (pieces, dioramas)
//     h: heading. move, t: a pose, see moves.js. seed, as and whatever else: the look, see looks.js. scale: 1 is grown up, .7 a child
//     carry: { foreR: (k, b) => {...}, head: ... }   things of your own on a joint. Draw them where they are at rest (the right hand at [-.068, .18, 0]) and pass b on
//   figure(k, look, B)      the same, skinned, for a rig or a crowd: B gives the number of every bone. See folk.js for the easy way
//
// Cost, triangles: about 340 from afar, 1100 near by, 4900 at the nose.
import { Euler, Matrix4 } from 'three';
import { lookOf } from './looks.js';
import { BONES, MOVES, joints, rest } from './moves.js';

const { sin, cos, PI } = Math,
  TAU = PI * 2,
  NAMES = Object.keys(BONES);

/** An egg, turned on a lathe: rounder than a ball of the same number of triangles, and that is what a head needs. */
function egg(k, r, rows, o) {
  const profile = Array.from({ length: rows + 1 }, (_, i) => [r * sin((i / rows) * PI), -r * cos((i / rows) * PI)]);
  profile[0][0] = profile[rows][0] = 0;
  k.lathe(profile, { crease: 3, ...o });
}

/** One figure at rest. `on(bone, fn)` draws a part in the frame of a bone: fn(b) passes b on to every primitive. */
function draw(k, look, on, carry = {}) {
  const d = k.d,
    // a ball that is only there to fill a joint, or as small as a nose, needs fewer triangles than the kit would give it
    small = 1,
    skin = { kind: 'skin', color: look.skin, snow: 0 },
    hair = { kind: 'cloth', color: look.hair, snow: 0.1 },
    legs = { kind: 'cloth', color: look.legColor, snow: 0 },
    top = { kind: 'cloth', color: look.topColor, snow: 0.25 },
    feet = { kind: look.feet === 'boots' ? 'cloth' : 'leather', color: look.footColor, snow: 0 },
    hands = { kind: look.hands === look.skin ? 'skin' : 'wool', color: look.hands, snow: 0 },
    long = look.top === 'parka' ? 0.022 : look.top === 'coat' ? 0.01 : look.top === 'apron' ? 0.03 : 0,
    wide = look.wide * (look.top === 'parka' ? 1.1 : look.top === 'jersey' ? 1.06 : 1);
  const pads = look.legs === 'pads' ? 1.35 : 1;

  // legs and feet
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R',
      x = s * 0.0255;
    on(`leg${L}`, (b) => k.cyl(0.0165 * pads, 0.0225 * pads, 0.094, { at: [x, 0.143, 0], seg: 11, open: true, ...legs, ...b }));
    on(`shin${L}`, (b) => {
      k.cyl(0.0145 * pads, 0.0165 * pads, 0.088, {
        at: [x, 0.062, 0],
        seg: 11,
        open: true,
        ...legs,
        color: look.legs === 'pads' ? look.topColor : look.legColor,
        ...b,
      });
      if (d) k.ball(0.0172 * pads, { at: [x, 0.1, 0.001], sub: small, ...legs, ...b });
      if (look.feet === 'western') {
        if (d) k.cyl(0.0165, 0.0185, 0.05, { at: [x, 0.043, 0], seg: 11, ...feet, ...b });
        k.ball(0.0165, { at: [x, 0.013, 0.013], scale: [0.78, 0.68, 1.75], sub: 2, ...feet, ...b });
        if (d) k.box(0.017, 0.012, 0.012, { at: [x, 0.006, -0.01], ...feet, ...b });
      } else {
        if (d) k.cyl(0.019, 0.0185, 0.03, { at: [x, 0.03, 0], seg: 11, ...feet, ...b });
        k.ball(0.019, { at: [x, 0.016, 0.01], scale: [0.86, 0.78, 1.55], sub: 2, ...feet, ...b });
        if (look.feet === 'skates') k.box(0.0035, 0.012, 0.058, { at: [x, -0.003, 0.008], kind: 'metal', color: 'silver', snow: 0, ...b });
      }
    });
  }
  on('hips', (b) =>
    k.cyl(0.033, 0.035, 0.05, { at: [0, 0.191, 0], scale: [1.12 * look.wide, 1, 0.84], seg: 13, open: !!d, ...legs, ...b }),
  );

  // the body, in one shell that hangs over the hips
  on('chest', (b) => {
    const hem = 0.176 - long,
      flare = 0.0455 + long * 0.28;
    k.lathe(
      [
        [flare * 0.7, hem + 0.004],
        [flare, hem],
        [flare + 0.0015, hem + 0.012],
        [0.0415, 0.232],
        [0.0445, 0.282],
        [0.039, 0.312],
        [0.021, 0.331],
        [0.014, 0.34],
      ],
      { scale: [1.14 * wide, 1, 0.84], seg: 17, ...top, crease: 0.9, ...b },
    );
    if (d) k.cyl(0.0125, 0.0125, 0.026, { at: [0, 0.342, 0], seg: 9, open: true, ...skin, ...b });
    if (d && look.top === 'jersey')
      for (const [y, r] of [
        [hem + 0.014, flare + 0.0022],
        [hem + 0.024, flare + 0.0012],
      ])
        k.cyl(r, r - 0.0006, 0.0065, {
          at: [0, y, 0],
          scale: [1.14 * wide, 1, 0.84],
          seg: 17,
          open: true,
          kind: 'cloth',
          color: look.trim,
          snow: 0,
          ...b,
        });
    if (d && look.top === 'vest')
      k.lathe(
        [
          [0.047, 0.19],
          [0.0432, 0.232],
          [0.0462, 0.282],
          [0.041, 0.31],
        ],
        { scale: [1.14 * wide, 1, 0.84], seg: 17, arc: TAU * 0.84, arcStart: -PI * 0.84, kind: 'leather', color: look.band, ...b },
      );
    if (d && look.belt) k.ball(0.0075, { at: [0, 0.196, 0.0375], scale: [1.35, 1, 0.4], sub: 2, kind: 'metal', color: look.belt, ...b });
    if (d === 2) {
      // a zip or a row of buttons, and pockets
      if (look.top === 'coat' || look.top === 'parka') {
        k.box(0.003, 0.125, 0.003, { at: [0, 0.243, 0.0368 * (wide > 1.05 ? 1.02 : 1)], kind: 'metal', color: 'brass', snow: 0, ...b });
        for (const s of [-1, 1])
          k.box(0.019, 0.004, 0.003, { at: [s * 0.024, 0.212, 0.0335], rot: [0, s * 0.42, 0], ...top, color: look.trim, ...b });
      } else
        for (let i = 0; i < 5; i++)
          k.ball(0.0022, { at: [0, 0.21 + i * 0.022, 0.0365], sub: 1, kind: 'skin', color: look.trim, snow: 0, ...b });
    }
    if (look.scarf) {
      const ring = Array.from({ length: 9 }, (_, i) => [
        sin((i / 9) * TAU) * 0.0235,
        0.3375 + 0.003 * cos((i / 9) * TAU + 1),
        cos((i / 9) * TAU) * 0.0205,
      ]);
      k.tube(ring, 0.0098, { closed: true, steps: 18, seg: 8, kind: 'wool', color: look.scarf, snow: 0.2, ...b });
      if (d)
        k.box(0.019, 0.066, 0.007, {
          at: [0.013, 0.3, 0.041],
          rot: [-0.06, 0, 0.05],
          bevel: 0.003,
          kind: 'wool',
          color: look.scarf,
          wind: (x, y) => (y < 0 ? 0.25 : 0),
          ...b,
        });
    } else if (d && look.top !== 'jersey')
      k.tube(
        Array.from({ length: 8 }, (_, i) => [sin((i / 8) * TAU) * 0.0175, 0.336, cos((i / 8) * TAU) * 0.0155]),
        0.0052,
        { closed: true, steps: 14, seg: 6, ...top, color: look.top === 'parka' ? look.trim : look.topColor, ...b },
      );
  });

  // arms
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R',
      thick = look.top === 'parka' ? 1.16 : look.top === 'jersey' ? 1.12 : 1;
    on(`arm${L}`, (b) => {
      k.tube(
        [
          [s * 0.043 * Math.sqrt(wide), 0.311, 0],
          [s * 0.0605, 0.249, 0],
        ],
        (t) => (0.0168 - 0.002 * t) * thick,
        { straight: true, steps: 1, seg: 10, caps: false, ...top, ...b },
      );
      if (d) k.ball(0.0168 * thick, { at: [s * 0.043 * Math.sqrt(wide), 0.311, 0], sub: small, ...top, ...b });
    });
    on(`fore${L}`, (b) => {
      k.tube(
        [
          [s * 0.0603, 0.252, 0],
          [s * 0.067, 0.196, 0.001],
        ],
        (t) => (0.0152 - 0.0022 * t) * thick,
        { straight: true, steps: 1, seg: 10, caps: false, ...top, ...b },
      );
      if (d) k.ball(0.0152 * thick, { at: [s * 0.0603, 0.25, 0], sub: small, ...top, ...b });
      if (d && look.top === 'jersey')
        k.cyl(0.0157 * thick, 0.016 * thick, 0.007, {
          at: [s * 0.0645, 0.217, 0.0005],
          rot: [0, 0, s * 0.119],
          seg: 10,
          open: true,
          kind: 'cloth',
          color: look.trim,
          snow: 0,
          ...b,
        });
      k.ball(0.0143, { at: [s * 0.068, 0.183, 0.002], scale: [0.8, 1.12, 1], sub: d === 1 ? 1 : 2, ...hands, ...b });
      if (d === 2) k.ball(0.0062, { at: [s * 0.0605, 0.187, 0.011], scale: [1, 1.5, 1], sub: small, ...hands, ...b });
    });
  }

  // the head
  on('head', (b) => {
    if (d) egg(k, 0.0335, d === 2 ? 11 : 6, { at: [0, 0.372, 0.002], scale: [0.92, 1.1, 0.97], seg: 22, ...skin, ...b });
    else k.ball(0.0342, { at: [0, 0.372, 0.002], scale: [0.92, 1.1, 0.97], sub: 2, ...skin, ...b });
    if (d) k.ball(0.0062, { at: [0, 0.3685, 0.0345], scale: [0.85, 1, 1], sub: small, ...skin, ...b });
    if (d === 2) {
      for (const s of [-1, 1]) {
        k.ball(0.0036, { at: [s * 0.0125, 0.3765, 0.0305], scale: [1, 1.25, 0.6], sub: small, kind: 'skin', color: 'ink', snow: 0, ...b });
        k.ball(0.0082, { at: [s * 0.0308, 0.371, 0.002], scale: [0.4, 1, 0.75], sub: small, ...skin, ...b });
        k.box(0.011, 0.0022, 0.003, { at: [s * 0.0125, 0.3842, 0.0302], rot: [0, s * 0.35, -s * 0.12], ...hair, ...b });
      }
      const mouth = [-1, -0.5, 0, 0.5, 1].map((u) => [u * 0.0092, 0.3565 + 0.0022 * u * u, 0.0312 - 0.0018 * u * u]);
      if (look.beard !== 'full') k.tube(mouth, 0.0013, { seg: 5, steps: 8, kind: 'skin', color: 'oxblood', snow: 0, ...b });
      if (look.glasses)
        for (const s of [-1, 1])
          k.tube(
            Array.from({ length: 10 }, (_, i) => [
              s * 0.0128 + cos((i / 10) * TAU) * 0.0082,
              0.3765 + sin((i / 10) * TAU) * 0.0074,
              0.0338,
            ]),
            0.0009,
            { closed: true, seg: 5, steps: 20, kind: 'metal', color: 'iron', snow: 0, ...b },
          );
    }
    if (d && look.beard === 'full') k.ball(0.0262, { at: [0, 0.3535, 0.0085], scale: [0.98, 0.82, 0.94], sub: 2, ...hair, ...b });
    if (d && look.beard === 'moustache')
      for (const s of [-1, 1])
        k.ball(0.0072, { at: [s * 0.0064, 0.3608, 0.0322], scale: [1.35, 0.6, 0.65], rot: [0, 0, -s * 0.35], sub: small, ...hair, ...b });
    if (look.locks !== 'bald' && look.hat !== 'helmet' && look.hat !== 'hood') {
      k.ball(0.0355, {
        at: [0, 0.3785, -0.0052],
        scale: [0.95, look.hat ? 0.92 : 1.05, 0.95],
        sub: look.locks === 'curls' ? 3 : 2,
        lump: look.locks === 'curls' && d ? { amp: 0.004, freq: 70, seed: 3 } : undefined,
        ...hair,
        ...b,
      });
      if (look.locks === 'long') k.ball(0.0305, { at: [0, 0.35, -0.0145], scale: [1.02, 1.42, 0.68], sub: 2, ...hair, ...b });
      if (d && look.locks === 'bun' && !look.hat) k.ball(0.0135, { at: [0, 0.4, -0.029], sub: 2, ...hair, ...b });
      if (d && look.locks === 'braids')
        for (const s of [-1, 1]) k.tube([[s * 0.029, 0.366, -0.005], [s * 0.034, 0.338, 0.006], [s * 0.034, 0.306, 0.018]], (t) => 0.0068 - 0.0025 * t, { seg: 7, steps: 8, ...hair, ...b }); // prettier-ignore
    }
    HATS[look.hat]?.(k, d, look, b);
  });
  for (const [bone, fn] of Object.entries(carry)) on(bone, (b) => fn(k, b));
}

const HATS = {
  cowboy(k, d, look, b) {
    const felt = { kind: 'cloth', color: look.hatColor, snow: 0.6, ...b },
      y = 0.3935;
    // the brim curls up at the sides
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          r = 0.024 + 0.041 * v,
          x = sin(a) * r * 1.02,
          z = cos(a) * r * 1.14;
        return [x, y + 0.021 * v * v * sin(a) ** 2 - 0.007 * v * cos(a) ** 2, z];
      },
      d ? 26 : 26,
      3,
      { two: true, thick: d === 2 ? 0.0022 : 0, ...felt },
    );
    k.lathe([[0.0322, y - 0.003], [0.0318, y + 0.012], [0.0285, y + 0.031], [0.0235, y + 0.0395], [0.012, y + 0.0375], [0, y + 0.034]], { scale: [0.9, 1, 1.1], seg: 15, ...felt }); // prettier-ignore
    if (d)
      k.cyl(0.0332, 0.0328, 0.0062, {
        at: [0, y + 0.0032, 0],
        scale: [0.9, 1, 1.1],
        seg: 15,
        open: true,
        kind: 'leather',
        color: look.band,
        snow: 0,
        ...b,
      });
  },
  toque(k, d, look, b) {
    const knit = { kind: 'wool', color: look.hatColor, snow: 0.5, ...b };
    k.lathe([[0.0372, 0.3835], [0.0386, 0.389], [0.0378, 0.397], [0.0352, 0.3985], [0.0322, 0.411], [0.0225, 0.4235], [0.009, 0.4295], [0, 0.4305]], { scale: [0.96, 1, 1], at: [0, 0, -0.002], seg: 15, ...knit }); // prettier-ignore
    if (d) k.ball(0.0112, { at: [0, 0.4365, -0.002], sub: 2, ...knit, color: look.trim });
  },
  cap(k, d, look, b) {
    const c = { kind: 'cloth', color: look.hatColor, snow: 0.5, ...b };
    k.lathe([[0.0356, 0.388], [0.0345, 0.4], [0.0275, 0.413], [0.013, 0.4195], [0, 0.4205]], { at: [0, 0, -0.002], seg: 15, ...c }); // prettier-ignore
    k.box(0.044, 0.004, 0.03, { at: [0, 0.3895, 0.0415], rot: [0.12, 0, 0], bevel: 0.002, ...c });
  },
  helmet(k, d, look, b) {
    const c = { kind: 'skin', color: look.hatColor, rough: 0.3, snow: 0.2, ...b };
    k.lathe([[0.0385, 0.3735], [0.0402, 0.387], [0.0375, 0.4045], [0.0265, 0.4165], [0.011, 0.4215], [0, 0.422]], { at: [0, 0, -0.003], seg: 17, ...c }); // prettier-ignore
    if (d)
      k.sheet((u, v) => [sin((u - 0.5) * 2.1) * 0.0405, 0.3745 + 0.0145 * v, cos((u - 0.5) * 2.1) * 0.0405 - 0.001], 8, 1, {
        two: true,
        kind: 'skin',
        color: 'glass',
        rough: 0.15,
        snow: 0,
        ...b,
      });
  },
  hood(k, d, look, b) {
    k.ball(0.0418, { at: [0, 0.3745, -0.0085], scale: [0.96, 1.08, 0.95], sub: 2, kind: 'cloth', color: look.topColor, snow: 0.5, ...b });
    k.tube(
      Array.from({ length: 10 }, (_, i) => [
        sin((i / 10) * TAU) * 0.0312,
        0.373 + cos((i / 10) * TAU) * 0.0352,
        0.0185 + 0.004 * cos((i / 10) * TAU),
      ]),
      0.0082,
      { closed: true, steps: 20, seg: 7, kind: 'wool', color: look.trim, snow: 0.4, ...b },
    );
  },
  chef(k, d, look, b) {
    const c = { kind: 'cloth', color: look.hatColor, snow: 0.3, ...b };
    k.cyl(0.032, 0.0325, 0.03, { at: [0, 0.408, -0.002], seg: 15, ...c });
    k.ball(0.038, { at: [0, 0.43, -0.002], scale: [1, 0.56, 1], sub: 2, lump: d ? { amp: 0.005, freq: 46, seed: 5 } : undefined, ...c });
  },
};

/** The hat of such a look alone, where it sits on a head at rest: for hats that fly. b: whatever else its parts should have, a bone for instance. */
export const hatOf = (k, look, b = {}) => HATS[look.hat]?.(k, k.d, look, b);

const _e = new Euler(0, 0, 0, 'YXZ'),
  J = joints();
/** Where the bones stand in this pose, as matrices that move a part from where it is at rest. */
function frames(b) {
  const out = {};
  for (const n of NAMES) {
    const [up, at] = BONES[n],
      j = b[n],
      m = new Matrix4().makeTranslation(at[0] + j.x, at[1] + j.y, at[2] + j.z);
    m.multiply(new Matrix4().makeRotationFromEuler(_e.set(j.rx, j.ry, j.rz, 'YXZ')));
    m.multiply(new Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
    out[n] = up ? out[up].clone().multiply(m) : m;
  }
  return out;
}

/** Somebody who stands still. See the top of the file. */
export function person(k, { at = [0, 0, 0], h = 0, scale = 1, seed = 1, as = 'winter', move = 'stand', t = 0, o, carry, ...own } = {}) {
  const look = lookOf(seed, as, own);
  (typeof move === 'function' ? move : (MOVES[move] ?? MOVES.stand))(rest(J), t, { seed: (seed * 0.618) % 1, ...o });
  const f = frames(J);
  k.at(at, [0, h, 0], () => draw(k, look, (bone, fn) => k.matrix(f[bone], () => fn({})), carry), scale * look.size);
}

/** Somebody at rest, bound to bones. */
export function figure(k, look, B, carry) {
  draw(k, look, (bone, fn) => fn({ bone: B[bone] }), carry);
}
