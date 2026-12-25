import { clamp, lerp, noise3 } from '../../../core/random.js';
import { mix } from './shape.js';

// The great horned owl, Alberta's own bird, in the hollow of the old poplar. Modelled ten times life size, front +z, origin at its feet.
const down = (x, y, z, f = 6) => noise3(x * f + 3, y * f, z * f + 9),
  mottle = (x, y, z, f = 10) => mix('weathered', 'walnut', 0.15 + 0.7 * down(x, y, z, f)),
  EYE = [0.142, 0.036, 0.318];

export const OWL_BONES = {
  root: [null, [0, 0, 0]],
  body: ['root', [0, 0, 0]],
  head: ['body', [0, 0.86, 0.02]],
  lids: ['head', [0, 0.86 + 0.24 + EYE[1], 0.02 + EYE[2]]],
};

export function buildOwl(k, B) {
  const feather = { kind: 'wool', snow: 0 },
    body = { ...feather, bone: B.body };
  // breast: buff, with fine dark bars across it, and a white bib under the chin
  k.ball(0.45, {
    ...body,
    at: [0, 0.5, 0],
    scale: [1, 1.2, 0.86],
    sub: 4,
    color: 'canvasDark',
    phase: 0.2,
    tint: (x, y, z) => {
      if (z < 0.03 || Math.abs(x) > 0.35) return mottle(x, y, z);
      const bar = Math.sin(y * 62 + 1.1 * Math.sin(x * 11) + 2 * down(x, y, z, 5));
      return bar > 0.42
        ? mix('walnut', 'weathered', 0.3 + 0.4 * down(x, y, z))
        : mix('canvasDark', 'rawhide', 0.25 + 0.6 * down(x, y, z, 9));
    },
    shade: (x, y, z) => lerp(0.45, 1, clamp(0.75 + y * 0.9)) * lerp(0.7, 1, clamp(z * 2 + 0.6)),
  });
  k.ball(0.2, {
    ...body,
    at: [0, 0.86, 0.23],
    rot: [-0.35, 0, 0],
    scale: [1.35, 0.56, 0.6],
    sub: 3,
    color: 'canvas',
    phase: 0.15,
    tint: (x, y, z) => mix('paper', 'canvasDark', 0.5 * down(x, y, z, 14)),
  });
  // folded wings
  for (const s of [-1, 1])
    k.ball(0.36, {
      ...body,
      at: [s * 0.37, 0.46, -0.03],
      rot: [0.12, s * 0.35, s * -0.16],
      scale: [0.4, 1.2, 0.9],
      sub: 3,
      color: 'weathered',
      phase: 0.3,
      tint: (x, y, z) =>
        Math.round(y * 11 + z * 3) % 2 === 0 && down(x, y, z, 14) > 0.5 ? mix('canvasDark', 'weathered', 0.4) : mottle(x, y, z, 11),
      shade: (x, y) => lerp(0.5, 1, clamp(y * 1.4 + 0.75)),
    });
  // feathered toes on the sill
  for (const s of [-1, 1]) {
    k.ball(0.09, { ...body, at: [s * 0.13, 0.04, 0.33], scale: [1, 0.62, 1.2], sub: 2, color: 'canvasDark' });
    if (k.d === 2)
      for (const e of [-1, 0, 1])
        k.ball(0.026, {
          at: [s * 0.13 + e * 0.045, 0.02, 0.43],
          scale: [0.7, 0.8, 1.6],
          sub: 1,
          kind: 'lacquer',
          color: 'ink',
          snow: 0,
          bone: B.body,
        });
  }
  k.at([0, 1.1, 0.02], () => head(k, B));
}

