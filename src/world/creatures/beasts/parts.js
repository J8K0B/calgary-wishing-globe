import { Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../../core/random.js';
import { orient, strand, compact } from '../lib/sculpt.js';
import { pack, hex, rgb } from './flesh.js';

// Parts that are built rather than sculpted: ears, eyes, hooves, cords, bells, tassels. All return raw arrays { p, n, g, i }.

/** Hand raw arrays to the Kit with everything a skin needs.
 *  bones: index | [[bone, weight], ...] | (x, y, z, i) => list   paint(x, y, z, i, nx, ny, nz) => [r, g, b]   shade(x, y, z, i) => 0..1   loft(i, x, y, z) => 0..1 (sway)
 *  flow(x, y, z, nx, ny, nz) => direction of the hair (instead of raw.g)   fray: [] 0 root .. 1 tip per vertex; the material thins a lock out into single hairs */
export function lay(k, raw, { bones = 0, paint, shade, loft, flow, fray, ...o }) {
  const n = raw.p.length / 3,
    { p } = raw,
    N = raw.n,
    g = flow ? new Array(n * 2) : raw.g,
    list = typeof bones === 'function' ? null : typeof bones === 'number' ? [[bones, 1]] : bones;
  let a = 0,
    b = 0,
    c = 0,
    d = 0,
    e = 0;
  if (flow)
    for (let i = 0; i < n; i++) {
      const q = pack(flow(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]));
      g[i * 2] = q[0];
      g[i * 2 + 1] = q[1];
    }
  k.emit(
    { p, n: N, g, i: raw.i },
    {
      ...(o.kind === 'fur' ? { phase: 0.2 } : {}),
      ...o,
      tint: paint
        ? (x, y, z) => {
            const i = a++,
              q = hex(paint(x, y, z, i, N[i * 3], N[i * 3 + 1], N[i * 3 + 2]));
            return q & 0xfcfcfc;
          }
        : undefined,
      shade: shade ? (x, y, z) => shade(x, y, z, b++) : undefined,
      wind: loft ? (x, y, z) => loft(d++, x, y, z) : o.wind,
      aux: fray ? () => fray[e++] : o.aux,
      skin: (x, y, z) => list || bones(x, y, z, c++),
    },
  );
}
const f3 = (a) => new Vector3(...a);

