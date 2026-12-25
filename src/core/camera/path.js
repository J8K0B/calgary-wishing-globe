import { Vector3 } from 'three';
import { R } from '../layout.js';
import { clamp, lerp, angleDelta } from '../random.js';
import { dirOf, roomFor, outsideWall, baseWall, ease, bell } from './pose.js';

// Paths the camera follows by itself. Both kinds answer at(t, out) with a pose { T, az, el, d, tan, near, iris }.
//   Flight   one smooth arc from here to there, chosen among a dozen so that it clears roofs and trees
//   Track    a film: many poses with times, joined without a dead stop (the tour, and rig.play)

const _d = new Vector3(),
  _p = new Vector3(),
  _o = new Vector3();
/** Whatever the path, the camera goes round the base and not through it. */
const round = (o) => {
  o.d = Math.max(o.d, baseWall(o.T, dirOf(o.az, o.el, _d), o.d));
  return o;
};

export class Flight {
  /** to: { T, az, el, d, tan, side, follow } */
  constructor(pilot, to, { seconds, calm = false } = {}) {
    const a = (this.a = pilot.pose()),
      b = (this.b = to),
      S = a.T.distanceTo(b.T),
      mean = Math.sqrt(a.d * b.d);
    this.daz = angleDelta(a.az, b.az);
    this.dl = Math.log(b.d / a.d);
    this.dt = Math.log(b.tan / a.tan);
    this.side = b.side;
    this.end = to;
    this.up = this.rise = 0;
    this.lead = 1;
    const over = (p) => (p.side === 'in' ? Math.max(0, Math.log(p.d / Math.max(0.2, roomFor(p.T, dirOf(p.az, p.el, _d), 9)))) : 0);
    this.over = [over(a), over(b)]; // either end may lean out further than the way between
    // travelling far between two close views: rise above it, as one looks up from one detail to find the next
    const top = Math.min(5.5, 0.42 * S + 0.5 * mean),
      up = a.side === 'in' && b.side === 'in' ? Math.max(0, Math.log(top / mean)) : 0;
    const effort =
      Math.abs(this.dl) * 0.3 +
      Math.abs(this.daz) * 0.4 +
      up * 0.55 +
      Math.min(1.2, (0.22 * S) / Math.max(mean, 0.4)) +
      Math.abs(b.el - a.el) * 0.3;
    this.length = seconds ?? clamp(0.75 + effort * 0.62, 1, 2.4) * (calm ? 1.15 : 1);
    let best = Infinity,
      pick = null;
    this.swing = 0;
    this.hits = 0;
    for (const swing of [0, 0.4, -0.4, 0.8, -0.8]) {
      for (const lead of a.side === b.side ? [1] : [1, 1.7])
        for (const rise of [0, 0.18, 0.4, 0.7, 1])
          for (const k of up ? [1, 0.55, 1.5] : [0]) {
            this.up = up * k;
            this.rise = rise;
            this.lead = lead;
            this.swing = swing;
            const extra = rise * 0.05 + Math.abs(swing) * 0.1 + Math.abs(k - 1) * 0.02 * (up ? 1 : 0) + (lead - 1) * 0.02,
              c = extra + this.#cost(pilot.field, best - extra);
            if (c < best) {
              best = c;
              pick = [this.up, rise, lead, swing, this.hits];
            }
          }
      if (best < 0.6) break; // good enough without going round
    }
    [this.up, this.rise, this.lead, this.swing, this.hits] = pick;
    this.cost = best;
    this.snug = !this.hits; // nothing in the way: then it may pass close by
  }
  /** How badly this arc fares: too close to things, back and forth through the glass, through the base. `hits`: how much of it is not to be flown at all. */
  #cost(field, most) {
    const p = (this.probe ??= { T: new Vector3() }),
      n = 40,
      { a, b } = this;
    let c = 0,
      hits = 0,
      was = a.side === 'in',
      changes = 0,
      d0 = a.d;
    _o.copy(a.T).addScaledVector(dirOf(a.az, a.el, _d), a.d);
    for (let i = 1; i < n; i++) {
      this.at((i / n) * this.length, p);
      _p.copy(p.T).addScaledVector(dirOf(p.az, p.el, _d), p.d);
      const r = _p.length(),
        is = r < R && _p.y > -3.7;
      if (is !== was) {
        // through the glass it may go, but not through the snow at its foot
        changes++;
        was = is;
        const r0 = _o.length(),
          k = clamp((9.65 - r0) / (r - r0 || 1e-6));
        _o.lerp(_p, k);
        if (_o.y < field.ground(_o.x, _o.z) + 0.1) {
          c += 2;
          hits += 6;
        }
      }
      _o.copy(_p);
      if (is) {
        const free = field.clear(_p.x, _p.y, _p.z),
          need = clamp(0.16 * p.d, 0.07, 0.7);
        c += Math.max(0, 1 - free / need) * 0.3;
        if (free < 0.05) {
          c += 0.4;
          hits++;
        }
      }
      if (_p.y < -3.4 && _p.y > -8.2 && Math.hypot(_p.x, _p.z) < 10.9) {
        c += 0.5;
        hits++;
      }
      if (Math.abs(Math.log(p.d / d0)) > 0.45) {
        c += 2;
        hits += 6;
      }
      d0 = p.d; // it had to be moved out of the base: this is no way
      if (c > most) return c;
    }
    changes -= a.side === b.side ? 0 : 1;
    this.hits = hits + Math.max(0, changes) * 6;
    return c + Math.max(0, changes) * 2;
  }
  at(t, out) {
    const { a, b } = this,
      x = clamp(t / this.length),
      e = ease(x),
      g = this.lead === 1 ? e : ease(Math.min(1, x * this.lead)),
      h = bell(x);
    // the target keeps pace with the distance: zooming in is then a straight line toward the goal, not a dive that turns at the end
    out.T.lerpVectors(a.T, b.T, Math.abs(this.dl) < 1e-3 ? e : Math.expm1(this.dl * e) / Math.expm1(this.dl));
    out.az = a.az + this.daz * g + this.swing * h;
    out.el = Math.min(1.45, lerp(a.el, b.el, g) + this.rise * h * (1 - Math.max(0, lerp(a.el, b.el, g)) / 1.6));
    out.d = a.d * Math.exp(this.dl * e + this.up * h);
    out.tan = a.tan * Math.exp(this.dt * e);
    out.near = 0;
    out.iris = 1;
    if (a.side === b.side && x > 0 && x < 1) {
      // stay on this side of the glass
      dirOf(out.az, out.el, _d);
      if (a.side === 'in')
        out.d = Math.min(out.d, Math.max(0.2, roomFor(out.T, _d, 9)) * Math.exp(this.over[0] * (1 - e) + this.over[1] * e));
      else out.d = Math.max(out.d, outsideWall(out.T, _d, out.d));
    }
    return round(out);
  }
}

