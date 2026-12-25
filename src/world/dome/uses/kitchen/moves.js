// What only the people on the floor of the Dome do: flip a pancake, climb, throw a pot, carry a tray, conduct a choir. Written like those in people/moves.js, and
// given to h.folk, to guest() or to person() as functions.
//
// Angles: rx < 0 swings a limb forward, > 0 back. rz > 0 lifts the left arm sideways, rz < 0 the right one. A grown person is 0.42 tall.
import { MOVES } from '../../../people/moves.js';

const { sin, cos, PI, max, min, abs } = Math,
  TAU = PI * 2;
/** An arm: out to the side, forward, how far the elbow is bent, and turned inward. */
export const arm = (b, side, out, fwd, bend = 0.15, turn = 0) => {
  const s = side === 'L' ? 1 : -1,
    a = b[`arm${side}`],
    f = b[`fore${side}`];
  a.rz = s * out;
  a.rx = -fwd;
  a.ry = s * turn;
  f.rx = -bend;
};
export const leg = (b, side, fwd, bend = 0, out = 0) => {
  b[`leg${side}`].rx = -fwd;
  b[`leg${side}`].rz = (side === 'L' ? 1 : -1) * out;
  b[`shin${side}`].rx = bend;
};
const breathe = (b, t, seed = 0) => {
  b.chest.y = 0.0012 * sin(t * 1.7 + seed * 9);
  b.head.ry = 0.25 * sin(t * 0.31 + seed * 20) * sin(t * 0.17 + seed * 7);
};
/** 0 most of the time, and once in every `every` seconds a swing of `long` seconds up to 1 and back. */
export const now = (t, every, long, shift = 0) => {
  const q = (((t + shift) % every) + every) % every;
  return q < long ? sin((q / long) * PI) ** 2 : 0;
};
const mixJ = (a, b, k) => a + (b - a) * k;
/** From 0 to 1 without a start or an end that one notices. */
export const smooth = (u) => ((u = max(0, min(1, u))), u * u * (3 - 2 * u));

// ---- at the stove -------------------------------------------------------------------------------
/** With a long-handled turner before the griddle. o.k: 0 waits, 1 the pancake flies. */
export function flip(b, t = 0, { seed = 0, k = 0 } = {}) {
  breathe(b, t, seed);
  const stir = 0.06 * sin(t * 1.3 + seed * 8);
  arm(b, 'R', 0.12, 0.5 + 0.55 * k + stir, 0.62 + 0.35 * k);
  arm(b, 'L', 0.18, 0.62 + 0.5 * k + stir, 0.75 + 0.3 * k, -0.35);
  b.chest.rx = 0.2 - 0.26 * k;
  b.head.rx = 0.18 - 0.62 * k;
  b.head.ry *= 1 - k;
  b.root.y = 0.006 * k;
}
/** Pulls a knife back and forth. */
export function carve(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  const work = 0.5 + 0.5 * sin(t * 0.43 + seed * 9) * sin(t * 0.29),
    a = sin(t * 4.2) * (0.3 + 0.7 * work);
  arm(b, 'R', 0.2, 0.62 + 0.16 * a, 0.95 - 0.2 * a);
  arm(b, 'L', 0.25, 0.62, 1.0, -0.5);
  b.chest.rx = 0.22;
  b.head.rx = 0.36;
}
/** Leans over a pot and stirs. */
export function stir(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  arm(b, 'R', 0.2 + 0.12 * cos(t * 2.4), 0.72 + 0.12 * sin(t * 2.4), 0.8);
  arm(b, 'L', 0.35, 0.2, 1.3, -0.6);
  b.chest.rx = 0.16;
  b.head.rx = 0.3;
}

