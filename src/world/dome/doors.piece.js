// The way in: a canopy that is itself a small saddle, the name of the house in lamps above it, three pairs of doors with the light of the hall behind them, a red
// carpet that somebody has swept, and the first guests.
import { css } from '../../core/palette.js';
import { SHOW, fitText } from '../../core/ink.js';
import { person } from '../people/people.js';
import { MOVES } from '../people/moves.js';
import { COLUMNS, GLASS, SILL, TAU } from './outline.js';
import { HOME, ring } from './dome.piece.js';
import { guest } from './guests.js';
import { letter, setWord } from './letters.js';

const { sin, cos, PI, abs } = Math;
const HALF = PI / COLUMNS,
  STREET = 0.04, //    the court lies this high
  FLOOR = 0.062;
/** The canopy: half its width, where it begins and ends, the height of its middle. */
const ROOF = { x: 0.64, z0: 3.86, z1: 4.31, y: 0.59 };
const over = (x, z) => ROOF.y + 0.062 * (x / ROOF.x) ** 2 - 0.03 * ((z - 4.08) / 0.23) ** 2;

export const SIGN = { r: 4.035, y: SILL + 0.055, size: 0.235, word: 'SADDLEDOME' };

function sign(k) {
  const { d } = k,
    { at, w } = setWord(SIGN.word),
    { r, y, size } = SIGN,
    half = (w * size) / 2 / r + 0.026, // of the board, as an angle
    low = y - 0.055,
    high = y + size + 0.055,
    arc = (a, out, h) => [sin(a) * (r + out), h, cos(a) * (r + out)];
  // the board behind the letters
  const red = { kind: 'paint', color: 'oxblood', rough: 0.5, snow: 0, exact: true };
  const n = [6, 20, 40][d];
  k.sheet((u, v) => arc(-half + 2 * half * u, -0.03, low + (high - low) * v), n, 1, { ...red, thick: d ? 0.022 : 0 });
  if (d) {
    const rim = { kind: 'paint', color: 'plaster', snow: 0.6, seg: 6, straight: true },
      line = (h) => Array.from({ length: n + 1 }, (_, i) => arc(-half + (2 * half * i) / n, -0.024, h));
    k.tube(line(low), 0.009, rim);
    k.tube(line(high), 0.009, rim);
    for (const s of [-1, 1]) k.tube([arc(s * half, -0.024, low), arc(s * half, -0.024, high)], 0.009, rim);
    // what it stands on
    for (let i = 0; i < 5; i++) {
      const a = (i / 2 - 1) * half * 0.86;
      k.tube([arc(a, -0.036, low + 0.05), arc(a, -0.13, SILL)], 0.006, { straight: true, seg: 5, kind: 'metal', color: 'iron', snow: 0 });
    }
  }
  for (const { c, x, w: wide } of at) {
    const a = ((x + wide / 2 - w / 2) * size) / r;
    k.at(arc(a, -0.01, y), [0, a, 0], () =>
      k.at([(-wide * size) / 2, 0, 0], [0, 0, 0], () =>
        letter(k, c, size, {
          depth: d === 2 ? 0.034 : 0.026,
          body: { kind: 'paint', color: 'signal', rough: 0.45, snow: 0.7, phase: 0.3 },
          face: { kind: 'neon', color: 'window', snow: 0, phase: 0.3 },
        }),
      ),
    );
  }
  // bulbs round the edge of the board
  if (d) {
    const m = d === 2 ? 46 : 14;
    for (let i = 0; i < m; i++)
      for (const h of [low + 0.016, high - 0.016])
        k.ball(0.0068, {
          at: arc(-half * 0.985 + (half * 1.97 * i) / (m - 1), 0.0, h),
          sub: d === 2 ? 1 : 0,
          kind: 'neon',
          color: 'amber',
          snow: 0,
          phase: 0.3,
        });
  }
}

