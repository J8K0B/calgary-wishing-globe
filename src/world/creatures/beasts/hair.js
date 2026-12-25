import { Vector3 } from 'three';
import { lerp, smoothstep, TAU } from '../../../core/random.js';
import { orient } from '../lib/sculpt.js';

// Hair that is geometry: manes, tails, feathered fetlocks, the fringe of a coat. A lock is a lens-shaped strand that ends in a point; the
// material draws the single hairs along it.
const a1 = new Vector3(),
  T = new Vector3(),
  N = new Vector3(),
  X = new Vector3();

/** pts: [x, y, z, nx, ny, nz] along the lock, n pointing away from the body. w, t: half width and half thickness, numbers or (0..1) => number.
 *  Returns raw arrays; raw.u is the place along the lock per vertex. sides 4: a lens; 2: a flat blade seen from both sides. */
export function lock(pts, w, t, { sides = 4, root = 0.7 } = {}) {
  const n = pts.length - 1,
    W = typeof w === 'function' ? w : (u) => w * lerp(root, 1, smoothstep(0, 0.3, u)) * Math.pow(1 - u, 0.55),
    H = typeof t === 'function' ? t : (u) => t * Math.pow(1 - u, 0.5);
  const out = { p: [], n: [], g: [], i: [], u: [] };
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
    const ww = W(u),
      hh = H(u);
    for (let i = 0; i < sides; i++) {
      const c = Math.cos((i / sides) * TAU),
        s = Math.sin((i / sides) * TAU);
      out.p.push(q[0] + X.x * c * ww + N.x * s * hh, q[1] + X.y * c * ww + N.y * s * hh, q[2] + X.z * c * ww + N.z * s * hh);
      a1.copy(X)
        .multiplyScalar(c * 0.8)
        .addScaledVector(N, s === 0 ? 0.6 : s * 1.0)
        .normalize();
      out.n.push(a1.x, a1.y, a1.z);
      out.g.push(run, c * ww);
      out.u.push(u);
    }
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * sides + i,
        b = j * sides + ((i + 1) % sides);
      if (j === n - 1) out.i.push(a, b, n * sides);
      else out.i.push(a, b, b + sides, a, b + sides, a + sides);
    }
  return orient(out);
}

/** Let a strand hang: it leaves p in direction d, bends to its weight, and lies on the clay instead of sinking in. Returns points for lock().
 *  stiff 0..1: how long it remembers d. lift: height above the skin. stick 0..1: how closely it hugs the skin. down: where its weight pulls. curl: sideways bend. wave, phase: a slow S. */
export function hang(
  clay,
  p,
  d,
  { len, steps = 6, stiff = 0.6, lift = 0.004, down = [0, -1, 0], curl = 0, wave = 0, phase = 0, stick = 0, others = null },
) {
  const out = [],
    sub = Math.max(2, Math.ceil(len / steps / 0.013)),
    s = len / steps / sub,
    D = new Vector3(...down).normalize(),
    dir = new Vector3(...d).normalize(),
    n = new Vector3();
  let [x, y, z] = p;
  const dist = (a, b, c) => {
    let q = clay.dist(a, b, c);
    if (others) for (const o of others) q = Math.min(q, o.dist(a, b, c));
    return q;
  };
  const grad = (a, b, c) => {
    const e = 0.004;
    return n
      .set(dist(a + e, b, c) - dist(a - e, b, c), dist(a, b + e, c) - dist(a, b - e, c), dist(a, b, c + e) - dist(a, b, c - e))
      .normalize();
  };
  for (let j = 0; j <= steps * sub; j++) {
    let q = dist(x, y, z);
    grad(x, y, z);
    if (j) {
      for (let k = 0; k < 3 && q < lift; k++) {
        x += n.x * (lift - q);
        y += n.y * (lift - q);
        z += n.z * (lift - q);
        q = dist(x, y, z);
      }
      if (stick && q > lift) {
        const e = (q - lift) * stick;
        x -= n.x * e;
        y -= n.y * e;
        z -= n.z * e;
      }
    }
    if (j % sub === 0) out.push([x, y, z, n.x, n.y, n.z]);
    dir.addScaledVector(D, (1 - stiff) * lerp(0.35, 0.9, j / steps / sub) * Math.min(1, s / 0.013));
    if (curl || wave)
      dir.addScaledVector(a1.crossVectors(dir, n), curl * (j / steps / sub) + wave * Math.sin(phase + (5.2 * j) / steps / sub));
    if (q < lift * 2.5) {
      const into = dir.dot(n);
      if (into < 0) dir.addScaledVector(n, -into * 0.95);
    }
    dir.normalize();
    x += dir.x * s;
    y += dir.y * s;
    z += dir.z * s;
  }
  return out;
}
/** A sheet of hair between neighbouring strands (all with the same number of points): the mass under the single locks. */
export function curtain(cols) {
  const o = { p: [], n: [], g: [], i: [], u: [] },
    m = cols[0].length;
  let across = 0;
  cols.forEach((c, i) => {
    let run = 0;
    if (i) across += Math.hypot(c[0][0] - cols[i - 1][0][0], c[0][1] - cols[i - 1][0][1], c[0][2] - cols[i - 1][0][2]);
    c.forEach((q, j) => {
      if (j) run += Math.hypot(q[0] - c[j - 1][0], q[1] - c[j - 1][1], q[2] - c[j - 1][2]);
      o.p.push(q[0], q[1], q[2]);
      o.n.push(q[3], q[4], q[5]);
      o.g.push(run, across);
      o.u.push(j / (m - 1));
    });
  });
  for (let i = 0; i + 1 < cols.length; i++)
    for (let j = 0; j + 1 < m; j++) {
      const a = i * m + j,
        b = a + m;
      o.i.push(a, b, b + 1, a, b + 1, a + 1);
    }
  return orient(o);
}
/** A bezier-like path through rows, resampled, all with the same outward normal function. */
export const along = (fn, steps, normal) =>
  Array.from({ length: steps + 1 }, (_, j) => {
    const u = j / steps,
      p = fn(u);
    return [...p, ...normal(p, u)];
  });
