import { Vector3, Euler } from 'three';
import { clamp, lerp, damp, smoothstep as ss, angleDelta, makeRng, noise3, TAU } from '../../../core/random.js';
import { Looks, beastMaterial } from './coat.js';
import { spring, sp } from './quad.js';

// How a big hawk moves. It is steered like a glider: it can only turn so fast, it leans into the turn, and what the wings do follows from that.
// hawk.system.js says where to go and how: this.goal (a point), this.want { speed, fold, flap, flare }.
const { sin, cos } = Math,
  SIDES = [
    ['L', 1],
    ['R', -1],
  ],
  e1 = new Euler(),
  v1 = new Vector3(),
  GRIP = [0.012, -0.02, -0.06],
  g1 = [0, 0, 0];

export class Bird {
  constructor(ctx, rig, o) {
    this.ctx = ctx;
    this.o = o;
    this.r = makeRng('hawk-wings');
    this.looks = new Looks();
    this.mat = beastMaterial(ctx, this.looks);
    this.creature = rig.spawn();
    this.root = this.creature.root;
    this.bones = this.creature.bones;
    this.dress();
    this.arms = SIDES.map(([c, s]) =>
      Object.assign(Object.fromEntries(['w1', 'w2', 'w3', 'w4', 'shut', 'leg', 'foot'].map((n) => [n, this.bones[n + c]])), { s }),
    );
    this.rest = Object.fromEntries(Object.entries(o.bones).map(([n, [, p]]) => [n, new Vector3(...p)]));
    this.p = new Vector3();
    this.goal = new Vector3();
    this.at = [0, 0, 0];
    this.h = 0;
    this.climb = 0;
    this.v = 0.6;
    this.turn = 0;
    this.lean = 0;
    this.sight = null;
    this.slip = new Vector3();
    this.want = { speed: 0.6, fold: 0, flap: 0, flare: 0, turn: 0.6, open: 0.4 };
    this.fold = this.flap = this.flare = 0;
    this.open = 0.4;
    this.beat = 0;
    this.shut = 0;
    this.perched = 0;
    this.on = null;
    this.sleep = 0;
    this.cry = 0;
    this.t = this.r() * 50;
    this.near = 99;
    this.bend = [sp(), sp()];
    this.blink = 3;
    this.scan = { y: 0, x: 0, next: 0, sy: sp(), sx: sp() };
    this.lift = 0;
  }
  dress() {
    for (const m of this.root.children)
      if (m.isSkinnedMesh && m.material !== this.mat) {
        m.material = this.mat;
        m.customDepthMaterial = this.mat.depthMaterial;
      }
  }
  place(x, y, z, h) {
    this.p.set(x, y, z);
    this.h = h;
    this.climb = this.turn = this.lean = 0;
    this.sync();
  }
  sync() {
    this.at[0] = this.p.x;
    this.at[1] = this.p.y;
    this.at[2] = this.p.z;
  }
  spot(bone, p, out = []) {
    const J = this.rest[bone];
    v1.set(p[0] - J.x, p[1] - J.y, p[2] - J.z).applyMatrix4(this.bones[bone].matrixWorld);
    out[0] = v1.x;
    out[1] = v1.y;
    out[2] = v1.z;
    return out;
  }

  update(dt, camera) {
    this.near = this.p.distanceTo(camera.position);
    this.creature.update(camera);
    if (this.creature.lods[0] && this.creature.lods[0].material !== this.mat) this.dress();
    this.t += dt;
    if (this.on) this.sit(dt);
    else this.fly(dt);
    this.shape(dt);
    this.sync();
  }
  /** Toward the goal, within what wings and air allow. */
  fly(dt) {
    const { p, goal, want } = this,
      dx = goal.x - p.x,
      dz = goal.z - p.z,
      dy = goal.y - p.y,
      flat = Math.hypot(dx, dz),
      to = clamp(angleDelta(this.h, Math.atan2(dx, dz)) * 1.6, -1, 1) * want.turn * Math.max(1, this.v / 0.9);
    this.turn = damp(this.turn, to, 2.0, dt);
    this.h += this.turn * dt;
    this.climb = damp(this.climb, clamp(Math.atan2(dy, Math.max(0.05, flat)), -1.25, 0.75), 2.6, dt);
    this.v = damp(
      this.v,
      want.speed + 0.9 * Math.max(0, -sin(this.climb)) * want.fold,
      want.speed > this.v ? 1.1 : 0.8 + 3.2 * this.flare,
      dt,
    );
    this.lean = damp(this.lean, clamp(-this.turn * (0.55 + this.v * 0.55), -1.15, 1.15) * (1 - this.flare), 2.8, dt);
    const c = cos(this.climb);
    p.x += sin(this.h) * c * this.v * dt;
    p.y += sin(this.climb) * this.v * dt;
    p.z += cos(this.h) * c * this.v * dt;
  }
  land(at, h) {
    this.on = { at, h };
    this.slip.copy(this.p);
    this.first = true;
  }
  /** On a perch: this.on = { at, h }; the feet are where the wood is, whatever the body does. */
  sit(dt) {
    this.v = damp(this.v, 0, 6, dt);
    this.turn = damp(this.turn, 0, 5, dt);
    this.climb = damp(this.climb, 0, 5, dt);
    this.lean = damp(this.lean, 0, 5, dt);
    this.h += angleDelta(this.h, this.on.h) * Math.min(1, dt * 3);
  }

