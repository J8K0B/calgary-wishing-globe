// Shaders of the falling snow. flakes.js runs them, crystals.js paints the picture atlas they read.
import { GLSL_UNIFORMS, GLSL_NOISE, GLSL_WIND, GLSL_SURFACE } from '../../core/glsl.js';
import { DOME, GROUND, WATER } from '../../core/layout.js';
import { GLSL_FOLD } from './crystals.js';

// One texel per flake in two textures.
//   tPos  xyz place, w age: seconds in the water, or minus the seconds at rest
//   tVel  xyz speed, w how much of the sun reaches it, plus 2 for powder: the fine stuff of a burst
// The first rows belong to the NEAR flakes: they live in a box that travels with the camera and are drawn as real
// crystals. The rest fill the whole globe and are drawn as points. Both obey the same water.
export const COLS = 256,
  NEAR_ROWS = 8,
  FAR_ROWS = 192,
  NEAR = COLS * NEAR_ROWS;
/** Half the width of the near flakes' box: round the camera for the diorama; close up it is small and stands before the lens, AHEAD of it. */
export const BOX = 2.5,
  BOX_MACRO = 0.55,
  AHEAD = 0.42;
const f = (x) => Number(x).toFixed(3);

const STATE = /* glsl */ `
#ifdef SNOW_INT
  uniform highp usampler2D tPos, tVel;
  #define LOAD(t, ij) uintBitsToFloat(texelFetch(t, ij, 0))
#else
  uniform highp sampler2D tPos, tVel;
  #define LOAD(t, ij) texelFetch(t, ij, 0)
#endif
#define RIM 9.52

// Integer dice: every stage and every GPU throws the same numbers for the same flake.
vec3 dice(int i, int k){
  uvec3 v = uvec3(uint(i), uint(k), 2027u) * 1664525u + 1013904223u;
  v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
  return vec3(v >> 8u) / 16777216.;
}
float topAt(vec2 xz){ return textureLod(uTopMap, planUv(xz), 0.).r; }
/** Is the sun behind the mountain, or under a roof? Steps toward it over the plan of heights, the first of length t, each twice the last. */
float sunAt(vec3 p, float t, int steps){
  float open = 1.;
  for (int i = 0; i < steps; i++) { vec3 a = p + uSunDir*t; open = min(open, smoothstep(-.03 - .06*t, .02 + .05*t, a.y - topAt(a.xz))); t *= 2.03; }
  return open;
}
`;

