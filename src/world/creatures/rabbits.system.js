import { makeRig } from '../../core/rig.js';
import { extend } from '../../core/services.js';
import { ANCHORS, DOME, POPLARS, RING, SPRUCES, TRAILS } from '../../core/layout.js';
import { TAU, angleDelta, clamp, damp, makeRng, smoothstep as ss } from '../../core/random.js';
import { wayField } from '../land/heightfield.js';
import { groveOf } from '../nature/lib/grove.js';
import { HARE_BONES, HARE_NOSE, buildHare, dropHare } from './beasts/hare.js';
import { Drifts } from './beasts/hare-drift.js';
import { HareBody, binky, flick, nibble, shiver, stretch, thump, wash } from './beasts/hare-moves.js';
import { Paths } from './lib/path.js';
import { Task, done, play } from './lib/task.js';

// The jackrabbits. Most of the time they are drifts: one sits down, shuts her eyes, and the snow does the rest. A shake gets them all up; they run in zigzags, every
// one to somewhere else, and then hold still, because whoever holds still is not there. One or two are always about, washing an ear or thinking.
//   ctx.rabbits.list [{ id, name, at, mood, look(point, seconds), hop() }]   find(id)   wakeAll()
//   mood: 'drift' (under the snow) 'peek' (caught at it) 'up' 'run' 'freeze' 'settle'
// The secret "snow with ears": come close to a drift and keep still. After two seconds it opens an eye.
const { sin, cos, atan2, hypot, abs, floor } = Math;
const HARES = [
  ['flurry', 'Flurry', 0.84],
  ['windrow', 'Windrow', 0.92],
  ['powder', 'Powder', 0.8],
  ['slush', 'Slush', 0.88],
  ['sleet', 'Sleet', 0.8],
  ['squall', 'Squall', 0.86],
  ['thaw', 'Thaw', 0.83],
  ['crumb', 'Crumb', 0.66], // the smallest
];
/** Open snow where a drift would not surprise anybody: not on the plaza, and not where the ski jumpers come to a stop. They choose among these every day anew. */
const FRONT = [
    [-0.95, 8.55],
    [0.42, 8.68],
    [0.85, 8.56],
    [1.98, 8.6],
    [2.46, 8.4],
    [3.2, 8.14],
  ],
  WIDE = [
    [5.45, 1.75],
    [7.85, 2.2],
    [4.75, 2.75],
    [-3.95, 7.15],
    [-3.45, 7.4],
    [-2.35, 5.72],
    [-5.0, -3.6],
    [5.85, -1.35],
  ];
const FULL = 0.965, //  snowed in
  LIES = 2.6, //        from here on she lies in her drift herself; farther off the drift has a face of its own
  STILL = 2, //         seconds of patience
  LEANS = { grass: 0.9, osier: 1, rose: 1.35 }; // how far low growth hangs over the place where it stands

class Hare {
  constructor(flock, [id, name, size], i, rig) {
    this.flock = flock;
    this.ctx = flock.ctx;
    this.id = id;
    this.name = name;
    this.i = i;
    this.r = makeRng(`hare-mind-${id}`);
    this.b = new HareBody(flock.ctx, rig, { name: id, scale: size, print: flock.print });
    this.mood = 'drift';
    this.hump = this.humpTo = 1;
    this.pace = 1;
    this.snow = 0.5;
    this.owner = 0;
    this.next = 3 + this.r() * 5;
    this.since = 0;
    this.taps = 0;
    this.lies = false;
    this.fled = 0;
    const h = this;
    this.touch = flock.ctx.touch.add({
      id: `hare-${id}`,
      at: [0, -9, 0],
      r: 0.17 * size,
      order: 64 + i,
      get hidden() {
        return h.under;
      },
      get name() {
        return h.under ? 'A small drift of snow' : `${name}, a jackrabbit`;
      },
      get meaning() {
        return h.under
          ? 'Snow, most likely. Keep still for a moment.'
          : 'People say white rabbit. She is a hare, and in summer she is brown.';
      },
      focus: () => ({ dist: 0.72, az: h.view(0.72).az, el: 0.17 }),
      act: () => h.tapped(),
    });
  }
  get at() {
    return this.b.at;
  }
  /** From which side one sees her face with the least grass and no tree before it, and without a glass wall behind one's back: { az, grass }. */
  view(dist) {
    const { x, z, h } = this.b,
      low = [...SPRUCES.map((t) => [t.x, t.z, 0.1 + 0.4 * Math.sqrt(t.s)]), ...POPLARS.map((t) => [t.x, t.z, 0.34])];
    for (const { id, centre, radius } of groveOf(this.ctx).items) {
      const lean = LEANS[id.split(':')[0]];
      if (lean) low.push([centre.x, centre.z, radius * lean]);
    }
    let best = null;
    for (const turn of [0.6, -0.6, 0.3, -0.3, 1, -1]) {
      const az = h + turn;
      let grass = abs(abs(turn) - 0.6) * 0.1 + 4 * Math.max(0, hypot(x + sin(az) * dist, z + cos(az) * dist) - 8.95);
      for (let i = 0; i < 7; i++) {
        const u = x + (sin(az) * dist * i) / 6,
          v = z + (cos(az) * dist * i) / 6;
        for (const [p, q, r] of low) grass += Math.max(0, r - hypot(p - u, q - v));
      }
      if (!best || grass < best.grass) best = { az, grass };
    }
    return best;
  }
  get under() {
    return this.mood === 'drift';
  }
  get still() {
    return this.mood === 'drift' || this.mood === 'freeze' || this.mood === 'settle';
  }
  claim(mood) {
    if (mood) this.mood = mood;
    this.since = 0;
    return ++this.owner;
  }
  rest(s) {
    return this.flock.rest(s);
  }

