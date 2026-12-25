import { mixColor } from '../../core/kit.js';
import { TAU, clamp, noise3, rng } from '../../core/random.js';
import { css } from '../../core/palette.js';
import { HAND, READ } from '../../core/ink.js';
import { bale, bar, barrel, block, cap, crate, heap, hoop, icicles, part, planks, post, sack, wagonWheel } from './lib/parts.js';
import { bead, bulbs, lantern, lights, written } from './lib/lights.js';

// The breakfast wagon: a chuckwagon whose canvas is rolled up on one side, so that it is a kitchen. wagon(), griddle() and yard() stand still; the pancakes, the
// spatula, the jug and the plates are single small things round their own origin (breakfast.piece.js moves them).
export const WAGON = { x0: -0.46, x1: 0.34, far: -0.42, near: -0.085, bed: 0.176, side: 0.284, mid: -0.25 };
export const GRIDDLE = { x: 0, z: 0.44, w: 0.48, d: 0.255, y: 0.222 };
/** The radius of a pancake, and half of its thickness. */
export const CAKE = { r: 0.0325, t: 0.0042 };
/** A dozen places on the griddle, a little out of line, as by hand. */
export const SLOTS = Array.from({ length: 12 }, (_, i) => {
  const c = i % 4,
    r = Math.floor(i / 4);
  return [GRIDDLE.x + (c - 1.5) * 0.109 + 0.007 * Math.sin(i * 2.9), GRIDDLE.z + (r - 1) * 0.0745 + 0.005 * Math.cos(i * 4.1)];
});
export const STACK = [-0.325, 0.435]; //          a small table for what is done
export const PIPE = [0.215, 0.79, -0.3]; //       the top of the stove pipe
export const POT = [0.055, 0.2905, -0.018]; //    the coffee
const { sin, cos, PI, max, abs, sqrt } = Math,
  BOX = 'pineLight',
  TRIM = 'goldLeaf',
  WHEEL = 'ember',
  paint = { kind: 'lacquer', rough: 0.42 },
  iron = { kind: 'metal', color: 'iron', rough: 0.55, snow: 0 },
  enamel = { kind: 'lacquer', color: 'felt', rough: 0.16, snow: 0 },
  GOLDEN = mixColor('strawDark', 'leather', 0.36),
  BROWN = mixColor('leather', 'strawDark', 0.18),
  BATTER = mixColor('canvasDark', 'amber', 0.16);

// ---- what is written ---------------------------------------------------------------------------------------------------------------
const INK = {
  canvas: [640, 96, written('FREE PANCAKES', { color: 'crimson', fill: 0.97 })],
  since: [256, 40, written('PANCAKES SINCE 1923', { color: 'goldLeaf', family: READ, weight: 700, fill: 0.92 })],
  board: [144, 176, (c, { w, h }) => {
    c.fillStyle = css('ink');
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(245,241,232,.07)';
    for (let i = 0; i < 9; i++) c.fillRect(0, (i * 47) % h, w, 7);
    c.textAlign = 'center';
    c.fillStyle = css('canvas');
    const line = (text, y, size, color = 'canvas') => {
      c.font = `700 ${size}px ${HAND}`;
      c.fillStyle = css(color);
      c.fillText(text, w / 2, y, w * 0.9);
    };
    line('Today', 30, 27, 'amber');
    line('pancakes', 60, 35);
    line('Tomorrow', 100, 27, 'amber');
    line('pancakes', 130, 35);
    line('coffee: yes', 163, 24, 'sky');
  }], // prettier-ignore
  words: [192, 64, (c, s) => {
    written('FLOUR', { color: 'riverBlue', y: 0, h: 0.5, fill: 0.8 })(c, s);
    written('SYRUP', { color: 'canvas', y: 0.5, h: 0.5, fill: 0.8, clear: false })(c, s);
  }], // prettier-ignore
};
export const regions = (ctx) =>
  Object.fromEntries(Object.entries(INK).map(([n, [w, h, fn]]) => [n, ctx.ink.region(`breakfast:${n}`, w, h, fn)]));

