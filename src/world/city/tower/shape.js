// The Calgary Tower, measured from photographs. From the ground up: a round pavilion with a ribbed roof, a slender shaft of pale concrete, a white ribbed cup that is
// lit after dark, red panels with two dark bands of windows (the restaurant, and over it the deck), a thin wide brim with a string of bulbs, a low white roof with
// portholes, a small bronze collar, and the mast. Across the brim it is as wide as three shafts and a bit; the whole head is lower than it is wide.
// All heights from the ground. The people up there are drawn at UP of life, or no storey would hold them.
import { mixColor } from '../../../core/kit.js';
import { SHOW } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { TAU, clamp } from '../../../core/random.js';
import { person } from '../../people/people.js';

const { sin, cos, PI } = Math;
export const UP = 0.17;
/** The storeys of the head from its foot, and the top of things. */
export const Y = {
  neck: 3.8,
  cup: 3.965,
  dine: 4.145,
  dineTop: 4.225,
  deck: 4.28,
  deckTop: 4.385,
  brim: 4.43,
  roof: 4.548,
  collar: 4.66,
  tip: 5.3,
};
/** The ledge with the floor of glass hangs under the brim on the side of the Dome: half its width, and how far out it reaches. */
export const LEDGE = { half: 0.152, from: 0.44, to: 0.497 };
/** The windows up the shaft: [height, angle from the front]. When the lift goes by, there is a light in them. */
export const SLITS = [
  [0.86, -0.3],
  [1.34, 0.34],
  [1.82, -0.26],
  [2.3, 0.3],
  [2.78, -0.34],
  [3.26, 0.26],
];
const RED = mixColor('signal', 'crimson', 0.4),
  SEAM = mixColor('crimson', 'oxblood', 0.55),
  WHITE = 'canvas',
  DARK = mixColor('ink', 'denim', 0.45),
  BRIM = 0.5,
  // the walls inside: dark behind the glass by day, warm by night
  ROOM = { kind: 'flood', color: mixColor('walnut', 'amber', 0.34), aux: 0.2, snow: 0 };

const SHAFT = [
  [0.262, 0],
  [0.24, 0.12],
  [0.212, 0.5],
  [0.187, 1.25],
  [0.168, 2.3],
  [0.158, 3.2],
  [0.156, Y.neck + 0.02],
];
/** Radius of the shaft at a height. */
export function shaftAt(y) {
  let i = 0;
  while (i < SHAFT.length - 2 && y > SHAFT[i + 1][1]) i++;
  const [r0, y0] = SHAFT[i],
    [r1, y1] = SHAFT[i + 1];
  return r0 + (r1 - r0) * clamp((y - y0) / (y1 - y0));
}
/** The walls of the head lean outward as they rise. */
const wallAt = (y) => 0.385 + ((y - Y.cup) / (Y.deckTop - Y.cup)) * 0.064;
/** The cup: hollow on its way out, like the bell of a trumpet. */
const CUP = [
  [0.214, Y.neck],
  [0.224, Y.neck + 0.022],
  [0.245, Y.neck + 0.058],
  [0.281, Y.neck + 0.098],
  [0.332, Y.neck + 0.138],
  [0.385, Y.cup],
];
const ring = (r, y, n = 40) => Array.from({ length: n }, (_, i) => [sin((i / n) * TAU) * r, y, cos((i / n) * TAU) * r]);
/** A wall that goes round and leans, seen from outside. gap: an opening toward the Dome, half its angle. */
const round = (k, r0, r1, y0, y1, n, o, gap = 0) =>
  k.sheet(
    (u, v) => {
      const a = gap + u * (TAU - 2 * gap),
        r = r0 + (r1 - r0) * v;
      return [sin(a) * r, y0 + (y1 - y0) * v, cos(a) * r];
    },
    n,
    1,
    { exact: true, snow: 0, ...o },
  );

