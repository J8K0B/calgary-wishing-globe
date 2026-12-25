import { clamp, smoothstep as ss } from '../../../core/random.js';
import { HORSE_BONES, HORSE_HINGE, HORSE_MOUTH, SIZE as K } from './horse.js';
import { spring } from './quad.js';

// The numbers of a horse in motion, for quad.js. Lengths in units, speeds in units per second; those with a K are measured on the model.
const { sin, cos, PI } = Math,
  NOD = [9, 8, 7.4, 7],
  WAG = [8.2, 7.6, 7, 6.6];
export const HORSE = {
  bones: HORSE_BONES,
  tails: 4,
  mane: 0.075 * K,
  hinge: HORSE_HINGE,
  close: 1.41,
  lid: 0.05,
  mouth: HORSE_MOUTH,
  feet: { f: [0.072 * K, 0.188 * K, 0.034 * K, -0.028 * K], h: [0.075 * K, -0.237 * K, 0.034 * K, -0.028 * K] }, // middle of the sole: x, z; from there to the toe and to the heel
  walk: { stride: 0.7 * K, speed: 0.38 * K, duty: 0.63, lift: 0.04 * K, bob: 0.005 * K },
  trot: { stride: 0.98 * K, speed: 1.2 * K, duty: 0.41, lift: 0.08 * K, bob: 0.022 * K },
  narrow: 0.74,
  corner: 0.2,
  turn: 1.9,
  push: 0.6,
  brake: 0.85,
  slack: 0.03 * K,
  shuffle: 3.0,
  sway: 0.01 * K,
  sink: 0.004 * K,
  press: 0.005 * K,
  kneel: 0.034 * K,
  trotNeck: -0.1,
  neckAt: [0.86 * K, 0.34 * K],
  graze: [1.5, 0.5, -1.05],
  stoop: [0.05 * K, 0.2, 0.02 * K],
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
      breath = 0.004 * K * sin(t * 2.6) * d;
    out.rz = 0.165 * K * a;
    out.lift = 0.03 * K * (sin(PI * ss(0.05, 0.75, t)) + sin(PI * ss(T - 0.85, T - 0.12, t)));
    out.pitch = 0;
    fold.fold = ss(0.55, 1.45, t) * (1 - ss(T - 1.55, T - 0.75, t));
    A.dF += 0.22 * K * d + breath;
    A.dR += 0.01 * K * d;
    A.push -= 0.075 * K * d;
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
    l.rz = 0.03 * K * k;
    l.lift = 0.012 * K * sin(PI * ss(0, 1.1, t)) * k;
    A.roll += -0.05 * side * k;
    A.sway -= 0.012 * K * side * k;
    A.dR += 0.006 * K * k;
  });
}
/** From the poll to the withers: ears flap, mane flies, leather creaks. */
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
    A.dF += 0.012 * K * e;
    A.lid += (0.5 + 0.12 * sin(t * 1.7)) * ss(0.7, 1.4, t) * e;
    A.ears += 0.22 * e;
    A.hr += 0.045 * sin(t * 2.2) * e;
    A.hy += 0.05 * sin(t * 1.4) * e;
  });
}
/** One forefoot scrapes at the snow: that means hello, or hurry up. scrape(foot) is called whenever the hoof bites. */
export function paw(q, { times = 3, side = 1, scrape } = {}) {
  const l = q.legs[side > 0 ? 1 : 3],
    each = 0.78,
    T = 0.5 + times * each + 0.4;
  let bitten = 0;
  return q.do('paw', T, (u, A, t) => {
    const e = ss(0, 0.45, t) * (1 - ss(T - 0.45, T, t)),
      k = clamp((t - 0.35) / each, 0, times),
      f = k % 1,
      on = t > 0.35 && k < times,
      up = on ? ss(0, 0.3, f) * (1 - ss(0.38, 0.52, f)) : 0,
      reach = on ? (f < 0.45 ? ss(0.05, 0.42, f) : 1 - ss(0.5, 0.98, f)) : 0;
    if (q.v > 0.05) return;
    l.lift = K * (0.012 * e + 0.12 * up * e);
    l.rz = K * (0.03 + 0.15 * reach) * e;
    l.cock = (0.5 * up - 0.28 * (1 - up) * reach + 0.12) * e;
    A.dF += 0.01 * K * e;
    A.sway -= 0.012 * K * side * e;
    A.np += 0.12 * e + 0.05 * sin(k * 2 * PI) * e;
    A.hp += 0.06 * e;
    A.ears -= 0.1 * e;
    if (on && f > 0.5 && Math.floor(k) >= bitten) {
      bitten = Math.floor(k) + 1;
      scrape?.(l);
    }
  });
}
/** Munching. bite(i) is called at every bite. */
export function munch(q, { bites = 4, bite } = {}) {
  const T = 0.5 + bites * 0.62;
  let n = 0;
  return q.do('munch', T, (u, A, t) => {
    const e = ss(0, 0.2, t) * (1 - ss(T - 0.3, T, t)),
      k = (t - 0.25) / 0.62,
      f = ((k % 1) + 1) % 1;
    A.jaw += 0.16 * e * sin(PI * clamp(f * 1.25)) ** 2;
    A.jawY += 0.07 * e * sin(2 * PI * f);
    A.hp += 0.05 * e * cos(2 * PI * f);
    A.ears += 0.08 * e;
    if (k > n && n < bites) bite?.(n++);
  });
}
