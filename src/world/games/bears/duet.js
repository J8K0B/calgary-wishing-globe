import { Vector3 } from 'three';
import { angleDelta, lerp, makeRng, smoothstep, TAU } from '../../../core/random.js';
import { ANCHORS } from '../../../core/layout.js';
import { Act } from '../../creatures/lib/puppet.js';
import { Outing } from './outing.js';

// What Hidy and Howdy do. A scene is a script (Act) for both of them; between scenes each has small things of its own to do.
//
//   notice     somebody comes near: both raise a paw at the same moment, the two in the middle, which meet. Then the other two
//   greet(i)   somebody touches one: she lifts her hat, he takes his off and bows
//   together   both have been greeted: they answer with one voice and dance a two-step
//   angels     nobody has moved for a while: they let themselves fall into the snow
//   skate      their night out: outing.js
const { sin, cos, PI, min, hypot } = Math;
const HIDY = 0,
  HOWDY = 1;
const CALM = { grin: 0.2, open: 0, wide: 0, squint: 0, brow: 0, tilt: 0, nod: 0, shut: 0 },
  GLAD = { grin: 1, open: 0.35, wide: 0.1, squint: 0, brow: 0.5, tilt: 0, nod: 0, shut: 0 };
/** How the paws of two who dance take hold: fingers, palm, elbow. */
const HOLD = {
  out: [
    [0.5, 0.5, 0.7],
    [-0.4, 0, 0.9],
  ],
  waist: [
    [-0.35, 0.1, 1],
    [-1, 0, -0.3],
    [1, 0.1, -0.2],
  ],
  shoulder: [
    [-0.1, 0.55, 1],
    [-0.3, -1, 0.3],
    [1, 0, -0.2],
  ],
};
const v = new Vector3(),
  w = new Vector3();

/** A two-step: quick, quick, slow, slow. How many steps have been made at that beat, with the part of the one that is underway. */
const FROM = [0, 1, 2, 4],
  LONG = [1, 1, 2, 2],
  BEAT = 0.56;
export function steps(beat) {
  const bar = Math.floor(beat / 6),
    q = beat - bar * 6,
    i = q < 1 ? 0 : q < 2 ? 1 : q < 4 ? 2 : 3;
  return bar * 4 + i + smoothstep(0, LONG[i] > 1 ? 0.6 : 0.95, (q - FROM[i]) / LONG[i]);
}

/** What a bear leaves behind that lies on its back and waves: a head with two ears, wings, a skirt or two legs. The top of the picture is the head. */
function angel(she, wings) {
  const c = document.createElement('canvas'),
    S = (c.width = c.height = 192),
    g = c.getContext('2d'),
    X = (x) => S / 2 + x * S * 1.55, // a unit of the model is so many pixels
    Y = (y) => S * 0.94 - y * S * 1.62,
    disc = (x, y, r, ry = r) => {
      g.beginPath();
      g.ellipse(X(x), Y(y), r * S * 1.55, ry * S * 1.62, 0, 0, TAU);
      g.fill();
    },
    fan = (x, y, r, from, to) => {
      g.beginPath();
      g.moveTo(X(x), Y(y));
      for (let i = 0; i <= 12; i++) {
        const a = lerp(from, to, i / 12);
        g.lineTo(X(x + sin(a) * r), Y(y - cos(a) * r));
      }
      g.fill();
    };
  g.filter = 'blur(1.6px)'; // snow has no sharp edges
  g.fillStyle = 'rgba(0,0,0,.62)';
  if (wings) {
    for (const s of [1, -1]) {
      fan(s * 0.06, 0.25, 0.2, s * 0.86, s * 2.5);
      if (!she) fan(s * 0.035, 0.12, 0.14, s * 0.06, s * 0.55);
    }
    if (she) fan(0, 0.2, 0.2, -0.6, 0.6);
  }
  g.fillStyle = '#000';
  disc(0, 0.17, 0.095, 0.105);
  disc(0, 0.38, 0.1, 0.085);
  for (const s of [1, -1]) {
    disc(s * 0.088, 0.442, 0.027);
    disc(s * 0.056, 0.055, 0.036, 0.055);
  }
  return c;
}

