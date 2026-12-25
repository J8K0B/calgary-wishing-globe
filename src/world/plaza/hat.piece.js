// The great white hat that takes the ballots (hat-shape.js), and what it can do. Its stage, the rope and the stair are in marquee.piece.js, so that the hat itself
// can move without another call.
//
//   ctx.hat.drop({ from, use, name })    a stub falls into it, from that place in the world or from the visitor's hand. Resolves when it has gone in
//   ctx.hat.tip({ to })                  it bows, to the camera or to a point
//   ctx.hat.stir(seconds)                the ballots go round in it for so long; resolves when the time is up. stir(0) ends it at once
//   ctx.hat.toss({ name, ... })          the draw: see TOSS below for everything that can be directed. Resolves when the golden one is gone
//   ctx.hat.gold                         { at: [x, y, z], visible }: the golden one, for a camera that wants to follow it
import { Matrix4, Vector3 } from 'three';
import { compose } from '../../core/kit.js';
import { extend } from '../../core/services.js';
import { smoothstep } from '../../core/random.js';
import { HAT, STAGE, STANDS, build } from './hat-shape.js';
import { OVER, Stubs } from './hat-stubs.js';

/** The draw, in seconds and places of the world. */
const TOSS = {
  name: null, //        written on the golden one, if it is known whose it is
  stream: 3.6, //       so long it takes until the last of them has left the hat
  fly: 8.5, //          so long each of them is in the air
  turns: 1.15, //       so often they go round the Dome
  gold: 2.6, //         after so many seconds the one leaves the hat that
  turn: 2, //           turns to gold after so many more on its way, and
  rise: 3.2, //         so long it takes to get to
  hang: [0.2, 0.3, 3.3], // this place, above the roof and before it, where it
  hold: 3.2, //         stays for so long,
  leave: 5.2, //        and so long it takes to go away
  away: OVER, //        over the mountains
  size: 0.62, //        how large it is while it hangs there
  on: null, //          on('rise' | 'gold' | 'hang' | 'leave' | 'gone')
};

