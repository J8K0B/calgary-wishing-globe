import { TAU, hill, path } from './dsp.js';

// Voices. Every animal here is a pair of folds that open and close, and a mouth that moves while they do; every take rolls its
// own pitch, length, vowel and trembling, and is thrown away after one use, so no two calls are alike.

/** What a sheep may mean: how often, seconds, and the line of its voice. */
const MOODS = [
  [4, [0.82, 0.95], [0, 0.93], [0.24, 1.05], [0.62, 1], [1, 0.8]], //                                 here I am
  [2, [0.62, 0.76], [0, 0.82], [0.35, 0.97], [0.75, 1.12], [1, 1.05]], //                             where are you?
  [2, [0.9, 0.98], [0, 1], [0.1, 1.17], [0.42, 1.04], [1, 0.66]], //                                  nobody ever listens to me
  [1, [0.8, 0.92], [0, 0.94], [0.32, 1.03], [0.336, 1.42], [0.42, 1.36], [0.436, 1.02], [1, 0.82]], //  and the voice breaks
];

export default {
  /** A sheep of about 24 cm from larynx to lips: resonances near 700, 1550, 2500, 3500 Hz with the mouth open, 270 and 950 while it is
   *  still an m. The bleat trembles eight times a second, in loudness more than in pitch; the jaw one sees does the same (creatures/sheep/body.js). */
  'sheep.bleat': {
    seconds: 1.05,
    make(T) {
      const { r } = T,
        [, long, ...line] = r.pick(MOODS.flatMap((m) => Array(m[0]).fill(m))),
        F = 214 * r.range(0.87, 1.13),
        L = r.range(...long),
        shake = r.range(7.8, 8.8),
        deep = r.range(0.44, 0.76),
        wob = r.range(0.03, 0.075),
        ph = r.range(-0.4, 0.4),
        m = r.range(0.05, 0.24),
        e = r.range(0.9, 1.13),
        f0 = path(...line.map(([x, y]) => [x, y * r.range(0.96, 1.04)]));
      const open = (u) => hill(u, m * 1.6, 0.42) ** 0.7,
        beat = (t) => {
          const p = (t * shake + ph) % 1;
          return p < 0.38 ? 0.5 - 0.5 * Math.cos((Math.PI * p) / 0.38) : 0.5 + 0.5 * Math.cos((Math.PI * (p - 0.38)) / 0.62);
        },
        on = (u) => Math.min(1, u / 0.2);
      T.voice(0.005, L, {
        f0: (u, t) => F * f0(u) * (1 + wob * on(u) * (2 * beat(t) - 1)),
        a: (u, t) => Math.min(1, u / 0.05) * Math.min(1, (1 - u) / 0.16) * (0.5 + 0.5 * open(u)) * (1 - deep * on(u) * (1 - beat(t))),
        breath: (u) => 0.1 + 0.16 * u,
        rough: (u) => 0.13 + 0.3 * Math.max(0, u - 0.62),
        open: 0.42,
        dark: (u) => 2600 + 8400 * open(u),
        mouth: (u, t) => {
          const o = open(u) * (0.9 + 0.1 * beat(t));
          return [
            [265 + 450 * o, 110 + 110 * o],
            [(940 + 640 * o) * e, 115],
            [2330 + 190 * o, 140],
            [3480, 200],
          ];
        },
      });
      T.sift('hp', 300, 0.6).done({ fade: 0.08, low: 90 }); // a head that small does not send out its lowest note
    },
  },
  'sheep.low': {
    // not worth opening the mouth for
    seconds: 1.05,
    make(T) {
      const { r } = T,
        F = 121 * r.range(0.93, 1.08),
        shake = r.range(6.2, 7.2),
        f0 = path([0, 0.96], [0.2, 1.06], [1, 0.8]);
      T.voice(0.005, r.range(0.88, 0.98), {
        f0: (u, t) => F * f0(u) * (1 + 0.035 * Math.sin(TAU * shake * t)),
        a: (u, t) => hill(u, 0.12, 0.34) * (0.72 + 0.28 * Math.sin(TAU * shake * t + 0.6)),
        breath: 0.14,
        rough: 0.28,
        open: 0.5,
        dark: 3200,
        mouth: (u) => {
          const o = hill(u, 0.45, 0.5);
          return [
            [285 + 170 * o, 120],
            [900 + 210 * o, 170],
            [2200, 260],
          ];
        },
      });
      T.sift('hp', 170, 0.6).done({ fade: 0.1, low: 60 });
    },
  },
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
  'fox.yip': {
    // twice, high and a little hoarse, the second one higher
    seconds: 0.78,
    make(T) {
      const { r } = T,
        F = r.range(1010, 1160);
      let t = 0.005;
      for (let i = 0; i < 2; i++) {
        const L = r.range(0.125, 0.165) * (i ? 0.88 : 1),
          k = F * (i ? r.range(1.06, 1.13) : 1),
          f0 = path([0, 0.55], [0.26, 1], [0.5, 0.97], [1, 0.56]);
        T.voice(t, L, {
          f0: (u) => k * f0(u),
          a: (u) => (i ? 0.85 : 1) * hill(u, 0.14, 0.55),
          breath: 0.2,
          rough: 0.2,
          open: 0.5,
          dark: 7000,
          mouth: (u) => {
            const o = hill(u, 0.35, 0.6);
            return [
              [760 + 520 * o, 200],
              [1850 + 420 * o, 260],
              [3300, 340],
              [4700, 420],
            ];
          },
        });
        t += L + r.range(0.13, 0.19);
      }
      T.done({ fade: 0.1, low: 200 });
    },
  },
  /** Tobi (鳶), the black kite over every Japanese harbour: pii, hyororororo. One long whistle, then it tumbles down in little loops. */
  'hawk.cry': {
    seconds: 2.9,
    make(T) {
      const { r } = T,
        k = r.range(0.95, 1.05),
        hold = r.range(0.62, 0.82),
        w = r.range(8.6, 10.2),
        n = r.int(5, 8),
        end = hold + 0.12 + n / w,
        lead = path([0, 2250], [0.07, 3120], [0.2, 3180], [hold, 2930]),
        drop = path([0, 2860], [1, 2280]);
      const loop = (t) => {
        const p = ((t - hold - 0.12) * w) % 1;
        return p < 0.3 ? p / 0.3 : 1 - (p - 0.3) / 0.7;
      };
      T.whistle(0.005, end, {
        f: (u, t) =>
          k *
          (t < hold
            ? lead(t) + 26 * Math.sin(TAU * 6 * t) * Math.min(1, t * 2)
            : t < hold + 0.12
              ? 2930 - 620 * Math.sin((Math.PI * (t - hold)) / 0.24)
              : drop((t - hold - 0.12) / (end - hold - 0.12)) - 270 + 560 * loop(t)),
        a: (u, t) =>
          Math.min(1, t / 0.03) *
          (t < hold
            ? 0.8 + 0.2 * hill(t / hold, 0.6)
            : (0.42 + 0.58 * loop(Math.max(t, hold + 0.12))) * (1 - 0.62 * ((t - hold) / (end - hold))) * Math.min(1, (end - t) / 0.05)),
        rasp: (u, t) => 0.05 + 0.5 * Math.max(0, 1 - t / 0.11) + 0.08 * u,
        h2: 0.09,
        h3: 0.035,
        breath: 0.05,
      });
      T.done({ fade: 0.15, low: 400 });
    },
  },
  /** Kamaitachi ride a whirlwind, three of them: one trips you, one cuts, one puts ointment on it. Three small cries going round your head. */
  kiai: {
    seconds: 2.3,
    stereo: true,
    make(T) {
      const { r } = T;
      for (const s of [-1, 1])
        T.hiss(0, 2.2, {
          f: (u, t) => 720 + 900 * hill(u, 0.5) * (1 + 0.35 * Math.sin(TAU * 2.1 * t + s)),
          q: 2.4,
          a: (u, t) => 0.13 * hill(u, 0.35, 0.6) * (0.5 + 0.5 * s * Math.sin(TAU * 2.1 * t)),
          pan: s,
        });
      [
        [0.16, 1, -0.75],
        [0.56, 1.19, 0.75],
        [0.93, 1.5, 0],
      ].forEach(([t, k, pan], i) => {
        const F = 830 * k * r.range(0.97, 1.03),
          L = r.range(0.26, 0.34) + (i === 2 ? 0.12 : 0),
          f0 = path([0, 0.66], [0.45, 1.12], [0.7, 1.18], [1, i === 2 ? 1.02 : 0.8]);
        T.voice(t, L, {
          f0: (u) => F * f0(u),
          a: (u) => 0.62 * hill(u, 0.22, 0.5),
          breath: 0.34,
          rough: 0.12,
          open: 0.66,
          dark: 5200,
          pan,
          mouth: (u) => [
            [480 + 260 * hill(u, 0.6), 160],
            [1700 + 900 * u, 240],
            [3300, 340],
          ],
        });
      });
      T.done({ fade: 0.4, low: 160 });
    },
  },
  /** Something very long turns over in the deep water: a rumble that is almost a voice, and over it a tone like a finger on wet glass. */
  dragon: {
    seconds: 8.5,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        F = r.range(38, 43),
        g = path([0, 0.86], [0.35, 1.12], [0.7, 0.96], [1, 0.74]);
      T.voice(0.05, 7.6, {
        f0: (u, t) => F * g(u) * (1 + 0.05 * Math.sin(TAU * 0.63 * t)),
        a: (u, t) => 0.9 * hill(u, 0.4, 0.55) * (0.75 + 0.25 * Math.sin(TAU * 1.7 * t)),
        breath: 0.55,
        rough: 0.55,
        open: 0.7,
        dark: 700,
        mouth: (u) => {
          const o = hill(u, 0.45);
          return [
            [165 + 95 * o, 70],
            [395 + 190 * o, 110],
            [880 + 160 * o, 190],
          ];
        },
      });
      for (const s of [-1, 1])
        T.hiss(0, 8.2, {
          type: 'lp',
          f: (u) => 85 + 60 * hill(u, 0.45),
          q: 1.4,
          a: (u, t) => 0.42 * hill(u, 0.4) * (0.8 + 0.2 * Math.sin(t * 2.3 + s)),
          pan: s,
        });
      for (const [hz, a, pan, w] of [
        [587.33, 1, -0.35, 4.1],
        [880, 0.62, 0.4, 4.7],
        [1174.66, 0.3, 0, 5.3],
      ])
        T.whistle(1.1, 6.6, {
          f: (u, t) => hz * (0.985 + 0.015 * hill(u, 0.35, 0.3)) * (1 + 0.0022 * Math.sin(TAU * w * t)),
          a: (u, t) => 0.05 * a * hill(u, 0.45, 0.5) * (1 + 0.25 * Math.sin(TAU * w * t)),
          h2: 0,
          h3: 0,
          breath: 0.03,
          pan,
        });
      T.done({ fade: 1.2, rise: 0.05, low: 30 });
    },
  },
  /** Something in the farmhouse yard, for whoever needs it: an owl, whose name sounds like "no hardship". Hoo, hoo-hoo, hoo. */
  'owl.hoot': {
    seconds: 2.4,
    make(T) {
      const { r } = T,
        F = r.range(395, 425);
      for (const [t, L, a, k] of [
        [0.01, 0.34, 0.9, 1],
        [0.78, 0.17, 0.7, 1.02],
        [1.02, 0.19, 0.8, 1.02],
        [1.36, 0.55, 1, 0.98],
      ])
        T.whistle(t, L, {
          f: (u) => F * k * (0.93 + 0.07 * hill(u, 0.3, 0.6)),
          a: (u) => a * hill(u, 0.22, 0.5),
          h2: 0.05,
          h3: 0.03,
          rasp: 0.03,
          breath: 0.06,
        });
      T.done({ fade: 0.2, low: 150 });
    },
  },
};
