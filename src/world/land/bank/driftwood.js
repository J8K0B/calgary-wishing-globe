// Wood at the water: a poplar that the high water has left on the bank, and the work of somebody with two big teeth.
import { Clay } from '../../../core/clay.js';
import { mixColor } from '../../../core/kit.js';
import { TAU, clamp, lerp, noise3, rng, smoothstep } from '../../../core/random.js';
import { drift, loaf } from './heap.js';

const { PI, abs, cos, floor, hypot, max, sin } = Math;
const silver = mixColor('weathered', 'snowShade', 0.38),
  old = mixColor('weathered', 'walnut', 0.3),
  heart = mixColor('board', 'canvasDark', 0.5);

/** A trunk without its bark, from its root [x, z] to where it broke off. ground(x, z): the land, y = 0 is the ice. */
export function trunk(k, ground, [ax, az], [bx, bz]) {
  const d = k.d,
    l = hypot(bx - ax, bz - az),
    dx = (bx - ax) / l, // along it
    dz = (bz - az) / l,
    a = ground(ax, az) + 0.046,
    b = ground(bx, bz) + 0.026,
    W = { kind: 'wood', color: silver, snow: 0.3 },
    way = (t) => {
      const u = 0.022 * sin(t * 5 + 0.4) - 0.009;
      return [lerp(ax, bx, t) + dz * u, lerp(a, b, t) + 0.012 * sin(t * 4.6 + 0.6), lerp(az, bz, t) - dx * u];
    },
    thick = (t) => lerp(0.054, 0.031, t);
  if (d) {
    const c = new Clay({ blend: 0.012, color: silver }),
      r = rng('roots');
    c.limb(
      Array.from({ length: 10 }, (_, i) => [...way(i / 9), thick(i / 9)]),
      { blend: 0.02 },
    );
    c.limb([[...way(-0.02), 0.057], [...way(0.09), 0.05]], { blend: 0.03 }); // prettier-ignore
    // the root, washed clean: every arm leaves the trunk forward, spreads and turns up at its end
    for (let i = 0; i < 9; i++) {
      const q = (i / 9) * TAU + r.range(-0.25, 0.25),
        o = [dz * cos(q), sin(q), -dx * cos(q)],
        long = r.range(0.8, 1.35) * (sin(q) < -0.3 ? 0.62 : 1),
        p = (f, s, up = 0) => {
          const m = way(-0.01);
          return [m[0] - dx * f + o[0] * s, max(0.006, m[1] + o[1] * s + up), m[2] - dz * f + o[2] * s];
        };
      c.limb(
        [
          [...p(-0.05, 0.022), 0.024],
          [...p(0.012, 0.05), 0.019],
          [...p(0.045 * long, 0.084 * long, r.range(-0.01, 0.01)), 0.011],
          [...p(0.062 * long, 0.128 * long, r.range(-0.012, 0.022)), 0.0045],
        ],
        { blend: 0.016 },
      );
    }
    // where branches were
    for (const [t, turn, long] of [
      [0.42, 0.8, 0.115],
      [0.72, -0.75, 0.08],
    ]) {
      const m = way(t),
        f = [dx * cos(turn) + dz * sin(turn), dz * cos(turn) - dx * sin(turn)];
      c.limb([[...m, 0.018], [m[0] + f[0] * long * 0.45, m[1] + long * 0.5, m[2] + f[1] * long * 0.45, 0.0115], [m[0] + f[0] * long, m[1] + long * 0.9, m[2] + f[1] * long, 0.0062]], { blend: 0.014 }); // prettier-ignore
    }
    // the broken end is hollow
    const e = way(1.02);
    c.ball(e, 0.019, { cut: true, blend: 0.006, color: old });
    c.ripple((x, y, z) => {
      const s = (x - ax) * dx + (z - az) * dz,
        n = noise3(s * 7, (y + 3) * 46, ((x - ax) * dz - (z - az) * dx) * 46);
      return 0.0042 * (abs(n - 0.5) - 0.2); // the furrows run along it
    });
    k.clay(c, { ...W, cells: [0, 0.029, 0.0112], shade: (x, y, z) => 0.7 + 0.42 * noise3(x * 11, y * 42, z * 11) });
  } else k.tube([0, 0.33, 0.66, 1].map(way), (t) => thick(t) + 0.02 * smoothstep(0.2, 0, t), { ...W, seg: 17, steps: 8 });
  loaf(
    k,
    (t) => {
      const q = lerp(0.07, 0.95, t),
        p = way(q),
        e = max(0, 1 - (2 * t - 1) ** 6) ** 0.5,
        w = thick(q) * (1.3 + 0.3 * noise3(q * 14, 3, 1));
      return { p: [p[0], p[1] + thick(q) * 0.74, p[2]], side: [dz, 0, -dx], w, h: (0.016 + 0.024 * noise3(q * 9, 8, 2)) * e + 0.001 };
    },
    [4, 12, 34][d],
    [2, 4, 9][d],
  );
  const side = (t, s) => {
    const p = way(t),
      x = p[0] + dz * s * 0.05,
      z = p[2] - dx * s * 0.05;
    return [x, ground(x, z) - 0.004, z];
  };
  drift(k, side(0.1, 1), side(0.55, 1), 0.13, 0.045);
  drift(k, side(0.42, -1), side(0.98, -1), 0.12, 0.04);
}

