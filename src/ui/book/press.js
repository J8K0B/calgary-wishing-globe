// What heat does to leather, and ink to paper. Plain arrays go in, RGBA comes out, nothing of the page is touched: the same code runs in a worker
// (press.worker.js) while the pages of the Brand Book are turning, and in the page where there may be none.
//
//   field(o)    how far every point is from the bars of a brand, and how hard the iron pressed there: what a burn is made of
//   sear(o)     one moment of a burn, from the glowing iron to the cold brand, on clear ground
//   patch(o)    a piece of hide with a seam round it: bare, with the smith's chalk on it, or branded
//   hide(o)     a seamless tile of leather           tool(o)   leather that has been carved: the cover
//   concho(o)   the brass button on the strap
//   print(o)    a letterpress print in up to three inks
const G = 256,
  M = G - 1,
  TAU = Math.PI * 2;
const { min, max, abs, sqrt, exp, hypot, sin, cos, round, floor, ceil, PI } = Math;
const mix = (a, b, t) => a + (b - a) * t,
  sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const step = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const dice = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---- seamless tiles of unevenness, made once -------------------------------------------------------------------------------------
let tiles = null;
function grain() {
  if (tiles) return tiles;
  const r = dice(19831015),
    add = (out, cell, k) => {
      const m = G / cell,
        l = Float32Array.from({ length: m * m }, r),
        f = (t) => t * t * (3 - 2 * t);
      for (let y = 0; y < G; y++)
        for (let x = 0; x < G; x++) {
          const u = x / cell,
            v = y / cell,
            i = floor(u),
            j = floor(v),
            a = f(u - i),
            i1 = (i + 1) % m,
            j1 = ((j + 1) % m) * m,
            j0 = j * m;
          out[y * G + x] += k * mix(mix(l[j0 + i], l[j0 + i1], a), mix(l[j1 + i], l[j1 + i1], a), f(v - j));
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
    fine = new Float32Array(G * G),
    skin = new Float32Array(G * G);
  add(soft, 64, 1);
  add(soft, 32, 0.8);
  add(soft, 16, 0.5);
  add(soft, 8, 0.24);
  add(fine, 8, 0.5);
  add(fine, 4, 0.8);
  add(fine, 2, 0.9);
  add(fine, 1, 0.35);
  level(soft);
  level(fine);
  // the skin of a cow: little cushions of every size with creases between them
  const c = 8,
    m = G / c,
    px = Float32Array.from({ length: m * m }, () => 0.12 + r() * 0.76),
    py = Float32Array.from({ length: m * m }, () => 0.12 + r() * 0.76);
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      const q = y * G + x,
        u = (x + (fine[q] - 0.5) * 5) / c,
        v = (y + (fine[(q + 77 * G + 31) % (G * G)] - 0.5) * 5) / c,
        i = floor(u),
        j = floor(v);
      let a = 9,
        b = 9;
      for (let dj = -1; dj < 2; dj++)
        for (let di = -1; di < 2; di++) {
          const n = ((j + dj + m) % m) * m + ((i + di + m) % m),
            d = hypot(i + di + px[n] - u, j + dj + py[n] - v);
          if (d < a) {
            b = a;
            a = d;
          } else if (d < b) b = d;
        }
      skin[q] = step(0, 0.34, b - a) * (0.7 + 0.3 * (1 - a));
    }
  return (tiles = { soft, fine, skin });
}

/** Box blur, twice over; 0..1 comes out of an 8 bit picture. */
function blur(src, w, h, r, k = 1 / 255) {
  let a = new Float32Array(w * h),
    b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = src[i] * k;
  if (r < 1) return a;
  const run = (from, to, len, by, lines, next) => {
    const q = 1 / (2 * r + 1);
    for (let l = 0; l < lines; l++) {
      const o = l * next;
      let s = 0;
      for (let i = -r; i <= r; i++) s += from[o + min(len - 1, max(0, i)) * by];
      for (let i = 0; i < len; i++) {
        to[o + i * by] = s * q;
        s += from[o + min(len - 1, i + r + 1) * by] - from[o + max(0, i - r) * by];
      }
    }
  };
  for (let i = 0; i < 2; i++) {
    run(a, b, w, 1, h, w);
    run(b, a, h, w, w, 1);
  }
  return a;
}

/** How far every pixel is from the edge of a shape, negative inside. mask: how much of each pixel it covers, 8 bit. Two sweeps, one there and one back. */
function away(mask, w, h) {
  const sweep = (inner) => {
    const q = new Float32Array(w * h),
      D = Math.SQRT2;
    for (let i = 0; i < q.length; i++) {
      const m = inner ? 1 - mask[i] / 255 : mask[i] / 255;
      q[i] = m >= 0.5 ? 0 : m > 0 ? 0.5 - m : 1e6;
    }
    for (const s of [1, -1])
      for (let n = 0; n < q.length; n++) {
        const i = s > 0 ? n : q.length - 1 - n,
          x = i % w,
          y = (i - x) / w,
          px = s > 0 ? x > 0 : x < w - 1,
          nx = s > 0 ? x < w - 1 : x > 0,
          up = s > 0 ? y > 0 : y < h - 1;
        let v = q[i];
        if (px) v = min(v, q[i - s] + 1);
        if (up) {
          v = min(v, q[i - s * w] + 1);
          if (px) v = min(v, q[i - s * w - s] + D);
          if (nx) v = min(v, q[i - s * w + s] + D);
        }
        q[i] = v;
      }
    return q;
  };
  const out = sweep(false),
    inn = sweep(true);
  for (let i = 0; i < out.length; i++) out[i] -= inn[i];
  return out;
}

/** How thick the strokes of a shape are, on the whole: what it covers against the length of its edge. */
function strokes(mask, w, h) {
  let area = 0,
    edge = 1;
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      area += mask[i];
      edge += hypot(mask[i + 1] - mask[i], mask[i + w] - mask[i]);
    }
  return (2 * area) / edge;
}

