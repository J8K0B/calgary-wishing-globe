import {
  MeshStandardMaterial,
  MeshDepthMaterial,
  RGBADepthPacking,
  DataTexture,
  RGBAFormat,
  FloatType,
  Vector2,
  Vector3,
  Vector4,
  Color,
  FrontSide,
} from 'three';
import { GLSL_UNIFORMS, GLSL_NOISE, GLSL_WIND, GLSL_SURFACE } from './glsl.js';
import { DOME, GROUND } from './layout.js';

// Every solid thing inside the glass is shaded by a MeshStandardMaterial patched here, so
// snow, lantern light, occlusion, haze, wind and hover shimmer behave the same everywhere.
//
//   makeMaterial({ name, params, vertexPars, vertexWorld, fragPars, surface, uniforms })
//     vertexWorld: GLSL that may change `vec3 wp` (world position) and `vec3 wn` (world normal)
//     surface:     GLSL that fills `Surf s` given p (world), q (object space), n (world normal),
//                  v (world view dir), px (world size of a pixel here), g (vec2 grain coords)
//
//   kitMaterial() is the one used by all geometry built with Kit.

const placeholder = (r = 0, g = 0, b = 0, a = 0) => {
  const t = new DataTexture(new Float32Array([r, g, b, a]), 1, 1, RGBAFormat, FloatType);
  t.needsUpdate = true;
  return t;
};

/** Shared uniform objects. Systems write .value; every material reads the same objects. */
export function createSharedUniforms() {
  return {
    uTime: { value: 0 },
    uWind: { value: new Vector4(0.82, 0, 0.57, 0.3) },
    uWindRun: { value: new Vector2() },
    uShake: { value: 0 },
    uShakeOff: { value: new Vector3() },
    uNight: { value: 0 },
    uLamp: { value: 0 },
    uSnowCover: { value: 0.75 },
    uGold: { value: 0 },
    uSunDir: { value: new Vector3(0.3, 0.7, 0.6).normalize() },
    uSunColor: { value: new Color(3, 2.8, 2.5) },
    uSkyColor: { value: new Color(0.35, 0.5, 0.7) },
    uGroundColor: { value: new Color(0.3, 0.3, 0.33) },
    uTopMap: { value: placeholder(-50, -50, -50, 0) },
    uSnowMap: { value: placeholder(0.6, 0, 0, 0) },
    uLightMap: { value: placeholder(0, 0, 0, -3) },
    uInk: { value: placeholder(0, 0, 0, 0) },
    uHover: { value: new Vector4(0, -99, 0, 0) },
    uHoverAmt: { value: 0 },
    uGlowPos: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
    uGlowCol: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] },
    uHaze: { value: new Vector4(0.35, 0.45, 0.6, 0.0) }, // rgb colour, a density per unit of water crossed
    uMist: { value: new Vector4(0, -3.2, 2.2, 0) }, // x amount, y base height, z falloff
    uHouse: { value: new Vector4(1, 0.89, 0.72, 0.9) }, // the house light of the Saddledome: rgb colour, a strength
  };
}

/** A number as GLSL writes it. */
const f = (x) => x.toFixed(5);
const VERT_PARS = /* glsl */ `
${GLSL_UNIFORMS}
${GLSL_NOISE}
${GLSL_WIND}
out vec3 vWP; out vec3 vWN; out vec3 vQ;
`;

