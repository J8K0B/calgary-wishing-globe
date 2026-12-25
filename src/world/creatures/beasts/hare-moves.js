import { Vector3 } from 'three';
import { angleDelta, clamp, damp, lerp, makeRng, noise3, smoothstep as ss } from '../../../core/random.js';
import { Looks, beastMaterial } from './coat.js';
import { HARE_BONES, HARE_HINGE } from './hare.js';
import { Task, done } from '../lib/task.js';

// How a jackrabbit moves. She has no walk and no trot: there is sitting, and there are leaps. A leap goes from one place to the next: the hind feet push, the body
// stretches, the forefeet touch, the back closes like a bow and the hind feet land in front of them. At a run one leap grows out of the last, and at every other
// one she changes her mind about where she is going.
//
// All of it happens in the plane of her nose and her tail. The spine is a chain of angles in it, and every leg is told where its foot is and finds the rest itself.
const { PI, sin, cos, atan2, hypot, abs, max, min, acos } = Math;
const J = Object.fromEntries(Object.entries(HARE_BONES).map(([n, [, p]]) => [n, p]));
const yz = (n) => [J[n][1], J[n][2]],
  diff = (a, b) => [a[0] - b[0], a[1] - b[1]],
  arg = (v) => atan2(v[1], v[0]);
const HIPS = yz('hips'),
  TO_SPINE = diff(yz('spine'), HIPS),
  TO_CHEST = diff(yz('chest'), yz('spine')),
  TO_ARM = diff(yz('fl1'), yz('chest')),
  TO_LEG = diff(yz('hl1'), HIPS);
const limbOf = (a, b, c) => {
  const u = diff(yz(b), yz(a)),
    w = diff(yz(c), yz(b));
  return { u: arg(u), w: arg(w), a: hypot(...u), b: hypot(...w) };
};
const ARM = limbOf('fl1', 'fl2', 'fl3'),
  LEG = limbOf('hl1', 'hl2', 'hl3'),
  PAW = yz('fl3'), //              where the wrist is while she sits
  TOE = yz('hl4'), //              where the ball of the hind foot is
  HEEL = diff(yz('hl3'), TOE);
const around = (a) => a - 2 * PI * Math.round(a / (2 * PI));

// A leap, from one push to the next: when; how high, tilt of hips, spine and chest, neck; forefoot along, high, bent; hind foot along, high, heel raised
const LEAP = [
  [0.0, 0.16, -0.32, -0.16, -0.1, 0.25, 0.055, 0.045, 0.9, -0.05, 0.0068, 1.0],
  [0.17, 0.78, -0.26, -0.24, -0.14, 0.3, 0.078, 0.052, 0.4, -0.122, 0.03, 1.45],
  [0.36, 1.0, -0.02, -0.08, -0.05, 0.28, 0.108, 0.042, -0.15, -0.09, 0.046, 1.0],
  [0.54, 0.46, 0.24, 0.06, 0.02, 0.06, 0.1, 0.0165, 0.0, -0.045, 0.046, 0.55],
  [0.68, 0.1, 0.32, 0.3, 0.16, -0.14, 0.04, 0.0165, 0.35, 0.012, 0.032, 0.12],
  [0.8, 0.0, 0.04, 0.34, 0.18, 0.02, -0.004, 0.046, 1.3, 0.036, 0.0068, 0.0],
  [0.9, 0.0, -0.22, 0.12, 0.06, 0.18, 0.022, 0.058, 1.35, -0.006, 0.0068, 0.22],
];
const key = new Float64Array(12);
function leapAt(p) {
  p -= Math.floor(p);
  let i = 0;
  while (i < LEAP.length - 1 && p >= LEAP[i + 1][0]) i++;
  const a = LEAP[i],
    b = LEAP[(i + 1) % LEAP.length],
    e = ss(0, 1, (p - a[0]) / ((b[0] || 1) - a[0])),
    u = (p - a[0]) / ((b[0] || 1) - a[0]),
    k = lerp(u, e, 0.55);
  for (let j = 1; j < 12; j++) key[j] = lerp(a[j], b[j], k);
  return key;
}
const HIND = 0.8, // when the hind feet land
  FORE = 0.54,
  PUSH = 0.17; //  before the first leap she gathers herself for so long

