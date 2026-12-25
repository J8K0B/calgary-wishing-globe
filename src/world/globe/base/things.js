import { ShaderMaterial, Vector4 } from 'three';
import { GLSL_SHADE, look } from './shade.js';

// One material for every small thing on and around the base: brass, turned wood, felt, paper, glaze, slate, bamboo, hair.
// The substance is chosen per vertex (SUB in roomkit.js), so each merged mesh is one draw call. The program holds only the substances its meshes carry (S0, S1 ...).
const VS = /* glsl */ `
attribute vec4 aCol; attribute vec2 aG, aT; attribute vec3 aK;
varying vec3 vP, vN, vK, vQ; varying vec4 vC; varying vec2 vG, vT;
#ifdef PLACES
uniform vec4 uPlace[4];
#endif
void main(){
  vec3 q = position, n = normal; vQ = q;
  #ifdef PLACES // things on the desk stand where the screen has room for them
    vec4 at = uPlace[int(aK.z + .5)]; float c = cos(at.z), s = sin(at.z);
    q = vec3(q.x*c + q.z*s, q.y, -q.x*s + q.z*c)*at.w + vec3(at.x, 0., at.y); n = vec3(n.x*c + n.z*s, n.y, -n.x*s + n.z*c);
  #endif
  vec4 w = modelMatrix*vec4(q, 1.); vP = w.xyz; vN = mat3(modelMatrix)*n;
  vC = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vK = aK; vG = aG; vT = aT;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const FS = /* glsl */ `
${GLSL_SHADE}
varying vec3 vP, vN, vK, vQ; varying vec4 vC; varying vec2 vG, vT;
uniform sampler2D tText, tLabel; uniform vec4 uText; // reveal 0..1, world units per texel, where a glint runs, how bright
/** Light caught by fine scratches that all run along T: narrow along them, long across them. */
float brushed(vec3 T, vec3 S, vec3 N, vec3 V, vec3 L, float along, float across){ vec3 H = normalize(V + L); float a = dot(H,T)/along, b = dot(H,S)/across, c = max(dot(H,N), .2); return exp(-(a*a + b*b)/(c*c)) * smoothstep(0., .25, dot(N, L)); }
/** The engraving read between its texels: how far it is to the edge of the stroke, and the slope of that. A cubic spline, because near the glass one texel is many pixels wide, and flat texels would show as facets in the walls. */
vec3 graved(vec2 uv){
  ivec2 n = textureSize(tText, 0); vec2 p = uv*vec2(n) - .5, f = fract(p), g = 1. - f; ivec2 o = ivec2(floor(p)) - 1; vec3 s = vec3(0.);
  mat4 w = mat4(vec4(g.x*g.x*g.x, 4. - 3.*f.x*f.x*(2. - f.x), 4. - 3.*g.x*g.x*(2. - g.x), f.x*f.x*f.x)/6., vec4(-g.x*g.x, f.x*(3.*f.x - 4.), g.x*(4. - 3.*g.x), f.x*f.x)/2.,
    vec4(g.y*g.y*g.y, 4. - 3.*f.y*f.y*(2. - f.y), 4. - 3.*g.y*g.y*(2. - g.y), f.y*f.y*f.y)/6., vec4(-g.y*g.y, f.y*(3.*f.y - 4.), g.y*(4. - 3.*g.y), f.y*f.y)/2.); // weights along x, their slopes, along y, their slopes
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += texelFetch(tText, clamp(o + ivec2(i, j), ivec2(0), n - 1), 0).r*vec3(w[0][i]*w[2][j], w[1][i]*w[2][j], -w[0][i]*w[3][j]);
  return s;
}
/** The same, right down into the bottom of a cut. No grid of texels can hold the sharp line where its two walls meet: read there, a slanted one is a row of beads.
 *  So a place near that line climbs up its own wall to where the slope is clean, and the depth is carried on from there: a distance grows evenly.
 *  It never climbs right up to the rim: where the metal ends in a point, inside an A, the wall is a fan spread round that point, and close to it no slope is clean. */
