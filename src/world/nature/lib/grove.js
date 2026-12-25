import { BatchedMesh, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from '../../../core/kit.js';
import { LAYER } from '../../../core/layers.js';
import { flags } from '../../../core/flags.js';
import { mosaic } from '../../../core/mosaic.js';
import { SOFT, sight } from '../../../core/sight.js';
import { TAU, clamp, damp, lerp, rng, smoothstep } from '../../../core/random.js';
import { treeMaterial } from './substance.js';

// The grove keeps every free-standing tree and shrub in one draw call, however many species there are.
//
//   const g = groveOf(ctx);
//   g.add({ id, centre: Vector3, radius, build(k), solid(k) });   // build runs for k.d = 1 and 0, later for 2, and once with k.cast = true: a plain, slightly slimmer body for shadows.
//                                                        // solid is what the snow plan sees from above: trunks and low domes, not pads, or the ground would show bare discs
//   g.commit();                                          // after the last add of a system
//
// Each tree picks its own level of detail inside that one mesh, by its distance and by how sharply the lens shows it; the one the visitor flies to has its
// finest. The macro body (detail 2) is made in idle time, nearest first, and needles come from sprig({ name, build, max }): one instanced mesh per
// species that dresses only the tree or two under the visitor's nose, and the one he flies to, and of these only what is in the picture.
const groves = new WeakMap();
export const groveOf = (ctx) => {
  if (!groves.has(ctx)) groves.set(ctx, new Grove(ctx));
  return groves.get(ctx);
};
const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(f, 60));

