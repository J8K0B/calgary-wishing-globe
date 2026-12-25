import { Matrix4, Quaternion, Vector3 } from 'three';
import { angleDelta, clamp, damp, lerp, makeRng, smoothstep } from '../../../core/random.js';
import { Act, Arm, Puppet } from '../../creatures/lib/puppet.js';
import { Looks, puppet, puppetSkin } from '../../creatures/lib/skin.js';
import { ARM, BONES, HEAD } from './anatomy.js';
import { BEAR_SURFACE } from './look.js';
import { SKATE, rim } from './clothes.js';
import { settle } from './ink.js';
import { build } from './model.js';

// One of the two: a body that breathes, blinks, waddles and looks about, two paws that know a handful of gestures, and a hat that can be taken off.
// It does nothing by itself: duet.js says what it does. All lengths are those of the model (0.47 tall), whatever its scale.
//
//   walk(x, z), turn(h)      scripts: yield* bear.walk(...)
//   led                      { x, z, h, y, lean, phase, stride }: somebody else says where it stands, for the dance and on the ice
//   sit                      1: down on its seat, legs to the front
//   stand                    (x, z) => how high the floor is there, or null for the snow
//   hands(mode, i)           what a paw does: hang belly hip wave up brim shy clap talk wide angel, i 0 left 1 right, else both
//   reach(i, point)          a paw holds on to a place in the world
//   gaze(point)              where it looks; null: straight ahead
//   grab(i), don()           the hat comes along with that paw, and goes back on the head
export const WEARS = ['fur', 'wool', 'ice', 'skin', 'metal', 'cloth', 'paint'];
const HANG = [0.15, 0.15, 0.028],
  SIDES = ['L', 'R'],
  /** What comes in pairs, by the names of its bones: PAIRS[0].leg is 'legL'. */
  PAIRS = SIDES.map((s) =>
    Object.fromEntries(['leg', 'foot', 'arm', 'eye', 'lid', 'under', 'cheek', 'brow', 'ear'].map((n) => [n, n + s])),
  ),
  OUT = [1, -0.4, 0], // where an elbow points
  STEP = 0.066, // the length of a step
  FALL = 6.5,
  v1 = new Vector3(),
  v2 = new Vector3(),
  v3 = new Vector3(),
  q1 = new Quaternion(),
  m1 = new Matrix4(),
  m2 = new Matrix4(),
  { sin, cos, abs, max, min, PI } = Math;