/** One upright between two panes. It leans outward with the wall. */
const mullion = (k, a, r, y0, y1) =>
  k.at([0, (y0 + y1) / 2, 0], [0, a, 0], () =>
    k.box(0.0046, y1 - y0 + 0.002, 0.008, { at: [0, 0, r], rot: [0.151, 0, 0], bevel: 0, kind: 'lacquer', color: SEAM, snow: 0 }),
  );

/** Somebody small behind a window: the middle detail is plenty, and on the far side from the Dome (a: where along the round) the coarsest. */
export function small(k, o, a = 0) {
  const d = k.d;
  k.d = Math.min(d, cos(a) > 0.05 ? 1 : 0);
  person(k, o);
  k.d = d;
}

function shaft(k) {
  const { d } = k;
  k.lathe(SHAFT, { seg: 40, crease: 3, kind: 'concrete', color: mixColor('concrete', WHITE, 0.42), aux: 1, phase: 0.3 });
  if (!d) return;
  for (const [y, a] of SLITS)
    k.at([0, y, 0], [0, a, 0], () => {
      const r = shaftAt(y);
      k.box(0.026, 0.066, 0.012, { at: [0, 0, r - 0.003], bevel: d === 2 ? 0.003 : 0, kind: 'concrete', color: 'concreteDark', aux: 1, snow: 0.5 }); // prettier-ignore
      k.box(0.016, 0.052, 0.012, { at: [0, 0, r - 0.0018], kind: 'lacquer', color: DARK, rough: 0.2, snow: 0 });
    });
  // the seams of the forms it was cast in
  if (d === 2)
    for (let y = 0.62; y < 3.15; y += 0.24) {
      const r = shaftAt(y) + 0.0008;
      k.lathe([[r, y - 0.003], [r + 0.001, y], [r, y + 0.003]], { seg: 40, kind: 'concrete', color: mixColor('concrete', 'concreteDark', 0.4), aux: 1, snow: 0.2 }); // prettier-ignore
    }
}

function cup(k) {
  const { d } = k,
    // the lamps stand in the gutter round the shaft
    up = (y) => clamp((y - Y.neck) / (Y.cup - Y.neck)),
    white = {
      kind: 'flood',
      color: 'canvas',
      tint: (x, y) => mixColor('canvas', 'neonBlue', 0.1 + 0.42 * (1 - up(y)) ** 1.4),
      aux: (x, y) => 0.2 + 0.3 * up(y),
      snow: 0,
    };
  k.lathe([[0.15, Y.neck + 0.012], [0.196, Y.neck + 0.01], [0.214, Y.neck]], { seg: 40, crease: 0.9, ...white, color: 'concrete' }); // prettier-ignore
  k.lathe(d ? CUP : [CUP[0], CUP[3], CUP[5]], { seg: d ? 54 : 50, crease: 3, ...white });
  if (!d) return;
  // dark ribs, from the gutter to the red
  const n = d === 2 ? 40 : 20;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU,
      line = d === 2 ? CUP : [CUP[0], CUP[2], CUP[3], CUP[5]];
    k.tube(
      line.map(([r, y]) => [sin(a) * (r + 0.001), y - 0.0015, cos(a) * (r + 0.001)]),
      d === 2 ? 0.0032 : 0.0042,
      { straight: true, seg: d === 2 ? 5 : 4, caps: false, kind: 'lacquer', color: 'slate', snow: 0 },
    );
  }
  if (d === 2)
    for (let i = 0; i < 20; i++) {
      // the lamps
      const a = (i / 20) * TAU;
      k.cyl(0.0095, 0.0075, 0.012, { at: [sin(a) * 0.206, Y.neck - 0.003, cos(a) * 0.206], seg: 10, kind: 'neon', color: 'moon', snow: 0 });
    }
}

