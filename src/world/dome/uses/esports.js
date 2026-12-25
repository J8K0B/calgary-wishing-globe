// Two teams of five, the biggest screen in town, and a race that everybody in the bowl can see from above as well: the floor is a screen too. The game is called BARREL
// RACER, and its horses are twelve pixels tall (lib/pixels.js). What happens in it is what the players, the light sticks and the lamps react to.
//
// Red sits on the right, blue on the left, two people between them have never been calm, and first prize is a boot.
import { SHOW, fitText } from '../../../core/ink.js';
import { Clay } from '../../../core/clay.js';
import { col, css } from '../../../core/palette.js';
import { rng, TAU } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { FLOOR, INSIDE } from '../shape.js';
import { mix, spot } from './kitchen/craft.js';
import { faced, soul } from './kitchen/people.js';
import { Beams } from './lib/beams.js';
import { arm, breathe, leg, reach } from './lib/moves.js';
import * as PIX from './lib/pixels.js';
import { Race, TEAMS, picture } from './lib/pixels.js';
import { curved, screen } from './lib/screen.js';
import { Spray } from './lib/spray.js';
import { bent, crisp, flightcase, mover, truss } from './lib/stage.js';
import { Throng } from './lib/throng.js';

const { sin, cos, PI, min, max, abs, floor, hypot, atan2 } = Math,
  Y = FLOOR.y,
  UP = 0.085, //                     how high the teams sit
  DESK = 0.98, //                    and how far from the middle
  CHAIR = DESK + 0.118,
  RIM = [0.86, 1.33], //             their platform, from here to there
  HALF = (41 * PI) / 180, //         and half of its length
  STEP = (15.4 * PI) / 180, //       from one player to the next
  SIDE = [(108 * PI) / 180, (252 * PI) / 180], // where the middle one of each team sits: red, blue
  FLAT = 0.79, //                    the screen on the floor
  WALL = { r: 1.5, half: (76 * PI) / 180, y0: 0.2, y1: 1.18 },
  RING = 1.4, //                     the lamps
  BOW = 0.98, //                     and how far they reach round, as an angle to each side
  RED = TEAMS[0].color,
  BLUE = TEAMS[1].color,
  tone = (i) => (i < 5 ? RED : BLUE);
/** Where player i sits, as an angle: the first ones close to the great screen. */
const seat = (i) => SIDE[i < 5 ? 0 : 1] + ((i % 5) - 2) * STEP * (i < 5 ? -1 : 1);
const LEANS = [0.12, 0.3, 0.2, 0.36, 0.16];
/** Whoever stands behind the great screen sees the race from behind as well: hat, rider, horse. Twelve pixels tall, as they all are. */
const BEHIND = ['...www...', '.wwwwwww.', '...ccc...', '..ccccc..', '.hhhhhhh.', 'hhhhthhhh', 'hhhtttHhh', '.hhtttHh.', '.hh.t.Hh.', '.hh.t.Hh.', '.hh...Hh.', '.kk...kk.']; // prettier-ignore
const DIM = 0x8a857c; // the tube behind something written in light: ink on it burns, and black on it is black

// ---- who is there --------------------------------------------------------------------------------
const CASTERS = 10,
  FRONT = 12; // and the first row
const ROW = [[-0.42, 0.82, 'arms'], [-0.27, 0.9, 'horse'], [-0.1, 0.84, 'sign'], [0.09, 0.88, 'arms'], [0.25, 0.83, 'robot'], [0.42, 0.86, 'arms'], [0.58, 0.77, 'arms'], [-0.58, 0.76, 'arms']]; // prettier-ignore

const headset = (color) => (k, b) => {
  const o = { kind: 'skin', color: 'ink', rough: 0.35, snow: 0, ...b };
  k.tube([[0.039, 0.372, 0], [0.035, 0.405, -0.002], [0, 0.4235, -0.003], [-0.035, 0.405, -0.002], [-0.039, 0.372, 0]], 0.0042, { steps: 8, seg: 5, ...o }); // prettier-ignore
  for (const s of [-1, 1]) {
    k.cyl(0.0145, 0.0145, 0.011, { at: [s * 0.0395, 0.37, 0], rot: [0, 0, PI / 2], seg: 16, bevel: 0.002, ...o });
    k.cyl(0.0085, 0.0085, 0.0125, { at: [s * 0.0405, 0.37, 0], rot: [0, 0, PI / 2], seg: 12, kind: 'neon', color, snow: 0, ...b });
  }
  if (k.d) k.tube([[0.041, 0.362, 0.006], [0.037, 0.35, 0.028], [0.016, 0.3475, 0.0395]], 0.0021, { steps: 5, seg: 4, ...o }); // prettier-ignore
};
/** Somebody has brought a head of his own. */
const horsehead = {
  head: (k, b) => {
    const o = { kind: 'cloth', color: mix('cedarwood', 'leather', 0.5), snow: 0, ...b };
    k.ball(0.046, { at: [0, 0.385, -0.002], scale: [0.86, 1.1, 1], sub: 2, ...o });
    k.ball(0.03, { at: [0, 0.368, 0.05], scale: [0.86, 0.86, 1.5], sub: 2, ...o });
    k.ball(0.021, { at: [0, 0.362, 0.082], scale: [1, 0.95, 0.8], sub: 2, ...o, color: mix('cedarwood', 'ink', 0.6) });
    for (const s of [-1, 1]) {
      k.cyl(0.001, 0.011, 0.034, { at: [s * 0.021, 0.442, -0.008], rot: [0, 0, -s * 0.2], seg: 8, ...o });
      k.ball(0.0075, { at: [s * 0.031, 0.392, 0.036], sub: 1, kind: 'skin', color: 'felt', snow: 0, ...b });
      k.ball(0.0042, { at: [s * 0.035, 0.392, 0.041], sub: 1, kind: 'skin', color: 'ink', snow: 0, ...b });
    }
    for (let i = 0; i < 6; i++)
      k.ball(0.0145, {
        at: [0, 0.448 - i * 0.022, -0.028 - 0.012 * sin(i * 0.6)],
        scale: [0.6, 1, 1],
        sub: 1,
        kind: 'cloth',
        color: 'ink',
        snow: 0,
        ...b,
      });
  },
};
/** And somebody has spent three weekends on this one, with two rolls of tape. */
const robot = {
  head: (k, b) => {
    k.box(0.084, 0.08, 0.08, { at: [0, 0.388, 0], bevel: 0.005, kind: 'paper', color: 'silver', rough: 0.4, snow: 0, ...b });
    k.box(0.06, 0.022, 0.004, { at: [0, 0.395, 0.0405], bevel: 0.002, kind: 'neon', color: BLUE, snow: 0, ...b });
    k.cyl(0.0022, 0.0022, 0.034, { at: [0.02, 0.444, 0], seg: 5, kind: 'metal', color: 'iron', snow: 0, ...b });
    k.ball(0.0065, { at: [0.02, 0.463, 0], sub: 1, kind: 'neon', color: 'neonRed', snow: 0, ...b });
  },
  chest: (k, b) => {
    k.box(0.118, 0.12, 0.092, { at: [0, 0.252, 0], bevel: 0.006, kind: 'paper', color: 'silver', rough: 0.4, snow: 0, ...b });
    for (let i = 0; i < 6; i++)
      k.box(0.012, 0.012, 0.004, {
        at: [((i % 3) - 1) * 0.024, 0.27 - floor(i / 3) * 0.026, 0.0465],
        bevel: 0.002,
        kind: 'neon',
        color: ['amber', 'neonGreen', 'neonRed'][(i * 2) % 3],
        snow: 0,
        ...b,
      });
  },
};
const STICKS = (color) => Object.fromEntries([['foreL', 1], ['foreR', -1]].map(([bone, s]) => [bone, (k, b) => k.cyl(0.0068, 0.0068, 0.1, { at: [s * 0.0675, 0.128, 0.006], rot: [0.15, 0, 0], seg: 11, kind: 'neon', color, snow: 0, ...b })])); // prettier-ignore

