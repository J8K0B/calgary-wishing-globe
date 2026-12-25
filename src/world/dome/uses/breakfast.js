// The pancake breakfast. The griddle has the shape of a rink, with boards, lines and a goalie, and the pancakes are never all down at once.
//
// Floor plan, seen from the doors: the griddle along the middle, ten volunteers with long turners beside it, the goalie at the far end. Tables in red gingham left
// and right, the chuckwagon behind them on the left, the band on the right, the line in front along the boards. Between tables and griddle people walk about with their plates.
import { TAU, clamp, rng } from '../../../core/random.js';
import { css } from '../../../core/palette.js';
import { HAND, SHOW, fitText } from '../../../core/ink.js';
import { toWorld } from '../shape.js';
import { S, Y, bake, boards, mix, oblong, patch, slab, spot } from './kitchen/craft.js';
import {
  DONE,
  RIM,
  bale,
  barrel,
  bottle,
  bunting,
  cake,
  disc,
  feast,
  mug,
  pancake,
  plate,
  print,
  stack,
  stool,
  strew,
} from './kitchen/pantry.js';
import { faced, owned, put, soul } from './kitchen/people.js';
import { Things } from './kitchen/things.js';
import { Way } from './kitchen/ways.js';
import { eat, fiddle, flip, lean, now, pick, plateful, tiptoe, toast } from './kitchen/moves.js';

const { sin, cos, PI, abs, max, min, hypot, floor } = Math;
const G = { x: 0.3, a: -1.1, b: 0.98, y: 0.112, top: Y + 0.112, r: 0.27 }, // half its width, from where to where, its height over the floor, its corners
  MID = (G.a + G.b) / 2,
  LONG = G.b - G.a,
  STAND = 0.395,
  POSTS = [-0.84, -0.42, 0.0, 0.4, 0.8], // where the volunteers stand along it
  CAKE = 0.034;
const COOKS = [
  ...POSTS.map((z, i) => ({ x: -STAND, z: z + 0.03 * sin(i * 5), side: 1 })),
  ...POSTS.map((z, i) => ({ x: STAND, z: z - 0.05 + 0.03 * sin(i * 3 + 1), side: -1 })),
];
/** Where the pancake of cook i lies when it is not in the air. */
const home = (i) => [COOKS[i].x + COOKS[i].side * 0.2, COOKS[i].z - 0.012 * COOKS[i].side];
const BIG = { x: 0, z: MID, r: 0.105 };
const HOMES = [...COOKS.map((_, i) => home(i)), [BIG.x, BIG.z]];
/** The rest of the batch, in rows, as far as one can see: [x, z, radius, still pale, turn]. */
const BATCH = [];
{
  const R = rng('batch'),
    taken = [...COOKS.map((_, i) => [...home(i), CAKE * 1.5]), [BIG.x, BIG.z, BIG.r + CAKE]];
  for (let z = G.a + 0.075; z < G.b - 0.06; z += 0.079)
    for (let c = -3; c <= 3; c++) {
      const x = c * 0.081 + (R() - 0.5) * 0.008,
        w = z + (R() - 0.5) * 0.008,
        r = CAKE * (0.86 + 0.24 * R()),
        end = max(0, max(w - (G.b - G.r), G.a + G.r - w)), // the corners are round
        wide = end > 0 ? G.x - G.r + Math.sqrt(max(0, G.r * G.r - end * end)) : G.x,
        pale = R() < 0.3,
        turn = R() * 6,
        room = R() < 0.1;
      if (abs(x) < wide - CAKE * 1.05 && !room && !taken.some(([a, b, q]) => hypot(a - x, b - w) < q)) BATCH.push([x, w, r, pale, turn]);
    }
}
const TABLES = 1.3; // how long the four of them are
/** Those who stand far enough from the goal for a proper shot. */
const SHARP = [2, 3, 4, 8, 9];
/** Round the ice somebody always wants to sell something. First the left side, then the right one. */
const ADS = [
  ['BUTTER', 'amber', 'ink'],
  ['SYRUP', 'signal', 'felt'],
  ['MORE BUTTER', 'riverBlue', 'felt'],
  ['SECONDS', 'signal', 'felt'],
  ['THIRDS', 'riverBlue', 'felt'],
  ['A NAP', 'amber', 'ink'],
];

/** A turner on a long handle, in the right hand. */
const turner = (k, b) => {
  k.tube([[-0.069, 0.215, -0.004], [-0.069, 0.075, 0.004]], 0.0034, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'cedarwood', snow: 0, ...b }); // prettier-ignore
  k.box(0.034, 0.046, 0.003, {
    at: [-0.069, 0.052, 0.009],
    rot: [0.32, 0, 0],
    kind: 'metal',
    color: 'silver',
    bevel: 0.001,
    snow: 0,
    ...b,
  });
};
const withPlate = (cakes) => (k, b) =>
  k.at([-0.004, 0.231, 0], null, () => {
    // before the chest: it follows it, and the hands are where it is
    if (k.d) k.lathe([[0, 0.034], [0.03, 0.034], [0.037, 0.039], [0.03, 0.037], [0, 0.037]], { at: [0, 0, 0.098], seg: 13, kind: 'paint', color: 'paper', snow: 0, ...b }); // prettier-ignore
    else k.lathe([[0.028, 0.034], [0.037, 0.039], [0, 0.0375]], { at: [0, 0, 0.098], seg: 26, kind: 'paint', color: 'paper', snow: 0, ...b }); // prettier-ignore
    for (let i = 0; i < cakes; i++)
      k.cyl(0.027, 0.0265, 0.0065, { at: [0.002 * sin(i * 4), 0.041 + i * 0.0068, 0.098 + 0.002 * cos(i * 5)], seg: 11, kind: 'paint', color: i % 2 ? 'strawDark' : mix('strawDark', 'leather', 0.5), snow: 0, ...b }); // prettier-ignore
    if (cakes)
      k.box(0.01, 0.006, 0.01, {
        at: [0, 0.044 + cakes * 0.0068, 0.098],
        kind: 'paint',
        color: mix('amber', 'canvas', 0.62),
        bevel: 0.0015,
        snow: 0,
        ...b,
      });
  });

