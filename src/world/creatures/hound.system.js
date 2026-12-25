import { Group, Vector3 } from 'three';
import { DOME } from '../../core/layout.js';
import { makeRig } from '../../core/rig.js';
import { angleDelta, damp, makeRng } from '../../core/random.js';
import { AISLES, FLOOR, LOWER, rowAt, toWorld } from '../dome/shape.js';
import { HOUND_BONES, buildHound, dropHound } from './beasts/hound.js';
import { HOUND, bark, bow, gulp, houndPose, paw, ponder, shake, sniff } from './beasts/hound-moves.js';
import { Quad } from './beasts/quad.js';
import { Tongue, floorLine } from './beasts/tongue.js';
import { Paths } from './lib/path.js';
import { Task, play } from './lib/task.js';

// The hound. By day, and on most nights, he works the stairs of the Dome: he sits on the walk between the lower and the upper seats, watches the ice, and his tongue goes
// down three steps. One sees him when the roof is clear. Touch the tongue: he takes it in, thinks about it with his head on one side, and lets it out again longer.
// On the night that is his (rota 'hound') he walks his rounds outside, about the Dome, and says good evening to everybody he meets.
const { sin, cos, hypot, atan2, PI } = Math,
  STAIR = 4, //     behind the goal, on the right: from the front one looks him in the face
  SEAT = 2.632, //  how far from the middle he sits
  BESIDE = 0.036, // the rail runs down the middle of the stair, he sits next to it
  INDOORS = 0.66, // his size among the guests of the Dome, who are smaller than those outside
  OUTDOORS = 0.84;
// how far down the tongue goes, in steps, time after time. After the last one there is not much left of it
const STEPS = [3, 4, 5, 6.5, 0],
  OUT = [0.085, 0.15, 0.24, 0.52, 0.03]; // and outside, in units
// whom he says good evening to: where he stands, and whom he looks at
const ROUND = [
  [0.95, 4.62, 0.55, 4.05],
  [-1.72, 4.98, -2.4, 4.45],
  [-3.3, 5.0, -3.75, 4.3],
  [1.9, 7.35, 2.85, 7.8],
  [4.35, 4.2, 5, 3.5],
];

class Hound {
  constructor(ctx, body, rig) {
    this.ctx = ctx;
    this.b = body;
    this.rig = rig;
    this.real = body.creature;
    // he is drawn at two sizes, so he lives in a frame of his own and all his numbers are for size 1
    body.creature = Object.assign(Object.create(this.real), { update() {} });
    this.frame = new Group();
    this.frame.name = 'hound-frame';
    this.frame.add(body.root);
    this.frame.visible = false;
    ctx.scene.add(this.frame);
    this.r = makeRng('hound-mind');
    this.tongue = new Tongue(ctx, body.mat);
    this.cam = { position: new Vector3() };
    this.eye = new Vector3(); // what he looks at, when it is not the visitor
    this.o = new Vector3();
    this.s = 1;
    this.timers = [];
    this.owner = 0;
    this.level = 0;
    this.busy = false;
    this.outside = false;
    this.next = 3;
    this.breath = 1;
    this.lit = 0;
    this.gone = 0;
    const self = this,
      say = {
        name: 'The hound',
        get meaning() {
          return self.outside ? 'It is his night. He says good evening to everybody.' : 'A very good dog. He works the stairs.';
        },
        hidden: true,
        enabled: () => self.shown,
        act: () => self.tapped(),
        focus: () => ({
          dist: self.outside ? 1.7 : 1.35,
          az: angleDelta(0, body.h) * (self.outside ? 1 : 0.86),
          el: self.outside ? 0.16 : 0.42,
          clear: 1,
        }),
      };
    this.touch = ctx.touch.add(
      Object.defineProperties({ id: 'hound', at: [0, -9, 0], r: 0.13, order: 60 }, Object.getOwnPropertyDescriptors(say)),
    );
    this.touch2 = ctx.touch.add(
      Object.defineProperties({ id: 'hound-tongue', at: [0, -9, 0], r: 0.09, order: 61 }, Object.getOwnPropertyDescriptors(say)),
    );
    this.paths = new Paths(ctx);
    this.sit();
  }
  get shown() {
    return this.frame.visible && this.gone < 0.5;
  }
  /** Where he is, in the world. */
  get at() {
    return [this.o.x + this.b.x * this.s, this.o.y + this.b.y * this.s, this.o.z + this.b.z * this.s];
  }
  near() {
    return this.b.near * this.s;
  }
  rest(seconds) {
    const t = new Task();
    this.timers.push([seconds, t]);
    return t;
  }
  put(o, s) {
    this.o.copy(o);
    this.s = s;
    this.frame.position.copy(o);
    this.frame.scale.setScalar(s);
    this.frame.updateMatrixWorld(true);
  }

