import { Group, Matrix4, Mesh, Vector3 } from 'three';
import { Kit } from '../../core/kit.js';
import { makeRig } from '../../core/rig.js';
import { extend } from '../../core/services.js';
import { ANCHORS } from '../../core/layout.js';
import { angleDelta, clamp, damp, lerp, makeRng, smoothstep as ss } from '../../core/random.js';
import { H, HORSE_BONES, SEAT, buildHorse, dropHorse, stand } from './beasts/horse.js';
import { HORSE, bow, munch, nicker, paw, rest, snort, stroked, toss } from './beasts/horse-moves.js';
import { Quad } from './beasts/quad.js';
import { Paths } from './lib/path.js';
import { done, play } from './lib/task.js';

// Toonie, the bay mare at the hitching rail. Nobody has tied her up. She stands there because that is where people bring carrots.
// ctx.horse: present, at, heading, busy, bow(toward), trot(points), home(), back(), look(at | null), nicker(), and
//   perch(out)   the seat of her saddle in the world, for a pancake that has nowhere else to go
//   self         the animal itself (beasts/quad.js)
// Once a day she lies down and rolls in the snow, saddle and all.
const A = ANCHORS.horse,
  { PI, sin, cos, abs, atan2, sqrt } = Math,
  NOSE = stand(H(0.262, 0.006)),
  BREATH = stand(H(0.287, -0.004)),
  LIPS = stand(H(0.272, -0.03)),
  CHEST = stand([0, 0.56, 0.14]),
  POLL = stand([0, 0.84, 0.32]),
  BARREL = stand([0, 0.462, 0])[1],
  SADDLE = stand(SEAT),
  UP = new Vector3(0, 1, 0),
  m = new Matrix4(),
  f = new Matrix4(),
  v = new Vector3(),
  w = new Vector3();

class Horse {
  constructor(ctx, body) {
    this.ctx = ctx;
    this.b = body;
    this.r = makeRng('horse-mind');
    this.present = true;
    this.busy = 0;
    this.next = 3;
    this.breath = 0;
    this.lying = 0.3; //      how much snow lies on her
    this.seen = 0;
    this.taps = 0;
    this.after = [];
    this.roll = null;
    this.paths = new Paths(ctx);
    this.warp = new Group(); // turns her over when she rolls
    this.warp.name = 'horse';
    this.warp.matrixAutoUpdate = false;
    this.warp.add(body.root);
    ctx.scene.add(this.warp);
    this.solid = { type: 'cyl', at: [0, 0, 0], r: 0.16, h0: 0, h1: 0.6, moves: true };
    this.unsolid = null;
    this.touch = ctx.touch.add({
      id: 'horse',
      name: 'Toonie',
      meaning: 'Two white socks, and no change given. She takes carrots.',
      at: [A.x, 0, A.z],
      r: 0.3,
      order: 40,
      focus: { dist: 1.35, az: -0.5, el: 0.12 },
      enabled: () => this.present && !this.roll,
      act: () => this.greet(),
    });
    this.treat = carrot(ctx);
    body.place(A.x, A.z, A.h);
    this.stand(true);
  }
  stand(on) {
    this.present = on;
    this.b.root.visible = on;
    this.b.looks.a.set(this.lying, 0, 0, 0);
    if (on && !this.unsolid) this.unsolid = this.ctx.colliders.add(this.solid);
    if (!on && this.unsolid) {
      this.unsolid();
      this.unsolid = null;
    }
    this.warp.matrix.identity();
    this.warp.matrixWorldNeedsUpdate = true;
  }
  /** She has been standing here since the morning, and the snow shows it. */
  tread(n = 26) {
    const { ctx, b, r } = this,
      press = (x, z, h, side, depth) => ctx.snow.stamp({ x, z, r: 0.032, depth, h, shape: 'hoof', side, cloven: false });
    for (let i = 0; i < n; i++) {
      const a = r() * 2 * PI,
        d = 0.06 + 0.3 * sqrt(r()),
        p = sin(a) * d * 0.7,
        q = cos(a) * d;
      press(
        b.x + p * cos(b.h) + q * sin(b.h),
        b.z - p * sin(b.h) + q * cos(b.h),
        b.h + r.range(-0.5, 0.5),
        i % 2 ? 1 : -1,
        r.range(0.45, 0.85),
      );
    }
    for (const l of b.legs) press(l.at.x, l.at.z, l.yaw, l.side, 1);
  }
  later(s, fn) {
    this.after.push([s, fn]);
  }
  nose(p = NOSE) {
    return this.b.spot('head', p, []);
  }
  hear(at, seconds = 2) {
    this.b.heard = { x: at[0], z: at[2], t: seconds / 2 };
  }