const FRAG_PARS = /* glsl */ `
${GLSL_UNIFORMS}
${GLSL_NOISE}
${GLSL_SURFACE}
uniform vec4 uHaze; uniform vec4 uMist; uniform vec4 uHouse;
in vec3 vWP; in vec3 vWN; in vec3 vQ;
float gPx;
vec3 gSnowP = vec3(0.);
/** A turn by odd angles about all three axes. Noise with a hard threshold shows the cubes it is made of, as bars and corners along the axes; cut
 *  aslant the same cubes give flecks of every shape. Look up at ODD*x, and bring a slope found there back with slope*ODD. */
const mat3 ODD = mat3(.4436,.8369,.3206, -.7734,.1767,.6088, .4529,-.5180,.7256);
/** 1 while a feature of this world size is comfortably larger than a pixel, fading to 0 before it aliases. */
float lodf(float size){ return 1. - smoothstep(.30, 1.15, gPx/size); }
/** Gold snow lies on the white as flecks of beaten leaf, a few pixels wide whatever the distance: coarser ones take over as the camera draws back.
 *  A full coat would only turn olive under a blue moon. */
float gLeaf = 0.;
float cutLeaf(vec2 q){ vec2 i = floor(q), f = fract(q) - .5; vec3 h = hash33(vec3(i, 3.7)); f -= (h.xy - .5)*.45; float a = h.z*6.28, c = cos(a), s = sin(a); f = vec2(c*f.x + s*f.y, c*f.y - s*f.x); float r = .12 + .24*h.x*h.x; return step(.42, h.y)*smoothstep(.05, -.03, max(abs(f.x) - r, abs(f.y) - r*(.55 + .45*h.z))); }
float leafOn(vec3 p){
  if (uGold < .01) return 0.;
  float z = max(log2(max(gPx, 1e-5)*5.), -7.2), k = floor(z); vec2 o = (p.xz + p.y*vec2(.37,.21))*exp2(-k);
  return uGold * mix(cutLeaf(o), cutLeaf(o*.5 + 7.3), smoothstep(.30, 1., z - k));
}
vec3 snowTint(){ return mix(vec3(.83,.88,.95), vec3(1.0,.66,.20), gLeaf); }
/** Depth in the white, a factor on the finished light: blue where the land dips (dip 0..1), warm on its crests (dip -1..0), a little duller where feet go
 *  (tread). Field and heaped snow both ask here, so that a drift against a post belongs to the field it lies on. */
vec3 snowDepth(float dip, float tread){ return mix(vec3(1.), dip > 0. ? vec3(.70,.815,.965) : vec3(1.055,1.035,1.0), abs(dip)*.85) * mix(vec3(1.), vec3(.86,.905,.965), tread*.85); }
void snowLayer(inout Surf s, vec3 p, vec3 q, vec3 n){
  float c = 0.;
  if (s.snowable > .01 && uSnowCover > .01) {
    float open = openSky(p, .05);
    float nse = vnoise(p*6.)*.55 + vnoise(p*27.)*.45*lodf(.04);
    float edge = mix(1.0, .40, uSnowCover);
    c = smoothstep(edge, edge+.14, n.y + (nse-.5)*.40) * open * s.snowable;
  }
  s.snow = max(s.snow, c);
  if (s.snow > .001) {
    vec3 qo = ODD*q; vec4 gd = vnoised(qo*120.), fg = vnoised(qo*417. + 3.7); float gl = lodf(.008), fl = lodf(.0024), gr = mix(gd.x, fg.x, .5*fl)*gl;
    vec4 cl = vnoised(p*22.); float cw = lodf(.04);
    gLeaf = leafOn(p); vec3 sn = snowTint() * (.93 + .07*vnoise(p*3.) + .05*gr);
    s.albedo = mix(s.albedo, sn, s.snow);
    s.rough = mix(s.rough, mix(.86,.27,gLeaf), s.snow);
    s.metal = mix(s.metal, .80*gLeaf, s.snow);
    s.emissive += vec3(.95,.50,.08) * gLeaf * s.snow * (.035 + .055*uNight + .55*(1. - uNight)*dot(uSkyColor, vec3(.33))); // it keeps its own warmth in the cold light, by day the more: a leaf mirrors all the bright snow around it
    s.height = s.height*(1.-s.snow) + s.snow*.004;
    s.dg *= 1.-s.snow; s.dq = mix(s.dq, (gd.yzw*(.0011*120.*gl*(1.-.45*fl)) + fg.yzw*(.00042*417.*fl))*ODD, s.snow);
    gSnowP = cl.yzw*(.0034*22.*cw)*s.snow;
    s.sss = mix(s.sss, .55, s.snow);
    s.sparkle = mix(s.sparkle, 1., s.snow);
  }
}
vec3 bumpWorld(vec3 nW, vec3 pW, vec3 q, vec2 g, Surf s){
  vec3 dx = dFdx(pW), dy = dFdy(pW);
  float hx = dFdx(s.height) + dot(s.dq, dFdx(q)) + dot(s.dg, dFdx(g)) + dot(gSnowP, dx);
  float hy = dFdy(s.height) + dot(s.dq, dFdy(q)) + dot(s.dg, dFdy(g)) + dot(gSnowP, dy);
  vec3 r1 = cross(dy, nW), r2 = cross(nW, dx);
  float det = dot(dx, r1);
  vec3 gr = sign(det) * (hx*r1 + hy*r2);
  float m = length(gr), lim = abs(det)*1.4;
  if (m > lim) gr *= lim/m;
  return normalize(abs(det)*nW - gr);
}
/** 1 inside the Saddledome: within its walls and under its roof (core/layout.js, DOME). The sun and the sky stay outside; what one sees by is the house light. */
float inHall(vec3 p){
  vec2 d = p.xz - vec2(${f(DOME.x)}, ${f(DOME.z)}); if (dot(d, d) > ${f((DOME.foot - 0.08) ** 2)}) return 0.;
  vec2 k = vec2(d.x*${f(Math.cos(DOME.h))} - d.y*${f(Math.sin(DOME.h))}, d.x*${f(Math.sin(DOME.h))} + d.y*${f(Math.cos(DOME.h))}) / ${f(DOME.r)};
  return step(p.y, ${f(GROUND + DOME.mid - 0.03)} + ${f(DOME.high - DOME.mid)}*k.x*k.x - ${f(DOME.mid - DOME.low)}*k.y*k.y);
}
/** Lamps in the rafters, more over the middle than over the seats. */
vec3 houseLight(vec3 p, vec3 n){
  vec3 to = vec3(${f(DOME.x)}, ${f(GROUND + DOME.mid + 0.5)}, ${f(DOME.z)}) - p; float far = length(to.xz);
  float wrap = clamp(dot(n, normalize(to))*.55 + .30 + .28*n.y, 0., 1.);
  return uHouse.rgb * uHouse.a * wrap * mix(1.3, .75, smoothstep(1.5, 3.4, far));
}
/** Haze from the liquid between this point and the glass (or the camera, if it is inside). */
vec3 waterHaze(vec3 c, vec3 p){
  vec3 d = cameraPosition - p; float L = length(d); d /= L;
  float b = dot(p, d), cc = dot(p,p) - 94.5;
  float t = clamp(-b + sqrt(max(b*b - cc, 0.)), 0., L); // never less than nothing: at the rim of a triangle a point may be guessed far outside the glass
  float f = 1. - exp(-t * uHaze.a);
  c = mix(c, uHaze.rgb, f);
  if (uMist.x > .001) {
    vec2 off = vec2(p.x*.12, (p.z - 6.6 + (p.x > 0. ? .023 : .036)*p.x*p.x)*.72); // it is born on the river, which bends so (core/layout.js), and thins out toward the Dome
    float dens = exp(-max(p.y - uMist.y, 0.) * uMist.z) * mix(.30, 1., exp(-dot(off, off)*.7));
    float m = 1. - exp(-uMist.x * dens * min(t, 6.) * (.35 + .9*fbm2(vec3(p.x*.5 - uTime*.03, p.y*1.2, p.z*.5 + uTime*.02))));
    c = mix(c, uHaze.rgb*1.25 + uSunColor*.05, m*.86); // never so thick that one is lost in it
  }
  return c;
}
`;

