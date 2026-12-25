import { Group, Vector3 } from 'three';
import { LAYER } from '../../core/layers.js';
import { WATER } from '../../core/layout.js';
import { clamp, damp, lerp, makeRng, smoothstep as ss } from '../../core/random.js';
import { makeRig } from '../../core/rig.js';
import { BILL, DUCKBILL_BONES, buildDuckbill, dropDuckbill } from './beasts/duckbill.js';
import { DUCKBILL, duckbillSkin } from './beasts/duckbill-moves.js';
import { Quad } from './beasts/quad.js';
import { Task, play } from './lib/task.js';

// The neighbours from before (secret 'coast-line'). About 75 million years ago this was a warm plain by the sea, and the animals that came down to drink were as long
// as a bus. One of them still does, in the river's mirror and nowhere else: its one mesh is on LAYER.REFLECT, which the camera never draws. Stay low by the open water
// and keep looking at it: first there are rings, as if somebody very heavy were walking on the bank, then the light in the mirror turns older, and then it is there,
// upside down, and drinks. Look up and there is nobody. But the rings are real, in the place where it dips its bill.
const HOLD = 5.5, // seconds of looking
  SIZE = 2.6, //     the model is as large as a dog
  SLOW = 0.55, //    so much more slowly does something move that is as long as a bus
  POST = { x: 0.82, z: 5.52, h: -0.95 }, // where it stands to drink: before the doors, its forefeet at the edge and its bill over the open water
  COMES = 1.3; //    from so far back
const { sin, cos, hypot } = Math;
/** A place on it: so far before the middle, so high over the water. */
const on = (d, up) => [POST.x + sin(POST.h) * d, WATER + up, POST.z + cos(POST.h) * d];

class Neighbour {
  constructor(ctx, rig) {
    this.ctx = ctx;
    const b = (this.b = new Quad(ctx, rig, {
      ...DUCKBILL,
      print: (q, l) => this.stepped(l),
    }));
    const { mat, u } = duckbillSkin(ctx);
    b.mat.dispose();
    b.mat = mat;
    this.u = u;
    this.real = b.creature;
    b.creature = Object.assign(Object.create(this.real), { update() {} });
    this.frame = new Group();
    this.frame.name = 'coast-line';
    this.frame.scale.setScalar(SIZE);
    this.frame.visible = false;
    this.frame.add(b.root);
    ctx.scene.add(this.frame);
    this.dress();
    b.floor = (x, z) => (ctx.terrain.heightAt(x * SIZE, z * SIZE) - WATER) / SIZE; // its world begins at the water
    this.frame.position.y = WATER;
    this.r = makeRng('coast-line');
    this.eye = { position: new Vector3() };
    this.timers = [];
    this.show = 0;
    this.want = false;
    this.age = 0;
    this.owner = 0;
    this.sip = 0;
    this.dip = 0;
    this.gulp = 0;
    this.bill = [0, 0, 0];
    b.pose = (A, dt) => this.pose(A, dt);
    b.place(POST.x / SIZE, POST.z / SIZE, POST.h);
  }
  /** Every mesh of it lives in the mirror. The finest one arrives later. */
  dress() {
    const { b } = this;
    b.dress();
    for (const m of b.root.children)
      if (m.isSkinnedMesh && !m.userData.mirrored) {
        m.userData.mirrored = true;
        m.layers.set(LAYER.REFLECT);
        m.frustumCulled = false;
        m.castShadow = m.receiveShadow = false;
        m.renderOrder = 5;
        nearFirst(m.geometry);
      }
    const [fine, plain] = this.real.lods;
    if (fine) fine.visible = true;
    if (plain) plain.visible = !fine;
  }
  rest(seconds) {
    const t = new Task();
    this.timers.push([seconds, t]);
    return t;
  }
  /** It has put a foot down, and the water knows. */
  stepped(l) {
    if (!this.want || !l.front) return;
    const { ctx } = this;
    ctx.river.ripple?.(l.at.x * SIZE + 0.12 * l.side, Math.max(l.at.z * SIZE + 0.35, 5.95), 0.34);
  }
  pose(A, dt) {
    const { b, ctx } = this,
      G = b.now.graze;
    b.lung += dt * 1.3; // slow, but it does breathe
    // the bill goes down until it has found the water, and no further
    const to = G > 0.75 ? clamp(this.dip + (this.bill[1] - WATER + 0.02) * 0.9 * dt * 6, -0.5, 0.7) : this.dip;
    this.dip = damp(this.dip, to, 9, dt);
    A.np += this.dip * G;
    this.gulp += dt * (ctx.calm ? 0.6 : 1);
    const lap = this.sip * (0.5 + 0.5 * sin(this.gulp * 5.2));
    A.jaw += 0.03 + 0.13 * lap;
    A.n2p -= 0.035 * lap;
  }

