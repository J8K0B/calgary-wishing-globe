import { Group, Vector3 } from 'three';
import { makeRig } from '../../core/rig.js';
import { clamp, makeRng, smoothstep as ss } from '../../core/random.js';
import { COYOTE_BONES, buildCoyote } from './beasts/coyote.js';
import { COYOTE, coyotePose, howl, lick, shiver, yawn, yip } from './beasts/coyote-moves.js';
import { Quad } from './beasts/quad.js';
import { LEDGE, Ledge, onLedge } from './ledge.js';
import { Task, play } from './lib/task.js';

// The choir (rota 'coyotes'). Three cousins of the messenger come along the ridge behind the wheel on the night that is theirs, sit down on the ledge at its end and
// sing. There is one song. The first begins it, the second comes in a third higher, as one does. The third comes in late and a little flat, with great feeling, and is
// not finished when the others are. They look at him. He looks back, and then he finds something very interesting in the sky.
//   ctx.systems.coyotes   come()   go()   sing()   shown
const { sin, cos, atan2 } = Math;
/** Where each of them sits on the ledge (x, z from its middle), which way he looks, his size, the pitch of his voice and how he holds his head to it. */
const CHOIR = [
  { x: -0.32, z: 0.02, h: 1.1, size: 1.3, rate: 0.96, key: 0 },
  { x: 0.05, z: 0, h: 0.95, size: 1.2, rate: 1.21, key: 1 },
  { x: 0.42, z: 0.02, h: 0.75, size: 1.08, rate: 1.36, key: 2 }, // it ought to be 1.44
];
const WAY = [
    [-7.56, -4.0], // along the top of the ridge, where one sees them against the sky
    [-7.66, -3.5],
    [-7.9, -3.05],
  ],
  SITS = 0.105, //  the middle of one who sits is so far behind where he stood
  HEARD = 0.92; //  how loud they are for somebody who stands before them
const LINES = {
  tapped: 'That one has been asked to hum.',
  cousin: 'The flat one is a cousin. By marriage.',
};

/** One of them. He is larger than the model, so he lives in a frame of his own, in which all his numbers are for size 1. */
class Singer {
  constructor(ctx, rig, o, i) {
    this.ctx = ctx;
    this.o = o;
    this.i = i;
    this.r = makeRng(`choir-${i}`);
    const s = (this.s = o.size),
      b = (this.b = new Quad(ctx, rig, {
        ...COYOTE,
        print: (q, l) => {
          ctx.snow.stamp({ x: l.at.x * s, z: l.at.z * s, r: 0.0195 * s, depth: 0.8, h: l.yaw, shape: 'paw', side: l.side });
        },
      }));
    coyotePose(b);
    b.r = makeRng(`choir-moves-${i}`); // all three have the same body, but not the same thoughts
    b.seed = b.r() * 50;
    b.t = b.r() * 60;
    b.lung = b.r() * 6;
    this.real = b.creature;
    b.creature = Object.assign(Object.create(this.real), { update() {} });
    this.frame = new Group();
    this.frame.name = 'coyotes';
    this.frame.scale.setScalar(s);
    this.frame.visible = false;
    this.frame.add(b.root);
    ctx.scene.add(this.frame);
    b.floor = (x, z) => ground(ctx, x * s, z * s) / s;
    this.eye = { position: new Vector3() };
    this.gone = this.to = 1;
    this.sings = 0;
    this.breath = this.r() * 3;
  }
  get seat() {
    const { x, z, h } = this.o;
    return [LEDGE.x + x + sin(h) * SITS * this.s, LEDGE.z + z + cos(h) * SITS * this.s];
  }
  /** World to his own measure. */
  own([x, z]) {
    return [x / this.s, z / this.s];
  }
  get head() {
    const J = this.b.J.head;
    return this.b.spot('head', [J.x, J.y + 0.01, J.z + 0.03], []);
  }
  look(p) {
    const { b, s } = this;
    b.target = p ? { x: p[0] / s, y: p[1] / s, z: p[2] / s } : null;
  }
  appear(x, z, h) {
    const { b, s } = this;
    b.satTo = b.sat = 0;
    b.stop();
    b.acts.length = 0;
    b.place(x / s, z / s, h);
    this.frame.visible = true;
    this.gone = 1;
    this.to = 0;
  }
  update(dt, night) {
    if (!this.frame.visible) return;
    const { ctx, b, s, eye } = this;
    this.gone += clamp(this.to - this.gone, -0.9 * dt, 0.9 * dt);
    if (this.gone >= 1 && this.to === 1) {
      this.frame.visible = false;
      return;
    }
    b.looks.a.set(0.2, this.gone, 0, ss(0.25, 0.8, night));
    eye.position.copy(ctx.camera.position).divideScalar(s);
    b.update(dt, eye);
    b.finish();
    this.real.update(ctx.camera);
    // one sees what they sing
    const near = b.near * s;
    if (this.sings > 0) this.sings -= dt;
    if (near < 7 && (this.breath -= dt) < 0 && this.gone < 0.1) {
      const loud = this.sings > 0.5;
      this.breath = loud ? 0.26 : this.r.range(2.8, 4.6);
      ctx.vapour.puff({
        at: b.spot('head', [0, 0.262, 0.226], []),
        count: 2,
        size: loud ? 0.034 : 0.018,
        spread: loud ? 0.036 : 0.02,
        seconds: loud ? 2.2 : 1.5,
        opacity: loud ? 0.26 : 0.16,
      });
    }
  }
  dispose() {
    this.frame.removeFromParent();
    this.b.creature = this.real;
    this.b.dispose();
  }
}
/** What there is to stand on: the ledge, or the slope behind it. */
const ground = (ctx, x, z) => Math.max(ctx.terrain.heightAt(x, z), onLedge(x, z));

