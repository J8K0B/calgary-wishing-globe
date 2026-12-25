// Hockey players: what they carry, and how they move. For h.folk (cast.js) and for person(). Measures are those of the street: a grown person is 0.42 tall.
//
//   player({ seed, color, trim, ink })       one who skates, with a stick on the joint `tool`       ink: the region with his number
//   still(player({ ... }))                   the same for person() and soul(), which know no such joint
//   keeper({ ... })                          a goalie with pads, mask, trapper and paddle
//   skater(b, t, { k, hand, x, y, z, swing, look, cheer, stop })      x, y, z: where the blade of the stick is, from between his feet
//   goalie(b, t, { drop, glove, look })
import { Euler, Matrix4 } from 'three';
import { align, arm, breathe, leg, reach } from './moves.js';

const { sin, max, min, hypot, abs, PI } = Math,
  TAU = PI * 2;

// ---- what they wear -------------------------------------------------------------------------------
/** How a stick lies in the frame of its joint: the heel on the ice, the shaft up and back. */
const HEEL = [0, 0.004, 0.12],
  SHAFT = [0, 0.86, -0.51],
  LONG = 0.285;
const up = (d) => [HEEL[0], HEEL[1] + SHAFT[1] * d, HEEL[2] + SHAFT[2] * d];
function stick(k, b, { color = 'board', tape = 'ink', hand = 1 } = {}) {
  const w = { kind: 'wood', color, snow: 0, ...b };
  if (!k.d) {
    k.tube([up(0), up(LONG)], 0.0062, { straight: true, steps: 1, seg: 9, caps: false, ...w });
    k.box(0.012, 0.018, 0.058, { at: [hand * 0.006, 0.011, HEEL[2] + 0.026], ...w, color: tape });
    return;
  }
  k.box(0.0072, LONG, 0.0098, { at: up(LONG / 2), rot: [-Math.asin(-SHAFT[2]), 0, 0], bevel: 0.0015, ...w });
  k.box(0.0095, 0.03, 0.012, { at: up(LONG - 0.012), rot: [-Math.asin(-SHAFT[2]), 0, 0], ...w, kind: 'cloth', color: 'felt' });
  // the blade curls a little to the side he shoots from
  k.sheet(
    (u, v) => {
      const s = (u - 0.08) * 0.064;
      return [hand * (0.0015 + 5 * s * s * max(0, u)), 0.002 + 0.0185 * v, HEEL[2] - 0.004 + s];
    },
    6,
    1,
    { thick: 0.006, ...w, kind: 'cloth', color: tape },
  );
}
const gloves = (color) => ({
  foreL: (k, b) => k.ball(0.0205, { at: [0.0675, 0.187, 0.002], scale: [0.85, 1.15, 1.02], sub: 2, kind: 'leather', color, snow: 0, ...b }),
  foreR: (k, b) => k.ball(0.0205, { at: [-0.0675, 0.187, 0.002], scale: [0.85, 1.15, 1.02], sub: 2, kind: 'leather', color, snow: 0, ...b }),
});
const back = (ink, color) => (k, b) => {
  if (k.d && ink) k.quad(0.05, 0.05, { at: [0, 0.263, -0.0415], rot: [-0.07, PI, 0], kind: 'cloth', color, ink, snow: 0, ...b });
};
export function player({ seed = 1, color = 'signal', trim = 'amber', legs = 'ink', ink = null, hand = 1, shaft = 'board', ...own }) {
  const g = gloves('ink');
  return {
    seed,
    as: 'player',
    hatColor: color,
    topColor: color,
    trim,
    legColor: legs,
    wide: 1.16,
    size: 0.99 + 0.05 * ((seed * 0.37) % 1),
    locks: 'short',
    glasses: false,
    ...own,
    carry: { ...g, tool: (k, b) => stick(k, b, { hand, color: shaft }), chest: back(ink, color) },
  };
}
export function keeper({ seed = 1, color = 'signal', trim = 'amber', ink = null, ...own }) {
  const pad = (s) => (k, b) => {
      const o = { kind: 'leather', color: 'felt', snow: 0, ...b };
      k.box(0.047, 0.112, 0.026, { at: [s * 0.026, 0.06, 0.026], bevel: 0.009, ...o });
      if (k.d) for (const y of [0.032, 0.058, 0.084]) k.box(0.0485, 0.008, 0.0275, { at: [s * 0.026, y, 0.0262], bevel: 0.002, ...o, color: y === 0.058 ? trim : color }); // prettier-ignore
    },
    thigh = (s) => (k, b) => k.box(0.044, 0.05, 0.024, { at: [s * 0.0255, 0.135, 0.022], bevel: 0.008, kind: 'leather', color: 'felt', snow: 0, ...b });
  return {
    seed,
    as: 'player',
    hatColor: 'felt',
    topColor: color,
    trim,
    legColor: 'ink',
    wide: 1.3,
    size: 1.02,
    locks: 'bald',
    glasses: false,
    ...own,
    carry: {
      shinL: pad(1),
      shinR: pad(-1),
      legL: thigh(1),
      legR: thigh(-1),
      chest: back(ink, color),
      // the trapper on the left, the blocker on the right
      foreL: (k, b) => k.ball(0.036, { at: [0.071, 0.176, 0.012], scale: [0.95, 1.1, 0.5], sub: 2, kind: 'leather', color: 'leather', snow: 0, ...b }),
      foreR: (k, b) => {
        k.ball(0.019, { at: [-0.0675, 0.187, 0.002], sub: 2, kind: 'leather', color: 'ink', snow: 0, ...b });
        k.box(0.044, 0.064, 0.012, { at: [-0.07, 0.192, 0.021], bevel: 0.004, kind: 'leather', color: 'felt', snow: 0, ...b });
        if (k.d) k.box(0.0445, 0.014, 0.0125, { at: [-0.07, 0.192, 0.0215], kind: 'leather', color, snow: 0, ...b });
      },
      head: (k, b) => {
        // the mask, and two dark holes to look out of
        k.ball(0.0372, { at: [0, 0.3655, 0.007], scale: [0.94, 1, 0.94], sub: 2, kind: 'skin', color: 'felt', rough: 0.35, snow: 0, ...b });
        if (!k.d) return;
        for (const s of [-1, 1]) k.box(0.0145, 0.0082, 0.006, { at: [s * 0.0105, 0.3745, 0.0405], rot: [0, s * 0.3, 0], bevel: 0.002, kind: 'skin', color: 'ink', snow: 0, ...b }); // prettier-ignore
        for (const x of [-0.011, 0, 0.011]) k.box(0.002, 0.017, 0.005, { at: [x, 0.3535, 0.0408 - abs(x) * 0.18], kind: 'skin', color: 'ink', snow: 0, ...b }); // prettier-ignore
        k.box(0.009, 0.03, 0.004, { at: [0, 0.391, 0.031], rot: [-0.7, 0, 0], kind: 'skin', color, snow: 0, ...b });
      },
      tool: (k, b) => {
        const w = { kind: 'wood', color: 'board', snow: 0, ...b };
        if (!k.d) return void k.tube([up(0), up(LONG)], 0.0075, { straight: true, steps: 1, seg: 9, caps: false, ...w });
        const lean = -Math.asin(-SHAFT[2]);
        k.box(0.008, LONG, 0.0105, { at: up(LONG / 2), rot: [lean, 0, 0], ...w });
        k.box(0.0095, 0.12, 0.028, { at: up(0.075), rot: [lean, 0, 0], bevel: 0.003, ...w, color: 'felt' });
        k.box(0.0085, 0.026, 0.072, { at: [0, 0.015, HEEL[2] + 0.028], bevel: 0.003, ...w, kind: 'cloth', color: 'ink' });
      },
    },
  };
}
/** Stripes, and a whistle that everybody hears. */
export function official({ seed = 1, ...own } = {}) {
  return {
    seed,
    as: 'skater',
    hat: 'helmet',
    hatColor: 'ink',
    top: 'jersey',
    topColor: 'felt',
    trim: 'ink',
    legColor: 'ink',
    footColor: 'ink',
    scarf: '',
    glasses: false,
    wide: 1.05,
    ...own,
    carry: {
      chest(k, b) {
        for (let i = 0; i < 6; i++)
          k.lathe([[0.0462, 0.19], [0.0422, 0.232], [0.0452, 0.282], [0.0396, 0.311]], { scale: [1.12, 1, 0.84], seg: 17, arc: 0.52, arcStart: (i / 6) * TAU + 0.26, kind: 'cloth', color: 'ink', snow: 0, ...b }); // prettier-ignore
        if (k.d) k.ball(0.006, { at: [0.012, 0.262, 0.041], sub: 1, kind: 'metal', color: 'silver', snow: 0, ...b });
      },
    },
  };
}

