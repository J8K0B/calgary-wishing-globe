// A proper dinner. White tables on a dark polished floor, one candle on each, a wagon wheel full of light above them, and the city in brass and glass round the edge.
//
// Floor plan, seen from the doors: in the middle a table for two, round it six more, then seven. The kitchen at the far end with its one flame. The piano in front on
// the right, open toward whoever comes in. It snows a little, from the rafters, and never reaches the floor.
import { TAU, rng } from '../../../core/random.js';
import { css } from '../../../core/palette.js';
import { FLOOR } from '../shape.js';
import { Y, bake, mix, rounds, slab, spot } from './kitchen/craft.js';
import { BENCH, TABLE, bead, bottle, candle, chair, disc, flame, prism } from './kitchen/pantry.js';
import { faced, owned, put, soul } from './kitchen/people.js';
import { Things } from './kitchen/things.js';
import { Way } from './kitchen/ways.js';
import { arm, bow, eat, gaze, keys, lean, serve, smooth, stir, toast } from './kitchen/moves.js';

const { sin, cos, PI, abs, max, min, floor } = Math;
const RIM = 1.555; // where the city stands
/** What people wear who have looked forward to it all week. */
const EVENING = ['wine', 'turquoise', 'ember', 'riverBlue', 'signal', 'amber', 'felt', 'pineLight', 'denim', 'crimson'],
  FRONTS = 6; // so many kinds of house fronts
/** The tables: angle, distance, how large, how many sit there, and turned how far. */
const TABLES = [
  { a: 0, r: 0, w: 0.115, n: 2, turn: PI / 2 },
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ a: ((i + 0.5) / 6) * TAU, r: 0.62, w: 0.15, n: [2, 4, 3, 2, 3, 2][i], turn: i * 1.7 })),
  ...[2, 3, 4, 8, 9, 10, 11].map((i) => ({
    a: (i / 12) * TAU + 0.02,
    r: 1.16,
    w: i % 2 ? 0.17 : 0.145,
    n: [4, 3, 2, 3][i % 4],
    turn: i * 2.3,
  })),
].map((t) => ({ ...t, x: sin(t.a) * t.r, z: cos(t.a) * t.r }));
const PIANO = { x: 0.66, z: 0.97, h: -1.75, lid: 0.74 },
  STOVE = { x: 0.2, z: -1.3 };

