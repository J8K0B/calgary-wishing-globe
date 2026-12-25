import { TAU, hill, path } from './dsp.js';
import { crunch } from './weather.js';

// The infield, the midway and what one holds in one's hand there: horses, wagons, a ticket, a pancake.

const click = (T, t, a, f = 3000, long = 0.004, pan = 0) => T.hiss(t, long, { f, q: 0.8, a: (u) => a * (1 - u) ** 2, pan });
/** Boards that are nailed together, and iron that is only hung up: both are always a little loose. */
const board = (T, t, a, k = 1, pan = 0) =>
  T.modes(t, [[262, 0.05, 1], [447, 0.04, 0.8], [810, 0.028, 0.6], [1370, 0.018, 0.36]], a, { rate: k, soft: 0.0006, pan }); // prettier-ignore
const pot = (T, t, a, k = 1, pan = 0) =>
  T.modes(t, [[1130, 0.12, 0.7], [1710, 0.1, 1], [2890, 0.08, 0.7], [4420, 0.05, 0.5], [6100, 0.03, 0.3]], a, { rate: k, soft: 1e-4, pan }); // prettier-ignore

/** One hoof at a gallop: five hundred kilograms for a tenth of a second, on frozen ground under an inch of snow. */
function hoof(T) {
  const { r } = T,
    X = T.spare(0.36, false);
  X.modes(
    0,
    [
      [58, 0.1, 0.7],
      [94, 0.085, 0.9],
      [161, 0.065, 1],
      [335, 0.045, 1],
      [610, 0.03, 0.9],
      [1080, 0.02, 0.7],
    ],
    1,
    { rate: r.range(0.9, 1.12), soft: 0.0008, bend: 0.12 },
  );
  crunch(X, 0.004, r.range(0.1, 0.16), 0.55, { body: 0.7, dense: 1500, high: 5200 });
  X.scatter(0.05, 0.32, 60, (t) => X.ring(t, r.range(500, 1900), 0.006, 0.09 * r(), { ph: r() * TAU })); // clods
  return X.L;
}
/** Three horses, each with a stride of its own. Four beats and a moment in which no foot is on the ground. */
function gallop(T) {
  const { r } = T,
    L = T.seconds - 0.4,
    feet = Array.from({ length: 9 }, () => hoof(T));
  [0, 1, -1].forEach((more, h) => {
    const n = Math.round(L / 0.455) + more,
      stride = L / n,
      from = r() * stride,
      pan = [0, -0.55, 0.6][h];
    for (let i = 0; i <= n; i++)
      for (const [q, a] of [
        [0, 0.7],
        [0.14, 0.8],
        [0.29, 1],
        [0.45, 0.85],
      ]) {
        const t = from + (i + q) * stride + r.gauss() * 0.006;
        if (t < T.seconds - 0.02) T.lay(r.pick(feet), t, a * r.range(0.75, 1.1) * (h ? 0.45 : 1), pan);
      }
  });
  T.wrap(0.4).done({ fade: 0, rise: 0, low: 32 });
}
/** A canvas top, a stove in the back and four wheels: it rumbles, and everything in it that can rattle does. */
function wagon(T) {
  const { r } = T;
  for (const pan of [-1, 1]) {
    T.hiss(0, T.seconds, {
      type: 'lp',
      f: 150,
      q: 1.1,
      a: (u, t) => 0.5 * (1 + 0.3 * Math.sin(TAU * 4.4 * t) + 0.2 * Math.sin(TAU * 1.9 * t + pan)),
      pan,
    });
    T.hiss(0, T.seconds, { f: 520, q: 0.8, a: (u, t) => 0.1 * (1 + 0.5 * Math.sin(TAU * 4.4 * t + 1)), pan });
  }
  T.scatter(0, T.seconds - 0.1, 17, (t) => board(T, t, 0.1 + 0.4 * r() ** 2, r.range(0.7, 1.5), r.range(-0.6, 0.6)));
  T.scatter(0, T.seconds - 0.15, 5, (t) => pot(T, t, 0.03 + 0.1 * r() ** 2, r.range(0.7, 1.3), r.range(-0.4, 0.4)));
  T.scatter(0, T.seconds - 0.1, 22, (t) => T.ring(t, r.range(3600, 7400), 0.05, 0.03 * r(), { pan: r.range(-0.7, 0.7) })); // harness
  T.scatter(0, T.seconds - 0.2, 2.4, (t) => T.hiss(t, 0.11, { f: 900, q: 0.8, a: (u) => 0.12 * hill(u, 0.2), pan: r.range(-0.5, 0.5) })); // the canvas
  T.wrap(0.4).done({ fade: 0, rise: 0, low: 36 });
}
/** Butter first, then batter. */
function griddle(T) {
  const { r } = T;
  let g = 0.6;
  for (const pan of [-1, 1])
    T.hiss(0, T.seconds, {
      f: (u, t) => 5200 + 900 * Math.sin(t * 1.3 + pan),
      q: 0.6,
      a: () => {
        g += 0.02 * (r.range(0.35, 1) - g);
        return 0.04 * g;
      },
      pan,
    });
  T.scatter(0, T.seconds - 0.02, 420, (t) => {
    const a = 0.02 + 0.3 * r() ** 5;
    T.hiss(t, r.range(0.0008, 0.0026), { f: r.range(2200, 8800), q: 0.9, a: (u) => a * (1 - u), pan: r.range(-0.8, 0.8) });
  });
  T.scatter(0, T.seconds - 0.05, 9, (t) => T.bubble(t, r.range(1.4, 3.2), r.range(0.006, 0.03), { rise: 0.2, pan: r.range(-0.5, 0.5) }));
  T.wrap(0.4).done({ fade: 0, rise: 0, low: 200 });
}

