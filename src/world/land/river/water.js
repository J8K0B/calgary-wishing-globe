// How the rivers look: dark water on its way, the broken edge, clear black ice with cracks and bubbles in it, white ice, drifted snow,
// and plates that go with the current.
import { fragPars as groundPars } from '../ground/surface.js';
import { TILE } from '../ground/ripples.js';
import { WATER } from '../../../core/layout.js';
import { BOX, CRACK_RANGE, DRAFT, HOLD, STREAM, TEXEL, WAY } from './ice.js';
import { WIPE } from './window.js';

const f = (x, n = 3) => x.toFixed(n);
/** How many corners a crack may have that runs away from a knock. */
export const RUN = 14;

export const vertexPars = /* glsl */ `
in vec4 aL, aFlow; out vec4 vL, vFlow; uniform vec4 uStream[${STREAM}]; uniform float uDrift;
/** The middle of the stream (xy) and the room to both sides of it (z), t 0 at the tip of the open water .. 1 under the glass. */
vec3 streamAt(float t){
  float g = clamp(t, 0., .99999)*${STREAM - 1}., i = floor(g); g -= i; int k = int(i);
  vec3 a = uStream[max(k - 1, 0)].xyz, b = uStream[k].xyz, c = uStream[k + 1].xyz, d = uStream[min(k + 2, ${STREAM - 1})].xyz;
  return .5*(2.*b + (c - a)*g + (2.*a - 5.*b + 4.*c - d)*g*g + (3.*b - a - 3.*c + d)*g*g*g);
}`;
export const vertexWorld = /* glsl */ `
vL = aL; vFlow = aFlow;
if (aFlow.w > 5.) { // a plate on its way: it comes out from under the ice at the tip and goes down at the glass
  float t = fract(aFlow.x + uDrift), seed = aFlow.w - 10.; vec3 m = streamAt(t), m2 = streamAt(t + .012);
  vec2 d = normalize(m2.xy - m.xy + 1e-5), side = vec2(-d.y, d.x);
  float turn = aFlow.z + (seed - .5)*7.*t + .12*sin(uTime*.11 + seed*40.), c = cos(turn), sn = sin(turn), gone = max(smoothstep(.035, .0, t), smoothstep(.965, 1., t));
  vec2 l = vec2(position.x*c + position.z*sn, position.z*c - position.x*sn), h = m.xy + side*aFlow.y*max(m.z - .05, 0.);
  wp = vec3(h.x + l.x, ${f(WATER - DRAFT + HOLD, 4)} + position.y + .0012*sin(uTime*.7 + seed*30.) - .05*gone, h.y + l.y);
  wn = vec3(wn.x*c + wn.z*sn, wn.y, wn.z*c - wn.x*sn);
}`;

