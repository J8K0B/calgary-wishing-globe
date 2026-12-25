import { Quaternion, Euler, Vector3 } from 'three';
import { P } from './palette.js';
import { clamp } from './random.js';

// Clay: model organic forms by pressing simple volumes together. Animals, statues, roots, drifts of snow.
//
//   const c = new Clay({ blend: .03, color: 'coyote' });
//   c.ball([0, .2, 0], .1, { scale: [.8, 1, 1.4] });                       // ellipsoid; o.rot [x,y,z]
//   c.limb([[.05, .2, .1, .03], [.05, .1, .12, .018], [.05, .02, .11, .015]]);  // [x, y, z, radius] ...: a tapering, bending limb
//   c.both((s) => c.limb([[s * .03, .3, .15, .02], [s * .05, .38, .14, .006]], { color: 'ink', bone: s > 0 ? B.earL : B.earR }));
//   c.box([0, .1, 0], [.2, .1, .3], { round: .02 });
//   c.ball([0, .3, .2], .03, { cut: true, blend: .01, color: 'wine' });    // carve it away; the cut shows this colour
//   c.shape((x, y, z) => signed distance, { bounds: [cx, cy, cz, r] });    // anything else
//   c.ripple((x, y, z) => height)                                          // displace the finished surface outward (keep it below the cell size / slope 1)
//   k.clay(c, { kind: 'fur', cell: .012 });                                // mesh it into a Kit. cell: size of a facet at detail 2
//
// Per volume: blend (how softly it melts into what is already there, world units), color, bone (skinned kits), hard: true for a crisp
// colour edge, cut: true to subtract. Volumes are applied in order. Skin weights and colours follow the blend, so joints bend smoothly.
// Cost: a creature of 40 volumes at cell .012 takes 30 to 80 ms. Triangles are about 2 * area / cell squared.
const _v = new Vector3(),
  _q = new Quaternion(),
  _e = new Euler();
const rgb = (c) => {
  const h = c?.isColor ? c.getHex() : typeof c === 'string' ? P[c] : c;
  if (h == null) {
    console.warn(`[clay] unknown colour "${c}"`);
    return [255, 0, 255];
  }
  return [(h >> 16) & 255, (h >> 8) & 255, h & 255];
};