// ---- the wagon -----------------------------------------------------------------------------------------------------------------------
/** The canvas from the far side over the bows and out over the cook: [z, y]. */
const BOW = [[-0.424, 0.3], [-0.438, 0.41], [-0.4, 0.53], [-0.265, 0.612], [-0.115, 0.588], [0.04, 0.54], [0.195, 0.486]]; // prettier-ignore
function onBow(t) {
  // Catmull and Rom, evenly by number
  const n = BOW.length - 1,
    x = clamp(t) * n,
    i = Math.min(n - 1, Math.floor(x)),
    f = x - i,
    p = [-1, 0, 1, 2].map((j) => BOW[Math.max(0, Math.min(n, i + j))]);
  return [0, 1].map((a) => 0.5 * (2 * p[1][a] + (p[2][a] - p[0][a]) * f + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * f * f + (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * f ** 3)); // prettier-ignore
}
const BAYS = 4,
  COVER = { from: WAGON.x0 - 0.025, long: WAGON.x1 - WAGON.x0 + 0.05 };
/** A place on the canvas: it hangs a little between the bows. */
const onCanvas = (u, t, more = 0) => {
  const [z, y] = onBow(t),
    e = abs(((((u * BAYS) % 1) + 1) % 1) - 0.5) * 2, // 1 at a bow
    hang = 0.017 * (1 - e * e) * (t > 0.7 ? 0.6 : 1);
  return [COVER.from + u * COVER.long, y - hang * (t < 0.3 ? 0.3 : 1) + more, z + (t < 0.35 ? hang * 0.8 : 0)];
};

export function wagon(k, ink, ground) {
  const { x0, x1, far, near, bed, side, mid } = WAGON,
    { d } = k,
    fine = d === 2,
    long = x1 - x0,
    cx = (x0 + x1) / 2,
    box = { ...paint, color: BOX, snow: 0 };
  // wheels, axles, the pole the horses pull at other times
  for (const [x, r] of [
    [-0.31, 0.142],
    [0.2, 0.118],
  ]) {
    // prettier-ignore
    const y = (z) => ground(x, z) + r - 0.012;
    for (const z of d ? [near + 0.022, far - 0.022] : [near + 0.022]) {
      k.at([x, y(z), z], [0, z < mid ? PI : 0, x], () => wagonWheel(k, r, { n: d === 2 || z > mid ? 12 : 8, color: WHEEL, wide: 0.02 }));
      if (d) heap(k, x + 0.01, z + 0.005, 0.085, 0.05, 0.03, ground, { seed: x * 9 + z });
    }
    if (d) bar(k, [x, y(near), near], [x, y(far), far], 0.011, { kind: 'wood', color: 'weathered', snow: 0 });
  }
  if (d) {
    bar(k, [-0.3, bed - 0.03, mid], [0.36, bed - 0.045, mid], 0.012, { kind: 'wood', color: 'weathered', snow: 0 });
    bar(k, [0.34, bed - 0.045, mid], [0.72, ground(0.72, mid) + 0.024, mid + 0.02], (t) => 0.0125 - 0.003 * t, {
      kind: 'wood',
      color: 'weathered',
      snow: 0.8,
    });
    bar(k, [0.53, 0.105, mid - 0.09], [0.53, 0.105, mid + 0.11], 0.0085, { kind: 'wood', color: 'weathered', snow: 0.8 });
  }
  // the box
  block(k, long, 0.03, near - far, { at: [cx, bed - 0.004, mid], ...box, color: mixColor(BOX, 'ink', 0.25), grain: 'x' });
  for (const z of [near, far]) {
    planks(k, {
      at: [cx, (bed + side) / 2 + 0.004, z],
      w: long,
      h: side - bed,
      n: 3,
      t: 0.012,
      along: 'x',
      color: BOX,
      other: 'pine',
      seed: 4,
      kind: 'lacquer',
    });
    if (d) block(k, long + 0.012, 0.012, 0.017, { at: [cx, side, z], ...paint, color: TRIM, snow: 0.5 });
  }
  for (const x of [x0, x1]) planks(k, { at: [x, (bed + side) / 2 + 0.004, mid], rot: [0, PI / 2, 0], w: near - far, h: side - bed, n: 3, t: 0.012, along: 'x', color: BOX, other: 'pine', seed: 7, kind: 'lacquer' }); // prettier-ignore
  if (d) block(k, 0.4, 0.05, 0.004, { at: [0.0, 0.226, near + 0.0085], ...box, ink: ink.since, bevel: 0 });

  // the canvas in two pieces: behind and above, and the one in front that is painted
  const cut = 0.66,
    tent = { kind: 'tent', two: true, exact: true, phase: 0.4 },
    [nu, nv] = [[3, 4], [12, 7], [40, 20]][d]; // prettier-ignore
  k.sheet((u, v) => onCanvas(u, v * cut), nu, nv, { ...tent, color: 'canvas', aux: 0.3, snow: 0.55 });
  k.sheet((u, v) => onCanvas(u, 1 - v * (1 - cut)), nu, d ? nv >> 1 : 1, { ...tent, color: 'canvas', aux: 0.3, snow: 0, ink: ink.canvas, wind: (x, y, z) => clamp((z - 0.08) * 5) * 0.12 }); // prettier-ignore
  if (d) {
    // a scalloped edge, the bows, and the front end drawn together with a cord
    const flap = 0.032,
      e = onBow(1);
    for (let i = 0; i < 12; i++)
      k.sheet((u, v) => [COVER.from + ((i + u) / 12) * COVER.long, e[1] + 0.001 - flap * (1 - v) * (0.45 + 0.55 * sqrt(max(0, 1 - (2 * u - 1) ** 2))), e[0] + 0.001], fine ? 8 : 3, 1, { ...tent, color: i % 2 ? 'canvas' : 'crimson', aux: 0.4, snow: 0, wind: (x, y) => clamp((e[1] - y) / flap) * 0.2 }); // prettier-ignore
    for (let i = 0; i <= BAYS; i++)
      k.tube(Array.from({ length: 13 }, (_, j) => { const p = onCanvas(i / BAYS, j / 12, -0.006); return p; }), 0.0062, { seg: fine ? 6 : 6, steps: fine ? 22 : 14, kind: 'wood', color: 'board', snow: 0, caps: false }); // prettier-ignore
    k.sheet(
      (u, v) => {
        const [z, y] = onBow(u * 0.71),
          q = 1 - v * 0.62,
          fold = 0.008 * v * sin(u * 60);
        return [COVER.from + COVER.long - 0.002 - 0.02 * v + fold, 0.42 + (y - 0.42) * q, mid + (z - mid) * q];
      },
      fine ? 56 : 14,
      fine ? 5 : 1,
      { ...tent, color: 'canvasDark', aux: 0.45, snow: 0.2 },
    );
  }

  // the kitchen under it
  if (d) {
    // the pantry at the back end: a tall box of drawers, as every chuckwagon has
    const pw = 0.2,
      px = x0 + pw / 2 + 0.008,
      wood = { kind: 'wood', color: 'cedarwood', snow: 0 };
    block(k, pw, 0.29, 0.28, { at: [px, 0.345, mid - 0.005], ...wood, bevel: 0.004 });
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 2; c++) {
        const at = [px + (c - 0.5) * 0.092, 0.33 + r * 0.05, mid + 0.137];
        block(k, 0.084, 0.043, 0.008, {
          at,
          kind: 'wood',
          color: mixColor('board', 'cedarwood', ((r * 5 + c * 3) % 4) / 6),
          snow: 0,
          bevel: 0.002,
        });
        bead(k, [at[0], at[1], at[2] + 0.007], 0.0055, { kind: 'metal', color: 'brass' });
      }
    // a shelf with jars
    block(k, 0.5, 0.008, 0.075, { at: [0.08, 0.385, far + 0.05], kind: 'wood', color: 'board', snow: 0 });
    const jars = ['amber', 'wine', 'reed', 'canvas', 'ember', 'pineLight', 'wine', 'goldLeaf'];
    for (let i = 0; i < (fine ? 8 : 5); i++) {
      const x = -0.125 + i * (fine ? 0.0375 : 0.06),
        h = 0.042 + 0.013 * ((i * 7) % 3);
      k.cyl(0.0135, 0.0135, h, {
        at: [x, 0.389 + h / 2, far + 0.05],
        seg: fine ? 14 : 11,
        kind: 'lacquer',
        color: jars[i],
        rough: 0.08,
        snow: 0,
      });
      k.cyl(0.0125, 0.0125, 0.007, {
        at: [x, 0.392 + h, far + 0.05],
        seg: fine ? 12 : 11,
        kind: 'metal',
        color: i % 3 ? 'silver' : 'signal',
        snow: 0,
      });
    }
    // the stove with its pipe
    const [sx, , sz] = PIPE;
    block(k, 0.14, 0.19, 0.13, { at: [sx, 0.285, sz], ...iron, bevel: 0.006 });
    block(k, 0.05, 0.026, 0.004, { at: [sx - 0.012, 0.318, sz + 0.066], kind: 'flame', color: 'ember', snow: 0, bevel: 0 });
    if (fine) {
      for (let i = 0; i < 4; i++) block(k, 0.0035, 0.032, 0.004, { at: [sx - 0.029 + i * 0.0115, 0.318, sz + 0.069], ...iron, bevel: 0 });
      k.cyl(0.03, 0.03, 0.006, { at: [sx, 0.383, sz], seg: 20, ...iron, bevel: 0.001 });
      bead(k, [sx + 0.045, 0.318, sz + 0.068], 0.005, { kind: 'metal', color: 'brass' });
    }
    // pans on a rail
    bar(k, [-0.22, 0.512, -0.13], [0.16, 0.512, -0.13], 0.0035, { kind: 'metal', color: 'steel', snow: 0 });
    for (const [x, r, c] of [
      [-0.17, 0.03, 'iron'],
      [-0.1, 0.024, 'bronze'],
      [-0.04, 0.02, 'iron'],
      [0.03, 0.027, 'brass'],
    ]) {
      // prettier-ignore
      bar(k, [x, 0.51, -0.128], [x, 0.51 - 0.05, -0.126], 0.0028, { kind: 'metal', color: c, snow: 0 });
      k.cyl(r, r * 0.88, 0.01, {
        at: [x, 0.46 - r, -0.126],
        rot: [PI / 2, 0, 0],
        seg: fine ? 20 : 11,
        kind: 'metal',
        color: c,
        rough: 0.3,
        snow: 0,
      });
    }
    lantern(k, [0.12, 0.44, -0.155], 0.07);
    bar(k, [0.12, 0.505, -0.155], [0.12, 0.565, -0.155], 0.0015, { snow: 0 });
  }
  const [sx, top, sz] = PIPE;
  k.cyl(0.0165, 0.0165, 0.3, { at: [sx, top - 0.17, sz], seg: d ? 12 : 18, open: true, ...iron });
  k.cyl(0.004, 0.032, 0.022, { at: [sx, top + 0.006, sz], seg: d ? 12 : 18, ...iron, snow: 0.8 });
  if (d) k.cyl(0.02, 0.03, 0.014, { at: [sx, 0.605, sz], seg: 12, ...iron, color: 'steel' });
  cap(k, [-0.05, 0.6, -0.34], 0.3, 0.06, 0.028, { seed: 3 });
  if (fine) icicles(k, [COVER.from + 0.02, 0.452, 0.196], [COVER.from + COVER.long - 0.02, 0.452, 0.196], 13, 0.024, 5);

  counter(k, ink);
  bigStack(k, [-0.075, 0.612, -0.25]);
  // two poles hold the canvas over the cook
  for (const x of [COVER.from + 0.012, COVER.from + COVER.long - 0.012]) {
    post(k, x, 0.188, ground(x, 0.188), 0.492, 0.0085, { round: true, color: 'board' });
    if (d) {
      const out = x < 0 ? -0.13 : 0.13,
        p = [x + out, ground(x + out, 0.3) + 0.012, 0.32];
      bar(k, [x, 0.488, 0.19], p, 0.0022, { sides: [3, 3, 4], kind: 'cloth', color: 'canvasDark', snow: 0.3 });
      bar(k, [p[0], p[1] - 0.03, p[2]], [p[0] + out * 0.06, p[1] + 0.018, p[2] + 0.006], 0.0045, {
        kind: 'wood',
        color: 'board',
        snow: 0.4,
      });
    }
  }
  bulbs(k, [[COVER.from, 0.452, 0.2], [COVER.from + COVER.long, 0.452, 0.2]], { gap: 0.062, r: 0.0088 }); // prettier-ignore
}

