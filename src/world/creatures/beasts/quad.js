import { Quaternion, Vector3, Matrix4, Euler } from 'three';
import { clamp, lerp, damp, smoothstep as ss, angleDelta, makeRng, noise3, TAU } from '../../../core/random.js';
import { Task, done as finished } from '../lib/task.js';
import { Looks, beastMaterial } from './coat.js';

// How an animal on four legs moves. Nothing is played back: feet are planted in the world, the body rides on them, neck and tail follow on springs.
// The systems (horse, coyote, rabbits, hound) decide what to do; this file only knows how.
//
// The forelimb is a shoulder that slides in its sling, an elbow, and a knee that is straight while it carries weight. In the hind limb stifle and hock are
// tied together by tendons, so thigh and cannon always turn by the same amount: that is why a real horse can rest standing, and it makes the leg solvable.
const { sin, cos, PI } = Math;
const q1 = new Quaternion(),
  q2 = new Quaternion(),
  q3 = new Quaternion(),
  q4 = new Quaternion(),
  qi = new Quaternion(),
  qh = new Quaternion(),
  qs = new Quaternion(),
  qc = new Quaternion(),
  m4 = new Matrix4(),
  e1 = new Euler();
const v1 = new Vector3(),
  v2 = new Vector3(),
  v3 = new Vector3(),
  v4 = new Vector3(),
  v5 = new Vector3(),
  v6 = new Vector3(),
  ph = new Vector3(),
  pc = new Vector3(),
  hip = new Vector3(),
  side = new Vector3(),
  foot = new Vector3(),
  knee = new Vector3();
const AX = new Vector3(1, 0, 0),
  DOWN = new Vector3(0, -1, 0);
/** Rotation that lays the y axis along -d with x kept close to `s`. */
const basis = (d, s, out) => {
  v5.copy(d).negate();
  v6.crossVectors(s, v5).normalize();
  v4.crossVectors(v5, v6);
  return out.setFromRotationMatrix(m4.makeBasis(v4, v5, v6));
};
export const spring = (s, to, w, z, dt) => {
  const n = Math.max(1, Math.ceil((dt * w) / 0.35)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
};
export const sp = (x = 0) => ({ x, v: 0 });
/** Two bones a, b from the origin to t (changed to fit). Writes the unit direction of the first to u and of the second to w; pole says where the joint points. */
function solve(t, a, b, pole, u, w) {
  let d = t.length();
  const max = (a + b) * 0.9995,
    min = Math.abs(a - b) + 1e-3;
  if (d > max) {
    t.multiplyScalar(max / d);
    d = max;
  } else if (d < min) {
    t.multiplyScalar(min / Math.max(d, 1e-6));
    d = min;
  }
  const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1),
    s = Math.sqrt(1 - c * c);
  w.copy(t).multiplyScalar(1 / d);
  u.copy(pole).addScaledVector(w, -pole.dot(w)).normalize().multiplyScalar(s).addScaledVector(w, c);
  w.copy(t)
    .addScaledVector(u, -a)
    .multiplyScalar(1 / b)
    .normalize();
}
//            side front  footfall: walk, trot
const LEGS = [
  ['hl', 1, 0, 0, 0],
  ['fl', 1, 1, 0.25, 0.5],
  ['hr', -1, 0, 0.5, 0.5],
  ['fr', -1, 1, 0.75, 1],
];
const FIELDS = [
  'np',
  'ny',
  'nr',
  'n2p',
  'n2y',
  'hp',
  'hy',
  'hr',
  'jaw',
  'jawY',
  'lid',
  'ears',
  'earY',
  'roll',
  'pitch',
  'chestP',
  'chestY',
  'spineP',
  'hipY',
  'tail',
  'tailX',
  'dF',
  'dR',
  'push',
  'sway',
];

