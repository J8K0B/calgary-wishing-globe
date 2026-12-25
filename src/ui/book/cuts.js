import { canvas, pen } from './burn.js';
import { dice } from './press.js';

// The printer's drawer: what the forty-two little prints of the Brand Book are cut from.
//
// A Block is one picture, 120 wide and 100 high with y down, cut in up to three pieces of linoleum: k carries the dark ink, a and b a colour each.
// Everything is drawn as if with a knife. A form is freed from whatever lies under it by a gap of clean paper; what is cut goes out of all three.
//
//   b.form(p, shape, gap)   a form in ink p, or in no ink at all (null): paper        b.ink(p, shape)   ink over what is there, nothing is cut
//   b.cut(shape, w)         a line of paper      b.line(p, shape, w)   a line of ink       b.hole(shape)  paper
//   b.gouge(p, x0, y0, x1, y1, w)   the mark of a gouge: thin, thick, thin. In ink p, or cut (null)
//   b.at(x, y, turn, scale, fn)     everything in fn moved, turned and scaled               b.text(p, words, x, y, size, o)
// Shapes: O circle or ellipse, R rectangle, P straight edges, S smooth outline, C smooth line, L limb that tapers.
const { min, max, sin, cos, PI, hypot, atan2, abs } = Math;
const TAU = PI * 2,
  mix = (a, b, t) => a + (b - a) * t;
export const W = 120,
  H = 100;

// ---- shapes ----------------------------------------------------------------------------------------------------------------------------
/** A smooth line through points. [x, y, 1] is a corner. */
function thru(c, pts, closed) {
  const n = pts.length,
    Q = (i) => pts[closed ? (i + n) % n : max(0, min(n - 1, i))];
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, d, e] = [Q(i - 1), Q(i), Q(i + 1), Q(i + 2)],
      s = b[2] ? 0 : 1 / 6,
      t = d[2] ? 0 : 1 / 6;
    c.bezierCurveTo(b[0] + (d[0] - a[0]) * s, b[1] + (d[1] - a[1]) * s, d[0] - (e[0] - b[0]) * t, d[1] - (e[1] - b[1]) * t, d[0], d[1]);
  }
  if (closed) c.closePath();
}
/** An arm, a leg, a branch: through [x, y, radius], round at both ends. */
function limb(c, pts, steps) {
  const l = [],
    r = [],
    n = pts.length,
    Q = (i) => pts[max(0, min(n - 1, i))],
    at = (i, t, k) => {
      const [a, b, d, e] = [Q(i - 1)[k], Q(i)[k], Q(i + 1)[k], Q(i + 2)[k]];
      return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
    },
    q = [];
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < steps; j++) q.push([at(i, j / steps, 0), at(i, j / steps, 1), mix(Q(i)[2], Q(i + 1)[2], j / steps)]);
  q.push(Q(n - 1));
  for (let i = 0; i < q.length; i++) {
    const a = q[max(0, i - 1)],
      b = q[min(q.length - 1, i + 1)],
      d = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      x = (-(b[1] - a[1]) / d) * q[i][2],
      y = ((b[0] - a[0]) / d) * q[i][2];
    l.push([q[i][0] + x, q[i][1] + y]);
    r.push([q[i][0] - x, q[i][1] - y]);
  }
  const cap = (p, from) => {
    for (let k = 1; k < 6; k++) c.lineTo(p[0] + cos(from - (k * PI) / 6) * p[2], p[1] + sin(from - (k * PI) / 6) * p[2]);
  };
  c.moveTo(...l[0]);
  for (const p of l) c.lineTo(...p);
  const e = q.at(-1);
  cap(e, atan2(l.at(-1)[1] - e[1], l.at(-1)[0] - e[0]));
  for (const p of r.reverse()) c.lineTo(...p);
  cap(q[0], atan2(r.at(-1)[1] - q[0][1], r.at(-1)[0] - q[0][0]));
  c.closePath();
}
export const O =
  (x, y, r, q = r, turn = 0) =>
  (c) => {
    c.moveTo(x + r * cos(turn), y + r * sin(turn));
    c.ellipse(x, y, r, q, turn, 0, TAU);
  };