  // ---- lying down and getting up --------------------------------------------------------------------
  /** Under the snow, at once. */
  bury() {
    const { b } = this;
    this.claim('drift');
    b.stop();
    b.acts.length = 0;
    b.low = b.lowTo = 1;
    b.tall = b.tallTo = 0;
    b.shut = b.shutTo = 1;
    b.prick = b.prickTo = b.peer = b.peerTo = 0;
    b.target = null;
    this.hump = this.humpTo = 1;
    this.snow = 0.85;
  }
  /** She sits down where she is, and the snow comes over her. */
  settle(seconds = 26) {
    const { b } = this,
      me = this.claim('settle'),
      self = this;
    b.target = null;
    b.tallTo = 0;
    return play(function* () {
      b.lowTo = 0.75;
      b.prickTo = 0;
      yield self.rest(2.2);
      if (me !== self.owner) return false;
      b.lowTo = 1;
      b.shutTo = 1;
      yield self.rest(1.6);
      if (me !== self.owner) return false;
      self.pace = 1 / seconds;
      self.humpTo = 1;
      while (self.hump < FULL) {
        yield self.rest(0.5);
        if (me !== self.owner) return false;
      }
      self.mood = 'drift';
      return true;
    });
  }
  /** Out of the drift. hard: 0 it slides off her .. 1 it bursts */
  rise(hard = 0.4) {
    const { b, ctx } = this,
      deep = this.hump;
    b.lowTo = b.shutTo = b.peerTo = 0;
    b.prickTo = 1;
    this.humpTo = 0;
    this.pace = 2.2 + hard * 7;
    if (deep > 0.3) {
      const at = [b.x, b.y + 0.05, b.z];
      if (b.near < 9) {
        if (hard > 0.3) ctx.snow.burst({ at, power: (0.12 + 0.3 * hard) * deep, radius: 0.11 });
        ctx.vapour.puff({ at: [b.x, b.y + 0.07, b.z], count: 4 + floor(hard * 5), size: 0.035, spread: 0.1, seconds: 1.1, opacity: 0.5 });
      }
      if (b.near < 5) ctx.audio.play('step.snow', { at: b.at, gain: 0.3 + 0.3 * hard, rate: 1.25 });
      this.snow = 0.8;
    }
  }

