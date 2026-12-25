import { DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3, Vector4 } from 'three';
import { Kit } from '../../core/kit.js';
import { WATER } from '../../core/layout.js';
import { angleDelta, clamp, damp, lerp, makeRng, smoothstep as ss, TAU } from '../../core/random.js';
import { TROUT_DEEP, TROUT_MOVE, TROUT_PARS, TROUT_VERT, buildBed, buildTrout } from './beasts/trout.js';
import { pause } from './lib/puppet.js';
import { Looks, puppetSkin } from './lib/skin.js';

// Under the bench the Bow froze clear (land/river/window.js, ctx.river.thin). Three trout stand there over the stones with their noses to the current, as trout do,
// and frost lies on the ice above them. Rub it with a finger, and out of the dark comes a fourth: old, brown, as long as an arm. It turns on its side, looks at
// you with one eye, and is gone with one stroke of its tail.
const { PI, sin, cos, hypot, min, max, atan2 } = Math,
  NEAR = 8.5, //      from here on the ice can be seen through
  UP = PI / 2, //     upstream: the Bow comes from the right
  EYE = 0.088, //     how far before its middle a trout looks out
  m4 = new Matrix4(),
  q4 = new Quaternion(),
  e3 = new Euler(0, 0, 0, 'YXZ'),
  p3 = new Vector3(),
  s3 = new Vector3();
//             sort, size, depth, where it stands (parts of the window)
const STAND = [
  [0, 1.42, 0.27, -1.75, -0.3],
  [1, 0.72, 0.19, 0.4, -0.3],
  [2, 0.8, 0.23, -0.12, 0.42],
  [1, 0.56, 0.155, 0.5, 0.36],
];