  // ---- on the stairs --------------------------------------------------------------------------------------
  sit() {
    const { b } = this,
      a = AISLES[STAIR],
      at = (r, y) => toWorld([sin(a) * r + cos(a) * BESIDE, y, cos(a) * r - sin(a) * BESIDE]),
      top = rowAt(LOWER - 1, a).y,
      line = [
        [SEAT + 0.1, top + 0.003],
        [SEAT, top + 0.003],
      ],
      marks = [];
    for (let i = LOWER - 1; i >= 0; i--) {
      const { r, y } = rowAt(i, a),
        low = i ? rowAt(i - 1, a).y : FLOOR.y,
        up = y - low;
      line.push([r + 0.05, y + 0.003]);
      marks.push(line.length);
      line.push(
        [r + 0.002, y + 0.004],
        [r - 0.058, low + up * 0.667 + 0.004],
        [r - 0.114, low + up * 0.333 + 0.004],
        [r - 0.155, low + 0.003],
      );
    }
    line.push([1.42, FLOOR.y + 0.003], [1.2, FLOOR.y + 0.003]);
    this.floor = floorLine(
      line.map(([r, y]) => at(r, y)),
      marks,
    );
    this.outside = false;
    this.owner++;
    this.put(new Vector3(...at(SEAT, top)), INDOORS);
    b.floor = () => 0;
    b.stop();
    b.place(0, 0, a + PI + DOME.h);
    b.sat = b.satTo = 1;
    b.joyTo = 0.55;
    b.gapeTo = 0.32;
    this.level = 0;
    this.busy = false;
    this.fresh = true; // the tongue still has to be laid out
  }
  /** How long the tongue is when it goes this many steps down. */
  reach(steps) {
    const { tongue: t, floor: f } = this;
    if (this.outside) return OUT[this.level] * (this.s / OUTDOORS);
    if (!steps) return 0.02;
    const k = Math.min(steps, f.marks.length);
    return t.hang + f.marks[Math.ceil(k) - 1] - t.from + 0.115 + (steps > 5 ? 0.2 : 0);
  }
  spotAt(bone, p) {
    return this.b.spot(bone, p, []);
  }
  get head() {
    const J = this.b.J.head;
    return this.spotAt('head', [J.x, J.y + 0.01, J.z + 0.04]);
  }

  // ---- the tongue -----------------------------------------------------------------------------------------
  tapped() {
    const { ctx, b, tongue } = this;
    if (this.busy) return;
    this.busy = true;
    ctx.discover('the-hound', { at: this.head });
    const me = this.owner,
      self = this;
    return play(function* () {
      const mouth = () => self.spotAt('jaw', [b.J.jaw.x, b.J.jaw.y, b.J.jaw.z + 0.1]);
      b.target = ctx.camera.position;
      b.joyTo = 0.1;
      ctx.audio.play('whoosh', { at: mouth(), gain: 0.5, rate: 1.7, caption: 'Shlup' });
      yield tongue.pull(ctx.calm ? 0.6 : 1);
      if (me !== self.owner) return;
      b.gapeTo = 0;
      ctx.audio.play('paper', { at: mouth(), gain: 0.35, rate: 0.7, caption: '' });
      yield gulp(b);
      const side = self.r() < 0.5 ? 1 : -1;
      yield ponder(b, 1.35, side);
      yield ponder(b, 1.05, -side);
      if (me !== self.owner) return;
      self.level = (self.level + 1) % STEPS.length;
      b.joyTo = 1;
      b.gapeTo = 0.5;
      yield self.rest(0.22);
      if (STEPS[self.level]) ctx.audio.play('hound.bark', { at: mouth(), gain: 0.7, caption: 'One bark, large and friendly' });
      ctx.audio.play('whoosh', { at: mouth(), gain: 0.4, rate: 0.8, delay: 0.1, caption: '' });
      yield tongue.roll(self.reach(STEPS[self.level]), (i) => {
        ctx.audio.play('step.snow', { at: tongue.end, gain: 0.4, rate: 0.75 - 0.03 * i, caption: '' });
      });
      if (me !== self.owner) return;
      b.gapeTo = 0.32;
      if (!STEPS[self.level]) {
        // that was all of it. He is as surprised as you are
        b.joyTo = 0.15;
        yield ponder(b, 1.5, -side);
      }
      ctx.audio.play('hound.pant', { at: mouth(), gain: 0.6, caption: 'The hound pants, very pleased' });
      yield self.rest(1.6);
      if (me !== self.owner) return;
      b.joyTo = 0.6;
      self.busy = false;
    });
  }