let uid = 0;

/** @returns {MeshStandardMaterial & {depthMaterial: MeshDepthMaterial}} */
export function makeMaterial(
  u,
  {
    name = `mat${uid++}`,
    params = {},
    vertexPars = '',
    vertexWorld = '',
    fragPars = '',
    surface = '',
    final = '',
    uniforms = {},
    defines = {},
    depth = true,
    plainNormals = false,
  } = {},
) {
  const mat = new MeshStandardMaterial({ roughness: 1, metalness: 0, side: FrontSide, ...params });
  mat.name = name;
  Object.assign(mat.defines, defines);
  const key = `dome:${name}:${surface.length}:${vertexWorld.length}:${fragPars.length}`;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}\n${vertexPars}`)
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vec4 wPos4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wPos4 = instanceMatrix * wPos4;
        #endif
        wPos4 = modelMatrix * wPos4;
        vec3 wp = wPos4.xyz;
        vec3 wn = normalize(transformNormalByInverseViewMatrix(transformedNormal, viewMatrix));
        vQ = position;
        ${vertexWorld}
        ${plainNormals ? '' : 'transformedNormal = (viewMatrix * vec4(wn, 0.)).xyz; vNormal = normalize(transformedNormal);'}
        wPos4 = vec4(wp, 1.);
        vWP = wp; vWN = wn;
        vec4 mvPosition = viewMatrix * wPos4;
        gl_Position = projectionMatrix * mvPosition;`,
      )
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = wPos4;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}\n${typeof fragPars === 'function' ? fragPars(sh) : fragPars}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 p = vWP, q = vQ;
        vec3 n = normalize(vWN);
        #ifdef DOUBLE_SIDED
          n *= gl_FrontFacing ? 1. : -1.;
        #endif
        vec3 v = normalize(cameraPosition - p);
        gPx = max(length(dFdx(p)), length(dFdy(p)));
        Surf s = Surf(diffuseColor.rgb, roughness, metalness, vec3(0.), 0., vec3(0.), vec2(0.), 1., 0., 0., 0., 0.);
        vec2 g = vec2(0.);
        ${surface}
        snowLayer(s, p, q, n);
        vec3 nB = bumpWorld(n, p, q, g, s);
        diffuseColor.rgb = clamp(s.albedo, 0., 1.5);`,
      )
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(s.rough, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(s.metal, 0., 1.);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(nB, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += s.emissive;')
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        float occ = clamp(s.ao * planAO(p, n), 0., 1.);
        reflectedLight.indirectDiffuse *= occ;
        reflectedLight.indirectSpecular *= mix(occ, 1., .25);
        float hall = inHall(p);
        if (hall > .5) {
          reflectedLight.directDiffuse *= .06; reflectedLight.directSpecular *= .06; reflectedLight.indirectDiffuse *= .35; reflectedLight.indirectSpecular *= .3 + .5*uHouse.a;
          reflectedLight.directDiffuse += material.diffuseContribution * houseLight(p, nB);
        }
        reflectedLight.directDiffuse += material.diffuseContribution * (lanternLight(p, nB) + glowLight(p, nB));
        // light bleeding through snow, paper and leaves
        float back = clamp(dot(-nB, uSunDir)*.6 + .4, 0., 1.) * (1. - hall);
        reflectedLight.directDiffuse += material.diffuseContribution * uSunColor * s.sss * back * mix(vec3(1.), vec3(.42,.62,1.), s.snow) * .10 * occ;
        if (s.sparkle > .01) {
          float gl = glints(q, nB, v, uSunDir, gPx);
          reflectedLight.directSpecular += gl * s.sparkle * (uSunColor*mix(.55, 1.8, uNight) + lanternLight(p, nB)*2.) * occ; // under the moon one sees them best
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        if (uHoverAmt > .001) {
          float hv = smoothstep(uHover.w, uHover.w*.72, distance(p, uHover.xyz)) * uHoverAmt;
          if (hv > 0.) {
            float rim = pow(1. - clamp(dot(nB, v), 0., 1.), 2.2);
            float band = pow(.5 + .5*sin(dot(p, vec3(2.1,3.4,1.3))*2.6 - uTime*2.2), 6.);
            outgoingLight += vec3(1.,.82,.50) * hv * (rim*.34 + band*.10) * (.45 + .55*(1.-uNight*.5));
          }
        }
        ${final}
        outgoingLight = clamp(waterHaze(outgoingLight, p), 0., 64.); // one absurd pixel would spread, through the smaller copies of the river's mirror, into a patch
        #include <opaque_fragment>`,
      );
    mat.userData.shader = sh;
  };
  if (depth) mat.depthMaterial = makeDepthMaterial(u, { name, vertexPars, vertexWorld, uniforms, side: mat.side });
  return mat;
}

/** A shadow-pass material that moves vertices exactly like its visible twin. */
export function makeDepthMaterial(u, { name, vertexPars = '', vertexWorld = '', uniforms = {} }) {
  const mat = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  mat.name = `${name}:depth`;
  mat.customProgramCacheKey = () => `dome-depth:${name}:${vertexWorld.length}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n#define GLOBE_DEPTH\n${VERT_PARS}\n${vertexPars}`)
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vec4 wPos4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wPos4 = instanceMatrix * wPos4;
        #endif
        wPos4 = modelMatrix * wPos4;
        vec3 wp = wPos4.xyz; vec3 wn = vec3(0.,1.,0.);
        vQ = position;
        ${vertexWorld}
        vWP = wp; vWN = wn;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.);
        gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  return mat;
}

// ---------------------------------------------------------------------------------------------
// The kit material: a palette of procedural substances selected per vertex.
// ---------------------------------------------------------------------------------------------

