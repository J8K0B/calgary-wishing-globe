import { Vector3 } from 'three';
import { TAU, lerp, rng, smoothstep } from '../../../core/random.js';
import { curveOf, mix, needle, put, raw, snowOnLimb, sweep } from './shape.js';
import { drift } from './small.js';

/** A stem that wanders: n steps from `at` along `dir`, each turned by up to `kink` radians and pulled toward `pull` (a vector). Returns points. */
export function wander(r, at, dir, len, n, kink, pull = null, tug = 0.2) {
  const p = at.clone(),
    d = dir.clone().normalize(),
    out = [p.clone()],
    t = new Vector3();
  for (let i = 0; i < n; i++) {
    t.set(r() - 0.5, r() - 0.5, r() - 0.5);
    t.addScaledVector(d, -t.dot(d))
      .normalize()
      .multiplyScalar(Math.tan(kink * r.range(0.45, 1)));
    d.add(t);
    if (pull) d.addScaledVector(pull, tug);
    d.normalize();
    p.addScaledVector(d, (len / n) * r.range(0.8, 1.2));
    out.push(p.clone());
  }
  return out;
}

/** Where an old tree meets the ground: one skin that leaves the trunk, runs out along the roots in ridges and dives, with snow banked in the angles.
 *  pts: the trunk, from below the ground up. r: its radius there. ground(x, z): the land, in the kit's frame. high: where the skin leaves the trunk, in radii. */
export function foot(k, { name, pts, r: R, n = 5, high = 1.9, reach = [1.7, 3.1], ground, kind, color, dark = 'bark', phase = 0 }) {
  const d = k.d,
    r = rng(`foot:${name}`);
  if (!d || k.cast) return;
  const c = curveOf(pts),
    ts = Array.from({ length: 33 }, (_, i) => c.getPointAt(i / 64)),
    off = (q) => Math.abs(q.y - ground(q.x, q.z)),
    low = ts.reduce((m, q) => (off(q) < off(m) ? q : m)),
    axis = (y) => ts.reduce((m, q) => (Math.abs(q.y - low.y - y) < Math.abs(m.y - low.y - y) ? q : m));
  const roots = Array.from({ length: n }, (_, j) => ({
    a: ((j + r.range(-0.26, 0.26)) / n) * TAU,
    L: R * r.range(...reach),
    w: r.range(-0.8, 0.8),
    wide: r.range(0.2, 0.31),
    up: r.range(0.75, 1.15),
  }));
  for (const q of roots)
    q.L /=
      1 + 1.6 * Math.max(0, (ground(low.x, low.z) - ground(low.x + Math.sin(q.a) * R * 2.5, low.z + Math.cos(q.a) * R * 2.5)) / (R * 2.5)); // down a bank they are short
  roots.push({ ...roots[0], a: roots[0].a + TAU });
  const m = d === 2 ? Math.round(60 / n) : 4,
    seg = m * n,
    rows = d === 2 ? 11 : 5,
    o = raw(),
    H = R * high,
    V = R * 0.42;
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= seg; j++) {
      // the columns run along the roots, closest together on their backs
      const u = 1 - i / rows,
        g = Math.min(n - 1, Math.floor(j / m)),
        t = (j - g * m) / m,
        p = roots[g],
        q = roots[g + 1],
        a0 = p.a + p.w * u * u,
        a1 = q.a + q.w * u * u,
        a = lerp(a0, a1, t - (0.78 * Math.sin(TAU * t)) / TAU);
      const near = (s, c) => Math.exp(-Math.pow((a - c) / (s.wide * (0.8 + 1.4 * Math.pow(1 - u, 1.6))), 2)),
        e0 = near(p, a0),
        e1 = near(q, a1),
        b = e0 > e1 ? p : q,
        e = Math.max(e0, e1),
        L = lerp(V, b.L, e);
      const rise = H * lerp(0.8, b.up, e) * Math.pow(1 - u, lerp(3.4, 2.9, e)),
        c1 = axis(rise),
        out = R * (0.8 + 0.1 * e - 0.3 * Math.pow(1 - u, 10)) + L * u,
        x = c1.x + Math.sin(a) * out,
        z = c1.z + Math.cos(a) * out;
      const back = R * (0.42 * Math.pow(1 - u, 0.75) * smoothstep(0, 0.35, u) - 0.4 * Math.pow(u, 7)),
        web = -0.5 * R * u * u;
      o.p.push(x, ground(x, z) + rise + lerp(web, back, e), z);
      o.g.push(-u * (R + L), a * R);
      o.c.push(mix(color, dark, 0.25 + 0.4 * (1 - e) + 0.2 * u));
      o.s.push(lerp(0.55, 0.95, e) * lerp(1, 0.8, u));
    }
  const W = seg + 1,
    at = (i, j, v) => v.fromArray(o.p, (i * W + j) * 3),
    u0 = new Vector3(),
    u1 = new Vector3(),
    v0 = new Vector3(),
    v1 = new Vector3();
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= seg; j++) {
      at(i, j === 0 ? seg - 1 : j - 1, u0);
      at(i, j === seg ? 1 : j + 1, u1);
      at(Math.max(0, i - 1), j, v0);
      at(Math.min(rows, i + 1), j, v1);
      u1.sub(u0).cross(v1.sub(v0)).normalize();
      o.n.push(u1.x, u1.y, u1.z);
    }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * W + j,
        b = a + 1,
        e = a + W,
        f = e + 1;
      o.i.push(a, b, f, a, f, e);
    }
  put(k, o, { kind, color, phase, snow: d === 2 ? 0.9 : 0.55 });
  roots.slice(0, n).forEach((q, j) => {
    // the wind banks snow between them
    const a = (q.a + roots[j + 1].a) / 2,
      g = r.range(0.75, 1.15);
    if (d < 2 && j % 2) return;
    const x = low.x + Math.sin(a) * R * 1.62,
      z = low.z + Math.cos(a) * R * 1.62;
    drift(k, [x, 0, z], [R * 0.95 * g, R * 0.4 * g, R * 1.0 * g], {
      rot: [0, a, 0],
      seg: d === 2 ? 16 : 7,
      ground: (u, w) => ground(u, w) - 0.006,
      phase,
    });
  });
}

