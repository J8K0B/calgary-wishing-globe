import { CatmullRomCurve3, Vector3 } from 'three';
import { P } from '../../../core/palette.js';
import { R_IN } from '../../../core/layout.js';
import { TAU, clamp, noise3, lerp } from '../../../core/random.js';

// Shapes that grow: swept stems whose section may flare and swell, snow lying along them, single needles and leaves.
// Builders return raw arrays { p, n, g, i } for Kit.emit plus, per vertex, c colour, s shade, w sway weight, b bow, x aux; `put` hands them all over.

const rgb = (c) => (typeof c === 'string' ? P[c] : c);
/** Mix two colours in sRGB, in 20 steps so the kit's colour cache stays small. */
export function mix(a, b, t) {
  const A = rgb(a),
    B = rgb(b),
    q = Math.round(clamp(t) * 20) / 20;
  const f = (s) => Math.round(((A >> s) & 255) + (((B >> s) & 255) - ((A >> s) & 255)) * q);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}
export const raw = () => ({ p: [], n: [], g: [], i: [], c: [], s: [], w: [], b: [], x: [] });

export function put(k, r, o = {}) {
  const n = r.p.length / 3;
  if (!n) return k;
  let c = 0,
    s = 0,
    w = 0;
  const m = { ...o };
  if (r.c?.length) m.tint = () => r.c[c++];
  if (r.s?.length) m.shade = () => r.s[s++];
  if (r.w?.length) m.wind = () => r.w[w++];
  k.emit(r, m);
  // aux of its own for every vertex
  if (r.x?.length) {
    const a = k.mov.a,
      at = k.mov.n - n * 4 + 3;
    for (let i = 0; i < n; i++) a[at + i * 4] = Math.round(clamp(r.x[i]) * 255);
  }
  if (r.b?.length) {
    const a = k.ink.a,
      at = k.ink.n - n * 2;
    for (let i = 0; i < n * 2; i++) a[at + i] = Math.round(clamp(r.b[i]) * 65535);
  }
  return k;
}

export const curveOf = (pts) =>
  pts.getPointAt
    ? pts
    : new CatmullRomCurve3(
        pts.map((q) => (q.isVector3 ? q : new Vector3(...q))),
        false,
        'centripetal',
      );

const T = new Vector3(),
  C = new Vector3(),
  B = new Vector3();
/** Parallel-transport frames at the given parameters: [{ p, t, n, b }]. */
export function framesOf(curve, ts, up = null) {
  let n = null;
  const out = [];
  for (const t of ts) {
    const p = curve.getPointAt(t, new Vector3());
    curve.getTangentAt(t, T);
    n = (n ?? up ?? (Math.abs(T.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0))).clone();
    n.addScaledVector(T, -n.dot(T)).normalize();
    out.push({ p, t: T.clone(), n, b: new Vector3().crossVectors(T, n) });
  }
  return out;
}
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

/**
 * Sweep a ring along a curve. radius(t, a, y) may change round the ring, so trunks flare, flute and swell; normals follow the finished surface.
 * look(t, a, r) -> { c, s, w } per vertex. start: where the seam runs, in turns; warp: 0..1 -> 0..1 to crowd columns. o.ref: radius that measures the grain round the stem. o.tip closes the end in a point.
 */
