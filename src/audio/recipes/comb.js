import { TAU } from './dsp.js';
import { hz, TEETH } from '../tune.js';

// The comb of the music box. A tooth is a bar of steel held at one end: its modes stand at 1, 6.27 and 17.5, so far apart that the ear
// hears one note and a tick of glass. The pin lifts the tooth and lets it go; just before that a feather of steel under it stops the
// last note, which is the faint zip one hears in every old box. Nothing here is quite in tune, and it should not be.
export function tooth(T, at, f, a = 1, { pan = 0, long = 1, zip = 0, board = 1 } = {}) {
  const { r } = T,
    t60 = long * 3.2 * (880 / f) ** 0.55,
    cents = 1.0006,
    soft = 5e-5;
  T.ring(at, f / cents, t60, a * 0.62, { soft, pan });
  T.ring(at, f * cents, t60 * 0.8, a * 0.38, { soft, pan }); // the tip swings in two planes
  T.ring(at, f * 2.003, t60 * 0.4, a * 0.09, { soft, pan });
  T.ring(at, f * 3.006, t60 * 0.22, a * 0.03, { soft, pan });
  T.ring(at, f * 6.267, t60 * 0.16, a * 0.42 * r.range(0.7, 1.2), { soft: 2e-5, pan });
  T.ring(at, f * 17.55, t60 * 0.05, a * 0.12, { soft: 1e-5, pan });
  // the base of lacquered wood answers
  if (board)
    T.modes(
      at,
      [
        [238, 0.05, 0.12],
        [517, 0.035, 0.1],
        [1130, 0.02, 0.06],
      ],
      a * board,
      { soft: 3e-4, pan },
    );
  if (zip) T.hiss(Math.max(0, at - 0.022), 0.02, { f: 4200, q: 1.2, a: (u) => a * zip * u, pan });
}

const recipes = {
  'musicbox.note': {
    seconds: 3,
    make(T) {
      const { r } = T;
      tooth(T, 0.022, 880 * 2 ** (r.range(-3, 3) / 1200), 1, { zip: 0.06, board: 1 });
      T.done({ fade: 0.5, rise: 0.001 });
    },
  },
  /** Springs, wheels and the governor, a little fan that brakes itself on the air. Runs slower as the spring gives out. */
  '~works': {
    seconds: 4.1,
    make(T) {
      const { r } = T;
      for (let t = 0.01, i = 0; t < 4.05; t += 1 / 11.7, i++) {
        const a = (i % 6 === 0 ? 0.9 : 0.4) * r.range(0.6, 1.2);
        T.modes(
          t + r.range(0, 0.007),
          [
            [1730, 0.012, 0.5],
            [2950, 0.01, 0.6],
            [4400, 0.007, 0.35],
            [386, 0.03, 0.3],
          ],
          a,
          { soft: 1.2e-4 },
        );
      }
      T.hiss(0, 4.1, { f: 2600, q: 0.8, a: (u, t) => 0.05 * (1 + 0.5 * Math.sin(TAU * 23.4 * t)) });
      T.hiss(0, 4.1, { f: 410, q: 3, a: (u, t) => 0.16 * (1 + 0.4 * Math.sin(TAU * 11.7 * t)) });
      T.hiss(0, 4.1, { f: 176, q: 5, a: 0.2 });
      T.wrap(0.1).done({ fade: 0, rise: 0 });
    },
  },
};
for (const t of TEETH)
  recipes[t.id] = {
    seconds: Math.min(4.2, 2.6 * (880 / hz(t.midi)) ** 0.5),
    slow: t.midi < 70 ? 2 : 1,
    make(T) {
      tooth(T, 0.022, hz(t.midi), 1, { zip: 0.05 });
      T.done({ fade: 0.5, rise: 0.001 });
    },
  };
export default recipes;
