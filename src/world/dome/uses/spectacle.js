// A great western show: sand on the floor, six horses at a gallop, riders who stand, kneel, look backwards or have one boot on each of two, a rope that does as it is
// told, and somebody on red silk under the rafters. A band by the gate knows four tunes and plays them all at once.
//
//   lib/horses.js  the horses     lib/ribbon.js  silk and ribbons
//
// Everybody goes round on one track (RING). Every lap there is a fence to jump, and whoever is touched does something for it.
import { SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { rng, TAU } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { FLOOR, INSIDE } from '../shape.js';
import { bake, mix, rounds, spot } from './kitchen/craft.js';
import { faced, soul } from './kitchen/people.js';
import { bale, bunting, flame } from './kitchen/pantry.js';
import { bow, fiddle, guitar, strum } from './lib/band.js';
import { Beams } from './lib/beams.js';
import { SADDLE, gallop, horse } from './lib/horses.js';
import { arm, breathe, crouch, leg, reach } from './lib/moves.js';
import { ribbon, waves } from './lib/ribbon.js';
import { Spray } from './lib/spray.js';
import { crisp } from './lib/stage.js';

const { sin, cos, PI, min, max, abs, hypot, floor } = Math,
  Y = FLOOR.y,
  CURB = 1.43,
  RING = 1.1, //            where the horses go
  GATE = 0.2, //            half of the way in, as an angle
  FENCE = PI * 0.93, //     where they jump: at the far end, in the middle of the picture
  TOP = 1.62, //            how high the silk hangs
  SILK = [0.0, 0.0];

/** The horses: how far round behind the first, how far from the middle, which coat. */
const HORSES = [
  { s: 0, r: RING - 0.054, coat: 'grey', cloth: 'signal', trim: 'goldLeaf', plume: 'signal' },
  { s: 0.004, r: RING + 0.054, coat: 'grey', cloth: 'signal', trim: 'goldLeaf', plume: 'signal' },
  { s: 0.21, r: RING, coat: 'bay', cloth: 'turquoise', trim: 'amber' },
  { s: 0.41, r: RING + 0.03, coat: 'gold', cloth: 'wine', trim: 'felt', plume: 'felt' },
  { s: 0.61, r: RING - 0.02, coat: 'pinto', cloth: 'amber', trim: 'signal' },
  { s: 0.81, r: RING + 0.02, coat: 'black', cloth: 'felt', trim: 'signal' },
];
const N = HORSES.length,
  ROMAN = N,
  BANNER = N + 1,
  KNEELS = N + 2,
  BACKWARDS = N + 3,
  LASSO = N + 4,
  HOST = N + 5,
  ROPER = N + 6,
  AERIAL = N + 7,
  BAND = N + 8, //        four of them
  SILKS = BAND + 4, //    two bands of silk, and two ribbons
  TAILS = SILKS + 2;

const rope = { kind: 'straw', color: 'straw', snow: 0 };
/** A loop of rope r wide, lying flat, and how it hangs together with a hand. */
const loop = (r, y) => ({
  tool: (k, b) =>
    k.tube(
      Array.from({ length: 24 }, (_, i) => [sin((i / 24) * TAU) * r, y, cos((i / 24) * TAU) * r]),
      0.0046,
      { closed: true, steps: 60, seg: 6, ...rope, ...b },
    ),
});

export default {
  id: 'spectacle',
  house: 0.3,
  crowd: 0.92,
  rise: true,
  board: ['HORSES', 'EVERY SEAT', 'HAS A VIEW'],
  sound: [['crowd.murmur', 0.45]],
  ink: 512,

  write(ctx) {
    ctx.ink.region('arch', 480, 120, (c, { w, h }) => {
      c.fillStyle = css('barn');
      c.fillRect(0, 0, w, h);
      c.strokeStyle = css('goldLeaf');
      c.lineWidth = 6;
      c.strokeRect(9, 9, w - 18, h - 18);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = css('felt');
      fitText(c, 'FOOTHILLS FLYING RIDERS', w * 0.84, h * 0.5, SHOW);
      c.fillText('FOOTHILLS FLYING RIDERS', w / 2, h * 0.42);
      c.fillStyle = css('goldLeaf');
      fitText(c, 'PLEASE HOLD ON TO YOUR HAT. THEY DO NOT.', w * 0.8, h * 0.17, SHOW);
      c.fillText('PLEASE HOLD ON TO YOUR HAT. THEY DO NOT.', w / 2, h * 0.76);
    });
  },

  static(k, ctx) {
    crisp(k);
    const R = rng('spectacle'),
      earth = mix('sand', 'canvas', 0.42),
      damp = mix('sand', 'path', 0.6);
    // sand, darker where they have been running, and raked in the middle
    rounds(k, 0, CURB, { cell: 0.06, seg: [48, 64, 128][k.d], kind: 'earth', rough: 0.95, tint: (x, z, r) => mix(earth, damp, max(0, 1 - abs(r - RING) / 0.19) ** 0.6 * (0.62 + 0.3 * sin(x * 41 + z * 17) * sin(z * 37 - x * 13))) }); // prettier-ignore
    rounds(k, CURB - 0.01, 1.71, { cell: 0.14, kind: 'wood', color: 'cedarwood', rough: 0.6 });
    // the curb, red and white, with a way in
    const n = [24, 40, 40][k.d];
    for (let i = 0; i < n; i++) {
      const a = GATE + ((TAU - 2 * GATE) * (i + 0.5)) / n,
        w = (((TAU - 2 * GATE) * CURB) / n) * 0.985;
      k.box(w, 0.062, 0.034, {
        at: [sin(a) * CURB, Y + 0.031, cos(a) * CURB],
        rot: [0, a, 0],
        bevel: 0.006,
        kind: 'skin',
        color: i % 2 ? 'felt' : 'signal',
        rough: 0.4,
        snow: 0,
      });
    }
    // the fence they jump, two ears of wheat on its posts
    k.at([sin(FENCE) * RING, Y, cos(FENCE) * RING], [0, FENCE + PI / 2, 0], () => {
      for (const s of [-1, 1]) {
        k.box(0.02, 0.13, 0.02, { at: [s * 0.2, 0.065, 0], bevel: 0.003, kind: 'skin', color: 'felt', snow: 0 });
        k.ball(0.016, { at: [s * 0.2, 0.14, 0], sub: 2, kind: 'metal', color: 'goldLeaf', snow: 0 });
        k.box(0.012, 0.012, 0.11, { at: [s * 0.2, 0.006, 0], kind: 'skin', color: 'felt', bevel: 0, snow: 0 });
      }
      for (const y of [0.045, 0.083]) for (let i = 0; i < 6; i++) k.cyl(0.0085, 0.0085, 0.0667, { at: [(i - 2.5) * 0.0665, y, 0], rot: [0, 0, PI / 2], seg: 11, kind: 'skin', color: i % 2 ? 'signal' : 'felt', snow: 0 }); // prettier-ignore
      if (k.d) k.sheet((u, v) => [(u - 0.5) * 0.39, 0.036 - 0.034 * v, 0.004 * sin(u * 40)], 30, 1, { kind: 'cloth', color: 'wine', two: true, snow: 0 }); // prettier-ignore
    }, 1); // prettier-ignore
    // the drum in the middle
    k.cyl(0.19, 0.175, 0.062, { at: [0, Y + 0.031, 0], seg: 40, bevel: 0.006, kind: 'skin', color: 'barn', rough: 0.35, snow: 0 });
    k.cyl(0.193, 0.193, 0.01, { at: [0, Y + 0.054, 0], seg: 40, kind: 'metal', color: 'goldLeaf', snow: 0 });
    k.cyl(0.178, 0.178, 0.003, { at: [0, Y + 0.0632, 0], seg: 40, kind: 'skin', color: 'signal', rough: 0.4, snow: 0 });
    k.extrude(
      Array.from({ length: 10 }, (_, i) => [sin((i / 10) * TAU) * (i % 2 ? 0.07 : 0.16), -cos((i / 10) * TAU) * (i % 2 ? 0.07 : 0.16)]),
      0.002,
      { at: [0, Y + 0.0652, 0], rot: [-PI / 2, 0, 0], kind: 'skin', color: 'felt', rough: 0.4, snow: 0 },
    );
    if (k.d)
      for (let i = 0; i < 16; i++)
        k.ball(0.0075, {
          at: [sin((i / 16) * TAU) * 0.186, Y + 0.03, cos((i / 16) * TAU) * 0.186],
          sub: 1,
          kind: 'neon',
          color: 'window',
          snow: 0,
        });
    // torches all round, and strings of small flags up to the ring from which the silk hangs
    TORCH.forEach((a, i) => {
      const x = sin(a) * 1.53,
        z = cos(a) * 1.53;
      k.at([x, Y, z], [0, a, 0], () => {
        k.cyl(0.011, 0.014, 0.42, { at: [0, 0.21, 0], seg: 9, kind: 'wood', color: 'walnut', snow: 0 });
        k.lathe([[0.012, 0.4], [0.03, 0.425], [0.036, 0.462], [0.031, 0.462], [0.02, 0.43], [0, 0.428]], { seg: 12, kind: 'metal', color: 'iron', snow: 0, crease: 0.7 }); // prettier-ignore
        if (k.d)
          for (const y of [0.12, 0.33]) k.cyl(0.0165, 0.0165, 0.012, { at: [0, y, 0], seg: 9, kind: 'metal', color: 'brass', snow: 0 });
        flame(k, [0, 0.436, 0], 0.024, 'amber');
        flame(k, [0.007, 0.44, 0.005], 0.014, 'window');
      });
      if (i % 2 === 0)
        bunting(k, [x * 0.99, Y + 0.405, z * 0.99], [sin(a) * 0.3, Y + TOP - 0.12, cos(a) * 0.3], {
          n: 15,
          sag: 0.13,
          size: 0.034,
          colors: ['signal', 'felt', 'amber', 'turquoise'],
        });
    });
    k.tube(
      Array.from({ length: 20 }, (_, i) => [sin((i / 20) * TAU) * 0.3, Y + TOP - 0.11, cos((i / 20) * TAU) * 0.3]),
      0.009,
      { closed: true, steps: 40, seg: 6, kind: 'metal', color: 'goldLeaf', snow: 0 },
    );
    for (const s of [0, 1, 2]) k.tube([[sin((s / 3) * TAU) * 0.3, Y + TOP - 0.11, cos((s / 3) * TAU) * 0.3], [0, Y + TOP + 0.03, 0]], 0.0028, { straight: true, steps: 1, seg: 4, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    k.cyl(0.004, 0.004, 0.42, { at: [0, Y + TOP + 0.22, 0], seg: 5, kind: 'metal', color: 'iron', snow: 0 });
    // the way in
    for (const s of [-1, 1]) {
      k.at([s * 0.33, Y, 1.44], null, () => {
        k.box(0.046, 0.5, 0.046, { at: [0, 0.25, 0], bevel: 0.006, kind: 'wood', color: 'cedarwood', snow: 0 });
        k.box(0.066, 0.03, 0.066, { at: [0, 0.015, 0], bevel: 0.005, kind: 'wood', color: 'walnut', snow: 0 });
        k.ball(0.028, { at: [0, 0.522, 0], sub: 2, kind: 'metal', color: 'goldLeaf', snow: 0 });
      });
    }
    k.at([0, Y + 0.5, 1.44], null, () => {
      k.box(0.72, 0.135, 0.022, { bevel: 0.005, kind: 'wood', color: 'walnut', snow: 0 });
      for (const s of [-1, 1])
        k.quad(0.69, 0.118, {
          at: [0, 0, s * 0.0116],
          rot: [0, s > 0 ? 0 : PI, 0],
          kind: 'skin',
          color: 'barn',
          rough: 0.5,
          glow: 0.16,
          snow: 0,
          ink: ctx.ink.region('arch'),
        });
      if (k.d)
        for (let i = 0; i < 17; i++)
          for (const s of [-1, 1])
            k.ball(0.0062, { at: [(i / 16 - 0.5) * 0.7, s * 0.0655, -0.012], sub: 1, kind: 'neon', color: 'lantern', snow: 0 });
    });
    // bales with children on them, along the curb
    const kids = [0.62, 0.98, 1.7, 2.12, 2.6, 3.72, 4.1, 4.62, 5.35, 5.68];
    kids.forEach((a, i) => {
      spot(k, sin(a) * 1.55, cos(a) * 1.55, a + PI, () => {
        bale(k, { w: 0.24, h: 0.1, d: 0.11, color: i % 2 ? 'straw' : 'strawDark' });
        const two = i % 3 !== 1;
        for (let j = 0; j < (two ? 2 : 1); j++) {
          const small = (i + j) % 3 !== 0;
          soul(k, {
            at: [two ? (j - 0.5) * 0.105 : 0, 0, 0.012],
            h: (R() - 0.5) * 0.5,
            seed: 400 + i * 3 + j,
            as: i % 2 ? 'western' : 'winter',
            scale: small ? 0.7 : 1,
            move: R() < 0.4 ? 'sitcheer' : 'sit',
            o: { h: small ? 0.145 : 0.105, seed: R() },
            t: R() * 9,
            rank: 0.5,
          });
        }
      });
    });
    // the wagon on which the band has its place
    spot(k, WAGON[0], WAGON[1], WAGON[2], () => {
      k.box(0.6, 0.016, 0.26, { at: [0, 0.085, 0], bevel: 0.003, kind: 'wood', color: 'board', snow: 0 });
      k.box(0.61, 0.04, 0.012, { at: [0, 0.1, -0.132], bevel: 0.003, kind: 'wood', color: 'signal', snow: 0 });
      for (const x of [-0.2, 0.2]) {
        k.box(0.03, 0.03, 0.26, { at: [x, 0.062, 0], kind: 'wood', color: 'walnut', snow: 0 });
        for (const z of [-0.15, 0.15]) {
          k.at([x, 0.062, z], [PI / 2, 0, 0], () => {
            k.tube(
              Array.from({ length: 18 }, (_, i) => [sin((i / 18) * TAU) * 0.054, 0, cos((i / 18) * TAU) * 0.054]),
              0.0062,
              { closed: true, steps: 26, seg: 6, kind: 'wood', color: 'goldLeaf', snow: 0 },
            );
            if (k.d)
              for (let i = 0; i < 4; i++)
                k.box(0.104, 0.005, 0.006, { rot: [0, (i / 4) * PI, 0], kind: 'wood', color: 'goldLeaf', bevel: 0, snow: 0 });
            k.cyl(0.012, 0.012, 0.02, { seg: 9, kind: 'metal', color: 'iron', snow: 0 });
          });
        }
      }
      // the tall one stands by itself: a bass
      k.at([0.2, 0.093, 0.01], [-0.12, 0.2, 0], () => bass(k));
    });
    bake(k, {
      house: 1,
      lamps: TORCH.filter((_, i) => k.d === 2 || i % 2 === 0).map((a) => ({
        at: [sin(a) * 1.5, Y + 0.45, cos(a) * 1.5],
        color: 'amber',
        power: 0.5,
        radius: 0.6,
      })),
    });
  },

  setup(ctx, h) {
    const western = (o) => ({ as: 'western', ...o }),
      people = [
        ...HORSES.map((q) => horse(q)),
        // whoever rides
        western({
          seed: 421,
          hat: 'cowboy',
          hatColor: 'felt',
          top: 'shirt',
          topColor: 'signal',
          trim: 'goldLeaf',
          legColor: 'felt',
          footColor: 'signal',
          scarf: '',
          carry: reins(0.12),
        }),
        western({
          seed: 422,
          hat: '',
          locks: 'braids',
          beard: '',
          top: 'shirt',
          topColor: 'turquoise',
          legColor: 'ink',
          footColor: 'amber',
          carry: banner(),
        }),
        western({
          seed: 423,
          hat: 'cowboy',
          hatColor: 'wine',
          beard: '',
          locks: 'long',
          top: 'shirt',
          topColor: 'wine',
          legColor: 'wine',
          footColor: 'felt',
        }),
        western({ seed: 424, hat: '', beard: 'moustache', locks: 'short', top: 'vest', topColor: 'amber', legColor: 'denim', carry: HAT }),
        western({
          seed: 425,
          hat: 'cowboy',
          hatColor: 'ink',
          top: 'shirt',
          topColor: 'felt',
          legColor: 'ink',
          scarf: 'signal',
          carry: loop(0.15, 0.62),
        }),
        // and whoever does not
        western({
          seed: 426,
          hat: 'cowboy',
          hatColor: 'signal',
          beard: '',
          locks: 'curls',
          top: 'coat',
          topColor: 'signal',
          trim: 'goldLeaf',
          legColor: 'felt',
          footColor: 'ink',
        }),
        western({
          seed: 427,
          hat: 'cowboy',
          hatColor: 'felt',
          beard: '',
          locks: 'long',
          top: 'shirt',
          topColor: 'denim',
          legColor: 'canvasDark',
          carry: loop(0.17, 0),
        }),
        {
          seed: 428,
          as: 'plain',
          hat: '',
          locks: 'bun',
          beard: '',
          top: 'shirt',
          topColor: 'goldLeaf',
          legColor: 'goldLeaf',
          feet: 'boots',
          footColor: 'goldLeaf',
          scarf: '',
          glasses: false,
          carry: WRAP,
        },
        { seed: 431, as: 'band', hat: 'cowboy', hatColor: 'canvasDark', beard: 'full', carry: fiddle() },
        { seed: 432, as: 'band', hat: '', beard: '', locks: 'braids', topColor: 'crimson', carry: guitar({ color: 'board' }) },
        { seed: 433, as: 'band', hat: 'cowboy', hatColor: 'ink', topColor: 'denim' },
        { seed: 434, as: 'band', hat: 'cap', hatColor: 'signal', topColor: 'amber', carry: spoons() },
      ].map((p, i) => (i < N ? p : faced(p)));
    const members = [
      ...people,
      ribbon({ long: 2.34, wide: 0.085, fold: 0.3, screw: 5, color: 'signal', n: 10, taper: 0 }),
      ribbon({ long: 1.9, wide: 0.085, fold: 0.3, screw: -4, color: 'crimson', n: 9, taper: 0 }),
      ribbon({ long: 0.62, wide: 0.034, color: 'felt', n: 7 }),
      ribbon({ long: 0.62, wide: 0.034, color: 'signal', n: 7 }),
    ];
    const cast = h.folk(members, { faces: 4 }),
      own = members.map((_, i) => ({ seed: (i * 0.618) % 1, k: 1, rear: 0 })),
      sand = new Spray(ctx, h, { most: 220, shape: 'grain' }),
      beams = new Beams(ctx, h, 4, { haze: 0.8 }),
      lead = h.spot({ at: [0.5, Y + 1.7, 0.4], to: [0, Y, -1], color: 'canvas', power: 0.95, angle: 0.2, soft: 0.5, reach: 5 }),
      up = h.spot({ at: [-0.9, Y + 1.5, 0.9], to: [0, Y + 0.8, 0], color: 'lantern', power: 1.5, angle: 0.24, soft: 0.6, reach: 4 }),
      mid = h.spot({ at: [0.1, Y + 1.75, 0.2], to: [0, Y, 0], color: 'lantern', power: 0.8, angle: 0.75, soft: 0.9, reach: 4 }),
      fire = [0.9, PI, -0.9].map((a) => h.spot({ at: [sin(a) * 1.44, Y + 0.5, cos(a) * 1.44], color: 'amber', power: 0.7, reach: 1.15 }));

    let way = 0, //     laps of the first horse
      pace = 1,
      hurry = 0, //     somebody has asked for more
      strides = 0,
      drop = 0, //      how far she has let herself fall
      fall = 0,
      big = 0, //       the loop
      music = 3,
      hoofs = 0;
    const LAP = TAU * RING;
    const lookAt = { x: 0, z: 0 },
      hands = [[0, 0, 0], [0, 0, 0]]; // prettier-ignore
    const roman = h.touch({
      id: 'dome-roman',
      name: 'Two horses, one rider',
      meaning: 'One boot on each. Nobody has ever told them that this is difficult.',
      at: [0, Y + 0.3, RING],
      r: 0.2,
      focus: { dist: 2.6, el: 0.42 },
      act: () => {
        hurry = 5;
        h.play('whoop', { at: [lookAt.x, Y + 0.3, lookAt.z], gain: 0.9 });
        h.play('gallop', { at: [lookAt.x, Y, lookAt.z], gain: 0.9 });
        ctx.dome.crowd.cheer(0.8);
      },
    });
    h.touch({
      id: 'dome-silk',
      name: 'Up on the silk',
      meaning: 'She came down once, for lunch. The hall holds its breath so that she does not have to.',
      at: [SILK[0], Y + 0.9, SILK[1]],
      r: 0.17,
      focus: { dist: 2.2, el: 0.22, az: 0.2 },
      act: () => {
        if (fall > 0) return;
        fall = 4.2;
        ctx.dome.board(['AAAH'], 2);
        ctx.dome.crowd.cheer(1);
        h.play('whoosh', { at: [0, Y + 0.9, 0], gain: 0.6 });
      },
    });
    h.touch({
      id: 'dome-roper',
      name: 'The roper',
      meaning: 'The rope does exactly what it is told. The horses take that as a suggestion.',
      at: [ROPERS[0], Y + 0.12, ROPERS[1]],
      r: 0.15,
      focus: { dist: 1.7, el: 0.4, az: 0.4 },
      act: () => {
        big = 4;
        h.play('rope', { at: [ROPERS[0], Y + 0.2, ROPERS[1]], gain: 0.9 });
      },
    });

    const P = { x: 0, y: Y, z: 0, h: 0, lean: 0, tip: 0, move: null, t: 0, o: null, scale: 1 },
      put = (i, x, y, z, turn, move, t, lean = 0, tip = 0) => {
        P.x = x;
        P.y = y;
        P.z = z;
        P.h = turn;
        P.move = move;
        P.t = t;
        P.o = own[i];
        P.lean = lean;
        P.tip = tip;
        cast.put(i, P);
      };
    /** Where the saddles are, once the horses have been put: x, y, z and heading of each. */
    const seats = HORSES.map(() => ({ p: [0, 0, 0], h: 0, lean: 0, air: 0, x: 0, z: 0 }));
    const beam = { at: null, to: [0, 0, 0], color: 'canvas', power: 0.6, angle: 0.09, long: 0 };

    const ridesTwo = (b, t, o) => {
      crouch(b, 0.026 + 0.012 * sin(t * TAU), 0);
      leg(b, 'L', b.legL.rx * -1, b.shinL.rx, 0.36);
      leg(b, 'R', b.legR.rx * -1, b.shinR.rx, 0.36);
      b.chest.rx = 0.16 + 0.05 * sin(t * TAU + 1);
      b.head.rx = -0.12;
      reach(b, 'L', 0.05, 0.235 + 0.008 * sin(t * TAU), 0.12, { out: 0.8, down: 1, back: 0.4 });
      if (o.k > 0.5) arm(b, 'R', 2.45, 0.25, 0.25 + 0.2 * sin(t * 3));
      else reach(b, 'R', -0.05, 0.235 + 0.008 * sin(t * TAU + 0.6), 0.12, { out: 0.8, down: 1, back: 0.4 });
    };
    const stands = (b, t) => {
      crouch(b, 0.028 + 0.013 * sin(t * TAU), 0.1);
      b.chest.rx = 0.1 + 0.05 * sin(t * TAU + 1);
      b.chest.rz = 0.06 * sin(t * 0.9);
      arm(b, 'L', 1.35 + 0.15 * sin(t * 1.7), 0.2, 0.2);
      b.tool.rx = -0.32;
      reach(b, 'R', -0.066, 0.3, 0.012, { out: 1, down: 0.8, back: 0.5 });
    };
    const kneels = (b, t) => {
      // one knee on the saddle, one leg in the air behind, and both arms wide
      b.hips.y = -0.098 + 0.006 * sin(t * TAU);
      b.hips.rx = 0.42;
      leg(b, 'L', -0.42 + 0.06, 1.62, 0.02);
      leg(b, 'R', -1.5, 0.12, 0.06);
      b.chest.rx = -0.3;
      b.head.rx = -0.3;
      arm(b, 'L', 1.5 + 0.12 * sin(t * 1.3), 0.3, 0.12);
      arm(b, 'R', 1.5 - 0.12 * sin(t * 1.3), 0.3, 0.12);
    };
    const backwards = (b, t, o) => {
      MOVES.ride(b, t, { k: 0.9 });
      arm(b, 'L', 0.3, -0.45, 0.2);
      arm(b, 'R', 2.45, 0.1, 0.3);
      b.foreR.rz = 0.5 * sin(t * 5.2 + o.seed);
      b.head.ry = 0.3 * sin(t * 0.7);
    };
    const ropes = (b, t) => {
      MOVES.ride(b, t, { k: 0.9 });
      b.tool.rx = 0.24 * sin(t * 6.4);
      b.tool.rz = 0.24 * cos(t * 6.4);
      b.tool.x = -0.02 + 0.03 * cos(t * 6.4);
      b.tool.z = 0.03 * sin(t * 6.4);
      reach(b, 'R', -0.052 + 0.022 * cos(t * 6.4), 0.46, 0.022 * sin(t * 6.4), { out: 1, down: 0.3, back: 0.4 });
      b.head.rx = -0.12;
    };
    const presents = (b, t, o) => {
      breathe(b, t, o.seed);
      const u = 0.5 + 0.5 * sin(t * 0.8);
      arm(b, 'L', 0.5 + 1.5 * u, 0.5, 0.25);
      arm(b, 'R', 0.5 + 1.5 * (1 - u), 0.5, 0.25);
      b.chest.rx = -0.06;
      b.head.rx = -0.1;
    };
    /** She keeps it going round her, up and down, and when somebody asks she jumps through. */
    const twirls = (b, t, o) => {
      const e = o.big,
        q = 0.5 + 0.5 * sin(t * 1.6),
        hop = abs(sin(t * 4.2)) * e;
      b.root.y = 0;
      b.hips.y = 0.05 * hop;
      leg(b, 'L', 0.25 * hop, 0.5 * hop, 0.05);
      leg(b, 'R', 0.25 * hop, 0.5 * hop, 0.05);
      const s = 1 + 0.45 * e;
      b.tool.sx = b.tool.sz = s;
      b.tool.y = (0.05 + 0.27 * q) * (1 - e) + e * 0.2;
      b.tool.rx = 0.12 * sin(t * 8) * (1 - e) + e * 1.35;
      b.tool.rz = 0.12 * cos(t * 8);
      b.tool.z = e * (0.13 - 0.26 * (0.5 + 0.5 * sin(t * 4.2 + 0.8)));
      reach(b, 'R', -0.07, min(0.44, 0.16 + b.tool.y * 0.75), 0.07, { out: 1, down: 0.8, back: 0.3 });
      arm(b, 'L', 0.9 + 0.2 * sin(t * 1.1), 0.2, 0.3);
      b.head.rx = 0.1 - 0.2 * e;
    };
    /** Wrapped in silk by one knee, head down, arms open. */
    const hangs = (b, t) => {
      b.root.rx = PI + 0.12 * sin(t * 0.5);
      b.root.y = 0.24;
      b.root.z = 0;
      leg(b, 'L', 0.12, 0.05, 0.02);
      leg(b, 'R', 0.95 + 0.2 * sin(t * 0.4), 1.75, 0.35);
      b.chest.rx = -0.42;
      b.head.rx = -0.4;
      arm(b, 'L', 1.9 + 0.2 * sin(t * 0.7), 0.2, 0.15);
      arm(b, 'R', 1.9 + 0.2 * sin(t * 0.7 + 1.3), 0.2, 0.15);
    };
    const plucks = (b, t, o) => {
      breathe(b, t, o.seed);
      b.hips.x = 0.008 * sin(t * PI);
      reach(b, 'L', 0.075, 0.385, 0.05, { out: 1, down: 0.6, back: 0 });
      reach(b, 'R', 0.03 + 0.012 * sin(t * TAU), 0.2, 0.085, { out: 0.8, down: 0.8, back: 0.2 });
      b.head.rz = 0.12 * sin(t * PI);
    };
    const taps = (b, t, o) => {
      breathe(b, t, o.seed);
      const u = abs(sin(t * TAU));
      b.root.y = 0.012 * abs(sin(t * PI));
      leg(b, 'R', 0.2 * abs(sin(t * PI)), 0.4 * abs(sin(t * PI)), 0.03);
      reach(b, 'L', 0.035, 0.225 + 0.02 * u, 0.1, { out: 0.8, down: 1, back: 0.3 });
      reach(b, 'R', -0.02, 0.25 - 0.02 * u, 0.1, { out: 0.8, down: 1, back: 0.3 });
    };

    return {
      enter() {
        music = 1.2;
        h.play('applause', { gain: 0.5 });
      },
      tap(q) {
        if (hypot(q[0], q[2]) > CURB) return false;
        hurry = 4.5;
        h.play('gallop', { at: q, gain: 0.8 });
        h.play('whoop', { at: q, gain: 0.6 });
        ctx.dome.crowd.cheer(0.6);
        sand.burst({
          at: [q[0], Y + 0.02, q[2]],
          n: 18,
          go: [0, 0.6, 0],
          spread: 0.3,
          area: 0.05,
          color: ['sand', 'straw'],
          size: 0.0075,
          life: 0.8,
          fall: 2.4,
        });
        return true;
      },
      update(dt, t) {
        const calm = ctx.calm;
        hurry = max(0, hurry - dt);
        pace += ((calm ? 0.62 : hurry ? 1.32 : 1) - pace) * min(1, dt * 1.6);
        const speed = 1.02 * pace;
        way += (dt * speed) / LAP;
        strides += (dt * speed) / 0.62;
        music -= dt;
        if (music < 0) {
          music = 9 + 5 * sin(t);
          h.play('guitar', { at: [WAGON[0], Y + 0.3, WAGON[1]], gain: 0.6, rate: 1.25 }); // the fiddler plays along
        }
        if (strides - hoofs > 3) {
          hoofs = strides;
          const s = seats[floor(strides) % N];
          h.play('gallop', { at: s.p, gain: 0.5 });
        }

        // ---- the horses ------------------------------------------------------------------------------
        for (let i = 0; i < N; i++) {
          const q = HORSES[i],
            a = -(way + q.s) * TAU, // they go round against the clock, seen from above
            s = seats[i],
            o = own[i];
          let d = (((FENCE - a) % TAU) + TAU + PI) % TAU;
          d = (d - PI) * q.r; //      how far past the fence, along the track (a falls)
          const e = max(0, 1 - (d / 0.36) ** 2), // over the fence in one stride
            r = q.r + 0.02 * sin(way * 9 + i * 2);
          s.air = e;
          s.x = sin(a) * r;
          s.z = cos(a) * r;
          s.h = a - PI / 2;
          s.lean = -0.13 * pace; // into the turn
          o.k = 1;
          const phase = strides + q.s * 7.3 + (i === 1 ? 0.03 : 0);
          put(i, s.x, Y + 0.115 * e, s.z, s.h, gallop, phase, s.lean, -0.42 * (d < 0 ? 1 : -1) * e * (1 - e) * 1.6);
          cast.where(i, 'chest', SADDLE, s.p);
          s.t = phase;
          // sand flies where the hind feet have pushed off
          const beat = floor(phase);
          if (beat !== s.beat) {
            s.beat = beat;
            if (e < 0.1) sand.burst({ at: [s.x + sin(s.h) * -0.08, Y + 0.008, s.z + cos(s.h) * -0.08], n: 4, go: [sin(s.h) * -0.35, 0.42, cos(s.h) * -0.35], spread: 0.16, area: 0.03, color: ['sand', 'straw', 'path'], size: 0.0058, life: 0.55, fall: 2.6 }); // prettier-ignore
          }
        }
        const A = seats[0],
          B = seats[1];
        lookAt.x = (A.x + B.x) / 2;
        lookAt.z = (A.z + B.z) / 2;
        h.follow(roman, lookAt.x, Y + 0.3, lookAt.z);
        own[ROMAN].k = hurry ? 1 : 0;
        put(ROMAN, lookAt.x, (A.p[1] + B.p[1]) / 2 - 0.004, lookAt.z, A.h, ridesTwo, A.t, -0.05);
        const on = (i, s, move, dy, turn = 0, t0 = s.t, back = 0) =>
          put(i, s.p[0] - sin(s.h) * back, s.p[1] + dy, s.p[2] - cos(s.h) * back, s.h + turn, move, t0, turn ? -s.lean : s.lean);
        on(BANNER, seats[2], stands, 0);
        on(KNEELS, seats[3], kneels, 0);
        cast.where(KNEELS, 'foreL', FIST[0], hands[0]);
        cast.where(KNEELS, 'foreR', FIST[1], hands[1]);
        on(BACKWARDS, seats[4], backwards, -0.165 * INSIDE, PI);
        on(LASSO, seats[5], ropes, -0.165 * INSIDE);
        // two ribbons from her hands
        for (const j of [0, 1]) {
          own[TAILS + j].k = 0.24;
          own[TAILS + j].long = 1.2;
          put(TAILS + j, ...hands[j], seats[3].h, waves, t * 8, 0, 1.36);
        }

        // ---- in the middle ---------------------------------------------------------------------------
        const seen = Math.atan2(lookAt.x, lookAt.z);
        put(HOST, 0, Y + 0.062, 0, seen, presents, t);
        big = max(0, big - dt);
        const e = own[ROPER];
        e.big = (e.big ?? 0) + ((big > 0 ? 1 : 0) - (e.big ?? 0)) * min(1, dt * 4);
        put(ROPER, ROPERS[0], Y, ROPERS[1], 0.5 + 0.3 * sin(t * 0.2), twirls, t);
        // the band
        const c = cos(WAGON[2]),
          d = sin(WAGON[2]),
          beats = t * 2.05 * (calm ? 0.7 : 1),
          w = (i, x, z, move, turn) =>
            put(
              BAND + i,
              WAGON[0] + (c * x + d * z) * INSIDE,
              Y + 0.093 * INSIDE,
              WAGON[1] + (-d * x + c * z) * INSIDE,
              WAGON[2] + turn,
              move,
              beats,
            );
        w(0, -0.2, 0.05, bow, 0.15 + 0.1 * sin(t * 0.3));
        w(1, -0.055, 0.02, strum, 0);
        w(2, 0.135, -0.03, plucks, -0.2);
        w(3, 0.27, 0.06, taps, -0.35);

        // ---- and above -------------------------------------------------------------------------------
        fall = max(0, fall - dt);
        drop += ((fall > 0 ? (fall > 2.2 ? 0.4 : 0.26 * (fall / 2.2)) : 0) - drop) * min(1, dt * (fall > 3.4 ? 11 : 2));
        const spin = t * (calm ? 0.35 : 0.8) + drop * 6,
          swing = 0.05 * sin(t * 0.9),
          y = 0.86 - drop + 0.03 * sin(t * 0.31);
        put(AERIAL, SILK[0] + swing * 0.55, Y + y, SILK[1], spin, hangs, t);
        for (const i of [0, 1]) {
          const o = own[SILKS + i];
          o.k = 0.035 + 0.05 * i;
          o.long = 2.2;
          o.side = swing * 0.12 * (i ? 1 : 0.6);
          put(SILKS + i, SILK[0] + (i ? 0.012 : -0.012), Y + TOP, SILK[1], spin * 0.5 + i * 1.2, waves, t * 1.7 + i * 2);
        }
        sand.update();

        // ---- lamps -----------------------------------------------------------------------------------
        lead.set({ to: [lookAt.x, Y + 0.2, lookAt.z] });
        up.set({ to: [0, Y + y, 0] });
        fire.forEach((f, i) =>
          f.set({ power: 0.72 * (0.86 + 0.14 * sin(t * (7.1 + i) + i) * sin(t * 3.1 + i * 2)) * (1 + 0.4 * min(1, hurry)) }),
        );
        mid.set({ power: 0.8 });
        beam.color = 'canvas';
        beam.at = FAR;
        beam.angle = 0.1;
        beam.power = 0.42;
        beam.to[0] = lookAt.x;
        beam.to[1] = Y;
        beam.to[2] = lookAt.z;
        beams.set(0, beam);
        beam.color = 'lantern';
        beam.at = SIDE;
        beam.angle = 0.075;
        beam.to[0] = 0;
        beam.to[1] = Y + y;
        beam.to[2] = 0;
        beam.long = 2.4;
        beams.set(1, beam);
        beam.long = 0;
        beam.at = HIGH;
        beam.color = 'signal';
        beam.angle = 0.2;
        beam.power = 0.22;
        beam.to[1] = Y;
        beams.set(2, beam);
        beam.color = 'amber';
        beam.at = FAR2;
        beam.angle = 0.1;
        beam.power = 0.34;
        beam.to[0] = seats[2].x;
        beam.to[2] = seats[2].z;
        beams.set(3, beam);
      },
    };
  },
};
const TORCH = Array.from({ length: 12 }, (_, i) => (i + 0.5) * (TAU / 12)),
  WAGON = [0.86, 1.2, PI + 0.55],
  ROPERS = [0.38, 0.4],
  FIST = [[0.066, 0.178, 0], [-0.066, 0.178, 0]], // prettier-ignore
  FAR = [0.5, Y + 1.9, 0.6],
  FAR2 = [-0.7, Y + 1.9, 0.4],
  SIDE = [-0.9, Y + 1.5, 0.9],
  HIGH = [0, Y + 1.9, 0];
/** Two lines from the fists to the horses' mouths. */
const reins = (wide) => ({
  root: (k, b) => {
    for (const s of [-1, 1]) k.tube([[s * 0.05, 0.236, 0.13], [s * wide * 0.8, 0.13, 0.2], [s * wide, 0.05, 0.3]], 0.0022, { steps: 6, seg: 4, kind: 'leather', color: 'leatherDark', snow: 0, ...b }); // prettier-ignore
  },
});
const banner = () => ({
  tool: (k, b) => {
    k.cyl(0.0048, 0.0048, 0.62, { at: [-0.066, 0.42, 0.012], seg: 7, kind: 'wood', color: 'goldLeaf', snow: 0, ...b });
    k.ball(0.011, { at: [-0.066, 0.735, 0.012], sub: 1, kind: 'metal', color: 'goldLeaf', snow: 0, ...b });
    k.sheet((u, v) => [-0.066 + 0.016 * sin(u * 7.2) * u, 0.7 - 0.2 * v - 0.03 * u * u, 0.008 - 0.31 * u + 0.004 * v], 16, 6, { kind: 'cloth', two: true, snow: 0, tint: (x, y, z) => (abs(((0.7 - y - 0.03 * ((0.008 - z) / 0.31) ** 2) / 0.2) - 0.5) < 0.18 ? 'felt' : 'signal'), ...b }); // prettier-ignore
  },
});
/** One turn round the waist and two round the knee: that is all that holds her. */
const turn = (k, b, r, x, y, thick) =>
  k.tube(
    Array.from({ length: 10 }, (_, i) => [
      x + sin((i / 10) * TAU) * r,
      y + 0.2 * r * sin((i / 10) * TAU + 1),
      cos((i / 10) * TAU) * r * 0.86,
    ]),
    thick,
    { closed: true, steps: 20, seg: 6, kind: 'cloth', color: 'signal', snow: 0, ...b },
  );
const WRAP = {
  hips: (k, b) => turn(k, b, 0.048, 0, 0.206, 0.0085),
  shinL: (k, b) => {
    for (const y of [0.088, 0.064]) turn(k, b, 0.027, 0.027, y, 0.0065);
  },
};
const HAT = { foreR: (k, b) => k.lathe([[0.062, 0.006], [0.034, 0], [0.028, 0.04], [0, 0.044]], { at: [-0.066, 0.165, 0.01], rot: [2.6, 0, 0.2], seg: 16, crease: 0.9, two: true, kind: 'cloth', color: 'canvasDark', snow: 0, ...b }) }; // prettier-ignore
const spoons = () => ({
  foreL: (k, b) => k.box(0.012, 0.075, 0.004, { at: [0.066, 0.17, 0.03], rot: [1.3, 0, 0], kind: 'metal', color: 'silver', snow: 0, ...b }),
  foreR: (k, b) =>
    k.box(0.012, 0.075, 0.004, { at: [-0.066, 0.17, 0.03], rot: [1.3, 0, 0], kind: 'metal', color: 'silver', snow: 0, ...b }),
});
/** Taller than whoever plays it. */
function bass(k) {
  const wood = { kind: 'wood', color: 'cedarwood', rough: 0.35, snow: 0 };
  const out = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * TAU,
      y = -cos(a),
      x = sin(a);
    return [x * 0.068 * (1 - 0.24 * Math.exp(-((y - 0.1) ** 2) * 11) - 0.16 * max(0, y)), 0.13 + y * 0.115];
  });
  k.extrude(out, 0.05, { smooth: true, bevel: k.d === 2 ? 0.003 : 0, ...wood });
  k.box(0.016, 0.24, 0.012, { at: [0, 0.35, 0.026], ...wood, color: 'ink' });
  k.box(0.02, 0.05, 0.016, { at: [0, 0.485, 0.022], ...wood });
  if (k.d)
    for (const s of [-1.5, -0.5, 0.5, 1.5])
      k.box(0.0014, 0.38, 0.0014, { at: [s * 0.0034, 0.27, 0.036], kind: 'metal', color: 'silver', bevel: 0, snow: 0 });
}
