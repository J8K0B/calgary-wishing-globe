import { Vector3 } from 'three';
import { makeRig } from '../../core/rig.js';
import { extend } from '../../core/services.js';
import { LAYER } from '../../core/layers.js';
import { DOME, GROUND, R_IN, SPRUCES } from '../../core/layout.js';
import { angleDelta, clamp, damp, makeRng, noise3, smoothstep as ss } from '../../core/random.js';
import { HAWK_BONES, HAWK_HINGE, buildHawk, dropHawk } from './beasts/hawk.js';
import { Bird } from './beasts/bird.js';

// The red-tailed hawk. By day it circles over the Saddledome on rising air, now and then it folds its wings and falls. At night it sleeps, one foot drawn up,
// in the top of the tallest spruce. ctx.hawk: at, visible, cry(), pass(), mode
const { sin, cos, PI } = Math,
  TOP = new Vector3(DOME.x, 1.3, DOME.z), // the middle of its circles, over the roof
  v = new Vector3(),
  w = new Vector3();

class Hawk {
  constructor(ctx, bird) {
    this.ctx = ctx;
    this.b = bird;
    this.r = makeRng('hawk-mind');
    this.mode = 'soar';
    this.spin = -1;
    this.next = 9;
    this.beats = 0;
    this.stoop = 46;
    this.t = this.r() * 400;
    this.target = new Vector3();
    this.age = 0;
    this.perch = null;
    this.swap = 150;
    this.touch = ctx.touch.add({
      id: 'hawk',
      name: 'Red-tailed hawk',
      meaning: 'It rides the warm air that rises from the Dome',
      at: [0, 0, 0],
      r: 0.55,
      order: 60,
      focus: () => (this.mode === 'sleep' ? { dist: 1.2, az: 0, el: 0.1 } : { dist: 2.0, az: 0.5, el: 0.1 }),
      act: () => this.tapped(),
    });
    const a = 0.9;
    bird.place(TOP.x + 3.0 * sin(a), 2.4, TOP.z + 3.0 * cos(a), a + (this.spin * PI) / 2);
  }
  is(mode) {
    this.mode = mode;
    this.age = 0;
  }
  cry(gain = 0.9) {
    this.b.cry = 1.1;
    this.ctx.audio.play('hawk.cry', { at: [...this.b.at], gain, caption: 'A hawk cries' });
  }
  tapped() {
    this.cry();
    if (this.mode === 'sleep') {
      this.b.sleep = 0;
      this.nap = 12;
      return;
    }
    if (this.mode === 'soar') this.pass();
  }
  /** One low pass in front of whoever called it. */
  pass() {
    const { ctx, b } = this,
      c = ctx.camera.position,
      far = c.length() > R_IN - 0.5;
    if (this.mode !== 'soar') return false;
    if (far)
      v.copy(c)
        .setY(0)
        .normalize()
        .multiplyScalar(5.4)
        .setY(clamp(c.y * 0.12 - 0.4, -1.2, 1.4));
    else {
      ctx.camera.getWorldDirection(w);
      v.copy(c).addScaledVector(w, 1.7);
      v.y += 0.22;
    }
    const flat = Math.hypot(v.x, v.z);
    if (flat > 7.2) {
      v.x *= 7.2 / flat;
      v.z *= 7.2 / flat;
    }
    v.y = clamp(Math.max(v.y, this.floor(v.x, v.z) + 0.45), GROUND + 0.5, 4.5);
    this.target.copy(v);
    this.is('dive');
    b.want.fold = 0.8;
    return true;
  }
  /** The highest thing near a place. */
  floor(x, z) {
    const top = this.ctx.topdown;
    return Math.max(
      this.ctx.terrain.heightAt(x, z),
      top.heightAt(x, z),
      top.heightAt(x + 0.35, z),
      top.heightAt(x - 0.35, z),
      top.heightAt(x, z + 0.35),
      top.heightAt(x, z - 0.35),
    );
  }
  /** On the tip of the highest spruce. The trees say where it is: the plan from above knows only the trunk, and that ends deep in the crown. */
  findPerch() {
    const first = SPRUCES[0],
      tips = this.ctx.colliders.list.filter((c) => c.tip).map((c) => c.tip),
      [x, y, z] = tips.reduce((q, t) => (t[1] > q[1] ? t : q), [first.x, GROUND + 2 * first.s, first.z]);
    return { at: [x, y + 0.08, z], tip: [x, y + 0.08, z], h: Math.atan2(-x, 8 - z) };
  }

