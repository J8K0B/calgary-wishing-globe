// Downtown as one sees it from Scotsman's Hill, from the left to the right: Eighth Avenue Place with its slanted crown, the two of Bankers Hall with their hats on,
// the Palliser, the Tower, Stephen Avenue Place, Brookfield Place, Telus Sky, the red granite of Suncor, the Bow with the head of wire before it, City Hall and the
// blue stairs of the Municipal Building. In front of them the shops of Stephen Avenue, and room at the right for the Three Sisters.
// Four pieces, so that whoever stands before one block does not pay for the fine work on the others.
import { DOME, GROUND } from '../../core/layout.js';
import { Folk } from '../people/folk.js';
import { CLOCK, brick, cityHall, municipal, paintClock, plus15, store } from './downtown/blocks.js';
import { LIFT, bankersHall, brookfield, eighthAvenue, palliser, platform, slab, stephenAvenue, suncor, teal, telusLights, telusSky, theBow, wonderland } from './downtown/towers.js'; // prettier-ignore

const { sin, cos, PI } = Math,
  FLOOR = GROUND + 0.06; // downtown stands on one level

/** Where a house stands: its angle behind the Dome, its distance from the middle of it, and how far it is turned away from facing it. */
const spot = (a, q, turn = 0) => ({ x: DOME.x + sin(a) * q, z: DOME.z - cos(a) * q, h: -a + turn });
/** A point of a house, [x, y, z] in its own frame, in the world. */
const of = ({ x, z, h }, [px, py, pz]) => [x + px * cos(h) + pz * sin(h), FLOOR + py, z - px * sin(h) + pz * cos(h)];