export const SIM_VS = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
export const SIM_FS = /* glsl */ `
${GLSL_UNIFORMS}${GLSL_NOISE}${GLSL_WIND}
#define MAP_HALF 9.6
vec2 planUv(vec2 xz){ return xz / (2.*MAP_HALF) + .5; }
${STATE}
uniform float uDt, uErupt, uPhase, uDrive, uLiftNear, uBreeze, uBox, uSlow, uStart; // uSlow: time for near flakes, slower close up; uStart: 0, or 1 + the share of the thrown snow in the air
uniform vec3 uStay;           // near flakes: share that may stay in the air after a shake; how badly their box needs filling; share in the air when it simply snows, the others lie about
uniform int uFrame;
uniform vec3 uGrav, uCam, uSlosh;  // uCam: the middle of the near flakes' box
uniform vec4 uStir;           // large eddies, small eddies, the great vortex (units a second at its fastest), overturning
uniform vec4 uKick;           // how far the lift-off has spread 0..1, share of flakes it takes, its seed, seconds of fall they are thrown up
uniform vec2 uCall;           // how many near and far flakes take part in the ordinary snowfall
uniform vec4 uBurstAt[4];     // place, radius
uniform vec4 uBurstOf[4];     // first far flake, first near flake, how many, power
uniform vec4 uWhirl;          // a whirlwind: its foot, how strong it is 0..1
uniform vec3 uWhirlOf;        // its radius, its height, the share of the resting flakes it draws in per second
uniform sampler2D tGround;    // the bare land, for what lies under roofs
#ifdef SNOW_INT
  layout(location = 0) out highp uvec4 oPos; layout(location = 1) out highp uvec4 oVel;
  #define STORE(p, v) oPos = floatBitsToUint(p); oVel = floatBitsToUint(v);
#else
  layout(location = 0) out highp vec4 oPos; layout(location = 1) out highp vec4 oVel;
  #define STORE(p, v) oPos = p; oVel = v;
#endif

float landAt(vec2 xz){ return max(texture(tGround, planUv(xz)).r, ${f(WATER)}); }
float surfaceAt(vec2 xz){ return max(topAt(xz), landAt(xz)); }
vec2 disc(vec2 z){ return sqrt(z.x) * vec2(cos(6.28318*z.y), sin(6.28318*z.y)); }
// The cross product of two noise gradients: eddies that neither gather the snow nor thin it.
vec3 eddies(vec3 p){ return cross(vnoised(p).yzw, vnoised(p*1.07 + vec3(37.2, 11.9, -23.4)).yzw); }

// A whirlwind stands on the ground like a twisted rope. h: height on it, 0..1. JS twin: funnel.point() in snow.system.js.
vec2 ropeAt(float h){ return uWhirl.xz + uWhirlOf.x*1.3*h*vec2(sin(h*3.1 - uTime*1.1), cos(h*2.3 - uTime*.9)); }
float widthAt(float h){ return uWhirlOf.x*(.42 + 1.25*h*h); }
vec3 whirl(vec3 p, float light, out float grip){
  float h = (p.y - uWhirl.y)/uWhirlOf.y, q = clamp(h, 0., 1.2); vec2 d = p.xz - ropeAt(q); float l = max(length(d), .02), s = l/widthAt(q);
  grip = uWhirl.w * smoothstep(4., 1.4, s) * smoothstep(-.2, 0., h) * smoothstep(1.25, .95, h);
  // It turns nearly as one, 4.8 radians a second at the foot, 2.6 at the crown: a narrow foot that raced would only fling the snow away.
  vec2 n = d/l, round = vec2(n.y, -n.x) * ((4.8 - 2.2*q)*widthAt(q)*2.*s/(1. + s*s)) + n * (clamp(.95 - s, -1., .7)*1.9);
  return vec3(round.x, mix(1.2, 2.2, light)*exp(-(s - .9)*(s - .9)*.5), round.y) * grip;
}

vec3 water(vec3 p){
  vec3 w = windAt(p) * uBreeze;                                   // the wind outside, which the thick of a shaken globe hardly feels
  w += eddies(p*.31 + vec3(0., -uPhase, uPhase*.6)) * uStir.x + eddies(p*.97 + vec3(uPhase*1.9, 5., uPhase)) * uStir.y;
  float rr = max(RIM*RIM - p.y*p.y, .5);
  if (uStir.z > .004) {
    // The great vortex turns round the Dome. A second, mirrored one outside the glass keeps the flow along the wall.
    vec2 c = vec2(${f(DOME.x)}, ${f(DOME.z)}) + .9*vec2(sin(p.y*.42 + uPhase*.9 + uKick.z), cos(p.y*.42 + uPhase*.9 + uKick.z)); c *= min(1., .55*sqrt(rr)/length(c)); // its core winds like a rope
    vec2 d = p.xz - c, m = p.xz - c*rr/dot(c, c);
    vec2 turn = vec2(d.y, -d.x)/(dot(d, d) + 12.) - vec2(m.y, -m.x)/max(dot(m, m), .1);
    w.xz += turn * 6.93 * uStir.z;
  }
  if (uStir.w > 1e-5) { // tea leaves in a cup: in along the ground, up in the middle, out under the crown, down the glass
    float r2 = dot(p.xz, p.xz), q = rr - r2, h = max(p.y - (${f(GROUND)}), 0.);
    w.y += uStir.w * 2.*h*(q - r2); w.xz += uStir.w * p.xz*(2.*p.y*h - q);
  }
  w += uSlosh;
  if (uDrive > .003) { // a storm: everything runs with the wind, in gusts
    float gust = .5 + 1.*vnoise(vec3(p.xz*.24 - vec2(.82, .57)*uPhase*5., p.y*.3 + uPhase));
    w += vec3(uWind.x, -.05, uWind.z) * (3.7*gust*uDrive);
  }
  float R = length(p); vec3 n = p/max(R, .01);
  return w - n*max(dot(w, n), 0.)*smoothstep(mix(8.3, 9.4, uDrive), RIM, R);
}

void main(){
  ivec2 ij = ivec2(gl_FragCoord.xy); int id = ij.y*${COLS} + ij.x; bool near = ij.y < ${NEAR_ROWS};
  vec4 P = LOAD(tPos, ij), V = LOAD(tVel, ij);
  vec3 a = dice(id, 1), b = dice(id, 2), z = dice(id, uFrame + 100), y = dice(id, uFrame + 900001);
  float rank = float(near ? id : id - ${NEAR});
  bool called = rank < (near ? uCall.x : uCall.y);
  float vt = mix(.25, .60, a.x);                                  // how fast it sinks, by size
  vec3 p = P.xyz, v = V.xyz; float age = P.w, dust = step(1.5, V.w)*2., sun = V.w - dust;

  if (uStart > .5 || dot(p, p) < 1e-9) {                          // as if it had been snowing for ever; flakes added later begin at rest
    bool falls = false;
    for (int i = 0; i < 4 && !falls; i++) {                       // a place in open water; the mountain takes up a good part of the room
      vec3 r = dice(id, uFrame + 200 + i); vec2 o = disc(r.xy)*RIM; p = near ? uCam + (r*2.-1.)*uBox : vec3(o.x, mix(${f(GROUND)}, RIM, r.z), o.y);
      falls = uStart > .5 && (near ? called && b.y < uStay.z : called || b.y < uStart - 1.) && length(p) < RIM && p.y > surfaceAt(p.xz) + .05;
    }
    if (!falls) { p.xz *= min(1., 9.1/max(length(p.xz), .1)); p.y = surfaceAt(p.xz) + .008; p.xz *= min(1., sqrt(max(RIM*RIM - p.y*p.y, 0.))/max(length(p.xz), .1)); }
    age = falls ? 3. + y.x*6. : called ? -y.y*5. : -900.; v = falls ? vec3(0., -vt, 0.) : vec3(0.); sun = sunAt(p, .22, 6);
  } else if (age < 0.) {                                          // ---- at rest
    age -= uDt;
    bool fresh = near && called && -age > 800.;                   // called for the first time: it comes in anywhere in the box, or counts as one that lies on the ground just now
    float fill = fresh ? uStay.y : 0., patience = (near ? 5. + 6.*b.z : 3.5 + 5.5*b.z) * mix(1., .1, uDrive);
    if (fresh && b.y > uStay.z) { age = -y.y*patience; p = vec3(0., -20., 0.); fresh = false; } // out of sight until its turn comes
    bool thrown = uKick.x > 0. && b.y < (near ? uLiftNear : uKick.y);
    if (thrown) thrown = .6*vnoise(vec3(p.xz*1.1, uKick.z)) + .25*b.x < uKick.x; // neighbours let go together, so the snow leaves the ground in plumes
    if (thrown) {
      if (near) p.xz = uCam.xz + (z.xy*2.-1.)*uBox;
      p.y = surfaceAt(p.xz) + .03;
      if (length(p) < RIM) { age = 2.; v = (vec3(z.x*2.-1., 1.5 + 3.5*z.z, z.y*2.-1.) + uSlosh*.3)*(.4 + uKick.y); sun = sunAt(p, .22, 6); dust = 0.; }
    } else if (called && -age > patience && y.x < uDt*(1.4 + 9.*max(uDrive, fill))) { // back to the top, or in a storm mostly to windward
      vec2 o = disc(z.xy)*(RIM - .15), d = normalize(uWind.xz + 1e-4); float edge = sqrt(max(RIM*RIM - dot(o, o), 0.)) - .06;
      vec3 q = y.z < uDrive*.8 ? vec3(o.x*d.y - edge*d.x, o.y, -o.x*d.x - edge*d.y) : vec3(o.x, edge, o.y);
      if (near) { q = uCam + vec3(z.x*2.-1., y.z < fill ? z.z*2.-1. : .98, z.y*2.-1.)*uBox; q.y = min(q.y, sqrt(max(RIM*RIM - dot(q.xz, q.xz), 0.)) - .06); }
      if (q.y > surfaceAt(q.xz) + .05) { p = q; age = 0.; v = vec3(0., -vt, 0.); sun = 1.; dust = 0.; }
    }
    if (uWhirl.w > .004 && !near && !called && y.z < uDt*uWhirlOf.z*uWhirl.w) { // three loose strands of snow run up the whirlwind
      float t = -uTime*2.6 + 2.0944*floor(z.x*3.) + 1.4*z.y; p.xz = ropeAt(0.) + widthAt(0.)*(.9 + 1.8*z.z*z.z)*vec2(cos(t), sin(t));
      p.y = max(uWhirl.y, surfaceAt(p.xz)) + .03; age = 2.; v = vec3(0., .4, 0.); sun = sunAt(p, .22, 6); dust = y.y < .5 ? 2. : 0.;
    }
    for (int i = 0; i < 4; i++) {
      vec4 B = uBurstAt[i], C = uBurstOf[i]; float first = near ? C.y : C.x;
      if (C.z > 0. && rank >= first && rank < first + C.z && -age > 1.) {
        vec3 d = normalize(z*2.-1. + vec3(0., .35, 0.)); p = B.xyz + d*B.w*y.x; age = 2.; sun = sunAt(p, .22, 6); dust = 2.;
        v = (d*(.5 + 1.6*y.y) + vec3(0., .9*y.z, 0.))*C.w;
      }
    }
  } else {                                                        // ---- in the water
    age += uDt;
    float below = surfaceAt(p.xz), h = p.y - mix(${f(GROUND)}, below, .6);
    vec3 w = water(p); float grip = 0.; if (uWhirl.w > .004) w += whirl(p, b.z, grip);
    if (uErupt > 0.) { // thrown snow rises in columns, and no higher than it can sink again in time: that is what makes it settle together
      float reach = .2 + vt*uKick.w*(.03 + .97*smoothstep(.0, 1., mix(vnoise(vec3(p.xz*.6, uKick.z + 4.)), b.z, .5)));
      w.y += uErupt * clamp((reach - h)*1.9, 0., 7.5);
    }
    float t = 6.28318*b.x; w += vec3(cos(t), 0., sin(t)) * (.10*sin(uTime*mix(2.3, 1.1, a.x) + t*5.)); // side-slip of a falling plate
    w += uGrav * vt * (dust > 0. ? .55 : 1.) * (1. + (called ? 0. : 1.6*smoothstep(25., 38., age)));
    v = mix(w, v, exp(-uDt/(mix(.13, .34, a.x)*(1. - .8*grip)))); // heavy ones take a moment to follow the water
    vec3 q = p + v*(near ? uDt*uSlow : uDt);

    bool gone = false;
    if (near) {                                                   // leave the box on one side, come in on the other; or for good, if there are too many
      vec3 k = floor((q - uCam)/(2.*uBox) + .5); q -= k*2.*uBox;
      bool dry = length(p) > RIM && length(q) > RIM; if (dry) { q = uCam + (z*2.-1.)*uBox; age = 0.; } // it came in outside the glass: unseen, it tries one place after the other
      float floor_ = surfaceAt(q.xz) + .03; if ((dry || abs(k.x) + abs(k.y) + abs(k.z) > .5) && q.y < floor_) q.y = mix(floor_, max(uCam.y + uBox*.97, floor_ + .3), y.y); // never into the ground
      if (abs(k.x) + abs(k.y) + abs(k.z) > .5) { p = q; gone = !called && b.y > uStay.x; }
    }
    float R = length(q);
    if (R > RIM) {
      if (!near || length(p) <= RIM) {
        vec3 n = q/R; q = n*(RIM - .002); v -= n*max(dot(v, n), 0.); // slides along the glass
        vec2 lee = normalize(uWind.xz + 1e-4); float d = dot(q.xz, lee);
        if (!near && called && d > 1. && y.x < uDt*mix(.35, 25., uDrive)) { q.xz -= 1.98*d*lee; age = 0.; v = w; } // the current closes its circle
      }
    }
    float top = topAt(q.xz), land = landAt(q.xz), slack = .07 + 2.2*length(v)*uDt;
    bool under = p.y < top - slack; float ground = under ? land : max(top, land);
    if (q.y < ground + .01) {
      float wild = uErupt*1.6 + uStir.z*.24 + uDrive*.35;         // nothing stays down while the water is wild
      if (wild < .12 + .75*b.z) { q.y = ground + .008; v = vec3(0.); age = -1e-3; }
      else {                                                      // skims over the surface instead
        float e = .06; vec3 n = normalize(vec3(topAt(q.xz - vec2(e, 0.)) - topAt(q.xz + vec2(e, 0.)), 2.*e, topAt(q.xz - vec2(0., e)) - topAt(q.xz + vec2(0., e))));
        q.y = ground + .014; v -= n*min(dot(v, n), 0.); v += n*(.10 + .25*z.x);
      }
    }
    p = q; if (((id + uFrame) & 3) == 0) sun = mix(sun, under ? .15 : sunAt(p, .22, 6), 1. - exp(-uDt*20.)); // the long look at the sun: a quarter of them each time
    if (gone) age = -900.;
  }
  STORE(vec4(p, age), vec4(v, sun + dust))
}`;

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------
const LOOK = /* glsl */ `
${GLSL_UNIFORMS}${GLSL_NOISE}${GLSL_SURFACE}
uniform vec4 uHaze;
${STATE}
uniform vec3 uCam; uniform float uNear, uThick, uSize, uBox;
uniform vec4 uFlash[3]; uniform vec3 uFlashCol[3];
float radiusOf(float r, float dust){ return (dust > 0. ? mix(.0045, .0125, r*r) : mix(.0115, .037, r*r*r)) * uSize; }   // many small, a few large
// Three slow turns: one leans it, one carries the lean round, one spins it in its own plane. A third of them turn right over.
// The path it has fallen also turns it, so a flake in a hurry tumbles faster and one at rest lies still.
void poseOf(vec3 b, vec3 c, vec3 p, float age, out vec3 e1, out vec3 e2, out vec3 n){
  float t = uTime + min(age, 0.) + dot(p, vec3(.9, 1.7, 1.2))*1.3;
  float round = 6.283*b.x + t*mix(-.5, .5, c.x), lean = c.y < .34 ? 6.283*c.z + t*(.35 + .45*b.y) : .75 + .8*sin(6.283*c.z + t*(.45 + .5*b.y)), spin = 6.283*b.z + t*mix(-.35, .35, c.z);
  float lie = smoothstep(0., .45, -age); lean = mix(lean, .10 + .5*c.y*c.y, lie);
  float cs = cos(spin), ss = sin(spin), cl = cos(lean), sl = sin(lean), cr = cos(round), sr = sin(round);
  e1 = vec3(cs*cl, cs*sl, ss); e2 = vec3(-ss*cl, -ss*sl, cs); n = vec3(-sl, cl, 0.);
  mat3 R = mat3(cr, 0., -sr, 0., 1., 0., sr, 0., cr); e1 = R*e1; e2 = R*e2; n = R*n;
}
/** Light on a scrap of ice at p: the sun mostly shines through it, so it is brightest against the light. */
vec3 lightOn(vec3 p, float sun, vec3 v){
  float mu = dot(-v, uSunDir), glow = .25 + .26*max(mu, 0.) + 1.1*pow(max(mu, 0.), 9.);
  float deep = mix(1., .38 + .62*smoothstep(-3.4, 5.5, p.y), uThick*(1. - .65*uNear)); // inside a thick cloud of snow it is darker below; who stands in it has eyes that adapt
  float high = uNight*(1. - .8*uThick)*smoothstep(-1.6, 3.0, p.y); // at night the light comes from the city below: up among the stars a flake is hardly seen
  vec3 s = uSunColor*sun*glow*deep + (uSkyColor*.62 + uGroundColor*.50 + uHaze.rgb*.12 + vec3(.010, .014, .022))*mix(1., deep, .6)*(1. - .72*high);
  if (uLamp > .004) { vec4 l = textureLod(uLightMap, planUv(p.xz), 0.); s += l.rgb * (exp(-abs(p.y - l.a)*1.05)*uLamp*.85); }
  for (int i = 0; i < 4; i++) { float r = uGlowPos[i].w; if (r > 0.) { vec3 d = uGlowPos[i].xyz - p; float a = max(1. - dot(d, d)/(r*r), 0.); s += uGlowCol[i]*a*a; } }
  for (int i = 0; i < 3; i++) { float r = uFlash[i].w; if (r > 0.) { vec3 d = uFlash[i].xyz - p; float a = max(1. - dot(d, d)/(r*r), 0.); s += uFlashCol[i]*a; } }
  return s;
}
/** Share of the haze between p and the eye that has replaced its light. */
float hazeAt(vec3 p){
  vec3 d = cameraPosition - p; float L = length(d); d /= L; float b = dot(p, d), c = dot(p, p) - 94.5;
  return 1. - exp(-clamp(-b + sqrt(max(b*b - c, 0.)), 0., L) * uHaze.a);
}
`;

