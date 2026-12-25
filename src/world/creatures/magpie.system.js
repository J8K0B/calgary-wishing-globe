import { Raycaster, Vector3 } from 'three';
import { makeRig } from '../../core/rig.js';
import { extend } from '../../core/services.js';
import { ANCHORS } from '../../core/layout.js';
import { angleDelta, clamp, lerp, makeRng, smoothstep as ss } from '../../core/random.js';
import { MAGPIE_BONES, buildMagpie, dropMagpie } from './beasts/magpie.js';
import { MagpieBody, flick, peck, preen, ruffle, scold, stoop, wipe } from './beasts/magpie-moves.js';
import { LOOT, glint, loot } from './beasts/loot.js';
import { Task, play } from './lib/task.js';

// The magpie. One, never a flock. Every day it has picked another place, and at its feet lies something that glitters and is certainly not its own.
// Touch it and it says what it thinks of you, takes the thing and carries it off to the top of a tree. After a while it is back, with something else.
// ctx.magpie: visible, at, cry(), and self
const { PI, sin, cos, hypot, max, min, abs, atan2 } = Math,
  v = new Vector3(),
  w = new Vector3(),
  ray = new Raycaster(),
  DOWN = new Vector3(0, -1, 0);

/** The height of a piece at a place in its own frame, seen from above: the highest hit whose surface is flat enough, or null. */
function top(ctx, id, [x, y, z], reach = 1.2, level = 0.5) {
  const h = ctx.stage.pieces.get(id);
  if (!h) return null;
  const from = h.world([x, y, z]);
  ray.set(from, DOWN);
  ray.near = 0;
  ray.far = reach;
  let best = null;
  for (const o of ray.intersectObjects([h.meshes[1] || h.meshes[0] || h.meshes[2], h.group].filter(Boolean), true)) {
    if (o.object.isInstancedMesh || !o.face || abs(o.face.normal.y) < level) continue;
    if (!best || o.point.y > best.y) best = { x: from.x, y: o.point.y, z: from.z };
  }
  return best;
}
/** The best of several places on a piece. */
const crest = (ctx, id, list, reach, level) => {
  let best = null;
  for (const p of list) {
    const q = top(ctx, id, p, reach, level);
    if (q && (!best || q.y > best.y + 1e-4)) best = q;
  }
  return best;
};
const A = ANCHORS,
  grid = (xs, zs, y) => xs.flatMap((x) => zs.map((z) => [x, y, z])),
  facing = (q, h) => q && { ...q, h };
/** Ten places with a view. */
const SPOTS = [
  {
    id: 'bench',
    at(ctx) {
      const p = ctx.stage.pieces.get('bench')?.api.perch;
      return p ? { x: p[0], y: p[1], z: p[2], h: A.bench.h + PI + 0.35 } : null;
    },
  },
  { id: 'hat', at: (ctx) => facing(top(ctx, 'hat', [sin(0.85) * 0.385, 1.1, cos(0.85) * 0.415], 1), A.hat.h + 0.85 - 0.1) },
  { id: 'breakfast', at: (ctx) => facing(top(ctx, 'breakfast', [-0.325, 1.1, 0.435], 1), A.breakfast.h - 0.35) },
  { id: 'tower', at: (ctx) => facing(top(ctx, 'tower', [sin(0.45) * 0.485, 4.75, cos(0.45) * 0.485], 0.5, 0.3), A.tower.h + 0.45) },
  { id: 'boat', at: (ctx) => facing(crest(ctx, 'boat', grid([-0.2, -0.17, -0.14, 0.14, 0.17, 0.2], [-0.12, 0, 0.12], 1), 1.2, 0.4), 0.5) },
  {
    id: 'horse',
    moves: true,
    at(ctx, out) {
      const { horse } = ctx;
      if (!horse.present || !horse.perch || !horse.at || horse.self?.roll) return null;
      horse.perch(v);
      return Object.assign(out || {}, { x: v.x, y: v.y, z: v.z, h: (horse.heading || 0) + 0.5 });
    },
  },
  { id: 'marquee', at: (ctx) => facing(crest(ctx, 'marquee', grid([-0.42, -0.36], [-0.03, 0, 0.03], 1.7), 1, 0.4), A.marquee.h + 0.6) },
  { id: 'mailbox', at: (ctx) => facing(crest(ctx, 'mailbox', grid([-0.02, 0, 0.02], [0.02, 0.04], 1), 1, 0.4), A.mailbox.h - 0.7) },
  { id: 'peaceBridge', at: (ctx) => facing(crest(ctx, 'peaceBridge', grid([0.3, 0.33, 0.36, 0.39, 0.42], [-0.1, -0.05, 0, 0.05, 0.1], 1.6), 1.6, 0.4), A.peaceBridge.h + 0.4) }, // prettier-ignore
  { id: 'fortune', at: (ctx) => facing(crest(ctx, 'fortune', grid([-0.08, 0, 0.08], [0, 0.06, 0.12], 2), 1.8, 0.5), A.fortune.h + 0.4) },
];
const DAY = 864e5,
  LEADER = 0.12, //  a spruce goes on for a hand's breadth above the end of its stem, and wears a cap of snow
  SWAY = 0.054; //   and up there it moves with the wind by so much

