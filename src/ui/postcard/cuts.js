import { makeRng } from '../../core/random.js';

// What appears on more than one postcard. Every motif is drawn with the pen of press.js, in the ink of the block it is cut into; where it stands in front
// of something else it clears its own place first.
const { sin, cos, abs, PI, max, min, round } = Math;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n > 1 ? i / (n - 1) : 0));
const mirror = (points) => [...points, ...points.map(([x, y]) => [-x, y]).reverse()];

// ---- the Dome, from the front: a roof that hangs like a saddle between two high ends. (x, y) is the middle of its foot, w how wide it is.
const bend = (t) => 40.5 + 47.5 * abs(t) ** 1.9 + 3 * t,
  over = (t) => 9.5 * Math.sqrt(max(0, 1 - t * t)), // the rim is a circle, and we look at it a little from above
  near = (t) => [t * 120, over(t) - bend(t)], // t from -1 to 1
  far = (t) => [t * 120, -over(t) - bend(t)],
  arc = (f, a = -1, b = 1, n = 40) => range(n + 1, (_, u) => f(sin(Math.asin(a) + (Math.asin(b) - Math.asin(a)) * u))),
  down =
    (by, k = 0.012) =>
    (t) => {
      const [x, y] = near(t);
      return [x * (1 - k), y + by];
    };
const foot = () => [[103, 0], [-103, 1]]; // prettier-ignore
export function dome(p, x, y, w, part, o = {}) {
  p.at(x, y, () => DOME[part](p, o), { k: w / 240 });
}
const DOME = {
  /** Its whole place, cleared or filled. */
  all: (p) => p.poly([...arc(far), ...foot()], 0),
  roof: (p) => p.poly([...arc(far), ...arc(near).reverse()], 0),
  /** The far edge of the roof, and the cables that lie in it like the ribs of a leaf. */
  cables(p, { n = 9, w = 1.1 } = {}) {
    p.line(arc(far), w * 1.2);
    range(n, (_, u) => {
      const t = -0.82 + 1.64 * u,
        [a, b] = far(t),
        [c, d] = near(t);
      p.furrow(a, b + 1, c, d - 1, w);
    });
  },
  /** The shadow side of the roof. */
  shade: (p) => p.poly([...arc(far, 0.12, 1), ...arc(near, 0.12, 1).reverse()], 0),
  band: (p, { high = 7.5 } = {}) => p.poly([...arc(near), ...arc(down(high)).reverse()], 0),
  wall: (p) => p.poly([...arc(down(7.5)), ...foot()], 0),
  /** Joints between the panels, and the lit windows of the concourse. To be taken out of the wall. */
  joints: (p, { w = 1 } = {}) =>
    range(27, (_, u) => {
      const [x, y] = down(11)(-0.95 + 1.9 * u);
      if (y < -20) p.furrow(x, y, x * 0.94, -15, w);
    }),
  windows: (p) => range(28, (_, u) => abs(u - 0.5) > 0.035 && p.box(-97 + 194 * u - 2, -10.5, 4, 7.6)),
  doors: (p) => p.box(-6.5, -12.5, 5.6, 12.5).box(0.9, -12.5, 5.6, 12.5),
  /** A lamp for every vote, all along the band. */
  lamps: (p, { n = 47, r = 1.5, of = 1 } = {}) =>
    range(n, (i, u) => {
      const [x, y] = near(-0.975 + 1.95 * u);
      if (abs(u - 0.5) * 2 <= of) p.disc(x, y + 3.7, r);
    }),
};