  // ---- legs --------------------------------------------------------------------------------------------
  /** A zigzag: from here, some legs, roughly that way. */
  zigzag(legs, way) {
    const { b, r, flock } = this,
      P = [];
    let [x, z] = [b.x, b.z],
      s = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < legs; i++) {
      let to = null;
      for (let k = 0; k < 30 && !to; k++) {
        // first that way, then more or less that way, and in the end anywhere
        const wide = k > 5 ? r.range(-1, 1) * Math.min(3.1, (k - 5) * 0.3) : 0,
          a = way + s * r.range(0.5, 1.05) + wide,
          d = r.range(1.1, 2.1) * (k > 18 ? 0.38 : k > 9 ? 0.6 : 1),
          q = [x + sin(a) * d, z + cos(a) * d];
        if (!flock.paths.free(...q) || !flock.paths.clear(x, z, ...q) || flock.byEye(...q)) continue;
        if (i === legs - 1 && !flock.room(this, ...q)) continue;
        to = q;
        if (abs(wide) > 0.6) way = atan2(q[0] - x, q[1] - z) - s * 0.6;
      }
      if (!to) break;
      P.push(to);
      [x, z] = to;
      s = -s;
    }
    return P;
  }
  /** Away, in zigzags, and then she is not there. */
  run({ legs = 3 + floor(this.r() * 3), way = this.r() * TAU, wait = 0, hard = 1 } = {}) {
    const { b, ctx, r } = this,
      me = this.claim('run'),
      self = this;
    return play(function* () {
      if (wait) yield self.rest(wait);
      if (me !== self.owner) return false;
      self.rise(hard);
      b.acts.length = 0;
      b.target = null;
      b.calm = 2.4;
      yield self.rest(0.09);
      const P = self.zigzag(ctx.calm ? 1 : legs, way);
      if (!P.length) yield binky(b, () => self.landed());
      else {
        const pace = ctx.calm
          ? { long: 0.24, high: 0.05, time: 0.36 }
          : { long: r.range(0.38, 0.46), high: 0.075, time: r.range(0.235, 0.27) };
        yield b.leap(P, pace);
      }
      if (me !== self.owner) return false;
      return self.freeze();
    });
  }
  /** Whoever holds still is not there. */
  freeze(seconds = this.r.range(4, 9)) {
    const { b } = this,
      me = this.claim('freeze'),
      self = this;
    b.calm = 2.4;
    b.lowTo = 0.8;
    b.prickTo = b.peerTo = 0;
    b.shutTo = 0;
    b.target = null;
    return play(function* () {
      yield self.rest(seconds);
      if (me !== self.owner) return false;
      self.up();
      return true;
    });
  }
  /** Sits, and has all the time in the world. */
  up() {
    const { b, r } = this;
    this.claim('up');
    b.calm = 1;
    b.lowTo = 0;
    b.prickTo = 1;
    b.shutTo = 0;
    this.next = r.range(0.8, 2.5);
    this.until = r.range(35, 90);
  }
  hop() {
    const { b, flock, r } = this;
    if (b.moving || this.mood === 'run') return done(false);
    const wake = this.hump > 0.3;
    if (wake) this.rise(0.5);
    if (this.mood !== 'up') this.up();
    for (let k = 0; k < 14; k++) {
      const a = b.h + r.range(-1.5, 1.5) * (0.4 + k * 0.12),
        d = r.range(0.14, 0.42),
        q = [b.x + sin(a) * d, b.z + cos(a) * d];
      if (!flock.paths.free(...q) || flock.byEye(...q) || !flock.room(this, ...q, 0.24)) continue;
      if (flock.trodden(...q) && k < 9) continue;
      return b.hop(...q);
    }
    return done(false);
  }
  /** Turns her head, or all of herself. */
  look(p, seconds = 3) {
    const { b } = this,
      x = p.x ?? p[0],
      z = p.z ?? p[2] ?? p[1],
      e = angleDelta(b.h, atan2(x - b.x, z - b.z)),
      me = this.owner;
    if (this.under) this.peek(false, seconds);
    b.target = p.x === undefined ? { x, y: p.length > 2 ? p[1] : b.y + 0.2, z } : p;
    if (this.mood === 'up' && abs(e) > 1.3 && !b.moving) b.turn(b.h + e * 0.75);
    this.rest(seconds).then(() => me === this.owner && this.mood !== 'peek' && (b.target = null));
  }

  // ---- the secret ----------------------------------------------------------------------------------------
  /** An eye opens. Then the ears come up, first one and then the other. */
  peek(found = true, stay = 0) {
    const { b, ctx } = this,
      me = this.claim('peek'),
      self = this,
      c = ctx.camera.position,
      side = angleDelta(b.h, atan2(c.x - b.x, c.z - b.z)) > 0 ? 'lidL' : 'lidR',
      ear = side === 'lidL' ? 'earR' : 'earL';
    this.met = false;
    return play(function* () {
      // one eye
      b.target = c;
      b.do('eye', 1.5, (u, A) => (A[side] -= 1.05 * ss(0, 0.16, u)));
      yield self.rest(1.25);
      if (me !== self.owner) return false;
      b.shutTo = 0;
      b.shut = 0.3;
      // the ears
      self.pop(0.5);
      b.prickTo = 1;
      b.do('ear', 0.9, (u, A) => (A[ear] -= 0.95 * b.prick * (1 - ss(0.35, 0.8, u))));
      yield self.rest(0.55);
      if (me !== self.owner) return false;
      self.pop(1);
      b.peerTo = 1;
      self.humpTo = 0.94;
      self.pace = 0.2;
      b.target = c;
      self.met = true;
      if (found) ctx.discover('snow-with-ears', { at: [b.x, b.y + 0.1, b.z] });
      yield self.rest(1.4);
      if (me !== self.owner) return false;
      b.do('tilt', 2.6, (u, A) => (A.hr += 0.22 * ss(0, 0.2, u) * (1 - ss(0.75, 1, u))));
      yield self.rest(stay || 2.4);
      if (me !== self.owner) return false;
      // nothing to see here
      for (let i = 0; i < 40; i++) {
        if (stay || ctx.rig.idle < 0.4 || b.near > 2.6) break;
        yield self.rest(0.5);
        if (me !== self.owner) return false;
      }
      self.vanish();
      return true;
    });
  }
  pop(k) {
    const { b, ctx } = this,
      at = b.spot('head', [0, 0.17, 0.03], []);
    ctx.vapour.puff({ at: [at[0], at[1] + 0.01, at[2]], count: 3 + floor(k * 3), size: 0.014, spread: 0.045, seconds: 0.9, opacity: 0.6 });
    if (b.near < 4) ctx.audio.play('step.snow', { at: b.at, gain: 0.16 + 0.1 * k, rate: 1.9 });
  }
  /** Ears down, eyes shut: a drift. It has always been one. */
  vanish() {
    const { b } = this;
    this.claim('drift');
    b.calm = 2.2;
    b.target = null;
    b.prickTo = b.peerTo = 0;
    b.lowTo = 1;
    b.shutTo = 1;
    this.humpTo = 1;
    this.pace = 0.5;
    this.tired = 5;
  }

  tapped() {
    const { b, ctx, r } = this;
    if (this.mood === 'run' || b.busy('binky')) return;
    const c = ctx.camera.position,
      away = atan2(b.x - c.x, b.z - c.z);
    if (this.hump > 0.3) {
      this.taps = 0;
      this.run({ legs: 2, way: away + r.range(-0.7, 0.7), hard: 0.8 }).then((ok) => ok && this.look(ctx.camera.position, 4));
      return;
    }
    const n = this.taps++ % 4,
      me = this.mood === 'up' ? this.owner : (this.up(), this.owner);
    this.next = 3;
    b.acts.length = 0;
    if (n === 0) binky(b, () => this.landed()).then(() => me === this.owner && this.look(ctx.camera.position, 3));
    else if (n === 1) this.alarm();
    else if (n === 2) {
      b.target = null;
      wash(b, 3.6);
    } else this.run({ way: away, hard: 0 });
  }
  landed() {
    const { b, ctx } = this;
    ctx.snow.stamp({ x: b.x, z: b.z, r: 0.05, depth: 0.6 });
    if (b.near < 6) ctx.audio.play('step.snow', { at: b.at, gain: 0.45, rate: 1.1 });
    ctx.vapour.puff({ at: [b.x, b.y + 0.01, b.z], count: 4, size: 0.02, spread: 0.08, seconds: 0.8, opacity: 0.5 });
  }
  /** Two blows on the ground, and everybody near by pricks up her ears. */
  alarm() {
    const { b, ctx, flock } = this,
      s = this.b.scale,
      foot = () => {
        const x = b.x + cos(b.h) * 0.03 * s,
          z = b.z - sin(b.h) * 0.03 * s;
        ctx.audio.play('rabbit.thump', { at: b.at, gain: 0.8, caption: 'A hind foot on the snow, twice' });
        ctx.vapour.puff({ at: [x, b.y + 0.008, z], count: 2, size: 0.012, spread: 0.04, seconds: 0.6, opacity: 0.5 });
        for (const o of flock.hares)
          if (o !== this && o.mood === 'up' && hypot(o.b.x - b.x, o.b.z - b.z) < 4) {
            o.b.heard = { x: b.x, z: b.z, t: 2 };
            o.b.acts.length = 0;
            o.next = 2.5;
          }
      };
    return thump(b, foot);
  }

  // ---- every frame -----------------------------------------------------------------------------------------
  /** What there is to do when there is nothing to do. */
  wait() {
    const { b, ctx, r, flock } = this,
      n = r(),
      near = b.near < 2.2;
    this.next = r.range(1.6, 5);
    if (b.tallTo) {
      b.tallTo = 0;
      b.target = null;
      this.next = 1.2;
    } else if (this.until < 0 && !near && flock.about > flock.want()) this.settle();
    else if (n < 0.2) wash(b, r.range(2.8, 4.6));
    else if (n < 0.38) nibble(b, r.range(2.4, 5));
    else if (n < 0.64)
      this.hop().then((ok) => {
        if (ok && r() < 0.5) this.next = Math.min(this.next, 0.35);
      });
    else if (n < 0.74) {
      b.tallTo = 1;
      b.target = near ? ctx.camera.position : { x: b.x + r.range(-3, 3), y: b.y + 0.3, z: b.z + r.range(-3, 3) };
      this.next = r.range(2.4, 4.5);
    } else if (n < 0.81) stretch(b);
    else if (n < 0.86) this.alarm();
    else if (n < 0.9) shiver(b);
    else if (n < 0.93) binky(b, () => this.landed());
    else if (near) this.look(ctx.camera.position, r.range(2, 4));
    else b.target = { x: b.x + r.range(-3, 3), y: b.y + 0.1, z: b.z + r.range(-3, 3) };
  }
  update(dt, night) {
    const { b, ctx } = this,
      c = ctx.camera.position;
    this.since += dt;
    this.hump += clamp(this.humpTo - this.hump, -this.pace * dt, this.pace * dt);
    b.near = hypot(b.x - c.x, b.y + 0.1 - c.y, b.z - c.z);
    // in a drift she is only there for those who come near
    this.lies = b.near < LIES * (this.lies ? 1.06 : 1);
    const shown = this.hump < FULL || this.lies || !this.under;
    if (shown !== b.root.visible) b.root.visible = shown;
    if (this.mood === 'up') {
      this.until -= dt;
      if (!b.moving && !b.busy() && !ctx.ceremony.busy && (this.next -= dt) < 0) this.wait();
    } else if (this.under) {
      if (this.tired > 0) this.tired -= dt;
      if (this.lies && b.near < 1.7 && ctx.rig.idle >= STILL && !(this.tired > 0) && ctx.rig.plain([b.x, b.y + 0.07, b.z], 0.07))
        this.peek();
      else if (this.lies && (this.next -= dt) < 0) {
        this.next = this.r.range(5, 14);
        flick(b, this.r() < 0.5 ? 'earL' : 'earR'); // sometimes the snow twitches
      }
    }
    const buried = ss(0.2, 1, this.hump);
    this.snow = damp(this.snow, this.under ? 0.85 : 0.1 + 0.12 * night + 0.6 * buried, b.busy('shiver') ? 5 : 0.35, dt);
    b.looks.a.set(this.snow, 0, 0, ss(0.3, 0.9, night) * 0.8);
    b.update(dt, ctx.camera);
    if (shown) b.creature.finish();
    const { touch } = this;
    touch.at[0] = b.x;
    touch.at[1] = b.at[1] + 0.085 * b.scale;
    touch.at[2] = b.z;
  }
}

