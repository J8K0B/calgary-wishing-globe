import { TAU, hill, path } from './dsp.js';

// People. One voice is a pair of folds and a mouth (voice() in dsp.js); nineteen thousand are something else: no word and no pitch comes through any
// more, only the shape of all their mouths at once, and the round room that gives everything back a little later from everywhere.

// where a mouth resonates [Hz, width], from the lowest up
const AH = [[740, 130], [1230, 150], [2650, 230], [3600, 320]]; // prettier-ignore
const OH = [[470, 100], [850, 120], [2450, 220], [3400, 320]]; // prettier-ignore
const OO = [[330, 90], [760, 110], [2250, 220], [3300, 320]]; // prettier-ignore
const EH = [[560, 110], [1720, 170], [2550, 230], [3550, 320]]; // prettier-ignore
const EE = [[300, 80], [2200, 180], [2950, 240], [3700, 320]]; // prettier-ignore
const VOWELS = [AH, OH, EH, OO, EH, AH];
const between = (a, b, f) => a.map(([hz, w], i) => [hz + (b[i][0] - hz) * f, w + (b[i][1] - w) * f]);
/** Groups of people from the left side to the right one. */
const row = (n, wide = 0.95, more = () => ({})) =>
  Array.from({ length: n }, (_, i) => ({ i, pan: n > 1 ? wide * ((2 * i) / (n - 1) - 1) : 0, ...more(i) }));
/** Men, women and children, talking or (k) calling. */
const someone =
  (k = 1) =>
  (r) =>
    k * (r() < 0.5 ? r.range(98, 142) : r() < 0.85 ? r.range(170, 236) : r.range(250, 300));

/** Two hands: flat, cupped or in mittens, a few of each kept ready. */
function hands(T, { mitts = 0 } = {}) {
  const { r } = T,
    X = T.spare(0.05, false),
    x = new Float32Array(Math.ceil(0.02 * T.rate)),
    k = r.range(0.72, 1.3);
  let t = 0;
  // the skin does not close all at once
  for (let i = 0; i < 4; i++) {
    const n = Math.round(t * T.rate),
      L = Math.round(0.0016 * T.rate);
    for (let j = 0; j < L; j++) x[n + j] += T.noise() * (1 - j / L) * (1 - i * 0.2);
    t += r.range(0.0014, 0.0034);
  }
  X.drive(
    x,
    0,
    [
      [840, 0.02, 0.8],
      [1190, 0.024, 1.2],
      [1760, 0.016, 0.8],
      [2540, 0.011, 0.6 - mitts * 0.5],
      [3700, 0.007, 0.4 - mitts * 0.38],
    ].map(([hz, t60, a]) => [hz * r.range(0.9, 1.1), t60, a * r.range(0.6, 1.3)]),
    1,
    { rate: k },
  );
  return X.lay(x, 0, 0.3 * (1 - mitts)).L;
}

/** Talk between two periods: everybody says something, nobody can be understood. */
function murmur(T) {
  const { r } = T,
    groups = row(12, 0.95, () => ({ from: r.pick(VOWELS), to: r.pick(VOWELS), at: 0, long: 0.2 })),
    L = T.seconds;
  T.throng(0, L, {
    groups,
    n: 4,
    pitch: someone(),
    line: (u, t, w) => 1 + 0.13 * Math.sin(TAU * (0.21 + 0.3 * w.r1) * t + 9 * w.r2) + 0.05 * Math.sin(TAU * 1.3 * t * (0.7 + w.r3)),
    // they talk for a while and listen for a while; four or five syllables a second
    level: (u, t, w) =>
      Math.max(0, 0.35 + Math.sin(TAU * (0.13 + 0.2 * w.r2) * t + 11 * w.r3)) *
      (0.4 + 0.6 * Math.max(0, Math.sin(TAU * (3.6 + 1.7 * w.r1) * t + 7 * w.r2))) *
      (0.35 + w.r3 ** 3 * 1.3),
    mouth: (u, t, g) => {
      if (t > g.at + g.long) {
        g.from = g.to;
        g.to = r.pick(VOWELS);
        g.at = t;
        g.long = r.range(0.12, 0.34);
      }
      return between(g.from, g.to, (t - g.at) / g.long);
    },
    breath: 0.3,
    dark: 2600,
    push: 1500,
  });
  // and all those whom one cannot make out
  for (const pan of [-1, 1]) {
    T.hiss(0, L, { f: 480, q: 0.6, a: (u, t) => 0.05 * (1 + 0.16 * Math.sin(t * 0.9 + pan) + 0.1 * Math.sin(t * 2.3)), pan });
    T.hiss(0, L, { f: 1500, q: 0.7, a: (u, t) => 0.02 * (1 + 0.2 * Math.sin(t * 1.3 - pan)), pan });
  }
  T.hall({ t60: 2.4, wet: 1.5, dark: 2100, late: 0.035, size: 70 });
  T.wrap(1.2).done({ fade: 0, rise: 0, low: 60 });
}