/** The steam organ at the far end of the midway. Its whistles were tuned in a warm shop, a long time ago, and the pressure comes and goes: every pipe is
 *  a little off, always by the same amount. The waltz is our own, so nobody has to get tired of a famous one. */
const WALTZ = {
  //  one entry for each bar: melody [semitone above G4, beats], chord of the left hand
  tune: [
    [[4, 1], [3, 1], [4, 1]], [[7, 2], [4, 1]], [[2, 1], [1, 1], [2, 1]], [[5, 2], [2, 1]],
    [[-1, 1], [0, 1], [2, 1]], [[5, 1], [4, 1], [2, 1]], [[0, 1], [4, 1], [7, 1]], [[12, 2], [null, 1]],
    [[9, 1], [8, 1], [9, 1]], [[12, 2], [9, 1]], [[7, 1], [6, 1], [7, 1]], [[4, 2], [0, 1]],
    [[2, 1], [6, 1], [9, 1]], [[7, 1], [5, 1], [2, 1]], [[0, 1], [4, 1], [-1, 1]], [[0, 2], [null, 1]],
  ], // prettier-ignore
  left: ['G', 'G', 'D', 'D', 'D', 'D', 'G', 'G', 'C', 'C', 'G', 'G', 'A', 'D', 'G', 'G'],
  chords: { G: [-24, [-8, -5, 0]], D: [-29, [-10, -7, -1]], C: [-19, [-7, -3, 0]], A: [-22, [-11, -6, -3]] },
  beat: 0.41,
};
const steam = (T, t, long, semi, a) => {
  const off = Math.sin(semi * 12.9898 + 4.1) * 17, // cents, and they never change
    hz = 392 * 2 ** (semi / 12 + off / 1200);
  T.whistle(t, long, {
    f: (u, s) =>
      hz * (1 - 0.03 * Math.exp(-s / 0.018)) * (1 + 0.0026 * Math.sin(TAU * 0.83 * (t + s)) + 0.002 * Math.sin(TAU * 5.1 * (t + s))),
    a: (u, s) => a * Math.min(1, s / 0.02) * Math.min(1, ((1 - u) * long) / 0.04) * (1 + 0.1 * Math.sin(TAU * 0.83 * (t + s))),
    h2: 0.24,
    h3: 0.12,
    rasp: 0.02,
    breath: 0.1,
  });
};

