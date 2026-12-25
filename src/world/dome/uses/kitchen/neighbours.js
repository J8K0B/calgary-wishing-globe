// What people carry, push and wear that the wardrobe of the globe (people/looks.js) does not have. All of it goes into `carry` and is drawn where it is at rest:
// a grown person is 0.42 tall, faces +z, the right hand hangs at [-.068, .18, 0], the left one at [.068, .18, 0].
//
//   { seed: 3, locks: 'bald', carry: { head: headscarf('turquoise') } }          join(a, b) puts two of these together
import { TAU } from '../../../../core/random.js';
import { mix } from './craft.js';

const { sin, cos, PI } = Math;
/** Several carries in one. */
export const join = (...all) => {
  const out = {};
  for (const c of all) for (const [bone, fn] of Object.entries(c)) { const was = out[bone]; out[bone] = was ? (k, b) => (was(k, b), fn(k, b)) : fn; } // prettier-ignore
  return out;
};

// ---- on their heads ----------------------------------------------------------------------------------
/** Goes with locks: 'bald' and no hat. */
export const headscarf = (color) => ({
  head: (k, b) => {
    const c = { kind: 'cloth', color, snow: 0, ...b };
    k.ball(0.0405, { at: [0, 0.3765, -0.0105], scale: [0.95, 1.08, 0.95], sub: 2, ...c });
    k.lathe([[0.043, 0.318], [0.039, 0.33], [0.029, 0.345], [0.0335, 0.356]], { scale: [1, 1, 0.86], seg: 13, crease: 2, ...c }); // prettier-ignore
  },
});
export const turban = (color) => ({
  head: (k, b) => {
    const c = { kind: 'cloth', color, snow: 0, ...b };
    k.lathe([[0.034, 0.384], [0.043, 0.392], [0.0455, 0.403], [0.041, 0.417], [0.027, 0.428], [0, 0.431]], { at: [0, 0, -0.003], seg: 14, crease: 2, ...c }); // prettier-ignore
    if (!k.d) return;
    for (const s of [-1, 1]) k.tube([[s * 0.036, 0.389, 0.01], [s * 0.021, 0.404, 0.0365], [-s * 0.008, 0.419, 0.034]], 0.0052, { steps: 6, seg: 5, ...c, color: mix(color, 'ink', 0.12) }); // prettier-ignore
  },
});
export const flowers = (color = 'wine') => ({
  head: (k, b) => {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.ball(0.0072, { at: [sin(a) * 0.033, 0.404 + 0.003 * sin(i * 3), cos(a) * 0.032 - 0.003], sub: 1, kind: 'paint', color: i % 2 ? color : 'amber', snow: 0, ...b }); } // prettier-ignore
  },
});

// ---- in their hands ----------------------------------------------------------------------------------------
export const cane = {
  foreR: (k, b) => {
    k.tube([[-0.074, 0.183, -0.014], [-0.076, 0.192, 0.004], [-0.076, 0.182, 0.018], [-0.077, 0.02, 0.05]], 0.0042, { straight: true, steps: 6, seg: 5, kind: 'wood', color: 'cedarwood', snow: 0, ...b }); // prettier-ignore
  },
};
export const bag = (color = 'canvasDark', side = 1) => ({
  [side > 0 ? 'foreL' : 'foreR']: (k, b) => {
    k.box(0.02, 0.058, 0.05, { at: [side * 0.074, 0.12, 0.002], kind: 'cloth', color, bevel: 0.004, snow: 0, ...b });
    if (k.d) k.tube([[side * 0.074, 0.148, -0.014], [side * 0.071, 0.184, 0], [side * 0.074, 0.148, 0.018]], 0.0022, { steps: 5, seg: 4, kind: 'cloth', color, snow: 0, ...b }); // prettier-ignore
  },
});
export const balloon = (color = 'signal', side = -1) => ({
  // it hangs on the shoulder, or it would swing with the arm
  chest: (k, b) => {
    k.tube([[side * 0.066, 0.2, 0.02], [side * 0.08, 0.42, 0.02], [side * 0.086, 0.55, 0]], 0.0011, { steps: 5, seg: 3, caps: false, kind: 'paint', color: 'canvas', snow: 0, ...b }); // prettier-ignore
    k.ball(0.044, { at: [side * 0.088, 0.6, 0], scale: [1, 1.16, 1], sub: 2, kind: 'skin', color, rough: 0.25, snow: 0, ...b });
  },
});
/** Candy floss, a torch of it. */
export const floss = (color = 0xf2a6bd) => ({
  foreR: (k, b) => {
    k.tube([[-0.069, 0.205, 0.01], [-0.07, 0.14, 0.016]], 0.0026, { straight: true, steps: 1, seg: 4, kind: 'paper', color: 'felt', snow: 0, ...b }); // prettier-ignore
    k.ball(0.026, {
      at: [-0.071, 0.118, 0.02],
      scale: [1, 1.2, 1],
      sub: 2,
      lump: k.d ? { amp: 0.006, freq: 60, seed: 4 } : undefined,
      kind: 'wool',
      color,
      snow: 0,
      ...b,
    });
  },
});
/** An instrument, a loaf, a parcel held before the chest: fn draws it round its own middle. */
export const before = (fn, y = 0.25, z = 0.085) => ({ chest: (k, b) => k.at([0, y, z], null, () => fn(k, b)) });