/** What two teeth leave of a stem of radius r: a point, h high along +y, fluted bite by bite, with a splintered tip. */
function chewed(k, r, h, seed) {
  const d = k.d,
    n = [6, 14, 52][d],
    m = [2, 4, 18][d];
  const bite = (u, v) => {
    const row = clamp(v, 0, 0.999) * 3.3,
      i = floor(row),
      w = u * [13, 10, 7, 5][i] + 0.37 * i + 0.9 * v,
      a = 2 * (w - floor(w)) - 1,
      b = 2 * (row - i) - 1;
    return (1 - 0.85 * a * a) * (1 - 0.45 * b * b) * (0.6 + 0.8 * noise3(floor(w) * 3.1, i * 5.3, seed));
  };
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        q = lerp(r, r * 0.17, v ** 0.94) - (d ? 0.14 * r * bite(u, v) * smoothstep(1, 0.8, v) : 0),
        top = v > 0.99 ? 0.2 * r * noise3(sin(a) * 4, seed, cos(a) * 4) : 0;
      return [sin(a) * q + 0.2 * r * v * v, h * v + top, cos(a) * q - 0.1 * r * v * v];
    },
    n,
    m,
    {
      kind: 'plaster',
      color: heart,
      exact: true,
      snow: 0.1,
      tint: (x, y) => mixColor(old, heart, 0.72 + 0.28 * smoothstep(-0.01, 0.4 * h, y) - 0.35 * smoothstep(0.86 * h, h, y)),
    },
  );
  k.ball(r * 0.2, { kind: 'plaster', color: old, sub: [0, 1, 2][d], at: [0.2 * r, h, -0.1 * r], scale: [1, 0.5, 1], snow: 0.5 });
}

