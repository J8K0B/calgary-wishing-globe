// The stone-carver's bench: shells with soft edges, hexagonal turning, lotus petals, low relief, old-granite colours, and snow that lies on things.
// Used by the lanterns, the lion-dogs, the fox, the Jizo and the basin.
import { Vector3 } from 'three';
import { P } from '../../../core/palette.js';
import { noise3, clamp, smoothstep, lerp, TAU } from '../../../core/random.js';

/**
 * An indexed surface whose normals are worked out at the end. Faces that meet at less than `crease` radians are smoothed,
 * weighted by area: a narrow bevel then reads as a rounded edge and the big faces beside it stay flat.
 */
export class Shell {
  // w: one optional number per point (how far snow sinks there)
  constructor() {
    this.p = [];
    this.i = [];
    this.w = null;
  }
  add(x, y, z) {
    this.p.push(x, y, z);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) {
    this.i.push(a, b, c);
    return this;
  }
  quad(a, b, c, d) {
    this.i.push(a, b, c, a, c, d);
    return this;
  }
  /** fn(i, j) -> [x, y, z], i = 0..nu to the right, j = 0..nv up, seen from outside. wrap: the last column is the first. */
  grid(nu, nv, fn, { wrap = false, flip = false } = {}) {
    const base = this.p.length / 3,
      w = wrap ? nu : nu + 1;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i < w; i++) {
        const q = fn(i, j);
        this.p.push(q[0], q[1], q[2]);
        if (q.length > 3) (this.w ??= []).push(q[3]);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * w + i,
          b = base + j * w + ((i + 1) % w),
          c = b + w,
          d = a + w;
        if (flip) this.quad(a, d, c, b);
        else this.quad(a, b, c, d);
      }
    return this;
  }
  /** Raw arrays for Kit.emit. */
  raw(crease = 0.95) {
    const { p, i: idx } = this,
      key = new Map(),
      to = new Int32Array(p.length / 3),
      q = [],
      w = [];
    for (let v = 0; v < to.length; v++) {
      // weld what coincides, so seams vanish
      const x = p[v * 3],
        y = p[v * 3 + 1],
        z = p[v * 3 + 2];
      const h = (Math.round(x * 3e4) + 90000) * 4e10 + (Math.round(y * 3e4) + 90000) * 2e5 + Math.round(z * 3e4) + 90000;
      let id = key.get(h);
      if (id === undefined) {
        id = q.length / 3;
        key.set(h, id);
        q.push(x, y, z);
        if (this.w) w.push(this.w[v] ?? 0);
      }
      to[v] = id;
    }
    const F = [],
      fn = [],
      at = Array.from({ length: q.length / 3 }, () => []);
    for (let t = 0; t < idx.length; t += 3) {
      const a = to[idx[t]],
        b = to[idx[t + 1]],
        c = to[idx[t + 2]];
      if (a === b || b === c || a === c) continue;
      const ux = q[b * 3] - q[a * 3],
        uy = q[b * 3 + 1] - q[a * 3 + 1],
        uz = q[b * 3 + 2] - q[a * 3 + 2],
        vx = q[c * 3] - q[a * 3],
        vy = q[c * 3 + 1] - q[a * 3 + 1],
        vz = q[c * 3 + 2] - q[a * 3 + 2];
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx,
        l = Math.hypot(nx, ny, nz);
      if (l < 1e-12) continue;
      const f = F.length / 3;
      F.push(a, b, c);
      fn.push(nx, ny, nz, l);
      at[a].push(f);
      at[b].push(f);
      at[c].push(f);
    }
    const out = { p: [], n: [], g: [], i: [], w: this.w ? [] : null },
      split = at.map(() => []),
      lim = Math.cos(crease);
    for (let f = 0; f < F.length / 3; f++)
      for (let k = 0; k < 3; k++) {
        const v = F[f * 3 + k],
          x = fn[f * 4],
          y = fn[f * 4 + 1],
          z = fn[f * 4 + 2],
          l = fn[f * 4 + 3];
        let sx = 0,
          sy = 0,
          sz = 0;
        for (const g of at[v])
          if ((fn[g * 4] * x + fn[g * 4 + 1] * y + fn[g * 4 + 2] * z) / (l * fn[g * 4 + 3]) >= lim) {
            sx += fn[g * 4];
            sy += fn[g * 4 + 1];
            sz += fn[g * 4 + 2];
          }
        const m = Math.hypot(sx, sy, sz) || 1;
        sx /= m;
        sy /= m;
        sz /= m;
        let s = split[v].find((e) => e[1] * sx + e[2] * sy + e[3] * sz > 0.9995);
        if (!s) {
          s = [out.p.length / 3, sx, sy, sz];
          split[v].push(s);
          const X = q[v * 3],
            Y = q[v * 3 + 1],
            Z = q[v * 3 + 2];
          out.p.push(X, Y, Z);
          out.n.push(sx, sy, sz);
          out.g.push(Y, X + Z);
          if (out.w) out.w.push(w[v]);
        }
        out.i.push(s[0]);
      }
    return out;
  }
}