const sp = () => ({ x: 0, v: 0 });
const spring = (s, to, w, z, dt) => {
  s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * dt;
  s.x += s.v * dt;
  return s.x;
};
// what a gesture may add to: hips up and along; angles of hips, spine, chest, neck, head; head aside, on one side; ears; lids; where the forefeet are wanted and how
// much; both hind feet; the whole animal round and up
const FIELDS = 'hy hz ah as ac an hp hd hr earL earR turnL turnR droop lid lidL lidR fy fz fp in fw ty tz heel kick twist high'.split(' ');

export class HareBody {
  /** o: name, scale, print(body, hind) when feet touch the snow */
  constructor(ctx, rig, { name, scale = 1, print }) {
    this.ctx = ctx;
    this.r = makeRng(`hare-${name}`);
    this.seed = this.r() * 40;
    this.looks = new Looks();
    this.mat = beastMaterial(ctx, this.looks);
    this.creature = rig.spawn({ scale });
    this.scale = scale;
    this.root = this.creature.root;
    this.bones = this.creature.bones;
    for (const n in this.bones) this.bones[n].rotation.order = 'YXZ';
    this.dress();
    this.print = print;
    this.x = this.z = this.y = this.h = 0;
    this.at = [0, 0, 0];
    this.t = this.r() * 60;
    this.near = 99;
    this.low = 0; //     0 sits, 1 flat in the snow with her ears along her back
    this.lowTo = 0;
    this.tall = 0; //    1 on her hind feet
    this.tallTo = 0;
    this.peer = 0; //    1 the head lifted out of the snow, and nothing else
    this.peerTo = 0;
    this.shut = 0; //    eyes
    this.shutTo = 0;
    this.prick = 1; //   ears: 1 up, 0 along the back
    this.prickTo = 1;
    this.calm = 1; //    how long everything takes her
    this.gait = null;
    this.on = 0; //      how much of her is in the leap
    this.lean = 0;
    this.acts = [];
    this.A = {};
    this.target = null;
    this.S = { hy: sp(), hp: sp(), L: sp(), R: sp(), tL: sp(), tR: sp(), d: sp() };
    this.ear = [0, 1].map(() => ({ next: this.r() * 3, to: 0 }));
    this.blink = { t: 9, next: 3 + this.r() * 5 };
    this.sniffs = 0;
    this.nose = 0;
    this.heard = null;
  }
  dress() {
    for (const m of this.root.children)
      if (m.isSkinnedMesh && m.material !== this.mat) {
        m.material = this.mat;
        m.customDepthMaterial = this.mat.depthMaterial;
      }
  }
  ground(x, z) {
    return this.ctx.terrain.heightAt(x, z);
  }
  place(x, z, h = this.h) {
    this.stop();
    this.x = x;
    this.z = z;
    this.h = h;
    this.sync(0);
  }
  sync(high) {
    const s = sin(this.h) * 0.07,
      c = cos(this.h) * 0.07,
      a = this.ground(this.x + s, this.z + c),
      b = this.ground(this.x - s, this.z - c);
    this.y = (a + b) / 2;
    this.at[0] = this.x;
    this.at[1] = this.y + high;
    this.at[2] = this.z;
    this.root.position.set(this.x, this.y + high - 0.004, this.z);
    this.root.rotation.set(-atan2(a - b, 0.14) * 0.85, this.h + (this.A.twist || 0), this.lean, 'YXZ');
  }
  get moving() {
    return !!this.gait;
  }