export class Quad {
  /** o: bones (rest positions), feet { f: [x, z, toe, heel], h: [...] }, walk/trot { stride, speed, duty, lift }, bob, narrow (feet toward the middle line), mouth (plane at its corner), print(leg), gait(v) */
  constructor(ctx, rig, o) {
    this.ctx = ctx;
    this.o = o;
    this.r = makeRng(`${rig.name}-moves`);
    this.seed = this.r() * 50;
    this.looks = new Looks();
    if (o.mouth) this.looks.mouth.set(...o.mouth);
    this.mat = beastMaterial(ctx, this.looks);
    this.creature = rig.spawn();
    this.root = this.creature.root;
    this.bones = this.creature.bones;
    this.dress();
    this.J = Object.fromEntries(Object.entries(o.bones).map(([n, [, p]]) => [n, new Vector3(...p)]));
    const { J } = this;
    this.base = J.fl1.z - J.hl1.z;
    this.legs = LEGS.map(([n, sd, front, walk, trot]) => {
      const j = [1, 2, 3, 4].map((i) => J[n + i]),
        [fx, fz, toe, heel] = o.feet[front ? 'f' : 'h'],
        d = (a, b) => v1.subVectors(b, a).clone(),
        l = {
          n,
          side: sd,
          front,
          walk,
          trot,
          bones: [1, 2, 3, 4].map((i) => this.bones[n + i]),
          hip: j[0],
          home: [fx * sd, fz],
          up: j[3].clone().sub(v2.set(fx * sd, 0, fz)),
          toe,
          heel,
          at: new Vector3(),
          from: new Vector3(),
          to: new Vector3(),
          yaw: 0,
          yaw0: 0,
          sw: false,
          u: 0,
          pitch: 0,
          flex: 0,
          fold: 0,
          reach: 0,
          lift: 0,
          cock: 0,
        };
      const rest = (v) => basis(v.clone().normalize(), AX, new Quaternion()).invert();
      if (front) {
        const a = d(j[0], j[1]),
          b = d(j[1], j[2]),
          c = d(j[2], j[3]);
        Object.assign(l, { a: a.length(), b: b.length(), c: c.length(), ra: rest(a), rb: rest(b), rc: rest(c) });
        l.full = l.b + l.c;
      } else {
        const W = d(j[0], j[1]).add(d(j[2], j[3])),
          T = d(j[1], j[2]);
        const f = d(j[0], j[1]),
          m = d(j[2], j[3]);
        Object.assign(l, {
          a: W.length(),
          b: T.length(),
          ra: rest(W),
          rb: rest(T),
          f: f.length(),
          m: m.length(),
          rf: rest(f),
          rm: rest(m),
          dm: m.normalize(),
          sit: 0,
        });
      }
      return l;
    });
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.h = 0;
    this.v = 0;
    this.w = 0;
    this.acc = 0;
    this.phase = 0;
    this.g = 0;
    this.at = [0, 0, 0];
    this.floor = null;
    this.path = [];
    this.task = null;
    this.face = null;
    this.pace = 1;
    this.run = false;
    this.acts = [];
    this.A = {};
    for (const k of FIELDS) this.A[k] = 0;
    this.want = { graze: 0, alert: 0, sleep: 0 };
    this.now = { graze: 0, alert: 0, sleep: 0 };
    this.target = null;
    this.look = 1;
    this.reach = 1.35; // how far it turns head and neck
    this.S = { np: sp(), ny: sp(), n2p: sp(), n2y: sp(), hp: sp(), hy: sp(), hr: sp(), fx: sp(), fy: sp(), fz: sp() };
    this.ear = [0, 1].map(() => ({ y: sp(), p: sp(), next: this.r() * 3, to: 0 }));
    this.blink = { t: 9, next: 1 + this.r() * 3 };
    this.tail = Array.from({ length: o.tails }, () => ({ x: sp(), z: sp() }));
    this.wisps = this.tail.map((_, i) => this.bones[i ? `tail${i + 1}` : 'tail']);
    this.breeze = { A: this.A, wx: 0, wz: 0, mv: 0, g: 0, t: 0 };
    this.t = this.r() * 60;
    this.near = 99;
    this.lag = 0;
    this.heard = null;
    this.hold = null;
    this.eye = 0;
    this.quiet = false;
    this.leap = null;
    this.rise = 0;
    this.effort = 0;
    this.lung = this.r() * 6;
  }
  dress() {
    for (const m of this.root.children)
      if (m.isSkinnedMesh && m.material !== this.mat) {
        m.material = this.mat;
        m.customDepthMaterial = this.mat.depthMaterial;
      }
  }
  ground(x, z) {
    return this.floor ? this.floor(x, z) : this.ctx.terrain.heightAt(x, z);
  }

