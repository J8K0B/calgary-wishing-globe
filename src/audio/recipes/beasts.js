import { TAU, hill, path } from './dsp.js';

// Voices. Every animal here is a pair of folds that open and close, and a mouth that moves while they do; every take rolls its
// own pitch, length, vowel and trembling, and is thrown away after one use, so no two calls are alike.

/** A dog's bark and a coyote's yip are the same gesture: the voice jumps up, the jaw opens after it, and both fall back. */
function yip(T, t, L, F, { a = 1, top = 1, fall = 0.56, pan = 0, breath = 0.18, rough = 0.2, jaw = 1, dark = 7000 } = {}) {
  const f0 = path([0, 0.55], [0.26, top], [0.5, 0.97 * top], [1, fall]);
  T.voice(t, L, {
    f0: (u) => F * f0(u),
    a: (u) => a * hill(u, 0.14, 0.55),
    breath,
    rough,
    open: 0.5,
    dark,
    pan,
    mouth: (u) => {
      const o = hill(u, 0.35, 0.6) * jaw;
      return [
        [Math.max(620 + 520 * o, F * f0(u) * 1.02), 190],
        [1650 + 420 * o, 250],
        [3000, 340],
        [4300, 420],
      ];
    },
  });
}

export default {
  /** A nicker: lips closed, the breath let out in flutters, falling. Sometimes the nostrils have the last word. */
  'horse.nicker': {
    seconds: 1.95,
    make(T) {
      const { r } = T,
        F = r.range(225, 268),
        L = r.range(1.15, 1.4),
        w = r.range(10.5, 12.5),
        f0 = path([0, 0.86], [0.12, 1.08], [0.5, 0.72], [1, 0.43]);
      let q = 0,
        last = 0;
      const beat = (t) => {
        const p = (w * t * (1 - (0.13 * t) / L)) % 1;
        return p < 0.3 ? 0.5 - 0.5 * Math.cos((Math.PI * p) / 0.3) : 0.5 + 0.5 * Math.cos((Math.PI * (p - 0.3)) / 0.7);
      };
      T.voice(0.005, L, {
        f0: (u, t) => F * f0(u) * (0.9 + 0.16 * beat(t)),
        a: (u, t) => hill(u, 0.08, 0.5) * (0.06 + 0.94 * beat(t) ** 1.3),
        breath: (u) => 0.22 + 0.3 * u,
        rough: 0.42,
        open: 0.62,
        dark: (u) => 2600 - 1300 * u,
        mouth: (u, t) => [
          [430 + 120 * beat(t), 120],
          [1120 - 160 * u, 170],
          [2050, 240],
          [3000, 320],
        ],
      });
      if (r() < 0.55) {
        q = L + r.range(0.02, 0.08);
        last = r.range(0.3, 0.42);
        T.hiss(q, last, {
          type: 'lp',
          f: (u) => 1500 - 700 * u,
          q: 0.9,
          a: (u, t) => 0.2 * hill(u, 0.12, 0.8) * (0.35 + 0.65 * Math.max(0, Math.sin(TAU * (27 - 9 * u) * t))),
        });
      }
      T.done({ fade: 0.12, low: 60 });
    },
  },
  /** Nine hundred kilograms breathe out through the nose, and there is a little voice in it. */
  'bull.snort': {
    seconds: 1.15,
    make(T) {
      const { r } = T,
        L = r.range(0.62, 0.8),
        w = r.range(24, 31);
      T.hiss(0, L, {
        f: (u) => 760 - 330 * u,
        q: 0.8,
        a: (u, t) => 0.9 * hill(u, 0.1, 0.72) * (0.42 + 0.58 * Math.max(0, Math.sin(TAU * w * (1 - 0.35 * u) * t)) ** 1.4),
      });
      T.hiss(0, L, { f: (u) => 2300 - 900 * u, q: 0.8, a: (u) => 0.17 * hill(u, 0.08, 0.7) });
      T.voice(0.02, L * 0.9, {
        f0: (u) => 88 - 30 * u,
        a: (u) => 0.3 * hill(u, 0.16, 0.6),
        breath: 0.5,
        rough: 0.7,
        open: 0.6,
        dark: 900,
        mouth: () => [
          [240, 90],
          [610, 140],
          [1400, 240],
        ],
      });
      T.hiss(0.02, L + 0.2, { type: 'lp', f: 190, q: 0.9, a: (u) => 0.5 * hill(u, 0.1, 0.8) });
      T.done({ fade: 0.25, rise: 0.004, low: 40 });
    },
  },

  /** One of them, and it sounds like five: short yaps that follow each other faster, and a small howl that breaks. */
  'coyote.yip': {
    seconds: 1.7,
    make(T) {
      const { r } = T,
        n = r.int(4, 6),
        F = r.range(860, 1010);
      let t = 0.005,
        gap = r.range(0.17, 0.2);
      for (let i = 0; i < n; i++) {
        const L = r.range(0.085, 0.12);
        yip(T, t, L, F * (1 + 0.05 * i) * r.range(0.95, 1.06), { a: 0.7 + (0.3 * i) / n, rough: 0.25 });
        t += gap;
        gap *= 0.93;
      }
      const L = r.range(0.42, 0.58),
        k = F * r.range(1.15, 1.3),
        w = r.range(9, 12),
        f0 = path([0, 0.6], [0.16, 1], [0.5, 1.06], [1, 0.62]);
      T.voice(t, L, {
        f0: (u, s) => k * f0(u) * (1 + 0.045 * u * Math.sin(TAU * w * s)),
        a: (u, s) => 0.95 * hill(u, 0.12, 0.5) * (1 - 0.3 * u * (0.5 + 0.5 * Math.sin(TAU * w * s))),
        breath: 0.14,
        rough: 0.12,
        open: 0.5,
        dark: 6500,
        mouth: (u) => [
          [Math.max(700 + 400 * hill(u, 0.4), k * f0(u) * 1.03), 170],
          [1750, 240],
          [3000, 320],
        ],
      });
      T.done({ fade: 0.15, low: 250 });
    },
  },
  /** Head back: the voice climbs in one breath, holds, leans over a break in the middle, and comes down like a sledge. */
  'coyote.howl': {
    seconds: 3.7,
    make(T) {
      const { r } = T,
        F = r.range(720, 830),
        L = r.range(2.9, 3.3),
        breakAt = r.range(0.42, 0.56),
        up = r.range(1.1, 1.22),
        w = r.range(5, 6.4),
        f0 = path(
          [0, 0.5],
          [0.09, 0.86],
          [0.24, 1],
          [breakAt - 0.012, 1.02],
          [breakAt, up],
          [breakAt + 0.2, up * 0.99],
          [0.86, 0.84],
          [1, 0.52],
        );
      T.voice(0.01, L, {
        f0: (u, t) => F * f0(u) * (1 + 0.013 * hill(u, 0.5) * Math.sin(TAU * w * t)),
        a: (u) => hill(u, 0.12, 0.4) * (Math.abs(u - breakAt) < 0.012 ? 0.55 : 1),
        breath: (u) => 0.07 + 0.12 * u,
        rough: 0.04,
        open: 0.55,
        dark: 4200,
        mouth: (u) => {
          const hz = F * f0(u);
          return [
            [Math.max(430 + 330 * hill(u, 0.3, 0.6), hz * 1.04), 150],
            [1250 + 300 * hill(u, 0.4), 210],
            [2700, 300],
          ];
        },
      });
      T.hall({ t60: 1.6, wet: 0.16, dark: 1500, late: 0.09, size: 90 });
      T.done({ fade: 0.3, low: 200 });
    },
  },
  /** Scolding. Wock, wock, wock-wock: hardly any tone in it, seven a second, and every one of them is meant. */
  magpie: {
    seconds: 1.75,
    make(T) {
      const { r } = T,
        n = r.int(6, 10),
        F = r.range(1180, 1420);
      let t = 0.005,
        gap = r.range(0.13, 0.155);
      for (let i = 0; i < n && t < 1.6; i++) {
        const L = r.range(0.062, 0.085),
          k = F * r.range(0.94, 1.07);
        T.voice(t, L, {
          f0: (u) => k * (0.8 + 0.28 * hill(u, 0.3, 0.7)),
          a: (u) => hill(u, 0.16, 0.6) * r.range(0.92, 1),
          breath: 0.75,
          rough: 0.95,
          open: 0.4,
          dark: 9000,
          mouth: (u) => [
            [1900 + 500 * hill(u, 0.4), 420],
            [3300, 520],
            [4700, 700],
          ],
        });
        T.hiss(t, L, { f: 3000, q: 1.1, a: (u) => 0.3 * hill(u, 0.1, 0.7) });
        t += r() < 0.18 ? gap * 1.9 : gap * r.range(0.92, 1.08);
      }
      T.sift('lp', 4800, 0.8).done({ fade: 0.08, low: 400 });
    },
  },
  /** The red-tailed hawk, which every film borrows for its eagles: one hoarse scream that slides down for two seconds. Keeee-errr. */
  'hawk.cry': {
    seconds: 2.7,
    make(T) {
      const { r } = T,
        k = r.range(0.95, 1.05),
        L = r.range(1.75, 2.15),
        line = path([0, 2050], [0.05, 3150], [0.16, 3320], [0.5, 2920], [0.86, 2320], [1, 1950]);
      T.whistle(0.005, L, {
        f: (u, t) => k * line(u) * (1 + 0.006 * Math.sin(TAU * 27 * t)),
        a: (u) => Math.min(1, u / 0.03) * (0.75 + 0.25 * hill(u, 0.3)) * Math.min(1, (1 - u) / 0.22),
        rasp: (u) => 0.75 - 0.25 * u,
        h2: 0.3,
        h3: 0.12,
        breath: 0.14,
      });
      T.hiss(0.005, L, { f: (u) => k * line(u) * 1.02, q: 4, a: (u) => 0.4 * hill(u, 0.06, 0.4) });
      T.hall({ t60: 1.4, wet: 0.14, dark: 2600, late: 0.12, size: 110 });
      T.done({ fade: 0.3, low: 500 });
    },
  },
  /** The great horned owl, the bird of Alberta: hoo, hoo-hoo, hoooo. Deep, soft, and heard across half the valley. */
  'owl.hoot': {
    seconds: 2.4,
    make(T) {
      const { r } = T,
        F = r.range(305, 345);
      for (const [t, L, a, k] of [
        [0.01, 0.34, 0.9, 1],
        [0.78, 0.17, 0.7, 1.02],
        [1.02, 0.19, 0.8, 1.02],
        [1.36, 0.55, 1, 0.98],
      ])
        T.whistle(t, L, {
          f: (u) => F * k * (0.93 + 0.07 * hill(u, 0.3, 0.6)),
          a: (u) => a * hill(u, 0.22, 0.5),
          h2: 0.07,
          h3: 0.035,
          rasp: 0.03,
          breath: 0.06,
        });
      T.done({ fade: 0.2, low: 150 });
    },
  },

  /** A very good dog of forty kilograms. Woof, and because nobody has thrown anything yet: woof. */
  'hound.bark': {
    seconds: 1,
    make(T) {
      const { r } = T,
        F = r.range(330, 385);
      let t = 0.005;
      for (let i = 0; i < 2; i++) {
        const L = r.range(0.15, 0.19),
          k = F * (i ? r.range(1.02, 1.1) : 1),
          f0 = path([0, 0.6], [0.24, 1.12], [0.5, 1], [1, 0.42]);
        T.voice(t, L, {
          f0: (u) => k * f0(u),
          a: (u) => (i ? 1 : 0.85) * hill(u, 0.1, 0.6),
          breath: 0.3,
          rough: 0.55,
          open: 0.45,
          dark: 5200,
          mouth: (u) => {
            const o = hill(u, 0.35, 0.6);
            return [
              [430 + 330 * o, 150],
              [1080 + 260 * o, 200],
              [2350, 300],
              [3300, 380],
            ];
          },
        });
        T.modes(t, [[96, 0.06, 0.6], [171, 0.05, 0.4]], 0.5, { soft: 0.004 }); // prettier-ignore
        t += L + r.range(0.19, 0.27);
      }
      T.done({ fade: 0.12, low: 80 });
    },
  },
  /** Ha-ha-ha-ha, with the tongue out: in and out four times a second. */
  'hound.pant': {
    seconds: 1.9,
    make(T) {
      const { r } = T,
        n = 7,
        w = r.range(0.225, 0.25);
      for (let i = 0; i < n; i++)
        for (const [d, f, a, L] of [
          [0, 1, 1, 0.5],
          [0.52, 1.36, 0.55, 0.42],
        ]) {
          const t = 0.01 + (i + d) * w,
            k = r.range(0.94, 1.06),
            lv = a * hill((i + 0.8) / (n + 0.6), 0.2, 0.3);
          T.hiss(t, w * L, { f: (u) => 900 * f * k * (1 + 0.15 * hill(u, 0.4)), q: 2, a: (u) => 0.6 * lv * hill(u, 0.35, 0.6) });
          T.hiss(t, w * L, { f: 2300 * f * k, q: 1.4, a: (u) => 0.3 * lv * hill(u, 0.35, 0.6) });
        }
      T.done({ fade: 0.1, low: 200 });
    },
  },
  /** A hind foot on the ground, twice: somebody has been seen. */
  'rabbit.thump': {
    seconds: 0.62,
    make(T) {
      const { r } = T;
      for (const [t, a] of [
        [0, 1],
        [r.range(0.17, 0.22), 0.8],
      ]) {
        T.modes(t, [[92, 0.09, 1], [149, 0.07, 0.9], [287, 0.045, 0.6], [520, 0.028, 0.4]], a, { soft: 0.0018, bend: 0.12 }); // prettier-ignore
        T.hiss(t, 0.07, { type: 'lp', f: 900, a: (u) => 0.4 * a * (1 - u) ** 2 });
        T.scatter(t + 0.01, t + 0.11, 700, (q) => T.ring(q, r.range(1200, 5200), 0.004, 0.09 * a * r() ** 2, { ph: r() * TAU }));
      }
      T.done({ fade: 0.12 });
    },
  },
  /** Something very large turns over in its sleep and breathes: in for as long as one can hold one's own breath, and out. */
  rumble: {
    seconds: 7.6,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        F = r.range(33, 38);
      for (const [t, L, k, a] of [
        [0.05, 2.7, 1, 0.55],
        [3.1, 4, 0.86, 1],
      ]) {
        T.voice(t, L, {
          f0: (u, s) => F * k * (1 + 0.14 * hill(u, 0.4) + 0.05 * Math.sin(TAU * 0.9 * s)),
          a: (u, s) => a * hill(u, 0.4, 0.55) * (0.75 + 0.25 * Math.sin(TAU * 3.1 * s)),
          breath: 0.6,
          rough: 0.6,
          open: 0.7,
          dark: 620,
          mouth: (u) => {
            const o = hill(u, 0.45);
            return [
              [130 + 90 * o, 60],
              [330 + 150 * o, 100],
              [760 + 160 * o, 180],
            ];
          },
        });
        for (const pan of [-1, 1])
          T.hiss(t, L, { f: (u) => (k === 1 ? 420 : 300) + 170 * hill(u, 0.4), q: 0.8, a: (u) => 0.16 * a * hill(u, 0.42, 0.55), pan });
      }
      T.warm(1.3).done({ fade: 0.8, rise: 0.05, low: 26 });
    },
  },
};