  // ---- asking her to do things --------------------------------------------------------------------
  stop() {
    const g = this.gait;
    this.gait = null;
    g?.task.finish(false);
  }
  /** Leap along points. long: about how far at a time; high; time: of one leap. Resolves true when she sits again. */
  leap(points, { long = 0.42, high = 0.075, time = 0.27, face = null } = {}) {
    this.stop();
    const P = [[this.x, this.z]];
    for (const q of points) {
      const a = P[P.length - 1],
        d = hypot(q[0] - a[0], q[1] - a[1]),
        n = max(1, Math.round(d / long));
      if (d < 0.01) continue;
      for (let i = 1; i <= n; i++) P.push([lerp(a[0], q[0], i / n), lerp(a[1], q[1], i / n)]);
    }
    if (P.length < 2) P.push([this.x + 1e-4 * sin(this.h), this.z + 1e-4 * cos(this.h)]);
    const legs = [];
    for (let i = 0; i + 1 < P.length; i++) {
      const [a, b] = [P[i], P[i + 1]],
        d = hypot(b[0] - a[0], b[1] - a[1]);
      legs.push({
        a,
        b,
        d,
        h: d > 0.01 ? atan2(b[0] - a[0], b[1] - a[1]) : this.h,
        high: high * lerp(0.55, 1, clamp(d / long)) * this.r.range(0.88, 1.12),
      });
    }
    if (face !== null) legs[legs.length - 1].face = face;
    this.gait = { legs, i: 0, p: -PUSH, time, from: this.h, task: new Task(), lone: legs.length === 1, big: clamp(long / 0.3, 0.3, 1) };
    this.tallTo = 0;
    return this.gait.task;
  }
  hop(x, z, o = {}) {
    const d = hypot(x - this.x, z - this.z);
    return this.leap([[x, z]], { long: max(0.05, d), high: 0.022 + d * 0.16, time: 0.3 + d * 0.32, ...o });
  }
  /** Turn on the spot, with a small hop. */
  turn(h) {
    if (abs(angleDelta(this.h, h)) < 0.12) return done(true);
    return this.leap([[this.x + 0.02 * sin(h), this.z + 0.02 * cos(h)]], { long: 0.05, high: 0.02, time: 0.32, face: h });
  }
  /** A gesture: fn(u 0..1, A, seconds) adds to the pose. */
  do(name, T, fn) {
    if (this.busy(name)) return done(false);
    const task = new Task();
    this.acts.push({ name, t: 0, T, fn, task });
    return task;
  }
  busy(name) {
    return name ? this.acts.some((a) => a.name === name) : this.acts.length > 0;
  }
  /** World place of a point given in the rest pose, carried by a bone. */
  spot(bone, p, out = []) {
    v.set(p[0] - J[bone][0], p[1] - J[bone][1], p[2] - J[bone][2]).applyMatrix4(this.bones[bone].matrixWorld);
    out[0] = v.x;
    out[1] = v.y;
    out[2] = v.z;
    return out;
  }

