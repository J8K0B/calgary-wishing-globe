import { clamp, damp, lerp, smoothstep as ss } from '../../../core/random.js';
import { COYOTE_BONES, COYOTE_HINGE, COYOTE_MOUTH, SIT } from './coyote.js';
import { spring } from './quad.js';

// The numbers of a coyote in motion, for quad.js, and what he does with them. He trots like somebody with an appointment: long legs, head low, tail lower, and the
// hind foot set into the print of the forefoot, so that he leaves one neat line in the snow.
const { sin, cos, PI, hypot, atan2 } = Math;
const J = Object.fromEntries(Object.entries(COYOTE_BONES).map(([n, [, p]]) => [n, p])),
  BASE = J.fl1[2] - J.hl1[2];
const DROOP = [-0.98, -0.08, 0.13, 0.2, 0.18],
  STREAM = [-0.6, -0.04, 0.1, 0.12, 0.1],
  LIFT = [1, 0.4, 0.3, 0.2, 0.2],
  WAG = [0.5, 0.6, 0.6, 0.5, 0.4],
  LIE = [0, 0.03, 0.02, 0.03, 0.05],
  CURL = [1.2, 1.04, 0.72, 0.56, 0.8],
  NODS = [11, 10, 9, 8.4, 8],
  SWAYS = [10, 9, 8, 7.4, 7]; // the five joints of the brush
