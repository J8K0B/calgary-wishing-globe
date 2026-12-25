import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import { WATER } from '../../core/layout.js';
import { col } from '../../core/palette.js';
import { TAU, rng } from '../../core/random.js';

// Hats in the air. Somebody has said the word, and everybody who has one throws it: from the plaza, from the griddle, from the stands and the rink. They go up
// spinning, hang there for a breath, come down somewhere else and lie in the snow until their owners have found them. Where each of them is the graphics
// card works out by itself. One draw call, and only while there is something to see.
//
//   const hats = new Hats(ctx);      hats.toss({ narrow })      hats.update(dt)      hats.on
const ALL = 96,
  LIE = 5.5, //   seconds until the first of them is picked up again
  AIR = 4.4; //   the longest flight
/** Where people stand: [x, z, how far about, how many]. */
const FROM = [
  [0.45, 4.05, 0.75, 26], //   before the doors
  [-0.9, 5.2, 0.7, 13], //     by the great hat
  [2.7, 4.5, 0.8, 12],
  [-3.6, 4.6, 0.6, 12], //     the line for the pancakes
  [6.2, 2.9, 0.7, 12], //      round the rink
  [4.9, 3.9, 0.4, 7], //       the two bears and whoever is with them
  [-7.1, 2.7, 0.6, 9], //      the stands
  [1.9, 8.05, 0.5, 5], //      on the bank, by the bench
];
/** And whom one sees through a window as narrow as a phone. The throws are higher there, because there is more sky. */
const NARROW = [
  [0.45, 4.05, 0.75, 34],
  [-0.7, 5.1, 0.6, 18],
  [1.7, 4.8, 0.65, 18],
  [0.5, 5.9, 0.8, 18],
  [0.7, 7.1, 0.5, 8],
];
const FELT = [['felt', 11], ['canvasDark', 3], ['leather', 3], ['leatherDark', 2], ['signal', 1.2], ['turquoise', 0.8]]; // prettier-ignore

/** Brim radius 1, the front toward +z. Rows from the dent in the crown out to the edge of the brim. */
function hat() {
  const ROWS = [
      [0, 0.52],
      [0.2, 0.6],
      [0.37, 0.56],
      [0.45, 0.3],
      [0.49, 0.045],
      [0.53, 0],
      [0.78, 0.0],
      [1, 0.05],
    ],
    N = 16,
    pos = [],
    idx = [];
  ROWS.forEach(([r, y], j) => {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU,
        s = Math.sin(a),
        c = Math.cos(a),
        crown = j < 4 ? 1 : 0,
        crease = crown && j < 3 ? -0.13 * Math.exp(-((r * s) ** 2) / 0.012) * (j ? 1 : 1.2) : 0, //  the valley along the top
        pinch = crown && c > 0 ? 1 - 0.2 * c * Math.abs(s) * (j / 3) : 1,
        curl = j > 5 ? 0.3 * Math.abs(s) ** 2.4 * ((r - 0.6) / 0.4) ** 1.6 - 0.09 * Math.abs(c) ** 2 * (r - 0.6) : 0;
      pos.push(s * r * pinch * (j > 5 ? 1 - 0.13 * Math.abs(s) ** 3 : 0.92), y + crease + curl, c * r * 1.12);
    }
  });
  for (let j = 0; j + 1 < ROWS.length; j++)
    for (let i = 0; i < N; i++) {
      const a = j * N + i,
        b = j * N + ((i + 1) % N);
      if (j) idx.push(a, a + N, b);
      idx.push(b, a + N, b + N);
    }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.instanceCount = ALL;
  g.boundingSphere = new Sphere(new Vector3(0, 0, 3), 12);
  return g;
}

const VERT = /* glsl */ `
in vec4 aFrom, aTo, aHow; in vec3 aFelt; // where it was thrown, and when | where it lies, how long it flies | how high, turns over, spins, size
uniform vec2 uHats; out vec3 vFelt; out vec3 vHat;
vec3 about(vec3 p, vec3 ax, float a){ float c = cos(a), s = sin(a); return p*c + cross(ax, p)*s + ax*dot(ax, p)*(1. - c); }`;
const WORLD = /* glsl */ `
{
  float seed = fract(aHow.w*91.7), t = uHats.x - aFrom.w, T = aTo.w, e = clamp(t/T, 0., 1.), after = max(0., t - T);
  float way = e*(1.5 - .5*e), up = sin(3.14159*pow(e, .80)), turn = 1. - pow(1. - e, 1.5);
  vec3 at = vec3(mix(aFrom.xz, aTo.xz, way), mix(aFrom.y, aTo.y, e*e)).xzy; at.y += aHow.x*up;
  at.y += .05*abs(sin(after*9.))*exp(-after*6.); // it lands, and hops once
  float back = smoothstep(uHats.y + 2.2*seed, uHats.y + 2.2*seed + .7, after), size = aHow.w*smoothstep(0., .12, t)*(1. - back);
  at.y += .32*back;
  float air = 1. - smoothstep(.93, 1., e), a = 6.28318*(seed + aHow.z*turn), b = 6.28318*aHow.y*turn + air*.30*sin(t*4.3 + seed*50.);
  vec3 ax = normalize(vec3(cos(seed*37.), 0., sin(seed*37.)));
  wp = at + about(about(position, vec3(0., 1., 0.), a), ax, b)*size; wn = normalize(about(about(wn, vec3(0., 1., 0.), a), ax, b));
  vFelt = aFelt; vHat = position;
}`;
const SURFACE = /* glsl */ `
s.albedo = vFelt; s.rough = .92; s.sss = .25; s.snowable = 0.;
float r = length(vHat.xz*vec2(1.08, .9)), band = smoothstep(.02, .035, vHat.y)*smoothstep(.17, .15, vHat.y)*step(r, .52); float pale = dot(vFelt, vec3(.33));
s.albedo = mix(s.albedo, pale > .35 ? vec3(.055, .030, .022) : vec3(.62, .50, .30), band*(gl_FrontFacing ? 1. : 0.));
if (!gl_FrontFacing) s.albedo *= .62; // the lining`;

