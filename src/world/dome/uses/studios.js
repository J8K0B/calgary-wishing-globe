// Everybody makes something, and all the doors are open. Five workshops and a film set lie round a stove like the slices of a pie, each floor painted in a colour of
// its own, and between the stove and the workshops runs a little street on which one walks round and looks.
//
// Floor plan, seen from the doors: in front the painter (one looks over her shoulder), then to the left the saddler and the forge, to the right the potter and the luthier.
// The whole far end belongs to the film.
import { TAU, clamp, rng } from '../../../core/random.js';
import { css } from '../../../core/palette.js';
import { READ, SHOW, fitText } from '../../../core/ink.js';
import { toWorld } from '../shape.js';
import { S, Y, bake, boards, mix, seat, slab } from './kitchen/craft.js';
import { bead, disc, flame, prism, stool, strew } from './kitchen/pantry.js';
import { bag, cane, headscarf, turban } from './kitchen/neighbours.js';
import { faced, guest, owned, put } from './kitchen/people.js';
import { Things } from './kitchen/things.js';
import { bow, cross, film, hammer, lean, looks, now, paint, point, pushes, smooth, stitch, throws, toast, weld } from './kitchen/moves.js';
import { Way, ring } from './kitchen/ways.js';
import { MOVES } from '../../people/moves.js';
import { Spray } from './lib/spray.js';

const { sin, cos, PI, abs, min, floor, hypot } = Math;
const IN = 0.56, // where the street ends and the workshops begin
  OUT = 1.565,
  MID = 1.06, // the middle of a workshop
  STAGE = 0.874, // half of what the film has taken, as an angle
  EACH = (TAU - 2 * STAGE) / 5;
const PAINTER = 0,
  SADDLER = -EACH,
  POTTER = EACH,
  FORGE = -2 * EACH,
  LUTHIER = 2 * EACH,
  FILM = PI;
const SHOPS = [
  { a: PAINTER, floor: 'felt', lamp: 'window' },
  { a: SADDLER, floor: mix('pineLight', 'canvas', 0.28), lamp: 'lantern' }, // leather wants something green to lie on
  { a: POTTER, floor: 'turquoise', lamp: 'lantern' },
  { a: FORGE, floor: 'slate', lamp: 'ember' },
  { a: LUTHIER, floor: 'amber', lamp: 'lantern' },
];
/** A point of a workshop as a point of the building. x, y, z in the scale of the street, +z toward the stove. */
const inside = (a, x, y, z, out = [0, 0, 0]) => {
  const s = sin(a),
    c = cos(a);
  out[0] = s * MID - S * (c * x + s * z);
  out[1] = Y + S * y;
  out[2] = c * MID + S * (s * x - c * z);
  return out;
};
const HORSE = { x: -0.24, z: -0.04, turn: -0.5 },
  SEAM = inside(FORGE, -0.148, 0.248, 0.012),
  CLAY = inside(POTTER, 0, 0.128, 0.13),
  ACTOR = inside(FILM, 0.02, 0, -0.16),
  CACTUS = inside(FILM, -0.62, 0, -0.12);