/** Where the columns of a turned form stand: [angle of the face, position across it -1..1]. Faces are centred on angle 0 (+z), 60, 120 ... degrees. */
function columns(sides, per, soft) {
  const out = [];
  for (let s = 0; s < sides; s++)
    for (let c = 0; c <= per; c++) {
      if (!soft && c === per) continue;
      out.push([(s / sides) * TAU, soft ? -1 + (2 * c) / per : -1 + (2 * c) / per]);
    }
  return out;
}
/**
 * Turn a profile [[r, y], ...] bottom to top. `sides` flat faces (r is then the distance to the middle of a face) or 0 for round.
 *   per: columns across one face   soft: width of the worn corner   push(ang, x, s, r, y) -> [out, up]   chip: depth of small damage along the corners
 */
export function turn(
  k,
  profile,
  {
    sides = 6,
    per = 1,
    soft = 0.005,
    seg = 24,
    push = null,
    chip = 0,
    crease = 0.95,
    capBottom = false,
    capTop = true,
    seed = 0,
    ...o
  } = {},
) {
  const s = new Shell(),
    half = Math.PI / (sides || 1),
    rows = profile.length - 1;
  const cols = sides ? columns(sides, per, soft) : Array.from({ length: seg }, (_, i) => [(i / seg) * TAU, 0]);
  let run = 0;
  const S = profile.map((q, i) => (run += i ? Math.hypot(q[0] - profile[i - 1][0], q[1] - profile[i - 1][1]) : 0));
  const point = (i, j) => {
    const [r, y] = profile[j],
      [f, x] = cols[i];
    let X,
      Z,
      ang = f,
      e = 0;
    if (sides) {
      const hw = Math.max(0, r * Math.tan(half) - (soft ? soft : 0));
      X = r * Math.sin(f) + x * hw * Math.cos(f);
      Z = r * Math.cos(f) - x * hw * Math.sin(f);
      ang = Math.atan2(X, Z);
      if (chip && r > 0.02 && Math.abs(x) > 0.99) e = -chip * Math.max(0, noise3(X * 46 + seed, y * 60 + seed * 3, Z * 46) - 0.5) * 2;
    } else {
      X = r * Math.sin(f);
      Z = r * Math.cos(f);
    }
    let up = 0;
    if (push) {
      const d = push(ang, x, S[j] / run, r, y, f);
      e += d[0];
      up = d[1];
    }
    if (e) {
      const l = Math.hypot(X, Z) || 1;
      X += (X / l) * e;
      Z += (Z / l) * e;
    }
    return [X, y + up, Z];
  };
  s.grid(cols.length, rows, point, { wrap: true });
  const cap = (j, flip) => {
    const y = profile[j][1],
      c = s.add(0, y, 0),
      b = cols.map((_, i) => j * cols.length + i);
    b.forEach((a, i) => {
      const n = b[(i + 1) % b.length];
      if (flip) s.tri(c, n, a);
      else s.tri(c, a, n);
    });
  };
  if (capBottom) cap(0, true);
  if (capTop) cap(rows, false);
  return k.emit(s.raw(crease), o);
}

