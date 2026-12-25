import { mixColor } from '../../core/kit.js';
import { TAU } from '../../core/random.js';
import { bar, block, cap, heap, hoop, planks, post, rope, sagging } from './lib/parts.js';
import { STRIPES, bigTop, bunting, pennant } from './lib/canvas.js';
import { bead, bulbs, lights, sign, written } from './lib/lights.js';
import { bystanders, rider } from './lib/bystanders.js';

// How the big wheel is built. ring() and gondola() are what turns (wheel.piece.js moves them), stand() is all that stays: legs, deck, ticket booth, queue.
// The wheel turns about its hub, in the plane of the local x and y axes. A gondola hangs from its pivot, and the pivot is its origin.
export const WHEEL = { hub: 1.5, r: 1.2, gap: 0.168, n: 12 };
/** The tub: height of its rim and of its floor below the pivot, and how wide it is. */
export const TUB = { rim: -0.13, floor: -0.245, r: 0.138, roof: 0.03, seat: -0.178 };
/** Twelve hues, once round. */
export const HUES = [
  'crimson',
  'ember',
  'amber',
  mixColor('goldLeaf', 'reed', 0.55),
  'pineLight',
  'turquoise',
  'sky',
  'riverBlue',
  'denim',
  mixColor('wine', 'riverBlue', 0.5),
  'wine',
  mixColor('ember', 'wine', 0.55),
];
/** Who rides. The others are free: one of them is kept for the visitor. x: the bench, -1 or 1. */
export const RIDERS = {
  1: [{ x: 1, seed: 41, as: 'western', move: 'sitwave', t: 0.4 }, { x: -1, seed: 12, as: 'winter' }], // prettier-ignore
  3: [{ x: -1, seed: 77, as: 'winter', s: 0.66, move: 'sitcheer', t: 0.3 }, { x: 1, seed: 5, as: 'fan' }], // prettier-ignore
  6: [{ x: 1, seed: 23, as: 'western' }],
  8: [{ x: -1, seed: 64, as: 'winter', move: 'sitcheer', t: 0.2 }],
  10: [{ x: 1, seed: 90, as: 'fan', s: 0.7, move: 'sitwave', t: 0.7 }],
};
const { sin, cos, PI } = Math,
  FRAME = 'felt',
  STEEL = 'turquoise',
  RIM = 'riverBlue',
  paint = { kind: 'lacquer', rough: 0.38 };

export function ring(k) {
  const { r, gap, n } = WHEEL;
  for (const s of [-1, 1]) {
    const z = s * gap;
    hoop(k, r, k.d ? 0.0135 : 0.021, { at: [0, 0, z], around: [24, 48, 96], sides: [3, 4, 8], ...paint, color: RIM, snow: k.d ? 0.4 : 0 }); // dark, or it is lost before the mountains
    if (k.d) hoop(k, r * 0.52, 0.0075, { at: [0, 0, z], around: [12, 24, 60], sides: [3, 3, 6], ...paint, color: STEEL, snow: 0.3 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        c = cos(a),
        q = sin(a);
      bar(k, [c * 0.1, q * 0.1, z * 1.06], [c * (r - 0.01), q * (r - 0.01), z], (t) => 0.0105 - 0.003 * t, { sides: [3, 3, 7], ...paint, color: STEEL, snow: 0.3 }); // prettier-ignore
      if (k.d === 2) {
        // tie rods from each spoke to its neighbour
        const e = a + TAU / n / 2;
        for (const f of [a, a + TAU / n])
          bar(k, [cos(f) * r * 0.52, sin(f) * r * 0.52, z], [cos(e) * r, sin(e) * r, z], 0.0036, { sides: [3, 3, 5], ...paint, color: STEEL, snow: 0 }); // prettier-ignore
      }
    }
    // the hub: a flange, and on it the star that one sees from the path
    k.cyl(0.115, 0.115, 0.022, { at: [0, 0, z * 1.1], rot: [PI / 2, 0, 0], seg: 22, ...paint, color: FRAME, snow: 0, bevel: 0.004 });
    if (k.d) {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * TAU + PI / 2,
          q = i % 2 ? 0.078 : 0.19;
        return [cos(a) * q, sin(a) * q];
      });
      k.extrude(pts, 0.016, { at: [0, 0, s * (gap + 0.03)], kind: 'metal', color: 'goldLeaf', rough: 0.3, bevel: 0.005, snow: 0.2 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + PI / 2;
        bead(k, [cos(a) * 0.196, sin(a) * 0.196, s * (gap + 0.03)], 0.014, { kind: 'metal', color: 'goldLeaf' });
      }
    }
  }
  k.cyl(0.058, 0.058, gap * 2 + 0.05, { rot: [PI / 2, 0, 0], seg: 18, ...paint, color: 'crimson', snow: 0 });
  if (!k.d) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    // rungs between the two rims, half way between the gondolas
    const e = a + TAU / n / 2;
    bar(k, [cos(e) * r, sin(e) * r, -gap], [cos(e) * r, sin(e) * r, gap], 0.006, { sides: [3, 3, 6], ...paint, color: FRAME, snow: 0.3 });
    if (k.d === 2)
      bar(k, [cos(a) * r * 0.52, sin(a) * r * 0.52, -gap], [cos(a) * r * 0.52, sin(a) * r * 0.52, gap], 0.005, { ...paint, color: STEEL, snow: 0.2 }); // prettier-ignore
  }
}