export const FAR_VS = /* glsl */ `
${LOOK}
uniform vec2 uView;              // pixels per unit at distance 1; smallest flake in pixels
uniform float uShutter, uFade;
flat out vec4 vCol, vTurn; flat out vec2 vKind; // vKind: how much crystal shows, its design
void main(){
  int id = ${NEAR} + int(position.x); ivec2 ij = ivec2(id & ${COLS - 1}, id >> 8);
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vCol = vec4(0.); vTurn = vec4(1., 0., 0., 1.); vKind = vec2(0.);
  vec4 P = LOAD(tPos, ij), V = LOAD(tVel, ij); float age = P.w; vec3 p = P.xyz;
  float a = age >= 0. ? smoothstep(0., 1.5/(1. + 2.*length(V.xyz)), age) : 1. - smoothstep(1.6, 5.5, -age); // in a storm they must not cross the picture before they show
  a *= clamp((uFade - position.x)/600., 0., 1.);                              // the count changes one flake at a time
  a *= mix(1., smoothstep(uBox*.78, uBox*.98, distance(p, uCam)), uNear); // crystals take over near the lens
  vec4 e = viewMatrix * vec4(p, 1.); float dist = -e.z;
  if (a < .004 || dist < .06) return;
  float dust = step(1.5, V.w)*2.; V.w -= dust; vec3 r = dice(id, 1), b = dice(id, 2), c = dice(id, 3), v = normalize(cameraPosition - p);
  float R = radiusOf(r.x, dust) * (1. + max(.35*uNear, .55*smoothstep(8., 40., dist))), px = 2.*R*uView.x/dist, size = max(px, uView.y);
  a *= max(pow(px/size, 1.3), .24) * mix(1., .30 + .70*r.x, smoothstep(14., 40., dist)); // from the desk the small ones are a breath behind the large ones, not all alike
  vec3 e1, e2, n; poseOf(b, c, p, age, e1, e2, n);
  // fast flakes leave a short trail, like anything photographed
  vec3 ev = (viewMatrix*vec4(V.xyz, 0.)).xyz; vec2 run = ev.xy - e.xy/e.z*ev.z; float far = length(run);
  float trail = 1. + min(far*uShutter*uView.x/dist/size, 3.5); vec2 dir = run/max(far, 1e-4);
  float sharp = smoothstep(8., 15., px) * step(trail, 1.9) * step(dust, .5);
  float reach = trail*1.42, k = 1. - 1./trail; mat2 S = reach*mat2(1. - dir.x*dir.x*k, -dir.x*dir.y*k, -dir.x*dir.y*k, 1. - dir.y*dir.y*k);
  // Seen from afar it is still a tilted plate: an oval that opens and closes as it tumbles. Never quite edge on, or it would flicker.
  vec3 nv = (viewMatrix*vec4(n, 0.)).xyz; nv *= nv.z < 0. ? -1. : 1.; nv.z = max(nv.z, mix(.42, .2, sharp)); nv.xy = normalize(nv.xy + 1e-4)*sqrt(1. - nv.z*nv.z);
  e1 = (viewMatrix*vec4(e1, 0.)).xyz; e1 = normalize(e1 - nv*dot(e1, nv)); e2 = cross(nv, e1);
  mat2 I = mat2(e2.y, -e1.y, -e2.x, e1.x)/nv.z; if (size > 2.5) S = I*S;
  vTurn = vec4(S[0], S[1]);
  float glint = pow(max(dot(reflect(-uSunDir, n), v), 0.), 70.) * V.w + pow(abs(dot(n, normalize(uSunDir + v))), 160.) * V.w * .7;
  vec3 light = lightOn(p, V.w, v);
  vec3 body = vec3(.93, .965, 1.) * light;
  if (uGold > .01) body = mix(body, vec3(1.30, .72, .15) * dot(light, vec3(.42, .42, .16)), uGold);
  body += uSunColor * glint * mix(vec3(.9), vec3(2.6, 1.7, .55), uGold) * smoothstep(1., 4., size);
  if (uGold > .01) { float turn = abs(dot(n, v)); turn *= turn; body *= mix(1., .30 + 2.1*turn*turn, uGold); }
  float hz = hazeAt(p); body = mix(body, uHaze.rgb, hz); a *= 1. - hz*.35;
  a /= sqrt(trail);
  vCol = vec4(body, a); vKind = vec2(sharp, floor(c.x*16.));
  gl_Position = projectionMatrix * e; gl_Position.z -= .012*gl_Position.w/dist*(age < 0. ? 1.5 : 0.); gl_PointSize = size*reach;
}`;
export const FAR_FS = /* glsl */ `
uniform sampler2D tAtlas; uniform float uGold;
flat in vec4 vCol, vTurn; flat in vec2 vKind; layout(location = 0) out vec4 o;
${GLSL_FOLD}
void main(){
  vec2 q = mat2(vTurn.xy, vTurn.zw) * ((gl_PointCoord*2. - 1.)*vec2(1., -1.)), dx = dFdx(q), dy = dFdy(q);
  float d = min(dot(q, q)*.5, 1.), a = (1. - d)*(1. - d);                         // from afar: a soft white dot
  vec3 c = vCol.rgb;
  if (vKind.x > 0.) {
    float foot = max(length(dx), length(dy)), w = clamp(foot*.7, .5/TILE_PX, .13);
    vec4 t; vec2 bend; crystalOver(q, dx, dy, vKind.y, 0., clamp(log2(foot*TILE_PX) - 1., 0., COARSEST), t, bend);
    float body = smoothstep(w, -w, t.z), leaf = smoothstep(1.02, .94, max(abs(q.x)*.9, abs(q.y)));
    float ice = body*(.55 + .45*t.w); ice = mix(ice, leaf, uGold);
    c *= mix(1., .80 + .55*t.w, vKind.x); a = mix(a, ice, vKind.x);
  }
  a *= vCol.a; if (a < .004) discard;
  o = vec4(c*a, a);
}`;

