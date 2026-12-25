import { TAU, angleDelta, clamp, damp, lerp, rng, smoothstep } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { RINK, inside } from './shape.js';
import { crouch, curtsy, flow, landed, spin, twist } from './poses.js';
import { eight } from './eight.js';

// She who skates in the middle. By herself she draws figures as others hum. When a finger goes over the ice she follows it, and what she cuts is exactly what the
// finger has drawn. After an eight she has something to show: a jump and a spin.
//
//   star.play(name, gen)          a scene: star.free() star.led(...) star.eight(...) star.greet()
//   star.x z h                    where she is, in the frame of the plaza     star.air: how high     star.pose, t, o: for whoever draws her
const { sin, cos, atan2, hypot, min, max, PI } = Math,
  MID = RINK.mid;

/** A way over the ice, growing at its end. */
class Trail {
  constructor(n = 2400) {
    this.p = new Float32Array(n * 3);
    this.n = 0;
  }
  clear() {
    this.n = 0;
  }
  get long() {
    return this.n ? this.p[this.n * 3 - 1] : 0;
  }
  add(x, z) {
    const { p, n } = this;
    if (n * 3 + 3 > p.length) return;
    const o = n * 3,
      d = n ? hypot(x - p[o - 3], z - p[o - 2]) : 0;
    if (n && d < 0.004) return;
    p[o] = x;
    p[o + 1] = z;
    p[o + 2] = n ? p[o - 1] + d : 0;
    this.n++;
  }
  /** Through these places in a smooth curve: [x, z, x, z, ...] */
  through(list) {
    const at = (i) => clamp(i, 0, list.length / 2 - 1) * 2;
    for (let i = 0; i + 1 < list.length / 2; i++)
      for (let j = i ? 1 : 0; j <= 10; j++) {
        const t = j / 10,
          q = (o) => {
            const a = list[at(i - 1) + o],
              b = list[at(i) + o],
              c = list[at(i + 1) + o],
              d = list[at(i + 2) + o];
            return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
          };
        this.add(q(0), q(1));
      }
  }
  at(s, out) {
    const { p, n } = this;
    let a = 0,
      b = n - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (p[m * 3 + 2] <= s) a = m;
      else b = m;
    }
    const t = clamp((s - p[a * 3 + 2]) / (p[b * 3 + 2] - p[a * 3 + 2] || 1));
    out[0] = lerp(p[a * 3], p[b * 3], t);
    out[1] = lerp(p[a * 3 + 1], p[b * 3 + 1], t);
    return out;
  }
}

export class Star {
  constructor(ctx, h, ice) {
    Object.assign(this, { ctx, h: 0, ice, x: 0.2, z: MID, v: 0, lean: 0, air: 0, s: 0, t: 0, u: 0, dt: 0, bold: 0.42, open: false });
    this.place = h;
    this.h = PI / 2;
    this.trail = new Trail();
    this.r = rng('plaza:star');
    this.o = { k: 0.8, up: 0, look: 0 };
    this.pose = flow;
    this.name = '';
    this.p = [0, 0];
    this.foot = 0;
    this.play('free', this.free());
  }
  /** Resolves when it is over: true, or false if something else came between. */
  play(name, gen) {
    this.done?.(false);
    this.name = name;
    this.gen = gen;
    this.air = 0;
    return new Promise((done) => (this.done = done));
  }
  update(dt) {
    this.dt = dt;
    this.t += dt;
    if (this.gen.next().done) {
      const { done } = this;
      this.done = null;
      done?.(true);
      this.play('free', this.free());
      this.done = null;
    }
  }
  /** On by ds along the trail, with a line behind the blade. */
  move(ds) {
    const { trail, p, dt } = this,
      x = this.x,
      z = this.z;
    this.s = min(trail.long, this.s + ds);
    trail.at(this.s, p);
    this.x = p[0];
    this.z = p[1];
    if (this.bold) this.ice.line(x, z, this.x, this.z, this.bold);
    trail.at(min(trail.long, this.s + 0.035), p);
    const dx = p[0] - x,
      dz = p[1] - z;
    if (hypot(dx, dz) > 0.006) {
      const want = atan2(dx, dz) + (this.back ? PI : 0),
        turn = angleDelta(this.h, want),
        step = turn * (1 - Math.exp(-dt * 11));
      this.h += step;
      this.lean = damp(this.lean, clamp((-step / max(dt, 1e-3)) * this.v * 0.11, -0.3, 0.3), 5, dt);
    }
  }
  /** Along the trail to its end. While it is open somebody is still drawing it. */
  *follow(speed) {
    const { trail } = this;
    for (;;) {
      const left = trail.long - this.s;
      if (left < 0.006 && !this.open) break;
      const want = this.open ? min(speed, left * 7) : min(speed, 0.14 + left * 3.4);
      this.v += clamp(want - this.v, -5 * this.dt, 2.6 * this.dt);
      this.move(this.v * this.dt);
      this.foot += this.dt * (0.35 + this.v * 0.75);
      this.o.k = clamp(0.25 + this.v * 1.1, 0.2, 1);
      this.pose = flow;
      this.u = this.foot;
      yield;
    }
  }
  /** Something with a beginning and an end. fn(u, dt) */
  *over(seconds, fn) {
    for (let a = 0; a < seconds;) {
      a = min(seconds, a + this.dt);
      fn(a / seconds, this.dt);
      yield;
    }
  }
  /** Set out from here through these places. */
  way(list, bold = this.bold) {
    this.trail.clear();
    this.s = 0;
    this.bold = bold;
    this.back = false;
    // she leaves in the direction in which she is going
    const k = min(0.12, this.v * 0.2);
    this.trail.through(
      k > 0.03 ? [this.x, this.z, this.x + sin(this.h) * k, this.z + cos(this.h) * k, ...list] : [this.x, this.z, ...list],
    );
  }
  toCamera() {
    const c = this.ctx.camera.position,
      p = this.place.world([this.x, 0, this.z]);
    return atan2(c.x - p.x, c.z - p.z) - this.place.at.h;
  }

