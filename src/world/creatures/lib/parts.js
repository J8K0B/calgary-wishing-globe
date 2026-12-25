import { Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU, makeRng } from '../../../core/random.js';
import { orient, compact } from './sculpt.js';
import { pack } from '../beasts/flesh.js';

// Parts that are built, not sculpted: locks of hair, eyes, lids, claws, leaves. Everything returns raw arrays { p, n, g, i } for lay().
export const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((q) => q / l);
};
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const hex = (c) =>
  (clamp(Math.round(c[0]), 0, 255) << 16) | (clamp(Math.round(c[1]), 0, 255) << 8) | clamp(Math.round(c[2]), 0, 255);

/** Rows for Flesh.chain that are as wide as they are deep: [x, y, z, r]. */
export const round = (rows) => rows.map((q) => (q.length < 5 ? [...q, q[3]] : q));

/** How much of a place belongs to an arm, worked out along its bones: mixing volumes tears the skin when a hand goes up to the head.
 *  Returns (x, y, z) => { S: 'L' | 'R', all, arm, bend, fore, hand } with shares 0..1 that add up to the arm's part. r0, r1: from which distance to the bones it counts. */
export function armShare({ shoulder: a, elbow: e, wrist: w }, r0 = 0.04, r1 = 0.022) {
  const along = (p, q, s) => {
      const d = add(s, q, -1);
      return dot(add(p, q, -1), d) / dot(d, d);
    },
    far = (p, q, s) => {
      const t = clamp(along(p, q, s));
      return Math.hypot(...add(p, add(q, add(s, q, -1), t), -1));
    };
  return (x, y, z) => {
    const p = [Math.abs(x), y, z],
      all = smoothstep(r0, r1, Math.min(far(p, a, e), far(p, e, w))) * smoothstep(-0.1, 0.5, along(p, a, e)),
      t = along(p, e, w),
      b = smoothstep(-0.26, -0.02, t),
      f = smoothstep(0.02, 0.27, t),
      h = smoothstep(0.86, 1.02, t);
    return { S: x < 0 ? 'R' : 'L', all, arm: all * (1 - b), bend: all * (b - f), fore: all * f * (1 - h), hand: all * f * h };
  };
}
/** The four heaviest of a list of weights. */
export const four = (list) =>
  list
    .filter((q) => q[1] > 0.01)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
/** Weights that are whole after the Kit has rounded them to bytes. One part in 255 too many would throw the vertex two hundredths off, because skinning happens in the space of the world. */
const whole = (list) => {
  const l = four(list),
    sum = l.reduce((s, q) => s + q[1], 0) || 1,
    n = l.map((q) => Math.round((q[1] / sum) * 255));
  n[0] += 255 - n.reduce((s, q) => s + q, 0);
  return l.map((q, i) => [q[0], n[i] / 255]);
};

/** Hand raw arrays to the Kit with everything a skin needs.
 *  bones: index | [[bone, weight], ...] | (x, y, z, i) => list     paint(x, y, z, i, n) => [r, g, b]     shade(x, y, z, i) => 0..1
 *  aux, swing: (x, y, z, i) => 0..1 or a number     flow(x, y, z, n) => the way the hair lies (packed into g) */
export function lay(k, raw, { bones = 0, paint, shade, aux, swing, flow, ...o }) {
  const { p, n: N } = raw,
    n = p.length / 3,
    list = typeof bones === 'function' ? null : typeof bones === 'number' ? [[bones, 1]] : whole(bones);
  let a = 0,
    b = 0,
    c = 0,
    d = 0,
    e = 0,
    g = raw.g || new Array(n * 2).fill(0);
  const nn = (i) => [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
  if (flow) {
    g = new Array(n * 2);
    for (let i = 0; i < n; i++) {
      const q = pack(flow(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], nn(i)));
      g[i * 2] = q[0];
      g[i * 2 + 1] = q[1];
    }
  }
  k.emit(
    { p, n: N, g, i: raw.i, t: raw.t },
    {
      ...o,
      tint: paint
        ? (x, y, z) => {
            const i = a++;
            return hex(paint(x, y, z, i, nn(i)));
          }
        : undefined,
      shade: shade ? (x, y, z) => shade(x, y, z, b++) : undefined,
      aux: typeof aux === 'function' ? (x, y, z) => aux(x, y, z, d++) : aux,
      wind: typeof swing === 'function' ? (x, y, z) => swing(x, y, z, e++) : swing,
      skin: (x, y, z) => list || whole(bones(x, y, z, c++)),
    },
  );
}

