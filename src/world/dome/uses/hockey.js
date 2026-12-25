// The ice, which is what lies in the Dome when nobody has asked for anything else. It is June 5, 2004 on it: Flames and Lightning, game six of the final, two all in the
// third period, and there it stays. Two benches, two officials, and now and then the machine.
//
//   lib/shinny.js   the game, as numbers                  lib/rink.js      boards, glass, nets, ice
//   lib/players.js  what they wear and how they skate     lib/crest.js     the C and the bolt
//
// Secret `red-light`: whoever touches the ice sees the play everybody in this town can tell. Number 23 goes to the net, the puck goes in off his skate, and a pad kicks it
// out again. That night no lamp went on. In here it does. After a while the board goes back to two all, and they play on.
import { CatmullRomCurve3, Vector3 } from 'three';
import { READ, SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { rng, TAU } from '../../../core/random.js';
import { DOME } from '../../../core/layout.js';
import { FLOOR, INSIDE, RINK } from '../shape.js';
import { mix, slab, spot } from './kitchen/craft.js';
import { soul } from './kitchen/people.js';
import { MOVES } from '../../people/moves.js';
import { BOLT, FLAME, crests, trace } from './lib/crest.js';
import { GOAL, Shinny } from './lib/shinny.js';
import { DOOR, HIGH, Mirror, Wear, clear, flat, iceMaterial, rim, rink } from './lib/rink.js';
import { BOLT_BLUE, KITS, benched, goalie, keeper, official, player, skater, still, whistler } from './lib/players.js';
import { Spray } from './lib/spray.js';
import { arm, breathe, leg } from './lib/moves.js';
import { crisp } from './lib/stage.js';

const { sin, cos, PI, min, max, hypot, abs, floor } = Math,
  Y = FLOOR.y,
  SIZE = 0.92; // of a player, so that twelve of them have room

const ADS = [
    ['BIG HAT, SMALL CAR TAXI', 'felt', 'signal'],
    ['FROZEN EYELASH COFFEE', 'riverBlue', 'felt'],
    ['GOPHER & SONS DIGGING', 'felt', 'moss'],
    ['BLOCK HEATER RADIO', 'amber', 'ink'],
    ['LONG UNDERWEAR CO.', 'signal', 'felt'],
    ['GRANDPA’S SPARE MITTS', 'felt', 'riverBlue'],
    ['PUCK & PEROGY', 'turquoise', 'ink'],
    ['MAGPIE LOST AND FOUND', 'ink', 'amber'],
    ['THE SNOW BRUSH ACADEMY', 'felt', 'wine'],
    ['TWO SCARVES TRAVEL', 'oxblood', 'canvas'],
    ['WARM ENGINE BOOTS', 'felt', 'ember'],
  ],
  /** Centre, left and right wing, left and right defence, goal: first the Flames, then the Lightning. */
  NUMBERS = [22, 23, 12, 28, 21, 34, 4, 25, 26, 19, 13, 35],
  /** The side each of them shoots from: 1 his blade is on his left. */
  HANDS = [-1, 1, -1, 1, 1, 1, 1, -1, 1, 1, -1, 1],
  CAPTAINS = [12, 25],
  SITS = 77, //            whoever is in the penalty box
  ALL = [2, 2]; //         and it is the third period
const kit = (visitors) => (visitors ? KITS.lightning : KITS.flames);

// ---- the machine -----------------------------------------------------------------------------------
/** It faces +z and is measured like a thing in the street. The driver is somebody else (setup). */
function machine(k, on, ink) {
  const b = on('root'),
    red = { kind: 'lacquer', color: 'signal', ...b },
    white = { kind: 'lacquer', color: 'felt', ...b },
    dark = { kind: 'metal', color: 'iron', ...b },
    hide = { kind: 'leather', color: 'ink', ...b };
  k.box(0.25, 0.05, 0.56, { at: [0, 0.075, 0], ...dark });
  for (const x of [1, -1])
    for (const z of [0.18, -0.17]) {
      k.cyl(0.056, 0.056, 0.048, { at: [x * 0.124, 0.056, z], rot: [0, 0, PI / 2], seg: 20, bevel: 0.008, ...hide });
      if (k.d) k.cyl(0.026, 0.02, 0.054, { at: [x * 0.124, 0.056, z], rot: [0, 0, PI / 2], seg: 12, ...dark, color: 'amber' });
    }
  k.box(0.285, 0.115, 0.36, { at: [0, 0.155, -0.1], bevel: 0.016, ...white });
  k.box(0.289, 0.02, 0.364, { at: [0, 0.112, -0.1], bevel: 0.004, ...red });
  // the box in front, into which it eats the old snow
  k.box(0.275, 0.21, 0.19, { at: [0, 0.205, 0.175], rot: [0.16, 0, 0], bevel: 0.018, ...red });
  k.box(0.24, 0.02, 0.15, { at: [0, 0.31, 0.19], rot: [0.16, 0, 0], ...dark });
  k.ball(0.12, {
    at: [0, 0.308, 0.19],
    scale: [0.95, 0.36, 0.6],
    sub: 3,
    kind: 'snow',
    color: 'snow',
    lump: { amp: 0.012, freq: 22, seed: 4 },
    ...b,
  });
  k.box(0.11, 0.028, 0.09, { at: [0, 0.226, -0.185], ...hide, color: 'oxblood' });
  k.box(0.11, 0.09, 0.02, { at: [0, 0.274, -0.236], rot: [-0.12, 0, 0], ...hide, color: 'oxblood' });
  if (k.d) {
    k.tube([[0, 0.21, -0.02], [0, 0.295, -0.07]], 0.006, { straight: true, steps: 1, seg: 6, ...dark }); // prettier-ignore
    k.tube(Array.from({ length: 10 }, (_, i) => [sin((i / 10) * TAU) * 0.036, 0.297 + cos((i / 10) * TAU) * 0.018, -0.071 + cos((i / 10) * TAU) * 0.031]), 0.0045, { closed: true, steps: 20, seg: 6, ...hide }); // prettier-ignore
    for (const x of [1, -1]) k.box(0.046, 0.018, 0.014, { at: [x * 0.085, 0.165, 0.277], ...b, kind: 'neon', color: 'window' });
    k.cyl(0.011, 0.009, 0.02, { at: [0.115, 0.224, -0.255], seg: 9, ...b, kind: 'neon', color: 'amber' });
    for (const s of [1, -1]) k.quad(0.26, 0.05, { at: [s * 0.1435, 0.168, -0.1], rot: [0, (s * PI) / 2, 0], ...white, ink });
  }
  // what makes the ice, and the wet cloth behind it
  k.box(0.31, 0.034, 0.09, { at: [0, 0.03, -0.315], bevel: 0.006, ...dark });
  k.box(0.3, 0.007, 0.07, { at: [0, 0.006, -0.38], ...b, kind: 'cloth', color: 'riverBlue' });
}
/** Where it drives: in by the door, round and round in smaller rounds, and out again. [x, z, heading] every centimetre and a half. */
const WAY = (() => {
  const way = [
    [0, 1.98],
    [0.05, 1.78],
    [0.19, 1.6],
    [0.205, 1.4],
    [0.27, 1.16],
    [0.44, 0.96],
    [0.53, 0.72],
    [0.53, 0],
    [0.53, -0.82],
    [0.43, -1.02],
    [0.2, -1.06],
    [-0.2, -1.06],
    [-0.43, -1.02],
    [-0.53, -0.82], // prettier-ignore
    [-0.53, 0],
    [-0.53, 0.82],
    [-0.43, 1.02],
    [-0.15, 1.06],
    [0.18, 1.02],
    [0.35, 0.84],
    [0.36, 0],
    [0.36, -0.7],
    [0.25, -0.87],
    [0, -0.9],
    [-0.25, -0.87],
    [-0.36, -0.7],
    [-0.36, 0],
    [-0.36, 0.7],
    [-0.25, 0.87], // prettier-ignore
    [-0.02, 0.88],
    [0.15, 0.74],
    [0.185, 0.4],
    [0.185, -0.4],
    [0.12, -0.62],
    [0, -0.7],
    [-0.12, -0.62],
    [-0.185, -0.4],
    [-0.185, 0.4],
    [-0.13, 0.62],
    [-0.02, 0.66],
    [0.02, 0.45],
    [0.0, 0],
    [0.02, -0.4],
    [0.16, -0.6], // prettier-ignore
    [0.29, -0.4],
    [0.3, 0.2],
    [0.26, 0.8],
    [0.21, 1.15],
    [0.205, 1.4],
    [0.19, 1.6],
    [0.05, 1.78],
    [0, 1.98], // prettier-ignore
  ];
  const c = new CatmullRomCurve3(
      way.map(([x, z]) => new Vector3(x, 0, z)),
      false,
      'centripetal',
    ),
    long = c.getLength(),
    n = Math.round(long / 0.015),
    points = c.getSpacedPoints(n);
  return {
    long,
    at(s, out) {
      const u = max(0, min(0.99999, s / long)) * n,
        i = floor(u),
        q = u - i,
        a = points[i],
        b = points[i + 1];
      out.x = a.x + (b.x - a.x) * q;
      out.z = a.z + (b.z - a.z) * q;
      out.h = Math.atan2(b.x - a.x, b.z - a.z);
      return out;
    },
  };
})();

// ---- what stands round the ice ---------------------------------------------------------------------
const GROUND = { kind: 'concrete', color: mix('concreteDark', 'asphalt', 0.55), aux: 1, rough: 0.7 },
  RUBBER = { kind: 'leather', color: 'slate', rough: 0.85, snow: 0 };
function floorRound(k) {
  const inner = rim(0.028, [3, 6, 11][k.d]),
    out = inner.map((p) => {
      const a = Math.atan2(p.x, p.z);
      return { x: sin(a) * 1.72, z: cos(a) * 1.72 };
    });
  // the door: the floor runs through under it
  flat(k, inner, out, 0, GROUND);
  const door = [...Array(5)].map((_, i) => ({ x: DOOR[1] + ((DOOR[0] - DOOR[1]) * i) / 4, z: RINK.z + 0.028 })),
    lip = door.map((p) => ({ x: p.x, z: RINK.z }));
  flat(k, door, door.map((p) => ({ x: (p.x / hypot(p.x, p.z)) * 1.72, z: (p.z / hypot(p.x, p.z)) * 1.72 })), 0, GROUND); // prettier-ignore
  flat(k, lip, door, 0.0005, { kind: 'metal', color: 'steel' });
  // rubber mats where people walk on skates
  const strip = (x0, x1, z0, z1, o) =>
    k.box(abs(x1 - x0), 0.006, abs(z1 - z0), { at: [(x0 + x1) / 2, Y + 0.003, (z0 + z1) / 2], bevel: 0.002, ...RUBBER, ...o });
  strip(-0.68, -1.04, -0.72, 0.72);
  strip(0.68, 0.98, -0.4, 0.4);
  if (k.d)
    for (let i = 0; i < 40; i++) {
      // a broken yellow line, as on every floor on which something drives about
      const q = (i / 40) * TAU;
      if (abs(sin(q)) < 0.25 && cos(q) > 0) continue;
      k.box(0.14, 0.002, 0.014, {
        at: [sin(q) * 1.6, Y + 0.001, cos(q) * 1.6],
        rot: [0, q, 0],
        kind: 'lacquer',
        color: 'amber',
        bevel: 0,
        snow: 0,
      });
    }
}
/** The home bench and the visitors' one: whoever is not on the ice, and the coaches behind them. */
function benches(k) {
  for (const s of [-1, 1]) {
    const color = s < 0 ? 'signal' : BOLT_BLUE;
    slab(k, 0.075, 0.012, 0.6, { at: [-0.862, Y + 0.056, s * 0.37], kind: 'wood', color: 'board', snow: 0 });
    for (const z of [0.1, 0.37, 0.64])
      k.box(0.06, 0.05, 0.012, { at: [-0.862, Y + 0.025, s * z], kind: 'metal', color: 'steel', snow: 0, bevel: 0 });
    slab(k, 0.022, 0.13, 0.64, { at: [-1.03, Y + 0.065, s * 0.37], kind: 'lacquer', color, snow: 0 });
    slab(k, 0.03, 0.008, 0.65, { at: [-1.03, Y + 0.133, s * 0.37], kind: 'lacquer', color: 'felt', snow: 0 });
    for (let i = 0; i < 4; i++)
      spot(k, -0.866, s * (0.16 + i * 0.137), PI / 2, () =>
        soul(k, {
          ...still(player({ seed: 40 + i + s * 9, kit: kit(s > 0), hand: i % 2 ? 1 : -1 })),
          rank: 0.5,
          move: benched,
          t: i * 3.1,
          o: { h: 0.108, look: (i - 1.5) * -0.2 * s },
        }),
      );
    // the coach has seen it coming
    spot(k, -0.965, s * 0.3, PI / 2, () =>
      soul(k, {
        seed: s < 0 ? 71 : 78,
        as: 'plain',
        rank: 0.5,
        top: 'coat',
        topColor: 'ink',
        trim: 'felt',
        legColor: 'ink',
        hat: '',
        glasses: true,
        move: crossed,
        o: { point: s < 0 ? 0 : 1 },
      }),
    );
    if (!k.d) continue;
    // bottles, pucks and a towel on the boards
    for (let i = 0; i < 5; i++) {
      const z = s * (0.2 + i * 0.022);
      k.cyl(0.0062, 0.0062, 0.021, { at: [-0.654, Y + HIGH + 0.0105, z], seg: 9, kind: 'skin', color: i % 2 ? 'felt' : color, snow: 0 });
      if (k.d === 2) k.cyl(0.0035, 0.002, 0.007, { at: [-0.654, Y + HIGH + 0.024, z], seg: 7, kind: 'skin', color: 'ink', snow: 0 });
    }
    k.box(0.034, 0.05, 0.05, { at: [-0.654, Y + HIGH - 0.014, s * 0.52], bevel: 0.004, kind: 'wool', color: 'felt', snow: 0 });
    for (let i = 0; i < 4; i++)
      k.cyl(0.0125, 0.0125, 0.0075, {
        at: [-0.655, Y + HIGH + 0.004 + i * 0.0078, s * 0.6],
        seg: 12,
        kind: 'leather',
        color: 'ink',
        snow: 0,
      });
  }
}
/** Arms crossed, or one finger pointing at what should have been done. */
function crossed(b, t, o) {
  breathe(b, t, o.seed);
  leg(b, 'L', 0, 0, 0.08);
  leg(b, 'R', 0, 0, 0.08);
  arm(b, 'L', 0.05, 0.55, 1.5, -0.75);
  if (o.point) arm(b, 'R', 0.1, 1.35, 0.1, 0.1);
  else arm(b, 'R', 0.05, 0.62, 1.55, -0.75);
}
/** Where the clock is kept, between the two boxes for sinners. */
function timekeepers(k) {
  slab(k, 0.1, 0.016, 0.26, { at: [0.765, Y + 0.1, 0], kind: 'lacquer', color: 'signal', snow: 0 });
  slab(k, 0.016, 0.095, 0.25, { at: [0.722, Y + 0.048, 0], kind: 'lacquer', color: 'felt', snow: 0 });
  for (const s of [-1, 1]) {
    spot(k, 0.862, s * 0.066, -PI / 2, () =>
      soul(k, {
        seed: 90 + s,
        as: 'plain',
        rank: 0.5,
        top: 'vest',
        topColor: 'felt',
        band: 'ink',
        hat: s > 0 ? 'cap' : '',
        hatColor: 'signal',
        move: 'sit',
        t: s,
        o: { h: 0.11 },
      }),
    );
    k.cyl(0.022, 0.022, 0.008, { at: [0.865, Y + 0.056, s * 0.066], seg: 10, kind: 'leather', color: 'ink', snow: 0 });
    if (k.d) {
      k.box(0.004, 0.03, 0.042, {
        at: [0.752, Y + 0.123, s * 0.07],
        rot: [0, 0, -0.25],
        kind: 'skin',
        color: 'glass',
        glow: 0.22,
        bevel: 0.001,
        snow: 0,
      });
      k.box(0.026, 0.004, 0.042, { at: [0.77, Y + 0.11, s * 0.07], kind: 'metal', color: 'silver', bevel: 0.001, snow: 0 });
    }
    // the boxes: a bench, and walls of posts and rails
    slab(k, 0.065, 0.012, 0.17, { at: [0.868, Y + 0.056, s * 0.245], kind: 'wood', color: 'board', snow: 0 });
    k.box(0.05, 0.05, 0.012, { at: [0.868, Y + 0.025, s * 0.31], kind: 'metal', color: 'steel', bevel: 0, snow: 0 });
    k.box(0.05, 0.05, 0.012, { at: [0.868, Y + 0.025, s * 0.18], kind: 'metal', color: 'steel', bevel: 0, snow: 0 });
    for (const z of [0.14, 0.345]) {
      slab(k, 0.24, 0.085, 0.01, { at: [0.79, Y + 0.0425, s * z], kind: 'lacquer', color: 'felt', snow: 0 });
      if (k.d) {
        for (const x of [0.68, 0.79, 0.905])
          k.box(0.005, 0.1, 0.006, { at: [x, Y + 0.13, s * z], kind: 'metal', color: 'silver', bevel: 0, snow: 0 });
        k.box(0.236, 0.004, 0.006, { at: [0.79, Y + 0.18, s * z], kind: 'metal', color: 'silver', bevel: 0, snow: 0 });
      }
    }
  }
  // the button for the horn, large and red, as it ought to be
  if (k.d) {
    k.cyl(0.013, 0.013, 0.006, { at: [0.765, Y + 0.111, 0], seg: 12, kind: 'metal', color: 'iron', snow: 0 });
    k.ball(0.01, { at: [0.765, Y + 0.115, 0], sub: 2, scale: [1, 0.7, 1], kind: 'neon', color: 'neonRed', snow: 0 });
  }
}
function television(k, x, z, turn) {
  k.at([x, Y, z], [0, turn, 0], () => {
    slab(k, 0.24, 0.075, 0.26, { at: [0, 0.0375, 0], kind: 'plaster', color: 'ink', snow: 0 });
    k.box(0.242, 0.008, 0.262, { at: [0, 0.071, 0], kind: 'metal', color: 'steel', snow: 0, bevel: 0 });
    k.at([0, 0.075, 0.01], null, () => {
      const dark = { kind: 'metal', color: 'iron', snow: 0 };
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5;
        k.tube([[sin(a) * 0.04, 0, 0.05 + cos(a) * 0.04], [0, 0.115, 0.05]], 0.0036, { straight: true, steps: 1, seg: 6, caps: false, ...dark }); // prettier-ignore
      }
      k.box(0.032, 0.04, 0.085, { at: [0, 0.137, 0.045], bevel: 0.004, kind: 'plaster', color: 'slate', snow: 0 });
      k.cyl(0.018, 0.014, 0.05, { at: [0, 0.137, 0.108], rot: [-PI / 2, 0, 0], seg: 14, kind: 'plaster', color: 'ink', snow: 0 });
      if (k.d) {
        k.cyl(0.0145, 0.0145, 0.004, {
          at: [0, 0.137, 0.134],
          rot: [PI / 2, 0, 0],
          seg: 14,
          kind: 'skin',
          color: 'glass',
          rough: 0.1,
          snow: 0,
        });
        k.ball(0.004, { at: [0, 0.162, 0.07], sub: 1, kind: 'neon', color: 'neonRed', snow: 0 });
      }
      k.at(
        [0, 0, -0.05],
        null,
        () => soul(k, { seed: 104, as: 'crew', rank: 0.5, hat: 'cap', hatColor: 'ink', top: 'coat', topColor: 'ink', move: 'work' }),
        INSIDE,
      );
    });
  });
}
/** What the machine has scraped off, and what children make of it. */
function snowheap(k) {
  k.at([1.02, Y, 0.92], [0, 0.4, 0], () => {
    const snow = { kind: 'snow', color: mix('snow', 'sky', 0.3) },
      heap = (x, z, r, high, seed) =>
        k.sheet(
          (u, v) => {
            const a = -u * TAU,
              e = 1 + 0.16 * sin(a * 2 + seed) + 0.09 * sin(a * 5 + seed * 3) + 0.05 * sin(a * 9 + seed * 7),
              q = v * r * e;
            return [
              x + sin(a) * q,
              high * (1 - v) ** 1.25 * (1 + 0.16 * sin(a * 3 + seed + v * 7)) * (1 - 0.25 * (1 - v) ** 6) - 0.002,
              z + cos(a) * q,
            ];
          },
          30,
          9,
          { ...snow, wob: 0.004 },
        );
    heap(0, 0, 0.23, 0.125, 1);
    heap(0.14, 0.1, 0.15, 0.07, 4);
    heap(-0.02, -0.15, 0.13, 0.055, 7);
    if (k.d) for (let i = 0; i < 9; i++) k.ball(0.012 + 0.008 * ((i * 0.37) % 1), { at: [sin(i * 2.4) * (0.2 + 0.012 * i), 0.006, cos(i * 2.4) * (0.2 + 0.012 * i)], sub: 1, flat: true, ...snow }); // prettier-ignore
    k.at([-0.17, 0, -0.13], [0, -0.7, 0], () => {
      k.ball(0.036, { at: [0, 0.03, 0], sub: 3, ...snow });
      k.ball(0.026, { at: [0, 0.076, 0], sub: 3, ...snow });
      k.ball(0.019, { at: [0, 0.108, 0], sub: 3, ...snow });
      k.lathe([[0.021, 0.109], [0.0205, 0.119], [0.013, 0.128], [0, 0.131]], { seg: 14, kind: 'skin', color: 'signal', snow: 0 }); // prettier-ignore
      if (k.d) {
        k.cyl(0.004, 0.0006, 0.022, { at: [0, 0.107, 0.028], rot: [PI / 2, 0, 0], seg: 7, kind: 'skin', color: 'ember', snow: 0 });
        for (const s of [-1, 1]) k.ball(0.0026, { at: [s * 0.007, 0.113, 0.0165], sub: 1, kind: 'skin', color: 'ink', snow: 0 });
        k.tube([[0.03, 0, 0.03], [0.034, 0.08, 0.02], [0.036, 0.14, 0.015]], 0.0028, { steps: 2, seg: 6, kind: 'wood', color: 'board', snow: 0 }); // prettier-ignore
      }
    });
    k.at(
      [-0.29, 0, -0.06],
      [0, 1.9, 0],
      () => soul(k, { seed: 121, as: 'fan', hat: 'toque', scale: 0.66, rank: 1, move: 'cheer', t: 0.4, o: { k: 0 } }),
      INSIDE,
    );
    k.at(
      [-0.14, 0, -0.27],
      [0, 0.4, 0],
      () => soul(k, { seed: 133, as: 'winter', hat: 'toque', scale: 0.72, rank: 0.5, move: 'work', t: 1 }),
      INSIDE,
    );
    if (k.d) {
      k.tube([[0.1, 0.05, -0.16], [0.16, 0.2, -0.22]], 0.004, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'pineLight', snow: 0 }); // prettier-ignore
      k.box(0.05, 0.055, 0.004, { at: [0.088, 0.035, -0.148], rot: [-0.35, -0.6, 0.3], kind: 'metal', color: 'steel', snow: 0 });
    }
  });
}
/** Six years old, all of them, and in a minute it is their turn. */
function littleOnes(k) {
  for (let i = 0; i < 6; i++) {
    const a = 3.93 + i * 0.085,
      r = 1.29 + 0.03 * (i % 2);
    spot(k, sin(a) * r, cos(a) * r, a + PI + (i % 2 ? 0.2 : -0.25), () => {
      soul(k, {
        ...still(player({ seed: 150 + i, kit: kit(i % 2), hand: i % 3 ? 1 : -1, size: 1 })),
        scale: 0.62,
        rank: 0.5,
        move: skater,
        t: i * 0.3,
        o: { k: 0, look: 0.3, cheer: i === 3 ? 1 : 0 },
      });
    });
  }
  spot(k, sin(4.02) * 1.47, cos(4.02) * 1.47, 4.02 + PI, () =>
    soul(k, { seed: 162, as: 'plain', hat: 'cap', hatColor: 'signal', top: 'coat', topColor: 'signal', rank: 0.5, move: 'clap', t: 1.2 }),
  );
}
/** A cup of silver nearly as tall as the man who polishes it. */
function cup(k) {
  k.at([1.03, Y, -0.98], [0, -PI * 0.78, 0], () => {
    slab(k, 0.42, 0.005, 0.34, { at: [0, 0.0025, 0.02], kind: 'wool', color: 'crimson', snow: 0 });
    slab(k, 0.13, 0.1, 0.11, { at: [0, 0.05, 0], kind: 'cloth', color: 'ink', snow: 0 });
    k.at([0, 0.1, 0], null, () => {
      const silver = { kind: 'metal', color: 'silver', rough: 0.16, snow: 0, seg: 26 };
      k.lathe([[0, 0], [0.033, 0], [0.033, 0.022], [0.029, 0.024], [0.029, 0.045], [0.025, 0.047], [0.025, 0.066], [0.012, 0.076], [0.009, 0.084], [0.013, 0.09], [0.032, 0.105], [0.037, 0.122], [0.034, 0.122], [0.026, 0.108], [0, 0.1]], silver); // prettier-ignore
      if (k.d) for (const s of [-1, 1]) k.tube([[s * 0.034, 0.112, 0], [s * 0.052, 0.112, 0], [s * 0.05, 0.095, 0], [s * 0.024, 0.093, 0]], 0.0024, { steps: 8, ...silver, seg: 6 }); // prettier-ignore
    });
    k.at(
      [0.115, 0, -0.03],
      [0, -1.35, 0],
      () =>
        soul(k, {
          seed: 171,
          as: 'plain',
          rank: 0.5,
          hat: '',
          top: 'coat',
          topColor: 'ink',
          trim: 'felt',
          hands: 'felt',
          legColor: 'ink',
          move: 'work',
          t: 2,
        }),
      INSIDE,
    );
    if (!k.d) return;
    for (const s of [-1, 1]) {
      k.cyl(0.012, 0.014, 0.006, { at: [s * 0.17, 0.008, 0.16], seg: 12, kind: 'metal', color: 'brass', snow: 0 });
      k.cyl(0.0032, 0.0032, 0.1, { at: [s * 0.17, 0.06, 0.16], seg: 7, kind: 'metal', color: 'brass', snow: 0 });
      k.ball(0.007, { at: [s * 0.17, 0.114, 0.16], sub: 2, kind: 'metal', color: 'brass', snow: 0 });
    }
    k.tube([[-0.17, 0.104, 0.16], [0, 0.072, 0.165], [0.17, 0.104, 0.16]], 0.0045, { steps: 12, seg: 7, kind: 'wool', color: 'signal', snow: 0 }); // prettier-ignore
  });
}
/** Sticks for everybody, a bench for the skates, and the bags they all came with. */
function workshop(k) {
  const R = rng('hockey:sticks');
  k.at([-1.06, Y, -0.98], [0, 0.82, 0], () => {
    k.box(0.4, 0.012, 0.05, { at: [0, 0.13, 0], kind: 'wood', color: 'walnut', snow: 0 });
    k.box(0.4, 0.012, 0.06, { at: [0, 0.02, 0], kind: 'wood', color: 'walnut', snow: 0 });
    for (const s of [-1, 1]) k.box(0.014, 0.16, 0.05, { at: [s * 0.2, 0.08, 0], kind: 'wood', color: 'walnut', snow: 0 });
    for (let i = 0; i < (k.d ? 12 : 6); i++) {
      const x = -0.17 + (i / (k.d ? 11 : 5)) * 0.34,
        c = ['board', 'pineLight', 'signal', 'ink'][floor(R() * 4)],
        q = (R() - 0.5) * 0.08;
      k.box(0.0055, 0.2, 0.0065, { at: [x, 0.115, 0.012], rot: [0.12, 0, q], kind: 'wood', color: c, snow: 0 });
      if (k.d)
        k.box(0.006, 0.014, 0.034, { at: [x + q * 0.1, 0.218, 0.012 + 0.028], rot: [0.1, 0, q], kind: 'cloth', color: 'ink', snow: 0 });
    }
    // the grinder, and the man who knows every edge
    k.at([0.34, 0, 0.09], [0, -0.35, 0], () => {
      slab(k, 0.16, 0.01, 0.09, { at: [0, 0.1, 0], kind: 'wood', color: 'board', snow: 0 });
      for (const x of [-0.07, 0.07]) k.box(0.012, 0.096, 0.07, { at: [x, 0.048, 0], kind: 'wood', color: 'board', snow: 0, bevel: 0 });
      k.box(0.045, 0.03, 0.035, { at: [-0.02, 0.12, 0], kind: 'metal', color: 'pine', snow: 0 });
      k.cyl(0.021, 0.021, 0.01, { at: [0.022, 0.128, 0], rot: [0, 0, PI / 2], seg: 16, kind: 'stone', color: 'canvasDark', snow: 0 });
      k.at(
        [0, 0, -0.095],
        null,
        () =>
          soul(k, {
            seed: 181,
            as: 'plain',
            rank: 0.5,
            hat: 'cap',
            hatColor: 'ink',
            top: 'apron',
            topColor: 'leather',
            move: 'work',
            t: 0.4,
          }),
        INSIDE,
      );
    });
  });
  for (const [x, z, h, c] of [
    [-1.3, -0.42, 1.4, 'signal'],
    [-1.31, -0.2, 1.7, 'ink'],
    [-1.3, 0.34, 1.5, 'riverBlue'],
    [-1.28, 0.55, 1.2, 'ink'],
  ]) {
    // prettier-ignore
    k.at([x, Y, z], [0, h, 0], () => {
      k.box(0.19, 0.072, 0.085, { at: [0, 0.036, 0], bevel: 0.024, kind: 'cloth', color: c, snow: 0, wob: 0.003 });
      if (!k.d) return;
      k.tube([[-0.05, 0.05, 0.043], [-0.045, 0.095, 0.02], [0.045, 0.095, 0.02], [0.05, 0.05, 0.043]], 0.0035, { steps: 9, seg: 6, kind: 'cloth', color: 'ink', snow: 0 }); // prettier-ignore
      k.box(0.15, 0.003, 0.004, { at: [0, 0.0735, 0], kind: 'metal', color: 'brass', snow: 0 });
    });
  }
}
/** Behind each net: a lamp on a pole, and somebody with a finger on it. */
function judges(k) {
  for (const s of [1, -1]) {
    const z = s * 1.535,
      x = s > 0 ? -0.12 : 0.1;
    k.cyl(0.004, 0.004, 0.24, { at: [x, Y + 0.12, z - s * 0.05], seg: 7, kind: 'metal', color: 'steel', snow: 0 });
    k.cyl(0.017, 0.02, 0.01, { at: [x, Y + 0.243, z - s * 0.05], seg: 12, kind: 'metal', color: 'iron', snow: 0 });
    k.ball(0.0165, { at: [x, Y + 0.257, z - s * 0.05], sub: 2, scale: [1, 1.15, 1], kind: 'skin', color: 'oxblood', rough: 0.2, snow: 0 });
    spot(k, x + 0.1, z + s * 0.02, s > 0 ? PI : 0, () =>
      soul(k, { seed: 200 + s, as: 'plain', rank: 0.5, top: 'coat', topColor: 'signal', hat: 'cap', hatColor: 'ink', move: 'work' }),
    );
  }
}