export const COYOTE = {
  bones: COYOTE_BONES,
  tails: 5,
  brush: true,
  mane: 0,
  hinge: COYOTE_HINGE,
  close: 0.98,
  lid: 0.14,
  mouth: COYOTE_MOUTH,
  breath: 0.016,
  plump: 0.2,
  feet: { f: [0.029, 0.0595, 0.0165, -0.0125], h: [0.0346, -0.1245, 0.0165, -0.0125] },
  walk: { stride: 0.2453, speed: 0.165, duty: 0.62, lift: 0.021, bob: 0.0018 },
  trot: { stride: 0.368, speed: 0.62, duty: 0.43, lift: 0.036, bob: 0.0075 },
  narrow: 0.16,
  corner: 0.13,
  turn: 3.0,
  push: 1.1,
  brake: 1.4,
  slack: 0.014,
  shuffle: 4.0,
  sway: 0.003,
  sink: 0.0015,
  press: 0.0012,
  kneel: 0.017,
  trotNeck: 0.34,
  neckAt: [0.29, 0.13],
  graze: [1.0, 0.62, -0.62],
  stoop: [0.03, 0.16, 0.004],
  earTurn: 0.6,
  // the brush: heavy at the root, light at the end. It hangs; at a trot it hangs a little less; sitting, it lies round the paws
  tail(q, i, T, last, dt, { A, wx, mv, g, t }) {
    const s = q.sat,
      run = mv * lerp(0.45, 1, g),
      lean = Math.asin(clamp(2 * q.bones.hips.quaternion.x, -0.99, 0.99)),
      late = i * 0.55;
    const up =
      lerp(DROOP[i], STREAM[i], run) +
      (i ? 0 : -lean * 0.8) +
      0.045 * run * sin(4 * PI * q.phase - late * 1.4) +
      0.025 * sin(t * 0.8 - late) * (1 - run) +
      A.tailX * LIFT[i];
    const out =
      0.08 * sin(t * 0.55 - late * 0.8) * (1 - run) +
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
const LEAN = SIT.tilt - atan2(SIT.drop - 0.012, BASE); // the rest of the tilt comes from the hips going down

/** Everything he does all the time; called by quad.js before the gestures. sat 0..1: how far he has sat down. Besides that he has eyes, a tongue and an eyebrow of
 *  his own: `aside` turns both eyes without the head, `lick` 0..1 runs the tongue over the nose, `wink` 0..1 shuts one eye. finish() sets them after the others. */
export function coyotePose(q) {
  Object.assign(q, { sat: 0, satTo: 0, curl: 1, flick: 0, noted: 0, noteTo: 0, aside: 0, asideTo: 0, lick: 0, wink: 0, pant: 0 });
  let next = 3,
    act = 0;
  q.pose = (A, dt) => {
    q.sat = damp(q.sat, q.satTo, q.satTo ? 4.2 : 6, dt);
    if (q.sat < 0.002 && !q.satTo) q.sat = 0;
    const k = ss(0, 1, q.sat),
      g = q.g * clamp(q.v / 0.12);
    A.dR += SIT.drop * k;
    A.dF += 0.012 * k;
    A.pitch -= LEAN * k;
    A.push -= SIT.back * k;
    A.chestP += 0.3 * k;
    A.np += 0.12 * k;
    A.n2p -= 0.12 * k;
    A.hp += 0.6 * k;
    A.spineP += 0.02 * k;
    A.hp -= 0.3 * g;
    A.n2p += 0.04 * g;
    // the forepaws stand close together, the hind paws come forward under him
    for (const l of q.legs)
      if (l.front) {
        l.reach = -0.078 * k;
        l.rx = -0.0085 * l.side * k;
      } else {
        l.sit = k;
        l.reach = 0.042 * k;
        l.rx = 0.0045 * l.side * k;
      }
    next -= dt;
    act = Math.max(0, act - dt);
    if (next < 0) {
      next = q.r.range(2.5, 9);
      act = 0.8;
    }
    q.flick = damp(q.flick, act > 0.35 ? 1 : 0, 9, dt); // the end of the tail has thoughts of its own
    const fold = Math.max(1e-4, ss(0.45, 1, q.sat));
    q.bones.hamL.scale.setScalar(fold);
    q.bones.hamR.scale.setScalar(fold);
    q.noted = damp(q.noted, q.noteTo, 9, dt);
    q.bones.note.scale.setScalar(q.noted < 0.02 ? 1e-5 : q.noted);
    A.jaw += 0.05 * q.noted;
    q.aside = damp(q.aside, q.asideTo, 7, dt);
  };
  /** After Quad.update: what the shared animal knows nothing of. */
  q.finish = () => {
    const { bones: b, t } = q,
      out = q.lick,
      p = Math.max(out, q.pant);
    b.eyeL.rotation.y = b.eyeR.rotation.y = q.eye + q.aside;
    if (q.wink > 0.01) b.lidL.quaternion.setFromAxisAngle(COYOTE.hinge[0], -Math.max(q.wink, 0.1) * COYOTE.close);
    const T = b.tongue,
      R = T.userData.rest;
    T.position.set(R.x, R.y + 0.004 * out + 0.0015 * q.pant, R.z + 0.017 * out + 0.013 * q.pant + 0.0025 * q.pant * sin(t * 14));
    T.rotation.set(-0.95 * out + 0.42 * q.pant, 0.5 * out * sin(PI * 2 * out), 0);
    T.scale.set(1, 1, 1 + 0.35 * p);
  };
}

/** One small bark: a yip with the head thrown up a little. */
export function yip(q) {
  return q.do('yip', 0.7, (u, A, t) => {
    const e = ss(0, 0.07, t) * (1 - ss(0.18, 0.34, t)) + 0.8 * ss(0.32, 0.38, t) * (1 - ss(0.48, 0.66, t));
    A.jaw += 0.34 * e;
    A.hp -= 0.2 * e;
    A.np -= 0.09 * e;
  });
}
/** Muzzle to the sky, ears back, eyes shut, and a long one. T: seconds. key: how he holds his head, for singers who are not of one mind. */
export function howl(q, T = 3.6, key = 0) {
  return q.do('howl', T, (u, A, t) => {
    const e = ss(0, 0.55, t) * (1 - ss(T - 0.55, T, t)),
      v = ss(0.45, 0.8, t) * (1 - ss(T - 1.0, T - 0.45, t)), // the voice
      shake = sin(t * 2 * PI * 5.2) * v;
    A.np -= (0.34 + 0.05 * key) * e;
    A.n2p -= 0.3 * e;
    A.hp -= (0.82 - 0.1 * key) * e + 0.012 * shake + 0.1 * v * sin((u * 3 + key) * PI);
    A.jaw += (0.26 + 0.05 * sin(u * 9 + key * 3)) * v + 0.012 * shake;
    A.ears += 0.75 * e;
    A.lid += 0.85 * ss(0.3, 0.7, t) * (1 - ss(T - 0.8, T - 0.3, t));
    A.hy += 0.06 * key * e;
    A.dF -= 0.006 * v;
  });
}
/** It has been a long shift. */
export function yawn(q, T = 2.7) {
  return q.do('yawn', T, (u, A, t) => {
    const e = ss(0.1, 0.9, t) * (1 - ss(T - 0.95, T - 0.35, t));
    A.jaw += 0.52 * e;
    A.hp -= 0.34 * e;
    A.np -= 0.1 * e;
    A.ears += 0.75 * e;
    A.lid += 1.0 * ss(0.5, 0.95, t) * (1 - ss(T - 0.8, T - 0.2, t));
    A.hr += 0.1 * e * sin(t * 2.2);
    q.lick = 0.0;
    q.pant = 0.55 * e;
    if (u >= 1) q.pant = 0;
  });
}
/** The tongue goes once over the nose. */
export function lick(q, T = 0.7) {
  return q.do('lick', T, (u, A) => {
    const e = sin(PI * clamp(u));
    q.lick = e;
    A.jaw += 0.13 * e;
    A.hp -= 0.05 * e;
    if (u >= 1) q.lick = 0;
  });
}
export function wink(q) {
  return q.do('wink', 0.75, (u, A, t) => {
    q.wink = ss(0, 0.12, t) * (1 - ss(0.42, 0.7, t));
    A.hr += 0.12 * ss(0, 0.2, t) * (1 - ss(0.4, 0.75, t));
    if (u >= 1) q.wink = 0;
  });
}
/** Nose down to a scent, then up again. */
export function sniff(q, T = 2.6) {
  return q.do('sniff', T, (u, A, t) => {
    const e = ss(0, 0.5, t) * (1 - ss(T - 0.6, T, t));
    A.np += 0.85 * e;
    A.n2p += 0.45 * e;
    A.hp += (-0.35 + 0.04 * sin(t * 19)) * e;
    A.dF += 0.016 * e;
    A.ears += 0.15 * e;
  });
}
/** Nose out toward something as high as his head, and a look into it. */
export function peer(q, T = 2.2) {
  return q.do('peer', T, (u, A, t) => {
    const e = ss(0, 0.5, t) * (1 - ss(T - 0.5, T, t));
    A.np += 0.3 * e;
    A.n2p -= 0.1 * e;
    A.hp += (-0.25 + 0.03 * sin(t * 17)) * e;
    A.hr += 0.16 * e * sin(t * 1.7);
    A.push += 0.008 * e;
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
/** Elbows down, rump up, the brush going: an invitation, or good manners, who can tell. */
export function bow(q, T = 1.9) {
  return q.do('bow', T, (u, A, t) => {
    const e = ss(0, 0.32, t) * (1 - ss(T - 0.42, T, t));
    A.dF += 0.088 * e;
    A.push += 0.012 * e;
    A.np -= 0.34 * e;
    A.hp -= 0.12 * e;
    A.ears += 0.25 * e;
    A.tailX += 0.7 * e;
    A.tail += 0.5 * e * sin(t * 2 * PI * 2.6);
    for (const l of q.legs) if (l.front) l.rz += 0.045 * e;
  });
}
/** What every coyote does over a mouse under the snow: up on his toes, high in the air, and down on his nose. land() when he touches, each(u) all the time.
 *  Resolves when he stands again, with nothing. */
export function pounce(q, { land, T = 1.05, far = 0.3 } = {}) {
  return new Promise((done) => {
    let t = 0,
      hit = false;
    const { x, z, h } = q,
      gx = x + sin(h) * far,
      gz = z + cos(h) * far,
      y0 = q.y,
      y1 = q.ground(gx, gz),
      crouch = 0.42,
      stay = 0.75,
      rise = 0.5;
    q.stop();
    for (const l of q.legs) l.sw = false;
    let dip = 0;
    q.do('pounce', crouch + T + stay + rise, (u, A) => {
      const low = ss(0, 0.3, t) * (1 - ss(crouch - 0.02, crouch + 0.1, t)),
        f = clamp((t - crouch) / T),
        air = f > 0 && f < 1 ? 1 : 0;
      A.dF += 0.035 * low;
      A.dR += 0.05 * low;
      A.tail += 0.3 * low * sin(t * 26);
      A.ears -= 0.3 * low;
      // up with the nose, and over
      const over = air ? lerp(-0.55, 0.75, ss(0.05, 0.9, f)) : 0;
      A.pitch += over * (1 - ss(0.94, 1, f));
      dip = ss(crouch + T - 0.1, crouch + T + 0.05, t) * (1 - ss(crouch + T + stay, crouch + T + stay + rise * 0.7, t));
      A.dF += 0.05 * dip;
      A.np += (1.15 * dip + 0.35 * air) * 1;
      A.n2p += 0.6 * dip;
      A.hp += -0.1 * dip + 0.02 * dip * sin(t * 30);
      A.tailX += 0.9 * dip + 0.4 * air;
      A.tail += 0.35 * dip * sin(t * 11);
    });
    q.hold = (dt) => {
      t += dt;
      const f = clamp((t - crouch) / T),
        up = 4 * 0.3 * f * (1 - f),
        e = f;
      q.v = 0;
      q.x = lerp(x, gx, e);
      q.z = lerp(z, gz, e);
      q.y = lerp(y0, y1, e);
      q.rise = up;
      const tuck = ss(0.05, 0.3, f) * (1 - ss(0.72, 0.98, f));
      for (const l of q.legs) {
        const lx = l.home[0],
          lz = l.home[1] + (l.front ? 0.03 : -0.02) * tuck;
        l.at.set(
          q.x + lx * cos(h) + lz * sin(h),
          (f > 0 && f < 1 ? q.y + up : q.ground(q.x + lx * cos(h) + lz * sin(h), q.z - lx * sin(h) + lz * cos(h))) +
            (l.front ? 0.05 : 0.03) * tuck,
          q.z - lx * sin(h) + lz * cos(h),
        );
        l.yaw = h;
        l.pitch = (l.front ? 0.9 : 1.1) * tuck;
        l.flex = 0.65 * tuck;
      }
      if (f >= 1 && !hit) {
        hit = true;
        land?.();
      }
      if (t >= crouch + T + stay + rise) {
        q.hold = null;
        q.rise = 0;
        done(true);
      }
    };
  });
}
export { hypot };
