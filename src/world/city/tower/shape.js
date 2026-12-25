// The Calgary Tower in clay: a slender shaft, a red crown that opens like a trumpet, a restaurant that turns, a deck to look out from, a cauldron and a mast.
// All heights from the ground. The people up there are drawn at UP of life, or no storey would hold them.
import { mixColor } from '../../../core/kit.js';
import { SHOW } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { TAU, clamp } from '../../../core/random.js';
import { person } from '../../people/people.js';

const { sin, cos, PI } = Math;
export const UP = 0.5;
/** Storeys of the crown, and the top of things. */
export const Y = { neck: 3.42, dine: 3.88, dineTop: 4.1, deck: 4.17, deckTop: 4.46, roof: 4.64, bowl: 4.8, tip: 5.08 };
/** The bay with the floor of glass hangs out over the tracks, toward the Dome: half its width, and how far out it reaches. */
export const BAY = { half: 0.17, from: 0.47, to: 0.8 };
const RED = mixColor('signal', 'crimson', 0.45),
  WHITE = 'canvas';

const SHAFT = [
  [0.2387, 0],
  [0.214, 0.08],
  [0.193, 0.42],
  [0.171, 1.5],
  [0.157, 2.6],
  [0.153, Y.neck],
];
/** Radius of the shaft at a height. */
export function shaftAt(y) {
  let i = 0;
  while (i < SHAFT.length - 2 && y > SHAFT[i + 1][1]) i++;
  const [r0, y0] = SHAFT[i],
    [r1, y1] = SHAFT[i + 1];
  return r0 + (r1 - r0) * clamp((y - y0) / (y1 - y0));
}
const FLARE = [
  [0.158, Y.neck],
  [0.166, 3.49],
  [0.196, 3.57],
  [0.262, 3.66],
  [0.36, 3.745],
  [0.452, 3.808],
  [0.482, 3.822],
];
const ring = (r, y, n = 40) => Array.from({ length: n }, (_, i) => [sin((i / n) * TAU) * r, y, cos((i / n) * TAU) * r]);
/** A wall that goes round, seen from outside. */
const round = (k, r, y0, y1, n, o) =>
  k.sheet((u, v) => [sin(u * TAU) * r, y0 + (y1 - y0) * v, cos(u * TAU) * r], n, 1, { exact: true, snow: 0, ...o });

/** Somebody small behind a window: the middle detail is plenty. */
export function small(k, o) {
  const d = k.d;
  k.d = Math.min(d, 1);
  person(k, o);
  k.d = d;
}

function shaft(k) {
  const { d } = k;
  k.lathe(SHAFT, { seg: 40, crease: 3, kind: 'concrete', color: 'concrete', aux: 0.25, phase: 0.3 });
  // the stairs wind up behind a slit of glass, and the lift beside them
  k.sheet(
    (u, v) => {
      const y = 0.42 + (Y.neck - 0.5) * v,
        r = shaftAt(y) + 0.003,
        a = ((u - 0.5) * 0.05) / r;
      return [sin(a) * r, y, cos(a) * r];
    },
    1,
    d ? 6 : 3,
    { exact: true, kind: 'tower', color: 'slate', aux: 0.1, snow: 0, phase: 0 },
  );
  if (!d) return;
  for (const s of [-1, 1])
    k.tube(
      [0.42, 1.5, 2.6, Y.neck - 0.08].map((y) => [s * 0.031, y, shaftAt(y) * 0.985 + 0.003]),
      0.0045,
      { straight: true, seg: 6, kind: 'paint', color: 'concreteDark', snow: 0 },
    );
  // the seams of the forms it was cast in
  if (d === 2)
    for (let y = 0.7; y < 3.3; y += 0.36) {
      const r = shaftAt(y) + 0.0012;
      k.lathe([[r, y - 0.004], [r + 0.0014, y], [r, y + 0.004]], { seg: 40, kind: 'concrete', color: mixColor('concrete', 'concreteDark', 0.45), aux: 1, snow: 0.3 }); // prettier-ignore
    }
}

