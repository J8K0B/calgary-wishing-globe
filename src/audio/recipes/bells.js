import { rng } from '../../core/random.js';
import { TAU, dB, hill } from './dsp.js';

// Bronze, brass and glass.
//
// The bonshō (梵鐘), the bell of a temple. It hangs still and a log is swung against it, so there is no clapper and no clang: the
// hemp-ended log stays in touch for some seven milliseconds and wakes little above 300 Hz. A bell maker hears three things in the
// tone: atari, the blow; oshi, the push, the full tone of the first seconds; okuri, the long sending-off, in which the bell
// breathes, because no casting is perfectly round and every mode of the wall is really two, a fraction of a hertz apart.
// The modes of a thick-lipped barrel lie roughly as those of a ring, m (m^2 - 1) / sqrt(m^2 + 1): 1, 2.8, 5.4, 8.8 for 4, 6, 8, 10
// nodes, a little closer at the bottom because the crown holds the wall. The great bell of Gyeongju, measured many times, has 64
// and 168 Hz (1 : 2.63) with beats of 2.8 and 9 seconds. Ours is tuned to C: 65.4 and 171 Hz.
const HUM = 65.41;
const BONSHO = [
  // ratio to the hum, seconds to fall by 60 dB, level in dB, split of the pair in Hz
  [1, 44, 0, 0.34],
  [2.61, 31, 1, 0.21],
  [3.43, 16, -6, 0.62],
  [4.71, 19, -3, 0.47],
  [5.52, 12, -8, 0.9],
  [7.18, 12, -6.5, 0.73],
  [7.74, 8, -12, 1.3],
  [9.06, 7.5, -11, 1.1],
  [10.2, 8, -10, 1.45],
  [11.9, 5.2, -14, 1.7],
  [13.5, 5, -13.5, 1.2],
  [15.6, 3.6, -16, 2.2],
  [17.3, 3.4, -16, 1.9],
  [19.8, 2.4, -18, 2.8],
  [22.4, 2, -19, 2.4],
  [25.1, 1.5, -21, 3.3],
  [28.3, 1.2, -22, 3.1],
  [31.9, 0.9, -24, 4],
];
/** One stroke. k scales the pitch, hard 0..1 how firmly the log is swung, long stretches the decay. */
function stroke(T, at, { k = 1, hard = 0.6, a = 1, long = 1, side = 0, top = 99 }) {
  const { r } = T,
    soft = 0.0085 - 0.0035 * hard;
  for (let i = 0; i < Math.min(top, BONSHO.length); i++) {
    const [ratio, t60, lv, split] = BONSHO[i],
      hz = HUM * k * ratio,
      away = i ? 0.3 : 0.16,
      // where the log meets the wall decides how the pair shares the blow. Never evenly: the bell breathes, it does not stop
      part = i ? r.range(0.17, 0.33) : r.range(0.33, 0.39),
      lean = r() < 0.5 ? part : 1 - part,
      ph = r() * TAU;
    const lift = a * dB(lv) * (1 + (1.7 * hz * 0.006) ** 2) * (i > 7 ? 0.6 + 0.8 * hard : 1); // the levels above are those one hears after a middling blow
    T.ring(at, hz - split / 2, t60 * long, lift * lean, { soft, ph, pan: side - away });
    T.ring(at, hz + split / 2, t60 * long * 0.97, lift * (1 - lean), { soft, ph: ph + 0.4 * (r() - 0.5), pan: side + away });
  }
  // the log itself: end grain wrapped in hemp, and the beam it hangs from
  T.modes(
    at,
    [
      [88, 0.16, 0.9],
      [143, 0.13, 0.6],
      [236, 0.09, 0.42],
      [392, 0.06, 0.2],
    ],
    a * (0.7 + 0.5 * hard),
    { soft: 0.004, pan: side },
  );
  T.hiss(at, 0.09, { type: 'lp', f: (u) => 620 - 380 * u, q: 0.6, a: (u) => a * 0.55 * (1 - u) ** 3 * Math.min(1, u * 14), pan: side });
}

