// The barbecue. Evening, sawdust, long tables under strings of bulbs, and at the far end the smokers, black as locomotives, which have been going since midnight.
//
// Floor plan, seen from the doors: four long tables run toward the smokers. In front of these the carver at his block, the corn on the left, the sauces on the right.
// Over it all a steer in neon, who walks and gets nowhere. At the doors, on the left a tub of ice, on the right a small fire for those who came for the marshmallows.
import { TAU, clamp, rng } from '../../../core/random.js';
import { css } from '../../../core/palette.js';
import { HAND, SHOW, fitText } from '../../../core/ink.js';
import { FLOOR, toWorld } from '../shape.js';
import { S, Y, bake, mix, rounds, slab, spot } from './kitchen/craft.js';
import { barrel, bead, bottle, crate, disc, feast, festoon, logs, mug, prism, strew } from './kitchen/pantry.js';
import { faced, guest, owned, put } from './kitchen/people.js';
import { Things } from './kitchen/things.js';
import { Way } from './kitchen/ways.js';
import { MOVES } from '../../people/moves.js';
import { carve, cross, eat, lean, looks, now, plateful, roast, rummage, smooth, stir, toast } from './kitchen/moves.js';

const { sin, cos, PI, abs, max, min, floor } = Math;
const BIG = { z: -1.13, y: 0.185, r: 0.105, half: 0.56 }, // the great smoker: where its barrel lies, over the floor
  ROWS = [
    [-0.96, 0.17, 0.98],
    [-0.32, 0.4, 1.46],
    [0.32, 0.4, 1.46],
    [0.96, 0.17, 0.98],
  ], // the tables: x, middle, length // prettier-ignore
  BLOCK = { x: 0, z: -0.72 },
  PIT = { x: 0.66, z: 1.12 }, // the fire for the marshmallows
  TUB = { x: -0.98, z: 0.98 },
  POST = 1.52,
  LINES = [-0.46, -0.02, 0.42, 0.86]; // strings of bulbs from left to right
const SOOT = { kind: 'metal', color: mix('ink', 'iron', 0.62), rough: 0.36, metal: 0.55, snow: 0 },
  STEEL = { kind: 'metal', color: 'silver', rough: 0.3, snow: 0 };

