// The fortune-teller at the entrance of the midway: an old rodeo announcer behind glass, and the gopher who hands out his cards (fortune.js).
//   ctx.fortune.draw({ number })     he wakes, lets his hand wander over the cards, thinks, and a card slides out. Resolves when it is there to be read.
//                                    The number, whatever it is, decides which of the five he taps
//   ctx.fortune.feed()               a card nobody wants goes back into the gopher, who chews it
// A touch, or a pull at the lever, sends `fortune` over the bus and does no more: rites/fortune.system.js decides what is on the card.
import { Matrix4, Sphere, Vector3 } from 'three';
import { compose } from '../../core/kit.js';
import { extend } from '../../core/services.js';
import { TAU, clamp, damp, lerp, noise3, rng, smoothstep } from '../../core/random.js';
import { Puppets, onBone } from './lib/puppets.js';
import { groundOf, place3, turn3 } from './lib/parts.js';
import { bystanders } from './lib/bystanders.js';
import { Glass } from './lib/glass.js';
import { BULBS, CASE, JOINT, SPREAD, cabinet, card, cheek, dealt, foreArm, hat, head, jaw, lever, lids, lit, moustache, pupils, regions, torso, upperArm } from './fortune.js'; // prettier-ignore

const { sin, cos, PI, min, max, abs, sqrt, atan2 } = Math,
  T = CASE.table;
const B = {
  torso: 0,
  head: 1,
  pupils: 2,
  lids: 3,
  lip: 4,
  hat: 5,
  upR: 6,
  foreR: 7,
  upL: 8,
  foreL: 9,
  card: 10,
  dealt: 11,
  lever: 16,
  jaw: 17,
  cheek: 18,
  lit: 20,
  all: 23,
};
/** Where his hands rest. His right is at -x. */
const REST = { R: [-0.062, T + 0.0125, 0.012], L: [0.064, T + 0.0125, 0.008] };
/** The acts: when what happens, in seconds. */
const DRAW = { sweep: 0.75, think: 2.95, pick: 3.75, tap: 4.25, out: 4.55, there: 5.25, bow: 5.5, end: 8.2 },
  FEED = { in: 0.35, chew: 0.95, end: 3.9, bites: 5 };
const pulse = (t, a, b, soft = 0.25) => smoothstep(a, a + soft, t) * (1 - smoothstep(b - soft, b, t));