class Flock {
  constructor(ctx, rig) {
    this.ctx = ctx;
    this.r = makeRng('hares');
    this.timers = [];
    this.paths = new Paths(ctx);
    this.paths.extra.push([DOME.x, DOME.z, RING.r + RING.half + 0.08]); // the race is run without them
    this.paths.extra.push([ANCHORS.plaza88.x, ANCHORS.plaza88.z, 1.35]); // and no drift lies on bricks, or in the kerb of the rink
    this.hares = HARES.map((h, i) => new Hare(this, h, i, rig));
    this.drifts = new Drifts(ctx, HARES.length);
    this.check = 9;
  }
  rest(s) {
    const t = new Task();
    this.timers.push([s, t]);
    return t;
  }
  print = (b, hind, leg) => {
    // the track of a hare: two small prints in a line, and in front of them two long ones side by side
    const { ctx } = this,
      h = leg.h,
      s = sin(h),
      c = cos(h),
      k = b.scale;
    if (hind)
      for (const q of [1, -1])
        ctx.snow.stamp({
          x: b.x + c * 0.03 * q * k + s * 0.02,
          z: b.z - s * 0.03 * q * k + c * 0.02,
          r: 0.021 * k,
          depth: 0.8,
          h,
          shape: 'round',
          side: q,
        });
    else
      for (const q of [0, 1])
        ctx.snow.stamp({ x: b.x + s * (0.05 + 0.045 * q), z: b.z + c * (0.05 + 0.045 * q), r: 0.012 * k, depth: 0.7, h, shape: 'round' });
    if (b.near < 4 && hind) ctx.audio.play('step.snow', { at: b.at, gain: 0.28, rate: 1.5 });
    if (b.near < 7 && hind && leg.d > 0.3)
      ctx.vapour.puff({ at: [b.x, b.y + 0.012, b.z], count: 2, size: 0.016, spread: 0.05, seconds: 0.7, opacity: 0.45 });
  };
  trodden(x, z) {
    if (wayField(x, z).d < 0.62) return true;
    for (const { w, pts } of TRAILS)
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i],
          vx = pts[i + 1][0] - ax,
          vz = pts[i + 1][1] - az,
          t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz));
        if (hypot(x - ax - vx * t, z - az - vz * t) < w + 0.08) return true;
      }
    return false;
  }
  /** Room for one more: not on a path, not on top of another, and not on the tail of the coyote. */
  room(me, x, z, r = 0.42) {
    const { visible, at } = this.ctx.coyote;
    if (visible && at && hypot(at[0] - x, at[2] - z) < 0.44) return false;
    return !this.trodden(x, z) && !this.hares.some((o) => o !== me && hypot(o.b.x - x, o.b.z - z) < r);
  }
  /** Too near to whoever is looking. */
  byEye(x, z) {
    const c = this.ctx.camera.position;
    return c.y < -2 && hypot(c.x - x, c.z - z) < 0.55;
  }
  get about() {
    let n = 0;
    for (const h of this.hares) if (h.mood !== 'drift' && h.mood !== 'settle') n++;
    return n;
  }
  /** How many are up: hares like the evening and the early morning best. */
  want() {
    const h = this.ctx.clock.hours();
    return (h >= 16 && h < 19) || (h >= 6 && h < 9) ? 3 : 2;
  }
  open() {
    const { hares, ctx } = this,
      r = ctx.clock.daily('rabbits'),
      pick = (list, n) => {
        const L = list.slice(),
          out = [];
        while (L.length && out.length < n) {
          const [x, z] = L.splice(floor(r() * L.length), 1)[0],
            p = this.paths.nearest(x + (r() - 0.5) * 0.16, z + (r() - 0.5) * 0.12, 0.45);
          if (p && !this.trodden(...p) && !out.some((q) => hypot(q[0] - p[0], q[1] - p[1]) < 0.42)) out.push(p);
        }
        return out;
      },
      at = [...pick(FRONT, 3), ...pick(WIDE, HARES.length - 3)],
      who = hares.slice();
    for (let i = who.length - 1; i > 0; i--) {
      const j = floor(r() * (i + 1));
      [who[i], who[j]] = [who[j], who[i]];
    }
    who.forEach((h, i) => {
      const [x, z] = at[i % at.length] ?? [5.5 + i * 0.3, 1.5];
      // most of them have the wind behind and the visitor before them
      h.b.place(x, z, (r() - 0.5) * 2.4 + (r() < 0.15 ? Math.PI : 0));
      h.bury();
    });
    // one on the front bank, where the coyote can pretend not to see her, and one far out
    for (const i of [0, 4]) {
      const h = who[i];
      h.hump = h.humpTo = 0;
      h.b.low = h.b.lowTo = 0;
      h.b.shut = h.b.shutTo = 0;
      h.b.prick = h.b.prickTo = 1;
      h.snow = 0.15;
      h.up();
    }
  }
  wakeAll(way = null) {
    this.hares.forEach((h) => {
      if (h.mood === 'run') return;
      h.run({ wait: 0.05 + this.r() * 0.6, way: way ?? this.r() * TAU });
    });
  }
  update(dt) {
    const { ctx, hares, drifts } = this;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t[0] -= dt) <= 0) {
        this.timers.splice(i, 1);
        t[1].finish(true);
      }
    }
    if (!this.ready) return;
    const night = ctx.sky.night;
    // somebody is always about
    if ((this.check -= dt) < 0) {
      this.check = this.r.range(6, 12);
      if (this.about < this.want() && !ctx.ceremony.busy) {
        const L = hares.filter((h) => h.under && h.since > 40 && h.b.near > 1.9),
          h = L[floor(this.r() * L.length)];
        if (h) {
          h.rise(0.15);
          h.up();
        }
      }
    }
    // when the coyote comes by, those who are up remember something
    const { coyote } = ctx;
    if (coyote.visible && coyote.at) {
      const [x, , z] = coyote.at,
        fast = this.was ? hypot(x - this.was[0], z - this.was[1]) / Math.max(dt, 1e-3) : 0;
      (this.was ??= [0, 0])[0] = x;
      this.was[1] = z;
      if (fast > 0.25 && fast < 4)
        for (const h of hares)
          if ((h.mood === 'up' || h.mood === 'freeze') && hypot(h.b.x - x, h.b.z - z) < 0.62)
            h.run({ legs: 2, way: atan2(h.b.x - x, h.b.z - z), hard: 0 });
    }
    for (const h of hares) {
      h.update(dt, night);
      if (h.hump > 0.01) {
        const { b } = h,
          tilt = b.root.rotation;
        drifts.set(b.root.visible, b.x, b.y, b.z, b.h, b.scale, h.hump, tilt.x, 0);
      }
    }
    drifts.flush();
  }
  dispose() {
    for (const h of this.hares) {
      this.ctx.touch.remove(h.touch);
      h.b.dispose();
    }
    this.drifts.dispose();
  }
}

