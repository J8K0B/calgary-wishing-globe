import { BackSide, DoubleSide, Vector3, Vector4 } from 'three';

// One material for horse, hawk, coyote, hound and jackrabbit. Light, snow, haze and shadows are the shared ones; what is drawn here is coat, hair, feather, eye and brocade.
//
// Vertex data comes from Kit. What the channels mean on a beast:
//   kind 12 coat     aUv: which way the hair lies, packed, in the pose at rest; rough: length of the hair; move.x: distance to the edge of a white marking
//                    (.5 = the edge, 1/8 unit wide); aux: height over the line between the lips (.5 = on it), drawn on the lips' side of uMouth; phase > .5: a tuft, aux 0 root .. 1 thin end
//                    Grizzled, with black tips on its hairs: phase .4 says that aux is how much of that there is (and no lips); on a tuft it is the metal
//   kind 11 lock     g.x along, g.y across in units; move.x: how far it swings; aux: 0 root .. 1 frayed end   kind 4 cord    g.x along, g.y turns; phase < .5 red and white, else red and gold
//   kind 13 brocade  g: place on the cloth; move.x: distance from its edge / .06     kind 21 gold thread, kind 9 bells: move.x swings
//   kind 7 feather   g.x root 0..1 tip, g.y -1..1 across; move.x: how strongly barred; aux: bars / 12; metal: how much it shimmers (the magpie)     kind 25 eye  g: 1 = edge of the ball; phase .1 horse .3 a slit .36 coyote .45 jackrabbit and hound .5 hawk
//   kind 22 horn and leather: phase .6 hoof with growth rings                        kind 5 paper, g 0..1: place on `page`, what is written on it (a rectangle of the ink atlas); outside of that it is blank
export class Looks {
  // a: x snow lying on it, y dissolved, z turned to paint, w shining eyes; mouth: the plane at whose corner the lips end, in the pose at rest
  constructor() {
    this.a = new Vector4(0, 0, 0, 0);
    this.fling = new Vector3();
    this.mouth = new Vector4(0, 0, 0, 1);
    this.page = new Vector4(0, 0, 0, 0);
  }
}

