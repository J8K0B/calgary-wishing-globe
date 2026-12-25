import { mixColor } from '../../../core/kit.js';
import { clamp, lerp, noise3, rng, smoothstep } from '../../../core/random.js';
import { bale, bar, block, cap, cord, groundOf, heap, icicles, planks, post, sagging } from '../../stampede/lib/parts.js';
import { bulb, bulbs, written } from '../../stampede/lib/lights.js';
import { pennant } from '../plaza/build.js';
import { LINE, LONG, OUT, READY, TOP, course, slice, wall, way } from './shape.js';

// The bobsled run: the deck with its hut and a fire to warm one's hands at, the way down on its trestle, the last bend with a wall of blue ice taller than any man,
// and the finish with a gate to go through.
const { sin, cos, PI } = Math;
const BLUE = { kind: 'paint', color: 'riverBlue', rough: 0.5 },
  WHITE = { kind: 'paint', color: 'felt' },
  TEAL = { kind: 'paint', color: 'turquoise', rough: 0.55 },
  STEEL = { kind: 'metal', color: 'steel', snow: 0.2 };
/** In the frame of the deck, which looks back toward the walk with its +z: where the fire burns. */
export const FIRE = { x: 0.37, z: 0.1 };
export const HUT = { x: 0.01, z: 0.6, w: 0.46, d: 0.3, high: 0.45, door: 0.34 };

export function build(k, ctx, h) {
  const ground = groundOf(ctx, h),
    T = course(ground);
  ice(k, T);
  sides(k, T, ground);
  trestle(k, T, ground);
  k.at(...deckAt(T), () => deck(k, ctx));
  finish(k, ctx, T, ground);
  fences(k, ground);
  drifts(k, ground);
}
/** Where the deck is, for k.at(). */
export const deckAt = (T) => {
  const q = way(READY);
  return [
    [q.x, T.floor(READY), q.z],
    [0, q.h + PI, 0],
  ];
};

/** A place in the slice at s: `a` to the right of the middle, `up` over the floor. */
const put = (T, s, a, up = 0) => {
  const q = way(s, Q);
  return [q.x - cos(q.h) * a, T.floor(s) + up, q.z + sin(q.h) * a];
};
const Q = {};

// ---- the ice --------------------------------------------------------------------------------------
function ice(k, T) {
  const nw = [3, 6, 10][k.d],
    nf = [1, 2, 4][k.d],
    ns = [26, 60, 130][k.d],
    m = nw * 2 + nf,
    cut = (s, u) => {
      const t = u * m,
        right = t > nw + nf,
        c = slice(way(s, Q), t >= nw);
      if (t < nw) {
        const [a, b] = wall(c, TOP * (1 - t / nw));
        return [-a, b];
      }
      return right ? wall(c, (TOP * (t - nw - nf)) / nw) : [lerp(-c.flat, c.flat, (t - nw) / nf), 0];
    },
    blue = mixColor('ice', 'sky', 0.5),
    deep = mixColor('sky', 'turquoise', 0.34);
  k.sheet((u, v) => put(T, v * LONG, ...cut(v * LONG, u)), m, ns, { exact: true, kind: 'ice', color: blue, rough: 0.16, snow: 0, glow: 0.05, tint: k.d ? (x, y, z) => mixColor(blue, deep, 0.55 * clamp(noise3(x * 5, y * 9, z * 5) * 1.6 - 0.5)) : undefined }); // prettier-ignore
  // Two lines painted under the ice show how high is high enough. They lie on the flat pieces the ice is made of, or they would be swallowed here and there
  const facet = (c, e) => {
      const i = Math.min(nw - 1, Math.floor((e / TOP) * nw)),
        [a0, b0] = wall(c, (TOP * i) / nw),
        [a1, b1] = wall(c, (TOP * (i + 1)) / nw),
        t = (e / TOP) * nw - i;
      return [lerp(a0, a1, t), lerp(b0, b1, t)];
    },
    line = (e, r, color, s0, s1) => {
      const j0 = Math.round((s0 / LONG) * ns),
        j1 = Math.round((s1 / LONG) * ns);
      k.sheet(
        (u, v) => {
          const s = (lerp(j0, j1, v) * LONG) / ns,
            [a, b] = facet(slice(way(s, Q), true), e + (u - 0.5) * r);
          return put(T, s, a - 0.0016, b + 0.0012);
        },
        k.d ? 2 : 1,
        j1 - j0,
        { exact: true, kind: 'ice', color, rough: 0.2, snow: 0, glow: 0.04 },
      );
    };
  line(1.05, 0.085, 'riverBlue', OUT - 1.62, OUT - 0.1);
  line(1.42, 0.07, 'wine', OUT - 1.5, OUT - 0.2);
  // what a hundred runners have cut into the floor
  if (k.d)
    for (const a of [-0.034, 0.034])
      k.sheet((u, v) => put(T, lerp(0.3, LONG - 0.1, v), a + (u - 0.5) * 0.007, 0.0012), 1, [1, 40, 80][k.d], { exact: true, kind: 'ice', color: 'felt', rough: 0.5, snow: 0 }); // prettier-ignore
}

