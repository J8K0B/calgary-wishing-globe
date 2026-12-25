import { Matrix4, Vector3, Quaternion, Euler } from 'three';
import { TAU, clamp, lerp, noise3, smoothstep } from '../../../core/random.js';
import { raw, put, mix, needle, sweep } from './shape.js';

// One cloud of a cloud-pruned pine (niwaki). A gardener does not cut a plate: every twig of the fan ends in a round head of upright tufts, and
// the heads crowd together into a flat-bottomed heap, big ones in the middle, small ones pushing out between them. Each head carries its own
// load of snow, so from above the pad is a heap of white cushions with green in the seams, and some heads have already thrown theirs off.
// The same heads serve every distance: plain domes at the desk, a needle edge in the diorama, real tufts at macro.
const v = new Vector3(),
  v2 = new Vector3(),
  v3 = new Vector3();
const dome = (t) => Math.pow(Math.max(0, 1 - Math.pow(t, 2.4)), 0.58);
const SEG = [5, 6, 8],
  RINGS = [
    [0.76, 1],
    [0.64, 1],
    [0.54, 0.88, 1],
  ],
  CAP = [[0.8], [0.5, 0.9], [0.3, 0.52, 0.68, 0.8, 0.92]],
  CSEG = [5, 6, 12];

export class Pad {
  /** at: centre of the underside. a, b: half length and half width, h: height, yaw: heading of the long axis, tilt: [x, z] radians, r: rng. */
  constructor({ at, a, b = a * 0.85, h = a * 0.5, yaw = 0, tilt = [0, 0], r, sway = 0, phase = 0, load = 1 }) {
    Object.assign(this, { at, a, b, h, sway, phase, seed: r() * 90 });
    this.m = new Matrix4().compose(at, new Quaternion().setFromEuler(new Euler(tilt[0], yaw, tilt[1], 'YXZ')), new Vector3(1, 1, 1));
    const n = clamp(Math.round(2.4 + (a + b) * 8.5), 4, 7),
      t0 = r() * TAU;
    this.heads = [
      {
        x: r.range(-0.14, 0.14) * a,
        z: r.range(-0.14, 0.14) * b,
        y: 0.004,
        r: b * r.range(0.58, 0.68),
        h: h * r.range(0.96, 1.1),
        load: r.range(0.72, 1) * load,
        mid: true,
        seed: this.seed,
      },
    ];
    for (let i = 0; i < n; i++) {
      const th = t0 + ((i + r.range(-0.24, 0.24)) / n) * TAU,
        q = b * r.range(0.36, 0.46) * (i % 2 ? 0.88 : 1.12) * (n < 6 ? 1.12 : 1),
        edge = r.range(0.92, 1.1);
      this.heads.push({
        x: Math.sin(th) * (a * edge - q),
        z: Math.cos(th) * (b * edge - q),
        y: -0.004 * (1 + (i % 3)),
        r: q,
        h: h * r.range(0.6, 0.86),
        load: (r() < 0.17 ? r.range(0.05, 0.2) : r.range(0.5, 1)) * load,
        th,
        seed: this.seed + i * 3.7,
      });
    }
  }
  world(p) {
    return p.applyMatrix4(this.m);
  }
  /** Height of the heap above a point of the pad's own plane, `but` one head left out; -1 where there is none. grow: a margin all round. */
  heap(x, z, but = null, grow = 0) {
    let y = -1;
    for (const p of this.heads) {
      if (p === but) continue;
      const q = p.r + grow,
        d = ((x - p.x) * (x - p.x) + (z - p.z) * (z - p.z)) / (q * q);
      if (d < 1) y = Math.max(y, p.y + (p.h + grow) * dome(Math.sqrt(d)));
    }
    return y;
  }
  /** Is a point of the world inside this pad, its needles and its snow? */
  holds(p, margin = 0.03) {
    this.inv = (this.inv ?? new Matrix4()).copy(this.m).invert();
    const q = v3.copy(p).applyMatrix4(this.inv);
    return q.y > -margin * 0.6 && q.y < this.heap(q.x, q.z, null, margin);
  }
  /** Point on one head, in the pad's frame. th: bearing round it. t: 0 crown .. 1 rim. */
  on(p, th, t, out = new Vector3()) {
    const s = Math.sin(th),
      c = Math.cos(th),
      w = 1 + 0.26 * (noise3(s * 1.5 + p.seed, 3.3, c * 1.5) - 0.5),
      R = p.r * t * w,
      n = (noise3(s * t * 2.2 + p.seed, 8.1, c * t * 2.2) - 0.5) * 0.3 * (1 - t * t);
    return out.set(p.x + s * R, p.y + p.h * (dome(t) + n), p.z + c * R);
  }

