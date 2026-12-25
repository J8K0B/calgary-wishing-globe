import { makeRig } from '../../core/rig.js';
import { extend } from '../../core/services.js';
import { LAYER } from '../../core/layers.js';
import { ANCHORS } from '../../core/layout.js';
import { angleDelta, clamp, damp, makeRng, smoothstep as ss } from '../../core/random.js';
import { COYOTE_BONES, buildCoyote, dropCoyote } from './beasts/coyote.js';
import { COYOTE, bow, coyotePose, howl, lick, peer, pounce, shiver, sniff, wink, yawn, yip } from './beasts/coyote-moves.js';
import { Letter } from './beasts/letter.js';
import { Quad } from './beasts/quad.js';
import { Paths } from './lib/path.js';
import { Task, play, done } from './lib/task.js';

// The coyote: messenger of the whole globe, and he would like you to know that he does it as a favour. He waits beside the mailbox, looks at the jackrabbits
// without turning his head, goes his round along the bank, and comes back as if he had never been away. What there is to bring, he brings in his mouth.
//   ctx.coyote.trot(points | nothing: his round)   sit(at, heading)   note(on, { to, kind })   bow()   howl(seconds)   leave()   home()
//   visible   at   heading   noteAt   touch   All of them resolve with false if something else came up: whoever calls last is obeyed.
const { sin, cos, atan2, hypot, abs } = Math,
  BOX = ANCHORS.mailbox,
  POST = [BOX.x + 0.4, BOX.z - 0.07], // his place, on the river side of the trail
  FACE = -0.12,
  ROUND = [
    [
      [2.3, 8.12],
      [3.25, 7.72],
      [4.35, 7.36],
    ], // to the bench, and on to where the trail comes down to the water
    [
      [0.62, 8.42],
      [-0.55, 8.4],
      [-1.0, 8.55],
    ], // to the end of the Peace Bridge
  ];
const BREAST = [0, 0.225, 0.04],
  BACK = [0, 0.19, -0.03],
  MUZZLE = [0, 0.262, 0.226],
  SITS = 0.105; // the middle of one who sits is this far behind where he stood
const LINES = {
  none: 'No mail for you yet. I checked. Twice.',
  mouse: 'There was a mouse. Probably.',
  yawn: 'Long shift.',
  rabbit: 'I was not looking at the rabbit.',
  song: 'Requests are welcome. I only know the one.',
};

class Coyote {
  constructor(ctx, body, letter) {
    this.ctx = ctx;
    this.b = body;
    this.letter = letter;
    this.r = makeRng('coyote-mind');
    this.paths = new Paths(ctx);
    this.out = false;
    this.gone = 1;
    this.to = 1;
    this.pace = 2;
    this.owner = 0;
    this.taps = 0;
    this.timers = [];
    this.free = false; // his own plans, or somebody else's
    this.idle = 0;
    this.back = 0;
    this.next = 4;
    this.snow = 0.14;
    this.sung = 200;
    this.breath = 2;
    body.root.visible = false;
    this.touch = ctx.touch.add({
      id: 'coyote',
      name: 'The coyote',
      get meaning() {
        return ctx.post.waiting
          ? 'There is something for you. Touch the coyote to take it.'
          : 'The coyote brings the letters, and would like you to know it is a favour.';
      },
      at: [0, -9, 0],
      r: 0.25,
      order: 12,
      focus: () => ({ dist: this.b.noteTo ? 0.95 : 1.25, az: angleDelta(0, this.b.h) * 0.8 + 0.12, el: 0.1 }),
      enabled: () => this.out && this.gone < 0.5,
      act: () => this.tapped(),
    });
  }
  get visible() {
    return this.out && this.gone < 0.6;
  }
  get head() {
    const J = this.b.J.head;
    return this.b.spot('head', [J.x, J.y, J.z + 0.03], []);
  }
  appear(x, z, h, seconds = 0.8) {
    const { b } = this;
    b.satTo = 0;
    b.sat = 0;
    b.want.graze = b.want.sleep = 0;
    b.place(x, z, h);
    this.out = true;
    b.root.visible = true;
    this.gone = seconds ? 1 : 0;
    this.to = 0;
    this.pace = 1 / (seconds || 1);
    this.leaving = 0;
  }
  away() {
    const { b } = this;
    this.out = false;
    this.gone = this.to = 1;
    b.stop();
    b.hold = null;
    b.rise = 0;
    b.noteTo = b.noted = 0;
    b.root.visible = false;
    b.target = null;
    this.touch.at[1] = -9;
  }
  /** Whoever calls last is obeyed: older plans notice that they no longer own the animal. own: it is his own idea. */
  claim(own = false) {
    this.free = own;
    this.idle = 0;
    this.b.want.alert = 0;
    this.b.asideTo = 0;
    this.b.through = false;
    return ++this.owner;
  }
  leg(x, z) {
    const { b } = this;
    return this.paths.find(b.x, b.z, x, z) || [[x, z]];
  }
  rest(seconds) {
    const t = new Task();
    this.timers.push([seconds, t]);
    return t;
  }
  say(key) {
    if (this.b.near < 9 && this.ctx.memory.once(`coyote-${key}`)) this.ctx.say(LINES[key], { who: 'coyote' });
  }