// ---- the Calgary Tower. (x, y) is its foot, h how high it is with its mast.
export function tower(p, x, y, h, part, o = {}) {
  p.at(x, y, () => TOWER[part](p, o), { k: h / 100 });
}
const TOWER = {
  all: (p) => {
    TOWER.shaft(p);
    TOWER.cup(p);
    TOWER.panels(p);
    TOWER.roof(p);
  },
  shaft: (p) => p.poly(mirror([[-3.6, 0], [-2.5, -11], [-2.1, -75]]), 0), // prettier-ignore
  /** The side of the shaft that lies in the shade. */
  shade: (p) => p.poly([[0.5, -75], [2.1, -75], [2.5, -11], [3.6, 0], [0.7, 0]], 0), // prettier-ignore
  cup: (p) => p.poly(mirror([[-2.4, -74.5], [-3.6, -77], [-7.2, -80]]), 0), // prettier-ignore
  ribs: (p) => range(7, (_, u) => p.furrow(-2 + 4 * u, -75.4, -6.2 + 12.4 * u, -79.7, 0.42)),
  panels: (p) => p.poly(mirror([[-7.2, -80], [-7.9, -85]]), 0), // prettier-ignore
  /** Two rows of windows: the restaurant that turns, and the deck above it. */
  windows: (p) => p.box(-7.3, -82, 14.6, 0.95).box(-7.7, -84.3, 15.4, 1.05),
  roof: (p) => p.poly(mirror([[-9.4, -85], [-9.4, -85.9], [-7, -86.6], [-2.6, -88.4], [-2.2, -90.6]]), 0).poly([[-0.75, -90], [-0.28, -100], [0.28, -100], [0.75, -90]], 0), // prettier-ignore
  /** The flame of 1988, on its cauldron. */
  flame: (p, { k = 1 } = {}) =>
    p.at(0, -90.6, () => p.blob([[-2.6, 0], [-3.4, -3.8], [-1.4, -8.4], [-1.8, -12.6], [1.2, -8.8], [2.2, -10.4], [3.4, -4.4], [2.4, 0]]), { k }), // prettier-ignore
};

