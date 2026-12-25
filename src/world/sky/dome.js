import {
  Mesh,
  SphereGeometry,
  ShaderMaterial,
  BackSide,
  Vector3,
  Color,
  Matrix3,
  Scene,
  OrthographicCamera,
  WebGLCubeRenderTarget,
  HalfFloatType,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  NoBlending,
} from 'three';
import { DOME_R, HORIZON_Y, CAP, GLSL_DOME } from '../../core/astro.js';
import { GLSL_NOISE } from '../../core/glsl.js';
import { LAYER } from '../../core/layers.js';
import { fullscreenTriangle } from '../../core/post.js';

// The painted inside of the glass, and the light it gives.
//
// The dome is a woodblock sky: bokashi, the graded wash a printer wipes onto the block by hand. A deep band at the crown,
// a clear middle, a warm line over the land that gathers toward the sun. The same function, seen from the ground and
// blurred by roughness, is written straight into a small prefiltered cube map: the ambient light of the whole scene.

export const makeSkyUniforms = () => ({
  uBand: { value: Array.from({ length: 5 }, () => new Color()) }, // toward the sun: horizon, low, middle, high, crown
  uFar: { value: Array.from({ length: 3 }, () => new Color()) }, //  away from it: horizon, low, middle
  uSunAt: { value: new Vector3(0, 0.3, -1) }, //  unit vector from the centre of the globe to the painted sun
  uDisc: { value: new Color() }, //               colour of the disc, linear: vermilion ink when low, light itself when high
  uGlow: { value: new Color() }, //               and of the glow around it
  uSunLook: { value: new Vector3(0.056, 1, 0) }, // radius of the disc (chord), glow around it, broad rays 0..1
  uDogs: { value: 0 }, //                         0..1 the ring and the two mock suns of a frosty day
  uMoonAt: { value: new Vector3(0, 0.3, -1) },
  uHalo: { value: new Color(0, 0, 0) }, //        light the moon spreads in the haze
  uStarry: { value: 0 }, //                       0 day .. 1 dark night: the breath of the Milky Way
  uStarMat: { value: new Matrix3() }, //          stars -> world
  uJewel: { value: 0 }, //                        Diamond Fuji
  uPearl: { value: 0 }, //                        Pearl Fuji
});

const GLSL_SKY = /* glsl */ `
uniform vec3 uBand[5], uFar[3], uSunAt, uDisc, uGlow, uSunLook, uMoonAt, uHalo; uniform float uStarry, uJewel;
/** h: 0 at the land .. 1 at the crown. w: 1 toward the sun .. 0 away. */
vec3 bokashi(float h, float w){
  vec3 c = mix(mix(uFar[0], uBand[0], w), mix(uFar[1], uBand[1], w), smoothstep(-.01, .125, h));
  c = mix(c, mix(uFar[2], uBand[2], .35 + .65*w), smoothstep(.055, .29, h));
  c = mix(c, uBand[3], smoothstep(.20, .60, h));
  return mix(c, uBand[4], smoothstep(.54, .98, h));
}
float sunward(vec3 n){ vec2 a = n.xz/max(length(n.xz), .02), b = uSunAt.xz/max(length(uSunAt.xz), .02); float w = .5 + .5*dot(a, b); w = w*w*(3.-2.*w); return mix(w, .5, smoothstep(.75, 1., abs(n.y))); }
float height01(float y){ return (y*${DOME_R.toFixed(2)} - (${HORIZON_Y.toFixed(2)})) / ${(DOME_R - HORIZON_Y).toFixed(2)}; }
`;

const VS =
  'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }';