export class Clay {
  constructor({ blend = 0.02, color = 'canvas', bone = 0 } = {}) {
    this.def = { blend, color, bone };
    this.list = [];
    this.waves = null;
  }
  add(prim, o) {
    const m = { ...this.def, ...o };
    prim.k = Math.max(1e-5, m.blend);
    prim.rgb = rgb(m.color);
    prim.bone = m.bone ?? 0;
    prim.cut = !!m.cut;
    prim.hard = !!m.hard;
    prim.soft = m.skinBlend ?? Math.max(prim.k, 0.035);
    this.list.push(prim);
    return this;
  }
  /** Ellipsoid at `at` with radius r and o.scale. */
  ball(at, r, o = {}) {
    const s = o.scale || [1, 1, 1],
      rx = r * s[0],
      ry = r * s[1],
      rz = r * s[2];
    const inv = o.rot
      ? _q
          .setFromEuler(_e.set(...o.rot))
          .clone()
          .invert()
      : null;
    const [cx, cy, cz] = at,
      m = Math.min(rx, ry, rz),
      R = Math.max(rx, ry, rz),
      round = Math.abs(R - m) < 1e-6;
    const local = (x, y, z) => {
      _v.set(x - cx, y - cy, z - cz);
      return inv ? _v.applyQuaternion(inv) : _v;
    };
    return this.add(
      {
        c: [cx, cy, cz, R],
        d: round
          ? (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r
          : (x, y, z) => {
              const p = local(x, y, z),
                a = p.x / rx,
                b = p.y / ry,
                c = p.z / rz,
                k0 = Math.hypot(a, b, c);
              if (k0 < 1e-6) return -m;
              const k1 = Math.hypot(a / rx, b / ry, c / rz);
              return (k0 * (k0 - 1)) / k1;
            },
        g: (x, y, z) => {
          const p = local(x, y, z);
          return [p.z, Math.atan2(p.x, p.y) * (rx + ry) * 0.5];
        },
      },
      o,
    );
  }
  /** A chain of round cones through [x, y, z, r] points. */
  limb(pts, o = {}) {
    let run = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i],
        b = pts[i + 1],
        bx = b[0] - a[0],
        by = b[1] - a[1],
        bz = b[2] - a[2],
        l2 = bx * bx + by * by + bz * bz,
        l = Math.sqrt(l2),
        start = run;
      // a frame for grain around the limb
      const t = new Vector3(bx, by, bz).normalize(),
        n = Math.abs(t.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
      n.addScaledVector(t, -n.dot(t)).normalize();
      const w = new Vector3().crossVectors(t, n);
      const bone = Array.isArray(o.bones) ? o.bones[i] : o.bone,
        first = i === 0;
      this.add(
        {
          c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, l / 2 + Math.max(a[3], b[3])],
          d: (x, y, z) => {
            const px = x - a[0],
              py = y - a[1],
              pz = z - a[2],
              u = l2 > 1e-12 ? clamp((px * bx + py * by + pz * bz) / l2) : 0;
            return Math.hypot(px - bx * u, py - by * u, pz - bz * u) - (a[3] + (b[3] - a[3]) * u);
          },
          g: (x, y, z) => {
            _v.set(x - a[0], y - a[1], z - a[2]);
            const s = _v.dot(t);
            return [start + s, Math.atan2(_v.dot(w), _v.dot(n)) * (a[3] + b[3]) * 0.5];
          },
        },
        {
          ...o,
          ...(bone != null ? { bone } : {}),
          blend: first ? (o.blend ?? this.def.blend) : Math.min(o.blend ?? this.def.blend, Math.max(0.004, Math.min(a[3], b[3]) * 0.6)),
        },
      );
      run += l;
    }
    return this;
  }
  /** Rounded box centred at `at`. o.round, o.rot. */
  box(at, size, o = {}) {
    const inv = o.rot
        ? _q
            .setFromEuler(_e.set(...o.rot))
            .clone()
            .invert()
        : null,
      r = o.round ?? Math.min(...size) * 0.15,
      [hx, hy, hz] = size.map((s) => s / 2 - r);
    const local = (x, y, z) => {
      _v.set(x - at[0], y - at[1], z - at[2]);
      return inv ? _v.applyQuaternion(inv) : _v;
    };
    return this.add(
      {
        c: [...at, Math.hypot(...size) / 2],
        d: (x, y, z) => {
          const p = local(x, y, z),
            a = Math.abs(p.x) - hx,
            b = Math.abs(p.y) - hy,
            c = Math.abs(p.z) - hz;
          return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
        },
        g: (x, y, z) => {
          const p = local(x, y, z);
          return [p.z, p.x + p.y];
        },
      },
      o,
    );
  }
  /** Any signed distance function. bounds: [x, y, z, radius] of a sphere that contains it. */
  shape(fn, o = {}) {
    return this.add({ c: o.bounds || [0, 0, 0, 1e3], d: fn, g: (x, y, z) => [z, x + y] }, o);
  }
  both(fn) {
    fn(1);
    fn(-1);
    return this;
  }
  ripple(fn) {
    this.waves = fn;
    return this;
  }

  /** Signed distance at a point (negative inside). */
  dist(x, y, z) {
    let d = 1e9;
    for (const p of this.list) {
      const c = p.c;
      if (!p.cut) {
        if (Math.hypot(x - c[0], y - c[1], z - c[2]) - c[3] > d + p.k) continue;
        const e = p.d(x, y, z),
          h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
        d = Math.min(d, e) - h * h * p.k * 0.25;
      } else {
        if (Math.hypot(x - c[0], y - c[1], z - c[2]) - c[3] > -d + p.k) continue;
        const e = -p.d(x, y, z),
          h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
        d = Math.max(d, e) + h * h * p.k * 0.25;
      }
    }
    return this.waves && Math.abs(d) < 0.12 ? d - this.waves(x, y, z) : d;
  }
  /** Colour, grain and bone weights at a surface point. */
  attrs(x, y, z, out) {
    let d = 1e9,
      best = 1e9,
      src = this.list[0];
    const col = [0, 0, 0],
      w = new Map();
    for (const p of this.list) {
      const c = p.c,
        gap = Math.hypot(x - c[0], y - c[1], z - c[2]) - c[3];
      if (d < 1e8 && gap > (p.cut ? -d : d) + Math.max(p.k, p.soft)) continue;
      const e = p.cut ? -p.d(x, y, z) : p.d(x, y, z);
      const near = p.cut ? e - d : d - e; // > 0: this volume wins
      const mix = d > 1e8 ? 1 : p.hard ? (near > 0 ? 1 : 0) : clamp(0.5 + (0.5 * near) / p.k);
      const mw = d > 1e8 ? 1 : clamp(0.5 + (0.5 * near) / p.soft);
      if (mix > 0) for (let i = 0; i < 3; i++) col[i] += (p.rgb[i] - col[i]) * mix;
      if (mw > 0 && !p.cut) {
        for (const [b, v] of w) w.set(b, v * (1 - mw));
        w.set(p.bone, (w.get(p.bone) || 0) + mw);
      }
      if (!p.cut && e < best) {
        best = e;
        src = p;
      }
      const h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
      d = p.cut ? Math.max(d, e) + h * h * p.k * 0.25 : Math.min(d, e) - h * h * p.k * 0.25;
    }
    out.color = (Math.round(col[0]) << 16) | (Math.round(col[1]) << 8) | Math.round(col[2]);
    out.grain = src.g(x, y, z);
    out.bones = [...w]
      .filter((a) => a[1] > 0.02)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    return out;
  }
  /** Mesh the surface with naive surface nets. Returns raw arrays for Kit.emit plus per-vertex colours and weights. */
  mesh(cell) {
    let x0 = 1e9,
      y0 = 1e9,
      z0 = 1e9,
      x1 = -1e9,
      y1 = -1e9,
      z1 = -1e9;
    for (const p of this.list) {
      if (p.cut) continue;
      const [x, y, z, r] = p.c,
        R = r + p.k * 0.3 + 0.004;
      x0 = Math.min(x0, x - R);
      x1 = Math.max(x1, x + R);
      y0 = Math.min(y0, y - R);
      y1 = Math.max(y1, y + R);
      z0 = Math.min(z0, z - R);
      z1 = Math.max(z1, z + R);
    }
    x0 -= cell * 2;
    y0 -= cell * 2;
    z0 -= cell * 2;
    const nx = Math.ceil((x1 - x0) / cell) + 4,
      ny = Math.ceil((y1 - y0) / cell) + 4,
      nz = Math.ceil((z1 - z0) / cell) + 4;
    if (nx * ny * nz > 6e6) throw new Error(`clay: ${nx}x${ny}x${nz} samples is too many; use a larger cell`);
    const S = new Float32Array(nx * ny * nz).fill(1),
      id = (i, j, k) => (k * ny + j) * nx + i;
    // sample only blocks the surface can touch
    const B = 4,
      reach = cell * (B * 0.5) * 1.74;
    for (let bk = 0; bk < nz; bk += B)
      for (let bj = 0; bj < ny; bj += B)
        for (let bi = 0; bi < nx; bi += B) {
          const c = this.dist(x0 + (bi + B / 2) * cell, y0 + (bj + B / 2) * cell, z0 + (bk + B / 2) * cell);
          const far = Math.abs(c) > reach * 1.9 + cell * 2;
          for (let k = bk; k < Math.min(nz, bk + B); k++)
            for (let j = bj; j < Math.min(ny, bj + B); j++)
              for (let i = bi; i < Math.min(nx, bi + B); i++)
                S[id(i, j, k)] = far ? c : this.dist(x0 + i * cell, y0 + j * cell, z0 + k * cell);
        }
    const at = new Int32Array(nx * ny * nz).fill(-1),
      raw = { p: [], n: [], g: [], i: [] },
      colors = [],
      bones = [],
      a = {};
    const E = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [0, 2],
        [1, 3],
        [4, 6],
        [5, 7],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
      ],
      v = new Float32Array(8);
    const h = cell * 0.35;
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const o = id(i, j, k);
          let mask = 0;
          for (let c = 0; c < 8; c++) {
            v[c] = S[o + (c & 1) + ((c >> 1) & 1) * nx + ((c >> 2) & 1) * nx * ny];
            if (v[c] < 0) mask |= 1 << c;
          }
          if (mask === 0 || mask === 255) continue;
          let px = 0,
            py = 0,
            pz = 0,
            n = 0;
          for (const [p, q] of E)
            if (v[p] < 0 !== v[q] < 0) {
              const t = v[p] / (v[p] - v[q]);
              px += (p & 1) + ((q & 1) - (p & 1)) * t;
              py += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
              pz += ((p >> 2) & 1) + (((q >> 2) & 1) - ((p >> 2) & 1)) * t;
              n++;
            }
          let x = x0 + (i + px / n) * cell,
            y = y0 + (j + py / n) * cell,
            z = z0 + (k + pz / n) * cell,
            gx = 0,
            gy = 1,
            gz = 0;
          for (let it = 0; it < 2; it++) {
            // settle onto the true surface
            const a0 = this.dist(x + h, y - h, z - h),
              b0 = this.dist(x - h, y - h, z + h),
              c0 = this.dist(x - h, y + h, z - h),
              d0 = this.dist(x + h, y + h, z + h);
            gx = a0 - b0 - c0 + d0;
            gy = -a0 - b0 + c0 + d0;
            gz = -a0 + b0 - c0 + d0;
            const l = Math.hypot(gx, gy, gz) || 1;
            gx /= l;
            gy /= l;
            gz /= l;
            if (it === 0) {
              const d = clamp(this.dist(x, y, z), -cell * 0.6, cell * 0.6);
              x -= gx * d;
              y -= gy * d;
              z -= gz * d;
            }
          }
          at[o] = raw.p.length / 3;
          raw.p.push(x, y, z);
          raw.n.push(gx, gy, gz);
          this.attrs(x, y, z, a);
          raw.g.push(a.grain[0], a.grain[1]);
          colors.push(a.color);
          bones.push(a.bones);
        }
    const quad = (a0, b0, c0, d0, flip) => {
      if (a0 < 0 || b0 < 0 || c0 < 0 || d0 < 0) return;
      if (flip) raw.i.push(a0, c0, b0, a0, d0, c0);
      else raw.i.push(a0, b0, c0, a0, c0, d0);
    };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const o = id(i, j, k),
            s = S[o] < 0;
          if (s !== S[o + 1] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[o], at[id(i, j - 1, k)], !s);
          if (s !== S[o + nx] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[o], at[id(i, j, k - 1)], !s);
          if (s !== S[o + nx * ny] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[o], at[id(i - 1, j, k)], !s);
        }
    return { raw, colors, bones };
  }
}