// ---- its outside ----------------------------------------------------------------------------------
function sides(k, T, ground) {
  const ns = [22, 46, 96][k.d],
    edge = (s, side) => {
      const [a, b] = wall(slice(way(s, Q), side > 0), TOP);
      return [side * a, b];
    },
    foot = (s, side) => {
      // over the trestle it is only a board, further down it goes into the snow
      const [a] = edge(s, side),
        q = way(s, Q),
        g = ground(q.x - cos(q.h) * a, q.z + sin(q.h) * a);
      return lerp(-0.055, g - T.floor(s) - 0.03, smoothstep(1.3, 1.62, s));
    };
  for (const side of [-1, 1]) {
    k.sheet(
      (u, v) => {
        const s = (side > 0 ? 1 - u : u) * LONG,
          [a, b] = edge(s, side);
        return put(T, s, a + side * (0.017 + 0.006 * v), lerp(b, foot(s, side), 1 - v) + 0.002);
      },
      ns,
      [1, 2, 3][k.d],
      { exact: true, ...TEAL, grain: 'v', snow: 0.15 },
    );
    // a white rail on top of it all the way
    const rail = Array.from({ length: ns + 1 }, (_, i) => {
      const s = (i / ns) * LONG,
        [a, b] = edge(s, side);
      return put(T, s, a + side * 0.009, b + 0.003);
    });
    k.tube(rail, 0.0105, { straight: true, seg: [11, 9, 8][k.d], ...WHITE, snow: 0.9 });
  }
  // ribs that hold the wall, and a lamp on every second one
  const n = k.d ? 15 : 7;
  for (let i = 0; i < n; i++) {
    const s = lerp(OUT - 1.72, OUT + 0.04, i / (n - 1)),
      [a, b] = edge(s, 1),
      y0 = foot(s, 1);
    if (k.d) {
      const q = way(s, Q);
      k.at(
        [q.x, T.floor(s), q.z],
        [0, q.h, 0],
        () =>
        k.extrude([[0, y0], [0.05, y0], [0.014, b], [0, b]], 0.012, { at: [-a - 0.022, 0, 0], rot: [0, PI, 0], ...WHITE, bevel: 0, snow: 0.2 }), // prettier-ignore
      );
    }
    if (i % 2 === 0) {
      const p = put(T, s, a + 0.012, b + 0.03);
      bulb(k, p, 0.0125, 'lantern', { phase: (i * 0.37) % 1 });
    }
  }
}

