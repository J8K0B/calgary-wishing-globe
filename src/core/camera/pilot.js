import { Vector3 } from 'three';
import { VIEW, R, R_IN } from '../layout.js';
import { clamp, damp, lerp, angleDelta, smoothstep, TAU } from '../random.js';
import { Spring, Spring3 } from './spring.js';
import { HOME, FAR, NEAR, IN, OUT, EL, dirOf, lensFor, fit, roomFor, leaves, under, outsideWall } from './pose.js';

// Flies the camera. Everything a hand, a key or a script asks for becomes a goal (target, azimuth, elevation, distance), and
// springs carry the camera there. Between the wish and the picture stand three rules, each of them continuous, so nothing jumps:
//
//   the glass   Inside and outside follow different rules (see fit in pose.js). Changing sides swaps the rules, and the
//               difference melts away in about a second: that is the passage. There is no pose between the two to rest in.
//   the climb   Round the target lies a skyline of roofs and trees. Where it would hide the target, the camera stands higher;
//               it looks a little way to both sides, so it starts to climb before it has to. Where a flight has set it down it looks
//               straight ahead only, or it would leave the place somebody has chosen for it; that wears off as the visitor turns.
//   the detour  Whatever is left in the way pushes the camera aside. It moves in steps too short to slip through anything,
//               and the detour melts away behind the obstacle.
const ZERO = new Vector3(),
  LFAR = Math.log(FAR),
  LNEAR = Math.log(NEAR),
  BINS = 72,
  BIN = TAU / BINS,
  WALL = 9;
/** How much of the way to where the visitor zoomed in the target keeps, on the way out: all of it close by, none at the desk. */
const keeps = (l) => clamp((3.75 - l) / 2.2);
const bin = (i) => ((i % BINS) + BINS) % BINS;
/** A spring that never moves faster than v a second, however hard it is pulled. */
const limit = (s, x, goal, dt, w, v) => {
  s.step(goal, dt, w);
  const m = v * dt;
  if (Math.abs(s.x - x) > m) s.set(x + Math.sign(s.x - x) * m, Math.sign(s.x - x) * v);
  return s.x;
};
const _d = new Vector3(),
  _g = new Vector3(),
  _p = new Vector3(),
  _q = new Vector3(),
  _try = new Vector3(),
  _step = new Vector3(),
  _f = {};
// Other places to stand, nearest first: [turn, climb, distance]
const STANDS = [0, 0.15, 0.3, 0.5, 0.75, 1.05, 1.4, 1.8, 2.3, 3.1]
  .flatMap((a) =>
    (a ? [a, -a] : [0]).flatMap((x) => [0, 0.1, 0.22, 0.38, 0.6, 0.9, -0.1].flatMap((e) => [1, 0.8, 1.25].map((k) => [x, e, k]))),
  )
  .map((s) => [...s, Math.abs(s[0]) * 0.8 + Math.abs(s[1]) + Math.abs(Math.log(s[2])) * 0.7])
  .sort((a, b) => a[3] - b[3]);

export class Pilot {
  constructor(ctx, field) {
    this.ctx = ctx;
    this.field = field;
    this.lens = lensFor(1.6);
    this.home = { T: new Vector3(...VIEW.target), az: VIEW.azimuth, el: VIEW.elevation };
    this.goal = { az: this.home.az, el: this.home.el, L: Math.log(HOME), T: this.home.T.clone() };
    this.az = new Spring(this.goal.az);
    this.el = new Spring(this.goal.el);
    this.L = new Spring(this.goal.L);
    this.T = new Spring3(this.goal.T);
    this.side = 'out';
    this.dir = dirOf(this.goal.az, this.goal.el, new Vector3());
    this.P = this.home.T.clone().addScaledVector(this.dir, HOME);
    this.want = this.P.clone();
    this.wanted = this.P.clone();
    this.d = HOME;
    this.tan = this.lens.open;
    this.room = 0;
    this.reach = IN; //   real distance and lens at this moment
    this.gap = new Spring();
    this.gapTan = new Spring(); //         what is left of the last change of rules, as the logarithm of a ratio
    this.kept = null; //                                            a lens that a flight has asked for stays until the next flight or the next zoom
    this.lift = new Spring();
    this.still = null;
    this.shade = 0;
    this.detour = new Spring3();
    this.strain = 0;
    this.skin = 0.26;
    this.air = 9; // elbow room, wished for and found
    this.spin = { az: 0, el: 0, l: 0 };
    this.held = this.pushed = false;
    /* by a finger; by an arrow key */ this.anchor = null;
    this.outward = 0;
    this.follow = null;
    this.path = null;
    this.firm = false;
    this.was = { l: Math.log(HOME), L: Math.log(HOME) };
    this.sway = { az: 0, el: 0 }; // a slight parallax from tilting the phone
    // how fast the picture moves now
    this.pace = {
      az: 0,
      el: 0,
      l: 0,
      T: new Vector3(),
      was: { az: this.goal.az, el: this.goal.el, l: Math.log(HOME), T: this.home.T.clone() },
    };
    this.sky = { at: new Float32Array(BINS).fill(NaN), stamp: new Int32Array(BINS), turn: 1, T: new Vector3(1e3, 0, 0), L: 0, el: 0 }; // the skyline round the target
  }
  get inside() {
    return this.side === 'in';
  }
  get busy() {
    return !!this.path || Math.abs(this.gap.x) > 0.2;
  }
  /** Going along with something that moves. */
  get chasing() {
    return !!this.follow?.live;
  }

