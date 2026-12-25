import { TAU, clamp, noise3, rng } from '../../core/random.js';
import { READ, SHOW, fitText } from '../../core/ink.js';
import { css } from '../../core/palette.js';
import { bale, bar, block, cap, crate, heap, icicles, part, planks, post, sack, wagonWheel } from './lib/parts.js';
import { bead, lantern, sign, written } from './lib/lights.js';

// Three barns for three chuckwagons. Each has the colours of its wagon on the doors and its name over them.
//
//   TEAMS                   the wagons: name, colours, and what is said when one of them wins       barn(k, i, I)      number i, its front at z = +0.25
//   yard(k, I, ground)      what stands about before the barns                                      horn(k, I)         the klaxon on its post, its bell toward +z; bulb(k): what one squeezes
//   board(ctx)              the slate with the last race on it; paint it again with { order }
const { sin, cos, PI, abs, max, hypot } = Math;
export const TEAMS = [
  {
    id: 'chinook',
    name: 'CHINOOK',
    say: 'Chinook',
    color: 'turquoise',
    trim: 'canvas',
    wall: 'weathered',
    about: 'Four greys, and a driver who can smell warm weather.',
    wins: 'Chinook by a nose. It came in warm.',
  },
  {
    id: 'flapjack',
    name: 'FLAPJACK',
    say: 'Flapjack',
    color: 'amber',
    trim: 'riverBlue',
    wall: 'barn',
    about: 'Four bays, all of them named at breakfast.',
    wins: 'Flapjack by a nose. Breakfast is on the house.',
  },
  {
    id: 'supper',
    name: 'LATE SUPPER',
    say: 'Late Supper',
    color: 'pineLight',
    trim: 'canvas',
    wall: 'cedarwood',
    about: 'Four blacks, and beans on the stove since noon.',
    wins: 'Late Supper by a nose. For once it is early.',
  },
];
export const ROW = [
  { x: -0.63, z: 0.02, h: 0.05 },
  { x: 0, z: -0.03, h: -0.02 },
  { x: 0.62, z: 0.03, h: -0.07 },
];
export const HORN = [-0.3, 0.8, 0.15], // the post with the klaxon: x, z, and how it is turned. It belongs to the wagons (wagons-show.js), for its bulb moves
  SLATE = [-0.62, 0.68, 0.42]; //        the board with the results
const W = 0.25, //                      half as wide
  D = 0.25, //                          half as deep
  EAVE = 0.29,
  GABLE = [[-W, 0], [W, 0], [W, EAVE], [0.155, 0.462], [0, 0.545], [-0.155, 0.462], [-W, EAVE]], // prettier-ignore
  DOOR = { w: 0.105, h: 0.262 }, //     half as wide
  LOFT = [0.35, 0.435, 0.043], //       from, to, half as wide
  ROOF = [[-0.29, 0.256], [-0.166, 0.474], [0, 0.563], [0.166, 0.474], [0.29, 0.256]]; // prettier-ignore

export function ink(ctx) {
  const names = ctx.ink.region('barns:names', 512, 288, (c, { w, h }) => {
    TEAMS.forEach((t, i) => {
      c.save();
      c.beginPath();
      c.rect(0, (h * i) / 3, w, h / 3);
      c.clip();
      c.translate(0, (h * i) / 3);
      written(t.name, { color: t.id === 'flapjack' ? 'ink' : 'canvas', ground: t.color, fill: 0.9 })(c, { w, h: h / 3 });
      c.restore();
    });
  });
  const horn = ctx.ink.region('barns:horn', 256, 160, (c, { w, h }) => {
    c.fillStyle = css('canvas');
    c.fillRect(0, 0, w, h);
    c.fillStyle = css('leatherDark');
    c.textAlign = 'center';
    fitText(c, 'HALF MILE', w * 0.86, h * 0.4, SHOW);
    c.fillText('HALF MILE', w / 2, h * 0.43);
    fitText(c, 'Squeeze the horn.', w * 0.8, h * 0.19, READ, 600);
    c.fillText('Squeeze the horn.', w / 2, h * 0.66);
    c.fillText('They are ready.', w / 2, h * 0.86);
  });
  return { name: (i) => part(names, 0, i / 3, 1, 1 / 3), horn };
}

