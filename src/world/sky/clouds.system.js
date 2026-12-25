import {
  Mesh,
  InstancedBufferGeometry,
  InstancedBufferAttribute,
  BufferAttribute,
  BufferGeometry,
  ShaderMaterial,
  DoubleSide,
  Vector3,
  Color,
  DynamicDrawUsage,
} from 'three';
import { LAYER } from '../../core/layers.js';
import { GLSL_NOISE } from '../../core/glsl.js';
import { rng, damp, smoothstep, TAU, DEG } from '../../core/random.js';
import { front, sight } from '../../core/sight.js';
import { col } from '../../core/palette.js';
import { AT } from './hours.js';

// Long level clouds with round ends, as a poster painter would lay them: fingers grown together in the middle and reaching out to left and
// right in turn, with deep round coves of sky between them. Bright along the cut edge, thin as breath within, wiped away below and toward
// one end, some dusted with gold. Each band is a thin pillow bent round the axis of the globe, so it
// has a front, a back and a rounded upper edge.
//
// One instanced draw for all bands, sorted from far to near, and one more of plain cards for the river's mirror. The bands in the picture come
// first, and it gets no more than those.
const BARS = 5,
  STEP = 1.72; // fingers in a band, and how far apart they lie, in half heights of a finger

/** Front and back of a pillow: a grid in s along the band and t across it, side +1 or -1. */
function pillow(ns, nt, sides) {
  const p = [],
    ix = [];
  for (const side of sides) {
    const base = p.length / 3;
    for (let j = 0; j <= nt; j++)
      for (let i = 0; i <= ns; i++) {
        const s = (i / ns) * 2 - 1;
        p.push(Math.sign(s) * Math.abs(s) ** 0.82, (j / nt) * 2 - 1, side);
      }
    for (let j = 0; j < nt; j++)
      for (let i = 0; i < ns; i++) {
        const a = base + j * (ns + 1) + i,
          b = a + ns + 1;
        side > 0 ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(ix);
  return g;
}

/** The bands of the day. Bars are (x, y, half length, half height) in world units along the arc. */
function compose() {
  const r = rng('bands'),
    list = [];
  const band = (o) => {
    const h = o.h,
      bars = [],
      turn = r.int(0, 1);
    for (let i = 0; i < BARS; i++) {
      // long to the left and short to the right, then the other way round, and all of them shorter above and below
      const m = i - (BARS - 1) / 2,
        env = o.len * (1 - (Math.abs(m) / (BARS + 1)) * 1.24),
        reach = (far) => env * (far ? r.range(0.86, 1.08) : r.range(0.4, 0.58));
      const left = reach((i + turn) % 2 === 0),
        right = reach((i + turn) % 2 === 1);
      bars.push([(right - left) / 2, m * h * STEP, (right + left) / 2, h * r.range(0.82, 1.0)]);
    }
    const L = Math.max(...bars.map((b) => Math.abs(b[0]) + b[2] + b[3])) + 0.03,
      H = h * ((STEP * (BARS - 1)) / 2 + 1);
    list.push({ gold: 0, ...o, bars, L, H, seed: r() * 50, speed: r.range(0.7, 1.25) });
  };
  // azimuth in degrees from south (negative: east, the left of the picture), height, radius, half length, half height of a finger, gold, calls for this much cloud
  const around = [
    [-30, -1.42, 8.75, 3.7, 0.15, 0, 0.0],
    [40, -1.18, 8.6, 3.5, 0.155, 0.9, 0.1],
    [4, -0.35, 8.9, 3.0, 0.12, 0, 0.55],
    [-52, 0.35, 8.4, 3.0, 0.116, 0.8, 0.25],
    [62, 0.95, 8.5, 2.9, 0.112, 0, 0.35],
    [-27, 2.75, 8.2, 2.1, 0.078, 0, 0.62],
    [30, 3.35, 8.0, 2.4, 0.084, 0.7, 0.45],
    [-72, 4.1, 7.4, 2.0, 0.074, 0, 0.8],
    [-118, -0.9, 8.6, 3.3, 0.145, 0.7, 0.15],
    [176, -1.25, 8.7, 3.8, 0.155, 0.6, 0.0],
    [148, 0.9, 8.5, 2.9, 0.112, 0, 0.4],
    [-152, 1.4, 8.4, 2.6, 0.106, 0, 0.5],
    [116, 3.1, 8.0, 2.2, 0.08, 0.5, 0.7],
  ];
  for (const [az, y, radius, len, h, gold, keep] of around) band({ az: az * DEG, y, radius, len, h, gold, keep });
  return list;
}

const VS = /* glsl */ `
attribute vec4 iPlace, iLook, iBar0, iBar1, iBar2, iBar3, iBar4; // azimuth, radius, height, gold | half length, half height, seed, amount
uniform float uThick; varying vec4 vP; varying vec3 vN3, vE; varying float vFade; flat varying vec4 vBar[${BARS}]; flat varying vec4 vLook;
SDF
void main(){
  vBar[0] = iBar0; vBar[1] = iBar1; vBar[2] = iBar2; vBar[3] = iBar3; vBar[4] = iBar4; vLook = vec4(iLook.xyz, iPlace.w);
  vec2 q = position.xy*iLook.xy; float d = bars(q), rad = iPlace.y, a = iPlace.x + q.x/rad, side = position.z;
  float th = uThick*sqrt(1. - pow(1. - clamp(d/(FINGER*.6), 0., 1.), 2.));
  vec3 o = vec3(sin(a), 0., -cos(a)), w = o*(rad + side*th) + vec3(0., iPlace.z + q.y, 0.);
  vec3 e = cameraPosition - w; float D = length(e); e /= D; vE = e; vN3 = o; vP = vec4(w, side);
  vFade = smoothstep(-.10, .34, dot(-e, o))* // the far half of the ring shows; the near half would stand before the picture
    smoothstep(6., 15., D)*smoothstep(.88, .58, abs(e.y))*iLook.w; // from near by a band would be a board with a hard edge
  gl_Position = vFade < .004 ? vec4(2.,2.,2.,1.) : projectionMatrix*viewMatrix*vec4(w, 1.);
  vLocal = q;
}`;
const SDF = /* glsl */ `
varying vec2 vLocal;
#define FINGER (vLook.y/${((STEP * (BARS - 1)) / 2 + 1).toFixed(2)}) // half the height of a finger
/** Depth inside the union of the fingers, positive within; where one ends between two others the cove is round. */
float bars(vec2 p){
  float d = -1e3, r = FINGER*1.7;
  for (int i = 0; i < ${BARS}; i++) { vec4 b = vBar[i]; vec2 q = p - b.xy; q.x = max(abs(q.x) - b.z, 0.); float k = b.w - length(q), h = max(r - abs(d - k), 0.)/r; d = max(d, k) + h*h*r*.25; }
  return d;
}`;
const FS = /* glsl */ `
varying vec4 vP; varying vec3 vN3, vE; varying float vFade; flat varying vec4 vBar[${BARS}]; flat varying vec4 vLook;
uniform vec3 uLit, uDim, uKey, uSunDir, uGoldCol;
${GLSL_NOISE}
SDF
void main(){
  vec2 p = vLocal; float d = bars(p), w = fwidth(d) + 1e-5; if (d < -w) discard;
  vec2 g = vec2(bars(p + vec2(.008,0.)) - d, bars(p + vec2(0.,.008)) - d)/.008;
  float rim = clamp(d/(FINGER*.42), 0., 1.), y = p.y/vLook.y, brink = pow(1. - rim, 1.6), wash = vnoise(vec2(p.x*.8 + vLook.z, p.y*2.1))*.7 + vnoise(vec2(p.x*2.3 + vLook.z, p.y*4.6))*.3 - .5; // water on damp paper: wide and soft, never streaks, or mist turns into planks
  vec3 side = vec3(-vN3.z, 0., vN3.x), n = normalize(vN3*vP.w*(1. - brink*.6) - (side*g.x + vec3(0.,1.,0.)*g.y)*brink);
  // bokashi: full along the cut edge, thin within, wiped away with a damp brush toward the foot and toward one end
  float top = clamp(-g.y, 0., 1.), foot = clamp(g.y, 0., 1.), end = p.x/vLook.x*(fract(vLook.z*7.) > .5 ? 1. : -1.);
  float ink = smoothstep(-1.05, .80, y + wash*.7), a = smoothstep(-w*.6, w*.6, d)*mix(1., smoothstep(0., 1., rim), foot*.8);
  a *= mix(.20, .74, ink)*mix(1., .66, smoothstep(0., 1., rim))*(1. - .94*smoothstep(.0, .95, end + wash*.35)); // within, the fingers are one sheet: no line may tell where one was laid on the next
  float sun = dot(n, uSunDir), back = pow(max(dot(-vE, uSunDir), 0.), 5.), lit = clamp(.30 + .42*ink + .30*sun + .30*n.y*brink + wash*.16, 0., 1.);
  vec3 c = mix(uDim, uLit, lit) + uKey*.03*back;
  c = mix(c, uLit*1.12, .45*top*smoothstep(.16, .03, d/FINGER)); // the light caught along the cut edge
  if (vLook.w > .01) { // cut leaf, scattered from the upper edge inward
    vec2 gp = p*17. + vLook.z*3. + 1.8*vec2(vnoise(p*3.1 + 3.), vnoise(p*3.7 + 17.)); gp.x += 9.*hash11(floor(gp.y)); // no rows, no columns
    vec2 id = floor(gp), f = fract(gp) - .5; vec2 r = hash22(id), r2 = hash22(id + 31.7);
    float dens = vLook.w*smoothstep(-.9, .75, y + (vnoise(p*1.7 + vLook.z) - .5)*1.7)*.46, an = r2.x*6.283; vec2 k = f - (r - .5)*.45; k = vec2(k.x*cos(an) + k.y*sin(an), -k.x*sin(an) + k.y*cos(an));
    float s = .09 + .20*r2.y*r2.y, px = length(fwidth(p))*12. + 1e-4, leaf = smoothstep(px*.6, -px*.6, max(abs(k.x), abs(k.y)*(1. + r2.y)) - s)*step(r.x, dens);
    vec3 rn = normalize(n + .9*vec3(r2 - .5, r.y - .5)); float spec = pow(max(dot(reflect(-uSunDir, rn), vE), 0.), 14.);
    float fine = clamp(1.5 - px*3., 0., 1.), mean = dens*.09; // from afar the leaf is a warm breath, near by it is leaf
    vec3 leafC = uGoldCol*(.52*uLit + .25*uDim + uKey*(.16*max(dot(rn, uSunDir), 0.) + 1.5*spec*fine));
    c = mix(c, leafC, mix(mean*2.2, leaf, fine)); a = max(a, leaf*fine*.9*smoothstep(-w, w, d));
  }
  a *= vFade; if (a < .004) discard;
  gl_FragColor = vec4(c, a);
}`;

export default {
  id: 'clouds',
  order: 41,
  init(ctx) {
    const { scene, u } = ctx,
      list = compose(),
      n = list.length;
    const v = (value) => ({ value });
    const un = {
      uLit: v(new Color()),
      uDim: v(new Color()),
      uKey: u.uSunColor,
      uSunDir: u.uSunDir,
      uGoldCol: v(col('goldLeaf').clone()),
      uThick: v(0.07),
    };
    const mat = new ShaderMaterial({
      name: 'clouds',
      uniforms: un,
      vertexShader: VS.replace('SDF', SDF),
      fragmentShader: FS.replace('SDF', SDF),
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    const attr = (k) => {
      const a = new InstancedBufferAttribute(new Float32Array(n * k), k);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    const bars = Array.from({ length: BARS }, () => attr(4)),
      A = { iPlace: attr(4), iLook: attr(4), ...Object.fromEntries(bars.map((b, i) => [`iBar${i}`, b])) };
    const make = (g, name) => {
      const ig = new InstancedBufferGeometry();
      ig.index = g.index;
      ig.setAttribute('position', g.attributes.position);
      for (const k in A) ig.setAttribute(k, A[k]);
      ig.instanceCount = n;
      const m = new Mesh(ig, mat);
      m.name = name;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.renderOrder = -20;
      scene.add(m);
      return m;
    };
    const mesh = make(pillow(26, 6, [-1, 1]), 'clouds'),
      mirror = make(pillow(10, 1, [0]), 'clouds-reflection');
    mirror.layers.set(LAYER.REFLECT);

    const order = list.map((_, i) => i),
      dist = new Float32Array(n),
      show = new Float32Array(n),
      eye = new Vector3(1e9, 0, 0),
      spot = new Vector3(),
      ranks = new Uint8Array(n),
      first = front(mesh, ctx, (k) => {
        mesh.geometry.instanceCount = k;
      });
    let turn = 0,
      sorted = -1;
    /** Is any of this band in the picture? What the shader fades out does not count: the near half of the ring, and what the camera has its nose in. */
    const visible = (b, a, s) => {
      for (let k = -2; k <= 2; k++) {
        const q = a + (k * 0.4 * b.L) / b.radius,
          x = Math.sin(q),
          z = -Math.cos(q),
          r = Math.hypot(0.2 * b.L, b.H) + 0.1;
        spot.set(x * b.radius, b.y, z * b.radius);
        if (!s.sees(spot, r)) continue;
        const ex = s.eye.x - spot.x,
          ey = s.eye.y - spot.y,
          ez = s.eye.z - spot.z,
          d = Math.hypot(ex, ey, ez);
        if (d < r * 2 || (-(ex * x + ez * z) / d > -0.1 - r / d && Math.abs(ey) / d < 0.88 + r / d)) return true;
      }
      return false;
    };
    const byDist = (a, b) => dist[b] - dist[a];
    function place(force) {
      const cam = ctx.camera.position,
        s = sight(ctx);
      let seen = 0;
      for (let i = 0; i < n; i++) {
        const b = list[i],
          a = b.az + turn * b.speed;
        dist[i] = Math.hypot(Math.sin(a) * b.radius - cam.x, b.y - cam.y, -Math.cos(a) * b.radius - cam.z);
      }
      if (force || cam.distanceToSquared(eye) > 0.6 || turn - sorted > 0.02) {
        eye.copy(cam);
        sorted = turn;
        order.sort(byDist);
      }
      for (let k = 0; k < n; k++) {
        const i = order[k],
          b = list[i];
        if (show[i] > 0.004 && visible(b, b.az + turn * b.speed, s)) ranks[k] = seen++;
        else ranks[k] = 255;
      }
      for (let k = 0, rest = seen; k < n; k++) {
        const b = list[order[k]],
          j = (ranks[k] < 255 ? ranks[k] : rest++) * 4,
          i = order[k];
        const P = A.iPlace.array,
          L = A.iLook.array;
        P[j] = b.az + turn * b.speed;
        P[j + 1] = b.radius;
        P[j + 2] = b.y;
        P[j + 3] = b.gold;
        L[j] = b.L;
        L[j + 1] = b.H;
        L[j + 2] = b.seed;
        L[j + 3] = show[i];
        for (let q = 0; q < BARS; q++) bars[q].array.set(b.bars[q], j);
      }
      for (const k in A) A[k].needsUpdate = true;
      first(seen, n);
    }
    function tint() {
      const V = ctx.sky.palette?.v;
      if (!V) return;
      const m = 1 + 0.5 * (ctx.sky.moonlight || 0),
        g = ctx.weather.mix?.gloom || 0;
      un.uLit.value.setRGB(V[AT.cloudLit], V[AT.cloudLit + 1], V[AT.cloudLit + 2]).multiplyScalar(m * (1 - 0.22 * g));
      un.uDim.value.setRGB(V[AT.cloudShade], V[AT.cloudShade + 1], V[AT.cloudShade + 2]).multiplyScalar(m * (1 - 0.1 * g));
    }
    const amounts = (dt) => {
      const want = ctx.weather.mix?.clouds ?? 0.7;
      for (let i = 0; i < n; i++) {
        const to = smoothstep(list[i].keep - 0.08, list[i].keep + 0.12, want);
        show[i] = dt > 1 ? to : damp(show[i], to, 0.5, dt);
      }
    };
    amounts(9);
    tint();
    place(true);

    return {
      update(dt, t) {
        turn += dt * 0.0026 * (ctx.calm ? 0.4 : 1) * (0.7 + 0.6 * ctx.wind.strength);
        if (turn > TAU * 50) turn = 0;
        amounts(dt);
        tint();
        place(false);
      },
      dispose() {
        mesh.geometry.dispose();
        mirror.geometry.dispose();
        mat.dispose();
      },
    };
  },
};