/** The restaurant: a ring of tables behind dark glass, so that every one of them has the window seat. */
function dining(k) {
  const { d } = k,
    y0 = Y.dine,
    y1 = Y.dineTop,
    r0 = wallAt(y0),
    r1 = wallAt(y1);
  if (d < 2) {
    round(k, r0, r1, y0, y1, d ? 40 : 18, { kind: 'tower', color: DARK, gs: 0.94, aux: 0.1, phase: 0 });
    return;
  }
  const H = y1 - y0,
    n = 40;
  round(k, 0.33, 0.33, y0, y1, 40, ROOM);
  k.lathe([[r0, y0 + 0.001], [0.33, y0 + 0.001]], { seg: 48, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
  k.lathe([[0.33, y1 - 0.001], [r1, y1 - 0.001]], { seg: 48, ...ROOM, aux: 0.5 }); // prettier-ignore
  const r = k.rng;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU,
      m = (r0 + r1) / 2;
    mullion(k, a, m, y0, y1);
  }
  k.tube(ring(wallAt(y0 + 0.02) - 0.004, y0 + 0.02, 48), 0.0014, {
    closed: true,
    steps: 48,
    seg: 4,
    kind: 'metal',
    color: 'brass',
    snow: 0,
  });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU,
      m = 0.382;
    k.at([sin(a) * m, y0, cos(a) * m], [0, a, 0], () => {
      k.cyl(0.0015, 0.0015, 0.016, { base: true, seg: 5, kind: 'metal', color: 'brass', snow: 0 });
      k.cyl(0.0105, 0.0105, 0.0018, { at: [0, 0.0165, 0], seg: 12, kind: 'cloth', color: 'felt', snow: 0 });
      k.ball(0.0021, { at: [0, 0.0205, 0], sub: 1, kind: 'flame', color: 'amber' });
      for (const s of [-1, 1]) {
        if (r() < 0.12) continue; // a table for one
        k.cyl(0.005, 0.005, 0.011, { at: [s * 0.0205, 0, 0], base: true, seg: 7, kind: 'leather', color: 'oxblood', snow: 0 });
        small(
          k,
          {
            at: [s * 0.0205, -0.0085, 0],
            h: -s * (PI / 2) + r.range(-0.2, 0.2),
            scale: UP,
            seed: 700 + i * 2 + (s > 0 ? 1 : 0),
            as: i % 4 === 1 ? 'western' : 'plain',
            hat: i % 4 === 1 ? 'cowboy' : '',
            move: 'sit',
            t: r() * 9,
            o: { h: 0.115 },
          },
          a,
        );
      }
    });
  }
}

