// Something else. Nobody has built this one yet: a clean wooden floor, a banner with the visitor's own words, and people who have already begun. A groundskeeper
// rolls out the bowl with the cart he does the ball diamonds with, an architect puts in the aisles with a piece of chalk on a long stick, and a child draws the heart.
//
// The floor draws itself (lib/chalk.js) and the three only follow their lines. When everything is there she plays hopscotch, he has a coffee, and whoever taps the floor
// leaves a mark of their own. Chalk is patient: one tap on the drawing, and they start again.
import { HAND, SHOW, fitText, wrapText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { TAU, rng } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { AISLES, FLOOR, INSIDE, roofAt } from '../shape.js';
import { bake, boards, mix, spot } from './kitchen/craft.js';
import { cross } from './kitchen/moves.js';
import { CHAIR, headscarf, wheelchair } from './kitchen/neighbours.js';
import { bench, crate, mug, strew, trestle } from './kitchen/pantry.js';
import { faced, put } from './kitchen/people.js';
import { Drawing, MARKS, chalk, heart, marks, move, places, ring, shoe, star, word } from './lib/chalk.js';
import { dog } from './lib/dog.js';
import { align, arm, breathe, leg, reach, swing } from './lib/moves.js';
import { Spray } from './lib/spray.js';
import { crisp, pipe } from './lib/stage.js';

const { sin, cos, PI, min, max, abs, atan2, hypot, floor, exp } = Math,
  Y = FLOOR.y,
  S = INSIDE;

// ---- the drawing -------------------------------------------------------------------------------------
const SEATS = [0.82, 1.1], //  the plan of the bowl is a horseshoe, open where the banner hangs
  OPEN = 2.52;
const HOP = { x: -0.375, z: 1.37, c: 0.125, rows: [[1], [2], [3], [4, 5], [6], [7, 8]] };
const HAT = [[[-1, -0.06], [-0.6, 0.1], [0, 0.15], [0.6, 0.1], [1, -0.06]], [[-0.56, 0.06], [-0.46, -0.5], [-0.2, -0.66], [0, -0.52], [0.2, -0.66], [0.46, -0.5], [0.56, 0.06]]]; // prettier-ignore
const bent = (a, b, by, n = 9) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, q = 4 * t * (1 - t) * by, l = hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t + ((b[1] - a[1]) / l) * q, a[1] + (b[1] - a[1]) * t - ((b[0] - a[0]) / l) * q]; }); // prettier-ignore
/** An arrow with a bow in it, shaft first. */
const arrow = (a, b, by) => {
  const s = bent(a, b, by),
    [p, q] = [s[s.length - 2], s[s.length - 1]],
    h = atan2(q[0] - p[0], q[1] - p[1]),
    barb = (e) => [q[0] - sin(h + e) * 0.085, q[1] - cos(h + e) * 0.085];
  return [s, [barb(0.6), q, barb(-0.6)]];
};
const aisles = AISLES.map((a) => (a > PI ? a - TAU : a))
  .filter((a) => abs(a) < OPEN)
  .sort((a, b) => a - b);
const scotch = [];
HOP.rows.forEach((row, i) => {
  const [a, b, h, z] = [HOP.x + i * HOP.c, HOP.x + (i + 1) * HOP.c, (row.length * HOP.c) / 2, HOP.z],
    box = [[a, z - h], [b, z - h], [b, z + h], [a, z + h]]; // prettier-ignore
  scotch.push(i === 0 || row.length > 1 ? [...box, box[0]] : box);
  if (row.length > 1) scotch.push([[a, z], [b, z]]); // prettier-ignore
  row.forEach((n, j) => {
    for (const p of word(String(n), a + 0.042, z + (row.length > 1 ? (j ? -0.028 : 0.097) : 0.035), 0.07))
      scotch.push({ p, tone: [1, 3, 2][n % 3], wide: 0.0095 });
  });
});
const plan = new Drawing([
  {
    speed: 0.46,
    wide: 0.021,
    wob: 0.0012,
    lines: [[...ring(0, 0, SEATS[1], -OPEN, OPEN, 60), ...ring(0, 0, SEATS[0], OPEN, -OPEN, 50), ring(0, 0, SEATS[1], -OPEN, OPEN, 1)[0]]],
  },
  {
    speed: 0.44,
    wide: 0.0135,
    late: 4,
    lines: [
      ...aisles.map((a, i) => (i % 2 ? [...SEATS] : [...SEATS].reverse()).map((r) => [sin(a) * r, cos(a) * r])),
      ...arrow([0.62, 0.17], [0.27, -0.03], -0.07),
      ...arrow([-0.62, 0.17], [-0.27, -0.03], 0.07),
      ...word('YOURS', -0.47, 0.58, 0.215).map((p) => ({ p, wide: 0.02 })),
    ],
  },
  {
    speed: 0.36,
    wide: 0.0165,
    late: 11,
    lines: [
      { p: move(heart(), 0, -0.13, 0.205), tone: 1, wide: 0.022 },
      ...HAT.map((l) => ({ p: move(l, 0.085, -0.315, 0.13, -0.24), tone: 3 })),
      { p: move(star(), -0.42, -0.4, 0.105), tone: 2 },
      { p: move(shoe(), 0.44, -0.4, 0.1), tone: 0 },
      ...scotch,
    ],
  },
]);
const FIRST = 11.5; // when the visitor comes in, this much of it is there already

// ---- where things are ----------------------------------------------------------------------------------
const POLE = { y: 0.8, z: -1.2, half: 0.97 },
  CLOTH = { w: 1.8, h: 0.6 },
  TOWER = { x: 1.05, z: -1.07, up: 0.56, w: 0.2, d: 0.19 },
  LADDER = { x: -0.62, z: -1.05, up: 0.022 },
  inward = (x, z) => atan2(-x, -z),
  at = (x, z, turn = 0) => ({ x, z, h: inward(x, z) + turn }),
  SAW = at(-1.27, 0.5),
  DESK = at(1.27, 0.52),
  CAFE = at(1.41, -0.36),
  LUMBER = at(-1.43, -0.3),
  BULB = [0.4, -0.97],
  BENCH = 0.155; // what one saws on
/** From the frame of a spot to the building. */
const from = (s, x, z) => [s.x + (x * cos(s.h) + z * sin(s.h)) * S, s.z + (-x * sin(s.h) + z * cos(s.h)) * S];
const GLUE = from(DESK, 0.03, 0.02), // the cardboard Dome
  GLUER = from(DESK, 0.03, -0.155), // whoever builds it, saws, and folds planes
  SAWYER = from(SAW, 0.045, 0),
  CUT = from(SAW, 0.045, 0.16),
  PERCH = from(LUMBER, 0.02, 0),
  Q = 0.088 / 4.15;
const model = (r, a) => [sin(a) * r * Q, roofAt(sin(a) * r, cos(a) * r) * Q, cos(a) * r * Q];