/** An ear: a leaf rolled into a cup that opens toward +z. Origin at its base, tip along +y. inner[] tells which vertices line the cup. tip: the higher, the more pointed. */
export function ear({ len, w, roll = [3.7, 1.9], thick = 0.09, bend = 0, back = 0, fat = 0.42, tip = 0.32 }, nu, nv) {
  const o = { p: [], n: [], g: [], i: [], inner: [], v: [] },
    M = nu * 2;
  const at = (u, v) => {
    // u 0..1 across the back from rim to rim, 1..2 back again through the cup
    const inside = u > 1,
      t = inside ? 3 - 2 * u : 2 * u - 1,
      ww = w * (fat + (1 - fat) * Math.sin(Math.PI * Math.pow(clamp(v * 0.94 + 0.06), 0.62)) ** 0.9) * Math.pow(1 - v, tip) + w * 0.02,
      a = t * lerp(roll[0], roll[1], Math.pow(v, 0.6)) * 0.5,
      r = ww * (inside ? 1 - thick * 1.6 * (1 - t * t) - thick * 0.3 : 1);
    return [Math.sin(a) * r + bend * v * v * len, v * len, -Math.cos(a) * r * 0.86 + ww * 0.55 - back * v * v * len];
  };
  const A = new Vector3(),
    B = new Vector3(),
    e = 1e-3;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i < M; i++) {
      const u = (i / nu) % 2,
        v = (j / nv) * 0.985,
        q = at(u, v),
        rim = Math.abs(u - Math.round(u)) < 1e-6;
      A.copy(f3(at(Math.min(u < 1 ? 1 : 2, u + e), v))).sub(f3(at(Math.max(u < 1 ? 0 : 1, u - e), v)));
      B.copy(f3(at(u, Math.min(0.99, v + e)))).sub(f3(at(u, Math.max(0, v - e))));
      A.cross(B).normalize();
      if (rim) {
        A.set(u % 2 === 0 ? -1 : 1, 0.1, 0.35).normalize();
      }
      o.p.push(...q);
      o.n.push(A.x, A.y, A.z);
      o.g.push(v * len, (u - 0.5) * w);
      o.inner.push(u > 1 ? 1 : u === 0 || u === 1 ? 0.5 : 0);
      o.v.push(v);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < M; i++) {
      const a = j * M + i,
        b = j * M + ((i + 1) % M);
      o.i.push(a, b, b + M, a, b + M, a + M);
    }
  // the normals of the cup must look out of the leaf, not into it
  for (let v = 0; v < o.v.length; v++) {
    const i = v * 3,
      inside = o.inner[v] === 1,
      x = o.p[i] - bend * o.v[v] ** 2 * len,
      z = o.p[i + 2];
    if (o.inner[v] === 0.5) continue;
    const outw = x * o.n[i] + (z - w * 0.45) * o.n[i + 2];
    if (inside ? outw > 0 : outw < 0) for (let c = 0; c < 3; c++) o.n[i + c] *= -1;
  }
  return orient(o);
}
/** An ear is one closed skin. orient() asks every triangle by itself, and at the sharp rim some of them get it wrong; here all of them follow the majority. nu, nv: as given to ear(). */
export function closed(raw, nu, nv) {
  const M = nu * 2,
    out = [];
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < M; i++) {
      const a = j * M + i,
        b = j * M + ((i + 1) % M);
      out.push(a, b, b + M, a, b + M, a + M);
    }
  const { p, n } = raw,
    A = new Vector3(),
    B = new Vector3(),
    at = (v) => new Vector3(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
  let vote = 0;
  for (let t = 0; t < out.length; t += 3) {
    const o = at(out[t]);
    A.copy(at(out[t + 1])).sub(o);
    B.copy(at(out[t + 2])).sub(o);
    A.cross(B);
    for (let q = 0; q < 3; q++) vote += A.x * n[out[t + q] * 3] + A.y * n[out[t + q] * 3 + 1] + A.z * n[out[t + q] * 3 + 2];
  }
  if (vote < 0) for (let t = 0; t < out.length; t += 3) [out[t + 1], out[t + 2]] = [out[t + 2], out[t + 1]];
  return { ...raw, i: out };
}
/** Turn raw arrays by a frame: X, Y, Z axes and an origin. mirror flips x first. */
export function pose(raw, at, X, Y, Z, s = 1) {
  const o = { ...raw, p: [], n: [], i: raw.i.slice() };
  for (let v = 0; v < raw.p.length; v += 3) {
    const [x, y, z] = [raw.p[v] * s, raw.p[v + 1] * s, raw.p[v + 2] * s],
      [a, b, c] = [raw.n[v], raw.n[v + 1], raw.n[v + 2]];
    for (let i = 0; i < 3; i++) {
      o.p.push(at[i] + X[i] * x + Y[i] * y + Z[i] * z);
      o.n.push(X[i] * a + Y[i] * b + Z[i] * c);
    }
  }
  return orient(o);
}
export const mirrored = (raw) => {
  const p = raw.p.slice(),
    n = raw.n.slice(),
    i = raw.i.slice();
  for (let v = 0; v < p.length; v += 3) {
    p[v] = -p[v];
    n[v] = -n[v];
  }
  for (let f = 0; f < i.length; f += 3) {
    const t = i[f + 1];
    i[f + 1] = i[f + 2];
    i[f + 2] = t;
  }
  return { ...raw, p, n, i };
};
export const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((q) => q / l);
};
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Axes of an eye: a looks out, h runs along the slit toward the nose, v up. */
export function eyeAxes(a, nose) {
  const A = norm(a),
    d = dot(A, nose),
    h = norm(nose.map((q, i) => q - A[i] * d));
  let v = norm(cross(h, A));
  if (v[1] < 0) v = v.map((q) => -q);
  return { a: A, h, v };
}

/** The front of an eyeball. g: where on the iris, 1 at the edge of the ball seen from the front, first number toward the nose, second up. */
export function eyeball(at, r, { a, h, v }, nr, nu) {
  const o = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j <= nr; j++)
    for (let i = 0; i < nu; i++) {
      const t = (j / nr) * 1.35,
        w = (i / nu) * TAU,
        s = Math.sin(t),
        c = Math.cos(t),
        e = Math.cos(w) * s,
        f = Math.sin(w) * s,
        n = [0, 1, 2].map((q) => a[q] * c + h[q] * e + v[q] * f);
      o.p.push(...n.map((q, x) => at[x] + q * r));
      o.n.push(...n);
      o.g.push(e, f);
    }
  for (let j = 0; j < nr; j++)
    for (let i = 0; i < nu; i++) {
      const p = j * nu + i,
        q = j * nu + ((i + 1) % nu);
      o.i.push(p, q, q + nu, p, q + nu, p + nu);
    }
  return orient(o);
}
/** The upper lid: part of a slightly larger ball, hinged on h. It reaches `from` radians above the slit at rest and is long enough to close.
 *  corner: how far from the middle, along the slit, it comes down to meet the lower lid: that makes an almond of a ball. */