export default {
  id: 'dining',
  house: 0.12,
  crowd: 0.35,
  board: ['DINNER', 'IS SERVED'],
  rise: true,
  sound: [['crowd.murmur', 0.22]],
  lod: [3.6, 14],
  ink: 512,
  write(ctx) {
    // a wall in the night. What is left open here lets the light through: somebody still at work, somebody at home
    for (let i = 0; i < FRONTS; i++)
      ctx.ink.region(`front:${i}`, 72, 144, (c, { w, h }) => {
        const R = rng(`front ${i}`),
          nx = 3 + (i % 3),
          ny = 7 + ((i * 2) % 5),
          band = i % 3 === 2;
        c.fillStyle = css(['night', 'ink', 'slate', 'night', 'inkSoft', 'ink'][i]);
        c.fillRect(0, 0, w, h);
        for (let y = 0; y < ny; y++) {
          const late = R() < 0.3 ? 0.85 : 0.42;
          for (let x = 0; x < nx; x++) if (R() < late) c.clearRect(((x + (band ? 0.06 : 0.2)) * w) / nx, ((y + 0.28) * h) / ny, ((band ? 0.88 : 0.6) * w) / nx, (0.5 * h) / ny); // prettier-ignore
        }
      });
  },

  static(k, ctx) {
    floorOf(k);
    TABLES.forEach((t, i) => spot(k, t.x, t.z, t.turn, () => table(k, t, i)));
    spot(k, PIANO.x, PIANO.z, PIANO.h, () => piano(k));
    kitchen(k);
    city(k, ctx);
    const lamps = TABLES.map((t, i) => ({ at: [t.x, Y + 0.16, t.z], color: 'lantern', power: i ? 1.35 : 1.6, radius: 0.5 }));
    lamps.push({ at: [0, Y + 0.8, 0], color: 'lantern', power: 0.7, radius: 1.5 });
    for (const x of [-0.3, 0, 0.3]) lamps.push({ at: [x, Y + 0.28, -1.12], color: 'lantern', power: 0.7, radius: 0.45 });
    lamps.push({ at: [PIANO.x - 0.02, Y + 0.19, PIANO.z + 0.09], color: 'lantern', power: 1.1, radius: 0.34 }); // the candle, and what the gold gives back to the lid
    bake(k, { house: 0.16, ao: 0.6, lamps });
  },

  setup(ctx, h) {
    const waiter = (seed, own) => ({ seed, as: 'plain', top: 'vest', topColor: 'felt', band: 'ink', legColor: 'ink', footColor: 'ink', hat: '', beard: '', scarf: '', carry: { foreR: salver, foreL: napkin }, ...own }); // prettier-ignore
    const people = [
      { seed: 21, as: 'plain', top: 'coat', topColor: 'wine', legColor: 'wine', locks: 'long', scarf: '' }, // two who have only eyes for each other
      { seed: 29, as: 'plain', top: 'coat', topColor: mix('turquoise', 'night', 0.3), legColor: 'ink', locks: 'short', scarf: '' },
      { seed: 35, as: 'plain', top: 'coat', topColor: 'crimson', legColor: 'ink', hat: '', locks: 'curls', scarf: '' }, // at the piano
      { seed: 48, as: 'chef' },
      { seed: 53, as: 'chef', topColor: 'canvas' },
      waiter(61),
      waiter(67, { hands: undefined }),
      waiter(74),
      waiter(79), // prettier-ignore
    ].map((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)));
    const FLAKES = 54,
      R = rng('dinner snow');
    const cast = h.folk(people.map(faced), { near: 5.2, faces: 2 }), // with the set, the crowd and the things that is five draw calls
      own = owned(people),
      things = new Things(ctx, h, 'dining', [chandelier, blaze, ...Array.from({ length: FLAKES }, () => flake)]);
    const flakes = Array.from({ length: FLAKES }, () => ({
      a: R() * TAU,
      r: 0.12 + 1.25 * Math.sqrt(R()),
      t: R(),
      v: 0.026 + 0.016 * R(),
      s: 0.7 + 0.7 * R(),
      w: R() * TAU,
    }));
    const wheel = h.spot({ at: [0, Y + 0.93, 0], color: 'lantern', power: 1.25, reach: 0.8 }),
      stove = h.spot({ at: [STOVE.x, Y + 0.3, STOVE.z + 0.06], color: 'ember', power: 0.7, reach: 0.4 });
    h.spot({
      at: [PIANO.x - 0.2, Y + 1.0, PIANO.z + 0.42],
      to: [PIANO.x, Y + 0.1, PIANO.z],
      color: 'window',
      power: 0.8,
      angle: 0.36,
      soft: 0.8,
      reach: 1.4,
    });
    h.spot({ at: [0, Y + 0.45, -0.95], color: 'lantern', power: 0.6, reach: 0.55 });
    h.spot({ at: [0, Y + 1.35, 0.95], color: 'moon', power: 0.32, reach: 2.2 }); // what comes in from the snow outside
    own[2].h = 0.112;
    let time = 0,
      love = -99,
      fire = -99,
      asked = -99,
      played = 0,
      swell = 0,
      flare = 0;
    h.touch({
      id: 'table-for-two',
      name: 'The table for two',
      meaning: 'They have not opened the menu yet.',
      at: [0, Y + 0.17, 0],
      r: 0.13,
      order: 60,
      focus: { dist: 1.05, az: 0.05, el: 0.24 },
      act() {
        love = time;
        h.play('glass.tap', { gain: 0.45, rate: 1.3, caption: 'two glasses meet' });
      },
    });
    h.touch({
      id: 'dining-piano',
      name: 'The pianist',
      meaning: 'Knows every slow waltz there is, and one hockey song.',
      at: [PIANO.x - 0.05, Y + 0.16, PIANO.z],
      r: 0.17,
      order: 61,
      focus: { dist: 1.2, az: -0.2, el: 0.34 },
      act() {
        if (time - asked < 6) return;
        asked = time;
        h.play('organ', { at: [PIANO.x, 0, PIANO.z], gain: 0.35, caption: 'a piano plays the hockey song' });
      },
    });
    h.touch({
      id: 'dining-kitchen',
      name: 'The kitchen',
      meaning: 'One flame, two cooks, no shouting.',
      at: [STOVE.x, Y + 0.2, STOVE.z + 0.1],
      r: 0.16,
      order: 62,
      focus: { dist: 1.3, az: -0.15, el: 0.26 },
      act() {
        if (time - fire < 4) return;
        fire = time;
        h.play('flame', { at: [STOVE.x, 0, STOVE.z], gain: 0.35, rate: 1.2, caption: 'a flame leaps out of a pan' });
      },
    });
    const [A, B] = [0, 1].map((i) => ({ x: (i ? 1 : -1) * 0.106, h: i ? -PI / 2 : PI / 2 }));
    return {
      update(dt, t) {
        time = t;
        swell += (rise(t - love, 9) - swell) * min(1, dt * 2);
        flare = rise(t - fire, 2.2);
        wheel.set({ power: 1.25 + 0.05 * sin(t * 1.3) * sin(t * 0.71) + 0.55 * swell });
        stove.set({ power: 0.6 + 0.1 * sin(t * 2.3) * sin(t * 1.7) + 1.6 * flare });
        things.put(0, 0, Y + 0.9, 0, 0.012 * sin(t * 0.37), t * 0.013, 0.012 * sin(t * 0.29));
        const f = 1 + 0.12 * sin(t * 5.1) * sin(t * 3.3) + 2.6 * flare;
        things.put(1, STOVE.x, Y + 0.128, STOVE.z + 0.045, 0, t * 0.7, 0, 0.5 + 0.5 * f);
        for (let i = 0; i < FLAKES; i++) {
          const q = flakes[i],
            u = (q.t + t * q.v * (ctx.calm ? 0.6 : 1)) % 1,
            near = i % 3 ? 1 : 1 - 0.75 * swell, // some of it comes to have a look
            r = q.r * near,
            s = q.s * min(1, u * 12, (1 - u) * 5);
          things.put(
            2 + i,
            sin(q.a + 0.4 * u) * r + 0.03 * sin(t * 0.6 + q.w),
            Y + 1.36 - 0.98 * u,
            cos(q.a + 0.4 * u) * r + 0.03 * cos(t * 0.5 + q.w),
            t * 0.5 + q.w,
            t * 0.33 + q.w,
            0,
            s,
          );
        }
        own[0].k = own[1].k = min(1, swell * 1.4);
        put(cast, 0, A.x, 0, A.h, gaze, t, own[0]);
        put(cast, 1, B.x, 0, B.h, gaze, t + 3, own[1]);
        const p = PIANO.h;
        played += dt * (1 + 0.9 * rise(t - asked, 6)); // the hockey song
        put(cast, 2, PIANO.x + sin(p) * 0.115, PIANO.z + cos(p) * 0.115, p + PI, keys, played, own[2]);
        put(cast, 3, STOVE.x, STOVE.z - 0.07, 0, stir, t, own[3]);
        put(cast, 4, -0.2, STOVE.z - 0.03, 0.1, 'work', t * 0.7, own[4]);
        for (let i = 0; i < 4; i++) serves(cast, 5 + i, t + APART[i] * ROUND.long, own[5 + i]);
        things.update();
      },
      dispose: () => things.dispose(),
    };
  },
};