// ---- the trestle ----------------------------------------------------------------------------------
function trestle(k, T, ground) {
  const wood = { kind: 'wood', color: 'weathered', grain: 'v', snow: 0.4 },
    n = k.d ? 7 : 4,
    at = (s, a, up) => put(T, s, a, up);
  k.sheet((u, v) => put(T, v * 1.6, lerp(0.2, -0.2, u) * lerp(1, 0.75, smoothstep(0.9, 1.3, v * 1.6)), -0.05), 1, [3, 6, 10][k.d], { exact: true, ...wood, shade: () => 0.6 }); // prettier-ignore
  for (let i = 0; i < n; i++) {
    const s = lerp(0.04, 1.42, i / (n - 1)),
      feet = [];
    for (const a of [-1, 1]) {
      const w = a * lerp(0.185, 0.13, smoothstep(0.9, 1.3, s)),
        top = at(s, w, -0.05),
        low = [top[0], ground(top[0], top[2]) - 0.03, top[2]];
      feet.push([low, top]);
      bar(k, low, top, 0.012, { sides: [4, 4, 6], ...wood });
    }
    const [[a0, a1], [b0, b1]] = feet;
    if (a1[1] - a0[1] > 0.2) {
      bar(k, [a0[0], a0[1] + 0.05, a0[2]], [b1[0], b1[1] - 0.03, b1[2]], 0.0065, { sides: [3, 4, 5], ...wood });
      if (k.d) bar(k, [b0[0], b0[1] + 0.05, b0[2]], [a1[0], a1[1] - 0.03, a1[2]], 0.0065, { sides: [3, 4, 5], ...wood });
    }
    if (k.d && i + 1 < n) {
      const s2 = lerp(0.04, 1.42, (i + 1) / (n - 1));
      for (const a of [-1, 1]) {
        const w = a * 0.185 * lerp(1, 0.75, smoothstep(0.9, 1.3, s2)),
          p = at(s, a * lerp(0.185, 0.13, smoothstep(0.9, 1.3, s)), -0.12),
          e = at(s2, w, 0),
          g = ground(e[0], e[2]);
        bar(k, p, [e[0], lerp(g, e[1], 0.16), e[2]], 0.005, { sides: [3, 4, 5], ...wood });
      }
    }
  }
}