  // ---- what she does when somebody asks ----------------------------------------------------------------
  /** The first touch is worth a carrot; the next one a stroke over the nose; every fourth she has had enough and shakes. */
  greet() {
    const { ctx, b } = this;
    if (b.busy('bow') || b.path.length || this.treat.on) return void this.nicker();
    this.taps = this.seen < 9 ? this.taps + 1 : 1;
    this.seen = 0;
    b.want.graze = 0;
    this.next = 7;
    b.target = ctx.camera.position;
    if (this.taps % 4 === 0) return void this.shakeOff();
    if (this.taps % 2) return void this.carrot();
    stroked(b).then((ok) => {
      if (ok && this.r() < 0.5) this.puff(8, 0.034);
    });
    this.later(0.12, () => this.nicker(true));
  }
  carrot() {
    const { ctx, b, treat } = this,
      c = ctx.camera.position,
      from = v.copy(c).sub(w.fromArray(b.at)).setY(0).normalize();
    this.nicker(true);
    this.gazing = 7;
    this.mind = 'you';
    // it comes from where the visitor stands, a little to the side of her nose
    treat.offer(from, () => {
      munch(b, {
        bites: 4,
        bite: (i) => {
          treat.bite(i);
          ctx.audio.play('step.snow', { at: this.nose(), gain: 0.5, rate: 2.1 - 0.12 * i, caption: i ? undefined : 'Crunching' });
        },
      }).then(() => {
        treat.gone();
        this.puff(5, 0.03);
        if (this.r() < 0.5) paw(b, { times: 2, side: 1, scrape: (l) => this.scrape(l) });
      });
    });
  }
  scrape(l) {
    const { ctx, b } = this;
    if (b.near > 9) return;
    const at = [l.at.x + sin(b.h) * 0.04, l.at.y + 0.01, l.at.z + cos(b.h) * 0.04];
    ctx.snow.burst({ at, power: 0.05, radius: 0.05 });
    ctx.snow.stamp({ x: at[0], z: at[2], r: 0.034, depth: 0.9, h: b.h, shape: 'hoof', side: l.side, cloven: false });
    ctx.audio.play('step.snow', { at, gain: 0.45, rate: 0.62 });
  }
  nicker(soft = false) {
    const { b } = this;
    if (!this.present) return done(false);
    this.ctx.audio.play('horse.nicker', { at: this.nose(), gain: soft ? 0.5 : 0.8, caption: 'Toonie nickers' });
    this.later(0.25, () => this.puff(5, 0.03));
    return nicker(b);
  }
  puff(n, size) {
    if (this.b.near < 7 && !this.ctx.calm) this.ctx.vapour.puff({ at: this.nose(BREATH), count: n, size, spread: 0.032, seconds: 1.4 });
  }
  shakeOff() {
    const { ctx, b } = this;
    toss(b);
    ctx.audio.play('creak', { at: this.nose(), gain: 0.3, rate: 1.3 });
    if (this.lying > 0.12) {
      ctx.snow.burst({ at: b.spot('neck2', POLL, []), power: 0.08 + 0.2 * this.lying, radius: 0.13 });
      this.lying *= 0.25;
    }
  }
  /** A deep bow toward a point [x, y, z] or [x, z]. Resolves when she stands again. */
  bow(toward) {
    const { b } = this,
      self = this;
    if (!this.present) return done(false);
    this.rise();
    this.busy++;
    b.want.graze = 0;
    b.target = null;
    b.look = 0;
    return play(function* () {
      if (toward) {
        const z = toward.length > 2 ? toward[2] : toward[1],
          h = atan2(toward[0] - b.x, z - b.z);
        if (abs(angleDelta(b.h, h)) > 0.12) yield b.turn(h);
      }
      self.later(1.0, () => self.ctx.audio.play('creak', { at: self.nose(), gain: 0.3 }));
      const ok = yield bow(b);
      self.puff(6, 0.034);
      self.busy--;
      b.look = 1;
      return ok;
    });
  }
  /** Trot along world points; resolves on arrival. The way round obstacles is her own business when only one point is given. */
  trot(points, o = {}) {
    const { b } = this;
    if (!this.present) return done(false);
    this.rise();
    if (!Array.isArray(points?.[0])) points = points ? [points] : [[A.x, A.z]];
    points = points.map((p) => (p.length > 2 ? [p[0], p[2]] : p));
    if (points.length === 1) points = this.paths.find(b.x, b.z, ...points[0]) || points;
    this.busy++;
    b.want.graze = 0;
    b.target = null;
    return b.follow(points, { run: true, ...o }).then((ok) => {
      this.busy--;
      return ok;
    });
  }
  home() {
    return this.trot([[A.x, A.z]], { face: A.h });
  }
  /** Time was turned back, or a rehearsal is over: she stands at her rail again. */
  back() {
    const { b } = this;
    this.rise();
    this.lying = 0.3;
    b.place(A.x, A.z, A.h);
    this.stand(true);
    this.fade = 1;
  }