/** Up to 1 and back within so many seconds. */
const rise = (t, long) => (t < long ? sin((t / long) * PI) : 0);
/** The waiters' round: from the kitchen to somebody's table and back, four times, each time to another part of the room. All four of them walk the same one. */
const round = (r, ...at) => at.map((a) => [sin((a / 180) * PI) * r, cos((a / 180) * PI) * r]),
  ROUND = new Way(
    [
      [-0.1, -0.99, 3.4, [-0.1, -1.3]],
      [0.01, -0.86], [0.02, -0.66], [-0.05, -0.47], ...round(0.31, 215, 245, 275, 305, 335), [0.02, 0.33], [0.15, 0.36, 3.2, [0.31, 0.54]], ...round(0.31, 62, 92, 122), [0.13, -0.42], [0.08, -0.62], [0.11, -0.84],
      [0.21, -0.99, 3.4, [0.21, -1.3]],
      [0.36, -0.88], ...round(0.92, 142, 116, 90), [0.81, 0.42, 3.2, [1.02, 0.56]], ...round(0.89, 42, 22), [0.06, 0.83], [-0.02, 0.65], [-0.07, 0.46], ...round(0.31, 322, 285, 250, 215), [-0.08, -0.45], [-0.06, -0.64], [-0.08, -0.85],
      [-0.18, -0.99, 3.4, [-0.18, -1.3]],
      [-0.32, -0.87], ...round(0.92, 220, 245), [-0.93, 0, 3.2, [-1.16, 0.02]], ...round(0.92, 296, 318), ...round(0.88, 340), [-0.06, 0.84], [0.02, 0.65], [0.07, 0.46], ...round(0.31, 38, 75, 110, 145), [0.05, -0.46], [0.02, -0.64], [0.12, -0.86],
      [0.28, -0.99, 3.4, [0.28, -1.3]],
      [0.42, -0.86], ...round(0.83, 135, 110, 85, 58), ...round(0.86, 35, 12), [-0.14, 0.88], [-0.34, 0.86, 3.2, [-0.56, 1.02]], ...round(0.84, 319, 294, 268, 243), ...round(0.86, 222), [-0.32, -0.88],
    ],
    { pace: 0.17 },
  ); // prettier-ignore
// so far apart that no two of them meet where the round crosses itself: never nearer than .09
const APART = [0, 0.197, 0.403, 0.598];
/** At the kitchen he takes what is ready, at a table he bows. */
function serves(cast, i, t, o) {
  const p = ROUND.at(t, 0, 0.72);
  o.k = p.stands < 0 ? p.k : p.stop % 2 ? sin(p.stands * PI) : 0;
  o.w = p.stands < 0 ? 0 : smooth(min(p.stands, 1 - p.stands) * 3.4);
  put(cast, i, p.x, p.z, p.h, p.stands < 0 ? serve : offer, p.stands < 0 ? p.step : t, o);
}
/** The other hand on his back, and a small bow, with the tray level. w: 0 the pose of serve(), 1 at the table. */
function offer(b, t, { k = 0, w = 1 }) {
  bow(b, t, { k: 0.32 * k });
  arm(b, 'R', 0.22, 0.42 - 0.27 * k, 2, 0.25);
  arm(b, 'L', 0.06, 0.1 - 0.45 * w, 0.5 + 0.6 * w, -0.5 + w);
}

// ---- the floor -----------------------------------------------------------------------------------------------------
function floorOf(k) {
  const night = mix('night', 'riverBlue', 0.42);
  rounds(k, 0, FLOOR.r + 0.02, {
    cell: 0.11,
    kind: 'skin',
    rough: 0.25,
    color: night,
    tint: (x, z, r) => mix('night', 'riverBlue', 0.34 + 0.4 * max(0, 1 - r / 1.2)),
  });
  if (!k.d) return;
  // brass let into it: the circle at centre ice, and a rose of the winds for whoever carries a tray
  const brass = { kind: 'metal', color: 'gold', rough: 0.24, snow: 0, crease: 3 },
    ring = (r, w) => k.lathe(k.d === 2 ? [[r + w, 0], [r, 0.0012], [r - w, 0]] : [[r + w, 0.0008], [r - w, 0.0008]], { at: [0, Y + 0.0006, 0], seg: k.d === 2 ? 96 : 90, ...brass }); // prettier-ignore
  ring(0.335, 0.0045);
  ring(0.9, 0.0025);
  ring(1.475, 0.006);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU,
      long = i % 4 === 0 ? 0.305 : i % 2 ? 0.15 : 0.22,
      w = i % 2 ? 0.008 : 0.02,
      p = (r, q) => [sin(a) * r + cos(a) * q, Y + 0.0016, cos(a) * r - sin(a) * q],
      base = 0.155;
    if (long <= base) continue;
    k.emit({ p: [...p(base - 0.03, 0), ...p(base, w), ...p(long, 0), ...p(base, -w)], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], g: [0, 0, 0.1, 0, 0.1, 0.1, 0, 0.1], i: [0, 1, 2, 0, 2, 3] }, brass); // prettier-ignore
  }
}