const T = new Vector3(),
  N = new Vector3(),
  X = new Vector3(),
  a1 = new Vector3();
/** A lock of hair that ends in a point. pts: [x, y, z, nx, ny, nz] along it, n away from the body. raw.u: place along it per vertex.
 *  sides 2: a little roof, open below, for locks that lie on something; 3 and more: a closed strand. */
export function lock(pts, w, t, sides = 2, root = 0.6, tip = 0.55) {
  const n = pts.length - 1,
    W = sides === 2 ? 3 : sides,
    out = { p: [], n: [], g: [], i: [], u: [] };
  let run = 0;
  for (let j = 0; j <= n; j++) {
    const q = pts[j],
      b = pts[Math.min(n, j + 1)],
      a = pts[Math.max(0, j - 1)],
      u = j / n;
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    N.set(q[3], q[4], q[5]);
    N.addScaledVector(T, -N.dot(T)).normalize();
    X.crossVectors(T, N);
    if (j) run += Math.hypot(q[0] - pts[j - 1][0], q[1] - pts[j - 1][1], q[2] - pts[j - 1][2]);
    if (j === n) {
      out.p.push(q[0], q[1], q[2]);
      out.n.push(N.x, N.y, N.z);
      out.g.push(run, 0);
      out.u.push(1);
      break;
    }
    const f = Math.pow(1 - u, tip),
      ww = w * lerp(root, 1, smoothstep(0, 0.35, u)) * f,
      hh = t * f;
    for (let i = 0; i < W; i++) {
      const e = (sides === 2 ? 1 - i / 2 : i / sides) * TAU * (sides === 2 ? 0.5 : 1),
        c = Math.cos(e),
        s = Math.sin(e);
      out.p.push(q[0] + X.x * c * ww + N.x * s * hh, q[1] + X.y * c * ww + N.y * s * hh, q[2] + X.z * c * ww + N.z * s * hh);
      a1.copy(X)
        .multiplyScalar(c * 0.7)
        .addScaledVector(N, Math.abs(s) < 0.01 ? 0.7 : s)
        .normalize();
      out.n.push(a1.x, a1.y, a1.z);
      out.g.push(run, c * ww);
      out.u.push(u);
    }
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < (sides === 2 ? 2 : W); i++) {
      const a = j * W + i,
        b = j * W + ((i + 1) % W);
      if (j === n - 1) out.i.push(a, b, n * W);
      else out.i.push(a, b, b + W, a, b + W, a + W);
    }
  return orient(out);
}
/** Points spread evenly over a mesh, by area: [{ p, n, r }]. gap: least distance, a number or (x, y, z) => number (0: none here). */
export function scatter(raw, gap, seed, tries = 9000) {
  const { p, n, i } = raw,
    r = makeRng(seed),
    F = i.length / 3,
    sum = new Float32Array(F + 1),
    out = [],
    g = typeof gap === 'function' ? gap : () => gap;
  for (let f = 0; f < F; f++) {
    const [a, b, c] = [i[f * 3] * 3, i[f * 3 + 1] * 3, i[f * 3 + 2] * 3],
      u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]],
      v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    sum[f + 1] = sum[f] + Math.hypot(...cross(u, v));
  }
  for (let t = 0; t < tries; t++) {
    const x = r() * sum[F];
    let lo = 0,
      hi = F - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sum[m + 1] < x) lo = m + 1;
      else hi = m;
    }
    let u = r(),
      v = r();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v,
      k = [i[lo * 3] * 3, i[lo * 3 + 1] * 3, i[lo * 3 + 2] * 3],
      q = [0, 1, 2].map((c) => p[k[0] + c] * w + p[k[1] + c] * u + p[k[2] + c] * v),
      d = g(...q);
    if (!d) continue;
    if (out.some((o) => (o.p[0] - q[0]) ** 2 + (o.p[1] - q[1]) ** 2 + (o.p[2] - q[2]) ** 2 < d * d)) continue;
    out.push({ p: q, n: norm([0, 1, 2].map((c) => n[k[0] + c] * w + n[k[1] + c] * u + n[k[2] + c] * v)), r: r() });
  }
  return out;
}

