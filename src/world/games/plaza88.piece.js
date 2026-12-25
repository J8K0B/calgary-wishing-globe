// Olympic Plaza: a little rink, a row of arches, and thousands of names underfoot.
//
//   ctx.stage.get('plaza88').api.rink     { y, inside(x, z), part(seconds), line(...), stand(i, x, z, look), skaters, h }: the ice for somebody else who wants to skate
//                                         on it, in the frame of the plaza (plaza/shape.js)
import { Vector3 } from 'three';
import { place3 } from '../stampede/lib/parts.js';
import { yourBrick } from './plaza/brick.js';
import { HUT, POLES, build, chimney } from './plaza/build.js';
import { Ice } from './plaza/ice.js';
import { isEight, isTwo } from './plaza/eight.js';
import { ARCH, FLOOR, RINK, inside, row } from './plaza/shape.js';
import { Skaters } from './plaza/skaters.js';

const MID = RINK.mid;

export default {
  id: 'plaza88',
  anchor: 'plaza88',
  lod: [2.6, 10],
  static: build,
  setup(ctx, h) {
    h.lamp({ at: [0, 0.55, -0.55], color: 'lantern', power: 0.9, radius: 1.25 });
    h.lamp({ at: [0.72, 0.3, 0.2], color: 'window', power: 0.5, radius: 0.7 });
    h.lamp({ at: [-0.13, 0.76, 0.76], color: 'lantern', power: 0.7, radius: 1.25 }); // the bulbs between the poles: they light the faces on the ice
    const ice = new Ice(ctx, h),
      skaters = new Skaters(ctx, h, ice),
      { star } = skaters,
      { audio, bus } = ctx,
      level = h.at.y + RINK.y,
      centre = h.world([0, RINK.y, MID]).toArray();
    h.api.rink = {
      y: RINK.y,
      inside,
      part: (s) => skaters.part(s),
      line: (...a) => ice.line(...a),
      stand: (...a) => ice.stand(...a),
      skaters,
      h,
    };
    skaters.practise(72);
    const smoke = ctx.vapour.plume({
      at: h.world(chimney()).toArray(),
      rise: 0.42,
      size: 0.035,
      rate: 0.8,
      color: 'canvas',
      opacity: 0.34,
      spread: 0.12,
    });

    const blades = audio.loop('rink', { at: centre, gain: 0.4 });
    /** From where one looks at the plaza. On a narrow screen the camera stands farther back, and there it has to step round a street lamp. */
    const from = (az, o) => () => ({ az: h.at.h + (ctx.camera.aspect < 0.8 ? az + 0.24 : az), ...o });
    // ---- a finger on the ice --------------------------------------------------------------------------------------
    const touch = {
      star: h.touch({
        id: 'skater',
        name: 'The figure skater',
        meaning: 'She goes wherever a finger on the ice goes.',
        at: [star.x, 0.25, star.z],
        r: 0.17,
        order: 30,
        pull: true,
        focus: from(0.12, { dist: 1.9, el: 0.72, clear: 1.2, aim: centre, front: 0.4 }),
        act: () => void star.play('greet', star.greet()),
      }),
      ice: h.touch({
        id: 'plaza-ice',
        name: 'The ice on the plaza',
        meaning: 'Smooth enough to write on.',
        at: [0, RINK.y, MID],
        r: 0.52,
        hidden: true,
        pull: true,
        focus: from(0.12, { dist: 1.9, el: 0.72, clear: 1.2, front: 0.4 }),
        act: () => void skaters.greet(),
      }),
    };
    h.touch({
      id: 'plaza-skaters',
      name: 'Three on skates',
      meaning: 'A gentleman, a chair with a child behind it, and an airplane.',
      at: [-0.45, 0.2, MID],
      r: 0.2,
      order: 31,
      focus: from(0.2, { dist: 2.05, el: 0.6, clear: 1.2, aim: h.world([0, 0.12, MID]).toArray() }),
      act() {
        skaters.greet();
        audio.play('skate', { at: centre, gain: 0.3 });
      },
    });
    h.touch({
      id: 'plaza-podium',
      name: 'The podium',
      meaning: 'In 1988 the medals were handed out here, evening after evening.',
      at: [0, 0.2, row(0).z + 0.15],
      r: 0.14,
      order: 32,
      // from the side, for she who practises in the middle would stand before it
      focus: () =>
        ctx.camera.aspect < 0.8 ? { dist: 1.2, az: h.at.h + 0.36, el: 0.3 } : { dist: 1.5, az: h.at.h + 0.5, el: 0.28, clear: 1.1 },
      act() {
        // the child up there has won, whatever it was
        const at = h.world([0, 0.4, row(0).z + 0.15]).toArray();
        skaters.joy = Math.max(skaters.joy, 4.5);
        skaters.part(5);
        audio.play('applause', { at, gain: 0.5 });
      },
    });
    h.touch({
      id: 'plaza-hut',
      name: 'The warming hut',
      meaning: 'There is a stove inside, skates to borrow, and somebody who ties laces.',
      at: [HUT.x, 0.2, HUT.z],
      r: 0.19,
      order: 33,
      focus: { dist: 1.35, az: h.at.h + HUT.h + 0.3, el: 0.3 },
      act() {
        const at = h.world(chimney()).toArray();
        ctx.vapour.puff({ at, count: 9, size: 0.05, spread: 0.14, color: 'canvas', seconds: 2.4, opacity: 0.6 });
        audio.play('fire', { at, gain: 0.3 });
      },
    });
    solids(h);
    const v = new Vector3(),
      line = [], //   what the finger has drawn, in the frame of the plaza
      before = { line: [], at: -9 },
      asked = { n: 0 };
    let drawing = false,
      now = 0;
    const spot = (ray) => {
      const { origin: o, direction: d } = ray;
      if (d.y > -0.02) return null;
      const s = (level - o.y) / d.y;
      v.copy(o).addScaledVector(d, s);
      h.group.worldToLocal(v);
      // not into the boards, and not into those who stand there
      let { x, z } = v;
      for (let i = 0; i < 12 && inside(x, z) < 0.13; i++) {
        x *= 0.95;
        z = MID + (z - MID) * 0.95;
      }
      return [x, z];
    };
    const what = () =>
      (function* () {
        const eight = isEight(line) || (now - before.at < 9 && isTwo(before.line, line));
        if (eight) {
          ctx.say('An eight!', { who: 'crowd', seconds: 1.8, fresh: 1 });
          return yield* star.finale(found);
        }
        if (line.length > 40 && !asked.n++) ctx.say('Was that a number? She knows a good one with two rounds.', { who: 'crowd', fresh: 5 });
        yield* line.length > 40 ? star.spinning(1.7, 0.4) : star.rest(0.6);
      })();
    const found = () => {
      const at = star.world();
      ctx.discover('figure-eight', { at });
      audio.play('applause', { at, gain: 0.5, caption: 'Everybody on the plaza claps' });
      audio.play('crowd.cheer', { at, gain: 0.35 });
      skaters.joy = 6;
      skaters.part(6.5);
    };
    const off = [
      bus.on('hold:start', (e) => {
        const t = ctx.touch.hover;
        if ((t !== touch.star && t !== touch.ice) || star.name === 'show') return;
        const p = spot(e.ray);
        if (!p) return;
        drawing = true;
        if (line.length > 12) {
          before.line = line.slice();
          before.at = now;
        }
        line.length = 0;
        line.push(...p);
        skaters.part(3);
        star.begin(...p);
        star.play('led', star.led(what));
        audio.play('skate', { at: centre, gain: 0.35 });
      }),
      bus.on('hold:move', (e) => {
        if (!drawing) return;
        const p = spot(e.ray);
        if (!p) return;
        skaters.part(3);
        line.push(...p);
        star.draw(...p);
      }),
      bus.on('hold:end', () => {
        if (!drawing) return;
        drawing = star.open = false;
        skaters.part(3);
      }),
    ];
    ctx.eggs.define('figure-eight', async () => {
      const { leg } = ctx.walk;
      ctx.ceremony.begin('figure-eight', 40);
      drawing = star.open = false;
      skaters.part(16);
      star.play('show', star.rest(9));
      await ctx.rig.flyTo({ at: h.world([0, 0.1, MID + 0.02]), dist: 2.2, az: h.at.h + 0.08, el: 0.86, r: 0.5 });
      if (ctx.walk.leg === leg)
        await star.play(
          'show',
          star.own(0.165, () => star.finale(found)),
        );
      ctx.ceremony.end('figure-eight');
    });

    const brick = yourBrick(ctx, h);
    return {
      update(dt, t) {
        now += dt;
        brick.update(dt);
        skaters.update(dt, t);
        const { at } = touch.star;
        h.world(place3(star.x, 0.24 + star.air, star.z), v);
        at[0] = v.x;
        at[1] = v.y;
        at[2] = v.z;
      },
      dispose() {
        for (const f of off) f();
        brick.dispose();
        smoke.stop();
        blades?.stop();
        skaters.dispose();
        ice.dispose();
      },
    };
  },
};

/** What the camera has to fly round. */
function solids(h) {
  const box = (x, y, z, size, turn = 0) => h.solid({ type: 'box', at: [x, y, z], size, h: turn });
  for (let i = 0; i <= ARCH.n; i++) {
    const x = (i - ARCH.n / 2) * ARCH.w;
    h.solid({ type: 'cyl', at: [x, 0, row(x).z], r: 0.055, h0: 0, h1: ARCH.spring });
    if (i === ARCH.n) break;
    const q = x + ARCH.w / 2;
    box(q, ARCH.spring + ARCH.r * 0.8, row(q).z, [ARCH.w, ARCH.top - ARCH.spring - ARCH.r * 0.8, ARCH.deep], row(q).h);
  }
  for (const [x, z] of POLES) h.solid({ type: 'cyl', at: [x, 0, z], r: 0.02, h0: 0, h1: 1 });
  box(HUT.x, 0, HUT.z, [HUT.w + 0.06, (HUT.eaves + HUT.ridge) / 2, HUT.d + 0.06], HUT.h);
  box(0, FLOOR.y, row(0).z + 0.15, [0.39, 0.32, 0.12]);
  box(-0.98, 0, -0.12, [0.12, 0.38, 0.4]); // the bench, and the two on it
}