// ---- the tables ------------------------------------------------------------------------------------------------------
/** A cloth takes the colour of the candle in the middle of it, and hangs down in folds. */
function linen(k, w, i) {
  const n = [8, 16, 30][k.d],
    y = TABLE + 0.002,
    white = { kind: 'cloth', color: 'felt', snow: 0 },
    raw = { p: [0, y, 0], n: [0, 1, 0], g: [0, 0], i: [] };
  (k.d === 2 ? [0.34, 0.67, 1] : [1]).forEach((q, r) => {
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU,
        e = (j + 1) % n,
        b = 1 + (r - 1) * n;
      raw.p.push(sin(a) * w * q, y, cos(a) * w * q);
      raw.n.push(0, 1, 0);
      raw.g.push(sin(a) * w * q, cos(a) * w * q);
      if (r) raw.i.push(b + j, b + n + j, b + n + e, b + j, b + n + e, b + e);
      else raw.i.push(0, 1 + j, 1 + e);
    }
  });
  k.emit(raw, { ...white, tint: (x, _, z) => mix('lantern', 'felt', min(1, 0.25 + (0.9 * Math.hypot(x, z)) / w)) });
  const fold = (u, v) => {
    const a = -u * TAU,
      wave = k.d === 2 ? sin(a * 8 + i) : cos(a * 8), // out and in again from one corner to the next
      f = 1 + v * (0.1 + 0.05 * wave + 0.03 * sin(a * 5 + 2 * i));
    return [sin(a) * w * f, y - 0.12 * v * (1 - 0.06 * sin(a * 4 + i)), cos(a) * w * f];
  };
  k.sheet(fold, n, k.d === 2 ? 3 : 1, { exact: true, ...white });
}
function table(k, t, i) {
  const { w, n } = t;
  linen(k, w, i);
  for (let j = 0; j < n; j++) {
    const a = (j / n) * TAU,
      x = sin(a),
      z = cos(a),
      R = rng(`seat:${i}:${j}`),
      dish = rng(`dish:${i}:${j}`);
    k.at([x * (w + 0.052), 0, z * (w + 0.052)], [0, a + PI, 0], () => {
      if (k.d) chair(k, { color: 'walnut', seat: 'oxblood' });
      if (i === 0) return; // those two move
      const one = R(),
        child = R() < 0.08;
      if (k.d || (j + i) % 2) soul(k, { seed: 3000 + i * 11 + j, as: 'plain', top: R() < 0.6 ? 'coat' : 'shirt', topColor: EVENING[floor(R() * EVENING.length)], legColor: R() < 0.5 ? 'ink' : 'night', scarf: '', rank: R() < 0.4 ? 0.5 : 0, dines: true, move: one < 0.55 ? eat : one < 0.75 ? toast : 'sit', t: R() * 50, o: { h: BENCH, seed: R() }, scale: child ? 0.8 : 1, ...(one >= 0.55 && one < 0.75 ? { carry: { foreR: glassInHand } } : {}) }); // prettier-ignore
    });
    if (!k.d) continue;
    // what is laid before them
    k.at([x * (w - 0.045), TABLE + 0.003, z * (w - 0.045)], [0, a, 0], () => {
      if (k.d < 2) {
        // a gold rim, and something dark in the middle
        disc(k, 0.035, 8, { at: [0, 0.001, 0], kind: 'paint', color: mix('gold', 'amber', 0.4) });
        disc(k, 0.0265, 6, { at: [0, 0.0022, 0], kind: 'paint', color: 'paper' });
        return void disc(k, 0.0135, 4, {
          at: [0, 0.0034, 0],
          kind: 'paint',
          color: ['oxblood', 'ember', 'moss', 'leatherDark'][floor(dish() * 4)],
        });
      }
      disc(k, 0.031, 14, { at: [0, 0.001, 0], kind: 'paint', color: 'paper', rough: 0.25 });
      k.lathe([[0.031, 0.001], [0.033, 0.0035], [0.022, 0.0015]], { seg: 14, kind: 'metal', color: 'gold', snow: 0 }); // prettier-ignore
      if (dish() < 0.75) course(k, dish);
      for (const s of [-1, 1])
        k.box(0.0022, 0.0012, 0.034, { at: [s * 0.041, 0.001, 0], kind: 'metal', color: 'silver', bevel: 0, snow: 0 });
      k.at([0.036, 0, -0.028], null, () => goblet(k, dish() < 0.6 ? 'oxblood' : 'amber'));
    });
  }
  // the light in the middle
  k.at([0, TABLE + 0.002, 0], null, () => {
    if (k.d < 2) return flame(k, [0, 0.02, 0], 0.0115); // from the desk only the light of it is to be seen
    candle(k, { h: i ? 0.036 : 0.05, r: 0.0065 });
    if (i === 0) rose(k);
    else if (i % 3 === 0) k.at([0.034, 0, 0.018], null, () => bottle(k, { color: 'pine', h: 0.074, r: 0.0105, cap: 'oxblood' }));
    else for (let j = 0; j < 5; j++) bead(k, 0.0075, { at: [0.018 * sin(j * 1.3), 0.008, 0.018 * cos(j * 1.3)], kind: 'leaf', color: j % 2 ? 'pineLight' : 'pine', snow: 0 }); // prettier-ignore
  });
}
function course(k, R) {
  const q = R();
  if (q < 0.4) {
    k.ball(0.011, {
      at: [-0.004, 0.006, 0],
      scale: [1.2, 0.5, 0.8],
      sub: 1,
      kind: 'leather',
      color: mix('barn', 'ink', 0.3),
      rough: 0.4,
      snow: 0,
    });
    for (let i = 0; i < 3; i++)
      k.ball(0.0045, { at: [0.013, 0.005, -0.009 + i * 0.008], sub: 0, kind: 'paint', color: i % 2 ? 'amber' : 'pineLight', snow: 0 });
  } else if (q < 0.7)
    disc(k, 0.021, 10, { at: [0, 0.0035, 0], kind: 'paint', color: ['ember', 'moss', 'amber'][floor(R() * 3)], rough: 0.25 });
  else k.box(0.018, 0.012, 0.014, { at: [0, 0.008, 0], kind: 'paint', color: 'leatherDark', rough: 0.4, bevel: 0.002, snow: 0 });
}
function goblet(k, wine) {
  k.lathe([[0.0075, 0], [0.0012, 0.0015], [0.0012, 0.017], [0.0065, 0.024], [0.0072, 0.032], [0.0062, 0.038]], { seg: 8, kind: 'skin', color: 'glass', rough: 0.08, snow: 0, crease: 0.5 }); // prettier-ignore
  disc(k, 0.0066, 8, { at: [0, 0.031, 0], kind: 'paint', color: wine, rough: 0.1 });
}
const glassInHand = (k, b) =>
  k.at([-0.068, 0.178, 0.004], [2.0, 0, 0], () => k.lathe([[0.0012, -0.006], [0.0012, 0.01], [0.0085, 0.018], [0.0095, 0.028], [0.0085, 0.035]], { seg: 9, kind: 'skin', color: 'amber', rough: 0.1, snow: 0, crease: 0.5, ...b })); // prettier-ignore