export default {
  id: 'barbecue',
  house: 0.16,
  crowd: 0.6,
  board: ['SLOW SMOKE', 'SINCE MIDNIGHT'],
  rise: true,
  sound: [
    ['fire', 0.45, [0.4, 0, -1.1]],
    ['crowd.murmur', 0.5],
  ],
  lod: [3.6, 14],
  write(ctx) {
    ctx.ink.region('menu', 256, 320, (c, { w, h }) => {
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'TODAY', w * 0.7, 50, SHOW);
      c.fillText('TODAY', w / 2, 42);
      const lines = ['brisket', 'ribs', 'corn', 'beans', 'more brisket'];
      for (const [i, s] of lines.entries()) {
        fitText(c, s, w * 0.84, 48, HAND, 700);
        c.fillText(s, w / 2, 104 + i * 46);
      }
    });
    ctx.ink.region('sauce', 256, 64, (c, { w, h }) => {
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'MILD  WARM  CHINOOK', w * 0.94, h * 0.7, SHOW);
      c.fillText('MILD  WARM  CHINOOK', w / 2, h * 0.54);
    });
  },

  static(k, ctx) {
    const R = rng('barbecue');
    // sawdust, trodden darker along the benches
    rounds(k, 0, FLOOR.r, { cell: 0.12, kind: 'earth', color: 'sand', rough: 1, tint: (x, z, r) => {
      let d = 1;
      for (const [tx, tz, l] of ROWS) if (abs(z - tz) < l / 2 + 0.1) d = min(d, abs(abs(x - tx) - 0.13) * 6 + 0.25);
      const n = 0.5 + 0.5 * sin(x * 9.1 + 3 * sin(z * 4.3)) * cos(z * 7.7 + 2 * sin(x * 5.1));
      return mix('cedarwood', 'straw', clamp(0.18 + 0.34 * n + 0.28 * d - 0.12 * max(0, r - 1.2)));
    } }); // prettier-ignore
    strew(k, 320, (R) => { const a = R() * TAU, r = 1.57 * Math.sqrt(R()); return [sin(a) * r, cos(a) * r]; }, { y: Y + 0.002, long: 0.018, wide: 0.0018, colors: ['straw', 'canvasDark', 'board'] }); // prettier-ignore
    smoker(k);
    drum(k, -0.98, -0.92, 0.5);
    drum(k, -0.8, -1.12, 0.3);
    corn(k);
    block(k, R);
    // four long tables. Bare boards, brown paper, and what one eats with both hands
    ROWS.forEach(([x, z, l], i) =>
      spot(k, x, z, PI / 2, () =>
        feast(k, l / S, {
          seats: i % 3 ? 7 : 5,
          seed: 31 + i,
          over: null,
          color: mix('cedarwood', 'leather', 0.3),
          as: i % 2 ? 'western' : 'winter',
          full: 0.94,
          kids: 0.12,
          better: 23,
          moves: [eat, eat, toast, 'sit', 'sitcheer'],
          dish: tray,
          spread: (k) => middle(k, l / S),
        }),
      ),
    );
    sauces(k, ctx);
    // whoever has eaten, sleeps
    guest(k, { at: [1.36, -0.32], h: -0.9, seed: 88, as: 'western', move: 'sit', o: { h: 0.12 }, rank: 0.75 });
    const near = k.d === 2; // from afar fewer logs and thicker ones, piled as high
    spot(k, 1.385, -0.335, 0.7, () => logs(k, { w: 0.2, d: 0.12, n: near ? 3 : 2, r: near ? 0.021 : 0.031, seed: 9 }));
    // wood for the rest of the night
    spot(k, 0.86, -1.18, -0.64, () => logs(k, { w: 0.62, d: 0.17, n: near ? 6 : 3, r: near ? 0.03 : 0.054, seed: 4 }));
    spot(k, 1.16, -0.86, -0.95, () => logs(k, { w: 0.44, d: 0.17, n: near ? 4 : 2, r: near ? 0.031 : 0.058, seed: 5 }));
    pit(k);
    tub(k);
    sign(k);
    bell(k);
    lines(k);
    // the menu, on the way in
    spot(k, -0.64, 1.31, 0.3, () => {
      for (const s of [1, -1]) {
        k.at([0, 0, s * 0.026], [-s * 0.2, 0, 0], () => {
          slab(k, 0.16, 0.23, 0.008, { at: [0, 0.13, 0], kind: 'wood', color: 'walnut', snow: 0 });
          if (s > 0)
            k.quad(0.135, 0.17, { at: [0, 0.142, 0.0048], ink: ctx.ink.region('menu'), kind: 'paint', color: 'ink', rough: 0.95, snow: 0 });
        });
      }
    });
    const lamps = [{ at: [BIG.half + 0.12, Y + 0.14, BIG.z + 0.22], color: 'ember', power: 0.9, radius: 0.75 }];
    for (const z of LINES) for (const x of [-1.05, -0.62, -0.2, 0.2, 0.62, 1.05]) lamps.push({ at: [x, Y + wire(x, z) - 0.06, z], color: 'lantern', power: 0.34, radius: 0.8 }); // prettier-ignore
    for (const x of [-0.42, 0, 0.42]) lamps.push({ at: [x, Y + 0.5, BIG.z + 0.32], color: 'lantern', power: 0.5, radius: 0.7 });
    lamps.push(
      { at: [SIGN.x, Y + 0.8, SIGN.z + 0.2], color: 'neonRed', power: 0.25, radius: 0.9 },
      { at: [PIT.x, Y + 0.09, PIT.z], color: 'ember', power: 0.9, radius: 0.5 },
    );
    bake(k, { house: 0.2, ao: 0.6, lamps });
  },

  setup(ctx, h) {
    const people = [
      { seed: 503, as: 'chef', hat: 'cowboy', hatColor: 'ink', topColor: 'barn', beard: 'full', carry: { foreR: knife } }, // the carver
      { seed: 511, as: 'chef', hat: 'cap', hatColor: 'signal', topColor: 'leatherDark', carry: { foreR: fork } }, // at the smoker
      { seed: 517, as: 'chef', hat: 'cowboy', hatColor: 'leather', topColor: 'canvasDark', carry: { foreR: fork } }, // at the corn
      { seed: 530, as: 'plain', topColor: 'felt', hat: '' },
      { seed: 541, as: 'western', topColor: 'turquoise', legColor: 'ink' }, // two and a bottle of sauce // prettier-ignore
      ...[0, 1, 2, 3].map((i) => ({ seed: 560 + i * 7, as: i % 2 ? 'western' : 'winter', carry: { chest: loaded(i % 2 === 0) } })),
      { seed: 593, as: 'western', hat: 'cowboy' }, // at the tub
      { seed: 599, as: 'winter', carry: stick },
      { seed: 607, as: 'fan', carry: stick },
    ];
    const cast = h.folk(people.map(faced), { near: 5.2, faces: 2 }), // with the set, the crowd and the things that is five draw calls
      own = owned(people),
      things = new Things(ctx, h, 'barbecue', [steerLegs(0), steerLegs(1), steerTail(0), steerTail(1), lid, triangle]);
    // light: the fire under the great smoker, the bulbs over the tables, the steer
    const fire = h.spot({ at: [BIG.half + 0.16, Y + 0.17, BIG.z + 0.25], color: 'ember', power: 1.1, reach: 0.5 });
    for (const [x, z] of [[-0.62, 0.42], [0.62, 0.42], [0, -0.35]]) h.spot({ at: [x, Y + 0.95, z], color: 'lantern', power: 0.85, reach: 0.85 }); // prettier-ignore
    const neon = h.spot({ at: [SIGN.x, Y + 0.86, -1.0], color: 'neonRed', power: 0.7, reach: 0.6 }),
      coals = h.spot({ at: [PIT.x, Y + 0.1, PIT.z], color: 'ember', power: 0.8, reach: 0.34 });
    for (const x of CHIMNEYS)
      ctx.vapour.plume({
        at: toWorld([x, Y + 0.87, BIG.z]),
        rise: 0.7,
        size: 0.065,
        rate: 1.1,
        color: 'canvasDark',
        opacity: 0.34,
        spread: 0.3,
      });
    const seep = ctx.vapour.plume({ at: toWorld([0.05, Y + 0.3, BIG.z + 0.05]), rise: 0.6, size: 0.05, rate: 0.5, color: 'canvas', opacity: 0.22, spread: 0.35, area: 0.12 }); // prettier-ignore
    let time = 0,
      walked = 0, //  how long the steer over it all has been on his feet
      open = 0, //    how far the lid of the great smoker is up
      lifted = -99,
      rung = -99,
      hot = -99;
    h.touch({
      id: 'smoker',
      name: 'The smokers',
      meaning: 'Lit at midnight, with wood that takes its time.',
      at: [0, Y + BIG.y, BIG.z + 0.1],
      r: 0.24,
      order: 60,
      focus: { dist: 1.9, az: 0.35, el: 0.3 },
      act() {
        if (time - lifted < 5) return;
        lifted = time;
        h.play('creak', { at: [0, 0, BIG.z], gain: 0.5, caption: 'a heavy lid opens' });
        ctx.vapour.puff({
          at: toWorld([0.02, Y + 0.34, BIG.z + 0.08]),
          count: 16,
          size: 0.09,
          spread: 0.3,
          color: 'canvas',
          seconds: 3,
          opacity: 0.6,
        });
      },
    });
    h.touch({
      id: 'dinner-triangle',
      name: 'The dinner triangle',
      meaning: 'Ring it and watch who looks up first.',
      at: [BELL.x, Y + 0.24, BELL.z],
      r: 0.09,
      order: 61,
      focus: { dist: 1.1, az: 0.2, el: 0.2 },
      act() {
        rung = time;
        h.play('chime', { at: [BELL.x, 0, BELL.z], gain: 0.9, caption: 'the dinner triangle rings' });
        h.play('chime', { at: [BELL.x, 0, BELL.z], gain: 0.7, rate: 1.06, delay: 0.24, caption: '' });
        h.play('whoop', { gain: 0.35, delay: 0.7, caption: '' });
      },
    });
    h.touch({
      id: 'hot-sauce',
      name: 'The third bottle',
      meaning: 'It is called Chinook, and he says he can take it.',
      at: [DUEL.x, Y + 0.17, DUEL.z],
      r: 0.12,
      order: 62,
      focus: { dist: 0.95, az: -0.3, el: 0.22 },
      act() {
        if (time - hot < 6) return;
        hot = time;
        for (const s of [-1, 1]) ctx.vapour.puff({ at: toWorld([DUEL.x - 0.075 + s * 0.03, Y + 0.22, DUEL.z]), count: 6, size: 0.024, spread: 0.12, color: 'canvas', seconds: 1.8, opacity: 0.8 }); // prettier-ignore
        h.play('whoop', { at: [DUEL.x, 0, DUEL.z], gain: 0.5, delay: 0.5, caption: 'somebody asks for water, loudly' });
      },
    });
    return {
      update(dt, t) {
        time = t;
        // the steer changes his feet slower than once a second, walks for a while and rests for a while. For whoever wants it calm he stands
        if (!ctx.calm && sin(t * 0.19) + sin(t * 0.127 + 1) > -0.4) walked += dt;
        const step = floor(walked / 1.15) & 1,
          wag = floor((walked + 0.3 * t * !ctx.calm) / 2.3) & 1;
        for (let i = 0; i < 2; i++) {
          things.put(i, SIGN.x, Y + 0.6, SIGN.z, 0, 0, 0, step === i ? 1 : 0);
          things.put(2 + i, SIGN.x, Y + 0.6, SIGN.z, 0, 0, 0, wag === i ? 1 : 0);
        }
        const want = t - lifted < 3.2 ? 1 : 0.16;
        open += (want - open) * min(1, dt * 2.6);
        things.put(4, LID.x, Y + BIG.y, BIG.z, -1.5 * open, 0, 0);
        const swing = 0.7 * Math.exp(-(t - rung) * 0.7) * sin((t - rung) * 9);
        things.put(5, BELL.x, Y + 0.318, BELL.z, 0, 0.4, rung > 0 ? swing : 0.02 * sin(t));
        const flick = 0.82 + 0.12 * sin(t * 2.1) * sin(t * 1.27) + 0.1 * sin(t * 3.7 + sin(t * 1.9));
        fire.set({ power: 1.1 * flick + 1.3 * max(0, open - 0.2) });
        neon.set({ power: 0.62 + 0.06 * sin(t * 0.8) });
        coals.set({ power: 0.72 + 0.12 * sin(t * 1.7 + 1) * sin(t * 1.13) });
        seep.set({ rate: 0.4 + 1.6 * max(0, open - 0.2) });
        const up = t - rung < 3.4 ? sin(min(1, (t - rung) / 3.4) * PI) : 0;
        own[0].k = 0.4 * up;
        own[0].w = smooth(up * 1.8);
        put(cast, 0, BLOCK.x, BLOCK.z - 0.1, 0, carves, t, own[0]);
        put(cast, 1, LID.x + 0.2, BIG.z + 0.21, PI - 0.35, stir, t, own[1]);
        put(cast, 2, CORN.x + 0.12, CORN.z + 0.03, -1.25, stir, t * 0.8 + 4, own[2]);
        // he can take it, she is not so sure
        own[3].k = now(t - hot, 1e9, 5);
        own[3].w = own[4].w = smooth((t - hot) * 3) * smooth((5 - t + hot) * 2);
        put(cast, 3, DUEL.x - 0.075, DUEL.z, PI / 2, burnt, t, own[3]);
        put(cast, 4, DUEL.x + 0.085, DUEL.z + 0.01, -PI / 2, amused, t, own[4]);
        // from the block to a free place and back for more
        for (let i = 0; i < 4; i++) {
          const [way, after] = CARRY[i],
            p = way.at(t + after * way.long, 0, 0.8),
            o = own[5 + i];
          o.k = p.k;
          o.u = p.stands;
          put(cast, 5 + i, p.x, p.z, p.h, brings, p.k > 0.02 ? p.step : t, o);
        }
        put(cast, 9, TUB.x + 0.115, TUB.z - 0.02, -PI / 2, rummage, t, own[9]);
        for (let i = 0; i < 2; i++)
          put(
            cast,
            10 + i,
            PIT.x + 0.165 * sin(SEATS[i]),
            PIT.z + 0.165 * cos(SEATS[i]),
            SEATS[i] + PI,
            roast,
            t + i * 4,
            own[10 + i],
            Y,
            i ? 0.78 : 1,
          );
        things.update();
      },
      dispose: () => things.dispose(),
    };
  },
};

