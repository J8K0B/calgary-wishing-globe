import {
  WebGLRenderTarget,
  RGBAFormat,
  HalfFloatType,
  UnsignedByteType,
  LinearFilter,
  InstancedBufferGeometry,
  InstancedBufferAttribute,
  BufferAttribute,
  ShaderMaterial,
  Mesh,
  Scene,
  OrthographicCamera,
  CustomBlending,
  AddEquation,
  MaxEquation,
  ReverseSubtractEquation,
  OneFactor,
  ZeroFactor,
  OneMinusSrcColorFactor,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  Matrix3,
  Vector3,
  Color,
  DynamicDrawUsage,
  DoubleSide,
} from 'three';
import { GLSL_NOISE } from '../../../core/glsl.js';
import { R } from '../../../core/layout.js';
import { clamp, smoothstep, noise3 } from '../../../core/random.js';

// Water on the outside of the glass: breath, the lines a finger draws in it, and drops, whether they come from breath or from thawing ice.
//
//   film   half float, persistent. r how much fog lies there   g 1 untouched, 0 wiped clean by a finger or a running drop
//   drops  painted afresh each frame while there are any. rg slope of the drop (across, down)   b height   a coverage
// Both cover the half of the ball around one direction (Lambert, like the frost). They exist only while something is wet.
const HALF = 1.06,
  MAX = 380,
  STROKES = 48,
  GRID = 56;

const QUAD = [
  [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
  [0, 0, 1, 0, 1, 1, 0, 1],
  [0, 1, 2, 0, 2, 3],
];
function quads(n, names) {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(QUAD[0]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(QUAD[1]), 2));
  g.setIndex(QUAD[2]);
  const attrs = names.map((k) => {
    const a = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
    a.setUsage(DynamicDrawUsage);
    g.setAttribute(k, a);
    return a;
  });
  g.instanceCount = 0;
  return [g, attrs];
}
const MAP = /* glsl */ `uniform mat3 frame; vec4 put(vec3 n){ vec3 l = frame*n; return vec4(l.xy/sqrt(1.+max(l.z,-.6))/${HALF}, 0., 1.); }`;
const MOST = { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor }; // a breath never adds up to a hard edge