/** Substance table. [id, default roughness, default metalness, default snowable] */
export const KINDS = {
  paint: [0, 0.75, 0, 1], //  matte painted clay, the neutral choice
  wood: [1, 0.78, 0, 1], //   bare timber with grain along g.x
  lacquer: [2, 0.42, 0, 1], //painted boards and enamel, brushed and slightly weathered
  stone: [3, 0.92, 0, 1], //  granite with speckle and moss
  straw: [4, 0.88, 0, 0.6], //straw and rope, fibres along g.x
  paper: [5, 0.9, 0, 0], //   paper and card, lets light through
  tile: [6, 0.5, 0.12, 1], // roof slate and shingle; vary `phase` per piece
  leaf: [7, 0.8, 0, 1], //    needles and leaves, lets light through
  bark: [8, 0.95, 0, 0.7],
  metal: [9, 0.34, 1, 0.8], //steel, iron, brass, silver by colour
  snow: [10, 0.86, 0, 1], //  packed snow; `aux` > 0 sinks away as uSnowCover drops
  wool: [11, 0.95, 0, 0.35], // tight curls: sheepskin, a steer's forehead
  fur: [12, 0.85, 0, 0.3], // short coat, strokes along g.x
  cloth: [13, 0.9, 0, 0.5], //woven: wool, denim, flags
  tent: [14, 0.8, 0, 0.35], //canvas lit from inside by uLamp; `aux` 0 bright .. 1 stays dark
  window: [15, 0.7, 0, 0], // one lit pane or a lit room, by uLamp
  rock: [16, 0.95, 0, 1], //  bare mountain rock
  earth: [17, 0.97, 0, 1],
  hay: [18, 0.97, 0, 1], //   bales: stalks along g.x, cut ends across it
  plaster: [19, 0.92, 0, 0.8], //membrane roofs, stucco
  reed: [20, 0.42, 0, 0.6], //culms and willow rods, g.x along the stem
  goldleaf: [21, 0.28, 1, 0.5],
  skin: [22, 0.6, 0, 0.2], // smooth: noses, hooves, horns, ceramic, plastic
  flame: [23, 1, 0, 0], //    unlit, always glowing
  blossom: [24, 0.7, 0, 0.2], //petals
  ice: [25, 0.12, 0, 0.5],
  concrete: [26, 0.9, 0, 1], //precast panels: flutes along g.x (0.05 apart), rain streaks, panel joints every 0.9; `aux` 1 = smooth, without flutes
  tower: [27, 0.12, 0, 0.6], // curtain wall: panes 0.05 wide (g.x) and 0.075 high (g.y), windows lit one by one by uLamp; `aux` 0 many lit .. 1 none; colour = the glass
  neon: [28, 0.5, 0, 0], //   tubes, bulbs and sign faces: milky by day, burning in its own colour by uLamp; `aux` 0 steady .. 1 flickers
  leather: [29, 0.55, 0, 0.3], //pebbled hide, worn smooth where it bulges
  facade: [31, 0.82, 0, 0.3], //  a wall of stone with windows in it, one to a cell of 0.05 x 0.075 like those of `tower`; `metal` 0 punched, .3 wide panes in a thin grid of stone, 1 in long rows; `aux` 0 many lit .. 1 none; colour = the stone
  flood: [30, 0.55, 0, 0.5], // smooth panels with lamps at their feet: themselves by day, by uLamp lit in their own colour; `aux` 0 bright .. 1 dark, best as a function
};

const KIT_VERT_PARS = /* glsl */ `
in vec4 aColor; in vec2 aUv; in vec2 aInk; in vec4 aMat; in vec4 aMove;
out vec4 vCol; out vec2 vG; out vec2 vI; out vec3 vRMS; out float vSeed; out float vAux;
flat out int vKind;
`;
const KIT_VERT_WORLD = /* glsl */ `
int kindRaw = int(aMat.x * 255. + .5);
vKind = kindRaw;
vCol = vec4(pow(aColor.rgb, vec3(2.2)), aColor.a);
vG = aUv; vI = aInk; vRMS = aMat.yzw; vAux = aMove.w;
vSeed = aMove.y;
#ifdef USE_INSTANCING
  vSeed = fract(vSeed + hash13(instanceMatrix[3].xyz * 7.31));
#endif
wp += swayOffset(wp, vec4(aMove.x, vSeed, aMove.z, 0.));
if ((kindRaw & 63) == 10 && aMove.w > 0.) wp.y -= (1. - uSnowCover) * aMove.w * .25; // settled snow sinks away
`;

