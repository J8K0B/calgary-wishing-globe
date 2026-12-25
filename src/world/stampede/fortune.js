import { mixColor } from '../../core/kit.js';
import { TAU, lerp, noise3 } from '../../core/random.js';
import { css } from '../../core/palette.js';
import { READ } from '../../core/ink.js';
import { bar, block, cap, heap, hoop, icicles } from './lib/parts.js';
import { bead, bulb, written } from './lib/lights.js';

// The fortune-teller's cabinet: an old rodeo announcer behind glass, who has seen every ride there is and calls yours before it happens. The cards come out
// of a gopher. cabinet() is all that stands still; the rest are the moving parts, each modelled round its own joint (fortune.piece.js moves them).
export const CASE = { w: 0.36, d: 0.3, table: 0.262, top: 0.585, glassZ: 0.138, glassX: 0.166 };
/** Joints of the figure, in the frame of the cabinet. */
export const JOINT = {
  body: [0, CASE.table - 0.02, -0.052],
  neck: [0, 0.4, -0.05],
  eyes: [0, 0.0435, 0.0318], //     from the neck
  lip: [0, 0.0215, 0.037], //       from the neck
  shoulder: [0.064, 0.371, -0.05],
  upper: 0.076,
  fore: 0.082,
  mouth: [0, 0.128, 0.1495], //     where the card comes out of the gopher
  jaw: [0, 0.1235, 0.152],
  lever: [0.188, 0.318, 0.03],
};
/** Five cards on the felt: [x, z, turn]. */
export const SPREAD = Array.from({ length: 5 }, (_, i) => {
  const a = (i - 2) * 0.34;
  return [Math.sin(a) * 0.118, 0.022 + Math.cos(a) * 0.062, -a * 0.9];
});
const { sin, cos, PI, abs, max, sqrt } = Math,
  GOLD = 'goldLeaf',
  WOOD = 'turquoise',
  paint = { kind: 'lacquer', rough: 0.34 },
  SKIN = mixColor('rawhide', 'wine', 0.13),
  HAIR = 'felt',
  FUR = mixColor('hay', 'board', 0.45);

// ---- what is written on it ------------------------------------------------------------------------------------------------------
export const INK = {
  sign: [320, 128, (c, s) => {
    written('ASK THE', { color: 'crimson', y: 0.06, h: 0.24, fill: 0.9 })(c, s);
    written('ANNOUNCER', { color: 'crimson', y: 0.35, h: 0.58, fill: 0.9 })(c, s);
  }], // prettier-ignore
  plate: [224, 40, (c, s) => {
    written('PLEASE DO NOT', { color: 'ink', family: READ, weight: 700, h: 0.52, y: 0.02, fill: 0.86 })(c, s);
    written('FEED THE GOPHER', { color: 'ink', family: READ, weight: 700, y: 0.48, h: 0.52, fill: 0.86 })(c, s);
  }], // prettier-ignore
  card: [128, 96, (c, { w, h }) => {
    // left the back, right the face
    const s = w / 2;
    c.fillStyle = css('crimson');
    c.fillRect(3, 3, s - 6, h - 6);
    c.strokeStyle = css('goldLeaf');
    c.lineWidth = 2;
    c.strokeRect(8, 8, s - 16, h - 16);
    const star = (x, y, R, r) => {
      c.beginPath();
      for (let j = 0; j < 10; j++) c.lineTo(x + sin((j / 10) * TAU) * (j % 2 ? r : R), y - cos((j / 10) * TAU) * (j % 2 ? r : R));
      c.fill();
    };
    c.fillStyle = css('goldLeaf');
    star(s / 2, h / 2, 17, 7.5);
    for (const [x, y] of [[16, 17], [s - 16, 17], [16, h - 17], [s - 16, h - 17]]) star(x, y, 5, 2.2); // prettier-ignore
    c.strokeStyle = css('ink');
    c.lineWidth = 1.5;
    c.strokeRect(s + 6, 6, s - 12, h - 12);
    c.fillStyle = css('crimson');
    star(s * 1.5, 24, 9, 4);
    c.fillStyle = css('inkSoft');
    for (let i = 0; i < 5; i++) c.fillRect(s + 14, 42 + i * 8.5, (s - 28) * [1, 0.86, 0.95, 0.7, 0.4][i], 2.6);
  }], // prettier-ignore
  side: [128, 112, (c, { w, h }) => {
    // a horseshoe in a coil of rope
    c.strokeStyle = css('goldLeaf');
    c.lineWidth = 5;
    c.setLineDash([9, 3]);
    c.beginPath();
    c.ellipse(w / 2, h / 2, w * 0.4, h * 0.41, 0, 0, TAU);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = css('canvas');
    c.beginPath();
    c.arc(w / 2, h * 0.45, 25, PI * 0.88, PI * 0.12);
    c.lineTo(w / 2 + 17, h * 0.75);
    c.lineTo(w / 2 + 9, h * 0.73);
    c.arc(w / 2, h * 0.45, 15, PI * 0.1, PI * 0.9, true);
    c.lineTo(w / 2 - 9, h * 0.73);
    c.lineTo(w / 2 - 17, h * 0.75);
    c.fill();
    c.fillStyle = css('turquoise');
    for (let i = 0; i < 7; i++) {
      const a = PI * (1 + (i + 0.5) / 7);
      c.beginPath();
      c.arc(w / 2 + cos(a) * 20, h * 0.45 + sin(a) * 20, 1.9, 0, TAU);
      c.fill();
    }
  }], // prettier-ignore
};
export const regions = (ctx) =>
  Object.fromEntries(Object.entries(INK).map(([n, [w, h, fn]]) => [n, ctx.ink.region(`fortune:${n}`, w, h, fn)]));

