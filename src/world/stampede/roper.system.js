import { Vector3 } from 'three';
import { ANCHORS } from '../../core/layout.js';
import { clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { ROPER } from './rodeo-people.js';
import { STAND } from './rodeo.js';
import { Lens } from '../creatures/lib/puppet.js';

// The fancy roper's great trick. Whoever stirs the globe round and round, and round again, sees the loop in the infield grow with every turn. At last it is large enough for a jump
// through it, and then for a whirlwind: up goes the rope, the snow is caught, it pulls, it lifts whoever holds it off the ground, and at the end it is let go over the grandstand.
// On the night of the rota that belongs to the roper all this is easier, and once it happens without any help.
//
// The rope is in roper.js, everybody at the infield in rodeo-show.js, the snow in snow/snow.system.js (whirl, funnel).
const TURNS = 2.5,
  EASY = 1.6,
  LONG = 21.5,
  // when what happens, in seconds
  JUMP = 2.4,
  WIND = 6.4,
  THROW = 7.7,
  PULL = 9.3,
  WALK = 12,
  AWAY = 14.8,
  BOW = 16.1;
const { sin, abs, max, PI } = Math;

export default {
  id: 'roper',
  order: 46,
  init(ctx) {
    const { rodeo } = ctx.systems;
    if (!rodeo) return {};
    const { roper, life, ride, world } = rodeo,
      at = ANCHORS.rodeo,
      here = world(ROPER.at[0], 0.3, ROPER.at[1]),
      seats = world(STAND.x - 0.17, 0.3, STAND.z),
      // the way of the whirlwind: up in the middle of the ring, and behind the man in the barrel to the grandstand
      ring = new Vector3(...world(0.2, 0, -0.02)),
      bend = new Vector3(...world(-0.6, 0, -0.62)),
      stand = new Vector3(...world(STAND.x - 0.17, 0, STAND.z)),
      want = new Vector3(),
      foot = new Vector3(),
      begun = new Vector3(),
      waist = new Vector3(),
      side = new Vector3(),
      spot = new Vector3();
    let T = -1,
      turned = 0,
      clock = 0,
      rested = 0,
      grown = 0, //       how large the loop is because somebody stirs
      own = false,
      told = false,
      seen = 0,
      tick = 0,
      mine = null, //     the camera came along, and nobody has taken it since
      calls = false, //   it still wants to come, as soon as the hand is off the glass
      settle = null,
      iris = 1,
      lamp = null;
    const lens = new Lens(ctx),
      sharp = [0, 0, 0];
    const tonight = () => ctx.rota.is('roper'),
      free = () => ctx.entered && ride.phase === 'wait' && !ctx.ceremony.busy;

    /** The camera offers to come along: near for the jumps, back for the whirlwind, round to the crowd. */
    function watch() {
      calls = false;
      const { leg } = ctx.walk,
        h = at.h,
        left = max(0.4, JUMP - max(0, T));
      // a picture that is higher than wide has room for a whirlwind, and wants only a small step back
      const back = lerp(1, max(1, 0.95 / ctx.camera.aspect), 0.2),
        path = ctx.calm
          ? ctx.rig.flyTo({ at: world(-0.3, 0.8, 0.05), dist: 4.2, az: h + 0.12, el: 0.2 })
          : ctx.rig.play([
              { at: world(-0.46, 0.34, 0.2), dist: 1.95 * back, az: h + 0.12, el: 0.11, seconds: clamp(left, 1.3, 2.4), hold: max(0.1, WIND - 0.3 - max(JUMP, T)) },
              { at: world(-0.2, 0.84, 0), dist: 4.1, az: h + 0.12, el: 0.2, seconds: 1.9, hold: WALK - THROW - 0.7 },
              { at: world(-0.72, 0.5, 0.2), dist: 2.3 * back, az: h + 0.75, el: 0.14, seconds: 2, hold: LONG - AWAY - 0.8 },
            ]); // prettier-ignore
      mine = ctx.rig.taken;
      path.then((whole) => {
        if (whole === false && !ctx.calm) mine = null;
        else if (leg !== ctx.walk.leg) mine = null;
        else mine = ctx.rig.taken;
      });
    }
    /** fly: the camera goes there at once. alone: on the night that belongs to the roper nobody has asked, and the camera stays where the visitor has put it. */
    function start({ fly = false, alone = false } = {}) {
      if (T >= 0) return false;
      if (!ctx.ceremony.begin('fancy-roper', LONG + 15)) return false;
      T = 0;
      seen = 0;
      told = false;
      mine = null;
      roper.do('flat', 99);
      const F = ctx.snow.funnel,
        up = F && F.on > 0.15;
      // a whirlwind that a hand has raised already is the one that is caught
      begun.copy(up ? F.at : ring);
      foot.copy(begun);
      raised = up;
      calls = !alone;
      if (fly) watch();
      ctx.audio.prepare('rope', 'crowd.cheer', 'applause', 'whoop', 'crowd.murmur');
      ctx.audio.play('rope', { at: here, gain: 0.8, caption: 'A rope sings in the air' });
      return true;
    }
    let raised = false;
    function end() {
      T = -1;
      rested = clock + 25;
      life.sight = null;
      life.beat = 0;
      roper.caught = roper.lift = roper.power = roper.joy = 0;
      roper.do('flat');
      calls = false;
      ctx.ceremony.end('fancy-roper');
      if (mine != null && ctx.rig.taken === mine) ctx.rig.homeIf(mine);
      mine = null;
      settle?.();
      settle = null;
    }
    /** Keep the whirlwind where it is wanted. It would rather wander, so its foot is put right a little in every frame. */
    function steer(power, radius, height) {
      const F = ctx.snow.funnel;
      if (!F) return;
      if (F.on > 0.004 && F.age > 0) {
        foot.x += want.x - F.at.x;
        foot.z += want.z - F.at.z;
      } else foot.copy(want);
      ctx.snow.whirl({ at: [foot.x, 0, foot.z], seconds: 1, power, radius, height });
    }
    /** The middle and the width of the whirlwind so high up. */
    function measure(h) {
      const F = ctx.snow.funnel;
      F.point(h, 0, waist);
      F.point(h, PI, side);
      const wide = waist.distanceTo(side) / 2;
      waist.add(side).multiplyScalar(0.5);
      return wide;
    }

    function play(dt, was) {
      const past = (s) => was < s && T >= s,
        F = ctx.snow.funnel,
        { audio } = ctx,
        far = ctx.view.inside ? 1 : 1.35; // seen from the desk it has to be larger
      if (past(1.2)) roper.do('over', 99);
      if (past(3.4) || past(6.2)) audio.play('rope', { at: here, gain: 0.8, rate: T < 5 ? 1.1 : 0.9, caption: '' });
      if (past(JUMP)) {
        roper.do('skip', 99);
        audio.play('crowd.murmur', { at: seats, gain: 0.5, caption: '' });
      }
      life.beat = ctx.calm ? 0 : 0.8 * smoothstep(JUMP, JUMP + 0.8, T) * (1 - smoothstep(WIND, WIND + 0.6, T));
      if (past(WIND)) {
        roper.do('over', 99);
        audio.play('gust', { at: ring.toArray(), gain: 0.8, rate: 0.9, caption: 'The snow in the ring begins to turn' });
      }
      roper.power =
        T < JUMP ? 0.35 * smoothstep(0, JUMP, T) + 0.2 * grown : T < WIND ? 0.35 : T < AWAY ? lerp(0.35, 1, smoothstep(WIND, THROW, T)) : 0;
      if (past(THROW)) audio.play('whoosh', { at: here, gain: 0.7, rate: 0.9, caption: 'The loop flies' });
      if (past(THROW + 1.1)) {
        audio.play('whoop', { at: seats, gain: 0.6, caption: '' });
        life.cheer(1.2);
      }
      // ---- the whirlwind
      const walk = smoothstep(WALK, AWAY, T),
        comes = smoothstep(0.3, WIND - 0.4, T);
      if (T < AWAY && F) {
        if (raised || T > WIND - 1.3) {
          want.lerpVectors(begun, ring, raised ? comes : 1);
          // it does not like to stand still, and it tries every direction
          const wild = smoothstep(PULL - 0.6, PULL, T) * (1 - walk) * (ctx.calm ? 0.4 : 1);
          want.x += wild * 0.1 * sin(T * 2.3);
          want.z += wild * 0.08 * sin(T * 3.1 + 1);
          if (walk > 0) {
            const a = (1 - walk) * (1 - walk),
              b = 2 * walk * (1 - walk);
            want
              .multiplyScalar(a)
              .addScaledVector(bend, b)
              .addScaledVector(stand, walk * walk);
          }
          const tight = smoothstep(PULL, WALK, T);
          steer(1, lerp(0.5, 0.26, tight) * far, lerp(3, 2.2, tight) * far);
        }
        life.sight = T > WIND - 0.8 && F.on > 0.1 ? spot.copy(F.at).setY(F.at.y + 1.1) : null;
        // ---- the loop: over its crown, down to its waist, and there it is tied
        const thrown = smoothstep(THROW, THROW + 0.45, T),
          down = smoothstep(THROW + 0.35, PULL - 0.1, T),
          h = lerp(0.86, lerp(0.36, 0.42, walk), down);
        if (thrown > 0) {
          const wide = measure(h);
          // snow is slower than what turns it, and the loop lies round the snow
          const late = T < PULL ? 1 : 1 - Math.exp(-5 * dt);
          for (const c of ['x', 'y', 'z']) roper.sky[c] += (waist[c] - roper.sky[c]) * late;
          roper.sky.r = wide * lerp(1.25, 1.02, smoothstep(PULL - 0.2, PULL + 0.5, T)) + 0.05;
        }
        roper.caught = thrown;
        const up = smoothstep(PULL + 0.7, PULL + 1.2, T) * (1 - smoothstep(WALK - 0.75, WALK - 0.35, T));
        roper.lift = ctx.calm ? 0 : up * (0.3 + 0.06 * sin(T * 5.3));
        if (past(PULL + 0.7) && !ctx.calm)
          audio.play('crowd.murmur', { at: seats, gain: 0.7, caption: 'It lifts the roper off the ground' });
      } else if (T >= AWAY) {
        life.sight = null;
        roper.lift = 0;
        roper.caught = 1 - smoothstep(AWAY, AWAY + 0.5, T);
        roper.sky.y += dt * 0.6;
        roper.sky.r = max(0.1, roper.sky.r - dt * 0.5);
      }
      if (past(AWAY)) {
        const p = [stand.x, ctx.terrain.heightAt(stand.x, stand.z) + 1.0, stand.z];
        ctx.snow.whirl({ at: [foot.x, 0, foot.z], seconds: 0, power: 0, radius: 0.3, height: 2.2 });
        ctx.snow.burst({ at: p, power: 1, radius: 0.75 });
        ctx.snow.burst({ at: [p[0], p[1] - 0.45, p[2]], power: 0.6, radius: 0.5 });
        ctx.vapour.puff({ at: p, count: 14, size: 0.2, spread: 0.6, color: 'snow', seconds: 2.6, opacity: 0.5 });
        ctx.wind.gust?.(0.8);
        life.cheer(5.5);
        life.hats((q) => q.crowd);
        roper.do('flat', 99);
        audio.play('gust', { at: seats, gain: 0.9, rate: 1.4, caption: 'And it snows on the grandstand' });
        audio.play('crowd.cheer', { at: seats, gain: 0.9, delay: 0.25, caption: 'People cheer' });
      }
      if (past(BOW)) {
        audio.play('applause', { at: seats, gain: 0.7, caption: '' });
        ctx.say?.('Caught it, showed it round, and let it go over the grandstand.', { seconds: 6 });
      }
      roper.joy = smoothstep(BOW, BOW + 0.4, T) * (1 - smoothstep(BOW + 3, BOW + 3.5, T));
      // ---- has anybody seen it?
      if ((tick -= dt) < 0) {
        tick = 0.1;
        const p = ctx.rig.project([ring.x, ring.y + 1, ring.z]);
        if (T > THROW && p?.visible) seen += 0.1;
        if (!told && seen > 1.4 && T > AWAY - 0.6) {
          told = true;
          ctx.discover?.('fancy-roper');
        }
      }
      if (T >= LONG) end();
    }

    ctx.eggs.define(
      'fancy-roper',
      () =>
        new Promise((done) => {
          settle?.();
          settle = done;
          if (!start({ fly: true })) {
            settle = null;
            done();
          }
        }),
    );
    const off = ctx.bus.on('rota:out', ({ id, out }) => {
      if (id === 'roper' && !out) {
        lamp?.off();
        lamp = null;
      }
    });

    return {
      start,
      get T() {
        return T;
      },
      update(dt) {
        clock += dt;
        const turns = abs(ctx.shaker.stir || 0),
          need = tonight() ? EASY : TURNS;
        // the loop grows with every turn, long before it is large enough
        const stirs = T < 0 && free() ? smoothstep(0.35, need, turns) : 0;
        grown = damp(grown, stirs, stirs > grown ? 3 : 1, dt);
        if (T < 0) {
          if (stirs > 0.02 && roper.trick !== 'over') roper.do('over', 99);
          else if (stirs <= 0.02 && roper.long >= 99 && !roper.quiet) roper.do('flat');
          const lit = tonight() && ctx.rota.out;
          roper.power = max(0.8 * grown, lit ? 0.22 : 0);
          if (turns >= need && turned < need && clock > rested && free()) start();
          // on the roper's own night nobody has to stir
          else if (lit && !own && clock > 90 && free() && ctx.shaker.energy < 0.05 && !ctx.rig.busy) own = start({ alone: true });
          if (lit && !lamp) lamp = ctx.lights.glow?.();
        }
        turned = turns;
        if (lamp) lamp.set(here[0], here[1] + 0.55, here[2] + 0.12, 1.5, 1.5, 1.12, 0.68);
        if (T < 0) return;
        if (ctx.ceremony.id !== 'fancy-roper') return end(); // something else has begun
        const was = T;
        T += dt;
        // whoever still has a hand on the globe is not to be disturbed
        if (calls && T < WALK && ctx.entered && !ctx.rig.pilot?.held && turns < 0.9 * need) watch();
        play(dt, was);
        // the eye is on the roper first, then on what hangs in the loop, and at last on the crowd
        const with_ = mine != null && T >= 0,
          high = smoothstep(THROW - 0.4, PULL, T) * (1 - smoothstep(AWAY, BOW, T)),
          last = smoothstep(AWAY, BOW, T);
        for (let i = 0; i < 3; i++) sharp[i] = lerp(lerp(here[i], [waist.x, waist.y, waist.z][i], 0.6 * high), seats[i], 0.6 * last);
        lens.step(sharp, 0.03, with_, dt);
        iris = damp(iris, with_ ? 0.5 : 1, 4, dt);
        if (iris < 0.99) ctx.camera.userData.aperture *= iris;
      },
      dispose() {
        off?.();
        lamp?.off();
        lens.dispose();
      },
    };
  },
};
