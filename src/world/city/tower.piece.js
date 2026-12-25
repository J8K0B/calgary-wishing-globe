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
    extend(ctx.tower, { at: h.world([0, 4.32, 0]).toArray(), flame: burn });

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
      focus: { dist: 2.1, el: 0.1 },
      act() {
        ctx.audio.play('lift', { at: h.world([0, 3.4, 0]).toArray(), gain: 0.5 });
        ride(car > 2 ? LOW : HIGH);
      },
    });
    h.touch({
      id: 'tower-top',
      name: 'The cauldron on the Tower',
      meaning: 'During the Games of 1988 a flame burned up here day and night.',
      at: [0, Y.collar + 0.06, 0],
      r: 0.2,
      order: 9,
      hidden: true,
      focus: { dist: 1.5, el: 0.22 },
      act() {
        if (want && left > 0) return;
        burn(true, 75);
        ctx.discover('tower-flame');
      },
    });
    ctx.eggs.define('tower-flame', async () => {
      await ctx.rig.focusOn('tower-top', { seconds: 3.4 });
      burn(true, 75);
      ctx.discover('tower-flame');
    });

    const floor = makeFloor(ctx, h);

    return {
      update(dt, t) {
        floor.update();
        // by itself on its own days
        if ((look -= dt) < 0) {
          look = 5;
          const on = feast(ctx.clock.monthDay(), ctx.clock.hours());
          if (on && !want) burn(true, 0);
          else if (!on && want && !left) burn(false);
        }
        if (left && (left -= dt) <= 0) {
          left = 0;
          if (!feast(ctx.clock.monthDay(), ctx.clock.hours())) burn(false);
        }
        size += (want - size) * (1 - Math.exp(-dt * (want ? 1.6 : 1.1)));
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
        } else if (light || loop) {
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
