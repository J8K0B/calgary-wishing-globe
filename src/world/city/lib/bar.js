// A flat bar of steel, bent along a path: the bands of the Peace Bridge, rails, frames. The kit has round tubes, this one has faces and edges.
//
//   bar(k, frames, { w, t, bevel }, outer, inner)
//     frames: [{ p: [x, y, z], n: [x, y, z] }, ...]   p lies on the inner face, n points outward. The bar is w wide and t thick
//     outer: options for the outer face and the edges; inner: for the inner face (left out: like the outer one; false: none)
import { Vector3 } from 'three';

const _a = new Vector3(),
  _b = new Vector3(),
  _c = new Vector3(),
  _n = new Vector3();

export function bar(k, frames, { w, t = 0, bevel = 0, closed = false }, outer, inner = outer) {
  const n = frames.length,
    P = frames.map((f) => new Vector3(...f.p)),
    N = frames.map((f) => new Vector3(...f.n)),
    S = P.map((_, i) => {
      const a = P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)],
        b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      return new Vector3().subVectors(b, a).cross(N[i]).normalize();
    });
  const run = [0];
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + P[i % n].distanceTo(P[i - 1]));
  const wide = typeof w === 'function' ? w : () => w;
  // one face: from a to b in the plane of the section (sideways as a share of the width, outward), with its normal there
  const face = (raw, [sa, oa, na], [sb, ob, nb], cut) => {
    const base = raw.p.length / 3,
      m = closed ? n + 1 : n;
    for (let j = 0; j < m; j++) {
      const i = j % n,
        W = wide(j / (m - 1));
      for (const [s, o, [ns, no], g] of [
        [sa, oa, na, 0],
        [sb, ob, nb, 1],
      ]) {
        const side = s * W + (s > 0 ? -cut[g] : cut[g]);
        raw.p.push(P[i].x + S[i].x * side + N[i].x * o, P[i].y + S[i].y * side + N[i].y * o, P[i].z + S[i].z * side + N[i].z * o);
        raw.n.push(S[i].x * ns + N[i].x * no, S[i].y * ns + N[i].y * no, S[i].z * ns + N[i].z * no);
        raw.g.push(run[j], side + o);
      }
    }
    // which way round: asked of the first piece that is long enough to answer
    const at = (i, v) => v.set(raw.p[i * 3], raw.p[i * 3 + 1], raw.p[i * 3 + 2]);
    at(base, _a);
    at(base + 1, _b).sub(_a);
    at(base + 2, _c).sub(_a);
    const flip = _b.cross(_c).dot(_n.set(raw.n[base * 3], raw.n[base * 3 + 1], raw.n[base * 3 + 2])) < 0;
    for (let j = 0; j < m - 1; j++) {
      const a = base + j * 2,
        b = a + 1,
        c = a + 2,
        d = a + 3;
      if (flip) raw.i.push(a, c, b, b, c, d);
      else raw.i.push(a, b, c, b, d, c);
    }
  };
  const fresh = () => ({ p: [], n: [], g: [], i: [] }),
    out = fresh(),
    c = bevel,
    q = Math.SQRT1_2;
  face(out, [-0.5, t, [0, 1]], [0.5, t, [0, 1]], [c, c]);
  if (t > 0) {
    if (c > 0) {
      face(out, [-0.5, t - c, [-q, q]], [-0.5, t, [-q, q]], [0, c]);
      face(out, [0.5, t - c, [q, q]], [0.5, t, [q, q]], [0, c]);
    }
    face(out, [-0.5, 0, [-1, 0]], [-0.5, t - c, [-1, 0]], [0, 0]);
    face(out, [0.5, 0, [1, 0]], [0.5, t - c, [1, 0]], [0, 0]);
  }
  k.emit(out, outer);
  if (inner) {
    const back = fresh();
    face(back, [-0.5, 0, [0, -1]], [0.5, 0, [0, -1]], [0, 0]);
    k.emit(back, inner);
  }
}
