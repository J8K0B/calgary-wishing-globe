import { ShaderMaterial, Color, Vector4, DataTexture, RGBAFormat, UnsignedByteType } from 'three';
import { GLSL_SHADE, look } from './shade.js';
import { BODY_LEN } from './shape.js';
import { RREF, LONG, HIGH, ROWS, PXW, PXH, EDGE, UNIT, LOW, PANELS, PW, PH, SCENES } from './tooling.js';
import { TAU } from '../../../core/random.js';

// The base is one mesh in one material: walnut from the lathe, brass round the glass, and the belt of saddle leather.
//
// The belt: what is carved in it comes as a relief (tooling.js) and is read through a spline, so that it stays round under a loupe. Everything finer is made here:
// the grain of the hide, the small stamp that mats the ground, the seam of waxed thread along both edges and the brass studs in the corners of the pictures.
// Dye has stayed in the hollows; where the carving stands high it is burnished.
//
// The walnut is solid: the rings of the tree lie in space, and the lathe cuts through them, so they come out as long lines on a curve and as arches at the ends.

/** Colours of the leather, linear: the skin, the dye in its hollows, the cut edge, the thread. */
const HIDES = {
  saddle: [new Color(0.385, 0.158, 0.05), new Color(0.05, 0.0165, 0.0065), new Color(0.115, 0.036, 0.013), new Color(0.66, 0.54, 0.35)],
  black: [new Color(0.0205, 0.0175, 0.0165), new Color(0.0035, 0.003, 0.003), new Color(0.009, 0.0075, 0.007), new Color(0.6, 0.55, 0.44)],
  oxblood: [new Color(0.175, 0.0215, 0.0165), new Color(0.026, 0.0045, 0.004), new Color(0.05, 0.008, 0.006), new Color(0.66, 0.54, 0.35)],
  turquoise: [new Color(0.026, 0.178, 0.235), new Color(0.006, 0.034, 0.046), new Color(0.028, 0.026, 0.02), new Color(0.72, 0.63, 0.45)],
};
export const LEATHERS = Object.keys(HIDES);

const VS = /* glsl */ `
attribute vec4 aPart; varying vec3 vP, vN; varying vec2 vU; varying vec4 vA;
void main(){
  vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix)*normal; vU = uv; vA = aPart;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const f = (x, n = 5) => Number(x).toFixed(n);
const RIVER = SCENES.find((s) => s.id === 'river').w,
  TWISTS = 236, // of the rope round the glass
  STITCH = LONG / 300;
const FS = /* glsl */ `
${GLSL_SHADE}
#define RREF ${f(RREF)}
#define LONG ${f(LONG)}
#define HIGH ${f(HIGH)}
#define UNIT ${f(UNIT)}
#define STITCH ${f(STITCH)}
varying vec3 vP, vN; varying vec2 vU; varying vec4 vA;
uniform vec3 uSkin, uDye, uCutEdge, uThread; uniform float uArt, uTurn, uTouch; uniform vec4 uTouchAt; uniform sampler2D tTool, tMarks;

