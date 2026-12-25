import { clamp, damp, lerp, smoothstep as ss } from '../../../core/random.js';
import { HOUND_BONES, HOUND_HINGE, HOUND_MOUTH, SIT } from './hound.js';
import { sp, spring } from './quad.js';

// The numbers of a big dog in motion, for quad.js, and what he does with them. He is never in a hurry and always on his way to somebody. The tail begins it, and by the
// time it is in full swing the rest of the dog swings with it.
const { sin, asin, PI, atan2 } = Math;
const J = Object.fromEntries(Object.entries(HOUND_BONES).map(([n, [, p]]) => [n, p])),
  BASE = J.fl1[2] - J.hl1[2];
const UP = [0.5, 0.2, 0.18, 0.16, 0.14], //  a flag, carried high
  LOW = [0.05, 0.02, 0.06, 0.08, 0.1],
  WAG = [0.5, 0.2, 0.16, 0.14, 0.12],
  NODS = [9, 8.6, 8, 7.6, 7.2],
  SWAYS = [16, 13, 12, 11, 10];
export const HOUND = {
  bones: HOUND_BONES,
  tails: 5,
  brush: true,
  mane: 0,
  hinge: HOUND_HINGE,
  close: 1.12,
  lid: 0.1,
  mouth: HOUND_MOUTH,
  breath: 0.022,
  plump: 0.1,
  feet: { f: [0.0445, 0.071, 0.024, -0.018], h: [0.0505, -0.128, 0.024, -0.018] },
  walk: { stride: 0.262, speed: 0.17, duty: 0.63, lift: 0.024, bob: 0.0035 },
  trot: { stride: 0.37, speed: 0.5, duty: 0.46, lift: 0.036, bob: 0.0115 },
  narrow: 0.42,
  corner: 0.15,
  turn: 2.5,
  push: 0.9,
  brake: 1.2,
  slack: 0.018,
  shuffle: 3.6,
  sway: 0.007,
  sink: 0.002,
  press: 0.0012,
  kneel: 0.026,
  trotNeck: 0.1,
  neckAt: [0.32, 0.16],
  graze: [1.0, 0.6, -0.55],
  stoop: [0.03, 0.16, 0.004],
  earTurn: 0.1,
  tail(q, i, T, last, dt, { A, wx, mv, t }) {
    const s = q.sat,
      joy = q.joy,
      lean = asin(clamp(2 * q.bones.hips.quaternion.x, -0.99, 0.99)),
      high = clamp(0.35 + 0.65 * joy);
    const up =
        lerp(LOW[i], UP[i], high) +
        (i ? 0 : -lean * lerp(0.8, 1, s) + 0.18 * s) +
        A.tailX * (i ? 0.2 : 1) +
        0.03 * mv * sin(4 * PI * q.phase - i),
      out = WAG[i] * joy * sin(q.wag - i * 0.62) + 0.05 * sin(t * 0.6 - i * 0.5) * (1 - joy) - q.w * 0.08 + A.tail * WAG[i] - wx * 0.06;
    spring(T.x, up, NODS[i], 0.6, dt);
    spring(T.z, out, SWAYS[i], 0.6, dt);
  },
};
const LEAN = SIT.tilt - atan2(SIT.drop - 0.012, BASE); // the rest of the tilt comes from the hips going down

/** Everything he does all the time; called by quad.js before the gestures. sat 0..1: how far he has sat down. joy 0..1: how fast the tail goes. gape: how far the mouth
 *  is open; pant 0..1. finish() sets the ears, which are too long to have opinions: they hang, and fly. */
