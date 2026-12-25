// Ten days in July. Every lamp post wears a white hat, and so does the Tower. Fans of cloth hang round the Dome, and pancakes stand about wherever one looks.
import { ANCHORS, DOME, LAMPS, rimAt } from '../../core/layout.js';
import { mixColor } from '../../core/kit.js';
import { TAU, rng } from '../../core/random.js';
import { room } from '../nature/undergrowth.system.js';
import { bale } from '../stampede/lib/parts.js';
import { WORLD, whiteHat } from './lib.js';

export const words = () => ({
  name: 'Stampede time',
  meaning: 'For ten days in July the whole city wears a hat, even the Tower. The snow stays. This is a snow globe.',
  seen: 'Every lamp post wears a white cowboy hat, and the Calgary Tower wears a very large one. Fans of red and white cloth hang round the Dome, and stacks of pancakes stand on bales of hay.',
});

const { sin, cos, max, min, atan2, PI } = Math,
  FANS = 48,
  FAN = 0.235,
  // from the hub outward: how far, and which colour
  RINGS = [[0.08, 0.36, 'signal'], [0.36, 0.68, 'canvas'], [0.68, 1, 'crimson']], // prettier-ignore
  TOWER = ANCHORS.tower,
  HAT_Y = 4.575; // the foot of the hat lies on the white roof of the Tower's head

/** Half a rosette of pleated cloth, as they hang them from the front of a grandstand. Its straight side is up. */
function fan(k, at, turn, slope, phase) {
  const { d } = k,
    n = [6, 18, 36][d];
  k.at(at, [0, turn, slope], () => {
    for (const [a, b, color] of d
      ? RINGS
      : [
          [0, 0.5, 'canvas'],
          [0.5, 1, 'signal'],
        ])
      // prettier-ignore
      k.sheet(
        (u, v) => {
          const t = PI * (1 + u),
            q = a + (b - a) * v,
            pleat = d ? 0.0085 * (d === 2 ? cos(u * PI * 12) : cos(u * PI * 9)) * q : 0;
          return [cos(t) * q * FAN, sin(t) * q * FAN, 0.012 + 0.02 * q + pleat];
        },
        n,
        1,
        { kind: 'cloth', color, snow: 0, phase, wind: (x, y) => max(0, min(1, (-0.2 * y) / FAN)), shade: d ? (x, y, z) => 0.84 + 9 * (z - 0.012 - 0.02 * (Math.hypot(x, y) / FAN)) : undefined },
      );
    if (d) k.ball(0.022, { at: [0, -0.006, 0.02], scale: [1, 1, 0.5], sub: d - 1, kind: 'cloth', color: 'amber', snow: 0 });
  });
}

/** Pancakes for somebody very hungry. r: their radius. */
function stack(k, at, turn, r, seed) {
  const { d } = k,
    g = rng(`stack:${seed}`),
    n = d ? 5 + (seed % 3) : 3,
    t = d ? 0.2 : 0.38,
    cake = { kind: 'leather', rough: 0.62, snow: 0 },
    syrup = { kind: 'lacquer', color: mixColor('leather', 'amber', 0.3), rough: 0.07, snow: 0 };
  k.at(
    at,
    [0, turn, 0],
    () => {
      k.lathe([[0.7, 0], [1.28, 0.09], [1.2, 0.1], [0.1, 0.07]], { seg: d ? 26 : 18, kind: 'lacquer', color: 'felt', rough: 0.2, snow: 0 }); // prettier-ignore
      let y = 0.07;
      for (let i = 0; i < n; i++) {
        const q = g.range(0.93, 1.05),
          o = {
            at: [g.range(-0.05, 0.05), y, g.range(-0.05, 0.05)],
            rot: [g.range(-0.03, 0.03), g() * TAU, g.range(-0.03, 0.03)],
            ...cake,
          };
        if (d)
          k.lathe([[0.001, 0], [0.86 * q, 0], [0.98 * q, 0.05], [q, 0.1], [0.96 * q, 0.16], [0.84 * q, t], [0.001, t]], {
            seg: d === 2 ? 34 : 20,
            crease: 3,
            ...o,
            color: 'strawDark',
            tint: (x, h) => (h > 0.02 && h < 0.18 ? 'straw' : mixColor('strawDark', 'cedarwood', 0.45)),
          }); // prettier-ignore
        else k.cyl(0.96 * q, 0.96 * q, t - 0.05, { base: true, seg: 18, ...o, color: i % 2 ? 'straw' : 'strawDark' });
        y += t;
      }
      if (!d) return void k.cyl(0.78, 0.72, 0.05, { at: [0, y - 0.03, 0], base: true, seg: 18, ...syrup });
      const drip = (a) => max(0, sin(a * 3 + seed)) ** 2 * 0.75 + max(0, sin(a * 5 + seed * 2)) ** 3 * 0.45;
      k.sheet(
        (u, v) => {
          const a = u * TAU,
            q = v * (0.93 + drip(a)),
            out = min(q, 0.99 + 0.03 * sin(a * 3)),
            down = max(0, q - out);
          return [sin(a) * (out + (down > 0 ? 0.03 : 0)), y + 0.035 - 0.03 * v * v - down, cos(a) * (out + (down > 0 ? 0.03 : 0))];
        },
        d === 2 ? 64 : 24,
        d === 2 ? 12 : 6,
        { exact: true, two: true, ...syrup },
      );
      k.box(0.42, 0.16, 0.38, {
        at: [0.04, y + 0.1, 0.02],
        rot: [0.03, 0.5, 0.05],
        kind: 'lacquer',
        color: mixColor('amber', 'canvas', 0.55),
        rough: 0.25,
        bevel: 0.05,
        snow: 0,
      });
    },
    r,
  );
}