// ---- the burn ----------------------------------------------------------------------------------------------------------------------
/** bars: straight pieces [x0, y0, x1, y1, ...] in pixels of a picture w x h; width: of a bar; mask: a letter from a typeface, if there is one. Out come, in
 *  widths of a bar, the distance from the edge (negative inside) of every point, no further than `reach`, and the pressure of the iron, 0..1. */
export function field({ w, h, bars, width, mask = null, seed = 1, reach = 1.3 }) {
  const { soft, fine } = grain(),
    r = dice(seed),
    d = new Float32Array(w * h).fill(1e9),
    far = width * (reach + 0.5),
    ox = (r() * G) | 0,
    oy = (r() * G) | 0;
  for (let i = 0; i < bars.length; i += 4) {
    const ax = bars[i],
      ay = bars[i + 1],
      dx = bars[i + 2] - ax,
      dy = bars[i + 3] - ay,
      l = dx * dx + dy * dy || 1e-9,
      x0 = max(0, floor(min(ax, ax + dx) - far)),
      x1 = min(w - 1, ceil(max(ax, ax + dx) + far)),
      y0 = max(0, floor(min(ay, ay + dy) - far)),
      y1 = min(h - 1, ceil(max(ay, ay + dy) + far));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const u = x + 0.5 - ax,
          v = y + 0.5 - ay,
          t = sat((u * dx + v * dy) / l),
          a = u - t * dx,
          b = v - t * dy,
          q = a * a + b * b,
          j = y * w + x;
        if (q < d[j]) d[j] = q;
      }
  }
  // the hand leans to one side, the hide gives way here and there, and the edge of an iron is never quite true
  const turn = r() * TAU,
    lean = 0.16 + r() * 0.14,
    p = new Float32Array(w * h),
    k = 40 / width,
    set = mask && away(mask, w, h),
    thin = set ? min(1, max(1, strokes(mask, w, h)) / width) : 1; // a letter of many thin strokes is burnt with a finer iron, or it would close up
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x,
        s = set ? min(sqrt(d[j]), set[j] / thin + width / 2) : sqrt(d[j]);
      if (s > far) {
        d[j] = 9;
        continue;
      }
      const low = soft[(((y * k * 0.55 + oy) | 0) & M) * G + (((x * k * 0.55 + ox) | 0) & M)],
        mid = soft[(((y * k * 2.6 + ox) | 0) & M) * G + (((x * k * 2.6 + oy) | 0) & M)],
        g = fine[((y + oy) & M) * G + ((x + ox) & M)];
      d[j] = s / width - 0.5 + (mid - 0.5) * 0.13 + (g - 0.5) * 0.05;
      p[j] = sat(0.74 + (cos(turn) * (x / w - 0.5) + sin(turn) * (y / h - 0.5)) * lean * 2 + (low - 0.5) * 0.7 + (g - 0.5) * 0.12);
    }
  return { d, p };
}
/** The colour of a burn at one point, written to out[0..3]: straight colour and how much it covers. d in widths of a bar, p pressure,
 *  heat 1 (the iron has just gone) .. 0 (cold), dark 0..1: how far it has charred, ground: leather shows a pale rim, paper does not. */
