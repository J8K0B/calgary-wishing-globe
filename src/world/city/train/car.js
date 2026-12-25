// The three cars of the CTrain, white and red, chunky as a toy, with everybody in them. One skinned mesh: every car is a bone, and so are its doors.
//
// Model space at rest: car 0 leads, all of them stand on y = 0 (the top of the rails) along z, noses toward +z, the middle one at the origin.
import { mixColor } from '../../../core/kit.js';
import { READ } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { TAU, rng } from '../../../core/random.js';
import { lookOf } from '../../people/looks.js';
import { person } from '../../people/people.js';

const { sin, cos, PI, abs, sign } = Math;
/** Half a car: its length, its width. From middle to middle; the floor, the sill, the top of the windows, the roof; the doors: where, and half their width. */
export const CAR = {
  l: 0.4,
  w: 0.13,
  pitch: 0.83,
  floor: 0.085,
  sill: 0.168,
  head: 0.275,
  eaves: 0.318,
  roof: 0.362,
  door: 0.18,
  half: 0.052,
};
export const CARS = 3;
const C = CAR,
  WHITE = 'canvas',
  RED = 'signal',
  body = (color, o) => ({ kind: 'lacquer', color, snow: 0, ...o });

export const BONES = Object.fromEntries(
  Array.from({ length: CARS }, (_, i) => i).flatMap((i) => {
    const z = (1 - i) * C.pitch;
    return [
      [`car${i}`, [null, [0, 0, z]]],
      // leaves that slide forward, leaves that slide back, and the lights of the holidays
      [`fore${i}`, [`car${i}`, [0, 0, z]]],
      [`back${i}`, [`car${i}`, [0, 0, z]]],
      [`fest${i}`, [`car${i}`, [0, 0, z]]],
    ];
  }),
);
/** Everything drawn in fn belongs to one bone. */
export function onBone(k, bone, fn) {
  const { emit } = k;
  k.emit = (raw, o) => emit.call(k, raw, { ...o, bone });
  try {
    fn();
  } finally {
    delete k.emit;
  }
}

/** The outline of a car seen from the front, from the left sill over the roof to the right one. */
const HULL = [
  [-C.w, C.floor - 0.03],
  [-C.w, C.eaves],
  [-C.w * 0.86, C.eaves + 0.03],
  [-C.w * 0.5, C.roof],
  [C.w * 0.5, C.roof],
  [C.w * 0.86, C.eaves + 0.03],
  [C.w, C.eaves],
  [C.w, C.floor - 0.03],
];
/** A strip of hull between two places along the car, from corner a to corner b of the outline. */
function skin(k, a, b, z0, z1, o, inset = 0) {
  const raw = { p: [], n: [], g: [], i: [] };
  let run = 0;
  for (let j = a; j < b; j++) {
    const [x0, y0] = HULL[j],
      [x1, y1] = HULL[j + 1],
      l = Math.hypot(x1 - x0, y1 - y0),
      nx = -(y1 - y0) / l,
      ny = (x1 - x0) / l,
      n = raw.p.length / 3;
    for (const z of [z1, z0])
      for (const [x, y, g] of [
        [x0, y0, 0],
        [x1, y1, l],
      ]) {
        raw.p.push(x - nx * inset, y - ny * inset, z);
        raw.n.push(nx, ny, 0);
        raw.g.push(z, run + g);
      }
    raw.i.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    run += l;
  }
  k.emit(raw, o);
}

/** Somebody on a seat, as large as a thumbnail. */
function rider(k, seed, at, h, sitting) {
  if (k.d === 2) {
    k.d = 1;
    person(k, { at: [at[0], at[1] - (sitting ? 0.044 : 0), at[2]], h, scale: 0.47, seed, as: seed % 5 === 1 ? 'western' : seed % 7 === 3 ? 'fan' : 'winter', move: sitting ? 'sit' : 'stand', t: seed, o: sitting ? { h: 0.17 } : undefined }); // prettier-ignore
    k.d = 2;
    return;
  }
  const look = lookOf(seed, 'winter'),
    y = at[1] + (sitting ? 0.035 : 0.075);
  k.cyl(0.021, 0.013, 0.062, { at: [at[0], y + 0.03, at[2]], seg: 9, open: true, kind: 'cloth', color: look.topColor, snow: 0 });
  k.ball(0.0165, { at: [at[0], y + 0.076, at[2]], sub: 1, kind: 'skin', color: look.skin, snow: 0 });
  k.ball(0.0172, { at: [at[0], y + 0.083, at[2] - 0.002 * sign(cos(h))], scale: [1, 0.8, 1], sub: 1, kind: 'cloth', color: look.hatColor ?? look.hair, snow: 0 }); // prettier-ignore
}

