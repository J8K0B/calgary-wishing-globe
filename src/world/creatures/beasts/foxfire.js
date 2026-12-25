import { Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, AdditiveBlending, Vector4, Sphere, Vector3 } from 'three';
import { LAYER } from '../../../core/layers.js';
import { damp, noise3, smoothstep as ss, clamp } from '../../../core/random.js';

// 狐火: pale flames that float beside a fox at night and light nothing but the snow. Real drops of geometry, each in a soft halo, one draw call for all.
const N = 3,
  SEG = 12,
  ROWS = 12,
  SIDE = [0.17, -0.19, 0.05],
  BACK = [-0.02, -0.12, -0.33],
  RISE = [0.05, -0.03, 0.02],
  SIZE = [0.034, 0.028, 0.024];
const VERT = /* glsl */ `
attribute float aId; attribute vec3 normal2; uniform vec4 uAt[${N}]; uniform vec4 uLean[${N}]; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying float vH; varying vec2 vQ; varying float vHalo; varying float vA;
void main(){
  int id = int(aId + .5); vec4 at = uAt[id]; vHalo = step(7., position.z); vA = uLean[id].w; vH = position.y; vec4 mv;
  if (vHalo > .5) { vQ = position.xy; mv = viewMatrix*vec4(at.xyz + vec3(0., .010, 0.), 1.); mv.xy += position.xy*at.w*3.6; vN = vec3(0.); vV = vec3(0., 0., 1.); }
  else { // the tip trails behind and licks from side to side
    vec3 p = position; float h = max(p.y, 0.), t = uTime*1.7 + aId*9.; p.xz += uLean[id].xz*h*h*.9 + vec2(sin(t + h*3.4), cos(t*.83 + h*2.9))*.13*h*h; p.y *= 1. + .16*sin(t*1.31 + 1.)*step(.2, h);
    vec3 w = at.xyz + p*at.w; mv = viewMatrix*vec4(w, 1.); vN = normalize(mat3(viewMatrix)*normal2); vV = normalize(-mv.xyz); vQ = vec2(0.);
  }
  gl_Position = projectionMatrix*mv;
}`;
const FRAG = /* glsl */ `
uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vH; varying vec2 vQ; varying float vHalo; varying float vA;
void main(){
  vec3 c; float a;
  if (vHalo > .5) { float r = length(vQ); a = pow(max(1. - r, 0.), 2.6)*.34; c = vec3(.22,.46,1.); }
  else { float f = clamp(dot(normalize(vN), normalize(vV)), 0., 1.), core = pow(f, 1.8), tip = smoothstep(1.55, .35, vH), low = smoothstep(-.55, .10, vH); a = pow(f, .9)*mix(.25, 1., tip); c = mix(vec3(.16,.40,1.05), mix(vec3(.45,.78,1.25), vec3(1.05,1.20,1.30), core*low), core*mix(.55, 1., low)); c *= 1.55; }
  gl_FragColor = vec4(c*a*vA, 1.);
}`;

