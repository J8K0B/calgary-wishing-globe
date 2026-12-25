// The sparks: every shell is a block of stars in one instanced cloud of points. A star knows its speed, its colour and how long it burns; where it is at any
// moment the graphics card works out by itself, and it does so a dozen times per star, each a little earlier: that is the trail.
import { GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Points, ShaderMaterial, Sphere, Vector2, Vector3, Vector4 } from 'three'; // prettier-ignore
import { LAYER } from '../../../core/layers.js';
import { clamp } from '../../../core/random.js';
import { STARS } from './shapes.js';

export const SLOTS = 12;
const RISE = 9; // so many of a shell's stars are the trail of its rocket first

const VS = /* glsl */ `
in vec4 aV;                 // speed at the start, seconds after the burst
in vec4 aC;                 // colour, seconds to live
in float aSeed;
uniform vec4 uAt[${SLOTS}]; // where it bursts, seconds since then (less than 0: on its way up)
uniform vec4 uFrom[${SLOTS}]; // where it was launched, seconds it takes to rise
uniform vec4 uHow[${SLOTS}]; // drag, sinking speed, trail in seconds, how it glitters
uniform vec2 uView;         // pixels per unit at distance 1, the smallest spark in pixels
uniform float uTrail;       // samples per trail
uniform float uTime;
flat out vec4 vCol;
float hash(float n){ return fract(sin(n*91.17)*43758.5453); }
void main(){
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vCol = vec4(0.);
  int s = gl_InstanceID / ${STARS}, i = gl_InstanceID - s*${STARS};
  vec4 A = uAt[s], F = uFrom[s], H = uHow[s];
  float j = position.x, k = j/uTrail, t = A.w, size, b; vec3 p, c = aC.rgb;
  if (t < -F.w || F.w <= 0.) return;
  if (t < 0.) {                                   // the rocket: a spark that climbs, slower and slower, and sheds others
    if (i >= ${RISE}) return;
    float q = float(i) + k, back = q*.055, u = 1. + (t - back)/F.w, h = hash(aSeed + j);
    if (u < 0.) return;
    float e = 1. - (1. - u)*(1. - u);
    p = mix(F.xyz, A.xyz, e); p.y = mix(F.y, A.y, e);
    p += (vec3(h, hash(h*7. + 1.), hash(h*13. + 2.)) - .5)*(.02 + .10*back) - vec3(0., .5*back*back + .06*back, 0.);
    b = exp(-back*6.)*(q < .5 ? 5. : .9 + .8*h)*smoothstep(0., .06, u); size = q < .5 ? .05 : .02; c = vec3(1., .62, .28);
  } else {
    float back = k*H.z*min(1., .25 + t*1.2), a = t - aV.w - back;
    if (a <= 0.) return;
    float life = aC.w, left = 1. - (t - aV.w)/life;
    if (left <= -.12) return;
    float e = (1. - exp(-H.x*a))/H.x;
    p = A.xyz + aV.xyz*e - vec3(0., (H.y/1.)*(a - e), 0.);
    p.xz += .035*vec2(sin(aSeed*9. + a*1.7), cos(aSeed*7. + a*1.3))*a;                 // the air is not quite still
    float young = exp(-(t - aV.w)*5.5);
    b = smoothstep(-.12, .32, left) * pow(1. - k, 1.7) * (1. + 2.2*young);
    float g = hash(aSeed*3.1 + floor(uTime*(7. + 5.*hash(aSeed))));                     // the last sparks of a willow glitter, one here, one there
    b *= mix(1., .35 + 1.3*g, H.w*smoothstep(.75, .3, left));
    c = mix(c, vec3(1.), .55*young*(1. - k));
    c = mix(c, c*vec3(1., .55, .25), .55*smoothstep(.35, -.1, left));                    // and goes out in embers
    size = mix(.034, .015, k)*(j < .5 ? 1. : .9);
  }
  vec4 v = viewMatrix*vec4(p, 1.); float d = -v.z;
  if (d < .05 || dot(p, p) > 94.) return;
  float px = size*uView.x/d, m = max(px, uView.y);
  b *= min(1., px*px/(m*m)*1.6 + .16);
  vCol = vec4(c*b, 1.);
  gl_Position = projectionMatrix*v; gl_PointSize = m*2.4;
}`;
const FS = /* glsl */ `
flat in vec4 vCol; layout(location = 0) out vec4 o;
uniform float uPower;
void main(){
  vec2 q = gl_PointCoord*2. - 1.; float d = dot(q, q); if (d > 1.) discard;
  float f = (1. - d); f *= f; float core = exp(-d*9.);
  o = vec4(vCol.rgb*(f*.55 + core*1.6)*uPower, 0.);     // light, and nothing that covers what lies behind
}`;