  /** The volume. dark < 1 for the core behind real tufts; shrink pulls it in so tufts and snow sit proud of it. kind, low, high: another plant's substance and colours. */
  mass(k, { dark = 1, shrink = 0, kind = 'needleMass', low = 'pine', high = 'pineLight', snow = k.d === 2 ? 0.16 : 0.42 } = {}) {
    if (k.cast) return this.shadow(k);
    const d = k.d,
      o = raw(),
      seg = SEG[d];
    for (const p of this.heads) {
      const rings = RINGS[d],
        base = o.p.length / 3,
        sr = 1 - shrink / p.r,
        sh = 1 - (shrink * 0.8) / p.h,
        gap = [];
      const push = (q, t) => {
        const X = p.x + (q.x - p.x) * sr,
          Y = p.y + (q.y - p.y) * sh,
          Z = p.z + (q.z - p.z) * sr,
          other = this.heap(X, Z, p),
          g = other < 0 ? 1 : Y - other;
        gap.push(g); // how far it stands clear of its neighbours
        o.c.push(mix(low, high, 0.18 + 0.5 * clamp(Y / this.h) + 0.5 * (noise3(X * 9, Z * 9, this.seed) - 0.5)));
        o.s.push(dark * lerp(0.42, 1.06, smoothstep(-0.004, 0.05, g)) * lerp(1.06, 0.72, t * t * t));
        this.world(v.set(X, Y, Z));
        o.p.push(v.x, v.y, v.z);
        o.n.push(0, 1, 0);
        o.g.push(v.x, v.z);
      };
      push(this.on(p, 0, 0, v2), 0);
      for (const t of rings) for (let j = 0; j < seg; j++) push(this.on(p, (j / seg) * TAU + p.seed, t, v2), t);
      this.shell(o, base, seg, rings.length, gap, -0.01);
      if (d === 2) {
        // the underside: in shade, a little hollow
        const c = o.p.length / 3;
        for (let j = 0; j <= seg; j++) {
          if (j < seg) this.on(p, (j / seg) * TAU + p.seed, 1, v2);
          else v2.set(p.x, p.y + 0.014, p.z);
          v2.x = p.x + (v2.x - p.x) * sr;
          v2.z = p.z + (v2.z - p.z) * sr;
          this.world(v2);
          o.p.push(v2.x, v2.y, v2.z);
          o.n.push(0, -1, 0);
          o.g.push(v2.x, v2.z);
          o.c.push(mix(low, 'bark', 0.42));
          o.s.push(j < seg ? 0.4 : 0.26);
        }
        for (let j = 0; j < seg; j++) o.i.push(c + ((j + 1) % seg), c + j, c + seg);
      }
    }
    smooth(o);
    put(k, o, { kind, color: 'pine', wind: this.sway, phase: this.phase, snow });
  }
  /** Fan and rings of one head; what lies deeper than `lim` inside its neighbours is left out. */
  shell(o, base, seg, rings, gap, lim) {
    const tri = (a, b, c) => {
      if (gap[a] > lim || gap[b] > lim || gap[c] > lim) o.i.push(base + a, base + b, base + c);
    };
    for (let j = 0; j < seg; j++) {
      const j1 = (j + 1) % seg;
      tri(0, 1 + j, 1 + j1);
      for (let i = 0; i < rings - 1; i++) {
        const a = 1 + i * seg + j,
          b = 1 + i * seg + j1,
          c = a + seg,
          e = b + seg;
        tri(a, c, e);
        tri(a, e, b);
      }
    }
  }
  /** How far the outline lies from the middle at a bearing. */
  edge(s, c) {
    let R = 0;
    for (const p of this.heads) {
      const m = p.x * s + p.z * c,
        q = p.r * p.r - p.x * p.x - p.z * p.z + m * m;
      if (q > 0) R = Math.max(R, m + Math.sqrt(q));
    }
    return R;
  }
  /** What the sun sees: one low tent over the whole outline. */
  shadow(k) {
    const o = raw(),
      n = 13;
    v.set(0, this.h * 0.7, 0);
    this.world(v);
    o.p.push(v.x, v.y, v.z);
    o.n.push(0, 1, 0);
    o.g.push(0, 0);
    for (let j = 0; j < n; j++) {
      const th = (j / n) * TAU,
        s = Math.sin(th),
        c = Math.cos(th),
        R = this.edge(s, c) - 0.012;
      this.world(v.set(s * R, 0, c * R));
      o.p.push(v.x, v.y, v.z);
      o.n.push(0, 1, 0);
      o.g.push(0, 0);
    }
    for (let j = 0; j < n; j++) o.i.push(0, 1 + j, 1 + ((j + 1) % n));
    put(k, o, { kind: 'needleMass', color: 'pine', wind: this.sway, phase: this.phase });
  }
  /** Settled snow on one head: thick on the crown, gone where the dome turns steep. Below zero it hides among the needles, so its edge is ragged and never hangs. */
  depth(p, q, t) {
    const n = noise3(q.x * 9 + p.seed, 1.3, q.z * 9 + 7) - 0.5,
      f = noise3(q.x * 24 + p.seed, 5.1, q.z * 24) - 0.5,
      k = (lerp(0.4, 0.88, p.load) + n * 0.5 + f * 0.24 - t) * 3;
    return k > 0
      ? Math.sqrt(Math.min(1, k)) * (0.01 + 0.12 * p.r) * (0.25 + 0.85 * p.load) * (1 + n * 0.9 + f * 0.7)
      : Math.max(-0.03, k * 0.05);
  }
  snow(k) {
    const d = k.d,
      seg = CSEG[d],
      rings = CAP[d],
      o = raw(),
      lie = d === 2 ? 0.008 : 0.005;
    for (const p of this.heads) {
      const base = o.p.length / 3,
        gap = [],
        push = (q, t) => {
          const s = this.depth(p, q, t);
          if (s < 0) {
            const f = Math.min(0.4, (lie * 1.8 - s) / p.r);
            q.x = lerp(q.x, p.x, f);
            q.z = lerp(q.z, p.z, f);
            q.y = lerp(q.y, p.y + p.h * 0.3, f);
          } else {
            const over = 1 + (s * 0.35 * t) / p.r;
            q.x = p.x + (q.x - p.x) * over;
            q.z = p.z + (q.z - p.z) * over;
            q.y += s - lie * t;
          }
          const other = this.heap(q.x, q.z, p);
          gap.push(other < 0 ? 1 : q.y - other);
          this.world(q);
          o.p.push(q.x, q.y, q.z);
          o.n.push(0, 1, 0);
          o.g.push(q.x, q.z);
          o.x.push(clamp(4 * (s - lie * t), 0.02, 1)); // when it thaws it sinks by its own depth and no further, or it would come out below
        };
      push(this.on(p, 0, 0, v), 0);
      for (const t of rings) for (let j = 0; j < seg; j++) push(this.on(p, ((j + 0.5) / seg) * TAU + p.seed, t, v), t);
      this.shell(o, base, seg, rings.length, gap, 0);
    }
    smooth(o);
    put(k, o, { kind: 'snow', color: 'snow', wind: this.sway, phase: this.phase });
  }
  /** Needles standing out of the edge and the crown, for the distances where whole tufts would be too fine. */
  spikes(k, r, s = 1) {
    const d = k.d,
      o = raw(),
      half = [0.0046, 0.0022, 0.0013][d];
    const one = (p, th, t, len) => {
      const q = this.on(p, th, t, v);
      if (this.heap(q.x, q.z, p) > q.y - 0.004) return;
      const el = lerp(1.35, 0.4, Math.pow(t, 1.6)) + r.range(-0.22, 0.22),
        az = th + r.range(-0.35, 0.35),
        ce = Math.cos(el),
        dir = v2.set(Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce).transformDirection(this.m);
      this.world(q).addScaledVector(dir, -0.012 * s);
      needle(o, q.x, q.y, q.z, dir.x, dir.y, dir.z, len * r.range(0.8, 1.2), half, {
        c: mix('pine', 'pineLight', r()),
        tip: 0.3,
        w0: this.sway,
        w1: Math.min(1, this.sway + 0.12),
        s0: 0.6,
        s1: 1.05,
      });
    };
    for (const p of this.heads) {
      const n = d === 0 ? (p.mid ? 0 : 1) : d === 1 ? (p.mid ? 0 : 7) : 9,
        span = d === 0 ? 0.6 : 1.7;
      for (let i = 0; i < n; i++)
        one(p, (p.th ?? 0) + (((i + r.range(0.2, 0.8)) / n) * 2 - 1) * span, d === 2 ? r.range(0.9, 1) : 0.97, 0.062 * s);
      if (d) for (let i = 0; i < (d === 2 ? 3 : p.mid ? 6 : 3); i++) one(p, r() * TAU, r.range(0.15, 0.8), 0.055 * s);
    }
    put(k, o, { kind: 'needle', color: 'pine', phase: this.phase });
  }
  /** Where the macro tufts stand: { p, d (unit direction), s, w, ph, tone }. A ring dresses the steep side of every head, a spiral its crown; what lies inside a neighbour or under deep snow is left out. */
  sites(r, spacing, s) {
    const out = [];
    for (const p of this.heads) {
      const ring = Math.round((TAU * p.r) / (spacing * 0.92)),
        crown = Math.max(3, Math.round((Math.PI * p.r * p.r) / (spacing * spacing)));
      for (let i = 0; i < ring * 2 + crown; i++) {
        const rim = i < ring * 2,
          t = rim ? (i < ring ? 0.985 : 0.88) + r.range(-0.03, 0.012) : Math.sqrt((i - ring * 2 + 0.5) / crown) * 0.8,
          th = rim ? ((i + (i < ring ? 0 : 0.5) + r.range(-0.25, 0.25)) / ring) * TAU : i * 2.399963 + p.seed;
        const q = this.on(p, th, t),
          other = this.heap(q.x, q.z, p);
        if (other > q.y - 0.006) continue;
        const deep = this.depth(p, q, t);
        if (deep > 0.016 && r() > 0.5) continue;
        const el = rim ? lerp(0.75, 0.42, clamp((t - 0.86) * 8)) : lerp(1.5, 0.95, t),
          az = th + r.range(-0.3, 0.3),
          ce = Math.cos(el),
          dir = new Vector3(Math.sin(az) * ce + r.range(-0.12, 0.12), Math.sin(el), Math.cos(az) * ce + r.range(-0.12, 0.12)).normalize();
        q.addScaledVector(dir, Math.max(0, deep) * 0.6 - 0.013 * s);
        out.push({
          p: this.world(q),
          d: dir.transformDirection(this.m),
          s: s * r.range(0.86, 1.16),
          w: this.sway,
          ph: this.phase,
          tone: lerp(0.62, 1.1, smoothstep(0, 0.06, other < 0 ? 1 : q.y - other)) * r.range(0.9, 1.1),
        });
      }
    }
    return out;
  }
  /** The fan of twigs that carries the pad, one to every head. from: where the limb arrives (world). */
  twigs(k, from, r0, r) {
    const d = k.d,
      o = raw();
    for (const p of this.heads) {
      const e = this.world(new Vector3(p.x, p.y + 0.012, p.z)),
        c = from.clone().lerp(e, 0.45);
      c.y -= 0.014;
      c.x += r.range(-0.02, 0.02);
      c.z += r.range(-0.02, 0.02);
      if (d === 1) {
        for (const [a, b, w] of [
          [from, c, r0 * 0.5],
          [c, e, r0 * 0.36],
        ]) {
          const u = v.subVectors(b, a),
            L = u.length();
          if (L < 0.01) continue;
          u.divideScalar(L);
          needle(o, a.x, a.y, a.z, u.x, u.y, u.z, L * 1.05, w, {
            c: mix('bark', 'walnut', 0.6),
            tip: 0.7,
            w0: this.sway,
            w1: this.sway,
            s0: 0.62,
            s1: 0.5,
            g0: 0.5,
            g1: 0.6,
          });
        }
        continue;
      }
      put(
        k,
        sweep([from, c, e], (t) => lerp(r0 * 0.62, 0.0035, Math.pow(t, 0.8)), {
          seg: 4,
          n: 3,
          look: (t) => ({ c: mix('bark', 'walnut', t), s: lerp(0.8, 0.5, t) }),
        }),
        { kind: 'pineBark', color: 'bark', wind: this.sway, phase: this.phase, snow: 0 },
      );
    }
    if (o.i.length) put(k, o, { kind: 'needle', color: 'bark', phase: this.phase });
  }
}

