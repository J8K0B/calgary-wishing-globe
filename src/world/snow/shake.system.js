import { clamp, damp } from '../../core/random.js';
import { extend } from '../../core/services.js';

// Shaking the globe. ctx.shake(strength, { how }) arrives here as the event 'shake'.
//
// The object: a heavy glass ball on a springy desk. ctx.wobble tips (x, z) and turns (y) it; the camera rig applies that.
// The water: it lags behind the glass (uShakeOff), then keeps several memories of the blow, each fading at its own pace.
// The snow system reads them from ctx.shaker.water:
//   erupt  the first second or two: everything is thrown up from the ground
//   stir   eddies                       swirl  the great slow vortex round the Dome, which takes a breath to gather
//   thick  how much of the thrown snow is still in the air, 1..0 (a model of the simulation: see `falls`)
//   hand   a visitor who draws circles stirs the water (ctx.shaker.stir, in turns): the vortex follows the hand
const TIP = 7.4,
  TURN = 5.2,
  REST = 0.9; // spring: radians per second of the swing, and how fast it dies (e^-3 after 3.5 s)

// The simulation runs on the graphics card and is never read back, so this is the same story told on the processor.
// Measured from the flake textures: of the snow thrown up by a blow s, half is down after 1.3 + 10.4 s seconds, and
// all but a hundredth after 2.4 times that (28 s for a hearty shake).
const half = (reach) => 1.3 + 0.8 * Math.max(0, reach - 8),
  share = (s) => Math.min(1, 0.25 + 0.8 * s);
const falls = (t, h) => Math.max(0, (1 / (1 + (t / h) ** 3.6) - 0.029) / 0.971);