class Magpie {
  constructor(ctx, body) {
    this.ctx = ctx;
    this.b = body;
    this.r = makeRng('magpie-mind');
    this.mode = 'home'; //        home, busy, tree
    this.owner = 0;
    this.timers = [];
    this.next = 3;
    this.spots = SPOTS;
    this.spot = null;
    this.place = { x: 0, y: 0, z: 0, h: 0 };
    this.stay = 0;
    this.tip = null; //           of the tree it sits on
    this.found = false;
    this.things = {};
    this.thing = null; //         what it has at the moment
    this.held = ''; //            'feet', 'beak' or nothing
    this.lies = new Vector3();
    this.nth = 0;
    this.shine = 2;
    this.ready = false;
    this.touch = ctx.touch.add({
      id: 'magpie',
      name: 'Magpie',
      meaning: 'Second in the vote for official bird, and still counting.',
      at: [0, 0, 0],
      r: 0.12,
      order: 62,
      get hidden() {
        return !ctx.magpie.self?.found;
      },
      enabled: () => this.ready && body.root.visible,
      focus: () => ({ dist: 0.72, az: body.h + 0.55, el: 0.1, front: 0.04 }), // sharp on the bird, not on the bow it may stand on
      act: () => this.tapped(),
    });
  }
  rest(seconds) {
    const task = new Task();
    this.timers.push({ left: seconds, task });
    return task;
  }
  claim(mode) {
    this.mode = mode;
    return ++this.owner;
  }

  // ---- places --------------------------------------------------------------------------------------------
  /** Another one every day, and all ten in ten days. */
  choose() {
    const { ctx } = this,
      { year, month, day } = ctx.clock.monthDay(),
      n =
        ctx.clock.seedOverride != null
          ? Math.floor(ctx.clock.daily('magpie')() * 10)
          : Math.round(Date.UTC(year, month - 1, day) / DAY) * 7;
    for (let i = 0; i < SPOTS.length; i++) {
      const s = SPOTS[(n + i) % SPOTS.length],
        q = s.at(ctx);
      if (q) return this.take(s, q);
    }
    return false;
  }
  take(s, q) {
    this.spot = s;
    Object.assign(this.place, q);
    return true;
  }
  settle() {
    const { b, place: P } = this;
    this.claim('home');
    b.place(P.x, P.y, P.z, P.h);
    b.shut = 1;
    this.next = 2;
    this.bring();
    this.lay();
    b.root.visible = true;
  }

