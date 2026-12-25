// A morning on which everybody has time. The track runs round the floor and they run round it, each at a speed of their own. Inside it stands a rock with ropes on it,
// there is a pool one could boil an egg in (nearly), mats in all colours, and a bench for the knee.
//
// Floor plan, seen from the doors: the rock at the back on the left, the pool on the right, the mats in front on the left, the bench at the back on the right.
import { TAU, clamp, rng } from '../../../core/random.js';
import { css } from '../../../core/palette.js';
import { READ, SHOW, fitText } from '../../../core/ink.js';
import { toWorld } from '../shape.js';
import { S, Y, bake, boards, mix, oblong, patch, slab, spot } from './kitchen/craft.js';
import { bead, stool } from './kitchen/pantry.js';
import { CHAIR, headscarf, join, stroller, turban, wheelchair } from './kitchen/neighbours.js';
import { faced, owned, put } from './kitchen/people.js';
import { Things } from './kitchen/things.js';
import { Pool, shore } from './kitchen/pool.js';
import { belay, climb, cross, float, flow, lowered, praise, pushes, rests, smooth, tend, wheels } from './kitchen/moves.js';

const { sin, cos, PI, abs, min, floor } = Math;
const LANES = [1.07, 1.23, 1.39, 1.555], // the lines between them
  ROCK = { x: -0.43, z: -0.42, h: 1.12 },
  POOL = { x: 0.4, z: 0.2, y: Y + 0.026, r: 0.43, wave: 0.13, turn: 0.9 },
  MATS = { x: -0.42, z: 0.36 },
  BENCH = { x: 0.33, z: -0.63 },
  COLOURS = ['wine', 'ember', 'amber', 'pineLight', 'turquoise', 'riverBlue'];
/** How far the rock comes out at this height (0 the floor .. 1 the top) in this direction. Leaning back, leaning out, a roof, and a head one can sit on. */
const LEVELS = [[0, 0.2], [0.13, 0.172], [0.36, 0.15], [0.56, 0.2], [0.68, 0.212], [0.78, 0.155], [0.9, 0.17], [1, 0.125]]; // prettier-ignore
function rock(a, u) {
  let i = 0;
  while (i < LEVELS.length - 2 && u > LEVELS[i + 1][0]) i++;
  const [u0, r0] = LEVELS[i],
    [u1, r1] = LEVELS[i + 1],
    f = clamp((u - u0) / (u1 - u0));
  return (r0 + (r1 - r0) * f) * (1 + 0.13 * sin(2 * a + 5 * u + 1) + 0.05 * sin(5 * a - 4 * u));
}
/** Those who climb: the side they are on, and whoever holds their rope. */
const ROPES = [0.55, -0.75, 2.1].map((a, i) => ({ a, foot: 0.4 + 0.03 * i, off: [0.16, -0.17, 0.14][i] }));