/** Gondola number i hangs from its pivot at the origin. */
export function gondola(k, i, ink = null, riders = true) {
  const color = HUES[i],
    { rim, floor, r, roof, seat } = TUB,
    { gap } = WHEEL,
    enamel = { ...paint, rough: 0.3 };
  // the tub: a flat floor, a belly, a rolled rim, and the inside
  if (k.d === 0) {
    k.lathe([[0.09, floor], [r, floor + 0.05], [r, rim], [0.001, rim - 0.03]], { seg: 21, ...enamel, color, snow: 0 }); // prettier-ignore
    k.lathe(
      [
        [r + 0.016, roof],
        [0.002, roof + 0.085],
      ],
      { seg: 21, ...enamel, color, snow: 0.3 },
    );
    return;
  }
  const inside = mixColor(color, 'canvas', 0.35);
  if (k.d === 1) {
    k.lathe([[0.09, floor], [r - 0.006, floor + 0.045], [r, rim - 0.008]], { seg: 20, ...enamel, color, snow: 0, crease: 1 }); // prettier-ignore
    k.lathe([[r, rim - 0.008], [r - 0.006, rim + 0.003], [r - 0.016, floor + 0.04], [0.001, floor + 0.02]], { seg: 20, ...enamel, color: inside, snow: 0.2, crease: 0.9 }); // prettier-ignore
  } else {
    k.lathe([[0.001, floor - 0.006], [0.085, floor - 0.004], [0.118, floor + 0.014], [r - 0.003, floor + 0.052], [r, rim - 0.012]], { seg: 24, ...enamel, color, snow: 0, crease: 0.9 }); // prettier-ignore
    k.lathe([[r, rim - 0.012], [r + 0.007, rim - 0.004], [r + 0.002, rim + 0.004], [r - 0.01, rim]], { seg: 24, ...enamel, color: FRAME, snow: 0.8, crease: 2 }); // prettier-ignore
    k.lathe([[r - 0.01, rim], [r - 0.014, floor + 0.05], [0.1, floor + 0.012], [0.001, floor + 0.01]], { seg: 24, ...enamel, color: inside, snow: 0.25, crease: 0.9 }); // prettier-ignore
  }
  // the bench runs round, with a gap to step in
  if (k.d === 2) {
    k.lathe([[0.068, floor + 0.014], [0.07, seat - 0.006], [0.074, seat], [r - 0.016, seat]], { seg: 24, ...enamel, color: 'board', kind: 'wood', snow: 0.3, arc: PI * 1.7, arcStart: PI * 0.15 }); // prettier-ignore
    // a painted ring of diamonds on the belly
    for (let j = 0; j < 12; j++) {
      const a = (j / 12) * TAU;
      k.extrude([[0, -0.018], [0.011, 0], [0, 0.018], [-0.011, 0]], 0.003, { at: [sin(a) * (r - 0.0005), (rim + floor) / 2 + 0.02, cos(a) * (r - 0.0005)], rot: [0, a, 0], ...enamel, color: j % 2 ? 'goldLeaf' : FRAME, snow: 0 }); // prettier-ignore
    }
    if (ink)
      for (const s of [-1, 1])
        k.quad(0.05, 0.05, { at: [0, (rim + floor) / 2 + 0.02, s * (r + 0.0035)], rot: [0, s < 0 ? PI : 0, 0], kind: 'lacquer', color: 'felt', ink: ink(i), snow: 0 }); // prettier-ignore
  }
  // the bar it swings on, two hangers, and the umbrella over it
  bar(k, [0, 0, -gap], [0, 0, gap], 0.0085, { sides: [3, 4, 8], kind: 'metal', color: 'silver', snow: 0 });
  for (const s of [-1, 1]) {
    const z = s * (r - 0.004);
    bar(k, [0, rim - 0.03, z], [0, roof + 0.006, z * 0.96], 0.0072, { sides: [3, 4, 7], ...paint, color: FRAME, snow: 0 });
    if (k.d === 2) k.ball(0.012, { at: [0, 0, s * gap], sub: 1, kind: 'metal', color: 'brass', snow: 0 });
  }
  const { d } = k;
  bigTop(k, {
    at: [0, roof, 0],
    r: r + 0.02,
    high: 0.078,
    n: d === 2 ? 16 : 6,
    colors: [color, 'canvas'],
    sag: 0.22,
    valance: 0.024,
    aux: 0.35,
    flat: 0.03,
    plain: true,
  });
  bead(k, [0, roof + 0.084, 0], 0.011, { kind: 'metal', color: 'goldLeaf' });
  bead(k, [0, roof + 0.004, 0], d === 2 ? 0.013 : 0.018); // a bulb under the umbrella
  if (d === 2) heapOn(k, roof + 0.072);
  if (riders)
    for (const { x, s = 0.84, move = 'sit', t = i, ...who } of RIDERS[i] || []) {
      const deep = floor + 0.012;
      rider(k, {
        at: [x * 0.066, deep, 0],
        h: -x * (PI / 2) + (i % 3 ? 0.25 : -0.25),
        scale: s,
        move,
        t,
        o: { h: (seat - deep) / s },
        ...who,
      });
    }
}
/** A little snow stays on the crown. */
function heapOn(k, y) {
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        q = 0.045 * (1 - v) * (1 + 0.25 * sin(a * 3 + 1));
      return [sin(a) * q, y - 0.026 * (1 - v) + 0.008 * (1 - (1 - v) ** 2), cos(a) * q];
    },
    12,
    3,
    { kind: 'snow', color: 'snow', aux: 0.06 },
  );
}