/** Where the walls are open: [from, to] along the car, seen from its middle. */
const PANES = [
  [-0.33, -0.244],
  [-0.115, -0.004],
  [0.004, 0.115],
  [0.244, 0.33],
];

function side(k, s) {
  const { d } = k,
    x = s * C.w,
    white = body(WHITE),
    t = 0.008, // thickness of a wall
    wall = (z0, z1, y0, y1, o) => k.box(t, y1 - y0, z1 - z0, { at: [x - (s * t) / 2, (y0 + y1) / 2, (z0 + z1) / 2], bevel: 0, ...o });
  if (!d) {
    wall(-C.l, C.l, C.floor - 0.03, C.eaves, white);
    k.quad(2 * C.l - 0.12, C.head - C.sill, { at: [x + s * 0.002, (C.sill + C.head) / 2, 0], rot: [0, (s * PI) / 2, 0], kind: 'window', color: mixColor('window', 'slate', 0.35), snow: 0 }); // prettier-ignore
    k.quad(2 * C.l - 0.02, 0.022, { at: [x + s * 0.002, C.floor + 0.012, 0], rot: [0, (s * PI) / 2, 0], ...body(RED) });
    for (const q of [-1, 1]) k.quad(0.1, 0.2, { at: [x + s * 0.003, 0.185, q * C.door], rot: [0, (s * PI) / 2, 0], ...body(RED) });
    return;
  }
  const { door, half } = C,
    doors = [-1, 1].map((q) => [q * door - half, q * door + half]);
  // below the windows, above them, and what stands between them
  for (const [a, b] of [
    [-C.l, doors[0][0]],
    [doors[0][1], doors[1][0]],
    [doors[1][1], C.l],
  ]) {
    wall(a, b, C.floor - 0.03, C.floor + 0.022, body(RED));
    wall(a, b, C.floor + 0.022, C.sill, white);
  }
  wall(-C.l, C.l, C.head, C.eaves, white);
  let from = -C.l;
  for (const [a, b] of [...PANES, ...doors].sort((p, q) => p[0] - q[0])) {
    if (a - from > 0.001) wall(from, a, C.sill, C.head, white);
    from = b;
  }
  wall(from, C.l, C.sill, C.head, white);
  // the line over the windows
  k.box(0.003, 0.012, 2 * C.l - 0.03, { at: [x + s * 0.001, C.eaves - 0.018, 0], bevel: 0, ...body(RED) });
  if (d < 2) return;
  for (const [a, b] of PANES) {
    // rubber round the panes, and a bar across
    for (const y of [C.sill, C.head])
      k.box(0.005, 0.005, b - a, { at: [x + s * 0.001, y, (a + b) / 2], bevel: 0, kind: 'leather', color: 'ink', snow: 0 });
    for (const z of [a, b])
      k.box(0.005, C.head - C.sill, 0.005, {
        at: [x + s * 0.001, (C.sill + C.head) / 2, z],
        bevel: 0,
        kind: 'leather',
        color: 'ink',
        snow: 0,
      });
    k.box(0.0035, 0.003, b - a, { at: [x, C.head - 0.026, (a + b) / 2], bevel: 0, kind: 'metal', color: 'silver', snow: 0 });
  }
  for (const q of doors)
    for (const z of q) k.box(0.011, C.eaves - C.floor + 0.002, 0.005, { at: [x - s * 0.003, (C.floor + C.eaves) / 2, z], bevel: 0, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
}

/** Two leaves in every doorway: the forward one slides forward, the other one back. */
function leaves(k, dir) {
  const { d } = k,
    { door, half } = C;
  if (!d) return;
  for (const s of [-1, 1])
    for (const q of [-1, 1])
      k.at([s * (C.w + 0.0035), 0, q * door + (dir * half) / 2], () => {
        const w = half - 0.0015,
          y0 = C.floor - 0.004,
          y1 = C.head + 0.004;
        // a pane in a red frame
        if (d === 1) {
          const strip = (h, l, y, z) => k.quad(l, h, { at: [s * 0.0025, y, z], rot: [0, (s * PI) / 2, 0], ...body(RED) });
          strip(0.07, w, y0 + 0.035, 0);
          strip(0.014, w, y1 - 0.007, 0);
          for (const z of [-1, 1]) strip(y1 - y0, 0.009, (y0 + y1) / 2, z * (w / 2 - 0.0045));
          return;
        }
        k.box(0.005, 0.07, w, { at: [0, y0 + 0.035, 0], bevel: 0, ...body(RED) });
        k.box(0.005, 0.014, w, { at: [0, y1 - 0.007, 0], bevel: 0, ...body(RED) });
        for (const z of [-1, 1]) k.box(0.005, y1 - y0, 0.009, { at: [0, (y0 + y1) / 2, z * (w / 2 - 0.0045)], bevel: 0, ...body(RED) });
        k.box(0.0025, y1 - y0 - 0.02, 0.0025, { at: [0, (y0 + y1) / 2, (-dir * w) / 2], bevel: 0, kind: 'leather', color: 'ink', snow: 0 });
        k.ball(0.0035, { at: [s * 0.003, y0 + 0.062, -dir * (w / 2 - 0.006)], sub: 1, kind: 'neon', color: 'neonGreen' });
      });
}

function inside(k, i) {
  const { d } = k,
    r = rng(`ctrain:${i}`),
    x = C.w - 0.008;
  // floor, ceiling with a line of light, seats along the windows
  k.quad(2 * x, 2 * C.l - 0.02, { at: [0, C.floor, 0], rot: [-PI / 2, 0, 0], kind: 'leather', color: 'slate', snow: 0 });
  k.quad(2 * x, 2 * C.l - 0.02, { at: [0, C.eaves - 0.004, 0], rot: [PI / 2, 0, 0], kind: 'paint', color: WHITE, snow: 0 });
  k.box(0.05, 0.004, 2 * C.l - 0.12, { at: [0, C.eaves - 0.007, 0], bevel: 0, kind: 'neon', color: 'window' });
  const seat = (s, z, h) => {
    k.at([s * 0.076, C.floor, z], [0, h, 0], () => {
      k.box(0.072, 0.012, 0.046, { at: [0, 0.044, 0.004], bevel: d === 2 ? 0.003 : 0, kind: 'cloth', color: 'denim', snow: 0 });
      k.box(0.072, 0.062, 0.01, {
        at: [0, 0.076, -0.021],
        rot: [-0.12, 0, 0],
        bevel: d === 2 ? 0.003 : 0,
        kind: 'cloth',
        color: 'denim',
        snow: 0,
      });
      if (d === 2) k.cyl(0.007, 0.009, 0.04, { base: true, seg: 8, kind: 'metal', color: 'steel', snow: 0 });
    });
  };
  let n = 0;
  for (const s of [-1, 1])
    for (const [z, h] of [
      [-0.3, 0],
      [-0.075, PI],
      [0.075, 0],
      [0.3, PI],
    ]) {
      if (i !== 1 && abs(z) > 0.2 && sign(z) === (i ? -1 : 1)) continue; // the driver sits there
      seat(s, z, h);
      if (r() < 0.62) rider(k, 100 + i * 20 + n, [s * 0.078, C.floor, z], h, true);
      n++;
    }
  for (const q of [-1, 1]) {
    if (i === CARS - 1 && q < 0) continue; // here the visitor gets in
    k.cyl(0.0032, 0.0032, C.eaves - C.floor, {
      at: [0.012 * q, (C.floor + C.eaves) / 2, q * C.door],
      seg: 6,
      open: true,
      kind: 'metal',
      color: 'amber',
      snow: 0,
    });
    if (r() < 0.7) rider(k, 160 + i * 20 + q, [0.012 * q - 0.036, C.floor, q * C.door + 0.012], r() * TAU, false);
  }
}

/** The end of a car. face: the nose of the train; else the gangway to the next car. */
function end(k, i, dir, face) {
  const { d } = k,
    rot = [0, dir > 0 ? 0 : PI, 0];
  k.at([0, 0, 0], rot, () => {
    const outline = HULL.slice();
    if (!face) {
      k.extrude([...outline].reverse(), 0.006, { at: [0, 0, C.l - 0.003], ...body(WHITE) });
      if (!d) return;
      k.box(0.1, 0.2, 0.034, { at: [0, C.floor + 0.09, C.l + 0.014], bevel: 0, kind: 'leather', color: 'ink', snow: 0.3 });
      return;
    }
    // a nose: the outline shrinks and leans back, a dark mask with the window in it, red below
    const zs = d === 2 ? [0, 0.4, 0.75, 1] : [0, 1],
      ring = (u) => {
        const f = 1 - 0.14 * u * u,
          z = C.l - 0.03 + 0.062 * sin((u * PI) / 2);
        return outline.map(([x, y]) => [
          x * f,
          C.floor - 0.03 + (y - C.floor + 0.03) * (1 - 0.1 * u * u),
          z - 0.03 * u * ((y - C.floor) / 0.28) ** 2,
        ]);
      };
    for (let j = 0; j < zs.length - 1; j++) {
      const a = ring(zs[j]),
        b = ring(zs[j + 1]);
      const raw = { p: [], n: [], g: [], i: [] };
      for (let q = 0; q < a.length - 1; q++) {
        const n = raw.p.length / 3,
          [p0, p1, p2] = [a[q], a[q + 1], b[q]],
          ux = p1[0] - p0[0],
          uy = p1[1] - p0[1],
          uz = p1[2] - p0[2],
          vx = p2[0] - p0[0],
          vy = p2[1] - p0[1],
          vz = p2[2] - p0[2],
          N = [vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux],
          l = Math.hypot(...N) || 1;
        for (const v of [a[q], a[q + 1], b[q], b[q + 1]]) {
          raw.p.push(...v);
          raw.n.push(N[0] / l, N[1] / l, N[2] / l);
          raw.g.push(v[2], v[1]);
        }
        raw.i.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
      k.emit(raw, body(WHITE, { tint: (x, y) => (y < C.floor + 0.024 ? RED : WHITE) }));
    }
    const F = ring(1),
      cap = { p: [], n: [], g: [], i: [] };
    for (const v of F) {
      cap.p.push(...v);
      cap.n.push(0, 0.12, 0.99);
      cap.g.push(v[0], v[1]);
    }
    for (let q = 1; q < F.length - 1; q++) cap.i.push(0, q + 1, q);
    k.emit(cap, body(RED));
    const zAt = (y) => C.l + 0.032 - 0.03 * ((y - C.floor) / 0.28) ** 2,
      face3 = (w0, w1, y0, y1, up, o) => k.sheet((u, v) => { const y = y0 + (y1 - y0) * v; return [(u - 0.5) * (w0 + (w1 - w0) * v), y, zAt(y) + up]; }, 1, d === 2 ? 5 : 2, { exact: true, snow: 0, ...o }); // prettier-ignore
    face3(0.2, 0.16, 0.152, 0.318, 0.003, body('ink', { rough: 0.2 }));
    face3(0.172, 0.142, 0.172, 0.272, 0.0045, { kind: 'window', color: mixColor('window', 'denim', 0.55) });
    if (d) {
      // the board over the window says where it goes
      face3(0.12, 0.116, 0.283, 0.304, 0.005, { kind: 'neon', color: 'amber', aux: 0 });
      // the driver, who has seen it all and still likes this bit
      if (dir > 0) {
        k.ball(0.016, {
          at: [0.035, 0.222, C.l + 0.0145],
          scale: [0.9, 1.1, 0.4],
          sub: d === 2 ? 3 : 1,
          kind: 'skin',
          color: lookOf(77 + i, 'crew').skin,
          snow: 0,
        });
        k.cyl(0.026, 0.015, 0.034, {
          at: [0.035, 0.19, C.l + 0.0165],
          scale: [1, 1, 0.4],
          seg: 12,
          kind: 'cloth',
          color: 'denim',
          snow: 0,
        });
        k.ball(0.0172, {
          at: [0.035, 0.2315, C.l + 0.0125],
          scale: [0.95, 0.7, 0.45],
          sub: d === 2 ? 3 : 1,
          kind: 'cloth',
          color: 'ink',
          snow: 0,
        });
      }
      for (const s of [-1, 1]) {
        k.ball(0.0115, {
          at: [s * 0.082, 0.118, C.l + 0.0285],
          scale: [1.25, 0.9, 0.55],
          sub: 2,
          kind: 'neon',
          color: dir > 0 ? 'window' : 'neonRed',
        });
        k.ball(0.007, {
          at: [s * 0.057, 0.115, C.l + 0.0305],
          scale: [1.2, 0.9, 0.5],
          sub: 1,
          kind: 'neon',
          color: dir > 0 ? 'neonRed' : 'window',
          aux: 1,
        });
      }
      k.box(0.07, 0.018, 0.03, { at: [0, 0.052, C.l + 0.022], bevel: 0.003, kind: 'metal', color: 'iron', snow: 0.4 });
    }
    // from inside one looks out through a frame
    if (d === 2) {
      const hole = [[-0.094, 0.135], [-0.106, 0.15], [-0.106, 0.29], [-0.09, 0.314], [0.09, 0.314], [0.106, 0.29], [0.106, 0.15], [0.094, 0.135]]; // prettier-ignore
      k.extrude([...outline].reverse().map(([x, y]) => [x * 0.95, y * 0.985 + 0.001]), 0.006, { at: [0, 0, C.l - 0.022], holes: [hole], ...body(mixColor(WHITE, 'steel', 0.4)) }); // prettier-ignore
      k.tube([[-0.11, 0.142, C.l - 0.034], [0.11, 0.142, C.l - 0.034]], 0.004, { straight: true, seg: 8, kind: 'metal', color: 'amber', snow: 0 }); // prettier-ignore
    }
    if (d === 2 && dir > 0) k.tube([[0.03, 0.176, C.l + 0.0355], [-0.008, 0.235, C.l + 0.0265]], 0.0016, { straight: true, seg: 5, kind: 'leather', color: 'ink', snow: 0 }); // prettier-ignore
  });
}

function under(k) {
  const { d } = k,
    iron = { kind: 'metal', color: 'iron', snow: 0 };
  if (!d) {
    k.box(0.18, 0.055, 0.7, { at: [0, 0.03, 0], bevel: 0, kind: 'paint', color: 'ink', snow: 0 });
    return;
  }
  k.box(0.2, 0.03, 0.74, { at: [0, C.floor - 0.026, 0], bevel: 0, kind: 'paint', color: 'ink', snow: 0 });
  for (const z of [-0.25, 0.25]) {
    k.box(0.13, 0.022, 0.15, { at: [0, 0.034, z], bevel: 0, ...iron });
    for (const q of [-0.05, 0.05])
      for (const s of [-1, 1]) {
        k.cyl(0.028, 0.028, 0.012, {
          at: [s * 0.062, 0.028, z + q],
          rot: [0, 0, PI / 2],
          seg: d === 2 ? 18 : 12,
          kind: 'metal',
          color: 'steel',
          snow: 0,
        });
        if (d === 2) k.cyl(0.009, 0.009, 0.016, { at: [s * 0.064, 0.028, z + q], rot: [0, 0, PI / 2], seg: 8, ...iron });
      }
    // what winter has thrown up against it
    if (d === 2) for (const s of [-1, 1]) k.box(0.02, 0.03, 0.17, { at: [s * 0.085, 0.052, z], bevel: 0.006, kind: 'snow', color: 'snow' });
  }
}

function roof(k, i) {
  const { d } = k;
  // blown clean, more or less: from the Tower one sees it as a grey ribbon with a white hem
  skin(
    k,
    2,
    5,
    -C.l + (i === 2 ? 0.03 : 0.003),
    C.l - (i === 0 ? 0.03 : 0.003),
    body(mixColor('slate', 'steel', 0.45), { rough: 0.5, snow: 0.38 }),
  );
  skin(k, 1, 2, -C.l + (i === 2 ? 0.03 : 0.003), C.l - (i === 0 ? 0.03 : 0.003), body(WHITE, { snow: 0.3 }));
  skin(k, 5, 6, -C.l + (i === 2 ? 0.03 : 0.003), C.l - (i === 0 ? 0.03 : 0.003), body(WHITE, { snow: 0.3 }));
  if (!d) return;
  for (const z of i === 1 ? [-0.2, 0.2] : [i ? -0.12 : 0.12]) {
    k.box(0.13, 0.022, 0.17, { at: [0, C.roof + 0.008, z], bevel: d === 2 ? 0.005 : 0, kind: 'metal', color: 'silver', snow: 0.8 });
    if (d === 2)
      for (let j = -2; j <= 2; j++)
        k.box(0.1, 0.002, 0.006, { at: [0, C.roof + 0.0198, z + j * 0.026], bevel: 0, kind: 'paint', color: 'ink', snow: 0.4 });
  }
  if (i === 1) return;
  // the arm that takes its power from the wire
  const z = i ? 0.12 : -0.12,
    s = i ? -1 : 1,
    H = 0.443,
    red = { kind: 'metal', color: 'barn', snow: 0 };
  k.box(0.1, 0.01, 0.09, { at: [0, C.roof + 0.008, z], bevel: 0, kind: 'metal', color: 'iron', snow: 0.5 });
  for (const q of [-1, 1]) {
    k.tube([[q * 0.03, C.roof + 0.01, z - s * 0.03], [q * 0.024, (C.roof + H) / 2 + 0.004, z + s * 0.055], [q * 0.03, H, z - s * 0.012]], 0.0028, { straight: true, seg: 5, ...red }); // prettier-ignore
  }
  k.box(0.12, 0.004, 0.014, { at: [0, H, z - s * 0.012], bevel: 0, kind: 'metal', color: 'steel', snow: 0 });
}

/** Lights along the eaves and round the nose, for the nights on which it dresses up. */
function festive(k, i) {
  const { d } = k;
  if (!d) return;
  const HUES = ['neonRed', 'neonGreen', 'amber', 'neonBlue'],
    n = d === 2 ? 17 : 9,
    // so small and so bright that nobody counts their corners
    bulb = (r, o) => (d === 2 ? k.ball(r, { sub: 0, ...o }) : k.box(r * 1.7, r * 1.7, r * 1.7, { bevel: 0, ...o }));
  for (const s of [-1, 1]) {
    for (let j = 0; j < n; j++) {
      const z = -C.l + 0.03 + ((2 * C.l - 0.06) * j) / (n - 1);
      bulb(0.0085, { at: [s * (C.w + 0.006), C.eaves + 0.012 - 0.008 * sin((j % 4) * (PI / 4)), z], kind: 'neon', color: HUES[(j + i) % 4], aux: 0.25, phase: ((j * 0.37 + i * 0.2) % 1) }); // prettier-ignore
      if (j % 2) bulb(0.0073, { at: [s * (C.w + 0.007), C.floor + 0.026, z], kind: 'neon', color: HUES[(j + i + 2) % 4], aux: 0.25, phase: ((j * 0.53) % 1) }); // prettier-ignore
    }
    if (d === 2)
      k.box(0.0018, 0.0018, 2 * C.l - 0.06, {
        at: [s * (C.w + 0.003), C.eaves + 0.016, 0],
        bevel: 0,
        kind: 'leather',
        color: 'pine',
        snow: 0,
      });
  }
  if (i === 1) return;
  // a wreath on the nose
  const f = i ? -1 : 1;
  k.at([0, 0.133, f * (C.l + 0.034)], [0, i ? PI : 0, 0], () => {
    k.tube(Array.from({ length: 12 }, (_, j) => [sin((j / 12) * TAU) * 0.032, cos((j / 12) * TAU) * 0.032, 0]), 0.0105, { closed: true, seg: 7, steps: 22, kind: 'leaf', color: 'pine', snow: 0.4 }); // prettier-ignore
    k.ball(0.0085, { at: [0, -0.032, 0.0095], scale: [1.7, 0.9, 0.6], sub: 2, kind: 'cloth', color: 'signal', snow: 0 });
    for (let j = 0; j < 6; j++) bulb(0.005, { at: [sin((j / 6) * TAU + 0.4) * 0.032, cos((j / 6) * TAU + 0.4) * 0.032, 0.01], kind: 'neon', color: j % 2 ? 'amber' : 'neonRed', aux: 0.2 }); // prettier-ignore
  });
}

/** The sides say what it is. */
function writing(k, ctx) {
  const ink = ctx.ink.region('ctrain', 160, 32, (c, { w, h }) => {
    c.fillStyle = css('signal');
    c.font = `italic 700 ${h * 0.84}px ${READ}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('CTrain', w / 2, h * 0.52);
  });
  for (const s of [-1, 1]) k.quad(0.13, 0.026, { at: [s * (C.w + 0.0012), 0.138, 0], rot: [0, (s * PI) / 2, 0], ...body(WHITE), ink });
}

/** B: the numbers of the bones. Made ahead of time in the workshop, nobody gives them: then they are what BONES says. */
export function build(k, B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])), ctx) {
  for (let i = 0; i < CARS; i++) {
    const [, [, , z]] = BONES[`car${i}`];
    k.at([0, 0, z], () => {
      onBone(k, B[`car${i}`], () => {
        under(k);
        side(k, -1);
        side(k, 1);
        roof(k, i);
        if (k.d) inside(k, i);
        end(k, i, 1, i === 0);
        end(k, i, -1, i === CARS - 1);
        if (k.d === 2) writing(k, ctx);
      });
      onBone(k, B[`fore${i}`], () => leaves(k, 1));
      onBone(k, B[`back${i}`], () => leaves(k, -1));
      onBone(k, B[`fest${i}`], () => festive(k, i));
    });
  }
}