/**
 * Height 0..1 of a carved ring of lotus petals. ang: angle, s: 0 at the root .. 1 at the tip, n petals. Each petal swells in two lobes with a
 * fine rib between them (fukuben), and the tips of a second row look out from behind.
 */
export function lotus(ang, s, n, { lobes = true } = {}) {
  const one = (t, q) => {
    const x = (((t % 1) + 1) % 1) * 2 - 1,
      u = clamp(q),
      w = u < 0.55 ? 0.8 + 0.2 * Math.sin((u / 0.55) * Math.PI * 0.5) : Math.pow(Math.max(0, 1 - Math.pow((u - 0.55) / 0.45, 2.1)), 0.62);
    const e = (w - Math.abs(x)) / 0.2;
    if (e <= 0 || q >= 1) return 0;
    const l = lobes ? 0.72 + 0.28 * Math.sin(Math.min(1, Math.abs(x) / Math.max(w, 0.05)) * Math.PI) : 1;
    return smoothstep(0, 1, e) * l * (0.62 + 0.38 * Math.sin(Math.min(1, u * 1.08) * Math.PI * 0.82));
  };
  const t = (ang / TAU) * n;
  return Math.max(one(t + 0.5, s * 1.04), 0.52 * one(t, s));
}

// ---- low relief ------------------------------------------------------------------------------------------------------------
/** Distance to a round cone in 2D. */
const cone2 = (x, y, a, b) => {
  const bx = b[0] - a[0],
    by = b[1] - a[1],
    u = clamp(((x - a[0]) * bx + (y - a[1]) * by) / (bx * bx + by * by || 1));
  return Math.hypot(x - a[0] - bx * u, y - a[1] - by * u) - (a[2] + (b[2] - a[2]) * u);
};
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** A figure drawn with chains of [x, y, radius]; returns its distance function. */
export const figure =
  (chains, melt = 0.03) =>
  (x, y) => {
    let d = 9;
    for (const c of chains) for (let i = 0; i < c.length - 1; i++) d = smin(d, cone2(x, y, c[i], c[i + 1]), melt);
    return d;
  };
const spiral = (cx, cy, r0, r1, a0, turns, w0, w1, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      a = a0 + t * turns * TAU,
      r = lerp(r0, r1, Math.pow(t, 0.8));
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, lerp(w0, w1, t)];
  });
/** A sika deer looking back over its shoulder, the beast of Kasuga. Feet at y 0, about 1 tall. */
export const DEER = figure(
  [
    [
      [-0.2, 0.52, 0.115],
      [0.0, 0.5, 0.1],
      [0.17, 0.54, 0.105],
    ],
    [
      [-0.23, 0.47, 0.105],
      [-0.19, 0.42, 0.07],
    ],
    [
      [0.2, 0.58, 0.075],
      [0.31, 0.77, 0.042],
      [0.3, 0.84, 0.045],
    ],
    [
      [0.29, 0.84, 0.046],
      [0.17, 0.79, 0.02],
    ],
    [
      [0.31, 0.87, 0.02],
      [0.4, 0.93, 0.008],
    ],
    [
      [0.25, 0.87, 0.012],
      [0.2, 0.94, 0.006],
    ],
    [
      [0.3, 0.88, 0.012],
      [0.33, 1.0, 0.011],
      [0.27, 1.1, 0.008],
    ],
    [
      [0.33, 0.99, 0.01],
      [0.42, 1.06, 0.007],
    ],
    [
      [0.2, 0.46, 0.055],
      [0.235, 0.26, 0.022],
      [0.215, 0.02, 0.018],
    ],
    [
      [0.12, 0.44, 0.05],
      [0.08, 0.26, 0.02],
      [0.12, 0.05, 0.016],
    ],
    [
      [-0.24, 0.43, 0.075],
      [-0.21, 0.29, 0.034],
      [-0.275, 0.2, 0.021],
      [-0.25, 0.02, 0.018],
    ],
    [
      [-0.17, 0.41, 0.06],
      [-0.13, 0.27, 0.03],
      [-0.18, 0.18, 0.018],
      [-0.14, 0.05, 0.016],
    ],
    [
      [-0.31, 0.56, 0.03],
      [-0.36, 0.5, 0.012],
    ],
  ],
  0.05,
);
/** Lucky clouds: curling heads with trailing lines. */
export const CLOUDS = figure(
  [
    spiral(-0.14, 0.72, 0.17, 0.02, -2.6, 1.35, 0.034, 0.02),
    spiral(0.2, 0.5, 0.15, 0.02, 0.4, -1.3, 0.034, 0.02),
    spiral(-0.16, 0.3, 0.13, 0.02, -2.4, 1.25, 0.03, 0.018),
    [
      [-0.3, 0.6, 0.03],
      [-0.02, 0.55, 0.036],
      [0.12, 0.62, 0.03],
    ],
    [
      [-0.36, 0.44, 0.02],
      [0.06, 0.4, 0.036],
      [0.36, 0.34, 0.012],
    ],
    [
      [-0.28, 0.17, 0.026],
      [0.1, 0.2, 0.034],
      [0.4, 0.16, 0.01],
    ],
    [
      [0.0, 0.86, 0.02],
      [0.24, 0.82, 0.03],
      [0.38, 0.74, 0.01],
    ],
  ],
  0.03,
);

