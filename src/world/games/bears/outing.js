import { Vector3 } from 'three';
import { TAU, angleDelta, clamp, damp, lerp, smoothstep } from '../../../core/random.js';
import { place3 } from '../../stampede/lib/parts.js';
import { FLOOR, RINK, inside, paved } from '../plaza/shape.js';

// One night in six belongs to the two of them (ctx.rota 'bears'): they go through their own gate, over to the plaza, put on skates and stay on the ice until morning.
// Hand in hand, and not very well. The others make room and watch from the edge. A board under the sign says where they are.
//
//   outing.on          they are out. duet.home and duet.mid are places on the ice then, so whoever greets them is answered there
//   outing.fetch()     home at once, for somebody who needs them at the gate. Resolves nothing, moves them; release() lets them go again
//
// All places here are those of the plaza (plaza/shape.js).
const { sin, cos, abs, min, max, floor, PI, atan2, hypot } = Math,
  MID = RINK.mid,
  A = 0.31, //    half the length of the straight part of their round
  R = 0.165, //   how wide it turns
  APART = 0.152, // from the middle between them to either
  LONG = 4 * A + TAU * R,
  SIDE = [
    [-0.5, 0.54],
    [-0.78, 0.32],
  ], // where they stand beside the ice, she and he
  LOOKS = [
    { top: 'riverBlue', legs: 'felt', head: 'felt', tall: 0.54, wide: 0.105 },
    { top: 'leather', legs: 'felt', head: 'leather', tall: 0.58, wide: 0.112 },
  ],
  FACE = { grin: 0.4, open: 0, wide: 0, squint: 0, brow: 0.2, tilt: 0, nod: 0, shut: 0 },
  UPS = { grin: -0.2, open: 0.75, wide: 1, squint: 0, brow: 1, tilt: 0, nod: 0, shut: 0 },
  FUN = { grin: 1, open: 0.5, wide: 0, squint: 0.35, brow: 0.5, tilt: 0, nod: 0, shut: 0 },
  PAIR = [
    [0, -1],
    [1, 1],
  ], // she, on the right of the middle, and he
  // how a paw holds another one: fingers, palm, elbow
  SIDEWAYS = [0.9, -0.35, 0.25],
  HERS = [0, -0.3, 1],
  HIS = [0, 0.3, -1],
  BENT = [0.6, -1, -0.5],
  AHEAD = [0.1, 0, 1],
  OVER = [0, -1, 0],
  UNDER = [0, 1, 0.2],
  v = new Vector3(),
  w = new Vector3();

/** Round the ice, counter-clockwise as everybody goes: where the middle between them is, and which way it goes. */
function ring(s, out) {
  s = ((s % LONG) + LONG) % LONG;
  const half = PI * R;
  if (s < 2 * A) {
    out.x = s - A;
    out.z = MID + R;
    out.h = PI / 2;
    out.bend = 0;
  } else if (s < 2 * A + half) {
    const a = (s - 2 * A) / R;
    out.x = A + R * sin(a);
    out.z = MID + R * cos(a);
    out.h = PI / 2 + a;
    out.bend = 1;
  } else if (s < 4 * A + half) {
    out.x = A - (s - 2 * A - half);
    out.z = MID - R;
    out.h = PI * 1.5;
    out.bend = 0;
  } else {
    const a = (s - 4 * A - half) / R;
    out.x = -A - R * sin(a);
    out.z = MID - R * cos(a);
    out.h = PI * 1.5 + a;
    out.bend = 1;
  }
  return out;
}

