import { TAU, dB, hill } from './dsp.js';

// Wood and springs. A built thing of wood swallows its own sound: nailed and jointed, a beam rings for a tenth of a
// second, and every higher mode dies sooner by about as much as it is higher.
const timber = (hz, t60, levels) => levels.map(([ratio, lv]) => [hz * ratio, t60 * ratio ** -0.9, dB(lv)]);
const SPRUCE = timber(388, 0.12, [
  [1, 0],
  [1.81, -4],
  [2.8, -7],
  [4.15, -10],
  [5.9, -14],
  [8.1, -19],
]);

/** A knock. No two land on the same place, so the modes share the blow differently each time. */
function knock(T, at, body, a = 1, { k = 1, soft = 0.0005, damp = 1, pan = 0 } = {}) {
  const { r } = T;
  k *= r.range(0.985, 1.015);
  T.modes(
    at,
    body.map(([hz, t60, lv]) => [hz, t60, lv * r.range(0.6, 1.25)]),
    a,
    { rate: k, soft, damp, pan },
  );
}
const tick = (T, at, a, f = 3000, long = 0.004) => T.hiss(at, long, { f, q: 0.8, a: (u) => a * (1 - u) ** 2 });

/** The pawl of the music box drops into nine teeth per half turn. The moments are those of the key one sees (globe/base/key.js): eased over 0.41 s. */
const TEETH = Array.from({ length: 9 }, (_, i) => {
  let f = 0.5;
  const e = (i + 1) / 9;
  for (let k = 0; k < 24; k++) f -= (f * f * (3 - 2 * f) - e) / Math.max(0.2, 6 * f * (1 - f));
  return 0.407 * Math.min(1, f);
});

export default {
  'wood.knock': {
    seconds: 0.5,
    make(T) {
      knock(T, 0, SPRUCE);
      tick(T, 0, 0.1);
      T.done({ fade: 0.15 });
    },
  },
  /** Old boards and saddle leather under strain. It sticks and slips: a sawtooth of tiny jerks, tens of them a second, that sets the boards humming. */
  creak: {
    seconds: 1.8,
    make(T) {
      const { r, rate } = T,
        x = new Float32Array(Math.ceil(1.55 * rate)),
        base = r.range(24, 31);
      let t = 0.02,
        held = 0.03;
      while (t < 1.5) {
        const u = t / 1.5,
          i = Math.round(t * rate),
          hold = u > 0.46 && u < 0.53 ? 0.4 : 1;
        if (i < x.length) x[i] += held * 26 * hill(u, 0.22, 0.4) * hold * r.range(0.6, 1.2);
        held = (1 / (base * (1 + 1.3 * Math.sin(Math.PI * u * 1.35) ** 2))) * r.range(0.72, 1.35);
        t += held;
      }
      T.drive(
        x,
        0,
        [
          [176, 0.12, 0.28],
          [287, 0.13, 0.6],
          [431, 0.12, 0.85],
          [612, 0.1, 1],
          [905, 0.075, 1],
          [1290, 0.05, 0.9],
          [1810, 0.035, 0.7],
          [2600, 0.025, 0.45],
        ].map(([f, d, a]) => [f * r.range(0.97, 1.03), d, a]),
        1,
      );
      T.sift('hp', 150).done({ fade: 0.25 });
    },
  },
  /** Half a turn of the key: nine clicks of the pawl, and the spring growing tight. */
  'key.wind': {
    seconds: 0.62,
    make(T) {
      const { r } = T;
      TEETH.forEach((t, i) => {
        const a = 0.62 + 0.04 * i + 0.1 * r(),
          k = 1 + 0.006 * i;
        T.modes(
          t,
          [
            [2380, 0.03, 0.8],
            [3910, 0.024, 0.7],
            [5650, 0.016, 0.5],
            [7900, 0.01, 0.3],
            [412, 0.045, 0.8],
            [838, 0.035, 0.6],
          ],
          a,
          { rate: k * r.range(0.99, 1.01), soft: 6e-5 },
        );
        tick(T, t, a * 0.3, 5000, 0.003);
        // and bounces
        T.modes(
          t + r.range(0.005, 0.008),
          [
            [2510, 0.018, 0.4],
            [4180, 0.012, 0.3],
          ],
          a * 0.5,
          { soft: 6e-5 },
        );
      });
      T.hiss(0, 0.45, { f: (u) => 190 + 90 * u, q: 5, a: (u) => 0.5 * hill(u, 0.5, 0.3) });
      T.hiss(0, 0.45, { f: (u) => 620 + 260 * u, q: 7, a: (u, t) => 0.12 * hill(u, 0.6, 0.2) * (0.6 + 0.4 * Math.sin(TAU * 31 * t)) });
      knock(T, 0.46, SPRUCE, 0.16, { k: 0.8 });
      T.done({ fade: 0.08 });
    },
  },
  /** A soft drum, struck with the flat of the hand: a skin over a good deal of air. The pitch drops as the skin comes to rest. */
  'drum.soft': {
    seconds: 0.7,
    make(T) {
      const { r } = T,
        k = r.pick([1, 1.13]) * r.range(0.98, 1.02);
      T.modes(
        0,
        [
          [139, 0.42, 1],
          [139 * 1.59, 0.2, 0.42],
          [139 * 2.14, 0.13, 0.3],
          [139 * 2.65, 0.1, 0.24],
          [139 * 3.5, 0.075, 0.2],
          // the upper ones are for telephones, which have nothing below 400 Hz
          [139 * 4.6, 0.055, 0.16],
          [139 * 5.9, 0.04, 0.11],
        ],
        1,
        { rate: k, soft: 0.0009, bend: 0.3, sink: 0.032 },
      );
      T.hiss(0, 0.05, { type: 'lp', f: (u) => 1900 - 1100 * u, a: (u) => 0.55 * (1 - u) ** 3 });
      T.warm(0.9).done({ fade: 0.15 });
    },
  },
};
