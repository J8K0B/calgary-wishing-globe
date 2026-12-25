// Paving stones as solid geometry: worn, slightly tilted, their edges rounded by everybody who ever came this way.
import { BufferGeometry, BufferAttribute } from 'three';
import { GROUND, GROUND_R } from '../../../core/layout.js';
import { makeRng, noise3 } from '../../../core/random.js';

const RIM = GROUND_R - 0.045;

/** Geometry for all stones at one level of detail (2 macro, 1 diorama, 0 desk). Attributes match the ground material. */
export function pavingGeometry(path, stones, d) {
  const pos = [],
    idx = [],
    g0 = [],
    way = [],
    q = {};
  for (const st of stones) {
    const r = makeRng(Math.floor(st.id * 1e9)),
      kerb = st.kind === 'kerb',
      step = st.kind === 'step',
      gap = kerb ? 0.004 : 0.0055 + r() * 0.004;
    const s0 = st.s0 + gap,
      s1 = st.s1 - gap,
      w0 = st.w0 + gap,
      w1 = st.w1 - gap,
      cs = (s0 + s1) / 2,
      cw = (w0 + w1) / 2,
      hs = (s1 - s0) / 2,
      hw = (w1 - w0) / 2;
    if (hs < 0.03 || hw < 0.012) continue;
    path.at(cs, cw, q);
    if (Math.hypot(q.x, q.z) > RIM - 0.03) continue; // the walk goes on, the globe does not
    // outline in path coordinates: a rectangle whose corners were never quite square
    const nick = [0, 1, 2, 3].map(() => [r() * 0.02 * Math.min(1, hs * 6), r() * 0.018 * Math.min(1, hw * 6)]),
      round = Math.min(hs, hw) * (kerb ? 0.35 : 0.2) + 0.004;
    const corner = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b], i) => [a * (hs - nick[i][0]), b * (hw - nick[i][1])]);
    const ring = [],
      per = d === 2 ? 4 : 0,
      arc = d === 2 ? 3 : d === 1 ? 1 : 0;
    corner.forEach((c, i) => {
      const a = corner[(i + 3) % 4],
        b = corner[(i + 1) % 4],
        la = Math.hypot(a[0] - c[0], a[1] - c[1]),
        lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
      const A = [c[0] + ((a[0] - c[0]) / la) * round, c[1] + ((a[1] - c[1]) / la) * round],
        B = [c[0] + ((b[0] - c[0]) / lb) * round, c[1] + ((b[1] - c[1]) / lb) * round];
      if (!arc) ring.push(c);
      else
        for (let k = 0; k <= arc; k++) {
          const t = k / arc,
            m = (x, y, z) => (1 - t) * (1 - t) * x + 2 * t * (1 - t) * y + t * t * z;
          ring.push([m(A[0], c[0], B[0]), m(A[1], c[1], B[1])]);
        }
      const nx = corner[(i + 1) % 4],
        ln = Math.hypot(nx[0] - c[0], nx[1] - c[1]);
      for (let k = 1; k <= per; k++) {
        // long sides wander a little
        const t = k / (per + 1),
          jx = (noise3(cs * 9 + i * 3, k * 1.7, st.id * 40) - 0.5) * 0.012,
          ox = -(nx[1] - c[1]) / ln,
          oz = (nx[0] - c[0]) / ln;
        const u = (round + (ln - 2 * round) * t) / ln;
        ring.push([c[0] + (nx[0] - c[0]) * u + ox * jx, c[1] + (nx[1] - c[1]) * u + oz * jx]);
      }
    });
    const n = ring.length,
      lift = kerb ? 0.014 + r() * 0.012 : (r() - 0.45) * 0.006,
      ta = (r() - 0.5) * (kerb ? 0.05 : 0.028),
      tb = (r() - 0.5) * 0.028,
      deep = step ? 0.075 : kerb ? 0.06 : 0.034;
    const worn = Math.exp(-((cw / 0.2) ** 2)),
      sag = kerb || step ? 0.001 : 0.0035;
    const top = (a, b) => {
      // height of the stone's face at local (a, b)
      const s = cs + a,
        base = kerb ? path.cheek(s) + 0.008 : (st.y ?? path.level(s));
      const e = Math.min(1, Math.max(Math.abs(a) / hs, Math.abs(b) / hw));
      return (
        base +
        lift +
        a * ta +
        b * tb -
        sag * (1 - e * e) -
        (step ? 0.007 * Math.exp(-((cw + b) ** 2) / 0.05) : 0) +
        (d ? (noise3((cs + a) * 21, st.id * 90, (cw + b) * 21) - 0.5) * 0.005 : 0)
      );
    };
    // rings from the buried foot, over the rounded edge, to the middle: [inset, drop, edge weight]
    const rings =
      d === 2
        ? [
            [0, deep, 0],
            [0, 0.011, 0],
            [0.0025, 0.0045, 0.1],
            [0.008, 0.0012, 0.3],
            [0.018, 0, 0.6],
            [0.45, 0, 1],
          ]
        : d === 1
          ? [
              [0, deep, 0],
              [0.002, 0.007, 0.05],
              [0.014, 0, 0.5],
            ]
          : [[0, 0, 0.35]];
    const base = pos.length / 3,
      W = Math.min(hs, hw);
    const put = (a, b, y, e) => {
      path.at(cs + a, cw + b, q);
      const fit = Math.min(1, RIM / Math.hypot(q.x, q.z)); // the last ones are cut to the curve of the glass
      pos.push(q.x * fit, GROUND + y, q.z * fit);
      g0.push(e * 255, st.id * 255, worn * 255, kerb ? 255 : step ? 128 : 0);
      way.push(cw + b, cs + a);
    };
    for (const [ins, drop, e] of rings)
      for (const [a, b] of ring) {
        const k = ins < 0.2 ? Math.max(0, 1 - ins / W) : 1 - ins;
        put(a * k, b * k, top(a * k, b * k) - drop, e);
      }
    put(0, 0, top(0, 0), 1);
    const m = rings.length,
      centre = base + m * n;
    for (let i = 0; i < m - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = base + i * n + j,
          b = base + i * n + ((j + 1) % n),
          c = a + n,
          e = b + n;
        idx.push(a, b, e, a, e, c);
      }
    for (let j = 0; j < n; j++) idx.push(base + (m - 1) * n + j, base + (m - 1) * n + ((j + 1) % n), centre);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aG0', new BufferAttribute(new Uint8Array(g0), 4, true));
  g.setAttribute('aG1', new BufferAttribute(new Uint8Array((pos.length / 3) * 4), 4, true));
  g.setAttribute('aWay', new BufferAttribute(new Float32Array(way), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  if (g.attributes.normal.getY(idx[idx.length - 1]) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}
