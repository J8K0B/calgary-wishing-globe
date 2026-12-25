// How the ground looks: one program for the snow field and for the paving (uStone picks the branch).
//
// Slopes: the land is a height field, so ripples, prints and the lips of bare patches are added to the normal as
// exact slopes (n.xz / n.y). Nothing here is differentiated on screen, which keeps macro views smooth.
import { TILE, SLOPE } from './ripples.js';

export const vertexPars = 'in vec4 aG0, aG1; in vec2 aWay; out vec4 vG0, vG1; out vec2 vWay;';
export const vertexWorld = 'vG0 = aG0; vG1 = aG1; vWay = aWay;';

export const fragPars = /* glsl */ `
in vec4 vG0, vG1; in vec2 vWay;
uniform sampler2D tRipple; uniform float uStone;
const vec2 WIND = vec2(.8211, .5708), LEE = vec2(-.5708, .8211);
/** slope (xy) and height (z) of the wind relief; k: tiles per unit */
vec3 windRelief(vec2 xz, float k){
  vec4 r = texture(tRipple, vec2(dot(xz, WIND), dot(xz, LEE)) * k);
  vec2 g = (r.xy*2. - 1.) * ${SLOPE.toFixed(2)};
  return vec3(g.x*WIND + g.y*LEE, r.z);
}
/** Noise on a turned lattice, so that no edge follows the axes: x value, yz slope in the world. f: cells per unit, t: cos and sin of the turn */
vec3 turned(vec2 x, float f, vec2 t, float z){
  vec4 k = vnoised(vec3((x.x*t.x - x.y*t.y)*f, (x.x*t.y + x.y*t.x)*f, z));
  return vec3(k.x, f*(k.y*t.x + k.z*t.y), f*(k.z*t.x - k.y*t.y));
}
const vec2 T1 = vec2(.7986, .6018), T2 = vec2(.3420, .9397), T3 = vec2(-.5299, .8480);
/** Rounded pebbles: slope xy, z id, w 0 in the gaps .. 1 on top */
vec4 pebbles(vec2 p){
  vec2 i = floor(p), f = p - i; float d1 = 9., d2 = 9., id = 0.; vec2 rv = vec2(0.);
  for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
    vec2 g = vec2(x, y), h = hash22(i + g), r = g + .15 + h*.7 - f; r *= 1. + .5*vec2(h.y - .5, .5 - h.y); float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; rv = r; id = h.x; } else d2 = min(d2, d);
  }
  float gap = smoothstep(.02, .30, sqrt(d2) - sqrt(d1));
  return vec4(rv*1.7*gap, id, gap*(1. - .5*d1));
}
/** What someone or something has pressed into the snow. x: 0..1 how deep, yz: slope of the dent with its raised lip, w: shade cast by the wall toward the light
    sole: 0..1 where the weight itself stood, the teeth of a sandal or the ball and heel of a foot, not all that its outline covers */
vec4 prints(vec2 xz, out float sole){
  const float T = 1./2048., S = 1.35*T, D = .024, WORLD = S*2.*2.*MAP_HALF;
  vec2 uv = planUv(xz);
  float c = texture(uSnowMap, uv).g, e = texture(uSnowMap, uv+vec2(S,0.)).g, w = texture(uSnowMap, uv-vec2(S,0.)).g, u = texture(uSnowMap, uv+vec2(0.,S)).g, d = texture(uSnowMap, uv-vec2(0.,S)).g;
  float g = (c*2. + e + w + u + d)/6.; sole = smoothstep(.25, .75, c*1.6 - (e + w + u + d)*.15);
  if (g < .003) return vec4(0.);
  vec2 dg = vec2(e - w, u - d)/WORLD;
  // height over depth: up to a soft lip first, then down
  float t = clamp((g - .16)/.84, 0., 1.), fall = -D*6.*t*(1. - t)/.84, lip = .0065*(g < .3 ? cos(g/.3*3.14159)*3.14159/.3*.5 : 0.);
  vec2 L = uSunDir.xz/max(length(uSunDir.xz), .05); float rise = uSunDir.y/max(length(uSunDir.xz), .05), sh = 0.;
  for (int i=1; i<=3; i++) { float s = float(i)*.0125; float wall = c - textureLod(uSnowMap, uv + L*s/(2.*MAP_HALF), 0.).g; sh = max(sh, smoothstep(0., .45, wall - s*rise/D)); }
  return vec4(smoothstep(.12, .9, g), dg*(fall + lip), sh);
}
`;

