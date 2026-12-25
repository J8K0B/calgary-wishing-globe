// People who move about on the floor of the Dome: world/people/folk.js, made for the inside of a hall. They throw no shadow into the plan of the sun and are not
// mirrored in the river, but they darken the floor under their feet; and whoever is close enough gets a face.
//
//   const band = h.folk([{ seed: 1, as: 'band' }, { seed: 2, carry: { foreR: (k, b) => {...} } }]);      one draw call, and one more for each face close by
//   band.put(i, { x, y, z, h, lean, tip, move, t, scale, o })      points of the building; y: the floor. Whoever keeps still needs that only once
//   band.where(i, 'foreR', [-.068, .18, 0], out)                   where a point of number i is now, given where it is at rest (a point of the building)
//   band.hide(i)
//
// Two joints more than people in the street have, `tool` and `ball`, both on the floor between the feet and turned with the body: for what is not in one hand only, a
// hockey stick, a ball that bounces. Draw it there in `carry`, move b.tool in the move, and put the hands on it with reach() (moves.js).
//
// Not everybody has to be a person: { thing: (k, on) => k.box(..., on('root')), bones } is a puck, an ice machine or a horse, in the scale of the street like all others,
// and costs no draw call of its own. bones: as in people/moves.js, if it has other joints than people.
import { BufferAttribute, BufferGeometry, Matrix4, SkinnedMesh, Sphere, Vector3 } from 'three';
import { Kit } from '../../../../core/kit.js';
import { DOME, GROUND } from '../../../../core/layout.js';
import { Bodies, Joints } from '../../../creatures/lib/crowd.js';
import { lookOf } from '../../../people/looks.js';
import { figure } from '../../../people/people.js';
import { BONES, MOVES } from '../../../people/moves.js';
import { FLOOR, INSIDE } from '../../shape.js';

const JOINTS = { ...BONES, tool: ['root', [0, 0, 0]], ball: ['root', [0, 0, 0]] },
  B = Object.fromEntries(Object.keys(JOINTS).map((n, i) => [n, i])),
  { sin, cos } = Math,
  ch = cos(DOME.h),
  sh = sin(DOME.h),
  PLAIN = {};
const numbers = (bones) => Object.fromEntries(Object.keys(bones).map((n, i) => [n, i]));
const shape = (who, detail, name) => {
  const k = new Kit({ detail, name, skinned: true });
  if (who.thing) {
    const N = numbers(who.bones);
    who.thing(k, (bone) => ({ bone: N[bone], snow: 0 }));
  } else figure(k, who.look, B, who.carry);
  return k.build();
};