export default {
  id: 'health',
  house: 1,
  crowd: 0.3,
  board: ['ONE MORE', 'LAP'],
  rise: true,
  sound: [
    ['crowd.murmur', 0.16],
    ['river', 0.12, [POOL.x, Y, POOL.z]],
  ],
  lod: [3.6, 14],
  write(ctx) {
    ctx.ink.region('lanes', 192, 96, (c, { w, h }) => {
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `400 ${h * 0.8}px ${SHOW}`;
      for (let i = 0; i < 3; i++) c.fillText(`${i + 1}`, w * ((i + 0.5) / 3), h * 0.54);
    });
    ctx.ink.region('walk', 768, 96, (c, { w, h }) => {
      c.fillStyle = css('felt');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'WALK, RUN OR ROLL', w * 0.96, h * 0.86, SHOW);
      c.fillText('WALK, RUN OR ROLL', w / 2, h * 0.54);
    });
    ctx.ink.region('deep', 160, 64, (c, { w, h }) => {
      c.fillStyle = css('riverBlue');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'WARM', w * 0.9, h * 0.8, READ, 800);
      c.fillText('WARM', w / 2, h * 0.54);
    });
  },

  static(k, ctx) {
    boards(k, { r: LANES[0] + 0.02, w: 0.075, long: 0.7, color: mix('board', 'felt', 0.5), dark: 'board', tones: 0.5, turn: 0.5 });
    track(k, ctx);
    tower(k);
    basin(k, ctx);
    mats(k);
    bench(k);
    corners(k);
    bake(k, { house: 1.05, ao: 0.6, lamps: [{ at: [POOL.x, Y + 0.05, POOL.z], color: 'turquoise', power: 0.16, radius: 0.85 }] });
  },

  setup(ctx, h) {
    const R = rng('runners');
    /** Bare arms and legs, a singlet and shorts. */
    const sport = (seed, skin, color, below = 'ink', o = {}) => ({ seed, as: 'plain', skin, hands: skin, top: 'shirt', topColor: skin, legColor: skin, footColor: 'felt', trim: skin, hat: '', scarf: '', wide: 1, ...o, carry: join({ chest: singlet(color), hips: trunks(below), legL: leg(1, below), legR: leg(-1, below) }, o.carry ?? {}) }); // prettier-ignore
    const wet = (seed, skin, o = {}) => ({
      seed,
      as: 'plain',
      skin,
      hands: skin,
      top: 'shirt',
      topColor: skin,
      legColor: skin,
      trim: skin,
      hat: '',
      scarf: '',
      glasses: false,
      ...o,
    });
    const [PALE, FAIR, TAN, BROWN, DARK] = [0xe8b795, 0xd4a07a, 0xbd8460, 0x8a5a3c, 0x55331f];
    const people = [
      // on the track: the inner lane has time
      sport(701, FAIR, 'wine', 'ink', { hair: 0xe4e0d8, locks: 'bun' }),
      {
        seed: 707,
        as: 'plain',
        top: 'shirt',
        topColor: 'riverBlue',
        legColor: 'ink',
        footColor: 'felt',
        skin: BROWN,
        carry: stroller('amber'),
      },
      sport(713, TAN, 'amber', 'riverBlue', { size: 0.72, locks: 'braids' }),
      {
        seed: 719,
        as: 'plain',
        top: 'shirt',
        topColor: 'turquoise',
        legColor: 'ink',
        footColor: 'felt',
        locks: 'bald',
        beard: '',
        skin: TAN,
        carry: headscarf('wine'),
      },
      // the middle one has not
      sport(727, DARK, 'signal', 'signal', { locks: 'short' }),
      sport(733, PALE, 'pineLight', 'ink', { locks: 'long', hair: 0xb5542a }),
      sport(739, BROWN, 'ember', 'ink', { locks: 'bald', beard: 'full', carry: turban('ember') }),
      sport(743, FAIR, 'riverBlue', 'riverBlue', { beard: 'full', hair: 0xe4e0d8, locks: 'short' }),
      sport(751, DARK, 'amber', 'ink', { locks: 'bun', carry: { ...headband('felt'), ...wheelchair('signal', { sport: true }) } }), // and the outer one belongs to her
      // on the rock, and on the ropes below it
      sport(757, TAN, 'signal', 'ink', { locks: 'braids', hat: 'helmet', hatColor: 'amber' }),
      sport(761, PALE, 'turquoise', 'ink', { hat: 'helmet', hatColor: 'signal' }),
      sport(769, BROWN, 'amber', 'riverBlue', { hat: 'helmet', hatColor: 'riverBlue', size: 0.8 }),
      { seed: 773, as: 'plain', top: 'shirt', topColor: 'riverBlue', legColor: 'ink', carry: rope(0) },
      { seed: 787, as: 'plain', top: 'shirt', topColor: 'wine', legColor: 'denim', hair: 0xa8a49d, carry: rope(1) },
      { seed: 797, as: 'plain', top: 'shirt', topColor: 'ember', legColor: 'ink', carry: rope(2) },
      // on the mats
      ...COLOURS.slice(0, 5).map((c, i) => ({ seed: 811 + i * 7, as: 'plain', top: 'shirt', topColor: COLOURS[(i + 3) % 6], legColor: ['ink', 'denim', 'wine', 'ink', 'slate'][i], footColor: [FAIR, DARK, PALE, TAN, BROWN][i], skin: [FAIR, DARK, PALE, TAN, BROWN][i], hair: i === 2 ? 0xe4e0d8 : undefined, scarf: '', hat: '' })), // prettier-ignore
      {
        seed: 853,
        as: 'plain',
        top: 'shirt',
        topColor: 'felt',
        legColor: 'turquoise',
        footColor: BROWN,
        skin: BROWN,
        locks: 'bun',
        scarf: '',
        hat: '',
      },
      // in the water
      wet(859, PALE, { hair: 0xe4e0d8, locks: 'short', beard: 'full', carry: towel() }),
      wet(863, DARK, { locks: 'bald', beard: '', carry: cap('signal') }),
      wet(877, FAIR, { locks: 'bald', beard: '', carry: cap('amber'), size: 0.8 }),
      wet(881, TAN, { locks: 'bun', hair: 0xa8a49d }),
      // the knee, and whoever knows about knees
      sport(883, FAIR, 'signal', 'ink', { locks: 'short' }),
      {
        seed: 887,
        as: 'plain',
        top: 'shirt',
        topColor: 'felt',
        legColor: 'turquoise',
        footColor: 'felt',
        skin: DARK,
        locks: 'short',
        hat: '',
        scarf: '',
      },
    ].map((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)));
    const cast = h.folk(people.map(faced), { near: 5.2, faces: 1 }), // the water is a draw call too, and five are enough
      own = owned(people),
      things = new Things(ctx, h, 'health', [duck, bell]),
      water = new Pool(ctx, h, POOL);
    // the sun of a winter morning, as it would come in if there were windows
    const sun = h.spot({ at: [1.5, Y + 1.7, -0.9], to: [-0.1, Y, 0.1], color: 'amber', power: 1.5, angle: 0.95, soft: 0.8, reach: 3 });
    const sky = h.spot({ at: [-1.2, Y + 1.5, 1.1], to: [-0.1, Y, -0.1], color: 'ice', power: 0.45, angle: 0.95, soft: 0.8, reach: 3 });
    h.spot({ at: [POOL.x, Y + 0.12, POOL.z], color: 'turquoise', power: 0.5, reach: 0.4 });
    ctx.vapour.plume({
      at: toWorld([POOL.x, Y + 0.05, POOL.z]),
      rise: 0.16,
      size: 0.075,
      rate: 1.5,
      color: 'felt',
      opacity: 0.17,
      spread: 0.05,
      area: 0.3,
    });
    let time = 0,
      rung = -99,
      squeezed = -99;
    const tapped = h.touch({
      id: 'pool-duck',
      name: 'The duck',
      meaning: 'It has never missed a class.',
      at: [POOL.x, Y + 0.06, POOL.z],
      r: 0.13,
      order: 60,
      focus: { dist: 1.25, az: 0.25, el: 0.4 },
      act() {
        squeezed = time;
        h.play('pop', { at: [POOL.x, 0, POOL.z], gain: 0.6, rate: 1.5, caption: 'a rubber duck squeaks' });
        h.play('splash', { at: [POOL.x, 0, POOL.z], gain: 0.25, delay: 0.25, caption: '' });
      },
    });
    h.touch({
      id: 'the-rock',
      name: 'The rock',
      meaning: 'Whoever comes up rings the bell. Everybody down here claps, every time.',
      at: [ROCK.x, Y + 0.72, ROCK.z],
      r: 0.24,
      order: 61,
      focus: { dist: 2.1, az: -0.35, el: 0.3 },
      act: () => ring(0.8),
    });
    function ring(gain) {
      rung = time;
      h.play('chime', { at: [ROCK.x, Y + ROCK.h, ROCK.z], gain, caption: '' });
      h.play('clap', {
        at: [ROCK.x, 0, ROCK.z],
        gain: 0.5 * gain,
        delay: 0.5,
        caption: gain > 0.6 ? 'a bell rings, and everybody claps' : '',
      });
    }
    // the way up is made of reaches and rests; every one of them lasts as long as it takes
    const way = [47, 61, 53],
      up = [0, 0, 0];
    const lanes = Array.from({ length: 8 }, (_, i) => ({ a: ((i % 4) / 4) * TAU + (R() - 0.5) * 0.5, q: R() * 9 }));
    own[8].h = CHAIR;
    own[1].k = 1;
    for (let i = 0; i < 6; i++) own[15 + i].seed = i === 5 ? 0 : 0.3 + ((i * 0.37) % 1);
    for (let i = 15; i < 27; i++) {
      own[i].does = i < 21 ? flow : tend;
      own[i].k = 0;
    }
    const pond = toWorld([POOL.x, 0, POOL.z]),
      where = [0, 0, 0],
      sides = [0, 1, 2, 3].map((i) => ({ a: [0.4, 2.0, 3.5, 5.1][i], q: i * 1.7 }));
    return {
      update(dt, t) {
        time = t;
        // at night the picture is exposed for the dark outside, and this floor is the lightest of all
        const less = min(1, 1.05 / (ctx.engine.post?.look.exposure || 1)) ** 2;
        sun.set({ power: 1.5 * less });
        sky.set({ power: 0.45 * less });
        for (let i = 0; i < 8; i++) {
          const fast = i > 3,
            r = fast ? 1.31 : 1.15,
            v = fast ? 0.4 : 0.2, // a runner makes three metres in a second, a grandmother one and a half
            a = lanes[i].a + (v * t) / r + 0.16 * sin(t * (0.11 + 0.017 * i) + lanes[i].q),
            move = i === 1 ? pushes : fast || i === 2 ? 'run' : 'walk',
            pace = fast ? 1.32 : i === 2 ? 1.5 : 1.12;
          put(cast, i, sin(a) * r, cos(a) * r, a + PI / 2, move, t * pace + lanes[i].q, own[i], Y, 1, fast ? -0.06 : 0);
        }
        {
          const r = 1.47,
            a = (0.66 * t) / r + 0.3 * sin(t * 0.13);
          put(cast, 8, sin(a) * r, cos(a) * r, a + PI / 2, wheels, t * 1.05, own[8], Y, 1, -0.1);
        }
        for (let i = 0; i < 3; i++) {
          const { a, foot, off } = ROPES[i],
            q = ((t + i * 19 + 8) % way[i]) / way[i],
            // up for four fifths of the time, down in one go
            rise = q < 0.8 ? steps(q / 0.8) : 1 - ease((q - 0.8) / 0.12),
            u = 0.03 + 0.68 * clamp(rise),
            was = up[i];
          up[i] = q;
          if (was < 0.8 && q >= 0.8 && was > 0.5) ring(0.45);
          const o = own[9 + i];
          o.down = smooth(((q - 0.8) * way[i]) / 0.45) * smooth(((0.95 - q) * way[i]) / 0.6);
          o.up = q > 0.87 ? 0 : min(q, 0.81) * way[i] * 0.8; // while he hangs in the rope his hands and feet go back to where he begins
          const hold = rock(a, u + 0.14) + 0.034 + 0.056 * o.down,
            x = ROCK.x + sin(a) * hold,
            z = ROCK.z + cos(a) * hold;
          put(cast, 9 + i, x, z, a + PI, climbs, t, o, Y + 0.016 + u * ROCK.h);
          const fx = ROCK.x + sin(a + off * 1.6) * foot * 1.05,
            fz = ROCK.z + cos(a + off * 1.6) * foot * 1.05;
          put(cast, 12 + i, fx, fz, a + off * 1.6 + PI, belay, t + i * 5, own[12 + i], Y + 0.014);
        }
        for (let i = 0; i < 6; i++) {
          const m = ON_MATS[i];
          own[15 + i].k += clamp(clap(t - rung - 0.12 * i) - own[15 + i].k, -2.4 * dt, 2.4 * dt); // the bell may ring again while they clap
          put(cast, 15 + i, m[0], m[1], m[2], praise, t, own[15 + i]);
        }
        const pat = clamp((t - squeezed) * 3) * clamp((squeezed + 3 - t) * 0.6);
        for (let i = 0; i < 4; i++) {
          const a = sides[i].a + 0.2 * sin(t * 0.07 + i * 2),
            far = 0.56 + 0.1 * sin(t * 0.09 + sides[i].q);
          shore(POOL, a, 0, where);
          const x = POOL.x + (where[0] - POOL.x) * far,
            z = POOL.z + (where[1] - POOL.z) * far;
          water.stir(i, x, z, 0.55);
          put(cast, 21 + i, x, z, a + PI + 0.5 * sin(t * 0.13 + i), float, t, own[21 + i], Y - 0.139);
        }
        own[26].k += clamp(clap(t - rung - 0.3) - own[26].k, -2.4 * dt, 2.4 * dt);
        put(cast, 25, BENCH.x - 0.095, BENCH.z, PI / 2, rests, t, own[25], Y + 0.098, 1, 0, -PI / 2);
        put(cast, 26, BENCH.x + 0.03, BENCH.z + 0.105, PI + 0.1, praise, t, own[26]);
        // the duck goes where the water goes
        const dx = POOL.x + 0.1 * sin(t * 0.083) + 0.05 * sin(t * 0.19 + 1),
          dz = POOL.z + 0.1 * cos(t * 0.071) + 0.03 * sin(t * 0.23);
        things.put(
          0,
          dx,
          POOL.y + 0.004 + 0.003 * sin(t * 1.3) + 0.03 * pat * abs(sin(t * 7)),
          dz,
          0.06 * sin(t * 1.1),
          t * 0.11 + 0.6 * sin(t * 0.17),
          0.08 * sin(t * 0.9) + 0.2 * pat * sin(t * 9),
          1,
        );
        water.stir(4, dx, dz, 0.35 + 0.6 * pat);
        tapped.at[0] = pond[0] + dx - POOL.x;
        tapped.at[2] = pond[2] + dz - POOL.z;
        const g = (t - rung) / 2.4;
        things.put(1, ROCK.x, Y + ROCK.h + 0.135, ROCK.z, 0, 0.4, g < 1 ? 0.8 * (1 - g) ** 2 * sin((t - rung) * 9) : 0);
        things.update();
      },
      dispose() {
        things.dispose();
        water.dispose();
      },
    };
  },
};
const ease = (u) => ((u = clamp(u)), u * u * (3 - 2 * u));
/** Eleven reaches with a rest after each. */
const steps = (u) => {
  const q = clamp(u) * 11,
    i = floor(q);
  return (i + ease((q - i) * 1.7)) / 11;
};
/** Who stands where on the mats: five round a sixth, who shows how it is done. */
function place(i) {
  if (i === 5) return [MATS.x - 0.24, MATS.z - 0.06, 1.45];
  const a = 0.2 + i * 0.63;
  return [MATS.x - 0.24 + sin(a) * 0.4, MATS.z - 0.06 + cos(a) * 0.4, a + PI];
}

