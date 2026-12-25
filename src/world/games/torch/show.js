import { DynamicDrawUsage, InstancedMesh, Matrix4, Vector3 } from 'three';
import { Kit, mixColor } from '../../../core/kit.js';
import { ANCHORS } from '../../../core/layout.js';
import { angleDelta, clamp, lerp, smoothstep } from '../../../core/random.js';
import { BONES } from '../../people/moves.js';
import { Cast } from '../lib/cast.js';
import { HIGH, SUIT, TIP, flame, stake } from './build.js';
import { ALL, FROM, TO, places } from './places.js';
import { Ease, gaze, hello, hurrah, jog, light, spot, stretch, time, warm } from './poses.js';

// Eighty-eight torches, and somebody who runs from one to the next.
//
// On the last day of the year the stakes stand along the walk, and nobody says what they are for. In its last eighty-eight minutes a runner lights one every minute,
// by the clock: whoever comes later finds as many of them burning as belong to that minute. The last one catches a minute before the stroke. They burn through the
// night and are gone in the morning.
//
//   torches.lit                 how many burn          torches.all(seconds)    all of them, from the glass to the doors
//   await torches.relay()       the whole evening in a quarter of a minute       torches.on(what)    called with 'off', 'by', 'doors', 'last'
const { sin, cos, abs, min, max, floor, ceil, hypot, atan2, PI } = Math,
  MINUTE = 60e3,
  DAWN = 17 * 60, //     minutes before the stroke at which the stakes are there,
  WARM = 90, //          at which the runner comes,
  GONE = -8.5 * 60, //   and, after it, at which everything has been carried away
  SPARKS = 14,
  SPEED = 0.92, //       a good runner's, for somebody of his size
  COLOR = [1.0, 0.56, 0.22],
  GLOW = mixColor('ember', 'lantern', 0.6);
/** What one does while a minute passes. */
const ACTS = [gaze, spot, time, stretch, hello, spot, warm, gaze, time],
  AFTER = [hello, gaze, hurrah, spot, hello, time], // when all of them burn
  REST = [hello, gaze, hurrah, hello, spot],
  FAST = new Set([jog, spot, hurrah]);

/** White as snow, with a red cap: that winter one could see them come from afar. */
const RUNNER = { seed: 88, as: 'plain', hero: true, skin: 0xb77a50, hair: 0x241811, locks: 'long', beard: '', top: 'jersey', topColor: 'felt', trim: 'signal', scarf: '', belt: '', hat: 'toque', hatColor: 'signal', legs: 'trousers', legColor: 'felt', feet: 'boots', footColor: 'felt', hands: 'signal', glasses: false, size: 1, wide: 0.96, carry: SUIT }; // prettier-ignore

export class Torches {
  constructor(ctx) {
    const { path } = ctx.systems.ground;
    Object.assign(this, {
      ctx,
      path,
      spots: places(path),
      up: 0,
      want: 0,
      count: 0,
      held: 0,
      t: 0,
      dt: 0,
      hi: 0,
      hailed: -999,
      flying: 0,
      seen: false,
      busy: false,
      h: 0,
      steps: 0,
      near: false,
      blown: 0,
    });
    this.born = new Float64Array(ALL).fill(Infinity);
    for (const p of this.spots) p.y = ctx.terrain.heightAt(p.x, p.z);
    const [x, z] = this.spots[0].stand;
    this.at = new Vector3(x, ctx.terrain.heightAt(x, z), z);
    this.tip = this.at.clone();
    this.sparks = Array.from({ length: SPARKS }, () => ({ i: -1, t: 0, long: 1, from: new Vector3() }));
  }
  /** Made when it is wanted for the first time. */
  build() {
    if (this.stakes) return;
    const { ctx } = this,
      many = (name, fn, n) => {
        const shapes = [0, 1, 2].map((detail) => {
            const k = new Kit({ detail, name });
            fn(k);
            return k.build();
          }),
          mesh = new InstancedMesh(shapes[0], ctx.mat.kit, n);
        mesh.name = `torch:${name}`;
        mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.userData.shapes = shapes;
        for (let i = 0; i < n; i++) mesh.setMatrixAt(i, NONE);
        ctx.scene.add(mesh);
        return mesh;
      };
    this.stakes = many('stakes', stake, ALL);
    this.flames = many('flames', flame, ALL + SPARKS);
    this.lamps = this.spots.map((p) => {
      const l = ctx.lights.add({ at: [p.x, p.y + 0.36, p.z], color: GLOW, power: 0.46, radius: 0.8 });
      l.set({ on: false });
      return l;
    });
    this.cast = new Cast(ctx, {
      name: 'torch:runner',
      people: [RUNNER],
      centre: this.at.toArray(),
      radius: 0.3,
      near: 4.2,
      nose: 1.7,
      far: 40,
    });
    this.ease = new Ease(Object.keys(BONES));
    this.hand = this.cast.joints.names.indexOf('foreR') * 12;
    const pose = (b, t, o) => {
      this.act(b, t, o);
      this.ease.through(b, 1 - Math.exp(-this.dt * (FAST.has(this.act) ? 34 : 9)));
    };
    this.put = { x: 0, y: 0, z: 0, h: 0, lean: 0, move: pose, t: 0, scale: 1, o: { k: 1, u: 0, look: 0, up: 0.2 } };
    this.act = gaze;
  }
  get lit() {
    return this.count;
  }
  /** All the way at a run, and not from one torch to the next. */
  get running() {
    return !!this.gen && this.act === jog;
  }

