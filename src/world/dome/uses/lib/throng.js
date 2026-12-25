// Many people on the floor who are there for the show: small plain figures, one draw call, and the shader dresses them and makes them dance (MANY in house.js).
// Whoever can be seen from close by should be a real one (h.folk): put a few of those in the first row.
//
//   const crowd = new Throng(ctx, h, [{ x, z, h, color, energy: 1, arms: .5 }, ...]);      what is left out is decided by the dice, the same on every visit
//   new Throng(ctx, h, people, { sticks: true })      everybody has a light stick in each hand, in the colour of their shirt
//   crowd.update();  h.own.uBeat.value.set(beats, how hard 0..1, arms in the air 0..1, swaying instead of jumping 0..1)      in every frame
import { InstancedBufferAttribute, InstancedMesh, Matrix4, Vector3 } from 'three';
import { DOME, GROUND } from '../../../../core/layout.js';
import { Kit, compose } from '../../../../core/kit.js';
import { col } from '../../../../core/palette.js';
import { rng } from '../../../../core/random.js';
import { FLOOR, INSIDE } from '../../shape.js';
import { part } from './spray.js';

const MIDDLE = new Vector3(DOME.x, GROUND + FLOOR.y, DOME.z);
const SHIRTS = ['signal', 'crimson', 'amber', 'turquoise', 'denim', 'riverBlue', 'felt', 'wine', 'ember', 'ink', 'slate', 'canvasDark'];

/** Everything anybody may wear, one part after another: [what it is, how much of an arm]. */
function figure(k, sticks) {
  const parts = [],
    is = (what, arm, fn) => {
      const from = k.count;
      fn();
      for (let i = from; i < k.count; i++) parts.push([what, arm]);
    },
    near = k.d > 0,
    c = { kind: 'cloth', color: 'canvas', snow: 0, crease: 2 },
    n = near ? 18 : 22; // Kit.seg makes 10 and 6 of them
  is(2, 0, () => k.lathe([[0.036, 0.004], [0.031, 0.185]], { scale: [1.1, 1, 0.8], seg: n, ...c })); // prettier-ignore
  is(1, 0, () => k.lathe(near ? [[0.043, 0.176], [0.046, 0.286], [0.034, 0.318], [0.012, 0.338]] : [[0.043, 0.176], [0.046, 0.29], [0.012, 0.338]], { scale: [1.12, 1, 0.8], seg: n, ...c })); // prettier-ignore
  if (near) is(3, 0, () => k.ball(0.034, { at: [0, 0.372, 0.002], scale: [0.92, 1.1, 0.97], sub: 2, ...c, kind: 'skin' }));
  else is(3, 0, () => k.lathe([[0.014, 0.336], [0.031, 0.356], [0.032, 0.386], [0, 0.41]], { seg: n, ...c, kind: 'skin' })); // prettier-ignore
  is(4, 0, () => k.lathe(near ? [[0.0335, 0.368], [0.0358, 0.388], [0.025, 0.41], [0, 0.4165]] : [[0.035, 0.37], [0.034, 0.395], [0, 0.4165]], { at: [0, 0, -0.004], seg: n, ...c })); // prettier-ignore
  is(5, 0, () => k.lathe([[0.066, 0.4], [0.034, 0.394], [0.03, 0.432], [0, 0.436]], { scale: [1, 1, 1.12], seg: n, ...c, crease: 0.9 })); // prettier-ignore
  is(6, 0, () => k.lathe(near ? [[0.0385, 0.38], [0.036, 0.4], [0.022, 0.424], [0, 0.431]] : [[0.0385, 0.38], [0.032, 0.414], [0, 0.431]], { seg: n, ...c, kind: 'wool' })); // prettier-ignore
  // the arms as they are when they are up, and what they hold
  for (const s of [-1, 1]) {
    is(1, 1, () => k.tube([[s * 0.046, 0.31, 0], [s * 0.066, 0.372, 0.012], [s * 0.056, 0.432, 0.026]], 0.0125, { seg: near ? 9 : 11, steps: near ? 3 : 4, caps: false, ...c })); // prettier-ignore
    is(3, 1, () => k.ball(0.014, { at: [s * 0.055, 0.443, 0.028], sub: near ? 1 : 2, ...c, kind: 'skin' }));
  }
  if (sticks)
    for (const s of [-1, 1]) is(8, 1, () => k.cyl(0.0062, 0.0062, 0.085, { at: [s * 0.058, 0.488, 0.036], rot: [0.2, 0, -s * 0.12], seg: near ? 9 : 11, kind: 'neon', color: 'window', snow: 0 })); // prettier-ignore
  else is(7, 1, () => k.ball(0.0125, { at: [-0.055, 0.466, 0.034], sub: near ? 1 : 2, kind: 'neon', color: 'window', snow: 0 }));
  return parts;
}

export class Throng {
  constructor(ctx, h, people, { sticks = false } = {}) {
    const R = rng(`${h.id}:throng`),
      n = people.length,
      soul = new InstancedBufferAttribute(new Float32Array(n * 4), 4),
      tone = new InstancedBufferAttribute(new Float32Array(n * 4), 4),
      M = new Matrix4(),
      shapes = [0, 1].map((detail) => {
        const k = new Kit({ detail, name: 'throng' }),
          parts = figure(k, sticks),
          g = part(k.build(), (v) => parts[v]);
        g.setAttribute('aSoul', soul);
        g.setAttribute('aTone', tone);
        return g;
      }),
      m = (this.mesh = new InstancedMesh(shapes[1], ctx.mat.kit, n));
    this.ctx = ctx;
    this.shapes = shapes;
    people.forEach((q, j) => {
      m.setMatrixAt(j, compose([q.x, q.y ?? FLOOR.y, q.z], [0, q.h ?? 0, 0], INSIDE * (q.size ?? 0.92 + 0.15 * R()), M));
      soul.array.set([q.phase ?? R(), q.energy ?? 0.6 + 0.4 * R(), q.arms ?? R(), 0], j * 4);
      const s = col(q.color ?? SHIRTS[Math.floor(R() * SHIRTS.length)]),
        hat = q.hat ?? (R() < 0.3 ? 1 : R() < 0.35 ? 2 : 0);
      tone.array.set([s.r, s.g, s.b, hat + R() * 0.9], j * 4);
    });
    m.name = `${h.id}:throng`;
    m.frustumCulled = false;
    h.group.add(m);
    this.triangles = shapes.map((g) => (g.index.count / 3) * n);
    h.undo(() => shapes.forEach((g) => g.dispose()));
  }
  /** Once a frame: arms and hands of a rounder kind for whoever comes close. */
  update() {
    const { ctx, mesh, shapes } = this,
      d = ctx.camera.position.distanceTo(MIDDLE),
      near = d < (mesh.geometry === shapes[1] ? 4.6 : 4.2) * (ctx.quality.s.lodBias ?? 1);
    mesh.geometry = shapes[near ? 1 : 0];
  }
}
