import { lerp, smoothstep } from '../../../core/random.js';

// A sled for four, half a unit long. It runs toward +z on y = 0. Black, green and gold, and made with more love than money.
const { sin, cos, PI, max, sqrt } = Math;
export const GREEN = 0x1f8a4d,
  GOLD = 0xf7c23c,
  BLACK = 0x1d1d22;
/** Where the four sit, the pilot first, and where one takes hold of it: [x, z], left is +x. */
export const SEATS = [0.055, -0.04, -0.13, -0.215],
  BARS = [
    [0.112, 0.03],
    [-0.112, 0.03],
    [0.05, -0.29],
    [-0.05, -0.29],
  ],
  HOLD = 0.158; // so high are the handles

const Z0 = -0.25,
  Z1 = 0.262,
  wide = (z) => (z > 0.07 ? 0.066 * sqrt(max(0, 1 - ((z - 0.07) / 0.193) ** 2)) ** 0.8 : lerp(0.058, 0.066, smoothstep(Z0, 0.07, z))),
  top = (z) => (z > 0.07 ? lerp(0.12, 0.052, smoothstep(0.05, 0.27, z)) : lerp(0.098, 0.12, smoothstep(-0.2, 0.09, z))),
  low = (z) => 0.02 + 0.02 * smoothstep(0.14, 0.265, z),
  open = (z) => lerp(1.92, PI, smoothstep(0.055, 0.1, z)); // the hood closes before the pilot
/** A place on the cowling: a = 0 under it, growing toward +x. */
const skin = (a, z, out = 0) => {
  const w = wide(z) + out,
    y1 = top(z) + out,
    y0 = low(z) - out,
    s = sin(a),
    c = cos(a);
  return [w * Math.sign(s) * Math.abs(s) ** 0.72, (y0 + y1) / 2 - ((y1 - y0) / 2) * Math.sign(c) * Math.abs(c) ** 0.72, z];
};

export function bob(k, b, ink) {
  const nz = [8, 14, 30][k.d],
    nu = [8, 12, 22][k.d],
    zAt = (v) => lerp(Z0, Z1, 1 - (1 - v) ** 1.25),
    lack = { kind: 'lacquer', rough: 0.25, snow: 0.05, ...b };
  k.sheet((u, v) => { const z = zAt(v), o = open(z); return skin(lerp(-o, o, u), z); }, nu, nz, { exact: true, two: true, color: BLACK, ...lack }); // prettier-ignore
  // a green band and a gold one along both sides, meeting at the nose
  for (const s of [-1, 1])
    for (const [a0, a1, color] of [
      [1.36, 1.86, GREEN],
      [1.16, 1.31, GOLD],
    ])
      k.sheet((u, v) => { const z = lerp(Z0 + 0.004, 0.235, v), a = s * lerp(a0, a1, s > 0 ? u : 1 - u); return skin(a, z, 0.0012); }, k.d ? 2 : 1, nz, { exact: true, color, ...lack }); // prettier-ignore
  // and one over the hood
  for (const [r, color, out] of [
    [0.5, GREEN, 0.0012],
    [0.2, GOLD, 0.002],
  ])
    k.sheet((u, v) => skin(PI + lerp(-r, r, u) * (1 - 0.35 * v), lerp(0.083, 0.252, v), out), k.d ? 4 : 1, [3, 6, 14][k.d], {
      exact: true,
      color,
      ...lack,
    });
  // the floor they sit on, and the wall behind the last one
  k.sheet((u, v) => [lerp(0.05, -0.05, u), 0.03, lerp(Z0 + 0.01, 0.1, v)], 1, 1, {
    exact: true,
    two: true,
    kind: 'metal',
    color: 'iron',
    snow: 0,
    ...b,
  });
  if (k.d) {
    // a rim of rubber
    const rim = (s) => Array.from({ length: 12 }, (_, i) => skin(s * 1.92, lerp(Z0, 0.062, i / 11), 0.001));
    const arc = Array.from({ length: 5 }, (_, i) => skin(lerp(1.92, 2 * PI - 1.92, (i + 1) / 6), 0.074, 0.001));
    k.tube([...rim(1), ...arc, ...rim(-1).reverse()], 0.0042, {
      seg: 6,
      steps: k.d === 2 ? 48 : 22,
      kind: 'leather',
      color: 'ink',
      snow: 0,
      ...b,
    });
  }
  // runners: two that steer, two that follow
  const steel = { kind: 'metal', color: 'silver', rough: 0.25, snow: 0, ...b };
  for (const s of [-1, 1])
    for (const [z, l] of [
      [0.155, 0.12],
      [-0.145, 0.17],
    ]) {
      k.sheet((u, v) => { const e = 2 * v - 1; return [s * 0.043, 0.0005 + 0.02 * u + 0.012 * max(0, e - 0.75) * 4 * (1 - u), z + (e * l) / 2]; }, 1, k.d ? 6 : 1, { exact: true, two: true, ...steel }); // prettier-ignore
      if (k.d)
        for (const q of [-1, 1]) k.box(0.008, 0.014, 0.012, { at: [s * 0.043, 0.024, z + q * l * 0.3], bevel: 0, ...steel, color: 'iron' });
    }
  // handles: one on each side that folds away, and a frame at the back
  const bar = (pts) => k.tube(pts, 0.0045, { straight: true, seg: [6, 8, 9][k.d], ...steel, color: 'brass' });
  for (const s of [-1, 1]) {
    bar([[s * 0.064, 0.085, 0.03], [s * 0.106, HOLD, 0.03]]); // prettier-ignore
    bar([[s * 0.106, HOLD, -0.012], [s * 0.106, HOLD, 0.064]]); // prettier-ignore
    bar([[s * 0.05, 0.06, Z0 + 0.004], [s * 0.05, HOLD, Z0 - 0.028]]); // prettier-ignore
  }
  bar([[-0.066, HOLD, Z0 - 0.028], [0.066, HOLD, Z0 - 0.028]]); // prettier-ignore
  // where they come from
  if (k.d && ink)
    for (const s of [-1, 1])
      k.sheet((u, v) => { const z = s > 0 ? lerp(0.085, -0.155, u) : lerp(-0.155, 0.085, u); return skin(s * lerp(1.42, 1.8, v), z, 0.0026); }, 8, 2, { exact: true, color: GREEN, ink, ...lack }); // prettier-ignore
}