/** One stack beside every second lamp, where nobody trips over it. */
function tables(terrain) {
  const out = [];
  for (const i of [1, 2, 4, 5, 7, 9]) {
    const l = LAMPS[i];
    for (let j = 0; j < 16; j++) {
      const a = i * 2 + j * 2.4,
        x = l.x + sin(a) * 0.42,
        z = l.z + cos(a) * 0.42;
      if (!terrain.clear(x, z, { shore: 0.24, path: 0.5, edge: 0.4 }) || room(x, z) < 0.12) continue;
      out.push({ i, x, y: terrain.heightAt(x, z), z, turn: i * 1.3 });
      break;
    }
  }
  return out;
}

export const piece = () => ({
  ...WORLD,
  lod: [1.8, 9],
  static(k, ctx) {
    const { terrain } = ctx;
    LAMPS.forEach(({ x, z }, i) =>
      whiteHat(k, [x, terrain.heightAt(x, z) + 0.858, z], [0.05 * sin(i * 3), 0.4 * sin(i * 5.1), 0.07 * cos(i * 2)], 0.33),
    );
    whiteHat(k, [TOWER.x, terrain.heightAt(TOWER.x, TOWER.z) + HAT_Y, TOWER.z], [0.05, 0.42, 0.13], 1.08);
    for (let i = 0; i < FANS; i++) {
      const a = ((i + 0.5) / FANS) * TAU,
        [x, y, z] = rimAt(a, 0.052),
        [, y0] = rimAt(a - 0.03),
        [, y1] = rimAt(a + 0.03);
      fan(k, [x, y - 0.15, z], a + DOME.h, atan2(y1 - y0, 0.06 * DOME.r), (i * 0.37) % 1);
    }
    for (const q of tables(terrain)) {
      bale(k, [q.x, q.y - 0.012, q.z], [0, q.turn, 0], 0.3, 0.125, 0.19, q.i);
      stack(k, [q.x, q.y + 0.112, q.z], q.turn, 0.066, q.i);
    }
  },
  setup(ctx, h) {
    const [q] = tables(ctx.terrain),
      touches = [
        h.touch({
          id: 'tower-hat',
          name: 'The Tower’s hat',
          meaning: 'Made to measure. It took a while to find the right ladder',
          at: [TOWER.x, ctx.terrain.heightAt(TOWER.x, TOWER.z) + HAT_Y + 0.2, TOWER.z],
          r: 0.4,
          order: 20.5,
          focus: { dist: 3, az: 0.1, el: 0.08 },
        }),
      ];
    if (q)
      touches.push(
        h.touch({
          id: 'pancake-stack',
          name: 'Pancakes',
          meaning: 'Take one. In July there is always somebody who hands you a pancake',
          at: [q.x, q.y + 0.17, q.z],
          r: 0.15,
          order: 34.6,
          focus: { dist: 0.9, az: 0, el: 0.22 },
        }),
      );
    return {
      dispose() {
        for (const t of touches) ctx.touch.remove(t);
      },
    };
  },
});