export const WALTZ_LENGTH = WALTZ.tune.length * 3 * WALTZ.beat;
export default {
  /** A-oo-gah! A little motor turns a wheel with teeth against a plate of steel: the pitch is how fast it has got by now. */
  klaxon: {
    seconds: 2,
    make(T) {
      const { r } = T,
        spin = path([0, 0.42], [0.1, 0.62], [0.17, 0.56], [0.33, 1], [0.6, 0.98], [0.68, 0.66], [1, 0.3]),
        loud = path([0, 0], [0.05, 0.8], [0.13, 0.62], [0.17, 0.34], [0.26, 1], [0.56, 1], [0.625, 0.42], [0.7, 0.9], [0.86, 0.55], [1, 0]),
        hz = 455 * r.range(0.985, 1.015);
      T.reed(0, 1.62, { f: (u) => hz * spin(u), a: loud, g: 0.88, rough: (u) => 0.18 + 0.5 * Math.max(0, u - 0.62), breath: 0.05 });
      T.reed(0, 1.62, { f: (u) => hz * spin(u) * 0.5, a: (u) => 0.3 * loud(u), g: 0.7, rough: 0.3 });
      // the plate, and the small tin horn in front of it
      T.colour([
        [880, 3, 1.4],
        [1720, 4, 1.6],
        [2950, 4, 0.9],
      ]);
      T.sift('lp', 5600, 0.6).done({ fade: 0.3, rise: 0.003, low: 170 });
    },
  },
  '~gallop.1': { seconds: 5, slow: 2, stereo: true, make: gallop },
  '~gallop.2': { seconds: 4.1, slow: 2, stereo: true, make: gallop },
  '~wagon.1': { seconds: 5.7, slow: 2, stereo: true, make: wagon },
  '~wagon.2': { seconds: 4.4, slow: 2, stereo: true, make: wagon },
  /** Eight seconds begin with this: a latch, a hinge, and a steel gate that has somewhere else to be. */
  chute: {
    seconds: 1.7,
    make(T) {
      const { r } = T,
        gate = [
          [207, 0.3, 0.8],
          [388, 0.34, 1],
          [631, 0.28, 0.8],
          [1040, 0.22, 0.7],
          [1710, 0.15, 0.5],
          [2830, 0.09, 0.4],
        ];
      T.modes(0, [[930, 0.05, 1], [1660, 0.04, 0.9], [2980, 0.03, 0.6]], 0.55, { soft: 1e-4 }); // prettier-ignore
      click(T, 0, 0.4);
      T.modes(0.05, gate, 0.24, { soft: 0.0004, rate: 1.05 });
      T.reed(0.08, 0.36, { f: (u) => 480 + 390 * u + 60 * Math.sin(u * 19), a: (u) => 0.05 * hill(u, 0.3), g: 0.6, rough: 0.7 });
      T.hiss(0.08, 0.4, { f: (u) => 300 + 700 * u, q: 0.8, a: (u) => 0.14 * hill(u, 0.8, 0.15) });
      let t = 0.47,
        a = 1;
      for (let i = 0; i < 5; i++) {
        T.modes(
          t,
          gate.map(([hz, t60, lv]) => [hz * r.range(0.99, 1.01), t60, lv * r.range(0.6, 1.2)]),
          0.7 * a,
          { soft: 0.0003 },
        );
        T.modes(t, [[74, 0.12, 1], [131, 0.09, 0.7]], 0.7 * a, { soft: 0.002 }); // prettier-ignore
        click(T, t, 0.3 * a, 2400, 0.008);
        t += r.range(0.075, 0.15) * (1 - 0.1 * i);
        a *= r.range(0.3, 0.5);
      }
      T.done({ fade: 0.35 });
    },
  },
  /** A rope with a loop in it goes round over a hat: wide, slow, and a little faster before it flies. */
  rope: {
    seconds: 3.7,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        turns = (t) => 1.9 * t + 0.13 * t * t,
        a = (u) => hill(u, 0.16, 0.22);
      for (const [f, q, lv] of [
        [560, 1.5, 0.8],
        [1250, 1.7, 0.4],
        [2900, 1.2, 0.1],
      ])
        for (const pan of [-1, 1])
          T.hiss(0, 3.5, {
            // it comes towards us on one side and goes away on the other
            f: (u, t) => f * (1 + 0.22 * Math.cos(TAU * turns(t)) + 0.1 * u),
            q,
            a: (u, t) =>
              lv * a(u) * (0.1 + 0.9 * (0.5 + 0.5 * Math.sin(TAU * turns(t))) ** 2.2) * (0.62 + 0.38 * pan * Math.cos(TAU * turns(t))),
            pan,
          });
      T.scatter(0.1, 3.3, 12, (t) => T.ring(t, r.range(500, 1300), 0.008, 0.02 * r(), { ph: r() * TAU })); // hemp
      T.done({ fade: 0.3, rise: 0.02, low: 90 });
    },
  },
  /** It lands. On the griddle, if all goes well: a soft slap, and the butter has something to say about it. */
  flapjack: {
    seconds: 1.15,
    make(T) {
      const { r } = T;
      T.modes(
        0,
        [
          [142, 0.06, 1],
          [236, 0.05, 0.8],
          [415, 0.035, 0.6],
          [760, 0.022, 0.4],
        ],
        0.9,
        { soft: 0.0022, rate: r.range(0.92, 1.08) },
      );
      T.hiss(0, 0.05, { type: 'lp', f: (u) => 2400 - 1700 * u, a: (u) => 0.8 * (1 - u) ** 2 });
      T.hiss(0.015, 1.05, { f: (u) => 6200 - 1500 * u, q: 0.6, a: (u) => 0.21 * Math.min(1, u * 18) * (1 - u) ** 2.2 });
      T.scatter(
        0.02,
        0.95,
        (u) => 420 * (1 - u) ** 1.4,
        (t) => {
          const a = 0.05 + 0.36 * r() ** 4;
          T.hiss(t, r.range(8e-4, 0.0024), { f: r.range(2400, 8400), q: 0.9, a: (u) => a * (1 - u) });
        },
      );
      T.done({ fade: 0.3 });
    },
  },
  '~griddle.1': { seconds: 7.4, slow: 2, stereo: true, make: griddle },
  '~griddle.2': { seconds: 5.6, slow: 2, stereo: true, make: griddle },
  /** Forty tons of steel, a bearing, and twenty below. */
  'wheel.creak': {
    seconds: 2.3,
    make(T) {
      const { r, rate } = T,
        x = new Float32Array(Math.ceil(2 * rate)),
        base = r.range(31, 40);
      let t = 0.02,
        held = 0.02;
      while (t < 1.95) {
        const u = t / 1.95,
          i = Math.round(t * rate);
        if (i < x.length) x[i] += held * 26 * hill(u, 0.3, 0.45) * r.range(0.6, 1.2);
        held = (1 / (base * (1 + 0.9 * Math.sin(Math.PI * u * 1.7) ** 2))) * r.range(0.8, 1.24);
        t += held;
      }
      T.drive(
        x,
        0,
        [
          [168, 0.3, 0.5],
          [291, 0.34, 0.9],
          [437, 0.3, 1],
          [702, 0.26, 0.8],
          [1130, 0.2, 0.7],
          [1790, 0.12, 0.5],
          [2740, 0.07, 0.3],
        ].map(([f, d, a]) => [f * r.range(0.98, 1.02), d, a]),
        1,
      );
      const f = r.range(610, 720);
      T.reed(0.25, 1.3, {
        f: (u) => f * (1 + 0.16 * hill(u, 0.4) + 0.02 * Math.sin(u * 31)),
        a: (u) => 0.09 * hill(u, 0.35) * hill(u, 0.3),
        g: 0.35,
        rough: 0.5,
      });
      T.sift('hp', 120).done({ fade: 0.4 });
    },
  },
  /** The bell at the top of the pole. The puck comes up, hits it, and bounces once. */
  'midway.bell': {
    seconds: 2.4,
    make(T) {
      const { r } = T,
        k = r.range(0.995, 1.005);
      for (const [t, a] of [
        [0, 1],
        [r.range(0.1, 0.14), 0.36],
      ]) {
        T.modes(
          t,
          [
            [1046, 1.9, 0.7],
            [1053, 1.7, 0.4],
            [2134, 1.2, 1],
            [2151, 1.1, 0.4],
            [3480, 0.7, 0.7],
            [5050, 0.4, 0.5],
            [6790, 0.22, 0.34],
            [8800, 0.1, 0.2],
          ].map(([hz, t60, lv]) => [hz, t60, lv * r.range(0.85, 1.15)]),
          0.6 * a,
          { rate: k, soft: 5e-5 },
        );
        T.modes(t, [[290, 0.05, 0.6], [610, 0.03, 0.4]], 0.6 * a, { soft: 4e-4 }); // prettier-ignore
        click(T, t, 0.3 * a, 4200);
      }
      T.done({ fade: 0.6 });
    },
  },
  '~calliope': {
    seconds: WALTZ_LENGTH + 0.3,
    slow: 4,
    make(T) {
      const { beat, tune, left, chords } = WALTZ;
      tune.forEach((bar, n) => {
        let t = n * 3 * beat;
        for (const [semi, beats] of bar) {
          if (semi != null) steam(T, t, beats * beat * 0.88, semi, 0.42);
          t += beats * beat;
        }
        const [low, chord] = chords[left[n]];
        steam(T, n * 3 * beat, beat * 0.7, low + 12, 0.34);
        for (const b of [1, 2]) for (const s of chord) steam(T, (n * 3 + b) * beat, beat * 0.42, s, 0.13);
      });
      T.wrap(0.3, { ring: true }).done({ fade: 0, rise: 0, low: 120 });
    },
  },
  /** Behind glass, an old rodeo announcer of papier-mache. A relay closes, a motor turns, a record begins to hiss, and before he says a word he clears his
   *  throat, as he always did. */
  'fortune.wake': {
    seconds: 2.7,
    make(T) {
      const { r } = T,
        F = r.range(94, 106);
      T.modes(0, [[640, 0.04, 1], [1490, 0.03, 0.8], [2900, 0.02, 0.5]], 0.5, { soft: 1.5e-4 }); // prettier-ignore
      click(T, 0, 0.3);
      T.reed(0.05, 2.5, {
        f: (u, t) => 74 * Math.min(1, 0.35 + t * 1.6) * (1 + 0.01 * Math.sin(TAU * 3.1 * t)),
        a: (u) => 0.03 * hill(u, 0.14, 0.3),
        g: 0.66,
        rough: 0.2,
      });
      T.hiss(0.4, 2.2, { f: 3300, q: 0.6, a: (u) => 0.02 * hill(u, 0.1, 0.2) });
      T.scatter(0.4, 2.4, 13, (t) => click(T, t, 0.1 * r() ** 2 + 0.02, r.range(1500, 4000), 0.002));
      // hr-hrmm. Hm
      const X = T.spare(2.7, false);
      for (const [t, L, k, a] of [
        [0.85, 0.2, 1.1, 0.7],
        [1.09, 0.46, 1, 1],
        [1.75, 0.24, 1.18, 0.6],
      ])
        X.voice(t, L, {
          f0: (u) => F * k * (1.12 - 0.3 * u),
          a: (u) => a * hill(u, 0.14, 0.5),
          breath: (u) => 0.7 - 0.5 * u,
          rough: (u) => 0.95 - 0.7 * u,
          open: 0.55,
          dark: 3600,
          mouth: (u) => [
            [330 + 220 * (1 - u), 130],
            [1080, 160],
            [2350, 240],
          ],
        });
      X.sift('hp', 380, 0.8).sift('lp', 2700, 0.9).warm(2.2); // out of a small loudspeaker
      T.lay(X.L, 0, 1.5);
      T.done({ fade: 0.4, low: 60 });
    },
  },
  card: {
    // stiff card out of a slot, and a snap when it is free
    seconds: 0.55,
    make(T) {
      const { r } = T,
        L = r.range(0.17, 0.23);
      T.hiss(0, L, { f: (u) => 1900 + 2600 * u, q: 0.9, a: (u) => 0.26 * hill(u, 0.55, 0.12) });
      T.scatter(0, L, 260, (t) => T.ring(t, r.range(1300, 4600), 0.004, 0.1 * r() ** 2, { ph: r() * TAU }));
      T.modes(L, [[610, 0.03, 1], [1240, 0.022, 0.8], [2380, 0.014, 0.6]], 0.55 * r.range(0.8, 1.1), { soft: 2e-4 }); // prettier-ignore
      click(T, L, 0.36, 3400, 0.005);
      T.modes(L + 0.05, [[610, 0.02, 0.4], [1420, 0.014, 0.3]], 0.3, { soft: 2e-4 }); // prettier-ignore
      T.done({ fade: 0.12 });
    },
  },
  /** Good for one ride: torn along the little holes, and one hears every one of them. */
  'ticket.tear': {
    seconds: 0.62,
    make(T) {
      const { r } = T,
        n = 17,
        L = r.range(0.24, 0.3);
      for (let i = 0; i < n; i++) {
        const t = 0.01 + L * (i / n) ** 0.8,
          a = r.range(0.5, 1);
        T.hiss(t, r.range(0.0018, 0.004), { f: r.range(2200, 6200), q: 0.7, a: (u) => a * (1 - u) });
        T.ring(t, r.range(900, 2300), 0.005, 0.24 * a, { ph: r() * TAU });
      }
      T.hiss(0, L + 0.04, { f: (u) => 2400 + 2300 * u, q: 0.7, a: (u) => 0.17 * hill(u, 0.5, 0.12) });
      T.hiss(L + 0.03, 0.2, { f: 1700, q: 0.8, a: (u, t) => 0.05 * hill(u, 0.2) * (0.5 + 0.5 * Math.sin(TAU * 22 * t)) }); // the two halves wave
      T.done({ fade: 0.14 });
    },
  },
  'ticket.drop': {
    // it flutters down, and is in
    seconds: 0.85,
    make(T) {
      const { r } = T,
        w = r.range(9, 12);
      T.hiss(0, 0.46, {
        f: (u) => 1500 + 500 * Math.sin(u * 14),
        q: 0.9,
        a: (u, t) => 0.13 * hill(u, 0.4, 0.4) * (0.3 + 0.7 * Math.sin(TAU * w * t) ** 2),
      });
      const t = 0.47;
      T.modes(t, [[176, 0.05, 1], [318, 0.04, 0.7], [690, 0.025, 0.4]], 0.6, { soft: 0.0016 }); // prettier-ignore
      T.scatter(
        t,
        t + 0.13,
        (u) => 460 * (1 - u) ** 2,
        (q) => T.ring(q, r.range(1100, 4600), 0.005, 0.24 * r() ** 2, { ph: r() * TAU }),
      );
      T.hiss(t, 0.05, { f: 1300, q: 0.7, a: (u) => 0.24 * (1 - u) ** 2 });
      T.done({ fade: 0.2 });
    },
  },
  /** Felt: two fingers on the brim, up, and back down on the hair. */
  'hat.tip': {
    seconds: 0.75,
    make(T) {
      const { r } = T;
      T.hiss(0, 0.2, { f: (u) => 1000 + 900 * u, q: 0.8, a: (u) => 0.24 * hill(u, 0.35, 0.4) });
      T.scatter(0, 0.18, 200, (t) => T.ring(t, r.range(900, 3200), 0.004, 0.05 * r(), { ph: r() * TAU }));
      T.hiss(0.22, 0.2, { f: 620, q: 0.7, a: (u) => 0.07 * hill(u, 0.5) });
      const t = r.range(0.42, 0.47);
      T.modes(t, [[118, 0.055, 1], [204, 0.045, 0.8], [365, 0.03, 0.5]], 0.62, { soft: 0.004 }); // prettier-ignore
      T.hiss(t, 0.1, { type: 'lp', f: (u) => 1500 - 1000 * u, a: (u) => 0.42 * (1 - u) ** 2 });
      T.done({ fade: 0.18 });
    },
  },
  /** The iron is hot, the board is dry. It hisses, it settles, and there it is for good. */
  brand: {
    seconds: 1.9,
    stereo: true,
    make(T) {
      const { r } = T;
      T.modes(0, [[96, 0.07, 1], [171, 0.055, 0.8], [330, 0.04, 0.5], [720, 0.02, 0.24]], 0.7, { soft: 0.0024, rate: r.range(0.95, 1.05) }); // prettier-ignore
      let g = 0.8;
      for (const pan of [-1, 1]) {
        T.hiss(0.02, 1.7, {
          f: (u) => 5600 - 2700 * u,
          q: 0.55,
          a: (u) => {
            g += 0.09 * (r.range(0.45, 1.15) - g);
            return 0.36 * g * Math.min(1, u * 40) * (1 - u) ** 2.6;
          },
          pan,
        });
        T.hiss(0.02, 1, { f: 1300, q: 0.7, a: (u) => 0.1 * Math.min(1, u * 20) * (1 - u) ** 2, pan });
      }
      T.scatter(
        0.03,
        1.7,
        (u) => 150 * (1 - u) ** 1.6 + 10 * (1 - u),
        (t) => {
          const a = 0.1 + 0.5 * r() ** 3;
          T.hiss(t, r.range(0.001, 0.003), { f: r.range(1500, 5600), q: 1, a: (u) => a * (1 - u), pan: r.range(-0.6, 0.6) });
        },
      );
      T.done({ fade: 0.4 });
    },
  },
};
