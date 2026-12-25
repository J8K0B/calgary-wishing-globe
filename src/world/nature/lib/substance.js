import { DoubleSide, Vector2, Vector4 } from 'three';
import { KINDS, kitMaterial, only } from '../../../core/material.js';

// The kit material with the substances only plants need. Same light, snow, haze and shimmer as everything else,
// so a tree carries its bark, its needles and a lump of snow in one draw call.
//
//   treeMaterial(ctx)            the DoubleSide material of everything that grows (and its depth twin)
//   treeMaterial(ctx).live       uniforms: uKick (a tapped branch), uSprig (range of macro foliage), uShed (0..1, how much snow a shake has thrown off the boughs)
//
// Kinds, on top of KINDS in material.js. [id, roughness, metalness, snow]
const PLANTS = {
  needle: [49, 0.6, 0, 0], //      a needle, a twig or a blade of grass, always turned to the eye. normal = its direction, bow = [side 0|1, half width / .02], grain x = 0 base .. 1 tip
  boughs: [50, 0.86, 0, 1], //     the foliage of a conifer: hanging ropes of short needles
  spruceBark: [52, 0.94, 0, 0.7], // thin grey-brown scales
  poplarBark: [54, 0.93, 0, 0.9], // grey ridges that part and join again, black furrows, orange lichen. aux: how young the wood is; young it is smooth and greenish. grain x along the stem, y round it in world units
  lodged: [58, 0.9, 0, 0], //      snow caught in a bough. grain x: how deep it lies; it ends in a broken edge where that reaches 0
};
Object.assign(KINDS, PLANTS);

// A program says what it is made of: a compiler takes far longer over a large one than over a small one. What is missing here would look like plain paint.
const PARTS = {
  // conifers, poplars, shrubs and grass
  forest: { kit: ['wood', 'leaf', 'snow'], own: ['needle', 'boughs', 'spruceBark', 'poplarBark', 'lodged'] },
  sprays: { kit: [], own: ['needle'] }, // what is there many times over: sprays of the spruces
};

const VERT_PARS = /* glsl */ `
uniform vec4 uKick; uniform vec2 uSprig;
`;
// Replaces the kit's sway line. aInk is free here (plants carry no writing), so it holds [side, half width] for needles.
const VERT_MOVE = /* glsl */ `
vec3 axisW = vec3(0., 1., 0.); float sizeW = 1.;
#ifdef USE_INSTANCING
  sizeW = length(instanceMatrix[1].xyz); axisW = instanceMatrix[1].xyz / sizeW;
#endif
#ifndef GLOBE_DEPTH
if (kindRaw == 49) {
  vec3 dir = wn, eye = cameraPosition - wp; float L = length(eye);
  float hw = max(aInk.y * .02 * sizeW, min(L / (projectionMatrix[1][1] * 900.), .0042));
  wp += normalize(cross(dir, eye)) * (aInk.x * 2. - 1.) * hw;
  wn = normalize(dir * .5 + axisW * .8 + eye / L * .2);
}
#endif
#ifdef USE_INSTANCING
  vec3 root = instanceMatrix[3].xyz;
  #ifdef USE_INSTANCING_COLOR
    // instanceColor carries [sway of the branch, its phase, tone]
    wp = mix(root, wp, 1. - smoothstep(uSprig.x, uSprig.y, distance(cameraPosition, root)));
    wp += swayOffset(root, vec4(instanceColor.x, instanceColor.y, 0., 0.));
    vCol.rgb *= instanceColor.z;
  #endif
  wp += swayOffset(wp, vec4(aMove.x, vSeed, 0., 0.));
#else
  wp += swayOffset(wp, vec4(aMove.x, vSeed, aMove.z, 0.));
#endif
{ // a branch that was touched dips, springs back and lets go of its snow
  float kd = distance(wp, uKick.xyz), kw = exp(-kd*kd*7.);
  wp.y -= uKick.w * kw * min(1., aMove.x * 3. + .15);
}
`;