const C = [0, 0, 0, 0];
function burnt(d, p, heat, dark, rim) {
  let a, R, Gr, B;
  // char: first the edges, where the iron lies hardest, then inward
  const inside = step(0.05, -0.07, d),
    reach = -0.62 * dark - 0.02,
    char = inside * step(reach - 0.14, reach + 0.1, d) * step(0, 0.12, dark),
    core = step(-0.12, -0.42, d);
  // cold: nearly black along the edge, brown in the middle, and lighter where the iron did not press
  const v = 0.2 + core * 0.42 * (1.35 - p) + (1 - p) * 0.5;
  R = mix(28, 122, v);
  Gr = mix(13, 72, v);
  B = mix(7, 40, v);
  a = char * mix(0.99, 0.8, sat((1 - p) * core * 1.2));
  if (inside > char) {
    // not charred yet: raw leather turning brown
    const t = (inside - char) * 0.72 * min(1, dark * 3 + heat);
    R = (R * a + 120 * t) / (a + t || 1);
    Gr = (Gr * a + 62 * t) / (a + t || 1);
    B = (B * a + 28 * t) / (a + t || 1);
    a = min(1, a + t);
  }
  // round the bar the hide is scorched, and right beside it there is a pale line where it has been pushed up
  const out = max(0, d);
  if (d > -0.05) {
    const s = 0.46 * exp(-out / 0.2) * (0.55 + 0.6 * p) * min(1, dark * 1.6) * (1 - a),
      l = rim * 0.62 * step(0.02, 0.09, d) * step(0.24, 0.11, d) * dark * (1 - a);
    const t = a + s + l;
    if (t > 0.002) {
      R = (R * a + 72 * s + 246 * l) / t;
      Gr = (Gr * a + 34 * s + 214 * l) / t;
      B = (B * a + 14 * s + 168 * l) / t;
      a = min(1, t);
    }
  }
  if (heat > 0.004) {
    // embers: the middle is hot longest
    const h = heat * inside * (0.45 + 0.75 * p) * mix(step(-0.02 - 0.2 * (1 - heat), -0.4, d), 1, heat ** 3 * 0.6),
      hot = sat(h * 1.25),
      halo = heat * heat * 0.5 * exp(-out / 0.36) * (1 - inside);
    R = mix(R, 255, max(hot, halo * 1.2));
    Gr = mix(Gr, 74 + 150 * hot * hot, max(hot, halo));
    B = mix(B, 12 + 96 * hot ** 4, max(hot, halo));
    a = max(a, hot, halo);
  }
  C[0] = R;
  C[1] = Gr;
  C[2] = B;
  C[3] = a;
}
/** f: from field(). into: an RGBA array to write to, or none. */
export function sear({ f, heat = 0, dark = 1, rim = 1, into }) {
  const { d, p } = f,
    out = into || new Uint8ClampedArray(d.length * 4);
  for (let i = 0, j = 0; i < d.length; i++, j += 4) {
    if (d[i] > 1.3) {
      out[j + 3] = 0;
      continue;
    }
    burnt(d[i], p[i], heat, dark, rim);
    out[j] = C[0];
    out[j + 1] = C[1];
    out[j + 2] = C[2];
    out[j + 3] = C[3] * 255;
  }
  return out;
}
/** A cold brand on clear ground. */
export const brand = (o) => sear({ f: field(o), rim: o.rim ?? 0.35 });