export class Hats {
  constructor(ctx) {
    this.ctx = ctx;
    this.t = -1;
    this.lands = []; // [when, x, y, z, size], in the order they come down
    this.throws = 0;
    const g = hat(),
      v = (n) => new InstancedBufferAttribute(new Float32Array(ALL * n), n),
      felt = v(3),
      r = rng('hats'),
      sum = FELT.reduce((n, f) => n + f[1], 0);
    for (let i = 0; i < ALL; i++) {
      let q = r() * sum;
      const [name] = FELT.find((f) => (q -= f[1]) < 0) ?? FELT[0],
        c = col(name);
      felt.setXYZ(i, c.r, c.g, c.b);
    }
    g.setAttribute('aFrom', (this.from = v(4)));
    g.setAttribute('aTo', (this.to = v(4)));
    g.setAttribute('aHow', (this.how = v(4)));
    g.setAttribute('aFelt', felt);
    this.u = { uHats: { value: { x: -1, y: LIE } } };
    this.mat = ctx.mat.make({
      name: 'hats',
      params: { side: DoubleSide },
      vertexPars: VERT,
      vertexWorld: WORLD,
      fragPars: 'in vec3 vFelt, vHat;',
      surface: SURFACE,
      uniforms: this.u,
      depth: false,
    });
    const m = (this.mesh = new Mesh(g, this.mat));
    m.name = 'hats';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.visible = false;
    ctx.scene.add(m);
  }
  get on() {
    return this.t >= 0;
  }
  /** Where a hat comes to rest: the ground, the ice, a roof. */
  #floor(x, z) {
    return Math.max(WATER, this.ctx.topdown.heightAt(x, z) ?? -9, this.ctx.terrain.heightAt(x, z));
  }
  /** narrow: only a slice of the plaza is in the picture */
  toss({ narrow = false } = {}) {
    const r = rng(`hats:${this.throws++}`),
      { from, to, how, lands } = this;
    lands.length = 0;
    let i = 0;
    for (const [cx, cz, about, n] of narrow ? NARROW : FROM)
      for (let j = 0; j < n && i < ALL; j++, i++) {
        const a = r() * TAU,
          d = about * Math.sqrt(r()),
          x = cx + Math.sin(a) * d,
          z = cz + Math.cos(a) * d,
          b = r() * TAU,
          far = r.range(0.25, 1.15),
          x2 = x + Math.sin(b) * far,
          z2 = z + Math.cos(b) * far * 0.8,
          size = r.range(0.068, 0.125),
          high = narrow ? r.range(1.7, 4.3) : r.range(1.3, 3.5),
          T = 1.5 + high * r.range(0.62, 0.8), // the higher, the longer
          t0 = 0.1 + 0.16 * Math.hypot(cx - 0.45, cz - 4) * 0.5 + r() ** 2 * 0.9, // it begins at the doors and runs outward
          over = r.pick([1, 1, 2, 1.5]), //    most land on the brim, some on the crown, which is luckier
          y2 = this.#floor(x2, z2) + (over % 1 ? 0.6 * size : 0.02 * size);
        from.setXYZW(i, x, this.ctx.terrain.heightAt(x, z) + 0.4, z, t0);
        to.setXYZW(i, x2, y2, z2, Math.min(AIR, T));
        how.setXYZW(i, high, over * (r() < 0.5 ? -1 : 1), r.range(1.5, 4) * r.sign(), size);
        lands.push([t0 + Math.min(AIR, T), x2, y2, z2, size]);
      }
    for (const a of [from, to, how]) a.needsUpdate = true;
    lands.sort((p, q) => p[0] - q[0]);
    this.t = 0;
    this.next = 0;
    this.mesh.visible = true;
  }
  update(dt) {
    if (!this.on) return;
    this.t += dt;
    this.u.uHats.value.x = this.t;
    const { lands, ctx } = this;
    for (; this.next < lands.length && lands[this.next][0] < this.t; this.next++) {
      const [, x, y, z, size] = lands[this.next],
        ground = ctx.terrain.heightAt(x, z);
      if (y - ground < 0.05) ctx.snow.stamp({ x, z, r: size * 0.8, depth: 0.45 });
      if (this.next % 12 === 0) ctx.snow.burst({ at: [x, y, z], power: 0.12, radius: 0.16 });
    }
    if (this.t > 2 + AIR + LIE + 3) {
      this.t = -1;
      this.mesh.visible = false;
    }
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