export default {
  id: 'rabbits',
  order: 52,
  init(ctx) {
    const rig = makeRig(ctx, { name: 'hare', bones: HARE_BONES, build: (k) => buildHare(k), lod: [1.25, 4.6], shadowDetail: 1 }),
      flock = new Flock(ctx, rig);
    for (const h of flock.hares) ctx.scene.add(h.b.root);
    let moulds = true;
    const list = flock.hares.map((h) => ({
      id: h.id,
      name: h.name,
      at: h.b.at,
      get mood() {
        return h.mood;
      },
      look: (p, seconds) => h.look(p, seconds),
      hop: () => h.hop(),
      self: h,
    }));
    extend(ctx.rabbits, {
      list,
      find: (id) => list.find((h) => h.id === id) || null,
      wakeAll: () => flock.wakeAll(),
    });
    const begin = () => {
      flock.paths.reset();
      if (flock.ready) return;
      flock.ready = true;
      flock.open();
    };
    const off = [
      ctx.bus.on('world:built', begin),
      ctx.bus.on('ready', begin),
      ctx.bus.on('day', () => flock.ready && !ctx.ceremony.busy && ctx.rig.state.tier === 'desk' && flock.open()),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => {
        if (flock.ready && strength > 0.35) flock.wakeAll();
      }),
    ];
    ctx.eggs.define('snow-with-ears', async () => {
      begin();
      // one on the front bank with no grass before her, asleep if she was not
      const cost = new Map(
          flock.hares.map((q) => [q, q.view(0.62).grass * 4 - q.b.z * 0.25 + (q.under ? 0 : 0.6) + (q.mood === 'run' ? 9 : 0)]),
        ),
        h = [...flock.hares].sort((a, b) => cost.get(a) - cost.get(b))[0];
      h.bury();
      h.tired = 99;
      const { b } = h;
      await ctx.rig.flyTo({ at: [b.x, b.y + 0.07, b.z], dist: 0.62, az: h.view(0.62).az, el: 0.16, r: 0.12 });
      await new Promise((ok) => flock.rest(1).then(ok));
      h.tired = 0;
      if (h.under) h.peek();
    });
    return {
      update(dt) {
        flock.update(dt);
        if (moulds && !rig.pending) {
          moulds = false;
          dropHare();
        }
      },
      dispose() {
        for (const o of off) o();
        flock.dispose();
      },
    };
  },
};
