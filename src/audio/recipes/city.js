import { TAU, hill, path } from './dsp.js';

// The town: a train that runs on wind, a tower with a lift in it and a flame on top, and what goes up over it at midnight.

/** The gong of a crossing: a saucer of cast steel with a hammer behind it. Two of its notes lie close together, and that is what makes it a warning. */
const GONG = [
  [1, 0.5, 1],
  [1.09, 0.42, 0.6],
  [2.31, 0.3, 0.7],
  [2.74, 0.24, 0.45],
  [4.2, 0.14, 0.4],
  [5.9, 0.08, 0.25],
  [8.1, 0.04, 0.15],
];
function gong(T, t, hz, a = 1) {
  const { r } = T;
  T.modes(
    t,
    GONG.map(([q, t60, lv]) => [hz * q, t60, lv * r.range(0.85, 1.15)]),
    a,
    { soft: 7e-5 },
  );
  T.hiss(t, 0.004, { f: 5200, q: 0.7, a: (u) => 0.22 * a * (1 - u) });
  T.modes(t, [[310, 0.03, 0.2]], a, { soft: 0.0006 }); // the box it is screwed to
}

/** Gas that burns: it does not hiss, it beats, a dozen times a second and never twice alike. */
function burn(T, at, seconds, a, { deep = 1, pan = 0, slow = 1 } = {}) {
  const { r } = T;
  let g = 0.6,
    to = 0.6;
  const beat = () => {
    if (r() < 0.055 * slow) to = r.range(0.25, 1.25);
    g += 0.2 * (to - g);
    return g;
  };
  T.hiss(at, seconds, {
    type: 'lp',
    f: () => 95 + 120 * g,
    q: 0.9,
    a: (u, t) => 1.1 * deep * (typeof a === 'function' ? a(u, t) : a) * beat(),
    pan,
  });
  T.hiss(at, seconds, { f: () => 330 + 260 * g, q: 0.7, a: (u, t) => 0.42 * (typeof a === 'function' ? a(u, t) : a) * g, pan });
  T.hiss(at, seconds, { f: 1500, q: 0.6, a: (u, t) => 0.07 * (typeof a === 'function' ? a(u, t) : a) * g ** 2, pan });
}

/** The city at night from across the river: a road that is never quite empty, and air going round tall corners. */
function hum(T) {
  const { r } = T;
  for (const pan of [-1, 1]) {
    const w = r.range(0.21, 0.34);
    T.hiss(0, T.seconds, {
      type: 'lp',
      f: (u, t) => 210 + 50 * Math.sin(TAU * w * t + pan),
      q: 0.8,
      a: (u, t) => 0.4 * (1 + 0.25 * Math.sin(TAU * 0.7 * w * t)),
      pan,
    });
    T.hiss(0, T.seconds, { f: 560, q: 0.6, a: 0.05, pan });
  }
  for (const [hz, a] of [
    [60, 0.016],
    [120, 0.017],
    [180, 0.006],
  ])
    T.whistle(0, T.seconds, { f: hz, a, breath: 0 });
  // cars pass, a long way off
  T.scatter(0, T.seconds - 2.5, 0.5, (t) =>
    T.hiss(t, r.range(2, 3.6), { f: r.range(500, 900), q: 0.7, a: (u) => 0.1 * r.range(0.8, 1) * hill(u, 0.45), pan: r.range(-0.7, 0.7) }),
  );
  T.wrap(0.8).done({ fade: 0, rise: 0, low: 34 });
}

