import { mixColor } from '../../core/kit.js';
import { ANCHORS } from '../../core/layout.js';
import { TAU, rng } from '../../core/random.js';
import { READ, SHOW } from '../../core/ink.js';
import { css } from '../../core/palette.js';
import { bale, bar, barrel, block, cap, crate, heap, hoop, icicles, part, planks, post, sack, slip } from './lib/parts.js';
import { awning, bigTop, bunting, pennant, wall } from './lib/canvas.js';
import { bead, bulb, bulbs, lights, sign, written } from './lib/lights.js';
import { bear, bigDonut, bottle, donut, paperBag, snowGlobe } from './lib/goods.js';

// The booths of the midway: how they are built. midway.piece.js puts them round the court, and sets in motion what moves.
// Every booth is modelled in its own frame: the middle of its floor is the origin, and it looks along +z.
const { sin, cos, PI, sqrt } = Math,
  H = ANCHORS.midway.h,
  C = cos(H),
  S = sin(H);
/** A spot given as one sees it from the desk: x to the right, z toward the visitor, az the way it looks. In the frame of the piece. */
const spot = (x, z, az) => ({ x: x * C - z * S, z: x * S + z * C, h: az - H });
export const SPOTS = {
  carousel: spot(-0.62, -0.36, 0.3),
  striker: spot(-0.86, 0.5, 0.45),
  prize: spot(0.17, -0.78, 0.12),
  donuts: spot(0.83, -0.24, 0.5),
  toss: spot(0.36, 0.5, 0.25),
};
/** A point of one of these frames in the frame of the piece. */
export const from = (s, [x, y, z], ground = null) => {
  const c = cos(s.h),
    q = sin(s.h);
  return [s.x + x * c + z * q, y + (ground ? ground(s.x, s.z) : 0), s.z - x * q + z * c];
};
export const PINK = mixColor('wine', 'canvas', 0.32);
const PAINT = { kind: 'lacquer', rough: 0.4 };

// ---- a booth ----------------------------------------------------------------------------------------------------------------
export const EAVE = 0.505,
  RIDGE = 0.655,
  COUNTER = 0.2;
