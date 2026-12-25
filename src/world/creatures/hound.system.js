import { Group, Vector3 } from 'three';
import { LAYER } from '../../core/layers.js';
import { DOME } from '../../core/layout.js';
import { makeRig } from '../../core/rig.js';
import { angleDelta, clamp, damp, makeRng } from '../../core/random.js';
import { under } from '../dome/room.js';
import { AISLES, FLOOR, LOWER, rowAt, toWorld } from '../dome/shape.js';
import { HOUND_BONES, buildHound, dropHound } from './beasts/hound.js';
import { HOUND, bark, bow, gulp, houndPose, paw, ponder, shake, sniff } from './beasts/hound-moves.js';
import { Quad } from './beasts/quad.js';
import { Tongue, floorLine } from './beasts/tongue.js';
import { Paths } from './lib/path.js';
import { Task, play } from './lib/task.js';

// The hound. By day, and on most nights, he works the stairs of the Dome: he sits on the walk between the lower and the upper seats, watches the ice, and his tongue
// goes down three steps. One sees him when the roof is clear, or from under it. Touch the tongue: he takes it in, thinks about it with his head on one side, and lets
// it out again longer, a step at a time, until it gets to the silver cup at the foot of his stairs.
// On the night that is his (rota 'hound') he walks his rounds outside, round the plaza before the Dome, and says good evening to everybody he meets.
const { sin, cos, hypot, atan2, PI } = Math,
  STAIR = 4, //      behind the goal, on the right: from the front one looks him in the face
  SEAT = 2.632, //   how far from the middle he sits
  BESIDE = -0.036, // the rail runs down the middle of the stair, he sits next to it: on the side from which it goes straight down to the cup
  INDOORS = 0.66, // his size among the guests of the Dome, who are smaller than those outside
  OUTDOORS = 0.84;
/** How long the tongue is, time after time. steps: so many stairs down; cup: as far as the cup; outside: units. After the last there is not much left of it. */
const LENGTHS = [
  { steps: 3, outside: 0.085 },
  { steps: 4, outside: 0.15 },
  { steps: 5, outside: 0.24 }, // over the wall before the first row
  { cup: true, outside: 0.52 },
  { steps: 0, outside: 0.03 },
];
/** The cup on its box, before the foot of his stair (dome/uses/hockey.js, cup()): how far from the middle, half the box, its height. */
const CUP = { r: 1.421, box: 0.065, top: 0.1 };
/** Whom he says good evening to: where he stands, and what he looks at. Without the second it is whoever looks into the globe. */
const ROUND = {
  doors: [0.92, 4.58, 0.42, 4.4],
  bank: [0.45, 5.62],
  pancakes: [-3.32, 4.98, -3.68, 4.2],
  fortune: [-4.98, 1.0, -5.36, 0.89],
  bears: [4.28, 3.86, 4.75, 3.3],
  skaters: [5.32, 1.86, 5.76, 1.75],
};