  // ---- every frame --------------------------------------------------------------------------------
  update(dt, camera) {
    const c = camera.position;
    this.near = hypot(this.x - c.x, this.y + 0.1 - c.y, this.z - c.z);
    if (!this.root.visible && !this.gait) return;
    this.creature.update(camera);
    if (this.creature.lods[0] && this.creature.lods[0].material !== this.mat) this.dress();
    this.t += dt;
    const { A } = this;
    for (const k of FIELDS) A[k] = 0;
    const high = this.gait ? this.advance(dt) : 0;
    this.on = damp(this.on, this.gait ? 1 : 0, this.gait ? 30 : 16, dt);
    if (!this.gait) this.lean = damp(this.lean, 0, 14, dt);
    const slow = 5.5 * this.calm;
    this.low = damp(this.low, this.gait ? 0 : this.lowTo, this.gait ? 16 : slow, dt);
    this.tall = damp(this.tall, this.gait ? 0 : this.tallTo, 6 * this.calm, dt);
    this.shut = damp(this.shut, this.shutTo, this.shutTo ? 2 : 9, dt);
    this.peer = damp(this.peer, this.gait ? 0 : this.peerTo, 5 * this.calm, dt);
    this.prick = damp(this.prick, this.prickTo, 7 * this.calm, dt);
    for (let i = this.acts.length - 1; i >= 0; i--) {
      const a = this.acts[i];
      a.t += dt;
      const u = min(a.t / a.T, 1);
      a.fn(u, A, a.t);
      if (u >= 1) {
        this.acts.splice(i, 1);
        a.task.finish(true);
      }
    }
    this.shape(dt);
    this.sync(high + A.high);
    this.root.updateMatrixWorld(true);
  }
  /** The leap goes on. Returns how high she is. */
  advance(dt) {
    const g = this.gait,
      was = g.p;
    g.p += dt / g.time;
    const last = g.i === g.legs.length - 1,
      end = last ? 0.96 : 1;
    if (was < FORE && g.p >= FORE) this.print?.(this, false, g.legs[g.i]);
    if (was < HIND && g.p >= HIND) this.print?.(this, true, g.legs[g.i]);
    if (g.p >= end) {
      if (last) {
        const q = g.legs[g.i];
        [this.x, this.z] = q.b;
        this.h = q.face ?? q.h;
        this.gait = null;
        g.task.finish(true);
        return 0;
      }
      g.p -= 1;
      g.i++;
    }
    const q = g.legs[g.i],
      p = g.p,
      first = g.i === 0;
    // along: at a run evenly, from a standstill and into one with some ease
    const s = clamp(p / 0.84),
      final = g.i === g.legs.length - 1,
      way = g.lone ? ss(0, 0.94, s) : first ? clamp(p) ** 1.12 : final ? s * (1.3 - 0.3 * s) : clamp(p);
    this.x = lerp(q.a[0], q.b[0], way);
    this.z = lerp(q.a[1], q.b[1], way);
    // she turns while her forefeet hold and the hind feet swing round, and leans into it
    const e0 = first ? angleDelta(g.from, q.h) : 0,
      e1 = angleDelta(q.h, g.legs[g.i + 1]?.h ?? q.face ?? q.h);
    this.h = q.h - e0 * (1 - ss(-PUSH, 0.2, p)) + e1 * ss(0.52, 0.98, p);
    this.lean = damp(this.lean, clamp(-(p > 0.45 ? e1 : first ? e0 : 0) * 0.32, -0.42, 0.42), 14, dt);
    return p < 0 ? 0 : q.high * leapAt(p)[1];
  }
  shape(dt) {
    const { A, S, bones: b, t, low: c, tall: u, near } = this,
      g = this.gait,
      on = this.on;
    // round: when she simply sits, her back is a hill and her rump is on the ground
    const round = (1 - c) * (1 - u) * (1 - on);
    let hy = -0.0185 * c + 0.018 * u - 0.0125 * round + A.hy,
      hz = -0.012 * u - 0.002 * round + A.hz,
      ah = 0.05 * c - 0.95 * u - 0.27 * round + A.ah,
      as = 0.2 * c - 0.05 * u + 0.3 * round + A.as,
      ac = 0.12 * c + 0.05 * u + 0.12 * round + A.ac,
      an = 1.32 * c + 0.35 * u - 0.2 * round - 0.62 * this.peer + A.an,
      hd = -1.84 * c + 0.56 * u + 0.05 * round + 0.56 * this.peer + A.hp;
    // the feet: where they stand, or where the leap has them
    const lift = max(ss(0.12, 0.5, u), A.fw);
    let fy = lerp(PAW[0], 0.13 + 0.004 * sin(t * 1.3), ss(0.12, 0.5, u)),
      fz = lerp(PAW[1] + 0.012 * c - 0.017 * round, 0.022, ss(0.12, 0.5, u)),
      fp = 1.35 * ss(0.12, 0.5, u),
      ty = TOE[0] + A.ty,
      tz = TOE[1] + A.tz,
      heel = A.heel;
    fy = lerp(fy, A.fy, A.fw);
    fz = lerp(fz, A.fz, A.fw);
    fp = lerp(fp, A.fp, A.fw);
    if (g && on > 0.001) {
      const K = leapAt(g.p < 0 ? 1 + g.p * 0.6 : g.p),
        w = on * lerp(0.45, 1, g.big),
        lone = g.big;
      const first = g.i === 0 && g.p < 0; // she has not gone yet: only the hind feet gather
      hy = lerp(hy, -0.012 * (g.p < 0 || g.p > 0.76 ? 1 : 0.1), on * 0.8);
      ah += (K[2] - ah) * w;
      as += (K[3] - as) * w;
      ac += (K[4] - ac) * w;
      an += (K[5] - an) * w;
      hd += (-(ah + as + ac + an) * 0.82 - hd) * on;
      if (!first) {
        fz = lerp(fz, lerp(PAW[1], K[6], lone), on);
        fy = lerp(fy, K[7], on);
        fp = lerp(fp, K[8], on);
        tz = lerp(tz, lerp(TOE[1], K[9], lone), on);
        ty = lerp(ty, K[10], on);
        heel = lerp(heel, K[11], on * lerp(0.6, 1, lone));
      } else heel = 0.25 * on;
    }
    // breath, and the small unrest of an animal that everybody would like to eat
    const lung = sin(t * (3.1 + 2.5 * on)),
      still = (1 - on) * (1 - 0.8 * c);
    b.chest.scale.x = 1 + lung * 0.014;
    b.spine.scale.x = 1 + lung * 0.02;
    as += 0.006 * lung * still;
    an += 0.05 * still * (noise3(t * 0.23, this.seed) - 0.5);

    b.hips.position.set(0, HIPS[0] + hy, HIPS[1] + hz);
    b.hips.rotation.set(ah, 0, A.kick);
    b.spine.rotation.set(as, 0, 0);
    b.chest.rotation.set(ac, 0, 0);
    // where shoulder and hip are, in the plane
    let [y, z] = [HIPS[0] + hy, HIPS[1] + hz];
    const turnY = (q, a) => q[0] * cos(a) - q[1] * sin(a),
      turnZ = (q, a) => q[0] * sin(a) + q[1] * cos(a);
    const ly = y + turnY(TO_LEG, ah),
      lz = z + turnZ(TO_LEG, ah),
      a2 = ah + as,
      a3 = a2 + ac;
    y += turnY(TO_SPINE, ah);
    z += turnZ(TO_SPINE, ah);
    y += turnY(TO_CHEST, a2);
    z += turnZ(TO_CHEST, a2);
    const sy = y + turnY(TO_ARM, a3),
      sz = z + turnZ(TO_ARM, a3);
    for (const [n, s] of SIDES) {
      const wave = lift > 0 ? A.kickF?.[s > 0 ? 0 : 1] : null;
      this.limb(b, `f${n}`, ARM, sy, sz, fy + (wave?.[0] || 0), fz + (wave?.[1] || 0) + (s > 0 ? 0.0035 : -0.0035) * (1 - on), 1, a3, fp);
      b[`f${n}1`].rotation.y = -s * A.in;
      b[`f${n}1`].rotation.z = -s * 0.13 * (1 - on); // sitting, she keeps her paws together
      const hu = A.foot && A.foot[0] > 0 === s > 0 ? A.foot : null, // one hind foot may have something of its own to do
        fh = heel + (hu ? hu[3] : 0),
        gy = ty + (hu ? hu[1] : 0),
        gz = tz + (hu ? hu[2] : 0) + (s > 0 ? 0.004 : -0.004) * on;
      this.limb(b, `h${n}`, LEG, ly, lz, gy + turnY(HEEL, fh), gz + turnZ(HEEL, fh), -1, ah, fh);
      b[`h${n}4`].rotation.x = -min(fh, 1.1) * (ty < 0.012 ? 1 : 0.4);
    }
    A.foot = A.kickF = null;
    this.face(dt, an, hd, a3);
    b.tail.rotation.set(-0.5 * on - 0.25 * u + 0.35 * c + 0.12 * sin(t * 0.9), 0.25 * (noise3(t * 0.5, this.seed + 5) - 0.5), 0);
    b.tail.scale.setScalar(1 + 0.12 * on);
  }
  /** Shoulder, elbow, wrist, or hip, knee, hock: from (y, z) to where the end is wanted. way: 1 the joint gives way backward, -1 forward. */
  limb(b, n, L, y, z, ty, tz, way, parent, pitch) {
    const dy = ty - y,
      dz = tz - z,
      far = hypot(dy, dz),
      d = clamp(far, abs(L.a - L.b) + 0.004, (L.a + L.b) * 0.998),
      over = min(far - d, 0.02), // what is missing, the shoulder gives: it only hangs in its muscles
      rest = b[`${n}1`].userData.rest,
      sy = over > 0 ? (dy / far) * over : 0,
      sz = over > 0 ? (dz / far) * over : 0;
    b[`${n}1`].position.set(rest.x, rest.y + sy * cos(parent) + sz * sin(parent), rest.z - sy * sin(parent) + sz * cos(parent));
    const to = atan2(dz, dy),
      open = acos(clamp((L.a * L.a + d * d - L.b * L.b) / (2 * L.a * d), -1, 1)),
      p1 = to + way * open,
      ey = cos(p1) * L.a,
      ez = sin(p1) * L.a,
      p2 = atan2(sin(to) * d - ez, cos(to) * d - ey),
      r1 = p1 - L.u,
      r2 = p2 - L.w;
    b[`${n}1`].rotation.x = around(r1 - parent);
    b[`${n}2`].rotation.x = around(r2 - r1);
    b[`${n}3`].rotation.x = around(pitch - r2);
  }
  face(dt, an, hd, a3) {
    const { A, S, bones: b, t, low: c, tall: u, r } = this,
      on = this.on;
    let ly = 0,
      lp = 0;
    if (this.target && (c < 0.7 || this.peer > 0.3)) {
      const T = this.target,
        dx = (T.x ?? T[0]) - this.x,
        dz = (T.z ?? T[2]) - this.z,
        dy = (T.y ?? T[1]) - (this.y + 0.15);
      ly = clamp(angleDelta(this.h, atan2(dx, dz)), -1.25, 1.25) * (1 - on);
      lp = clamp(atan2(dy, hypot(dx, dz)), -0.4, 0.6) * (1 - on);
    }
    spring(S.hy, ly + A.hd + (1 - c) * (1 - on) * 0.16 * (noise3(t * 0.19, this.seed + 9) - 0.5), 9, 0.8, dt);
    spring(S.hp, -lp * 0.75, 9, 0.8, dt);
    // lying low her neck points forward, and turning is all its work
    const share = lerp(0.4, 0.85, c);
    b.neck.rotation.set(an, S.hy.x * share, 0);
    b.head.rotation.set(hd + S.hp.x, S.hy.x * (1 - share), A.hr + S.hy.x * 0.12);
    // the nose is never still for long
    this.sniffs -= dt;
    if (this.sniffs < -r.range(0.6, 3.5)) this.sniffs = r.range(0.8, 2.6);
    this.nose = damp(this.nose, this.sniffs > 0 && this.shut < 0.5 ? 1 : 0.12, 8, dt);
    const tw = sin(t * 27) * this.nose;
    b.nose.position.y = b.nose.userData.rest.y + 0.0007 * tw;
    b.nose.rotation.x = 0.06 * tw;
    b.nose.scale.x = 1 + 0.04 * tw;
    // eyes
    const B = this.blink;
    B.t += dt;
    if ((B.next -= dt) < 0) {
      B.next = r.range(4, 12);
      B.t = 0;
    }
    const bl = ss(0, 0.06, B.t) * (1 - ss(0.085, 0.2, B.t)),
      lid = max(this.shut * 1.02 + A.lid, bl);
    b.lidL.quaternion.setFromAxisAngle(HARE_HINGE[0], -clamp(lid + A.lidL, -0.1, 1.05) * CLOSE);
    b.lidR.quaternion.setFromAxisAngle(HARE_HINGE[1], clamp(lid + A.lidR, -0.1, 1.05) * CLOSE);
    // ears. Each has a mind of its own; both of them have one for a sound
    const back = 1 - this.prick,
      stream = on * 0.62;
    for (let i = 0; i < 2; i++) {
      const E = this.ear[i],
        q = i ? -1 : 1,
        n = i ? 'R' : 'L';
      if ((E.next -= dt) < 0) {
        E.next = r.range(0.8, 5);
        E.to = r() < 0.4 ? 0 : r.range(-1.2, 0.5);
        if (r() < 0.3 && this.prick > 0.6) S[`t${n}`].v += r.range(-14, 14);
      }
      let turn = this.target ? lerp(E.to, 0.4, 0.85) : E.to; // what she looks at she also listens to
      if (this.heard) {
        if ((this.heard.t -= dt / 2) <= 0) this.heard = null;
        else turn = clamp(-angleDelta(this.h + S.hy.x, atan2(this.heard.x - this.x, this.heard.z - this.z)) * q, -1.7, 0.6);
      }
      // flat: back along the neck, and when she lies low, along the back, however she holds her head
      const flat = lerp(-1.62, -0.76 - (a3 + an + hd), c);
      spring(
        S[n],
        lerp(-0.06, flat, back) - stream - lerp(0, 0.18, abs(noise3(t * 0.2, i * 7 + this.seed) - 0.5) * 2) + A[`ear${n}`],
        12,
        0.5,
        dt,
      );
      spring(S[`t${n}`], turn * this.prick + A[`turn${n}`], 13, 0.5, dt);
      const e = b[`ear${n}`];
      e.rotation.set(S[n].x, -S[`t${n}`].x * q, -q * (0.1 * this.prick * (1 - on) - 0.17 * back));
      b[`tip${n}`].rotation.set(-0.1 - 0.16 * on - 0.12 * back - S[n].v * 0.035 + A.droop, 0, -q * 0.05);
    }
  }
  dispose() {
    this.creature.dispose();
    this.mat.dispose();
    this.mat.depthMaterial?.dispose();
  }
}
const v = new Vector3(),
  CLOSE = 1.36,
  SIDES = [
    ['l', 1],
    ['r', -1],
  ];