  // ---- fire ----------------------------------------------------------------------------------------
  /** Number i catches: at once, or when a spark has flown over from `from`. */
  light(i, from = null, loud = 0.3) {
    if (this.born[i] < Infinity) return;
    this.born[i] = this.t + 1e6; // on its way
    const s = from && this.sparks.find((q) => q.i < 0);
    if (!s) return this.catch(i, loud);
    const p = this.spots[i];
    this.flying++;
    s.i = i;
    s.t = 0;
    s.loud = loud;
    s.from.copy(from);
    s.long = clamp(hypot(from.x - p.x, from.z - p.z) * 0.42, 0.16, 0.85);
  }
  catch(i, loud) {
    const { ctx } = this,
      p = this.spots[i],
      at = [p.x, p.y + HIGH + 0.02, p.z];
    this.born[i] = this.t;
    this.count++;
    this.lamps[i].set({ on: true });
    if (loud) {
      ctx.audio.play('torch', { at, gain: loud });
      ctx.vapour.puff({ at, count: 3, size: 0.018, spread: 0.07, color: 'ember', seconds: 0.7, opacity: 0.6 });
    }
  }
  /** As they stood before anybody came. */
  clear() {
    this.born.fill(Infinity);
    this.count = 0;
    this.flying = 0;
    for (const s of this.sparks) s.i = -1;
    for (const l of this.lamps ?? []) l.set({ on: false });
  }
  /** The wind takes them, from the doors back, until n are left. */
  blow(n) {
    const { ctx, spots } = this;
    this.blown += this.dt * 48;
    for (let i = ALL - 1; i >= n && this.blown > 1; i--) {
      if (this.born[i] > this.t) continue;
      this.blown--;
      this.born[i] = Infinity;
      this.count--;
      this.lamps[i].set({ on: false });
      if (i % 5) continue;
      const at = [spots[i].x, spots[i].y + HIGH + 0.03, spots[i].z];
      ctx.vapour.puff({ at, count: 2, size: 0.02, spread: 0.03, color: 'snow', seconds: 1, opacity: 0.35 });
      if (i % 20 === 0) ctx.audio.play('gust', { at, gain: 0.12 });
    }
  }
  all(seconds = 1.6) {
    this.build();
    this.want = 1;
    // a rehearsal in the last minutes of the year is over before the real last torch is due
    const left = this.ctx.clock.msToChangeover() / 1000 - 70;
    this.held = max(this.held, left > 0 ? min(90, left) : 90);
    const { spots } = this;
    this.wave = { t: 0, long: max(0.01, seconds), order: spots.map((_, i) => i).sort((a, b) => spots[a].s - spots[b].s), next: 0 };
  }