  // ---- for others ---------------------------------------------------------------------------------
  /** Along world points; without any he goes on his round. */
  trot(points, { own = false } = {}) {
    if (!points?.length) return this.round();
    if (!Array.isArray(points[0])) points = [points];
    const P = points.map((p) => (p.length > 2 ? [p[0], p[2]] : [p[0], p[1]])),
      me = this.claim(own),
      { b } = this;
    b.satTo = 0;
    if (!this.out) {
      const a = P.length > 1 ? P.shift() : this.near(...P[0]);
      this.appear(a[0], a[1], atan2(P[0][0] - a[0], P[0][1] - a[1]));
    } else if (this.to) this.to = 0;
    const list = P.length === 1 ? this.leg(...P[0]) : P;
    return b.follow(list, { run: true }).then((ok) => ok && me === this.owner);
  }
  /** A place to come from: free, not too near, and rather where the visitor is not looking. */
  near(x, z, far = 2.3) {
    const c = this.ctx.camera.position,
      away = atan2(x - c.x, z - c.z);
    let best = null,
      score = -1e9;
    for (let i = 0; i < 14; i++) {
      const a = away + (i % 2 ? 1 : -1) * (0.5 + 0.17 * i),
        q = this.paths.nearest(x + sin(a) * far, z + cos(a) * far, 0.5);
      if (!q) continue;
      const p = this.paths.find(q[0], q[1], x, z);
      if (!p) continue;
      const s = -p.length * 0.6 + abs(i - 6) * 0.02;
      if (s > score) {
        score = s;
        best = q;
      }
    }
    return best || [x + 0.6, z + 0.6];
  }
  /** He comes and sits down neatly, his tail round his paws. */
  sit(at = POST, heading = null, { own = false } = {}) {
    const me = this.claim(own),
      { b, ctx } = this,
      x = at[0],
      z = at.length > 2 ? at[2] : at[1],
      h = heading ?? (at === POST ? FACE : atan2(ctx.camera.position.x - x, ctx.camera.position.z - z)),
      gx = x + sin(h) * SITS,
      gz = z + cos(h) * SITS,
      self = this;
    if (this.out && this.gone < 0.5 && b.satTo && hypot(b.x - gx, b.z - gz) < 0.12) return done(true); // there already
    b.satTo = 0;
    b.want.graze = 0;
    return play(function* () {
      if (!self.out || self.gone > 0.9) {
        const q = self.near(gx, gz);
        self.appear(q[0], q[1], atan2(gx - q[0], gz - q[1]));
      } else self.to = 0;
      self.leaving = 0;
      b.target = null;
      const way = self.leg(gx, gz),
        end = way[way.length - 1];
      if (hypot(end[0] - gx, end[1] - gz) > 0.02) way.push([gx, gz]);
      const ok = yield b.follow(way, { run: true, face: h });
      if (!ok || me !== self.owner) return false;
      b.curl = self.r() < 0.5 ? 1 : -1;
      b.satTo = 1;
      yield self.rest(1.1);
      return me === self.owner;
    });
  }
  /** Seated: he lowers his head. On his feet: elbows down and rump up. */
  bow() {
    const { b } = this,
      self = this,
      me = this.owner;
    if (!this.out) return done(false);
    this.idle = 0;
    if (!b.satTo) return bow(b);
    return play(function* () {
      b.want.graze = 0.8;
      yield self.rest(0.8);
      if (me === self.owner) b.want.graze = 0;
      yield self.rest(0.55);
      return true;
    });
  }
  /** Muzzle to the sky. If he is not here, one hears him from the hills. */
  howl(seconds = 3.6) {
    const { b, ctx } = this;
    this.sung = this.r.range(240, 420);
    this.idle = 0;
    ctx.audio.play('coyote.howl', {
      at: this.out ? this.head : [-7.4, -1.6, 2.6],
      gain: this.out ? 0.9 : 0.6,
      caption: 'The coyote howls',
    });
    if (!this.out) return this.rest(seconds);
    b.target = null;
    this.sings = seconds;
    return howl(b, seconds);
  }
  /** Where the letter hangs from his mouth, or null. */
  get noteAt() {
    const J = this.b.J.note;
    return this.visible ? this.b.spot('note', [J.x, J.y - 0.02, J.z + 0.012], []) : null;
  }
  note(on = true, { to = null, kind = 'letter' } = {}) {
    const { b, ctx } = this;
    if (on) this.letter.write(to, kind);
    if (on && !b.noteTo && this.out) ctx.audio.play('paper', { at: b.at, gain: 0.25 });
    b.noteTo = on ? 1 : 0;
    this.idle = 0;
  }
  /** Gets up, trots off and is gone. After a while he will be back at his post. */
  leave() {
    if (!this.out) return done(true);
    const me = this.claim(),
      { b } = this,
      self = this;
    b.target = null;
    this.back = this.r.range(45, 100);
    return play(function* () {
      if (b.satTo) {
        b.satTo = 0;
        yield self.rest(0.45);
      }
      if (me !== self.owner) return false;
      const q = self.near(b.x, b.z, 3.0);
      const way = b.follow(self.leg(...q), { run: true });
      self.leaving = 1.9;
      yield way;
      if (me !== self.owner) return false;
      self.away();
      return true;
    });
  }

