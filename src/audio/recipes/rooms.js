import { hill, sift } from './dsp.js';

// Impulse responses: what a place does to a single click. Snow a hand deep swallows everything above a few hundred hertz at the first
// touch, so outdoors there is almost nothing: a few early returns from walls and trunks, a breath of diffuse sound, gone within
// three quarters of a second. Only what is loud and low gets as far as the mountains, and it comes back late, dark and broad.
/** As loud after as before, for what lies between 200 and 2000 Hz: an echo made of low notes would otherwise be a wall for a bell and nothing for a bead. */
function even(T) {
  const power = (x) => {
      sift(x, T.rate, 'bp', 640, 0.35);
      let e = 0;
      for (const v of x) e += v * v;
      return e;
    },
    one = new Float32Array(T.n);
  one[0] = 1;
  const k = Math.sqrt(power(one) / (T.channels.reduce((e, x) => e + power(x.slice()), 0) / T.channels.length));
  return T.each((x) => {
    for (let i = 0; i < x.length; i++) x[i] *= k;
  });
}
/** Diffuse sound that dies away, high notes first: bands of noise, each with its own decay. */
function wash(T, at, seconds, bands, rise = 0.02) {
  for (const pan of [-1, 1])
    for (const [f, t60, a, q = 0.9] of bands)
      T.hiss(at, seconds, {
        f,
        q,
        a: (u, t) => a * Math.min(1, t / rise) * 10 ** ((-3 * t) / t60) * (u > 0.85 ? (1 - u) / 0.15 : 1),
        pan,
      });
}
export default {
  '~ir.snow': {
    seconds: 0.95,
    stereo: true,
    make(T) {
      const { r } = T;
      for (let i = 0; i < 14; i++) {
        const t = 0.007 + 0.09 * (i / 14) ** 1.4 * r.range(0.8, 1.2);
        T.ring(t, r.range(500, 2400), 0.004, 0.75 * (1 - i / 17) * r.sign(), { ph: Math.PI / 2, pan: r.range(-0.9, 0.9), soft: 1e-4 });
      }
      wash(T, 0.012, 0.9, [
        [180, 0.75, 0.5],
        [420, 0.7, 0.55],
        [900, 0.55, 0.45],
        [1900, 0.36, 0.3],
        [4000, 0.2, 0.16],
      ]);
      even(T);
    },
  },
  '~ir.hall': {
    // under the roof of the Dome: concrete, ice and nineteen thousand seats. The far stands answer after a tenth of a second, and the bowl keeps it for two and a half
    seconds: 2.7,
    stereo: true,
    make(T) {
      const { r } = T;
      for (let i = 0; i < 18; i++) {
        const t = 0.014 + 0.17 * (i / 18) ** 1.25 * r.range(0.86, 1.14);
        T.ring(t, r.range(600, 3000), 0.004, 0.85 * (1 - i / 24) * r.sign(), { ph: Math.PI / 2, pan: r.range(-0.95, 0.95), soft: 1e-4 });
      }
      wash(
        T,
        0.03,
        2.6,
        [
          [170, 2.9, 0.42],
          [420, 2.7, 0.5],
          [950, 2.3, 0.46],
          [2100, 1.7, 0.36],
          [4600, 0.95, 0.24],
        ],
        0.05,
      );
      even(T);
    },
  },
  '~ir.valley': {
    // the foothills, the front ranges and what lies behind them
    seconds: 6.5,
    stereo: true,
    make(T) {
      wash(
        T,
        0.04,
        6.4,
        [
          [130, 6.6, 0.8],
          [290, 6, 0.9],
          [620, 4.6, 0.62],
          [1250, 2.8, 0.26],
          [2400, 1.5, 0.07],
        ],
        0.3,
      );
      // each range sends the sound back once, blurred by its own depth
      [
        [0.47, -0.6, 0.85],
        [0.82, 0.7, 0.65],
        [1.35, -0.2, 0.5],
        [2.23, 0.45, 0.36],
      ].forEach(([t, pan, a], i) => {
        const wide = 0.5 + 0.2 * i;
        for (const [f, k] of [
          [230, 1],
          [480, 0.7],
          [900, 0.3],
        ])
          T.hiss(t - 0.1, wide * 1.6, {
            f: f * (1 - 0.1 * i),
            q: 1.1,
            a: (u) => a * k * 0.75 * hill(u, 0.2, 0.8),
            then: ['lp', 1800 - 260 * i],
            pan,
          });
      });
      even(T);
    },
  },
  '~ir.room': {
    // where the globe stands: books, a curtain, a wooden desk
    seconds: 0.6,
    stereo: true,
    make(T) {
      const { r } = T;
      for (let i = 0; i < 10; i++)
        T.ring(0.004 + 0.05 * r(), r.range(400, 3200), 0.003, 0.7 * r.sign() * (1 - i / 14), {
          ph: Math.PI / 2,
          pan: r.range(-0.9, 0.9),
          soft: 1e-4,
        });
      wash(
        T,
        0.008,
        0.55,
        [
          [160, 0.5, 0.35],
          [450, 0.45, 0.45],
          [1100, 0.4, 0.4],
          [2600, 0.3, 0.25],
          [5600, 0.2, 0.1],
        ],
        0.012,
      );
      even(T);
    },
  },
};