  // ---- what it does -----------------------------------------------------------------------------------------
  come() {
    const { ctx, b, r } = this,
      me = ++this.owner,
      mine = () => me === this.owner,
      self = this,
      step = ctx.calm ? 0 : COMES / SIZE;
    this.want = true;
    this.age = 0;
    this.sip = this.dip = 0;
    b.want.graze = b.now.graze = 0;
    b.place(POST.x / SIZE - sin(POST.h) * step, POST.z / SIZE - cos(POST.h) * step, POST.h);
    ctx.river.far?.(true);
    ctx.audio.play('rumble', { at: [POST.x, WATER + 1, POST.z], gain: 0.8 });
    return play(function* () {
      if (step) yield b.follow([[POST.x / SIZE, POST.z / SIZE]]);
      yield self.rest(1.6);
      while (mine()) {
        b.want.graze = 1;
        yield self.rest(2.6);
        self.sip = 1;
        const n = 5 + Math.floor(r() * 4);
        for (let i = 0; i < n && mine(); i++) {
          const [x, , z] = self.bill;
          ctx.river.ripple?.(x, z, i ? 0.13 : 0.26);
          if (!i) ctx.audio.play('drop', { at: [x, WATER, z], gain: 0.5 });
          yield self.rest(1.25);
        }
        if (!mine()) return;
        self.sip = 0;
        b.want.graze = 0;
        for (let i = 0; i < 4; i++) {
          // what runs off its bill again
          yield self.rest(0.45 + 0.3 * i);
          if (!mine()) return;
          const [x, , z] = self.bill;
          ctx.river.ripple?.(x, z, 0.1);
          if (i % 2 === 0) ctx.audio.play('drop', { at: [x, WATER, z], gain: 0.25, rate: 1.2, caption: '' });
        }
        yield self.rest(r.range(3, 6));
        if (mine() && r() < 0.4) ctx.audio.play('rumble', { at: [POST.x, WATER + 1, POST.z], gain: 0.5, caption: '' });
        yield self.rest(r.range(1, 3));
      }
    });
  }
  leave() {
    if (!this.want) return;
    this.want = false;
    this.owner++;
    this.ctx.river.far?.(false);
  }

  // ---- every frame ------------------------------------------------------------------------------------------
  update(dt) {
    const { ctx, b, u } = this,
      c = ctx.camera.position;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t[0] -= dt) <= 0) {
        this.timers.splice(i, 1);
        t[1].finish(true);
      }
    }
    if (this.want) this.age += dt;
    // faint for a while, then plain; gone within a second
    const aim = this.want ? ss(0.6, 3.5, this.age) * 0.4 + 0.6 * ss(3, 7, this.age) : 0;
    this.show = this.want ? damp(this.show, aim, 3, dt) : Math.max(0, this.show - dt * 1.3);
    const on = this.show > 0.004;
    if (on !== this.frame.visible) this.frame.visible = on;
    if (!on && !this.want) return;
    // it looks at the visitor, but does not bow its head for that: whoever sees it upside down sees it looking back
    this.eye.position.set(c.x / SIZE, Math.max(0.3, (c.y - WATER) / SIZE), c.z / SIZE);
    b.target = this.eye.position;
    b.look = lerp(0.35, 1, ss(-0.2, 0.3, sin(b.t * 0.21)));
    if (this.real.lods[0] && !this.real.lods[0].userData.mirrored) this.dress();
    b.update(dt * SLOW, this.eye);
    b.spot('head', BILL, this.bill);
    u.uShow.value = clamp(this.show);
  }
  dispose() {
    this.frame.removeFromParent();
    this.b.creature = this.real;
    this.b.dispose();
  }
}