/** Posts, a counter, three walls and a gable roof of striped canvas. */
function booth(k, { w, d, colors, back = colors, trim = 'canvas', n = 8, skirt = null, seed = 1 }) {
  const hw = w / 2,
    hd = d / 2,
    q = k.d;
  if (!q) {
    block(k, w, COUNTER, d, { base: true, ...PAINT, color: skirt ?? colors[1] });
    block(k, w * 0.96, EAVE - COUNTER + 0.02, d * 0.5, {
      at: [0, (EAVE + COUNTER) / 2, -d * 0.24],
      kind: 'window',
      color: 'window',
      snow: 0,
    });
    awning(k, { at: [0, RIDGE, 0], w: w + 0.06, run: hd + 0.075, drop: RIDGE - EAVE + 0.02, colors, n: 5, sag: 0, valance: 0, aux: 0.1 });
    awning(k, {
      at: [0, RIDGE, 0],
      rot: [0, PI, 0],
      w: w + 0.06,
      run: hd + 0.03,
      drop: RIDGE - EAVE,
      colors: [colors[0]],
      n: 1,
      sag: 0,
      valance: 0,
      aux: 0.1,
    });
    return;
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1]) post(k, x * hw, z * hd, -0.05, EAVE + 0.03, 0.0105, { ...PAINT, color: trim, snow: 0.2 });
  // the counter
  if (skirt)
    planks(k, { at: [0, COUNTER / 2 - 0.02, hd - 0.004], w: w - 0.02, h: COUNTER + 0.04, n: 9, t: 0.01, kind: 'lacquer', color: skirt, other: mixColor(skirt, 'canvas', 0.16), seed }); // prettier-ignore
  else wall(k, { at: [0, -0.02, hd + 0.002], w: w - 0.02, h: COUNTER + 0.02, colors, n: n + 1, ripple: 0.005, kind: 'cloth', seed });
  block(k, w + 0.03, 0.016, 0.095, {
    at: [0, COUNTER + 0.004, hd - 0.022],
    kind: 'wood',
    color: 'board',
    bevel: 0.004,
    grain: 'x',
    snow: 0.1,
  });
  // walls: board up to the counter, canvas above
  for (const x of [-1, 1]) {
    planks(k, { at: [x * (hw - 0.004), COUNTER / 2 - 0.02, 0], rot: [0, PI / 2, 0], w: d - 0.02, h: COUNTER + 0.04, n: 4, t: 0.008, kind: 'lacquer', color: skirt ?? colors[0], other: mixColor(skirt ?? colors[0], 'weathered', 0.2), seed: seed + x }); // prettier-ignore
    wall(k, { at: [x * (hw - 0.002), COUNTER, -d * 0.16], rot: [0, (x * PI) / 2, 0], w: d * 0.66, h: EAVE - COUNTER, colors: back, n: 3, ripple: 0.003, aux: 0.25, seed }); // prettier-ignore
    // the gable
    k.extrude([[-hd, EAVE - 0.004], [hd, EAVE - 0.004], [0, RIDGE - 0.012]], 0.004, { at: [x * (hw - 0.004), 0, 0], rot: [0, PI / 2, 0], kind: 'tent', color: colors[1], aux: 0.25, snow: 0 }); // prettier-ignore
  }
  wall(k, { at: [0, -0.02, -hd], w: w - 0.01, h: EAVE + 0.02, colors: back, n, ripple: 0.004, aux: 0.2, seed });
  block(k, w - 0.02, 0.012, d - 0.02, { at: [0, 0.006, 0], kind: 'wood', color: 'weathered', snow: 0, bevel: 0 });
  // beams, the roof, and its bulbs
  for (const z of [-1, 1])
    block(k, w + 0.02, 0.016, 0.014, { at: [0, EAVE + 0.018, z * hd], ...PAINT, color: trim, snow: 0, bevel: 0.002 });
  awning(k, {
    at: [0, RIDGE, 0],
    w: w + 0.06,
    run: hd + 0.075,
    drop: RIDGE - EAVE + 0.025,
    colors,
    n,
    sag: 0.012,
    aux: 0.1,
    valance: 0.042,
  });
  awning(k, { at: [0, RIDGE, 0], rot: [0, PI, 0], w: w + 0.06, run: hd + 0.03, drop: RIDGE - EAVE + 0.005, colors, n: q === 2 ? n : 4, sag: 0.01, aux: 0.1, valance: q === 2 ? 0.03 : 0 }); // prettier-ignore
  bar(k, [-hw - 0.05, RIDGE + 0.004, 0], [hw + 0.05, RIDGE + 0.004, 0], 0.0075, { ...PAINT, color: trim, snow: 0.6 });
  for (const x of [-1, 1])
    k.ball(0.0135, { at: [x * (hw + 0.052), RIDGE + 0.004, 0], sub: 1, kind: 'metal', color: 'goldLeaf', snow: 0.4 });
  bulbs(k, [[-hw + 0.02, EAVE + 0.001, hd + 0.012], [hw - 0.02, EAVE + 0.001, hd + 0.012]], { gap: k.d === 2 ? 0.062 : 0.09, r: 0.0088 }); // prettier-ignore
  cap(k, [-w * 0.12, RIDGE + 0.003, -0.012], w * 0.33, 0.042, 0.02, { seed });
  cap(k, [w * 0.3, RIDGE + 0.003, 0.004], w * 0.13, 0.034, 0.015, { seed: seed + 3 });
}
/** What stands on its front eave. */
const over = (k, d, o) =>
  sign(k, {
    at: [0, EAVE + 0.052, d / 2 + 0.07],
    rot: [-0.14, 0, 0],
    h: 0.074,
    lit: [0, 0.075, 0.048][k.d],
    bulbR: 0.0072,
    frame: k.d ? 'canvas' : null,
    ...o,
  });