// ---- leather -----------------------------------------------------------------------------------------------------------------------
export const HIDES = {
  // [the skin, its creases, how deep the grain is]
  tan: [[204, 149, 94], [128, 78, 38], 0.55],
  saddle: [[134, 74, 36], [58, 27, 12], 1],
  dark: [[92, 48, 25], [38, 18, 9], 1],
};
/** Light from the upper left on a height field; writes colour. shade(i) may change colour[0..2]. */
function light(H, w, h, relief, paint, out) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        j = i * 4;
      if (!paint(i, x, y)) {
        out[j + 3] = C[3] * 255;
        out[j] = C[0];
        out[j + 1] = C[1];
        out[j + 2] = C[2];
        continue;
      }
      const gx = H[y * w + min(w - 1, x + 1)] - H[y * w + max(0, x - 1)],
        gy = H[min(h - 1, y + 1) * w + x] - H[max(0, y - 1) * w + x],
        l = (gx * 0.6 + gy * 0.8) * relief,
        k = 1 + (l > 0 ? min(0.62, l) : max(-0.6, l * 0.9)),
        s = l > 0.1 ? min(0.34, (l - 0.1) * 0.5) * 255 : 0;
      out[j] = C[0] * k + s;
      out[j + 1] = C[1] * k + s * 0.86;
      out[j + 2] = C[2] * k + s * 0.66;
      out[j + 3] = C[3] * 255;
    }
  return out;
}
/** A seamless tile, 256 square, k times as large. */
export function hide({ tone = 'saddle', k = 1 }) {
  const { soft, fine, skin } = grain(),
    S = G * k,
    [a, b, deep] = HIDES[tone],
    H = new Float32Array(S * S),
    at = (x, y) => ((y / k) & M) * G + ((x / k) & M),
    out = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) H[y * S + x] = skin[at(x, y)] * 0.7 * deep + fine[(y & M) * G + (x & M)] * 0.3;
  // round the seam the slopes must meet as well, so the border is lit from a wrapped copy
  const W = (x) => (x + S) % S;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x,
        q = at(x, y),
        gx = H[y * S + W(x + 1)] - H[y * S + W(x - 1)],
        gy = H[W(y + 1) * S + x] - H[W(y - 1) * S + x],
        l = 1 + max(-0.3, min(0.3, (gx * 0.6 + gy * 0.8) * 0.42)),
        t = sat((1 - skin[q]) * 0.5 * deep + (soft[(q * 1 + 91) & (G * G - 1)] - 0.5) * 0.5 + 0.12);
      for (let c = 0; c < 3; c++) out[i * 4 + c] = mix(a[c], b[c], t) * l;
      out[i * 4 + 3] = 255;
    }
  return out;
}

/** A piece of hide, w x h pixels with a margin for its shadow. bars, width: the brand. state: 'bare' | 'chalk' | 'found' | 'none' (without any brand, for a burn
 *  that is drawn over it). seam: a waxed thread along the edge. */