/** Walnut. n: slope of the pores, polish in a. */
vec4 walnut(vec3 p, float px, out vec3 slope){
  vec3 q = p + vec3(0., 19.5, -6.); float w1 = vnoise(p*vec3(.10,.34,.34) + 3.), w2 = vnoise(p*vec3(.32,1.3,1.3) + 11.);
  float r = length(q.yz*vec2(1.,.93)) + w1*1.25 + w2*.30, ring = r*3.6, fr = fract(ring), id = hash11(floor(ring) + 7.);
  float seen = smoothstep(.15, .04, px), late = smoothstep(.05, .90, fr)*smoothstep(1., .93, fr), streak = vnoise(p*vec3(.22,2.6,2.6) + 5.);
  float dark = mix(.40, .12 + late*(.40 + .22*id), seen) + .42*(streak - .5) + .20*(w1 - .45);
  vec3 c = mix(vec3(.172,.078,.034), vec3(.050,.0205,.0105), sat(dark)); c = mix(c, c*vec3(.86,.92,1.12), smoothstep(.62,.9,w1)*.6); // a grey streak here and there
  float fine = smoothstep(.034, .010, px); slope = vec3(0.); float polish = 1.;
  if (fine > .01) { // pores, cut open: short dark hollows along the grain
    vec4 fb = vnoised(p*vec3(1.6,44.,44.)); c *= 1. + (fb.x - .5)*.34*fine;
    vec3 g = p*vec3(2.1,21.,21.) + vec3(vnoise(p*9.)*1.6,0.,0.), i = floor(g), h = hash33(i); vec3 e = fract(g) - .5; e.yz -= (h.yz - .5)*.5;
    float pore = step(h.x, .42*(.45 + .55*late))*smoothstep(.20, .06, length(e.yz))*smoothstep(.48, .30, abs(e.x));
    c *= 1. - .66*pore*fine; polish = 1. - .5*pore*fine; slope = vec3(0., e.y, e.z)*pore*1.5*fine;
  }
  return vec4(c, polish);
}

/** Where a place of the belt lies in the pictures: it is laid down in rows. */
vec2 spot(vec2 q){
  float x = q.x/LONG + .5; x -= floor(x); float r = min(floor(x*${f(ROWS, 1)}), ${f(ROWS - 1, 1)});
  return vec2((${f(EDGE, 1)} + (x*${f(ROWS, 1)} - r)*${f(PXW - 2 * EDGE, 1)})/${f(PXW, 1)}, (r + 1. - (${f(LOW)} + q.y*UNIT)/${f(PXH, 1)})/${f(ROWS, 1)});
}
/** The relief at q: height, and its slope along the belt and up. */
vec3 carved(vec2 q, vec2 gx, vec2 gy, float px){
  vec2 uv = spot(q); float tpp = px*UNIT; // texels under a pixel
  if (tpp > .75) {
    float e = max(1.1, tpp*.75); vec2 t = vec2(e/${f(PXW, 1)}, e/${f(PXH * ROWS, 1)}), ax = vec2(gx.x*UNIT/${f(PXW, 1)}, -gx.y*UNIT/${f(PXH * ROWS, 1)}), ay = vec2(gy.x*UNIT/${f(PXW, 1)}, -gy.y*UNIT/${f(PXH * ROWS, 1)});
    float a = textureGrad(tTool, uv - vec2(t.x,0.), ax, ay).r, b = textureGrad(tTool, uv + vec2(t.x,0.), ax, ay).r, c = textureGrad(tTool, uv + vec2(0.,t.y), ax, ay).r, d = textureGrad(tTool, uv - vec2(0.,t.y), ax, ay).r;
    return vec3((a + b + c + d)*.25, vec2(b - a, d - c)*UNIT*.5/e);
  }
  vec2 p = uv*vec2(${f(PXW, 1)}, ${f(PXH * ROWS, 1)}) - .5, fr = fract(p), g = 1. - fr; ivec2 o = ivec2(floor(p)) - 1; vec3 s = vec3(0.);
  mat4 w = mat4(vec4(g.x*g.x*g.x, 4. - 3.*fr.x*fr.x*(2. - fr.x), 4. - 3.*g.x*g.x*(2. - g.x), fr.x*fr.x*fr.x)/6., vec4(-g.x*g.x, fr.x*(3.*fr.x - 4.), g.x*(4. - 3.*g.x), fr.x*fr.x)/2.,
    vec4(g.y*g.y*g.y, 4. - 3.*fr.y*fr.y*(2. - fr.y), 4. - 3.*g.y*g.y*(2. - g.y), fr.y*fr.y*fr.y)/6., vec4(-g.y*g.y, fr.y*(3.*fr.y - 4.), g.y*(4. - 3.*g.y), fr.y*fr.y)/2.);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += texelFetch(tTool, clamp(o + ivec2(i, j), ivec2(0), ivec2(${PXW - 1}, ${PXH * ROWS - 1})), 0).r*vec3(w[0][i]*w[2][j], w[1][i]*w[2][j], -w[0][i]*w[3][j]);
  return vec3(s.x, s.yz*UNIT);
}
/** How far a place on the belt is from the buckle in front (below 0: behind it). */
float buckleAt(vec2 q){ vec2 e = abs(q)/vec2(2.86,1.43); return (pow(pow(e.x, 2.7) + pow(e.y, 2.7), .37037) - 1.)*1.43; }

