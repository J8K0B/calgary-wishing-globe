import { DoubleSide, Vector2, Vector4 } from 'three';
import { KINDS, kitMaterial, only } from '../../../core/material.js';

// The kit material with the substances only plants need. Same light, snow, haze and shimmer as everything else,
// so a tree can carry a straw rope, a paper streamer and a lump of snow in one draw call with its bark and needles.
//
//   treeMaterial(ctx, part)      the DoubleSide material of the 'forest', the 'garden' or the 'grove' (and its depth twin)
//   treeMaterial(ctx).live       uniforms: uKick (a tapped branch), uBow (snow load on the bamboo), uShine (the shining stalk), uSprig (range of macro foliage)
//
// Kinds, on top of KINDS in material.js. [id, roughness, metalness, snow]
const PLANTS = {
  needleMass: [48, 0.84, 0, 1], // a pine pad: every cell is a tuft, needles radiating from a pale bud
  needle: [49, 0.6, 0, 0], //      one real needle, always turned to the eye. normal = its direction, bow = [side 0|1, half width / .02], grain x = 0 base .. 1 tip
  sugiMass: [50, 0.86, 0, 1], //   cedar foliage: hanging ropes of short hooked needles
  pineBark: [51, 0.94, 0, 0.8], // tortoise-shell plates with deep cracks
  sugiBark: [52, 0.94, 0, 0.7], // long red-brown strings, peeling. grain x along the stem, y round it in world units
  sakuraBark: [53, 0.6, 0, 0.9], //satin, with rows of lenticels round the stem
  umeBark: [54, 0.95, 0, 0.9], //  black, cracked small, patched with lichen
  blade: [55, 0.5, 0, 0.9], //     a leaf of bamboo grass. grain x along 0..1, y across -1..1; aux: how pale its margin is
  lodged: [58, 0.9, 0, 0], //      snow caught in a bough. grain x: how deep it lies; it ends in a broken edge where that reaches 0
  hollow: [59, 0.7, 0, 0], //      the inside of a culm. grain y up 0..1. aux > 0: the back wall, which holds the light (x uShine), grain x across it -1..1. aux 0: a door, grain x from its hinge
  shine: [57, 0.36, 0, 0.5], //    a living culm. grain x counts internodes, y runs round it in world units; aux: how much light is inside it (x uShine)
};
Object.assign(KINDS, PLANTS);

// Each part of the green world has a program of its own and says what it is made of. A compiler takes far longer over one large program than over several small ones: the one under
// Windows needed seventeen seconds for all of this together, and seven for the dearest of these. What is missing here would look like plain paint.
const PARTS = {
  // pines, cedars, shrubs and grass
  forest: {
    kit: ['wood', 'straw', 'leaf', 'snow', 'hay', 'reed'],
    own: ['needleMass', 'needle', 'sugiMass', 'pineBark', 'sugiBark', 'blade', 'lodged'],
  },
  // plum, cherry and the sacred cedar with its owl
  garden: {
    kit: ['straw', 'snow', 'reed', 'paper', 'bark', 'wool', 'blossom'],
    own: ['needle', 'sugiMass', 'sugiBark', 'sakuraBark', 'umeBark', 'lodged'],
  },
  grove: { kit: ['wood', 'snow', 'stone', 'goldleaf'], own: ['needle', 'blade', 'shine', 'hollow'] }, // the bamboo
  sprays: { kit: [], own: ['needle'] }, // what is there many times over: tufts of the pines, sprays of the cedars
};

const VERT_PARS = /* glsl */ `
uniform vec4 uKick; uniform float uBow; uniform vec2 uSprig;
`;
// Replaces the kit's sway line. aInk is free here (plants carry no writing), so it holds [side, half width] for needles
// and [bearing, reach] of the bow under snow for bamboo.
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
  if (kindRaw != 49 && aInk.y > 0.) { // bamboo is modelled bowed; less snow, less bow
    float a = aInk.x * 6.2831853, h = aInk.y * 1.6 * (1. - uBow);
    wp -= vec3(sin(a), 0., cos(a)) * h; wp.y += (aInk.y * 1.6 * aInk.y * 1.6 - pow(aInk.y * 1.6 * uBow, 2.)) * .36;
  }
  wp += swayOffset(wp, vec4(aMove.x, vSeed, aMove.z, 0.));