export const lidEdge = (s, from, corner) => from * Math.sqrt(Math.max(0, 1 - (s / corner) ** 2));
export function lid(at, r, { a, h, v }, nu, nv, { from = 0.1, to = 1.9, half = 1.25, corner = 0 } = {}) {
  const o = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const s = lerp(-half, half, i / nu),
        e = lerp(corner ? lidEdge(s, from, corner) : from, to, j / nv),
        cs = Math.cos(s),
        n = [0, 1, 2].map((q) => h[q] * Math.sin(s) + cs * (a[q] * Math.cos(e) + v[q] * Math.sin(e))),
        R = r * (j === 0 ? 1.015 : 1);
      o.p.push(...n.map((q, x) => at[x] + q * R));
      o.n.push(...n);
      o.g.push((j / nv) * r * 1.6, s * r);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const p = j * (nu + 1) + i;
      o.i.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1);
    }
  return orient(o);
}
/** A round cord through points. twist and colours are drawn by the material: g.x along, g.y around in turns. */
export function cord(pts, r, seg = 6) {
  const s = strand(pts, r, seg, { tip: true });
  let i = 0;
  const W = seg + 1,
    rings = pts.length;
  for (; i < rings * W; i++) s.g[i * 2 + 1] = (i % W) / seg;
  return s;
}
/** Surface of revolution round +y through [r, y] rows, smooth. */
export function turned(rows, seg, { flat = 1 } = {}) {
  const o = { p: [], n: [], g: [], i: [] },
    W = seg + 1;
  let run = 0;
  rows.forEach(([r, y], j) => {
    const a = rows[Math.max(0, j - 1)],
      b = rows[Math.min(rows.length - 1, j + 1)],
      dr = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dr, dy) || 1;
    if (j) run += Math.hypot(r - rows[j - 1][0], y - rows[j - 1][1]);
    for (let i = 0; i <= seg; i++) {
      const w = (i / seg) * TAU,
        c = Math.cos(w),
        s = Math.sin(w);
      o.p.push(r * c, y, r * s * flat);
      const q = norm([(dy / l) * c, -dr / l, ((dy / l) * s) / flat]);
      o.n.push(...q);
      o.g.push(run, w * Math.max(...rows.map((e) => e[0])));
    }
  });
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * W + i;
      o.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
    }
  let cy = 0;
  for (const [, y] of rows) cy += y / rows.length;
  for (let v = 0; v < o.p.length; v += 3)
    if (o.n[v] * o.p[v] + o.n[v + 1] * (o.p[v + 1] - cy) + o.n[v + 2] * o.p[v + 2] < 0) {
      o.n[v] *= -1;
      o.n[v + 1] *= -1;
      o.n[v + 2] *= -1;
    }
  return orient(o);
}
/** A hoof: walls that flare from the coronet to the ground and lean forward, a hollow sole with a frog. Ground at y = 0, toe toward +z, origin under the pastern. */
export function hoof({ top = 0.026, foot = 0.034, high = 0.044, lean = 0.62 }, seg, rows) {
  const o = { p: [], n: [], g: [], i: [] },
    W = seg;
  const ring = (t) => {
    const r = lerp(foot, top, t),
      y = t * high,
      back = -lean * y;
    return { r, y, back };
  };
  for (let j = 0; j <= rows; j++) {
    const t = j / rows,
      { r, y, back } = ring(t);
    for (let i = 0; i < seg; i++) {
      const w = (i / seg) * TAU,
        c = Math.sin(w),
        s = Math.cos(w),
        heel = smoothstep(0.35, 1, -s),
        R = r * (1 - 0.1 * heel),
        yy = y * (1 - 0.3 * heel);
      o.p.push(c * R * 0.96, yy, s * R + back * (1 - 0.7 * heel) + 0.002);
      o.n.push(...norm([c, 0.34 + 0.1 * s, s]));
      o.g.push(yy, w * foot);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * W + i,
        b = j * W + ((i + 1) % W);
      o.i.push(a, b, b + W, a, b + W, a + W);
    }
  const b0 = o.p.length / 3;
  for (const [q, y] of [
    [0.99, 0],
    [0.8, 0.002],
    [0.0, 0.008],
  ])
    for (let i = 0; i < (q ? seg : 1); i++) {
      const w = (i / seg) * TAU,
        s = Math.cos(w),
        heel = smoothstep(0.35, 1, -s),
        R = foot * q * (1 - 0.1 * heel);
      o.p.push(Math.sin(w) * R * 0.96, y, s * R + 0.002);
      o.n.push(0, -1, 0);
      o.g.push(0, 0);
    }
  for (let i = 0; i < seg; i++) {
    const a = b0 + i,
      b = b0 + ((i + 1) % seg);
    o.i.push(a, b, b + seg, a, b + seg, a + seg, a + seg, b + seg, b0 + 2 * seg);
  }
  return orient(o);
}
export { clamp, lerp, smoothstep, compact, rgb };