/** The gestures. a: the arm, seen as the left one; b: the bear; w: seconds since it began; i: which. Each says where the wrist goes, where the fingers point and where the palm looks. */
const HANDS = {
  hang(a, b, w, i) {
    const s = sin(b.phase) * (i ? 1 : -1) * b.stride;
    a.to(HANG[0] + 0.006 * b.stride, HANG[1] + 0.004 * sin(b.t * 0.9 + i), HANG[2] + 0.05 * s, 0.05, -1, 0.3 + 0.5 * s, -1, 0, 0.12, 9);
    a.out();
  },
  belly(a, b, w, i) {
    a.to(0.092, 0.166 + 0.003 * sin(b.t * 1.7), 0.086, -0.8, -0.12 - 0.1 * i, 0.5, -0.4, 0, -1, 8);
    a.out(1, -0.2, -0.2);
  },
  hip(a) {
    a.to(0.137, 0.168, 0.036, -0.7, -0.5, 0.35, -0.6, 0, -0.8, 8);
    a.out(1, 0.1, -0.5);
  },
  wave(a, b, w) {
    const s = sin(w * (b.ctx.calm ? 5.5 : 10.5)) * smoothstep(0.05, 0.3, w);
    a.to(0.167 + 0.017 * s, 0.349, 0.034, 0.2 + 0.5 * s, 1, 0.1, -0.12, 0, 1, 15);
    a.out(1, -0.6, -0.1);
  },
  up(a, b, w, i) {
    a.to(0.158, 0.362 + 0.006 * sin(w * 9 + i), 0.02, 0.28, 1, 0.12, -0.35, 0, 1, 14);
    a.out(1, -0.4, -0.2);
  },
  /** The paw at the side of the brim. */
  brim(a) {
    a.to(0.146, 0.378, 0.03, -0.1, 1, -0.05, -1, 0.1, 0.1, 13);
    a.out(1, -0.3, 0.2);
  },
  /** Lifted off, held over the head. */
  hatUp(a, b, w) {
    a.to(0.156 + 0.008 * sin(w * 7), 0.386, 0.03, 0.12 + 0.12 * sin(w * 7), 1, 0.05, -1, 0.1, 0.1, 12);
    a.out(1, -0.3, 0.2);
  },
  /** Swept aside with the hat in it. */
  sweep(a) {
    a.to(0.196, 0.238, 0.062, 0.93, 0.12, 0.34, 0, -0.3, 1, 9);
    a.out(0.4, -1, -0.3);
  },
  /** From there back up, round the outside: the brim is wide, and so is the face. */
  hatOut(a) {
    a.to(0.236, 0.332, 0.0, 0.8, 0.6, 0.02, -0.5, 0.55, 0.65, 11);
    a.out(0.6, -0.8, -0.2);
  },
  shy(a) {
    a.to(0.056, 0.296, 0.114, -0.75, 0.55, 0.1, -0.2, 0.1, -1, 11);
    a.out(1, -0.3, 0.1);
  },
  clap(a, b, w) {
    const s = 0.5 + 0.5 * cos(w * 15);
    a.to(0.03 + 0.045 * s, 0.262, 0.118, -0.18, 0.72, 0.5, -1, 0, 0, 24);
    a.out(1, -0.4, 0);
  },
  talk(a, b, w, i) {
    a.to(0.136 + 0.012 * sin(w * 3.1 + i), 0.232 + 0.02 * sin(w * 4.3 + i * 2), 0.076, 0.35, 0.35, 0.9, -0.25, 0.9, 0.2, 9);
    a.out(1, -0.5, -0.4);
  },
  wide(a) {
    a.to(0.205, 0.262, 0.03, 0.95, 0.1, 0.25, 0, -0.2, 1, 11);
    a.out(0.4, -1, -0.3);
  },
  /** For balance, on the ice. */
  row(a, b, w, i) {
    const q = w * 13 + i * PI;
    a.to(0.185 + 0.012 * cos(q), 0.27 + 0.05 * sin(q), 0.02 + 0.04 * cos(q), 0.9, 0.5 * sin(q), 0.2, 0, -1, 0.2, 18);
    a.out(0.5, -1, -0.3);
  },
  /** Lying on its back: from the side of the body up to the ears and down again. */
  angel(a, b) {
    const e = lerp(-1.02, 0.92, b.sweep),
      x = cos(e),
      y = sin(e);
    a.to(0.084 + 0.122 * x, 0.262 + 0.122 * y, -0.034, x, y, 0, 0, 0, 1, 16);
    a.out(-y, x, -0.6);
  },
  reach(a, b, w, i) {
    const o = b.holds[i];
    v3.copy(o.at).applyMatrix4(b.back);
    a.goal.copy(v3);
    a.fingers.copy(o.f);
    a.palm.copy(o.p);
    a.quick = 20;
    a.out(o.out[0], o.out[1], o.out[2]);
  },
};
const RAISED = { sweep: 0.5, wave: 1, up: 1, brim: 1, hatUp: 1, hatOut: 0.8, shy: 0.4, clap: 0.35, wide: 0.6, row: 0.6 },
  LARGE = { sweep: 1.16, wave: 1.14, up: 1.16, brim: 1.24, hatUp: 1.3, hatOut: 1.24, shy: 1.06, reach: 1.12 }; // short arms grow a little when they want something

