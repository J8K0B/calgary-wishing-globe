// The thirtieth of September. The larches are gold, and orange shirts hang on a fence by the river.
import { post } from '../stampede/lib/parts.js';
import * as larches from './larches.js';

export const words = () => ({
  name: 'Orange Shirt Day',
  meaning: 'Orange shirts hang on the fence today. Every child matters.',
  seen: 'A row of orange shirts, most of them small, hangs on a fence by the river.',
});
export const { given } = larches;

const AT = { x: 1.8, z: 8.5, h: 0.25 },
  // where on the rail, and how large
  SHIRTS = [[-0.66, 0.92], [-0.43, 0.7], [-0.2, 1.12], [0.03, 0.78], [0.24, 0.62], [0.44, 0.86], [0.67, 1.02]], // prettier-ignore
  CUT = [[-0.3, -1], [0.3, -1], [0.3, -0.42], [0.47, -0.55], [0.6, -0.33], [0.23, 0], [0.12, 0], [0, -0.08], [-0.12, 0], [-0.23, 0], [-0.6, -0.33], [-0.47, -0.55], [-0.3, -0.42]], // prettier-ignore
  RAIL = 0.262;

function fence(k, ground) {
  const { d } = k,
    wood = { kind: 'wood', color: 'weathered', snow: 0.8 };
  for (const x of [-0.84, -0.28, 0.28, 0.84])
    post(k, x, -0.012, ground(x, 0) - 0.05, ground(x, 0) + 0.3, 0.017, { round: true, color: 'weathered' });
  for (const y of [0.135, RAIL])
    k.tube([[-0.9, ground(-0.9, 0) + y, 0.008], [0, ground(0, 0) + y + 0.004, 0.012], [0.9, ground(0.9, 0) + y, 0.008]], 0.0115, { seg: d === 2 ? 10 : 8, steps: d ? 10 : 2, ...wood }); // prettier-ignore
  SHIRTS.forEach(([x, s], i) => {
    const l = 0.158 * s;
    k.at([x, ground(x, 0) + RAIL + 0.012, 0.024], [0.03, 0, 0], () =>
      k.extrude(
        CUT.map(([u, v]) => [u * l * 0.98, v * l]),
        0.004,
        { kind: 'cloth', color: 0xee6a12, snow: 0.1, phase: (i * 0.31) % 1, wind: (u, v) => Math.max(0, Math.min(0.5, (-0.42 * v) / l)) },
      ),
    );
  });
}

export const piece = (trees) => {
  const gold = larches.piece(trees);
  return {
    ...gold,
    static(k, ctx, h) {
      gold.static(k, ctx, h);
      const c = Math.cos(AT.h),
        s = Math.sin(AT.h);
      k.at([AT.x, 0, AT.z], [0, AT.h, 0], () => fence(k, (x, z) => ctx.terrain.heightAt(AT.x + x * c + z * s, AT.z - x * s + z * c)));
    },
    setup(ctx, h) {
      const tree = gold.setup(ctx, h),
        touch = h.touch({
          id: 'orange-shirts',
          name: 'Orange shirts',
          meaning: 'Every child matters',
          at: [AT.x, ctx.terrain.heightAt(AT.x, AT.z) + 0.2, AT.z],
          r: 0.42,
          order: 36.6,
          focus: { dist: 1.9, az: 0.1, el: 0.08 },
        });
      return {
        dispose() {
          tree?.dispose();
          ctx.touch.remove(touch);
        },
      };
    },
  };
};
