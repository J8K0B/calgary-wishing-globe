// Light one can see: a cone of haze for each of the lamps in a list, all in one draw call. They follow the lamps of the set (h.spot) or go their own way.
//
//   const beams = new Beams(ctx, h, 8, { haze: .8 });
//   beams.set(i, { at, to, color, power, angle, long })      points of the building, in every frame if you like
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector4 } from 'three';
import { DOME, GROUND } from '../../../../core/layout.js';
import { col } from '../../../../core/palette.js';
import { toWorld } from '../../shape.js';
import { RIPPLE } from './house.js';

const SIDES = 18,
  ROWS = 5,
  MOST = 12,
  ch = Math.cos(DOME.h),
  sh = Math.sin(DOME.h);

function cones(n) {
  const p = [],
    i = [];
  for (let c = 0; c < n; c++) {
    const from = p.length / 3;
    for (let r = 0; r <= ROWS; r++) for (let s = 0; s <= SIDES; s++) p.push(s / SIDES, r / ROWS, c);
    for (let r = 0; r < ROWS; r++)
      for (let s = 0; s < SIDES; s++) {
        const a = from + r * (SIDES + 1) + s,
          b = a + SIDES + 1;
        i.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(i);
  return g;
}

export class Beams {
  constructor(ctx, h, n, { haze = 1, first = 0.012 } = {}) {
    if (n > MOST) console.warn(`[uses] at most ${MOST} beams`);
    const many = () => ({ value: Array.from({ length: MOST }, () => new Vector4()) });
    this.a = many();
    this.b = many();
    this.c = many();
    this.level = { value: 1 };
    const mat = new ShaderMaterial({
      name: 'beams',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: {
        uTime: ctx.u.uTime,
        uRing: h.own.uRing,
        uA: this.a,
        uB: this.b,
        uC: this.c,
        uLevel: this.level,
        uHaze: { value: haze },
        uFirst: { value: first },
      },
      vertexShader: /* glsl */ `
        uniform vec4 uA[${MOST}], uB[${MOST}], uC[${MOST}]; uniform float uFirst; varying vec3 vP, vC, vN; varying float vT; ${RIPPLE}
        void main(){
          int i = int(position.z + .5); vec4 a = uA[i], b = uB[i]; float t = position.y*position.y*.4 + position.y*.6, s = position.x*6.28318;
          vec3 d = b.xyz, x = normalize(abs(d.y) > .95 ? cross(d, vec3(1.,0.,0.)) : cross(d, vec3(0.,1.,0.))), y = cross(d, x);
          float r = uFirst + t*a.w*b.w; vec3 o = x*cos(s) + y*sin(s);
          vec3 p = a.xyz + d*t*a.w + o*r; vN = o; vT = t; vC = uC[i].rgb; fold(p); vP = p;
          gl_Position = uC[i].r + uC[i].g + uC[i].b < .003 ? vec4(2., 2., 2., 1.) : projectionMatrix*viewMatrix*vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLevel, uHaze; varying vec3 vP, vC, vN; varying float vT; ${RIPPLE}
        float h1(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }
        float no(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
          return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + 1.), f.x), f.y), f.z); }
        void main(){
          if (gone(vP) || vP.y < ${(GROUND + DOME.floor).toFixed(4)}) discard;
          float edge = abs(dot(normalize(vN), normalize(cameraPosition - vP))), soft = edge*edge;
          float far = pow(1. - vT, 1.35)*smoothstep(0., .02, vT) + .06*(1. - vT);
          float fog = .55 + .9*no(vP*vec3(3.1, 2.2, 3.1) + vec3(uTime*.05, -uTime*.03, uTime*.04));
          gl_FragColor = vec4(vC*soft*far*mix(1., fog, uHaze)*uLevel*.42, 1.);
        }`,
    });
    this.mesh = new Mesh(cones(n), mat);
    this.mesh.name = `${h.id}:beams`;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 6;
    // its points are in the world already
    h.group.add(this.mesh);
  }
  set(i, { at, to, color = 'window', power = 1, angle = 0.1, long = 0 }) {
    const a = this.a.value[i],
      b = this.b.value[i],
      c = this.c.value[i],
      x = to[0] - at[0],
      y = to[1] - at[1],
      z = to[2] - at[2],
      l = Math.hypot(x, y, z) || 1,
      p = toWorld(at),
      s = col(color);
    a.set(p[0], p[1], p[2], long || l);
    b.set((x * ch + z * sh) / l, y / l, (-x * sh + z * ch) / l, Math.tan(angle));
    c.set(s.r * power, s.g * power, s.b * power, 0);
  }
}
