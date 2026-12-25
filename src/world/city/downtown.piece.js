// Downtown: fifteen houses in two rows behind the right half of the Dome, low in front and tall behind, with room between them for the Three Sisters.
// Three pieces, so that whoever stands before one block does not pay for the fine work on the others.
import { DOME, GROUND } from '../../core/layout.js';
import { Folk } from '../people/folk.js';
import { CLOCK, RINK, brick, cityHall, paintClock, plus15, rinkHouse } from './downtown/blocks.js';
import { LIFT, crescent, granite, platform, pyramid, slab, slant, steps, twist } from './downtown/towers.js';

const { sin, cos, PI } = Math,
  FLOOR = GROUND + 0.06; // downtown stands on one level

/** Where a house stands: its angle behind the Dome, its distance from the middle of it, and how far it is turned away from facing it. */
const spot = (a, q, turn = 0) => ({ x: DOME.x + sin(a) * q, z: DOME.z - cos(a) * q, h: -a + turn });
/** A point of a house, [x, y, z] in its own frame, in the world. */
const of = ({ x, z, h }, [px, py, pz]) => [x + px * cos(h) + pz * sin(h), FLOOR + py, z - px * sin(h) + pz * cos(h)];

const S = {
  bootShop: spot(0.2, 5.74, 0.05),
  hall: spot(0.325, 5.74),
  granite: spot(0.445, 5.75),
  rink: spot(0.553, 5.74),
  bank: spot(0.668, 5.72),
  bakery: spot(0.768, 5.74, -0.04),
  steps: spot(0.862, 5.74),
  corner: spot(0.948, 5.72, -0.05),
  ribs: spot(0.21, 6.24),
  pyramid: spot(0.334, 6.2),
  crescent: spot(0.497, 6.27),
  slantA: spot(0.642, 6.2),
  slantB: spot(0.734, 6.2),
  twist: spot(0.835, 6.18, 0.12),
  slab: spot(0.938, 6.2),
};
const BLOCKS = [
  {
    id: 'downtown-hall',
    houses: [
      [
        'bootShop',
        (k, ctx) =>
          brick(k, ctx, { floors: 2, awning: 'turquoise', sign: 'BOOTS & SADDLES', words: 'GOOD|boots|TAKE YOU FAR', people: 900 }),
      ],
      ['hall', cityHall],
      ['ribs', (k) => slab(k, { h: 2.2, w: 0.55, t: 0.28, seed: 2 })],
      ['pyramid', (k) => pyramid(k, { h: 2.9 })],
    ],
    bridges: [
      ['ribs', [0.27, 0], 'pyramid', [-0.21, 0], 0.42, 1],
      ['pyramid', [0.21, 0], 'crescent', [-0.38, 0.1], 0.62, 2],
    ],
  },
  {
    id: 'downtown',
    houses: [
      ['granite', (k) => granite(k, { h: 1.95 })],
      ['rink', rinkHouse],
      ['bank', (k) => slab(k, { h: 1.5, w: 0.55, t: 0.36, bands: true, color: 'canvasDark', seed: 4 })],
      ['crescent', (k) => crescent(k, { h: 3.9 })],
      ['slantA', (k) => slant(k, { h: 3.0, way: 1 })],
    ],
    bridges: [
      ['granite', [0.21, 0.02], 'rink', [-0.3, 0.02], 0.34, 3],
      ['rink', [0.3, 0.04], 'bank', [-0.26, 0.04], 0.34, 4],
      ['crescent', [0.38, 0.1], 'slantA', [-0.19, 0], 0.62, 5],
    ],
  },
  {
    id: 'downtown-east',
    houses: [
      ['bakery', (k, ctx) => brick(k, ctx, { w: 0.46, floors: 3, color: 'rust', awning: 'denim', sign: 'SOURDOUGH', people: 930 })],
      ['steps', (k) => steps(k, { h: 2.35 })],
      ['corner', (k) => slab(k, { h: 1.25, w: 0.36, t: 0.36, bands: true, color: 'sandstone', seed: 7 })],
      ['slantB', (k) => slant(k, { h: 3.35, way: -1 })],
      ['twist', (k) => twist(k, { h: 2.7 })],
      ['slab', (k) => slab(k, { h: 2.45, w: 0.5, t: 0.3, seed: 5 })],
    ],
    bridges: [
      ['slantB', [0.19, 0], 'twist', [-0.2, 0], 0.42, 6],
      ['twist', [0.2, 0], 'slab', [-0.24, 0], 0.62, 7],
    ],
  },
];