  // ---- asking it to do things -------------------------------------------------------------------
  place(x, z, h = this.h) {
    this.stop();
    this.leap = null;
    this.rise = 0;
    this.x = x;
    this.z = z;
    this.h = h;
    this.v = this.w = 0;
    for (const l of this.legs) {
      this.home(l, x, z, h, 0, l.at);
      l.yaw = h;
      l.sw = false;
      l.u = l.pitch = l.flex = l.fold = l.lift = 0;
    }
    this.y = this.footing();
    this.sync();
  }
  home(l, x, z, h, ahead, out) {
    const lx = l.home[0] * lerp(1, this.o.narrow, clamp(this.v / 0.25)),
      lz = l.home[1] + ahead + l.reach;
    out.x = x + lx * cos(h) + lz * sin(h);
    out.z = z - lx * sin(h) + lz * cos(h);
    out.y = this.ground(out.x, out.z);
    return out;
  }
  footing() {
    let y = 0;
    for (const l of this.legs) y += l.at.y / 4;
    return y;
  }
  sync() {
    this.at[0] = this.x;
    this.at[1] = this.y;
    this.at[2] = this.z;
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.h;
  }
  /** Go along world points [[x, z], ...]. Resolves true on arrival, false if something else came up. */
  follow(points, { run = false, face = null, pace = 1 } = {}) {
    this.stop();
    this.path = points.map((p) => (p.length > 2 ? [p[0], p[2]] : [p[0], p[1]]));
    this.run = run;
    this.pace = pace;
    this.face = face;
    if (!this.path.length) return finished(true);
    return (this.task = new Task());
  }
  stop(ok = false) {
    this.path = [];
    const d = this.task;
    this.task = null;
    if (d) d.finish(ok);
  }
  /** Turn on the spot. Resolves when it faces that way. */
  turn(h) {
    this.stop();
    this.face = h;
    return (this.task = new Task());
  }
  /** A gesture: fn(u 0..1, A, seconds) adds to the pose. Resolves when it is over. */
  do(name, T, fn) {
    if (this.busy(name)) return finished(false);
    const task = new Task();
    this.acts.push({ name, t: 0, T, fn, task });
    return task;
  }
  busy(name) {
    return this.acts.some((a) => a.name === name);
  }
  /** World place of a point given in the rest pose, carried by a bone. */
  spot(bone, p, out = []) {
    const J = this.J[bone];
    v1.set(p[0] - J.x, p[1] - J.y, p[2] - J.z).applyMatrix4(this.bones[bone].matrixWorld);
    out[0] = v1.x;
    out[1] = v1.y;
    out[2] = v1.z;
    return out;
  }
  ahead(d) {
    return [this.x + sin(this.h) * d, this.y, this.z + cos(this.h) * d];
  }