function canopy(k) {
  const { d } = k,
    n = [4, 10, 24][d],
    { x: X, z0, z1 } = ROOF,
    red = { kind: 'paint', color: 'signal', rough: 0.5, snow: 0, exact: true };
  k.sheet((u, v) => [(2 * u - 1) * X, over((2 * u - 1) * X, z1 - (z1 - z0) * v) + 0.012, z1 - (z1 - z0) * v], n, d ? 4 : 1, {
    kind: 'concrete',
    aux: 1,
    color: 'roof',
    snow: 1,
    exact: true,
  });
  // its red edge, in front and at both sides
  k.sheet((u, v) => [(2 * u - 1) * X, over((2 * u - 1) * X, z1) - 0.03 + 0.046 * v, z1 + 0.004], n, 1, red);
  for (const s of [-1, 1])
    k.sheet(
      (u, v) => [
        s * (X + 0.002),
        over(X, s > 0 ? z1 - (z1 - z0) * u : z0 + (z1 - z0) * u) - 0.03 + 0.046 * v,
        s > 0 ? z1 - (z1 - z0) * u : z0 + (z1 - z0) * u,
      ],
      d ? 6 : 1,
      1,
      red,
    );
  if (!d) return;
  // the ceiling is a field of small lamps, as in front of a theatre
  k.sheet((u, v) => [(2 * u - 1) * X, over((2 * u - 1) * X, z0 + (z1 - z0) * v) - 0.026, z0 + (z1 - z0) * v], n, 3, {
    kind: 'tent',
    color: 'canvas',
    aux: 0.3,
    snow: 0,
    exact: true,
  });
  const nx = d === 2 ? 13 : 7,
    nz = d === 2 ? 5 : 3;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x = ((i + 0.5) / nx - 0.5) * 2 * X * 0.94,
        z = z0 + 0.05 + ((j + 0.5) / nz) * (z1 - z0 - 0.07);
      k.ball(d === 2 ? 0.0075 : 0.009, {
        at: [x, over(x, z) - 0.03, z],
        sub: d === 2 ? 1 : 0,
        kind: 'neon',
        color: 'window',
        snow: 0,
        phase: 0.3,
      });
    }
  // two slender legs
  for (const s of [-1, 1]) {
    k.cyl(0.013, 0.011, over(0.55, 4.24) - 0.05, {
      at: [s * 0.55, FLOOR - 0.02, 4.24],
      base: true,
      seg: 12,
      kind: 'paint',
      color: 'signal',
      snow: 0,
    });
    if (d === 2)
      k.cyl(0.026, 0.022, 0.02, {
        at: [s * 0.55, FLOOR - 0.02, 4.24],
        base: true,
        seg: 14,
        bevel: 0.004,
        kind: 'metal',
        color: 'brass',
        snow: 0,
      });
  }
}

