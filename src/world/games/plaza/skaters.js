import { TAU, angleDelta, clamp, damp, lerp, rng, smoothstep } from '../../../core/random.js';
import { Folk, puppet } from '../../people/folk.js';
import { MOVES } from '../../people/moves.js';
import { FLOOR, RINK, inside } from './shape.js';
import { help, learn, plane, sat, stroll, totter } from './poses.js';
import { Star } from './star.js';

// Who is on the ice: she who practises in the middle (star.js), and round her, all the same way as it is done, a gentleman with his hands on his back, a woman who
// is an airplane, and a child behind a chair. Now and then the airplane comes down. The gentleman stops, holds out a hand, and on they go.
//
//   skaters.part(seconds)     make room: they stand at the edge and watch      skaters.joy = seconds: everybody claps
//   skaters.away = true       all four step off the ice and watch from the bricks, for as long as somebody else has it
const { sin, cos, PI, max, min, abs, floor } = Math,
  MID = RINK.mid,
  A = RINK.x - RINK.corner,
  B = RINK.z - RINK.corner;

/** How high they stand there: on the ice or on the bricks. */
const level = (x, z) => lerp(FLOOR.y + 0.012, RINK.y + 0.009, smoothstep(-0.07, -0.01, inside(x, z)));
/** How long one round is, d inside of the edge. */
const round = (d) => 4 * (A + B) + TAU * (RINK.corner - d);
/** A place on it, counter-clockwise from the front left: out { x, z, h, bend: 1 in a corner } */
function lap(d, s, out) {
  const R = RINK.corner - d,
    q = (R * PI) / 2,
    L = round(d);
  s = ((s % L) + L) % L;
  const parts = [2 * A, q, 2 * B, q, 2 * A, q, 2 * B, q];
  let i = 0;
  while (s > parts[i]) s -= parts[i++];
  const side = floor(i / 2),
    a = i % 2 ? (side + s / q) * (PI / 2) : side * (PI / 2),
    cx = [0, A, 0, -A][side] + (i % 2 ? [A, 0, -A, 0][side] : 0),
    cz = [B, 0, -B, 0][side] + (i % 2 ? [0, -B, 0, B][side] : 0),
    on = i % 2 ? 0 : s - parts[i] / 2;
  out.x = cx + R * sin(a) + on * cos(a);
  out.z = MID + cz + R * cos(a) - on * sin(a);
  out.h = PI / 2 + a;
  out.bend = i % 2;
  return out;
}

// ---- what they wear and carry -----------------------------------------------------------------------
const skirt = (k, b) =>
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          r = lerp(0.035, 0.074, v ** 0.8) * (1 + 0.1 * v * sin(a * 7));
        return [sin(a) * r * 1.08, lerp(0.216, 0.158, v ** 1.25), cos(a) * r * 0.92];
      },
      k.d === 2 ? 42 : 21,
      k.d === 2 ? 5 : 2,
      { two: true, kind: 'cloth', color: 'wine', snow: 0, wind: (x, y) => clamp((0.21 - y) * 5) * 0.35, ...b },
    ),
  rose = (k, b) => {
    k.ball(0.0085, {
      at: [0.027, 0.396, -0.012],
      sub: 1,
      lump: k.d === 2 ? { amp: 0.002, freq: 180, seed: 2 } : undefined,
      kind: 'cloth',
      color: 'signal',
      snow: 0,
      ...b,
    });
    k.ball(0.005, { at: [0.031, 0.387, -0.016], scale: [0.5, 1.2, 1], sub: 1, kind: 'leaf', color: 'pineLight', snow: 0, ...b });
  },
  /** Pins, traded with people from everywhere. */
  pins = (k, b) => {
    const list = ['amber', 'turquoise', 'signal', 'felt', 'riverBlue', 'goldLeaf', 'wine'];
    for (let i = 0; i < 9; i++) {
      const a = -1.5 + i * 0.36;
      k.ball(0.0036, {
        at: [sin(a) * 0.0315, 0.4045 + (i % 2) * 0.008, cos(a) * 0.0375],
        sub: 1,
        kind: 'lacquer',
        color: list[i % 7],
        snow: 0,
        ...b,
      });
    }
  },
  /** A kitchen chair, borrowed. */
  chair = (k, b) => {
    const w = { kind: 'wood', color: 'cedarwood', bevel: 0, snow: 0.2, ...b };
    k.box(0.092, 0.01, 0.086, { at: [0, 0.13, 0.172], ...w });
    for (const s of [-1, 1]) {
      k.box(0.009, 0.262, 0.009, { at: [s * 0.041, 0.131, 0.129], ...w });
      k.box(0.009, 0.13, 0.009, { at: [s * 0.041, 0.065, 0.211], ...w });
    }
    for (const y of [0.252, 0.212, 0.176]) k.box(0.08, 0.016, 0.007, { at: [0, y, 0.129], ...w });
  };