const KIT_FRAG_PARS = /* glsl */ `
in vec4 vCol; in vec2 vG; in vec2 vI; in vec3 vRMS; in float vSeed; in float vAux;
flat in int vKind;

float planTop(vec2 xz){ return textureLod(uTopMap, planUv(xz), 0.).r; }
/** Heaped snow is a body of its own, and where its slope runs out on the land the two meet at an angle: the light would draw a pale disc with a hard edge
 *  round every lamp post and footing. So the last of the slope is lit as the land beyond it is. Where that is, the plan from above knows: ahead counts the
 *  first of three looks downhill that nothing hangs over, and one look to either side keeps a ridge a ridge. Turns n; returns 1 at the foot .. 0 up the slope. */
float snowFoot(vec3 p, inout vec3 n){
  float l = length(n.xz), s = l/max(n.y, .05), S = min(s, 1.5), lim = p.y + .05; if (s < .02) return 0.;
  vec2 d = n.xz/l, e = vec2(-d.y, d.x)*.783;
  float here = planTop(p.xz), a = planTop(p.xz + d*.06), b = planTop(p.xz + d*.16), c = planTop(p.xz + d*.30), h = min(here, lim), ahead = c, own = 0.;
  if (a < lim) { ahead = a; if (b < lim) own = max(0., (a - b)/.10); } else if (b < lim) { ahead = b; if (c < lim) own = max(0., (b - c)/.14); } else if (c > lim) return 0.;
  float left = planTop(p.xz + (d*.622 + e)*.06), right = planTop(p.xz + (d*.622 - e)*.06), drop = (h - ahead)/.06;
  if (left < lim) drop = max(drop, (h - left)/.0373);
  if (right < lim) drop = max(drop, (h - right)/.0373);
  float t = (1. - smoothstep(.30, 1., drop/S)) * (1. - smoothstep(.45, .80, own/max(S, .25))) * smoothstep(-.10, -.04, here - p.y);
  n = normalize(vec3(d*mix(s, min(own, s), t), 1.).xzy); return t;
}

/** Who is still at work. Lights burn in runs along a floor, one floor has many and the next has none. id: the pane, sd: the house, dark: 0 many lit .. 1 none.
 *  x: how bright this pane is; y: how bright the floor is, for whoever stands too far away to tell the panes apart. */
vec2 lateShift(vec2 id, float sd, float dark){
  float fl = hash12(vec2(id.y, sd*37.)), p = (1. - dark)*mix(.10, .92, fl*fl), one = hash12(id + sd*61.);
  float run = hash12(vec2(floor((id.x + floor(fl*7.))/5.), id.y*1.7) + sd*83.);
  float on = max(step(1. - p, run)*step(.14, one), step(1. - .06*(1. - dark), one));
  return vec2(on*(.55 + .5*hash12(id + 7.3)), (p*.86 + .05*(1. - dark))*.72);
}
vec3 lampOf(float floorNo, float sd){ return mix(vec3(1.,.63,.28), vec3(.86,.93,1.), step(.88, hash12(vec2(floorNo, floorNo) + sd*13.))); }

float gFine = 1.; // how many times finer than usual the grain is here (gs)
void kitSurface(inout Surf s, int kind, vec2 g, vec3 q, vec3 n, vec3 v, float sd){
  float glow = clamp(vCol.a, 0., 1.);
  switch (kind) {
  case 1: { // wood
    float warp = vnoise(vec3(g.x*1.7, g.y*9., sd*31.));
    float r = fract(g.y*50. + warp*4.6 + vnoise(vec3(g.x*.8, g.y*3., sd*17.))*8.);
    float late = smoothstep(.30,.88,r) * (1.-smoothstep(.90,1.,r));
    vec4 fd = vnoised(vec3(g.x*24., g.y*620., sd*5.)); float fib = fd.x;
    float tone = vnoise(vec3(g.x*.6, g.y*1.4 + sd*9., 2.));
    float a = lodf(.020/gFine), b = lodf(.0036/gFine), rim = lodf(.0030/gFine); // a finer grain is lost sooner, and its relief is shallower, not steeper. The edge of a ring is far thinner than the ring: once it falls between pixels it would break up into dots
    s.albedo *= (.82 + .36*tone) * mix(1.,1.-.36*late,a) * mix(1.,.82+.34*fib,b) * (.93+.14*sd);
    s.height = -.0011*late*a*rim/gFine; s.dg += .0004*b/gFine*fd.yz*vec2(24.,620.);
    s.rough += .12*(fib-.5)*b;
  } break;
  case 2: { // paint over timber
    float tone = fbm2(q*2.3 + sd*7.);
    vec4 bd = vnoised(vec3(g.x*8., g.y*240., sd*3.)); float br = bd.x;
    float cr = smoothstep(.79,.87, vnoise(vec3(g.x*3.2, g.y*80., sd*11.)));
    float b = lodf(.006);
    s.albedo *= (.86 + .26*tone) * mix(1.,.92+.16*br,b);
    s.albedo = mix(s.albedo, s.albedo*vec3(.40,.34,.36), cr*.55*b);
    s.height = -.0013*cr*b; s.dg += .0004*b*bd.yz*vec2(8.,240.);
    s.rough += .16*(tone-.5) + .25*cr*b;
  } break;
  case 3: { // granite
    float big = fbm2(q*3.3 + sd*5.);
    vec3 qt = ODD*q; vec4 gd = vnoised(qt*88.), fd = vnoised(qt*290.); float gr = gd.x, fi = fd.x;
    float a = lodf(.013), b = lodf(.004);
    s.albedo *= (.74 + .46*big) * mix(1., .74+.46*gr, .7*a);
    s.albedo *= mix(1., 1. - .30*smoothstep(.74,.86,fi), .8*b);
    float moss = smoothstep(.56,.74, vnoise(q*4.6+sd*9.)) * clamp(.75 - abs(n.y-.25)*.7, 0., 1.);
    s.albedo = mix(s.albedo, vec3(.085,.115,.036)*(.6+.8*gr), moss*.55);
    s.height = .004*big; s.dq += (gd.yzw*(.0028*88.*a) + fd.yzw*(.0008*290.*b))*ODD;
  } break;
  case 4: { // straw
    vec4 d1 = vnoised(vec3(g.x*20., g.y*380., sd*7.)), d2 = vnoised(vec3(g.x*55.+3., g.y*900., sd*3.)); float f1 = d1.x, f2 = d2.x;
    float a = lodf(.0055), b = lodf(.0024);
    float t = vnoise(vec3(g.x*3., g.y*24., sd*13.));
    s.albedo *= (.80+.36*t) * mix(1., .60+.70*f1, .85*a) * mix(1., .82+.34*f2, b);
    s.dg += .0020*a*d1.yz*vec2(20.,380.) + .0006*b*d2.yz*vec2(55.,900.);
    s.sss = .25;
  } break;
  case 5: { // paper
    float f = vnoise(vec3(q.x*60.+q.z*31., q.y*210., 3.)) * vnoise(vec3(q.x*240., q.y*52.+q.z*77., 9.));
    s.albedo *= mix(1., .93+.14*f*2., lodf(.006));
    s.height = .0004*f*lodf(.006);
    s.sss = .9;
  } break;
  case 6: { // slate
    float t = vnoise(q*9.+sd*41.);
    s.albedo *= (.70 + .52*sd) * (.86+.28*t);
    s.height = .0012*vnoise(q*70.)*lodf(.016);
    s.rough += .22*(t-.5);
  } break;
  case 7: { // needles, leaves
    float t = vnoise(q*5.+sd*20.), f = vnoise(q*70.);
    s.albedo *= (.66+.55*t) * mix(1.,.70+.6*f,lodf(.016));
    s.height = .003*f*lodf(.016);
    s.sss = .5;
  } break;
  case 8: { // bark
    float w = vnoise(vec3(g.x*2.2, g.y*16., sd*19.));
    float f = abs(vnoise(vec3(g.x*3.4, g.y*34.+w*3., sd*7.))*2.-1.);
    vec4 fd = vnoised(vec3(g.x*30., g.y*210., sd)); float fi = fd.x;
    float a = lodf(.03), b = lodf(.006);
    s.albedo *= (.72+.5*w) * mix(1., .42+.85*smoothstep(0.,.5,f), a) * mix(1.,.8+.4*fi,b);
    s.height = .008*smoothstep(0.,.45,f)*a; s.dg += .0010*b*fd.yz*vec2(30.,210.);
  } break;
  case 9: { // metal
    float t = vnoise(q*7.+sd*3.), b = vnoise(vec3(g.x*14., g.y*420., sd));
    float pat = smoothstep(.55,.85, vnoise(q*11.+4.));
    s.albedo *= .86+.24*t;
    s.albedo = mix(s.albedo, s.albedo*vec3(.42,.40,.36), pat*.55);
    s.rough += .16*(t-.4) + .10*(b-.5)*lodf(.004) + pat*.25;
    s.height = .0002*b*lodf(.004);
  } break;
  case 10: { s.snow = 1.; } break;
  case 11: { // wool: little spiral curls
    vec3 qq = q*30. + sd*13.; vec3 ip = floor(qq), fp = fract(qq);
    float d1 = 9.; vec3 rv = vec3(0.); float id = 0.;
    for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec3 gg = vec3(x,y,z), h = hash33(ip+gg), r = gg + h - fp; float d = dot(r,r);
      if (d<d1) { d1=d; rv=r; id=h.y; }
    }
    float dist = sqrt(d1);
    vec3 t1 = normalize(cross(n, vec3(.31,.9,.27))), t2 = cross(n,t1);
    float ang = atan(dot(rv,t2), dot(rv,t1));
    float a = lodf(.030), b = lodf(.007);
    float spiral = .5 + .5*sin(dist*17. - ang + id*6.28);
    float puff = 1.-smoothstep(.1,.85,dist);
    s.albedo *= mix(1., .70+.36*puff, a) * mix(1., .86+.20*spiral, b) * (.90+.18*id);
    { // exact slope of puff and spiral
      float t = clamp((dist-.1)/.75, 0., 1.), dp = -6.*t*(1.-t)/.75, cs = .5*cos(dist*17. - ang + id*6.28);
      vec3 er = -rv/max(dist, .05), ea = -(t2*dot(rv,t1) - t1*dot(rv,t2))/max(dot(rv.xyz,rv.xyz), .02);
      s.dq += 30.*(er*(.013*a*dp + .0032*b*cs*17.) - ea*.0032*b*cs);
    }
    s.sss = .5;
  } break;
  case 12: { // fur
    vec4 fd = vnoised(vec3(g.x*34., g.y*420., sd*5.)); float f = fd.x, t = vnoise(q*8.);
    s.albedo *= (.86+.26*t)*mix(1.,.76+.46*f,lodf(.005));
    s.dg += .0010*lodf(.005)*fd.yz*vec2(34.,420.);
    s.sss = .2;
  } break;
  case 13: { // cloth
    float w = sin(g.x*880.)*sin(g.y*880.);
    float t = vnoise(q*6.+sd*3.);
    s.albedo *= (.88+.22*t)*mix(1.,.92+.10*w,lodf(.0033));
    s.height = .0002*w*lodf(.0033);
    s.sss = .3;
  } break;
  case 14: { // canvas with a light inside
    float w = sin(g.x*640.)*sin(g.y*640.), t = vnoise(q*3.2 + sd*5.);
    s.albedo *= (.86 + .22*t)*mix(1., .94 + .08*w, lodf(.0046)); s.height = .0002*w*lodf(.0046); s.sss = .8;
    float fl = .92 + .08*unrest(uTime*1.9, sd), facing = .55 + .6*pow(clamp(dot(n,v),0.,1.), 1.3);
    s.emissive += s.albedo * vec3(1.,.66,.33) * uLamp * fl * facing * (1. - vAux) * 1.15;
  } break;
  case 15: { // windows
    float f = vnoise(q*90.);
    s.albedo *= .95+.08*f*lodf(.012);
    s.sss = .7;
    float fl = .94+.06*unrest(uTime*1.7, sd);
    s.emissive += s.albedo * vec3(1.,.66,.30) * uLamp * fl * (.75+.45*vnoise(q*4.+sd*7.)) * 1.55;
  } break;
  case 16: { // rock
    float big = fbm(q*3.2+sd*9.), f = vnoise(q*52.);
    s.albedo *= (.62+.75*big)*mix(1.,.74+.5*f,lodf(.02));
    s.height = .012*big + .003*f*lodf(.02);
  } break;
  case 17: { // earth, gravel
    float big = fbm(q*2.6), f = vnoise(q*60.);
    s.albedo *= (.74+.5*big)*mix(1.,.72+.55*f,lodf(.018));
    s.height = .004*big + .003*f*lodf(.018);
  } break;
  case 18: { // hay, stalks run along g.x, cut ends step across it
    vec4 fd = vnoised(vec3(g.x*16., g.y*300., sd)); float f = fd.x, la = fract(g.x*9. + .25*vnoise(vec3(g.y*20.,1.,sd)));
    float a = lodf(.006);
    s.albedo *= (.70+.45*vnoise(vec3(g*3.,sd)))*mix(1.,.62+.68*f,a)*mix(1.,.78+.26*smoothstep(0.,.3,la),lodf(.05));
    s.height = .008*la*smoothstep(1.,.86,la)*lodf(.05); s.dg += .0026*a*fd.yz*vec2(16.,300.);
  } break;
  case 19: { // plaster
    float t = fbm2(q*4.+sd*3.), f = vnoise(q*140.);
    s.albedo *= (.90+.16*t)*mix(1.,.95+.08*f,lodf(.007));
    s.height = .0007*f*lodf(.007) + .002*t;
  } break;
  case 20: { // reed
    float f = vnoise(vec3(g.x*4., g.y*260., sd*9.)), t = vnoise(vec3(g.x*1.5, g.y*6., sd*5.));
    s.albedo *= (.84+.32*t)*mix(1.,.90+.18*f,lodf(.006));
    s.sss = .25;
    s.height = .0003*f*lodf(.006);
  } break;
  case 21: { // gold leaf
    vec2 c = floor(g*16.); float t = hash12(c+sd*7.);
    float cr = vnoise(q*60.)*lodf(.016);
    s.albedo *= .84+.24*t; s.rough += .14*t + .10*cr; s.height = .0009*cr;
  } break;
  case 22: { float t = vnoise(q*14.); s.albedo *= .94+.12*t; s.sss = .25; } break;
  case 23: { s.emissive += s.albedo * (3.2 + .6*unrest(uTime*3.3, sd) + .4*unrest(uTime*8.1, fract(sd+.37))); s.albedo *= .1; } break;
  case 24: { float t = vnoise(q*40.+sd*9.); s.albedo *= .85+.3*t; s.sss = .8; } break;
  case 25: { // ice
    float c = 1.-smoothstep(0.,.06, abs(vnoise(q*7.)-.5)); float f = fbm2(q*22.);
    s.albedo = mix(s.albedo, vec3(.80,.90,.97), .35*c*lodf(.02) + .2*f); s.sss = .6; s.rough += .25*f;
  } break;
  case 26: { // precast concrete
    float big = fbm2(q*2.2 + sd*5.), a = lodf(.05), b = lodf(.007), f = vnoise(q*150.);
    float streak = vnoise(vec3(g.y*13., g.x*1.1, sd*7.)), r = fract(g.y*20.), rib = (smoothstep(0.,.16,r) - smoothstep(.58,.74,r))*(1. - vAux);
    vec2 j = abs(fract(g/.9 + sd) - .5)*.9; float joint = smoothstep(.0045 + gPx, .0015, .45 - max(j.x, j.y))*lodf(.05);
    s.albedo *= (.80 + .30*big)*(.88 + .20*streak)*mix(1., .95 + .10*f, b)*mix(1. - .13*(1. - vAux), .74 + .34*rib, a)*(1. - .35*joint);
    s.height = .010*rib*a + .0006*f*b - .003*joint;
  } break;
  case 27: { // a tower of glass: every pane its own, some of them with somebody still at work
    sd = floor(sd*255. + .5)/255.; // between its corners a seed comes back a hair different, and that is enough to make other windows of it
    vec2 c = vec2(g.x/.05, g.y/.075), id = floor(c), f = fract(c); float a = lodf(.05), b = lodf(.018), h = hash12(id + sd*61.);
    float frame = 1. - smoothstep(.0,.10,f.x)*smoothstep(1.,.90,f.x)*smoothstep(.0,.20,f.y);
    float pane = mix(.93, 1. - frame, a), wave = vnoise(vec3(id*.21, sd*9.));
    s.albedo *= mix(1., .72 + .40*h, a)*(.86 + .28*wave); s.albedo = mix(s.albedo, vec3(.30,.31,.33), frame*a*.75);
    s.rough = mix(.10 + .10*wave, .55, frame*a); s.metal = .55*(1. - frame*a); s.height = -.0015*(1. - frame)*b;
    vec2 late = lateShift(id, sd, vAux);
    s.emissive += lampOf(id.y, sd)*uLamp*mix(late.y, late.x, a)*pane*.62;
  } break;
  case 28: { // neon and bulbs
    float lit = uLamp*(1. - vAux*.8*smoothstep(.2,.7, unrest(uTime*9., sd))), core = .55 + .75*pow(clamp(dot(n,v),0.,1.), 1.6);
    vec3 own = s.albedo; s.albedo = mix(own*.55 + .16, own*.3, lit); s.rough = .35; s.sss = .4;
    s.emissive += (own*3.4*core + vec3(.55)*dot(own, vec3(.3,.5,.2))*smoothstep(.75, 1.2, core))*lit;
  } break;
  case 29: { // leather
    float t = vnoise(q*7. + sd*5.), a = lodf(.005); vec3 w = worley(q*380.);
    s.albedo *= (.84 + .30*t)*mix(1., .90 + .13*smoothstep(0.,.5,w.y - w.x), a); s.height = .00035*smoothstep(0.,.45,w.y - w.x)*a; s.rough += .16*(t - .5) + .06*(1. - a); s.sss = .1;
  } break;
  case 30: { // floodlit panels
    float t = vnoise(q*5.+sd*3.);
    s.albedo *= .93+.10*t; s.height = .0005*vnoise(q*60.)*lodf(.016);
    s.emissive += s.albedo*uLamp*(1. - vAux)*(1. - vAux)*2.1;
  } break;
  case 31: { // stone with windows in it: the same draw of lots as in a tower of glass
    sd = floor(sd*255. + .5)/255.;
    vec2 c = vec2(g.x/.05, g.y/.075), id = floor(c), f = fract(c); float a = lodf(.05), b = lodf(.018), row = step(.5, vRMS.y), wide = step(.2, vRMS.y)*(1. - row);
    float h = hash12(id + sd*61.), edge = mix(.16, .06, wide), sill = mix(.24, .15, wide);
    float across = mix(smoothstep(edge, edge + .07, f.x)*smoothstep(1. - edge, .93 - edge, f.x), smoothstep(.0,.07,f.x)*smoothstep(1.,.93,f.x), row), up = smoothstep(sill, sill + .07, f.y)*smoothstep(1.06 - sill, .99 - sill, f.y);
    float win = mix(mix(mix(.30, .42, row), .58, wide), across*up, a), grain = vnoise(q*90.);
    vec3 wall = s.albedo*(.84 + .24*fbm2(q*2.6 + sd*5.))*mix(1., .93 + .14*grain, lodf(.012)), glass = mix(mix(vec3(.055,.075,.10), s.albedo*.35, .4), vec3(.17,.24,.30), wide)*(.75 + .5*h);
    s.albedo = mix(wall, glass, win); s.rough = mix(s.rough, .14, win*a); s.metal = .5*win; s.height = -.004*win*b + .0005*grain*lodf(.012);
    vec2 late = lateShift(id, sd, vAux);
    s.emissive += lampOf(id.y, sd)*uLamp*mix(late.y, late.x, a)*win*.95;
  } break;
  default: { float t = vnoise(q*5.+sd*3.); s.albedo *= .93+.14*t; s.height = .0008*vnoise(q*60.)*lodf(.016); }
  }
  if (glow > .004 && kind != 10) s.emissive += s.albedo * glow * 5.;
}
`;
const KIT_SURFACE = /* glsl */ `
vec3 gTint = vec3(1.);
int kind = vKind & 63;
bool inked = (vKind & 64) != 0, carved = (vKind & 128) != 0;
s.albedo = clamp(vCol.rgb, 0., 1.); s.rough = vRMS.x; s.metal = vRMS.y; s.snowable = vRMS.z;
// where two grain directions meet, a triangle would squeeze the whole pattern into itself: use plain space there
float gp = max(length(dFdx(vG)), length(dFdy(vG))) / max(gPx, 1e-6);
g = gp > 4. ? vec2(q.z, q.x+q.y) : vG; gFine = gp > 4. ? 1. : max(gp, 1.);
kitSurface(s, kind, g, q, n, v, vSeed);
if (kind == 10) { float dip = vCol.a; if (dip <= 0.) dip = .10*snowFoot(p, n); gTint = snowDepth(dip, 0.); } // a drift that knows its field brings the slope of the land in its normals and the blue in the alpha (ashore, creatures/lib/carve.js), any other asks the plan from above
if (inked) {
  vec4 ink = texture(uInk, vI);
  // the atlas is premultiplied
  if (carved) {
    s.height -= ink.a * .0045;
    s.albedo = s.albedo * (1. - .85*ink.a) + .85*ink.rgb;
    s.rough = mix(s.rough, .8, ink.a);
  } else {
    s.albedo = s.albedo * (1. - ink.a) + ink.rgb;
    s.emissive *= (1. - ink.a) + ink.rgb*.5 + .04*ink.a;
    s.rough = mix(s.rough, .72, ink.a*.7);
  }
}
`;