/** The slate. order: numbers of the wagons as they came in. */
export const slate =
  (order) =>
  (c, { w, h }) => {
    c.fillStyle = css('slate');
    c.fillRect(0, 0, w, h);
    // chalk that has been wiped off
    for (let i = 0; i < 7; i++) {
      c.fillStyle = `rgba(255,255,255,${0.02 + 0.02 * noise3(i, 3)})`;
      c.beginPath();
      c.ellipse(w * noise3(i * 3.7, 1), h * noise3(i * 5.1, 2), w * 0.3, h * 0.09, 0.3 * i, 0, TAU);
      c.fill();
    }
    c.textBaseline = 'middle';
    c.fillStyle = css('canvas');
    c.textAlign = 'center';
    fitText(c, order ? 'THE LAST RACE' : 'TODAY', w * 0.8, h * 0.17, SHOW);
    c.fillText(order ? 'THE LAST RACE' : 'TODAY', w / 2, h * 0.15);
    c.fillRect(w * 0.1, h * 0.265, w * 0.8, 3);
    (order ?? [0, 1, 2]).forEach((n, i) => {
      const y = h * (0.42 + 0.21 * i);
      c.fillStyle = css(TEAMS[n].color);
      c.beginPath();
      c.arc(w * 0.145, y, h * 0.052, 0, TAU);
      c.fill();
      c.fillStyle = css('canvas');
      c.textAlign = 'left';
      const text = `${order ? `${i + 1}  ` : ''}${TEAMS[n].say}`;
      fitText(c, text, w * 0.68, h * 0.17, READ, 700);
      c.fillText(text, w * 0.23, y + 2);
    });
  };

/** A line over the roof from eave to eave, `off` above the boards. u: 0..1 */
function over(u, off, out = [0, 0]) {
  const n = ROOF.length - 1,
    q = u * n,
    i = Math.min(n - 1, Math.floor(q)),
    f = q - i,
    a = ROOF[i],
    b = ROOF[i + 1],
    l = hypot(b[0] - a[0], b[1] - a[1]);
  let nx = -(b[1] - a[1]) / l,
    ny = (b[0] - a[0]) / l;
  // round the corners a little
  const e = f < 0.5 ? i - 1 : i + 1,
    m = max(0, abs(f - 0.5) * 2 - 0.55) / 0.9;
  if (ROOF[e] && ROOF[e + 1]) {
    const c = ROOF[e],
      d = ROOF[e + 1],
      k = hypot(d[0] - c[0], d[1] - c[1]);
    nx = nx * (1 - m) + (-(d[1] - c[1]) / k) * m;
    ny = ny * (1 - m) + ((d[0] - c[0]) / k) * m;
  }
  out[0] = a[0] + (b[0] - a[0]) * f + nx * off;
  out[1] = a[1] + (b[1] - a[1]) * f + ny * off;
  return out;
}

/** A lamp on a bent arm, as every barn has one over its door. From the wall at z = 0 it reaches out over the snow. */
function gooseneck(k, x, y) {
  if (!k.d) return void bead(k, [x, y, 0.07], 0.021);
  const iron = { kind: 'metal', color: 'iron', snow: 0.2 };
  k.tube([[x, y - 0.012, 0], [x, y + 0.024, 0.014], [x, y + 0.036, 0.046], [x, y + 0.012, 0.07]], 0.0027, { steps: k.d === 2 ? 16 : 6, seg: k.d === 2 ? 8 : 5, ...iron }); // prettier-ignore
  k.at([x, y, 0.072], [-0.3, 0, 0], () => {
    k.lathe([[0.0265, -0.009], [0.023, 0.001], [0.0105, 0.011], [0.0075, 0.017], [0.0001, 0.019]], { seg: k.d === 2 ? 20 : 11, kind: 'metal', color: 'pine', snow: 0.5 }); // prettier-ignore
    k.ball(0.0125, { at: [0, -0.005, 0], sub: 1, kind: 'neon', color: 'lantern', snow: 0 });
  });
}