function flare(k) {
  const { d } = k;
  k.lathe(d ? FLARE : FLARE.filter((_, i) => i !== 1 && i !== 5), { seg: d ? 48 : 50, crease: 3, kind: 'lacquer', color: RED, snow: 0 });
  // a white collar at the neck
  k.lathe([[0.154, 3.385], [0.176, 3.39], [0.18, 3.41], [0.176, 3.43], [0.158, 3.435]].filter((_, i) => d || i % 2 === 0), { seg: 40, kind: 'lacquer', color: WHITE, snow: 0.6 }); // prettier-ignore
  if (!d) return;
  // white ribs carry the flare
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    k.tube(
      FLARE.map(([r, y]) => [sin(a) * (r + 0.003), y - 0.003, cos(a) * (r + 0.003)]),
      (t) => 0.006 + 0.006 * t,
      { straight: true, seg: d === 2 ? 8 : 6, kind: 'lacquer', color: WHITE, snow: 0 },
    );
  }
}

/** One red ledge between white edges: [y of its underside, y of its top, how far out]. */
function ledge(k, y0, y1, r, color, o = {}) {
  const whole = [
    [r - 0.05, y0],
    [r - 0.008, y0 + 0.002],
    [r, (y0 + y1) / 2],
    [r - 0.008, y1 - 0.002],
    [r - 0.05, y1],
  ];
  k.lathe(k.d ? whole : [[r - 0.03, y0], [r, y0 + 0.004], [r, y1 - 0.004], [r - 0.05, y1]], { seg: 52, crease: 0.9, kind: 'lacquer', color, ...o }); // prettier-ignore
}

/** The restaurant: a ring of tables behind the panes. It turns, so it is built about its own middle and used by the moving part as well. */
export function dining(k) {
  const { d } = k,
    y0 = Y.dine,
    y1 = Y.dineTop,
    n = 38,
    R = (0.08 * n) / TAU;
  if (d < 2) {
    // panes 0.08 wide, two rows of them
    round(k, R, y0, y1, d ? 38 : 16, { kind: 'tower', color: 'glass', gs: 0.625, aux: 0, phase: 0 });
    return;
  }
  round(k, 0.335, y0, y1, 40, { kind: 'window', color: 'window' });
  k.lathe([[0.335, y0 + 0.002], [R, y0 + 0.002]].reverse(), { seg: 48, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
  k.lathe([[0.335, y1 - 0.002], [R, y1 - 0.002]], { seg: 48, kind: 'paint', color: 'canvasDark', snow: 0 }); // prettier-ignore
  const r = k.rng;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    k.box(0.0055, y1 - y0, 0.009, { at: [sin(a) * R, (y0 + y1) / 2, cos(a) * R], rot: [0, a, 0], kind: 'lacquer', color: WHITE, snow: 0 });
  }
  k.tube(ring(R, y0 + 0.05, 48), 0.003, { closed: true, steps: 48, seg: 5, kind: 'metal', color: 'brass', snow: 0 });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU,
      m = 0.415;
    k.at([sin(a) * m, y0, cos(a) * m], [0, a, 0], () => {
      k.cyl(0.004, 0.004, 0.042, { base: true, seg: 6, kind: 'metal', color: 'brass', snow: 0 });
      k.cyl(0.026, 0.026, 0.004, { at: [0, 0.044, 0], seg: 14, kind: 'cloth', color: 'felt', snow: 0 });
      k.ball(0.0045, { at: [0, 0.0535, 0], sub: 1, kind: 'flame', color: 'amber' });
      for (const s of [-1, 1]) {
        k.cyl(0.004, 0.0035, 0.012, { at: [s * 0.013, 0.052, 0.008], seg: 6, kind: 'skin', color: s > 0 ? 'wine' : 'amber', snow: 0 });
        if (r() < 0.12) continue; // a table for one
        k.cyl(0.012, 0.012, 0.03, { at: [s * 0.05, 0, 0], base: true, seg: 8, kind: 'leather', color: 'oxblood', snow: 0 });
        small(k, {
          at: [s * 0.05, -0.022, 0],
          h: -s * (PI / 2) + r.range(-0.2, 0.2),
          scale: 0.46,
          seed: 700 + i * 2 + (s > 0 ? 1 : 0),
          as: i % 4 === 1 ? 'western' : 'plain',
          hat: i % 4 === 1 ? 'cowboy' : '',
          move: 'sit',
          t: r() * 9,
          o: { h: 0.115 },
        });
      }
    });
  }
}

