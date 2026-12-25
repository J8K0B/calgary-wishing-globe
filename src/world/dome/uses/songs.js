// A songwriters' room. The whole bowl is dark but for one lamp, and in its light are a rug, a stool, a guitar and a piano that somebody's aunt has given away. A few
// tables with candles, a couch, and one chair that is still free. It is the same hall in which eighteen thousand sing along, and one can hear a page being turned.
//
// The evening goes: a song, the last line, two seconds in which nobody breathes, then they clap, she tunes the low string, and there is another one.
import { HAND, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { rng, TAU } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { FLOOR, INSIDE } from '../shape.js';
import { bake, boards, mix, spot } from './kitchen/craft.js';
import { faced, owned, put, soul } from './kitchen/people.js';
import { BENCH, TABLE, bench, candle, chair, mug } from './kitchen/pantry.js';
import { guitar, piano, play, stand, strum } from './lib/band.js';
import { Beams } from './lib/beams.js';
import { dog } from './lib/dog.js';
import { arm, breathe, leg, reach } from './lib/moves.js';
import { crisp } from './lib/stage.js';

const { sin, cos, PI, min, max, abs, atan2, hypot, floor } = Math,
  Y = FLOOR.y,
  UP = 0.05, //                the little stage
  C = [0, -0.3], //            its middle
  HER = [-0.03, -0.2], //      where she sits
  STOOL = 0.128,
  KEYS = [0.17, -0.45, 1.86], // the pianist: x, z, heading
  LAMP = [-0.235, -0.43],
  GLOW = [LAMP[0], Y + UP + 0.275, LAMP[1]],
  FREE = [0.06, 0.36]; //      the chair that is still free

/** The tables: angle round the stage, how far, and who sits there: angles off the line to the stage. */
const TABLES = [
  [-0.62, 0.8, [-0.62, 0.55]],
  [0.68, 0.8, [-0.55, 0.62]],
  [1.72, 0.86, [-0.6, 0.6]],
  [-1.15, 1.14, [-0.75, 0, 0.7]],
  [-0.38, 1.24, [-0.8, 0, 0.75]],
  [0.36, 1.22, [-0.7, 0.05, 0.8]],
  [1.14, 1.16, [-0.7, 0.1, 0.75]],
];
const place = ([a, r]) => [C[0] + sin(a) * r, C[1] + cos(a) * r],
  toward = (x, z) => atan2(HER[0] - x, HER[1] - z);
/** Everybody who sits at a table: [x, z, heading, table] */
const GUESTS = TABLES.flatMap((t, i) => {
  const [x, z] = place(t);
  return t[2].map((q) => {
    const a = t[0] + q * 1.25,
      px = x + sin(a) * 0.115,
      pz = z + cos(a) * 0.115;
    return [px, pz, toward(px, pz) + (px > 0 ? -0.12 : 0.12), i];
  });
});
const NEAR = GUESTS.map((_, i) => i).filter((i) => GUESTS[i][3] < 5), // these clap; the others sit in the dark and are drawn into the room
  FAR = GUESTS.map((_, i) => i).filter((i) => !NEAR.includes(i));
const guestLook = (i) => ({
  seed: 300 + i * 7,
  as: ['plain', 'winter', 'western', 'plain'][i % 4],
  hat: ['', 'toque', '', 'cowboy', ''][i % 5],
  hands: undefined,
});

const LINES = [
  'The river wears its winter coat,',
  'the bridge has pulled its collar high,',
  'and I have got one mitten left',
  'and half a moon to see me by.',
];

export default {
  id: 'songs',
  house: 0,
  crowd: 0.02,
  rise: true,
  board: [' '],
  ink: 1024,

  write(ctx) {
    ctx.ink.region('rug', 512, 384, (c, { w, h }) => {
      const red = css('oxblood'),
        cream = '#d9c39a',
        blue = '#1d2c46',
        gold = '#b98232';
      c.fillStyle = blue;
      c.fillRect(0, 0, w, h);
      c.fillStyle = cream;
      c.fillRect(16, 16, w - 32, h - 32);
      c.fillStyle = red;
      c.fillRect(24, 24, w - 48, h - 48);
      // a border of ears of wheat, then the field with a horseshoe and snow
      const ear = (x, y, a, s) => {
        c.save();
        c.translate(x, y);
        c.rotate(a);
        c.fillStyle = gold;
        for (let i = 0; i < 4; i++)
          for (const e of [-1, 1]) {
            c.beginPath();
            c.ellipse(e * 4.2 * s, -i * 6 * s, 2.3 * s, 5 * s, e * 0.55, 0, TAU);
            c.fill();
          }
        c.beginPath();
        c.ellipse(0, -26 * s, 2.2 * s, 5.4 * s, 0, 0, TAU);
        c.fill();
        c.fillRect(-0.8 * s, 0, 1.6 * s, 11 * s);
        c.restore();
      };
      for (let x = 56; x < w - 40; x += 40) (ear(x, 52, 0, 0.72), ear(x, h - 52, PI, 0.72));
      for (let y = 100; y < h - 80; y += 40) (ear(52, y + 14, -PI / 2, 0.72), ear(w - 52, y - 2, PI / 2, 0.72));
      c.strokeStyle = cream;
      c.lineWidth = 4;
      c.strokeRect(80, 80, w - 160, h - 160);
      c.fillStyle = blue;
      c.fillRect(90, 90, w - 180, h - 180);
      const star = (x, y, r, tone) => {
        c.strokeStyle = tone;
        c.lineWidth = r * 0.16;
        c.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU,
            X = sin(a),
            Z = cos(a);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + X * r, y + Z * r);
          for (const e of [-0.5, 0.5]) {
            c.moveTo(x + X * r * 0.62, y + Z * r * 0.62);
            c.lineTo(x + sin(a + e) * r * 0.92, y + cos(a + e) * r * 0.92);
          }
          c.stroke();
        }
      };
      for (const [x, y] of [[130, 130], [w - 130, 130], [130, h - 130], [w - 130, h - 130]]) star(x, y, 26, cream); // prettier-ignore
      for (let x = 184; x < w - 150; x += 36) for (const y of [118, h - 118]) star(x, y, 11, gold);
      c.strokeStyle = red;
      c.lineWidth = 30;
      c.lineCap = 'butt';
      c.beginPath();
      c.arc(w / 2, h / 2, 52, PI * 0.82, PI * 2.18, true);
      c.stroke();
      c.fillStyle = cream;
      for (let i = 0; i < 7; i++) {
        const a = PI * 0.82 - ((i + 0.5) / 7) * PI * 1.36 * 0.86 - 0.1;
        c.beginPath();
        c.arc(w / 2 + cos(a) * 52, h / 2 + sin(a) * 52, 4, 0, TAU);
        c.fill();
      }
      star(w / 2, h / 2, 24, gold);
    });
    ctx.ink.region('lines', 224, 288, (c, { w, h }) => {
      c.fillStyle = '#efe6cf';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(60,90,130,.28)';
      c.lineWidth = 1.4;
      for (let y = 40; y < h; y += 26) (c.beginPath(), c.moveTo(0, y), c.lineTo(w, y), c.stroke());
      c.fillStyle = '#1c2436';
      c.textBaseline = 'alphabetic';
      LINES.forEach((s, i) => {
        fitText(c, s, w * 0.84, 30, HAND, 600);
        c.fillText(s, w * 0.08, 62 + i * 52);
      });
      // a word that has been changed, and the ring of a cup
      c.strokeStyle = 'rgba(120,20,20,.8)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(w * 0.42, 268);
      c.bezierCurveTo(w * 0.5, 262, w * 0.55, 274, w * 0.66, 266);
      c.stroke();
      c.strokeStyle = 'rgba(110,70,30,.35)';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(w * 0.78, h * 0.84, 26, 0.3, TAU * 0.93);
      c.stroke();
    });
    ctx.ink.region('card', 160, 96, (c, { w, h }) => {
      c.fillStyle = '#f2ead8';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#23201c';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'for you', w * 0.8, h * 0.62, HAND, 700);
      c.fillText('for you', w / 2, h * 0.52);
    });
    ctx.ink.region('shh', 192, 256, (c, { w, h }) => {
      c.fillStyle = '#1b1d22';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#cdbb93';
      c.lineWidth = 5;
      c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#f0e6cf';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const [s, y, hi] of [
        ['Songs', 0.2, 0.2],
        ['tonight', 0.38, 0.17],
        ['Boots off,', 0.62, 0.12],
        ['please', 0.75, 0.12],
      ]) {
        // prettier-ignore
        fitText(c, s, w * 0.78, h * hi, HAND, 700);
        c.fillText(s, w / 2, h * y);
      }
    });
  },

  static(k, ctx) {
    crisp(k);
    const on = (x, z, turn, fn, y = UP) => k.at([x, Y + y, z], [0, turn, 0], fn, INSIDE),
      R = rng('songs');
    boards(k, {
      r: 1.7,
      w: 0.075,
      long: 0.9,
      color: 'walnut',
      dark: 'leatherDark',
      tones: 0.55,
      turn: 0.5,
      rough: 0.5,
      skip: (x, z) => hypot(x - C[0] * cos(0.5), z) < 0.12,
    });
    // the little stage, of older wood, with a brass edge
    k.at([C[0], UP, C[1]], null, () =>
      boards(k, { r: 0.5, w: 0.06, long: 0.5, color: 'cedarwood', dark: 'walnut', tones: 0.5, turn: 1.57, rough: 0.42, gs: 2.2 }),
    );
    k.cyl(0.5, 0.5, UP - 0.014, {
      at: [C[0], Y + UP / 2 - 0.006, C[1]],
      seg: 64,
      open: true,
      kind: 'wood',
      color: 'walnut',
      rough: 0.5,
      snow: 0,
    });
    if (k.d) k.cyl(0.502, 0.502, 0.007, { at: [C[0], Y + UP - 0.008, C[1]], seg: 64, open: true, kind: 'metal', color: 'brass', snow: 0 });
    k.at([C[0] - 0.02, Y + UP + 0.0022, C[1] + 0.07], [-PI / 2, 0, 0.14], () => {
      k.sheet((u, v) => [(u - 0.5) * 0.62, (v - 0.5) * 0.465, 0.0012 * sin(u * 23 + v * 9) * sin(v * 17)], 12, 9, {
        kind: 'cloth',
        color: 'oxblood',
        ink: ctx.ink.region('rug'),
        snow: 0,
        rough: 0.95,
      });
      if (k.d === 2) for (const s of [-1, 1]) for (let i = 0; i < 46; i++) k.box(0.0115 + 0.005 * R(), 0.0022, 0.0015, { at: [s * 0.3165, (i / 45 - 0.5) * 0.455, 0], rot: [0, 0, (R() - 0.5) * 0.4], kind: 'cloth', color: 'canvas', bevel: 0, snow: 0 }); // prettier-ignore
    });

    // the lamp
    on(LAMP[0], LAMP[1], 0.4, () => {
      k.lathe([[0.058, 0], [0.056, 0.007], [0.02, 0.014], [0.0055, 0.022], [0.0055, 0.46]], { seg: 18, kind: 'metal', color: 'brass', snow: 0, crease: 0.9 }); // prettier-ignore
      // the shade as it is when somebody has pulled the cord; the same with light in it hangs over it (setup)
      k.lathe([[0.096, 0.4305], [0.088, 0.4525], [0.0505, 0.5345], [0.049, 0.539]], { seg: 26, two: true, kind: 'cloth', color: 'rawhide', snow: 0, crease: 2 }); // prettier-ignore
      if (k.d === 2) {
        for (let i = 0; i < 44; i++) k.box(0.0018, 0.022, 0.0018, { at: [sin((i / 44) * TAU) * 0.0975, 0.42, cos((i / 44) * TAU) * 0.0975], kind: 'cloth', color: 'amber', bevel: 0, snow: 0 }); // prettier-ignore
        k.tube([[0.03, 0.455, 0.02], [0.031, 0.40, 0.021]], 0.0011, { straight: true, steps: 1, seg: 4, kind: 'metal', color: 'brass', snow: 0 }); // prettier-ignore
      }
    });
    // where she sits, what she sings into, and what she has written down
    on(HER[0], HER[1], 0, () => {
      k.cyl(0.036, 0.034, 0.012, { at: [0, STOOL - 0.006, 0], seg: 18, bevel: 0.003, kind: 'leather', color: 'oxblood', snow: 0 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + PI / 4;
        k.tube([[sin(a) * 0.02, STOOL - 0.01, cos(a) * 0.02], [sin(a) * 0.036, 0, cos(a) * 0.036]], 0.0042, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
      }
      if (k.d)
        k.tube(
          Array.from({ length: 9 }, (_, i) => [sin((i / 9) * TAU) * 0.03, 0.045, cos((i / 9) * TAU) * 0.03]),
          0.0028,
          { closed: true, steps: 18, seg: 5, kind: 'metal', color: 'brass', snow: 0 },
        );
    });
    on(HER[0] + 0.004, HER[1] + 0.082, 0, () => stand(k, { h: 0.27 }));
    on(HER[0] - 0.115, HER[1] + 0.05, 0.75 + PI, () => {
      const iron = { kind: 'metal', color: 'ink', snow: 0 };
      for (let i = 0; i < 3; i++) k.tube([[0, 0.05, 0], [sin((i / 3) * TAU) * 0.05, 0, cos((i / 3) * TAU) * 0.05]], 0.0026, { straight: true, steps: 1, seg: 5, ...iron }); // prettier-ignore
      k.cyl(0.0032, 0.0032, 0.19, { at: [0, 0.14, 0], seg: 6, ...iron });
      k.at([0, 0.245, 0], [-0.42, 0, 0], () => {
        k.box(0.14, 0.096, 0.003, { at: [0, 0, 0], ...iron });
        k.box(0.14, 0.004, 0.018, { at: [0, -0.047, 0.008], ...iron });
        if (k.d) for (const [x, q, id] of [[-0.031, 0.03, 'lines'], [0.034, -0.05, null]]) k.quad(0.064, 0.082, { at: [x, 0.001, 0.0026 + (id ? 0.0006 : 0)], rot: [0, 0, q], kind: 'paper', color: 'paper', snow: 0, ink: id ? ctx.ink.region('lines') : undefined }); // prettier-ignore
      });
    });
    on(HER[0] + 0.1, HER[1] - 0.02, 0.4, () => {
      // a cup of tea on an apple box
      k.box(0.09, 0.07, 0.07, { at: [0, 0.035, 0], bevel: 0.002, kind: 'wood', color: 'board', snow: 0 });
      k.at([0.012, 0.07, 0.006], null, () => mug(k, { color: 'riverBlue', r: 0.0125, h: 0.026 }));
      if (k.d) k.box(0.03, 0.005, 0.022, { at: [-0.022, 0.0725, -0.01], rot: [0, 0.5, 0], kind: 'leather', color: 'signal', snow: 0 });
    });
    // the piano from somebody's aunt
    on(KEYS[0], KEYS[1], KEYS[2], () => {
      piano(k, { color: 'walnut' });
      k.at([0, 0, -0.005], null, () => bench(k, 0.17, { y: BENCH, w: 0.075, color: 'walnut' }));
      k.at([0, 0.313, 0.185], null, () => {
        k.at([-0.15, 0, 0], null, () => candle(k, { h: 0.045, r: 0.0065 }));
        k.at([-0.118, 0, 0.012], null, () => candle(k, { h: 0.028, r: 0.0065 }));
        k.at([0.06, 0, 0], null, () => mug(k, { color: 'signal', r: 0.0115, h: 0.024 }));
        if (k.d) {
          // a metronome that is never used, and a picture in a frame
          k.lathe([[0.021, 0], [0.011, 0.055], [0, 0.056]], { at: [0.135, 0, 0.01], seg: 8, kind: 'wood', color: 'cedarwood', snow: 0, crease: 0.4 }); // prettier-ignore
          k.box(0.044, 0.052, 0.005, { at: [-0.05, 0.026, 0.02], rot: [-0.16, 0, 0], kind: 'metal', color: 'brass', snow: 0 });
          k.box(0.036, 0.044, 0.002, {
            at: [-0.05, 0.026, 0.0168],
            rot: [-0.16, 0, 0],
            kind: 'paper',
            color: 'canvasDark',
            bevel: 0,
            snow: 0,
          });
        }
      });
    });
    // two more guitars, waiting for their turn
    for (const [x, z, turn, color] of [
      [-0.42, -0.36, 1.0, 'cedarwood'],
      [-0.36, -0.5, 0.8, 'ember'],
    ])
      // prettier-ignore
      on(x, z, turn, () => {
        k.at([0.062, -0.085, -0.03], [-0.16, 0, 1.16], () => guitar({ color, dark: 'walnut' }).chest(k, { strap: false }));
        if (k.d) for (const s of [-1, 1]) k.tube([[0.01, 0.16, -0.02], [s * 0.045, 0, 0.035]], 0.0028, { straight: true, steps: 1, seg: 5, kind: 'metal', color: 'ink', snow: 0 }); // prettier-ignore
      });
    // the dog has heard them all
    on(HER[0] + 0.145, HER[1] + 0.135, -0.5, () => dog(k));

    // tables, each with a flame
    TABLES.forEach((t, i) => {
      const [x, z] = place(t);
      spot(k, x, z, i, () => {
        k.cyl(0.076, 0.076, 0.009, {
          at: [0, TABLE - 0.0045, 0],
          seg: 22,
          bevel: 0.002,
          kind: 'wood',
          color: mix('walnut', 'cedarwood', 0.4),
          rough: 0.35,
          snow: 0,
        });
        k.lathe([[0.045, 0], [0.04, 0.008], [0.008, 0.02], [0.007, TABLE - 0.012], [0.026, TABLE - 0.004]], { seg: 12, kind: 'metal', color: 'iron', snow: 0, crease: 0.8 }); // prettier-ignore
        k.at([0, TABLE, 0], null, () => {
          candle(k, { h: 0.03 + 0.012 * (i % 3), r: 0.0075 });
          k.at([0.04, 0, 0.018], null, () => mug(k, { color: ['felt', 'amber', 'signal'][i % 3], r: 0.0105, h: 0.023 }));
          k.at([-0.035, 0, 0.03], null, () => mug(k, { color: ['turquoise', 'felt', 'moss'][i % 3], r: 0.0105, h: 0.023 }));
        });
      });
    });
    GUESTS.forEach(([x, z, a]) => spot(k, x, z, a, () => chair(k, { color: 'walnut', seat: 'oxblood' })));
    for (const i of FAR) {
      const [x, z, a] = GUESTS[i],
        look = guestLook(i);
      delete look.hands;
      spot(k, x, z, a, () => soul(k, { ...look, move: 'sit', o: { h: BENCH, seed: i * 0.13 }, t: i * 3.1, rank: 0.5 }));
    }
    // the chair that is still free, with a card on it
    spot(k, FREE[0], FREE[1], toward(...FREE), () => {
      chair(k, { color: 'cedarwood', seat: 'signal' });
      k.at([0, BENCH + 0.001, 0.004], [0, PI + 0.12, 0], () => {
        k.box(0.044, 0.026, 0.0012, { at: [0, 0.0125, 0], rot: [-0.42, 0, 0], kind: 'paper', color: 'paper', bevel: 0, snow: 0 });
        k.quad(0.044, 0.026, {
          at: [0, 0.0128, 0.0009],
          rot: [-0.42, 0, 0],
          kind: 'paper',
          color: 'paper',
          snow: 0,
          ink: ctx.ink.region('card'),
        });
      });
    });
    couch(k);
    door(k, ctx);
    // everything stands on its own shade
    bake(k, { house: 1 });
  },

  setup(ctx, h) {
    const people = [
        { seed: 311, as: 'plain', skin: 0xd4a07a, hair: 0xe4e0d8, locks: 'braids', beard: '', hat: 'cowboy', hatColor: 'leather', band: 'signal', top: 'shirt', topColor: 'canvas', scarf: 'signal', legs: 'trousers', legColor: 'denim', feet: 'western', footColor: 'leather', glasses: true, size: 0.98, carry: guitar({ color: 'board', dark: 'walnut' }) }, // prettier-ignore
        { seed: 312, as: 'plain', skin: 0x74472e, hair: 0x15110f, locks: 'curls', beard: '', hat: '', top: 'shirt', topColor: 'wine', legColor: 'ink', glasses: false },
        ...NEAR.map(guestLook),
        // two on the couch, and three children who may stay up
        { seed: 331, as: 'plain', hair: 0xe4e0d8, locks: 'bald', beard: 'moustache', hat: '', top: 'shirt', topColor: 'moss', glasses: true },
        { seed: 332, as: 'plain', hair: 0xa8a49d, locks: 'bun', beard: '', hat: '', top: 'coat', topColor: 'wine' },
        { seed: 333, as: 'winter', hat: 'toque', hatColor: 'signal', topColor: 'amber' },
        { seed: 334, as: 'winter', hat: '', locks: 'braids', topColor: 'turquoise' },
        { thing: lit, bones: { root: [null, [0, 0, 0]] } },
      ].map((p) => {
        if (p.thing) return p;
        const q = faced(p);
        if (q.hands === undefined) delete q.hands;
        return q;
      }),
      cast = h.folk(people, { faces: 5 }),
      own = owned(people),
      SOFA = 2 + NEAR.length,
      SHADE = SOFA + 4,
      shade = { x: LAMP[0], y: Y + UP, z: LAMP[1] },
      beams = new Beams(ctx, h, 2, { haze: 0.35, first: 0.028 }),
      main = h.spot({ at: GLOW, color: 'lantern', power: 1.5, reach: 1.75 }),
      moon = h.spot({ at: [0.4, Y + 2.4, 0.2], to: [0, Y, 0], color: 'moon', power: 0.16, angle: 0.75, soft: 1, reach: 5 }),
      // the candles, a few of them to one lamp
      warm = [[-0.42, 0.42], [0.55, 0.42], [0.86, -0.42], [-0.86, 0.02]].map(([x, z]) => h.spot({ at: [x, Y + 0.2, z], color: 'amber', power: 0.3, reach: 0.85 })); // prettier-ignore

    // ---- how the evening goes --------------------------------------------------------------------------
    const LONG = 68;
    let at = 0, //    seconds of this song
      beats = 0,
      pace = 1,
      claps = 0,
      hush = 1,
      out = 0, //     somebody has pulled the cord
      lamp = 1,
      next = 2;
    const line = (gain = 0.7) => h.play('guitar', { at: [HER[0], Y + 0.25, HER[1]], gain });
    h.touch({
      id: 'dome-songwriter',
      name: 'The songwriter',
      meaning: 'She says it is not finished yet. It has been finished for years.',
      at: [HER[0], Y + 0.22, HER[1]],
      r: 0.12,
      focus: { dist: 1.05, el: 0.24, az: 0.25 },
      act: () => {
        if (at > 5) {
          at = 0;
          line(0.8);
        }
      },
    });
    h.touch({
      id: 'dome-lamp',
      name: 'The lamp',
      meaning: 'The only one that is on tonight. Pull the cord, and there are the candles.',
      at: GLOW,
      r: 0.085,
      focus: { dist: 1.5, el: 0.35, az: -0.4 },
      act: () => {
        out = out > 0 ? 0 : 9;
        h.play('pop', { at: GLOW, gain: 0.4 });
      },
    });
    h.touch({
      id: 'dome-chair',
      name: 'A chair',
      meaning: 'Somebody has written a card for it, and it says that it is yours.',
      at: [FREE[0], Y + 0.09, FREE[1]],
      r: 0.075,
      // from here one sees her as one would from the chair
      focus: { dist: 1.02, el: 0.2, az: 0.12, aim: h.world([HER[0], Y + 0.19, HER[1]]).toArray() },
      act: () => {
        line(0.9);
      },
    });

    const beam = { at: GLOW, to: [LAMP[0], Y, LAMP[1]], color: 'lantern', power: 0.34, angle: 0.62, long: 0.34 },
      above = { at: GLOW, to: [LAMP[0], Y + 1.2, LAMP[1]], color: 'lantern', power: 0.16, angle: 0.42, long: 0.75 };
    /** Listening is hardly a movement: they breathe with the song, and lean a little. */
    const listen = (b, t, o) => {
      MOVES.sit(b, t * 0.6, o);
      b.chest.rz = 0.035 * sin(o.beats * PI * 0.25 + 0.4 * o.seed);
      b.head.rz = 0.09 * sin(o.beats * PI * 0.25 + 0.4 * o.seed) + (o.seed > 0.6 ? 0.14 : -0.05);
      b.head.rx = 0.05;
      b.head.ry *= 0.4;
      if (o.seed > 0.7) {
        // chin in the hand
        reach(b, 'R', -0.012, 0.29, 0.055, { out: 0.3, down: 1, back: -0.4 });
        b.chest.rx = 0.16;
      } else if (o.seed < 0.35) {
        arm(b, 'L', -0.05, 0.62, 0.95, -0.5);
        arm(b, 'R', -0.05, 0.6, 0.95, -0.5);
      }
      if (o.k > 0.01) {
        const u = 0.026 * abs(sin(t * 7.5 + o.seed * 5));
        reach(b, 'L', 0.012 + u, 0.225, 0.095, { out: 0.8, down: 1, back: 0.3 });
        reach(b, 'R', -0.012 - u, 0.225, 0.095, { out: 0.8, down: 1, back: 0.3 });
        b.head.rx = -0.06;
      }
    };
    /** She plays, and then she puts her hand flat on the strings. */
    const sings = (b, t, o) => {
      strum(b, beats, { sit: STOOL + 0.008, hard: 0.28 * pace, seed: 0.4, chord: 0.5 + 0.5 * sin(floor(beats / 4) * 2.4) });
      b.head.rx = -0.02 + 0.06 * sin(beats * 0.7) * pace;
      b.head.ry = 0.16 * sin(t * 0.23);
      b.head.rz = 0.07 * sin(beats * PI * 0.25);
      leg(b, 'R', 1.42, 1.05, 0.16);
      leg(b, 'L', 1.2, 1.28, 0.12);
      if (o.k > 0.01) b.head.rx = 0.34 * o.k; // thank you
    };
    const keys = (b, t, o) => {
      play(b, beats, { h: BENCH + 0.004, hard: 0.5 * pace, seed: 0.3 });
      if (o.k > 0.01) {
        arm(b, 'L', 0.08, 0.5, 0.6);
        arm(b, 'R', 0.08, 0.5, 0.6);
        b.head.ry = -0.9 * o.k;
      }
    };
    const together = (b, t, o) => {
      // under one quilt, head against head
      MOVES.sit(b, t * 0.5, o);
      b.head.rz = o.side * 0.3;
      b.chest.rz = o.side * 0.1;
      b.head.rx = 0.06;
      b.head.ry = 0;
    };
    const small = (b, t, o) => {
      // on the floor, chin on both hands
      breathe(b, t, o.seed);
      b.root.rx = 1.42;
      b.root.y = 0.03;
      b.chest.rx = -0.42;
      b.head.rx = -0.75;
      reach(b, 'L', 0.02, 0.33, 0.055, { out: 0.8, down: 1, back: -1 });
      reach(b, 'R', -0.02, 0.33, 0.055, { out: 0.8, down: 1, back: -1 });
      const a = t * 0.9 + o.seed * 9;
      b.shinL.rx = 1.25 + 0.35 * sin(a);
      b.shinR.rx = 1.25 + 0.35 * sin(a + 2.2);
    };
    own[SOFA].side = 1;
    own[SOFA + 1].side = -1;

    return {
      enter() {
        at = 0;
        next = 2;
        claps = 0;
      },
      tap(q) {
        if (hypot(q[0] - C[0], q[2] - C[1]) > 0.5) return false;
        line(0.6);
        return true;
      },
      update(dt, t) {
        at += dt;
        const last = at > LONG - 5,
          silent = at > LONG;
        // the last line gets slower, and then nothing moves
        pace += ((silent ? 0 : last ? 0.55 : 1) - pace) * min(1, dt * (silent ? 5 : 1.4));
        beats += dt * 1.22 * pace * (ctx.calm ? 0.7 : 1);
        if (at > next && at < LONG - 6) {
          line(0.55);
          next = at + 15;
        }
        const was = claps;
        claps = at > LONG + 2.4 && at < LONG + 7.6 ? min(1, claps + dt * 2.5) : max(0, claps - dt * 2);
        if (claps && !was) {
          h.play('applause', { gain: 0.35 });
          h.play('clap', { at: [0.4, Y + 0.2, 0.4], gain: 0.5 });
        }
        if (at > LONG + 12) {
          at = 0;
          next = 0.5;
        }
        out = max(0, out - dt);
        lamp += ((out ? 0.0 : 1) - lamp) * min(1, dt * 7);
        hush = 1 - 0.25 * (last && !silent ? 1 : 0);

        for (const o of own) {
          o.beats = beats;
          o.k = claps;
        }
        put(cast, 0, HER[0], HER[1], 0.05, sings, t, own[0], Y + UP);
        put(cast, 1, KEYS[0], KEYS[1], KEYS[2], keys, t, own[1], Y + UP);
        NEAR.forEach((g, i) => {
          const [x, z, a] = GUESTS[g],
            o = own[2 + i];
          o.h = BENCH + 0.006;
          put(cast, 2 + i, x, z, a, listen, t, o);
        });
        for (const s of [0, 1]) {
          const o = own[SOFA + s],
            q = COUCH[2] + PI / 2;
          o.h = 0.095;
          put(cast, SOFA + s, COUCH[0] + sin(q) * 0.036 * (s ? 1 : -1), COUCH[1] + cos(q) * 0.036 * (s ? 1 : -1), COUCH[2], together, t, o);
          const e = own[SOFA + 2 + s];
          put(cast, SOFA + 2 + s, s ? 0.21 : -0.235, 0.235, s ? PI + 0.35 : PI - 0.42, small, t, e, Y, 0.72);
        }

        const draught = 0.5 + 0.5 * sin(t * 0.9) * sin(t * 0.37);
        if (lamp > 0.5) cast.put(SHADE, shade);
        else cast.hide(SHADE);
        main.set({ power: 1.9 * lamp * hush });
        moon.set({ power: 0.15 + 0.3 * (1 - lamp) });
        warm.forEach((w, i) =>
          w.set({
            power: 0.62 * (0.9 + 0.1 * sin(t * (5.1 + i) + i * 2) * sin(t * 2.3 + i)) * (0.94 + 0.06 * draught) * (1 - 0.35 * (1 - lamp)),
          }),
        );
        beam.power = 0.34 * lamp * hush;
        above.power = 0.16 * lamp * hush;
        beams.set(0, beam);
        beams.set(1, above);
      },
    };
  },
};

// ---- things ----------------------------------------------------------------------------------------
/** The lampshade with the light in it. */
function lit(k, on) {
  k.lathe([[0.098, 0.43], [0.09, 0.452], [0.052, 0.535], [0.05, 0.54]], { seg: 26, kind: 'cloth', color: 'lantern', glow: 0.62, crease: 2, ...on('root') }); // prettier-ignore
  k.lathe([[0.0475, 0.538], [0.0845, 0.452], [0.0925, 0.431]], { seg: 26, kind: 'cloth', color: 'window', glow: 1, crease: 2, ...on('root') }); // prettier-ignore
  k.ball(0.02, { at: [0, 0.462, 0], sub: 2, kind: 'neon', color: 'window', ...on('root') });
}
const COUCH = [C[0] + sin(-1.78) * 0.9, C[1] + cos(-1.78) * 0.9, 0];
COUCH[2] = toward(COUCH[0], COUCH[1]);
function couch(k) {
  spot(k, COUCH[0], COUCH[1], COUCH[2], () => {
    const hide = { kind: 'cloth', color: 'moss', snow: 0 };
    k.box(0.27, 0.05, 0.125, { at: [0, 0.05, 0.005], bevel: 0.012, ...hide });
    for (const s of [-1, 1]) {
      k.box(0.118, 0.032, 0.115, { at: [s * 0.061, 0.082, 0.012], bevel: 0.012, ...hide });
      k.box(0.034, 0.098, 0.135, { at: [s * 0.15, 0.072, 0.005], bevel: 0.015, ...hide });
      k.box(0.118, 0.095, 0.034, { at: [s * 0.061, 0.135, -0.052], rot: [-0.16, 0, 0], bevel: 0.014, ...hide });
    }
    if (k.d) for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.006, 0.008, 0.026, { at: [x * 0.145, 0.013, z * 0.05 + 0.005], seg: 7, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
    // one quilt for the two of them: it lies over the knees and falls to the floor
    const tones = ['signal', 'canvas', 'riverBlue', 'amber', 'turquoise', 'wine'],
      nu = 12,
      nv = 7;
    if (k.d)
      k.sheet(
        (u, v) => {
          const x = (u - 0.5) * 0.205,
            s = v * 0.215,
            lap = 0.092; // so much of it lies flat
          const y = s < lap ? 0.128 - 0.004 * (s / lap) : 0.124 - (s - lap) * 0.96,
            z = s < lap ? 0.005 + s : 0.099 + (s - lap) * 0.26 + 0.006 * sin(u * 21);
          return [x * (1 + 0.1 * v), y + 0.005 * abs(cos(u * PI * 2)) * (s < lap ? 1 : 0.4), z];
        },
        nu * 2,
        nv * 2,
        {
          kind: 'cloth',
          color: 'canvas',
          snow: 0,
          two: true,
          thick: 0.004,
          exact: k.d === 2,
          tint: (x, y, z) => tones[(floor(((x + 0.12) / 0.24) * nu) + floor((z - y + 0.13) / 0.031) * 2 + 24) % tones.length],
        },
      );
  });
}
/** What Calgary leaves at the door of a room with a good floor: boots, coats, a stand with a word on it. */
function door(k, ctx) {
  spot(k, 0.62, 1.12, PI + 0.5, () => {
    k.box(0.34, 0.006, 0.12, { at: [0, 0.003, 0], bevel: 0.002, kind: 'leather', color: 'slate', snow: 0 });
    if (k.d) {
      const R = rng('songs:boots');
      for (let i = 0; i < 14; i++) {
        const pair = floor(i / 2),
          color = ['leather', 'ink', 'signal', 'leatherDark', 'moss', 'amber', 'slate'][pair],
          big = pair === 2 || pair === 5 ? 0.72 : 1;
        k.at([-0.145 + pair * 0.0475 + (i % 2) * 0.019 * big, 0.006, -0.012 + (R() - 0.5) * 0.04], [0, (R() - 0.5) * 0.5, 0], () => {
          k.box(0.0155, 0.014, 0.04, { at: [0, 0.007, 0.008], bevel: 0.005, kind: 'leather', color, snow: 0 });
          k.cyl(0.0082, 0.0092, 0.034, { at: [0, 0.026, -0.004], seg: 9, kind: 'leather', color, snow: 0 });
          k.cyl(0.0098, 0.0098, 0.007, { at: [0, 0.043, -0.004], seg: 9, kind: 'fur', color: 'canvas', snow: 0 });
        }, big); // prettier-ignore
      }
    }
  });
  spot(k, 0.86, 0.95, 0.4, () => {
    // a coat stand that has more than it can carry
    k.cyl(0.0055, 0.0065, 0.44, { at: [0, 0.22, 0], seg: 8, kind: 'wood', color: 'walnut', snow: 0 });
    for (let i = 0; i < 4; i++) k.tube([[0, 0.03, 0], [sin((i / 4) * TAU) * 0.075, 0, cos((i / 4) * TAU) * 0.075]], 0.005, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
    ['signal', 'denim', 'moss', 'canvasDark', 'wine'].forEach((color, i) => {
      const a = (i / 5) * TAU;
      k.at([sin(a) * 0.036, 0.4, cos(a) * 0.036], [0.09, a, 0], () => {
        k.lathe([[0.047, -0.2], [0.041, -0.12], [0.036, -0.03], [0.015, 0], [0.004, 0.012]], { scale: [1, 1, 0.55], seg: 12, kind: 'cloth', color, snow: 0, crease: 2 }); // prettier-ignore
        if (k.d) for (const s of [-1, 1]) k.tube([[s * 0.026, -0.015, 0.004], [s * 0.044, -0.07, 0.008], [s * 0.043, -0.13, 0.012]], 0.0095, { steps: 5, seg: 7, kind: 'cloth', color, snow: 0 }); // prettier-ignore
      });
    });
    if (k.d) k.lathe([[0.056, 0], [0.03, -0.002], [0.026, 0.036], [0, 0.04]], { at: [0.012, 0.438, 0], rot: [0.2, 0, -0.3], seg: 16, kind: 'cloth', color: 'canvasDark', snow: 0, crease: 0.9 }); // prettier-ignore
  });
  spot(k, 0.34, 1.26, 0.18, () => {
    const wood = { kind: 'wood', color: 'cedarwood', snow: 0 };
    for (const [a, b] of [[[-0.05, 0, 0.03], [-0.012, 0.3, 0]], [[0.05, 0, 0.03], [0.012, 0.3, 0]], [[0, 0, -0.07], [0, 0.29, 0]]]) k.tube([a, b], 0.0042, { straight: true, steps: 1, seg: 6, ...wood }); // prettier-ignore
    k.box(0.125, 0.165, 0.005, { at: [0, 0.19, 0.026], rot: [-0.1, 0, 0], ...wood });
    k.quad(0.114, 0.152, { at: [0, 0.19, 0.0292], rot: [-0.1, 0, 0], kind: 'paper', color: 'ink', snow: 0, ink: ctx.ink.region('shh') });
  });
}