export class Wet {
  constructor(renderer) {
    this.renderer = renderer;
    this.frame = { value: new Matrix3() };
    this.film = { value: null };
    this.drops = { value: null };
    this.on = false;
    this.size = 1024;
    this.fog = new Float32Array(GRID * GRID);
    this.fogMax = 0;
    this.idle = 0;
    this.owed = 0;
    this.down = new Vector3(0, -1, 0);
    // drops: direction from the centre, radius, the radius they grow to, speed, age, seed, state (0 none, 1 resting, 2 running)
    this.n = 0;
    this.p = new Float32Array(MAX * 3);
    this.r = new Float32Array(MAX);
    this.to = new Float32Array(MAX);
    this.v = new Float32Array(MAX);
    this.age = new Float32Array(MAX);
    this.seed = new Float32Array(MAX);
    this.state = new Uint8Array(MAX);
    this.life = new Float32Array(MAX);
    const plain = { depthTest: false, depthWrite: false, transparent: true, side: DoubleSide };
    [this.gStroke, this.aStroke] = quads(STROKES, ['a', 'b']);
    [this.gDrop, this.aDrop] = quads(MAX, ['a', 'b']);
    [this.gBlob, this.aBlob] = quads(4, ['a', 'b']);
    // breath: a soft bloom with a ragged edge
    this.mBlob = new ShaderMaterial({
      name: 'breath',
      uniforms: { frame: this.frame },
      ...plain,
      ...MOST,
      vertexShader: `attribute vec4 a, b; varying vec2 q; varying vec3 n; varying float amt; ${MAP} void main(){ q = (uv*2.-1.)*1.25; amt = b.x; vec3 s = normalize(cross(vec3(.02,1.,.03), a.xyz)), t = cross(a.xyz, s); n = normalize(a.xyz + (s*q.x + t*q.y)*a.w); gl_Position = put(n); }`,
      fragmentShader: `varying vec2 q; varying vec3 n; varying float amt; ${GLSL_NOISE} void main(){ float d = length(q) + (fbm2(n*9.)-.5)*.38 + (vnoise(n*31.)-.5)*.10; float m = smoothstep(1.05, .12, d); gl_FragColor = vec4(m*amt, min(m*amt*3., 1.), 0., 0.); }`,
    });
    // a stroke: takes the fog away, leaves nothing else
    this.mStroke = new ShaderMaterial({
      name: 'stroke',
      uniforms: { frame: this.frame },
      ...plain,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: ZeroFactor,
      blendDst: OneMinusSrcColorFactor,
      vertexShader: `attribute vec4 a, b; varying vec2 q; varying vec3 k; ${MAP} void main(){ vec3 m = normalize(a.xyz + b.xyz), al = b.xyz - a.xyz; float len = length(al); al = len > 1e-5 ? al/len : normalize(cross(m, vec3(.1,1.,.2))); vec3 ac = cross(m, al); float w = a.w*1.35;
        q = (uv*2.-1.)*vec2(len*.5 + w, w); k = vec3(len*.5, a.w, b.w); gl_Position = put(normalize(m + al*q.x + ac*q.y)); }`,
      fragmentShader: `varying vec2 q; varying vec3 k; void main(){ float d = length(vec2(max(abs(q.x)-k.x, 0.), q.y))/k.y; gl_FragColor = vec4(0., smoothstep(1.12, .74, d)*k.z, 0., 0.); }`,
    });
    this.mFade = new ShaderMaterial({
      name: 'fade',
      uniforms: { by: { value: new Color(0, 0, 0) } },
      ...plain,
      blending: CustomBlending,
      blendEquation: ReverseSubtractEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      vertexShader: 'void main(){ gl_Position = vec4(uv*2.-1., 0., 1.); }',
      fragmentShader: 'uniform vec3 by; void main(){ gl_FragColor = vec4(by, 0.); }',
    });
    // a drop: steep at the edge, flat on top, hanging a little; it stretches as it runs
    this.mDrop = new ShaderMaterial({
      name: 'drops',
      uniforms: { frame: this.frame, down: { value: this.down } },
      ...plain,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a, b; uniform vec3 down; varying vec2 q; varying vec3 k; ${MAP} void main(){ vec3 d = normalize(down - a.xyz*dot(a.xyz, down)), s = cross(a.xyz, d); q = (uv*2.-1.)*1.12; k = b.xyz; float up = q.y < 0. ? 1. + b.x : 1.; gl_Position = put(normalize(a.xyz + (s*q.x + d*q.y*up)*a.w)); }`,
      fragmentShader: `varying vec2 q; varying vec3 k; void main(){ float wob = 1. + .10*sin(atan(q.y,q.x)*2. + k.y) + .07*sin(atan(q.y,q.x)*3. + k.y*2.3); vec2 p = q; p.x /= mix(1., .62 + .38*smoothstep(-1.1, .2, q.y), min(k.x, 1.)); float d = length(p)*wob; float px = max(fwidth(d), .001);
        float cov = smoothstep(1.+px*.5, 1.-px, d); if (cov < .004) discard; float h = sqrt(max(1.-d*d, 0.)); vec2 sl = p/max(d,1e-3)*pow(min(d,1.), 2.2); sl.y -= .14*h; gl_FragColor = vec4(sl*.5+.5, h*k.z, cov); }`,
    });
    this.scene = new Scene();
    this.cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mesh = new Mesh(this.gBlob, this.mBlob);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.nStroke = 0;
    this.nBlob = 0;
    this.dirty = false;
  }
  /** Lay the maps around a direction (unit vector) and start with dry glass. melting: ice lies there, so everything counts as untouched. */
  open(z, { melting = false } = {}) {
    const x = new Vector3(0, 1, 0).cross(z);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    const y = new Vector3().crossVectors(z, x);
    this.frame.value.set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z);
    this.wipe0 = melting ? 1 : 0;
    this.#targets();
    this.fog.fill(0);
    this.fogMax = 0;
    this.n = 0;
    this.state.fill(0);
    this.idle = 0;
    this.owed = 0;
    this.on = true;
  }
  #targets() {
    if (this.film.value) {
      this.#clear();
      return;
    }
    const o = { format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false },
      s = this.size;
    this.rtFilm = new WebGLRenderTarget(s, s, { ...o, type: HalfFloatType });
    this.rtDrops = new WebGLRenderTarget(s, s, { ...o, type: UnsignedByteType });
    this.film.value = this.rtFilm.texture;
    this.drops.value = this.rtDrops.texture;
    this.#clear();
  }
  /** Clear to exact values: three would multiply them by alpha. */
  #empty(target, r, g, b) {
    const { renderer } = this;
    renderer.setRenderTarget(target);
    renderer.state.buffers.color.setClear(r, g, b, 0, false);
    renderer.clear(true, false, false);
  }
  #clear() {
    const { renderer } = this,
      was = renderer.getRenderTarget();
    this.#empty(this.rtFilm, 0, this.wipe0, 0);
    this.#empty(this.rtDrops, 0.5, 0.5, 0);
    renderer.setClearColor(renderer.getClearColor(this.#c), renderer.getClearAlpha());
    renderer.setRenderTarget(was);
  }
  #draw(target, geo, mat) {
    const { renderer } = this;
    this.mesh.geometry = geo;
    this.mesh.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }
  #grid(n) {
    const m = this.frame.value.elements,
      x = m[0] * n.x + m[3] * n.y + m[6] * n.z,
      y = m[1] * n.x + m[4] * n.y + m[7] * n.z,
      z = m[2] * n.x + m[5] * n.y + m[8] * n.z;
    if (z < -0.2) return null;
    const k = 1 / Math.sqrt(1 + z) / HALF;
    return [x * k, y * k, z];
  }

  /** How far a direction is from the edge of the maps: 1 in the middle, below 0 outside. */
  view(n) {
    const m = this.frame.value.elements;
    return m[2] * n.x + m[5] * n.y + m[8] * n.z;
  }

  // ---- what others do to the glass (n: unit direction of the place; sizes in world units)
  /** Breathe on it. amount: how dense it is in the middle afterwards, 0..1. */
  breathe(n, radius, amount) {
    if (this.nBlob >= 4) return;
    const [a, b] = this.aBlob,
      i = this.nBlob++ * 4;
    a.array[i] = n.x;
    a.array[i + 1] = n.y;
    a.array[i + 2] = n.z;
    a.array[i + 3] = radius / R;
    b.array[i] = amount;
    const g = this.#grid(n);
    if (!g) return;
    const cell = 2 / GRID,
      rad = ((radius / R) * 0.76) / HALF; // the coarse copy that answers fogAt
    for (let j = 0; j < GRID; j++)
      for (let k = 0; k < GRID; k++) {
        const d = Math.hypot((k + 0.5) * cell - 1 - g[0], (j + 0.5) * cell - 1 - g[1]) / rad,
          m = smoothstep(1.05, 0.12, d) * amount,
          c = j * GRID + k;
        if (m > this.fog[c]) this.fog[c] = m;
      }
  }
  /** Draw a line in it. */
  wipe(p, q, width, amount = 1) {
    if (this.nStroke >= STROKES) return;
    const [a, b] = this.aStroke,
      i = this.nStroke++ * 4;
    a.array[i] = p.x;
    a.array[i + 1] = p.y;
    a.array[i + 2] = p.z;
    a.array[i + 3] = width / 2 / R;
    b.array[i] = q.x;
    b.array[i + 1] = q.y;
    b.array[i + 2] = q.z;
    b.array[i + 3] = amount;
  }
  fogAt(n) {
    if (!this.on || this.fogMax <= 0) return 0;
    const g = this.#grid(n);
    if (!g) return 0;
    const x = Math.floor((g[0] * 0.5 + 0.5) * GRID),
      y = Math.floor((g[1] * 0.5 + 0.5) * GRID);
    return x < 0 || y < 0 || x >= GRID || y >= GRID ? 0 : this.fog[y * GRID + x];
  }
  /** Let a drop form. run: it lets go as soon as it is grown. life: seconds until it has dried. */
  drop(n, r, { run = false, life = 9, seed = Math.random() * 99, grown = 0.1 } = {}) {
    let i = this.n;
    if (i >= MAX) {
      i = this.state.indexOf(0);
      if (i < 0) return -1;
    } else this.n++;
    this.p[i * 3] = n.x;
    this.p[i * 3 + 1] = n.y;
    this.p[i * 3 + 2] = n.z;
    this.r[i] = r * grown;
    this.to[i] = r;
    this.v[i] = 0;
    this.age[i] = 0;
    this.seed[i] = seed;
    this.state[i] = run ? 3 : 1;
    this.life[i] = life;
    return i;
  }

  update(dt, { fade = 1 / 26, still = false } = {}) {
    if (!this.on) return;
    const { p, r, to, v, age, state, seed, life, down } = this,
      A = this.#a,
      B = this.#b,
      D = this.#d;
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      if (!state[i]) continue;
      age[i] += dt;
      alive++;
      A.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      if (state[i] !== 2) {
        // forming, then resting, then drying from its size downward
        r[i] += (to[i] - r[i]) * Math.min(1, dt * 3.2);
        if (age[i] > life[i] * 0.55) to[i] = Math.max(0, to[i] - dt * (0.02 + to[i] / (life[i] * 0.45)));
        if (state[i] === 3 && r[i] > to[i] * 0.86 && !still) state[i] = 2;
        if (to[i] < 0.012 && age[i] > 0.4) state[i] = 0;
        continue;
      }
      // running: it sticks, slips, wanders, wipes its track, swallows what it meets, and shrinks by what it leaves behind
      const pull = noise3(seed[i], age[i] * 1.7) * 1.9 - 0.35,
        want = Math.max(0.05, pull) * (9 * r[i] + 0.7);
      v[i] += (want - v[i]) * Math.min(1, dt * 5);
      D.copy(down).addScaledVector(A, -A.dot(down));
      const slope = D.length();
      D.divideScalar(slope || 1);
      B.crossVectors(A, D).multiplyScalar((noise3(seed[i] + 5, A.y * 7) - 0.5) * 0.9);
      const step = (v[i] * slope * dt) / R;
      D.add(B).normalize();
      B.copy(A).addScaledVector(D, step).normalize();
      this.wipe(A, B, r[i] * 1.5, 0.95);
      r[i] -= step * R * 0.012 + dt * 0.004;
      p[i * 3] = B.x;
      p[i * 3 + 1] = B.y;
      p[i * 3 + 2] = B.z;
      if (Math.random() < step * R * 1.6 && r[i] > 0.05)
        this.drop(A, r[i] * (0.16 + 0.2 * Math.random()), { life: 1.6 + Math.random() * 2.5, grown: 0.9 });
      for (let j = 0; j < this.n; j++)
        if (j !== i && state[j] && r[j] <= r[i]) {
          const dx = p[j * 3] - B.x,
            dy = p[j * 3 + 1] - B.y,
            dz = p[j * 3 + 2] - B.z,
            m = ((r[i] + r[j]) * 0.85) / R;
          if (dx * dx + dy * dy + dz * dz < m * m && (dx * down.x + dy * down.y + dz * down.z > -0.002 || state[j] === 2)) {
            r[i] = Math.min(0.34, Math.cbrt(r[i] ** 3 + r[j] ** 3));
            state[j] = 0;
          }
        }
      if (r[i] < 0.03 || B.y * R < -3.95) state[i] = 0; // dried up, or reached the collar
    }
    while (this.n && !state[this.n - 1]) this.n--;

    if (this.fogMax > 0 || this.nBlob) {
      let m = 0;
      const k = fade * dt;
      for (let i = 0; i < this.fog.length; i++) {
        const f = this.fog[i] > k ? this.fog[i] - k : 0;
        this.fog[i] = f;
        if (f > m) m = f;
      }
      this.fogMax = m;
    }
    const { renderer } = this,
      was = renderer.getRenderTarget(),
      auto = renderer.autoClear;
    renderer.autoClear = false;
    if (this.nBlob) {
      this.#flush(this.gBlob, this.aBlob, this.nBlob);
      this.#draw(this.rtFilm, this.gBlob, this.mBlob);
      this.nBlob = 0;
    }
    if (this.nStroke) {
      this.#flush(this.gStroke, this.aStroke, this.nStroke);
      this.#draw(this.rtFilm, this.gStroke, this.mStroke);
      this.nStroke = 0;
    }
    this.owed += dt * fade;
    if (this.owed > 0.004 && fade > 0) {
      this.mFade.uniforms.by.value.setRGB(this.owed, 0, 0);
      this.gDrop.instanceCount = 1;
      this.#draw(this.rtFilm, this.gDrop, this.mFade);
      this.owed = 0;
    }
    if (alive || this.hadDrops) {
      const [a, b] = this.aDrop;
      let n = 0;
      for (let i = 0; i < this.n; i++)
        if (state[i] && r[i] > 0.008) {
          const o = n++ * 4;
          a.array[o] = p[i * 3];
          a.array[o + 1] = p[i * 3 + 1];
          a.array[o + 2] = p[i * 3 + 2];
          a.array[o + 3] = r[i] / R;
          b.array[o] = state[i] === 2 ? 0.35 + Math.min(1.6, v[i] * 0.5) : 0.12;
          b.array[o + 1] = seed[i];
          b.array[o + 2] = clamp(r[i] * 6, 0.35, 1);
        }
      this.#empty(this.rtDrops, 0.5, 0.5, 0);
      renderer.setClearColor(renderer.getClearColor(this.#c), renderer.getClearAlpha());
      if (n) {
        this.#flush(this.gDrop, this.aDrop, n);
        this.#draw(this.rtDrops, this.gDrop, this.mDrop);
      }
      this.hadDrops = n > 0;
    }
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
    this.idle = alive || this.fogMax > 0.004 ? 0 : this.idle + dt;
  }
  #a = new Vector3();
  #b = new Vector3();
  #d = new Vector3();
  #c = new Color();
  #flush(g, attrs, n) {
    g.instanceCount = n;
    for (const a of attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
  }
  /** The graphics context came back: what was drawn is gone, the drops are not. */
  restore() {
    if (this.film.value) {
      this.film.value = null;
      this.#targets();
      this.fog.fill(0);
      this.fogMax = 0;
    }
  }
  /** Dry: give the maps back. */
  close() {
    this.on = false;
    this.n = 0;
    this.fogMax = 0;
    this.fog.fill(0);
    this.rtFilm?.dispose();
    this.rtDrops?.dispose();
    this.rtFilm = this.rtDrops = null;
    this.film.value = this.drops.value = null;
  }
  dispose() {
    this.close();
    for (const g of [this.gStroke, this.gDrop, this.gBlob]) g.dispose();
    for (const m of [this.mBlob, this.mStroke, this.mFade, this.mDrop]) m.dispose();
  }
}
export { HALF as WET_HALF };
