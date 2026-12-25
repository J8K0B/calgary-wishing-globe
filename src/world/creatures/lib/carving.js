// Sculpting for the stone beasts and the Jizo: fast clay, baked cavity shading and a painter's dry brush, snail curls, locks of hair, caught snow.
import { Matrix4, Matrix3, Vector3, Euler } from 'three';
import { Clay } from '../../../core/clay.js';
import { P } from '../../../core/palette.js';
import { clamp, noise3, smoothstep, lerp, TAU } from '../../../core/random.js';
import { Shell, mix, settle } from './carve.js';

/**
 * Clay for figures of a hundred volumes and more. The surface is the same; volumes are sorted into a coarse grid so that a point asks only
 * its neighbours, and the arithmetic avoids Math.hypot. About ten times faster, which matters because this runs on the main thread.
 */
export class Carving extends Clay {
  add(prim, o) {
    super.add(prim, o);
    this.cells = null;
    const p = this.list[this.list.length - 1];
    [p.x, p.y, p.z, p.R] = p.c;
    p.plain = !o?.color;
    return this;
  }
  ball(at, r, o = {}) {
    super.ball(at, r, o);
    const p = this.list[this.list.length - 1],
      [cx, cy, cz] = at,
      s = o.scale || [1, 1, 1],
      ix = 1 / (r * s[0]),
      iy = 1 / (r * s[1]),
      iz = 1 / (r * s[2]),
      m = r * Math.min(...s);
    const e = o.rot ? new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...o.rot))).transpose().elements : null;
    if (s[0] === s[1] && s[1] === s[2]) {
      const R = r * s[0];
      p.d = (x, y, z) => {
        x -= cx;
        y -= cy;
        z -= cz;
        return Math.sqrt(x * x + y * y + z * z) - R;
      };
    } else
      p.d = (x, y, z) => {
        x -= cx;
        y -= cy;
        z -= cz;
        if (e) {
          const a = e[0] * x + e[3] * y + e[6] * z,
            b = e[1] * x + e[4] * y + e[7] * z;
          z = e[2] * x + e[5] * y + e[8] * z;
          x = a;
          y = b;
        }
        x *= ix;
        y *= iy;
        z *= iz;
        const k0 = Math.sqrt(x * x + y * y + z * z);
        if (k0 < 1e-5) return -m;
        x *= ix;
        y *= iy;
        z *= iz;
        return (k0 * (k0 - 1)) / Math.sqrt(x * x + y * y + z * z);
      };
    return this;
  }
  limb(pts, o = {}) {
    const from = this.list.length;
    super.limb(pts, o);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay, az, ra] = pts[i],
        [ex, ey, ez, rb] = pts[i + 1],
        bx = ex - ax,
        by = ey - ay,
        bz = ez - az,
        inv = 1 / Math.max(1e-12, bx * bx + by * by + bz * bz),
        dr = rb - ra;
      this.list[from + i].d = (x, y, z) => {
        x -= ax;
        y -= ay;
        z -= az;
        let u = (x * bx + y * by + z * bz) * inv;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        x -= bx * u;
        y -= by * u;
        z -= bz * u;
        return Math.sqrt(x * x + y * y + z * z) - ra - dr * u;
      };
    }
    return this;
  }
  // a coarse mesh looks further around each point
  mesh(cell) {
    this.far = Math.max(0.034, cell * 3.7);
    this.cells = null;
    return super.mesh(cell);
  }
  near(x, y, z) {
    const s = 0.018,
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
      l.plain = true;
      for (const p of this.list) {
        const a = cx - p.x,
          b = cy - p.y,
          c = cz - p.z,
          m = reach + p.k + p.R;
        if (a * a + b * b + c * c < m * m) {
          l.push(p);
          if (!p.plain) l.plain = false;
        }
      }
      this.cells.set(id, l);
    }
    this.lastId = id;
    this.last = l;
    return l;
  }
  dist(x, y, z) {
    const l = this.near(x, y, z),
      n = l.length;
    if (!n) return 1;
    let d = 1e9;
    for (let i = 0; i < n; i++) {
      const p = l[i],
        dx = x - p.x,
        dy = y - p.y,
        dz = z - p.z,
        k = p.k,
        lim = (p.cut ? -d : d) + k + p.R;
      if (d < 1e8 && (lim < 0 || dx * dx + dy * dy + dz * dz > lim * lim)) continue;
      const e = p.d(x, y, z);
      if (p.cut) {
        const g = k - Math.abs(d + e),
          h = g > 0 ? g / k : 0;
        d = Math.max(d, -e) + h * h * k * 0.25;
      } else {
        const g = k - Math.abs(d - e),
          h = g > 0 ? g / k : 0;
        d = Math.min(d, e) - h * h * k * 0.25;
      }
    }
    return this.waves && d < 0.1 && d > -0.1 ? d - this.waves(x, y, z) : d;
  }
  attrs(x, y, z, out) {
    // no bones and no grain here, and a colour only where someone asked for one
    const l = this.near(x, y, z);
    out.grain = [y, x + z];
    out.bones = null;
    if (l.plain || !l.length) {
      out.color = P[this.def.color] ?? 0;
      return out;
    }
    const all = this.list;
    this.list = l;
    super.attrs(x, y, z, out);
    this.list = all;
    out.grain = [y, x + z];
    out.bones = null;
    return out;
  }
  /** Look back from outside along dir: the surface point met first, { p, n }, or null. The search starts at from + dir * far. */
  find(from, dir, far = 0.3) {
    const u = new Vector3(...dir).normalize(),
      p = new Vector3(...from).addScaledVector(u, far);
    let run = 0;
    while (run < far * 1.6) {
      const d = this.dist(p.x, p.y, p.z);
      if (d < 0.0004) return run ? { p, n: this.normal(p) } : null; // null too when it starts inside
      const st = Math.min(Math.max(d * 0.8, 0.0008), 0.026);
      p.addScaledVector(u, -st);
      run += st;
    }
    return null;
  }
  normal(p, h = 0.004) {
    return new Vector3(
      this.dist(p.x + h, p.y, p.z) - this.dist(p.x - h, p.y, p.z),
      this.dist(p.x, p.y + h, p.z) - this.dist(p.x, p.y - h, p.z),
      this.dist(p.x, p.y, p.z + h) - this.dist(p.x, p.y, p.z - h),
    ).normalize();
  }
}