  // ---- the daily roll in the snow ----------------------------------------------------------------------
  /** Down on her knees, over on her back, all four in the air, and up again with a good shake. */
  wallow() {
    const { ctx, b } = this;
    if (this.roll || this.busy || !this.present) return;
    b.want.graze = 0;
    b.target = null;
    b.look = 0;
    this.gazing = 20;
    this.mind = 'none';
    this.roll = { t: 0, side: this.r() < 0.5 ? 1 : -1, puffs: 0, down: 0, turn: 0, flail: 0 };
    paw(b, { times: 2, side: 1, scrape: (l) => this.scrape(l) });
    if (b.near < 9) ctx.audio.play('horse.nicker', { at: this.nose(), gain: 0.3, rate: 0.9 });
  }
  /** Whoever needs her finds her on her feet. */
  rise() {
    if (!this.roll) return;
    this.roll = null;
    this.b.look = 1;
    for (const l of this.b.legs) l.sit = 0;
    this.warp.matrix.identity();
    this.warp.matrixWorldNeedsUpdate = true;
  }
  rolling(dt) {
    const { ctx, b, roll: R } = this,
      t = (R.t += dt),
      T = 11.4;
    if (t >= T) {
      this.rise();
      this.shakeOff();
      this.next = 4;
      return;
    }
    R.down = ss(1.9, 3.3, t) * (1 - ss(9.3, 10.9, t));
    R.flail = ss(4.2, 4.9, t) * (1 - ss(7.6, 8.4, t));
    const over = ss(3.5, 4.8, t) * (1 - ss(7.7, 9.0, t));
    R.turn = R.side * (over * 1.45 + R.flail * (1.15 + 0.62 * sin((t - 4.6) * 3.1)));
    // she turns about her own barrel, which rolls along the ground
    const centre = BARREL - 0.172 * R.down,
      fat = lerp(centre, 0.1, clamp(over * 1.3)),
      c = this.warp.matrix;
    c.makeTranslation(b.x - cos(b.h) * R.turn * 0.075, b.y + fat, b.z + sin(b.h) * R.turn * 0.075)
      .multiply(m.makeRotationY(b.h))
      .multiply(f.makeRotationZ(-R.turn))
      .multiply(f.makeRotationY(-b.h))
      .multiply(f.makeTranslation(-b.x, -b.y - centre, -b.z));
    this.warp.matrixWorldNeedsUpdate = true;
    if (t > 3.2 && t < 9.2 && t - R.puffs > (R.flail > 0.4 ? 0.42 : 0.9)) {
      R.puffs = t;
      const a = this.r.range(-0.2, 0.2),
        e = this.r.range(-0.12, 0.12) - R.side * R.turn * 0.02,
        x = b.x + sin(b.h) * a + cos(b.h) * e,
        z = b.z + cos(b.h) * a - sin(b.h) * e;
      ctx.snow.stamp({ x, z, r: 0.1, depth: 0.55, shape: 'round' });
      if (b.near < 11) {
        ctx.snow.burst({ at: [x, b.y + 0.03, z], power: 0.13, radius: 0.12 });
        ctx.audio.play('step.snow', { at: [x, b.y, z], gain: 0.5, rate: this.r.range(0.5, 0.7) });
      }
      this.lying = 1;
    }
  }
  /** What the roll does to her limbs: called while the pose is made. */
  limbs(P) {
    const R = this.roll;
    if (!R) return;
    P.dF += 0.176 * R.down;
    P.dR += 0.168 * R.down;
    P.np += 0.2 * R.down * (1 - R.flail) + 0.24 * R.flail * sin(R.t * 3.1);
    P.hp += 0.2 * R.flail * sin(R.t * 3.1 + 1);
    P.lid += 0.4 * R.flail;
    P.tailX += 0.5 * R.flail;
    this.b.legs.forEach((l, i) => {
      if (l.front) l.fold = R.down * (1 - R.flail * (0.62 + 0.3 * sin(R.t * 5.3 + i * 1.9)));
      else l.sit = R.down * (1 - R.flail);
      l.lift += R.flail * (0.03 + 0.05 * sin(R.t * 4.7 + i * 2.1));
      l.cock += R.flail * 0.7;
    });
  }

