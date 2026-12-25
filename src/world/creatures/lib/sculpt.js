import { Vector3 } from 'three';
import { clamp, TAU } from '../../../core/random.js';

// Hand tools for the animals. All of them return raw arrays { p, n, g, i } for Kit.emit.

export const V = (a) => (a.isVector3 ? a.clone() : new Vector3(a[0], a[1], a[2]));
const _a = new Vector3(),
  _b = new Vector3(),
  _c = new Vector3();

/** Mesh the part of a Clay sculpture that lies inside a box, with its own facet size (surface nets, as in clay.js).
 *  keep(x, y, z) drops faces nobody can see, or hands them to a finer neighbour. */
export function net(clay, cell, lo, hi, keep = null) {
  const [nx, ny, nz] = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 3),
    [x0, y0, z0] = lo;
  const S = new Float32Array(nx * ny * nz).fill(1),
    id = (i, j, k) => (k * ny + j) * nx + i;
  const B = 4,
    reach = cell * B * 0.5 * 1.74;
  for (let bk = 0; bk < nz; bk += B)
    for (let bj = 0; bj < ny; bj += B)
      for (let bi = 0; bi < nx; bi += B) {
        const c = clay.dist(x0 + (bi + B / 2) * cell, y0 + (bj + B / 2) * cell, z0 + (bk + B / 2) * cell),
          far = Math.abs(c) > reach * 1.9 + cell * 2;
        for (let k = bk; k < Math.min(nz, bk + B); k++)
          for (let j = bj; j < Math.min(ny, bj + B); j++)
            for (let i = bi; i < Math.min(nx, bi + B); i++)
              S[id(i, j, k)] = far ? c : clay.dist(x0 + i * cell, y0 + j * cell, z0 + k * cell);
      }
  const at = new Int32Array(nx * ny * nz).fill(-1),
    p = [],
    n = [],
    tri = [],
    v = new Float32Array(8),
    h = cell * 0.4;
  const E = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = id(i, j, k);
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = S[o + (c & 1) + ((c >> 1) & 1) * nx + ((c >> 2) & 1) * nx * ny];
          if (v[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let x = 0,
          y = 0,
          z = 0,
          m = 0;
        for (const [a, b] of E)
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            x += (a & 1) + ((b & 1) - (a & 1)) * t;
            y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            z += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
            m++;
          }
        x = x0 + (i + x / m) * cell;
        y = y0 + (j + y / m) * cell;
        z = z0 + (k + z / m) * cell;
        let gx = 0,
          gy = 1,
          gz = 0;
        for (let it = 0; it < 2; it++) {
          const a = clay.dist(x + h, y - h, z - h),
            b = clay.dist(x - h, y - h, z + h),
            c = clay.dist(x - h, y + h, z - h),
            d = clay.dist(x + h, y + h, z + h);
          gx = a - b - c + d;
          gy = -a - b + c + d;
          gz = -a + b - c + d;
          const l = Math.hypot(gx, gy, gz) || 1;
          gx /= l;
          gy /= l;
          gz /= l;
          if (!it) {
            const e = clamp(clay.dist(x, y, z), -cell * 0.6, cell * 0.6);
            x -= gx * e;
            y -= gy * e;
            z -= gz * e;
          }
        }
        at[o] = p.length / 3;
        p.push(x, y, z);
        n.push(gx, gy, gz);
      }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (
      keep &&
      !keep(
        (p[a * 3] + p[b * 3] + p[c * 3] + p[d * 3]) / 4,
        (p[a * 3 + 1] + p[b * 3 + 1] + p[c * 3 + 1] + p[d * 3 + 1]) / 4,
        (p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2] + p[d * 3 + 2]) / 4,
      )
    )
      return;
    if (flip) tri.push(a, c, b, a, d, c);
    else tri.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = id(i, j, k),
          s = S[o] < 0;
        if (s !== S[o + 1] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[o], at[id(i, j - 1, k)], !s);
        if (s !== S[o + nx] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[o], at[id(i, j, k - 1)], !s);
        if (s !== S[o + nx * ny] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[o], at[id(i - 1, j, k)], !s);
      }
  return compact({ p, n, i: tri });
}

/** Drop vertices no face uses. */
export function compact(raw) {
  const map = new Int32Array(raw.p.length / 3).fill(-1),
    p = [],
    n = [],
    g = raw.g ? [] : null,
    i = [];
  for (const a of raw.i) {
    if (map[a] < 0) {
      map[a] = p.length / 3;
      p.push(raw.p[a * 3], raw.p[a * 3 + 1], raw.p[a * 3 + 2]);
      n.push(raw.n[a * 3], raw.n[a * 3 + 1], raw.n[a * 3 + 2]);
      if (g) g.push(raw.g[a * 2], raw.g[a * 2 + 1]);
    }
    i.push(map[a]);
  }
  return g ? { p, n, g, i } : { p, n, i };
}

/** A grid of points fn(u, v) -> [x, y, z] with smooth normals from its own neighbours. wrap closes it in u. outward(p) -> a point the surface faces away from. */
export function grid(fn, nu, nv, { wrap = false, inside = null, uv = null } = {}) {
  const raw = { p: [], n: [], g: [], i: [] },
    W = nu + 1,
    e = 1e-3;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv,
        q = fn(u, v);
      const u0 = wrap ? u - e : Math.max(0, u - e),
        u1 = wrap ? u + e : Math.min(1, u + e),
        v0 = Math.max(0, v - e),
        v1 = Math.min(1, v + e);
      _a.set(...fn(u1, v)).sub(_c.set(...fn(u0, v)));
      _b.set(...fn(u, v1)).sub(_c.set(...fn(u, v0)));
      _a.cross(_b);
      if (_a.lengthSq() < 1e-20) _a.set(0, 1, 0);
      _a.normalize();
      if (inside) {
        const c = inside(u, v, q);
        if (_a.x * (q[0] - c[0]) + _a.y * (q[1] - c[1]) + _a.z * (q[2] - c[2]) < 0) _a.negate();
      }
      raw.p.push(q[0], q[1], q[2]);
      raw.n.push(_a.x, _a.y, _a.z);
      if (uv) raw.g.push(...uv(u, v));
      else raw.g.push(v, u);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * W + i;
      raw.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
    }
  return orient(raw);
}