let meshes = new Map(); // carving -> cell -> finished mesh, so twins are only meshed once
/** Forget the meshes once every detail level exists. */
export const tidy = () => {
  meshes = new Map();
};
/**
 * Mesh a carving into a kit and paint it as a miniature painter would: a dark wash in the hollows, a dry brush over the edges.
 *   cells: facet size at detail 0, 1, 2     tint(x, y, z, open, ny, colour) -> colour before the wash     wash, brush: 0..1     floor: ground that darkens the foot
 */
export function sculpt(k, c, { cells, tint = null, wash = 1, brush = 0.5, floor = -9, bare = [], ...o } = {}) {
  const cell = cells[k.d],
    own = meshes.get(c) || meshes.set(c, new Map()).get(c);
  if (!own.has(cell)) {
    const { raw, colors } = c.mesh(cell),
      n = raw.p.length / 3,
      open = new Float32Array(n),
      edge = new Float32Array(n),
      h = [0.006, 0.014, 0.03],
      w = [0.42, 0.34, 0.24];
    for (let i = 0; i < n; i++) {
      const x = raw.p[i * 3],
        y = raw.p[i * 3 + 1],
        z = raw.p[i * 3 + 2],
        nx = raw.n[i * 3],
        ny = raw.n[i * 3 + 1],
        nz = raw.n[i * 3 + 2];
      let occ = 0;
      for (let j = 0; j < 3; j++) {
        const d = Math.min(c.dist(x + nx * h[j], y + ny * h[j], z + nz * h[j]), y + ny * h[j] - floor);
        occ += (Math.max(0, h[j] - d) / h[j]) * w[j];
      }
      open[i] = clamp(1 - occ * 1.15);
      edge[i] = clamp((c.dist(x - nx * 0.006, y - ny * 0.006, z - nz * 0.006) + 0.006) / 0.006 - 0.1);
    }
    own.set(cell, { raw, colors, open, edge });
  }
  const { raw, colors, open, edge } = own.get(cell),
    from = k.count;
  let i = 0;
  k.emit(raw, {
    kind: 'plaster',
    ...o,
    tint: (x, y, z) => {
      const v = open[i];
      let q = tint ? tint(x, y, z, v, raw.n[i * 3 + 1], colors[i]) : colors[i];
      q = mix(q, 0xd8d3c6, brush * clamp(edge[i] * 1.3) * v);
      i++;
      return mix(0x14130f, q, 1 - wash * (1 - v) * 0.82);
    },
  });
  for (let j = 0; j < open.length; j++) k.mat.a[(from + j) * 4 + 3] *= bare.includes(colors[j]) ? 0 : smoothstep(0.45, 0.8, open[j]); // snow does not reach the hollows
  return k;
}

