import { TAU, hill } from './dsp.js';

// Snow, ice, water, wind and fire.

/** Snow that gives way: hundreds of grains slide and break. Below ten degrees of frost it also squeaks, kyu, because the grains stick before they slip. */
export function crunch(T, at, seconds, a, { dense = 2600, low = 900, high = 7200, body = 1, squeak = 0 } = {}) {
  const { r } = T;
  T.scatter(
    at,
    at + seconds,
    (u) => dense * hill(u, 0.22, 0.78),
    (t) => T.ring(t, low * (high / low) ** r(), r.range(0.0015, 0.006), a * 0.16 * (r() ** 4 * 3 + 0.12), { ph: r() * TAU }),
  );
  T.hiss(at, seconds, { f: (u) => 2300 - 700 * u, q: 0.5, a: (u) => a * 0.075 * hill(u, 0.2, 0.75) });
  T.hiss(at, seconds * 0.8, { type: 'lp', f: 210, q: 0.8, a: (u) => a * 0.42 * body * hill(u, 0.18, 0.8) });
  if (squeak) {
    const f = r.range(620, 830),
      k = r.range(0.9, 1.2);
    T.voice(at + seconds * 0.12, seconds * 0.72, {
      f0: (u, t) => f * (k + 0.12 * Math.sin(u * 7) + 0.1 * Math.sin(t * 310)),
      a: (u) => a * squeak * hill(u, 0.3, 0.5),
      breath: 0.5,
      rough: 0.9,
      open: 0.4,
      dark: 6000,
      mouth: () => [
        [1500, 300],
        [2600, 400],
      ],
    });
  }
}

const even = (T) => T.done({ fade: 0, rise: 0, low: 20 });
// each ear hears its own air, or it sounds like a wall
const both = (T, fn) => {
  for (const pan of [-1, 1]) fn(pan, T);
};