function rose(k) {
  k.at([0.03, 0, 0.012], null, () => {
    k.lathe([[0.006, 0], [0.0045, 0.02], [0.0055, 0.03]], { seg: 9, kind: 'skin', color: 'glass', rough: 0.08, snow: 0 }); // prettier-ignore
    k.tube([[0, 0.004, 0], [0.002, 0.03, 0], [0.001, 0.05, 0.001]], 0.0011, { steps: 4, seg: 4, kind: 'leaf', color: 'pine', snow: 0 }); // prettier-ignore
    k.ball(0.0075, {
      at: [0.001, 0.054, 0.001],
      sub: 2,
      lump: { amp: 0.0016, freq: 300, seed: 5 },
      kind: 'paint',
      color: 'crimson',
      snow: 0,
    });
  });
}

// ---- the wheel and the snow --------------------------------------------------------------------------------------------------
/** A wagon wheel that has been promoted. */
function chandelier(k) {
  const r = 0.36,
    wood = { kind: 'wood', color: 'cedarwood', snow: 0 },
    iron = { kind: 'metal', color: 'iron', snow: 0 },
    n = 12;
  k.lathe([[r - 0.028, -0.011], [r, -0.011], [r, 0.011], [r - 0.028, 0.011], [r - 0.028, -0.011]], { seg: k.d ? 72 : 60, ...wood }); // prettier-ignore
  k.lathe([[r + 0.0025, -0.012], [r + 0.0025, 0.012]], { seg: k.d ? 72 : 60, ...iron }); // prettier-ignore
  k.lathe([[0, -0.024], [0.04, -0.02], [0.044, 0], [0.036, 0.022], [0, 0.026]], { seg: 18, ...wood, color: 'walnut' }); // prettier-ignore
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      s = sin(a),
      c = cos(a);
    k.tube([[s * 0.036, 0, c * 0.036], [s * (r - 0.02), 0, c * (r - 0.02)]], 0.0085, { straight: true, steps: 1, seg: 9, caps: false, ...wood }); // prettier-ignore
    k.at([s * (r - 0.012), 0.012, c * (r - 0.012)], null, () => {
      k.lathe([[0, 0], [0.013, 0.002], [0.015, 0.007], [0.006, 0.006]], { seg: 12, kind: 'metal', color: 'gold', snow: 0 }); // prettier-ignore
      k.cyl(0.0058, 0.0055, 0.032, { at: [0, 0.021, 0], seg: 10, kind: 'paint', color: 'canvas', glow: 0.12, snow: 0 });
      flame(k, [0, 0.038, 0], 0.0062);
    });
    if (i % 3 === 0) k.tube([[s * (r - 0.02), 0.01, c * (r - 0.02)], [s * 0.012, 0.36, c * 0.012]], 0.0022, { straight: true, steps: 1, seg: 5, caps: false, ...iron }); // prettier-ignore
  }
  k.tube([[0, 0.35, 0], [0, 0.66, 0]], 0.003, { straight: true, steps: 1, seg: 6, caps: false, ...iron }); // prettier-ignore
}
/** Six arms, as every one has. */
function flake(k) {
  const r = 0.0125,
    ice = { kind: 'paint', color: 'snow', glow: 0.1, snow: 0 };
  for (let i = 0; i < 3; i++) for (const f of [1, -1]) { const a = (i / 3) * PI, x = sin(a), z = cos(a), w = r * 0.13; k.emit({ p: [x * r, 0, z * r, z * w, 0, -x * w, -x * r, 0, -z * r, -z * w, 0, x * w], n: Array(4).fill([0, f, 0]).flat(), g: Array(8).fill(0), i: f > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2] }, ice); } // prettier-ignore
}
function blaze(k) {
  k.lathe([[0, 0], [0.012, 0.006], [0.0145, 0.018], [0.008, 0.038], [0, 0.058]], { seg: 14, kind: 'flame', color: 'ember', snow: 0, crease: 3 }); // prettier-ignore
  k.lathe([[0, 0], [0.007, 0.006], [0.0085, 0.013], [0.004, 0.026], [0, 0.036]], { at: [0.002, 0.001, 0.007], seg: 10, kind: 'flame', color: 'amber', snow: 0, crease: 3 }); // prettier-ignore
}