/** The flap that folds down to a counter, and what stands on it. */
function counter(k, ink) {
  const { near } = WAGON,
    { d } = k,
    fine = d === 2,
    y = WAGON.side + 0.0005,
    z = near + 0.068;
  planks(k, { at: [0.055, y, z], rot: [-PI / 2, 0, 0], w: 0.56, h: 0.13, n: 3, t: 0.012, along: 'x', color: 'board', seed: 9 });
  if (!d) return;
  for (const x of [-0.2, 0.31])
    bar(k, [x, y - 0.006, z + 0.05], [x, y - 0.1, near + 0.01], 0.0045, { kind: 'metal', color: 'iron', snow: 0 });
  const top = y + 0.006;
  // plates, blue at the rim
  for (let i = 0; i < (fine ? 9 : 1); i++)
    k.at([-0.175, top + i * 0.0042, z - 0.004], [0, i, 0], () =>
      fine ? plate(k) : k.cyl(0.035, 0.03, 0.036, { base: true, seg: 14, ...enamel }),
    );
  // mugs
  for (const [x, dz, turn, c] of [
    [-0.105, 0.012, 0.4, 'felt'],
    [-0.066, -0.02, 2.2, 'riverBlue'],
    [-0.026, 0.014, 5.2, 'felt'],
    [0.115, 0.026, 1, 'signal'],
  ])
    // prettier-ignore
    k.at([x, top, z + dz], [0, turn, 0], () => mug(k, c));
  coffeePot(k, POT, 0.088);
  // syrup, butter, the bowl
  k.at([0.165, top, z - 0.018], null, () => {
    k.lathe(fine ? [[0.001, 0], [0.0165, 0.001], [0.0175, 0.008], [0.0165, 0.034], [0.008, 0.046], [0.0065, 0.056]] : [[0.017, 0], [0.0165, 0.034], [0.0065, 0.056]], { seg: fine ? 20 : 11, kind: 'lacquer', color: mixColor('leather', 'amber', 0.42), rough: 0.05, snow: 0 }); // prettier-ignore
    k.cyl(0.0078, 0.0078, 0.009, { at: [0, 0.059, 0], seg: 12, kind: 'metal', color: 'signal', snow: 0 });
    if (fine) hoop(k, 0.0095, 0.002, { at: [0.0175, 0.034, 0], around: [6, 8, 16], sides: [3, 3, 5], kind: 'lacquer', color: mixColor('leather', 'amber', 0.42), rough: 0.05, snow: 0 }); // prettier-ignore
  });
  k.at([0.222, top, z + 0.01], [0, 0.3, 0], () => {
    block(k, 0.052, 0.006, 0.034, { base: true, ...enamel, bevel: 0.002 });
    block(k, 0.034, 0.016, 0.02, {
      at: [0.002, 0.013, 0],
      kind: 'lacquer',
      color: mixColor('amber', 'canvas', 0.55),
      rough: 0.3,
      snow: 0,
      bevel: 0.003,
    });
  });
  k.at([0.29, top, z - 0.008], null, () => {
    k.lathe(fine ? [[0.018, 0], [0.02, 0.003], [0.036, 0.022], [0.0405, 0.036], [0.0425, 0.037], [0.038, 0.034], [0.034, 0.024], [0.001, 0.0235]] : [[0.02, 0], [0.041, 0.036], [0.034, 0.026], [0.001, 0.026]], { seg: fine ? 24 : 11, ...enamel, color: 'riverBlue', crease: 0.6 }); // prettier-ignore
    k.cyl(0.035, 0.035, 0.002, { at: [0, 0.027, 0], seg: fine ? 24 : 11, kind: 'lacquer', color: BATTER, rough: 0.25, snow: 0 });
    bar(k, [0.008, 0.024, 0.004], [0.05, 0.062, -0.02], 0.0028, { kind: 'wood', color: 'board', snow: 0 });
  });
}
/** An enamel plate; its foot is the origin. */
export function plate(k) {
  const fine = k.d === 2;
  k.lathe(fine ? [[0.018, 0], [0.024, 0.0012], [0.034, 0.0072], [0.0378, 0.0086], [0.0372, 0.0096], [0.033, 0.0084], [0.024, 0.003], [0.001, 0.0026]] : [[0.02, 0], [0.0378, 0.0088], [0.024, 0.0035], [0.001, 0.003]], { seg: fine ? 26 : 14, ...enamel, crease: 0.9, two: !fine }); // prettier-ignore
  if (fine) hoop(k, 0.0375, 0.0011, { at: [0, 0.0091, 0], rot: [PI / 2, 0, 0], around: [8, 12, 26], sides: [3, 3, 4], kind: 'lacquer', color: 'riverBlue', rough: 0.2, snow: 0 }); // prettier-ignore
}
export function mug(k, color = 'felt') {
  const fine = k.d === 2;
  k.lathe(fine ? [[0.0118, 0], [0.0135, 0.0015], [0.0138, 0.027], [0.0145, 0.028], [0.0125, 0.0275], [0.012, 0.02], [0.0001, 0.02]] : [[0.0135, 0], [0.0138, 0.028], [0.0001, 0.021]], { seg: fine ? 18 : 11, ...enamel, color, crease: 0.7 }); // prettier-ignore
  if (fine) {
    k.cyl(0.0119, 0.0119, 0.0012, { at: [0, 0.0212, 0], seg: 16, kind: 'lacquer', color: 'walnut', rough: 0.08, snow: 0 });
    k.tube(
      [
        [0.0132, 0.023, 0],
        [0.022, 0.021, 0],
        [0.0215, 0.009, 0],
        [0.013, 0.006, 0],
      ],
      0.0019,
      { seg: 6, steps: 9, ...enamel, color },
    );
  }
}
/** Blue enamel with white specks. It has been on more fires than anybody here. */
function coffeePot(k, at, s) {
  const fine = k.d === 2,
    blue = { ...enamel, color: 'riverBlue' };
  k.at(
    at,
    [0, -0.5, 0],
    () => {
      k.lathe(fine ? [[0.3, 0], [0.36, 0.015], [0.35, 0.09], [0.25, 0.6], [0.245, 0.66], [0.26, 0.69]] : [[0.36, 0], [0.25, 0.68]], { seg: fine ? 28 : 12, ...blue, crease: 0.6, tint: fine ? (x, y, z) => (noise3(x * 34 + 9, y * 34, z * 34) > 0.73 ? 'felt' : null) : undefined }); // prettier-ignore
      k.lathe(
        [
          [0.26, 0.69],
          [0.2, 0.78],
          [0.05, 0.84],
          [0.001, 0.845],
        ],
        { seg: fine ? 24 : 12, ...blue },
      );
      k.ball(0.055, { at: [0, 0.885, 0], sub: 1, kind: 'wood', color: 'walnut', snow: 0 });
      k.tube(
        [
          [0.27, 0.36, 0],
          [0.4, 0.46, 0],
          [0.47, 0.66, 0],
        ],
        (t) => 0.075 - 0.032 * t,
        { seg: fine ? 10 : 8, steps: fine ? 10 : 6, ...blue },
      );
      k.tube(
        [
          [-0.25, 0.6, 0],
          [-0.46, 0.62, 0],
          [-0.5, 0.35, 0],
          [-0.31, 0.16, 0],
        ],
        0.032,
        { seg: fine ? 8 : 6, steps: fine ? 14 : 8, ...blue },
      );
      if (fine) hoop(k, 0.262, 0.012, { at: [0, 0.69, 0], rot: [PI / 2, 0, 0], ...blue, color: 'ink' });
    },
    s,
  );
}

