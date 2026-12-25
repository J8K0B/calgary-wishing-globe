import { Vector3 } from 'three';
import { TAU, clamp, lerp, noise3 } from '../../../core/random.js';
import { mix, needle, put, raw } from './shape.js';
import { smooth } from './pad.js';

// One bough of a cedar: foliage hangs from it like a wet sleeve, thick along the spine, torn into ropes at the hem, turned up a little at the tip.
const v = new Vector3(),
  UP = new Vector3(0, 1, 0);
const COLS = { 2: 8, 1: 4, 0: 2 };

export class Bough {
  /** at: where it leaves the trunk. az: bearing in radians. len: reach. wide: half width. drop: how far the tip hangs below the start. */
  constructor({ at, az, len, wide = len * 0.36, drop = len * 0.45, deep = wide * 0.85, r, sway = 0, phase = 0 }) {
    Object.assign(this, { at, len, wide, drop, deep, sway, phase, az, seed: r() * 90 });
    this.out = new Vector3(Math.sin(az), 0, Math.cos(az));
    this.side = new Vector3(this.out.z, 0, -this.out.x);
    this.bend = r.range(-0.18, 0.18);
    this.teeth = Math.max(2, Math.round(len / 0.105)); // branchlets to each side: the hem is cut into points between them
  }
  /** Point on the sleeve. u: 0 trunk .. 1 tip. c: -1 left hem .. 0 spine .. 1 right hem. lift: raise it. */
  point(u, c, lift = 0, out = new Vector3()) {
    const { len: L, seed } = this,
      full = Math.pow(Math.sin(Math.PI * clamp(0.1 + u * 0.86)), 0.55),
      n = noise3(u * 4.2 * (L / 0.4) + seed, c * 2.6 + 3, seed) - 0.5,
      W = this.wide * full * (1 + n * 0.55);
    const a = c * 1.95,
      x = Math.sin(a) * W * (1 - 0.18 * Math.max(0, Math.abs(c) - 0.7)),
      sag = -this.drop * (1.25 * u * u - 0.25 * Math.pow(u, 5)) + L * 0.06 * Math.sin(Math.PI * u);
    const y =
      sag +
      (Math.cos(a) - 0.2) *
        this.deep *
        full *
        (1 + n * 0.5) *
        (c * c > 0.5 ? 1 + 0.5 * (noise3(u * 11 * (L / 0.4), seed, c > 0 ? 1 : 7) - 0.35) : 1);
    const hem = Math.max(0, Math.abs(c) - 0.45) * 1.8,
      saw = 1 - Math.abs(((((u * this.teeth + (c > 0 ? 0.5 : 0)) % 1) + 1) % 1) * 2 - 1),
      cut = hem * (saw - 0.45) * full;
    const along = L * u + cut * 0.05 * (L / 0.4),
      sw = x * (1 + 0.42 * cut) + this.bend * L * u * u;
    return out.set(
      this.at.x + this.out.x * along + this.side.x * sw,
      this.at.y + y + lift - cut * this.deep * 0.5,
      this.at.z + this.out.z * along + this.side.z * sw,
    );
  }
  mass(k, { dark = 1, thin = 0 } = {}) {
    const d = k.d,
      C = COLS[d],
      R = d === 0 ? 2 : this.teeth * (d === 1 ? 2 : 4),
      o = raw(),
      M = new Vector3();
    for (let i = 0; i <= R; i++)
      for (let j = 0; j <= C; j++) {
        const u = i / R,
          c = (j / C) * 2 - 1;
        this.point(u, c, 0, v);
        if (thin) {
          this.point(u, 0, -this.deep * 0.25, M);
          v.lerp(M, thin);
        }
        o.p.push(v.x, v.y, v.z);
        o.n.push(0, 1, 0);
        o.g.push(u, c);
        const n = noise3(u * 5 + this.seed, c * 3, 2.2);
        o.c.push(mix('cedar', 'pineLight', 0.1 + 0.5 * u * n + 0.3 * n));
        o.s.push(dark * lerp(0.42, 1, u * 0.75 + 0.25) * lerp(1, 0.55, Math.pow(Math.abs(c), 2.2)) * (d === 0 ? 0.88 : 1));
        o.w.push(this.sway * (0.5 + 0.5 * u));
      }
    const w = C + 1;
    for (let i = 0; i < R; i++)
      for (let j = 0; j < C; j++) {
        const a = i * w + j,
          b = a + 1,
          c = a + w,
          e = c + 1;
        o.i.push(a, c, e, a, e, b);
      }
    // close the tip
    const t = o.p.length / 3;
    this.point(1, 0, -this.deep * 0.2, v).addScaledVector(this.out, this.wide * 0.22);
    o.p.push(v.x, v.y, v.z);
    o.n.push(0, 1, 0);
    o.g.push(1, 0);
    o.c.push(mix('cedar', 'pineLight', 0.7));
    o.s.push(dark);
    o.w.push(this.sway);
    for (let j = 0; j < C; j++) o.i.push(R * w + j, t, R * w + j + 1);
    smooth(o);
    put(k, o, { kind: 'sugiMass', color: 'cedar', phase: this.phase, snow: 1 });
  }
  depth(u, c) {
    const n = noise3(u * 9 * (this.len / 0.4) + this.seed, c * 2.4, 8.8) - 0.5;
    return (0.16 - Math.abs(c) * 0.8 + n * 1.3) * clamp(u * 5) * clamp((0.93 - u) * 4);
  }
  /** The same, smoother: at macro only the thick of it is modelled, and the shader dusts the ropes around it. */
  heap(u, c) {
    const n = noise3(u * 4.5 * (this.len / 0.4) + this.seed, c * 1.1, 8.8) - 0.5;
    return (0.2 - Math.abs(c) * 1.5 + n * 0.95) * clamp(u * 5) * clamp((0.74 - u) * 4);
  }
  snow(k) {
    const d = k.d,
      C = [2, 2, 6][d],
      R = [1, 4, 12][d],
      o = raw(),
      H = 0.009 + this.wide * 0.13;
    for (let i = 0; i <= R; i++)
      for (let j = 0; j <= C; j++) {
        const u = lerp(0.14, 0.97, i / R),
          lump = d === 2 ? 0.45 + 1.1 * noise3(u * 13 * (this.len / 0.4), j * 0.9, this.seed) : 1,
          c = ((j / C) * 2 - 1) * (d === 2 ? 0.36 : 0.3),
          q = Math.min(d === 2 ? this.heap(u, c) : this.depth(u, c), ((d === 2 ? 0.36 : 0.3) - Math.abs(c)) * 2.4),
          h = q > 0 ? Math.sqrt(Math.min(1, q * 1.5)) * H * lump : Math.max(-0.03, q * 0.05);
        this.point(u, c, h - 0.005, v);
        o.p.push(v.x, v.y, v.z);
        o.n.push(0, 1, 0);
        o.g.push(q, c);
        o.w.push(this.sway * (0.5 + 0.5 * u));
      }
    const w = C + 1;
    for (let i = 0; i < R; i++)
      for (let j = 0; j < C; j++) {
        const a = i * w + j,
          b = a + 1,
          c = a + w,
          e = c + 1;
        o.i.push(a, c, e, a, e, b);
      }
    smooth(o);
    put(k, o, { kind: 'lodged', color: 'snow', phase: this.phase, aux: 0.2 });
  }
  /** Ropes of needles hanging from the hem and the tip, for the middle distances. */
  fringe(k, r, s = 1) {
    const o = raw(),
      n = k.d === 0 ? 2 : Math.round(((k.d === 1 ? 18 : 16) * this.len) / 0.4);
    for (let i = 0; i < n; i++) {
      const u = i === 0 ? 1 : r.range(0.25, 1),
        c = i === 0 ? 0 : r.sign() * r.range(0.72, 1);
      this.point(u, c, 0, v);
      const dx = this.out.x * r.range(0.1, 0.7) + this.side.x * c * 0.45,
        dz = this.out.z * r.range(0.1, 0.7) + this.side.z * c * 0.45,
        dy = -r.range(0.35, 1),
        l = Math.hypot(dx, dy, dz);
      needle(
        o,
        v.x - (dx / l) * 0.03 * s,
        v.y - (dy / l) * 0.03 * s,
        v.z - (dz / l) * 0.03 * s,
        dx / l,
        dy / l,
        dz / l,
        r.range(0.075, 0.12) * s,
        [0.012, 0.0102, 0.0085][k.d],
        { c: mix('cedar', 'pineLight', r()), tip: 0.25, w0: this.sway, w1: Math.min(1, this.sway + 0.1), s0: 0.6, s1: 0.95 },
      );
    }
    put(k, o, { kind: 'needle', color: 'cedar', phase: this.phase });
  }
  /** Where macro sprays hang. */
  sites(r, spacing, s) {
    const n = Math.max(6, Math.round((this.len * this.wide * 4.2) / (spacing * spacing))),
      out = [];
    for (let i = 0; i < n; i++) {
      const u = Math.pow((i + 0.5) / n, 0.72),
        c = clamp(((i * 0.618034) % 1) * 2 - 1, -0.98, 0.98),
        p = this.point(u, c),
        deep = this.depth(u, c);
      if (deep > 0.25 && r() > 0.3) continue;
      const d = new Vector3()
        .addScaledVector(this.out, 0.62 + 0.3 * r())
        .addScaledVector(this.side, c * r.range(0.5, 0.95))
        .addScaledVector(UP, lerp(0.35, -0.75, Math.pow(Math.abs(c), 1.3)) - 0.25 * u + r.range(-0.15, 0.15))
        .normalize();
      p.addScaledVector(d, -0.03 * s);
      out.push({
        p,
        d,
        s: s * r.range(0.8, 1.15),
        w: this.sway * (0.5 + 0.5 * u),
        ph: this.phase,
        tone: lerp(0.62, 1.05, u) * r.range(0.88, 1.12),
        spin: r() * TAU,
      });
    }
    return out;
  }
}
