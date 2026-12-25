// The hitching rail where Toonie waits (creatures/horse.system.js): two posts and a rail polished by reins, a bucket with ice on it, hay, a lantern, and a small
// board with her name. The piece has the same place as the horse, and faces the way she looks: whatever is in front of her has a positive z.
import { TAU } from '../../core/random.js';
import { READ, SHOW, fitText } from '../../core/ink.js';
import { css } from '../../core/palette.js';
import { bale, block, cap, groundOf, heap, post, rope } from './lib/parts.js';
import { lantern } from './lib/lights.js';

const { sin, cos, PI } = Math,
  Z = 0.42, //        how far before the middle of the horse
  HALF = 0.25,
  HIGH = 0.262;

const nameplate = (ctx) =>
  ctx.ink.region('rail:name', 384, 176, (c, { w, h }) => {
    c.fillStyle = css('leatherDark');
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    fitText(c, 'TOONIE', w * 0.84, h * 0.62, SHOW);
    c.fillText('TOONIE', w / 2, h * 0.57);
    fitText(c, 'Ask her first. Then offer the carrot.', w * 0.88, h * 0.2, READ, 600);
    c.fillText('Ask her first. Then offer the carrot.', w / 2, h * 0.84);
  });

export default {
  id: 'rail',
  anchor: 'horse',
  lod: [2.2, 9],
  static(k, ctx, h) {
    const ground = groundOf(ctx, h),
      ink = nameplate(ctx);
    for (const s of [-1, 1]) {
      const y = ground(s * HALF, Z);
      post(k, s * HALF, Z, y - 0.03, y + HIGH + 0.05, 0.017, { round: true, color: 'weathered', wob: 0.002 });
      cap(k, [s * HALF, y + HIGH + 0.05, Z], 0.017, 0.017, 0.013);
      heap(k, s * HALF, Z + 0.01, 0.075, 0.06, 0.028, ground);
      // the brace that has kept it upright since somebody backed a wagon into it
      if (k.d)
        k.cyl(0.009, 0.009, 0.2, {
          at: [s * (HALF + 0.05), y + 0.085, Z],
          rot: [0, 0, s * 0.52],
          seg: 9,
          kind: 'wood',
          color: 'weathered',
          grain: 'y',
        });
    }
    const y = ground(0, Z) + HIGH;
    k.cyl(0.0155, 0.0145, HALF * 2 + 0.11, {
      at: [0, y, Z],
      rot: [0, 0, PI / 2],
      seg: 12,
      bevel: 0.003,
      kind: 'wood',
      color: 'cedarwood',
      grain: 'y',
      rough: 0.45,
      wob: 0.0025,
      snow: 0.2,
    });
    // snow lies on the rail, except where the reins have been
    for (const [a, b] of [[-0.29, -0.15], [0.02, 0.22]]) cap(k, [(a + b) / 2, y + 0.013, Z], (b - a) / 2, 0.012, 0.012); // prettier-ignore
    if (k.d) {
      // a halter rope nobody uses, two turns round the rail and the rest of it in a loop
      const x = -0.075,
        r = 0.0185;
      for (const o of [0, 0.011]) k.tube(Array.from({ length: 9 }, (_, i) => [x + o, y + cos((i / 9) * TAU) * r, Z + sin((i / 9) * TAU) * r]), 0.0042, { closed: true, steps: 14, seg: 6, kind: 'straw', color: 'canvas', snow: 0 }); // prettier-ignore
      rope(k, [[x, y - r, Z], [x - 0.02, y - 0.07, Z + 0.012], [x - 0.052, y - 0.105, Z + 0.016], [x - 0.082, y - 0.06, Z + 0.014], [x - 0.07, y - 0.012, Z + 0.02]], 0.0042, { color: 'canvas', steps: 14 }); // prettier-ignore
    }
    // her name
    k.at([0.105, y - 0.078, Z + 0.021], [-0.05, 0, 0.025], () => {
      block(k, 0.168, 0.077, 0.008, { bevel: 0.002, kind: 'paint', color: 'canvas', ink, snow: 0.2 });
      if (k.d) for (const s of [-1, 1]) k.tube([[s * 0.066, 0.036, 0], [s * 0.066, 0.068, -0.012]], 0.0018, { straight: true, seg: 5, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    });
    // a bucket, and the ice that somebody has broken this morning
    const bx = -0.2,
      bz = Z - 0.115,
      by = ground(bx, bz);
    k.at([bx, by, bz], [0, 0.5, 0], () => {
      k.lathe([[0.034, 0], [0.037, 0.003], [0.05, 0.078], [0.053, 0.08], [0.0515, 0.083], [0.0485, 0.081], [0.046, 0.062]], { seg: 18, kind: 'metal', color: 'steel', rough: 0.45, snow: 0.2 }); // prettier-ignore
      k.cyl(0.0465, 0.0465, 0.004, { at: [0, 0.063, 0], seg: 16, kind: 'ice', color: 'ice', snow: 0.3 });
      if (k.d) {
        k.tube(Array.from({ length: 9 }, (_, i) => [cos((i / 8) * PI) * 0.052, 0.079 + sin((i / 8) * PI) * 0.012, 0.006 + sin((i / 8) * PI) * 0.05]), 0.0022, { seg: 5, steps: 10, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
        for (const t of [0.022, 0.058]) k.cyl(0.0425 + t * 0.09, 0.043 + t * 0.09, 0.0035, { at: [0, t, 0], seg: 18, open: true, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
        k.box(0.03, 0.006, 0.024, { at: [0.012, 0.068, 0.008], rot: [0.2, 0.6, 0.35], bevel: 0.001, kind: 'ice', color: 'ice' });
      }
    });
    heap(k, bx, bz, 0.085, 0.08, 0.016, ground, { hollow: 0.7 });
    // hay where she can reach it, and the rest of the bale
    const hx = 0.055,
      hz = Z - 0.07;
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          r = 1 - v,
          q = 1 + 0.22 * sin(a * 3 + 1) + 0.12 * sin(a * 7),
          X = hx + sin(a) * 0.105 * r * q,
          Y = hz + cos(a) * 0.072 * r * q;
        return [X, ground(X, Y) + 0.042 * (1 - r * r) + (k.d ? 0.007 * sin(a * 11 + v * 9) * r : 0) - 0.002, Y];
      },
      [8, 16, 30][k.d],
      [2, 4, 8][k.d],
      { kind: 'hay', color: 'straw', exact: true, snow: 0.15, rough: 0.9 }, // prettier-ignore
    );
    if (k.d === 2) {
      const r = k.rng;
      for (let i = 0; i < 90; i++) {
        const a = r() * TAU,
          d = 0.03 + 0.11 * r(),
          X = hx + sin(a) * d * 1.1,
          Y = hz + cos(a) * d * 0.8;
        k.cyl(0.0011, 0.0008, 0.03 + 0.035 * r(), { at: [X, ground(X, Y) + 0.012 + 0.03 * (1 - d / 0.14) * r(), Y], rot: [PI / 2 + (r() - 0.5) * 0.9, r() * TAU, 0], seg: 3, open: true, kind: 'straw', color: r() < 0.4 ? 'strawDark' : 'straw', snow: 0 }); // prettier-ignore
      }
    }
    const [ox, oz] = [0.37, Z + 0.015];
    bale(k, [ox, ground(ox, oz) - 0.004, oz], [0, 1.9, 0], 0.19, 0.088, 0.108, 5);
    cap(k, [ox, ground(ox, oz) + 0.083, oz], 0.085, 0.045, 0.02, { rot: [0, 1.9, 0] });
    // a lantern on an iron hook, so that nobody walks into her at night
    const lx = -HALF;
    k.tube([[lx, y + 0.02, Z], [lx - 0.012, y + 0.062, Z], [lx - 0.05, y + 0.07, Z], [lx - 0.062, y + 0.056, Z]], 0.0036, { seg: 5, steps: 8, kind: 'metal', color: 'iron', snow: 0.2 }); // prettier-ignore
    lantern(k, [lx - 0.062, y - 0.028, Z], 0.078);
  },
  setup(ctx, h) {
    nameplate(ctx);
    h.lamp({ at: [-HALF - 0.062, HIGH + 0.01, Z], color: 'lantern', power: 0.5, radius: 1.1 });
    for (const s of [-1, 1]) h.solid({ type: 'cyl', at: [s * HALF, 0, Z], r: 0.03, h0: 0, h1: 0.34 });
    h.solid({ type: 'box', at: [0, HIGH, Z], size: [0.6, 0.05, 0.05] });
    h.solid({ type: 'box', at: [0.37, 0.05, Z + 0.015], size: [0.14, 0.12, 0.2] });
    return {};
  },
};