class Choir {
  constructor(ctx, rig) {
    this.ctx = ctx;
    this.rig = rig;
    this.r = makeRng('choir');
    this.list = [];
    this.timers = [];
    this.owner = 0;
    this.here = false; // it is their night
    this.busy = false; // they are singing
    this.next = 0;
    this.idle = 3;
    const self = this;
    this.touch = ctx.touch.add({
      id: 'coyotes',
      name: 'The choir on the hill',
      meaning: 'Three cousins of the coyote, with one song between them and one of them flat.',
      at: [LEDGE.x, LEDGE.y + 0.2, LEDGE.z + 0.05],
      r: 0.4,
      order: 97,
      enabled: () => self.shown,
      focus: { aim: [LEDGE.x + 0.06, LEDGE.y + 0.21, LEDGE.z + 0.05], dist: 1.95, az: -0.04, el: 0.07 },
      act: () => self.tapped(),
    });
  }
  get shown() {
    return this.here && this.list.length === 3 && this.list[0].gone < 0.5;
  }
  rest(seconds) {
    const t = new Task();
    this.timers.push([seconds, t]);
    return t;
  }
  say(key, who) {
    if (this.ctx.memory.once(`choir-${key}`)) this.ctx.say(LINES[key], { who });
  }

  // ---- coming and going ------------------------------------------------------------------------------------
  /** One after the other, and the one who sings flat is late for that too. */
  come() {
    if (this.here) return;
    this.here = true;
    const me = ++this.owner,
      self = this;
    play(function* () {
      for (const [i, o] of CHOIR.entries()) {
        if (!self.list[i]) {
          self.list.push(new Singer(self.ctx, self.rig, o, i));
          yield self.rest(0.3); // not all of them in one frame
        }
      }
      if (me !== self.owner) return;
      self.next = 9;
      for (const q of self.list) {
        self.settle(q, me);
        yield self.rest(q.i ? 3.4 : 1.5);
        if (me !== self.owner) return;
      }
    });
  }
  settle(q, me) {
    const { b, o } = q,
      self = this,
      [a, c] = WAY,
      path = [...WAY.slice(1), q.seat].map((p) => q.own(p));
    q.appear(a[0], a[1], atan2(c[0] - a[0], c[1] - a[1]));
    return play(function* () {
      const ok = yield b.follow(path, { run: true, pace: q.i === 2 ? 1.15 : 0.85, face: o.h });
      if (!ok || me !== self.owner) return;
      b.curl = q.i === 1 ? -1 : 1;
      b.satTo = 1;
    });
  }
  /** At dawn they get up and are gone before anybody asks for an encore. */
  go() {
    if (!this.here) return;
    this.here = this.busy = false;
    const me = ++this.owner,
      self = this;
    play(function* () {
      for (const q of [...self.list].reverse()) {
        const { b } = q;
        b.satTo = 0;
        b.target = null;
        self.rest(0.5).then(() => {
          if (me !== self.owner) return;
          b.follow(
            [...WAY].reverse().map((p) => q.own(p)),
            { run: true },
          );
          self.rest(1.6).then(() => me === self.owner && (q.to = 1));
        });
        yield self.rest(0.8);
        if (me !== self.owner) return;
      }
    });
  }

