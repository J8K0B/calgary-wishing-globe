import { Quaternion, Vector3 } from 'three';
import { Carving } from './carving.js';
import { clamp, lerp, smoothstep, TAU } from '../../../core/random.js';

// Hand tools for the yokai of this folder. Cloth, hair and blades are raw arrays { p, n, g, i } with a few lists beside them (one entry per
// vertex), so that colour, bones and drift can be given per vertex: put(k, raw, { tint: (i, x, y, z) => ... }).

const joint = [],
  share = []; // bones and weights of the vertex at hand
const _a = new Vector3(),
  _b = new Vector3(),
  _c = new Vector3(),
  _n = new Vector3(),
  _t = new Vector3(),
  _x = new Vector3();

/** Clay that keeps its bones and is quick to mesh (the stone carver's grid of neighbours under the core's way of blending). */
export class Flesh extends Carving {
  /** room: [x0, y0, z0, x1, y1, z1], when only what lies in there is wanted; the rest is left out before anything is measured. */
  mesh(cell, room = null) {
    this.grid = Math.max(0.018, cell * 4);
    this.room = room && room.map((q, i) => q + (i < 3 ? -6 : 6) * cell);
    const out = super.mesh(cell);
    this.room = null;
    return out;
  }
  dist(x, y, z) {
    const r = this.room;
    return r && (x < r[0] || y < r[1] || z < r[2] || x > r[3] || y > r[4] || z > r[5]) ? 1 : super.dist(x, y, z);
  }
  /** The volumes near a point, kept per block of the mesh: with the carver's fixed grid every sample of a coarse mesh would make a list of its own. */
  near(x, y, z) {
    const s = this.grid ?? 0.018,
      i = Math.floor(x / s),
      j = Math.floor(y / s),
      k = Math.floor(z / s),
      id = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512;
    if (id === this.lastId && this.cells) return this.last;
    let l = (this.cells ??= new Map()).get(id);
    if (!l) {
      const cx = (i + 0.5) * s,
        cy = (j + 0.5) * s,
        cz = (k + 0.5) * s,
        reach = s * 0.87 + (this.far ?? 0.034);
      l = [];
      for (const p of this.list) {
        const a = cx - p.x,
          b = cy - p.y,
          c = cz - p.z,
          m = reach + p.k + p.R;
        if (a * a + b * b + c * c < m * m) l.push(p);
      }
      this.cells.set(id, l);
    }
    this.lastId = id;
    this.last = l;
    return l;
  }
  /** Colour, grain and bones at a point: what Clay.attrs answers, without a Map for every vertex. */
  attrs(x, y, z, out) {
    const near = this.near(x, y, z),
      list = near.length ? near : this.list;
    let d = 1e9,
      best = 1e9,
      src = this.list[0],
      r = 0,
      g = 0,
      b = 0,
      n = 0;
    for (const p of list) {
      const dx = x - p.x,
        dy = y - p.y,
        dz = z - p.z,
        k = p.k,
        s = p.cut ? -1 : 1,
        first = d > 1e8,
        lim = s * d + Math.max(k, p.soft) + p.R;
      if (d < 1e8 && (lim < 0 || dx * dx + dy * dy + dz * dz > lim * lim)) continue;
      const e = s * p.d(x, y, z),
        wins = s * (d - e),
        mix = first ? 1 : p.hard ? (wins > 0 ? 1 : 0) : clamp(0.5 + (0.5 * wins) / k),
        take = first ? 1 : clamp(0.5 + (0.5 * wins) / p.soft);
      if (mix > 0) {
        r += (p.rgb[0] - r) * mix;
        g += (p.rgb[1] - g) * mix;
        b += (p.rgb[2] - b) * mix;
      }
      if (take > 0 && !p.cut) {
        let at = -1;
        for (let i = 0; i < n; i++) {
          share[i] *= 1 - take;
          if (joint[i] === p.bone) at = i;
        }
        if (at < 0) {
          at = n++;
          joint[at] = p.bone;
          share[at] = 0;
        }
        share[at] += take;
      }
      if (!p.cut && e < best) {
        best = e;
        src = p;
      }
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = p.cut ? Math.max(d, e) + h * h * k * 0.25 : Math.min(d, e) - h * h * k * 0.25;
    }
    out.color = (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
    out.grain = src.g(x, y, z);
    const bones = (out.bones = []);
    for (let i = 0; i < n; i++)
      if (share[i] > 0.02) {
        let j = bones.length;
        while (j > 0 && bones[j - 1][1] < share[i]) j--;
        bones.splice(j, 0, [joint[i], share[i]]);
      }
    if (bones.length > 4) bones.length = 4;
    return out;
  }
}
/** Mesh a sculpture into a kit. cells: facet at detail 0, 1, 2. tint(x, y, z, open, colour, ny) -> colour. Hollows are painted darker.
 *  keep(x, y, z): false where nobody will ever look (under the robe, inside the hair). room: see Flesh.mesh. */
export function mould(k, c, { cells, tint = null, dark = 0.55, near = 0.012, keep = null, room = null, ...o }) {
  let { raw, colors, bones } = c.mesh(cells[k.d], room);
  if (keep) ({ raw, colors, bones } = trim(raw, colors, bones, keep));
  const n = raw.p.length / 3,
    open = new Float32Array(n),
    h = [near * 0.5, near * 1.3, near * 3];
  for (let i = 0; i < n; i++) {
    const j = i * 3;
    let s = 0;
    for (const e of h) s += clamp(c.dist(raw.p[j] + raw.n[j] * e, raw.p[j + 1] + raw.n[j + 1] * e, raw.p[j + 2] + raw.n[j + 2] * e) / e);
    open[i] = s / 3;
  }
  put(k, raw, {
    ...o,
    tint: (i, x, y, z) => (tint ? tint(x, y, z, open[i], colors[i], raw.n[i * 3 + 1]) : colors[i]),
    shade: (i) => lerp(1 - dark, 1, smoothstep(0.1, 0.92, open[i])),
    skin: k.skinned ? (i) => bones[i] : undefined,
  });
  return { raw, open, bones };
}
function trim(raw, colors, bones, keep) {
  const map = new Int32Array(colors.length).fill(-1),
    o = { p: [], n: [], g: [], i: [] },
    C = [],
    B = [],
    ok = colors.map((_, i) => keep(raw.p[i * 3], raw.p[i * 3 + 1], raw.p[i * 3 + 2]));
  const add = (a) => {
    if (map[a] < 0) {
      map[a] = C.length;
      for (let m = 0; m < 3; m++) {
        o.p.push(raw.p[a * 3 + m]);
        o.n.push(raw.n[a * 3 + m]);
      }
      o.g.push(raw.g[a * 2], raw.g[a * 2 + 1]);
      C.push(colors[a]);
      B.push(bones[a]);
    }
    return map[a];
  };
  for (let f = 0; f < raw.i.length; f += 3) {
    const [a, b, c] = [raw.i[f], raw.i[f + 1], raw.i[f + 2]];
    if (ok[a] || ok[b] || ok[c]) o.i.push(add(a), add(b), add(c));
  }
  return { raw: o, colors: C, bones: B };
}
/** Emit raw arrays with values per vertex number: tint, shade, wind, aux, skin may be functions (i, x, y, z). */
export function put(k, raw, o = {}) {
  const q = { ...o };
  for (const key of ['tint', 'shade', 'wind', 'aux', 'skin'])
    if (typeof o[key] === 'function') {
      let i = 0;
      const f = o[key];
      q[key] = (x, y, z) => f(i++, x, y, z);
    }
  k.emit(raw, q);
  return raw;
}

/** Smooth curve through rows [x, a, b, ...] with rising x that never overshoots (Fritsch and Carlson). Returns x => [a, b, ...]. */
export function curve(rows) {
  const n = rows.length,
    m = rows[0].length - 1,
    S = [];
  for (let c = 1; c <= m; c++) {
    const d = [],
      s = [];
    for (let i = 0; i < n - 1; i++) d.push((rows[i + 1][c] - rows[i][c]) / (rows[i + 1][0] - rows[i][0]));
    for (let i = 0; i < n; i++)
      s.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
    S.push(s);
  }
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > rows[i + 1][0]) i++;
    const a = rows[i],
      b = rows[i + 1],
      h = b[0] - a[0],
      t = clamp((x - a[0]) / h),
      t2 = t * t,
      t3 = t2 * t,
      out = [];
    for (let c = 0; c < m; c++)
      out.push(
        (2 * t3 - 3 * t2 + 1) * a[c + 1] + (t3 - 2 * t2 + t) * h * S[c][i] + (-2 * t3 + 3 * t2) * b[c + 1] + (t3 - t2) * h * S[c][i + 1],
      );
    return out;
  };
}
/** Points of any dimension joined smoothly, t 0..1 over all of them (Catmull-Rom). */
export function through(P, t) {
  const m = P.length - 1,
    x = clamp(t) * m,
    k = Math.min(m - 1, Math.floor(x)),
    f = x - k,
    a = P[Math.max(0, k - 1)],
    b = P[k],
    c = P[k + 1],
    d = P[Math.min(m, k + 2)];
  return b.map(
    (q, i) =>
      0.5 * (2 * q + (c[i] - a[i]) * f + (2 * a[i] - 5 * q + 4 * c[i] - d[i]) * f * f + (3 * q - a[i] - 3 * c[i] + d[i]) * f * f * f),
  );
}
/** Bone weights along a line: stops [[x, bone], ...] with rising x, blended softly between two stops. */
export function ramp(stops, x) {
  let i = 0;
  while (i < stops.length - 1 && x > stops[i + 1][0]) i++;
  if (i === stops.length - 1 || x <= stops[i][0]) return [[stops[i][1], 1]];
  const f = smoothstep(0, 1, (x - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
  return [
    [stops[i][1], 1 - f],
    [stops[i + 1][1], f],
  ];
}
/** Two lists of weights mixed. */
export const mixSkin = (a, b, t) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const m = new Map();
  for (const [q, w] of a) m.set(q, w * (1 - t));
  for (const [q, w] of b) m.set(q, (m.get(q) || 0) + w * t);
  return [...m].sort((p, q) => q[1] - p[1]).slice(0, 4);
};

/**
 * A piece of cloth fn(u, v) -> [x, y, z]; with u to the right and v upward one looks at its outer side. It has a lining `thick` behind it and a hem.
 * raw.u, raw.v, raw.out (1 outside, 0 lining) per vertex; g is measured in world units, x along v and y along u, so a pattern keeps its size.
 */
export function cloth(fn, nu, nv, { thick = 0.004, lining = true, wrap = false } = {}) {
  const raw = { p: [], n: [], g: [], i: [], u: [], v: [], out: [] },
    W = nu + 1,
    e = 2e-3,
    P = [],
    gu = [],
    gv = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const q = fn(i / nu, j / nv),
        k = j * W + i,
        d = (o) => Math.hypot(q[0] - P[o][0], q[1] - P[o][1], q[2] - P[o][2]);
      P.push(q);
      gu.push(i ? gu[k - 1] + d(k - 1) : 0);
      gv.push(j ? gv[k - W] + d(k - W) : 0);
    }
  const N = P.map((q, k) => {
    const u = (k % W) / nu,
      v = Math.floor(k / W) / nv,
      w = (x) => (wrap ? x - Math.floor(x) : clamp(x));
    const a = fn(w(u + e), v),
      b = fn(w(u - e), v),
      c = fn(u, clamp(v + e)),
      d = fn(u, clamp(v - e));
    _a.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    _b.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
    _a.cross(_b);
    if (_a.lengthSq() < 1e-18) _a.set(0, 1, 0);
    _a.normalize();
    return [_a.x, _a.y, _a.z];
  });
  for (const s of lining ? [1, 0] : [1])
    P.forEach((q, k) => {
      const n = N[k],
        t = s ? 0 : thick;
      raw.p.push(q[0] - n[0] * t, q[1] - n[1] * t, q[2] - n[2] * t);
      raw.n.push(...(s ? n : n.map((x) => -x)));
      raw.g.push(gv[k], gu[k]);
      raw.u.push((k % W) / nu);
      raw.v.push(Math.floor(k / W) / nv);
      raw.out.push(s);
    });
  const O = P.length,
    I = raw.i;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * W + i,
        b = a + 1,
        c = b + W,
        d = a + W;
      I.push(a, b, c, a, c, d);
      if (lining) I.push(O + a, O + c, O + b, O + a, O + d, O + c);
    }
  if (lining) {
    const hem = (a, b) => I.push(a, O + a, O + b, a, O + b, b);
    for (let i = 0; i < nu; i++) {
      hem(i + 1, i);
      hem(nv * W + i, nv * W + i + 1);
    }
    if (!wrap)
      for (let j = 0; j < nv; j++) {
        hem(j * W, j * W + W);
        hem(j * W + W + nu, j * W + nu);
      }
  }
  return raw;
}
/**
 * A lock of hair (or a blade of grass, a whisker, a feather's shaft): a lens-shaped strand that ends in a point.
 * pts: [x, y, z] control points; w, t: half width and half thickness, numbers or (0..1) => number; out(p, s) -> which way it faces.
 * side: how round it is lit across. raw.s: place along the lock per vertex.
 */