export const STAR = { seed: 23, as: 'skater', skin: 0xbd8460, hair: 0x241811, hat: '', locks: 'bun', beard: '', top: 'shirt', topColor: 'wine', trim: 'amber', legColor: 0xa9714f, footColor: 'felt', hands: 'felt', scarf: '', glasses: false, belt: '', wide: 0.92, size: 1.0, carry: { hips: skirt, head: rose } }; // prettier-ignore
const CAST = [
  STAR,
  { seed: 7, as: 'western', beard: 'moustache', hair: 0xa8a49d, locks: 'short', hat: 'cowboy', hatColor: 'felt', top: 'coat', topColor: 'riverBlue', trim: 'canvas', legColor: 'ink', feet: 'skates', footColor: 'ink', hands: 'leather', scarf: 'amber', belt: '', wide: 1.08, carry: { head: pins } }, // prettier-ignore
  { seed: 31, as: 'winter', hat: 'toque', hatColor: 'riverBlue', top: 'parka', topColor: 'amber', trim: 'felt', legColor: 'denim', feet: 'skates', footColor: 'leatherDark', hands: 'turquoise', scarf: 'wine', beard: '', locks: 'curls', glasses: false, carry: { root: chair } }, // prettier-ignore
  { seed: 44, as: 'winter', hat: 'toque', hatColor: 'wine', top: 'parka', topColor: 'turquoise', trim: 'felt', legColor: 'ink', feet: 'skates', footColor: 'felt', hands: 'wine', scarf: 'amber', beard: '', locks: 'long', glasses: false }, // prettier-ignore
];
const LOOKS = [
  { top: 'wine', legs: 0xa9714f, head: 0x5d3f2c, tall: 0.42 },
  { top: 'riverBlue', legs: 'ink', head: 'felt', tall: 0.44 },
  { top: 'amber', legs: 'denim', head: 'riverBlue', tall: 0.29, wide: 0.036 },
  { top: 'turquoise', legs: 'ink', head: 'wine', tall: 0.44, wide: 0.055 },
];