/** Its triangles, sorted once so that those toward the visitor are drawn first. While it is still faint one must not see its far legs through the near ones. */
function nearFirst(g) {
  if (g.userData.sorted) return;
  g.userData.sorted = true;
  const p = g.attributes.position,
    i = g.index.array,
    n = i.length / 3,
    to = [0.86, -0.36, 0.36],
    d = new Float32Array(n),
    order = Array.from({ length: n }, (_, k) => k),
    was = i.slice();
  for (let k = 0; k < n; k++)
    for (let c = 0; c < 3; c++) {
      const v = was[k * 3 + c];
      d[k] += p.getX(v) * to[0] + p.getY(v) * to[1] + p.getZ(v) * to[2];
    }
  order.sort((a, b) => d[b] - d[a]);
  order.forEach((k, j) => {
    for (let c = 0; c < 3; c++) i[j * 3 + c] = was[k * 3 + c];
  });
  g.index.needsUpdate = true;
}

export default {
  id: 'coast-line',
  order: 63,
  init(ctx) {
    const rig = makeRig(ctx, { name: 'duckbill', bones: DUCKBILL_BONES, build: (k) => buildDuckbill(k), lod: [99], shadowDetail: 0 }),
      it = new Neighbour(ctx, rig),
      q = new Vector3(),
      last = new Vector3(1e3),
      w = [0, WATER + 0.02, 0];
    let look = 0,
      held = 0,
      away = 0,
      seen = 0,
      forced = 0,
      told = 0,
      moulds = true;
    // where its mirror image is looked for: head, shoulders, back
    const PLACES = [on(0.85, 0.6), on(0.3, 0.6), on(-0.2, 0.85)];
    /** Is the eye resting on the water where the neighbour would be, from near enough? */
    function gaze() {
      const m = ctx.systems.river?.mirror,
        c = ctx.camera.position,
        h = c.y - WATER;
      if (!m?.seen || m.deep < 0.9 || h < 0.03 || hypot(c.x - 0.6, c.z - 6) > 5.2) return false;
      let hits = 0;
      for (const [x, y, z] of PLACES) {
        const d = y - WATER,
          t = h / (h + d);
        q.set(x, WATER - d, z).project(ctx.camera);
        if (q.z > 1 || Math.abs(q.x) > 0.9 || Math.abs(q.y) > 0.94) continue;
        w[0] = c.x + (x - c.x) * t;
        w[2] = c.z + (z - c.z) * t;
        if (ctx.river.isOpenWater?.(w[0], w[2]) && ctx.rig.plain(w, 0.025 * hypot(w[0] - c.x, h, w[2] - c.z))) hits++;
      }
      return hits > 1;
    }
    const busy = () => ctx.ceremony.busy || ctx.walk?.busy;

    ctx.eggs.define('coast-line', async () => {
      const stage = ctx.ceremony.begin('coast-line', 30),
        tall = clamp((1 / Math.sqrt(ctx.camera.aspect) - 1) / 0.47);
      if (stage) await ctx.rig.flyTo({ at: [lerp(0.72, 0.4, tall), WATER, 6.25], dist: lerp(2.6, 3.1, tall), az: 0.24, el: 0.41, seconds: 4.5 }); // prettier-ignore
      forced = 40;
      if (!it.want) it.come();
      setTimeout(() => ctx.ceremony.end('coast-line'), 9000);
    });

    return {
      self: it,
      gaze,
      update(dt) {
        if (moulds && !rig.pending) {
          moulds = false;
          dropDuckbill();
        }
        if (!ctx.entered && !forced) return;
        if ((look -= dt) <= 0) {
          look = 0.2;
          const c = ctx.camera.position,
            moved = last.distanceTo(c) > 0.12;
          last.copy(c);
          if (away > 0) away -= 0.2;
          const g = gaze();
          if (!it.want) {
            held = g && !moved && away <= 0 && !busy() ? held + 0.2 : 0;
            if (held >= HOLD) {
              it.come();
              seen = 0;
              held = 0;
            }
          } else {
            if (forced > 0) forced -= 0.2;
            if (!g && (forced <= 0 || it.age > 8)) {
              it.leave();
              forced = 0;
              away = 5;
            } else if (g && it.show > 0.45 && seen >= 0 && (seen += 0.2) >= 2) {
              seen = -1;
              ctx.discover('coast-line');
              if (told++ < 2)
                it.rest(7).then(() => {
                  if (it.want) ctx.say('Look up. There is nobody on that bank. Now look down again.', { who: 'narrator' });
                });
            }
          }
        }
        it.update(dt);
      },
      dispose: () => it.dispose(),
    };
  },
};