// ---- the cabinet ------------------------------------------------------------------------------------------------------------------
/** Where its bulbs are: round the sign, and down both columns. */
const ARCH = (u) => 0.076 + 0.072 * sin(u * PI) ** 0.8,
  SIGN_Y = CASE.top + 0.052;
export const BULBS = [
  ...Array.from({ length: 13 }, (_, i) => {
    const u = i / 12;
    return [(u - 0.5) * 0.36, SIGN_Y + ARCH(u) + 0.003, 0.128];
  }),
  ...[-1, 1].flatMap((s) => Array.from({ length: 6 }, (_, i) => [s * 0.1845, 0.3 + i * 0.05, 0.158])),
];

export function cabinet(k, ink, ground) {
  const { w, d, table, top } = CASE,
    q = k.d;
  if (!q) {
    block(k, w, table, d, { base: true, ...paint, color: WOOD });
    block(k, w * 0.94, top - table, d * 0.9, { at: [0, (top + table) / 2, 0], kind: 'window', color: 'window', snow: 0 });
    k.sheet((u, v) => [(u - 0.5) * 0.37, top + v * (0.05 + ARCH(u)), 0.12], 4, 1, {
      exact: true,
      two: true,
      ...paint,
      color: 'canvas',
      ink: ink.sign,
    });
    block(k, w + 0.03, 0.05, d + 0.03, { at: [0, top + 0.02, 0], ...paint, color: 'crimson' });
    bead(k, [0, top + 0.24, 0.06], 0.05, { kind: 'metal', color: 'silver' });
    // the old man in his window
    block(k, 0.13, 0.13, 0.06, { at: [0, 0.34, 0.11], kind: 'cloth', color: 'riverBlue', snow: 0 });
    bead(k, [0, 0.44, 0.11], 0.042, { kind: 'skin', color: SKIN });
    k.cyl(0.075, 0.02, 0.02, { at: [0, 0.478, 0.11], seg: 20, kind: 'cloth', color: 'felt', snow: 0 });
    return;
  }
  const fine = q === 2,
    seg = fine ? 20 : 11,
    front = d / 2;
  // a plinth, a body with panels, the ledge of the table
  block(k, w + 0.034, 0.036, d + 0.034, { at: [0, 0.012, 0], ...paint, color: 'crimson', bevel: 0.006, snow: 0.4 });
  block(k, w - 0.012, 0.215, d - 0.012, { at: [0, 0.137, 0], ...paint, color: WOOD, bevel: 0.004, snow: 0 });
  block(k, w + 0.022, 0.014, d + 0.022, { at: [0, table - 0.012, 0], ...paint, color: 'canvas', bevel: 0.004, snow: 0.5 });
  if (fine) block(k, w + 0.008, 0.008, d + 0.008, { at: [0, table - 0.022, 0], kind: 'metal', color: GOLD, bevel: 0.003, snow: 0 });
  for (const s of [-1, 1]) {
    k.at([s * (w / 2 - 0.004), 0.138, 0], [0, (s * PI) / 2, 0], () => {
      block(k, d - 0.07, 0.15, 0.006, { ...paint, color: 'crimson', ink: ink.side, bevel: 0.002, snow: 0 });
      if (fine) frame(k, d - 0.066, 0.154, 0.009);
    });
    // stiles left and right of the gopher
    block(k, 0.052, 0.15, 0.006, { at: [s * 0.137, 0.138, front - 0.004], ...paint, color: 'crimson', bevel: 0.002, snow: 0 });
    if (fine) {
      k.at([s * 0.137, 0.138, front - 0.002], null, () => {
        frame(k, 0.056, 0.154, 0.007);
        k.extrude([[0, -0.03], [0.016, 0], [0, 0.03], [-0.016, 0]], 0.006, { at: [0, 0, 0.002], ...paint, color: 'canvas', bevel: 0.0015, snow: 0 }); // prettier-ignore
        for (const y of [-0.052, 0.052]) k.ball(0.0065, { at: [0, y, 0.001], sub: 1, kind: 'metal', color: GOLD, snow: 0 });
      });
    }
  }
  // the panel with the gopher, and what one is asked not to do
  block(k, 0.205, 0.166, 0.006, { at: [0, 0.142, front - 0.004], ...paint, color: 'canvas', bevel: 0.002, snow: 0 });
  if (fine) k.at([0, 0.142, front - 0.002], null, () => frame(k, 0.209, 0.17, 0.0075));
  gopher(k);
  block(k, 0.15, 0.027, 0.005, { at: [0, 0.079, front + 0.0015], kind: 'wood', color: 'board', ink: ink.plate, bevel: 0.0015, snow: 0 });
  if (fine) for (const s of [-1, 1]) bead(k, [s * 0.069, 0.079, front + 0.0045], 0.0028, { kind: 'metal', color: 'steel' });

  // the case: turned columns, a back wall, a curtain, a floor of green felt
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.lathe(fine ? [[0.0145, 0], [0.0145, 0.012], [0.01, 0.018], [0.012, 0.03], [0.0085, 0.05], [0.0105, 0.16], [0.0085, 0.272], [0.012, 0.292], [0.01, 0.304], [0.0145, 0.31], [0.0145, 0.323]] : [[0.0115, 0], [0.0105, 0.323]], { at: [x * (w / 2 - 0.005), table - 0.003, z * (d / 2 - 0.005)], seg, ...paint, color: 'canvas', snow: 0, crease: 0.7 }); // prettier-ignore
  block(k, w - 0.02, top - table, 0.01, { at: [0, (top + table) / 2, -d / 2 + 0.008], ...paint, color: 'crimson', snow: 0, glow: 0.02 });
  for (const s of [-1, 1])
    k.sheet(
      (u, v) => {
        const spread = 1 - 0.36 * sin(max(0, 1 - v) * PI * 0.72) ** 2, //  tied up at the side
          x = s * (0.166 - u * 0.17 * spread);
        return [x, table + 0.004 + v * (top - table - 0.012), -d / 2 + 0.03 + (0.0085 * sin(u * 21 + s) + 0.004 * noise3(u * 6, v * 3, s)) * (0.6 + 0.4 * (1 - v))];
      },
      ...[[1, 1], [8, 3], [44, 10]][q],
      { exact: true, two: true, kind: 'cloth', color: 'crimson', snow: 0, glow: 0.03 },
    ); // prettier-ignore
  block(k, w - 0.03, 0.006, d - 0.03, { at: [0, table - 0.003, 0], kind: 'cloth', color: 'pineLight', snow: 0, bevel: 0 });
  // two sconces give him light, and a small stage lamp at his feet
  for (const s of [-1, 1]) {
    k.lathe([[0.006, 0], [0.0125, 0.008], [0.0135, 0.022], [0.009, 0.032]], { at: [s * 0.13, 0.49, -0.105], seg: 12, kind: 'window', color: 'window', snow: 0 }); // prettier-ignore
    k.cyl(0.004, 0.0075, 0.01, { at: [s * 0.13, 0.4855, -0.105], seg: 10, kind: 'metal', color: 'brass', snow: 0 });
    bar(k, [s * 0.13, 0.484, -0.106], [s * 0.13, 0.478, -0.142], 0.0032, { kind: 'metal', color: 'brass', snow: 0 });
  }
  if (fine) {
    // medals on a ribbon, a framed picture of a horse nobody rode, and the felt's braid
    for (const [x, c] of [
      [-0.07, 'turquoise'],
      [0.072, 'amber'],
    ]) {
      // prettier-ignore
      block(k, 0.011, 0.026, 0.002, { at: [x, 0.508, -d / 2 + 0.046], kind: 'cloth', color: c, snow: 0 });
      k.cyl(0.0115, 0.0115, 0.003, {
        at: [x, 0.487, -d / 2 + 0.047],
        rot: [PI / 2, 0, 0],
        seg: 18,
        kind: 'metal',
        color: GOLD,
        snow: 0,
        bevel: 0.001,
      });
    }
    for (const z of [-1, 1])
      block(k, w - 0.034, 0.003, 0.005, { at: [0, table + 0.001, z * 0.132], kind: 'metal', color: GOLD, snow: 0, bevel: 0.001 });
    // the pack he deals from, and a bell to wake him with
    for (let i = 0; i < 5; i++) block(k, 0.03, 0.0016, 0.043, { at: [-0.128, table + 0.0015 + i * 0.0018, 0.0], rot: [0, 0.12 + noise3(i, 3) * 0.14, 0], kind: 'paper', color: 'paper', snow: 0, bevel: 0 }); // prettier-ignore
    k.quad(0.03, 0.043, {
      at: [-0.128, table + 0.0102, 0.0],
      rot: [-PI / 2, 0, 0.18],
      kind: 'paper',
      color: 'paper',
      ink: half(ink.card, 0),
      snow: 0,
    });
  }
  // his microphone
  k.at([0.118, table, 0.038], [0, -0.55, 0], () => microphone(k, 0.42));

  // the head of the cabinet: a cornice, the arch with his title, and over it the thing he has never put down
  block(k, w + 0.03, 0.02, d + 0.03, { at: [0, top + 0.006, 0], ...paint, color: 'canvas', bevel: 0.005, snow: 0.6 });
  block(k, w + 0.006, 0.034, d + 0.006, { at: [0, top + 0.032, 0], ...paint, color: WOOD, bevel: 0.004, snow: 0.5 });
  if (fine) for (let i = 0; i < 9; i++) bead(k, [(i - 4) * 0.041, top + 0.032, front + 0.005], 0.0062, { kind: 'metal', color: GOLD });
  const arch = (z, o, grow = 0) =>
    k.sheet((u, v) => [(u - 0.5) * (0.352 + grow * 2), SIGN_Y - 0.004 - grow + v * (ARCH(u) + grow * 2), z], ...[[4, 1], [12, 1], [32, 1]][q], { exact: true, ...paint, snow: 0, ...o }); // prettier-ignore
  arch(0.1285, { color: 'felt', ink: ink.sign, glow: 0.05 });
  arch(0.124, { color: 'crimson' }, 0.011);
  k.at([0, 0, 0], [0, PI, 0], () => arch(-0.1, { color: 'crimson' }, 0.011));
  // the rim of the arch
  k.sheet(
    (u, v) => {
      const y = SIGN_Y + ARCH(u) + 0.007;
      return [(u - 0.5) * 0.374, y, 0.1 + (1 - v) * 0.026];
    },
    ...[[4, 1], [12, 1], [32, 1]][q],
    { exact: true, ...paint, color: GOLD, kind: 'metal', snow: 0.8 },
  ); // prettier-ignore
  for (const s of [-1, 1]) k.ball(0.0155, { at: [s * 0.176, SIGN_Y + 0.098, 0.112], sub: 2, kind: 'metal', color: GOLD, snow: 0.3 });
  BULBS.forEach((at, i) => (fine || i < 13 || i % 2) && bulb(k, at, 0.0088, i % 2 ? 'amber' : 'lantern'));
  k.at([0, SIGN_Y + 0.151, 0.108], null, () => microphone(k, 1, false));
  // winter
  cap(k, [0, top + 0.049, -0.03], 0.17, 0.115, 0.034, { seed: 4 });
  if (fine) icicles(k, [-0.19, top - 0.004, front + 0.012], [0.19, top - 0.004, front + 0.012], 15, 0.03, 9);
  heap(k, 0, -0.16, 0.24, 0.1, 0.075, ground, { seed: 3 });
  heap(k, 0.2, 0.03, 0.09, 0.17, 0.05, ground, { seed: 8 });
  heap(k, -0.17, 0.13, 0.08, 0.06, 0.03, ground, { seed: 5 });
}
/** A thin gilded frame round a panel. */
function frame(k, w, h, t) {
  for (const s of [-1, 1]) {
    block(k, w + 0.006, 0.006, t, { at: [0, (s * h) / 2, 0.001], kind: 'metal', color: GOLD, snow: 0, bevel: 0.0018 });
    block(k, 0.006, h, t, { at: [(s * w) / 2, 0, 0.001], kind: 'metal', color: GOLD, snow: 0, bevel: 0.0018 });
  }
}
const half = (r, i) => ({ u0: r.u0 + ((r.u1 - r.u0) * i) / 2, u1: r.u0 + ((r.u1 - r.u0) * (i + 1)) / 2, v0: r.v0, v1: r.v1 });