/** A panel facing +z, w x h, centred on x with its foot at y 0, carved with a figure (unit height) that stands out by `amp`. */
export function relief(
  k,
  w,
  h,
  fig,
  { amp = 0.004, nu = 30, nv = 36, size = 0.8, foot = 0.1, dip = 0, ground = 0.58, face = 1.2, ...o } = {},
) {
  const s = new Shell(),
    u = (x) => x / (h * size),
    v = (y) => (y - h * foot) / (h * size);
  const up = (x, y) => {
    const d = fig(u(x), v(y));
    return d < 0 ? Math.min(1, Math.pow(-d / 0.055, 0.55)) : 0;
  };
  // the border dips into the stone behind, so an inset panel never floats
  s.grid(nu, nv, (i, j) => {
    const x = (i / nu - 0.5) * w,
      y = (j / nv) * h,
      e = smoothstep(0, 0.1, Math.min(i / nu, 1 - i / nu, j / nv, 1 - j / nv));
    return [x, y, up(x, y) * amp * e - (i % nu && j % nv ? 0 : dip)];
  });
  // a carver's shadow: the ground around the figure is darker than its face
  return k.emit(s.raw(1.2), {
    ...o,
    shade: (x, y) => {
      const d = fig(u(x), v(y));
      return (o.shade?.(x, y) ?? 1) * (d < 0 ? lerp(0.95, face, Math.min(1, -d / 0.05)) : lerp(ground, 0.98, smoothstep(0.0, 0.11, d)));
    },
  });
}

// ---- colour ----------------------------------------------------------------------------------------------------------------
const rgb = (c) => {
  const h = typeof c === 'string' ? P[c] : c;
  return [(h >> 16) & 255, (h >> 8) & 255, h & 255];
};
/** Mix two colours in sRGB, rounded a little so that few different values occur. */
export function mix(a, b, t) {
  const A = rgb(a),
    B = rgb(b),
    q = (i) => Math.round((A[i] + (B[i] - A[i]) * clamp(t)) / 3) * 3;
  return (Math.min(255, q(0)) << 16) | (Math.min(255, q(1)) << 8) | Math.min(255, q(2));
}
/**
 * Old granite: warm and cool patches, dark run-off, pale lichen, and moss where water lingers. Give it to `tint`.
 * base colour, moss 0..1, y0..y1: from the damp foot to the dry top.
 */
