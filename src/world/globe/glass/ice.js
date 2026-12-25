import { Vector3 } from 'three';
import { R, VIEW } from '../../../core/layout.js';
import { clamp, smoothstep, TAU, rng } from '../../../core/random.js';
import { FrostMap, GROWN, FROST_HALF } from './frost.js';

// When the frost comes and goes: the opening pane that grows while the world is built, the thaw, and frost that somebody calls for (creep).
//   uFrost  x ice left 1..0   y growing time   z the dawn behind it   w progress of the world        uCreep  xyz from where, w how far
export class Ice {
  constructor(ctx, uniforms, wet) {
    this.ctx = ctx;
    this.wet = wet;
    this.map = new FrostMap(ctx.renderer);
    this.u = uniforms.uFrost.value;
    this.c = uniforms.uCreep.value;
    uniforms.tFrost = this.map.texture;
    uniforms.uFrostFrame = this.map.frame;
    this.left = 0;
    this.t = 0;
    this.job = null;
    this.creepTo = 0;
    this.creepNow = 0;
    this.from = new Vector3(0, 0, 1);
    this.idle = 0;
    this.progress = 0;
    this.byHand = false;
    this.asked = null;
    ctx.bus.on('progress', (p) => {
      this.progress = p;
    });
  }
  #grow() {
    if (this.map.rows || this.map.job) return;
    this.map.look(VIEW.azimuth, 0.1);
    this.map.start(this.ctx.clock.daily('frost'), this.ctx.quality.tier === 'low' ? 1024 : 2048);
  }
  /** What callers see and set: 1 the whole pane, 0 clear glass, between them a pane that has melted so far. Raised from clear glass by hand, it grows in from the rim. */
  get amount() {
    return this.byHand ? this.t : this.left;
  }
  set(v) {
    v = clamp(v);
    const was = this.amount,
      still = this.ctx.flags.still;
    this.job = this.asked = null;
    this.c.w = this.creepNow = this.creepTo = 0;
    if (v <= 0) {
      this.left = 0;
      this.byHand = false;
      this.#clear();
      return;
    }
    this.#grow();
    if (v >= 1) {
      if (was <= 0) this.t = still ? 1 : 0.06;
      this.left = 1;
      this.byHand &&= this.t < 1;
      if (this.byHand) this.t = 1;
      return;
    }
    if (!still && (was <= 0 || this.byHand) && v >= was) {
      this.byHand = true;
      this.left = 1;
      this.t = v;
      return;
    }
    this.byHand = false;
    this.t = 1;
    this.left = v;
    // a still picture of the thaw: let it really happen, unseen
    if (still) {
      this.left = 1;
      this.map.step(Infinity, GROWN);
      this.#thaw(3.2);
      while (this.job && this.left > v) this.#melt(1 / 30, v);
      this.job = null;
    }
  }
  /** Clear windows open, join, and leave the last ferns at the rim. Resolves when the glass is clear. */
  melt(seconds = 3) {
    if (this.left <= 0) return Promise.resolve();
    if (this.byHand) {
      this.byHand = false;
    }
    return new Promise((done) => {
      this.asked = { seconds, done };
    });
  }
  /** Frost creeps in from the side of the glass nearest to a world point. amount 0..1; it follows gently and withdraws with it. */
  creep(amount, { from = [0, 0, 8] } = {}) {
    this.creepTo = clamp(amount);
    if (this.left > 0 || (amount <= 0 && this.creepNow <= 0)) return;
    const { camera, view } = this.ctx;
    if (this.creepNow <= 0.001) {
      // Seen from outside it comes in over the edge nearest to `from`; the map then faces the camera, so that the great plumes, which start at its rim, start there too.
      // Seen from inside it spreads on the wall around the place itself.
      const f = this.from.fromArray(from).normalize(),
        c = camera.position.clone(),
        d = c.length();
      c.normalize();
      let look = f;
      if (!view.inside) {
        const a = Math.acos(Math.min(1, R / d)) * 1.02;
        f.addScaledVector(c, -f.dot(c));
        if (f.lengthSq() < 0.01) f.set(-c.z, 0.5, c.x);
        f.normalize().multiplyScalar(Math.sin(a)).addScaledVector(c, Math.cos(a));
        look = c;
      }
      if (!this.map.rows && !this.map.job) {
        this.#grow();
        this.map.look(Math.atan2(look.x, look.z), clamp(Math.asin(clamp(look.y, -1, 1)), -0.6, 1.1));
        this.t = 1;
      }
    }
  }
  #thaw(seconds) {
    const { map, wet, ctx } = this,
      r = ctx.flags.still ? rng('thaw') : ctx.clock.daily('thaw'),
      z = new Vector3(),
      m = map.frame.value.elements;
    z.set(m[2], m[5], m[8]);
    wet.open(z, { melting: true });
    const beads = [],
      X = new Vector3(m[0], m[3], m[6]),
      Y = new Vector3(m[1], m[4], m[7]);
    const place = (x, y) => {
      const d2 = x * x + y * y,
        k = Math.sqrt(Math.max(0, 2 - d2));
      return z
        .clone()
        .multiplyScalar(1 - d2)
        .addScaledVector(X, x * k)
        .addScaledVector(Y, y * k)
        .normalize();
    };
    for (let i = 0; i < 250; i++) {
      const a = r() * TAU,
        d = Math.sqrt(r()) * 0.97,
        x = Math.cos(a) * d,
        y = Math.sin(a) * d,
        s = 0.045 + 0.16 * r() ** 2.6;
      beads.push({ n: place(x, y), at: map.meltAt(x, y) + 0.05 + 0.05 * r(), r: s, run: false, life: 0.9 + s * 9 + r() });
    }
    for (let i = 0; i < 13; i++) {
      const x = ((i + r.range(0.15, 0.85)) / 13) * 1.5 - 0.75,
        y = r.range(-0.15, 0.62) * Math.sqrt(1 - x * x);
      beads.push({ n: place(x, y), at: Math.min(0.72, map.meltAt(x, y) + 0.07), r: r.range(0.13, 0.24), run: true, life: 5 });
    }
    beads.sort((p, q) => p.at - q.at);
    this.job = { t: 0, seconds, beads, next: 0, done: null };
  }
  #melt(dt, stop = 0) {
    const j = this.job;
    j.t += dt / j.seconds;
    const t = clamp(j.t);
    this.left = Math.max(stop, 1 - (0.06 * t + 0.94 * (t * t * (3 - 2 * t))));
    const front = (1 - this.left) * 1.24;
    while (j.next < j.beads.length && j.beads[j.next].at < front) {
      const b = j.beads[j.next++];
      this.wet.drop(b.n, b.r, b);
    }
    if (stop) this.wet.update(dt, { fade: 0 });
    if (t >= 1) {
      this.left = 0;
      this.#clear();
      const { done } = j;
      this.job = null;
      done?.();
    }
  }
  #clear() {
    if (this.creepNow <= 0) this.map.release();
  }
  /** dt in real seconds. */
  update(dt) {
    const { map, u, c, ctx } = this;
    u.w += (this.progress - u.w) * Math.min(1, dt * 2);
    if (this.left > 0) {
      // the light is there before the ice
      if (!map.step(ctx.flags.still ? Infinity : 6, this.t * GROWN)) {
        u.x = this.byHand ? 0 : 1;
        u.y = 0;
        u.z = this.byHand ? 0 : 1;
        return;
      }
      if (this.byHand) {
        u.x = 1;
        u.y = this.t * GROWN;
        u.z = smoothstep(0.25, 0.95, this.t);
        return;
      }
      if (this.t < 1) this.t = Math.min(1, this.t + dt / (this.asked ? 0.9 : 1.9));
      else if (this.asked && map.ready) {
        this.#thaw(this.asked.seconds);
        this.job.done = this.asked.done;
        this.asked = null;
      }
      if (this.job) this.#melt(dt);
      u.x = this.left;
      u.y = this.t * GROWN;
      u.z = smoothstep(0.42, 0.93, this.left);
      return;
    }
    u.x = 0;
    this.creepNow += (this.creepTo - this.creepNow) * (1 - Math.exp(-dt * 1.1));
    if (this.creepTo === 0 && this.creepNow < 0.01) this.creepNow = 0;
    if (this.creepNow > 0) {
      this.idle = 0;
      if (map.step(4, GROWN)) {
        u.x = 1;
        u.z = 0;
        c.set(this.from.x, this.from.y, this.from.z, this.creepNow);
      }
    } else {
      c.w = 0;
      if (map.rt && (this.idle += dt) > 3) map.release();
    }
  }
  /** The graphics context came back empty: paint the same needles again. */
  restore() {
    this.map.restore();
  }
  dispose() {
    this.map.dispose();
  }
}
export { FROST_HALF };