  update(dt) {
    const { ctx, b } = this,
      night = ctx.sky.night > 0.62;
    this.age += dt;
    this.t += dt;
    if (this.mode === 'soar') this.soar(dt);
    else if (this.mode === 'dive') this.dive();
    else if (this.mode === 'rise') this.rise();
    else if (this.mode === 'home') this.home(dt);
    else if (this.mode === 'sleep') this.rest(dt, night);
    if (night && this.ready && this.mode === 'soar' && (this.fresh || this.age > 1)) {
      this.perch = this.findPerch();
      if (this.fresh) this.settle();
      else this.is('home');
    }
    if (this.ready && this.age > 1.5) this.fresh = false; // whoever comes at night finds it asleep already
    // the wall of the world: whatever it has in mind, it stays inside the glass
    const flat = b.p.length(),
      lim = 8.3;
    if (!b.on && flat > lim) {
      b.p.multiplyScalar(1 - (1 - lim / flat) * Math.min(1, dt * 4));
    }
    if (!b.on && !this.lined) {
      const y = this.near ? this.floor(b.p.x, b.p.z) + 0.3 : -9;
      if (b.p.y < y) b.p.y += (y - b.p.y) * Math.min(1, dt * 5);
    }
    const L = b.looks.a;
    L.x = damp(L.x, this.mode === 'sleep' ? 0.35 : 0, this.mode === 'sleep' ? 0.01 : 1.5, dt);
    L.w = 0.8 * ss(0.4, 0.9, ctx.sky.night) * (1 - b.sleep); // a little snow on a sleeper
    b.update(dt, ctx.camera);
    const at = this.touch.at;
    at[0] = b.at[0];
    at[1] = b.at[1];
    at[2] = b.at[2];
    this.touch.r = b.on ? 0.17 : clamp(b.near * 0.035, 0.3, 0.95);
  }
  /** Round and round, but never twice the same: middle, width and height of the circle wander. */
  soar(dt) {
    const { b, r, t } = this,
      W = b.want,
      k = t * 0.021,
      cx = TOP.x + 2.0 * (noise3(k, 1.3) - 0.5),
      cz = TOP.z + 0.4 + 1.8 * (noise3(k, 7.7) - 0.5),
      R = 2.35 + 2.0 * noise3(k * 1.3, 13.1),
      y = 2.45 + 2.3 * noise3(k * 1.1, 21.7),
      a = Math.atan2(b.p.x - cx, b.p.z - cz) + this.spin * 0.55,
      lift = noise3(t * 0.16, 31);
    b.goal.set(cx + R * sin(a), y, cz + R * cos(a));
    W.fold = 0.06 + 0.1 * noise3(t * 0.2, 40);
    W.flare = 0;
    W.turn = 0.62;
    W.open = 0.25 + 0.6 * lift;
    b.lift = lift;
    W.speed = 0.52 + 0.16 * noise3(t * 0.13, 50);
    b.hurry = 0;
    b.sight = null;
    if (this.beats > 0) {
      this.beats -= dt;
      W.flap = 0.62;
      W.speed += 0.12;
    } else {
      W.flap = 0;
      if ((this.next -= dt) < 0) {
        this.next = r.range(9, 24);
        this.beats = r.range(1.1, 2.6);
      }
    }
    // now and then it changes its mind about the direction
    if ((this.swap -= dt) < 0) {
      this.swap = r.range(110, 260);
      this.spin *= -1;
    }
    if ((this.stoop -= dt) < 0 && !this.ctx.calm) {
      this.stoop = r.range(55, 140);
      const s = Math.atan2(b.p.x, b.p.z) + this.spin * r.range(0.4, 0.9),
        d = r.range(4.0, 5.6);
      this.target.set(d * sin(s), 0, d * cos(s));
      this.target.y = Math.max(this.floor(this.target.x, this.target.z) + 0.7, r.range(-0.9, 0.5));
      if (this.target.length() < 7.6) {
        this.is('dive');
        if (r() < 0.6) this.cry(0.4);
      }
    }
  }
  /** The stoop: wings half shut, and down. */
  dive() {
    const { b } = this,
      W = b.want,
      d = b.p.distanceTo(this.target);
    b.goal.copy(this.target);
    W.flap = 0;
    W.fold = d > 1.1 ? 0.86 : 0.25;
    W.speed = 1.75;
    W.turn = 1.7;
    W.open = 0;
    if (d < 0.42 || this.age > 7) {
      this.is('rise');
      this.out = b.h;
    }
  }
  /** The speed carries it up again. */
  rise() {
    const { b } = this,
      W = b.want,
      u = clamp(this.age / 3.2);
    W.fold = 0.12 * (1 - u);
    W.flap = u > 0.45 && b.p.y < 1.6 ? 0.8 : 0;
    W.speed = 1.45 - 0.75 * u;
    W.turn = 0.9;
    W.open = 0.8;
    b.goal.set(
      b.p.x + sin(this.out) * 2 * (1 - u) + (TOP.x - b.p.x) * u,
      b.p.y + 1.2 + (3.0 - b.p.y) * u * 0.6,
      b.p.z + cos(this.out) * 2 * (1 - u) + (TOP.z + 2.4 - b.p.z) * u,
    );
    if (b.p.y > 2.1 || this.age > 9) {
      const a = Math.atan2(b.p.x - TOP.x, b.p.z - TOP.z);
      this.spin = angleDelta(b.h, a + PI / 2) ** 2 < angleDelta(b.h, a - PI / 2) ** 2 ? 1 : -1;
      this.is('soar');
      this.next = 1.5;
    }
  }
  /** Home at dusk: over the tree tops, then down with spread wings and the feet out in front. */
  home() {
    const { b, perch: P } = this,
      W = b.want,
      d = Math.hypot(P.at[0] - b.p.x, P.at[2] - b.p.z),
      out = v.set(P.at[0] - sin(P.h) * -1.5, P.at[1] + 0.75, P.at[2] - cos(P.h) * -1.5);
    if (this.ctx.sky.night < 0.35 && this.age > 1) {
      this.is('rise');
      this.out = b.h;
      return;
    }
    if (!this.lined) {
      b.goal.copy(out);
      W.speed = 0.85;
      W.turn = 1.6;
      W.fold = 0.15;
      W.flap = 0.35;
      W.open = 0.4;
      W.flare = 0;
      if (b.p.distanceTo(out) < 0.3 || this.age > 24) {
        this.lined = true;
        this.age = 0;
        b.goal.set(...P.at);
      }
      return;
    }
    const f = clamp(1 - d / 0.95);
    b.goal.set(P.at[0], P.at[1] + 0.05 + 0.1 * d, P.at[2]);
    W.speed = 0.7 - 0.42 * f;
    W.turn = 3.4;
    W.fold = 0;
    W.flare = f > 0.25 ? 1 : 0.2;
    W.flap = 0.95;
    W.open = 1;
    b.hurry = f;
    if (d < 0.1 || this.age > 9) this.settle();
  }
  settle() {
    const { b, perch: P } = this,
      W = b.want;
    this.lined = false;
    this.is('sleep');
    this.nap = 5;
    b.land(P.at, angleDelta(b.h, P.h) ** 2 < 2.4 || this.fresh ? P.h : P.h + PI);
    W.flap = W.flare = W.fold = 0;
    if (this.fresh) {
      b.h = P.h;
      b.perched = 1;
      b.shut = 1;
      b.sleep = 1;
      this.nap = 0;
      b.flap = b.flare = 0;
      b.slip.set(0, 0, 0);
    }
  }
  /** Asleep: feathers up, one foot drawn in, the head turned over the shoulder. */
  rest(dt, night) {
    const { b, r } = this,
      { at, tip } = this.perch,
      close = b.near < 1.6;
    this.ctx.wind.at(...tip, w); // the tip gives way to the wind (swayOffset in glsl.js), and the hawk with it
    at[0] = tip[0] + w.x * 0.055;
    at[2] = tip[2] + w.z * 0.055;
    this.nap = Math.max(0, this.nap - dt);
    b.sight = this.nap > 0 && this.nap < 11 ? this.ctx.camera.position : null;
    const z = this.nap > 0 ? 0 : 1;
    b.sleep += clamp(z - b.sleep, -dt * 1.6, dt * 0.35);
    if (close && b.sleep > 0.98 && r() < dt * 0.04) this.nap = 4; // it opens an eye
    if (this.age > 1.6 && this.age < 3) b.on.h = this.perch.h; // it shuffles round until it has the city before it
    if (!night && this.ctx.sky.night < 0.45 && this.age > 2) {
      b.sleep = Math.min(b.sleep, 0.2);
      b.on = null;
      b.v = 0.5;
      b.climb = 0.5;
      this.is('rise');
      this.out = b.h;
      b.want.flap = 1;
      b.hurry = 1;
    }
  }
  dispose() {
    this.off?.forEach((o) => o());
    this.ctx.touch.remove?.(this.touch);
    this.b.dispose();
  }
}

