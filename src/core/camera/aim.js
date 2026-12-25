import { Matrix4, Ray, Vector3 } from 'three';
import { R, R_IN } from '../layout.js';
import { sight } from '../sight.js';
import { under, leaves } from './pose.js';

// Between the screen and the world: which ray belongs to a pixel, what it meets, and where on the screen a point shows.
// From outside, everything under the glass is seen through a ball of water, so rays are bent on the way in (ctx.glass.bend)
// and points are bent on the way out (its inverse).
const RIM = -3.75,
  BASE_R = 10.35,
  BASE_LOW = -8.1;
const _v = new Vector3(),
  _w = new Vector3(),
  _back = new Vector3(),
  _pv = new Matrix4(),
  _s = {};

export class Aim {
  constructor(ctx, field) {
    this.ctx = ctx;
    this.field = field;
    /** The last ray asked for. place: 'in' under the glass, 'base', 'room' (the desk and everything beyond). */
    this.shot = { ray: new Ray(), place: 'room', from: 0, u: 0, v: 0, iu: 0, iv: 0, dist: Infinity };
    this.scale = (d) => this.px(d);
    this.reachable = (t) => under(t.at[0], t.at[1], t.at[2]) === (this.shot.place === 'in');
    this.clear = (t) => this.sees(t.at, t.r + 0.12);
  }
  get w() {
    return this.ctx.engine.cssW || innerWidth;
  }
  get h() {
    return this.ctx.engine.cssH || innerHeight;
  }
  #dir(u, v, out) {
    const c = this.ctx.camera;
    return out
      .set((u * 2 - 1) / c.projectionMatrix.elements[0], (v * 2 - 1) / c.projectionMatrix.elements[5], -1)
      .transformDirection(c.matrixWorld);
  }

  /** The ray through screen position (u, v), 0..1, y up. */
  ray(u, v) {
    const s = this.shot,
      { camera, glass, view } = this.ctx,
      o = s.ray.origin.copy(camera.position),
      d = this.#dir(u, v, s.ray.direction);
    s.u = s.iu = u;
    s.v = s.iv = v;
    s.dist = Infinity;
    s.from = 0;
    s.place = 'room';
    if (view.inside || o.lengthSq() < R * R) {
      s.place = 'in';
      return s;
    }
    const b = o.dot(d),
      q = b * b - o.lengthSq() + R * R,
      tGlass = q > 0 ? -b - Math.sqrt(q) : Infinity,
      tBase = this.#base(o, d);
    if (tGlass > 0 && tGlass < tBase && o.y + d.y * tGlass > RIM) {
      const [iu, iv] = glass.bend(u, v) || [u, v];
      s.iu = iu;
      s.iv = iv;
      this.#dir(iu, iv, d);
      const b2 = o.dot(d),
        q2 = b2 * b2 - o.lengthSq() + R_IN * R_IN;
      s.place = 'in';
      s.from = q2 > 0 ? Math.max(0, -b2 - Math.sqrt(q2)) : Math.max(0, -b2);
    } else if (tBase < Infinity) {
      s.place = 'base';
      s.dist = tBase;
    }
    return s;
  }
  /** The lacquer base, roughly: a drum with a lid. */
  #base(o, d) {
    let best = Infinity;
    const a = d.x * d.x + d.z * d.z,
      b = o.x * d.x + o.z * d.z,
      q = b * b - a * (o.x * o.x + o.z * o.z - BASE_R * BASE_R);
    if (q > 0 && a > 1e-9) {
      const t = (-b - Math.sqrt(q)) / a,
        y = o.y + d.y * t;
      if (t > 0 && y < RIM && y > BASE_LOW) best = t;
    }
    for (const y of [RIM, BASE_LOW]) {
      const t = (y - o.y) / d.y;
      if (t > 0 && t < best && Math.hypot(o.x + d.x * t, o.z + d.z * t) < BASE_R) best = t;
    }
    return best;
  }

  /** World point the shot meets, or null for sky and dark. exact: ask the depth buffer (costs a readback, so on taps only). */
  hit(s = this.shot, exact = false, out = new Vector3()) {
    const { ray } = s;
    if (s.place === 'in') {
      if (exact) {
        const p = this.ctx.engine.surfaceAt?.(s.iu, s.iv);
        if (p && p.lengthSq() < (R_IN - 0.12) ** 2) {
          s.dist = p.distanceTo(ray.origin);
          return out.copy(p);
        }
        if (p) return null;
      }
      s.dist = this.field.march(ray.origin, ray.direction, s.from + 0.02, s.from + 24);
    }
    return s.dist < Infinity ? ray.at(s.dist, out) : null;
  }

  /** World units per CSS pixel at a distance. */
  px(dist) {
    return (2 * dist) / (this.ctx.camera.projectionMatrix.elements[5] * this.h * (this.ctx.view.inside ? 1 : 1.25));
  }

  /** What a finger at this shot touches. Call after hit(), which knows how deep it reaches. */
  touch(s = this.shot) {
    return this.ctx.touch.pick(s.ray, this.scale, s.dist, this.reachable, this.clear);
  }

  /** Where a world point shows on the screen, in CSS pixels, refraction included. */
  project(p, out = {}) {
    const c = this.ctx.camera,
      [x, y, z] = Array.isArray(p) ? p : [p.x, p.y, p.z];
    _pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    _v.set(x, y, z);
    out.dist = _v.distanceTo(c.position);
    const depth = _w.copy(_v).applyMatrix4(c.matrixWorldInverse).z;
    _v.applyMatrix4(_pv);
    let u = _v.x * 0.5 + 0.5,
      v = _v.y * 0.5 + 0.5;
    const inside = this.ctx.view.inside,
      below = under(x, y, z);
    if (depth < 0 && !inside && below) [u, v] = this.unbend(u, v);
    out.x = u * this.w;
    out.y = (1 - v) * this.h;
    out.visible = depth < 0 && u > 0 && u < 1 && v > 0 && v < 1 && !(inside && !below);
    return out;
  }
  /** The inverse of ctx.glass.bend: its own if it has one, else a few steps of Newton's method. */
  unbend(u, v) {
    const g = this.ctx.glass;
    if (g.unbend) return g.unbend(u, v);
    let x = u,
      y = v;
    const e = 1e-3;
    for (let i = 0; i < 6; i++) {
      const [a, b] = g.bend(x, y),
        [a1, b1] = g.bend(x + e, y),
        [a2, b2] = g.bend(x, y + e),
        j00 = (a1 - a) / e,
        j10 = (b1 - b) / e,
        j01 = (a2 - a) / e,
        j11 = (b2 - b) / e,
        det = j00 * j11 - j01 * j10;
      if (Math.abs(det) < 1e-4) break;
      const ru = u - a,
        rv = v - b;
      x += (j11 * ru - j01 * rv) / det;
      y += (j00 * rv - j10 * ru) / det;
      if (Math.abs(ru) + Math.abs(rv) < 2e-5) break;
    }
    return [x, y];
  }

  /** Can the visitor make it out, a thing of radius r at this point? In the picture and not under a slip of paper, nothing before it, and sharp enough for its size. */
  plain(p, r = 0.1) {
    const s = this.project(p, _s),
      { canvas } = this.ctx.engine;
    if (!s.visible || r < 6 * this.px(s.dist) || sight(this.ctx).blur(s.dist) > 0.5 * r || !this.sees(p, r + 0.06)) return false;
    const top = document.elementFromPoint?.(s.x, s.y);
    return !top || top === canvas || !!top.closest('.dbg'); // the panel of ?debug=1 changes nothing in the globe
  }

  /** Is there a clear line from the camera (or from another place) to a point? near: how close to it the line may end. */
  sees(p, near = 0.3, from = this.ctx.camera.position) {
    const to = _w.set(p[0] ?? p.x, p[1] ?? p.y, p[2] ?? p.z),
      l = _v.subVectors(to, from).length();
    if (l < near) return true;
    _v.multiplyScalar(1 / l);
    const start = from.lengthSq() > R_IN * R_IN ? Math.max(0, l - leaves(to, _back.copy(_v).negate(), R_IN)) : 0; // from outside: where the line of sight comes in through the glass
    return this.field.march(from, _v, start + 0.02, l - near) === Infinity;
  }
}