export default {
  id: 'studios',
  house: 0.42,
  crowd: 0.3,
  board: ['OPEN', 'STUDIOS'],
  rise: true,
  sound: [
    ['fire', 0.3, [0, Y, 0]],
    ['crowd.murmur', 0.14],
  ],
  lod: [3.6, 14],
  write(ctx) {
    ctx.ink.region('dome', 320, 216, dome);
    ctx.ink.region('saloon', 512, 96, (c, { w, h }) => {
      c.fillStyle = css('oxblood');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'SALOON', w * 0.9, h * 0.84, SHOW);
      c.fillText('SALOON', w / 2, h * 0.55);
    });
    ctx.ink.region('take', 128, 96, (c, { w, h }) => {
      c.fillStyle = css('ink');
      c.fillRect(0, 0, w, h);
      c.fillStyle = css('felt');
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.moveTo(i * 28, 0);
        c.lineTo(i * 28 + 14, 0);
        c.lineTo(i * 28 + 4, 22);
        c.lineTo(i * 28 - 10, 22);
        c.fill();
      }
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'TAKE 31', w * 0.86, 44, READ, 800);
      c.fillText('TAKE 31', w / 2, 60);
    });
    // what is pinned to the walls
    ctx.ink.region('sketch:boot', 96, 128, (c) => scribble(c, [[[30, 14], [32, 70], [20, 100], [28, 112], [78, 112], [80, 96], [56, 80], [58, 14], [30, 14]], [[24, 112], [24, 120], [38, 120]], [[36, 30], [44, 44], [52, 30]]])); // prettier-ignore
    ctx.ink.region('sketch:dome', 128, 96, (c) => scribble(c, [[[10, 26], [40, 40], [64, 44], [88, 40], [118, 26]], [[10, 26], [30, 74], [98, 74], [118, 26]], [[10, 34], [40, 49], [64, 53], [88, 49], [118, 34]], [[40, 50], [44, 74]], [[64, 53], [64, 74]], [[88, 50], [84, 74]]])); // prettier-ignore
    ctx.ink.region('sketch:pot', 96, 128, (c) => scribble(c, [[[34, 20], [40, 34], [22, 62], [34, 104], [62, 104], [74, 62], [56, 34], [62, 20], [34, 20]], [[26, 52], [70, 52]], [[24, 70], [72, 70]]])); // prettier-ignore
  },

  static(k, ctx) {
    boards(k, { r: IN + 0.02, w: 0.07, long: 0.5, color: mix('board', 'canvas', 0.3), dark: 'cedarwood', tones: 0.4 });
    for (const s of SHOPS) wedge(k, s.a, EACH / 2, s.floor);
    wedge(k, FILM, STAGE, 'sand', { kind: 'cloth', gs: 1 });
    for (const b of [0.5, 1.5, 2.5]) for (const s of [-1, 1]) wall(k, ctx, s * b * EACH, b * 2 + s);
    stove(k);
    seat(k, PAINTER, MID, 0, () => painter(k, ctx));
    seat(k, SADDLER, MID, 0, () => saddler(k));
    seat(k, POTTER, MID, 0, () => potter(k));
    seat(k, FORGE, MID, 0, () => forge(k));
    seat(k, LUTHIER, MID, 0, () => luthier(k));
    seat(k, FILM, MID, 0, () => set(k, ctx));
    onlookers(k);
    const lamps = SHOPS.map((s) => ({ at: inside(s.a, 0, 0.62, 0.05), color: s.lamp, power: s.a === FORGE ? 0.35 : 0.85, radius: 0.72 }));
    lamps.push(
      { at: [0, Y + 0.17, 0.1], color: 'ember', power: 0.5, radius: 0.5 },
      { at: [0, Y + 0.5, 0], color: 'lantern', power: 0.5, radius: 0.75 },
    );
    lamps.push(
      { at: inside(FORGE, 0.42, 0.24, -0.4), color: 'ember', power: 0.9, radius: 0.5 },
      { at: inside(POTTER, 0.5, 0.2, -0.3), color: 'ember', power: 0.35, radius: 0.35 },
    );
    bake(k, { house: 0.55, ao: 0.6, lamps });
  },

  setup(ctx, h) {
    const people = [
      {
        seed: 905,
        as: 'plain',
        top: 'shirt',
        topColor: 'canvas',
        legColor: 'denim',
        hat: '',
        locks: 'bun',
        skin: 0xd4a07a,
        scarf: 'signal',
        carry: { foreR: brush, foreL: palette },
      },
      {
        seed: 911,
        as: 'western',
        top: 'apron',
        topColor: 'leather',
        legColor: 'denim',
        hat: '',
        hair: 0xe4e0d8,
        beard: 'full',
        glasses: true,
        carry: { foreR: needle },
      },
      { seed: 919, as: 'plain', top: 'apron', topColor: 'canvasDark', legColor: 'ink', hat: '', locks: 'braids', skin: 0x74472e },
      {
        seed: 929,
        as: 'plain',
        top: 'apron',
        topColor: 'leatherDark',
        legColor: 'ink',
        hat: '',
        locks: 'bald',
        carry: { foreR: torch, head: visor },
      }, // steady as a rock
      {
        seed: 937,
        as: 'plain',
        top: 'apron',
        topColor: 'leatherDark',
        legColor: 'denim',
        hat: '',
        locks: 'curls',
        skin: 0x55331f,
        carry: { foreR: mallet, foreL: hot },
      },
      {
        seed: 941,
        as: 'plain',
        top: 'vest',
        topColor: 'felt',
        band: 'pine',
        legColor: 'ink',
        hat: '',
        glasses: true,
        locks: 'short',
        carry: { foreR: plane },
      },
      // the film
      {
        seed: 947,
        as: 'western',
        top: 'vest',
        topColor: 'canvas',
        band: 'oxblood',
        hat: 'cowboy',
        hatColor: 'felt',
        legColor: 'denim',
        scarf: 'signal',
      },
      { seed: 953, as: 'winter', top: 'coat', topColor: 'ink', hat: 'cap', hatColor: 'ink', legColor: 'ink', scarf: '' },
      { seed: 967, as: 'plain', top: 'shirt', topColor: 'slate', hat: 'cap', hatColor: 'signal', legColor: 'denim' },
      {
        seed: 971,
        as: 'winter',
        top: 'parka',
        topColor: 'riverBlue',
        hat: 'cap',
        hatColor: 'amber',
        legColor: 'ink',
        carry: { foreR: horn },
      },
      // on the street
      { seed: 977, as: 'winter', carry: bag('canvas') },
      { seed: 983, as: 'plain', top: 'coat', topColor: 'wine', locks: 'bald', beard: '', hat: '', carry: headscarf('amber') },
      { seed: 991, as: 'fan' },
      { seed: 997, as: 'winter', hat: '', hair: 0xe4e0d8, carry: cane },
      { seed: 1009, as: 'plain', top: 'coat', topColor: 'pineLight', locks: 'bald', beard: 'full', hat: '', carry: turban('ember') },
    ];
    const cast = h.folk(people.map(faced), { near: 5.2, faces: 1 }), // the sparks are a draw call too, and five are enough
      own = owned(people),
      things = new Things(ctx, h, 'studios', [clay, dolly, cactus, slate(ctx)]),
      sparks = new Spray(ctx, h, { most: 90, shape: 'spark' });
    const arc = h.spot({ at: [SEAM[0], SEAM[1] + 0.03, SEAM[2]], color: 'ice', power: 0.8, reach: 0.26 });
    const hearth = h.spot({ at: inside(FORGE, 0.42, 0.3, -0.36), color: 'ember', power: 0.8, reach: 0.42 }),
      warm = h.spot({ at: [0, Y + 0.24, 0.16], color: 'ember', power: 0.55, reach: 0.4 });
    h.spot({
      at: inside(FILM, 0.75, 1.05, 0.35),
      to: inside(FILM, 0, 0.3, -0.35),
      color: 'window',
      power: 2.6,
      angle: 0.62,
      soft: 0.6,
      reach: 1.3,
    });
    h.spot({
      at: inside(PAINTER, 0.1, 1.5, -0.7),
      to: inside(PAINTER, 0, 0.25, 0.25),
      color: 'window',
      power: 1.3,
      angle: 0.5,
      soft: 0.7,
      reach: 1.2,
    });
    h.spot({ at: [0, Y + 1.0, 0], color: 'lantern', power: 0.7, reach: 1.1 });
    ctx.vapour.plume({ at: toWorld([-0.03, Y + 0.65, 0]), rise: 0.12, size: 0.04, rate: 0.7, color: 'felt', opacity: 0.16, spread: 0.02 });
    let time = 0,
      action = -99,
      looked = -99,
      fallen = -99,
      next = 1.5;
    h.touch({
      id: 'the-painting',
      name: 'The painting',
      meaning: 'The Dome in oil. The roof is harder than it looks.',
      at: inside(PAINTER, 0, 0.32, 0.27),
      r: 0.14,
      order: 60,
      focus: { aim: toWorld([0.05, Y + 0.24, 1.15]), dist: 1.4, az: 0.31, el: 0.38 }, // with her in it
      act() {
        looked = time;
        h.play('pen', { at: [0, 0, MID], gain: 0.4, rate: 0.8, caption: 'a brush on canvas' });
      },
    });
    h.touch({
      id: 'the-film',
      name: 'The film',
      meaning: 'He has been ready since six this morning.',
      at: inside(FILM, 0.02, 0.24, -0.16),
      r: 0.13,
      order: 61,
      focus: { dist: 1.35, az: 0.3, el: 0.36 }, // past the stove
      act() {
        if (time - action < 7) return;
        action = time;
        h.play('puck.hit', { at: ACTOR, gain: 0.35, rate: 1.6, caption: 'the slate claps' }); // two pieces of wood
      },
    });
    h.touch({
      id: 'the-cactus',
      name: 'A cactus',
      meaning: 'Cardboard. The story is set in Arizona, the mountains behind it are ours.',
      at: [CACTUS[0], Y + 0.14, CACTUS[2]],
      r: 0.1,
      order: 62,
      focus: { dist: 1.2, az: 0.2, el: 0.24 },
      act() {
        if (time - fallen < 6) return;
        fallen = time;
        h.play('paper', { at: CACTUS, gain: 0.7, delay: 0.35, caption: 'a cardboard cactus falls over' });
      },
    });
    const p = [0, 0, 0],
      /** Somebody in his own workshop. */
      busy = (i, a, x, z, turn, move, t) => {
        inside(a, x, 0, z, p);
        put(cast, i, p[0], p[2], a + PI + turn, move, t, own[i]);
      };
    own[2].h = 0.09;
    own[7].k = 0;
    return {
      update(dt, t) {
        time = t;
        // asked about it, she steps back and has a look herself
        const q = t - looked,
          away = q < 6 ? smooth(q * 0.9) * smooth((6 - q) * 0.9) : 0;
        own[0].away = away;
        busy(0, PAINTER, 0.2 + 0.03 * away, -0.17 * away, -0.55 + 0.25 * away, steps, t);
        busy(1, SADDLER, -0.17, 0.02, 1.35, stitch, t);
        busy(2, POTTER, 0, 0.0, 0, throws, t);
        busy(3, FORGE, 0.035, -0.01, -1.3, weld, t);
        busy(4, FORGE, 0.31, 0.008, 0.6, hammer, t);
        busy(5, LUTHIER, 0.02, -0.24, 0, planes, t);
        // the film: he waits, and when somebody calls he does what he has come for
        const on = t - action;
        own[6].on = on;
        busy(6, FILM, 0.02, -0.16, 0, acts, t);
        const roll = 0.07 + 0.28 * sin(t * 0.067) + 0.08 * sin(t * 0.171 + 1),
          speed = 0.36 * 0.067 * cos(t * 0.067) + 0.1 * 0.171 * cos(t * 0.171 + 1);
        busy(7, FILM, roll, 0.47, PI, film, t);
        own[8].k = clamp(abs(speed) * 30);
        busy(8, FILM, roll + 0.25, 0.43, -PI / 2, pushes, roll * 5);
        own[9].w = smooth(on * 5) * smooth((1.6 - on) * 4);
        busy(9, FILM, -0.46, 0.52, PI - 0.6, calls, t);
        inside(FILM, roll, 0, 0.33, p);
        things.put(1, p[0], Y, p[2], 0, 0.06 * sin(t * 0.21), 0);
        // the cactus
        const f = t - fallen,
          flat = f < 0.45 ? (f / 0.45) ** 2 : f < 3.2 ? 1 : 1 - clamp((f - 3.2) / 1.1);
        things.put(2, CACTUS[0], Y, CACTUS[2], -1.5 * flat * (f > 3.2 ? flat : 1), 0.25, 0.012 * sin(t * 0.9));
        inside(FILM, 0.3, 0.3, 0.1, p);
        things.put(3, p[0], on < 1.4 ? p[1] : -9, p[2], 0, 0, 0, clamp(on * 6) * clamp((1.4 - on) * 5));
        // what grows on the wheel gets taller, wider, and begins again
        const g = (t / 41) % 1,
          tall = 0.6 + 0.75 * sin(min(1, g * 1.12) * PI * 0.5);
        things.put(
          0,
          CLAY[0],
          CLAY[1],
          CLAY[2],
          0.02 * sin(t * 5.2),
          t * 5.2,
          0,
          g < 0.02 ? 0.5 + g * 5 : g > 0.985 ? (1 - g) * 66 * tall : tall,
        );
        // on the street
        for (let i = 0; i < 5; i++) {
          const [way, after, gait, stride] = STROLL[i],
            p = way.at(t + after * way.long, 0, stride),
            o = own[10 + i];
          o.k = p.k;
          o.u = p.stands;
          put(cast, 10 + i, p.x, p.z, p.h, gait, p.step, o);
        }
        // it burns for a while, and then he looks at it. The light breathes, it never flickers
        const burns = clamp(sin(t * 0.41) * 3 + 1.7);
        arc.set({ power: burns * (0.95 + 0.2 * sin(t * 3.1) * sin(t * 1.9)) });
        hearth.set({ power: 0.75 + 0.12 * sin(t * 1.9) * sin(t * 1.3) });
        warm.set({ power: 0.5 + 0.08 * sin(t * 1.7) * sin(t * 1.1) });
        if (burns > 0.5 && t > next && !ctx.calm) {
          next = t + 0.16 + Math.random() * 0.22;
          sparks.burst({
            at: SEAM,
            n: 3,
            go: [0.05, 0.22, 0.05],
            spread: 0.32,
            color: 'amber',
            size: 0.0042,
            life: 0.75,
            fall: 1.5,
            drag: 0.3,
          });
        }
        sparks.update();
        things.update();
      },
      dispose: () => things.dispose(),
    };
  },
};
// Two rings round the stove, one for each direction. On the outer one people stop before every workshop, on the inner one they also stop to warm their hands
const OUTSIDE = new Way(ring(0.468, [[PAINTER, 4.6, 1], [POTTER, 5, 1], [LUTHIER, 4.2, 1], [FILM, 5.6, 1], [FORGE + TAU, 4.6, 1], [SADDLER + TAU, 4.4, 1]]), { pace: 0.1 }), // prettier-ignore
  INSIDE = new Way(ring(0.372, [[0.45, 6, -1], [1.75, 5, 1], [2.75, 6.4, -1], [4.0, 5, 1], [5.45, 6, -1]], -1), { pace: 0.08 }), // prettier-ignore
  strolls = (b, t, o) => {
    MOVES.walk(b, t, o);
    looks(b, o.u);
  },
  STROLL = [[OUTSIDE, 0, strolls, 1], [INSIDE, 0, strolls, 1], [OUTSIDE, 0.31, strolls, 1], [INSIDE, 0.46, strolls, 1], [OUTSIDE, 0.64, strolls, 1]]; // prettier-ignore

