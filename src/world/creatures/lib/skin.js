import { Vector3, Vector4 } from 'three';
import { LAYER } from '../../../core/layers.js';
import { makeRig } from '../../../core/rig.js';

// What the animals and the two bears are made of: one material for hair, eyes, horn, leather and cloth. Light, snow, haze and shadows are the shared ones.
//
// The vertex data comes from Kit; its kinds mean this here:
//   fur 12     aUv: which way the hair lies, packed, in the pose at rest; rough: length of the hair; aux: black tips
//   wool 11    a lock of hair, g.x along, g.y across in units; aux: 0 root .. 1 tip, where it parts into single hairs; wind: how far it swings
//   ice 25     an eye, g: 1 at the edge of the ball seen from the front; phase .1 round and nearly all iris, .3 a level bar (horse, steer), .5 a small iris in white
//   straw 4    g.x along the blades, g.y across them; aux: rows of stitches          leaf 7   g.x 0..1 along, g.y -1..1 across
//   skin 22    horn, claws, noses (phase above .7), pads                             metal 9  cast iron
//   tent 14    water in small amounts, drops                                            reed 20, wood 1, cloth 13, paint 0: as their names say
//   earth 17, hay 18   side and fins of a trout: whoever lists them brings their GLSL along in fragPars
/** x: snow lying on it, y: how wet, z: life of the colours (0 faded), w: eyes that give light back. */
export class Looks {
  constructor() {
    this.a = new Vector4(0, 0, 1, 0);
    this.fling = new Vector3();
  }
}

