// Olympic Way, the trodden snow paths and the road round the Dome: where they run, how high they lie, how the paving is cut.
import { CatmullRomCurve3, Vector3 } from 'three';
import { WAY, TRAILS as MAPPED, RING, DOME, GROUND, LAMPS, ANCHORS } from '../../../core/layout.js';
import { rng, clamp, lerp, smoothstep, noise3 } from '../../../core/random.js';

export const HALF = 0.46; //  half width of the paving
export const KERB = 0.56; // outer face of the kerb stones

/** The centreline as a smooth curve measured in arc length. s grows from the glass toward the doors of the Dome. */
export class Walk {
  constructor(terrain) {
    const pts = [[9.5, 3.3], ...WAY].map(([x, z]) => new Vector3(x, 0, z)),
      n = (this.n = 280);
    const curve = new CatmullRomCurve3(pts, false, 'centripetal');
    curve.arcLengthDivisions = 600;
    this.length = curve.getLength();
    this.ds = this.length / n;
    this.p = curve.getSpacedPoints(n);
    this.t = this.p.map((_, i) => curve.getTangentAt(i / n));
    this.ramp = this.p.map((q) => terrain.heightAt(q.x, q.z) - GROUND); // the land under the centreline
    this.box = [0, 1]
      .map((k) => Math[k ? 'max' : 'min'](...this.p.map((q) => q.x)))
      .concat([0, 1].map((k) => Math[k ? 'max' : 'min'](...this.p.map((q) => q.z)))); // x0 x1 z0 z1
  }
  at(s, w = 0, out = {}) {
    const f = clamp(s / this.ds, 0, this.n - 1e-4),
      i = f | 0,
      u = f - i,
      a = this.p[i],
      b = this.p[i + 1],
      t = this.t[i],
      t1 = this.t[i + 1];
    let tx = lerp(t.x, t1.x, u),
      tz = lerp(t.z, t1.z, u);
    const l = Math.hypot(tx, tz);
    tx /= l;
    tz /= l;
    // w > 0 lies to the right of someone walking toward the doors, which is away from the river
    out.x = lerp(a.x, b.x, u) - tz * w;
    out.z = lerp(a.z, b.z, u) + tx * w;
    out.tx = tx;
    out.tz = tz;
    return out;
  }
  /** Path coordinates of a ground point: s along, w across (signed). Returns null when it is further than `reach` away. */
  locate(x, z, reach = 1.6) {
    const [x0, x1, z0, z1] = this.box;
    if (x < x0 - reach || x > x1 + reach || z < z0 - reach || z > z1 + reach) return null;
    let best = reach * reach,
      bi = -1;
    for (let i = 0; i <= this.n; i += 4) {
      const q = this.p[i],
        d = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    if (bi < 0) return null;
    for (let i = Math.max(0, bi - 4); i <= Math.min(this.n, bi + 4); i++) {
      const q = this.p[i],
        d = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    const q = this.p[bi],
      t = this.t[bi],
      dx = x - q.x,
      dz = z - q.z;
    return { s: bi * this.ds + dx * t.x + dz * t.z, w: dz * t.x - dx * t.z };
  }
  slope(s) {
    const f = clamp(s / this.ds, 0, this.n - 1e-4),
      i = f | 0;
    return lerp(this.ramp[i], this.ramp[i + 1], f - i);
  }
  /** Height of the walking surface above GROUND. */
  level(s) {
    return this.slope(s);
  }
  /** Top line of the kerb: level with the paving. */
  cheek(s) {
    return this.slope(s);
  }
}

/** Trodden snow paths off the paved one, as smooth lines (core/layout.js says where). */
export const TRAILS = MAPPED.map((q) => {
  const c = new CatmullRomCurve3(
      q.pts.map(([x, z]) => new Vector3(x, 0, z)),
      false,
      'centripetal',
    ),
    n = q.pts.length * 7;
  return { w: q.w, p: c.getSpacedPoints(n), length: c.getLength() };
});

/** 0..1 how trodden the snow is here: 1 in the middle of a trail, and on the road round the Dome, where the wagons run. */
export function trodden(x, z) {
  const off = Math.abs(Math.hypot(x - DOME.x, z - DOME.z) - RING.r);
  let m = off < RING.half + 0.2 ? 1 - smoothstep(RING.half * 0.8, RING.half + 0.12, off + 0.06 * (noise3(x * 5, 9, z * 5) - 0.5)) : 0;
  for (const { w, p } of TRAILS) {
    let d = 9;
    for (const q of p) {
      const e = (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z);
      if (e < d) d = e;
    }
    if (d < 0.2) m = Math.max(m, 1 - smoothstep(w * 0.55, w * 1.5, Math.sqrt(d) + 0.05 * (noise3(x * 6, 4, z * 6) - 0.5)));
  }
  return m;
}

/** Things that stand beside the path keep a little free bowl around their feet: [x, z, radius]. */
export const WELLS = [...LAMPS.map((q) => [q.x, q.z, 0.2]), ...['bears', 'hat'].map((n) => [ANCHORS[n].x, ANCHORS[n].z, 0.5])];

/**
 * Cut the paving. Bands across the path are split again and again at uneven places, which gives the broken bond of
 * Rundle stone, the slate every other garden wall in Calgary is made of: no two slabs alike, no long straight joints along the way.
 * Returns [{ s0, s1, w0, w1, y, id, kind: 'slab' | 'kerb' }].
 */
export function layPaving(path) {
  const r = rng('paving'),
    out = [];
  const cut = (s0, s1, w0, w1, y) => {
    const l = s1 - s0,
      w = w1 - w0,
      big = Math.max(l, w);
    if (big > r.range(0.3, 0.44) || l * w > r.range(0.075, 0.12)) {
      const k = r.range(0.36, 0.64);
      if (l > w * r.range(0.85, 1.2)) {
        cut(s0, s0 + l * k, w0, w1, y);
        cut(s0 + l * k, s1, w0, w1, y);
      } else {
        cut(s0, s1, w0, w0 + w * k, y);
        cut(s0, s1, w0 + w * k, w1, y);
      }
    } else out.push({ s0, s1, w0, w1, y, id: r(), kind: 'slab' });
  };
  let s = 0.02;
  while (s < path.length - 0.02) {
    let e = s + r.range(0.75, 1.15);
    if (path.length - e < 0.4) e = path.length;
    cut(s, e, -HALF, HALF, null);
    s = e;
  }
  for (const side of [-1, 1])
    for (let q = 0.05; q < path.length - 0.05;) {
      const e = Math.min(path.length, q + r.range(0.26, 0.48));
      out.push({ s0: q, s1: e, w0: side < 0 ? -KERB : HALF + 0.012, w1: side < 0 ? -HALF - 0.012 : KERB, y: null, id: r(), kind: 'kerb' });
      q = e;
    }
  return out;
}