export function sweep(points, radius, { seg = 8, n = 10, rows, ref, look, tip = false, up = null, warp = (u) => u, start = 0 } = {}) {
  const curve = curveOf(points),
    len = curve.getLength(),
    ts = rows || steps(n),
    nr = ts.length,
    fr = framesOf(curve, ts, up),
    R0 = ref ?? radius(0.3, 0, 0),
    o = raw();
  for (let i = 0; i < nr; i++) {
    const f = fr[i],
      t = ts[i];
    for (let j = 0; j <= seg; j++) {
      const a = (start + warp(j / seg)) * TAU,
        a1 = j === seg ? (start + warp(0)) * TAU : a,
        ca = Math.cos(a1),
        sa = Math.sin(a1),
        R = radius(t, a1, t * len);
      o.p.push(f.p.x + (f.n.x * ca + f.b.x * sa) * R, f.p.y + (f.n.y * ca + f.b.y * sa) * R, f.p.z + (f.n.z * ca + f.b.z * sa) * R);
      o.g.push(t * len, a * R0);
      if (look) {
        const l = look(t, a1, R);
        if (l.c != null) o.c.push(l.c);
        if (l.s != null) o.s.push(l.s);
        if (l.w != null) o.w.push(l.w);
      }
    }
  }
  const at = (i, j, v) => v.fromArray(o.p, (i * (seg + 1) + j) * 3),
    u0 = new Vector3(),
    u1 = new Vector3(),
    v0 = new Vector3(),
    v1 = new Vector3();
  for (let i = 0; i < nr; i++)
    for (let j = 0; j <= seg; j++) {
      at(i, j === 0 ? seg - 1 : j - 1, u0);
      at(i, j === seg ? 1 : j + 1, u1);
      at(Math.max(0, i - 1), j, v0);
      at(Math.min(nr - 1, i + 1), j, v1);
      u1.sub(u0);
      v1.sub(v0);
      u1.cross(v1);
      if (u1.lengthSq() < 1e-14) u1.copy(fr[i].t);
      u1.normalize();
      o.n.push(u1.x, u1.y, u1.z);
    }
  for (let i = 0; i < nr - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + 1,
        c = a + seg + 1,
        d = c + 1;
      o.i.push(a, b, d, a, d, c);
    }
  if (tip) {
    const f = fr[nr - 1],
      R = radius(1, 0, len),
      k = o.p.length / 3,
      base = (nr - 1) * (seg + 1),
      l = look?.(1, 0, R);
    o.p.push(f.p.x + f.t.x * R * tip, f.p.y + f.t.y * R * tip, f.p.z + f.t.z * R * tip);
    o.n.push(f.t.x, f.t.y, f.t.z);
    o.g.push(len + R, 0);
    if (l) {
      if (l.c != null) o.c.push(l.c);
      if (l.s != null) o.s.push(l.s);
      if (l.w != null) o.w.push(l.w);
    }
    for (let j = 0; j < seg; j++) o.i.push(base + j, base + j + 1, k);
  }
  return o;
}

/** Snow lying along the upper side of a limb: a soft loaf that thins, breaks and starts again. thick(t) in world units; at or below 0 it hides in the wood. */
export function snowOnLimb(points, radius, thick, { seg = 4, n = 8, from = 0, to = 1, wind } = {}) {
  const curve = curveOf(points),
    o = raw(),
    ts = steps(n).map((t) => lerp(from, to, t)),
    U = new Vector3();
  for (const t of ts) {
    curve.getPointAt(t, C);
    curve.getTangentAt(t, T);
    U.set(0, 1, 0).addScaledVector(T, -T.y);
    const flat = U.length();
    U.normalize();
    B.crossVectors(T, U);
    let r = 0;
    for (let q = 0; q < 4; q++) r += radius(t, (q / 4) * TAU, 0) / 4;
    const f = (t - from) / (to - from),
      h = thick(t) * clamp((flat - 0.35) * 2.2) * Math.sqrt(clamp(Math.min(f, 1 - f) * 7)),
      k = Math.max(-r * 0.5, h);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg - 0.5) * Math.PI,
        sx = Math.sin(a),
        cy = Math.cos(a),
        w = r * 0.8 + Math.max(0, k) * 0.5 * Math.sin(2 * Math.abs(a)),
        x = sx * w,
        y = r * 0.42 + cy * (r * 0.58 + k); // the edges tuck into the bark
      o.p.push(C.x + B.x * x + U.x * y, C.y + B.y * x + U.y * y, C.z + B.z * x + U.z * y);
      const nx = sx * (r * 0.58 + k),
        ny = cy * w + 1e-5,
        l = Math.hypot(nx, ny);
      o.n.push((B.x * nx + U.x * ny) / l, (B.y * nx + U.y * ny) / l, (B.z * nx + U.z * ny) / l);
      o.g.push(t, a);
      if (wind) o.w.push(wind(t));
    }
  }
  for (let i = 0; i < ts.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + 1,
        c = a + seg + 1,
        d = c + 1;
      o.i.push(a, b, d, a, d, c);
    }
  return o;
}

