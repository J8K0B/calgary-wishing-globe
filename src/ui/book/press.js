// What stone, ink, brush and paper do to a shape. Plain arrays in, RGBA out, nothing of the page is touched: the same code
// runs in the page for a single seal and in a worker (press.worker.js) while the pages of the stamp book are turning.
//
//   distance(alpha, n)   a picture of a shape -> how far every point is inside (+) or outside (-) of its edge, in pixels
//   press(o)             the red print of a stamp        emboss(o)   the same stamp pressed without ink
//   write(o)             ink from a brush: bristles that follow the stroke and part as they run dry
const G = 256,
  M = G - 1,
  TAU = Math.PI * 2;
export const PAD = 1.1; // a field reaches from -PAD to PAD, so that nothing is cut off

export const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
};
const dice = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---- paper and ink are uneven: two seamless tiles of noise, made once
let tiles = null;
function grain() {
  if (tiles) return tiles;
  const r = dice(20270101),
    add = (out, cell, k) => {
      const m = G / cell,
        l = Float32Array.from({ length: m * m }, r),
        f = (t) => t * t * (3 - 2 * t);
      for (let y = 0; y < G; y++)
        for (let x = 0; x < G; x++) {
          const u = x / cell,
            v = y / cell,
            i = Math.floor(u),
            j = Math.floor(v),
            a = f(u - i),
            b = f(v - j),
            i1 = (i + 1) % m,
            j1 = ((j + 1) % m) * m,
            j0 = j * m;
          out[y * G + x] += k * mix(mix(l[j0 + i], l[j0 + i1], a), mix(l[j1 + i], l[j1 + i1], a), b);
        }
    };
  const level = (t) => {
    let lo = 1e9,
      hi = -1e9;
    for (const v of t) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    for (let i = 0; i < t.length; i++) t[i] = (t[i] - lo) / (hi - lo);
    return t;
  };
  const soft = new Float32Array(G * G),
    fine = new Float32Array(G * G);
  add(soft, 64, 1);
  add(soft, 32, 0.8);
  add(soft, 16, 0.5);
  add(soft, 8, 0.24);
  add(fine, 8, 0.5);
  add(fine, 4, 0.8);
  add(fine, 2, 0.9);
  add(fine, 1, 0.35);
  return (tiles = { soft: level(soft), fine: level(fine) });
}

// ---- distances: two passes of parabolas (Felzenszwalb and Huttenlocher), started from the softened edge pixels
function transform(g, n) {
  const f = new Float64Array(n),
    d = new Float64Array(n),
    v = new Uint16Array(n),
    z = new Float64Array(n + 1);
  const pass = (at, by) => {
    for (let q = 0; q < n; q++) f[q] = g[at + q * by];
    let k = 0;
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s;
      do {
        const p = v[k];
        s = (f[q] - f[p] + q * q - p * p) / (q - p) / 2;
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const p = v[k];
      g[at + q * by] = f[p] + (q - p) * (q - p);
    }
  };
  for (let x = 0; x < n; x++) pass(x, n);
  for (let y = 0; y < n; y++) pass(y * n, 1);
}
export function distance(alpha, n) {
  const out = new Float64Array(n * n),
    inn = new Float64Array(n * n),
    d = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const a = alpha[i] / 255;
    out[i] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.max(0, 0.5 - a) ** 2;
    inn[i] = a >= 1 ? 1e20 : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  transform(out, n);
  transform(inn, n);
  for (let i = 0; i < n * n; i++) d[i] = Math.sqrt(inn[i]) - Math.sqrt(out[i]);
  return d;
}

