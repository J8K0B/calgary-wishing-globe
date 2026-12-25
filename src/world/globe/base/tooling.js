import { DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { edgeField, fieldTexture, inSlices, paper } from './sdf.js';
import { rng, TAU, clamp, smoothstep, lerp } from '../../../core/random.js';

// What is carved into the leather round the base, drawn once with a brush of vectors, unrolled like a belt: x runs once round the globe (0 is the
// middle of the front, right is right for whoever stands before it), y runs up from the lower edge of the band. Both in units of the world.
//
// A saddler cuts an outline with a swivel knife, presses the ground beside it down with a beveller, and mats the ground with a small stamp.
// It is the same here: every form is first freed with a thin gap from what lies under it, then filled. One field of distances over all of them
// gives each form its rounded edge and the ground beside it its depth.
//
//   height   how high the leather stands, 0 is the untouched skin
//   marks    r white paint   g red paint (both: gold)   b how much dye has stayed in the hollows   a basket weave
const { sin, cos, PI, abs, hypot, atan2, max, min } = Math;

export const RREF = 10.4, //                 the radius on which the band is measured
  LONG = TAU * RREF,
  HIGH = 2.2;
export const ROWS = 4, //                    the belt is too long for one picture: it is laid down in four rows
  PXW = 2048,
  EDGE = 8, //                               pixels each row repeats of its neighbours, so that its ends can be blurred
  UNIT = (PXW - 2 * EDGE) / (LONG / ROWS), // pixels per unit
  PXH = 296,
  LOW = (PXH - HIGH * UNIT) / 2; //          pixels under the lower edge
export const PANELS = [7, 16.2, 25], //      where the middles of the pictures stand, to the right and to the left of the front
  PW = 2.62, //                              half their width and height, and the radius of their notched corners
  PH = 0.83,
  NOTCH = 0.26;
const MID = HIGH / 2;

// ---- the knife ---------------------------------------------------------------------------------------------------------------
/** A smooth line through points. [x, y, 1] is a corner. */
function through(c, pts, closed = true) {
  const n = pts.length,
    P = (i) => pts[closed ? (i + n) % n : clamp(i, 0, n - 1)];
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, d, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)],
      s = b[2] ? 0 : 1 / 6,
      t = d[2] ? 0 : 1 / 6;
    c.bezierCurveTo(b[0] + (d[0] - a[0]) * s, b[1] + (d[1] - a[1]) * s, d[0] - (e[0] - b[0]) * t, d[1] - (e[1] - b[1]) * t, d[0], d[1]);
  }
  if (closed) c.closePath();
}
/** A limb that bends and tapers: through [x, y, radius]. */
function limb(c, pts, steps = 7) {
  const L = [],
    R = [],
    n = pts.length,
    P = (i) => pts[clamp(i, 0, n - 1)],
    at = (i, t, k) => {
      const [a, b, d, e] = [P(i - 1)[k], P(i)[k], P(i + 1)[k], P(i + 2)[k]];
      return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
    },
    q = [];
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < steps; j++) q.push([at(i, j / steps, 0), at(i, j / steps, 1), lerp(P(i)[2], P(i + 1)[2], j / steps)]);
  q.push(P(n - 1));
  for (let i = 0; i < q.length; i++) {
    const a = q[max(0, i - 1)],
      b = q[min(q.length - 1, i + 1)],
      l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      x = (-(b[1] - a[1]) / l) * q[i][2],
      y = ((b[0] - a[0]) / l) * q[i][2];
    L.push([q[i][0] + x, q[i][1] + y]);
    R.push([q[i][0] - x, q[i][1] - y]);
  }
  const cap = (p, from) => {
    for (let k = 1; k < 6; k++) c.lineTo(p[0] + cos(from - (k * PI) / 6) * p[2], p[1] + sin(from - (k * PI) / 6) * p[2]);
  };
  c.moveTo(...L[0]);
  for (const p of L) c.lineTo(...p);
  const e = q.at(-1);
  cap(e, atan2(L.at(-1)[1] - e[1], L.at(-1)[0] - e[0]));
  for (const p of R.reverse()) c.lineTo(...p);
  cap(q[0], atan2(R.at(-1)[1] - q[0][1], R.at(-1)[0] - q[0][0]));
  c.closePath();
}
const disc = (c, x, y, r, k = 1) => {
  c.moveTo(x + r, y);
  c.ellipse(x, y, r, r * k, 0, 0, TAU);
};
const box = (c, x0, y0, x1, y1) => {
  c.moveTo(x0, y0);
  c.lineTo(x1, y0);
  c.lineTo(x1, y1);
  c.lineTo(x0, y1);
  c.closePath();
};