// ---- on wheels -------------------------------------------------------------------------------------------------
const hoop = (k, at, r, w, o) => k.at(at, [0, 0, PI / 2], () => k.lathe([[r - w, -w / 2], [r, -w / 2], [r, w / 2], [r - w, w / 2], [r - w, -w / 2]], { seg: k.d ? 26 : 28, ...o })); // prettier-ignore
/** Who sits in it is put down with move: 'sit' and o.h: CHAIR. */
export const CHAIR = 0.112;
export const wheelchair = (color = 'riverBlue', { sport = false } = {}) => ({
  root: (k, b) => {
    const tyre = { kind: 'leather', color: 'ink', snow: 0, ...b },
      steel = { kind: 'metal', color: 'silver', snow: 0, ...b };
    for (const s of [-1, 1]) {
      k.at([s * 0.062, 0.072, -0.012], [0, 0, sport ? s * 0.2 : 0], () => {
        hoop(k, [0, 0, 0], 0.072, 0.009, tyre);
        if (k.d)
          k.cyl(0.063, 0.063, 0.002, {
            rot: [0, 0, PI / 2],
            seg: 13,
            kind: 'skin',
            color: sport ? color : 'glass',
            rough: 0.25,
            snow: 0,
            ...b,
          });
      });
      if (!sport) hoop(k, [s * 0.036, 0.018, 0.098], 0.018, 0.009, tyre);
    }
    k.box(0.09, 0.014, 0.084, { at: [0, CHAIR - 0.03, 0.004], kind: 'leather', color: 'ink', bevel: 0.003, snow: 0, ...b });
    if (sport) {
      // three wheels, low, and as long as a canoe
      k.tube([[0, 0.075, 0.02], [0, 0.055, 0.12], [0, 0.035, 0.215]], 0.0085, { steps: 5, seg: 6, kind: 'lacquer', color, snow: 0, ...b }); // prettier-ignore
      hoop(k, [0, 0.036, 0.222], 0.036, 0.009, tyre);
      return;
    }
    k.box(0.09, 0.09, 0.01, { at: [0, 0.15, -0.045], rot: [-0.12, 0, 0], kind: 'cloth', color, bevel: 0.003, snow: 0, ...b });
    if (k.d) for (const s of [-1, 1]) k.tube([[s * 0.046, 0.07, 0.05], [s * 0.042, 0.03, 0.085], [s * 0.022, 0.024, 0.108]], 0.0038, { steps: 5, seg: 4, ...steel }); // prettier-ignore
  },
});
/** Before whoever walks with move: pushes. */
export const stroller = (color = 'amber') => ({
  root: (k, b) => {
    const steel = { kind: 'metal', color: 'steel', snow: 0, ...b },
      cloth = { kind: 'cloth', color, snow: 0, ...b };
    k.at([0, 0, 0.165], null, () => {
      k.lathe([[0, 0.075], [0.03, 0.08], [0.038, 0.115], [0.036, 0.12], [0, 0.112]], { scale: [1, 1, 1.45], seg: 13, ...cloth }); // prettier-ignore
      k.lathe([[0.038, 0], [0.034, 0.02], [0.019, 0.035], [0, 0.038]], { at: [0, 0.118, -0.018], scale: [1, 1.15, 1], arc: PI * 1.1, arcStart: PI * 0.45, seg: 14, two: true, ...cloth, color: mix(color, 'ink', 0.18) }); // prettier-ignore
      k.ball(0.0165, { at: [0, 0.128, 0.014], sub: 1, kind: 'skin', color: 'skin', snow: 0, ...b });
      k.ball(0.0175, { at: [0, 0.133, 0.011], scale: [1, 0.8, 1], sub: 1, kind: 'wool', color: 'felt', snow: 0, ...b });
      for (const s of [-1, 1]) {
        k.tube([[s * 0.03, 0.02, 0.045], [s * 0.03, 0.09, -0.02], [s * 0.028, 0.2, -0.098]], 0.0036, { straight: true, steps: 2, seg: 4, ...steel }); // prettier-ignore
        for (const z of [0.045, -0.045])
          k.cyl(0.021, 0.021, 0.008, {
            at: [s * 0.036, 0.021, z],
            rot: [0, 0, PI / 2],
            seg: 11,
            kind: 'leather',
            color: 'ink',
            snow: 0,
            ...b,
          });
      }
      k.tube([[-0.028, 0.2, -0.098], [0.028, 0.2, -0.098]], 0.0045, { straight: true, steps: 1, seg: 5, kind: 'leather', color: 'ink', snow: 0, ...b }); // prettier-ignore
    });
  },
});