  // ---- the runner ----------------------------------------------------------------------------------
  /** Where he is and what he does; the rest is for the pose. */
  him(x, z, h, act, t, k = 1, u = 0, look = 0, up = 0.2) {
    const { o } = this.put;
    if (this.hi > 0 && act !== jog && act !== light) {
      act = hello;
      t = this.t;
      k = 1;
    }
    this.at.set(x, this.ctx.terrain.heightAt(x, z) + 0.004, z);
    this.h += angleDelta(this.h, h) * (this.seen ? 1 - Math.exp(-this.dt * 7) : 1);
    this.act = act;
    this.put.t = t;
    o.k = k;
    o.u = u;
    o.look = look;
    o.up = up;
    this.here = true;
  }
  greet() {
    this.hi = 2.2;
  }
  /** He comes by the two bears at their gate, and they wave. */
  hail() {
    const { at, ctx } = this,
      b = ctx.bears.at;
    if (this.t - this.hailed < 150 || hypot(at.x - b[0], at.z - b[2]) > 1.25) return;
    this.hailed = this.t;
    if (!ctx.bears.busy) ctx.bears.wave();
  }
  /** m: minutes until the stroke. Everything follows from the clock, so it does not matter when somebody begins to look. */
  minute(m) {
    const { spots, t } = this,
      n = this.due(m);
    if (n >= ALL) {
      const since = (1 - m) * 60,
        { stand } = spots[ALL - 1],
        glad = since < 7 || (m < 0.05 && m > -1.2),
        act = glad ? hurrah : AFTER[floor(since / 9) % 6];
      return this.him(stand[0], stand[1], ANCHORS.doors.h + (act === hello ? 0.2 : 0), act, t, act === hurrah && !glad ? 0.45 : 1);
    }
    const a = m > 88 ? 30 : (ceil(m) - m) * 60, // seconds since the last one caught
      [x1, z1, h1] = spots[n].stand,
      [x0, z0, h0] = spots[max(0, n - 1)].stand,
      far = hypot(x1 - x0, z1 - z0),
      from = 4.6,
      go = far / 0.34,
      { leap } = spots[n],
      doors = spots[n].s > TO - 0.6,
      idle = doors ? ANCHORS.doors.h : leap != null ? h1 : h1 + PI; // before the doors he looks back along the walk
    if (n && a < from) {
      const by = spots[n - 1].leap == null; // he stands beside it, with his back to the walk
      return by && a < 1
        ? this.him(x0, z0, h0, light, t, 1, 1 - a)
        : this.him(x0, z0, h0 + (by ? PI : 0), hurrah, t, 0.6 * smoothstep(from, 2.6, a));
    }
    if (a < from + go && far > 0.02) {
      const u = (a - from) / go;
      this.hail();
      return this.him(lerp(x0, x1, u), lerp(z0, z1, u), atan2(x1 - x0, z1 - z0), jog, (u * far) / 0.36, 1, 0, 0, 0.1);
    }
    if (a > 57.4)
      return leap != null
        ? this.him(x1, z1, h1, hurrah, 0, smoothstep(57.4, 59, a))
        : this.him(x1, z1, h1, light, t, 1, smoothstep(57.4, 59.4, a));
    const act = ACTS[(n * 4 + floor((a + (n % 5)) / 8.5) * 2) % ACTS.length],
      eye = this.ctx.camera.position,
      look = clamp(angleDelta(idle, atan2(eye.x - x1, eye.z - z1)), -0.9, 0.9);
    this.him(x1, z1, idle, act, t, 1, 0, look);
  }
  /** n of them have to burn by the clock. */
  follow(n) {
    if (this.count > n) return this.blow(n); // after a rehearsal
    for (let i = 0; i < n; i++) {
      if (this.born[i] < Infinity) continue;
      const fresh = this.near && i === n - 1; // not those that were lit while nobody was here
      this.light(i, fresh && this.spots[i].leap != null ? this.tip : null, fresh ? 0.5 : 0);
      if (i === ALL - 1 && fresh) this.last = true;
    }
    this.near = true;
  }
  due(m) {
    return m > 88 ? 0 : min(ALL, 89 - ceil(max(m, 0.5)));
  }
  *over(seconds, fn) {
    for (let a = 0; a < seconds;) {
      a = min(seconds, a + this.dt);
      fn(a / seconds, this.dt);
      yield;
    }
  }
  /** All of it at a run. Resolves when the last one burns. */
  relay() {
    this.build();
    this.stop?.(false);
    this.wave = null;
    this.busy = true;
    this.want = 1;
    this.gen = this.run();
    return new Promise((done) => (this.stop = done));
  }
  *run() {
    const { path, spots, tip } = this,
      V = new Vector3();
    while (this.count) {
      this.blow(0);
      yield;
    }
    this.clear();
    this.hailed = -999;
    let s = FROM,
      v = 0;
    const p = path.at(s, 0, {});
    this.seen = false;
    yield* this.over(1.3, () => this.him(p.x, p.z, atan2(p.tx, p.tz), spot, this.t));
    this.on?.('off');
    let doors = false,
      by = false;
    while (s < TO) {
      v = min(SPEED, v + this.dt * 1.7, 0.16 + (TO - s) * 2.4);
      s += v * this.dt;
      path.at(s, 0.09 * sin(s * 1.4), p);
      this.steps += (v * this.dt) / 0.46;
      this.him(p.x, p.z, atan2(p.tx, p.tz), jog, this.steps, 1, 0, 0, 0.24);
      this.hail();
      for (let i = 0; i < ALL - 2; i++) {
        const q = spots[i];
        if (q.s > s + 0.1 || this.born[i] < Infinity) continue;
        const from = q.leap ? spots[i - q.leap] : null;
        this.light(i, from ? V.set(from.x, from.y + HIGH + 0.05, from.z) : tip, i % 3 ? 0 : 0.17);
      }
      if (!by && s > 2.55) {
        by = true;
        this.on?.('by');
      }
      if (!doors && s > TO - 2.9) {
        doors = true;
        this.on?.('doors');
      }
      yield;
    }
    // before the doors he turns round, and the last two are the ones beside him
    const h = ANCHORS.doors.h;
    yield* this.over(0.75, (u) => this.him(p.x, p.z, h, hurrah, 0, smoothstep(0.1, 0.9, u)));
    this.light(ALL - 2, tip, 0.4);
    yield* this.over(0.45, () => this.him(p.x, p.z, h, hurrah, 0));
    this.light(ALL - 1, tip, 0.6);
    while (this.count < ALL) {
      this.him(p.x, p.z, h, hurrah, 0);
      yield;
    }
    this.on?.('last');
    this.stop?.(true);
    this.stop = null;
    this.held = 100;
    yield* this.over(7, (u) => this.him(p.x, p.z, h, hurrah, this.t, 1 - 0.5 * smoothstep(0.7, 1, u)));
    this.busy = false;
    // and there he stays for a while
    for (let a = 0; this.held > 0; a += this.dt) {
      const act = REST[floor(a / 7) % 5];
      this.him(p.x, p.z, h, act, this.t, act === hurrah ? 0.5 : 1);
      yield;
    }
  }

