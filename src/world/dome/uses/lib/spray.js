// What flies about for a moment and lies down: ice from a skate, sand from a hoof, paper from the rafters. One draw call for all of it, and no work per frame: every
// scrap knows where it set off, when and how fast, and the shader does the rest (MANY in house.js).
//
//   const s = new Spray(ctx, h, { most: 160, shape: 'crumb' });          'crumb' (snow), 'grain' (sand), 'flake' (paper: flutters) or 'spark', or a shape of your own: (k) => ..., about 1 large
//   s.burst({ at: [x, y, z], n: 12, go: [vx, vy, vz], spread: .3, color: 'snow', size: .008, life: .7, fall: 2.6 })       a point of the building
import { InstancedBufferAttribute, InstancedMesh, DynamicDrawUsage, Color } from 'three';
import { Kit } from '../../../../core/kit.js';
import { DOME, GROUND } from '../../../../core/layout.js';
import { col } from '../../../../core/palette.js';

const ch = Math.cos(DOME.h),
  sh = Math.sin(DOME.h),
  tone = new Color();
const SHAPES = {
  crumb: (k) => k.ball(1, { sub: 2, kind: 'snow', color: 'snow', snow: 0 }),
  grain: (k) => k.ball(1, { sub: 2, kind: 'paint', color: 'sand', snow: 0 }),
  flake: (k) => k.box(1.5, 1, 0.05, { kind: 'paper', color: 'paper', snow: 0, bevel: 0 }),
  spark: (k) => k.box(0.5, 2, 0.5, { kind: 'flame', color: 'amber', snow: 0, bevel: 0 }),
};

/** Says of every point of an instanced shape what it is: see MANY in house.js. */
export function part(g, of) {
  const n = g.attributes.position.count,
    a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) a.set(of(i), i * 2);
  g.setAttribute('aPart', new g.attributes.position.constructor(a, 2));
  return g;
}

export class Spray {
  constructor(ctx, h, { most = 120, shape = 'crumb' } = {}) {
    this.ctx = ctx;
    const k = new Kit({ detail: 1, name: 'spray' });
    (SHAPES[shape] ?? shape)(k);
    const g = part(k.build(), () => [9, 0]);
    g.setAttribute('aSoul', new InstancedBufferAttribute(new Float32Array(most * 4), 4));
    g.setAttribute('aTone', new InstancedBufferAttribute(new Float32Array(most * 4), 4));
    this.mesh = new InstancedMesh(g, ctx.mat.kit, most);
    this.mesh.name = `${h.id}:spray`;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.data = this.mesh.instanceMatrix.array;
    this.data.fill(0);
    for (let i = 0; i < most; i++) this.data[i * 16 + 3] = -1e4;
    this.most = most;
    this.next = 0;
    this.until = -1;
    this.mesh.visible = false;
    // the numbers of a scrap are places in the world, whatever frame the mesh hangs in
    this.mesh.matrixAutoUpdate = false;
    h.group.add(this.mesh);
    this.r = Math.random;
  }
  burst({
    at,
    n = 10,
    go = [0, 0.6, 0],
    spread = 0.3,
    area = 0.01,
    color = 'snow',
    size = 0.007,
    life = 0.7,
    fall = 2.6,
    drag = 0.6,
    spin = 5,
    late = 0,
  }) {
    const { data, r } = this,
      now = this.ctx.u.uTime.value,
      colours = Array.isArray(color) ? color : null;
    if (!colours) tone.copy(col(color));
    for (let i = 0; i < n; i++) {
      const o = this.next * 16;
      this.next = (this.next + 1) % this.most;
      const x = at[0] + (r() - 0.5) * 2 * area,
        z = at[2] + (r() - 0.5) * 2 * area,
        vx = go[0] + (r() - 0.5) * 2 * spread,
        vz = go[2] + (r() - 0.5) * 2 * spread,
        long = life * (0.6 + 0.8 * r()),
        start = now + late * r();
      if (colours) tone.copy(col(colours[Math.floor(r() * colours.length)]));
      data[o] = DOME.x + x * ch + z * sh;
      data[o + 1] = GROUND + at[1] + r() * area;
      data[o + 2] = DOME.z - x * sh + z * ch;
      data[o + 3] = start;
      data[o + 4] = vx * ch + vz * sh;
      data[o + 5] = go[1] * (0.5 + 0.8 * r());
      data[o + 6] = -vx * sh + vz * ch;
      data[o + 7] = long;
      data[o + 8] = tone.r;
      data[o + 9] = tone.g;
      data[o + 10] = tone.b;
      data[o + 12] = size * (0.6 + 0.8 * r());
      data[o + 13] = fall;
      data[o + 14] = drag;
      data[o + 15] = spin * (0.6 + 0.8 * r());
      this.until = Math.max(this.until, start + long);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = true;
  }
  /** Not drawn while nothing flies. */
  update() {
    if (this.mesh.visible && this.ctx.u.uTime.value > this.until) this.mesh.visible = false;
  }
}