class Hound {
  constructor(ctx, body, rig) {
    this.ctx = ctx;
    this.b = body;
    this.rig = rig;
    this.real = body.creature;
    // he is drawn at two sizes, so he lives in a frame of his own, in which all his numbers are for size 1
    body.creature = Object.assign(Object.create(this.real), { update() {} });
    this.frame = new Group();
    this.frame.name = 'hound';
    this.frame.add(body.root);
    this.frame.visible = false;
    ctx.scene.add(this.frame);
    this.r = makeRng('hound-mind');
    this.tongue = new Tongue(ctx, body.mat);
    this.cam = { position: new Vector3() }; // the visitor, in his measure
    this.eye = new Vector3(); //  something else he looks at
    this.you = true; //           whom he looks at while he is outside or busy
    this.o = new Vector3();
    this.s = 1;
    this.timers = [];
    this.owner = 0;
    this.level = 0;
    this.busy = false;
    this.outside = false;
    this.begun = 0;
    this.next = 3;
    this.breath = 1;
    this.lit = 0;
    this.gone = this.goneTo = 0;
    const self = this,
      say = {
        name: 'The hound',
        get meaning() {
          return self.outside ? 'It is his night. He says good evening to everybody.' : 'A very good dog. He works the stairs.';
        },
        enabled: () => self.shown,
        act: () => self.tapped(),
        focus: () => {
          const [x, y, z] = self.touch.at,
            az = angleDelta(0, body.h) * 0.86;
          if (self.outside) return { dist: 1.7, az, el: 0.16 };
          return { aim: [x + sin(body.h) * 0.1, y - 0.2, z + cos(body.h) * 0.1], dist: 1.65, az, el: 0.4 }; // there is a good deal of tongue under the dog
        },
      },
      of = (o) => ctx.touch.add(Object.defineProperties(o, Object.getOwnPropertyDescriptors(say)));
    this.touch = of({
      id: 'hound',
      at: [0, -9, 0],
      r: 0.12,
      order: 98,
      // on the stairs he is for somebody to find. On his night everybody knows that he is about
      get hidden() {
        return !self.outside;
      },
    });
    this.touch2 = of({ id: 'hound-tongue', at: [0, -9, 0], r: 0.08, order: 99, hidden: true });
    this.both = [this.touch, this.touch2];
    this.paths = new Paths(ctx);
    this.sit();
  }
  get shown() {
    return this.frame.visible && this.gone < 0.5;
  }
  /** Where he is, in the world. */
  get at() {
    const { o, b, s } = this;
    return [o.x + b.x * s, o.y + b.y * s, o.z + b.z * s];
  }
  get head() {
    const J = this.b.J.head;
    return this.b.spot('head', [J.x, J.y + 0.01, J.z + 0.04], []);
  }
  get mouth() {
    const J = this.b.J.jaw;
    return this.b.spot('jaw', [J.x, J.y, J.z + 0.1], []);
  }
  near() {
    return this.b.near * this.s;
  }
  rest(seconds) {
    const t = new Task();
    this.timers.push([seconds, t]);
    return t;
  }
  sound(name, at, o) {
    this.ctx.audio.play(name, { at, ...o });
  }
  put(x, y, z, s) {
    this.o.set(x, y, z);
    this.s = s;
    this.frame.position.copy(this.o);
    this.frame.scale.setScalar(s);
    this.frame.updateMatrixWorld(true);
  }