export default {
  id: 'fortune',
  anchor: 'fortune',
  lod: [2.4, 10],
  static(k, ctx, h) {
    const ground = groundOf(ctx, h),
      ink = regions(ctx);
    k.at([0, ground(0, 0), 0], null, () => cabinet(k, ink, (x, z) => ground(x, z) - ground(0, 0)));
    bystanders(k, [{ at: [0.4, 0, 0.3], h: PI + 0.9, seed: 77, as: 'winter', topColor: 'amber', scale: 0.7 }], ground);
  },

  setup(ctx, h) {
    const ground = groundOf(ctx, h),
      F = new Matrix4().multiplyMatrices(h.matrix, new Matrix4().makeTranslation(0, ground(0, 0), 0)),
      back = F.clone().invert(),
      world = (p) => new Vector3(...p).applyMatrix4(F),
      ink = regions(ctx);
    const p = new Puppets(ctx, {
      name: 'fortune:figure',
      bones: B.all,
      sphere: new Sphere(world([0, 0.42, 0]), 0.5),
      build(k) {
        const parts = [
          torso,
          head,
          pupils,
          lids,
          moustache,
          hat,
          upperArm,
          (q) => foreArm(q, 1),
          upperArm,
          (q) => foreArm(q, -1),
          (q) => card(q, ink),
        ];
        parts.forEach((fn, i) => onBone(k, i, () => fn(k)));
        for (let i = 0; i < 5; i++) onBone(k, B.dealt + i, () => dealt(k, ink));
        onBone(k, B.lever, () => lever(k));
        onBone(k, B.jaw, () => jaw(k));
        for (const i of [0, 1]) onBone(k, B.cheek + i, () => cheek(k));
        BULBS.forEach((_, i) => onBone(k, B.lit + (i % 3), () => lit(k, i)));
      },
    });
    const M = new Matrix4(),
      L = new Matrix4(),
      HEAD = new Matrix4(),
      BODY = new Matrix4();
    const put = (bone, x, y, z, rx = 0, ry = 0, rz = 0, s = 1, parent = F) => {
      compose(place3(x, y, z), turn3(rx, ry, rz), s, L);
      M.multiplyMatrices(parent, L);
      p.move(bone, M);
    };

    // ---- arms: two bones and a target ------------------------------------------------------------------------------------------------
    const S = new Vector3(),
      E = new Vector3(),
      W = new Vector3(),
      d = new Vector3(),
      e = new Vector3(),
      X = new Vector3(),
      Y = new Vector3(),
      Z = new Vector3(),
      up = new Vector3();
    /** A bone from a toward b, its +z as near to `face` as it can be. */
    const along = (bone, a, b, face) => {
      Y.subVectors(b, a).normalize();
      X.crossVectors(Y, face).normalize();
      Z.crossVectors(X, Y);
      L.makeBasis(X, Y, Z).setPosition(a);
      p.move(bone, M.multiplyMatrices(F, L));
    };
    /** up1: 0 for a hand on the table, 1 for one that is raised, with its elbow down. */
    function arm(side, target, up1 = 0) {
      const { upper: a, fore: b, shoulder: q } = JOINT;
      S.set(side * q[0], q[1] - JOINT.body[1], q[2] - JOINT.body[2]).applyMatrix4(BODY);
      d.subVectors(W.set(...target), S);
      const reach = min(d.length(), (a + b) * 0.995);
      d.normalize();
      W.copy(S).addScaledVector(d, reach);
      // elbows point outward and down
      e.set(side * lerp(0.95, 0.42, up1), lerp(-0.55, -1, up1), lerp(-0.35, 0.1, up1));
      e.addScaledVector(d, -e.dot(d)).normalize();
      const c = clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1);
      E.copy(S)
        .addScaledVector(d, a * c)
        .addScaledVector(e, a * sqrt(1 - c * c));
      const n = side < 0 ? B.upR : B.upL;
      along(n, S, E, up.set(0, 1, 0.2));
      along(n + 1, E, W, up.set(side * 0.7 * up1, 1 - up1, up1 * 0.5));
    }

    // ---- his state: everything has a target and goes there in its own time --------------------------------------------------------------
    const dice = rng('fortune');
    const s = { sleep: 1, yaw: 0, pitch: 0.3, roll: 0, look: [0, 0], lift: 0, blink: 0, wait: 3, R: [...REST.R], L: [...REST.L], lean: 0, turn: 0, lip: 0, jaw: 0, out: 0, puff: [0, 0], lever: 0, on: 0, laugh: 0, heed: 0, rest: 0, peek: 12 }; // prettier-ignore
    const eye = new Vector3(),
      grip = { on: false, y0: 0, k: 0, sent: false, tug: 0 }, //      a hand on the lever
      sunk = [0, 0, 0, 0, 0];
    let act = null,
      light = null,
      shown = false; // a card is out
    const say = (name, o) => ctx.audio.play(name, { at: at.toArray(), ...o });
    const at = world([0, 0.42, 0]),
      slot = world([JOINT.mouth[0], JOINT.mouth[1], JOINT.mouth[2] + 0.03]);

    /** Begin an act; it ends by itself, or when the next one begins. */
    function begin(kind, o = {}) {
      act?.done(false);
      let done;
      const promise = new Promise((r) => (done = r));
      act = { kind, t: 0, done, promise, ...o };
      s.rest = 0;
      light ??= ctx.lights.glow();
      return promise;
    }
    function draw({ number = Math.floor(ctx.clock.daily('fortune') * 100) } = {}) {
      if (act?.kind === 'draw' && act.t < DRAW.there) return act.promise;
      shown = false;
      say('fortune.wake', { gain: 0.6, caption: 'The old announcer clears his throat' });
      return begin('draw', { pick: ((Math.floor(number) % 5) + 5) % 5 });
    }
    function feed() {
      if (act?.kind === 'feed') return act.promise;
      say('paper', { gain: 0.4, caption: 'The gopher takes the card back' });
      return begin('feed', { bite: 0 });
    }
    /** At `when` in the act that runs, once. */
    const once = (was, when, fn) => was < when && act.t >= when && fn();

    function play(dt) {
      const to = { R: REST.R, L: REST.L, yaw: 0, pitch: 0.06, roll: 0, turn: 0, lean: 0, lookX: 0, lookY: 0, jaw: 0, lever: 0, lift: 0 };
      if (!act) return to;
      const was = act.t;
      act.t += dt;
      const { t } = act;
      if (act.kind === 'draw') {
        const c = SPREAD[act.pick];
        // the hand wanders over the cards and back, and his eyes go with it
        const u = clamp((t - DRAW.sweep) / (DRAW.think - DRAW.sweep)),
          w = sin(u * PI * 1.5 - PI / 2) * (1 - 0.25 * u),
          sweep = pulse(t, DRAW.sweep, DRAW.think + 0.15, 0.4);
        const hand = [lerp(-0.082, 0.062, w * 0.5 + 0.5), T + 0.038 + 0.004 * sin(t * 9), 0.052 + 0.012 * cos(w * 1.4)];
        to.R = mix3(to.R, hand, sweep);
        to.turn = 0.34 * (w * 0.5 + 0.5) * sweep;
        to.lean = 0.12 * sweep;
        to.yaw = 0.42 * w * sweep;
        to.pitch += 0.26 * sweep;
        // he thinks, and turns the end of his moustache
        const think = pulse(t, DRAW.think, DRAW.pick + 0.1, 0.32);
        to.L = mix3(to.L, [0.071, 0.388, 0.018 + 0.003 * sin(t * 14)], think);
        to.roll += 0.2 * think;
        to.pitch -= 0.24 * think;
        to.lookY += 0.0024 * think;
        to.lookX += 0.0014 * think;
        // that one
        const pick = pulse(t, DRAW.pick, DRAW.tap + 0.5, 0.3),
          tap = pulse(t, DRAW.tap - 0.12, DRAW.tap + 0.12, 0.1);
        to.R = mix3(to.R, [c[0] - 0.006, T + 0.036 - 0.022 * tap, c[1] - 0.03], pick);
        to.turn = lerp(to.turn, 0.12 + c[0] * 3.2, pick);
        to.lean = lerp(to.lean, 0.17, pick);
        to.yaw = lerp(to.yaw, c[0] * 4, pick);
        to.pitch += 0.3 * pick;
        for (let i = 0; i < 5; i++)
          sunk[i] = i === act.pick ? smoothstep(DRAW.tap, DRAW.tap + 0.45, t) * (1 - smoothstep(DRAW.end - 0.6, DRAW.end, t)) : 0;
        once(was, DRAW.tap, () => say('coin.land', { gain: 0.2, rate: 0.7 }));
        // the gopher hands it out
        to.lever = pulse(t, DRAW.tap, DRAW.there, 0.28);
        to.jaw = pulse(t, DRAW.out - 0.15, DRAW.there + 0.05, 0.16);
        once(was, DRAW.out, () => {
          shown = true;
          say('card', { at: slot.toArray(), gain: 0.5, caption: 'A card slides out of the gopher' });
        });
        once(was, DRAW.there, () => act.done(true));
        // his hat for whoever got it
        const bow = pulse(t, DRAW.bow, DRAW.end - 0.4, 0.4);
        to.R = mix3(to.R, [-0.061, 0.452, -0.006], bow);
        to.lift = bow * pulse(t, DRAW.bow + 0.45, DRAW.end - 0.8, 0.3);
        to.pitch += 0.1 * to.lift;
        if (t > DRAW.end) act = null;
      } else {
        // he looks down at the gopher, and laughs into his moustache
        const chew = pulse(t, FEED.chew, FEED.end - 0.5, 0.15),
          c = (t - FEED.chew) * (ctx.calm ? 1.2 : 1.9),
          bite = Math.floor(c);
        to.pitch += 0.5 * pulse(t, 0, FEED.end, 0.4);
        to.lean = 0.16 * pulse(t, 0, FEED.end, 0.5);
        s.laugh = pulse(t, FEED.chew + 0.5, FEED.end, 0.4);
        to.jaw = max(pulse(t, 0.05, FEED.chew, 0.15), chew * (0.5 - 0.5 * cos(c * TAU)) * 0.8);
        s.puff[0] = chew * max(0, sin(c * PI)) * 0.9;
        s.puff[1] = chew * max(0, -sin(c * PI)) * 0.9;
        once(was, FEED.in, () => (shown = false));
        if (chew > 0.5 && bite > act.bite && bite <= FEED.bites) {
          act.bite = bite;
          say('paper', {
            at: slot.toArray(),
            gain: 0.24,
            rate: 1.3 + 0.1 * (bite % 3),
            caption: bite === 1 ? 'Crunch, crunch' : undefined,
          });
          ctx.vapour.puff({ at: slot.toArray(), count: 2, size: 0.007, spread: 0.035, color: 'paper', seconds: 0.7, opacity: 0.9 });
        }
        once(was, FEED.end - 0.35, () => say('pop', { at: slot.toArray(), gain: 0.35, rate: 0.62, caption: 'The gopher burps' }));
        if (t > FEED.end) {
          act.done(true);
          act = null;
          s.puff[0] = s.puff[1] = s.laugh = 0;
        }
      }
      return to;
    }

    function pose(dt, t) {
      const to = play(dt),
        slow = ctx.calm ? 0.6 : 1,
        busy = !!act;
      // somebody at the glass wakes him, slowly; alone he nods off again
      eye.copy(ctx.camera.position).applyMatrix4(back);
      const far = eye.distanceTo(at0),
        seen = far < 2.1 && eye.z > 0.2 && ctx.view.inside;
      s.heed = damp(s.heed, seen ? 1 : 0, seen ? 1.6 : 0.5, dt);
      if (busy || s.heed > 0.5) s.rest = 0;
      else s.rest += dt;
      const awake = busy || (s.heed > 0.5 && !(s.rest > 7)) || s.rest < 7;
      s.sleep = damp(s.sleep, awake ? 0 : 1, awake ? (busy ? 6 : 1.7) : 0.7, dt);
      // asleep he opens one eye now and then
      s.peek -= dt;
      if (s.peek < -2.2) s.peek = 16 + dice() * 26;
      const peek = s.sleep > 0.8 && s.peek < 0 ? pulse(-s.peek, 0, 2.2, 0.35) : 0;
      // his eyes follow whoever stands there
      if (!busy && s.heed > 0.05) {
        const yaw = clamp(atan2(eye.x, max(0.05, eye.z + 0.05)), -0.75, 0.75) * s.heed,
          pitch = clamp(-atan2(eye.y - 0.44, max(0.1, eye.z)), -0.35, 0.5) * s.heed;
        to.yaw = yaw * 0.7;
        to.pitch = 0.04 + pitch * 0.6;
        to.lookX = yaw * 0.0032;
        to.lookY = -pitch * 0.0028;
        to.roll = 0.05 * sin(t * 0.31);
      }
      const breath = sin(t * (1.5 - 0.6 * s.sleep));
      const q = 1 - Math.exp(-7 * slow * dt),
        soft = 1 - Math.exp(-5.5 * slow * dt);
      s.yaw += (to.yaw * (1 - s.sleep) + s.sleep * 0.1 - s.yaw) * soft;
      s.pitch += (lerp(to.pitch, 0.5 + 0.02 * breath, s.sleep) - s.pitch) * soft;
      s.roll += (lerp(to.roll, 0.16, s.sleep) - s.roll) * soft;
      s.look[0] += (to.lookX - s.look[0]) * q;
      s.look[1] += (to.lookY - s.look[1]) * q;
      s.turn += (to.turn - s.turn) * soft;
      s.lean += (to.lean + 0.05 * s.sleep - s.lean) * soft;
      s.lift += (to.lift - s.lift) * q;
      s.jaw += (to.jaw - s.jaw) * (1 - Math.exp(-16 * dt));
      grip.tug = max(0, grip.tug - dt);
      s.lever += (max(to.lever, grip.k, grip.tug > 0 ? 1 : 0) - s.lever) * (grip.on ? 1 - Math.exp(-22 * dt) : q);
      s.out += ((shown ? 1 : 0) - s.out) * (1 - Math.exp(-(shown ? 4.2 : 7) * slow * dt));
      for (let i = 0; i < 3; i++) {
        s.R[i] += (to.R[i] - s.R[i]) * q;
        s.L[i] += (to.L[i] - s.L[i]) * q;
      }
      s.wait -= dt;
      if (s.wait < 0) s.wait = 2.5 + dice() * 4.5;
      const blink = s.wait < 0.16 ? sin((s.wait / 0.16) * PI) : 0,
        shut = clamp(max(s.sleep * 1.05, blink));
      const e = ctx.shaker.energy,
        j = 0.012 * e * (ctx.calm ? 0.2 : 1);

      // body, head, face
      compose(
        place3(j * sin(t * 13), JOINT.body[1] + 0.0012 * breath + s.laugh * 0.0022 * sin(t * 24), JOINT.body[2]),
        turn3(s.lean, s.turn, 0.02 * sin(t * 0.4) * (1 - s.sleep)),
        1,
        BODY,
      );
      p.move(B.torso, M.multiplyMatrices(F, BODY));
      compose(
        place3(0, JOINT.neck[1] - JOINT.body[1], JOINT.neck[2] - JOINT.body[2]),
        turn3(s.pitch - s.lean, s.yaw - s.turn, s.roll + j * 5 * sin(t * 11)),
        1,
        L,
      );
      HEAD.multiplyMatrices(BODY, L).premultiply(F);
      p.move(B.head, HEAD);
      const [ex, ey, ez] = JOINT.eyes,
        talk = busy && act?.kind === 'draw' ? pulse(act.t, DRAW.bow, DRAW.end - 0.6, 0.3) : 0;
      put(B.pupils, ex + s.look[0], ey + s.look[1], ez, 0, 0, 0, 1, HEAD);
      put(B.lids, ex, ey, ez, lerp(-2.2 + 0.25 * talk, -0.32 - peek * 1.1, shut), 0, 0, 1, HEAD); // open, the shell has gone up under the brow
      const snore = s.sleep * max(0, breath) ** 3;
      s.lip = talk * 0.16 * sin(t * 17) * (0.6 + 0.4 * sin(t * 5.3)) + 0.05 * snore + 0.05 * sin(t * 0.9) * sin(t * 2.3) * (1 - s.sleep);
      put(B.lip, JOINT.lip[0], JOINT.lip[1] + 0.0016 * snore + 0.001 * abs(s.lip), JOINT.lip[2], 0, 0, s.lip, 1 + 0.03 * snore, HEAD);
      put(
        B.hat,
        0,
        0.0625 + 0.02 * s.lift,
        -0.001 + 0.006 * s.sleep - 0.004 * s.lift,
        -0.05 + 0.2 * s.sleep - 0.28 * s.lift,
        0,
        0.035 + 0.12 * s.lift,
        1,
        HEAD,
      );
      arm(-1, s.R);
      arm(1, s.L, smoothstep(T + 0.04, T + 0.12, s.L[1]));

      // cards, lever, gopher
      for (let i = 0; i < 5; i++) {
        const [x, z, a] = SPREAD[i];
        put(B.dealt + i, x + j * sin(t * 9 + i * 2), T + 0.0018 + i * 0.0004 - 0.02 * sunk[i], z, 0, a, 0);
      }
      put(B.lever, JOINT.lever[0], JOINT.lever[1], JOINT.lever[2], s.lever * 1.35, 0, 0);
      const [mx, my, mz] = JOINT.mouth,
        o = s.out;
      if (o > 0.01)
        put(
          B.card,
          mx,
          my - 0.002 - 0.007 * o,
          lerp(mz - 0.036, mz + 0.043, o),
          0.05 + 0.24 * o + 0.03 * sin(t * 2.1) * o,
          0.02 * sin(t * 1.3),
          0,
        );
      else p.hide(B.card);
      put(B.jaw, JOINT.jaw[0], JOINT.jaw[1] - 0.0065 * s.jaw - 0.0022 * o, JOINT.jaw[2], 0.3 * s.jaw + 0.08 * o, 0, 0);
      for (const i of [0, 1]) {
        const side = i ? 1 : -1,
          b = s.puff[i];
        put(B.cheek + i, side * (0.0325 + 0.005 * b), my + 0.012, mz + 0.0135 + 0.003 * b, 0, side * 0.5, 0, 0.86 + 0.42 * b);
      }

      // lamps
      s.on = damp(s.on, busy ? 1 : 0, busy ? 7 : 1.6, dt);
      const step = Math.floor(t * 2.2);
      for (let i = 0; i < 3; i++) {
        const on = s.on > 0.35 && (ctx.calm || (step + i) % 3 !== 0);
        if (on) p.move(B.lit + i, F);
        else p.hide(B.lit + i);
      }
      if (light) {
        const k = s.on * (0.92 + 0.08 * noise3(t * 3, 1));
        light.set(at.x + front.x * 0.05, at.y + 0.08, at.z + front.z * 0.05, 0.55, 1.0 * k, 0.64 * k, 0.3 * k);
        if (s.on < 0.01) {
          light.off();
          light = null;
        }
      }
    }
    const at0 = new Vector3(0, 0.42, 0),
      front = h.dir([0, 0, 1]).clone();

    // ---- glass, light, solids, touch ---------------------------------------------------------------------------------------------------------
    const mid = (T + CASE.top) / 2,
      tall = CASE.top - T - 0.004,
      right = h.dir([1, 0, 0]).toArray(),
      fwd = front.toArray(),
      minus = fwd.map((q) => -q);
    const glass = new Glass(ctx, {
      name: 'fortune:glass',
      panes: [
        { at: world([0, mid, CASE.glassZ]).toArray(), right, up: [0, 1, 0], w: CASE.w - 0.034, h: tall },
        { at: world([CASE.glassX, mid, 0]).toArray(), right: minus, up: [0, 1, 0], w: CASE.d - 0.034, h: tall },
        { at: world([-CASE.glassX, mid, 0]).toArray(), right: fwd, up: [0, 1, 0], w: CASE.d - 0.034, h: tall },
      ],
    });
    const g0 = ground(0, 0);
    h.lamp({ at: [0, g0 + 0.5, 0.1], color: 'lantern', power: 1.25, radius: 0.85 });
    h.solid({ type: 'box', at: [0, g0, 0], size: [CASE.w + 0.03, T, CASE.d + 0.03] });
    h.solid({ type: 'box', at: [0, g0 + CASE.top, 0.02], size: [0.39, 0.3, 0.3] });
    ctx.fortune.at = at.toArray();
    const ask = () => ctx.bus.emit('fortune', { at: at.toArray() });
    extend(ctx.fortune, { draw, feed });
    h.touch({
      id: 'fortune',
      name: 'The old announcer',
      meaning: 'He has called ten thousand rides. Today he calls yours, one card a day.',
      at: [0, g0 + 0.36, 0.04],
      r: 0.27,
      order: 28,
      focus: { dist: 0.82, az: h.at.h - 0.41, el: 0.22, clear: 0.2, front: 0.2 }, // between the gate post and the carousel horse
      act: ask,
    });
    h.touch({
      id: 'fortune-gopher',
      name: 'The gopher',
      meaning: 'It hands out the cards. Bad ones it eats, which is a service.',
      at: [0, g0 + 0.15, 0.15],
      r: 0.075,
      order: 29,
      focus: { dist: 0.5, az: h.at.h, el: 0.04 },
      act() {
        if (!act) s.jaw = 1;
        say('coyote.yip', { at: slot.toArray(), gain: 0.12, rate: 1.9, caption: 'The gopher shows its teeth' });
      },
    });

    const handle = h.touch({
      id: 'fortune-lever',
      name: 'The lever',
      meaning: 'Pull it down and he gives your year some thought.',
      at: [JOINT.lever[0] + 0.012, g0 + JOINT.lever[1] + 0.07, JOINT.lever[2]],
      r: 0.045,
      pull: true,
      focus: { dist: 1.06, az: h.at.h + 0.06, el: 0.07, clear: 0.25, aim: h.world([0.03, g0 + 0.36, 0.04]).toArray() },
      act() {
        grip.tug = 0.5;
        ask();
      },
    });
    const offs = [
      ctx.bus.on('hold:start', (e) => {
        if (e.touch !== handle && ctx.touch.hover !== handle) return;
        Object.assign(grip, { on: true, y0: e.y, k: 0, sent: false });
      }),
      ctx.bus.on('hold:move', (e) => {
        if (!grip.on) return;
        grip.k = clamp((e.y - grip.y0) / (ctx.engine.cssH * 0.16));
        if (grip.k < 0.92 || grip.sent) return;
        grip.sent = true;
        say('wood.knock', { gain: 0.3, rate: 1.6, caption: 'The lever clicks' });
        ask();
      }),
      ctx.bus.on('hold:end', () => {
        grip.on = false;
        grip.k = 0;
      }),
    ];

    p.show(-1);
    return {
      state: s,
      update(dt, t) {
        const dtl = h.hidden ? -1 : (h.shown ?? 0),
          on = dtl >= 1;
        if (p.detail !== (on ? dtl : -1)) p.show(on ? dtl : -1);
        glass.show(dtl === 2);
        if (on || act || light) pose(dt, t);
      },
      dispose() {
        for (const off of offs) off?.();
        act?.done(false);
        light?.off();
        p.dispose();
        glass.dispose();
      },
    };
  },
};
const mix3 = (a, b, k) => (k <= 0 ? a : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