export function lock(pts, w, t, out, { steps = 10, sides = 4, side = 0.75 } = {}) {
  const raw = { p: [], n: [], g: [], i: [], s: [] },
    mid = [],
    Wd = typeof w === 'function' ? w : (s) => w * Math.sqrt(Math.sin(Math.PI * clamp(0.16 + 0.84 * s))),
    H = typeof t === 'function' ? t : (s) => t * (1 - s * 0.8);
  let run = 0,
    last = null;
  for (let j = 0; j <= steps; j++) {
    const s = j / steps,
      q = through(pts, s),
      a = through(pts, Math.max(0, s - 0.01)),
      b = through(pts, Math.min(1, s + 0.01));
    if (last) run += Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]);
    last = q;
    mid.push(q);
    _t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    _n.set(...out(q, s));
    _n.addScaledVector(_t, -_n.dot(_t)).normalize();
    _x.crossVectors(_t, _n);
    if (j === steps) {
      raw.p.push(q[0], q[1], q[2]);
      raw.n.push(_n.x, _n.y, _n.z);
      raw.g.push(run, 0);
      raw.s.push(1);
      break;
    }
    const ww = Wd(s),
      hh = H(s);
    for (let i = 0; i < sides; i++) {
      const A = (i / sides) * TAU,
        c = Math.cos(A),
        z = Math.sin(A);
      raw.p.push(q[0] + _x.x * c * ww + _n.x * z * hh, q[1] + _x.y * c * ww + _n.y * z * hh, q[2] + _x.z * c * ww + _n.z * z * hh);
      _c.copy(_x)
        .multiplyScalar(c * side)
        .addScaledVector(_n, Math.abs(z) < 0.01 ? 0.6 : z)
        .normalize();
      raw.n.push(_c.x, _c.y, _c.z);
      raw.g.push(run, c * ww);
      raw.s.push(s);
    }
  }
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * sides + i,
        b = j * sides + ((i + 1) % sides);
      if (j === steps - 1) raw.i.push(a, b, steps * sides);
      else raw.i.push(a, b, b + sides, a, b + sides, a + sides);
    }
  if (sides > 2)
    for (let f = 0; f < raw.i.length; f += 3) {
      // outward is away from the middle of the strand
      const [i, j, l] = [raw.i[f], raw.i[f + 1], raw.i[f + 2]],
        P = raw.p,
        v = (x) => [P[x * 3], P[x * 3 + 1], P[x * 3 + 2]],
        a = v(i),
        b = v(j),
        c = v(l),
        m = [i, j, l].map((x) => mid[Math.floor(x / sides)]);
      _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(_b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
      _c.set(
        a[0] + b[0] + c[0] - m[0][0] - m[1][0] - m[2][0],
        a[1] + b[1] + c[1] - m[0][1] - m[1][1] - m[2][1],
        a[2] + b[2] + c[2] - m[0][2] - m[1][2] - m[2][2],
      );
      if (_a.dot(_c) < 0) {
        raw.i[f + 1] = l;
        raw.i[f + 2] = j;
      }
    }
  return raw;
}