/** Axes of an eye: a looks out, h runs level toward the nose, v up. */
export function eyeAxes(a, nose) {
  const A = norm(a),
    h = norm(add(nose, A, -dot(A, nose)));
  let v = norm(cross(h, A));
  if (v[1] < 0) v = v.map((q) => -q);
  return { a: A, h, v };
}
/** The front of an eyeball. g: where on the iris, 1 at the edge of the ball seen from the front, first number toward the nose, second up. */
export function eyeball(at, r, { a, h, v }, nr, nu, reach = 1.45) {
  const o = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j <= nr; j++)
    for (let i = 0; i < nu; i++) {
      const t = (j / nr) * reach,
        w = (i / nu) * TAU,
        s = Math.sin(t),
        c = Math.cos(t),
        e = Math.cos(w) * s,
        f = Math.sin(w) * s,
        m = [0, 1, 2].map((q) => a[q] * c + h[q] * e + v[q] * f),
        far = t > 1.5 ? 1 + (t - 1.5) : 1;
      o.p.push(...m.map((q, x) => at[x] + q * r));
      o.n.push(...m);
      o.g.push(e * far, f * far);
    }
  for (let j = 0; j < nr; j++)
    for (let i = 0; i < nu; i++) {
      const p = j * nu + i,
        q = j * nu + ((i + 1) % nu);
      o.i.push(p, q, q + nu, p, q + nu, p + nu);
    }
  return orient(o);
}
/** A lid: part of a slightly larger ball, hinged on h; from/to: radians above the middle of the eye (below: negative). Its rounded edge touches the ball,
 *  the rest keeps clear of it, also where there are few facets: nv at least 4. */
export function lid(at, r, { a, h, v }, nu, nv, { from = 0.5, to = 2.2, half = 1.45, lip = 0.05 } = {}) {
  const o = { p: [], n: [], g: [], i: [] },
    up = Math.sign(to - from),
    clear = 1 / (Math.cos((to - from) / (2 * (nv - 1))) * Math.cos(half / nu)),
    shell = Math.max(1 + lip * 0.6, 1.012 * clear);
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const s = lerp(-half, half, i / nu),
        e = j < 2 ? from + j * 0.07 * up : lerp(from + 0.07 * up, to, (j - 1) / (nv - 1)),
        cs = Math.cos(s),
        m = [0, 1, 2].map((q) => h[q] * Math.sin(s) + cs * (a[q] * Math.cos(e) + v[q] * Math.sin(e))),
        R = r * (j === 0 ? 0.99 : j === 1 ? Math.max(1 + lip, shell) : shell),
        bend = j === 0 ? 0.8 : j === 1 ? 0.3 : 0;
      o.p.push(...m.map((q, x) => at[x] + q * R));
      o.n.push(...norm(m.map((q, x) => q - bend * up * (v[x] * Math.cos(e) - a[x] * Math.sin(e)))));
      o.g.push(Math.abs(e - from) * r, s * r);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const p = j * (nu + 1) + i;
      o.i.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1);
    }
  return orient(o);
}