export function houndPose(q) {
  Object.assign(q, {
    sat: 0,
    satTo: 0,
    joy: 0.5,
    joyTo: 0.5,
    wag: 0,
    gape: 0.3,
    gapeTo: 0.3,
    pant: 1,
    panting: 0,
    aside: 0,
    asideTo: 0,
    brow: 0,
  });
  const ears = [0, 1].map(() => ({ a: sp(), b: sp(), c: sp(), d: sp() }));
  let py = 0,
    vy = 0;
  q.pose = (A, dt) => {
    q.sat = damp(q.sat, q.satTo, q.satTo ? 3.6 : 4.6, dt);
    if (q.sat < 0.002 && !q.satTo) q.sat = 0;
    const k = ss(0, 1, q.sat),
      calm = q.ctx.calm ? 0.45 : 1;
    q.joy = damp(q.joy, q.joyTo, 2.4, dt);
    q.wag += dt * lerp(4, 15, q.joy) * calm;
    A.dR += SIT.drop * k;
    A.dF += 0.01 * k;
    A.pitch -= LEAN * k;
    A.push -= SIT.back * k;
    A.chestP += 0.26 * k;
    A.np += 0.12 * k;
    A.n2p -= 0.06 * k;
    A.hp += 0.5 * k;
    for (const l of q.legs)
      if (l.front) {
        l.reach = -0.066 * k;
        l.rx = -0.004 * l.side * k;
      } else {
        l.sit = k;
        l.reach = 0.056 * k;
        l.rx = 0.012 * l.side * k;
      }
    // when the tail is happy, the hips have no choice
    q.bones.head.scale.setScalar(1.08);
    const w = sin(q.wag + 0.5) * q.joy * q.joy;
    A.hipY += 0.05 * w * (1 - 0.6 * k);
    A.sway += 0.003 * w;
    A.chestY -= 0.03 * w * (1 - 0.6 * k);
    const fold = Math.max(1e-4, ss(0.45, 1, q.sat));
    q.bones.hamL.scale.setScalar(fold);
    q.bones.hamR.scale.setScalar(fold);
    q.gape = damp(q.gape, q.gapeTo, 13, dt);
    q.panting += dt * 11.5 * calm;
    const p = q.pant * clamp(q.gape * 5) * (0.6 + 0.4 * sin(q.t * 0.7));
    A.jaw += q.gape + 0.032 * p * sin(q.panting);
    A.dF += 0.0012 * p * sin(q.panting + 0.6);
    A.hp += 0.006 * p * sin(q.panting + 0.3);
    q.aside = damp(q.aside, q.asideTo, 7, dt);
  };
  /** After Quad.update: ears, and eyes that look away without the head. */
  q.finish = (dt) => {
    const { bones: b } = q,
      e = b.head.matrixWorld.elements,
      s = Math.hypot(e[0], e[1], e[2]) || 1,
      pitch = asin(clamp(-e[9] / s, -1, 1)),
      roll = asin(clamp(e[1] / s, -1, 1)),
      v = clamp((e[13] - py) / s / Math.max(dt, 1e-3), -3, 3),
      bump = clamp((v - vy) * 0.6, -0.5, 0.5);
    py = e[13];
    vy = v;
    for (let i = 0; i < 2; i++) {
      const E = ears[i],
        side = i ? -1 : 1,
        turn = q.w * 0.12 + q.S.hy.v * 0.05; // they lag behind when he turns his head
      E.a.v -= bump * 1.6;
      spring(E.a, -pitch * 0.72 - 0.05 * clamp(q.v * 2), 11, 0.32, dt); // fore and aft: straight down, whatever the head does
      spring(E.c, -pitch * 0.2, 9, 0.28, dt);
      const out = Math.max(-0.06, -roll * side * 0.75 + turn * side + 0.04 + 0.9 * q.A.ears);
      E.b.v += Math.abs(bump) * 2.4;
      spring(E.b, out, 11, 0.34, dt);
      spring(E.d, out * 0.5, 9, 0.28, dt);
      E.b.x = Math.max(E.b.x, -0.1);
      E.d.x = Math.max(E.d.x, -0.12);
      b[i ? 'earR' : 'earL'].rotation.set(E.a.x, 0, E.b.x * side);
      b[i ? 'flapR' : 'flapL'].rotation.set(E.c.x, 0, E.d.x * side);
    }
    b.eyeL.rotation.y = b.eyeR.rotation.y = q.eye + q.aside;
  };
}

