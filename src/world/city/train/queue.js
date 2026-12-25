// The six who use the station. Three wait while three are on their way, and at every stop they change places: whoever gets off looks at the Dome for a while,
// then sits on the bench, or stands at the heater, or forgets the time at the rail. That one has to run.
import { GROUND } from '../../../core/layout.js';
import { angleDelta } from '../../../core/random.js';
import { Folk } from '../../people/folk.js';
import { PLATFORM, STOP, beside } from './line.js';

const { PI, atan2, abs, hypot, min, max } = Math,
  SIZE = 0.45, //      as tall as the doors allow
  STEP = 0.165, //     so far does one get in two steps
  LANE = 0.232; //     where one walks: between the edge and the posts
/** The doors on the platform side, wherever the train came from. */
export const DOORS = [-1.01, -0.65, -0.18, 0.18, 0.65, 1.01].map((o) => STOP + o);
/** Where one waits. face: 1 toward the train, -1 toward the Dome. */
const SPOTS = [
    { s: STOP + 0.09, w: 0.4, face: 1, move: 'sit', o: { h: 0.17 }, y: -0.0005 },
    { s: STOP - 0.415, w: 0.338, face: -1, move: 'warm' },
    { s: PLATFORM[0] + 0.4, w: 0.418, face: -1, move: 'stand' },
  ],
  /** Where one stands first, straight from the train. */
  VIEWS = [
    { s: STOP + 0.5, w: 0.418, face: -1, move: 'stand' },
    { s: STOP + 0.74, w: 0.418, face: -1, move: 'stand' },
    { s: PLATFORM[0] + 0.55, w: 0.418, face: -1, move: 'stand' },
  ];
const CAST = [
  { seed: 311, as: 'winter' },
  { seed: 327, as: 'western' },
  { seed: 342, as: 'fan' },
  { seed: 358, as: 'winter' },
  { seed: 371, as: 'winter' },
  { seed: 389, as: 'western' },
];

