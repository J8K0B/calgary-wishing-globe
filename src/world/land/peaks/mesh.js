// Triangles where the relief is. The grid is a hierarchy of right triangles (a RTIN, Evans et al. 1998), so one table of errors gives every level of detail,
// without cracks: a mesh for the nose, one for the desk, one for the river's mirror.
import { NA, NR, rowRadius, colAngle } from './grid.js';

const W = NA + 1;

/** Error in world units made by leaving a grid point out, children included. gx, gz: slopes; weight(a, r, h) says how much it matters there. */
export function* errors(h, gx, gz, weight) {
  const n = W * (NR + 1),
    E = new Float32Array(n),
    X = new Float32Array(n),
    Z = new Float32Array(n),
    M = new Float32Array(n);
  for (let j = 0; j <= NR; j++) {
    const r = rowRadius(j);
    for (let i = 0; i <= NA; i++) {
      const o = j * W + i,
        a = colAngle(i);
      X[o] = Math.sin(a) * r;
      Z[o] = -Math.cos(a) * r;
      M[o] = weight(a, r, h[o]);
    }
  }
  yield;
  const own = (o, a, b) => {
    // distance from the point to the middle of the edge that would replace it; sliding along the surface hardly counts
    const dx = X[o] - (X[a] + X[b]) / 2,
      dy = h[o] - (h[a] + h[b]) / 2,
      dz = Z[o] - (Z[a] + Z[b]) / 2,
      l = 1 / Math.sqrt(1 + gx[o] * gx[o] + gz[o] * gz[o]);
    const n = Math.abs((dy - gx[o] * dx - gz[o] * dz) * l),
      all = dx * dx + dy * dy + dz * dz;
    return (n + 0.12 * Math.sqrt(Math.max(0, all - n * n))) * M[o];
  };
  for (let b = 1; b < NR; b *= 2) {
    yield;
    const s = 2 * b,
      q = b / 2;
    // points in the middle of a side: their children are the four cell centres half a step away
    for (let j = 0; j <= NR; j += b)
      for (let i = j % s ? 0 : b; i <= NA; i += s) {
        const o = j * W + i,
          across = j % s !== 0;
        let e = across ? own(o, o - b * W, o + b * W) : own(o, o - b, o + b);
        if (q >= 1)
          for (const dj of [-q, q])
            for (const di of [-q, q]) {
              const k = j + dj,
                m = i + di;
              if (k >= 0 && k <= NR && m >= 0 && m <= NA && E[k * W + m] > e) e = E[k * W + m];
            }
        E[o] = e;
      }
    if (b === 1) yield;
    // cell centres: their children are the middles of the four sides. The diagonal alternates like a chessboard
    for (let j = b; j < NR; j += s)
      for (let i = b; i < NA; i += s) {
        const o = j * W + i,
          up = (((i - b) / s + (j - b) / s) & 1) === 0,
          lo = o - b * W,
          hi = o + b * W;
        const e = up ? own(o, lo - b, hi + b) : own(o, lo + b, hi - b);
        E[o] = Math.max(e, E[o - b], E[o + b], E[lo], E[hi]);
      }
  }
  return E;
}

/** Triangles whose error stays under `tol`. Returns { grid: row * (NA + 1) + column of each vertex, index }. keep(o) false drops a triangle if all three corners say so. */
export function extract(E, tol, keep) {
  const at = new Int32Array(W * (NR + 1)).fill(-1),
    grid = [],
    index = [];
  const vert = (i, j) => {
    const o = j * W + i;
    if (at[o] < 0) {
      at[o] = grid.length;
      grid.push(o);
    }
    return at[o];
  };
  const split = (ai, aj, bi, bj, ci, cj) => {
    const mi = (ai + bi) >> 1,
      mj = (aj + bj) >> 1;
    if (Math.abs(ai - ci) + Math.abs(aj - cj) > 1 && E[mj * W + mi] > tol) {
      split(ci, cj, ai, aj, mi, mj);
      split(bi, bj, ci, cj, mi, mj);
      return;
    }
    if (!keep(aj * W + ai) && !keep(bj * W + bi) && !keep(cj * W + ci)) return;
    index.push(vert(ai, aj), vert(ci, cj), vert(bi, bj)); // columns run to the right and rows away from the middle: this way round the faces look up
  };
  for (let t = 0; t * NR < NA; t++) {
    const x = t * NR,
      X = x + NR;
    if (t % 2 === 0) {
      split(x, 0, X, NR, X, 0);
      split(X, NR, x, 0, x, NR);
    } else {
      split(X, 0, x, NR, X, NR);
      split(x, NR, X, 0, x, 0);
    }
  }
  return { grid: Uint32Array.from(grid), index: Uint32Array.from(index) };
}
