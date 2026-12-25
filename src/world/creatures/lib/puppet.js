import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp } from '../../../core/random.js';

// How puppets move. A Puppet holds a goal for every joint and lets springs carry the joints there; an Act is a script that waits.

/** Springs for the bones of a rig. goal(name, { rx, ry, rz, x, y, z, s, sx, sy, sz }) sets where a joint should go (radians and units away from the pose at rest). */
const CH = ['rx', 'ry', 'rz', 'x', 'y', 'z', 'sx', 'sy', 'sz'];
export class Puppet {
  constructor(inst) {
    this.inst = inst;
    this.names = Object.keys(inst.bones);
    this.at = Object.fromEntries(this.names.map((n, i) => [n, i * 9]));
    const m = this.names.length * 9;
    this.x = new Float32Array(m);
    this.v = new Float32Array(m);
    this.to = new Float32Array(m);
    this.plus = new Float32Array(m);
    this.w = new Float32Array(this.names.length).fill(11);
    this.z = new Float32Array(this.names.length).fill(1);
    for (let i = 0; i < m; i += 9) for (const a of [this.x, this.to]) a[i + 6] = a[i + 7] = a[i + 8] = 1;
  }
  /** How a joint follows: quick (radians a second), damping (1 no overshoot, .3 wobbles). */
  tune(names, quick, damping = 1) {
    for (const n of [names].flat()) {
      const i = this.at[n] / 9;
      this.w[i] = quick;
      this.z[i] = damping;
    }
    return this;
  }
  goal(n, o) {
    const i = this.at[n];
    for (const k in o) {
      if (k === 's') this.to[i + 6] = this.to[i + 7] = this.to[i + 8] = o.s;
      else this.to[i + CH.indexOf(k)] = o[k];
    }
    return this;
  }
  /** One channel of a goal: for what is set every frame, because it makes no garbage. */
  aim(n, c, val) {
    this.to[this.at[n] + CH.indexOf(c)] = val;
  }
  /** Every joint back to rest. */
  relax(names = this.names) {
    for (const n of names) {
      const i = this.at[n];
      for (let c = 0; c < 9; c++) this.to[i + c] = c > 5 ? 1 : 0;
    }
    return this;
  }
  /** On top of the springs, for this frame only. */
  add(n, c, val) {
    this.plus[this.at[n] + CH.indexOf(c)] += val;
  }
  /** A push: changes the speed of a joint. */
  kick(n, c, val) {
    this.v[this.at[n] + CH.indexOf(c)] += val;
  }
  set(n, o) {
    this.goal(n, o);
    const i = this.at[n];
    for (let c = 0; c < 9; c++) {
      this.x[i + c] = this.to[i + c];
      this.v[i + c] = 0;
    }
  }
  jump() {
    this.x.set(this.to);
    this.v.fill(0);
  }
  step(dt) {
    const { x, v, to, w, z, plus } = this;
    for (let b = 0; b < w.length; b++) {
      const W = w[b],
        Z = z[b],
        o = b * 9;
      if (Z >= 1) {
        const e = Math.exp(-W * dt);
        for (let c = o; c < o + 9; c++) {
          const d = x[c] - to[c],
            q = (v[c] + W * d) * dt;
          x[c] = to[c] + (d + q) * e;
          v[c] = (v[c] - W * q) * e;
        }
      } else {
        const n = Math.max(1, Math.ceil(dt * W * 2)),
          h = dt / n;
        for (let k = 0; k < n; k++)
          for (let c = o; c < o + 9; c++) {
            v[c] += (-W * W * (x[c] - to[c]) - 2 * Z * W * v[c]) * h;
            x[c] += v[c] * h;
          }
      }
      const q = this.inst.bones[this.names[b]],
        r = q.userData.rest;
      q.rotation.set(x[o] + plus[o], x[o + 1] + plus[o + 1], x[o + 2] + plus[o + 2]);
      q.position.set(r.x + x[o + 3] + plus[o + 3], r.y + x[o + 4] + plus[o + 4], r.z + x[o + 5] + plus[o + 5]);
      q.scale.set(x[o + 6] + plus[o + 6], x[o + 7] + plus[o + 7], x[o + 8] + plus[o + 8]);
    }
    plus.fill(0);
  }
}

const A = new Vector3(),
  B = new Vector3();
