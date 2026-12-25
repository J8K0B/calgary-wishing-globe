import { rng } from '../../core/random.js';
import { TAU, dB, hill } from './dsp.js';

// Brass, steel and glass.

// The little bell over the door of a shop: spun brass, thin, high, soon over. It is also played as an instrument here and there,
// so its first partial is clear: G6, the key of the music box.
const BRASS = [
  // ratio, seconds to fall by 60 dB, level in dB, split of the pair in Hz: no bell is perfectly round, and that is why it shimmers
  [0.507, 0.9, -15, 1.3],
  [1, 1.5, 0, 2.6],
  [2.31, 0.8, -3, 5.2],
  [3.02, 0.52, -10, 6],
  [4.12, 0.44, -6, 9],
  [5.38, 0.28, -10, 12],
  [6.7, 0.17, -13, 0],
  [8.35, 0.1, -17, 0],
];
const G6 = 1567.98;
function brass(T, at, a, k = 1, soft = 7e-5) {
  const { r } = T;
  for (const [q, t60, lv, split] of BRASS) {
    const lean = r.range(0.3, 0.7),
      hz = G6 * k * q,
      lift = a * dB(lv + r.range(-2, 2));
    T.ring(at, hz - split / 2, t60, lift * lean, { soft });
    if (split) T.ring(at, hz + split / 2, t60 * 0.9, lift * (1 - lean), { soft });
  }
  T.hiss(at, 0.006, { f: 7000, q: 0.7, a: (u) => a * 0.12 * (1 - u) });
}
// Sleigh bells: hollow balls of brass with a slit below and a pellet of steel inside, riveted to a strap. They are not tuned, they are only many.
const SLEIGH = (() => {
  const r = rng('sleigh bells');
  return Array.from({ length: 12 }, () => {
    const hz = r.range(1750, 3900);
    return [
      [hz, 0.2, 1],
      [hz * r.range(1.42, 1.56), 0.14, 0.7],
      [hz * r.range(2.05, 2.3), 0.09, 0.4],
      [hz * r.range(2.8, 3.1), 0.05, 0.2],
    ];
  });
})();
/** Struck glass or a thin bowl: 1, 2.76, 5.40, 8.93, the modes of a free rim. */
function bowl(T, at, hz, t60, a, { soft = 0.0004, pan = 0, shimmer = 1.2, bright = 1 } = {}) {
  const lean = 0.35 + 0.3 * T.r();
  T.ring(at, hz - shimmer / 2, t60, a * lean, { soft, pan });
  T.ring(at, hz + shimmer / 2, t60 * 0.95, a * (1 - lean), { soft, pan });
  T.ring(at, hz * 2.756, t60 * 0.42, a * 0.3 * bright, { soft, pan });
  T.ring(at, hz * 5.404, t60 * 0.18, a * 0.13 * bright, { soft, pan });
  T.ring(at, hz * 8.933, t60 * 0.07, a * 0.05 * bright, { soft, pan });
}

