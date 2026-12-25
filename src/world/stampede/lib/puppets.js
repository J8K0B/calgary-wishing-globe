import { SkinnedMesh, Skeleton, Frustum, Matrix4, Sphere } from 'three';
import { Kit } from '../../../core/kit.js';
import { flags } from '../../../core/flags.js';
import { LAYER } from '../../../core/layers.js';
import { Choice } from '../../../core/mosaic.js';
import { SOFT, sight } from '../../../core/sight.js';
import { frustumOf } from '../../../core/slices.js';

// Many small rigid things that move one by one, drawn in one call.
//
// It is a skinned mesh whose "bones" are bare matrices in WORLD space, one per thing. Every gondola keeps its own shape, colour and
// riders (instancing would make them all alike), there is no scene graph to walk, and nothing is uploaded while nothing moves.
//
//   const p = new Puppets(ctx, { name: 'wheel:x', bones: 13, sphere, build(k, d) { k.box(1, 1, 1, { bone: 3, ... }); } });
//   p.move(3, matrix);  p.hide(3);  p.show(1);        // show(detail), -1 to hide the lot
//
//   name      the id of the piece, a colon, and whatever you like
//   bones     how many things there are. A primitive says with `bone` to which of them it belongs
//   sphere    a ball in the world that holds everything wherever it moves to
//   material  the kit's own if left out. It has the substances listed under MOVING in core/material.js and no others: no hay, no stone
//
//   onBone(k, 3, () => person(k, ...))     the same for a whole figure: everything built in there belongs to number 3
//
// Model each thing around the origin: its bone's matrix puts it into the world. Each picture, and the shadow map, gets only those things that
// are in it.
//
// show(2) allows the finest shapes, it does not order them. They are for things that are near and sharp, and for the piece the visitor has come
// to see: the part of the name before the colon. Like the pieces (core/stage.js) they take on underway what they will need on arrival, and then keep it.
const NEAR = 2.2;