export function makeSparks(ctx) {
  const n = SLOTS * STARS,
    trail = ctx.quality?.tier === 'low' ? 8 : 13,
    g = new InstancedBufferGeometry(),
    attr = (size) => new InstancedBufferAttribute(new Float32Array(n * size), size),
    V = attr(4),
    C = attr(4),
    S = attr(1);
  g.setAttribute(
    'position',
    new BufferAttribute(
      Float32Array.from({ length: trail * 3 }, (_, i) => (i % 3 ? 0 : i / 3)),
      3,
    ),
  );
  g.setAttribute('aV', V);
  g.setAttribute('aC', C);
  g.setAttribute('aSeed', S);
  for (let i = 0; i < n; i++) S.array[i] = (i * 0.61803) % 1;
  g.instanceCount = 0;
  g.boundingSphere = new Sphere(new Vector3(), 10);
  const u = {
      uAt: { value: Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, -99)) },
      uFrom: { value: Array.from({ length: SLOTS }, () => new Vector4()) },
      uHow: { value: Array.from({ length: SLOTS }, () => new Vector4(1, 0, 0, 0)) },
      uView: { value: new Vector2(900, 1.5) },
      uTrail: { value: trail },
      uTime: ctx.u.uTime,
      uPower: { value: 2.1 },
    },
    m = new ShaderMaterial({
      name: 'sparks',
      glslVersion: GLSL3,
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: u,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    }),
    points = new Points(g, m);
  points.name = 'fireworks';
  points.renderOrder = 23;
  points.frustumCulled = false;
  points.matrixAutoUpdate = false;
  points.visible = false;
  points.layers.enable(LAYER.REFLECT);
  points.onBeforeRender = (r, s, c, geo, mat) => {
    const rt = r.getRenderTarget(),
      h = rt ? rt.viewport.w : ctx.engine.H;
    u.uView.value.set(0.5 * h * c.projectionMatrix.elements[5], clamp(h / 620, 0.9, 2.6));
    mat.uniformsNeedUpdate = true;
  };
  ctx.scene.add(points);
  return {
    points,
    uniforms: u,
    /** Load a slot with the stars of a shell. */
    load(slot, { list, drag, fall, life, trail: tail, glitter = 0 }, { at, from, rise, size, colors, turn }) {
      const base = slot * STARS,
        c = Math.cos(turn),
        s = Math.sin(turn);
      for (let i = 0; i < STARS; i++) {
        const q = list[i],
          o = (base + i) * 4;
        if (!q) {
          V.array[o + 3] = 1e6;
          C.array[o + 3] = 0.001;
          continue;
        }
        // where it wants to be times the drag: that is the speed which gets it there
        const k = size * drag,
          x = q.p[0] * k,
          z = q.p[2] * k,
          col = colors[q.c] ?? colors[0];
        V.array[o] = x * c + z * s;
        V.array[o + 1] = q.p[1] * k;
        V.array[o + 2] = z * c - x * s;
        V.array[o + 3] = q.late ?? 0;
        C.array[o] = col.r;
        C.array[o + 1] = col.g;
        C.array[o + 2] = col.b;
        C.array[o + 3] = life * q.life;
      }
      for (const a of [V, C]) {
        a.addUpdateRange(base * 4, STARS * 4);
        a.needsUpdate = true;
      }
      u.uFrom.value[slot].set(from[0], from[1], from[2], rise);
      u.uHow.value[slot].set(drag, fall, tail, glitter);
      u.uAt.value[slot].set(at[0], at[1], at[2], -99);
    },
    time(slot, t) {
      u.uAt.value[slot].w = t;
    },
    /** The highest slot in use, or none. */
    show(slots) {
      points.visible = slots > 0;
      g.instanceCount = slots * STARS;
    },
    dispose() {
      points.removeFromParent();
      g.dispose();
      m.dispose();
    },
  };
}