export const TICKETS = [0.86, 0.6]; // where the booth stands
/** Everything that stays where it is. */
export function stand(k, ctx, ground) {
  const { hub } = WHEEL,
    { d } = k,
    leg = { ...paint, color: FRAME, snow: 0.6 };
  // two pairs of legs carry the axle
  for (const s of [-1, 1]) {
    const top = [0, hub, s * 0.262],
      foot = (x) => [x * 0.62, ground(x * 0.62, s * 0.42) + 0.03, s * 0.42],
      on = (x, t) => foot(x).map((q, i) => q + (top[i] - q) * t);
    for (const x of [-1, 1]) {
      bar(k, foot(x), on(x, 1), (t) => 0.034 - 0.012 * t, { sides: [3, 4, 8], ...leg });
      if (d) block(k, 0.15, 0.05, 0.13, { at: [x * 0.62, ground(x * 0.62, s * 0.42) + 0.02, s * 0.42], kind: 'concrete', color: 'concrete', aux: 1, bevel: 0.008 }); // prettier-ignore
      heap(k, x * 0.62, s * 0.42, 0.13, 0.11, 0.045, ground, { hollow: 0.3 });
    }
    for (const [t, r] of d ? [[0.3, 0.013], [0.62, 0.011]] : [[0.42, 0.013]]) bar(k, on(-1, t), on(1, t), r, { sides: [3, 4, 7], ...leg, color: STEEL }); // prettier-ignore
    if (d)
      for (const x of [-1, 1]) {
        bar(k, on(x, 0.02), on(-x, 0.3), 0.008, { sides: [3, 3, 6], ...leg, color: STEEL });
        if (d === 2) bar(k, on(x, 0.31), on(-x, 0.615), 0.0065, { ...leg, color: STEEL });
      }
    block(k, 0.12, 0.13, 0.06, { at: [0, hub, s * 0.268], ...paint, color: 'crimson', bevel: 0.012 });
    k.cyl(0.036, 0.036, 0.03, {
      at: [0, hub, s * 0.312],
      rot: [PI / 2, 0, 0],
      seg: 16,
      kind: 'metal',
      color: 'brass',
      bevel: 0.006,
      snow: 0.2,
    });
    // bulbs run up the legs
    if (s > 0)
      for (const x of [-1, 1]) {
        const a = on(x, 0.16),
          b = on(x, 0.95);
        a[2] += 0.032;
        b[2] += 0.022;
        bulbs(k, [a, b], { gap: 0.1, r: 0.0125, colors: ['lantern'] });
      }
  }
  k.cyl(0.024, 0.024, 0.56, { at: [0, hub, 0], rot: [PI / 2, 0, 0], seg: 14, kind: 'metal', color: 'steel', snow: 0 });

  // the deck and its steps
  const y = ground(0, 0) + 0.052;
  planks(k, { at: [0, y - 0.008, 0.08], rot: [-PI / 2, 0, 0], w: 1.0, h: 0.94, n: 13, t: 0.016, along: 'x', seed: 4 });
  if (d) {
    block(k, 0.98, 0.05, 0.9, { at: [0, y - 0.04, 0.08], kind: 'wood', color: 'walnut' });
    planks(k, { at: [0, y - 0.03, 0.6], rot: [-PI / 2, 0, 0], w: 0.4, h: 0.1, n: 2, t: 0.014, along: 'x', seed: 7 });
  }
  cap(k, [-0.36, y, 0.02], 0.13, 0.36, 0.022);
  cap(k, [0.4, y, -0.16], 0.1, 0.2, 0.018);
  // a rail at the front with a gap to walk through, and one along each side
  if (d) {
    const rail = [[-0.5, 0.54], [-0.2, 0.54], null, [0.2, 0.54], [0.5, 0.54], [0.5, -0.38], null, [-0.5, -0.38], [-0.5, 0.54]]; // prettier-ignore
    rail.forEach((p, i) => {
      const q = rail[i + 1];
      if (!p) return;
      post(k, p[0], p[1], y - 0.05, y + 0.17, 0.0105, { kind: 'lacquer', color: STEEL });
      if (d === 2) k.ball(0.0145, { at: [p[0], y + 0.178, p[1]], sub: 1, kind: 'lacquer', color: 'goldLeaf' });
      if (!q) return;
      for (const e of [0.075, 0.15]) bar(k, [p[0], y + e, p[1]], [q[0], y + e, q[1]], 0.0062, { sides: [3, 4, 6], ...leg });
    });
    // the lever that runs it all, with its box of works at the back
    block(k, 0.1, 0.12, 0.08, { at: [-0.4, y + 0.06, 0.42], ...paint, color: 'pine', bevel: 0.008 });
    bar(k, [-0.4, y + 0.11, 0.43], [-0.405, y + 0.235, 0.47], 0.0055, { kind: 'metal', color: 'steel' });
    k.ball(0.0135, { at: [-0.406, y + 0.243, 0.473], sub: 1, kind: 'skin', color: 'signal' });
    block(k, 0.3, 0.2, 0.17, { at: [0.3, y + 0.1, -0.47], ...paint, color: 'pine', bevel: 0.012 });
    hoop(k, 0.075, [0.012, 0.02], {
      at: [0.18, y + 0.13, -0.36],
      around: [8, 14, 32],
      sides: [4, 4, 4],
      color: 'crimson',
      kind: 'lacquer',
    });
    cap(k, [0.3, y + 0.2, -0.47], 0.14, 0.08, 0.03);
  }
  booth(k, ctx, ground);

  // strings of light from the booth over the queue to the legs
  const gy = ground(0, 0.9);
  lights(k, [TICKETS[0] - 0.12, gy + 0.642, TICKETS[1] + 0.1], [0.2, y + 0.8, 0.39], {
    n: 8,
    sag: 0.09,
    r: 0.013,
    colors: ['lantern', 'amber'],
  });
  for (const x of [-0.52, -0.2, 0.18]) if (d) post(k, x, 0.84, ground(x, 0.84) - 0.02, ground(x, 0.84) + 0.17, 0.008, { kind: 'metal', color: 'brass', round: true }); // prettier-ignore
  if (d) for (const [a, b] of [[-0.52, -0.2], [-0.2, 0.18]]) rope(k, sagging([a, ground(a, 0.84) + 0.16, 0.84], [b, ground(b, 0.84) + 0.16, 0.84], 0.04, 6), 0.0065, { kind: 'cloth', color: 'crimson' }); // prettier-ignore

  bystanders(
    k,
    [
      { at: [-0.31, 0.052, 0.41], h: 0.55, seed: 8, as: 'crew', hat: 'cap', hatColor: 'crimson', topColor: 'denim', move: 'work' },
      { at: [0.04, 0, 0.72], h: PI - 0.15, seed: 14, as: 'western' },
      { at: [0.22, 0, 0.94], h: PI + 0.5, seed: 52, as: 'winter', topColor: 'amber' },
      { at: [0.1, 0, 1.02], h: PI + 0.1, seed: 33, as: 'winter', scale: 0.68, move: 'lift', topColor: 'wine' },
      { at: [-0.12, 0, 1.12], h: PI - 0.4, seed: 71, as: 'fan', far: false },
    ],
    ground,
  );
}