export default {
  id: 'breakfast',
  house: 0.92,
  crowd: 0.55,
  board: ['COME HUNGRY', 'PANCAKES'],
  rise: true,
  sound: [
    ['griddle', 0.5],
    ['crowd.murmur', 0.25],
  ],
  lod: [3.6, 14],
  write(ctx) {
    // the large ones first: there are only a few of them painted in every frame
    print(ctx, 'checks', TABLES, 0.17);
    // From a few steps away the griddle is a picture of itself, in which every pancake is round. It lies on its side, the goal is on the left
    const long = 960,
      px = long / LONG;
    ctx.ink.region('griddle', long, Math.ceil(G.x * 2 * px), (c, { h }) => {
      const at = (x, z) => [(z - G.a) * px, h / 2 - x * px],
        line = (z, w, color) => ((c.fillStyle = css(color)), c.fillRect((z - w / 2 - G.a) * px, 0, w * px, h));
      line(MID, 0.012, 'signal');
      for (const s of [-1, 1]) line(MID + s * 0.36, 0.014, 'riverBlue');
      c.strokeStyle = css('riverBlue');
      c.lineWidth = 0.011 * px;
      c.beginPath();
      c.arc(...at(0, MID), 0.137 * px, 0, TAU);
      c.stroke();
      for (const [x, z, r, pale] of BATCH) {
        const [X, Z] = at(x, z),
          tone = c.createRadialGradient(X, Z, 0, X, Z, r * px);
        for (const [q, color] of pale ? [[0, mix('straw', 'canvas', 0.3)], [0.85, mix('straw', 'canvas', 0.46)]] : [[0, DONE], [0.85, mix(DONE, 'strawDark', 0.46)]]) tone.addColorStop(q, css(color)); // prettier-ignore
        tone.addColorStop(0.93, css(RIM));
        c.fillStyle = tone;
        c.beginPath();
        c.arc(X, Z, r * px, 0, TAU);
        c.fill();
      }
    });
    const say = (id, w, h, text, color, font) =>
      ctx.ink.region(id, w, h, (c) => {
        c.fillStyle = css(color);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitText(c, text, w * 0.9, h * 0.8, font);
        c.fillText(text, w / 2, h * 0.53);
      });
    say('wagon', 512, 128, 'COME HUNGRY', 'barn', SHOW);
    say('syrup', 256, 128, 'syrup', 'felt', HAND);
    say('rule', 512, 72, 'NO SKATING', 'crimson', SHOW);
    ADS.forEach(([text, , ink]) => say(`ad:${text}`, 336, 64, text, ink, SHOW));
  },

  static(k, ctx) {
    boards(k, { w: 0.095, long: 0.85, color: mix('board', 'canvasDark', 0.42), dark: 'cedarwood', tones: 0.5, turn: 0 });
    griddle(k, ctx);
    goal(k);
    // four long tables
    const jug = (k) => { bottle(k, { color: mix('leather', 'amber', 0.12), h: 0.046, r: 0.013, cap: 'signal' }); }; // prettier-ignore
    const set = {
      seats: 5,
      over: { a: 'signal', b: 'felt', drop: 0.05, print: ctx.ink.region('checks') },
      full: 0.86,
      moves: [eat, eat, toast, 'sit'],
      dish: (k, i, R, there) => {
        const q = R(),
          n = 1 + floor(R() * 4),
          cup = R(),
          turn = R() * 6;
        plate(k, 0.036);
        if (q < (there ? 0.85 : 0.5))
          k.at([0, 0.004, 0], null, () =>
            k.d < 2 && n < 4
              ? disc(k, 0.029, 6, { at: [0, n * 0.006, 0], kind: 'paint', color: DONE })
              : stack(k, n, 0.029, { seed: i, butter: k.d === 2 && n % 3 > 0 }),
          );
        if (cup < 0.6 && (k.d === 2 || i % 2))
          k.at([0.055, 0, -0.012], [0, turn, 0], () => mug(k, { color: ['riverBlue', 'felt', 'signal'][i % 3] }));
      },
      spread: (k, R) => {
        for (let i = 0; i < 3; i++) k.at([(i - 1) * 0.42 + (R() - 0.5) * 0.1, 0, (R() - 0.5) * 0.02], null, () => jug(k));
        for (const x of [-0.2, 0.24]) k.at([x, 0, 0], null, () => { plate(k, 0.045, { color: 'silver' }); k.at([0, 0.006, 0], null, () => stack(k, 9 + floor(R() * 5), 0.036, { seed: x * 100, lean: 0.12 })); }); // prettier-ignore
      },
    };
    [[-0.98, -0.3], [-0.98, 0.5], [0.98, -0.3], [0.98, 0.5]].forEach(([x, z], i) => spot(k, x, z, PI / 2 + 0.03 * sin(i * 7), () => feast(k, TABLES, { seed: 11 + i, as: ['winter', 'western', 'western', 'winter'][i], ...set }))); // prettier-ignore
    wagon(k, ctx);
    band(k);
    line(k);
    for (const [x, z, a, n] of [
      [-1.33, 0.16, 0.2, 1],
      [1.34, 0.12, 0.1, 1],
      [0.62, 1.28, 0.5, 2],
      [-1.2, 0.98, 0.7, 1],
      [1.085, 0.967, -0.7, 2],
    ])
      // prettier-ignore
      spot(k, x, z, a + PI / 2, () => {
        bale(k);
        if (n > 1) k.at([0.02, 0.115, 0.005], [0, 0.3, 0], () => bale(k));
      });
    // two who found a bale to sit on, and one who has not noticed what landed on his hat
    spot(k, 1.085, 0.967, -0.7, () => soul(k, { at: [0.16, 0, 0.05], h: 0.2, seed: 7203, as: 'western', move: 'stand', rank: 0.75, carry: { head: (k, b) => k.at([0.004, 0.432, 0.004], [0.12, 0, 0.1], () => k.cyl(0.05, 0.046, 0.009, { seg: 14, kind: 'paint', color: mix('strawDark', 'leather', 0.5), snow: 0, ...b })) } })); // prettier-ignore
    spot(k, -1.33, 0.16, PI / 2 + 0.2, () =>
      soul(k, { at: [0.02, 0, 0.02], h: 0, seed: 311, as: 'winter', move: eat, o: { h: 0.115 }, t: 3, rank: 0.75 }),
    );
    dog(k);
    // syrup comes in barrels
    spot(k, 0.55, 1.12, -0.5, () => syrup(k, ctx));
    strew(k, 260, (R) => { const a = R() * TAU, r = 1.57 * Math.sqrt(R()); const x = sin(a) * r, z = cos(a) * r; return abs(x) < G.x + 0.03 && z > G.a - 0.02 && z < G.b + 0.02 ? null : [x, z]; }, { y: Y + 0.002, long: 0.026, wide: 0.0011 }); // prettier-ignore
    // flags from post to post behind the tables and the goal. The side of the doors stays open, that is where one looks in
    const post = (a, y = 0.6) => [sin(a) * 1.52, Y + y, cos(a) * 1.52];
    for (const a of [1.3, 2.05, 2.8, -1.3, -2.05, -2.8]) k.tube([post(a, 0), post(a, 0.61)], 0.006, { straight: true, steps: 1, seg: 6, caps: false, kind: 'wood', color: 'felt', snow: 0 }); // prettier-ignore
    for (const [a, b] of [[1.3, 2.05], [2.05, 2.8], [-1.3, -2.05], [-2.05, -2.8], [2.8, -2.8]]) bunting(k, post(a), post(b), { n: 11, sag: 0.08, size: 0.058 }); // prettier-ignore
    bake(k, { house: 0.92, ao: 0.6 });
  },

  setup(ctx, h) {
    const people = [
      ...COOKS.map((c, i) => ({ seed: 901 + i * 7, as: 'chef', hat: 'cowboy', hatColor: 'felt', band: ['signal', 'riverBlue', 'ink'][i % 3], topColor: i % 4 === 1 ? 'signal' : 'felt', legColor: 'denim', carry: { foreR: turner } })), // prettier-ignore
      { seed: 31, as: 'player', hat: 'cowboy', hatColor: 'felt', band: 'signal', carry: keeper },
      { seed: 44, as: 'western', hat: 'cowboy', hatColor: 'felt', carry: { foreL: (k, b) => violin(k, b), foreR: (k, b) => k.tube([[-0.07, 0.19, -0.09], [-0.066, 0.18, 0.1]], 0.0016, { straight: true, steps: 1, seg: 4, kind: 'wood', color: 'walnut', snow: 0, ...b }) } }, // prettier-ignore
      { seed: 57, as: 'western', carry: { chest: (k, b) => banjo(k, b) } },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ seed: 600 + i * 13, as: i % 2 ? 'winter' : 'western', carry: { chest: withPlate(i % 3 ? 1 + (i % 4) : 0) } })), // prettier-ignore
      { seed: 82, as: 'winter', carry: { chest: withPlate(0) } },
      { seed: 83, as: 'western' },
    ];
    const KEEPER = COOKS.length,
      FIDDLER = KEEPER + 1,
      BANJO = KEEPER + 2,
      WALK = KEEPER + 3,
      KIDS = WALK + 6;
    const props = [
      ...COOKS.map(() => (k) => pancake(k, CAKE, { mid: true })),
      (k) => pancake(k, BIG.r, { mid: true, seg: 22 }), //     the one in the middle
      (k) => pancake(k, CAKE * 1.25, { mid: true }), //         a shot on goal
      (k) => k.box(0.045, 0.024, 0.045, { kind: 'paint', color: mix('amber', 'canvas', 0.62), rough: 0.3, bevel: 0.005, snow: 0 }), // butter
      dogHead,
      dogTail,
      (k) => pancake(k, 0.021, { mid: true }), // it does happen
    ];
    const N = COOKS.length,
      SHOT = N + 1,
      BUTTER = N + 2,
      HEAD = N + 3,
      TAIL = N + 4,
      TREAT = N + 5;
    const cast = h.folk(people.map(faced), { near: 5.2, faces: 2 }), // with the set, the crowd and the things that is five draw calls
      own = owned(people),
      things = new Things(ctx, h, 'breakfast', props);
    own[BANJO].h = 0.115;
    for (let i = 0; i < 6; i++) own[WALK + i].k = 1;
    // Each cook has a rhythm of their own. A flight: when it began, how long it takes, how high it goes, how often the pancake turns.
    const jobs = [...COOKS, BIG].map((_, i) => ({ from: -9, long: 1.2, high: 0.3, turns: 1, side: i % 2, next: 0.6 + i * 0.41 }));
    let hopes = 0, //    how much the dog has seen fly
      wags = 0,
      treat = -99, //   when somebody dropped one for him
      wave = -9,
      rolls = 24, //    now and then they all agree
      shot = -9, //     the last shot on goal, who took it, and when the next one comes
      shooter = 4,
      again = 5,
      time = 0;
    for (const z of [-0.7, 0.45]) ctx.vapour.plume({ at: toWorld([0, G.top + 0.03, z]), rise: 0.6, size: 0.05, rate: 1.1, color: 'canvas', opacity: 0.22, spread: 0.2, area: 0.22 }); // prettier-ignore
    h.touch({
      id: 'long-griddle',
      name: 'The long griddle',
      meaning: 'Two blue lines, a red one and a goalie. The rest is butter.',
      at: [0, Y + 0.14, MID],
      r: 0.3,
      order: 60,
      focus: { dist: 2.1, az: 0.5, el: 0.5 },
      act: () => tide(),
    });
    h.touch({
      id: 'breakfast-dog',
      name: 'A dog with hopes',
      meaning: 'He knows about gravity, and he has time.',
      at: [DOG.x, Y + 0.09, DOG.z],
      r: 0.09,
      order: 61,
      focus: { dist: 0.62, az: 0.05, el: 0.34 },
      act: () => {
        treat = time;
        h.play('hound.pant', { at: [DOG.x, 0, DOG.z], gain: 0.5, delay: 0.3, caption: 'a dog pants, full of hope' });
      },
    });
    /** Everybody flips, one after the other, from the doors to the goalie and back. */
    function tide(alone) {
      if (time - wave < 5) return;
      wave = time;
      jobs.forEach((j, i) => {
        const z = i < N ? COOKS[i].z : BIG.z;
        j.next = time + (G.b - z) * 0.55 + (i === N ? 0.5 : 0);
        j.big = true;
      });
      if (!alone) h.play('whoop', { at: [0, 0, MID], gain: 0.5, delay: 1.4, caption: 'they all flip at once' });
    }
    const out = [0, 0, 0],
      GLOVE = [0.074, 0.155, 0.02];
    return {
      update(dt, t) {
        time = t;
        const calm = ctx.calm ? 0.55 : 1;
        let air = 0;
        if (t > rolls) {
          rolls = t + 34 + 22 * Math.random();
          tide(true);
        }
        for (let i = 0; i <= N; i++) {
          const j = jobs[i];
          let u = (t - j.from) / j.long;
          if (u >= 1 && t >= j.next) {
            if (j.from > 0) j.side = (j.side + j.turns) % 2;
            j.from = t;
            u = 0;
            j.high = (i === N ? 0.7 : 0.3 + 0.27 * Math.random()) * (j.big ? 1.35 : 1) * calm;
            j.long = Math.sqrt(j.high) * 2.0; // a little lazier than real ones, or nobody could watch them
            j.turns = i === N ? 1 : j.big ? 3 : 1 + 2 * (Math.random() < 0.3);
            j.next = t + j.long + (i === N ? 14 + 9 * Math.random() : 0.5 + 1.6 * Math.random()) / calm;
            if (Math.random() < 0.16 || j.big) h.play('flapjack', { at: [HOMES[i][0], 0, HOMES[i][1]], gain: 0.4, caption: '' });
            j.big = false;
          }
          u = clamp(u);
          const fly = 4 * u * (1 - u),
            [x, z] = HOMES[i],
            s = i < N ? COOKS[i].side : 1,
            turn = PI * (j.side + j.turns * u);
          air = max(air, fly);
          things.put(
            i,
            x + s * 0.05 * fly * (i < N),
            G.top + 0.006 + (i === N ? 0.008 : 0) + j.high * fly,
            z,
            0.2 * sin(turn * 2) * (fly > 0),
            0,
            -s * turn,
            1 + (i < N ? 0.35 : 0.1) * min(1, fly * 2),
          );
          if (i < N) {
            // the arms are ahead of the pancake: they throw it, and wait for it
            const lead = clamp((t + 0.16 - j.from) / (j.long * 0.42)),
              k = u < 1 ? sin(min(1, lead) * PI) * (0.75 + 0.6 * j.high) : 0;
            own[i].k = k;
            put(cast, i, COOKS[i].x, COOKS[i].z, (COOKS[i].side * PI) / 2, flip, t, own[i]);
          }
        }
        // a shot on goal, every so often: over the whole length and into the glove
        if (t > again) {
          shot = t;
          again = t + 8 + 9 * Math.random();
          shooter = SHARP[floor(Math.random() * SHARP.length)];
        }
        const q = (t - shot) / 1.7,
          fly = clamp(q),
          high = 0.68 * calm,
          sway = 0.05 * sin(t * 0.7) + 0.02 * sin(t * 1.9);
        const save = q < 1.6 ? clamp(q * 1.5 - 0.35) * clamp((1.6 - q) * 4) : 0;
        own[KEEPER].k = save;
        put(cast, KEEPER, sway * (1 - save), G.a - 0.13, 0, guard, t, own[KEEPER]);
        cast.where(KEEPER, 'foreL', GLOVE, out);
        if (q < 1.6) {
          const a = HOMES[shooter],
            u = fly;
          things.put(
            SHOT,
            a[0] + (out[0] - a[0]) * u,
            G.top + (out[1] - G.top) * u + high * 4 * u * (1 - u),
            a[1] + (out[2] - a[1]) * u,
            -u * PI * 5,
            0,
            0,
          );
        } else things.hide(SHOT);
        // butter goes for a slide
        const b = G.a + 0.16 + (LONG - 0.32) * (0.5 + 0.5 * sin(t * 0.11 + 0.8 * sin(t * 0.043)));
        things.put(BUTTER, 0.02 * sin(t * 0.31), G.top + 0.014, b, 0, t * 0.13, 0, clamp((abs(b - MID) - BIG.r - 0.02) * 14)); // under the big one it melts, and nobody minds
        put(cast, FIDDLER, 0.84, -1.08, -0.55, fiddle, t, own[FIDDLER]);
        put(cast, BANJO, 1.02, -0.93, -0.85, pick, t, own[BANJO]);
        // once round the griddle with a plate
        for (let i = 0; i < 6; i++) {
          const p = ROUND.at(t + APART[i] * ROUND.long, 0, 0.8);
          own[WALK + i].k = p.k;
          put(cast, WALK + i, p.x, p.z, p.h, plateful, p.k > 0.02 ? p.step : t, own[WALK + i]);
        }
        put(cast, KIDS, -STAND - 0.02, 0.6, PI / 2, tiptoe, t, own[KIDS], Y, 0.72);
        put(cast, KIDS + 1, STAND + 0.03, 0.17, -PI / 2 + 0.3, tiptoe, t, own[KIDS + 1], Y, 0.66);
        // the dog follows with his nose whatever flies highest, and forgets it as fast
        hopes += (air - hopes) * min(1, dt * 3);
        const since = t - treat,
          eats = now(since, 1e9, 2.6),
          joy = max(hopes * 0.6, eats, clamp(since - 1) * clamp(7 - since)),
          drop = (since - 0.3) / 1.05;
        if (drop > 0 && drop < 1)
          things.put(
            TREAT,
            0.27 + (DOG.x + DOG.mouth[0] - 0.27) * drop,
            G.top + (Y + DOG.mouth[1] - G.top) * drop + 1.05 * drop * (1 - drop),
            DOG.z + 0.07 * (1 - drop) + DOG.mouth[2] * drop,
            0.3,
            0,
            -drop * PI * 2.3,
            1,
          );
        else things.hide(TREAT);
        things.put(
          HEAD,
          DOG.x + DOG.head[0],
          Y + DOG.head[1] + 0.012 * eats,
          DOG.z + DOG.head[2],
          -0.25 - 0.55 * hopes - 0.5 * eats,
          DOG.h + 0.25 * sin(t * 0.9) * (1 - hopes),
          0.16 * sin(t * 0.6),
        );
        things.put(
          TAIL,
          DOG.x - sin(DOG.h) * 0.047,
          Y + 0.012,
          DOG.z - cos(DOG.h) * 0.047,
          0,
          DOG.h + (0.5 * joy + 0.1) * sin((wags += dt * (6 + 5 * joy))),
          0,
        );
        things.update();
      },
      dispose: () => things.dispose(),
    };
  },
};