const relief = groundPars.slice(groundPars.indexOf('const vec2 WIND'), groundPars.indexOf('/** What someone or something'));
export const fragPars = /* glsl */ `
in vec4 vL, vFlow;
uniform sampler2D tMirror, tCrack, tPlate, tRipple, tWipe, tSkate; uniform mat4 uMirror; uniform vec4 uMirrorRect; uniform float uMirrorOn, uFar; uniform vec2 uSquash; uniform float uDeep;
uniform vec4 uWin; uniform float uWinSee; uniform vec4 uDrops[4]; uniform vec4 uSing; uniform vec4 uBelow[4]; uniform vec4 uBelowCol[4];
uniform vec4 uRun[${RUN}]; uniform vec4 uRunBox; uniform vec2 uRunT;
${relief}
vec2 iceUv(vec2 xz){ return (xz - vec2(${f(BOX.x, 2)}, ${f(BOX.z, 2)}))/vec2(${f(BOX.w, 2)}, ${f(BOX.d, 2)}); }
/** Distance to the nearest crack: exact close to it, because the way there is interpolated instead of the distance. Halfway between two cracks the ways cancel out, which would look
    like a third: there the plain distance knows better, for on a crack it is never more than half a texel. */
vec2 wayTo(vec4 c){ return (c.rg*255. - 128.)*${f(WAY / 127, 8)}; }
float crackAt(vec4 c, float texel){ float far = c.b*${f(CRACK_RANGE, 2)}; return mix(length(wayTo(c)), far, smoothstep(.50*texel, .80*texel, far)); }
/** The mirrored world at p on the water, pushed aside by the slope of the surface. blur: mip bias. a: 0 where the picture ends */
vec4 mirrorAt(vec3 p, vec3 v, vec2 slope, float blur){
  vec2 d = normalize(v.xz + 1e-5), side = vec2(-d.y, d.x);
  vec2 push = d*(dot(slope, d)*5./max(v.y, .2)) + side*(dot(slope, side)*5.); // reflections stretch along the line of sight
  vec4 h = uMirror * vec4(p.x + push.x, p.y, p.z + push.y, 1.);
  vec2 u = h.xy/h.w, e = min(u, 1. - u);
  return vec4(texture(tMirror, clamp(u, .006, .994)*uMirrorRect.xy, blur).rgb, smoothstep(-.03, .02, min(e.x, e.y)));
}
/** How much frost lies on the clear ice. Read softly (cubic, in four taps), or the dots of the picture show along every stroke of a finger. */
float wipeAt(vec2 uv){
  vec2 N = vec2(${WIPE.w}., ${WIPE.h}.), p = uv*N - .5, i = floor(p), f = p - i, e = 1. - f, w1 = (4. - 6.*f*f + 3.*f*f*f)/6., g0 = e*e*e/6. + w1, g1 = 1. - g0;
  vec2 a = (i - .5 + w1/g0)/N, b = (i + 1.5 + f*f*f/6./g1)/N;
  return mix(mix(texture(tWipe, b).r, texture(tWipe, vec2(a.x, b.y)).r, g0.x), mix(texture(tWipe, vec2(b.x, a.y)).r, texture(tWipe, a).r, g0.x), g0.y);
}
/** Rings spreading from (x, z) since time t. */
vec2 rings(vec2 xz, vec2 at, float age, float power, float k, float speed){
  vec2 d = xz - at; float r = length(d), front = r - age*speed; if (age < 0. || front > .02 || power < .001) return vec2(0.);
  float env = smoothstep(.02, -.01, front) * exp(front*7.) * exp(-age*1.1) * smoothstep(0., .02, r);
  return d/max(r, 1e-3) * cos(front*k) * env * power;
}
/** The slope of the water. flow: the place along (x) and across (y) the river, and the way it runs (zw): what the bed pushes up is drawn out along the current and goes with it. */
vec2 waterSlope(vec2 xz, vec4 flow, float px, float rim){
  float w = uWind.w + uShake*2.5, t = uTime; vec2 d = uWind.xz, T = normalize(flow.zw), N = vec2(-T.y, T.x);
  float run = .30 + .70*smoothstep(.0, .22, rim); // it drags along the ice
  vec4 a = vnoised(vec3((flow.x - t*.045)*1.3, flow.y*2.9, t*.035)), b = vnoised(vec3((flow.x - t*.055)*3.7 + 5., flow.y*9.5, t*.08));
  vec2 s = (T*(a.y*1.3) + N*(a.z*2.9))*.0021 + (T*(b.y*3.7) + N*(b.z*9.5))*(.00062*(1. - smoothstep(.3, 1.1, px/.10)));
  s *= (.75 + .5*w)*run;
  // a boil here and there: water that comes up from below and spreads out flat
  { vec2 g = vec2(flow.x - t*.045, flow.y)*vec2(1.1, 1.5), id = floor(g); vec2 h = hash22(id + 11.); float ph = fract(t/(13. + 9.*h.x) + h.y); vec2 c = g - id - .3 - .4*h; float r = length(c);
    if (h.x > .45) s += (T*c.x + N*c.y)/max(r, .02)*smoothstep(.36, .0, abs(r - .34*sqrt(ph)))*(.0045*sin(ph*3.1416)*run); }
  float f1 = 1. - smoothstep(.3, 1.1, px/.05);
  if (f1 > .01) { float paw = smoothstep(.46, .78, vnoise(vec3(xz*.8 - d*t*.13, t*.045))); // cat's paws: the wind touches down here and there
    vec4 c = vnoised(vec3(dot(xz, d)*24. - t*.9, dot(xz, vec2(-d.y, d.x))*11., t*.5));
    s += (c.y*d*24. + c.z*vec2(-d.y, d.x)*11.)*(.00055*(.15 + paw)*(.3 + 1.6*w)*f1); }
  if (uShake > .01) { vec4 c = vnoised(vec3(xz*3.4, t*2.3)); s += c.yz*(3.4*.012*uShake); }
  s *= 1. - .7*uFar;
  for (int i=0; i<4; i++) s += rings(xz, uDrops[i].xy, t - uDrops[i].z, uDrops[i].w*.10, 95., .34);
  if (px < .016) for (int i=0; i<2; i++) { // flakes that melt on the water leave a ring the size of a thumbnail
    float P = 5.5 + float(i)*2.3, k = 3.6 + float(i)*1.7; vec2 g = (xz - T*(t*.02))*k + float(i)*7.3, id = floor(g);
    float ph = hash12(id + 5.*float(i)) , cy = floor(t/P + ph), age = fract(t/P + ph)*P; vec2 h = hash22(id + cy*3.7);
    s += rings(g/k, (id + .2 + .6*h)/k, age, .012*step(.45, h.x)*smoothstep(1.4, .2, age), 210., .11);
  }
  return s;
}
/** The crack that runs away from a knock: distance to it, as far as it has come. */
float runaway(vec2 xz){
  float best = 9., came = (uTime - uRunT.x)*2.6;
  for (int i=0; i<${RUN - 1}; i++) { vec4 a = uRun[i], b = uRun[i + 1]; if (b.z <= a.z || came < a.z) break;
    vec2 e = b.xy - a.xy, d = xz - a.xy; float t = clamp(dot(d, e)/dot(e, e), 0., clamp((came - a.z)/(b.z - a.z), 0., 1.)); best = min(best, length(d - e*t)); }
  return best;
}
`;