  // ---- by herself ---------------------------------------------------------------------------------
  *free() {
    const { r } = this;
    for (;;) {
      this.bold = 0.42;
      const kind = r(),
        x = r.range(-0.22, 0.22),
        z = MID + r.range(-0.02, 0.02);
      if (kind < 0.4) {
        // figures, lying, as one learns them
        const n = 24,
          w = r.range(0.2, 0.3),
          pts = [];
        for (let i = 0; i <= n; i++) pts.push(x * 0.6 + sin((i / n) * TAU) * w, z + sin((i / n) * 2 * TAU) * 0.1);
        this.way(pts);
      } else if (kind < 0.7) {
        const q = r.range(0.08, 0.115),
          sign = r.sign(),
          pts = [];
        for (let i = 0; i <= 20; i++) pts.push(x + sin((i / 16) * TAU) * q * 1.6 * sign, z + cos((i / 16) * TAU) * q);
        this.way(pts);
      } else {
        // across, and across again, in long curves
        const s = this.x > 0 ? -1 : 1;
        this.way([s * 0.1, z - 0.1, s * 0.34, z + 0.07, s * 0.46, z + 0.01, s * 0.3, z - 0.1, 0, z + 0.05]);
      }
      yield* this.follow(r.range(0.34, 0.48));
      const then = r();
      if (then < 0.34) yield* this.spinning(1.9, 0.55);
      else if (then < 0.55) yield* this.spiral();
      else if (then < 0.8) yield* this.rest(r.range(0.8, 2.2));
    }
  }
  /** Out of the way, and over the edge: somebody else has the ice. She stays and watches until she is told something else. */
  *aside(x, z, glad) {
    this.way([x * 0.7, MID + (z - MID) * 0.7, x, z], 0.3);
    yield* this.follow(0.5);
    for (;;) {
      this.v = 0;
      this.lean = damp(this.lean, 0, 4, this.dt);
      this.h += angleDelta(this.h, atan2(-x * 0.6, MID - z)) * (1 - Math.exp(-this.dt * 3));
      this.pose = glad() ? MOVES.clap : MOVES.stand;
      this.o.k = 1;
      this.u = this.t;
      yield;
    }
  }
  *rest(seconds) {
    const at = this.toCamera();
    yield* this.over(seconds, (u, dt) => {
      this.v = damp(this.v, 0, 5, dt);
      this.lean = damp(this.lean, 0, 4, dt);
      this.h += clamp(angleDelta(this.h, at), -1, 1) * 0.6 * dt;
      this.pose = flow;
      this.o.k = max(0, 0.3 - u);
      this.o.up = damp(this.o.up, -0.45 + 0.1 * sin(this.t), 3, dt);
    });
    this.o.up = 0;
  }
  *spiral() {
    const s = this.x > 0 ? -1 : 1;
    this.way(
      [this.x + s * 0.2, MID - 0.09, this.x + s * 0.42, MID, this.x + s * 0.52, MID + 0.06].map((v, i) =>
        i % 2 ? v : clamp(v, -0.5, 0.5),
      ),
    );
    this.v = max(this.v, 0.3);
    const all = this.trail.long;
    while (this.s < all - 0.02) {
      this.v = damp(this.v, 0.24, 1, this.dt);
      this.move(this.v * this.dt);
      const q = this.s / all,
        w = smoothstep(0, 0.2, q) * smoothstep(1, 0.82, q);
      this.o.q = w;
      this.pose = arabesque;
      yield;
    }
  }
  /** Round and round on one toe: slow, fast, slow. */
  *spinning(seconds, much = 1) {
    const from = this.x,
      at = this.z;
    this.lean = 0;
    let w = 1.1;
    yield* this.over(seconds, (u, dt) => {
      const q = smoothstep(0.02, 0.62, u) * smoothstep(1, 0.86, u);
      w = damp(w, lerp(1.0, this.ctx.calm ? 1.6 : 1.4 + 2.2 * much, q) * smoothstep(1.02, 0.86, u), 6, dt);
      this.h += w * TAU * dt;
      this.x = from + 0.012 * sin(u * 17);
      this.z = at + 0.012 * cos(u * 17);
      this.v = damp(this.v, 0, 4, dt);
      this.pose = spin;
      this.u = clamp(q * (0.45 + 0.6 * much));
    });
    this.ice.line(from - 0.008, at, from + 0.008, at + 0.004, 0.7);
  }
  *bow(seconds = 1.5) {
    const h0 = this.h,
      d = angleDelta(h0, this.toCamera());
    yield* this.over(seconds, (u, dt) => {
      this.h = h0 + d * smoothstep(0, 0.32, u);
      this.v = damp(this.v, 0, 6, dt);
      this.lean = damp(this.lean, 0, 6, dt);
      this.pose = curtsy;
      this.u = smoothstep(0.18, 0.48, u) * smoothstep(1, 0.76, u);
    });
  }
  /** She comes to whoever has greeted her. */
  *greet() {
    const a = this.toCamera();
    let x = this.x,
      z = this.z;
    while (inside(x + sin(a) * 0.02, z + cos(a) * 0.02) > 0.17) {
      x += sin(a) * 0.02;
      z += cos(a) * 0.02;
    }
    if (hypot(x - this.x, z - this.z) > 0.08) {
      this.way([(x + this.x) / 2 + 0.05, (z + this.z) / 2, x, z], 0.42);
      yield* this.follow(0.95);
      if (!this.alone) this.ctx.audio.play('skate.stop', { at: this.world(), gain: 0.25 });
    }
    yield* this.bow(1.7);
  }