/** The work of somebody who gnaws: a stump cut to a point, the pole that stood on it, cut at its end in the same way, and the chips where they fell. */
export function stump(k, ground, [x, z], [tx, tz]) {
  const d = k.d,
    fine = d === 2,
    y = ground(x, z) - 0.02,
    R = 0.046,
    H = 0.082, // where the bark ends
    r = rng('chips'),
    rind = mixColor('bark', 'stoneDark', 0.42);
  const furrow = (a, l) => 0.0055 * abs(sin(a * 7 + 2.4 * noise3(sin(a) * 2, l * 14, cos(a) * 2))) ** 0.6;
  k.at([x, y, z], [0.03, 0.5, 0.05], () => {
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          root = 0.02 * (1 - v) ** 2.6 * (1 + 0.6 * cos(a * 4 + 1)),
          edge = v > 0.99 ? 0.007 * sin(a * 6 + 2) + 0.005 * sin(a * 13) : 0;
        return [sin(a) * (R + root + (d ? furrow(a, v * H) : 0.003)), H * v + edge, cos(a) * (R + root + (d ? furrow(a, v * H) : 0.003))];
      },
      [7, 21, 64][d],
      [1, 2, 7][d],
      { kind: 'bark', color: rind, exact: true, snow: 0.3, rough: 1 },
    );
    k.at([0, H - 0.004, 0], null, () => chewed(k, R + 0.001, 0.086, 4));
  });
  // the pole: he has begun to eat its bark, and will come back for the rest
  const l = hypot(tx - x, tz - z),
    dx = (tx - x) / l,
    dz = (tz - z) / l,
    q = (t, up = 0) => {
      const X = lerp(x, tx, t) + 0.012 * dz * sin(t * 6),
        Z = lerp(z, tz, t) - 0.012 * dx * sin(t * 6);
      return [X, ground(X, Z) + up, Z];
    },
    thick = (t) => lerp(0.031, 0.02, t),
    from = 0.2;
  k.tube(
    (d ? [0, 0.25, 0.5, 0.75, 1] : [0, 1]).map((t) => q(lerp(from, 1, t), thick(t) * 0.62 + 0.03 * (1 - t))),
    (t) => thick(t),
    {
      kind: 'bark',
      color: rind,
      seg: [18, 16, 16][d],
      steps: [4, 9, 30][d],
      rough: 1,
      snow: 0.35,
      tint: d
        ? (X, Y, Z) =>
            mixColor(
              rind,
              heart,
              smoothstep(0.54, 0.6, noise3(((X - x) * dx + (Z - z) * dz) * 9, (Y - y) * 20, ((X - x) * dz - (Z - z) * dx) * 20 + 3)),
            )
        : undefined,
    },
  );
  const e = q(from, 0.031 * 0.62 + 0.03);
  k.at([e[0] + dx * 0.004, e[1], e[2] + dz * 0.004], [0, Math.atan2(-dx, -dz), 0], () =>
    k.at([0, 0, 0], [PI / 2 + 0.05, 0, 0], () => chewed(k, 0.0305, 0.052, 9)),
  );
  if (!d) return;
  for (const [t, s, up] of [
    [0.45, 1, 0.045],
    [0.62, -1, 0.05],
    [0.86, 1, 0.035],
  ]) {
    const p = q(t, 0.02);
    k.tube([p, [p[0] + dz * s * 0.03 + dx * 0.015, p[1] + up * 0.6, p[2] - dx * s * 0.03 + dz * 0.015], [p[0] + dz * s * 0.05 + dx * 0.032, p[1] + up, p[2] - dx * s * 0.05 + dz * 0.032]], (u) => lerp(0.0085, 0.0055, u), { kind: 'bark', color: rind, seg: 7, steps: 4 }); // prettier-ignore
  }
  loaf(
    k,
    (t) => {
      const a = lerp(0.34, 0.97, t),
        b = (a - from) / (1 - from),
        p = q(a, thick(b) * 1.36 + 0.03 * (1 - b)),
        f = max(0, 1 - (2 * t - 1) ** 6) ** 0.5 * smoothstep(0.32, 0.5, noise3(a * 9, 4, 2));
      return { p, side: [dz, 0, -dx], w: thick(b) * 1.35 * (0.4 + 0.6 * f), h: 0.013 * f + 0.0008 };
    },
    fine ? 26 : 9,
    fine ? 6 : 3,
  );
  for (let i = 0; i < (fine ? 40 : 12); i++) {
    const a = r() * TAU,
      b = 0.062 + 0.085 * r() ** 1.3,
      X = x + sin(a) * b,
      Z = z + cos(a) * b,
      f = r.range(0.7, 1.35);
    k.sheet(
      (u, v) => [(u - 0.5) * 0.0135 * f, 0.0028 * (1 - (2 * u - 1) ** 2) * f, (v - 0.5) * 0.0075 * f * (1 - 0.5 * abs(2 * u - 1))],
      fine ? 4 : 1,
      1,
      {
        kind: 'wood',
        color: mixColor(heart, 'board', r()),
        thick: 0.0016,
        at: [X, ground(X, Z) + 0.0022, Z],
        rot: [r.range(-0.35, 0.35), r() * TAU, r.range(-0.3, 0.3) + (r() > 0.6 ? PI : 0)],
        snow: 0.08,
      },
    );
  }
}