export const R =
  (x, y, w, h, r = 0) =>
  (c) => {
    if (!r) return c.rect(x, y, w, h);
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };
export const P =
  (...pts) =>
  (c) => {
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  };
export const S = (...pts) => (c) => thru(c, pts, true); // prettier-ignore
export const C = (...pts) => (c) => thru(c, pts, false); // prettier-ignore
export const L = (pts, steps = 8) => (c) => limb(c, pts, steps); // prettier-ignore
/** Straight lines, not closed. */
export const Z =
  (...pts) =>
  (c) =>
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
const all = (...f) => (c) => f.forEach((g) => g(c)); // prettier-ignore
export { all };

export class Block {
  constructor(px, inks, seed = 1) {
    this.k = px / W;
    this.w = px;
    this.h = Math.round((px * H) / W);
    this.r = dice(seed);
    this.plates = {};
    for (const name of ['k', 'a', 'b'].slice(0, inks + 1)) {
      const el = canvas(this.w, this.h),
        c = pen(el);
      c.scale(this.k, this.k);
      c.lineCap = c.lineJoin = 'round';
      this.plates[name] = c;
    }
  }
  each(fn) {
    for (const c of Object.values(this.plates)) fn(c);
  }
  rnd(a, b) {
    return a + (b - a) * this.r();
  }
  at(x, y, turn, scale, fn) {
    const [sx, sy] = Array.isArray(scale) ? scale : [scale, scale];
    this.each((c) => {
      c.save();
      c.translate(x, y);
      if (turn) c.rotate(turn);
      c.scale(sx, sy);
    });
    fn(this);
    this.each((c) => c.restore());
  }
  hole(shape, gap = 0) {
    this.each((c) => {
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      shape(c);
      c.fill();
      if (gap) {
        c.lineWidth = gap * 2;
        c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    });
  }
  ink(p, shape) {
    const c = this.plates[p];
    c.beginPath();
    shape(c);
    c.fill();
  }
  form(p, shape, gap = 0.9) {
    this.hole(shape, gap);
    if (p) this.ink(p, shape);
  }
  cut(shape, w = 1, p = null) {
    const go = (c) => {
      c.globalCompositeOperation = 'destination-out';
      c.lineWidth = w;
      c.beginPath();
      shape(c);
      c.stroke();
      c.globalCompositeOperation = 'source-over';
    };
    if (p) go(this.plates[p]);
    else this.each(go);
  }
  line(p, shape, w = 1) {
    const c = this.plates[p];
    c.lineWidth = w;
    c.beginPath();
    shape(c);
    c.stroke();
  }
  gouge(p, x0, y0, x1, y1, w = 1.4, bend = 0) {
    const d = hypot(x1 - x0, y1 - y0) || 1,
      nx = -(y1 - y0) / d,
      ny = (x1 - x0) / d,
      mx = mix(x0, x1, 0.56) + nx * bend,
      my = mix(y0, y1, 0.56) + ny * bend,
      lens = (c) => {
        c.moveTo(x0, y0);
        c.quadraticCurveTo(mx + nx * w, my + ny * w, x1, y1);
        c.quadraticCurveTo(mx - nx * w, my - ny * w, x0, y0);
      };
    if (p) this.ink(p, lens);
    else this.hole(lens);
  }
  text(p, words, x, y, size, { face = 'Sancreek', weight = 400, turn = 0, wide = 1, align = 'center', gap = 0, track = 0 } = {}) {
    const put = (c, how) => {
      c.save();
      c.translate(x, y);
      if (turn) c.rotate(turn);
      c.scale(wide, 1);
      c.font = `${weight} ${size}px ${face === 'Sancreek' ? "'Sancreek'" : `'${face}'`}, serif`;
      c.textAlign = align;
      c.textBaseline = 'middle';
      if ('letterSpacing' in c) c.letterSpacing = `${track}px`;
      how(c);
      c.restore();
    };
    this.each((c) => {
      c.globalCompositeOperation = 'destination-out';
      put(c, (q) => {
        q.fillText(words, 0, 0);
        if (gap) {
          q.lineWidth = gap * 2;
          q.strokeText(words, 0, 0);
        }
      });
      c.globalCompositeOperation = 'source-over';
    });
    if (p) put(this.plates[p], (q) => q.fillText(words, 0, 0));
  }
  /** The edge of the block: outside nothing prints. */
  trim(m = 3) {
    const r = this.r,
      e = () => (r() - 0.5) * 0.7,
      pts = [];
    for (let i = 0; i < 8; i++) pts.push([m + ((W - 2 * m) * i) / 8, m + e()]);
    for (let i = 0; i < 7; i++) pts.push([W - m + e(), m + ((H - 2 * m) * i) / 7]);
    for (let i = 0; i < 8; i++) pts.push([W - m - ((W - 2 * m) * i) / 8, H - m + e()]);
    for (let i = 0; i < 7; i++) pts.push([m + e(), H - m - ((H - 2 * m) * i) / 7]);
    this.each((c) => {
      c.globalCompositeOperation = 'destination-in';
      c.beginPath();
      P(...pts)(c);
      c.fill();
      c.globalCompositeOperation = 'source-over';
    });
  }
  masks() {
    return Object.fromEntries(
      Object.entries(this.plates).map(([p, c]) => {
        const d = c.getImageData(0, 0, this.w, this.h).data,
          m = new Uint8Array(this.w * this.h);
        for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
        return [p, m];
      }),
    );
  }
}

// ---- grounds and skies -----------------------------------------------------------------------------------------------------------------
/** A sky in full ink, opened with long strokes of the gouge, more of them lower down. */
export function sky(b, p, y0 = 0, y1 = 70, { n = 26, w = 1.1, far = 1 } = {}) {
  b.ink(p, R(0, y0, W, y1 - y0));
  for (let i = 0; i < n; i++) {
    const t = b.r() ** (0.55 * far),
      y = mix(y0 + 4, y1 - 1, t),
      x = b.rnd(-10, W),
      l = b.rnd(14, 44) * (0.5 + t);
    b.gouge(null, x, y, x + l, y + b.rnd(-0.6, 0.6), w * (0.5 + t * 0.8) * b.rnd(0.6, 1.2));
  }
}
/** Beams from a point, in ink or cut. */
export function beams(b, p, x, y, r0, r1, n, { w = 0.5, from = 0, to = TAU, odd = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = mix(from, to, (i + 0.5) / n),
      d = ((to - from) / n) * w * 0.5,
      far = r1 * (i & 1 ? 1 - odd : 1),
      shape = P(
        [x + cos(a) * r0, y + sin(a) * r0],
        [x + cos(a - d) * far, y + sin(a - d) * far],
        [x + cos(a + d) * far, y + sin(a + d) * far],
      );
    p ? b.ink(p, shape) : b.hole(shape);
  }
}
export function stars(b, p, list) {
  for (const [x, y, r = 1.4] of list) {
    const pts = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * TAU - PI / 2,
        q = i & 1 ? r * 0.34 : r;
      return [x + cos(a) * q, y + sin(a) * q];
    });
    p ? b.ink(p, P(...pts)) : b.hole(P(...pts));
  }
}
export function flakes(b, p, list, w = 0.7) {
  for (const [x, y, r = 2] of list)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI + x,
        l = Z([x - cos(a) * r, y - sin(a) * r], [x + cos(a) * r, y + sin(a) * r]);
      p ? b.line(p, l, w) : b.cut(l, w);
    }
}
/** A star with five points. */
export const star5 = (x, y, r, q = r * 0.42, turn = -PI / 2) =>
  P(
    ...Array.from({ length: 10 }, (_, i) => [
      x + cos(turn + (i * PI) / 5) * (i & 1 ? q : r),
      y + sin(turn + (i * PI) / 5) * (i & 1 ? q : r),
    ]),
  );