// ---- the griddle ------------------------------------------------------------------------------------------
function griddle(k, ctx) {
  const rim = oblong(0, MID, G.x * 2, LONG, G.r, k.d === 2 ? 7 : k.d ? 4 : 2),
    n = rim.length,
    wall = (v, out) => (u) => {
      const [x, z] = rim[Math.round((1 - u) * n) % n];
      const l = hypot(x, z - MID) || 1;
      return [x + (x / l) * out, Y + v, z + ((z - MID) / l) * out];
    };
  // boards as round a rink: white, with a yellow foot and a red rail
  for (const [a, b, color] of [[0, 0.022, 'amber'], [0.022, G.y, 'felt']]) k.sheet((u, v) => wall(a + (b - a) * v, 0.012)(u), n, 1, { exact: true, kind: 'lacquer', color, snow: 0, rough: 0.45 }); // prettier-ignore
  const rail = Array.from({ length: n }, (_, i) => wall(G.y + 0.002, 0.004)(i / n));
  k.tube(rail, 0.0085, {
    closed: true,
    straight: true,
    steps: k.d === 2 ? n * 2 : k.d ? n / 0.55 : n / 0.28,
    seg: 7,
    kind: 'lacquer',
    color: 'signal',
    snow: 0,
  });
  if (k.d) {
    const long = (LONG - 2 * G.r) / 3,
      high = G.y - 0.03;
    ADS.forEach(([text, color], i) => {
      const s = i < 3 ? -1 : 1,
        z = G.a + G.r + (((s < 0 ? i : 5 - i) % 3) + 0.5) * long; // from the doors to the goal
      k.at([s * (G.x + 0.0128), Y + 0.024 + high / 2, -z + 2 * MID], [0, (s * PI) / 2, 0], () =>
        k.quad(long * 0.94, high * 0.94, { ink: ctx.ink.region(`ad:${text}`), kind: 'lacquer', color, rough: 0.45, snow: 0 }),
      );
    });
    // round the near end, for everybody who comes in
    k.sheet((u, v) => { const a = (u - 0.5) * 2.3, r = G.r + (k.d === 2 ? 0.0135 : 0.0185); return [0.03 * clamp(a * 6, -1, 1) + sin(a) * r, Y + 0.026 + (high - 0.004) * v, G.b - G.r + cos(a) * r]; }, k.d === 2 ? 24 : 12, 1, { exact: true, ink: ctx.ink.region('rule'), kind: 'lacquer', color: 'felt', rough: 0.45, snow: 0 }); // prettier-ignore
  }
  // hot iron, its lines in enamel, and pancakes in rows
  const iron = { y: G.y - 0.004, color: mix('iron', 'ink', 0.45), rough: 0.42 };
  if (k.d < 2)
    return patch(k, rim, {
      ...iron,
      kind: 'lacquer',
      ink: ctx.ink.region('griddle'),
      uv: (x, z) => [(z - G.a) / LONG, 0.5 + x / (G.x * 2)],
    });
  patch(k, rim, { ...iron, rings: 5, kind: 'metal', metal: 0.55 });
  const lineAt = (z, color, w = 0.012) =>
    k.box(G.x * 2 - 0.02, 0.0016, w, { at: [0, Y + G.y - 0.003, z], kind: 'lacquer', color, bevel: 0, snow: 0 });
  lineAt(MID, 'signal');
  for (const s of [-1, 1]) lineAt(MID + s * 0.36, 'riverBlue', 0.014);
  k.lathe([[0.142, 0], [0.142, 0.0012], [0.132, 0.0012]], { at: [0, Y + G.y - 0.0035, MID], seg: 40, kind: 'lacquer', color: 'riverBlue', snow: 0 }); // prettier-ignore
  for (const [x, z, r, pale, turn] of BATCH)
    k.at([x, Y + G.y - 0.003, z], [0, turn, 0], () => cake(k, r, { pale, tone: (turn * 1.7) % 1 }));
}
/** Behind the far end there is a net, and in front of it a goalie. */
function goal(k) {
  const z = G.a - 0.21,
    w = 0.135,
    t = 0.17,
    red = { kind: 'lacquer', color: 'signal', snow: 0, straight: true, seg: 7 };
  k.tube([[-w, Y, z], [-w, Y + t, z], [w, Y + t, z], [w, Y, z]], 0.006, { steps: 12, ...red }); // prettier-ignore
  if (!k.d) return;
  k.tube([[-w, Y + 0.004, z], [-w * 0.8, Y + 0.004, z - 0.11], [w * 0.8, Y + 0.004, z - 0.11], [w, Y + 0.004, z]], 0.0045, { steps: 12, ...red, color: 'felt' }); // prettier-ignore
  const net = (u, v) => { const q = 1 - (1 - v) ** 2; return [(u - 0.5) * 2 * w * (1 - 0.2 * (1 - v)), Y + t * (1 - (1 - v) ** 2.2), z - 0.11 * (1 - q * v) * (1 - v * v)]; }; // prettier-ignore
  const m = k.d === 2 ? 11 : 5,
    q = k.d === 2 ? 5 : 3;
  for (let i = 0; i <= m; i++) k.tube(Array.from({ length: q + 1 }, (_, j) => net(i / m, j / q)), 0.0011, { straight: true, seg: 3, caps: false, kind: 'wool', color: 'felt', snow: 0 }); // prettier-ignore
  for (let j = 1; j < (k.d === 2 ? 7 : 3); j++) k.tube([net(0, j / (k.d === 2 ? 7 : 3)), net(1, j / (k.d === 2 ? 7 : 3))], 0.0011, { straight: true, steps: 1, seg: 3, caps: false, kind: 'wool', color: 'felt', snow: 0 }); // prettier-ignore
  // what he has caught so far
  for (const [x, n] of [[-0.24, 12], [0.25, 7]]) spot(k, x, z + 0.05, 0, () => { stool(k, { r: 0.05, y: 0.06 }); k.at([0, 0.06, 0], null, () => stack(k, n, 0.052, { seed: n, lean: 0.2 })); }); // prettier-ignore
}
const keeper = {
  shinL: (k, b) => k.box(0.043, 0.125, 0.026, { at: [0.0265, 0.07, 0.022], kind: 'lacquer', color: 'felt', bevel: 0.007, snow: 0, ...b }),
  shinR: (k, b) => k.box(0.043, 0.125, 0.026, { at: [-0.0265, 0.07, 0.022], kind: 'lacquer', color: 'felt', bevel: 0.007, snow: 0, ...b }),
  foreL: (k, b) => {
    k.ball(0.036, { at: [0.074, 0.165, 0.008], scale: [0.72, 1.05, 1], sub: 2, kind: 'leather', color: 'leather', snow: 0, ...b });
    k.ball(0.022, { at: [0.063, 0.165, 0.02], scale: [0.6, 1, 0.8], sub: 1, kind: 'leather', color: 'leatherDark', snow: 0, ...b });
  },
  foreR: (k, b) => {
    k.box(0.016, 0.07, 0.044, { at: [-0.082, 0.19, 0.004], kind: 'lacquer', color: 'felt', bevel: 0.004, snow: 0, ...b });
    // his stick is a turner
    k.tube([[-0.066, 0.27, -0.02], [-0.066, 0.05, 0.05]], 0.0045, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'cedarwood', snow: 0, ...b }); // prettier-ignore
    k.box(0.07, 0.05, 0.004, {
      at: [-0.05, 0.034, 0.055],
      rot: [0.32, 0, 0],
      kind: 'metal',
      color: 'silver',
      bevel: 0.0015,
      snow: 0,
      ...b,
    });
  },
  head: (k, b) => {
    k.lathe([[0.012, 0.334], [0.03, 0.344], [0.037, 0.36], [0.0375, 0.382]], { arc: PI * 1.15, arcStart: -PI * 0.575, seg: 16, kind: 'lacquer', color: 'felt', snow: 0, ...b }); // prettier-ignore
    for (const y of [0.362, 0.371, 0.38]) k.tube([[-0.021, y, 0.034], [0, y, 0.0405], [0.021, y, 0.034]], 0.0014, { steps: 4, seg: 3, kind: 'metal', color: 'iron', snow: 0, ...b }); // prettier-ignore
  },
};
/** Low between the posts, and then the glove goes up. */
function guard(b, t, { k = 0 } = {}) {
  const s = sin(t * 1.3) * (1 - k);
  b.hips.y = -0.014 * (1 - k);
  for (const [L, q] of [['L', 1], ['R', -1]]) { b[`leg${L}`].rx = -0.45 * (1 - 0.7 * k); b[`leg${L}`].rz = q * 0.2; b[`shin${L}`].rx = 0.62 * (1 - 0.7 * k); } // prettier-ignore
  b.hips.x = 0.01 * s;
  b.chest.rx = 0.26 * (1 - k);
  b.head.rx = -0.2 - 0.35 * k;
  b.armL.rz = 0.55 + 0.9 * k;
  b.armL.rx = -0.75 - 0.9 * k;
  b.foreL.rx = -0.8 + 0.4 * k;
  b.armR.rz = -0.4;
  b.armR.rx = -0.5;
  b.foreR.rx = -0.5;
}

