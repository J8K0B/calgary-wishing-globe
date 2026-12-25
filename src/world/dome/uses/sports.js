// A house for every kid and every league: ice, turf, a court and a wall to climb, four games at once, and a track round all of them for whoever only wants to run.
// In the middle sits somebody with one whistle for everything.
//
//   lib/kickabout.js  soccer, and hockey as the smallest play it       lib/hoops.js  basketball       lib/court.js  floors, lines, nets
//
// Now and then the smallest one on the field stands alone before the goal, and everybody else has suddenly something to look at. That is somebody's first goal.
import { SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { rng, TAU } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { FLOOR, INSIDE } from '../shape.js';
import { bake, mix, rounds, spot } from './kitchen/craft.js';
import { belay, climb, lowered, wheels } from './kitchen/moves.js';
import { bag, headscarf, turban, wheelchair, CHAIR } from './kitchen/neighbours.js';
import { bench, crate, trestle } from './kitchen/pantry.js';
import { faced, soul } from './kitchen/people.js';
import { arc, bricks, field, goal, quarter, rect, stripe } from './lib/court.js';
import { Hoops } from './lib/hoops.js';
import { Kickabout } from './lib/kickabout.js';
import { arm, leg, reach } from './lib/moves.js';
import { player, skater } from './lib/players.js';
import { Spray } from './lib/spray.js';
import { crisp } from './lib/stage.js';

const { sin, cos, PI, min, max, abs, floor, hypot } = Math,
  Y = FLOOR.y,
  EDGE = 1.31, //   the games end here, and the track begins
  LANE = 1.47,
  TURF = { x: 0.5, z: 0.465, L: 0.86, W: 0.76, goal: 0.2 },
  ICE = { x: -0.5, z: 0.465, L: 0.86, W: 0.72, goal: 0.15 },
  COURT = { x: -0.5, z: -0.52, w: 0.84, z0: -0.93, z1: -0.09, rim: 0.33 },
  /** The wall: its middle, which way it looks, how wide and high (street). */
  WALL = { x: 0.8, z: -0.8, h: -PI / 4, w: 1.5, t: 1.56 },
  JUMPS = [
    { x: 0.24, z: -0.72, r: 0.17 },
    { x: 0.72, z: -0.23, r: 0.17 },
  ],
  FIRST = ['MEI', 'KOFI', 'NOOR', 'SAM', 'ANA', 'DEV', 'JOSS'];

// ---- who is there: numbers of the cast ----------------------------------------------------------
const TURFERS = 0,
  SKATERS = 8,
  BALLERS = 14,
  CLIMBERS = 19,
  BELAY = 21,
  JUMPERS = 22,
  COACH = 24,
  WHISTLE = 25,
  RUNNERS = 26,
  THINGS = 28,
  SOCCER = THINGS,
  PUCK = THINGS + 1,
  BALL = THINGS + 2,
  ROPES = THINGS + 3,
  BEDS = THINGS + 5,
  BELL = THINGS + 7;

// ---- the wall ------------------------------------------------------------------------------------
const NU = 6,
  NV = 6;
/** How far the wall comes out at a corner of its panels. */
const out = (i, j) => (j === 0 ? 0.02 : 0.03 + 0.1 * (0.5 + 0.5 * sin(i * 2.7 + j * 1.9)) * (j < NV ? 1 : 0.4) + 0.05 * (j / NV));
const face = (u, v) => {
  const x = max(0, min(NU - 1e-3, u * NU)),
    y = max(0, min(NV - 1e-3, v * NV)),
    i = floor(x),
    j = floor(y),
    a = x - i,
    b = y - j;
  return (out(i, j) * (1 - a) + out(i + 1, j) * a) * (1 - b) + (out(i, j + 1) * (1 - a) + out(i + 1, j + 1) * a) * b;
};
const ROUTE = [0.27, 0.72]; // where the two climb
const wallPoint = (u, v, dz = 0) => {
  const x = (u - 0.5) * WALL.w * INSIDE,
    z = (face(u, v) + dz) * INSIDE,
    c = cos(WALL.h),
    s = sin(WALL.h);
  return [WALL.x + c * x + s * z, Y + v * WALL.t * INSIDE, WALL.z - s * x + c * z];
};
function climbing(k, ctx) {
  const tones = ['riverBlue', 'riverBlue', 'turquoise', mix('riverBlue', 'felt', 0.35), 'riverBlue', 'amber'],
    R = rng('wall');
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NV; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [(a / NU - 0.5) * WALL.w, (b / NV) * WALL.t, out(a, b)]); // prettier-ignore
      const flip = (i + j) % 2,
        tri = flip ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]], // prettier-ignore
        color = tones[(i * 7 + j * 5 + ((i * j) % 3)) % tones.length];
      for (const t of tri) {
        const [a, b, c] = t.map((e) => q[e]),
          e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
          n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
          l = hypot(...n);
        k.emit(
          { p: [...a, ...b, ...c], n: [...n, ...n, ...n].map((x) => x / l), g: [a[0], a[1], b[0], b[1], c[0], c[1]], i: [0, 1, 2] },
          { kind: 'skin', color, rough: 0.6, snow: 0 },
        );
      }
    }
  // things to hold on to, in all the colours of a sweet shop
  const bright = ['signal', 'amber', 'felt', 'turquoise', 'ember', 'moss', 'wine'];
  const n = [0, 34, 92][k.d];
  for (let i = 0; i < n; i++) {
    const on = i < n * 0.45, // the two ways up have the most of them
      u = on ? ROUTE[i % 2] + (R() - 0.5) * 0.2 : 0.05 + 0.9 * R(),
      v = on ? 0.06 + (0.9 * i) / (n * 0.45) : 0.05 + 0.9 * R(),
      s = 0.013 + 0.015 * R();
    k.ball(s, {
      at: [(u - 0.5) * WALL.w, v * WALL.t, face(u, v) + 0.003],
      rot: [R() * 3, R() * 3, 0],
      scale: [1.25, 0.8, 0.85],
      sub: 1,
      kind: 'skin',
      color: on ? bright[(i % 2) * 2] : bright[floor(R() * 7)],
      rough: 0.5,
      snow: 0,
    });
  }
  // a crown with its name, the beam the ropes hang from, and what holds it up behind
  k.box(WALL.w + 0.04, 0.17, 0.05, { at: [0, WALL.t + 0.075, 0.06], bevel: 0.008, kind: 'wood', color: 'signal', snow: 0 });
  k.quad(WALL.w - 0.1, 0.13, { at: [0, WALL.t + 0.075, 0.0862], kind: 'wood', color: 'signal', snow: 0, ink: ctx.ink.region('up') });
  for (const u of ROUTE)
    k.box(0.02, 0.02, 0.22, { at: [(u - 0.5) * WALL.w, WALL.t + 0.0, 0.15], bevel: 0.003, kind: 'metal', color: 'iron', snow: 0 });
  for (const x of [-0.46, 0, 0.46]) {
    k.box(0.04, WALL.t + 0.1, 0.04, { at: [x * WALL.w, WALL.t / 2 + 0.04, -0.015], kind: 'wood', color: 'board', bevel: 0.004, snow: 0 });
    if (k.d) k.tube([[x * WALL.w, WALL.t * 0.94, -0.03], [x * WALL.w, 0.02, -0.34]], 0.017, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'board', snow: 0 }); // prettier-ignore
  }
  k.box(WALL.w, WALL.t, 0.012, { at: [0, WALL.t / 2, 0.006], bevel: 0, kind: 'wood', color: 'board', snow: 0 });
  // something soft to land on
  for (const x of [-0.375, 0.375])
    k.box(WALL.w / 2 - 0.01, 0.045, 0.36, {
      at: [x, 0.0225, 0.3],
      bevel: 0.012,
      kind: 'leather',
      color: x < 0 ? 'signal' : 'wine',
      snow: 0,
    });
}
function trampoline(k, r) {
  const R = r / INSIDE;
  k.lathe([[R * 0.8, 0.108], [R * 0.82, 0.116], [R * 0.98, 0.118], [R, 0.108], [R * 0.985, 0.098], [R * 0.8, 0.1]], { seg: 40, kind: 'leather', color: 'riverBlue', snow: 0, crease: 0.6 }); // prettier-ignore
  k.cyl(R * 0.97, R * 0.97, 0.004, { at: [0, 0.004, 0], seg: 28, kind: 'leather', color: 'ink', snow: 0 });
  if (!k.d) return;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.tube([[sin(a - 0.2) * R * 0.94, 0.1, cos(a - 0.2) * R * 0.94], [sin(a - 0.13) * R * 0.98, 0.006, cos(a - 0.13) * R * 0.98], [sin(a + 0.13) * R * 0.98, 0.006, cos(a + 0.13) * R * 0.98], [sin(a + 0.2) * R * 0.94, 0.1, cos(a + 0.2) * R * 0.94]], 0.0055, { straight: true, steps: 3, seg: 5, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
  }
}
/** The post, the board and the ring. Origin on the floor under the middle of the ring; the court lies toward +z. */
function basket(k) {
  const y = COURT.rim / INSIDE,
    steel = { kind: 'metal', color: 'iron', snow: 0 };
  k.box(0.22, 0.03, 0.2, { at: [0, 0.015, -0.42], bevel: 0.006, kind: 'leather', color: 'signal', snow: 0 });
  k.tube([[0, 0.02, -0.42], [0, y * 0.72, -0.4], [0, y + 0.09, -0.115]], 0.014, { steps: 8, seg: 9, ...steel }); // prettier-ignore
  k.box(0.33, 0.215, 0.012, { at: [0, y + 0.1, -0.098], bevel: 0.003, kind: 'skin', color: 'felt', rough: 0.25, snow: 0 });
  for (const [w, h, x, dy] of [[0.12, 0.007, 0, 0.1], [0.12, 0.007, 0, 0.018], [0.007, 0.09, -0.0565, 0.059], [0.007, 0.09, 0.0565, 0.059]]) k.box(w, h, 0.002, { at: [x, y + dy, -0.0912], bevel: 0, kind: 'skin', color: 'signal', snow: 0 }); // prettier-ignore
  if (k.d) for (const [w, h, x, dy] of [[0.33, 0.01, 0, 0.202], [0.33, 0.01, 0, -0.002], [0.01, 0.215, -0.16, 0.1], [0.01, 0.215, 0.16, 0.1]]) k.box(w, h, 0.003, { at: [x, y + dy, -0.0915], bevel: 0, kind: 'skin', color: 'riverBlue', snow: 0 }); // prettier-ignore
  k.tube(Array.from({ length: 16 }, (_, i) => [sin((i / 16) * TAU) * 0.052, y, cos((i / 16) * TAU) * 0.052]), 0.0048, { closed: true, steps: 28, seg: 6, kind: 'metal', color: 'ember', snow: 0 }); // prettier-ignore
  k.box(0.05, 0.012, 0.045, { at: [0, y - 0.004, -0.072], bevel: 0.002, kind: 'metal', color: 'ember', snow: 0 });
  if (!k.d) return;
  const n = k.d === 2 ? 14 : 8;
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const a = (i / n) * TAU,
        b = a + (s * TAU) / n;
      k.tube([[sin(a) * 0.05, y, cos(a) * 0.05], [sin((a + b) / 2) * 0.036, y - 0.035, cos((a + b) / 2) * 0.036], [sin(b) * 0.031, y - 0.07, cos(b) * 0.031]], 0.0013, { steps: 3, seg: 3, caps: false, kind: 'cloth', color: 'felt', snow: 0 }); // prettier-ignore
    }
}
/** Where one whistles from. Seat at .5 */
const SEAT = 0.5;
function perch(k) {
  const w = { kind: 'wood', color: 'signal', snow: 0 };
  for (const x of [-1, 1])
    for (const z of [-1, 1]) k.tube([[x * 0.1, 0, z * 0.09], [x * 0.052, SEAT, z * 0.042]], 0.0085, { straight: true, steps: 1, seg: 6, ...w }); // prettier-ignore
  for (const y of [0.1, 0.2, 0.3, 0.4]) {
    const s = 1 - (y / SEAT) * 0.48;
    k.box(0.2 * s, 0.01, 0.012, { at: [0, y, 0.09 * (1 - (y / SEAT) * 0.53)], bevel: 0.002, ...w });
    if (k.d && y > 0.15) for (const x of [-1, 1]) k.box(0.009, 0.009, 0.17 * s, { at: [x * 0.1 * s, y, 0], bevel: 0, ...w });
  }
  k.box(0.13, 0.014, 0.115, { at: [0, SEAT - 0.007, 0], bevel: 0.003, ...w });
  k.box(0.125, 0.13, 0.01, { at: [0, SEAT + 0.075, -0.056], rot: [-0.1, 0, 0], bevel: 0.003, ...w });
  for (const x of [-1, 1]) k.box(0.014, 0.01, 0.1, { at: [x * 0.066, SEAT + 0.055, -0.004], bevel: 0.002, ...w });
}
/** Boots, sticks, a bag nobody can close. */
function kit(k, color) {
  k.box(0.2, 0.062, 0.078, { at: [0, 0.031, 0], bevel: 0.018, wob: 0.006, kind: 'cloth', color, snow: 0 });
  if (!k.d) return;
  k.tube([[-0.05, 0.05, 0], [-0.03, 0.085, 0], [0.03, 0.085, 0], [0.05, 0.05, 0]], 0.0032, { steps: 8, seg: 4, kind: 'leather', color: 'ink', snow: 0 }); // prettier-ignore
  k.tube([[-0.13, 0.014, 0.05], [0.16, 0.06, 0.02]], 0.0052, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'board', snow: 0 }); // prettier-ignore
}