export const surface = /* glsl */ `
float see = 0.; // how much of what is under the ice shows through here: real bodies, drawn before the river
float eW = vL.y*1.5, eS = vL.z*1.5, own = vL.w; vec2 xz = p.xz; vec3 gTint = vec3(1.);
vec2 slope = vec2(0.); float blur = 0., gloss = 1., lay = 0.;
vec3 rf = refract(-v, vec3(0.,1.,0.), .755); vec2 sink = rf.xz/max(-rf.y, .25); // how far a point d below the surface seems to shift
if (vL.x < .25) {
  // ---- open water: almost black, a little green where light comes in through the ice
  slope = waterSlope(xz, vFlow, gPx, eW);
  s.albedo = mix(vec3(.0032,.0128,.0215), vec3(.016,.064,.074), exp(-eW*7.));
  s.rough = 1.; blur = -.4;
} else if (p.y < ${f(WATER - 0.036)}) {
  // ---- the river cut through by the glass: green and dim, darker toward the bed, silt on its way
  float d = ${f(WATER - 0.036)} - p.y, an = atan(p.x, p.z)*9.; vec4 c = vnoised(vec3(an*1.6 - uTime*.05, p.y*7., 3.));
  s.albedo = mix(vec3(.030,.105,.110), vec3(.006,.022,.026), smoothstep(.0, .26, d + (c.x - .5)*.08)); s.sss = .4;
  s.albedo += vec3(.05,.07,.055)*step(.93, vnoise(vec3(an*17. - uTime*.5, p.y*75., 9.)))*lodf(.012);
  s.rough = 1.; gloss = 0.;
} else if (vL.x < .75) {
  float e = vnoise(vec3(p.x*40., p.y*90., p.z*40.));
  s.albedo = mix(vec3(.30,.52,.62), vec3(.72,.84,.90), smoothstep(${f(WATER - 0.03)}, ${f(WATER)}, p.y))*(.8 + .3*e); s.sss = .8;
  s.rough = .5; gloss = .15;
} else {
  // ---- ice
  vec4 c0 = texture(tCrack, iceUv(xz)); vec4 pl = texture(tPlate, iceUv(xz)); bool floe = abs(own - .5) > .02;
  float lead = floe ? 0. : c0.a, plate = floe ? own : pl.a;
  float seam = floe ? 1. : crackAt(pl, ${f(TEXEL * 2, 5)}), crk = floe ? 1. : crackAt(c0, ${f(TEXEL, 5)}), along = max(eS/(eS + eW + 1e-3), .72*smoothstep(.05, .30, eS)); // 0 at the shore, 1 at the open water; the middle of a frozen arm is darker too
  vec2 at = floe ? q.xz*3. + own*31. : xz; // what grows in a plate goes with it
  vec4 n1 = vnoised(vec3(at*2.6, 3.)), n2 = vnoised(vec3(at*11., 7.)); float fine = lodf(.02), px = gPx;
  float skate = 0.; if (!floe && px < .05) { vec2 k = texture(tSkate, iceUv(xz)).rg; skate = k.r; }
  if (!floe && uRunT.y > .001 && distance(xz, uRunBox.xy) < uRunBox.z) crk = min(crk, runaway(xz) + .012*(1. - uRunT.y));
  float white = smoothstep(.92, .20, along + (n1.x - .5)*.62 + (plate - .5)*.50) * (1. - .88*lead);
  white = max(white, smoothstep(.075, .0, eW + (n2.x - .5)*.09 + .05*smoothstep(.5, .25, n1.x))*(floe ? 0. : .85)); // slush that froze again along the open water
  // a window of black ice under the bench: it froze without wind and has no white in it, only a dusting of frost, which a finger wipes off (tWipe)
  vec2 wc = (xz - uWin.xy)/uWin.zw;
  float win = floe ? 0. : smoothstep(1.10, .86, length(wc) + (n1.x - .5)*.30 + (n2.x - .5)*.12), film = 0., heap = 0.; white *= 1. - .97*win;
  plate = mix(plate, .28, win*.8);
  vec3 ice = mix(vec3(.026,.078,.100), vec3(.150,.240,.275), smoothstep(.0, .5, white));
  ice = mix(ice, vec3(.50,.61,.68), smoothstep(.35, 1., white)*(.72 + .4*n2.x));
  ice *= .80 + .42*plate;
  // through the window one sees the bed: round stones, a drowned leaf or two, as dim as things are down there
  if (win > .01 && px < .05) {
    vec2 b = xz + sink*.17; vec4 st = pebbles(b*15. + 3.), s2 = pebbles(b*34.); float on = lodf(.06);
    vec3 bed = mix(vec3(.016,.030,.026), mix(vec3(.050,.066,.052), vec3(.115,.105,.070), st.z)*(.25 + .85*st.w), on);
    bed = mix(bed, mix(vec3(.03,.042,.034), vec3(.080,.082,.056), s2.z)*(.3 + .7*s2.w), (1. - smoothstep(.0, .35, st.w))*.8*on);
    vec2 lp = b*4.6, li = floor(lp), h = hash22(li + 5.); lp -= li + .3 + .4*h; float an = h.x*6.28; lp = vec2(lp.x*cos(an) + lp.y*sin(an), lp.y*cos(an) - lp.x*sin(an));
    float leaf = step(.72, h.y)*smoothstep(.02, -.01, abs(lp.y) - .085*(1. - pow(abs(lp.x)/.17, 1.6)))*step(abs(lp.x), .17);
    bed = mix(bed, vec3(.15,.095,.025)*(.7 + .5*smoothstep(.0, .012, abs(lp.y))), leaf*.85*on);
    ice = mix(ice, bed + ice*.18, win*.92);
  }
  // fractures stand in the ice like panes of glass: a bright line on top, a pale curtain below it
  float cr = (1. - smoothstep(.0011, .0024 + px*.9, crk)) * clamp(.0075/px, 0., 1.), br = 0.;
  if (px < .03 && !floe) for (int i=1; i<5; i++) { float d = float(i)*.0105, w = .0014 + length(sink)*.0068, e = crackAt(texture(tCrack, iceUv(xz + sink*d)), ${f(TEXEL, 5)});
    br = max(br, (1. - smoothstep(w*.35, w + px, e))*(1. - float(i)*.19)); }
  br = max(br*.62*(.45 + .8*n2.x), smoothstep(.034, .0, crk)*smoothstep(.45, .8, n2.x)*.7);
  float edge = (1. - smoothstep(.0012, .0075 + px*.8, seam)) * clamp(.012/px, 0., 1.);
  ice = mix(ice, vec3(.68,.81,.88), clamp(max(max(cr*.9, skate*.75*(1. - .7*lead*(1. - skate))), br*(1. - lead)*.75), 0., 1.));
  // breath of the river bed: gas caught in flat white blisters, one above the other, as the ice grew down
  if (px < .014) { float bub = 0., bl = 1. - smoothstep(.006, .014, px), herd = smoothstep(.36, .62, vnoise(vec3(at*1.9, 21.)));
    for (int i=4; i>=0; i--) { float d = .004 + float(i)*.0125; vec2 b = (at + sink*d)*10.5; b += (vnoised(vec3(b*2.3, float(i))).yz)*.045;
      vec2 id = floor(b), h = hash22(id + 3.); if (h.x > .62*herd) continue; vec2 c = id + .3 + .4*hash22(id + 9.);
      float rr = (.05 + .27*h.y*h.y)*(.30 + .75*hash12(id + float(i)*7.)), dd = length(b - c), disc = smoothstep(rr, rr*.78, dd);
      bub = mix(bub, (.50 + .34*smoothstep(rr*.2, rr*.9, dd))*(1. - float(i)*.13), disc); }
    ice = mix(ice, vec3(.76,.87,.92), bub*(1. - .75*white)*bl*(1. - .5*win));
    { vec2 b = (at + sink*.026)*38., id = floor(b), h = hash22(id + 31.); float dd = length(b - id - .25 - .5*h);
      ice = mix(ice, vec3(.70,.82,.88), step(.45, h.x)*smoothstep(.03 + .13*h.y*h.y, .0, dd - .03)*.55*lodf(.010)*(1. - white)); } } // stray pearls of air
  { float age = uTime - uSing.z; if (age < 5.) { float w = (distance(xz, uSing.xy) - age*1.5)/.30, ring = exp(-w*w)*exp(-age*.55)*uSing.w;
      s.emissive += vec3(.42,.72,1.)*ring*(.9*max(cr, br*.6) + .8*edge + .05); } } // a crack runs through the ice, and the ice sings
  if (lead > .01) { float fr = vnoise(vec3(dot(xz, vec2(.94,.34))*90., dot(xz, vec2(-.34,.94))*9., 1.)); ice = mix(ice, ice*(.7 + .7*fr*fine), lead); } // young ice grows in needles
  s.albedo = ice; s.rough = 1.; s.sss = .35*white;
  // snow drifted over it, caught by every seam and by the shore
  vec4 dA = vnoised(vec3(dot(at, WIND)*1.15, dot(at, LEE)*2.9, 4.)); vec3 dB = turned(at, 8.5, T1, 2.), dC = turned(at + dB.yz*.0012, 41., T3, 6.);
  float need = dA.x*.95 + dB.x*.30 + (dC.x - .5)*.13*fine - 1.19 + uSnowCover*.66 + .85*smoothstep(.22, .02, eS + (dB.x - .5)*.14) + .22*edge - .32*lead - .30*smoothstep(.16, .0, eW)*(floe ? 0. : 1.) + .2*(white - .5);
  need -= skate*.55;
  float k = clamp(need/.13, 0., 1.); lay = k*k*(3. - 2.*k);
  if (win > .01) {
    float m = wipeAt(wc*.5/${f(WIPE.reach, 2)} + .5), streak = turned(xz, 13., T1, 5.).x;
    film = smoothstep(.34, .70, m*1.20 - .30 + (streak - .5)*.75 + (dC.x - .5)*.30*fine);
    heap = smoothstep(.10, .42, m)*smoothstep(.95, .55, m)*smoothstep(.30, .60, streak*.5 + dB.x*.6); // what a finger pushes aside lies in little banks
    float l0 = max(film*(.74 + .14*dB.x), heap); lay = mix(lay, l0, win); k = mix(k, l0, win); need = mix(need, .30 + .3*heap, win);
  }
  vec2 up = dA.y*WIND*(1.15*.95) + dA.z*LEE*(2.9*.95) + dB.yz*.30 + dC.yz*(.13*fine);
  vec3 r1 = windRelief(at, ${f(1 / TILE, 5)});
  vec2 sl = up*(6.*k*(1. - k)/.13*.0085) + r1.xy*1.1*lay;
  s.snow = lay; gTint = mix(vec3(1.), vec3(.74,.85,.98), (1. - smoothstep(.10, .55, need))*lay*.8);
  gTint *= mix(vec3(1.), vec3(.86,.92,1.), clamp((.4 - r1.z)*lay, 0., 1.));
  // seams heave a little, plates do not lie quite level
  vec2 way = wayTo(pl), gs = floe ? vec2(0.) : -way/max(length(way), .002); float ridge = smoothstep(.024, .004, seam)*(1. - lead);
  sl -= gs*ridge*.20*fine; vec2 tilt = (vec2(plate, fract(plate*13.7)) - .5)*.012; slope = tilt + n2.yz*(11.*.0004) + sl*.15;
  n = normalize(vec3(n.x/n.y - sl.x - tilt.x, 1., n.z/n.y - sl.y - tilt.y));
  if (win > .01) see = win*(1. - smoothstep(.0, .85, lay))*uWinSee*(1. - .55*clamp(cr + .7*edge, 0., 1.))*.97;
  blur = mix(1.6, 4.2, white); gloss = mix(.80, .20, white)*(1. - lay)*(1. - .6*clamp(cr + br*.5, 0., 1.))*(1. - .35*win);
}
if (uBelowCol[0].w + uBelowCol[1].w + uBelowCol[2].w + uBelowCol[3].w > .001) { // whatever lives down there
  float clear = vL.x < .25 ? 1. : (1. - lay)*.85;
  for (int i=0; i<4; i++) { if (uBelowCol[i].w < .001) continue; vec2 d = xz + sink*.05 - uBelow[i].xy; float a = uBelow[i].z, L = uBelow[i].w;
    if (dot(d, d) > L*L*1.4) continue;
    // a trout seen from above: a spindle that bends as it swims, a broad tail, two fins, dark spots with a pale ring down its back
    vec2 e = vec2(sin(a), cos(a)), q2 = vec2(dot(d, e), dot(d, vec2(e.y, -e.x)))/L; float seed = float(i)*7.3;
    q2.y += (.070*sin(uTime*2.7 + seed - q2.x*5.5))*smoothstep(.35, -.6, q2.x);
    float hw = .098*pow(max(0., 1. - pow(abs(q2.x*2.10 - .14), 2.4)), .60), y = abs(q2.y), soft = .02 + gPx/L;
    float tail = smoothstep(soft, -soft, y - (.020 + .42*max(0., -.37 - q2.x)))*step(q2.x, -.35)*smoothstep(-.52 - soft, -.52 + soft, q2.x - .10*max(0., .06 - y));
    vec2 fin = vec2(q2.x - .10 + .55*y, y - .13); float fins = smoothstep(1.2, .8, length(fin/vec2(.045, .070)));
    float body = max(smoothstep(soft, -soft, y - hw)*smoothstep(.0, .03, hw), max(tail*.8, fins*.55));
    vec2 sp = q2*vec2(24., 26.) + seed, si = floor(sp); float sr = length(sp - si - .3 - .4*hash22(si)), dots = step(.45, hash12(si + 3.))*lodf(L*.03);
    vec3 coat = uBelowCol[i].rgb*(1. - .45*pow(min(1., y/max(hw, .02)), 2.))*(.75 + .35*smoothstep(-.6, .2, q2.x));
    coat = mix(coat, coat*1.9, smoothstep(.36, .28, sr)*dots*.5); coat = mix(coat, vec3(.012,.010,.008), smoothstep(.22, .15, sr)*dots);
    s.albedo = mix(s.albedo, coat*vec3(.72,.84,.80), body*uBelowCol[i].w*clear*.88);
  }
}
if (vL.x < .25) n = normalize(vec3(-slope.x, 1., -slope.y));
`;