/**
 * A curl of wool that lies coiled like a snail on whatever the kit's matrix stands on (z is up), some fifty triangles; a cushion at lesser detail.
 * R: its radius; bow: how strongly the body under it curves away.
 */
export function snail(k, R, { dir = 1, turns = 1.35, high = 0.62, bow = 3, tone = 1, ...o } = {}) {
  const d = k.d,
    raw = { p: [], n: [], g: [], i: [] },
    dark = [],
    add = (x, y, z, nx, ny, nz, s) => {
      raw.p.push(x, y, z - bow * (x * x + y * y));
      const l = Math.hypot(nx, ny, nz) || 1;
      raw.n.push(nx / l, ny / l, nz / l);
      raw.g.push(x, y);
      dark.push(s * tone);
    };
  if (d < 2) {
    const n = d ? 6 : 4;
    for (const [q, z, up, s] of [
      [1.04, -0.22, 0.15, 0.5],
      [0.66, 0.42, 0.8, 1],
    ])
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          c = Math.cos(a),
          m = Math.sin(a);
        add(c * q * R, m * q * R, z * R, c, m, up * 1.6, s);
      }
    add(0, 0, 0.58 * R, 0, 0, 1, 1.08);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      raw.i.push(i, j, n + j, i, n + j, n + i, n + i, n + j, 2 * n);
    }
  } else {
    // outer foot, shoulder, inner side of the coil
    const n = Math.round(8.5 * turns),
      S = [
        [1, -1.0, 1, 0.05, 0.45],
        [0.6, 0.62, 0.55, 0.85, 1.1],
        [-0.8, 0.25, -0.75, 0.66, 0.62],
      ];
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        a = dir * t * turns * TAU,
        c = Math.cos(a),
        m = Math.sin(a),
        rho = R * (1 - 0.82 * Math.pow(t, 0.9)),
        w = R * 0.33 * (1 - 0.34 * t) * Math.min(1, 0.3 + t * 5),
        up = high * R * (0.2 + 0.66 * t);
      for (const [u, v, nu, nv, s] of S) {
        const q = Math.max(0, rho - w * 0.7 + u * w);
        add(c * q, m * q, up + v * w, c * nu, m * nu, nv, s);
      }
    }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < 2; i++) {
        const a = j * 3 + i,
          b = a + 1,
          e = a + 3,
          g = e + 1;
        if (dir > 0) raw.i.push(a, e, g, a, g, b);
        else raw.i.push(a, g, e, a, b, g);
      }
  }
  return put(k, raw, { ...o, shade: (i) => dark[i] });
}