/**
 * Old carved stone, rain-washed above, dark and mossy in the hollows and near the ground: (x, y, z, open, ny) -> colour.
 * The noise is read along slanted axes, so that its lattice never shows as squares.
 */
export function weathered({
  base = 0x989284,
  warm = 0xaea28d,
  cool = 0x7d7f7d,
  stain = 0x57554f,
  lichen = 0xc4c4b0,
  moss = 0.6,
  green = [0x7a8444, 0x5c6735],
  seed = 0,
  damp = 0.16,
} = {}) {
  return (x, y, z, open = 1, ny = 0) => {
    const X = x * 0.8 + z * 0.6 + y * 0.2,
      Z = z * 0.77 - x * 0.62 + y * 0.31,
      Y = y * 0.93 - x * 0.24 - z * 0.27;
    const a = noise3(X * 9 + seed, Y * 9, Z * 9) * 0.7 + noise3(X * 21, Y * 21 + seed, Z * 21) * 0.3,
      b = noise3(X * 24, Y * 11 + seed, Z * 24) * 0.7 + noise3(X * 55, Y * 40 + seed, Z * 55) * 0.3,
      c = noise3(X * 43 + seed, Y * 43, Z * 43) * 0.55 + noise3(X * 97 + seed, Y * 97, Z * 97) * 0.45;
    let q = mix(base, a > 0.5 ? warm : cool, Math.abs(a - 0.5) * 2.2);
    q = mix(q, stain, smoothstep(0.5, 0.74, b) * 0.5);
    q = mix(q, lichen, smoothstep(0.64, 0.76, c) * 0.4);
    return mix(
      q,
      green[a > 0.5 ? 0 : 1],
      moss *
        smoothstep(
          0.66,
          0.92,
          (noise3(X * 13 + 4, Y * 13 + seed, Z * 13) * 0.7 + c * 0.3) * 0.7 +
            (1 - open) * 0.26 +
            Math.max(0, ny) * 0.12 +
            0.24 * (1 - smoothstep(0, damp, y)),
        ),
    );
  };
}

/**
 * Snow come to rest on a carving, `at` its middle, half sizes `r`. Flakes fall straight down. The patch ends where the stone gets steeper than
 * `need`, drops away, or r is reached; that outline is smoothed and its rim rounded, so the patch has the thick soft edge of real snow on stone.
 */
