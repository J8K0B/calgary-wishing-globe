import { TAU, hill, path } from './dsp.js';

// The Dome from the inside: a horn, a sheet of ice, and whatever stands on the floor tonight.

const G2 = 98; // everything with a tune in it is in G, like the music box: one may start while the other still rings
const at = (semi) => G2 * 2 ** (semi / 12); // semitones above it

/** Steel pipe, standing free: a bar held nowhere, 1 : 2.76 : 5.4 : 8.9 : 13.3. */
const bar = (hz, t60, levels) =>
  levels.map((a, i) => [hz * [1, 2.756, 5.404, 8.933, 13.34, 18.64][i], t60 * [1, 0.9, 0.7, 0.5, 0.32, 0.2][i], a]);

/** One key of a hockey organ: nine wheels turning in front of nine coils, drawn out as loud as the player likes, and a cabinet in which the horn goes round. */
const DRAWN = [
  [0.5, 0.55],
  [1, 1],
  [1.4983, 0.5],
  [2, 0.62],
  [2.9966, 0.3],
  [4, 0.22],
  [5.0397, 0.07],
  [6, 0.09],
];
function key(T, t, seconds, semi, a = 1) {
  for (const [q, lv] of DRAWN)
    T.whistle(t, seconds, {
      f: (u, s) => at(semi) * q * (1 + 0.0022 * Math.sin(TAU * 6.7 * (t + s))),
      a: (u, s) =>
        0.2 * a * lv * Math.min(1, s / 0.004) * Math.min(1, ((1 - u) * seconds) / 0.012) * (1 + 0.14 * Math.sin(TAU * 6.7 * (t + s) + 1.2)),
      h2: 0.02,
      h3: 0.01,
      breath: 0,
    });
  T.hiss(t, 0.006, { f: 3000, q: 0.6, a: (u) => 0.05 * a * (1 - u) });
}

/** A steel string with a wooden box behind it, picked or strummed. */
function strum(T, t, notes, { a = 1, up = false, gap = 0.011, long = 2.2, soft = 0.42, where = 0.2 } = {}) {
  const { r } = T,
    list = up ? [...notes].reverse() : notes;
  list.forEach((s, i) => {
    const hz = at(s) * 2 ** (r.range(-2, 2) / 1200);
    T.string(t + i * gap * r.range(0.8, 1.2), hz, (long * 120) / (120 + hz * 0.25), a * r.range(0.8, 1.05) * (up && i > 3 ? 0.4 : 1), {
      where: where * r.range(0.9, 1.1),
      soft,
      slack: 0.002,
      pan: 0.12 * (i - 2.5),
    });
  });
  T.hiss(t, 0.012 + gap * notes.length, { f: 2600, q: 0.7, a: (u) => 0.035 * a * hill(u, 0.3) }); // the pick
}

/** Steel on ice: the blade ploughs a line, and the ice breaks off it in crumbs. */
function glide(T, t, seconds, a, { f = 2900, q = 0.9, pan = 0, up = 0.25, chatter = 0 } = {}) {
  const { r } = T,
    w = r.range(31, 47);
  T.hiss(t, seconds, {
    f: (u) => f * (0.8 + 0.45 * hill(u, up)),
    q,
    a: (u, s) => a * hill(u, up) ** 1.2 * (1 - chatter + chatter * (0.5 + 0.5 * Math.sin(TAU * w * s) * Math.sin(TAU * 0.31 * w * s + 1))),
    pan,
  });
  T.hiss(t, seconds, { f: f * 0.32, q: 0.8, a: (u) => 0.4 * a * hill(u, up) ** 1.5, pan });
}

