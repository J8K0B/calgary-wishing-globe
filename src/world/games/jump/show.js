import { Matrix4, Sphere, Vector3 } from 'three';
import { compose } from '../../../core/kit.js';
import { angleDelta, clamp, damp, lerp, rng, smoothstep } from '../../../core/random.js';
import { SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { Folk, puppet } from '../../people/folk.js';
import { groundOf, place3, turn3 } from '../../stampede/lib/parts.js';
import { Puppets, onBone } from '../../stampede/lib/puppets.js';
import { NEXT, JUDGES, result } from './build.js';
import { CROWD, EAGLE, JUMPERS } from './cast.js';
import { fly, hop, hurrah, land, perch, ready, row, tuck, wait, watch, wipe } from './poses.js';
import { CABIN, DECK, FAR, RUN, SHORT, START, fall, flight, run } from './shape.js';

// What happens on the hill. Every minute or so somebody comes through the curtain, goes down, flies and lands where one lands. And on the deck stands the Eagle and
// waits, until somebody tells him that it is his turn.
//
//   hill.eagle.go()       it is his turn. Resolves when he has been cheered enough     hill.onStart, .onLanding: called when he makes up his mind, and when both feet are down
//   hill.joy = 0..1       the crowd     hill.cards(seconds)      the judges
const { sin, atan, atan2, hypot, min, max, PI } = Math;

/** One of those who jump. A scene moves him by hand: x, y, z in the frame of the hill, turn, pitch (nose down), roll, pose, u, o. */
class Flyer {
  constructor(hill, i, look) {
    Object.assign(this, {
      hill,
      i,
      look,
      x: 0,
      y: 0,
      z: 0,
      turn: 0,
      pitch: 0,
      roll: 0,
      pose: wait,
      u: 0,
      scale: 1,
      on: false,
      busy: false,
    });
    this.o = { t: 0, pitch: 0, pose: wait };
    this.gen = null;
  }
  play(gen) {
    this.done?.(false);
    this.gen = gen;
    return new Promise((done) => (this.done = done));
  }
  step(dt, t) {
    this.dt = dt;
    this.t = this.o.t = t;
    if (this.gen?.next().done) {
      const { done } = this;
      this.gen = this.done = null;
      done?.(true);
    }
  }
  *over(seconds, fn) {
    for (let a = 0; a < seconds;) {
      a = min(seconds, a + this.dt);
      fn(a / seconds, this.dt);
      yield;
    }
  }
  /** On the run at z. */
  rail(z) {
    this.z = z;
    this.y = run(max(z, RUN.z0)) + 0.007;
    this.pitch = atan(-fall(max(z, RUN.z0)));
  }
  /** On the snow of the hill at (x, z), going the way (dx, dz). */
  snow(x, z, dx = 0, dz = 1) {
    const { ground } = this.hill,
      l = hypot(dx, dz) || 1,
      e = 0.06;
    this.x = x;
    this.z = z;
    this.y = ground(x, z) + 0.028;
    this.pitch = atan2(ground(x - (dx / l) * e, z - (dz / l) * e) - ground(x + (dx / l) * e, z + (dz / l) * e), 2 * e);
  }
  show(pose, u, extra) {
    this.pose = pose;
    this.u = u;
    if (extra) Object.assign(this.o, extra);
  }
  at(up = 0.2) {
    return this.hill.h.world([this.x, this.y + up, this.z]).toArray();
  }
  /** Down the run in so many seconds. */
  *down(seconds) {
    const { audio } = this.hill.ctx,
      z0 = this.z;
    audio.play('ski', { at: this.at(0), gain: 0.4 });
    yield* this.over(seconds, (u) => {
      this.rail(lerp(z0, RUN.z1, u ** 1.85));
      this.show(tuck, smoothstep(0.02, 0.3, u));
    });
  }
  /** Out of the picture: through the gap in the twigs and behind the board, where one takes off one's skis. */
  *leave() {
    const p = [0, 2.62, 0.12, 2.75, 0.28, 2.72, 0.37, 2.54, 0.39, 2.32, 0.48, 2.13, 0.64, 2.08];
    p[0] = this.x;
    p[1] = this.z;
    const q = (o, t) => {
      const n = p.length / 2,
        i = min(n - 2, Math.floor(t * (n - 1))),
        f = t * (n - 1) - i,
        g = (j) => p[clamp(j, 0, n - 1) * 2 + o],
        [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
      return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
    };
    yield* this.over(4.2, (u, dt) => {
      const v = smoothstep(0, 0.12, u) * 0.06 + u * 0.94,
        x = q(0, v),
        z = q(1, v),
        dx = q(0, min(1, v + 0.02)) - x,
        dz = q(1, min(1, v + 0.02)) - z;
      this.snow(x, z, dx, dz);
      if (v < 0.97) this.turn += angleDelta(this.turn, atan2(dx, dz)) * (1 - Math.exp(-dt * 6));
      this.roll = 0;
      this.show(land, 1, { wild: 0 });
      this.scale = this.size * (1 - smoothstep(0.93, 1, u));
    });
    this.on = false;
  }
}
export class Hill {
  constructor(ctx, h) {
    Object.assign(this, { ctx, h, joy: 0, glad: 0, up: 0, shown: 0, next: 16, turn: 0 });
    this.ground = groundOf(ctx, h);
    this.dice = rng('jump:who');
    this.folk = new Folk(ctx, {
      name: 'jump:folk',
      centre: h.world([0, 0.1, 1.1]).toArray(),
      radius: 2.3,
      near: 3.0,
      far: 26,
      people: [EAGLE, ...JUMPERS, ...CROWD].map(({ at: _, scale: __, name: ___, ...look }) => look),
    });
    this.flyers = [EAGLE, ...JUMPERS].map((look, i) => new Flyer(this, i, look));
    for (const f of this.flyers) f.size = 1;
    [this.eagle] = this.flyers;
    this.eagle.go = () => this.eagle.play(this.hero());
    this.waiting();
    this.crowd = CROWD.map(({ at: [x, z], scale = 1 }, i) => {
      const w = h.world([x, 0, z]);
      return {
        i: i + 3,
        x: w.x,
        y: ctx.terrain.heightAt(w.x, w.z) + 0.012,
        z: w.z,
        lx: x,
        lz: z,
        h: z > 3 ? PI - x * 0.5 : atan2(-x, -0.28),
        scale,
        o: { seed: (i * 0.618) % 1, turn: 0, up: 0, joy: 0 },
      };
    });
    this.put = { x: 0, y: 0, z: 0, h: 0, lean: 0, move: skis, t: 0, scale: 1, o: null };
    this.w = new Vector3();
    this.sign = ctx.ink.region('jump:card', 96, 80, (c, { w, h: high }) => {
      c.fillStyle = css('felt');
      c.fillRect(0, 0, w, high);
      c.fillStyle = css('riverBlue');
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      fitText(c, '20', w * 0.84, high * 0.92, SHOW, 400);
      c.fillText('20', w / 2, high * 0.82);
    });
  }
  /** Back on the deck, where he always is. */
  waiting() {
    const e = this.eagle;
    e.done?.(false);
    e.gen = e.done = null;
    e.busy = false;
    this.place();
    e.show(wait, 0);
  }
  place() {
    const e = this.eagle;
    Object.assign(e, { x: DECK.x, y: DECK.y + 0.006, z: DECK.z, turn: -0.12, pitch: 0, roll: 0, scale: e.size, on: true, away: 0 });
  }
  /** Five judges, five cards, one after the other. */
  cards(seconds) {
    this.up = max(this.up, seconds);
    this.board ??= new Puppets(this.ctx, {
      name: 'jump:cards',
      bones: JUDGES.n,
      shadow: false,
      sphere: new Sphere(this.h.world([JUDGES.x, 0, JUDGES.z0 + 0.25]), 0.9),
      build: (k) => {
        for (let i = 0; i < JUDGES.n; i++)
          onBone(k, i, () => {
            k.box(0.004, 0.074, 0.088, { bevel: 0, kind: 'paint', color: 'felt', snow: 0 });
            k.quad(0.086, 0.072, { at: [-0.0025, 0, 0], rot: [0, -PI / 2, 0], kind: 'paint', color: 'felt', ink: this.sign, snow: 0 });
          });
      },
    });
  }
  say(name, line) {
    if (result.name === name && result.line === line) return;
    Object.assign(result, { name, line });
    this.ctx.ink.paint('jump:board');
  }

  // ---- his turn ------------------------------------------------------------------------------------
  *hero() {
    const { ctx } = this,
      e = this.eagle,
      { audio, vapour } = ctx;
    if (e.away || !e.on || e.y < DECK.y - 0.1) this.place();
    e.busy = true;
    // so that he can see something
    yield* e.over(2.1, (u) => e.show(wipe, u));
    vapour.puff({ at: e.at(0.365), count: 4, size: 0.02, spread: 0.05, color: 'canvas', seconds: 1.0, opacity: 0.35 });
    yield* e.over(1.0, (u) => e.show(ready, u));
    const z0 = e.z,
      y0 = e.y,
      tilt = atan(-fall(START.z));
    audio.play('ski', { at: e.at(0), gain: 0.2 });
    yield* e.over(0.85, (u) => {
      const q = smoothstep(0.08, 0.92, u);
      e.x = lerp(DECK.x, 0, q);
      e.z = lerp(z0, START.z, q);
      e.y = lerp(y0, run(START.z) + 0.007, q) + 0.1 * 4 * q * (1 - q);
      e.turn = lerp(-0.12, 0, q);
      e.pitch = tilt * smoothstep(0.3, 1, q);
      e.show(hop, u, { tilt });
    });
    e.x = 0;
    e.rail(START.z);
    ctx.say('Here he comes.', { who: 'announcer', seconds: 2.2, fresh: 1.5 });
    this.onStart?.();
    yield* e.over(1.9, (u) => {
      e.z = START.z + 0.012 * sin(u * 1.9 * 6.5) * smoothstep(0.15, 0.5, u);
      e.show(perch, u * 1.9, { tilt, rock: smoothstep(0.15, 0.5, u) });
    });
    yield* e.down(1.75);
    // and he flies
    audio.play('whoosh', { at: e.at(), gain: 0.3, rate: 0.8 });
    audio.play('crowd.wave', { at: this.h.world([-0.6, 0, 2]).toArray(), gain: 0.35 });
    const p = flight(SHORT, (z) => this.ground(0, z) + 0.028, 0.2),
      o = {};
    yield* e.over(ctx.calm ? 1.3 : 1.7, (u) => {
      p(u, o);
      e.z = o.z;
      e.y = o.y;
      e.pitch = lerp(lerp(atan(-fall(RUN.z1)), -0.16, smoothstep(0, 0.4, u)), this.slope(SHORT), smoothstep(0.55, 1, u));
      e.roll = 0.1 * sin(u * 9) * smoothstep(0, 0.3, u) * smoothstep(1, 0.8, u);
      e.show(row, smoothstep(0, 0.16, u));
    });
    // on both feet
    e.snow(0, SHORT);
    const at = e.at(0);
    audio.play('ski.land', { at, gain: 0.7, caption: 'He is down, on both feet' });
    vapour.puff({ at, count: 12, size: 0.045, spread: 0.24, color: 'snow', seconds: 1.1, opacity: 0.6 });
    this.onLanding?.(e.at(0.2));
    this.joy = 9.5;
    this.say('THE EAGLE', 'loudest cheer of the day');
    this.sheen = 45;
    audio.play('crowd.cheer', { at, gain: 0.8, caption: 'The hill goes wild' });
    yield* e.over(2.3, (u) => {
      const q = 1 - (1 - u) ** 2.1;
      e.snow(0.03 * sin(u * 7) * (1 - u), lerp(SHORT, 2.6, q));
      e.roll = 0.09 * sin(u * 13) * (1 - u);
      e.show(land, min(1, u * 1.3), { wild: smoothstep(1, 0.35, u) * smoothstep(0, 0.06, u) });
      if (u > 0.45) this.cards(7.5 - 2.3 * u);
    });
    audio.play('applause', { at: e.at(), gain: 0.6 });
    this.onStand?.();
    yield* e.over(6.1, (u, dt) => {
      e.snow(0, 2.6);
      e.turn = lerp(0, -0.35, smoothstep(0, 0.1, u));
      e.roll = damp(e.roll, 0, 4, dt);
      e.show(hurrah, u * 6.1, { k: smoothstep(0, 0.05, u) * (1 - 0.75 * smoothstep(0.8, 0.95, u)) });
    });
    e.busy = false;
    this.after(e);
  }
  /** After the applause nobody waits for him any longer: off he goes, and a little later he stands on his deck again. */
  after(e) {
    queueMicrotask(() => {
      if (e.gen) return;
      e.play(
        (function* () {
          yield* e.leave();
          e.away = 1;
          yield* e.over(14, () => {});
          e.away = 0;
          e.hill.waiting();
        })(),
      );
    });
  }

  // ---- the others ----------------------------------------------------------------------------------
  *other(e) {
    const { ctx } = this,
      { audio, vapour } = ctx;
    e.on = true;
    Object.assign(e, { x: 0, turn: 0, roll: 0 });
    yield* e.over(1.3, (u) => {
      e.rail(lerp(CABIN.z + 0.04, START.z, smoothstep(0, 1, u)));
      if (e.z < RUN.z0) e.pitch = 0;
      e.scale = e.size * smoothstep(-0.6, 0.4, u);
      e.show(perch, u, { tilt: e.pitch, rock: 0 });
    });
    yield* e.over(1.6, (u) => e.show(perch, 1 + u, { tilt: e.pitch, rock: 0.4 * smoothstep(0.6, 1, u) }));
    yield* e.down(1.4);
    audio.play('whoosh', { at: e.at(), gain: 0.2 });
    const to = FAR + 0.16 * (this.dice() - 0.5),
      p = flight(to, (z) => this.ground(0, z) + 0.028, 0.21),
      o = {};
    yield* e.over(1.3, (u) => {
      p(u, o);
      e.z = o.z;
      e.y = o.y;
      e.pitch = lerp(lerp(atan(-fall(RUN.z1)), -0.02, smoothstep(0, 0.3, u)), this.slope(to), smoothstep(0.6, 1, u));
      e.show(fly, smoothstep(0, 0.14, u) * smoothstep(1.08, 0.9, u));
    });
    e.snow(0, to);
    audio.play('ski.land', { at: e.at(0), gain: 0.4 });
    vapour.puff({ at: e.at(0), count: 6, size: 0.035, spread: 0.18, color: 'snow', seconds: 0.9, opacity: 0.5 });
    this.joy = max(this.joy, 2.6);
    if (!this.sheen) {
      this.say(e.look.name.toUpperCase(), `${86 + Math.floor(this.dice() * 9)} metres`);
      this.sheen = 9;
    }
    yield* e.over(1.5, (u) => {
      e.snow(0, lerp(to, 2.64, 1 - (1 - u) ** 2));
      e.show(land, min(1, u * 1.4), { wild: 0 });
    });
    yield* e.over(1.6, (u) => e.show(hurrah, u * 1.2, { k: smoothstep(0, 0.2, u) * smoothstep(1, 0.75, u) * 0.8 }));
    yield* e.leave();
  }
  slope(z) {
    return atan2(this.ground(0, z - 0.06) - this.ground(0, z + 0.06), 0.12);
  }

  update(dt, t) {
    const { ctx, folk, h, put } = this,
      far = ctx.camera.position.distanceTo(folk.centre);
    this.joy = max(0, this.joy - dt);
    this.glad = damp(this.glad, this.joy > 0 ? 1 : 0, this.joy > 0 ? 7 : 2, dt);
    // now and then somebody goes, but not while he is at it
    this.next -= dt;
    if (this.next < 0 && !this.eagle.busy) {
      const e = this.flyers[1 + (this.turn++ % 2)];
      if (!e.gen) e.play(this.other(e));
      this.next = 34 + 40 * this.dice();
    }
    if (this.sheen && (this.sheen -= dt) <= 0) {
      this.sheen = 0;
      this.say(NEXT.name, NEXT.line);
    }
    // whoever is in the air, or about to be, is what everybody looks at
    let see = this.eagle.busy ? this.eagle : null;
    for (const e of this.flyers) {
      e.step(dt, t);
      if (e.on && !e.gen) e.show(e.pose, e === this.eagle ? t : e.u);
      if (!see && e !== this.eagle && e.on) see = e;
      this.draw(e, far);
    }
    if (far < 16 || folk.on == null) {
      const sx = see ? see.x : 0.1 * sin(t * 0.2),
        sz = see ? see.z : 1.4 + 0.7 * sin(t * 0.13),
        sy = see ? see.y : this.ground(0, 1.4);
      for (const c of this.crowd) {
        const { o } = c,
          dx = sx - c.lx,
          dz = sz - c.lz,
          idle = see ? 0 : 0.5 * sin(t * 0.23 + o.seed * 40);
        o.turn = damp(o.turn, clamp(angleDelta(c.h, atan2(dx, dz)), -1.2, 1.2) + idle, 5, dt);
        o.up = damp(o.up, atan2(sy - (c.y - h.at.y) - 0.1, hypot(dx, dz) + 0.1), 5, dt);
        o.joy = this.glad * (0.7 + 0.3 * sin(t * 0.9 + o.seed * 20));
        Object.assign(put, { x: c.x, y: c.y, z: c.z, h: h.at.h + c.h, lean: 0, move: watch, t, scale: c.scale, o });
        folk.put(c.i, put);
      }
    }
    folk.update();
    // the judges
    this.up = max(0, this.up - dt);
    if (this.board) {
      this.shown = damp(this.shown, this.up > 0 ? 1 : 0, 6, dt);
      const on = this.shown > 0.01 || this.up > 0;
      this.board.show(on ? (far < 4 ? 2 : 1) : -1);
      this.lift = this.up > 0 ? (this.lift ?? 0) + dt : max(0, min(1.6, this.lift ?? 0) - dt * 2);
      if (on)
        for (let i = 0; i < JUDGES.n; i++) {
          const q = smoothstep(0, 0.35, this.lift - i * 0.22),
            z = JUDGES.z0 + i * JUDGES.step,
            y = this.ground(JUDGES.x, JUDGES.z0) + 0.36 - i * 0.075 + 0.1;
          compose(place3(JUDGES.x - 0.02 - 0.1 * q, y + 0.012 * sin(q * PI), z), turn3(0, 0.0, 0.06 * sin(q * PI * 2)), 1, M);
          this.board.move(i, L.multiplyMatrices(h.matrix, M));
        }
    }
  }
  /** He near by has a face, the others and everybody afar are part of the crowd. */
  draw(e, far) {
    const { ctx, folk, h, put, w } = this,
      near = e === this.eagle && far < 7 && e.on;
    e.o.pose = e.pose;
    e.o.pitch = e.pitch;
    h.world([e.x, e.y, e.z], w);
    if (near) {
      if (!this.one) {
        const { carry, ...look } = EAGLE;
        this.one = puppet(ctx, { name: 'eagle', carry, ...look, lod: [2.6, 7] });
        ctx.scene.add(this.one.root);
      }
      const { root } = this.one;
      root.visible = true;
      root.position.copy(w);
      root.rotation.set(0, h.at.h + e.turn, e.roll, 'YXZ');
      root.scale.setScalar(max(0.001, e.scale * this.one.look.size));
      this.one.act(skis, e.u, e.o);
      this.one.update(ctx.camera);
      folk.hide(e.i);
      return;
    }
    if (e === this.eagle && this.one) this.one.root.visible = false;
    if (!e.on) return void folk.hide(e.i);
    Object.assign(put, { x: w.x, y: w.y, z: w.z, h: h.at.h + e.turn, lean: e.roll, move: skis, t: e.u, scale: e.scale, o: e.o });
    folk.put(e.i, put);
  }
  dispose() {
    this.folk.dispose();
    this.one?.dispose();
    this.board?.dispose();
  }
}
const M = new Matrix4(),
  L = new Matrix4();
/** The pose he is in, on skis that lie as the snow lies. */
const skis = (b, u, o) => {
  o.pose(b, u, o);
  b.root.rx += o.pitch;
};