  // ---- his own life -------------------------------------------------------------------------------
  /** To his place beside the mailbox. */
  home() {
    return this.sit(POST, FACE, { own: true });
  }
  /** Along the bank and back. He stops where there is something to smell, and looks at whoever is looking. */
  round(which = this.r() < 0.6 ? 0 : 1) {
    const me = this.claim(true),
      { b, ctx, r } = this,
      self = this,
      W = ROUND[which],
      stop = 1 + Math.floor(r() * (W.length - 1));
    b.satTo = 0;
    b.target = null;
    if (!this.out) this.appear(...this.near(...W[0]), 0);
    this.leaving = this.to = 0;
    return play(function* () {
      if (b.sat > 0.4) yield self.rest(0.5);
      for (let i = 0; i < W.length; i++) {
        b.through = i < W.length - 1 && i !== stop;
        const ok = yield b.follow(self.leg(...W[i]), { run: true, pace: 0.9 });
        if (!ok || me !== self.owner) return false;
        if (i !== stop && i !== W.length - 1) continue;
        yield sniff(b, 2.2);
        if (me !== self.owner) return false;
        b.target = ctx.camera.position;
        b.want.alert = 1;
        const h = atan2(ctx.camera.position.x - b.x, ctx.camera.position.z - b.z),
          e = angleDelta(b.h, h);
        if (b.near < 7 && abs(e) > 1.7) yield b.turn(b.h + clamp(e, -0.9, 0.9));
        yield self.rest(2.4);
        b.want.alert = 0;
        b.target = null;
        if (me !== self.owner) return false;
      }
      b.through = false;
      return self.home();
    });
  }
  /** The nearest jackrabbit he could be accused of looking at. */
  prey() {
    const { b, ctx } = this;
    let best = null,
      near = 4.5;
    for (const q of ctx.rabbits.list) {
      const d = hypot(q.at[0] - b.x, q.at[2] - b.z);
      if (d < near) {
        near = d;
        best = q;
      }
    }
    return best;
  }
  /** Only the eyes move. Then the tongue. Then he studies the clouds. */
  aside(q) {
    const me = this.owner,
      { b, r } = this,
      self = this,
      e = angleDelta(b.h, atan2(q.at[0] - b.x, q.at[2] - b.z));
    return play(function* () {
      b.target = null;
      b.asideTo = clamp(e, -0.62, 0.62);
      yield self.rest(1.7);
      if (me !== self.owner) return false;
      yield lick(b);
      yield self.rest(0.5);
      b.asideTo = 0;
      if (me !== self.owner) return false;
      const a = b.h - Math.sign(e) * 0.8;
      b.target = { x: b.x + sin(a) * 3, y: b.y + 2.4, z: b.z + cos(a) * 3 };
      if (b.near < 4) self.say('rabbit');
      yield self.rest(r.range(1.8, 3));
      if (me === self.owner) b.target = null;
      return true;
    });
  }
  /** What there is to do while one waits. */
  wait() {
    const { b, ctx, r } = this,
      night = ctx.sky.night > 0.6,
      q = this.prey(),
      n = r();
    this.next = r.range(5, 11);
    if (ctx.ceremony.busy) return;
    if (night && this.sung < 0 && n < 0.6) this.howl();
    else if (q && n < 0.34) this.aside(q);
    else if (n < 0.46) {
      b.target = { x: BOX.x, y: b.y + 0.33, z: BOX.z };
      peer(b);
      this.rest(2.4).then(() => (b.target = null));
    } else if (n < 0.56) shiver(b);
    else if (n < 0.64) yawn(b);
    else if (n < 0.72 && !b.noteTo) lick(b);
    else if (n < 0.84 && (this.rounds = (this.rounds ?? r.range(1, 3)) - 1) < 0) {
      this.rounds = r.range(2, 5);
      this.round();
    } else b.heard = { x: b.x + r.range(-3, 3), z: b.z + r.range(-3, 3), t: 1 };
  }
  tapped() {
    const { b, ctx } = this;
    if (ctx.post.waiting) {
      ctx.post.take();
      return;
    }
    this.idle = 0;
    this.next = 6;
    if (b.hold || b.busy('howl')) return;
    const n = this.taps++ % 5;
    if (n === 0) {
      ctx.audio.play('coyote.yip', { at: this.head, gain: 0.7, caption: 'The coyote yips' });
      yip(b);
      this.say('none');
    } else if (n === 1) this.leap();
    else if (n === 2) {
      wink(b);
      ctx.audio.play('step.snow', { at: b.at, gain: 0.2 });
    } else if (n === 3) {
      yawn(b);
      this.say('yawn');
    } else {
      this.howl();
      this.say('song');
    }
  }
  /** Up, over, and nose first into the snow. */
  leap() {
    const { b, ctx } = this,
      self = this,
      free = this.free,
      place = [b.x, b.z, b.h],
      sat = b.satTo,
      me = this.claim(free);
    // away from the trail if he can, but where one sees it
    let h = b.h;
    for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4])
      if (this.paths.clear(b.x, b.z, b.x + sin(b.h + d) * 0.5, b.z + cos(b.h + d) * 0.5)) {
        h = b.h + d;
        break;
      }
    return play(function* () {
      b.satTo = 0;
      b.target = null;
      b.want.alert = 1;
      if (sat) yield self.rest(0.55);
      if (abs(angleDelta(b.h, h)) > 0.1) yield b.turn(h);
      b.want.alert = 0;
      if (me !== self.owner) return false;
      yield pounce(b, {
        land: () => {
          const at = b.spot('head', MUZZLE, []);
          ctx.snow.burst({ at: [at[0], b.y + 0.03, at[2]], power: 0.55, radius: 0.2 });
          ctx.snow.stamp({ x: at[0], z: at[2], r: 0.07, depth: 0.9 });
          ctx.audio.play('step.snow', { at: b.at, gain: 0.8, rate: 0.7, caption: 'The coyote dives into the snow' });
          self.snow = 0.62;
        },
      });
      if (me !== self.owner) return false;
      b.target = ctx.camera.position;
      yield self.rest(0.9);
      self.say('mouse');
      yield shiver(b);
      if (me !== self.owner) return false;
      if (sat) return self.sit([place[0] - sin(place[2]) * SITS, place[1] - cos(place[2]) * SITS], place[2], { own: free });
      return true;
    });
  }

  // ---- every frame --------------------------------------------------------------------------------
  update(dt) {
    const { ctx, b } = this,
      night = ctx.sky.night;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t[0] -= dt) <= 0) {
        this.timers.splice(i, 1);
        t[1].finish(true);
      }
    }
    if (!this.ready) return;
    this.sung -= dt;
    if (!this.out) {
      if ((this.back -= dt) < 0 && !ctx.ceremony.busy) {
        this.back = 60;
        this.home();
      }
      return;
    }
    if (this.leaving > 0 && (this.leaving -= dt) <= 0) {
      this.to = 1;
      this.pace = 1.1;
    }
    this.gone += clamp(this.to - this.gone, -this.pace * dt, this.pace * dt);
    // the snow on his back, until it is too much for him
    this.snow = damp(this.snow, night > 0.5 ? 0.26 : 0.16, 0.05, dt);
    if (b.busy('shiver')) this.snow = damp(this.snow, 0.05, 2.4, dt);
    b.looks.a.set(this.snow, this.gone, 0, ss(0.25, 0.8, night));
    b.update(dt, ctx.camera);
    b.finish();
    b.spot('chest', b.sat > 0.5 ? BREAST : BACK, this.touch.at);
    const hover = ctx.touch.hover === this.touch;
    if (hover) b.want.alert = 1;
    else if (b.satTo) b.want.alert = b.near < 3 ? 0.4 : 0.1;
    // whoever comes near is looked at, for a while. Then there is the river
    if (b.satTo && (!b.target || b.target === ctx.camera.position) && !b.asideTo)
      b.target = hover || b.noteTo || (b.near < 7 && sin(b.t * 0.34) > -0.35) ? ctx.camera.position : null;
    // one sees his breath
    if (b.near < 4 && (this.breath -= dt) < 0) {
      this.breath = this.r.range(2.6, 4.2);
      if (this.gone < 0.1 && !b.noteTo)
        ctx.vapour.puff({ at: b.spot('head', MUZZLE, []), count: 3, size: 0.016, spread: 0.018, seconds: 1.5, opacity: 0.16 });
    }
    if (this.sings > 0) {
      const was = this.sings;
      this.sings -= dt;
      if (Math.floor(was * 4) !== Math.floor(this.sings * 4) && b.near < 9 && this.sings > 0.7 && was < 3)
        ctx.vapour.puff({ at: b.spot('head', MUZZLE, []), count: 2, size: 0.028, spread: 0.03, seconds: 2, opacity: 0.24 });
    }
    if (this.free) {
      if (b.sat > 0.95 && !b.acts.length && !b.hold && (this.next -= dt) < 0) this.wait();
    } else if (!b.noteTo && !ctx.ceremony.busy && !b.path.length && (this.idle += dt) > 40) this.home(); // nobody wants anything of him any more
  }
  dispose() {
    this.off?.forEach((o) => o());
    this.ctx.touch.remove?.(this.touch);
    this.letter.dispose();
    this.b.dispose();
  }
}