/** The sign on the roof, for those who cannot read yet: four pancakes the size of wagon wheels, syrup, butter. */
function bigStack(k, at) {
  const { d } = k,
    fine = d === 2,
    R = 0.128;
  k.at(at, [0.16, 0, 0], () => {
    if (d) for (const x of [-1, 1]) bar(k, [x * 0.07, -0.02, -0.05], [x * 0.075, 0.03, -0.01], 0.006, { ...iron });
    k.lathe(fine ? [[0.05, 0.022], [0.12, 0.027], [0.172, 0.044], [0.178, 0.049], [0.165, 0.05], [0.1, 0.034], [0.001, 0.033]] : [[0.05, 0.022], [0.176, 0.047], [0.1, 0.034], [0.001, 0.034]], { seg: fine ? 40 : d ? 16 : 24, ...enamel, snow: 0.35 }); // prettier-ignore
    if (d) hoop(k, 0.176, 0.0042, { at: [0, 0.0475, 0], rot: [PI / 2, 0, 0], around: [10, 16, 40], sides: [3, 3, 5], kind: 'lacquer', color: 'riverBlue', rough: 0.2, snow: 0.3 }); // prettier-ignore
    const n = d ? 4 : 2,
      t = d ? 0.032 : 0.064;
    for (let i = 0; i < n; i++) {
      const s = 1 - 0.03 * i;
      k.at([0.012 * sin(i * 2.3), 0.036 + t * (i + 0.5), 0.01 * cos(i * 1.7)], [0.03 * sin(i * 3), i * 1.3, 0.03 * cos(i * 2)], () =>
        disc(k, R * s, t * 0.5, { seg: fine ? 34 : 12, rows: fine ? 9 : d ? 3 : 2, kind: 'leather', snow: 0 }),
      );
    }
    if (!d) return;
    // syrup finds its way down
    const y = 0.036 + n * t,
      syrup = { kind: 'lacquer', color: mixColor('leather', 'amber', 0.34), rough: 0.06, snow: 0 };
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          run = max(0, sin(a * 3 + 0.6)) ** 2 * 0.075 + max(0, sin(a * 5 + 2)) ** 3 * 0.05,
          q = v * (0.112 + run),
          r = Math.min(q, 0.121 + 0.008 * sin(a * 3)),
          down = max(0, q - r);
        return [sin(a) * (r + (down > 0 ? 0.004 : 0)), y + 0.0045 - 0.004 * v * v - down, cos(a) * (r + (down > 0 ? 0.004 : 0))];
      },
      fine ? 60 : 18,
      fine ? 12 : 4,
      { exact: true, two: true, ...syrup },
    );
    block(k, 0.052, 0.02, 0.046, { at: [0.008, y + 0.013, 0.004], rot: [0.04, 0.5, 0.05], kind: 'lacquer', color: mixColor('amber', 'canvas', 0.5), rough: 0.25, bevel: 0.006, snow: 0.2 }); // prettier-ignore
    bulbs(k, Array.from({ length: 14 }, (_, i) => [sin((i / 14) * TAU) * 0.183, 0.05, cos((i / 14) * TAU) * 0.183]), { gap: 0.08, r: 0.0085, closed: true }); // prettier-ignore
  });
}