// ---- the deck, the hut and the fire ---------------------------------------------------------------
/** Everything here is in the frame of the deck: the run goes away along -z, its middle is x = 0, and y = 0 is what one stands on. */
function deck(k, ctx) {
  const wood = { kind: 'wood', color: 'board', snow: 0.75 },
    lay = (x0, x1, z0, z1, seed) =>
      planks(k, { at: [(x0 + x1) / 2, -0.007, (z0 + z1) / 2], rot: [-PI / 2, 0, 0], w: x1 - x0, h: z1 - z0, t: 0.014, along: 'x', n: Math.round((z1 - z0) / 0.045), color: 'board', other: 'weathered', seed }); // prettier-ignore
  lay(-0.305, -0.186, -0.3, 0.46, 3);
  lay(0.186, 0.55, -0.26, 0.46, 8);
  for (const z of [-0.2, 0.1, 0.4]) {
    bar(k, [0.53, -0.02, z], [0.19, -0.34, z], 0.0085, { sides: [3, 4, 6], ...wood });
    bar(k, [0.186, -0.022, z], [0.545, -0.022, z], 0.0085, { sides: [3, 4, 6], ...wood });
    bar(k, [-0.3, -0.02, z], [-0.19, -0.2, z], 0.0075, { sides: [3, 4, 6], ...wood });
  }
  // a rail where it is a long way down
  const rail = (pts) => {
    for (const y of k.d ? [0.075, 0.145] : [0.145])
      for (let i = 0; i + 1 < pts.length; i++) bar(k, [pts[i][0], y, pts[i][1]], [pts[i + 1][0], y, pts[i + 1][1]], 0.0042, STEEL);
    if (k.d) for (const [x, z] of pts) bar(k, [x, -0.01, z], [x, 0.147, z], 0.0048, STEEL);
  };
  rail([[0.19, -0.255], [0.37, -0.255], [0.545, -0.255], [0.545, -0.02], [0.545, 0.22], [0.545, 0.455]]); // prettier-ignore
  rail([[-0.3, 0.46], [-0.3, 0.2], [-0.3, -0.06], [-0.3, -0.3]]); // prettier-ignore
  // down to the others
  if (k.d) {
    const n = k.d === 2 ? 9 : 5;
    for (let i = 0; i < n; i++)
      block(k, 0.105, 0.008, 0.045, { at: [-0.245, -0.03 - (i + 0.5) * (0.5 / n), -0.32 - (i + 0.5) * (0.3 / n)], ...wood, bevel: 0.002 });
    for (const x of [-0.302, -0.19]) bar(k, [x, -0.02, -0.3], [x, -0.54, -0.62], 0.007, { ...wood });
    bar(k, [-0.302, 0.147, -0.3], [-0.302, -0.38, -0.62], 0.004, STEEL);
    bar(k, [-0.302, -0.38, -0.62], [-0.302, -0.54, -0.62], 0.0045, STEEL);
  }
  hut(k, ctx);
  fire(k);
}
function hut(k, ctx) {
  const { x, z, w, d, high, door } = HUT,
    f = z - d / 2,
    tone = mixColor('amber', 'canvas', 0.42),
    wall = (o) => planks(k, { t: 0.012, color: tone, other: mixColor(tone, 'weathered', 0.25), kind: 'paint', ...o }),
    ridge = 0.17;
  // it stands astride the run, and the sleds come out of it
  const s = (w - door) / 2;
  for (const q of [-1, 1]) wall({ at: [x + q * (door / 2 + s / 2), high / 2, f], w: s, h: high, n: 3, seed: q + 4 });
  wall({ at: [x, high - 0.02, f], w: door, h: 0.04, n: 1, seed: 2 });
  wall({ at: [x, high / 2, f + d], rot: [0, PI, 0], w, h: high, n: 11, seed: 7 });
  for (const q of [-1, 1]) wall({ at: [x + (q * w) / 2, high / 2, z], rot: [0, (q * PI) / 2, 0], w: d, h: high, n: 7, seed: 9 + q });
  // a lamp burns inside, and one sees in as far as the dark goes
  k.quad(w - 0.03, high - 0.02, {
    at: [x, high / 2, f + d - 0.02],
    rot: [0, PI, 0],
    kind: 'wood',
    color: 'walnut',
    shade: () => 0.55,
    snow: 0,
  });
  for (const q of [-1, 1]) k.quad(d - 0.02, high - 0.02, { at: [x + q * (w / 2 - 0.012), high / 2, z], rot: [0, (-q * PI) / 2, 0], kind: 'wood', color: 'walnut', shade: () => 0.6, snow: 0 }); // prettier-ignore
  k.quad(w, d, { at: [x, 0.002, z], rot: [-PI / 2, 0, 0], kind: 'wood', color: 'board', shade: () => 0.6, snow: 0 });
  bulb(k, [x, high - 0.07, z], 0.014, 'lantern');
  // gables, and a roof under its snow
  for (const q of [-1, 1]) k.extrude([[-w / 2, 0], [w / 2, 0], [0, ridge]], 0.012, { at: [x, high, z + (q * d) / 2], kind: 'paint', color: mixColor(tone, 'canvas', 0.3), bevel: 0 }); // prettier-ignore
  const a = Math.atan2(ridge, w / 2),
    l = Math.hypot(ridge, w / 2) + 0.045;
  for (const q of [-1, 1])
    k.at([x + q * (w / 4 + 0.012), high + ridge / 2 + 0.002, z], [0, 0, -q * a], () => {
      block(k, l, 0.014, d + 0.09, { ...BLUE, bevel: 0.003 });
      cap(k, [0, 0.006, 0], l / 2, d / 2 + 0.043, 0.045, { round: 6, seed: 5 + q });
    });
  const e = [x - w / 2 - 0.03, x + w / 2 + 0.03];
  for (const X of e) icicles(k, [X, high - 0.012, z - d / 2 - 0.03], [X, high - 0.012, z + d / 2 + 0.03], 8, 0.05, X * 9);
  for (const q of [-1, 1])
    for (const r of [-1, 1]) block(k, 0.022, high, 0.022, { at: [x + (q * w) / 2, high / 2, z + (r * d) / 2], ...BLUE, bevel: 0.003 });
  // windows on three sides, and what it is over the one that looks at the plaza
  for (const [at, turn] of [
    [[x - w / 2 - 0.008, 0.215, z], -PI / 2],
    [[x + w / 2 + 0.008, 0.215, z], PI / 2],
    [[x, 0.25, z + d / 2 + 0.008], 0],
  ])
    k.at(at, [0, turn, 0], () => {
      k.quad(0.17, 0.13, { kind: 'window', color: 'window', aux: 0.3, snow: 0 });
      for (const y of [-1, 1]) block(k, 0.2, 0.012, 0.012, { at: [0, y * 0.071, 0], ...BLUE, bevel: 0.002 });
      if (k.d) for (const i of [-1, 0, 1]) block(k, 0.01, 0.14, 0.01, { at: [i * 0.09, 0, 0], ...BLUE, bevel: 0 });
      cap(k, [0, 0.077, 0.004], 0.1, 0.008, 0.012, { seed: turn });
    });
  const board = ctx.ink.region('sled:start', 160, 56, written('START', { color: 'felt', ground: 'riverBlue', fill: 0.84 }));
  for (const [at, rot, ww] of [
    [[x - w / 2 - 0.012, 0.365, z], -PI / 2, 0.23],
    [[x, high + 0.045, f - 0.012], PI, 0.2],
  ]) {
    block(k, ww, ww * 0.35, 0.012, { at, rot: [0, rot, 0], kind: 'paint', color: 'riverBlue', ink: board, bevel: 0, glow: 0.05 });
    if (k.d) k.at(at, [0, rot, 0], () => bulbs(k, [[-ww / 2, ww * 0.2, 0.004], [ww / 2, ww * 0.2, 0.004]], { gap: 0.045, r: 0.0075 })); // prettier-ignore
  }
  bar(k, [x, high + ridge, z + 0.1], [x, high + ridge + 0.3, z + 0.1], 0.005, { color: 'silver' });
  pennant(k, [x, high + ridge + 0.26, z + 0.1], 'amber', 3, 0.2, 0.085);
  // a broom for the ice
  if (k.d) {
    bar(k, [-0.2, 0.005, f - 0.03], [-0.225, 0.29, f - 0.008], 0.0045, { kind: 'wood', color: 'board' });
    k.cyl(0.026, 0.01, 0.07, { at: [-0.197, 0.035, f - 0.032], rot: [0.1, 0, 0.09], seg: 9, kind: 'straw', color: 'straw' });
  }
}
function fire(k) {
  const { x, z } = FIRE,
    iron = { kind: 'metal', color: 'iron', snow: 0 };
  k.at([x, 0, z], [0, 0.4, 0], () => {
    k.lathe([[0.046, 0.012], [0.05, 0.016], [0.05, 0.06], [0.052, 0.063], [0.05, 0.066], [0.05, 0.112], [0.053, 0.116], [0.047, 0.118], [0.045, 0.092], [0, 0.092]], { seg: 16, crease: 0.6, ...iron }); // prettier-ignore
    k.cyl(0.043, 0.043, 0.004, { at: [0, 0.096, 0], seg: 12, kind: 'flame', color: 'ember', snow: 0 });
    for (const [i, c] of ['ember', 'amber', 'window'].entries())
      k.cyl(0.031 - i * 0.008, 0, 0.09 - i * 0.012 + 0.012, { at: [0.008 * sin(i * 2.4), 0.135 - i * 0.004, 0.008 * cos(i * 2.4)], seg: 9, open: true, kind: 'flame', color: c, snow: 0, wind: (a, y) => clamp((y - 0.095) * 7), phase: i * 0.31 }); // prettier-ignore
    if (!k.d) return;
    // it glows through the holes
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2;
      for (const y of [0.034, 0.086])
        k.quad(0.011, 0.011, { at: [sin(a) * 0.0512, y, cos(a) * 0.0512], rot: [0, a, 0], kind: 'flame', color: 'amber', snow: 0 });
    }
    // wood for the rest of the evening
    const r = rng('sled:logs');
    for (let i = 0; i < 6; i++)
      k.cyl(0.0125, 0.0125, 0.1, { at: [0.115 + (i % 3) * 0.027 + (i > 2 ? 0.013 : 0), 0.0135 + (i > 2 ? 0.022 : 0), 0.01], rot: [PI / 2, r.range(-0.08, 0.08), 0], seg: 8, kind: 'bark', color: 'bark', snow: 0.5 }); // prettier-ignore
  });
}

