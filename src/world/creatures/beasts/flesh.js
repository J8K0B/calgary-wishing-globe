import { Vector3 } from 'three';
import { Clay } from '../../../core/clay.js';
import { clamp, lerp } from '../../../core/random.js';
import { through, compact } from '../lib/sculpt.js';

// Clay with the two volumes that anatomy is made of: chains, which are bending limbs with an oval section, and spindles, the shape of a muscle.
const _a = new Vector3(),
  _b = new Vector3(),
  _c = new Vector3();
/** Distance to an ellipsoid whose axes lie along x, y, z. Good near the surface, always on the right side of it. */
const egg = (x, y, z, a, b, c) => {
  const p = x / a,
    q = y / b,
    r = z / c,
    k0 = Math.sqrt(p * p + q * q + r * r);
  if (k0 < 1e-6) return -Math.min(a, b, c);
  return (k0 * (k0 - 1)) / Math.sqrt((p / a) ** 2 + (q / b) ** 2 + (r / c) ** 2);
};

export class Flesh extends Clay {
  /** One smooth limb through rows [x, y, z, across, deep]: `across` along o.side (x), `deep` at right angles to it and to the limb.
   *  o.bones: [[row, bone], ...]: which bone rules at which row, blended in between. o.cap: how far the ends bulge, as a share of the smaller radius. */
  chain(rows, o = {}) {
    const n = rows.length - 1,
      sub = o.sub ?? 4,
      N = n * sub,
      side = o.side || [1, 0, 0],
      cap = o.cap ?? 0.9,
      S = new Float64Array(N * 16);
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9],
      R = 0;
    const P = Array.from({ length: N + 1 }, (_, i) => through(rows, i / N));
    for (const p of P)
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], p[a]);
        hi[a] = Math.max(hi[a], p[a]);
      }
    for (const p of P) R = Math.max(R, p[3], p[4]);
    for (let i = 0; i < N; i++) {
      const a = P[i],
        b = P[i + 1],
        T = _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        l = T.length();
      T.divideScalar(l);
      const X = _b.set(...side);
      X.addScaledVector(T, -X.dot(T)).normalize();
      const Y = _c.crossVectors(T, X);
      S.set([a[0], a[1], a[2], T.x, T.y, T.z, l, X.x, X.y, X.z, Y.x, Y.y, Y.z], i * 16);
    }
    const near = (x, y, z) => {
      // the nearest place on the middle line: [segment, how far along it]
      let best = 1e9,
        k = 0,
        u = 0;
      for (let i = 0; i < N; i++) {
        const o2 = i * 16,
          px = x - S[o2],
          py = y - S[o2 + 1],
          pz = z - S[o2 + 2],
          l = S[o2 + 6];
        let s = px * S[o2 + 3] + py * S[o2 + 4] + pz * S[o2 + 5];
        s = s < 0 ? 0 : s > l ? l : s;
        const a = px - S[o2 + 3] * s,
          b = py - S[o2 + 4] * s,
          c = pz - S[o2 + 5] * s,
          d = a * a + b * b + c * c;
        if (d < best) {
          best = d;
          k = i;
          u = s / l;
        }
      }
      return [k, u];
    };
    const prim = {
      c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + R],
      d: (x, y, z) => {
        const [k, u] = near(x, y, z),
          q = k * 16,
          px = x - S[q],
          py = y - S[q + 1],
          pz = z - S[q + 2],
          s = px * S[q + 3] + py * S[q + 4] + pz * S[q + 5] - u * S[q + 6],
          ra = lerp(P[k][3], P[k + 1][3], u),
          rd = lerp(P[k][4], P[k + 1][4], u),
          end = (k === 0 && u === 0) || (k === N - 1 && u === 1);
        return egg(
          px * S[q + 7] + py * S[q + 8] + pz * S[q + 9],
          px * S[q + 10] + py * S[q + 11] + pz * S[q + 12],
          end ? s : 0,
          ra,
          rd,
          Math.min(ra, rd) * cap,
        );
      },
      g: (x, y, z) => [z, x],
    };
    if (o.bones)
      prim.weigh = (x, y, z) => {
        const [k, u] = near(x, y, z),
          t = (k + u) / sub,
          K = o.bones;
        let i = 0;
        while (i < K.length - 1 && t > K[i + 1][0]) i++;
        if (i === K.length - 1 || t <= K[i][0]) return [[K[i][1], 1]];
        const f = (t - K[i][0]) / (K[i + 1][0] - K[i][0]),
          e = f * f * (3 - 2 * f);
        return [
          [K[i][1], 1 - e],
          [K[i + 1][1], e],
        ];
      };
    return this.add(prim, o);
  }
  /** A muscle from a to b, thickest at o.belly (0..1, middle). r: its radius; o.flat: how much thinner it is along o.side. */
  spindle(a, b, r, o = {}) {
    const T = _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).clone(),
      l = T.length();
    T.divideScalar(l);
    const S = new Vector3(...(o.side || [1, 0, 0]));
    S.addScaledVector(T, -S.dot(T)).normalize();
    const N = new Vector3().crossVectors(T, S),
      f = o.flat ?? 1,
      m = o.belly ?? 0.5;
    return this.add(
      {
        c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, l / 2 + r],
        d: (x, y, z) => {
          const px = x - a[0],
            py = y - a[1],
            pz = z - a[2],
            s = px * T.x + py * T.y + pz * T.z - l * m;
          return egg(px * S.x + py * S.y + pz * S.z, px * N.x + py * N.y + pz * N.z, s, r * f, r, s < 0 ? l * m : l * (1 - m));
        },
        g: (x, y, z) => [z, x],
      },
      o,
    );
  }
  /** The surface inside a box as raw arrays { p, n, i }, in facets of about `cell` (surface nets). keep(x, y, z) drops faces that are hidden or belong to a
   *  finer neighbour; keep.zone(x, y, z, r) says whether it would keep anything within r of a place, and saves the work where it would not.
   *  The box is cut into blocks and each block asks only the volumes that reach it, which makes this about six times faster than asking all. */
  skin(cell, lo, hi, keep = null) {
    const L = this.list,
      zone = keep?.zone,
      [nx, ny, nz] = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 4),
      [x0, y0, z0] = lo.map((q) => q - cell * 1.03),
      G = 5, // one facet of room on every side
      rad = cell * G * 0.5 * 1.7321;
    const S = new Float32Array(nx * ny * nz),
      id = (i, j, k) => (k * ny + j) * nx + i,
      bx = Math.ceil(nx / G),
      by = Math.ceil(ny / G),
      bz = Math.ceil(nz / G),
      act = new Array(bx * by * bz),
      D = new Float64Array(L.length);
    const dist = (A, x, y, z) => {
      let d = 1e9;
      for (let a = 0; a < A.length; a++) {
        const p = A[a],
          k = p.k;
        if (!p.cut) {
          const e = p.d(x, y, z),
            h = Math.max(k - Math.abs(d - e), 0) / k;
          d = Math.min(d, e) - h * h * k * 0.25;
        } else {
          const e = -p.d(x, y, z),
            h = Math.max(k - Math.abs(d - e), 0) / k;
          d = Math.max(d, e) + h * h * k * 0.25;
        }
      }
      return d;
    };
    for (let c = 0; c < bz; c++)
      for (let b = 0; b < by; b++)
        for (let a = 0; a < bx; a++) {
          const X = x0 + (a + 0.5) * G * cell,
            Y = y0 + (b + 0.5) * G * cell,
            Z = z0 + (c + 0.5) * G * cell,
            idle = zone && !zone(X, Y, Z, rad + cell);
          let near = idle ? 1 : 1e9;
          if (!idle)
            for (let i = 0; i < L.length; i++) {
              const p = L[i],
                q = p.c,
                gap = Math.hypot(X - q[0], Y - q[1], Z - q[2]) - q[3];
              D[i] = gap > near + rad * 4 + p.k ? gap : p.d(X, Y, Z);
              if (!p.cut && D[i] < near) near = D[i];
            }
          const A = near > rad * 2 + 0.03 ? null : L.filter((p, i) => (p.cut ? D[i] < rad * 2 + p.k : D[i] < near + rad * 2.2 + p.k));
          act[(c * by + b) * bx + a] = A;
          for (let k = c * G; k < Math.min(nz, (c + 1) * G); k++)
            for (let j = b * G; j < Math.min(ny, (b + 1) * G); j++)
              for (let i = a * G; i < Math.min(nx, (a + 1) * G); i++)
                S[id(i, j, k)] = A ? dist(A, x0 + i * cell, y0 + j * cell, z0 + k * cell) : near;
        }
    const at = new Int32Array(nx * ny * nz).fill(-1),
      p = [],
      n = [],
      tri = [],
      v = new Float32Array(8),
      h = cell * 0.4,
      E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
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
          for (let e = 0; e < 24; e += 2) {
            const a = E[e],
              b = E[e + 1];
            if (v[a] < 0 === v[b] < 0) continue;
            const t = v[a] / (v[a] - v[b]);
            x += (a & 1) + ((b & 1) - (a & 1)) * t;
            y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            z += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
            m++;
          }
          x = x0 + (i + x / m) * cell;
          y = y0 + (j + y / m) * cell;
          z = z0 + (k + z / m) * cell;
          const A = act[(Math.floor(k / G) * by + Math.floor(j / G)) * bx + Math.floor(i / G)] || L;
          let gx = 0,
            gy = 1,
            gz = 0;
          for (let it = 0; it < 2; it++) {
            // settle onto the true surface
            const a = dist(A, x + h, y - h, z - h),
              b = dist(A, x - h, y - h, z + h),
              c = dist(A, x - h, y + h, z - h),
              d = dist(A, x + h, y + h, z + h);
            gx = a - b - c + d;
            gy = -a - b + c + d;
            gz = -a + b - c + d;
            const l = Math.hypot(gx, gy, gz) || 1;
            gx /= l;
            gy /= l;
            gz /= l;
            if (!it) {
              const e = clamp(dist(A, x, y, z), -cell * 0.6, cell * 0.6);
              x -= gx * e;
              y -= gy * e;
              z -= gz * e;
            }
          }
          at[o] = p.length / 3;
          p.push(x, y, z);
          n.push(gx, gy, gz);
        }
    const mid = (a, b, c, d, i) => (p[a * 3 + i] + p[b * 3 + i] + p[c * 3 + i] + p[d * 3 + i]) / 4;
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0 || (keep && !keep(mid(a, b, c, d, 0), mid(a, b, c, d, 1), mid(a, b, c, d, 2)))) return;
      if (flip) tri.push(a, c, b, a, d, c);
      else tri.push(a, b, c, a, c, d);
    };
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          // the outermost cells count too: a haunch may bulge a little beyond its box
          const o = id(i, j, k),
            s = S[o] < 0;
          if (j && k && s !== S[o + 1] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[o], at[id(i, j - 1, k)], !s);
          if (i && k && s !== S[o + nx] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[o], at[id(i, j, k - 1)], !s);
          if (i && j && s !== S[o + nx * ny] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[o], at[id(i - 1, j, k)], !s);
        }
    return compact({ p, n, i: tri });
  }
  /** How open the sculpture is above each vertex: 1 free, 0 buried. Hollows, armpits and the underside see little sky. */
  openness(raw, near = 0.02, far = 0.06, also = null) {
    const out = new Float32Array(raw.p.length / 3),
      { p, n } = raw,
      d = (x, y, z) => (also ? Math.min(this.dist(x, y, z), also.dist(x, y, z)) : this.dist(x, y, z));
    for (let v = 0; v < out.length; v++) {
      const i = v * 3,
        at = (e) => clamp(d(p[i] + n[i] * e, p[i + 1] + n[i + 1] * e, p[i + 2] + n[i + 2] * e) / e);
      out[v] = 0.5 * at(near) + 0.5 * at(far);
    }
    return out;
  }
  /** Slope of the distance at a point: the way out of the clay. */
  out(x, y, z, e = 0.003) {
    const a = this.dist(x + e, y, z) - this.dist(x - e, y, z),
      b = this.dist(x, y + e, z) - this.dist(x, y - e, z),
      c = this.dist(x, y, z + e) - this.dist(x, y, z - e),
      l = Math.hypot(a, b, c) || 1;
    return [a / l, b / l, c / l];
  }
  /** Walk from a point inside along a direction until the skin is reached; returns the place `lift` above it. */
  cast(from, dir, lift = 0, reach = 0.5) {
    const l = Math.hypot(dir[0], dir[1], dir[2]),
      a = dir[0] / l,
      b = dir[1] / l,
      c = dir[2] / l,
      short = (t) => lift - this.dist(from[0] + a * t, from[1] + b * t, from[2] + c * t);
    let t = 0,
      step = 0.004;
    for (let d; t < reach && (d = short(t)) > 0;) t += step = Math.max(0.004, d * 0.6);
    for (let i = 0; i < 9; i++) {
      step /= 2;
      t += short(t) > 0 ? step : -step;
    }
    return [from[0] + a * t, from[1] + b * t, from[2] + c * t];
  }

  /** Bone weights at a point of the skin, as Clay works them out, and for chains from the place along the limb. */
  bonesAt(x, y, z) {
    let d = 1e9;
    const w = new Map();
    for (const p of this.list) {
      if (p.cut) continue;
      const c = p.c,
        gap = Math.hypot(x - c[0], y - c[1], z - c[2]) - c[3];
      if (d < 1e8 && gap > d + Math.max(p.k, p.soft)) continue;
      const e = p.d(x, y, z),
        m = d > 1e8 ? 1 : clamp(0.5 + (0.5 * (d - e)) / p.soft),
        s = m * m * (3 - 2 * m);
      if (s > 0) {
        for (const [b, v] of w) w.set(b, v * (1 - s));
        if (p.weigh) for (const [b, v] of p.weigh(x, y, z)) w.set(b, (w.get(b) || 0) + v * s);
        else w.set(p.bone, (w.get(p.bone) || 0) + s);
      }
      const h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
      d = Math.min(d, e) - h * h * p.k * 0.25;
    }
    return [...w]
      .filter((a) => a[1] > 0.015)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }
}