export default {
  id: 'own',
  house: 0.42,
  crowd: 0.3,
  rise: true,
  board: ['THE FLOOR', 'IS YOURS'],
  sound: [['crowd.murmur', 0.16]],
  ink: 1024,

  write(ctx, h) {
    ctx.ink.region('banner', 1008, 336, (c, { w, h: H }) => {
      const said = h.idea().trim(),
        red = css('signal'),
        ink = '#26324a';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineCap = 'round';
      // as large as the cloth allows, on as many lines as that takes
      const write = (text, x, y, W, room, most, tone) => {
        const lead = /[^\u0000-\u024f\u2000-\u206f]/.test(text) ? 1.12 : 0.8; // other scripts stand taller than our brush
        let size = most,
          lines = [text];
        for (; size > 20; size *= 0.95) {
          c.font = `700 ${size}px ${HAND}`;
          lines = wrapText(c, text, W).filter(Boolean);
          if (lines.length * size * lead <= room * (lead > 1 ? 1.1 : 1) && lines.every((l) => c.measureText(l).width <= W)) break;
        }
        c.fillStyle = tone;
        const R = rng(`own:${text}`);
        lines.forEach((l, i) => {
          c.save();
          c.translate(x, y + (i - (lines.length - 1) / 2) * size * lead);
          c.rotate(-0.012 + (R() - 0.5) * 0.018);
          c.fillText(l, 0, 0);
          c.restore();
        });
      };
      if (said) write(said, w / 2, H * 0.46, w * 0.84, H * 0.68, 230, red);
      else {
        write('What would you do with it?', w / 2, H * 0.42, w * 0.86, H * 0.45, 170, red);
        write('Tell us. The floor is yours.', w / 2, H * 0.73, w * 0.6, 60, 58, ink);
      }
      // a rope under it, painted by somebody who is not done yet
      c.strokeStyle = said ? ink : red;
      c.lineWidth = 7;
      c.beginPath();
      for (let i = 0; i <= 90; i++) {
        const u = i / 90,
          x = w * (0.17 + 0.71 * u),
          y = H * 0.895 + 5 * sin(u * 9) + 5 * sin(u * 80) * 0.5;
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.stroke();
      const one = (pts, x, y, s, tone) => {
        c.fillStyle = tone;
        c.beginPath();
        for (const [a, b] of pts) c.lineTo(x + a * s, y + b * s);
        c.fill();
      };
      one(heart(), w * 0.925, H * 0.86, 24, red);
      one(star(), w * 0.055, H * 0.17, 21, '#d99a2b');
      one(star(), w * 0.945, H * 0.17, 21, '#d99a2b');
      // drops
      c.fillStyle = red;
      for (const [x, y, r] of [[0.23, 0.955, 3], [0.236, 0.975, 2], [0.61, 0.95, 2.5], [0.79, 0.965, 3]]) (c.beginPath(), c.arc(x * w, y * H, r, 0, TAU), c.fill()); // prettier-ignore
    });
    ctx.ink.region('sheet', 384, 256, (c, { w, h: H }) => {
      // the drawing everybody works from. Its middle is empty
      c.fillStyle = '#1f4a78';
      c.fillRect(0, 0, w, H);
      c.strokeStyle = '#dbe8f2';
      c.lineWidth = 1.5;
      c.globalAlpha = 0.22;
      for (let i = 1; i < 12; i++) (c.beginPath(), c.moveTo((i * w) / 12, 0), c.lineTo((i * w) / 12, H), c.stroke());
      for (let i = 1; i < 8; i++) (c.beginPath(), c.moveTo(0, (i * H) / 8), c.lineTo(w, (i * H) / 8), c.stroke());
      c.globalAlpha = 1;
      c.lineWidth = 3;
      for (const r of [104, 84, 58]) (c.beginPath(), c.ellipse(w * 0.36, H / 2, r, r, 0, 0, TAU), c.stroke());
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * TAU;
        c.beginPath();
        c.moveTo(w * 0.36 + sin(a) * 58, H / 2 + cos(a) * 58);
        c.lineTo(w * 0.36 + sin(a) * 104, H / 2 + cos(a) * 104);
        c.stroke();
      }
      c.fillStyle = '#dbe8f2';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 74px ${HAND}`;
      c.fillText('?', w * 0.36, H * 0.52);
      c.font = `700 30px ${HAND}`;
      c.fillText('high side', w * 0.83, H * 0.2);
      c.fillText('low side', w * 0.83, H * 0.34);
      // the saddle from the side
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        c.lineTo(w * (0.69 + 0.27 * u), H * (0.6 - 0.09 * u + 0.05 * sin(u * PI)));
      }
      c.lineTo(w * 0.94, H * 0.74);
      c.lineTo(w * 0.71, H * 0.74);
      c.closePath();
      c.stroke();
    });
    ctx.ink.region('yours', 256, 304, (c, { w, h: H }) => {
      c.fillStyle = '#23262b';
      c.fillRect(0, 0, w, H);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#f0ead8';
      c.font = `700 62px ${HAND}`;
      c.fillText('Chalk is in', w / 2, H * 0.17);
      c.fillText('the bucket.', w / 2, H * 0.36);
      c.fillStyle = '#e8b84a';
      c.font = `700 44px ${HAND}`;
      c.fillText('Go ahead.', w / 2, H * 0.6);
      c.strokeStyle = '#e06a63';
      c.lineWidth = 7;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(w * 0.36, H * 0.75);
      c.quadraticCurveTo(w * 0.6, H * 0.76, w * 0.66, H * 0.91);
      c.moveTo(w * 0.55, H * 0.87);
      c.lineTo(w * 0.665, H * 0.925);
      c.lineTo(w * 0.74, H * 0.83);
      c.stroke();
    });
    ctx.ink.region('coffee', 256, 88, (c, { w, h: H }) => {
      c.fillStyle = css('signal');
      c.fillRect(0, 0, w, H);
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'THINKING COFFEE', w * 0.88, H * 0.6, SHOW);
      c.fillText('THINKING COFFEE', w / 2, H * 0.54);
    });
  },

  static(k, ctx) {
    crisp(k);
    const wood = { kind: 'wood', color: 'board', snow: 0 },
      steel = { kind: 'metal', color: 'silver', rough: 0.4, snow: 0 },
      fine = k.d === 2;
    boards(k, { r: 1.71, w: 0.086, long: 0.95, color: mix('board', 'walnut', 0.42), dark: 'walnut', tones: 0.24, y: 0, rough: 0.5 });

    // ---- what the banner hangs from: a pole, and ropes up to the rafters
    k.tube([[-POLE.half, Y + 0, 0], [POLE.half, Y + 0, 0]].map(([x]) => [x, POLE.y, POLE.z]), 0.0125, { straight: true, steps: 1, seg: 9, ...wood, color: 'cedarwood' }); // prettier-ignore
    for (const x of [-0.72, 0, 0.72]) {
      k.tube([[x, POLE.y + 0.01, POLE.z], [x * 0.97, 1.21, POLE.z]], 0.0042, { straight: true, steps: 1, seg: 5, kind: 'straw', color: 'rawhide', snow: 0 }); // prettier-ignore
      if (k.d) k.tube([[x - 0.012, POLE.y, POLE.z - 0.014], [x, POLE.y + 0.017, POLE.z + 0.004], [x + 0.012, POLE.y, POLE.z + 0.014], [x, POLE.y - 0.016, POLE.z], [x - 0.006, POLE.y, POLE.z - 0.014]], 0.0045, { steps: 10, seg: 5, kind: 'straw', color: 'rawhide', snow: 0 }); // prettier-ignore
    }
    if (k.d) for (let i = 0; i < 9; i++) k.cyl(0.0155, 0.0155, 0.007, { at: [(i / 8 - 0.5) * (CLOTH.w - 0.04), POLE.y, POLE.z], rot: [0, 0, PI / 2], seg: 9, open: true, kind: 'metal', color: 'brass', snow: 0 }); // prettier-ignore

    tower(k);
    k.at([LADDER.x, Y, LADDER.z], [0, PI, 0], () => ladder(k, LADDER.up - Y), 1);

    // ---- a drop cloth with paint on it, and the pails
    k.sheet((u, v) => { const a = u * TAU, r = (0.2 + 0.03 * sin(a * 3 + 1) + 0.016 * sin(a * 7)) * v; return [LADDER.x + 0.02 + sin(a) * r * 1.15, Y + 0.003 + (fine ? 0.0022 * sin(a * 5 + v * 9) * v : 0), LADDER.z + 0.05 + cos(a) * r * 0.78]; }, 26, 3, { exact: k.d > 0, kind: 'cloth', color: mix('canvas', 'canvasDark', 0.35), snow: 0, tint: (x, _, z) => (sin(x * 61) * sin(z * 73) > 0.86 ? 'signal' : null) }); // prettier-ignore
    for (const [x, z, color] of [[-0.42, -0.98, 'signal'], [-0.36, -0.93, 'amber'], [-0.86, -0.97, 'riverBlue']]) spot(k, x, z, x * 7, () => pail(k, color)); // prettier-ignore

    // ---- the light that is always on
    spot(k, BULB[0], BULB[1], 0, () => {
      k.cyl(0.055, 0.05, 0.012, { at: [0, 0.006, 0], seg: 16, kind: 'metal', color: 'iron', snow: 0 });
      k.cyl(0.0048, 0.0048, 0.42, { at: [0, 0.215, 0], seg: 6, kind: 'metal', color: 'iron', snow: 0 });
      if (k.d) for (let i = 0; i < 6; i++) { const a = (i / 6) * PI; k.tube(Array.from({ length: 9 }, (_, j) => { const q = (j / 8) * TAU; return [sin(q) * 0.03 * cos(a), 0.462 - cos(q) * 0.038, sin(q) * 0.03 * sin(a)]; }), 0.0012, { straight: true, steps: 8, seg: 3, ...steel, color: 'iron' }); } // prettier-ignore
      k.ball(0.0185, { at: [0, 0.462, 0], scale: [1, 1.2, 1], sub: 2, kind: 'flame', color: 'lantern', snow: 0 });
    });

    // ---- wood and a saw
    spot(k, SAW.x, SAW.z, SAW.h, () => {
      for (const x of [-0.15, 0.15]) k.at([x, 0, 0.13], null, () => sawhorse(k));
      k.box(0.56, 0.014, 0.075, { at: [0.03, BENCH + 0.007, 0.13], rot: [0, 0.04, 0], bevel: 0.002, ...wood });
      k.box(0.44, 0.014, 0.05, {
        at: [0.0, 0.0085, 0.27],
        rot: [0, 0.21, 0],
        bevel: 0.002,
        ...wood,
        color: mix('board', 'canvasDark', 0.3),
      });
      for (let i = 0; k.d && i < 5; i++) k.box(0.07 + 0.02 * ((i * 7) % 3), 0.014, 0.05, { at: [-0.29 + 0.03 * (i % 2), 0.008 + 0.0145 * (i >> 1), 0.17 + 0.05 * (i % 3)], rot: [0, i * 1.7, 0], bevel: 0.002, ...wood }); // prettier-ignore
      strew(k, fine ? 90 : 0, (R) => [(R() - 0.5) * 0.3, 0.06 + R() * 0.2], {
        long: 0.016,
        wide: 0.003,
        colors: [mix('board', 'canvas', 0.5), 'board'],
        kind: 'wood',
        seed: 7,
      });
      k.at([0.35, 0, 0.02], [0, -0.5, 0], () => toolbox(k));
    });
    // and what has not been sawn yet: one can sit on it
    spot(k, LUMBER.x, LUMBER.z, LUMBER.h, () => {
      const R = rng('own:lumber');
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4 - (j === 3 ? 1 : 0); i++)
          k.box(0.5 - R() * 0.05, 0.022, 0.034, { at: [(R() - 0.5) * 0.05, 0.03 + j * 0.0245, (i - 1.5) * 0.036], rot: [0, (R() - 0.5) * 0.02, 0], bevel: 0.002, ...wood, color: mix('board', i + j === 3 ? 'cedarwood' : 'canvasDark', 0.1 + 0.4 * R()) }); // prettier-ignore
      if (k.d) for (const x of [-0.17, 0.17]) k.box(0.024, 0.018, 0.16, { at: [x, 0.009, 0], bevel: 0.002, ...wood, color: 'weathered' });
      // paper that did not fly
      for (let i = 0; fine && i < 6; i++) k.at([0.13 + R() * 0.26, 0.001, 0.13 + R() * 0.2], [0, R() * TAU, 0], () => dart(k, { kind: 'paper', color: i % 3 ? 'paper' : 'turquoise', snow: 0 }), 0.9); // prettier-ignore
    });

    // ---- the table with the plan, and a Dome of cardboard. Its middle is empty as well, on purpose
    spot(k, DESK.x, DESK.z, DESK.h, () => {
      trestle(k, 0.42, { w: 0.23, y: 0.182 });
      if (!k.d) return;
      k.quad(0.2, 0.135, {
        at: [-0.085, 0.1835, 0.035],
        rot: [-PI / 2, 0, 0.12],
        kind: 'paper',
        color: 'paper',
        snow: 0,
        ink: ctx.ink.region('sheet'),
      });
      k.at([0.03, 0.183, 0.02], null, () => {
        const card = { kind: 'paper', color: mix('rawhide', 'canvasDark', 0.45), snow: 0 };
        k.at([0, 0, 0], [0, -DESK.h, 0], () => {
          k.cyl(0.108, 0.108, 0.004, { at: [0, 0.002, 0], seg: 28, ...card, color: mix('rawhide', 'leather', 0.25) });
          k.sheet((u, v) => { const a = u * TAU, r = 3.55 + 0.5 * v, [x, y, z] = model(r, a); return [x, 0.004 + (y - 0.004) * v, z]; }, fine ? 40 : 24, 2, { exact: true, thick: 0.0016, ...card }); // prettier-ignore
          // a heart, where everybody else would have put an answer
          k.extrude(heart(18).slice(1).map(([x, y]) => [x * 0.011, -y * 0.011]).reverse(), 0.003, { at: [0, 0.018, 0], kind: 'neon', color: 'neonRed', snow: 0 }); // prettier-ignore
        });
      });
      for (const [x, z, r] of [[0.15, -0.07, 0.4], [0.17, -0.055, 0.9]]) k.tube([[x - 0.05, 0.19, z], [x + 0.05, 0.19, z + 0.05 * r]], 0.0085, { straight: true, steps: 1, seg: 9, kind: 'paper', color: 'paper', snow: 0 }); // prettier-ignore
      k.at([-0.185, 0.182, -0.06], [0, 0.6, 0], () => mug(k, { color: 'signal' }));
      k.box(0.034, 0.0022, 0.002, { at: [-0.06, 0.1846, 0.085], rot: [0, 0.5, 0], kind: 'wood', color: 'amber', bevel: 0, snow: 0 });
      // a lamp that looks over one's shoulder
      k.tube(
        [
          [-0.2, 0.182, 0.08],
          [-0.22, 0.28, 0.04],
          [-0.14, 0.335, 0.045],
        ],
        0.0036,
        { straight: true, seg: 5, kind: 'metal', color: 'signal', snow: 0 },
      );
      k.lathe(
        [
          [0.03, -0.012],
          [0.012, 0.012],
          [0, 0.014],
        ],
        { at: [-0.128, 0.33, 0.045], rot: [0, 0, -0.35], seg: 14, kind: 'metal', color: 'signal', snow: 0 },
      );
      k.ball(0.0105, { at: [-0.131, 0.32, 0.045], sub: 1, kind: 'flame', color: 'lantern', snow: 0 });
      k.at([0.29, 0, 0.06], null, () => {
        // plans that have not been unrolled
        k.cyl(0.03, 0.034, 0.075, { at: [0, 0.0375, 0], seg: 12, kind: 'metal', color: 'steel', snow: 0 });
        for (let i = 0; i < 5; i++) { const a = i * 1.35; k.tube([[sin(a) * 0.012, 0.03, cos(a) * 0.012], [sin(a) * 0.034, 0.17 + 0.02 * (i % 3), cos(a) * 0.034]], 0.0075, { straight: true, steps: 1, seg: 7, kind: 'paper', color: i === 2 ? 'riverBlue' : 'paper', snow: 0 }); } // prettier-ignore
      });
    });

    // ---- coffee for whoever is thinking
    spot(k, CAFE.x, CAFE.z, CAFE.h, () => {
      trestle(k, 0.34, { w: 0.13, y: 0.182, over: { a: 'signal', b: 'felt', drop: 0.05 } });
      if (!k.d) return;
      k.lathe([[0.034, 0], [0.036, 0.01], [0.036, 0.075], [0.03, 0.088], [0.008, 0.095], [0, 0.098]], { at: [-0.1, 0.183, 0], seg: 16, kind: 'metal', color: 'silver', rough: 0.22, snow: 0, crease: 0.6 }); // prettier-ignore
      k.box(0.008, 0.008, 0.02, { at: [-0.1, 0.2, 0.042], kind: 'metal', color: 'ink', bevel: 0, snow: 0 });
      for (let i = 0; i < 8; i++) k.cyl(0.0085, 0.0105, 0.021, { at: [-0.03 + (i % 4) * 0.024, 0.194 + (i > 5 ? 0.02 : 0), (i >> 2) * 0.026 - 0.028], seg: 8, kind: 'paper', color: i % 3 ? 'felt' : 'signal', snow: 0 }); // prettier-ignore
      k.box(0.085, 0.012, 0.07, { at: [0.11, 0.189, 0.0], rot: [0, 0.2, 0], kind: 'paper', color: 'turquoise', bevel: 0, snow: 0 });
      for (let i = 0; i < 6; i++) k.at([0.11 + ((i % 3) - 1) * 0.025, 0.198, ((i >> 1) % 2 ? 1 : -1) * 0.015], [0, 0.2, 0], () => k.lathe([[0.004, 0], [0.0075, 0.0045], [0.011, 0], [0.0075, -0.0035], [0.004, 0]], { seg: 10, kind: 'paint', color: ['leather', 0xe88aa6, 'canvas'][i % 3], snow: 0 })); // prettier-ignore
      k.quad(0.17, 0.052, {
        at: [0, 0.147, 0.081],
        rot: [-0.1, 0, 0],
        kind: 'paper',
        color: 'felt',
        snow: 0,
        ink: ctx.ink.region('coffee'),
      });
      k.at([0.02, 0, -0.16], null, () => crate(k, { w: 0.13, h: 0.075, d: 0.09 }));
    });

    // ---- at the door: chalk for everybody
    spot(k, -0.73, 1.27, PI + inward(-0.73, 1.27) + 0.1, () => {
      for (const s of [-1, 1]) {
        k.box(0.145, 0.2, 0.006, { at: [0, 0.103, s * 0.03], rot: [-s * 0.29, 0, 0], bevel: 0.002, ...wood, color: 'cedarwood' });
      }
      k.quad(0.13, 0.155, {
        at: [0, 0.111, 0.0325],
        rot: [-0.29, 0, 0],
        kind: 'paint',
        color: 'ink',
        rough: 0.9,
        snow: 0,
        ink: ctx.ink.region('yours'),
      });
      k.at([0.13, 0, 0.06], null, () => {
        k.lathe(
          [
            [0.03, 0],
            [0.037, 0.05],
            [0.034, 0.05],
            [0.029, 0.01],
            [0, 0.01],
          ],
          { seg: 14, kind: 'metal', color: 'signal', snow: 0, crease: 0.6 },
        );
        if (k.d) for (let i = 0; i < 13; i++) { const a = i * 2.4, r = 0.007 * (i % 4); k.cyl(0.0036, 0.0036, 0.045, { at: [sin(a) * r, 0.045 + 0.005 * (i % 3), cos(a) * r], rot: [cos(a) * r * 14, 0, -sin(a) * r * 14], seg: 6, kind: 'paper', color: ['paper', 0xe57d8a, 'amber', 0x6cb1dc][i % 4], snow: 0 }); } // prettier-ignore
      });
    });
    // he has the best place: between the lamp and the sandwiches
    spot(k, 0.83, 1.13, -0.7, () => {
      k.box(0.17, 0.008, 0.13, { at: [0, 0.004, 0], bevel: 0.003, kind: 'wool', color: 'crimson', snow: 0 });
      k.at([0, 0.006, -0.01], null, () => dog(k, { color: 'canvasDark', dark: 'leather' }));
      if (k.d) k.at([0.13, 0, 0.03], null, () => { k.lathe([[0.024, 0], [0.028, 0.013], [0.023, 0.013], [0.019, 0.005], [0, 0.005]], { seg: 13, kind: 'metal', color: 'silver', snow: 0 }); k.ball(0.0125, { at: [-0.035, 0.0125, 0.05], sub: 2, kind: 'wool', color: 0xb8d641, snow: 0 }); }); // prettier-ignore
    });
    spot(k, -1.46, 0.02 + 0.13, 1.4, () => bench(k, 0.26, {}));

    bake(k, {
      house: 0.62,
      ao: 0.9,
      lamps: [
        { at: [BULB[0], Y + 0.462 * S, BULB[1]], color: 'lantern', power: 1.1, radius: 0.62 },
        { at: [...from(DESK, -0.13, 0.045)].flatMap((v, i) => (i ? [Y + 0.3 * S, v] : [v])), color: 'lantern', power: 0.9, radius: 0.4 },
      ],
    });
  },

  setup(ctx, h) {
    const R = rng('own'),
      uDraw = { value: FIRST },
      uWipe = { value: -1 },
      uMark = { value: places() };
    const drawing = h.mesh('chalk', (k) => (plan.build(k), marks(k)), { material: chalk(ctx, { uDraw, uWipe, uMark }), detail: 2 });
    drawing.renderOrder = 1;
    // ---- the banner swings from its pole, and comes down like a blind
    const painted = ctx.ink.region('banner'),
      hangs = (u, v) => {
        const d = 1 - v,
          x = (u - 0.5) * CLOTH.w;
        return [
          x * (1 - 0.006 * d),
          -0.012 - d * CLOTH.h - 0.012 * sin(u * PI * 8) ** 2 * (1 - d) * 0.4,
          0.012 + 0.011 * sin(u * 17 + d * 1.6) * d + 0.007 * sin(u * 41) * (1 - d * 0.7),
        ];
      },
      canvas = { exact: true, kind: 'cloth', color: mix('canvas', 'canvasDark', 0.22), gs: 0.6, snow: 0 };
    const banner = h.mesh(
      'banner',
      (k) => {
        k.sheet(hangs, 56, 8, { ...canvas, ink: painted });
        // paint goes through canvas: whoever sits behind it reads it backwards
        k.sheet((u, v) => { const p = hangs(1 - u, v); p[2] -= 0.003; return p; }, 56, 8, { ...canvas, ink: { ...painted, u0: painted.u1, u1: painted.u0 } }); // prettier-ignore
      },
      { at: [0, POLE.y, POLE.z], detail: 2 },
    );
    let words = null,
      sway = 0,
      down = 0;
    /** The visitor may be writing it at this very moment. */
    const say = () => {
      const now = h.idea();
      if (now === words) return;
      if (words != null) sway = max(sway, 0.5);
      words = now;
      ctx.ink.paint('banner');
      if (now) ctx.ink.loadGlyphs(now).then((news) => news && ctx.ink.paint('banner'));
    };

    // ---- who has come
    const cast = h.folk(
      PEOPLE.map((p) => (p.thing ? p : faced(p))),
      { faces: 4 },
    );
    const dust = new Spray(ctx, h, { most: 200, shape: 'grain' });
    const pose = { x: 0, z: 0, h: 0, down: false, done: false };
    const hands = [
      new Follower(cast, KEEP, 0, { ahead: 0.112, home: [1.14, -0.4, inward(1.14, -0.4) + 0.35], move: rolls }),
      new Follower(cast, ARCH, 1, { ahead: 0.135, home: [-0.36, -0.7, PI + 0.25], move: draws }),
      new Follower(cast, KID, 2, { ahead: 0.066, home: [HOP.x - 0.14, HOP.z, PI / 2], move: scrawls, size: 0.7 }),
    ];
    const kid = hands[2];
    let first = true,
      wait = 0, //    they are on their way back to where they began
      wipe = -1, //   how far the broom has come
      toast = 0,
      joy = 0,
      lid = 0, //     the roof of the cardboard Dome
      open = 0,
      mark = 0,
      hop = 0, //     hopscotch: how many hops so far
      saw = 0,
      cut = 0,
      fly = -6, //    the paper plane: seconds since it was let go
      scratch = 0;
    const start = (at0) => {
      uDraw.value = at0;
      hop = 0;
      kid.play = 0;
    };
    const again = () => {
      if (wipe >= 0 || uDraw.value < 3) return false;
      wipe = 0;
      h.play('whoosh', { gain: 0.35 });
      return true;
    };

    // ---- light
    h.spot({ at: [0, 1.1, -0.15], to: [0, 0.5, POLE.z], color: 0xffe9c6, power: 0.62, angle: 0.72, soft: 0.7 });
    h.spot({ at: [0, 1.15, POLE.z - 0.42], to: [0, 0.45, POLE.z], color: 0xffe2b8, power: 0.4, angle: 1.0, soft: 0.8 });
    h.spot({ at: [0, 1.18, 0.25], to: [0, Y, 0.12], color: 0xffdcae, power: 0.95, angle: 0.98, soft: 0.85 });
    h.spot({
      at: [DESK.x * 0.7, 0.75, DESK.z * 0.9],
      to: [DESK.x, Y + 0.05, DESK.z],
      color: 'lantern',
      power: 0.85,
      angle: 0.62,
      soft: 0.8,
    });
    h.spot({ at: [SAW.x * 0.66, 0.75, SAW.z + 0.2], to: [SAW.x, Y, SAW.z], color: 0xffdcae, power: 0.75, angle: 0.62, soft: 0.8 });
    h.spot({ at: [BULB[0], Y + 0.462 * S, BULB[1] + 0.02], color: 'lantern', power: 0.32, reach: 0.9 });

    // ---- to touch
    h.touch({
      id: 'dome-banner',
      name: 'The banner',
      get meaning() {
        return h.idea()
          ? 'Your own words, painted as large as the cloth allows.'
          : 'It asks everybody the same question. Write your answer on the ballot, and it hangs here.';
      },
      at: [0, POLE.y - 0.3, POLE.z],
      r: 0.42,
      focus: { dist: 2.5, el: 0.14, az: 0 },
      act() {
        sway = 1;
        toast = 1;
        h.play('clap', { at: [0, Y + 0.2, -0.8], gain: 0.5 });
        ctx.dome.crowd.cheer(0.4);
      },
    });
    h.touch({
      id: 'dome-chalk',
      name: 'The plan on the floor',
      meaning: 'Rows of seats, arrows and a heart with a hat on. Chalk is patient: tap it and they start again.',
      at: [0, Y + 0.02, -0.12],
      r: 0.24,
      focus: { dist: 3.1, el: 0.95 },
      act: again,
    });
    h.touch({
      id: 'dome-model',
      name: 'A Dome made of cardboard',
      meaning: 'One to two hundred, with a roof that lifts off. The middle is empty on purpose.',
      at: [GLUE[0], Y + 0.22 * S, GLUE[1]],
      r: 0.12,
      focus: { dist: 0.85, el: 0.62, az: 0.5 },
      act() {
        open = 4.5;
        h.play('paper', { at: [GLUE[0], Y + 0.1, GLUE[1]], gain: 0.6 });
        h.play('chime', { at: [GLUE[0], Y + 0.1, GLUE[1]], gain: 0.4, delay: 0.35 });
      },
    });

    // what a move wants to know is written into an object of theirs
    const O = PEOPLE.map((_, i) => ({ seed: (i * 0.618) % 1, k: 0, h: 0, x: 0, y: 0, z: 0 })),
      hopper = O[KID],
      here = [0, 0, 0];
    O[MAKER].h = CHAIR;
    O[SITS].h = 0.128;

    return {
      plan,
      again,
      get drawn() {
        return uDraw.value;
      },
      enter() {
        start(FIRST);
        uWipe.value = wipe = -1;
        wait = 0;
        first = true;
        down = 0;
        for (const m of uMark.value) m.z = -1;
      },
      tap(q) {
        // whoever comes in may leave something
        const p = h.dir([q[0], 0, q[2]]);
        uMark.value[mark % MARKS].set(p.x, p.z, ctx.u.uTime.value, (R() - 0.5) * 0.9);
        mark++;
        h.play('pen', { at: [q[0], Y, q[2]], gain: 0.7 });
        dust.burst({
          at: [q[0], Y + 0.01, q[2]],
          n: 7,
          go: [0, 0.12, 0],
          spread: 0.1,
          area: 0.05,
          color: 'felt',
          size: 0.0042,
          life: 0.7,
          fall: 0.5,
        });
        joy = 1.6;
        return true;
      },
      update(dt, t) {
        const slow = ctx.calm ? 0.6 : 1;
        say();
        // the banner
        down = min(1, down + dt * 0.8 * slow);
        sway = max(0, sway - dt * 0.28);
        const fall = 1 - (1 - down) ** 3 + (ctx.calm ? 0 : 0.07 * sin(min(1, down) * PI) * down);
        banner.scale.y = max(0.03, fall);
        banner.rotation.x = 0.012 * sin(t * 0.8) + (ctx.calm ? 0.05 : 0.17) * sway * sway * sin(t * 5.2);

        // ---- the drawing: nobody draws while they are still running to where it begins
        if (wipe >= 0) {
          const was = wipe;
          wipe += dt * 1.5 * slow;
          uWipe.value = wipe;
          for (let r = floor(was / 0.17) + 1; r <= floor(wipe / 0.17); r++)
            for (let i = 0; i < 7; i++) {
              const a = (i / 7 + r * 0.37) * TAU;
              dust.burst({ at: [sin(a) * r * 0.17, Y + 0.008, cos(a) * r * 0.17], n: 2, go: [sin(a) * 0.35, 0.22, cos(a) * 0.35], spread: 0.12, area: 0.04, color: 'felt', size: 0.006, life: 0.9, fall: 0.6, drag: 2 }); // prettier-ignore
            }
          if (wipe > 1.85) {
            uWipe.value = wipe = -1;
            for (const m of uMark.value) m.z = -1;
            start(0);
            wait = 1.5;
          }
        } else if (wait > 0) wait -= dt;
        else uDraw.value = min(plan.long + 4, uDraw.value + dt * slow);
        joy = max(0, joy - dt);
        toast = max(0, toast - dt * 0.3);
        const now = uDraw.value,
          done = now >= plan.long;
        for (const it of hands) {
          plan.pose(it.hand, now, pose);
          it.follow(dt, t, pose, first, slow);
          // powder where the wheel runs, and now and then one hears it
          if (it.hand === 0 && it.draws && R() < dt * 7) dust.burst({ at: [pose.x, Y + 0.006, pose.z], n: 1, go: [0, 0.06, 0], spread: 0.05, area: 0.012, color: 'felt', size: 0.0036, life: 0.6, fall: 0.4 }); // prettier-ignore
        }
        scratch -= dt;
        if (scratch < 0 && !done && wait <= 0) {
          scratch = 1.6 + R() * 2.2;
          h.play('pen', { at: [hands[1].x, Y, hands[1].z], gain: 0.16 });
        }

        // ---- she plays on it as soon as it is there
        if (kid.rest > 0.98 && done && wipe < 0) {
          kid.play += dt * slow;
          const every = 15,
            q = kid.play % every,
            n = 13,
            long = 0.47;
          hop = min(n, q / long);
          const i = min(n - 1, floor(hop)),
            u = hop >= n ? 1 : hop - i,
            // there and back: 0 1 2 3 4 5, a turn, 5 4 3 2 1 0, out
            place = (j) => (j < 1 ? -1 : j < 7 ? j - 1 : j < 13 ? 12 - j : -1),
            a = place(i),
            b = place(i + 1),
            e = min(1, max(0, (u - 0.18) / 0.72)),
            x = HOP.x + (a + (b - a) * e + 0.5) * HOP.c,
            row = HOP.rows[max(0, min(5, e > 0.5 ? b : a))];
          hopper.k = hop >= n ? 0 : sin(e * PI);
          hopper.x = row.length > 1 ? 0 : i % 2 ? 1 : -1; // both feet, or one
          hopper.y = hop >= n ? min(1, (q - n * long) * 2) * min(1, max(0, (every - 5 - q) * 2)) : 0; // look what I can do
          hopper.z = u;
          const back = i >= 7 && hop < n ? 1 : i === 6 ? e : 0;
          put(
            cast,
            KID,
            x,
            HOP.z,
            PI / 2 + back * PI + (hop >= n ? PI * (1 + 0.5 * min(1, (q - n * long) * 2)) : 0),
            hops,
            t,
            hopper,
            Y + 0.075 * hopper.k * S,
          );
        } else {
          kid.play = 0;
          kid.stand(t);
        }
        hands[0].stand(t);
        hands[1].stand(t);

        // ---- those who look, and drink their coffee
        for (let i = 0; i < 2; i++) {
          const o = O[LOOK + i];
          o.k = toast > 0 ? min(1, toast * 3) : 0;
          o.y = joy > 0 ? min(1, joy * 2) : 0;
          put(cast, LOOK + i, i ? 0.115 : -0.105, i ? -0.75 : -0.77, PI + (i ? 0.16 : -0.12) + 0.05 * sin(t * 0.3 + i * 2), admires, t, o);
        }
        // up there somebody has got hold of the pole, and one is never done with a border
        put(
          cast,
          TIES,
          TOWER.x - 0.05,
          TOWER.z - 0.055,
          atan2(POLE.half - 0.03 - TOWER.x + 0.05, POLE.z - TOWER.z + 0.055),
          ties,
          t,
          O[TIES],
          Y + 0 + TOWER.up - Y,
        );
        put(cast, PAINTS, LADDER.x, LADDER.z - 0.012, PI, letters, t, O[PAINTS], LADDER.up);

        // ---- eight strokes, then one has to look whether it is straight
        saw += dt * slow;
        const q = saw % 9.5,
          work = q < 5.4 ? min(1, q * 2, (5.4 - q) * 3) : 0;
        O[SAWS].k = work;
        O[SAWS].z = sin(saw * 7.6);
        cut = max(0, cut - dt);
        if (work > 0.6 && cut === 0) {
          cut = 0.4;
          dust.burst({
            at: [CUT[0], Y + BENCH * S, CUT[1]],
            n: 4,
            go: [0, 0.05, 0],
            spread: 0.09,
            area: 0.012,
            color: 'sand',
            size: 0.0036,
            life: 0.55,
            fall: 2.2,
          });
        }
        put(cast, SAWS, SAWYER[0], SAWYER[1], SAW.h, saws, t, O[SAWS]);

        // ---- the cardboard Dome
        open = max(0, open - dt);
        lid += ((open > 0 ? 1 : 0) - lid) * (1 - exp(-dt * (open > 0 ? 5 : 3.5)));
        O[MAKER].k = lid;
        put(cast, MAKER, GLUER[0], GLUER[1], DESK.h, glues, t, O[MAKER]);
        put(cast, ROOF, GLUE[0], GLUE[1], 0, still, t, O[ROOF], Y + (0.187 + 0.085 * lid) * S, 1, 0.2 * lid, 0.34 * lid);

        // ---- and ideas that fly
        {
          const o = O[SITS];
          fly += dt * slow;
          if (fly > 27) fly = -2.2;
          o.k = fly < 0 && fly > -0.7 ? (fly + 0.7) / 0.7 : fly >= 0 && fly < 0.5 ? 1 - fly * 2 : 0;
          o.x = fly >= 0 && fly < 0.35 ? 1 : 0;
          put(cast, SITS, PERCH[0], PERCH[1], LUMBER.h, perched, t, o);
          if (fly < 0) {
            // still in the hand
            cast.where(SITS, 'foreR', DARTS, here);
            put(cast, DART, here[0], here[2], LUMBER.h, still, t, O[DART], here[1], 1);
          } else {
            const long = 6.4,
              u = min(1, fly / long);
            glide(u, A);
            glide(min(1, u + 0.012), B);
            const flat = u < 1 ? hypot(B[0] - A[0], B[2] - A[2]) : 1;
            if (u < 1) o.y = atan2(B[0] - A[0], B[2] - A[2]);
            const gone = max(0, min(1, (25.5 - fly) * 1.5));
            if (gone > 0)
              put(cast, DART, A[0], A[2], o.y, still, t, O[DART], A[1], max(0.05, gone), u < 1 ? -atan2(B[1] - A[1], flat) : 0, u < 1 ? 0.42 * min(1, (1 - u) * 5) : 0.12); // prettier-ignore
            else cast.hide(DART);
          }
        }
        first = false;
      },
    };
  },
};

// ---- those who follow a line ---------------------------------------------------------------------------
class Follower {
  /** hand: whose line in the plan. ahead: the chalk is so far before them. home: where they go when it is done. */
  constructor(cast, i, hand, { ahead, home, move, size = 1 }) {
    Object.assign(this, { cast, i, hand, ahead, home, size, move });
    this.x = this.z = this.h = this.step = 0;
    this.rest = this.play = 0;
    this.draws = false;
    this.o = { seed: i * 0.23, step: 0, go: 0, k: 0, run: 0, tx: 0, tz: ahead / S / size, up: 0 };
  }
  follow(dt, t, q, first, slow) {
    const { home, o, ahead } = this,
      off = q.done && !first;
    let turn = q.h,
      X = q.x - sin(this.h) * ahead,
      Z = q.z - cos(this.h) * ahead;
    if (off) {
      X = home[0];
      Z = home[1];
      turn = hypot(X - this.x, Z - this.z) > 0.05 ? atan2(X - this.x, Z - this.z) : home[2];
    }
    if (first) {
      this.h = turn;
      this.x = q.x - sin(turn) * ahead;
      this.z = q.z - cos(turn) * ahead;
      this.rest = 0;
    }
    let d = turn - this.h;
    d -= TAU * Math.round(d / TAU);
    this.h += d * (1 - exp(-dt * (off ? 6 : 8)));
    const dx = X - this.x,
      dz = Z - this.z,
      far = hypot(dx, dz),
      most = (off ? 0.42 : 1.15) * slow * dt,
      s = far > most ? most / far : 1;
    this.x += dx * s;
    this.z += dz * s;
    const speed = dt > 0 ? (far * s) / dt : 0;
    o.go += (min(1, speed / 0.3) - o.go) * (1 - exp(-dt * 9));
    this.step += ((far * s) / (speed > 0.62 ? 0.34 : 0.25)) * (1 / (0.4 + 0.6 * this.size));
    o.step = this.step;
    const there = off && far < 0.03;
    this.rest += ((there ? 1 : 0) - this.rest) * (1 - exp(-dt * 5));
    if (there && this.rest > 0.985) this.rest = 1;
    o.k = this.rest;
    this.draws = q.down && far < 0.1;
    o.up += ((this.draws ? 0 : 1) - o.up) * (1 - exp(-dt * 12));
    // the chalk, in their own frame
    const c = cos(this.h),
      e = sin(this.h),
      k = 1 / (S * this.size),
      px = (q.x - this.x) * k,
      pz = (q.z - this.z) * k,
      near = !off && hypot(px, pz) < ahead * k * 1.7;
    const tx = near ? px * c - pz * e : 0,
      tz = near ? px * e + pz * c : ahead * k;
    const w = 1 - exp(-dt * 30);
    o.tx += (tx - o.tx) * (near ? 1 : w);
    o.tz += (tz - o.tz) * (near ? 1 : w);
  }
  stand(t) {
    put(this.cast, this.i, this.x, this.z, this.h, this.move, t, this.o);
  }
}

// ---- moves -------------------------------------------------------------------------------------------------
const P = [0, 0, 0],
  D = [0, 1, 0],
  NIL = [0, 0, 0],
  UP = [0, 1, 0];
/** Chalk on a stick as long as she is: its foot stays on the line. Later she leans on it. */
function draws(b, t, { seed, step, go, k, tx, tz, up }) {
  MOVES.walk(b, step, { k: 0.85 * go });
  breathe(b, t, seed);
  const w = 1 - k;
  P[0] = tx * w - 0.085 * k;
  P[1] = 0.05 * up * w;
  P[2] = tz * w + 0.05 * k;
  const x = -0.012 * w - 0.085 * k - P[0],
    y = 0.262 - P[1],
    z = 0.062 * w + 0.045 * k - P[2],
    l = hypot(x, y, z);
  D[0] = x / l;
  D[1] = y / l;
  D[2] = z / l;
  align(b.tool, NIL, UP, P, D);
  b.chest.rx = 0.15 * w;
  b.head.rx = 0.26 * w - 0.34 * k;
  b.head.ry *= k;
  reach(b, 'R', P[0] + D[0] * (0.22 + 0.05 * k), P[1] + D[1] * (0.22 + 0.05 * k), P[2] + D[2] * (0.22 + 0.05 * k));
  if (k < 0.5) reach(b, 'L', P[0] + D[0] * 0.305, P[1] + D[1] * 0.305, P[2] + D[2] * 0.305);
  else arm(b, 'L', 0.62, -0.12, 1.5, -0.7);
}
/** The cart that lays the lines on ball diamonds, and has laid this one. */
function rolls(b, t, { seed, step, go, k }) {
  MOVES.walk(b, step, { k: 0.95 * go });
  breathe(b, t, seed);
  b.chest.rx = 0.14 * go;
  b.head.rx = 0.16 * (1 - k) - 0.2 * k;
  reach(b, 'L', 0.034, 0.232, 0.078);
  if (k < 0.5) reach(b, 'R', -0.034, 0.232, 0.078);
  else arm(b, 'R', 0.12, 0.5 + 0.45 * swing(t, 11, 2.4), 1.5 + 0.6 * swing(t, 11, 2.4), -0.2);
}
/** On all fours, the tongue between the teeth. */
function crawls(b, t, { step, go, tx, tz, up }) {
  const s = sin(step * TAU) * go;
  b.hips.y = -0.103;
  b.hips.rx = 0.12;
  leg(b, 'L', 0.12 + 0.3 * s, 1.62);
  leg(b, 'R', 0.12 - 0.3 * s, 1.62);
  b.chest.rx = 1.34;
  b.head.rx = -0.72;
  b.head.rz = 0.16 * sin(t * 1.3);
  reach(b, 'R', min(0, tx) - 0.004, 0.02 + 0.03 * up, tz - 0.012, { out: 0.8, down: 0.2 });
  reach(b, 'L', 0.056, 0.014, 0.106 + 0.02 * s, { out: 0.8, down: 0.2 });
}
const runs = (b, t, { step }) => MOVES.run(b, step);
const waits = (b, t, o) => MOVES.stand(b, t, o);
function scrawls(b, t, o) {
  if (o.k > 0.02) cross(b, t, runs, waits, o.k, o);
  else cross(b, t, crawls, runs, max(0, min(1, (o.up - 0.35) * 2.2)), o);
}
/** Hopscotch. x: which foot, 0 both. k: how high. y: both arms up. */
function hops(b, t, { k, x, y, z }) {
  const land = z > 0.9 || z < 0.18 ? 1 : 0;
  b.hips.y = -0.012 * land;
  leg(b, 'L', 0.15 + 0.2 * k, x > 0 ? 1.5 : 0.3 + 0.2 * land, x ? 0 : 0.18);
  leg(b, 'R', 0.15 + 0.2 * k, x < 0 ? 1.5 : 0.3 + 0.2 * land, x ? 0 : 0.18);
  const u = 0.9 + 0.8 * k + (1.75 - 0.8 * k) * y;
  arm(b, 'L', u, 0.2, 0.35);
  arm(b, 'R', u, 0.2, 0.35);
  b.chest.rx = 0.12 * (1 - y);
  b.head.rx = 0.2 * (1 - y) - 0.2 * y;
  b.root.y = 0.022 * y * abs(sin(t * 6.4));
}
/** Coffee in one hand, and the head thrown back. k: cheers. y: they have seen something down here. */
function admires(b, t, { seed, k, y }) {
  MOVES.stand(b, t, { seed });
  const sip = swing(t, 9 + seed * 5, 2.3, seed * 17) * (1 - k),
    shows = swing(t, 19 + seed * 7, 4.2, seed * 31) * (1 - k);
  arm(b, 'R', 0.1 + 0.3 * k, 0.55 + 0.35 * sip + 1.7 * k, 1.5 + 0.62 * sip - 1.1 * k, -0.22 * (1 - k));
  if (seed > 0.4 && seed < 0.99) arm(b, 'L', 0.16 + 0.12 * shows, 0.08 + 2.05 * shows, 0.28 - 0.12 * shows);
  else arm(b, 'L', 0.55, -0.12, 1.45, -0.65); // a hand on the hip
  b.chest.rx = -0.07 - 0.03 * sip;
  b.head.rx = (-0.4 - 0.12 * sip) * (1 - y) + 0.12 * y;
  b.head.ry = 0.3 * (seed > 0.4 ? 1 : -1) * swing(t, 13, 3, seed * 9) + (seed > 0.4 ? 0.7 : -0.7) * y;
}
/** Both hands on the end of the pole. */
function ties(b, t, { seed }) {
  breathe(b, t, seed);
  const a = t * 2.6;
  b.chest.rx = 0.1;
  b.head.rx = -0.16;
  b.head.ry = 0;
  reach(b, 'L', 0.028 + 0.01 * sin(a), 0.402 + 0.012 * cos(a), 0.108, { out: 1, down: 0.7 });
  reach(b, 'R', -0.02 - 0.01 * sin(a * 0.5), 0.398 + 0.01 * sin(a), 0.108, { out: 1, down: 0.7 });
}
/** One hand for the ladder and one for the brush. */
function letters(b, t, { seed }) {
  breathe(b, t, seed);
  const back = swing(t, 11, 3.4, 2),
    x = -0.035 + 0.05 * sin(t * 0.7) + 0.012 * sin(t * 2.9),
    y = 0.318 + 0.016 * sin(t * 2.9 + 1);
  b.chest.rx = 0.1 - 0.16 * back;
  b.head.rx = 0.02 - 0.12 * back;
  b.head.ry = 0;
  b.head.rz = 0.22 * back;
  leg(b, 'L', 0.32, 0.5, 0.05);
  reach(b, 'R', x, y - 0.05 * back, 0.112 - 0.05 * back, { out: 1, down: 0.8 });
  reach(b, 'L', 0.052, 0.235, 0.082);
}
/** k: how much of it, z: the stroke -1..1 */
function saws(b, t, { seed, k, z }) {
  breathe(b, t, seed);
  const look = 1 - k,
    go = 0.5 + 0.5 * z * k;
  b.chest.rx = 0.46 - 0.2 * look;
  b.chest.ry = 0.12 * z * k;
  b.head.rx = 0.12 + 0.2 * look;
  b.head.rz = 0.28 * look;
  b.head.ry = 0;
  leg(b, 'L', 0.3, 0.3, 0.05);
  leg(b, 'R', -0.22, 0.12, 0.05);
  // the handle goes back and forth along the blade, the teeth stay in the cut
  const x = -0.045,
    hy = 0.178 + 0.03 * (1 - go) + 0.02 * look,
    hz = 0.045 + 0.05 * go - 0.012 * look;
  b.tool.x = x;
  b.tool.y = hy;
  b.tool.z = hz;
  b.tool.rx = 0.36;
  reach(b, 'R', x, hy, hz, { out: 0.35, down: 0.3, back: 1 });
  reach(b, 'L', 0.066, BENCH + 0.018, 0.112, { out: 1, down: 0.5 });
}
/** A drop of glue here and a tree there. k: look, the roof comes off. */
function glues(b, t, { seed, h, k }) {
  MOVES.sit(b, t, { seed, h });
  const u = swing(t, 6.5, 3, seed * 5);
  b.chest.rx = 0.2 - 0.14 * k;
  b.head.rx = 0.2 - 0.12 * k;
  b.head.ry = 0;
  reach(b, 'R', -0.045 + 0.02 * sin(t * 0.9), 0.2 + 0.02 * u + 0.09 * k, 0.108 - 0.02 * k);
  reach(b, 'L', 0.062 - 0.012 * u, 0.198 + 0.012 * sin(t * 1.4) + 0.09 * k, 0.106 - 0.02 * k);
}
/** Legs dangling. k: winds up, x: lets go. */
function perched(b, t, { seed, h, k, x }) {
  MOVES.sit(b, t, { seed, h });
  leg(b, 'L', 1.5, 1.35 + 0.4 * sin(t * 2.3), 0.08);
  leg(b, 'R', 1.5, 1.35 - 0.4 * sin(t * 2.3), 0.08);
  arm(b, 'R', 0.3 + 0.15 * k, 1.1 + (x ? 0.5 : 0.9 * k), 0.9 - 0.75 * x + 0.8 * k * (1 - x));
  b.chest.rx = 0.06 - 0.12 * k + 0.2 * x;
  b.head.rx = -0.12;
}
const still = () => {};

// ---- where a paper plane goes: once round everybody, and down into the middle
const A = [0, 0, 0],
  B = [0, 0, 0],
  DARTS = [-0.07, 0.186, 0.012],
  FROM = [LUMBER.x + 0.09, Y + 0.17, LUMBER.z + 0.03];
function glide(u, out) {
  const a0 = atan2(FROM[0], FROM[2]),
    a = a0 + u * 7.4,
    r = hypot(FROM[0], FROM[2]) * (1 - u) ** 0.75 + 0.42 * u;
  out[0] = sin(a) * r;
  out[2] = cos(a) * r;
  out[1] = Y + 0.012 + (FROM[1] - Y) * (1 - u) + 0.62 * sin(PI * min(1, u * 1.02) ** 0.72) * (1 - u) ** 0.6;
}

// ---- who ---------------------------------------------------------------------------------------------------------
const KEEP = 0,
  ARCH = 1,
  KID = 2,
  LOOK = 3,
  TIES = 5,
  PAINTS = 6,
  SAWS = 7,
  MAKER = 8,
  SITS = 9,
  ROOF = 10,
  DART = 11;
const cup = (color) => ({
  foreR: (k, b) =>
    k.at([-0.0695, 0.17, 0.012], [-1.45, 0, 0], () => k.cyl(0.0098, 0.0082, 0.024, { seg: 9, kind: 'paper', color, snow: 0, ...b })),
});
/** Two wings and a keel, nose toward +z. */
function dart(k, o) {
  const two = (a, b, c) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = hypot(...n) || 1;
    for (const s of [1, -1]) k.emit({ p: [...a, ...b, ...c], n: [0, 1, 2].flatMap(() => n.map((q) => (s * q) / l)), g: [0, 0, 0, 0, 0, 0], i: s > 0 ? [0, 1, 2] : [0, 2, 1] }, o); // prettier-ignore
  };
  const nose = [0, 0.004, 0.042];
  for (const s of [-1, 1]) {
    two(nose, [s * 0.031, 0.011, -0.034], [s * 0.003, 0.008, -0.034]);
    two(nose, [s * 0.003, 0.008, -0.034], [0, -0.006, -0.03]);
  }
}
const PEOPLE = [
  {
    seed: 12, as: 'crew', skin: 0xc98f6b, locks: 'short', hair: 'silver', beard: 'full', hat: 'cap', hatColor: 'moss', top: 'vest', topColor: 'moss', legs: 'trousers', legColor: 'canvasDark', feet: 'boots', wide: 1.12,
    carry: {
      // the cart: a hopper of white powder on four small wheels
      tool: (k, b) => {
        const red = { kind: 'metal', color: 'signal', snow: 0, ...b },
          iron = { kind: 'metal', color: 'iron', snow: 0, ...b };
        k.box(0.052, 0.05, 0.075, { at: [0, 0.062, 0.176], bevel: 0.006, ...red });
        k.box(0.044, 0.006, 0.066, { at: [0, 0.089, 0.176], bevel: 0, kind: 'paper', color: 'felt', snow: 0, ...b });
        for (const x of [-1, 1]) {
          for (const z of [0.142, 0.212]) k.cyl(0.02, 0.02, 0.009, { at: [x * 0.033, 0.02, z], rot: [0, 0, PI / 2], seg: 12, kind: 'leather', color: 'ink', snow: 0, ...b });
          k.tube([[x * 0.026, 0.05, 0.145], [x * 0.028, 0.15, 0.115], [x * 0.034, 0.232, 0.078]], 0.0038, { steps: 5, seg: 5, ...iron });
        }
        k.tube([[-0.034, 0.232, 0.078], [0.034, 0.232, 0.078]], 0.0042, { straight: true, steps: 1, seg: 5, ...iron });
      },
    },
  }, // prettier-ignore
  {
    seed: 23, as: 'plain', skin: 0x8a5a3c, locks: 'bun', hair: 'ink', top: 'shirt', topColor: 'felt', trim: 'signal', legs: 'trousers', legColor: 'denim', feet: 'boots', footColor: 'leather', glasses: true, hat: '',
    carry: {
      tool: (k, b) => {
        k.tube([[0, 0.03, 0], [0, 0.4, 0]], 0.0042, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'cedarwood', snow: 0, ...b });
        k.cyl(0.0052, 0.0058, 0.034, { at: [0, 0.017, 0], seg: 7, kind: 'paper', color: 'felt', snow: 0, ...b });
        if (k.d) k.cyl(0.0062, 0.0062, 0.014, { at: [0, 0.037, 0], seg: 7, kind: 'metal', color: 'brass', snow: 0, ...b });
      },
    },
  }, // prettier-ignore
  {
    seed: 31, as: 'plain', size: 0.7, skin: 0xe8b48e, locks: 'braids', hair: 0x9a4a22, hat: '', top: 'shirt', topColor: 'amber', legs: 'trousers', legColor: 'riverBlue', feet: 'boots', footColor: 'signal',
    carry: { foreR: (k, b) => k.cyl(0.0052, 0.0052, 0.034, { at: [-0.0695, 0.166, 0.006], rot: [0.3, 0, 0], seg: 6, kind: 'paper', color: 0xe57d8a, snow: 0, ...b }) },
  }, // prettier-ignore
  {
    seed: 44,
    as: 'western',
    skin: 0xb87a52,
    hat: 'cowboy',
    hatColor: 'felt',
    top: 'coat',
    topColor: 'leather',
    legColor: 'denim',
    carry: cup('signal'),
  },
  {
    seed: 58,
    as: 'plain',
    skin: 0xf0c4a2,
    locks: 'long',
    hair: 'silver',
    hat: '',
    top: 'coat',
    topColor: 'turquoise',
    legColor: 'ink',
    scarf: 'signal',
    carry: cup('felt'),
  },
  { seed: 61, as: 'crew', skin: 0x6b4430, hat: 'helmet', hatColor: 'amber', top: 'vest', topColor: 'ember', legColor: 'denim' },
  {
    seed: 72, as: 'plain', skin: 0xd9a27c, locks: 'bald', hat: '', top: 'apron', topColor: 'canvas', legColor: 'riverBlue',
    carry: {
      ...headscarf('signal'),
      foreR: (k, b) => {
        k.tube([[-0.069, 0.196, -0.014], [-0.07, 0.17, 0.034]], 0.0034, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'board', snow: 0, ...b });
        k.box(0.013, 0.014, 0.006, { at: [-0.0705, 0.166, 0.041], rot: [1.05, 0, 0], bevel: 0, kind: 'fur', color: 'signal', snow: 0, ...b });
      },
    },
  }, // prettier-ignore
  {
    seed: 83, as: 'plain', skin: 0xe3ad86, locks: 'short', hair: 'leatherDark', beard: 'moustache', hat: 'cap', hatColor: 'signal', top: 'shirt', topColor: 'crimson', legs: 'trousers', legColor: 'canvasDark', feet: 'boots', wide: 1.08,
    carry: {
      tool: (k, b) => {
        k.box(0.012, 0.034, 0.026, { at: [0, 0, -0.004], bevel: 0.004, kind: 'wood', color: 'cedarwood', snow: 0, ...b });
        k.extrude([[0.008, -0.019], [0.135, -0.004], [0.135, 0.006], [0.008, 0.016]], 0.0022, { rot: [0, -PI / 2, 0], kind: 'metal', color: 'silver', rough: 0.28, snow: 0, ...b });
      },
    },
  }, // prettier-ignore
  {
    seed: 95,
    as: 'plain',
    skin: 0x9c6a48,
    locks: 'short',
    hair: 'felt',
    beard: 'full',
    hat: '',
    glasses: true,
    top: 'vest',
    topColor: 'wine',
    legColor: 'slate',
    carry: wheelchair('signal'),
  },
  {
    seed: 104,
    as: 'plain',
    size: 0.74,
    skin: 0x7a4c34,
    locks: 'curls',
    hair: 'ink',
    hat: '',
    top: 'jersey',
    topColor: 'signal',
    trim: 'amber',
    legColor: 'denim',
    footColor: 'felt',
  },
  {
    bones: { root: [null, [0, 0, 0]] },
    thing: (k, on) => {
      // the roof of the cardboard Dome, the right way round
      const o = { ...on('root'), kind: 'paper', color: mix('rawhide', 'canvas', 0.6) };
      k.at([0, -0.004, 0], null, () => {
        k.sheet((u, v) => { const [x, y, z] = model(4.12 * v, u * TAU); return [x, y + 0.0022, z]; }, 28, 4, { exact: true, thick: 0.002, ...o }); // prettier-ignore
        k.tube(Array.from({ length: 25 }, (_, i) => { const [x, y, z] = model(4.12, (i / 24) * TAU); return [x, y + 0.0014, z]; }), 0.0022, { straight: true, steps: 24, seg: 5, ...o, color: 'signal' }); // prettier-ignore
      });
    },
  },
  { bones: { root: [null, [0, 0, 0]] }, thing: (k, on) => dart(k, { ...on('root'), kind: 'paper', color: 'paper', glow: 0.12 }) },
];

// ---- things ------------------------------------------------------------------------------------------------------
/** Pipes on wheels, in the units of the building. One works on the uppermost boards. */
function tower(k) {
  const { x, z, up, w, d } = TOWER,
    tube = { kind: 'metal', color: 'steel', rough: 0.45, snow: 0 },
    n = k.d === 2 ? 7 : k.d ? 4 : 3,
    [a, b] = [w / 2, d / 2],
    y0 = Y + 0.035,
    level = (i) => y0 + ((up - y0) * i) / 3;
  k.at([x, 0, z], null, () => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        pipe(k, [sx * a, y0, sz * b], [sx * a, up + 0.14, sz * b], 0.0062, n, tube);
        if (k.d)
          k.cyl(0.017, 0.017, 0.011, {
            at: [sx * a, Y + 0.017, sz * b],
            rot: [0, 0, PI / 2],
            seg: 12,
            kind: 'leather',
            color: 'ink',
            snow: 0,
          });
      }
    for (let i = 0; i <= 3; i++) {
      const y = level(i);
      for (const s of [-1, 1]) {
        pipe(k, [-a, y, s * b], [a, y, s * b], 0.0046, n, tube);
        pipe(k, [s * a, y, -b], [s * a, y, b], 0.0046, n, tube);
        if (i < 3 && k.d) {
          const m = level(i + 1);
          pipe(k, [i % 2 ? -a : a, y, s * b], [i % 2 ? a : -a, m, s * b], 0.0036, n, { ...tube, color: 'signal' });
          if (s > 0) for (let q = 1; q < 4; q++) pipe(k, [a, y + ((m - y) * q) / 4, -b], [a, y + ((m - y) * q) / 4, b], 0.0036, n, tube); // one climbs at the side
        }
      }
    }
    for (let i = 0; i < 3; i++) k.box(w - 0.006, 0.01, d / 3 - 0.004, { at: [0, up - 0.005, ((i - 1) * d) / 3], bevel: 0.001, kind: 'wood', color: mix('board', 'canvasDark', 0.2 * i), snow: 0 }); // prettier-ignore
    // nobody falls off this one
    for (const y of [0.07, 0.135]) {
      pipe(k, [-a, up + y, b], [a, up + y, b], 0.0042, n, tube);
      for (const s of [-1, 1]) pipe(k, [s * a, up + y, -b], [s * a, up + y, b], 0.0042, n, tube);
    }
    if (k.d) k.at([a - 0.045, up, b - 0.045], [0, 0.4, 0], () => pail(k, 'felt'), S * 0.8);
  });
}
/** A stepladder, in the units of the building, seen from who climbs it: the steps are at -z... and one stands `up` over the floor. */
function ladder(k, up) {
  const top = up + 0.115,
    side = { kind: 'wood', color: 'amber', snow: 0 },
    lean = 0.085,
    wide = (y) => 0.075 - 0.03 * (y / top);
  for (const s of [-1, 1]) {
    k.tube(
      [
        [s * wide(0), 0, -0.012 - lean * 0.2],
        [s * wide(top), top, lean * 0.62],
      ],
      0.0062,
      { straight: true, steps: 1, seg: 5, ...side },
    );
    k.tube(
      [
        [s * wide(0), 0, lean * 2.1],
        [s * wide(top), top, lean * 0.72],
      ],
      0.005,
      { straight: true, steps: 1, seg: 5, ...side },
    );
  }
  if (!k.d) return;
  const n = 7;
  for (let i = 1; i <= n; i++) {
    const y = (up * i) / (n - 0) - 0.004,
      z = -0.012 - lean * 0.2 + (lean * 0.82 + 0.012) * (y / top);
    k.box(wide(y) * 2, 0.006, 0.03, { at: [0, y, z], bevel: 0.001, ...side, color: mix('amber', 'board', 0.4) });
  }
  k.box(wide(top) * 2 + 0.014, 0.01, 0.055, { at: [0, top, lean * 0.67], bevel: 0.002, ...side, color: 'signal' });
  for (const y of [0.25, 0.6]) k.box(wide(top * y) * 2, 0.005, 0.005, { at: [0, top * y, lean * (2.1 - 1.38 * y)], bevel: 0, ...side });
}
/** In the scale of the street, like all that follows. */
function pail(k, color) {
  k.lathe([[0.024, 0], [0.0275, 0.045], [0.0275, 0.0475], [0.025, 0.0475], [0.0245, 0.04], [0, 0.04]], { seg: 14, kind: 'metal', color: 'silver', rough: 0.4, snow: 0, crease: 0.6, tint: (x, y, z) => (y > 0.0385 && hypot(x, z) < 0.0252 ? color : null) }); // prettier-ignore
  if (k.d) k.tube([[0.0275, 0.042, 0], [0.03, 0.02, 0.018], [0, 0.008, 0.033], [-0.03, 0.02, 0.018], [-0.0275, 0.042, 0]], 0.0014, { steps: 8, seg: 3, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
}
function sawhorse(k) {
  const o = { kind: 'wood', color: mix('board', 'signal', 0.0), snow: 0 };
  k.box(0.03, 0.026, 0.17, { at: [0, BENCH - 0.013, 0], bevel: 0.003, ...o });
  for (const s of [-1, 1]) {
    for (const e of [-1, 1])
      k.tube(
        [
          [s * 0.048, 0, e * 0.076],
          [s * 0.01, BENCH - 0.012, e * 0.058],
        ],
        0.0072,
        { straight: true, steps: 1, seg: 4, ...o },
      );
    if (k.d) k.box(0.006, 0.014, 0.13, { at: [s * 0.03, 0.06, 0], rot: [0, 0, s * 0.27], bevel: 0, ...o });
  }
}
function toolbox(k) {
  const red = { kind: 'metal', color: 'signal', rough: 0.4, snow: 0 };
  k.box(0.13, 0.045, 0.06, { at: [0, 0.0225, 0], bevel: 0.003, ...red });
  if (!k.d) return;
  for (const s of [-1, 1]) k.box(0.004, 0.055, 0.03, { at: [s * 0.063, 0.065, 0], bevel: 0.001, ...red });
  k.tube(
    [
      [-0.063, 0.088, 0],
      [0.063, 0.088, 0],
    ],
    0.0045,
    { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'cedarwood', snow: 0 },
  );
  for (let i = 0; i < 5; i++) k.tube([[-0.045 + i * 0.022, 0.03, 0.01 * ((i % 3) - 1)], [-0.05 + i * 0.026, 0.075 + 0.012 * (i % 2), 0.012 * ((i % 3) - 1)]], 0.004, { straight: true, steps: 1, seg: 5, kind: i % 2 ? 'wood' : 'metal', color: ['amber', 'silver', 'cedarwood', 'steel', 'amber'][i], snow: 0 }); // prettier-ignore
}