const FRAG_PARS = /* glsl */ `
uniform float uShed;
#define COVER (uSnowCover*(1. - uShed))
// Vectors to the two nearest cell points: scales of bark, ropes of needles. Exact slopes follow from them.
void cells(vec3 p, out vec3 r1, out vec3 r2, out float i1, out float i2){
  vec3 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.; r1 = r2 = vec3(1.); i1 = i2 = 0.;
  for (int z=-1;z<=1;z++) for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){
    vec3 o = vec3(x,y,z), h = hash33(i+o), r = o + h*.86 + .07 - f; float d = dot(r,r);
    if (d < d1) { d2 = d1; r2 = r1; i2 = i1; d1 = d; r1 = r; i1 = h.x; } else if (d < d2) { d2 = d; r2 = r; i2 = h.x; }
  }
}
/** Lying snow has a rounded edge: lean the normal down the slope of its depth h (0 at the edge .. 1), as if it were that thick. */
vec3 cushion(vec3 n, float h, float thick){
  vec3 dx = dFdx(vWP), dy = dFdy(vWP), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1), hx = dFdx(h), hy = dFdy(h); vec3 g = (hx*r1 + hy*r2)*sign(det)/max(abs(det), 1e-12)*thick; float m = length(g);
  return normalize(n - g*(m > 1.1 ? 1.1/m : 1.));
}
void plantSurface(inout Surf s, int kind, vec2 g, vec3 q, inout vec3 n, vec3 v, float sd, float aux){
  float glow = vCol.a; bool under = !gl_FrontFacing && kind == 50;
  switch (kind) {
  case 58: { // snow in a bough: lumpy, because of the ropes under it. A clump ends in fingers that hang with the ropes, not at the edge of a triangle
    float deep = g.x + (vnoise(vWP*vec3(40.,11.,40.)) - .5)*.8 + (vnoise(vWP*vec3(120.,60.,120.)) - .5)*.3*lodf(.012);
    if (deep < .07 || vnoise(vWP*13.) > smoothstep(.02, .46, COVER)*1.08) discard;
    vec4 f1 = vnoised(q*31.), f2 = vnoised(q*88.); s.snow = 1.; n = normalize(n - (f1.yzw*31.*.0062 + f2.yzw*88.*.0016)*lodf(.03));
    float rim = smoothstep(.07, .52, deep); n = mix(n, cushion(n, sqrt(rim), .017), lodf(.02)); s.ao = mix(1., .72 + .28*rim, lodf(.03));
  } break;
  case 49: { // needle
    n = normalize(vWN);
    float w = 1. - g.y*g.y*.0 ;
    s.albedo *= mix(.66, 1.16, g.x) * w; s.albedo = mix(s.albedo, vec3(.20,.12,.07), (1. - smoothstep(.02,.10,g.x))*.8);
    s.rough = .55; s.sss = .35;
  } break;
  case 50: { // boughs of a conifer
    n = normalize(vWN);
    const vec3 S = vec3(30., 13., 30.); vec3 r1, r2; float i1, i2; cells(q*S + sd*9., r1, r2, i1, i2); r1 /= S; r2 /= S;
    vec3 dn = normalize(n*n.y - vec3(0.,1.,0.) + vec3(.13,0.,.09)), sdw = cross(n, dn);
    float a = lodf(.034), b = lodf(.0055);
    float x1 = dot(r1, sdw), x2 = dot(r2, sdw), l1 = dot(r1, dn), l2 = dot(r2, dn);
    float c1 = 1. - smoothstep(.004, .021, abs(x1)), c2 = (1. - smoothstep(.004, .021, abs(x2)))*.8;
    float h1 = abs(fract((l1 - abs(x1)*1.5)*118. + i1*7.) - .5)*2., h2 = abs(fract((l2 - abs(x2)*1.5)*118. + i2*7.) - .5)*2.;
    float m = max(c1*(.35 + .85*h1), c2*(.35 + .85*h2)), body = max(c1, c2);
    s.albedo *= mix(1., .46 + .72*body, a) * mix(.86, .42 + .82*m, b) * (.84 + .32*i1);
    s.albedo = mix(s.albedo, s.albedo*vec3(.84,1.03,1.24), smoothstep(.45,.95,i1)*.55); // the blue bloom of a white spruce
    s.dq += sdw*sign(x1)*c1*(1.-c1)*1.5*a + dn*(h1-.5)*m*.55*b;
    // snow lodges on the ropes and leaves the gaps between them dark: white and green in one clump, at any distance
    float lay = n.y*.66 + (mix(.74, body, a) - .5)*.62 + (vnoise(vWP*7. + sd*4.) - .5)*.62 + (vnoise(vWP*46.) - .5)*.34*b + (m - .5)*.06*b - (1. - COVER)*1.15;
    float sno = under ? 0. : smoothstep(.38, mix(.56, .74, b), lay); s.snow = smoothstep(.0, .55, sno) * openSky(vWP, .05) * s.snowable; s.snowable = 0.; s.sss = .35;
    n = mix(n, cushion(n, sno, .010), b*s.snow); s.ao = mix(1., .80 + .20*sno, b*s.snow);
  } break;
  case 52: { // spruce bark: small scales that lift at their edges, ash over brown
    const vec3 S = vec3(66., 34., 66.); vec3 r1, r2; float i1, i2; cells(q*S + (vnoise(q*80.) - .5)*.5, r1, r2, i1, i2);
    vec3 w = normalize(r2 - r1); float e = dot(.5*(r1 + r2), w), t = clamp(e/.24, 0., 1.), plate = t*t*(3. - 2.*t), a = lodf(.018), b = lodf(.004), f = vnoise(q*230.);
    s.albedo *= mix(.84, (.72 + .5*i1)*mix(.45, 1., plate), a)*mix(1., .8 + .4*f, b);
    s.albedo = mix(s.albedo, vec3(dot(s.albedo, vec3(.4,.45,.15)))*vec3(1.16,1.05,.96), .45*smoothstep(.35,.8,i2));
    s.dq += -w*S*(6.*t*(1.-t)/.24)*.0030*a;
  } break;
  case 54: { // balsam poplar
    float old = 1. - aux, a = lodf(.024), b = lodf(.006), wv = vnoise(vec3(g.x*3.1, g.y*8., sd*7.));
    vec4 r = vnoised(vec3(g.x*6., g.y*30. + wv*4., sd*5. + 3.)); vec4 f = vnoised(q*vec3(170.,60.,170.));
    float rd = r.x*2. - 1., t = clamp(abs(rd)/.36, 0., 1.), ridge = t*t*(3. - 2.*t); // where the noise passes through nothing a furrow runs, wanders, and meets the next one
    float cut = 1. - smoothstep(.10, .16, abs(fract(g.x*9. + wv*2. + floor(g.y*30. + wv*4.)*.37) - .5)); // the ridges are broken across
    vec3 grey = s.albedo*(.74 + .5*wv)*mix(.86, .13 + 1.05*ridge, a)*mix(1., .74 + .5*f.x, b)*(1. - .30*cut*ridge*a), smoothSkin = s.albedo*(.88 + .22*wv);
    s.albedo = mix(smoothSkin, grey, old);
    float scar = smoothstep(.70, .80, vnoise(vec3(g.x*70., g.y*14., sd*9.)))*a*aux; s.albedo *= 1. - .45*scar; // old leaf scars on the young wood
    float where = smoothstep(.56, .84, vnoise(q*7. + sd*6.)), li = smoothstep(.60, .70, vnoise(q*vec3(46.,34.,46.) + sd*3.)*.7 + .30*f.x + .24*where - .16)*where*smoothstep(-.6, .5, dot(n, vec3(-.35,.25,.90)))*(.35 + .65*old);
    s.albedo = mix(s.albedo, vec3(.46,.24,.045)*(.6 + .7*f.x), mix(.16*where*old, li*.66, a)); // orange lichen in small crusts, as on every poplar by the river
    s.rough = mix(.66, .95, old);
    s.dg += (6.*t*(1.-t)/.36)*sign(rd)*2.*r.yz*vec2(6.,30.)*.0085*a*old; s.dq += f.yzw*vec3(170.,60.,170.)*.0007*b*old;
  } break;
  }
  if ((kind == 52 || kind == 54) && s.snowable > .01 && COVER > .01) { // on wood it lies as a crust with a broken, rounded edge
    float nr = lodf(.03), open = openSky(vWP, .05)*s.snowable, x = (n.y + (vnoise(vWP*6.)*.55 + vnoise(vWP*27.)*.45 - .5)*.40 - mix(1., .40, COVER))/.14, c = smoothstep(.30, .62, x + (vnoise(vWP*74.) - .5)*.9 - (1. - open)*.45);
    s.snow = mix(smoothstep(0., 1., x)*open, c, nr); s.snowable = 0.; n = normalize(mix(n, cushion(n, c, .007), nr*s.snow));
  }
  if (under) { n = normalize(-vWN); s.albedo *= .34; s.snowable = 0.; s.sss = 0.; } // the inside of a sleeve of needles
  if (glow > .004) s.emissive += s.albedo * glow * 5.;
}
`;

