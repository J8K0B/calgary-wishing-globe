// Paper from the rafters: a handful of it comes loose at one place, turns over and over on its way down, and lies about for a while. One call, made when it is
// needed and thrown away afterwards.
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector3 } from 'three';
import { DOME, GROUND } from '../../core/layout.js';
import { rng } from '../../core/random.js';
import { FLOOR, rowAt, toDome } from './shape.js';

const N = 260,
  LONG = 15; // seconds until the last of it is gone
const VERT = /* glsl */ `
in vec4 aBit, aWay; // four numbers of its own; which way it is blown, and how high the place is where it lands
uniform vec3 uFrom; uniform float uAge; flat out vec3 vPaper;
vec3 about(vec3 p, vec3 ax, float a){ float c = cos(a), s = sin(a); return p*c + cross(ax, p)*s + ax*dot(ax, p)*(1. - c); }
`;
const WORLD = /* glsl */ `
{
  float t = max(uAge - aBit.x*1.6, 0.), fall = .30 + .16*aBit.y; vec3 at = uFrom + aWay.xyz*(1. - exp(-t*1.5));
  float drop = fall*(t - .7*(1. - exp(-t/.7))), high = at.y - aWay.w, k = clamp(drop/high, 0., 1.), flying = 1. - smoothstep(.93, 1., k);
  at.y -= min(drop, high) - .004*aBit.z; at.xz += .07*flying*smoothstep(0., .6, t)*vec2(sin(t*(2.2 + aBit.y) + aBit.z*40.), cos(t*(1.8 + aBit.z) + aBit.w*40.));
  vec3 p = vec3(position.x*.036, 0., position.y*.021), N = vec3(0.,1.,0.), ax = normalize(vec3(aBit.y - .5, .1, aBit.z - .5));
  float turn = (t*(4. + 4.*aBit.w) + aBit.x*30.)*flying;
  p = about(about(p, vec3(0.,1.,0.), aBit.w*6.28), ax, turn); N = about(N, ax, turn);
  float size = smoothstep(0., .12, t)*smoothstep(${LONG.toFixed(1)}, ${(LONG - 3).toFixed(1)}, uAge + aBit.z*1.5);
  wp = size > 0. ? at + p*size : vec3(0., -60., 0.); wn = N;
  vPaper = aBit.w < .42 ? vec3(.68,.030,.022) : aBit.w < .74 ? vec3(.88,.85,.78) : vec3(1.,.50,.09);
}
`;

export class Shower {
  constructor(ctx, from) {
    const r = rng('dome:shower'),
      g = new InstancedBufferGeometry(),
      bit = new Float32Array(N * 4),
      way = new Float32Array(N * 4),
      at = toDome(from);
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < N; i++) {
      const a = r() * Math.PI * 2,
        q = 0.15 + 0.75 * Math.sqrt(r()),
        x = at[0] + Math.sin(a) * q,
        z = at[2] + Math.cos(a) * q,
        far = Math.hypot(x, z);
      let y = FLOOR.y;
      for (let row = 0; row < 10; row++) if (rowAt(row, Math.atan2(x, z)).r < far) y = rowAt(row, Math.atan2(x, z)).y;
      bit.set([r(), r(), r(), r()], i * 4);
      way.set([Math.sin(a + DOME.h) * q, 0.12 * r(), Math.cos(a + DOME.h) * q, GROUND + y + 0.006], i * 4);
    }
    g.setAttribute('aBit', new InstancedBufferAttribute(bit, 4));
    g.setAttribute('aWay', new InstancedBufferAttribute(way, 4));
    this.U = { uFrom: { value: new Vector3(...from) }, uAge: { value: 0 } };
    this.mesh = new Mesh(
      g,
      ctx.mat.make({
        name: 'dome-paper',
        params: { side: DoubleSide },
        vertexPars: VERT,
        vertexWorld: WORLD,
        fragPars: 'flat in vec3 vPaper;',
        surface: 's.albedo = vPaper; s.rough = .8; s.sss = .6; s.snowable = 0.; s.emissive += vPaper*.05;',
        uniforms: this.U,
        depth: false,
      }),
    );
    this.mesh.name = 'dome:shower';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    ctx.scene.add(this.mesh);
  }
  /** true as long as there is something to see */
  update(dt) {
    this.U.uAge.value += dt;
    return this.U.uAge.value < LONG + 0.2;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