/** A microphone as large as a loaf, of the kind that fathers of announcers had. Its foot is the origin. s = 1: the one on the roof. */
function microphone(k, s, small = true) {
  const chrome = { kind: 'metal', color: 'silver', rough: 0.16, snow: small ? 0 : 0.5 },
    fine = k.d === 2;
  k.at(
    null,
    null,
    () => {
      const y = small ? 0.115 : 0.078;
      if (small)
        k.lathe([[0.045, 0], [0.045, 0.006], [0.012, 0.016], [0.006, 0.03], [0.006, 0.05]], { seg: 18, ...chrome }); // prettier-ignore
      else k.cyl(0.01, 0.008, 0.03, { at: [0, 0.01, 0], seg: 12, ...chrome });
      // the yoke, and the head with its bars
      hoop(k, 0.052, [0.0045, 0.006], {
        at: [0, y - 0.005, 0],
        arc: PI * 1.04,
        start: PI * 0.98,
        around: [6, 10, 22],
        sides: [3, 4, 6],
        ...chrome,
      });
      const round = fine ? 28 : 12;
      const pill = Array.from({ length: round }, (_, i) => {
        const a = (i / round) * TAU,
          x = cos(a),
          z = sin(a);
        return [0.041 * Math.sign(x) * abs(x) ** 0.62, 0.05 * Math.sign(z) * abs(z) ** 0.72];
      });
      k.extrude(pill, 0.04, { at: [0, y, 0], ...chrome, bevel: fine ? 0.009 : 0 });
      if (fine) {
        for (let i = -3; i <= 3; i++) {
          if (!i) continue;
          const e = 0.078 * sqrt(1 - (i / 4.4) ** 2);
          for (const z of [-1, 1])
            block(k, e, 0.0052, 0.004, { at: [0, y + i * 0.0118, z * 0.0195], kind: 'metal', color: 'iron', snow: 0, bevel: 0.001 });
        }
        for (const z of [-1, 1])
          block(k, 0.088, 0.0135, 0.006, { at: [0, y, z * 0.0195], kind: 'metal', color: GOLD, snow: 0, bevel: 0.002 });
        for (const x of [-1, 1])
          k.cyl(0.0075, 0.0075, 0.012, { at: [x * 0.052, y, 0], rot: [0, 0, PI / 2], seg: 12, ...chrome, bevel: 0.002 });
      }
    },
    s,
  );
}

