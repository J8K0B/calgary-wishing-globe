// The outside of the Saddledome in numbers: a sphere, cut by a saddle. Pure. Everything is in the frame of the building (shape.js): the origin on the ground
// in its middle, +z the doors, +x the high side. a: angle seen from above, 0 at the doors, growing toward +x.
import { DOME, RIM_LAMPS } from '../../core/layout.js';

const { sin, cos, sqrt, PI } = Math;
export const TAU = PI * 2;

/** Height of the ring beam's axis. */
export const rimY = (a) => DOME.mid + (DOME.high - DOME.mid) * sin(a) ** 2 - (DOME.mid - DOME.low) * cos(a) ** 2;
/** A point beside that axis: out from the building, up. */
export const ringAt = (a, out = 0, up = 0) => [sin(a) * (DOME.r + out), rimY(a) + up, cos(a) * (DOME.r + out)];
/** The roof over a point of the building. */
export const saddle = (x, z) => DOME.mid + (DOME.high - DOME.mid) * (x / DOME.r) ** 2 - (DOME.mid - DOME.low) * (z / DOME.r) ** 2;

/** The wall is a piece of a sphere: narrowest at the foot, widest just under the ring. */
const BALL = 4.1,
  WAIST = 2.3;
export const wallR = (y) => sqrt(BALL * BALL - (y - WAIST) ** 2);
/** The wall stands on the roof of the concourse, and ends under the ring. */
export const SILL = 0.64,
  EAVE = 0.17;
export const wallAt = (a, v, out = 0) => {
  const y = SILL + (rimY(a) - EAVE - SILL) * v,
    r = wallR(y) + out;
  return [sin(a) * r, y, cos(a) * r];
};

/** Thirty-two columns carry the ring, as in life. The bay between the last and the first is the entrance. */
export const COLUMNS = 32;
export const columnAt = (i) => ((i + 0.5) / COLUMNS) * TAU;
export const bayAt = (i) => (i / COLUMNS) * TAU;

/** The glass front of the concourse, the edge of its roof, and where the ceiling is. */
export const GLASS = { r: 3.8, y0: 0.06, y1: 0.555 };
export const PORCH = 3.98;
/** Four red stair drums. */
export const DRUMS = [0.55, -0.55, PI - 0.55, PI + 0.55],
  DRUM = { at: 3.97, r: 0.29, h: 1.24 };

/** Lamp n stands on the upper edge of the band. They count from the doors, to the left and to the right by turns, so that the string grows on both sides at once. */
export function lampAngle(n) {
  const k = ((n % RIM_LAMPS) + RIM_LAMPS) % RIM_LAMPS;
  return (((k + 1) >> 1) * (k & 1 ? 1 : -1) * TAU) / RIM_LAMPS;
}
export const LAMP = { out: 0.03, up: 0.147 };
export const lampLocal = (n) => ringAt(lampAngle(n), LAMP.out, LAMP.up);
/** How far out the roof reaches: under the band. */
export const ROOF_R = DOME.r - 0.082;

/** Banners under the roof, over the far seats: seen from the ice by whoever looks up, and nothing in the way of whoever looks in. */
export const BANNERS = Array.from({ length: 7 }, (_, i) => ({ a: PI + (i - 3) * 0.42, r: 1.92, w: 0.25, h: 0.4, drop: 0.2 }));
export const BANNER_89 = BANNERS[5];
/** The middle of a banner, v from its lower edge (0) to the pole (1), x aside. */
export function bannerAt({ a, r, h, drop }, v = 0.5, x = 0) {
  const s = sin(a),
    c = cos(a);
  return [s * r + c * x, saddle(s * r, c * r) - drop - h * (1 - v), c * r - s * x];
}