  // ---- after somebody's finger --------------------------------------------------------------------
  /** To where the finger has come down. From there on every point counts. */
  begin(x, z) {
    const far = hypot(x - this.x, z - this.z);
    this.trail.clear();
    this.s = 0;
    this.back = false;
    this.lead = far; // so much of the way is only how she gets there
    if (far > 0.02) for (let i = 0; i <= 8; i++) this.trail.add(lerp(this.x, x, i / 8), lerp(this.z, z, i / 8));
    this.trail.add(x, z);
    this.lead = this.trail.long;
    this.open = true;
    this.last = [x, z];
  }
  draw(x, z) {
    // a finger trembles, a skate does not
    const [a, b] = this.last;
    this.last[0] = lerp(a, x, 0.62);
    this.last[1] = lerp(b, z, 0.62);
    this.trail.add(this.last[0], this.last[1]);
  }
  /** what(): is asked when she has come to the end, and says what follows. */
  *led(what) {
    this.bold = 0;
    this.o.up = 0;
    const { trail } = this;
    for (;;) {
      const left = trail.long - this.s,
        way = this.s < this.lead;
      this.bold = way ? 0.16 : 1;
      if (left < 0.006 && !this.open) break;
      const want = way ? min(1.7, 0.5 + 4 * (this.lead - this.s)) : this.open ? min(2.1, left * 6.5) : min(2.1, 0.2 + left * 4);
      this.v += clamp(want - this.v, -9 * this.dt, 5 * this.dt);
      this.move(this.v * this.dt);
      this.foot += this.dt * (0.4 + this.v * 0.6);
      this.o.k = clamp(0.2 + this.v * 0.8, 0.15, 0.9);
      this.o.up = damp(this.o.up, 0.15, 3, this.dt);
      this.pose = flow;
      this.u = this.foot;
      yield;
    }
    this.o.up = 0;
    yield* what();
  }
  /** An eight all by herself, for somebody who has only come to watch. */
  *own(r, then) {
    const line = eight(0, MID, r);
    this.way([0, MID - 0.02], 0.2);
    yield* this.follow(1.0);
    this.trail.clear();
    this.s = 0;
    for (let i = 0; i < line.length; i += 2) this.trail.add(line[i], line[i + 1]);
    this.bold = 1;
    yield* this.follow(0.66);
    yield* then();
  }
  /** The jump, the spin, the bow. done(): at the moment of the landing, 5.4 s before the end. */
  *finale(done) {
    const { ctx } = this,
      s = this.x > 0.25 ? -1 : 1, // from the side that has more room before it
      turns = ctx.calm ? 1.5 : 2.5;
    const f = this.z > MID ? 1 : -1;
    this.way([s * -0.2, MID + f * 0.2, s * -0.46, MID + f * 0.15, s * -0.56, MID + f * 0.03, s * -0.46, MID - 0.02, s * -0.34, MID], 0.5);
    yield* this.follow(1.05);
    this.v = max(this.v, 0.62);
    const go = (dt, v) => {
      const x = this.x;
      this.x = clamp(this.x + s * v * dt, -0.58, 0.58);
      return x;
    };
    this.h = s * (PI / 2);
    yield* this.over(0.36, (u, dt) => {
      const x = go(dt, 0.55);
      this.ice.line(x, this.z, this.x, this.z, 0.6);
      this.lean = damp(this.lean, 0, 9, dt);
      this.pose = crouch;
      this.u = u < 0.7 ? smoothstep(0, 0.7, u) : 1 - 0.5 * smoothstep(0.7, 1, u);
    });
    const h0 = this.h;
    ctx.audio.play('whoosh', { at: this.world(), gain: 0.12, rate: 1.7 });
    yield* this.over(0.66, (u, dt) => {
      go(dt, 0.46);
      this.air = 0.19 * 4 * u * (1 - u);
      this.h = h0 + s * TAU * turns * (u + 0.09 * sin(u * TAU) * -1);
      this.pose = twist;
      this.u = u;
    });
    this.air = 0;
    this.h = h0 + s * TAU * turns;
    const at = this.world();
    ctx.audio.play('skate.stop', { at, gain: 0.5, caption: 'She lands on one blade' });
    ctx.vapour.puff({ at, count: 7, size: 0.028, spread: 0.12, color: 'snow', seconds: 0.8, opacity: 0.55 });
    done?.();
    // backward out of it, in a curve
    let v = 0.46,
      out = 0;
    yield* this.over(1.0, (u, dt) => {
      const x = this.x,
        z = this.z;
      v = damp(v, 0.08, 1.7, dt);
      out += dt * 1.1;
      this.x = clamp(x + s * cos(out) * v * dt, -0.6, 0.6);
      this.z = clamp(z + sin(out) * v * dt, MID - 0.3, MID + 0.3);
      this.ice.line(x, z, this.x, this.z, 0.85);
      this.h = h0 + s * TAU * turns - s * out * 0.8;
      this.pose = landed;
      this.u = u;
    });
    yield* this.spinning(2.9, 1);
    yield* this.bow(1.55);
  }
  world() {
    return this.place.world([this.x, RINK.y + this.air, this.z]).toArray();
  }
}
/** One leg behind and level, arms like wings. o.q: how far she is in it */
function arabesque(b, t, o) {
  const q = o?.q ?? 1;
  if (q > 0.98) return void MOVES.glide(b, t);
  flow(b, 0, { k: 0 });
  b.chest.rx = lerp(0.1, 0.9, q);
  b.head.rx = lerp(-0.12, -0.8, q);
  b.legR.rx = lerp(-0.16, 1.35, q);
  b.shinR.rx = lerp(0.26, 0.05, q);
  b.armL.rz = lerp(1.18, 1.5, q);
  b.armR.rz = -lerp(1.18, 1.5, q);
}