class Grove {
  constructor(ctx) {
    this.ctx = ctx;
    this.items = [];
    this.casters = [];
    this.solids = [];
    this.mat = treeMaterial(ctx);
    this.batch = this.shade = this.solid = null;
    this.many = ctx.renderer.extensions.has('WEBGL_multi_draw');
    this.held = this.cast = this.sunk = this.bias = 0;
    this.since = null;
    this.species = new Map();
    this.busy = false;
    this.sprigs = [];
    ctx.engine.updaters.push(this);
    ctx.works?.sources.push(this);
    ctx.bus.on('world:built', () => {
      this.built = true;
      this.gather();
    });
    // detailed: the workshop has closed, and what it could not make is made here
    for (const e of ['entered', 'detailed'])
      ctx.bus.on(e, () => {
        this.eager = true;
        this.next();
      });
  }
  /** The instanced foliage of a species, shared by every module that grows it. */
  sprig(o) {
    if (!this.species.has(o.name)) {
      const q = new Sprigs(this.ctx, o);
      this.species.set(o.name, q);
      this.sprigs.push(q);
    }
    return this.species.get(o.name);
  }
  geometry(item, d, cast = false) {
    const k = new Kit({ detail: d, name: item.id });
    k.cast = cast;
    item.build(k);
    return k.build();
  }
  /** near, mid: distances to the crown at which detail 2 and detail 1 begin. lazy: make the macro body only when someone comes close.
   *  recipe: how the workshop can make the same tree (core/works/bench.js). */
  add({ id, centre, radius, build, recipe = null, near = 2.6, mid = 6.5, cast = true, solid = null, lazy = false }) {
    const item = { id, centre, radius, build, recipe, near, mid, lazy, shown: 0, geo: [], ids: [], mesh: null };
    item.geo[1] = this.geometry(item, 1);
    item.geo[0] = this.geometry(item, 0);
    if (cast) this.casters.push(this.geometry(item, 0, true));
    if (solid) {
      const k = new Kit({ detail: 0, name: id });
      solid(k);
      this.solids.push(k.build());
    }
    this.items.push(item);
    return item;
  }
  /** Extra shadow and top-down geometry (world space) from pieces that keep out of the stage's own proxy. */
  caster(cast, solid) {
    if (cast) this.casters.push(cast);
    if (solid) this.solids.push(solid);
  }
  commit() {
    if (this.built) this.gather(); // while the world is being built the batch waits for the last tree
    // tree by tree
    if (this.casters.length !== this.cast) {
      this.cast = this.casters.length;
      this.shade = this.unseen(this.shade, this.casters, 'trees:shadow', LAYER.SHADOW);
      let n = 0;
      mosaic(this.shade, this.ctx, [0, ...this.casters.map((g) => (n += g.index.count))], { shadow: true });
    }
    if (this.solids.length !== this.sunk) {
      this.sunk = this.solids.length;
      this.solid = this.unseen(this.solid, this.solids, 'trees:solid', LAYER.SOLID);
    }
    this.ctx.engine.shadowDirty = true;
  }
  /** Pour every tree's middle and far body into the one batch. */
  gather() {
    const { ctx, items } = this;
    if (items.length !== this.held) {
      this.held = items.length;
      const all = items.flatMap((t) => [t.geo[0], t.geo[1]]),
        verts = all.reduce((n, g) => n + g.attributes.position.count, 0),
        idx = all.reduce((n, g) => n + g.index.count, 0);
      this.batch?.removeFromParent();
      this.batch?.geometry.dispose();
      this.batch?.dispose?.();
      let b,
        n = 0;
      if (this.many) {
        b = new BatchedMesh(items.length, verts, idx, this.mat);
        for (const t of items) {
          t.ids = [b.addGeometry(t.geo[0]), b.addGeometry(t.geo[1])];
          t.slot = b.addInstance(t.ids[t.shown ? 1 : 0]);
        }
      } else {
        // Firefox cannot draw a batch in one call, but one for every tree. There all of them are one mesh, and an index names those that are wanted. To whoever asks, it answers like the batch
        const form = items.map((t) => (t.shown ? 1 : 0)),
          there = items.map(() => true);
        b = new Mesh(mergeGeometries(all, false), this.mat);
        items.forEach((t, i) => {
          t.slot = i;
          t.ids = [0, 1];
        });
        b.setVisibleAt = (i, yes) => {
          there[i] = yes;
        };
        b.setGeometryIdAt = (i, d) => {
          form[i] = d;
        };
        mosaic(b, ctx, [0, ...all.map((g) => (n += g.index.count))], {
          take: (i) => there[i >> 1] && form[i >> 1] === (i & 1),
          always: true,
        });
      }
      for (const t of items) if (t.shown === 2) b.setVisibleAt(t.slot, false);
      b.name = 'trees';
      b.receiveShadow = true;
      b.matrixAutoUpdate = false;
      b.frustumCulled = false;
      this.batch = b;
      ctx.scene.add(b);
    }
  }
  unseen(old, geometries, name, layer) {
    old?.geometry.dispose();
    old?.removeFromParent();
    if (!geometries.length) return null;
    const m = new Mesh(mergeGeometries(geometries, false), this.mat);
    m.name = name;
    m.matrixAutoUpdate = m.frustumCulled = false;
    m.castShadow = layer === LAYER.SHADOW;
    m.customDepthMaterial = this.mat.depthMaterial;
    m.layers.set(layer);
    this.ctx.scene.add(m);
    return m;
  }
  /** Give one tree its macro body: from the workshop, or built here. */
  finish(t, made = null) {
    if (t.mesh) return t.mesh;
    const m = (t.mesh = new Mesh(made || this.geometry(t, 2), this.mat));
    m.name = `${t.id}:2`;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.visible = false;
    this.ctx.scene.add(m);
    this.ctx.engine.rehearsal?.upload(m);
    return m; // on the graphics card before anyone comes near
  }
  /** What the workshop may make: all but the lazy ones, and those as soon as they are wanted. */
  pending() {
    return this.items.filter((t) => !t.mesh && t.recipe && (t.wanted || !t.lazy));
  }
  /** The next macro body, soon, unless the workshop will see to it. It holds the page up for a moment, so it waits until no hand is turning the globe:
   *  for the tree one stands before a breath, 2.5 seconds at most, since its middle form is there already; for the others longer. */
  next() {
    if (this.busy) return;
    const {
        camera: { position: c },
        rig,
        engine,
        works,
      } = this.ctx,
      far = (t) => t.centre.distanceToSquared(c) - (t.wanted ? 1e6 : 0);
    const todo = () =>
      this.items.filter(
        (t) =>
          !t.mesh && ((this.eager && !t.lazy) || t.wanted) && !works?.taken.has(t) && !(t.recipe && works?.open && !works.refused.has(t)),
      );
    if (!todo().length) return;
    this.busy = true;
    this.since ??= performance.now();
    idle(() => {
      const t = todo().sort((a, b) => far(a) - far(b))[0],
        [still, most] = t?.wanted ? [0.3, 2500] : [1, 8000];
      if (t && (engine.hold || (rig?.idle < still && performance.now() - this.since < most))) {
        setTimeout(() => {
          this.busy = false;
          this.next();
        }, 150);
        return;
      }
      this.busy = false;
      this.since = null;
      if (t) {
        this.finish(t);
        this.next();
      }
    });
  }
  /** The detail that a tree deserves in one look at it. */
  level(t, s, bias) {
    const { centre, radius: r } = t,
      away = s.eye.distanceTo(centre),
      d = Math.max(0, away - r * 0.8) / bias,
      blur = s.blur(Math.max(0, away - r), away + r),
      two = t.shown > 1 ? 1.08 : 1,
      one = t.shown > 0 ? 1.08 : 1;
    return d < t.near * two && blur < SOFT.fine * two ? 2 : d < t.mid * one && blur < SOFT.middle * one ? 1 : 0;
  }
  update(dt = 0) {
    const { ctx, batch } = this;
    if (!batch) return;
    const s = sight(ctx),
      bias = ctx.quality.s.lodBias,
      star = s.goal?.tree ?? null; // the four pines and the cedar that have a name say whose they are
    const aim = ctx.stage?.aim,
      soon = aim?.soon ? aim.then : null,
      rests = aim?.arrived === 1 && bias === this.bias;
    this.bias = bias; // like the pieces: what a tree will need on arrival it has underway, and then it stays as it is, unless the tier changes
    for (const t of this.items) {
      let want = t.id === star ? 2 : Math.max(this.level(t, s, bias), soon?.sees(t.centre, t.radius) ? this.level(t, soon, bias) : 0);
      if (rests && want < 2 && want !== t.shown && s.sees(t.centre, t.radius)) want = t.shown;
      if (want === 2 && !t.mesh) {
        if (flags.still) this.finish(t);
        else {
          t.wanted = true;
          this.next();
          want = 1;
        }
      }
      if (want === t.shown) continue;
      t.shown = want;
      if (t.mesh) t.mesh.visible = want === 2;
      batch.setVisibleAt(t.slot, want !== 2);
      if (want !== 2) batch.setGeometryIdAt(t.slot, t.ids[want]);
    }
    for (const q of this.sprigs) q.update(s, bias, star, dt);
  }
}