const FRAG = /* glsl */ `
varying vec3 vP; uniform mat3 uStarMat; uniform float uTime, uDogs, uPearl;
${GLSL_NOISE}
${GLSL_DOME}
${GLSL_SKY}
void main(){
  vec3 n = normalize(vP);
  float h = height01(n.y), az = atan(n.x, -n.z);
  // a hand-wiped gradation is never quite level, and the grain of the cherry block shows in it
  float wipe = vnoise(vec2(az*2.3 + 7., h*5.))*.6 + vnoise(vec2(az*5.7, h*17.))*.4 - .5;
  float grain = vnoise(vec2(az*4.5 + 3., h*150. + 5.*vnoise(vec2(az*1.6, h*7.)))) - .5;
  float hh = h + wipe*.030*smoothstep(-.02, .12, h) + grain*.006;
  vec3 c = bokashi(hh, sunward(n)) * (1. + grain*.030);

  // the sun: low, a flat printed disc of vermilion wiped a little darker at its foot; high, a round of gold leaf, paler in the middle. Both in a wide soft glow
  vec3 sd = n - uSunAt; float q = length(sd), r = uSunLook.x, e = fwidth(q)*.75 + .0006;
  float glow = uSunLook.y;
  if (glow > .001) {
    float leaf = smoothstep(.45, 2.2, uDisc.g), k1 = q/r;
    c += uGlow * glow * (mix(.42, .30, leaf)*exp(-q*q*26.) + .16*exp(-q*3.4) + (mix(.55, .16, leaf) + 2.*uJewel)*exp(-q*q*230.) + leaf*.13*exp(-((k1 - 1.75)/.30)*((k1 - 1.75)/.30)));
    if (uDogs > .01) { // ice in the air bends the light: a ring round the sun, red inside, and a mock sun to its left and right
      vec3 e1 = normalize(cross(vec3(0.,1.,0.), uSunAt)), u1 = cross(uSunAt, e1); float x = dot(sd, e1), y = dot(sd, u1), s = q - .335;
      vec3 bow = vec3(exp(-((s + .004)/.0085)*((s + .004)/.0085)), exp(-((s - .003)/.0095)*((s - .003)/.0095)), exp(-((s - .011)/.013)*((s - .011)/.013)));
      float dog = exp(-y*y/.00042), tail = s > 0. ? exp(-s*22.) : exp(-s*s/.00012);
      c += uDogs * (bow*(.07 + .15*smoothstep(.55, 1., y/max(q, .01))) + mix(bow, vec3(1.,.96,.88), .5)*dog*tail*.75) * smoothstep(.0, .06, h);
    }
    if (uSunLook.z > .001) { // the first sunrise: beams between unseen clouds, no two alike, that wander slowly and tire on the way up
      vec3 east = normalize(cross(vec3(0.,1.,0.), uSunAt)), up = cross(uSunAt, east); float a = atan(dot(sd, east), dot(sd, up));
      float beam = smoothstep(.40, .92, vnoise(vec2(a*2.3 + 4.3, uTime*.035)))*.75 + smoothstep(.36, .95, vnoise(vec2(a*6.1 + 9., uTime*.05 + 7.)))*.45 + smoothstep(.45, .95, vnoise(vec2(a*14. + 1., uTime*.06 + 3.)))*.16;
      beam *= uSunLook.z * smoothstep(r*1.1, r*4.2, q) * exp(-q*1.25) * smoothstep(-.03, .06, h);
      c = mix(c, c*vec3(.72,.55,.42) + vec3(.98,.63,.27), clamp(beam*.66, 0., .62)) + uSunLook.z*vec3(.34,.17,.05)*exp(-q*3.2)*smoothstep(-.03, .05, h);
    }
    float disc = smoothstep(r+e, r-e, q) * smoothstep(-.035, -.012, h);
    vec3 ink = mix(uDisc, vec3(1.25,.085,.04), uSunLook.z*.85) * mix(.80, 1.08, smoothstep(-r, r, dot(sd, vec3(0.,1.,0.))));
    ink *= mix(vec3(1.), mix(vec3(1.22,1.24,1.32), vec3(.86,.70,.44), smoothstep(.45, 1., k1)), leaf)*(1. + 1.6*uJewel*leaf);
    c = mix(c, ink, disc);
  }
  if (uHalo.b > .0005) { float m = length(n - uMoonAt); c += uHalo * (exp(-m*m*130.)*.9 + exp(-m*7.5)*.42 + .10*exp(-m*2.2)); }

  if (uPearl > .002) { // the full moon on the summit: a corona like the inside of a shell, pale blue, then bronze, then ring after ring of rose and green, each fainter
    float m = length(n - uMoonAt), k = m/.068 - 1.; vec3 shell = .5 + .5*cos(6.2831*(vec3(.02, .16, .34) - k*.40 + .02*sin(uTime*.10)));
    c += uPearl * (vec3(.50,.62,.86)*(.55*exp(-m*m*95.) + .10*exp(-m*4.5)) + shell*vec3(1.,.94,1.04)*.36*exp(-k*.95)*smoothstep(-.1, .35, k)) * smoothstep(-.01, .05, h);
  }
  if (uStarry > .01) { // the Milky Way, thin in winter, where the arm turns away behind Orion and the Charioteer
    vec3 s = skyOf(n); s = s * uStarMat; // transpose: world -> stars
    float b = dot(s, vec3(-.8677,.4560,-.1981)), l = dot(s, vec3(-.0549,-.4839,-.8734));
    float cloud = fbm2(s*4.2 + 3.) , rift = vnoise(s*8.6 + 11.);
    float band = exp(-b*b/.032) * smoothstep(.20,.78, cloud) + .5*exp(-b*b/.10)*cloud;
    c += vec3(.030,.040,.066) * uStarry * band * (1. - .55*rift*exp(-b*b/.006)) * (.62 + .75*max(l,0.)) * smoothstep(.04,.30,h);
  }
  // below the line of the land there is only the shaded inside of the base
  c = mix(c, uFar[2]*.18, smoothstep(.0, -.055, h));
  gl_FragColor = vec4(c, 1.);
}`;