/** From inside to the back or the underside of the base there is no straight way: out first, round, and then down (or the reverse). */
export function detour(pilot, to, { seconds, calm = false } = {}) {
  const a = pilot.pose(),
    out = a.side === 'in' ? a : to,
    far = a.side === 'in' ? to : a,
    { lens, home } = pilot,
    az = out.az + angleDelta(out.az, far.az) * 0.3,
    el = clamp(out.el, 0.28, 0.6);
  const mid = { T: home.T.clone(), az, el, d: 30, tan: lens.open, side: 'out' },
    len = seconds ?? (calm ? 3.4 : 2.8),
    keys = [
      { ...a, t: 0 },
      { ...mid, t: len * 0.5 },
      { ...to, t: len },
    ];
  const above = (p, t, share) => ({ ...p, T: p.T, az: p.az, el: 0.32, d: Math.max(p.d * 1.4, 1.2), t, tan: lerp(p.tan, lens.open, share) }); // up first, and down last: not along the ground
  if (a.side === 'in' && a.el < 0.2) keys.splice(1, 0, above(a, len * 0.2, 0.2));
  if (to.side === 'in' && to.el < 0.2) keys.splice(-1, 0, above(to, len * 0.8, 0.2));
  for (let i = 1; i < keys.length; i++) keys[i].az = keys[i - 1].az + angleDelta(keys[i - 1].az, keys[i].az);
  return new Track(keys);
}

/** Slopes for a curve through (x[i], y[i]) that never swings past its points (Fritsch and Carlson). */
function slopes(x, y) {
  const n = x.length,
    m = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const h0 = x[i] - x[i - 1],
      h1 = x[i + 1] - x[i],
      s0 = (y[i] - y[i - 1]) / h0,
      s1 = (y[i + 1] - y[i]) / h1;
    if (s0 * s1 > 0) {
      const w0 = 2 * h1 + h0,
        w1 = h1 + 2 * h0;
      m[i] = (w0 + w1) / (w0 / s0 + w1 / s1);
    }
  }
  return m;
}
/** The channels of a key: target, angles, distance and lens as logarithms, how much nearer than the target the focus lies, and how far the iris is open. */
const READ = [
    (k) => k.T.x,
    (k) => k.T.y,
    (k) => k.T.z,
    (k) => k.az,
    (k) => k.el,
    (k) => Math.log(k.d),
    (k) => Math.log(k.tan),
    (k) => k.near || 0,
    (k) => k.iris ?? 1,
  ],
  CH = READ.length;