// ---- downtown, from the left to the right: Eighth Avenue Place, the two halls with hats on, (the Tower), Stephen Avenue Place, the red one with the slanted
// top, the one that twists, the tall slab, and the crescent in its steel net. (x, y): the left end of its foot, h: its highest house. About 3.4 times as wide as high.
const HOUSES = [
  { x: 0, w: 15, top: [[0, 80], [6, 88], [15, 74]] },
  { x: 19, w: 13, top: [[0, 64], [8, 72], [13, 60]] },
  { x: 38, w: 11, top: [[0, 50], [11, 50]] },
  { x: 54, w: 16, hat: 78 },
  { x: 74, w: 16, hat: 74 },
  { x: 120, w: 22, top: [[0, 62], [22, 62]] },
  { x: 146, w: 13, top: [[0, 46], [13, 46]] },
  { x: 163, w: 18, top: [[0, 90], [18, 78]], warm: true },
  { x: 185, w: 14, top: [[0, 52], [14, 60]], warm: true },
  { x: 204, w: 17, twist: 86 },
  { x: 227, w: 19, top: [[0, 97], [2, 100], [17, 100], [19, 97]] },
  { x: 252, w: 11, top: [[0, 44], [11, 44]] },
  { x: 268, w: 44, bow: 95 },
  { x: 318, w: 14, top: [[0, 40], [14, 40]] },
]; // prettier-ignore
const houseOf = (b) => {
  if (b.hat) {
    const m = b.x + b.w / 2,
      w = b.w / 2,
      h = b.hat;
    return [[b.x, 0], [b.x, h - 9], [m - w * 1.32, h - 5], [m - w * 1.2, h - 3.4], [m - w * 0.62, h - 5.6], [m - w * 0.5, h + 0.4], [m, h - 1.4], [m + w * 0.5, h + 0.4], [m + w * 0.62, h - 5.6], [m + w * 1.2, h - 3.4], [m + w * 1.32, h - 5], [b.x + b.w, h - 9], [b.x + b.w, 0]]; // prettier-ignore
  }
  if (b.twist) return [[b.x, 0], [b.x, b.twist * 0.36], [b.x + 1.6, b.twist * 0.7], [b.x + 4.6, b.twist], [b.x + b.w - 2, b.twist], [b.x + b.w, b.twist * 0.6], [b.x + b.w, 0]]; // prettier-ignore
  if (b.bow) return [[b.x, 0], [b.x, b.bow - 5], [b.x + 4, b.bow - 2], [b.x + b.w * 0.5, b.bow], [b.x + b.w - 4, b.bow - 2], [b.x + b.w, b.bow - 5], [b.x + b.w, 0]]; // prettier-ignore
  return [[b.x, 0], ...b.top.map(([x, y]) => [b.x + x, y]), [b.x + b.w, 0]];
};
/** 332 wide where its highest house is 100. */
export function skyline(p, x, y, h, part, o = {}) {
  p.at(
    x,
    y,
    () => {
      for (const b of HOUSES) CITY[part](p, b, o);
    },
    { k: h / 100 },
  );
}
const CITY = {
  all: (p, b) =>
    p.poly(
      houseOf(b).map(([x, y]) => [x, -y]),
      0,
    ),
  /** Only what is red-brown in this town. */
  warm: (p, b, o) => b.warm && CITY.all(p, b, o),
  /** The side that lies in the shade. */
  shade(p, b) {
    if (b.bow) return;
    const pts = houseOf(b),
      top = max(...pts.map(([, y]) => y)),
      a = b.x + b.w * 0.58;
    p.poly([[a, 0], [a, -(b.hat ? top - 9 : b.top ? min(...b.top.map(([, y]) => y)) : top * 0.86) + 0.5], [b.x + b.w, -(b.hat ? top - 9 : b.top ? b.top.at(-1)[1] : top * 0.6)], [b.x + b.w, 0]], 0); // prettier-ignore
  },
  /** Windows, and the steel net round the crescent. lit: which share of them burns; seed: for whom. */
  windows(p, b, { lit = 1, seed = 'windows', w = 1.3, h = 1.7 } = {}) {
    const r = makeRng(`${seed}${b.x}`);
    if (b.bow) {
      const n = 4,
        cell = (b.bow - 10) / n,
        L = b.x + 2.5,
        R = b.x + b.w - 2.5,
        m = (L + R) / 2;
      for (let i = 0; i < n; i++) {
        const y = -4 - i * cell;
        p.line([[L, y], [m, y - cell], [R, y]], 1.5, { smooth: false }).line([[L, y - cell], [m, y], [R, y - cell]], 1.5, { smooth: false }); // prettier-ignore
      }
      return;
    }
    const pts = houseOf(b),
      top = b.hat ? b.hat - 11 : b.twist ? b.twist * 0.92 : min(...b.top.map(([, y]) => y)) - 4,
      cols = max(2, round((b.w - 3) / 3.2)),
      rows = Math.floor(top / 4.4);
    for (let j = 1; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        if (r() > lit) continue;
        const u = b.x + 2.2 + ((b.w - 4.4) * (i + 0.5)) / cols + (b.twist && j > rows * 0.6 ? 1.6 : 0);
        if (u > max(...pts.map(([x]) => x)) - 1.4) continue;
        p.box(u - w / 2, -4 - j * 4.4, w, h);
      }
  },
};