// ---- the prizes ---------------------------------------------------------------------------------------------------------------
export const PRIZE = { w: 0.58, d: 0.36, shelf: 0.292, r: 0.07, at: [0.045, 0.292 + 0.0855, -0.088] };
const scenes = {
  tower(k) {
    k.cyl(0.11, 0.075, 0.95, { at: [0, 0.0, 0], seg: 10, kind: 'lacquer', color: 'concrete', snow: 0 });
    k.lathe([[0.08, 0.36], [0.27, 0.46], [0.29, 0.56], [0.16, 0.63], [0.02, 0.86]], { seg: 14, kind: 'lacquer', color: 'signal', snow: 0 }); // prettier-ignore
  },
  tree(k) {
    for (const [x, z, s] of [[-0.24, 0.1, 1], [0.28, -0.1, 0.8], [0.1, 0.32, 0.55]]) // prettier-ignore
      for (const i of [0, 1, 2]) k.cyl((0.3 - i * 0.075) * s, 0.02, 0.36 * s, { at: [x, -0.32 + (i * 0.24 + 0.18) * s, z], seg: 9, kind: 'lacquer', color: 'pineLight', snow: 0.5, open: true }); // prettier-ignore
  },
  hat(k) {
    k.cyl(0.52, 0.5, 0.05, { at: [0, -0.34, 0], scale: [1, 1, 0.8], seg: 18, kind: 'cloth', color: 'felt', snow: 0 });
    k.ball(0.31, { at: [0, -0.18, 0], scale: [0.82, 0.95, 1], sub: 2, kind: 'cloth', color: 'felt', snow: 0 });
    k.cyl(0.275, 0.272, 0.07, { at: [0, -0.275, 0], scale: [0.95, 1, 1.12], seg: 16, kind: 'cloth', color: 'signal', snow: 0 });
  },
  peaks(k) {
    for (const [x, z, h, r] of [
      [-0.2, -0.05, 0.9, 0.42],
      [0.25, -0.12, 0.66, 0.38],
      [0.05, 0.25, 0.42, 0.3],
    ])
      // prettier-ignore
      k.cyl(r, 0, h, { at: [x, -0.42 + h / 2, z], seg: 5, kind: 'lacquer', color: 'limestone', snow: 0.8, flat: true, open: true });
  },
};
/** The small globes beside the one in the middle: [x, z, radius, scene]. Their glass is put over them in setup(). */
export const SMALL = [
  [-0.215, -0.095, 0.037, 'tree'],
  [-0.105, -0.095, 0.04, 'hat'],
  [0.185, -0.095, 0.04, 'tower'],
  [0.252, -0.07, 0.03, 'peaks'],
];
export function prizes(k, ctx) {
  const { w, d, shelf } = PRIZE,
    ink = ctx.ink.region('midway:prizes', 256, 56, written('PRIZES'));
  booth(k, { w, d, colors: ['canvas', 'turquoise'], back: ['canvas', mixColor('turquoise', 'canvas', 0.35)], n: 8, seed: 5 });
  over(k, d, { w: 0.34, ink, color: 'felt' });
  if (!k.d) return;
  // two shelves along the back: plush below, globes above
  for (const [y, z, t] of [
    [shelf - 0.008, -0.092, 0.115],
    [0.146, -0.075, 0.135],
  ])
    // prettier-ignore
    block(k, w - 0.035, 0.013, t, { at: [0, y, z], kind: 'wood', color: 'board', bevel: 0.0025, snow: 0, grain: 'x', glow: 0.02 });
  if (k.d === 2) for (const x of [-0.2, 0.2]) block(k, 0.012, shelf - 0.15, 0.09, { at: [x, (shelf + 0.14) / 2, -0.11], kind: 'wood', color: 'board', snow: 0 }); // prettier-ignore
  SMALL.forEach(([x, z, r, scene], i) => snowGlobe(k, [x, shelf, z], r, { foot: ['oxblood', 'walnut', 'pine', 'denim'][i], scene: k.d === 2 ? scenes[scene] : null })); // prettier-ignore
  const toys = [
    [-0.235, 'cedarwood', 'signal', 0.105],
    [-0.13, 'felt', 'turquoise', 0.115],
    [-0.02, 'amber', 'denim', 0.1],
    [0.09, PINK, 'canvas', 0.112],
    [0.2, 'inkSoft', 'amber', 0.108],
  ];
  toys.forEach(([x, color, bow, s], i) => bear(k, [x, 0.152, -0.08], (0.05 - x) * 0.6, s, { color, bow, belly: i === 1 ? 'canvasDark' : 'rawhide' })); // prettier-ignore
  // the big one that nobody has ever won sits on the counter, two small ones hang from the beam
  bear(k, [0.222, COUNTER + 0.012, d / 2 - 0.04], -0.25, 0.165, { color: 'cedarwood', bow: 'wine' });
  const card = ctx.ink.region('midway:price', 96, 64, (c, s) => {
    written('3 RINGS', { color: 'ink', family: READ, weight: 700, h: 0.5 })(c, s);
    written('1 TOONIE', { color: 'crimson', family: READ, weight: 700, y: 0.48, h: 0.5 })(c, s);
  });
  if (k.d < 2) return;
  for (const [x, c, b] of [
    [-0.268, 'sage', 'amber'],
    [0.268, 'sky', 'crimson'],
  ]) {
    k.cyl(0.0011, 0.0011, 0.05, { at: [x, 0.432, d / 2 + 0.018], seg: 5, kind: 'cloth', color: 'ink', snow: 0 });
    bear(k, [x, 0.335, d / 2 + 0.018], x * -0.8, 0.082, { color: c, bow: b });
  }
  // an enamel bowl of marbles, one for every ring that misses
  const [mx, my, mz] = [-0.1, COUNTER + 0.012, d / 2 - 0.02],
    g = rng('marbles');
  k.lathe([[0.001, 0], [0.017, 0.0008], [0.0265, 0.013], [0.0285, 0.021], [0.0265, 0.0205], [0.024, 0.0135], [0.001, 0.0125]], { at: [mx, my, mz], seg: 22, kind: 'lacquer', color: 'felt', rough: 0.2, snow: 0 }); // prettier-ignore
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4,
      q = i < 16 ? 0.0225 * sqrt((i + 0.4) / 16) : 0.009;
    k.ball(0.0047, { at: [mx + sin(a) * q, my + (i < 16 ? 0.0185 : 0.0252) + g() * 0.0015, mz + cos(a) * q], sub: 1, kind: 'lacquer', color: g.pick(['signal', 'turquoise', 'amber', 'riverBlue', 'felt', 'pineLight']), rough: 0.04, snow: 0 }); // prettier-ignore
  }
  slip(k, card, [0.085, COUNTER - 0.008, d / 2 + 0.028], [0, 0, 0.05], 0.075, 0.05);
}

