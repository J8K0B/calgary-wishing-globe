import { ANCHORS, DOME, LAMPS, RING, SPRUCES, TRAILS } from '../../../core/layout.js';
import { ARCH, FLOOR, row } from '../plaza/shape.js';

// Where the eighty-eight torches stand: behind the kerb on both sides of the walk, round Olympic Plaza with one in every arch, and before the Dome, where the last
// two flank the doors.
const { sin, cos, hypot, max, min, round, floor, atan2 } = Math;
export const ALL = 88;
const BESIDE = 0.63, //    so far from the middle of the walk
  REACH = 0.2, //          so far from it stands whoever lights it
  FRONT = 4.2, //          so far from the middle of the Dome: on the pavement before it
  STEP = 0.01;
/** The runner's way along the walk: he comes in at the glass and stops before the doors. The plaza lies on it. */
export const FROM = 1.35,
  TO = 9.42,
  PLAZA = 3.35;

const P = ANCHORS.plaza88,
  B = ANCHORS.bears,
  D = ANCHORS.doors;
/** From the frame of an anchor into the plan of the globe, and back. */
const out = (a, x, z) => [a.x + x * cos(a.h) + z * sin(a.h), a.z - x * sin(a.h) + z * cos(a.h)],
  into = (a, x, z) => [(x - a.x) * cos(a.h) - (z - a.z) * sin(a.h), (x - a.x) * sin(a.h) + (z - a.z) * cos(a.h)];

/** How far it is from a line of points. */
function off(x, z, pts) {
  let d = 9;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1],
      [bx, bz] = pts[i],
      l = (bx - ax) ** 2 + (bz - az) ** 2,
      u = max(0, min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l));
    d = min(d, hypot(x - ax - (bx - ax) * u, z - az - (bz - az) * u));
  }
  return d;
}
const dark = (x, z) => LAMPS.every((l) => hypot(l.x - x, l.z - z) > 0.19); // nobody needs a torch under a street lamp
/** Is there room for one? Nobody wants to look at the bears through a fence, or to have his way barred. */
function room(x, z) {
  const d = hypot(x - DOME.x, z - DOME.z);
  if (hypot(x, z) > 8.95 || d < RING.r + RING.half + 0.07) return false; // under the glass, and clear of the road round the Dome
  if (!dark(x, z)) return false;
  if (SPRUCES.some((l) => hypot(l.x - x, l.z - z) < 0.1 + 0.33 * l.s)) return false;
  if (TRAILS.some((l) => off(x, z, l.pts) < l.w + 0.07)) return false;
  const [bx, bz] = into(B, x, z);
  if (bx > -0.45 && bx < 0.88 && bz > 0 && bz < 0.9) return false;
  const [px, pz] = into(P, x, z);
  return !(px > -0.12 && px < 0.62 && pz > 0 && pz < 1.8);
}

/** n places spread evenly over a list of those that fit. */
const spread = (fit, n) => Array.from({ length: n }, (_, i) => fit[floor(((i + 0.5) / n) * fit.length)]);

/**
 * All of them in the order in which they are lit: { x, z, s: how far along the walk the runner is then, stand: [x, z, heading] of whoever lights it,
 * leap: he cannot reach this one, a spark has to do it. In the run the spark comes from the torch that many places before, 0: from his own }.
 */
export function places(walk) {
  const plaza = [];
  for (const z of [0.46, 0.26, 0.06, -0.14, -0.34, -0.54]) plaza.push([-FLOOR.x - 0.1, z]);
  for (let i = 0; i < ARCH.n; i++) {
    const x = (i - (ARCH.n - 1) / 2) * ARCH.w;
    plaza.push([x, row(x).z]);
  }
  for (const z of [0.42, 0.61, 0.8]) plaza.push([FLOOR.x + 0.11, z]);

  // before the Dome, from the ends toward the doors
  const middle = atan2(D.x - DOME.x, D.z - DOME.z),
    porch = [1, -1].map((side) => {
      const fit = [];
      for (let a = 0.6; a > 0.2; a -= 0.004) {
        const p = [DOME.x + sin(middle + side * a) * FRONT, DOME.z + cos(middle + side * a) * FRONT];
        if (dark(...p)) fit.push(p);
      }
      return spread(fit, 5);
    }),
    doors = porch[0].flatMap((p, i) => [p, porch[1][i]]).concat([1, -1].map((side) => out(D, side * 0.6, 0.38)));

  // what is left stands along the walk, evenly wherever there is room
  const q = {},
    sides = [-1, 1].map((side) => {
      const fit = [];
      for (let s = FROM + 0.1; s < TO; s += STEP) {
        walk.at(s, side * BESIDE, q);
        if (room(q.x, q.z)) fit.push(s);
      }
      return { side, fit };
    }),
    rest = ALL - doors.length - plaza.length,
    left = round((rest * sides[0].fit.length) / (sides[0].fit.length + sides[1].fit.length));
  const along = sides.flatMap(({ side, fit }, k) =>
    spread(fit, k ? rest - left : left).map((s) => {
      const { x, z, tx, tz } = walk.at(s, side * BESIDE, {}),
        p = walk.at(s, side * (BESIDE - REACH), {});
      return { x, z, s, stand: [p.x, p.z, atan2(-tz * side, tx * side)] };
    }),
  );
  along.sort((a, b) => a.s - b.s);

  const from = ([sx, sz], list, s, step, by) =>
      list.map(([x, z], i) => ({ x, z, s: s + i * step, leap: i < by ? 0 : by, stand: [sx, sz, atan2(x - sx, z - sz)] })),
    ring = from(
      out(P, 0.12, 0.74),
      plaza.map((p) => out(P, ...p)),
      PLAZA,
      0.11,
      1,
    ), // there he overlooks the whole plaza
    last = from(out(D, 0, 0.6), doors, TO - 0.55, 0.05, 2),
    at = along.findIndex((p) => p.s > PLAZA);
  return [...along.slice(0, at), ...ring, ...along.slice(at), ...last];
}