export const granite =
  ({ base = 'stone', moss = 0.4, seed = 0, y0 = 0, y1 = 0.5, lichen = 0.5 } = {}) =>
  (x, y, z) => {
    const a = noise3(x * 6 + seed, y * 6 + 3, z * 6),
      b = noise3(x * 19 + 7, y * 7 + seed, z * 19),
      c = noise3(x * 34 + seed, y * 34, z * 34 + 5),
      damp = 1 - smoothstep(y0, y1, y);
    let q = mix(base, a > 0.5 ? 0xa39a89 : 0x74797c, Math.abs(a - 0.5) * 1.5);
    q = mix(q, 0x4c4b47, smoothstep(0.58, 0.82, b) * (0.35 + 0.3 * damp));
    q = mix(q, 0xb9bca6, smoothstep(0.68, 0.8, c) * lichen * 0.55);
    return mix(
      q,
      a > 0.45 ? 0x74803f : 0x55622f,
      0.8 *
        moss *
        smoothstep(0.7 - 0.26 * damp - 0.1 * moss, 0.9 - 0.24 * damp, noise3(x * 11 + seed * 2, y * 11, z * 11 + 9) * 0.72 + c * 0.28),
    );
  };

// ---- snow ------------------------------------------------------------------------------------------------------------------
/**
 * Snow lying on a surface. base(u, v) -> [x, y, z] over 0..1; deep(u, v) how thick, in world units; it may fall below zero, and bare stone shows there.
 * The rim swells and turns under like real snow. When nothing has settled every point sinks by just its own depth, so the quilt melts onto the stone.
 */
export function blanket(k, nu, nv, base, deep, { rim = 0.16, over = 0.004, wrap = false, open = '', crease = 1.3, mid = null, ...o } = {}) {
  const s = new Shell(),
    T = (u, v) => {
      let e = 1;
      const f = (d) => {
        const q = clamp(d / rim);
        e *= Math.sqrt(Math.max(0, 1 - (1 - q) * (1 - q)));
      };
      if (!wrap) {
        if (!open.includes('l')) f(u);
        if (!open.includes('r')) f(1 - u);
      }
      if (!open.includes('b')) f(v);
      if (!open.includes('t')) f(1 - v);
      return e;
    };
  const crowd = (t, a, b) => (a && b ? 0.5 - 0.5 * Math.cos(t * Math.PI) : a ? Math.pow(t, 1.7) : b ? 1 - Math.pow(1 - t, 1.7) : t); // rows gather at the rims
  const c = mid || base(0.5, 0.5),
    eu = [!wrap && !open.includes('l'), !wrap && !open.includes('r')],
    ev = [!open.includes('b'), !open.includes('t')];
  s.grid(
    nu,
    nv,
    (i, j) => {
      const u = crowd(i / nu, ...eu),
        v = crowd(j / nv, ...ev),
        q = base(u, v),
        e = T(u, v),
        d = deep(u, v);
      const dx = q[0] - c[0],
        dz = q[2] - c[2],
        l = Math.hypot(dx, dz) || 1,
        b = over * Math.sin(Math.min(1, e) * Math.PI); // the bulge just above the rim
      return [q[0] + (dx / l) * b, q[1] + d * e - 0.0035 * (1 - e) - 0.0015, q[2] + (dz / l) * b, d * e + 0.004];
    },
    { wrap },
  );
  return settle(k, s.raw(crease), o);
}
const _p = new Vector3(),
  _n = new Vector3();
/**
 * Where two bodies of snow meet at an angle or in two whites, the light draws a line. So the foot of a drift is lit as the land under it, and only what lies higher
 * has a face of its own. Call it when the drift is in the kit, in the frame it was made in. from: k.count before it; field { ground, blue } (snowField): the land
 * it runs out into; lies(x, z), 0..1: where it lies on that land at all.
 */