// ---- at the table -------------------------------------------------------------------------------
/** Sits, and now and then a fork goes up. o.h: the height of the seat. */
export function eat(b, t = 0, { seed = 0, h = 0.105, every = 5.3 } = {}) {
  MOVES.sit(b, t, { seed, h });
  const k = now(t, every + seed * 3, 1.7, seed * 11);
  arm(b, 'R', 0.12 + 0.1 * k, 0.62 + 0.55 * k, 0.8 + 1.15 * k, -0.3 * k);
  arm(b, 'L', 0.14, 0.62, 0.75, -0.2);
  b.chest.rx = 0.12 - 0.05 * k;
  b.head.rx = 0.16 - 0.1 * k;
}
/** Sits and leans in: elbows on the table, eyes only for one. o.k: 1 as near as a table allows, and both hands on the other side of it. */
export function gaze(b, t = 0, { seed = 0, h = 0.105, k = 0 } = {}) {
  MOVES.sit(b, t, { seed, h });
  arm(b, 'L', 0.1, 0.95 + 0.94 * k, 1.35 - 1.2 * k, -0.55 + 0.4 * k);
  arm(b, 'R', 0.1, 0.9 + 0.02 * sin(t * 0.7) + 0.95 * k, 1.1 - 0.95 * k, -0.45 + 0.3 * k);
  b.chest.rx = 0.24 + 0.37 * k;
  b.head.ry = 0;
  b.head.rx = -0.1 - 0.26 * k;
  b.head.rz = 0.13 * sin(t * 0.23 + seed * 5);
}
/** Sits and lifts a glass, or a mug. */
export function toast(b, t = 0, { seed = 0, h = 0.105, k = 1 } = {}) {
  MOVES.sit(b, t, { seed, h });
  arm(b, 'R', 0.18, mixJ(0.6, 1.5, k), mixJ(0.8, 0.45, k));
  arm(b, 'L', 0.12, 0.6, 0.8, -0.2);
  b.head.rx = -0.1 * k;
}
/** Walks with a tray held up, straight as a candle. */
export function serve(b, t = 0, { k = 1 } = {}) {
  MOVES.walk(b, t, { k: 0.72 * k });
  arm(b, 'R', 0.22, 0.42, 2.0, 0.25);
  arm(b, 'L', 0.06, 0.1, 0.5, -0.5);
  b.chest.rx = -0.02;
  b.head.rx = -0.03;
}
/** Walks, or waits, with a plate before the chest. o.k: how much of a walk. */
export function plateful(b, t = 0, { k = 1, seed = 0 } = {}) {
  if (k > 0.02) MOVES.walk(b, t, { k: 0.8 * k });
  else breathe(b, t, seed);
  arm(b, 'L', 0.12, 0.45, 1.12, -0.12);
  arm(b, 'R', 0.12, 0.5 - 0.3 * k, 1.0 - 0.4 * k, -0.1);
  b.chest.rx = 0.03;
}

