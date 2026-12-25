import { clamp, smoothstep as ss } from '../../../core/random.js';
import { HORSE_BONES, HORSE_HINGE, HORSE_MOUTH } from './horse.js';
import { spring } from './quad.js';

// The numbers of a horse in motion, for quad.js. Lengths in units, speeds in units per second.
const { sin, PI } = Math,
  NOD = [9, 8, 7.4, 7],
  WAG = [8.2, 7.6, 7, 6.6];
export const HORSE = {
  bones: HORSE_BONES,
  tails: 4,
  mane: 0.105,
  hinge: HORSE_HINGE,
  close: 1.41,
  lid: 0.05,
  mouth: HORSE_MOUTH,
  feet: { f: [0.072, 0.188, 0.034, -0.028], h: [0.075, -0.237, 0.034, -0.028] }, // middle of the sole: x, z; from there to the toe and to the heel
  walk: { stride: 0.62, speed: 0.34, duty: 0.63, lift: 0.036, bob: 0.005 },
  trot: { stride: 0.84, speed: 1.02, duty: 0.41, lift: 0.07, bob: 0.02 },
  narrow: 0.74,
  corner: 0.24,
  turn: 1.9,
  push: 0.85,
  brake: 1.15,
  slack: 0.03,
  shuffle: 3.0,
  sway: 0.01,
  sink: 0.003,
  press: 0.004,
  kneel: 0.034,
  trotNeck: -0.1,
  neckAt: [0.8, 0.34],
  graze: [1.42, 0.42, -1.0],
  stoop: [0.04, 0.16, 0.02],
  // four joints of hair: the first is lifted by the animal, the others follow it late
  tail(q, i, T, last, dt, { A, wx, wz, mv, g, t }) {
    const lean = 2 * q.bones.hips.quaternion.x,
      tx = i
        ? 0.1 * g * mv + A.tailX * 0.3 - last.x.v * 0.05 - wz * 0.1
        : -lean + 0.04 + 0.42 * g * mv + A.tailX - wz * 0.22 - clamp(q.acc, -1, 1) * 0.1,
      tz = i
        ? A.tail * 0.42 - last.z.v * 0.06 + wx * 0.1
        : A.tail * 0.75 + wx * 0.2 + 0.045 * sin(t * 0.63) + 0.03 * sin(t * 0.37 + 2) - q.w * 0.1;
    spring(T.x, tx, NOD[i], 0.34, dt);
    spring(T.z, tz, WAG[i], 0.3, dt);
  },
};

/** The bow of a trained horse: one foreleg slides out, the other folds, the chest goes down and the neck arches. Held, and up again. */
export function bow(q, { deep = 1, hold = 1.8 } = {}) {
  const T = 3.5 + hold,
    [, fold, , out] = q.legs;
  return q.do('bow', T, (u, A, t) => {
    const a = ss(0.05, 0.75, t) * (1 - ss(T - 0.85, T - 0.12, t)),
      d = ss(0.5, 1.7, t) * (1 - ss(T - 1.75, T - 0.5, t)) * deep,
      neck = ss(0.35, 1.65, t) * (1 - ss(T - 1.6, T - 0.25, t)) * deep,
      breath = 0.004 * sin(t * 2.6) * d;
    out.rz = 0.148 * a;
    out.lift = 0.03 * (sin(PI * ss(0.05, 0.75, t)) + sin(PI * ss(T - 0.85, T - 0.12, t)));
    out.pitch = 0;
    fold.fold = ss(0.55, 1.45, t) * (1 - ss(T - 1.55, T - 0.75, t));
    A.dF += 0.192 * d + breath;
    A.dR += 0.01 * d;
    A.push -= 0.07 * d;
    A.np += 0.34 * neck;
    A.n2p += 0.46 * neck;
    A.hp -= 0.26 * neck;
    A.lid += 0.75 * ss(1.2, 2.0, t) * (1 - ss(T - 1.7, T - 1.0, t));
    A.ears += 0.1 * d;
    A.tailX += 0.1 * d;
  });
}
/** Take the weight off one hind leg: the hoof rests on its toe, the hip on that side drops. side 1 left, -1 right. */
export function rest(q, side, seconds) {
  const l = q.legs[side > 0 ? 0 : 2];
  return q.do('rest', seconds, (u, A, t) => {
    const k = ss(0, 1.1, t) * (1 - ss(seconds - 0.7, seconds, t));
    if (q.v > 0.05) return;
    l.cock = 0.98 * k;
    l.rz = 0.03 * k;
    l.lift = 0.012 * sin(PI * ss(0, 1.1, t)) * k;
    A.roll += -0.05 * side * k;
    A.sway -= 0.012 * side * k;
    A.dR += 0.006 * k;
  });
}
/** From the poll to the withers: ears flap, mane flies, bells ring. */
export function toss(q, power = 1) {
  return q.do('toss', 1.25, (u, A, t) => {
    const e = ss(0, 0.12, t) * (1 - ss(0.65, 1.2, t)) * power,
      w = sin(t * 2 * PI * 3.6);
    A.hr += 0.42 * w * e;
    A.nr += 0.13 * sin(t * 2 * PI * 3.6 - 0.8) * e;
    A.hy += 0.1 * w * e;
    A.np += 0.14 * e;
    A.earY += 0.6 * w * e;
    A.lid += 0.7 * e;
  });
}
/** Hrrr: lips and nostrils flutter. */
export function snort(q) {
  return q.do('snort', 0.9, (u, A, t) => {
    const e = ss(0, 0.1, t) * (1 - ss(0.5, 0.85, t));
    A.hp += 0.1 * e;
    A.np += 0.05 * e;
    A.jaw += (0.05 + 0.035 * sin(t * 70)) * e;
    A.hr += 0.02 * sin(t * 40) * e;
  });
}
export function nicker(q) {
  return q.do('nicker', 1.35, (u, A, t) => {
    const e = ss(0, 0.18, t) * (1 - ss(1.0, 1.35, t));
    A.jaw += (0.1 + 0.04 * sin(t * 46)) * e;
    A.hp -= 0.1 * e;
    A.np -= 0.05 * e;
    A.hy += 0.01 * sin(t * 46) * e;
    A.ears -= 0.15 * e;
  });
}
/** Head down to the hand of the visitor, eyes half closed. */
export function stroked(q, seconds = 3.4) {
  return q.do('stroked', seconds, (u, A, t) => {
    const e = ss(0, 0.55, t) * (1 - ss(seconds - 0.9, seconds, t));
    A.np += 0.62 * e;
    A.n2p += 0.26 * e;
    A.hp -= 0.42 * e;
    A.dF += 0.012 * e;
    A.lid += (0.5 + 0.12 * sin(t * 1.7)) * ss(0.7, 1.4, t) * e;
    A.ears += 0.22 * e;
    A.hr += 0.045 * sin(t * 2.2) * e;
    A.hy += 0.05 * sin(t * 1.4) * e;
  });
}