// ---- moves that only this lot needs ---------------------------------------------------------------------------------------
/** She paints. Then she takes two steps back, looks, and comes again. */
const PACE = { k: 0 };
function steps(b, t, o) {
  PACE.k = 4 * o.away * (1 - o.away);
  cross(b, t, paint, MOVES.walk, smooth(o.away * 4), o, PACE, -0.5 * o.away);
}
const acts = (b, t, o) => cross(b, t, waits, hats, smooth(o.on * 4) * smooth((5 - o.on) * 3), o, o, o.on);
const calls = (b, t, o) => cross(b, t, MOVES.stand, MOVES.cheer, o.w, o);
/** Hands on his hips, his weight on one leg, a look at the sky, a look at his boots. */
function waits(b, t = 0) {
  b.hips.x = 0.006;
  b.hips.rz = -0.05;
  b.legR.rz = -0.14;
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) { b[`arm${L}`].rz = s * 0.72; b[`arm${L}`].rx = 0.28; b[`fore${L}`].rz = -s * 1.05; b[`fore${L}`].rx = -0.35; } // prettier-ignore
  const up = now(t, 17, 5, 2),
    down = now(t, 13, 3, 6);
  b.head.rx = -0.35 * up + 0.4 * down;
  b.head.ry = 0.5 * sin(t * 0.19) * (1 - up);
  b.shinR.rx = 0.12 * down * (1 + sin(t * 5));
}
/** The great moment: he touches the brim of his hat and bows. */
function hats(b, t = 0) {
  const k = smooth(t * 1.4) * smooth((5 - t) * 1.2),
    low = smooth((t - 1.4) * 1.3) * smooth((4 - t) * 1.2);
  bow(b, t, { k: 0.45 * low });
  b.armR.rz = -0.55 * k;
  b.armR.rx = -1.75 * k + 0.35 * low;
  b.foreR.rx = -1.35 * k;
  b.armL.rx = -0.35 * low;
  b.foreL.rx = -1.2 * low;
}
/** Long strokes over a board. */
function planes(b, t = 0) {
  const k = sin(t * 1.9) * (0.35 + 0.65 * clamp(sin(t * 0.37) * 2 + 1));
  b.armR.rx = -0.85 - 0.3 * k;
  b.armL.rx = -0.8 - 0.3 * k;
  b.armR.rz = -0.12;
  b.armL.rz = 0.12;
  b.foreR.rx = -0.62 + 0.25 * k;
  b.foreL.rx = -0.62 + 0.25 * k;
  b.chest.rx = 0.26 + 0.08 * k;
  b.head.rx = 0.26;
  b.legL.rx = -0.18;
  b.shinL.rx = 0.2;
}