export function drift(k, c, { at, r, h = 0.01, seed = 0, turn = 0, need = 0.52, nu = 36, nv = 8, ...o }) {
  const d = k.d;
  if (!d) return k;
  nu = d === 2 ? nu : Math.round(nu * 0.4);
  nv = d === 2 ? nv : 3;
  const [cx, cy, cz] = at,
    cs = Math.cos(turn),
    sn = Math.sin(turn),
    drop = (x, z) => c.find([x, cy - r[1], z], [0, 1, 0], 2 * r[1]),
    mid = drop(cx, cz);
  if (!mid) return k;
  let ends = [];
  const way = [],
    m = 14;
  for (let i = 0; i < nu; i++) {
    const a = (i / nu) * TAU,
      lx = Math.sin(a) * r[0],
      lz = Math.cos(a) * r[2],
      x = lx * cs + lz * sn,
      z = lz * cs - lx * sn,
      l = Math.hypot(x, z),
      w = 0.86 + 0.28 * noise3(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, seed);
    let last = mid,
      q = 0,
      bad = 0;
    for (let j = 1; j <= m && bad < 2; j++) {
      const t = (j / m) * w,
        f = drop(cx + x * t, cz + z * t);
      if (!f || f.n.y < need || Math.abs(f.p.y - last.p.y) > (l / m) * 2 * (bad + 1) + 0.0015) bad++;
      else {
        bad = 0;
        last = f;
        q = t;
      }
    }
    way.push([x, z, l]);
    ends.push(q);
  }
  for (let n = d === 2 ? 5 : 1; n; n--)
    ends = ends.map((q, i) => Math.min(q * 1.2 + 0.06, 0.5 * q + 0.25 * (ends[(i + 1) % nu] + ends[(i + nu - 1) % nu])));
  if (Math.max(...ends) < 0.25) return k;
  const share = (j) => 1 - Math.pow(j / nv, 1.7),
    Y = []; // rows gather at the rim
  for (let j = nv; j >= 0; j--)
    Y[j] = way.map(([x, z, l], i) => {
      const t = ends[i] * share(j),
        inner = j === nv ? mid.p.y : Y[j + 1][i],
        f = drop(cx + x * t, cz + z * t),
        fall = j === nv ? 0 : ends[i] * (share(j) - share(j + 1)) * l * 1.6 + 0.0008;
      return f ? clamp(f.p.y, inner - fall, inner + fall) : inner;
    });
  for (let n = 0; n < 2; n++)
    for (let j = 1; j < nv; j++)
      Y[j] = Y[j].map((y, i) => Math.max(y, 0.25 * (Y[j - 1][i] + Y[j + 1][i] + Y[j][(i + 1) % nu] + Y[j][(i + nu - 1) % nu]))); // small hollows fill up
  const s = new Shell();
  s.grid(
    nu,
    nv,
    (i0, j) => {
      const i = i0 % nu,
        [x, z, l] = way[i],
        u = share(j),
        t = ends[i] * u,
        wide = ends[i] * l,
        q = clamp((wide * (1 - u)) / Math.max(1e-4, Math.min(h * 1.25, wide * 0.75))),
        e = Math.sqrt(q * (2 - q)),
        X = cx + x * t,
        Z = cz + z * t;
      const thick = h * (0.72 + 0.56 * noise3(X * 26 + seed, 3, Z * 26)) * Math.min(1, 0.35 + wide / (h * 2.4)) * e * (1 - 0.22 * u * u),
        out = (h * 0.2 * Math.sin(e * Math.PI)) / (l || 1);
      return [X + x * out, Y[j][i] + thick - 0.0016 * (1 - e), Z + z * out, thick + 0.003];
    },
    { wrap: true },
  );
  return settle(k, s.raw(1.5), o);
}

