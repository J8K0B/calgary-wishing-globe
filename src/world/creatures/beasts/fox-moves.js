import { clamp, damp, lerp, smoothstep as ss } from '../../../core/random.js';
import { FOX_BONES, FOX_HINGE, FOX_MOUTH } from './fox.js';
import { spring } from './quad.js';

// The numbers of a fox in motion, for quad.js. Both strides are as long as they must be for the hind foot to step into the print of the forefoot: one neat line in the snow.
const { sin, cos, PI } = Math;
const DROOP = [-0.66, -0.12, 0.16, 0.24, 0.2],
  STREAM = [-0.2, -0.06, 0.05, 0.07, 0.06],
  LIFT = [1, 0.4, 0.3, 0.2, 0.2],
  WAG = [0.5, 0.6, 0.6, 0.5, 0.4],
  LIE = [0, 0.03, 0.02, 0.03, 0.05],
  CURL = [1.2, 1.02, 0.66, 0.46, 0.8],
  NODS = [11, 10, 9, 8.4, 8],
  SWAYS = [10, 9, 8, 7.4, 7]; // the five joints of the brush
export const FOX = {
  bones: FOX_BONES,
  tails: 5,
  brush: true,
  mane: 0,
  hinge: FOX_HINGE,
  close: 0.98,
  lid: 0.08,
  mouth: FOX_MOUTH,
  breath: 0.016,
  plump: 0.26,
  feet: { f: [0.0282, 0.0575, 0.016, -0.012], h: [0.034, -0.1175, 0.016, -0.012] },
  walk: { stride: 0.233, speed: 0.155, duty: 0.62, lift: 0.019, bob: 0.0018 },
  trot: { stride: 0.35, speed: 0.58, duty: 0.44, lift: 0.03, bob: 0.0065 },
  narrow: 0.2,
  corner: 0.13,
  turn: 3.0,
  push: 1.1,
  brake: 1.4,
  slack: 0.014,
  shuffle: 4.0,
  sway: 0.003,
  sink: 0.0015,
  press: 0.0012,
  kneel: 0.016,
  trotNeck: 0.2,
  neckAt: [0.25, 0.12],
  graze: [0.95, 0.55, -0.6],
  stoop: [0.022, 0.12, 0.004],
  earTurn: 0.6,
  // the brush: heavy at the root, light at the tip. It hangs and flows out behind; at a trot it streams; sitting, it lies round the paws.
  tail(q, i, T, last, dt, { A, wx, mv, g, t }) {
    const s = q.sat,
      run = mv * lerp(0.45, 1, g),
      lean = Math.asin(clamp(2 * q.bones.hips.quaternion.x, -0.99, 0.99)),
      late = i * 0.55;
    const up =
      lerp(DROOP[i], STREAM[i], run) +
      (i ? 0 : -lean * 0.8) +
      0.05 * run * sin(4 * PI * q.phase - late * 1.4) +
      0.025 * sin(t * 0.8 - late) * (1 - run) +
      A.tailX * LIFT[i];
    const out =
      0.1 * sin(t * 0.55 - late * 0.8) * (1 - run) +
      0.055 * run * sin(2 * PI * q.phase - late) +
      (i ? -last.z.v * 0.03 : 0) -
      q.w * 0.07 +
      A.tail * WAG[i] -
      wx * 0.1;
    const lie = i ? LIE[i] : -lean - 0.02,
      curl = q.curl * (CURL[i] + (i > 2 ? 0.16 * (i - 2) * q.flick : 0) + 0.015 * sin(t * 0.7 - late));
    spring(T.x, lerp(up, lie, s), NODS[i], lerp(0.42, 0.8, s), dt);
    spring(T.z, lerp(out, curl, s), SWAYS[i], lerp(0.36, 0.7, s), dt);
  },
};
/** Everything a fox does all the time; called by quad.js before the gestures. q.sat 0..1: how far it has sat down. */
export function foxPose(q) {
  q.sat = 0;
  q.satTo = 0;
  q.curl = 1;
  q.flick = 0;
  q.hush = 0;
  q.noted = 0;
  q.noteTo = 0;
  let next = 3,
    act = 0;
  q.pose = (A, dt) => {
    q.sat = damp(q.sat, q.satTo, q.satTo ? 4.2 : 6, dt);
    if (q.sat < 0.002 && !q.satTo) q.sat = 0;
    const k = ss(0, 1, q.sat),
      g = q.g * clamp(q.v / 0.12);
    A.dR += 0.1255 * k;
    A.dF += 0.012 * k;
    A.pitch -= 0.385 * k;
    A.push -= 0.03 * k;
    A.chestP += 0.3 * k;
    A.np += 0.12 * k;
    A.n2p -= 0.12 * k;
    A.hp += 0.61 * k;
    A.spineP += 0.02 * k;
    A.hp -= 0.2 * g;
    A.n2p += 0.06 * g; // at a trot head and back make one line
    // the forepaws stand close together, the hind paws come forward under it
    for (const l of q.legs)
      if (l.front) {
        l.reach = -0.077 * k;
        l.rx = -0.0085 * l.side * k;
      } else {
        l.sit = k;
        l.reach = 0.04 * k;
        l.rx = 0.0045 * l.side * k;
      }
    next -= dt;
    act = Math.max(0, act - dt);
    if (next < 0) {
      next = q.r.range(2.5, 9);
      act = 0.8;
    }
    q.flick = damp(q.flick, act > 0.35 ? 1 : 0, 9, dt); // the tip of the tail has thoughts of its own
    const fold = Math.max(1e-4, ss(0.45, 1, q.sat));
    q.bones.hamL.scale.setScalar(fold);
    q.bones.hamR.scale.setScalar(fold);
    q.noted = damp(q.noted, q.noteTo, 9, dt);
    q.bones.note.scale.setScalar(q.noted < 0.02 ? 1e-5 : q.noted * 1.35);
    A.jaw += 0.055 * q.noted;
  };
}
/** Up, once round in the air, and gone. land(u) is told how far it is. Resolves at the end of the jump. */
export function pirouette(q, each, T = 1.15) {
  return new Promise((done) => {
    let t = 0;
    const { x, y, z, h } = q,
      spin = q.r() < 0.5 ? 1 : -1;
    q.stop();
    q.satTo = 0;
    q.sat = 0;
    for (const l of q.legs) l.sw = false;
    q.hold = (dt) => {
      t += dt;
      const u = clamp(t / T),
        low = ss(0, 0.16, u) * (1 - ss(0.16, 0.26, u)),
        f = clamp((u - 0.18) / 0.82),
        up = f > 0 ? 0.36 * (1 - (1 - f) * (1 - f)) : 0,
        tuck = ss(0.2, 0.42, u);
      q.v = 0;
      q.g = 1;
      q.phase = 0.3;
      q.h = h + spin * 2 * PI * ss(0.16, 0.98, u);
      q.x = x + sin(h) * 0.1 * f;
      q.z = z + cos(h) * 0.1 * f;
      q.y = y;
      q.rise = up - 0.03 * low;
      q.curl = 1;
      for (const l of q.legs) {
        const lx = l.home[0],
          lz = l.home[1] + (l.front ? 0.018 : 0.012) * tuck;
        l.at.set(
          q.x + lx * cos(q.h) + lz * sin(q.h),
          y + up * (u < 0.18 ? 0 : 1) + (l.front ? 0.058 : 0.04) * tuck,
          q.z - lx * sin(q.h) + lz * cos(q.h),
        );
        l.yaw = q.h;
        l.pitch = 0.9 * tuck;
        l.flex = 0.7 * tuck;
      }
      each(u);
      if (u >= 1) {
        q.hold = null;
        q.rise = 0;
        done(true);
      }
    };
  });
}
/** Nose down to a scent, then up again. */
export function sniff(q, T = 2.6) {
  return q.do('sniff', T, (u, A, t) => {
    const e = ss(0, 0.5, t) * (1 - ss(T - 0.6, T, t));
    A.np += 0.75 * e;
    A.n2p += 0.4 * e;
    A.hp += (-0.35 + 0.04 * sin(t * 19)) * e;
    A.dF += 0.012 * e;
    A.ears += 0.15 * e;
  });
}
/** A shiver from the ears to the tail. */
export function shiver(q) {
  return q.do('shiver', 1.0, (u, A, t) => {
    const e = ss(0, 0.1, t) * (1 - ss(0.55, 1.0, t)),
      w = sin(t * 2 * PI * 4.6);
    A.hr += 0.45 * w * e;
    A.nr += 0.16 * sin(t * 2 * PI * 4.6 - 0.8) * e;
    A.roll += 0.05 * sin(t * 2 * PI * 4.6 - 1.6) * e;
    A.tail += 0.35 * sin(t * 2 * PI * 4.6 - 2.6) * e;
    A.lid += 0.8 * e;
  });
}
/** One small bark: a yip with the head thrown up a little. */
export function yip(q) {
  return q.do('yip', 0.7, (u, A, t) => {
    const e = ss(0, 0.07, t) * (1 - ss(0.18, 0.34, t)) + 0.8 * ss(0.32, 0.38, t) * (1 - ss(0.48, 0.66, t));
    A.jaw += 0.3 * e;
    A.hp -= 0.18 * e;
    A.np -= 0.08 * e;
  });
}
