import { CatmullRomCurve3, Vector3 } from 'three';
import { angleDelta, clamp, damp, lerp, makeRng, noise3, smoothstep as ss } from '../../../core/random.js';
import { Looks, beastMaterial } from './coat.js';
import { MAGPIE_BILL, MAGPIE_BONES, MAGPIE_HINGE } from './magpie.js';
import { spring, sp } from './quad.js';
import { Task, done } from '../lib/task.js';

// How a magpie moves: in hops, with its chest out and its tail going up at every full stop. The head never glides, it jumps from one view to the next and is still in
// between, and it looks at whatever interests it with one eye. In the air it rows with short round wings, rests, falls a little and rows again, and the tail streams behind.
const { PI, sin, cos, atan2, hypot, abs, max, min, acos } = Math,
  SIDES = [
    ['L', 1],
    ['R', -1],
  ],
  J = Object.fromEntries(Object.entries(MAGPIE_BONES).map(([n, [, p]]) => [n, p])),
  HIP = [J.legL[1], J.legL[2]],
  KNEE = [J.shinL[1] - HIP[0], J.shinL[2] - HIP[1]],
  SHANK = [J.footL[1] - J.shinL[1], J.footL[2] - J.shinL[2]],
  FOOT = [J.footL[1], J.footL[2]],
  a0 = atan2(KNEE[1], KNEE[0]),
  b0 = atan2(SHANK[1], SHANK[0]),
  LA = hypot(...KNEE),
  LB = hypot(...SHANK),
  v = new Vector3(),
  w = new Vector3();
const FIELDS = 'dy dz pitch roll yaw up nx hx hy hz tail fan bill open flut fluff lid drop'.split(' ');

export class MagpieBody {
  constructor(ctx, rig) {
    this.ctx = ctx;
    this.r = makeRng('magpie-moves');
    this.looks = new Looks();
    this.mat = beastMaterial(ctx, this.looks);
    this.creature = rig.spawn();
    this.root = this.creature.root;
    this.bones = this.creature.bones;
    for (const n in this.bones) this.bones[n].rotation.order = 'YXZ';
    this.dress();
    this.p = new Vector3(); //  between its feet
    this.h = 0;
    this.at = [0, 0, 0];
    this.air = null; //         a flight: { curve, long, s, v, land, task }
    this.jump = null; //        a hop
    this.fly = 0; //            how much of it is flying
    this.shut = 1; //           wings
    this.beat = 0;
    this.row = 0;
    this.bank = 0;
    this.climb = 0;
    this.sleep = 0;
    this.sleepTo = 0;
    this.stretch = 0; //        neck: 0 drawn in, 1 long
    this.stretchTo = 0.4;
    this.acts = [];
    this.A = {};
    this.target = null; //      what it looks at
    this.gaze = { next: 0, x: 0, y: 0, z: 0, eye: 1 };
    this.S = { x: sp(), y: sp(), z: sp(), tx: sp(), ty: sp(), fan: sp(), dy: sp(), pitch: sp() };
    this.blink = 2;
    this.t = this.r() * 40;
    this.near = 99;
  }
  dress() {
    for (const m of this.root.children)
      if (m.isSkinnedMesh && m.material !== this.mat) {
        m.material = this.mat;
        m.customDepthMaterial = this.mat.depthMaterial;
      }
  }
  place(x, y, z, h) {
    this.halt();
    this.p.set(x, y, z);
    this.h = h;
  }
  halt() {
    const t = this.air?.task || this.jump?.task;
    this.air = this.jump = null;
    t?.finish(false);
  }
  get moving() {
    return !!(this.air || this.jump);
  }