  // ---- every frame ---------------------------------------------------------------------------------
  update(dt, t) {
    const { ctx } = this,
      m = ctx.clock.msToChangeover() / MINUTE,
      tonight = m < DAWN && m > GONE;
    this.dt = dt;
    this.t = t;
    this.here = false;
    this.held = max(0, this.held - dt);
    this.hi = max(0, this.hi - dt);
    if (this.gen) {
      if (this.gen.next().done) this.gen = null;
    } else if (tonight) {
      this.build();
      this.want = 1;
      if (!this.wave && !this.held) this.follow(m < WARM ? this.due(m) : 0);
      if (m < WARM && m > -30) this.minute(m);
    } else if (!this.held) this.want = 0;
    if (this.wave) {
      const w = this.wave;
      w.t += dt;
      for (; w.next < ALL && w.next / ALL < w.t / w.long; w.next++) this.light(w.order[w.next], null, w.next % 9 ? 0 : 0.2);
      if (w.next >= ALL) this.wave = null;
    }
    if (this.last && this.count >= ALL) {
      this.last = false;
      this.on?.('last');
    }
    this.draw(dt, t);
  }
  draw(dt, t) {
    const { stakes, flames, ctx, spots, want } = this;
    if (!stakes) return;
    const moving = this.up !== want;
    if (moving) {
      this.up = clamp(this.up + (want ? dt / 1.5 : -dt / 2.6));
      if (!this.up) this.clear();
    }
    const eye = ctx.camera.position,
      on = this.up > 0;
    stakes.visible = on;
    flames.visible = on && this.count + this.flying > 0;
    // how fine: by the one that is nearest
    if (on) {
      let d = 1e9;
      for (let i = 0; i < ALL; i += 1) d = min(d, (spots[i].x - eye.x) ** 2 + (spots[i].z - eye.z) ** 2 + (spots[i].y + 0.3 - eye.y) ** 2);
      d = Math.sqrt(d) / (ctx.quality.s.lodBias ?? 1);
      const q = d < 1.5 ? 2 : d < 9 ? 1 : 0;
      stakes.geometry = stakes.userData.shapes[q];
      flames.geometry = flames.userData.shapes[q];
      if (moving) {
        spots.forEach((p, i) => {
          const u = smoothstep(0, 1, clamp(this.up * 1.7 - (0.7 * i) / ALL));
          stakes.setMatrixAt(i, u ? M.makeTranslation(p.x, p.y - 0.36 * (1 - u), p.z) : NONE);
        });
        stakes.instanceMatrix.needsUpdate = true;
      }
    }
    if (flames.visible) this.burn(t);
    this.runner();
  }
  burn(t) {
    const { flames, spots, born, sparks } = this,
      a = flames.instanceMatrix.array;
    for (let i = 0; i < ALL; i++) {
      const p = spots[i],
        age = t - born[i],
        u =
          age > 0
            ? smoothstep(0, 0.35, age) * (1 + 1.1 * Math.exp(-age * 3.2) * smoothstep(0, 0.2, age)) * smoothstep(0.25, 0.75, this.up)
            : 0, // it flares up, and settles
        y = u * (1 + 0.13 * sin(t * 6.7 + i * 2.1) + 0.09 * sin(t * 11.3 + i * 4.7)),
        w = u * (1 - 0.06 * sin(t * 6.7 + i * 2.1)),
        o = i * 16;
      a[o] = a[o + 10] = w;
      a[o + 5] = y;
      a[o + 12] = p.x;
      a[o + 13] = p.y + HIGH - 0.012;
      a[o + 14] = p.z;
      a[o + 15] = 1;
    }
    for (let j = 0; j < SPARKS; j++) {
      const s = sparks[j],
        o = (ALL + j) * 16;
      let size = 0;
      if (s.i >= 0) {
        const p = spots[s.i],
          u = min(1, (s.t += this.dt) / s.long);
        size = 0.42 + 0.2 * sin(t * 31 + j);
        a[o + 12] = lerp(s.from.x, p.x, u);
        a[o + 13] = lerp(s.from.y, p.y + HIGH, u) + 0.62 * s.long * u * (1 - u);
        a[o + 14] = lerp(s.from.z, p.z, u);
        a[o + 15] = 1;
        if (u >= 1) {
          const i = s.i;
          s.i = -1;
          this.flying--;
          this.catch(i, s.loud);
        }
      }
      a[o] = a[o + 5] = a[o + 10] = size;
    }
    flames.instanceMatrix.needsUpdate = true;
  }
  row(m, q) {
    q += this.hand;
    return m[q] * TIP[0] + m[q + 1] * TIP[1] + m[q + 2] * TIP[2] + m[q + 3];
  }
  runner() {
    const { cast, at, put, ctx, tip } = this,
      { m } = cast.joints;
    if (!this.here) {
      cast.hide(0);
      this.seen = false;
      this.glow?.off();
      this.glow = null;
    } else {
      put.x = at.x;
      put.y = at.y;
      put.z = at.z;
      put.h = this.h;
      cast.centre.copy(at);
      cast.put(0, put);
      this.seen = true;
      // where his flame is, and the light it throws
      tip.set(this.row(m, 0), this.row(m, 4) + 0.03, this.row(m, 8));
      if (!this.glow && ctx.u.uLamp.value > 0.15) this.glow = ctx.lights.glow();
      if (this.glow) {
        const f = ctx.u.uLamp.value * (0.62 + 0.07 * sin(this.t * 9.1) + 0.05 * sin(this.t * 15.7));
        this.glow.set(tip.x, tip.y + 0.04, tip.z, 0.95, COLOR[0] * f, COLOR[1] * f, COLOR[2] * f);
      }
    }
    cast.update();
  }
  dispose() {
    this.stop?.(false);
    for (const mesh of [this.stakes, this.flames]) {
      if (!mesh) continue;
      mesh.removeFromParent();
      mesh.userData.shapes.forEach((g) => g.dispose());
      mesh.dispose();
    }
    this.lamps?.forEach((l) => l.remove());
    this.glow?.off();
    this.cast?.dispose();
  }
}
const M = new Matrix4(),
  NONE = new Matrix4().makeScale(0, 0, 0);