// ---- furniture, in the scale of the street ---------------------------------------------------------
const black = { kind: 'skin', color: 'ink', rough: 0.4, snow: 0 };
function table(k, color) {
  k.box(0.44, 0.014, 0.2, { at: [0, 0.182, 0.02], bevel: 0.004, ...black, color: mix('ink', 'slate', 0.4) });
  k.box(0.446, 0.0055, 0.206, { at: [0, 0.1725, 0.02], bevel: 0, kind: 'neon', color, snow: 0 });
  if (k.d) for (const s of [-1, 1]) k.box(0.014, 0.172, 0.15, { at: [s * 0.2, 0.086, 0.02], bevel: 0.002, ...black });
  // from the player: keyboard, mouse, the screen, and the machine that hums
  if (k.d) {
    k.box(0.12, 0.007, 0.044, { at: [0.03, 0.193, -0.044], bevel: 0.002, ...black });
    const n = k.d === 2 ? 10 : 1;
    for (let i = 0; i < n; i++) for (let j = 0; j < (k.d === 2 ? 3 : 1); j++) k.box((0.112 / n) * 0.72, 0.003, k.d === 2 ? 0.009 : 0.034, { at: [0.03 + ((i + 0.5) / n - 0.5) * 0.112, 0.1975, -0.044 + (k.d === 2 ? (j - 1) * 0.0125 : 0)], bevel: 0, kind: 'neon', color: i % 3 === 1 ? 'window' : color, snow: 0 }); // prettier-ignore
    if (k.d === 2) k.ball(0.0105, { at: [-0.085, 0.192, -0.046], scale: [0.72, 0.62, 1.15], sub: 2, ...black });
    k.cyl(0.0095, 0.0085, 0.03, { at: [-0.16, 0.204, -0.03], seg: 9, kind: 'metal', color, rough: 0.3, snow: 0 });
  }
  k.box(0.226, 0.136, 0.011, { at: [0, 0.294, 0.062], rot: [-0.06, 0, 0], bevel: 0.003, ...black });
  if (k.d) {
    k.box(0.05, 0.007, 0.002, { at: [0, 0.312, 0.0672], rot: [-0.06, 0, 0], bevel: 0, kind: 'neon', color, snow: 0 });
    k.box(0.014, 0.05, 0.014, { at: [0, 0.21, 0.068], ...black, bevel: 0 });
    k.box(0.07, 0.006, 0.05, { at: [0, 0.191, 0.066], ...black, bevel: 0 });
  }
  k.box(0.06, 0.11, 0.1, { at: [0.182, 0.246, 0.045], bevel: 0.003, ...black });
  k.box(0.05, 0.09, 0.002, { at: [0.182, 0.246, 0.0962], bevel: 0, kind: 'neon', color, snow: 0 });
}
/** They sit in it as if it could drive. */
function throne(k, color) {
  k.box(0.086, 0.02, 0.08, { at: [0, 0.095, 0], bevel: 0.007, ...black, kind: 'leather' });
  k.box(0.088, 0.17, 0.022, { at: [0, 0.198, -0.048], rot: [-0.12, 0, 0], bevel: 0.009, ...black, kind: 'leather' });
  k.box(0.05, 0.15, 0.024, { at: [0, 0.2, -0.0485], rot: [-0.12, 0, 0], bevel: 0.006, kind: 'leather', color, snow: 0 });
  if (!k.d) return;
  for (const s of [-1, 1]) {
    k.box(0.016, 0.1, 0.034, { at: [s * 0.046, 0.215, -0.044], rot: [-0.12, 0, 0], bevel: 0.006, kind: 'leather', color, snow: 0 });
    k.box(0.01, 0.008, 0.055, { at: [s * 0.055, 0.145, 0], bevel: 0.002, ...black });
  }
  k.cyl(0.006, 0.006, 0.07, { at: [0, 0.052, 0], seg: 7, kind: 'metal', color: 'silver', snow: 0 });
  for (let i = 0; k.d === 2 && i < 5; i++)
    k.box(0.011, 0.008, 0.052, {
      at: [sin((i / 5) * TAU) * 0.026, 0.014, cos((i / 5) * TAU) * 0.026],
      rot: [0, (i / 5) * TAU, 0],
      bevel: 0,
      ...black,
    });
}
/** First prize: one boot, size eleven. */
function boot(k, on) {
  const c = new Clay({ blend: 0.016, color: 'goldLeaf' });
  c.limb([[0, 0.14, -0.012, 0.03], [0, 0.19, -0.014, 0.033], [0, 0.262, -0.016, 0.039]]); // prettier-ignore
  c.limb([[0, 0.128, -0.014, 0.03], [0, 0.098, 0.0, 0.03], [0, 0.08, 0.04, 0.026], [0, 0.0685, 0.082, 0.02], [0, 0.066, 0.108, 0.011]]); // prettier-ignore
  k.clay(c, { kind: 'metal', cells: [0.024, 0.014, 0.008], rough: 0.2, ...on });
  const o = { kind: 'metal', color: 'goldLeaf', rough: 0.25, ...on };
  k.box(0.05, 0.03, 0.036, { at: [0, 0.066, -0.026], bevel: 0.005, ...o });
  k.box(0.046, 0.006, 0.12, { at: [0, 0.0535, 0.046], bevel: 0.002, ...o });
  k.lathe([[0.041, 0.292], [0.045, 0.298], [0.041, 0.302], [0.03, 0.29], [0, 0.284]], { at: [0, 0, -0.017], seg: 24, ...o }); // prettier-ignore
  k.cyl(0.0024, 0.0024, 0.024, { at: [0, 0.098, -0.056], rot: [PI / 2, 0, 0], seg: 6, ...o });
  if (k.d) for (let i = 0; i < 8; i++) k.box(0.0032, 0.024, 0.005, { at: [0, 0.098, -0.07], rot: [(i / 8) * PI, 0, 0], bevel: 0, ...o });
}