  // ---- his night ------------------------------------------------------------------------------------------
  /** Out for his rounds: from the doors of the Dome, or, if nobody is looking, already on his way. */
  walk() {
    const { b, ctx } = this;
    if (this.outside) return;
    this.outside = true;
    const me = ++this.owner,
      self = this,
      s = OUTDOORS;
    this.level = 0;
    this.busy = false;
    this.put(new Vector3(0, 0, 0), s);
    b.floor = (x, z) => ctx.terrain.heightAt(x * s, z * s) / s;
    this.paths.reset();
    const [x, z] = ROUND[0];
    b.place(x / s, z / s, 0.4);
    b.sat = b.satTo = 0;
    b.joyTo = 0.6;
    b.gapeTo = 0.32;
    this.tongue.set(this.reach());
    this.gone = 1;
    return play(function* () {
      let i = 0;
      while (me === self.owner) {
        const [px, pz, lx, lz] = ROUND[i % ROUND.length];
        if (hypot(px - b.x * s, pz - b.z * s) > 0.12) {
          const way = self.paths.find(b.x * s, b.z * s, px, pz) || [[px, pz]];
          b.target = null;
          b.joyTo = 0.5;
          yield b.follow(
            way.map((p) => [p[0] / s, p[p.length - 1] / s]),
            { run: self.r() < 0.4, pace: self.r.range(0.85, 1.05) },
          );
        }
        if (me !== self.owner) return;
        yield b.turn(atan2(lx - px, lz - pz));
        self.eye.set(lx / s, (ctx.terrain.heightAt(lx, lz) + 0.38) / s, lz / s);
        b.target = self.eye;
        b.joyTo = 1;
        yield sniff(b);
        if (me !== self.owner) return;
        if (self.near() < 8)
          ctx.audio.play('hound.bark', { at: self.head, gain: 0.55, rate: 1.05, caption: 'Good evening, says the hound' });
        yield bark(b);
        if (self.r() < 0.3) yield bow(b);
        b.satTo = 1;
        yield self.rest(1.6);
        yield paw(b, 2.6, self.r() < 0.5 ? 1 : -1);
        yield self.rest(self.r.range(4, 9));
        while (self.busy) yield self.rest(1);
        if (me !== self.owner) return;
        b.satTo = 0;
        yield self.rest(0.7);
        i++;
      }
    });
  }