/** The gopher, carved and painted: the slot is its mouth. Its jaw and its cheeks are parts of their own. */
function gopher(k) {
  const fine = k.d === 2,
    [x, y, z] = JOINT.mouth,
    fur = { ...paint, rough: 0.5, color: FUR, snow: 0 };
  k.at([x, y + 0.026, z - 0.006], null, () => {
    k.ball(0.054, { scale: [1.06, 0.98, 0.52], sub: fine ? 3 : 2, ...fur });
    for (const s of [-1, 1]) {
      k.ball(0.0135, { at: [s * 0.036, 0.046, 0.0], scale: [1, 0.95, 0.5], sub: 1, ...fur });
      if (fine)
        k.ball(0.008, {
          at: [s * 0.036, 0.046, 0.005],
          scale: [1, 0.95, 0.4],
          sub: 1,
          ...paint,
          color: mixColor('wine', 'rawhide', 0.6),
          snow: 0,
        });
      // pale rings round the eyes, black eyes, a spark in each
      k.ball(0.0135, { at: [s * 0.0225, 0.0145, 0.0195], scale: [1, 1.12, 0.62], sub: fine ? 2 : 1, ...paint, color: 'rawhide', snow: 0 });
      k.ball(0.0088, {
        at: [s * 0.0215, 0.014, 0.0245],
        scale: [1, 1.12, 0.7],
        sub: fine ? 2 : 1,
        ...paint,
        color: 'ink',
        rough: 0.07,
        snow: 0,
      });
      if (fine) bead(k, [s * 0.0215 - 0.003, 0.0185, 0.0305], 0.0021, { color: 'felt', kind: 'lacquer' });
      k.ball(0.0145, { at: [s * 0.0105, -0.0085, 0.0262], scale: [1, 0.8, 0.62], sub: fine ? 2 : 1, ...paint, color: 'rawhide', snow: 0 });
      if (fine) for (const e of [-1, 0, 1]) bar(k, [s * 0.017, -0.009 + e * 0.002, 0.033], [s * 0.05, -0.007 + e * 0.0075, 0.031], 0.00055, { sides: [3, 3, 3], ...paint, color: 'ink', snow: 0 }); // prettier-ignore
      // two teeth that have opened many letters
      block(k, 0.0085, 0.0135, 0.0045, { at: [s * 0.0047, -0.0225, 0.03], ...paint, color: 'felt', rough: 0.2, snow: 0, bevel: 0.0014 });
    }
    k.ball(0.0062, { at: [0, 0.0015, 0.0345], scale: [1.25, 0.85, 0.8], sub: fine ? 2 : 1, ...paint, color: 'ink', rough: 0.12, snow: 0 });
  });
  // the dark behind the teeth
  block(k, 0.058, 0.016, 0.004, { at: [x, y - 0.002, z + 0.0125], ...paint, color: 'ink', snow: 0, bevel: 0 });
  // paws on the edge of the panel
  if (k.d)
    for (const s of [-1, 1])
      for (let i = 0; i < (fine ? 3 : 1); i++) k.ball(0.0085, { at: [s * (0.063 + i * 0.0085), 0.102 - abs(i - 1) * 0.002, z + 0.004], scale: fine ? [0.52, 1.05, 0.8] : [1.4, 1, 0.8], sub: 1, ...fur }); // prettier-ignore
}