export default {
  id: 'sports',
  house: 0.86,
  crowd: 0.42,
  rise: true,
  board: ['FOUR GAMES', 'AT ONCE'],
  sound: [['crowd.murmur', 0.4], ['rink', 0.25, [ICE.x, Y + 0.1, ICE.z]]], // prettier-ignore
  ink: 512,

  write(ctx) {
    const sign = (id, w, h, text, ground, colour) =>
      ctx.ink.region(id, w, h, (c, { w: W, h: H }) => {
        c.fillStyle = css(ground);
        c.fillRect(0, 0, W, H);
        c.fillStyle = css(colour);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitText(c, text, W * 0.9, H * 0.72, SHOW);
        c.fillText(text, W / 2, H * 0.54);
      });
    sign('up', 480, 44, 'EVERYBODY GETS TO THE BELL', 'signal', 'felt');
    sign('small', 400, 32, 'SMALL LEGS LEAGUE', 'felt', 'signal');
    sign('slow', 400, 32, 'NOBODY COUNTS UNTIL TEN', 'felt', 'riverBlue');
    for (let i = 0; i < 7; i++)
      ctx.ink.region(`n${i}`, 48, 48, (c, { w, h }) => {
        c.fillStyle = css(i < 4 ? 'signal' : 'riverBlue');
        c.fillRect(0, 0, w, h);
        c.fillStyle = css('felt');
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const n = String([3, 8, 11, 5, 22, 9, 4][i]);
        fitText(c, n, w * 0.8, h * 0.84, SHOW);
        c.fillText(n, w / 2, h * 0.55);
      });
  },

  static(k, ctx) {
    crisp(k);
    const R = rng('sports'),
      line = { kind: 'skin', color: 'felt', rough: 0.5 };
    // ---- the track
    rounds(k, k.d ? EDGE - 0.02 : 0, 1.71, {
      cell: 0.13,
      seg: [48, 72, 128][k.d],
      kind: 'skin',
      color: mix('ember', 'leather', 0.5),
      rough: 0.9,
    });
    const turns = [40, 72, 128][k.d];
    for (const r of [EDGE + 0.015, LANE, 1.615]) stripe(k, arc(0, 0, r, 0, TAU, turns).slice(0, -1), 0.009, 0.0022, line, true);
    for (let i = 0; i < 4; i++) stripe(k, [[sin(0.62) * (EDGE + 0.02 + i * 0.001), cos(0.62) * EDGE], [sin(0.62) * 1.61, cos(0.62) * 1.61]].map(([x, z]) => [x + i * 0.034, z - i * 0.024]), 0.012, 0.0024, line); // prettier-ignore

    // ---- four floors
    const base = { rough: 0.8 };
    quarter(k, 1, 1, EDGE, 0.022, 0.001, { ...base, kind: 'cloth', color: mix('moss', 'pineLight', 0.55) });
    quarter(k, -1, 1, EDGE, 0.022, 0.001, { ...base, kind: 'skin', color: mix('riverBlue', 'felt', 0.72) });
    quarter(k, -1, -1, EDGE, 0.022, 0.001, { ...base, kind: 'skin', color: mix('riverBlue', 'turquoise', 0.35) });
    quarter(k, 1, -1, EDGE, 0.022, 0.001, { ...base, kind: 'leather', color: mix('amber', 'canvas', 0.35) });

    // turf, mown both ways
    {
      const { x, z, L, W } = TURF,
        n = 8;
      for (let i = 0; i < n; i++)
        field(k, rect(x - L / 2 + (L * i) / n, z - W / 2, x - L / 2 + (L * (i + 1)) / n, z + W / 2), 0.003, { kind: 'cloth', color: mix('moss', 'pineLight', i % 2 ? 0.15 : 0.62), rough: 0.9, shade: undefined }); // prettier-ignore
      const o = { ...line, kind: 'cloth' },
        w = 0.008,
        y = 0.0044,
        box = 0.16;
      stripe(k, rect(x - L / 2 + 0.01, z - W / 2 + 0.01, x + L / 2 - 0.01, z + W / 2 - 0.01), w, y, o, true);
      stripe(k, [[x, z - W / 2 + 0.01], [x, z + W / 2 - 0.01]], w, y, o); // prettier-ignore
      stripe(k, arc(x, z, 0.1, 0, TAU, k.d ? 28 : 14).slice(0, -1), w, y, o, true);
      for (const s of [-1, 1]) {
        stripe(k, [[x + (s * L) / 2, z - box], [x + s * (L / 2 - 0.13), z - box], [x + s * (L / 2 - 0.13), z + box], [x + (s * L) / 2, z + box]], w, y, o); // prettier-ignore
        k.at([x + (s * (L - 0.02)) / 2, Y, z], [0, (-s * PI) / 2, 0], () => goal(k, { w: TURF.goal, h: 0.11, d: 0.06 }));
        if (k.d)
          for (const c of [-1, 1]) {
            const p = [x + (s * L) / 2 - s * 0.01, Y, z + (c * W) / 2 - c * 0.01];
            k.cyl(0.0022, 0.0022, 0.075, { at: [p[0], Y + 0.037, p[2]], seg: 5, kind: 'skin', color: 'felt', snow: 0 });
            k.sheet((u, v) => [u * 0.038, -v * 0.024, 0.002 * sin(u * 9)], 4, 1, {
              at: [p[0], Y + 0.075, p[2]],
              kind: 'cloth',
              color: 'signal',
              two: true,
              snow: 0,
            });
          }
      }
    }
    // ice, and a low fence that knees can lean on
    {
      const { x, z, L, W } = ICE,
        c = 0.13,
        ring = [];
      for (const [sx, sz, a] of [[1, 1, 0], [-1, 1, 3], [-1, -1, 2], [1, -1, 1]]) for (let i = 0; i <= (k.d ? 6 : 3); i++) { const q = (a + (sx * sz > 0 ? 1 - i / (k.d ? 6 : 3) : 1 - i / (k.d ? 6 : 3))) * (PI / 2); ring.push([x + sx * (L / 2 - c) + sin(q) * c, z + sz * (W / 2 - c) + cos(q) * c]); } // prettier-ignore
      field(k, ring, 0.004, { kind: 'ice', color: 'ice', rough: 0.12 });
      const y = 0.0052;
      stripe(k, [[x, z - W / 2], [x, z + W / 2]], 0.013, y, { ...line, color: 'signal' }); // prettier-ignore
      for (const s of [-1, 1]) {
        stripe(k, [[x + s * L * 0.17, z - W / 2], [x + s * L * 0.17, z + W / 2]], 0.013, y, { ...line, color: 'riverBlue' }); // prettier-ignore
        stripe(k, [[x + s * (L / 2 - 0.06), z - W / 2 + 0.03], [x + s * (L / 2 - 0.06), z + W / 2 - 0.03]], 0.006, y, { ...line, color: 'signal' }); // prettier-ignore
        k.at([x + s * (L / 2 - 0.055), Y + 0.004, z], [0, (-s * PI) / 2, 0], () =>
          goal(k, { w: ICE.goal, h: 0.085, d: 0.045, color: 'signal' }),
        );
      }
      stripe(k, arc(x, z, 0.09, 0, TAU, k.d ? 28 : 14).slice(0, -1), 0.007, y, { ...line, color: 'riverBlue' }, true);
      const n = ring.length;
      for (let i = 0; i < n; i++) {
        const a = ring[i],
          b = ring[(i + 1) % n],
          l = hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 1e-4) continue;
        const at = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2],
          turn = Math.atan2(b[0] - a[0], b[1] - a[1]);
        k.box(0.016, 0.052, l + 0.004, {
          at: [at[0], Y + 0.027, at[2]],
          rot: [0, turn, 0],
          bevel: k.d === 2 ? 0.003 : 0,
          kind: 'skin',
          color: 'felt',
          rough: 0.4,
          snow: 0,
        });
        k.box(0.0185, 0.007, l + 0.004, {
          at: [at[0], Y + 0.054, at[2]],
          rot: [0, turn, 0],
          bevel: 0,
          kind: 'skin',
          color: 'riverBlue',
          snow: 0,
        });
        if (k.d)
          k.box(0.0175, 0.009, l + 0.004, {
            at: [at[0], Y + 0.0085, at[2]],
            rot: [0, turn, 0],
            bevel: 0,
            kind: 'skin',
            color: 'amber',
            snow: 0,
          });
      }
      for (const [s, id] of [[1, 'small'], [-1, 'slow']]) k.quad(0.44, 0.03, { at: [x, Y + 0.031, z - s * (W / 2 - 0.0095)], rot: [0, s > 0 ? 0 : PI, 0], kind: 'skin', color: 'felt', rough: 0.4, snow: 0, ink: ctx.ink.region(id) }); // prettier-ignore
      k.quad(0.44, 0.03, {
        at: [x, Y + 0.031, z + W / 2 + 0.0095],
        kind: 'skin',
        color: 'felt',
        rough: 0.4,
        snow: 0,
        ink: ctx.ink.region('small'),
      });
    }
    // the court
    {
      const { x, w, z0, z1 } = COURT,
        n = k.d ? 14 : 1;
      for (let i = 0; i < n; i++) field(k, rect(x - w / 2 + (w * i) / n, z0, x - w / 2 + (w * (i + 1)) / n, z1), 0.003, { kind: 'wood', color: mix('board', 'straw', n > 1 ? 0.25 + 0.5 * R() : 0.5), rough: 0.35 }); // prettier-ignore
      const rz = COURT.z - 0.36,
        y = 0.0052;
      field(k, rect(x - 0.105, z0, x + 0.105, rz + 0.2), 0.0042, { kind: 'skin', color: 'signal', rough: 0.4 });
      field(k, arc(x, rz + 0.2, 0.105, -PI / 2, PI / 2, k.d ? 14 : 6), 0.0042, {
        kind: 'skin',
        color: mix('signal', 'felt', 0.16),
        rough: 0.4,
      });
      stripe(k, rect(x - w / 2 + 0.008, z0 + 0.008, x + w / 2 - 0.008, z1 - 0.008), 0.009, y, line, true);
      stripe(k, [[x - 0.105, z0], [x - 0.105, rz + 0.2], [x + 0.105, rz + 0.2], [x + 0.105, z0]], 0.007, y, line); // prettier-ignore
      stripe(k, arc(x, rz + 0.2, 0.105, -PI / 2, PI / 2, k.d ? 14 : 7), 0.007, y, line);
      stripe(k, [[x - 0.37, z0], ...arc(x, rz, 0.4, -PI * 0.38, PI * 0.38, k.d ? 24 : 9), [x + 0.37, z0]], 0.008, y, line); // prettier-ignore
      k.at([x, Y, rz], null, () => basket(k), INSIDE);
    }
    // the wall and the two trampolines
    k.at([WALL.x, Y, WALL.z], [0, WALL.h, 0], () => climbing(k, ctx), INSIDE);
    for (const j of JUMPS) spot(k, j.x, j.z, 0, () => trampoline(k, j.r));

    // ---- what keeps four games apart, and whoever keeps an eye on them
    const soft = { w: 0.028, h: 0.042, long: 0.12 };
    bricks(k, [[0, 0.2], [0, EDGE - 0.03]], { ...soft, colors: ['signal', 'felt'] }); // prettier-ignore
    bricks(k, [[0, -0.2], [0, -EDGE + 0.03]], { ...soft, colors: ['amber', 'felt'] }); // prettier-ignore
    bricks(k, [[0.2, 0], [EDGE - 0.03, 0]], { ...soft, colors: ['turquoise', 'felt'] }); // prettier-ignore
    bricks(k, [[-0.2, 0], [-EDGE + 0.03, 0]], { ...soft, colors: ['riverBlue', 'felt'] }); // prettier-ignore
    k.cyl(0.13, 0.135, 0.012, { at: [0, Y + 0.006, 0], seg: 30, kind: 'skin', color: 'felt', snow: 0 });
    spot(k, 0, 0, 0, () => k.at([0, 0.02, 0], null, () => perch(k)));

    // ---- those who have come to watch: grandparents, thermos flasks, somebody's little brother
    const row = (x, z, turn, len, list) =>
      spot(k, x, z, turn, () => {
        bench(k, len, { color: 'board' });
        list.forEach(([dx, seed, move, o = {}]) =>
          soul(k, {
            at: [dx, 0, 0],
            h: (R() - 0.5) * 0.5,
            seed,
            as: 'winter',
            hat: seed % 3 ? undefined : '',
            move,
            o: { h: o.scale ? 0.145 : 0.105, seed: R() },
            t: R() * 9,
            rank: 0.5,
            ...o,
          }),
        );
      });
    const kid = { scale: 0.7 };
    row(1.115, 0.4, -PI / 2, 0.72, [[-0.27, 501, 'sit'], [-0.1, 502, 'sitcheer', kid], [0.08, 503, 'eat', { hair: 0xe4e0d8 }], [0.26, 504, 'sit', { hair: 0xa8a49d, glasses: true }]]); // prettier-ignore
    row(0.42, 1.1, PI, 0.7, [[-0.25, 505, 'sitwave'], [-0.09, 506, 'sit', { locks: 'bald', carry: headscarf('turquoise'), hat: '' }], [0.24, 507, 'eat']]); // prettier-ignore
    row(-1.115, 0.4, PI / 2, 0.72, [[-0.25, 508, 'sit', { locks: 'bald', beard: 'full', hat: '', carry: turban('ember') }], [-0.07, 509, 'sitcheer', kid], [0.12, 510, 'sit'], [0.28, 511, 'eat', { hair: 0xe4e0d8 }]]); // prettier-ignore
    row(-0.42, 1.1, PI, 0.7, [[-0.24, 512, 'eat'], [0.04, 513, 'sitwave', { hair: 0xa8a49d }], [0.22, 514, 'sit', kid]]); // prettier-ignore
    row(-1.12, -0.42, PI / 2, 0.66, [[-0.22, 515, 'sit'], [0.0, 516, 'sitcheer'], [0.2, 517, 'sit', kid]]); // prettier-ignore
    if (k.d) {
      // orange slices: every team has somebody who thinks of them
      spot(k, 0.92, 0.98, -2.4, () => {
        trestle(k, 0.26, { w: 0.12, y: 0.12, color: 'board' });
        for (let i = 0; i < (k.d === 2 ? 14 : 5); i++)
          k.ball(0.011, {
            at: [(R() - 0.5) * 0.2, 0.124, (R() - 0.5) * 0.08],
            scale: [1.3, 0.8, 0.7],
            rot: [0, R() * 6, 0],
            sub: 1,
            kind: 'skin',
            color: 'ember',
            snow: 0,
          });
      });
      for (const [x, z, h, c] of [[-0.95, 0.95, 0.7, 'signal'], [-1.02, 0.86, 1.1, 'riverBlue'], [-0.14, 1.17, 0.3, 'ink'], [0.15, 1.18, -0.4, 'turquoise']]) spot(k, x, z, h, () => kit(k, c)); // prettier-ignore
      // a rack of balls
      spot(k, -0.96, -0.79, 0.75, () => {
        crate(k, { w: 0.2, h: 0.06, d: 0.1 });
        for (const x of [-0.062, 0, 0.062]) k.ball(0.031, { at: [x, 0.068, 0], sub: 2, kind: 'leather', color: 'ember', snow: 0 });
      });
      spot(k, 1.13, -0.13, -1.5, () => {
        // shoes that wait
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(0.013, 0.014, 0.032, { at: [i * 0.05 - 0.1 + s * 0.009, 0.007, 0.004 * s], rot: [0, 0.2 * s * R(), 0], bevel: 0.004, kind: 'cloth', color: ['signal', 'amber', 'turquoise', 'ink', 'wine'][i], snow: 0 }); // prettier-ignore
      });
    }
    bake(k, { house: 0.86, ao: 0.9 });
  },

  setup(ctx, h) {
    const random = rng('sports:games'),
      small = [0.7, 0.62, 0.66, 0.72],
      turf = (i) => ({
        seed: 520 + i * 3,
        as: 'plain',
        hat: i % 5 === 1 ? 'cap' : '',
        hatColor: 'amber',
        beard: '',
        glasses: i === 6,
        top: 'jersey',
        topColor: i % 4 === 0 ? (i ? 'felt' : 'amber') : i < 4 ? 'ember' : 'turquoise',
        trim: 'felt',
        legColor: i < 4 ? 'ink' : 'felt',
        footColor: 'ink',
        size: small[i % 4],
        scarf: '',
      }),
      ice = (i) =>
        player({
          seed: 560 + i * 5,
          color: i < 3 ? 'signal' : 'riverBlue',
          trim: i < 3 ? 'amber' : 'felt',
          hand: i % 2 ? 1 : -1,
          size: 0.62 + 0.05 * (i % 3),
          wide: 1.3,
          ink: ctx.ink.region(`n${i < 3 ? i : i + 1}`),
        }),
      ball = (r, kind, color, seams) => ({
        thing(k, on) {
          const R = r / INSIDE;
          k.ball(R, { sub: 3, kind, color, ...on('root') });
          if (k.d && seams)
            for (const rot of [[0, 0, 0], [PI / 2, 0, 0], [0, 0, PI / 2]]) // prettier-ignore
              k.tube(Array.from({ length: 12 }, (_, i) => [sin((i / 12) * TAU) * R, 0, cos((i / 12) * TAU) * R]), R * 0.045, { rot, closed: true, steps: 18, seg: 3, kind, color: seams, ...on('root') }); // prettier-ignore
        },
      }),
      rope = { thing: (k, on) => k.cyl(0.0032, 0.0032, 1, { at: [0, -0.5, 0], seg: 9, kind: 'cloth', color: 'amber', ...on('root') }) },
      bed = {
        thing: (k, on) =>
          k.cyl((JUMPS[0].r / INSIDE) * 0.815, (JUMPS[0].r / INSIDE) * 0.815, 0.003, {
            seg: 40,
            kind: 'cloth',
            color: 'ink',
            ...on('root'),
          }),
      };
    const people = [
      ...Array.from({ length: 8 }, (_, i) => turf(i)),
      ...Array.from({ length: 6 }, (_, i) => ice(i)),
      // basketball: a grandmother who never misses, one on wheels who seldom does
      {
        seed: 601,
        as: 'plain',
        hat: '',
        hair: 0xe4e0d8,
        locks: 'bun',
        beard: '',
        glasses: true,
        top: 'jersey',
        topColor: 'wine',
        legColor: 'slate',
        size: 0.92,
        scarf: '',
      },
      {
        seed: 604,
        as: 'plain',
        hat: '',
        locks: 'curls',
        beard: '',
        top: 'jersey',
        topColor: 'amber',
        legColor: 'ink',
        size: 0.78,
        scarf: '',
      },
      {
        seed: 607,
        as: 'plain',
        hat: '',
        beard: '',
        locks: 'braids',
        top: 'jersey',
        topColor: 'felt',
        legColor: 'denim',
        size: 0.9,
        scarf: '',
        carry: wheelchair('signal', { sport: false }),
      },
      {
        seed: 610,
        as: 'plain',
        hat: 'cap',
        hatColor: 'riverBlue',
        beard: '',
        top: 'jersey',
        topColor: 'riverBlue',
        legColor: 'ink',
        size: 0.72,
        scarf: '',
      },
      {
        seed: 613,
        as: 'plain',
        hat: '',
        locks: 'short',
        beard: 'full',
        top: 'jersey',
        topColor: 'amber',
        legColor: 'ink',
        size: 1.08,
        scarf: '',
      },
      // on the wall, and at the other end of the rope
      {
        seed: 620,
        as: 'plain',
        hat: 'helmet',
        hatColor: 'signal',
        locks: 'short',
        beard: '',
        top: 'shirt',
        topColor: 'amber',
        legColor: 'ink',
        size: 0.68,
        scarf: '',
        belt: 'signal',
      },
      {
        seed: 623,
        as: 'plain',
        hat: '',
        hair: 0xa8a49d,
        locks: 'long',
        beard: '',
        top: 'shirt',
        topColor: 'felt',
        legColor: 'wine',
        size: 0.98,
        scarf: '',
        belt: 'riverBlue',
      },
      { seed: 626, as: 'plain', hat: 'cap', hatColor: 'ink', top: 'vest', topColor: 'turquoise', legColor: 'canvasDark', scarf: '' },
      // in the air
      {
        seed: 630,
        as: 'plain',
        hat: '',
        locks: 'braids',
        beard: '',
        top: 'shirt',
        topColor: 'signal',
        legColor: 'denim',
        size: 0.7,
        scarf: '',
      },
      {
        seed: 633,
        as: 'plain',
        hat: '',
        locks: 'curls',
        beard: '',
        top: 'shirt',
        topColor: 'felt',
        legColor: 'turquoise',
        size: 0.76,
        scarf: '',
      },
      {
        seed: 636,
        as: 'winter',
        hat: 'cap',
        hatColor: 'signal',
        top: 'coat',
        topColor: 'ink',
        trim: 'felt',
        legColor: 'ink',
        scarf: '',
        carry: { ...bag('amber', 1), chest: whistle },
      },
      {
        seed: 640,
        as: 'winter',
        hat: '',
        hair: 0xe4e0d8,
        locks: 'curls',
        beard: 'moustache',
        glasses: true,
        top: 'coat',
        topColor: 'signal',
        trim: 'felt',
        legColor: 'ink',
        scarf: '',
        carry: { chest: whistle },
      },
      {
        seed: 643,
        as: 'plain',
        hat: 'cap',
        hatColor: 'felt',
        hair: 0xe4e0d8,
        beard: 'full',
        top: 'shirt',
        topColor: 'riverBlue',
        legColor: 'ink',
        scarf: '',
      },
      {
        seed: 646,
        as: 'plain',
        hat: '',
        locks: 'braids',
        beard: '',
        top: 'shirt',
        topColor: 'amber',
        legColor: 'wine',
        size: 0.66,
        scarf: '',
      },
    ];
    const cast = h.folk(
      [
        ...people.map((p, i) => (i >= SKATERS && i < BALLERS ? p : faced(p))),
        ball(0.0135, 'leather', 'felt', 'ink'),
        { thing: (k, on) => k.cyl(0.021, 0.021, 0.012, { at: [0, 0.006, 0], seg: 16, kind: 'leather', color: 'ink', ...on('root') }) },
        ball(0.0172, 'leather', 'ember', 'ink'),
        rope,
        { like: ROPES },
        bed,
        { like: BEDS },
        { thing: (k, on) => k.lathe([[0.034, -0.05], [0.03, -0.045], [0.021, -0.012], [0.012, 0], [0, 0.002]], { seg: 20, two: true, kind: 'metal', color: 'goldLeaf', crease: 0.8, ...on('root') }) }, // prettier-ignore
      ],
      { faces: 4 },
    );
    const flakes = new Spray(ctx, h, { most: 90, shape: 'flake' }),
      own = people.map((_, i) => ({ seed: (i * 0.618) % 1 }));

    // ---- four soft lamps, one for each game -----------------------------------------------------------
    for (const [x, z, color, power] of [[0.5, 0.5, 'canvas', 0.7], [-0.5, 0.5, 'ice', 0.75], [-0.5, -0.5, 'lantern', 0.6], [0.55, -0.5, 'canvas', 0.75]]) h.spot({ at: [x * 0.6, Y + 1.85, z * 0.6], to: [x, Y, z], color, power, angle: 0.42, soft: 0.8, reach: 4 }); // prettier-ignore

    // ---- the games --------------------------------------------------------------------------------------
    let name = floor(random() * FIRST.length),
      nextFirst = 9,
      stopped = 0,
      party = 0;
    const at = (f, x, z, y = 0.03) => [f.x + x, Y + y, f.z + z],
      hurrah = (f, x) => {
        party = 6;
        ctx.dome.board(['FIRST GOAL', `${FIRST[name]}, AGE ${5 + (name % 3)}`], 7);
        name = (name + 1) % FIRST.length;
        ctx.dome.crowd.cheer(1);
        h.play('crowd.cheer', { gain: 0.8 });
        h.play('whoop', { at: at(f, x, 0), gain: 0.8 });
        flakes.burst({
          at: [f.x + x, Y + 0.5, f.z],
          n: 60,
          go: [0, 0.35, 0],
          spread: 0.3,
          area: 0.2,
          color: ['signal', 'amber', 'felt', 'turquoise'],
          size: 0.011,
          life: 3.2,
          fall: 0.5,
          drag: 1.6,
          spin: 7,
          late: 0.5,
        });
      };
    const soccer = new Kickabout(random, {
      ...TURF,
      each: 4,
      pace: 0.27,
      on: {
        kick: (_, hard) => h.play('bounce', { at: at(TURF, soccer.ball.x, soccer.ball.z), gain: 0.18 + 0.2 * hard }),
        goal: (team, who, first) => (first ? hurrah(TURF, (team ? -1 : 1) * 0.3) : h.play('clap', { at: at(TURF, 0, 0), gain: 0.5 })),
      },
    });
    const shinny = new Kickabout(random, {
      L: ICE.L - 0.12,
      W: ICE.W,
      goal: ICE.goal,
      each: 3,
      pace: 0.32,
      grip: 1.9,
      turn: 4.5,
      roll: 0.45,
      kick: 0.66,
      on: {
        kick: (_, hard) => h.play('puck.hit', { at: at(ICE, shinny.ball.x, shinny.ball.z), gain: 0.2 + 0.2 * hard }),
        goal: (team, who, first) => (first ? hurrah(ICE, (team ? -1 : 1) * 0.3) : h.play('clap', { at: at(ICE, 0, 0), gain: 0.5 })),
      },
    });
    let quiet = 0;
    const hoops = new Hoops(random, {
      n: 5,
      rim: [0, COURT.rim, -0.36],
      w: COURT.w,
      z1: 0.4,
      high: 0.17,
      sure: [0.95, 0.55, 0.8, 0.45, 0.6],
      on: {
        bounce: (b) => {
          if (quiet > 0) return;
          quiet = 0.3;
          h.play('bounce', { at: [COURT.x + b.x, Y, COURT.z + b.z], gain: 0.22 });
        },
        swish: (_, who) => h.play('clap', { at: [COURT.x, Y + 0.2, COURT.z], gain: who ? 0.3 : 0.6 }),
        rim: () => h.play('puck.post', { at: [COURT.x, Y + COURT.rim, COURT.z - 0.36], gain: 0.16 }),
      },
    });
    for (let i = 0; i < 5; i++) hoops.p[i].tall = [0.95, 0.85, 0.72, 0.75, 1.1][i];

    // ---- how they move ----------------------------------------------------------------------------------
    /** Runs, kicks, stands about and is happy. */
    const plays = (b, t, o) => {
      const q = o.q,
        a = t * TAU,
        s = sin(a),
        k = q.k;
      leg(b, 'L', 0.1 + s * 0.85 * k, 0.2 + 1.05 * k * max(0, cos(a + 0.4)), 0.05);
      leg(b, 'R', 0.1 - s * 0.85 * k, 0.2 + 1.05 * k * max(0, -cos(a + 0.4)), 0.05);
      const spread = o.keeper ? 0.95 : 0.24;
      arm(b, 'L', spread, -s * 0.9 * k, 0.4 + 0.8 * k);
      arm(b, 'R', spread, s * 0.9 * k, 0.4 + 0.8 * k);
      b.hips.y = -0.006 + 0.013 * abs(cos(a)) * k;
      b.chest.rx = 0.06 + 0.18 * k + (o.keeper ? 0.2 : 0);
      b.head.ry = max(-1, min(1, q.look));
      b.head.rx = o.keeper ? -0.1 : 0.1;
      if (q.kick > 0) {
        const u = q.kick;
        leg(b, 'R', -0.5 + 1.75 * sin(min(1, (1 - u) * 1.5 + 0.35) * PI * 0.62), 0.35 * u, 0.04);
        b.chest.rx = -0.05;
        arm(b, 'L', 0.9, 0.5, 0.2);
      }
      if (q.joy > 0.02) {
        const j = abs(sin(t * 0.6 + ctx.u.uTime.value * 7 + q.seed * 9)) * q.joy;
        arm(b, 'L', 0.24 + 2.3 * q.joy, 0.15, 0.25);
        arm(b, 'R', 0.24 + 2.3 * q.joy, 0.15, 0.25);
        b.root.y = 0.045 * j;
        b.head.rx = -0.15;
      }
    };
    const skates = (b, t, o) => {
      const q = o.q;
      o.k = q.k;
      o.look = q.look;
      o.cheer = q.joy;
      o.swing = q.kick > 0 ? q.kick : 0;
      o.x = o.hand * 0.05 + 0.02 * sin(t * 3);
      o.z = 0.17;
      skater(b, t, o);
      // on small legs one wobbles
      b.root.rz += 0.07 * sin(t * 2.1 + q.seed * 9);
      if (q.joy > 0.1) b.root.y = 0.03 * abs(sin(ctx.u.uTime.value * 7 + q.seed * 9)) * q.joy;
    };
    const dribbles = (b, t, o) => {
      const q = o.q,
        s = sin(t * TAU),
        f = INSIDE * o.size,
        { ball } = hoops;
      if (o.sits) {
        if (q.mode === 0 && q.k > 0.2) wheels(b, t * 0.55, { h: CHAIR });
        else MOVES.sit(b, ctx.u.uTime.value, { h: CHAIR, seed: q.seed });
      } else {
        const k = q.k;
        leg(b, 'L', 0.16 + s * 0.7 * k, 0.32 + 0.8 * k * max(0, cos(t * TAU + 0.4)), 0.09);
        leg(b, 'R', 0.16 - s * 0.7 * k, 0.32 + 0.8 * k * max(0, -cos(t * TAU + 0.4)), 0.09);
        b.hips.y = -0.012 + 0.012 * abs(cos(t * TAU)) * k;
        b.root.y = 0.075 * sin(min(1, q.hop) * PI * 0.6);
        b.chest.rx = 0.14 + 0.08 * k;
        arm(b, 'L', 0.5 + 0.2 * sin(t * 2 + q.seed * 9), 0.55 - 0.4 * s * k, 0.6);
        arm(b, 'R', 0.5 + 0.2 * sin(t * 2.3 + q.seed * 5), 0.55 + 0.4 * s * k, 0.6);
      }
      b.head.ry = max(-0.9, min(0.9, q.look));
      b.head.rx = -0.12;
      if (q.mode === 1 || q.mode === 2) {
        // where the ball is, seen from between the feet
        const dx = ball.x - q.x,
          dz = ball.z - q.z,
          c = cos(q.h),
          d = sin(q.h),
          x = (dx * c - dz * d) / f,
          z = (dx * d + dz * c) / f,
          y = ball.y / f - b.root.y,
          r = ball.r / f;
        if (q.mode === 1) reach(b, 'R', x, max(0.13, y) + r * 0.95, z, { out: 1, down: 0.6, back: 0.6 });
        else {
          reach(b, 'R', x - r, y - r * 0.2, z - r * 0.3, { out: 1, down: 0.7, back: 0.3 });
          reach(b, 'L', x + r, y - r * 0.2, z - r * 0.3, { out: 1, down: 0.7, back: 0.3 });
        }
      } else if (q.mode === 3) {
        arm(b, 'R', 0.3 + 1.9 * q.let, 1.1, 0.15);
        arm(b, 'L', 0.3 + 1.5 * q.let, 1.1, 0.5);
      }
      if (q.joy > 0) {
        const u = min(1, q.joy * 2);
        arm(b, 'L', 0.3 + 2.3 * u, 0.12, 0.2);
        arm(b, 'R', 0.3 + 2.3 * u, 0.12, 0.2);
        if (!o.sits) b.root.y = 0.04 * abs(sin(q.joy * 9)) * u;
      }
    };
    /** Up, and in the middle of it whatever comes to mind. o.u: 0..1 through the air, o.trick: which one. */
    const bounces = (b, t, o) => {
      const { u, trick } = o,
        air = sin(u * PI),
        tuck = trick === 1 ? air ** 0.7 : 0,
        c = 0.2;
      arm(b, 'L', 0.5 + 2.0 * air * (1 - tuck), 0.2 + 1.2 * tuck, 0.2 + 0.9 * tuck);
      arm(b, 'R', 0.5 + 2.0 * air * (1 - tuck), 0.2 + 1.2 * tuck, 0.2 + 0.9 * tuck);
      const split = trick === 2 ? air : 0,
        soft = max(0, 1 - air * 5);
      leg(b, 'L', 1.9 * tuck + 0.35 * soft, 1.8 * tuck + 0.7 * soft, 0.05 + 1.15 * split);
      leg(b, 'R', 1.9 * tuck + 0.35 * soft, 1.8 * tuck + 0.7 * soft, 0.05 + 1.15 * split);
      b.hips.y = -0.022 * soft;
      b.head.rx = -0.1 + 0.5 * tuck;
      if (trick === 1) {
        // all the way round, about the middle of the body
        const a = TAU * min(1, max(0, (u - 0.12) / 0.76));
        b.root.rx = -a;
        b.root.y = c - c * cos(a);
        b.root.z = c * sin(a);
      }
    };
    const watches = (b, t, o) => {
      MOVES.stand(b, t, o);
      if (o.blow > 0) {
        reach(b, 'R', -0.004, 0.352, 0.045, { out: 1, down: 1, back: 0 });
        arm(b, 'L', 2.4, 0.2, 0.2);
      } else {
        // claps for everybody, whoever they play for
        const u = 0.2 * abs(sin(t * 7)) * (sin(t * 0.7) > 0.2 ? 1 : 0.1);
        arm(b, 'L', -0.1 + u, 0.9, 1.0, -0.5);
        arm(b, 'R', -0.1 + u, 0.9, 1.0, -0.5);
      }
      b.head.ry = o.look;
      b.head.rx = 0.05;
    };
    const presides = (b, t, o) => {
      MOVES.sit(b, t, { h: 0.105, seed: 0.3 });
      b.head.ry = o.look;
      b.head.rx = 0.22;
      if (o.blow > 0) {
        reach(b, 'R', -0.004, 0.345 - 0.06, 0.05, { out: 1, down: 1, back: 0 });
        arm(b, 'L', 2.5, 0.15, 0.15);
      }
    };
    const jogs = (b, t, o) => {
      MOVES.run(b, t);
      b.chest.rx = 0.12;
      if (o.wave > 0) {
        arm(b, 'L', 2.5, 0.1, 0.3);
        b.foreL.rz = 0.5 * sin(t * 9);
      }
    };

    // ---- what one can touch ---------------------------------------------------------------------------
    h.touch({
      id: 'dome-first',
      name: 'Somebody’s first goal',
      meaning: 'The goalie saw it coming a long time ago. She has found something very interesting on the ceiling.',
      at: [TURF.x, Y + 0.05, TURF.z],
      r: 0.34,
      focus: { dist: 2.4, el: 0.6, az: 0.15 },
      act: () => soccer.phase === 'play' && soccer.first(first()),
    });
    h.touch({
      id: 'dome-whistle',
      name: 'One whistle, four games',
      meaning: 'When she blows it everybody stops. Then everybody asks which game it was for.',
      at: [0, Y + 0.33, 0],
      r: 0.14,
      focus: { dist: 2, el: 0.5 },
      act: () => {
        if (stopped > 0) return;
        stopped = 2.4;
        h.play('chime', { at: [0, Y + 0.4, 0], gain: 0.7, rate: 1.9 });
        ctx.dome.board(['WHO', 'WAS THAT FOR?'], 3);
      },
    });
    h.touch({
      id: 'dome-wall',
      name: 'The big wall',
      meaning: 'Everybody gets to the bell sooner or later. Her grandson was there first and has not stopped talking about it.',
      at: [WALL.x - 0.06, Y + 0.45, WALL.z + 0.06],
      r: 0.36,
      focus: { dist: 2.4, el: 0.35, az: -0.5 },
      act: () => {
        for (const c of climbs) if (c.v < 0.9 && !c.down) c.rush = 2.5;
        ring = 1.4;
        h.play('midway.bell', { at: wallPoint(0.5, 1), gain: 0.6 });
      },
    });
    let ring = 0,
      who = 0;
    /** Whose turn it is: never the goalie. */
    const first = () => {
      who = (who + 1) % 6;
      return who < 3 ? 1 + who : 2 + who;
    };
    const climbs = [
      { v: 0.42, wait: 0, down: false, rush: 0, t: 0 },
      { v: 0.12, wait: 0, down: false, rush: 0, t: 3 },
    ];
    const jumps = JUMPS.map((_, i) => ({ u: i * 0.4, high: 0.2, trick: 0, n: i, dip: 0 }));

    // ---- once a frame -----------------------------------------------------------------------------------
    const P = { x: 0, y: Y, z: 0, h: 0, lean: 0, tip: 0, move: null, t: 0, o: null, scale: 1 },
      put = (i, x, y, z, turn, move, t, o = own[i]) => {
        P.x = x;
        P.y = Y + y;
        P.z = z;
        P.h = turn;
        P.move = move;
        P.t = t;
        P.o = o;
        cast.put(i, P);
      };
    soccer.p.forEach((q, i) => Object.assign(own[TURFERS + i], { q, keeper: q.keeper }));
    shinny.p.forEach((q, i) => Object.assign(own[SKATERS + i], { q, hand: i % 2 ? 1 : -1 }));
    hoops.p.forEach((q, i) => Object.assign(own[BALLERS + i], { q, sits: i === 2, size: people[BALLERS + i].size }));
    const rolls = (b, t) => {
      b.root.ry = t;
    };
    const spins = (b, t, o) => {
      b.root.rx = t;
      b.root.ry = o.turn;
    };
    const long = (b, _, o) => {
      b.root.sy = o.long;
    };
    const swings = (b, t, o) => {
      b.root.rz = 0.7 * o.k * sin(t * 13);
    };
    const S = [{ turn: 0 }, { turn: 0 }], // prettier-ignore
      L = [{ long: 1 }, { long: 1 }],
      B = { k: 0 };

    return {
      games: { soccer, shinny, hoops },
      enter() {
        nextFirst = 7;
      },
      tap(q) {
        const [x, , z] = q;
        if (hypot(x, z) > EDGE) return false;
        if (x > 0.04 && z > 0.04) return soccer.first(first());
        if (x < -0.04 && z > 0.04) return shinny.first(who++ % 2 ? 1 : 4);
        if (x < 0 && z < 0) {
          // the ball comes flying back
          ctx.dome.crowd.wave?.();
          h.play('clap', { at: q, gain: 0.6 });
          return true;
        }
        for (const j of jumps) j.big = 3;
        h.play('whoop', { at: q, gain: 0.6 });
        return true;
      },
      update(dt, t) {
        const calm = ctx.calm;
        quiet -= dt;
        stopped = max(0, stopped - dt);
        party = max(0, party - dt);
        const go = stopped > 0.2 ? 0 : dt * (calm ? 0.6 : 1);
        nextFirst -= dt;
        if (nextFirst < 0 && go) {
          nextFirst = 46 + 12 * sin(t);
          soccer.first(first());
        }
        if (go) {
          soccer.step(go);
          shinny.step(go);
          hoops.step(go);
        }
        for (let i = 0; i < 8; i++) {
          const q = soccer.p[i];
          put(TURFERS + i, TURF.x + q.x, 0.003, TURF.z + q.z, q.h, plays, q.t);
        }
        for (let i = 0; i < 6; i++) {
          const q = shinny.p[i];
          put(SKATERS + i, ICE.x + q.x, 0.005, ICE.z + q.z, q.h, skates, q.t * 0.45);
        }
        for (let i = 0; i < 5; i++) {
          const q = hoops.p[i];
          put(BALLERS + i, COURT.x + q.x, 0.004, COURT.z + q.z, q.h, dribbles, q.t);
        }
        const a = soccer.ball,
          b = shinny.ball,
          c = hoops.ball;
        S[0].turn = a.h ?? 0;
        put(SOCCER, TURF.x + a.x, 0.0165 + a.y, TURF.z + a.z, 0, spins, a.spin * 0.9, S[0]);
        put(PUCK, ICE.x + b.x, 0.005, ICE.z + b.z, 0, rolls, 0);
        S[1].turn = 0.4;
        put(BALL, COURT.x + c.x, 0.004 + c.y, COURT.z + c.z, 0, spins, c.turn, S[1]);

        // ---- the wall
        ring = max(0, ring - dt);
        for (let i = 0; i < 2; i++) {
          const w = climbs[i];
          w.rush = max(0, w.rush - dt);
          if (w.wait > 0) w.wait -= go;
          else if (w.down) {
            w.v -= go * 0.2;
            if (w.v < 0.02) ((w.v = 0.02), (w.down = false), (w.wait = 1.4));
          } else {
            // from hold to hold, with a think in between
            const step = max(0, sin(w.t * 1.1 * 2));
            w.v += go * (0.022 + 0.05 * step) * (i ? 0.8 : 1.2) * (w.rush ? 3 : 1);
            w.t += go * (w.rush ? 2.4 : 1);
            if (w.v > 0.84) {
              w.down = true;
              w.wait = 1.8;
              ring = 1.4;
              h.play('midway.bell', { at: wallPoint(ROUTE[i], 1), gain: 0.35 });
            }
          }
          const u = ROUTE[i] + 0.035 * sin(w.v * 21 + i),
            hang = w.down && w.wait <= 0,
            hop = hang ? 0.06 + 0.07 * abs(sin(t * 3.4 + i)) : 0,
            p = wallPoint(u, w.v, (hang ? 0.09 : 0.052) + hop),
            size = people[CLIMBERS + i].size;
          put(CLIMBERS + i, p[0], p[1] - Y, p[2], WALL.h + PI, hang ? lowered : climb, w.t);
          const q = wallPoint(ROUTE[i], 1, 0.12);
          L[i].long = max(0.02, (q[1] - p[1]) / INSIDE - 0.2 * size);
          put(ROPES + i, q[0], q[1] - Y, q[2], 0, long, 0, L[i]);
        }
        {
          const p = wallPoint(0.5, 0, 0.42);
          put(BELAY, p[0], 0.024, p[2], WALL.h + PI, belay, t);
          B.k = min(1, ring);
          const q = wallPoint(0.5, 1, 0.13);
          put(BELL, q[0], q[1] - Y + 0.005, q[2], WALL.h, swings, t, B);
        }

        // ---- up and down
        for (let i = 0; i < 2; i++) {
          const j = jumps[i],
            o = own[JUMPERS + i],
            T = 0.32 + j.high * 1.55;
          j.u += go / T;
          if (j.u >= 1) {
            j.u -= 1;
            j.n++;
            j.big = max(0, (j.big ?? 0) - 1);
            j.high = calm ? 0.1 : j.big ? 0.44 : 0.17 + 0.17 * abs(sin(j.n * 1.7 + i));
            j.trick = !calm && (j.big || j.n % 5 === 3) ? 1 : j.n % 3 === 1 ? 2 : 0;
            j.dip = 1;
          }
          j.dip = max(0, j.dip - dt * 4.5);
          o.u = j.u;
          o.trick = j.trick;
          const y = 0.062 + 4 * j.high * j.u * (1 - j.u),
            d = -0.02 * j.dip * cos((1 - j.dip) * 7);
          put(JUMPERS + i, JUMPS[i].x, y + min(0, d), JUMPS[i].z, 0.3 + i * 0.5 + j.n * 0.21, bounces, t);
          put(BEDS + i, JUMPS[i].x, 0.0585 + min(0, d), JUMPS[i].z, 0, rolls, 0);
        }

        // ---- those with a whistle
        const e = own[COACH];
        e.blow = soccer.phase === 'first' && soccer.left > 12.6 ? 1 : 0;
        const x = TURF.x + 0.2 * sin(t * 0.13),
          z = TURF.z - TURF.W / 2 - 0.045;
        e.look = max(-1, min(1, Math.atan2(a.x + TURF.x - x, a.z + TURF.z - z)));
        put(COACH, x, 0, z, 0, watches, t);
        const w = own[WHISTLE];
        w.blow = stopped > 0.6 ? 1 : 0;
        w.look = 1.1 * sin(t * 0.37) * (stopped ? 0.2 : 1);
        put(WHISTLE, 0, (0.02 + SEAT - 0.105) * INSIDE, -0.004, 0.5 * sin(t * 0.11), presides, t);

        // ---- and round everybody, a grandfather who still wins
        for (let i = 0; i < 2; i++) {
          const v = 0.36 * (calm ? 0.6 : 1),
            g = -(t * v * (i ? 0.985 : 1)) / LANE - 1.2 + i * 0.13 + 0.05 * sin(t * 0.09),
            r = LANE + (i ? 0.075 : -0.07);
          own[RUNNERS + i].wave = sin(t * 0.21 + i * 2) > 0.93 ? 1 : 0;
          put(RUNNERS + i, sin(g) * r, 0.002, cos(g) * r, g - PI / 2, jogs, t * (i ? 2.7 : 2.1) * (calm ? 0.6 : 1));
        }
        flakes.update();
      },
    };
  },
};
/** On a string round the neck. */
function whistle(k, b) {
  if (!k.d) return;
  k.tube([[-0.02, 0.322, 0.02], [-0.008, 0.28, 0.049], [0, 0.262, 0.053], [0.008, 0.28, 0.049], [0.02, 0.322, 0.02]], 0.0016, { steps: 8, seg: 3, kind: 'cloth', color: 'amber', snow: 0, ...b }); // prettier-ignore
  k.ball(0.007, { at: [0, 0.257, 0.056], sub: 1, kind: 'metal', color: 'silver', snow: 0, ...b });
}