/** Add one needle to raw arrays: a ribbon the shader turns toward the eye. `dir` must be a unit vector. */
export function needle(o, x, y, z, dx, dy, dz, len, half, { c, tip = 0.35, w0 = 0, w1 = 0.1, s0 = 1, s1 = 1, g0 = 0, g1 = 1 } = {}) {
  const k = o.p.length / 3,
    W = half / 0.02;
  for (let e = 0; e < 2; e++)
    for (let q = 0; q < 2; q++) {
      o.p.push(x + dx * len * e, y + dy * len * e, z + dz * len * e);
      o.n.push(dx, dy, dz);
      o.g.push(e ? g1 : g0, q * 2 - 1);
      o.b.push(q, W * (e ? tip : 1));
      if (c != null) o.c.push(c);
      o.w.push(e ? w1 : w0);
      o.s.push(e ? s1 : s0);
    }
  o.i.push(k, k + 1, k + 3, k, k + 3, k + 2);
}

/** Height of the ground at a point of a piece's own frame, in that frame. */
export const land = (ctx, h, x, z) => {
  const c = Math.cos(h.at.h ?? 0),
    s = Math.sin(h.at.h ?? 0);
  return ctx.terrain.heightAt(h.at.x + x * c + z * s, h.at.z - x * s + z * c) - h.at.y;
};

/** Largest distance from the globe's axis at height y that keeps `pad` clear of the glass. */
export const glassAt = (y, pad = 0.1) => Math.sqrt(Math.max(0.01, R_IN * R_IN - y * y)) - pad;
/** Push a point (Vector3) inward until `pad` lies between it and the glass. */
export function keepInside(v, pad = 0.1) {
  const m = glassAt(v.y, pad),
    h = Math.hypot(v.x, v.z);
  if (h > m) {
    v.x *= m / h;
    v.z *= m / h;
  }
  return v;
}

/** Bark swellings: smooth signed noise on a stem, seamless round it. */
export const lumps =
  (seed, amp, f = 3, along = 9) =>
  (t, a) =>
    amp * 2 * (noise3(Math.cos(a) * f * 0.5 + seed * 7.3, Math.sin(a) * f * 0.5 + 3.1, t * along + seed) - 0.5);

/** Area-weighted normals; the seam column shares its twin's normal. */
export function smooth(o) {
  const n = new Float32Array(o.p.length),
    map = new Map(),
    id = [];
  for (let i = 0; i < o.p.length; i += 3) {
    const key = `${Math.round(o.p[i] * 2e4)},${Math.round(o.p[i + 1] * 2e4)},${Math.round(o.p[i + 2] * 2e4)}`;
    if (!map.has(key)) map.set(key, i);
    id.push(map.get(key));
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  for (let f = 0; f < o.i.length; f += 3) {
    const A = o.i[f],
      B = o.i[f + 1],
      C = o.i[f + 2];
    a.fromArray(o.p, A * 3);
    b.fromArray(o.p, B * 3).sub(a);
    c.fromArray(o.p, C * 3).sub(a);
    b.cross(c);
    for (const q of [A, B, C]) {
      const m = id[q];
      n[m] += b.x;
      n[m + 1] += b.y;
      n[m + 2] += b.z;
    }
  }
  for (let i = 0; i < id.length; i++) {
    const m = id[i],
      l = Math.hypot(n[m], n[m + 1], n[m + 2]) || 1;
    o.n[i * 3] = n[m] / l;
    o.n[i * 3 + 1] = n[m + 1] / l;
    o.n[i * 3 + 2] = n[m + 2] / l;
  }
  return o;
}
