// How people move. A move writes angles into a set of joints: b.armL.rx and so on, see BONES. It is used by those who stand still (people.js),
// where it gives the pose at one moment, and by those who do not (folk.js).
//
//   MOVES.walk(b, t, o)     t: seconds, or steps for walk and skate (1 = left and right once)     o.k: how much of it, 0..1     o.seed: 0..1, so that no two do it together
//
// Angles: rx < 0 swings a limb forward, > 0 back. rz > 0 lifts the left arm sideways, rz < 0 the right one. ry > 0 turns to the person's left.
const { sin, cos, PI, max, abs } = Math,
  TAU = PI * 2;

/** The joints: [parent, place at rest]. A grown person is 0.42 tall, faces +z, and has the left hand at +x. */
export const BONES = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.19, 0]],
  chest: ['hips', [0, 0.225, 0]],
  head: ['chest', [0, 0.338, 0]],
  armL: ['chest', [0.048, 0.311, 0]],
  foreL: ['armL', [0.06, 0.25, 0]],
  armR: ['chest', [-0.048, 0.311, 0]],
  foreR: ['armR', [-0.06, 0.25, 0]],
  legL: ['hips', [0.024, 0.186, 0]],
  shinL: ['legL', [0.026, 0.101, 0]],
  legR: ['hips', [-0.024, 0.186, 0]],
  shinR: ['legR', [-0.026, 0.101, 0]],
};

/** An arm: out to the side, forward, and how far the elbow is bent. */
const arm = (b, side, out, fwd, bend = 0.15, turn = 0) => {
  const s = side === 'L' ? 1 : -1,
    a = b[`arm${side}`],
    f = b[`fore${side}`];
  a.rz = s * out;
  a.rx = -fwd;
  a.ry = s * turn;
  f.rx = -bend;
};
/** A leg: forward, and how far the knee is bent. */
const leg = (b, side, fwd, bend = 0, out = 0) => {
  b[`leg${side}`].rx = -fwd;
  b[`leg${side}`].rz = (side === 'L' ? 1 : -1) * out;
  b[`shin${side}`].rx = bend;
};
const breathe = (b, t, seed = 0) => {
  b.chest.y = 0.0012 * sin(t * 1.7 + seed * 9);
  b.head.ry = 0.25 * sin(t * 0.31 + seed * 20) * sin(t * 0.17 + seed * 7);
};