#endif
{ // a branch that was touched dips, springs back and lets go of its snow
  float kd = distance(wp, uKick.xyz), kw = exp(-kd*kd*7.);
  wp.y -= uKick.w * kw * min(1., aMove.x * 3. + .15);
}
`;

const FRAG_PARS = /* glsl */ `
uniform float uShine;
// Vectors to the two nearest cell points: plates of bark, tufts of needles. Exact slopes follow from them.
void cells(vec3 p, out vec3 r1, out vec3 r2, out float i1, out float i2){
  vec3 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.; r1 = r2 = vec3(1.); i1 = i2 = 0.;
  for (int z=-1;z<=1;z++) for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){
    vec3 o = vec3(x,y,z), h = hash33(i+o), r = o + h*.86 + .07 - f; float d = dot(r,r);
    if (d < d1) { d2 = d1; r2 = r1; i2 = i1; d1 = d; r1 = r; i1 = h.x; } else if (d < d2) { d2 = d; r2 = r; i2 = h.x; }
  }
}
// One tuft seen from outside: needles of constant width radiating from the bud, so the gaps widen outward.
float burst(vec3 r, vec3 t1, vec3 t2, float id, out float d, out float side){
  float a = dot(r,t1), b = dot(r,t2); d = sqrt(a*a + b*b) + 1e-3;
  float K = 12. + floor(id*7.), th = fract((atan(b,a)*.15915494 + id)*K + .22*sin(d*6. + id*40.)) - .5;
  float hw = clamp(.052*K/(6.2832*d), .10, 1.); side = th;
  return smoothstep(hw, hw*.35, abs(th)*2.) * (1. - smoothstep(.85, 1.25, d));
}
/** Lying snow has a rounded edge: lean the normal down the slope of its depth h (0 at the edge .. 1), as if it were that thick. */
vec3 cushion(vec3 n, float h, float thick){
  vec3 dx = dFdx(vWP), dy = dFdy(vWP), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1), hx = dFdx(h), hy = dFdy(h); vec3 g = (hx*r1 + hy*r2)*sign(det)/max(abs(det), 1e-12)*thick; float m = length(g);
  return normalize(n - g*(m > 1.1 ? 1.1/m : 1.));
}
void plantSurface(inout Surf s, int kind, vec2 g, vec3 q, inout vec3 n, vec3 v, float sd, float aux){
  float glow = vCol.a; bool under = !gl_FrontFacing && (kind == 48 || kind == 50);
  switch (kind) {
  case 58: { // snow in a bough: lumpy, because of the ropes under it. A clump ends in fingers that hang with the ropes, not at the edge of a triangle
    float deep = g.x + (vnoise(vWP*vec3(40.,11.,40.)) - .5)*.8 + (vnoise(vWP*vec3(120.,60.,120.)) - .5)*.3*lodf(.012);
    if (deep < .07 || vnoise(vWP*13.) > smoothstep(.02, .46, uSnowCover)*1.08) discard;
    vec4 f1 = vnoised(q*31.), f2 = vnoised(q*88.); s.snow = 1.; n = normalize(n - (f1.yzw*31.*.0062 + f2.yzw*88.*.0016)*lodf(.03));
    float rim = smoothstep(.07, .52, deep); n = mix(n, cushion(n, sqrt(rim), .017), lodf(.02)); s.ao = mix(1., .72 + .28*rim, lodf(.03));
  } break;
  case 48: { // needle mass
    n = normalize(vWN);
    vec3 r1, r2; float i1, i2, d1, d2, e1, e2; cells(q*24. + sd*17., r1, r2, i1, i2);
    vec3 t1 = normalize(cross(n, vec3(.31,.27,.91))), t2 = cross(n, t1);
    float m = burst(r1, t1, t2, i1, d1, e1), m2 = burst(r2, t1, t2, i2, d2, e2)*.82; if (m2 > m) e1 = e2; m = max(m, m2);
    float a = lodf(.040), b = lodf(.0050);
    float puff = 1. - smoothstep(.12, .78, d1);
    s.albedo *= mix(1., .62 + .62*puff, a) * mix(.80, .20 + 1.18*m, b) * (.86 + .3*i1);
    s.albedo = mix(s.albedo, vec3(.50,.44,.34), (1. - smoothstep(.055,.10,d1))*b*.8*s.snowable); // the bud
    vec3 er = (r1 - n*dot(r1,n))/d1;
    s.dq += er*24.*.0070*puff*(1.-puff)*4.*a + cross(n, er)*sign(e1)*m*.45*b;
    s.snowable *= mix(1., smoothstep(.25,.75,m)*.9, b); s.sss = .35;
  } break;
  case 49: { // needle
    n = normalize(vWN);
    float w = 1. - g.y*g.y*.0 ;
    s.albedo *= mix(.66, 1.16, g.x) * w; s.albedo = mix(s.albedo, vec3(.20,.12,.07), (1. - smoothstep(.02,.10,g.x))*.8);
    s.rough = .55; s.sss = .35;
  } break;
  case 50: { // cedar foliage
    n = normalize(vWN);
    const vec3 S = vec3(30., 13., 30.); vec3 r1, r2; float i1, i2; cells(q*S + sd*9., r1, r2, i1, i2); r1 /= S; r2 /= S;
    vec3 dn = normalize(n*n.y - vec3(0.,1.,0.) + vec3(.13,0.,.09)), sdw = cross(n, dn);
    float a = lodf(.034), b = lodf(.0055);
    float x1 = dot(r1, sdw), x2 = dot(r2, sdw), l1 = dot(r1, dn), l2 = dot(r2, dn);
    float c1 = 1. - smoothstep(.004, .021, abs(x1)), c2 = (1. - smoothstep(.004, .021, abs(x2)))*.8;
    float h1 = abs(fract((l1 - abs(x1)*1.5)*118. + i1*7.) - .5)*2., h2 = abs(fract((l2 - abs(x2)*1.5)*118. + i2*7.) - .5)*2.;
    float m = max(c1*(.35 + .85*h1), c2*(.35 + .85*h2)), body = max(c1, c2);
    s.albedo *= mix(1., .46 + .72*body, a) * mix(.86, .42 + .82*m, b) * (.84 + .32*i1);
    s.albedo = mix(s.albedo, s.albedo*vec3(1.75,1.05,.62), smoothstep(.52,.95,i1)*.42); // winter bronze
    s.dq += sdw*sign(x1)*c1*(1.-c1)*1.5*a + dn*(h1-.5)*m*.55*b;
    // snow lodges on the ropes and leaves the gaps between them dark: white and green in one clump, at any distance
    float lay = n.y*.66 + (mix(.74, body, a) - .5)*.62 + (vnoise(vWP*7. + sd*4.) - .5)*.62 + (vnoise(vWP*46.) - .5)*.34*b + (m - .5)*.06*b - (1. - uSnowCover)*1.15;
    float sno = under ? 0. : smoothstep(.38, mix(.56, .74, b), lay); s.snow = smoothstep(.0, .55, sno) * openSky(vWP, .05) * s.snowable; s.snowable = 0.; s.sss = .35;
    n = mix(n, cushion(n, sno, .010), b*s.snow); s.ao = mix(1., .80 + .20*sno, b*s.snow);
  } break;
  case 51: { // black pine bark
    const vec3 S = vec3(41., 15., 41.);
    vec3 r1, r2; float i1, i2, wob = vnoise(q*64.); cells(q*S + (wob - .5)*.62, r1, r2, i1, i2);
    vec3 w = normalize(r2 - r1); float e = dot(.5*(r1 + r2), w), wide = mix(.20, .52, vnoise(q*13. + 5.)), t = clamp((e - .012)/wide, 0., 1.), plate = mix(1., t*t*(3. - 2.*t), .35 + .65*smoothstep(.25, .62, vnoise(q*vec3(21.,9.,21.) + 3.)));
    float a = lodf(.030), b = lodf(.006), lay = vnoise(q*vec3(92.,40.,92.) + i1*9.), step1 = smoothstep(.40,.46,lay), step2 = smoothstep(.62,.67,lay);
    vec4 f = vnoised(q*vec3(210.,95.,210.));
    vec3 c = s.albedo*(.74 + .46*i1);
    c = mix(c, c*vec3(1.38,1.03,.80), step2*.75) * mix(.86, 1.06, step1); // each plate is a stack of thin scales
    c = mix(c, vec3(.15,.135,.125)*(.7 + .6*f.x), smoothstep(.45,.75, vnoise(q*9. + 2.))*.38); // weathered grey
    c *= mix(.24, 1., plate) * mix(1., .72 + .52*f.x, b);
    s.albedo = mix(s.albedo*.80, c, a);
    s.dq += -w*S*(6.*t*(1.-t)/wide)*.0062*a + f.yzw*vec3(210.,95.,210.)*.0009*b*(1. + step1 + step2);
  } break;
  case 52: { // cedar bark. aux: sheltered from the snow
    s.snowable *= 1. - aux;
    float wv = vnoise(vec3(g.x*2.3, g.y*8., sd*7.));
    vec4 d1 = vnoised(vec3(g.x*1.7, g.y*44. + wv*3., 3.)), d2 = vnoised(vec3(g.x*8., g.y*190., 9.));
    float rd = d1.x*2. - 1., t = clamp(abs(rd)/.40, 0., 1.), str = t*t*(3.-2.*t);
    float a = lodf(.026), b = lodf(.006);
    s.albedo *= (.62 + .56*wv) * mix(.80, .15 + .95*str, a) * mix(1., .62 + .68*d2.x, b);
    s.albedo = mix(s.albedo, vec3(dot(s.albedo, vec3(.4,.45,.15)))*vec3(1.1,1.,.92), .30 + .35*vnoise(vec3(g.x*1.1, g.y*9., 40.)));
    float peel = smoothstep(.62,.80, vnoise(vec3(g.x*5., g.y*30., 21.)));
    s.albedo = mix(s.albedo, s.albedo*vec3(1.35,1.18,1.05) + vec3(.02,.016,.012), peel*.6*a); // silver-grey where the outer strings are old
    s.albedo = mix(s.albedo, vec3(.055,.085,.035), smoothstep(.55,.80, vnoise(q*3.1 + 4.))*.32*(1.-smoothstep(-2.6,-1.4,q.y))); // moss low down
    s.dg += (6.*t*(1.-t)/.40)*sign(rd)*2.*d1.yz*vec2(1.7,44.)*.0060*a + d2.yz*vec2(8.,190.)*.0009*b;
  } break;
  case 53: { // cherry bark
    vec4 l = vnoised(vec3(g.x*58., g.y*13., sd*5.)), r = vnoised(vec3(g.x*230., g.y*8., sd*3.));
    float a = lodf(.012), b = lodf(.004), t = clamp((l.x - .62)/.16, 0., 1.), len = t*t*(3.-2.*t), tone = fbm2(q*7.); len *= smoothstep(.30, .62, vnoise(vec3(g.x*17., g.y*5., sd*8. + 2.))); // rings of lenticels, in bands and broken
    s.albedo *= (.74 + .5*tone) * mix(1., .84 + .3*r.x, b);
    s.albedo = mix(s.albedo, vec3(.30,.19,.14), len*.52*a);
    s.rough = mix(.52, .9, len); s.dg += (6.*t*(1.-t)/.16)*l.yz*vec2(58.,13.)*.0014*a + r.yz*vec2(230.,8.)*.0003*b;
  } break;
  case 54: { // plum bark
    const vec3 S = vec3(52., 31., 52.);
    vec3 r1, r2; float i1, i2; cells(q*S + (vnoise(q*70.) - .5)*.5, r1, r2, i1, i2);
    vec3 w = normalize(r2 - r1); float e = dot(.5*(r1 + r2), w), t = clamp(e/.2, 0., 1.), plate = t*t*(3.-2.*t);
    float a = lodf(.021), b = lodf(.005); vec4 f = vnoised(q*260.);
    s.albedo *= mix(.8, (.7 + .55*i1)*mix(.2, 1., plate), a) * mix(1., .72 + .5*f.x, b);
    float li = smoothstep(.57,.66, vnoise(q*10. + sd*6.) + .10*f.x) * smoothstep(-.5,.4,n.y); // lichen (umenoki-goke)
    s.albedo = mix(s.albedo, vec3(.27,.32,.25)*(.7 + .5*f.x), li*.75);
    s.dq += -w*S*(6.*t*(1.-t)/.2)*.0045*a*(1.-li) + f.yzw*260.*.0008*b*(1. + li);
  } break;
  case 55: { // leaf blade
    float y = abs(g.y), a = lodf(.010), b = lodf(.0016);
    float rib = 1. - smoothstep(.04,.13,y), vein = .5 + .5*sin(g.y*46.);
    s.albedo *= mix(1., .90 + .18*vein, b) * (.80 + .4*vnoise(vec3(g.x*3., g.y, sd*30.))) * (1. + .35*rib*a);
    s.albedo = mix(s.albedo, vec3(.62,.52,.33)*(.8 + .3*vein), smoothstep(.62,.80, y + .16*vnoise(vec3(g.x*22., g.y*3., sd*9.)) - .10)*aux); // kumazasa: the edge dries pale
    s.snowable *= (1. - smoothstep(.45, .95, y*.8 + .55*vnoise(q*31. + 3.))) * (1. - smoothstep(.62, .98, g.x + .5*vnoise(q*13.) - .2)); // the wind has cleaned the edges and the tips
    s.dg.y += cos(g.y*46.)*.00006*b - sign(g.y)*rib*.0006*a; s.sss = .75;
  } break;
  case 59: { // the inside of a culm: a pale skin, finely ribbed. The back wall is leafed with gold, and bright where the lady's head comes before it
    float a = lodf(.003), rib = vnoise(vec3(g.x*70., g.y*1.6, sd*5.)), hair = vnoise(vec3(g.x*210., g.y*4., 3.)), gold = step(.004, aux);
    s.albedo *= (.82 + .30*vnoise(vec3(g.x*9., g.y*2.2, 7.))) * mix(1., .80 + .26*rib + .14*hair, a);
    vec2 c = floor(vec2(g.x*26., g.y*34.)), f = fract(vec2(g.x*26., g.y*34.)) - .5; vec3 h = hash33(vec3(c, 5.)); // flakes of leaf, thickest low down
    float w = .42*h.x, fl = gold * step(h.y, .62 - .42*g.y) * step(max(abs(f.x + (h.z - .5)*.3), abs(f.y + (h.x - .5)*.3)), w) * a;
    float halo = exp(-dot((g - vec2(0., .34))*vec2(1.05, 2.3), (g - vec2(0., .34))*vec2(1.05, 2.3))*1.5);
    s.albedo = mix(s.albedo, vec3(.86,.56,.16)*(.7 + .7*h.z), fl*.8); s.rough = mix(s.rough, .35, fl);
    if (gold < .5) s.albedo *= mix(vec3(1.06,.96,.80), vec3(.66,.64,.62), smoothstep(-.1, .95, g.x)); // it is lit from the hinge outward
    s.emissive += mix(vec3(1.,.34,.05), vec3(1.,.70,.30), halo) * (.05 + .56*halo) * mix(.82 + .30*rib, 1.25 + .5*h.z, fl*.6) * min(uShine, .09)*11.*aux;
  } break;
  case 57: { // bamboo: nodes with a ridge, a dark line and a bloom of wax below; a light inside if there is one
    float f = fract(g.x), e = min(f, 1.-f), fb = vnoise(vec3(q.y*5., g.y*260., sd*9.)), t = vnoise(vec3(q.y*3., g.y*9., sd*5.)), a = lodf(.012);
    s.albedo *= (.72 + .40*t) * mix(1., .90 + .18*fb, lodf(.005));
    s.albedo = mix(s.albedo, s.albedo*.35 + vec3(.10,.10,.08), smoothstep(.80,.965,f)*(1.-smoothstep(.975,.99,f))*.0 + smoothstep(.86,.95,f)*(1.-smoothstep(.965,.98,f))*.55); // wax
    s.albedo *= 1. - .72*(1. - smoothstep(.008,.022,e)); // the scar of the sheath
    s.dg.x += (f < .5 ? -1. : 1.) * (1. - smoothstep(.015,.05,e)) * .28 * a; s.sss = .3;
    float face = clamp(dot(n, v), 0., 1.), k2 = aux*aux;
    s.emissive += mix(vec3(1.,.36,.05), vec3(1.,.74,.30), face*k2) * uShine * k2 * (.22 + 1.5*face*face) * mix(1., .80 + .34*fb, lodf(.005)) * (1. - .75*(1. - smoothstep(.01,.03,e)));
  } break;
  }
  if (kind >= 51 && kind <= 54 && s.snowable > .01 && uSnowCover > .01) { // on wood it lies as a crust with a broken, rounded edge
    float nr = lodf(.03), open = openSky(vWP, .05)*s.snowable, x = (n.y + (vnoise(vWP*6.)*.55 + vnoise(vWP*27.)*.45 - .5)*.40 - mix(1., .40, uSnowCover))/.14, c = smoothstep(.30, .62, x + (vnoise(vWP*74.) - .5)*.9 - (1. - open)*.45);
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

function graft(mat, live, part) {
  const old = mat.onBeforeCompile,
    key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `${key}:plants:${part || ''}`;
  mat.onBeforeCompile = (sh, renderer) => {
    old.call(mat, sh, renderer);
    Object.assign(sh.uniforms, live);
    sh.vertexShader = swap(sh.vertexShader, 'void main() {', `${VERT_PARS}\nvoid main() {`, 'vertex main');
    sh.vertexShader = swap(sh.vertexShader, 'wp += swayOffset(wp, vec4(aMove.x, vSeed, aMove.z, 0.));', VERT_MOVE, 'sway');
    if (!part) return;
    sh.fragmentShader = swap(
      sh.fragmentShader,
      'void main() {',
      `${only(FRAG_PARS, partOf(sh, part).own)}\nvoid main() {`,
      'fragment main',
    );
    sh.fragmentShader = swap(
      sh.fragmentShader,
      'kitSurface(s, kind, g, q, n, v, vSeed);',
      'if (kind >= 48) { g = vG; plantSurface(s, kind, g, q, n, v, vSeed, vAux); } else {\n  if (kind == 10 && vAux > 0. && vnoise(vWP*13.) > smoothstep(.02, .46, uSnowCover)*1.08) discard; // thaw: modelled snow goes in patches, before it can sink through the branch it lies on\n  kitSurface(s, kind, g, q, n, v, vSeed); }',
      'surface',
    );
  };
}

const partOf = (sh, part) => PARTS[sh.instancing ? 'sprays' : part],
  made = new WeakMap();
export function treeMaterial(ctx, part = 'forest') {
  let all = made.get(ctx.u);
  if (!all)
    made.set(
      ctx.u,
      (all = {
        live: {
          uKick: { value: new Vector4(0, -99, 0, 0) },
          uBow: { value: 1 },
          uShine: { value: 0 },
          uSprig: { value: new Vector2(2.7, 3.7) },
        },
      }),
    );
  if (!all[part]) {
    const { live } = all,
      mat = (all[part] = kitMaterial(ctx.u, { side: DoubleSide }, (sh) => partOf(sh, part).kit));
    mat.name = part === 'forest' ? 'plants' : `plants-${part}`;
    mat.live = live;
    graft(mat, live, part);
    graft(mat.depthMaterial, live, null);
  }
  return all[part];
}
