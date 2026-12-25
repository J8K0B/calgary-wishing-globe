// The inside of the Saddledome in numbers: where the ice lies, where the rows are, where the stairs run. Pure, so that the building, the crowd,
// the hound and whatever stands on the floor agree about it.
//
// Everything here is in the frame of the building: the origin is on the ground in its middle, +y is up, +z points to the doors on the low side of the saddle,
// +x along the high axis. a: angle seen from above, 0 at the doors, growing toward +x. toWorld() and toDome() turn points and directions.
import { DOME, GROUND, saddleAt } from '../../core/layout.js';

const { sin, cos, PI, abs, min } = Math,
  TAU = PI * 2,
  ch = cos(DOME.h),
  sh = sin(DOME.h);

export const toWorld = ([x, y, z]) => [DOME.x + x * ch + z * sh, GROUND + y, DOME.z - x * sh + z * ch];
export const toDome = ([x, y, z]) => {
  const dx = x - DOME.x,
    dz = z - DOME.z;
  return [dx * ch - dz * sh, y - GROUND, dx * sh + dz * ch];
};
/** Height of the roof over a point of the building, measured from the ground. */
export const roofAt = (x, z) => saddleAt(DOME.x + x * ch + z * sh, DOME.z - x * sh + z * ch);

/** People in here are drawn smaller than people in the street, so that the bowl looks as big as it feels: the scale for person() and Folk. */
export const INSIDE = 0.55;
/** The event floor. Whatever is built on it stays inside this circle and this height (both free of seats, and of the board that hangs in the middle: see BOARD). */
export const FLOOR = { y: DOME.floor, r: 1.6, height: 1.55 };
/** The rink lies along z: half its width, half its length, the radius of its corners, the height of the boards. */
export const RINK = { x: 0.64, z: 1.42, corner: 0.3, boards: 0.07 };
/** The four-sided board over the middle: half its width, and between which heights it hangs, from the ground. It rises to `up` when a show needs the room. */
export const BOARD = { half: 0.3, low: 1.05, high: 1.42, up: 1.55 };

/** Ten rows. The lower five run level round the floor, the upper five climb toward the high sides, as the roof does. */
export const ROWS = 10;
export const LOWER = 5;
const STEP = 0.18,
  FIRST = 1.76,
  GAP = 0.12; // the walk between the lower and the upper bowl
/** Where row i (0 to 9) stands at angle a: r is the front edge of its step, y the height of the step above the ground, deep how far back it goes. */
export function rowAt(i, a) {
  const r = FIRST + i * STEP + (i >= LOWER ? GAP : 0);
  if (i < LOWER) return { r, y: DOME.floor + 0.14 + i * 0.115, deep: STEP };
  const top = 1.0 + 0.75 * sin(a) ** 2,
    y = DOME.floor + 0.14 + LOWER * 0.115 + 0.07;
  return { r, y: y + ((top - y) * (i - LOWER)) / (ROWS - 1 - LOWER), deep: STEP };
}
/** The outer edge of the last row; behind it lies the walk under the wall. */
export const BACK = FIRST + ROWS * STEP + GAP;

/** The middle of a seat, on its step. */
export function seatAt(i, a, out = [0, 0, 0]) {
  const q = rowAt(i, a),
    r = q.r + 0.1;
  out[0] = sin(a) * r;
  out[1] = q.y;
  out[2] = cos(a) * r;
  return out;
}

/** Twelve stairs, at these angles, each this wide. */
export const AISLES = Array.from({ length: 12 }, (_, i) => ((i + 0.5) / 12) * TAU);
export const AISLE = 0.16;
/** A point on stair n: t 0 at the floor, 1 behind the last row. */
export function stairAt(n, t, out = [0, 0, 0]) {
  const a = AISLES[n % 12],
    r = FIRST + (BACK - FIRST) * t;
  let i = 0;
  while (i < ROWS - 1 && rowAt(i + 1, a).r <= r) i++;
  out[0] = sin(a) * r;
  out[1] = rowAt(i, a).y;
  out[2] = cos(a) * r;
  return out;
}

/** The gate under the seats at the doors, through which the ice resurfacer, horses and grand pianos come in: the first rows leave it free. */
export const GATE = { a: 0, half: 0.12, rows: 4 };
/** Is there a seat? */
export const free = (i, a) => {
  const r = rowAt(i, a).r + 0.1,
    d = (b) => abs(((a - b + PI * 5) % TAU) - PI) * r;
  if (i < GATE.rows && d(GATE.a) < GATE.half * r + 0.06) return false;
  return min(...AISLES.map(d)) > AISLE / 2 + 0.05;
};
/** Every seat: [{ row, a }], about 900 of them. The same list on every visit; thin: only every n-th. */
export function seats(thin = 1) {
  const list = [];
  for (let row = 0; row < ROWS; row++) {
    const n = Math.floor((TAU * (rowAt(row, 0).r + 0.1)) / 0.142);
    for (let j = 0; j < n; j += thin) {
      const a = ((j + (row % 2) * 0.5) / n) * TAU;
      if (free(row, a)) list.push({ row, a });
    }
  }
  return list;
}