  // ---- every frame ----------------------------------------------------------------------------------------
  update(dt) {
    const { ctx, b, frame, tongue } = this,
      c = ctx.camera.position;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t[0] -= dt) <= 0) {
        this.timers.splice(i, 1);
        t[1].finish(true);
      }
    }
    const [x, y, z] = this.at,
      far = hypot(c.x - x, c.y - y, c.z - z),
      clear = ctx.dome.clearness,
      on = this.outside ? true : clear > 0.02 && far < 26;
    this.gone = damp(this.gone, 0, 2.2, dt);
    if (this.gone < 0.01) this.gone = 0;
    if (on !== frame.visible) frame.visible = tongue.mesh.visible = on;
    if (!on) {
      this.touch.at[1] = this.touch2.at[1] = -9;
      this.lit = 0;
      return;
    }
    // somebody has opened the roof: how nice
    if (!this.outside && clear > 0.6 && !this.lit) {
      this.lit = 1;
      b.joyTo = 1;
      this.rest(5).then(() => !this.busy && (b.joyTo = 0.6));
    }
    this.cam.position.subVectors(c, this.o).divideScalar(this.s);
    this.look(dt);
    b.looks.a.set(this.outside ? 0.1 : 0, this.gone, 0, 0);
    this.real.update(ctx.camera);

    b.update(dt, this.cam);
    b.finish(dt);
    const drift = this.outside ? [sin(b.h) * b.v * this.s, cos(b.h) * b.v * this.s] : null;
    if (this.fresh) {
      tongue.update(dt, b, this.s, this.floor);
      tongue.set(this.reach(STEPS[this.level]));
      this.fresh = false;
    }
    tongue.update(dt, b, this.s, this.outside ? (this.level > 1 ? this.ground() : null) : this.floor, drift);
    const h = this.head;
    for (let i = 0; i < 3; i++) {
      this.touch.at[i] = h[i];
      this.touch2.at[i] = tongue.mid[i];
    }
    if (far < 3.4 && !this.busy && (this.breath -= dt) < 0) {
      this.breath = this.r.range(5, 11);
      if (b.gape > 0.2) ctx.audio.play('hound.pant', { at: h, gain: 0.35, caption: '' });
    }
  }
  /** Whom he looks at: whoever comes near, and between times the game. */
  look(dt) {
    const { b, r } = this,
      t = b.t;
    if (this.outside || this.busy) {
      if (b.target === this.ctx.camera.position || this.busy) b.target = this.cam.position;
      return;
    }
    const seen = this.near() < 5 && sin(t * 0.31) > -0.55;
    if (seen) b.target = this.cam.position;
    else {
      this.eye.set(sin(b.h + 0.6 * sin(t * 0.23)) * 3, -0.4 + 0.25 * sin(t * 0.17), cos(b.h + 0.6 * sin(t * 0.23)) * 3);
      b.target = this.eye;
    }
    if ((this.next -= dt) < 0 && !b.acts.length) {
      this.next = r.range(9, 22);
      if (r() < 0.35 && this.near() < 6) shake(b);
      else ponder(b, r.range(1.4, 2.4), r() < 0.5 ? 1 : -1);
    }
  }
  /** Outside the ground before him is one step. */
  ground() {
    const { b, s, ctx } = this,
      f = [sin(b.h), cos(b.h)],
      x = b.x * s,
      z = b.z * s,
      y = (d) => ctx.terrain.heightAt(x + f[0] * d, z + f[1] * d) + 0.004,
      key = `${x.toFixed(2)} ${z.toFixed(2)} ${b.h.toFixed(1)}`;
    if (this.key !== key) {
      this.key = key;
      this.plain = floorLine([0.02, 0.12, 0.3, 0.5, 0.75].map((d) => [x + f[0] * d, y(d), z + f[1] * d]));
    }
    return this.plain;
  }
  dispose() {
    this.off?.forEach((o) => o());
    this.ctx.touch.remove(this.touch);
    this.ctx.touch.remove(this.touch2);
    this.tongue.dispose();
    this.frame.removeFromParent();
    this.b.creature = this.real;
    this.b.dispose();
  }
}

export default {
  id: 'hound',
  order: 55,
  init(ctx) {
    if (!ctx.dome) return null;
    const rig = makeRig(ctx, { name: 'hound', bones: HOUND_BONES, build: (k) => buildHound(k), lod: [1.5, 5.5], shadowDetail: 1 });
    let hound = null;
    const body = new Quad(ctx, rig, {
      ...HOUND,
      print(q, l) {
        if (!hound?.outside) return;
        const s = hound.s;
        ctx.snow.stamp({ x: l.at.x * s, z: l.at.z * s, r: 0.026 * s, depth: 0.9, h: l.yaw, shape: 'paw', side: l.side });
        if (hound.near() < 3.2 && l.front) ctx.audio.play('step.snow', { at: [l.at.x * s, l.at.y * s, l.at.z * s], gain: 0.4, rate: 1.1 });
      },
    });
    houndPose(body);
    hound = new Hound(ctx, body, rig);
    let moulds = true;
    hound.off = [
      ctx.bus.on('rota:out', ({ id, out }) => {
        if (id !== 'hound') return;
        if (out) hound.walk();
        else if (hound.outside) hound.sit();
      }),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => {
        if (hound.shown && strength > 0.35) hound.rest(1.2 + hound.r()).then(() => shake(body));
      }),
    ];
    const wait = (s) => new Promise((ok) => hound.rest(s).then(ok));
    ctx.eggs.define('the-hound', async () => {
      const { dome } = ctx;
      if (!hound.outside) {
        if (dome.clearness < 0.9) await Promise.race([dome.show(dome.home, { seconds: 60, by: 'egg' }), wait(3.5)]);
        if (dome.clearness < 0.9) await Promise.race([dome.clear(1, 1.2), wait(2)]);
      }
      await ctx.rig.focusOn(hound.touch);
      await wait(1.2);
      hound.tapped();
    });
    return {
      self: hound,
      update(dt) {
        hound.update(dt);
        if (moulds && !rig.pending) {
          moulds = false;
          dropHound();
        }
      },
      dispose: () => hound.dispose(),
    };
  },
};
