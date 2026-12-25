import { DataTexture, DataUtils, RedFormat, RGFormat, RGBAFormat, HalfFloatType, LinearFilter, LinearMipmapLinearFilter } from 'three';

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
