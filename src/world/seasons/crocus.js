// April. The first prairie crocuses come up through the snow, on the banks that lie toward the sun.
import { TAU, clamp, rng, smoothstep } from '../../core/random.js';
import { room } from '../nature/undergrowth.system.js';
import { WORLD } from './lib.js';

export const words = () => ({
  name: 'Crocus time',
  meaning: 'The first prairie crocuses are out. They wear fur, because they know April.',
  seen: 'Pale violet crocuses with yellow hearts stand in groups in the snow, on the banks of the river and below the Dome.',
});

const { sin, cos, hypot, PI } = Math,
  VIOLET = [0x8f79d0, 0xa28fdb, 0x7c68c2, 0xb4a6e4],
  // [x, z, how many roots, how far they spread]
  PATCHES = [[2.2, 8.55, 18, 0.55], [-0.9, 8.45, 10, 0.35], [4.0, 3.0, 18, 0.6], [5.5, 6.6, 10, 0.4], [-4.9, 1.9, 15, 0.55], [-2.6, 3.35, 10, 0.4], [7.4, 5.6, 11, 0.45], [-6.9, 4.7, 12, 0.5], [6.1, -0.6, 10, 0.4], [-0.6, 5.65, 9, 0.35]]; // prettier-ignore

function beds(terrain) {
  const r = rng('crocus'),
    out = [];
  for (const [cx, cz, n, wide] of PATCHES)
    for (let i = 0, tries = 0; i < n && tries < n * 9; tries++) {
      const x = cx + r.gauss() * wide * 0.55,
        z = cz + r.gauss() * wide * 0.55;
      if (!terrain.clear(x, z, { shore: 0.16, path: 0.4, edge: 0.45 }) || room(x, z) < 0.05) continue;
      if (out.some((q) => hypot(q.x - x, q.z - z) < 0.075)) continue;
      // several from one root, and each leans its own way
      const n = r.int(1, 4),
        turn = r() * TAU,
        tone = r.int(0, 3),
        s = r.range(0.8, 1.2);
      for (let j = 0; j < n; j++) {
        const h = turn + j * 2.4,
          out1 = n > 1 ? 0.016 : 0;
        out.push({
          x: x + sin(h) * out1,
          y: terrain.heightAt(x, z),
          z: z + cos(h) * out1,
          s: s * r.range(0.78, 1.08),
          h,
          lean: n > 1 ? r.range(0.14, 0.44) : r.range(0.02, 0.2),
          open: r.range(0.12, 1),
          tone: (tone + (r() < 0.25 ? 1 : 0)) % 4,
          seed: r(),
        });
      }
      i++;
    }
  return out;
}

/** One flower: six pointed cups of petal, a yellow heart, a stem in its fur, and under the flower a ruff of the same. */
function flower(k, q) {
  const { d } = k,
    H = 0.05,
    L = 0.04,
    leaf = { kind: 'leaf', snow: 0, phase: q.seed, wind: (x, y) => 0.32 * clamp(y / 0.09) },
    violet = VIOLET[q.tone],
    fur = { kind: 'fur', color: 'sage', snow: 0, phase: q.seed };
  k.at(
    [q.x, q.y - 0.004, q.z],
    [q.lean, q.h, 0],
    () => {
      const petals = d ? 6 : 3,
        wide = d ? 0.0125 : 0.021,
        spread = 0.008 + 0.021 * q.open;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * TAU,
          inner = i % 2 ? 0.94 : 1;
        k.sheet(
          (u, v) => {
            const w = wide * Math.sin(PI * (0.14 + 0.8 * v)) ** 0.8 * (v > 0.99 ? 0.12 : 1),
              x = (u - 0.5) * 2 * w,
              out = (0.003 + spread * smoothstep(0, 0.75, v) + 0.012 * q.open * v * v) * inner - (0.35 * (x * x)) / wide,
              y = H + L * v * (1 - 0.22 * q.open * v) * inner;
            return [cos(a) * x + sin(a) * out, y, -sin(a) * x + cos(a) * out];
          },
          [1, 2, 3][d],
          [1, 2, 4][d],
          { ...leaf, color: violet, shade: (x, y) => 0.78 + 0.36 * clamp((y - H) / L) },
        );
      }
      if (!d) return;
      k.ball(0.0072, { at: [0, H + 0.0085, 0], scale: [1, 0.8, 1], sub: d - 1, kind: 'wool', color: 'amber', snow: 0 });
      k.cyl(0.0024, 0.0036, H, { base: true, seg: d === 2 ? 8 : 6, open: true, ...fur });
      if (d < 2) return;
      // silver hairs: on the ruff, on the stem, and on the backs of the petals they came through the snow in
      const r = rng(`crocus:${q.seed}`);
      for (let i = 0; i < 20; i++) {
        const ruff = i < 13,
          a = i * 2.4,
          y = ruff ? H - 0.004 : r.range(0.008, H - 0.006);
        k.cyl(ruff ? 0.0011 : 0.0006, 0.0002, ruff ? 0.019 : 0.009, {
          at: [sin(a) * (ruff ? 0.0085 : 0.0062), y + (ruff ? 0.0065 : 0), cos(a) * (ruff ? 0.0085 : 0.0062)],
          rot: [cos(a) * (ruff ? 0.62 : 1.3), 0, -sin(a) * (ruff ? 0.62 : 1.3)],
          seg: 3,
          open: true,
          kind: 'wool',
          color: 'felt',
          snow: 0,
        });
      }
    },
    q.s,
  );
}

export const piece = () => ({
  ...WORLD,
  lod: [1.3, 7],
  static(k, ctx) {
    for (const q of beds(ctx.terrain)) flower(k, q);
  },
  setup(ctx, h) {
    const q = beds(ctx.terrain)[4],
      touch = h.touch({
        id: 'crocus',
        name: 'Prairie crocus',
        meaning: 'The first flower of the year on the hills around Calgary, in a fur coat',
        at: [q.x, q.y + 0.06, q.z],
        r: 0.16,
        order: 36.5,
        focus: { dist: 0.55, az: 0.15, el: 0.2 },
      });
    return { dispose: () => ctx.touch.remove(touch) };
  },
});
