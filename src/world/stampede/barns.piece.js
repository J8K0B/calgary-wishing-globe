// Three barns in a row, with their doors open: the wagons are out on the road and wait for the horn (wagons.system.js).
import { groundOf } from './lib/parts.js';
import { ROW, SLATE, easel, ink, slate, yard } from './barns.js';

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
      h.solid({ type: 'box', at: [r.x, 0.27, r.z], size: [0.52, 0.56, 0.52], h: r.h });
    }
    return {};
  },
};