/** Two sheets are drawn on at once: c the forms, m the marks. */
class Bench {
  constructor(c, m) {
    this.c = c;
    this.m = m;
    for (const q of [c, m]) q.lineCap = q.lineJoin = 'round';
  }
  /** Everything fn draws, moved, turned and scaled. */
  at(x, y, turn, scale, fn) {
    const [sx, sy] = Array.isArray(scale) ? scale : [scale, scale];
    for (const q of [this.c, this.m]) {
      q.save();
      q.translate(x, y);
      if (turn) q.rotate(turn);
      q.scale(sx, sy);
    }
    fn(this);
    for (const q of [this.c, this.m]) q.restore();
  }
  /** A raised form, freed from what lies under it. o.paint: white, red or gold. o.gap: the width of the cut beside it. */
  form(fn, { paint = null, gap = 0.017 } = {}) {
    const { c, m } = this;
    c.beginPath();
    fn(c);
    if (gap > 0) {
      c.globalCompositeOperation = 'destination-out';
      c.lineWidth = 2 * gap;
      c.stroke();
      c.globalCompositeOperation = 'source-over';
    }
    c.fill();
    m.beginPath();
    fn(m);
    m.fillStyle = paint ? PAINT[paint] : PAINT.none;
    m.fill();
  }
  /** Cuts of the knife in what is there already. */
  cut(fn, w = 0.016) {
    const { c } = this;
    c.beginPath();
    fn(c);
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = w;
    c.stroke();
    c.globalCompositeOperation = 'source-over';
  }
  /** Holes: pressed down to the ground. */
  hole(fn) {
    const { c } = this;
    c.beginPath();
    fn(c);
    c.globalCompositeOperation = 'destination-out';
    c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  /** Paint over forms that are there. */
  paint(fn, paint) {
    const { m } = this;
    m.beginPath();
    fn(m);
    m.fillStyle = PAINT[paint];
    m.fill();
  }
}
const PAINT = { none: '#000', white: '#f00', red: '#0f0', gold: '#ff0' };

// ---- plants --------------------------------------------------------------------------------------------------------------------
/** A leaf as saddlers draw it: a spine that swings to one side, both edges in lobes, a cut along the spine and one into each lobe. From the origin along +x, length 1. */
function leaf(b, { wide = 0.26, bend = 0.25, lobes = 5, seed = 1 } = {}) {
  const spine = (t) => [t, bend * sin(t * PI * 0.92) * (1 - 0.3 * t)],
    dir = (t) => {
      const [p, q] = [spine(max(0, t - 0.01)), spine(min(1, t + 0.01))],
        l = hypot(q[0] - p[0], q[1] - p[1]);
      return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    },
    half = (t) => wide * sin(PI * t ** 0.72) ** 0.8 * (1 - 0.35 * t);
  const side = (s) => {
    const out = [];
    for (let i = 0; i < lobes; i++)
      for (const [f, k] of [
        [0.05, 0.62],
        [0.42, 1.0],
        [0.8, 0.98],
      ]) {
        // prettier-ignore
        const t = (i + f + 0.22 * k) / (lobes + 0.35),
          [x, y] = spine(t),
          [dx, dy] = dir(t),
          w = half(t) * k * (1 + 0.06 * sin(seed * 7 + i * 3)) * s;
        out.push([x - dy * w, y + dx * w, f < 0.1 ? 1 : 0]);
      }
    return out;
  };
  const tip = [1.02, spine(1)[1] - 0.02, 1];
  b.form((c) => through(c, [[0, 0, 1], ...side(-1), tip, ...side(1).reverse()]), { gap: 0.03 });
  b.cut((c) => {
    c.moveTo(0.03, 0);
    for (let t = 0.05; t < 0.93; t += 0.06) c.lineTo(...spine(t));
  }, 0.032);
  for (const s of [-1, 1])
    for (let i = 0; i < lobes; i++) {
      const t = (i + 0.3) / (lobes + 0.35),
        u = (i + 0.82) / (lobes + 0.35),
        [x0, y0] = spine(max(0.04, t - 0.02)),
        [x1, y1] = spine(u),
        [dx, dy] = dir(u),
        w = half(u) * 0.66 * s;
      b.cut((c) => {
        c.moveTo(x0, y0);
        c.quadraticCurveTo(lerp(x0, x1, 0.6), lerp(y0, y1, 0.6) + w * 0.25, x1 - dy * w, y1 + dx * w);
      }, 0.022);
    }
}
/** A wild rose, seen from the front: five petals with a dent and a wave in the edge, cuts that run out from the middle, a button of seeds. Radius 1. */
function rose(b, turn = 0, seed = 1) {
  const r = rng(`rose-${seed}`);
  for (let k = 0; k < 5; k++) {
    const i = [0, 2, 4, 1, 3][k];
    b.at(0, 0, turn + (i * TAU) / 5, 1, () => {
      const j = () => r.range(-0.03, 0.03);
      b.form(
        (c) =>
          through(c, [
            [0.1, -0.1, 1], [0.34, -0.36 + j()], [0.62, -0.52 + j()], [0.86, -0.46 + j()], [1.0 + j(), -0.26], [0.97, -0.1], [0.87, 0.0, 0.0],
            [0.97, 0.1], [1.0 + j(), 0.26], [0.86, 0.46 + j()], [0.62, 0.52 + j()], [0.34, 0.36 + j()], [0.1, 0.1, 1],
          ]), // prettier-ignore
        { gap: 0.032 },
      );
      for (const [a, l] of [
        [-0.42, 0.62],
        [-0.22, 0.74],
        [0, 0.66],
        [0.22, 0.74],
        [0.42, 0.62],
      ])
        // prettier-ignore
        b.cut((c) => {
          c.moveTo(cos(a) * 0.3, sin(a) * 0.3);
          c.lineTo(cos(a * 0.96) * l, sin(a * 0.96) * l);
        }, 0.03);
    });
  }
  b.form((c) => disc(c, 0, 0, 0.25), { gap: 0.035 });
  b.hole((c) => {
    for (let i = 0; i < 9; i++) disc(c, cos((i / 9) * TAU) * 0.165, sin((i / 9) * TAU) * 0.165, 0.032);
    disc(c, 0, 0, 0.05);
  });
}
/** A stem that ends in a curl. */
function tendril(b, pts, { r0 = 0.05, r1 = 0.03, curl = 1, size = 0.16 } = {}) {
  const [x, y] = pts.at(-1),
    [px, py] = pts.at(-2),
    a0 = atan2(y - py, x - px),
    out = pts.map(([X, Y], i) => [X, Y, lerp(r0, r1, i / (pts.length + 8))]);
  const cx = x - sin(a0) * size * curl,
    cy = y + cos(a0) * size * curl;
  for (let i = 1; i <= 9; i++) {
    const a = a0 - (PI / 2) * curl + i * 0.62 * curl,
      q = size * (1 - i * 0.082);
    out.push([cx + cos(a) * q, cy + sin(a) * q, lerp(r0, r1, (i + pts.length) / (pts.length + 8)) * (1 - i * 0.035)]);
  }
  b.form((c) => limb(c, out, 5), { gap: 0.017 });
  b.form((c) => disc(c, out.at(-1)[0], out.at(-1)[1], r1 * 1.55), { gap: 0.012 });
}
function spray(b, seed) {
  // a rose between two pairs of leaves; curls fill the corners
  for (const s of [-1, 1]) {
    b.at(0, 0, 0, [s, 1], () => {
      tendril(b, [[0.2, 0.1], [0.7, 0.42], [1.15, 0.5]], { curl: -1, size: 0.17 }); // prettier-ignore
      tendril(b, [[0.2, -0.1], [0.72, -0.36], [1.22, -0.5]], { curl: 1, size: 0.15 }); // prettier-ignore
      b.at(0.3, 0.02, 0.03, 1.22, () => leaf(b, { wide: 0.25, bend: 0.13, lobes: 5, seed: seed + s }));
      b.at(0.18, 0.2, 0.92, 0.58, () => leaf(b, { wide: 0.3, bend: -0.22, lobes: 3, seed: seed + 3 }));
      b.at(0.18, -0.2, -0.92, 0.58, () => leaf(b, { wide: 0.3, bend: 0.22, lobes: 3, seed: seed + 4 }));
    });
  }
  b.at(0, 0, 0, 0.47, () => rose(b, PI / 2 + 0.1 * seed, seed));
}
/** A spruce with a white shoulder on every branch. */
function spruce(b, x, y, h, snow = true) {
  const n = 4;
  for (let i = 0; i < n; i++) {
    const y0 = y + (h * (i * 0.86)) / n,
      w = h * 0.25 * (1 - i / (n + 0.6)),
      top = y + h * min(1, (i + 2.1) / n);
    b.form((c) => {
      c.moveTo(x, top);
      c.quadraticCurveTo(x + w * 0.35, lerp(y0, top, 0.4), x + w, y0 + h * 0.02);
      c.quadraticCurveTo(x + w * 0.5, y0 - h * 0.035, x, y0 + h * 0.03);
      c.quadraticCurveTo(x - w * 0.5, y0 - h * 0.035, x - w, y0 + h * 0.02);
      c.quadraticCurveTo(x - w * 0.35, lerp(y0, top, 0.4), x, top);
      c.closePath();
    }, { gap: 0.012 }); // prettier-ignore
    if (snow)
      b.paint((c) => {
        c.moveTo(x, top);
        c.quadraticCurveTo(x - w * 0.35, lerp(y0, top, 0.4), x - w, y0 + h * 0.02);
        c.quadraticCurveTo(x - w * 0.42, y0 + h * 0.06, x - w * 0.1, y0 + h * 0.14);
        c.closePath();
      }, 'white');
  }
}
const ground = (b, pts) => b.form((c) => through(c, pts));

// ---- the pictures. The origin is the middle of the panel; it is 5.2 wide and 1.66 high, notched at the corners -----------------------
const FLOOR = -0.8;
function dome(b) {
  // low hills, then what stands behind the Dome: a crescent of glass, blocks, the Tower
  b.form((c) => through(c, [[-2.6, FLOOR, 1], [-2.6, -0.5, 1], [-2.0, -0.34], [-1.3, -0.42], [0, -0.3], [1.4, -0.42], [2.1, -0.3], [2.6, -0.42, 1], [2.6, FLOOR, 1]])); // prettier-ignore
  const block = (x0, x1, y1, nx, ny, top = null) => {
    b.form((c) => {
      c.moveTo(x0, -0.5);
      c.lineTo(x1, -0.5);
      c.lineTo(x1, y1);
      top ? top(c) : c.lineTo(x0, y1);
      c.closePath();
    });
    for (let i = 1; i < nx; i++)
      b.cut((c) => {
        c.moveTo(lerp(x0, x1, i / nx), -0.4);
        c.lineTo(lerp(x0, x1, i / nx), y1 - 0.08);
      }, 0.013);
    for (let j = 1; j < ny; j++)
      b.cut((c) => {
        c.moveTo(x0 + 0.03, lerp(-0.36, y1 - 0.06, j / ny));
        c.lineTo(x1 - 0.03, lerp(-0.36, y1 - 0.06, j / ny));
      }, 0.011);
  };
  block(0.62, 0.94, 0.42, 3, 6);
  block(1.62, 1.94, 0.3, 3, 5);
  block(1.02, 1.5, 0.66, 5, 9, (c) => c.quadraticCurveTo(1.3, 0.76, 1.02, 0.6));
  block(-0.5, -0.2, 0.36, 3, 5);
  block(-0.12, 0.18, 0.54, 3, 7);
  block(1.98, 2.24, 0.12, 2, 4);
  // the Tower
  b.form((c) => {
    c.moveTo(-1.14, FLOOR + 0.2);
    c.quadraticCurveTo(-1.07, -0.2, -1.065, 0.42);
    c.lineTo(-0.955, 0.42);
    c.quadraticCurveTo(-0.95, -0.2, -0.88, FLOOR + 0.2);
    c.closePath();
  });
  b.form((c) => through(c, [[-1.25, 0.5, 1], [-1.12, 0.38], [-0.9, 0.38], [-0.77, 0.5, 1], [-0.8, 0.58, 1], [-1.22, 0.58, 1]]), { paint: 'red' }); // prettier-ignore
  b.form((c) => box(c, -1.16, 0.595, -0.86, 0.645));
  b.form((c) => through(c, [[-1.1, 0.655, 1], [-0.92, 0.655, 1], [-0.96, 0.72], [-1.06, 0.72]]), { paint: 'red' }); // prettier-ignore
  b.form((c) => limb(c, [[-1.01, 0.72, 0.014], [-1.01, 0.81, 0.009]]), { gap: 0.01 }); // prettier-ignore
  // the Dome: walls, the saddle of the roof with snow on it, and the band along its edge
  const R = 1.36,
    X = 0.28,
    rim = (t) => -0.3 + 0.36 * t * t, //   t: -1 .. 1 across the front: high at both ends, low over the doors
    far = (t) => 0.1 - 0.05 * t * t;
  b.form((c) => {
    c.moveTo(X - R * 0.95, FLOOR + 0.08);
    c.lineTo(X + R * 0.95, FLOOR + 0.08);
    for (let t = 1; t >= -1.001; t -= 0.1) c.lineTo(X + t * R, rim(t));
    c.closePath();
  });
  for (let i = -8; i <= 8; i++)
    b.cut((c) => {
      const t = sin((i / 9) * 1.45);
      c.moveTo(X + t * R * 0.955, FLOOR + 0.24);
      c.lineTo(X + t * R * 0.995, rim(t) - 0.09);
    }, 0.014);
  b.form((c) => {
    for (let t = -1; t <= 1.001; t += 0.1) (t === -1 ? c.moveTo : c.lineTo).call(c, X + t * R, rim(t) + 0.035);
    for (let t = 1; t >= -1.001; t -= 0.1) c.lineTo(X + t * R * 0.985, far(t));
    c.closePath();
  }, { paint: 'white' }); // prettier-ignore
  for (const k of [0.34, 0.67])
    b.cut((c) => {
      for (let t = -0.95; t <= 0.951; t += 0.1) (t === -0.95 ? c.moveTo : c.lineTo).call(c, X + t * R, lerp(rim(t), far(t), k + 0.02));
    }, 0.012);
  b.form((c) => {
    for (let t = -1.02; t <= 1.021; t += 0.102) (t === -1.02 ? c.moveTo : c.lineTo).call(c, X + t * R, rim(t) + 0.045);
    for (let t = 1.02; t >= -1.021; t -= 0.102) c.lineTo(X + t * R, rim(t) - 0.05);
    c.closePath();
  }, { paint: 'red' }); // prettier-ignore
  b.form((c) => box(c, X - R * 0.97, FLOOR + 0.06, X + R * 0.97, FLOOR + 0.2), { paint: 'gold' });
  for (let i = -9; i <= 9; i++)
    b.cut((c) => {
      const x = X + sin((i / 10) * 1.45) * R * 0.97;
      c.moveTo(x, FLOOR + 0.09);
      c.lineTo(x, FLOOR + 0.18);
    }, 0.016);
  // snow before it, and trees at both ends
  ground(b, [[-2.6, FLOOR - 0.06, 1], [-2.6, -0.62, 1], [-2.0, -0.6], [-1.2, -0.68], [0.2, -0.735], [1.6, -0.68], [2.2, -0.6], [2.6, -0.64, 1], [2.6, FLOOR - 0.06, 1]]); // prettier-ignore
  spruce(b, -2.12, -0.68, 0.98);
  spruce(b, -1.68, -0.72, 0.66);
  spruce(b, 2.12, -0.7, 0.8);
  spruce(b, 1.8, -0.74, 0.5);
  stars(b, [[-2.0, 0.55, 0.055], [-1.55, 0.3, 0.04], [-0.55, 0.62, 0.045], [0.42, 0.66, 0.05], [1.9, 0.6, 0.055], [2.3, 0.38, 0.035], [-0.62, 0.26, 0.032]]); // prettier-ignore
}
/** Snowflakes: six short strokes. */
function stars(b, list) {
  for (const [x, y, r] of list)
    b.form((c) => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * PI + x;
        limb(c, [[x - cos(a) * r, y - sin(a) * r, r * 0.24], [x + cos(a) * r, y + sin(a) * r, r * 0.24]], 1); // prettier-ignore
      }
    }, { paint: 'white', gap: 0.01 }); // prettier-ignore
}