/** A fine line over a carving (eyelid, lip, fold), given as directions seen from the point `from`. lift < 0 presses it into the stone. */
export function trace(k, c, from, dirs, r, { lift = 0, steps = 10, far = 0.2, seg = 6, ...o } = {}) {
  const pts = [],
    n = Math.max(2, k.seg(steps, 3));
  for (let i = 0; i <= n; i++) {
    const f = c.find(from, along(dirs, i / n), far);
    if (f) pts.push([f.p.x + f.n.x * lift, f.p.y + f.n.y * lift, f.p.z + f.n.z * lift]);
  }
  return pts.length > 2
    ? k.tube(pts, typeof r === 'function' ? r : (t) => r * (0.25 + 0.75 * Math.sin(Math.PI * clamp(0.04 + 0.92 * t))), {
        kind: 'plaster',
        seg,
        steps: n,
        ...o,
      })
    : k;
}

/** Run fn without woven grain: on cloth this small the threads would only flicker. */
export function plain(k, fn) {
  const { emit } = k;
  k.emit = (raw, o) => {
    raw.g?.fill(0);
    return emit.call(k, raw, o);
  };
  try {
    return fn();
  } finally {
    delete k.emit;
  }
}

/** Cloth laid round a carving: angle a0..a1 about the upright axis through (0, z), from y0 down to y1(u). It hangs free where the stone recedes, and
 *  lies over what stands out between two of its threads (praying fingers, say), because every thread also feels half way to its neighbours. What
 *  juts out by more than `over` from one row to the next, a raised hand for example, is held in front of the cloth and does not lift it. */
export function drape(k, c, { a0, a1, y0, y1, z = 0, lift = 0.004, nu = 28, nv = 12, fold = 0.003, folds = 5, seed = 0, over = 9, ...o }) {
  nu = k.seg(nu, 6);
  nv = k.seg(nv, 4);
  const R = [],
    top = typeof y0 === 'function' ? y0 : () => y0;
  for (let i = 0; i <= nu; i++) {
    const u = i / nu,
      a = lerp(a0, a1, u);
    let out = 0;
    R[i] = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv,
        y = lerp(top(u), y1(u), v);
      out *= 0.992;
      const far = j ? out + over : 9;
      for (const e of [-0.5, 0, 0.5]) {
        const b = a + (e * (a1 - a0)) / nu,
          f = c.find([0, y, z], [Math.sin(b), 0, Math.cos(b)], 0.16),
          q = f ? Math.hypot(f.p.x, f.p.z - z) : 0;
        if (q < far) out = Math.max(out, q);
      }
      R[i][j] = [a, y, out + lift + fold * v * Math.sin(u * folds * TAU + seed + noise3(u * 4, v, seed) * 4)];
    }
  }
  const at = (i, j, m) => R[Math.min(nu, i)][Math.min(nv, j)][m];
  return plain(k, () =>
    k.sheet(
      (u, v) => {
        const x = u * nu,
          y = (1 - v) * nv,
          i = Math.min(nu - 1, Math.floor(x)),
          j = Math.min(nv - 1, Math.floor(y)),
          f = x - i,
          g = y - j,
          q = (m) => lerp(lerp(at(i, j, m), at(i + 1, j, m), f), lerp(at(i, j + 1, m), at(i + 1, j + 1, m), f), g),
          a = q(0),
          r = q(2);
        return [Math.sin(a) * r, q(1), z + Math.cos(a) * r];
      },
      nu,
      nv,
      { exact: true, thick: 0.0022, kind: 'cloth', color: 'signal', ...o },
    ),
  );
}