/** Area-weighted normals; the seam column shares its twin's normal. */
export function smooth(o) {
  const n = new Float32Array(o.p.length),
    map = new Map(),
    id = [];
  for (let i = 0; i < o.p.length; i += 3) {
    const key = `${Math.round(o.p[i] * 2e4)},${Math.round(o.p[i + 1] * 2e4)},${Math.round(o.p[i + 2] * 2e4)}`;
    if (!map.has(key)) map.set(key, i);
    id.push(map.get(key));
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  for (let f = 0; f < o.i.length; f += 3) {
    const A = o.i[f],
      B = o.i[f + 1],
      C = o.i[f + 2];
    a.fromArray(o.p, A * 3);
    b.fromArray(o.p, B * 3).sub(a);
    c.fromArray(o.p, C * 3).sub(a);
    b.cross(c);
    for (const q of [A, B, C]) {
      const m = id[q];
      n[m] += b.x;
      n[m + 1] += b.y;
      n[m + 2] += b.z;
    }
  }
  for (let i = 0; i < id.length; i++) {
    const m = id[i],
      l = Math.hypot(n[m], n[m + 1], n[m + 2]) || 1;
    o.n[i * 3] = n[m] / l;
    o.n[i * 3 + 1] = n[m + 1] / l;
    o.n[i * 3 + 2] = n[m + 2] / l;
  }
  return o;
}