/** Box blur, twice over, of an 8 bit picture; 0..1 comes out. */
function blur(src, w, h, r, k = 1 / 255) {
  let a = new Float32Array(w * h),
    b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = src[i] * k;
  const run = (from, to, len, by, lines, next) => {
    const q = 1 / (2 * r + 1);
    for (let l = 0; l < lines; l++) {
      const o = l * next;
      let s = 0;
      for (let i = -r; i <= r; i++) s += from[o + Math.min(len - 1, Math.max(0, i)) * by];
      for (let i = 0; i < len; i++) {
        to[o + i * by] = s * q;
        s += from[o + Math.min(len - 1, i + r + 1) * by] - from[o + Math.max(0, i - r) * by];
      }
    }
  };
  for (let i = 0; i < 2; i++) {
    run(a, b, w, 1, h, w);
    run(b, a, h, w, w, 1);
  }
  return a;
}

/** field and n: distances of the outline over -PAD..PAD, in units. cuts: what is carved, 8 bit, size x size.
 *  positive: the writing stands out in red and the ground is cut away. load: how much ink, about 1. Lines of the frame: [distance, width]. */
export function press({ size: S, field, n, cuts, positive = false, frames = [], seed = 1, load = 1, rough = 1, tone = 0 }) {
  const { soft, fine } = grain(),
    r = dice(seed),
    px = (2 * PAD) / S,
    k = n / (2 * PAD),
    out = new Uint8ClampedArray(S * S * 4),
    aa = Math.max(px * 0.75, 0.004);
  const a = r() * TAU,
    lean = 0.1 + r() * 0.2,
    tx = Math.cos(a) * lean,
    ty = Math.sin(a) * lean,
    o = Array.from({ length: 8 }, () => (r() * G) | 0),
    bite = 0.84 + r() * 0.05;
  const e = cuts ? blur(cuts, S, S, Math.max(1, Math.round(S * 0.0042))) : null,
    near = 118 / S,
    wide = 46 / S,
    rim = positive ? (frames[0]?.[1] ?? 0.05) + 0.025 : 0;
  for (let y = 0; y < S; y++) {
    const v = (y + 0.5) * px - PAD,
      fy = Math.min(n - 1.001, Math.max(0, (v + PAD) * k - 0.5)),
      y0 = fy | 0,
      wy = fy - y0;
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) * px - PAD,
        fx = Math.min(n - 1.001, Math.max(0, (u + PAD) * k - 0.5)),
        x0 = fx | 0,
        wx = fx - x0,
        i = y0 * n + x0;
      let d = mix(mix(field[i], field[i + 1], wx), mix(field[i + n], field[i + n + 1], wx), wy);
      if (d < -0.05) continue;
      const mid = soft[(((y * near * 4 + o[1]) | 0) & M) * G + (((x * near * 4 + o[0]) | 0) & M)],
        low = soft[(((y * wide * 2 + o[3]) | 0) & M) * G + (((x * wide * 2 + o[2]) | 0) & M)],
        g = fine[((y + o[5]) & M) * G + ((x + o[4]) & M)];
      // the knife slips, and old stone loses crumbs along its edge
      const chip = mid > bite ? (mid - bite) * 0.5 * rough : 0;
      d += (mid - 0.5) * 0.03 * rough + (g - 0.5) * 0.012 * rough - chip;
      const body = step(-aa, aa, d);
      if (!body) continue;
      const c = e ? step(0.36, 0.64, e[y * S + x] + (mid - 0.5) * 0.22 * rough + (g - 0.5) * 0.12 + (positive ? 0.05 : -0.02)) : 0;
      let h;
      if (positive) h = Math.max(c, 1 - step(rim - aa, rim + aa, d));
      else {
        h = 1 - c;
        for (let q = 0; q < frames.length; q++) {
          const f = frames[q],
            b = step(f[0] - aa, f[0] + aa, d) * (1 - step(f[0] + f[1] - aa, f[0] + f[1] + aa, d));
          h *= 1 - b * step(0.1, 0.24, mid + 0.02);
        }
      }
      h *= body;
      if (h < 0.004) continue;
      // pressure: the hand leans to one side; ink is squeezed out toward the edges
      const p = load + tx * u + ty * v + (low - 0.5) * 0.62,
        squeeze = Math.exp(-Math.max(0, d) / 0.03),
        lies = step(0.2, 0.62, p * 0.86 - (1 - g) * 0.66 + (mid - 0.5) * 0.3 + squeeze * 0.12),
        t = Math.min(1, Math.max(0, p * 0.62 - 0.1 + squeeze * 0.22 + (mid - 0.5) * 0.4 + tone)),
        q = (y * S + x) * 4;
      out[q] = mix(212, 166, t);
      out[q + 1] = mix(66, 24, t);
      out[q + 2] = mix(50, 32, t);
      out[q + 3] = 255 * h * (0.34 + 0.62 * lies) * Math.min(1, 0.86 + squeeze * 0.14 + (p - 1) * 0.2);
    }
  }
  return out;
}