/** A ribbon tied in a bow, knot at the origin, facing +z. */
export const bow = (k, s, o) => plain(k, () => tie(k, s, o));
function tie(k, s, { color = 'signal', droop = 0.35, ...o } = {}) {
  const cloth = { kind: 'cloth', color, ...o },
    dark = (x, y, z) => 0.62 + 0.4 * clamp((Math.hypot(x, y) / s) * 0.8 + z / s);
  k.mirror((m) => {
    k.sheet(
      (u, v) => {
        const a = v * TAU,
          q = (1 - Math.cos(a)) / 2,
          w = (0.24 + 0.3 * q) * s;
        return [s * (0.06 + 0.98 * q), s * (0.36 * Math.sin(a) * (0.5 + 0.6 * q) - droop * 0.4 * q * q), (u - 0.5) * w + s * 0.1 * q];
      },
      3,
      20,
      { ...cloth, thick: s * 0.075, shade: dark },
    );
    k.sheet(
      (u, v) => [
        s * (0.05 + 0.34 * v + (u - 0.5) * (0.2 + 0.24 * v)),
        s * (-0.08 - (0.95 + 0.12 * m) * v + 0.1 * v * v),
        s * (0.03 + 0.1 * Math.sin(v * 4 + m)),
      ],
      3,
      9,
      { ...cloth, thick: s * 0.07, shade: (x, y) => 0.75 - (y / s) * 0.25 },
    );
  });
  k.ball(s * 0.17, { ...cloth, scale: [1, 1.05, 0.95], at: [0, 0, s * 0.06], sub: 2 });
}

const _x = new Vector3(),
  _y = new Vector3(),
  _z = new Vector3(),
  _m = new Matrix4();
/** A frame standing on a surface: +z along the normal n, +y as near to `up` as it can be. */
export function stand(p, n, up = [0, 1, 0], roll = 0) {
  _z.copy(n).normalize();
  _y.set(...up);
  _y.addScaledVector(_z, -_y.dot(_z));
  if (_y.lengthSq() < 1e-6) _y.set(0, 0, 1).addScaledVector(_z, -_z.z);
  _y.normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  if (roll) _m.multiply(new Matrix4().makeRotationZ(roll));
  return _m.setPosition(p.x, p.y, p.z).clone();
}

/** Four toes with deep clefts between them. */
export function paw(c, x, y, z, r, s) {
  c.ball([x, y + r * 0.62, z], r, { scale: [1.06, 0.74, 1.2], blend: 0.012 });
  for (let i = 0; i < 4; i++) {
    const t = (i - 1.5) / 1.5;
    c.ball([x + t * r * 0.72 + s * 0.001, y + r * 0.44, z + r * (1.02 - 0.16 * t * t)], r * 0.4, {
      scale: [0.82, 1.06, 1.25],
      blend: 0.0035,
    });
  }
}

/** A snail curl (makige), the mark of a lion's mane: a rounded ridge that winds up to a boss. +z is out of the stone. r: radius, dir: which way it winds. */
export function curl(k, r, { dir = 1, turns = 1.7, high = 0.62, shade = 1, bow = 6, ...o } = {}) {
  const s = new Shell(),
    d = k.d;
  if (!d) return k; // bow: how strongly the stone under it curves away
  const bend = (raw) => {
    for (let i = 0; i < raw.p.length; i += 3) raw.p[i + 2] -= bow * (raw.p[i] ** 2 + raw.p[i + 1] ** 2);
    return raw;
  };
  if (d === 1) {
    // a dome with shadow round it
    s.grid(
      6,
      1,
      (i, j) => {
        const a = (i / 6) * TAU,
          q = [1.05, 0.62][j];
        return [Math.cos(a) * r * q, Math.sin(a) * r * q, [-0.25, 0.42][j] * r];
      },
      { wrap: true },
    );
    const t = s.add(0, 0, 0.66 * r);
    for (let i = 0; i < 6; i++) s.tri(t, 6 + i, 6 + ((i + 1) % 6));
    return k.emit(bend(s.raw(1.5)), { ...o, shade: (x, y) => shade * lerp(1.12, 0.4, Math.pow(Math.hypot(x, y) / r, 1.6)) });
  }
  const per = 9.5,
    n = Math.round(per * turns),
    sec = [
      [1.0, -0.9],
      [0.72, 0.4],
      [-0.2, 0.7],
      [-0.98, -0.1],
    ];
  s.grid(
    sec.length - 1,
    n,
    (i, j) => {
      const t = j / n,
        a = dir * t * turns * TAU,
        R = r * (1 - 0.86 * Math.pow(t, 0.86)),
        w = r * 0.29 * (1 - 0.32 * t),
        up = high * r * (0.28 + 0.62 * Math.pow(t, 0.9)),
        [u, v] = sec[i];
      const q = Math.max(0, R - w * 0.72 + u * w);
      return [Math.cos(a) * q, Math.sin(a) * q, up + v * w - (i === 0 ? r * 0.12 : 0)];
    },
    { flip: dir > 0 },
  );
  // a skirt under the first turn joins it to the stone; the boss closes the middle
  s.grid(
    9,
    1,
    (i, j) => {
      const a = (i / 9) * TAU;
      return [Math.cos(a) * r * (j ? 0.8 : 1.02), Math.sin(a) * r * (j ? 0.8 : 1.02), j ? high * r * 0.32 : -0.22 * r];
    },
    { wrap: true },
  );
  s.grid(
    6,
    2,
    (i, j) => {
      const a = (i / 6) * TAU,
        q = [0.3, 0.2, 0][j];
      return [Math.cos(a) * r * q, Math.sin(a) * r * q, r * high * [0.75, 1.12, 1.28][j]];
    },
    { wrap: true },
  );
  return k.emit(bend(s.raw(1.0)), {
    ...o,
    shade: (x, y, z) => {
      const q = Math.hypot(x, y) / r;
      return shade * lerp(0.42, 1.16, smoothstep(0.05, 0.75, (z + bow * (x * x + y * y)) / (high * r) + (1 - q) * 0.2));
    },
  });
}