export default {
  /** The train says that it is coming: ding, ding. */
  'train.bell': {
    seconds: 1.05,
    make(T) {
      const hz = 742 * T.r.range(0.997, 1.003);
      gong(T, 0, hz);
      gong(T, 0.34, hz, 0.92);
      T.done({ fade: 0.25 });
    },
  },
  /** Fifty tonnes set off without an engine. What one hears is the current: it is chopped into pieces, the pieces come faster and faster, and the motors
   *  sing along, a step higher at every gear that is not there. Then only the wheels are left, and the wires. */
  'train.pass': {
    seconds: 5.4,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        // the electronics count in steps, the wheels do not
        speed = path([0, 0.04], [0.55, 0.78], [0.8, 0.97], [1, 1]),
        loud = path([0, 0], [0.07, 0.5], [0.42, 1], [0.62, 0.82], [1, 0]),
        way = path([0, -0.55], [0.45, 0], [1, 0.85]);
      const pans = 5; // it goes by from left to right: short pieces of tape, each a little further on
      for (let i = 0; i < pans; i++) {
        const mid = (i + 0.5) / pans,
          // each piece fades over into the next one; the first and the last keep what lies outside
          share = (u) => ((i === 0 && u < mid) || (i === pans - 1 && u > mid) ? 1 : Math.max(0, 1 - Math.abs(u - mid) * pans)),
          pan = way(mid);
        const L = 5.3;
        // the motors
        T.reed(0, L, { f: (u) => 88 + 520 * speed(u), a: (u) => 0.085 * loud(u) * share(u), g: 0.42, pan });
        T.reed(0, L, { f: (u) => (88 + 520 * speed(u)) * 1.52, a: (u) => 0.05 * loud(u) * share(u) * (1 - 0.6 * u), g: 0.3, pan });
        // the chopper: it holds a note, changes over and climbs
        T.whistle(0, L, {
          f: (u) => {
            const v = speed(u);
            return v < 0.22 ? 415 : v < 0.45 ? 415 + (v - 0.22) * 1500 : v < 0.68 ? 560 + (v - 0.45) * 1300 : 700 + (v - 0.68) * 900;
          },
          a: (u) => 0.06 * loud(u) * share(u) * (1 - 0.75 * u),
          h2: 0.45,
          h3: 0.3,
          breath: 0,
          pan,
        });
        // wheels on welded rail, and the air they push along
        T.hiss(0, L, {
          type: 'lp',
          f: (u) => 130 + 260 * speed(u),
          q: 0.8,
          a: (u) => 0.62 * loud(u) * share(u) * (0.35 + 0.65 * speed(u)),
          pan,
        });
        T.hiss(0, L, { f: (u) => 700 + 1100 * speed(u), q: 0.7, a: (u) => 0.12 * loud(u) * share(u) * speed(u), pan });
      }
      // over the switch: four cars, two trucks each
      for (let i = 0; i < 6; i++) {
        const t = 1.15 + 0.62 * i ** 0.82 + 0.1 * (i % 2),
          u = t / 5.3;
        for (const d of [0, 0.075])
          T.modes(
            t + d,
            [
              [118, 0.09, 1],
              [236, 0.07, 0.7],
              [640, 0.04, 0.4],
              [1450, 0.02, 0.22],
            ],
            0.24 * loud(u),
            { soft: 0.0012, pan: way(u), rate: r.range(0.95, 1.05) },
          );
      }
      T.hall({ t60: 0.9, wet: 0.16, dark: 1800, late: 0.03, size: 40 });
      T.done({ fade: 1, rise: 0.05, low: 45 });
    },
  },
  /** A freight train out on the prairie calls at a crossing: long, long, short, long. Five chimes in a chord of B with a sixth, as the road engines carry them.
   *  From this far away the wind plays with it, and the coulees hand it on. */
  'train.far': {
    seconds: 13.5,
    slow: 4,
    make(T) {
      const { r } = T,
        chimes = [311.1, 370, 415.3, 493.9, 622.3].map((hz) => hz * 2 ** (r.range(-7, 7) / 1200)),
        w = r.range(0.35, 0.6);
      let t = 0.05;
      for (const [long, rest] of [
        [2.1, 1.15],
        [2, 1.15],
        [0.55, 1.05],
        [2.8, 0],
      ]) {
        const from = t,
          all = long + 0.3;
        chimes.forEach((hz, i) =>
          T.reed(from + 0.012 * i, all, {
            f: (u, s) => hz * (1 - 0.03 * Math.exp(-s / 0.07) - 0.025 * Math.max(0, (s - long) / 0.3) ** 2),
            a: (u, s) =>
              (0.2 - 0.022 * i) *
              Math.min(1, s / 0.09) *
              Math.min(1, Math.max(0, (all - s) / 0.3)) ** 1.5 *
              (0.8 + 0.2 * Math.sin(TAU * w * (from + s) + i)),
            g: 0.62,
            breath: 0.05,
            ph: r(),
          }),
        );
        t += long + rest;
      }
      T.sift('lp', 1300, 0.6).hall({ t60: 1.7, wet: 0.3, dark: 800, late: 0.09, size: 90 }).done({ fade: 2, rise: 0.02 });
    },
  },
  /** Doors: air is let out of a cylinder, two leaves roll along their rail and meet on rubber. */
  'train.doors': {
    seconds: 1.5,
    make(T) {
      const { r } = T;
      T.hiss(0, 0.3, { f: (u) => 3600 - 1500 * u, q: 0.8, a: (u) => 0.5 * Math.min(1, u * 14) * (1 - u) ** 1.6 });
      T.modes(0.012, [[402, 0.03, 0.6], [1150, 0.02, 0.4]], 0.7, { soft: 0.0006 }); // prettier-ignore
      T.hiss(0.2, 0.75, {
        type: 'lp',
        f: (u) => 360 + 420 * hill(u, 0.4),
        q: 1.3,
        a: (u, t) => 0.5 * hill(u, 0.25, 0.3) * (0.8 + 0.2 * Math.sin(TAU * 23 * t)),
      });
      T.hiss(0.2, 0.75, { f: 1900, q: 1.2, a: (u) => 0.05 * hill(u, 0.35, 0.3) });
      const t = 0.95 * r.range(0.98, 1.02);
      T.modes(
        t,
        [
          [92, 0.09, 1],
          [171, 0.07, 0.8],
          [340, 0.04, 0.5],
          [820, 0.022, 0.3],
        ],
        0.9,
        { soft: 0.0022 },
      );
      T.hiss(t, 0.1, { type: 'lp', f: 900, a: (u) => 0.3 * (1 - u) ** 2 });
      T.done({ fade: 0.2, rise: 0.002 });
    },
  },

  /** The lift in the shaft of the Tower, on its way up: a rope runs over a wheel far above, and the cabin hums a little higher the faster it goes. */
  lift: {
    seconds: 3.6,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        run = path([0, 0], [0.32, 0.62], [0.72, 1], [0.9, 0.98], [1, 0.9]),
        a = (u) => hill(u, 0.24, 0.3) ** 0.9,
        w = r.range(5.4, 6.4);
      for (const side of [-1, 1])
        for (const [q, lv] of [
          [1, 1],
          [1.5, 0.5],
          [2, 0.36],
          [3.01, 0.14],
          [4.02, 0.08],
        ])
          T.whistle(0, 3.5, {
            f: (u, t) => (118 + 148 * run(u)) * q * (1 + side * 0.0017) * (1 + 0.0025 * Math.sin(TAU * w * t)),
            a: (u, t) => 0.16 * lv * a(u) * (1 + 0.1 * Math.sin(TAU * w * t + side)),
            h2: 0.16,
            h3: 0.05,
            breath: 0,
            pan: side * 0.45,
          });
      for (const pan of [-1, 1]) {
        T.hiss(0, 3.5, { f: (u) => 260 + 420 * run(u), q: 1.4, a: (u) => 0.1 * a(u), pan }); // the shaft breathes
        T.hiss(0, 3.5, { f: (u) => 1500 + 900 * run(u), q: 1, a: (u) => 0.012 * a(u), pan });
      }
      // a brake lets go before it, joints in the rail tick by
      T.modes(0.05, [[180, 0.06, 0.5], [420, 0.04, 0.35], [960, 0.02, 0.2]], 0.34, { soft: 0.0014 }); // prettier-ignore
      for (let t = 0.7; t < 2.9; t += 0.36 / (0.55 + 0.6 * run(t / 3.5))) T.modes(t, [[330, 0.03, 0.3], [790, 0.018, 0.16]], 0.13, { soft: 0.0009 }); // prettier-ignore
      T.hall({ t60: 1.1, wet: 0.3, dark: 1700, late: 0.015, size: 22 });
      T.done({ fade: 0.5, rise: 0.02, low: 70 });
    },
  },

  /** The burner on the crown of the Tower. Gas first, a cold hiss that grows; then it catches, and a ball of air as big as a house is pushed aside: one
   *  feels that more than one hears it. What follows is the flame itself, beating, and it settles into the loop called fire. */
  flame: {
    seconds: 3.4,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        on = 0.56; // it catches
      for (const pan of [-1, 1]) {
        T.hiss(0, on + 0.06, {
          f: (u) => 3300 - 900 * u,
          q: 0.7,
          a: (u) => 0.13 * Math.min(1, u * 9) * (0.45 + 0.55 * u) * (u > 0.94 ? (1 - u) / 0.06 : 1),
          pan,
        });
        T.hiss(0, on + 0.06, { type: 'hp', f: 6000, a: (u) => 0.025 * (0.3 + 0.7 * u) * (u > 0.94 ? (1 - u) / 0.06 : 1), pan });
      }
      // two sparks, and the second one does it
      for (const t of [0.24, 0.49]) T.hiss(t, 0.003, { f: r.range(3200, 4800), q: 0.9, a: (u) => 0.4 * (1 - u) });
      // the push. Its upper notes are for small speakers: the ear puts the low one under them by itself
      T.modes(
        on,
        [
          [38, 0.62, 1],
          [57, 0.46, 0.9],
          [79, 0.34, 0.75],
          [118, 0.24, 0.5],
          [176, 0.16, 0.34],
        ],
        0.95,
        { soft: 0.022, bend: 0.5, sink: 0.09 },
      );
      for (const pan of [-1, 1]) {
        T.hiss(on - 0.02, 0.95, {
          type: 'lp',
          f: (u) => 1150 * (1 - u) ** 2.4 + 130,
          q: 0.8,
          a: (u) => 1.15 * Math.min(1, u / 0.05) ** 1.5 * (1 - u) ** 1.9,
          pan,
        });
        T.hiss(on, 0.7, { f: (u) => 2100 - 1300 * u, q: 0.6, a: (u) => 0.14 * Math.min(1, u / 0.07) * (1 - u) ** 2.2, pan });
        burn(T, on + 0.12, 2.6, (u, t) => 0.52 * Math.min(1, t / 0.25) * (1 - u) ** 1.35, { pan });
      }
      T.warm(1.5).done({ fade: 0.8, rise: 0.01, low: 30 });
    },
  },
  /** Its small sister, a torch for one hand. */
  torch: {
    seconds: 1.7,
    make(T) {
      const { r } = T,
        on = 0.16;
      T.hiss(0, on + 0.03, { f: 3800, q: 0.8, a: (u) => 0.1 * u });
      T.modes(
        on,
        [
          [84, 0.2, 1],
          [139, 0.15, 0.8],
          [221, 0.1, 0.5],
        ],
        0.6,
        { soft: 0.009, bend: 0.4, sink: 0.05, rate: r.range(0.95, 1.05) },
      );
      T.hiss(on, 0.42, { type: 'lp', f: (u) => 1700 * (1 - u) ** 2 + 240, q: 0.8, a: (u) => 0.85 * Math.min(1, u / 0.06) * (1 - u) ** 2 });
      burn(T, on + 0.05, 1.4, (u) => 0.4 * hill(u, 0.12, 0.86), { deep: 0.6, slow: 1.7 });
      T.warm(1.2).done({ fade: 0.35, rise: 0.004, low: 45 });
    },
  },

  // ---- over the roofs, at midnight. The light is there at once, the sound a little later: whoever calls these lets them wait (city/fireworks.system.js)
  'firework.launch': {
    seconds: 1.7,
    stereo: true,
    make(T) {
      const { r } = T;
      // out of the pipe
      T.modes(
        0,
        [
          [64, 0.2, 1],
          [101, 0.15, 0.8],
          [188, 0.09, 0.5],
          [340, 0.05, 0.28],
        ],
        0.9,
        { soft: 0.0042, bend: 0.4 },
      );
      T.hiss(0, 0.16, { type: 'lp', f: (u) => 1500 - 1100 * u, a: (u) => 0.7 * Math.min(1, u * 14) * (1 - u) ** 2 });
      const hz = r.range(1500, 2100),
        L = r.range(1.15, 1.4),
        wob = r.range(17, 26);
      T.hiss(0.05, L, { f: (u) => 1300 + 1900 * u, q: 1.4, a: (u) => 0.24 * hill(u, 0.14, 0.75) });
      T.whistle(0.09, L, {
        f: (u, t) => hz * (0.72 + 0.62 * u - 0.12 * u * u) * (1 + 0.012 * Math.sin(TAU * wob * t)),
        a: (u) => 0.07 * hill(u, 0.2, 0.7),
        rasp: 0.5,
        breath: 0.2,
        h2: 0.1,
      });
      T.done({ fade: 0.35 });
    },
  },
  'firework.burst': {
    seconds: 3.2,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        k = r.range(0.88, 1.14);
      T.modes(
        0,
        [
          [41, 0.55, 1],
          [66, 0.42, 1],
          [97, 0.3, 0.8],
          [152, 0.2, 0.5],
          [243, 0.12, 0.3],
        ],
        1,
        { rate: k, soft: 0.0035, bend: 0.35, sink: 0.05 },
      );
      for (const pan of [-1, 1]) {
        T.hiss(0, 0.9, {
          type: 'lp',
          f: (u) => 2600 * (1 - u) ** 3 + 170,
          q: 0.7,
          a: (u) => 1.25 * Math.min(1, u * 160) * (1 - u) ** 3.2,
          pan,
        });
        // the houses give it back, one street after the other
        for (const [t, a] of [
          [0.19, 0.3],
          [0.43, 0.22],
          [0.8, 0.14],
        ])
          T.hiss(t * r.range(0.8, 1.2), 1.1, {
            type: 'lp',
            f: (u) => 520 - 330 * u,
            q: 0.7,
            a: (u) => a * hill(u, 0.09, 0.9),
            pan: pan * 0.9,
          });
      }
      T.hall({ t60: 2.6, wet: 0.24, dark: 700, late: 0.12, size: 160 });
      T.warm(1.25).done({ fade: 0.9, rise: 0.001, low: 32 });
    },
  },
  'firework.crackle': {
    // gold that comes down slowly and goes off in a thousand small ways
    seconds: 2.4,
    stereo: true,
    make(T) {
      const { r } = T;
      T.scatter(
        0,
        2.15,
        (u) => 260 * hill(u, 0.24, 0.7) ** 1.2,
        (t) => {
          const a = 0.1 + 0.75 * r() ** 3,
            pan = r.range(-0.9, 0.9);
          T.hiss(t, r.range(0.0012, 0.003), { f: r.range(1800, 6500), q: 0.8, a: (u) => a * (1 - u), pan });
          T.ring(t, r.range(700, 2400), 0.008, 0.2 * a, { ph: r() * TAU, pan });
        },
      );
      for (const pan of [-1, 1]) T.hiss(0, 2.2, { f: 3600, q: 0.5, a: (u) => 0.022 * hill(u, 0.3, 0.6), pan });
      T.hall({ t60: 1.2, wet: 0.3, dark: 2400, late: 0.06, size: 110 });
      T.done({ fade: 0.4 });
    },
  },

  '~hum.1': { seconds: 9.8, slow: 4, stereo: true, make: hum },
  '~hum.2': { seconds: 7.7, slow: 4, stereo: true, make: hum },
};
export { burn };