export function makeDome(ctx, S) {
  const mat = new ShaderMaterial({
    name: 'sky-dome',
    side: BackSide,
    depthWrite: false,
    uniforms: { ...S, uTime: ctx.u.uTime },
    vertexShader: VS,
    fragmentShader: FRAG,
  });
  const dome = new Mesh(new SphereGeometry(DOME_R, 48, 28), mat);
  dome.name = 'sky-dome';
  dome.frustumCulled = false;
  dome.matrixAutoUpdate = false;
  dome.renderOrder = 50; // after everything solid: only the sky that shows is shaded
  dome.layers.enable(LAYER.REFLECT);
  return dome;
}

// ---- ambient light ------------------------------------------------------------------------------
// three.js wants a cube whose mip levels hold the surroundings blurred for rising roughness (PMREM). Its own generator takes
// 256 samples a texel at 256 squared, a visible hitch on a phone. Our surroundings are one short function, so we write a cube of
// 32 squared directly, one level at a time: a fraction of a millisecond, often enough to follow a scrubbed clock.
const SIZE = 32,
  LEVELS = 3; // 32, 16, 8: the last must be 8
const ENV = /* glsl */ `
varying vec2 u; uniform int uFace, uCount; uniform float uRough; uniform vec3 uTint, uGround, uGlowCol;
${GLSL_DOME}
${GLSL_SKY}
vec3 dirOf(vec2 p){ // the GL cube convention, as three.js reads render-target cubes
  if (uFace == 0) return vec3(1., -p.y, -p.x); if (uFace == 1) return vec3(-1., -p.y, p.x);
  if (uFace == 2) return vec3(p.x, 1., p.y); if (uFace == 3) return vec3(p.x, -1., -p.y);
  return uFace == 4 ? vec3(p.x, -p.y, 1.) : vec3(-p.x, -p.y, -1.);
}
vec3 around(vec3 d){
  vec3 n = squeezeY(vec3(d.x, max(d.y, -.2), d.z), ${CAP.toFixed(5)});
  vec3 c = bokashi(height01(n.y), sunward(n));
  float q = length(d - uSunAt);
  c += uGlowCol * (.5*exp(-q*q*9.) + .25*exp(-q*2.2));
  return mix(c*uTint, uGround*(1. + .35*d.y), smoothstep(.045, -.10, d.y));
}
void main(){
  vec3 N = normalize(dirOf(u*2.-1.));
  if (uRough < .02) { gl_FragColor = vec4(around(N), 1.); return; }
  vec3 T = normalize(cross(abs(N.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.), N)), B = cross(N, T), acc = vec3(0.); float w = 0., a2 = uRough*uRough*uRough*uRough;
  for (int i = 0; i < uCount; i++) {
    float x = (float(i)+.5)/float(uCount), phi = float(i)*2.39996323, d = 1./(1. - x + a2*x), c = (1. - x - a2*x)*d;
    if (c <= 0.) continue;
    float s = sqrt(max(0., 1.-c*c)); vec3 L = N*c + (T*cos(phi) + B*sin(phi))*s;
    acc += around(L)*c; w += c;
  }
  gl_FragColor = vec4(acc/max(w, 1e-4), 1.);
}`;