/** Two bones that reach for a point: returns the elbow. a: shoulder, c: goal (pulled in if out of reach), l1, l2: lengths, pole: where the elbow points. */
export function elbow(a, c, l1, l2, pole, out) {
  A.subVectors(c, a);
  const d = clamp(A.length(), Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.999);
  A.normalize();
  c.copy(a).addScaledVector(A, d);
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  B.copy(pole).addScaledVector(A, -pole.dot(A)).normalize();
  return out.copy(a).addScaledVector(A, k).addScaledVector(B, h);
}
const v1 = new Vector3(),
  v2 = new Vector3(),
  v3 = new Vector3(),
  v4 = new Vector3(),
  S = new Vector3(),
  E = new Vector3(),
  W = new Vector3(),
  q1 = new Quaternion(),
  q2 = new Quaternion(),
  m1 = new Matrix4();
const frame = (m, f, p) => {
  const a = v1.copy(f).normalize(),
    b = v2.copy(p).addScaledVector(a, -p.dot(a)).normalize();
  return m.makeBasis(a, b, v3.crossVectors(a, b));
};
/** An arm that reaches; s 1 left, -1 right. at: { shoulder, elbow, wrist } of the left arm at rest, where the fingers point down and the palm looks inward.
 *  goal: where the wrist should be, fingers: which way they point, palm: which way the palm looks (all in the space of the rig). */
export class Arm {
  constructor(inst, s, at, hang) {
    this.s = s;
    const L = s > 0 ? 'L' : 'R',
      P = (a) => new Vector3(a[0] * s, a[1], a[2]);
    this.b = ['arm', 'fore', 'hand', 'bend'].map((n) => inst.bones[n + L]); // bend: half of the elbow's turn, so that a sharply bent elbow stays round
    const a = P(at.shoulder),
      e = P(at.elbow),
      w = P(at.wrist);
    this.r1 = e.clone().sub(a);
    this.r2 = w.clone().sub(e);
    this.l1 = this.r1.length();
    this.l2 = this.r2.length();
    this.r1.normalize();
    this.r2.normalize();
    this.rest = frame(new Matrix4(), new Vector3(0, -1, 0.22), new Vector3(-s, 0, 0))
      .clone()
      .transpose();
    this.goal = P(hang);
    this.fingers = new Vector3(0, -1, 0.22);
    this.palm = new Vector3(-s, 0, 0);
    this.pole = new Vector3(s * 0.8, -0.35, -0.7);
    this.poleTo = this.pole.clone();
    this.x = this.goal.clone();
    this.v = new Vector3();
    this.quick = 14;
  }
  /** root: from the world into the space of the rig. Call after the bones have been posed and their matrices updated. */
  step(dt, root) {
    this.pole.lerp(this.poleTo, 1 - Math.exp(-9 * dt));
    const e = Math.exp(-this.quick * dt); // critically damped, so an arm never shakes
    for (const c of ['x', 'y', 'z']) {
      const d = this.x[c] - this.goal[c],
        q = (this.v[c] + this.quick * d) * dt;
      this.x[c] = this.goal[c] + (d + q) * e;
      this.v[c] = (this.v[c] - this.quick * q) * e;
    }
    const [arm, fore, hand, bend] = this.b;
    S.setFromMatrixPosition(m1.copy(root).multiply(arm.matrixWorld));
    W.copy(this.x);
    elbow(S, W, this.l1, this.l2, this.pole, E);
    q1.setFromRotationMatrix(m1.copy(root).multiply(arm.parent.matrixWorld)); // the chest
    arm.quaternion.setFromUnitVectors(this.r1, v4.subVectors(E, S).normalize().applyQuaternion(q2.copy(q1).invert()));
    q1.multiply(arm.quaternion);
    fore.quaternion.setFromUnitVectors(this.r2, v4.subVectors(W, E).normalize().applyQuaternion(q2.copy(q1).invert()));
    bend.quaternion.identity().slerp(fore.quaternion, 0.5);
    q1.multiply(fore.quaternion);
    hand.quaternion.setFromRotationMatrix(frame(m1, this.fingers, this.palm).multiply(this.rest)).premultiply(q2.copy(q1).invert());
  }
  to(x, y, z, fx, fy, fz, px, py, pz, quick = 14) {
    const s = this.s;
    this.goal.set(x * s, y, z);
    this.fingers.set(fx * s, fy, fz);
    this.palm.set(px * s, py, pz);
    this.quick = quick;
  }
  /** Which way the elbow points. */
  out(x = 0.8, y = -0.35, z = -0.7) {
    this.poleTo.set(x * this.s, y, z);
  }
  jump() {
    this.x.copy(this.goal);
    this.v.set(0, 0, 0);
    this.pole.copy(this.poleTo);
  }
}