// ---- mountains. Snow on the side of the morning, the other side in the shade, with a few strokes of the knife in it. The back ones first.
/** peaks: [x, y of the top, left foot, right foot]. .all(p) is the place of all of them, .shade(p, { line, clear }) what is dark on them. */
export function massif(peaks, foot, { seed = 'rockies', light = 1, rugged = 1 } = {}) {
  const r = makeRng(seed);
  const list = peaks.map(([x, y, left, right]) => {
    const at = (t, k) => [x + (k < 0 ? (x - left) * k : (right - x) * k) * t, y + (foot - y) * t],
      size = max(0.7, (right - left) / 125),
      slope = (k) =>
        range(9, (i) => {
          const [a, b] = at((i + 1) / 9, k);
          return i === 8 ? [a, b] : [a + r.range(-2.4, 2.4) * size * rugged, b + r.range(-2, 2) * size * rugged];
        }),
      west = slope(-1),
      east = slope(1),
      ridge = [0.09, 0.2, 0.31, 0.44, 0.58, 0.74, 0.9, 1].map((t, i) =>
        at(t, (i & 1 ? r.range(0.1, 0.27) : r.range(-0.22, -0.04)) * light),
      ),
      cuts = [0.16, 0.27, 0.4, 0.52, 0.64].map((t, i) => {
        const k = r.range(0.32, 0.5) + 0.12 * (i & 1);
        return [...at(t, k), ...at(min(0.98, t + r.range(0.2, 0.32)), k + r.range(0.12, 0.28)), r.range(1.3, 2.6) * size];
      }),
      cracks = [0.34, 0.5, 0.68].map((t) => {
        const k = r.range(-0.72, -0.38);
        return [...at(t, k), ...at(min(0.97, t + r.range(0.16, 0.28)), k - r.range(0.05, 0.16)), r.range(0.9, 1.7) * size];
      });
    return {
      all: [[x, y], ...east, ...[...west].reverse()],
      shade: [[x, y], ...east, ...[...ridge].reverse()],
      edge: [[x, y], ...west],
      cuts,
      cracks,
    };
  });
  return {
    all(p) {
      for (const m of list) p.poly(m.all, 0);
    },
    shade(p, { line = 2, cracks = true } = {}) {
      for (const m of list) {
        p.away(() => p.poly(m.all, 0));
        p.poly(m.shade, 0);
        if (line) p.line(m.edge, line, { smooth: false });
        p.away(() => m.cuts.forEach((c) => p.furrow(...c)));
        if (cracks) m.cracks.forEach((c) => p.furrow(...c));
      }
    },
  };
}
/** The edge of a wood against the light: spruces side by side along a line [x, y] ..., h high or so. */
export function wood(p, points, h, { seed = 'wood', gap = 0.3 } = {}) {
  const r = makeRng(seed);
  for (let i = 0; i < points.length - 1; i++) {
    const [x, y] = points[i],
      [a, b] = points[i + 1],
      n = max(1, round(abs(a - x) / (h * gap)));
    for (let j = 0; j < n; j++) spruce(p, x + ((a - x) * (j + r.range(0, 0.7))) / n, y + ((b - y) * j) / n + 3, h * r.range(0.62, 1.16), r);
  }
}

// ---- small things
/** A spruce: (x, y) its foot, h its height. */
export function spruce(p, x, y, h, r = p.r) {
  const n = max(4, round(h / 13)),
    w = h * 0.24,
    left = [],
    right = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n,
      a = -h + h * 0.92 * t;
    for (const [side, s] of [
      [left, -1],
      [right, 1],
    ])
      side.push([x + s * w * t * r.range(0.86, 1.08), y + a], [x + s * w * t * 0.52, y + a - h * 0.012]);
  }
  p.poly([[x, y - h], ...right, [x + h * 0.02, y - h * 0.08], [x + h * 0.02, y], [x - h * 0.02, y], [x - h * 0.02, y - h * 0.08], ...left.reverse()], 0); // prettier-ignore
}
/** Bare, as a balsam poplar is in winter. */
export function poplar(p, x, y, h, r = p.r) {
  const limb = (a, b, l, t, w, depth) => {
    const c = a + sin(t) * l,
      d = b - cos(t) * l;
    p.bar(a, b, c, d, w, w * 0.62);
    if (!depth) return;
    const n = depth > 2 ? 3 : 2;
    for (let i = 0; i < n; i++)
      limb(a + (c - a) * r.range(0.62, 1), b + (d - b) * r.range(0.62, 1), l * r.range(0.5, 0.72), t + (i - (n - 1) / 2) * r.range(0.42, 0.7) + r.range(-0.12, 0.12), w * 0.56, depth - 1); // prettier-ignore
  };
  limb(x, y, h * 0.42, r.range(-0.05, 0.05), h * 0.055, 4);
}
/** Somebody, h high, whose feet stand at (x, y). pose: where the joints are, in shares of h, x to the right and y up: { head, chest, hip, hand, hand2, foot, foot2 } and,
 *  if they are bent, elbow, elbow2, knee, knee2. wear: 'hat' 'skirt' 'coat' 'toque' 'pack'; stout: how strongly built. */