/** Draw a list of limbs { pts, r0, r1, w0, w1, lvl }. Thick ones are swept, twigs become slivers that face the eye until the camera is close. */
export function drawLimbs(k, limbs, { kind, color, dark = 'bark', frost = 0, phase = 0, snow = 0.02, thin = 0.011, swell = 0.12 }) {
  const d = k.d,
    tw = raw(),
    dir = new Vector3();
  limbs.forEach((l, i) => {
    const sliver = d < 2 && l.r0 < thin,
      tone = (t) =>
        l.tint
          ? mix(l.tint, color, 0.5 - 0.5 * t)
          : mix(mix(color, dark, 0.3 + 0.4 * Math.sin(i * 1.7 + t * 3)), 'snowShade', frost * (0.35 + 0.65 * t) * (l.lvl > 1 ? 1 : 0.35));
    if (sliver) {
      if (d === 0 && l.lvl > 1 && i % 2) return;
      const m = Math.max(1, Math.min(d === 1 ? 6 : 2, l.pts.length - 1)),
        at = (q) => l.pts[Math.round((q / m) * (l.pts.length - 1))];
      for (let q = 0; q < m; q++) {
        const a = at(q),
          b = at(q + 1),
          L = dir.subVectors(b, a).length();
        dir.divideScalar(L);
        needle(tw, a.x, a.y, a.z, dir.x, dir.y, dir.z, L, lerp(l.r0, l.r1, q / m) * (d === 0 ? 1.7 : 1.15), {
          c: tone((q + 0.5) / m),
          tip: 0.85,
          w0: lerp(l.w0, l.w1, q / m),
          w1: lerp(l.w0, l.w1, (q + 1) / m),
          s0: 0.9,
          s1: 0.95,
          g0: 0.45,
          g1: 0.6,
        });
      }
      return;
    }
    const seg = d === 2 ? (l.r0 > 0.03 ? 16 : l.r0 > 0.012 ? 9 : l.lvl > 2 ? 4 : 5) : l.r0 > 0.03 ? [5, 8][d] : [3, 5][d],
      n = d === 2 ? Math.min(40, (l.pts.length - 1) * (l.lvl > 2 ? 1 : 3)) : Math.min([3, 6][d], l.pts.length - 1),
      lob = l.lvl === 0 ? swell : swell * 0.6;
    const rad = (t, a = 0) =>
      lerp(l.r0, l.r1, Math.pow(t, 0.8)) * (1 + lob * Math.sin(a * 2 + i + t * 9) + lob * 0.7 * Math.sin(a * 3 - t * 14 + i * 2)) +
      (l.flare ? l.flare * Math.pow(Math.max(0, 1 - t / 0.16), 2) * (0.5 + 0.5 * Math.cos(4 * a + i)) : 0);
    put(
      k,
      sweep(l.pts, rad, {
        seg,
        n,
        ref: l.r0,
        tip: l.r1 < 0.02 ? 1.5 : false,
        look: (t, a) => ({
          c: tone(t),
          s: (l.lvl === 0 ? Math.min(1, 0.55 + t * 4) : 0.95) * (0.86 + 0.14 * Math.cos(a)),
          w: lerp(l.w0, l.w1, t),
        }),
      }),
      { kind, color, phase, snow: 0.9 },
    );
    if (d && !k.cast && snow && l.r0 > 0.007)
      put(
        k,
        snowOnLimb(
          l.pts,
          (t) => rad(t),
          (t) => (snow + l.r0 * 0.25) * (0.5 + 0.85 * Math.sin(t * 13 + i * 2.1)),
          { seg: d === 2 ? 7 : 2, n: d === 2 ? 20 : 5, from: 0.06, to: 0.94, wind: (t) => lerp(l.w0, l.w1, t) },
        ),
        { kind: 'snow', color: 'snow', phase, aux: 0.08 },
      );
  });
  put(k, tw, { kind: 'needle', color, phase });
}