export class Outing {
  constructor(duet) {
    this.duet = duet;
    this.ctx = duet.ctx;
    this.on = false; //    on the ice or on the way there
    this.kept = false; //  somebody needs them at the gate
    this.wait = 0;
    this.s = 0.2; //       how far round they are
    this.v = 0;
    this.turn = 0;
    this.last = '';
    this.said = -99;
    this.q = { x: 0, z: 0, h: 0, bend: 0 };
    // where each of them is on the ice, how it is turned, and how it moves its legs
    this.at = [0, 1].map(() => ({ x: 0, z: 0, h: 0, px: null, pz: 0, phase: 0, stride: 0, lean: 0, ahead: [0, 0, 0] }));
    this.led = [0, 1].map(() => ({ x: 0, z: 0, h: 0, lean: 0, phase: 0, stride: 0 }));
    this.stand = (x, z) => this.under(x, z);
  }
  get rink() {
    return this.ctx.stage.get('plaza88')?.api?.rink ?? null;
  }
  /** Is it their night, and is it time? On New Year's Eve they are at the gate when the year turns. */
  get due() {
    const { rota, clock } = this.ctx,
      ms = clock.msToChangeover();
    return !this.kept && rota.is('bears') && rota.out && (ms > 14 * 6e4 || ms < -14 * 6e4);
  }
  // ---- between the plaza and the world
  world(x, z, y = 0) {
    return this.rink.h.world(place3(x, y, z), v);
  }
  local(x, z, out) {
    const { at } = this.rink.h,
      c = cos(at.h),
      s = sin(at.h),
      dx = x - at.x,
      dz = z - at.z;
    out.x = dx * c - dz * s;
    out.z = dx * s + dz * c;
    return out;
  }
  /** What they stand on there: ice, bricks, or snow (null). */
  under(x, z) {
    const { rink } = this;
    if (!rink) return null;
    const p = this.local(x, z, (this.p ??= {}));
    if (paved(p.x, p.z) < 0) return null;
    return rink.h.at.y + lerp(FLOOR.y, RINK.y, smoothstep(-0.07, -0.01, inside(p.x, p.z)));
  }
  place(x, z, h) {
    const p = this.world(x, z);
    return { x: p.x, z: p.z, h: h + this.rink.h.at.h };
  }
  // ---- every frame
  update(dt) {
    const { duet, rink, ctx } = this;
    this.r = duet.r;
    if ((this.wait -= dt) < 0 && rink) {
      this.wait = 0.5;
      const { due } = this;
      if (due && !this.on && !ctx.ceremony.busy) this.go();
      else if (!due && this.on && !this.leaving) this.leave();
    }
    if (!this.on || !rink) return;
    rink.skaters.away = true;
    // two more in the mirror, and two more pairs of lines
    for (let i = 0; i < 2; i++) {
      const b = duet.two[i],
        at = this.at[i],
        p = this.local(b.x, b.z, (this.p ??= {})),
        far = inside(p.x, p.z);
      rink.stand(4 + i, p.x, p.z, far > -0.1 ? LOOKS[i] : null);
      if (far > 0.02 && b.skating && b.y < 0.01 && !b.sat) {
        const h = b.h - rink.h.at.h,
          nx = cos(h) * 0.05,
          nz = -sin(h) * 0.05;
        if (at.px != null && hypot(p.x - at.px, p.z - at.pz) < 0.08)
          for (let s = -1; s < 2; s += 2)
            if (s * sin(b.phase) > -0.5) rink.line(at.px + nx * s, at.pz + nz * s, p.x + nx * s, p.z + nz * s, 0.32);
        at.px = p.x;
        at.pz = p.z;
      } else at.px = null;
    }
    // the skater in the middle has been asked to show something: they step aside for her
    const her = rink.skaters.star.name;
    if (duet.scene === 'skate' && this.there && (her === 'led' || her === 'show')) duet.play('aside', this.aside());
  }
  /** Out on the ice, and back: where home is, and what they do when nothing else is on. */
  spots(where) {
    const { duet } = this,
      { h } = duet;
    if (where === 'gate') {
      duet.home = duet.gate;
      duet.mid = { x: h.at.x, z: h.at.z, h: h.at.h };
    } else if (where === 'ice') {
      duet.home = [this.place(-0.19, MID + 0.02, 0.12), this.place(0.19, MID + 0.02, -0.12)];
      duet.mid = this.place(0, MID + 0.03, 0);
    } else {
      duet.home = [this.place(...SIDE[0], 2.5), this.place(...SIDE[1], 2.2)];
      duet.mid = this.place(-0.65, 0.42, 2.3);
    }
  }
  go() {
    const { duet, ctx } = this,
      far = duet.near > 14 || !ctx.entered || ctx.engine.time < 4;
    this.on = true;
    this.leaving = this.there = false;
    this.spots('ice');
    for (const b of duet.two) b.stand = this.stand;
    if (far) {
      // nobody has seen them go
      duet.two.forEach((b, i) => {
        const p = duet.home[i];
        this.free(b);
        b.put(p.x, p.z, p.h);
        b.skates(true);
      });
      this.there = true;
    }
    duet.play('skate', this.skate());
  }
  leave() {
    this.leaving = true;
    this.duet.play('home', this.back());
  }
  /** What the duet asks when nothing is on. */
  next() {
    const { duet } = this;
    if (this.leaving) return duet.play('home', this.back());
    return duet.play('skate', this.skate());
  }
  fetch() {
    const { duet } = this;
    this.kept = true;
    if (!this.on) return;
    this.end();
    duet.play('here', duet.ready(true));
    duet.two.forEach((b, i) => {
      const p = duet.gate[i];
      this.ctx.vapour.puff({ at: [b.x, b.ground + 0.2, b.z], count: 9, size: 0.1, spread: 0.3, color: 'snow', seconds: 1.1, opacity: 0.6 });
      this.free(b);
      b.skates(false);
      b.put(p.x, p.z, p.h);
    });
  }
  release() {
    this.kept = false;
    this.wait = 2;
  }
  end() {
    const { duet, rink } = this;
    this.on = this.leaving = this.there = false;
    this.spots('gate');
    if (rink) {
      rink.skaters.away = false;
      rink.stand(4, 0, 0, null);
      rink.stand(5, 0, 0, null);
    }
    for (const b of duet.two) b.stand = null;
  }
  free(b) {
    b.act.stop();
    b.led = b.to = null;
    b.sit = b.tip = b.lying = b.y = 0;
  }
  // ---- there and back
  *over() {
    const { duet, ctx } = this,
      { at } = duet.h;
    // through their own gate, round the pole, to the edge of the ice
    const way = [
      [at.x + 0.13, at.z - 0.45],
      [5.36, 2.79],
      [5.6, 2.67],
    ];
    yield* duet.both((b, i) => this.stroll(b, 1 - i, way, SIDE[i]));
    for (const [i, b] of duet.two.entries()) {
      b.watch = null;
      b.face(
        ...this.world(0, MID)
          .toArray()
          .filter((_, n) => n !== 1),
      );
      b.feel(FACE);
      yield 0.25;
      b.jump(0.75);
      b.skates(true);
      if (duet.near < 9) ctx.audio.play('skate.stop', { at: duet.at, gain: 0.3, rate: 0.9 + i * 0.15 });
      yield 0.35;
    }
    yield 0.5;
    this.there = true;
  }
  *stroll(b, i, way, last) {
    yield i * 1.4;
    for (const [x, z] of way) yield* b.walk(x, z, { speed: 0.33 });
    if (!last) return;
    const p = this.world(...last);
    yield* b.walk(p.x, p.z, { speed: 0.33 });
  }
  *back() {
    const { duet } = this;
    this.spots('side');
    yield* duet.ready();
    for (const b of duet.two) {
      b.jump(0.6);
      b.skates(false);
      yield 0.3;
    }
    this.there = false;
    const { at } = duet.h;
    this.rink.skaters.away = false;
    yield* duet.both(
      (b, i) =>
      this.stroll(b, i, [[5.6, 2.67], [5.36, 2.79], [at.x + 0.13, at.z - 0.45], [at.x + 0.06 + (i ? 0.1 : -0.1), at.z - 0.2]]), // prettier-ignore
    );
    this.end();
    yield* duet.ready();
  }
  /** Room for somebody who can skate. */
  *aside() {
    const { duet, ctx } = this,
      { star } = this.rink.skaters;
    this.spots('side');
    yield* duet.ready(true);
    for (const b of duet.two) b.feel(FACE);
    const c = () => star.name === 'led' || star.name === 'show';
    let since = duet.t;
    while (duet.t - since < 2.5) {
      if (c()) since = duet.t;
      const p = star.world();
      for (const b of duet.two) {
        b.watch = b.watch && typeof b.watch === 'object' ? b.watch : [0, 0, 0];
        b.watch[0] = p[0];
        b.watch[1] = p[1];
        b.watch[2] = p[2];
        b.hands(this.rink.skaters.joy > 0 ? 'clap' : 'belly');
        b.mood.grin = this.rink.skaters.joy > 0 ? 1 : 0.5;
      }
      yield;
    }
    this.spots('ice');
    if (ctx.calm) yield 0.5;
  }