/** Everything that fn builds belongs to this bone, whoever draws it: a person, a flag, a striped roof. */
export function onBone(k, bone, fn) {
  const had = Object.hasOwn(k, 'emit') ? k.emit : null;
  k.emit = (raw, o) => Object.getPrototypeOf(k).emit.call(k, raw, { ...o, bone });
  try {
    fn();
  } finally {
    if (had) k.emit = had;
    else delete k.emit;
  }
}
class Bones extends Skeleton {
  constructor(n) {
    super(
      Array.from({ length: n }, () => ({ matrixWorld: new Matrix4().makeScale(0, 0, 0) })),
      Array.from({ length: n }, () => new Matrix4()),
    );
    this.fresh = true;
  }
  update() {
    // called by the renderer once per frame; does something only if a matrix changed
    if (!this.fresh) return;
    this.fresh = false;
    for (let i = 0; i < this.bones.length; i++) this.bones[i].matrixWorld.toArray(this.boneMatrices, i * 16);
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}
const NOWHERE = new Matrix4().makeScale(0, 0, 0),
  STILL = new Matrix4(),
  light = new Frustum(),
  ball = new Sphere();

/** Put the triangles in the order of their bones, and note how large each thing is. */
function sorted(g, n) {
  const bone = g.attributes.skinIndex,
    p = g.attributes.position,
    idx = g.index.array,
    out = new idx.constructor(idx.length),
    starts = new Uint32Array(n + 1),
    balls = new Float32Array(n * 4),
    low = new Float32Array(n * 3).fill(Infinity),
    high = new Float32Array(n * 3).fill(-Infinity);
  for (let i = 0; i < idx.length; i += 3) starts[bone.getX(idx[i]) + 1] += 3;
  for (let i = 0; i < n; i++) starts[i + 1] += starts[i];
  const at = starts.slice();
  for (let i = 0; i < idx.length; i += 3) {
    const b = bone.getX(idx[i]),
      o = at[b];
    at[b] += 3;
    out[o] = idx[i];
    out[o + 1] = idx[i + 1];
    out[o + 2] = idx[i + 2];
  }
  for (let v = 0; v < p.count; v++) {
    const o = bone.getX(v) * 3;
    for (let k = 0; k < 3; k++) {
      const q = p.array[v * 3 + k];
      if (q < low[o + k]) low[o + k] = q;
      if (q > high[o + k]) high[o + k] = q;
    }
  }
  for (let i = 0; i < n; i++)
    if (starts[i + 1] > starts[i]) {
      let d = 0;
      for (let k = i * 3; k < i * 3 + 3; k++) {
        balls[k + i] = (low[k] + high[k]) / 2;
        d += (high[k] - low[k]) ** 2;
      }
      balls[i * 4 + 3] = Math.sqrt(d) / 2 + 0.01;
    }
  idx.set(out);
  g.index.needsUpdate = true;
  return { g, balls, eye: new Choice(g, starts), sun: new Choice(g, starts) };
}

export class Puppets {
  constructor(ctx, { name, bones, material = ctx.mat.kit, build, sphere, shadow = true }) {
    this.ctx = ctx;
    this.name = name;
    this.build = build;
    this.sets = [];
    this.detail = 1;
    this.near = flags.still;
    this.piece = name.split(':')[0];
    this.skeleton = new Bones(bones);
    const make = (tag, detail) => {
      const m = new SkinnedMesh(this.geo(detail), material);
      m.name = `${name}${tag}`;
      m.matrixAutoUpdate = false;
      m.boundingSphere = sphere || new Sphere(undefined, 50);
      m.customDepthMaterial = material.depthMaterial;
      m.bind(this.skeleton, STILL);
      ctx.scene.add(m);
      return m;
    };
    let set,
      s,
      soon,
      frustum,
      close,
      eye,
      seen = -9; // the picture that is being drawn
    const fine = (look, more) => {
      const from = Math.max(0, look.eye.distanceTo(ball.center) - ball.radius);
      return from < NEAR * ctx.quality.s.lodBias * more && look.blur(from, from + 2 * ball.radius) < SOFT.fine * more;
    };
    const needs = (i) => {
      const m = this.skeleton.bones[i].matrixWorld,
        r = set.balls[i * 4 + 3] * m.getMaxScaleOnAxis();
      if (r < 1e-4) return false;
      ball.center.fromArray(set.balls, i * 4).applyMatrix4(m);
      ball.radius = r;
      if (!frustum.intersectsSphere(ball)) return false;
      if (!eye) return !s || s.shades(ball.center, r);
      if (!close) {
        const more = this.near ? 1.1 : 1;
        close = fine(s, more) || (!!soon?.frustum.intersectsSphere(ball) && fine(soon, more));
      }
      return true;
    };
    this.mesh = make('', 1);
    this.mesh.receiveShadow = true;
    this.wear();
    this.mesh.onBeforeRender = (_, __, camera) => {
      if (camera !== ctx.camera || !(camera.layers.mask & 1)) return; // a rehearsal (core/works) looks through another layer and wants all of it
      const aim = ctx.stage?.aim,
        { frame } = ctx.engine,
        rests = aim?.arrived === 1 && frame - seen < 3;
      soon = aim?.soon ? aim.then : null;
      seen = frame;
      eye = true;
      s = sight(ctx);
      ({ frustum } = s);
      close = s.goal?.piece === this.piece && s.eye.distanceTo(this.mesh.boundingSphere.center) < 8;
      set = this.worn;
      set.eye.lay(set.g, needs);
      if (!flags.still && !rests) this.near = close;
    };
    this.mesh.onAfterRender = () => {
      this.worn.eye.lift(this.worn.g);
      this.wear();
    };
    if (shadow) {
      // a light twin casts the shadow
      const t = (this.twin = make(':shadow', 1));
      t.castShadow = true;
      t.layers.set(LAYER.SHADOW);
      t.onBeforeShadow = (_, __, camera, lamp) => {
        eye = false;
        s = camera === ctx.camera ? sight(ctx) : null;
        frustum = frustumOf(lamp, light);
        set = this.dark;
        set.sun.lay(set.g, needs);
      };
      t.onAfterShadow = () => this.dark.sun.lift(this.dark.g);
    }
    (ctx.rigs ??= new Set()).add(this); // macro detail is built in idle time, like the animals'
  }
  geo(d) {
    if (!this.sets[d]) {
      const k = new Kit({ detail: d, name: this.name, skinned: true });
      this.build(k, d);
      this.sets[d] = sorted(k.build(), this.skeleton.bones.length);
    }
    return this.sets[d].g;
  }
  get pending() {
    return !this.sets[2];
  }
  finish() {
    this.geo(2);
    this.wear();
  }
  /** Choose a level of detail, or -1 to hide everything. The coarse form is quickly made, and made when somebody asks for it. */
  show(d) {
    this.detail = d;
    const on = d >= 0;
    this.mesh.visible = on;
    if (d === 0) this.geo(0);
    if (this.twin) {
      this.twin.visible = on;
      this.twin.geometry = this.dark.g;
    }
    if (on) this.wear();
  }
  /** From how near the middle form is due. On the way into the globe not before one is inside: until then its foot and the widest shadows are in the picture as well. */
  get reach() {
    const { stage, engine } = this.ctx,
      aim = stage?.aim;
    return aim?.soon && !engine.view.inside && aim.then.eye.length() < 9 ? 0 : 13;
  }
  /** What casts the shadow: from afar the coarse form, or else the middle one. */
  get dark() {
    return this.sets[this.detail ? 1 : 0];
  }
  wear() {
    const q = this.sets[this.detail === 2 && !this.near ? 1 : Math.max(0, this.detail)] || this.sets[1];
    if (this.worn !== q) {
      this.worn = q;
      this.mesh.geometry = q.g;
    }
  }
  /** The shape of something changed: build again what had been built. */
  rebuild() {
    const had = [0, 1, 2].filter((d) => this.sets[d]);
    for (const q of this.sets) q?.g.dispose();
    this.sets = [];
    for (const d of had) this.geo(d);
    if (this.twin) this.twin.geometry = this.dark.g;
    this.wear();
  }
  matrix(i) {
    return this.skeleton.bones[i].matrixWorld;
  }
  move(i, m) {
    this.skeleton.bones[i].matrixWorld.copy(m);
    this.skeleton.fresh = true;
  }
  hide(i) {
    this.move(i, NOWHERE);
  }
  dispose() {
    for (const q of this.sets) q?.g.dispose();
    this.skeleton.dispose();
    this.mesh.removeFromParent();
    this.twin?.removeFromParent();
    this.ctx.rigs.delete(this);
  }
}