// ---- what stands round Calgary -------------------------------------------------------------------------------------------------------
/** The Rockies: a chain of peaks, their left sides in snow. peaks: [x, top], from left to right. */
export function rockies(b, p, base, peaks, { snow = true, deep = 0.5 } = {}) {
  const pts = [[-4, base]];
  peaks.forEach(([x, y], i) => {
    const n = peaks[i + 1];
    pts.push([x, y]);
    if (n) pts.push([mix(x, n[0], 0.5) + b.rnd(-1.5, 1.5), max(y, n[1]) + (base - max(y, n[1])) * deep * b.rnd(0.7, 1.1)]);
  });
  b.form(p, P(...pts, [W + 4, base]), 0.7);
  if (!snow) return;
  for (const [x, y] of peaks) {
    const h = base - y;
    // the lit side in slabs
    b.hole(P([x - 0.6, y + 1.6], [x - h * 0.42, y + h * 0.62], [x - h * 0.24, y + h * 0.56], [x - h * 0.2, y + h * 0.74], [x - h * 0.06, y + h * 0.46], [x + h * 0.03, y + h * 0.58], [x - h * 0.02, y + h * 0.3])); // prettier-ignore
    for (let i = 0; i < 3; i++)
      b.gouge(null, x + h * (0.08 + i * 0.09), y + h * (0.26 + i * 0.14), x + h * (0.16 + i * 0.12), y + h * (0.5 + i * 0.16), 0.7);
  }
}
/** The Calgary Tower. x, y: its foot; s: height. p: the shaft (null: pale), c: the crown. */
export function tower(b, x, y, s, { shaft = null, crown = 'a', edge = 'k', gap = 0.8, wide = 1 } = {}) {
  b.at(x, y, 0, [(s / 100) * wide, s / 100], () => {
    const g = (gap * 100) / s,
      sh = (c) => {
        c.moveTo(-6.4, 1);
        c.quadraticCurveTo(-3.4, -30, -3.1, -76);
        c.lineTo(3.1, -76);
        c.quadraticCurveTo(3.4, -30, 6.4, 1);
        c.closePath();
      };
    b.form(shaft, sh, g);
    if (edge && !shaft) {
      b.line(edge, C([-6.4, 1], [-4.1, -30], [-3.1, -76]), 1.1);
      b.ink(edge, P([1.9, -74], [3.3, -76], [3.9, -40], [6.6, 1], [4.2, 1], [2.3, -40]));
    }
    // the crown: a shallow bowl that opens upward, two rows of windows, steps and a mast
    b.form(
      crown,
      S([-3.4, -74, 1], [-6, -77], [-12.5, -81, 1], [-12.9, -85.5, 1], [12.9, -85.5, 1], [12.5, -81, 1], [6, -77], [3.4, -74, 1]),
      g * 0.6,
    );
    for (const [yy, hw] of [
      [-80.6, 10.6],
      [-83.6, 11.8],
    ]) {
      b.cut(Z([-hw, yy], [hw, yy]), 1.25);
      if (edge) for (let i = -5; i <= 5; i++) b.line(edge, Z([(i / 5.4) * hw, yy - 0.5], [(i / 5.4) * hw, yy + 0.5]), 0.5);
    }
    b.form(crown, P([-9, -86.6], [9, -86.6], [7.4, -89.4], [-7.4, -89.4]), g * 0.5);
    b.form(edge || crown, P([-4.6, -90.2], [4.6, -90.2], [3.6, -92.4], [-3.6, -92.4]), g * 0.4);
    b.line(edge || crown, Z([0, -92], [0, -101]), 1.1);
  });
}
/** The Bow: a tall crescent with white triangles across it. */
export function bowTower(b, p, x, y, w, h) {
  b.form(p, (c) => {
    c.moveTo(x, y);
    c.lineTo(x, y - h * 0.93);
    c.quadraticCurveTo(x + w * 0.6, y - h * 1.05, x + w, y - h * 0.9);
    c.lineTo(x + w, y);
    c.closePath();
  }); // prettier-ignore
  const n = 5;
  for (let i = 0; i < n; i++) {
    const y0 = y - (h * 0.88 * i) / n - h * 0.02,
      y1 = y - (h * 0.88 * (i + 1)) / n - h * 0.02,
      m = (y0 + y1) / 2;
    b.cut(Z([x + 0.6, y0], [x + w - 0.6, m], [x + 0.6, y1]), 0.75);
  }
}
/** Blocks of downtown between x0 and x1, on the line y. */
export function blocks(b, p, x0, x1, y, high, { lit = null, gap = 0.7 } = {}) {
  let x = x0;
  while (x < x1) {
    const w = min(x1 - x, b.rnd(5, 9)),
      h = high * b.rnd(0.45, 1);
    if (w < 3) break;
    b.form(p, R(x, y - h, w, h + 1), gap);
    for (let v = y - h + 2; v < y - 2; v += 2.6)
      for (let u = x + 1.4; u < x + w - 1.2; u += 2.2)
        if (b.r() < 0.62) {
          b.hole(R(u, v, 1, 1.3));
          if (lit && b.r() < 0.6) b.ink(lit, R(u, v, 1, 1.3));
        }
    x += w + gap;
  }
}
/** The Dome from the plaza. x: its middle, y: the ground, s: half its width. roof: ink of the roof (null: snow), wall, band. */
export function dome(b, x, y, s, { roof = null, wall = 'k', band = 'k', lit = null, gap = 0.9, net = true } = {}) {
  const rim = (t) => -0.4 - 0.27 * t * t, // the near edge, low over the doors and high at both ends
    far = (t) => -0.66 - 0.035 * t * t,
    run = (f, a, z, n = 18) => Array.from({ length: n + 1 }, (_, i) => [x + mix(a, z, i / n) * s, y + f(mix(a, z, i / n)) * s]);
  b.hole(P(...run((t) => far(t) - 0.02, -1.03, 1.03), [x + s * 0.94, y], [x - s * 0.94, y]), gap);
  // the snow or the ink on the roof, and the cables that hold it
  if (roof) b.ink(roof, P(...run(far, -1, 1), ...run(rim, 1, -1)));
  else if (band) b.line(band, C(...run(far, -1, 1)), max(0.6, s * 0.022));
  if (net) {
    const q = max(0.45, s * 0.014);
    for (const k of [0.36, 0.68]) (roof ? b.cut(C(...run((t) => mix(far(t), rim(t), k), -0.97, 0.97)), q) : b.line(band, C(...run((t) => mix(far(t), rim(t), k), -0.97, 0.97)), q * 0.8)); // prettier-ignore
    for (let i = -6; i <= 6; i++) {
      const t = i / 7,
        l = Z([x + t * 0.985 * s, y + far(t) * s], [x + t * s, y + rim(t) * s]);
      roof ? b.cut(l, q) : b.line(band, l, q * 0.8);
    }
  }
  // walls that lean outward, with ribs
  b.ink(wall, P(...run((t) => rim(t) + 0.045, -0.985, 0.985), [x + s * 0.9, y], [x - s * 0.9, y]));
  for (let i = -9; i <= 9; i++) {
    const t = sin((i / 10) * 1.42);
    b.cut(Z([x + t * 0.985 * s, y + (rim(t) + 0.1) * s], [x + t * 0.915 * s, y - 0.115 * s]), max(0.55, s * 0.026), wall);
    if (lit) b.ink(lit, R(x + t * 0.95 * s - 0.4, y - 0.36 * s, 0.8, 0.2 * s));
  }
  // the band along its edge, and the doors
  b.form(band, P(...run((t) => rim(t) - 0.03, -1.03, 1.03), ...run((t) => rim(t) + 0.055, 1.03, -1.03)), max(0.35, s * 0.012));
  b.hole(R(x - 0.86 * s, y - 0.085 * s, 1.72 * s, 0.05 * s));
  for (let i = -8; i <= 8; i++) b.ink(wall, R(x + (i / 9.4) * s - s * 0.012, y - 0.09 * s, s * 0.024, 0.06 * s));
}
export function spruce(b, p, x, y, h, snow = true) {
  const w = h * 0.24;
  b.form(p, R(x - h * 0.02, y - h * 0.1, h * 0.04, h * 0.1), 0);
  const pts = [],
    n = 5;
  for (let i = 0; i < n; i++) {
    const t = i / n,
      u = (i + 1) / n;
    pts.push([x + w * (t * 0.62), y - h + h * 0.9 * t], [x + w * u, y - h + h * 0.9 * u]);
  }
  b.form(p, P([x, y - h], ...pts, ...pts.map(([a, v]) => [2 * x - a, v]).reverse()), 0.6);
  if (snow)
    for (let i = 1; i < n; i++)
      b.gouge(null, x - w * (i / n) * 0.7, y - h + h * 0.9 * (i / n), x + w * (i / n) * 0.2, y - h + h * 0.9 * (i / n) - h * 0.05, 0.6);
}
export function ground(b, p, pts, gap = 0.9) {
  b.form(p, S([-5, 106, 1], [-5, pts[0][1], 1], ...pts, [W + 5, pts.at(-1)[1], 1], [W + 5, 106, 1]), gap);
}