// ---- mini donuts ----------------------------------------------------------------------------------------------------------------
export const DONUTS = { w: 0.5, d: 0.34, trough: { x: -0.115, z: 0.125, w: 0.2, d: 0.072, y: COUNTER + 0.036 } };
export function donuts(k, ctx) {
  const { w, d, trough: t } = DONUTS,
    ink = ctx.ink.region('midway:donuts', 256, 56, written('MINI DONUTS', { color: 'wine' })),
    front = d / 2 - 0.02;
  booth(k, { w, d, colors: ['canvas', PINK], n: 7, skirt: PINK, seed: 9 });
  over(k, d, { w: 0.36, ink, color: 'felt' });
  // the sign one sees from anywhere
  if (k.d) for (const x of [-0.03, 0.03]) bar(k, [x, RIDGE - 0.01, 0], [x * 1.4, RIDGE + 0.05, 0], 0.007, { ...PAINT, color: 'canvas' });
  bigDonut(k, [0, RIDGE + 0.135, 0], [0, 0, 0], 0.125, { icing: mixColor('wine', 'canvas', 0.12) });
  if (!k.d) return;
  // the fryer: a trough of hot oil that runs past the glass, a chute, and a tray of sugar at its end
  block(k, t.w + 0.02, 0.038, t.d + 0.02, {
    at: [t.x, COUNTER + 0.031, t.z],
    kind: 'metal',
    color: 'silver',
    snow: 0,
    bevel: 0.004,
    rough: 0.28,
  });
  k.quad(t.w, t.d, {
    at: [t.x, t.y + 0.0146, t.z],
    rot: [-PI / 2, 0, 0],
    kind: 'lacquer',
    color: mixColor('amber', 'cedarwood', 0.4),
    rough: 0.05,
    snow: 0,
  });
  block(k, 0.1, 0.012, 0.085, { at: [t.x + 0.165, COUNTER + 0.019, t.z], kind: 'metal', color: 'silver', snow: 0, bevel: 0.002 });
  block(k, 0.09, 0.006, 0.075, { at: [t.x + 0.165, COUNTER + 0.026, t.z], kind: 'wool', color: 'felt', snow: 0, bevel: 0.002 });
  if (k.d === 2) {
    for (const z of [-1, 1]) block(k, t.w + 0.02, 0.008, 0.006, { at: [t.x, t.y + 0.0175, t.z + z * (t.d / 2 + 0.006)], kind: 'metal', color: 'silver', snow: 0, bevel: 0.002 }); // prettier-ignore
    k.quad(0.035, t.d * 0.8, {
      at: [t.x + t.w / 2 + 0.012, t.y + 0.006, t.z],
      rot: [-PI / 2, 0.5, 0],
      two: true,
      kind: 'metal',
      color: 'silver',
      snow: 0,
    });
    // the hopper that drops them
    k.lathe([[0.007, 0.1], [0.007, 0.118], [0.026, 0.15], [0.027, 0.19], [0.024, 0.19], [0.023, 0.152]], { at: [t.x - 0.072, COUNTER, t.z], seg: 18, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
    bar(k, [t.x - 0.072, COUNTER + 0.17, t.z - 0.025], [t.x - 0.072, COUNTER + 0.05, t.z - 0.047], 0.0055, {
      kind: 'metal',
      color: 'steel',
      snow: 0,
    });
    k.cyl(0.0125, 0.0125, 0.036, { at: [0.12, COUNTER + 0.03, front - 0.055], seg: 14, kind: 'metal', color: 'silver', snow: 0 }); // the sugar shaker
    k.ball(0.0125, { at: [0.12, COUNTER + 0.048, front - 0.055], scale: [1, 0.55, 1], sub: 2, kind: 'metal', color: 'brass', snow: 0 });
    const g = rng('sugared');
    for (let i = 0; i < 7; i++) donut(k, [t.x + 0.165 + g.range(-0.032, 0.032), COUNTER + 0.034 + (i > 5 ? 0.009 : 0), t.z + g.range(-0.026, 0.026)], [g.range(-0.3, 0.3), g() * 3, g.range(-0.3, 0.3)], 0.0145, { sugar: true }); // prettier-ignore
  }
  for (const [x, z, a] of [[0.155, front - 0.01, 0.2], [0.21, front - 0.016, -0.3], [0.185, front - 0.055, 0.5]]) if (k.d === 2 || x < 0.2) paperBag(k, [x, COUNTER + 0.012, z], a, 0.052); // prettier-ignore
  // the bill of fare hangs on the wall
  const menu = ctx.ink.region('midway:menu', 128, 160, (c, s) => {
    const row = (text, y, h, color = 'canvas', family = READ) =>
      written(text, { color, family, weight: family === READ ? 600 : 400, y, h, fill: 0.86 })(c, s);
    row('HOT', 0.03, 0.22, 'amber', SHOW);
    row('a dozen', 0.27, 0.13);
    row('two dozen', 0.41, 0.13);
    row('one more dozen', 0.55, 0.12);
    row('cinnamon sugar', 0.74, 0.1, 'amber');
    row('on everything', 0.84, 0.1, 'amber');
  });
  block(k, 0.13, 0.16, 0.006, {
    at: [0.15, 0.345, -d / 2 + 0.012],
    kind: 'paint',
    color: 'pine',
    ink: menu,
    snow: 0,
    glow: 0.04,
    bevel: 0.001,
  });
  sack(k, [w / 2 + 0.06, 0, -0.08], [0, 0.7, 0], 0.085, { color: 'canvas' });
  if (k.d === 2) crate(k, [w / 2 + 0.07, 0, 0.05], [0, 0.2, 0], 0.1, 0.075, 0.08, { open: true, seed: 6 });
}

// ---- the ring toss ----------------------------------------------------------------------------------------------------------------
export const TOSS = { r: 0.235, rim: 0.15, eave: 0.47 };
/** Where the bottles stand: [x, y, z, height, colour]. */
export const BOTTLES = [
  [0.05, 0.176, 0.0, 0.074, 'pineLight'],
  [-0.03, 0.176, 0.043, 0.074, 'riverBlue'],
  [-0.03, 0.176, -0.043, 0.074, 'cedarwood'],
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * TAU + 0.2;
    return [sin(a) * 0.112, 0.132, cos(a) * 0.112, 0.07, ['turquoise', 'cedarwood', 'pineLight', 'sky'][i % 4]];
  }),
];
export const RINGS = ['signal', 'amber', 'turquoise'];
export const tossRing = (k, i) =>
  hoop(k, 0.0195, 0.0032, {
    around: [6, 10, 22],
    sides: [3, 3, 6],
    rot: [PI / 2, 0, 0],
    kind: 'lacquer',
    color: RINGS[i % 3],
    rough: 0.3,
    snow: 0,
  });