export default {
  'step.snow': {
    seconds: 0.34,
    make(T) {
      const { r } = T,
        L = r.range(0.15, 0.2);
      crunch(T, 0.002, L, 1, { squeak: r() < 0.6 ? r.range(0.03, 0.09) : 0 });
      if (r() < 0.5) crunch(T, L * 0.7, 0.09, 0.4, { body: 0.3 });
      T.done({ fade: 0.08 });
    },
  },
  'horse.hoof': {
    // horn on packed snow with frozen ground beneath: a soft clop
    seconds: 0.42,
    make(T) {
      const { r } = T;
      T.modes(
        0,
        [
          [96, 0.09, 1],
          [167, 0.07, 0.8],
          [402, 0.05, 0.5],
          [655, 0.04, 0.55],
          [1080, 0.026, 0.34],
        ],
        1,
        { rate: r.range(0.94, 1.07), soft: 0.001 },
      );
      crunch(T, 0.004, 0.16, 0.7, { body: 0.8, dense: 1900 });
      T.done({ fade: 0.1 });
    },
  },
  'sheep.shake': {
    // ears first (they slap), then the fleece, then the snow comes down. The gesture runs at 6.6 swings a second
    seconds: 1.6,
    make(T) {
      const { r } = T;
      for (let i = 0; i < 13; i++) {
        const t = 0.06 + i / 13.2,
          a = hill((t - 0.02) / 1.02, 0.18, 0.5);
        T.hiss(t, 0.042, { type: 'lp', f: r.range(620, 1050), q: 1.1, a: (u) => a * 0.62 * Math.min(1, u * 6) * (1 - u) ** 2 });
        T.ring(t, r.range(180, 260), 0.03, a * 0.3, { soft: 0.003 });
      }
      T.hiss(0.1, 1.05, { f: 1250, q: 0.5, a: (u, t) => 0.12 * hill(u, 0.3, 0.5) * (0.4 + 0.6 * Math.abs(Math.sin(TAU * 6.6 * t))) });
      T.scatter(
        0.22,
        1.45,
        (u) => 900 * hill(u, 0.18, 0.8),
        (t) => T.ring(t, 1500 * 4.5 ** r(), r.range(0.002, 0.005), 0.05 * (0.2 + r() ** 3 * 2), { ph: r() * TAU }),
      );
      T.done({ fade: 0.2 });
    },
  },
  munch: {
    // small teeth, something crisp
    seconds: 0.95,
    make(T) {
      const { r } = T;
      let t = 0.01;
      for (let i = 0; i < 3; i++) {
        const a = r.range(0.6, 1);
        crunch(T, t, r.range(0.09, 0.13), a, { low: 520, high: 3400, dense: 620, body: 0.5 });
        T.hiss(t + 0.13, 0.05, { f: 850, q: 1.4, a: (u) => 0.07 * a * hill(u, 0.4) });
        t += r.range(0.25, 0.31);
      }
      T.done({ fade: 0.12 });
    },
  },

  /** A drop falls into still water. What sings is not the drop but the bubble it pulls under. */
  drop: {
    seconds: 0.7,
    make(T) {
      const { r } = T;
      T.hiss(0, 0.006, { f: 3600, q: 0.8, a: (u) => 0.12 * (1 - u) });
      T.bubble(r.range(0.012, 0.02), r.range(2.9, 3.7), 1, { rise: 0.09 });
      if (r() < 0.7) T.bubble(r.range(0.09, 0.14), r.range(1.6, 2.3), 0.28, { rise: 0.12 });
      if (r() < 0.4) T.bubble(r.range(0.2, 0.3), r.range(1.2, 1.7), 0.14, { rise: 0.1 });
      T.done({ fade: 0.2 });
    },
  },

  // ---- ice. A lake that freezes is a drum skin of glass; see chirp() in dsp.js for why it whistles.
  'ice.knock': {
    seconds: 0.8,
    make(T) {
      const { r } = T;
      T.modes(
        0,
        [
          [158, 0.17, 1],
          [243, 0.12, 0.65],
          [409, 0.075, 0.4],
          [760, 0.04, 0.2],
        ],
        1,
        { rate: r.range(0.95, 1.06), soft: 0.0011 },
      );
      T.chirp(0, { late: 0.011, top: 7000, low: 170, seconds: 0.3, t60: 0.26, a: 0.42 });
      T.chirp(0.075, { late: 0.05, top: 5000, low: 150, seconds: 0.6, t60: 0.6, a: 0.09 });
      T.done({ fade: 0.2 });
    },
  },
  'ice.answer': {
    // the same, from the other side
    seconds: 1.5,
    make(T) {
      const { r } = T;
      T.modes(
        0,
        [
          [118, 0.24, 1],
          [187, 0.18, 0.7],
          [305, 0.11, 0.32],
        ],
        1,
        { rate: r.range(0.96, 1.04), soft: 0.004 },
      );
      T.chirp(0.004, { late: 0.03, top: 900, low: 120, seconds: 0.5, t60: 0.4, a: 0.12 });
      T.sift('lp', 520, 0.8);
      let t = r.range(0.3, 0.4);
      for (let i = 0; i < 3; i++) {
        T.bubble(t, r.range(6.5, 10), 0.2 - 0.05 * i, { rise: 0.22 });
        t += r.range(0.09, 0.2);
      }
      T.done({ fade: 0.3 });
    },
  },
  'ice.crack': {
    seconds: 3,
    stereo: true,
    make(T) {
      const { r } = T;
      T.hiss(0, 0.012, { type: 'hp', f: 1500, a: (u) => 0.8 * (1 - u) ** 2 });
      T.modes(
        0,
        [
          [92, 0.25, 0.8],
          [141, 0.2, 0.6],
          [236, 0.12, 0.4],
        ],
        1,
        { soft: 0.0015 },
      );
      for (const [at, late, a, pan] of [
        [0, 0.02, 0.9, 0],
        [0.055, 0.07, 0.42, -0.6],
        [0.15, 0.16, 0.28, 0.65],
        [0.34, 0.34, 0.2, -0.3],
        [0.62, 0.6, 0.13, 0.4],
      ])
        T.chirp(at * r.range(0.8, 1.2), { late: late * r.range(0.8, 1.25), top: 6500, low: 95, seconds: 2.2, t60: 0.9 + late, a, pan });
      T.done({ fade: 0.6 });
    },
  },
  /** The lake by itself, at night: cracks far out, each one arriving as a long falling note, and a groan under them. */
  'ice.sing': {
    seconds: 8,
    slow: 2,
    stereo: true,
    make(T) {
      const { r } = T,
        n = r.int(4, 6);
      let t = 0.02;
      for (let i = 0; i < n; i++) {
        const late = r.range(0.35, 1.3),
          a = r.range(0.4, 1),
          pan = r.range(-0.8, 0.8);
        T.chirp(t, { late, top: r.range(1700, 3600), low: r.range(70, 130), seconds: 4.5, t60: r.range(2, 3.6), a, pan });
        if (r() < 0.6) T.chirp(t + late * 0.4, { late: late * 1.9, top: 1800, low: 80, seconds: 4.5, t60: 3, a: a * 0.4, pan: -pan });
        t += r.range(0.25, 1.2);
      }
      T.whistle(0.3, 5.5, {
        f: (u) => 88 - 26 * u + 6 * Math.sin(u * 9),
        a: (u) => 0.13 * hill(u, 0.4, 0.5),
        h2: 0.5,
        h3: 0.3,
        rasp: 0.5,
        breath: 0.1,
      });
      T.sift('lp', (u) => 2600 - 1700 * u, 0.6);
      T.done({ fade: 1.6, rise: 0.012 });
    },
  },

  // ---- air
  /** A roof lets go of its snow: a creak of thirty grains, the long hush of the slide, and the soft heavy landing. */
  'snow.slide': {
    seconds: 2.2,
    stereo: true,
    make(T) {
      const { r } = T,
        L = r.range(0.8, 1),
        end = 0.12 + L;
      T.scatter(0, 0.14, 240, (t) => T.ring(t, r.range(900, 3200), 0.004, 0.12 * r() ** 2, { ph: r() * TAU }));
      both(T, (pan) => {
        T.hiss(0.1, L + 0.14, { f: (u) => 700 + 2600 * u, q: 0.6, a: (u) => 0.3 * hill(u, 0.75, 0.22), pan });
        T.hiss(end - 0.02, 0.7, { type: 'lp', f: (u) => 420 - 260 * u, q: 0.7, a: (u) => 1.1 * Math.min(1, u * 14) * (1 - u) ** 2.4, pan });
        T.hiss(end, 1.1, { f: (u) => 3400 - 1500 * u, q: 0.5, a: (u) => 0.1 * Math.min(1, u * 20) * (1 - u) ** 3, pan });
      });
      T.modes(
        end,
        [
          [62, 0.16, 1],
          [97, 0.12, 0.7],
        ],
        0.7,
        { soft: 0.008 },
      );
      T.scatter(
        end,
        end + 0.8,
        (u) => 700 * (1 - u) ** 2,
        (t) => T.ring(t, 1200 * 5 ** r(), 0.004, 0.05 * r() ** 2, { ph: r() * TAU, pan: r.range(-0.8, 0.8) }),
      );
      T.done({ fade: 0.4 });
    },
  },
  gust: {
    seconds: 3.6,
    stereo: true,
    make(T) {
      const { r } = T,
        peak = r.range(0.32, 0.45),
        top = r.range(520, 760),
        w = [r.range(2.2, 3.1), r.range(4.6, 5.8)],
        uneven = (t) => 0.78 + 0.22 * Math.sin(TAU * w[0] * t) * Math.sin(TAU * w[1] * t + 1);
      both(T, (pan) => {
        const late = pan > 0 ? 0.09 : 0;
        // the body
        T.hiss(late, 3.4, {
          f: (u, t) => 170 + top * hill(u, peak) ** 1.4 * uneven(t + late),
          q: 1.5,
          a: (u, t) => 0.9 * hill(u, peak) ** 1.5 * uneven(t),
          pan,
        });
        T.hiss(late, 3.4, { f: (u) => 1300 + 1500 * hill(u, peak), q: 0.7, a: (u) => 0.16 * hill(u, peak) ** 2.2, pan }); // needles and twigs
        T.hiss(late, 3.4, { type: 'hp', f: 3800, a: (u) => 0.05 * hill(u, peak + 0.08) ** 2, pan }); // blown snow
      });
      // an edge somewhere begins to sing
      T.hiss(0.2, 3, { f: (u) => 610 + 420 * hill(u, peak) ** 1.3, q: 16, a: (u) => 0.28 * hill(u, peak) ** 3, pan: 0.3 });
      T.done({ fade: 0.6, rise: 0.05 });
    },
  },
  /** The globe is shaken. A kilogram of water starts to swing (the glass rocks at 1.18 Hz, see shake.system.js), air is caught and lets go
   *  in bubbles, and tens of thousands of flakes brush past the glass. */
  whoosh: {
    seconds: 5,
    stereo: true,
    make(T) {
      const { r } = T,
        rock = (t) => Math.cos(7.4 * t) * Math.exp(-0.75 * t);
      T.modes(
        0,
        [
          [57, 0.32, 1],
          [88, 0.24, 0.7],
          [131, 0.16, 0.35],
        ],
        0.75,
        { soft: 0.009 },
      );
      both(T, (pan) => {
        // from one side to the other
        T.hiss(0, 3.6, {
          type: 'lp',
          f: (u, t) => 150 + 330 * Math.abs(rock(t)),
          q: 1.1,
          a: (u, t) => 0.95 * Math.min(1, t / 0.05) * Math.max(0, 0.18 + 0.82 * pan * rock(t - 0.12)) * Math.exp(-0.9 * t),
          pan,
        });
        // the vortex turns
        T.hiss(0.02, 4.6, {
          f: (u, t) => 340 + 900 * hill(u, 0.16) + 240 * Math.sin(3.1 * t + pan),
          q: 0.9,
          a: (u, t) => 0.3 * hill(u, 0.12) ** 1.3 * (0.72 + 0.28 * pan * Math.sin(3.9 * t)),
          pan,
        });
        T.hiss(0.05, 4.8, {
          f: (u) => 5200 - 1500 * u,
          q: 0.8,
          a: (u, t) => 0.105 * hill(u, 0.17) ** 1.2 * (0.75 + 0.25 * pan * Math.sin(3.9 * t + 0.7)),
          pan,
        });
      });
      T.scatter(
        0.05,
        3.9,
        (u) => 420 * hill(u, 0.15) ** 1.5,
        (t) => T.ring(t, 2600 * 3.2 ** r(), r.range(0.004, 0.02), 0.022 * r() ** 2, { ph: r() * TAU, pan: r.range(-1, 1) }),
      );
      T.scatter(
        0.1,
        1.5,
        (u) => 26 * (1 - u) ** 1.5,
        (t) => T.bubble(t, r.range(3, 10), r.range(0.04, 0.17), { pan: r.range(-0.6, 0.6), rise: 0.16 }),
      );
      T.done({ fade: 1.2, rise: 0.004 });
    },
  },
  breath: {
    // haa, against a cold pane
    seconds: 1.15,
    make(T) {
      const { r } = T,
        g = r.range(0.95, 1.05),
        a = (u) => hill(u, 0.22, 0.75) * (0.9 + 0.1 * Math.sin(u * 23));
      for (const [f, q, lv] of [
        [640, 3, 1],
        [1190, 4.5, 0.55],
        [2480, 4, 0.3],
        [3650, 4, 0.16],
      ])
        T.hiss(0, 1.05, { f: (u) => f * g * (1 + 0.1 * hill(u, 0.3)), q, a: (u) => lv * a(u) });
      T.hiss(0, 1.05, { f: 1700, q: 0.4, a: (u) => 0.13 * a(u) });
      T.done({ fade: 0.15, rise: 0.01 });
    },
  },

  // ---- what the loops are made of. Two pieces of unequal length run side by side at unequal speeds, so together they do not come round.
  '~air.1': { seconds: 7.8, slow: 2, stereo: true, make: air },
  '~air.2': { seconds: 11.9, slow: 2, stereo: true, make: air },
  '~hush.1': { seconds: 7.4, make: hush },
  '~hush.2': { seconds: 5.3, make: hush },
  '~water.1': { seconds: 8.9, make: water },
  '~water.2': { seconds: 6.7, make: water },
  '~steam.1': { seconds: 6.9, make: steam },
  '~steam.2': { seconds: 5.3, make: steam },
  '~ember.1': { seconds: 10.7, make: ember },
  '~ember.2': { seconds: 7.9, make: ember },
  ...Object.fromEntries([1, 2, 3, 4].map((i) => [`~snap.${i}`, { seconds: 0.3, make: snap }])),
};