function booth(k, ctx, ground) {
  const [x, z] = TICKETS,
    y = ground(x, z),
    w = 0.15,
    ink = ctx.ink.region('wheel:tickets', 256, 64, written('TICKETS'));
  k.at([x, y, z], [0, -0.5, 0], () => {
    planks(k, { at: [0, 0.115, w], w: w * 2, h: 0.23, n: 7, t: 0.012, kind: 'lacquer', color: 'turquoise', other: 'turquoise', seed: 2 });
    if (k.d) {
      for (const s of [-1, 1]) planks(k, { at: [s * w, 0.115, 0], rot: [0, PI / 2, 0], w: w * 2, h: 0.23, n: 7, t: 0.012, kind: 'lacquer', color: 'turquoise', other: 'turquoise', seed: 3 + s }); // prettier-ignore
      block(k, w * 2, 0.54, 0.012, { at: [0, 0.27, -w], kind: 'lacquer', color: 'felt', glow: 0.03 });
      for (const a of [-1, 1]) for (const b of [-1, 1]) post(k, a * w, b * w, 0, 0.545, 0.011, { kind: 'lacquer', color: 'felt' });
      block(k, w * 2 + 0.05, 0.016, 0.09, { at: [0, 0.237, w + 0.012], kind: 'wood', color: 'board', bevel: 0.004 });
      if (k.d === 2) {
        // a roll of tickets, and a brass bell
        k.cyl(0.018, 0.018, 0.012, { at: [0.08, 0.251, w + 0.01], seg: 18, kind: 'paper', color: 'amber' });
        block(k, 0.05, 0.0015, 0.011, { at: [0.11, 0.2465, w + 0.02], kind: 'paper', color: 'amber' });
        k.ball(0.014, { at: [-0.09, 0.247, w + 0.02], sub: 2, scale: [1, 0.8, 1], kind: 'metal', color: 'brass', snow: 0 });
        // wainscot
        for (let i = 0; i < 3; i++) block(k, 0.072, 0.13, 0.008, { at: [(i - 1) * 0.092, 0.115, w + 0.008], kind: 'lacquer', color: 'felt', bevel: 0.003 }); // prettier-ignore
      }
    } else block(k, w * 1.9, 0.26, w * 1.8, { at: [0, 0.36, 0], kind: 'window', color: 'window' });
    sign(k, { at: [0, 0.465, w + 0.016], w: 0.27, h: 0.066, ink, color: 'felt', frame: 'crimson', lit: k.d ? 0.042 : 0 });
    bigTop(k, { at: [0, 0.557, 0], r: 0.245, high: 0.19, n: 12, colors: STRIPES.teal, sag: 0.4, valance: 0.045 });
    if (k.d) k.ball(0.017, { at: [0, 0.754, 0], sub: 1, kind: 'metal', color: 'goldLeaf' });
    bar(k, [0, 0.742, 0], [0, 0.872, 0], 0.0045, { kind: 'metal', color: 'silver' });
    pennant(k, [0, 0.842, 0], { rot: [0, 0.6, 0], long: 0.15, h: 0.06, color: 'crimson' });
    bystanders(k, [{ at: [0.02, 0.02, -0.02], seed: 19, as: 'plain', top: 'vest', topColor: 'canvas', hat: 'cap', hatColor: 'turquoise', beard: 'moustache', far: false }]); // prettier-ignore
  });
  heap(k, x, z, 0.24, 0.22, 0.035, ground, { hollow: 0.6 });
  if (k.d) bunting(k, [x + 0.1, y + 0.52, z + 0.2], [x + 0.36, y + 0.36, z + 0.46], { n: 4, sag: 0.03 });
}