export function toss(k, ctx) {
  const { r, rim, eave } = TOSS,
    colors = ['canvas', 'amber'],
    { d } = k,
    ink = ctx.ink.region('midway:toss', 192, 44, written('RING TOSS'));
  if (!d) {
    k.cyl(r, r, rim, { at: [0, rim / 2, 0], seg: 32, ...PAINT, color: 'amber' });
    bar(k, [0, rim, 0], [0, eave + 0.05, 0], 0.012, { ...PAINT, color: 'canvas' });
    bigTop(k, { at: [0, eave, 0], r: r + 0.06, high: 0.16, n: 8, colors, sag: 0.4, valance: 0, aux: 0.1, plain: true });
    return;
  }
  // a round counter with a striped skirt
  const n = 18;
  for (let i = 0; i < n; i++)
    k.sheet(
      (u, v) => {
        const a = ((i + u) / n) * TAU,
          q = r + 0.004 * sin(u * PI) * (1 - v);
        return [sin(a) * q, -0.03 + v * (rim + 0.03), cos(a) * q];
      },
      d === 2 ? 4 : 1,
      1,
      { exact: true, kind: 'cloth', color: colors[i % 2], snow: 0 },
    );
  k.lathe([[r - 0.045, rim - 0.012], [r + 0.012, rim - 0.012], [r + 0.012, rim + 0.004], [r - 0.045, rim + 0.004], [r - 0.045, rim - 0.012]], { seg: 40, kind: 'wood', color: 'board', snow: 0.2 }); // prettier-ignore
  // a stand in two steps with the bottles on it, straw between them
  k.cyl(0.16, 0.16, 0.13, { at: [0, 0.065, 0], seg: 24, kind: 'cloth', color: 'crimson', snow: 0 });
  k.cyl(0.082, 0.082, 0.176, { at: [0, 0.088, 0], seg: 18, kind: 'cloth', color: 'crimson', snow: 0 });
  BOTTLES.forEach(([x, y, z, s, color], i) => {
    bottle(k, [x, y, z], s, color);
    if (d === 2 && (i === 1 || i === 6)) k.at([x + 0.002, y + s * 0.62, z], [0.16, 0, 0.1], () => tossRing(k, i)); // somebody was lucky before
  });
  if (d === 2) for (const [x, z, i] of [[0.19, 0.06, 0], [0.2, 0.02, 1], [-0.12, 0.168, 2]]) k.at([x, rim + 0.008, z], null, () => tossRing(k, i)); // prettier-ignore
  // the mast, six posts, the top
  bar(k, [0, 0.17, 0], [0, eave + 0.2, 0], 0.0095, { ...PAINT, color: 'canvas' });
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU;
    bar(k, [sin(a) * r, -0.04, cos(a) * r], [sin(a) * (r + 0.02), eave + 0.004, cos(a) * (r + 0.02)], 0.0072, {
      sides: [3, 4, 8],
      ...PAINT,
      color: 'canvas',
      snow: 0.2,
    });
    bulb(k, [sin(a) * (r + 0.03), eave - 0.012, cos(a) * (r + 0.03)], 0.0092);
    const b = (i / 6) * TAU;
    bulb(k, [sin(b) * (r + 0.036), eave - 0.012, cos(b) * (r + 0.036)], 0.0092, 'amber');
  }
  bigTop(k, { at: [0, eave, 0], r: r + 0.062, high: 0.165, n: 12, colors, sag: 0.42, valance: 0.046, aux: 0.1, plain: d < 2 });
  k.ball(0.016, { at: [0, eave + 0.2, 0], sub: 1, kind: 'metal', color: 'goldLeaf' });
  pennant(k, [0, eave + 0.185, 0], { long: 0.11, h: 0.045, color: 'crimson' });
  sign(k, { at: [0, eave - 0.032, r + 0.078], rot: [-0.1, 0, 0], w: 0.21, h: 0.05, ink, color: 'felt', frame: 'crimson' });
}