// Suzu (鈴): a hollow ball of thin brass, pressed in two halves, with a slit below and one pellet of iron inside. It is a dull and
// clattering thing: seams and slit take the ring out of it within a quarter of a second. What one hears is the pellet, so the
// pellet is what is computed: a point under gravity in a shell that is shaken by the rope, bouncing off the wall.
const SUZU = (() => {
  const r = rng('suzu');
  return [548, 692, 871, 1012, 1208, 1390, 1645, 1838, 2110, 2395, 2690, 3060, 3420, 3890, 4350, 5020, 5760, 6600].map((hz, i) => ({
    hz: hz * r.range(0.985, 1.015),
    t60: 0.52 / (1 + i * 0.16),
    a: dB(-0.9 * i) * r.range(0.6, 1.2),
    m: 1 + (i % 5),
    turn: r() * TAU,
  }));
})();
/** Where the pellet strikes: [{ t, v, at: angle on the wall }]. swing(t) -> acceleration of the shell, in shell radii. */
function pellet(r, seconds, swing, { bounce = 0.5, gravity = 60, roll = 0.4 } = {}) {
  const hits = [],
    h = 1 / 4000;
  let x = r.range(-0.2, 0.2),
    y = -0.9,
    vx = 0,
    vy = 0;
  for (let t = 0; t < seconds; t += h) {
    const [ax, ay] = swing(t);
    vx += -ax * h;
    vy += (-gravity - ay) * h;
    x += vx * h;
    y += vy * h;
    const d = Math.hypot(x, y);
    if (d < 1) continue;
    const nx = x / d,
      ny = y / d,
      v = vx * nx + vy * ny;
    x = nx * 0.9999;
    y = ny * 0.9999;
    if (v <= 0) continue;
    const e = v > 1.4 ? bounce : 0,
      tx = vx - v * nx,
      ty = vy - v * ny;
    vx = tx * 0.985 - e * v * nx;
    vy = ty * 0.985 - e * v * ny;
    if (v > 0.55) hits.push({ t, v, at: Math.atan2(ny, nx) });
    else if (r() < roll * Math.hypot(tx, ty) * h * 9) hits.push({ t, v: 0.25 + 0.05 * Math.hypot(tx, ty), at: Math.atan2(ny, nx) }); // rolls along the seam
  }
  return hits;
}
function jaran(T, at, seconds, power, f = 4.4) {
  const { r } = T,
    w = TAU * f * r.range(0.93, 1.08),
    ph = r.range(-0.3, 0.3),
    calm = 0.42 * seconds;
  // jaran, jaran: some forty blows, in bursts, one burst to a swing
  const hits = pellet(
    r,
    seconds,
    (t) => {
      const e = power * 2400 * Math.exp(-((t / calm) ** 1.4));
      return [e * Math.sin(w * t + ph), 0.8 * e * Math.sin(2.13 * w * t + 1)];
    },
    { bounce: 0.78, roll: 1.2 },
  );
  for (const { t, v, at: where } of hits) {
    const hard = Math.min(1.5, v / 46);
    // each mode answers only where the wall can move
    for (const s of SUZU)
      T.ring(at + t, s.hz, s.t60, 0.5 * hard ** 1.15 * s.a * (0.3 + 0.7 * Math.cos(s.m * where + s.turn)), {
        soft: 0.00022 / (0.5 + hard),
      });
    T.ring(at + t, 236, 0.05, 0.16 * hard, { soft: 0.0015 });
    T.hiss(at + t, 0.004, { f: 5200, q: 0.8, a: (u) => 0.16 * hard * (1 - u) });
  }
}