function entrance(k) {
  const { d } = k,
    face = GLASS.r;
  // one low step, as wide as the canopy
  if (d)
    k.box(1.3, FLOOR - 0.02, 0.5, {
      at: [0, STREET - 0.02, 4.06],
      base: true,
      kind: 'concrete',
      aux: 1,
      color: 'concrete',
      snow: 0.5,
      bevel: 0.008,
    });
  k.sheet((u, v) => [(u - 0.5) * 0.4, FLOOR + 0.024 - 0.002 * abs(2 * u - 1), 4.3 - 0.52 * v], 2, 1, {
    exact: true,
    kind: 'cloth',
    color: 'signal',
    snow: 0,
  });
  if (d)
    k.sheet((u, v) => [(u - 0.5) * 0.4, FLOOR + 0.023 - 0.058 * (1 - v), 4.312 - 0.004 * v], 1, 1, {
      exact: true,
      kind: 'cloth',
      color: 'signal',
      snow: 0,
    });
  if (!d) return;
  // three pairs of doors in a red frame. The one in the middle stands open
  const red = { kind: 'paint', color: 'signal', rough: 0.45, snow: 0, bevel: d === 2 ? 0.003 : 0 },
    brass = { kind: 'metal', color: 'brass', snow: 0 },
    top = GLASS.y1,
    tall = 0.4,
    wide = 0.222;
  k.box(0.74, top - FLOOR - tall, 0.03, { at: [0, FLOOR + tall, face], base: true, kind: 'paint', color: 'oxblood', snow: 0, bevel: 0 });
  for (let i = 0; i <= 3; i++) k.box(0.022, tall, 0.036, { at: [(i - 1.5) * (wide + 0.014), FLOOR, face], base: true, ...red });
  k.box(0.74, 0.02, 0.04, { at: [0, FLOOR + tall, face], ...red });
  const leaf = (x, side, turn) =>
    k.at([x, FLOOR, face], [0, turn, 0], () => {
      const w = wide / 2 - 0.003,
        c = (side * w) / 2;
      for (const [h, y] of [
        [0.026, 0.013],
        [0.016, tall - 0.018],
      ])
        k.box(w, h, 0.012, { at: [c, y, 0], ...red });
      for (const s of [-1, 1]) k.box(0.011, tall - 0.01, 0.012, { at: [c + s * (w / 2 - 0.0055), tall / 2 - 0.005, 0], ...red });
      if (d === 2) k.tube([[c + side * (w / 2 - 0.018), 0.15, 0.01], [c + side * (w / 2 - 0.018), 0.15, 0.024], [c + side * (w / 2 - 0.018), 0.24, 0.024], [c + side * (w / 2 - 0.018), 0.24, 0.01]], 0.0032, { straight: true, seg: 7, ...brass }); // prettier-ignore
    });
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (wide + 0.014),
      open = i === 1 ? 1.25 : 0;
    leaf(x - wide / 2 + 0.002, 1, -open);
    leaf(x + wide / 2 - 0.002, -1, open);
  }
  if (d === 2)
    for (let i = 0; i < 15; i++)
      k.ball(0.0065, {
        at: [(i / 14 - 0.5) * 0.7, FLOOR + tall + 0.044, face + 0.018],
        sub: 1,
        kind: 'neon',
        color: 'amber',
        snow: 0,
        phase: 0.3,
      });
  // the hall behind them has a mat, and a lamp that hangs lower than the others
  ring(k, 4, [[GLASS.r - 0.02, FLOOR + 0.004], [3.2, FLOOR + 0.004]], { kind: 'tent', color: 'signal', aux: 0.3, snow: 0 }, -0.052, 0.052); // prettier-ignore
  // ropes to queue between
  const post = (x, z) => {
    k.cyl(0.0055, 0.0055, 0.15, { at: [x, FLOOR + 0.02, z], base: true, seg: 8, ...brass });
    if (d === 2) {
      k.cyl(0.021, 0.018, 0.008, { at: [x, FLOOR + 0.02, z], base: true, seg: 14, bevel: 0.002, ...brass });
      k.ball(0.0088, { at: [x, FLOOR + 0.174, z], sub: 1, ...brass });
    }
  };
  for (const s of [-1, 1]) {
    const x = s * 0.235;
    for (const z of [3.9, 4.08, 4.26]) post(x, z);
    for (const z of [3.9, 4.08])
      k.tube(
        Array.from({ length: 7 }, (_, i) => [x, FLOOR + 0.158 - 0.045 * (1 - (i / 3 - 1) ** 2), z + 0.18 * (i / 6)]),
        0.0058,
        { straight: true, seg: 6, kind: 'cloth', color: 'crimson', snow: 0 },
      );
  }
}