export default {
  id: 'esports',
  house: 0.045,
  crowd: 0.98,
  rise: true,
  board: (live) => (live ? [`PIXELS ${live.race.score[0]}`, `BYTES ${live.race.score[1]}`] : ['TWO TEAMS', 'ONE BOOT']),
  sound: [['crowd.murmur', 0.55]],
  ink: 512,

  write(ctx) {
    ctx.ink.region('sign', 384, 192, (c, { w, h }) => {
      c.fillStyle = css('felt');
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = css('signal');
      fitText(c, 'RUN, NUMBER SEVEN', w * 0.9, h * 0.4, SHOW);
      c.fillText('RUN, NUMBER SEVEN', w / 2, h * 0.32);
      c.fillStyle = css('ink');
      fitText(c, 'supper is at six', w * 0.7, h * 0.34, SHOW);
      c.fillText('supper is at six', w / 2, h * 0.7);
    });
    ctx.ink.region('behind', 480, 108, (c, { w, h }) => {
      const P = 6, // a pixel
        dot = (x, y, color) => ((c.fillStyle = color), c.fillRect(x * P, y * P, P - 0.5, P - 0.5));
      c.fillStyle = '#000';
      c.fillRect(0, 0, w, h);
      for (let x = 0; x < w / P; x++) for (const y of [0, 1]) dot(x, h / P - 1 - y, (x * 7 + y * 3) % 5 ? '#a87b45' : '#8f6637'); // prettier-ignore
      for (let i = 0; i < 8; i++) {
        const team = i % 2,
          up = [1, 3, 0, 2, 4, 1, 3, 0][i], // no two of them touch the ground together
          paint = {
            w: '#f6efe0',
            c: css(TEAMS[team].color),
            h: team ? '#d9c3a0' : '#a5602f',
            H: team ? '#b59a74' : '#7e4522',
            t: team ? '#8a5530' : '#ecdcb9',
            k: '#4a3a30',
          };
        BEHIND.forEach((row, y) =>
          [...row].forEach((q, x) => q !== '.' && dot(i * 10 + 0.5 + x, h / P - 2 - BEHIND.length - up + y, paint[q])),
        );
      }
    });
    ctx.ink.region('cup', 256, 64, (c, { w, h }) => {
      c.fillStyle = css('ink');
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = css('goldLeaf');
      fitText(c, 'FIRST PRIZE: ONE BOOT', w * 0.92, h * 0.6, SHOW);
      c.fillText('FIRST PRIZE: ONE BOOT', w / 2, h * 0.55);
    });
  },

  static(k, ctx) {
    crisp(k);
    // ---- the floor: dark plates, and in the middle the frame of a screen
    k.lathe([[1.71, Y], [1.2, Y], [FLAT, Y]], { seg: 96, ...black, rough: 0.3, color: mix('ink', 'riverBlue', 0.14) }); // prettier-ignore
    k.lathe([[FLAT + 0.022, Y], [FLAT + 0.02, Y + 0.012], [FLAT - 0.002, Y + 0.014], [FLAT - 0.004, Y]], { seg: 96, kind: 'metal', color: 'iron', snow: 0, crease: 0.5 }); // prettier-ignore
    k.cyl(FLAT, FLAT, 0.002, { at: [0, Y + 0.001, 0], seg: 64, ...black });
    // ---- a platform for each team
    for (const t of [0, 1]) {
      const a0 = SIDE[t] - HALF,
        arcs = { arc: 2 * HALF, arcStart: a0, seg: 40 },
        hot = t ? BLUE : RED;
      k.lathe([[RIM[1], Y], [RIM[1], Y + UP], [RIM[0], Y + UP], [RIM[0], Y]], { ...arcs, ...black, rough: 0.28, crease: 0.4 }); // prettier-ignore
      for (const a of [a0, a0 + 2 * HALF])
        k.box(0.006, UP, RIM[1] - RIM[0], {
          at: [(sin(a) * (RIM[0] + RIM[1])) / 2, Y + UP / 2, (cos(a) * (RIM[0] + RIM[1])) / 2],
          rot: [0, a, 0],
          bevel: 0,
          ...black,
        });
      // tubes that draw its edge
      const m = [8, 14, 20][k.d],
        line = (r, y, w) =>
          k.tube(
            Array.from({ length: m + 1 }, (_, i) => [sin(a0 + (2 * HALF * i) / m) * r, Y + y, cos(a0 + (2 * HALF * i) / m) * r]),
            w,
            { straight: true, steps: m, seg: 6, caps: false, kind: 'neon', color: hot, snow: 0 },
          );
      line(RIM[0] - 0.004, UP + 0.002, 0.0042);
      line(RIM[0] - 0.003, 0.006, 0.0042);
      line(RIM[1] + 0.003, UP - 0.01, 0.0042);
      for (let i = 0; i < 5; i++) {
        const a = seat(t * 5 + i);
        k.at([sin(a) * DESK, Y + UP, cos(a) * DESK], [0, a + PI, 0], () => table(k, hot), INSIDE);
        k.at([sin(a) * (CHAIR + 0.006), Y + UP, cos(a) * (CHAIR + 0.006)], [0, a + PI + LEANS[i] - 0.2, 0], () => throne(k, hot), INSIDE);
      }
      // the coach walks up and down behind them, and does not help
      const a = SIDE[t] + 0.24;
      k.at(
        [sin(a) * 1.25, Y + UP, cos(a) * 1.25],
        [0, a + PI - 0.3, 0],
        () =>
          soul(k, {
            seed: 651 + t,
            as: 'plain',
            hat: 'cap',
            hatColor: hot,
            top: 'jersey',
            topColor: hot,
            legColor: 'ink',
            move: t ? 'clap' : 'stand',
            t: 3,
            rank: 1,
          }),
        INSIDE,
      );
    }
    // ---- the two who tell everybody what they see
    k.at([0, Y, -0.99], null, () => {
      k.box(0.62, UP, 0.42, { at: [0, UP / 2, -0.02], ...black, bevel: 0.004 });
      k.box(0.626, 0.006, 0.426, { at: [0, UP - 0.012, -0.02], bevel: 0, kind: 'neon', color: 'amber', snow: 0 });
    });
    k.at([0, Y + UP, -0.93], null, () => {
      for (const s of [-1, 0, 1]) k.at([s * 0.19, 0, -0.035 * abs(s)], [0, -s * 0.26, 0], () => {
        k.box(0.2, 0.15, 0.07, { at: [0, 0.075, 0], bevel: 0.004, kind: 'wood', color: 'walnut', snow: 0 });
        k.box(0.206, 0.014, 0.1, { at: [0, 0.156, 0], bevel: 0.004, kind: 'wood', color: 'board', snow: 0 });
        k.box(0.17, 0.07, 0.003, { at: [0, 0.08, 0.0362], bevel: 0, kind: 'neon', color: s ? 'amber' : 'window', snow: 0 });
      }); // prettier-ignore
      if (k.d) for (const s of [-1, 1]) k.cyl(0.009, 0.008, 0.024, { at: [s * 0.17, 0.175, 0.01], seg: 9, kind: 'skin', color: 'signal', rough: 0.3, snow: 0 });
    }, INSIDE); // prettier-ignore
    for (const s of [-1, 1]) k.at([s * 0.085, Y + UP, -1.045], [0, -s * 0.15, 0], () => throne(k, 'signal'), INSIDE);
    // ---- the prize, on something that says so
    k.lathe([[0.15, Y], [0.15, Y + 0.02], [0.105, Y + 0.024], [0.095, Y + 0.17], [0.105, Y + 0.178], [0.1, Y + 0.186], [0, Y + 0.186]], { seg: 32, ...black, rough: 0.25, crease: 0.4 }); // prettier-ignore
    k.cyl(0.152, 0.152, 0.005, { at: [0, Y + 0.018, 0], seg: 40, kind: 'neon', color: 'amber', snow: 0 });
    k.quad(0.15, 0.036, { at: [0, Y + 0.115, 0.1005], rot: [-0.06, 0, 0], ...black, ink: ctx.ink.region('cup') });
    // ---- what carries the great screen, for the seats behind it
    const n = k.d ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const a = PI - WALL.half + (2 * WALL.half * (i + 0.5)) / n,
        w = (2 * WALL.half * (WALL.r + 0.02)) / n;
      k.box(w * 1.01, WALL.y1 - WALL.y0 + 0.04, 0.018, {
        at: [sin(a) * (WALL.r + 0.016), Y + (WALL.y0 + WALL.y1) / 2, cos(a) * (WALL.r + 0.016)],
        rot: [0, a, 0],
        bevel: 0.003,
        ...black,
      });
      if (k.d)
        k.box(0.018, WALL.y1 + 0.02, 0.034, {
          at: [sin(a) * (WALL.r + 0.042), Y + WALL.y1 / 2, cos(a) * (WALL.r + 0.042)],
          rot: [0, a, 0],
          kind: 'metal',
          color: 'silver',
          bevel: 0,
          snow: 0,
        });
    }
    k.sheet((u, v) => [sin(PI - 0.38 + 0.76 * u) * 1.578, Y + 0.56 + 0.27 * v, cos(PI - 0.38 + 0.76 * u) * 1.578], 10, 1, {
      exact: true,
      kind: 'neon',
      color: DIM,
      snow: 0,
      ink: ctx.ink.region('behind'),
    });
    const e = [12, 20, 30][k.d],
      edge = (y, c) => k.tube(Array.from({ length: e + 1 }, (_, i) => [PI - WALL.half + (2 * WALL.half * i) / e, y]).map(([a, h]) => [sin(a) * (WALL.r - 0.004), Y + h, cos(a) * (WALL.r - 0.004)]), 0.006, { straight: true, steps: e, seg: 6, kind: 'neon', color: c, snow: 0 }); // prettier-ignore
    edge(WALL.y1 + 0.018, 'amber');
    edge(WALL.y0 - 0.016, 'amber');
    // ---- lamps over each team, on a bow of truss, with a bow of neon under it. Between them the great screen has the picture to itself
    for (const t of [0, 1]) {
      const q = (u) => SIDE[t] + (u - 0.5) * 2 * BOW,
        at = (u, y) => [sin(q(u)) * 1.02, Y + RING + y, cos(q(u)) * 1.02];
      bent(k, (u) => at(u, 0), [3, 6, 10][k.d], { w: 0.05, color: 'iron', cell: 0.1 });
      k.tube(Array.from({ length: 17 }, (_, i) => at(i / 16, -0.042)), 0.0085, { straight: true, steps: 16, seg: 7, kind: 'neon', color: t ? BLUE : RED, snow: 0 }); // prettier-ignore
      if (k.d) for (const u of [0.12, 0.88]) k.tube([at(u, 0), at(u, 0.34)], 0.0024, { straight: true, steps: 1, seg: 4, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    }
    for (const p of LAMPS) mover(k, p);
    // our own mark in neon over the screen: the line of the roof, and a horseshoe under it
    k.at([0, Y + WALL.y1 + 0.17, -WALL.r + 0.01], null, () => {
      const neon = { kind: 'neon', snow: 0, straight: false, seg: 7 };
      k.tube(Array.from({ length: 17 }, (_, i) => { const x = i / 8 - 1; return [x * 0.3, 0.052 + 0.075 * x * x - 0.02 * x, 0]; }), 0.0085, { steps: [8, 14, 28][k.d], ...neon, color: RED }); // prettier-ignore
      k.tube(Array.from({ length: 15 }, (_, i) => { const a = -2.35 + (4.7 * i) / 14; return [sin(a) * 0.066, -0.035 - cos(a) * 0.072, 0]; }), 0.0085, { steps: [9, 16, 26][k.d], ...neon, color: 'amber' }); // prettier-ignore
      if (k.d)
        for (const x of [-0.2, 0.2]) k.box(0.008, 0.2, 0.008, { at: [x, -0.04, -0.012], kind: 'metal', color: 'iron', bevel: 0, snow: 0 });
    });
    // ---- behind the scenes
    if (k.d) {
      for (const [x, z, h, w] of [[0.38, -1.19, 0.3, 0.2], [-0.4, -1.18, -0.2, 0.24], [1.42, 0.52, 1.2, 0.2], [-1.44, 0.46, -1.1, 0.22]]) spot(k, x, z, h, () => flightcase(k, { w, h: 0.12, d: 0.12 })); // prettier-ignore
      truss(k, [-1.34, Y + 0.02, 0.62], [-1.34, Y + 0.62, 0.62], { w: 0.05, color: 'iron' });
      truss(k, [1.34, Y + 0.02, 0.62], [1.34, Y + 0.62, 0.62], { w: 0.05, color: 'iron' });
    }
    // somebody films it all, and somebody holds his cable
    spot(k, 0.03, 0.66, PI - 0.05, () => {
      soul(k, { at: [0, 0, -0.1], seed: 655, as: 'crew', hat: 'cap', topColor: 'ink', legColor: 'ink', move: 'work', t: 1, rank: 1 });
      k.box(0.05, 0.056, 0.13, { at: [0, 0.33, 0.02], bevel: 0.006, ...black });
      k.cyl(0.021, 0.024, 0.05, { at: [0, 0.332, 0.108], rot: [PI / 2, 0, 0], seg: 14, ...black });
      k.ball(0.0055, { at: [0.016, 0.366, 0.07], sub: 1, kind: 'neon', color: 'neonRed', snow: 0 });
      for (let i = 0; i < 3; i++) k.tube([[0, 0.3, 0.02], [sin((i / 3) * TAU) * 0.1, 0.002, 0.02 + cos((i / 3) * TAU) * 0.1]], 0.0055, { straight: true, steps: 1, seg: 5, kind: 'metal', color: 'slate', snow: 0 }); // prettier-ignore
    });
  },

  setup(ctx, h) {
    const random = rng('esports:race'),
      crowd = [];
    {
      // the floor before the doors is full: blue to the left, red to the right, and in the middle families in which there is no peace
      const R = rng('esports:floor');
      for (let i = 0; i < 6000 && crowd.length < 135; i++) {
        const x = (R() - 0.5) * 3.1,
          z = 0.5 + 1.1 * R(),
          r = hypot(x, z);
        if (r > 1.55 || r < FLAT + 0.1 || atan2(abs(x), z) > 1.06) continue;
        if (hypot(x - 0.03, z - 0.7) < 0.16 || ROW.some(([a, b]) => hypot(x - a, z - b) < 0.095)) continue;
        if (crowd.some((p) => hypot(p.x - x, p.z - z) < 0.094 + 0.02 * r)) continue;
        crowd.push({
          x,
          z,
          h: PI + atan2(x, z + 0.3) + (R() - 0.5) * 0.3,
          energy: 0.5 + 0.5 * R(),
          arms: 0.35 + 0.65 * R(),
          hat: R() < 0.28 ? 1 : 0,
          color: x + (R() - 0.5) * 0.3 > 0 ? RED : BLUE,
        });
      }
    }
    const people = [
      ...Array.from({ length: 10 }, (_, i) => ({
        seed: 660 + i * 3,
        as: 'plain',
        hat: '',
        locks: ['short', 'long', 'curls', 'bun', 'short', 'braids', 'short', 'long', 'curls', 'short'][i],
        beard: i === 4 || i === 8 ? 'full' : '',
        glasses: i % 4 === 1,
        top: 'jersey',
        topColor: tone(i),
        trim: 'felt',
        legColor: 'ink',
        scarf: '',
        ...(i === 6 && { size: 0.86 }),
        carry: { head: headset(tone(i)) },
      })),
      {
        seed: 701,
        as: 'plain',
        hat: '',
        hair: 0x3d281b,
        locks: 'short',
        beard: 'moustache',
        top: 'coat',
        topColor: 'goldLeaf',
        trim: 'ink',
        legColor: 'ink',
        scarf: '',
        carry: { head: headset('amber') },
      },
      {
        seed: 704,
        as: 'plain',
        hat: '',
        hair: 0x8f4522,
        locks: 'curls',
        beard: '',
        top: 'coat',
        topColor: 'wine',
        trim: 'felt',
        legColor: 'ink',
        scarf: '',
        carry: { head: headset('amber') },
      },
      ...ROW.map(([x, , what], i) => {
        const color = x > 0 ? RED : BLUE,
          look = { seed: 720 + i, as: 'plain', top: 'shirt', topColor: color, legColor: 'ink', scarf: '' };
        if (what === 'horse')
          return {
            ...look,
            hat: '',
            locks: 'bald',
            beard: '',
            glasses: false,
            topColor: 'denim',
            carry: { ...STICKS(color), ...horsehead },
          };
        if (what === 'robot')
          return {
            ...look,
            hat: '',
            locks: 'bald',
            beard: '',
            glasses: false,
            topColor: 'slate',
            legColor: 'slate',
            carry: { ...STICKS(color), ...robot },
          };
        if (what === 'sign') return { ...look, hat: '', hair: 0xe4e0d8, locks: 'bun', beard: '', glasses: true, topColor: 'amber', carry: { tool: (k, b) => {
          k.box(0.3, 0.15, 0.006, { at: [0, 0.5, 0.075], bevel: 0, kind: 'paper', color: 'canvas', snow: 0, ...b });
          for (const s of [1, -1]) k.quad(0.296, 0.146, { at: [0, 0.5, 0.075 + s * 0.0036], rot: [0, s > 0 ? 0 : PI, 0], kind: 'paper', color: 'paper', snow: 0, ink: ctx.ink.region('sign'), ...b });
        } } }; // prettier-ignore
        return { ...look, carry: STICKS(color) };
      }),
    ];
    const cast = h.folk(
        [
          ...people.map((p, i) => (i > 11 && ['horse', 'robot'].includes(ROW[i - FRONT]?.[2]) ? p : faced(p))),
          { thing: (k, on) => boot(k, on('root')) },
        ],
        { faces: 4 },
      ),
      BOOT = people.length,
      own = people.map((_, i) => ({ seed: (i * 0.618) % 1, k: 0, up: 0, sad: 0, set: 0, look: 0, talk: 0, h: 0.105 })),
      throng = new Throng(ctx, h, crowd, { sticks: true }),
      beams = new Beams(ctx, h, 10, { haze: 0.85 }),
      paper = new Spray(ctx, h, { most: 260, shape: (k) => k.box(1.5, 1, 0.05, { kind: 'neon', color: 'paper', snow: 0, bevel: 0 }) }); // in here even the paper glows

    // ---- the race ------------------------------------------------------------------------------------
    const say = () => ctx.dome.board([`PIXELS ${race.score[0]}`, `BYTES ${race.score[1]}`], Infinity);
    let hard = 0.3,
      arms = 0.2,
      beats = 0,
      oh = 0,
      gold = 0;
    const race = new Race(random, {
      start() {
        ctx.dome.crowd.cheer(0.8);
        h.play('klaxon', { gain: 0.35, rate: 1.3 });
        h.play('gallop', { gain: 0.5 });
      },
      lap(n) {
        ctx.dome.board(n === 3 ? ['LAST LAP'] : ['LAP', String(n)], 2.5);
        ctx.dome.crowd.cheer(0.5);
        h.play('chime', { gain: 0.5, rate: 1.4 });
      },
      finish(team) {
        ctx.dome.board([TEAMS[team].short, 'WIN', `${race.score[0]} TO ${race.score[1]}`], 9);
        ctx.dome.crowd.cheer(1);
        ctx.dome.crowd.wave?.();
        h.play('crowd.cheer', { gain: 1 });
        h.play('pop', { gain: 0.8 });
        const a = SIDE[team];
        for (const d of [-0.5, 0, 0.5])
          paper.burst({
            at: [sin(a + d) * 0.8, Y + 0.3, cos(a + d) * 0.8],
            n: 60,
            go: [-sin(a) * 0.2, 1.5, -cos(a) * 0.2],
            spread: 0.5,
            area: 0.05,
            color: [TEAMS[team].color, 'goldLeaf', 'felt'],
            size: 0.0105,
            life: 4.6,
            fall: 0.8,
            drag: 1.7,
            spin: 7,
            late: 0.4,
          });
      },
    });
    const film = picture(race, (c) => col(c).clone().multiplyScalar(1.15)),
      wall = screen(ctx, film);
    h.undo(() => film.dispose());
    h.mesh(
      'screens',
      (k) => {
        curved(k, { r: WALL.r, a0: PI + WALL.half, a1: PI - WALL.half, y0: WALL.y0, y1: WALL.y1, n: 48, part: PIX.WALL });
        // the floor: a disc, and the doors are at the bottom of its picture
        const n = 72,
          raw = { p: [0, Y + 0.0055, 0], n: [0, 1, 0], g: [0.5, 2], i: [] };
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU,
            x = sin(a) * FLAT,
            z = cos(a) * FLAT;
          raw.p.push(x, Y + 0.0055, z);
          raw.n.push(0, 1, 0);
          raw.g.push(0.5 + (0.5 * x) / FLAT, (0.5 - (0.5 * z) / FLAT) * 4);
          if (i < n) raw.i.push(0, i + 1, i + 2);
        }
        k.emit(raw, { snow: 0, aux: PIX.FLOOR });
        for (let i = 0; i < 10; i++) {
          const a = seat(i);
          k.at([sin(a) * DESK, Y + UP, cos(a) * DESK], [0, a + PI, 0], () => {
            const x = 0.106,
              y = 0.061;
            k.emit({ p: [x, -y, 0, -x, -y, 0, -x, y, 0, x, y, 0], n: [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1], g: [i + 0.001, 0, i + 0.999, 0, i + 0.999, 1, i + 0.001, 1], i: [0, 1, 2, 0, 2, 3] }, { at: [0, 0.294, 0.0555], rot: [-0.06, 0, 0], snow: 0, aux: PIX.SEAT }); // prettier-ignore
          }, INSIDE); // prettier-ignore
        }
        // the names on the fronts of the platforms
        for (const t of [0, 1]) {
          const a0 = SIDE[t] - HALF + 0.03,
            a1 = SIDE[t] + HALF - 0.03,
            r = RIM[0] - 0.003,
            m = 20,
            raw = { p: [], n: [], g: [], i: [] },
            long = ((a1 - a0) * r) / 0.0072 / 256;
          for (let i = 0; i <= m; i++) {
            const a = a0 + ((a1 - a0) * i) / m;
            for (const v of [0, 1]) {
              raw.p.push(sin(a) * r, Y + 0.012 + v * 0.0648, cos(a) * r);
              raw.n.push(-sin(a), 0, -cos(a));
              raw.g.push(t * 2 + (1 - i / m) * long, (v * 9) / 64);
            }
          }
          for (let i = 0; i < m; i++) raw.i.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
          k.emit(raw, { snow: 0, aux: PIX.RIBBON });
        }
      },
      { material: wall, detail: 2 },
    );

    // ---- lamps ---------------------------------------------------------------------------------------
    const wash = [0, 1].map((t) =>
        h.spot({
          at: [sin(SIDE[t]) * 0.3, Y + 1.35, cos(SIDE[t]) * 0.3],
          to: [sin(SIDE[t]) * 1.06, Y + UP, cos(SIDE[t]) * 1.06],
          color: t ? BLUE : RED,
          power: 1.5,
          angle: 0.5,
          soft: 0.8,
          reach: 3,
        }),
      ),
      glow = h.spot({ at: [0, Y + 0.34, -0.5], color: 'canvas', power: 0.5, reach: 1.5 }),
      prize = h.spot({ at: [0.25, Y + 1.35, 0.6], to: [0, Y + 0.25, 0], color: 'lantern', power: 2.2, angle: 0.09, soft: 0.5, reach: 5 }),
      two = h.spot({ at: [0, Y + 1.3, -0.2], to: [0, Y + 0.2, -1.03], color: 'canvas', power: 1.3, angle: 0.24, soft: 0.7, reach: 3 }),
      floorlight = h.spot({ at: [0, Y + 1.35, -0.6], to: [0, Y, 1.15], color: 'neonBlue', power: 0.7, angle: 0.6, soft: 0.9, reach: 4 });

    // ---- how they move ---------------------------------------------------------------------------------
    /** Both hands busy, and the whole body in every jump. o.set: the headset goes on. */
    const plays = (b, t, o) => {
      const { up, sad, set, k, seed } = o,
        a = t * 6 + seed * 40;
      MOVES.sit(b, 0, o);
      b.hips.y += 0.075 * up;
      const s = 1 - up;
      leg(b, 'L', 1.5 * s + 0.12 * up, 1.45 * s + 0.2 * up, 0.08);
      leg(b, 'R', 1.5 * s + 0.12 * up, 1.45 * s + 0.2 * up, 0.08);
      b.root.y = 0.03 * up * abs(sin(t * 7 + seed * 9));
      b.chest.rx = 0.12 + 0.22 * k * s - 0.3 * sad + 0.02 * sin(t * 1.3 + seed * 9);
      b.chest.rz = 0.1 * k * s * sin(t * 1.9 + seed * 20);
      b.head.rx = -0.06 - 0.1 * up + 0.55 * sad;
      b.head.ry = 0.16 * sin(t * 0.7 + seed * 9) * s;
      const y = 0.215;
      if (up > 0.02) {
        const u = 0.2 * abs(sin(t * 7 + seed * 9));
        arm(b, 'L', 0.2 + (2.3 + u) * up, 0.4 * s + 0.1, 0.25);
        arm(b, 'R', 0.2 + (2.3 + u) * up, 0.4 * s + 0.1, 0.25);
      } else if (sad > 0.3 || set > 0.02) {
        // both hands at the ears: to put it on, or because it is lost
        const q = max(set, sad);
        reach(b, 'L', 0.05, 0.225 + 0.09 * q, 0.03 + 0.05 * (1 - q), { out: 1, down: 0.6, back: 0 });
        reach(b, 'R', -0.05, 0.225 + 0.09 * q, 0.03 + 0.05 * (1 - q), { out: 1, down: 0.6, back: 0 });
      } else {
        reach(b, 'L', 0.03 + 0.012 * sin(a * 0.7), y + 0.004 * sin(a * 2.1), 0.128, { out: 0.9, down: 1, back: 0.4 });
        reach(b, 'R', -0.085 + 0.014 * k * sin(a * 0.9), y - 0.004, 0.126 + 0.012 * k * cos(a * 0.6), { out: 0.9, down: 1, back: 0.4 });
      }
    };
    /** They have seen a great deal, and never anything like this. */
    const talks = (b, t, o) => {
      const { talk, up, seed } = o;
      MOVES.sit(b, t, o);
      b.hips.y += 0.075 * up;
      const s = 1 - up;
      leg(b, 'L', 1.5 * s, 1.45 * s, 0.08);
      leg(b, 'R', 1.5 * s, 1.45 * s, 0.08);
      b.head.ry = o.look;
      b.head.rx = -0.06 + 0.06 * talk * sin(t * 9 + seed * 9);
      b.chest.rx = 0.12 + 0.05 * sin(t * 1.7 + seed);
      arm(b, 'L', 0.3 + talk * (0.5 + 0.5 * sin(t * 2.7 + seed * 9)), 0.7 + 0.3 * talk * sin(t * 3.9), 0.9 - 0.4 * talk);
      arm(b, 'R', 0.3 + talk * (0.5 + 0.5 * sin(t * 3.1 + seed * 5)), 0.7 + 0.3 * talk * sin(t * 3.3 + 1), 0.9 - 0.4 * talk);
      if (up > 0.05) {
        arm(b, 'L', 0.3 + 2.1 * up, 0.2, 0.3);
        arm(b, 'R', 0.3 + 2.1 * up, 0.2, 0.3);
      }
    };
    const jumps = (b, t, o) => {
      const a = (t + o.seed * 0.2) * PI,
        u = abs(sin(a)) * hard,
        w = o.arms * arms;
      b.root.y = 0.024 * u;
      leg(b, 'L', 0.1, 0.24 * (1 - u), 0.05);
      leg(b, 'R', 0.1, 0.24 * (1 - u), 0.05);
      arm(b, 'L', 0.35 + 2.1 * w, 0.4, 0.5 - 0.2 * u);
      arm(b, 'R', 0.35 + 2.1 * w, 0.4, 0.5 - 0.2 * u);
      b.foreL.rz = 0.45 * w * sin(a);
      b.foreR.rz = 0.45 * w * sin(a);
      b.head.rx = -0.24;
    };
    const holds = (b, t, o) => {
      breathe(b, t, o.seed);
      b.tool.y = 0.014 * abs(sin(t * PI)) * hard;
      b.tool.rz = 0.07 * sin(t * PI * 0.5);
      const y = 0.41 + b.tool.y;
      reach(b, 'R', -0.075, y, 0.07, { out: 1, down: 0.4, back: 0 });
      reach(b, 'L', 0.075, y, 0.07, { out: 1, down: 0.4, back: 0 });
      b.head.rx = -0.15;
    };
    const turns = (b, t) => {
      b.root.ry = t;
    };

    // ---- what one can touch -----------------------------------------------------------------------------
    h.touch({
      id: 'dome-screen',
      name: 'The biggest screen in town',
      meaning: 'The horses are twelve pixels tall, and everybody in the upper bowl can tell you their names.',
      at: [0, Y + 0.72, -WALL.r + 0.05],
      r: 0.45,
      focus: { dist: 3, el: 0.2, az: 0.08 },
      act: () => {
        // everybody finds the button at once
        oh = 1.6;
        for (let i = 0; i < 10; i++) race.boost(i);
        ctx.dome.crowd.cheer(0.8);
        h.play('gallop', { gain: 0.9 });
        h.play('whoop', { gain: 0.7 });
      },
    });
    const ROOKIE = 6,
      at = seat(ROOKIE);
    h.touch({
      id: 'dome-rookie',
      name: 'The rookie',
      meaning: 'She practised at the kitchen table. Her grandmother knows every barrel by heart and has brought a sign.',
      at: [sin(at) * CHAIR, Y + UP + 0.16, cos(at) * CHAIR],
      r: 0.13,
      focus: { dist: 1.7, el: 0.35 },
      act: () => {
        race.boost(ROOKIE);
        own[ROOKIE].k = 1.6;
        h.play('spark', { at: [sin(at) * DESK, Y + 0.2, cos(at) * DESK], gain: 0.8 });
        ctx.dome.board(['NUMBER SEVEN'], 2.4);
      },
    });
    h.touch({
      id: 'dome-boot',
      name: 'First prize',
      meaning: 'One golden boot, size eleven. Nobody has ever asked for the other one.',
      at: [0, Y + 0.3, 0],
      r: 0.13,
      focus: { dist: 1.5, el: 0.4 },
      act: () => {
        gold = 3;
        h.play('chime', { at: [0, Y + 0.3, 0], gain: 0.9 });
        paper.burst({
          at: [0, Y + 0.32, 0],
          n: 26,
          go: [0, 0.6, 0],
          spread: 0.25,
          area: 0.03,
          color: ['goldLeaf', 'amber'],
          size: 0.006,
          life: 1.6,
          fall: 0.9,
          drag: 1,
          spin: 8,
        });
      },
    });

    // ---- once a frame -------------------------------------------------------------------------------------
    const P = { x: 0, y: 0, z: 0, h: 0, lean: 0, tip: 0, move: null, t: 0, o: null, scale: 1 },
      put = (i, x, y, z, turn, move, t, o) => {
        P.x = x;
        P.y = Y + y;
        P.z = z;
        P.h = turn;
        P.move = move;
        P.t = t;
        P.o = o;
        cast.put(i, P);
      },
      beam = { at: null, to: [0, 0, 0], color: RED, power: 0.6, angle: 0.06, long: 0 };
    let phase = '';
    return {
      race,
      enter() {
        race.wake();
        race.score.fill(0);
        phase = '';
        ctx.dome.crowd.cheer(0.7);
        h.play('house.on', { gain: 0.5, rate: 1.4 });
      },
      tap(q) {
        if (hypot(q[0], q[2]) > FLAT) return false;
        // whoever is closest to the finger gets a little help
        const a = atan2(-q[0], q[2]);
        let best = 0,
          d = 9;
        race.pos.forEach((x, i) => {
          const e = abs(((((x * TAU - a) % TAU) + TAU + PI) % TAU) - PI);
          if (e < d) ((d = e), (best = i));
        });
        race.boost(best);
        oh = 1;
        h.play('spark', { at: q, gain: 0.8 });
        ctx.dome.crowd.cheer(0.4);
        return true;
      },
      update(dt, t, on) {
        const calm = ctx.calm;
        if (on > 0.6) race.step(dt * (calm ? 0.7 : 1));
        if (race.phase !== phase) {
          phase = race.phase;
          if (phase === 'ready') say();
        }
        const won = phase === 'win',
          lead = race.leader < 5 ? 0 : 1,
          tense = phase === 'race' ? min(1, max(0, (race.pos[race.leader] - 2.2) / 0.7)) : 0;
        oh = max(0, oh - dt);
        gold = max(0, gold - dt);
        const want = phase === 'wake' ? 0.35 : phase === 'ready' ? 0.5 : won ? 1 : 0.5 + 0.45 * tense + (oh ? 0.3 : 0);
        hard += (min(1, want) * (calm ? 0.4 : 1) - hard) * min(1, dt * 2);
        arms += ((won ? 1 : phase === 'wake' ? 0.3 : 0.45 + 0.5 * tense + (oh ? 0.4 : 0)) - arms) * min(1, dt * 1.6);
        beats += dt * (calm ? 1.3 : 2.1 + 0.35 * tense);
        h.own.uBeat.value.set(beats, hard, min(1, arms), 0.15);
        film.update(beats);

        // ---- the players
        for (let i = 0; i < 10; i++) {
          const o = own[i],
            a = seat(i),
            mine = won && race.team === (i < 5 ? 0 : 1);
          o.up += ((mine && race.left > 1.2 && !(i % 5 === 3 && race.left > 7) ? 1 : 0) - o.up) * min(1, dt * 5);
          o.sad += ((won && !mine && race.left > 4 ? 0.4 + 0.6 * ((i * 7) % 3 > 0) : 0) - o.sad) * min(1, dt * 3);
          o.k += ((phase === 'race' ? 0.55 + 0.45 * tense + (race.dash[i] ? 0.6 : 0) : 0.2) - o.k) * min(1, dt * 3);
          o.set = phase === 'wake' ? max(0, min(1, (race.t - 2.2 - (i % 5) * 0.16) * 3) - max(0, race.t - 3.8 - (i % 5) * 0.16) * 3) : 0;
          put(i, sin(a) * CHAIR, UP, cos(a) * CHAIR, a + PI, plays, t, o);
        }
        for (const i of [0, 1]) {
          const o = own[CASTERS + i],
            s = i ? 1 : -1,
            turn = 0.5 + 0.5 * sin(t * 0.37 + i * PI);
          o.talk = turn * (0.6 + 0.4 * tense) + (won ? 0.5 : 0);
          o.up += ((won && race.left > 5.5) || tense > 0.86 ? 1 : 0) - o.up > 0 ? min(1, dt * 4) * (1 - o.up) : -min(1, dt * 2) * o.up;
          o.look = -s * (0.75 * (1 - turn)) + 0.2 * sin(t * 0.9 + i);
          put(CASTERS + i, s * 0.085, UP, -1.042, -s * 0.15, talks, t, o);
        }
        for (let i = 0; i < ROW.length; i++) {
          const [x, z, what] = ROW[i],
            o = own[FRONT + i];
          o.arms = what === 'robot' ? 0.75 : 1;
          put(FRONT + i, x, 0, z, PI + atan2(x, z + 0.25), what === 'sign' ? holds : jumps, beats, o);
        }
        put(BOOT, 0, 0.186 - 0.045 * INSIDE, 0, 0, turns, t * (0.5 + gold * 1.6) * (calm ? 0.5 : 1), null);
        throng.update();
        paper.update();

        // ---- lamps
        const kick = abs(cos(beats * PI)) ** 5 * hard * (calm ? 0.3 : 1);
        for (const s of [0, 1])
          wash[s].set({
            power: (won ? (race.team === s ? 2.2 : 0.35) : 1.25 + 0.5 * kick) * (phase === 'wake' ? min(1, race.t * 0.3) : 1),
          });
        glow.set({ power: 0.4 + 0.12 * kick });
        two.set({ power: 1.2 });
        prize.set({ power: (phase === 'race' ? 1.6 : 2.6) + gold });
        floorlight.set({ color: won ? TEAMS[race.team].color : lead ? BLUE : RED, power: 0.65 + 0.3 * kick });
        for (let i = 0; i < 10; i++) {
          const s = i < 5 ? 0 : 1,
            a = SIDE[s] + ((i % 5) - 2) * 0.36 + 0.24 * sin(t * (calm ? 0.2 : 0.5) + i * 1.9),
            r = won ? 1.7 : 0.55 + 0.6 * abs(sin(t * (calm ? 0.16 : 0.41) + i * 0.8));
          beam.at = LAMPS[i];
          beam.color = won ? (i % 2 ? 'goldLeaf' : TEAMS[race.team].color) : s ? BLUE : RED;
          beam.power = (won ? 0.6 : 0.34 + 0.24 * kick) * (phase === 'wake' ? max(0, min(1, race.t - 1)) : 1);
          beam.angle = won ? 0.075 : 0.05;
          beam.to[0] = sin(a) * r;
          beam.to[1] = won ? Y + 0.9 : Y;
          beam.to[2] = cos(a) * r;
          beam.long = won ? 1.9 : 0;
          beams.set(i, beam);
        }
      },
    };
  },
};
const LAMPS = Array.from({ length: 10 }, (_, i) => {
  const a = SIDE[i < 5 ? 0 : 1] + ((i % 5) - 2) * 0.42;
  return [sin(a) * 1.02, Y + RING - 0.075, cos(a) * 1.02];
});