/** One horse at full gallop, to the right. About 2.7 long, 1.5 high, hooves near y = 0. */
function horse(b, { near = 0, paint = null } = {}) {
  const hind = [
      [[-0.62, 0.86, 0.17], [-0.5, 0.64, 0.115], [-0.78, 0.47, 0.058], [-1.02, 0.24, 0.036], [-1.1, 0.17, 0.034]], // prettier-ignore
      [[-0.66, 0.84, 0.19], [-0.66, 0.63, 0.125], [-1.0, 0.54, 0.062], [-1.3, 0.38, 0.037], [-1.4, 0.35, 0.034]], // prettier-ignore
    ],
    fore = [
      [[0.44, 0.74, 0.13], [0.64, 0.6, 0.085], [1.0, 0.64, 0.05], [1.26, 0.52, 0.032], [1.34, 0.46, 0.032]], // prettier-ignore
      [[0.4, 0.76, 0.15], [0.5, 0.58, 0.095], [0.8, 0.44, 0.053], [0.66, 0.2, 0.034], [0.6, 0.12, 0.034]], // prettier-ignore
    ];
  const hoof = (pts) => {
    const [x, y] = pts.at(-1),
      [px, py] = pts.at(-2),
      a = atan2(y - py, x - px);
    b.at(x, y, a, 1, () => b.form((c) => through(c, [[-0.02, -0.04, 1], [0.085, -0.062, 1], [0.085, 0.052, 1], [-0.02, 0.04, 1]]), { gap: 0.012 })); // prettier-ignore
  };
  const tail = (y, s) =>
    b.form(
      (c) => limb(c, [[-0.8, 0.93, 0.045], [-0.98, 1.0 + y * 0.3, 0.06 * s], [-1.22, 0.98 + y, 0.065 * s], [-1.5, 1.02 + y * 1.3, 0.04 * s], [-1.7, 0.96 + y * 1.6, 0.008]]), // prettier-ignore
      { gap: 0.012 },
    );
  tail(-0.12, 0.9);
  for (const l of [hind[0], fore[0]]) {
    b.form((c) => limb(c, l), { paint });
    hoof(l);
  }
  tail(0.1, 1);
  tail(0.0, 0.8);
  // body, neck and head in one line
  b.form(
    (c) =>
      through(c, [
        [1.33, 1.13], [1.285, 1.205], [1.17, 1.33], [1.07, 1.425], [1.035, 1.53, 1], [0.975, 1.44], [0.82, 1.4], [0.6, 1.25], [0.36, 1.08], [0.18, 1.0],
        [-0.12, 0.965], [-0.36, 1.0], [-0.58, 1.05], [-0.76, 0.98], [-0.87, 0.82], [-0.85, 0.66], [-0.66, 0.58], [-0.42, 0.65], [-0.12, 0.6], [0.2, 0.565],
        [0.44, 0.57], [0.6, 0.68], [0.7, 0.86], [0.84, 1.03], [0.97, 1.13], [1.06, 1.09], [1.18, 1.05], [1.27, 1.045],
      ]), // prettier-ignore
    { paint },
  );
  for (const l of [hind[1], fore[1]]) {
    // the near legs belong to the body: no cut where they join it
    b.form((c) => limb(c, l.slice(1)), { paint });
    b.form((c) => disc(c, l[1][0] + (l === hind[1] ? 0.05 : -0.05), l[1][1] + 0.1, l[1][2] * 0.95), { paint, gap: 0 });
    hoof(l);
  }
  // muscles, cheek, eye, nostril
  b.cut((c) => through(c, [[-0.42, 0.68], [-0.4, 0.8], [-0.5, 0.92]], false), 0.018); // prettier-ignore
  b.cut((c) => through(c, [[0.42, 0.98], [0.3, 0.84], [0.36, 0.68]], false), 0.018); // prettier-ignore
  b.cut((c) => through(c, [[0.62, 0.74], [0.52, 0.86], [0.56, 1.0]], false), 0.014); // prettier-ignore
  b.cut((c) => through(c, [[-0.2, 0.64], [0.0, 0.68], [0.2, 0.64]], false), 0.012); // prettier-ignore
  b.cut((c) => through(c, [[1.04, 1.3], [1.0, 1.2], [1.06, 1.13]], false), 0.016); // prettier-ignore
  b.hole((c) => {
    disc(c, 1.13, 1.275, 0.021);
    disc(c, 1.285, 1.125, 0.014);
  });
  // the mane streams back in locks
  const r = rng(`mane-${near}`);
  for (let i = 0; i < 8; i++) {
    const t = i / 7,
      x = lerp(0.34, 1.02, t),
      y = lerp(1.08, 1.45, t ** 0.8),
      l = r.range(0.24, 0.34);
    b.form((c) => through(c, [[x + 0.075, y - 0.02, 1], [x - 0.02, y + 0.075], [x - l * 0.6, y + 0.1 + r.range(-0.02, 0.05)], [x - l, y + 0.09 + r.range(-0.05, 0.06), 1], [x - l * 0.55, y + 0.0], [x - 0.06, y - 0.065]]), { gap: 0.011 }); // prettier-ignore
  }
  b.form((c) => through(c, [[1.05, 1.45, 1], [1.11, 1.4], [1.16, 1.3], [1.1, 1.33], [1.02, 1.39]]), { gap: 0.01 }); // prettier-ignore
}
function horses(b) {
  // foothills, and dust
  b.form((c) => through(c, [[-2.6, FLOOR, 1], [-2.6, -0.12, 1], [-2.1, 0.1], [-1.5, -0.08], [-0.8, 0.16], [0.2, -0.1], [1.0, 0.12], [1.8, -0.06], [2.6, 0.08, 1], [2.6, FLOOR, 1]])); // prettier-ignore
  ground(b, [[-2.6, FLOOR - 0.06, 1], [-2.6, -0.5, 1], [-1.6, -0.42], [-0.6, -0.5], [0.6, -0.44], [1.8, -0.52], [2.6, -0.46, 1], [2.6, FLOOR - 0.06, 1]]); // prettier-ignore
  b.at(1.12, -0.72, -0.01, 0.86, () => horse(b, { near: 2 }));
  b.at(-1.17, -0.66, 0.03, 0.8, () => horse(b, { near: 1, paint: 'white' }));
  // grass and flying clods
  for (const [x, s] of [[-2.3, 1], [-1.95, 0.8], [-0.15, 0.9], [0.12, 0.7], [2.28, 1], [2.05, 0.7]]) // prettier-ignore
    for (let i = -1; i <= 1; i++)
      b.form((c) => through(c, [[x + i * 0.05 - 0.02, FLOOR, 1], [x + i * 0.09 * s, FLOOR + 0.16 * s], [x + i * 0.17 * s, FLOOR + 0.27 * s, 1], [x + i * 0.12 * s + 0.02, FLOOR + 0.13 * s], [x + i * 0.05 + 0.03, FLOOR, 1]]), { gap: 0.01 }); // prettier-ignore
}