export function makeAmbient(ctx, S) {
  const { renderer, scene } = ctx;
  const rt = new WebGLCubeRenderTarget(SIZE, {
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: false,
    type: HalfFloatType,
    colorSpace: LinearSRGBColorSpace,
    depthBuffer: false,
  });
  for (let l = 0; l < LEVELS; l++) rt.texture.mipmaps.push({ width: SIZE >> l, height: SIZE >> l });
  rt.texture.name = 'ambient';
  rt.texture.isPMREMTexture = true;
  const uniforms = {
    ...S,
    uFace: { value: 0 },
    uCount: { value: 1 },
    uRough: { value: 0 },
    uTint: { value: new Color(1, 1, 1) },
    uGround: { value: new Color(0.3, 0.3, 0.3) },
    uGlowCol: { value: new Color(0, 0, 0) },
  };
  const mat = new ShaderMaterial({
    name: 'ambient',
    uniforms,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: ENV,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new Mesh(fullscreenTriangle, mat);
  quad.frustumCulled = false;
  const qs = new Scene();
  qs.add(quad);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let pending = 0; // bit per level still to be written
  function level(l) {
    const prev = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel(),
      size = SIZE >> l;
    uniforms.uRough.value = l === LEVELS - 1 ? 1 : 1 - Math.sqrt(1 - l / (LEVELS - 1));
    uniforms.uCount.value = l === 0 ? 1 : l === 1 ? 20 : 72;
    rt.viewport.set(0, 0, size, size);
    for (let f = 0; f < 6; f++) {
      uniforms.uFace.value = f;
      renderer.setRenderTarget(rt, f, l);
      renderer.render(qs, cam);
    }
    rt.viewport.set(0, 0, SIZE, SIZE);
    renderer.setRenderTarget(prev, face, mip);
  }
  scene.environment = rt.texture;
  scene.environmentIntensity = 1;
  return {
    uniforms,
    texture: rt.texture,
    /** The light has changed: write the levels again, one per frame, the diffuse one first. */
    touch() {
      pending = (1 << LEVELS) - 1;
    },
    step() {
      if (!pending) return false;
      for (let l = LEVELS - 1; l >= 0; l--)
        if (pending & (1 << l)) {
          pending &= ~(1 << l);
          level(l);
          return true;
        }
      return false;
    },
    now() {
      for (let l = 0; l < LEVELS; l++) level(l);
      pending = 0;
    },
    dispose() {
      rt.dispose();
      mat.dispose();
    },
  };
}

/** The JS twin of bokashi(): adds weight * colour at dome height h to out. `v` is a palette row (hours.js). */
export function bokashiAt(v, h, w, weight, out) {
  const s = (a, b, x) => {
    const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
    return t * t * (3 - 2 * t);
  };
  const k1 = s(-0.01, 0.125, h),
    k2 = s(0.055, 0.29, h),
    k3 = s(0.2, 0.6, h),
    k4 = s(0.54, 0.98, h);
  for (let i = 0; i < 3; i++) {
    const h0 = v[15 + i] + (v[i] - v[15 + i]) * w,
      h1 = v[18 + i] + (v[3 + i] - v[18 + i]) * w,
      h2 = v[21 + i] + (v[6 + i] - v[21 + i]) * (0.35 + 0.65 * w);
    let c = h0 + (h1 - h0) * k1;
    c += (h2 - c) * k2;
    c += (v[9 + i] - c) * k3;
    c += (v[12 + i] - c) * k4;
    out[i] += c * weight;
  }
  return out;
}