/** A flat cake: pale and full of small holes on the upper side, brown below, with a light rim. half: half of its thickness. */
function disc(k, r, half, { seg, rows, up = GOLDEN, down = BROWN, rim = 'straw', ...o }) {
  const n = 2.6; // how square its edge is
  k.sheet(
    (u, v) => {
      const a = -u * TAU,
        b = v * PI, //                       from the middle of the upper side over the rim to the lower side
        c = cos(b),
        s = sin(b),
        q = r * abs(s) ** (2 / n / 1.6) * (1 + 0.035 * sin(a * 3 + r * 900) + 0.02 * sin(a * 7 + 1));
      return [sin(a) * q, half * Math.sign(c) * abs(c) ** (2 / n), cos(a) * q];
    },
    seg,
    rows,
    {
      exact: true,
      color: 'strawDark',
      rough: 0.62,
      tint: (x, y, z) => {
        const e = Math.hypot(x, z) / r,
          m = noise3(x * (0.7 / r) + r * 77, y > 0 ? 1 : 5, z * (0.7 / r));
        if (e > 0.93) return rim;
        const face = y > 0 ? up : down;
        return mixColor(face, rim, clamp((e - 0.72) * 2.6 + (m - 0.5) * 0.7));
      },
      ...o,
    },
  );
}
/** One pancake about its own middle. Its raw side looks up, and carries the marks of its bubbles. */
export function pancake(k, i) {
  const fine = k.d === 2,
    { r, t } = CAKE;
  disc(k, r * (0.96 + 0.07 * noise3(i * 3.3, 1)), t, { seg: fine ? 26 : 11, rows: fine ? 9 : 4, kind: 'leather', snow: 0, up: BATTER, down: i % 3 ? GOLDEN : BROWN, rim: mixColor('straw', 'canvas', 0.3) }); // prettier-ignore
  if (!fine) return;
  const g = rng(`cake:${i}`);
  for (let j = 0; j < 11; j++) {
    const a = g() * TAU,
      q = sqrt(g()) * r * 0.74;
    bead(k, [sin(a) * q, t * 0.92, cos(a) * q], 0.0014 + 0.0012 * g(), {
      kind: 'leather',
      color: mixColor('strawDark', 'straw', g()),
      scale: [1, 0.35, 1],
    });
  }
}
/** A bubble that comes up in the batter. */
export const bubble = (k) =>
  k.ball(0.0052, { sub: k.d === 2 ? 1 : 0, scale: [1, 0.7, 1], kind: 'lacquer', color: BATTER, rough: 0.12, snow: 0 });
