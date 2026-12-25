// Warm water with light on the bottom of it that never rests, and rings round everybody who moves in it.
//
//   const water = new Pool(ctx, h, { x, z, y, r, wave, turn });      wave: how far it is from being round. y: how high it stands (a point of the building)
//   water.stir(i, x, z, how)                                          one of six who make rings, 0 none
//   shore(pool, a, more)                                              a point on its edge, `more` further out: for the rim and everything that stands round it
import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3, Vector4 } from 'three';
import { TAU } from '../../../../core/random.js';

const { sin, cos } = Math,
  MOST = 6;
const wide = ({ r, wave, turn }, a) => r * (1 + wave * cos(2 * (a - turn)) + wave * 0.45 * cos(3 * a + turn));
export const shore = (pool, a, more = 0, out = [0, 0]) => {
  const r = wide(pool, a) + more;
  out[0] = pool.x + sin(a) * r;
  out[1] = pool.z + cos(a) * r;
  return out;
};

const PARS = /* glsl */ `
uniform vec4 uWho[${MOST}]; uniform float uGlow, uPace;
varying vec3 vIn;
/** Threads of light, where the waves gather it. */
float web(vec2 p, float t){
  vec2 w = vec2(vnoise(vec3(p*.8, t*.23)), vnoise(vec3(p.yx*.8 + 7.3, t*.21)))*2.1;
  float a = 1. - abs(vnoise(vec3(p + w, t*.33))*2. - 1.), b = 1. - abs(vnoise(vec3(p*1.63 - w*.9 + 3.1, t*.41))*2. - 1.);
  return a*a*a*a*a*a*.85 + b*b*b*b*b*b*b*b*.6;
}
`;
const SURFACE = /* glsl */ `
  float t = uTime*uPace, edge = clamp(vIn.z, 0., 1.);
  vec2 slope = vec2(vnoise(vec3(vIn.xy*26., t*.7)) - .5, vnoise(vec3(vIn.yx*26. + 5., t*.6)) - .5)*.22 + vec2(vnoise(vec3(vIn.xy*9., t*.5)) - .5, vnoise(vec3(vIn.yx*9. + 2., t*.45)) - .5)*.20;
  float foam = 0.;
  for (int i = 0; i < ${MOST}; i++) {
    vec4 w = uWho[i]; if (w.z <= 0.) continue;
    vec2 d = vIn.xy - w.xy; float l = length(d) + 1e-4, k = exp(-l*16.)*w.z;
    slope += d/l*cos(l*150. - t*4.2 + w.w)*k*.75; foam += exp(-l*l*900.)*w.z*.4;
  }
  float deep = smoothstep(.0, .62, edge), net = web(vIn.xy*17. + slope*1.6, t);
  vec3 pale = vec3(.23,.86,.80), dark = vec3(.012,.27,.40);
  // tiles on the bottom, seen through it
  vec2 tile = abs(fract(vIn.xy*15. + slope*.55) - .5); float line = smoothstep(.43, .49, max(tile.x, tile.y))*lodf(.066);
  vec3 c = mix(pale, dark, deep*.80)*(1. - .16*line);
  s.albedo = c*(.62 + .55*net) + foam*.5; s.rough = .07; s.emissive = c*(.10 + .42*net)*uGlow + vec3(.7,1.,.95)*foam*.10;
  s.dq = vec3(slope.x, 0., slope.y)*.42;
`;

export class Pool {
  constructor(ctx, h, pool) {
    this.pool = pool;
    const n = 64,
      m = 5,
      p = [0, 0, 0],
      e = [1],
      idx = [];
    for (let i = 1; i <= m; i++) for (let j = 0; j < n; j++) { const a = (j / n) * TAU, r = (wide(pool, a) * i) / m; p.push(sin(a) * r, 0, cos(a) * r); e.push(1 - i / m); } // prettier-ignore
    for (let j = 0; j < n; j++) {
      const q = (j + 1) % n;
      idx.push(0, 1 + j, 1 + q);
      for (let i = 1; i < m; i++) {
        const a = 1 + (i - 1) * n,
          b = a + n;
        idx.push(a + j, b + j, b + q, a + j, b + q, a + q);
      }
    }
    const g = (this.geometry = new BufferGeometry()),
      up = new Float32Array(p.length);
    for (let i = 1; i < up.length; i += 3) up[i] = 1;
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute('normal', new BufferAttribute(up, 3));
    g.setAttribute('aEdge', new BufferAttribute(new Float32Array(e), 1));
    g.setIndex(idx);
    g.boundingSphere = new Sphere(new Vector3(), pool.r * 1.5);
    this.who = Array.from({ length: MOST }, (_, i) => new Vector4(0, 0, 0, i * 2.3));
    this.glow = { value: 1 };
    const material = ctx.mat.make({
      name: 'dome-pool',
      vertexPars: 'attribute float aEdge; varying vec3 vIn;',
      vertexWorld: 'vIn = vec3(position.xz, aEdge);',
      fragPars: PARS,
      surface: SURFACE,
      uniforms: { uWho: { value: this.who }, uGlow: this.glow, uPace: { value: ctx.calm ? 0.45 : 1 } },
      depth: false,
    });
    const mesh = (this.mesh = new Mesh(g, material));
    mesh.name = `use:${h.id}:pool`;
    mesh.position.set(pool.x, pool.y, pool.z);
    mesh.receiveShadow = false;
    h.group.add(mesh);
  }
  stir(i, x, z, how = 1) {
    const w = this.who[i];
    w.x = x - this.pool.x;
    w.y = z - this.pool.z;
    w.z = how;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
  }
}