export class Foxfire {
  constructor(ctx) {
    this.ctx = ctx;
    const p = [],
      n = [],
      id = [],
      I = [];
    // round below, drawn out above
    const drop = (h) => {
      const u = (h + 0.5) / 2;
      return 0.52 * Math.sin(Math.PI * Math.pow(u, 0.62)) * Math.pow(1 - u, 0.3) + 0.0;
    };
    for (let f = 0; f < N; f++) {
      const b = p.length / 3;
      for (let j = 0; j <= ROWS; j++) {
        const h = -0.5 + (2 * j) / ROWS,
          r = Math.max(0.001, drop(h)),
          e = 0.01,
          s = (drop(Math.min(1.499, h + e)) - drop(Math.max(-0.499, h - e))) / (2 * e),
          l = Math.hypot(1, s);
        for (let i = 0; i < SEG; i++) {
          const a = (i / SEG) * Math.PI * 2,
            c = Math.cos(a),
            d = Math.sin(a);
          p.push(r * c, h, r * d);
          if (j === 0) n.push(0, -1, 0);
          else if (j === ROWS) n.push(0, 1, 0);
          else n.push(c / l, -s / l, d / l);
          id.push(f);
        }
      }
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < SEG; i++) {
          const a = b + j * SEG + i,
            q = b + j * SEG + ((i + 1) % SEG);
          I.push(a, a + SEG, q + SEG, a, q + SEG, q);
        }
      const h = p.length / 3;
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        p.push(x, y, 8);
        n.push(0, 0, 1);
        id.push(f);
      }
      I.push(h, h + 1, h + 2, h, h + 2, h + 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute('normal2', new BufferAttribute(new Float32Array(n), 3));
    g.setAttribute('aId', new BufferAttribute(new Float32Array(id), 1));
    g.setIndex(I);
    g.boundingSphere = new Sphere(new Vector3(), 100);
    this.u = {
      uTime: ctx.u.uTime,
      uAt: { value: Array.from({ length: N }, () => new Vector4()) },
      uLean: { value: Array.from({ length: N }, () => new Vector4()) },
    };
    const m = new ShaderMaterial({
      name: 'foxfire',
      uniforms: this.u,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'foxfire';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    this.mesh.layers.enable(LAYER.REFLECT);
    ctx.scene.add(this.mesh);
    this.k = 0;
    this.to = 0;
    this.light = null;
    this.t = 0;
    this.fresh = true;
    this.mid = new Vector3();
  }
  /** Follow the fox: x, y, z its place, h its heading. */
  update(dt, x, y, z, h, tall = 0.3) {
    this.k = damp(this.k, this.to, this.to ? 1.6 : 2.6, dt);
    if (this.k < 0.004 && !this.to) {
      this.k = 0;
      this.fresh = true;
      if (this.mesh.visible) {
        this.mesh.visible = false;
        this.light?.off();
        this.light = null;
      }
      return;
    }
    this.mesh.visible = true;
    this.light ??= this.ctx.lights.glow();
    this.t += dt;
    const t = this.t,
      s = Math.sin(h),
      c = Math.cos(h);
    let mx = 0,
      my = 0,
      mz = 0;
    for (let i = 0; i < N; i++) {
      const A = this.u.uAt.value[i],
        L = this.u.uLean.value[i],
        side = SIDE[i] + 0.045 * Math.sin(t * 0.43 + i * 2.1),
        back = BACK[i] + 0.05 * Math.sin(t * 0.31 + i * 1.3),
        up = tall + RISE[i] + 0.03 * Math.sin(t * 0.9 + i * 2.6) + 0.02 * Math.sin(t * 0.53 + i);
      const tx = x + side * c + back * s,
        tz = z - side * s + back * c,
        ty = y + up;
      if (this.fresh) A.set(tx, ty - 0.1, tz, 0);
      const ox = A.x,
        oz = A.z,
        w = 1.9 - 0.35 * i;
      A.x = damp(A.x, tx, w, dt);
      A.y = damp(A.y, ty, 2.2, dt);
      A.z = damp(A.z, tz, w, dt);
      const v = Math.max(dt, 1e-3);
      L.x = damp(L.x, clamp((-(A.x - ox) / v) * 1.5, -1, 1), 4, dt);
      L.z = damp(L.z, clamp((-(A.z - oz) / v) * 1.5, -1, 1), 4, dt);
      const breath = 0.84 + 0.22 * noise3(t * 0.8, i * 7.1) + 0.1 * noise3(t * 1.9, i * 3.7 + 20);
      A.w = SIZE[i] * ss(0, 1, clamp(this.k * 1.5 - i * 0.2)) * (0.92 + 0.12 * breath);
      L.w = breath * ss(0, 1, clamp(this.k * 1.5 - i * 0.2));
      mx += A.x / N;
      my += A.y / N;
      mz += A.z / N;
    }
    this.fresh = false;
    const e = this.k * (0.8 + 0.3 * noise3(t * 0.7, 3.3));
    this.mid.set(mx, my, mz);
    this.light?.set(mx, my - 0.06, mz, 1.45, 0.42 * e, 0.78 * e, 1.55 * e);
  }
  dispose() {
    this.light?.off();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