/** Which way the hair lies: a few arrows [x, y, z, dx, dy, dz, weight] drawn on the animal (left side), everything between them follows. */
export function flowField(arrows) {
  const A = arrows.map(([x, y, z, a, b, c, w = 1]) => {
    const l = Math.hypot(a, b, c);
    return [x, y, z, a / l, b / l, c / l, w];
  });
  /** Direction along the skin at a point with normal n. */
  return (x, y, z, nx, ny, nz) => {
    let a = 0,
      b = 0,
      c = 0;
    const s = x < 0 ? -1 : 1;
    for (const [px, py, pz, dx, dy, dz, w] of A) {
      const d = (Math.abs(x) - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2,
        k = w / (d * d + 1e-7);
      a += dx * k * s;
      b += dy * k;
      c += dz * k;
    }
    const q = a * nx + b * ny + c * nz;
    a -= nx * q;
    b -= ny * q;
    c -= nz * q;
    const l = Math.hypot(a, b, c) || 1;
    return [a / l, b / l, c / l];
  };
}
/** A direction as two numbers (octahedral); the vertex shader unfolds it. */
export function pack(d) {
  const s = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) || 1;
  let x = d[0] / s,
    y = d[1] / s;
  if (d[2] < 0) {
    const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1),
      b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1);
    x = a;
    y = b;
  }
  return [x, y];
}

export const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const hex = (c) =>
  (clamp(Math.round(c[0]), 0, 255) << 16) | (clamp(Math.round(c[1]), 0, 255) << 8) | clamp(Math.round(c[2]), 0, 255);
