import { mixColor } from '../../../core/kit.js';
import { clamp, lerp, noise3, rng } from '../../../core/random.js';
import { READ, SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { bar, block, cap, cord, groundOf, heap, icicles, post } from '../../stampede/lib/parts.js';
import { bead, bulb } from '../../stampede/lib/lights.js';
import { pennant } from '../plaza/build.js';
import { CABIN, DECK, HILL, RUN, START, halfAt, run } from './shape.js';

// The ski jump: a tower of concrete with a glass cabin on it, the run on its trestles, the hill combed smooth, five little rooms on steps for five judges, a board
// for the result, and flags wherever one can put a flag.
const { sin, PI, max, min, abs, floor } = Math;
const FLAGS = ['amber', 'turquoise', 'riverBlue', 'wine', 'felt'];
const STEEL = { kind: 'metal', color: 'steel', snow: 0.2 },
  BLUE = { kind: 'paint', color: 'riverBlue', rough: 0.5 };

export function build(k, ctx, h) {
  const ground = groundOf(ctx, h);
  tower(k, ctx, ground);
  runway(k, ground);
  slope(k, ground);
  judges(k, ctx, ground);
  board(k, ctx, ground);
  flags(k, ground);
}

// ---- the tower ------------------------------------------------------------------------------------
function tower(k, ctx, ground) {
  const { z, w, d, floor: y, high } = CABIN,
    y0 = ground(0, z) - 0.08,
    grey = { kind: 'concrete', color: 'concrete', snow: 0.3 };
  // a shaft, slimmer in the middle, and a second one for the stairs
  k.extrude([[-0.1, y0], [0.1, y0], [0.075, y0 + 0.3], [0.075, y - 0.16], [0.15, y - 0.03], [-0.15, y - 0.03], [-0.075, y - 0.16], [-0.075, y0 + 0.3]], 0.15, { at: [0, 0, z - 0.02], ...grey, bevel: k.d === 2 ? 0.006 : 0 }); // prettier-ignore
  heap(k, 0, z, 0.26, 0.24, 0.07, ground, { seed: 4 });
  // the cabin: glass on all sides, a walk round it
  k.at([0, y, z], null, () => {
    block(k, w + 0.12, 0.024, d + 0.1, { at: [0, -0.012, 0.01], ...grey, bevel: 0.004 });
    block(k, w, high * 0.3, d, { at: [0, high * 0.15, 0], ...BLUE, bevel: 0.004 });
    for (const [ww, at, rot] of [
      [w - 0.02, [0, high * 0.57, d / 2 - 0.006], 0],
      [w - 0.02, [0, high * 0.57, -d / 2 + 0.006], PI],
      [d - 0.02, [w / 2 - 0.006, high * 0.57, 0], PI / 2],
      [d - 0.02, [-w / 2 + 0.006, high * 0.57, 0], -PI / 2],
    ]) {
      k.quad(ww, high * 0.56, { at, rot: [0, rot, 0], kind: 'window', color: 'window', aux: 0.25, snow: 0 });
      const n = k.d ? 5 : 2;
      for (let i = 0; i <= n; i++)
        k.at(at, [0, rot, 0], () =>
          block(k, 0.012, high * 0.58, 0.012, { at: [(i / n - 0.5) * ww, 0, 0.003], kind: 'paint', color: 'felt', bevel: 0 }),
        );
    }
    block(k, w + 0.13, 0.022, d + 0.13, { at: [0, high * 0.87, 0], ...BLUE, color: 'felt', bevel: 0.005 });
    cap(k, [0, high * 0.87 + 0.01, 0], w / 2 + 0.05, d / 2 + 0.05, 0.05, { round: 5, seed: 8 });
    if (k.d) {
      icicles(k, [-w / 2 - 0.05, high * 0.83, d / 2 + 0.058], [w / 2 + 0.05, high * 0.83, d / 2 + 0.058], 13, 0.05, 8);
      // the rail of the walk
      const X = w / 2 + 0.054,
        Z = d / 2 + 0.05;
      for (const s of [-1, 1]) {
        bar(k, [s * X, 0.07, -Z], [s * X, 0.07, Z], 0.003, STEEL);
        for (const q of [-1, -0.33, 0.33, 1]) bar(k, [s * X, 0, q * Z], [s * X, 0.07, q * Z], 0.0026, STEEL);
      }
      bar(k, [-X, 0.07, -Z], [X, 0.07, -Z], 0.003, STEEL);
    }
    // a door on to the run, with a striped curtain that nobody has ever seen open
    block(k, 0.17, high * 0.78, 0.012, { at: [0, high * 0.39, d / 2 + 0.002], kind: 'paint', color: 'felt', bevel: 0 });
    k.sheet((u, v) => [(u - 0.5) * 0.148, v * high * 0.73, d / 2 + 0.011 + 0.0035 * sin(u * 38)], [2, 8, 26][k.d], 1, { exact: true, kind: 'cloth', color: 'amber', snow: 0, tint: k.d ? (x) => (floor(x / 0.0185 + 40) % 2 ? 'wine' : null) : undefined }); // prettier-ignore
    // on the roof a row of flags and a bulb that says: here it is
    for (const s of [-1, 0, 1]) {
      const top = s ? 0.3 : 0.38;
      bar(k, [s * w * 0.42, high * 0.88, 0], [s * w * 0.42, high * 0.88 + top, 0], 0.005, { kind: 'metal', color: 'silver' });
      pennant(k, [s * w * 0.42, high * 0.88 + top - 0.05, 0], ['turquoise', 'amber', 'wine'][s + 1], s + 4, 0.22, 0.09);
    }
    bulb(k, [0, high * 0.88 + 0.39, 0], 0.011, 'neonRed');
  });
  // beside the run a deck for whoever is next
  block(k, 0.2, 0.02, 0.38, { at: [DECK.x, DECK.y - 0.012, DECK.z - 0.02], kind: 'wood', color: 'board', bevel: 0.003, grain: 'z' });
  for (const [x, z] of [[DECK.x + 0.08, DECK.z + 0.14], [DECK.x - 0.06, DECK.z + 0.14]]) bar(k, [x, DECK.y - 0.02, z], [x * 0.5, DECK.y - 0.3, CABIN.z + 0.05], 0.006, STEEL); // prettier-ignore
  if (k.d) {
    const X = DECK.x + 0.095,
      Z = [DECK.z - 0.2, DECK.z + 0.16];
    bar(k, [X, DECK.y + 0.13, Z[0]], [X, DECK.y + 0.13, Z[1]], 0.0036, STEEL);
    bar(k, [X, DECK.y + 0.07, Z[0]], [X, DECK.y + 0.07, Z[1]], 0.0026, STEEL);
    for (let i = 0; i < 4; i++)
      bar(k, [X, DECK.y - 0.01, lerp(Z[0], Z[1], i / 3)], [X, DECK.y + 0.13, lerp(Z[0], Z[1], i / 3)], 0.003, STEEL);
  }
  // stairs up the back, in flights
  if (!k.d) return;
  const n = 6,
    zb = z - 0.13,
    dy = (y - ground(0, zb)) / n;
  for (let i = 0; i < n; i++) {
    const a = [i % 2 ? 0.11 : -0.11, ground(0, zb) + dy * i, zb],
      b = [i % 2 ? -0.11 : 0.11, ground(0, zb) + dy * (i + 1), zb];
    k.tube([a, b], 0.011, { straight: true, steps: 1, seg: 7, ...STEEL });
    block(k, 0.06, 0.008, 0.06, { at: b, ...STEEL, bevel: 0 });
    if (k.d === 2) bar(k, [a[0], a[1] + 0.07, zb - 0.03], [b[0], b[1] + 0.07, zb - 0.03], 0.0024, STEEL);
  }
  for (const s of [-1, 1]) bar(k, [s * 0.14, ground(0, zb), zb - 0.03], [s * 0.14, y, zb - 0.03], 0.006, STEEL);
}

// ---- the run --------------------------------------------------------------------------------------
function runway(k, ground) {
  const { z0, z1, half } = RUN,
    n = [7, 14, 34][k.d],
    zAt = (u) => lerp(z0 - 0.06, z1, u),
    yAt = (u) => run(max(z0, zAt(u))) + (zAt(u) < z0 ? 0 : 0);
  // the bed of the run and its snow
  k.sheet((u, v) => [lerp(-half, half, u), yAt(1 - v) + 0.004, zAt(1 - v)], 1, n, { exact: true, kind: 'snow', color: 'snow', aux: 1 });
  k.sheet((u, v) => [lerp(half, -half, u), yAt(1 - v) - 0.026, zAt(1 - v)], 1, n, {
    exact: true,
    kind: 'wood',
    color: 'weathered',
    grain: 'v',
    snow: 0,
    shade: () => 0.6,
  });
  // the table ends in a straight edge
  block(k, half * 2 + 0.03, 0.036, 0.012, { at: [0, RUN.y1 - 0.013, z1], kind: 'paint', color: 'wine', bevel: 0.002 });
  // boards along both sides, blue with a light edge
  for (const s of [-1, 1]) {
    for (const [x, o] of [
      [s * (half + 0.004), 1],
      [s * (half + 0.014), -1],
    ])
      k.sheet((u, v) => [x, yAt(s * o > 0 ? 1 - u : u) - 0.03 + v * 0.078, zAt(s * o > 0 ? 1 - u : u)], n, 1, {
        exact: true,
        ...BLUE,
        snow: 0.1,
      });
    k.tube(Array.from({ length: n + 1 }, (_, i) => [s * (half + 0.009), yAt(i / n) + 0.049, zAt(i / n)]), 0.0065, { straight: true, seg: [11, 8, 7][k.d], kind: 'paint', color: 'felt', snow: 0.6 }); // prettier-ignore
    if (k.d) {
      const N = 9; // lamps along the way down
      for (let i = 0; i < N; i++)
        bead(k, [s * (half + 0.009), yAt((i + 0.5) / N) + 0.06, zAt((i + 0.5) / N)], 0.0075, { phase: (i * 0.37) % 1 });
    }
  }
  // two grooves for two skis
  if (k.d)
    for (const s of [-1, 1])
      k.sheet((u, v) => [s * 0.026 + (u - 0.5) * 0.016, yAt(1 - v) + 0.0052, zAt(1 - v)], 1, n, {
        exact: true,
        kind: 'ice',
        color: mixColor('ice', 'sky', 0.4),
        snow: 0,
      });
  // the trestles
  const legs = k.d ? 6 : 4;
  for (let i = 0; i < legs; i++) {
    const z = lerp(z0 + 0.16, z1 - 0.1, i / (legs - 1)),
      y = run(z) - 0.03,
      top = half * 0.82;
    for (const s of [-1, 1]) {
      const foot = [s * (top + 0.05 + 0.05 * (y - ground(0, z))), ground(s * top, z) - 0.03, z];
      bar(k, foot, [s * top, y, z], 0.0095, { ...STEEL, color: 'felt' });
      if (k.d && y - foot[1] > 0.3) {
        const m = (t) => [lerp(foot[0], s * top, t), lerp(foot[1], y, t), z],
          o = [-m(0.92)[0], m(0.92)[1], z];
        bar(k, m(0.1), o, 0.004, STEEL);
      }
    }
    bar(k, [-top, y - 0.008, z], [top, y - 0.008, z], 0.008, { ...STEEL, color: 'felt' });
    if (k.d && i + 1 < legs) {
      const z2 = lerp(z0 + 0.16, z1 - 0.1, (i + 1) / (legs - 1));
      for (const s of [-1, 1]) bar(k, [s * top, y - 0.01, z], [s * (top + 0.02), max(run(z2) - 0.03 - 0.6 * (run(z2) - ground(0, z2)), ground(s * top, z2)), z2], 0.0042, STEEL); // prettier-ignore
    }
  }
  // steps up the right side, for those who come back for another go
  if (k.d) {
    const N = k.d === 2 ? 34 : 14;
    for (let i = 0; i < N; i++) {
      const z = lerp(z0 + 0.3, z1 - 0.12, (i + 0.5) / N);
      block(k, 0.062, 0.007, 0.03, { at: [half + 0.05, run(z) - 0.012, z], kind: 'wood', color: 'board', bevel: 0, snow: 0.8 });
    }
    const zr = (u) => lerp(z0 + 0.28, z1, u),
      rail = Array.from({ length: n + 1 }, (_, i) => [half + 0.082, run(zr(i / n)) + 0.085, zr(i / n)]);
    k.tube(rail, 0.0034, { straight: true, seg: 6, ...STEEL });
    for (let i = 0; i <= n; i += k.d === 2 ? 3 : 2) bar(k, [half + 0.082, run(zr(i / n)) - 0.012, zr(i / n)], rail[i], 0.0026, STEEL);
  }
  // the beam one sits on at the start
  bar(k, [-half, run(START.z) + 0.075, START.z - 0.03], [half, run(START.z) + 0.075, START.z - 0.03], 0.0065, {
    kind: 'wood',
    color: 'board',
  });
}

// ---- the hill -------------------------------------------------------------------------------------
function slope(k, ground) {
  const { z0, z1 } = HILL,
    nz = [9, 20, 46][k.d],
    nx = [2, 6, 12][k.d];
  // combed smooth; it lies on the land and meets it at the rim
  k.sheet(
    (u, v) => {
      const z = lerp(z1, z0, v),
        q = u * 2 - 1,
        w = halfAt(z) * (1 + 0.05 * noise3(z * 3, 1, 5));
      return [q * w, ground(q * w, z) + 0.021 - 0.026 * abs(q) ** 6 - 0.02 * clamp((z - z1 + 0.12) / 0.12) ** 2, z];
    },
    nx,
    nz,
    { exact: true, kind: 'snow', color: 'snow', aux: 0.8 },
  );
  // lines across in blue, and spruce twigs stuck into the snow at both sides
  const line = (z, r, color, w = 0.86) => {
    const N = [2, 6, 12][k.d],
      half = halfAt(z) * w;
    k.sheet((u, v) => [lerp(-half, half, u), ground(lerp(-half, half, u), z + (0.5 - v) * r) + 0.0235, z + (0.5 - v) * r], N, 1, { exact: true, kind: 'snow', color, aux: 0.8 }); // prettier-ignore
  };
  for (const [z, color] of [
    [1.86, mixColor('riverBlue', 'snow', 0.35)],
    [2.1, mixColor('riverBlue', 'snow', 0.35)],
    [2.34, mixColor('wine', 'snow', 0.3)],
  ])
    line(z, 0.021, color);
  if (k.d) {
    const r = rng('jump:twigs');
    for (let i = 0; i < 26; i++) {
      const z = lerp(1.12, 2.86, i / 25);
      for (const s of [-1, 1]) {
        if (s > 0 && z > 2.36 && z < 2.7) continue; // the way out
        const x = s * (halfAt(z) - 0.012);
        k.cyl(0.011, 0, 0.052 + 0.014 * r(), { at: [x, ground(x, z) + 0.032, z], rot: [r.range(-0.2, 0.2), 0, r.range(-0.2, 0.2)], seg: k.d === 2 ? 6 : 6, open: true, kind: 'leaf', color: 'pine', snow: 0.45 }); // prettier-ignore
      }
    }
    // the wall of snow at the end that stops the brave
    k.tube(Array.from({ length: 9 }, (_, i) => { const x = lerp(-0.4, 0.4, i / 8); return [x, ground(x, z1 + 0.02) + 0.008, z1 + 0.03 - 0.12 * (x / 0.4) ** 2]; }), (t) => 0.04 * sin(clamp(t, 0.05, 0.95) * PI) ** 0.4, { seg: 9, steps: 12, kind: 'snow', color: 'snow' }); // prettier-ignore
  }
}

// ---- the judges -----------------------------------------------------------------------------------
export const JUDGES = { x: 0.62, z0: 1.3, step: 0.125, n: 5 };
function judges(k, ctx, ground) {
  const { x, z0, step, n } = JUDGES,
    w = 0.13,
    tall = 0.17;
  for (let i = 0; i < n; i++) {
    const z = z0 + i * step,
      y = ground(x, z0) + 0.36 - i * 0.075,
      foot = min(ground(x - w / 2, z), ground(x + w / 2, z)) - 0.04;
    // a room on a plinth, one step lower than the last
    block(k, w, y - foot, step, { at: [x, (y + foot) / 2, z], kind: 'concrete', color: 'concrete', bevel: 0, snow: 0.2 });
    block(k, w + 0.006, tall, step - 0.004, {
      at: [x, y + tall / 2, z],
      kind: 'paint',
      color: i % 2 ? 'felt' : 'canvas',
      grain: 'y',
      bevel: 0.003,
    });
    k.quad(step * 0.7, tall * 0.42, {
      at: [x - w / 2 - 0.0045, y + tall * 0.6, z],
      rot: [0, -PI / 2, 0],
      kind: 'window',
      color: 'window',
      aux: 0.5,
      snow: 0,
    });
    block(k, w + 0.05, 0.012, step + 0.012, { at: [x - 0.012, y + tall + 0.004, z], rot: [0, 0, -0.06], ...BLUE, bevel: 0.003 });
    cap(k, [x - 0.012, y + tall + 0.009, z], w / 2 + 0.02, step / 2, 0.026, { seed: i * 3, rot: [0, 0, -0.06] });
    if (k.d) {
      for (const s of [-1, 1])
        block(k, 0.008, tall * 0.44, 0.007, {
          at: [x - w / 2 - 0.006, y + tall * 0.6, z + s * step * 0.35],
          kind: 'paint',
          color: 'riverBlue',
          bevel: 0,
        });
      block(k, 0.012, 0.007, step * 0.78, { at: [x - w / 2 - 0.008, y + tall * 0.38, z], kind: 'paint', color: 'riverBlue', bevel: 0 });
    }
  }
  heap(k, x + 0.03, z0 + step * 2, 0.17, 0.42, 0.06, ground, { seed: 12, hollow: 0.4 });
  // steps behind it
  if (k.d === 2)
    for (let i = 0; i < 12; i++) {
      const z = z0 - 0.05 + (i / 11) * step * (n - 0.3);
      block(k, 0.05, 0.008, 0.03, {
        at: [x + w / 2 + 0.03, ground(x, z0) + 0.36 - ((z - z0) / step) * 0.075, z],
        kind: 'wood',
        color: 'board',
        bevel: 0,
      });
    }
}

// ---- the board ------------------------------------------------------------------------------------
export const BOARD = { x: 0.67, z: 2.3, h: -0.12, w: 0.44, high: 0.2, foot: 0.25 };
/** What it says: the name of whoever goes, and one line under it. */
export const NEXT = { name: 'NEXT UP', line: 'the Eagle, any minute now' },
  result = { ...NEXT };
export const paintBoard = (c, { w, h }) => {
  c.fillStyle = css('ink');
  c.fillRect(0, 0, w, h);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = css('amber');
  fitText(c, result.name, w * 0.86, h * 0.56, SHOW, 400);
  c.fillText(result.name, w / 2, h * 0.56);
  c.fillStyle = css('felt');
  fitText(c, result.line, w * 0.8, h * 0.27, READ, 700);
  c.fillText(result.line, w / 2, h * 0.86);
};
export const boardInk = (ctx) => ctx.ink.region('jump:board', 256, 112, paintBoard);
function board(k, ctx, ground) {
  const { x, z, h, w, high, foot } = BOARD,
    y0 = ground(x, z);
  heap(k, x, z, 0.32, 0.14, 0.05, ground, { seed: 17, turn: h });
  k.at([x, y0, z], [0, h, 0], () => {
    for (const s of [-1, 1]) post(k, s * w * 0.42, -0.02, -0.05, foot + high, 0.013, { color: 'weathered' });
    block(k, w, high, 0.03, { at: [0, foot + high / 2, 0.01], kind: 'paint', color: 'ink', ink: boardInk(ctx), bevel: 0.003, glow: 0.12 });
    for (const s of [-1, 1]) block(k, w + 0.024, 0.014, 0.042, { at: [0, foot + high / 2 + (s * high) / 2, 0.01], ...BLUE, bevel: 0.003 });
    if (k.d) for (const s of [-1, 1]) block(k, 0.014, high, 0.042, { at: [(s * w) / 2, foot + high / 2, 0.01], ...BLUE, bevel: 0.003 });
    cap(k, [0, foot + high + 0.006, 0.01], w / 2 + 0.01, 0.022, 0.02, { seed: 6 });
    // a long cloth under it: whoever has jumped takes his skis off behind it
    k.sheet((u, v) => [(u - 0.5) * w * 0.98, foot * v, 0.02 + 0.006 * sin(u * 20) * (1 - v)], [3, 8, 22][k.d], [1, 2, 4][k.d], { exact: true, two: true, kind: 'cloth', color: 'turquoise', snow: 0.1, wind: (a, b) => clamp(0.12 - b * 0.5), tint: k.d ? (a) => (floor(a / 0.046 + 40) % 2 ? 'felt' : null) : undefined }); // prettier-ignore
    const N = k.d ? 9 : 5;
    for (let i = 0; i < N; i++)
      bulb(k, [(i / (N - 1) - 0.5) * w, foot + high + 0.024, 0.026], 0.0095, 'lantern', { phase: (i * 0.37) % 1 });
  });
}

// ---- flags ----------------------------------------------------------------------------------------
function flags(k, ground) {
  const n = k.d ? 6 : 4;
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const z = lerp(1.16, 2.94, i / (n - 1)),
        x = s * (halfAt(z) + 0.08 + 0.03 * noise3(i, s, 3));
      if (s > 0 && abs(z - 1.55) < 0.36) continue; // there the judges sit
      if (s > 0 && abs(z - BOARD.z) < 0.4) continue;
      const y = ground(x, z);
      bar(k, [x, y - 0.03, z], [x, y + 0.42, z], 0.0046, { kind: 'metal', color: 'silver' });
      pennant(k, [x, y + 0.375, z], FLAGS[(i + (s > 0 ? 2 : 0)) % FLAGS.length], i * 2 + s, 0.16, 0.075);
    }
  // a line of small ones from the table to the board
  if (!k.d) return;
  const a = [-(RUN.half + 0.03), RUN.y1 + 0.03, RUN.z1 - 0.02],
    b = [-halfAt(1.16) - 0.08, ground(-0.36, 1.16) + 0.4, 1.16],
    N = 11,
    at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 0.2 * t * (1 - t), lerp(a[2], b[2], t)];
  cord(
    k,
    Array.from({ length: 9 }, (_, i) => at(i / 8)),
    0.0018,
    'felt',
  );
  for (let i = 0; i < N; i++) {
    const p = at((i + 0.5) / N);
    k.sheet((u, v) => [(u - 0.5) * 0.036 * v, -0.044 * (1 - v), 0], 1, 1, { at: p, rot: [0, -0.9, 0], two: true, exact: true, kind: 'cloth', color: FLAGS[i % 5], snow: 0, wind: (x, y) => clamp(-y * 9), phase: (i * 0.21) % 1 }); // prettier-ignore
  }
}