function deck(k) {
  const { d } = k,
    y0 = Y.deck,
    y1 = Y.deckTop,
    H = y1 - y0,
    r0 = wallAt(y0),
    r1 = wallAt(y1),
    gap = LEDGE.half / r1;
  if (d < 2) {
    round(k, r0, r1, y0, y1, d ? 40 : 18, { kind: 'tower', color: DARK, gs: 0.715, aux: 0, phase: 0 }, d ? gap : 0);
    if (d) ledge(k);
    return;
  }
  // the core with the doors of the lifts
  round(k, 0.2, 0.2, y0, y1, 24, ROOM);
  for (const a of [0.5, 2.6, 4.7])
    k.at([0, 0, 0], [0, a, 0], () => {
      k.box(0.05, 0.078, 0.008, { at: [0, y0 + 0.039, 0.2], kind: 'metal', color: 'silver', snow: 0 });
      k.box(0.0015, 0.078, 0.009, { at: [0, y0 + 0.039, 0.2], kind: 'paint', color: 'ink', snow: 0 });
      k.ball(0.0024, { at: [0, y0 + 0.087, 0.204], sub: 1, kind: 'neon', color: 'neonRed' });
    });
  k.lathe([[r0, y0 + 0.001], [0.2, y0 + 0.001]], { seg: 52, kind: 'cloth', color: 'slate', snow: 0 }); // prettier-ignore
  k.lathe([[0.2, y1 - 0.001], [r1, y1 - 0.001]], { seg: 52, ...ROOM, aux: 0.45 }); // prettier-ignore
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU,
      m = (r0 + r1) / 2;
    if (a < gap || a > TAU - gap) continue;
    mullion(k, a, m, y0, y1);
  }
  const arc = Array.from({ length: 41 }, (_, i) => gap + (i / 40) * (TAU - 2 * gap));
  for (const [y, r, c] of [
    [0.035, 0.0018, 'silver'],
    [0.018, 0.0012, 'steel'],
  ])
    k.tube(
      arc.map((a) => [sin(a) * (r0 - 0.007), y0 + y, cos(a) * (r0 - 0.007)]),
      r,
      { seg: 5, steps: 64, kind: 'metal', color: c, snow: 0 },
    );
  // telescopes that want a coin
  for (const a of [0.95, 2.35, 3.9, 5.35])
    k.at([sin(a) * 0.408, y0, cos(a) * 0.408], [0, a, 0], () => {
      k.cyl(0.0018, 0.0015, 0.031, { base: true, seg: 6, kind: 'metal', color: 'steel', snow: 0 });
      k.box(0.009, 0.007, 0.012, { at: [0, 0.0345, 0], rot: [0.12, 0, 0], bevel: 0.002, kind: 'lacquer', color: 'riverBlue', snow: 0 });
    });
  // who looks out
  const out = (a, r, o) => small(k, { at: [sin(a) * r, y0, cos(a) * r], h: a, scale: UP, ...o }, a);
  out(1.02, 0.4, { seed: 730, as: 'plain' });
  out(1.32, 0.402, { seed: 731, as: 'winter', move: 'lift' });
  out(1.62, 0.405, { seed: 732, as: 'western' });
  out(1.71, 0.405, { seed: 741, as: 'fan', size: 0.7 });
  out(2.05, 0.4, { seed: 733, as: 'winter', move: 'wave', t: 0.3 });
  out(2.8, 0.405, { seed: 742, as: 'plain', move: 'lift' });
  out(3.1, 0.4, { seed: 734, as: 'winter' });
  out(3.34, 0.405, { seed: 735, as: 'fan', size: 0.68, move: 'cheer', t: 0.4 });
  out(4.35, 0.4, { seed: 736, as: 'winter' });
  out(4.62, 0.402, { seed: 737, as: 'plain', move: 'lift' });
  out(5.45, 0.405, { seed: 743, as: 'western' });
  out(5.8, 0.4, { seed: 738, as: 'western', move: 'wave', t: 0.1 });
  // two who stand on the glass, and one who will do it in a minute. Any minute now
  small(k, { at: [-0.085, y0 + 0.002, 0.468], h: 0.1, scale: UP, seed: 744, as: 'fan', move: 'cheer', t: 0.2 });
  small(k, { at: [0.03, y0 + 0.002, 0.466], h: -0.2, scale: UP, seed: 745, as: 'winter', move: 'stand', t: 1 });
  small(k, { at: [0.09, y0, 0.38], h: -0.15, scale: UP, seed: 739, as: 'winter', move: 'stand', t: 3 });
  ledge(k);
}

/** The ledge on the side of the Dome: four panes wide, and its floor is glass too. */
function ledge(k) {
  const { half, from, to } = LEDGE,
    { d } = k,
    y0 = Y.deck,
    y1 = Y.deckTop,
    pane = { kind: 'ice', color: mixColor('glass', 'neonBlue', 0.4), rough: 0.08, snow: 0 },
    beam = (a, b, r = 0.0042) => k.tube([a, b], r, { straight: true, seg: 4, kind: 'lacquer', color: 'silver', snow: 0.3 });
  // the floor, seen from the street
  k.quad(half * 2, to - from, { at: [0, y0 - 0.001, (from + to) / 2], rot: [PI / 2, 0, 0], ...pane });
  if (d < 2) k.box(half * 2, y1 - y0 - 0.004, to - from, { at: [0, (y0 + y1) / 2, (from + to) / 2], kind: 'tower', color: mixColor('glass', 'neonBlue', 0.35), grain: 'z', gs: 0.66, aux: 0, snow: 0, phase: 0 }); // prettier-ignore
  for (const s of [-1, 1]) {
    beam([s * half, y0, from - 0.02], [s * half, y0, to]);
    beam([s * half, y1 - 0.004, from], [s * half, y1 - 0.004, to]);
  }
  for (let i = 0; i <= 4; i++) beam([half * (i / 2 - 1), y0, to], [half * (i / 2 - 1), y1 - 0.004, to], i % 4 ? 0.0028 : 0.0042);
  beam([-half, y0, to], [half, y0, to]);
  beam([-half, y1 - 0.004, to], [half, y1 - 0.004, to]);
  if (d === 2) beam([-half, y0 + 0.037, to], [half, y0 + 0.037, to], 0.002);
}