const S = {
  // left of the Tower
  eighth: spot(-0.503, 6.14, 0.06),
  west: spot(-0.36, 6.1),
  east: spot(-0.243, 6.06),
  palliser: spot(-0.134, 5.8, 0.06),
  // right of it, the tall ones
  stephen: spot(0.166, 6.22),
  brookfield: spot(0.28, 6.26),
  telus: spot(0.39, 6.24),
  suncor: spot(0.497, 6.2),
  sister: spot(0.572, 5.98),
  teal: spot(0.578, 6.52),
  bow: spot(0.685, 6.17, 1.17),
  // and the low ones before them
  bootShop: spot(0.205, 5.74, 0.03),
  store: spot(0.303, 5.75),
  bakery: spot(0.401, 5.75),
  grey: spot(0.487, 5.72),
  wonderland: spot(0.6, 5.55, 0.12),
  hall: spot(0.705, 5.73),
  municipal: spot(0.862, 5.86),
};
const BLOCKS = [
  {
    id: 'downtown-west',
    houses: [
      ['eighth', (k) => eighthAvenue(k)],
      ['west', (k) => bankersHall(k, { hat: 'gold', lot: 1 })],
      ['east', (k) => bankersHall(k, { hat: 'silver', lot: 2 })],
      ['palliser', palliser],
    ],
    bridges: [
      ['eighth', [0.3, 0], 'west', [-0.32, 0.04], 0.34, 1],
      ['west', [0.32, 0.06], 'east', [-0.32, 0.06], 0.34, 2],
      ['east', [0.32, 0], 'palliser', [-0.25, -0.1], 0.3, 3],
    ],
  },
  {
    id: 'downtown-hall',
    houses: [
      ['stephen', (k) => stephenAvenue(k)],
      ['brookfield', (k) => brookfield(k)],
      ['bootShop', (k, ctx) => brick(k, ctx, { floors: 2, awning: 'turquoise', sign: 'BOOTS & SADDLES', words: 'GOOD|boots|TAKE YOU FAR', people: 900 })], // prettier-ignore
      ['store', store],
    ],
    bridges: [['stephen', [0.25, 0.02], 'brookfield', [-0.33, 0.02], 0.32, 4]],
  },
  {
    id: 'downtown',
    houses: [
      ['telus', telusSky],
      ['suncor', (k) => suncor(k)],
      ['sister', (k) => suncor(k, { h: 2.45, w: 0.4, t: 0.38, lot: 18 })],
      ['teal', (k) => teal(k)],
      ['bakery', (k, ctx) => brick(k, ctx, { w: 0.46, floors: 3, color: 'rust', awning: 'denim', sign: 'SOURDOUGH', people: 930 })],
      ['grey', (k) => slab(k, { h: 1.35, w: 0.4, t: 0.3, how: 'grid', color: 'canvasDark', seed: 4 })],
    ],
    bridges: [
      ['telus', [0.25, 0], 'suncor', [-0.28, 0], 0.32, 5],
      ['suncor', [0.28, 0], 'sister', [-0.18, -0.1], 0.32, 6],
      ['bakery', [0.23, -0.02], 'grey', [-0.2, -0.02], 0.36, 7],
    ],
  },
  {
    id: 'downtown-east',
    houses: [
      ['bow', (k) => theBow(k)],
      ['wonderland', wonderland],
      ['hall', cityHall],
      ['municipal', municipal],
    ],
    bridges: [],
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
  'downtown-west'(ctx, h) {
    spill(h, S.palliser, 0.3, 0.55, 0.65);
    h.touch({
      id: 'bankers-hall',
      name: 'Bankers Hall',
      meaning: 'Two towers with cowboy hats on, one gold and one silver.',
      at: of(S.east, [-0.36, 3.45, 0]),
      r: 0.5,
      order: 41,
      focus: { dist: 2.5, az: S.east.h - 0.1, el: 0.12 },
    });
    h.touch({
      id: 'palliser',
      name: 'The Palliser',
      meaning: 'The railway opened its hotel in 1914, right beside its own tracks.',
      at: of(S.palliser, [0, 0.45, 0.1]),
      r: 0.3,
      order: 46,
      focus: { dist: 1.7, az: S.palliser.h, el: 0.14 },
    });
    // the breath of the two hats on a cold day
    return { dispose: steam(ctx, [
      { at: of(S.west, [0.03, 3.78, 0]), rise: 0.9, size: 0.06, rate: 0.6, opacity: 0.32, spread: 0.5 },
      { at: of(S.east, [-0.02, 3.78, 0]), rise: 1.1, size: 0.07, rate: 0.7, opacity: 0.36, spread: 0.5 },
    ]) }; // prettier-ignore
  },
  'downtown-hall'(ctx, h) {
    spill(h, S.bootShop, 0.3, 0.5, 0.6);
    spill(h, S.store, 0.3, 0.6, 0.6);
    return {
      dispose: steam(ctx, [{ at: of(S.bootShop, [0.134, 0.77, -0.1]), rise: 0.7, size: 0.035, rate: 0.5, opacity: 0.36, spread: 0.4 }]),
    };
  },
  downtown(ctx, h) {
    spill(h, S.bakery, 0.3, 0.5, 0.6);
    h.touch({
      id: 'downtown',
      name: 'Downtown',
      meaning: 'Glass bridges run from tower to tower, so nobody needs a coat to buy a coffee.',
      at: of(S.telus, [0, 1.5, 0.05]),
      r: 0.6,
      order: 42,
      focus: { aim: [2.6, -1.5, -5.6], dist: 5.4, az: 0.4, el: 0.5 },
    });
    // only after dark, and only if somebody can see it
    const lights = h.mesh('telus-lights', telusLights, {
      at: [S.telus.x, FLOOR, S.telus.z],
      rot: [0, S.telus.h, 0],
      detail: 1,
      cast: false,
    });
    lights.visible = false;
    return { update: () => void (lights.visible = ctx.u.uLamp.value > 0.05) };
  },
  'downtown-east'(ctx, h) {
    const at = of(S.hall, [0, 1.13, 0.2]);
    spill(h, S.hall, 0.34, 0.45, 0.7);
    let minute = -1;
    h.touch({
      id: 'city-hall',
      name: 'City Hall',
      meaning: 'Sandstone, a red roof, and a clock that keeps Calgary time. The blue stairs behind it came in 1985.',
      at,
      r: 0.24,
      order: 44,
      focus: { dist: 1.9, az: S.hall.h, el: 0.16 },
      act() {
        // it strikes the hour, as clocks on towers do
        const n = Math.floor(ctx.clock.hours()) % 12 || 12;
        for (let i = 0; i < n; i++) ctx.audio.play('chime', { at, gain: 0.7, rate: 0.5, delay: i * 0.9 });
      },
    });
    h.touch({
      id: 'the-bow',
      name: 'The Bow',
      meaning: '236 metres of glass in the shape of a bow, and it is named after the river.',
      at: of(S.bow, [0, 2.7, 0.02]),
      r: 0.55,
      order: 43,
      focus: { dist: 4.2, az: S.bow.h - 0.5, el: 0.1 },
    });
    h.touch({
      id: 'wonderland',
      name: 'Wonderland',
      meaning: 'A head of white wire, twelve metres tall. You can walk in and stand among the thoughts.',
      at: of(S.wonderland, [0, 0.16, 0]),
      r: 0.15,
      order: 47,
      focus: { dist: 0.95, az: S.wonderland.h + 0.35, el: 0.12 },
    });
    // who hangs before the Bow with a bucket
    const folk = new Folk(ctx, {
        name: 'downtown',
        centre: of(S.bow, [LIFT.x, 2, LIFT.z]),
        radius: 2.6,
        near: 2,
        far: 9,
        people: [{ seed: 955, as: 'crew' }],
      }),
      lift = h.mesh('platform', platform, { detail: 1, cast: false }),
      face = S.bow.h + LIFT.turn,
      cleaner = { y: 1.35, to: 1.35, v: 0, wait: 12, wave: 0 };
    const man = h.touch({
      id: 'window-cleaner',
      name: 'The window cleaner',
      meaning: 'By the time the last pane is done, the first one has snow on it again.',
      at: of(S.bow, [LIFT.x, 1.43, LIFT.z]),
      r: 0.12,
      order: 45,
      hidden: true,
      focus: { dist: 0.95, az: face + 0.42, el: 0.1 },
      act: () => void (cleaner.wave = 3),
    });
    return {
      update(dt) {
        const m = Math.floor(ctx.clock.hours() * 60);
        if (m !== minute && (minute < 0 || h.shown > 0)) {
          minute = m;
          ctx.ink.region(CLOCK, 128, 128, (c, { w }) => paintClock(c, w, ctx.clock.hours()));
          ctx.ink.paint(CLOCK);
        }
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
            c.to = c.y < 0.9 ? c.y + 0.3 : c.y > 3.7 ? c.y - 0.3 : c.y + (Math.random() < 0.55 ? 0.15 : -0.3);
          }
          const [x, y, z] = of(S.bow, [LIFT.x, c.y, LIFT.z]),
            sway = 0.012 * sin(ctx.u.uTime.value * 0.7) + 0.006 * sin(ctx.u.uTime.value * 1.63);
          lift.position.set(x, y, z);
          man.at[0] = x;
          man.at[1] = y + 0.08;
          man.at[2] = z;
          lift.rotation.set(0, face, sway * 0.5);
          folk.put(0, { x, y: y + 0.001, z, h: face + (c.wave > 0 ? 0.3 : PI), scale: 0.34, move: c.wave > 0 ? 'wave' : 'work', t: ctx.u.uTime.value }); // prettier-ignore
        }
        folk.update();
      },
      dispose: () => folk.dispose(),
    };
  },
};

export default BLOCKS.map(piece);