class Pool {
  constructor(ctx) {
    this.ctx = ctx;
    this.win = ctx.river.thin;
    const r = (this.r = makeRng('trout'));
    this.t = 0;
    this.visit = null; //       the old one's call: { x, z, state, t, way }
    this.rubbed = 0;
    this.last = null;
    this.hush = 0;
    this.forced = false;
    this.looks = new Looks();
    this.skin = puppetSkin(ctx, this.looks, {
      wears: ['ice', 'reed', 'earth', 'hay'],
      name: 'trout',
      two: true,
      pars: TROUT_VERT,
      vertex: TROUT_MOVE,
      fragPars: TROUT_PARS,

      light: TROUT_DEEP,
      uniforms: { uWater: { value: new Vector4(WATER, 0.01, 0.045, 0.045) } },
    });
    const n = STAND.length;
    this.swim = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage);
    this.look = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage);
    this.geos = [];
    const mesh = (this.mesh = new InstancedMesh(this.geo(1), this.skin, n));
    mesh.name = 'trout';
    mesh.boundingSphere = new Sphere(new Vector3(this.win.x, WATER - 0.1, this.win.z), max(this.win.rx, this.win.rz) + 0.4);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.visible = false;
    mesh.receiveShadow = true;
    ctx.scene.add(mesh);
    this.fish = STAND.map(([sort, size, depth, u, v], i) => ({
      i,
      sort,
      size,
      depth,
      home: [this.win.x + u * this.win.rx, this.win.z + v * this.win.rz],
      x: this.win.x + u * this.win.rx,
      z: this.win.z + v * this.win.rz,
      y: WATER - depth,
      h: UP,
      v: 0,
      turn: 0,
      beat: 0.2,
      phase: r() * 6,
      bend: 0,
      breath: r() * 6,
      pitch: 0,
      roll: 0,
      mouth: 0,
      dart: 0,
      next: 2 + r() * 7,
      aim: [0, 0],
      seed: r(),
    }));
    this.old = this.fish[0];
    this.dish();
    for (const f of this.fish) this.write(f);
    this.touch = ctx.touch.add({
      id: 'thin-ice',
      name: 'Thin ice',
      meaning: 'Clear as a window. Somebody should rub the frost off.',
      at: [this.win.x, WATER, this.win.z],
      r: 0.44,
      hidden: true,
      pull: true,
      order: 97,
      focus: { dist: 1.35, az: 0, el: 0.95 },
      act: (c, how) => this.tapped(how),
    });
    this.off = [
      ctx.bus.on('hold:start', (e) => this.rub(e, true)),
      ctx.bus.on('hold:move', (e) => this.rub(e)),
      ctx.bus.on('hold:end', () => (this.last = null)),
      ctx.bus.on('tap', ({ hit }) => (this.finger = hit ? [hit.x, hit.z, this.t] : null)),
    ];
  }
  dispose() {
    for (const f of this.off) f?.();
    this.ctx.touch.remove(this.touch);
    this.mesh.removeFromParent();
    this.mesh.dispose();
    for (const g of this.geos) g?.dispose();
    this.bed.geometry.dispose();
    this.bed.removeFromParent();
    this.skin.dispose();
    this.skin.depthMaterial?.dispose();
    this.ctx.river.open?.(0);
  }
  geo(d) {
    if (!this.geos[d]) {
      const k = new Kit({ detail: d, name: 'trout' });
      buildTrout(k);
      const g = k.build();
      g.setAttribute('iSwim', this.swim);
      g.setAttribute('iLook', this.look);
      this.geos[d] = g;
    }
    return this.geos[d];
  }
  /** A dish of still dark water under the window, or one would look through the river into the room. */
  dish() {
    const k = new Kit({ detail: 1, name: 'trout-bed' });
    buildBed(k, this.win, WATER);
    const g = k.build();
    for (const name of ['iSwim', 'iLook']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array([0, 0, 0, 0]), 4));
    this.bed = new InstancedMesh(g, this.skin, 1);
    this.bed.setMatrixAt(0, m4.identity());
    this.bed.name = 'trout-bed';
    this.bed.frustumCulled = false;
    this.bed.visible = false;
    this.bed.receiveShadow = true;
    this.ctx.scene.add(this.bed);
  }

  // ---- the finger -----------------------------------------------------------------------------------------
  rub(e, first) {
    if (!e?.ray || (e.touch?.id ?? e.touch) !== 'thin-ice') return;
    const { origin: o, direction: d } = e.ray,
      k = (WATER - o.y) / d.y;
    if (k > 0) this.wipe(o.x + d.x * k, o.z + d.z * k, first);
  }
  wipe(x, z, first, wide = 1) {
    const { ctx, win } = this,
      far = ctx.camera.position.distanceTo(p3.set(x, WATER, z)),
      R = clamp(0.045 * far, 0.05, 0.12) * wide,
      a = first || !this.last ? [x, z] : this.last,
      n = max(1, Math.ceil(hypot(x - a[0], z - a[1]) / (R * 0.4)));
    let took = 0;
    for (let i = 1; i <= n; i++) took += ctx.river.rub({ x: lerp(a[0], x, i / n), z: lerp(a[1], z, i / n), r: R });
    this.last = [x, z];
    if (took < 0.02) return;
    this.rubbed += took;
    if (this.t > this.hush && hypot((x - win.x) / win.rx, (z - win.z) / win.rz) < 1.1) {
      this.hush = this.t + 0.16;
      ctx.audio.play('step.snow', { at: [x, WATER, z], gain: 0.16, rate: 1.9 + 0.3 * this.r(), caption: this.rubbed < 1 ? 'A mitten on ice' : undefined }); // prettier-ignore
      ctx.vapour.puff({ at: [x, WATER + 0.01, z], count: 2, size: 0.03, spread: 0.06, color: 'snow', seconds: 0.6, opacity: 0.3 });
    }
    if (!this.visit && this.rubbed > 1.7) this.call(x, z);
  }
  /** A tap wipes one round spot; without a finger of one's own (keyboard, the list) all of it is wiped in a curl. */
  tapped(how) {
    const { win, finger: f } = this;
    if (how !== 'tap') return void this.shown();
    const [x, z] = f && this.t - f[2] < 0.5 ? f : [win.x, win.z];
    for (let i = 0; i < 9; i++) this.wipe(x + 0.045 * sin(i * 0.8) * (i / 8), z + 0.045 * cos(i * 0.8) * (i / 8), !i);
    this.last = null;
  }
  async shown() {
    const { win } = this;
    this.last = null;
    for (let i = 0; i <= 46; i++) {
      const a = (i / 46) * TAU * 1.9,
        q = lerp(0.66, 0.05, i / 46);
      this.wipe(win.x + sin(a) * win.rx * q, win.z + cos(a) * win.rz * q, !i, 1.8);
      await pause(0.045);
    }
    this.last = null;
    if (!this.visit) this.call(win.x + 0.1, win.z);
  }

  // ---- the old one ----------------------------------------------------------------------------------------
  /** It comes so that its eye is where the finger was. */
  call(x, z) {
    const { win, old: f } = this,
      l = max(1, hypot((x - win.x) / win.rx, (z - win.z) / win.rz) / 0.6), // and that has to be well inside the window
      eye = [win.x + (x - win.x) / l, win.z + (z - win.z) / l];
    this.visit = { eye, x: eye[0] - EYE * f.size, z: eye[1], state: 'come', t: 0, took: 0 };
    f.x = f.home[0];
    f.z = f.home[1];
    f.h = UP + 0.15;
    for (const q of this.fish) if (q !== f) q.next = min(q.next, this.t + 0.9 + q.seed * 0.8); // the others make room
  }
  guide(dt) {
    const g = this.visit,
      { old: f, ctx, t, win } = this;
    if (!g) return;
    g.t += dt;
    const dx = g.x - f.x,
      dz = g.z - f.z,
      d = hypot(dx, dz);
    let speed = 0,
      to = UP,
      depth = f.depth,
      roll = 0,
      mouth = 0.12 + 0.1 * sin(f.breath);
    if (g.state === 'come') {
      speed = clamp(d * 0.9, 0.03, 0.24);
      to = d > 0.1 ? atan2(dx, dz) : UP;
      depth = lerp(0.062, f.depth, ss(0.12, 0.62, d));
      if (d < 0.035 || g.t > 9) {
        g.state = 'look';
        g.t = 0;
      }
    } else if (g.state === 'look') {
      // broadside to whoever is up there, and over on one side, until the eye can see him
      const c = ctx.camera.position,
        out = (c.x - f.x) * cos(f.h) - (c.z - f.z) * sin(f.h) > 0 ? 1 : -1,
        e = ss(0.2, 1.7, g.t);
      roll = out * 0.86 * e * (1 + 0.05 * sin(t * 1.1));
      depth = 0.062 - 0.012 * e;
      speed = 0.012 * sin(t * 0.9);
      mouth = 0.2 + 0.34 * max(0, sin(f.breath));
      // whoever has made only a small hole gets help from below: it nudges the ice, and the snow slides off
      if (g.t > 0.4 && g.t < 1.5) {
        const [x, z] = g.eye;
        g.took += ctx.river.rub({ x, z, r: lerp(0.06, 0.17, ss(0.4, 1.5, g.t)) });
        if (!g.nudged && g.took > 0.05) {
          g.nudged = true;
          ctx.audio.play('ice.knock', { at: [x, WATER, z], gain: 0.2, rate: 0.7, caption: 'A nose against the ice' });
          ctx.vapour.puff({ at: [x, WATER + 0.02, z], count: 7, size: 0.045, spread: 0.2, color: 'snow', seconds: 0.9, opacity: 0.4 });
        }
      }
      if (g.t > 1.5 && !g.met) {
        g.met = true;
        ctx.river.sing(f.x, f.z, 0.12);
        ctx.audio.play('drop', { at: [f.x, WATER, f.z], gain: 0.3, rate: 0.6, caption: 'Something large turns over under the ice' });
        if (this.forced || ctx.rig.plain([f.x, WATER, f.z], 0.12)) ctx.discover('bow-trout', { at: [f.x, WATER, f.z] });
      }
      if (g.t > 6.4) {
        // one stroke
        g.state = 'go';
        g.t = 0;
        g.way = f.h + (this.r() < 0.5 ? 2.5 : -2.5);
        f.dart = 1;
        ctx.audio.play('ice.knock', { at: [f.x, WATER, f.z], gain: 0.35, rate: 0.5, caption: 'A tail against the ice' });
        ctx.river.sing(f.x, f.z, 0.3);
      }
    } else {
      speed = 0.95 * ss(1.1, 0.12, g.t);
      to = g.way;
      depth = lerp(0.07, 0.31, ss(0, 0.6, g.t));
      const l = hypot((f.x - win.x) / win.rx, (f.z - win.z) / win.rz);
      if (l > 1.45 || g.t > 2.6) {
        // out of sight. It is back at its stand before anybody asks for it again
        this.visit = null;
        this.rubbed = -1.5;
        f.x = f.home[0];
        f.z = f.home[1];
        f.y = WATER - f.depth;
        f.h = UP;
        f.v = f.roll = f.pitch = 0;
        return;
      }
    }
    f.dart = damp(f.dart, 0, 1.8, dt);
    const go = g.state === 'go';
    f.v = damp(f.v, speed, go ? 14 : 2.2, dt);
    f.turn = damp(f.turn, clamp(angleDelta(f.h, to) * (go ? 7 : 1.6), go ? -9 : -1, go ? 9 : 1), go ? 16 : 3, dt);
    f.h += f.turn * dt;
    f.bend = damp(f.bend, clamp(f.turn * (go ? 0.32 : 0.8), -1.7, 1.7), go ? 16 : 4, dt);
    f.x += sin(f.h) * f.v * dt;
    f.z += cos(f.h) * f.v * dt;
    f.beat = damp(f.beat, clamp(0.16 + f.v * 2.4 + f.dart * 0.7, 0, 1.25), 6, dt);
    f.phase += dt * (1.6 + f.beat * 11);
    f.breath += dt * 3;
    f.y = damp(f.y, WATER - depth, go ? 5 : 1.7, dt);
    f.pitch = damp(f.pitch, go ? 0.35 : g.state === 'come' ? -0.3 * ss(0.5, 0.2, d) * ss(0.02, 0.14, d) : -0.06, 3, dt);
    f.roll = damp(f.roll, roll, go ? 7 : 2.6, dt);
    f.mouth = damp(f.mouth, mouth, 12, dt);
  }

  // ---- every frame ----------------------------------------------------------------------------------------
  update(dt, t) {
    this.t = t;
    const { ctx, win, mesh } = this,
      c = ctx.camera.position,
      far = hypot(c.x - win.x, c.y - WATER, c.z - win.z),
      on = far < NEAR && c.y > WATER;
    mesh.visible = this.bed.visible = on;
    const p = on && ctx.renderer?.properties?.get(this.skin)?.currentProgram,
      ready = p && ![...(ctx.engine?.programs?.waiting ?? [])].some((j) => j.p === p);
    ctx.river.open(ready ? ss(NEAR, NEAR * 0.6, far) : 0); // while the dark water is still with the compiler, the frost stays on the ice
    if (!on) {
      this.rubbed = max(0, this.rubbed - dt * 0.05);
      return;
    }
    const want = this.geo(far < 3.2 ? 2 : 1);
    if (mesh.geometry !== want) mesh.geometry = want;
    if (!this.last) this.rubbed += clamp(-this.rubbed, -dt * 0.1, dt * 0.1);
    const k = min(dt, 0.05);
    for (const f of this.fish) {
      if (f !== this.old) this.stand(f, k);
      else if (this.visit) this.guide(k);
      else f.phase += k * 2;
      this.write(f);
    }
    mesh.instanceMatrix.needsUpdate = this.swim.needsUpdate = this.look.needsUpdate = true;
  }
  /** A trout stands against the current: the tail never quite stops, and the place is never quite the same. */
  stand(f, dt) {
    const { t, r, win, old } = this,
      calm = this.ctx.calm ? 0.5 : 1;
    if (t > f.next) {
      f.next = t + 5 + r() * 12;
      f.aim[0] = r.range(-0.07, 0.07);
      f.aim[1] = r.range(-0.045, 0.045);
      f.dart = 0.5 + 0.5 * r();
    }
    let gx = f.home[0] + f.aim[0] + 0.012 * sin(t * 0.5 + f.seed * 30),
      gz = f.home[1] + f.aim[1] + 0.018 * sin(t * 0.37 + f.seed * 50);
    if (this.visit) {
      // nobody argues with the old one
      const dx = gx - old.x,
        dz = gz - old.z,
        d = hypot(dx, dz),
        room = 0.24;
      if (d < room) {
        gx += (dx / (d + 1e-3)) * (room - d);
        gz += ((dz || 0.01) / (d + 1e-3)) * (room - d);
      }
    }
    const l = hypot((gx - win.x) / win.rx, (gz - win.z) / win.rz);
    if (l > 1.02) {
      gx = win.x + (gx - win.x) / l;
      gz = win.z + (gz - win.z) / l;
    }
    const x = f.x,
      z = f.z,
      quick = (0.9 + 2.2 * f.dart) * calm;
    f.x = damp(f.x, gx, quick, dt);
    f.z = damp(f.z, gz, quick, dt);
    f.dart = damp(f.dart, 0, 1.6, dt);
    const vz = (f.z - z) / max(dt, 1e-3),
      vx = (f.x - x) / max(dt, 1e-3),
      to = UP - clamp(vz * 3.2, -0.6, 0.6);
    f.turn = damp(f.turn, angleDelta(f.h, to) * 2.4, 5, dt);
    f.h += f.turn * dt;
    f.bend = damp(f.bend, f.turn * 0.5 + 0.1 * sin(t * 0.6 + f.seed * 9), 4, dt);
    f.beat = damp(f.beat, 0.2 + clamp(max(0, vx) * 3 + Math.abs(vz) * 3 + f.dart * 0.35, 0, 0.8), 5, dt);
    f.phase += dt * (2.2 + f.beat * 10) * calm;
    f.breath += dt * 2.2;
    f.y = damp(f.y, WATER - f.depth - 0.008 * sin(t * 0.5 + f.seed * 20), 1.5, dt);
    f.roll = damp(f.roll, clamp(-f.turn * 0.3, -0.25, 0.25), 4, dt);
    f.mouth = 0.1 + 0.1 * max(0, sin(f.breath));
  }
  write(f) {
    e3.set(f.pitch, f.h, f.roll);
    q4.setFromEuler(e3);
    m4.compose(p3.set(f.x, f.y, f.z), q4, s3.setScalar(f.size));
    this.mesh.setMatrixAt(f.i, m4);
    this.swim.setXYZW(f.i, f.phase * 1.6, f.beat, f.bend, 0.5 + 0.5 * sin(f.breath));
    this.look.setXYZW(f.i, f.sort, f.seed, f.mouth, clamp(0.5 + f.turn * 0.4));
  }
}

export default {
  id: 'trout',
  order: 54,
  init(ctx) {
    if (!ctx.river?.open || !ctx.river.thin?.rx) return null;
    const pool = new Pool(ctx);
    ctx.eggs.define('bow-trout', async () => {
      const { win } = pool;
      pool.visit = null;
      pool.forced = true;
      await ctx.rig.flyTo({ at: [win.x, WATER, win.z], dist: 1.3, az: 0, el: 0.95, r: 0.3 });
      await pause(0.6);
      await pool.shown();
      await pause(10);
      pool.forced = false;
    });
    return {
      self: pool,
      update: (dt, t) => pool.update(dt, t),
      dispose: () => pool.dispose(),
    };
  },
};