/** Hands go up a moment after the bell, and down again when everybody has had enough. */
const climbs = (b, t, o) => cross(b, o.up, climb, lowered, o.down, o, o, t * 0.8);
const clap = (t) => ease((t - 0.3) * 2) * ease((4.4 - t) * 1.3);
const ON_MATS = [0, 1, 2, 3, 4, 5].map(place);

// ---- the track ------------------------------------------------------------------------------------------------------
function track(k, ctx) {
  const red = mix('rust', 'signal', 0.42),
    pale = { kind: 'paint', color: 'felt', rough: 0.7, snow: 0, crease: 3 },
    n = [72, 100, 128][k.d];
  const strip = (r0, r1, y, o) => k.lathe([[r1, 0], [r0, 0]], { at: [0, Y + y, 0], seg: n, ...o }); // prettier-ignore
  strip(LANES[0], LANES[3] + 0.03, 0.002, { kind: 'cloth', color: red, snow: 0, gs: 2 });
  LANES.forEach((r, i) => (k.d || i === 0 || i === 3) && strip(r - 0.0045, r + 0.0045, 0.0032, pale));
  if (!k.d) return;
  // where it begins, and a word of advice at the doors
  const lanes = LANES[3] - LANES[0];
  k.at([(LANES[0] + LANES[3]) / 2, Y + 0.0036, 0.02], [-PI / 2, 0, 0], () => k.quad(lanes, 0.011, pale));
  k.at([(LANES[0] + LANES[3]) / 2, Y + 0.0036, 0.105], [-PI / 2, 0, 0], () => k.quad(lanes, lanes / 2, { ink: ctx.ink.region('lanes'), kind: 'cloth', color: red, snow: 0, gs: 2 })); // prettier-ignore
  const wide = 0.62;
  k.sheet((u, v) => { const a = (u - 0.5) * 2 * wide, r = LANES[3] - 0.022 - v * 0.118; return [sin(a) * r, Y + 0.0036, cos(a) * r]; }, k.d === 2 ? 30 : 16, 1, { exact: true, ink: ctx.ink.region('walk'), kind: 'cloth', color: red, snow: 0, gs: 2 }); // prettier-ignore
}