const lamp = (s) => [s > 0 ? -0.12 : 0.1, Y + 0.258, s * 1.485];

export default {
  id: 'hockey',
  crowd: 0.85,
  shine: ['snow', 0.55],
  board: (live) => live?.board() ?? null,
  sound: [
    ['rink', 0.5],
    ['crowd.murmur', 0.45],
  ],
  lod: [2.5, 9],

  write({ ink }) {
    ADS.forEach(([text, ground, letters], i) =>
      ink.region(`ad${i}`, 336, 44, (c) => {
        c.fillStyle = css(ground);
        c.fillRect(0, 0, 336, 44);
        c.fillStyle = css(letters);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitText(c, text, 308, 33, SHOW);
        c.fillText(text, 168, 24);
      }),
    );
    // on the backs: white in black and yellow on the red ones, black in blue on the white ones
    const digits = (id, text, size, lines) =>
      ink.region(id, size, size, (c) => {
        c.lineJoin = 'round';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitText(c, text, size * 0.76, size * 0.86, READ, 700);
        for (const [tone, wide] of lines) {
          c.strokeStyle = c.fillStyle = css(tone);
          c.lineWidth = wide * size;
          if (wide) c.strokeText(text, size / 2, size * 0.54);
          else c.fillText(text, size / 2, size * 0.54);
        }
      });
    [...NUMBERS, SITS].forEach((n, i) => digits(`n${n}`, String(n), 72, i > 5 && n !== SITS ? [[BOLT_BLUE, 0.13], ['ink', 0]] : [['amber', 0.17], ['ink', 0.11], ['felt', 0]])); // prettier-ignore
    digits('captain0', 'C', 32, [['ink', 0.2], ['felt', 0]]); // prettier-ignore
    digits('captain1', 'C', 32, [['ink', 0]]);
    // and on the chests
    ink.region('crest0', 128, 128, (c) => {
      c.lineJoin = 'round';
      trace(c, FLAME, 68, 64, 50);
      for (const [tone, wide] of [
        ['amber', 14],
        ['felt', 8],
        ['ink', 0],
      ]) {
        // prettier-ignore
        c.strokeStyle = c.fillStyle = css(tone);
        c.lineWidth = wide;
        if (wide) c.stroke();
        else c.fill();
      }
    });
    ink.region('crest1', 128, 128, (c) => {
      c.lineJoin = 'round';
      for (const [tone, r] of [
        ['ink', 52],
        ['silver', 46],
      ]) {
        // prettier-ignore
        c.fillStyle = css(tone);
        c.beginPath();
        c.arc(64, 64, r, 0, TAU);
        c.fill();
      }
      trace(c, BOLT, 63, 64, 58);
      for (const [tone, wide] of [
        ['ink', 14],
        ['felt', 7],
        [BOLT_BLUE, 0],
      ]) {
        // prettier-ignore
        c.strokeStyle = c.fillStyle = css(tone);
        c.lineWidth = wide;
        if (wide) c.stroke();
        else c.fill();
      }
    });
    ink.region('machine', 208, 40, (c) => {
      c.fillStyle = css('signal');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'SLOW BUT SMOOTH', 200, 30, SHOW);
      c.fillText('SLOW BUT SMOOTH', 104, 22);
    });
  },

  static(k, { ink }) {
    crisp(k);
    const ad = (i) => (k.d ? ink.region(`ad${i}`) : undefined),
      ads = [];
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.444;
      ads.push({ x: RINK.x - 0.0015, z, turn: -PI / 2, w: 0.42, ink: ad(i), color: ADS[i][1] });
      ads.push({ x: -RINK.x + 0.0015, z: -z, turn: PI / 2, w: 0.42, ink: ad(i + 5), color: ADS[i + 5][1] });
    }
    ads.push({ x: 0, z: -RINK.z + 0.0015, turn: 0, w: 0.42, ink: ad(10), color: ADS[10][1] });
    ads.push({ x: -0.11, z: RINK.z - 0.0015, turn: PI, w: 0.4, ink: ad(3), color: ADS[3][1] });
    rink(k, { ads });
    floorRound(k);
    benches(k);
    timekeepers(k);
    television(k, 1.2, -0.42, -PI / 2);
    snowheap(k);
    littleOnes(k);
    cup(k);
    workshop(k);
    judges(k);
  },

  setup(ctx, h) {
    const random = rng('hockey:game'),
      wear = new Wear(random),
      spray = new Spray(ctx, h, { most: 150 }),
      hats = new Spray(ctx, h, {
        most: 36,
        shape: (k) => {
          k.lathe([[0.62, 0.02], [1, 0.12], [1.02, 0.15], [0.62, 0.06]], { seg: 18, kind: 'cloth', color: 'felt', snow: 0 }); // prettier-ignore
          k.lathe([[0.55, 0.03], [0.52, 0.4], [0.34, 0.62], [0, 0.56]], { seg: 14, kind: 'cloth', color: 'felt', snow: 0 }); // prettier-ignore
        },
      });

    // ---- who is there ------------------------------------------------------------------------------
    const people = NUMBERS.map((n, i) => {
      const team = i > 5 ? 1 : 0,
        o = { seed: 11 + i * 7, kit: kit(team), ink: ctx.ink.region(`n${n}`), crest: ctx.ink.region(`crest${team}`) };
      if (i % 6 === 5) return keeper(o);
      return player({
        ...o,
        letter: CAPTAINS.includes(n) ? ctx.ink.region(`captain${team}`) : null,
        hand: HANDS[i],
        shaft: ['board', 'rawhide', 'ink'][i % 3],
      });
    });
    const PUCK = 14,
      MACHINE = 15,
      DRIVER = 16,
      LEAF = 17,
      BULB = 19,
      SINNER = 21;
    const leaf = {
        thing(k, on) {
          const b = on('root'),
            w = (DOOR[1] - DOOR[0]) / 2 / INSIDE - 0.002,
            t = HIGH / INSIDE;
          k.box(w, t, 0.045, { at: [w / 2, t / 2, 0], kind: 'skin', color: 'felt', rough: 0.4, bevel: 0.004, ...b });
          k.box(w, 0.012, 0.049, { at: [w / 2, t - 0.005, 0], kind: 'skin', color: 'signal', bevel: 0.002, ...b });
          k.box(w, 0.024, 0.0465, { at: [w / 2, 0.013, 0], kind: 'skin', color: 'amber', bevel: 0.002, ...b });
        },
      },
      bulb = {
        thing(k, on) {
          k.ball(0.034, { sub: 2, scale: [1, 1.15, 1], kind: 'flame', color: 'neonRed', ...on('root') });
        },
      };
    const cast = h.folk(
      [
        ...people,
        official({ seed: 303 }),
        official({ seed: 311 }),
        {
          thing(k, on) {
            k.cyl(0.03, 0.03, 0.0155, { at: [0, 0.008, 0], seg: 18, bevel: 0.002, kind: 'leather', color: 'ink', ...on('root') });
          },
        },
        { thing: (k, on) => machine(k, on, ctx.ink.region('machine')) },
        { seed: 402, as: 'western', hat: 'cowboy', hatColor: 'felt', top: 'coat', topColor: 'ink', beard: 'moustache', size: 1 },
        leaf,
        { like: LEAF },
        bulb,
        { like: BULB },
        player({ seed: 77, kit: KITS.flames, ink: ctx.ink.region(`n${SITS}`), crest: ctx.ink.region('crest0'), hand: 1 }),
      ],
      { faces: 4 },
    );
    const mirror = new Mirror(h, cast),
      mark = crests();
    const pane = h.mesh('ice', (k) => clear(k), { detail: 2, material: iceMaterial(ctx, wear, mark) });
    pane.renderOrder = 3;

    // ---- the game ----------------------------------------------------------------------------------
    const red = [1, -1].map((s) =>
        h.spot({ at: lamp(s), to: [0, Y + 0.1, 0], color: 'neonRed', power: 0, angle: 0.5, soft: 0.6, reach: 1.6 }),
      ),
      eyes = h.spot({ at: [0.1, Y + 1.0, -0.5], to: [-0.03, Y, -GOAL], color: 'canvas', power: 0, angle: 0.3, soft: 0.7, reach: 2.4 }); // where everybody looks
    let glow = 0, //    seconds the red lamp still burns
      end = 1, //       at which end
      trick = 0, //     how often this visitor has asked for it
      hatsIn = 0,
      roar = 0, //      seconds they stay on their feet
      dyed = false, //  the whole bowl wears red
      later = false, // somebody has asked while the ice was not free
      last = 0, //      when somebody last looked in
      led = null, //    the camera, as we have left it
      up = 0, //        seconds until it leans back
      stare = 0,
      picture = 0, //   the last one we know of
      say = 0, //       seconds until the board remembers why everybody is so happy
      quiet = 0;
    const lines = () => [`FLAMES  ${game.score[0]}`, `LIGHTNING  ${game.score[1]}`, '3RD'],
      crowd = (k) => ctx.dome.crowd.cheer(k),
      tell = (words, seconds) => ctx.dome.board(words, seconds), // and then it goes back to lines()
      count = () => tell(['IT WAS IN', `FLAMES  ${game.score[0]}`, `LIGHTNING  ${game.score[1]}`], 40),
      net = [-0.04, Y + 0.05, -GOAL + 0.04];
    const game = new Shinny(
      random,
      {
        stop(i) {
          const p = game.p[i],
            l = hypot(p.vx, p.vz) || 1;
          spray.burst({ at: [p.x + (p.vx / l) * 0.03, Y + 0.004, p.z + (p.vz / l) * 0.03], n: ctx.calm ? 5 : 13, go: [(p.vx / l) * 0.55, 0.42, (p.vz / l) * 0.55], spread: 0.16, area: 0.022, color: 'snow', size: 0.0062, life: 0.5, fall: 2.4, drag: 1.2 }); // prettier-ignore
          wear.mark(p.x, p.z, 60);
          if (quiet <= 0) {
            quiet = 0.7;
            h.play('skate.stop', { at: [p.x, Y, p.z], gain: 0.35 });
          }
        },
        hit(x, z, how) {
          h.play(how === 'post' ? 'puck.post' : 'puck.hit', {
            at: [x, Y, z],
            gain: { boards: 0.45, post: 0.8, skate: 0.6, pad: 0.7 }[how] ?? 0.3,
          });
        },
        shot(i) {
          h.play('puck.hit', { at: [game.p[i].x, Y, game.p[i].z], gain: 0.8 });
        },
        tale(at) {
          if (at === 'rush') {
            tell(['GO', 'FLAMES', 'GO'], 6);
            crowd(0.6);
            h.play('crowd.cheer', { gain: 0.5 });
          } else if (at === 'skate') {
            // nobody breathes
            tell([' '], 9);
            h.dim(0.12, 0.35);
            h.play('breath', { at: net, gain: 0.8 });
          }
        },
        result(kind, team, i, asked) {
          if (kind !== 'goal') {
            // two all is two all: the goalies see to that
            if (kind !== 'wide') crowd(0.25);
            return;
          }
          glow = 9;
          end = team === 0 ? -1 : 1;
          roar = 11;
          dyed = true;
          h.dim(null, 0.25);
          ctx.dome.crowd.wear('red');
          ctx.dome.horn();
          count();
          h.play('crowd.cheer', { gain: 1 });
          if (asked) ctx.discover('red-light');
          if (++trick % 3 === 0) hatsIn = 5;
          up = 2.4;
        },
        drop() {
          if (!game.told) return;
          fresh();
          tell(['TELL IT', 'AGAIN'], 3);
        },
      },
      { goals: 0, score: ALL, hands: HANDS },
    );
    /** The clock goes back, and they play on. */
    function fresh() {
      game.told = false;
      game.score = [...ALL];
      glow = roar = 0;
      if (dyed) ctx.dome.crowd.wear(null);
      dyed = false;
    }
    /** Three by the same visitor: then the hats come down. */
    function hatTrick() {
      const z = end * 0.85;
      for (let i = 0; i < 26; i++) {
        const a = random() * TAU,
          r = 0.9 + 0.5 * random();
        hats.burst({ at: [sin(a) * r, Y + 0.75 + 0.3 * random(), z + cos(a) * r * 0.5], n: 1, go: [-sin(a) * r * 0.75, 0.35, -cos(a) * r * 0.4], spread: 0.2, color: ['felt', 'canvasDark', 'leather', 'signal'][i % 4], size: 0.036, life: 9, fall: 1.7, drag: 0.5, spin: 3, late: 1.4 }); // prettier-ignore
      }
      tell(['HAT TRICK', 'MIND YOUR HATS'], 7);
      say = 6.9;
    }
    /** Whoever has asked for it is taken to where one sees it: high enough to look over the goalie, at the white ice behind the line. */
    function lean() {
      const { rig } = ctx,
        at = h.world(net).toArray();
      // whoever has the stage has the camera too, the film for one
      if (!ctx.entered || ctx.ceremony.busy || rig.enabled === false || !(rig.distanceTo(at) > 1.6)) return;
      h.look(net, { dist: 1.1, az: DOME.h - 0.03, el: 0.87, seconds: ctx.calm ? undefined : 2.6 });
      led = rig.taken;
    }
    /** And then back, to where one sees the whole bowl and the board. Not if somebody has taken the camera meanwhile. */
    function lift() {
      if (led != null && ctx.rig.taken === led)
        h.look([0, 0.75, -0.3], { dist: 2.9, az: DOME.h - 0.05, el: 0.3, seconds: ctx.calm ? undefined : 3.2 });
      led = null;
    }

    // ---- the machine -------------------------------------------------------------------------------
    const drive = { s: -1, x: 0, z: 0, h: 0, open: 0, wave: 0, v: 0 };
    let next = 70; // seconds of play until it comes for the first time
    function rounds(dt) {
      if (game.phase === 'stop' && game.time > next && game.clock < 0.2 && drive.s < 0) game.pause();
      const working = game.phase === 'break';
      drive.open += ((working && (drive.s < 1.2 || drive.s > WAY.long - 1.2) ? 1 : 0) - drive.open) * min(1, dt * 3);
      if (working && game.empty && drive.s < 0) drive.s = 0;
      if (drive.s < 0) return;
      drive.wave = max(0, drive.wave - dt);
      const v = (drive.s < 0.8 || drive.s > WAY.long - 0.9 ? 0.26 : 0.43) * (later ? 3 : 1) * (ctx.calm ? 0.8 : 1);
      drive.v += (v - drive.v) * min(1, dt * 2.5);
      drive.s += dt * drive.v;
      WAY.at(drive.s, drive);
      if (abs(drive.z) < RINK.z) wear.wipe(drive.x - sin(drive.h) * 0.19, drive.z - cos(drive.h) * 0.19, drive.h);
      game.eye.x = drive.x;
      game.eye.z = drive.z;
      if (drive.s >= WAY.long) {
        parked();
        game.resume();
      }
    }
    function parked() {
      drive.s = -1;
      drive.v = 0;
      next = game.time + 170;
    }
    /** As if nothing had happened. */
    function forget() {
      hatsIn = up = say = 0;
      led = null;
      fresh();
    }
    /** Under a closed roof the picture stands still, but not the evening: the machine has done its work, and it is two all. */
    function meanwhile() {
      if (game.phase === 'break') {
        parked();
        wear.clean();
      }
      forget();
      game.again();
    }

    // ---- what one can touch ------------------------------------------------------------------------
    /** Not all of them have to be back from the bench for it: a goalie in his net is enough. */
    const ready = () => game.phase !== 'break' && hypot(game.p[11].x, game.p[11].z + GOAL) < 0.2;
    const ask = () => {
      if (game.phase === 'break') {
        later = true;
        if (drive.s >= 0) {
          drive.wave = 3;
          h.play('chime', { at: [drive.x, Y + 0.1, drive.z], gain: 0.5 });
          ctx.dome.board(['ONE MOMENT', 'WET ICE'], 4);
        } else {
          // it has not even come out yet, and can do that afterwards
          next = game.time + 60;
          game.resume();
        }
      } else if (game.tale || game.phase === 'goal') crowd(0.8);
      else if (!ready()) later = true;
      else {
        if (game.told) fresh();
        if (game.tell()) lean();
      }
      return true;
    };
    h.touch({
      id: 'dome-ice',
      name: 'The ice',
      meaning: 'Flames and Lightning, two all in the third. Touch the ice, and number 23 goes to the net.',
      at: [0, Y + 0.02, 0],
      r: 0.24,
      order: 43,
      focus: { dist: 3.3, el: 0.72 },
      act: ask,
    });
    h.touch({
      id: 'dome-sinner',
      name: 'The penalty box',
      meaning: 'Two minutes for laughing at the goalie’s mask. He says it was worth it.',
      at: [0.86, Y + 0.13, 0.245],
      r: 0.08,
      order: 44,
      focus: { dist: 1.2, el: 0.42, az: -1.9 },
      act() {
        sinner.up = 3;
        crowd(0.2);
      },
    });
    const wagon = h.touch({
      id: 'dome-machine',
      name: 'The ice machine',
      meaning: 'Slow but smooth. Nobody has ever looked away while it was working.',
      at: [0, Y + 0.12, 0],
      r: 0.16,
      order: 45,
      focus: { dist: 1.7, el: 0.5 },
      enabled: () => drive.s >= 0 && abs(drive.z) < RINK.z,
      // he lifts his hand and keeps his pace. Only for the game he hurries, see ask()
      act() {
        drive.wave = 3;
        h.play('chime', { at: [drive.x, Y + 0.1, drive.z], gain: 0.5 });
        ctx.dome.board(['SLOW', 'BUT SMOOTH'], 4);
      },
    });
    h.touch({
      id: 'dome-cup',
      name: 'The cup',
      meaning: 'Polished every morning. You may lift it once you have won it, and not a day sooner.',
      at: [1.03, Y + 0.17, -0.98],
      r: 0.09,
      order: 46,
      focus: { dist: 1.2, el: 0.36, az: -1.4 },
      act: () => h.play('spark', { at: [1.03, Y + 0.2, -0.98], gain: 0.5 }),
    });
    h.touch({
      id: 'dome-snowman',
      name: 'The spare goalie',
      meaning: 'Made of everything the machine has scraped off since breakfast. He has not let one in yet.',
      at: [0.86, Y + 0.08, 0.82],
      r: 0.08,
      order: 47,
      focus: { dist: 1.1, el: 0.38, az: -1.65 },
      act: () => spray.burst({ at: [0.86, Y + 0.13, 0.82], n: 14, go: [0, 0.4, 0], spread: 0.25, color: 'snow', size: 0.006, life: 0.8 }),
    });

    // ---- the pictures ------------------------------------------------------------------------------
    const sinner = { up: 0 },
      pose = Array.from({ length: 22 }, () => ({
        x: 0,
        y: Y,
        z: 0,
        h: 0,
        lean: 0,
        tip: 0,
        move: 'stand',
        t: 0,
        scale: SIZE,
        o: { seed: undefined },
      })),
      blade = { x: 0, z: 0 };
    for (const i of [MACHINE, DRIVER, LEAF, LEAF + 1, BULB, BULB + 1, SINNER]) pose[i].scale = 1;
    pose[PUCK].scale = 1;
    let marks = 0;

    function skaters(t) {
      const { puck } = game;
      for (let i = 0; i < 14; i++) {
        const p = game.p[i],
          q = pose[i],
          o = q.o;
        q.x = p.x;
        q.z = p.z;
        q.y = Y + (p.in < 1 ? 0.13 * sin(PI * min(1, p.in)) : 0);
        q.h = p.h;
        o.look = p.look;
        o.k = p.k;
        if (i > 11) {
          q.move = whistler;
          q.t = p.t;
          o.whistle += ((game.phase === 'stop' && game.clock < 1.6 && i === 12 ? 1 : 0) - (o.whistle ?? 0)) * 0.2;
          if (!(o.whistle >= 0)) o.whistle = 0;
          o.point =
            (o.point ?? 0) + ((game.phase === 'goal' && game.clock > 0.5 && game.clock < 5 && i === 12 ? 1 : 0) - (o.point ?? 0)) * 0.2;
          q.lean = max(-0.3, min(0.3, -p.turn * p.speed * 0.12));
        } else if (p.role === 5) {
          q.move = goalie;
          q.t = t;
          o.drop = p.drop;
          o.glove = p.glove;
          o.kick = p.kick;
          q.lean = max(-0.35, min(0.35, -(p.vx || 0) * 0.35 * cos(p.h)));
        } else {
          q.move = skater;
          q.t = p.t;
          const stop = max(0, p.stop) / 0.36,
            s = 1 / (SIZE * INSIDE);
          q.lean = max(-0.5, min(0.5, -p.turn * p.speed * 0.17)) * (1 - stop) - p.side * 0.42 * sin(PI * min(1, stop));
          o.stop = min(1, stop * 2);
          o.hand = p.hand;
          o.swing = p.swing;
          o.cheer = p.cheer;
          o.sad = p.sad ? min(1, game.clock) : 0;
          if (puck.who === i) {
            blade.x = puck.x;
            blade.z = puck.z;
          } else game.blade(p, blade);
          const dx = blade.x - p.x,
            dz = blade.z - p.z;
          o.x = (dx * cos(p.h) - dz * sin(p.h)) * s;
          o.z = (dx * sin(p.h) + dz * cos(p.h)) * s;
          o.y = p.in < 1 ? 0.03 : 0;
        }
        cast.put(i, q);
      }
      const q = pose[PUCK];
      q.x = puck.x;
      q.y = Y + puck.y + 0.0005;
      q.z = puck.z;
      q.h = t * 5;
      q.tip = puck.y > 0.012 ? 0.5 * sin(t * 17) : 0;
      if (game.phase === 'break') cast.hide(PUCK);
      else cast.put(PUCK, q);
    }
    function rest(t) {
      // the machine and its man
      if (drive.s >= 0) {
        const m = pose[MACHINE],
          d = pose[DRIVER];
        m.x = d.x = drive.x;
        m.z = d.z = drive.z;
        m.h = d.h = drive.h;
        m.y = Y + 0.0006 * sin(t * 31);
        d.x -= sin(drive.h) * 0.185 * INSIDE;
        d.z -= cos(drive.h) * 0.185 * INSIDE;
        d.y = Y + 0.13 * INSIDE;
        d.t = t;
        d.move = drive.wave > 0 ? 'sitwave' : steer;
        d.o.h = 0.11;
        cast.put(MACHINE, m);
        cast.put(DRIVER, d);
        h.follow(wagon, drive.x, Y + 0.12, drive.z);
      } else {
        cast.hide(MACHINE);
        cast.hide(DRIVER);
      }
      for (const s of [0, 1]) {
        const l = pose[LEAF + s];
        l.x = DOOR[s];
        l.z = RINK.z + 0.0135;
        l.h = s ? PI + drive.open * 1.75 : -drive.open * 1.75;
        cast.put(LEAF + s, l);
      }
      // two minutes are long
      const q = pose[SINNER];
      q.x = 0.866;
      q.z = 0.245;
      q.h = -PI / 2;
      q.t = t;
      q.move = sinner.up > 0 ? shrug : benched;
      q.o.h = 0.108;
      q.o.look = 0.3 * sin(t * 0.4);
      cast.put(SINNER, q);
    }
    function lights(t) {
      for (const j of [0, 1]) {
        const s = j ? -1 : 1,
          on = glow > 0 && s === end,
          a = ctx.calm ? 0 : t * 5.2,
          q = pose[BULB + j],
          at = lamp(s);
        if (on) {
          q.x = at[0];
          q.y = at[1] - 0.001;
          q.z = at[2];
          q.scale = 1 + 0.1 * sin(a * 2);
          cast.put(BULB + j, q);
          red[j].set({ power: 4.2 * min(1, glow), to: [at[0] + sin(a), Y + 0.12, at[2] - s * 0.6 + cos(a) * 0.4] });
        } else {
          cast.hide(BULB + j);
          red[j].off();
        }
      }
    }

    return {
      game,
      drive,
      tell: () => (ask(), !!game.tale),
      board: lines,
      update(dt, t) {
        if (t - last > 8 && (game.phase === 'break' || game.phase === 'goal' || game.told)) meanwhile();
        last = t;
        // a slow machine gets the same game, in longer strides
        const { frame } = ctx.engine;
        for (let n = Math.ceil(dt / 0.05), i = 0; i < n; i++) {
          game.step((dt / n) * (ctx.calm ? 0.75 : 1), frame !== picture);
          picture = frame;
        }
        rounds(dt);
        glow = max(0, glow - dt);
        quiet -= dt;
        sinner.up = max(0, sinner.up - dt);
        if (say > 0 && (say -= dt) <= 0 && game.told) count();
        if (dyed && ctx.dome.crowd.level >= 1) {
          // somebody else has filled the last seat, and dresses the bowl himself (the C of Red)
          ctx.dome.crowd.wear(null);
          dyed = false;
        }
        if (later && ready()) {
          later = false;
          ask();
        }
        if (hatsIn > 0 && (hatsIn -= dt) <= 0) hatTrick();
        if (up > 0 && (up -= dt) <= 0) lift();
        if (roar > 0) {
          // on their feet, all of them, and nobody sits down
          if (floor(roar / 1.3) !== floor((roar - dt) / 1.3)) crowd(1);
          roar -= dt;
        }
        const night = game.tale && game.tale.at !== 'rush' ? 1 : 0;
        if (night || stare > 0.004) {
          stare += (night - stare) * min(1, dt * 5);
          eyes.set({ power: 1.5 * stare });
        } else if (stare) {
          stare = 0;
          eyes.off();
        }
        skaters(t);
        rest(t);
        lights(t);
        if (t - marks > 0.09 || t < marks) {
          marks = t;
          if (game.phase !== 'break') for (let i = 0; i < 14; i++) if (game.p[i].speed > 0.08) wear.mark(game.p[i].x, game.p[i].z, 7);
          wear.done();
        }
        spray.update();
        hats.update();
        mirror.update();
      },
      tap([x, y, z]) {
        if (abs(x) > RINK.x + 0.03 || abs(z) > RINK.z + 0.03 || y > Y + 0.3) return false;
        return ask(x, z);
      },
      leave() {
        game.tale = null;
        later = false;
        forget();
      },
      dispose() {
        wear.texture.dispose();
        mark.dispose();
      },
    };
  },
};
/** Both hands on the wheel. */
function steer(b, t, o) {
  MOVES.sit(b, t, o);
  arm(b, 'L', 0.05, 0.95, 0.45, -0.2);
  arm(b, 'R', 0.05, 0.95 + 0.1 * sin(t), 0.45, -0.2);
}
/** Who, me? */
function shrug(b, t, o) {
  MOVES.sit(b, t, o);
  const u = 0.12 * sin(t * 5);
  arm(b, 'L', 0.55 + u, 0.5, 1.5, 0.9);
  arm(b, 'R', 0.55 + u, 0.5, 1.5, 0.9);
  b.head.rz = 0.2 * sin(t * 2.5);
}
