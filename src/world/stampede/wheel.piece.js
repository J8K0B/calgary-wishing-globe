// The big wheel at the back of the Stampede grounds. Legs, deck, ticket booth and queue are one mesh, the ring and its twelve gondolas a second one that turns,
// the bulbs a third (wheel-bulbs.js). It turns at a walking pace, and now and then it stops to let somebody off.
//   ctx.wheel.ride()                   the camera takes a seat for one turn (wheel-ride.js)
//   ctx.wheel.write('27', seconds)     letters of light across the spokes; null puts them out
import { Matrix4, Sphere, Vector3 } from 'three';
import { extend } from '../../core/services.js';
import { TAU, clamp, damp } from '../../core/random.js';
import { css } from '../../core/palette.js';
import { READ } from '../../core/ink.js';
import { Puppets, onBone } from './lib/puppets.js';
import { groundOf, part } from './lib/parts.js';
import { RIDERS, TICKETS, WHEEL, gondola, ring, stand } from './wheel.js';
import { Bulbs } from './wheel-bulbs.js';
import { rideOn } from './wheel-ride.js';

const { hub: HUB, r: R, n: N } = WHEEL,
  PACE = TAU / 52, //     a turn in 52 seconds
  STEP = TAU / N,
  { sin, cos, PI } = Math;