export class Cast {
  /** near: from here on hands and noses are drawn; nose: from here on eyes and mouths; faces: how many of these at a time. patient(work): runs a list of small jobs in the
   *  idle moments of the page; without it everything is made at once. */
  constructor(ctx, { name, people, material, near = 3.4, nose = 1.25, faces = 3, far = 30, patient = null }) {
    this.ctx = ctx;
    this.near = near;
    this.nose = nose;
    this.far = far;
    this.sphere = new Sphere(new Vector3(DOME.x, GROUND + FLOOR.y + 0.5, DOME.z), 2.1);
    this.cast = people.map(({ seed = 1, as, carry, like, tone, thing, bones = JOINTS, ...own }, i) => ({
      id: `${name}:${i}`,
      carry,
      tone,
      like,
      thing,
      bones,
      look: thing ? { size: 1, ...own } : lookOf(seed, as, own),
    }));
    this.people = this.cast.map((c) => c.look);
    const sorts = new Map(); // one set of joints for each kind of body
    this.joints = this.cast.map(({ bones }) => sorts.get(bones) ?? sorts.set(bones, new Joints({ bones })).get(bones));
    this.base = new Float64Array(12);
    const n = people.length;
    this.out = new Uint8Array(n).fill(1);
    this.foot = new Float32Array(n * 3); // x, z, how dark
    this.last = new Array(n).fill(null);
    this.at = new Float32Array(n * 3); // where they stand in the world
    this.faces = Array.from({ length: Math.min(faces, n) }, () => ({ who: -1, mesh: null, shape: null }));
    this.fine = new Array(n).fill(null); // the finest shapes, made when somebody is first seen from so near
    this.moved = true;
    this.on = false;
    const shapes = {},
      design = {};
    const jobs = this.cast.map((c) => () => {
      if (this.gone) return;
      if (c.like != null) {
        design[c.id] = design[`${name}:${c.like}`];
        return;
      }
      design[c.id] = { id: c.id, bones: c.bones };
      shapes[c.id] = [shape(c, 0, name), shape(c, 1, name)];
    });
    jobs.push(() => {
      if (this.gone) return;
      this.material = material;
      this.bodies = new Bodies(
        ctx,
        this.cast.map((c) => ({ design: design[c.id], tone: c.tone })),
        shapes,
        { name, sphere: this.sphere, heroes: 0, material },
      );
      // what they would show to the sun and to the river
      for (const m of [this.bodies.shade, this.bodies.image]) m.removeFromParent();
      this.bodies.mesh.castShadow = false;
      for (let i = 0; i < n; i++) {
        this.bodies.hide(i);
        const p = this.last[i];
        if (p && !this.out[i]) this.put(i, p);
      }
      this.done?.();
    });
    this.ready = new Promise((r) => {
      this.done = r;
    });
    this.patient = patient;
    if (patient) patient(jobs);
    else for (const j of jobs) j();
  }
  get count() {
    return this.people.length;
  }
  put(i, p) {
    const { x = 0, y = FLOOR.y, z = 0, h = 0, lean = 0, tip = 0, move = 'stand', t = 0, scale = 1 } = p,
      o = p.o ?? PLAIN;
    this.out[i] = 0;
    this.moved = true;
    this.foot[i * 3] = x;
    this.foot[i * 3 + 1] = z;
    this.foot[i * 3 + 2] = Math.max(0, 1 - (y - FLOOR.y) * 7);
    if (!this.bodies) {
      this.last[i] = { ...p };
      return;
    }
    const s = scale * this.people[i].size * INSIDE,
      a = h + DOME.h,
      c = cos(a) * s,
      d = sin(a) * s,
      cl = cos(lean),
      sl = sin(lean),
      ct = cos(tip),
      st = sin(tip),
      m = this.base;
    // turned about y, tipped forward, then leaning to the side
    m[0] = c * cl + d * st * sl;
    m[1] = -c * sl + d * st * cl;
    m[2] = d * ct;
    m[3] = DOME.x + x * ch + z * sh;
    m[4] = ct * sl * s;
    m[5] = ct * cl * s;
    m[6] = -st * s;
    m[7] = GROUND + y;
    m[8] = -d * cl + c * st * sl;
    m[9] = d * sl + c * st * cl;
    m[10] = c * ct;
    m[11] = DOME.z - x * sh + z * ch;
    const b = this.joints[i].rest();
    seedless.seed = (i * 0.618) % 1;
    if (o !== PLAIN && o.seed === undefined) o.seed = seedless.seed;
    if (typeof move === 'function') move(b, t, o === PLAIN ? seedless : o);
    else if (!this.cast[i].thing) (MOVES[move] ?? MOVES.stand)(b, t, o === PLAIN ? seedless : o);
    this.bodies.pose(i, this.joints[i], m);
    this.at[i * 3] = m[3];
    this.at[i * 3 + 1] = m[7] + 0.17;
    this.at[i * 3 + 2] = m[11];
    this.solved = i;
  }
  /** Where a point of somebody's body is now, right after put(i). */
  where(i, bone, p, out) {
    if (this.solved !== i) return null;
    this.joints[i].point(bone, p, out);
    const x = out[0] - DOME.x,
      z = out[2] - DOME.z;
    out[0] = x * ch - z * sh;
    out[1] -= GROUND;
    out[2] = x * sh + z * ch;
    return out;
  }
  hide(i) {
    if (!this.out[i]) {
      this.bodies?.hide(i);
      this.moved = true;
    }
    this.out[i] = 1;
  }
  show(on) {
    if (this.on === on) return;
    this.on = on;
    if (!this.bodies) return;
    this.bodies.mesh.visible = on;
    if (!on) for (const f of this.faces) if (f.mesh) f.mesh.visible = false;
  }
  /** Once a frame, after put(). Returns false while nobody can be seen. */
  update() {
    const { bodies, ctx } = this;
    if (!bodies) return false;
    const d = ctx.camera.position.distanceTo(this.sphere.center) - 1.7,
      seen = d < this.far && this.out.some((q) => !q),
      bias = ctx.quality.s.lodBias ?? 1;
    this.show(seen);
    if (!seen) return false;
    const { want } = bodies,
      level = d < this.near * bias ? 1 : 0;
    for (let i = 0; i < want.length; i++) want[i] = this.out[i] ? -1 : level;
    if (d < this.nose) this.look(bias);
    else for (const f of this.faces) this.drop(f);
    for (const f of this.faces) if (f.who >= 0 && f.mesh?.visible) want[f.who] = -1;
    bodies.arrange();
    return true;
  }
  away(i) {
    const { at } = this;
    return this.ctx.camera.position.distanceToSquared(_v.set(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]));
  }
  /** The nearest ones get their finest shape, a mesh of its own on the same bones. */
  look(bias) {
    const limit = (this.nose * bias) ** 2;
    for (const f of this.faces) if (f.who >= 0 && (this.out[f.who] || this.away(f.who) > limit * 1.3)) this.drop(f);
    for (const f of this.faces) {
      if (f.who >= 0) continue;
      let best = -1,
        near = limit;
      for (let i = 0; i < this.count; i++) {
        const d = this.out[i] || this.cast[i].thing ? Infinity : this.away(i);
        if (d < near && !this.faces.some((q) => q.who === i)) {
          best = i;
          near = d;
        }
      }
      if (best < 0) break;
      const g = this.fine[best];
      if (!g) {
        // one at a time
        if (g === null) {
          this.fine[best] = undefined;
          const make = () => {
            if (this.gone) return;
            const c = this.cast[best];
            this.fine[best] = this.bind(shape(c.like != null ? this.cast[c.like] : c, 2, name(this)), this.bodies.who[best].first);
          };
          if (this.patient) this.patient([make], true);
          else make();
        }
        if (!this.fine[best]) break;
      }
      f.who = best;
      f.mesh ??= this.extra();
      f.mesh.geometry = this.fine[best];
      f.mesh.visible = true;
    }
  }
  drop(f) {
    if (f.who < 0) return;
    f.who = -1;
    if (f.mesh) f.mesh.visible = false;
  }
  bind(g, first) {
    const a = g.attributes.skinIndex.array,
      b = new Uint16Array(a.length);
    for (let i = 0; i < a.length; i++) b[i] = a[i] + first;
    g.setAttribute('skinIndex', new BufferAttribute(b, 4));
    g.boundingSphere = this.sphere;
    return g;
  }
  extra() {
    const m = new SkinnedMesh(new BufferGeometry(), this.material);
    m.name = `${this.bodies.mesh.name}:face`;
    m.matrixAutoUpdate = false;
    m.boundingSphere = this.sphere;
    m.receiveShadow = true;
    m.bind(this.bodies.bones, new Matrix4());
    this.ctx.scene.add(m);
    return m;
  }
  dispose() {
    this.gone = true;
    for (const f of this.faces) f.mesh?.removeFromParent();
    for (const g of this.fine) g?.dispose();
    this.bodies?.dispose();
  }
}
const name = (cast) => cast.bodies.mesh.name,
  seedless = { seed: 0 },
  _v = new Vector3();