// ---- with their hands -----------------------------------------------------------------------------
/** A brush at the height of the eyes, a step back now and then to look. */
export function paint(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  const back = now(t, 13, 4, seed * 5);
  arm(b, 'R', 0.25 + 0.18 * sin(t * 0.8) * (1 - back), 1.32 + 0.16 * sin(t * 1.9) * (1 - back) - 0.75 * back, 0.55 + 0.6 * back);
  arm(b, 'L', 0.3, 0.4, 1.35, -0.4); // the palette
  b.chest.rx = 0.05 - 0.13 * back;
  b.head.rx = -0.05;
  b.head.ry = 0;
  b.head.rz = 0.24 * back;
}
/** A hammer comes down, three times, and then somebody looks at what it did. The anvil stands .16 before him, and what he holds on it with the other hand lies there. */
export function hammer(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  const q = (t * 0.9 + seed * 5) % 6,
    k = q < 3 ? max(0, sin(q * TAU - 0.6)) : 0.12 + 0.05 * sin(t * 1.1);
  arm(b, 'R', 0.17 + 0.17 * k, 0.17 + 0.79 * k, 1.18 + 0.69 * k, -0.55 + 0.15 * k);
  arm(b, 'L', 0.67, 0.07, 0.7, -0.85);
  b.chest.rx = 0.3 - 0.16 * k;
  b.head.rx = 0.25;
}
/** Bent over a seam with a torch, steady as a rock, the other hand on what is being made. The seam is .25 up and .18 before him. */
export function weld(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  arm(b, 'R', 0.16 + 0.012 * sin(t * 0.7), 0.33, 1.16, -0.34);
  arm(b, 'L', 0.24, 1.66, 0.3, -0.62);
  b.chest.rx = 0.3;
  b.head.rx = 0.2;
  b.head.ry = 0;
  leg(b, 'L', 0.2, 0.25, 0.06);
  leg(b, 'R', -0.1, 0.1, 0.06);
}
/** Sits at a wheel with both hands round the clay. */
export function throws(b, t = 0, { seed = 0, h = 0.09 } = {}) {
  MOVES.sit(b, t, { seed, h });
  leg(b, 'L', 1.42, 1.3, 0.34);
  leg(b, 'R', 1.42, 1.3, 0.34);
  const u = 0.05 * sin(t * 0.9);
  arm(b, 'L', 0.12, 0.75 + u, 0.75, -0.42);
  arm(b, 'R', 0.12, 0.75 + u, 0.75, -0.42);
  b.chest.rx = 0.34;
  b.head.rx = 0.26;
}
/** Sits and sews, or stitches a saddle: one hand draws the thread out. */
export function stitch(b, t = 0, { seed = 0, h = 0.105 } = {}) {
  MOVES.sit(b, t, { seed, h });
  const k = 0.5 + 0.5 * sin(t * 1.25 + seed * 9);
  arm(b, 'L', 0.12, 0.72, 0.95, -0.4);
  arm(b, 'R', 0.16 + 0.75 * k, 0.72 - 0.1 * k, 0.95 - 0.35 * k, -0.4 + 0.3 * k);
  b.chest.rx = 0.2;
  b.head.rx = 0.34 - 0.12 * k;
}
/** Behind a camera: one hand on the pan bar, one eye on everything. */
export function film(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  arm(b, 'R', 0.2, 0.95, 0.6, -0.2);
  arm(b, 'L', 0.18, 1.05, 0.9, -0.3);
  b.chest.rx = 0.16;
  b.head.rx = 0.05;
  b.head.ry = 0;
}

// ---- music ------------------------------------------------------------------------------------------
export function conduct(b, t = 0) {
  const a = t * 2.1;
  arm(b, 'R', 0.55 + 0.35 * sin(a), 1.15 + 0.4 * sin(a * 2), 0.75);
  arm(b, 'L', 0.55 + 0.35 * sin(a + 0.4), 1.05 + 0.35 * sin(a * 2 + 0.5), 0.85);
  b.chest.rx = 0.04 + 0.05 * sin(a * 2);
  b.head.rx = -0.1 + 0.05 * sin(a);
  b.hips.x = 0.005 * sin(a);
}
/** With a songbook before the chest and an open mouth. */
export function choir(b, t = 0, { seed = 0 } = {}) {
  const a = t * 1.05;
  b.hips.x = 0.007 * sin(a);
  b.chest.rz = -0.035 * sin(a);
  b.head.rz = 0.05 * sin(a);
  b.head.rx = -0.1 + 0.05 * sin(t * 2.1 + seed * 4);
  arm(b, 'L', 0.12, 0.62, 1.15, -0.32);
  arm(b, 'R', 0.12, 0.62, 1.15, -0.32);
}
export function fiddle(b, t = 0) {
  arm(b, 'L', 0.55, 1.15, 0.75, 0.1);
  arm(b, 'R', 0.5 + 0.12 * sin(t * 7), 1.0 + 0.14 * sin(t * 7), 1.15 - 0.35 * sin(t * 7), -0.2);
  b.head.rz = 0.24;
  b.head.ry = 0.35;
  b.hips.x = 0.007 * sin(t * 3.5);
  b.chest.rx = 0.06 + 0.03 * sin(t * 3.5);
}
/** Sits and picks a banjo, a guitar or whatever lies on the knee. */
export function pick(b, t = 0, { seed = 0, h = 0.105 } = {}) {
  MOVES.sit(b, t, { seed, h });
  arm(b, 'L', 0.62, 0.72, 1.05, 0.15);
  arm(b, 'R', 0.26, 0.42, 1.32 + 0.12 * sin(t * 11), -0.45);
  b.head.rx = 0.12 + 0.06 * sin(t * 5.5);
  b.shinR.rx += 0.1 * max(0, sin(t * 5.5)); // a foot keeps time
}
/** Sits at a piano. */
export function keys(b, t = 0, { seed = 0, h = 0.105 } = {}) {
  MOVES.sit(b, t, { seed, h });
  arm(b, 'L', 0.2 + 0.14 * sin(t * 0.7), 0.62 + 0.05 * sin(t * 4.1), 0.95 + 0.06 * sin(t * 4.1));
  arm(b, 'R', 0.2 + 0.16 * sin(t * 0.53 + 1), 0.62 + 0.05 * sin(t * 5.3), 0.95 + 0.06 * sin(t * 5.3));
  b.chest.rx = 0.1 + 0.05 * sin(t * 0.7);
  b.chest.rz = 0.05 * sin(t * 0.53);
  b.head.rx = 0.12 + 0.08 * sin(t * 0.7 + 1);
}