export function barn(k, i, I) {
  const t = TEAMS[i],
    wall = { kind: 'wood', color: t.wall, grain: 'y', rough: 0.85 },
    white = { kind: 'paint', color: 'canvas' },
    door = { kind: 'paint', color: t.color },
    soft = k.d === 2 ? 0.0012 : 0; // nobody sees the edges of a board from further away
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; // prettier-ignore
  // walls: the gable ends whole, with a door and a loft in the front one
  k.extrude(GABLE, 0.014, {
    at: [0, 0, D - 0.014],
    holes: [rect(-DOOR.w, 0.004, DOOR.w, DOOR.h), rect(-LOFT[2], LOFT[0], LOFT[2], LOFT[1])],
    ...wall,
  });
  k.extrude(GABLE, 0.014, { at: [0, 0, -D], ...wall });
  for (const s of [-1, 1]) k.box(0.014, EAVE + 0.02, D * 2 - 0.02, { at: [s * (W - 0.008), EAVE / 2, 0], bevel: 0, ...wall });
  if (k.d === 2) {
    // battens over the gaps between the boards
    for (let j = -6; j <= 6; j++) {
      const x = j * 0.038,
        top = abs(x) < 0.155 ? 0.545 - (abs(x) / 0.155) * 0.083 : 0.462 - ((abs(x) - 0.155) / 0.095) * 0.172;
      const spans = abs(x) < DOOR.w + 0.012 ? (abs(x) < LOFT[2] + 0.012 ? [[LOFT[1] + 0.02, top]] : [[DOOR.h + 0.07, top]]) : [[0, top]]; // prettier-ignore
      for (const [a, b] of spans) if (b - a > 0.02) k.box(0.007, b - a, 0.004, { at: [x, (a + b) / 2, D + 0.0015], bevel: 0.001, ...wall });
      k.box(0.007, top, 0.004, { at: [x, top / 2, -D - 0.0015], bevel: 0.001, ...wall });
    }
    for (const s of [-1, 1])
      for (let j = -6; j <= 6; j++) k.box(0.004, EAVE, 0.007, { at: [s * (W + 0.0005), EAVE / 2, j * 0.037], bevel: 0.001, ...wall });
  }
  // inside: a floor of straw, a stall, somebody's lantern
  if (k.d) {
    k.box(W * 2 - 0.03, 0.008, D * 2 - 0.03, { at: [0, 0.004, 0], bevel: 0, kind: 'hay', color: 'strawDark', snow: 0 });
    k.box(W * 2 - 0.03, 0.01, D * 2 - 0.03, { at: [0, 0.315, 0], bevel: 0, kind: 'wood', color: 'walnut', snow: 0 });
    for (const y of [0.05, 0.1, 0.15])
      block(k, 0.2, 0.018, 0.01, { at: [0.06, y, -0.06], kind: 'wood', color: 'cedarwood', grain: 'x', bevel: 0.002, snow: 0 });
    post(k, -0.045, -0.06, 0, 0.31, 0.011, { color: 'cedarwood', snow: 0 });
    lantern(k, [-0.02, 0.2, 0.03], 0.066);
    k.tube([[-0.02, 0.255, 0.03], [-0.02, 0.315, 0.03]], 0.0016, { straight: true, seg: 5, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    bale(k, [0.075, 0.008, 0.075], [0, 0.3 + i, 0], 0.13, 0.062, 0.075, i + 3);
    // hay in the loft, as much as fits and a little more
    k.ball(0.052, {
      at: [0, LOFT[0] + 0.022, D - 0.03],
      scale: [0.9, 0.72, 0.9],
      sub: 2,
      lump: { amp: 0.009, freq: 60, seed: i },
      kind: 'hay',
      color: 'straw',
      snow: 0.1,
    });
  } else k.box(DOOR.w * 2, DOOR.h, 0.01, { at: [0, DOOR.h / 2, D - 0.03], bevel: 0, kind: 'wood', color: 'walnut', snow: 0 });
  // two sliding doors on their rail, open
  k.at([0, 0, D + 0.008], null, () => {
    if (k.d)
      k.cyl(0.004, 0.004, 0.47, { at: [0, DOOR.h + 0.014, 0.004], rot: [0, 0, PI / 2], seg: 9, kind: 'metal', color: 'iron', snow: 0.2 });
    for (const s of [-1, 1]) {
      const x = s * (DOOR.w + 0.062),
        w = 0.112,
        h = DOOR.h - 0.004;
      planks(k, { at: [x, h / 2 + 0.006, 0.002], w, h, t: 0.008, n: 4, color: t.color, other: t.color, seed: i + s, kind: 'paint' });
      if (!k.d) continue;
      for (const y of [0.016, h / 2 + 0.006, h - 0.004]) k.box(w, 0.014, 0.004, { at: [x, y, 0.0078], bevel: soft, ...white });
      for (const e of [-1, 1])
        k.box(0.012, h - 0.004, 0.004, { at: [x + e * (w / 2 - 0.006), h / 2 + 0.006, 0.0074], bevel: soft, ...white });
      for (const [a, b] of [[0.016, h / 2], [h / 2 + 0.006, h - 0.006]]) bar(k, [x - s * (w / 2 - 0.01), a, 0.0078], [x + s * (w / 2 - 0.01), b, 0.0078], 0.0034, { ...white, sides: [3, 4, 4] }); // prettier-ignore
      for (const e of [-1, 1])
        k.box(0.01, 0.022, 0.006, { at: [x + e * 0.032, DOOR.h + 0.008, 0.006], bevel: soft, kind: 'metal', color: 'iron', snow: 0 });
    }
    // white boards round the door and the loft, and its name
    if (k.d) {
      for (const s of [-1, 1]) k.box(0.012, DOOR.h, 0.006, { at: [s * (DOOR.w - 0.003), DOOR.h / 2, -0.006], bevel: soft, ...white });
      for (const s of [-1, 1])
        k.box(0.01, LOFT[1] - LOFT[0] + 0.016, 0.006, {
          at: [s * (LOFT[2] + 0.003), (LOFT[0] + LOFT[1]) / 2, -0.005],
          bevel: soft,
          ...white,
        });
      for (const y of [LOFT[0] - 0.004, LOFT[1] + 0.004])
        k.box(LOFT[2] * 2 + 0.016, 0.01, 0.006, { at: [0, y, -0.005], bevel: soft, ...white });
      // the loft door hangs open on its left
      k.at([-LOFT[2] - 0.006, (LOFT[0] + LOFT[1]) / 2, 0], [0, -0.5, 0], () => planks(k, { at: [-0.04, 0, 0], w: 0.08, h: LOFT[1] - LOFT[0], t: 0.006, n: 3, color: t.color, other: t.color, seed: 4, kind: 'paint' })); // prettier-ignore
    }
    sign(k, { at: [0, DOOR.h + 0.047, 0.006], w: 0.26, h: 0.048, t: 0.008, ink: I.name(i), color: t.color, frame: 'canvas' });
    gooseneck(k, 0.1, 0.4);
    if (k.d) {
      // the beam that lifts the hay
      block(k, 0.014, 0.016, 0.12, { at: [0, 0.503, 0.03], kind: 'wood', color: 'walnut', grain: 'z', bevel: 0.002 });
      k.cyl(0.011, 0.011, 0.007, { at: [0, 0.484, 0.074], rot: [0, 0, PI / 2], seg: 12, kind: 'metal', color: 'iron', snow: 0 });
      k.tube([[0.009, 0.484, 0.074], [0.01, 0.4, 0.076], [0.007, 0.345, 0.074]], 0.0019, { steps: 5, seg: 5, kind: 'straw', color: 'canvasDark', snow: 0 }); // prettier-ignore
      k.tube([[0.007, 0.345, 0.074], [0.016, 0.337, 0.074], [0.012, 0.325, 0.074], [0.001, 0.33, 0.074]], 0.0022, { steps: 7, seg: 5, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    }
  });
  // roof: boards, and what the winter has put on them
  const inner = [...ROOF].reverse().map(([x, y]) => [x * 0.985, y - 0.015]);
  k.extrude([...ROOF, ...inner], D * 2 + 0.09, { kind: 'wood', color: 'walnut', grain: 'z' });
  if (k.d) {
    const q = [0, 0];
    for (const z of [D + 0.046]) for (let j = 0; j < 4; j++) bar(k, [...ROOF[j].map((v, a) => (a ? v - 0.008 : v)), z], [...ROOF[j + 1].map((v, a) => (a ? v - 0.008 : v)), z], 0.0085, { ...white, sides: [3, 4, 4] }); // prettier-ignore
    over(0.5, 0, q);
  }
  const p = [0, 0];
  k.sheet(
    (u, v) => {
      const e = (1 - abs(2 * u - 1) ** 9) ** 0.5 * (1 - abs(2 * v - 1) ** 9) ** 0.5,
        z = (0.5 - v) * (D * 2 + 0.082),
        // it has begun to slide on the steep part
        slip = 0.03 * noise3(z * 9, i * 7, u > 0.5 ? 3 : 8),
        uu = clamp(0.5 + (u - 0.5) * (1 - slip));
      over(uu, 0.001 + e * (0.026 + 0.02 * noise3(u * 7, z * 7, i * 3.3)) * (0.75 + 0.5 * sin(u * PI)), p);
      return [p[0], p[1], z];
    },
    [8, 20, 44][k.d],
    [1, 5, 16][k.d],
    { kind: 'snow', color: 'snow', exact: true, aux: () => 0.12 }, // prettier-ignore
  );
  for (const s of [-1, 1]) icicles(k, [s * 0.286, 0.25, D + 0.02], [s * 0.286, 0.25, -D], 9, 0.038, i * 2 + s);
}

export function yard(k, I, ground) {
  const put = (x, z, up = 0) => [x, ground(x, z) + up, z];
  ROW.forEach((r, i) => k.at([r.x, ground(r.x, r.z + 0.1) - 0.006, r.z], [0, r.h, 0], () => barn(k, i, I)));
  // rails between the barns, and a gate that nobody closes
  for (const [x0, x1, z] of [[-0.365, -0.265, 0.17], [0.265, 0.365, 0.15]]) for (const y of k.d ? [0.05, 0.105, 0.16] : [0.11]) bar(k, put(x0, z, y), put(x1, z, y), 0.008, { kind: 'wood', color: 'board', grain: 'y' }); // prettier-ignore
  // hay
  bale(k, put(-0.31, 0.36), [0, 0.2, 0], 0.2, 0.09, 0.11, 1);
  bale(k, put(-0.33, 0.47), [0, 0.32, 0], 0.2, 0.09, 0.11, 2);
  bale(k, put(-0.31, 0.41, 0.087), [0, -0.25, 0], 0.2, 0.09, 0.11, 3);
  cap(k, put(-0.31, 0.41, 0.175), 0.085, 0.042, 0.016, { rot: [0, -0.25, 0] });
  // the trough, with a hole in the ice
  k.at(put(0.33, 0.37), [0, 0.1, 0], () => {
    for (const s of [-1, 1])
      planks(k, {
        at: [0, 0.042, s * 0.05],
        rot: [s * 0.16, 0, 0],
        w: 0.27,
        h: 0.08,
        t: 0.01,
        n: 2,
        along: 'x',
        color: 'cedarwood',
        seed: s + 3,
      });
    for (const s of [-1, 1]) block(k, 0.011, 0.08, 0.1, { at: [s * 0.128, 0.042, 0], kind: 'wood', color: 'cedarwood', bevel: 0.002 });
    k.box(0.246, 0.006, 0.1, { at: [0, 0.064, 0], bevel: 0, kind: 'ice', color: 'ice', snow: 0.25 });
    if (k.d) for (const s of [-1, 1]) k.box(0.02, 0.014, 0.13, { at: [s * 0.1, 0.004, 0], bevel: 0.002, kind: 'wood', color: 'walnut' });
  });
  if (k.d) {
    // a wheel that is waiting for its wagon
    wagonWheel(k, 0.105, { at: put(-0.168, 0.266, 0.1), rot: [-0.2, 0.06, 0.3], n: 12, color: TEAMS[1].color });
    sack(k, put(0.335, 0.235), [0, 0.3, 0], 0.075, {});
    sack(k, put(0.41, 0.262), [0, -0.4, 0.1], 0.072, { color: 'canvas' });
    crate(k, put(0.9, 0.24), [0, -0.3, 0], 0.13, 0.09, 0.09, { seed: 5 });
    // a fork in the snow, a horse collar on a peg
    const f = put(-0.16, 0.42);
    k.at([f[0], f[1] - 0.01, f[2]], [0.12, 0.3, -0.16], () => {
      k.cyl(0.0042, 0.0038, 0.21, { at: [0, 0.155, 0], seg: 7, kind: 'wood', color: 'board', grain: 'y', snow: 0 });
      for (const s of [-1, 0, 1]) k.tube([[0, 0.055, 0], [s * 0.016, 0.045, 0.002], [s * 0.017, 0, 0.006]], 0.0018, { steps: 5, seg: 5, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    });
    for (const [x, z, c] of [[-0.262, 0.275, 'leather'], [0.86, 0.29, 'leatherDark']]) k.at(put(x, z, 0.19), [0.08, 0, 0], () => k.tube(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return [sin(a) * 0.026, cos(a) * 0.036, 0]; }), 0.0085, { closed: true, steps: 18, seg: 8, kind: 'leather', color: c, snow: 0.3 })); // prettier-ignore
  }
  // straw on the way out
  if (k.d === 2) {
    const r = rng('barns:straw');
    for (let i = 0; i < 260; i++) {
      const b = ROW[i % 3],
        x = b.x + r.range(-0.16, 0.16) * (1 + 0.6 * r()),
        z = b.z + 0.26 + 0.42 * r() * r();
      k.cyl(0.0012, 0.0008, r.range(0.02, 0.05), { at: [x, ground(x, z) + 0.004, z], rot: [PI / 2 + r.range(-0.16, 0.16), r() * TAU, 0], seg: 3, open: true, kind: 'straw', color: r() < 0.5 ? 'strawDark' : 'straw', snow: 0 }); // prettier-ignore
    }
  }
  heap(k, HORN[0], HORN[1], 0.08, 0.07, 0.03, ground);
}
/** The top of the middle barn, where a horse turns with the wind (wagons-show.js), seen from the anchor. */
export const TOP = [ROW[1].x, 0.585, ROW[1].z + 0.12];
/** That horse: iron, cut out of a sheet. It looks along +x, and turns about its rod. */
export function vane(k) {
  k.cyl(0.0035, 0.003, 0.12, { at: [0, 0.05, 0], seg: k.d ? 7 : 11, kind: 'metal', color: 'iron', snow: 0 });
  k.at([-0.062, 0.1, -0.0025], null, () => k.extrude(RUNNING.map(([x, y]) => [x * 0.125, y * 0.125]), 0.005, { kind: 'metal', color: 'iron', snow: 0.4 })); // prettier-ignore
  if (!k.d) return;
  bar(k, [-0.06, 0.062, 0], [0.066, 0.062, 0], 0.0022, {});
  k.cyl(0, 0.008, 0.02, { at: [0.072, 0.062, 0], rot: [0, 0, -PI / 2], seg: 8, kind: 'metal', color: 'iron', snow: 0 });
}
/** The outline of a horse in a hurry, in a square of 1, nose at the right. */
const RUNNING = [[0.0, 0.62], [0.13, 0.66], [0.24, 0.6], [0.45, 0.58], [0.6, 0.62], [0.72, 0.8], [0.78, 0.92], [0.82, 0.84], [0.97, 0.7], [0.94, 0.64], [0.83, 0.68], [0.75, 0.52], [0.78, 0.42], [0.96, 0.4], [0.99, 0.24], [0.92, 0.25], [0.88, 0.33], [0.68, 0.32], [0.45, 0.32], [0.3, 0.3], [0.16, 0.2], [0.0, 0.0], [-0.04, 0.05], [0.07, 0.24], [0.15, 0.38], [0.12, 0.5], [0.0, 0.54]].reverse(); // prettier-ignore

/** A bulb horn on a post: brass bell, black rubber. Its bell looks along +z. */
export function horn(k, I) {
  post(k, 0, 0, -0.03, 0.265, 0.013, { color: 'cedarwood' });
  lantern(k, [0, 0.264, 0], 0.062); // so that it is found at night
  k.at([0.0, 0.222, 0.022], [-0.12, 0, 0], () => {
    k.lathe([[0.006, -0.03], [0.0068, 0.02], [0.009, 0.045], [0.0155, 0.068], [0.031, 0.086], [0.0325, 0.088], [0.03, 0.088], [0.012, 0.066], [0.0001, 0.05]], { rot: [PI / 2, 0, 0], seg: 22, kind: 'metal', color: 'brass', rough: 0.25, snow: 0.2 }); // prettier-ignore
    k.cyl(0.0115, 0.0115, 0.012, { at: [0, 0, -0.026], rot: [PI / 2, 0, 0], seg: 12, kind: 'metal', color: 'brass', snow: 0 });
    k.box(0.018, 0.02, 0.02, { at: [0, -0.008, 0.0], bevel: 0.002, kind: 'metal', color: 'iron', snow: 0 });
  });
  k.at([0, 0.128, 0.018], [-0.06, 0, 0.015], () =>
    block(k, 0.118, 0.074, 0.008, { bevel: 0.002, kind: 'paint', color: 'canvas', ink: I.horn, snow: 0.2 }),
  );
}

/** Black rubber, where it sits on the horn: a hand can close round it. */
export const BULB = [0, 0.222, 0.022];
export const bulb = (k) =>
  k.at(null, [-0.12, 0, 0], () =>
    k.ball(0.0225, { at: [0, 0, -0.05], scale: [0.92, 0.92, 1.2], sub: 2, kind: 'leather', color: 'ink', snow: 0.3 }),
  );

/** The easel under the slate; the slate itself is a picture that changes (barns.piece.js). */
export function easel(k) {
  for (const s of [-1, 1]) bar(k, [s * 0.075, -0.02, 0.012], [s * 0.05, 0.3, -0.02], 0.0065, { kind: 'wood', color: 'cedarwood' });
  bar(k, [0, -0.02, -0.11], [0, 0.29, -0.022], 0.0055, { kind: 'wood', color: 'cedarwood' });
  k.at([0, 0.188, 0.0], [-0.1, 0, 0], () => {
    block(k, 0.178, 0.178, 0.01, { kind: 'wood', color: 'walnut', bevel: 0.002, snow: 0.4 });
    for (const s of [-1, 1]) {
      block(k, 0.19, 0.012, 0.016, { at: [0, s * 0.088, 0.002], kind: 'wood', color: 'board', grain: 'x', bevel: 0.002 });
      block(k, 0.012, 0.176, 0.016, { at: [s * 0.088, 0, 0.002], kind: 'wood', color: 'board', grain: 'y', bevel: 0.002 });
    }
    cap(k, [0, 0.094, 0.002], 0.09, 0.008, 0.012);
  });
}