/** Turn every triangle so that it agrees with its vertex normals. */
export function orient(raw) {
  const { p, n, i } = raw;
  for (let f = 0; f < i.length; f += 3) {
    const a = i[f] * 3,
      b = i[f + 1] * 3,
      c = i[f + 2] * 3;
    _a.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]).cross(_b.set(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]));
    if (_a.x * (n[a] + n[b] + n[c]) + _a.y * (n[a + 1] + n[b + 1] + n[c + 1]) + _a.z * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) {
      const t = i[f + 1];
      i[f + 1] = i[f + 2];
      i[f + 2] = t;
    }
  }
  return raw;
}

/** Smooth interpolation through rows of numbers; t 0..1 over all rows (Catmull-Rom). */
export function through(rows, t) {
  const m = rows.length - 1,
    x = clamp(t) * m,
    k = Math.min(m - 1, Math.floor(x)),
    f = x - k;
  const a = rows[Math.max(0, k - 1)],
    b = rows[k],
    c = rows[k + 1],
    d = rows[Math.min(m, k + 2)];
  return b.map(
    (q, i) =>
      0.5 * (2 * q + (c[i] - a[i]) * f + (2 * a[i] - 5 * q + 4 * c[i] - d[i]) * f * f + (3 * q - a[i] - 3 * c[i] + d[i]) * f * f * f),
  );
}

/** A limb with an oval section. rows: [x, y, z, across, along, ...extra] from top to bottom, bending in the plane x = const.
 *  Returns raw arrays plus `t` per vertex (0 top .. 1 bottom). */
export function limb(rows, seg, steps) {
  const at = (t) => through(rows, t),
    out = { p: [], n: [], g: [], i: [], t: [] };
  let run = 0,
    last = null;
  for (let j = 0; j <= steps; j++) {
    const t = j / steps,
      c = at(t),
      a = at(Math.max(0, t - 0.01)),
      b = at(Math.min(1, t + 0.01));
    const ty = b[1] - a[1],
      tz = b[2] - a[2],
      l = Math.hypot(ty, tz) || 1,
      ny = -tz / l,
      nz = ty / l; // in-plane normal of the path
    if (last) run += Math.hypot(c[1] - last[1], c[2] - last[2]);
    last = c;
    const slope = (b[3] + b[4] - (a[3] + a[4])) / 2 / l;
    for (let i = 0; i <= seg; i++) {
      const w = (i / seg) * TAU,
        cs = Math.cos(w),
        sn = Math.sin(w);
      out.p.push(c[0] + cs * c[3], c[1] + ny * sn * c[4], c[2] + nz * sn * c[4]);
      _a.set(cs / c[3], (ny * sn) / c[4], (nz * sn) / c[4]).normalize();
      _a.y -= (ty / l) * slope;
      _a.z -= (tz / l) * slope;
      _a.normalize();
      out.n.push(_a.x, _a.y, _a.z);
      out.g.push(run, w * (c[3] + c[4]) * 0.5);
      out.t.push(t);
    }
  }
  const W = seg + 1;
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * W + i;
      out.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
    }
  return orient(out);
}

/** A strand along points (straight segments, rounded by its normals). r: number or t => radius. g.x runs along it. */
export function strand(pts, r, seg, { tip = true } = {}) {
  const P = pts.map(V),
    n = P.length - 1,
    rad = typeof r === 'function' ? r : () => r,
    out = { p: [], n: [], g: [], i: [] };
  let N = null,
    run = 0;
  for (let j = 0; j <= n; j++) {
    const T = _a
      .subVectors(P[Math.min(n, j + 1)], P[Math.max(0, j - 1)])
      .normalize()
      .clone();
    if (!N) N = Math.abs(T.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    N = N.clone().addScaledVector(T, -N.dot(T)).normalize();
    const Q = new Vector3().crossVectors(T, N),
      R = rad(j / n);
    if (j) run += P[j].distanceTo(P[j - 1]);
    for (let i = 0; i <= seg; i++) {
      const w = (i / seg) * TAU,
        x = N.x * Math.cos(w) + Q.x * Math.sin(w),
        y = N.y * Math.cos(w) + Q.y * Math.sin(w),
        z = N.z * Math.cos(w) + Q.z * Math.sin(w);
      out.p.push(P[j].x + x * R, P[j].y + y * R, P[j].z + z * R);
      out.n.push(x, y, z);
      out.g.push(run, w * Math.max(R, 1e-4));
    }
  }
  const W = seg + 1;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * W + i;
      out.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
    }
  if (tip)
    for (const e of [0, 1]) {
      // round the ends off
      const c = P[e ? n : 0],
        d = _b.subVectors(c, P[e ? n - 1 : 1]).normalize(),
        R = rad(e),
        b = out.p.length / 3,
        ring = (e ? n : 0) * W;
      out.p.push(c.x + d.x * R * 0.8, c.y + d.y * R * 0.8, c.z + d.z * R * 0.8);
      out.n.push(d.x, d.y, d.z);
      out.g.push(run * e, 0);
      for (let i = 0; i < seg; i++) out.i.push(b, ring + i, ring + i + 1);
    }
  return orient(out);
}