export default {
  id: 'coyote',
  order: 50,
  async init(ctx) {
    const rig = makeRig(ctx, { name: 'coyote', bones: COYOTE_BONES, build: (k) => buildCoyote(k), lod: [1.6, 6.5], shadowDetail: 1 });
    const body = new Quad(ctx, rig, {
      ...COYOTE,
      print(q, l) {
        ctx.snow.stamp({ x: l.at.x, z: l.at.z, r: 0.0195, depth: 0.85, h: l.yaw, shape: 'paw', side: l.side });
        if (q.near < 3.2 && l.front) ctx.audio.play('step.snow', { at: [l.at.x, l.at.y, l.at.z], gain: 0.3, rate: 1.6 });
      },
    });
    coyotePose(body);
    ctx.scene.add(body.root);
    const coyote = new Coyote(ctx, body, new Letter(ctx, body.looks.page));
    let moulds = true;
    // his post is at the water
    body.creature.lods.forEach((m, i) => {
      if (i) m?.layers.enable(LAYER.REFLECT);
    });
    extend(ctx.coyote, {
      get visible() {
        return coyote.visible;
      },
      trot: (p) => coyote.trot(p),
      sit: (at, h) => coyote.sit(at, h),
      leave: () => coyote.leave(),
      bow: () => coyote.bow(),
      howl: (seconds) => coyote.howl(seconds),
      home: () => coyote.home(),
      get noteAt() {
        return coyote.noteAt;
      },
      note: (on, o) => coyote.note(on, o),
      get at() {
        return body.at;
      },
      get heading() {
        return body.h;
      },
      touch: coyote.touch,
      self: coyote,
    });
    const begin = () => {
      coyote.paths.reset();
      if (coyote.ready) return;
      coyote.ready = true;
      // he has been sitting here for a while already
      if (coyote.owner) return;
      coyote.appear(POST[0] + sin(FACE) * SITS, POST[1] + cos(FACE) * SITS, FACE, 0);
      coyote.claim(true);
      body.satTo = body.sat = 1;
    };
    coyote.off = [
      ctx.bus.on('world:built', begin),
      ctx.bus.on('ready', begin),
      ctx.bus.on('touch', ({ target }) => {
        if (coyote.out && target !== coyote.touch && target?.at) body.heard = { x: target.at[0], z: target.at[2], t: 1.2 };
      }),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => {
        if (!coyote.out || strength < 0.35 || body.hold) return;
        coyote.snow = Math.max(coyote.snow, 0.3 + 0.35 * clamp(strength));
        body.heard = null;
        body.do('duck', 1.6, (u, A, t) => {
          const e = ss(0, 0.12, t) * (1 - ss(0.9, 1.6, t));
          A.ears += 1.1 * e;
          A.lid += 0.7 * e;
          A.np += 0.35 * e;
          A.dF += 0.02 * e;
        });
        coyote.rest(2.2 + coyote.r()).then(() => coyote.out && shiver(body));
      }),
    ];
    return {
      update(dt) {
        coyote.update(dt);
        if (moulds && !rig.pending) {
          moulds = false;
          dropCoyote();
        }
      },
      dispose() {
        coyote.dispose();
      },
    };
  },
};
