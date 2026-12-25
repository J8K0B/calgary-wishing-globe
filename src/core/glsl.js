// Shared GLSL (GLSL ES 3.00 via three's defines). Import the strings you need, or use
// makeMaterial() in material.js, which includes all of them for you.

export const GLSL_UNIFORMS = /* glsl */ `
#ifndef GLOBE_UNIFORMS
#define GLOBE_UNIFORMS
uniform float uTime;
uniform vec4 uWind;          // xyz direction, w strength
uniform vec2 uWindRun;       // how far the gusts have travelled along x and z
uniform float uShake;        // 0..1 energy of the current shake
uniform vec3 uShakeOff;      // momentary slosh of the liquid, world units
uniform float uNight;        // 0 day .. 1 night
uniform float uLamp;         // 0..1 lanterns and windows lit
uniform float uSnowCover;    // 0..1 how much settled snow lies on things
uniform float uGold;         // 0..1 snow turned to gold
uniform vec3 uSunDir;        // direction TO the key light (sun by day, moon by night)
uniform vec3 uSunColor;
uniform vec3 uSkyColor;      // ambient from above
uniform vec3 uGroundColor;   // ambient from below
uniform sampler2D uTopMap;   // r: height of the highest solid thing above each ground point, g/b: blurred heights
uniform sampler2D uSnowMap;  // r: fresh snow depth 0..1, g: pressed (footprints, writing) 0..1
uniform sampler2D uLightMap; // rgb: lantern light pooled on the ground plan, a: mean lamp height
uniform sampler2D uInk;      // atlas for run-time writing
uniform vec4 uHover;         // touchable under the pointer: xyz centre, w radius
uniform float uHoverAmt;
uniform vec4 uGlowPos[4];    // moving magical lights: xyz, w radius
uniform vec3 uGlowCol[4];
#endif
`;

export const GLSL_NOISE = /* glsl */ `
#ifndef GLOBE_NOISE
#define GLOBE_NOISE
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
/** A flame's unrest, -1..1: it never comes round again. s: whose flame, 0..1. */
float unrest(float t, float s){ float i = floor(t += s*97.), f = t - i; f = f*f*(3.-2.*f); return mix(hash11(i + s*13.), hash11(i + 1. + s*13.), f)*2. - 1.; }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y);
}
/** hash13 at the eight corners of a cell. What the corners have in common is worked out once, so this costs half of eight separate calls, and gives the
 *  same numbers. In both vectors the order is (0,0), (1,0), (0,1), (1,1) in x, y; lo lies at z, hi at z + 1. */
void corners(vec3 i, out vec4 lo, out vec4 hi){
  vec3 a = fract(i*.1031), b = fract((i + 1.)*.1031);
  vec4 x = vec4(a.x, b.x, a.x, b.x), y = vec4(a.yy, b.yy), s = x + y, e = y*(y + 31.32) + 31.32*x, k = 2.*x + 31.32, d = e + a.z*k, g = e + b.z*k;
  lo = fract((s + 2.*d)*(a.z + d)); hi = fract((s + 2.*g)*(b.z + g));
}
float vnoise(vec3 p){
  vec3 i = floor(p), f = p - i; f = f*f*(3.-2.*f); vec4 lo, hi; corners(i, lo, hi);
  vec4 m = mix(lo, hi, f.z); vec2 n = mix(m.xy, m.zw, f.y); return mix(n.x, n.y, f.x);
}
// value noise with its exact gradient: x value, yzw d/dp. Little more than vnoise.
vec4 vnoised(vec3 p){
  vec3 i = floor(p), f = p - i, u = f*f*(3.-2.*f), du = 6.*f*(1.-f); vec4 lo, hi; corners(i, lo, hi);
  vec4 m = mix(lo, hi, u.z), r = hi - lo; vec2 n = mix(m.xz, m.yw, u.x), q = mix(r.xy, r.zw, u.y); // m: squeezed along z; n: along x as well
  return vec4(mix(n.x, n.y, u.y), du * vec3(mix(m.y - m.x, m.w - m.z, u.y), n.y - n.x, mix(q.x, q.y, u.x)));
}
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s/.9375; }
float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s/.9375; }
float fbm2(vec3 p){ return (vnoise(p)*.667 + vnoise(p*2.03+17.1)*.333); }
// x: distance to nearest cell point, y: distance to the second, z: cell id 0..1
vec3 worley(vec3 p){
  vec3 i = floor(p), f = fract(p); float d1=9., d2=9., id=0.;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 g = vec3(x,y,z); vec3 h = hash33(i+g); vec3 r = g + h - f; float d = dot(r,r);
    if(d<d1){ d2=d1; d1=d; id=h.x; } else if(d<d2){ d2=d; }
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
#endif
`;