export function makeQueue(ctx, top) {
  const mid = beside(STOP, 0.3),
    folk = new Folk(ctx, { name: 'platform', centre: [mid.x, GROUND + top + 0.1, mid.z], radius: 1.15, near: 3.4, far: 14, people: CAST }),
    q = {},
    nearest = (s) => DOORS.reduce((a, b) => (abs(b - s) < abs(a - s) ? b : a));
  // number 0 to 2 wait, 3 to 5 are aboard
  const all = CAST.map((_, i) => ({
    i,
    k: i % 3,
    aboard: i > 2,
    way: null,
    u: 0,
    wait: 0,
    then: null,
    s: 0,
    w: 0,
    h: 0,
    spot: null,
    t: i * 1.7,
    step: 0,
  }));
  for (const a of all)
    if (!a.aboard) {
      a.spot = SPOTS[a.k];
      a.s = a.spot.s;
      a.w = a.spot.w;
      a.h = -a.spot.face;
    }
  /** Send somebody along a line of places. */
  function send(a, points, o = {}) {
    const run = [0];
    points = [[a.s, a.w], ...points];
    for (let i = 1; i < points.length; i++) run.push(run[i - 1] + hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    a.way = { points, run, pace: o.pace ?? 0.15, hurry: !!o.hurry };
    a.u = 0;
    a.wait = o.wait ?? 0;
    a.then = o.then ?? null;
  }
  const settle = (a, spot) => {
    a.spot = spot;
  };
  function off(a, i, quick) {
    // out of one of the doors, first to the rail, later to a place to wait
    const view = VIEWS[a.k],
      door = nearest(view.s + (a.k === 1 ? 0.3 : 0));
    a.s = door;
    a.w = 0.02;
    a.aboard = false;
    a.spot = null;
    send(a, [[door, LANE], [view.s, LANE], [view.s, view.w]], { wait: 0.4 + i * (quick ? 0.5 : 1.1), pace: quick ? 0.21 : 0.15, then: () => settle(a, view) }); // prettier-ignore
    a.later = a.k < 2 ? 22 + a.k * 17 + ((a.i * 7) % 11) : 14;
  }
  function board(a, i, quick) {
    const door = nearest(a.s + 0.05 * (a.k - 1));
    send(a, [[a.s, LANE + 0.03], [door, LANE + 0.03], [door, 0.0]], { wait: quick ? 1.1 + i * 0.6 : 3.2 + i * 1.2, pace: quick ? 0.21 : 0.15, then: () => (a.aboard = true) }); // prettier-ignore
    a.later = 0;
  }
  const near = () => ctx.camera.position.distanceTo(folk.centre) < 15.2;

  return {
    folk,
    /** The doors are open: some get off, some get on. */
    open(quick) {
      const out = all.filter((a) => a.aboard),
        waiting = all.filter((a) => !a.aboard);
      out.forEach((a, i) => off(a, i, quick));
      waiting.filter((a) => a.k < 2).forEach((a, i) => board(a, i, quick));
      this.dreamer = waiting.find((a) => a.k === 2) ?? null;
    },
    /** The bell: whoever still looks at the Dome wakes up, and runs. */
    bell() {
      const a = this.dreamer;
      this.dreamer = null;
      if (!a) return;
      const door = nearest(a.s + 0.5);
      send(a, [[a.s + 0.06, LANE], [door - 0.05, LANE], [door, 0.0]], { pace: 0.36, hurry: true, wait: 0.35, then: () => (a.aboard = true) }); // prettier-ignore
    },
    /** Is anybody still on the way to a door? */
    get busy() {
      return all.some((a) => a.way && a.way.points.at(-1)[1] < 0.05) || !!this.dreamer;
    },
    update(dt) {
      for (const a of all) {
        a.t += dt;
        if (a.way) {
          if (a.wait > 0) a.wait -= dt;
          else {
            const { run, points, pace } = a.way,
              end = run.at(-1);
            a.u = min(end, a.u + dt * pace);
            a.step += (dt * pace) / (a.way.hurry ? STEP * 1.5 : STEP);
            let i = 0;
            while (i < run.length - 2 && run[i + 1] < a.u) i++;
            const l = max(1e-6, run[i + 1] - run[i]),
              f = (a.u - run[i]) / l,
              ds = points[i + 1][0] - points[i][0],
              dw = points[i + 1][1] - points[i][1];
            a.s = points[i][0] + ds * f;
            a.w = points[i][1] + dw * f;
            a.turn = atan2(-dw, ds); // against the way, in the frame of the line: 0 along it, PI / 2 toward the train
            if (a.u >= end) {
              const { then } = a;
              a.way = null;
              then?.();
            }
          }
        } else if (a.later > 0 && (a.later -= dt) <= 0) {
          const spot = SPOTS[a.k];
          if (!all.some((b) => b !== a && b.spot === spot)) {
            a.spot = null;
            send(a, [[a.s, LANE + 0.02], [spot.s, LANE + 0.02], [spot.s, spot.w]], { then: () => settle(a, spot) }); // prettier-ignore
          } else a.later = 6;
        }
      }
      if (!near()) {
        folk.show(false);
        return;
      }
      for (const a of all) {
        if (a.aboard) {
          folk.hide(a.i);
          continue;
        }
        beside(a.s, a.w, q);
        const line = atan2(q.tx, q.tz),
          walking = a.way && !(a.wait > 0),
          still = !a.way || a.wait > 0;
        const want = still && a.spot ? a.spot.face * (PI / 2) : (a.turn ?? 0);
        a.h += angleDelta(a.h, want) * (1 - Math.exp(-dt * 7));
        let move = 'stand',
          t = a.t,
          o;
        if (walking) {
          move = a.way.hurry ? 'run' : 'walk';
          t = a.step;
        } else if (a.spot) {
          ({ move, o } = a.spot);
          if (a.k === 2) {
            // he waves at somebody he believes to see at a window over there
            const c = (a.t + a.i * 3) % 23;
            if (c < 4) move = 'wave';
          }
        }
        const sits = move === 'sit',
          inside = a.w < 0.12;
        folk.put(a.i, { x: q.x, y: GROUND + top + (sits ? -0.036 : inside ? 0.004 : 0), z: q.z, h: line + a.h, move, t, o, scale: SIZE });
      }
      folk.update();
    },
    dispose() {
      folk.dispose();
    },
  };
}