  // ---- what it has ---------------------------------------------------------------------------------------
  bring() {
    const names = LOOT,
      n = Math.floor(this.ctx.clock.daily('magpie-loot')() * names.length) + this.nth++;
    if (this.thing) this.thing.visible = false;
    const id = names[n % names.length];
    this.thing = this.things[id] ??= loot(this.ctx, id);
    this.thing.userData.id = id;
    if (!this.thing.parent) this.ctx.scene.add(this.thing);
    this.thing.visible = true;
    this.held = 'beak';
  }
  /** Puts it down where there is room for it: before its feet, beside them, or under a foot. */
  lay() {
    const { b, spot } = this,
      { p, h } = b,
      hang = this.thing.userData.id === 'bell' ? 0.0195 : 0.0014;
    let best = null;
    if (spot && !spot.moves)
      for (const [x, z] of [
        [0, 0.032],
        [0.018, 0.028],
        [-0.018, 0.028],
        [0.03, 0.006],
        [-0.03, 0.006],
      ]) {
        const a = p.x + x * cos(h) + z * sin(h),
          c = p.z - x * sin(h) + z * cos(h),
          hd = this.ctx.stage.pieces.get(spot.id);
        v.set(a, p.y + 0.05, c);
        hd.group.worldToLocal(v);
        const q = top(this.ctx, spot.id, [v.x, v.y, v.z], 0.075, 0.7);
        if (q) {
          best = q;
          break;
        }
      }
    if (best) this.lies.set(best.x, best.y + hang, best.z);
    else this.lies.set(p.x + 0.0095 * cos(h) + 0.01 * sin(h), p.y + 0.0022, p.z - 0.0095 * sin(h) + 0.01 * cos(h));
    this.loose = !best;
    this.held = 'feet';
    this.thing.rotation.set(0, h + this.r.range(-0.5, 0.5), 0);
  }
  carry(dt, camera) {
    const { thing: t, b, glint: g } = this;
    if (!t) return;
    t.visible = !!this.held && b.root.visible && b.near < 7;
    if (!t.visible) {
      g.visible = false;
      return;
    }
    if (this.held === 'beak') {
      b.bones.head.updateWorldMatrix(true, false);
      b.beak(at);
      t.position.set(at[0], at[1], at[2]);
      b.bones.head.getWorldQuaternion(t.quaternion);
    } else {
      if (this.loose && this.spot.moves)
        this.lies.set(b.p.x + 0.0095 * cos(b.h) + 0.01 * sin(b.h), b.p.y + 0.0022, b.p.z - 0.0095 * sin(b.h) + 0.01 * cos(b.h));
      t.position.copy(this.lies);
    }
    // it catches the light now and then
    this.shine -= dt;
    if (this.shine < -0.55) this.shine = this.r.range(1.6, 5);
    const u = this.shine < 0 && b.near < 4.5 ? -this.shine / 0.55 : 0,
      s = sin(PI * u);
    g.visible = s > 0.02;
    if (g.visible) {
      g.position.copy(t.position).addScaledVector(v.copy(camera.position).sub(t.position).normalize(), 0.009);
      g.quaternion.copy(camera.quaternion);
      g.rotateZ(0.5 * u);
      g.scale.setScalar(s * clamp(b.near * 0.9, 0.7, 3));
    }
  }