export function ashore(k, from, { ground, blue }, lies = () => 1) {
  const back = k.top.clone().invert(),
    E = 0.035;
  for (let i = from; i < k.count; i++) {
    const { x, y, z } = _p.fromArray(k.pos.a, i * 3).applyMatrix4(back),
      f = lies(x, z) * (1 - smoothstep(0, 0.03, y - ground(x, z)));
    _n.set(ground(x - E, z) - ground(x + E, z), 2 * E, ground(x, z - E) - ground(x, z + E)).transformDirection(k.top);
    _p.fromArray(k.nor.a, i * 4)
      .normalize()
      .lerp(_n, f)
      .normalize()
      .multiplyScalar(127)
      .round()
      .toArray(k.nor.a, i * 4);
    k.col.a[i * 4 + 3] = Math.round(255 * clamp(blue(x, z) * lerp(0.35, 1, f), 1 / 255)); // snow has no use for the alpha of its colour, so the blue travels there; 0 would say: not known
  }
}
/** Emit snow whose every point knows how far it may sink (raw.w, world units). Kit's `aux` is one number per primitive, so write it per vertex. field, lies: see `ashore`. */
export function settle(k, raw, { field = null, lies, ...o } = {}) {
  const from = k.count,
    S = k.top.elements,
    up = Math.hypot(S[4], S[5], S[6]);
  k.emit(raw, { kind: 'snow', color: 'snow', ...o });
  if (raw.w) for (let i = 0; i < raw.w.length; i++) k.mov.a[(from + i) * 4 + 3] = Math.round(255 * clamp((raw.w[i] * up) / 0.25));
  if (field) ashore(k, from, field, lies);
  return k;
}
/** Point u (0..1) of the way round a rectangle, counter-clockwise seen from above, from the front left corner. */
export const loop = (hx, hz, u) => {
  const t = (((u % 1) + 1) % 1) * 4,
    s = Math.floor(t),
    f = t - s;
  return s === 0 ? [lerp(-hx, hx, f), hz] : s === 1 ? [hx, lerp(hz, -hz, f)] : s === 2 ? [lerp(hx, -hx, f), -hz] : [-hx, lerp(-hz, hz, f)];
};
/** Snow on the ledge of a square step: outer half size, inner half size, height, depth. */
export function ledge(k, [ox, oz], [ix, iz], y, deep, { seed = 0, per = 7, turn = 0, ...o } = {}) {
  const n = [1, 3, per][k.d] * 4,
    c = Math.cos(turn),
    s = Math.sin(turn);
  return blanket(
    k,
    n,
    [1, 3, 6][k.d],
    (u, v) => {
      const a = loop(ox, oz, u),
        b = loop(ix, iz, u),
        q = 0.985 - 0.05 * noise3(a[0] * 14 + seed, 1, a[1] * 14);
      return [lerp(a[0] * q, b[0] * c + b[1] * s, v), y, lerp(a[1] * q, b[1] * c - b[0] * s, v)];
    },
    (u, v) => {
      const a = loop(ox, oz, u);
      return deep * (0.55 + 0.9 * noise3(a[0] * 8 + seed, v, a[1] * 8 + seed)) * (0.75 + 0.45 * v);
    },
    { wrap: true, open: 't', rim: 0.42, over: 0.007, mid: [0, 0, 0], ...o },
  );
}
/** A cushion of snow or moss: a flattened, lumpy dome with its foot below y 0. */
export function cushion(k, rx, ry, rz, { nu = 14, nv = 5, lump = 0.12, seed = 0, ...o } = {}) {
  const s = new Shell(),
    a = k.d === 2 ? 1 : k.d === 1 ? 0.6 : 0.4;
  nu = Math.max(5, Math.round(nu * a));
  nv = Math.max(2, Math.round(nv * a));
  const snow = !o.kind || o.kind === 'snow';
  s.grid(
    nu,
    nv,
    (i, j) => {
      const t = (i / nu) * TAU,
        e = (j / nv) * Math.PI * 0.5,
        w = 1 + lump * 2 * (noise3(Math.cos(t) * 1.4 + seed, e * 1.3, Math.sin(t) * 1.4 + seed) - 0.5),
        c = Math.cos(e) * w,
        y = Math.sin(e) * ry * w - (j ? 0 : ry * 0.35),
        q = [Math.sin(t) * rx * c, y, Math.cos(t) * rz * c];
      if (snow) q.push(Math.max(0, y) + 0.003);
      return q;
    },
    { wrap: true },
  );
  return snow ? settle(k, s.raw(1.5), o) : k.emit(s.raw(1.5), o);
}
