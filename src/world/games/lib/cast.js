import { Sphere, Vector3 } from 'three';
import { Kit } from '../../../core/kit.js';
import { Bodies, Joints } from '../../creatures/lib/crowd.js';
import { Folk } from '../../people/folk.js';
import { lookOf } from '../../people/looks.js';
import { BONES, MOVES } from '../../people/moves.js';
import { figure } from '../../people/people.js';

// Folk (people/folk.js) with a few more talents, still in one draw call: some of them are heroes and have faces and fingers when one stands before them, some
// are things, a sled for instance, and anybody can be put anywhere in any position, on his head if need be.
//
//   new Cast(ctx, { name, centre, radius, near, nose, far, people: [{ seed, as, hero: true, ... }], things: [(k, b) => k.box(..., { ...b })] })
//   cast.put(i, { x, y, z, h, lean, move, t, scale, o })    as in Folk
//   cast.set(i, matrix, move, t, o)                         the same with a matrix for the place. Things come after the people: cast.thing(0, matrix)
//
// near: from there on everybody is drawn finer, nose: from there on the heroes and the things are drawn as fine as they get.
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])),
  ONE = { root: [null, [0, 0, 0]] };

export class Cast {
  constructor(ctx, { name, people, things = [], centre, radius = 1, near = 5.5, nose = 2.2, far = 80, shadow = true }) {
    Object.assign(this, { ctx, radius, near, nose, far, shadow, centre: new Vector3(...centre) });
    const shapes = {},
      build = (id, fine, fn) => {
        shapes[id] = [0, 1, ...(fine ? [2] : [])].map((detail) => {
          const k = new Kit({ detail, name, skinned: true });
          fn(k);
          return k.build();
        });
      },
      cast = [
        ...people.map(({ seed = 1, as, carry, hero, ...own }, i) => {
          const look = lookOf(seed, as, own),
            design = { id: `${name}:${i}`, bones: BONES };
          build(design.id, hero, (k) => figure(k, look, B, carry));
          return { design, look, hero };
        }),
        ...things.map((fn, i) => {
          const design = { id: `${name}:thing${i}`, bones: ONE };
          build(design.id, true, (k) => fn(k, { bone: 0 }));
          return { design, look: { size: 1 }, hero: true };
        }),
      ];
    this.people = cast.map((c) => c.look);
    this.fine = cast.map((c) => !!c.hero);
    this.first = people.length;
    this.bodies = new Bodies(ctx, cast, shapes, { name, sphere: new Sphere(this.centre, radius + 0.5), heroes: 1 });
    this.joints = new Joints({ bones: BONES });
    this.single = new Joints({ bones: ONE });
    this.base = new Float64Array(12);
    this.out = new Uint8Array(cast.length).fill(1);
    for (let i = 0; i < cast.length; i++) this.bodies.hide(i);
  }
  get count() {
    return this.people.length;
  }
  lay({ elements: e }, s) {
    const m = this.base;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) m[r * 4 + c] = e[c * 4 + r] * s;
      m[r * 4 + 3] = e[12 + r];
    }
    return m;
  }
  set(i, matrix, move, t = 0, o) {
    const b = this.joints.rest();
    (typeof move === 'function' ? move : MOVES[move])(b, t, { seed: (i * 0.618) % 1, ...o });
    this.bodies.pose(i, this.joints, this.lay(matrix, this.people[i].size));
    this.out[i] = 0;
  }
  thing(i, matrix) {
    this.single.rest();
    this.bodies.pose(this.first + i, this.single, this.lay(matrix, 1));
    this.out[this.first + i] = 0;
  }
  update() {
    const eye = this.ctx.camera.position.distanceTo(this.centre),
      d = eye - this.radius,
      seen = d < this.far && this.out.some((q) => !q);
    this.show(seen);
    if (!seen) return false;
    const { bodies } = this,
      last = bodies.want.length - 1;
    for (let i = 0; i <= last; i++) bodies.want[i] = this.out[i] ? -1 : this.fine[i] && d < this.nose ? 2 : d < this.near ? 1 : 0;
    bodies.arrange();
    if (this.shadow) bodies.shadow(0, last);
    bodies.mirror(0, last);
    return true;
  }
}
for (const m of ['put', 'hide', 'show', 'dispose']) Cast.prototype[m] = Folk.prototype[m];

/** Fill in `put` for cast.put or folk.put, which happens every frame and should leave no garbage. w: { x, y, z } in the world. */
export function stand(put, w, h, lean, move, t, scale, o) {
  put.x = w.x;
  put.y = w.y;
  put.z = w.z;
  put.h = h;
  put.lean = lean;
  put.move = move;
  put.t = t;
  put.scale = scale;
  put.o = o;
  return put;
}
