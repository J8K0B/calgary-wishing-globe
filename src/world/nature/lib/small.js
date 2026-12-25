import { TAU, noise3 } from '../../../core/random.js';
import { put, raw, smooth } from './shape.js';

/** A soft heap of snow: half axes [rx, h, rz]. Far cheaper than a ball, and flat underneath. */
export function drift(
  k,
  at,
  [rx, h, rz],
  { rot, seg = 14, aux = 0.2, lump = 0.35, seed = at[0] * 7 + at[2] * 3, wind = 0, phase = 0, b, into, lite = 0, ground } = {},
) {
  const d = Math.max(0, k.d - lite),
    n = [5, 7, seg][d],
    rows = [[1], [0.62, 1], [0.34, 0.62, 0.85, 1]][d],
    o = into ?? raw(),
    base = o.p.length / 3,
    c = rot ? Math.cos(rot[1] ?? 0) : 1,
    s = rot ? Math.sin(rot[1] ?? 0) : 0;
  const add = (x, y, z) => {
    if (ground) y += ground(at[0] + x, at[2] + z) - at[1];
    o.p.push(into ? at[0] + x : x, into ? at[1] + y : y, into ? at[2] + z : z);
    o.n.push(0, 1, 0);
    o.g.push(x, z);
    if (b) o.b.push(...b);
    if (into) o.w.push(wind);
  };
  add(0, h, 0);
  for (const t of rows)
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU,
        q = 1 + (noise3(Math.sin(a) * 1.3 + seed, t, Math.cos(a) * 1.3) - 0.5) * 2 * lump * t,
        x = Math.sin(a) * rx * t * q,
        z = Math.cos(a) * rz * t * q;
      add(x * c + z * s, h * Math.pow(Math.max(0, 1 - t * t), 0.6) - (t === 1 ? 0.004 : 0), z * c - x * s);
    }
  for (let j = 0; j < n; j++) o.i.push(base, base + 1 + j, base + 1 + ((j + 1) % n));
  for (let r = 0; r < rows.length - 1; r++)
    for (let j = 0; j < n; j++) {
      const a = base + 1 + r * n + j,
        e = base + 1 + r * n + ((j + 1) % n);
      o.i.push(a, a + n, e + n, a, e + n, e);
    }
  if (into) return o;
  smooth(o);
  return put(k, o, { at, rot: rot ? [rot[0] ?? 0, 0, rot[2] ?? 0] : undefined, kind: 'snow', color: 'snow', aux, wind, phase });
}