function deck(k) {
  const { d } = k,
    y0 = Y.deck,
    y1 = Y.deckTop,
    R = 0.505;
  if (d < 2) {
    if (d) {
      // from here on the bay with the glass floor leaves a gap in the ring
      const g = BAY.half / R;
      k.sheet((u, v) => { const a = g + u * (TAU - 2 * g); return [sin(a) * R, y0 + (y1 - y0) * v, cos(a) * R]; }, 38, 1, { exact: true, kind: 'tower', color: 'glass', gs: 0.55, aux: 0, snow: 0, phase: 0 }); // prettier-ignore
    } else round(k, R, y0, y1, 16, { kind: 'tower', color: 'glass', gs: 0.55, aux: 0, phase: 0 });
  } else {
    // the core with the doors of the lifts
    round(k, 0.2, y0, y1, 24, { kind: 'window', color: 'window' });
    for (const a of [0.5, 2.6, 4.7])
      k.at([0, 0, 0], [0, a, 0], () => {
        k.box(0.1, 0.19, 0.012, { at: [0, y0 + 0.095, 0.2], kind: 'metal', color: 'silver', snow: 0 });
        k.box(0.003, 0.19, 0.0135, { at: [0, y0 + 0.095, 0.2], kind: 'paint', color: 'ink', snow: 0 });
        k.ball(0.005, { at: [0, y0 + 0.208, 0.204], sub: 1, kind: 'neon', color: 'neonRed' });
      });
    k.lathe([[R, y0 + 0.001], [0.2, y0 + 0.001]], { seg: 52, kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
    k.lathe([[0.2, y1 - 0.001], [R, y1 - 0.001]], { seg: 52, kind: 'paint', color: WHITE, snow: 0 }); // prettier-ignore
    const n = 30,
      gap = (BAY.half + 0.01) / R;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU;
      if (a < gap || a > TAU - gap) continue;
      k.box(0.006, y1 - y0, 0.01, { at: [sin(a) * R, (y0 + y1) / 2, cos(a) * R], rot: [0, a, 0], kind: 'lacquer', color: WHITE, snow: 0 });
    }
    const arc = Array.from({ length: 41 }, (_, i) => gap + (i / 40) * (TAU - 2 * gap));
    for (const [y, r, c] of [
      [0.1, 0.0045, 'silver'],
      [0.05, 0.003, 'steel'],
    ])
      k.tube(
        arc.map((a) => [sin(a) * (R - 0.012), y0 + y, cos(a) * (R - 0.012)]),
        r,
        { seg: 6, steps: 64, kind: 'metal', color: c, snow: 0 },
      );
    // telescopes that want a coin
    for (const a of [0.95, 2.35, 3.9, 5.35])
      k.at([sin(a) * 0.45, y0, cos(a) * 0.45], [0, a, 0], () => {
        k.cyl(0.005, 0.004, 0.09, { base: true, seg: 8, kind: 'metal', color: 'steel', snow: 0 });
        k.box(0.026, 0.02, 0.034, { at: [0, 0.1, 0], rot: [0.12, 0, 0], bevel: 0.006, kind: 'lacquer', color: 'riverBlue', snow: 0 });
        for (const s of [-1, 1]) k.cyl(0.0055, 0.0055, 0.012, { at: [s * 0.0065, 0.098, 0.02], rot: [PI / 2 + 0.12, 0, 0], seg: 8, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
      });
    // who looks out
    const out = (a, r, o) => small(k, { at: [sin(a) * r, y0, cos(a) * r], h: a, scale: UP, ...o });
    out(1.32, 0.42, { seed: 731, as: 'winter', move: 'lift' });
    out(1.62, 0.43, { seed: 732, as: 'western' });
    out(2.05, 0.42, { seed: 733, as: 'winter', move: 'wave', t: 0.3 });
    out(3.1, 0.42, { seed: 734, as: 'winter' });
    out(3.34, 0.43, { seed: 735, as: 'fan', size: 0.68, move: 'cheer', t: 0.4 });
    out(4.35, 0.42, { seed: 736, as: 'winter' });
    out(4.62, 0.42, { seed: 737, as: 'plain', move: 'lift' });
    out(5.8, 0.42, { seed: 738, as: 'western', move: 'wave', t: 0.1 });
    // and one who will step out on the glass in a minute. Any minute now
    small(k, { at: [0.09, y0, 0.36], h: -0.15, scale: UP, seed: 739, as: 'winter', move: 'stand', t: 3 });
  }
  if (d) bay(k);
}

/** Four beams and a door sill: the glass itself is not there, which is also what everybody feels who steps on it. */
function bay(k) {
  const { half, from, to } = BAY,
    y0 = Y.deck,
    y1 = Y.deckTop,
    w = { kind: 'lacquer', color: WHITE, snow: 0.5 },
    beam = (a, b, r = 0.007) => k.tube([a, b], r, { straight: true, seg: 4, ...w });
  for (const s of [-1, 1]) {
    beam([s * half, y0, from], [s * half, y0, to]);
    beam([s * half, y1, from], [s * half, y1, to]);
    beam([s * half, y0, to], [s * half, y1, to], 0.006);
    if (k.d === 2) beam([s * half, y0 + 0.1, from + 0.02], [s * half, y0 + 0.1, to], 0.0035);
  }
  beam([-half, y0, to], [half, y0, to]);
  beam([-half, y1, to], [half, y1, to]);
  beam([-half, y0, from + 0.02], [half, y0, from + 0.02]);
  if (k.d === 2) beam([-half, y0 + 0.1, to], [half, y0 + 0.1, to], 0.0035);
  // its roof has a skylight too, and a little snow
  k.box(half * 2 + 0.02, 0.012, 0.05, { at: [0, y1 + 0.006, from + 0.03], ...w });
}

function crown(k) {
  const { d } = k;
  ledge(k, 3.815, Y.dine, 0.516, WHITE, { snow: 0.7 });
  dining(k);
  ledge(k, Y.dineTop, Y.deck, 0.545, RED, { snow: 0.5 });
  deck(k);
  // the brim, and the roof that runs up to the drum
  k.lathe(
    [
      [0.2, Y.deckTop],
      [0.55, Y.deckTop],
      [0.575, Y.deckTop + 0.012],
      [0.578, Y.deckTop + 0.034],
      [0.565, Y.deckTop + 0.046],
    ].slice(d ? 0 : 1),
    { seg: 52, crease: 0.9, kind: 'lacquer', color: WHITE, snow: 0.7 },
  );
  const slope = [[0.565, Y.deckTop + 0.046], [0.42, 4.555], [0.285, Y.roof - 0.012], [0.226, Y.roof]]; // prettier-ignore
  k.lathe(d ? slope : [slope[0], slope[3]], { seg: 52, crease: 0.9, kind: 'lacquer', color: RED, snow: d ? 0.9 : 0.5 });
  if (d)
    for (let i = 0; i < 16; i++) {
      // red seams stand out of the snow
      const a = ((i + 0.5) / 16) * TAU;
      k.tube(
        slope.map(([r, y]) => [sin(a) * r, y + 0.006, cos(a) * r]),
        0.0075,
        { straight: true, seg: d === 2 ? 8 : 5, kind: 'lacquer', color: RED, snow: 0 },
      );
    }
  // the drum under the cauldron
  k.lathe([[0.226, Y.roof - 0.01], [0.215, Y.roof + 0.02], [0.206, 4.73], [0.19, 4.742], [0, 4.742]], { seg: 40, crease: 0.7, kind: 'lacquer', color: WHITE, snow: 0.8 }); // prettier-ignore
  if (d) k.lathe([[0.2135, 4.678], [0.2165, 4.682], [0.2145, 4.708], [0.2105, 4.71]], { seg: 40, crease: 0.9, kind: 'lacquer', color: RED, snow: 0 }); // prettier-ignore
  // light along the brim and under the restaurant
  k.tube(ring(0.553, Y.deckTop - 0.004, d ? 48 : 14), d ? 0.0062 : 0.009, { closed: true, steps: d ? 64 : 60, seg: d ? 6 : 10, kind: 'neon', color: 'amber' }); // prettier-ignore
  if (d) k.tube(ring(0.5, 3.812, 48), 0.005, { closed: true, steps: 64, seg: 6, kind: 'neon', color: 'neonRed' });
  // the cauldron of 1988
  k.lathe([[0.05, 4.742], [0.058, 4.752], [0.075, 4.764], [0.142, 4.786], [0.172, 4.825], [0.176, 4.836], [0.166, 4.838], [0.13, 4.806], [0, 4.79]].filter((_, i) => d || i % 2 === 0), { seg: 32, crease: 0.9, kind: 'metal', color: 'bronze', rough: 0.45, snow: 0.35 }); // prettier-ignore
  // and the mast in the middle of it
  const bands = d === 2 ? 5 : 3,
    y0 = 4.79,
    len = Y.tip - 0.012 - y0;
  for (let i = 0; i < bands; i++) {
    const r = (t) => 0.0165 - 0.009 * t;
    k.cyl(r(i / bands), r((i + 1) / bands), len / bands, { at: [0, y0 + (len * (i + 0.5)) / bands, 0], seg: 10, open: true, kind: 'lacquer', color: i % 2 ? WHITE : RED, snow: 0 }); // prettier-ignore
  }
  k.ball(0.014, { at: [0, Y.tip - 0.006, 0], sub: d ? 2 : 2, kind: 'neon', color: 'neonRed' });
  if (d < 2) return;
  for (const [a, l] of [
    [0.8, 0.12],
    [2.4, 0.09],
    [3.5, 0.14],
    [5.2, 0.1],
  ]) {
    const x = sin(a) * 0.185,
      z = cos(a) * 0.185;
    k.cyl(0.0024, 0.0012, l, { at: [x, 4.742, z], base: true, seg: 5, kind: 'metal', color: 'steel', snow: 0 });
    if (l > 0.11) k.cyl(0.02, 0.02, 0.006, { at: [x, 4.742 + l * 0.7, z], rot: [PI / 2 - 0.15, 0, a], seg: 12, kind: 'metal', color: 'silver', snow: 0.4 }); // prettier-ignore
  }
  // icicles under the brim, where the roof drips on a mild afternoon
  const q = k.rng;
  for (let i = 0; i < 46; i++) {
    const a = q() * TAU,
      l = 0.014 + 0.04 * q() * q();
    if (Math.abs(sin(a / 2)) < 0.2) continue;
    k.cyl(0.0004, 0.0026, l, { at: [sin(a) * 0.572, Y.deckTop + 0.008 - l / 2, cos(a) * 0.572], seg: 5, open: true, kind: 'ice', color: 'ice', snow: 0 }); // prettier-ignore
  }
}

/** The way in: a low hall of glass beside the foot of the shaft. */
function hall(k, ctx) {
  const { d } = k,
    w = 0.6,
    h = 0.32,
    t = 0.42;
  k.at([0.47, 0, -0.2], () => {
    k.box(w, h, t, { base: true, bevel: 0.006, kind: 'tower', color: 'glass', grain: 'z', gs: 0.6, aux: 0.05, snow: 0, phase: 0 });
    k.box(w + 0.07, 0.045, t + 0.07, { at: [0, h + 0.022, 0], bevel: 0.01, kind: 'concrete', color: 'concrete', aux: 1 });
    if (!d) return;
    k.box(0.17, 0.2, 0.05, { at: [0.08, 0.1, t / 2 + 0.01], kind: 'lacquer', color: RED, snow: 0 });
    k.box(0.136, 0.17, 0.05, { at: [0.08, 0.087, t / 2 + 0.014], kind: 'window', color: 'window' });
    k.box(0.24, 0.018, 0.12, { at: [0.08, 0.212, t / 2 + 0.05], rot: [0.12, 0, 0], kind: 'lacquer', color: WHITE });
    const sign = ctx.ink.region('tower-sign', 256, 38, (c, { w: W, h: H }) => {
      c.fillStyle = css('canvas');
      c.font = `${H * 0.62}px ${SHOW}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('CALGARY TOWER', W / 2, H * 0.54, W * 0.92);
    });
    k.box(0.34, 0.05, 0.012, { at: [0.08, 0.275, t / 2 + 0.03], bevel: 0.004, kind: 'lacquer', color: RED, ink: sign, snow: 0.4 });
    if (d < 2) return;
    k.box(0.0035, 0.17, 0.052, { at: [0.08, 0.087, t / 2 + 0.0145], kind: 'metal', color: 'brass', snow: 0 });
    // a rope for the queue, which today is one family
    for (const x of [-0.06, 0.22]) {
      k.cyl(0.004, 0.003, 0.07, { at: [x, 0, t / 2 + 0.14], base: true, seg: 6, kind: 'metal', color: 'brass', snow: 0.2 });
      k.ball(0.006, { at: [x, 0.073, t / 2 + 0.14], sub: 1, kind: 'metal', color: 'brass', snow: 0.2 });
    }
    k.tube([[-0.06, 0.066, t / 2 + 0.14], [0.08, 0.042, t / 2 + 0.145], [0.22, 0.066, t / 2 + 0.14]], 0.0035, { seg: 6, steps: 12, kind: 'cloth', color: RED, snow: 0.3 }); // prettier-ignore
  });
}

export function build(k, ctx) {
  shaft(k);
  flare(k);
  crown(k);
  hall(k, ctx);
  if (k.d === 2) {
    // snow that the wind has packed round the foot
    k.lathe([[0.34, -0.01], [0.3, 0.012], [0.258, 0.04], [0.235, 0.046]], { seg: 30, crease: 3, kind: 'snow', color: 'snow', aux: 0.3, wob: 0.006 }); // prettier-ignore
  }
}

/** The flame: tongues that lean on each other. Its foot is at the origin, and it is about 0.5 tall. */
export function flame(k) {
  const TONGUES = [
    [0, 0, 0.5, 0.085, 0],
    [0.055, 0.02, 0.34, 0.06, 0.16],
    [-0.05, 0.035, 0.37, 0.06, -0.15],
    [0.02, -0.055, 0.31, 0.058, 0.05],
    [-0.035, -0.04, 0.27, 0.052, -0.1],
    [0.04, 0.055, 0.25, 0.05, 0.1],
  ];
  for (const [x, z, l, r, lean] of TONGUES)
    k.lathe(
      [
        [0, 0],
        [r * 0.72, l * 0.05],
        [r, l * 0.2],
        [r * 0.8, l * 0.42],
        [r * 0.42, l * 0.68],
        [r * 0.14, l * 0.88],
        [0, l],
      ],
      {
        at: [x, 0, z],
        rot: [lean * 0.6, 0, -lean],
        seg: 12,
        crease: 3,
        kind: 'flame',
        color: 'amber',
        tint: (_, y) => mixColor(y < l * 0.16 ? 'window' : 'amber', 'ember', clamp((y / l - 0.2) * 1.5)),
        wind: (_, y) => clamp((y / l) ** 1.5) * 0.5,
      },
    );
}