const swap = (src, from, to, what) => {
  const out = src.replace(from, to);
  if (out === src) console.warn(`[trees] kit shader changed: "${what}" not found`);
  return out;
};

function graft(mat, live, paint) {
  const old = mat.onBeforeCompile,
    key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${key}:plants:${paint ? 1 : 0}`;
  mat.onBeforeCompile = (sh, renderer) => {
    old.call(mat, sh, renderer);
    Object.assign(sh.uniforms, live);
    sh.vertexShader = swap(sh.vertexShader, 'void main() {', `${VERT_PARS}\nvoid main() {`, 'vertex main');
    sh.vertexShader = swap(sh.vertexShader, 'wp += swayOffset(wp, vec4(aMove.x, vSeed, aMove.z, 0.));', VERT_MOVE, 'sway');
    if (!paint) return;
    sh.fragmentShader = swap(sh.fragmentShader, 'void main() {', `${only(FRAG_PARS, partOf(sh).own)}\nvoid main() {`, 'fragment main');
    sh.fragmentShader = swap(
      sh.fragmentShader,
      'kitSurface(s, kind, g, q, n, v, vSeed);',
      'if (kind >= 48) { g = vG; plantSurface(s, kind, g, q, n, v, vSeed, vAux); } else {\n  if (kind == 10 && vAux > 0. && vnoise(vWP*13.) > smoothstep(.02, .46, COVER)*1.08) discard; // thaw: modelled snow goes in patches, before it can sink through the branch it lies on\n  kitSurface(s, kind, g, q, n, v, vSeed); }',
      'surface',
    );
  };
}

const partOf = (sh) => (sh.instancing ? PARTS.sprays : PARTS.forest),
  made = new WeakMap();
export function treeMaterial(ctx) {
  let mat = made.get(ctx.u);
  if (mat) return mat;
  mat = kitMaterial(ctx.u, { side: DoubleSide }, (sh) => partOf(sh).kit);
  made.set(ctx.u, mat);
  mat.name = 'plants';
  mat.live = { uKick: { value: new Vector4(0, -99, 0, 0) }, uSprig: { value: new Vector2(2.7, 3.7) }, uShed: { value: 0 } };
  graft(mat, mat.live, true);
  graft(mat.depthMaterial, mat.live, false);
  return mat;
}
