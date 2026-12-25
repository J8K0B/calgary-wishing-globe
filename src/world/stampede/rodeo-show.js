import { Matrix4, Quaternion, Euler, Sphere, Vector3 } from 'three';
import { ANCHORS } from '../../core/layout.js';
import { compose } from '../../core/kit.js';
import { TAU, clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { sight } from '../../core/sight.js';
import { flags } from '../../core/flags.js';
import { Joints } from '../creatures/lib/crowd.js';
import { MOVES } from '../people/moves.js';
import { hatOf } from '../people/people.js';
import {
  aboard,
  bell,
  between,
  bows,
  gallops,
  inBarrel,
  leans,
  pulls,
  rim,
  seated,
  speaks,
  tumble,
  vault,
  watches,
} from './rodeo-moves.js';
import { line, put, stand, twelve } from './rodeo-lib.js';
import { Puppets, onBone } from './lib/puppets.js';
import { Cast } from './lib/cast.js';
import { BARREL, BOOTH, CHUTE, CLOWNERY, DIAL, board, chuteGate, hand, ink } from './rodeo.js';
import { NUMBER, PEOPLE, floorOf, wardrobe } from './rodeo-people.js';
import { along } from './rodeo-ride.js';
import { BIT, BONES, HOOF, SEAT, buck, gallop, horse } from './wagons-horse.js';
import { SEGMENTS } from './roper.js';

// Everything that moves in the infield, in one draw call (lib/puppets.js): the bronc and its rider, the roper and his rope, the clown, the announcer, eight people under blankets,
// eleven hats, the middle gate and the hand of the dial. The ride itself is arithmetic (rodeo-ride.js), and so is the rope (roper.js).
//
//   show.update(dt, t)      show.draw()      show.joy, show.cheer(k)      show.hats()  all of them fly, and every one comes down on its own head again
const { sin, cos, PI, atan2, hypot, min, max, floor, abs } = Math;
const { cast: LOOKS, hats: HATS } = wardrobe(),
  NAMES = Object.keys(BONES),
  BRONC = 0,
  GATE = NAMES.length,
  HAND = GATE + 1,
  REIN = HAND + 1,
  PULL = REIN + 1, //    the rope that opens the gate
  ROPE = PULL + 1,
  HAT = ROPE + SEGMENTS,
  MEN = HAT + HATS.length,
  BOARD = MEN + Cast.count(PEOPLE.length), //    "press and hold": it comes up behind the sign
  ALL = BOARD + 1;
const { rider: RIDER, roper: ROPES, clown: FOOL, announcer: VOICE, gateman: PULLS, leaner: LEANS } = NUMBER;

const _q = new Quaternion(),
  _r = new Quaternion(),
  _e = new Euler(0, 0, 0, 'YXZ'),
  _m = new Matrix4(),
  _n = new Matrix4(),
  _a = new Vector3(),
  _b = new Vector3(),
  _s = new Vector3();
const B = Object.fromEntries(NAMES.map((n, i) => [n, BRONC + i]));

export class Life {
  constructor(ctx, ride, roper) {
    this.ctx = ctx;
    this.ride = ride;
    this.roper = roper;
    const at = ANCHORS.rodeo,
      y = ctx.terrain.heightAt(at.x, at.z);
    this.at = { ...at, y };
    this.matrix = compose([at.x, y, at.z], [0, at.h, 0], 1, new Matrix4());
    this.c = cos(at.h);
    this.s = sin(at.h);
    this.ground = (x, z) => ctx.terrain.heightAt(at.x + x * this.c + z * this.s, at.z - x * this.s + z * this.c) - y;
    const I = ink(ctx);
    this.cast = new Cast(() => this.p, MEN, LOOKS.map((l, i) => (i === ROPES ? { ...l, carry: { foreL: coil } } : i === FOOL ? { ...l, carry: CLOWNERY } : l))); // prettier-ignore
    this.p = new Puppets(ctx, {
      name: 'rodeo:life',
      bones: ALL,
      sphere: new Sphere(this.world(0, 0.4, 0.05, new Vector3()), 1.75),
      build: (k) => {
        horse(k, B, { coat: 'gold', gear: 'bronc', color: 'turquoise', trim: 'canvas', seed: 5 });
        onBone(k, GATE, () => chuteGate(k, I.number(1)));
        onBone(k, HAND, () => hand(k));
        onBone(k, BOARD, () => board(k, I));
        for (const i of [REIN, PULL]) onBone(k, i, () => cord(k, 0.0036, 'canvas'));
        for (let i = 0; i < SEGMENTS; i++) onBone(k, ROPE + i, () => cord(k, k.d === 2 ? 0.0036 : 0.0046, 'ember', 0.1));
        HATS.forEach(({ look }, i) => onBone(k, HAT + i, () => hatOf(k, look)));
        this.cast.build(k);
      },
    });
    this.p.show(-1);
    this.joints = new Joints({ bones: BONES });
    this.other = new Joints({ bones: BONES });
    this.out = new Float32Array(NAMES.length * 16);
    this.base = new Float64Array(12);
    this.step = 0; //      strides of the bronc
    this.legs = 0; //      how much it walks: 0 stands
    this.thud = 0; //      it has just come down
    this.bucks = 0; //     how much of it is bucking
    this.gate = { a: 0, v: 0 };
    this.board = { a: 0, v: 0, turn: 0 };
    this.dial = 0;
    this.joy = 0; //       of everybody who watches
    this.glad = 0; //      seconds of cheering that are left
    this.beat = 0; //      0..1 they clap in time
    this.sight = null; //  something in the air that everybody has to look at
    this.duck = { is: 0, for: 0 };
    this.shrug = 0;
    this.pull = 0;
    this.nod = 0;
    this.talk = 0;
    this.flying = HATS.map(() => ({ t: -1, long: 3, high: 0.5, wait: 0, turns: 2, side: 0, late: 0 }));
    this.seat = [0, 0, 0];
    this.hoof = [0, 0, 0];
    this.foot = [0, 0];
    this.arg = {};
    this.time = 0;
    this.away = 9;
    this.shown = false;
    this.fallen = new Vector3();
    this.were = PEOPLE.map((q) => {
      const [x, z] = q.at;
      return { at: this.world(x, floorOf(q, this.ground), z, new Vector3()), h: at.h + q.h, face: 0 };
    });
    this.eye = new Vector3();
    this.bronc = { at: new Vector3(), h: 0, pitch: 0 };
    this.middle = this.world(0.1, 0.25, -0.1, new Vector3());
  }
  /** From the frame of the infield into the world. */
  world(x, y, z, out) {
    return out.set(x, y, z).applyMatrix4(this.matrix);
  }
  /** Everybody is glad for so many seconds. */
  cheer(seconds = 4) {
    this.glad = max(this.glad, seconds);
  }
  /** All the hats go up, like snowflakes that have changed their mind, and come down each on its own head. */
  hats(only = () => true) {
    this.flying.forEach((f, i) => {
      const { crowd } = PEOPLE[HATS[i].who];
      if (HATS[i].who === RIDER || !only(PEOPLE[HATS[i].who])) return; // he waves with his
      f.t = 0;
      f.wait = 0.04 * ((i * 5) % 11) + (crowd ? 0.1 : 0);
      f.long = 2.9 + 0.13 * ((i * 7) % 9);
      f.high = 0.42 + 0.045 * ((i * 4) % 9);
      f.turns = 2 + (i % 3);
      f.side = 0.05 + 0.02 * (i % 4);
    });
  }
  /** The clown: into the barrel, and the hat stays where it was for a moment. */
  dive(seconds = 1.6) {
    this.duck.for = seconds;
    const i = HATS.findIndex((h) => h.who === FOOL),
      f = this.flying[i];
    if (f.t < 0) Object.assign(f, { t: 0, wait: 0, long: 1.1, high: 0.05, turns: 0, side: 0, hover: true });
  }

  update(dt, t) {
    const { ctx, ride } = this;
    this.time = t;
    this.eye.copy(ctx.camera.position);
    this.away = max(0, hypot(this.eye.x - this.middle.x, this.eye.y - this.middle.y, this.eye.z - this.middle.z) - 1.1);
    // from the desk they are pegs in the still mesh
    const piece = ctx.stage?.get?.('rodeo'),
      shown = piece ? piece.shown >= 1 && !piece.hidden : this.away < 14,
      idle = ride.phase === 'wait' && !this.glad && !this.sight;
    if (!shown && !flags.still) {
      if (this.shown) this.p.show(-1);
      this.shown = false;
      if (idle) return;
    } else this.shown = true;
    this.glad = max(0, this.glad - dt);
    const tense = ride.phase === 'ride' ? 0.35 + 0.35 * smoothstep(3, 8, ride.clock) : 0;
    this.joy = damp(this.joy, this.glad > 0 ? 1 : tense, 5, dt);
    this.#horse(dt, t);
    this.#gate(dt);
    this.#board(dt, t);
    this.#rider(dt, t);
    this.#roper(dt, t);
    this.#others(dt, t);
    this.#hats(dt, t);
  }

  // ---- the bronc -----------------------------------------------------------------------------------------------------------------------------
  #horse(dt, t) {
    const { ride, joints: J, other: O, p, ctx } = this,
      { bronc: b } = ride,
      wild = b.way === 'buck' && ride.phase !== 'set';
    this.bucks = damp(this.bucks, wild ? 1 : 0, wild ? 14 : 6, dt);
    const v = abs(b.v),
      f = 0.95 + 0.7 * v,
      want = wild || v < 0.03 ? 0 : clamp(v / f, 0, 1);
    this.legs = damp(this.legs, want, want > this.legs ? 9 : 6, dt);
    const was = this.step;
    this.step += b.moved / max(0.3, this.legs);
    // it stands in the chute and would like to know what is keeping everybody
    const waits = b.way === 'in',
      keen = ride.phase === 'set' ? 1 : waits ? max(0, sin(t * 0.4)) ** 8 * 0.7 : 0,
      j = J.rest();
    gallop(j, this.step, {
      k: this.legs,
      g: 1 - smoothstep(0.7, 0.95, v),
      turn: b.way === 'run' ? 0.35 * min(1, v / 0.5) : 0,
      seed: 0.3,
      time: t,
      fresh: keen,
    });
    if (this.bucks > 0.01) {
      buck(O.rest(), b.u, { k: b.k, twist: b.twist, seed: 0.3 });
      const w = this.bucks;
      for (let i = 0; i < J.list.length; i++)
        for (const c of ['x', 'y', 'z', 'rx', 'ry', 'rz']) J.list[i][c] = lerp(J.list[i][c], O.list[i][c], w);
    }
    this.bronc.pitch = J.b.root.rx + J.b.hips.rx;
    const h = this.at.h + b.h,
      at = this.world(b.x, this.ground(b.x, b.z), b.z, this.bronc.at);
    this.bronc.h = h;
    J.solve(twelve(this.base, at.x, at.y, at.z, h), this.out, 0);
    for (let i = 0; i < NAMES.length; i++) p.matrix(BRONC + i).fromArray(this.out, i * 16);
    p.skeleton.fresh = true;
    J.point('chest', SEAT, this.seat);
    if (!this.shown) return;
    // hooves in the snow: two and two when it bucks, else as it walks
    if (wild && b.k > 0.25) {
      const p0 = this.lastBuck ?? b.u,
        a = p0 - floor(p0),
        c = b.u - floor(b.u);
      for (const [m, l] of [
        [0.44, 2],
        [0.96, 0],
      ]) {
        // prettier-ignore
        if (!(a < m && (c >= m || c < a))) continue;
        for (const i of [l, l + 1]) {
          J.point(HOOF[i][0], HOOF[i][1], this.hoof);
          ctx.snow.stamp({ x: this.hoof[0], z: this.hoof[2], r: 0.026, depth: 1, h, shape: 'hoof', side: i % 2 ? -1 : 1, cloven: false });
          ctx.vapour.puff({ at: this.hoof, count: 3, size: 0.05, spread: 0.2, color: 'snow', seconds: 0.8, opacity: 0.55 });
        }
        ctx.audio.play('horse.hoof', { at: this.hoof, gain: 0.7, rate: l ? 0.86 : 0.74, caption: '' });
        this.thud = l ? 1 : 2; // which hooves came down: hind, fore
      }
      this.lastBuck = b.u;
    } else {
      this.lastBuck = undefined;
      if (this.legs > 0.12 && b.moved) this.#walks(was);
    }
  }
  #walks(was) {
    const { ctx, joints: J } = this;
    for (let l = 0; l < 4; l++) {
      const w = l * 0.25;
      if (floor(this.step - w) === floor(was - w)) continue;
      J.point(HOOF[l][0], HOOF[l][1], this.hoof);
      ctx.snow.stamp({
        x: this.hoof[0],
        z: this.hoof[2],
        r: 0.022,
        depth: 0.8,
        h: this.bronc.h,
        shape: 'hoof',
        side: l % 2 ? -1 : 1,
        cloven: false,
      });
      if (this.away < 5) ctx.audio.play('horse.hoof', { at: this.hoof, gain: 0.3, rate: 0.95 + 0.1 * (l % 2), caption: '' });
    }
  }
  #gate(dt) {
    const g = this.gate,
      { ride, p } = this,
      want = ride.gate ? 1.72 : 0;
    g.v += ((want - g.a) * (ride.gate ? 90 : 22) - g.v * (ride.gate ? 9 : 8)) * min(dt, 0.04);
    g.a += g.v * min(dt, 0.04);
    if (g.a < 0) {
      g.a = 0;
      g.v *= -0.25;
    }
    const y0 = this.ground(0, CHUTE.z - 0.2);
    p.move(GATE, _m.multiplyMatrices(this.matrix, stand(_n, -0.5 * CHUTE.wide + 0.012, y0, CHUTE.z + 0.004, -g.a)));
    // a tug at the rope, and it has done its work
    if (g.a > 0.5) p.hide(PULL);
    else
      p.move(
        PULL,
        line(
          _n,
          this.cast.point(PULLS, 'foreR', [-0.068, 0.18, 0], _a),
          _b.set(CHUTE.wide - 0.03, CHUTE.high - 0.05, 0.012).applyMatrix4(_m),
        ),
      );
    // the hand of the dial: one round is eight seconds
    this.dial = ride.phase === 'made' && ride.t < 2 ? 1 : ride.clock / 8;
    p.move(HAND, _m.multiplyMatrices(this.matrix, stand(_n, DIAL.at[0], y0 + DIAL.at[1], DIAL.at[2] + 0.009, 0, 0, -this.dial * TAU)));
  }

  /** What one has to do, for whoever has just opened the chute. It turns round as soon as he does it. */
  #board(dt, t) {
    const o = this.board,
      { ride, p } = this,
      up = !ride.auto && (ride.phase === 'set' || ride.phase === 'ride') ? 1 : 0,
      s = min(dt, 0.04);
    o.v += ((up - o.a) * 95 - o.v * 11) * s;
    o.a = max(0, o.a + o.v * s);
    if (!up && o.a < 0.02) {
      o.turn = 0;
      return void p.hide(BOARD);
    }
    o.turn = damp(o.turn, ride.holding || (ride.held && ride.phase !== 'ride') ? PI : 0, 11, dt);
    // it would like to be seen
    const waits = up && !ride.holding && !this.ctx.calm ? 1 : 0,
      y = this.ground(0, CHUTE.z - 0.2) + BOOTH.roof + lerp(0.1, 0.238, o.a);
    p.move(
      BOARD,
      _m.multiplyMatrices(this.matrix, stand(_n, 0, y, BOOTH.z + BOOTH.d / 2 - 0.012, o.turn, -0.04, waits * 0.055 * sin(t * 8))),
    );
  }

  // ---- the man on it --------------------------------------------------------------------------------------------------------------------------------
  #rider(dt, t) {
    const { ride, cast, seat, ctx, arg } = this,
      { rider: r, bronc: b } = ride,
      size = cast.people[RIDER].size,
      H = this.at.h,
      up = this.bronc;
    this.nod = damp(this.nod, ride.phase === 'set' && ride.t > 0.75 && ride.t < 1.3 ? 1 : 0, 12, dt);
    let x = seat[0],
      y = seat[1] - 0.165 * size,
      z = seat[2],
      h = up.h,
      lean = 0.55 * up.pitch,
      L = null,
      move;
    arg.p = b.u - floor(b.u);
    arg.k = this.bucks * b.k;
    arg.twist = b.twist;
    arg.nod = this.nod;
    arg.seed = 1;
    arg.wave = ride.phase === 'ride' ? smoothstep(0.1, 0.5, ride.t) : ride.phase === 'made' ? 1 : 0;
    if (r.is === 'up' || r.is === 'leap') {
      move = (j) => aboard(j, t, arg);
      // the hat in his hand goes round over his head once it is his
      if (ride.phase === 'made' && this.bucks < 0.5) move = (j) => { gallops(j, this.step, 0.2); j.armR.rz = -2.5; j.armR.rx = 0.1; j.foreR.rz = 0.55 * sin(t * 6); j.foreR.rx = -0.3; }; // prettier-ignore
    }
    if (r.is === 'leap') {
      const k = clamp(r.t / r.long),
        from = this.world(r.from[0], this.ground(...r.from), r.from[1], _a);
      x = lerp(from.x, x, smoothstep(0, 1, k));
      z = lerp(from.z, z, smoothstep(0, 1, k));
      y = lerp(from.y, y, smoothstep(0, 0.75, k)) + 0.24 * sin(PI * k);
      const ride_ = move;
      move = (j) => between(j, ride_, vault, sin(PI * k));
      lean *= k;
    } else if (r.is === 'air') {
      // the way down. He turns over once, more or less, and arrives sitting
      const k = clamp(r.t / r.long),
        from = this.world(r.from[0], this.ground(...r.from), r.from[1], _a),
        to = this.world(r.to[0], this.ground(...r.to), r.to[1], _b);
      if (r.t <= dt * 1.5) put((this.off ??= [0, 0, 0]), seat[0], seat[1] - 0.165 * size, seat[2]);
      const o = this.off ?? [from.x, from.y, from.z];
      x = lerp(o[0], to.x, k);
      z = lerp(o[2], to.z, k);
      y = lerp(o[1], to.y, k * k) + 0.3 * 4 * k * (1 - k) * (1 - 0.35 * k);
      h = lerp(up.h % TAU, H, smoothstep(0, 1, k));
      lean = -TAU * smoothstep(0.05, 0.95, k);
      const pivot = 0.2 * size; // about his belt, not about his boots
      y += pivot * (1 - cos(lean));
      x -= sin(h) * sin(lean) * pivot;
      z -= cos(h) * sin(lean) * pivot;
      move = (j) =>
        between(
          j,
          (q) => tumble(q, k),
          (q) => seated(q, t, {}),
          smoothstep(0.7, 1, k),
        );
    } else if (r.is === 'down') {
      const to = this.world(r.to[0], this.ground(...r.to), r.to[1], _b),
        s = r.t;
      x = to.x;
      y = to.y - 0.012 * bell(s, 0, 0.05, 0.1, 0.4);
      z = to.z;
      h = H;
      lean = 0;
      const o = { daze: bell(s, 0.1, 0.3, 0.8, 1.3), wave: bell(s, 1.0, 1.35, 3.0, 3.3) };
      move =
        s > 3.35
          ? (j) =>
              between(
                j,
                (q) => seated(q, t, o),
                (q) => MOVES.stand(q, t, {}),
                smoothstep(3.35, 3.88, s),
              )
          : (j) => seated(j, t, o);
    } else if (r.is === 'off') {
      const k = clamp(r.t / r.long),
        to = this.world(r.to[0], this.ground(...r.to), r.to[1], _b);
      x = lerp(x, to.x, k);
      z = lerp(z, to.z, k);
      y = lerp(y, to.y, k * k) + 0.13 * sin(PI * k);
      lean *= 1 - k;
      move = (j) =>
        between(
          j,
          (q) => gallops(q, 0, 0),
          (q) => (k < 0.75 ? vault(q) : MOVES.stand(q, t, {})),
          k < 0.75 ? smoothstep(0, 0.4, k) : 1,
        );
    } else if (r.is === 'bow') {
      const to = this.world(r.to[0], this.ground(...r.to), r.to[1], _b);
      x = to.x;
      y = to.y;
      z = to.z;
      h = lerp(up.h, H + 0.1, smoothstep(0, 0.4, r.t));
      lean = 0;
      move = (j) => bows(j, t, bell(r.t, 0.35, 0.75, 1.2, 1.6), bell(r.t, 1.6, 1.9, 2.6, 2.9));
    } else if (r.is === 'run' || r.is === 'by') {
      const way = H + along(r, r.is === 'by' ? 1 : clamp(r.t / r.long), this.foot),
        [px, pz] = this.foot,
        w = this.world(px, this.ground(px, pz), pz, _a);
      x = w.x;
      y = w.y;
      z = w.z;
      lean = 0;
      h = r.is === 'by' ? lerp(way, H + 0.7, smoothstep(0, 0.4, r.t)) : way;
      move = r.is === 'by' ? (j) => MOVES.stand(j, t, { seed: 0.6 }) : (j) => MOVES.run(j, r.t * 2.1);
      if (r.is === 'run' && this.shown && floor(r.t * 4.2) !== floor((r.t - dt) * 4.2))
        ctx.snow.stamp({ x, z, r: 0.017, depth: 0.7, h, side: floor(r.t * 4.2) % 2 ? 1 : -1 });
    }
    // on a horse one hand has the rein
    if (r.is === 'up') L = put((this.left ??= [0, 0, 0]), 0.012, 0.215, 0.125);
    cast.put(RIDER, { x, y, z, h, lean, move, t, L });
    if (r.is === 'up') {
      cast.point(RIDER, 'foreL', [0.068, 0.18, 0], _a);
      const q = this.joints.point('head', BIT, this.hoof);
      this.p.move(REIN, line(_m, _a, _b.set(q[0], q[1], q[2])));
    } else this.p.hide(REIN);
  }

  // ---- the roper and his rope -----------------------------------------------------------------------------------------------------------------------------
  #roper(dt, t) {
    const { roper: o, cast, p } = this,
      w = this.were[ROPES],
      { size } = cast.people[ROPES];
    o.quiet = this.ride.phase !== 'wait';
    if (o.quiet) o.joy = this.glad > 0 ? this.joy : 0;
    Object.assign(o.base, { x: w.at.x, y: w.at.y, z: w.at.z, h: w.h, size });
    // a slow machine still gets a rope and no knot
    for (let left = min(dt, 0.1); left > 1e-5; left -= 1 / 60) o.update(min(left, 1 / 60));
    const h = w.h + o.turn,
      s = sin(h),
      c = cos(h),
      { pts } = o,
      thick = 1 + 0.9 * o.caught;
    cast.put(ROPES, { x: w.at.x, y: w.at.y, z: w.at.z, h, move: (b) => o.pose(b, t), t, R: o.at, L: o.caught > 0.4 ? o.left : null });
    const at = (i, out) => {
      const x = pts[i * 3] * size,
        z = pts[i * 3 + 2] * size;
      return out.set(w.at.x + x * c + z * s, w.at.y + (pts[i * 3 + 1] + o.y) * size, w.at.z - x * s + z * c);
    };
    at(0, _a);
    for (let i = 0; i < SEGMENTS; i++) {
      at(i + 1, _b);
      p.move(ROPE + i, line(_m, _a, _b, thick));
      _a.copy(_b);
    }
    if (o.land === 1 && this.shown)
      this.ctx.vapour.puff({
        at: [w.at.x, w.at.y + 0.01, w.at.z],
        count: 3,
        size: 0.04,
        spread: 0.12,
        color: 'snow',
        seconds: 0.7,
        opacity: 0.45,
      });
  }

  // ---- everybody else -------------------------------------------------------------------------------------------------------------------------------------------
  /** How far somebody turns the head to see what there is to see: the bronc when it is out, the roper when he is good, else now and then the visitor. */
  #look(i, t) {
    const w = this.were[i],
      out = this.ride.phase !== 'wait' && this.ride.phase !== 'set',
      a = out ? this.bronc.at : this.sight ? this.sight : this.away < 2.5 && sin(t * 0.23 + i * 1.7) > 0.2 ? this.eye : this.were[ROPES].at;
    let d = atan2(a.x - w.at.x, a.z - w.at.z) - w.h;
    d -= TAU * Math.round(d / TAU);
    return clamp(d, -1.15, 1.15);
  }
  #others(dt, t) {
    const { cast, ride, joy } = this,
      near = this.away < 7,
      f = this.ctx.engine.frame;
    this.pull = damp(this.pull, ride.gate && ride.phase === 'ride' && ride.t < 1.2 ? 1 : 0, 9, dt);
    this.talk = damp(this.talk, ride.phase !== 'wait' || sin(t * 0.21) > 0.6 ? 1 : 0, 4, dt);
    this.shrug = damp(this.shrug, ride.phase === 'fell' && ride.t > 1.4 && ride.t < 3.2 ? 1 : 0, 6, dt);
    // the clown goes down when hooves come near, or when somebody pokes at him
    const d = this.duck,
      { bronc: b } = ride,
      close = ride.phase !== 'wait' && b.way !== 'in' && hypot(b.x + sin(b.h) * 0.25 - BARREL[0], b.z + cos(b.h) * 0.25 - BARREL[1]) < 0.44;
    d.for = max(0, d.for - dt);
    d.is = damp(d.is, close || d.for > 0 ? 1 : 0, close || d.for > 0 ? 16 : 6, dt);
    for (let i = 2; i < PEOPLE.length; i++) {
      // whoever is far away moves in every third frame
      if (!near && !flags.still && (f + i) % 3) continue;
      const q = PEOPLE[i],
        w = this.were[i],
        seed = (q.look.seed * 0.618) % 1;
      w.face = damp(w.face, this.#look(i, t), near ? 4 : 9, dt);
      const o = (w.o ??= { seed });
      o.look = w.face;
      o.joy = q.crowd ? clamp(joy * 1.25 - 0.3 * seed) : this.glad > 0 ? joy : 0;
      let move = watches;
      if (q.crowd) o.clap = max(this.beat, clamp(joy * 2 - 0.4), ride.phase === 'fell' && ride.t > 2 ? 0.9 : 0) * (1 - o.joy);
      else if (i === FOOL) {
        o.down = d.is;
        o.shrug = this.shrug;
        move = inBarrel;
      } else if (i === VOICE) {
        o.talk = this.talk;
        move = speaks;
      } else if (i === PULLS) {
        o.pull = this.pull;
        move = pulls;
      } else if (i === LEANS) move = leans;
      let e = i === LEANS ? RAIL : i === VOICE ? MIC : null;
      if (i === FOOL && max(joy * (this.glad > 0), this.shrug) < 0.1) e = [rim(1, d.is, RIMS[0]), rim(-1, d.is, RIMS[1])];
      cast.put(i, {
        x: w.at.x,
        y: w.at.y,
        z: w.at.z,
        h: w.h,
        move,
        t: t + seed * 20,
        o,
        L: e && e[0],
        R: e && (o.joy < 0.3 || i === VOICE) ? e[1] : null,
      });
    }
  }
  // ---- hats ----------------------------------------------------------------------------------------------------------------------------------------------------------
  #hats(dt) {
    const { cast, p, ride } = this;
    HATS.forEach(({ who }, i) => {
      const f = this.flying[i],
        size = cast.people[who].size,
        head = cast.frame(who, 'head', _m);
      if (f.t >= 0) {
        f.wait -= dt;
        if (f.wait <= 0) f.t += dt / f.long;
        if (f.t >= 1) {
          f.t = -1;
          f.hover = false;
        }
      }
      if (who === RIDER) {
        // in his hand while he waves and bows, else where it belongs. When he falls it takes a little longer than he does
        const r = ride.rider,
          held = (ride.phase === 'made' && r.is === 'up' && this.bucks < 0.5 ? 1 : 0) || r.is === 'bow' ? 1 : 0;
        this.held = damp(this.held ?? 0, held, 9, dt);
        if (r.is === 'air' && r.t < 0.1 && f.t < 0) Object.assign(f, { t: 0, wait: 0, long: 2.1, high: 0.36, turns: 3, side: 0.06 });
        if (this.held > 0.01) {
          cast.point(who, 'foreR', [-0.07, 0.165, 0.01], _b);
          _a.set(0, 0.4, 0).applyMatrix4(head).lerp(_b, this.held);
          _q.setFromRotationMatrix(_n.extractRotation(head));
          _r.setFromEuler(_e.set(0.5, this.at.h, -0.9, 'YXZ'));
          return void p.move(HAT + i, hatAt(_m, _a, _q.slerp(_r, this.held), size));
        }
      }
      if (f.t < 0 || f.wait > 0) return void p.move(HAT + i, head);
      const s = f.t;
      _a.set(0, 0.4, 0).applyMatrix4(head); // where it will be wanted
      _q.setFromRotationMatrix(_n.extractRotation(head));
      if (f.hover) {
        // he is gone, and it has not noticed yet
        if (s < 0.05) (f.from ??= new Vector3()).copy(_a);
        const drop = smoothstep(0.55, 0.8, s);
        _a.y = lerp(f.from.y + 0.03 * smoothstep(0, 0.2, s), _a.y, drop * drop);
        return void p.move(HAT + i, hatAt(_m, _a, _q, size));
      }
      const rise = 1 - (1 - min(1, s / 0.42)) ** 2,
        sink = smoothstep(0.42, 1, s),
        swing = sin(s * 9 + i) * f.side * sin(PI * s);
      _a.x += swing;
      _a.z += cos(s * 7 + i * 2) * f.side * sin(PI * s);
      _a.y += f.high * rise * (1 - sink);
      _r.setFromEuler(
        _e.set(
          0.55 * sin(s * 11 + i) * sin(PI * s),
          this.at.h + f.turns * TAU * (1 - (1 - s) ** 1.6),
          0.5 * cos(s * 8 + i) * sin(PI * s),
          'YXZ',
        ),
      );
      p.move(HAT + i, hatAt(_m, _a, _q.slerp(_r, smoothstep(0, 0.12, s) * (1 - smoothstep(0.86, 1, s))), size));
    });
  }

  draw() {
    const { ctx, p, shown } = this;
    if (!shown) return;
    const s = sight(ctx),
      bias = ctx.quality.s.lodBias,
      from = s.eye.distanceTo(this.middle) - 1.1,
      level = from < 2.4 * bias ? 2 : from < this.p.reach ? 1 : 0;
    if (p.detail !== level) p.show(level);
  }
  dispose() {
    this.p.dispose();
  }
}
/** Where two hands lie on the top rail, in the frame of him who leans on it. The announcer has one at the microphone, and the other one talks. */
const RAIL = [[0.05, 0.228, 0.128], [-0.05, 0.228, 0.118]], // prettier-ignore
  MIC = [null, [0.004, 0.196, 0.092]],
  RIMS = [[0, 0, 0], [0, 0, 0]]; // prettier-ignore
/** A hat whose middle is at `at`. Hats are built where they sit on a head, 0.4 above the ground. */
const hatAt = (m, at, q, size) => m.compose(at, q, _s.setScalar(size)).multiply(_n.makeTranslation(0, -0.4, 0));
/** One piece of a rope: from 0 to 1 along z. */
const cord = (k, r, color, glow = 0) => k.tube([[0, 0, 0], [0, 0, 1]], r, { straight: true, seg: k.d === 2 ? 8 : 5, caps: false, exact: true, kind: 'cloth', color, glow, snow: 0 }); // prettier-ignore
/** What is left of the rope hangs in his other hand. */
const coil = (k, b) => {
  for (let i = 0; i < (k.d === 2 ? 4 : 2); i++)
    k.tube(
      Array.from({ length: 14 }, (_, j) => {
        const a = (j / 14) * TAU;
        return [0.068 + 0.004 * i + sin(a) * 0.006, 0.16 + cos(a) * (0.031 - 0.002 * i), 0.006 * i + sin(a) * 0.026];
      }),
      0.0034,
      { closed: true, seg: 5, steps: k.d === 2 ? 22 : 14, kind: 'cloth', color: 'ember', glow: 0.1, snow: 0, ...b },
    );
};