// ---- how they move --------------------------------------------------------------------------------
/** Where the stick of somebody is who has no joint for it, because he belongs to the still things. */
const LOOSE = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
export const still = ({ carry: { tool, ...carry }, ...who }) => ({
  ...who,
  carry: {
    ...carry,
    root: (k, b) => {
      const { x, y, z, rx, ry, rz } = LOOSE;
      k.matrix(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z), () => tool(k, b));
    },
  },
});
const P = [0, 0, 0],
  D = [0, 0, 0],
  L = (a, b, t) => a + (b - a) * t;
/** The stick from the blade at P to a hand at x, y, z; and both hands on it. */
function hold(b, x, y, z, hand, apart = 0.062) {
  D[0] = x - P[0];
  D[1] = y - P[1];
  D[2] = z - P[2];
  const l = hypot(D[0], D[1], D[2]) || 1;
  for (let i = 0; i < 3; i++) D[i] /= l;
  align(b.tool ?? LOOSE, HEEL, SHAFT, P, D);
  const high = min(l, LONG - 0.012),
    low = high - apart,
    a = hand > 0 ? 'R' : 'L',
    c = hand > 0 ? 'L' : 'R';
  reach(b, a, P[0] + D[0] * high, P[1] + D[1] * high, P[2] + D[2] * high, { out: 1, down: 0.5, back: 0.5 });
  reach(b, c, P[0] + D[0] * low, P[1] + D[1] * low, P[2] + D[2] * low, { out: 0.8, down: 0.8, back: 0.1 });
}
export function skater(b, t = 0, o = {}) {
  const { k = 0.5, hand = 1, swing = 0, look = 0, cheer = 0, sad = 0, stop = 0 } = o,
    s = sin(t * TAU),
    q = k * (1 - stop) * (1 - 0.5 * abs(swing));
  b.hips.y = -0.013 - 0.008 * q - 0.012 * stop + 0.01 * cheer;
  leg(b, 'L', 0.32 - 0.62 * max(0, s) * q, 0.62 - 0.12 * s * q, 0.08 + 0.36 * max(0, s) * q);
  leg(b, 'R', 0.32 - 0.62 * max(0, -s) * q, 0.62 + 0.12 * s * q, 0.08 + 0.36 * max(0, -s) * q);
  b.hips.ry = 0.12 * s * q + stop * 0.35;
  b.chest.rx = L(0.34 + 0.16 * q, -0.08, cheer) + 0.1 * sad;
  b.chest.ry = -0.16 * s * q + hand * swing * -0.75;
  b.chest.rz = -0.05 * s * q;
  b.head.rx = L(-0.3 - 0.1 * q, -0.22, cheer) + 0.75 * sad;
  b.head.ry = max(-1.1, min(1.1, look)) * (1 - sad) - b.chest.ry * 0.6;
  // the blade: on the ice, or up behind him, or through and high
  const back = max(0, -swing),
    thru = max(0, swing);
  P[0] = L(L(o.x ?? hand * 0.065, hand * 0.17, back), -hand * 0.03, thru);
  P[1] = L(L(o.y ?? 0, 0.17, back), 0.1, thru);
  P[2] = L(L(o.z ?? 0.2, -0.05, back), 0.235, thru);
  let x = L(L(0, -hand * 0.02, back), hand * 0.012, thru),
    y = 0.224 + 0.012 * thru,
    z = 0.082 + 0.014 * thru;
  if (cheer > 0.01) {
    // both arms up, the stick across
    P[0] = L(P[0], 0.13 * hand, cheer);
    P[1] = L(P[1], 0.445 + 0.01 * sin(t * 9), cheer);
    P[2] = L(P[2], 0.03, cheer);
    x = L(x, -0.13 * hand, cheer);
    y = L(y, 0.435 - 0.01 * sin(t * 9), cheer);
    z = L(z, 0.02, cheer);
  }
  hold(b, x, y, z, hand, L(0.062, 0.13, cheer));
}
export function goalie(b, t = 0, o = {}) {
  const { drop = 0, glove = 0, look = 0, seed = 0 } = o,
    w = 0.006 * sin(t * 2.3 + seed * 9);
  b.hips.x = w;
  b.hips.y = -0.026 - 0.062 * drop;
  // standing: knees bent and wide. Down: the knees together on the ice, and the pads flat out to both sides
  leg(b, 'L', 0.52 * (1 - drop) + 0.12 * drop, 0.92 * (1 - drop) + 0.1 * drop, 0.2 + 0.02 * drop);
  leg(b, 'R', 0.52 * (1 - drop) + 0.12 * drop, 0.92 * (1 - drop) + 0.1 * drop, 0.2 + 0.02 * drop);
  b.shinL.rz = 1.08 * drop;
  b.shinR.rz = -1.08 * drop;
  b.chest.rx = 0.36 - 0.12 * drop;
  b.head.rx = -0.26;
  b.head.ry = max(-1, min(1, look));
  P[0] = 0;
  P[1] = 0;
  P[2] = 0.115;
  const x = -0.072,
    y = 0.19 + b.hips.y * 0.8,
    z = 0.075;
  D[0] = x - P[0];
  D[1] = y;
  D[2] = z - P[2];
  const l = hypot(D[0], D[1], D[2]);
  for (let i = 0; i < 3; i++) D[i] /= l;
  align(b.tool ?? LOOSE, HEEL, SHAFT, P, D);
  reach(b, 'R', x, y, z, { out: 1, down: 0.6, back: 0.4 });
  reach(b, 'L', 0.095 + 0.02 * glove, 0.17 + 0.6 * b.hips.y + 0.13 * glove, 0.075, { out: 1, down: 0.7, back: 0.3 });
}
/** He skates along and sees everything. whistle: 0..1, one arm in the air. */
export function whistler(b, t = 0, o = {}) {
  const { k = 0.4, look = 0, whistle = 0 } = o,
    s = sin(t * TAU);
  b.hips.y = -0.01;
  leg(b, 'L', 0.22 - 0.5 * max(0, s) * k, 0.42, 0.06 + 0.3 * max(0, s) * k);
  leg(b, 'R', 0.22 - 0.5 * max(0, -s) * k, 0.42, 0.06 + 0.3 * max(0, -s) * k);
  b.chest.rx = 0.2 * (1 - whistle);
  b.head.rx = -0.12;
  b.head.ry = max(-1.1, min(1.1, look));
  arm(b, 'L', 0.22, -0.5 * s * k, 0.5);
  if (whistle > 0.02) {
    arm(b, 'R', L(0.22, 2.75, whistle), 0.12, 0.1);
    reach(b, 'L', 0.008, 0.352, 0.045, { out: 1, down: 1, back: 0 });
  } else arm(b, 'R', 0.22, 0.5 * s * k, 0.5);
}
/** On the bench, elbows on the knees, and now and then up on the feet. */
export function benched(b, t = 0, o = {}) {
  const { seed = 0, h = 0.11, look = 0 } = o,
    u = max(0, sin(t * 0.5 + seed * 20)) ** 8;
  breathe(b, t, seed);
  b.hips.y = h - 0.165;
  leg(b, 'L', 1.5, 1.45, 0.1);
  leg(b, 'R', 1.5, 1.45, 0.1);
  b.chest.rx = 0.42 - 0.3 * u;
  b.head.rx = -0.32;
  b.head.ry = look;
  P[0] = 0.02;
  P[1] = 0;
  P[2] = 0.13;
  hold(b, -0.01, 0.2, 0.075, 1, 0.07);
}