// Near crystals: thin plates in space, one quad each. uMode 0 draws the near flakes of the simulation, uMode 1 the
// crystals lying on the ground round a macro camera: a jittered grid that belongs to the world while its window follows the lens.
export const GRID = 44,
  CELL = 0.036;
export const NEAR_VS = /* glsl */ `
${LOOK}
uniform int uMode; uniform ivec2 uCell; uniform vec4 uRest; // centre of the window, amount
uniform vec2 uClear;                                          // nothing may drift closer to the lens than this
uniform vec3 uLensAt;                                         // focus, aperture, the widest disc one step away
flat out float vSoft; out vec2 vQ; out vec3 vP; flat out vec3 vE1, vE2, vN, vLight, vShade; flat out vec4 vKind; // design, seed, alpha, sun; vShade: where its shadow falls, how dark
void main(){
  gl_Position = vec4(2., 2., 2., 1.); vQ = vec2(0.); vP = vE1 = vE2 = vN = vLight = vShade = vec3(0.); vKind = vec4(0.); vSoft = 0.;
  vec3 p, e1, e2, n, b, c; float R, a, sun;
  if (uMode == 0) {
    ivec2 ij = ivec2(gl_InstanceID & ${COLS - 1}, gl_InstanceID >> 8);
    vec4 P = LOAD(tPos, ij), V = LOAD(tVel, ij); float age = P.w; p = P.xyz;
    float rest = 5. + 6.*dice(gl_InstanceID, 2).z;
    a = age >= 0. ? smoothstep(0., 1.2/(1. + 2.*length(V.xyz)), age) : 1. - smoothstep(rest - 1.5, rest, -age);
    float d = distance(p, uCam); a *= smoothstep(uBox*.98, uBox*.78, d) * smoothstep(uClear.x, uClear.y, distance(p, cameraPosition)) * step(length(p), RIM + .01);
    if (a < .01) return;
    vec3 r = dice(gl_InstanceID, 1); b = dice(gl_InstanceID, 2); c = dice(gl_InstanceID, 3);
    sun = V.w; float dust = step(1.5, sun)*2.; sun -= dust; R = radiusOf(r.x, dust)*1.08*sqrt(a); a = 1.; poseOf(b, c, p, age, e1, e2, n);
    if (age < 0.) p.y += .25*R;
    else { // the lens melts its arms into one round spot: so it is drawn as one, turned to the eye
      float z = -(viewMatrix*vec4(p, 1.)).z; vSoft = smoothstep(.45, 1.1, uLensAt.z*min(z, uLensAt.y*max(uLensAt.x - z, 0.))/R);
      e1 = normalize(mix(e1, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), vSoft)); e2 = normalize(mix(e2, vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), vSoft));
    }
  } else {
    ivec2 g = ivec2(gl_InstanceID % ${GRID}, gl_InstanceID / ${GRID}) - ${GRID / 2} + uCell; int id = (g.x + 4096)*8192 + g.y + 4096;
    vec3 h = dice(id, 5); b = dice(id, 6); c = dice(id, 7);
    vec2 xz = (vec2(g) + .5 + (h.xy - .5)*.95)*${CELL};
    float d = distance(vec3(xz.x, uRest.y, xz.y), uRest.xyz); a = uRest.w * smoothstep(.76, .42, d + .1*h.x) * step(h.z, .25 + .5*vnoise(xz*7.));
    if (a < .01) return;
    float y = topAt(xz), e = .022, x0 = topAt(xz - vec2(e, 0.)), x1 = topAt(xz + vec2(e, 0.)), z0 = topAt(xz - vec2(0., e)), z1 = topAt(xz + vec2(0., e));
    if (max(max(abs(x0 - y), abs(x1 - y)), max(abs(z0 - y), abs(z1 - y))) > .035) return;   // not on the edge of things
    if (y < ${f(WATER)}) { y = x0 = x1 = z0 = z1 = ${f(WATER)}; }
    if (length(vec3(xz.x, y, xz.y)) > RIM) return;
    vec3 up = normalize(vec3(x0 - x1, 2.*e, z0 - z1));
    R = mix(.0055, .020, b.x*b.x*b.x) * a; a = 1.;
    float turn = 6.283*b.y, tilt = .12 + .75*c.y*c.y, way = 6.283*c.z;
    vec3 s = normalize(cross(up, vec3(.31, .02, .95))), t = cross(up, s); n = normalize(up + (s*cos(way) + t*sin(way))*tilt);
    s = normalize(cross(n, vec3(.31, .02, .95))); t = cross(n, s); e1 = s*cos(turn) + t*sin(turn); e2 = cross(n, e1);
    p = vec3(xz.x, y, xz.y) + up*(.002 + R*tilt*.45); sun = sunAt(p, .06, 8);
    vShade = vec3(vec2(dot(uSunDir, e1), dot(uSunDir, e2)) * (-.16/max(dot(uSunDir, up), .35)), .42*sun*smoothstep(.02, .25, dot(uSunDir, up)) + .10);
  }
  vec3 v = normalize(cameraPosition - p);
  vQ = position.xy*1.08; vP = p + (e1*vQ.x + e2*vQ.y)*R;
  vE1 = e1; vE2 = e2; vN = n; vKind = vec4(floor(c.x*16.), b.z, a, sun); vLight = lightOn(p, vShade.z > 0. ? sun*.55 : sun, v) + uSunColor*(vShade.z > 0. ? .42*sun*max(n.y, 0.)*max(dot(n, uSunDir), 0.) : 0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
export const NEAR_FS = /* glsl */ `
${GLSL_UNIFORMS}
uniform vec4 uHaze; uniform sampler2D tAtlas;
flat in float vSoft; in vec2 vQ; in vec3 vP; flat in vec3 vE1, vE2, vN, vLight, vShade; flat in vec4 vKind; layout(location = 0) out vec4 o;
${GLSL_FOLD}
/** What the ice shows of its surroundings when it bends the view that way. */
vec3 around(vec3 d){
  vec3 c = mix(uGroundColor*1.1, uHaze.rgb*.8 + uSkyColor*.3, smoothstep(-.35, .12, d.y)); c = mix(c, uSkyColor*1.1, smoothstep(.1, .85, d.y));
  float s = max(dot(d, uSunDir), 0.); return c + uSunColor*vKind.w*(pow(s, 24.)*.55 + pow(s, 5.)*.10);
}
void main(){
  vec2 dx = dFdx(vQ), dy = dFdy(vQ), bend; float foot = max(length(dx), length(dy)), lod = log2(max(foot*TILE_PX, .7)); vec4 t;
  if (foot > .022) crystalOver(vQ, dx, dy, vKind.x, vKind.y, clamp(lod - 1., 0., COARSEST), t, bend);
  else { mat2 back; crystalAt(vQ, vKind.x, vKind.y, lod, t, back); bend = back*(t.xy*2. - 1.); }
  lod = min(lod, COARSEST);
  vec3 v = normalize(cameraPosition - vP), n0 = vN * (dot(vN, v) < 0. ? -1. : 1.);
  float w = clamp(foot*.8, .5/TILE_PX, .13), body = smoothstep(w, -w, t.z), wall = 0.;
  if (foot < .045) { // close enough to see that it is a plate: its other face shows through the ice, shifted by the angle of view
    vec4 b; mat2 no; crystalAt(vQ - vec2(dot(v, vE1), dot(v, vE2))*(.038/max(dot(v, n0), .2)), vKind.x, vKind.y, lod, b, no);
    float under = smoothstep(w, -w, b.z)*smoothstep(1.075, 1.03, max(abs(vQ.x), abs(vQ.y))); wall = max(under - body, 0.); t.w = max(t.w, b.w*.55*under); body = max(body, under);
  }
  float far = max(smoothstep(.13, .24, foot), vSoft); // too small to draw, or too blurred: a soft dot, like its far brothers
  float leaf = smoothstep(w, -w, max(max(abs(vQ.x)*.92, abs(vQ.y)*1.05), dot(abs(vQ), vec2(.72))) - .93);
  float shape = mix(mix(body, leaf, uGold), pow(max(1. - dot(vQ, vQ)*.86, 0.), 1.7), far);
  float shade = 0.; if (vShade.z > 0. && shape < .97) { vec4 s; mat2 no; crystalAt(vQ - vShade.xy, vKind.x, vKind.y, max(lod, COARSEST - .4), s, no); shade = vShade.z*smoothstep(.07, -.06, s.z)*smoothstep(1.08, .9, max(abs(vQ.x), abs(vQ.y))); }
  if (max(shape, shade)*vKind.z < mix(.03, .14, far)) discard;
  vec2 g = bend*(1. - max(uGold, far)); vec3 slope = vE1*g.x + vE2*g.y, n = normalize(n0 + slope*1.5 + (vE1*vQ.x + vE2*vQ.y)*.14);
  float rim = smoothstep(-.030 - w, -.004, t.z), milk = mix(clamp((vShade.z > 0. ? .13 : .22) + .66*t.w + .50*rim + .45*wall, 0., 1.), .85, far);
  float fres = .04 + .42*pow(1. - clamp(dot(n0, v), 0., 1.), 5.)*(.55 + .45*t.w);
  // light bends a little differently by colour, so a steep facet has a coloured edge
  vec3 through = vec3(around(normalize(-v + slope*.62)).r, around(normalize(-v + slope*.72)).g, around(normalize(-v + slope*.84)).b);
  vec3 h = normalize(v + uSunDir); float spec = pow(max(dot(n, h), 0.), 220.)*7. + pow(max(dot(n, h), 0.), 30.)*.5;
  vec3 c = mix(through*1.05, vLight*vec3(.95, .975, 1.), milk*.72) + around(reflect(-v, n))*fres*1.4 + uSunColor*vKind.w*spec;
  c += vLight*(.60*rim + .40*t.w)*(1. - far)/(1. + 3.*dot(vLight, vec3(.3, .5, .2)));  // in dim light the ridges and the rim still catch what there is
  // In the air a clear plate shows mostly the soft world it bends, not the world behind it: that one would look razor sharp inside a plate in focus.
  float a = clamp(milk*.85 + (vShade.z > 0. ? 0. : .38*(1. - milk)) + fres + spec*.4 + .12*rim, .16, 1.);
  if (uGold > .01) { // beaten gold: crumpled into a few flat facets, no two leaves alike, each bright only where it faces the light
    vec2 tip = vec2(0.); float first = 9., next = 9.;
    for (int i = 0; i < 6; i++) {
      vec2 r = fract(vec2(.7549, .5698)*float(i) + vKind.y*vec2(1., 7.31)); float q = distance(vQ, r*2. - 1.);
      if (q < first) { next = first; first = q; tip = fract(r*vec2(17.3, 23.7) + vKind.y*3.) - .5; } else next = min(next, q);
    }
    tip *= smoothstep(0., 2.*foot + .03, next - first)*(1. - far); vec3 m = normalize(n0 + (vE1*tip.x + vE2*tip.y)*.62);
    float s = pow(max(dot(m, h), 0.), 26.), lies = step(.001, vShade.z);
    vec3 leafCol = vec3(1., .53, .10)*(dot(vLight, vec3(.42, .42, .16))*mix(.6, .42, lies) + around(reflect(-v, m))*mix(1.2, .85, lies))*(1. + 1.1*tip.x) + uSunColor*vec3(1.5, .95, .32)*s*2.2;
    c = mix(c, leafCol, uGold); a = mix(a, 1., uGold);
  }
  a *= shape*vKind.z;
  vec3 d = cameraPosition - vP; c = mix(c, uHaze.rgb, 1. - exp(-length(d)*uHaze.a));
  shade *= vKind.z*(1. - a); o = vec4(c*a + uSkyColor*.10*shade, a + shade);
}`;