// ---- who fetches and carries -----------------------------------------------------------------------------------------
// Two of them on each side: from their end of the block to a table and on, a word at the tub or at the small fire, and back for more
const LEFT = new Way(
    [
      [-0.205, -0.605, 4.6, [-0.1, -0.74]],
      [-0.27, -0.53], [-0.4, -0.44], [-0.51, -0.32], [-0.565, -0.15], [-0.57, 0.06],
      [-0.57, 0.3, 5.2, [-0.3, 0.3]],
      [-0.57, 0.55], [-0.575, 0.78], [-0.61, 0.93], [-0.665, 0.985],
      [-0.72, 0.94, 5.6, [-0.98, 1]],
      [-0.745, 0.75], [-0.745, 0.4], [-0.745, 0], [-0.73, -0.24], [-0.67, -0.42], [-0.55, -0.54], [-0.42, -0.6], [-0.3, -0.64],
    ],
    { pace: 0.088 },
  ),
  RIGHT = new Way(
    [
      [0.205, -0.605, 4.8, [0.1, -0.74]],
      [0.29, -0.53], [0.4, -0.44], [0.51, -0.32], [0.565, -0.15], [0.575, 0.04],
      [0.575, 0.24, 6, [0.3, 0.24]],
      [0.575, 0.45], [0.6, 0.62],
      [0.655, 0.69, 7.4, [0.66, 1.12]],
      [0.715, 0.6], [0.74, 0.42], [0.74, 0.1], [0.73, -0.2], [0.68, -0.38], [0.57, -0.49], [0.43, -0.57], [0.31, -0.64],
    ],
    { pace: 0.078 },
  ),
  CARRY = [[LEFT, 0], [RIGHT, 0.2], [LEFT, 0.46], [RIGHT, 0.72]]; // prettier-ignore
/** With both hands full. Where he stops he bends a little: one more here? */
function brings(b, t, o) {
  plateful(b, t, o);
  looks(b, o.u);
  if (o.u > 0) b.chest.rx += 0.2 * sin(o.u * PI);
}

// ---- the great smoker ---------------------------------------------------------------------------------------------
const LID = { x: 0.0, half: 0.15 },
  CHIMNEYS = [-0.65, -0.52];