const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** A smooth way through points of any dimension, t 0..1. */
export const along = (pts, t) => {
  const f = clamp(t) * (pts.length - 1),
    i = Math.min(pts.length - 2, Math.floor(f)),
    at = (j) => pts[Math.max(0, Math.min(pts.length - 1, j))];
  return pts[i].map((_, m) => cat(at(i - 1)[m], at(i)[m], at(i + 1)[m], at(i + 2)[m], f - i));
};
/**
 * A pointed, ridged lock of carved hair or flame, crisp where clay would be soft. pts: [x, y, z, half width, half thickness] from the root
 * (buried in the stone) to the tip; out: which way its face looks. tint(x, y, z) as for any primitive.
 */
export function plume(k, pts, out, { steps = 13, ridges = 3, tint, ...o } = {}) {
  const s = new Shell(),
    d = k.d,
    n = d === 2 ? steps : 5,
    face =
      d < 2
        ? [
            [-1, 0],
            [-0.4, 0.8],
            [0.4, 0.8],
            [1, 0],
            [0, -0.8],
          ]
        : ridges === 3
          ? [
              [-1, 0],
              [-0.68, 0.78],
              [-0.36, 0.5],
              [0, 1],
              [0.36, 0.5],
              [0.68, 0.78],
              [1, 0],
              [0.6, -0.72],
              [0.3, -0.5],
              [0, -0.9],
              [-0.3, -0.5],
              [-0.6, -0.72],
            ]
          : [
              [-1, 0],
              [-0.5, 0.92],
              [0, 0.45],
              [0.5, 0.92],
              [1, 0],
              [0.5, -0.8],
              [0, -0.45],
              [-0.5, -0.8],
            ];
  const O = new Vector3(...out),
    T = new Vector3(),
    N = new Vector3(),
    S = new Vector3();
  s.grid(
    face.length,
    n,
    (i, j) => {
      const t = j / n,
        a = along(pts, t),
        b = along(pts, Math.min(1, t + 0.03)),
        c = along(pts, Math.max(0, t - 0.03)),
        [u, v] = face[i % face.length];
      T.set(b[0] - c[0], b[1] - c[1], b[2] - c[2]).normalize();
      N.copy(O).addScaledVector(T, -O.dot(T)).normalize();
      S.crossVectors(T, N);
      const w = Math.max(0, a[3]),
        h = Math.max(0, a[4]);
      return [
        a[0] + S.x * u * w + N.x * v * h,
        a[1] + S.y * u * w + N.y * v * h,
        a[2] + S.z * u * w + N.z * v * h,
        clamp(0.34 + 0.72 * Math.abs(v) + 0.3 * Math.max(0, t - 0.6) - 0.35 * (1 - smoothstep(0, 0.22, t))),
      ];
    },
    { wrap: true },
  );
  const raw = s.raw(0.8);
  let i = 0;
  return k.emit(raw, { kind: 'plaster', ...o, tint: (x, y, z) => mix(0x1a1915, tint ? tint(x, y, z) : 'stone', 0.25 + 0.8 * raw.w[i++]) });
}