export const surface = /* glsl */ `
vec3 gTint = vec3(1.);
vec2 xz = p.xz, sl = vec2(0.);
vec4 plan = texture(uSnowMap, planUv(xz));
float fresh = plan.r - .6, cover = uSnowCover - .75;
float sole = 0.; vec4 dent = gPx < .045 ? prints(xz, sole) : vec4(0.);
{ float near = 1. - smoothstep(.018, .045, gPx); dent *= near; sole *= near; }
if (uStone > .5) {
  // ---- a paving stone: split granite, dressed with a point chisel, then walked on for centuries
  float edge = vG0.x, id = vG0.y, worn = vG0.z, kerb = smoothstep(.6, .9, vG0.w), W = abs(vWay.x);
  float ca = cos(id*41.), sa = sin(id*41.); vec2 uv = mat2(ca, sa, -sa, ca)*xz;
  float big = fbm2(vec3(xz*3.1 + id*19., id*7.)), fine = lodf(.013), grit = lodf(.0042);
  vec3 pt = ODD*p; vec4 gd = vnoised(pt*92.), fd = vnoised(pt*310.);
  vec3 stone = mix(mix(vec3(.285,.290,.295), vec3(.400,.380,.345), id), vec3(.325,.300,.290), smoothstep(.6, 1., fract(id*7.3)));
  stone *= (.66 + .62*big) * mix(1., .72 + .5*gd.x, .8*fine) * mix(1., 1. - .40*smoothstep(.70,.82,fd.x) + .30*smoothstep(.74,.86,1.-fd.x), grit);
  // chisel strokes: short grooves in rows, their direction set stone by stone
  vec4 ch = vnoised(vec3(uv.x*26., uv.y*104., id*37.)); float cut = lodf(.010)*(1. - .55*worn), grv = smoothstep(.56, .82, ch.x);
  stone *= 1. - .30*grv*cut;
  vec2 cs = vec2(ch.y*26., ch.z*104.)*step(.56, ch.x)*step(ch.x, .82)*(-.0021*cut*3.8); s.dq += vec3(ca*cs.x - sa*cs.y, 0., sa*cs.x + ca*cs.y);
  s.dq += (gd.yzw*(.0016*92.*fine) + fd.yzw*(.0005*310.*grit))*ODD; s.height = .003*big;
  // lichen: crusted rosettes, pale grey-green with a few in ochre, fewer where feet pass
  vec2 lp = xz*8.5 + id*3.; vec2 li = floor(lp), lf = lp - li; float best = 0., tone = 0.;
  for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) { vec2 gg = vec2(x,y), h = hash22(li + gg + 7.); if (h.x > .52 - .22*worn - .1*kerb && worn*.8 + h.y > .55) continue; float r = length(gg + .2 + h*.6 - lf) + (vnoise(vec3(xz*58., h.x*9.)) - .5)*.22, a = smoothstep(.30 + .28*h.y, .10 + .2*h.y, r); if (a > best) { best = a; tone = fract(h.x*17.); } }
  vec3 crust = mix(vec3(.335,.365,.290), vec3(.43,.31,.10), step(.74, tone)) * (.70 + .55*vnoise(vec3(xz*150., 2.)));
  stone = mix(stone, crust, best*.72*(1. - .5*worn));
  // moss and dirt in the joints, a polish where everyone walks
  float rim = 1. - smoothstep(.0, .42, edge + (vnoise(vec3(xz*30., 4.)) - .5)*.22);
  stone = mix(stone, mix(vec3(.085,.095,.055), vec3(.085,.074,.060), big), rim*.60);
  stone *= 1. - .16*worn; // damp and dark down the middle
  s.albedo = stone; s.rough = mix(.92, .60, worn*(1. - rim)*.8); s.ao = mix(.38, 1., smoothstep(0., .34, edge)); s.snowable = 0.;
  // what is left of the snow after the broom: along the sides, in the joints, in every hollow
  float nA = turned(xz, 3.3, T1, 9.).x, nB = turned(xz, 17., T2, 5.).x, nC = turned(xz, 61., T3, 6.).x; // each octave turned its own way, or the bare patches come out square like tiles
  float need = .74*smoothstep(.16, .47, W) + .46*kerb + rim*.24 - .22*worn + cover*1.35 - nA*.66 - nB*.32 - (nC - .5)*.10;
  need -= sole*1.1; // a wooden sandal goes through where its two teeth stood, two bars side by side as in the old poem. The loose snow of the map says nothing here: it is gone under all of the board, which would look like a small tile
  float lay = smoothstep(-.02, .13, need) * smoothstep(.42, .80, n.y) * openSky(p, .05);
  s.snow = lay; s.albedo = mix(s.albedo, vec3(.62,.68,.76), .20*smoothstep(-.35, .0, need)*nB); // a breath of frost ahead of it
  gTint = mix(vec3(1.), mix(vec3(.80,.87,.97), vec3(1.), smoothstep(.0,.3,need)), lay);
} else {
  // ---- the snow field
  float hollow = (vG0.x - .5)*2., rip = vG0.y, thin = vG0.z, tread = vG0.w, court = vG1.x, shore = vG1.y, W = abs(vWay.x), cutaway = vG1.w, bed = 1. - smoothstep(.46, .50, W);
  dent *= 1. - bed; fresh *= 1. - bed; // a foot on the paving spans the joints
  vec3 r1 = windRelief(xz, ${(1 / TILE).toFixed(5)}), r2 = windRelief(vec2(xz.y, -xz.x)*.94 + 3.7, ${(1 / (TILE * 4.1)).toFixed(5)});
  float field = rip*(1. - tread)*smoothstep(.28, .72, vnoise(vec3(xz*.85, 21.))); // wind works the snow here and there, never everywhere
  sl = r1.xy*(.25 + 1.15*field)*mix(.55, 1., lodf(.045)) + r2.xy*(.55 + .5*field); // and from farther off it reads as a breath, not as a pattern
  if (tread > .02) { vec3 k1 = turned(xz, 15., T2, 3.), k2 = turned(xz, 37., T1, 8.); sl += (k1.yz*.0065 + k2.yz*(.0016*lodf(.03)))*tread; }
  sl += dent.yz;
  // thin places: scoured by wind, trodden, or swept
  vec3 dA = turned(xz, 3.7, T1, 2.), dB = turned(xz, 15.5, T2, 5.), dC = turned(xz, 52., T3, 7.); float hair = lodf(.03);
  float need = thin*1.62 - dA.x*.74 - dB.x*.36 - (dC.x - .5)*.12*hair - .17 - cover*.62 - fresh*.45 + dent.x*.34*smoothstep(.34, .60, thin);
  float k = clamp(need/.11, 0., 1.), bare = k*k*(3. - 2.*k)*(1. - cutaway);
  if (bare > .002) {
    vec2 up = -(dA.yz*.74 + dB.yz*.36 + dC.yz*(.12*hair)); sl -= up*(6.*k*(1. - k)/.11*.0125); // the broken edge of the snow
    float e1 = fbm2(vec3(xz*4.6, 1.)), e2 = vnoise(vec3(xz*47., 3.)), fr = vnoise(vec3(xz*120., 4.));
    vec3 soil = mix(vec3(.078,.058,.043), vec3(.150,.112,.080), e1)*(.62 + .62*e2);
    vec2 bs = vec2(0.);
    // grass pressed flat by last month's snow: most of it combed down the wind, tangled with blades that fell across
    vec2 w1 = vnoised(vec3(xz*3.3, 6.)).yz*.012, cross2 = vec2(T2.y, -T2.x); vec2 ga = vec2(dot(xz, WIND), dot(xz + w1, LEE)), gb = vec2(dot(xz, T2), dot(xz - w1, cross2));
    vec4 g1 = vnoised(vec3(ga*vec2(15., 128.), 2.)), g2 = vnoised(vec3(gb*vec2(19., 150.), 5.)); float over = smoothstep(.47, .53, g2.x*.55 + vnoise(vec3(xz*21., 13.))*.45);
    vec4 gr = mix(g1, g2, over); float grassy = smoothstep(.22, .46, e1 + .2*(1. - court))*(1. - court), blade = lodf(.013);
    vec3 straw = mix(vec3(.265,.205,.108), vec3(.52,.425,.250), gr.x); soil = mix(soil, straw*(.50 + .85*mix(.5, gr.x, blade))*mix(1., .80, over), grassy*.88);
    bs += mix((WIND*g1.y*15. + LEE*g1.z*128.), (T2*g2.y*19. + cross2*g2.z*150.), over)*.0012*blade*grassy;
    float stony = court*smoothstep(.42, .55, W + (dB.x - .5)*.25) + smoothstep(.25, .6, shore)*.8; // gravel in the court, shingle on the shore
    if (stony > .02) {
      vec4 pb = pebbles(xz*47.), pc = pebbles(xz*101. + 9.); float a1 = lodf(.021), a2 = lodf(.0095);
      vec3 col = mix(vec3(.20,.205,.21), vec3(.43,.41,.37), pb.z)*mix(1., .30 + .78*pb.w, a1); col = mix(col, mix(vec3(.17), vec3(.36,.345,.32), pc.z)*(.35 + .7*pc.w), (1. - pb.w)*.7*a2);
      col *= .78 + .3*fr; soil = mix(soil, col, stony); bs = mix(bs, -pb.xy*.75*a1 - pc.xy*(1. - pb.w)*.5*a2, stony);
    }
    soil = mix(soil, mix(vec3(.052,.046,.036), vec3(.070,.075,.038), e2)*(.7 + .6*fr), bed);
    float hoar = mix(.24, smoothstep(.50, .84, vnoise(vec3(xz*85., 11.)))*.40 + .14, lodf(.02)) + .16*grassy*(1. - k*k); // hoar frost on every crumb, thickest at the edge
    soil = mix(soil, vec3(.66,.72,.80), hoar*(1. - bed*.6));
    s.albedo = soil; s.rough = .95; sl = mix(sl, r2.xy*.5 + bs, bare); s.ao = mix(1., .72, bare);
  }
  s.snowable = 0.; s.snow = 1. - bare;
  // the land dips in its hollows and in the lee of every ripple
  float dip = clamp(hollow*.9 + (.42 - r1.z)*.38*field + (.35 - r2.z)*.30, -1., 1.);
  gTint = snowDepth(dip*(1. - bare), tread*(1. - bare));
  gTint *= mix(vec3(1.), vec3(.58,.71,.93), dent.x*.75) * mix(vec3(1.), vec3(.52,.65,.90), dent.w*.7);
  gTint *= mix(vec3(1.), vec3(.90,.95,1.), smoothstep(.02, .10, need + .10)*(1. - bare)); // snow gets glassy as it thins
  if (cutaway > .5) { // seen through the glass: a winter's worth of layers
    float d = vG1.z*1.25, an = atan(p.x, p.z), y = d + .035*fbm(vec2(an*11., 2.)) + .012*vnoise(vec2(an*60., 5.));
    float lens = smoothstep(.012, .0, abs(fract(y*5.2) - .5)/5.2 - .004)*(.4 + .6*vnoise(vec2(an*24., floor(y*5.2)*7.)));
    gTint = mix(vec3(1.02), vec3(.40,.56,.82), smoothstep(.0, .85, d)) * mix(vec3(1.), vec3(.72,.86,1.), lens*.55);
    sl = vec2(0.);
  }
  if (cutaway < .5) n = normalize(vec3(n.x/n.y - sl.x, 1., n.z/n.y - sl.y));
}
`;
export const final = 'outgoingLight *= gTint;';