// ---- music ------------------------------------------------------------------------------------------------------------------------
/** A grand piano. The keys are at its +z side, where the pianist sits. */
function piano(k) {
  const white = { kind: 'skin', color: mix('felt', 'canvasDark', 0.25), rough: 0.16, snow: 0 }, // white, or nobody would find it in here
    n = k.d === 2 ? 22 : 12;
  // seen from above: straight on the left, a wave on the right
  const line = [[-0.16, 0.1], [0.16, 0.1]]; // prettier-ignore
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    line.push([0.16 - 0.3 * u ** 1.6 + 0.028 * sin(u * PI * 1.2), 0.1 - 0.42 * sin((u * PI) / 2) ** 1.15]);
  }
  line.push([-0.16, -0.3]);
  const flat = line.map(([x, z]) => [x, -z]).reverse();
  const lay = (y, o, depth) => k.at([0, y, 0], [-PI / 2, 0, 0], () => k.extrude(ccw(flat), depth, o));
  lay(0.155, { ...white, bevel: 0.003 }, 0.055);
  for (const [x, z] of [[-0.12, 0.05], [0.12, 0.05], [-0.09, -0.24]]) k.cyl(0.011, 0.016, 0.13, { at: [x, 0.065, z], seg: 9, ...white }); // prettier-ignore
  if (k.d) {
    // gold inside, and strings
    k.at([0, 0.1835, 0], [-PI / 2, 0, 0], () =>
      k.extrude(ccw(flat.map(([x, y]) => [x * 0.9, y * 0.9 + 0.012])), 0.002, { kind: 'metal', color: 'gold', rough: 0.3, snow: 0 }),
    );
    if (k.d === 2) for (let i = 0; i < 16; i++) k.box(0.0007, 0.0007, 0.2 + 0.1 * (i / 16) * 0.8, { at: [0.11 - i * 0.0145, 0.187, -0.1 - 0.05 * (i / 16)], rot: [0, 0.12, 0], kind: 'metal', color: 'silver', bevel: 0, snow: 0 }); // prettier-ignore
  }
  // the lid stands open toward +x, as always
  k.at([-0.16, 0.185, 0], [0, 0, PIANO.lid], () =>
    k.at([0.16, 0, 0], [-PI / 2, 0, 0], () => k.extrude(ccw(flat), 0.005, { ...white, bevel: 0 })),
  );
  k.tube([[0.11, 0.185, -0.06], [0.06, 0.182 + 0.22 * Math.tan(PIANO.lid), -0.06]], 0.0028, { straight: true, steps: 1, seg: 5, ...white }); // prettier-ignore
  slab(k, 0.32, 0.022, 0.07, { at: [0, 0.148, 0.13], ...white });
  k.box(0.27, 0.003, 0.045, { at: [0, 0.1605, 0.135], kind: 'paint', color: 'paper', rough: 0.3, bevel: 0, snow: 0 });
  if (k.d === 2) for (let i = 0; i < 24; i++) if (![2, 6].includes(i % 7)) k.box(0.0055, 0.004, 0.026, { at: [-0.128 + i * 0.0111, 0.1635, 0.126], ...white, color: 'ink', bevel: 0 }); // prettier-ignore
  if (k.d) k.box(0.13, 0.072, 0.004, { at: [0.04, 0.223, 0.052], rot: [-0.25, 0, 0], ...white, bevel: 0 }); // on the right, on the left the lid comes down
  if (k.d === 2)
    for (const s of [-1, 1])
      k.box(0.05, 0.062, 0.002, {
        at: [0.04 + s * 0.027, 0.224, 0.057],
        rot: [-0.25, 0, 0],
        kind: 'paper',
        color: 'paper',
        bevel: 0,
        snow: 0,
      });
  k.at([0.115, 0.186, 0.06], null, () => candle(k, { h: 0.04, r: 0.006 }));
  // the stool
  k.box(0.14, 0.018, 0.075, { at: [0, 0.101, 0.225], kind: 'leather', color: 'oxblood', bevel: 0.005, snow: 0 });
  for (const s of k.d ? [-1, 1] : []) k.box(0.012, 0.09, 0.06, { at: [s * 0.055, 0.046, 0.225], ...white, bevel: 0 });
}
const ccw = (p) => (p.reduce((s, [x, y], i) => { const [X, Q] = p[(i + 1) % p.length]; return s + x * Q - X * y; }, 0) > 0 ? p : [...p].reverse()); // prettier-ignore