  // ---- asking it to do things ---------------------------------------------------------------------
  /** Fly through points (the last one is where its feet land). Resolves true when it stands there. */
  wing(points, { speed = 1.35, face = null, lazy = 0 } = {}) {
    this.halt();
    const P = [this.p.clone().setY(this.p.y + 0.002), ...points.map((q) => new Vector3(...q))],
      curve = new CatmullRomCurve3(P, false, 'centripetal');
    curve.arcLengthDivisions = 60;
    const long = curve.getLength();
    this.air = {
      curve,
      long,
      s: 0,
      v: 0.25,
      speed,
      face,
      lazy,
      wait: 0.13,
      h: this.h,
      task: new Task(),
      end: P[P.length - 1],
      row: 1,
      turn: 0,
    };
    this.sleepTo = 0;
    return this.air.task;
  }
  hop(x, y, z, h = this.h, o = {}) {
    this.halt();
    const d = hypot(x - this.p.x, z - this.p.z);
    this.jump = {
      a: this.p.clone(),
      b: new Vector3(x, y, z),
      h0: this.h,
      h1: h,
      t: 0,
      T: o.time ?? 0.2 + d * 0.9,
      high: o.high ?? 0.014 + d * 0.22,
      task: new Task(),
    };
    return this.jump.task;
  }
  turn(h) {
    if (abs(angleDelta(this.h, h)) < 0.15) return done(true);
    return this.hop(this.p.x, this.p.y, this.p.z, h, { high: 0.017, time: 0.24 });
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
  spot(bone, p, out = []) {
    v.set(p[0] - J[bone][0], p[1] - J[bone][1], p[2] - J[bone][2]).applyMatrix4(this.bones[bone].matrixWorld);
    out[0] = v.x;
    out[1] = v.y;
    out[2] = v.z;
    return out;
  }
  beak(out) {
    return this.spot('head', MAGPIE_BILL, out);
  }

  // ---- every frame --------------------------------------------------------------------------------
  update(dt, camera) {
    this.near = this.p.distanceTo(camera.position);
    this.creature.update(camera);
    if (this.creature.lods[0] && this.creature.lods[0].material !== this.mat) this.dress();
    this.t += dt;
    const { A } = this;
    for (const k of FIELDS) A[k] = 0;
    if (this.air) this.soar(dt);
    else if (this.jump) this.leap(dt);
    else {
      this.climb = damp(this.climb, 0, 9, dt);
      this.bank = damp(this.bank, 0, 9, dt);
    }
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
    this.pose(dt);
    this.at[0] = this.p.x;
    this.at[1] = this.p.y + 0.045;
    this.at[2] = this.p.z;
  }
  soar(dt) {
    const F = this.air,
      { A } = this;
    if (F.wait > 0) {
      F.wait -= dt;
      A.dy -= 0.014;
      A.pitch += 0.12;
      return;
    }
    const left = F.long - F.s,
      slow = ss(0, 0.55, left);
    F.v = damp(F.v, F.speed * lerp(0.3, 1, slow), F.s < 0.4 ? 3.2 : 4, dt);
    F.s = min(F.long, F.s + F.v * dt);
    const u = F.s / F.long;
    F.curve.getPointAt(u, this.p);
    F.curve.getTangentAt(min(u, 0.999), w);
    const flat = hypot(w.x, w.z),
      to = left < 0.16 && F.face !== null ? F.face : flat > 0.05 ? atan2(w.x, w.z) : F.h,
      was = this.h;
    this.h += angleDelta(this.h, to) * min(1, dt * (left < 0.16 ? 9 : 7));
    F.turn = damp(F.turn, clamp(angleDelta(was, this.h) / max(dt, 1e-3), -5, 5), 6, dt);
    this.bank = damp(this.bank, clamp(-F.turn * 0.34, -0.95, 0.95) * slow, 6, dt);
    this.climb = damp(this.climb, clamp(atan2(w.y, max(flat, 0.05)), -1, 1), 7, dt);
    // rows in bursts, unless it climbs or lands
    const burst = noise3(this.t * 0.75, 4) > 0.44 || this.climb > 0.12 || left < 0.5 || F.s < 0.5;
    F.row = damp(F.row, burst ? 1 : 0, 9, dt);
    F.flare = ss(0.42, 0.06, left);
    if (left < 1e-4) {
      this.p.copy(F.end);
      this.air = null;
      this.do('settle', 0.5, (q, A) => {
        const e = 1 - ss(0, 1, q);
        A.dy -= 0.012 * sin(PI * min(1, q * 1.6)) * e;
        A.tail += 0.75 * sin(PI * min(1, q * 1.25));
      });
      F.task.finish(true);
    }
  }
  leap(dt) {
    const H = this.jump,
      { A } = this;
    H.t += dt;
    const push = 0.07,
      u = clamp((H.t - push) / H.T);
    if (H.t < push) {
      A.dy -= 0.011 * (H.t / push);
      A.pitch += 0.1;
      return;
    }
    this.p.lerpVectors(H.a, H.b, u);
    this.p.y += H.high * 4 * u * (1 - u);
    this.h = H.h0 + angleDelta(H.h0, H.h1) * ss(0, 1, u);
    A.pitch += 0.28 * sin(PI * u);
    A.tail += 0.34 * sin(PI * u);
    A.lift = u;
    if (u >= 1) {
      this.p.copy(H.b);
      this.h = H.h1;
      this.jump = null;
      this.do('land', 0.22, (q, A) => {
        A.dy -= 0.009 * sin(PI * q);
        A.tail += 0.4 * sin(PI * q);
      });
      H.task.finish(true);
    }
  }
  /** Where the head goes next. It decides now and then, and in between it keeps still. */
  look(dt) {
    const G = this.gaze;
    G.next -= dt;
    if (G.next > 0) return G;
    const r = this.r;
    if (this.target) {
      const q = this.target,
        x = (q.x ?? q[0]) - this.p.x,
        y = (q.y ?? q[1]) - this.p.y - 0.07,
        z = (q.z ?? q[2]) - this.p.z,
        a = angleDelta(this.h, atan2(x, z)),
        tilt = clamp(-atan2(y, hypot(x, z)), -0.9, 0.9);
      // first with one eye, then with the other, sometimes with both
      if (r() < 0.55) G.eye = -G.eye;
      let side = r() < 0.22 ? 0 : G.eye;
      if (abs(a - side * 1.05) > 1.9) side = a > 0 ? 1 : -1;
      if (abs(a) > 2.75) side = 0;
      G.y = clamp(a - side * 1.05, -2, 2);
      G.x = tilt * (side ? 0.35 : 0.9) + r.range(-0.08, 0.08);
      G.z = side * clamp(tilt, -0.5, 0.5) * 0.9 + r.range(-0.12, 0.12);
      G.next = r.range(0.5, 1.9);
    } else {
      G.y = r.range(-1.35, 1.35);
      G.x = r.range(-0.25, 0.35);
      G.z = r.range(-0.18, 0.18);
      G.next = r.range(0.35, 2.4);
    }
    return G;
  }
  pose(dt) {
    const { A, S, bones: b, t } = this,
      F = this.air,
      up = !!(F && F.wait <= 0),
      G = this.look(dt);
    this.fly = damp(this.fly, up ? 1 : 0, up ? 12 : 9, dt);
    this.sleep = damp(this.sleep, this.sleepTo, 1.6, dt);
    this.stretch = damp(this.stretch, this.stretchTo, 5, dt);
    const f = this.fly,
      g = 1 - f,
      Z = this.sleep * g,
      flare = up ? F.flare || 0 : 0;
    this.shut = clamp(this.shut + (up || A.open > 0.1 ? -dt * 9 : dt * 4.5), clamp(0.62 - A.open * 0.62), 1);
    this.root.position.copy(this.p);
    this.root.rotation.y = this.h;
    // the body: level in the air, chest up on its feet
    const breath = 0.012 * sin(t * 2.1),
      fluff = 1 + 0.13 * A.fluff + 0.1 * Z + breath * g;
    spring(S.pitch, lerp(-0.42 + 0.3 * Z, -this.climb * 0.85 - 0.95 * flare, f) + A.pitch, 16, 0.75, dt);
    spring(S.dy, A.dy - 0.012 * Z, 20, 0.7, dt);
    const row = up ? this.rowing(dt, F, flare) : 0,
      pitch = S.pitch.x;
    b.body.position.set(0, J.body[1] + S.dy.x + row * f, J.body[2] + A.dz);
    b.body.rotation.set(pitch, A.yaw, this.bank + A.roll);
    b.body.scale.set(fluff, fluff, 1 + (fluff - 1) * 0.4);
    // neck and head: whatever the body does, the head stays level
    const out = clamp(this.stretch + A.up, 0, 1.4) * g * (1 - Z),
      quick = 26;
    spring(S.x, lerp(G.x, 0.55, Z), quick, 0.85, dt);
    spring(S.y, lerp(G.y, 2.35 * G.eye, Z), quick * lerp(1, 0.2, Z), 0.85, dt);
    spring(S.z, G.z * (1 - Z), quick, 0.85, dt);
    const yaw = S.y.x * lerp(1, 0.12, f) + A.hy;
    b.neck.position.set(J.neck[0] - J.body[0], J.neck[1] - J.body[1] + 0.0045 * out - 0.0035 * Z, J.neck[2] - J.body[2] - 0.001 * out);
    b.head.position.set(0, J.head[1] - J.neck[1] + 0.0055 * out - 0.004 * Z, J.head[2] - J.neck[2] - 0.0035 * out - 0.005 * Z);
    b.neck.rotation.set(-pitch * 0.45 + A.nx, yaw * 0.32, 0);
    b.head.rotation.set(-pitch * 0.55 + S.x.x * lerp(1, 0.2, f) + A.hx, yaw * 0.68, S.z.x * g - this.bank * 0.8 + A.hz);
    b.bill.rotation.x = 0.03 + 0.5 * A.bill;
    // tail: held up a little from the line of the back, and it answers everything late
    spring(S.tx, lerp(0.24 - 0.1 * Z, 0.02 + this.climb * 0.12 + 0.55 * flare, f) + A.tail + 0.02 * sin(t * 1.3), 15, 0.42, dt);
    spring(S.ty, f * clamp(-(F?.turn || 0) * 0.09, -0.4, 0.4), 9, 0.5, dt);
    spring(S.fan, A.fan + 0.75 * flare + 0.16 * f + 0.1 * abs(S.ty.x), 14, 0.6, dt);
    b.tail.rotation.set(S.tx.x, S.ty.x, 0.03 * sin(t * 0.7));
    b.tail2.rotation.set((S.tx.x - 0.2) * 0.12 - S.tx.v * 0.012 + f * 0.05 * sin(t * 9), S.ty.x * 0.6 + f * 0.04 * sin(t * 5.3), 0);
    b.tailL.rotation.y = -0.42 * S.fan.x;
    b.tailR.rotation.y = 0.42 * S.fan.x;
    this.wings(dt, up, flare);
    for (let i = 0; i < 2; i++) this.leg(i, f, flare, S.dy.x);
    // eyes
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = this.r.range(1.5, 6);
    const l = max(Z, this.blink < 0 ? 1 : 0, A.lid) * 1.25;
    b.lidL.quaternion.setFromAxisAngle(MAGPIE_HINGE[0], -l);
    b.lidR.quaternion.setFromAxisAngle(MAGPIE_HINGE[1], l);
    this.root.updateMatrixWorld(true);
  }
  rowing(dt, F, flare) {
    this.row = lerp(F.row, 1, flare);
    this.beat += dt * 2 * PI * lerp(4.1, 6.4, max(flare, F.s < 0.35 ? 0.7 : 0)) * (this.row > 0.03 ? 1 : 0);
    return -0.007 * this.row * sin(this.beat + 0.5);
  }
  wings(dt, up, flare) {
    const { bones: b, A, t } = this,
      Q = ss(0, 1, this.shut),
      R = up ? this.row : 0,
      f = this.beat,
      flut = A.flut,
      wide = lerp(1, 0.001, ss(0.35, 0.65, Q)),
      tight = lerp(0.001, 1, ss(0.35, 0.65, Q)),
      rise = max(0, cos(f));
    for (const [c, s] of SIDES) {
      const w1 = b[`w1${c}`],
        shake = flut * 0.34 * sin(t * 46 + (s > 0 ? 0 : 1.1)),
        beat = R * (0.86 * sin(f) + 0.1) + shake,
        shrug = R * 0.42 * rise;
      w1.scale.setScalar(wide);
      b[`shut${c}`].scale.setScalar(tight);
      b[`shut${c}`].rotation.set(0.05 * A.drop, s * -0.1 * A.drop, s * (-0.3 * A.drop - 0.12 * A.fluff + 0.25 * shake));
      w1.rotation.set(
        0.3 * flare + 0.12 * R * cos(f),
        s * (0.62 * Q + 0.2 * shrug - 0.12 * flare + 0.2 * A.open),
        s * (0.12 * (1 - Q) + beat + 0.42 * A.open),
      );
      b[`w2${c}`].rotation.set(0, s * (-1.35 * Q - 0.6 * shrug), s * (-0.05 + 0.3 * R * sin(f - 0.55)));
      b[`w3${c}`].rotation.set(0, s * (1.6 * Q + 0.85 * shrug), s * (0.44 * R * sin(f - 1.05) + 0.4 * shake));
      b[`w4${c}`].rotation.set(0, 0, s * (0.1 + 0.5 * R * sin(f - 1.5) + 0.5 * shake));
    }
  }
  /** A leg finds its foot: the hip comes down, the foot stays where it is. In the air both are drawn up under the tail. */
  leg(i, f, flare, dy) {
    const [c, s] = SIDES[i],
      { bones: b, A } = this,
      hop = this.jump ? sin(PI * clamp(A.lift ?? 0)) : 0,
      hy = HIP[0] + dy,
      reach = lerp(0, 0.028, flare),
      fy = lerp(FOOT[0] + 0.006 * hop, lerp(0.028, 0.012, flare), f),
      fz = lerp(FOOT[1] - 0.014 * hop + 0.0028 * s, lerp(-0.026, reach, flare), f),
      y = fy - hy,
      z = fz - HIP[1],
      L = clamp(hypot(y, z), 0.008, LA + LB - 0.0004),
      dir = atan2(z, y),
      A1 = dir + acos(clamp((LA * LA + L * L - LB * LB) / (2 * LA * L), -1, 1)),
      k = [LA * cos(A1), LA * sin(A1)],
      q = L / max(hypot(y, z), 1e-5),
      A2 = atan2(z * q - k[1], y * q - k[0]),
      leg = angleDelta(a0, A1),
      shin = angleDelta(b0, A2) - leg;
    b[`leg${c}`].position.set(J[`leg${c}`][0], hy, HIP[1]);
    b[`leg${c}`].rotation.x = leg;
    b[`shin${c}`].rotation.x = shin;
    b[`foot${c}`].rotation.x = -(leg + shin) * lerp(1, 0.35, f) + 0.5 * hop;
    b[`toes${c}`].rotation.x = lerp(0.5 * hop, lerp(1.1, -0.35, flare), f);
  }
  dispose() {
    this.creature.dispose();
    this.mat.dispose();
    this.mat.depthMaterial?.dispose();
  }
}

// ---- gestures: each a function of (u 0..1, A), for body.do() ------------------------------------------
const bell = (u) => sin(PI * clamp(u));
export const flick = (u, A) => {
  A.tail += 0.62 * bell(u * 1.35);
  A.dy -= 0.004 * bell(u * 1.35);
};
/** Bends down to what lies at its feet, first one eye, then the beak. */
export const stoop = (u, A) => {
  const e = ss(0, 0.2, u) * (1 - ss(0.82, 1, u));
  A.pitch += 0.98 * e;
  A.nx += 0.42 * e;
  A.hx += 0.55 * e;
  A.dy -= 0.013 * e;
  A.tail += 0.1 * e;
};
export const peck = (u, A) => {
  stoop(u, A);
  const e = ss(0.2, 0.3, u) * (1 - ss(0.7, 0.82, u));
  A.nx += e * 0.2 * max(0, sin(u * PI * 9));
  A.bill += e * 0.5 * max(0, sin(u * PI * 9 + 1.5));
  A.hz += 0.35 * e * sin(u * PI * 3);
};
/** Wipes its beak on whatever it stands on, left and right. */
export const wipe = (u, A) => {
  const e = ss(0, 0.18, u) * (1 - ss(0.85, 1, u)),
    q = sin(u * PI * 5);
  A.pitch += 0.9 * e;
  A.nx += 0.5 * e;
  A.hx += 0.35 * e;
  A.hy += 0.75 * e * q;
  A.hz += 0.55 * e * q;
  A.dy -= 0.014 * e;
};
export const preen = (side) => (u, A) => {
  const e = ss(0, 0.16, u) * (1 - ss(0.86, 1, u)),
    n = sin(u * PI * 22) * ss(0.16, 0.25, u) * (1 - ss(0.75, 0.84, u));
  A.hy += side * 2.0 * e;
  A.nx += 0.3 * e;
  A.hx += (0.62 + 0.08 * n) * e;
  A.bill += 0.35 * max(0, n);
  A.drop += 0.55 * e * (0.6 + 0.4 * sin(u * PI * 3));
  A.fluff += 0.55 * e;
  A.lid += 0.35 * e;
};
export const ruffle = (u, A) => {
  const e = bell(u);
  A.fluff += 1.35 * e;
  A.roll += 0.16 * e * sin(u * PI * 15);
  A.hz -= 0.3 * e * sin(u * PI * 15 - 0.8);
  A.drop += 0.5 * e;
  A.tail += 0.12 * e * sin(u * PI * 15);
  A.lid += 0.8 * e;
};
/** What it thinks of you. Each cry pumps the body and throws up the tail. */
export const scold = (n) => (u, A) => {
  const e = ss(0, 0.06, u) * (1 - ss(0.94, 1, u)),
    k = (u * n) % 1,
    hit = ss(0, 0.16, k) * (1 - ss(0.3, 0.9, k));
  A.pitch += (0.42 + 0.14 * hit) * e;
  A.dy -= 0.008 * e * hit;
  A.up += 0.7 * e;
  A.nx -= 0.12 * e;
  A.bill += e * hit * (0.8 + 0.2 * sin(u * 160));
  A.tail += (0.1 + 0.6 * hit) * e;
  A.fan += 0.45 * e;
  A.drop += 0.9 * e;
  A.flut += 0.12 * e * hit;
};