/** One of our two white bears, a hat on its head and a cloth round its neck, and a paw in the air. Feet at y = 0, about 1.5 high. */
function bear(b, { bow = false } = {}) {
  const paint = 'white';
  // arms behind, legs, body
  b.form((c) => limb(c, [[-0.24, 0.72, 0.09], [-0.42, 0.56, 0.085], [-0.34, 0.4, 0.08]]), { paint }); // prettier-ignore
  for (const s of [-1, 1]) {
    b.form((c) => limb(c, [[s * 0.15, 0.34, 0.14], [s * 0.17, 0.12, 0.12]]), { paint }); // prettier-ignore
    b.form((c) => through(c, [[s * 0.04, 0.02, 1], [s * 0.05, 0.12], [s * 0.18, 0.15], [s * 0.32, 0.09], [s * 0.34, 0.01, 1]]), { paint }); // prettier-ignore
  }
  b.form((c) => c.ellipse(0, 0.52, 0.315, 0.33, 0, 0, TAU), { paint });
  b.form((c) => through(c, [[-0.25, 0.8, 1], [-0.32, 0.62], [-0.3, 0.42], [-0.14, 0.36, 1], [-0.1, 0.56], [-0.05, 0.8, 1]]), {}); // prettier-ignore
  b.form((c) => through(c, [[0.25, 0.8, 1], [0.32, 0.62], [0.3, 0.42], [0.14, 0.36, 1], [0.1, 0.56], [0.05, 0.8, 1]]), {}); // prettier-ignore
  // the raised arm
  b.form((c) => limb(c, [[0.24, 0.74, 0.1], [0.44, 0.88, 0.085], [0.5, 1.12, 0.08]]), { paint }); // prettier-ignore
  b.form((c) => c.ellipse(0.51, 1.17, 0.105, 0.115, -0.2, 0, TAU), { paint });
  b.hole((c) => {
    disc(c, 0.51, 1.145, 0.036, 0.8);
    for (const [x, y] of [[0.455, 1.205], [0.51, 1.225], [0.562, 1.205]]) disc(c, x, y, 0.017); // prettier-ignore
  });
  // head: ears, face, muzzle
  for (const s of [-1, 1]) {
    b.form((c) => disc(c, s * 0.24, 1.17, 0.085), { paint });
    b.hole((c) => disc(c, s * 0.245, 1.17, 0.036));
  }
  b.form((c) => c.ellipse(0, 1.02, 0.29, 0.25, 0, 0, TAU), { paint });
  b.form((c) => c.ellipse(0, 0.94, 0.14, 0.105, 0, 0, TAU), { paint, gap: 0.012 });
  b.hole((c) => {
    c.ellipse(0, 0.985, 0.058, 0.042, 0, 0, TAU);
    disc(c, -0.12, 1.08, 0.036);
    disc(c, 0.12, 1.08, 0.036);
  });
  b.cut((c) => through(c, [[-0.075, 0.905], [-0.035, 0.878], [0.035, 0.878], [0.075, 0.905]], false), 0.018); // prettier-ignore
  // the cloth
  b.form((c) => through(c, [[-0.2, 0.83, 1], [0, 0.785], [0.2, 0.83, 1], [0.17, 0.76], [0.02, 0.6, 1], [-0.15, 0.755]]), { paint: 'red' }); // prettier-ignore
  // the hat
  b.at(0.0, 1.2, bow ? -0.08 : 0.1, 1, () => {
    b.form((c) => through(c, [[-0.19, 0.03, 1], [-0.17, 0.2], [-0.1, 0.27], [0, 0.225], [0.1, 0.27], [0.17, 0.2], [0.19, 0.03, 1]]), { paint: 'white' }); // prettier-ignore
    b.form((c) => box(c, -0.192, 0.045, 0.192, 0.09), { paint: 'red', gap: 0.01 });
    b.form((c) => through(c, [[-0.42, 0.12, 1], [-0.34, 0.03], [-0.15, -0.03], [0.15, -0.03], [0.34, 0.03], [0.42, 0.12, 1], [0.3, 0.065], [0.12, 0.045], [-0.12, 0.045], [-0.3, 0.065]]), { paint: 'white' }); // prettier-ignore
  });
}
function bears(b) {
  // rays behind them, as on a poster
  for (let i = -9; i <= 9; i++) {
    const a = PI / 2 + i * 0.168,
      w = 0.052;
    b.form((c) => {
      c.moveTo(cos(a) * 0.55, FLOOR + sin(a) * 0.55);
      c.lineTo(cos(a - w) * 3.4, FLOOR + sin(a - w) * 3.4);
      c.lineTo(cos(a + w) * 3.4, FLOOR + sin(a + w) * 3.4);
      c.closePath();
    });
  }
  ground(b, [[-2.6, FLOOR - 0.06, 1], [-2.6, -0.6, 1], [-1.5, -0.56], [0, -0.64], [1.5, -0.56], [2.6, -0.6, 1], [2.6, FLOOR - 0.06, 1]]); // prettier-ignore
  b.at(-0.74, -0.72, 0, [-1, 1], () => bear(b, { bow: true }));
  b.at(0.74, -0.72, 0, 1, () => bear(b));
  spruce(b, -2.2, -0.7, 0.86);
  spruce(b, 2.2, -0.7, 0.86);
  spruce(b, -1.8, -0.72, 0.5);
  spruce(b, 1.8, -0.72, 0.5);
}