export const MOVES = {
  stand(b, t = 0, { seed = 0 } = {}) {
    breathe(b, t, seed);
    b.hips.x = 0.004 * sin(t * 0.4 + seed * 12);
    arm(b, 'L', 0.13, 0.04 + 0.03 * sin(t * 0.5 + seed), 0.2);
    arm(b, 'R', 0.13, 0.04 + 0.03 * sin(t * 0.43 + seed * 3), 0.2);
  },
  walk(b, t = 0, { k = 1 } = {}) {
    const a = t * TAU,
      s = sin(a) * 0.52 * k;
    leg(b, 'L', s, 0.1 + 0.62 * k * max(0, cos(a + 0.5)));
    leg(b, 'R', -s, 0.1 + 0.62 * k * max(0, -cos(a + 0.5)));
    arm(b, 'L', 0.1, -s * 0.8, 0.35);
    arm(b, 'R', 0.1, s * 0.8, 0.35);
    b.hips.y = -0.004 + 0.005 * abs(cos(a)) * k;
    b.hips.ry = 0.1 * s;
    b.chest.ry = -0.2 * s;
    b.chest.rx = 0.05 * k;
  },
  run(b, t = 0) {
    const a = t * TAU,
      s = sin(a);
    leg(b, 'L', 0.2 + s * 0.85, 0.3 + 1.1 * max(0, cos(a + 0.4)));
    leg(b, 'R', 0.2 - s * 0.85, 0.3 + 1.1 * max(0, -cos(a + 0.4)));
    arm(b, 'L', 0.16, -s * 0.9, 1.4);
    arm(b, 'R', 0.16, s * 0.9, 1.4);
    b.hips.y = 0.012 * abs(cos(a));
    b.chest.rx = 0.22;
  },
  skate(b, t = 0, { k = 1 } = {}) {
    const a = t * TAU,
      s = sin(a);
    b.root.rz = -0.09 * s * k;
    leg(b, 'L', 0.25 - 0.5 * max(0, s) * k, 0.45 + 0.1 * s, 0.06 + 0.34 * max(0, s) * k);
    leg(b, 'R', 0.25 - 0.5 * max(0, -s) * k, 0.45 - 0.1 * s, 0.06 + 0.34 * max(0, -s) * k);
    arm(b, 'L', 0.3, -0.7 * s * k, 0.4);
    arm(b, 'R', 0.3, 0.7 * s * k, 0.4);
    b.chest.rx = 0.3;
    b.head.rx = -0.22;
    b.hips.y = -0.012;
  },
  /** One leg behind, arms wide: the spiral of a figure skater. */
  glide(b, t = 0) {
    b.chest.rx = 0.9;
    b.head.rx = -0.8;
    leg(b, 'L', 0.05, 0.12);
    leg(b, 'R', -1.35, 0.05);
    arm(b, 'L', 1.5 + 0.05 * sin(t), 0.2, 0.05);
    arm(b, 'R', 1.5 - 0.05 * sin(t), 0.2, 0.05);
  },
  wave(b, t = 0, { seed = 0 } = {}) {
    MOVES.stand(b, t, { seed });
    arm(b, 'R', 2.5, 0.1, 0.35);
    b.foreR.rz = 0.45 * sin(t * 6 + seed * 9);
  },
  cheer(b, t = 0, { seed = 0, k = 1 } = {}) {
    const u = abs(sin(t * 4.2 + seed * 11));
    arm(b, 'L', 2.55 + 0.2 * u, 0.15, 0.3);
    arm(b, 'R', 2.55 + 0.2 * u, 0.15, 0.3);
    b.root.y = 0.03 * u * k;
    leg(b, 'L', 0.12, 0.25 * (1 - u));
    leg(b, 'R', 0.12, 0.25 * (1 - u));
    b.head.rx = -0.15;
  },
  clap(b, t = 0, { seed = 0 } = {}) {
    breathe(b, t, seed);
    const u = 0.22 * abs(sin(t * 8 + seed * 5));
    arm(b, 'L', -0.1 + u, 0.9, 1.0, -0.5);
    arm(b, 'R', -0.1 + u, 0.9, 1.0, -0.5);
  },
  dance(b, t = 0, { seed = 0 } = {}) {
    const a = t * 5 + seed * 9;
    b.hips.x = 0.012 * sin(a);
    b.hips.rz = 0.1 * sin(a);
    b.chest.rz = -0.14 * sin(a);
    b.root.y = 0.012 * abs(sin(a));
    leg(b, 'L', 0.15 * sin(a), 0.3 * max(0, sin(a)));
    leg(b, 'R', -0.15 * sin(a), 0.3 * max(0, -sin(a)));
    arm(b, 'L', 0.9 + 0.5 * sin(a * 0.5 + 1), 0.4, 1.1);
    arm(b, 'R', 0.9 - 0.5 * sin(a * 0.5 + 1), 0.4, 1.1);
  },
  sit(b, t = 0, { seed = 0, h = 0.11 } = {}) {
    // on something h high
    breathe(b, t, seed);
    b.hips.y = h - 0.165;
    leg(b, 'L', 1.5, 1.45, 0.08);
    leg(b, 'R', 1.5, 1.45, 0.08);
    arm(b, 'L', 0.08, 0.55, 0.5);
    arm(b, 'R', 0.08, 0.55, 0.5);
  },
  ride(b, t = 0, { k = 0.3 } = {}) {
    // astride a horse: the root stands at the height of the saddle, less 0.165
    b.hips.y = 0.01 * k * sin(t * TAU);
    leg(b, 'L', 0.85, 1.0, 0.42);
    leg(b, 'R', 0.85, 1.0, 0.42);
    arm(b, 'L', 0.1, 0.65, 0.7);
    arm(b, 'R', 0.2, 0.3, 0.9);
    b.chest.rx = 0.08 + 0.1 * k * sin(t * TAU + 0.6);
  },
  push(b, t = 0) {
    MOVES.run(b, t);
    b.chest.rx = 0.62;
    arm(b, 'L', 0.05, 1.5, 0.15);
    arm(b, 'R', 0.05, 1.5, 0.15);
  },
  sing(b, t = 0, { seed = 0 } = {}) {
    MOVES.stand(b, t, { seed });
    b.chest.rx = -0.06 + 0.05 * sin(t * 2.1);
    b.head.rx = -0.12 + 0.06 * sin(t * 3.3);
    arm(b, 'R', 0.12, 0.95, 1.75, -0.35);
    arm(b, 'L', 0.6 + 0.3 * sin(t * 1.3), 0.5, 0.5);
  },
  strum(b, t = 0) {
    b.hips.x = 0.006 * sin(t * 4);
    arm(b, 'L', 0.55, 0.6, 1.25, 0.2);
    arm(b, 'R', 0.2, 0.35, 1.35 + 0.14 * sin(t * 12), -0.4);
    b.head.rx = 0.12 + 0.07 * sin(t * 6);
  },
  lift(b, t = 0) {
    // one arm up, as somebody holds a cup, a torch or a phone
    MOVES.stand(b, t);
    arm(b, 'R', 0.35, 2.4, 0.25);
  },
  work(b, t = 0, { seed = 0 } = {}) {
    // both hands before the body: cooking, typing, a tray
    breathe(b, t, seed);
    arm(b, 'L', 0.12, 0.45, 1.05 + 0.1 * sin(t * 3 + seed));
    arm(b, 'R', 0.12, 0.45, 1.05 + 0.12 * sin(t * 3.7 + seed * 2));
    b.head.rx = 0.28;
  },
  /** Astride with one arm in the air: children on a carousel, and people at a rodeo. */
  ridewave(b, t = 0, o = {}) {
    MOVES.ride(b, t, o);
    arm(b, 'R', 2.5, 0.1, 0.3);
    b.foreR.rz = 0.3 * sin(t * 5 + (o.seed ?? 0) * 9);
  },
  /** Sitting, and one arm up to wave. */
  sitwave(b, t = 0, o = {}) {
    MOVES.sit(b, t, o);
    arm(b, 'R', 2.4, 0.1, 0.35);
    b.foreR.rz = 0.45 * sin(t * 6 + (o.seed ?? 0) * 9);
  },
  /** Sitting with both arms in the air, as one does at the top of a wheel. */
  sitcheer(b, t = 0, o = {}) {
    MOVES.sit(b, t, o);
    const u = 0.18 * sin(t * 3.1 + (o.seed ?? 0) * 9) * sin(t * 0.7);
    arm(b, 'L', 2.6 + u, 0.1, 0.25);
    arm(b, 'R', 2.6 - u, 0.1, 0.25);
    b.head.rx = -0.18;
  },
  /** Sitting with both hands held out to a fire. */
  warm(b, t = 0, o = {}) {
    MOVES.sit(b, t, o);
    const u = 0.06 * sin(t * 0.8 + (o.seed ?? 0) * 7);
    arm(b, 'L', 0.03, 0.95 + u, 0.4, -0.12);
    arm(b, 'R', 0.03, 0.95 - u, 0.4, -0.12);
    b.chest.rx = 0.16;
  },
  /** A plate in the left hand, and now and then a bite from the right. o.h: sitting on something that high, else standing. */
  eat(b, t = 0, o = {}) {
    const { seed = 0 } = o,
      u = max(0, sin(t * 0.9 + seed * 9) * sin(t * 0.37 + seed * 4)) ** 2;
    if (o.h) MOVES.sit(b, t, o);
    else breathe(b, t, seed);
    arm(b, 'L', 0.1, 0.45, 1.15, -0.3);
    arm(b, 'R', 0.14, 0.35 + 0.35 * u, 1.0 + 1.15 * u, -0.35);
    b.head.rx = 0.2 - 0.1 * u;
  },
  lasso(b, t = 0) {
    MOVES.stand(b, t);
    arm(b, 'R', 2.6, 0.1 + 0.18 * sin(t * 7), 0.5);
    b.foreR.rz = 0.3 * cos(t * 7);
  },
};

/** A set of joints that belongs to nobody yet: { armL: { x, y, z, rx, ry, rz }, ... } */
export const joints = () =>
  Object.fromEntries(Object.keys(BONES).map((n) => [n, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }]));
export function rest(b) {
  for (const n in b) {
    const j = b[n];
    j.x = j.y = j.z = j.rx = j.ry = j.rz = 0;
    j.sx = j.sy = j.sz = 1;
  }
  return b;
}