/** A brown dog who has waited long enough. */
function dog(k, at, h) {
  const { d } = k,
    coat = { kind: 'fur', color: 'horse', snow: 0 },
    pale = { ...coat, color: 'coyotePale' };
  k.at(at, [0, h, 0], () => {
    k.tube([[0, 0.092, -0.055], [0, 0.098, -0.01], [0, 0.104, 0.045]], (t) => 0.0245 + 0.006 * sin(t * PI), { steps: d === 2 ? 8 : 3, seg: 12, ...coat }); // prettier-ignore
    k.ball(0.024, { at: [0, 0.097, 0.046], scale: [0.95, 1.1, 0.9], sub: 2, ...pale });
    for (const x of [-0.015, 0.015])
      for (const z of [-0.05, 0.045]) {
        k.cyl(0.0068, 0.0105, 0.082, { at: [x, 0.044, z], seg: 8, open: true, ...coat });
        if (d === 2) k.ball(0.0088, { at: [x, 0.008, z + 0.004], scale: [0.95, 0.7, 1.35], sub: 1, ...pale });
      }
    k.tube([[0, 0.112, 0.052], [0, 0.138, 0.071]], (t) => 0.0185 - 0.003 * t, { straight: true, seg: 9, ...coat }); // prettier-ignore
    // it looks up at whoever holds the leash
    k.at([0, 0.152, 0.077], [-0.3, 0.5, 0], () => {
      k.ball(0.0225, { scale: [0.95, 0.95, 1.05], sub: 2, ...coat });
      k.ball(0.0125, { at: [0, -0.005, 0.0235], scale: [0.85, 0.75, 1.35], sub: d === 2 ? 2 : 1, ...pale });
      k.ball(0.0042, { at: [0, 0, 0.0398], sub: 1, kind: 'skin', color: 'ink', snow: 0 });
      for (const s of [-1, 1]) {
        k.ball(0.012, {
          at: [s * 0.0205, 0.0025, -0.002],
          scale: [0.42, 1.35, 0.8],
          rot: [0, 0, s * 0.3],
          sub: d === 2 ? 2 : 1,
          ...coat,
          color: 'mane',
        });
        if (d === 2) k.ball(0.0028, { at: [s * 0.0092, 0.0068, 0.0205], sub: 1, kind: 'skin', color: 'ink', snow: 0 });
      }
    });
    k.tube([[0, 0.108, -0.058], [0, 0.132, -0.08], [0.004, 0.156, -0.078]], (t) => 0.0072 - 0.0035 * t, { steps: 6, seg: 7, ...coat }); // prettier-ignore
    k.cyl(0.0195, 0.0195, 0.006, {
      at: [0, 0.124, 0.061],
      rot: [0.62, 0, 0],
      seg: 12,
      open: true,
      two: true,
      kind: 'leather',
      color: 'signal',
      snow: 0,
    });
  });
}

const TICKET = (k, b) =>
  k.box(0.03, 0.017, 0.0016, { at: [-0.068, 0.186, 0.018], rot: [0.3, 0.2, 0.2], bevel: 0, kind: 'paper', color: 'canvas', snow: 0, ...b });

function people(k) {
  const { d } = k,
    y = STREET + 0.004,
    on = FLOOR + 0.024;
  if (!d) {
    for (const [x, z, h, o] of [
      [-0.1, 4.2, PI, { as: 'fan', seed: 2 }],
      [0.07, 4.22, PI, { seed: 3 }],
      [0.52, 4.42, -2.4, { seed: 6 }],
      [-0.5, 4.36, 2.6, { seed: 8 }],
    ])
      guest(k, { at: [x, y, z], h, ...o });
    return;
  }
  // two who have their tickets ready
  const one = { at: [-0.085, on, 4.15], h: PI + 0.25, seed: 21, as: 'fan', hat: 'toque' },
    two = { at: [0.075, on, 4.19], h: PI - 0.3, seed: 24, as: 'winter', topColor: 'turquoise' };
  if (d === 2) {
    person(k, { ...one, move: 'lift', t: 1.2, scarf: 'amber', carry: { foreR: TICKET } });
    person(k, { ...two, move: 'stand', t: 2.4, carry: { foreR: TICKET } });
  } else for (const q of [one, two]) guest(k, q); // their backs are turned to us
  // a child who sees everything from up there
  const dad = { x: 0.42, z: 4.4, h: -2.55 };
  person(k, { at: [dad.x, y, dad.z], h: dad.h, seed: 31, as: 'winter', top: 'parka', topColor: 'denim', hat: '', t: 0.6, size: 1.04, move: (b, t) => {
    MOVES.stand(b, t, { seed: 0.3 });
    // both hands on small boots
    for (const s of ['L', 'R']) {
      b[`arm${s}`].rx = -2.35;
      b[`arm${s}`].rz = (s === 'L' ? 1 : -1) * 0.28;
      b[`fore${s}`].rx = -1.0;
    }
  } }); // prettier-ignore
  k.at([dad.x, y, dad.z], [0, dad.h, 0], () =>
    person(k, { at: [0, 0.243, -0.018], scale: 0.6, seed: 33, as: 'fan', hat: 'toque', move: 'ride', t: 0.2, size: 1 }),
  );
  // somebody who came with the dog, and stops to read the sign
  const reader = { at: [-0.53, y, 4.4], h: 2.55, seed: 45, as: 'western', top: 'coat', topColor: 'amber' };
  if (d === 2) person(k, { ...reader, move: 'stand', t: 3.3 });
  else guest(k, reader);
  dog(k, [-0.69, y, 4.45], 2.2);
  k.tube([[-0.614, 0.232, 4.41], [-0.63, 0.15, 4.415], [-0.655, 0.15, 4.415], [-0.668, 0.166, 4.408]], 0.0018, { steps: 10, seg: 5, kind: 'leather', color: 'signal', snow: 0 }); // prettier-ignore
  // the usher
  if (d === 2)
    person(k, {
      at: [0.29, FLOOR + 0.02, 3.96],
      h: 0.35,
      seed: 52,
      as: 'plain',
      top: 'coat',
      topColor: 'crimson',
      trim: 'goldLeaf',
      hat: 'cap',
      hatColor: 'crimson',
      move: 'wave',
      t: 0.9,
    });
  else guest(k, { at: [0.29, FLOOR + 0.02, 3.96], h: 0.35, seed: 52, as: 'plain', topColor: 'crimson', hat: 'cap', hatColor: 'crimson' });
}