// ---- two-bone arms and legs -----------------------------------------------------------------------
const S = new Vector3(),
  E = new Vector3(),
  T = new Vector3(),
  D = new Vector3(),
  U = new Vector3(),
  V = new Vector3(),
  q1 = new Quaternion(),
  q2 = new Quaternion();
/**
 * Bend an arm so that the wrist comes to `target`. rest: [shoulder, elbow, wrist] in the space of the shoulder's parent, at rest; pole: which way the
 * elbow points. Writes the turns of the two bones (rest turns are the identity).
 */
export function reach(upper, lower, rest, target, pole) {
  S.set(...rest[0]);
  const a = _a.set(...rest[1]).distanceTo(S),
    b = _b.set(...rest[2]).distanceTo(_a);
  T.set(...target);
  D.subVectors(T, S);
  const d = clamp(D.length(), Math.abs(a - b) + 1e-4, (a + b) * 0.9995);
  D.normalize();
  U.set(...pole);
  U.addScaledVector(D, -U.dot(D)).normalize();
  const x = (a * a - b * b + d * d) / (2 * d),
    y = Math.sqrt(Math.max(0, a * a - x * x));
  E.copy(S).addScaledVector(D, x).addScaledVector(U, y);
  V.subVectors(_a.set(...rest[1]), S).normalize();
  q1.setFromUnitVectors(V, _c.subVectors(E, S).normalize());
  V.subVectors(_b.set(...rest[2]), _a).normalize();
  T.copy(S).addScaledVector(D, d);
  q2.setFromUnitVectors(V, _c.subVectors(T, E).normalize());
  upper.quaternion.copy(q1);
  lower.quaternion.copy(q1).invert().multiply(q2);
}

/** Eases for performances told by a clock: ramps up over [a, b]; hump: up, stay, down. */
export const rise = (t, a, b) => smoothstep(a, b, t);
export const hump = (t, a, b, c, d) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
/** Move v toward to, k per second, the same at every frame rate. */
export const toward = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));
export { clamp, lerp, smoothstep, TAU };