  // ---- every frame ------------------------------------------------------------------------------
  update(dt, camera) {
    this.near = Math.hypot(this.x - camera.position.x, this.y + 0.3 - camera.position.y, this.z - camera.position.z);
    this.creature.update(camera);
    if (this.creature.lods[0] && this.creature.lods[0].material !== this.mat) this.dress();
    this.lag += dt;
    if (this.near > 16 && this.lag < 0.06 && !this.leap) return; // from the desk nobody counts the frames
    dt = Math.min(this.lag, 0.1);
    this.lag = 0;
    this.t += dt;
    if (this.hold) this.hold(dt);
    else {
      this.steer(dt);
      this.step(dt);
    }
    this.shape(dt);
    this.sync();
    this.root.updateMatrixWorld(true);
    this.swing(dt);
  }
  steer(dt) {
    const { o } = this;
    let goal = 0,
      turn = 0;
    if (this.path.length) {
      const [px, pz] = this.path[0],
        dx = px - this.x,
        dz = pz - this.z,
        d = Math.hypot(dx, dz),
        last = this.path.length === 1,
        close = last ? 0.05 : o.corner;
      if (d < close || (last && d < 0.22 && dx * sin(this.h) + dz * cos(this.h) < 0)) {
        this.path.shift();
      } else {
        const e = angleDelta(this.h, Math.atan2(dx, dz)),
          G = this.run ? o.trot : o.walk;
        let rest = d;
        for (let i = 1; i < this.path.length; i++)
          rest += Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]);
        turn = clamp(e * 2.6, -1, 1) * o.turn * lerp(0.7, 1, this.run ? 1 : 0);
        goal =
          G.speed *
          this.pace *
          (this.ctx.calm ? 0.8 : 1) *
          clamp(1.35 - Math.abs(e) / 0.9, 0.12, 1) *
          (this.through ? 1 : clamp(rest / (this.run ? o.trot.speed * 0.55 : 0.18), 0.22, 1));
        if (Math.abs(e) > 1.5 && this.v < 0.1) goal = 0.04;
      }
    } else if (this.face !== null) {
      const e = angleDelta(this.h, this.face);
      if (Math.abs(e) < 0.025) this.face = null;
      else turn = clamp(e * 2.4, -1, 1) * o.turn * 0.62;
    }
    if (!this.path.length && this.face === null && this.task && this.v < 0.03) {
      const t = this.task;
      this.task = null;
      t.finish(true);
    }
    const was = this.v;
    this.v += clamp(goal - this.v, -o.brake * dt, o.push * dt);
    if (goal === 0 && this.v < 0.004) this.v = 0;
    this.acc = damp(this.acc, (this.v - was) / dt, 10, dt);
    this.w = damp(this.w, turn, 7, dt);
    this.h += this.w * dt;
    this.x += sin(this.h) * this.v * dt;
    this.z += cos(this.h) * this.v * dt;
  }
  step(dt) {
    const { legs, o, v } = this,
      g = (this.g = ss(o.walk.speed * 1.15, lerp(o.walk.speed, o.trot.speed, 0.62), v)),
      T0 = lerp(o.walk.stride, o.trot.stride, g),
      stride = T0 * lerp(0.62, 1, clamp(v / (lerp(o.walk.speed, o.trot.speed, g) * 0.8))),
      duty = lerp(o.walk.duty, o.trot.duty, g),
      moving = v > 0.02;
    if (moving) this.phase = (this.phase + (v * dt) / stride) % 1;
    let air = 0;
    for (const l of legs) if (l.sw) air++;
    const fx = sin(this.h),
      fz = cos(this.h);
    this.duty = duty;
    for (const l of legs) {
      const p = (((this.phase - lerp(l.walk, l.trot, g)) % 1) + 1) % 1;
      if (!l.sw) {
        if (moving) {
          if (p >= duty && p < duty + 0.7 * (1 - duty)) {
            l.sw = true;
            l.u = 0;
            l.from.copy(l.at);
            l.yaw0 = l.yaw;
            l.p0 = l.pitch;
            air++;
          }
        } else if (!l.fold && air < (Math.abs(this.w) > 0.35 ? 2 : 1)) {
          // shuffle back under the body
          this.home(l, this.x, this.z, this.h, 0, v1);
          const e = Math.hypot(v1.x - l.at.x, v1.z - l.at.z),
            free = legs.every((a) => !a.sw || (a.side !== l.side && a.front !== l.front));
          if (free && (e > o.slack || Math.abs(angleDelta(l.yaw, this.h)) > 0.3)) {
            l.sw = true;
            l.u = 0;
            l.from.copy(l.at);
            l.yaw0 = l.yaw;
            l.p0 = l.pitch;
            air++;
          }
        }
      }
      // the heel leaves first
      if (l.sw) {
        const T = ((1 - duty) * stride) / Math.max(v, 0.05);
        l.u = moving ? Math.max(l.u + dt * 0.8, p >= duty ? (p - duty) / (1 - duty) : l.u + dt * 4) : l.u + dt * o.shuffle;
        const left = clamp(1 - l.u) * (moving ? T : 0.24),
          hx = this.h + this.w * left;
        this.home(l, this.x + fx * v * left, this.z + fz * v * left, hx, moving ? stride * duty * 0.5 : 0, l.to);
        if (l.u >= 1) {
          l.sw = false;
          l.at.copy(l.to);
          l.yaw = hx;
          l.pitch = 0;
          l.flex = 0;
          this.land(l);
        } else {
          const u = l.u,
            e = u * u * (3 - 2 * u),
            k = moving ? 1 : 0.55;
          l.at.lerpVectors(l.from, l.to, lerp(e, u, 0.25));
          l.at.y += lerp(o.walk.lift, o.trot.lift, g) * k * sin(PI * Math.pow(u, 0.8)) * (l.front ? 1 : 0.85);
          l.flex = k * Math.pow(sin(PI * Math.pow(u, 0.72)), 1.2) * lerp(0.75, 1, g);
          l.pitch = lerp(lerp(l.p0, l.front ? 1.25 : 0.95, ss(0, 0.3, u) * k), -0.16 * k, ss(0.34, 0.88, u));
          l.yaw = l.yaw0 + angleDelta(l.yaw0, hx) * e;
        }
      } else {
        l.pitch = moving ? 0.8 * Math.pow(ss(duty * 0.58, duty, p), 1.6) * (p < duty ? 1 : 0) : damp(l.pitch, 0, 10, dt);
        l.flex = damp(l.flex, 0, 20, dt);
      }
    }
    this.y = damp(this.y, this.footing(), moving ? 9 : 5, dt);
  }
  land(l) {
    if (!this.quiet) this.o.print(this, l);
  }
  /** Put every bone where it belongs. */
  shape(dt) {
    const { A, J, want, now, bones: b, t, seed, o, legs, g, near } = this;
    for (const k of FIELDS) A[k] = 0;
    for (const l of legs) {
      l.fold = l.cock = l.lift = 0;
      l.rx = l.rz = 0;
    }
    for (const k in want) now[k] = damp(now[k], want[k], k === 'graze' ? 2.2 : 3, dt);
    A.dF += o.stoop[0] * now.graze;
    A.chestP += o.stoop[1] * now.graze;
    A.push -= o.stoop[2] * now.graze;
    if (this.pose) this.pose(A, dt); // what this animal does all the time
    for (let i = this.acts.length - 1; i >= 0; i--) {
      const a = this.acts[i];
      a.t += dt;
      const u = Math.min(a.t / a.T, 1);
      a.fn(u, A, a.t);
      if (u >= 1) {
        this.acts.splice(i, 1);
        a.task.finish(true);
      }
    }
    let gF = 0,
      gR = 0;
    for (const l of legs) {
      const y = l.sw ? 0 : this.ground(l.at.x, l.at.z) - this.y;
      if (l.front) gF += y / 2;
      else gR += y / 2;
    }
    this.gF = damp(this.gF ?? gF, gF, 10, dt);
    this.gR = damp(this.gR ?? gR, gR, 10, dt);
    const mv = clamp(this.v / (o.walk.speed * 0.8)),
      p = this.phase,
      W = TAU * 2,
      idle = 1 - clamp(mv * 2),
      breath = sin((this.lung += dt * (1.15 + this.effort * 1.9)));
    this.effort = damp(this.effort, g, 0.35, dt);
    // a trot swings up twice in a stride and hangs in the air between the pairs of feet; a walk only rolls
    const bob = mv * lerp(o.walk.bob * -cos(W * (p - 0.07)), o.trot.bob * -cos(W * (p - this.duty * 0.5)), g),
      sway = mv * (1 - g) * o.sway * sin(TAU * (p - 0.06)) + idle * o.sway * 0.8 * (noise3(t * 0.15, seed) - 0.5) + A.sway;
    const hF = this.gF - A.dF - o.sink * (1 - mv * 0.5),
      hR = this.gR - A.dR - o.sink * (1 - mv * 0.5);
    let pitch =
        Math.atan2(hR - hF, this.base) + A.pitch + mv * lerp(0.012, 0.01, g) * sin(W * p + 1.2) - clamp(this.acc * 0.05, -0.06, 0.06),
      roll = A.roll - this.w * 0.05 * mv + mv * (1 - g) * 0.022 * sin(TAU * (p - 0.02)) + idle * 0.012 * (noise3(t * 0.15, seed) - 0.5);
    const Jh = J.hips,
      k = (Jh.z - J.hl1.z) / this.base;
    b.hips.position.set(Jh.x + sway, Jh.y + lerp(hR, hF, k) + bob + this.rise + breath * 0.0008, Jh.z + A.push);
    const bend = clamp(this.w * 0.13, -0.24, 0.24);
    b.hips.quaternion.setFromEuler(
      e1.set(pitch, A.hipY - bend * 0.7 + mv * (1 - g) * 0.035 * sin(TAU * (p + 0.1)), roll + mv * (1 - g) * 0.03 * sin(TAU * p)),
    );
    b.spine.rotation.set(A.spineP, bend * 0.8, -roll * 0.3);
    b.chest.rotation.set(A.chestP, bend * 0.8 + A.chestY - mv * (1 - g) * 0.02 * sin(TAU * (p + 0.1)), -roll * 0.35);
    const br = 1 + breath * (o.breath || 0.007),
      full = 1 + (o.plump || 0) * (this.sat || 0);
    b.spine.scale.set(br * full, 1 + (br - 1) * 0.5, 1);
    b.chest.scale.x = 1 / full; // sitting, the loins fill out
    // where the hips and the shoulders are now, in root space
    qh.copy(b.hips.quaternion);
    ph.copy(b.hips.position);
    qs.copy(qh).multiply(b.spine.quaternion);
    v1.copy(J.spine).sub(J.hips).applyQuaternion(qh).add(ph);
    qc.copy(qs).multiply(b.chest.quaternion);
    pc.copy(J.chest).sub(J.spine).applyQuaternion(qs).add(v1);
    this.gaze(dt, mv, g, idle, pitch, roll, bend, near);
    for (const l of legs)
      if (l.front) this.fore(l);
      else this.hind(l);
  }
  gaze(dt, mv, g, idle, pitch, roll, bend, near) {
    const { S, A, now, bones: b, o, t, seed } = this,
      G = now.graze,
      al = now.alert,
      Z = now.sleep;
    let ly = 0,
      lp = 0;
    if (this.target && G < 0.6) {
      const c = o.neckAt,
        hx = this.x + sin(this.h) * c[1],
        hz = this.z + cos(this.h) * c[1],
        dx = this.target.x - hx,
        dz = this.target.z - hz,
        dy = this.target.y - (this.y + c[0]);
      ly = clamp(angleDelta(this.h, Math.atan2(dx, dz)), -this.reach, this.reach);
      lp = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.8, 0.7);
      const w = this.look * (1 - G) * (1 - Z);
      ly *= w;
      lp *= w;
    }
    const nod = mv * lerp(0.05, 0.018, g) * sin(TAU * 2 * this.phase + 0.9),
      wan = idle * (1 - G) * (this.target ? 0.25 : 1) * (1 - Z),
      ny = 0.13 * wan * (noise3(t * 0.21, seed + 9) - 0.5) * 2,
      np = 0.07 * wan * (noise3(t * 0.17, seed + 3) - 0.5) * 2,
      W = near < 8 ? 7.5 : 6,
      N = o.graze,
      sl = clamp(-pitch, -0.5, 0.5) * (1 - G);
    spring(S.np, sl * 0.4 + N[0] * G + np + 0.24 * Z - lp * 0.3 - 0.1 * al + (o.trotNeck || 0) * g * mv, W * 0.85, 0.9, dt);
    spring(S.ny, ly * 0.28 + ny - bend * 0.5, W * 0.85, 0.9, dt);
    spring(S.n2p, sl * 0.4 + N[1] * G + np + 0.16 * Z - lp * 0.2 - 0.06 * al, W, 0.85, dt);
    spring(S.n2y, ly * 0.3 + ny * 0.6, W, 0.85, dt);
    spring(S.hp, -sl * 0.8 + N[2] * G - 0.12 * Z - lp * 0.45 + 0.1 * al - np, W * 1.2, 0.8, dt);
    spring(S.hy, ly * 0.42 + ny, W * 1.2, 0.8, dt);
    spring(S.hr, -roll * 0.6 + ly * 0.1, W * 1.2, 0.8, dt);
    b.neck.rotation.set(S.np.x + A.np + nod, S.ny.x + A.ny, A.nr - roll * 0.3);
    b.neck2.rotation.set(S.n2p.x + A.n2p + nod * 0.4, S.n2y.x + A.n2y, A.nr * 0.6);
    b.head.rotation.set(S.hp.x + A.hp - nod * 0.9, S.hy.x + A.hy, S.hr.x + A.hr);
    b.jaw.rotation.set(A.jaw, A.jawY, 0);
    // eyes
    const B = this.blink;
    B.t += dt;
    B.next -= dt;
    if (B.next < 0) {
      B.next = this.r() < 0.16 ? 0.26 : this.r.range(2, 7.5);
      B.t = 0;
      B.slow = this.r() < 0.25;
    }
    const bl = B.slow ? ss(0, 0.16, B.t) * (1 - ss(0.24, 0.62, B.t)) : ss(0, 0.06, B.t) * (1 - ss(0.085, 0.22, B.t)),
      lid = clamp(Math.max(o.lid + 0.72 * Z + A.lid - 0.1 * al, bl), -0.2, 1);
    b.lidL.quaternion.setFromAxisAngle(o.hinge[0], -lid * o.close);
    b.lidR.quaternion.setFromAxisAngle(o.hinge[1], lid * o.close);
    this.eye = damp(this.eye, clamp((ly - S.hy.x - S.ny.x - S.n2y.x) * 0.6, -0.25, 0.25), 12, dt);
    b.eyeL.rotation.y = b.eyeR.rotation.y = this.eye;
    // ears: each with a mind of its own, both of them for a sound
    for (let i = 0; i < 2; i++) {
      const E = this.ear[i],
        q = i ? -1 : 1;
      E.next -= dt;
      if (E.next < 0) {
        E.next = this.r.range(0.9, 5.5) * (1 + Z);
        E.to = this.r() < 0.45 ? 0 : this.r.range(-1.5, 0.35);
        if (this.r() < 0.35) E.y.v += this.r.range(-16, 16);
      }
      let to = E.to * (1 - 0.8 * al) * (o.earTurn ?? 1),
        pt = 0.1 * al - 0.75 * A.ears - 0.18 * Z - 0.1 * g * mv;
      // the cup of the ear turns outward to whatever made the noise
      if (this.heard) {
        this.heard.t -= dt / 2;
        if (this.heard.t <= 0) this.heard = null;
        else {
          const a =
            clamp(angleDelta(this.h + S.ny.x + S.n2y.x + S.hy.x, Math.atan2(this.heard.x - this.x, this.heard.z - this.z)), -2.0, 2.0) * q;
          to = clamp(a > 0 ? -a : -a * 0.3, -1.9, 0.4);
        }
      }
      spring(E.y, to + A.earY * q, 14, 0.45, dt);
      spring(E.p, pt, 13, 0.5, dt);
      const e = b[i ? 'earR' : 'earL'];
      e.quaternion.setFromEuler(e1.set(E.p.x, -E.y.x * q, -A.ears * 0.35 * q, 'ZXY'));
    }
  }
  fore(l) {
    const { J } = this;
    side.copy(AX).applyQuaternion(qc);
    hip.copy(l.hip).sub(J.chest).applyQuaternion(qc).add(pc);
    const F = this.fetlock(l, v3),
      glide = clamp(F.z - hip.z - (l.up.z + l.home[1] - l.hip.z), -0.12, 0.16) * 0.22;
    hip.addScaledVector(v1.set(0, 0, 1).applyQuaternion(qc), glide);
    F.sub(hip);
    let L = l.full * lerp(0.9985, 0.7, clamp(l.flex));
    const d = F.length();
    if (d > (l.a + L) * 0.998) {
      const over = Math.min(d - (l.a + L) * 0.998, 0.034);
      v1.copy(F).multiplyScalar(over / d);
      hip.add(v1);
      F.sub(v1);
    }
    L = Math.min(L, d + l.a * 0.92);
    solve(F, l.a, L, v1.set(0, 0, -1).applyQuaternion(qc), v2, foot); // shoulder, elbow
    const up = v2,
      knee2 = foot.multiplyScalar(L),
      a = v1.set(0, 0.12, 1).applyQuaternion(qc);
    solve(knee2, l.b, l.c, a, knee, F); // elbow, knee
    if (l.fold > 0) {
      // folded: down on the knee, the cannon laid back under the body
      const k = l.fold,
        y = hip.y + up.y * l.a,
        drop = clamp((y - this.o.kneel) / l.b, 0.1, 0.995);
      v1.set(0, -drop, Math.sqrt(1 - drop * drop) * 0.9).normalize();
      knee.lerp(v1, k).normalize();
      v1.set(0, -0.1, -1).normalize();
      F.lerp(v1, k).normalize();
      l.pitch = lerp(l.pitch, 1.9, k);
    }
    const [A, B, C, D] = l.bones;
    qi.copy(qc).invert();
    A.position.copy(hip).sub(pc).applyQuaternion(qi);
    basis(up, side, q1).multiply(l.ra);
    A.quaternion.copy(qi).multiply(q1);
    basis(knee, side, q2).multiply(l.rb);
    B.quaternion.copy(q1.invert()).multiply(q2);
    basis(F, side, q3).multiply(l.rc);
    C.quaternion.copy(q2.invert()).multiply(q3);
    D.quaternion.copy(q3.invert()).multiply(q4.setFromEuler(e1.set(l.pitch + l.cock, angleDelta(this.h, l.yaw), 0, 'YXZ')));
  }
  hind(l) {
    const { J } = this;
    side.copy(AX).applyQuaternion(qh);
    hip.copy(l.hip).sub(J.hips).applyQuaternion(qh).add(ph);
    const F = this.fetlock(l, v3).sub(hip);
    solve(F, l.a, l.b, v1.set(0, 0.15, 1).applyQuaternion(qh), v2, foot);
    const [A, B, C, D] = l.bones;
    qi.copy(qh).invert();
    basis(v2, side, q1).multiply(l.ra);
    if (l.sit > 0) {
      // sitting: the tendons give way, the cannon lies on the ground and the thigh folds forward over it
      knee
        .copy(l.dm)
        .applyQuaternion(q1)
        .lerp(v1.set(0, -0.15, 0.99), l.sit)
        .normalize();
      const K = this.fetlock(l, v3).sub(hip).addScaledVector(knee, -l.m);
      solve(K, l.f, l.b, v1.set(l.side * 0.1, 0.62, 1), v2, foot);
      basis(v2, side, q1).multiply(l.rf);
      basis(foot, side, q2).multiply(l.rb);
      basis(knee, side, q3).multiply(l.rm);
      A.quaternion.copy(qi).multiply(q1);
      B.quaternion.copy(q1.invert()).multiply(q2);
      C.quaternion.copy(q2.invert()).multiply(q3);
      D.quaternion.copy(q3.invert()).multiply(q4.setFromEuler(e1.set(l.pitch + l.cock, angleDelta(this.h, l.yaw), 0, 'YXZ')));
      return;
    }
    A.quaternion.copy(qi).multiply(q1);
    basis(foot, side, q2).multiply(l.rb);
    B.quaternion.copy(q3.copy(q1).invert()).multiply(q2);
    C.quaternion.copy(q2.invert()).multiply(q1);
    D.quaternion.copy(q1.invert()).multiply(q4.setFromEuler(e1.set(l.pitch + l.cock, angleDelta(this.h, l.yaw), 0, 'YXZ')));
  }
  /** Where the fetlock is in root space for the place and tilt of the foot: it turns over the toe when the heel lifts, over the heel when the toe does. */
  fetlock(l, out) {
    const dx = l.at.x - this.x + l.rx,
      dz = l.at.z - this.z + l.rz,
      c = cos(this.h),
      s = sin(this.h),
      pitch = l.pitch + l.cock,
      yaw = angleDelta(this.h, l.yaw),
      piv = pitch > 0 ? l.toe : l.heel,
      y = l.up.y,
      z = l.up.z - piv,
      cp = cos(pitch),
      snp = sin(pitch),
      fy = y * cp - z * snp,
      fz = piv + y * snp + z * cp;
    return out.set(dx * c - dz * s + fz * sin(yaw), l.at.y - this.y + fy + l.lift - this.o.press, dx * s + dz * c + fz * cos(yaw));
  }
  /** Tail and mane: they belong to gravity and the wind more than to the animal. */
  swing(dt) {
    const { S, bones: b, o, t, seed, g, breeze: air } = this,
      w = this.ctx.wind.at(this.x, this.y + 0.4, this.z),
      c = cos(this.h),
      s = sin(this.h),
      mv = clamp(this.v / 0.4);
    air.wx = w.x * c - w.z * s;
    air.wz = w.x * s + w.z * c;
    air.mv = mv;
    air.g = g;
    air.t = t + seed;
    for (let i = 0; i < this.tail.length; i++) {
      const T = this.tail[i],
        last = i ? this.tail[i - 1] : null;
      o.tail(this, i, T, last, dt, air);
      const R = this.wisps[i].rotation;
      if (o.brush) R.set(T.x.x, T.z.x, 0);
      else R.set(T.x.x, 0, T.z.x);
    }
    if (!o.mane) return; // the mane falls straight down, however the neck is held
    b.neck2.getWorldQuaternion(q1);
    v1.copy(DOWN).applyQuaternion(q1);
    const L = o.mane;
    spring(S.fx, (0 - v1.x) * L - sin(this.h) * this.v * 0.03, 13, 0.24, dt);
    spring(S.fy, (-1 - v1.y) * L + this.bobbing(), 15, 0.3, dt);
    spring(S.fz, (0 - v1.z) * L - cos(this.h) * this.v * 0.03, 13, 0.24, dt);
    this.looks.fling.set(S.fx.x, S.fy.x, S.fz.x);
  }
  bobbing() {
    return clamp(this.v / 0.5) * this.g * 0.02 * sin(TAU * 2 * this.phase + 2.4);
  }
  dispose() {
    this.creature.dispose();
    this.mat.dispose();
    this.mat.depthMaterial?.dispose();
  }
}