  // ---- on the ice
  *skate() {
    const { duet } = this;
    if (!this.there) yield* this.over();
    this.spots('ice');
    for (const b of duet.two) {
      b.hands('hang');
      b.feel(FACE);
    }
    const kinds = ['sit', 'whirl', 'bow'];
    for (;;) {
      yield* this.laps(1.1 + 1.3 * this.r());
      let k = kinds[floor(this.r() * kinds.length)];
      if (k === this.last) k = kinds[(kinds.indexOf(k) + 1) % 3];
      this.last = k;
      yield* this[k]();
    }
  }
  /** Take over from wherever they are. */
  begin() {
    for (const [i, b] of this.duet.two.entries()) {
      const p = this.local(b.x, b.z, {}),
        q = this.at[i];
      Object.assign(q, { x: p.x, z: p.z, h: b.h - this.rink.h.at.h, phase: b.phase, stride: 0, lean: 0 });
      q.fx = q.x;
      q.fz = q.z;
      q.fh = q.h;
    }
    this.t0 = this.duet.t;
  }
  /** From the frame of the plaza to where they really are. */
  show() {
    const { h } = this.rink,
      [n, m] = this.at,
      dx = m.x - n.x,
      dz = m.z - n.z,
      d = hypot(dx, dz) || 1e-3,
      off = d < 0.225 ? (0.225 / d - 1) / 2 : 0; // two round bellies
    n.x -= dx * off;
    n.z -= dz * off;
    m.x += dx * off;
    m.z += dz * off;
    for (let i = 0; i < 2; i++) {
      const b = this.duet.two[i],
        q = this.at[i],
        L = this.led[i],
        p = this.world(q.x, q.z);
      L.x = p.x;
      L.z = p.z;
      L.h = q.h + h.at.h;
      L.phase = q.phase;
      L.stride = q.stride;
      L.lean = q.lean;
      b.led = L;
    }
  }
  /** One paw of each, held in the middle. */
  paws(up = 0.205) {
    const [a, b] = this.duet.two;
    v.set((a.x + b.x) / 2, (a.ground + b.ground) / 2 + up, (a.z + b.z) / 2);
    a.reach(0, v, SIDEWAYS, HERS, BENT);
    b.reach(1, v, SIDEWAYS, HIS, BENT);
  }
  *laps(n) {
    const { duet, q, ctx } = this,
      { two } = duet,
      calm = ctx.calm ? 0.7 : 1,
      slip = { i: 0, u: -1, next: 1.6 + 2 * this.r() };
    this.begin();
    // from the bricks it takes longer
    const long = min(inside(this.at[0].x, this.at[0].z), inside(this.at[1].x, this.at[1].z)) < 0.05 ? 2.4 : 1.4;
    // on at the place of the round that is nearest
    const mx = (this.at[0].x + this.at[1].x) / 2,
      mz = (this.at[0].z + this.at[1].z) / 2;
    let best = 9;
    for (let s = 0; s < LONG; s += 0.05) {
      ring(s, q);
      const d = hypot(q.x - mx, q.z - mz) + 0.12 * abs(angleDelta(q.h, this.at[0].h));
      if (d < best) {
        best = d;
        this.s = s;
      }
    }
    const end = this.s + n * LONG;
    this.v = 0;
    for (const b of two) b.watch = null;
    if (duet.near < 7) ctx.audio.play('skate', { at: duet.at, gain: 0.3, rate: 0.8 });
    while (this.s < end) {
      const dt = duet.dt,
        t = duet.t,
        into = smoothstep(0, long, t - this.t0);
      ring(this.s, q);
      const left = end - this.s,
        push = 0.5 + 0.5 * sin(t * 2.3);
      this.v = damp(this.v, calm * (q.bend ? 0.2 : 0.3) * (0.72 + 0.4 * push) * clamp(left * 4 + 0.15), 2.4, dt);
      this.s += this.v * dt;
      // somebody's feet have ideas of their own
      if (slip.u < 0) {
        if ((slip.next -= dt) < 0 && left > 0.4) {
          slip.u = 0;
          slip.i = this.r() < 0.6 ? 1 : 0;
          two[slip.i].feel(UPS);
          two[1 - slip.i].feel({ ...FACE, brow: 0.9, wide: 0.6 });
          two[1 - slip.i].watch = 'other';
          if (duet.near < 7) ctx.audio.play('skate.stop', { at: duet.at, gain: 0.28, rate: 1.2 });
        }
      } else if ((slip.u += dt / 1.5) > 1) {
        slip.u = -1;
        slip.next = 2.6 + 4 * this.r();
        for (const b of two) b.feel(FUN);
        two[1 - slip.i].watch = null;
      }
      const gap = APART * (1 + 0.05 * sin(t * 1.7) + 0.06 * sin(t * 2.9 + 1));
      for (const [i, side] of PAIR) {
        const c = this.at[i],
          b = two[i],
          bad = slip.u >= 0 && slip.i === i ? sin(slip.u * PI) ** 0.6 : 0,
          // the bend carries the one outside on faster than the one inside
          own = this.v * (1 - (q.bend ? (side * gap) / R : 0)),
          x = q.x + cos(q.h) * gap * side + 0.02 * bad * sin(t * 15),
          z = q.z - sin(q.h) * gap * side,
          h = q.h + 0.16 * sin(t * 1.3 + i * 2) + bad * 0.35 * sin(t * 11);
        c.x = lerp(c.fx, x, into);
        c.z = lerp(c.fz, z, into);
        c.h = into < 1 ? c.fh + angleDelta(c.fh, h) * smoothstep(0, 0.55, into) : h;
        c.phase += dt * calm * (i ? 3.4 + 7 * abs(own) : 2 + 6 * abs(own)) * lerp(1, 5.5, bad);
        c.stride = damp(c.stride, clamp(0.45 + abs(own) * 1.4 + bad), 6, dt);
        c.lean = lerp((i ? 0.055 : 0.075) * sin(c.phase * 0.5 + i), 0.24 * sin(t * 12), bad) * calm;
        b.tip = damp(b.tip, 0.06 + 0.16 * bad * sin(t * 9 + 1), 14, dt);
        b.hands('row', i ? 0 : 1);
        if (!b.watch || Array.isArray(b.watch)) this.glance(b, i, c, t);
      }
      this.show();
      this.paws(0.2 + 0.03 * (slip.u >= 0 ? sin(slip.u * PI) : 0));
      yield;
    }
    for (const b of two) b.tip = 0;
  }
  /** Mostly at the ice before their feet, which is where one looks. Now and then at whoever is there. */
  glance(b, i, c, t) {
    const k = (t * 0.31 + i * 0.5 + 0.2 * sin(t * 0.7)) % 1;
    if (this.duet.near < 7 && k > 0.66) {
      b.watch = null;
      return;
    }
    const { ahead } = c,
      p = this.world(c.x + sin(c.h) * 0.55, c.z + cos(c.h) * 0.55);
    ahead[0] = p.x;
    ahead[1] = b.ground + (k < 0.4 ? 0.12 : 0.42);
    ahead[2] = p.z;
    b.watch = ahead;
  }
  /** Both paws, and round each other until they are dizzy. */
  *whirl() {
    const { duet, ctx } = this,
      { two } = duet;
    this.begin();
    const [a, b] = this.at,
      long = ctx.calm ? 3.4 : 3,
      turns = ctx.calm ? 1 : 2.2,
      x0 = (a.x + b.x) / 2,
      z0 = (a.z + b.z) / 2,
      th0 = atan2(b.x - a.x, b.z - a.z);
    for (const q of two) {
      q.watch = 'other';
      q.feel(FUN);
    }
    if (duet.near < 7) ctx.audio.play('skate', { at: duet.at, gain: 0.32, rate: 1.1 });
    let e = 0;
    do {
      const u = (e = clamp((duet.t - this.t0) / long)),
        into = smoothstep(0, 0.2, u),
        th = th0 + TAU * turns * smoothstep(0.05, 1, u),
        fast = smoothstep(0.1, 0.4, u) * smoothstep(1, 0.72, u),
        x = lerp(x0, x0 * 0.35, u),
        z = lerp(z0, lerp(z0, MID, 0.7), u);
      for (const [i, s] of PAIR) {
        const c = this.at[i],
          D = lerp(APART, 0.148 + 0.014 * fast, into),
          h = th + (i ? PI : 0);
        c.x = lerp(c.fx, x + sin(th) * D * s, into);
        c.z = lerp(c.fz, z + cos(th) * D * s, into);
        c.h = c.fh + angleDelta(c.fh, h) * into;
        if (into >= 1) c.h = h;
        c.phase += duet.dt * (2 + 9 * fast);
        c.stride = damp(c.stride, 0.35 + 0.3 * fast, 6, duet.dt);
        c.lean = 0;
        two[i].tip = damp(two[i].tip, -0.17 * fast, 6, duet.dt);
      }
      this.show();
      // four paws between them
      const nx = cos(th + duet.mid.h),
        nz = -sin(th + duet.mid.h),
        m = this.world(x, z),
        y = two[0].ground + 0.225;
      w.set(m.x + nx * 0.065, y, m.z + nz * 0.065);
      two[0].reach(0, w, AHEAD, OVER);
      two[1].reach(1, w, AHEAD, UNDER);
      w.set(m.x - nx * 0.065, y, m.z - nz * 0.065);
      two[0].reach(1, w, AHEAD, OVER);
      two[1].reach(0, w, AHEAD, UNDER);
      yield;
    } while (e < 1);
    // which way was the gate?
    for (const [i, q] of two.entries()) {
      q.tip = 0;
      q.hands('wide');
      q.feel({ ...FACE, wide: 0.5, open: 0.3, tilt: i ? 0.16 : -0.16 });
      q.p.kick('head', 'rz', i ? 2.6 : -2.6);
    }
    this.begin();
    yield* this.hover(1.5, 0.12);
    this.rink.skaters.joy = max(this.rink.skaters.joy, 2.5);
  }
  /** They stand, as well as one can on skates. */
  *hover(seconds, much = 0.05, each) {
    const { duet } = this,
      from = duet.t;
    while (duet.t - from < seconds) {
      const t = duet.t,
        u = (t - from) / seconds;
      for (let i = 0; i < 2; i++) {
        const c = this.at[i];
        c.stride = damp(c.stride, much * 2, 5, duet.dt);
        c.phase += duet.dt * 5;
        c.lean = much * sin(t * 4.2 + i * 2) * (1 - u * 0.6);
        c.x = c.fx + 0.05 * much * sin(t * 2.6 + i);
        c.z = c.fz;
        each?.(c, i, u);
      }
      this.show();
      yield;
    }
  }
  /** One of them sits down. The other one comes back. */
  *sit() {
    const { duet, ctx } = this,
      { two } = duet,
      k = this.r() < 0.6 ? 1 : 0,
      me = two[k],
      you = two[1 - k],
      near = duet.near < 7;
    this.begin();
    const c = this.at[k],
      o = this.at[1 - k],
      go = this.v || 0.2,
      dir = c.h,
      calm = ctx.calm ? 0.5 : 1;
    me.feel(UPS);
    me.hands('wide');
    you.hands('row');
    you.watch = 'other';
    me.watch = null;
    if (near) ctx.audio.play('skate.stop', { at: duet.at, gain: 0.35, rate: 0.8 });
    // the feet go on, the rest does not
    yield* duet.two[0].over(0.55, (u) => {
      c.phase += duet.dt * 22;
      c.stride = 1;
      c.lean = 0.2 * sin(u * 14) * calm;
      me.tip = -0.24 * u;
      c.x = c.fx + sin(dir) * go * 0.5 * u;
      c.z = c.fz + cos(dir) * go * 0.5 * u;
      o.x = o.fx + sin(o.fh) * go * 0.4 * u;
      o.z = o.fz + cos(o.fh) * go * 0.4 * u;
      this.show();
    });
    me.sit = me.sat = 1;
    me.tip = 0;
    this.begin();
    const p = this.world(c.x, c.z, RINK.y).toArray();
    ctx.vapour.puff({ at: p, count: 7, size: 0.045, spread: 0.18, color: 'snow', seconds: 1, opacity: 0.5 });
    if (near) ctx.audio.play('step.snow', { at: p, gain: 0.55, rate: 0.6, caption: 'A bear sits down on the ice' });
    me.p.kick('hat', 'y', 0.3);
    me.p.kick('belly', 'sy', -1.4);
    // on it slides, turning slowly, toward the middle
    const tx = clamp(c.x + sin(dir) * 0.25, -0.3, 0.3),
      tz = clamp(c.z + cos(dir) * 0.25, MID - 0.12, MID + 0.12),
      spin = (this.r() < 0.5 ? -1 : 1) * TAU * (ctx.calm ? 0.4 : 0.85);
    // and ends with its face to whoever is watching
    const face = angleDelta(c.fh + spin, this.toCamera(tx, tz)) + spin;
    yield* me.over(2, (u) => {
      const e = 1 - (1 - u) ** 2.4;
      c.stride = damp(c.stride, 0, 8, duet.dt);
      c.lean = 0;
      c.x = lerp(c.fx, tx, e);
      c.z = lerp(c.fz, tz, e);
      c.h = c.fh + face * e;
      if (u > 0.45) me.mood.open = 0.25;
      this.coast(o, u);
      this.show();
    });
    me.watch = 'you';
    me.hands('belly');
    me.feel({ ...FACE, grin: 0.75, brow: 0.8, tilt: 0.1 });
    if (near && duet.near < 3.6 && k && duet.t - this.said > 80) {
      this.said = duet.t;
      me.talking = 1.1;
      ctx.say('I meant to do that.', { who: 'howdy', seconds: 2.8 });
    }
    // round and back, and a paw
    this.begin();
    const side = o.x > c.x ? 1 : -1,
      gx = clamp(c.x + side * 0.235, -0.62, 0.62),
      gz = c.z + 0.02;
    yield* you.over(1.9, (u) => {
      const e = smoothstep(0, 1, u);
      o.x = lerp(o.fx, gx, e);
      o.z = lerp(o.fz, gz, e) + 0.05 * sin(u * PI);
      o.phase += duet.dt * 7;
      o.stride = 0.5 * sin(u * PI);
      o.lean = 0.05 * sin(duet.t * 5);
      o.h = o.fh + angleDelta(o.fh, atan2(c.x - o.x, c.z - o.z)) * smoothstep(0, 0.6, u);
      c.h = c.fh + angleDelta(c.fh, atan2(o.x - c.x, o.z - c.z)) * smoothstep(0.55, 1, u);
      this.show();
    });
    me.watch = you.watch = 'other';
    you.feel({ ...FACE, grin: 0.8, tilt: -0.1 });
    const hold = (up) => {
      const m = this.world((c.x + o.x) / 2, (c.z + o.z) / 2);
      for (const [, s] of PAIR) {
        const nx = cos(o.h + duet.mid.h) * 0.055 * s,
          nz = -sin(o.h + duet.mid.h) * 0.055 * s;
        w.set(m.x + nx, you.ground + up, m.z + nz);
        you.reach(s > 0 ? 0 : 1, w, AHEAD, UNDER);
        me.reach(s > 0 ? 1 : 0, w, AHEAD, OVER);
      }
    };
    yield* you.over(0.6, () => {
      hold(0.17);
      this.show();
    });
    // up: too much of a pull, as always
    me.sit = 0;
    me.jump(0.55);
    me.feel(FUN);
    you.feel(FUN);
    yield* you.over(1.1, (u) => {
      const e = sin(min(1, u * 1.4) * PI);
      you.tip = -0.16 * e;
      me.tip = 0.14 * e;
      c.lean = 0.12 * sin(u * 17) * (1 - u) * calm;
      o.lean = -c.lean;
      hold(lerp(0.17, 0.225, smoothstep(0, 0.4, u)));
      this.show();
    });
    me.sat = 0;
    you.tip = me.tip = 0;
    // brush it off
    me.hands('hang');
    you.hands('hip');
    me.p.kick('hips', 'ry', 4);
    ctx.vapour.puff({ at: [me.x, me.ground + 0.12, me.z], count: 5, size: 0.035, spread: 0.14, color: 'snow', seconds: 0.9, opacity: 0.4 });
    this.begin();
    yield* this.hover(0.8, 0.05);
    this.rink.skaters.joy = max(this.rink.skaters.joy, 2.2);
  }
  toCamera(x, z) {
    const c = this.ctx.camera.position,
      p = this.world(x, z);
    return atan2(c.x - p.x, c.z - p.z) - this.rink.h.at.h;
  }
  /** Whoever is still on their feet runs out toward the end of the ice, and turns round there. */
  coast(o, u) {
    const e = 1 - (1 - min(1, u * 1.3)) ** 2,
      x = clamp(o.fx + sin(o.fh) * 0.3, -0.5, 0.5),
      z = clamp(o.fz + cos(o.fh) * 0.3, MID - 0.2, MID + 0.2);
    o.x = lerp(o.fx, x, e);
    o.z = lerp(o.fz, z, e);
    o.phase += this.duet.dt * 9 * (1 - u);
    o.stride = 0.5 * (1 - u);
    o.lean = 0.09 * sin(this.duet.t * 7) * (1 - u);
    const c = this.at[1 - this.at.indexOf(o)];
    o.h = o.fh + angleDelta(o.fh, atan2(c.x - x, c.z - z)) * smoothstep(0.4, 1, u);
  }
  /** Side by side, a bow for those at the edge. On skates a bow sends one backwards. */
  *bow() {
    const { duet, ctx } = this,
      { two } = duet,
      near = duet.near < 7;
    this.begin();
    const h = this.toCamera(0, MID),
      cx = clamp((this.at[0].x + this.at[1].x) / 2, -0.25, 0.25),
      nx = cos(h),
      nz = -sin(h);
    // she stands on his right, as at home
    yield* two[0].over(1.5, (u) => {
      const e = smoothstep(0, 1, u);
      for (const [i, s] of PAIR) {
        const c = this.at[i];
        c.x = lerp(c.fx, cx + nx * s * 0.15, e);
        c.z = lerp(c.fz, MID + 0.03 + nz * s * 0.15, e);
        c.h = c.fh + angleDelta(c.fh, h) * smoothstep(0, 0.8, u);
        c.phase += duet.dt * 5;
        c.stride = 0.5 * sin(u * PI);
        c.lean = 0.05 * sin(duet.t * 5 + i);
      }
      this.show();
      if (u > 0.5) this.paws();
    });
    for (const q of two) {
      q.watch = 'you';
      q.feel(FUN);
    }
    this.begin();
    two[0].hands('wide', 1);
    two[1].hands('belly', 0);
    yield* this.hover(0.5, 0.03, () => this.paws());
    for (const q of two) {
      q.tip = 0.36;
      q.feel({ ...FACE, grin: 0.9, shut: 0.9 });
    }
    // he goes, slowly, and notices late
    const [, he] = this.at;
    yield* this.hover(1.7, 0.02, (c, i, u) => {
      if (i) {
        const e = smoothstep(0.15, 1, u) * 0.13;
        c.x = c.fx - sin(h) * e;
        c.z = c.fz - cos(h) * e;
      }
      this.paws(0.19);
      if (u > 0.62 && i && two[1].mood.shut) {
        two[1].feel({ ...UPS, shut: 0 });
        two[0].feel({ ...FACE, brow: 0.8 });
        two[0].watch = 'other';
      }
    });
    he.fx = he.x;
    he.fz = he.z;
    for (const q of two) q.tip = 0;
    two[1].tip = 0.1;
    two[1].hands('row', 0);
    const hx = this.at[0].x + nx * 0.3,
      hz = this.at[0].z + nz * 0.3;
    yield* two[1].over(0.9, (u) => {
      const e = smoothstep(0, 1, u);
      he.x = lerp(he.fx, hx, e);
      he.z = lerp(he.fz, hz, e);
      he.phase += duet.dt * 16;
      he.stride = 0.7 * (1 - u);
      he.lean = 0.1 * sin(duet.t * 11) * (1 - u);
      this.paws();
      this.show();
    });
    two[1].tip = 0;
    this.rink.skaters.joy = max(this.rink.skaters.joy, 3.5);
    if (near) ctx.audio.play('applause', { at: duet.at, gain: 0.25 });
    for (const q of two) {
      q.watch = 'you';
      q.feel(FUN);
    }
    two[0].hands('wave', 1);
    two[1].hands('wave', 0);
    this.begin();
    yield* this.hover(1.8, 0.04, () => this.paws());
  }
}