export default {
  /** The strap is shaken, three times and once for luck; every pellet arrives when it likes. */
  'bell.sleigh': {
    seconds: 1.5,
    make(T) {
      const { r } = T;
      let swing = 0;
      for (const push of [1, 0.85, 0.7, 0.4]) {
        for (const b of SLEIGH)
          for (let k = 0, t = swing + Math.abs(r.gauss()) * 0.022; k < 3; k++, t += r.range(0.018, 0.06)) {
            const a = push * 0.5 ** k * r.range(0.3, 1);
            b.forEach(([hz, t60, lv]) => T.ring(t, hz, t60, a * lv * r.range(0.5, 1.2), { soft: 3e-5 }));
          }
        swing += r.range(0.2, 0.25);
      }
      T.done({ fade: 0.3 });
    },
  },
  'bell.small': {
    seconds: 1.9,
    make(T) {
      // the clapper comes back once or twice
      const { r } = T;
      brass(T, 0, 1);
      let t = r.range(0.085, 0.15),
        a = r.range(0.4, 0.65);
      for (let i = 0; i < 2; i++) {
        brass(T, t, a, 1, 1e-4);
        t += r.range(0.12, 0.3);
        a *= r.range(0.35, 0.6);
      }
      T.done({ fade: 0.3 });
    },
  },
  /** Something opens or shines: four small bowls of glass, each touched once (D A D A, an open fifth, so it is at home in any key), and gold dust. */
  chime: {
    seconds: 3.6,
    stereo: true,
    make(T) {
      const { r } = T,
        notes = [587.33, 880, 1174.66, 1760];
      let t = 0.005;
      notes.forEach((hz, i) => {
        bowl(T, t, hz, 3.4 - i * 0.45, 0.5 + 0.12 * i, { pan: -0.45 + 0.3 * i, soft: 0.0007 });
        t += r.range(0.062, 0.088);
      });
      T.scatter(
        0.1,
        1.7,
        (u) => 26 * (1 - u) ** 1.6,
        (at) =>
          T.ring(
            at,
            3520 * 2 ** r.pick([0, 5 / 12, 7 / 12, 1, 17 / 12]) * r.range(0.997, 1.003),
            r.range(0.12, 0.4),
            r.range(0.006, 0.03),
            { pan: r.range(-0.8, 0.8) },
          ),
      );
      T.done({ fade: 0.8 });
    },
  },
  /** Gold runs into the cracks: the glass is rubbed until it sings, one tone after another, and at the end it rings, whole. */
  'glass.mend': {
    seconds: 6.6,
    stereo: true,
    make(T) {
      const { r } = T,
        tones = [
          [0, 440, 0],
          [0.7, 587.33, -0.5],
          [1.4, 880, 0.5],
          [2.15, 1174.66, -0.25],
          [2.8, 1760, 0.3],
        ];
      // a wet finger on a rim: the tone swells, and trembles as the finger goes round
      for (const [at, hz, pan] of tones)
        for (const [q, a, det] of [
          [1, 1, 0],
          [1.0021, 0.7, 1],
          [2.002, 0.13, 2],
          [2.76, 0.05, 3],
        ]) {
          const w = r.range(4.2, 5.6),
            ph = r() * TAU,
            end = 4.75 - at;
          T.whistle(at, end + 0.5, {
            f: (u, t) => hz * q * (1 + 0.0012 * Math.sin(TAU * w * t + ph)),
            a: (u, t) => (a * 0.16 * hill(u, 0.4, 0.45) * (1 + 0.16 * Math.sin(TAU * w * t + ph + det))) / (1 + hz / 1400),
            h2: 0,
            h3: 0,
            breath: q === 1 ? 0.012 : 0,
            pan,
          });
        }
      // grains of gold
      T.scatter(
        0.2,
        4.4,
        (u) => 9 + 34 * u,
        (at) => T.ring(at, r.range(3200, 9000), r.range(0.03, 0.12), r.range(0.002, 0.014), { pan: r.range(-0.9, 0.9) }),
      );
      [587.33, 880, 1174.66].forEach((hz, i) => bowl(T, 4.7 + i * 0.03, hz, 3, 0.3, { pan: 0.3 * (i - 1), soft: 0.0012 }));
      T.done({ fade: 1.2, rise: 0.02 });
    },
  },
  'glass.tap': {
    // a knuckle on a heavy ball of glass full of water: the water takes most of the ring away
    seconds: 0.6,
    make(T) {
      const { r } = T,
        k = r.range(0.98, 1.02);
      T.modes(
        0,
        [
          [1168, 0.2, 1],
          [1181, 0.19, 0.5],
          [1905, 0.13, 0.55],
          [2790, 0.1, 0.4],
          [3870, 0.07, 0.26],
          [5210, 0.045, 0.18],
          [7100, 0.025, 0.12],
        ],
        0.8,
        { rate: k, soft: 0.00028 },
      );
      T.modes(
        0,
        [
          [172, 0.07, 1.1],
          [318, 0.05, 0.7],
        ],
        0.9,
        { soft: 0.0016 },
      );
      T.bubble(r.range(0.05, 0.09), 5.5, 0.05);
      T.done({ fade: 0.1 });
    },
  },
  'glass.crack': {
    // the blow, the crack running round the ball in jumps, and the glass settling
    seconds: 2.2,
    stereo: true,
    make(T) {
      const { r } = T,
        shard = (at, a, pan) => {
          for (let i = 0; i < 5; i++) T.ring(at, r.range(1900, 9800), r.range(0.015, 0.09), a * r.range(0.3, 1), { pan, soft: 8e-5 });
          T.hiss(at, 0.012, { type: 'hp', f: 2600, a: (u) => a * 0.7 * (1 - u) ** 2, pan });
        };
      T.modes(
        0,
        [
          [1168, 0.3, 0.5],
          [1905, 0.2, 0.4],
          [2790, 0.16, 0.36],
          [148, 0.12, 0.9],
          [262, 0.09, 0.5],
        ],
        1,
        { soft: 0.0004 },
      );
      shard(0.001, 0.7, 0);
      let t = 0.02,
        gap = 0.016,
        a = 0.62;
      for (let i = 0; i < 26 && t < 1.25; i++) {
        shard(t, a * r.range(0.35, 1), Math.sin(i * 0.7) * 0.8);
        t += gap * r.range(0.5, 1.6);
        gap *= 1.11;
        a *= 0.9;
      }
      T.scatter(
        0.5,
        1.9,
        (u) => 15 * (1 - u),
        (at) => T.ring(at, r.range(3000, 8200), r.range(0.05, 0.2), r.range(0.04, 0.2), { pan: r.range(-0.8, 0.8) }),
      );
      T.done({ fade: 0.3 });
    },
  },
  /** A loonie, seven grams of bronze and nickel with a bird on it: flipped off the thumb, turning in the air, landing on a counter. */
  'coin.toss': {
    seconds: 0.95,
    make(T) {
      const { r } = T,
        spin = r.range(25, 31),
        k = r.range(0.98, 1.02);
      const x = new T.constructor(0.95, T.rate, false, r() * 1e9);
      x.modes(
        0,
        [
          [4920, 0.6, 1],
          [4954, 0.55, 0.6],
          [8280, 0.3, 0.5],
          [11900, 0.14, 0.24],
        ],
        0.5,
        { rate: k, soft: 4e-5 },
      );
      x.shape((u, t) => 0.45 + 0.55 * Math.abs(Math.cos(Math.PI * spin * t))); // seen edge on it is silent
      T.lay(x.L);
      T.modes(
        0,
        [
          [640, 0.02, 0.5],
          [1250, 0.014, 0.4],
        ],
        0.5,
        { soft: 0.0008 },
      );
      T.hiss(0.02, 0.7, {
        f: (u) => 2600 - 900 * u,
        q: 1.2,
        a: (u, t) => 0.018 * hill(u, 0.2, 0.7) * (0.5 + 0.5 * Math.cos(TAU * spin * t)),
      });
      T.done({ fade: 0.2 });
    },
  },
  'coin.land': {
    seconds: 0.5,
    make(T) {
      const { r } = T;
      coin(T, 0, 1);
      plank(T, 0, 0.26);
      if (r() < 0.6) {
        const t = r.range(0.035, 0.06);
        coin(T, t, 0.4);
        plank(T, t, 0.08);
      }
      T.done({ fade: 0.1 });
    },
  },
};
function coin(T, at, a, k = 1, damp = 1) {
  const { r } = T;
  T.modes(
    at,
    [
      [4920, 0.24, 1],
      [4954, 0.22, 0.5],
      [8280, 0.13, 0.62],
      [11900, 0.07, 0.3],
    ].map(([f, t, l]) => [f, t, l * r.range(0.6, 1.2)]),
    a * 0.6,
    { rate: k * r.range(0.985, 1.015), damp, soft: 3e-5 },
  );
}
function plank(T, at, a, k = 1) {
  T.modes(
    at,
    [
      [412, 0.05, 1],
      [905, 0.035, 0.7],
      [1630, 0.022, 0.4],
      [2500, 0.014, 0.25],
    ],
    a,
    { rate: k * T.r.range(0.95, 1.05), soft: 0.0003 },
  );
}