// ---- the moving parts -----------------------------------------------------------------------------------------------------------------
/** The lower jaw of the gopher, about its hinge. */
export function jaw(k) {
  k.ball(0.0215, {
    at: [0, -0.0105, 0.0065],
    scale: [1.32, 0.52, 0.62],
    sub: k.d === 2 ? 2 : 1,
    ...paint,
    rough: 0.5,
    color: mixColor(FUR, 'rawhide', 0.55),
    snow: 0,
  });
}
export function cheek(k) {
  k.ball(0.0165, { sub: k.d === 2 ? 2 : 1, scale: [1, 0.95, 0.72], ...paint, rough: 0.5, color: FUR, snow: 0 });
}
/** A card that lies in the slot: it is as long as a hand is wide, and comes out toward +z. */
export const SLIP = [0.042, 0.066];
export function card(k, ink, w = SLIP[0], h = SLIP[1]) {
  block(k, w, 0.0012, h, { kind: 'paper', color: 'paper', snow: 0, bevel: 0 });
  if (!k.d) return;
  k.quad(w, h, { at: [0, 0.0008, 0], rot: [-PI / 2, 0, 0], kind: 'paper', color: 'paper', ink: half(ink.card, 1), snow: 0, glow: 0.05 });
  k.quad(w, h, { at: [0, -0.0008, 0], rot: [PI / 2, 0, 0], kind: 'paper', color: 'paper', ink: half(ink.card, 0), snow: 0 });
}
/** One of the five on the felt, face down. */
export function dealt(k, ink) {
  block(k, 0.03, 0.0012, 0.043, { kind: 'paper', color: 'paper', snow: 0, bevel: 0 });
  if (k.d)
    k.quad(0.03, 0.043, {
      at: [0, 0.0008, 0],
      rot: [-PI / 2, 0, 0],
      kind: 'paper',
      color: 'paper',
      ink: half(ink.card, 0),
      snow: 0,
      glow: 0.04,
    });
}
export function lever(k) {
  bar(k, [0, 0, 0], [0.014, 0.075, 0], 0.0052, { kind: 'metal', color: 'brass', snow: 0, sides: [3, 4, 8] });
  k.ball(0.0135, { at: [0.0155, 0.083, 0], sub: k.d === 2 ? 2 : 1, ...paint, color: 'signal', rough: 0.18, snow: 0.2 });
  k.cyl(0.012, 0.012, 0.014, { rot: [0, 0, PI / 2], seg: 14, kind: 'metal', color: 'brass', snow: 0, bevel: 0.002 });
}
/** A lit bulb, larger than the one of glass it goes over. */
export const lit = (k, i) => bead(k, BULBS[i], 0.0116, { kind: 'flame', color: i % 2 ? 'amber' : 'lantern' });