/** Pink noise: equal strength in every octave, as in moving air. */
function air(T) {
  T.each((x) => {
    let a = 0,
      b = 0,
      c = 0;
    const w = T.noise;
    for (let i = 0; i < x.length; i++) {
      const n = w();
      a = 0.99765 * a + n * 0.099046;
      b = 0.963 * b + n * 0.2965164;
      c = 0.57 * c + n * 1.0526913;
      x[i] = (a + b + c + n * 0.1848) * 0.2;
    }
  });
  even(T.wrap(0.5));
}
/** Falling snow makes almost no sound, and the word for that is shin-shin. What there is: flakes that touch flakes, high, dry and very small. */
function hush(T) {
  const { r } = T;
  T.scatter(0, T.seconds - 0.01, 150, (t) => T.ring(t, 2900 * 3.6 ** r(), r.range(0.003, 0.016), 0.05 + 0.5 * r() ** 7, { ph: r() * TAU }));
  T.hiss(0, T.seconds, { f: 4300, q: 0.7, a: (u, t) => 0.028 * (1 + 0.35 * Math.sin(t * 1.9)) });
  even(T.wrap(0.5));
}
/** A thread of water from a bamboo spout into a stone bowl. Nearly all of its sound is air: bubbles of half a millimetre to five, each singing its own note (Minnaert). */
function water(T) {
  const { r } = T;
  let busy = 1;
  T.scatter(0, T.seconds - 0.05, 150, (t) => {
    busy += 0.05 * (r.range(0.2, 1.8) - busy);
    if (r() > busy) return;
    const mm = 0.55 * 9 ** (r() ** 1.5);
    T.bubble(t, mm, 0.05 * mm ** 0.9 * r.range(0.2, 1), { rise: r.range(0.02, 0.22) });
  });
  T.hiss(0, T.seconds, { f: 2600, q: 0.5, a: (u, t) => 0.02 * (1 + 0.4 * Math.sin(t * 5.3) * Math.sin(t * 2.1)) });
  const x = T.L.slice();
  // and the bowl hums along
  T.drive(x, 0, [
    [412, 0.05, 0.022],
    [655, 0.04, 0.015],
  ]);
  even(T.wrap(0.4));
}
/** One snap of the fire: the coal splits, and crumbs fly after it. */
function snap(T) {
  const { r } = T;
  T.hiss(0, r.range(0.002, 0.005), { f: r.range(1400, 4200), q: 1, a: (u) => 1 - u });
  T.ring(0, r.range(260, 520), 0.024, 0.3, { soft: 0.0009 });
  const long = r.range(0.06, 0.16);
  T.scatter(
    0.008,
    long,
    (u) => 130 * (1 - u),
    (t) => {
      const a = 0.34 * r();
      T.hiss(t, 0.002, { f: r.range(2200, 6000), q: 1, a: (u) => a * (1 - u) });
    },
  );
  T.done({ fade: 0.05 });
}
/** A pot that is kept just below the boil: breath through a wooden lid, and slow round bubbles far down. */
function steam(T) {
  const { r } = T;
  let g = 0.5;
  T.hiss(0, T.seconds, {
    f: (u, t) => 3100 + 500 * Math.sin(t * 2.2),
    q: 0.7,
    a: () => {
      g += 0.06 * (r() - g);
      return 0.12 + 0.5 * g * g;
    },
  });
  T.hiss(0, T.seconds, { f: 760, q: 1.1, a: (u, t) => 0.05 * (1 + 0.6 * Math.sin(t * 3.4)) });
  T.scatter(0, T.seconds - 0.2, 7, (t) => T.bubble(t, r.range(5, 11), r.range(0.05, 0.22), { rise: 0.12 }));
  even(T.wrap(0.4));
}
/** Charcoal: a breath, a tick, a tick. The snaps are apart (~snap), because an ear would know them again; see Loop in voices.js. */
function ember(T) {
  const { r } = T;
  T.scatter(0, T.seconds - 0.1, 8, (t) => {
    const a = 0.05 + 0.22 * r() ** 3;
    T.hiss(t, r.range(0.0012, 0.004), { f: r.range(1200, 5200), q: 1, a: (u) => a * (1 - u) });
  });
  T.hiss(0, T.seconds, { type: 'lp', f: 130, q: 0.7, a: (u, t) => 0.11 * (1 + 0.5 * Math.sin(t * 6.1) * Math.sin(t * 2.7)) });
  T.hiss(0, T.seconds, { f: 2400, q: 0.4, a: 0.004 });
  even(T.wrap(0.4));
}