  // ---- the song --------------------------------------------------------------------------------------------
  voice(q, seconds, { gain = 1, rate = q.o.rate, caption = '' } = {}) {
    const { ctx } = this;
    q.look(null);
    q.b.want.alert = 0;
    q.sings = seconds;
    q.breath = 0.5;
    ctx.audio.play('coyote.howl', { at: q.head, gain: HEARD * gain, rate, caption });
    return howl(q.b, seconds, q.o.key);
  }
  sing() {
    if (this.busy || !this.shown) return;
    this.busy = true;
    const me = this.owner,
      [one, two, late] = this.list,
      self = this;
    play(function* () {
      const on = () => me === self.owner;
      self.voice(one, 3.7, { caption: 'Three coyotes sing' });
      yield self.rest(1.15);
      if (!on()) return;
      self.voice(two, 3.1, { gain: 0.85 });
      yield self.rest(1.7);
      if (!on()) return;
      self.voice(late, 2.8, { gain: 0.95, caption: 'One of them is flat' });
      yield self.rest(3.1);
      if (!on()) return;
      // the others are done. He takes another breath
      self.voice(late, 3.3, { rate: late.o.rate * 0.955, gain: 1.05 });
      yield self.rest(0.75);
      for (const q of [two, one]) {
        q.look(late.head);
        q.b.want.alert = 1;
        yield self.rest(0.4);
      }
      yield self.rest(2.2);
      if (!on()) return;
      late.look(two.head);
      yield self.rest(1.5);
      const { b, s } = late;
      late.look([b.x * s + sin(b.h + 0.9) * 3, b.y * s + 2.6, b.z * s + cos(b.h + 0.9) * 3]);
      yield self.rest(0.6);
      lick(b);
      yield self.rest(1);
      for (const q of [one, two]) {
        q.look(null);
        q.b.want.alert = 0;
      }
      yield self.rest(1.6);
      if (!on()) return;
      late.look(null);
      self.busy = false;
      self.next = self.r.range(13, 26);
      self.answer();
    });
  }
  /** The messenger down by the river has heard it. The first time he has something to say about it. */
  answer() {
    const { ctx } = this,
      he = ctx.coyote.self;
    if (!he?.free || !ctx.coyote.visible || ctx.ceremony.busy || he.b.hold || this.r() < 0.45) return;
    he.b.heard = { x: LEDGE.x, z: LEDGE.z, t: 1.6 };
    this.rest(1.4).then(() => {
      if (!this.here || !he.free) return;
      ctx.coyote.howl(3);
      this.rest(4.2).then(() => this.say('cousin', 'coyote'));
    });
  }
  tapped() {
    const { ctx, list } = this;
    if (this.busy) {
      // one does not interrupt
      const q = list[0];
      if (!q.b.busy('howl')) yip(q.b);
      ctx.audio.play('coyote.yip', { at: q.head, gain: 0.5, rate: q.o.rate });
      return;
    }
    if (list.some((q) => q.b.sat < 0.8)) return;
    this.say('tapped', 'coyotes');
    this.sing();
  }
  /** What one does between two songs, on a ledge. */
  wait() {
    const { ctx, r, list } = this,
      q = r.pick(list),
      { b } = q,
      n = r();
    this.idle = r.range(1.6, 4.2);
    if (b.sat < 0.95 || b.acts.length) return;
    if (n < 0.16) yawn(b);
    else if (n < 0.3) shiver(b);
    else if (n < 0.42) lick(b);
    else if (n < 0.62) q.look(list[(q.i + 1) % 3].head);
    else if (n < 0.8 && b.near * q.s < 6) q.look([ctx.camera.position.x, ctx.camera.position.y, ctx.camera.position.z]);
    else q.look(null);
  }
  update(dt) {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t[0] -= dt) <= 0) {
        this.timers.splice(i, 1);
        t[1].finish(true);
      }
    }
    if (!this.list.length) return;
    const night = this.ctx.sky.night;
    for (const q of this.list) q.update(dt, night);
    if (!this.here || this.busy || this.list.length < 3) return;
    if (this.list.every((q) => q.b.sat > 0.95)) {
      if ((this.next -= dt) < 0 && !this.ctx.ceremony.busy) this.sing();
      else if ((this.idle -= dt) < 0) this.wait();
    }
  }
  dispose() {
    this.ctx.touch.remove?.(this.touch);
    for (const q of this.list) q.dispose();
  }
}

export default {
  id: 'coyotes',
  order: 53, // after the messenger: they are made from his mould
  init(ctx) {
    const rig =
        [...(ctx.rigs ?? [])].find((r) => r.name === 'coyote') ??
        makeRig(ctx, { name: 'coyote', bones: COYOTE_BONES, build: (k) => buildCoyote(k), lod: [1.6, 6.5], shadowDetail: 1 }),
      ledge = new Ledge(ctx),
      choir = new Choir(ctx, rig),
      off = ctx.bus.on('rota:out', ({ id, out }) => {
        if (id !== 'coyotes') return;
        if (out) choir.come();
        else choir.go();
        choir.rest(6).then(() => ctx.bus.emit('touchables')); // the list learns of them once they sit there
      });
    return {
      self: choir,
      come: () => choir.come(),
      go: () => choir.go(),
      sing: () => choir.sing(),
      get shown() {
        return choir.shown;
      },
      update(dt) {
        ledge.update();
        choir.update(dt);
      },
      dispose() {
        off();
        choir.dispose();
        ledge.dispose();
      },
    };
  },
};
