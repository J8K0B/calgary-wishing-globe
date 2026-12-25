import { DataTexture, RedFormat, HalfFloatType, LinearFilter, DataUtils, Vector3 } from 'three';
import { R, R_IN } from '../layout.js';

// Shaders for the lens: how far away is what we see, how blurred is it, and what does the blur look like.
//
//   coc     full size, one byte: signed circle of confusion, .5 sharp, below: nearer than the focus, above: farther
//   half    the picture at half size (a quarter on the low tier) with its circle in alpha
//   low     the same at half of that, for wide circles: one tap then covers what several would
//   reach   per tile, how far blurred things in the foreground spread into it
//   bokeh   gathers round discs. rgb: the soft picture, a: how much of the pixel is covered by blurred foreground
// The last pass (grade.js) mixes sharp and soft at full size.

/** What the camera sees at a point of the screen, whichever scene it belongs to. */
export const GLSL_SEEN = /* glsl */ `
uniform highp sampler2D tIn, tRoom; uniform sampler2D tBend; uniform vec4 uFrame, uKeep; // how the picture of the world inside lies on the window, and how far it goes
uniform vec4 uLens;   // near, far, tan of half the field of view across and up
uniform vec3 uBall;   // centre of the glass, in view space
uniform vec3 uUp;     // the world's up, in view space
uniform float uOut;   // 1 when the camera is outside the glass
uniform float uFrost; // 1 when the glass is covered with ice: then the eye stops at the glass
float lin(float d){ return uLens.x*uLens.y/(uLens.y - d*(uLens.y - uLens.x)); }
/** x: distance along the view axis   y: 1 a thing, 0 the open sky   z: 1 the world under the glass, 0 the room */
vec3 seen(vec2 u){
  vec3 rd = vec3((u*2.-1.)*uLens.zw, -1.);
  float a = dot(rd,rd), b = dot(rd,uBall), c = dot(uBall,uBall);
  if (uOut < .5) {
    float dome = (b + sqrt(max(b*b - a*(c - ${(R_IN * R_IN).toFixed(3)}), 0.)))/a, z = lin(texture2D(tIn,u).r);
    return vec3(min(z, dome), step(z, dome - .12), 1.);
  }
  float zr = lin(texture2D(tRoom,u).r), q = b*b - a*(c - ${(R * R).toFixed(1)});
  if (q > 0.) {
    float s = sqrt(q), front = (b-s)/a, back = (b+s)/a;
    if (front > 0. && zr > front - .2 && dot(rd*front - uBall, uUp) > -4.) { // nothing stands before the glass here: look through it
      float D = sqrt(c); vec3 ax = uBall/D, d = rd/sqrt(a), side = d - ax*dot(ax,d);
      float si = length(side), edge = ${R.toFixed(1)}/D, s2 = edge*texture2D(tBend, vec2(clamp(si/edge,0.,1.)*63./64. + .5/64., .5)).r;
      vec3 e = ax*sqrt(max(1.-s2*s2, 0.)) + side/max(si,1e-5)*s2;
      float z = lin(texture2D(tIn, clamp((e.xy/-e.z/uLens.zw*.5+.5 - uFrame.xy)*uFrame.zw, max(uKeep.xy, vec2(0.)), min(uKeep.zw, vec2(1.)))).r);
      return vec3(min(z, back), step(z, back - .12), 1.);
    }
  }
  return vec3(zr, step(zr, uLens.y*.97), 0.);
}`;

export const COC = /* glsl */ `
varying vec2 u; ${GLSL_SEEN}
uniform vec4 uFocus; // focus distance, aperture under the glass, aperture in the room, tilt-shift
void main(){
  vec3 s = seen(u); float z = s.x, f = uFocus.x, d = z - f, c;
  if (s.z > .5) c = d/z*uFocus.y*(1.-uFrost);
  else c = sign(d)*max(abs(d) - f*.25, 0.)/z*uFocus.z; // the whole globe stays sharp, the desk melts away before and behind it
  float y = u.y*2.-1.; c += uFocus.w*y*abs(y);
  gl_FragColor = vec4(clamp(c,-1.,1.)*.5+.5, 0., 0., 1.);
}`;

/** Shrink colour and circle together. Blurred pixels outweigh sharp ones, so a sharp edge never bleeds into the blur behind it. */
export const HALF = (from) => /* glsl */ `
varying vec2 u; uniform sampler2D t, tCoc; uniform vec2 px; uniform float soft;
void main(){
  vec3 c = vec3(0.); float w = 0., k = 0., kw = 0.;
  for(int i=0;i<4;i++){
    vec2 o = u + (vec2(i&1, i>>1)*2.-1.)*px; vec4 s = texture2D(t, o); s.rgb = clamp(s.rgb, vec3(0.), vec3(32.));
    float q = ${from === 'half' ? 's.a' : 'soft > .5 ? texture2D(tCoc, o).r*2.-1. : 0.'};
    float l = (.02 + abs(q)*(q < 0. ? 3. : 1.)), g = l/(1. + max(s.r, max(s.g, s.b)));
    c += s.rgb*g; w += g; k += q*l; kw += l;
  }
  gl_FragColor = vec4(c/w, k/kw);
}`;