  // ---- ways ----------------------------------------------------------------------------------------------
  floor(x, z) {
    const { topdown: T, terrain } = this.ctx;
    return max(
      terrain.heightAt(x, z),
      T.heightAt(x, z),
      T.heightAt(x + 0.2, z),
      T.heightAt(x - 0.2, z),
      T.heightAt(x, z + 0.2),
      T.heightAt(x, z - 0.2),
    );
  }
  /** Over everything that stands in between, in a bow. */
  route(to, side = 1) {
    const a = this.b.p,
      d = hypot(to.x - a.x, to.z - a.z),
      n = max(2, Math.round(d / 0.9)),
      nx = -(to.z - a.z) / max(d, 0.01),
      nz = (to.x - a.x) / max(d, 0.01),
      out = [];
    for (let i = 1; i < n; i++) {
      const t = i / n,
        s = sin(PI * t),
        q = [lerp(a.x, to.x, t) + nx * side * s * d * 0.14, 0, lerp(a.z, to.z, t) + nz * side * s * d * 0.14],
        f = hypot(q[0], q[2]);
      if (f > 8.4) {
        q[0] *= 8.4 / f;
        q[2] *= 8.4 / f;
      }
      q[1] = max(lerp(a.y, to.y, t) + s * min(0.6, 0.2 * d), this.floor(q[0], q[2]) + 0.24 * ss(0, 0.2, min(t, 1 - t)) + 0.04);
      out.push(q);
    }
    // comes down on its perch from a little above
    const l = out[out.length - 1];
    out.push([lerp(l[0], to.x, 0.72), max(lerp(l[1], to.y, 0.72), to.y + 0.05), lerp(l[2], to.z, 0.72)], [to.x, to.y, to.z]);
    return out;
  }
  /** The tip of a tree that the visitor can see from where he is; the tallest belongs to the hawk. */
  tree() {
    const { ctx, b } = this,
      hawk = ctx.hawk?.at,
      cam = ctx.camera.getWorldDirection(w);
    let best = null;
    for (const { tip } of ctx.systems.spruces?.trees ?? []) {
      if (hawk && hypot(hawk[0] - tip.x, hawk[2] - tip.z) < 0.6) continue;
      const dx = tip.x - b.p.x,
        dz = tip.z - b.p.z,
        d = hypot(dx, dz);
      if (d < 1.5) continue;
      const c = (dx * cam.x + dz * cam.z) / (d * max(0.2, hypot(cam.x, cam.z))),
        bad = abs(d - 4) + (c < 0.35 ? 5 * (0.35 - c) : 0) + this.r();
      if (!best || bad < best.bad) best = { x: tip.x, y: tip.y + LEADER, z: tip.z, bad };
    }
    return best;
  }