// ---- the finish -----------------------------------------------------------------------------------
export const GATE = { half: 0.245, high: 0.62 };
function finish(k, ctx, T, ground) {
  // the line, black and white squares under the ice
  const n = 8;
  if (k.d)
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < n; i++)
        k.sheet((u, v) => put(T, LINE + (j - 1 + v) * 0.036, lerp(-0.155, 0.155, (i + u) / n), 0.0016), 1, 1, { exact: true, kind: 'ice', color: (i + j) % 2 ? 'ink' : 'felt', rough: 0.25, snow: 0 }); // prettier-ignore
  else
    k.sheet((u, v) => put(T, LINE + (v - 0.5) * 0.07, lerp(-0.155, 0.155, u), 0.002), 1, 1, {
      exact: true,
      kind: 'ice',
      color: 'riverBlue',
      snow: 0,
    });
  // the gate over it
  const q = way(LINE),
    y0 = T.floor(LINE);
  k.at([q.x, y0, q.z], [0, q.h, 0], () => {
    const { half, high } = GATE;
    for (const s of [-1, 1]) {
      k.cyl(0.017, 0.015, high + 0.14, { at: [s * half, (high + 0.14) / 2 - 0.06, 0], seg: 10, ...WHITE });
      if (k.d)
        for (let i = 0; i < 5; i++) k.cyl(0.0182, 0.0176, 0.03, { at: [s * half, 0.07 + i * 0.115, 0], seg: 10, open: true, ...BLUE });
      k.ball(0.022, { at: [s * half, high + 0.095, 0], kind: 'goldleaf', color: 'gold', sub: k.d });
    }
    const front = ctx.ink.region('sled:finish', 256, 58, written('FINISH', { color: 'felt', ground: 'riverBlue', fill: 0.86 })),
      back = ctx.ink.region('sled:almost', 256, 58, written('ALMOST HOME', { color: 'riverBlue', ground: 'felt', fill: 0.86 })),
      w = half * 2 - 0.02,
      tall = w * 0.225;
    block(k, w, tall, 0.018, { at: [0, high, 0.0], kind: 'paint', color: 'riverBlue', ink: front, bevel: 0, glow: 0.06 });
    k.quad(w, tall, { at: [0, high, -0.0105], rot: [0, PI, 0], kind: 'paint', color: 'felt', ink: back, snow: 0 });
    for (const s of [-1, 1]) block(k, w, 0.011, 0.03, { at: [0, high + (s * tall) / 2, 0], kind: 'paint', color: 'amber', bevel: 0.002 });
    cap(k, [0, high + tall / 2 + 0.005, 0], w / 2, 0.016, 0.018, { seed: 4 });
    const N = k.d ? 11 : 6;
    for (let i = 0; i < N; i++)
      bulb(k, [lerp(-w / 2, w / 2, i / (N - 1)), high - tall / 2 - 0.018, 0.012], 0.0095, 'lantern', { phase: (i * 0.37) % 1 });
  });
  // where it stops at the latest: straw, and behind it a bank of snow
  const e = way(LONG);
  k.at([e.x, T.floor(LONG), e.z], [0, e.h, 0], () => {
    for (const [x, y, r] of [[-0.12, -0.02, 0.06], [0.11, -0.02, -0.08], [-0.01, 0.075, 0.04]]) bale(k, [x, y, 0.07], [0, r, 0], 0.225, 0.095, 0.115, x * 30 + 9); // prettier-ignore
  });
  heap(k, e.x + sin(e.h) * 0.2, e.z + cos(e.h) * 0.2, 0.34, 0.14, 0.1, ground, { seed: 21, turn: e.h });
}