function head(k, B) {
  const own = { kind: 'wool', snow: 0, bone: B.head };
  k.ball(0.4, {
    ...own,
    scale: [1.12, 0.88, 0.84],
    sub: 4,
    color: 'weathered',
    phase: 0.4,
    tint: (x, y, z) => (down(x, y, z, 15) > 0.62 ? mix('canvasDark', 'weathered', 0.45) : mottle(x, y, z)),
    shade: (x, y) => lerp(0.62, 1.05, clamp(y * 1.6 + 0.6)),
  });
  for (const s of [-1, 1]) {
    // the horns, which are only feathers
    k.tube(
      [
        [s * 0.17, 0.24, 0.13],
        [s * 0.235, 0.38, 0.11],
        [s * 0.29, 0.54, 0.05],
      ],
      (t) => lerp(0.085, 0.014, t ** 0.8),
      { ...own, seg: 8, steps: 6, color: 'walnut', phase: 0.2, tint: (x, y, z) => mix('walnut', 'rust', x * s < 0.24 ? 0.55 : 0.1) },
    );
    // the dishes of its face, rusty with a black edge, gather sound for its ears
    k.lathe(
      [
        [0.205, -0.05],
        [0.224, -0.004],
        [0.2, 0.012],
        [0.11, -0.008],
        [0, -0.014],
      ],
      {
        ...own,
        at: [s * 0.13, -0.012, 0.3],
        rot: [Math.PI / 2 - 0.1, 0, s * -0.36],
        seg: k.d === 2 ? 34 : 18,
        crease: 3,
        color: 'rust',
        phase: 0.1,
        tint: (x, y, z) => {
          const q = Math.hypot(x, z);
          return q > 0.2 ? mix('ink', 'walnut', 0.3) : mix('rust', 'canvasDark', q < 0.12 ? 0.75 : 0.42);
        },
      },
    );
    // white brows that meet over the beak
    k.tube(
      [
        [s * 0.012, -0.03, 0.372],
        [s * 0.07, 0.1, 0.36],
        [s * 0.17, 0.2, 0.29],
      ],
      (t) => lerp(0.03, 0.02, t),
      { ...own, seg: 6, steps: 5, color: 'canvas', phase: 0.1 },
    );
    // yellow eyes
    k.ball(0.074, {
      at: [s * EYE[0], EYE[1], EYE[2]],
      sub: 3,
      kind: 'lacquer',
      color: 'amber',
      snow: 0,
      phase: 0,
      bone: B.head,
      tint: (x, y, z) => (z > 0 && Math.hypot(x - s * 0.008, y) < 0.036 ? 'black' : mix('amber', 'goldLeaf', 0.5)),
    });
    k.ball(0.013, {
      at: [s * EYE[0] - 0.014, EYE[1] + 0.03, EYE[2] + 0.066],
      sub: 1,
      kind: 'paint',
      color: 'snow',
      glow: 0.12,
      snow: 0,
      bone: B.head,
    });
  }
  k.ball(0.05, {
    at: [0, -0.07, 0.375],
    rot: [0.5, 0, 0],
    scale: [0.66, 1.45, 0.85],
    sub: 2,
    kind: 'lacquer',
    color: mix('ink', 'steel', 0.25),
    snow: 0,
    phase: 0,
    bone: B.head,
  });
  // eyelids: caps that roll down over the eyes, about the line through both
  for (const s of [-1, 1])
    k.lathe(
      [
        [0.0885, -0.012],
        [0.087, 0.012],
        [0.073, 0.046],
        [0.044, 0.074],
        [0, 0.087],
      ],
      {
        kind: 'wool',
        at: [s * EYE[0], EYE[1], EYE[2]],
        rot: [-1.15, 0, 0],
        seg: 18,
        crease: 3,
        color: 'canvasDark',
        snow: 0,
        phase: 0.1,
        bone: B.lids,
        tint: (x, y) => (y < 0.004 ? 'black' : mix('rust', 'canvasDark', y < 0.024 ? 0.35 : 0.6)),
      },
    );
}
/** How far the lids turn: open, shut (radians, from how they are modelled). */
export const LIDS = [0, 2.13];