  // ---- every frame -------------------------------------------------------------------------------------
  update(dt) {
    const { ctx, b } = this;
    for (let i = this.after.length - 1; i >= 0; i--) {
      const a = this.after[i];
      a[0] -= dt;
      if (a[0] <= 0) {
        this.after.splice(i, 1);
        a[1]();
      }
    }
    if (!this.present) return;
    if (this.fade) {
      this.fade = Math.max(0, this.fade - dt);
      b.looks.a.y = this.fade;
    }
    this.seen += dt;
    if (this.roll) this.rolling(dt);
    b.update(dt, ctx.camera);
    const at = this.touch.at;
    b.spot('chest', CHEST, at);
    this.solid.at[0] = b.x;
    this.solid.at[1] = b.y;
    this.solid.at[2] = b.z;
    if (!this.roll) this.lying = damp(this.lying, b.v > 0.4 ? 0.15 : 0.8, b.v > 0.4 ? 0.5 : 0.006, dt);
    b.looks.a.x = this.lying;
    this.treat.update(dt, this);
    if (b.near < 12) this.live(dt);
  }
  live(dt) {
    const { ctx, b, r } = this,
      night = ctx.sky.night > 0.6,
      calm = b.v < 0.05 && !b.path.length && !this.busy && !this.roll;
    // her breath, seen in the cold; faster after a trot
    this.breath -= dt * (1 + 1.6 * (b.effort || 0));
    if (this.breath < 0) {
      this.breath = 3.4;
      if (b.near < 3.4 && !ctx.calm) ctx.vapour.puff({ at: this.nose(BREATH), count: 4, size: 0.02, spread: 0.026, seconds: 1.3 });
    }
    const hover = ctx.touch.hover === this.touch;
    b.want.alert = hover || this.racing ? 1 : damp(b.want.alert, 0, 1.2, dt);
    if (hover && !this.hovered) this.hear([ctx.camera.position.x, 0, ctx.camera.position.z], 1.2);
    this.hovered = hover;
    if (this.busy || this.roll) return;
    // whom to look at: the wagons, if they are out; the visitor, if there is one; otherwise the street
    const c = ctx.camera.position,
      close = b.near < 4.2,
      away = abs(angleDelta(b.h, atan2(c.x - b.x, c.z - b.z)));
    this.gazing = (this.gazing || 0) - dt;
    if (this.gazing < 0) {
      this.gazing = r.range(3, 8);
      this.mind = close && (hover || r() < 0.72) ? 'you' : r() < 0.5 ? 'far' : 'none';
      if (this.mind === 'far') {
        const a = b.h + r.range(-0.9, 0.9);
        this.far = { x: b.x + sin(a) * 4, y: b.y + r.range(0.1, 0.8), z: b.z + cos(a) * 4 };
      }
    }
    const lead = this.racing && ctx.wagons.lead;
    b.target = lead ? lead : hover || (this.mind === 'you' && away < 2.3) ? c : this.mind === 'far' ? this.far : null;
    b.want.sleep = night && !close && !hover ? 0.55 : 0;
    if (!calm || this.treat.on) return;
    this.next -= dt;
    if (this.next > 0) return;
    // the roll of the day: when somebody is there to see it, and she has stood long enough
    const today = ctx.clock.dayKey?.();
    if (today && this.rolled !== today && close && this.seen > 25 && !ctx.calm && ctx.memory.get('horse:rolled') !== today) {
      this.rolled = today;
      ctx.memory.set?.('horse:rolled', today);
      this.wallow();
      return;
    }
    const k = r();
    this.next = r.range(2.2, 6.5) * (night ? 1.7 : 1);
    if (k < 0.3) {
      const s = r() < 0.5 ? 1 : -1,
        n = r.range(1.5, 2.6);
      b.do('swish', n, (u, P, t) => {
        P.tail += 0.95 * s * sin(PI * u) * sin(t * 4.6);
        P.tailX += 0.12 * sin(PI * u);
      });
    } else if (k < 0.48) {
      if (!b.busy('rest')) {
        rest(b, r() < 0.5 ? 1 : -1, r.range(9, 22));
        this.next = r.range(3, 6);
      }
    } else if (k < 0.57) this.shakeOff();
    else if (k < 0.67) {
      snort(b);
      ctx.audio.play('breath', { at: this.nose(), gain: b.near < 4 ? 0.4 : 0.15 });
      this.puff(14, 0.036);
    } else if (k < 0.75 && !b.busy('rest')) {
      paw(b, { times: 2 + (r() < 0.4 ? 1 : 0), side: r() < 0.6 ? 1 : -1, scrape: (l) => this.scrape(l) });
      this.next = 5;
    } else if (k < 0.9 && !b.busy('rest') && !hover) {
      b.want.graze = 1; // there is hay at the foot of the rail
      const n = r.range(4, 8);
      this.later(1.6, () => {
        if (b.want.graze) ctx.audio.play('breath', { at: this.nose(), gain: 0.2 });
        this.puff(4, 0.022);
      });
      this.later(2.2, () => b.want.graze && munch(b, { bites: 4 }));
      this.later(n, () => {
        b.want.graze = 0;
        if (r() < 0.4)
          this.later(0.8, () => {
            snort(b);
            this.puff(8, 0.03);
          });
      });
      this.next = n + 2.5;
    } else this.hear([b.x + r.range(-3, 3), 0, b.z + r.range(-3, 3)], 2.4);
  }
  dispose() {
    this.off?.forEach((o) => o());
    this.unsolid?.();
    this.ctx.touch.remove?.(this.touch);
    this.treat.dispose();
    this.b.dispose();
    this.warp.removeFromParent();
  }
}

