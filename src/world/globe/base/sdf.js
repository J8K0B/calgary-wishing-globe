import { DataTexture, DataUtils, RedFormat, RGFormat, RGBAFormat, HalfFloatType, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { clamp } from '../../../core/random.js';

// Distance fields from painted alpha. A letter stored as "how far is the nearest edge" can be cut into brass as a true
// V-groove and stays sharp under a loupe. Exact Euclidean transform (Felzenszwalb and Huttenlocher), edges read from the
// anti-aliased coverage so they land between pixels.
const INF = 1e20;
function pass(f, n, off, step, v, z, d) {
  for (let q = 0; q < n; q++) d[q] = f[off + q * step];
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    do {
      const r = v[k];
      s = (d[q] - d[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k],
      e = q - r;
    f[off + q * step] = d[r] + e * e;
  }
}
function transform(f, w, h) {
  const m = Math.max(w, h),
    v = new Uint16Array(m),
    z = new Float64Array(m + 1),
    d = new Float64Array(m);
  for (let x = 0; x < w; x++) pass(f, h, x, w, v, z, d);
  for (let y = 0; y < h; y++) pass(f, w, y * w, 1, v, z, d);
}
/** Signed distance in pixels, positive inside. `alpha(i)` gives coverage 0..1 of pixel i. */
export function distanceField(alpha, w, h) {
  const n = w * h,
    out = new Float64Array(n),
    inn = new Float64Array(n),
    r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = alpha(i);
    if (a <= 0) {
      out[i] = INF;
      inn[i] = 0;
    } else if (a >= 1) {
      out[i] = 0;
      inn[i] = INF;
    } else {
      const d = 0.5 - a;
      out[i] = d > 0 ? d * d : 0;
      inn[i] = d < 0 ? d * d : 0;
    }
  }
  transform(out, w, h);
  transform(inn, w, h);
  for (let i = 0; i < n; i++) r[i] = Math.sqrt(Math.min(inn[i], 1e6)) - Math.sqrt(Math.min(out[i], 1e6));
  return r;
}
/** Long work in short pieces. The work is a generator that yields wherever it could stop for a moment; when it has kept the page waiting for a few milliseconds, it does. */
export async function inSlices(work, pause, ms = 6) {
  let t0 = performance.now();
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
    if (performance.now() - t0 < ms) continue;
    await pause();
    t0 = performance.now();
  }
}
export function atOnce(work) {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** How far each texel lies from the edge of what is painted, in texels, positive inside. The edge is drawn as fine straight pieces between the texels, where the ink covers one half:
 *  measured to those, both sides of a slanted line are flat. (Counted from texel to texel they come out ribbed like a screw.) cover: 0..1 per texel; far: beyond that nobody asks. */
export function* edgeField(cover, w, h, far = 8) {
  const n = w * h,
    ink = cover.slice(),
    piece = [],
    near = new Int32Array(n).fill(-1),
    d = new Float32Array(n);
  // softened a little, or the edge would show the grid it was painted on; any more, and letters that nearly touch would run together
  for (const s of [1, w]) {
    const was = ink.slice();
    for (let i = s; i < n - s; i++) ink[i] = was[i] * 0.8 + (was[i - s] + was[i + s]) * 0.1;
  }
  for (let i = 0; i < n; i++) d[i] = far * far; // squared until the end
  const even = (v) => Math.log((v + 1e-3) / (1.001 - v)); // soft ink rises like an S: pulled straight, it crosses one half exactly where the edge is
  const ask = (i, x, y, s) => {
    if (s < 0 || s === near[i]) return;
    const a = piece[s + 2],
      b = piece[s + 3],
      u = x - piece[s],
      v = y - piece[s + 1],
      t = clamp((u * a + v * b) / (a * a + b * b || 1)),
      q = (u - a * t) ** 2 + (v - b * t) ** 2;
    if (q < d[i]) {
      d[i] = q;
      near[i] = s;
    }
  };
  for (let y = 0; y < h - 1; y++) {
    if (!(y & 15)) yield;
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x,
        A = ink[i] > 0.5,
        B = ink[i + 1] > 0.5,
        C = ink[i + w + 1] > 0.5,
        E = ink[i + w] > 0.5;
      if (A === B && B === C && C === E) continue;
      const a = even(ink[i]),
        b = even(ink[i + 1]),
        c = even(ink[i + w + 1]),
        e = even(ink[i + w]),
        P = [];
      if (A !== B) P.push(x + a / (a - b), y);
      if (B !== C) P.push(x + 1, y + b / (b - c));
      if (E !== C) P.push(x + e / (e - c), y + 1);
      if (A !== E) P.push(x, y + a / (a - e));
      for (let k = 0; k < P.length; k += 4) {
        const s = piece.push(P[k], P[k + 1], P[k + 2] - P[k], P[k + 3] - P[k + 1]) - 4;
        ask(i, x, y, s);
        ask(i + 1, x + 1, y, s);
        ask(i + w, x, y + 1, s);
        ask(i + w + 1, x + 1, y + 1, s);
      }
    }
  }
  // the news of the nearest piece travels over the sheet: down and back up, along every row both ways
  for (const m of [1, -1])
    for (let r = 0; r < h; r++) {
      const y = m > 0 ? r : h - 1 - r,
        o = y * w,
        from = r ? o - m * w : -1;
      if (!(r & 15)) yield;
      for (let x = 0; x < w; x++) {
        const i = o + x;
        if (from >= 0) {
          ask(i, x, y, near[from + x]);
          if (x) ask(i, x, y, near[from + x - 1]);
          if (x < w - 1) ask(i, x, y, near[from + x + 1]);
        }
        if (x) ask(i, x, y, near[i - 1]);
      }
      for (let x = w - 2; x >= 0; x--) ask(o + x, x, y, near[o + x + 1]);
    }
  for (let i = 0; i < n; i++) d[i] = Math.sqrt(d[i]) * (ink[i] > 0.5 ? 1 : -1);
  return d;
}
/** The same for a graver's work. The shader reads it through a spline, which lowers a narrow ridge of metal between two cuts until they meet: it gets that height beforehand. */
export function graverField(cover, w, h) {
  const d = atOnce(edgeField(cover, w, h)),
    was = d.slice();
  for (let i = w; i < w * h - w; i++)
    if (was[i] < 0) d[i] -= Math.max(0, was[i - 1] + was[i + 1] + was[i - w] + was[i + w] - 4 * was[i]) / 6;
  return d;
}
/** Half-float texture with its own mip chain. data: Float32Array with `ch` (1, 2 or 4) values per pixel, first row at the top. */
export function fieldTexture(data, w, h, ch) {
  const mips = [];
  let src = data,
    W = w,
    H = h;
  for (;;) {
    const half = new Uint16Array(src.length);
    for (let i = 0; i < src.length; i++) half[i] = DataUtils.toHalfFloat(src[i]);
    mips.push({ data: half, width: W, height: H });
    if (W === 1 && H === 1) break;
    const w2 = Math.max(1, W >> 1),
      h2 = Math.max(1, H >> 1),
      dst = new Float32Array(w2 * h2 * ch);
    for (let y = 0; y < h2; y++)
      for (let x = 0; x < w2; x++)
        for (let c = 0; c < ch; c++) {
          const x1 = Math.min(W - 1, x * 2 + 1),
            y1 = Math.min(H - 1, y * 2 + 1),
            x0 = Math.min(W - 1, x * 2),
            y0 = Math.min(H - 1, y * 2);
          dst[(y * w2 + x) * ch + c] =
            (src[(y0 * W + x0) * ch + c] + src[(y0 * W + x1) * ch + c] + src[(y1 * W + x0) * ch + c] + src[(y1 * W + x1) * ch + c]) / 4;
        }
    src = dst;
    W = w2;
    H = h2;
  }
  const t = new DataTexture(mips[0].data, w, h, ch === 1 ? RedFormat : ch === 2 ? RGFormat : RGBAFormat, HalfFloatType);
  t.mipmaps = mips;
  t.generateMipmaps = false;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
export const paper = (w, h) => {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  return cv.getContext('2d', { willReadFrequently: true });
};