/** One bark, from the bottom of a large chest. */
export function bark(q) {
  return q.do('bark', 0.62, (u, A, t) => {
    const e = ss(0, 0.06, t) * (1 - ss(0.12, 0.34, t));
    A.jaw += 0.2 * e;
    A.hp -= 0.26 * e;
    A.np -= 0.08 * e;
    A.dF -= 0.014 * e;
    A.push -= 0.008 * e;
    A.ears += 0.4 * e;
  });
}
/** The head goes to one side: he is thinking, and it shows. */
export function ponder(q, T = 1.3, side = 1) {
  return q.do('ponder', T, (u, A, t) => {
    const e = ss(0, 0.26, t) * (1 - ss(T - 0.26, T, t));
    A.hr += 0.42 * side * e;
    A.nr += 0.08 * side * e;
    A.hy -= 0.1 * side * e;
    A.hp -= 0.05 * e;
    A.lid -= 0.12 * e;
    q.asideTo = u < 1 ? 0.24 * side * ss(0.2, 0.5, t) * (1 - ss(T - 0.3, T, t)) : 0;
  });
}
/** Something went down. */
export function gulp(q) {
  return q.do('gulp', 0.6, (u, A, t) => {
    const e = ss(0, 0.16, t) * (1 - ss(0.3, 0.6, t));
    A.np += 0.12 * e;
    A.hp -= 0.16 * e;
    A.lid += 0.8 * ss(0, 0.1, t) * (1 - ss(0.3, 0.5, t));
  });
}
/** Pleased to meet you. */
export function paw(q, T = 2.4, side = 1) {
  return q.do('paw', T, (u, A, t) => {
    const e = ss(0, 0.35, t) * (1 - ss(T - 0.4, T, t)),
      l = q.legs.find((a) => a.front && a.side === side);
    l.lift = 0.105 * e + 0.012 * e * sin(t * 7);
    l.rz += 0.052 * e;
    l.cock = -0.5 * e;
    A.roll += 0.06 * side * e;
    A.sway -= 0.012 * side * e;
    A.hr -= 0.1 * side * e;
  });
}
/** Wet dog. From the nose to the end of the tail, and everything that hangs goes round. */
export function shake(q) {
  return q.do('shake', 1.5, (u, A, t) => {
    const e = ss(0, 0.15, t) * (1 - ss(0.95, 1.5, t)),
      f = t * 2 * PI * 4.1;
    A.hr += 0.7 * sin(f) * e;
    A.nr += 0.2 * sin(f - 0.8) * e;
    A.roll += 0.1 * sin(f - 1.7) * e;
    A.tail += 1.1 * sin(f - 2.8) * e;
    A.ears += 0.9 * e * Math.abs(sin(f));
    A.lid += 0.9 * e;
    A.dF += 0.012 * e;
  });
}
/** Elbows down, rump up: come on. */
export function bow(q, T = 1.8) {
  return q.do('bow', T, (u, A, t) => {
    const e = ss(0, 0.3, t) * (1 - ss(T - 0.4, T, t));
    A.dF += 0.074 * e;
    A.push += 0.014 * e;
    A.np -= 0.32 * e;
    A.hp -= 0.1 * e;
    A.tailX += 0.4 * e;
    for (const l of q.legs) if (l.front) l.rz += 0.05 * e;
  });
}
/** Nose into somebody's mitten. */
export function sniff(q, T = 1.8) {
  return q.do('sniff', T, (u, A, t) => {
    const e = ss(0, 0.4, t) * (1 - ss(T - 0.5, T, t));
    A.np += 0.22 * e;
    A.n2p -= 0.06 * e;
    A.hp += (-0.12 + 0.03 * sin(t * 18)) * e;
    A.push += 0.01 * e;
  });
}