// ---- hats, people, beasts ------------------------------------------------------------------------------------------------------------
/** A western hat, 100 wide, brim at y = 0. */
export function hat(b, x, y, s, { fill = null, line = 'k', band = 'a', turn = 0, shade = true, gap = 0.8 } = {}) {
  b.at(x, y, turn, s / 100, () => {
    const g = (gap * 100) / s,
      w = max(2.2, 90 / s),
      crown = S(
        [-25, 2, 1],
        [-27, -16],
        [-24, -36],
        [-14, -43],
        [-5, -38],
        [0, -35],
        [6, -38],
        [15, -42],
        [24, -35],
        [26, -16],
        [25, 2, 1],
      ),
      brim = S(
        [-50, -9, 1],
        [-40, -3],
        [-22, -1],
        [0, 1],
        [22, -1],
        [40, -3],
        [50, -9, 1],
        [45, 3],
        [26, 10],
        [0, 12],
        [-26, 10],
        [-45, 3],
      );
    b.hole(all(crown, brim), g);
    if (fill) b.ink(fill, all(crown, brim));
    if (line) {
      b.line(line, crown, w);
      if (shade) {
        b.ink(line, S([24, -34], [27, -16], [25, 0, 1], [13, 1, 1], [17, -14], [16, -30]));
        b.gouge(line, -4, -34, -7, -12, 1.6);
        b.gouge(line, 6, -35, 9, -20, 1.4);
      }
    }
    if (band) b.form(band, S([-26, -8, 1], [0, -4], [26, -8, 1], [25.5, 0, 1], [0, 3], [-25.5, 0, 1]), 1.2);
    b.hole(brim, 1.4);
    if (fill) b.ink(fill, brim);
    if (line) {
      b.line(line, brim, w);
      if (shade) b.ink(line, S([-44, 4, 1], [-24, 7], [0, 8.4], [24, 7], [44, 4, 1], [26, 11.5], [0, 13.4], [-26, 11.5]));
    }
  });
}
/** A horse at full gallop to the right, 2.7 long and 1.5 high in its own units; hooves near 0, y up. Use b.at(..., [s, -s], ...). */
export function horse(b, p, { gap = 0.02, eye = true } = {}) {
  const hind = [
      [[-0.62, 0.86, 0.17], [-0.5, 0.64, 0.115], [-0.78, 0.47, 0.058], [-1.02, 0.24, 0.036], [-1.12, 0.15, 0.04]],
      [[-0.66, 0.84, 0.19], [-0.66, 0.63, 0.125], [-1.0, 0.54, 0.062], [-1.3, 0.38, 0.037], [-1.42, 0.34, 0.04]],
    ], // prettier-ignore
    fore = [
      [[0.44, 0.74, 0.13], [0.64, 0.6, 0.085], [1.0, 0.64, 0.05], [1.26, 0.52, 0.032], [1.36, 0.45, 0.038]],
      [[0.4, 0.76, 0.15], [0.5, 0.58, 0.095], [0.8, 0.44, 0.053], [0.66, 0.2, 0.034], [0.59, 0.1, 0.038]],
    ]; // prettier-ignore
  for (const y of [-0.1, 0.09, 0]) b.form(p, L([[-0.8, 0.93, 0.045], [-0.98, 1.0 + y * 0.3, 0.06], [-1.22, 0.98 + y, 0.065], [-1.5, 1.02 + y * 1.3, 0.04], [-1.7, 0.96 + y * 1.6, 0.008]]), gap * 0.6); // prettier-ignore
  for (const l of [hind[0], fore[0]]) b.form(p, L(l), gap);
  b.form(
    p,
    S(
      [1.33, 1.13], [1.285, 1.205], [1.17, 1.33], [1.07, 1.425], [1.035, 1.53, 1], [0.975, 1.44], [0.82, 1.4], [0.6, 1.25], [0.36, 1.08], [0.18, 1.0],
      [-0.12, 0.965], [-0.36, 1.0], [-0.58, 1.05], [-0.76, 0.98], [-0.87, 0.82], [-0.85, 0.66], [-0.66, 0.58], [-0.42, 0.65], [-0.12, 0.6], [0.2, 0.565],
      [0.44, 0.57], [0.6, 0.68], [0.7, 0.86], [0.84, 1.03], [0.97, 1.13], [1.06, 1.09], [1.18, 1.05], [1.27, 1.045],
    ),
    gap,
  ); // prettier-ignore
  for (const l of [hind[1], fore[1]]) b.form(p, L(l), 0);
  b.cut(C([-0.42, 0.68], [-0.4, 0.8], [-0.5, 0.92]), 0.024);
  b.cut(C([0.42, 0.98], [0.3, 0.84], [0.36, 0.68]), 0.024);
  b.cut(C([1.04, 1.3], [1.0, 1.2], [1.06, 1.13]), 0.02);
  if (eye) b.hole(O(1.13, 1.275, 0.026));
  for (let i = 0; i < 7; i++) {
    const t = i / 6,
      x = mix(0.36, 1.02, t),
      y = mix(1.09, 1.45, t ** 0.8),
      l = b.rnd(0.26, 0.38);
    b.form(p, S([x + 0.075, y - 0.02, 1], [x - 0.02, y + 0.075], [x - l * 0.6, y + 0.1 + b.rnd(-0.02, 0.05)], [x - l, y + 0.09 + b.rnd(-0.05, 0.06), 1], [x - l * 0.55, y], [x - 0.06, y - 0.065]), gap * 0.6); // prettier-ignore
  }
}
/** One of our two white bears, hat on its head, one paw in the air. Feet at 0, 1.5 high, y up. */
export function bear(b, line, red, vest) {
  const w = 0.032,
    put = (s) => {
      b.form(null, s, 0.03);
      b.line(line, s, w);
    };
  put(L([[-0.24, 0.72, 0.09], [-0.42, 0.56, 0.085], [-0.34, 0.4, 0.08]])); // prettier-ignore
  for (const s of [-1, 1]) {
    put(L([[s * 0.15, 0.34, 0.14], [s * 0.17, 0.12, 0.12]])); // prettier-ignore
    put(S([s * 0.04, 0.0, 1], [s * 0.05, 0.11], [s * 0.18, 0.15], [s * 0.32, 0.09], [s * 0.34, 0.0, 1])); // prettier-ignore
  }
  put(O(0, 0.52, 0.315, 0.33));
  for (const s of [-1, 1])
    b.form(
      vest,
      S([s * 0.25, 0.8, 1], [s * 0.33, 0.62], [s * 0.31, 0.42], [s * 0.13, 0.34, 1], [s * 0.1, 0.56], [s * 0.05, 0.8, 1]),
      0.012,
    );
  put(L([[0.24, 0.74, 0.1], [0.44, 0.88, 0.085], [0.5, 1.12, 0.08]])); // prettier-ignore
  put(O(0.51, 1.17, 0.105, 0.115, -0.2));
  b.ink(line, all(O(0.51, 1.145, 0.036, 0.03), O(0.455, 1.205, 0.018), O(0.51, 1.225, 0.018), O(0.562, 1.205, 0.018)));
  for (const s of [-1, 1]) {
    put(O(s * 0.24, 1.17, 0.085));
    b.ink(line, O(s * 0.245, 1.17, 0.036));
  }
  put(O(0, 1.02, 0.29, 0.25));
  b.ink(line, all(O(0, 0.985, 0.058, 0.042), O(-0.12, 1.08, 0.036), O(0.12, 1.08, 0.036)));
  b.line(line, C([-0.1, 0.925], [-0.045, 0.885], [0, 0.92], [0.045, 0.885], [0.1, 0.925]), w * 0.9);
  b.form(red, S([-0.2, 0.83, 1], [0, 0.785], [0.2, 0.83, 1], [0.17, 0.76], [0.02, 0.6, 1], [-0.15, 0.755]), 0.014);
  // the hat
  b.at(0, 1.2, 0.08, 1, () => {
    put(S([-0.19, 0.03, 1], [-0.17, 0.2], [-0.1, 0.27], [0, 0.225], [0.1, 0.27], [0.17, 0.2], [0.19, 0.03, 1]));
    b.form(red, R(-0.19, 0.045, 0.38, 0.05), 0.008);
    put(
      S(
        [-0.42, 0.12, 1],
        [-0.34, 0.03],
        [-0.15, -0.03],
        [0.15, -0.03],
        [0.34, 0.03],
        [0.42, 0.12, 1],
        [0.3, 0.07],
        [0.12, 0.045],
        [-0.12, 0.045],
        [-0.3, 0.07],
      ),
    );
  });
}
/** A trout to the right, 1.4 long, y up. stripe: the ink along its side, spots: the ink of its spots (null: paper). */
export function trout(b, p, { spots = null, stripe = null, gap = 0.03 } = {}) {
  b.form(p, S([-0.5, 0.0, 1], [-0.82, 0.22, 1], [-0.74, 0.0], [-0.82, -0.2, 1]), gap);
  b.form(p, S([0.06, 0.15, 1], [-0.02, 0.29], [-0.16, 0.27, 1], [-0.2, 0.13, 1]), gap);
  b.form(p, S([0.62, 0.0], [0.5, 0.1], [0.2, 0.185], [-0.1, 0.165], [-0.4, 0.08], [-0.56, 0.055], [-0.56, -0.05], [-0.35, -0.095], [0, -0.17], [0.3, -0.16], [0.52, -0.08]), gap); // prettier-ignore
  b.form(p, S([0.18, -0.1, 1], [0.02, -0.27], [-0.09, -0.24, 1], [0.05, -0.08, 1]), gap * 0.5);
  b.hole(S([0.5, -0.05], [0.3, -0.125], [0.02, -0.13], [-0.35, -0.066], [-0.5, -0.03], [-0.3, -0.03], [0.1, -0.056], [0.42, -0.016])); // the pale belly
  if (stripe)
    b.form(stripe, S([0.34, 0.03], [0.1, 0.045], [-0.3, 0.022], [-0.52, 0.0], [-0.3, -0.014], [0.1, -0.026], [0.36, -0.006]), 0.012);
  b.cut(C([0.34, 0.145], [0.27, 0.0], [0.34, -0.13]), 0.03);
  b.hole(O(0.46, 0.045, 0.042));
  b.ink(p, O(0.464, 0.045, 0.02));
  for (const [x, y] of [
    [0.16, 0.115],
    [0.05, 0.13],
    [-0.08, 0.115],
    [-0.2, 0.09],
    [-0.33, 0.066],
    [0.105, 0.075],
    [-0.14, 0.066],
    [-0.02, 0.08],
    [-0.27, 0.045],
    [0.23, 0.09],
  ]) {
    // prettier-ignore
    b.hole(O(x, y, 0.019));
    if (spots) b.ink(spots, O(x, y, 0.017));
  }
}
/** A small person made of limbs, about 100 high: feet near y = 0, head up at -88. arms, legs: lists of [x, y] from the shoulder and the hip. */
export function person(
  b,
  x,
  y,
  s,
  { ink = 'k', coat = ink, arms = [], legs = [], lean = 0, hatOn = null, head = [0, -88], gap = 0.8, face = false } = {},
) {
  b.at(x, y, lean, s / 100, () => {
    const g = (gap * 100) / s;
    for (const l of legs) b.form(ink, L(l.map(([u, v], i) => [u, v, i === 0 ? 7.4 : i === l.length - 1 ? 4 : 5.6])), g * 0.5);
    b.form(coat, S([-10, -72, 1], [-12, -52], [-9, -34, 1], [9, -34, 1], [12, -52], [10, -72, 1], [0, -76]), g);
    for (const l of arms) b.form(coat, L(l.map(([u, v], i) => [u, v, i === 0 ? 5 : 3.8])), g * 0.5);
    if (face) b.form(null, O(...head, 8.6, 9.4), g);
    b[face ? 'line' : 'form'](ink, O(...head, 8.6, 9.4), face ? 2.4 : g);
    if (hatOn) hat(b, head[0], head[1] - 5, 32, { ...hatOn, gap: (gap * 100) / 32 / 4 });
  });
}
/** A flame, its foot at x, y and s high. */
export const flame = (x, y, s, lean = 0) =>
  S(
    [x, y],
    [x - s * 0.26, y - s * 0.16],
    [x - s * 0.27, y - s * 0.42],
    [x - s * 0.1 + lean * 0.4, y - s * 0.62],
    [x - s * 0.04 + lean, y - s, 1],
    [x + s * 0.12 + lean * 0.4, y - s * 0.72],
    [x + s * 0.18, y - s * 0.54],
    [x + s * 0.23 + lean * 0.2, y - s * 0.66, 1],
    [x + s * 0.3, y - s * 0.36],
    [x + s * 0.24, y - s * 0.12],
  );