/** Blind embossing: paper pushed up by a stamp without ink. Light from the upper left. */
export function emboss({ size: S, field, n, frames = [], seed = 1, depth = 1 }) {
  const { fine } = grain(),
    px = (2 * PAD) / S,
    k = n / (2 * PAD),
    out = new Uint8ClampedArray(S * S * 4),
    H = new Float32Array(S * S),
    o = seed & M;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const fx = Math.min(n - 1.001, Math.max(0, (x + 0.5) * px * k - 0.5)),
        fy = Math.min(n - 1.001, Math.max(0, (y + 0.5) * px * k - 0.5)),
        x0 = fx | 0,
        y0 = fy | 0,
        i = y0 * n + x0,
        wx = fx - x0,
        wy = fy - y0;
      const d = mix(mix(field[i], field[i + 1], wx), mix(field[i + n], field[i + n + 1], wx), wy);
      let h = step(-0.018, 0.034, d);
      for (const [at, w] of frames) h -= 0.62 * step(at - 0.018, at + 0.012, d) * (1 - step(at + w - 0.012, at + w + 0.018, d));
      H[y * S + x] = h;
    }
  const q = Math.max(1, Math.round(S / 260)),
    gain = (0.5 * S) / 260 / q;
  for (let y = q; y < S - q; y++)
    for (let x = q; x < S - q; x++) {
      // light falls from the upper left on what rises toward the lower right
      const i = y * S + x,
        gx = (H[i + q] - H[i - q]) * gain,
        gy = (H[i + q * S] - H[i - q * S]) * gain,
        l = (gx * 0.62 + gy * 0.78) * (0.9 + 0.2 * fine[((y + o) & M) * G + (x & M)]),
        j = i * 4;
      if (l > 0) {
        out[j] = 255;
        out[j + 1] = 254;
        out[j + 2] = 248;
        out[j + 3] = Math.min(1, l * 4.4 * depth) * 250;
      } else if (l < 0) {
        out[j] = 104;
        out[j + 1] = 80;
        out[j + 2] = 48;
        out[j + 3] = Math.min(1, -l * 3.1 * depth) * 150;
      }
      if (!out[j + 3] && H[i] > 0.5) {
        out[j] = 255;
        out[j + 1] = 253;
        out[j + 2] = 244;
        out[j + 3] = 34;
      }
    }
  return out;
}