/** The spatula: the hand is at the origin, the blade LONG in front of it along +z. */
export const REACH = 0.19;
export function spatula(k) {
  const fine = k.d === 2,
    steel = { kind: 'metal', color: 'silver', rough: 0.22, snow: 0 };
  k.tube([[0, 0, -0.03], [0, 0, 0.045]], 0.0062, { straight: true, seg: 9, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
  k.tube(
    [
      [0, 0, 0.045],
      [0, 0.001, REACH - 0.04],
      [0, 0.0005, REACH - 0.022],
    ],
    0.0026,
    { seg: 7, steps: 6, ...steel },
  );
  k.at([0, 0, REACH], [0.3, 0, 0], () => {
    block(k, 0.044, 0.0022, 0.052, { ...steel, bevel: 0.0008 });
    if (fine) for (const x of [-0.011, 0, 0.011]) block(k, 0.004, 0.0026, 0.03, { at: [x, 0, 0.004], ...steel, color: 'iron', bevel: 0 });
  });
}
/** The jug with the batter. It hangs from the hand by its handle; the spout looks along +z. */
export function jug(k) {
  const fine = k.d === 2;
  k.at([0, -0.022, 0.026], null, () => {
    k.lathe(fine ? [[0.001, -0.026], [0.02, -0.0255], [0.0235, -0.018], [0.0225, 0.008], [0.0175, 0.022], [0.0195, 0.03], [0.0172, 0.029], [0.0155, 0.02], [0.001, 0.018]] : [[0.018, -0.026], [0.0235, -0.016], [0.018, 0.024], [0.0195, 0.03], [0.001, 0.02]], { seg: fine ? 22 : 11, ...enamel, crease: 0.7 }); // prettier-ignore
    if (fine)
      hoop(k, 0.0192, 0.0012, {
        at: [0, 0.0298, 0],
        rot: [PI / 2, 0, 0],
        around: [6, 10, 20],
        sides: [3, 3, 4],
        kind: 'lacquer',
        color: 'riverBlue',
        rough: 0.2,
        snow: 0,
      });
    k.tube(
      [
        [0, 0.02, 0.013],
        [0, 0.031, 0.024],
        [0, 0.034, 0.031],
      ],
      (t) => 0.008 - 0.004 * t,
      { seg: 8, steps: 5, ...enamel },
    );
    k.tube(
      [
        [0, 0.022, -0.017],
        [0, 0.03, -0.033],
        [0, 0.004, -0.037],
        [0, -0.013, -0.022],
      ],
      0.003,
      { seg: 6, steps: 9, ...enamel, color: 'riverBlue' },
    );
  });
}
/** Batter on its way: from the origin along +z and down, one unit each. Its bone stretches it. */
export const stream = (k) =>
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        w = 1 - 0.35 * v;
      return [0.0036 * w * cos(a), -v * v + 0.03 * w * sin(a), v];
    },
    k.d === 2 ? 8 : 5,
    k.d === 2 ? 10 : 5,
    { exact: true, kind: 'lacquer', color: BATTER, rough: 0.15, snow: 0 },
  );

/** The cook's apron, drawn where it hangs when he stands still: the bib on his chest; the skirt, and a pocket with a cloth in it, on his hips. */
const round = (a, y, r) => [sin(a) * r * 1.14, y, cos(a) * r * 0.87];
export const APRON = {
  chest(k, b) {
    if (!k.d) return;
    const o = { exact: true, two: true, kind: 'cloth', color: 'felt', snow: 0, ...b };
    k.sheet(
      (u, v) => round((u - 0.5) * 1.6 * (1 - 0.35 * v), 0.2 + v * 0.112, 0.0478 - 0.0035 * v ** 3),
      k.d === 2 ? 12 : 5,
      k.d === 2 ? 6 : 2,
      o,
    );
  },
  hips(k, b) {
    if (!k.d) return;
    const fine = k.d === 2,
      o = { exact: true, two: true, kind: 'cloth', color: 'felt', snow: 0, ...b };
    k.sheet((u, v) => round((u - 0.5) * 2.8, 0.122 + v * 0.082, 0.0492 - 0.001 * v + 0.0014 * sin(u * 26) * (1 - v)), fine ? 26 : 8, fine ? 4 : 1, o); // prettier-ignore
    if (!fine) return;
    k.sheet((u, v) => round((u - 0.5) * 6.2, 0.2 + v * 0.007, 0.0494), 30, 1, { ...o, color: 'canvasDark' });
    k.sheet((u, v) => round((u - 0.5) * 0.8, 0.152 + v * 0.03, 0.0506), 8, 1, { ...o, color: 'canvas' });
    k.sheet((u, v) => round(0.18 + u * 0.24, 0.142 + v * 0.048, 0.0522 + 0.001 * sin(u * 9)), 4, 3, { ...o, color: 'signal' });
  },
};