  resize(aspect) {
    lensFor(aspect, this.lens);
    this.home.T.y = VIEW.target[1] - 1.3 * clamp((1 - aspect) / 0.5); // on tall screens the globe sits a little above the middle
    if (!this.inside && !this.path && this.goal.L > Math.log(40)) this.goal.T.copy(this.home.T);
  }

  // ---- wishes -------------------------------------------------------------------------------------------------------------
  /** Turn by angles, with resistance at the ends of the range. */
  turn(a, e) {
    const { goal, inside } = this,
      slack = this.strain;
    if (!inside && (a || e)) this.follow = null; // what walks round the base walks on, once the globe is turned by hand
    if (slack > 0.2 && this.held) {
      const back = angleDelta(goal.az, this.where().az);
      if (a * back < 0) a *= clamp(1 - (slack - 0.2) * 2.4);
    }
    goal.az = clamp(goal.az + a, this.az.x - 1.2, this.az.x + 1.2); // a wild swipe does not leave the globe spinning
    if (!e) return;
    // take over from the climb
    if (this.lift.x > 0.02 && Math.abs(e) > Math.abs(a)) {
      goal.el += this.lift.x;
      this.el.x += this.lift.x;
      this.lift.set(0);
    }
    const lo = inside ? Math.max(EL.low, this.sky.floor ?? EL.low) : EL.tip,
      hi = inside ? EL.high : EL.desk;
    if (e < 0 && !inside && goal.el < 0 && goal.el > -0.42) e *= 0.45; // heavy: lifting it off the desk takes a deliberate pull
    const over = e < 0 ? lo - goal.el : goal.el - hi;
    goal.el += over > 0 ? e * Math.max(0, 1 - over / 0.13) ** 2 : e;
  }
  /** Let go: the turn runs on and dies away. Radians a second. */
  throw(az, el) {
    const m = this.inside ? 3 : 4;
    this.spin.az = clamp(az, -m, m);
    this.spin.el = clamp(el, -2, 2);
  }
  /** A pinch let go at speed runs on for a moment too. E-folds a second, positive inward. */
  fling(v) {
    this.spin.l = Math.abs(v) < 0.7 ? 0 : clamp(-v, -3.4, 3.4);
  }