void main(){
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
  float px = max(length(dFdx(vP)), length(dFdy(vP)));
  int kind = int(vA.x + .5); float wear = vA.y, ao = vA.z;
  vec3 T = normalize(vec3(vP.z, 0., -vP.x)), S = cross(N, T);
  float n1 = fbm2(vec3(vP.x*.9, vP.y*2.4, vP.z*.9)), n2 = vnoise(vP*vec3(5.5,9.,5.5)); vec3 extra = vec3(0.), Ng = N;
  Coat m = Coat(uSkin, 0., .5, N, 0., ao);

  if (kind == ${0} || kind == ${5}) { // brass: spun round the glass, and a rope of it
    float dull = smoothstep(.45, .95, n1*.7 + n2*.35 + (1. - ao)*.45); m.metal = 1.; m.base = mix(mix(BRASS, GOLD, .42), vec3(.36,.19,.075), dull*.7); m.rough = .17 + .16*n2 + .14*dull; m.ao = mix(.3, 1., ao);
    if (kind == 5) {
      float u = vU.x*${f(TWISTS / TAU)} + vU.y*2.7, w = fract(u)*2. - 1., clear_ = smoothstep(.10, .045, px); vec2 g = normalize(vec2(${f(TWISTS / TAU / 9.8)}, 2.7));
      vec4 fib = vnoised(vec3((vU.x*9.8*g.y - vU.y*g.x)*5., w*7. + floor(u)*3., 1.)); float near_ = smoothstep(.012,.004,px);
      m.n = normalize(N*sqrt(max(.08, 1. - w*w*.82*clear_)) + (T*g.x - S*g.y)*(w*.95 + fib.z*.05*near_)*clear_); m.ao *= 1. - .78*smoothstep(.55, 1., abs(w))*clear_; m.base = mix(m.base, vec3(.20,.095,.035), smoothstep(.7,1.,abs(w))*.8*clear_); m.rough += .05;
    } else { vec4 sp = vnoised(vec3(vU.x*2., vU.y*95., 2.)); m.n = normalize(N - S*sp.z*.0012*smoothstep(.014,.004,px)); m.rough += (sp.x - .5)*.08; }
  } else if (kind == ${1} || kind == ${4}) { // walnut
    vec3 sl; vec4 w = walnut(vP, px, sl); float rub = smoothstep(.25, .85, wear*(.55 + .7*n1));
    m.base = w.rgb*(1. + .55*rub); m.base = mix(m.base, vec3(.24,.115,.05), rub*.35); m.gloss = .62*w.a*(1. - .25*rub); polish = .085 + .05*n2; m.n = normalize(N - sl);
    if (kind == 4) { m.gloss = .08; m.base *= .55; }
    else if (vA.w < 1.) m.ao *= .72 + .28*smoothstep(0., .16, vA.w);
  } else { // the belt
    vec2 arc = vec2((vU.x - uTurn)*RREF, kind == 2 ? vU.y*${f(HIGH / BODY_LEN)} : 0.); arc.x -= round(arc.x/LONG)*LONG;
    vec2 here = vec2(vU.x*RREF, vP.y + 5.86); // this does not turn with it
    float close = smoothstep(.030, .009, px), hide = fbm2(vec3(arc*1.3, 4.)), oil = vnoise(vec3(arc*.55, 9.));
    vec3 skin = uSkin*(.80 + .28*hide + .20*oil), c = skin; vec2 sl = vec2(0.); float gloss = .42, dull = 0.; polish = .20;
    if (kind == 3) { // the cut edge, rubbed with wax until it shines
      c = uCutEdge*(.8 + .5*hide); sl.y = (vnoise(vec3(vU.x*140., vU.y*60., 1.)) - .5)*.12*close; gloss = .7; polish = .11;
    } else {
      vec2 gx = vec2(dFdx(vU.x)*RREF, dFdx(vU.y)), gy = vec2(dFdy(vU.x)*RREF, dFdy(vU.y));
      vec3 h = vec3(.05, 0., 0.); vec4 k = vec4(0.);
      if (uArt > .001) { h = mix(h, carved(arc, gx, gy, px), uArt); vec2 uv = spot(arc), sc = vec2(UNIT/${f(PXW, 1)}, -UNIT/${f(PXH * ROWS, 1)}); k = textureGrad(tMarks, uv, gx*sc, gy*sc)*uArt; }
      float ground = smoothstep(.0, -.026, h.x)*(1. - k.a), high = smoothstep(.012, .05, h.x);
      sl = -h.yz*mix(.8, 1., close);
      // the hide: a fine pebble everywhere, pressed flat where the tools went
      vec4 g1 = vnoised(vec3(arc*27., 2.)), g2 = vnoised(vec3(arc*66., 5.)); float pebble = close*(1. - .55*ground); sl -= (g1.yz*.0010*27. + g2.yz*.00036*66.)*pebble*mix(1., .55, high);
      vec2 pc = arc*34. + vec2(vnoise(vec3(arc*5.,1.)), vnoise(vec3(arc*5.,8.)))*3.; vec3 pr = hash33(vec3(floor(pc), 7.)); float pore = step(pr.z, .16 + .3*hide)*smoothstep(.20, .05, length(fract(pc) - .5 - (pr.xy - .5)*.7))*smoothstep(.010,.004,px)*(1. - ground)*(.4 + .6*pr.x);
      // paint, laid on thin by hand
      float white = max(k.r - k.g, 0.), red = max(k.g - k.r, 0.), gold = min(k.r, k.g), lay = .80 + .28*g1.x;
      c = mix(c, vec3(.70,.625,.49)*(.86 + .20*hide), sat(white*lay)*.93); c = mix(c, vec3(.36,.026,.016)*(.8 + .4*hide), sat(red*lay)*.93);
      c *= 1. + .16*high*(1. - white);
      if (gold > .02) { c = mix(c, GOLD*.62, gold); m.metal = gold*.75; m.rough = .36; }
      // dye in the hollows, and the small round stamp of the ground
      vec2 ms = arc*15.5 + vec2(0., .5)*mod(floor(arc.x*15.5), 2.), mi = floor(ms), mf = fract(ms) - .5 - (hash22(mi) - .5)*.34; float md = length(mf), bead = smoothstep(.44, .16, md), mat_ = ground*smoothstep(.036, .014, px);
      sl += mf/max(md, .05)*smoothstep(.10,.30,md)*smoothstep(.48,.34,md)*.75*mat_;
      float dye = sat(k.b*1.06 + pore*.34); c = mix(c, uDye*(.75 + .5*hide)*mix(1., mix(.62, 1.75, bead), mat_), dye*.95); m.metal *= 1. - dye;
      dull = ground; gloss = mix(gloss, .10, ground) - .12*white; gloss *= 1. - .35*dye; polish = mix(.20, .15, high);
      m.ao *= 1. - .34*ground;
      // the seam: waxed thread in a shallow groove, one stitch like the other and yet by hand
      float row = arc.y < HIGH*.5 ? arc.y - .108 : HIGH - .108 - arc.y, si = floor(arc.x/STITCH), sh = hash11(si + (arc.y < 1. ? 0. : 500.)); vec2 q = vec2((arc.x/STITCH - si - .5)*STITCH, row + (sh - .5)*.008);
      if (abs(row) < .1) {
        float an = .10 + .05*(sh - .5), ca = cos(an), sa = sin(an); vec2 t = vec2(q.x*ca + q.y*sa, q.y*ca - q.x*sa); float R = .0245, x = max(abs(t.x) - .0655, 0.), d = length(vec2(x, t.y)) - R;
        float on = smoothstep(.55*px + .001, -.55*px - .001, d), hole = smoothstep(.034 + px, .012, length(vec2(abs(q.x) - STITCH*.5, q.y)));
        sl.y += row*9.*exp(-row*row*620.)*close; c = mix(c, uDye, .55*exp(-row*row*900.)); m.ao *= 1. - .55*smoothstep(.030, 0., d)*(1. - on); c = mix(c, uDye*.4, hole*.9*(1. - on));
        if (on > 0.) {
          float tw = sin((t.x*1.0 + t.y*1.7)*${f(TAU / 0.0215)}), cl = smoothstep(.009,.003,px); vec3 th = uThread*(.74 + .34*vnoise(vec3(t.x*60., t.y*220., sh)) + .10*sh)*(1. + .16*tw*cl);
          vec2 r2 = vec2(sign(t.x)*x, t.y)/R; c = mix(c, th*mix(1., .55, dot(r2, r2)), on); sl = mix(sl, r2*.95*smoothstep(.05,.02,px) + vec2(.18,.28)*cos((t.x + t.y*1.7)*${f(TAU / 0.0215)})*cl, on); gloss = mix(gloss, .16, on); m.metal *= 1. - on;
        }
      }
      // brass studs in the corners of the pictures
      float ax = abs(arc.x), cx = ax < ${f((PANELS[0] + PANELS[1]) / 2)} ? ${f(PANELS[0])} : ax < ${f((PANELS[1] + PANELS[2]) / 2)} ? ${f(PANELS[1])} : ${f(PANELS[2])}; vec2 st = vec2(abs(ax - cx) - ${f(PW)}, abs(arc.y - HIGH*.5) - ${f(PH)}); if (ax > ${f(PANELS[2] + PW + 0.5)}) st.x = ax - ${f(LONG / 2 - RIVER)};
      float sd = length(st), sr = .150; if (sd < sr*2.) {
        float on = smoothstep(.6*px, -.6*px, sd - sr); m.ao *= 1. - .6*smoothstep(sr*1.7, sr*.95, sd)*(1. - on);
        if (on > 0.) { vec2 e = st/sr; float r = length(e), lip = smoothstep(.80,.86,r); e.x *= sign(arc.x)*sign(ax - cx + (ax > ${f(PANELS[2] + PW + 0.5)} ? 99. : 0.)); e.y *= sign(arc.y - HIGH*.5); float old = smoothstep(.55,.95,vnoise(vec3(arc*13.,3.))*.6 + r*.45);
          sl = mix(sl, e*mix(.88, 1.9*(r - .93)/.07*.4, lip), on); c = mix(c, mix(mix(BRASS, GOLD, .4), vec3(.30,.16,.07), old*.7), on); m.metal = mix(m.metal, 1., on); m.rough = mix(m.rough, .25 + .12*old, on); gloss *= 1. - on; }
      }
    }
    // the buckle in front and the key behind keep the light away
    float bd = buckleAt(here), kd = length(vec2((abs(vU.x) - 3.14159265)*RREF, vP.y + 5.72)) - .62;
    m.ao *= mix(1. - .72*exp(-max(bd, 0.)*4.2), .16, smoothstep(.02, -.25, bd)); m.ao *= 1. - .6*exp(-max(kd, 0.)*6.);
    if (uTouch > .001) { vec2 e = vec2((arc.x - uTouchAt.x - round((arc.x - uTouchAt.x)/LONG)*LONG)/uTouchAt.z, (arc.y - uTouchAt.y)/uTouchAt.w); extra += vec3(1.,.62,.26)*uTouch*.10*exp(-dot(e,e)*1.6)*(1. - dull*.7); }
    m.base = c; m.gloss = gloss; Ng = normalize(N + T*sl.x + S*sl.y); m.n = m.metal > .5 ? Ng : normalize(N + (T*sl.x + S*sl.y)*1.7); // the soft light of a room hides a low relief: help it a little
  }
  if (kind != 2 && kind != 3) Ng = m.n;
  vec3 col = shadeCoat(m, vP, Ng, V) + extra + hoverLight(vP, N, V);
  gl_FragColor = vec4(col, 1.);
}`;

export function leatherMaterial(ctx) {
  const none = () => {
    const t = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType);
    t.needsUpdate = true;
    return t;
  };
  const [skin, dye, edge, thread] = HIDES.saddle,
    uniforms = {
      ...look,
      uTime: ctx.u.uTime,
      uNight: ctx.u.uNight,
      uLamp: ctx.u.uLamp,
      uHover: ctx.u.uHover,
      uHoverAmt: ctx.u.uHoverAmt,
      uSkin: look.uHide, //                   the desk mirrors it too
      uDye: { value: dye.clone() },
      uCutEdge: { value: edge.clone() },
      uThread: { value: thread.clone() },
      uArt: { value: 0 },
      uTurn: { value: 0 }, //                 how far the belt has turned, radians
      uTouch: { value: 0 }, //                a picture somebody has touched glows: how much
      uTouchAt: { value: new Vector4() }, //  its middle on the belt and its half size
      tTool: { value: none() },
      tMarks: { value: none() },
    },
    mat = new ShaderMaterial({ name: 'leather', uniforms, vertexShader: VS, fragmentShader: FS }),
    slots = [uniforms.uSkin, uniforms.uDye, uniforms.uCutEdge, uniforms.uThread];
  look.uHide.value.copy(skin);
  let from = null,
    to = HIDES.saddle,
    k = 1,
    glow = 0,
    rising = false,
    turning = null;
  return {
    mat,
    uniforms,
    art({ height, marks }) {
      uniforms.tTool.value.dispose();
      uniforms.tMarks.value.dispose();
      uniforms.tTool.value = height;
      uniforms.tMarks.value = marks;
      rising = true; // the carving comes up out of the skin
    },
    /** Another leather, the same carving. It changes in about two seconds. */
    hide(name) {
      if (!HIDES[name] || HIDES[name] === to) return;
      from = slots.map((s) => s.value.clone());
      to = HIDES[name];
      k = 0;
    },
    /** The belt goes once round the globe and comes to rest where it began. */
    turn(seconds) {
      turning = { t: 0, seconds };
    },
    touch(scene) {
      uniforms.uTouchAt.value.set(scene.x, HIGH / 2, scene.w, 1);
      glow = 1;
    },
    /** World position of a picture's middle, for the pointer. */
    where(scene, out) {
      const a = scene.x / RREF + uniforms.uTurn.value;
      out[0] = Math.sin(a) * 10.42;
      out[1] = -5.8;
      out[2] = Math.cos(a) * 10.42;
      return out;
    },
    update(dt) {
      if (rising) rising = (uniforms.uArt.value = Math.min(1, uniforms.uArt.value + dt / 0.9)) < 1;
      if (k < 1) {
        k = Math.min(1, k + dt / 1.8);
        const e = k * k * (3 - 2 * k);
        slots.forEach((s, i) => s.value.lerpColors(from[i], to[i], e));
      }
      if (glow > 0) glow = Math.max(0, glow - dt / 1.6);
      uniforms.uTouch.value = glow * glow * (3 - 2 * glow);
      if (!turning) return;
      turning.t = Math.min(1, turning.t + dt / turning.seconds);
      const { t } = turning, //   gathers speed, runs evenly, comes to rest
        e = 0.12,
        q = t < e ? (t * t) / (2 * e) : t > 1 - e ? 1 - e - ((1 - t) * (1 - t)) / (2 * e) : t - e / 2;
      uniforms.uTurn.value = (q / (1 - e)) * TAU; // the way the horses run
      if (t >= 1) {
        turning = null;
        uniforms.uTurn.value = 0;
      }
    },
    dispose() {
      mat.dispose();
      uniforms.tTool.value.dispose();
      uniforms.tMarks.value.dispose();
    },
  };
}
