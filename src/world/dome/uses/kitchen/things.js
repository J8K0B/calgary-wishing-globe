// Small things that move: pancakes in the air, a dog's tail, the arms of a clock. All of a set in one draw call.
//
//   const things = new Things(ctx, h, 'breakfast', [(k) => pancake(k), ...]);      each modelled round its own pivot, in the units of the building
//   things.put(i, x, y, z, rx, ry, rz, s)                                          a point of the building, turned about y, then x, then z. s: size, 0 is not there
//   things.hide(i)   things.update()                                               update once a frame, after the last put()
//
// A builder may carry marks:  fine: true  one step finer (for the few that are looked at closely)
import { DetachedBindMode, Sphere, Vector3 } from 'three';
import { Kit } from '../../../../core/kit.js';
import { DOME } from '../../../../core/layout.js';
import { Bodies } from '../../../creatures/lib/crowd.js';
import { Y } from './craft.js';

const ONE = { root: [null, [0, 0, 0]] },
  { sin, cos } = Math;

export class Things {
  constructor(ctx, h, name, builds, { near = 4.6 } = {}) {
    this.ctx = ctx;
    this.near = near;
    const shapes = {},
      cast = builds.map((build, i) => {
        const id = `q${i}`;
        shapes[id] = [0, 1].map((d) => {
          const k = new Kit({ detail: d && build.fine ? 2 : d, name: `${name}:${i}`, skinned: true });
          build(k);
          return k.build();
        });
        return { design: { id, bones: ONE } };
      });
    this.bodies = new Bodies(ctx, cast, shapes, {
      name: `use:${name}:things`,
      sphere: new Sphere(new Vector3(0, Y + 0.5, 0), 2.1),
      heroes: 0,
      material: ctx.mat.kit,
    });
    for (const m of [this.bodies.shade, this.bodies.image]) m.removeFromParent(); // in here nothing throws a shadow, and the river does not look in
    this.mesh = this.bodies.mesh;
    this.mesh.bindMode = DetachedBindMode; // it hangs in the group of the set: points of the building are its points
    this.mesh.castShadow = false;
    this.mesh.visible = true;
    h.group.add(this.mesh);
    this.out = new Uint8Array(cast.length).fill(1);
    for (let i = 0; i < cast.length; i++) this.bodies.hide(i);
    this.middle = new Vector3(DOME.x, h.group.position.y + Y + 0.3, DOME.z);
  }
  put(i, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
    if (!(s > 0)) return this.hide(i);
    const { bodies } = this,
      a = bodies.bones.boneMatrices,
      o = bodies.who[i].first * 16,
      cx = cos(rx),
      sx = sin(rx),
      cy = cos(ry),
      sy = sin(ry),
      cz = cos(rz),
      sz = sin(rz);
    a[o] = (cy * cz + sy * sx * sz) * s;
    a[o + 1] = cx * sz * s;
    a[o + 2] = (cy * sx * sz - sy * cz) * s;
    a[o + 4] = (sy * sx * cz - cy * sz) * s;
    a[o + 5] = cx * cz * s;
    a[o + 6] = (sy * sz + cy * sx * cz) * s;
    a[o + 8] = sy * cx * s;
    a[o + 9] = -sx * s;
    a[o + 10] = cy * cx * s;
    a[o + 12] = x;
    a[o + 13] = y;
    a[o + 14] = z;
    a[o + 15] = 1;
    bodies.bones.fresh = true;
    this.out[i] = 0;
  }
  hide(i) {
    if (!this.out[i]) this.bodies.hide(i);
    this.out[i] = 1;
  }
  update() {
    const { bodies, out } = this,
      level = this.ctx.camera.position.distanceTo(this.middle) - 1.6 < this.near ? 1 : 0;
    for (let i = 0; i < out.length; i++) bodies.want[i] = out[i] ? -1 : level;
    bodies.arrange();
  }
  dispose() {
    this.mesh.removeFromParent();
    this.bodies.dispose();
  }
}
