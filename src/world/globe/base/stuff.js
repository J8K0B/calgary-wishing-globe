import { Matrix4, ShaderMaterial, Vector4 } from 'three';
import { GLSL_SHADE, look } from './shade.js';

// One material for every small thing on, under and around the base. What a thing is made of is chosen per vertex (OF), so each merged mesh is one draw call.
// The program holds only the substances its meshes carry (S0, S1 ...: `madeOf`).
//
//   aCol  colour, and how open to the light a place is      aG  two lengths along the surface, for grain, twist and brush strokes
//   aK    substance, roughness, number (which part of a moving mesh, or which place on the desk)
//   aT    where a point lies in a picture:   metal 0..1 the engraving, 2..3 the raised scrolls   paper, rubber: the sheet of printed matter
export const OF = {
  metal: 0, //    brass, silver or steel, as its colour says
  cord: 1, //     a rope made of metal
  stone: 2, //    turquoise
  eye: 3, //      the bull's
  enamel: 4, //   glass on iron, chipped where it was dropped
  rope: 5, //     a lariat
  rubber: 6, //   a puck
  paper: 7,
  felt: 8,
  board: 9, //    the turned board under the globe
  paint: 10,
  drink: 11,
};
/** The metals. Numbers, because the palette of the world under the glass has other uses for its brass. */
export const BRASS = 0xf0d49a,
  GOLDEN = 0xf6cf86,
  SILVER = 0xf1efe9,
  STEEL = 0xb9b6b0;

const VS = /* glsl */ `
attribute vec4 aCol; attribute vec2 aG, aT; attribute vec3 aK;
varying vec3 vP, vN, vK, vQ; varying vec4 vC; varying vec2 vG, vT;
#ifdef PLACES
uniform vec4 uPlace[PLACES];
#endif
#ifdef PARTS
uniform mat4 uPart[PARTS];
#endif
void main(){
  vec3 q = position, n = normal; vQ = q;
  #ifdef PLACES // things on the desk lie where the screen has room for them
    vec4 at = uPlace[int(aK.z + .5)]; float c = cos(at.z), s = sin(at.z);
    q = vec3(q.x*c + q.z*s, q.y, -q.x*s + q.z*c)*at.w + vec3(at.x, 0., at.y); n = vec3(n.x*c + n.z*s, n.y, -n.x*s + n.z*c);
  #endif
  #ifdef PARTS // what can move by itself
    mat4 part = uPart[int(aK.z + .5)]; q = (part*vec4(q, 1.)).xyz; n = mat3(part)*n;
  #endif
  vec4 w = modelMatrix*vec4(q, 1.); vP = w.xyz; vN = mat3(modelMatrix)*n;
  vC = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vK = aK; vG = aG; vT = aT;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const FS = /* glsl */ `