/** A script: a generator that yields seconds to wait, a function to wait for, or nothing: the next frame. run(gen) replaces the last one. */
export class Act {
  constructor() {
    this.it = null;
    this.wait = 0;
    this.until = null;
    this.done = null;
  }
  run(gen) {
    this.stop(false);
    this.it = gen;
    this.wait = 0;
    this.until = null;
    return new Promise((r) => {
      this.done = r;
    });
  }
  stop(ok = false) {
    this.it?.return?.();
    this.it = null;
    const d = this.done;
    this.done = null;
    d?.(ok);
  }
  get busy() {
    return !!this.it;
  }
  step(dt) {
    if (!this.it) return;
    if (this.until) {
      if (!this.until()) return;
      this.until = null;
    } else if ((this.wait -= dt) > 0) return;
    for (let i = 0; i < 50 && this.it; i++) {
      const it = this.it,
        r = it.next();
      if (this.it !== it) return;
      if (r.done) {
        this.stop(true);
        return;
      }
      if (r.value === undefined) {
        this.wait = 0;
        return;
      }
      if (typeof r.value === 'function') {
        if (r.value()) continue;
        this.until = r.value;
        return;
      }
      this.wait += r.value || 0;
      if (this.wait > 0) return;
    }
  }
}

/** Is a point [x, y, z] on the screen, with nothing standing in front of it? edge: how much of the picture counts. */
export const inSight = (ctx, p, edge = 0.96) => {
  v4.set(p[0], p[1], p[2]).project(ctx.camera);
  return v4.z < 1 && Math.abs(v4.x) < edge && Math.abs(v4.y) < edge && ctx.rig.sees(p);
};
/** Draws the lens to somebody who walks: the camera focuses on what stands in the middle of the picture, and knows only what stays in its place. */
export class Lens {
  constructor(ctx) {
    this.ctx = ctx;
    this.k = 0;
    this.d = 1;
    this.told = false;
    let photo = false; // a photographer who taps has said what is to be sharp
    this.off = [
      ctx.bus.on('photo', (e) => {
        photo = e.on;
        this.told = false;
      }),
      ctx.bus.on('tap', () => {
        this.told = photo;
      }),
    ];
  }
  dispose() {
    for (const f of this.off) f?.();
  }
  /** Every frame, after the camera. p: [x, y, z]; front: how much nearer its face is; on: is it there, and in sight. */
  step(p, front, on, dt) {
    const { camera, view, rig } = this.ctx;
    on &&= !this.told;
    if (!on && this.k < 0.002) {
      this.k = 0;
      return;
    }
    if (on) {
      v4.set(p[0], p[1], p[2]).project(camera);
      on = Math.abs(v4.x) < 0.7 && Math.abs(v4.y) < 0.8;
      this.d = Math.max(0.12, v4.set(p[0], p[1], p[2]).applyMatrix4(camera.matrixWorldInverse).z * -1 - front);
      // somebody who has flown to a thing wants to see that, and not who walks about behind it
      const { path, follow } = rig.pilot ?? {};
      if ((path ? path.end.follow : follow?.of) && view.focus < 0.7 * this.d) on = false;
    }
    this.k = damp(this.k, on ? 1 : 0, on ? 5 : 3, dt);
    if (view.inside) view.focus = lerp(view.focus, this.d, this.k);
  }
}
/** Hold the camera to a place without asking twice: resolves when it is there, or at once if somebody else holds it. */
export const fly = (ctx, o) =>
  Promise.race([Promise.resolve(ctx.rig.flyTo(o)).catch(() => false), new Promise((r) => setTimeout(r, ((o.seconds || 3) + 3) * 1000))]);
/** Seconds of a script running outside the frame loop (secrets forced from a link). */
export const pause = (s) => new Promise((r) => setTimeout(r, s * 1000));
