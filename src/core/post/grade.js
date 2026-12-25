import { DataTexture, RGBAFormat, UnsignedByteType, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { makeRng } from '../random.js';
import { GLSL_SOFTNESS } from './optics.js';

// Shaders for the light in the lens and the final print: bloom, jewel, ripple, filmic curve, paper.

/** First step of the glow: only what outshines paper white, taken from the picture as the lens left it. */
export const BLOOM_FIRST = /* glsl */ `
varying vec2 u; uniform sampler2D t, tSoft; uniform vec2 px; uniform float soft, maxR, threshold;
${GLSL_SOFTNESS}
vec3 S(vec2 o){
  vec4 a = texture2D(t, u+o*px); vec3 c = max(a.rgb, vec3(0.));
  if (soft > .5) { vec4 b = texture2D(tSoft, u+o*px); c = mix(c, b.rgb, 1.-(1.-softness(abs(a.a)*maxR))*(1.-b.a)); }
  float l = max(c.r, max(c.g, c.b)), k = clamp((l - threshold)/(threshold*.8), 0., 1.);
  return c*k*k*(3.-2.*k)/(1. + l*.12);
}
void main(){ gl_FragColor = vec4((S(vec2(-1.)) + S(vec2(1.,-1.)) + S(vec2(-1.,1.)) + S(vec2(1.)))*.25, 1.); }`;

export const BLOOM_DOWN = /* glsl */ `
varying vec2 u; uniform sampler2D t; uniform vec2 px;
void main(){
  vec3 a = texture2D(t,u).rgb*4.;
  a += texture2D(t,u+px*vec2(-1.)).rgb + texture2D(t,u+px*vec2(1.,-1.)).rgb + texture2D(t,u+px*vec2(-1.,1.)).rgb + texture2D(t,u+px).rgb;
  gl_FragColor = vec4(a*.125, 1.);
}`;

export const BLOOM_UP = /* glsl */ `
varying vec2 u; uniform sampler2D t, tBase; uniform vec2 px; uniform float k;
void main(){
  vec3 s = (texture2D(t,u+px*vec2(-1.,0.)).rgb + texture2D(t,u+px*vec2(1.,0.)).rgb + texture2D(t,u+px*vec2(0.,-1.)).rgb + texture2D(t,u+px*vec2(0.,1.)).rgb)
    + (texture2D(t,u+px*vec2(-.5)).rgb + texture2D(t,u+px*vec2(.5,-.5)).rgb + texture2D(t,u+px*vec2(-.5,.5)).rgb + texture2D(t,u+px*vec2(.5)).rgb)*2.;
  gl_FragColor = vec4(mix(texture2D(tBase,u).rgb, s/12., k), 1.);
}`;

export const GLSL_TONE = /* glsl */ `
// a filmic curve, half per channel and half on the brightest one, so vermilion stays vermilion while it brightens
vec3 curve(vec3 x){ return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); }
vec3 tone(vec3 c){
  c *= .78; float m = max(c.r,max(c.g,c.b)); vec3 pc = curve(c); float mm = curve(vec3(m)).r;
  vec3 hp = c/max(m,1e-4)*mm; hp = mix(hp, vec3(mm), smoothstep(1.4,9.,m)*.7);
  return clamp(mix(pc, hp, .5), 0., 1.);
}
vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055, step(.0031308,c)); }`;

export const FINAL = /* glsl */ `
varying vec2 u;
uniform sampler2D t, tSoft, tCoc, tBloom, tPaper; uniform vec2 px, res; uniform vec4 flare, ripple; uniform vec3 flareColor, tint, lift;
uniform float soft, maxR, time, exposure, saturation, contrast, vignette, grain, grainSize, bloom, flash, fade;
${GLSL_SOFTNESS}
${GLSL_TONE}
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float C(vec2 p){ return texture2D(tCoc,p).r*2. - 1.; }

/** A cut jewel: eight long rays of unequal length that taper to nothing, sixteen hairs between them, a white core, one faint ring that parts the colours. */
vec3 jewel(vec2 p, float a){
  float r = length(p), an = atan(p.y, p.x), grow = .55 + .45*a; vec3 s = vec3(0.);
  float core = .0011/(r*r + .00055*grow) + .010/(r + .012);
  s += mix(flareColor, vec3(1.), .75)*core*.42;
  for(int i=0;i<4;i++){
    float g = .26 + float(i)*.7853982; vec2 d = vec2(cos(g), sin(g)); float al = dot(p,d), pe = abs(dot(p, vec2(-d.y,d.x)));
    float len = (i==0||i==2 ? .62 : .34)*(al > 0. ? 1. : .86)*grow*(i==2 ? .8 : 1.), k = clamp(1.-abs(al)/len, 0., 1.), w = .0036*k + .0004;
    s += mix(flareColor, vec3(1.), k*k*.7)*k*k*w/(w + pe*pe/w*1.3)*(i==0||i==2 ? 1.5 : .85);
  }
  float hair = pow(abs(cos(an*8. + .6)), 90.)*(.5+.5*cos(an*5.+1.)); s += flareColor*hair*exp(-r*11./grow)*.5;
  float q = (r - .185*grow); s += (vec3(exp(-((q-.006)*85.)*((q-.006)*85.)), exp(-(q*85.)*(q*85.)), exp(-((q+.006)*85.)*((q+.006)*85.)))*.7 + .3*flareColor*exp(-(q*60.)*(q*60.)))*.085;
  return s*a;
}

void main(){
  vec2 p = u; float asp = res.x/res.y, glint = 0.;
  if (ripple.z > .002) { // a ring of clear water running outward
    vec2 d = (u - ripple.xy)*vec2(asp,1.); float r = length(d), w = .07 + .10*ripple.z, x = (r - ripple.z*1.3)/w;
    float a = exp(-x*x*1.6)*smoothstep(0.,.06,ripple.z)*(1.-smoothstep(.55,1.,ripple.z));
    p -= d/max(r,1e-4)/vec2(asp,1.)*sin(x*2.4)*a*.021; glint = a*(max(cos(x*2.4),0.)*.16 - .05);
    p = clamp(p, px*.5, 1.-px*.5);
  }
  vec3 c = max(texture2D(t,p).rgb, vec3(0.)); // should a pixel ever have no value, it is black and not the hole that eats its neighbors
  if (soft > .5) {
    vec4 b = texture2D(tSoft,p); float q = C(p), k = softness(abs(q)*maxR);
    if (q > 0. && k > .02) {
      // Next to the outline of a sharp thing: this pixel is partly the thing, partly what lies behind it. Work out how much of each,
      // and blur only what is behind, so that a sharp edge before a soft distance stays as smooth as antialiasing made it.
      vec2 o = vec2(0.); float m = q, e;
      e = C(p+vec2(px.x,0.)); if (e < m) { m = e; o = vec2(px.x,0.); }   e = C(p-vec2(px.x,0.)); if (e < m) { m = e; o = vec2(-px.x,0.); }
      e = C(p+vec2(0.,px.y)); if (e < m) { m = e; o = vec2(0.,px.y); }   e = C(p-vec2(0.,px.y)); if (e < m) { m = e; o = vec2(0.,-px.y); }
      if (softness(abs(m)*maxR) < k - .15) {
        vec3 thing = texture2D(t,p+o).rgb, d = thing - b.rgb;
        c = b.rgb + d*clamp(dot(c - b.rgb, d)/max(dot(d,d), 1e-6), 0., 1.); k = 0.;
      }
    }
    c = mix(c, b.rgb, 1. - (1.-k)*(1.-b.a));
  }
  c += texture2D(tBloom,p).rgb*bloom;
  c *= 1. + glint;
  if (flare.z > .002) c += jewel((u - flare.xy)*vec2(asp,1.)/flare.w, flare.z)*3./exposure;
  c = max(c*exposure*tint + lift + flash, vec3(0.));
  c = tone(c);
  float l = dot(c, vec3(.2126,.7152,.0722));
  c = max(mix(vec3(l), c, saturation), 0.);
  c += vec3(.0008,.0020,.0062)*(1.-smoothstep(0.,.10,l)); // the darkest dark is a deep blue
  c = toSRGB(clamp(c,0.,1.));
  c = mix(c, c*c*(3.-2.*c), clamp(contrast-1., -1., 1.)*1.6); // contrast as a gentle S: nothing clips
  vec2 q = u-.5; q.x *= mix(1., asp, .55);
  c *= 1. - vignette*vec3(.86,.69,.34)*smoothstep(.16,1.05,dot(q,q)*2.1);
  vec4 paper = texture2D(tPaper, gl_FragCoord.xy*grainSize);
  c *= 1. + (paper.r - .5)*grain*3.2*(1.-l*.35);
  c *= 1. - fade;
  c += (h12(gl_FragCoord.xy + fract(time)*61.) + h12(gl_FragCoord.yx*1.13 + 7.) - 1.)/255.; // dither: no bands in the night sky
  gl_FragColor = vec4(c, 1.);
}`;

/** A small tile of handmade paper. r: fine grain, g: long fibres, b: cloudy thickness, a: flecks. */
export function paperTexture(N = 256) {
  const rnd = makeRng(1831),
    n2 = N * N,
    white = new Float32Array(n2),
    fine = new Float32Array(n2),
    fib = new Float32Array(n2),
    fleck = new Float32Array(n2);
  for (let i = 0; i < n2; i++) white[i] = rnd() - 0.5;
  const at = (x, y) => ((y + N) % N) * N + ((x + N) % N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      fine[y * N + x] =
        white[at(x, y)] * 0.62 + (white[at(x + 1, y)] + white[at(x, y + 1)] + white[at(x - 1, y)] + white[at(x, y - 1)]) * 0.3;
  for (let i = 0; i < 300; i++) {
    // kozo fibres: long, thin, slightly curled
    let x = rnd() * N,
      y = rnd() * N,
      a = rnd() * Math.PI * 2;
    const len = 14 + rnd() * 46,
      turn = (rnd() - 0.5) * 0.09,
      s = (rnd() < 0.55 ? 1 : -1) * (0.35 + rnd() * 0.65);
    for (let j = 0; j < len; j++) {
      const k = Math.sin((j / len) * Math.PI),
        xi = Math.floor(x),
        yi = Math.floor(y),
        fx = x - xi,
        fy = y - yi;
      fib[at(xi, yi)] += s * k * (1 - fx) * (1 - fy);
      fib[at(xi + 1, yi)] += s * k * fx * (1 - fy);
      fib[at(xi, yi + 1)] += s * k * (1 - fx) * fy;
      fib[at(xi + 1, yi + 1)] += s * k * fx * fy;
      x += Math.cos(a);
      y += Math.sin(a);
      a += turn;
    }
  }
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(rnd() * N),
      y = Math.floor(rnd() * N),
      s = 0.4 + rnd() * 0.6;
    fleck[at(x, y)] = s;
    if (rnd() < 0.5) fleck[at(x + 1, y)] = s * 0.6;
  }
  const M = 8,
    cells = Array.from({ length: M * M }, () => rnd()),
    sm = (t) => t * t * (3 - 2 * t);
  const cloud = (x, y) => {
    const X = (x / N) * M,
      Y = (y / N) * M,
      i = Math.floor(X),
      j = Math.floor(Y),
      f = sm(X - i),
      g = sm(Y - j),
      c = (a, b) => cells[(b % M) * M + (a % M)];
    return (c(i, j) * (1 - f) + c(i + 1, j) * f) * (1 - g) + (c(i, j + 1) * (1 - f) + c(i + 1, j + 1) * f) * g;
  };
  const out = new Uint8Array(n2 * 4),
    byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      out[i * 4] = byte(0.5 + fine[i] * 0.42 + fib[i] * 0.16);
      out[i * 4 + 1] = byte(0.5 + fib[i] * 0.42);
      out[i * 4 + 2] = byte(cloud(x, y));
      out[i * 4 + 3] = byte(fleck[i]);
    }
  const t = new DataTexture(out, N, N, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
