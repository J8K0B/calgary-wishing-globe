// The Calgary Tower, seen in the dip of the saddle: the second thing one recognises in this globe.
import { Mesh } from 'three';
import { extend } from '../../core/services.js';
import { LAYER } from '../../core/layers.js';
import { SLITS, Y, build, flame, shaftAt } from './tower/shape.js';
import { makeFloor } from './tower/floor.js';

const TOP = Y.collar + 0.02; // where the flame has its foot

/** Nights on which the flame burns by itself: the turn of the year, and the days of the Games of 1988. */
const feast = ({ month, day }, hour) =>
  (month === 12 && day === 31) || (month === 1 && day === 1 && hour < 9) || (month === 2 && day >= 13 && day <= 28);

export default {
  id: 'tower',
  anchor: 'tower',
  lod: [2.6, 13],
  shadowDetail: 0, // the bay of glass is no obstacle: a camera wants to stand in it
  static: build,
  setup(ctx, h) {
    // it stands on its head in the river behind the Dome's reflection
    const twin = new Mesh(h.geos[0], ctx.mat.kit);
    twin.name = 'tower-reflection';
    twin.matrixAutoUpdate = false;
    twin.matrix.copy(h.matrix).invert();
    twin.layers.set(LAYER.REFLECT);
    h.group.add(twin);

    h.solid({ type: 'cyl', at: [0, 0, 0], r: 0.33, h0: 0, h1: 0.34 });
    h.solid({ type: 'cyl', at: [0, 0, 0], r: 0.21, h0: 0.3, h1: Y.neck });
    h.solid({ type: 'cyl', at: [0, 0, 0], r: 0.47, h0: Y.neck, h1: Y.roof });
    h.lamp({ at: [0, 0.12, 0.42], color: 'amber', power: 0.55, radius: 0.6 }); // before the door

    // ---- the flame of 1988 ------------------------------------------------------------------------------------------------
    const fire = h.mesh('flame', flame, { at: [0, TOP, 0], cast: false, detail: 1 }),
      top = h.world([0, TOP + 0.25, 0]).toArray();
    fire.visible = false;
    let want = 0,
      size = 0,
      kick = 0, //   how far it shoots up at the moment it catches
      left = 0, //   seconds until somebody has to turn it down again
      light = null,
      loop = null,
      look = 0;
    const burn = (on = true, seconds = 0) => {
      if (on && !want) {
        ctx.audio.play('flame', { at: top, gain: 0.8 });
        loop ??= ctx.audio.loop('fire', { at: top, gain: 0 });
      }
      want = on ? 1 : 0;
      left = on ? seconds : 0;
      ctx.tower.burning = on;
    };
    extend(ctx.tower, { at: h.world([0, 4.32, 0]).toArray(), flame: burn, kindle: () => kindle() });

    // The lighting. Somebody takes the lift with the torch in hand: one sees its light climb from window to window, then it runs once round the roof, and the gas
    // catches with a flare that the whole city sees. kindle() resolves when it burns. The windows stay lit for as long as the flame does.
    const torch = h.mesh(
        'torch',
        (k) => {
          for (const [y, a] of SLITS) {
            const r = shaftAt(y) - 0.0004;
            k.at([Math.sin(a) * r, y, Math.cos(a) * r], [0, a, 0], () =>
              k.box(0.021, 0.058, 0.0135, { kind: 'neon', color: 'amber', glow: 0.5 }),
            );
          }
        },
        { cast: false, detail: 1 },
      ),
      PER = (torch.geometry.index ?? torch.geometry.attributes.position).count / SLITS.length, // what one window takes: they are lit from the bottom up
      spark = h.mesh('spark', (k) => k.ball(0.0165, { sub: 2, kind: 'flame', color: 'lantern' }), { cast: false, detail: 1 }),
      ROUND = 1.5;
    torch.visible = spark.visible = false;
    let show = null,
      held = 0, //    seconds in which it does not light itself, because somebody is on the way up to do it
      windows = 0; // how many are lit
    const kindle = () => {
      if (show) return show.over;
      if (want) {
        // on its feast days it burns already, and answers with a leap
        kick = 1;
        ctx.audio.play('flame', { at: top, gain: 0.8 });
        return Promise.resolve();
      }
      const near = ctx.camera.position.distanceTo(h.world([0, Y.collar, 0])) < 3.4,
        from = near ? 2.1 : 0.55;
      show = { t: 0, from, climb: ((Y.neck - from) / 0.84) * (ctx.calm ? 1.35 : 1), done: null };
      show.over = new Promise((r) => (show.done = r));
      ctx.audio.play('lift', { at: h.world([0, 2.4, 0]).toArray(), gain: 0.6 });
      return show.over;
    };
    const ceremony = (dt) => {
      const o = show,
        t = (o.t += dt);
      light ??= ctx.lights.glow();
      if (t < o.climb) {
        // inside the shaft: a light in every window it has passed, and a warm patch on the concrete that goes up with it
        const u = t / o.climb,
          y = o.from + (Y.neck - o.from) * (u * u * (3 - 2 * u) * 0.35 + u * 0.65);
        for (let i = windows; i < SLITS.length; i++) if (SLITS[i][0] < y) windows = i + 1;
        const [x, , z] = h.world([0, 0, shaftAt(y) + 0.24]).toArray();
        light?.set(x, top[1] - TOP - 0.25 + y, z, 0.8, 2.1, 1.12, 0.38);
      } else {
        windows = SLITS.length;
        // on the roof
        const u = Math.min(1, (t - o.climb) / ROUND),
          a = u * u * (3 - 2 * u) * Math.PI * 2,
          y = Y.roof + 0.105 + 0.05 * Math.sin(u * Math.PI);
        spark.visible = true;
        spark.position.set(Math.sin(a) * 0.196, y, Math.cos(a) * 0.196);
        light?.set(top[0] + Math.sin(a) * 0.3, top[1] - 0.2, top[2] + Math.cos(a) * 0.3, 1.6, 1.4, 0.75, 0.25);
        if (u === 1) {
          show = null;
          spark.visible = false;
          kick = ctx.calm ? 0.25 : 1;
          burn(true, 90);
          ctx.vapour.puff({
            at: [top[0], top[1] - 0.12, top[2]],
            count: 9,
            size: 0.055,
            spread: 0.24,
            color: 'canvas',
            seconds: 2.2,
            opacity: 0.45,
          });
          // the city answers: the hall under the red band, and one golden shell over the roof
          ctx.dome.glow?.(1);
          setTimeout(() => ctx.dome.glow?.(null), 9000);
          ctx.audio.play('crowd.cheer', { at: ctx.dome.at, gain: 0.4, delay: 0.7 });
          if (ctx.u.uNight.value > 0.35)
            ctx.fireworks.launch({
              at: [top[0] + 0.5, top[1] + 1.5, top[2] + 0.2],
              color: ['amber', 'lantern'],
              size: 0.5,
              shape: 'willow',
              delay: 2.4,
            });
          o.done();
        }
      }
    };

    // ---- the lift ------------------------------------------------------------------------------------------------------------
    // it runs inside the shaft. What one sees of it is a light that goes from window to window, up, and after a while down again
    const lift = h.mesh('lift', (k) => k.box(0.0175, 0.0535, 0.0125, { kind: 'neon', color: 'lantern' }), { cast: false, detail: 1 });
    const LOW = 0.4,
      HIGH = Y.neck - 0.1;
    let car = LOW,
      goal = HIGH,
      wait = 4,
      speed = 0;
    const ride = (to) => {
      goal = to;
      wait = 0;
    };

    h.touch({
      id: 'tower',
      name: 'The Calgary Tower',
      meaning: '191 metres tall, open since 1968. The restaurant is round, so every table has the window seat.',
      at: [0, 4.17, 0],
      r: 0.46,
      order: 8,
      focus: { dist: 2.4, az: 0.15, el: 0.07 }, // from the Dome, level with the deck: from other sides a neighbour stands in the way
      act() {
        ctx.audio.play('lift', { at: h.world([0, 3.4, 0]).toArray(), gain: 0.5 });
        ride(car > 2 ? LOW : HIGH);
      },
    });
    h.touch({
      id: 'tower-top',
      name: 'The cauldron on the Tower',
      meaning: 'During the Games of 1988 a flame burned up here day and night.',
      at: [0, Y.collar + 0.12, 0],
      r: 0.24,
      order: 9,
      hidden: true,
      focus: { dist: 2.1, az: 0.15, el: 0.13 },
      async act() {
        if (show || (want && left > 0)) return;
        await kindle();
        ctx.discover('tower-flame');
      },
    });
    ctx.eggs.define('tower-flame', async () => {
      // the whole Tower first, so that one sees the light climb, and then up with it
      const mid = h.world([0, 2.5, 0]).toArray();
      if (want) burn(false);
      held = 12;
      await ctx.rig.flyTo({ at: mid, dist: ctx.camera.aspect < 0.8 ? 9.5 : 7.4, az: -0.12, el: 0.09, seconds: 3 });
      const lit = kindle();
      setTimeout(() => ctx.rig.focusOn('tower-top', { seconds: 3.6 }), 1700);
      await lit;
      ctx.discover('tower-flame');
    });

    const floor = makeFloor(ctx, h);

    return {
      update(dt, t) {
        floor.update();
        // by itself on its own days
        if (held > 0) held -= dt;
        else if ((look -= dt) < 0) {
          look = 5;
          const on = feast(ctx.clock.monthDay(), ctx.clock.hours());
          if (on && !want) burn(true, 0);
          else if (!on && want && !left) burn(false);
        }
        if (left && (left -= dt) <= 0) {
          left = 0;
          if (!feast(ctx.clock.monthDay(), ctx.clock.hours())) burn(false);
        }
        if (show) ceremony(dt);
        else if (want) windows = SLITS.length;
        else if (windows > 0) windows = Math.max(0, windows - dt * 1.6); // they go out from the top down
        torch.visible = windows > 0;
        torch.geometry.setDrawRange(0, PER * Math.ceil(windows));
        kick *= Math.exp(-dt * 0.85);
        size += (want * (1 + 0.6 * kick) - size) * (1 - Math.exp(-dt * (want ? (kick > 0.3 ? 5.5 : 1.6) : 1.1)));
        const lit = size > 0.01;
        fire.visible = lit;
        if (lit) {
          const n = 0.06 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 11.9 + 1.7) + 0.03 * Math.sin(t * 19.3);
          fire.scale.set(size * 0.84 * (1 - n * 0.4), size * 0.84 * (1 + n), size * 0.84 * (1 - n * 0.4));
          fire.rotation.y = t * 0.6;
          light ??= ctx.lights.glow();
          const e = size * (1.15 + 2.6 * n) * (0.4 + 0.6 * ctx.u.uNight.value); // the Rockies stand close behind it: enough to warm them, not to gild them
          light?.set(top[0], top[1], top[2], 7, e, e * 0.52, e * 0.16);
          loop?.set({ gain: 0.5 * size });
        } else if (!show && (light || loop)) {
          light?.off();
          loop?.stop();
          light = loop = null;
        }

        if (wait > 0) wait -= dt;
        else {
          const d = goal - car,
            v = Math.sign(d) * Math.min(0.34, Math.sqrt(Math.abs(d) * 0.35) + 0.01);
          speed += (v - speed) * Math.min(1, dt * 2.5);
          car += speed * dt;
          if (Math.abs(goal - car) < 0.012) {
            car = goal;
            speed = 0;
            wait = 9 + 22 * Math.random();
            goal = car > 2 ? LOW : HIGH;
          }
        }
        let at = null;
        for (const w of SLITS) if (Math.abs(w[0] - car) < 0.17) at = w;
        lift.visible = !!at;
        if (at) {
          const r = shaftAt(at[0]) - 0.0012;
          lift.position.set(Math.sin(at[1]) * r, at[0], Math.cos(at[1]) * r);
          lift.rotation.y = at[1];
        }
      },
      dispose() {
        floor.dispose();
        light?.off();
        loop?.stop();
      },
    };
  },
};