export default {
  id: 'shake',
  order: 31,
  init(ctx) {
    const { u, bus, memory } = ctx;
    const tip = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 },
      off = u.uShakeOff.value,
      last = off.clone();
    const water = {
      erupt: 0,
      stir: 0,
      swirl: 0,
      drive: 0,
      thick: 0,
      kick: 0,
      share: 0,
      seed: 1,
      reach: 8,
      hand: 0,
      age: 99,
      sloshX: 0,
      sloshY: 0,
      sloshZ: 0,
    };
    let energy = 0,
      count = 0,
      thrown = 0,
      fall = 99,
      near = 1,
      lastCount = -9,
      settled = true,
      side = 1,
      t = 0;

    extend(ctx.shaker, {
      get energy() {
        return energy;
      },
      get count() {
        return count;
      },
      get total() {
        return memory.get('shakes', 0);
      },
      water,
    });

    bus.on('shake', ({ strength = 1, how } = {}) => {
      const s = clamp(strength, 0.08, 1) * (ctx.calm ? 0.6 : 1);
      // One hearty shake is several blows for a phone in the hand: count it once.
      if (t - lastCount > 0.8) {
        count++;
        lastCount = t;
        if (how !== 'egg') memory.add('shakes');
      }
      // Blows add up, but the water can only hold so much.
      const room = 1 - 0.55 * energy;
      energy = Math.min(1, energy + s * room);
      const a = 0.9 + 1.1 * Math.random(),
        push = 1.56 * s * room;
      side = -side;
      tip.vz += Math.cos(a - 1.4) * push * side;
      tip.vx += Math.sin(a - 1.4) * push;
      tip.vy += 0.62 * s * room * side;
      water.stir = Math.min(1.15, water.stir + s * (1 - 0.5 * water.stir));
      water.drive = Math.min(1.1, water.drive + s * (1 - 0.5 * water.drive));
      water.erupt = Math.max(water.erupt, s);
      water.reach = Math.max(water.reach * water.thick, 8 + 13 * s);
      water.kick = 1e-4;
      water.share = share(s);
      // a nudge does not bring back what a shake has thrown
      if (water.thick > water.share) fall *= 1 - s;
      else {
        thrown = water.share;
        fall = 0;
      }
      water.thick = thrown * falls(fall, half(water.reach));
      water.seed = (water.seed * 1.618 + 3.7) % 97;
      water.age = 0;
      settled = false;
      ctx.wind.gust?.(0.45 * s);
      sounds(s);
    });

    const rail = [-4.85, -2.7, 3.4], //  the harness of the horse at the hitching rail
      wheel = [-6.75, -1.5, -1.4], //   the gondolas of the Ferris wheel
      roof = [0.3, -1.4, 2.4];
    const r = (a, b) => a + (b - a) * Math.random();
    function sounds(s) {
      const { audio } = ctx;
      audio.play('whoosh', { gain: 0.35 + 0.45 * s, rate: r(0.88, 1.06) });
      // the harness jingles first, the wheel answers a moment later and softer, then stragglers as the globe rocks back; last the snow comes off the roof
      audio.play('bell.sleigh', { at: rail, gain: 0.5 * s, rate: r(0.95, 1.05), delay: 0.08 });
      audio.play('chime', { at: wheel, gain: 0.28 * s, rate: r(0.9, 1.0), delay: 0.24 });
      if (s > 0.5) {
        audio.play('bell.sleigh', { at: rail, gain: 0.26 * s, rate: r(1.0, 1.1), delay: r(1.0, 1.25) });
        audio.play('snow.slide', { at: roof, gain: 0.5 * s, rate: r(0.92, 1.05), delay: r(1.3, 1.6) });
      }
    }

    function swing(dt) {
      // small steps, so a slow frame does not make the spring gain energy
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        tip.vx += (-TIP * TIP * tip.x - 2 * REST * tip.vx) * h;
        tip.vz += (-TIP * TIP * 1.06 * tip.z - 2 * REST * tip.vz) * h;
        tip.vy += (-TURN * TURN * tip.y - 2 * REST * tip.vy) * h;
        tip.x += tip.vx * h;
        tip.z += tip.vz * h;
        tip.y += tip.vy * h;
      }
    }
    const soft = (x, m) => x / (1 + Math.abs(x) / (m * 3)); // never further than m or so, however hard it is shaken

    return {
      update(dt) {
        t += dt;
        swing(dt);
        energy *= Math.exp(-dt / 2.7);
        if (energy < 0.002) energy = 0; // hanging things whip and jingle for about seven seconds
        u.uShake.value = energy;
        // Inside the globe the same swing would throw the picture about, so it shrinks as the visitor comes closer.
        near = damp(near, ctx.calm ? 0.06 : ctx.view.tier === 'desk' ? 1 : ctx.view.tier === 'macro' ? 0.16 : 0.42, 4, dt);
        const w = ctx.wobble;
        w.x = soft(tip.x, 0.17) * near;
        w.z = soft(tip.z, 0.17) * near;
        w.y = soft(tip.y, 0.13) * near;
        // the liquid stays where it was while the glass moves
        off.set(-2.1 * tip.z, 0.5 * Math.abs(tip.x + tip.z), 2.1 * tip.x);
        if (dt > 0) {
          water.sloshX = (off.x - last.x) / dt;
          water.sloshY = (off.y - last.y) / dt;
          water.sloshZ = (off.z - last.z) / dt;
        }
        last.copy(off);

        const W = water;
        W.age += dt;
        W.kick = W.kick > 0 && W.age < 0.4 ? clamp(W.age / 0.32, 1e-4, 1) : 0;
        W.erupt = damp(W.erupt, 0, W.age < 1.1 ? 0.25 : 2.6, dt);
        if (W.erupt < 0.004) W.erupt = 0;
        const hand = clamp(((ctx.shaker.stir || 0) - 0.4) / 2.2) * (ctx.calm ? 0.6 : 1);
        W.hand = damp(W.hand, hand, hand > W.hand ? 1.6 : 0.8, dt);
        if (W.hand < 0.004) W.hand = 0;
        W.stir = Math.max(damp(W.stir, 0, 1 / 4.8, dt), 0.2 * W.hand);
        W.drive = Math.max(damp(W.drive, 0, 1 / 7.5, dt), 0.38 * W.hand);
        W.swirl = damp(W.swirl, W.drive, 1.1, dt);
        fall += dt;
        W.thick = settled ? 0 : thrown * falls(fall, half(W.reach));
        if (!settled && W.thick <= 0.012 * thrown) {
          settled = true;
          W.thick = 0;
          bus.emit('shake:settled');
        }
      },
    };
  },
};