export function patch({ w, h, bars, width, mask, seed = 1, state = 'found', tone = 'tan', seam = true, margin = 0.05 }) {
  const { soft, fine, skin } = grain(),
    r = dice(seed),
    S = min(w, h),
    m = S * margin,
    hw = w / 2 - m,
    hh = h / 2 - m,
    R = S * 0.12,
    [A, B, deep] = HIDES[tone],
    H = new Float32Array(w * h),
    edge = new Float32Array(w * h),
    thread = new Float32Array(w * h),
    ox = (r() * G) | 0,
    oy = (r() * G) | 0,
    f = state === 'found' || state === 'chalk' ? field({ w, h, bars, width, mask, seed }) : null,
    g = max(1, S / 190), // how large the grain is
    pitch = S * 0.062,
    inset = S * 0.056,
    phase = r() * pitch,
    wob = S * 0.012;
  const at = (x, y, k) => ((((y * k + oy) | 0) & M) * G + (((x * k + ox) | 0) & M)) | 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        u = x + 0.5 - w / 2,
        v = y + 0.5 - h / 2,
        low = soft[at(x, y, 90 / S)] - 0.5,
        qx = abs(u) - hw + R,
        qy = abs(v) - hh + R,
        e = -(hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - R) + low * wob; // inside is positive, in pixels
      edge[i] = e;
      if (e < -1) continue;
      let t = skin[at(x, y, 1.15 / g)] * 0.32 * deep + fine[((y + oy) & M) * G + ((x + ox) & M)] * 0.1;
      t += 0.55 * step(0, S * 0.03, e); // the edge has been rounded off with a bone
      if (seam) {
        // where along the edge: straight pieces, and arcs at the corners
        const s = (qx > 0 && qy > 0 ? Math.atan2(qy, qx) * R + (u > 0 ? 0 : 7) : qx > qy ? v + 1e4 : u + 1e4) + phase,
          a = ((s % pitch) + pitch) % pitch,
          off = e - inset,
          n = a / pitch - 0.5,
          c = hypot(max(0, abs(n) - 0.27) * pitch, off - n * pitch * 0.16) / (S * 0.0105);
        t -= 0.34 * step(S * 0.02, 0, abs(off));
        if (c < 1) {
          thread[i] = step(1, 0.72, c);
          t = mix(t, 0.72 + 0.5 * sqrt(1 - c * c) + 0.05 * sin(a * 9 + off * 6), thread[i]);
        } else if (hypot((abs(n) - 0.5) * pitch, off) < S * 0.009) t -= 0.5;
      }
      if (f && state === 'found') t -= 0.62 * step(0.09, -0.09, f.d[i]) - 0.1 * step(0.02, 0.09, f.d[i]) * step(0.26, 0.12, f.d[i]);
      H[i] = t;
    }
  const lie = S * 0.018,
    out = new Uint8ClampedArray(w * h * 4);
  return light(
    H,
    w,
    h,
    1.25 * sqrt(g),
    (i, x, y) => {
      const e = edge[i];
      if (e < 0.6) {
        // the shadow it throws on the page
        const X = max(0, round(x - lie * 0.6)),
          Y = max(0, round(y - lie)),
          s = edge[Y * w + X],
          a = 0.42 * step(-m * 0.8, m * 0.5, s) * (e > -0.4 ? 1 : 1);
        C[0] = 52;
        C[1] = 30;
        C[2] = 14;
        C[3] = a;
        if (e > -0.6) {
          const t = sat(e / 1.2 + 0.5);
          C[0] = mix(52, B[0] * 0.8, t);
          C[1] = mix(30, B[1] * 0.8, t);
          C[2] = mix(14, B[2] * 0.8, t);
          C[3] = mix(a, 1, t);
        }
        return false;
      }
      const q = at(x, y, 1.15 / g),
        cloud = soft[at(x, y, 60 / S)] - 0.5,
        worn = step(S * 0.05, 0, e) * 0.5,
        t = sat((1 - skin[q]) * 0.26 * deep + cloud * 0.55 + worn + 0.06);
      let c0 = mix(A[0], B[0], t),
        c1 = mix(A[1], B[1], t),
        c2 = mix(A[2], B[2], t);
      if (thread[i]) {
        c0 = mix(c0, 232, thread[i]);
        c1 = mix(c1, 214, thread[i]);
        c2 = mix(c2, 178, thread[i]);
      }
      if (f) {
        if (state === 'found') {
          burnt(f.d[i], f.p[i], 0, 1, 0.75);
          const a = C[3];
          c0 = mix(c0, C[0], a);
          c1 = mix(c1, C[1], a);
          c2 = mix(c2, C[2], a);
        } else {
          // chalk: it takes on the cushions of the grain and misses the creases
          const lies = fine[(((y * 1.3 + oy) | 0) & M) * G + (((x * 1.3 + ox) | 0) & M)] * 0.55 + skin[q] * 0.5,
            a = step(0.02, -0.26, f.d[i]) * (0.34 + 0.66 * step(0.42, 0.74, lies)) * 0.84;
          c0 = mix(c0, 250, a);
          c1 = mix(c1, 240, a);
          c2 = mix(c2, 220, a);
        }
      }
      C[0] = c0;
      C[1] = c1;
      C[2] = c2;
      C[3] = 1;
      return true;
    },
    out,
  );
}