/** Wood smoke, iron and patience. The barrel lies along x; its lids open to the front. */
function smoker(k) {
  const { z, y, r, half } = BIG,
    seg = k.d === 2 ? 28 : 22;
  k.at([0, Y, z], null, () => {
    // the barrel, open where the lid is (Things turns that one)
    const shell = (x0, x1, o = {}) =>
      k.cyl(r, r, x1 - x0, { at: [(x0 + x1) / 2, y, 0], rot: [0, 0, PI / 2], seg, open: true, ...SOOT, ...o });
    shell(-half, LID.x - LID.half);
    shell(LID.x + LID.half, half);
    k.at([LID.x, y, 0], [0, 0, PI / 2], () => k.cyl(r, r, LID.half * 2, { seg, open: true, arc: PI * 1.25, arcStart: PI * 0.5, ...SOOT })); // the rest of the round where the lid is
    for (const s of [-1, 1]) {
      k.at([s * half, y, 0], [0, 0, (-s * PI) / 2], () => k.lathe([[r, 0], [r * 0.92, r * 0.16], [r * 0.6, r * 0.32], [0, r * 0.4]], { seg, ...SOOT })); // prettier-ignore
      if (k.d === 2)
        k.at([s * half, y, 0], [0, 0, PI / 2], () => k.cyl(r + 0.004, r + 0.004, 0.012, { seg, open: true, ...SOOT, color: 'iron' }));
    }
    if (k.d) {
      // what lies inside: a grate, meat, and the glow from below
      k.box(LID.half * 1.94, 0.004, r * 1.7, { at: [LID.x, y - 0.012, 0], ...SOOT, bevel: 0 });
      k.box(LID.half * 1.94, 0.002, r * 1.3, { at: [LID.x, y - r * 0.72, 0], kind: 'flame', color: 'ember', bevel: 0, snow: 0 });
      for (let i = 0; i < (k.d === 2 ? 5 : 3); i++) k.at([LID.x + ((i + 0.5) / (k.d === 2 ? 5 : 3) - 0.5) * LID.half * 1.75, y + 0.008, 0.012 * (i % 2)], [0, 0.2 * (i % 3) - 0.2, 0], () => brisket(k, 0.62)); // prettier-ignore
      // two more lids with handles and thermometers
      for (const x of [-0.36, 0.36]) {
        k.at([x, y, 0], [0, 0, PI / 2], () =>
          k.cyl(r + 0.0035, r + 0.0035, 0.26, { seg, open: true, arc: PI * 0.62, arcStart: -PI * 0.36, ...SOOT, rough: 0.38 }),
        );
        if (k.d === 2)
          k.tube([[x - 0.07, y + 0.012, r + 0.004], [x - 0.07, y + 0.012, r + 0.026], [x + 0.07, y + 0.012, r + 0.026], [x + 0.07, y + 0.012, r + 0.004]], 0.004, { steps: 10, seg: 6, ...STEEL }); // prettier-ignore
        else k.box(0.146, 0.008, 0.008, { at: [x, y + 0.012, r + 0.024], ...STEEL, bevel: 0 });
        k.at([x, y + r * 0.72, r * 0.74], [-0.78, 0, 0], () => dial(k));
      }
      if (k.d === 2)
        for (const x of [-0.5, -0.22, -0.17, 0.17, 0.22, 0.5]) for (let i = 0; i < 9; i++) { const a = -0.6 + i * 0.32; bead(k, 0.0026, { at: [x, y + cos(a) * (r + 0.001), sin(a) * (r + 0.001)], plain: true, ...SOOT, color: 'steel' }); } // prettier-ignore
    }
    // the firebox at one end, with a door that does not close quite
    slab(k, 0.19, 0.17, 0.2, { at: [half + 0.115, y - 0.055, 0], ...SOOT, bevel: 0.006 });
    if (k.d) {
      k.box(0.125, 0.1, 0.006, { at: [half + 0.115, y - 0.05, 0.103], kind: 'flame', color: 'ember', bevel: 0, snow: 0 });
      slab(k, 0.13, 0.095, 0.008, { at: [half + 0.118, y - 0.052, 0.11], ...SOOT, color: 'ink', bevel: 0.003 });
      for (let i = 0; i < 4; i++) k.box(0.014, 0.05, 0.004, { at: [half + 0.075 + i * 0.027, y - 0.05, 0.1145], kind: 'flame', color: i % 2 ? 'amber' : 'ember', bevel: 0, snow: 0 }); // prettier-ignore
      if (k.d === 2) k.tube([[half + 0.19, y - 0.05, 0.112], [half + 0.19, y - 0.05, 0.13], [half + 0.17, y - 0.03, 0.134]], 0.004, { steps: 5, seg: 6, ...STEEL }); // prettier-ignore
    }
    // chimneys
    for (const [x, t] of [
      [CHIMNEYS[0], 0.8],
      [CHIMNEYS[1], 0.86],
    ]) {
      k.cyl(0.026, 0.026, t - y, { at: [x, (t + y) / 2, 0], seg: 14, open: true, ...SOOT });
      if (k.d === 2) k.cyl(0.031, 0.031, 0.014, { at: [x, y + r + 0.05, 0], seg: 14, open: true, ...SOOT, color: 'steel' });
      k.lathe([[0.026, 0], [0.036, 0.016], [0.036, 0.022], [0.027, 0.024]], { at: [x, t - 0.006, 0], seg: 14, ...SOOT }); // prettier-ignore
    }
    // on wheels, for who knows where it will be wanted next
    slab(k, half * 2 + 0.24, 0.018, 0.028, { at: [0.05, 0.062, 0.075], ...SOOT, color: 'barn', kind: 'lacquer' });
    slab(k, half * 2 + 0.24, 0.018, 0.028, { at: [0.05, 0.062, -0.075], ...SOOT, color: 'barn', kind: 'lacquer' });
    for (const x of [-0.42, -0.22, 0.24, 0.44]) for (const s of k.d === 2 ? [1, -1] : [1]) spoked(k, [x, 0.058, s * 0.108], 0.058, s < 0);
    if (k.d === 2) for (const x of [-0.32, 0.34]) k.box(0.02, 0.05, 0.13, { at: [x, 0.09, 0], ...SOOT, bevel: 0 });
    // a shelf along the front for whatever needs a rest
    slab(k, 0.62, 0.008, 0.062, { at: [-0.18, y - 0.075, r + 0.045], kind: 'wood', color: 'cedarwood', snow: 0 });
    if (k.d) for (const [x, n] of [[-0.4, 1], [-0.27, 0.86], [-0.02, 0.9]]) k.at([x, y - 0.07, r + 0.046], [0, x * 9, 0], () => brisket(k, 0.5 * n)); // prettier-ignore
  });
}
/** The lid of the middle, turning about the axis of the barrel. */
function lid(k) {
  const r = BIG.r + 0.0035;
  k.at(null, [0, 0, PI / 2], () => {
    for (const [q, o] of [[r, 1], [r - 0.004, -1]]) k.cyl(q * 1, q * 1, LID.half * 2, { seg: 24, open: true, arc: PI * 0.74, arcStart: -PI * 0.12 - PI * 0.12, scale: [1, 1, 1], ...SOOT, rough: o > 0 ? 0.38 : 0.8 }); // prettier-ignore
  });
  k.tube([[-0.08, 0.03, r], [-0.08, 0.03, r + 0.024], [0.08, 0.03, r + 0.024], [0.08, 0.03, r]], 0.004, { steps: 10, seg: 6, ...STEEL }); // prettier-ignore
  k.at([0, r * 0.74, r * 0.7], [-0.78, 0, 0], () => dial(k));
}
function dial(k) {
  if (k.d === 2) k.cyl(0.016, 0.016, 0.006, { rot: [PI / 2, 0, 0], seg: 12, kind: 'metal', color: 'brass', snow: 0 });
  k.at([0, 0, 0.0034], [PI / 2, 0, 0], () => disc(k, k.d === 2 ? 0.0132 : 0.0155, k.d === 2 ? 12 : 7, { kind: 'paint', color: 'felt' }));
  if (k.d === 2)
    k.box(0.002, 0.011, 0.001, { at: [0.003, 0.003, 0.0042], rot: [0, 0, -0.7], kind: 'paint', color: 'signal', bevel: 0, snow: 0 });
}
function spoked(k, at, r, plain = false) {
  k.at(at, [PI / 2, 0, 0], () => {
    const red = { kind: 'lacquer', color: 'barn', snow: 0 };
    if (plain || !k.d) return void k.cyl(r, r, 0.012, { seg: 16, ...red }); // those at the back have only the wall to look at
    if (k.d === 1) {
      // a flat ring and three laths across it, for whoever stands in front
      k.lathe([[r, 0.006], [r * 0.74, 0.006]], { seg: 22, ...red }); // prettier-ignore
      for (let i = 0; i < 3; i++) k.quad(r * 1.6, 0.013, { at: [0, 0.006, 0], rot: [-PI / 2, 0, (i / 3) * PI], ...red });
      return;
    }
    k.lathe([[r * 0.8, -0.007], [r, -0.007], [r, 0.007], [r * 0.8, 0.007], [r * 0.8, -0.007]], { seg: 16, ...red }); // prettier-ignore
    k.cyl(r * 0.24, r * 0.24, 0.018, { seg: 9, ...red });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.box(r * 0.64, 0.005, 0.008, { at: [cos(a) * r * 0.52, 0, sin(a) * r * 0.52], rot: [0, -a, 0], ...red, bevel: 0 }); } // prettier-ignore
  });
}
/** Black outside, and it took fourteen hours. */
function brisket(k, s = 1, { cut = false } = {}) {
  const bark = { kind: 'leather', rough: 0.62, snow: 0 };
  const meat = { at: [0, 0.016 * s, 0], scale: [1, 0.42, 0.72], color: mix('oxblood', 'ink', 0.45), ...bark };
  if (s > 0.7)
    k.ball(0.046 * s, { ...meat, sub: k.d === 2 ? 2 : 1, lump: k.d === 2 ? { amp: 0.006 * s, freq: 38 / s, seed: 3 } : undefined });
  else if (k.d === 2)
    k.ball(0.046 * s, { ...meat, sub: 1 }); // the small ones lie in the smoker
  else bead(k, 0.046 * s, meat);
  if (cut && k.d)
    for (let i = 0; i < 4; i++)
      k.box(0.006, 0.026 * s, 0.056 * s, { at: [0.052 * s + i * 0.011, 0.011 * s, 0.002 * i], rot: [0, 0.05 * i, -0.5 - i * 0.12], kind: 'paint', rough: 0.55, color: mix('barn', 'rawhide', 0.25), bevel: 0, snow: 0 }); // prettier-ignore
}

