import { smoothstep } from '../../../core/random.js';

// Olympic Plaza in numbers. x to the right, z toward the walk, y over the flat ground.
const { sqrt, max, min, abs, hypot, sin, cos, PI } = Math;

/** The ice: half its length and its width, its round corners, its middle, how high it lies. */
export const RINK = { x: 0.8, z: 0.47, corner: 0.41, mid: -0.15, y: 0.03 };
/** The brick floor: a rectangle with round corners. */
export const FLOOR = { x: 1.13, z0: -0.98, z1: 1.03, corner: 0.5, y: 0.014 };
/** One brick with its joint. */
export const BRICK = { l: 0.122, w: 0.062, gap: 0.0055 };
/** The brick with the visitor's name: middle of it, and which way it is read. */
export const YOURS = { x: -0.305, z: 0.713 };
/** The arches: how many, how wide one is with its pier, where the round part begins, its radius, the upper edge. They stand on a shallow curve that opens toward the ice. */
export const ARCH = { n: 5, w: 0.385, spring: 0.6, r: 0.152, top: 0.87, deep: 0.085, back: -0.9, bend: 2.15 };
export const PILLAR = 0.036;

/** Distance to the boards of the rink: > 0 inside, < 0 outside. x, z in the frame of the plaza. */
export function inside(x, z) {
  const a = abs(x) - (RINK.x - RINK.corner),
    b = abs(z - RINK.mid) - (RINK.z - RINK.corner);
  return RINK.corner - hypot(max(a, 0), max(b, 0)) - min(max(a, b), 0);
}
/** The same for the floor of bricks. */
export function paved(x, z) {
  const { x: X, z0, z1, corner: c } = FLOOR,
    a = abs(x) - (X - c),
    b = abs(z - (z0 + z1) / 2) - ((z1 - z0) / 2 - c);
  return c - hypot(max(a, 0), max(b, 0)) - min(max(a, b), 0);
}
/** Points along the edge of the ice, `out` outside of it, with the normal that points outward: [x, z, nx, nz]. n: how fine a corner is. */
export function boards(out = 0, n = 6) {
  const { x, z, corner: c, mid } = RINK,
    pts = [];
  for (const [sx, sz, from] of [
    [1, 1, 0],
    [-1, 1, PI / 2],
    [-1, -1, PI],
    [1, -1, PI * 1.5],
  ])
    // prettier-ignore
    for (let i = 0; i <= n; i++) {
      const a = from + (i / n) * (PI / 2);
      pts.push([sx * (x - c) + cos(a) * (c + out), mid + sz * (z - c) + sin(a) * (c + out), cos(a), sin(a)]);
    }
  return pts;
}
/** Where the row of arches stands at x, and how it is turned there. */
export const row = (x) => ({ z: ARCH.back + (ARCH.bend - sqrt(max(0, ARCH.bend ** 2 - x * x))), h: -Math.asin(x / ARCH.bend) });
/** How much snow lies on the floor there: it has been swept round the ice and where people walk, 0..1. */
export const unswept = (x, z) => {
  const ring = -inside(x, z), // away from the ice
    front = smoothstep(0.3, 0.55, z) * smoothstep(0.92, 0.6, abs(x));
  return min(1, max(0, 1 - max(smoothstep(0.42, 0.16, ring), front)) + 0.9 * smoothstep(0.16, 0.0, paved(x, z)));
};