/** A sheet folded over its rim into a thin closed body: fn(u, v) => [x, y, z]; t: thickness at (u, v). g: u 0..1, v -1..1. */
export function pad(fn, nu, nv, t) {
  const o = { p: [], n: [], g: [], i: [], side: [] },
    W = nv + 1,
    at = (u, v) => fn(clamp(u), clamp(v, -1, 1)),
    e = 1e-3;
  for (const side of [1, -1])
    for (let j = 0; j <= nu; j++)
      for (let i = 0; i <= nv; i++) {
        const u = j / nu,
          v = (i / nv) * 2 - 1,
          q = at(u, v),
          du = add(at(u + e, v), at(u - e, v), -1),
          dv = add(at(u, v + e), at(u, v - e), -1),
          m = norm(cross(du, dv)),
          rim = Math.abs(v) > 0.999 || j === 0 || j === nu,
          th = (rim ? 0 : 0.5) * (typeof t === 'function' ? t(u, v) : t) * side;
        o.p.push(q[0] + m[0] * th, q[1] + m[1] * th, q[2] + m[2] * th);
        o.n.push(m[0] * side, m[1] * side, m[2] * side);
        o.g.push(u, v);
        o.side.push(side);
      }
  for (const s of [0, 1])
    for (let j = 0; j < nu; j++)
      for (let i = 0; i < nv; i++) {
        const a = s * W * (nu + 1) + j * W + i;
        if (s) o.i.push(a, a + W, a + W + 1, a, a + W + 1, a + 1);
        else o.i.push(a, a + W + 1, a + W, a, a + 1, a + W + 1);
      }
  return orient(o);
}
/** A claw or a tooth: a bent cone from a (radius r) to b, bowed toward `up`. */
export function claw(a, b, r, bow, seg = 5, rows = 3) {
  const pts = [];
  for (let j = 0; j <= rows; j++) {
    const u = j / rows,
      k = Math.sin(Math.PI * u) * 1;
    pts.push([...[0, 1, 2].map((c) => lerp(a[c], b[c], u) + bow[c] * k), ...norm(bow)]);
  }
  return lock(pts, r, r * 1.05, seg, 1, 0.8);
}
/** Surface of revolution round +y through [r, y] rows. g: along the outline, round it in units. */
export function turned(rows, seg, crease = 0) {
  const o = { p: [], n: [], g: [], i: [], t: [] },
    W = seg + 1,
    R = Math.max(...rows.map((e) => e[0]));
  let run = 0;
  const total = rows.reduce((s, r, j) => s + (j ? Math.hypot(r[0] - rows[j - 1][0], r[1] - rows[j - 1][1]) : 0), 0);
  rows.forEach(([r, y], j) => {
    const a = rows[Math.max(0, j - 1)],
      b = rows[Math.min(rows.length - 1, j + 1)],
      dr = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dr, dy) || 1;
    if (j) run += Math.hypot(r - rows[j - 1][0], y - rows[j - 1][1]);
    for (let i = 0; i <= seg; i++) {
      const w = (i / seg) * TAU,
        c = Math.sin(w),
        s = Math.cos(w);
      o.p.push(r * c, y, r * s);
      o.n.push((dy / l) * c, -dr / l, (dy / l) * s);
      o.g.push(run, w * R);
      o.t.push(i / seg, run / total);
    }
  });
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * W + i;
      o.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
    }
  return orient(o);
}
/** Turn raw arrays by a frame: axes X, Y, Z and an origin. */
export function pose(raw, at, X1, Y1, Z1, s = 1) {
  const o = { ...raw, p: [], n: [], i: raw.i.slice() },
    m = (x, y, z) => [0, 1, 2].map((i) => X1[i] * x + Y1[i] * y + Z1[i] * z);
  for (let v = 0; v < raw.p.length; v += 3) {
    const q = m(raw.p[v] * s, raw.p[v + 1] * s, raw.p[v + 2] * s);
    o.p.push(at[0] + q[0], at[1] + q[1], at[2] + q[2]);
    o.n.push(...m(raw.n[v], raw.n[v + 1], raw.n[v + 2]));
  }
  return orient(o);
}
export { orient, compact, clamp, lerp, smoothstep, TAU };
