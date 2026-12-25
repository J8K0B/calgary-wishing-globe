import { ANCHORS } from '../../../core/layout.js';
import { clamp, lerp, smoothstep } from '../../../core/random.js';

// The last bend of the bobsled run, in numbers. It starts on a tower at the glass, runs away from whoever stands at the walk, comes round in one steep bend at the
// foot of the ski hill, and then straight toward them, through the finish.
//
//   way(s, out)          the middle of the track after s: { x, z, h heading, y the floor over the anchor's ground, bank 0..1, open 0..1 }, in the frame of the piece
//   on(s, w, out)        a place on the ice: w is how far from the middle, measured along the ice, > 0 to the right, which in the bend is up the wall
const { sin, cos, PI, max, min, hypot, atan2 } = Math,
  { x: AX, z: AZ, h: AH } = ANCHORS.sled;

/** From the plan of the whole globe into the frame of the piece. */
export const plan = (x, z) => {
  const dx = x - AX,
    dz = z - AZ;
  return [dx * cos(AH) - dz * sin(AH), dx * sin(AH) + dz * cos(AH)];
};
const L1 = 1.86, // down from the tower
  BEND = 1.86,
  RAMP = 0.42, //   so long it takes to turn in, and to turn out
  L2 = 1.86;
export const LONG = L1 + BEND + L2;
export const LINE = L1 + BEND + 0.98; //  the finish
export const STOP = LINE - 0.52, //       where they come to rest
  HOME = LINE + 0.46, //                  and how far they walk it
  READY = 0.42; //                        where the sled waits
const curl = (s) => smoothstep(0, RAMP, s - L1) * smoothstep(0, RAMP, L1 + BEND - s);

const N = 260,
  X = new Float64Array(N + 1),
  Z = new Float64Array(N + 1),
  H = new Float64Array(N + 1);
{
  // headings add up to one turn and a bit less, whatever the numbers above are
  let sum = 0;
  const ds = LONG / N;
  for (let i = 0; i < N; i++) sum += curl((i + 0.5) * ds) * ds;
  const k = (PI * 0.985) / sum;
  // it leaves along the glass: away from the walk, and a little outward
  let [x, z] = plan(8.6, 1.98),
    h = AH * 0 + (PI - 0.1) - AH;
  for (let i = 0; i <= N; i++) {
    X[i] = x;
    Z[i] = z;
    H[i] = h;
    const g = h + (curl((i + 0.5) * ds) * k * ds) / 2;
    x += sin(g) * ds;
    z += cos(g) * ds;
    h += curl((i + 0.5) * ds) * k * ds;
  }
}
const START = 0.66, // so high is the tower
  FLOOR = 0.035;
/** Height of the floor of the track over the ground there. */
const high = (s) => {
  const a = clamp((s - 0.72) / (L1 + 0.5 - 0.72));
  return lerp(START, 0.1, a * a * (3 - 2 * a) * 0.55 + a * 0.45) * (1 - smoothstep(L1 + 0.6, L1 + BEND, s)) + FLOOR * smoothstep(L1 + 0.6, L1 + BEND, s);
};
export function way(s, out = {}) {
  const f = clamp(s / LONG) * N,
    i = min(N - 1, Math.floor(f)),
    t = f - i;
  out.x = lerp(X[i], X[i + 1], t);
  out.z = lerp(Z[i], Z[i + 1], t);
  out.h = lerp(H[i], H[i + 1], t);
  out.up = high(s);
  out.bank = smoothstep(L1 - 0.12, L1 + 0.62, s) * smoothstep(L1 + BEND + 0.18, L1 + BEND - 0.5, s);
  out.open = max(smoothstep(1.02, 0.78, s), smoothstep(L1 + BEND + 0.05, L1 + BEND + 0.4, s));
  return out;
}
/** The slice through the track: half its flat floor, how far out and how high both walls go. The bend lifts the wall on its outer side. */
export const slice = (q, right) => ({
  flat: lerp(0.075, 0.165, q.open),
  out: right ? lerp(lerp(0.05, 0.028, q.open), 0.15, q.bank) : lerp(0.05, 0.028, q.open),
  high: right ? lerp(lerp(0.13, 0.055, q.open), 0.43, q.bank) : lerp(lerp(0.13, 0.055, q.open), 0.075, q.bank),
});
export const TOP = 1.62; // the wall ends a little past upright
/** The wall after an angle a: 0 at its foot .. TOP. [across, up] */
export const wall = (c, a) => [c.flat + c.out * sin(a), c.high * ((1 - cos(a)) / (1 - cos(TOP)))];

const q = {};
export function on(s, w, out = {}) {
  way(s, q);
  const c = slice(q, w > 0),
    d = Math.abs(w),
    side = w < 0 ? -1 : 1;
  let a = d,
    b = 0,
    tilt = 0;
  if (d > c.flat) {
    // along the curve in small steps: it is an ellipse, and nobody knows how long those are
    let left = d - c.flat,
      e = 0;
    while (left > 0 && e < TOP) {
      const [x0, y0] = wall(c, e),
        [x1, y1] = wall(c, e + 0.04);
      left -= hypot(x1 - x0, y1 - y0);
      e += 0.04;
      tilt = atan2(y1 - y0, x1 - x0);
    }
    [a, b] = wall(c, min(TOP, e));
  }
  // to the right of somebody who looks along h lies -x: heading 0 looks to +z
  const rx = -cos(q.h),
    rz = sin(q.h);
  out.x = q.x + rx * a * side;
  out.z = q.z + rz * a * side;
  out.up = q.up;
  out.b = b;
  out.h = q.h;
  out.tilt = tilt * side; //  how the ice leans there: > 0 up to the right
  out.bank = q.bank;
  return out;
}
/** Where people stand to watch, in the plan of the globe: x, z, and what they turn to. */
export { AH };
