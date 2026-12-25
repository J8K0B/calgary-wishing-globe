import { TAU, hill } from './dsp.js';

// Paper, ink and small light. A sheet does not rustle, it cracks: every fold that jumps from one shape to another is a click of a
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
    // a sheet, taken up and let go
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
    // a stiff leaf of the Brand Book: lifted, carried over, laid down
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
    // a mitten over snow and wood: a bundle of tiny drags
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
    // rubber on paper over a pad, and it peels off again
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
  /** A pencil, a chalk or a hard brush, whatever somebody has in his hand: four or five strokes, the last one under it all. */
  pen: {
    seconds: 1.25,
    make(T) {
      const { r } = T,
        n = r.int(4, 5);
      let t = 0.01;
      for (let i = 0; i < n; i++) {
        const L = i === n - 1 ? r.range(0.24, 0.32) : r.range(0.09, 0.17),
          f = r.range(2500, 3700),
          w = r.range(150, 230);
        let g = 0.7;
        T.hiss(t, L, {
          f: (u) => f * (0.86 + 0.3 * hill(u, 0.4)),
          q: 1.2,
          a: (u, s) => {
            g += 0.3 * (r() - g);
            return 0.4 * hill(u, 0.22, 0.4) * (0.45 + 0.6 * g) * (0.75 + 0.25 * Math.sin(TAU * w * s)); // the grain of the paper
          },
        });
        T.modes(t, [[286, 0.03, 0.5], [610, 0.02, 0.4], [1420, 0.01, 0.24]], 0.2, { soft: 7e-4 }); // prettier-ignore
        t += L + r.range(0.03, 0.09);
      }
      T.done({ fade: 0.12, low: 100 });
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
  /** Light that runs along a wire: static first, then a glimmer. In the scale of the music box. */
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
      [1567.98, 2349.32, 3135.96, 4698.63].forEach((hz, i) =>
        T.ring(0.035 + i * 0.034 * r.range(0.8, 1.2), hz * r.range(0.998, 1.002), 0.55 - 0.08 * i, 0.085, { soft: 1e-4 }),
      );
      T.done({ fade: 0.3 });
    },
  },
};