/** The numbers on the gondolas share one region of the atlas. */
const numbers = (ctx) => {
  const region = ctx.ink.region('wheel:numbers', 384, 32, (c, { w, h }) => {
    c.fillStyle = css('ink');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${h * 0.86}px ${READ}`;
    for (let i = 0; i < N; i++) c.fillText(String(i + 1), ((i + 0.5) * w) / N, h * 0.55);
  });
  return (i) => part(region, i / N, 0, 1 / N, 1);
};

export default {
  id: 'wheel',
  anchor: 'wheel',
  lod: [2.5, 12],
  static(k, ctx, h) {
    numbers(ctx);
    stand(k, ctx, groundOf(ctx, h));
  },

  setup(ctx, h) {
    const hub = h.world([0, HUB, 0]),
      ink = numbers(ctx),
      ground = groundOf(ctx, h);
    const p = new Puppets(ctx, {
      name: 'wheel:turning',
      bones: N + 1,
      sphere: new Sphere(hub, R + 0.4),
      build(k) {
        onBone(k, 0, () => ring(k));
        for (let i = 0; i < N; i++) onBone(k, i + 1, () => gondola(k, i, ink));
      },
    });
    p.geo(0); // seen from the desk all the time, so it is there from the start
    const bulbs = new Bulbs(ctx, h);

    // ---- how it turns ---------------------------------------------------------------------------------------------------------
    /** Seen from the front it goes round like a clock, so the angle runs backwards: gondola i hangs at `angle + i * STEP`. */
    const w = { angle: 0.13, speed: PACE, stop: 0, until: 34, hold: null };
    const swing = Array.from({ length: N }, (_, i) => ({ a: 0.02 * sin(i * 2.4), v: 0 }));
    const M = new Matrix4(),
      L = new Matrix4(),
      T = new Matrix4(),
      v = new Vector3(),
      wind = new Vector3();
    /** Where the pivot of gondola i is, in the frame of the piece. */
    const pivot = (i, out = v) => out.set(cos(w.angle + i * STEP) * R, HUB + sin(w.angle + i * STEP) * R, 0);

    function turn(dt, t) {
      const was = w.speed;
      if (w.hold) {
        // somebody rides: the ride says where the wheel is
        const a = w.hold(dt);
        w.speed = dt > 0 ? damp(w.speed, (w.angle - a) / dt, 12, dt) : w.speed;
        w.angle = a;
      } else {
        w.until -= dt;
        if (w.until < 0) {
          // it stops with a gondola at the deck, and goes on after a while
          w.stop = w.stop ? 0 : 1;
          w.until = w.stop ? 5.5 + 2.5 * sin(t * 0.71) : 38 + 17 * sin(t * 0.137) + 9 * sin(t * 0.41);
          ctx.audio.play('wheel.creak', { at: hub.toArray(), gain: 0.3 });
        }
        let want = PACE * (ctx.calm ? 0.45 : 1) * (1 + 0.12 * sin(t * 0.093));
        if (w.stop) {
          const off = (((w.angle + PI / 2) % STEP) + STEP) % STEP; // how far the next one is from the deck
          want = Math.min(want, 0.03 + off * 0.9) * clamp(off * 60);
          if (w.speed < 0.02 && off > STEP - 0.03) want = 0;
        }
        w.speed = damp(w.speed, want, w.stop ? 2.2 : 0.8, dt);
        w.angle -= w.speed * dt;
      }
      const push = dt > 0 ? clamp((w.speed - was) / dt, -0.5, 0.5) : 0,
        e = ctx.shaker.energy * (ctx.calm ? 0.35 : 1);
      ctx.wind.at(hub.x, hub.y, hub.z, wind);
      const blow = wind.dot(h.dir([1, 0, 0], v)) * 0.28;
      for (let i = 0; i < N; i++) {
        // each gondola is a pendulum: it lags when the wheel starts, and shakes with the globe
        const s = swing[i],
          a = w.angle + i * STEP,
          g = 11 + (i % 5) * 0.4;
        s.v += (-s.a * g - push * sin(a) * 1.4 + (blow + e * 7 * sin(t * 5.7 + i * 1.9)) * (0.7 + 0.3 * sin(t * 0.9 + i))) * dt;
        s.v *= Math.exp(-0.85 * dt);
        s.a = clamp(s.a + s.v * dt, -0.6, 0.6);
      }
    }
    function pose() {
      L.makeRotationZ(w.angle);
      T.makeTranslation(0, HUB, 0);
      p.move(0, M.multiplyMatrices(h.matrix, T).multiply(L));
      for (let i = 0; i < N; i++) {
        pivot(i);
        T.makeTranslation(v.x, v.y, 0);
        L.makeRotationZ(swing[i].a);
        p.move(i + 1, M.multiplyMatrices(h.matrix, T).multiply(L));
      }
    }

    // ---- light, solids, things to touch ---------------------------------------------------------------------------------------
    h.lamp({ at: [0, 0.75, 0.25], color: 'lantern', power: 1.05, radius: 2.1 });
    h.lamp({ at: [TICKETS[0] - 0.05, 0.42, TICKETS[1] + 0.12], color: 'amber', power: 1.3, radius: 1.0 });
    h.solid({ type: 'box', at: [TICKETS[0], ground(...TICKETS), TICKETS[1]], size: [0.36, 0.72, 0.36], h: -0.5 });
    ctx.wheel.at = hub.toArray();

    const api = { w, pivot, bulbs, swing, N, STEP, hub, free: (i) => !RIDERS[i] };
    const ride = rideOn(ctx, h, api);
    extend(ctx.wheel, {
      ride: ride.go,
      write: (text, seconds) => bulbs.write(text, seconds),
    });
    h.touch({
      id: 'wheel',
      name: 'The big wheel',
      meaning: 'Twelve gondolas, twelve colours. Touch it and take a seat.',
      at: [0, HUB, 0],
      r: 1.15,
      order: 30,
      focus: { dist: 4.6, az: h.at.h + 0.04, el: 0.1, clear: 1.2, front: 0.2 },
      act: () => ride.go(),
    });
    h.touch({
      id: 'wheel-tickets',
      name: 'Ticket booth',
      meaning: 'One ride, one ticket. The first one is always on the house.',
      at: [TICKETS[0], ground(...TICKETS) + 0.34, TICKETS[1]],
      r: 0.2,
      order: 31,
      focus: { dist: 1.25, az: h.at.h - 0.35, el: 0.12 },
      act() {
        ctx.audio.play('ticket.tear', { at: hub.toArray(), gain: 0.5, caption: 'A ticket is torn off the roll' });
        ride.go();
      },
    });
    ctx.eggs.define('midway-wheel', () => {
      if (Math.max(ctx.sky.night ?? 0, ctx.u.uLamp.value) < 0.5) ctx.sky.shift(20.4, 4);
      return ride.go();
    });
    const offs = [
      ctx.bus.on('shake', ({ strength = 0.8 } = {}) => {
        for (const s of swing) s.v += (Math.random() - 0.5) * 2.6 * strength * (ctx.calm ? 0.3 : 1);
      }),
    ];
    pose();
    return {
      wheel: api,
      update(dt, t) {
        ride.update(dt, t);
        turn(dt, t);
        pose();
        bulbs.update(dt, t, w.angle);
        const d = h.hidden ? -1 : Math.max(0, h.shown ?? 0);
        if (p.detail !== d) p.show(d);
        bulbs.mesh.visible = !h.hidden;
      },
      dispose() {
        for (const off of offs) off?.();
        ride.dispose();
        p.dispose();
        bulbs.dispose();
      },
    };
  },
};