export function figure(p, x, y, h, pose, { flip = false, wear = '', stout = 1 } = {}) {
  const j = { head: [0, 0.93], chest: [0, 0.76], hip: [0, 0.5], hand: [0.13, 0.46], hand2: [-0.13, 0.46], foot: [0.06, 0], foot2: [-0.06, 0], ...pose }, // prettier-ignore
    half = (a, b, out) => [(a[0] + b[0]) / 2 + out, (a[1] + b[1]) / 2],
    at = ([a, b]) => [a, -b],
    k = stout;
  p.at(
    x,
    y,
    () => {
      const limb = (a, b, r1, r2) => p.limb(...at(a), ...at(b), r1 * k, r2 * k);
      for (const [knee, foot, side] of [
        [j.knee ?? half(j.hip, j.foot, 0.012), j.foot, 1],
        [j.knee2 ?? half(j.hip, j.foot2, 0.012), j.foot2, -1],
      ]) {
        limb([j.hip[0] + side * 0.018, j.hip[1]], knee, 0.05, 0.036);
        limb(knee, foot, 0.036, 0.022);
      }
      const shoulder = (side) => [j.chest[0] + side * 0.055, j.chest[1] + 0.02];
      limb(shoulder(1), j.elbow ?? half(shoulder(1), j.hand, 0), 0.03, 0.025);
      limb(j.elbow ?? half(shoulder(1), j.hand, 0), j.hand, 0.025, 0.017);
      limb(shoulder(-1), j.elbow2 ?? half(shoulder(-1), j.hand2, 0), 0.03, 0.025);
      limb(j.elbow2 ?? half(shoulder(-1), j.hand2, 0), j.hand2, 0.025, 0.017);
      limb(j.chest, j.hip, 0.078, 0.056);
      limb(j.chest, [(j.chest[0] + j.head[0]) / 2, (j.chest[1] + j.head[1]) / 2 + 0.01], 0.05, 0.026);
      p.disc(...at(j.head), 0.052 * Math.sqrt(k), 0.064 * Math.sqrt(k));
      const [hx, hy] = j.head,
        [a, b] = j.hip;
      if (wear.includes('skirt')) p.poly([[a - 0.055, -b - 0.06], [a + 0.055, -b - 0.06], [a + 0.17, -b + 0.13], [a + 0.02, -b + 0.155], [a - 0.15, -b + 0.12]], 0); // prettier-ignore
      if (wear.includes('coat')) p.poly([[a - 0.07, -b - 0.12], [a + 0.07, -b - 0.12], [a + 0.115, -b + 0.17], [a - 0.115, -b + 0.17]], 0); // prettier-ignore
      if (wear.includes('hat')) p.at(hx, -hy - 0.045, () => p.blob([[-0.145, -0.012], [-0.07, 0.004], [-0.062, -0.075], [-0.03, -0.095], [0, -0.08], [0.035, -0.096], [0.062, -0.075], [0.07, 0.004], [0.15, -0.016], [0.08, 0.03], [-0.08, 0.03]])); // prettier-ignore
      if (wear.includes('toque')) p.limb(hx, -hy - 0.03, hx, -hy - 0.055, 0.056, 0.045).disc(hx, -hy - 0.118, 0.024);
    },
    { k: h, flip },
  );
}
export const WALK = { hand: [0.15, 0.5], hand2: [-0.16, 0.5], foot: [0.15, 0], foot2: [-0.17, 0.02], knee: [0.09, 0.27], knee2: [-0.04, 0.26] }, // prettier-ignore
  STROLL = { hand: [0.1, 0.46], hand2: [-0.11, 0.47], foot: [0.08, 0], foot2: [-0.09, 0.01] },
  GREET = { ...STROLL, hand: [0.2, 1.02], elbow: [0.2, 0.82] },
  SIT = { head: [0.01, 0.93], chest: [0, 0.76], hip: [-0.02, 0.5], knee: [0.2, 0.48], foot: [0.2, 0.24], knee2: [0.17, 0.48], foot2: [0.17, 0.24], hand: [0.13, 0.5], hand2: [0.1, 0.5] }; // prettier-ignore