vec3 carved(vec2 uv, vec2 e){
  vec3 c = graved(uv); vec2 at = vec2(0.); // at: how far it has climbed, in texels
  for (int i = 0; i < 2 && c.x > 0. && dot(c.yz, c.yz) < .99; i++) { at -= c.yz/max(length(c.yz), 1e-4)*min(1.5, c.x*.6); c = graved(uv + vec2(at.x, -at.y)*e); }
  return vec3(c.x - dot(at, c.yz/max(length(c.yz), 1e-4)), c.yz);
}
void main(){
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N;
  vec3 dx = dFdx(vP), dy = dFdy(vP); float px = max(length(dx), length(dy)), sd = vK.z;
  int sub = int(vK.x + .5); vec3 q = vQ;
  Coat m = Coat(vC.rgb, 0., vK.y, N, 0., vC.a), cutIn = m; vec3 Ng = N, extra = vec3(0.); float cutBy = 0.; // how much of this pixel is the wall of an engraved stroke
  #ifdef S0
  if (sub == 0) { // brass: cast, filed, brushed along its length, handled for years
    vec3 T = normalize(vec3(N.z, 0., -N.x) + vec3(1e-4,0.,0.)), S = cross(N, T);
    float n1 = fbm2(q*1.7 + 4.), n2 = vnoise(q*9. + 7.), fine = smoothstep(.012, .003, px)*smoothstep(.55, .85, abs(dot(N, normalize(vec3(vP.x, 0., vP.z))))); // only the broad faces were brushed
    vec4 br = vnoised(vec3(vG.x*5., vG.y*260., 3.)); float open = vC.a;
    float plain = 1., spot = smoothstep(.62, .80, vnoise(q*vec3(3.1,4.3,3.1) + 11.))*vnoise(q*21.); float tarnish = smoothstep(.34, .95, n1*.62 + n2*.22 + spot*.30 + (1.-open)*.85);
    m.metal = 1.; m.base = mix(BRASS, vec3(.42,.24,.10), tarnish*.85); m.base = mix(m.base, m.base*vec3(.75,1.,.92), smoothstep(.62,.9,n2)*tarnish*.5);
    m.rough = vK.y + .16*tarnish + (br.x-.5)*.14*fine;
    m.n = normalize(N + S*(br.z*.0011*fine) + (vnoised(q*5.).yzw)*.0035); m.ao = mix(.35, 1., open);
    if (vT.x > -1.) { // the engraved name
      vec2 uv = vec2(vT.x, 1. - vT.y); float ts = uText.y; vec2 e = 1./vec2(textureSize(tText, 0));
      vec2 duv = vec2(length(vec2(dFdx(uv.x), dFdy(uv.x))), length(vec2(dFdx(uv.y), dFdy(uv.y)))); float tpp = max(duv.x/e.x, duv.y/e.y); // texels under one pixel
      vec4 s = texture2D(tText, uv); float cut = step(uv.x, uText.x*1.04 - .02) * smoothstep(0., .02, uText.x); vec2 g = vec2(0.);
      if (tpp < 1.2) { vec3 c = carved(uv, e); s.r = c.x; g = c.yz; } // from further away the texture's own softness will do
      float cov = (tpp > 1.2 ? sat(s.g*1.25) : smoothstep(-tpp*.6, tpp*.6, s.r))*cut;
      if (cov > .003) {
        if (tpp >= 1.2) g = vec2(texture2D(tText, uv + vec2(e.x,0.)).r - texture2D(tText, uv - vec2(e.x,0.)).r, texture2D(tText, uv - vec2(0.,e.y)).r - texture2D(tText, uv + vec2(0.,e.y)).r)*.5;
        float near = smoothstep(2.6, .9, tpp), deep = sat(s.r*ts*16.); g /= max(length(g), tpp < 1.2 ? .03 : .35);
        vec3 wall = normalize(N + (T*g.x + S*g.y)*1.05); // V-groove: one side meets the light, the other its own shadow
        vec3 inside = mix(vec3(.62,.37,.13), vec3(.050,.026,.012), smoothstep(.10, .85, deep)); // old polish and soot in the bottom of the cut
        // A pixel on the edge sees the face and the wall. Their lights are mixed, never their normals: halfway between them lies a normal that nothing here has, and it would catch the lamp in a row of white dots.
        cutIn = Coat(inside, 1., .34, wall, 0., m.ao*(.85 - .45*deep)); cutBy = cov*near;
        float ink = cov - cutBy; m.rough = mix(m.rough, .34, ink); m.base = mix(m.base, vec3(.055,.028,.013), ink); m.ao *= mix(1., .62, ink); // from the desk it is only writing
      }
      float burr = smoothstep(-2.6, -1.2, s.r)*smoothstep(0., -.6, s.r)*cut*smoothstep(1.2,.4,tpp); m.base = mix(m.base, vec3(1.,.80,.42), burr*.8); m.rough -= .08*burr;
      float far = (uv.x - uText.z)*9., run = exp(-far*far)*uText.w; extra += GOLD*run*(.10 + .55*cov);
      plain = 1. - .85*cov;
    }
    vec3 lamp = transpose(uRoom)*normalize(uLampPos - toRoom(vP)), pane = transpose(uRoom)*vec3(-.52,.60,.61), win = uWindowCol*(.36/(dot(uWindowCol, vec3(.3,.59,.11)) + .12)); // by day the eye has long got used to the window
    vec3 skin = mix(m.base*m.ao, cutIn.base*cutIn.ao, cutBy);
    extra += skin*plain*(.9 + .5*fine*(br.x - .5))*(uLampCol*uLampK*.95*brushed(T, S, N, V, lamp, .22, .75) + win*brushed(T, S, N, V, pane, .17, .8));
    if (vP.z < 0.) extra += skin*(uLampCol*uLampK*.26 + win*.8)*brushed(T, S, N, V, normalize(lamp*.4 + pane), .8, .95); // the key is worn round by fingers: its light is wide and soft
  }
  #endif
  #ifdef S1
  if (sub == 1) { // the turned board underneath, never lacquered
    float r = length(vP.xz), a = atan(vP.z, vP.x), bd = floor((vP.z + 40.3)/5.9);
    float n1 = vnoise(vec3(vP.x*.10, vP.z*.7, bd*7.)), wood = fract(vP.z*1.15 + n1*7. + hash11(bd)*4.), late = smoothstep(.3,.9,wood)*smoothstep(1.,.94,wood);
    float turn = sin(r*46. + vnoise(vec3(a*2., r*2., 1.))*1.6), chat = sin(a*150. + r*9.)*smoothstep(.55,.8,vnoise(vec3(r*1.4, a*.7, 5.)));
    float see = smoothstep(.07, .02, px); vec3 radial = normalize(vec3(vP.x, 0., vP.z) + 1e-4);
    m.base = mix(vec3(.47,.325,.180), vec3(.31,.185,.088), late*.75)*(.86 + .26*n1)*(1. + .05*turn*see); m.rough = .62;
    m.base *= 1. - .40*smoothstep(6.9, 8.4, r); m.base *= 1. - .16*smoothstep(.97,1.,sin(r*3.06 + .4))*see;
    m.n = normalize(N + radial*(cos(r*46.)*.055 + chat*.03)*see);
    vec4 fb = vnoised(vec3(vP.x*3., vP.z*60., bd)); m.base *= 1. + (fb.x-.5)*.22*see;
    float seam = abs(fract((vP.z + 40.3)/5.9) - .5)*5.9; m.base *= 1. - .55*smoothstep(2.95 - .012 - px, 2.95, seam);
    float hole = smoothstep(.055 + px, .055 - px, r); // where the centre of the lathe held it
    vec2 h = vP.xz - vec2(0., -5.45); float ha = atan(h.y, h.x), k = round(ha/1.25664)*1.25664; float hd = min(length(h - .56*vec2(cos(k), sin(k))) - .21, length(h) - .15); // holes for the music, set like a plum blossom
    hole = max(hole, smoothstep(px, -px, hd)); m.base = mix(m.base, vec3(.004,.003,.0025), hole); m.base *= 1. + .5*smoothstep(.05+px, 0., abs(hd - .03))*(1.-hole);
    m.gloss = .05;
  }
  #endif
  #ifdef S2
  if (sub == 2) { // felt
    vec4 f = vnoised(q*vec3(38.,38.,38.)), f2 = vnoised(q*95.); float rim = pow(1. - sat(dot(N,V)), 2.5);
    m.base *= .75 + .5*f.x; m.base += vC.rgb*rim*.9; m.n = normalize(N + (f.yzw*.012 + f2.yzw*.006)*smoothstep(.04,.01,px)); m.rough = 1.;
  }
  #endif
  #if defined S3 || defined S13
  if (sub == 3 || sub == 13) { // paper, plain or printed
    float f = vnoise(vec3(q.x*9.+q.z*5., q.z*34., 3.))*vnoise(vec3(q.x*41., q.z*8.+q.x*11., 9.));
    if (vT.x > -1.) { vec3 l = texture2D(tLabel, vT).rgb; m.base = sub == 13 ? l : m.base*l; }
    m.base *= .92 + .22*f; vec4 fb = vnoised(q*26.); m.n = normalize(N + fb.yzw*.004*smoothstep(.03,.01,px)); m.rough = .95;
    m.base *= 1. - .05*vnoise(q*2.3);
  }
  #endif
  #ifdef S4
  if (sub == 4) { // Hagi glaze: soft, warm, finely crazed; a crack mended with gold
    float a = atan(q.x, q.z), n1 = fbm2(q*.55), n2 = vnoise(q*2.6); vec3 w = worley(q*2.1); float craze = smoothstep(.055, .0, w.y - w.x)*smoothstep(.09,.03,px);
    m.base = mix(vec3(.50,.335,.235), vec3(.62,.53,.45), smoothstep(.30,.72,n1 + q.y*.03)); m.base *= 1. - .35*craze; m.base = mix(m.base, vec3(.42,.20,.13), smoothstep(.62,.8,n2)*.35);
    m.gloss = .8; m.n = normalize(N + (vnoised(q*1.1).yzw)*.03);
    float bare = smoothstep(.95, .70, q.y + (n2-.5)*.5 + max(0., 3.4 - length(q.xz))*0.); if (vC.a < .55) bare = 0.; // the glaze stops short of the foot
    m.base = mix(m.base, vec3(.33,.165,.095), bare); m.gloss *= 1.-bare;
    float c1 = abs(a - .55 - .16*sin(q.y*1.3) - .05*sin(q.y*4.1))*length(q.xz), c2 = max(abs(q.y - 3.3 - (a-.55)*1.7 - .12*sin(a*9.)) , step(a, .55)*9. + step(1.75, a)*9.);
    float seam = smoothstep(.095, .06, min(c1 + step(q.y, 1.1)*9., c2)); m.base = mix(m.base, GOLD, seam); m.metal = seam; m.rough = mix(m.rough, .28, seam); m.gloss *= 1.-seam;
    m.ao = vC.a;
  }
  #endif
  #ifdef S5
  if (sub == 5) { // slate, polished by years of grinding ink
    float n1 = fbm2(q*.9), n2 = vnoise(q*7.); m.base = vec3(.050,.051,.058)*(.7 + .7*n1); m.gloss = .45 + .4*n1; m.n = normalize(N + vnoised(q*6.).yzw*.006); m.rough = .5; m.base += .012*smoothstep(.7,.8,n2);
  }
  #endif
  #ifdef S6
  if (sub == 6) { // bamboo
    vec4 f = vnoised(vec3(vG.x*.8, vG.y*26., sd)); m.base *= (.82 + .32*f.x)*mix(vec3(.50,.34,.20), vec3(.74,.55,.36), f.x); m.gloss = .55; float nd = abs(fract(vG.x*.145 + .28) - .5); m.base *= 1. - .45*smoothstep(.492,.4985,nd); m.n = normalize(N + vec3(0.,f.z*.0012,0.));
  }
  #endif
  #ifdef S7
  if (sub == 7) { // the hair of the brush, dark where the ink has been
    vec4 f = vnoised(vec3(vG.x*1.3, vG.y*30., 2.)); m.base *= .72 + .5*f.x; m.rough = .7; m.gloss = .12; m.n = normalize(N + vec3(f.z*.006, f.y*.01, f.z*.004));
  }
  #endif
  #ifdef S8
  if (sub == 8) { // seal paste: thick and a little uneven
    m.base *= .75 + .5*vnoise(q*9.); m.gloss = .25; m.n = normalize(N + vnoised(q*14.).yzw*.01);
  }
  #endif
  #ifdef S9
  if (sub == 9) { m.gloss = 1.; m.rough = .4; }
  #endif
  #ifdef S10
  if (sub == 10) { m.metal = 1.; m.base = GOLD*(.8+.3*vnoise(q*7.)); m.rough = .3; }
  #endif
  #ifdef S11
  if (sub == 11) { m.base = vec3(.0022,.0022,.003); m.gloss = 1.6; } // wet ink
  #endif
  #ifdef S12
  if (sub == 12) { // porcelain, blue under the glaze, snow left white
    float a = atan(q.x, q.z), h = q.y + .22*sin(a*5.+1.) + .14*sin(a*11.); m.base = mix(vec3(.028,.075,.20)*(.7 + .7*vnoise(vec3(a*3., q.y*1.2, 2.))), vec3(.70,.72,.72), smoothstep(-.06, .10, h - 1.02)); m.gloss = 1.;
  }
  #endif
  vec3 c = shadeCoats(m, cutIn, cutBy, vP, Ng, V) + extra + hoverLight(vP, Ng, V);
  #ifdef PLACES // half out of the light
    vec3 o = toRoom(vP); c *= mix(.80, .28, smoothstep(8., -20., o.z))*mix(1., .36, smoothstep(17., 34., abs(o.x)));
  #endif
  gl_FragColor = vec4(c, 1.);
}`;

export const text = { tText: { value: null }, tLabel: { value: null }, uText: { value: new Vector4(0, 0.005, -1, 0) } };
export const places = { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] };
/** @param {{ name: string, placed?: boolean }} o placed: positions come from `places`, one per thing (its `phase` is the index) */
export function thingsMaterial(ctx, { name, placed = false }) {
  return new ShaderMaterial({
    name,
    vertexShader: VS,
    fragmentShader: FS,
    defines: placed ? { PLACES: 1 } : {},
    uniforms: {
      ...look,
      ...text,
      uPlace: places,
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