export default {
  id: 'hat',
  anchor: 'hat',
  lod: [2.6, 11],
  static: build,
  setup(ctx, h) {
    const stubs = new Stubs(ctx),
      A = h.matrix,
      back = A.clone().invert(),
      K = new Matrix4(),
      world = new Matrix4(),
      now = new Matrix4(),
      pivot = [0, STAGE.high, 0],
      v = new Vector3(),
      toLocal = new Matrix4().makeRotationY(-h.at.h);
    // four springs: leaning forward and sideways, squashed, and a little hop
    const lean = { x: 0, v: 0, to: 0 },
      roll = { x: 0, v: 0, to: 0 },
      squash = { x: 0, v: 0, to: 0 };
    const step = (s, dt, stiff, damp) => {
      s.v += (stiff * (s.to - s.x) - damp * s.v) * dt;
      s.x += s.v * dt;
    };
    let greet = null,
      stirring = 0,
      rumble = 0,
      still = true;
    const at = h.world([0, 0.36, 0], new Vector3()).toArray(),
      front = h.dir([0, 0, 1], new Vector3()).toArray(),
      mouth = (out) => out.set(0, HAT.high, 0.01).applyMatrix4(world);

    /** A contented wobble, as after a good meal. */
    const wobble = (power = 1) => {
      squash.v -= 2.1 * power;
      roll.v += 1.1 * power * (Math.random() < 0.5 ? -1 : 1);
      lean.v += 0.5 * power;
    };
    extend(ctx.hat, {
      at,
      front,
      gold: stubs.gold,
      async drop({ from = null, name = null } = {}) {
        if (!from) {
          // out of the visitor's hand: a little below the middle of the picture
          const c = ctx.camera;
          v.set(0.05, -0.32, -1.1).applyMatrix4(c.matrixWorld);
          // seen from outside the globe, it comes from above the plaza instead
          if (c.position.length() > 9.2) v.set(at[0] + 0.5, at[1] + 2.4, at[2] + 1.6);
          from = v.toArray();
        }
        ctx.audio.play('paper', { at: from, gain: 0.5 });
        await stubs.drop(from, mouth, name, ctx.calm ? 3 : 2.3);
        const m = mouth(v).toArray();
        ctx.audio.play('ticket.drop', { at: m, gain: 0.9, caption: 'A ticket stub lands in the hat' });
        ctx.snow.burst({ at: [m[0], m[1] + 0.05, m[2]], power: 0.35, radius: 0.22 });
        wobble(1);
      },
      tip({ to = null } = {}) {
        return new Promise((done) => {
          greet?.done();
          // which way: turned into the frame of the hat, and never backward, or it would fall off its rope
          const p = to ? v.set(...to) : v.copy(ctx.camera.position);
          p.sub(h.group.position);
          p.y = 0;
          p.normalize().applyMatrix4(toLocal);
          greet = { t: 0, x: p.x * (p.z < -0.2 ? 0.4 : 1), z: Math.max(0.35, p.z), done, said: false };
        });
      },
      async stir(seconds = 6) {
        stubs.hold?.done(false);
        stubs.hold = null;
        stubs.stirs = stirring = seconds > 0 ? 1 : 0;
        if (!stirring) return;
        ctx.audio.play('paper', { at, gain: 0.8, caption: 'Paper rustles in the hat' });
        await new Promise((r) => (stubs.hold = { left: seconds, done: r }));
      },
      async toss(o = {}) {
        const q = { ...TOSS, ...o };
        if (ctx.calm) q.turns *= 0.5;
        ctx.audio.play('whoosh', { at, gain: 0.9 });
        ctx.audio.play('paper', { at, gain: 1, delay: 0.2 });
        squash.v += 3;
        lean.v -= 0.6;
        const gone = stubs.toss(mouth(new Vector3()), {
          ...q,
          on(phase) {
            if (phase === 'gold') {
              ctx.audio.play('chime', { at: q.hang, gain: 0.8, caption: 'One ticket turns to gold' });
              if (!ctx.calm) ctx.snow.flash({ at: [...stubs.gold.at], r: 2.6, color: 'lantern', seconds: 1.4 });
            }
            if (phase === 'leave') ctx.audio.play('whoosh', { at: q.hang, gain: 0.6, rate: 1.2 });
            q.on?.(phase);
          },
        });
        ctx.hat.stir(0);
        await gone;
      },
    });

    let known = false;
    h.lamp({ at: [0, 0.75, 0.25], color: 'lantern', power: 0.75, radius: 0.95 });
    h.solid({ type: 'cyl', r: 0.46, h0: 0, h1: 0.5 });
    h.touch({
      id: 'hat',
      name: 'The great white hat',
      meaning: 'It takes every ballot, and it has never lost one.',
      at: [0, 0.36, 0],
      r: 0.5,
      order: 2,
      focus: { dist: 2.5, az: 0.16, el: 0.34, clear: 0.62 },
      act() {
        if (!known) {
          known = true;
          ctx.discover('white-hat', { at });
          ctx.hat.tip();
        } else wobble(0.8);
        ctx.audio.play('hat.tip', { at, gain: 0.7 });
        ctx.bus.emit('hat');
      },
    });
    ctx.eggs.define('white-hat', async () => {
      await ctx.rig.focusOn('hat');
      ctx.discover('white-hat', { at });
      await ctx.hat.tip();
    });

    const glow = { is: null };
    return {
      update(dt, t) {
        const calm = ctx.calm ? 0.5 : 1;
        lean.to = roll.to = squash.to = 0;
        if (greet) {
          greet.t += dt * (ctx.calm ? 0.6 : 1);
          const q = greet.t,
            // back a little, then a bow, held for a moment
            bow = q < 0.22 ? -0.35 * smoothstep(0, 0.22, q) : q < 1.25 ? 1 : 0;
          lean.to = 0.33 * bow * greet.z * calm;
          roll.to = -0.24 * bow * greet.x * calm;
          squash.to = q < 0.22 ? -0.25 : 0;
          if (!greet.said && q > 0.24) {
            greet.said = true;
            ctx.audio.play('hat.tip', { at, gain: 0.8, caption: 'The hat lifts its brim' });
            ctx.snow.burst({ at: [at[0], at[1] + 0.15, at[2]], power: 0.3, radius: 0.45 });
          }
          if (q > 1.9) {
            greet.done(true);
            greet = null;
          }
        }
        if (stubs.hold && (stubs.hold.left -= dt) <= 0) {
          stubs.hold.done(true);
          stubs.hold = null;
          stubs.stirs = stirring = 0;
        }
        // while they go round in it, it can hardly stand still
        rumble += ((stirring || stubs.draw?.t < 3 ? 1 : 0) - rumble) * Math.min(1, dt * 1.5);
        const n = Math.min(4, Math.max(1, Math.ceil(dt / 0.012)));
        for (let i = 0; i < n; i++) {
          step(lean, dt / n, 70, 7.5);
          step(roll, dt / n, 62, 5.5);
          step(squash, dt / n, 150, 8);
        }
        const moving =
          Math.abs(lean.x) + Math.abs(roll.x) + Math.abs(squash.x) + Math.abs(lean.v) + Math.abs(roll.v) + Math.abs(squash.v) > 0.002 ||
          rumble > 0.004;
        if (moving || !still) {
          const r = rumble * 0.028 * calm,
            s = Math.max(-0.22, Math.min(0.22, squash.x));
          compose(
            [pivot[0], pivot[1] + Math.max(0, s) * 0.12, pivot[2]],
            [lean.x + r * Math.sin(t * 13.1), 0, roll.x + r * Math.sin(t * 11.3 + 1)],
            [1 - s * 0.4, 1 + s, 1 - s * 0.4],
            K,
          );
          if (!moving) K.identity();
          else K.multiply(now.makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
          still = !moving;
          now.copy(A).multiply(K).multiply(back);
          for (const d in h.meshes) {
            h.meshes[d].matrix.copy(now);
            h.meshes[d].matrixWorldNeedsUpdate = true;
          }
        } else now.identity();
        world.copy(now).multiply(A).multiply(STANDS);
        stubs.update(dt, t, world, ctx.camera.position.distanceToSquared(h.group.position) < 42);
        // the golden one lights whatever it passes
        const g = stubs.gold;
        if (g.visible) {
          glow.is ??= ctx.lights.glow();
          glow.is?.set(g.at[0], g.at[1] - 0.3, g.at[2] - 0.7, 3.8, 1.5 * g.warm, 0.8 * g.warm, 0.2 * g.warm); // behind it, or nobody could read it
        } else if (glow.is) {
          glow.is.off();
          glow.is = null;
        }
      },
      dispose() {
        glow.is?.off();
        stubs.dispose();
      },
    };
  },
};