export class Track {
  /** keys: [{ t, T, az, el, d, tan, side, near, iris, on }], first at t = 0. Azimuths count on from one key to the next, so a full turn can be asked for. */
  constructor(keys) {
    this.keys = keys;
    this.length = keys.at(-1).t;
    this.side = keys.at(-1).side;
    this.end = keys.at(-1);
    this.next = 0;
    this.snug = true;
    this.x = Float64Array.from(keys, (k) => k.t);
    this.y = READ.map((f) => Float64Array.from(keys, f));
    this.m = this.y.map((y) => slopes(this.x, y));
    this.v = new Float64Array(CH);
  }
  /** Change what key i shows, before the camera sets out for it: what it looks at may have walked on. */
  reset(i, p) {
    const { x, y, m } = this;
    p = { ...this.keys[i], ...p };
    p.az = y[3][i] + angleDelta(y[3][i], p.az);
    this.keys[i] = p;
    for (let k = 0; k < CH; k++) {
      y[k][i] = READ[k](p);
      m[k] = slopes(x, y[k]);
    }
  }
  /** How badly a stretch inside the globe, from t0 to t1, fares: too close to things, into the glass, too fast for the eye. */
  fare(field, t0, t1) {
    const p = (Track.probe ??= { T: new Vector3() }),
      was = (Track.was ??= new Vector3()),
      n = 36,
      h = (t1 - t0) / n;
    let c = 0,
      az = NaN,
      el = 0;
    for (let i = 0; i <= n; i++) {
      this.at(t0 + i * h, p, true);
      _p.copy(p.T).addScaledVector(dirOf(p.az, p.el, _d), p.d);
      const r = _p.length();
      if (r > 9.4) c += (r - 9.4) * 3;
      if (r < R) {
        const free = field.clear(_p.x, _p.y, _p.z),
          need = clamp(0.2 * p.d, 0.12, 0.7);
        c += Math.max(0, 1 - free / need) * (free < 0.06 ? 2.5 : 0.7);
      }
      if (az === az) {
        const w = Math.hypot(angleDelta(az, p.az) * Math.cos(p.el), p.el - el) / h,
          v = _p.distanceTo(was) / h / Math.max(p.d, 1.2);
        c += Math.max(0, w - 0.5) * 0.35 + Math.max(0, v - 1) * 0.3;
      }
      az = p.az;
      el = p.el;
      was.copy(_p);
    }
    return c;
  }
  #add(t, w) {
    const { x, y, m, v } = this;
    let i = 0;
    while (i < x.length - 2 && t > x[i + 1]) i++;
    const h = x[i + 1] - x[i],
      s = clamp((t - x[i]) / h),
      s2 = s * s,
      s3 = s2 * s,
      a = 2 * s3 - 3 * s2 + 1,
      b = (s3 - 2 * s2 + s) * h,
      c = 1 - a,
      d = (s3 - s2) * h;
    const on = (k) => a * y[k][i] + b * m[k][i] + c * y[k][i + 1] + d * m[k][i + 1],
      l = on(5),
      dl = y[5][i + 1] - y[5][i],
      far = Math.abs(dl) > 0.4 ? Math.expm1(l - y[5][i]) / Math.expm1(dl) : -1; // as in Flight, the target keeps pace with the distance
    for (let k = 0; k < CH; k++) v[k] += w * (k === 5 ? l : k < 3 && far >= 0 ? y[k][i] + (y[k][i + 1] - y[k][i]) * far : on(k));
  }
  at(t, out, quiet = false) {
    while (!quiet && this.next < this.keys.length && t >= this.keys[this.next].t) this.keys[this.next++].on?.();
    this.v.fill(0);
    const w = Math.min(0.5, t, this.length - t) / 2; // a short average round the corners: no jerk where two moves meet
    this.#add(t - 2 * w, 0.0625);
    this.#add(t - w, 0.25);
    this.#add(t, 0.375);
    this.#add(t + w, 0.25);
    this.#add(t + 2 * w, 0.0625);
    const { v } = this;
    out.T.set(v[0], v[1], v[2]);
    out.az = v[3];
    out.el = v[4];
    out.d = Math.exp(v[5]);
    out.tan = Math.exp(v[6]);
    out.near = v[7];
    out.iris = v[8];
    return round(out);
  }
}