export default {
  '~murmur.1': { seconds: 11.6, slow: 2, stereo: true, make: murmur },
  '~murmur.2': { seconds: 8.9, slow: 2, stereo: true, make: murmur },

  /** It goes in. A breath, then all of them at once, for as long as the air lasts, and a second time because once was not enough. */
  'crowd.cheer': {
    seconds: 6.4,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        roar = path([0, 0], [0.06, 0.55], [0.16, 1], [0.42, 0.9], [0.75, 0.42], [1, 0]);
      T.throng(0, 5.6, {
        groups: row(12, 0.95, () => ({ e: r() })),
        n: 6,
        pitch: (r) => (r() < 0.55 ? r.range(215, 390) : r.range(380, 610)), // nobody shouts at the pitch he talks at
        line: (u, t, w) =>
          0.78 +
          (0.18 + 0.2 * w.r3) * hill((t - 0.1 * w.r1) / (1.4 + 1.7 * w.r2), 0.24, 0.7) -
          0.1 * u +
          0.05 * Math.sin(TAU * (0.4 + w.r2) * t + 9 * w.r1),
        level: (u, t, w) => {
          const on = t - 0.22 * w.r1 ** 2,
            first = 1.1 + 1.7 * w.r2,
            again = on - first - 0.2 - 0.5 * w.r3;
          return (hill(on / first, 0.1, 0.55) + (w.r3 > 0.25 ? 0.75 * hill(again / (0.9 + 1.3 * w.r1), 0.14, 0.7) : 0)) * (1.05 - 0.5 * u);
        },
        mouth: (u, t, g) => between(EH, AH, Math.min(1, t * 5) * (0.75 + 0.25 * Math.sin(t * 2.2 + 6 * g.e))),
        breath: 0.35,
        dark: 7000,
        push: 1000,
        rough: 0.5,
      });
      // the ones further up are only air by now
      for (const pan of [-1, 1]) {
        T.hiss(0, 6.2, {
          f: (u) => 760 + 420 * hill(u, 0.12),
          q: 0.55,
          a: (u, t) => 0.2 * roar(u) * (1 + 0.12 * Math.sin(t * 3.1 + pan)),
          pan,
        });
        T.hiss(0, 6.2, { f: 2600, q: 0.6, a: (u) => 0.05 * roar(u), pan });
      }
      // somebody always whistles on two fingers
      for (let i = 0, n = r.int(4, 6); i < n; i++) {
        const hz = r.range(1750, 2700),
          up = r.range(1.15, 1.5),
          one = r() < 0.5;
        T.whistle(r.range(0.35, 3), r.range(0.28, 0.6), {
          f: (u) => hz * (one ? 1 + (up - 1) * hill(u, 0.45) : up - (up - 1) * hill(u, 0.4)),
          a: (u) => 0.13 * hill(u, 0.15, 0.3),
          rasp: 0.25,
          breath: 0.1,
          pan: r.range(-0.9, 0.9),
        });
      }
      const some = Array.from({ length: 8 }, () => hands(T));
      T.scatter(
        0.5,
        5.9,
        (u) => 330 * hill(u, 0.35, 0.6),
        (t) => T.lay(r.pick(some), t, 0.045 * (0.3 + r() ** 3), r.range(-1, 1)),
      );
      T.hall({ t60: 2.5, wet: 0.85, dark: 2700, late: 0.04, size: 80 });
      T.done({ fade: 0.9, rise: 0.02, low: 70 });
    },
  },
  /** The wave: they stand up one block after the other, and what they shout goes round the building with them. It starts on the left. */
  'crowd.wave': {
    seconds: 5.6,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        N = 16,
        round = 3.9,
        groups = Array.from({ length: N }, (_, i) => {
          const a = (TAU * i) / N; // 0: left, a quarter: in front of us, a half: right, three quarters: over there
          return { i, at: (round * i) / N, pan: -0.95 * Math.cos(a), a: 0.6 + 0.4 * Math.sin(a) };
        });
      const up = (g, t) => (t - g.at) / 1.15;
      T.throng(0, 5.2, {
        groups,
        n: 5,
        pitch: (r) => (r() < 0.55 ? r.range(180, 300) : r.range(310, 500)),
        line: (u, t, w) => 0.72 + 0.46 * hill(up(w.group, t) - 0.12 * w.r1, 0.55, 0.45),
        level: (u, t, w) => 1.2 * hill(up(w.group, t) - 0.16 * w.r1, 0.4, 0.55) ** 1.3,
        mouth: (u, t, g) => between(OO, AH, hill(up(g, t), 0.5, 0.5)),
        breath: 0.3,
        dark: 6000,
        push: 1100,
        rough: 0.35,
      });
      for (const g of groups) {
        T.hiss(g.at, 1.3, { f: (u) => 420 + 700 * hill(u, 0.45), q: 0.7, a: (u) => 0.12 * g.a * hill(u, 0.45), pan: g.pan });
        T.hiss(g.at, 1.1, { f: 2300, q: 0.6, a: (u) => 0.022 * g.a * hill(u, 0.4), pan: g.pan }); // coats
      }
      T.hall({ t60: 2, wet: 0.55, dark: 2500, late: 0.03, size: 80 });
      T.done({ fade: 0.7, rise: 0.02, low: 70 });
    },
  },
  /** Applause: each pair of hands keeps its own time, and stops when it has had enough. */
  applause: {
    seconds: 5.8,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T;
      for (let i = 0; i < 64; i++) {
        const one = hands(T),
          pan = r.range(-1, 1),
          near = 0.25 + r() ** 2.5,
          every = 1 / r.range(3.1, 4.7),
          stop = 2 + 3 * r() ** 0.8;
        for (let t = 0.02 + 0.4 * r() ** 1.5; t < stop; t += every * r.range(0.93, 1.07))
          T.lay(one, t, 0.16 * near * r.range(0.7, 1.1) * Math.min(1, (stop - t) / 0.5), pan);
      }
      // and the rest of the building
      const more = Array.from({ length: 14 }, () => hands(T));
      T.scatter(
        0.05,
        5.1,
        (u) => 760 * hill(u, 0.16, 0.7),
        (t) => T.lay(r.pick(more), t, 0.05 * (0.25 + r() ** 2), r.range(-1, 1)),
      );
      T.hall({ t60: 1.9, wet: 0.6, dark: 3600, late: 0.03, size: 70 });
      T.done({ fade: 0.7, rise: 0.005, low: 90 });
    },
  },
  clap: {
    // two hands, once
    seconds: 0.5,
    make(T) {
      const { r } = T;
      T.lay(hands(T), 0, 1);
      T.hiss(0.004, 0.09, { f: 1500, q: 0.6, a: (u) => 0.12 * (1 - u) ** 3 });
      T.modes(0, [[164 * r.range(0.95, 1.05), 0.03, 0.5]], 1, { soft: 0.002 });
      T.done({ fade: 0.1 });
    },
  },
  /** What people here shout when things go well: a few of them, not quite together. Yahoo! */
  whoop: {
    seconds: 1.7,
    stereo: true,
    make(T) {
      const { r } = T,
        n = r.int(3, 4);
      for (let i = 0; i < n; i++) {
        const F = [310, 455, 385, 520][i] * r.range(0.94, 1.06),
          t0 = i ? r.range(0.02, 0.13) : 0,
          k = r.range(0.92, 1.12),
          L = 1.02 * k,
          up = r.range(1.42, 1.62),
          line = path([0, 0.78], [0.1, 1], [0.24, 1.06], [0.32, up], [0.62, up * 0.98], [1, up * 0.66]);
        T.voice(t0, L, {
          f0: (u, t) => F * line(u) * (1 + 0.012 * Math.sin(TAU * 5.6 * t + i)),
          a: (u) => (i ? 0.62 : 0.85) * hill(u, 0.09, 0.42) * (u > 0.22 && u < 0.33 ? 0.34 : 1),
          breath: (u) => (u > 0.22 && u < 0.34 ? 0.75 : 0.14),
          rough: 0.12,
          open: 0.4,
          dark: 11000,
          pan: [0, -0.6, 0.65, 0.2][i],
          mouth: (u) => {
            const m = u < 0.1 ? between(EE, AH, u / 0.1) : between(AH, OO, Math.min(1, Math.max(0, (u - 0.24) / 0.12)));
            if (m[0][0] < F * line(u) * 1.15) m[0] = [F * line(u) * 1.15, 190]; // whoever shouts a high note opens up for it
            m[1][1] = 200;
            return m;
          },
        });
      }
      T.hall({ t60: 0.8, wet: 0.14, dark: 3000, late: 0.02, size: 18 });
      T.done({ fade: 0.3, rise: 0.004, low: 110 });
    },
  },
  /** Sixteen people who have done this before: two chords and home again. */
  choir: {
    seconds: 7,
    slow: 2,
    stereo: true,
    make(T) {
      // G, C over G, G with the high d
      const chords = [
          [0, 2.15, [98, 146.83, 246.94, 392]],
          [1.85, 1.75, [98, 164.81, 261.63, 392]],
          [3.3, 2.9, [98, 146.83, 293.66, 493.88]],
        ],
        soft = path([0, 0.5], [0.45, 0.8], [1, 1]);
      for (const [at, long, notes] of chords)
        T.throng(at, long, {
          groups: notes.flatMap((hz, i) => [-1, 1].map((side) => ({ hz, i, pan: side * (0.25 + 0.2 * i), a: [1, 0.85, 0.75, 0.62][i] }))),
          n: 2,
          pitch: (r, g) => g.hz * 2 ** (r.range(-9, 9) / 1200),
          line: (u, t, w) => 1 - 0.035 * Math.exp(-t / 0.05),
          level: (u, t, w) => soft((at + t) / 6.2) * hill(t / long - 0.02 * w.r1, 0.16, 0.24) ** 0.8,
          mouth: (u) => between(OH, AH, 0.35 + 0.65 * hill((at + u * long) / 6.2, 0.7, 0.3)),
          breath: 0.12,
          dark: 3000,
          push: 1900,
          trill: 0.011,
        });
      T.hall({ t60: 2.8, wet: 0.7, dark: 2600, late: 0.03, size: 60 });
      T.done({ fade: 1, rise: 0.03, low: 60 });
    },
  },
};