// ---- the griddle ---------------------------------------------------------------------------------------------------------------------------
export function griddle(k, ground) {
  const { x, z, w, d, y } = GRIDDLE,
    fine = k.d === 2,
    legs = (o) => {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const at = [x + sx * (w / 2 - 0.03), 0, z + sz * (d / 2 - 0.025)],
            foot = [at[0] + sx * 0.028, ground(at[0], at[2]) + 0.004, at[2] + sz * 0.022];
          bar(k, foot, [at[0], y - 0.03, at[2]], 0.0075, { ...iron, ...o });
        }
    };
  if (!k.d) {
    block(k, w, 0.05, d, { at: [x, y - 0.025, z], ...iron });
    block(k, w * 0.86, 0.004, d * 0.76, { at: [x, y + 0.004, z], kind: 'paint', color: GOLDEN, snow: 0 });
    legs({});
    return;
  }
  // a box of fire on legs, and over it a plate of black iron with a rim
  legs({});
  const wall = (len, at, turn) =>
    block(k, len, 0.052, 0.009, { at, rot: [0, turn, 0], ...iron, color: mixColor('iron', 'rust', 0.22), bevel: 0.002 });
  for (const s of [-1, 1]) {
    wall(w - 0.03, [x, y - 0.038, z + s * (d / 2 - 0.016)], 0);
    wall(d - 0.03, [x + s * (w / 2 - 0.016), y - 0.038, z], PI / 2);
  }
  block(k, w - 0.05, 0.006, d - 0.05, { at: [x, y - 0.06, z], ...iron, bevel: 0 });
  // the fire shows through the vents
  const vents = fine ? 9 : 4;
  for (const s of [-1, 1])
    for (let i = 0; i < vents; i++) block(k, 0.016, fine ? 0.013 : 0.016, 0.003, { at: [x + ((i + 0.5) / vents - 0.5) * (w - 0.08), y - 0.04, z + s * (d / 2 - 0.0105)], kind: 'flame', color: i % 2 ? 'ember' : 'amber', snow: 0, bevel: 0 }); // prettier-ignore
  block(k, w, 0.01, d, {
    at: [x, y - 0.005, z],
    ...iron,
    rough: 0.28,
    bevel: 0.003,
    shade: fine ? (px, py, pz) => 0.8 + 0.5 * noise3(px * 16, 2, pz * 16) : undefined,
  });
  for (const s of [-1, 1]) {
    block(k, w, 0.013, 0.006, { at: [x, y + 0.004, z + s * (d / 2 - 0.003)], ...iron, bevel: 0.002 });
    block(k, 0.006, 0.013, d, { at: [x + s * (w / 2 - 0.003), y + 0.004, z], ...iron, bevel: 0.002 });
    k.tube([[x + (s * w) / 2, y - 0.004, z - 0.045], [x + s * (w / 2 + 0.026), y + 0.004, z - 0.03], [x + s * (w / 2 + 0.026), y + 0.004, z + 0.03], [x + (s * w) / 2, y - 0.004, z + 0.045]], 0.0042, { seg: 7, steps: 12, ...iron }); // prettier-ignore
  }
  if (fine) {
    // what is left of the last thousand
    const g = rng('crumbs');
    for (let i = 0; i < 46; i++) bead(k, [x + g.range(-0.45, 0.45) * w, y + 0.0012, z + g.range(-0.44, 0.44) * d], g.range(0.0009, 0.0024), { kind: 'leather', color: g() < 0.5 ? GOLDEN : 'leatherDark', scale: [1, 0.5, 1] }); // prettier-ignore
    for (const [px, pz, r] of [[-0.215, 0.09, 0.011], [-0.222, 0.066, 0.006], [0.218, -0.082, 0.009]]) k.ball(r, { at: [x + px, y + 0.0004, z + pz], scale: [1, 0.12, 1.15], sub: 2, kind: 'lacquer', color: 'amber', rough: 0.05, snow: 0 }); // prettier-ignore
  }
  // wood for later
  for (let i = 0; i < (fine ? 7 : 4); i++)
    k.cyl(0.0135 + 0.003 * (i % 3), 0.0135 + 0.003 * (i % 3), 0.17, { at: [x + 0.02 + (i % 4) * 0.031 - (i > 3 ? -0.016 : 0) + 0.05, ground(x, z) + 0.013 + (i > 3 ? 0.026 : 0), z + 0.01 * sin(i * 3)], rot: [PI / 2, 0, 0.1 * sin(i * 5)], seg: fine ? 9 : 7, kind: 'bark', color: 'bark', snow: 0.3 }); // prettier-ignore

  // the small table with what is done
  const [tx, tz] = STACK,
    ty = 0.198;
  block(k, 0.13, 0.009, 0.13, { at: [tx, ty - 0.0045, tz], kind: 'wood', color: 'board', bevel: 0.002, snow: 0.2 });
  for (const s of [-1, 1]) for (const e of [-1, 1]) bar(k, [tx + s * 0.05, ground(tx, tz), tz - e * 0.05], [tx + s * 0.05, ty - 0.008, tz + e * 0.05], 0.0052, { kind: 'wood', color: 'weathered', snow: 0.2 }); // prettier-ignore
  k.at([tx, ty, tz], null, () => {
    plate(k);
    const n = fine ? 7 : 3,
      h = fine ? CAKE.t * 1.86 : CAKE.t * 4.3;
    for (let i = 0; i < n; i++) k.at([0.003 * sin(i * 2.1), 0.004 + h * (i + 0.5), 0.003 * cos(i * 3.3)], [PI * (i % 2), i * 2, 0.02 * sin(i)], () => disc(k, CAKE.r * 0.93, h * 0.52, { seg: fine ? 26 : 11, rows: fine ? 7 : 3, kind: 'leather', snow: 0, up: GOLDEN, down: BROWN, rim: mixColor('straw', 'canvas', 0.3) })); // prettier-ignore
    block(k, 0.016, 0.007, 0.014, {
      at: [0.002, 0.007 + n * h, 0.001],
      rot: [0, 0.4, 0.06],
      kind: 'lacquer',
      color: mixColor('amber', 'canvas', 0.5),
      rough: 0.25,
      snow: 0,
      bevel: 0.002,
    });
  });
}