  // ---- what it does ----------------------------------------------------------------------------------------
  cry(gain = 0.9) {
    const { b, ctx } = this;
    if (b.sleepTo) return;
    b.do('scold', 1.3, scold(6));
    ctx.audio.play('magpie', { at: [...b.at], gain, caption: 'A magpie complains' });
  }
  tapped() {
    const { b } = this;
    if (this.mode === 'busy' || b.air) return;
    b.sleepTo = 0;
    if (this.mode === 'tree') {
      this.cry();
      this.stay = min(this.stay, 1.6);
      return;
    }
    this.leave(true);
  }
  /** It complains, takes its treasure and is gone. */
  leave(found = false) {
    const { b, ctx } = this,
      me = this.claim('busy'),
      self = this;
    return play(function* () {
      b.target = ctx.camera.position;
      b.stretchTo = 1;
      const to = angleDelta(b.h, atan2(ctx.camera.position.x - b.p.x, ctx.camera.position.z - b.p.z));
      if (abs(to) > 1.6 && !self.spot.moves) yield b.turn(b.h + to * 0.6);
      if (me !== self.owner) return;
      ctx.audio.play('magpie', { at: [...b.at], gain: 1, caption: 'A magpie complains' });
      yield b.do('scold', 1.75, scold(8));
      if (me !== self.owner) return;
      const q = angleDelta(b.h, atan2(self.lies.x - b.p.x, self.lies.z - b.p.z));
      b.target = null;
      b.do('take', 0.8, (u, A) => {
        stoop(u, A);
        A.hy += clamp(q, -1, 1) * 0.8 * ss(0, 0.2, u) * (1 - ss(0.75, 1, u));
        A.bill += ss(0.2, 0.34, u) * (1 - ss(0.44, 0.52, u)) * 0.8;
      });
      yield self.rest(0.42);
      if (me !== self.owner) return;
      self.held = 'beak';
      ctx.audio.play('chime', { at: [...b.at], gain: 0.25, rate: 1.6 });
      yield self.rest(0.5);
      if (me !== self.owner) return;
      b.target = ctx.camera.position;
      yield self.rest(0.55);
      if (me !== self.owner) return;
      if (found) {
        self.found = true;
        ctx.discover('magpie', { at: [...b.at] });
      }
      const t = self.tree();
      b.target = null;
      if (t) yield b.wing(self.route(t, self.r() < 0.5 ? 1 : -1), { face: atan2(b.p.x - t.x, b.p.z - t.z) });
      if (me !== self.owner) return;
      self.tip = t;
      self.mode = 'tree';
      yield self.rest(0.6);
      if (me !== self.owner) return;
      b.do('hide', 1.1, peck);
      yield self.rest(0.6);
      if (me !== self.owner) return;
      self.held = '';
      self.stay = self.r.range(38, 70);
    });
  }
  /** Back to the place of the day, with something new. */
  back() {
    const { b } = this,
      me = this.claim('busy'),
      self = this;
    return play(function* () {
      const q = self.spot?.at(self.ctx);
      if (q) Object.assign(self.place, q);
      else if (!self.choose()) return;
      self.bring();
      self.tip = null;
      yield b.wing(self.route(self.place, self.r() < 0.5 ? 1 : -1), { face: self.place.h });
      if (me !== self.owner) return;
      yield self.rest(0.7);
      if (me !== self.owner) return;
      b.do('put', 0.9, stoop);
      yield self.rest(0.42);
      if (me !== self.owner) return;
      self.lay();
      self.claim('home');
      self.next = 2;
    });
  }
  /** The globe was shaken: up, once round, and down again where it was. It has a good deal to say about it. */
  startle() {
    const { b, ctx } = this;
    if (this.mode !== 'home' || b.air) return;
    const me = this.claim('busy'),
      self = this,
      { p } = b,
      a = b.h + 0.4,
      s = this.r() < 0.5 ? 1 : -1,
      pts = [];
    for (let i = 1; i < 7; i++) {
      const t = i / 7,
        q = a + s * t * 2 * PI,
        x = p.x + (sin(q) - sin(a)) * 0.34 + sin(a) * 0.1 * sin(PI * t),
        z = p.z + (cos(q) - cos(a)) * 0.34 + cos(a) * 0.1 * sin(PI * t);
      pts.push([x, max(p.y + 0.42 * sin(PI * t) + 0.05, this.floor(x, z) + 0.12), z]);
    }
    pts.push([p.x, p.y + 0.05, p.z], [this.place.x, this.place.y, this.place.z]);
    b.sleepTo = 0;
    ctx.audio.play('magpie', { at: [...b.at], gain: 0.9, caption: 'A magpie complains' });
    play(function* () {
      yield b.wing(pts, { face: self.place.h, speed: 1.1 });
      if (me !== self.owner) return;
      self.claim('home');
      self.cry(0.7);
      self.next = 3;
    });
  }
  idle(dt) {
    const { b, r, ctx } = this,
      night = ctx.sky.night > 0.7,
      close = b.near < 2.4;
    b.sleepTo = night && (!close || b.sleepTo) && this.mode === 'home' ? 1 : b.sleepTo && !night ? 0 : b.sleepTo;
    if (b.sleepTo) return;
    if (this.eyes <= 0) {
      this.eyes = r.range(2, 6);
      b.target = close && r() < 0.75 ? ctx.camera.position : null;
      b.stretchTo = r.range(0.15, 0.9);
    }
    this.eyes -= dt;
    this.next -= dt;
    if (this.next > 0 || b.busy()) return;
    this.next = r.range(1.4, 5.5);
    const q = r();
    if (q < 0.4) b.do('flick', 0.5, flick);
    else if (q < 0.52) b.do('peck', 1.7, peck);
    else if (q < 0.62) b.do('wipe', 1.3, wipe);
    else if (q < 0.74) {
      b.target = null;
      b.do('preen', r.range(2.2, 3.4), preen(r() < 0.5 ? 1 : -1));
    } else if (q < 0.82) b.do('ruffle', 1.1, ruffle);
    else if (q < 0.93 && !this.spot?.moves) b.turn(this.place.h + r.range(-0.9, 0.9));
    else if (r() < 0.4) this.cry(0.5);
  }
  update(dt) {
    const { ctx, b } = this;
    if (!this.ready) return;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t.left -= dt) > 0) continue;
      this.timers.splice(i, 1);
      t.task.finish(true);
    }
    if (this.mode === 'home' && this.spot?.moves) {
      const q = this.spot.at(ctx, this.place);
      if (!q) {
        // no longer a place to sit on
        this.held = '';
        this.choose();
        this.back();
      } else {
        b.p.set(q.x, q.y, q.z);
        if (!b.jump) b.h = q.h;
      }
    }
    if (this.mode === 'home') this.idle(dt);
    else if (this.mode === 'tree') {
      const { tip } = this;
      if (tip) {
        ctx.wind.at(tip.x, tip.y, tip.z, v);
        b.p.set(tip.x + v.x * SWAY, tip.y, tip.z + v.z * SWAY);
      }
      this.idle(dt);
      if (!this.held && (this.stay -= dt) < 0) this.back();
    }
    b.looks.a.x = ss(0.4, 1, b.sleep) * 0.45;
    b.update(dt, ctx.camera);
    this.carry(dt, ctx.camera);
    const { at } = this.touch;
    at[0] = b.at[0];
    at[1] = b.at[1];
    at[2] = b.at[2];
    this.touch.r = b.air ? 0.3 : clamp(b.near * 0.05, 0.1, 0.22);
  }
}
const at = [0, 0, 0];