// Vertex-side motion shared by everything that hangs, sways or rings.
export const GLSL_WIND = /* glsl */ `
#ifndef GLOBE_WIND
#define GLOBE_WIND
vec3 windAt(vec3 p){
  float travel = vnoise(vec3(p.x*.35 - uWindRun.x, p.y*.3, p.z*.35 - uWindRun.y));
  float g = uWind.w * (.45 + 1.1*travel);
  return vec3(uWind.x*g, .12*g*(vnoise(vec3(p.x*.8, uTime*.3, p.z*.8))*2.-1.), uWind.z*g);
}
// m: x bend weight (0 at the fixed end, 1 at the free end), y phase, z jingle weight
vec3 swayOffset(vec3 wp, vec4 m){
  if (m.x + m.z < .002) return vec3(0.);
  vec3 w = windAt(wp);
  float ph = m.y * 6.2831;
  float flutter = sin(uTime*(2.3 + 1.7*m.y) + ph + wp.x*3.1) * .55 + sin(uTime*(5.1 + 2.3*m.y) + ph*2.3 + wp.y*9.) * .25;
  vec3 side = vec3(-uWind.z, 0., uWind.x);
  vec3 o = (w * (.16 + .05*flutter) + side * flutter * .035 * (.3 + uWind.w)) * m.x;
  // a shake whips hanging things and makes small ones jingle
  float whip = uShake * (sin(uTime*17. + ph) * .10 + sin(uTime*29. + ph*1.7) * .05);
  o += (side * whip + vec3(uWind.x, .25*sin(uTime*23.+ph), uWind.z) * whip * .8 - uShakeOff * .35) * max(m.x, m.z*.35);
  o.y -= dot(o.xz, o.xz) * .9 * m.x; // hang on an arc rather than stretch
  return o;
}
#endif
`;