${GLSL_SHADE}
varying vec3 vP, vN, vK, vQ; varying vec4 vC; varying vec2 vG, vT;
uniform sampler2D tText, tWork, tPrint; uniform vec4 uText; // how much is engraved 0..1, world units per texel, where a glint runs, how bright
uniform vec4 uGaze; // where the bull looks (from the middle of his eye), how far his lids are open, how awake he is
/** Light caught by fine scratches that all run along T: narrow along them, long across them. */
float brushed(vec3 T, vec3 S, vec3 N, vec3 V, vec3 L, float along, float across){ vec3 H = normalize(V + L); float a = dot(H,T)/along, b = dot(H,S)/across, c = max(dot(H,N), .2); return exp(-(a*a + b*b)/(c*c)) * smoothstep(0., .25, dot(N, L)); }
/** A field of distances read between its texels: how far it is to the edge of the stroke, and the slope of that. A cubic spline, because near the glass one texel is many pixels wide, and flat texels would show as facets. */
vec3 graved(sampler2D t, vec2 uv){
  ivec2 n = textureSize(t, 0); vec2 p = uv*vec2(n) - .5, f = fract(p), g = 1. - f; ivec2 o = ivec2(floor(p)) - 1; vec3 s = vec3(0.);
  mat4 w = mat4(vec4(g.x*g.x*g.x, 4. - 3.*f.x*f.x*(2. - f.x), 4. - 3.*g.x*g.x*(2. - g.x), f.x*f.x*f.x)/6., vec4(-g.x*g.x, f.x*(3.*f.x - 4.), g.x*(4. - 3.*g.x), f.x*f.x)/2.,
    vec4(g.y*g.y*g.y, 4. - 3.*f.y*f.y*(2. - f.y), 4. - 3.*g.y*g.y*(2. - g.y), f.y*f.y*f.y)/6., vec4(-g.y*g.y, f.y*(3.*f.y - 4.), g.y*(4. - 3.*g.y), f.y*f.y)/2.); // weights along x, their slopes, along y, their slopes
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += texelFetch(t, clamp(o + ivec2(i, j), ivec2(0), n - 1), 0).r*vec3(w[0][i]*w[2][j], w[1][i]*w[2][j], -w[0][i]*w[3][j]);
  return s;
}
/** The same, right down into the bottom of a cut. No grid of texels can hold the sharp line where its two walls meet: read there, a slanted one is a row of beads.
 *  So a place near that line climbs up its own wall to where the slope is clean, and the depth is carried on from there: a distance grows evenly.
 *  It never climbs right up to the rim: where the metal ends in a point, inside an A, the wall is a fan spread round that point, and close to it no slope is clean. */