/** What is on: two cases with posters, left and right of the doors. */
function cases(k, ctx) {
  const { d } = k;
  if (!d) return;
  const paint = {
    'dome:case:saddle': (c, w, h) => {
      c.fillStyle = css('riverBlue');
      c.fillRect(0, 0, w, h);
      c.fillStyle = css('amber');
      c.beginPath();
      c.arc(w * 0.68, h * 0.3, w * 0.13, 0, TAU);
      c.fill();
      c.fillStyle = css('felt');
      c.beginPath();
      c.moveTo(w * 0.08, h * 0.36);
      c.quadraticCurveTo(w * 0.5, h * 0.74, w * 0.92, h * 0.36);
      c.lineTo(w * 0.84, h * 0.7);
      c.lineTo(w * 0.16, h * 0.7);
      c.fill();
      c.strokeStyle = css('signal');
      c.lineWidth = h * 0.045;
      c.beginPath();
      c.moveTo(w * 0.07, h * 0.36);
      c.quadraticCurveTo(w * 0.5, h * 0.74, w * 0.93, h * 0.36);
      c.stroke();
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      fitText(c, 'COME IN', w * 0.8, h * 0.16, SHOW);
      c.fillText('COME IN', w / 2, h * 0.92);
    },
    'dome:case:tonight': (c, w, h) => {
      c.fillStyle = css('signal');
      c.fillRect(0, 0, w, h);
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      [['TONIGHT', 0.24, 0.17], ['EVERYBODY', 0.5, 0.15], ['WELCOME', 0.7, 0.15]].forEach(([s, y, z]) => {
        fitText(c, s, w * 0.84, h * z, SHOW);
        c.fillText(s, w / 2, h * y);
      }); // prettier-ignore
      c.fillStyle = css('amber');
      for (let i = 0; i < 5; i++) c.fillRect(w * (0.14 + i * 0.16), h * 0.82, w * 0.08, w * 0.08);
    },
  };
  Object.entries(paint).forEach(([id, fn], i) => {
    const a = (i ? 1 : -1) * HALF * 1.62,
      r = GLASS.r + 0.026,
      reg = ctx?.ink?.region(id, 96, 136, (c, { w, h }) => fn(c, w, h));
    k.at([sin(a) * r, 0.32, cos(a) * r], [0, a, 0], () => {
      k.box(0.2, 0.275, 0.018, { kind: 'paint', color: 'signal', snow: 0.5, bevel: 0.003 });
      k.quad(0.176, 0.249, { at: [0, 0, 0.0096], kind: 'tent', color: 'canvas', aux: 0.35, snow: 0, ink: reg });
    });
  });
}

export default {
  id: 'doors',
  anchor: HOME,
  lod: [2.4, 9],
  static(k, ctx) {
    sign(k);
    canopy(k);
    entrance(k);
    cases(k, ctx);
    people(k);
  },
  setup(ctx, h) {
    h.lamp({ at: [0, 0.5, 4.12], color: 'window', power: 1.25, radius: 0.9 });
    h.lamp({ at: [0, 0.9, 4.2], color: 'lantern', power: 0.55, radius: 1.3 });
    h.touch({
      id: 'doors',
      name: 'The doors',
      meaning: 'Everybody in Calgary has said it once: see you at the doors.',
      at: [0, 0.42, 4.05],
      r: 0.55,
      focus: { dist: 2.5, az: 0.1, el: 0.07, at: [0, 0.5, 4] },
    });
  },
};
