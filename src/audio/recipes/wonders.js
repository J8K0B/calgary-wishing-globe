import { TAU, hill } from './dsp.js';
import { tooth } from './comb.js';

// Things that have no sound of their own, so one had to be found for them. All of them stay in the scale of the music box (tune.js).
const D = 293.66,
  at = (semi) => D * 2 ** (semi / 12); // semitones above D4

export default {
  /** Light that runs through paper: the shide are folded like lightning. Static first, then a glimmer. */
  spark: {
    seconds: 1.1,
    make(T) {
      const { r } = T;
      let t = 0.002;
      for (let i = 0; i < 15; i++) {
        const a = (1 - i / 17) * r.range(0.25, 1);
        T.hiss(t, r.range(8e-4, 0.0025), { f: r.range(2400, 8000), q: 0.8, a: (u) => 0.9 * a * (1 - u) });
        T.ring(t, r.range(1500, 3600), 0.007, 0.16 * a, { ph: r() * TAU });
        t += 0.003 + 0.011 * r() ** 2 * (1 + i * 0.25);
      }
      [31, 36, 43, 48].forEach((s, i) =>
        T.ring(0.035 + i * 0.034 * r.range(0.8, 1.2), at(s) * r.range(0.998, 1.002), 0.55 - 0.08 * i, 0.085, { soft: 1e-4 }),
      );
      T.done({ fade: 0.3 });
    },
  },
  /** Petals: a branch flowers in the snow. Silk strings barely touched, going down the scale while something light and dry turns in the air. */
  petals: {
    seconds: 3,
    stereo: true,
    make(T) {
      const { r } = T,
        down = [24, 20, 19, 17, 13, 12];
      let t = 0.03;
      down.forEach((s, i) => {
        if (i && r() < 0.18) return;
        T.string(t, at(s) * r.range(0.998, 1.002), 1.3, 0.34 * (1 - i * 0.09), { where: 0.5, soft: 0.8, pan: r.range(-0.7, 0.7) });
        t += r.range(0.13, 0.24);
      });
      for (let i = 0; i < 16; i++) {
        const s = r.range(0, 2.1),
          L = r.range(0.25, 0.6),
          w = r.range(11, 19),
          pan = r.range(-0.9, 0.9),
          f = r.range(1500, 3400);
        T.hiss(s, L, {
          f: (u, q) => f * (1 + 0.3 * Math.sin(TAU * w * q)),
          q: 1.6,
          a: (u, q) => 0.05 * hill(u, 0.4) * (0.35 + 0.65 * Math.sin(TAU * w * q) ** 2),
          pan,
        });
      }
      T.done({ fade: 0.6 });
    },
  },
  /** The counting of sheep turns into a dream: breathing, long tones that lean on one another (the sigh of the second phrase, E flat to D), and the
   *  music box heard backwards. */
  dream: {
    seconds: 13.5,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        chords = [
          [0, 5.4, [-12, -5, 0, 7]],
          [3.3, 5.2, [-11, -4, 1, 5]],
          [6.6, 6.4, [-12, -5, 0, 7, 12]],
        ];
      for (const [from, long, notes] of chords)
        notes.forEach((s, i) => {
          for (const side of [-1, 1]) {
            const w = r.range(0.21, 0.4),
              ph = r() * TAU,
              w2 = r.range(4.3, 5.4);
            T.whistle(from, long, {
              f: (u, t) => at(s) * (1 + side * 0.0016 + 0.0011 * Math.sin(TAU * w * t + ph)),
              a: (u, t) => (0.3 / (1 + 0.55 * i)) * hill(u, 0.42, 0.5) * (1 + 0.1 * Math.sin(TAU * w2 * t + ph)),
              h2: 0.2,
              h3: 0.05,
              breath: 0.02,
              pan: side * (0.25 + 0.15 * i),
            });
          }
        });
      const back = new T.constructor(T.seconds, T.rate, true, r() * 1e9);
      [
        [2.4, 12],
        [3.0, 10],
        [3.6, 7],
        [6.4, 13],
        [7.1, 12],
        [9.4, 19],
        [10.0, 15],
        [10.6, 12],
        [11.6, 24],
      ].forEach(([t, s], i) => tooth(back, T.seconds - t, at(s), 0.2, { pan: i % 2 ? 0.5 : -0.5, long: 0.55 }));
      back.flip();
      T.lay(back.L, 0, 1, -1 + 1e-9);
      T.R.forEach((v, i) => {
        T.R[i] = v + back.R[i];
      });
      // the sheep breathe
      for (const s of [-1, 1])
        T.hiss(0, 13, {
          f: (u, t) => 480 + 260 * Math.sin(TAU * 0.24 * t - 1.4),
          q: 0.8,
          a: (u, t) => 0.05 * hill(u, 0.15, 0.3) * (0.55 + 0.45 * Math.sin(TAU * 0.24 * t - 1.6)),
          pan: s,
        });
      T.done({ fade: 2, rise: 0.05 });
    },
  },
};