vec3 carved(vec2 uv, vec2 e){
  vec3 c = graved(tText, uv); vec2 at = vec2(0.); // at: how far it has climbed, in texels
  for (int i = 0; i < 2 && c.x > 0. && dot(c.yz, c.yz) < .99; i++) { at -= c.yz/max(length(c.yz), 1e-4)*min(1.5, c.x*.6); c = graved(tText, uv + vec2(at.x, -at.y)*e); }
  return vec3(c.x - dot(at, c.yz/max(length(c.yz), 1e-4)), c.yz);
}
vec2 slopeOf(sampler2D t, vec2 uv, vec2 e){ return vec2(texture2D(t, uv + vec2(e.x,0.)).r - texture2D(t, uv - vec2(e.x,0.)).r, texture2D(t, uv - vec2(0.,e.y)).r - texture2D(t, uv + vec2(0.,e.y)).r)*.5; }
void main(){
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N;
  vec3 dx = dFdx(vP), dy = dFdy(vP); float px = max(length(dx), length(dy)), sd = vK.z;
  int sub = int(vK.x + .5); vec3 q = vQ;
  Coat m = Coat(vC.rgb, 0., vK.y, N, 0., vC.a), cutIn = m; vec3 Ng = N, extra = vec3(0.); float cutBy = 0.; // how much of this pixel is the wall of an engraved stroke
  #if defined S0 || defined S1
  if (sub <= 1) { // cast, filed, brushed along its length, handled for years
    vec3 T = normalize(vec3(N.z, 0., -N.x) + vec3(1e-4,0.,0.)), S = cross(N, T);
    float white = smoothstep(.40, .80, vC.b/vC.r), n1 = fbm2(q*1.7 + 4.), n2 = vnoise(q*9. + 7.), open = vC.a, plain = 1.;
    float fine = smoothstep(.012, .003, px)*(sub == 0 && vT.x < 1.5 ? 1. : 0.); vec4 br = vnoised(vec3(vG.x*5., vG.y*260., 3.));
    float spot = smoothstep(.62, .80, vnoise(q*vec3(3.1,4.3,3.1) + 11.))*vnoise(q*21.), old = smoothstep(.34, .95, n1*.62 + n2*.22 + spot*.14*(1. - white) + (1.-open)*1.1);
    vec3 dark = mix(vec3(.42,.24,.10), vec3(.075,.066,.060), white); m.metal = 1.; m.base = mix(vC.rgb, dark, old*.85); m.base = mix(m.base, m.base*vec3(.75,1.,.92), smoothstep(.62,.9,n2)*old*.5*(1. - white));
    m.rough = vK.y + .16*old + (br.x-.5)*.14*fine; m.n = normalize(N + S*(br.z*.0011*fine) + vnoised(q*5.).yzw*.0035); m.ao = mix(.30, 1., open);
    #ifdef S1
    if (sub == 1) { // twisted: vG runs along the rope and round it
      float w = fract(vG.x*7.2 + vG.y*5.2)*2. - 1., seen = smoothstep(.055, .022, px); vec3 A = normalize(cross(N, vec3(0.,1.,0.)) + 1e-4); vec2 g = normalize(vec2(7.2, 5.2));
      vec3 along = normalize(dFdx(vG.x)*dx + dFdy(vG.x)*dy + A*1e-6), round_ = normalize(cross(N, along)); if (dot(round_, dFdx(vG.y)*dx + dFdy(vG.y)*dy) < 0.) round_ = -round_;
      m.n = normalize(N*sqrt(max(.08, 1. - w*w*.80*seen)) + (along*g.x + round_*g.y)*w*.92*seen); float in_ = smoothstep(.55, 1., abs(w))*seen; m.ao *= 1. - .75*in_; m.base = mix(m.base, dark*.5, in_*.8);
    }
    #endif
    if (vT.x > 1.5) { // scrolls, raised out of a dark, matted ground
      vec2 uv = vec2(vT.x - 2., vT.y), e = 1./vec2(textureSize(tWork, 0)), duv = vec2(length(vec2(dFdx(uv.x), dFdy(uv.x))), length(vec2(dFdx(uv.y), dFdy(uv.y)))); float tpp = max(duv.x/e.x, duv.y/e.y);
      vec4 s = texture2D(tWork, uv); vec3 c = tpp < 1.1 ? graved(tWork, uv) : vec3(s.r, slopeOf(tWork, uv, e)); float up = tpp < 1.1 ? smoothstep(-tpp*.6, tpp*.6, c.x) : s.g, d = max(c.x, 0.);
      vec2 g = c.yz*exp(-d/7.)*1.5; g.x *= vG.x < 0. ? -1. : 1.; vec2 st = q.xy*34., sf = fract(st + vec2(.5*mod(floor(st.y), 2.), 0.)) - .5; float bead = smoothstep(.40, .12, length(sf))*smoothstep(.020, .007, px);
      m.n = normalize(m.n - (T*g.x + S*g.y)*up + (T*sf.x + S*sf.y)*(1. - up)*1.2*bead); m.base = mix(dark*(.35 + .9*bead), m.base, up); m.rough = mix(.5, m.rough + .04, up); m.ao *= mix(.55, 1., up); plain = up;
    } else if (vT.x > -1.) { // the engraved name
      vec2 uv = vT, e = 1./vec2(textureSize(tText, 0)); float ts = uText.y;
      vec2 duv = vec2(length(vec2(dFdx(uv.x), dFdy(uv.x))), length(vec2(dFdx(uv.y), dFdy(uv.y)))); float tpp = max(duv.x/e.x, duv.y/e.y); // texels under one pixel
      vec4 s = texture2D(tText, uv); float cut = step(uv.x, uText.x*1.04 - .02) * smoothstep(0., .02, uText.x); vec2 g = vec2(0.);
      if (tpp < 1.2) { vec3 c = carved(uv, e); s.r = c.x; g = c.yz; } // from further away the texture's own softness will do
      float cov = (tpp > 1.2 ? sat(s.g*1.25) : smoothstep(-tpp*.6, tpp*.6, s.r))*cut;
      if (cov > .003) {
        if (tpp >= 1.2) g = slopeOf(tText, uv, e);
        // by the size of things, not by texels: the ribbons share one sheet at different scales, and both lines have to turn from writing into grooves together
        float near = smoothstep(2.6, .9, px/ts), deep = sat(s.r*ts*16.); g /= max(length(g), tpp < 1.2 ? .03 : .35);
        vec3 wall = normalize(N + (T*g.x + S*g.y)*1.05); // V-groove: one side meets the light, the other its own shadow
        vec3 inside = mix(vec3(.50,.29,.10), vec3(.030,.016,.008), smoothstep(.06, .62, deep)); // old polish and soot in the bottom of the cut
        // A pixel on the edge sees the face and the wall. Their lights are mixed, never their normals: halfway between them lies a normal that nothing here has, and it would catch the lamp in a row of white dots.
        cutIn = Coat(inside, 1., .34, wall, 0., m.ao*(.85 - .55*deep)); cutBy = cov*near;
        float ink = cov - cutBy; m.rough = mix(m.rough, .5, ink); m.base = mix(m.base, vec3(.026,.013,.007), ink); m.ao *= mix(1., .50, ink); // from the desk it is only writing
      }
      float burr = smoothstep(-2.6, -1.2, s.r)*smoothstep(0., -.6, s.r)*cut*smoothstep(1.2,.4,tpp); m.base = mix(m.base, vec3(1.,.80,.42), burr*.8); m.rough -= .08*burr;
      float far = (uv.x - uText.z)*9., run = exp(-far*far)*uText.w; extra += GOLD*run*(.10 + .55*cov);
      plain = 1. - .9*cov;
    }
    vec3 lamp = transpose(uRoom)*normalize(uLampPos - toRoom(vP)), pane = transpose(uRoom)*vec3(-.52,.60,.61), win = uWindowCol*(.36/(dot(uWindowCol, vec3(.3,.59,.11)) + .12)); // by day the eye has long got used to the window
    vec3 skin = mix(m.base*m.ao, cutIn.base*cutIn.ao, cutBy);
    extra += skin*plain*(.75 + .5*fine*(br.x - .5))*(uLampCol*uLampK*.95*brushed(T, S, m.n, V, lamp, .24, .75) + win*brushed(T, S, m.n, V, pane, .20, .8));
    if (vP.z < 0.) extra += skin*(uLampCol*uLampK*.26 + win*.8)*brushed(T, S, N, V, normalize(lamp*.4 + pane), .8, .95); // the key is worn round by fingers: its light is wide and soft
  }
  #endif
  #ifdef S2
  if (sub == 2) { // turquoise with its brown web
    vec3 w = worley(q*7.5 + vnoised(q*3.).yzw*.35); float n1 = fbm2(q*2.6), web = smoothstep(.11, .0, w.y - w.x)*smoothstep(.35, .62, vnoise(q*2.4 + 3.) + .12);
    m.base = mix(vec3(.022,.30,.29), vec3(.055,.43,.36), n1)*(.88 + .25*w.z); m.base = mix(m.base, vec3(.055,.026,.012), web*.88); m.gloss = .95; m.rough = .5; polish = .03;
  }
  #endif
  #ifdef S3
  if (sub == 3) { // the bull's eye: large, dark and mild
    vec2 e = vT, g = e - vec2(clamp(uGaze.x - vG.x*.50, -.92, .92), uGaze.y); float r = length(g), w = fwidth(r) + 1e-4, a = atan(g.y, g.x), fib = vnoise(vec3(a*7., r*5., 4.))*.6 + vnoise(vec3(a*19., r*8., 7.))*.4;
    float iris = smoothstep(.92 + w, .92 - w, r), pup = smoothstep(.02 + w*2., -.02 - w, length(g*vec2(.70, 1.15)) - .40);
    vec3 c = mix(vec3(.42,.34,.27), vec3(.20,.10,.07), smoothstep(.75, 1.4, length(e))), br = mix(vec3(.050,.017,.006), vec3(.42,.17,.040), smoothstep(.55, -.75, g.y/.92)*(.45 + .7*fib)); br *= 1. - .6*smoothstep(.70, .92, r);
    m.base = mix(mix(c, br, iris), vec3(.003), pup); m.rough = .5; m.gloss = 1.; polish = .03; float shade = smoothstep(1., .35, e.y + (1. - uGaze.z)*1.2); m.ao = vC.a*mix(.25, 1., shade);
    vec3 rt = normalize(cross(vec3(0.,1.,0.), V)), up = cross(V, rt); vec2 s = vec2(dot(N, rt) + .24, dot(N, up) - .30), ws = abs(s) - vec2(.075,.10); // the window, seen in a wet eye
    float pane = smoothstep(.04, -.02, length(max(ws, 0.)) + min(max(ws.x, ws.y), 0.) - .02); extra += (uWindowCol*1.1 + .10)*pane*shade + uLampCol*.30*smoothstep(.09, .03, length(vec2(dot(N, rt) - .30, dot(N, up) + .22)))*shade;
    extra += vec3(1.,.52,.16)*iris*(1. - pup)*uGaze.w*(.020 + .055*fib)*smoothstep(.5, -.6, g.y); // a warm light behind it: he is awake
  }
  #endif
  #ifdef S4
  if (sub == 4) { // glass on iron: thick, a little wavy, flecked with white (vG.x), chipped where it was dropped (vG.y). Pins have a picture under it
    vec3 w = worley(q*2.6); float fleck = smoothstep(.20, .13, w.x)*step(.35, w.z)*vG.x; if (vT.x > -1.) m.base = texture2D(tPrint, vT).rgb;
    m.base = mix(m.base, vec3(.62,.62,.58), fleck); m.gloss = 1.; m.rough = .45; polish = .03; Ng = normalize(N + vnoised(q*1.3).yzw*.012); m.n = Ng;
    if (vG.y > .01) { float c = vnoise(q*1.1 + 5.)*.62 + vnoise(q*3.7)*.26 + vnoise(q*9.)*.12, k = c - (1. - vG.y), chip = smoothstep(-.004 - px*.1, .004 + px*.1, k), lip = smoothstep(.030, 0., abs(k + .010));
      m.base = mix(m.base, vec3(.55,.55,.53), lip*.55*(1. - chip)); m.base = mix(m.base, mix(vec3(.016,.013,.012), vec3(.13,.045,.015), smoothstep(.45,.7,vnoise(q*5.))), chip); m.gloss *= 1. - .9*chip; }
  }
  #endif
  #ifdef S5
  if (sub == 5) { // a lariat: three hard strands, waxed by hands. vG runs along it and round it
    float w = fract(vG.x*.80 + vG.y*.867)*2. - 1., seen = smoothstep(.36, .14, px); vec3 along = normalize(dFdx(vG.x)*dx + dFdy(vG.x)*dy + 1e-6), rnd = normalize(cross(N, along)); if (dot(rnd, dFdx(vG.y)*dx + dFdy(vG.y)*dy) < 0.) rnd = -rnd;
    vec2 g = normalize(vec2(.80, .867)); vec4 fb = vnoised(vec3((vG.x*g.y - vG.y*g.x)*2.6, w*6. + floor(vG.x*.80 + vG.y*.867)*3., 2.)); float near = smoothstep(.10,.03,px);
    m.base *= (.72 + .34*fbm2(q*.8) + .30*(fb.x - .5)*near)*(1. - .62*smoothstep(.52, 1., abs(w))*seen); m.n = normalize(N*sqrt(max(.1, 1. - w*w*.7*seen)) + (along*g.x + rnd*g.y)*(w*.85 + fb.z*.10*near)*seen); m.rough = .8; m.gloss = .16; polish = .3; m.ao *= 1. - .45*smoothstep(.6, 1., abs(w))*seen;
    Ng = m.n; m.base += vC.rgb*pow(1. - sat(dot(N,V)), 3.)*.35;
  }
  #endif
  #ifdef S6
  if (sub == 6) { // vulcanised rubber with a knurled edge, scuffed by a winter of boards
    float side = 1. - smoothstep(.35, .6, abs(N.y)), n1 = fbm2(q*1.1); vec2 k = vec2(vG.x + vG.y, vG.x - vG.y)*3.1, kf = abs(fract(k) - .5); float ridge = smoothstep(.36, .5, max(kf.x, kf.y))*side*smoothstep(.16,.05,px);
    float sc = vnoise(vec3(q.x*2.3 + q.z*13., q.z*2.6 - q.x*3.4, 4.))*.5 + vnoise(vec3(q.z*3.1 - q.x*17., q.x*2.2 + q.z*2., 9.))*.5, scuff = smoothstep(.52, .95, sc*.62 + n1*.5)*(1. - side*.4);
    m.base = mix(vec3(.0125,.0122,.0128), vec3(.055,.054,.056), scuff*.55 + .22*ridge); if (vT.x > -1.) { vec4 l = texture2D(tPrint, vT); m.base = mix(m.base, l.rgb*.85, l.a*(.88 - .5*scuff)); }
    m.rough = .7; m.gloss = .22 + .10*ridge; polish = .30; m.n = normalize(N + vnoised(q*31.).yzw*.02*smoothstep(.04,.012,px)); Ng = m.n; m.ao *= 1. - .35*side*(1. - ridge)*smoothstep(.16,.05,px);
  }
  #endif
  #ifdef S7
  if (sub == 7) { // paper, plain or printed
    float f = vnoise(vec3(q.x*9.+q.z*5., q.z*34., 3.))*vnoise(vec3(q.x*41., q.z*8.+q.x*11., 9.));
    if (vT.x > -1.) { vec4 l = texture2D(tPrint, vT); m.base = mix(m.base, l.rgb, l.a); if (vK.y < .5) { m.metal = .95*(1. - l.a); m.rough = vK.y; m.gloss = .5; } } // a thin number: gold foil
    m.base *= .92 + .22*f; vec4 fb = vnoised(q*26.); m.n = normalize(N + fb.yzw*.004*smoothstep(.03,.01,px)); m.rough = max(m.rough, vK.y); m.base *= 1. - .05*vnoise(q*2.3);
  }
  #endif
  #ifdef S8
  if (sub == 8) { // felt
    vec4 f = vnoised(q*vec3(38.,38.,38.)), f2 = vnoised(q*95.); float rim = pow(1. - sat(dot(N,V)), 2.5), hair = vnoise(vec3(q.x*31. + q.z*9., q.z*6. - q.x*4., 2.));
    m.base *= (.62 + .5*f.x + .25*hair)*(.86 + .28*fbm2(q*.7)); m.base += vC.rgb*rim*.9; m.n = normalize(N + (f.yzw*.012 + f2.yzw*.006)*smoothstep(.04,.01,px)); m.rough = 1.;
  }
  #endif
  #ifdef S9
  if (sub == 9) { // the turned board underneath, never oiled
    float r = length(vP.xz), a = atan(vP.z, vP.x), bd = floor((vP.z + 40.3)/5.9);
    float n1 = vnoise(vec3(vP.x*.10, vP.z*.7, bd*7.)), wood = fract(vP.z*1.15 + n1*7. + hash11(bd)*4.), late = smoothstep(.3,.9,wood)*smoothstep(1.,.94,wood);
    float turn = sin(r*46. + vnoise(vec3(a*2., r*2., 1.))*1.6), chat = sin(a*150. + r*9.)*smoothstep(.55,.8,vnoise(vec3(r*1.4, a*.7, 5.)));
    float see = smoothstep(.07, .02, px); vec3 radial = normalize(vec3(vP.x, 0., vP.z) + 1e-4);
    m.base = mix(vec3(.235,.128,.066), vec3(.120,.057,.029), late*.8)*(.86 + .26*n1)*(1. + .05*turn*see); m.rough = .62; m.base *= 1. - .16*smoothstep(.97,1.,sin(r*3.06 + .4))*see;
    m.n = normalize(N + radial*(cos(r*46.)*.055 + chat*.03)*see); vec4 fb = vnoised(vec3(vP.x*3., vP.z*60., bd)); m.base *= 1. + (fb.x-.5)*.22*see;
    float seam = abs(fract((vP.z + 40.3)/5.9) - .5)*5.9; m.base *= 1. - .55*smoothstep(2.95 - .012 - px, 2.95, seam);
    if (vT.x > -1.) { vec4 l = texture2D(tPrint, vT); m.base *= 1. - .80*l.a*(.75 + .4*vnoise(q*9.)); m.ao *= 1. - .35*l.a; } // a number, struck with steel punches or burnt in
    m.gloss = .05;
  }
  #endif
  #ifdef S10
  if (sub == 10) { float w = vnoise(q*3.1); m.base *= .86 + .24*w; m.gloss = 1. - vK.y; polish = .08; } // paint
  #endif
  #ifdef S11
  if (sub == 11) { m.base = mix(vec3(.0060,.0026,.0014), vec3(.030,.013,.006), smoothstep(.75, 1., length(vG))); m.gloss = 1.3; Ng = normalize(N + vnoised(vec3(q.xz*1.1, uTime*.12)).ywz*vec3(1.,0.,1.)*.012); } // coffee
  #endif
  vec3 c = shadeCoats(m, cutIn, cutBy, vP, Ng, V) + extra + hoverLight(vP, Ng, V)*(sub == 7 ? .3 : 1.); // faint on paper: what is printed there has to stay readable under the pointer
  #ifdef PLACES // half out of the light
    vec3 o = toRoom(vP); c *= mix(.88, .42, smoothstep(10., -22., o.z))*mix(1., .48, smoothstep(17., 36., abs(o.x)));
  #endif
  gl_FragColor = vec4(c, 1.);
}`;

/** Pictures and moving numbers all of these share. */
export const work = {
  tText: { value: null }, //  the engraving (buckle.js)
  tWork: { value: null }, //  the scrolls on the silver (buckle.js)
  tPrint: { value: null }, // everything printed (print.js)
  uText: { value: new Vector4(0, 0.004, -1, 0) },
  uGaze: { value: new Vector4(0, 0, 0, 0) },
};
export const PLACES = 8,
  PARTS = 8;
export const places = { value: Array.from({ length: PLACES }, () => new Vector4()) };
export const parts = { value: Array.from({ length: PARTS }, () => new Matrix4()) };

/** @param {{ name: string, placed?: boolean, moving?: boolean }} o placed: positions come from `places`, moving: from `parts`; a vertex says by its number (`phase` in RoomKit) which one */
export function stuffMaterial(ctx, { name, placed = false, moving = false }) {
  return new ShaderMaterial({
    name,
    vertexShader: VS,
    fragmentShader: FS,
    defines: { ...(placed && { PLACES }), ...(moving && { PARTS }) },
    uniforms: {
      ...look,
      ...work,
      uPlace: places,
      uPart: parts,
      uTime: ctx.u.uTime,
      uNight: ctx.u.uNight,
      uLamp: ctx.u.uLamp,
      uHover: ctx.u.uHover,
      uHoverAmt: ctx.u.uHoverAmt,
    },
  });
}
/** Which substances these meshes are made of. To be said before the material is drawn for the first time. */
export function madeOf(material, ...meshes) {
  for (const {
    geometry: {
      attributes: { aK },
    },
  } of meshes)
    for (let i = 0; i < aK.count; i++) material.defines[`S${Math.round(aK.getX(i))}`] = 1;
}