function wheel(b) {
  const X = -0.35,
    Y = 0.0,
    Q = 0.62,
    N = 12;
  ground(b, [[-2.6, FLOOR - 0.06, 1], [-2.6, -0.66, 1], [-1, -0.68], [1, -0.64], [2.6, -0.68, 1], [2.6, FLOOR - 0.06, 1]]); // prettier-ignore
  // legs, rims, spokes, gondolas
  for (const s of [-1, 1]) b.form((c) => limb(c, [[X, Y, 0.03], [X + s * 0.4, -0.7, 0.036]], 1)); // prettier-ignore
  const ring = (r, w, o) =>
    b.form((c) => {
      disc(c, X, Y, r + w);
      c.moveTo(X + r - w, Y);
      c.ellipse(X, Y, r - w, r - w, 0, 0, -TAU, true);
    }, o); // prettier-ignore
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU;
    b.form((c) => limb(c, [[X, Y, 0.012], [X + cos(a) * Q, Y + sin(a) * Q, 0.012]], 1), { gap: 0.008 }); // prettier-ignore
  }
  ring(Q * 0.55, 0.016, { gap: 0.008 });
  ring(Q, 0.03, { gap: 0.014 });
  b.form((c) => disc(c, X, Y, 0.09), { paint: 'gold' });
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU,
      x = X + cos(a) * Q,
      y = Y + sin(a) * Q;
    b.form((c) => through(c, [[x - 0.075, y - 0.02, 1], [x, y + 0.055], [x + 0.075, y - 0.02, 1], [x + 0.05, y - 0.1], [x - 0.05, y - 0.1]]), { paint: i % 2 ? 'red' : 'white', gap: 0.012 }); // prettier-ignore
  }
  tent(b, 1.42, -0.68, 1.02, 0.98, 7);
  tent(b, -1.72, -0.7, 0.74, 0.74, 5);
  // a balloon over it all
  b.at(2.22, 0.36, 0.06, 1, () => {
    b.form((c) => through(c, [[-0.07, -0.26, 1], [-0.25, 0.0], [-0.2, 0.22], [0, 0.31], [0.2, 0.22], [0.25, 0.0], [0.07, -0.26, 1]])); // prettier-ignore
    b.paint((c) => through(c, [[-0.03, -0.26, 1], [-0.1, 0.02], [-0.07, 0.24], [0, 0.31, 1], [0.07, 0.24], [0.1, 0.02], [0.03, -0.26, 1]]), 'red'); // prettier-ignore
    for (const s of [-1, 1]) b.cut((c) => through(c, [[s * 0.03, -0.25], [s * 0.1, 0.02], [s * 0.07, 0.24], [0, 0.31]], false), 0.013); // prettier-ignore
    b.form((c) => box(c, -0.05, -0.38, 0.05, -0.3), { gap: 0.01 });
  });
  stars(b, [[-2.2, 0.48, 0.05], [-1.35, 0.6, 0.04], [0.62, 0.52, 0.05], [0.9, 0.2, 0.035], [-1.5, 0.22, 0.035]]); // prettier-ignore
}
/** A round tent with a striped roof, a valance and a pennant. */
function tent(b, x, y, w, h, n) {
  const e = y + h * 0.42,
    top = y + h;
  for (let i = 0; i < n; i++) {
    const a = lerp(-1, 1, i / n) * w * 0.44,
      d = lerp(-1, 1, (i + 1) / n) * w * 0.44;
    b.form((c) => box(c, x + a, y, x + d, e), { paint: i % 2 ? 'white' : null, gap: 0.009 });
  }
  for (let i = 0; i < n; i++) {
    const a = lerp(-1, 1, i / n) * w * 0.52,
      d = lerp(-1, 1, (i + 1) / n) * w * 0.52;
    b.form(
      (c) => {
        c.moveTo(x, top);
        c.quadraticCurveTo(x + a * 0.42, lerp(top, e, 0.62), x + a, e);
        c.quadraticCurveTo(x + (a + d) / 2, e - w * 0.09, x + d, e);
        c.quadraticCurveTo(x + d * 0.42, lerp(top, e, 0.62), x, top);
        c.closePath();
      },
      { paint: i % 2 ? 'white' : 'red', gap: 0.01 },
    );
  }
  b.form((c) => limb(c, [[x, top - 0.01, 0.012], [x, top + 0.2, 0.009]], 1), { gap: 0.008 }); // prettier-ignore
  b.form((c) => through(c, [[x + 0.01, top + 0.2, 1], [x + 0.12, top + 0.17], [x + 0.24, top + 0.16, 1], [x + 0.11, top + 0.12], [x + 0.01, top + 0.09, 1]]), { paint: 'red', gap: 0.008 }); // prettier-ignore
}

function mountains(b) {
  // the sun goes down behind the front range
  b.form((c) => disc(c, 1.12, 0.3, 0.27), { paint: 'gold' });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.1;
    b.form((c) => limb(c, [[1.12 + cos(a) * 0.33, 0.3 + sin(a) * 0.33, 0.017], [1.12 + cos(a) * (i % 2 ? 0.43 : 0.5), 0.3 + sin(a) * (i % 2 ? 0.43 : 0.5), 0.006]], 1), { gap: 0.009 }); // prettier-ignore
  }
  const peak = (pts, caps, strata) => {
    b.form((c) => {
      c.moveTo(...pts[0]);
      for (const p of pts) c.lineTo(...p);
      c.closePath();
    });
    for (const s of strata) b.cut((c) => s.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))), 0.016);
    for (const s of caps)
      b.paint((c) => {
        s.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
      }, 'white');
  };
  peak(
    [[0.7, -0.6], [1.35, -0.02], [1.6, 0.1], [1.78, 0.36], [1.9, 0.3], [2.12, 0.52], [2.3, 0.3], [2.6, 0.12], [2.6, -0.6]], // prettier-ignore
    [[[1.6, 0.1], [1.78, 0.36], [1.9, 0.3], [2.12, 0.52], [2.3, 0.3], [2.6, 0.12], [2.6, -0.06], [2.3, 0.1], [2.2, 0.02], [2.05, 0.18], [1.92, 0.02], [1.8, 0.12]]], // prettier-ignore
    [[[2.12, 0.5], [2.02, 0.2], [2.14, -0.1], [2.0, -0.36]], [[1.78, 0.34], [1.74, 0.05], [1.6, -0.2]], [[2.3, 0.28], [2.42, 0.0], [2.38, -0.3]]], // prettier-ignore
  );
  peak(
    [[-2.6, -0.6], [-2.6, 0.22], [-2.34, 0.44], [-2.16, 0.34], [-1.92, 0.7], [-1.72, 0.44], [-1.5, 0.3], [-1.2, -0.06], [-0.6, -0.6]], // prettier-ignore
    [[[-2.6, 0.22], [-2.34, 0.44], [-2.16, 0.34], [-1.92, 0.7], [-1.72, 0.44], [-1.5, 0.3], [-1.36, 0.12], [-1.6, 0.14], [-1.76, 0.02], [-1.9, 0.26], [-2.04, 0.06], [-2.22, 0.18], [-2.4, 0.04], [-2.6, 0.1]]], // prettier-ignore
    [[[-1.92, 0.68], [-1.98, 0.3], [-1.82, 0.0], [-1.96, -0.36]], [[-2.34, 0.42], [-2.3, 0.1], [-2.44, -0.2]], [[-1.5, 0.28], [-1.56, 0.0], [-1.4, -0.3]]], // prettier-ignore
  );
  peak(
    [[-1.5, -0.6], [-0.98, 0.0], [-0.74, 0.16], [-0.5, 0.52], [-0.32, 0.6], [-0.18, 0.78], [0.02, 0.5], [0.2, 0.42], [0.46, 0.08], [0.78, -0.1], [1.3, -0.6]], // prettier-ignore
    [[[-0.74, 0.16], [-0.5, 0.52], [-0.32, 0.6], [-0.18, 0.78], [0.02, 0.5], [0.2, 0.42], [0.46, 0.08], [0.24, 0.16], [0.14, 0.02], [0.0, 0.24], [-0.14, 0.08], [-0.24, 0.3], [-0.4, 0.06], [-0.52, 0.2]]], // prettier-ignore
    [[[-0.18, 0.76], [-0.28, 0.36], [-0.1, 0.06], [-0.26, -0.3]], [[-0.5, 0.5], [-0.56, 0.16], [-0.76, -0.1]], [[0.02, 0.48], [0.16, 0.14], [0.1, -0.16], [0.26, -0.4]], [[0.3, 0.26], [0.5, -0.06], [0.48, -0.36]]], // prettier-ignore
  );
  ground(b, [[-2.6, FLOOR - 0.06, 1], [-2.6, -0.42, 1], [-1.8, -0.36], [-1.0, -0.5], [0, -0.42], [1, -0.52], [1.9, -0.4], [2.6, -0.46, 1], [2.6, FLOOR - 0.06, 1]]); // prettier-ignore
  const r = rng('front-range');
  for (let i = 0; i < 17; i++) {
    const x = -2.42 + (i / 16) * 4.84 + r.range(-0.06, 0.06);
    spruce(b, x, -0.72 + 0.05 * sin(i * 2.4), r.range(0.36, 0.66) * (abs(x) > 1.7 ? 1.18 : 0.86));
  }
  // geese
  for (const [x, y, s] of [[-0.86, 0.5, 1.1], [-1.06, 0.6, 0.9], [-0.64, 0.6, 0.9], [-1.24, 0.69, 0.75]]) // prettier-ignore
    b.form((c) => through(c, [[x - 0.09 * s, y + 0.035 * s, 1], [x - 0.04 * s, y + 0.03 * s], [x, y, 1], [x + 0.04 * s, y + 0.03 * s], [x + 0.09 * s, y + 0.035 * s, 1], [x + 0.035 * s, y - 0.004], [x, y - 0.03 * s], [x - 0.035 * s, y - 0.004]]), { gap: 0.009 }); // prettier-ignore
}