// ---- the kitchen ----------------------------------------------------------------------------------------------------------------------
function kitchen(k) {
  const steel = { kind: 'metal', color: 'silver', rough: 0.32, snow: 0 },
    copper = { kind: 'metal', color: mix('rust', 'gold', 0.45), rough: 0.24, snow: 0 };
  k.at([0, Y, -1.2], null, () => {
    // the counter the plates go over
    slab(k, 0.86, 0.012, 0.12, { at: [0, 0.122, 0.06], kind: 'skin', color: 'plaster', rough: 0.2, snow: 0 });
    slab(k, 0.84, 0.115, 0.1, { at: [0, 0.058, 0.06], kind: 'wood', color: 'walnut', snow: 0 });
    if (k.d)
      for (let i = 0; i < 7; i++)
        k.box(0.108, 0.09, 0.004, { at: [(i - 3) * 0.119, 0.06, 0.112], kind: 'wood', color: 'cedarwood', bevel: 0.0015, snow: 0 });
    // the stove, and its hood in copper
    k.at([STOVE.x, 0, STOVE.z + 1.2], null, () => {
      slab(k, 0.24, 0.11, 0.1, { at: [0, 0.056, 0.035], ...steel });
      k.box(0.235, 0.006, 0.095, { at: [0, 0.114, 0.035], kind: 'metal', color: 'ink', rough: 0.5, bevel: 0, snow: 0 });
      if (!k.d) return;
      k.at([0, 0.118, 0.045], null, () => pan(k, copper));
      k.at([-0.075, 0.118, 0.03], null, () => k.lathe([[0, 0], [0.026, 0], [0.026, 0.034], [0.023, 0.034], [0.023, 0.026], [0, 0.026]], { seg: 14, ...copper })); // prettier-ignore
    });
    k.at([STOVE.x, 0.5, -0.07], null, () => {
      k.lathe([[0.17, 0], [0.17, 0.02], [0.05, 0.12], [0.05, 0.42]], { seg: 4 / [0.28, 0.55, 1][k.d] < 5 ? 5 : 18, scale: [1, 1, 0.62], ...copper }); // prettier-ignore
      if (k.d) k.lathe([[0.173, 0.002], [0.173, 0.012]], { seg: 18, scale: [1, 1, 0.62], kind: 'metal', color: 'gold', snow: 0 }); // prettier-ignore
    });
    // pans in a row, from the largest to the smallest
    if (k.d) {
      k.tube([[-0.42, 0.42, -0.1], [-0.02, 0.42, -0.1]], 0.004, { straight: true, steps: 1, seg: 6, ...steel }); // prettier-ignore
      for (const x of [-0.42, -0.02]) k.tube([[x, 0, -0.1], [x, 0.42, -0.1]], 0.006, { straight: true, steps: 1, seg: 6, kind: 'wood', color: 'walnut', snow: 0 }); // prettier-ignore
      for (let i = 0; i < 6; i++) k.at([-0.385 + i * 0.066, 0.37, -0.094], [PI / 2 - 0.05, 0, 0], () => pan(k, i % 3 === 2 ? steel : copper, 1 - i * 0.09, true)); // prettier-ignore
      for (const y of [0.16, 0.24]) {
        slab(k, 0.4, 0.008, 0.05, { at: [-0.22, y, -0.11], kind: 'wood', color: 'cedarwood', snow: 0 });
        for (let i = 0; i < 7; i++) k.at([-0.39 + i * 0.056, y + 0.004, -0.11], null, () => (i % 2 ? bottle(k, { color: ['pine', 'amber', 'oxblood'][i % 3], h: 0.05, r: 0.008, cap: 'canvas' }) : prism(k, 0.016, 0.018 + 0.006 * (i % 3), k.d === 2 ? 10 : 6, { kind: 'paint', color: 'paper', rough: 0.3 }))); // prettier-ignore
      }
    }
    // three lamps that keep plates warm, and the plates
    for (const x of [-0.3, 0, 0.3]) {
      if (k.d) k.lathe([[0.028, 0], [0.02, 0.018], [0.006, 0.028], [0.002, 0.03], [0.002, 0.3]], { at: [x, 0.27, 0.08], seg: 12, ...copper }); // prettier-ignore
      k.ball(0.011, { at: [x, 0.272, 0.08], sub: 1, kind: 'flame', color: 'lantern', snow: 0 });
      if (k.d) for (const s of [-1, 1]) k.at([x + s * 0.035, 0.1285, 0.072], null, () => { disc(k, 0.021, k.d === 2 ? 12 : 6, { at: [0, 0.001, 0], kind: 'paint', color: 'paper', rough: 0.25 }); if (k.d === 2) k.at([0, 0, 0], null, () => course(k, rng(`pass:${x}${s}`)), 0.66); }); // prettier-ignore
    }
  });
  // somebody watches how it is done
  spot(k, -0.36, -1.0, 2.9, () =>
    soul(k, { seed: 3301, as: 'plain', top: 'coat', topColor: 'turquoise', legColor: 'ink', scarf: '', move: lean, rank: 0.5 }),
  );
}
function pan(k, metal, s = 1, hangs = false) {
  k.lathe([[0, 0], [0.024 * s, 0], [0.029 * s, 0.009 * s], [0.0265 * s, 0.009 * s], [0.022 * s, 0.002], [0, 0.002]], { seg: k.d === 2 ? 15 : 14, ...metal }); // prettier-ignore
  k.box(0.006 * s, 0.003, 0.05 * s, { at: [0, 0.007 * s, hangs ? -0.05 * s : 0.05 * s], kind: 'metal', color: 'iron', bevel: 0, snow: 0 });
}

