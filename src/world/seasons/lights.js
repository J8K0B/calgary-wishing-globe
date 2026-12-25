// Lights in the poplars by the river, from late November until the Christmas trees go out. The owl's tree stays dark.
import { CatmullRomCurve3, Vector3 } from 'three';
import { POPLARS } from '../../core/layout.js';
import { rng } from '../../core/random.js';
import { grow } from '../nature/poplars.system.js';
import { bulb } from '../stampede/lib/lights.js';
import { WORLD } from './lib.js';

export const words = () => ({
  name: 'Lights by the river',
  meaning: 'Somebody has hung lights in the poplars. One tree stays dark. The owl insisted.',
  seen: 'Small warm lights are wound through the bare poplars by the river.',
});
const TREES = POPLARS.map((p, i) => [p, i]).slice(1),
  side = new Vector3(),
  up = new Vector3();

/** Round and round the trunk, out along the arms, and along some of what grows on them. A bulb moves with the wood it hangs on. */
function string(k, t) {
  const { d } = k,
    r = rng(`lights:${t.i}`),
    gap = [0.105, 0.06, 0.055][d],
    size = [0.0125, 0.0082, 0.0082][d];
  let turn = 0,
    n = 0;
  const wrap = (curve, a, b, thick, sway) => {
    const m = Math.round((curve.getLength() * (b - a)) / gap);
    for (let j = 0; j < m; j++) {
      const u = a + ((b - a) * (j + 0.5)) / m,
        p = curve.getPointAt(u),
        q = curve.getTangentAt(u);
      turn += 2.1;
      side.set(q.z, 0, -q.x);
      if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(side, q);
      p.addScaledVector(side, Math.cos(turn) * (thick(u) + size)).addScaledVector(up, Math.sin(turn) * (thick(u) + size));
      bulb(k, p.toArray(), size, n++ % 7 === 3 ? 'signal' : n % 7 === 0 ? 'turquoise' : 'lantern', { phase: t.phase, wind: sway(u, p) });
    }
  };
  wrap(t.leader, 0.2, 0.96, (u) => t.girth(u) * 1.05, (u, p) => t.sway(p.y - t.y, 0)); // prettier-ignore
  for (const l of t.limbs) {
    if (l.lvl === 3 || l.pts.length < 4 || (l.lvl === 2 && r() > 0.42)) continue;
    wrap(new CatmullRomCurve3(l.pts), 0.12, 1, (u) => l.r0 + (l.r1 - l.r0) * u, (u) => l.w0 + (l.w1 - l.w0) * u); // prettier-ignore
  }
}

export const piece = () => ({
  ...WORLD,
  two: false,
  shadow: false,
  lod: [1.7, 8],
  static(k, ctx) {
    for (const [p, i] of TREES) string(k, grow(ctx, p, i));
  },
  setup(ctx, h) {
    const lamps = TREES.map(([p]) =>
        h.lamp({ at: [p.x, ctx.terrain.heightAt(p.x, p.z) + 0.8, p.z], color: 'amber', power: 0.6, radius: 1.5 }),
      ),
      [p] = TREES[1],
      touch = h.touch({
        id: 'poplar-lights',
        name: 'Lights in the poplars',
        meaning: 'They come on when the street lamps do',
        at: [p.x, ctx.terrain.heightAt(p.x, p.z) + 1.1, p.z],
        r: 0.34,
        order: 39.5,
        focus: { dist: 2.4, az: 0.2, el: 0.06 },
      });
    return {
      dispose() {
        for (const l of lamps) l.remove();
        ctx.touch.remove(touch);
      },
    };
  },
});