function hat(b) {
  // a lariat lies round it in loops
  const loop = (x, y, rx, ry, a, w) =>
    b.form((c) => {
      c.ellipse(x, y, rx + w, ry + w, a, 0, TAU);
      c.moveTo(x + cos(a) * (rx - w), y + sin(a) * (rx - w));
      c.ellipse(x, y, rx - w, ry - w, a, 0, -TAU, true);
    }); // prettier-ignore
  const twist = (x, y, rx, ry, a, n) => {
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU,
        u = cos(t) * rx,
        v = sin(t) * ry,
        X = x + u * cos(a) - v * sin(a),
        Y = y + u * sin(a) + v * cos(a),
        q = atan2(cos(t) * ry, -sin(t) * rx) + a + 0.9;
      b.cut((c) => {
        c.moveTo(X - cos(q) * 0.045, Y - sin(q) * 0.045);
        c.lineTo(X + cos(q) * 0.045, Y + sin(q) * 0.045);
      }, 0.013);
    }
  };
  for (const [x, y, rx, ry, a] of [
    [0.0, -0.28, 1.62, 0.4, 0.03],
    [0.05, -0.2, 1.42, 0.36, -0.05],
  ]) {
    // prettier-ignore
    loop(x, y, rx, ry, a, 0.036);
    twist(x, y, rx, ry, a, 96);
  }
  // crown with its two dents, band, and the brim that curls up at both sides
  b.form((c) => through(c, [[-0.62, -0.16, 1], [-0.6, 0.18], [-0.5, 0.52], [-0.3, 0.7], [-0.08, 0.63], [0.08, 0.63], [0.3, 0.7], [0.5, 0.52], [0.6, 0.18], [0.62, -0.16, 1]]), { paint: 'white' }); // prettier-ignore
  b.cut((c) => through(c, [[-0.08, 0.62], [-0.15, 0.42], [-0.1, 0.2]], false), 0.02); // prettier-ignore
  b.cut((c) => through(c, [[0.08, 0.62], [0.15, 0.42], [0.1, 0.2]], false), 0.02); // prettier-ignore
  b.cut((c) => through(c, [[-0.36, 0.62], [-0.42, 0.36], [-0.38, 0.12]], false), 0.014); // prettier-ignore
  b.cut((c) => through(c, [[0.36, 0.62], [0.42, 0.36], [0.38, 0.12]], false), 0.014); // prettier-ignore
  b.form((c) => through(c, [[-0.63, -0.17, 1], [0, -0.24], [0.63, -0.17, 1], [0.62, -0.02, 1], [0, -0.085], [-0.62, -0.02, 1]]), { paint: 'red' }); // prettier-ignore
  b.form((c) => box(c, 0.3, -0.21, 0.46, -0.035), { paint: 'gold' });
  b.hole((c) => box(c, 0.345, -0.165, 0.415, -0.08));
  b.form((c) => through(c, [[-1.36, 0.12, 1], [-1.2, -0.12], [-0.8, -0.32], [-0.3, -0.42], [0.3, -0.42], [0.8, -0.32], [1.2, -0.12], [1.36, 0.12, 1], [1.12, 0.02], [0.8, -0.1], [0.4, -0.2], [0, -0.225], [-0.4, -0.2], [-0.8, -0.1], [-1.12, 0.02]]), { paint: 'white' }); // prettier-ignore
  b.cut((c) => through(c, [[-1.2, -0.05], [-0.8, -0.235], [-0.3, -0.34], [0.3, -0.34], [0.8, -0.235], [1.2, -0.05]], false), 0.012); // prettier-ignore
  // a horseshoe on either side, open side up, so that the luck stays in
  for (const s of [-1, 1])
    b.at(s * 2.02, 0.12, s * 0.12, 1, () => {
      const pts = (r) => Array.from({ length: 15 }, (_, i) => { const a = PI * 0.74 + (i / 14) * PI * 1.52; return [cos(a) * r * 0.88, sin(a) * r + 0.02]; }); // prettier-ignore
      b.form((c) => {
        const o = pts(0.38),
          i = pts(0.225).reverse();
        o.forEach((p, k) => (k ? c.lineTo(...p) : c.moveTo(...p)));
        i.forEach((p) => c.lineTo(...p));
        c.closePath();
      }); // prettier-ignore
      b.hole((c) => pts(0.305).forEach(([x, y], i) => i % 2 && disc(c, x, y, 0.022)));
    });
  for (const s of [-1, 1]) b.at(s * 1.72, -0.62, s > 0 ? 0.12 : PI - 0.12, [0.62, s], () => leaf(b, { wide: 0.2, bend: 0.12, lobes: 4 }));
}

/** The river runs round the back, behind the key. Drawn from its middle, 8 wide. */
function river(b) {
  // water: long lines that never quite touch
  const r = rng('bow');
  b.form((c) => through(c, [[-3.9, FLOOR, 1], [-3.9, 0.1, 1], [-3.0, 0.2], [-2.0, 0.02], [-1, 0.12], [0, 0.0], [1, 0.12], [2, 0.0], [3.1, 0.18], [3.9, 0.08, 1], [3.9, FLOOR, 1]])); // prettier-ignore
  for (let j = 0; j < 8; j++) {
    const y = -0.72 + j * 0.098;
    let x = -3.85 + r.range(0, 0.4);
    while (x < 3.8) {
      const l = r.range(0.5, 1.3);
      b.cut((c) => {
        for (let t = 0; t <= 1.001; t += 0.1) {
          const X = min(3.86, x + l * t);
          c[t ? 'lineTo' : 'moveTo'](X, y + 0.032 * sin(X * 3.1 + j * 1.3));
        }
      }, r.range(0.014, 0.026)); // prettier-ignore
      x += l + r.range(0.08, 0.22);
    }
  }
  // the red bridge: a tube of crossing hoops
  b.at(2.18, 0.16, 0, 1, () => {
    const L = 1.45,
      H = 0.3,
      N = 7;
    b.form((c) => c.roundRect ? c.roundRect(-L, -0.17, 2 * L, H + 0.17, 0.12) : box(c, -L, -0.17, L, H), { paint: 'red' }); // prettier-ignore
    for (let i = -N; i <= N; i++)
      for (const s of [-1, 1])
        b.cut((c) => {
          const x = (i / N) * L;
          c.moveTo(clamp(x - s * 0.2, -L + 0.03, L - 0.03), -0.13);
          c.quadraticCurveTo(x, 0.06, clamp(x + s * 0.2, -L + 0.03, L - 0.03), H - 0.03);
        }, 0.034);
    b.form((c) => box(c, -L - 0.06, -0.21, L + 0.06, -0.15), { paint: 'white', gap: 0.012 });
  });
  // a trout has seen a fly
  b.at(-2.12, 0.18, 0.42, 1.32, () => trout(b));
  for (const [x, a, l] of [[-3.06, 2.5, 0.24], [-2.86, 2.0, 0.28], [-2.62, 1.6, 0.18], [-1.7, 0.9, 0.2], [-1.5, 0.6, 0.16]]) // prettier-ignore
    b.form((c) => limb(c, [[x, -0.1, 0.03], [x + cos(a) * l * 0.6, -0.1 + sin(a) * l * 0.8, 0.02], [x + cos(a) * l, -0.1 + sin(a) * l, 0.012]], 3), { gap: 0.01, paint: 'white' }); // prettier-ignore
  b.form((c) => { for (const [x, y] of [[-3.2, 0.24], [-2.8, 0.44], [-1.36, 0.2]]) disc(c, x, y, 0.024); }, { gap: 0.01, paint: 'white' }); // prettier-ignore
  // reeds
  for (const [x, h, k] of [
    [-3.72, 0.95, 0.06],
    [-3.6, 0.72, -0.05],
    [-3.5, 1.05, 0.08],
    [3.76, 0.8, -0.05],
    [-1.0, 0.72, 0.08],
    [-1.12, 0.5, -0.05],
  ]) {
    // prettier-ignore
    b.form((c) => limb(c, [[x, FLOOR + 0.12, 0.017], [x + k * 0.3, FLOOR + 0.12 + h * 0.6, 0.014], [x + k, FLOOR + 0.12 + h, 0.009]]), { gap: 0.01 }); // prettier-ignore
    b.form((c) => limb(c, [[x + k * 0.8, FLOOR + h * 0.92, 0.03], [x + k * 0.96, FLOOR + 0.1 + h, 0.03]], 2), { gap: 0.01 }); // prettier-ignore
  }
}
function trout(b) {
  b.form((c) => through(c, [[-0.52, 0.0, 1], [-0.8, 0.2, 1], [-0.74, 0.0], [-0.8, -0.18, 1]]), {}); // prettier-ignore
  b.form((c) => through(c, [[0.06, 0.15, 1], [-0.02, 0.29], [-0.16, 0.27, 1], [-0.2, 0.13, 1]]), { gap: 0.01 }); // prettier-ignore
  b.form((c) => through(c, [[0.62, 0.0], [0.5, 0.1], [0.2, 0.185], [-0.1, 0.165], [-0.4, 0.08], [-0.56, 0.055], [-0.56, -0.05], [-0.35, -0.095], [0, -0.17], [0.3, -0.16], [0.52, -0.08]])); // prettier-ignore
  b.form((c) => through(c, [[0.18, -0.1, 1], [0.02, -0.23], [-0.06, -0.21, 1], [0.05, -0.08, 1]]), { gap: 0.01 }); // prettier-ignore
  b.cut((c) => through(c, [[0.34, 0.145], [0.27, 0.0], [0.34, -0.13]], false), 0.018); // prettier-ignore
  b.cut((c) => through(c, [[0.24, 0.02], [-0.1, 0.03], [-0.5, 0.0]], false), 0.012); // prettier-ignore
  b.cut((c) => through(c, [[0.6, -0.015], [0.5, -0.03], [0.46, -0.05]], false), 0.013); // prettier-ignore
  b.hole((c) => {
    disc(c, 0.46, 0.045, 0.024);
    for (const [x, y] of [[0.16, 0.1], [0.05, 0.11], [-0.08, 0.1], [-0.2, 0.085], [-0.33, 0.06], [0.1, 0.055], [-0.14, 0.055]]) disc(c, x, y, 0.014); // prettier-ignore
  });
}