const VERT_PARS = /* glsl */ `
in vec4 aColor; in vec2 aUv; in vec2 aInk; in vec4 aMat; in vec4 aMove;
out vec4 vCol; out vec2 vG; out vec2 vI; out vec3 vRMS; out vec4 vMv; out vec3 vT; out vec3 vD; out vec3 vRN; flat out int vKind;
uniform vec4 uLook; uniform vec3 uFling;
vec3 unfold(vec2 e){ vec3 d = vec3(e, 1. - abs(e.x) - abs(e.y)); if (d.z < 0.) d.xy = (1. - abs(d.yx)) * vec2(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1.);
  return normalize(d + 1e-6); }
`;
const VERT_WORLD = /* glsl */ `
vKind = int(aMat.x * 255. + .5); vCol = vec4(pow(aColor.rgb, vec3(2.2)), aColor.a); vG = aUv; vI = aInk; vRMS = aMat.yzw; vMv = aMove; vT = vec3(0.);
vD = vec3(0.); vRN = normal;
#ifndef GLOBE_DEPTH
if (vKind == 12) { vD = unfold(aUv); vT = mat3(modelMatrix) *
#ifdef USE_SKINNING
  (mat3(skinMatrix) * vD);
#else
  vD;
#endif
}
#endif
if (aMove.x > 0. && vKind != 12) { // what hangs, swings
  vec3 w = windAt(wp); float ph = aMove.y*6.28 + dot(position, vec3(9., 7., 11.));
  wp += (uFling + w*(.030 + .022*sin(uTime*1.7 + ph)) + vec3(sin(uTime*.9 + ph), 0., cos(uTime*1.1 + ph))*.0012) * aMove.x;
}
`;
const FRAG_PARS = /* glsl */ `
in vec4 vCol; in vec2 vG; in vec2 vI; in vec3 vRMS; in vec4 vMv; in vec3 vT; in vec3 vD; in vec3 vRN; flat in int vKind;
uniform vec4 uLook; uniform vec3 uFling;
vec3 gT = vec3(0.); float gGloss = 0., gWet = 0.;

/** Single hairs on a curved skin: noise drawn out along the hair, in small patches so that the direction may turn. x: 0..1, yz: slope along and across. */
vec3 hairs(vec3 q, vec3 D, vec3 X, float cell, vec2 f, float sd){
  vec3 s = q/cell, i = floor(s + dot(s, vec3(1./3.))), a = s - i + dot(i, vec3(1./6.)), k = step(a.yzx, a.xyz), l = 1. - k, b = min(k, l.zxy),
    c = max(k, l.zxy);
  vec3 o[4], x[4]; o[0] = vec3(0.); o[1] = b; o[2] = c; o[3] = vec3(1.); x[0] = a; x[1] = a - b + 1./6.; x[2] = a - c + 1./3.; x[3] = a - .5;
  vec3 r = vec3(0.); float W = 1e-5;
  for (int j = 0; j < 4; j++) {
    float w = max(.6 - dot(x[j], x[j]), 0.); if (w <= 0.) continue; w *= w; w *= w; vec3 h = hash33(i + o[j] + sd);
    float t = (h.x - .5)*.9, cs = cos(t), sn = sin(t); vec2 uv = vec2(dot(x[j], D), dot(x[j], X))*cell; uv = vec2(cs*uv.x + sn*uv.y, cs*uv.y - sn*uv.x);
    vec4 n = vnoised(vec3(uv*f + h.yz*37., h.x*19.)); vec2 g = n.yz*f; r += w*vec3(n.x, cs*g.x - sn*g.y, sn*g.x + cs*g.y); W += w;
  }
  return r/W;
}
void fur(inout Surf s, vec3 q, vec3 n){
  vec3 D = normalize(vD + 1e-6), N = normalize(vRN), X = normalize(cross(N, D)); float len = vRMS.x;
  float a = lodf(mix(.0013, .0024, len)), b = lodf(.0070); vec3 fine = vec3(.5, 0., 0.), big = fine;
  if (a > .01) fine = hairs(q, D, X, mix(.015, .026, len), mix(vec2(170., 1700.), vec2(60., 760.), len), 3.);
  if (b > .01) big = hairs(q, D, X, .062, mix(vec2(30., 210.), vec2(17., 125.), len), 9.);
  float hair = (fine.x - .5)*a + (big.x - .5)*b*.9;
  s.albedo *= (.88 + .24*vnoise(q*21.)) * (1. + hair*mix(.40, .95, len));
  float tip = smoothstep(.50, .74, .5 + (fine.x - .5)*.8*a + (big.x - .5)*1.1*b + .10*(1. - b)); s.albedo = mix(s.albedo, vec3(.018,.014,.013), tip*vMv.w*.86);
  s.dq += (D*fine.y + X*fine.z)*(.00008 + .00017*len)*a + (D*big.y + X*big.z)*(.0003 + .0014*len)*b;
  s.rough = mix(.62, .86, len); s.sss = .25; gT = normalize(vT + n*hair*.25); gGloss = mix(.9, .30, len);
}
void lock(inout Surf s, vec2 g, vec3 p, vec3 n){
  float sd = vMv.y, wob = (vnoise(vec3(g.x*44., sd*31., 2.)) - .5)*.0034; vec2 h = vec2(g.x, g.y + wob);
  float a = lodf(.0015), b = lodf(.0046), k = (h.y + (vnoise(vec3(g.x*70., sd*31., 5.)) - .5)*.0016)/.00082, id = floor(k),
    end = .46 + .54*hash12(vec2(id, floor(sd*255.))), u = vMv.w, c1 = lodf(.0009);
  if (c1 > .02 && (u > mix(1.1, end, c1) || abs(fract(k) - .5)*2. > 1.05 - .95*c1*smoothstep(.35, 1., u/end))) discard;
  vec4 f = vnoised(vec3(h.x*40., h.y*1350., sd*17.)), c = vnoised(vec3(h.x*18., h.y*400., sd*7.));
  s.albedo *= (.84 + .32*fract(sd*7.7)) * (1. + (f.x - .5)*.75*a + (c.x - .5)*.70*b);
  s.dg += .00016*a*f.yz*vec2(40., 1350.) + .0005*b*c.yz*vec2(18., 400.); s.rough = mix(.66, .30, uLook.y); s.sss = .3; gWet = uLook.y*.5;
  vec3 dx = dFdx(p), dy = dFdy(p); vec2 gx = dFdx(g), gy = dFdy(g); vec3 T = dx*gy.y - dy*gx.y;
  gT = normalize(T*sign(gx.x*gy.y - gx.y*gy.x + 1e-9) + n*(c.x - .5)*.4*length(T) + 1e-9); gGloss = .8;
}
void eyeOf(inout Surf s, vec2 e, vec3 n, vec3 v, float px){
  float kind = vMv.y, r = length(e), w = px*70., a = atan(e.y, e.x), rays = vnoise(vec2(a*7., r*2.5))*.6 + vnoise(vec2(a*21., r*4.))*.4, open, rim;
  vec3 white = vec3(.80,.74,.64);
  if (kind < .2) { open = r - .36; rim = .76; }                                                                                // round, nearly all iris
  else if (kind < .4) { vec2 b = abs(e) - vec2(.30, .035); open = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .085; rim = .84; white = vec3(.30,.24,.20); } // a level bar, as grazing animals have
  else { open = r - .20; rim = .43; float vein = smoothstep(.80, .92, vnoise(vec2(a*5. + r*3., r*2.)))*smoothstep(.55, .95, r);
    white = mix(vec3(.86,.80,.66)*(.92 + .1*vnoise(e*9.)), vec3(.62,.16,.09), vein*.42); } // a small iris in a great deal of white
  vec3 iris = vCol.rgb * mix(.45, 1.45, clamp(rays*.8 + .55*smoothstep(rim*.2, rim*.9, r) - .15, 0., 1.)) * (1. - .82*smoothstep(rim*.78, rim, r));
  vec3 c = mix(iris, white*(1. - .55*smoothstep(.80, 1.08, r)), smoothstep(rim - .03, rim + .03 + w, r));
  s.albedo = mix(vec3(.003,.003,.004), c, smoothstep(-w - .01, w + .03, open));
  s.rough = .05; s.snowable = 0.; s.sss = 0.; s.ao = mix(.5, 1., smoothstep(.9, .1, e.y));
  vec3 R = reflect(-v, n); float up = clamp(R.y*.5 + .5, 0., 1.);
  s.emissive += mix(uGroundColor*.25, uSkyColor, smoothstep(.42, .62, up)) * (.025 + .50*pow(1. - clamp(dot(n, v), 0., 1.), 3.)) * mix(1., .5, uNight);
  vec3 k = normalize(vec3(.30,.95,.05) + v*.8); s.emissive += smoothstep(.955 - w*.1, .984, dot(R, k)) * vec3(.95,.97,1.) * mix(1.15, .5, uNight);
  s.emissive += vCol.rgb * uLook.w * (1.2*smoothstep(-w, w + .04, open) + .4) * smoothstep(rim + .05, rim*.6, r); // at night they give the light back
}
void straw(inout Surf s, vec2 g){
  float sd = vMv.y, id = floor(g.y*165.), f0 = fract(g.y*165.), h = hash12(vec2(id, sd*91.)), a = lodf(.0050), b = lodf(.0017);
  vec4 d = vnoised(vec3(g.x*70., g.y*1500., sd*7.)); float edge = smoothstep(0., .16, f0)*smoothstep(1., .84, f0);
  s.albedo *= (.80 + .36*mix(.5, h, a))*(.86 + .26*vnoise(vec3(g.x*9., g.y*20., 3.)))*mix(1., .55 + .45*edge, a)*mix(1., .84 + .32*d.x, b);
  s.height = .0007*edge*a; s.dg += .00022*b*d.yz*vec2(70., 1500.); s.rough = .72; s.sss = .3;
  if (vMv.w > .01) {
    float u = g.x/.0085, t = abs(fract(u) - .5), dash = step(.32, fract(g.y*110. + .5*mod(floor(u), 2.))), m = smoothstep(.10, .04, t)*dash*lodf(.003);
    s.albedo = mix(s.albedo, vec3(.09,.05,.03), m*.8*vMv.w); s.height -= .0006*smoothstep(.22, .04, t)*lodf(.004)*vMv.w; }
}
void leafy(inout Surf s, vec2 e, vec3 q){
  float side = abs(e.y), y = e.x*7.5 - side*1.5, vein = abs(fract(y) - .5)*2., w1 = lodf(.0035), rib = smoothstep(.09, .03, side)*smoothstep(1., .8, e.x),
    m = smoothstep(.16, .04, vein)*(1. - smoothstep(.75, 1., side));
  float net = vnoise(vec3(e.x*60., e.y*26., 2.)), t = vnoise(vec3(e*3., vMv.y*9.));
  s.albedo *= .80 + .36*t + .22*(net - .5)*lodf(.002); s.albedo = mix(s.albedo, vec3(.42,.47,.16), max(rib, m*.55*w1)*.75);
  s.albedo = mix(s.albedo, vec3(.36,.22,.05), smoothstep(.80, 1.05, side + .28*(net - .5) + .3*max(0., e.x - .8))*.6);
  s.height = (-.0010*rib - .0006*m*w1 + .0003*net*lodf(.002)); s.rough = .44; s.sss = .8;
}
void horn(inout Surf s, vec2 g, vec3 q){
  float ph = vMv.y, t = vnoise(q*60. + ph*9.); s.albedo *= .86 + .28*t; s.sss = .2;
  if (ph > .7) { vec3 w = worley(q*520.); float a = lodf(.0026); s.albedo *= mix(1., .62 + .5*smoothstep(0., .5, w.x), a); s.height = -.00028*w.x*a;
    s.rough = .34; } // the leather of a nose: small wet bumps
}
void iron(inout Surf s, vec3 q){
  float t = fbm2(q*22. + 3.), g = vnoise(q*190.), rust = smoothstep(.56, .74, t + .20*(g - .5)); s.albedo *= .72 + .5*t;
  s.albedo = mix(s.albedo, vec3(.17,.062,.022), rust*.6); s.metal *= 1. - rust*.8; s.rough = mix(.46, .84, rust) + .1*(g - .5);
  s.dq += vnoised(q*190.).yzw*(.00035*190.*lodf(.006));
}
void timber(inout Surf s, vec2 g){
  float sd = vMv.y, warp = vnoise(vec3(g.x*6., g.y*30., sd*31.)), r = fract(g.y*190. + warp*3.6), late = smoothstep(.30, .88, r)*(1. - smoothstep(.90, 1., r)),
    a = lodf(.0050), b = lodf(.0014); vec4 f = vnoised(vec3(g.x*70., g.y*1700., sd*5.));
  s.albedo *= (.80 + .38*vnoise(vec3(g.x*3., g.y*6., sd*9.)))*mix(1., 1. - .42*late, a)*mix(1., .80 + .4*f.x, b); s.height = .0006*late*a;
  s.dg += .00016*b*f.yz*vec2(70., 1700.); s.rough = .74;
}
void reed(inout Surf s, vec2 g){ float f = vnoise(vec3(g.x*9., g.y*700., vMv.y*9.));
  s.albedo *= (.82 + .34*vnoise(vec3(g.x*4., g.y*30., vMv.y*5.)))*mix(1., .86 + .26*f, lodf(.002)); s.rough = .46; s.sss = .2; }
void weave(inout Surf s, vec2 g){ vec2 t = g*1500.; float w = sin(t.x)*sin(t.y), a = lodf(.0042);
  s.albedo *= (.86 + .26*vnoise(vec3(g*18., vMv.y*9.)))*(1. + .18*w*a); s.dg += .00016*a*vec2(cos(t.x)*sin(t.y), sin(t.x)*cos(t.y))*1500.*.5; s.rough = .9;
  s.sss = .3; }
void papier(inout Surf s, vec3 q){ float t = vnoise(q*26. + vMv.y*7.), f = vnoise(q*230.); s.albedo *= .90 + .18*t; s.height = .0010*t + .00025*f*lodf(.005);
  s.rough = mix(.36, .62, t); }
`;
/** What stands behind each substance. Everything else is papier-mâché. */
const COATS = {
  fur: [12, 'fur(s, q, n); g = vec2(0.);'],
  wool: [11, 'lock(s, g, p, n);'],
  ice: [25, 'eyeOf(s, g, n, v, gPx); g = vec2(0.);'],
  straw: [4, 'straw(s, g);'],
  leaf: [7, 'leafy(s, g, q);'],
  skin: [22, 'horn(s, g, q);'],
  metal: [9, 'iron(s, q);'],
  wood: [1, 'timber(s, g);'],
  reed: [20, 'reed(s, g);'],
  cloth: [13, 'weave(s, g);'],
  paint: [0, 'papier(s, q);'],
  // the side and the fins of a trout, which brings both of them along (beasts/trout.js)
  earth: [17, 'scales(s, q);'],
  hay: [18, 'fins(s, g, q);'],
  // water in small amounts, never quite still
  tent: [
    14,
    'vec4 w = vnoised(vec3(q.xz*64., uTime*1.1)); s.dq += vec3(w.y, 0., w.z)*.014; s.albedo = vCol.rgb*vec3(.10,.14,.15); s.rough = .03; gWet = 1.;',
  ],
};
const surfaceOf = (wears) => /* glsl */ `
int kind = vKind & 63; g = vG;
s.albedo = vCol.rgb; s.rough = vRMS.x; s.metal = vRMS.y; s.snowable = clamp(vRMS.z*uLook.x, 0., 1.);
${wears.map((n) => `if (kind == ${COATS[n][0]}) { ${COATS[n][1]} }\nelse `).join('')}papier(s, q);
if ((vKind & 64) != 0) { vec4 ink = texture(uInk, vI); s.albedo = s.albedo*(1. - ink.a) + ink.rgb; s.rough = mix(s.rough, .7, ink.a*.7); }
if (vCol.a > .004) s.emissive += s.albedo * vCol.a * 5.;
`;
const FINAL = /* glsl */ `
if (gGloss > 0.) { // light runs along the hairs, and stands in the loose ones at the edge
  vec3 h = normalize(uSunDir + v); float th = dot(gT, h), sp = pow(max(1. - th*th, 0.), 38.), f = pow(1. - clamp(dot(n, v), 0., 1.), 2.6);
  vec3 lit = reflectedLight.directDiffuse / max(s.albedo, vec3(.02));
  outgoingLight += (lit*(sp*.070*gGloss)*mix(vec3(1.), s.albedo*3., .5) + (s.albedo + .012)*f*(uSkyColor*.60 + lit*.34)*(.35 + .65*occ))*(1. - s.snow);
}
if (gWet > 0.) { // a film of water: the sky stands in it at the edges
  vec3 R = reflect(-v, nB); float f = .03 + .55*pow(1. - clamp(dot(nB, v), 0., 1.), 4.);
  outgoingLight += mix(uGroundColor*.3, uSkyColor, smoothstep(-.1, .5, R.y))*f*gWet*occ*mix(1., .7, uNight);
}
`;