// ---- the lights of the city all around ----------------------------------------------------------------------------------------------------
/** Low toward the doors, where one looks over it, and higher behind the kitchen. */
function city(k, ctx) {
  const R = rng('dinner city'),
    n = [44, 84, 84][k.d];
  k.lathe([[RIM - 0.05, 0], [RIM - 0.05, 0.02], [RIM + 0.045, 0.02], [RIM + 0.045, 0]], { at: [0, Y, 0], seg: [72, 110, 96][k.d], kind: 'skin', color: 'ink', rough: 0.12, snow: 0 }); // prettier-ignore
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      back = 0.5 - 0.5 * cos(a), // 0 at the doors, 1 at the far end
      town = 0.35 + 0.65 * (0.5 + 0.5 * sin(a * 3 + 0.6)) * (0.6 + 0.4 * sin(a * 7)), // where the towers stand close
      h = (0.035 + (0.075 + 0.21 * back) * town * (0.35 + 0.9 * R())) * (k.d ? 1 : 1.1),
      w = ((TAU * RIM) / n) * (0.62 + 0.33 * R()),
      d = 0.03 + 0.04 * R(),
      style = floor(R() * FRONTS);
    if (abs(a) < 0.1 || abs(a - TAU) < 0.1) continue; // the way in
    if (abs(a - 2.62) < 0.035) continue; // here stands the tower
    k.at([sin(a) * RIM, Y + 0.02 + h / 2, cos(a) * RIM], [0, a, 0], () => {
      const dark = { kind: 'skin', color: mix('night', 'ink', 0.5), rough: 0.3, snow: 0 };
      if (k.d) walls(k, w / 2, h / 2, d / 2, dark);
      else k.box(w, h, d, { ...dark, bevel: 0 });
      if (!k.d)
        return void k.quad(w * 0.6, h * 0.7, {
          at: [0, 0, -d / 2 - 0.001],
          rot: [0, PI, 0],
          kind: 'window',
          color: mix('window', 'ink', 0.6),
          snow: 0,
        });
      for (const s of [-1, 1])
        k.quad(w, h, {
          at: [0, 0, s * (d / 2 + 0.0008)],
          rot: [0, s > 0 ? 0 : PI, 0],
          ink: ctx.ink.region(`front:${style}`),
          kind: 'window',
          color: i % 5 === 2 ? mix('window', 'ice', 0.5) : 'window',
          snow: 0,
        });
      if (h > 0.2 && k.d === 2) bead(k, 0.0035, { at: [0, h / 2 + 0.004, 0], kind: 'neon', color: 'neonRed', snow: 0 }); // for whoever flies over it
    });
  }
  // the Tower, which can be seen from every table
  k.at([sin(2.62) * RIM, Y + 0.02, cos(2.62) * RIM], [0, 2.62, 0], () => {
    k.lathe([[0.014, 0], [0.0085, 0.06], [0.0085, 0.27], [0.013, 0.285]], { seg: 12, kind: 'plaster', color: 'plaster', snow: 0 }); // prettier-ignore
    k.lathe([[0.013, 0.285], [0.027, 0.3], [0.0285, 0.306]], { seg: 14, kind: 'lacquer', color: 'signal', snow: 0 }); // prettier-ignore
    k.lathe([[0.0275, 0.306], [0.0275, 0.316]], { seg: 14, kind: 'flame', color: 'window', snow: 0 }); // prettier-ignore
    k.lathe([[0.029, 0.316], [0.024, 0.325], [0.006, 0.331], [0.005, 0.352], [0, 0.356]], { seg: 14, kind: 'lacquer', color: 'signal', snow: 0 }); // prettier-ignore
    flame(k, [0, 0.354, 0], 0.0045, 'ember');
  });
}

/** Two sides and a roof. The front and the back are windows, and nobody looks from below. */
function walls(k, x, y, z, o) {
  const raw = { p: [], n: [], g: new Array(24).fill(0), i: [] };
  for (const [n, q] of [[[1, 0, 0], [x, -y, z, x, -y, -z, x, y, -z, x, y, z]], [[-1, 0, 0], [-x, -y, -z, -x, -y, z, -x, y, z, -x, y, -z]], [[0, 1, 0], [-x, y, z, x, y, z, x, y, -z, -x, y, -z]]]) { const e = raw.p.length / 3; raw.p.push(...q); raw.n.push(...n, ...n, ...n, ...n); raw.i.push(e, e + 1, e + 2, e, e + 2, e + 3); } // prettier-ignore
  k.emit(raw, o);
}

// ---- in their hands --------------------------------------------------------------------------------------------------------------------------
/** A tray, level when the arm is bent as in serve(). */
const salver = (k, b) =>
  k.at([-0.068, 0.176, 0.004], [2.42, 0, 0], () => {
    k.lathe([[0, 0.012], [0.036, 0.012], [0.04, 0.0165], [0.036, 0.0145], [0, 0.0145]], { seg: 14, kind: 'metal', color: 'silver', snow: 0, ...b }); // prettier-ignore
    k.ball(0.021, { at: [-0.008, 0.016, 0.004], scale: [1, 0.8, 1], sub: 2, kind: 'metal', color: 'silver', rough: 0.18, snow: 0, ...b });
    k.lathe([[0.0065, 0.0145], [0.0065, 0.03], [0.0028, 0.036], [0.0026, 0.044]], { at: [0.021, 0, -0.01], seg: 9, kind: 'paint', color: 'pine', rough: 0.15, snow: 0, ...b }); // prettier-ignore
  });
const napkin = (k, b) => k.box(0.03, 0.045, 0.02, { at: [0.063, 0.215, 0.008], kind: 'cloth', color: 'felt', bevel: 0.004, snow: 0, ...b });
