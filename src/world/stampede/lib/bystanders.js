import { person } from '../../people/people.js';
import { lookOf } from '../../people/looks.js';
import { bead } from './lights.js';

// People who stand about and belong to a piece: a queue, a barker, somebody eating a donut. They are part of its one mesh.
//
//   bystanders(k, [{ at, h, seed, as, move, t, scale, carry, ...look }, ...], ground)      everything that person() takes (people/people.js); ground(x, z) is added to at[1]
//
//   rider(k, { ... })                                                                      the same for somebody on a ride, cheaper: there are many of them, and they move
//
// From the desk each is a peg of 45 triangles in the right colours, near by a plain figure of 340, and at the nose somebody one could know.
const { sin, cos } = Math;

export function peg(k, { at = [0, 0, 0], h = 0, scale = 1, seed = 1, as = 'winter', move = 'stand', o, ...own } = {}) {
  const look = lookOf(seed, as, own),
    ride = move.startsWith('ride'),
    sits = !ride && /^(sit|warm)/.test(move),
    low = sits ? (o?.h ?? 0.11) - 0.17 : 0,
    cloth = { kind: 'cloth', color: look.topColor, snow: 0 },
    legs = { ...cloth, color: look.legColor };
  k.at(
    at,
    [0, h, 0],
    () => {
      if (ride)
        for (const s of [-1, 1]) k.box(0.036, 0.11, 0.05, { at: [s * 0.052, 0.12, 0.035], rot: [-0.35, 0, s * 0.35], bevel: 0, ...legs });
      else if (sits) k.box(0.07, 0.035, 0.1, { at: [0, 0.19 + low, 0.05], bevel: 0, ...legs });
      else k.cyl(0.03, 0.036, 0.18, { at: [0, 0.09, 0], seg: 18, open: true, ...legs });
      k.cyl(0.052, 0.036, 0.165, { at: [0, 0.255 + low, 0], scale: [1.1, 1, 0.85], seg: k.d ? 11 : 18, open: true, ...cloth, snow: 0.2 });
      bead(k, [0, 0.372 + low, 0.003], 0.038, { kind: 'skin', color: look.skin });
      const y = 0.398 + low;
      if (look.hat === 'cowboy') {
        k.cyl(0.062, 0.02, 0.012, { at: [0, y, 0], seg: k.d ? 12 : 18, kind: 'cloth', color: look.hatColor, snow: 0.5, open: true });
        k.lathe(
          [
            [0.033, -0.018],
            [0.024, 0.018],
            [0.001, 0.019],
          ],
          { at: [0, y + 0.018, 0], seg: k.d ? 11 : 18, kind: 'cloth', color: look.hatColor, snow: 0.5 },
        );
      } else if (look.hat)
        bead(k, [0, y + 0.006, -0.002], look.hat === 'chef' ? 0.05 : 0.041, { kind: 'cloth', color: look.hatColor, snow: 0.4 });
      else if (look.locks !== 'bald') bead(k, [0, y - 0.004, -0.008], 0.038, { kind: 'cloth', color: look.hair });
      const up = /cheer/.test(move) ? [-1, 1] : /wave|lift|lasso/.test(move) ? [-1] : [];
      for (const s of up) k.box(0.02, 0.14, 0.02, { at: [s * 0.068, 0.375 + low, 0], rot: [0, 0, -s * 0.35], bevel: 0, ...cloth });
      if (k.d) for (const s of [-1, 1]) if (!up.includes(s)) k.box(0.022, 0.02, 0.1, { at: [s * 0.058, 0.26 + low, 0.045], rot: [0.45, 0, 0], bevel: 0, ...cloth }); // prettier-ignore
    },
    scale * look.size,
  );
}
/** Somebody small on a ride: a peg from afar, the plain figure of 1100 triangles at the nose. Takes what person() takes. */
export function rider(k, p) {
  if (k.d < 2) return void peg(k, p);
  k.d = 1;
  try {
    person(k, p);
  } finally {
    k.d = 2;
  }
}

export function bystanders(k, list, ground = null) {
  const { d } = k;
  for (const { at, far = true, ...p } of list) {
    const place = ground ? [at[0], at[1] + ground(at[0], at[2]), at[2]] : at;
    if (d === 0) {
      if (far) peg(k, { at: place, ...p });
      continue;
    }
    k.d = d === 2 ? 2 : 0; // plain figures are fine enough at arm's length and cost a third
    try {
      person(k, { at: place, ...p });
    } finally {
      k.d = d;
    }
  }
}

/** n people round a point, looking at it: [{ at, h }] */
export const ringOf = (n, x, z, r, from = 0, to = Math.PI * 2) =>
  Array.from({ length: n }, (_, i) => {
    const a = from + ((to - from) * (i + 0.5)) / n;
    return { at: [x + sin(a) * r, 0, z + cos(a) * r], h: a + Math.PI };
  });
