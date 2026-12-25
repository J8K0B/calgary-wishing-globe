// Delaunay triangulation of scattered points, so the snow field can be fine where the eye goes (the path, the shore)
// and coarse where it does not. Incremental insertion with edge flips; twin edges are kept in H.
//
//   const tris = delaunay(xs, ys);   // Uint32Array of triples, counter-clockwise in (x, y)
//
// Feed the points in a spatially coherent order (rows, cells): each search starts where the last one ended.
export function delaunay(xs, ys) {
  const n = xs.length,
    X = new Float64Array(n + 3),
    Y = new Float64Array(n + 3),
    cap = 6 * (n + 3);
  X.set(xs);
  Y.set(ys);
  // one triangle around everything
  [
    [-4e4, -3e4],
    [4e4, -3e4],
    [0, 5e4],
  ].forEach(([x, y], i) => {
    X[n + i] = x;
    Y[n + i] = y;
  });
  const V = new Int32Array(cap),
    H = new Int32Array(cap).fill(-1),
    stack = [];
  V[0] = n;
  V[1] = n + 1;
  V[2] = n + 2;
  let T = 1,
    t = 0;
  const next = (e) => (e % 3 === 2 ? e - 2 : e + 1),
    prev = (e) => (e % 3 ? e - 1 : e + 2);
  const link = (a, b) => {
    H[a] = b;
    if (b >= 0) H[b] = a;
  };
  const inside = (a, b, c, d) => {
    // is d inside the circle through a, b, c?
    const ax = X[a] - X[d],
      ay = Y[a] - Y[d],
      bx = X[b] - X[d],
      by = Y[b] - Y[d],
      cx = X[c] - X[d],
      cy = Y[c] - Y[d];
    return (
      (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) >
      1e-13
    );
  };
  for (let p = 0; p < n; p++) {
    const x = X[p],
      y = Y[p];
    walk: for (let guard = 0; guard < 4 * n + 50; guard++) {
      // step through triangles toward the point
      for (let i = 0; i < 3; i++) {
        const e = t * 3 + i,
          a = V[e],
          b = V[next(e)];
        if ((X[b] - X[a]) * (y - Y[a]) - (Y[b] - Y[a]) * (x - X[a]) < 0 && H[e] >= 0) {
          t = (H[e] / 3) | 0;
          continue walk;
        }
      }
      break;
    }
    const e0 = t * 3,
      [a, b, c] = [V[e0], V[e0 + 1], V[e0 + 2]],
      h1 = H[e0 + 1],
      h2 = H[e0 + 2],
      e1 = T++ * 3,
      e2 = T++ * 3;
    V[e0 + 2] = p;
    V[e1] = b;
    V[e1 + 1] = c;
    V[e1 + 2] = p;
    V[e2] = c;
    V[e2 + 1] = a;
    V[e2 + 2] = p;
    link(e1, h1);
    link(e2, h2);
    link(e0 + 1, e1 + 2);
    link(e1 + 1, e2 + 2);
    link(e2 + 1, e0 + 2);
    stack.push(e0, e1, e2);
    while (stack.length) {
      // flip edges until the new point sits well
      const e = stack.pop(),
        f = H[e];
      if (f < 0) continue;
      const en = next(e),
        ep = prev(e),
        fn = next(f),
        fp = prev(f),
        u = V[e],
        v = V[en],
        d = V[fp];
      if (!inside(u, v, p, d)) continue;
      const hfn = H[fn],
        hfp = H[fp],
        hen = H[en];
      V[e] = u;
      V[en] = d;
      V[ep] = p;
      V[f] = d;
      V[fn] = v;
      V[fp] = p;
      link(e, hfn);
      link(f, hfp);
      link(fn, hen);
      link(en, fp);
      stack.push(e, f);
    }
  }
  const out = [];
  for (let i = 0; i < T * 3; i += 3) if (V[i] < n && V[i + 1] < n && V[i + 2] < n) out.push(V[i], V[i + 1], V[i + 2]);
  return new Uint32Array(out);
}