const piece = ({ id, houses, bridges }) => ({
  id,
  anchor: { x: 0, z: 0, h: 0, y: 0 },
  lod: [2.4, 12],
  static(k, ctx) {
    for (const [name, build] of houses) {
      const s = S[name];
      k.at([s.x, FLOOR, s.z], [0, s.h, 0], () => build(k, ctx));
    }
    for (const [from, [ax, az], to, [bx, bz], y, seed] of bridges) {
      const a = of(S[from], [ax, 0, az]),
        b = of(S[to], [bx, 0, bz]);
      plus15(k, [a[0], a[2]], [b[0], b[2]], FLOOR + y, seed);
    }
  },
  setup: (ctx, h) => SETUP[id]?.(ctx, h),
});

/** What falls out of a door or a shop window onto the snow. */
const spill = (h, house, z, power, radius) => h.lamp({ at: of(house, [0, 0.16, z]), color: 'amber', power, radius });

/** Warm air from a roof. The service that makes it may start after us. */
function steam(ctx, list) {
  const on = [],
    off = ctx.bus.on('world:built', () => list.forEach((o) => on.push(ctx.vapour.plume(o))));
  return () => {
    off();
    for (const p of on) p.stop();
  };
}

const SETUP = {
  'downtown-hall'(ctx, h) {
    const at = of(S.hall, [0, 1.13, 0.2]);
    spill(h, S.bootShop, 0.3, 0.5, 0.6);
    spill(h, S.hall, 0.34, 0.45, 0.7);
    let minute = -1;
    const cold = steam(ctx, [
      { at: of(S.bootShop, [0.134, 0.77, -0.1]), rise: 0.7, size: 0.035, rate: 0.5, opacity: 0.36, spread: 0.4 },
      { at: of(S.ribs, [0.12, 2.3, 0]), rise: 1.1, size: 0.07, rate: 0.6, opacity: 0.3, spread: 0.5 },
    ]);
    h.touch({
      id: 'city-hall',
      name: 'City Hall',
      meaning: 'Sandstone, a red roof, and a clock that keeps Calgary time.',
      at,
      r: 0.24,
      order: 44,
      focus: { dist: 1.7, az: S.hall.h, el: 0.16 },
      act() {
        // it strikes the hour, as clocks on towers do
        const n = Math.floor(ctx.clock.hours()) % 12 || 12;
        for (let i = 0; i < n; i++) ctx.audio.play('chime', { at, gain: 0.7, rate: 0.5, delay: i * 0.9 });
      },
    });
    return {
      update() {
        const m = Math.floor(ctx.clock.hours() * 60);
        if (m === minute || (minute >= 0 && h.shown < 1)) return;
        minute = m;
        ctx.ink.region(CLOCK, 128, 128, (c, { w }) => paintClock(c, w, ctx.clock.hours()));
        ctx.ink.paint(CLOCK);
      },
      dispose: cold,
    };
  },
  downtown(ctx, h) {
    const rink = S.rink,
      mid = of(rink, [0, RINK.h + 0.1, 0]);
    spill(h, rink, 0.12, 0.7, 0.62);
    spill(h, S.bakery, 0.3, 0.5, 0.6);
    h.touch({
      id: 'downtown',
      name: 'Downtown',
      meaning: 'Glass bridges run from tower to tower, so nobody needs a coat to buy a coffee.',
      at: of(S.crescent, [0, 1.5, 0.05]),
      r: 0.6,
      order: 42,
      focus: { aim: [2.6, -1.7, -5.6], dist: 4.9, az: 0.52, el: 0.58 },
    });
    // who skates on the roof, and who hangs before the crescent with a bucket
    const folk = new Folk(ctx, {
      name: 'downtown',
      centre: of(rink, [-0.1, 1.5, -0.2]),
      radius: 1.9,
      near: 2,
      far: 9,
      people: [
        { seed: 951, as: 'skater' },
        { seed: 952, as: 'skater' },
        { seed: 953, as: 'skater', size: 0.7 },
        { seed: 954, as: 'western' },
        { seed: 955, as: 'crew' },
      ],
    });
    const all = [0, 1, 2, 3].map((i) => ({ a: i * 1.7, v: 0.13 + 0.035 * i, r: 0.86 - 0.17 * (i % 3), step: i * 0.3 })),
      lift = h.mesh('platform', platform, { detail: 1, cast: false }),
      cleaner = { y: 1.35, to: 1.35, v: 0, wait: 12, wave: 0 };
    let cheer = 0;
    h.touch({
      id: 'roof-rink',
      name: 'The rink on the roof',
      meaning: 'The best ice downtown is five floors up.',
      at: mid,
      r: 0.26,
      order: 43,
      focus: { dist: 1.5, az: S.rink.h + 0.25, el: 0.5 },
      act() {
        cheer = 2.6;
        ctx.audio.play('skate', { at: mid, gain: 0.5 });
      },
    });
    const man = h.touch({
      id: 'window-cleaner',
      name: 'The window cleaner',
      meaning: 'By the time the last pane is done, the first one has snow on it again.',
      at: of(S.crescent, [LIFT.x, 1.43, LIFT.z]),
      r: 0.12,
      order: 45,
      hidden: true,
      focus: { dist: 0.95, az: S.crescent.h + 0.42, el: 0.1 },
      act: () => void (cleaner.wave = 3),
    });
    return {
      update(dt) {
        cheer = Math.max(0, cheer - dt);
        const near = ctx.camera.position.distanceTo(folk.centre) < 11;
        lift.visible = near;
        if (near) {
          // the cleaner does a storey, thinks about lunch, and does the next one
          const c = cleaner,
            d = c.to - c.y;
          if (c.wave > 0) c.wave -= dt;
          else if (c.wait > 0) c.wait -= dt;
          else if (Math.abs(d) > 0.004) {
            c.v += (Math.sign(d) * Math.min(0.055, Math.abs(d) * 0.8 + 0.004) - c.v) * Math.min(1, dt * 3);
            c.y += c.v * dt;
          } else {
            c.v = 0;
            c.wait = 9 + 16 * Math.random();
            c.to = c.y < 0.9 ? c.y + 0.3 : c.y > 3.3 ? c.y - 0.3 : c.y + (Math.random() < 0.55 ? 0.15 : -0.3);
          }
          const [x, y, z] = of(S.crescent, [LIFT.x, c.y, LIFT.z]),
            sway = 0.012 * sin(ctx.u.uTime.value * 0.7) + 0.006 * sin(ctx.u.uTime.value * 1.63);
          lift.position.set(x, y, z);
          man.at[0] = x;
          man.at[1] = y + 0.08;
          man.at[2] = z;
          lift.rotation.set(0, S.crescent.h, sway * 0.5);
          folk.put(4, { x, y: y + 0.001, z, h: S.crescent.h + (c.wave > 0 ? 0.3 : PI), scale: 0.34, move: c.wave > 0 ? 'wave' : 'work', t: ctx.u.uTime.value }); // prettier-ignore
          all.forEach((p, i) => {
            const w = RINK.a * p.r,
              q = RINK.b * p.r,
              c = cos(p.a),
              s = sin(p.a),
              f = 1 / (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** 0.25,
              v = p.v * (cheer ? 1.7 : 1) * (0.8 + 0.2 * sin(p.a * 2 + i));
            p.a += ((dt * v) / Math.hypot(w * s, q * c, 0.02)) * 0.9;
            p.step += (dt * v) / 0.3;
            const [x, y, z] = of(rink, [c * f * w, RINK.h + 0.02, s * f * q]),
              dx = -s * w,
              dz = c * q;
            folk.put(i, { x, y, z, h: rink.h + Math.atan2(dx, dz), lean: 0.1, scale: 0.4, move: 'skate', t: p.step });
          });
        }
        folk.update();
      },
      dispose: () => folk.dispose(),
    };
  },
};

export default BLOCKS.map(piece);
