import { clamp } from '../../../core/random.js';

// The ski jump in numbers. z runs down the hill, x to the right of somebody who looks up at it from the walk, y is measured from the ground at the anchor.
const { hypot, atan2 } = Math;

/** The run: from z0 to the edge of the table at z1, whose height is y1. It is `steep` down to `bend`, and from there it levels out to `flat`. half: half its width. */
export const RUN = { z0: -0.86, z1: 0.96, y1: -0.16, steep: 0.86, bend: 0.2, flat: 0.14, half: 0.1 };
/** Height of the run at z. */
export function run(z) {
  const { z1, y1, steep, bend, flat } = RUN,
    slope = (steep - flat) / (z1 - bend),
    level = (t) => y1 + flat * (z1 - t) + (slope * (z1 - t) ** 2) / 2; // from the table back up to the bend
  return z >= bend ? level(z) : level(bend) + steep * (bend - z);
}
/** How it falls there: dy/dz, negative. */
export const fall = (z) => -(z >= RUN.bend ? RUN.flat + ((RUN.steep - RUN.flat) * (RUN.z1 - z)) / (RUN.z1 - RUN.bend) : RUN.steep);
export const TOP = run(RUN.z0);
/** The cabin on the tower: its floor is where one starts. */
export const CABIN = { z: -1.03, w: 0.4, d: 0.34, floor: TOP + 0.012, high: 0.25 };
/** Where the sitting beam is from which one pushes off, and the deck beside it where one waits. */
export const START = { z: RUN.z0 + 0.13 },
  DECK = { x: 0.215, z: -0.78, y: TOP + 0.012 };
/** Where they come down: those who do this every day, and he. */
export const FAR = 2.22,
  SHORT = 1.52;
/** The landing hill: groomed from under the table to the end of the outrun, half its width at both ends. */
export const HILL = { z0: 0.9, z1: 3.02, half0: 0.27, half1: 0.42 };
export const halfAt = (z) => HILL.half0 + (HILL.half1 - HILL.half0) * clamp((z - HILL.z0) / (HILL.z1 - HILL.z0));

/** A flight from the table to the hill at z = to, `rise` over the straight line in the middle. ground(z): the hill. Returns p(u) -> { z, y, pitch }, u 0..1. */
export function flight(to, ground, rise = 0.16) {
  const a = [RUN.z1, RUN.y1],
    b = [to, ground(to)];
  return (u, out = {}) => {
    const z = a[0] + (b[0] - a[0]) * u,
      k = 4 * rise,
      y = a[1] + (b[1] - a[1]) * u + k * u * (1 - u),
      dy = b[1] - a[1] + k * (1 - 2 * u);
    out.z = z;
    out.y = y;
    out.pitch = atan2(-dy, b[0] - a[0]);
    out.far = hypot(b[0] - a[0], dy);
    return out;
  };
}