/** One pointed lock of hair as a bundle of strands pressed together. pts: [x, y, z, r]...; side: a unit-ish vector across the lock. */
export function lock(c, pts, side, { strands = 3, blend = 0.006, ...o } = {}) {
  for (let s = 0; s < strands; s++) {
    const f = strands > 1 ? (s / (strands - 1)) * 2 - 1 : 0;
    c.limb(
      pts.map(([x, y, z, r], i) => {
        const w = r * 0.62 * f,
          e = i === pts.length - 1 ? 0.15 : 1;
        return [x + side[0] * w * e, y + side[1] * w * e, z + side[2] * w * e, r * (strands > 1 ? 0.6 - 0.06 * Math.abs(f) : 1)];
      }),
      { blend, ...o },
    );
  }
  return c;
}

/**
 * Snow caught on a carving: it lies where the stone faces up and slips off where it is steep. (cx, cz) middle, rx, rz half size, top: where to
 * start looking down from; deep in world units; lift: extra height under it (curls that are not part of the clay).
 */
export function snowCap(
  k,
  c,
  { cx = 0, cz = 0, rx, rz, deep = 0.015, lift = 0, top = 0.6, seed = 0, turn = 0, need = 0.3, nu = 26, nv = 9 } = {},
) {
  const s = new Shell(),
    d = k.d;
  nu = [7, 12, nu][d];
  nv = [2, 3, nv][d];
  const cs = Math.cos(turn),
    sn = Math.sin(turn),
    pts = [];
  const hit = (x, z) => c.find([x, top - 0.3, z], [0, 1, 0], 0.3);
  const middle = hit(cx, cz);
  if (!middle) return k;
  for (let i = 0; i < nu; i++) {
    // from the middle outward, so that a point beyond the edge of the stone can stay with its neighbour
    const a = (i / nu) * TAU,
      w = 0.86 + 0.3 * noise3(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3, seed);
    let last = middle;
    for (let j = nv; j >= 0; j--) {
      const q = 1 - Math.pow(j / nv, 1.35),
        lx = Math.sin(a) * rx * q * w,
        lz = Math.cos(a) * rz * q * w,
        x = cx + lx * cs + lz * sn,
        z = cz - lx * sn + lz * cs,
        f = hit(x, z),
        ok = f && Math.abs(last.p.y - f.p.y) < 0.022 && f.p.y < middle.p.y + 0.009;
      if (ok) last = f;
      const e = Math.sqrt(Math.max(0, 1 - q * q)),
        t = ok ? (deep * (0.8 + 0.5 * noise3(x * 30 + seed, 2, z * 30)) + lift) * e * smoothstep(need - 0.2, need + 0.3, f.n.y) : 0,
        g = 0.0045 * (1 - smoothstep(0, 0.004, t)); // where there is none, duck under the stone
      (pts[j] ??= [])[i] = [last.p.x - last.n.x * g, last.p.y - last.n.y * g + t - 0.001, last.p.z - last.n.z * g, t + 0.004];
    }
  }
  s.grid(nu, nv, (i, j) => pts[j][i % nu], { wrap: true });
  return settle(k, s.raw(1.4));
}