// ---- the rock ---------------------------------------------------------------------------------------------------------
function tower(k) {
  const n = [6, 9, 13][k.d],
    m = LEVELS.length - 1,
    tones = [
      mix('sandstone', 'felt', 0.3),
      mix('sandstone', 'felt', 0.55),
      mix('ember', 'sandstone', 0.35),
      mix('sandstone', 'amber', 0.35),
      mix('sandstone', 'felt', 0.6),
      mix('ember', 'sandstone', 0.2),
      mix('sandstone', 'felt', 0.45),
    ];
  k.at([ROCK.x, Y, ROCK.z], null, () => {
    // where one falls softly
    k.lathe([[0.47, 0], [0.462, 0.016], [0, 0.016]], { seg: [40, 60, 44][k.d], kind: 'leather', color: 'riverBlue', rough: 0.6, snow: 0 }); // prettier-ignore
    if (k.d) k.lathe([[0.462, 0.0166], [0.442, 0.0166]], { seg: [40, 60, 44][k.d], kind: 'paint', color: 'felt', snow: 0 }); // prettier-ignore
    if (k.d === 2)
      for (let i = 0; i < 8; i++)
        k.box(0.0025, 0.0012, 0.25, {
          at: [sin((i / 8) * TAU) * 0.31, 0.0163, cos((i / 8) * TAU) * 0.31],
          rot: [0, (i / 8) * TAU, 0],
          kind: 'paint',
          color: 'night',
          bevel: 0,
          snow: 0,
        });
    // every plate is flat and has a colour of its own; the layers lie like those along the Red Deer River
    const at = (j, i) => {
      const a = ((j + (i % 2) * 0.5) / n) * TAU,
        u = LEVELS[i][0],
        r = rock(a, u);
      return [sin(a) * r, 0.016 + u * ROCK.h, cos(a) * r];
    };
    const raw = { p: [], n: [], g: [], i: [] },
      color = [];
    const tri = (a, b, c, tone) => {
      const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2]; // prettier-ignore
      let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; // prettier-ignore
      const l = Math.hypot(nx, ny, nz) || 1,
        e = raw.p.length / 3;
      nx /= l;
      ny /= l;
      nz /= l;
      raw.p.push(...a, ...b, ...c);
      for (let q = 0; q < 3; q++) raw.n.push(nx, ny, nz);
      raw.g.push(a[0], a[1], b[0], b[1], c[0], c[1]);
      raw.i.push(e, e + 1, e + 2);
      color.push(tone);
    };
    const R = rng('rock');
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        const a = at(j, i),
          b = at(j + 1, i),
          c = at(j, i + 1),
          d = at(j + 1, i + 1),
          s = tones[i],
          shade = () => mix(s, R() < 0.6 ? 'felt' : 'redrock', 0.2 * R());
        if (i % 2) {
          tri(a, b, d, shade());
          tri(a, d, c, shade());
        } else {
          tri(a, b, c, shade());
          tri(b, d, c, shade());
        }
      }
    for (let j = 0; j < n; j++) tri(at(j, m), at(j + 1, m), [0, 0.016 + ROCK.h + 0.01, 0], tones[1]);
    let v = 0;
    k.emit(raw, { kind: 'plaster', snow: 0, gs: 1.4, tint: () => color[floor(v++ / 3)] });
    // what one holds on to: the same colours in the same places from near and far, or the route would change while somebody hangs in it
    const holds = 92,
      H = rng('holds');
    for (let i = 0; i < holds && k.d; i++) {
      const a = i * 2.39996,
        u = 0.06 + 0.88 * ((i + 0.5) / holds),
        r = rock(a, u) + 0.003,
        s = 0.009 + 0.009 * H(),
        o = { at: [sin(a) * r, 0.016 + u * ROCK.h, cos(a) * r], rot: [H() * 3, a, H() * 3], scale: [1.35, 0.85, 0.8], kind: 'lacquer', color: COLOURS[floor(H() * 6)], snow: 0 }; // prettier-ignore
      if (k.d === 2) k.ball(s, { ...o, sub: 1 });
      else bead(k, s * 1.2, o);
    }
    // a gallows for the bell, and the ropes
    k.tube([[-0.05, ROCK.h, 0], [-0.05, ROCK.h + 0.15, 0], [0.05, ROCK.h + 0.15, 0], [0.05, ROCK.h, 0]], 0.0052, { straight: true, steps: 3, seg: 6, kind: 'metal', color: 'signal', snow: 0 }); // prettier-ignore
    if (!k.d) return;
    ROPES.forEach(({ a, foot, off }, i) => {
      const top = [sin(a) * (rock(a, 0.985) + 0.03), ROCK.h + 0.03, cos(a) * (rock(a, 0.985) + 0.03)],
        o = {
          straight: true,
          steps: 1,
          seg: k.d === 2 ? 5 : 6,
          caps: false,
          kind: 'cloth',
          color: ['signal', 'amber', 'riverBlue'][i],
          snow: 0,
        },
        b = a + off * 1.6;
      k.tube([top, [sin(b) * foot, 0.19, cos(b) * foot]], 0.0028, o);
      k.tube([[top[0] * 0.98, top[1], top[2] * 0.98], [sin(a) * (rock(a, 0.6) + 0.045), 0.02, cos(a) * (rock(a, 0.6) + 0.045)]], 0.0028, o); // prettier-ignore
      k.tube([[0, ROCK.h + 0.03, 0], top], 0.006, { ...o, kind: 'metal', color: 'iron' });
      if (k.d === 2) for (let j = 0; j < 3; j++) k.tube(Array.from({ length: 9 }, (_, q) => [sin(b) * foot + 0.03 * sin((q / 9) * TAU + j), 0.02 + j * 0.003, cos(b) * foot + 0.055 + 0.024 * cos((q / 9) * TAU + j)]), 0.0026, { closed: true, steps: 18, seg: 4, kind: 'cloth', color: ['signal', 'amber', 'riverBlue'][i], snow: 0 }); // prettier-ignore
    });
  });
}