  // ---- on the stairs --------------------------------------------------------------------------------------
  sit() {
    const { b } = this,
      a = AISLES[STAIR];
    this.outside = false;
    this.owner++;
    this.way();
    this.put(...this.place(SEAT, rowAt(LOWER - 1, a).y), INDOORS);
    b.floor = () => 0;
    b.stop();
    b.place(0, 0, a + PI + DOME.h);
    b.sat = b.satTo = 1;
    b.joyTo = 0.55;
    b.gapeTo = 0.32;
    this.level = 0;
    this.gone = this.goneTo = 0;
    this.busy = false;
    this.fresh = true; // the tongue still has to be laid out
  }
  /** On his stair, so far from the middle of the Dome and so high above the ground. */
  place(r, y) {
    const a = AISLES[STAIR];
    return toWorld([sin(a) * r + cos(a) * BESIDE, y, cos(a) * r - sin(a) * BESIDE]);
  }
  /** The way for the tongue: down the stairs, over the wall round the floor, and while the ice is there (no other use has the cup) up the box and the cup. */
  way() {
    const cup = this.ctx.dome.use === 'hockey';
    if (this.floor && this.cup === cup) return;
    this.cup = cup;
    const a = AISLES[STAIR],
      top = rowAt(LOWER - 1, a).y,
      line = [
        [SEAT + 0.1, top + 0.003],
        [SEAT, top + 0.003],
      ],
      marks = [],
      go = (r, y, ...way) => line.push(...way.map(([p, q]) => [r + p, y + q]));
    for (let i = LOWER - 1; i >= 0; i--) {
      const { r, y } = rowAt(i, a),
        up = i ? y - rowAt(i - 1, a).y : 0;
      go(r, y, [0.05, 0.003]);
      marks.push(line.length);
      if (i) go(r, y, [0.002, 0.004], [-0.058, 0.004 - up * 0.333], [-0.114, 0.004 - up * 0.667], [-0.155, 0.003 - up]);
      else go(r, y, [0.012, 0.006], [0.004, 0.03], [-0.001, 0.058], [-0.024, 0.058], [-0.028, 0.03], [-0.031, -0.036]); // the wall is a hand wide
    }
    const { r } = rowAt(0, a);
    go(r, FLOOR.y, [-0.056, 0.1], [-0.066, 0.058], [-0.11, 0.053], [-0.122, 0.014], [-0.16, 0.009]);
    if (cup)
      go(CUP.r, FLOOR.y, [CUP.box + 0.02, 0.009], [CUP.box + 0.007, 0.02], [CUP.box + 0.005, 0.088], [CUP.box - 0.008, CUP.top + 0.006], [0.043, CUP.top + 0.007], [0.0365, CUP.top + 0.018], [0.033, CUP.top + 0.04], [0.0295, CUP.top + 0.06]); // prettier-ignore
    else go(1.46, FLOOR.y, [0, 0.003]);
    this.floor = floorLine(
      line.map((p) => this.place(...p)),
      marks,
    );
  }
  /** How much tongue it takes. */
  get length() {
    const { tongue: t, floor: f } = this,
      l = LENGTHS[this.level];
    if (this.outside) return l.outside;
    if (l.steps === 0) return 0.02;
    return t.hang - t.from + (l.cup ? f.a[f.n - 1] : f.marks[l.steps - 1] + (l.steps < 5 ? 0.1 : 0.17));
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
      self.you = true;
      b.joyTo = 0.1;
      if (self.outside) {
        // whatever he was about to do: this comes first
        b.stop();
        const c = self.cam.position;
        yield b.turn(atan2(c.x - b.x, c.z - b.z));
      }
      self.sound('rope', self.mouth, { gain: 0.5, rate: 1.9, caption: 'Shlup' });
      yield tongue.pull(ctx.calm ? 0.6 : 1);
      if (me !== self.owner) return;
      b.gapeTo = 0;
      self.sound('pop', self.mouth, { gain: 0.4, rate: 0.7, caption: '' });
      yield gulp(b);
      const side = self.r() < 0.5 ? 1 : -1;
      yield ponder(b, 1.35, side);
      yield ponder(b, 1.05, -side);
      if (me !== self.owner) return;
      self.way();
      self.level = (self.level + 1) % LENGTHS.length;
      if (LENGTHS[self.level].cup && !self.cup && !self.outside) self.level++;
      const all = LENGTHS[self.level].steps !== 0;
      b.joyTo = 1;
      b.gapeTo = 0.5;
      yield self.rest(0.22);
      if (all) self.sound('hound.bark', self.mouth, { gain: 0.7, caption: 'One bark, large and friendly' });
      yield tongue.roll(self.length, () => self.sound('flapjack', tongue.end, { gain: 0.45, caption: '' }));
      if (me !== self.owner) return;
      b.gapeTo = 0.32;
      if (!self.outside && LENGTHS[self.level].cup) {
        self.sound('chime', tongue.end, { gain: 0.4, rate: 1.5, caption: 'Silver, touched by something wet' });
        if (ctx.memory.once('hound-cup'))
          ctx.say('You may lift the cup once you have won it. Nobody ever said a word about licking.', { kind: 'note' });
        yield tongue.lick(2.6);
      }
      if (!all) {
        // that was all of it. He is as surprised as you are
        b.joyTo = 0.15;
        yield ponder(b, 1.5, -side);
      }
      self.sound('hound.pant', self.mouth, { gain: 0.6, caption: 'The hound pants, very pleased' });
      yield self.rest(self.outside ? 3.2 : 1.6);
      if (me !== self.owner) return;
      b.joyTo = 0.6;
      self.busy = false;
    });
  }

  // ---- his night ------------------------------------------------------------------------------------------
  /** Out for his rounds: from the doors of the Dome, or, if the evening is older than the page, already somewhere on his way. */
  walk() {
    const { b, ctx, r } = this;
    if (this.outside) return;
    const me = ++this.owner,
      self = this,
      s = OUTDOORS,
      names = Object.keys(ROUND);
    let last = this.begun > 5 ? 'doors' : names[Math.floor(r() * names.length)];
    this.outside = true;
    this.level = 0;
    this.busy = false;
    this.put(0, 0, 0, s);
    b.floor = (x, z) => ctx.terrain.heightAt(x * s, z * s) / s;
    this.paths.reset();
    const [x, z] = this.paths.nearest(ROUND[last][0], ROUND[last][1]) || ROUND[last];
    b.place(x / s, z / s, ROUND[last].length > 2 ? atan2(ROUND[last][2] - x, ROUND[last][3] - z) : 0);
    b.sat = b.satTo = 0;
    b.joyTo = 0.6;
    b.gapeTo = 0.32;
    this.tongue.set(this.length);
    this.gone = this.begun > 5 ? 1 : 0;
    this.goneTo = 0;
    return play(function* () {
      const mine = () => me === self.owner,
        been = [last];
      while (mine()) {
        yield* self.greet(ROUND[last], mine);
        if (!mine()) return;
        // on to somebody he has not seen for a while, and rather to a neighbour than to the other end of the plaza
        const free = names.filter((n) => !been.includes(n)),
          far = (n) => hypot(ROUND[n][0] - b.x * s, ROUND[n][1] - b.z * s);
        last = free.sort((p, q) => far(p) - far(q))[r() < 0.72 ? 0 : Math.min(1, free.length - 1)];
        been.push(last);
        if (been.length > 3) been.shift();
        yield* self.go(ROUND[last][0], ROUND[last][1], mine);
      }
    });
  }
  *go(px, pz, mine) {
    const { b, s, r, paths, tongue } = this;
    b.satTo = 0;
    yield this.rest(0.6);
    if (this.level) {
      // nobody can walk with that
      yield tongue.pull();
      this.level = 0;
      yield tongue.roll(this.length);
    }
    for (let i = 0; i < 6 && mine() && hypot(px - b.x * s, pz - b.z * s) > 0.2; i++) {
      while (this.busy && mine()) yield this.rest(0.4);
      if (!mine()) return;
      const way = paths.find(b.x * s, b.z * s, px, pz) || [[px, pz]];
      this.you = false;
      this.eye.set(way[way.length - 1][0] / s, (this.ctx.terrain.heightAt(px, pz) + 0.3) / s, way[way.length - 1][1] / s);
      b.joyTo = 0.5;
      yield b.follow(
        way.map(([x, z]) => [x / s, z / s]),
        { run: r() < 0.45, pace: r.range(0.88, 1.06) },
      );
    }
  }
  *greet([, , lx, lz], mine) {
    const { b, s, r, ctx, eye } = this;
    while (this.busy && mine()) yield this.rest(0.4);
    if (!mine()) return;
    this.you = lx === undefined;
    const c = this.cam.position;
    if (!this.you) eye.set(lx / s, (ctx.terrain.heightAt(lx, lz) + 0.38) / s, lz / s);
    const e = this.you ? c : eye;
    yield b.turn(this.you ? clamp(atan2(e.x - b.x, e.z - b.z), -0.7, 0.7) : atan2(e.x - b.x, e.z - b.z));
    b.joyTo = 1;
    yield this.rest(0.3);
    if (!this.you) yield sniff(b);
    if (!mine() || this.busy) return;
    if (this.near() < 8) this.sound('hound.bark', this.mouth, { gain: 0.5, rate: 1.05, caption: 'Good evening, says the hound' });
    yield bark(b);
    if (r() < 0.35) yield bow(b);
    b.satTo = 1;
    yield this.rest(1.5);
    if (!mine() || this.busy) return;
    yield paw(b, 2.6, r() < 0.5 ? 1 : -1);
    if (r() < 0.4) yield ponder(b, 1.6, r() < 0.5 ? 1 : -1);
    yield this.rest(r.range(3, 8));
    if (mine() && !this.busy && r() < 0.35) yield shake(b);
    while (this.busy && mine()) yield this.rest(0.4);
  }
  /** Home to his stairs. */
  home() {
    if (!this.outside) return;
    const me = ++this.owner;
    this.goneTo = 1;
    this.rest(1.2).then(() => me === this.owner && this.sit());
  }

  // ---- every frame ----------------------------------------------------------------------------------------
  update(dt) {
    const { ctx, b, frame, tongue } = this,
      c = ctx.camera.position;
    this.begun += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t[0] -= dt) <= 0) {
        this.timers.splice(i, 1);
        t[1].finish(true);
      }
    }
    const { o, s } = this,
      far = hypot(c.x - o.x - b.x * s, c.y - o.y - b.y * s, c.z - o.z - b.z * s),
      clear = ctx.dome.clearness,
      on = this.outside || (far < 26 && (clear > 0.02 || under(c)));
    this.gone = damp(this.gone, this.goneTo, 3, dt);
    if (this.gone < 0.01) this.gone = 0;
    if (on !== frame.visible) frame.visible = tongue.mesh.visible = on;
    if (!on) {
      // whoever sets out for him from the desk, before he can be seen, wants to know where he is
      for (const { at } of this.both) {
        at[0] = o.x + b.x * s;
        at[1] = o.y + (b.y + 0.32) * s;
        at[2] = o.z + b.z * s;
      }
      this.lit = 0;
      return;
    }
    // somebody has opened the roof: how nice
    if (!this.outside && clear > 0.6 && !this.lit) {
      this.lit = 1;
      b.joyTo = 1;
      this.rest(5).then(() => !this.busy && (b.joyTo = 0.6));
    }
    this.cam.position.subVectors(c, o).divideScalar(s);
    this.look(dt);
    b.looks.a.set(this.outside ? 0.1 : 0, this.gone, 0, 0);
    this.real.update(ctx.camera);
    b.update(dt, this.cam);
    b.finish(dt);
    if (this.fresh) {
      tongue.update(dt, b, s, this.floor);
      tongue.set(this.length);
      this.fresh = false;
    }
    tongue.update(dt, b, s, this.outside ? (this.level > 1 ? this.ground() : null) : this.floor, sin(b.h) * b.v * s, cos(b.h) * b.v * s);
    b.spot('head', this.crown ?? (this.crown = [b.J.head.x, b.J.head.y + 0.01, b.J.head.z + 0.04]), this.touch.at);
    for (let i = 0; i < 3; i++) this.touch2.at[i] = tongue.mid[i];
    if (far < 3.4 && !this.busy && (this.breath -= dt) < 0) {
      this.breath = this.r.range(5, 11);
      if (b.gape > 0.2) this.sound('hound.pant', this.touch.at, { gain: 0.35, caption: '' });
    }
  }
  /** Whom he looks at: whoever comes near, and between times the game. */
  look(dt) {
    const { b, r } = this,
      t = b.t;
    if (this.outside || this.busy) {
      b.target = this.you || this.busy ? this.cam.position : this.eye;
      return;
    }
    if (this.near() < 5 && sin(t * 0.31) > -0.55) b.target = this.cam.position;
    else {
      const a = b.h + 0.6 * sin(t * 0.23);
      b.target = this.eye.set(sin(a) * 3, -0.4 + 0.25 * sin(t * 0.17), cos(a) * 3);
    }
    if ((this.next -= dt) < 0 && !b.acts.length) {
      this.next = r.range(9, 22);
      if (r() < 0.35 && this.near() < 6) shake(b);
      else ponder(b, r.range(1.4, 2.4), r() < 0.5 ? 1 : -1);
    }
  }
  /** Outside there are no stairs, only the snow before his paws. Worked out anew when he has moved. */
  ground() {
    const { b, s, ctx } = this,
      x = b.x * s,
      z = b.z * s,
      was = this.stood ?? (this.stood = [9, 9, 9]);
    if (hypot(x - was[0], z - was[1]) + Math.abs(b.h - was[2]) > 0.03) {
      this.stood = [x, z, b.h];
      const fx = sin(b.h),
        fz = cos(b.h);
      this.plain = floorLine(
        [0.02, 0.12, 0.3, 0.5, 0.8].map((d) => [x + fx * d, ctx.terrain.heightAt(x + fx * d, z + fz * d) + 0.004, z + fz * d]),
      );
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
    const rig = makeRig(ctx, { name: 'hound', bones: HOUND_BONES, build: (k) => buildHound(k), lod: [1.5, 5.5], shadowDetail: 1 });
    let hound = null;
    const body = new Quad(ctx, rig, {
      ...HOUND,
      print(q, l) {
        if (!hound?.outside) return;
        const s = hound.s;
        ctx.snow.stamp({ x: l.at.x * s, z: l.at.z * s, r: 0.026 * s, depth: 0.9, h: l.yaw, shape: 'paw', side: l.side });
        if (hound.near() < 3.2 && l.front) hound.sound('step.snow', [l.at.x * s, l.at.y * s, l.at.z * s], { gain: 0.4, rate: 1.1 });
      },
    });
    houndPose(body);
    hound = new Hound(ctx, body, rig);
    let moulds = true;
    hound.off = [
      ctx.bus.on('rota:out', ({ id, out }) => {
        if (id !== 'hound') return;
        if (out) hound.walk();
        else hound.home();
        ctx.bus.emit('touchables');
      }),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => {
        if (hound.shown && strength > 0.35) hound.rest(1.2 + hound.r()).then(() => shake(body));
      }),
    ];
    // on his night he walks along the river, and the river shows it
    body.creature.lods.forEach((m, i) => i && m?.layers.enable(LAYER.REFLECT));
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