// A small wind bell of cast bronze, the kind that hangs from the corners of a pagoda (fūtaku, 風鐸): thin, high, soon over.
// It is also played as an instrument (the little gates sing with it), so its first partial is clear: G6.
const FUTAKU = [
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
const BEADS = (() => {
  const r = rng('horse bells');
  return Array.from({ length: 9 }, () => {
    const hz = r.range(2900, 4700);
    return [
      [hz, 0.16, 1],
      [hz * r.range(1.42, 1.56), 0.11, 0.7],
      [hz * r.range(2.05, 2.3), 0.07, 0.4],
      [hz * r.range(2.8, 3.1), 0.04, 0.2],
    ];
  });
})();
function futaku(T, at, a, k = 1, soft = 7e-5) {
  const { r } = T;
  for (const [q, t60, lv, split] of FUTAKU) {
    const lean = r.range(0.3, 0.7),
      hz = G6 * k * q,
      lift = a * dB(lv + r.range(-2, 2));
    T.ring(at, hz - split / 2, t60, lift * lean, { soft });
    if (split) T.ring(at, hz + split / 2, t60 * 0.9, lift * (1 - lean), { soft });
  }
  T.hiss(at, 0.006, { f: 7000, q: 0.7, a: (u) => a * 0.12 * (1 - u) });
}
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
  'bell.temple': {
    seconds: 21,
    slow: 4,
    stereo: true,
    make(T) {
      stroke(T, 0, { hard: 0.35 + 0.5 * T.r() });
      T.warm(0.7).done({ fade: 9, rise: 0.001, low: 24 });
    },
  },
  /** The hundred and eighth stroke: a larger bell, struck with the whole swing of the log. Then the valley answers: the mountain first,
   *  after it other temples, far away, each with its own bell and none of them quite on time. */
  'bell.108': {
    seconds: 27,
    slow: 4,
    stereo: true,
    make(T) {
      const { r } = T;
      stroke(T, 0, { k: 0.84, hard: 1, long: 1.2 });
      const far = new T.constructor(27, T.rate, true, r() * 1e9);
      stroke(far, 1.7, { k: 0.84, a: 0.17, hard: 0, side: 0.55, top: 7 });
      stroke(far, 2.9, { k: 0.84, a: 0.1, hard: 0, side: -0.6, top: 5 });
      for (const [t, k, a, side] of [
        [5.2, 1.335, 0.105, -0.7],
        [8.1, 1.12, 0.075, 0.72],
        [10.9, 1.498, 0.06, 0.2],
        [13.6, 1.335, 0.05, -0.65],
      ])
        stroke(far, t + r.range(-0.25, 0.25), { k, a, hard: 0.2, side, top: 8, long: 0.8 });
      far.sift('lp', 640, 0.6);
      T.each((x) => {
        const y = x === T.L ? far.L : far.R;
        for (let i = 0; i < x.length; i++) x[i] += y[i];
      });
      T.warm(0.75).done({ fade: 9, rise: 0.001, low: 22 });
    },
  },
  'bell.suzu': {
    seconds: 1.75,
    make(T) {
      jaran(T, 0, 1.3, T.r.range(0.9, 1.1));
      T.done({ fade: 0.3 });
    },
  },
  /** The horse's bells, a dozen of them on a cord, each no bigger than a hazelnut: shan, shan. */
  'bell.bead': {
    seconds: 0.95,
    make(T) {
      const { r } = T,
        beads = BEADS;
      for (const swing of [0, r.range(0.2, 0.27)])
        for (const b of beads)
          for (let k = 0, t = swing + Math.abs(r.gauss()) * 0.022; k < 3; k++, t += r.range(0.018, 0.06)) {
            const a = (swing ? 0.6 : 1) * 0.5 ** k * r.range(0.3, 1);
            b.forEach(([hz, t60, lv]) => T.ring(t, hz, t60, a * lv * r.range(0.5, 1.2), { soft: 3e-5 }));
          }
      T.done({ fade: 0.2 });
    },
  },
  'bell.small': {
    seconds: 1.9,
    make(T) {
      // the clapper comes back once or twice
      const { r } = T;
      futaku(T, 0, 1);
      let t = r.range(0.085, 0.15),
        a = r.range(0.4, 0.65);
      for (let i = 0; i < 2; i++) {
        futaku(T, t, a, 1, 1e-4);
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
  /** A copper coin of five yen, 22 mm of brass with a hole: struck in the air, landing on wood, and falling through the bars onto its elders. */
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
          [5630, 0.6, 1],
          [5668, 0.55, 0.6],
          [9120, 0.3, 0.5],
          [12900, 0.14, 0.24],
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
  'coin.box': {
    seconds: 1.5,
    make(T) {
      const { r } = T;
      let t = 0;
      for (let i = 0; i < 3; i++) {
        coin(T, t, 0.6 - 0.14 * i);
        plank(T, t, 0.22, 1.3);
        t += r.range(0.045, 0.085);
      }
      t += 0.17;
      // the hollow box
      T.modes(
        t,
        [
          [148, 0.16, 1],
          [231, 0.12, 0.8],
          [377, 0.08, 0.4],
        ],
        0.9,
        { soft: 0.0016 },
      );
      for (let i = 0; i < 7; i++)
        coin(T, t + i * i * 0.0065 * r.range(0.7, 1.3), r.range(0.2, 0.6) * (1 - i * 0.1), r.range(0.84, 1.12), 0.45);
      T.done({ fade: 0.3 });
    },
  },
};
function coin(T, at, a, k = 1, damp = 1) {
  const { r } = T;
  T.modes(
    at,
    [
      [5630, 0.24, 1],
      [5668, 0.22, 0.5],
      [9120, 0.13, 0.62],
      [12900, 0.07, 0.3],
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
export { SUZU };