// ---- the pool -------------------------------------------------------------------------------------------------------------
function basin(k, ctx) {
  const n = [20, 72, 72][k.d],
    tile = { kind: 'skin', rough: 0.25, snow: 0, exact: true };
  // stone round it, and a rim of tiles
  const m = [20, 40, 72][k.d];
  patch(
    k,
    Array.from({ length: m }, (_, i) => shore(POOL, (i / m) * TAU, 0.13)),
    { y: 0.0035, kind: 'plaster', color: mix('sandstone', 'felt', 0.45) },
  );
  const edge = k.d === 2 ? [[0.036, 0], [0.034, 0.03], [0.006, 0.032], [0, 0.022]] : [[0.036, 0], [0.034, 0.03], [0, 0.031]], // prettier-ignore
    rows = edge.length - 1;
  let j = 0;
  k.sheet((u, v) => { const [r, y] = edge[Math.round(v * rows)], [x, z] = shore(POOL, u * TAU, r); return [x, Y + y, z]; }, n, rows, { ...tile, crease: 3, tint: () => (floor((j++ % (n + 1)) / 2) % 2 && k.d ? 'riverBlue' : 'felt') }); // prettier-ignore
  if (!k.d) return;
  {
    const [x, z] = shore(POOL, -0.25, 0.085);
    k.at([x, Y + 0.0045, z], [-PI / 2, 0, 0], () =>
      k.quad(0.14, 0.056, { ink: ctx.ink.region('deep'), kind: 'plaster', color: mix('sandstone', 'felt', 0.45), snow: 0 }),
    );
  }
  // two rails to come out by
  const a = 1.25;
  for (const s of [-1, 1]) {
    const p = (r, y) => { const [x, z] = shore(POOL, a, r); return [x + cos(a) * s * 0.035, Y + y, z - sin(a) * s * 0.035]; }; // prettier-ignore
    k.tube([p(-0.035, 0.005), p(-0.025, 0.085), p(0.03, 0.098), p(0.06, 0.06), p(0.062, 0.004)], 0.0042, { steps: k.d === 2 ? 12 : 9, seg: 6, caps: false, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
  }
  // towels, slippers, and somebody's glasses
  const tones = ['signal', 'amber', 'riverBlue', 'wine'];
  [0.62, 2.55, 3.9].forEach((q, i) => {
    const [x, z] = shore(POOL, q, 0.115);
    spot(k, x, z, q + 0.2 * i, () => {
      stool(k, { y: 0.085, r: 0.045, color: 'cedarwood' });
      slab(k, 0.07, 0.014, 0.05, { at: [0, 0.095, 0], kind: 'cloth', color: tones[i], snow: 0 });
      if (k.d === 2)
        for (const s of [-1, 1])
          k.box(0.017, 0.006, 0.042, {
            at: [s * 0.013 + 0.06, 0.006, 0.05],
            rot: [0, 0.2 * s, 0],
            kind: 'leather',
            color: tones[i + 1],
            bevel: 0.002,
            snow: 0,
          });
    });
  });
}

// ---- the mats, the bench, the corners -----------------------------------------------------------------------------------------
function mats(k) {
  for (let i = 0; i < 6; i++) {
    const [x, z, turn] = ON_MATS[i],
      w = 0.118,
      d = 0.33;
    k.at([x, 0, z], [0, turn, 0], () => {
      patch(k, oblong(0, 0, w, d, 0.012, k.d === 2 ? 4 : 1), { y: 0.0045, kind: 'cloth', color: COLOURS[i], snow: 0 });
      if (k.d < 2) return;
      patch(k, oblong(0, 0, w - 0.014, d - 0.014, 0.008, 3), { y: 0.0052, kind: 'cloth', color: mix(COLOURS[i], 'felt', 0.16), snow: 0 });
      k.cyl(0.0085, 0.0085, 0.035, { at: [w / 2 + 0.03, Y + 0.019, -0.06], seg: 10, kind: 'metal', color: COLOURS[(i + 2) % 6], snow: 0 }); // a bottle
    });
  }
}
function bench(k) {
  spot(k, BENCH.x, BENCH.z, PI / 2, () => {
    const L = 0.46;
    slab(k, 0.13, 0.024, L, { at: [0, 0.166, 0], kind: 'leather', color: 'turquoise', rough: 0.45, snow: 0 });
    if (k.d) {
      slab(k, 0.1, 0.02, 0.06, { at: [0, 0.186, -L / 2 + 0.045], kind: 'cloth', color: 'felt', snow: 0 });
      for (const z of [-1, 1])
        for (const x of [-1, 1])
          k.box(0.012, 0.155, 0.012, { at: [x * 0.05, 0.078, z * (L / 2 - 0.05)], kind: 'metal', color: 'silver', bevel: 0, snow: 0 });
    }
  });
  // balls to sit on, which nobody can do for long
  for (const [x, z, r, c] of [
    [0.62, -0.62, 0.075, 'signal'],
    [0.74, -0.5, 0.062, 'amber'],
    [0.55, -0.79, 0.056, 'riverBlue'],
  ]) {
    // prettier-ignore
    k.ball(r, { at: [x, Y + r * 0.97, z], scale: [1, 0.97, 1], sub: k.d === 2 ? 3 : 3, kind: 'skin', color: c, rough: 0.3, snow: 0 });
    if (k.d === 2) for (const y of [-0.4, 0, 0.4]) k.lathe([[r * cos(y) + 0.0004, -0.0012], [r * cos(y) + 0.0018, 0], [r * cos(y) + 0.0004, 0.0012]], { at: [x, Y + r * 0.97 + r * 0.97 * sin(y), z], seg: 30, kind: 'skin', color: c, rough: 0.3, snow: 0 }); // prettier-ignore
  }
  if (!k.d) return;
  // a rack with weights, from the one for beginners upward
  spot(k, 0.06, -0.9, 0.06, () => {
    for (const y of [0.07, 0.15]) slab(k, 0.4, 0.01, 0.06, { at: [0, y, 0], kind: 'metal', color: 'ink', snow: 0 });
    for (const s of [-1, 1]) k.box(0.012, 0.19, 0.06, { at: [s * 0.2, 0.095, 0], kind: 'metal', color: 'ink', bevel: 0, snow: 0 });
    for (let i = 0; i < 10; i++) {
      const r = 0.012 + 0.0016 * i,
        x = ((i % 5) - 2) * 0.077,
        y = (i < 5 ? 0.155 : 0.075) + r;
      for (const s of k.d === 2 ? [-1, 1] : [0])
        k.cyl(r, r, s ? 0.018 : 0.05, {
          at: [x, y, s * 0.021],
          rot: [PI / 2, 0, 0],
          seg: k.d === 2 ? 8 : 9,
          kind: 'lacquer',
          color: COLOURS[(i + 2) % 6],
          snow: 0,
        });
      if (k.d === 2) k.cyl(0.0045, 0.0045, 0.04, { at: [x, y, 0], rot: [PI / 2, 0, 0], seg: 6, kind: 'metal', color: 'silver', snow: 0 });
    }
  });
}
function corners(k) {
  // green things in pots, because it is January
  const places = [[0.0, 0.9, 1], [0.9, -0.28, 0.9], [-0.06, -0.62, 0.8], [-0.93, 0.02, 1.05], [0.93, 0.44, 0.8]]; // prettier-ignore
  places.forEach(([x, z, s], i) =>
    spot(
      k,
      x,
      z,
      i * 1.3,
      () => {
        k.lathe([[0.036, 0], [0.05, 0.075], [0.044, 0.075], [0.04, 0.068], [0, 0.068]], { seg: k.d === 2 ? 14 : 13, kind: 'plaster', color: i % 2 ? 'felt' : 'turquoise', snow: 0 }); // prettier-ignore
        if (!k.d) return void k.ball(0.08, { at: [0, 0.16, 0], sub: 1, kind: 'leaf', color: 'pineLight', snow: 0 });
        // long leaves that hang over
        for (let j = 0; j < 17; j++) {
          const a = j * 2.4,
            up = 0.2 + 0.1 * ((j * 0.37) % 1),
            out = 0.06 + 0.07 * ((j * 0.61) % 1),
            w = 0.013;
          k.sheet((u, v) => { const q = (u - 0.5) * 2 * w * sin(min(1, v * 1.25 + 0.12) * PI * 0.93), r = 0.01 + out * v ** 1.4; return [sin(a) * r + cos(a) * q, 0.066 + up * sin(v * 2.2) * 0.62 + 0.004 * abs(u - 0.5), cos(a) * r - sin(a) * q]; }, k.d, k.d === 2 ? 6 : 3, { exact: true, two: true, kind: 'leaf', color: j % 3 ? 'pineLight' : 'moss', snow: 0 }); // prettier-ignore
        }
      },
      S * s,
    ),
  );
}

// ---- what moves by itself -----------------------------------------------------------------------------------------------------------
/** Round its own middle, afloat. */
function duck(k) {
  const y = { kind: 'skin', color: 'amber', rough: 0.3, snow: 0 };
  k.ball(0.034, { at: [0, 0.018, 0], scale: [0.9, 0.7, 1.18], sub: 3, ...y });
  k.at([0, 0.03, -0.036], [-0.75, 0, 0], () => k.lathe([[0.017, 0], [0.009, 0.014], [0, 0.021]], { seg: 14, scale: [1, 1, 0.6], ...y })); // prettier-ignore
  k.ball(0.021, { at: [0, 0.055, 0.02], sub: 3, ...y });
  k.ball(0.0105, { at: [0, 0.051, 0.041], scale: [1.15, 0.42, 1.1], sub: 2, kind: 'skin', color: 'ember', rough: 0.3, snow: 0 });
  for (const s of [-1, 1]) {
    k.ball(0.0034, { at: [s * 0.0095, 0.062, 0.0365], sub: 1, kind: 'skin', color: 'ink', rough: 0.1, snow: 0 });
    k.ball(0.017, { at: [s * 0.027, 0.024, -0.006], scale: [0.4, 0.62, 1.25], sub: 2, ...y });
  }
}
duck.fine = true;
/** Hangs from its crown. */
function bell(k) {
  k.lathe([[0.03, -0.062], [0.027, -0.05], [0.019, -0.03], [0.016, -0.014], [0.009, -0.004], [0, -0.002]], { seg: 17, kind: 'metal', color: 'gold', snow: 0 }); // prettier-ignore
  k.lathe([[0.026, -0.0615], [0.0275, -0.0575]], { seg: 17, kind: 'metal', color: 'bronze', snow: 0 }); // prettier-ignore
  bead(k, 0.008, { at: [0, -0.063, 0], kind: 'metal', color: 'iron', snow: 0 });
}

// ---- what they wear ------------------------------------------------------------------------------------------------------------------------
const singlet = (color) => (k, b) =>
  k.lathe([[0.0485, 0.181], [0.0475, 0.196], [0.044, 0.232], [0.0468, 0.28], [0.0412, 0.31], [0.031, 0.3235]], { scale: [1.14, 1, 0.86], seg: 17, crease: 0.9, kind: 'cloth', color, snow: 0, ...b }); // prettier-ignore
const trunks = (color) => (k, b) =>
  k.cyl(0.0365, 0.037, 0.056, { at: [0, 0.188, 0], scale: [1.12, 1, 0.86], seg: 13, open: true, kind: 'cloth', color, snow: 0, ...b });
const leg = (s, color) => (k, b) =>
  k.cyl(0.0245, 0.0245, 0.05, { at: [s * 0.0262, 0.165, 0], seg: 11, open: true, kind: 'cloth', color, snow: 0, ...b });
const headband = (color) => ({
  head: (k, b) =>
    k.cyl(0.0372, 0.0368, 0.011, {
      at: [0, 0.3905, 0.001],
      scale: [0.96, 1, 1.0],
      seg: 16,
      open: true,
      kind: 'cloth',
      color,
      snow: 0,
      ...b,
    }),
});
const cap = (color) => ({
  head: (k, b) =>
    k.ball(0.0385, { at: [0, 0.3835, -0.004], scale: [0.95, 0.93, 0.98], sub: 2, kind: 'skin', color, rough: 0.3, snow: 0, ...b }),
});
/** Folded, on the head, as one does in hot water. */
const towel = () => ({ head: (k, b) => { k.box(0.05, 0.012, 0.036, { at: [0, 0.4155, 0.002], rot: [0.06, 0.12, 0], kind: 'cloth', color: 'felt', bevel: 0.004, snow: 0, ...b }); k.box(0.048, 0.01, 0.034, { at: [0.002, 0.426, 0.001], rot: [0.03, 0.2, 0], kind: 'cloth', color: 'turquoise', bevel: 0.004, snow: 0, ...b }); } }); // prettier-ignore
/** A harness, seen from the front. */
const rope = (i) => ({ hips: (k, b) => k.cyl(0.0385, 0.0385, 0.011, { at: [0, 0.2, 0], scale: [1.16, 1, 0.9], seg: 13, open: true, kind: 'cloth', color: ['signal', 'amber', 'riverBlue'][i], snow: 0, ...b }) }); // prettier-ignore
