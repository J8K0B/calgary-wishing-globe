import { R } from '../layout.js';
import { clamp, smoothstep } from '../random.js';

// Where the camera may stand, and through which lens it looks.
//
// A pose is a target T, two angles and a distance D. D is what the visitor asked for; near the glass the camera cannot always
// stand there. Inside it keeps 1.2 away from the glass and the lens widens instead; outside it keeps 1.6 away and the lens
// narrows. So a zoom never stops at the glass, the picture keeps its scale, and nobody ever rests between the two.
export const HOME = 46; //           distance of the desk view, on every screen: only the lens differs
export const FAR = 62; //            as far back as the arm reaches
export const NEAR = 0.25; //         nose on the thing
export const OUT = R + 1.6,
  IN = R - 1.2;
export const EL = { tip: -1.25, desk: 1.35, low: -1.05, high: 1.5 }; // elevation limits: tipped right over, from the desk, looking up inside, looking down inside
/** How far back from T the camera can go in this direction, inside: up to 1.2 from the glass, but with its nose on something (or if the thing itself is there) it may lean closer. */
export const roomFor = (T, dir, D) => leaves(T, dir, Math.max(IN + 0.68 * (1 - smoothstep(0.8, 3.2, D)), Math.min(9.55, T.length() + 0.3)));
// the lacquer base as three drums: radius, top, bottom
const BASE = [
  [10.42, -3.75, -6.4],
  [10.72, -6.2, -7.2],
  [11.16, -7.0, -8.1],
];

/** Unit vector from the target toward a camera at these angles. */
export function dirOf(az, el, out) {
  const c = Math.cos(el);
  return out.set(Math.sin(az) * c, Math.sin(el), Math.cos(az) * c);
}

/** Distance along the unit ray (o, d) to where it leaves a sphere of radius r about the origin; 0 if it never enters. */
export function leaves(o, d, r) {
  const b = o.dot(d),
    q = b * b - o.lengthSq() + r * r;
  return q < 0 ? 0 : Math.max(0, Math.sqrt(q) - b);
}

/** Is this something under the glass (and not on the base or in the room)? */
export const under = (x, y, z) => y > -3.7 && x * x + y * y + z * z < 9.78 * 9.78;

/** Tangents of half the picture's height for this screen: `open` from the desk, `near` inside, `wide` the widest the lens goes inside. */
export function lensFor(aspect, out = {}) {
  out.aspect = aspect;
  out.open = Math.max(0.3153, 0.2575 / aspect); //              35 degrees; taller screens take in more so that the whole base fits their width
  out.near = clamp(0.3 / aspect, 0.364, 0.56); //                40 to 58 degrees
  out.wide = Math.max(0.6, Math.min(0.72, out.near * 1.28)); //  62 to 71 degrees
  out.least = Math.min(1, aspect); //                            the short side of the picture, in half heights
  out.tip = Math.max(0.05, 0.322 / (out.open * out.least) - 1); // tipped over, the globe shows its foot, which is wider and nearer
  return out;
}

const smax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
const smin = (a, b, k) => -smax(-a, -b, k);

/** Where a sight line from T through the lacquer base comes out of it, if the camera, D away, would stand in or before it. k: elbow room. */
export function baseWall(T, dir, D, k = 0.3) {
  const a = dir.x * dir.x + dir.z * dir.z,
    b = T.x * dir.x + T.z * dir.z,
    c = T.x * T.x + T.z * T.z;
  let wall = 0;
  for (const [r, top, low] of BASE) {
    const q = b * b - a * (c - (r + k) ** 2);
    if (q <= 0) continue;
    const s = Math.sqrt(q),
      i = a > 1e-6 ? 1 / a : 1e6,
      y0 = (top + k - T.y) / (dir.y || 1e-6),
      y1 = (low - k - T.y) / (dir.y || 1e-6),
      from = Math.max(0, (-s - b) * i, Math.min(y0, y1)),
      to = Math.min((s - b) * i, Math.max(y0, y1));
    if (to > from && from < Math.max(D, wall)) wall = Math.max(wall, to);
  }
  return wall;
}
/** How far from T a camera in direction `dir` must stand so that glass and base are clear of it: 1.6 from the glass, but close to things on the base itself. */
export function outsideWall(T, dir, D = 46) {
  const own = clamp(Math.max(-3.2 - T.y, (T.length() - 8.7) / 1.1)),
    m = clamp(0.22 * D, 0.14, OUT - R),
    glass = leaves(T, dir, OUT + (R + m - OUT) * own);
  return Math.max(glass, own * 0.3, baseWall(T, dir, Math.max(D, glass), 1.2 + (Math.min(m, 1.2) - 1.2) * own));
}

/** From the wished-for distance D to a real one and a lens. out: { d, tan, room } */
export function fit(T, dir, D, side, lens, out) {
  if (side === 'in') {
    const room = Math.max(0.12, roomFor(T, dir, D));
    out.room = room;
    out.d = Math.min(room, smin(D, room, room * 0.2));
    out.tan = Math.min(lens.wide, (lens.near * D) / out.d);
  } else {
    const wall = outsideWall(T, dir, D);
    out.room = wall;
    out.d = Math.max(wall, smax(D, wall, wall * 0.12));
    out.tan = lens.open * clamp(D / out.d, 0.7, 1) * (1 + lens.tip * smoothstep(0.3, 0.95, -dir.y));
  }
  return out;
}

/** Distance from which something of radius r fills the picture comfortably. */
export const sizeUp = (r, tan, least) => r / (tan * least * 0.62);

/** Zero speed and zero acceleration at both ends. */
export const ease = (x) => {
  const t = clamp(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const bell = (x) => {
  const t = clamp(x);
  return 16 * t * t * (1 - t) * (1 - t);
};