  shape(dt) {
    const { bones: b, want, t, rest: R } = this,
      on = this.on ? 1 : 0;
    this.fold = damp(this.fold, want.fold, want.fold > this.fold ? 5 : 3, dt);
    this.flap = damp(this.flap, want.flap, 3.2, dt);
    this.flare = damp(this.flare, want.flare, 3.5, dt);
    this.open = damp(this.open, want.open, 2.4, dt);
    this.perched = damp(this.perched, on, 5, dt);
    this.shut = clamp(this.shut + (on && this.perched > 0.5 ? dt * 3.4 : -dt * 5));
    this.root.scale.setScalar(on ? 1 : lerp(1, 1.4, ss(14, 36, this.near))); // seen from the desk it would be a speck: a maker of globes cheats a little here
    const F = this.fold,
      P = this.perched,
      fl = this.flare * (1 - P),
      rate = lerp(1.75, 3.4, Math.max(fl, this.hurry || 0));
    this.beat += dt * rate * (this.flap > 0.02 ? 1 : 0);
    if (this.flap <= 0.02) this.beat = 0.25 * (this.beat > 0 ? 1 : 0);
    const f = this.beat * TAU,
      A = this.flap,
      up = cos(f),
      S = ss(0, 1, this.shut);
    // the air is never quite still
    const w1 = 0.035 * (noise3(t * 0.9, 1) - 0.5) + 0.02 * (noise3(t * 2.3, 5) - 0.5),
      body = A * -0.01 * sin(f + 0.5),
      breath = 1 + 0.012 * sin(t * (1.0 + 0.5 * (1 - this.sleep))) * P;
    const pitch = lerp(-this.climb * (0.75 + 0.2 * F) - 0.1 * A * up * 0.5 - 0.95 * fl, -1.02 + 0.1 * this.sleep, P);
    this.root.quaternion.setFromEuler(e1.set(pitch, this.h, lerp(this.lean + w1, 0, P), 'YXZ'));
    b.body.position.set(0, body, 0);
    b.body.scale.set(breath * (1 + 0.06 * this.sleep * P), breath, breath);
    for (let i = 0; i < 2; i++) {
      const W = this.arms[i],
        { s } = W,
        Q = this.bend[i],
        load = 0.1 + 0.1 * clamp(Math.abs(this.turn) * 0.8) + 0.05 * (this.lift || 0),
        tip = spring(Q, load + A * 0.55 * sin(f - 1.5) + 0.05 * (noise3(t * 1.7, 9 + i * 4) - 0.5) - F * 0.1 + fl * 0.15, 13, 0.6, dt),
        shrug = A * 0.3 * Math.max(0, up),
        k = (1 - F) * (1 - S * 0.9);
      const open = lerp(1, 0.001, ss(0.35, 0.65, S));
      W.w1.scale.setScalar(open);
      W.shut.scale.setScalar(lerp(0.001, 1, ss(0.35, 0.65, S)));
      W.w1.rotation.set(
        -0.06 * F + s * this.turn * 0.07 + 0.35 * fl + A * 0.1 * up,
        s * (0.4 * F + 0.55 * S + 0.16 * shrug - 0.1 * fl),
        s * ((0.115 + w1 * s) * (1 - 0.4 * F) + A * (0.62 * sin(f) + 0.06) + 0.1 * fl),
        'YZX',
      );
      W.w2.rotation.set(0, s * (-0.8 * F - 1.3 * S - 0.55 * shrug), s * (-0.045 * k + A * 0.26 * sin(f - 0.55)), 'YZX');
      W.w3.rotation.set(0, s * (1.12 * F + 1.6 * S + 0.8 * shrug), s * (-0.05 * k + A * 0.4 * sin(f - 1.05)), 'YZX');
      W.w4.rotation.set(0, s * 0.1 * F, s * tip * (1 - 0.6 * F));
      const { leg } = W,
        tuck = i && P > 0.5 ? this.sleep : 0;
      leg.rotation.set(lerp(-1.0 * fl, -0.41 + 0.25 * tuck, P), 0, 0);
      leg.position.copy(s > 0 ? R.legL : R.legR).sub(R.body);
      if (tuck) {
        leg.position.y += 0.01 * tuck;
        leg.position.z += 0.022 * tuck;
      }
      W.foot.rotation.x = 0.35 * fl * (1 - P);
    }
    // the tail steers: it twists against the turn, and spreads when the bird is slow
    const wide = lerp(lerp(0.1, 0.52, this.open), -0.2, Math.max(F, P * 0.9)) + 0.25 * fl;
    b.tail.rotation.set(
      -0.05 + this.climb * 0.1 + 0.55 * fl + 0.1 * A * up + 0.22 * P + 0.01 * sin(t * 0.8),
      clamp(-this.turn * 0.1, -0.2, 0.2) * (1 - P),
      clamp(this.turn * 0.42, -0.45, 0.45) * (1 - P) + 0.05 * (noise3(t * 0.6, 3) - 0.5),
    );
    b.tailL.rotation.y = -wide;
    b.tailR.rotation.y = wide;
    this.head(dt, pitch, P);
    // the last hand's breadth
    if (this.on) {
      // hang the body from the feet
      this.root.position.set(0, 0, 0);
      this.root.updateMatrixWorld(true);
      const g = this.spot('footL', GRIP, g1),
        a = this.on.at;
      this.p.set(a[0] - g[0] + cos(this.h) * 0.012, a[1] - g[1], a[2] - g[2] - sin(this.h) * 0.012);
      if (this.first) {
        this.first = false;
        this.slip.sub(this.p);
      }
      this.slip.multiplyScalar(Math.exp(-7 * dt));
      this.p.add(this.slip);
    }
    this.root.position.copy(this.p);
    this.root.updateMatrixWorld(true);
  }
  /** A hawk keeps its head level and still, and looks for mice. */
  head(dt, pitch, P) {
    const { bones: b, scan: K, t } = this,
      Z = this.sleep;
    K.next -= dt;
    if (K.next < 0) {
      K.next = this.r.range(0.9, 3.6);
      K.y = this.r.range(-0.75, 0.75);
      K.x = P > 0.5 ? this.r.range(-0.1, 0.25) : this.r.range(0.15, 0.7);
    }
    let y = K.y,
      x = K.x;
    if (this.sight) {
      const d = v1.set(this.sight.x - this.p.x, this.sight.y - this.p.y, this.sight.z - this.p.z),
        a = angleDelta(this.h, Math.atan2(d.x, d.z));
      if (Math.abs(a) < 2.2) {
        y = clamp(a, -1.4, 1.4);
        x = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.6, 0.9);
      }
    }
    spring(K.sy, lerp(y, 1.25, Z), 11, 0.75, dt);
    spring(K.sx, lerp(x * 0.6, 0.55, Z), 11, 0.75, dt);
    const lv = -pitch * 0.92 + K.sx.x;
    b.neck.rotation.set(lv * 0.42, K.sy.x * 0.35, 0);
    b.head.rotation.set(lv * 0.58, K.sy.x * 0.65, -this.lean * 0.75 * (1 - P));
    b.neck.position.set(0, 0.006 - 0.004 * Z * P, 0.05 - 0.006 * Z * P);
    this.cry = Math.max(0, this.cry - dt);
    b.bill.rotation.x = 0.42 * ss(0, 0.1, this.cry) * (0.75 + 0.25 * sin(t * 30)) + 0.02;
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = this.r.range(2.5, 8);
    const l = Math.max(Z, this.blink < 0 ? 1 : 0) * 1.12;
    b.lidL.quaternion.setFromAxisAngle(this.o.hinge[0], -l);
    b.lidR.quaternion.setFromAxisAngle(this.o.hinge[1], l);
  }
  dispose() {
    this.creature.dispose();
    this.mat.dispose();
    this.mat.depthMaterial?.dispose();
  }
}
