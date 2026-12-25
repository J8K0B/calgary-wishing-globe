// People for places where nobody will ever read their faces: behind glass, at a counter, in the crowd before the doors when seen from the desk.
// About 26 triangles from afar, 110 near by, 400 at the nose. Whoever stands out in the open near the camera comes from people/people.js.
import { lookOf } from '../people/looks.js';

/** at: feet. h: heading. scale 1 is a grown-up in the street. aux: how dark they stay in a lit hall (kind 'tent'); without it they are ordinary cloth.
 *  up: arms in the air, 0..1. bust: only what shows above a counter. */
export function guest(k, { at = [0, 0, 0], h = 0, scale = 1, seed = 1, as = 'winter', aux = null, up = 0, bust = false, ...own }) {
  const { d } = k,
    look = lookOf(seed, as, own),
    cloth = (color, more) =>
      aux == null ? { kind: 'cloth', color, snow: 0.2, ...more } : { kind: 'tent', color, aux, snow: 0, phase: 0.5, ...more },
    wide = look.wide,
    long = look.top === 'parka' || look.top === 'coat';
  k.at(
    at,
    [0, h, 0],
    () => {
      if (!d) {
        k.cyl(0.036, 0.036, bust ? 0.16 : 0.24, { at: [0, bust ? 0.24 : 0.2, 0], seg: 12, open: true, ...cloth(look.topColor) });
        if (!bust) k.quad(0.05, 0.1, { at: [0, 0.05, 0], ...cloth(look.legColor) });
        k.ball(0.036, { at: [0, 0.372, 0], sub: 0, ...cloth(look.hat ? look.hatColor : look.hair) });
        return;
      }
      if (!bust)
        for (const x of [-0.019, 0.019]) {
          k.cyl(0.0145, 0.019, 0.17, { at: [x, 0.095, x * 0.3], seg: 6, open: true, ...cloth(look.legColor) });
          if (d === 2) k.box(0.028, 0.022, 0.05, { at: [x, 0.011, x * 0.3 + 0.01], bevel: 0, ...cloth(look.footColor) });
        }
      // the coat, and shoulders
      const foot = bust ? 0.18 : long ? 0.15 : 0.18,
        coat =
          d === 2
            ? [
                [0.041, foot],
                [0.038, 0.235],
                [0.044, 0.298],
                [0.036, 0.326],
                [0.014, 0.342],
              ]
            : [
                [0.041, foot],
                [0.044, 0.296],
                [0.014, 0.342],
              ];
      k.lathe(coat, { seg: d === 2 ? 14 : 12, scale: [1.06 * wide, 1, 0.76], crease: 1.2, ...cloth(look.topColor) });
      for (const q of [-1, 1]) {
        const e = up > 0 ? [q * (0.075 - 0.02 * up), 0.3 + 0.07 * up, 0.01] : [q * 0.062 * wide, 0.247, 0.004],
          f = up > 0 ? [q * (0.07 - 0.03 * up), 0.34 + 0.13 * up, 0.014] : [q * 0.06 * wide, 0.196, 0.026];
        k.tube([[q * 0.042 * wide, 0.31, 0], e, f], (t) => 0.0158 - 0.003 * t, {
          straight: true,
          seg: d === 2 ? 6 : 4,
          caps: d === 2,
          ...cloth(look.topColor),
        });
      }
      const head =
        d === 2
          ? [
              [0.012, 0.335],
              [0.0245, 0.35],
              [0.031, 0.372],
              [0.024, 0.398],
              [0, 0.409],
            ]
          : [
              [0.014, 0.334],
              [0.032, 0.368],
              [0.026, 0.397],
            ];
      k.lathe(head, {
        seg: 12,
        scale: [0.95, 1, 1],
        at: [0, 0, 0.003],
        crease: 3,
        ...cloth(look.skin, aux == null ? { kind: 'skin' } : {}),
      });
      const c = cloth(look.hat ? look.hatColor : look.hair);
      if (look.hat === 'cowboy') {
        k.cyl(0.062, 0.058, 0.006, { at: [0, 0.395, 0], seg: 14, ...c });
        k.cyl(0.031, 0.024, 0.036, { at: [0, 0.415, 0], seg: 12, ...c });
      } else {
        const wool = look.hat === 'toque',
          cap = [[0.0345, wool ? 0.384 : 0.375], ...(d === 2 ? [[0.0352, 0.394]] : []), [0.026, 0.414], [0, wool ? 0.431 : 0.423]];
        k.lathe(cap, { seg: 12, at: [0, 0, look.hat ? -0.002 : -0.006], rot: [look.hat ? 0 : -0.24, 0, 0], crease: 3, ...c });
      }
      if (look.locks === 'long' || look.locks === 'braids') {
        const fall = [
          [0.02, 0.312],
          [0.0285, 0.345],
          [0.029, 0.385],
        ];
        k.lathe(fall, { seg: 10, scale: [1.05, 1, 0.55], at: [0, 0, -0.016], ...cloth(look.hair) });
      }
    },
    scale * look.size,
  );
}
/** Which way from a to b, as a heading. */
export const toward = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