// ---- to get stronger ------------------------------------------------------------------------------
/** On the wall: one hand higher than the other, and a while to think. o.k: 0..1 up the reach of one side, then of the other. */
export function climb(b, t = 0, { seed = 0 } = {}) {
  const a = t * 1.1 + seed * TAU,
    k = 0.5 + 0.5 * sin(a),
    q = 1 - k;
  arm(b, 'L', 2.35 + 0.35 * k, 0.35, 0.55 * q + 0.1);
  arm(b, 'R', 2.35 + 0.35 * q, 0.35, 0.55 * k + 0.1);
  leg(b, 'L', 0.55 + 0.75 * q, 0.7 + 1.0 * q, 0.42);
  leg(b, 'R', 0.55 + 0.75 * k, 0.7 + 1.0 * k, 0.42);
  b.hips.rz = 0.09 * (k - q);
  b.head.rx = -0.45;
  b.head.ry = 0.35 * sin(a * 0.5);
}
/** Holds the rope of somebody who climbs, and looks up. */
export function belay(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  const k = now(t, 3.1, 0.9, seed);
  arm(b, 'L', 0.2, 1.65 + 0.35 * k, 0.75);
  arm(b, 'R', 0.2, 0.35 - 0.2 * k, 0.85);
  b.head.rx = -0.75;
  b.head.ry = 0;
  b.chest.rx = -0.1;
}
/** Both hands on the rims of a racing chair. */
export function wheels(b, t = 0, { h = 0.1 } = {}) {
  MOVES.sit(b, 0, { h });
  const a = t * TAU,
    s = sin(a);
  arm(b, 'L', 0.34, -0.25 + 0.7 * s, 0.95 - 0.45 * s);
  arm(b, 'R', 0.34, -0.25 + 0.7 * s, 0.95 - 0.45 * s);
  b.chest.rx = 0.62 + 0.14 * s;
  b.head.rx = -0.5;
}
/** Up to the chin in warm water. */
export function float(b, t = 0, { seed = 0 } = {}) {
  b.root.y = 0.007 * sin(t * 1.1 + seed * 9);
  arm(b, 'L', 1.35 + 0.12 * sin(t * 0.8 + seed * 5), 0.3, 0.25);
  arm(b, 'R', 1.35 + 0.12 * sin(t * 0.8 + seed * 5 + 1), 0.3, 0.25);
  b.head.rx = -0.2;
  b.head.ry = 0.5 * sin(t * 0.21 + seed * 8);
}
/** Yoga. o.pose: 0 the tree, 1 the warrior, 2 hands to the sky. */
export function pose(b, t = 0, { seed = 0, pose: n = 0 } = {}) {
  const w = 0.02 * sin(t * 1.1 + seed * 7);
  if (n === 0) {
    arm(b, 'L', 2.85 + w, 0.05, 0.12);
    arm(b, 'R', 2.85 - w, 0.05, 0.12);
    leg(b, 'R', 0.75, 1.9, 0.85);
    b.root.rz = w;
  } else if (n === 1) {
    arm(b, 'L', 1.52 + w, 0, 0.02);
    arm(b, 'R', 1.52 - w, 0, 0.02);
    b.legL.rz = 0.75;
    b.shinL.rz = -0.72;
    b.legR.rz = -0.62;
    b.shinR.rz = 0.12;
    b.hips.y = -0.03;
    b.head.ry = 1.2;
  } else {
    arm(b, 'L', 2.6 + 2 * w, 0.25, 0.1);
    arm(b, 'R', 2.6 - 2 * w, 0.25, 0.1);
    b.chest.rx = -0.14;
    b.head.rx = -0.3;
  }
}
/** Lies on a bench: the root is tipped by whoever puts them there, one knee is being bent. */
export function rests(b, t = 0) {
  const k = 0.5 + 0.5 * sin(t * 0.7);
  leg(b, 'L', 0.05, 0.05);
  leg(b, 'R', 0.35 + 0.65 * k, 0.6 + 0.9 * k);
  arm(b, 'L', 0.22, 0.05, 0.3);
  arm(b, 'R', 0.22, 0.05, 0.3);
  b.head.rx = -0.12;
}
/** Bends over somebody else's knee. */
export function tend(b, t = 0) {
  const k = 0.5 + 0.5 * sin(t * 0.7);
  arm(b, 'L', 0.16, 0.95 + 0.15 * k, 0.45);
  arm(b, 'R', 0.16, 0.85 + 0.25 * k, 0.5);
  b.chest.rx = 0.42;
  b.head.rx = 0.18;
}