/** Far away, all over the ice, somebody is always pushing off. */
function blades(T) {
  const { r } = T;
  T.scatter(0, T.seconds - 0.05, 8, (t) =>
    glide(T, t, r.range(0.28, 0.62), 0.08 + 0.09 * r(), {
      f: r.range(1900, 3900),
      pan: r.range(-0.9, 0.9),
      up: r.range(0.15, 0.4),
      chatter: 0.3,
    }),
  );
  T.scatter(0, T.seconds - 0.1, 60, (t) => T.ring(t, r.range(1800, 5600), 0.004, 0.012 * r() ** 2, { ph: r() * TAU, pan: r.range(-1, 1) }));
  for (const pan of [-1, 1]) T.hiss(0, T.seconds, { f: 1500, q: 0.4, a: (u, t) => 0.006 * (1 + 0.3 * Math.sin(1.7 * t + pan)), pan });
  T.hall({ t60: 1.6, wet: 0.5, dark: 2800, late: 0.02, size: 60 });
  T.wrap(0.9).done({ fade: 0, rise: 0, low: 60 });
}

export default {
  /** Three pipes of steel on one tank of air, F, A and C, none of them quite true: that is why it swings, and why nobody mistakes it for music. The plates
   *  need a moment until they speak, and the pitch climbs to its place as the pressure comes; when the valve shuts it sinks again. Then the hall has it. */
  'goal.horn': {
    seconds: 6.2,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        L = 3.15,
        air = (t) => Math.min(1, t / 0.075) ** 1.6 * (t < L ? 1 : Math.exp(-(t - L) / 0.055)),
        reach = (t) => 1 - 0.085 * Math.exp(-t / 0.05) - (t > L ? 0.09 * Math.min(1, (t - L) / 0.2) : 0);
      for (const [hz, a, pan, late, off] of [
        [174.61, 1, -0.3, 0.012, 0.0024],
        [220, 0.86, 0.34, 0, 0.0021],
        [261.63, 0.74, 0, 0.02, 0.0019],
      ])
        for (const side of [-1, 1])
          T.reed(late, L + 0.35, {
            f: (u, t) => hz * (1 + side * off) * reach(t) * (1 + 0.0012 * Math.sin(TAU * 0.7 * t + hz)),
            a: (u, t) => 0.3 * a * air(t) * (side > 0 ? 0.5 : 1), // not alike, or the beat would swallow them whole
            g: (u, t) => 0.55 + 0.33 * air(t), // the harder it is blown, the more it brays
            rough: 0.16,
            breath: 0.12,
            pan: pan + 0.14 * side,
            ph: r(),
          });
      // what the bell of a horn likes best, and the air that goes by it
      T.colour([
        [620, 1.6, 0.7],
        [1350, 1.8, 0.8],
        [2600, 2, 0.4],
      ]);
      T.sift('lp', 5200, 0.6);
      for (const pan of [-1, 1]) {
        T.hiss(0, 0.16, { f: (u) => 900 + 2600 * u, q: 0.6, a: (u) => 0.3 * hill(u, 0.3, 0.6), pan });
        T.hiss(L, 0.5, { f: (u) => 3000 - 1700 * u, q: 0.6, a: (u) => 0.22 * Math.min(1, u * 12) * (1 - u) ** 2, pan });
      }
      T.hall({ t60: 2.7, wet: 0.62, dark: 2600, late: 0.045, size: 86 });
      T.warm(0.5).done({ fade: 1.3, rise: 0.002, low: 60 });
    },
  },

  /** What an organist plays to wake a building up. This one is ours: up the steps by threes, a skip, and everybody on the last chord. */
  organ: {
    seconds: 4.6,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        E = 0.142; // the length of a short one
      const line = [
        [0, 12, 0.9],
        [1, 16, 0.9],
        [2, 19, 0.9],
        [3, 21, 1.8],
        [5, 19, 0.9],
        [6, 21, 0.9],
        [7, 24, 0.9],
        [8, 26, 1.8],
        [10, 24, 0.9],
        [11, 26, 0.9],
      ];
      for (const [i, semi, long] of line) {
        key(T, 0.01 + i * E, long * E, semi, 1);
        key(T, 0.01 + i * E, long * E, semi - 12, 0.5);
      }
      const end = 0.01 + 12 * E;
      [0, 7, 12, 16, 19, 24, 28, 31].forEach((s, i) => key(T, end + 0.004 * i, 1.15, s, 0.62));
      key(T, end, 1.15, -12, 0.45); // the pedal
      T.hiss(0, end + 1.2, { f: 240, q: 2, a: 0.004 * r.range(0.9, 1.1) });
      T.warm(1.1);
      T.hall({ t60: 2.1, wet: 0.42, dark: 2600, late: 0.03, size: 70 });
      T.done({ fade: 0.8, rise: 0.002, low: 40 });
    },
  },

  'puck.hit': {
    // hard rubber, a blade of ash, and ice under both
    seconds: 0.42,
    make(T) {
      const { r } = T,
        k = r.range(0.94, 1.08);
      T.modes(
        0,
        [
          [312, 0.045, 0.6],
          [585, 0.045, 1],
          [1020, 0.034, 1.1],
          [1640, 0.024, 0.9],
          [2450, 0.016, 0.7],
          [3600, 0.009, 0.5],
        ].map(([hz, t60, a]) => [hz, t60, a * r.range(0.7, 1.2)]),
        1,
        { rate: k, soft: 0.0002 },
      );
      T.modes(
        0,
        [
          [98, 0.08, 0.7],
          [164, 0.06, 0.5],
        ],
        0.36,
        { soft: 0.0016 },
      ); // the sheet of ice
      T.hiss(0, 0.012, { f: 3400, q: 0.7, a: (u) => 0.5 * (1 - u) ** 2 });
      T.hiss(0.006, 0.12, { f: 4200, q: 0.8, a: (u) => 0.05 * (1 - u) ** 2 });
      T.done({ fade: 0.12 });
    },
  },
  /** The pipe. Every player, every spectator and every goalie knows this note. */
  'puck.post': {
    seconds: 1.5,
    make(T) {
      const { r } = T,
        k = r.range(0.97, 1.03);
      T.modes(0, bar(262, 0.95, [0.12, 0.42, 1, 1, 0.8, 0.5]), 0.7, { rate: k, soft: 4e-5 });
      T.modes(0, bar(262 * 1.013, 0.8, [0.07, 0.25, 0.55, 0.6, 0.45, 0.25]), 0.7, { rate: k, soft: 4e-5 }); // round, but never quite
      T.modes(
        0,
        [
          [590, 0.03, 0.8],
          [1080, 0.02, 0.6],
        ],
        0.8,
        { soft: 0.0004 },
      );
      T.hiss(0, 0.008, { type: 'hp', f: 3000, a: (u) => 0.5 * (1 - u) ** 2 });
      T.done({ fade: 0.4 });
    },
  },
  skate: {
    // push, glide, push, glide
    seconds: 1.5,
    stereo: true,
    make(T) {
      const { r } = T,
        w = r.range(0.4, 0.48);
      for (let i = 0; i < 3; i++) {
        const pan = i % 2 ? 0.35 : -0.35;
        glide(T, 0.01 + i * w, r.range(0.4, 0.5), 0.8 - 0.12 * i, { f: r.range(2300, 3300), pan, up: 0.22, chatter: 0.35 });
        T.scatter(
          0.01 + i * w,
          0.2 + i * w,
          (u) => 220 * (1 - u),
          (t) => T.ring(t, r.range(1600, 6200), 0.004, 0.09 * r() ** 2, { ph: r() * TAU, pan }),
        );
      }
      T.done({ fade: 0.25, low: 120 });
    },
  },
  /** Both blades turned across: a wall of snow flies off the ice, and the steel chatters. */
  'skate.stop': {
    seconds: 1.05,
    stereo: true,
    make(T) {
      const { r } = T,
        L = r.range(0.5, 0.62),
        w = r.range(54, 72);
      for (const pan of [-1, 1]) {
        T.hiss(0, L + 0.1, {
          f: (u) => 4300 - 2300 * u,
          q: 0.55,
          a: (u, t) => 0.9 * Math.min(1, t / 0.03) * (1 - u) ** 0.8 * (0.74 + 0.26 * Math.sin(TAU * w * (1 - 0.4 * u) * t)),
          pan,
        });
        T.hiss(0, L, { f: (u) => 900 - 380 * u, q: 1, a: (u) => 0.4 * hill(u, 0.12, 0.7), pan });
      }
      T.scatter(
        0.1,
        0.95,
        (u) => 1100 * hill(u, 0.35, 0.65),
        (t) => T.ring(t, 1700 * 4 ** r(), 0.004, 0.09 * r() ** 2, { ph: r() * TAU, pan: r.range(-0.9, 0.9) }),
      ); // and falls
      T.done({ fade: 0.25, low: 120 });
    },
  },
  '~blades.1': { seconds: 9.7, slow: 2, stereo: true, make: blades },
  '~blades.2': { seconds: 7.3, slow: 2, stereo: true, make: blades },

  /** The lights of a big hall come on row by row: a contactor drops, then the lamps begin to hum. */
  'house.on': {
    seconds: 2.6,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T;
      [0, 0.27, 0.5, 0.69].forEach((t, i) => {
        const k = 1 - 0.05 * i + r.range(-0.02, 0.02),
          pan = [-0.7, -0.2, 0.3, 0.75][i];
        T.modes(
          t,
          [
            [71, 0.16, 1],
            [128, 0.13, 0.9],
            [243, 0.1, 0.7],
            [512, 0.06, 0.8],
            [1180, 0.035, 0.8],
            [2350, 0.02, 0.7],
          ],
          1 - 0.12 * i,
          { rate: k, soft: 0.0007, pan },
        );
        T.hiss(t, 0.02, { f: 2600, q: 0.7, a: (u) => 0.3 * (1 - u) ** 2, pan });
        T.reed(t + 0.03, 2.4 - t, { f: 120 * r.range(0.999, 1.001), a: (u, s) => 0.05 * hill(u, 0.2, 0.7), g: 0.72, pan });
      });
      T.hall({ t60: 2.1, wet: 0.5, dark: 2600, late: 0.035, size: 80 });
      T.done({ fade: 0.8, low: 40 });
    },
  },
  bounce: {
    // leather, air and a wooden floor
    seconds: 0.5,
    make(T) {
      const { r } = T,
        k = r.range(0.95, 1.05);
      T.modes(
        0,
        [
          [84, 0.1, 0.8],
          [152, 0.08, 0.9],
          [415, 0.07, 0.8],
          [742, 0.09, 0.9],
          [1130, 0.07, 0.6],
          [1690, 0.045, 0.4],
        ],
        1,
        { rate: k, soft: 0.0011, bend: 0.1 },
      );
      T.hiss(0, 0.05, { type: 'lp', f: (u) => 1500 - 900 * u, a: (u) => 0.4 * (1 - u) ** 2 });
      T.done({ fade: 0.12 });
    },
  },

  /** Two bars on a good old guitar, boom and chick: G, C, D and home. The bass note first, then the rest of the hand. */
  guitar: {
    seconds: 5.6,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        E = 0.272,
        G = [0, 4, 7, 12, 16, 24],
        C = [5, 9, 12, 17, 21],
        D = [7, 14, 19, 23];
      const boom = (i, s) => strum(T, 0.01 + i * E, [s], { a: 1.05, long: 1.5, soft: 0.5, where: 0.24 }),
        chick = (i, chord, a = 0.55, o = {}) => strum(T, 0.01 + i * E, chord, { a, long: 1.1, soft: 0.36, ...o });
      boom(0, 0);
      chick(1, G.slice(2));
      boom(2, 7);
      chick(3, G.slice(2), 0.5);
      chick(3.5, G.slice(3), 0.34, { up: true });
      boom(4, 5);
      chick(5, C.slice(1));
      boom(6, 7);
      chick(7, D.slice(1), 0.5);
      // the last one rings
      boom(8, 0);
      strum(T, 0.03 + 8 * E, G, { a: 0.72, gap: 0.028, long: 3.4, soft: 0.4 });
      // the box: its air hums near 100 Hz, its top a little over 200
      T.colour([
        [104, 5, 0.9],
        [208, 5, 0.8],
        [420, 3, 0.35],
      ]);
      T.hiss(0.01 + 2.35 * E, 0.12, { f: (u) => 1500 + 900 * u, q: 3, a: (u) => 0.02 * r.range(0.6, 1) * hill(u, 0.4) }); // fingers go to the next chord
      T.done({ fade: 1.2, low: 60 });
    },
  },
  /** Four seconds in which the drummer may do as he likes, and a cymbal to say that they are over. */
  drums: {
    seconds: 6,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        S = 0.125; // a sixteenth at 120
      const kick = (t, a = 1) => {
          T.ring(t, 47, 0.3, 0.62 * a, { soft: 0.0016, bend: 1.35, sink: 0.028 });
          T.ring(t, 94, 0.12, 0.42 * a, { soft: 0.001, bend: 0.9, sink: 0.02 });
          T.hiss(t, 0.012, { f: 2700, q: 0.7, a: (u) => 0.4 * a * (1 - u) });
        },
        snare = (t, a = 1) => {
          T.modes(
            t,
            [
              [186, 0.11, 0.6],
              [331, 0.08, 0.42],
              [512, 0.05, 0.2],
            ],
            a,
            { soft: 0.0006, bend: 0.08, pan: -0.12 },
          );
          T.hiss(t, 0.19, { type: 'hp', f: 1500, a: (u) => 0.5 * a * Math.min(1, u * 60) * (1 - u) ** 2.6, pan: -0.12 }); // the wires
        },
        tom = (t, hz, a, pan) => {
          T.modes(
            t,
            [
              [hz, 0.5, 1],
              [hz * 1.59, 0.2, 0.55],
              [hz * 2.14, 0.12, 0.45],
              [hz * 2.9, 0.07, 0.35],
              [hz * 4.3, 0.04, 0.3],
            ],
            a,
            { soft: 0.0012, bend: 0.22, sink: 0.035, pan },
          );
          T.hiss(t, 0.02, { f: 2200, q: 0.7, a: (u) => 0.26 * a * (1 - u), pan });
        },
        hat = (t, a) => T.hiss(t, 0.045, { type: 'hp', f: 7200, a: (u) => 0.22 * a * (1 - u) ** 2, pan: 0.45 }),
        crash = (t, a) => {
          for (const pan of [-0.8, 0.8])
            T.hiss(t, 2.6, {
              type: 'hp',
              f: (u) => 3000 + 900 * u,
              q: 0.6,
              a: (u, s) => 0.24 * a * Math.min(1, s / 0.004) * 10 ** (-1.55 * s),
              pan,
            });
          for (let i = 0; i < 16; i++)
            T.ring(t, 420 * 1.27 ** i * r.range(0.95, 1.05), r.range(0.5, 1.9), 0.03 * a, { pan: r.range(-0.8, 0.8) });
        };
      // one bar to say hello
      for (let i = 0; i < 16; i += 2) hat(0.01 + i * S, i % 4 ? 0.7 : 1);
      [0, 6, 10].forEach((i) => kick(0.01 + i * S, i ? 0.8 : 1));
      [4, 12].forEach((i) => snare(0.01 + i * S));
      [7, 9, 15].forEach((i) => snare(0.01 + i * S, 0.22));
      // and one round the kit
      [16, 17, 18, 19].forEach((i, n) => snare(0.01 + i * S * 1, 0.55 + 0.12 * n));
      [20, 21, 22, 23].forEach((i, n) => tom(0.01 + i * S, 196, 0.62 + 0.06 * n, -0.5));
      [24, 25, 26, 27].forEach((i, n) => tom(0.01 + i * S, 147, 0.7 + 0.06 * n, 0.05));
      [28, 29, 30, 31].forEach((i, n) => tom(0.01 + i * S, 98, 0.8 + 0.07 * n, 0.6));
      [16, 20, 24, 28].forEach((i) => kick(0.01 + i * S, 0.55));
      kick(0.01 + 32 * S, 1.1);
      snare(0.01 + 32 * S, 0.9);
      crash(0.01 + 32 * S, 1);
      T.hall({ t60: 1.5, wet: 0.3, dark: 3400, late: 0.02, size: 50 });
      T.warm(0.8).done({ fade: 0.9, low: 34 });
    },
  },
};
export { at, path };