const m4 = new Matrix4(),
  q1 = new Quaternion(),
  q2 = new Quaternion(),
  up = new Vector3(0, 1, 0),
  sc = new Vector3(),
  at = new Vector3(),
  SIZE = 0.16;
/** Macro foliage of one species: a tuft or spray instanced over the nearest trees. Each sprig grows out of its twig as the camera comes near, so nothing pops.
 *  Farther off, and where the lens is soft, there are fewer and larger ones: those too come and go by growing. On the tree the visitor flies to they reach farther, and a little on its neighbour. */
class Sprigs {
  constructor(ctx, { name, build, max }) {
    this.ctx = ctx;
    this.sets = [];
    this.ids = new Set();
    this.max = max;
    this.served = '';
    this.share = this.focus = this.near = 0;
    this.eye = new Vector3();
    this.look = new Quaternion();
    const k = new Kit({ detail: 2, name });
    build(k);
    const mat = treeMaterial(ctx);
    const m = (this.mesh = new InstancedMesh(k.build(), mat, max));
    m.name = name;
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.instanceColor = new InstancedBufferAttribute(new Float32Array(max * 3), 3);
    mat.live.uSprig.value.set(90, 99);
    ctx.scene.add(m); // the shader could let them grow as well, but it does not know which tree matters
  }
  /** sites: [{ p, d, s, w, ph, tone }] in world space, in any order: they are shuffled so that a part of them covers the whole tree. */
  add({ id, centre, radius, sites }) {
    const r = rng(`sprigs:${id}`),
      list = r.shuffle(sites),
      mat = new Float32Array(list.length * 16),
      col = new Float32Array(list.length * 3);
    list.forEach((s, i) => {
      q1.setFromUnitVectors(up, s.d);
      q2.setFromAxisAngle(up, s.spin ?? r() * TAU);
      m4.compose(s.p, q1.multiply(q2), sc.setScalar(s.s)).toArray(mat, i * 16);
      col.set([s.w ?? 0, s.ph ?? 0, s.tone ?? 1], i * 3);
    });
    this.ids.add(id);
    this.sets.push({ id, centre, radius, mat, col, n: list.length, d: 0, more: 0, reach: 0 });
  }
  update(s, bias, star, dt) {
    const { eye } = s,
      { mesh, ctx } = this,
      near = 3.6 * bias,
      look = ctx.camera.quaternion,
      among = this.ids.has(star),
      list = [];
    let still = near === this.near;
    this.near = near;
    for (const t of this.sets) {
      const more = !among ? 0 : t.id === star ? 1 : 0.5;
      if (t.more !== more) {
        t.more = flags.still || Math.abs(more - t.more) < 0.01 ? more : damp(t.more, more, 3, dt);
        still = false;
      }
      t.reach = near * (1 + 0.9 * t.more);
      t.d = t.id === star ? -9 : eye.distanceTo(t.centre) - t.radius;
      if (t.d < t.reach) list.push(t);
    }
    list.sort((p, q) => p.d - q.d);
    const served = list.map((t) => t.id).join();
    const share = ctx.quality.s.grass ?? 1;
    if (
      still &&
      share === this.share &&
      served === this.served &&
      (!list.length ||
        (Math.abs(s.focus - this.focus) < 0.02 * s.focus &&
          eye.distanceToSquared(this.eye) < 1e-4 &&
          Math.abs(look.dot(this.look)) > 0.99999))
    )
      return;
    this.served = served;
    this.share = share;
    this.focus = s.focus;
    this.eye.copy(eye);
    this.look.copy(look);
    const most = Math.round(this.max * (0.4 + 0.6 * share));
    let n = 0;
    for (const t of list) n = this.lay(t, s, n, most, share); // that tree is served first, then the others, nearest first, until all are laid
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) {
      this.send(mesh.instanceMatrix, n);
      this.send(mesh.instanceColor, n);
    }
  }
  send(q, n) {
    q.clearUpdateRanges();
    q.addUpdateRange(0, n * q.itemSize);
    q.needsUpdate = true;
  }
  /** Lay out those of one tree that are in the picture, from place n on. */
  lay(t, s, n, most, share) {
    const { reach } = t,
      M = this.mesh.instanceMatrix.array,
      C = this.mesh.instanceColor.array;
    for (let i = 0; i < t.n && n < most; i++) {
      const o = i * 16,
        d = s.eye.distanceTo(at.set(t.mat[o + 12], t.mat[o + 13], t.mat[o + 14]));
      if (d > reach || !s.sees(at, SIZE)) continue;
      const keep = lerp(1, 0.5, smoothstep(0.35 * reach, 0.95 * reach, d)) * clamp(1 - (s.blur(d) - SOFT.fine) / 0.025, 0.35, 1),
        grown = clamp((share * keep - i / t.n) / 0.06) * (1 + 0.45 * (1 - keep)) * (1 - smoothstep(0.7 * reach, reach, d));
      if (grown < 0.02) continue;
      const q = n * 16,
        c = n * 3;
      for (let k = 0; k < 16; k++) M[q + k] = k < 12 ? t.mat[o + k] * grown : t.mat[o + k];
      for (let k = 0; k < 3; k++) C[c + k] = t.col[i * 3 + k];
      n++;
    }
    return n;
  }
}

/** Give a stage piece the plant material. Returns a function for update(): it catches detail 2, which the stage builds later. */
export function dress(ctx, h, part = 'garden') {
  const mat = treeMaterial(ctx, part);
  let left = 3;
  const go = () => {
    if (left)
      for (const m of Object.values(h.meshes))
        if (m.material !== mat) {
          m.material = mat;
          m.customDepthMaterial = mat.depthMaterial;
          left--;
        }
  };
  go();
  return go;
}