// Fragment-side helpers: top-down maps, local light, snow.
export const GLSL_SURFACE = /* glsl */ `
#ifndef GLOBE_SURFACE
#define GLOBE_SURFACE
#define MAP_HALF 9.6
struct Surf {
  vec3 albedo;    // linear
  float rough;
  float metal;
  vec3 emissive;  // linear HDR
  float height;   // procedural relief in world units, turned into a bump normal by screen derivatives (blocky if fine)
  vec3 dq;        // slope of further relief d(height)/dq in object space: exact, so prefer it for fine detail
  vec2 dg;        // the same in grain space, d(height)/dg
  float ao;       // 0 dark .. 1 open; multiplies ambient light
  float snowable; // 0 never takes snow .. 1 takes snow when facing up and open to the sky
  float snow;     // out: how much snow ended up here (set it yourself to force snow)
  float sss;      // soft light bleeding through: snow .5, paper .8, wax, leaves .4
  float sparkle;  // 0..1 view-dependent glints
};
vec2 planUv(vec2 xz){ return xz / (2.*MAP_HALF) + .5; }
/** 1 where nothing solid hangs above this point, 0 under roofs and lintels. Four texels are judged one by one and the answers
 *  blended: a height filtered between roof and ground says "covered" too early, and the edge of the snow would show the texels as teeth. */
float openSky(vec3 p, float slack){
  ivec2 m = textureSize(uTopMap, 0) - 1; vec2 g = planUv(p.xz) * vec2(m + 1) - .5, f = fract(g); ivec2 i = ivec2(floor(g)), z = ivec2(0);
  vec4 top = vec4(texelFetch(uTopMap, clamp(i, z, m), 0).r, texelFetch(uTopMap, clamp(i + ivec2(1, 0), z, m), 0).r, texelFetch(uTopMap, clamp(i + ivec2(0, 1), z, m), 0).r, texelFetch(uTopMap, clamp(i + 1, z, m), 0).r);
  vec4 o = 1. - smoothstep(vec4(slack), vec4(slack + .10), top - p.y);
  return mix(mix(o.x, o.y, f.x), mix(o.z, o.w, f.x), f.y);
}
/** Cheap large-scale occlusion from the blurred height plan: darkens the foot of things. */
float planAO(vec3 p, vec3 n){
  vec2 uv = planUv(p.xz + n.xz * .10);
  vec4 t = texture(uTopMap, uv);
  float near = clamp((t.g - p.y) * 1.9, 0., 1.);
  float wide = clamp((t.b - p.y) * .55, 0., 1.);
  float up = .55 + .45 * clamp(n.y, 0., 1.);
  return 1. - clamp(near*.62*up + wide*.42, 0., .82);
}
/** Lantern light gathered on the ground plan, already multiplied by the lamp level. */
vec3 lanternLight(vec3 p, vec3 n){
  if (uLamp < .004) return vec3(0.);
  vec2 uv = planUv(p.xz);
  vec4 l = texture(uLightMap, uv);
  float e = 1./128.;
  float lum = dot(l.rgb, vec3(.33));
  float gx = dot(texture(uLightMap, uv + vec2(e,0.)).rgb, vec3(.33)) - lum;
  float gz = dot(texture(uLightMap, uv + vec2(0.,e)).rgb, vec3(.33)) - lum;
  vec3 dir = vec3(gx, max(.35*lum, .02), gz) + vec3(0., (l.a - p.y) * lum * .9, 0.);
  float wrap = clamp(dot(n, normalize(dir + 1e-5)) * .62 + .38, 0., 1.);
  float fall = exp(-abs(p.y - l.a) * 1.15);
  float flick = .93 + .07 * sin(uTime*7.317 + p.x*2.) * sin(uTime*3.094 + p.z*1.7); // together they come round after hours
  return l.rgb * wrap * fall * uLamp * flick;
}
vec3 glowLight(vec3 p, vec3 n){
  vec3 s = vec3(0.);
  for (int i=0;i<4;i++){
    vec3 d = uGlowPos[i].xyz - p; float r = uGlowPos[i].w; float q = dot(d,d);
    if (r > 0. && q < r*r) {
      float a = 1. - q/(r*r);
      s += uGlowCol[i] * a*a * clamp(dot(n, normalize(d))*.6+.4, 0., 1.);
    }
  }
  return s;
}
/** Glints that stay about a pixel or two wide at any zoom. p: stable object-space position. */
float glints(vec3 p, vec3 n, vec3 v, vec3 l, float px){
  float lod = max(px, 1e-5) * 2.2;
  float k = exp2(floor(log2(1. / lod)));
  vec3 q = p * min(k, 900.);
  vec3 id = floor(q); vec3 h = hash33(id);
  vec3 c = fract(q) - .5 - (h-.5)*.5;
  float spot = smoothstep(.34, .10, length(c));
  vec3 facet = normalize(h*2.-1. + n*1.1);
  float align = pow(max(dot(reflect(-l, facet), v), 0.), mix(40., 20., uNight)); // by moonlight more of them answer
  float tw = pow(max(dot(facet, normalize(v + l)), 0.), 90.);
  return spot * (align*.8 + tw*.6) * step(mix(.80, .56, uNight), h.y) * mix(.45, 1., smoothstep(.03, .004, px));
}
#endif
`;