function head(k) {
  const { d } = k,
    red = { kind: 'lacquer', color: RED, snow: 0 };
  // tall red panels, then the restaurant, a narrow red band, and the deck
  k.lathe([[wallAt(Y.cup), Y.cup], [wallAt(Y.dine), Y.dine]], { seg: d ? 54 : 50, crease: 3, ...red }); // prettier-ignore
  k.lathe([[wallAt(Y.dineTop), Y.dineTop], [wallAt(Y.deck), Y.deck]], { seg: d ? 54 : 50, crease: 3, ...red }); // prettier-ignore
  if (d) {
    const n = d === 2 ? 40 : 20;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU;
      for (const [y0, y1] of [
        [Y.cup, Y.dine],
        [Y.dineTop, Y.deck],
      ])
        if (d === 2 || y0 === Y.cup) k.tube([y0, y1].map((y) => [sin(a) * (wallAt(y) + 0.0006), y, cos(a) * (wallAt(y) + 0.0006)]), d === 2 ? 0.0026 : 0.0036, { straight: true, seg: 4, caps: false, kind: 'lacquer', color: SEAM, snow: 0 }); // prettier-ignore
    }
    k.tube(ring(wallAt(Y.cup) + 0.001, Y.cup, 48), 0.0042, { closed: true, steps: d === 2 ? 64 : 48, seg: 5, kind: 'lacquer', color: SEAM, snow: 0 }); // prettier-ignore
  }
  if (d)
    for (const a of [0.62, -0.62, 2.7, -2.5])
      k.at([0, (Y.cup + Y.dine) / 2 + 0.022, 0], [0, a, 0], () => {
        const r = wallAt((Y.cup + Y.dine) / 2 + 0.022);
        k.box(0.036, 0.052, 0.006, { at: [0, 0, r], rot: [0.151, 0, 0], kind: 'lacquer', color: DARK, rough: 0.7, snow: 0 });
        if (d === 2) for (let i = 0; i < 4; i++) k.box(0.032, 0.003, 0.004, { at: [0, -0.018 + i * 0.012, r + 0.0035], rot: [0.5, 0, 0], kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
      });
  dining(k);
  deck(k);
  // the brim: dark underneath, pale along the edge
  const y = Y.deckTop;
  k.lathe([[0.44, y], [BRIM - 0.012, y + 0.01]], { seg: d ? 54 : 50, kind: 'lacquer', color: mixColor('oxblood', 'walnut', 0.4), snow: 0 }); // prettier-ignore
  k.lathe([[BRIM - 0.012, y + 0.01], [BRIM, y + 0.016], [BRIM, y + 0.036], [BRIM - 0.014, Y.brim]].filter((_, i) => d || i !== 1), { seg: d ? 54 : 50, crease: 0.9, kind: 'lacquer', color: 'roof', snow: 0.4 }); // prettier-ignore
  // the string of bulbs along it
  if (d === 2) {
    k.tube(ring(BRIM + 0.002, y + 0.026, 48), 0.0016, { closed: true, steps: 64, seg: 4, kind: 'metal', color: 'steel', snow: 0 });
    for (let i = 0; i < 72; i++) k.ball(0.0052, { at: [sin((i / 72) * TAU) * (BRIM + 0.005), y + 0.026, cos((i / 72) * TAU) * (BRIM + 0.005)], sub: 0, kind: 'neon', color: mixColor('moon', WHITE, 0.4) }); // prettier-ignore
  } else k.tube(ring(BRIM + 0.002, y + 0.026, d ? 48 : 16), d ? 0.0058 : 0.0085, { closed: true, steps: d ? 54 : 60, seg: d ? 5 : 10, kind: 'neon', color: mixColor('moon', WHITE, 0.4) }); // prettier-ignore
  // the roof: white, low, with a ring of portholes
  const slope = [[BRIM - 0.014, Y.brim], [0.44, Y.brim + 0.02], [0.35, Y.brim + 0.062], [0.25, Y.brim + 0.1], [0.16, Y.roof]]; // prettier-ignore
  k.lathe(d ? slope : [slope[0], slope[2], slope[4]], { seg: d ? 54 : 50, crease: 3, kind: 'lacquer', color: 'roof', snow: 0.8 });
  if (d) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU;
      k.at([sin(a) * 0.318, Y.brim + 0.0745, cos(a) * 0.318], [0, a, 0], () => {
        k.cyl(0.0205, 0.019, 0.008, { rot: [0.4, 0, 0], seg: d === 2 ? 18 : 10, kind: 'metal', color: 'silver', snow: 0.2 });
        k.cyl(0.0155, 0.0155, 0.0024, { at: [0, 0.0046, 0.002], rot: [0.4, 0, 0], seg: d === 2 ? 18 : 10, kind: 'lacquer', color: DARK, rough: 0.12, snow: 0 }); // prettier-ignore
      });
    }
    // a rail round the brim
    k.tube(ring(BRIM - 0.016, Y.brim + 0.022, 40), 0.0016, { closed: true, steps: 54, seg: 4, kind: 'metal', color: 'steel', snow: 0.2 });
    if (d === 2) for (let i = 0; i < 40; i++) k.cyl(0.0014, 0.0014, 0.024, { at: [sin((i / 40) * TAU) * (BRIM - 0.016), Y.brim - 0.002, cos((i / 40) * TAU) * (BRIM - 0.016)], base: true, seg: 4, open: true, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
  }
  // the collar opens upward. In 1988 the torch burned in it
  const c = Y.roof;
  k.lathe([[0.152, c - 0.012], [0.156, c + 0.03], [0.179, c + 0.098], [0.179, Y.collar], [0.13, Y.collar + 0.003], [0, Y.collar + 0.003]].filter((_, i) => d || i % 2 === 0 || i === 3), { seg: d ? 36 : 32, crease: 0.8, kind: 'metal', color: mixColor('bronze', 'walnut', 0.35), rough: 0.5, snow: 0.35 }); // prettier-ignore
  for (const [r, h] of [
    [0.159, c + 0.016],
    [0.182, c + 0.1],
  ]) {
    if (d === 2)
      for (let i = 0; i < 30; i++) k.ball(0.0042, { at: [sin((i / 30) * TAU) * r, h, cos((i / 30) * TAU) * r], sub: 0, kind: 'neon', color: mixColor('moon', WHITE, 0.4) }); // prettier-ignore
    else if (d) k.tube(ring(r, h, 24), 0.0046, { closed: true, steps: 28, seg: 5, kind: 'neon', color: mixColor('moon', WHITE, 0.4) });
  }
  // a small saucer, and the mast with its red light
  k.lathe([[0.05, Y.collar], [0.044, Y.collar + 0.036], [0.074, Y.collar + 0.05], [0.076, Y.collar + 0.062], [0.03, Y.collar + 0.078], [0.017, Y.collar + 0.1]].filter((_, i) => d || i % 2 === 0 || i === 5), { seg: d ? 20 : 18, crease: 0.9, kind: 'lacquer', color: 'roof', snow: 0.6 }); // prettier-ignore
  const m0 = Y.collar + 0.09;
  k.cyl(0.0125, 0.0045, Y.tip - m0, { at: [0, m0, 0], base: true, seg: d ? 8 : 18, open: true, kind: 'lacquer', color: 'silver', snow: 0 });
  k.ball(d ? 0.0125 : 0.017, { at: [0, m0 + (Y.tip - m0) * 0.72, 0], sub: d ? 2 : 1, kind: 'neon', color: 'neonRed' });
  if (d < 2) return;
  for (const [y, l, a] of [
    [5.0, 0.03, 0.4],
    [5.04, 0.026, 2.5],
    [5.17, 0.022, 1.3],
    [5.2, 0.022, 4.2],
  ])
    k.tube([[0, y, 0], [sin(a) * l, y + 0.003, cos(a) * l], [sin(a) * l, y + 0.035, cos(a) * l]], 0.0014, { straight: true, seg: 4, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
  // icicles under the brim, where the roof drips on a mild afternoon
  const q = k.rng;
  for (let i = 0; i < 40; i++) {
    const a = q() * TAU,
      l = 0.008 + 0.026 * q() * q();
    k.cyl(0.0003, 0.0018, l, { at: [sin(a) * (BRIM - 0.008), y + 0.012 - l / 2, cos(a) * (BRIM - 0.008)], seg: 5, open: true, kind: 'ice', color: 'ice', snow: 0 }); // prettier-ignore
  }
}

/** The way in: a round hall of glass about the foot of the shaft, with a ribbed roof like half an umbrella. */
function pavilion(k, ctx) {
  const { d } = k,
    H = 0.25,
    R = 0.29;
  round(k, R, R, -0.02, H, [12, 24, 40][d], { kind: 'tower', color: mixColor('slate', 'bronze', 0.35), gs: 0.54, aux: 0.1, phase: 0 });
  const cone = [[0.31, H - 0.012], [0.336, H], [0.336, H + 0.016], [0.25, H + 0.078], [0.21, H + 0.112]]; // prettier-ignore
  k.lathe(d ? cone : cone.slice(1), {
    seg: d ? 48 : 40,
    crease: 0.9,
    kind: 'metal',
    color: mixColor('roof', 'steel', 0.25),
    rough: 0.5,
    snow: 0.55,
  });
  if (!d) return;
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    k.box(0.012, H + 0.02, 0.018, {
      at: [sin(a) * (R + 0.004), H / 2 - 0.01, cos(a) * (R + 0.004)],
      rot: [0, a, 0],
      kind: 'lacquer',
      color: RED,
      snow: 0,
    });
  }
  const n = d === 2 ? 32 : 16;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    k.tube(cone.slice(2).map(([r, y]) => [sin(a) * r, y + 0.002, cos(a) * r]), 0.0035, { straight: true, seg: 4, caps: false, kind: 'metal', color: 'steel', snow: 0.1 }); // prettier-ignore
  }
  // the door, and the name over it
  k.box(0.13, 0.17, 0.02, { at: [0, 0.075, R + 0.002], kind: 'lacquer', color: RED, snow: 0 });
  k.box(0.104, 0.15, 0.02, { at: [0, 0.07, R + 0.0045], kind: 'window', color: 'window' });
  if (d === 2) k.box(0.0028, 0.15, 0.021, { at: [0, 0.07, R + 0.005], kind: 'metal', color: 'brass', snow: 0 });
  const sign = ctx.ink.region('tower-sign', 256, 38, (c, { w: W, h }) => {
    c.fillStyle = css('canvas');
    c.font = `${h * 0.66}px ${SHOW}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('CALGARY TOWER', W / 2, h * 0.54, W * 0.92);
  });
  k.box(0.28, 0.042, 0.012, { at: [0, H + 0.036, 0.318], bevel: 0.003, kind: 'lacquer', color: RED, ink: sign, snow: 0.4 });
}

export function build(k, ctx) {
  shaft(k);
  cup(k);
  head(k);
  pavilion(k, ctx);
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
