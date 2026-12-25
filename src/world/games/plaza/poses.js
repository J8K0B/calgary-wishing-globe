import { MOVES } from '../../people/moves.js';

// How one stands on two blades: poses for the people on the ice (people/moves.js has the joints and what the angles mean).
const { sin, cos, PI, max, abs } = Math,
  TAU = PI * 2;
export const arm = (b, side, out, fwd, bend = 0.15, turn = 0) => {
  const s = side > 0 ? 1 : -1,
    a = side > 0 ? b.armL : b.armR,
    f = side > 0 ? b.foreL : b.foreR;
  a.rz = s * out;
  a.rx = -fwd;
  a.ry = s * turn;
  f.rx = -bend;
};
export const leg = (b, side, fwd, bend = 0, out = 0) => {
  const l = side > 0 ? b.legL : b.legR;
  l.rx = -fwd;
  l.rz = (side > 0 ? 1 : -1) * out;
  (side > 0 ? b.shinL : b.shinR).rx = bend;
};
const mix = (a, b, t) => a + (b - a) * t;

/** She skates as others walk: upright, one leg pushes and then trails, the arms lie open on the air. t: in turns. k: how much she pushes, up: arms higher. */
export function flow(b, t, { k = 1, up = 0, look = 0 } = {}) {
  const s = sin(t * TAU),
    l = max(0, s) * k,
    r = max(0, -s) * k;
  b.root.rz = -0.075 * s * k;
  b.hips.y = -0.007 - 0.004 * abs(cos(t * TAU)) * k;
  leg(b, 1, 0.16 - 0.95 * l, 0.26 + 0.12 * r, 0.05 + 0.24 * l);
  leg(b, -1, 0.16 - 0.95 * r, 0.26 + 0.12 * l, 0.05 + 0.24 * r);
  arm(b, 1, 1.18 + 0.7 * up + 0.16 * s * k, 0.14 - 0.3 * s * k, 0.14);
  arm(b, -1, 1.18 + 0.7 * up - 0.16 * s * k, 0.14 + 0.3 * s * k, 0.14);
  b.chest.rx = 0.1;
  b.chest.ry = 0.16 * s * k;
  b.head.rx = -0.12;
  b.head.ry = look;
}
/** Going down in the knees, arms back: a jump begins. u 0..1 */
export function crouch(b, u) {
  b.hips.y = -0.035 * u;
  leg(b, 1, 0.5 * u, 1.0 * u, 0.04);
  leg(b, -1, 0.5 * u - 0.9 * u, 0.9 * u, 0.08);
  arm(b, 1, mix(1.2, 0.45, u), -0.95 * u, 0.2);
  arm(b, -1, mix(1.2, 0.6, u), -0.8 * u, 0.2);
  b.chest.rx = 0.1 + 0.36 * u;
  b.head.rx = -0.1 - 0.25 * u;
}
/** In the air, everything drawn in: arms on the heart, feet crossed. */
export function twist(b, u) {
  const q = Math.min(1, u * 5, (1 - u) * 5);
  arm(b, 1, mix(1.5, 0.0, q), mix(0.4, 0.85, q), mix(0.2, 2.0, q), -0.55 * q);
  arm(b, -1, mix(1.5, 0.0, q), mix(0.4, 0.85, q), mix(0.2, 2.0, q), -0.55 * q);
  leg(b, 1, 0.12 * q, 0.16 * q, -0.1 * q);
  leg(b, -1, -0.12 * q, 0.1 * q, -0.1 * q);
  b.head.rx = -0.05;
  b.head.ry = 0.3 * q;
}
/** Down again, backward on one leg, the other high behind, arms wide. u: 0 touch, 1 it is held */
export function landed(b, u) {
  const deep = 1 - Math.min(1, u * 1.6);
  b.hips.y = -0.012 - 0.026 * deep;
  leg(b, 1, 0.28 + 0.4 * deep, 0.5 + 0.55 * deep);
  leg(b, -1, -0.35 - 0.65 * u, 0.12, 0.3);
  arm(b, 1, 1.45, 0.42 * (1 - u) + 0.12, 0.1);
  arm(b, -1, 1.45, -0.2, 0.1);
  b.chest.rx = 0.24 + 0.2 * u;
  b.head.rx = -0.4;
}
/** A spin: q 0 wide and slow .. 1 narrow, arms over the head. */
export function spin(b, q) {
  const over = max(0, q * 2 - 1),
    draw = Math.min(1, q * 2);
  arm(
    b,
    1,
    mix(mix(1.5, 0.25, draw), 2.95, over),
    mix(0.3, 0.75, draw) * (1 - over),
    mix(mix(0.1, 1.9, draw), 0.35, over),
    -0.5 * draw * (1 - over),
  );
  arm(
    b,
    -1,
    mix(mix(1.5, 0.25, draw), 2.95, over),
    mix(0.3, 0.75, draw) * (1 - over),
    mix(mix(0.1, 1.9, draw), 0.35, over),
    -0.5 * draw * (1 - over),
  );
  leg(b, 1, 0.02, 0.06);
  leg(b, -1, mix(0.9, 0.12, draw), mix(0.7, 0.4, draw), mix(0.5, -0.12, draw));
  b.chest.rx = -0.05 * over;
  b.head.rx = -0.16 - 0.2 * over;
}
/** One arm out, a knee that gives: thank you. u 0..1..0 */
export function curtsy(b, u) {
  b.hips.y = -0.03 * u;
  leg(b, 1, 0.45 * u, 0.85 * u);
  leg(b, -1, -0.45 * u, 0.95 * u, 0.02);
  arm(b, 1, 1.05 + 0.25 * u, 0.1, 0.25);
  arm(b, -1, mix(1.05, 0.12, u), mix(0.1, 0.75, u), mix(0.25, 1.75, u), -0.45 * u);
  b.chest.rx = 0.62 * u;
  b.head.rx = 0.16 * u;
}
/** A gentleman with his hands on his back. */
export function stroll(b, t, { k = 1 } = {}) {
  const s = sin(t * TAU),
    l = max(0, s) * k,
    r = max(0, -s) * k;
  b.root.rz = -0.06 * s * k;
  b.hips.y = -0.006;
  leg(b, 1, 0.14 - 0.55 * l, 0.24, 0.05 + 0.2 * l);
  leg(b, -1, 0.14 - 0.55 * r, 0.24, 0.05 + 0.2 * r);
  for (const [a, f, q] of [
    [b.armL, b.foreL, 1],
    [b.armR, b.foreR, -1],
  ]) {
    a.rx = 0.62;
    a.rz = q * 0.16;
    f.rz = -q * 1.05;
    f.rx = 0.12;
  }
  b.chest.rx = 0.16;
  b.head.rx = -0.12;
  b.head.ry = 0.35 * sin(t * 0.53) * sin(t * 0.31 + 1);
}
/** The first time on skates: small steps, both hands on the back of a chair. */
export function learn(b, t) {
  const s = sin(t * TAU);
  leg(b, 1, 0.16 * s, 0.2 + 0.2 * max(0, cos(t * TAU)), 0.08);
  leg(b, -1, -0.16 * s, 0.2 + 0.2 * max(0, -cos(t * TAU)), 0.08);
  arm(b, 1, 0.02, 1.05 + 0.03 * s, 0.3);
  arm(b, -1, 0.02, 1.05 - 0.03 * s, 0.3);
  b.root.rz = 0.035 * s;
  b.hips.y = -0.01;
  b.chest.rx = 0.26;
  b.head.rx = -0.16;
}
/** Arms like an airplane, because one can. */
export function plane(b, t, { k = 1 } = {}) {
  const s = sin(t * TAU);
  MOVES.skate(b, t, { k: 0.55 * k });
  arm(b, 1, 1.5 + 0.22 * sin(t * 2.3), 0.06, 0.05);
  arm(b, -1, 1.5 - 0.22 * sin(t * 2.3), 0.06, 0.05);
  b.chest.rz = 0.1 * sin(t * 2.3);
  b.chest.rx = 0.16;
  b.head.rx = -0.1;
  b.head.ry = 0.1 * s;
}
/** Rowing with both arms: it is not decided yet. u: how badly, 0..1 */
export function totter(b, t, { k = 1 } = {}) {
  const a = t * 11;
  b.root.rz = 0.16 * k * sin(t * 5.1);
  b.root.rx = -0.12 * k * sin(t * 6.3 + 1);
  leg(b, 1, 0.3 * k * sin(t * 7), 0.35);
  leg(b, -1, -0.3 * k * sin(t * 7), 0.35);
  arm(b, 1, 1.5 + 0.7 * k * sin(a), 0.7 * k * cos(a), 0.2);
  arm(b, -1, 1.5 + 0.7 * k * sin(a + 2), 0.7 * k * cos(a + 2), 0.2);
  b.hips.y = -0.015;
  b.head.rx = -0.1;
}
/** On the seat of one's trousers. u 0: still up .. 1: down there. laugh: how much */
export function sat(b, u, { t = 0, laugh = 1, hand = 0 } = {}) {
  b.hips.y = -0.152 * u;
  b.root.rx = 0;
  leg(b, 1, 1.42 * u, 0.12 * u, 0.24 * u);
  leg(b, -1, 1.36 * u, 0.3 * u, 0.24 * u);
  const h = u * laugh * sin(t * 13);
  arm(b, 1, 0.5 * u + 0.1, -0.5 * u, 0.1);
  arm(b, -1, mix(0.5 * u + 0.1, 0.35, hand), mix(-0.5 * u, 1.9, hand), 0.1);
  b.chest.rx = -0.2 * u + 0.05 * h;
  b.head.rx = -0.15 * u + 0.06 * h;
}
/** A hand held out to somebody down there. */
export function help(b, u, { t = 0 } = {}) {
  MOVES.stand(b, t);
  leg(b, 1, 0.3 * u, 0.4 * u, 0.06);
  leg(b, -1, -0.15 * u, 0.3 * u, 0.06);
  arm(b, -1, 0.12, 1.25 * u, 0.12);
  arm(b, 1, 0.3, 0.2 * u, 0.3);
  b.chest.rx = 0.42 * u;
  b.head.rx = 0.06 * u;
  b.hips.y = -0.012 * u;
}