const VERT_PARS = /* glsl */ `
in vec4 aColor; in vec2 aUv; in vec4 aMat; in vec4 aMove;
out vec4 vCol; out vec2 vG; out vec3 vRMS; out vec4 vMv; out vec3 vT; out vec3 vD; flat out int vKind;
uniform vec4 uBeast; uniform vec3 uFling;
vec3 unfold(vec2 e){ vec3 d = vec3(e, 1. - abs(e.x) - abs(e.y)); if (d.z < 0.) d.xy = (1. - abs(d.yx)) * vec2(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1.); return normalize(d + 1e-6); }
`;
const VERT_WORLD = /* glsl */ `
vKind = int(aMat.x * 255. + .5); vCol = vec4(pow(aColor.rgb, vec3(2.2)), aColor.a); vG = aUv; vRMS = aMat.yzw; vMv = aMove; vT = vec3(0.); vD = vec3(0.);
#ifndef GLOBE_DEPTH
if (vKind == 12) { vD = unfold(aUv); vT = mat3(modelMatrix) * (mat3(skinMatrix) * vD); }
#endif
if (aMove.x > 0. && (vKind == 11 || vKind == 21 || vKind == 9)) { // what hangs, swings
  vec3 w = windAt(wp); float ph = aMove.y*6.28 + dot(position, vec3(9., 7., 11.));
  wp += (uFling + w*(.030 + .022*sin(uTime*1.7 + ph)) + vec3(sin(uTime*.9 + ph), 0., cos(uTime*1.1 + ph))*.0016) * aMove.x;
}
`;
const FRAG_PARS = /* glsl */ `
in vec4 vCol; in vec2 vG; in vec3 vRMS; in vec4 vMv; in vec3 vT; in vec3 vD; flat in int vKind;
uniform vec4 uBeast, uMouth, uPage; uniform vec3 uFling;
vec3 gT = vec3(0.); float gGloss = 0., gSheen = 0.;
const vec3 GOLD = vec3(.78,.50,.13);

/** Single hairs on a curved skin: noise stretched along the hair, laid down in small patches so that the direction may turn. x: value 0..1, yz: slope along and across */
vec3 strokes(vec3 q, vec3 D, vec3 X, float cell, vec2 f, float sd){
  vec3 s = q/cell, i = floor(s + dot(s, vec3(1./3.))), a = s - i + dot(i, vec3(1./6.)), k = step(a.yzx, a.xyz), l = 1. - k, b = min(k, l.zxy), c = max(k, l.zxy);
  vec3 o[4], x[4]; o[0] = vec3(0.); o[1] = b; o[2] = c; o[3] = vec3(1.); x[0] = a; x[1] = a - b + 1./6.; x[2] = a - c + 1./3.; x[3] = a - .5;
  vec3 r = vec3(0.); float W = 1e-5;
  for (int j = 0; j < 4; j++) {
    float w = max(.6 - dot(x[j], x[j]), 0.); if (w <= 0.) continue; w *= w; w *= w; vec3 h = hash33(i + o[j] + sd);
    float t = (h.x - .5)*.7, cs = cos(t), sn = sin(t); vec2 uv = vec2(dot(x[j], D), dot(x[j], X))*cell; uv = vec2(cs*uv.x + sn*uv.y, cs*uv.y - sn*uv.x);
    vec4 n = vnoised(vec3(uv*f + h.yz*37., h.x*19.)); vec2 g = n.yz*f; r += w*vec3(n.x, cs*g.x - sn*g.y, sn*g.x + cs*g.y); W += w;
  }
  return r/W;
}
void coat(inout Surf s, vec3 q, vec3 n){
  vec3 D = normalize(vD + 1e-6), N = normalize(cross(dFdx(q), dFdy(q)) + 1e-12), X = normalize(cross(N, D)); float len = vRMS.x;
  float a = lodf(mix(.0014, .0030, len)), b = lodf(.0075); vec2 f = mix(vec2(150., 1500.), vec2(52., 640.), len);
  vec3 fine = strokes(q, D, X, mix(.016, .030, len), f, 3.), big = strokes(q, D, X, .075, mix(vec2(26., 190.), vec2(15., 120.), len), 9.);
  bool tuft = vMv.y > .5; float grey = tuft ? vRMS.y : vMv.y > .3 ? vMv.w : 0.; s.metal = 0.; if (tuft) { float k = fine.x*.62 + big.x*.38; if (k + .10 < smoothstep(.22, 1.02, vMv.w)*mix(.45, 1., a)) discard; } // the ends of a tuft thin out into single hairs
  float hair = (fine.x - .5)*a + (big.x - .5)*b*.8;
  if (vMv.x > .004) { float d = (vMv.x - .5)/8. + hair*.012 + (vnoise(q*60.) - .5)*.006, w = max(gPx, .0009); s.albedo = mix(s.albedo, vec3(.82,.77,.68), smoothstep(-w, w, d)); }
  s.albedo *= (.90 + .20*vnoise(q*19.)) * (1. + hair*mix(.42, .85, len));
  if (grey > .004) { // guard hairs are pale with black ends, and lie over each other like shingles: short dark strokes, in drifts. From farther off only their mean is left
    vec3 end = strokes(q, D, X, .045, vec2(46., 340.), 5.); float c = lodf(.0042), k = end.x*.72 + fine.x*.28*a + .14*(1. - a) + (vnoise(q*26.) - .5)*.34;
    float tick = mix(.42, smoothstep(.44, .60, k), c); if (tuft) tick = max(tick*.6, smoothstep(.18, .66, vMv.w + (fine.x - .5)*.4*a));
    s.albedo = mix(s.albedo*(1. + .30*grey*(1. - tick)), vec3(.020,.017,.017) + s.albedo*.10, tick*grey*.86); s.dq += (D*end.y + X*end.z)*.00022*c*grey;
  }
  s.dq += (D*fine.y + X*fine.z)*(.000085 + .00016*len)*a + (D*big.y + X*big.z)*(.00030 + .0011*len)*b;
  if (!tuft && vMv.y < .3 && vMv.w < .98) { float d = abs(vMv.w - .5)*.04, w = max(gPx, .0004), end = smoothstep(-.001, .021, dot(q, uMouth.xyz) - uMouth.w), m = smoothstep(.0002 + .0008*end + w*.8, .0002, d)*smoothstep(0., .4, end), soft = smoothstep(.0085, .001, d)*end; s.albedo *= mix(1., .20, m)*(1. - .30*soft); s.ao *= 1. - .5*m; }
  s.rough = mix(.62, .84, len); s.sss = .25; gT = normalize(vT + n*hair*.25); gGloss = mix(1., .30, len);
}
void lock(inout Surf s, vec2 g, vec3 p, vec3 n){
  float sd = vMv.y, wob = (vnoise(vec3(g.x*34., sd*31., 2.)) - .5)*.0040; vec2 h = vec2(g.x, g.y + wob);
  float a = lodf(.0016), b = lodf(.0052); vec4 f = vnoised(vec3(h.x*36., h.y*1250., sd*17.)), c = vnoised(vec3(h.x*16., h.y*360., sd*7.));
  if (vMv.w > .02) { float k = mix(vnoise(vec3(h.y*230., sd*23., g.x*3.)), vnoise(vec3(h.y*760., sd*23., g.x*5.))*.62 + vnoise(vec3(h.y*2100., sd*5., g.x*9.))*.38, lodf(.0014)); if (k + .16 < smoothstep(.30, 1.05, vMv.w)*mix(.35, 1., lodf(.0046))) discard; } // the ends thin out, hair by hair, and from farther off wisp by wisp
  s.albedo *= (.86 + .28*fract(sd*7.7)) * (1. + (f.x - .5)*.95*a + (c.x - .5)*.95*b);
  s.dg += .00017*a*f.yz*vec2(36., 1250.) + .00052*b*c.yz*vec2(16., 360.); s.rough = .58; s.sss = .3;
  vec3 dx = dFdx(p), dy = dFdy(p); vec2 gx = dFdx(g), gy = dFdy(g); vec3 T = dx*gy.y - dy*gx.y; gT = normalize(T*sign(gx.x*gy.y - gx.y*gy.x + 1e-9) + n*(c.x - .5)*.4*length(T) + 1e-9); gGloss = 1.25;
}
/** 青海波: the sea in scales. y points to the crests; one wave is 2 wide. Returns the distance from the middle of the wave that lies on top. */
float waves(vec2 u, out float id){
  float r0 = ceil((u.y - 1.)/.5);
  for (int i = 0; i < 5; i++) { float r = r0 + float(i), off = mod(r, 2.), cx = floor((u.x - off)*.5 + .5)*2. + off; float d = length(u - vec2(cx, r*.5)); if (d < 1.) { id = hash12(vec2(cx, r)); return d; } }
  id = 0.; return 1.;
}
float seam(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d*clamp(dot(q, d)/dot(d, d), 0., 1.)); }
void brocade(inout Surf s, vec2 g){
  float R = .0205, id, d = waves(vec2(g.y, -abs(g.x))/R, id), w = max(gPx/R, .02), ring = abs(fract(d*2.999 + .16) - .16)/3., gold = smoothstep(.036 + w*.6, .014, ring)*mix(.30, 1., lodf(.0085)), e = vMv.x*.06;
  vec3 red = s.albedo*(.78 + .30*id); float band = smoothstep(.0235, .0225, e)*lodf(.02), line = smoothstep(.0014, .0006, abs(e - .0232))*lodf(.004);
  vec2 c = vec2(g.x, g.y)/.0088; vec2 k = abs(fract(c) - .5); float star = smoothstep(.13, .06, abs(k.x - k.y))*smoothstep(.42, .36, max(k.x, k.y));
  vec2 m = vec2(sign(g.x)*g.y, .198 - abs(g.x))/.054; float mr = length(m), mw = gPx/.054, disc = smoothstep(1. + mw, 1. - mw, mr); // on either flank a crest: 午, the horse, in a ring
  float ink = min(min(seam(m, vec2(-.16, .66), vec2(-.47, .20)), seam(m, vec2(-.27, .41), vec2(.47, .41))), min(seam(m, vec2(-.62, -.05), vec2(.62, -.05)), seam(m, vec2(.04, .41), vec2(.04, -.68))));
  float sewn = max(smoothstep(.088 + mw, .088 - mw, ink), smoothstep(.052 + mw, .052 - mw, abs(mr - .91)));
  s.albedo = mix(red, vec3(.020,.040,.115), max(band, disc)); gold = mix(gold, star*lodf(.0070)*.9, band); gold = mix(max(gold, line), sewn, disc);
  vec2 th = g*2600.; float weave = sin(th.x)*sin(th.y), a = lodf(.0026); s.albedo *= 1. + .16*weave*a; s.albedo = mix(s.albedo, GOLD*1.05*(.88 + .24*sin(th.x)*a), gold*.92);
  s.metal = gold*.72; s.rough = mix(.80, .38, gold); s.height = .00055*gold*lodf(.004); s.dg += .00012*a*vec2(cos(th.x)*sin(th.y), sin(th.x)*cos(th.y))*2600.*.5; s.sss = .12;
}
void cordOf(inout Surf s, vec2 g){
  bool white = vMv.y < .5; float t = g.x/.0135 + g.y, k = fract(t)*2., h = fract(k), a = lodf(.0065), prof = sin(3.14159*h), second = step(1., k);
  vec3 one = s.albedo, two = white ? vec3(.86,.82,.74) : s.albedo*.62; s.albedo = mix(mix(one, two, .5), mix(one, two, second), a);
  vec4 f = vnoised(vec3(g.x*160. - g.y*2., (h + second)*9., 3.)); float b = lodf(.0014);
  s.albedo *= mix(1., .52 + .60*prof, a)*(1. + (f.x - .5)*.5*b); s.ao *= mix(1., .55 + .45*prof, a);
  float dh = cos(3.14159*h)*3.14159*2.*.0011*a; s.dg += vec2(dh/.0135, dh); s.rough = .72; s.sss = .2;
}
void feather(inout Surf s, vec2 g, vec3 q, vec3 n){
  float sd = vMv.y, N = vMv.w*12., e = g.y, ae = abs(e), side = sign(e + 1e-5), a = lodf(.010), b = lodf(.0022);
  float t = g.x*N + ae*ae*.55 + (vnoise(vec3(g*vec2(9., 2.5), sd*30.)) - .5)*.55 + sd, bar = smoothstep(.50, .62, abs(fract(t) - .5)*2.*.5 + .27);
  vec3 dark = s.albedo*vec3(.30,.26,.24); s.albedo = mix(s.albedo, dark, bar*vMv.x*mix(.7, 1., a));
  s.albedo *= .90 + .20*fract(sd*9.3); float tip = smoothstep(.955, .985, g.x + (ae*ae)*.02); s.albedo = mix(s.albedo, vec3(.72,.64,.52), tip*.75*a*step(.05, vMv.x));
  float barb = g.x*150. - ae*22. + (vnoise(vec3(g.x*26., ae*2., sd*5.)) - .5)*7.; vec4 f = vnoised(vec3(barb*1.0, ae*1.6, sd*11.)); s.albedo *= 1. + (f.x - .5)*.42*b; s.height = .00018*f.x*b;
  float shaft = smoothstep(.10, .03, ae)*lodf(.0016); s.albedo = mix(s.albedo, vMv.x > .05 ? vec3(.60,.50,.38) : s.albedo*.55, shaft*.7);
  s.rough = .66; s.sss = .55; gGloss = 0.;
  if (vRMS.y > .004) { s.metal = 0.; s.sss = .1; s.albedo *= .10; gSheen = vRMS.y*(.70 + .60*fract(sd*9.3))*(1. + (f.x - .5)*.9*b)*(1. - .6*shaft); } // the colour is not in the feather, it is in the light (FINAL)
}
void eyeOf(inout Surf s, vec2 e, vec3 n, vec3 v, float px){
  float kind = vMv.y, r = length(e), w = px*70., a = atan(e.y, e.x), rays = vnoise(vec2(a*7., r*2.5))*.6 + vnoise(vec2(a*21., r*4.))*.4, open, white;
  if (kind < .2) { vec2 b = abs(e - vec2(.04, .0)) - vec2(.27, .10); open = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .17; white = .90; }        // horse: a wide bar
  else if (kind < .33) { vec2 b = vec2(e.x*3.4, e.y*.92); open = length(b) - .50; white = .93; }                                                      // an upright slit
  else if (kind < .4) { open = r - mix(.30, .44, uNight); white = .90; }                                                                               // coyote: small and round, wider in the dark
  else if (kind < .48) { open = r - .60; white = .98; }                                                                                                // jackrabbit, hound: nearly all pupil
  else { open = r - .40; white = .95; }                                                                                                                // hawk: round
  vec3 iris = vCol.rgb * mix(.45, 1.35, clamp(rays*.8 + .55*smoothstep(.15, .75, r) - .15, 0., 1.)) * (1. - .75*smoothstep(white - .20, white, r));
  vec3 c = mix(iris, vec3(.014,.009,.008), smoothstep(white - .05, white + .03, r)); s.albedo = mix(vec3(.003,.004,.008), c, smoothstep(-w - .01, w + .04, open));
  s.rough = .05; s.snowable = 0.; s.sss = 0.; s.ao = mix(.45, 1., smoothstep(.85, .1, e.y));
  vec3 R = reflect(-v, n); float up = clamp(R.y*.5 + .5, 0., 1.);                                // the sky, and the white ground, in the curve of the eye
  s.emissive += mix(uGroundColor*.18, uSkyColor*.8, smoothstep(.42, .62, up)) * (.045 + .20*pow(1. - clamp(dot(n, v), 0., 1.), 3.)) * mix(1., .5, uNight);
  vec3 k = normalize(vec3(.30,.95,.05) + v*.8); s.emissive += smoothstep(.958 - w*.1, .984, dot(R, k)) * vec3(.95,.97,1.) * mix(1.1, .45, uNight);
  if (kind > .2 && kind < .4) s.emissive += vCol.rgb * uBeast.w * (1.05*smoothstep(-w, w + .10, open) + .06) * smoothstep(.98, .55, r) * (.25 + .75*pow(clamp(dot(n, v), 0., 1.), 3.)); // night: they give the light back, most of all to whoever stands before them
}
void horn(inout Surf s, vec2 g, vec3 q){
  float t = vnoise(q*34. + vMv.y*9.); if (vMv.y > .55 && vMv.y < .65) { float r = vnoise(vec3(g.x*420., g.y*9., 1.)), k = vnoise(vec3(g.x*30., g.y*700., 4.)), a = lodf(.0040); s.albedo *= (.80 + .30*t)*mix(1., .80 + .40*r, a)*mix(1., .90 + .2*k, lodf(.0020)); s.height = .00030*r*a; }
  else { vec4 d = vnoised(q*900.); float a = lodf(.0018); s.albedo *= (.90 + .2*t); s.dq += .00009*a*d.yzw*900.; } s.sss = .2;
}
`;
const SURFACE = /* glsl */ `
if (uBeast.y > .001 && hash12(gl_FragCoord.xy + fract(uTime)*17.) < uBeast.y*1.02) discard;
s.albedo = vCol.rgb; s.rough = vRMS.x; s.metal = vRMS.y; g = vG;
s.snowable = vRMS.z <= 0. || uBeast.x <= 0. ? 0. : min(1., vRMS.z*1.2)*smoothstep(-.10, .10, vnoise(q*24.)*.62 + vnoise(q*75.)*.38 - (1. - uBeast.x)*.92); // caught in the coat in clumps, not as a veil
bool lining = !gl_FrontFacing; // The skins of body, legs and head only overlap. Where a stride draws them a hair's breadth apart one sees dark fur, not the snow behind.
if (lining && (vKind != 12 || vMv.y > .5 || uBeast.y > .001 || uBeast.z > .001)) discard;
if (lining) { s.albedo *= .45; s.rough = 1.; s.snowable = 0.; g = vec2(0.); }
else if (vKind == 12) { coat(s, q, n); g = vec2(0.); }
else if (vKind == 11) lock(s, g, p, n);
else if (vKind == 13) brocade(s, g);
else if (vKind == 4) cordOf(s, g);
else if (vKind == 7) feather(s, g, q, n);
else if (vKind == 25) { eyeOf(s, g, n, v, gPx); g = vec2(0.); }
else if (vKind == 22) horn(s, g, q);
else if (vKind == 5) {
  float f = vnoise(vec3(q.x*300., q.y*900., q.z*300.)); s.albedo *= .94 + .10*f*lodf(.003); s.sss = .9;
  if (uPage.z > 0. && g.x > 0. && g.x < 1. && g.y > 0. && g.y < 1.) { vec4 ink = texture(uInk, mix(uPage.xy, uPage.zw, g)); s.albedo = s.albedo*(1. - ink.a) + ink.rgb; }
}
else if (vKind == 10) s.snow = 1.;
else { float t = vnoise(vec3(g.x*700., g.y*90., vMv.y*9.)); s.albedo *= mix(1., .80 + .40*t, lodf(.0022)); }
if (vCol.a > .004) s.emissive += s.albedo * vCol.a * 5.;
if (uBeast.z > 0.) s.snowable = 0.;
`;
const FINAL = /* glsl */ `
if (gGloss > 0.) { // light runs along the hairs, and stands in the loose ones at the edge
  vec3 h = normalize(uSunDir + v); float th = dot(gT, h), sp = pow(max(1. - th*th, 0.), 42.), f = pow(1. - clamp(dot(n, v), 0., 1.), 3.);
  vec3 lit = reflectedLight.directDiffuse / max(s.albedo, vec3(.02));
  outgoingLight += (lit * (sp*.075*gGloss) * mix(vec3(1.), s.albedo*3., .5) + s.albedo * f * (uSkyColor*.55 + lit*.30) * (.35 + .65*occ)) * (1. - s.snow);
}
if (gSheen > 0.) { // black feathers that turn blue, green and violet: a thin film mirrors the sky and the snow, and its colour depends on where one stands
  float nv = clamp(dot(n, v), 0., 1.), k = pow(1. - nv, 1.5), up = reflect(-v, n).y; vec3 c = vCol.rgb; c = mix(c, vec3(c.r*.5 + c.b*.50, c.g*.30, c.b*1.05 + c.g*.35), k);
  vec3 lit = reflectedLight.directDiffuse / max(s.albedo, vec3(.004)); float sp = pow(clamp(dot(n, normalize(uSunDir + v)), 0., 1.), 10.);
  outgoingLight += c * gSheen * (mix(uGroundColor*.55, uSkyColor*1.1, smoothstep(-.25, .45, up))*(.55 + 1.1*k) + lit*(.05 + .30*sp)) * (.35 + .65*occ) * (1. - s.snow);
}
if (uBeast.z > 0.) { // from fur to paint: a line of light runs from tail to nose
  float at = mix(-.62, .80, uBeast.z), done = smoothstep(.010, -.030, vQ.z - at), band = exp(-((vQ.z - at)/.030)*((vQ.z - at)/.030)), ink = smoothstep(.42, .20, dot(n, v));
  vec3 paint = mix(s.albedo*1.12 + s.metal*GOLD*.35, vec3(.030,.017,.012), ink*.8) * (uSkyColor*1.0 + uSunColor*.26 + lanternLight(p, n)*.5);
  outgoingLight = mix(outgoingLight, paint, done) + vec3(1.,.76,.34)*band*(1.5 - .8*uNight);
}
`;

/** One material per animal; they share a program. looks: the live values behind its uniforms. */
export function beastMaterial(ctx, looks) {
  return ctx.mat.make({
    name: 'beast',
    params: { side: DoubleSide, shadowSide: BackSide },
    vertexPars: VERT_PARS,
    vertexWorld: VERT_WORLD,
    fragPars: FRAG_PARS,
    surface: SURFACE,
    final: FINAL,
    uniforms: { uBeast: { value: looks.a }, uFling: { value: looks.fling }, uMouth: { value: looks.mouth }, uPage: { value: looks.page } },
  });
}
