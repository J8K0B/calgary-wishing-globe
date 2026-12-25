import { ANCHORS } from '../../../core/layout.js';
import { clamp, lerp, smoothstep } from '../../../core/random.js';

// The last bend of the bobsled run, in numbers. It starts from a deck at the glass, falls away from whoever stands at the walk, comes round in one steep bend before
// the wood, and then runs straight toward them, through the finish.
//
//   way(s, out)          the middle of the track after s: { x, z, h heading, up the floor over the ground there, bank 0..1, open 0..1 }, in the frame of the piece
//   on(s, w, out)        a place on the ice. w: how far from the middle, measured along the ice, > 0 to the right, which in the bend is up the wall
const { sin, cos, PI, min, hypot, atan2, abs } = Math,
  { x: AX, z: AZ, h: AH } = ANCHORS.sled;

/** From the plan of the whole globe into the frame of the piece. */
export const plan = (x, z) => {
  const dx = x - AX,
    dz = z - AZ;
  return [dx * cos(AH) - dz * sin(AH), dx * sin(AH) + dz * cos(AH)];
};
/** A heading in the globe, seen from the piece. */
export const turned = (h) => h - AH;

// the wood begins right behind the bend: whoever moves it, look where the trees stand (nature/forest.system.js keeps 1.1 free round the anchor)
const L1 = 1.5, //  down from the deck
  BEND = 1.66,
  RAMP = 0.4, //    so long it takes to turn in, and to turn out
  L2 = 1.38,
  FROM = [8.6, 2.07], // where it begins, in the plan of the globe, and which way it goes
  OFF = PI - 0.1,
  HOMEWARD = PI * 2 + 0.02;
export const LONG = L1 + BEND + L2,
  OUT = L1 + BEND, //      here the bend ends
  LINE = OUT + 0.58, //    the finish
  STOP = OUT + 0.12, //    where they come to rest
  HOME = LINE + 0.37, //   and how far they walk it: until the last one is over the line
  READY = 0.5, //          where the sled waits
  DECK = 0.56; //         so high is the deck
const curl = (s) => smoothstep(0, RAMP, s - L1) * smoothstep(0, RAMP, L1 + BEND - s);

const N = 260,
  X = new Float64Array(N + 1),
  Z = new Float64Array(N + 1),
  H = new Float64Array(N + 1);
{
  // so much does it have to turn, whatever the numbers above are
  let sum = 0;
  const ds = LONG / N;
  for (let i = 0; i < N; i++) sum += curl((i + 0.5) * ds) * ds;
  const k = (HOMEWARD - OFF) / sum;
  let [x, z] = plan(...FROM),
    h = turned(OFF);
  for (let i = 0; i <= N; i++) {
    X[i] = x;
    Z[i] = z;
    H[i] = h;
    const turn = curl((i + 0.5) * ds) * k * ds;
    x += sin(h + turn / 2) * ds;
    z += cos(h + turn / 2) * ds;
    h += turn;
  }
}
/** Height of the floor of the track over the ground there: level at the deck, then down, and in the bend it settles on the snow. */
const LOW = 0.03;
const high = (s) => {
  const a = clamp((s - 0.9) / (L1 + 0.35 - 0.9));
  return lerp(lerp(DECK, 0.1, 0.5 * a * a * (3 - 2 * a) + 0.5 * a), LOW, smoothstep(L1 + 0.35, OUT, s));
};
export function way(s, out = {}) {
  const f = clamp(s / LONG) * N,
    i = min(N - 1, Math.floor(f)),
    t = f - i;
  out.x = lerp(X[i], X[i + 1], t);
  out.z = lerp(Z[i], Z[i + 1], t);
  out.h = lerp(H[i], H[i + 1], t);
  if (s < 0) {
    // it begins in the hut
    out.x += sin(out.h) * s;
    out.z += cos(out.h) * s;
  }
  out.up = high(s);
  out.bank = smoothstep(L1 - 0.14, L1 + 0.6, s) * smoothstep(OUT + 0.16, OUT - 0.46, s);
  out.open = Math.max(smoothstep(1.12, 0.9, s), smoothstep(OUT + 0.02, OUT + 0.34, s)); // at both ends the walls are low, so that one can climb in and out
  return out;
}
/** The slice through the track: half its flat floor, how far out and how high a wall goes. The bend lifts the one on its outer side. */
export const slice = (q, right) => ({
  flat: lerp(0.08, 0.155, q.open),
  out: right ? lerp(lerp(0.05, 0.026, q.open), 0.17, q.bank) : lerp(0.05, 0.026, q.open),
  high: right ? lerp(lerp(0.125, 0.045, q.open), 0.44, q.bank) : lerp(lerp(0.125, 0.045, q.open), 0.08, q.bank),
});
export const TOP = 1.62; // a wall ends a little past upright
/** The wall after an angle a: 0 at its foot .. TOP. [across, up] */
export const wall = (c, a) => [c.flat + c.out * sin(a), (c.high * (1 - cos(a))) / (1 - cos(TOP))];
/** How far one can go to the side there before one falls out. */
export function rim(s, right = true) {
  const c = slice(way(s, q), right);
  let l = c.flat;
  for (let e = 0; e < TOP; e += 0.04) {
    const [x0, y0] = wall(c, e),
      [x1, y1] = wall(c, e + 0.04);
    l += hypot(x1 - x0, y1 - y0);
  }
  return l;
}

const q = {};
export function on(s, w, out = {}) {
  way(s, q);
  const c = slice(q, w > 0),
    d = abs(w),
    side = w < 0 ? -1 : 1;
  let a = d,
    b = 0,
    tilt = 0;
  if (d > c.flat) {
    // along the curve in small steps: nobody knows how long an ellipse is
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
  out.x = q.x - cos(q.h) * a * side;
  out.z = q.z + sin(q.h) * a * side;
  out.up = q.up;
  out.b = b; //               so much higher than the floor
  out.h = q.h;
  out.tilt = tilt * side; //  how the ice leans there: > 0 up to the right
  out.bank = q.bank;
  return out;
}

/** The track as it lies on the land. ground(x, z) in the frame of the piece. */
export function course(ground) {
  const n = 60,
    raw = Array.from({ length: n + 1 }, (_, i) => {
      const { x, z } = way((i / n) * LONG);
      return ground(x, z);
    }),
    // nobody lays a run over every bump
    g = raw.map((_, i) => {
      let sum = 0;
      for (let j = -5; j <= 5; j++) sum += raw[clamp(i + j, 0, n)];
      return sum / 11;
    }),
    t = {};
  const land = (s) => {
      const f = clamp(s / LONG) * n,
        i = min(n - 1, Math.floor(f));
      return lerp(g[i], g[i + 1], f - i);
    },
    floor = (s) => land(s) + way(s, t).up;
  return {
    land,
    floor,
    on(s, w, out = {}) {
      on(s, w, out);
      out.y = land(s) + out.up + out.b;
      return out;
    },
  };
}