/** The carrot: one small mesh, only there while somebody gives it. offer(from, then), bite(i), gone(). */
function carrot(ctx) {
  let mesh = null,
    state = '',
    t = 0,
    left = 1,
    show = 1,
    then = null;
  const from = new Vector3(),
    to = new Vector3(),
    p = [];
  const make = () => {
    const k = new Kit({ detail: 1, name: 'carrot' });
    // the thin end lies at the origin and shows along +z, toward the lips
    k.lathe([[0, 0], [0.0045, 0.004], [0.0078, 0.03], [0.0102, 0.058], [0.0085, 0.0655], [0, 0.0675]], { rot: [-PI / 2, 0, 0], seg: 18, kind: 'skin', color: 'ember', rough: 0.55, snow: 0, tint: (x, y) => (sin(y * 520) > 0.75 ? 0xe06018 : null) }); // prettier-ignore
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      k.tube([[0, 0, -0.066], [cos(a) * 0.005, sin(a) * 0.005, -0.084], [cos(a) * 0.015, sin(a) * 0.015 - 0.004, -0.103 - 0.005 * (i % 2)]], (q) => 0.0021 * (1 - 0.5 * q), { seg: 7, steps: 7, kind: 'leaf', color: i % 2 ? 'pineLight' : 'reed', snow: 0 }); // prettier-ignore
    }
    mesh = new Mesh(k.build(), ctx.mat.kit);
    mesh.name = 'horse:carrot';
    mesh.customDepthMaterial = ctx.mat.kit.depthMaterial;
    mesh.castShadow = mesh.receiveShadow = true;
    ctx.scene.add(mesh);
  };
  return {
    get on() {
      return !!state;
    },
    offer(dir, fn) {
      if (!mesh) make();
      from.copy(dir);
      then = fn;
      state = 'come';
      t = 0;
      left = show = 1;
    },
    bite(i) {
      left = 1 - (i + 1) / 4;
    },
    gone() {
      state = '';
      if (mesh) mesh.visible = false;
    },
    update(dt, horse) {
      if (!state) return;
      t += dt;
      const { b } = horse,
        e = ss(0, 1, t / 0.9);
      b.spot('head', LIPS, p);
      to.fromArray(p);
      // it is held out to her, and follows her lips while there is something left of it
      const off = 0.42 * (1 - e) ** 1.4;
      show = damp(show, left, 14, dt);
      mesh.visible = show > 0.02;
      mesh.position
        .copy(to)
        .addScaledVector(from, 0.006 + off + 0.0675 * show)
        .addScaledVector(UP, -0.012 - 0.1 * (1 - e));
      mesh.scale.set(1, 1, 1);
      mesh.lookAt(w.copy(mesh.position).sub(from));
      mesh.translateZ(-0.0675 * (1 - show) * 0.2);
      mesh.scale.setScalar(ss(0, 0.25, t));
      mesh.scale.z *= Math.max(0.02, show);
      if (state === 'come' && t > 0.95) {
        state = 'eat';
        then?.();
      }
      if (t > 7) this.gone();
    },
    dispose() {
      mesh?.geometry.dispose();
      mesh?.removeFromParent();
    },
  };
}