export const REACH = /* glsl */ `
uniform sampler2D t; uniform int size;
void main(){
  ivec2 b = ivec2(gl_FragCoord.xy)*size, e = textureSize(t,0)-1; float m = 0.;
  for(int y=0;y<size;y++) for(int x=0;x<size;x++) m = max(m, -texelFetch(t, min(b+ivec2(x,y), e), 0).a);
  gl_FragColor = vec4(m,0.,0.,1.);
}`;
export const SPREAD = /* glsl */ `
uniform sampler2D t;
void main(){
  ivec2 b = ivec2(gl_FragCoord.xy), e = textureSize(t,0)-1; float m = 0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) m = max(m, texelFetch(t, clamp(b+ivec2(x,y), ivec2(0), e), 0).r);
  gl_FragColor = vec4(m,0.,0.,1.);
}`;

/** How strongly the soft picture replaces the sharp one for a circle of r full-size pixels. */
export const GLSL_SOFTNESS = /* glsl */ `uniform vec2 ramp; float softness(float r){ return smoothstep(ramp.x, ramp.y, r); }`;

export const BOKEH = /* glsl */ `
varying vec2 u; uniform sampler2D t, tLow, tReach; uniform vec2 px, reachUv; uniform float maxR, unit, punch; uniform int taps;
${GLSL_SOFTNESS}
void main(){
  vec4 c0 = textureLod(t, u, 0.);
  float own = max(c0.a, 0.), R = max(own, textureLod(tReach, u*reachUv, 0.).r)*maxR;
  if (R < .4) { gl_FragColor = vec4(c0.rgb, 0.); return; }
  float isNear = smoothstep(.0, .04, -c0.a), inv = 1./float(taps), bw = 1.0005 - isNear, fw = 0., cover = 0.;
  vec3 back = c0.rgb*bw, front = vec3(0.);
  vec2 d = vec2(1.,0.); mat2 turn = mat2(-.7373689, .6754903, -.6754903, -.7373689); // the golden angle: a sunflower of taps, no noise, no shimmer
  bool wide = R > 4.5;
  for(int i=0;i<taps;i++){
    float dist = sqrt((float(i)+.5)*inv)*R; d = turn*d; vec2 q = u + d*dist*px;
    vec4 s = wide ? textureLod(tLow, q, 0.) : textureLod(t, q, 0.);
    float bright = 1. + punch*clamp(max(s.r, max(s.g, s.b)) - .8, 0., 4.); // lamps stay bright round discs instead of drowning in the average
    // behind: a disc counts if it reaches this pixel, but never smears over something nearer
    float wb = mix(clamp(min(max(s.a,0.), own*1.15)*maxR - dist + 1., 0., 1.), step(-.02, s.a)*.6, isNear)*bright;
    back += s.rgb*wb; bw += wb;
    // in front: its light is spread over its own disc, whatever lies beneath
    float rf = max(-s.a,0.)*maxR, wf = clamp(rf - dist + 1., 0., 1.)*R*R/max(rf*rf, 1.)*inv;
    cover += wf; wf *= bright; front += s.rgb*wf; fw += wf;
  }
  cover = clamp(cover, 0., 1.);
  float k = max(softness(own*maxR*unit), isNear), K = 1.-(1.-k)*(1.-cover);
  gl_FragColor = vec4(K > .002 ? ((1.-cover)*k*back/bw + cover*front/max(fw,1e-4))/K : c0.rgb, cover);
}`;

/** Where each view ray really looks once the glass has bent it, tabulated from the middle of the ball to its rim. */
export class Bend {
  constructor() {
    this.data = new Uint16Array(64);
    this.tex = new DataTexture(this.data, 64, 1, RedFormat, HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = LinearFilter;
    this.key = 0;
    this.age = 0;
    this.axis = new Vector3();
    this.e = new Vector3();
    this.d = new Vector3();
    for (let i = 0; i < 64; i++) this.data[i] = DataUtils.toHalfFloat(i / 63);
    this.tex.needsUpdate = true;
  }
  /** ball: centre of the glass in view space. bend(u, v) -> [u, v]: ctx.glass.bend */
  update(ball, tx, ty, bend) {
    const D = ball.length(),
      key = D * 1000 + tx * 10 + ty;
    if (Math.abs(key - this.key) < 1e-3 * D && ++this.age < 40) return;
    this.key = key;
    this.age = 0;
    const { axis, e, d } = this,
      edge = Math.min(0.999, R / D);
    axis.copy(ball).divideScalar(D);
    e.set(1, 0, 0).addScaledVector(axis, -axis.x);
    if (e.lengthSq() < 1e-3) e.set(0, 1, 0).addScaledVector(axis, -axis.y);
    e.normalize();
    for (let i = 0; i < 64; i++) {
      const s = (i / 63) * 0.998,
        si = s * edge;
      let out = i / 63;
      d.copy(axis)
        .multiplyScalar(Math.sqrt(1 - si * si))
        .addScaledVector(e, si);
      if (d.z < -0.05) {
        const q = bend((d.x / -d.z / tx) * 0.5 + 0.5, (d.y / -d.z / ty) * 0.5 + 0.5);
        if (q) {
          d.set((q[0] * 2 - 1) * tx, (q[1] * 2 - 1) * ty, -1).normalize();
          const k = d.dot(e) / edge;
          if (Number.isFinite(k)) out = k;
        }
      }
      this.data[i] = DataUtils.toHalfFloat(Math.max(-4, Math.min(4, out)));
    }
    this.tex.needsUpdate = true;
  }
}