// ---- what is drawn ---------------------------------------------------------------------------------------------------------------
/** What she paints. She has not finished the river. */
function dome(c, { w, h }) {
  const R = rng('oil');
  const sky = c.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, css('riverBlue'));
  sky.addColorStop(0.55, css('ember'));
  sky.addColorStop(1, css('amber'));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  c.fillStyle = css(mix('denim', 'ice', 0.45));
  c.beginPath();
  c.moveTo(0, h * 0.6);
  for (let i = 0; i <= 12; i++) c.lineTo((i / 12) * w, h * (0.45 + 0.1 * R() - (i % 3 === 1 ? 0.09 : 0)));
  c.lineTo(w, h * 0.62);
  c.lineTo(0, h * 0.62);
  c.fill();
  c.fillStyle = css('snow');
  c.fillRect(0, h * 0.6, w, h * 0.4);
  c.fillStyle = css(mix('riverBlue', 'denim', 0.4));
  c.fillRect(0, h * 0.78, w, h * 0.22);
  // the saddle: high to the left and to the right, low over the doors
  const x0 = w * 0.13, x1 = w * 0.87, hi = h * 0.31, lo = h * 0.45, foot = h * 0.72; // prettier-ignore
  const under = (d) => { c.moveTo(x0, hi + d); c.quadraticCurveTo(w / 2, lo * 2 - hi + d, x1, hi + d); }; // prettier-ignore
  c.fillStyle = css('concrete');
  c.beginPath();
  under(0);
  c.lineTo(w * 0.76, foot);
  c.quadraticCurveTo(w / 2, foot + 8, w * 0.24, foot);
  c.fill();
  c.strokeStyle = css('concreteDark');
  c.lineWidth = 2.5;
  for (let i = 1; i < 14; i++) {
    const u = i / 14,
      top = hi + (lo - hi) * 4 * u * (1 - u);
    c.beginPath();
    c.moveTo(x0 + (x1 - x0) * u, top);
    c.lineTo(w * (0.24 + 0.52 * u), foot + 5 * sin(u * PI));
    c.stroke();
  }
  c.strokeStyle = css('signal');
  c.lineWidth = 11;
  c.beginPath();
  under(6);
  c.stroke();
  c.strokeStyle = css('felt');
  c.lineWidth = 5;
  c.beginPath();
  under(-3);
  c.stroke();
  c.fillStyle = css('window');
  for (let i = 0; i < 7; i++) c.fillRect(w * (0.41 + i * 0.027), h * 0.64, 5, 12);
  // every stroke of the brush
  for (let i = 0; i < 260; i++) {
    const x = R() * w,
      y = R() * h,
      water = y > h * 0.78;
    if (!water && y > h * 0.3 && y < h * 0.74 && x > x0 && x < x1) continue;
    c.globalAlpha = 0.22 + 0.25 * R();
    c.fillStyle = css(
      water
        ? ['ember', 'amber', 'ice', 'night'][floor(R() * 4)]
        : y < h * 0.45
          ? ['wine', 'amber', 'denim', 'ember'][floor(R() * 4)]
          : ['ice', 'felt', 'denim'][floor(R() * 3)],
    );
    c.fillRect(x, y, 14 + 26 * R(), 3 + 3 * R());
  }
  c.globalAlpha = 1;
  c.fillStyle = css('canvas');
  c.beginPath(); // here the canvas is still bare
  c.moveTo(w, h * 0.82);
  c.lineTo(w * 0.78, h);
  c.lineTo(w, h);
  c.fill();
}
function scribble(c, lines) {
  c.strokeStyle = css('inkSoft');
  c.lineWidth = 3;
  c.lineJoin = 'round';
  for (const line of lines) {
    c.beginPath();
    line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
}

// ---- floors, walls, the stove -------------------------------------------------------------------------------------------------------
function wedge(k, a, half, color, o = {}) {
  const n = [5, 10, 18][k.d] * (half > EACH / 2 + 0.01 ? 2 : 1);
  k.sheet((u, v) => { const q = a + (0.5 - u) * 2 * half, r = IN + (OUT - IN) * v; return [sin(q) * r, Y + 0.0035, cos(q) * r]; }, n, [1, 1, 8][k.d], { exact: true, kind: 'lacquer', rough: 0.5, color, snow: 0, ...o }); // prettier-ignore
  if (k.d) k.sheet((u, v) => { const q = a + (0.5 - u) * 2 * half; return [sin(q) * (IN - 0.004 + 0.006 * v), Y + 0.0035 * v, cos(q) * (IN - 0.004 + 0.006 * v)]; }, n, 1, { exact: true, kind: 'wood', color: mix(color, 'ink', 0.4), snow: 0 }); // prettier-ignore
}
/** Boards on end, low near the street and higher outside, with whatever the two neighbours have pinned to them. */
function wall(k, ctx, b, i) {
  const R = rng(`studio wall ${i.toFixed(2)}`),
    n = [2, 5, 11][k.d],
    r0 = IN + 0.06,
    r1 = OUT - 0.02,
    high = (u) => 0.1 + 0.135 * u;
  k.at([0, Y, 0], [0, b, 0], () => {
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n,
        y = high(u) + 0.008 * R() * (k.d === 2),
        w = (r1 - r0) / n;
      k.box(0.011, y, w - (k.d === 2 ? 0.0025 : 0), {
        at: [0, y / 2, r0 + (r1 - r0) * u],
        kind: 'wood',
        color: mix('cedarwood', 'walnut', 0.5 * R()),
        bevel: k.d === 2 ? 0.0012 : 0,
        snow: 0,
      });
    }
    if (!k.d) return;
    for (const s of [-1, 1]) {
      const names = ['sketch:boot', 'sketch:dome', 'sketch:pot'],
        P = rng(`pinned ${i.toFixed(2)} ${s}`);
      for (let j = 0; j < 4; j++) {
        const u = 0.34 + 0.17 * j,
          id = names[(j + (s > 0 ? 1 : 0) + floor(i)) % 3],
          wide = id === 'sketch:dome',
          y = high(u) - 0.05 - 0.02 * P();
        k.at([s * 0.0066, y, r0 + (r1 - r0) * u], [0, (s * PI) / 2, 0.12 * (P() - 0.5)], () => k.quad(wide ? 0.075 : 0.05, wide ? 0.056 : 0.067, { ink: ctx.ink.region(id), kind: 'paper', color: ['paper', 'canvas', 'paper', mix('ice', 'paper', 0.5)][j], snow: 0 })); // prettier-ignore
      }
    }
  });
}
function stove(k) {
  const iron = { kind: 'metal', color: 'iron', rough: 0.55, snow: 0 };
  k.at([0, Y, 0], null, () => {
    k.lathe([[0.072, 0.03], [0.076, 0.05], [0.094, 0.11], [0.09, 0.16], [0.064, 0.2], [0.074, 0.212], [0.07, 0.22], [0, 0.224]], { seg: k.d ? 20 : 24, ...iron }); // prettier-ignore
    k.cyl(0.0155, 0.0155, 0.4, { at: [-0.03, 0.42, 0], seg: k.d ? 10 : 14, open: true, ...iron }); // no higher, or it would stand in front of the film
    k.lathe([[0.034, 0.615], [0, 0.642]], { at: [-0.03, 0, 0], seg: 11, two: true, ...iron }); // prettier-ignore
    if (!k.d) return;
    for (let i = 0; i < 3; i++)
      k.box(0.014, 0.034, 0.014, { at: [sin((i / 3) * TAU) * 0.06, 0.017, cos((i / 3) * TAU) * 0.06], ...iron, bevel: 0 });
    // its mouth, and behind it what everybody has come for
    for (const a of [0, TAU / 3, (2 * TAU) / 3]) k.at([sin(a) * 0.0905, 0.112, cos(a) * 0.0905], [0.03, a, 0], () => { k.box(0.062, 0.05, 0.01, { ...iron, color: 'ink' }); for (let j = 0; j < 4; j++) k.box(0.0085, 0.032, 0.004, { at: [-0.0195 + j * 0.013, 0, 0.0052], kind: 'flame', color: 'ember', bevel: 0, snow: 0 }); }); // prettier-ignore
    k.at([0.034, 0.222, 0.02], null, () => { k.lathe([[0.024, 0], [0.026, 0.004], [0.017, 0.04], [0.015, 0.046], [0, 0.05]], { seg: 14, kind: 'lacquer', color: 'riverBlue', snow: 0 }); k.tube([[0.018, 0.022, 0], [0.034, 0.034, 0], [0.036, 0.042, 0]], 0.0034, { steps: 4, seg: 5, kind: 'lacquer', color: 'riverBlue', snow: 0 }); k.tube([[-0.017, 0.038, 0], [-0.034, 0.036, 0], [-0.032, 0.012, 0], [-0.023, 0.01, 0]], 0.0028, { steps: 7, seg: 5, kind: 'lacquer', color: 'riverBlue', snow: 0 }); }); // prettier-ignore
    // a bench all round, with gaps to come in
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.55;
      k.sheet((u, v) => { const q = a + (0.5 - u) * 1.35, r = 0.2 + 0.055 * v; return [sin(q) * r, 0.058, cos(q) * r]; }, k.d === 2 ? 14 : 6, 1, { exact: true, kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
      k.sheet((u, v) => { const q = a + (u - 0.5) * 1.35; return [sin(q) * 0.2, 0.04 + 0.018 * v, cos(q) * 0.2]; }, k.d === 2 ? 14 : 6, 1, { exact: true, two: true, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
      k.sheet((u, v) => { const q = a + (0.5 - u) * 1.35; return [sin(q) * 0.255, 0.058 - 0.018 * v, cos(q) * 0.255]; }, k.d === 2 ? 14 : 6, 1, { exact: true, two: true, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
      for (const s of [-0.5, 0.5])
        k.box(0.05, 0.05, 0.012, {
          at: [sin(a + s) * 0.227, 0.025, cos(a + s) * 0.227],
          rot: [0, a + s + PI / 2, 0],
          kind: 'wood',
          color: 'walnut',
          bevel: 0,
          snow: 0,
        });
    }
  });
}
function onlookers(k) {
  // round the stove, with coffee
  [0.2, 0.75, 1.05, 2.4, 3.0, 4.55, 5.05].forEach((a, i) =>
    guest(k, {
      at: [sin(a) * 0.227, cos(a) * 0.227],
      h: a + PI + 0.2 * sin(i * 5),
      seed: 1201 + i * 5,
      as: ['western', 'winter', 'plain'][i % 3],
      move: toast,
      t: i,
      o: { h: 0.105, seed: i / 7, k: i % 3 === 1 ? 0.8 : 0 },
      rank: 0.75,
      carry: { foreR: cup },
    }),
  );
  // and some who cannot tear themselves away
  const eyes = [
    [PAINTER, -0.42, -0.35, 0.5, { move: 'stand', as: 'winter', scale: 1 }],
    [PAINTER, -0.3, -0.42, 0.42, { move: point, o: { up: 1.2 }, as: 'winter', scale: 0.72 }],
    [POTTER, -0.32, 0.36, 1.9, { move: 'stand', as: 'winter', scale: 0.72 }],
    [POTTER, -0.2, 0.52, 2.6, { move: 'stand', as: 'plain', hat: '', locks: 'bald', beard: 'full', carry: turban('riverBlue') }],
    [FORGE, -0.05, 0.62, 3.0, { move: lean, as: 'western' }],
    [LUTHIER, 0.25, 0.58, 3.3, { move: 'stand', as: 'plain', top: 'coat', topColor: 'turquoise' }],
    [SADDLER, 0.3, 0.5, -2.4, { move: 'stand', as: 'western' }],
  ];
  eyes.forEach(([a, x, z, turn, own], i) => {
    const q = inside(a, x, 0, z);
    guest(k, { at: [q[0], q[2]], h: a + PI + turn, seed: 1301 + i * 9, t: i * 2, rank: 0.75, ...own });
  });
}

// ---- five trades -------------------------------------------------------------------------------------------------------------------------
/** A lamp that hangs over somebody's work. */
const shade = (k, x, z, y, color) => {
  if (!k.d) return;
  k.lathe([[0.075, 0], [0.05, 0.03], [0.018, 0.045], [0.003, 0.05], [0.003, 0.5]], { at: [x, y, z], seg: 13, two: true, kind: 'lacquer', color, snow: 0 }); // prettier-ignore
  k.ball(0.02, { at: [x, y + 0.006, z], sub: 1, kind: 'flame', color: 'lantern', snow: 0 });
};
const legs = (k, w, d, y, at = [0, 0, 0], color = 'walnut') => { for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.018, y, 0.018, { at: [at[0] + x * (w / 2 - 0.02), y / 2, at[2] + z * (d / 2 - 0.02)], kind: 'wood', color, bevel: 0, snow: 0 }); }; // prettier-ignore
const worktop = (k, x, z, w, d, turn = 0, color = 'cedarwood') => k.at([x, 0, z], [0, turn, 0], () => { slab(k, w, 0.016, d, { at: [0, 0.192, 0], kind: 'wood', color, snow: 0 }); if (k.d) legs(k, w, d, 0.186); }); // prettier-ignore

function painter(k, ctx) {
  const R = rng('splashes');
  // what has missed the canvas
  for (let i = 0; i < [0, 14, 46][k.d]; i++) {
    const x = (R() - 0.5) * 1.1,
      z = -0.55 + 1.05 * R(),
      r = 0.012 + 0.04 * R() ** 3;
    if (hypot(x, z - 0.2) < 0.1) continue;
    disc(k, r, k.d === 2 ? 9 : 5, {
      at: [x, 0.0075 + i * 0.00002, z],
      scale: [1, 1, 0.7 + 0.5 * R()],
      kind: 'paint',
      color: ['signal', 'amber', 'riverBlue', 'turquoise', 'ember', 'wine', 'pineLight'][floor(R() * 7)],
      rough: 0.3,
    });
  }
  const W = 0.52,
    H = 0.35;
  k.at([0, 0.13, 0.27], [0.1, PI, 0], () => {
    k.quad(W, H, { at: [0, H / 2, 0.009], ink: ctx.ink.region('dome'), kind: 'cloth', color: 'canvas', snow: 0 });
    k.box(W + 0.006, H + 0.006, 0.014, { at: [0, H / 2, 0], kind: 'wood', color: 'canvas', bevel: 0, snow: 0 });
  });
  if (!k.d) return;
  // the easel
  const wood = { straight: true, steps: 1, seg: k.d === 2 ? 5 : 6, caps: false, kind: 'wood', color: 'cedarwood', snow: 0 };
  for (const x of [-1, 1]) k.tube([[x * 0.2, 0, 0.22], [x * 0.035, 0.6, 0.335]], 0.0095, wood); // prettier-ignore
  k.tube([[0, 0, 0.52], [0, 0.57, 0.335]], 0.0095, wood); // prettier-ignore
  k.box(0.46, 0.014, 0.034, { at: [0, 0.122, 0.25], kind: 'wood', color: 'cedarwood', bevel: 0, snow: 0 });
  // tubes, jars, brushes
  worktop(k, 0.5, 0.02, 0.16, 0.34, 0.1, 'weathered');
  k.at([0.5, 0.2, 0.02], null, () => {
    for (let i = 0; i < (k.d === 2 ? 5 : 2); i++) k.at([(i % 2) * 0.06 - 0.03, 0, -0.12 + i * 0.055], null, () => { prism(k, 0.017, 0.034, k.d === 2 ? 9 : 5, { kind: 'skin', color: ['ice', 'amber', 'glass', 'turquoise', 'ice'][i], rough: 0.12 }); if (k.d === 2) for (let j = 0; j < 4; j++) k.tube([[0, 0.01, 0], [0.012 * sin(j * 1.7), 0.075 + 0.01 * j, 0.012 * cos(j * 1.7)]], 0.0022, { straight: true, steps: 1, seg: 4, kind: 'wood', color: ['signal', 'cedarwood', 'riverBlue', 'ink'][j], snow: 0 }); }); // prettier-ignore
  });
  // others that are done, or were given up
  [
    ['ember', 'amber'],
    ['riverBlue', 'ice'],
    ['wine', 'ember'],
    ['pine', 'moss'],
  ].forEach(([a, b], i) =>
    // prettier-ignore
    k.at([-0.62 - 0.02 * i + i * 0.05, 0.008, -0.12 - i * 0.12], [-0.16, 1.45, 0], () => {
      k.box(0.26 - i * 0.02, 0.2 - 0.02 * i, 0.012, { at: [0, 0.1, 0], kind: 'cloth', color: a, bevel: 0, snow: 0 });
      k.quad(0.2 - i * 0.02, 0.07, { at: [0, 0.07 + 0.012 * i, 0.0068], kind: 'cloth', color: b, snow: 0 });
      if (k.d === 2) disc(k, 0.025, 12, { at: [0.045, 0.145, 0.0068], rot: [PI / 2, 0, 0], kind: 'cloth', color: 'felt' });
    }),
  );
}
function saddler(k) {
  shade(k, 0, 0.02, 0.6, 'pine');
  // the saddle on its horse, half as wide again as in life: it is the hero of this corner
  const hide = { kind: 'leather', color: mix('leather', 'ember', 0.18), rough: 0.42, snow: 0 },
    dark = { ...hide, color: 'leatherDark' };
  k.at([0.04, 0, 0.02], null, () => {
    legs(k, 0.2, 0.12, 0.2);
    k.cyl(0.055, 0.055, 0.24, { at: [0, 0.205, 0], rot: [0, 0, PI / 2], seg: 14, kind: 'wood', color: 'cedarwood', snow: 0 });
    // skirts, seat, cantle and horn
    k.sheet((u, v) => { const a = (u - 0.5) * 3.5, r = 0.066 + 0.004 * sin(v * 9); return [(v - 0.5) * 0.23 * (1 - 0.12 * abs(sin(a * 0.6))), 0.2 + cos(a) * r - 0.035 * abs(sin(a / 1.2)) ** 2, -sin(a) * r * 1.18]; }, k.d === 2 ? 18 : 9, k.d === 2 ? 5 : 2, { exact: true, two: true, ...dark }); // prettier-ignore
    k.sheet((u, v) => { const a = (u - 0.5) * 2.5, x = (v - 0.5) * 0.17, lift = 0.052 * clamp((abs(v - 0.46) - 0.2) * 3.1) ** 1.5; return [x, 0.207 + cos(a) * (0.072 + lift), -sin(a) * 0.075]; }, k.d === 2 ? 14 : 7, k.d === 2 ? 14 : 7, { exact: true, two: true, ...hide }); // prettier-ignore
    k.tube([[-0.075, 0.29, 0], [-0.082, 0.33, 0]], 0.0095, { straight: true, steps: 1, seg: 8, ...hide }); // prettier-ignore
    k.ball(0.0175, { at: [-0.083, 0.335, 0], scale: [1.1, 0.45, 1.1], sub: 2, ...hide });
    for (const s of [-1, 1]) {
      k.box(0.055, 0.11, 0.008, { at: [0.0, 0.15, s * 0.083], rot: [s * 0.06, 0, 0], ...hide, bevel: k.d === 2 ? 0.003 : 0 });
      k.tube([[-0.018, 0.1, s * 0.088], [-0.02, 0.066, s * 0.09], [0.02, 0.066, s * 0.09], [0.018, 0.1, s * 0.088]], 0.0055, { steps: k.d === 2 ? 10 : 9, seg: 5, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
    }
  });
  stoolAt(k, -0.17, 0.02);
  worktop(k, 0.47, -0.1, 0.18, 0.46, 0.12);
  if (!k.d) return;
  k.at([0.47, 0.2, -0.1], [0, 0.12, 0], () => {
    for (let i = 0; i < 3; i++)
      k.cyl(0.02, 0.02, 0.1, {
        at: [0.01, 0.02 + (i === 2 ? 0.034 : 0), -0.14 + (i % 2) * 0.042 + (i === 2 ? 0.02 : 0)],
        rot: [0, 0, PI / 2],
        seg: 9,
        kind: 'leather',
        color: ['leather', 'oxblood', 'rawhide'][i],
        snow: 0,
      });
    if (k.d === 2)
      for (let i = 0; i < 7; i++)
        k.box(0.005, 0.004, 0.055, {
          at: [-0.05 + i * 0.016, 0.003, 0.08 + 0.01 * sin(i * 4)],
          rot: [0, 0.1 * sin(i * 3), 0],
          kind: i % 2 ? 'wood' : 'metal',
          color: i % 2 ? 'walnut' : 'steel',
          bevel: 0,
          snow: 0,
        });
  });
  // hides over a rail, and boots in a row
  k.tube([[-0.62, 0.36, -0.42], [0.2, 0.36, -0.72]], 0.008, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
  for (const [x, z] of [[-0.62, -0.42], [0.2, -0.72]]) k.tube([[x, 0, z], [x, 0.37, z]], 0.009, { straight: true, steps: 1, seg: 6, caps: false, kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
  ['rawhide', 'leather', 'oxblood', 'canvasDark'].forEach((c, i) => {
    const u = (i + 0.7) / 4.4;
    k.at([-0.62 + 0.82 * u, 0.362, -0.42 - 0.3 * u], [0, 0.35, 0], () => k.sheet((p, q) => { const w = 0.165 * (1 - 0.12 * abs(sin(q * 9 + i))), y = -0.29 * abs(q - 0.35) * 1.3; return [(p - 0.5) * w, y + 0.002, (q < 0.35 ? -1 : 1) * 0.012 + 0.012 * sin(p * 7 + i) * abs(q - 0.35)]; }, k.d === 2 ? 7 : 2, k.d === 2 ? 10 : 3, { exact: true, two: true, kind: 'leather', color: c, snow: 0 })); // prettier-ignore
  });
  for (let i = 0; i < 4; i++) k.at([-0.42 + i * 0.1, 0.006, 0.4 - 0.02 * i], [0, 0.3 + 0.2 * sin(i * 3), 0], () => boots(k, ['leather', 'oxblood', 'ink', 'rawhide'][i])); // prettier-ignore
  strew(k, 40, (R) => [(R() - 0.5) * 0.9, (R() - 0.5) * 0.9], {
    y: 0.007,
    long: 0.03,
    wide: 0.004,
    colors: ['rawhide', 'leather'],
    kind: 'leather',
    seed: 'offcuts',
  });
}
const stoolAt = (k, x, z, y = 0.1) => k.at([x, 0, z], null, () => stool(k, { y, r: 0.042, color: 'walnut' }));
function boots(k, color) {
  for (const s of [-1, 1]) {
    const o = { kind: 'leather', color, rough: 0.4, snow: 0 };
    k.cyl(0.0165, 0.0205, 0.075, { at: [s * 0.022, 0.05, -0.008], seg: k.d === 2 ? 9 : 9, open: k.d < 2, ...o });
    k.ball(0.018, { at: [s * 0.022, 0.0125, 0.014], scale: [0.85, 0.68, 1.75], sub: 1, ...o });
  }
}
function potter(k) {
  shade(k, 0, 0.1, 0.6, 'signal');
  stoolAt(k, 0, 0, 0.085);
  k.at([0, 0, 0.13], null, () => {
    k.lathe([[0.1, 0.012], [0.095, 0.1], [0.115, 0.118], [0.108, 0.118], [0.09, 0.104], [0, 0.104]], { seg: k.d === 2 ? 20 : 16, kind: 'plaster', color: 'steel', snow: 0 }); // prettier-ignore
    disc(k, 0.062, k.d === 2 ? 18 : 9, { at: [0, 0.124, 0], kind: 'plaster', color: 'plaster' });
  });
  // shelves full, from the first bowl to the last vase
  const glaze = ['turquoise', 'felt', 'ember', 'riverBlue', 'amber', mix('redrock', 'canvas', 0.2)];
  k.at([0.02, 0, -0.64], null, () => {
    for (const y of [0.1, 0.235, 0.37]) slab(k, 0.86, 0.012, 0.11, { at: [0, y, 0], kind: 'wood', color: 'cedarwood', snow: 0 });
    for (const x of [-0.42, 0, 0.42]) k.box(0.014, 0.42, 0.1, { at: [x, 0.21, 0], kind: 'wood', color: 'walnut', bevel: 0, snow: 0 });
    if (!k.d) return;
    const R = rng('pots'),
      n = k.d === 2 ? 9 : 6;
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < n; i++) {
        const s = 0.75 + 0.45 * R(),
          kind = floor(R() * 3),
          shape = [[[0.012, 0], [0.026, 0.02], [0.024, 0.044], [0.011, 0.058], [0.015, 0.07]], [[0.014, 0], [0.032, 0.026], [0.03, 0.026], [0.012, 0.004]], [[0.018, 0], [0.021, 0.05], [0.018, 0.05]]][kind]; // prettier-ignore
        k.lathe(shape.map(([a, b]) => [a * s * (k.d === 2 ? 1 : 1.25), b * s * (k.d === 2 ? 1 : 1.25)]), { at: [((i + 0.5) / n - 0.5) * 0.82, 0.106 + r * 0.135, 0.01 * sin(i * 5)], seg: k.d === 2 ? 12 : 9, kind: 'skin', color: glaze[floor(R() * 6)], rough: 0.2, snow: 0 }); // prettier-ignore
      }
  });
  // the kiln
  k.at([0.52, 0, -0.26], [0, -0.75, 0], () => {
    k.lathe([[0.12, 0], [0.12, 0.17], [0.09, 0.23], [0, 0.25]], { seg: k.d === 2 ? 16 : 13, kind: 'plaster', color: 'brick', snow: 0 }); // prettier-ignore
    if (!k.d) return;
    k.box(0.075, 0.08, 0.02, { at: [0, 0.1, 0.115], kind: 'metal', color: 'ink', bevel: 0, snow: 0 });
    k.box(0.052, 0.055, 0.004, { at: [0, 0.1, 0.1265], kind: 'flame', color: 'ember', bevel: 0, snow: 0 });
  });
  if (!k.d) return;
  // clay as it comes, and water
  for (let i = 0; i < 3; i++)
    k.box(0.07, 0.05, 0.07, {
      at: [-0.42 + (i % 2) * 0.078, 0.03 + (i === 2 ? 0.052 : 0), 0.04],
      rot: [0, 0.1 * i, 0],
      kind: 'leather',
      color: mix('redrock', 'soil', 0.35),
      rough: 0.5,
      bevel: 0.006,
      snow: 0,
    });
  k.lathe([[0.03, 0], [0.036, 0.05], [0.033, 0.05], [0.028, 0.006], [0, 0.006]], { at: [0.17, 0.006, 0.16], seg: 11, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
}
function forge(k) {
  const iron = { kind: 'metal', color: 'iron', rough: 0.5, snow: 0 };
  // the hearth, its hood, and coals
  k.at([0.42, 0, -0.44], [0, -0.25, 0], () => {
    slab(k, 0.3, 0.17, 0.22, { at: [0, 0.09, 0], kind: 'plaster', color: 'brick', snow: 0 });
    k.at([0, 0.2, 0.01], null, () => { k.lathe([[0.085, -0.02], [0.095, 0.012], [0.08, 0.012], [0.07, 0]], { seg: 13, ...iron }); disc(k, 0.078, 9, { at: [0, 0.004, 0], kind: 'flame', color: 'ember' }); if (k.d === 2) for (let i = 0; i < 13; i++) k.ball(0.014, { at: [sin(i * 2.4) * 0.016 * Math.sqrt(i), 0.009, cos(i * 2.4) * 0.016 * Math.sqrt(i)], rot: [i, i * 2, 0], sub: 0, kind: i % 3 ? 'flame' : 'rock', color: i % 3 === 1 ? 'amber' : i % 3 ? 'ember' : 'ink', snow: 0 }); }); // prettier-ignore
    k.lathe([[0.17, 0.36], [0.06, 0.5], [0.05, 0.9]], { seg: k.d === 2 ? 14 : 13, scale: [1, 1, 0.8], two: true, ...iron, color: 'rust' }); // prettier-ignore
    if (k.d) for (const x of [-0.14, 0.14]) k.box(0.012, 0.2, 0.012, { at: [x, 0.27, -0.09], ...iron, bevel: 0 });
  });
  // the anvil on its log
  k.at([0.4, 0, 0.14], [0, 0.5, 0], () => {
    k.cyl(0.055, 0.05, 0.11, { at: [0, 0.055, 0], seg: k.d === 2 ? 14 : 11, kind: 'wood', color: 'bark', snow: 0 });
    k.box(0.05, 0.028, 0.045, { at: [0, 0.125, 0], ...iron, bevel: 0 });
    k.box(0.1, 0.028, 0.045, { at: [0.008, 0.152, 0], ...iron, bevel: k.d === 2 ? 0.003 : 0 });
    k.at([-0.042, 0.153, 0], [0, 0, PI / 2], () => k.lathe([[0.02, 0], [0.013, 0.03], [0, 0.056]], { seg: 9, ...iron })); // prettier-ignore
  });
  steed(k);
  if (!k.d) return;
  // two bottles of gas, chained to each other so nobody falls over them
  for (const [x, c] of [[-0.62, 'signal'], [-0.55, 'riverBlue']]) k.lathe([[0.03, 0.006], [0.03, 0.22], [0.012, 0.25], [0.01, 0.27], [0, 0.272]], { at: [x, 0, -0.24], seg: 11, kind: 'lacquer', color: c, snow: 0 }); // prettier-ignore
  // horseshoes, more than there are horses
  k.box(0.02, 0.26, 0.4, { at: [0.0, 0.15, -0.72], rot: [0, PI / 2, 0], kind: 'wood', color: 'walnut', bevel: 0, snow: 0 });
  for (let i = 0; i < (k.d === 2 ? 10 : 6); i++) k.at([-0.16 + (i % 5) * 0.08, 0.22 - 0.09 * floor(i / 5), -0.706], [0, 0, 0.12 * sin(i * 3)], () => k.tube([[-0.016, -0.026, 0], [-0.024, 0, 0], [0, 0.026, 0], [0.024, 0, 0], [0.016, -0.026, 0]], 0.0052, { steps: k.d === 2 ? 9 : 7, seg: 4, caps: false, kind: 'metal', color: 'silver', snow: 0 })); // prettier-ignore
}
/** Made of everything that was left over: springs, rods, a chain, ninety horseshoes. He is at the mane. */
function steed(k) {
  const rod = (pts, r, color = 'steel') =>
    k.tube(pts, r, {
      steps: k.d === 2 ? pts.length * 4 : pts.length * 2 - 1,
      seg: k.d === 2 ? 6 : 6,
      kind: 'metal',
      color,
      rough: 0.38,
      snow: 0,
    });
  k.at([HORSE.x, 0, HORSE.z], [0, HORSE.turn, 0], () => {
    k.box(0.34, 0.012, 0.16, { at: [0, 0.008, 0], kind: 'metal', color: 'rust', bevel: 0, snow: 0 });
    // from the tail over the back to the nose: it looks along +x
    rod([[-0.13, 0.255, 0], [-0.05, 0.245, 0], [0.05, 0.255, 0], [0.115, 0.33, 0], [0.135, 0.385, 0]], 0.019); // prettier-ignore
    rod([[-0.12, 0.2, 0], [-0.02, 0.182, 0], [0.07, 0.2, 0], [0.12, 0.26, 0], [0.15, 0.345, 0]], 0.013, 'rust'); // prettier-ignore
    rod([[0.122, 0.395, 0], [0.17, 0.372, 0], [0.205, 0.335, 0]], 0.0185); // prettier-ignore
    for (const s of [-1, 1]) {
      rod([[-0.115, 0.24, s * 0.022], [-0.1, 0.16, s * 0.04], [-0.135, 0.09, s * 0.038], [-0.12, 0.014, s * 0.04]], 0.0125); // prettier-ignore
      rod(s > 0 ? [[0.07, 0.23, 0.022], [0.09, 0.14, 0.038], [0.085, 0.08, 0.036], [0.085, 0.014, 0.038]] : [[0.07, 0.23, -0.022], [0.12, 0.17, -0.038], [0.155, 0.125, -0.036], [0.135, 0.075, -0.036]], 0.0115); // prettier-ignore
      k.tube([[0.112, 0.405, s * 0.012], [0.104, 0.438, s * 0.016]], 0.006, { straight: true, steps: 1, seg: 5, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
    }
    if (!k.d) return;
    for (let i = 0; i < 5; i++) k.at([-0.1 + i * 0.043, 0.222 + 0.004 * i, 0], [0, 0, 0.1 - i * 0.04], () => k.tube(Array.from({ length: 7 }, (_, j) => [0, sin((j / 7) * TAU) * 0.042, cos((j / 7) * TAU) * 0.036]), 0.0045, { closed: true, steps: k.d === 2 ? 14 : 7, seg: 4, kind: 'metal', color: i % 2 ? 'rust' : 'steel', snow: 0 })); // prettier-ignore
    for (let i = 0; i < 6; i++) rod([[0.06 + i * 0.0115, 0.275 + i * 0.021, 0], [0.028 + i * 0.012, 0.292 + i * 0.022, 0.012 * sin(i * 3)], [0.012 + i * 0.013, 0.27 + i * 0.022, 0.02 * sin(i * 3)]], 0.0042, i % 2 ? 'gold' : 'rust'); // prettier-ignore
    for (let i = 0; i < 3; i++) rod([[-0.13, 0.257, 0], [-0.175, 0.24, 0.008 * (i - 1)], [-0.19, 0.17 - i * 0.02, 0.016 * (i - 1)]], 0.004, i % 2 ? 'gold' : 'rust'); // prettier-ignore
  });
}
/** Half of the outline of a guitar, from the bottom to the neck; w: 1 for the real thing. */
const BODY = [[0, 0], [0.05, 0.004], [0.078, 0.036], [0.074, 0.075], [0.05, 0.105], [0.053, 0.135], [0.058, 0.158], [0.04, 0.186], [0.012, 0.192]]; // prettier-ignore
function guitar(k, color, { neck = true, thick = 0.034 } = {}) {
  const half = k.d === 2 ? BODY : BODY.filter((_, i) => i % 2 === 0),
    line = [...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])]; // prettier-ignore
  k.extrude(line, thick, { bevel: k.d === 2 ? 0.003 : 0, smooth: true, kind: 'lacquer', color, snow: 0 });
  if (!neck) return;
  const f = thick / 2;
  k.at([0, 0.122, f + 0.0006], [PI / 2, 0, 0], () => disc(k, 0.02, k.d === 2 ? 14 : 7, { kind: 'paint', color: 'ink' }));
  k.box(0.018, 0.2, 0.01, { at: [0, 0.272, f - 0.002], kind: 'wood', color: 'walnut', bevel: 0, snow: 0 });
  k.box(0.028, 0.042, 0.009, { at: [0, 0.392, f - 0.004], kind: 'lacquer', color: 'ink', bevel: 0, snow: 0 });
  if (k.d === 2) k.box(0.044, 0.007, 0.005, { at: [0, 0.052, f + 0.002], kind: 'wood', color: 'walnut', bevel: 0, snow: 0 });
}
function luthier(k) {
  shade(k, 0, -0.04, 0.62, 'riverBlue');
  worktop(k, 0, -0.04, 0.62, 0.21, 0, mix('board', 'canvas', 0.3));
  // on the bench: one with its strings still to come, and a top he is planing
  k.at([0.27, 0.219, -0.03], [-PI / 2, 0, PI / 2], () => guitar(k, 'signal'));
  if (!k.d) return;
  k.at([-0.2, 0.206, -0.13], [-PI / 2, 0, 0.1], () => guitar(k, mix('board', 'straw', 0.4), { neck: false, thick: 0.008 }));
  // a row of finished ones, that nobody may touch and everybody does
  k.tube([[-0.5, 0.52, -0.62], [0.5, 0.52, -0.62]], 0.009, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
  for (const x of [-0.48, 0.48]) k.tube([[x, 0, -0.62], [x, 0.53, -0.62]], 0.01, { straight: true, steps: 1, seg: 6, caps: false, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
  ['ember', 'ink', 'turquoise', 'oxblood', 'straw'].forEach((c, i) =>
    k.at([-0.38 + i * 0.19, 0.1, -0.6], [0, 0, 0.03 * sin(i * 4)], () => guitar(k, c)),
  );
  // a bass, waiting for somebody tall
  k.at([0.62, 0.02, -0.14], [-0.12, -1.0, 0], () => k.at([0, 0, 0], null, () => guitar(k, 'leather', { thick: 0.05 }), 1.35));
  // shavings
  strew(k, 110, (R) => { const a = R() * TAU, r = 0.42 * Math.sqrt(R()); return [sin(a) * r * 1.3, 0.05 + cos(a) * r]; }, { y: 0.008, long: 0.026, wide: 0.007, colors: ['straw', 'board', 'canvas'], kind: 'wood', seed: 'shavings' }); // prettier-ignore
}

// ---- the film ---------------------------------------------------------------------------------------------------------------------------------------
/** A street from the front. From the side it is a board with a stick behind it. */
function set(k, ctx) {
  const wood = (color, o = {}) => ({ kind: 'wood', color, bevel: 0, snow: 0, ...o });
  const z = -0.52;
  k.at([0, 0, z], null, () => {
    // saloon, bank and barber, each as deep as a plank
    const front = (x, w, h, color, steps_) => {
      const top = steps_ ? [[w / 2, h * 0.8], [w * 0.32, h * 0.8], [w * 0.32, h], [-w * 0.32, h], [-w * 0.32, h * 0.8], [-w / 2, h * 0.8]] : [[w / 2, h], [-w / 2, h]]; // prettier-ignore
      k.at([x, 0.006, 0], null, () => k.extrude([[-w / 2, 0], [w / 2, 0], ...top], 0.016, wood(color)));
      if (!k.d) return;
      // what holds it up
      for (const s of [-1, 1]) k.tube([[x + s * w * 0.36, h * 0.7, -0.012], [x + s * w * 0.36, 0.01, -0.28]], 0.0075, { straight: true, steps: 1, seg: 5, caps: false, ...wood('board') }); // prettier-ignore
      k.box(w * 1.02, 0.016, 0.034, { at: [x, (steps_ ? h : h) + 0.01, 0.006], ...wood('felt') });
    };
    front(0, 0.86, 1.02, mix('barn', 'ember', 0.2), true);
    front(-0.76, 0.6, 0.72, mix('turquoise', 'canvas', 0.25));
    front(0.76, 0.6, 0.78, mix('amber', 'canvas', 0.25));
    if (!k.d) {
      k.box(0.6, 0.12, 0.02, { at: [0, 0.8, 0.008], ...wood('canvas') });
      return;
    }
    k.quad(0.52, 0.13, { at: [0, 0.905, 0.0105], ink: ctx.ink.region('saloon'), kind: 'wood', color: 'canvas', snow: 0 });
    const open = (x, y, w, h, color = 'ink', lit = false) => { k.box(w + 0.024, h + 0.024, 0.006, { at: [x, y, 0.009], ...wood('felt') }); k.box(w, h, 0.004, { at: [x, y, 0.0125], kind: lit ? 'window' : 'paint', color: lit ? 'window' : color, bevel: 0, snow: 0 }); }; // prettier-ignore
    for (const x of [-0.27, 0, 0.27]) open(x, 0.63, 0.1, 0.16, 'night', x === 0.27);
    open(0, 0.215, 0.19, 0.4, 'ink');
    // the doors that swing
    for (const s of [-1, 1]) k.at([s * 0.093, 0.2, 0.018], [0, s * 0.5, 0], () => { k.box(0.084, 0.16, 0.007, { at: [-s * 0.042, 0.02, 0], ...wood('cedarwood') }); if (k.d === 2) for (let i = 0; i < 6; i++) k.box(0.06, 0.007, 0.004, { at: [-s * 0.042, -0.035 + i * 0.022, 0.0055], ...wood('walnut') }); }); // prettier-ignore
    for (const x of [-0.29, 0.29]) open(x, 0.24, 0.14, 0.2, 'night', x < 0);
    // the porch
    slab(k, 0.84, 0.02, 0.17, { at: [0, 0.016, 0.09], ...wood('weathered') });
    k.box(0.88, 0.014, 0.2, { at: [0, 0.47, 0.1], rot: [0.14, 0, 0], ...wood('walnut') });
    for (const x of [-0.4, -0.15, 0.15, 0.4]) k.box(0.016, 0.44, 0.016, { at: [x, 0.24, 0.17], ...wood('felt') });
    for (const x of [-0.9, -0.62]) open(x, 0.3, 0.15, 0.24, 'night', x === -0.62);
    for (const x of [0.62, 0.9]) open(x, 0.3, 0.15, 0.24, 'night', x === 0.9);
    k.box(0.42, 0.075, 0.006, { at: [-0.76, 0.56, 0.0105], ...wood('felt') });
    k.box(0.42, 0.075, 0.006, { at: [0.76, 0.6, 0.0105], ...wood('oxblood') });
    // a barrel, a trough, a hitching rail
    k.lathe([[0.04, 0], [0.05, 0.05], [0.04, 0.105], [0, 0.1]], { at: [0.33, 0.026, 0.11], seg: 12, ...wood('cedarwood') }); // prettier-ignore
    k.tube([[-0.72, 0.13, 0.2], [-0.44, 0.13, 0.2]], 0.0085, { straight: true, steps: 1, seg: 6, ...wood('weathered') }); // prettier-ignore
    for (const x of [-0.7, -0.46]) k.box(0.014, 0.14, 0.014, { at: [x, 0.07, 0.2], ...wood('weathered') });
  });
  // rails for the camera
  for (const s of [-1, 1]) k.tube([[-0.62, 0.012, 0.33 + s * 0.055], [0.62, 0.012, 0.33 + s * 0.055]], 0.0055, { straight: true, steps: 1, seg: 6, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
  if (!k.d) return;
  for (let i = 0; i < 9; i++) k.box(0.02, 0.008, 0.16, { at: [-0.6 + i * 0.15, 0.006, 0.33], ...wood('walnut') });
  // the chair with somebody's name on it, a lamp on a stand, a table with sandwiches
  k.at([-0.36, 0, 0.66], [0, PI - 0.6, 0], () => folding(k));
  k.at([0.78, 0, 0.3], [0, -2.2, 0], () => {
    for (let i = 0; i < 3; i++) k.tube([[0, 0.2, 0], [sin(i * 2.1) * 0.085, 0, cos(i * 2.1) * 0.085]], 0.005, { straight: true, steps: 1, seg: 5, caps: false, kind: 'metal', color: 'ink', snow: 0 }); // prettier-ignore
    k.tube([[0, 0.18, 0], [0, 0.56, 0]], 0.0055, { straight: true, steps: 1, seg: 5, caps: false, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
    k.at([0, 0.58, 0.0], [0.35, 0, 0], () => {
      k.box(0.13, 0.12, 0.075, { kind: 'metal', color: 'ink', bevel: k.d === 2 ? 0.006 : 0, snow: 0 });
      k.box(0.105, 0.095, 0.004, { at: [0, 0, 0.038], kind: 'window', color: 'window', bevel: 0, snow: 0 });
      for (const s of [-1, 1])
        k.box(0.006, 0.12, 0.08, { at: [s * 0.075, 0, 0.068], rot: [0, s * 0.45, 0], kind: 'metal', color: 'ink', bevel: 0, snow: 0 });
    });
  });
}
function folding(k) {
  const o = { straight: true, steps: 1, seg: 5, caps: false, kind: 'wood', color: 'cedarwood', snow: 0 };
  for (const s of [-1, 1]) {
    k.tube([[s * 0.05, 0, -0.045], [s * 0.05, 0.13, 0.045]], 0.005, o); // prettier-ignore
    k.tube([[s * 0.05, 0, 0.045], [s * 0.05, 0.13, -0.045], [s * 0.05, 0.27, -0.055]], 0.005, { ...o, steps: 2 }); // prettier-ignore
  }
  k.box(0.1, 0.006, 0.08, { at: [0, 0.128, 0], kind: 'cloth', color: 'ink', bevel: 0, snow: 0 });
  k.box(0.1, 0.055, 0.005, { at: [0, 0.236, -0.052], kind: 'cloth', color: 'ink', bevel: 0, snow: 0 });
}

// ---- what moves ------------------------------------------------------------------------------------------------------------------------------------------
/** Units of the building, all of them. */
function clay(k) {
  k.at([0, 0, 0], null, () => k.lathe([[0.02, 0], [0.034, 0.012], [0.039, 0.034], [0.03, 0.056], [0.027, 0.07], [0.033, 0.082], [0.03, 0.082], [0.024, 0.068], [0.02, 0.04], [0, 0.02]], { seg: 20, kind: 'leather', color: mix('redrock', 'ember', 0.25), rough: 0.35, snow: 0 }), S); // prettier-ignore
}
clay.fine = true;
/** A camera on its cart. It looks along -z in the building, at the saloon. */
function dolly(k) {
  k.at(
    [0, 0, 0],
    null,
    () => {
      const ink = { kind: 'metal', color: 'ink', snow: 0 };
      k.box(0.2, 0.014, 0.15, { at: [0, 0.036, 0.0], kind: 'wood', color: 'walnut', bevel: 0.003, snow: 0 });
      for (const x of [-0.075, 0.075])
        for (const z of [-0.055, 0.055])
          k.cyl(0.016, 0.016, 0.012, { at: [x, 0.018, z], rot: [PI / 2, 0, 0], seg: 12, kind: 'leather', color: 'ink', snow: 0 });
      for (let i = 0; i < 3; i++) k.tube([[0, 0.235, -0.02], [sin(i * 2.1) * 0.07, 0.042, cos(i * 2.1) * 0.06 - 0.02]], 0.0058, { straight: true, steps: 1, seg: 6, caps: false, kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
      k.at([0, 0.28, -0.02], null, () => {
        k.box(0.05, 0.062, 0.115, { ...ink, bevel: 0.004 });
        for (const z of [-0.026, 0.03]) k.cyl(0.03, 0.03, 0.022, { at: [0, 0.055, z], rot: [0, 0, PI / 2], seg: 16, ...ink });
        k.cyl(0.018, 0.022, 0.05, { at: [0, 0.004, -0.08], rot: [-PI / 2, 0, 0], seg: 14, ...ink });
        k.at([0, 0.004, -0.1055], [-PI / 2, 0, 0], () => disc(k, 0.019, 14, { kind: 'skin', color: 'riverBlue', rough: 0.05 }));
        bead(k, 0.005, { at: [0.027, 0.02, 0.05], kind: 'flame', color: 'signal', snow: 0 });
      });
    },
    S,
  );
}
/** Flat, with its stand behind. */
function cactus(k) {
  k.at(
    [0, 0, 0],
    null,
    () => {
      const green = { kind: 'paper', color: 'pineLight', snow: 0 },
      arm = (s, y, w, up) => [[s * 0.03, y], [s * w, y], [s * (w + 0.02), y + 0.02], [s * (w + 0.02), y + up], [s * (w - 0.004), y + up + 0.016], [s * (w - 0.028), y + up], [s * (w - 0.028), y + 0.046], [s * 0.03, y + 0.046]]; // prettier-ignore
      const right = arm(1, 0.15, 0.085, 0.13),
        left = arm(-1, 0.21, 0.08, 0.1).reverse();
      k.extrude([[-0.03, 0], [0.03, 0], ...right, [0.03, 0.36], [0.012, 0.392], [-0.012, 0.392], [-0.03, 0.36], ...left], 0.008, green); // prettier-ignore
      for (const x of [-0.013, 0.013])
        k.box(0.0028, 0.33, 0.002, { at: [x, 0.19, 0.005], kind: 'paint', color: 'pine', bevel: 0, snow: 0 });
      k.at([0, 0.13, -0.045], [0.42, 0, 0], () => k.box(0.014, 0.27, 0.006, { kind: 'wood', color: 'board', bevel: 0, snow: 0 }));
    },
    S,
  );
}
/** Held before the lens for a moment, and it has already been thirty times. */
const slate = (ctx) => (k) =>
  k.at(
    [0, 0, 0],
    null,
    () => {
      k.box(0.1, 0.066, 0.006, { kind: 'wood', color: 'ink', bevel: 0, snow: 0 });
      for (const s of [-1, 1])
        k.quad(0.1, 0.066, {
          at: [0, 0, s * 0.0034],
          rot: [0, s > 0 ? 0 : PI, 0],
          ink: ctx.ink.region('take'),
          kind: 'paint',
          color: 'ink',
          snow: 0,
        });
      k.at([-0.05, 0.036, 0], [0, 0, 0.32], () => { for (let i = 0; i < 5; i++) k.box(0.02, 0.014, 0.006, { at: [0.01 + i * 0.02, 0.007, 0], kind: 'wood', color: i % 2 ? 'felt' : 'ink', bevel: 0, snow: 0 }); }); // prettier-ignore
    },
    S,
  );

// ---- in their hands ------------------------------------------------------------------------------------------------------------------------------------------
const brush = (k, b) => { k.tube([[-0.069, 0.19, 0.012], [-0.073, 0.115, 0.03]], 0.0024, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'cedarwood', snow: 0, ...b }); k.ball(0.0055, { at: [-0.0735, 0.108, 0.032], sub: 1, kind: 'paint', color: 'signal', snow: 0, ...b }); }; // prettier-ignore
const palette = (k, b) =>
  k.at([0.068, 0.168, 0.01], [0.5, 0, 0.2], () => {
    k.lathe([[0.042, 0], [0.042, 0.004], [0, 0.004]], { scale: [1, 1, 0.75], seg: 14, kind: 'wood', color: 'board', snow: 0, ...b }); // prettier-ignore
    ['signal', 'amber', 'riverBlue', 'felt', 'turquoise'].forEach((c, i) =>
      k.ball(0.0075, {
        at: [sin(i * 0.9 - 0.4) * 0.028, 0.005, cos(i * 0.9 - 0.4) * 0.02],
        scale: [1, 0.4, 1],
        sub: 1,
        kind: 'paint',
        color: c,
        snow: 0,
        ...b,
      }),
    );
  });
const needle = (k, b) => k.tube([[-0.069, 0.176, 0.012], [-0.07, 0.15, 0.03]], 0.0015, { straight: true, steps: 1, seg: 4, kind: 'metal', color: 'silver', snow: 0, ...b }); // prettier-ignore
const torch = (k, b) => { k.tube([[-0.069, 0.2, 0.006], [-0.071, 0.15, 0.02], [-0.071, 0.12, 0.045]], 0.0048, { steps: 5, seg: 6, kind: 'metal', color: 'bronze', snow: 0, ...b }); flame(k, [-0.071, 0.119, 0.046], 0.0044, 'ice', { rot: [2.45, 0, 0], ...b }); }; // prettier-ignore
const visor = (k, b) => { k.lathe([[0.041, 0.335], [0.046, 0.36], [0.045, 0.395], [0.034, 0.418], [0, 0.424]], { arc: PI * 1.35, arcStart: -PI * 0.675, scale: [0.95, 1, 1.02], seg: 18, two: true, kind: 'leather', color: 'ink', rough: 0.4, snow: 0, ...b }); k.box(0.036, 0.016, 0.004, { at: [0, 0.38, 0.0458], kind: 'skin', color: 'glass', rough: 0.08, bevel: 0, snow: 0, ...b }); }; // prettier-ignore
const mallet = (k, b) => { k.tube([[-0.069, 0.2, 0.004], [-0.072, 0.1, 0.02]], 0.0036, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'cedarwood', snow: 0, ...b }); k.box(0.022, 0.024, 0.052, { at: [-0.0725, 0.094, 0.02], kind: 'metal', color: 'steel', bevel: 0.003, snow: 0, ...b }); }; // prettier-ignore
/** What he holds on the anvil, and it is hot at the other end. */
const hot = (k, b) => { k.tube([[0.068, 0.186, 0.004], [0.066, 0.13, 0.035]], 0.0034, { straight: true, steps: 1, seg: 5, kind: 'metal', color: 'iron', snow: 0, ...b }); k.tube([[0.066, 0.13, 0.035], [0.065, 0.108, 0.047]], 0.0046, { straight: true, steps: 1, seg: 5, kind: 'flame', color: 'ember', snow: 0, ...b }); }; // prettier-ignore
const plane = (k, b) =>
  k.box(0.026, 0.024, 0.07, { at: [-0.06, 0.168, 0.016], rot: [0.9, 0, 0], kind: 'wood', color: 'walnut', bevel: 0.003, snow: 0, ...b });
const horn = (k, b) => k.at([-0.069, 0.165, 0.014], [2.3, 0, 0], () => k.lathe([[0.007, 0], [0.012, 0.035], [0.026, 0.065]], { seg: 12, two: true, kind: 'lacquer', color: 'signal', snow: 0, ...b })); // prettier-ignore
const cup = (k, b) =>
  k.at([-0.069, 0.168, 0.01], [1.5, 0, 0], () => k.cyl(0.0125, 0.0135, 0.026, { seg: 9, kind: 'lacquer', color: 'felt', snow: 0, ...b }));