// ---- the high striker ---------------------------------------------------------------------------------------------------------------
/** The tower: foot and head of the slot, where the bell hangs, the pad one hits. */
export const STRIKER = { low: 0.115, high: 1.035, bell: 1.105, z: -0.05, pad: [0, 0.072, 0.17] };
/** Twelve marks. The words belong to the marks 2, 5, 8 and 11. */
const WORDS = ['GREENHORN', 'COWPOKE', 'TOP HAND', 'YAHOO!'];
export const markOf = (n) => STRIKER.low + ((STRIKER.high - STRIKER.low) * n) / 12;
export const puck = (k) => {
  block(k, 0.03, 0.026, 0.022, { kind: 'lacquer', color: 'signal', rough: 0.25, snow: 0, bevel: 0.006 });
  if (k.d === 2) block(k, 0.031, 0.005, 0.023, { kind: 'metal', color: 'brass', snow: 0, bevel: 0.002 });
};
/** Hangs from its shackle. */
export const bell = (k) => {
  k.lathe([[0.033, -0.066], [0.031, -0.06], [0.0245, -0.045], [0.021, -0.02], [0.013, -0.006], [0.001, -0.002]], { seg: 22, kind: 'metal', color: 'brass', rough: 0.2, snow: 0.2, crease: 0.9 }); // prettier-ignore
  k.lathe([[0.001, -0.012], [0.019, -0.022], [0.0225, -0.045], [0.033, -0.066]].reverse(), { seg: 22, kind: 'metal', color: 'bronze', snow: 0 }); // prettier-ignore
  if (k.d) k.ball(0.0085, { at: [0, -0.066, 0], sub: 1, kind: 'metal', color: 'iron', snow: 0 });
};
export function striker(k, ctx) {
  const { low, high, z, pad } = STRIKER,
    { d } = k,
    W = 0.112,
    top = high + 0.02;
  const board = ctx.ink.region('midway:striker', 64, 512, (c, { w, h }) => {
    // the higher, the warmer
    const bands = ['denim', 'riverBlue', 'turquoise', 'pineLight', 'amber', 'ember'];
    const y = (n) => h - (h * n) / 12;
    for (let n = 0; n < 12; n++) {
      c.fillStyle = css(bands[Math.floor(n / 2)]);
      c.globalAlpha = n % 2 ? 0.92 : 0.72;
      c.fillRect(0, y(n + 1), w, h / 12 + 1);
    }
    c.globalAlpha = 1;
    c.fillStyle = css('felt');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${w * 0.27}px ${READ}`;
    for (let n = 1; n <= 12; n++) {
      c.fillRect(0, y(n) - 1, w, n % 3 ? 1.6 : 3);
      c.fillText(String(n), w * 0.17, y(n) + h * 0.026);
      c.fillText(String(n), w * 0.83, y(n) + h * 0.026);
    }
    c.fillStyle = css('ink');
    c.fillRect(w * 0.42, 0, w * 0.16, h);
  });
  const words = ctx.ink.region('midway:words', 160, 112, (c, s) =>
    WORDS.forEach((t, i) => written(t, { color: i === 3 ? 'crimson' : 'ink', y: i / 4, h: 0.25, fill: 0.86 })(c, s)),
  );
  if (!d) {
    block(k, 0.24, 0.07, 0.36, { at: [0, 0.03, 0.04], ...PAINT, color: 'crimson' });
    block(k, W + 0.03, top - 0.05, 0.03, { at: [0, (top + 0.05) / 2, z], ...PAINT, color: 'canvas', ink: board });
    bead(k, [0, 1.12, z + 0.02], 0.05, { kind: 'metal', color: 'goldLeaf' });
    bead(k, [0, 1.2, z], 0.05, { color: 'amber' });
    return;
  }
  // a foot of planks, and the pad on its lever
  block(k, 0.26, 0.05, 0.4, { at: [0, 0.022, 0.05], ...PAINT, color: 'crimson', bevel: 0.006, snow: 0.3 });
  planks(k, { at: [0, 0.052, 0.05], rot: [-PI / 2, 0, 0], w: 0.25, h: 0.39, n: 5, t: 0.01, along: 'x', seed: 3 });
  k.cyl(0.036, 0.033, 0.02, {
    at: [pad[0], pad[1] - 0.006, pad[2]],
    seg: 18,
    kind: 'leather',
    color: 'leatherDark',
    bevel: 0.004,
    snow: 0,
  });
  k.cyl(0.024, 0.024, 0.004, { at: [pad[0], pad[1] + 0.005, pad[2]], seg: 16, kind: 'metal', color: 'steel', snow: 0 });
  block(k, 0.03, 0.012, 0.17, { at: [0, 0.062, 0.07], kind: 'metal', color: 'iron', snow: 0, bevel: 0.002 });
  // the board with its slot, in a frame, with bulbs up both sides
  block(k, W, high - low + 0.03, 0.02, {
    at: [0, (high + low) / 2, z],
    ...PAINT,
    color: 'canvas',
    ink: board,
    snow: 0,
    bevel: 0,
    glow: 0.05,
  });
  for (const s of [-1, 1]) {
    block(k, 0.018, top - 0.04, 0.036, { at: [s * (W / 2 + 0.009), (top + 0.04) / 2, z], ...PAINT, color: 'crimson', bevel: 0.004 });
    bulbs(k, [[s * (W / 2 + 0.009), 0.16, z + 0.024], [s * (W / 2 + 0.009), top - 0.03, z + 0.024]], { gap: d === 2 ? 0.088 : 0.12, r: 0.0088, colors: ['lantern', 'amber'] }); // prettier-ignore
    if (d === 2) block(k, 0.004, high - low + 0.03, 0.007, { at: [s * 0.0125, (high + low) / 2, z + 0.013], kind: 'metal', color: 'brass', snow: 0, bevel: 0 }); // prettier-ignore
    // stays
    bar(k, [s * 0.05, 0.62, z - 0.015], [s * 0.13, 0.03, z - 0.09], 0.0065, { sides: [3, 3, 6], ...PAINT, color: 'canvas' });
  }
  block(k, W + 0.05, 0.022, 0.045, { at: [0, top, z], ...PAINT, color: 'crimson', bevel: 0.005 });
  block(k, W + 0.05, 0.05, 0.045, { at: [0, 0.085, z], ...PAINT, color: 'crimson', bevel: 0.005 });
  // words on little boards that point at their mark
  WORDS.forEach((_, i) => {
    const s = i % 2 ? 1 : -1,
      w = 0.115;
    k.at([s * (W / 2 + 0.018 + w / 2), markOf(2 + i * 3), z + 0.004], [0, 0, s * 0.05], () => {
      block(k, w, 0.031, 0.008, {
        ...PAINT,
        color: i === 3 ? 'amber' : 'felt',
        ink: part(words, 0, i / 4, 1, 1 / 4),
        snow: 0.5,
        bevel: 0.002,
      });
      if (d === 2) k.ball(0.004, { at: [-s * w * 0.43, 0, 0.005], sub: 0, kind: 'metal', color: 'brass', snow: 0 });
    });
  });
  // a gallows for the bell, and over it a star that one sees from the river
  for (const s of [-1, 1]) bar(k, [s * 0.045, top, z], [s * 0.045, STRIKER.bell + 0.03, z], 0.0065, { kind: 'metal', color: 'brass' });
  bar(k, [-0.055, STRIKER.bell + 0.03, z], [0.055, STRIKER.bell + 0.03, z], 0.0068, { kind: 'metal', color: 'brass', sides: [3, 4, 8] });
  bar(k, [0, STRIKER.bell + 0.03, z], [0, STRIKER.bell + 0.085, z], 0.006, { kind: 'metal', color: 'brass' });
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * TAU + PI / 2,
      q = i % 2 ? 0.034 : 0.078;
    return [cos(a) * q, sin(a) * q];
  });
  k.extrude(star, 0.016, { at: [0, STRIKER.bell + 0.145, z], kind: 'metal', color: 'goldLeaf', rough: 0.28, bevel: 0.004, snow: 0.3 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + PI / 2;
    bulb(k, [cos(a) * 0.082, STRIKER.bell + 0.145 + sin(a) * 0.082, z], 0.0105, 'amber');
  }
}
/** The mallet, in the right hand of the man who runs it. For `carry` (people/people.js): built at rest, its head on the ground. */
export const mallet = (k, b) => {
  k.cyl(0.0052, 0.0062, 0.17, { at: [-0.0695, 0.1, 0.004], seg: 10, kind: 'wood', color: 'board', snow: 0, bone: b });
  k.cyl(0.0255, 0.0255, 0.062, {
    at: [-0.0695, 0.026, 0.004],
    rot: [PI / 2, 0, 0],
    seg: 18,
    kind: 'wood',
    color: 'cedarwood',
    snow: 0,
    bevel: 0.003,
    bone: b,
  });
  if (k.d) for (const z of [-0.022, 0.022]) k.cyl(0.0268, 0.0268, 0.006, { at: [-0.0695, 0.026, 0.004 + z], rot: [PI / 2, 0, 0], seg: 18, open: true, kind: 'metal', color: 'iron', snow: 0, bone: b }); // prettier-ignore
};

// ---- the court ---------------------------------------------------------------------------------------------------------------------
/** What lies about between the booths, and the lights over it. */
export function court(k, ctx, ground) {
  const at = (s, p) => from(s, p, ground),
    { d } = k,
    s = SPOTS;
  const peak = at(s.carousel, [0, 0.93, 0]),
    tower = at(s.striker, [0, STRIKER.bell + 0.07, STRIKER.z]),
    left = at(s.prize, [-PRIZE.w / 2 - 0.05, RIDGE + 0.01, 0]),
    right = at(s.prize, [PRIZE.w / 2 + 0.05, RIDGE + 0.01, 0]),
    dough = at(s.donuts, [-DONUTS.w / 2 - 0.05, RIDGE + 0.01, 0]),
    mast = at(s.toss, [0, TOSS.eave + 0.19, 0]);
  const colors = ['lantern', 'lantern', 'amber'];
  lights(k, tower, peak, { n: 9, sag: 0.12, r: 0.0135, colors });
  lights(k, peak, left, { n: 7, sag: 0.09, r: 0.0135, colors });
  lights(k, mast, dough, { n: 9, sag: 0.09, r: 0.0135, colors });
  lights(k, tower, mast, { n: 13, sag: 0.16, r: 0.0135, colors });
  if (!d) return;
  bunting(k, right, dough, { n: 7, sag: 0.05, size: 0.05 });
  // snow at the feet
  for (const [q, x, z, rx, rz, t] of [
    [s.prize, -0.3, -0.05, 0.1, 0.2, 0.05],
    [s.prize, 0.32, -0.1, 0.12, 0.16, 0.06],
    [s.donuts, -0.26, -0.08, 0.1, 0.18, 0.045],
    [s.donuts, 0.05, -0.2, 0.26, 0.09, 0.06],
    [s.striker, 0.0, -0.17, 0.2, 0.1, 0.055],
    [s.toss, -0.2, -0.17, 0.12, 0.08, 0.03],
  ]) {
    const p = at(q, [x, 0, z]);
    heap(k, p[0], p[2], rx, rz, t, ground, { turn: q.h, hollow: 0.2 });
  }
  // somewhere to sit, something to lean on, a barrel for the paper bags
  const place = (q, x, z, fn, turn = 0) => {
    const p = at(q, [x, 0, z]);
    k.at([p[0], ground(p[0], p[2]), p[2]], [0, q.h + turn, 0], fn);
  };
  place(s.carousel, 0.62, 0.32, () => bale(k, [0, 0, 0], [0, 0, 0], 0.22, 0.1, 0.12, 4), -0.5);
  place(s.prize, -0.42, 0.2, () => barrel(k, [0, 0, 0], 0.05, 0.13, { color: 'cedarwood', lid: false, seed: 2 }));
  if (d === 2) {
    place(s.prize, -0.42, 0.2, () => paperBag(k, [0.01, 0.105, 0], 0.5, 0.05, { donuts: 0 }));
    place(s.striker, 0.2, -0.1, () => crate(k, [0, 0, 0], [0, 0.3, 0], 0.12, 0.09, 0.09, { seed: 8 }));
    for (const [q, x, z] of [[s.donuts, 0.16, 0.42], [s.toss, 0.31, 0.2], [s.prize, 0.1, 0.42]]) place(q, x, z, () => block(k, 0.03, 0.0012, 0.013, { at: [0, 0.004, 0], kind: 'paper', color: 'amber', snow: 0 }), x * 40); // prettier-ignore
  }
  if (d) for (const q of [s.prize, s.donuts]) { const w = q === s.prize ? PRIZE : DONUTS; k.at([q.x, ground(q.x, q.z), q.z], [0, q.h, 0], () => icicles(k, [-w.w / 2, EAVE - 0.012, -w.d / 2 - 0.03], [w.w / 2, EAVE - 0.012, -w.d / 2 - 0.03], 13, 0.045, w.w * 10)); } // prettier-ignore
}
