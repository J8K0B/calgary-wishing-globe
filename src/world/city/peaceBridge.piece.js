// The Peace Bridge over the Bow, in front, where the lens is: walkers on both sides, wheels in the middle, and after dark a red lantern lying on the ice.
import { B, build } from './bridge/shape.js';
import { makeWalkers } from './bridge/people.js';
import { GROUND } from '../../core/layout.js';

export default {
  id: 'peaceBridge',
  anchor: 'peaceBridge',
  y: GROUND,
  lod: [2.8, 13],
  static: build,
  setup(ctx, h) {
    for (const x of [-0.95, 0, 0.95]) h.lamp({ at: [x, 0.45, 0], color: 'amber', power: 0.75, radius: 1.25 });
    const people = makeWalkers(ctx, h),
      p = h.world([0, 0, 0]);
    let light = null,
      t = 0;
    h.touch({
      id: 'peace-bridge',
      name: 'The Peace Bridge',
      meaning: 'For everybody on foot and on wheels, over the Bow since 2012. People here say it looks like a finger trap.',
      at: [0, 0.5, 0],
      r: 0.62,
      order: 12,
      focus: { dist: 2.4, az: 1.16, el: 0.19, clear: 1.5, front: 0.85 }, // the glass is close: from the end one sees into it
      act() {
        people.greet();
        light ??= ctx.lights.glow();
        t = 0;
      },
    });
    return {
      update(dt) {
        people.update(dt);
        if (!light) return;
        // a light runs through the tube, once there and once back
        t += dt / (ctx.calm ? 5 : 3);
        const x = -Math.cos(t * Math.PI * 2) * B.half * 0.9,
          e = 1.5 * Math.sin(Math.min(1, t) * Math.PI);
        h.world([x, 0.5, 0], p);
        light.set(p.x, p.y, p.z, 1.3, e, e * 0.62, e * 0.34);
        if (t >= 1) {
          light.off();
          light = null;
        }
      },
      dispose() {
        light?.off();
        people.dispose();
      },
    };
  },
};