// ---- together ---------------------------------------------------------------------------------------
/** One half of a couple that waltzes: left hand out, right hand on the other's back. o.lead: 1 leads, -1 follows. */
export function waltz(b, t = 0, { lead = 1 } = {}) {
  const a = t * TAU,
    s = sin(a);
  arm(b, lead > 0 ? 'L' : 'R', 1.25, 0.55, 0.35);
  arm(b, lead > 0 ? 'R' : 'L', 0.55, 0.95, 0.75, -0.55);
  leg(b, 'L', 0.24 * s, 0.25 * max(0, cos(a)));
  leg(b, 'R', -0.24 * s, 0.25 * max(0, -cos(a)));
  b.hips.y = 0.004 * abs(cos(a));
  b.chest.rz = 0.05 * s;
  b.head.ry = lead * 0.3;
}
/** Points at something, or shows somebody the way. */
export function point(b, t = 0, { seed = 0, up = 1.1 } = {}) {
  MOVES.stand(b, t, { seed });
  arm(b, 'R', 0.25, up + 0.05 * sin(t * 1.3), 0.12);
  b.head.rx = -0.1 * max(0, up - 1);
}
/** Leans on a cane, a rail or a counter. */
export function lean(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  arm(b, 'R', 0.2, 0.42, 0.35);
  arm(b, 'L', 0.13, 0.1, 0.35);
  b.chest.rx = 0.13;
  b.head.rx = -0.05;
}
/** Whoever has stopped on his way looks about him, to one side, to the other, and goes on. u: how far through it he is, 0..1, below 0 not at all (see Way.at). */
export function looks(b, u) {
  if (!(u > 0)) return;
  const w = min(1, 5 * min(u, 1 - u));
  b.head.ry += 0.55 * w * sin(u * TAU);
  b.chest.ry += 0.16 * w * sin(u * TAU - 0.4);
  b.head.rx += 0.1 * w;
  b.hips.x += 0.005 * w * sin(u * TAU);
}
/** Hands on the bar of something with wheels, at a walk: a stroller, a cart, a dolly. */
export function pushes(b, t = 0, { k = 1 } = {}) {
  MOVES.walk(b, t, { k: 0.8 * k });
  arm(b, 'L', 0.06, 0.8, 0.55);
  arm(b, 'R', 0.06, 0.8, 0.55);
  b.chest.rx = 0.12;
}
/** A child on tiptoe who wants to see. */
export function tiptoe(b, t = 0, { seed = 0 } = {}) {
  MOVES.stand(b, t, { seed });
  b.root.y = 0.012 * max(0, sin(t * 1.9 + seed * 9)) ** 2;
  arm(b, 'L', 0.2, 1.2, 0.5);
  arm(b, 'R', 0.2, 1.2, 0.5);
  b.head.rx = -0.22;
}
export const bow = (b, t = 0, { k = 1 } = {}) => {
  MOVES.stand(b, t);
  b.chest.rx = 0.85 * min(1, k);
  b.head.rx = 0.25 * k;
};
const BODY = ['root', 'hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR'],
  PARTS = ['x', 'y', 'z', 'rx', 'ry', 'rz'],
  held = new Float64Array(BODY.length * PARTS.length);
