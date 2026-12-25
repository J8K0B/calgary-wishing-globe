// People who move.
//
//   const crowd = new Folk(ctx, { name: 'skaters', centre: [x, y, z], radius: 1.4, people: [{ seed: 1, as: 'skater' }, ...] });      one draw call for all of them
//   crowd.put(i, { x, y, z, h, lean, move: 'skate', t, scale, o })      where number i stands and what they are doing, in every frame in which something changes
//   crowd.hide(i)     crowd.show(on)     crowd.update()  once a frame, after put(): chooses how fine everybody is drawn; returns false while nobody can be seen
//
//   const one = puppet(ctx, { name: 'roper', seed: 4, as: 'western' });     a single one, as a rig: one.root, one.bones, one.act('lasso', t, o), one.update(ctx.camera)
//
// A crowd is mirrored in the river and throws shadows. It costs one call, and one more for the shadow.
import { Sphere, Vector3 } from 'three';
import { Kit } from '../../core/kit.js';
import { makeRig } from '../../core/rig.js';
import { Bodies, Joints } from '../creatures/lib/crowd.js';
import { lookOf } from './looks.js';
import { figure } from './people.js';
import { BONES, MOVES, joints, rest } from './moves.js';

const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i]));
const shape = (look, detail, name, carry) => {
  const k = new Kit({ detail, name, skinned: true });
  figure(k, look, B, carry);
  return k.build();
};

export class Folk {
  /** near: from here on everybody has a face you could know, more or less; far: beyond it nobody is drawn. */
  constructor(ctx, { name, people, centre, radius = 1, near = 5.5, far = 80, shadow = true }) {
    this.ctx = ctx;
    this.centre = new Vector3(...centre);
    this.radius = radius;
    this.near = near;
    this.far = far;
    this.shadow = shadow;
    const shapes = {},
      cast = people.map(({ seed = 1, as, carry, ...own }, i) => {
        const look = lookOf(seed, as, own),
          design = { id: `${name}:${i}`, bones: BONES };
        shapes[design.id] = [shape(look, 0, name, carry), shape(look, 1, name, carry)];
        return { design, look };
      });
    this.people = cast.map((c) => c.look);
    this.bodies = new Bodies(ctx, cast, shapes, { name, sphere: new Sphere(this.centre, radius + 0.5), heroes: 0 });
    this.joints = new Joints({ bones: BONES });
    this.base = new Float64Array(12);
    this.out = new Uint8Array(people.length).fill(1);
    for (let i = 0; i < people.length; i++) this.bodies.hide(i);
  }
  get count() {
    return this.people.length;
  }
  put(i, { x, y, z, h = 0, lean = 0, move = 'stand', t = 0, scale = 1, o }) {
    const s = scale * this.people[i].size,
      c = Math.cos(h) * s,
      d = Math.sin(h) * s,
      cl = Math.cos(lean),
      sl = Math.sin(lean),
      m = this.base;
    // turned about y, then leaning to the side
    m[0] = c * cl;
    m[1] = -c * sl;
    m[2] = d;
    m[3] = x;
    m[4] = sl * s;
    m[5] = cl * s;
    m[6] = 0;
    m[7] = y;
    m[8] = -d * cl;
    m[9] = d * sl;
    m[10] = c;
    m[11] = z;
    const b = this.joints.rest();
    (typeof move === 'function' ? move : (MOVES[move] ?? MOVES.stand))(b, t, { seed: (i * 0.618) % 1, ...o });
    this.bodies.pose(i, this.joints, m);
    this.out[i] = 0;
  }
  hide(i) {
    if (!this.out[i]) this.bodies.hide(i);
    this.out[i] = 1;
  }
  show(on) {
    if (this.on === on) return;
    this.on = on;
    this.bodies.show(on);
  }
  update() {
    const d = this.ctx.camera.position.distanceTo(this.centre) - this.radius,
      seen = d < this.far && this.out.some((q) => !q);
    this.show(seen);
    if (!seen) return false;
    const { bodies } = this;
    for (let i = 0; i < bodies.want.length; i++) bodies.want[i] = this.out[i] ? -1 : d < this.near ? 1 : 0;
    bodies.arrange();
    if (this.shadow) bodies.shadow(0, bodies.want.length - 1);
    bodies.mirror(0, bodies.want.length - 1);
    return true;
  }
  dispose() {
    this.bodies.dispose();
  }
}

/** One person of their own, with the finest detail when the camera comes near. */
export function puppet(ctx, { name, seed = 1, as, carry, scale = 1, lod = [2.2, 7], ...own }) {
  const look = lookOf(seed, as, own),
    rig = makeRig(ctx, { name: `person:${name}`, bones: BONES, lod, build: (k, bones) => figure(k, look, bones, carry) }).spawn({
      scale: scale * look.size,
    }),
    b = joints();
  for (const n in rig.bones) rig.bones[n].rotation.order = 'YXZ';
  rig.look = look;
  rig.act = (move, t, o) => {
    (typeof move === 'function' ? move : (MOVES[move] ?? MOVES.stand))(rest(b), t, { seed: (seed * 0.618) % 1, ...o });
    for (const n in b) {
      const q = rig.bones[n],
        j = b[n],
        p = q.userData.rest;
      q.position.set(p.x + j.x, p.y + j.y, p.z + j.z);
      q.rotation.set(j.rx, j.ry, j.rz);
    }
  };
  return rig;
}