/** On a bicycle, h high from the road to the head. */
export function cyclist(p, x, y, h, { flip = false, wear = '' } = {}) {
  p.at(
    x,
    y,
    () => {
      const ring = (a, b, r) => p.line(range(24, (i) => [a + cos((i / 24) * PI * 2) * r, b + sin((i / 24) * PI * 2) * r]), 0.028, { closed: true }); // prettier-ignore
      ring(-0.3, -0.19, 0.18);
      ring(0.32, -0.19, 0.18);
      p.line([[-0.3, -0.19], [-0.1, -0.46], [0.24, -0.47], [0.02, -0.17], [-0.3, -0.19]], 0.026, { smooth: false }).line([[0.32, -0.19], [0.22, -0.56], [0.3, -0.6]], 0.026, { smooth: false }).line([[0.02, -0.17], [-0.12, -0.52]], 0.026, { smooth: false }); // prettier-ignore
      p.bar(-0.19, -0.53, -0.05, -0.53, 0.035);
    },
    { k: h, flip },
  );
  figure(p, x, y, h, { head: [0.13, 1], chest: [0.06, 0.83], hip: [-0.11, 0.57], hand: [0.27, 0.6], elbow: [0.17, 0.66], hand2: [0.25, 0.6], elbow2: [0.13, 0.68], knee: [0.08, 0.42], foot: [0.04, 0.1], knee2: [0.05, 0.47], foot2: [-0.03, 0.24] }, { flip, wear }); // prettier-ignore
}
/** The coyote sits and looks away from us (or to the side), h high to the tips of the ears. */
export function coyote(p, x, y, h, { side = 0 } = {}) {
  p.at(
    x,
    y,
    () => {
      if (side) {
        // in profile, looking to the right: a long nose, a straight back, the tail round the paws
        p.blob([[-0.3, 0], [-0.33, -0.2], [-0.24, -0.42], [-0.08, -0.62], [-0.02, -0.72], [0.08, -0.7], [0.14, -0.5], [0.13, -0.26], [0.16, -0.02], [0.06, 0]]); // prettier-ignore
        p.poly([[-0.06, -0.66], [-0.055, -0.83], [0.02, -0.8], [0.09, -0.8], [0.17, -0.745], [0.32, -0.7], [0.325, -0.655], [0.2, -0.635], [0.08, -0.6]], 0); // prettier-ignore
        p.poly([[-0.06, -0.8], [-0.075, -1], [0.035, -0.83]], 0).poly([[0.0, -0.8], [0.03, -0.985], [0.085, -0.81]], 0); // prettier-ignore
        p.blob([[-0.2, -0.02], [-0.4, -0.06], [-0.6, -0.03], [-0.72, 0], [-0.55, 0.035], [-0.2, 0.03]]); // prettier-ignore
        return;
      }
      p.blob([[-0.19, 0], [-0.235, -0.2], [-0.17, -0.42], [-0.1, -0.58], [0, -0.62], [0.1, -0.58], [0.17, -0.42], [0.235, -0.2], [0.19, 0], [0, 0.02]]); // prettier-ignore
      p.blob([[-0.12, -0.62], [-0.125, -0.74], [-0.07, -0.82], [0, -0.835], [0.07, -0.82], [0.125, -0.74], [0.12, -0.62], [0, -0.55]]); // prettier-ignore
      p.poly([[-0.125, -0.72], [-0.15, -1], [-0.025, -0.81]], 0).poly([[0.125, -0.72], [0.15, -1], [0.025, -0.81]], 0); // prettier-ignore
      p.blob([[0.14, -0.05], [0.34, -0.09], [0.52, -0.02], [0.56, 0.03], [0.36, 0.045], [0.14, 0.03]]); // prettier-ignore
    },
    { k: h, flip: side < 0 },
  );
}
/** The same one with their nose to the moon. */
export function howler(p, x, y, h, { flip = false } = {}) {
  p.at(
    x,
    y,
    () => {
      p.blob([[-0.3, 0], [-0.34, -0.2], [-0.24, -0.42], [-0.1, -0.6], [0.0, -0.7], [0.11, -0.66], [0.14, -0.48], [0.13, -0.26], [0.17, -0.02], [0.06, 0]]); // prettier-ignore
      p.poly([[-0.05, -0.56], [-0.075, -0.74], [-0.02, -0.85], [0.06, -0.92], [0.15, -1.1], [0.2, -1.095], [0.19, -0.95], [0.235, -0.99], [0.255, -0.965], [0.18, -0.83], [0.12, -0.72], [0.12, -0.56]], 0); // prettier-ignore
      p.poly([[-0.045, -0.79], [-0.21, -0.92], [0.005, -0.875]], 0).poly([[-0.05, -0.74], [-0.225, -0.8], [-0.03, -0.83]], 0); // prettier-ignore
      p.blob([[-0.2, -0.02], [-0.4, -0.06], [-0.6, -0.03], [-0.72, 0], [-0.55, 0.035], [-0.2, 0.03]]); // prettier-ignore
    },
    { k: h, flip },
  );
}
/** A white hat has no ink of its own: this is its place, and hatShade what is dark on it. (x, y) the middle of the brim, w its width. */
export function hat(p, x, y, w, { turn = 0 } = {}) {
  p.at(x, y, () => p.blob([[-0.5, -0.1], [-0.36, 0.02], [-0.2, 0.03], [-0.2, -0.16], [-0.16, -0.36], [-0.08, -0.4], [0.01, -0.35], [0.1, -0.41], [0.17, -0.35], [0.2, -0.16], [0.21, 0.02], [0.37, 0.0], [0.5, -0.13], [0.42, 0.09], [0.16, 0.17], [-0.14, 0.17], [-0.41, 0.1]]), { k: w, turn }); // prettier-ignore
}
export function hatShade(p, x, y, w, { turn = 0, band = false } = {}) {
  p.at(
    x,
    y,
    () => {
      if (band) return p.ribbon([[-0.2, -0.05], [0, -0.01], [0.205, -0.055]], [[-0.2, 0.03], [0, 0.07], [0.21, 0.025]]); // prettier-ignore
      p.blob([[0.08, -0.38], [0.17, -0.35], [0.2, -0.16], [0.21, 0.0], [0.13, 0.03], [0.12, -0.2]]); // prettier-ignore
      p.furrow(-0.13, -0.34, 0.0, -0.26, 0.016).furrow(-0.36, 0.045, 0.3, 0.06, 0.03, 0.1).furrow(-0.3, 0.1, 0.36, 0.085, 0.014, 0.1);
    },
    { k: w, turn },
  );
}
/** Snow in the air: cut out where it is dark. */
export function flakes(p, x, y, w, h, n, r1 = 1.6, r2 = 4) {
  for (let i = 0; i < n; i++) p.disc(x + p.r() * w, y + p.r() * h, p.r.range(r1, r2));
}
/** A small star with four points. */
export const twinkle = (p, x, y, r) => p.star(x, y, 4, r, r * 0.26, p.r.range(-100, -80));
/** Water that runs from one bank to the other: rows of furrows along the line `mid`, each as long as the river is wide there. */
export function ripples(p, mid, { rows = 3, w = 2.4, share = 0.6 } = {}) {
  const { r } = p;
  for (let i = 0; i < mid.length - 1; i++) {
    const [x, y, wide] = mid[i],
      [a, b] = mid[i + 1];
    for (let j = 0; j < rows; j++) {
      const t = (j + r.range(0.2, 0.8)) / rows,
        cx = x + (a - x) * t + r.range(-0.32, 0.32) * wide,
        cy = y + (b - y) * t,
        l = wide * share * r.range(0.25, 0.6);
      p.furrow(cx - l / 2, cy, cx + l / 2, cy + r.range(-1, 1), w * r.range(0.6, 1.2), r.range(-1, 1));
    }
  }
}
export { range };