// ---- gestures -------------------------------------------------------------------------------------
const swell = (u, a, b) => ss(0, a, u) * (1 - ss(b, 1, u));

/** She sits up a little and washes her face, a paw on either side, and then behind an ear. */
export const wash = (q, T = 3.4) =>
  q.do('wash', T, (u, A, t) => {
    const e = swell(u, 0.14, 0.86),
      p = t * 9.5,
      ear = ss(0.52, 0.6, u) * (1 - ss(0.82, 0.9, u)),
      s = sin(p);
    A.ah -= 0.42 * e;
    A.as -= 0.04 * e;
    A.hy += 0.006 * e;
    A.an += 0.42 * e;
    A.hp += (0.3 + 0.1 * s) * e;
    A.hr += 0.42 * ear;
    A.fw = max(A.fw, e);
    A.fy = 0.128 + 0.012 * s + 0.026 * ear;
    A.fz = 0.06 + 0.006 * cos(p) - 0.006 * ear;
    A.fp = -0.75;
    A.in = 0.42 * e;
    A.kickF = [
      [0.006 * s, 0],
      [-0.006 * s * (1 - ear), 0],
    ];
    A.lid += 0.75 * e;
    A.earL += -0.25 * e + 1.5 * ear + 0.12 * s * ear;
    A.earR += -0.35 * e;
    A.turnL += 0.6 * ear;
  });