export class Skaters {
  constructor(ctx, h, ice) {
    Object.assign(this, { ctx, h, ice, joy: 0, apart: 0, hi: 0, t: 0, away: false, gone: false });
    this.folk = new Folk(ctx, {
      name: 'plaza:skaters',
      centre: h.world([0, 0.2, MID]).toArray(),
      radius: 0.85,
      near: 6,
      people: CAST,
    });
    this.star = new Star(ctx, h, ice);
    this.dice = rng('plaza:skaters');
    // round and round: how far from the edge, where, how fast
    this.gent = { i: 1, d: 0.215, s: 0.4, v: 0.3, pace: 0.3, f: 0, h: null, lean: 0, scale: 1, pose: stroll };
    this.kid = { i: 2, d: 0.095, s: 1.9, v: 0.07, pace: 0.075, f: 0, h: null, lean: 0, scale: 0.66, pose: learn };
    this.wing = { i: 3, d: 0.215, s: 0.4 + round(0.2) / 2, v: 0.3, pace: 0.31, f: 0.3, h: null, lean: 0, scale: 0.97, pose: plane };
    this.all = [this.gent, this.kid, this.wing];
    for (const q of this.all) q.o = { k: 1 };
    this.fall = { step: '', u: 0, wait: 24 };
    this.q = { x: 0, z: 0, h: 0, bend: 0 };
    this.put = { x: 0, y: 0, z: 0, h: 0, lean: 0, move: null, t: 0, scale: 1, o: null };
    this.w = h.world([0, 0, 0]);
  }
  /** As if they had been here since the morning: the ice has its lines, and nobody has seen or heard it. */
  practise(seconds, step = 0.08) {
    this.alone = this.star.alone = true;
    for (let t = 0; t < seconds; t += step) {
      this.star.update(step);
      this.tumble(step);
      for (const q of this.all) this.skate(q, step, t);
    }
    this.alone = this.star.alone = false;
  }
  /** Room for somebody else on the ice, for so many seconds. */
  part(seconds) {
    this.apart = max(this.apart, seconds);
  }
  greet() {
    this.hi = 2.6;
  }
  /** Off the ice, or on it again. */
  leave() {
    const { star } = this;
    if (this.away) this.part(1);
    if (this.away !== this.gone) {
      this.gone = this.away;
      for (const q of this.all) q.bay = null;
    }
    if (this.away && star.name === 'free') {
      const p = lap(-0.1, this.bays()[3] * round(-0.1), {});
      star.play(
        'aside',
        star.aside(p.x, p.z, () => this.joy > 0),
      );
    } else if (!this.away && star.name === 'aside') star.play('free', star.free());
  }
  /** Places at the edge to stand and watch, none of them before the eyes of somebody who comes from the walk: shares of a whole round. */
  bays() {
    const R = RINK.corner - 0.055,
      q = (R * PI) / 2,
      L = 4 * (A + B) + 4 * q;
    return [
      2 * A + q * 0.75,
      2 * A + q + 2 * B + q * 0.35,
      2 * A + 2 * q + 2 * B + 0.1,
      4 * A + 2 * q + 2 * B - 0.06,
      4 * A + 2 * q + 2 * B + q * 0.7,
      4 * A + 3 * q + 4 * B + q * 0.2,
    ].map((s) => s / L);
  }
  update(dt, t) {
    const { ctx, folk, star, ice, h } = this,
      d = ctx.camera.position.distanceTo(folk.centre),
      seen = d < 9;
    this.t += dt;
    this.apart = max(0, this.apart - dt);
    this.joy = max(0, this.joy - dt);
    this.hi = max(0, this.hi - dt);
    this.leave();
    star.update(dt);
    this.tumble(dt);
    for (const q of this.all) this.skate(q, dt, t);
    // the star near by is a figure of her own, with a face
    const near = d < 4.6 && !this.off;
    if (near && !this.one) {
      const { carry, ...look } = STAR;
      this.one = puppet(ctx, { name: 'plaza-star', carry, ...look, lod: [2.4, 6] });
      ctx.scene.add(this.one.root);
    }
    const p = this.put,
      w = h.world([star.x, level(star.x, star.z) + star.air, star.z], this.w);
    if (this.one) this.one.root.visible = near;
    if (near) {
      const { root } = this.one;
      root.position.copy(w);
      root.rotation.set(0, h.at.h + star.h, star.lean, 'YXZ');
      this.one.act(star.pose, star.u, star.o);
      this.one.update(ctx.camera);
      folk.hide(0);
    } else if (this.off) folk.hide(0);
    else {
      Object.assign(p, { x: w.x, y: w.y, z: w.z, h: h.at.h + star.h, lean: star.lean, move: star.pose, t: star.u, scale: 1, o: star.o });
      folk.put(0, p);
    }
    ice.stand(0, star.x, star.z, this.off ? null : LOOKS[0]);
    folk.update();
    ice.update(dt, seen);
  }
  skate(q, dt, t) {
    const { q: at, put, h, ice } = this,
      calls = this.apart > 0,
      L = round(q.d);
    if (calls) {
      if (q.bay == null) this.settle();
      let left = ((q.bay - q.s / L + 1) % 1) * L; // a bay is a share of the round, for the round grows while they go out to the edge
      if (q.stand || left > L - 0.3) left = 0;
      q.stand = left < 0.02;
      q.v = damp(q.v, q.stand ? 0 : min(0.85, 0.1 + left * 2.2), 5, dt);
      q.d = damp(q.d, this.away && q.stand ? -0.1 : 0.055, left < 0.5 ? 3 : 0.6, dt);
      if (this.away && q.stand) q.s = q.bay * round(q.d) - q.v * dt; // straight out, over the edge
    } else {
      if (q.bay != null) {
        q.bay = null;
        q.stand = false;
      }
      q.d = damp(q.d, q === this.kid ? 0.095 : 0.215, 1.2, dt);
      // he and she stay half a round apart, more or less
      const part = q === this.gent ? 0.9 * (((this.wing.s - q.s) / L + 2) % 1) - 0.45 : 0;
      if (!q.held) q.v = damp(q.v, q.pace * (1 + 0.16 * sin(t * 0.21 + q.i * 2) + part), 2.2, dt);
    }
    const x0 = q.x ?? 0,
      z0 = q.z ?? 0;
    q.s = (q.s + q.v * dt) % L;
    lap(q.d, q.s, at);
    q.f += dt * (q === this.kid ? 0.2 + q.v * 7 : 0.12 + q.v * 1.5) * clamp(q.v * 12);
    const sway = q === this.kid ? 0 : 0.02 * sin(q.f * TAU) * clamp(q.v * 5);
    const nx = sin(at.h + PI / 2),
      nz = cos(at.h + PI / 2);
    q.x = at.x + nx * sway;
    q.z = at.z + nz * sway;
    let want = at.h;
    if (q.stand) want = Math.atan2(this.star.x * 0.5 - q.x, this.star.z * 0.5 + MID * 0.5 - q.z);
    if (q.to) want = q.to;
    q.h = q.h == null ? want : q.h + angleDelta(q.h, want) * (1 - Math.exp(-dt * (q.stand ? 5 : 10)));
    q.lean = damp(q.lean, at.bend && !q.stand ? -0.5 * q.v * q.v - 0.04 : 0, 4, dt);
    if (q.v > 0.02 && q.x !== x0) {
      if (q === this.kid)
        for (const s of [-1, 1]) ice.line(x0 + nx * 0.017 * s, z0 + nz * 0.017 * s, q.x + nx * 0.017 * s, q.z + nz * 0.017 * s, 0.2);
      else if (abs(x0 - q.x) + abs(z0 - q.z) < 0.1) ice.line(x0, z0, q.x, q.z, 0.2 + 0.26 * abs(sin(q.f * TAU)));
    }
    let move = q.act ?? q.pose,
      time = q.f;
    if (q.act) time = q.u;
    else if (q.stand) {
      move = this.joy > 0 ? (q === this.kid ? cheer : MOVES.clap) : MOVES.stand;
      time = t + q.i;
      if (q === this.kid && this.joy <= 0) move = holds;
    }
    q.o.k = q.act ? (q.k ?? 1) : clamp(q.v * 3.4);
    q.o.t = t;
    q.o.hand = q.hand ?? 0;
    q.o.hi = !q.act && this.hi > 0 ? smoothstep(0, 0.4, this.hi) * smoothstep(2.6, 2.2, this.hi) : 0;
    q.o.base = move;
    if (this.alone) return;
    const w = h.world([q.x, level(q.x, q.z), q.z], this.w);
    Object.assign(put, { x: w.x, y: w.y, z: w.z, h: h.at.h + q.h, lean: q.lean, move: greeting, t: time, scale: q.scale, o: q.o });
    this.folk.put(q.i, put);
    ice.stand(q.i, q.x, q.z, LOOKS[q.i]);
  }
  /** Everybody finds a place at the edge, the nearest one ahead that nobody else has taken. */
  settle() {
    const free = this.bays(),
      ahead = (a, b) => (((a - b) % 1) + 1) % 1;
    this.fall.step = '';
    for (const q of this.all) {
      q.act = q.held = q.to = null;
      q.stand = false;
    }
    if (this.away) {
      [this.kid.bay, this.gent.bay, this.wing.bay] = [free[1], free[2], free[4]];
      return;
    }
    this.kid.bay = 0; // he stays where he is, it was far enough to get here
    this.kid.stand = true;
    const kid = this.kid.s / round(this.kid.d),
      open = free.filter((s) => min(ahead(s, kid), ahead(kid, s)) > 0.07);
    for (const q of [this.gent, this.wing]) {
      const s = q.s / round(q.d) + 0.03;
      open.sort((a, b) => ahead(a, s) - ahead(b, s));
      q.bay = open.shift();
    }
  }
  /** The airplane comes down, and the gentleman helps it up again. */
  tumble(dt) {
    const { fall: f, wing: w, gent: g } = this;
    if (this.apart > 0) return;
    const L = round(w.d),
      gap = (((w.s - g.s) % L) + L) % L; // from him on to her
    f.wait -= dt;
    f.u += dt;
    if (!f.step) {
      if (f.wait > 0 || gap < 0.75 || gap > 1.75) return;
      f.step = 'totter';
      f.u = 0;
      w.held = true;
    }
    if (f.step === 'totter') {
      w.v = damp(w.v, 0.16, 2, dt);
      w.act = totter;
      w.u = f.u;
      w.k = smoothstep(0, 0.5, f.u);
      if (f.u > 1.25) {
        f.step = 'down';
        f.u = 0;
        w.act = sat;
        if (this.alone) return;
        const at = this.h.world([w.x, RINK.y + 0.02, w.z]).toArray();
        this.ctx.audio.play('step.snow', { at, gain: 0.5, rate: 0.7 });
        this.ctx.vapour.puff({ at, count: 5, size: 0.03, spread: 0.12, color: 'snow', seconds: 0.9, opacity: 0.45 });
      }
    } else if (f.step === 'down') {
      w.v = damp(w.v, 0, 3.2, dt);
      w.u = smoothstep(0, 0.32, f.u);
      const goal = gap - 0.165;
      g.held = goal < 0.5;
      if (g.held) g.v = damp(g.v, max(0, goal * 2), 5, dt);
      if (goal < 0.02 && f.u > 1.2) {
        f.step = 'hand';
        f.u = 0;
      } else if (f.u > 9) f.step = 'up';
    } else if (f.step === 'hand') {
      g.v = damp(g.v, 0, 8, dt);
      g.act = help;
      g.u = smoothstep(0, 0.6, f.u);
      w.hand = smoothstep(0.35, 0.95, f.u);
      if (f.u > 1.5) {
        f.step = 'up';
        f.u = 0;
      }
    } else if (f.step === 'up') {
      w.u = 1 - smoothstep(0, 0.9, f.u);
      w.hand = 1 - smoothstep(0.7, 1.3, f.u);
      if (g.act) g.u = 1 - smoothstep(0.7, 1.3, f.u);
      if (f.u > 1.35) {
        w.act = g.act = null;
        w.held = g.held = false;
        w.hand = 0;
        f.step = '';
        f.wait = 50 + 60 * this.dice();
      }
    }
  }
  dispose() {
    this.folk.dispose();
    this.one?.dispose();
  }
}
/** Whatever they are doing, with a hand up in greeting. */
function greeting(b, t, o) {
  o.base(b, t, o);
  if (o.hi > 0) {
    b.armR.rz = lerp(b.armR.rz, -2.5, o.hi);
    b.armR.rx = lerp(b.armR.rx, -0.1, o.hi);
    b.foreR.rx = lerp(b.foreR.rx, -0.3, o.hi);
    b.foreR.rz = 0.5 * sin(o.t * 9 + o.seed * 9) * o.hi;
  }
}
const holds = (b, t) => {
    learn(b, 0);
    b.head.ry = 0.3 * sin(t * 0.7);
  },
  cheer = (b, t, o) => {
    learn(b, 0);
    MOVES.cheer(b, t, { ...o, k: 0 }); // the chair stays on the ice
  };