/** The kit's surface with only some of its substances. A program is compiled in full before its first pixel, whatever it goes on to draw, so a material derived
 *  from the kit names the kinds it really has. Anything else in it would look like plain paint. */
export const only = (glsl, kinds) => {
  const keep = new Set(kinds.map((n) => KINDS[n][0]));
  return glsl.replace(/^  case (\d+): \{[\s\S]*?(?=^  (?:case\b|default\b|\}\s*$))/gm, (whole, n) => (keep.has(Number(n)) ? whole : ''));
};

/** three makes one program for what stands still, one for what moves (skinned) and one for what is there many times over (instanced). The last two have these. */
export const MOVING = [
    'paint',
    'wood',
    'lacquer',
    'straw',
    'paper',
    'leaf',
    'metal',
    'snow',
    'wool',
    'fur',
    'cloth',
    'tent',
    'window',
    'plaster',
    'goldleaf',
    'skin',
    'flame',
    'neon',
    'leather',
  ],
  MANY = ['paint', 'wood', 'straw', 'paper', 'metal', 'snow', 'fur', 'cloth', 'tent', 'window', 'goldleaf', 'skin', 'flame', 'ice', 'neon'];
const three = { still: KIT_FRAG_PARS, moving: only(KIT_FRAG_PARS, MOVING), many: only(KIT_FRAG_PARS, MANY) };

/** The material shared by everything built with Kit. One instance per `side`. kinds: the substances it needs, or a function that says so for a program: (sh) => sh.batching ? [...] : [...] */
export function kitMaterial(u, params = {}, kinds = null) {
  return makeMaterial(u, {
    name: `kit${params.side || 0}${params.transparent ? 't' : ''}`,
    params,
    vertexPars: KIT_VERT_PARS,
    vertexWorld: KIT_VERT_WORLD,
    fragPars:
      typeof kinds === 'function'
        ? (sh) => only(KIT_FRAG_PARS, kinds(sh))
        : kinds
          ? only(KIT_FRAG_PARS, kinds)
          : (sh) => (sh.skinning ? three.moving : sh.instancing ? three.many : three.still),
    surface: KIT_SURFACE,
    final: 'outgoingLight *= gTint;',
  });
}
