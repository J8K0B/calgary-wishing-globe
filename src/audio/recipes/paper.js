import { TAU, hill } from './dsp.js';

// Paper, hands, ink and silk. A sheet does not rustle, it cracks: every fold that jumps from one shape to another is a click of a
// few thousandths of a second, most of them tiny and a few large. How many and how large is what tells tissue from card.

/** Small cracks. rate(u) a second, f the range of pitches, size: how much larger the rare ones are. */
function crackle(T, at, seconds, rate, a, { low = 700, high = 5600, size = 0.55, long = 0.006, pan = 0 } = {}) {
  const { r } = T;
  T.scatter(at, at + seconds, rate, (t, u) =>
    T.ring(t, low * (high / low) ** r(), long * r.range(0.4, 1.6), a * Math.min(3, (r() + 0.02) ** -size - 0.9) * 0.4, {
      ph: r() * TAU,
      pan: pan + 0.25 * (r() - 0.5),
    }),
  );
}

export default {
  paper: {
    // washi, taken up and let go
    seconds: 0.72,
    make(T) {
      const { r } = T,
        m = r.range(0.3, 0.5);
      crackle(T, 0, 0.6, (u) => 420 * hill(u, m, 1 - m) + 160 * hill((u - 0.55) / 0.4, 0.2), 0.8, { low: 900, high: 6200 });
      T.hiss(0, 0.6, { f: (u) => 2100 + 900 * Math.sin(u * 5), q: 0.6, a: (u) => 0.075 * hill(u, m, 1 - m) });
      T.done({ fade: 0.15 });
    },
  },
  'paper.fold': {
    // the thumb runs along the crease and presses it down
    seconds: 0.55,
    make(T) {
      const { r } = T;
      T.hiss(0, 0.27, { f: (u) => 1500 + 2600 * u, q: 1.1, a: (u) => 0.16 * hill(u, 0.6, 0.15) });
      crackle(T, 0, 0.27, (u) => 200 + 500 * u, 0.4, { low: 1600, high: 7000 });
      crackle(T, 0.27, 0.07, 900, 1, { low: 900, high: 6000 });
      T.modes(
        0.275,
        [
          [196, 0.035, 0.6],
          [340, 0.025, 0.4],
        ],
        0.6 * r.range(0.8, 1.1),
        { soft: 0.002 },
      );
      T.done({ fade: 0.12 });
    },
  },
  page: {
    // a stiff double leaf of a folding book: lifted, carried over, laid down
    seconds: 0.95,
    make(T) {
      const { r } = T;
      crackle(T, 0, 0.2, (u) => 260 * (1 - u), 0.5, { low: 1200 });
      T.hiss(0.1, 0.5, {
        f: (u) => 420 + 1100 * hill(u, 0.55),
        q: 0.8,
        a: (u, t) => 0.2 * hill(u, 0.6, 0.3) * (0.7 + 0.3 * Math.sin(TAU * 17 * t)),
      });
      const t = r.range(0.55, 0.6);
      T.hiss(t, 0.09, { type: 'lp', f: 520, a: (u) => 0.6 * (1 - u) ** 2 });
      T.modes(
        t,
        [
          [118, 0.05, 0.5],
          [203, 0.04, 0.35],
        ],
        0.8,
        { soft: 0.004 },
      );
      crackle(T, t, 0.2, (u) => 700 * (1 - u) ** 2, 0.6, { low: 800, high: 5000 });
      T.done({ fade: 0.15 });
    },
  },
  brush: {
    // hair on wood: a bundle of tiny drags, wet at first and dry at the end
    seconds: 0.36,
    make(T) {
      const { r } = T,
        L = r.range(0.2, 0.3);
      let g = 0.5;
      T.hiss(0, L, {
        f: (u) => 1300 + 1900 * hill(u, 0.45),
        q: 0.9,
        a: (u) => {
          g += 0.4 * (r() - g);
          return 0.3 * hill(u, 0.3, 0.5) * (0.45 + g);
        },
      });
      T.hiss(0, L, { type: 'hp', f: 4200, a: (u) => 0.055 * u * hill(u, 0.6, 0.3) });
      T.done({ fade: 0.08 });
    },
  },
  stamp: {
    // the seal comes down on paper over a pad, and is peeled off
    seconds: 0.5,
    make(T) {
      const { r } = T;
      T.modes(
        0,
        [
          [122, 0.075, 1],
          [207, 0.055, 0.7],
          [388, 0.04, 0.5],
          [840, 0.026, 0.34],
          [1420, 0.014, 0.16],
        ],
        1,
        { rate: r.range(0.96, 1.04), soft: 0.0013 },
      );
      T.hiss(0, 0.03, { type: 'lp', f: 1100, a: (u) => 0.5 * (1 - u) ** 2 });
      const t = r.range(0.19, 0.24);
      T.hiss(t, 0.06, { f: (u) => 1200 + 2400 * u, q: 1.4, a: (u) => 0.07 * u * (1 - u) * 4 });
      crackle(T, t, 0.07, 400, 0.25, { low: 1500, high: 5000 });
      T.done({ fade: 0.12 });
    },
  },
  /** Kashiwade: two hands before the hall, slightly cupped, the right a little below the left. */
  clap: {
    seconds: 0.5,
    make(T) {
      const { r } = T,
        x = new Float32Array(Math.ceil(0.03 * T.rate));
      let t = 0;
      // the skin does not close all at once
      for (let i = 0; i < 4; i++) {
        const n = Math.round(t * T.rate),
          L = Math.round(0.0016 * T.rate);
        for (let j = 0; j < L; j++) x[n + j] += T.noise() * (1 - j / L) * (1 - i * 0.2);
        t += r.range(0.0014, 0.0034);
      }
      T.drive(
        x,
        0,
        [
          [840, 0.022, 0.8],
          [1190, 0.026, 1.2],
          [1760, 0.018, 0.8],
          [2540, 0.012, 0.6],
          [3700, 0.008, 0.4],
        ],
        1,
        { rate: r.range(0.94, 1.08) },
      );
      T.lay(x, 0, 0.35);
      T.hiss(0.004, 0.09, { f: 1500, q: 0.6, a: (u) => 0.12 * (1 - u) ** 3 });
      T.modes(0, [[164, 0.03, 0.5]], 1, { soft: 0.002 });
      T.done({ fade: 0.1 });
    },
  },
  /** A thread of silk drawn tight and let go: D, a string and a wooden bridge. */
  thread: {
    seconds: 1.9,
    make(T) {
      const { r } = T;
      T.string(0.004, 293.66 * r.range(0.997, 1.003), 1.5, 1, { where: r.range(0.17, 0.24), soft: 0.5 });
      T.modes(
        0,
        [
          [214, 0.05, 0.05],
          [430, 0.03, 0.03],
        ],
        1,
        { soft: 0.001 },
      );
      T.sift('lp', 3800, 0.6).done({ fade: 0.5 });
    },
  },
  /** A cork of air: round, soft, a little puff behind it. */
  pop: {
    seconds: 0.36,
    make(T) {
      const { r } = T,
        k = r.range(0.95, 1.06);
      T.whistle(0, 0.085, {
        f: (u) => k * (250 + 330 * u ** 0.6),
        a: (u) => Math.min(1, u * 16) * (1 - u) ** 1.7,
        h2: 0.12,
        h3: 0.03,
        breath: 0,
      });
      T.hiss(0.004, 0.24, { f: (u) => 1100 - 500 * u, q: 0.6, a: (u) => 0.11 * Math.min(1, u * 12) * (1 - u) ** 2 });
      T.done({ fade: 0.1, rise: 0.001 });
    },
  },
  /** Paper opens along a rib, and something wet unrolls. */
  tongue: {
    seconds: 0.95,
    make(T) {
      const { r } = T;
      crackle(T, 0, 0.16, (u) => 420 * (1 - u), 0.5, { low: 1100, high: 5200 });
      T.voice(0.12, 0.62, {
        f0: (u) => 96 + 60 * hill(u, 0.4),
        a: (u, t) => 0.5 * hill(u, 0.2, 0.5) * (0.55 + 0.45 * Math.sin(TAU * 11 * t) ** 2),
        breath: 0.85,
        rough: 0.6,
        open: 0.7,
        dark: 1500,
        mouth: (u) => [
          [340 + 420 * hill(u, 0.35), 110],
          [820 + 900 * hill(u, 0.55), 130],
          [2300, 260],
        ],
      });
      T.scatter(
        0.14,
        0.72,
        (u) => 46 * hill(u, 0.3),
        (t) => T.bubble(t, r.range(1.6, 5), r.range(0.03, 0.12), { rise: 0.3 }),
      );
      T.done({ fade: 0.2 });
    },
  },
};
