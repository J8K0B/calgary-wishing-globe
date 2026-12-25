import { Vector3 } from 'three';
import { DOME, GROUND } from '../../core/layout.js';
import { clamp, smoothstep } from '../../core/random.js';
import { FINISH, LAP, R0, angleAt, pace } from './wagons-race.js';

// How one sees the race: from in front. The camera stands beyond the turn while the wagons go round their barrels, runs before the horses over the plaza, lets the leaders come
// up beside it on the way to the ski hill, goes ahead again behind the Dome, and waits for them past the banner. Any hand ends it, as with every flight.
//
//   pose(t, out)     where the camera is t seconds after the horn, in the terms of the camera's pilot        SEEN   when it has seen enough
const { atan2, asin, sqrt, PI, max, min } = Math,
  at = (deg) => R0 * ((deg + 70) * (PI / 180)), //  a place on the road, from the angle seen from the middle of the Dome (0: the front doors)
  softMax = (a, b, s) => (a + b + sqrt((a - b) ** 2 + s * s)) / 2,
  softMin = (a, b, s) => (a + b - sqrt((a - b) ** 2 + s * s)) / 2;
export const SEEN = FINISH + 3.6;
/** Keys [where, value], smooth in between. */
function keyed(keys, x) {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (x < keys[i][0]) return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * smoothstep(keys[i - 1][0], keys[i][0], x);
  return keys[keys.length - 1][1];
}
const STAND = at(-37), //           there it waits for the start,
  END = LAP + 1.85, //              and there for the finish
  // how far it runs before the leaders, by the pace
  AHEAD = [[3.2, 2.0], [9.2, 0.5], [16.5, 2.05], [22, 2.05], [27, 2.3]], // prettier-ignore
  // how far from the middle of the Dome, and how high, by where it is itself
  OUT = [[STAND, 5.08], [at(-14), 4.74], [at(0), 4.76], [at(24), 5.38], [at(42), 5.36], [at(66), 4.92], [at(170), 4.7], [at(214), 4.62], [at(250), 4.78], [LAP, 4.8], [END, 5.3]], // prettier-ignore
  HIGH = [[STAND, 1.02], [at(-14), 0.86], [at(4), 0.6], [at(24), 0.42], [at(44), 0.42], [at(74), 0.72], [at(150), 0.8], [at(200), 0.86], [at(256), 0.62], [LAP - 1.2, 0.5], [END, 0.52]]; // prettier-ignore
const eye = new Vector3(),
  to = new Vector3();
const spot = (c, r, y, out) => {
  const a = angleAt(c);
  return out.set(DOME.x + r * Math.sin(a), GROUND + 0.04 + y, DOME.z + r * Math.cos(a));
};
export function pose(t, out, aspect = 1.6) {
  const S = pace(max(0, t)),
    c = softMin(softMax(STAND, S + keyed(AHEAD, S), 0.9), END, 1.5),
    // it looks at the wagon in front; before the start at all three, and at the end at the line they have to cross
    see = softMin(softMax(at(-80), S - 0.95, 1.1), LAP + 0.35, 0.5);
  spot(c, keyed(OUT, c), keyed(HIGH, c), eye);
  spot(see, 4.86 - 0.18 * smoothstep(at(-70), at(-40), see), 0.24, to);
  out.T.copy(to);
  to.sub(eye);
  const d = to.length();
  to.divideScalar(d);
  out.az = atan2(-to.x, -to.z);
  out.el = asin(clamp(-to.y, -1, 1));
  out.d = d;
  out.tan = (0.5 + 0.1 * smoothstep(1.9, 1.1, d)) * (aspect < 0.8 ? 1.25 : 1);
  // sharp are the horses in front, not the canvas behind them
  spot(min(max(S - 0.25, at(-58)), LAP + 0.9), 4.8, 0.3, to);
  out.near = min(d - 0.7, d - to.distanceTo(eye));
  out.iris = 0.5;
  out.side = 'in';
  return out;
}
export const fresh = () => ({ T: new Vector3(), az: 0, el: 0, d: 1, tan: 0.6, near: 0, iris: 1, side: 'in' });

/** Fly to the start and go with them. race: its clock. Resolves with true when the camera has stayed to the end. */
export async function ride(ctx, race, lead) {
  const { rig } = ctx,
    aspect = () => ctx.camera.aspect,
    // before the horn the clock stands still, and the camera is given time to arrive
    now = () => (race.phase === 'wait' ? -lead() : race.t),
    p = pose(0.4, fresh(), aspect());
  const there = await rig.play([{ at: p.T, dist: p.d, az: p.az, el: p.el, seconds: 2.5, fov: (Math.atan(p.tan) * 360) / PI }]);
  if (!there) return false;
  if (ctx.calm) {
    // whoever wants it calm sees the start and the finish from the same place, and waits for them in peace
    const mine = rig.taken;
    await new Promise((r) => setTimeout(r, max(0, SEEN - now()) * 1000));
    return rig.taken === mine;
  }
  return new Promise((settle) => {
    let ahead = now();
    const { pilot } = rig;
    pilot.take({
      length: max(0.1, SEEN - ahead),
      side: 'in',
      snug: true,
      t: 0,
      end: pose(SEEN, fresh(), aspect()),
      at(t, out, quiet) {
        if (!quiet) ahead = now() - t; // the race has its own clock: this path only follows it
        return pose(min(SEEN, t + ahead), out, aspect());
      },
      done: settle,
    });
  });
}