/** Two blows with a hind foot: attention, everybody. */
export const thump = (q, land) => {
  let n = 0;
  return q.do('thump', 1.05, (u, A, t) => {
    const w = (a) => ss(a, a + 0.09, t) * (1 - ss(a + 0.1, a + 0.145, t)),
      k = w(0.12) + w(0.42);
    A.foot = [1, 0.03 * k, 0.012 * k, 0.75 * k];
    A.hy += 0.008 * k;
    A.ah += 0.1 * k;
    A.hp -= 0.06 * swell(u, 0.1, 0.8);
    if (n < 2 && t > [0.262, 0.562][n]) {
      n++;
      land?.();
    }
  });
};
/** Straight up, with a twist on the way: she could not say why either. */
export function binky(q, land) {
  q.stop();
  const T = 0.62;
  let down = false;
  return q.do('binky', T + 0.35, (u, A, t) => {
    const air = clamp((t - 0.13) / (T - 0.13)),
      up = 4 * air * (1 - air),
      ready = ss(0, 0.1, t) * (1 - ss(0.12, 0.17, t)),
      after = ss(T - 0.02, T + 0.05, t) * (1 - ss(T + 0.08, T + 0.33, t)),
      loose = ss(0, 0.2, air) * (1 - ss(0.75, 1, air));
    A.high += 0.19 * up;
    A.hy -= 0.018 * (ready + after);
    A.twist += 0.8 * sin(air * PI * 2) * up;
    A.kick += 0.5 * sin(air * PI * 2) * loose;
    A.ah += -0.38 * loose + 0.1 * after - 0.1 * ready;
    A.as -= 0.16 * loose;
    A.fw = max(A.fw, loose);
    A.fy = PAW[0] + 0.036;
    A.fz = PAW[1] + 0.024;
    A.fp = 0.8;
    // both hind feet go out behind her, one after the other
    A.tz -= 0.075 * loose;
    A.ty += 0.012 * loose;
    A.heel += 1.2 * loose;
    A.earL -= 0.5 * loose;
    A.earR -= 0.75 * loose;
    if (!down && t > T) {
      down = true;
      land?.();
    }
  });
}
/** Front down, back up, one long moment. */
export const stretch = (q, T = 2.2) =>
  q.do('stretch', T, (u, A) => {
    const e = swell(u, 0.35, 0.72);
    A.ah += 0.36 * e;
    A.as += -0.05 * e;
    A.hy += 0.022 * e;
    A.hz -= 0.012 * e;
    A.an += -0.42 * e;
    A.hp += -0.12 * e;
    A.fw = max(A.fw, e);
    A.fy = PAW[0];
    A.fz = PAW[1] + 0.03;
    A.earL -= 0.8 * e;
    A.earR -= 0.7 * e;
    A.lid += 0.6 * e;
  });