export class Duet {
  constructor(ctx, h, hidy, howdy) {
    this.ctx = ctx;
    this.h = h;
    this.two = [hidy, howdy];
    this.act = new Act();
    this.r = makeRng(1988);
    this.t = 0;
    this.scene = null;
    this.home = this.gate = [-0.2, 0.2].map((x, i) => {
      const p = h.world([x, 0, 0]);
      return { x: p.x, z: p.z, h: h.at.h + (i ? -0.12 : 0.12) };
    });
    this.mid = { x: h.at.x, z: h.at.z, h: h.at.h }; // the place between them, and which way is front
    this.dt = 0;
    this.met = new Set();
    this.at = [h.at.x, h.at.y + 0.3, h.at.z];
    this.eyes = [new Vector3(), new Vector3()]; // where each of them looks
    for (const [i, b] of this.two.entries()) {
      b.put(this.home[i].x, this.home[i].z, this.home[i].h);
      b.watch = null; // 'you', 'other', or a place [x, y, z]; null: as he likes
      b.whim = { at: 'you', next: 0 };
      b.pause = 3 + 5 * this.r();
    }
    this.away = true; // nobody has been near yet
    this.last = { notice: -99, angels: -60, joint: 0 };
    this.told = null; // somebody else has said where to look
    this.near = 99;
    this.outing = new Outing(this);
  }
  /** Begin a scene; whatever else they were doing ends. Resolves when it is over: true, or false if something else came between. */
  play(name, gen) {
    this.scene = name;
    for (const b of this.two) b.act.stop();
    return this.act.run(gen);
  }
  /** Both at once, each with a script of their own; goes on when both are done. */
  *both(fn) {
    this.two.forEach((b, i) => b.act.run(fn(b, i)));
    yield () => this.two.every((b) => !b.act.busy);
  }
  /** Whatever they were doing: on their feet, hats on, side by side. */
  *ready(quick = false) {
    const { two, home } = this;
    for (const b of two) {
      b.act.stop();
      if (b.led) {
        b.led = null;
        b.y = 0;
      }
      b.sit = b.sat = b.tip = 0;
      if (b.hat.to) b.don(9);
      b.hands('hang');
      b.feel(CALM);
      b.watch = null;
    }
    if (two.some((b) => b.lie > 0.05)) yield* this.both((b) => this.rise(b));
    if (two.some((b, i) => hypot(b.x - home[i].x, b.z - home[i].z) > 0.05))
      yield* this.both((b, i) => b.walk(home[i].x, home[i].z, { h: home[i].h, speed: 0.27 }));
    else two.forEach((b, i) => (b.goalH = home[i].h));
    if (!quick) yield () => two.every((b, i) => Math.abs(angleDelta(b.h, home[i].h)) < 0.2);
  }
  // ---- scenes
  *notice() {
    const [a, b] = this.two,
      { ctx } = this;
    yield* this.ready(true);
    for (const q of this.two) {
      q.watch = 'you';
      q.feel({ ...CALM, wide: 0.8, brow: 0.8, grin: 0.35 });
      q.p.kick('earL', 'rz', 5);
      q.p.kick('earR', 'rz', -5);
    }
    yield 0.4;
    a.feel(GLAD);
    b.feel({ ...GLAD, open: 0.15 });
    a.hands('wave', 0);
    b.hands('wave', 1); // both the wrong one
    yield 0.36;
    ctx.audio.play('pop', { at: this.at, gain: 0.22, rate: 0.6, caption: 'Two paws bump' });
    for (const [i, q] of this.two.entries()) {
      const s = i ? 1 : -1;
      q.watch = 'other';
      q.p.kick('hips', 'rz', 1.7 * -s);
      q.p.kick('chest', 'rx', -0.8);
      q.p.kick('hat', 'y', 0.12);
      q.feel({ ...CALM, wide: 1, brow: 0.9, grin: 0.05, open: 0.2 });
    }
    yield 0.8;
    a.hands('hang', 0);
    b.hands('hang', 1);
    a.feel({ ...CALM, grin: 0.9, squint: 0.35, tilt: 0.12 });
    b.feel({ ...CALM, grin: 0.8, brow: 0.6, tilt: -0.1 });
    a.hands('shy', 1);
    a.p.kick('chest', 'y', 0.05);
    yield 0.9;
    for (const q of this.two) {
      q.watch = 'you';
      q.feel(GLAD);
    }
    a.hands('wave', 1);
    yield 0.14;
    b.hands('wave', 0);
    b.jump(0.55);
    yield 2.4;
    for (const q of this.two) {
      q.hands('hang');
      q.feel({ ...CALM, grin: 0.5 });
    }
    yield 0.8;
  }
  /** She lifts her hat. */
  *hidy() {
    const a = this.two[HIDY],
      { ctx } = this;
    a.watch = 'you';
    a.feel({ ...GLAD, open: 0.1, tilt: 0.1 });
    a.hands('brim', 1);
    yield 0.45;
    a.grab(1);
    a.hands('hatUp', 1);
    a.feel({ ...GLAD, open: 0.4, nod: 0.12, tilt: 0.16 });
    ctx.audio.play('hat.tip', { at: this.at, gain: 0.7, caption: 'A hat is lifted' });
    ctx.say('Hi there. I’m Hidy.', { who: 'hidy', seconds: 3.2 });
    a.talking = 1.1;
    a.p.kick('hips', 'rx', 1.4); // a small curtsy
    yield 1.6;
    a.feel({ ...GLAD, open: 0 });
    a.don();
    yield 0.12;
    a.hands('hang', 1);
    a.jump(0.5);
    yield 0.6;
  }
  /** He sweeps his off, puts a paw on his belly and bows. */
  *howdy() {
    const b = this.two[HOWDY],
      { ctx } = this;
    b.watch = 'you';
    b.feel({ ...GLAD, open: 0, brow: 0.8 });
    b.hands('brim', 0);
    yield 0.5;
    b.grab(0);
    b.hands('sweep', 0);
    b.hands('belly', 1);
    ctx.audio.play('hat.tip', { at: this.at, gain: 0.8, rate: 0.85, caption: 'A big hat comes off' });
    yield 0.35;
    b.tip = 0.4;
    b.feel({ ...CALM, grin: 0.8, nod: 0.08, shut: 0.95 });
    ctx.say('How do you do? I’m Howdy.', { who: 'howdy', seconds: 3.4 });
    b.talking = 1.3;
    yield 1.25;
    b.tip = 0;
    b.hands('hatOut', 0);
    yield 0.34;
    b.feel({ ...GLAD, open: 0.15 });
    b.hands('hatUp', 0);
    b.hands('hang', 1);
    yield 0.62;
    b.don();
    yield 0.14;
    b.hands('hang', 0);
    yield 0.5;
  }
  /** Somebody touches one of them. */
  greet(i) {
    if (this.scene === 'together' && this.act.busy) return;
    this.met.add(i);
    const all = this.met.size === 2,
      self = this;
    if (!all && this.greeted?.[i] > this.t - 40) return this.play('trick', this.trick(i));
    (this.greeted ??= [])[i] = this.t;
    return this.play(
      all ? 'together' : 'greet',
      (function* () {
        yield* self.ready(true);
        const me = self.two[i],
          you = self.two[1 - i];
        you.watch = 'other';
        you.feel({ ...CALM, grin: 0.5 });
        me.p.kick('earL', 'rz', 6);
        yield* i === HIDY ? self.hidy() : self.howdy();
        if (all) yield* self.together();
        else {
          // the other one waits for a turn
          you.watch = 'you';
          you.feel({ ...CALM, grin: 0.7, brow: 0.7, tilt: i ? 0.12 : -0.12 });
          me.hands('hang');
          me.feel({ ...CALM, grin: 0.6 });
          yield 0.5;
          you.hands('belly');
          you.jump(0.45);
          yield 1.6;
          you.hands('hang');
        }
      })(),
    ).then((done) => {
      if (all) this.met.clear();
      return done;
    });
  }
  /** Touched again: something else. */
  *trick(i) {
    const me = this.two[i],
      you = this.two[1 - i],
      kind = (this.tricks = (this.tricks ?? -1) + 1) % 3;
    yield* this.ready(true);
    me.watch = 'you';
    if (kind === 0) {
      // ticklish
      me.feel({ ...GLAD, squint: 0.7, open: 0.7 });
      me.hands('belly');
      for (let n = 0; n < 5; n++) {
        me.p.kick('belly', 'sy', n % 2 ? 1.2 : -1.2);
        me.p.kick('hips', 'rz', n % 2 ? 0.9 : -0.9);
        yield 0.16;
      }
      you.watch = 'other';
      you.feel({ ...CALM, grin: 0.8, tilt: 0.1 });
      yield 0.7;
    } else if (kind === 1) {
      // once round, to show off what one wears
      me.feel(GLAD);
      me.hands('wide');
      const from = me.h;
      yield* me.over(1.5, (u) => (me.goalH = me.h = from + TAU * smoothstep(0, 1, u)));
      me.hands('hip');
      you.watch = 'other';
      you.hands('clap');
      you.feel(GLAD);
      yield 1.3;
    } else {
      // a high five
      for (const [n, q] of this.two.entries()) {
        q.watch = 'other';
        q.goalH = this.mid.h + (n ? -1.0 : 1.0);
        q.feel(GLAD);
        q.hands('up', n ? 1 : 0);
      }
      yield 0.55;
      for (const q of this.two) q.jump(0.8);
      yield 0.12;
      this.ctx.audio.play('clap', { at: this.at, gain: 0.7, caption: 'A high five' });
      yield 0.7;
      this.two.forEach((q, n) => (q.goalH = this.home[n].h));
    }
    for (const q of this.two) {
      q.hands('hang');
      q.feel({ ...CALM, grin: 0.5 });
    }
    yield 0.6;
  }
  *together() {
    const { ctx, two } = this,
      [a, b] = two;
    // with one voice
    for (const q of two) {
      q.watch = 'other';
      q.hands('hang');
      q.feel(GLAD);
    }
    yield 0.45;
    for (const q of two) {
      q.watch = 'you';
      q.talking = 2.1;
      q.jump(0.6);
    }
    ctx.say('Hi! How do you do! That’s how we got our names.', { who: 'bears', seconds: 4.4 });
    a.hands('wave', 1);
    b.hands('wave', 0);
    yield 2.1;
    yield* this.dance({ found: true });
  }
  *dance({ found = false, bars = 2 } = {}) {
    const { ctx, two, home, mid } = this,
      [a, b] = two,
      slow = ctx.calm ? 1.35 : 1,
      beat = BEAT * slow,
      total = bars * 6,
      base = mid.h,
      ch = cos(base),
      sh = sin(base),
      toX = (x, z) => mid.x + x * ch + z * sh,
      toZ = (x, z) => mid.z - x * sh + z * ch,
      D = 0.325;
    for (const q of two) {
      q.hands('hang');
      q.watch = 'other';
      q.feel({ ...GLAD, open: 0.1 });
    }
    // face to face
    a.goalH = base + PI / 2;
    b.goalH = base - PI / 2;
    ctx.audio.play('guitar', { at: this.at, gain: 0.7, caption: 'A two-step starts up' });
    yield () => Math.abs(angleDelta(b.h, b.goalH)) < 0.25;
    const from = two.map((q) => ({ x: q.x, z: q.z })),
      t0 = this.t;
    const place = (n, near = 1) => {
      // where the couple is after so much of the way, and how it stands. They go round once
      const u = (n / (bars * 4)) * TAU,
        px = -0.17 * sin(u),
        pz = 0.02 + 0.085 * (cos(u) - 1),
        tx = -0.17 * cos(u),
        tz = -0.085 * sin(u),
        way = Math.atan2(tx, tz),
        l = hypot(tx, tz) || 1;
      return { px, pz, dx: (tx / l) * D * 0.5 * near, dz: (tz / l) * D * 0.5 * near, way };
    };
    let done = false;
    while (!done) {
      const t = this.t - t0,
        q = min(total, t / beat),
        n = steps(q),
        way = lerp(n, (q / 6) * 4, 0.35),
        P = place(way),
        into = smoothstep(0, 0.7, t),
        bob = Math.abs(sin(n * PI)) * 0.006;
      done = q >= total;
      for (const [i, s] of [1, -1].entries()) {
        const me = two[i],
          x = toX(P.px + P.dx * s, P.pz + P.dz * s),
          z = toZ(P.px + P.dx * s, P.pz + P.dz * s),
          L = (me.led ??= { x: 0, z: 0, h: 0, phase: 0, stride: 0, lean: 0 });
        L.x = lerp(from[i].x, x, into);
        L.z = lerp(from[i].z, z, into);
        L.h = P.way + base + (i ? 0 : PI);
        if (into < 1) L.h = (i ? base - PI / 2 : base + PI / 2) + angleDelta(i ? base - PI / 2 : base + PI / 2, L.h) * into;
        L.phase = PI * n * (i ? 1 : -1);
        L.stride = (done ? 0 : 1.05) * into;
        L.lean = 0.055 * sin((q * PI) / 3) * (i ? 1 : -1);
      }
      this.hold(bob);
      const glance = q % 6 > 4.4;
      a.watch = glance ? 'you' : 'other';
      b.watch = q % 9 > 7.6 ? 'you' : 'other';
      yield;
    }
    // she turns, and he claps
    for (const q of two) {
      q.led = null;
      q.hands('hang');
      q.goalH = q.h;
    }
    const x0 = a.x,
      z0 = a.z,
      h0 = a.h;
    a.hands('wide');
    b.hands('clap');
    b.watch = 'other';
    a.feel({ ...GLAD, open: 0.6 });
    ctx.audio.play('clap', { at: this.at, gain: 0.35, caption: 'Howdy claps along' });
    if (found) ctx.discover('hidy-and-howdy', { at: this.at });
    yield* a.over(4.4 * beat, (u) => {
      const e = smoothstep(0, 1, u);
      a.led ??= { x: x0, z: z0, h: h0, phase: 0, stride: 0, lean: 0 };
      a.led.x = lerp(x0, home[HIDY].x, smoothstep(0, 0.5, u));
      a.led.z = lerp(z0, home[HIDY].z, smoothstep(0, 0.5, u));
      a.led.h = h0 + e * (TAU * 2 + angleDelta(h0, home[HIDY].h));
      a.led.phase = u * PI * 9;
      a.led.stride = 0.55 * sin(u * PI);
    });
    a.led = null;
    a.put(a.x, a.z, home[HIDY].h);
    b.act.run(b.walk(home[HOWDY].x, home[HOWDY].z, { h: home[HOWDY].h, speed: 0.3 }));
    // hats off, for whoever watched
    for (const q of two) {
      q.watch = 'you';
      q.feel(GLAD);
      q.hands('hang');
    }
    yield 0.25;
    a.hands('brim', 1);
    b.hands('brim', 0);
    yield 0.45;
    a.grab(1);
    b.grab(0);
    a.hands('hatUp', 1);
    b.hands('hatUp', 0);
    for (const q of two) {
      q.jump(1.05);
      q.feel({ ...GLAD, open: 0.8 });
    }
    ctx.audio.play('whoop', { at: this.at, gain: 0.6, caption: 'Whoop!' });
    ctx.snow.burst({ at: this.at, power: 0.4, radius: 0.5 });
    yield 2.4;
    for (const q of two) q.don();
    yield 0.14;
    for (const q of two) {
      q.hands('hang');
      q.feel({ ...CALM, grin: 0.8 });
    }
    yield 1.2;
  }
  /** The paws of two who dance: one pair held out to the side, his other one at her waist, hers on his shoulder. */
  hold(bob = 0) {
    const [a, b] = this.two,
      n = { x: cos(b.led.h), z: -sin(b.led.h) }, // his left
      f = { x: sin(b.led.h), z: cos(b.led.h) },
      mx = (a.led.x + b.led.x) / 2,
      mz = (a.led.z + b.led.z) / 2,
      y = b.ground;
    v.set(mx + n.x * 0.205 + f.x * 0.01, y + 0.315 + bob, mz + n.z * 0.205 + f.z * 0.01);
    b.reach(0, v, HOLD.out[0], HOLD.out[1]);
    a.reach(1, v, HOLD.out[0], HOLD.out[1]);
    b.reach(1, w.set(a.led.x - n.x * 0.1 - f.x * 0.05, y + 0.2, a.led.z - n.z * 0.1 - f.z * 0.05), ...HOLD.waist);
    a.reach(0, w.set(b.led.x - n.x * 0.085 + f.x * 0.075, y + 0.3, b.led.z - n.z * 0.085 + f.z * 0.075), ...HOLD.shoulder);
  }
  /** Over there the snow is fresh. They let themselves fall. */
  *angels() {
    const { two, h } = this;
    yield* this.ready();
    const sky = h.world([0, 2.6, 0.6], new Vector3()).toArray();
    for (const q of two) q.watch = sky;
    yield 1.1;
    two[HIDY].watch = 'other';
    two[HIDY].feel({ ...CALM, grin: 0.9, brow: 0.7 });
    two[HIDY].p.kick('hips', 'rz', -1.4); // a nudge
    yield 0.45;
    two[HOWDY].watch = 'other';
    two[HOWDY].p.kick('hips', 'rz', -1.2);
    two[HOWDY].feel({ ...CALM, grin: 0.8, brow: 0.8 });
    yield 0.9;
    for (const q of two) q.watch = null;
    yield* this.both(function* (b, i) {
      const p = h.world([i ? -0.7 : -1.2, 0, i ? 0.06 : 0], new Vector3());
      yield i * 0.6;
      yield* b.walk(p.x, p.z, { h: h.at.h, speed: 0.3 });
    });
    yield* this.both((b, i) => this.lieDown(b, i));
    // and up, to see what has become of it
    yield* this.both((b, i) => this.admire(b, i));
    this.last.angels = this.t;
  }
  *lieDown(b, i) {
    const { ctx, h } = this,
      mark = (wings) => {
        const d = -0.235 * b.scale;
        ctx.snow.stampCanvas(angel(b.she, wings), {
          x: b.x + sin(b.h) * d,
          z: b.z + cos(b.h) * d,
          w: (b.scale * 192) / (192 * 1.55),
          h: (b.scale * 192) / (192 * 1.62),
          heading: b.h,
          depth: wings ? 0.44 : 0.5,
        });
      };
    b.goalH = h.at.h + (i ? -0.05 : 0.05);
    yield i * 0.42;
    b.watch = h.world([i ? -0.6 : -1.3, 3, -0.2], new Vector3()).toArray();
    b.hands('wide');
    b.feel({ ...GLAD, wide: 0.6, open: 0.5 });
    b.tip = 0.1;
    yield 0.3;
    b.tip = 0;
    b.hatTo('belly', 0, 0.2, 0.108, 1.36);
    yield* b.over(ctx.calm ? 1.1 : 0.62, (u) => (b.lying = u * u * (1.6 - 0.6 * u)));
    b.p.kick('belly', 'sz', 1.6);
    b.p.kick('hips', 'y', -0.1);
    const d = -0.25 * b.scale;
    ctx.snow.burst({ at: [b.x + sin(b.h) * d, b.ground + 0.03, b.z + cos(b.h) * d], power: 0.32, radius: 0.34 });
    ctx.audio.play('step.snow', { at: this.at, gain: 0.6, rate: 0.6, caption: 'A bear drops into the snow' });
    mark(false);
    b.feel({ ...CALM, grin: 0.7, wide: 0.3 });
    yield 0.9 + 0.3 * i;
    b.hands('angel');
    const rate = (i ? 0.62 : 0.5) * (ctx.calm ? 0.6 : 1),
      swings = i ? 5 : 4;
    let marked = false;
    yield* b.over(swings / rate, (u) => {
      b.sweep = 0.5 - 0.5 * cos(u * swings * TAU);
      if (!marked && u * swings > 0.5) {
        marked = true;
        mark(true);
        ctx.audio.play('step.snow', { at: this.at, gain: 0.35, rate: 0.75 });
      }
    });
    b.sweep = 0;
    b.watch = 'other';
    b.feel({ ...GLAD, open: 0.3 });
    yield 0.9;
  }
  *rise(b) {
    b.hands('talk');
    b.sweep = 0;
    if (b.hat.to) b.don(5);
    const from = b.lie;
    yield* b.over(0.85, (u) => {
      b.lying = from * (1 - smoothstep(0, 1, u));
      b.tip = 0.34 * sin(u * PI);
    });
    b.tip = b.lying = 0;
    b.hands('hang');
  }
  *admire(b, i) {
    const { ctx, h } = this;
    yield i * 0.5;
    yield* this.rise(b);
    // shake the snow off
    b.feel({ ...CALM, squint: 1, grin: 0.5 });
    ctx.snow.burst({ at: [b.x, b.ground + 0.25, b.z], power: 0.14, radius: 0.24 });
    for (let n = 0; n < 6; n++) {
      b.p.kick('hips', 'ry', n % 2 ? 4.2 : -4.2);
      b.p.kick('head', 'rz', n % 2 ? 2 : -2);
      yield 0.075;
    }
    b.feel({ ...CALM, grin: 0.5 });
    // a step away, and round
    const p = h.world([i ? -0.66 : -1.22, 0, 0.2], new Vector3());
    yield* b.walk(p.x, p.z, { h: h.at.h + PI + (i ? 0.2 : -0.2) });
    b.watch = h.world([i ? -0.7 : -1.2, 0.05, -0.3], new Vector3()).toArray();
    yield 0.6;
    b.hands('hip');
    b.feel({ ...CALM, grin: 1, brow: 0.6, nod: 0.1 });
    yield 1.1;
    b.watch = 'other';
    yield 1 + 0.3 * i;
    b.hands('hang');
    yield* b.walk(this.home[i].x, this.home[i].z, { h: this.home[i].h });
    b.watch = null;
  }
  // ---- small things between them
  *whisper() {
    const [a, b] = this.two,
      { ctx } = this;
    yield* this.ready(true);
    b.watch = a.watch = 'other';
    b.goalH = this.home[HOWDY].h - 0.5;
    b.feel({ ...CALM, grin: 0.7, brow: 0.6 });
    b.hands('shy', 1);
    b.tip = 0.1;
    yield 0.5;
    b.talking = 1.7;
    yield 1.9;
    a.feel({ ...GLAD, open: 0.5, squint: 0.3 });
    a.hands('shy', 0);
    b.hands('hang');
    b.tip = 0;
    if (this.near < 3) ctx.audio.play('breath', { at: this.at, gain: 0.25, rate: 1.5, caption: 'Hidy giggles' });
    for (let n = 0; n < 6; n++) {
      a.p.kick('chest', 'y', 0.045);
      yield 0.15;
    }
    b.goalH = this.home[HOWDY].h;
    a.hands('hang');
    a.feel({ ...CALM, grin: 0.8 });
    yield 0.9;
  }
  /** One yawns, and then nobody can help it. */
  *yawn() {
    const [a, b] = this.two;
    yield* this.ready(true);
    yield* this.both(function* (q, i) {
      yield i ? 0 : 1.25;
      if (!i) q.watch = 'other';
      q.feel({ ...CALM, open: 0.95, nod: -0.22, shut: 1 });
      q.hands('up', i ? 0 : 1);
      yield 1.35;
      q.feel({ ...CALM, shut: 0 });
      q.hands('hang');
      yield 0.5;
    });
    a.watch = b.watch = 'you';
    yield 0.8;
  }
  /** Swaying to a tune that only they hear. */
  *hum() {
    const { two } = this;
    yield* this.ready(true);
    const beats = 10,
      t0 = this.t;
    for (const q of two) {
      q.watch = 'other';
      q.feel({ ...CALM, grin: 0.9, squint: 0.3 });
    }
    while (this.t - t0 < beats * 0.62) {
      const s = sin(((this.t - t0) / 0.62) * PI) * smoothstep(0, 1, this.t - t0);
      for (const q of two) q.lean = 0.075 * s;
      yield;
    }
    for (const q of two) q.feel({ ...CALM, grin: 0.5 });
  }
  // ---- what each of them does alone
  *small(b, i) {
    const { ctx, r } = this,
      k = r();
    if (k < 0.24) {
      // the hat sits a little better now
      b.hands('brim', i ? 0 : 1);
      yield 0.5;
      b.p.kick('hat', 'rz', i ? 2.4 : -2.4);
      b.p.kick('hat', 'y', 0.08);
      yield 0.35;
    } else if (k < 0.46) {
      b.hands('belly');
      b.feel({ ...CALM, grin: 0.7, squint: 0.4 });
      yield 0.5;
      for (let n = 0; n < 3; n++) {
        b.p.kick('belly', 'sy', -0.7);
        yield 0.3;
      }
    } else if (k < 0.66) {
      // cold paws
      b.hands('shy');
      b.feel({ ...CALM, open: 0.3, nod: 0.08 });
      yield 0.5;
      if (b.near < 4)
        ctx.vapour.puff({ at: b.eyes(v).toArray(), count: 4, size: 0.04, spread: 0.1, color: 'snow', seconds: 1.3, opacity: 0.22 });
      yield 0.8;
    } else if (k < 0.82) {
      b.jump(0.5);
      yield 0.3;
      b.jump(0.5);
      yield 0.4;
    } else if (k < 0.93) {
      b.hands('hip');
      yield 2.4;
    } else {
      // a flake on the nose
      b.feel({ ...CALM, wide: 0.6, nod: 0.05 });
      yield 0.7;
      b.feel({ ...CALM, nod: -0.24, open: 0.5, squint: 0.8 });
      yield 0.55;
      b.feel({ ...CALM, nod: 0.3, open: 0.2, squint: 1 });
      b.p.kick('hat', 'y', 0.16);
      b.p.kick('hips', 'rx', 2.6);
      ctx.audio.play('breath', { at: this.at, gain: 0.4, rate: 1.7, caption: 'A bear sneezes' });
      if (b.near < 5)
        ctx.vapour.puff({ at: b.eyes(v).toArray(), count: 6, size: 0.05, spread: 0.2, color: 'snow', seconds: 1, opacity: 0.35 });
      yield 0.4;
    }
    b.hands('hang');
    b.feel({ ...CALM, grin: 0.2 + 0.3 * r() });
  }
  // ---- every frame
  update(dt) {
    const { ctx, two, r } = this,
      cam = ctx.camera.position;
    this.t += dt;
    this.dt = dt;
    this.near = hypot(cam.x - this.at[0], cam.y - this.at[1], cam.z - this.at[2]);
    for (const b of two) b.near = cam.distanceTo(b.root.position);
    this.outing.update(dt);
    this.act.step(dt);
    if (!this.act.busy) this.free(dt, r);
    for (let i = 0; i < 2; i++) {
      this.aim(two[i], i, cam);
      two[i].update(dt);
    }
  }
  /** Nothing is on: something may begin. */
  free(dt, r) {
    const { ctx, two, last } = this;
    if (this.scene) {
      this.scene = null;
      last.joint = this.t + 6 + 8 * r();
      for (const b of two) b.watch = null;
    }
    if (this.outing.on) return void this.outing.next();
    const inside = ctx.engine.view.inside,
      idle = ctx.rig.idle,
      quiet = !ctx.ceremony.busy;
    if (this.near > 3.6) this.away = true;
    if (this.away && inside && this.near < 2.7 && quiet && this.t - last.notice > 25 && ctx.rig.sees(this.at)) {
      this.away = false;
      last.notice = this.t;
      this.play('notice', this.notice());
      return;
    }
    if (idle > 38 && this.t - last.angels > 150 && quiet && !ctx.walk.busy && ctx.snow.cover > 0.35 && this.near < 40) {
      this.play('angels', this.angels());
      return;
    }
    if (this.near < 9 && quiet && this.t > last.joint) {
      last.joint = this.t + 17 + 20 * r();
      const k = r();
      this.play('joint', k < 0.4 ? this.whisper() : k < 0.65 ? this.yawn() : this.hum());
      return;
    }
    for (let i = 0; i < 2; i++) {
      const b = two[i];
      if (b.act.busy || (b.pause -= dt) >= 0) continue;
      b.pause = 5 + 9 * r();
      if (b.near < 9) b.act.run(this.small(b, i));
    }
  }
  aim(b, i, cam) {
    const eye = this.eyes[i],
      { whim } = b;
    let to = b.watch ?? this.told;
    if (!to) {
      // as he likes: mostly at you, if you are near, or at his sister, or at what there is to see
      if (this.t > whim.next) {
        const k = this.r();
        whim.next = this.t + 1.6 + 4 * this.r();
        whim.at = this.near < 6.5 && k < 0.62 ? 'you' : k < 0.8 ? 'other' : SIGHTS[Math.floor(this.r() * SIGHTS.length)];
      }
      to = whim.at;
    }
    if (to === 'you') eye.lerp(cam, 0.2);
    else if (to === 'other') eye.lerp(this.two[1 - i].eyes(v), 0.2);
    else if (to) eye.lerp(v.fromArray(to), 0.1);
    b.gaze(eye);
  }
  dispose() {
    this.act.stop();
    for (const b of this.two) b.dispose();
  }
}
/** What there is to see from there: the Dome, the Tower, the wheel, the lamp by the walk, the ice, the flakes, whoever comes along. */
const { dome, tower, wheel, plaza88 } = ANCHORS,
  SIGHTS = [
    [dome.x, -1.6, dome.z],
    [tower.x, 1.5, tower.z],
    [wheel.x, -1.4, wheel.z],
    [6.05, -2.4, 3.6],
    [plaza88.x, -2.9, plaza88.z],
    [2, 3, 6],
    [2.4, -2.6, 4.7],
  ];
