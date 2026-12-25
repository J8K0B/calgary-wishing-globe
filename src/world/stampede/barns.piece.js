// Three barns in a row, with their doors open: the wagons are out on the road and wait for the horn (wagons.system.js).
import { Vector3 } from 'three';
import { groundOf } from './lib/parts.js';
import { HORN, ROW, SLATE, TEAMS, easel, ink, slate, yard } from './barns.js';

export default {
  id: 'barns',
  anchor: 'barns',
  lod: [2.8, 11],
  static(k, ctx, h) {
    const ground = groundOf(ctx, h),
      I = ink(ctx),
      last = ctx.ink.region('barns:slate', 256, 256, slate(null));
    yard(k, I, ground);
    k.at([SLATE[0], ground(SLATE[0], SLATE[1]), SLATE[1]], [0, SLATE[2], 0], () => {
      easel(k);
      k.at([0, 0.188, 0.0056], [-0.1, 0, 0], () => k.quad(0.166, 0.166, { kind: 'paint', color: 'slate', ink: last, snow: 0, rough: 0.9 }));
    });
  },
  setup(ctx, h) {
    ink(ctx);
    for (const r of ROW) {
      h.lamp({ at: [r.x - 0.02, 0.2, r.z + 0.16], color: 'lantern', power: 0.55, radius: 1.2 });
      // the lamp over the door reaches as far as the teams that wait
      h.lamp({ at: [r.x + 0.1, 0.42, r.z + 0.44], color: 'lantern', power: 0.95, radius: 1.8 });
      h.solid({ type: 'box', at: [r.x, 0.27, r.z], size: [0.52, 0.56, 0.52], h: r.h });
    }
    h.lamp({ at: [HORN[0], 0.32, HORN[1]], color: 'lantern', power: 0.4, radius: 0.9 });
    const order = () => (ctx.systems?.wagons?.told ? ctx.wagons.order : null),
      from = [],
      at = new Vector3();
    h.touch({
      id: 'barns',
      name: 'The barns',
      meaning: 'Three barns, three teams, and beans on the stove. The iron horse on the roof knows where the wind comes from.',
      at: [0, 0.34, 0],
      r: 0.62,
      order: 43,
      focus: { dist: 2.3, az: 0.3, el: 0.2 },
      act() {
        ctx.systems?.wagons?.spin?.();
        // what lay on the edge of the roof comes down
        const r = ROW[(Math.random() * ROW.length) | 0];
        for (const s of [-1, 1]) {
          h.world([r.x + s * 0.27, 0.3, r.z + 0.1], at).toArray(from);
          ctx.vapour.puff({ at: from, count: 5, size: 0.05, spread: 0.12, color: 'snow', seconds: 1.1, opacity: 0.6 });
        }
        ctx.audio.play('snow.slide', { at: from, gain: 0.5, caption: 'Snow slides off a roof' });
      },
    });
    h.touch({
      id: 'slate',
      name: 'The slate',
      meaning: 'Who came in first, second and third. It is chalk, so it can change.',
      at: [SLATE[0], 0.2, SLATE[1]],
      r: 0.13,
      order: 43.5,
      focus: { dist: 0.85, az: SLATE[2] + h.at.h, el: 0.1 },
      act() {
        const o = order();
        ctx.audio.play('wood.knock', { at: h.world([SLATE[0], 0.2, SLATE[1]], at).toArray(from), gain: 0.3, caption: '' });
        ctx.say?.(
          o
            ? `Last race: ${TEAMS[o[0]].say} first, ${TEAMS[o[1]].say} second, ${TEAMS[o[2]].say} third.`
            : 'No race yet today. The klaxon is right beside it.',
          { seconds: 6 },
        );
      },
    });
    return {};
  },
};
