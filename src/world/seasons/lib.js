// What the seasons share: lines of pennants, scarves for cold posts, and a white hat of any size.
import { HAT, brimAt, crownAt } from '../plaza/hat-shape.js';
import { cord, sagging } from '../stampede/lib/parts.js';
import { TAU, clamp, smoothstep } from '../../core/random.js';

const { sin, cos, hypot, atan2, floor, max, min, round, exp } = Math;

/** The things of a season stand all over the globe, so the origin of their piece is the middle of the world. */
export const WORLD = { anchor: { x: 0, z: 0, h: 0 }, y: 0, two: true };

/** A line of pennants from a to b. gap: from one to the next; colors take turns. The middle of the line swings, and the tips fly. */
export function pennants(k, a, b, { gap = 0.09, sag = 0.12, colors = ['signal', 'canvas'], w = 0.064, h = 0.092, phase = 0.3 } = {}) {
  const { d } = k,
    dx = b[0] - a[0],
    dz = b[2] - a[2],
    n = max(2, round(hypot(dx, dz) / gap)),
    line = sagging(a, b, sag, n * 2),
    loose = (t) => 0.9 * t * (1 - t),
    along = (x, y, z) => loose(clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
  if (d) cord(k, line, 0.0032, 'canvasDark', { straight: true, wind: along, phase });
  for (let i = 0; i < n; i++) {
    const hang = loose((i + 0.5) / n);
    k.at(line[2 * i + 1], [0, atan2(-dz, dx), 0], () =>
      k.sheet((u, v) => [(u - 0.5) * w * v, (v - 1) * h, 0], d === 2 ? 4 : 1, [1, 2, 6][d], {
        kind: 'cloth',
        color: colors[i % colors.length],
        snow: 0,
        phase,
        wind: (x, y) => min(1, hang - (0.55 * y) / h),
      }),
    );
  }
}

/** A knitted scarf round a post: two turns, a knot, and two ends for the wind. at: on the middle of the post; r: how thick the post is there; a: where the knot looks. */
export function scarf(k, at, r, a, [one, two], phase = 0.5) {
  const { d } = k,
    wool = { kind: 'wool', snow: 0.12, phase },
    R = r + 0.012;
  k.at(at, [0, a, 0], () => {
    const end = (s, l, rows) =>
      k.sheet(
        (u, v) => [(u - 0.5) * 0.036 + s * (0.01 + 0.012 * (1 - v)), (v - 1) * l, R + 0.012 + 0.008 * sin(v * 3)],
        d === 2 ? 4 : 1,
        rows,
        {
          ...wool,
          color: one,
          tint: (x, y) => (floor((y + 1.0001) / 0.0195) % 2 ? one : two),
          wind: (x, y) => 0.6 * clamp(-y / l),
        },
      );
    if (!d) {
      k.cyl(R + 0.016, R + 0.016, 0.052, { seg: 20, open: true, ...wool, color: one });
      for (const [s, l] of [[-1, 0.15], [1, 0.11]]) end(s, l, 2); // prettier-ignore
      return;
    }
    for (const [y, c] of [
      [-0.011, one],
      [0.012, two],
    ])
      // prettier-ignore
      k.tube(
        Array.from({ length: 13 }, (_, i) => [sin((i / 13) * TAU) * R, y + 0.004 * sin((i / 13) * TAU + y * 90), cos((i / 13) * TAU) * R]),
        0.0128,
        { closed: true, seg: d === 2 ? 10 : 9, steps: d === 2 ? 34 : 20, ...wool, color: c },
      );
    k.ball(0.0175, { at: [0, 0, R + 0.009], scale: [1.15, 1.05, 0.8], sub: d, ...wool, color: one });
    end(-1, 0.156, d === 2 ? 16 : 8);
    end(1, 0.117, d === 2 ? 12 : 6);
    if (d < 2) return;
    // the fringe
    for (const [s, l] of [
      [-1, 0.156],
      [1, 0.117],
    ])
      // prettier-ignore
      for (let i = 0; i < 6; i++)
        k.cyl(0.0014, 0.0018, 0.02, {
          at: [((i + 0.5) / 6 - 0.5) * 0.036 + s * 0.022, -l - 0.009, R + 0.012],
          seg: 5,
          open: true,
          ...wool,
          color: i % 2 ? one : two,
          wind: 0.62,
        });
  });
}

/** Rows of points, each a function of the angle, as one skin. The first row lies lowest. */
function skin(k, n, list, o) {
  k.sheet(
    (u, v) => {
      const x = v * (list.length - 1),
        i = min(list.length - 2, floor(x + 1e-6)),
        f = x - i,
        p = list[i](u * TAU),
        q = f > 1e-5 ? list[i + 1](u * TAU) : p;
      return p.map((c, j) => c + (q[j] - c) * f);
    },
    n,
    list.length - 1,
    { exact: true, ...o },
  );
}
/** The white hat, worn: the sides of its brim turned up, its crown creased. s: its size against the one on the plaza, which is 0.9 long. The origin lies in the middle
 *  of the opening, +z is the front. */
export function whiteHat(k, at, rot, s = 1) {
  const { d } = k,
    n = [16, 26, 60][d],
    felt = { kind: 'cloth', color: 'felt', rough: 0.96, snow: 0.35, phase: 0.35 },
    up = ([x, y, z]) => [x, HAT.high - y, z],
    crown =
      (t, out = 0) =>
      (a) =>
        up(crownAt(a, t, out)), // t: 0 on top .. 1 where the brim begins
    brim = (q) => (a) => up(brimAt(a, q)),
    lid = (q) => (a) => {
      const [x, y, z] = up(crownAt(a, 0)),
        X = x * q,
        Z = z * q;
      return [X, y + 0.014 * (1 - q * q) - 0.085 * exp(-((X / 0.05) ** 2)) * smoothstep(1, 0.45, q) * (0.75 + 1.1 * Z), Z]; // the crease runs from front to back
    };
  k.at(
    at,
    rot,
    () => {
      const list = [
        [[1, 0.5], [1, 0.35, 0], [0.55, 0]],
        [[1, 0.72, 0.4, 0.13], [1, 0.8, 0.45, 0.12, 0], [0.85, 0.6, 0.3, 0]],
        [[1, 0.86, 0.72, 0.56, 0.4, 0.25, 0.13, 0.06], [1, 0.84, 0.66, 0.48, 0.3, 0.16, 0.07, 0.03, 0], [0.9, 0.78, 0.65, 0.52, 0.4, 0.27, 0.14, 0]],
      ][d]; // prettier-ignore
      skin(k, n, [...list[0].map(brim), ...list[1].map((t) => crown(t)), ...list[2].map(lid)], felt);
      const band = (t, out) => crown(t, out);
      skin(
        k,
        n,
        d ? [band(0.955, 0.001), band(0.945, 0.008), band(0.79, 0.008), band(0.78, 0.001)] : [band(0.97, 0.006), band(0.76, 0.006)],
        {
          kind: 'leather',
          color: 'leatherDark',
          snow: 0,
          phase: 0.2,
        },
      );
      if (d)
        k.tube(
          Array.from({ length: d === 2 ? 72 : 28 }, (_, i, m = d === 2 ? 72 : 28) => up(brimAt((i / m) * TAU, 1))),
          0.0085,
          { closed: true, straight: true, seg: d === 2 ? 9 : 7, ...felt },
        );
      if (d === 2) k.box(0.05, 0.05, 0.008, { at: [0.0, 0.054, HAT.rz * 0.96], kind: 'metal', color: 'gold', snow: 0, bevel: 0.003 });
    },
    s,
  );
}