export default {
  id: 'hawk',
  order: 50,
  async init(ctx) {
    const rig = makeRig(ctx, { name: 'hawk', bones: HAWK_BONES, build: (k) => buildHawk(k), lod: [2.0, 9], shadowDetail: 0 }),
      bird = new Bird(ctx, rig, { bones: HAWK_BONES, hinge: HAWK_HINGE }),
      hawk = new Hawk(ctx, bird);
    let moulds = true;
    ctx.scene.add(bird.root);
    hawk.fresh = true;
    // it circles in the river as well
    bird.creature.lods.forEach((m, i) => {
      if (i) m?.layers.enable(LAYER.REFLECT);
    });
    extend(ctx.hawk, {
      get visible() {
        return bird.root.visible;
      },
      get at() {
        return bird.at;
      },
      get mode() {
        return hawk.mode;
      },
      get asleep() {
        return hawk.mode === 'sleep';
      },
      cry: () => hawk.cry(),
      pass: () => hawk.pass(),
      self: hawk,
    });
    const begin = () => {
      hawk.ready = hawk.near = true;
    };
    hawk.off = [
      ctx.bus.on('world:built', begin),
      ctx.bus.on('ready', begin),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => {
        if (strength > 0.4 && hawk.mode === 'sleep') {
          bird.sleep = 0;
          hawk.nap = 9;
        }
      }),
    ];
    return {
      update(dt) {
        hawk.update(dt);
        if (moulds && !rig.pending) {
          moulds = false;
          dropHawk();
        }
      },
      dispose() {
        hawk.dispose();
      },
    };
  },
};