/** Chest and shoulders in a western shirt, about JOINT.body: his outline from the belt to the collar. */
const CHEST = [[0.05, 0], [0.059, 0.03], [0.0655, 0.07], [0.0675, 0.1], [0.0625, 0.125], [0.046, 0.143], [0.024, 0.152], [0.001, 0.154]]; // prettier-ignore
const girth = (y) => {
  let i = 0;
  while (i < CHEST.length - 2 && y > CHEST[i + 1][1]) i++;
  const [r0, y0] = CHEST[i],
    [r1, y1] = CHEST[i + 1];
  return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
};
/** The lower edge of the yoke: two points in front and two behind. */
const yoke = (a) => 0.1105 - 0.017 * (1 - abs((((((a / PI) * 2) % 1) + 1) % 1) - 0.5) * 2) ** 1.6;
export function torso(k) {
  const fine = k.d === 2,
    shirt = { kind: 'cloth', color: 'riverBlue', snow: 0 },
    flat = [1.04, 1, 0.68];
  k.lathe(CHEST, { seg: fine ? 40 : 12, scale: flat, ...shirt, crease: 3, glow: 0.03 });
  const on = (a, y, more = 0.0026) => {
    const q = girth(y) + more;
    return [sin(a) * q * flat[0], y, cos(a) * q * flat[2]];
  };
  k.sheet((u, v) => on(u * TAU, lerp(yoke(u * TAU), 0.1525, v)), ...[[8, 1], [14, 2], [48, 7]][k.d], { exact: true, ...shirt, color: 'felt', glow: 0.03 }); // prettier-ignore
  if (fine) {
    k.tube(Array.from({ length: 65 }, (_, i) => on((i / 64) * TAU, yoke((i / 64) * TAU), 0.0027)), 0.0012, { seg: 5, steps: 96, straight: true, closed: false, caps: false, kind: 'metal', color: GOLD, snow: 0 }); // prettier-ignore
    // a rose is stitched on either side
    for (const s of [-1, 1]) {
      const [x, y, z] = on(s * 0.72, 0.124, 0.0032);
      k.at([x, y, z], [-0.5, s * 0.72, 0], () => {
        for (let i = 0; i < 6; i++)
          bead(k, [sin((i / 6) * TAU) * 0.0042, cos((i / 6) * TAU) * 0.0042, 0], 0.0027, {
            kind: 'cloth',
            color: 'signal',
            scale: [1, 1, 0.45],
          });
        bead(k, [0, 0, 0.0006], 0.0024, { kind: 'cloth', color: 'amber', scale: [1, 1, 0.5] });
        for (const e of [-1, 1])
          bead(k, [e * 0.0095, -0.0045, 0], 0.0036, { kind: 'cloth', color: 'pineLight', scale: [1.3, 0.5, 0.4], rot: [0, 0, e * -0.5] });
      });
    }
  }
  if (fine) {
    // pearl snaps, a collar, a bolo tie with its stone
    for (let i = 0; i < 4; i++)
      k.ball(0.0024, { at: [0, 0.022 + i * 0.021, 0.0415 + i * 0.0012], sub: 1, kind: 'lacquer', color: 'felt', rough: 0.12, snow: 0 });
    for (const s of [-1, 1]) {
      k.extrude([[0, 0], [0.021, 0.007], [0.0185, -0.014], [0.007, -0.021]], 0.0035, { at: [s * 0.002, 0.147, 0.026], rot: [-0.72, s * 0.3, 0], scale: [s, 1, 1], kind: 'cloth', color: 'felt', snow: 0, bevel: 0.001 }); // prettier-ignore
      k.tube([[s * 0.009, 0.145, 0.031], [s * 0.0035, 0.128, 0.043], [s * 0.004, 0.09, 0.0475], [s * 0.0055, 0.068, 0.0475]], 0.0014, { seg: 5, steps: 10, kind: 'leather', color: 'ink', snow: 0 }); // prettier-ignore
      k.cyl(0.0016, 0.0022, 0.009, { at: [s * 0.0056, 0.064, 0.0476], seg: 6, kind: 'metal', color: 'silver', snow: 0 });
    }
    k.ball(0.0085, { at: [0, 0.125, 0.0455], scale: [0.86, 1.15, 0.45], sub: 2, kind: 'metal', color: 'silver', rough: 0.2, snow: 0 });
    k.ball(0.006, { at: [0, 0.125, 0.0482], scale: [0.86, 1.15, 0.5], sub: 2, kind: 'lacquer', color: 'turquoise', rough: 0.12, snow: 0 });
  }
  k.cyl(0.0165, 0.0155, 0.03, { at: [0, 0.158, 0.002], seg: 14, kind: 'skin', color: SKIN, snow: 0, open: true });
}