// ---- the belt --------------------------------------------------------------------------------------------------------------------
/** A ticket: its corners are bitten out. */
const ticket = (c, w, h, n) => {
  c.moveTo(-w + n, -h);
  c.lineTo(w - n, -h);
  c.ellipse(w, -h, n, n, 0, PI, PI / 2, true);
  c.lineTo(w, h - n);
  c.ellipse(w, h, n, n, 0, -PI / 2, -PI, true);
  c.lineTo(-w + n, h);
  c.ellipse(-w, h, n, n, 0, 0, -PI / 2, true);
  c.lineTo(-w, -h + n);
  c.ellipse(-w, -h, n, n, 0, PI / 2, 0, true);
  c.closePath();
};
/** What is where: { x, w: half the width, draw }. Panels are cut to their frame. */
const panel = (x, draw, w = PW) => ({ x, w: w + 0.2, panel: w, draw });
export const SCENES = [
  { id: 'dome', x: PANELS[0], draw: dome, w: PW },
  { id: 'horses', x: -PANELS[0], draw: horses, w: PW },
  { id: 'bears', x: PANELS[1], draw: bears, w: PW },
  { id: 'wheel', x: -PANELS[1], draw: wheel, w: PW },
  { id: 'mountains', x: PANELS[2], draw: mountains, w: PW },
  { id: 'hat', x: -PANELS[2], draw: hat, w: PW },
  { id: 'river', x: LONG / 2, draw: river, w: 3.9 },
];
const ITEMS = [
  ...SCENES.map((s) => panel(s.x, s.draw, s.w)),
  ...[-1, 1].flatMap((s) =>
    [(PANELS[0] + PANELS[1]) / 2, (PANELS[1] + PANELS[2]) / 2].map((x, i) => ({
      x: s * x,
      w: 1.9,
      draw: (b) => spray(b, s * (i + 1) + 5),
    })),
  ),
];

function drawItem(b, it) {
  const { c, m } = b;
  if (!it.panel) return it.draw(b);
  const w = it.panel;
  // the ground of a picture is matted, not woven
  m.beginPath();
  ticket(m, w + 0.05, PH + 0.05, NOTCH);
  m.fillStyle = '#000';
  m.fill();
  b.hole((q) => ticket(q, w + 0.02, PH + 0.02, NOTCH));
  for (const q of [c, m]) {
    q.save();
    q.beginPath();
    ticket(q, w - 0.02, PH - 0.02, NOTCH + 0.02);
    q.clip();
  }
  it.draw(b);
  for (const q of [c, m]) q.restore();
  // its frame: a cord of leather
  c.beginPath();
  ticket(c, w, PH, NOTCH);
  c.globalCompositeOperation = 'destination-out';
  c.lineWidth = 0.13;
  c.stroke();
  c.globalCompositeOperation = 'source-over';
  c.lineWidth = 0.075;
  c.stroke();
  m.beginPath();
  ticket(m, w, PH, NOTCH);
  m.strokeStyle = '#000';
  m.lineWidth = 0.13;
  m.stroke();
}

/** The basket stamp: straps that go over and under each other, aslant. Height 0..1. */
function weave(x, y) {
  const S = 0.215,
    k = 0.7071,
    u = ((x + y) * k) / S,
    v = ((y - x) * k) / S,
    i = Math.floor(u),
    j = Math.floor(v),
    fu = u - i,
    fv = v - j,
    [a, b] = (i + j) & 1 ? [fu, fv] : [fv, fu], // a along the strap that lies on top here, b across it
    over = sin(PI * clamp(a * 1.0)) ** 0.7,
    edge = smoothstep(0, 0.12, b) * smoothstep(1, 0.88, b),
    rib = 0.82 + 0.18 * cos((b - 0.5) * TAU * 3);
  return (0.15 + 0.85 * over) * edge * rib;
}

/** Draws one row of the belt. x0: where it begins. Returns [alpha of the forms, the marks]. */
function* drawRow(x0) {
  const c = paper(PXW, PXH),
    m = paper(PXW, PXH);
  m.fillStyle = '#00f'; // blue: woven, until something else is drawn there
  m.fillRect(0, 0, PXW, PXH);
  const b = new Bench(c, m),
    from = x0 - EDGE / UNIT,
    to = x0 + (PXW - EDGE) / UNIT;
  c.fillStyle = '#fff';
  for (const q of [c, m]) {
    q.setTransform(UNIT, 0, 0, -UNIT, EDGE - x0 * UNIT, PXH - LOW);
    q.save();
  }
  // the border: plain leather with one line of small shells
  m.fillStyle = '#000';
  for (const [y0, y1] of [
    [-0.2, 0.36],
    [HIGH - 0.36, HIGH + 0.2],
  ]) {
    // prettier-ignore
    m.beginPath();
    box(m, from - 1, y0, to + 1, y1);
    m.fill();
  }
  const SH = LONG / 384;
  for (let i = Math.floor(from / SH) - 1; i * SH < to + SH; i++)
    for (const s of [-1, 1]) {
      const x = (i + 0.5) * SH,
        y = MID + s * (MID - 0.245);
      b.form((q) => {
        q.moveTo(x - SH * 0.5, y);
        q.ellipse(x, y, SH * 0.5, 0.1, 0, PI, 0, s < 0);
        q.closePath();
      }, { gap: 0.013 }); // prettier-ignore
      b.hole((q) => disc(q, x, y - s * 0.022, 0.02));
    }
  yield;
  for (const y of [0.37, HIGH - 0.37]) b.form((q) => box(q, from - 1, y - 0.016, to + 1, y + 0.016), { gap: 0.012 });
  // outside of it the skin is left as it is, for the seam
  for (const [y0, y1] of [
    [-0.3, 0.215],
    [HIGH - 0.215, HIGH + 0.3],
  ])
    // prettier-ignore
    b.form((q) => box(q, from - 1, y0, to + 1, y1), { gap: 0.014 });
  for (const it of ITEMS)
    for (const turn of [-LONG, 0, LONG])
      if (it.x + turn + it.w > from && it.x + turn - it.w < to) {
        b.at(it.x + turn, MID, 0, 1, () => drawItem(b, it));
        yield;
      }
  const A = c.getImageData(0, 0, PXW, PXH).data,
    M = m.getImageData(0, 0, PXW, PXH).data;
  return [A, M];
}
/** From the drawing to the relief. */
export function* relief(A, M, x0) {
  const n = PXW * PXH,
    d = yield* edgeField(
      new Float32Array(n).map((_, i) => A[i * 4 + 3] / 255),
      PXW,
      PXH,
      72,
    ),
    h = new Float32Array(n);
  for (let y = 0, i = 0; y < PXH; y++) {
    if (!(y & 7)) yield;
    for (let x = 0; x < PXW; x++, i++) {
      const q = d[i] / UNIT,
        w = M[i * 4 + 2] / 255;
      if (q > 0) h[i] = 0.034 * (1 - Math.exp(-q / 0.026)) + 0.02 * (1 - Math.exp(-q / 0.14));
      else {
        const press = -0.036 * smoothstep(0, 0.022, -q); // matted
        const X = x0 + (x - EDGE) / UNIT,
          Y = (PXH - LOW - y - 0.5) / UNIT,
          woven = w > 0 ? 0.034 * weave(X, Y) * smoothstep(0.012, 0.09, -q) - 0.026 : 0;
        h[i] = lerp(press, woven, w);
      }
    }
  }
  // leather gives: no edge stays as sharp as the tool that pressed it
  for (const s of [1, PXW]) {
    const was = h.slice();
    for (let i = s; i < n - s; i++) h[i] = was[i] * 0.5 + (was[i - s] + was[i + s]) * 0.25;
    yield;
  }
  return h;
}
/** Where the dye has stayed: how much lower a place lies than what is round it. */
export function* hollows(h, w, hh) {
  const R = 5,
    a = new Float32Array(w * hh),
    b = new Float32Array(w * hh);
  for (let y = 0; y < hh; y++) {
    let s = 0;
    const o = y * w;
    for (let x = -R; x <= R; x++) s += h[o + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      a[o + x] = s / (2 * R + 1);
      s += h[o + min(w - 1, x + R + 1)] - h[o + max(0, x - R)];
    }
  }
  for (let x = 0; x < w; x++) {
    if (!(x & 63)) yield;
    let s = 0;
    for (let y = -R; y <= R; y++) s += a[clamp(y, 0, hh - 1) * w + x];
    for (let y = 0; y < hh; y++) {
      b[y * w + x] = clamp((s / (2 * R + 1) - h[y * w + x]) * 14 + smoothstep(-0.004, -0.032, h[y * w + x]) * 0.86);
      s += a[min(hh - 1, y + R + 1) * w + x] - a[max(0, y - R) * w + x];
    }
  }
  return b;
}

