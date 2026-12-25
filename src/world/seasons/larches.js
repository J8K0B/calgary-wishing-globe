// The last days of September. The larches of the Rockies, bare in winter, stand along the timberline in gold.
import { ROCKIES, GROUND } from '../../core/layout.js';
import { TAU, fbm3, rng, smoothstep } from '../../core/random.js';
import forest, { offTrail } from '../nature/forest.system.js';
import { glassAt } from '../nature/lib/shape.js';
import { WORLD } from './lib.js';

export const words = () => ({
  name: 'Larch season',
  meaning: 'For a week or two the larches in the Rockies are gold, and half of Calgary drives out to look. Then they drop every needle.',
  seen: 'Among the dark spruces, high on the slopes of the mountains, whole woods of larches have turned gold.',
});

const { sin, cos, hypot, exp } = Math,
  GOLD = [0xf4b92e, 0xeca51f, 0xf7ca4e, 0xe5931c, 0xd9b83c],
  MANY = 190;

/** Those that stand in the forest anyway, and with them the woods below the rock which nobody notices for the rest of the year. */
export function given({ terrain }) {
  const r = rng('larches'),
    all = forest.trees ?? [],
    out = all.filter((t) => t.kind === 'larch').map((t) => [t.x, t.y, t.z, t.s * 1.15, t.bend ?? 0, t.seed]);
  for (let tries = 0; out.length < MANY && tries < 30000; tries++) {
    const a = r.range(-1.4, 1.4),
      d = r.range(ROCKIES.inner - 0.4, 8.6),
      x = sin(a) * d,
      z = -cos(a) * d,
      y = terrain.heightAt(x, z),
      h = y - GROUND,
      s = r.range(0.27, 0.46);
    if (h < 0.42 || h > 2 || hypot(x, z) > glassAt(y + 0.6 * s, 0.16) || !offTrail(x, z, 0.5)) continue;
    const line = 1.12 + 0.7 * (fbm3(a * 4, 7.7, 1.3, 2) - 0.5),
      wood = smoothstep(0.42, 0.56, fbm3(x * 1.1 + 3, 5.5, z * 1.1, 2));
    if (r() > wood * exp(-(((h - line) / 0.36) ** 2)) || out.some((q) => hypot(q[0] - x, q[2] - z) < 0.11 + 0.1 * s)) continue;
    out.push([x, y - 0.02, z, s, r.range(0.1, 0.5), r()]);
  }
  return out.map((t) => t.map((q) => Math.round(q * 1e4) / 1e4));
}

/** A slender crown in steps, each a skirt with a ragged hem, so thin that the light comes through. */
function crown(k, [x, y, z, s, bend, seed]) {
  const { d } = k,
    steps = [3, 5, 9][d],
    m = [5, 7, 12][d],
    r = rng(`larch:${seed}`),
    p = [],
    n = [],
    i = [],
    lean = (h) => x - 0.16 * bend * h * h * s,
    wide = r.range(0.85, 1.2);
  for (let j = 0; j < steps; j++) {
    const f = j / steps,
      low = 0.1 + 0.82 * f,
      high = Math.min(1.03, low + (1.75 * 0.9) / steps),
      R = s * wide * (0.045 + 0.2 * (1 - f) ** 0.85) * (j ? 1 : 0.82),
      b = p.length / 3,
      turn = r() * TAU;
    p.push(lean(high), y + high * s, z);
    n.push(0, 1, 0);
    for (let q = 0; q < 2 * m; q++) {
      const a = turn + (q / (2 * m)) * TAU,
        long = q % 2 ? r.range(0.5, 0.72) : r.range(0.84, 1.2),
        h = low + (q % 2 ? 0.3 : -0.08 * long) * (0.9 / steps);
      p.push(lean(h) + sin(a) * R * long, y + h * s, z + cos(a) * R * long);
      n.push(sin(a) * 0.82, 0.57, cos(a) * 0.82);
      i.push(b, b + 1 + q, b + 1 + ((q + 1) % (2 * m)));
    }
  }
  k.emit(
    { p, n, g: new Array((p.length / 3) * 2).fill(0), i },
    {
      kind: 'leaf',
      color: GOLD[Math.floor(seed * 997) % GOLD.length],
      snow: 0.12,
      phase: seed % 1,
      wind: (X, Y) => 0.16 * ((Y - y) / s) ** 2,
      shade: (X, Y, Z) => 0.74 + 2.7 * Math.min(0.16, hypot(X - x, Z - z) / s),
    },
  );
}

export const piece = (trees = []) => ({
  ...WORLD,
  lod: [1.1, 6],
  static(k) {
    for (const t of trees) crown(k, t);
  },
  setup(ctx, h) {
    // the one that stands best for a visit: tall, and on the slope to the right of the Dome
    const t = trees.reduce((a, b) => (!a || b[3] - Math.abs(b[0] - 5.4) * 0.1 > a[3] - Math.abs(a[0] - 5.4) * 0.1 ? b : a), null);
    if (!t) return null;
    const touch = h.touch({
      id: 'larch',
      name: 'Alpine larch',
      meaning: 'A conifer that turns gold in September and stands bare all winter',
      at: [t[0], t[1] + t[3] * 0.55, t[2]],
      r: 0.24,
      order: 38.5,
      focus: { dist: 2, az: 0, el: 0.14 },
    });
    return { dispose: () => ctx.touch.remove(touch) };
  },
});