// ---- round about ---------------------------------------------------------------------------------------------
/** The chuckwagon that started it: canvas on hoops, a kitchen at its tail. */
function wagon(k, ctx) {
  const word = ctx.ink.region('wagon');
  spot(k, -0.83, -1.01, 0.68, () => {
    const L = 0.62,
      W = 0.2,
      y = 0.13,
      wood = { kind: 'wood', color: mix('riverBlue', 'turquoise', 0.35), snow: 0 };
    // body
    slab(k, L, 0.016, W, { at: [0, y, 0], ...wood, color: 'cedarwood' });
    for (const s of [-1, 1]) {
      slab(k, L, 0.07, 0.01, { at: [0, y + 0.04, (s * W) / 2], kind: 'lacquer', color: wood.color, snow: 0 });
      if (k.d === 2) k.box(L, 0.008, 0.014, { at: [0, y + 0.078, (s * W) / 2], kind: 'lacquer', color: 'amber', snow: 0 });
      for (const [x, r] of [[-0.2, 0.1], [0.21, 0.082]]) wheel(k, [x, r, s * (W / 2 + 0.028)], r); // prettier-ignore
    }
    slab(k, 0.01, 0.07, W, { at: [L / 2, y + 0.04, 0], kind: 'lacquer', color: wood.color, snow: 0 });
    // cover
    const hoop = (u, v, out = 0) => {
      const a = (v - 0.5) * PI * 1.06,
        x = (u - 0.5) * (L + 0.1),
        w = W / 2 + 0.012 + out + 0.012 * cos((u - 0.5) * PI * 2) * 0,
        sag = k.d === 2 ? 0.006 * sin(u * PI * 4) ** 2 : 0;
      return [x * (1 + 0.08 * cos(a)), y + 0.105 + max(-0.045, cos(a) * (0.185 + out - sag)), -sin(a) * w * (1 + 0.1 * cos(a))];
    };
    k.sheet((u, v) => hoop(u, v), k.d === 2 ? 16 : 8, k.d === 2 ? 14 : 14, { two: true, kind: 'cloth', color: 'canvas', snow: 0, exact: k.d === 2, shade: (x) => 1 - 0.12 * abs(sin((x / L) * PI * 4)) }); // prettier-ignore
    if (k.d) k.sheet((u, v) => hoop(0.12 + 0.76 * u, 0.13 + 0.15 * v, 0.005), 10, 5, { ink: word, kind: 'cloth', color: 'canvas', snow: 0 });
    // pole and a barrel of water on the side
    k.tube([[L / 2, 0.09, 0], [L / 2 + 0.3, 0.055, 0]], 0.008, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'weathered', snow: 0 }); // prettier-ignore
    if (k.d) k.at([0.02, y - 0.03, W / 2 + 0.05], null, () => barrel(k, { r: 0.034, h: 0.1 }));
    // the kitchen at the tail, its lid let down
    k.at([-L / 2 - 0.045, y, 0], null, () => {
      slab(k, 0.08, 0.15, W, { at: [0, 0.08, 0], kind: 'wood', color: 'cedarwood', snow: 0 });
      slab(k, 0.13, 0.008, W, { at: [-0.1, 0.01, 0], kind: 'wood', color: 'board', snow: 0 });
      if (k.d === 2) {
        for (let i = 0; i < 9; i++) k.box(0.004, 0.04, 0.052, { at: [-0.042, 0.035 + 0.045 * floor(i / 3), ((i % 3) - 1) * 0.062], kind: 'wood', color: i % 2 ? 'board' : 'leather', bevel: 0.001, snow: 0 }); // prettier-ignore
        k.box(0.006, 0.09, 0.006, { at: [-0.155, -0.03, 0], kind: 'wood', color: 'weathered', snow: 0 });
      }
      k.at([-0.1, 0.014, 0.05], null, () => pot(k));
      k.at([-0.09, 0.014, -0.035], null, () => { plate(k, 0.04, { color: 'silver' }); k.at([0, 0.006, 0], null, () => stack(k, 6, 0.032, { seed: 5 })); }); // prettier-ignore
    });
    k.at([-L / 2 - 0.2, 0, 0.02], null, () => soul(k, { h: PI / 2, seed: 4711, as: 'chef', hat: 'cowboy', hatColor: 'felt', topColor: 'signal', beard: 'full', move: lean, rank: 0.75 }), 1 / 1.35);
  }, S * 1.35); // prettier-ignore
}
function pot(k) {
  k.lathe([[0, 0], [0.024, 0], [0.0225, 0.02], [0.017, 0.046], [0.012, 0.05], [0, 0.056]], { seg: 13, kind: 'metal', color: 'riverBlue', metal: 0.3, rough: 0.35, snow: 0 }); // prettier-ignore
  if (k.d < 2) return;
  k.tube([[0.02, 0.018, 0], [0.036, 0.032, 0], [0.042, 0.046, 0]], (t) => 0.005 - 0.002 * t, { steps: 5, seg: 6, kind: 'metal', color: 'riverBlue', metal: 0.3, snow: 0 }); // prettier-ignore
  k.tube([[-0.02, 0.042, 0], [-0.04, 0.036, 0], [-0.036, 0.012, 0], [-0.022, 0.01, 0]], 0.0022, { steps: 7, seg: 5, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
}
function wheel(k, at, r, n = 10) {
  k.at(at, [PI / 2, 0, 0], () => {
    const wood = { kind: 'wood', color: 'amber', snow: 0 };
    k.lathe(k.d === 2 ? [[r * 0.86, -0.008], [r, -0.008], [r, 0.008], [r * 0.86, 0.008], [r * 0.86, -0.008]] : [[r, -0.008], [r, 0.008], [r * 0.84, 0.008]], { seg: 22, ...wood }); // prettier-ignore
    if (k.d === 2) k.cyl(r * 0.18, r * 0.18, 0.026, { seg: 9, ...wood, color: 'barn' });
    if (k.d === 2)
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; k.box(r * 0.75, 0.006, 0.009, { at: [cos(a) * r * 0.52, 0, sin(a) * r * 0.52], rot: [0, -a, 0], ...wood, bevel: 0 }); } // prettier-ignore
    else if (k.d) for (let i = 0; i < 3; i++) k.box(r * 1.8, 0.006, 0.01, { rot: [0, (i * PI) / 3, 0], ...wood, bevel: 0 });
  });
}
/** Three on bales with whatever has strings. */
function band(k) {
  spot(k, 0.93, -1.0, -0.72, () => {
    slab(k, 0.86, 0.02, 0.42, { at: [0.02, 0.01, 0.0], kind: 'wood', color: 'cedarwood', snow: 0 });
    k.at([-0.18, 0, -0.17], [0, 0.1, 0], () => bale(k));
    k.at([0.22, 0, -0.19], [0, -0.15, 0], () => bale(k));
    k.at([0.2, 0.115, -0.19], [0, 0.35, 0], () => bale(k));
    // a double bass and whoever holds it up
    soul(k, { at: [0.3, 0.02, -0.02], h: -0.2, seed: 77, as: 'western', move: 'strum', t: 1.2, rank: 0.75 });
    k.at([0.265, 0.02, 0.075], [-0.16, 0.35, 0.12], () => bass(k));
  });
  // whoever sits on a bale to play has it under him
  spot(k, 1.02, -0.93, -0.85, () => bale(k, { w: 0.2 }));
}
function bass(k) {
  const body = [[0, 0.02], [0.045, 0.024], [0.066, 0.06], [0.06, 0.095], [0.04, 0.12], [0.044, 0.15], [0.034, 0.185], [0, 0.2]], // prettier-ignore
    full = [...body, ...body.slice(1, -1).reverse().map(([x, y]) => [-x, y])]; // prettier-ignore
  const fine = k.d === 2;
  k.extrude(full, 0.044, { kind: 'lacquer', color: 'barn', rough: 0.3, bevel: fine ? 0.006 : 0, snow: 0, smooth: true });
  k.box(0.014, 0.21, 0.012, { at: [0, 0.29, 0.02], kind: 'wood', color: 'ink', bevel: fine ? 0.002 : 0, snow: 0 });
  if (!k.d) return;
  k.ball(0.014, { at: [0, 0.4, 0.016], scale: [0.7, 1.3, 1], sub: round(k), kind: 'lacquer', color: 'barn', snow: 0 });
  k.box(0.036, 0.016, 0.005, { at: [0, 0.095, 0.03], kind: 'wood', color: 'board', bevel: fine ? 0.001 : 0, snow: 0 });
  if (k.d === 2) for (let i = 0; i < 4; i++) k.tube([[(i - 1.5) * 0.005, 0.05, 0.027], [(i - 1.5) * 0.006, 0.1, 0.034], [(i - 1.5) * 0.0028, 0.385, 0.027]], 0.0006, { straight: true, seg: 3, caps: false, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
}
const violin = (k, b) => {
  // under the chin of whoever has the left arm up
  k.ball(0.021, { at: [0.045, 0.236, 0.012], scale: [1, 1.5, 0.45], sub: 2, kind: 'lacquer', color: 'barn', rough: 0.3, snow: 0, ...b });
  k.tube([[0.05, 0.22, 0.012], [0.066, 0.165, 0.012]], 0.004, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'ink', snow: 0, ...b }); // prettier-ignore
};
const banjo = (k, b) => {
  k.cyl(0.037, 0.037, 0.017, {
    at: [-0.018, 0.215, 0.064],
    rot: [PI / 2 - 0.1, 0, 0],
    seg: 17,
    kind: 'wood',
    color: 'cedarwood',
    snow: 0,
    ...b,
  });
  k.cyl(0.033, 0.033, 0.002, {
    at: [-0.018, 0.216, 0.0735],
    rot: [PI / 2 - 0.1, 0, 0],
    seg: 17,
    kind: 'paint',
    color: 'felt',
    snow: 0,
    ...b,
  });
  k.box(0.13, 0.009, 0.007, { at: [0.07, 0.245, 0.068], rot: [0, 0, 0.33], kind: 'wood', color: 'walnut', snow: 0, ...b });
};
/** The line, as it stands at the doors: paper plates and patience. The last one has a feeling that he will need a bigger plate. */
function line(k) {
  const at = [
    [-0.2, 1.215, 2.7],
    [-0.34, 1.27, 1.9],
    [-0.47, 1.33, 2],
    [-0.595, 1.38, 1.95],
    [-0.72, 1.32, 1.1],
    [-0.84, 1.245, 1],
  ]; // along the boards, so that the sign on the griddle stays free. prettier-ignore
  at.forEach(([x, z, h], i) => k.at([x, Y, z], null, () => soul(k, { h, seed: 5300 + i * 17, as: i % 3 ? 'winter' : 'western', move: plateful, o: { k: 0, seed: i / 7 }, t: i * 3, scale: i === 3 ? 0.7 : 1, rank: i % 2 ? 0.25 : 0.75, carry: { chest: withPlate(i === 0 ? 3 : 0) } }), S)); // prettier-ignore
}
function syrup(k, ctx) {
  const word = ctx.ink.region('syrup');
  // two barrels on a stand, their taps over a row of jugs
  for (const s of [-1, 1]) k.box(0.02, 0.07, 0.17, { at: [s * 0.12, 0.035, 0], kind: 'wood', color: 'weathered', snow: 0 });
  k.at([-0.15, 0.13, 0], [0, 0, -PI / 2], () => barrel(k, { r: 0.062, h: 0.3, color: 'leather' }));
  if (k.d) k.quad(0.15, 0.06, { at: [0, 0.135, 0.0635], rot: [0, 0, 0], ink: word, kind: 'wood', color: 'leather', snow: 0 });
  k.box(0.3, 0.012, 0.07, { at: [0, 0.03, 0.12], kind: 'wood', color: 'board', snow: 0 });
  if (k.d === 2)
    for (let i = 0; i < 4; i++) k.at([-0.1 + i * 0.066, 0.036, 0.12], null, () => bottle(k, { color: mix('leather', 'amber', 0.12), h: 0.046, r: 0.013, cap: i % 2 ? 'signal' : 'felt' })); // prettier-ignore
}

// ---- a dog with hopes ----------------------------------------------------------------------------------------------
const DOG = { x: 0.49, z: 0.6, h: -PI / 2 - 0.2, head: [0, 0.058, 0], mouth: [0, 0.09, 0] };
for (const [p, r] of [[DOG.head, 0.022], [DOG.mouth, 0.046]]) { p[0] = sin(DOG.h) * r; p[2] = cos(DOG.h) * r; } // prettier-ignore
const FUR = { kind: 'fur', color: 'ink', snow: 0 },
  round = (k) => (k.d === 2 ? 2 : 1),
  PALE = { ...FUR, color: 'polar' };
function dog(k) {
  k.at([DOG.x, Y, DOG.z], [0, DOG.h, 0], () => {
    if (!k.d) return void k.cyl(0.03, 0.02, 0.07, { at: [0, 0.035, 0], seg: 12, ...FUR });
    k.ball(0.027, { at: [0, 0.03, -0.018], scale: [0.95, 1.02, 1.1], sub: round(k), ...FUR });
    k.ball(0.0225, { at: [0, 0.046, 0.004], scale: [0.92, 1.35, 0.95], rot: [0.35, 0, 0], sub: round(k), ...FUR });
    k.ball(0.0165, { at: [0, 0.045, 0.0135], scale: [0.85, 1.35, 0.7], sub: round(k), ...PALE });
    k.tube([[-0.017, 0.062, 0.004], [0, 0.053, 0.022], [0.017, 0.062, 0.004], [0, 0.066, -0.013]], 0.0032, { closed: true, steps: k.d === 2 ? 14 : 8, seg: 6, kind: 'cloth', color: 'signal', snow: 0 }); // prettier-ignore
    k.mirror(() => {
      k.tube([[0.011, 0.042, 0.012], [0.012, 0.02, 0.018], [0.012, 0.004, 0.019]], (t) => 0.007 - 0.0022 * t, { steps: 5, seg: 7, ...FUR }); // prettier-ignore
      k.ball(0.0062, { at: [0.012, 0.004, 0.023], scale: [1, 0.75, 1.4], sub: 1, ...PALE });
      k.ball(0.0155, { at: [0.02, 0.018, -0.014], scale: [0.6, 1, 1.15], sub: 1, ...FUR });
      k.ball(0.0062, { at: [0.022, 0.004, 0.006], scale: [1, 0.75, 1.7], sub: 1, ...PALE });
    });
  });
}
/** Pivot in the neck; looks along +z. */
function dogHead(k) {
  k.ball(0.0185, { at: [0, 0.014, 0.004], scale: [0.95, 0.92, 1], ...FUR });
  k.ball(0.0098, { at: [0, 0.0095, 0.0205], scale: [0.86, 0.8, 1.35], sub: 2, ...PALE });
  k.box(0.0055, 0.02, 0.012, { at: [0, 0.021, 0.0155], rot: [-0.6, 0, 0], bevel: 0.0025, ...PALE });
  k.ball(0.0036, { at: [0, 0.0125, 0.0338], sub: 1, kind: 'skin', color: 'ink', rough: 0.25, snow: 0 });
  k.mirror(() => {
    k.ball(0.0027, { at: [0.0078, 0.0195, 0.0178], sub: 1, kind: 'skin', color: 'leatherDark', rough: 0.1, snow: 0 });
    k.sheet((u, v) => [0.0075 + 0.011 * u * (1 - 0.6 * v) + 0.005 * v, 0.026 + 0.013 * v - 0.007 * v * v * u, 0.002 - 0.004 * v + 0.005 * u], 2, 2, { two: true, ...FUR }); // prettier-ignore
  });
  k.box(0.0062, 0.0014, 0.0105, { at: [0, 0.0025, 0.0265], rot: [0.5, 0, 0], kind: 'skin', color: 'wine', bevel: 0.0005, snow: 0 }); // he pants
}
function dogTail(k) {
  k.tube([[0, 0, 0], [0, 0.004, -0.022], [0, 0.017, -0.038]], (t) => 0.0062 - 0.001 * t, { steps: 6, seg: 7, tint: (x, y, z) => (z < -0.03 ? 'polar' : 'ink'), ...FUR }); // prettier-ignore
}

// ---- the way round ------------------------------------------------------------------------------------------------------
/** Past the head of the line for a fresh one, up between the tables and the griddle, round behind the goal, where everybody stops for the next shot, and down again. */
const ROUND = new Way(
  [
    [0.12, 1.09, 3.4, [0.1, 0.8]],
    [0.26, 1.03], [0.36, 0.935], [0.49, 0.86], [0.6, 0.72], [0.635, 0.5], [0.635, 0], [0.63, -0.5], [0.6, -0.84], [0.53, -1.06],
    [0.45, -1.21, 4.2, [0, -1.2]],
    [0.36, -1.37], [0.2, -1.475], [0, -1.508], [-0.19, -1.465], [-0.32, -1.33], [-0.39, -1.17], [-0.49, -1], [-0.58, -0.82], [-0.63, -0.58], [-0.635, 0], [-0.635, 0.5], [-0.6, 0.74], [-0.5, 0.9], [-0.34, 1.03], [-0.16, 1.09],
  ],
  { pace: 0.125 },
); // prettier-ignore
const APART = [0, 0.1, 0.28, 0.42, 0.61, 0.8]; // turns between those who are on it