/** mask: the characters, 8 bit, w x h. boxes: [x0, y0, x1, y1] of each, in the order they are written. dry: 0 a full brush .. 1 nearly empty. */
export function write({ w, h, mask, boxes = [], seed = 1, dry = 0.6, ink = [27, 23, 22], unit = 100, across = false }) {
  const { soft, fine } = grain(),
    r = dice(seed),
    out = new Uint8ClampedArray(w * h * 4),
    B = blur(mask, w, h, Math.max(1, Math.round(unit * 0.011))),
    o = Array.from({ length: 6 }, () => (r() * G) | 0);
  // which way the strokes run: the direction in which the ink changes least, averaged over a neighbourhood
  const C = Math.max(2, Math.round(unit / 34)),
    cw = Math.ceil(w / C),
    ch = Math.ceil(h / C),
    xx = new Float32Array(cw * ch),
    yy = new Float32Array(cw * ch),
    xy = new Float32Array(cw * ch);
  for (let y = 1; y < ch - 1; y++)
    for (let x = 1; x < cw - 1; x++) {
      const i = Math.min(h - 1, y * C) * w + Math.min(w - 1, x * C),
        gx = B[Math.min(B.length - 1, i + C)] - B[Math.max(0, i - C)],
        gy = (B[Math.min(B.length - 1, i + C * w)] ?? 0) - (B[Math.max(0, i - C * w)] ?? 0),
        j = y * cw + x;
      xx[j] = gx * gx;
      yy[j] = gy * gy;
      xy[j] = gx * gy;
    }
  const X = blur(xx, cw, ch, 2, 1),
    Y = blur(yy, cw, ch, 2, 1),
    Z = blur(xy, cw, ch, 2, 1),
    reach = Math.max(5, unit * 0.085),
    many = 9,
    hop = reach / many,
    n = Math.max(1, boxes.length);
  // the doubled angle can be blended without a seam
  for (let j = 0; j < X.length; j++) {
    const a = X[j] - Y[j],
      b = 2 * Z[j],
      l = Math.hypot(a, b) + 1e-6;
    X[j] = a / l;
    Y[j] = b / l;
  }
  const lay = (x0, y0, x1, y1, box, order) => {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
        const i = y * w + x,
          b = B[i];
        if (b < 0.08) continue;
        const q = i * 4;
        if (out[q + 3]) continue;
        const low = soft[(((y * 60) / unit + o[1]) & M) * G + (((x * 60) / unit + o[0]) & M)],
          g = fine[((y + o[3]) & M) * G + ((x + o[2]) & M)],
          a = step(0.36, 0.6, b + (low - 0.5) * 0.16 + (g - 0.5) * 0.14);
        if (a < 0.01) continue;
        const gx = Math.min(cw - 1.001, x / C),
          gy = Math.min(ch - 1.001, y / C),
          ix = gx | 0,
          iy = gy | 0,
          fx = gx - ix,
          fy = gy - iy,
          j = iy * cw + ix,
          p = mix(mix(X[j], X[j + 1], fx), mix(X[j + cw], X[j + cw + 1], fx), fy),
          q2 = mix(mix(Y[j], Y[j + 1], fx), mix(Y[j + cw], Y[j + cw + 1], fx), fy);
        const t = 0.5 * Math.atan2(q2, p) + TAU / 4,
          dx = Math.cos(t) * hop,
          dy = Math.sin(t) * hop;
        // bristles
        let s = 0;
        for (let m = -many; m <= many; m++) s += fine[(((y + dy * m + o[5]) | 0) & M) * G + (((x + dx * m + o[4]) | 0) & M)];
        s = (s / (2 * many + 1) - 0.5) * 3.5 + 0.5;
        const u = box ? (y - box[1]) / Math.max(1, box[3] - box[1]) : 0.5,
          v = box ? (x - box[0]) / Math.max(1, box[2] - box[0]) : 0.5,
          gone = across ? (across < 0 ? 1 - v : v) : (order + u * 0.72 + v * 0.28) / n;
        const used = dry * (0.2 + gone * 1.05),
          left = 1.16 - used + Math.max(0, used - 0.72) * 0.72 + (low - 0.5) * 0.8 + (b - 0.6) * 0.3,
          lies = step(-0.12, 0.26, left - (1 - s) * 0.6);
        out[q] = ink[0];
        out[q + 1] = ink[1];
        out[q + 2] = ink[2];
        out[q + 3] = 255 * a * (0.17 + 0.79 * lies) * (0.93 + 0.07 * g);
      }
  };
  if (boxes.length)
    boxes.forEach((b, i) => lay(Math.floor(b[0]) - 3, Math.floor(b[1]) - 3, Math.ceil(b[2]) + 3, Math.ceil(b[3]) + 3, b, i));
  else lay(0, 0, w, h, null, 0);
  return out;
}