/** Nose in the snow: something green is still down there. */
export const nibble = (q, T = 4) =>
  q.do('nibble', T, (u, A, t) => {
    const e = swell(u, 0.12, 0.88);
    A.hy -= 0.006 * e;
    A.as += 0.2 * e;
    A.ac += 0.14 * e;
    A.an += 1.05 * e;
    A.hp += (-0.42 + 0.03 * sin(t * 15) * ss(0.2, 0.3, u)) * e;
    A.earL -= 0.35 * e;
    A.earR -= 0.55 * e;
  });
/** Everything out of the coat again. */
export const shiver = (q, T = 0.9) =>
  q.do('shiver', T, (u, A, t) => {
    const e = swell(u, 0.15, 0.6),
      w = sin(t * 46);
    A.twist += 0.07 * w * e;
    A.hr += 0.4 * sin(t * 46 - 0.9) * e;
    A.earL += (0.35 * w - 0.4) * e;
    A.earR += (-0.35 * w - 0.4) * e;
    A.lid += 0.8 * e;
  });
/** In a drift: an ear has been tickled by a flake. */
export const flick = (q, ear) =>
  q.do('flick', 0.5, (u, A) => {
    A[ear] += 0.3 * swell(u, 0.2, 0.45) + 0.12 * sin(u * 40) * swell(u, 0.2, 0.5);
  });
