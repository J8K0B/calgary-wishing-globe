import { clamp, lerp, noise3 } from '../../../core/random.js';
import { mix } from './shape.js';

// A Ural owl (梟, fukurō) that has taken the old hollow. Modelled ten times life size, front +z, origin at its feet; placed at scale 0.1.
// Three parts: the body sits in the tree's own mesh, the head and the two eyelids turn.
const down = (x, y, z, f = 6) => noise3(x * f + 3, y * f, z * f + 9);

const mottle = (x, y, z, f = 10) => mix('weathered', 'bark', 0.2 + 0.65 * down(x, y, z, f));

/** Breast and folded wings. */
export function owlBody(k) {
  // dark strokes down a pale breast, each a little drop
  const drop = (x, y) => {
    const c = Math.round(x / 0.066),
      row = Math.round((y + (c % 2) * 0.06) / 0.12),
      u = x / 0.066 - c,
      w = (y + (c % 2) * 0.06) / 0.12 - row;
    return Math.abs(u) < 0.24 * (0.6 - w) && Math.abs(w) < 0.4;
  };
  k.ball(0.45, {
    at: [0, 0.5, 0],
    scale: [1, 1.18, 0.86],
    sub: 4,
    kind: 'wool',
    color: 'canvasDark',
    snow: 0,
    phase: 0.2,
    tint: (x, y, z) =>
      z > 0.02 && Math.abs(x) < 0.34
        ? drop(x, y)
          ? mix('bark', 'weathered', 0.35)
          : mix('canvas', 'canvasDark', 0.25 + 0.5 * down(x, y, z))
        : mottle(x, y, z),
    shade: (x, y, z) => lerp(0.45, 1, clamp(0.75 + y * 0.9)) * lerp(0.7, 1, clamp(z * 2 + 0.6)),
  });
  for (const s of [-1, 1])
    k.ball(0.36, {
      at: [s * 0.37, 0.46, -0.03],
      rot: [0.12, s * 0.35, s * -0.16],
      scale: [0.4, 1.18, 0.9],
      sub: 3,
      kind: 'wool',
      color: 'weathered',
      snow: 0,
      phase: 0.3,
      tint: (x, y, z) =>
        Math.round(y * 11 + z * 3) % 2 === 0 && down(x, y, z, 14) > 0.52 ? mix('canvasDark', 'weathered', 0.45) : mottle(x, y, z, 11),
      shade: (x, y) => lerp(0.5, 1, clamp(y * 1.4 + 0.75)),
    });
}
const EYE = [0.132, 0.026, 0.335];
/** Round head, pale heart of a face, black eyes, small yellow beak. Origin at the neck. */
export function owlHead(k) {
  k.at([0, 0.26, 0], () => {
    k.ball(0.4, {
      scale: [1.06, 0.94, 0.84],
      sub: 4,
      kind: 'wool',
      color: 'weathered',
      snow: 0,
      phase: 0.4,
      tint: (x, y, z) => (down(x, y, z, 15) > 0.62 ? mix('canvasDark', 'weathered', 0.4) : mottle(x, y, z)),
      shade: (x, y) => lerp(0.62, 1.05, clamp(y * 1.6 + 0.6)),
    });
    for (const s of [-1, 1]) {
      // the two dishes of the face, ringed with dark dots, that gather sound for its ears
      k.lathe(
        [
          [0.205, -0.05],
          [0.222, -0.004],
          [0.2, 0.012],
          [0.11, -0.008],
          [0, -0.014],
        ],
        {
          at: [s * 0.128, 0.0, 0.312],
          rot: [Math.PI / 2 - 0.1, 0, s * -0.36],
          seg: 34,
          crease: 3,
          kind: 'wool',
          color: 'canvas',
          snow: 0,
          phase: 0.1,
          tint: (x, y, z) => {
            const r = Math.hypot(x, z),
              a = Math.atan2(x, z);
            return r > 0.202
              ? Math.sin(a * 17) > 0
                ? mix('bark', 'walnut', 0.4)
                : mix('canvasDark', 'weathered', 0.3)
              : mix('canvas', 'weathered', r < 0.02 ? 0.55 : r < 0.12 ? 0.3 : 0.08);
          },
        },
      );
      k.ball(0.066, { at: [s * EYE[0], EYE[1], EYE[2]], sub: 3, kind: 'lacquer', color: 'black', snow: 0, phase: 0 });
      // the light in its eye
      k.ball(0.015, {
        at: [s * EYE[0] - 0.014, EYE[1] + 0.034, EYE[2] + 0.055],
        sub: 2,
        kind: 'paint',
        color: 'snow',
        glow: 0.12,
        snow: 0,
      });
    }
    k.ball(0.052, {
      at: [0, -0.075, 0.365],
      rot: [0.5, 0, 0],
      scale: [0.62, 1.35, 0.8],
      sub: 2,
      kind: 'lacquer',
      color: mix('gold', 'strawDark', 0.35),
      snow: 0,
      phase: 0,
    });
    // bristles
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        k.tube(
          [
            [s * 0.012, 0.0, 0.345],
            [s * (0.03 + i * 0.012), -0.05 - i * 0.012, 0.37],
            [s * (0.04 + i * 0.02), -0.11 - i * 0.01, 0.35],
          ],
          (t) => 0.008 * (1 - 0.8 * t),
          { seg: 4, steps: 4, kind: 'wool', color: 'canvas', snow: 0 },
        );
  });
}
/** Eyelids, as caps that roll down over the eyes. Origin: between the eyes. */
export function owlLids(k) {
  for (const s of [-1, 1])
    k.lathe(
      [
        [0.0805, -0.012],
        [0.079, 0.012],
        [0.066, 0.044],
        [0.04, 0.068],
        [0, 0.0795],
      ],
      {
        at: [s * EYE[0], 0, 0],
        seg: 18,
        crease: 3,
        kind: 'wool',
        color: 'canvasDark',
        snow: 0,
        phase: 0.1,
        tint: (x, y) => (y < 0.004 ? 'black' : y < 0.02 ? mix('weathered', 'bark', 0.4) : mix('canvasDark', 'weathered', 0.45)),
      },
    );
}
export const LIDS = [0, 0.26 + EYE[1], EYE[2]];