/** The right half of what is chased into the silver of the buckle: scrolls of acanthus round a turquoise. x from the middle, y up from the middle, `unit` pixels per unit.
 *  Returns how much of each pixel is covered. */
export function scrollwork(w, h, unit) {
  const c = paper(w, h),
    b = new Bench(c, paper(w, h));
  c.fillStyle = '#fff';
  for (const q of [b.c, b.m]) q.setTransform(unit, 0, 0, -unit, 0, h / 2);
  /** A leaf like a flame, licking to one side. */
  const flame = (x, y, turn, size, side = 1) =>
    b.at(x, y, turn, [size, size * side], () => {
      b.form((q) => through(q, [[0, -0.13, 1], [0.32, -0.27], [0.72, -0.16], [1, 0.24, 1], [0.66, 0.13], [0.3, 0.16], [0, 0.13, 1]]), { gap: 0.05 }); // prettier-ignore
      b.cut((q) => {
        q.moveTo(0.1, 0);
        q.quadraticCurveTo(0.5, -0.1, 0.78, 0.08);
      }, 0.055);
    });
  /** A stem that rolls itself up round a bud, with flames along its back. It begins at `from`, on a circle round x, y. */
  const scroll = (x, y, r, from, way, { turns = 1.35, leaves = 5, reach = 1 } = {}) => {
    const at = (t) => {
      const a = from + way * turns * TAU * t,
        q = r * (1 - 0.74 * t ** 0.85);
      return [x + cos(a) * q, y + sin(a) * q, a];
    };
    for (let i = leaves; i > 0; i--) {
      const [px, py, a] = at((i / (leaves + 0.6)) * (0.8 / turns));
      flame(px + cos(a) * r * 0.06, py + sin(a) * r * 0.06, a + way * 0.7, r * reach * (1.05 - i * 0.06), -way);
    }
    b.form(
      (q) =>
        limb(
          q,
          Array.from({ length: 20 }, (_, i) => {
            const [px, py] = at(i / 19);
            return [px, py, r * lerp(0.15, 0.075, i / 19)];
          }),
          3,
        ),
      { gap: 0.02 },
    );
    const [ex, ey] = at(1);
    b.form((q) => disc(q, lerp(ex, x, 0.55), lerp(ey, y, 0.55), r * 0.19), { gap: 0.016 });
  };
  const stem = (pts, r0, r1) => b.form((q) => limb(q, pts.map(([x, y], i) => [x, y, lerp(r0, r1, i / (pts.length - 1))]), 8), { gap: 0.02 }); // prettier-ignore
  flame(0.14, 0.92, 0.5, 0.3);
  flame(0.4, 0.98, 0.1, 0.32, -1);
  flame(0.86, 0.98, 0.25, 0.3, -1);
  flame(1.42, 0.98, -0.2, 0.34);
  flame(2.02, 0.86, -0.5, 0.3);
  stem([[0.1, 0.4], [0.5, 0.35], [1.0, 0.375], [1.5, 0.43], [1.62, 0.44]], 0.03, 0.036); // prettier-ignore
  scroll(0.62, 0.65, 0.27, -PI / 2, 1);
  scroll(1.24, 0.69, 0.285, -PI / 2, 1);
  for (let i = 0; i < 11; i++) {
    const a = -2.5 + i * 0.52;
    flame(1.84 + cos(a) * 0.235, 0.6 + sin(a) * 0.235, a + 0.5, 0.2, -1);
  }
  scroll(2.3, 0.13, 0.17, PI * 0.9, -1, { leaves: 4 });
  flame(2.3, -0.12, -1.2, 0.26);
  scroll(2.08, -0.52, 0.215, PI * 1.05, -1, { leaves: 5 });
  flame(1.84, -0.86, 0.1, 0.24, -1);
  flame(2.36, -0.32, 0.9, 0.22);
  stem([[1.72, -0.9], [1.8, -0.72], [1.865, -0.52]], 0.02, 0.032); // prettier-ignore
  for (const [x, y, r] of [
    [0.32, 0.6, 0.026],
    [0.94, 0.93, 0.024],
    [0.93, 0.5, 0.022],
    [1.58, 0.62, 0.02],
    [2.16, 0.34, 0.022],
    [2.46, -0.02, 0.022],
    [2.1, -0.24, 0.022],
    [2.34, -0.62, 0.022],
    [1.06, 1.06, 0.02],
    [0.26, 0.78, 0.022],
  ])
    // prettier-ignore
    b.form((q) => disc(q, x, y, r), { gap: 0.014 });
  const px = c.getImageData(0, 0, w, h).data;
  return new Float32Array(w * h).map((_, i) => px[i * 4 + 3] / 255);
}

/** Carve the belt, row by row. pause: called between the steps, so that the page stays awake. */
export async function carve(pause) {
  const n = PXW * PXH,
    height = new Float32Array(n * ROWS),
    W2 = PXW / 2,
    H2 = PXH / 2,
    marks = new Uint8Array(W2 * H2 * ROWS * 4);
  for (let r = 0; r < ROWS; r++) {
    const x0 = -LONG / 2 + (r * LONG) / ROWS;
    const [A, M] = await inSlices(drawRow(x0), pause);
    const h = await inSlices(relief(A, M, x0), pause),
      dye = await inSlices(hollows(h, PXW, PXH), pause);
    height.set(h, r * n);
    for (let y = 0; y < H2; y++)
      for (let x = 0; x < W2; x++) {
        const o = ((r * H2 + y) * W2 + x) * 4,
          i = (y * 2 * PXW + x * 2) | 0;
        let R = 0,
          G = 0,
          B = 0,
          D = 0;
        for (const j of [i, i + 1, i + PXW, i + PXW + 1]) {
          R += M[j * 4];
          G += M[j * 4 + 1];
          B += M[j * 4 + 2];
          D += dye[j];
        }
        marks[o] = R / 4;
        marks[o + 1] = G / 4;
        marks[o + 2] = (D / 4) * 255;
        marks[o + 3] = B / 4;
      }
    await pause();
  }
  return { height, marks, W: PXW, H: PXH * ROWS, W2, H2: H2 * ROWS };
}
/** The two textures the leather is made of. */
export async function toolingTextures(pause) {
  const { height, marks, W, H, W2, H2 } = await carve(pause),
    t = fieldTexture(height, W, H, 1);
  await pause();
  const m = new DataTexture(marks, W2, H2, RGBAFormat, UnsignedByteType);
  m.minFilter = LinearMipmapLinearFilter;
  m.magFilter = LinearFilter;
  m.generateMipmaps = true;
  m.anisotropy = 8;
  m.needsUpdate = true;
  return { height: t, marks: m };
}