/** On the way from one thing to another: nobody jumps from a pose into the next. k: 0 the first, 1 the second. */
export function cross(b, t, from, to, k, o, p = o, s = t) {
  from(b, t, o);
  if (!(k > 0)) return;
  let i = 0;
  for (const j of BODY) for (const q of PARTS) { held[i++] = b[j][q]; b[j][q] = 0; } // prettier-ignore
  to(b, s, p);
  i = 0;
  for (const j of BODY) for (const q of PARTS) b[j][q] = mixJ(held[i++], b[j][q], k); // prettier-ignore
}
const WAS = { seed: 0, pose: 0 },
  WILL = { seed: 0, pose: 0 };
/** From one pose into the next, all in their own time and nobody quite like the teacher. o.every: seconds for each. */
export function flow(b, t = 0, { seed = 0, every = 15 } = {}) {
  const q = (t - seed * 1.3) / every,
    n = ((Math.floor(q) % 3) + 3) % 3,
    u = min(1, max(0, ((q - Math.floor(q)) * every) / 3.2));
  WAS.seed = WILL.seed = seed;
  WAS.pose = (n + 2) % 3;
  WILL.pose = n;
  cross(b, t, pose, pose, u * u * (3 - 2 * u), WAS, WILL);
}
/** Whatever they are doing (o.does), they stop for a moment and clap. o.k: 0 at work, 1 all hands. */
export function praise(b, t = 0, o = {}) {
  cross(b, t, o.does, MOVES.clap, o.k, o);
}
/** Lets oneself down on the rope: sits in the harness, feet against the wall. */
export function lowered(b, t = 0, { seed = 0 } = {}) {
  arm(b, 'L', 0.3, 1.9, 0.5);
  arm(b, 'R', 0.3, 1.9, 0.5);
  leg(b, 'L', 1.15 + 0.12 * sin(t * 3 + seed), 0.25, 0.12);
  leg(b, 'R', 1.15 - 0.12 * sin(t * 3 + seed), 0.25, 0.12);
  b.chest.rx = -0.2;
  b.head.rx = -0.1;
  b.head.ry = 0.6 * sin(t * 0.8 + seed);
}
/** Sits by a fire with a long stick, and turns it, because patience is everything. */
export function roast(b, t = 0, { seed = 0, h = 0.105 } = {}) {
  MOVES.sit(b, t, { seed, h });
  arm(b, 'R', 0.12, 0.85 + 0.05 * sin(t * 0.9 + seed * 9), 0.35);
  arm(b, 'L', 0.16, 0.45, 0.85, -0.25);
  b.chest.rx = 0.16;
  b.head.rx = 0.14;
}
/** Bends over a tub and takes his time. */
export function rummage(b, t = 0, { seed = 0 } = {}) {
  breathe(b, t, seed);
  arm(b, 'R', 0.12 + 0.1 * sin(t * 1.1), 1.0 + 0.1 * sin(t * 0.8), 0.15);
  arm(b, 'L', 0.35, 0.35, 0.9, -0.3);
  leg(b, 'L', 0.35, 0.45, 0.08);
  leg(b, 'R', 0.05, 0.3, 0.08);
  b.chest.rx = 0.62;
  b.head.rx = 0.1;
}