/** Carved leather. up: what stands out, 8 bit, w x h; cut: lines of the swivel knife; mat: where the ground is beaten down with a small stamp.
 *  gold: what has been burnt or coloured on it. seam: a thread along the edge. */
export function tool({ w, h, up, cut, mat, gold, unit = w / 100, tone = 'saddle', seed = 1 }) {
  const { soft, fine, skin } = grain(),
    [A, B] = HIDES[tone],
    U = blur(up, w, h, max(1, round(unit * 0.55))),
    F = blur(up, w, h, 1),
    K = blur(cut, w, h, max(1, round(unit * 0.12))),
    N = blur(mat, w, h, 1),
    H = new Float32Array(w * h),
    o = seed & M,
    dot = unit * 1.15;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        s = skin[(((y / unit) * 3.2) & M) * G + (((x / unit) * 3.2) & M)],
        row = floor(y / dot),
        u = (x / dot + (row & 1) * 0.5) % 1,
        v = (y / dot) % 1,
        bead = max(0, 1 - hypot(u - 0.5, v - 0.5) * 2.1);
      H[i] =
        U[i] * 0.95 +
        F[i] * 0.5 -
        K[i] * 1.15 +
        s * 0.12 * (1 - N[i]) +
        fine[((y + o) & M) * G + (x & M)] * 0.07 +
        N[i] * (bead * 0.5 - 0.55);
    }
  const L = blur(H, w, h, max(2, round(unit * 1.5)), 1),
    out = new Uint8ClampedArray(w * h * 4),
    k = 0.72 * sqrt(unit / 2);
  return light(
    H,
    w,
    h,
    k,
    (i, x, y) => {
      const dye = sat(
          (L[i] - H[i]) * 0.95 +
            K[i] * 0.55 +
            N[i] * 0.3 +
            (soft[(((y / unit) * 1.3 + 40) & M) * G + (((x / unit) * 1.3) & M)] - 0.5) * 0.5 +
            0.08,
        ),
        ink = gold ? gold[i] / 255 : 0;
      C[0] = mix(mix(A[0] * 1.08, B[0] * 0.62, dye), 226, ink * 0.86);
      C[1] = mix(mix(A[1] * 1.08, B[1] * 0.62, dye), 184, ink * 0.86);
      C[2] = mix(mix(A[2] * 1.08, B[2] * 0.62, dye), 112, ink * 0.86);
      C[3] = 1;
      return true;
    },
    out,
  );
}

/** The button on the strap: brass, scalloped, with a sun of flutes and a star in the middle. */
export function concho({ S }) {
  const out = new Uint8ClampedArray(S * S * 4),
    { fine, soft } = grain(),
    H = (u, v) => {
      const r = hypot(u, v),
        a = Math.atan2(v, u),
        n = 16,
        rim = 0.93 + 0.045 * cos(a * n);
      if (r > rim) return 0;
      let z = 0.42 * sqrt(max(0, 1 - (r / rim) ** 6));
      z += 0.16 * step(0.86, 0.8, r) * step(0.5, 0.58, r) * (0.5 + 0.5 * cos(a * n)) * 0.9;
      z -= 0.1 * step(0.04, 0, abs(r - 0.49));
      const t = (((a + PI / 2) / TAU) * 5 + 50.5) % 1,
        s = abs(t - 0.5) * 2, // a star with five rays
        edge = mix(0.17, 0.42, s ** 1.5);
      if (r < 0.46) z += 0.34 * step(edge + 0.03, edge - 0.06, r) * (1.1 - r) + 0.05 * (1 - s);
      return z;
    };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = ((x + 0.5) / S) * 2 - 1,
        v = ((y + 0.5) / S) * 2 - 1,
        r = hypot(u, v),
        rim = 0.93 + 0.045 * cos(Math.atan2(v, u) * 16),
        e = 1.6 / S,
        a = sat((rim - r) / (e * 1.4) + 0.5),
        i = (y * S + x) * 4;
      if (a <= 0) continue;
      const gx = (H(u + e, v) - H(u - e, v)) / (2 * e),
        gy = (H(u, v + e) - H(u, v - e)) / (2 * e),
        l = 1 / sqrt(1 + gx * gx * 0.4 + gy * gy * 0.4),
        d = (gx * 0.5 + gy * 0.78) * 0.62 * l,
        n = fine[(y & M) * G + (x & M)] - 0.5,
        w = soft[(y & M) * G + (x & M)] - 0.5,
        b = sat(0.5 + d * 0.62 + n * 0.05 + w * 0.12 - max(0, r - 0.8) * 0.5),
        s = max(0, d - 0.34) * 1.5;
      out[i] = min(255, mix(62, 236, b) + 255 * s);
      out[i + 1] = min(255, mix(32, 178, b * b * 0.5 + b * 0.5) + 240 * s);
      out[i + 2] = min(255, mix(10, 92, b * b) + 190 * s);
      out[i + 3] = 255 * a;
    }
  return out;
}