export const final = /* glsl */ `
outgoingLight *= gTint;
{
  float c = clamp(v.y, 0., 1.), F = mix(.04, 1., pow(1. - c, 2.1)) * gloss;
  vec3 m = normalize(vec3(-slope.x, 1., -slope.y)), rr = reflect(-v, m); vec2 look = normalize(v.xz + 1e-5), across = vec2(-look.y, look.x);
  // uSquash: how much the mirrored world is flattened, narrowed and pressed together in depth (mirror.js). The path of the sun keeps to the same picture
  #define TRUE_WAY(r) normalize(vec3(look*(dot(r.xz, look)/uDeep) + across*(dot(r.xz, across)/uSquash.y), max(r.y, .002)/uSquash.x).xzy)
  rr = TRUE_WAY(rr);
  vec3 sky = mix(uHaze.rgb, uSkyColor, .5); vec4 pic = uMirrorOn > .5 ? mirrorAt(p, v, slope, blur) : vec4(sky, 0.); vec3 img = mix(sky, pic.rgb, pic.a);
  img *= mix(vec3(.80,.90,1.), vec3(1.), .55); // deep water keeps some of the warmth for itself
  // from afar the picture is printed a little harder: the sky darker, what shines and what is red stronger, so that the Dome can be read in a pool the size of a thumbnail
  const vec3 LUMA = vec3(.2126, .7152, .0722); float print = clamp((1. - uSquash.x)*1.5, 0., 1.)*pic.a, bright = dot(img, LUMA), red = max(0., img.r - max(img.g, img.b)*1.25);
  img = mix(img, img*mix(.70, 1.25, smoothstep(.9, 2.2, bright/max(dot(sky, LUMA), 1e-4))) + vec3(1.35, .10, .06)*red, print);
  if (uFar > .001) img = mix(img, mix(vec3(dot(img, LUMA)), img, .45)*vec3(1.30, 1.02, .58) + vec3(.030, .022, .006), uFar); // the light of another age
  outgoingLight = outgoingLight*(1. - F)*(1. - see) + img*F; diffuseColor.a = 1. - see*(1. - F); // premultiplied: the mirror lies on top of what is below
  // the path the moon lays on the water (or a low sun): a thousand small mirrors
  if (vL.x < .25 || gloss > .3) {
    float fine2 = lodf(.03); vec4 g1 = vnoised(vec3(xz*31., uTime*.7)), g2 = vnoised(vec3(xz*67., uTime*1.1 + 4.));
    vec2 gs = (g1.yz*.034 + g2.yz*.030)*(.6 + uWind.w)*fine2;
    vec3 r2 = reflect(-v, normalize(vec3(-slope.x*2. - gs.x, 1., -slope.y*2. - gs.y))); r2 = TRUE_WAY(r2);
    float wide = pow(max(dot(rr, uSunDir), 0.), 70.), tight = pow(max(dot(r2, uSunDir), 0.), 420.);
    float low = smoothstep(.75, .25, uSunDir.y), free = mix(1., smoothstep(.7, 1.25, dot(mirrorAt(p, v, slope, 2.).rgb, LUMA)/max(dot(sky, LUMA), 1e-4)), pic.a); // what stands before the sun in the mirror stands before its path
    outgoingLight += uSunColor * free * (tight*1.5*fine2 + wide*mix(.10, .035, fine2)) * gloss * (vL.x < .25 ? 1. : .35) * (.35 + .65*max(low, uNight)) * (1. + 1.2*uNight);
  }
  // lamps ashore run long and warm toward the eye
  if (uLamp > .01) { vec2 d = -look + slope*6.; vec3 l = vec3(0.);
    for (int i=1; i<=4; i++) l += textureLod(uLightMap, planUv(xz + d*(float(i)*.42)), 0.).rgb*(1.1 - .2*float(i)); outgoingLight += l*uLamp*F*.30; }
}
`;