// ---- round about -----------------------------------------------------------------------------------------------------------------------------
/** Bales to sit on: [x, z, turn, height of its foot]. */
export const BALES = [[-0.55, 0.475, 0.3, 0], [-0.68, 0.235, 1.15, 0], [-0.665, 0.225, 1.05, 0.093]]; // prettier-ignore
export function yard(k, ink, ground) {
  const { d } = k,
    fine = d === 2;
  BALES.forEach(([x, z, turn, up], i) => bale(k, [x, ground(x, z) + up - 0.004, z], [0, turn, 0], 0.235, 0.097, 0.122, i + 3));
  if (!d) return;
  heap(k, -0.57, 0.395, 0.15, 0.05, 0.03, ground, { seed: 4, turn: 0.3 });
  heap(k, -0.76, 0.2, 0.06, 0.13, 0.045, ground, { seed: 6 });
  // the board tells what there is
  const [bx, bz] = [-0.2, 0.745];
  k.at([bx, ground(bx, bz), bz], [0, 0.2, 0], () => {
    for (const s of [1, -1])
      k.at([0, 0, s * 0.028], [-0.16 * s, s < 0 ? PI : 0, 0], () => {
        block(k, 0.136, 0.17, 0.007, {
          at: [0, 0.115, 0],
          kind: 'wood',
          color: 'ink',
          ink: s > 0 ? ink.board : undefined,
          bevel: 0.0015,
          snow: 0,
        });
        if (!fine && s < 0) return;
        for (const x of [-1, 1])
          block(k, 0.012, 0.21, 0.012, { at: [x * 0.07, 0.105, 0], kind: 'wood', color: 'board', bevel: 0.002, snow: 0.3 });
        for (const y of [0.034, 0.2])
          block(k, 0.15, 0.012, 0.012, { at: [0, y, 0], kind: 'wood', color: 'board', bevel: 0.002, snow: 0.6 });
      });
  });
  // flour, eggs, syrup by the barrel
  sack(k, [-0.42, ground(-0.42, 0.06) - 0.004, 0.06], [0, 0.35, 0], 0.115, { ink: part(ink.words, 0, 0, 1, 0.5) });
  sack(k, [-0.505, ground(-0.5, 0.02) - 0.004, 0.0], [0, -0.2, 0.05], 0.105, { color: 'canvas' });
  const [sx, sz] = [0.475, 0.035];
  barrel(k, [sx, ground(sx, sz) - 0.005, sz], 0.064, 0.158, { seed: 0 });
  k.at([sx, ground(sx, sz) + 0.077, sz], [0, 0.25, 0], () => {
    block(k, 0.078, 0.034, 0.004, {
      at: [0, 0.018, 0.0705],
      ...paint,
      color: 'crimson',
      ink: part(ink.words, 0, 0.5, 1, 0.5),
      snow: 0,
      bevel: 0.001,
    });
    if (!fine) return;
    k.tube(
      [
        [0, -0.044, 0.062],
        [0, -0.044, 0.088],
        [0, -0.056, 0.092],
      ],
      0.005,
      { seg: 8, steps: 6, kind: 'metal', color: 'brass', snow: 0 },
    );
    block(k, 0.022, 0.005, 0.005, { at: [0, -0.034, 0.084], kind: 'metal', color: 'brass', snow: 0, bevel: 0.0015 });
  });
  cap(k, [sx, ground(sx, sz) + 0.146, sz], 0.05, 0.05, 0.02, { seed: 8 });
  crate(k, [0.37, ground(0.37, -0.02), 0.045], [0, 0.35, 0], 0.115, 0.07, 0.085, { open: true, seed: 5 });
  if (fine)
    for (let i = 0; i < 12; i++) k.ball(0.0128, { at: [0.37 + ((i % 4) - 1.5) * 0.0245 + (Math.floor(i / 4) - 1) * 0.0085, ground(0.37, -0.02) + 0.072, 0.045 + (Math.floor(i / 4) - 1) * 0.0245 - ((i % 4) - 1.5) * 0.0085], sub: 2, scale: [0.9, 1.2, 0.9], kind: 'lacquer', color: i % 3 ? 'canvas' : 'rawhide', rough: 0.5, snow: 0 }); // prettier-ignore
  // a post with a string of lights over the bales
  const [px, pz] = [-0.86, 0.42];
  post(k, px, pz, ground(px, pz) - 0.02, 0.6, 0.0095, { round: true });
  heap(k, px, pz, 0.06, 0.06, 0.035, ground, { seed: 2 });
  lights(k, [COVER.from + 0.012, 0.485, 0.19], [px, 0.585, pz], { n: 7, sag: 0.05, r: 0.0105 });
}