export default {
  id: 'horse',
  order: 50,
  async init(ctx) {
    const rig = makeRig(ctx, { name: 'horse', bones: HORSE_BONES, build: (k) => buildHorse(k), lod: [1.9, 8.5], shadowDetail: 1 });
    const body = new Quad(ctx, rig, {
      ...HORSE,
      print(q, l) {
        // a whole hoof print, deeper at a trot, and the sound of it
        const run = q.g > 0.5;
        ctx.snow.stamp({ x: l.at.x, z: l.at.z, r: 0.032, depth: run ? 1 : 0.85, h: l.yaw, shape: 'hoof', side: l.side, cloven: false });
        if (q.near > 11) return;
        const at = [l.at.x, l.at.y, l.at.z];
        if (run) {
          ctx.audio.play('horse.hoof', { at, gain: 0.5, rate: 0.98 + q.r() * 0.12 });
          if (q.near < 6) ctx.snow.burst({ at, power: 0.04, radius: 0.05 });
        } else if (q.near < 5) ctx.audio.play('step.snow', { at, gain: 0.3, rate: 0.76 + q.r() * 0.1 });
      },
    });
    const horse = new Horse(ctx, body);
    body.pose = (P) => horse.limbs(P);
    let moulds = true;
    const seat = [];
    extend(ctx.horse, {
      get present() {
        return horse.present;
      },
      bow: (to) => horse.bow(to),
      trot: (p, o) => horse.trot(p, o),
      nicker: () => horse.nicker(),
      look: (p) => {
        horse.mind = p ? 'far' : 'none';
        horse.far = p ? { x: p[0], y: p[1], z: p[2] } : null;
        horse.gazing = 6;
        body.target = horse.far;
      },
      home: () => horse.home(),
      back: () => horse.back(),
      perch: (out = new Vector3()) => out.fromArray(body.spot('spine', SADDLE, seat)),
      get at() {
        return body.at;
      },
      get busy() {
        return horse.busy > 0;
      },
      get heading() {
        return body.h;
      },
      self: horse,
    });
    const begin = () => {
      horse.paths.reset();
      if (!horse.ready) {
        horse.ready = true;
        body.place(A.x, A.z, A.h);
        horse.tread();
      }
    };
    horse.off = [
      ctx.bus.on('world:built', begin),
      ctx.bus.on('ready', begin),
      ctx.bus.on('touch', ({ target }) => {
        if (target !== horse.touch && target?.at) horse.hear(target.at, 2.6);
      }),
      ctx.bus.on('race', ({ on } = {}) => {
        horse.racing = !!on;
        if (!on || !horse.present || horse.busy) return;
        // she used to be quite quick herself
        horse.rise();
        body.want.graze = 0;
        horse.later(0.9, () => horse.nicker());
      }),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => {
        if (strength < 0.35 || !horse.present || horse.busy || horse.roll) return;
        body.want.graze = 0;
        body.want.alert = 1;
        horse.lying = Math.max(horse.lying, 0.6);
        horse.later(1.2, () => horse.shakeOff());
      }),
    ];
    return {
      horse,
      update(dt) {
        horse.update(dt);
        if (moulds && !rig.pending) {
          moulds = false;
          dropHorse();
        }
      },
      dispose() {
        horse.dispose();
      },
    };
  },
};