/** A material of this family. wears: the substances of COATS that occur in what it is for (test/skins.test.js compares), for a program with all of them takes Windows ten seconds to compile.
 *  vertex: more GLSL for the vertex stage (may move wp and wn), light: more GLSL at the very end (may change outgoingLight). */
export function puppetSkin(
  ctx,
  looks,
  { wears, name = 'puppet', two = false, params = {}, pars = '', fragPars = '', vertex = '', surface = '', light = '', uniforms = {} } = {},
) {
  return ctx.mat.make({
    name: name + (two ? '2' : ''),
    params: { ...params, ...(two ? { side: 2 } : {}) },
    vertexPars: VERT_PARS + pars,
    vertexWorld: VERT_WORLD + vertex,
    fragPars: FRAG_PARS + fragPars,
    surface: surfaceOf(wears) + surface,
    final: FINAL + light,
    uniforms: { uLook: { value: looks.a }, uFling: { value: looks.fling }, ...uniforms },
  });
}
/** A rig of core/rig.js in clothes of our own: { rig, root, bones, lods, show(on), update(camera), dispose() }. One draw call and a shadow while it shows, none otherwise.
 *  def.mirror: the river reflects it. */
export function puppet(ctx, def, mat, spawn) {
  const rig = makeRig(ctx, def),
    a = rig.spawn(spawn);
  let dressed = 0;
  ctx.scene.add(a.root);
  const dress = () => {
    dressed = a.root.children.length;
    for (const m of a.root.children)
      if (m.isMesh) {
        m.material = mat;
        m.customDepthMaterial = mat.depthMaterial;
        if (def.mirror && !m.castShadow) m.layers.enable(LAYER.REFLECT);
      }
  };
  dress();
  // the finest detail is built later, in idle time
  return {
    rig,
    inst: a,
    root: a.root,
    bones: a.bones,
    lods: a.lods,
    show(on) {
      a.root.visible = on;
    },
    update(camera) {
      if (!a.lods[0] && !rig.pending) a.finish();
      a.update(camera);
      if (a.root.children.length !== dressed) dress();
    },
    dispose() {
      a.dispose();
    },
  };
}