export class Bear {
  constructor(ctx, who, { scale = 1, seed = 1 } = {}) {
    this.ctx = ctx;
    this.who = who;
    this.she = who === 'hidy';
    this.scale = scale;
    this.r = makeRng(seed);
    this.looks = new Looks();
    this.skin = puppetSkin(ctx, this.looks, { name: 'bears', wears: WEARS, surface: BEAR_SURFACE });
    for (const d of [0, 1]) {
      const g = ctx.works?.take(who, d);
      if (g) ctx.works.shelf.set(`${who}:${d}`, settle(ctx, g)); // and back for the rig
    }
    this.a = puppet(ctx, { name: who, bones: BONES, build: (k, B) => build(ctx, k, B, who), lod: [2.7, 7], shadowDetail: 1 }, this.skin, {
      scale,
    });
    this.root = this.a.root;
    this.root.rotation.order = 'YXZ';
    const p = (this.p = new Puppet(this.a));
    p.tune(['hips', 'belly', 'chest'], 11, 0.75)
      .tune('head', 12, 0.8)
      .tune(['earL', 'earR'], 24, 0.34)
      .tune(['eyeL', 'eyeR', 'lidL', 'lidR', 'underL', 'underR'], 34)
      .tune(['cheekL', 'cheekR', 'jaw', 'browL', 'browR'], 18)
      .tune(['skirtF', 'skirtB', 'skirtL', 'skirtR'], 10, 0.3)
      .tune(['scarf', 'bloom'], 13, 0.28)
      .tune('tail', 14, 0.35)
      .tune('hat', 16, 0.42)
      .tune(['legL', 'legR', 'footL', 'footR'], 26);
    p.set('head', { s: HEAD.size, y: HEAD.drop });
    for (const s of SIDES) p.set(`skate${s}`, { s: 0.001 });
    this.arms = [new Arm(this.a, 1, ARM, HANG), new Arm(this.a, -1, ARM, HANG)];
    this.length = [this.arms[0].l1, this.arms[0].l2];
    this.hand = [0, 1].map(() => ({ mode: 'hang', w: 0, was: 'hang' }));
    this.holds = [0, 1].map((i) => ({ at: new Vector3(), f: new Vector3(), p: new Vector3(), out: [1, -0.4, 0], i }));
    this.back = new Matrix4(); // from the world into the space of the model
    this.act = new Act();
    this.t = 100 * this.r();
    // where it is, and how it stands
    this.x = this.z = this.h = this.goalH = 0;
    this.y = this.vy = this.vh = this.v = this.phase = this.stride = 0;
    this.lie = this.lying = this.sweep = this.lean = this.tip = this.air = this.sit = this.seat = 0; // lying: 0 stands, 1 on its back; tip: leans forward
    this.stand = null;
    this.ground = -3.16;
    this.shoe = 0; // how high skates lift it
    this.size = [1, 1]; // of the arms
    this.to = this.led = null;
    this.steps = true; // leaves prints
    // its face
    this.look = null;
    this.eye = { yaw: 0, pitch: 0, ex: 0, ey: 0, dx: 0, dy: 0, next: 1, amt: 1 };
    this.mood = { grin: 0.15, open: 0, wide: 0, squint: 0, brow: 0, tilt: 0, nod: 0, shut: 0 };
    this.now = { ...this.mood };
    this.blink = { next: 1 + 3 * this.r(), t: 1 };
    this.talking = 0;
    this.puffs = 3 + 4 * this.r();
    this.near = 99;
    // the hat: k 0 on the head .. 1 where `on` holds it
    this.hat = { k: 0, to: 0, on: null, grip: new Matrix4(), slip: new Vector3(), hop: 0, quick: 9 };
  }
  // ---- what a script may ask for
  put(x, z, h) {
    this.x = x;
    this.z = z;
    this.h = this.goalH = h;
    this.to = null;
  }
  *walk(x, z, { speed = 0.23, back = false, h = null } = {}) {
    this.to = { x, z, speed, back };
    const from = this.t;
    yield () => !this.to || this.t - from > 14;
    this.to = null;
    if (h != null) yield* this.turn(h);
  }
  *turn(h) {
    this.goalH = h;
    yield () => abs(angleDelta(this.h, this.goalH)) < 0.07;
  }
  /** For so many seconds, every frame: fn(how much of it is over). */
  *over(seconds, fn) {
    const from = this.t;
    for (;;) {
      const u = clamp((this.t - from) / seconds);
      fn(u);
      if (u >= 1) return;
      yield;
    }
  }
  /** Toward a point in the world. */
  face(x, z) {
    this.goalH = Math.atan2(x - this.x, z - this.z);
  }
  hands(mode, i = 2) {
    for (let n = 0; n < 2; n++) {
      const H = this.hand[n];
      if ((i < 2 && n !== i) || H.mode === mode) continue;
      H.was = H.mode;
      H.mode = mode;
      H.w = 0;
    }
  }
  /** Hold on to a place in the world; f, p: fingers and palm, as for the left paw. */
  reach(i, at, f, p, out = OUT) {
    const o = this.holds[i],
      s = i ? -1 : 1;
    o.at.copy(at);
    o.f.set(f[0] * s, f[1], f[2]);
    o.p.set(p[0] * s, p[1], p[2]);
    o.out = out;
    this.hands('reach', i);
  }
  gaze(point) {
    this.look = point;
  }
  feel(o) {
    Object.assign(this.mood, o);
  }
  jump(power = 1) {
    if (this.y < 0.004) this.vy = power;
  }
  grab(i) {
    const { hat, a } = this,
      on = a.bones[`hand${SIDES[i]}`];
    this.root.updateMatrixWorld(true);
    hat.on = on;
    hat.grip.copy(on.matrixWorld).invert().multiply(a.bones.hat.matrixWorld);
    hat.k = hat.to = 1;
    hat.quick = 60;
    // the brim slides into the paw
    v1.set(...rim(this.who, i ? -1 : 1)).applyMatrix4(hat.grip);
    hat.slip.set(i ? 0.01 : -0.01, -0.034, 0.012).sub(v1);
  }
  /** It hops to that place of the model at rest and stays with its bone. */
  hatTo(bone, x, y, z, rx = 0, quick = 5) {
    const { hat, a } = this,
      r = BONES[bone][1];
    hat.on = a.bones[bone];
    hat.grip.makeRotationX(rx).setPosition(x - r[0], y - r[1], z - r[2]);
    hat.slip.set(0, 0, 0);
    hat.k = 0;
    hat.to = 1;
    hat.hop = 0.09;
    hat.quick = quick;
  }
  don(quick = 14) {
    this.hat.to = 0;
    this.hat.quick = quick;
    this.hat.hop = quick < 9 ? 0.1 : 0;
  }
  skates(on) {
    for (const s of SIDES) this.p.goal(`skate${s}`, { s: on ? 1 : 0.001 });
    this.skating = on;
  }
  /** Where its eyes are, in the world. */
  eyes(out) {
    return out.set(0, 0.4, 0.07).applyMatrix4(this.root.matrixWorld);
  }
  /** How high that paw is. */
  raised(i) {
    return RAISED[this.hand[i].mode] || 0;
  }
  // ---- every frame
  update(dt) {
    const { p, a, ctx, root, r, now, mood } = this,
      calm = ctx.calm ? 0.5 : 1;
    this.t += dt;
    const { t } = this;
    this.act.step(dt);
    this.travel(dt);
    for (const n in now) now[n] = damp(now[n], mood[n], n === 'open' ? 16 : 7, dt);

    // ---- the body
    const st = this.stride,
      f = this.phase,
      lift = cos(f),
      breath = sin(t * 1.55),
      sway = (1 - st) * (1 - this.lie) * calm,
      shift = sway * (sin(t * 0.37 + 1) + 0.6 * sin(t * 0.83)) * 0.03,
      roll = -0.1 * lift * st + shift - 0.05 * (this.raised(0) - this.raised(1)) * (1 - this.lie) + this.lean;
    p.aim('hips', 'rz', roll);
    p.aim('hips', 'x', -0.12 * (roll - this.lean));
    p.aim('hips', 'y', 0.007 * abs(sin(f)) * st - 0.004 * st);
    p.aim('hips', 'ry', 0.13 * sin(f) * st);
    p.aim('hips', 'rx', this.tip);
    p.aim('chest', 'ry', -0.16 * sin(f) * st + 0.2 * this.eye.yaw);
    p.aim('chest', 'rx', 0.25 * this.tip + 0.02 * st);
    p.aim('chest', 'rz', -0.5 * (roll - this.lean) - 0.05 * now.tilt);
    p.add('belly', 'sx', 0.011 * breath + 0.02 * now.open);
    p.add('belly', 'sz', 0.016 * breath + 0.025 * now.open);
    p.add('chest', 'sx', 0.008 * breath);
    p.add('chest', 'y', 0.0012 * breath);
    for (let i = 0; i < 2; i++) {
      const n = PAIRS[i],
        q = i ? -1 : 1,
        up = max(0, -lift * q) * st,
        spread = this.lie * lerp(0.03, 0.34, this.sweep) * q,
        raised = this.raised(i);
      p.aim(
        n.leg,
        'rx',
        0.56 * sin(f) * q * st - 1.24 * this.seat - this.tip * 0.9 - (this.skating ? 0.1 * q * sin(f) : 0) - this.air * 0.35 * q,
      );
      p.aim(n.leg, 'rz', -0.85 * roll * (1 - this.lie) + spread + (this.skating ? 0.06 * q : 0) + 0.24 * q * this.seat);
      p.aim(n.leg, 'y', 0.017 * up);
      p.aim(n.foot, 'rx', -0.36 * sin(f) * q * st - 0.45 * up + this.air * 0.5 - 0.15 * this.lie);
      p.aim(n.foot, 'ry', 0.1 * q + this.lie * 0.25 * q);
      p.aim(n.arm, 'y', 0.014 * raised);
      p.aim(n.arm, 'x', 0.004 * raised * q);
    }
    this.cloth(dt, f, st);
    this.expression(dt, t, breath, st);
    p.step(dt);

    // ---- into the world
    const down = this.lie * PI * 0.5;
    root.position.set(this.x, this.ground + this.y + (0.079 * sin(down) - 0.047 * this.seat) * this.scale, this.z);
    root.rotation.set(-down, this.h, 0);
    root.updateMatrixWorld(true);
    this.back.copy(root.matrixWorld).invert();
    for (let i = 0; i < 2; i++) {
      const H = this.hand[i],
        arm = this.arms[i];
      H.w += dt;
      HANDS[H.mode](arm, this, H.w, i);
      const size = (this.size[i] = damp(this.size[i], LARGE[H.mode] || 1, 9, dt));
      arm.b[0].scale.setScalar(size);
      arm.l1 = this.length[0] * size;
      arm.l2 = this.length[1] * size;
      arm.step(dt, this.back);
    }
    this.carry(dt);
    a.update(ctx.camera);
    this.puffs -= dt;
    if (this.puffs < 0 && this.near < 3.4 && !this.led && this.stride < 0.1 && abs(this.vh) < 0.3) {
      // one sees that it is cold. Beside the snout, never before the eyes, and not while it moves, for it would walk into its own breath
      this.puffs = r() * 5 + (this.talking > 0 ? 0.7 : 3.4);
      v1.set(r() < 0.5 ? 0.045 : -0.045, -0.018, 0.13).applyMatrix4(a.bones.head.matrixWorld);
      ctx.vapour.puff({
        at: [v1.x, v1.y, v1.z],
        count: 3,
        size: 0.026,
        spread: 0.055,
        color: 'snow',
        seconds: 1.5,
        opacity: 0.12,
      });
    }
  }
  travel(dt) {
    const { to, led, ctx } = this;
    let turn = angleDelta(this.h, this.goalH),
      step = 0;
    if (led) {
      this.vh = damp(this.vh, angleDelta(this.h, led.h) / max(dt, 1e-3), 14, dt);
      this.x = led.x;
      this.z = led.z;
      this.h = this.goalH = led.h;
      this.phase = led.phase;
      this.stride = led.stride;
      this.lean = damp(this.lean, led.lean || 0, 9, dt);
      this.v = 0;
    } else {
      this.lean = damp(this.lean, 0, 5, dt);
      if (to) {
        const dx = to.x - this.x,
          dz = to.z - this.z,
          d = Math.hypot(dx, dz),
          way = Math.atan2(dx, dz) + (to.back ? PI : 0);
        if (d > 0.05) this.goalH = way;
        turn = angleDelta(this.h, this.goalH);
        this.v = damp(this.v, to.speed * clamp(d / 0.09, 0.3, 1) * max(0, cos(turn)) ** 2, 9, dt);
        step = min(d, this.v * dt);
        if (d < 0.008) this.to = null;
        else {
          this.x += (dx / d) * step;
          this.z += (dz / d) * step;
        }
      } else this.v = damp(this.v, 0, 12, dt);
      this.vh = damp(this.vh, clamp(turn * 4.6, -2.7, 2.7), 11, dt);
      this.h += this.vh * dt;
      const go = clamp(this.v / 0.15 + (abs(this.vh) > 0.25 ? abs(this.vh) * 0.3 : 0), 0, 1),
        before = cos(this.phase);
      this.phase += ((step / (STEP * this.scale)) * (to?.back ? -1 : 1) + abs(this.vh) * dt * 0.8) * PI;
      this.stride = damp(this.stride, go, go > this.stride ? 11 : 6, dt);
      const after = cos(this.phase);
      if (this.steps && !this.swept && this.stride > 0.3 && before * after < 0) this.print(after > 0 ? 1 : -1);
    }
    // off the ground
    if (this.vy || this.y > 0) {
      this.vy -= FALL * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.p.kick('hips', 'y', this.vy * 0.05);
        this.p.kick('belly', 'sy', this.vy * 0.8);
        this.p.kick('hat', 'y', -this.vy * 0.12);
        if (this.vy < -0.5) ctx.snow.burst({ at: [this.x, this.ground + 0.02, this.z], power: 0.1, radius: 0.16 });
        this.y = this.vy = 0;
      }
    }
    this.air = damp(this.air, this.y > 0.004 ? 1 : 0, 16, dt);
    this.lie = damp(this.lie, this.lying, 60, dt);
    this.seat = damp(this.seat, this.sit, this.sit ? 17 : 9, dt);
    const floor = led?.y ?? this.stand?.(this.x, this.z),
      y = floor ?? ctx.terrain.heightAt(this.x, this.z);
    this.swept = floor != null;
    this.ground =
      (this.stand ? damp(this.ground - this.shoe, y, 22, dt) : y) +
      (this.shoe = damp(this.shoe, this.skating ? SKATE * this.scale : 0, 12, dt));
  }
  print(s) {
    const c = cos(this.h),
      n = sin(this.h),
      x = 0.058 * s * this.scale,
      z = 0.01 * this.scale;
    this.ctx.snow.stamp({
      x: this.x + x * c + z * n,
      z: this.z - x * n + z * c,
      r: 0.043 * this.scale,
      depth: 0.55,
      h: this.h,
      shape: 'paw',
      side: s,
    });
    if (this.near < 3.5) this.ctx.audio.play('step.snow', { at: [this.x, this.ground, this.z], gain: 0.16, rate: this.she ? 1.25 : 1.05 });
  }
  /** Skirt, kerchief, tail: they come after. */
  cloth(dt, f, st) {
    const { p, now } = this,
      spin = min(0.62, 0.052 * this.vh * this.vh),
      fall = clamp(-this.vy * 0.5, -0.2, 0.5) * this.air,
      sw = 0.11 * cos(f) * st,
      fwd = 0.13 * sin(f * 2) * st,
      flat = this.lie;
    if (this.she) {
      p.aim('skirtF', 'rx', -spin - fall + fwd * 0.5 - 0.05 * st + 0.4 * this.tip + flat * 0.42 - 0.95 * this.seat); // on her back it lies over her knees
      p.aim('skirtB', 'rx', spin + fall + fwd * 0.5 + 0.05 * st + 0.7 * this.tip - flat * 0.55 + 0.5 * this.seat);
      p.aim('skirtL', 'rz', spin + fall + sw + flat * 0.3);
      p.aim('skirtR', 'rz', -spin - fall + sw - flat * 0.3);
      p.aim('bloom', 'rz', 0.12 * sin(this.t * 1.9) * (0.3 + st));
    }
    p.aim('scarf', 'rx', -0.18 * st * abs(sin(f)) - 0.2 * this.tip);
    p.aim('scarf', 'rz', 0.12 * cos(f) * st);
    p.aim('tail', 'ry', 0.5 * sin(this.t * 11) * clamp(now.grin - 0.55) * 1.8);
    p.aim('hat', 'rx', -0.05 * st * sin(f * 2) + 0.1 * now.wide);
  }
  /** Eyes, lids, brows, cheeks, mouth, ears, and where the head turns. */
  expression(dt, t, breath, st) {
    const { p, r, now, eye, blink } = this,
      { look } = this;
    let yaw = 0,
      pitch = 0,
      amt = 0;
    if (look) {
      // into the space of the model, seen from between the eyes
      v1.copy(look).applyMatrix4(this.back);
      v1.y -= 0.4;
      yaw = Math.atan2(v1.x, v1.z);
      pitch = Math.atan2(v1.y, Math.hypot(v1.x, v1.z));
      amt = abs(yaw) < 2.1 ? 1 : 0;
      if (this.lie > 0.5) amt = v1.z > -0.1 ? 1 : 0;
    }
    eye.amt = damp(eye.amt, amt, 5, dt);
    yaw = clamp(yaw, -1.25, 1.25) * eye.amt;
    pitch = clamp(pitch, -0.6, 0.75) * eye.amt;
    eye.yaw = damp(eye.yaw, yaw, 5.2, dt); // the head comes after the eyes
    eye.pitch = damp(eye.pitch, pitch, 5.2, dt);
    const bow = this.tip * 1.05;
    p.aim('head', 'ry', 0.68 * eye.yaw - 0.03 * sin(this.phase) * st);
    p.aim('head', 'rx', -0.72 * eye.pitch + now.nod + bow * 0.2 + 0.012 * breath);
    p.aim('head', 'rz', now.tilt + 0.05 * cos(this.phase) * st + 0.02 * sin(t * 0.61));
    if ((eye.next -= dt) < 0) {
      eye.next = 0.7 + 2.4 * r();
      const near = this.near < 2 ? 0.5 : 1;
      eye.dx = (r() - 0.5) * 0.2 * near;
      eye.dy = (r() - 0.5) * 0.12 * near;
    }
    const ex = clamp(yaw - 0.88 * eye.yaw + eye.dx, -0.5, 0.5),
      ey = clamp(pitch - 0.72 * eye.pitch + eye.dy, -0.34, 0.34);
    // lids
    blink.next -= dt;
    if (blink.next < 0) {
      blink.next = r() < 0.16 ? 0.26 : 1.7 + 3.9 * r();
      blink.t = 0;
    }
    blink.t += dt;
    const shut = max(blink.t < 0.17 ? sin((blink.t / 0.17) * PI) ** 0.7 : 0, now.shut || 0),
      joy = smoothstep(0.55, 1, now.grin),
      sq = clamp(now.squint);
    for (let i = 0; i < 2; i++) {
      const n = PAIRS[i],
        q = i ? -1 : 1,
        close = this.wink === i ? 1 : shut;
      p.aim(n.eye, 'ry', ex - 0.13 * q);
      p.aim(n.eye, 'rx', -ey);
      p.aim(n.lid, 'rx', lerp(0.5 * sq - 0.24 * now.wide - 0.25 * ey - 0.08, 1.16, close));
      p.aim(n.under, 'rx', -0.44 * sq - 0.24 * joy + 0.16 * now.wide - 0.1 * close - 0.22 * ey);
      p.aim(n.cheek, 'x', 0.0035 * now.grin * q);
      p.aim(n.cheek, 'y', 0.0072 * now.grin - 0.003 * max(0, -now.grin));
      p.aim(n.cheek, 'z', 0.002 * now.grin);
      p.aim(n.brow, 'y', 0.006 * now.brow + 0.004 * now.wide);
      p.aim(n.brow, 'rz', (-0.35 * now.brow + 0.25 * max(0, -now.brow)) * q);
      p.aim(n.ear, 'rz', (0.1 * now.wide - 0.25 * max(0, -now.brow)) * q);
      if (r() < dt * 0.09) p.kick(n.ear, 'rz', (r() - 0.5) * 9);
    }
    // it says something
    let open = now.open;
    if (this.talking > 0) {
      this.talking -= dt;
      open = max(open, 0.18 + 0.5 * abs(sin(t * 11) * sin(t * 6.3 + 1)));
    }
    p.aim('jaw', 'rx', 0.42 * open);
    p.aim('jaw', 'y', -0.0035 * open);
  }
  /** The hat, when it is not on the head. */
  carry(dt) {
    const { hat, a } = this;
    if (hat.k < 1e-3 && !hat.to) {
      hat.k = 0;
      return;
    }
    hat.k = hat.to ? min(1, hat.k + (1.02 - hat.k * 0.3) * hat.quick * 0.5 * dt) : max(0, hat.k - (0.3 + hat.k) * hat.quick * 0.5 * dt);
    if (!hat.on) return;
    if (hat.to && hat.slip.lengthSq() > 1e-9) {
      const q = 1 - Math.exp(-9 * dt);
      for (let i = 0; i < 3; i++) hat.grip.elements[12 + i] += hat.slip.getComponent(i) * q;
      hat.slip.multiplyScalar(1 - q);
    }
    a.bones.hips.updateMatrixWorld(true);
    m1.multiplyMatrices(hat.on.matrixWorld, hat.grip);
    m2.copy(a.bones.head.matrixWorld).invert().multiply(m1).decompose(v1, q1, v2);
    const b = a.bones.hat,
      k = smoothstep(0, 1, hat.k);
    v1.y += hat.hop * sin(hat.k * PI);
    b.position.lerp(v1, k);
    b.quaternion.slerp(q1, k);
    if (!hat.to && hat.k === 0) hat.on = null;
  }
  show(on) {
    this.a.show(on);
  }
  dispose() {
    this.act.stop();
    this.a.dispose();
    this.skin.dispose();
  }
}