// ---- round it -------------------------------------------------------------------------------------------------------
function drum(k, x, z, turn) {
  spot(k, x, z, turn, () => {
    const fine = k.d === 2;
    k.lathe(fine ? [[0.075, 0.05], [0.082, 0.06], [0.082, 0.23], [0.075, 0.24]] : [[0.082, 0.05], [0.082, 0.24]], { seg: 18, ...SOOT }); // prettier-ignore
    k.lathe([[0.086, 0.238], ...(fine ? [[0.086, 0.25]] : []), [0.07, 0.285], ...(fine ? [[0.03, 0.302]] : []), [0, 0.305]], { seg: 18, ...SOOT }); // prettier-ignore
    if (!k.d) return;
    k.tube([[-0.02, 0.303, 0], [-0.02, 0.32, 0], [0.02, 0.32, 0], [0.02, 0.303, 0]], 0.004, { steps: 6, seg: 5, kind: 'wood', color: 'board', snow: 0 }); // prettier-ignore
    k.box(0.06, 0.03, 0.004, { at: [0, 0.09, 0.081], kind: 'flame', color: 'ember', bevel: 0, snow: 0 });
    if (k.d === 2) for (let i = 0; i < 3; i++) k.box(0.006, 0.032, 0.006, { at: [(i - 1) * 0.018, 0.09, 0.083], ...SOOT, bevel: 0 });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.box(0.012, 0.06, 0.012, { at: [sin(a) * 0.062, 0.03, cos(a) * 0.062], ...SOOT, bevel: 0 }); } // prettier-ignore
    k.at([0, 0.205, 0.081], [0, 0, 0], () => dial(k));
  });
}
const CORN = { x: -0.62, z: -0.72 };
/** Corn over the coals, turned one by one. */
function corn(k) {
  spot(k, CORN.x, CORN.z, 0.3, () => {
    slab(k, 0.36, 0.05, 0.18, { at: [0, 0.155, 0], ...SOOT, bevel: 0.004 });
    k.box(0.33, 0.004, 0.15, { at: [0, 0.18, 0], kind: 'flame', color: 'ember', bevel: 0, snow: 0 });
    for (const [x, z] of [[-0.16, -0.07], [0.16, -0.07], [-0.16, 0.07], [0.16, 0.07]]) if (k.d) k.box(0.012, 0.13, 0.012, { at: [x, 0.065, z], ...SOOT, bevel: 0 }); // prettier-ignore
    const n = k.d === 2 ? 9 : k.d ? 7 : 4;
    for (let i = 0; i < n; i++) k.at([((i + 0.5) / n - 0.5) * 0.33, 0.19, 0.01 * (i % 2)], [PI / 2, 0, 0.06 * sin(i * 5)], () => cob(k, 1, i)); // prettier-ignore
    if (k.d === 2)
      for (let i = 0; i < 12; i++) k.box(0.003, 0.003, 0.16, { at: [((i + 0.5) / 12 - 0.5) * 0.34, 0.182, 0], ...SOOT, bevel: 0 });
    if (k.d) k.at([-0.26, 0, 0.03], [0, 0.4, 0], () => { crate(k, { w: 0.13, h: 0.09, d: 0.11 }); for (let i = 0; i < (k.d === 2 ? 6 : 3); i++) k.at([-0.03 + 0.03 * (i % 3), 0.088, -0.02 + 0.04 * floor(i / 3)], [0.35 * sin(i), 0, 0.5 * cos(i * 2)], () => cob(k, 1, i, true)); }); // prettier-ignore
  });
}
function cob(k, s = 1, seed = 1, husk = false) {
  const l = 0.074 * s,
    r = 0.0125 * s;
  if (k.d === 2 && s < 1)
    k.lathe([[r * 0.8, -l / 2], [r, -l * 0.2], [r * 0.6, l * 0.45], [0, l / 2]], { seg: 7, kind: 'straw', rough: 0.5, color: 'amber', snow: 0 }); // prettier-ignore
  else if (k.d === 2)
    k.lathe([[0, -l / 2], [r * 0.7, -l / 2], [r, -l * 0.3], [r * 0.95, l * 0.2], [r * 0.5, l * 0.47], [0, l / 2]], { seg: 9, kind: 'straw', rough: 0.5, color: 'amber', tint: (x, y, z) => mix('amber', 'leather', max(0, sin(x * 900 + seed * 3) * sin(y * 260)) * 0.5), snow: 0 }); // prettier-ignore
  else k.cyl(r, r * 0.5, l, { seg: k.d ? 9 : 18, open: true, kind: 'paint', color: 'amber', snow: 0 });
  if (husk && k.d === 2) k.lathe([[r * 1.1, -l * 0.5], [r * 1.25, -l * 0.2], [r * 1.35, l * 0.12]], { seg: 7, kind: 'leaf', color: 'reed', snow: 0 }); // prettier-ignore
}
/** The carver's block, under a lamp of its own. */
function block(k) {
  spot(k, BLOCK.x, BLOCK.z, 0, () => {
    slab(k, 0.52, 0.03, 0.17, { at: [0, 0.172, 0], kind: 'wood', color: 'board', snow: 0 });
    for (const s of [-1, 1]) slab(k, 0.03, 0.16, 0.15, { at: [s * 0.22, 0.08, 0], kind: 'wood', color: 'cedarwood', snow: 0 });
    slab(k, 0.42, 0.016, 0.13, { at: [0, 0.05, 0], kind: 'wood', color: 'cedarwood', snow: 0 });
    if (!k.d) return;
    k.at([-0.015, 0.187, 0.02], [0, 0.1, 0], () => brisket(k, 1.25, { cut: true }));
    k.at([-0.17, 0.187, 0], [0, 0.6, 0], () => brisket(k, 1.0));
    // a rack of ribs, and brown paper
    k.at([0.17, 0.189, 0.005], [0, 0.25, 0], () => ribs(k));
    k.box(0.19, 0.0012, 0.13, { at: [-0.01, 0.1878, 0.006], kind: 'paper', color: 'hay', bevel: 0, snow: 0 });
    if (k.d === 2)
      for (let i = 0; i < 4; i++)
        k.box(0.085, 0.045, 0.1, { at: [-0.15 + i * 0.1, 0.0805, 0], kind: 'wood', color: 'board', bevel: 0, snow: 0 });
  });
  // whoever is next
  [[-0.1, -0.44, 2.9, 0.75], [0.12, -0.47, -2.8, 0.5], [0.25, -0.36, -2.6, 0.5]].forEach(([x, z, h, rank], i) => guest(k, { at: [x, z], h, seed: 640 + i * 3, as: i ? 'winter' : 'western', move: plateful, arms: true, o: { k: 0, seed: i / 3 }, rank, carry: { chest: loaded(false) } })); // prettier-ignore
}
function ribs(k) {
  const m = { kind: 'leather', color: mix('barn', 'ink', 0.35), rough: 0.4, snow: 0 };
  slab(k, 0.11, 0.016, 0.06, { at: [0, 0.008, 0], ...m, bevel: 0.005 });
  if (k.d === 2) for (let i = 0; i < 8; i++) k.tube([[(i - 3.5) * 0.0135, 0.009, 0.026], [(i - 3.5) * 0.0135, 0.008, 0.041]], 0.0028, { straight: true, steps: 1, seg: 4, caps: false, kind: 'skin', color: 'canvas', snow: 0 }); // prettier-ignore
}
/** One tray for everybody: paper, meat, corn, beans. */
function tray(k, i, R, there) {
  if (k.d === 1) {
    const lay = (w, d, y, color, x = 0) => k.quad(w, d, { at: [x, y, 0], rot: [-PI / 2, 0, 0.06], kind: 'paint', color, snow: 0 });
    lay(0.085, 0.058, 0.002, 'steel');
    lay(0.074, 0.048, 0.0034, i % 2 ? 'felt' : mix('signal', 'felt', 0.4));
    if (there) lay(0.027, 0.028, 0.0048, mix('barn', 'ink', 0.2), -0.014);
    return;
  }
  k.box(0.085, 0.004, 0.058, { at: [0, 0.002, 0], kind: 'metal', color: 'steel', bevel: 0, snow: 0 });
  k.quad(0.074, 0.048, {
    at: [0, 0.0046, 0],
    rot: [-PI / 2, 0, 0.06],
    kind: 'cloth',
    color: i % 2 ? 'felt' : mix('signal', 'felt', 0.4),
    snow: 0,
  });
  const q = R();
  if (q < 0.2) k.at([-0.014, 0.004, 0], [0, 0.3 + R(), 0], () => ribs(k), 0.42);
  else for (let j = 0; j < 3; j++) k.box(0.006, 0.013, 0.026, { at: [-0.026 + j * 0.0095, 0.01, 0.002], rot: [0, 0.1, -0.7], kind: 'paint', color: mix('barn', 'rawhide', 0.15), rough: 0.5, bevel: 0, snow: 0 }); // prettier-ignore
  if (R() < 0.6) k.at([0.026, 0.011, 0], [PI / 2, 0, 0.3], () => cob(k, 0.55, i));
  if (R() < 0.6)
    k.at([0.062, 0, -0.014], [0, R() * 6, 0], () =>
      mug(k, { color: ['steel', 'riverBlue', 'pineLight'][i % 3], h: 0.026, r: 0.0105, fill: 'amber' }),
    );
}
/** Along the middle: sauces, rolls of paper, buckets of bones. */
function middle(k, len) {
  const n = max(2, floor(len / 0.62));
  k.box(len - 0.04, 0.0012, 0.148, { at: [0, -0.0008, 0], kind: 'paper', color: mix('hay', 'canvas', 0.55), bevel: 0, snow: 0 });
  for (let i = 0; i < n; i++)
    k.at([((i + 0.5) / n - 0.5) * len, 0, 0], [0, i * 1.3, 0], () => {
      bottle(k, { color: 'crimson', h: 0.052, r: 0.0085 });
      k.at([0.022, 0, 0.004], null, () => bottle(k, { color: 'amber', h: 0.047, r: 0.0085, cap: 'amber' }));
      if (k.d === 2) k.at([-0.03, 0, -0.004], null, () => { k.cyl(0.011, 0.011, 0.034, { at: [0, 0.018, 0], seg: 10, kind: 'paper', color: 'felt', snow: 0 }); k.cyl(0.0025, 0.0025, 0.046, { at: [0, 0.023, 0], seg: 6, kind: 'wood', color: 'board', snow: 0 }); }); // prettier-ignore
    });
}
const DUEL = { x: 0.68, z: -0.62 };
/** Three bottles on a barrel. */
function sauces(k, ctx) {
  spot(k, DUEL.x, DUEL.z, -0.25, () => {
    barrel(k, { r: 0.078, h: 0.185, color: 'cedarwood' });
    if (k.d) k.quad(0.12, 0.03, { at: [0, 0.096, 0.0795], ink: ctx.ink.region('sauce'), kind: 'wood', color: 'walnut', snow: 0 });
    if (k.d === 2) k.cyl(0.08, 0.08, 0.008, { at: [0, 0.187, 0], seg: 16, kind: 'wood', color: 'board', snow: 0 });
    else disc(k, 0.08, 8, { at: [0, 0.188, 0], kind: 'wood', color: 'board' });
    for (const [x, c] of [[-0.035, 'pineLight'], [0, 'amber'], [0.035, 'signal']]) k.at([x, 0.191, 0.012], null, () => bottle(k, { color: c, h: 0.062, r: 0.0105, cap: 'ink' })); // prettier-ignore
    if (k.d === 2)
      k.at([0.02, 0.191, -0.035], null, () => {
        k.lathe(
          [
            [0.011, 0],
            [0.0135, 0.034],
            [0.012, 0.034],
            [0.011, 0.03],
          ],
          { seg: 10, kind: 'paint', color: 'felt', rough: 0.15, snow: 0 },
        );
        disc(k, 0.0118, 10, { at: [0, 0.03, 0], kind: 'paint', color: 'felt' });
      }); // a glass of milk, just in case // prettier-ignore
  });
  guest(k, { at: [DUEL.x + 0.02, DUEL.z - 0.18], h: 0.1, seed: 700, as: 'winter', move: 'clap', t: 0.4, rank: 0.5, arms: true });
  guest(k, { at: [DUEL.x + 0.2, DUEL.z + 0.14], h: -2.2, seed: 702, as: 'western', move: 'stand', t: 3, rank: 0 });
}
const BELL = { x: 0.33, z: -0.83 };
function bell(k) {
  k.tube([[BELL.x + 0.09, Y, BELL.z], [BELL.x + 0.09, Y + 0.34, BELL.z], [BELL.x - 0.03, Y + 0.34, BELL.z]], 0.007, { straight: true, steps: 8, seg: 7, kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
  slab(k, 0.09, 0.012, 0.07, { at: [BELL.x + 0.09, Y + 0.006, BELL.z], kind: 'wood', color: 'walnut', snow: 0 });
}
function triangle(k) {
  k.tube([[0, 0, 0], [0, -0.03, 0]], 0.0014, { straight: true, steps: 1, seg: 4, kind: 'straw', color: 'straw', snow: 0 }); // prettier-ignore
  k.tube([[0.006, -0.034, 0], [-0.034, -0.1, 0], [0.034, -0.1, 0], [0.002, -0.04, 0]], 0.0036, { steps: 24, seg: 7, straight: true, ...STEEL }); // prettier-ignore
}

const SEATS = [2.5, -2.3, 0.75, -0.6]; // round the small fire, those who move first
/** Marshmallows. The outside is always black. */
function pit(k) {
  const near = k.d === 2;
  spot(k, PIT.x, PIT.z, 0, () => {
    k.lathe(near ? [[0.05, 0.012], [0.1, 0.03], [0.118, 0.066], [0.108, 0.066], [0.09, 0.036], [0, 0.03]] : [[0.06, 0.012], [0.118, 0.066], [0.09, 0.036], [0, 0.03]], { seg: k.d === 2 ? 20 : 18, ...SOOT }); // prettier-ignore
    if (k.d)
      for (let i = 0; i < 5; i++)
        k.at([0, 0.052, 0], [0, i * 1.25, 0.24], () =>
          k.cyl(0.0105, 0.0105, 0.13, {
            at: [0.02, 0, 0],
            rot: [0, 0, PI / 2],
            seg: k.d === 2 ? 7 : 9,
            kind: 'wood',
            color: 'bark',
            snow: 0,
          }),
        );
    for (let i = 0; i < (k.d ? 5 : 1); i++) k.lathe([[0.026, 0], [0.028, 0.02], [0.016, 0.056], [0, 0.1]], { at: [i ? sin(i * 1.6) * 0.036 : 0, 0.05, i ? cos(i * 1.6) * 0.036 : 0], scale: i ? 0.8 : 1.25, seg: 9, kind: 'flame', color: i % 2 ? 'amber' : 'ember', snow: 0, crease: 3 }); // prettier-ignore
    if (k.d)
      for (let i = 0; i < 11; i++)
        (near ? k.ball.bind(k) : (r, o) => bead(k, r, o))(0.022, {
          at: [sin((i / 11) * TAU) * 0.142, 0.01, cos((i / 11) * TAU) * 0.142],
          scale: [1, 0.75, 1],
          rot: [0, i, 0],
          sub: 1,
          kind: 'rock',
          color: i % 3 ? 'stone' : 'stoneDark',
          snow: 0,
        });
  });
  // four sit on logs, two of them move
  SEATS.forEach((a, i) => {
    const x = PIT.x + 0.165 * sin(a),
      z = PIT.z + 0.165 * cos(a);
    spot(k, x, z, a + PI, () =>
      k.cyl(0.045, 0.045, 0.105, { at: [0, 0.0525, -0.012], seg: k.d === 2 ? 12 : 11, kind: 'wood', color: 'bark', snow: 0 }),
    );
    if (i > 1)
      guest(k, {
        at: [x, z],
        h: a + PI,
        seed: 720 + i * 3,
        as: i % 2 ? 'winter' : 'fan',
        move: roast,
        o: { h: 0.105, seed: i / 4 },
        scale: i === 3 ? 0.74 : 1,
        rank: 0.75,
        carry: stick,
      });
  });
}
/** Ice to the brim. Which bottle is the coldest can only be found out by hand. */
function tub(k) {
  spot(k, TUB.x, TUB.z, 0, () => {
    k.lathe(k.d === 2 ? [[0.105, 0.004], [0.128, 0.082], [0.133, 0.086], [0.128, 0.09], [0.122, 0.082], [0, 0.074]] : [[0.105, 0.004], [0.132, 0.088], [0.122, 0.08], [0, 0.074]], { seg: k.d === 2 ? 24 : 20, ...STEEL }); // prettier-ignore
    const R = rng('tub');
    for (let i = 0; i < [0, 9, 40][k.d]; i++) {
      const a = i * 2.4,
        r = 0.112 * Math.sqrt((i + 0.5) / [1, 9, 40][k.d]),
        s = k.d === 2 ? 0.02 : 0.034;
      k.box(s, s, s, {
        at: [sin(a) * r, 0.08, cos(a) * r],
        rot: [R() * 3, R() * 3, R() * 3],
        kind: 'ice',
        color: 'ice',
        rough: 0.1,
        bevel: 0,
        snow: 0,
      });
    }
    if (k.d) for (let i = 0; i < (k.d === 2 ? 9 : 7); i++) k.at([sin(i * 2.4 + 1) * 0.034 * Math.sqrt(i + 0.6), 0.066, cos(i * 2.4 + 1) * 0.034 * Math.sqrt(i + 0.6)], [0.3 * sin(i * 3), 0, 0.3 * cos(i * 5)], () => bottle(k, { color: ['leatherDark', 'pineLight', 'signal'][i % 3], h: 0.07, r: 0.0125, cap: i % 2 ? 'amber' : 'felt' })); // prettier-ignore
    for (const s of k.d === 2 ? [-1, 1] : []) k.tube([[s * 0.128, 0.07, -0.02], [s * 0.15, 0.066, -0.014], [s * 0.15, 0.066, 0.014], [s * 0.128, 0.07, 0.02]], 0.0035, { steps: 9, seg: 5, caps: false, ...STEEL, color: 'steel' }); // prettier-ignore
  });
  spot(k, TUB.x - 0.12, TUB.z - 0.17, 0.7, () => crate(k, { w: 0.15, h: 0.08, d: 0.11 }));
}

// ---- bulbs and neon ------------------------------------------------------------------------------------------------------
/** How high a string hangs over the floor at x. */
const span = (z) => Math.sqrt(POST * POST - z * z),
  wire = (x, z) => 0.66 - 0.1 * (1 - (x / span(z)) ** 2);
function lines(k) {
  for (const z of LINES) {
    const x = span(z);
    festoon(k, [-x, Y + 0.66, z], [x, Y + 0.66, z], { n: k.d ? 19 : 14, sag: 0.1, r: k.d === 2 ? 0.011 : 0.013 });
    for (const s of [-1, 1]) k.tube([[s * x, Y, z], [s * x, Y + 0.67, z]], 0.0065, { straight: true, steps: 1, seg: 6, caps: false, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
  }
}
const SIGN = { x: 0.14, z: -1.34 },
  tubes = (k, list, color, r = 0.0072) => {
    for (const [line, o] of list) k.tube(line.map(([x, y]) => [x * 0.62, y * 0.62, 0]), r, { steps: line.length * 4, seg: k.d === 2 ? 7 : 6, kind: 'neon', color, snow: 0, ...o }); // prettier-ignore
  };
/** He faces left, as on the oldest signs, and is all ours: long horns, a hat between them, a patch over the shoulder. */
function sign(k) {
  k.at([SIGN.x, Y + 0.6, SIGN.z], null, () => {
    const round = { closed: true };
    tubes(k, [
      [[[-0.3, 0.6], [-0.05, 0.565], [0.22, 0.585], [0.4, 0.62], [0.49, 0.55], [0.47, 0.36], [0.33, 0.29], [0.05, 0.27], [-0.18, 0.25], [-0.31, 0.33], [-0.35, 0.46]], round], // body
      [[[-0.37, 0.6], [-0.45, 0.665], [-0.55, 0.645], [-0.62, 0.52], [-0.65, 0.425], [-0.585, 0.385], [-0.51, 0.44], [-0.41, 0.5]], round], // head
    ], 'neonRed', 0.0085); // prettier-ignore
    tubes(k, [
      [[[-0.53, 0.66], [-0.66, 0.69], [-0.78, 0.8], [-0.8, 0.92]]],
      [[[-0.44, 0.68], [-0.34, 0.73], [-0.24, 0.84], [-0.25, 0.95]]],
    ], 'lantern'); // prettier-ignore
    if (k.d)
      tubes(k, [
        [[[-0.62, 0.72], [-0.56, 0.7], [-0.47, 0.715], [-0.4, 0.76]]], // the hat
        [[[-0.57, 0.71], [-0.585, 0.81], [-0.52, 0.8], [-0.46, 0.825], [-0.45, 0.73]]],
        [[[0.02, 0.5], [0.12, 0.52], [0.18, 0.45], [0.1, 0.38], [0.0, 0.41]], round], // the patch
        [[[-0.535, 0.545], [-0.515, 0.55]]], // an eye
        [[[-0.62, 0.43], [-0.6, 0.435]]],
      ], 'neonBlue', 0.006); // prettier-ignore
    // a frame of dark iron carries him
    const iron = { straight: true, steps: 1, seg: 6, ...SOOT };
    for (const x of [-0.36, 0.3]) k.tube([[x, -0.6, -0.012], [x, 0.4, -0.012]], 0.007, iron); // prettier-ignore
    for (const y of [0.02, 0.38]) k.tube([[-0.5, y, -0.012], [0.42, y, -0.012]], 0.005, iron); // prettier-ignore
  });
}
/** Two pairs of legs to choose from. */
const steerLegs = (n) => (k) => {
  const p = n ? 1 : -1;
  tubes(k, [
    [[[-0.29, 0.31], [-0.31 - 0.05 * p, 0.17], [-0.27 - 0.07 * p, 0.04]]],
    [[[-0.17, 0.25], [-0.17 + 0.06 * p, 0.14], [-0.21 + 0.08 * p, 0.04]]],
    [[[0.32, 0.29], [0.34 - 0.05 * p, 0.17], [0.31 - 0.07 * p, 0.04]]],
    [[[0.46, 0.35], [0.46 + 0.05 * p, 0.17], [0.42 + 0.07 * p, 0.04]]],
  ], 'neonRed', 0.0085); // prettier-ignore
};
const steerTail = (n) => (k) =>
  tubes(k, [[n ? [[0.49, 0.56], [0.6, 0.53], [0.64, 0.4], [0.7, 0.34]] : [[0.49, 0.56], [0.59, 0.6], [0.66, 0.52], [0.74, 0.55]]]], 'neonRed'); // prettier-ignore

// ---- in their hands ----------------------------------------------------------------------------------------------------------
const knife = (k, b) => {
  k.box(0.007, 0.03, 0.009, { at: [-0.069, 0.175, 0.006], kind: 'wood', color: 'walnut', bevel: 0, snow: 0, ...b });
  k.box(0.0025, 0.085, 0.014, { at: [-0.069, 0.122, 0.009], ...STEEL, bevel: 0, ...b });
};
const fork = (k, b) => k.tube([[-0.069, 0.2, 0], [-0.069, 0.07, 0.006]], 0.0028, { straight: true, steps: 1, seg: 5, ...STEEL, ...b }); // prettier-ignore
/** A tray before the chest. */
function loaded(full) {
  return (k, b) =>
    k.at([-0.004, 0.263, 0.1], null, () => {
      k.box(0.09, 0.004, 0.06, { kind: 'metal', color: 'steel', bevel: 0, snow: 0, ...b });
      if (!full) return;
      k.ball(0.021, {
        at: [-0.014, 0.008, 0],
        scale: [1, 0.5, 0.8],
        sub: 1,
        kind: 'leather',
        color: mix('oxblood', 'ink', 0.4),
        snow: 0,
        ...b,
      });
      k.box(0.034, 0.012, 0.012, {
        at: [0.024, 0.008, 0.004],
        rot: [0, 0.5, 0],
        kind: 'paint',
        color: 'amber',
        bevel: 0.003,
        snow: 0,
        ...b,
      });
    });
}
/** Both hands before an open mouth. */
const carves = (b, t, o) => cross(b, t, carve, MOVES.cheer, o.w, o),
  burnt = (b, t, o) => cross(b, t, MOVES.stand, fanning, o.w, o),
  amused = (b, t, o) => cross(b, t, lean, MOVES.clap, o.w, o);
function fanning(b, t, { k = 1 } = {}) {
  const w = 0.25 * sin(t * 13) * k;
  b.armL.rz = 0.2;
  b.armR.rz = -0.2;
  b.armL.rx = -0.9 - w * 0.4;
  b.armR.rx = -0.9 + w * 0.4;
  b.foreL.rx = -1.75 + w;
  b.foreR.rx = -1.75 - w;
  b.head.rx = -0.25;
  b.chest.rx = -0.08;
  b.root.y = 0.008 * abs(sin(t * 6)) * k;
}
const stick = {
  foreR: (k, b) => {
    k.tube([[-0.07, 0.2, -0.002], [-0.071, 0.04, 0.05]], 0.0021, { straight: true, steps: 1, seg: 4, kind: 'wood', color: 'bark', snow: 0, ...b }); // prettier-ignore
    k.cyl(0.0095, 0.0095, 0.02, {
      at: [-0.071, 0.034, 0.052],
      rot: [-0.3, 0, 0],
      seg: 9,
      kind: 'paint',
      color: mix('felt', 'leather', 0.2),
      snow: 0,
      ...b,
    });
  },
};