export default {
  id: 'magpie',
  order: 54,
  init(ctx) {
    const rig = makeRig(ctx, { name: 'magpie', bones: MAGPIE_BONES, build: (k) => buildMagpie(k), lod: [1.3, 5], shadowDetail: 1 }),
      body = new MagpieBody(ctx, rig),
      bird = new Magpie(ctx, body);
    let moulds = true;
    body.root.visible = false;
    ctx.scene.add(body.root);
    bird.glint = glint(ctx);
    bird.eyes = 0;
    ctx.scene.add(bird.glint);
    const begin = () => {
      if (!bird.choose()) return;
      bird.ready = true;
      bird.settle();
    };
    const off = [
      ctx.bus.on('world:built', begin),
      ctx.bus.on('ready', () => bird.ready || begin()),
      ctx.bus.on('day', () => {
        if (!bird.ready || bird.mode !== 'home') return;
        bird.held = '';
        if (bird.choose()) bird.back();
      }),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => strength > 0.35 && bird.ready && bird.startle()),
    ];
    extend(ctx.magpie, {
      get visible() {
        return bird.ready;
      },
      get at() {
        return body.at;
      },
      cry: () => bird.cry(),
      self: bird,
    });
    ctx.eggs.define('magpie', async () => {
      if (!bird.ready) begin();
      if (bird.mode !== 'home') bird.settle();
      body.sleepTo = 0;
      body.sleep = 0;
      await ctx.rig.flyTo({ at: [body.at[0], body.at[1], body.at[2]], dist: 0.78, az: body.h + 0.5, el: 0.12, r: 0.06 }); // small, or the lens takes the bow for the bird
      await new Promise((ok) => bird.rest(0.8).then(ok));
      if (bird.mode === 'home') bird.leave(true);
    });
    return {
      update(dt) {
        bird.update(dt);
        if (moulds && !rig.pending) {
          moulds = false;
          dropMagpie();
        }
      },
      dispose() {
        for (const o of off) o();
        ctx.touch.remove(bird.touch);
        body.dispose();
        for (const n in bird.things) bird.things[n].geometry.dispose();
        bird.glint.geometry.dispose();
      },
    };
  },
};