/** The head on its neck: everything but the lids and the moustache. */
export function head(k) {
  const fine = k.d === 2,
    skin = { kind: 'skin', color: SKIN, snow: 0 };
  k.ball(0.0365, { at: [0, 0.04, 0.0], scale: [0.93, 1.12, 0.98], sub: fine ? 3 : 1, ...skin });
  k.ball(0.0245, { at: [0, 0.0165, 0.012], scale: [1.02, 0.8, 0.95], sub: fine ? 3 : 1, ...skin });
  k.ball(0.0092, {
    at: [0, 0.033, 0.039],
    scale: [0.95, 1.05, 1.05],
    sub: fine ? 2 : 1,
    kind: 'skin',
    color: mixColor(SKIN, 'wine', 0.24),
    snow: 0,
  });
  for (const s of [-1, 1]) {
    k.ball(0.0108, {
      at: [s * 0.0195, 0.029, 0.0265],
      scale: [1, 0.85, 0.7],
      sub: fine ? 2 : 1,
      kind: 'skin',
      color: mixColor(SKIN, 'wine', 0.2),
      snow: 0,
    });
    k.ball(0.0085, { at: [s * 0.0345, 0.038, 0.0], scale: [0.45, 1.15, 0.85], sub: 1, ...skin });
    // eyes that have watched ten thousand rides
    k.ball(0.0078, {
      at: [s * 0.0135, JOINT.eyes[1], JOINT.eyes[2] - 0.0045],
      sub: fine ? 2 : 1,
      kind: 'lacquer',
      color: 'felt',
      rough: 0.12,
      snow: 0,
    });
    // brows like two drifts
    if (fine)
      k.tube([[s * 0.0045, 0.0545, 0.0365], [s * 0.0135, 0.0595, 0.034], [s * 0.0235, 0.0555, 0.025]], (t) => 0.0028 + 0.0016 * sin(t * PI), { seg: 8, steps: 8, kind: 'wool', color: HAIR, snow: 0 }); // prettier-ignore
    else block(k, 0.018, 0.005, 0.006, { at: [s * 0.0135, 0.0575, 0.034], rot: [0, s * 0.35, 0], kind: 'wool', color: HAIR, snow: 0 });
    // white hair over the ears
    k.ball(0.0135, { at: [s * 0.029, 0.047, -0.012], scale: [0.6, 1.25, 1.25], sub: fine ? 2 : 1, kind: 'wool', color: HAIR, snow: 0 });
  }
  if (fine) k.ball(0.03, { at: [0, 0.032, -0.0125], scale: [1, 0.85, 0.85], sub: 2, kind: 'wool', color: HAIR, snow: 0 });
}
/** Both pupils, about the middle between the eyes: they look where he looks. */
export const pupils = (k) => {
  const disc = (x, z, r, o) => k.ball(r, { at: [x, 0, z], sub: 1, scale: [1, 1, 0.32], kind: 'lacquer', rough: 0.05, snow: 0, ...o });
  for (const s of [-1, 1]) {
    disc(s * 0.0132, 0.00235, 0.0046, { color: 'riverBlue' });
    disc(s * 0.0132, 0.0033, 0.0029, { color: 'ink' });
    if (k.d === 2) bead(k, [s * 0.0132 - 0.0013, 0.0015, 0.0044], 0.0009, { kind: 'lacquer', color: 'felt' });
  }
};
/** Upper lids: half shells about the axis through both eyes. Turned back they are open. */
export const lids = (k) => {
  for (const s of [-1, 1]) k.at([s * 0.0135, 0, -0.0045], null, () => k.lathe([[0.0086, 0], [0.0082, 0.0028], [0.0066, 0.0056], [0.0036, 0.0078], [0.0001, 0.0086]], { seg: k.d === 2 ? 16 : 10, kind: 'skin', color: mixColor(SKIN, 'wine', 0.12), snow: 0, crease: 3, rot: [PI / 2, 0, 0], two: true })); // prettier-ignore
};
/** A moustache with a will of its own, about the middle of his lip. */
export function moustache(k) {
  const fine = k.d === 2;
  for (const s of [-1, 1])
    k.tube(
      [[s * 0.0005, 0.0035, 0.0045], [s * 0.0125, 0.0005, 0.0045], [s * 0.0265, -0.0065, -0.002], [s * 0.0385, -0.0035, -0.008], [s * 0.0435, 0.0075, -0.008], [s * 0.0375, 0.0125, -0.005]], // prettier-ignore
      (t) => 0.0068 * (1 - t) ** 0.55 * (0.62 + 0.6 * sin(t * PI * 0.62)) + 0.0009,
      { seg: fine ? 9 : 7, steps: fine ? 20 : 12, kind: 'wool', color: HAIR, snow: 0 },
    );
  k.ball(0.0062, {
    at: [0, -0.0145, 0.0005],
    scale: [1.35, 0.7, 0.7],
    sub: fine ? 2 : 1,
    kind: 'skin',
    color: mixColor(SKIN, 'wine', 0.3),
    snow: 0,
  });
}
/** The hat, about the middle of its brim. */
export function hat(k) {
  const fine = k.d === 2,
    felt = { kind: 'cloth', color: 'felt', snow: 0, glow: 0.02 },
    n = fine ? 40 : 14;
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        x = sin(a),
        z = cos(a),
        q = 0.03 + v * (0.044 - 0.004 * z * z);
      return [x * q * 1.02, 0.0225 * v * v * x * x - 0.0065 * v * v * z * z, z * q * 1.08];
    },
    n,
    fine ? 6 : 2,
    { exact: true, two: true, ...felt },
  );
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        x = sin(a),
        z = cos(a),
        t = Math.min(1, v * 1.5),
        over = max(0, v * 3 - 2),
        pinch = 1 - 0.2 * t * max(0, z) ** 2 * abs(x) * 1.6,
        q = (0.0335 - 0.0045 * t) * (1 - over * 0.98) * pinch;
      return [x * q, 0.043 * t + 0.004 * sin(over * PI) - 0.0115 * over * over * (1 - 0.4 * abs(z)) - 0.003 * t * max(0, z), z * q * 1.12];
    },
    n,
    fine ? 12 : 4,
    { exact: true, ...felt },
  );
  k.cyl(0.0342, 0.0336, 0.0095, {
    at: [0, 0.0055, 0],
    scale: [1, 1, 1.12],
    seg: fine ? 36 : 22,
    open: true,
    kind: 'leather',
    color: 'leather',
    snow: 0,
  });
  if (fine) k.ball(0.0042, { at: [-0.0335, 0.0055, 0.004], scale: [0.4, 1, 1.2], sub: 1, kind: 'metal', color: 'silver', snow: 0 });
}
/** An arm lies along +y from its joint; the back of the hand looks along +z. */
export function upperArm(k) {
  const l = JOINT.upper;
  k.tube([[0, -0.004, 0], [0, l * 0.5, 0], [0, l, 0]], (t) => 0.0182 - 0.003 * t, { seg: k.d === 2 ? 12 : 9, steps: k.d === 2 ? 8 : 2, caps: false, kind: 'cloth', color: 'riverBlue', snow: 0, glow: 0.02 }); // prettier-ignore
  k.ball(0.0186, { at: [0, 0.001, 0], sub: k.d === 2 ? 2 : 1, kind: 'cloth', color: 'riverBlue', snow: 0, glow: 0.02 });
  k.ball(0.0153, { at: [0, l, 0], sub: k.d === 2 ? 2 : 1, kind: 'cloth', color: 'riverBlue', snow: 0, glow: 0.02 });
}
export function foreArm(k, s) {
  const fine = k.d === 2,
    l = JOINT.fore;
  k.tube([[0, -0.002, 0], [0, l * 0.45, 0], [0, l * 0.86, 0]], (t) => 0.0148 - 0.0018 * t, { seg: fine ? 12 : 9, steps: fine ? 6 : 2, kind: 'cloth', color: 'riverBlue', snow: 0, glow: 0.02 }); // prettier-ignore
  k.cyl(0.0148, 0.0142, 0.013, { at: [0, l * 0.84, 0], seg: 14, kind: 'cloth', color: 'felt', snow: 0 });
  const skin = { kind: 'skin', color: SKIN, snow: 0 };
  k.ball(0.0125, { at: [0, l + 0.0085, 0], scale: [0.95, 1.1, 0.52], sub: fine ? 2 : 1, ...skin });
  if (!fine) return void block(k, 0.018, 0.02, 0.006, { at: [0, l + 0.024, -0.001], ...skin });
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0056,
      n = 0.0215 - abs(i - 1.4) * 0.0025;
    k.tube([[x * 0.9, l + 0.014, 0.0005], [x * 1.08, l + 0.014 + n * 0.55, 0.0005], [x * 1.12, l + 0.014 + n, -0.0055]], (t) => 0.0033 - 0.0006 * t, { seg: 7, steps: 6, ...skin }); // prettier-ignore
  }
  k.tube(
    [
      [s * 0.0095, l + 0.004, -0.001],
      [s * 0.017, l + 0.012, -0.004],
      [s * 0.0175, l + 0.021, -0.0065],
    ],
    0.0034,
    { seg: 7, steps: 5, ...skin },
  );
  // a ring with a horseshoe, too large to be real
  hoop(k, 0.0036, 0.0009, {
    at: [s * -0.0028, l + 0.0215, 0.0005],
    rot: [PI / 2, 0, 0],
    around: [6, 8, 14],
    sides: [3, 3, 5],
    kind: 'metal',
    color: GOLD,
    snow: 0,
  });
}