// ---- the print ---------------------------------------------------------------------------------------------------------------------
/** plates: [{ mask, ink: [r, g, b], dx, dy }], 8 bit masks of w x h; they are printed one over the other and the inks let each other shine through.
 *  unit: pixels per hundredth of the width. Comes out on clear ground: where there is no ink, there is paper. */
export function print({ w, h, plates, seed = 1, unit = w / 100, load = 1 }) {
  const { soft, fine } = grain(),
    r = dice(seed),
    out = new Uint8ClampedArray(w * h * 4),
    T = [new Float32Array(w * h).fill(1), new Float32Array(w * h).fill(1), new Float32Array(w * h).fill(1)],
    rad = max(1, round(unit * 0.42));
  for (const { mask, ink, dx = 0, dy = 0, press = 1 } of plates) {
    const b = blur(mask, w, h, rad),
      o = Array.from({ length: 6 }, () => (r() * G) | 0),
      a = r() * TAU,
      lean = 0.1 + r() * 0.1,
      tx = (cos(a) * lean) / w,
      ty = (sin(a) * lean) / h,
      sx = round(dx * unit),
      sy = round(dy * unit),
      kn = 1.9 / unit,
      kl = 0.62 / unit,
      kf = max(0.7, 2.6 / unit);
    for (let y = 0; y < h; y++) {
      const Y = y - sy;
      if (Y < 0 || Y >= h) continue;
      for (let x = 0; x < w; x++) {
        const X = x - sx;
        if (X < 0 || X >= w) continue;
        const m = b[Y * w + X];
        if (m < 0.12) continue;
        const mid = soft[(((y * kn * 3 + o[1]) | 0) & M) * G + (((x * kn * 3 + o[0]) | 0) & M)] - 0.5,
          low = soft[(((y * kl + o[3]) | 0) & M) * G + (((x * kl + o[2]) | 0) & M)] - 0.5,
          g = fine[(((y * kf + o[5]) | 0) & M) * G + (((x * kf + o[4]) | 0) & M)],
          c = step(0.4, 0.62, m + mid * 0.24 + (g - 0.5) * 0.1); // the knife was held by a hand
        if (c < 0.01) continue;
        // the ink is thin where the sheet was hollow, and has been squeezed to the edges
        const p = press * load + tx * (x - w / 2) * 2 + ty * (y - h / 2) * 2 + low * 0.62 + mid * 0.16,
          rim = step(1, 0.72, m),
          lies = step(0.1, 0.5, p * 0.92 - (1 - g) * 0.62 + rim * 0.2),
          q = c * (0.42 + 0.56 * lies) * (0.9 + 0.1 * rim),
          i = y * w + x;
        T[0][i] *= 1 - q * (1 - ink[0] / 255);
        T[1][i] *= 1 - q * (1 - ink[1] / 255);
        T[2][i] *= 1 - q * (1 - ink[2] / 255);
      }
    }
  }
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const a = T[0][i],
      b = T[1][i],
      c = T[2][i],
      al = 1 - min(a, b, c);
    if (al < 0.004) continue;
    out[j] = ((a - 1 + al) / al) * 255;
    out[j + 1] = ((b - 1 + al) / al) * 255;
    out[j + 2] = ((c - 1 + al) / al) * 255;
    out[j + 3] = al * 255;
  }
  return out;
}

export const JOBS = { brand, patch, hide, tool, concho, print };