// ---- fences ---------------------------------------------------------------------------------------
/** The places of the fence on one side of the finish: [x, z]. */
export const fence = (side, from = OUT + 0.18, to = LONG - 0.03, n = 6) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const q = way(lerp(from, to, i / n), {}),
      a = side * 0.262;
    return [q.x - cos(q.h) * a, q.z + sin(q.h) * a];
  });
function fences(k, ground) {
  const colors = ['amber', 'turquoise', 'wine', 'felt', 'riverBlue'];
  for (const side of [-1, 1]) {
    const pts = fence(side).filter((_, i, l) => k.d || i % 3 === 0 || i === l.length - 1);
    pts.forEach(([x, z], i) => {
      const y = ground(x, z);
      post(k, x, z, y - 0.03, y + 0.15, 0.007, { color: 'felt', kind: 'paint', round: k.d > 0 });
      if (!i) return;
      const [px, pz] = pts[i - 1],
        py = ground(px, pz),
        long = Math.hypot(x - px, z - pz),
        turn = Math.atan2(-(z - pz), x - px);
      // bright cloth from post to post, tied at the top
      k.sheet((u, v) => [(u - 0.5) * long, (v - 0.5) * 0.085, 0.004 * sin(u * 9 + i * 2) * (1 - v)], [1, 3, 8][k.d], [1, 1, 2][k.d], { at: [(x + px) / 2, (y + py) / 2 + 0.092, (z + pz) / 2], rot: [0, turn, 0], exact: true, two: true, kind: 'cloth', color: colors[(i + (side > 0 ? 2 : 0)) % 5], snow: 0.1, wind: (a, b) => clamp(0.045 - b) * 1.6, phase: (i * 0.23) % 1 }); // prettier-ignore
    });
  }
  // little flags over the finish, from the gate to a pole at the deck
  if (!k.d) return;
  const q = way(LINE, {}),
    y = ground(q.x, q.z) + GATE.high + 0.11,
    p = way(1.05, {}),
    b = [p.x - cos(p.h) * 0.18, ground(p.x, p.z) + 0.62, p.z + sin(p.h) * 0.18];
  const from = [q.x + cos(q.h) * GATE.half, y, q.z - sin(q.h) * GATE.half],
    pts = sagging(from, b, 0.09, 12);
  cord(k, pts, 0.0018, 'felt');
  for (let i = 0; i < 11; i++) {
    const [x, yy, z] = pts[i + 1],
      turn = Math.atan2(-(b[2] - from[2]), b[0] - from[0]);
    k.sheet((u, v) => [(u - 0.5) * 0.034 * v, -0.044 * (1 - v), 0], 1, 1, { at: [x, yy, z], rot: [0, turn, 0], two: true, exact: true, kind: 'cloth', color: colors[i % 5], snow: 0, wind: (_, w) => clamp(-w * 9), phase: (i * 0.21) % 1 }); // prettier-ignore
  }
}

// ---- snow -----------------------------------------------------------------------------------------
function drifts(k, ground) {
  // what was thrown out of the run lies against its outside
  const r = rng('sled:drifts');
  for (const [s, side, rx, rz, high] of [
    [1.6, 1, 0.2, 0.34, 0.12],
    [2.0, 1, 0.24, 0.3, 0.15],
    [2.4, 1, 0.26, 0.24, 0.13],
    [2.85, 1, 0.24, 0.3, 0.15],
    [1.72, -1, 0.12, 0.26, 0.07],
    [2.4, -1, 0.17, 0.17, 0.05],
    [OUT + 0.1, 1, 0.12, 0.24, 0.07],
    [OUT + 0.95, 1, 0.1, 0.3, 0.045],
    [OUT + 0.95, -1, 0.1, 0.3, 0.045],
  ]) {
    const q = way(s, {}),
      [a] = wall(slice(q, side > 0), TOP),
      w = side * (a + 0.02 + rx * 0.34);
    heap(k, q.x - cos(q.h) * w, q.z + sin(q.h) * w, rx, rz, high, ground, { seed: s * 9 + side, turn: q.h + r.range(-0.2, 0.2) });
  }
}