  /** Zoom by dl in e-folds, positive outward, holding on to a point of the world. */
  zoom(dl, anchor = undefined) {
    const { goal } = this;
    if (anchor !== undefined) this.anchor = anchor;
    this.kept = null;
    if (dl > 0) this.outward = 0.7;
    else this.outward = 0;
    if (dl > 0 && !this.inside && goal.el < 0 && this.d > 22) goal.el = Math.min(this.home.el, goal.el + 3.2 * dl); // stepping back sets a tipped globe down
    const lo = this.ctx.entered ? LNEAR : Math.log(34);
    if (dl > 0 && goal.L > LFAR) dl *= Math.max(0, 1 - (goal.L - LFAR) / 0.08);
    // nose on the glass: no closer, whatever the distance to the target is
    if (dl < 0 && this.inside && this.anchor && this.P.distanceTo(this.anchor) < NEAR * 1.02) return;
    goal.L = Math.max(lo, goal.L + dl);
    if (dl > 0 && goal.L > Math.log(3.2)) this.follow = null;
  }
  /** What the rules say here, and how far the camera is from it at this moment: the difference is carried in `gap` and melts away. */
  #settleGap() {
    const { L, was } = this,
      f = fit(this.T.x, this.dir, Math.exp(L.x), this.side, this.lens, _f);
    this.gap.set(Math.log(this.d / f.d));
    this.gapTan.set(Math.log(this.tan / f.tan));
    was.l = Math.log(f.d);
    was.L = L.x;
    this.sky.turn++;
  }
  /** Slide the target by pixels; the thing under the finger stays under it. */
  slide(dx, dy, pxAt) {
    if (!this.inside) return;
    const k = pxAt,
      { az, el } = this;
    _d.set(Math.cos(az.x), 0, -Math.sin(az.x)).multiplyScalar(-dx * k);
    _g.set(-Math.sin(az.x) * Math.sin(el.x), Math.cos(el.x), -Math.cos(az.x) * Math.sin(el.x)).multiplyScalar(dy * k);
    this.follow = this.kept = null;
    for (const t of [this.goal.T, this.T.x]) {
      const deep = t.y - this.field.ground(t.x, t.z);
      t.add(_d).add(_g);
      this.#keep(t);
      t.y = Math.max(t.y, this.field.ground(t.x, t.z) + Math.min(0, deep));
    }
  }
  /** Where the camera really is, as angles from the target. */
  where(out = (this._where ??= {})) {
    _p.subVectors(this.P, this.T.x);
    const h = Math.hypot(_p.x, _p.z);
    out.d = _p.length();
    out.el = Math.atan2(_p.y, h);
    out.az = h < 0.06 * out.d ? this.az.x : Math.atan2(_p.x, _p.z);
    return out;
  }

  /** Turn about what is in the middle of the picture, or about a point as far away as p: the target moves along the line of sight, so nothing is seen to move. */
  repivot(p = null) {
    const { T, goal, dir, P, sway } = this;
    if (!this.inside || this.path || this.chasing) return;
    const w = this.where();
    dirOf(w.az, w.el, _q); // the line of sight as it is, detour and all
    const h = p ? -_p.subVectors(p, P).dot(_q) : this.field.march(P, _d.copy(_q).negate(), 0.02, w.d * 1.7);
    if (!(h < 30)) return;
    const to = Math.max(Math.min(w.d, NEAR), p ? clamp(h, 0.3, 11) : clamp(h, w.d * 0.6, w.d * 1.7)),
      l = Math.log(to / this.d);
    if (Math.abs(Math.log(to / w.d)) < 0.03) return;
    const da = angleDelta(this.az.x + sway.az, w.az),
      de = w.el - this.el.x - this.lift.x - sway.el;
    this.az.x += da;
    goal.az += da;
    this.el.x += de;
    goal.el += de;
    dir.copy(_q);
    T.x.copy(P).addScaledVector(dir, -to);
    goal.T.copy(T.x);
    T.v.set(0, 0, 0);
    goal.L += l;
    this.L.x += l;
    this.d = to;
    this.want.copy(P);
    this.detour.set(ZERO);
    this.strain = 0;
    this.#settleGap();
  }

  // a target stays in the globe
  #keep(t) {
    const r = t.length();
    if (r > 9.3) t.multiplyScalar(9.3 / r);
  }

  // ---- one frame ----------------------------------------------------------------------------------------------------------
  update(dt) {
    if (this.path) this.#fly(dt);
    else this.#steer(dt);
    const { T, dir, pace, sway } = this;
    dirOf(this.az.x + sway.az, this.el.x + this.lift.x + sway.el, dir);
    if (!this.path) {
      const f = fit(T.x, dir, Math.exp(this.L.x), this.side, this.lens, _f),
        l = Math.log(f.d),
        jump = this.was.l - l + (this.L.x - this.was.L);
      this.room = f.room;
      if (Math.abs(jump) > 0.06 + Math.abs(this.L.x - this.was.L)) this.gap.x += jump; // a rule that changes its mind must not be seen to
      this.was.l = l;
      this.was.L = this.L.x;
      this.d = f.d * Math.exp(this.gap.step(0, dt, 5));
      this.tan = f.tan * Math.exp(this.gapTan.step(this.kept ? Math.log(this.kept / f.tan) : 0, dt, 5));
    }
    this.wanted.copy(this.want);
    this.want.copy(T.x).addScaledVector(dir, this.d);
    this.#carry(dt);
    const was = pace.was,
      i = 1 / Math.max(dt, 1e-3),
      l = Math.log(this.d); // measured, so that whatever takes over can go on at the same speed
    pace.az = (this.az.x - was.az) * i;
    pace.el = (this.el.x - was.el) * i;
    pace.l = (l - was.l) * i;
    pace.T.subVectors(T.x, was.T).multiplyScalar(i);
    was.az = this.az.x;
    was.el = this.el.x;
    was.l = l;
    was.T.copy(T.x);
  }

  #steer(dt) {
    const { goal, spin, T, home } = this,
      inside = this.inside;
    if (spin.l) {
      const k = Math.exp(-dt / 0.2);
      this.zoom(spin.l * 0.2 * (1 - k));
      spin.l = Math.abs(spin.l) < 0.05 ? 0 : spin.l * k;
    }
    if (!this.held) {
      const glide = inside ? 0.34 : 0.62,
        k = Math.exp(-dt / glide),
        s = glide * (1 - k);
      if (Math.abs(spin.az) + Math.abs(spin.el) > 1e-4) {
        this.turn(spin.az * s, spin.el * s);
        spin.az *= k;
        spin.el *= k;
        if (Math.abs(spin.az) + Math.abs(spin.el) < 0.004) spin.az = spin.el = 0;
      }
      const lo = inside ? Math.max(EL.low, this.sky.floor ?? EL.low) : EL.tip,
        hi = inside ? EL.high : EL.desk;
      if (goal.el < lo) goal.el = damp(goal.el, lo, 9, dt);
      else if (goal.el > hi) goal.el = damp(goal.el, hi, 9, dt);
      if (!inside && !this.pushed && goal.el < 0.03 && goal.el > -0.3 && Math.abs(spin.el) < 0.25) goal.el = damp(goal.el, 0.035, 5, dt); // barely lifted: it is set down again
      if (goal.L > LFAR) goal.L = damp(goal.L, LFAR, 6, dt);
      if (!inside && goal.L > 3.4 && under(goal.T.x, goal.T.y, goal.T.z)) goal.T.lerp(home.T, 1 - Math.exp(-1.2 * dt)); // at the desk the globe stands in the middle
      if (this.strain > 0.12) {
        const w = this.where();
        goal.az += angleDelta(goal.az, w.az) * (1 - Math.exp(-4 * dt));
        goal.el = damp(goal.el, Math.max(goal.el, w.el - this.lift.x), 4, dt);
      }
    }
    const f = this.follow;
    // round the base it goes, and the camera with it
    if (f) {
      const [x, y, z] = f.of.at;
      if (f.live || Math.abs(x - f.x) + Math.abs(y - f.y) + Math.abs(z - f.z) > 0.004) {
        f.live = true;
        f.off.lerp(f.rest, 1 - Math.exp(-1.6 * dt));
        goal.T.set(x, y, z).add(f.off);
        if (!inside && !under(x, y, z)) goal.az += angleDelta(Math.atan2(f.x, f.z), Math.atan2(x, z));
        f.x = x;
        f.y = y;
        f.z = z;
      }
    }

    // zooming scales the whole arrangement about the point it holds on to, so that point stays put on the screen
    const l0 = this.L.x,
      l1 = limit(this.L, l0, goal.L, dt, this.firm ? 30 : 11, this.firm ? 9 : 5),
      k = Math.exp(l1 - l0);
    if (Math.abs(k - 1) > 1e-7) {
      const out = k > 1,
        w0 = keeps(l0),
        back = out && w0 > 0 ? keeps(l1) / w0 : out ? 0 : 1; // on the way out the target finds its way home
      for (const t of [T.x, goal.T]) {
        if (this.anchor && !this.chasing) {
          _d.copy(t).sub(this.anchor).multiplyScalar(k).add(this.anchor);
          if (!out || l1 < 1 || _d.distanceToSquared(home.T) < t.distanceToSquared(home.T)) t.copy(_d);
        }
        if (back < 1) t.sub(home.T).multiplyScalar(back).add(home.T);
      }
      if (inside) {
        this.#keep(T.x);
        this.#keep(goal.T);
      }
    }
    // outside, the globe turns on its own axis: the target goes round with it
    const a0 = this.az.x,
      a = limit(this.az, a0, goal.az, dt, this.held ? 34 : 16, inside ? 8 : clamp(0.6 * this.d, 1, 8)) - a0;
    if (!inside && a && !this.chasing) {
      const c = Math.cos(a),
        s = Math.sin(a);
      for (const t of [T.x, goal.T, this.anchor]) if (t) t.set(t.x * c + t.z * s, t.y, t.z * c - t.x * s);
    }
    limit(this.el, this.el.x, goal.el, dt, this.held ? 34 : 14, 6);
    T.step(goal.T, dt, this.chasing ? 5 : 12);

    if (inside && !this.chasing) this.#makeRoom(dt);
    else this.reach = IN;
    this.outward = Math.max(0, this.outward - dt);
    if (!inside) {
      if (
        this.ctx.entered &&
        under(T.x.x, T.x.y, T.x.z) &&
        !(this.anchor && !under(this.anchor.x, this.anchor.y, this.anchor.z)) &&
        goal.L < Math.log(this.room) - 0.16 &&
        this.L.x < Math.log(this.room) + 0.06
      ) {
        dirOf(this.az.x, this.el.x, _d);
        if (T.x.y + _d.y * leaves(T.x, _d, R) > -2.85 || this.el.x > 1.2) this.cross('in');
        else goal.el = Math.max(goal.el, this.el.x) + 1.5 * dt; // not through the rim: up a little first
      }
    } else if (
      this.outward &&
      goal.L > Math.log(this.reach * (this.lens.wide / this.lens.near) * 1.12) &&
      this.L.x > Math.log(this.reach * 0.85)
    )
      this.cross('out');
    this.#climb(dt);
  }

  /** Things near the glass leave no room to step back from them: then the target gives way instead, toward the middle of the globe. */
  #makeRoom(dt) {
    const { T, goal, lens } = this,
      D = Math.exp(this.L.x);
    dirOf(this.az.x, this.el.x + this.lift.x, _d);
    const h = Math.hypot(_d.x, _d.z),
      x = _d.x / h,
      z = _d.z / h,
      most = Math.max(0, T.x.x * x + T.x.z * z);
    this.reach = leaves(_p.set(T.x.x - x * most, T.x.y, T.x.z - z * most), _d, IN); // the most room there can be
    const short = (D * lens.near) / lens.wide - roomFor(T.x, _d, D);
    if (short <= 0) return;
    const by = Math.min(short, most) * (1 - Math.exp(-7 * dt));
    for (const t of [T.x, goal.T]) {
      t.x -= x * by;
      t.z -= z * by;
    }
  }

  /** Go through the glass. */
  cross(to) {
    const { goal, T, lens } = this;
    if (to === this.side) return;
    this.side = to;
    this.still = null;
    this.spin.az *= 0.4;
    this.spin.l *= 0.5;
    this.spin.el = 0;
    goal.el = Math.max(goal.el, 0.05);
    dirOf(this.az.x, Math.max(this.el.x, 0.05), _d);
    if (to === 'in') goal.L = Math.min(goal.L, Math.log(IN * (lens.wide / lens.near) * 0.8));
    else {
      goal.L = Math.max(goal.L, Math.log(outsideWall(T.x, _d, 12) * 1.3));
      this.el.x += this.lift.x;
      this.lift.set(0);
      this.follow = null;
    }
    this.#settleGap();
  }

  // ---- the climb ----------------------------------------------------------------------------------------------------------
  /** Could the camera stand there, and would it see the target? */
  free(T, az, el, D, near = 0) {
    dirOf(az, el, _d);
    const f = fit(T, _d, D, 'in', this.lens, _f);
    if (f.room < Math.min(0.8, 0.35 * D)) return false;
    _p.copy(T).addScaledVector(_d, f.d);
    const c = clamp(0.26 * f.d, 0.09, 0.26);
    if (this.field.clear(_p.x, _p.y, _p.z) < c) return false;
    return this.field.march(_p, _d.negate(), 0, f.d - Math.max(near, 0.3, 0.2 * f.d)) === Infinity;
  }
  #lowest(az, el0, D) {
    const T = this.T.x,
      near = this.shade;
    let e = el0;
    if (this.free(T, az, e, D, near)) return e;
    const top = Math.min(EL.high, el0 + (D < 1.6 ? 0.55 : 1.05));
    for (e += 0.1; e <= top; e += 0.1)
      if (this.free(T, az, e, D, near)) {
        let a = e - 0.1,
          b = e;
        for (let i = 0; i < 3; i++) {
          const m = (a + b) / 2;
          if (this.free(T, az, m, D, near)) b = m;
          else a = m;
        }
        return b;
      }
    return NaN;
  }
  #climb(dt) {
    const { sky } = this;
    if (!this.inside || !this.field.ready) {
      this.lift.step(0, dt, 5);
      sky.floor = undefined;
      return;
    }
    const L = this.L.x,
      D = Math.exp(L),
      el0 = this.el.x,
      T = this.T.x;
    // what the visitor zooms in on hides nothing, though the target may still lie behind it
    this.shade = Math.max(
      this.follow?.of.focus?.clear ?? 0,
      this.anchor && this.anchor.distanceTo(T) < 0.7 * D ? clamp(this.d - this.anchor.distanceTo(this.P) + 0.2, 0, 0.7 * this.d) : 0,
    );
    if (sky.T.distanceTo(T) > 0.04 * D || Math.abs(sky.L - L) > 0.04 || Math.abs(sky.el - el0) > 0.025) {
      sky.T.copy(T);
      sky.L = L;
      sky.el = el0;
      sky.turn++;
    }
    // a few azimuths a frame, the nearest first; until its turn comes, an old answer will do
    const mid = Math.round(this.az.x / BIN);
    let todo = 5;
    for (let n = 0; n <= 16 && todo; n++) {
      const i = mid + (n & 1 ? -((n + 1) >> 1) : n >> 1),
        b = bin(i);
      if (sky.stamp[b] !== sky.turn) {
        sky.stamp[b] = sky.turn;
        sky.at[b] = this.#lowest(i * BIN, el0, D);
        todo--;
      }
    }
    let high = el0;
    for (let i = -8; i <= 8; i++) {
      const v = sky.at[bin(mid + i)];
      if (!(v > high)) continue;
      const a = sky.at[bin(mid + i - 1)],
        b = sky.at[bin(mid + i + 1)],
        h = Math.min(v, Math.max(a !== a ? 9 : a, b !== b ? 9 : b)); // what is only one bin wide, a trunk or a post, is no reason to climb
      high = Math.max(high, h - Math.max(0, Math.abs(mid * BIN + i * BIN - this.az.x) - BIN * 0.6) * 1.1);
    }
    const far = this.still == null ? 1 : smoothstep(0.08, 0.6, Math.abs(angleDelta(this.still, this.az.x)));
    if (far < 1) {
      // set down here by a flight: only what is really in the way counts
      const [a, v, b] = [-BIN, 0, BIN].map((o) => {
          const e = this.#lowest(this.az.x + o, el0, D);
          return e === e ? e : 9;
        }),
        h = Math.min(v, Math.max(a, b));
      high = lerp(h < 9 ? h : el0, high, far);
    }
    this.lift.step(high - el0, dt, this.held || Math.abs(this.spin.az) > 0.1 ? 6 : 3.4);
    // how low may the visitor pull it here? only the ground sets that limit
    const g = this.field.ground(this.P.x, this.P.z) + clamp(0.14 * this.d, 0.06, 0.25) - T.y;
    sky.floor = Math.asin(clamp(g / Math.max(this.d, 0.05), -1, 0.9));
  }

  // ---- the detour ---------------------------------------------------------------------------------------------------------
  /** Push a point out until it has clearance c, upward for choice unless the way leads down. In a narrow place it ends up in the middle. */
  #push(p, c) {
    const lean = this.want.y < p.y - 0.08 ? 0 : 0.25,
      { field } = this;
    let hit = false,
      d = field.clear(p.x, p.y, p.z),
      k = 1.02;
    for (let i = 0; i < 6 && d < c - 1e-4; i++) {
      field.way(p, _g);
      _g.y += lean;
      _step.copy(p).addScaledVector(_g.normalize(), (c - d) * k);
      const e = field.clear(_step.x, _step.y, _step.z);
      if (e > d || d < 0.03) {
        p.copy(_step);
        d = e;
        hit = true;
      } else if ((k *= 0.45) < 0.15) break;
    }
    return hit;
  }
  #carry(dt) {
    const { P, want, detour, field, ctx } = this;
    // nothing to bump into out here
    if (want.lengthSq() > (R_IN - (this.inside ? 0.12 : 0.25)) ** 2) {
      P.copy(want).add(detour.step(ZERO, dt, 9));
      this.strain = 0;
      this.air = 9;
      return;
    }
    if (P.lengthSq() > (R_IN - 0.25) ** 2) {
      // just come in through the glass: go on from there
      let a = 0,
        b = 1;
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2;
        if (_p.lerpVectors(P, want, m).lengthSq() > (R_IN - 0.26) ** 2) a = m;
        else b = m;
      }
      P.lerp(want, b);
    }
    let c = (this.skin += clamp(clamp(0.26 * this.d, 0.09, 0.26) - this.skin, -dt, 0.5 * dt));
    detour.step(ZERO, dt, 6.5);
    if (this.path?.snug) c = Math.min(c, Math.max(0.06, 0.95 * field.clear(want.x, want.y, want.z))); // a film has been looked over already: it may pass close by
    _try.copy(want).add(detour.x);
    const n = Math.min(48, Math.ceil(P.distanceTo(_try) / 0.05));
    let hit = false,
      way = want.distanceTo(this.wanted) + dt * (0.5 + 3 * Math.min(this.d, 3)); // once past an obstacle it takes a moment to catch up
    for (let i = 0; i < n; i++) {
      if (way <= 0) {
        hit = true;
        break;
      }
      _q.copy(P);
      P.lerp(_try, 1 / (n - i));
      if (this.#push(P, c)) hit = true;
      // too tight: stay
      if (field.clear(P.x, P.y, P.z) < Math.min(0.06, field.clear(_q.x, _q.y, _q.z) - 1e-4)) {
        P.copy(_q);
        hit = true;
        break;
      }
      way -= _q.distanceTo(P);
    }
    if (!n) hit = this.#push(P, c);
    // the last word: the ground as it really is, solids that move, and the glass
    const low = ctx.terrain.heightAt(P.x, P.z) + clamp(0.12 * this.d, 0.05, 0.2);
    if (P.y < low) {
      P.y = low;
      hit = true;
    }
    if (ctx.colliders.push(P, 0.05)) hit = true;
    const { sheep } = ctx.flock;
    for (let i = 0; i < sheep.length; i++) {
      // they walk where they please
      const a = sheep[i].at;
      if (!a) continue;
      const x = P.x - a[0],
        y = P.y - a[1] - 0.14,
        z = P.z - a[2],
        q = x * x + y * y + z * z;
      if (q < 0.055 && q > 1e-8) {
        const k = 0.2345 / Math.sqrt(q);
        P.set(a[0] + x * k, a[1] + 0.14 + y * k, a[2] + z * k);
        hit = true;
      }
    }
    if (P.lengthSq() > (R_IN - 0.13) ** 2 && want.lengthSq() < P.lengthSq()) {
      P.multiplyScalar((R_IN - 0.13) / P.length());
      hit = true;
    }
    if (hit) {
      // held back behind something, it does not wait there but climbs, until it can go over
      detour.x.subVectors(P, want);
      detour.v.set(0, 0, 0);
      const far = detour.x.length() - Math.max(0.45, 0.4 * this.d);
      if (far > 0) detour.x.y += Math.min(3, 0.8 + 2 * far) * dt;
    }
    this.strain = detour.x.length() / this.d;
    this.air = field.clear(P.x, P.y, P.z);
  }

  // ---- paths --------------------------------------------------------------------------------------------------------------
  /** A pose for looking at T from about there: the nearest one from which the camera, clear of everything, really sees it. exact: this very one, if there is air to stand in. */
  settle(T, az, el, D, { near = 0.3, exact = false } = {}) {
    const { lens, field } = this,
      at = T.clone();
    dirOf(az, el, _d);
    const side = under(T.x, T.y, T.z) && D < Math.max(14, leaves(T, _d, IN) * (lens.wide / lens.near) * 1.6 + 1) ? 'in' : 'out';
    let s = STANDS[0];
    if (exact) {
      _p.copy(T).addScaledVector(_d, D);
      if (side === 'out' ? _p.length() > OUT : _p.length() < R_IN - 0.15 && field.clear(_p.x, _p.y, _p.z) > 0.045)
        return { T: at, az, el, d: D, tan: side === 'in' ? lens.near : lens.open, side };
    }
    if (side === 'in') {
      at.y = Math.max(at.y, field.ground(at.x, at.z) + Math.min(0.05, D * 0.05));
      s = [0, 0.5, 1];
      let least = Infinity;
      for (const o of STANDS) {
        // the nearest place that will do; worse, if the glass leaves too little room to step back there
        const off = 1.7 * o[3] * o[3];
        if (off >= least) break;
        const e = el + o[1];
        if (e > 1.35 || e < Math.min(-0.6, el - 0.01) || !this.free(at, az + o[0], e, D * o[2], near)) continue;
        const short = Math.max(0, Math.log((D * lens.near) / (_f.room * lens.wide))),
          c = off + 2.2 * short * short;
        // a little of both is better than much of either
        if (c < least) {
          least = c;
          s = o;
        }
      }
    }
    az += s[0];
    el += s[1];
    const f = fit(at, dirOf(az, el, _d), D * s[2], side, lens, _f);
    return { T: at, az, el, d: f.d, tan: f.tan, side };
  }
  /** Fly a path in thought. How far from its goal would the camera be held back at the end, in parts of the distance to what it looks at? Whether it slips past an edge hangs on how small its steps are: ask for more than one rate. */
  foresee(path, rate = 60) {
    const { P, want, wanted, detour, strain, skin, air, d, path: now } = this,
      all = [P, want, wanted, detour.x, detour.v],
      were = all.map((v) => v.clone()),
      q = { T: new Vector3() };
    this.path = path;
    const n = Math.ceil(path.length * rate),
      dt = path.length / n;
    let held = 0;
    for (let i = 1; i <= n; i++) {
      path.at(i * dt, q, true);
      this.d = q.d;
      wanted.copy(want);
      want.copy(q.T).addScaledVector(dirOf(q.az, q.el, _d), q.d);
      this.#carry(dt);
      held = this.strain;
    }
    all.forEach((v, i) => v.copy(were[i]));
    Object.assign(this, { strain, skin, air, d, path: now });
    return held;
  }
  /** Everything a path needs to know about here and now. */
  pose() {
    return {
      T: this.T.x.clone(),
      az: this.az.x,
      el: this.el.x + this.lift.x,
      d: this.d,
      tan: this.tan,
      side: this.P.length() < R ? 'in' : 'out',
    };
  }
  /** Take a pose as it is: goals and springs settle where the camera stands, so whatever comes next starts without a jolt. glide: come to rest gently instead of at once. */
  adopt(p, glide = false) {
    const { goal, lens, pace } = this,
      v = glide ? 1 : 0;
    this.side = p.side;
    this.az.set(p.az, pace.az * v);
    this.el.set(p.el, pace.el * v);
    this.T.x.copy(p.T);
    this.T.v.copy(pace.T).multiplyScalar(v);
    this.lift.set(0);
    this.spin.az = this.spin.el = this.spin.l = 0;
    dirOf(p.az, p.el, this.dir);
    const own = p.side === 'in' ? lens.near : lens.open,
      f0 = fit(p.T, this.dir, p.d, p.side, lens, _f);
    const L = Math.log(
      clamp(p.side === 'in' && (p.d > f0.room * 0.9 || (!p.lens && p.tan > own * 1.01)) ? (p.d * p.tan) / own : p.d, NEAR, FAR),
    );
    this.L.set(L, pace.l * v);
    this.d = p.d;
    this.tan = p.tan;
    this.kept = p.lens ? p.tan : null;
    this.#settleGap();
    this.still = p.side === 'in' && !glide ? p.az : null;
    goal.az = p.az + (pace.az / 16) * v;
    goal.el = p.el + (pace.el / 14) * v;
    goal.L = L + (pace.l / 11) * v;
    goal.T.copy(p.T).addScaledVector(this.T.v, v / 12);
    this.anchor = this.follow = null;
  }
  /** Hand the camera to a path: { length, side, at(t, out), done(arrived) }. */
  take(path) {
    this.stop();
    this.follow = this.kept = null;
    this.held = false;
    this.path = path;
    path.t = 0;
    const { pace, T } = this;
    this.el.x += this.lift.x;
    this.lift.set(0); // the path starts from where the camera really is
    // what is left of the old movement, and of the way to a path that begins somewhere else, dies away
    const p = path.at(0, { T: new Vector3() }, true),
      az = angleDelta(p.az, this.az.x),
      el = this.el.x - p.el,
      l = Math.log(this.d / p.d),
      w = Math.abs(az) + Math.abs(el) + Math.abs(l) > 0.01 ? 1.4 : 7;
    this.az.x = p.az + az;
    this.drift = {
      az: new Spring(0, w).set(az, pace.az),
      el: new Spring(0, w).set(el, pace.el),
      l: new Spring(0, w).set(l, clamp(pace.l, -3, 3)),
      T: new Spring3(T.x.clone().sub(p.T), w),
    };
    this.drift.T.v.copy(pace.T);
  }
  /** Leave the path here and now, gently. */
  stop(arrived = false) {
    const { path } = this;
    if (!path) return;
    this.path = null;
    const r = _p.copy(this.T.x).addScaledVector(this.dir, this.d).length(),
      side = r > IN + 0.1 && r < OUT - 0.1 ? path.side : r < R && _p.y > -3.6 ? 'in' : 'out'; // stopped in the glass: finish the passage
    this.adopt(
      { T: this.T.x.clone(), az: this.az.x, el: this.el.x, d: this.d, tan: this.tan, side, lens: arrived && path.end.lens },
      !arrived,
    );
    if (arrived && path.end.follow) this.watch(path.end.follow, path.end.off);
    path.done?.(arrived);
  }
  /** Go along with a touchable, should it move. rest: where the target lies from it, once it is well in the picture. */
  watch(of, rest) {
    const [x, y, z] = of.at,
      off = this.T.x.clone().sub(_p.set(x, y, z));
    this.follow = { of, x, y, z, off, rest: rest || off.clone(), live: !!rest && off.distanceTo(rest) > 0.02 };
  }
  #fly(dt) {
    const { path, drift, T } = this,
      f = path.end.follow;
    path.t = Math.min(path.length, path.t + dt);
    // it walks on while the camera is on its way
    if (f && path.b) {
      const w = (path.was ??= { x: f.at[0], y: f.at[1], z: f.at[2] }),
        k = path.b.T;
      k.x += f.at[0] - w.x;
      k.y += f.at[1] - w.y;
      k.z += f.at[2] - w.z;
      w.x = f.at[0];
      w.y = f.at[1];
      w.z = f.at[2];
    }
    const p = path.at(path.t, (this._pose ??= { T: new Vector3() }));
    this.az.x = p.az + drift.az.step(0, dt);
    this.el.x = clamp(p.el + drift.el.step(0, dt), EL.tip, EL.high);
    T.x.copy(p.T).add(drift.T.step(ZERO, dt));
    this.d = p.d * Math.exp(drift.l.step(0, dt));
    this.tan = p.tan;
    path.near = p.near;
    path.iris = p.iris;
    if (path.t >= (path.until ?? path.length)) this.stop(true);
  }
  /** Move the whole arrangement: p becomes to + (p - from) * k. For globes within globes. */
  carryOver(k, from, to) {
    const move = (v) => v?.sub(from).multiplyScalar(k).add(to),
      l = Math.log(k);
    this.stop();
    for (const v of [this.T.x, this.goal.T, this.P, this.want, this.wanted, this.anchor, this.pace.was.T]) move(v);
    this.T.v.multiplyScalar(k);
    this.detour.x.multiplyScalar(k);
    this.detour.v.multiplyScalar(k);
    this.L.x += l;
    this.goal.L += l;
    this.pace.was.l += l;
    this.d *= k;
    this.follow = null;
    this.side = this.P.length() < R ? 'in' : 'out';
    this.#settleGap();
  }
}
