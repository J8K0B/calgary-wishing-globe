import { ShaderMaterial, Color, Vector2, Vector4, DataTexture, RGBAFormat, HalfFloatType } from 'three';
import { GLSL_SHADE, look } from './shade.js';
import { BODY_LEN, bodyS } from './profile.js';
import { CW, CH, COLS, ROWS, UNIT, SHEEP, ART, SCARF } from './makie.js';
import { TAU } from '../../../core/random.js';

// Black over red. The wood is coated with vermilion first and with black on top, then polished until the red
// breathes through at the edges (akebono-nuri, "daybreak lacquer"). On the hollow body lies the maki-e:
//   seigaiha   the waves, drawn from their own equations, so they stay crisp however close you look
//   nashiji    gold flakes sprinkled into the lacquer at different depths, thinning out above the crests
//   rankaku    the sheep are laid in crushed eggshell, the only true white in lacquer, with faces and legs of gold
//   raden      the plum blossoms are mother-of-pearl
// Sheep, blossoms and one hidden character come from a table of distance fields (makie.js).

export const SCALES = 72,
  RREF = 10.3; // wave scales around the base (two staggered rows make 144 places); radius on which the pattern is measured
export const SR = (Math.PI * RREF) / SCALES,
  ROW = SR * 0.5,
  ROUND = TAU * RREF;
const swell = (k) => 1.5 + 1.15 * Math.sin((k * TAU * 3) / 144 + 0.75) + 0.75 * Math.sin((k * TAU * 7) / 144 + 2.2);
/** Highest visible crest at place k (0..143, counted from angle 0): height along the body where a foot can stand. */
export function crest(k) {
  const n = ((Math.round(k) % 144) + 144) % 144;
  let j = Math.max(0, Math.floor(swell(n)));
  if ((j & 1) !== (n & 1)) j--;
  return Math.max(j, 0) * ROW + SR - (j < 0 ? ROW * 0.27 : 0);
}

const COATS = {
  // colour of the top coat, what shows where it is rubbed through
  black: [new Color(0.0052, 0.0042, 0.0042), new Color(0.36, 0.034, 0.014)],
  red: [new Color(0.235, 0.017, 0.0095), new Color(0.012, 0.007, 0.006)],
  green: [new Color(0.004, 0.034, 0.021), new Color(0.3, 0.15, 0.04)],
  indigo: [new Color(0.0052, 0.013, 0.05), new Color(0.2, 0.055, 0.03)],
};
export const EYE = { a: 0.418, y: -5.72 }; // where the lids lie: angle to either side of the plaque, height

const VS = /* glsl */ `
attribute vec4 aPart; varying vec3 vP, vN; varying vec2 vU; varying vec4 vA;
void main(){
  vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix)*normal; vU = uv; vA = aPart;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const f = (x, n = 5) => Number(x).toFixed(n);
const FS = /* glsl */ `
${GLSL_SHADE}
#define PI_ 3.14159265
#define RREF ${f(RREF)}
#define SR ${f(SR)}
#define ROW ${f(ROW)}
#define ROUND ${f(ROUND)}
#define BLOOMS ${BLOOMS()}
varying vec3 vP, vN; varying vec2 vU; varying vec4 vA;
uniform vec3 uCoat, uUnder; uniform float uInlay, uWake, uArt, uTilt[7]; uniform sampler2D tMakie; uniform vec4 uFlock[7], uBloom[BLOOMS]; uniform vec2 uHidden;
float swell(float k){ return 1.5 + 1.15*sin(k*${f((TAU * 3) / 144, 6)} + .75) + .75*sin(k*${f((TAU * 7) / 144, 6)} + 2.2); }
/** The front scale of the wave pattern at q. Returns its centre (xy), row (z) and place (w), or w = -999 above the crests. */
vec4 waveScale(vec2 q){
  float j0 = ceil((q.y - SR)/ROW);
  for (float i = 0.; i < 3.; i++) {
    float j = j0 + i, off = mod(j, 2.);
    float k = round((q.x/SR - off)*.5)*2. + off; vec2 c = vec2(k*SR, j*ROW);
    if (distance(q, c) < SR && j <= max(floor(swell(k)), 0.)) return vec4(c, j, k);
  }
  return vec4(0., 0., 0., -999.);
}
/** A cell of flakes. Returns coverage and tilts the flake's own normal. */
float flake(vec2 p, float cells, float seed, float density, inout vec2 tilt, inout float tone){
  vec2 g = p*cells, i = floor(g), f = fract(g) - .5; vec3 h = hash33(vec3(i, seed));
  if (h.z > density) return 0.;
  f -= (h.xy - .5)*.5; float a = h.x*6.28; vec2 e = vec2(cos(a), sin(a)); vec2 u = vec2(dot(f,e), dot(f, vec2(-e.y,e.x)));
  float d = max(abs(u.x)*1.1, abs(u.y)*(1.2 + h.y) + abs(u.x)*.45) - .13 - .16*h.y*h.y;
  float w = fwidth(g.x) + fwidth(g.y); float c = smoothstep(w*.6 + .02, -w*.4, d);
  tilt = mix(tilt, (hash22(i + seed) - .5)*1.1, step(.5, c)); tone = mix(tone, .6 + .5*h.x, step(.5, c));
  return c;
}
/** A picture from the table: id, l 0..1 inside its cell (y up), screen derivatives of l. */
vec4 picture(float id, vec2 l, vec2 gx, vec2 gy){
  const vec2 N = vec2(${f(COLS, 1)}, ${f(ROWS, 1)});
  vec2 uv = (vec2(mod(id, N.x), floor(id/N.x)) + vec2(l.x, 1.-l.y))/N, s = vec2(1.,-1.)/N;
  return textureGrad(tMakie, uv, gx*s, gy*s);
}
/** Gold powder: round grains of many sizes. */
float dust(vec2 p, float cells, float density){
  vec2 g = p*cells, i = floor(g); vec3 h = hash33(vec3(i, 11.)); float r = .15 + .30*h.z*h.z, w = max(fwidth(g.x), fwidth(g.y))*.7;
  return step(hash12(i + 3.3), density)*smoothstep(r + w, r - w, length(fract(g) - .5 - (h.xy - .5)*.5));
}
float segment(vec2 p, vec2 a, vec2 b){ vec2 q = p-a, d = b-a; return length(q - d*sat(dot(q,d)/dot(d,d))); }
void main(){
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
  float px = max(length(dFdx(vP)), length(dFdy(vP)));
  int kind = int(vA.x + .5); float wear = vA.y, ao = vA.z; bool lid = kind == 5; if (lid) kind = 3;
  vec3 T = normalize(vec3(vP.z, 0., -vP.x)), S = cross(N, T);
  vec2 arc = vec2(vU.x*RREF, vU.y);
  float n1 = fbm2(vec3(vP.x*.9, vP.y*2.4, vP.z*.9)), n2 = vnoise(vP*vec3(5.5,9.,5.5)), n3 = vnoise(vP*31.);
  // polished by hand: the surface is true to a hair, not to a machine
  vec2 hand = vec2(vnoise(vec3(vU.x*7., vP.y*2.2, 3.)) - .5, vnoise(vec3(vU.x*5., vP.y*3.1, 9.)) - .5);
  vec3 Np = normalize(N + (T*hand.x + S*hand.y)*.012);
  Coat m = Coat(uCoat, 0., .5, Np, 1., ao);

  if (kind == 0) { // gilt: gold leaf over red clay, burnished; where hands have lifted the globe the clay blushes through
    float cell = vU.x*13., leaf = hash12(floor(vec2(cell, vU.y*2.3)) + 3.), lap = smoothstep(.012 + px*1.3, 0., abs(fract(cell) - .02)/1.3);
    float rub = smoothstep(.60, 1.05, n1*.75 + n2*.30 + wear*.42 + (n3-.5)*.12);
    vec4 cr = vnoised(vP*24.); m.metal = 1. - rub*.75; m.base = mix(GOLD*(.66 + .16*leaf + .14*n1 + .10*lap), vec3(.34,.060,.022), rub*.85);
    m.rough = .22 + .10*leaf + .10*n2; m.n = normalize(Np + cr.yzw*.0045*smoothstep(.05,.01,px)); m.gloss = .25;
  } else if (kind == 2 || kind == 4) { // vermilion inside the steps
    m.base = vec3(.42,.040,.016) * (.80 + .35*n1); m.gloss = .75; if (kind == 4) { m.gloss = .3; m.base *= .7; }
  } else {
    // the black is thin where hands and cloths have passed: first it turns to dark tea, then the vermilion dawns
    float w = wear*(.50 + .95*n1) + (n2 - .5)*.20 + (n3 - .5)*.10*smoothstep(.06,.02,px)*step(.01, wear);
    float thin = smoothstep(.16, .58, w), gone = smoothstep(.40, .92, w);
    m.base = mix(uCoat, uUnder*.20, thin*.8); m.base = mix(m.base, uUnder*(.75 + .4*n2), gone*.92); m.gloss = 1. - gone*.3;
    float gold = 0., glow = 1.; vec3 metal = GOLD; vec2 slope = vec2(0.); bool shell = false;

    if (kind == 3) {
      vec2 dx = dFdx(arc), dy = dFdy(arc);
      vec4 c = waveScale(arc);
      float far = smoothstep(.060, .020, px); // single lines are visible
      float worn = smoothstep(.76, .44, n1*.6 + n2*.4 + .06);
      float hi = max(floor(swell(round(arc.x/SR))), 0.), rise = arc.y - (hi*ROW + SR*.8);
      if (c.w > -900.) {
        vec2 g = (arc - c.xy)/SR; float d = length(g); vec2 e = g/max(d, 1e-3);
        float aa = length(vec2(dot(e, dx), dot(e, dy)))*.75/SR + 1e-4, id = hash12(c.zw + 7.), top = c.z - swell(c.w) + 1.; // top > 0: nothing stands behind this one
        float cov = 0., slp = 0.; bool sign_ = distance(c.xy, uHidden) < .01;
        float near = smoothstep(.02,.007,px), powder = near > 0. ? sat(dust(arc, 62., .95) + dust(arc + 5.1, 95., .9)) : 0.;
        for (float i = 0.; i < 4.; i++) {
          if (sign_ && i > .5) break; // one wave keeps something else inside
          float r = .945 - i*.232, t = d - r, w2 = .046*(1. - i*.11) + .010*step(i, .5), k = clamp(t/w2, -1., 1.);
          float a = smoothstep(w2 + aa, w2 - aa, abs(t));
          float dusty = smoothstep(-.6, 1.1, top + i*.22 - .55*id) * step(.5, i); // the last rows go to powder inside a firm outline
          a *= mix(1., mix(.55, powder, near), dusty);
          cov += a; slp += -k*(1. - k*k)*a;
        }
        if (sign_) { vec2 l = (g - vec2(0.,.50))/vec2(.86,.565) + .5; if (all(greaterThan(l, vec2(.02))) && all(lessThan(l, vec2(.98)))) { vec2 q = 1./(SR*vec2(.86,.565)); float t = picture(${ART.sign}., l, dx*q, dy*q).r*uArt, tw = max(.7, px*220.); cov = max(cov, smoothstep(-tw, tw, t)); } }
        cov = min(cov, 1.);
        float bed = smoothstep(.15, 1., d) * (.20 + .22*id); // sprinkled ground between the lines
        float grain = mix(bed*.42, near > 0. ? max(dust(arc + c.zw*.37, 58., bed*1.7), dust(arc*1.1 + c.wz*.21, 104., bed*1.9)) : 0., near);
        gold = mix(.40 + .16*id + .18*smoothstep(.80,.97,d), max(cov, grain*.8), far) * mix(1., .25, (1.-worn)*.8);
        slope = e*slp*2.6*far; glow = .82 + .34*id + .12*n2;
        metal = mix(GOLD, PALEGOLD, smoothstep(.45,.95, hash12(c.wz*1.7 + 2.))*.6);
      } else {
        // dust above the crests, and drops of spray
        float dens = max(.50*exp(-max(rise, 0.)*2.1)*smoothstep(-.02,.22,rise) + .035, .5*smoothstep(${f(BODY_LEN - 0.02, 3)}, ${f(BODY_LEN + 0.25, 3)}, arc.y));
        vec2 tilt = vec2(0.); float tone = 1.;
        vec2 par = vec2(dot(V,T), dot(V,S))/max(dot(V,N), .3); // the flakes lie at different depths
        float fl = flake(arc - par*.012, 15., 1., dens, tilt, tone);
        fl = max(fl, flake(arc - par*.045 + 3.7, 22., 2., dens*.9, tilt, tone)*.8);
        if (uFine > .5) fl = max(fl, flake(arc - par*.075 + 9.1, 34., 3., dens*.8, tilt, tone)*.6);
        fl = mix(dens*.13, fl, smoothstep(.055, .018, px));
        vec2 sg = arc*4.2, si = floor(sg); vec3 sh = hash33(vec3(si, 5.)); vec2 sv = fract(sg) - .5 - (sh.xy - .5)*.55, sc = (si + .5 + (sh.xy - .5)*.55)/4.2; float sr = .05 + .11*sh.z, up_ = sc.y - (max(floor(swell(round(sc.x/SR))), 0.)*ROW + SR*.8); // whether a drop is there is decided once, at its middle
        float spray = step(sh.x, .55*exp(-abs(up_ - .20)*4.2)) * smoothstep(.04 + px*3., -px*3., length(sv) - sr);
        gold = max(spray, fl); slope = mix(tilt*smoothstep(.055,.018,px), -sv/max(sr, .02)*.55, spray); glow = mix(tone, 1., spray);
      }
      if (uArt > .5 && c.w < -900.) { // everything here stands behind the waves
        vec4 t = vec4(-24.); float id = -1., size = 1., dirn = 1.; vec2 l, k = vec2(1.), local;
        for (int i = 0; i < BLOOMS; i++) { // mother-of-pearl
          vec4 b = uBloom[i]; float z = fract(b.w)*4.; vec2 d = arc - b.xy; d.x -= round(d.x/ROUND)*ROUND; if (dot(d,d) > z*z*.6) continue;
          float cs = cos(b.z), sn = sin(b.z); d = vec2(d.x*cs + d.y*sn, d.y*cs - d.x*sn); vec2 q = vec2(d.x/${f(CW / UNIT)}, d.y/${f(CH / UNIT)})/z + .5;
          if (all(greaterThan(q, vec2(.01))) && all(lessThan(q, vec2(.99)))) { id = floor(b.w); l = q; size = z; }
        }
        for (int i = 0; i < 7; i++) {
          vec4 s = uFlock[i]; float z = abs(s.z); vec2 d = arc - s.xy; d.x -= round(d.x/ROUND)*ROUND; if (abs(d.x) > .72*z || d.y < -.2*z || d.y > .98*z) continue;
          d.y -= .34*z; float cs = cos(uTilt[i]), sn = sin(uTilt[i]); d = vec2(d.x*cs + d.y*sn, d.y*cs - d.x*sn); d.y += .34*z;
          vec2 q = vec2(d.x*sign(s.z)/${f(CW / UNIT)}, d.y/${f(CH / UNIT)})/z + vec2(.5, ${f((CH - 158) / CH)});
          if (all(greaterThan(q, vec2(.01))) && all(lessThan(q, vec2(.99)))) { id = float(i); l = q; size = z; dirn = sign(s.z); local.x = s.w; }
        }
        if (id >= 0.) {
          k = vec2(dirn/${f(CW / UNIT)}, 1./${f(CH / UNIT)})/size; float tw = max(.75, px*${f(UNIT, 1)}/size*.7); // half a pixel, in texels of the table
          t = picture(id, l, dx*k, dy*k); vec2 tx = vec2(1.5/${f(CW, 1)}, 0.), ty = vec2(0., 1.5/${f(CH, 1)});
          vec4 a = picture(id, l + tx, dx*k, dy*k), b = picture(id, l + ty, dx*k, dy*k); float hop = id < 7. ? local.x : 0.;
          float R = mix(t.r, t.a, hop); vec2 gr = vec2((mix(a.r, a.a, hop) - R)*dirn, mix(b.r, b.a, hop) - R)/1.5;
          float in_ = smoothstep(-tw, tw, R), rim = smoothstep(1.9 + tw, 1.9 - tw*.5, R), cut = smoothstep(-tw, tw, t.g), laid = smoothstep(-tw, tw, t.b);
          vec2 up = -gr*exp(-max(R, 0.)/6.5)*.75*smoothstep(.05,.015,px); // the figure stands a little proud of the ground
          m.ao *= 1. - .45*smoothstep(-9., -.5, R)*(1.-in_);
          if (id < 7.) {
            bool black = id == 5.; vec2 e = l*vec2(${CW}., ${CH}.); vec3 w3 = worley(vec3(e*.135, id)); float crack = smoothstep(.10, .02, w3.y - w3.x)*smoothstep(.02,.006,px);
            vec3 egg = black ? uCoat*.6 : mix(vec3(.80,.755,.66)*(.88 + .20*w3.z), vec3(.17,.12,.09), crack*.8);
            float au = max(max(rim, laid), cut*(1.-laid)); // outline, face and curls in gold
            if (id == 6.) { vec2 q = vec2(e.x, ${CH}. - e.y); float s = min(segment(q, vec2(${SCARF.slice(0, 2).map((x) => f(x, 1))}), vec2(${SCARF.slice(2, 4).map((x) => f(x, 1))})) - 7.5, segment(q, vec2(${SCARF.slice(2, 4).map((x) => f(x, 1))}), vec2(${SCARF.slice(4, 6).map((x) => f(x, 1))})) - 6.); float r = smoothstep(tw, -tw, s); egg = mix(egg, vec3(.50,.036,.016), r); au *= 1. - r*step(rim, .3); laid *= 1.-r; cut *= 1.-r; }
            float engraved = cut*laid; egg = mix(egg, vec3(.012,.007,.005), engraved); // on the gold itself a line is a cut
            m.base = mix(m.base, egg, in_); gold = mix(gold, au*(1. - engraved), in_); metal = mix(metal, mix(GOLD, PALEGOLD, .35), in_); glow = mix(glow, 1.04 + .10*n2, in_); shell = in_ > .5;
            slope = mix(slope, up + (black ? vec2(0.) : (hash22(vec2(w3.z*91., id)) - .5)*.05), in_); m.gloss = mix(m.gloss, 1., in_);
          } else { // shell: the colour depends on where you stand
            float au = max(rim, max(cut, laid)), ph = dot(N, V)*2.3 + vnoise(vec3(l*7., id))*1.7 + arc.x*.35 + atan(gr.y, gr.x)*.08;
            vec3 pearl = mix(vec3(.62,.66,.68), .5 + .42*cos(6.2832*(ph + vec3(0.,.36,.70))), .42);
            m.base = mix(m.base, pearl, in_); gold = mix(gold, au, in_); metal = mix(metal, GOLD, in_); slope = mix(slope, up*.6, in_); m.metal = in_*.55; glow = mix(glow, 1., in_); shell = in_ > .5;
          }
        }
      }
      gold *= uInlay;
      // the plaque and the key plate sit close: they shade the lacquer around them
      vec2 b = abs(vec2(vU.x*10.2, vP.y + 5.72)) - vec2(2.65,.58); float pd = length(max(b, 0.)) + min(max(b.x,b.y), 0.);
      m.ao *= 1. - .62*exp(-max(pd, 0.)*8.);
      float kd = length(vec2((abs(vU.x) - PI_)*10.1, vP.y + 5.72)) - .60; m.ao *= 1. - .6*exp(-max(kd, 0.)*7.);
      if (lid) { // two old folds above each eye
        vec2 e = vec2((abs(vU.x) - ${f(EYE.a)})*10.2, vP.y - ${f(EYE.y)}); float q = length(vec2(e.x/.86, (e.y + .06)/.50)), fold = (q - 1.)*9., fold2 = (q - 1.24)*11.;
        slope += normalize(vec2(e.x, e.y*2.) + 1e-3) * (fold*exp(-fold*fold) + .6*fold2*exp(-fold2*fold2)) * -.55 * uWake * smoothstep(-.1, .25, e.y); m.n = normalize(m.n + (T*slope.x + S*slope.y)*.9*(1.-gold)); Np = normalize(mix(Np, m.n, .8));
      }
    } else if (kind == 1) { // a hair of gold along the openings of the foot, and dust drifting up from it
      vec2 tilt = vec2(0.); float tone = 1., hw = .5*px + .001; vec2 q = vec2(vU.x*11., vP.y);
      float line = smoothstep(.014+hw, .014-hw, abs(vA.w - .085)) * (.55 + .6*n2);
      float dens = vA.w < 5. ? .30*exp(-max(vA.w - .10, 0.)*7.) * step(.1, vA.w) : 0.;
      float fl = dens > .004 ? mix(dens*.26, flake(q, 21., 4., dens, tilt, tone), smoothstep(.055,.018,px)) : 0.;
      gold = max(line, fl*.8)*uInlay; slope = tilt*step(line, .4); glow = tone;
    }
    gold *= 1. - gone*.7;
    m.metal = max(gold, m.metal); m.base = mix(m.base, metal*glow, gold); m.rough = mix(m.rough, .30 + .10*n2, gold);
    if (gold > .01 || shell) m.n = normalize(Np + (T*slope.x + S*slope.y)*(shell ? 1. : gold));
    m.gloss *= sat(1. - 1.08*gold);
  }
  vec3 c = shadeCoat(m, vP, Np, V);
  c += hoverLight(vP, Np, V);
  gl_FragColor = vec4(c, 1.);
}`;
function BLOOMS() {
  return 13;
}

export function lacquerMaterial(ctx) {
  const none = new DataTexture(new Uint16Array(4), 1, 1, RGBAFormat, HalfFloatType);
  none.needsUpdate = true;
  const uniforms = {
    ...look,
    uTime: ctx.u.uTime,
    uNight: ctx.u.uNight,
    uLamp: ctx.u.uLamp,
    uHover: ctx.u.uHover,
    uHoverAmt: ctx.u.uHoverAmt,
    uCoat: { value: COATS.black[0].clone() },
    uUnder: { value: COATS.black[1].clone() },
    uInlay: { value: 1 },
    uWake: { value: 0 },
    uEyeLid: { value: new Vector4() },
    uArt: { value: 0 },
    tMakie: { value: none },
    uFlock: { value: Array.from({ length: 7 }, () => new Vector4(0, -99, 1, 0)) },
    uTilt: { value: new Float32Array(7) },
    uBloom: { value: Array.from({ length: BLOOMS() }, () => new Vector4(0, -99, 0, 0)) },
    uHidden: { value: new Vector2(0, -99) },
  };
  const mat = new ShaderMaterial({ name: 'lacquer', uniforms, vertexShader: VS, fragmentShader: FS });

  // ---- the composition: groups of sheep with room between them, never behind the plaque or the key
  const place = (a) => Math.round((a * RREF) / SR),
    flock = [
      [-0.6, 0],
      [-0.475, 1],
      [0.62, 2],
      [1.42, 3],
      [2.32, 5],
      [-1.42, 4],
      [-2.3, 6],
    ].map(([a, i]) => ({ i, k: place(a), from: place(a), t: 1, wait: i * 0.137 }));
  const [at, tilt] = [uniforms.uFlock.value, uniforms.uTilt.value];
  const put = (s) => {
    // a hop from one crest to the next: up quickly, legs gathered, a soft landing
    const x = s.t >= 1 ? 1 : s.t,
      z = SHEEP[s.i].size,
      up = 4 * x * (1 - x),
      a = crest(s.from),
      b = crest(s.k),
      q = x * x * (3 - 2 * x);
    at[s.i].set((s.from + (s.k - s.from) * q) * SR, a + (b - a) * q + up * 0.2 * s.high - 0.085, z, Math.min(1, up * 1.5) * s.high);
    tilt[s.i] = Math.sin(x * Math.PI * 2) * 0.13 * s.high;
  };
  for (const s of flock) {
    s.high = 0;
    put(s);
  }
  [
    // x in angle, height, turn, picture, size
    [-0.3, 1.98, 0.3, ART.bud, 0.3],
    [0.335, 1.55, -0.25, ART.sprig, 0.92],
    [0.98, 1.62, 0.6, ART.front, 0.46],
    [1.075, 1.9, 0.2, ART.side, 0.33],
    [1.83, 1.46, -0.5, ART.front, 0.5],
    [1.925, 1.8, 2.2, ART.bud, 0.34],
    [2.72, 1.72, 0.9, ART.side, 0.42],
    [-0.93, 1.72, 0.35, ART.front, 0.52],
    [-1.03, 1.4, -0.7, ART.bud, 0.32],
    [-1.85, 1.5, 2.9, ART.sprig, 0.98],
    [-2.66, 1.8, 0.4, ART.front, 0.4],
    [-2.86, 1.45, -0.3, ART.side, 0.46],
    [-0.8, 1.98, 1.1, ART.side, 0.27],
  ].forEach(([a, y, turn, id, z], i) => uniforms.uBloom.value[i].set(a * RREF, y, turn, id + z / 4));
  {
    let k = place(Math.PI + 0.36);
    const n = ((k % 144) + 144) % 144;
    k = n;
    let j = 0;
    if ((k & 1) === 1) k++;
    uniforms.uHidden.value.set((k > 72 ? k - 144 : k) * SR, j * ROW);
  }

  let from = COATS.black,
    to = COATS.black,
    k = 1,
    music = false,
    beat = 0;
  return {
    mat,
    uniforms,
    flock,
    art(tex) {
      none.dispose();
      uniforms.tMakie.value = tex;
      uniforms.uArt.value = 1;
    },
    /** Another lacquer over the same gold. Cross-fades in about two seconds. */
    coat(name) {
      if (!COATS[name]) return;
      from = [uniforms.uCoat.value.clone(), uniforms.uUnder.value.clone()];
      to = COATS[name];
      k = 0;
    },
    /** While the music box plays the sheep walk round the base, crest by crest. */
    dance(on) {
      music = on;
      beat = 0;
    },
    hop(i, high = 1) {
      const s = flock.find((q) => q.i === i);
      if (s.t < 1) return;
      s.from = s.k;
      s.high = high;
      s.t = 0;
      s.span = 0.42;
    },
    update(dt) {
      if (k < 1) {
        k = Math.min(1, k + dt / 1.8);
        const e = k * k * (3 - 2 * k);
        uniforms.uCoat.value.lerpColors(from[0], to[0], e);
        uniforms.uUnder.value.lerpColors(from[1], to[1], e);
      }
      if (music) beat += dt;
      for (const s of flock) {
        if (music && s.t >= 1 && beat - s.wait > (s.last ?? -9) + (ctx.calm ? 1.6 : 0.92)) {
          s.last = beat - s.wait;
          s.from = s.k;
          s.k = s.k + 1;
          s.high = ctx.calm ? 0 : 1;
          s.t = 0;
          s.span = ctx.calm ? 1.5 : 0.5;
        }
        if (!music) s.last = -9;
        if (s.t < 1) {
          s.t = Math.min(1, s.t + dt / s.span);
          put(s);
          if (s.t >= 1) {
            s.from = s.k;
            s.high = 0;
            put(s);
          }
        }
      }
    },
    /** World position of a sheep's middle, for the pointer. */
    where(i, out) {
      const q = at[i],
        a = q.x / RREF,
        r = 10.2;
      out[0] = Math.sin(a) * r;
      out[1] = heightAt(q.y + 0.42 * q.z);
      out[2] = Math.cos(a) * r;
      return out;
    },
    dispose() {
      mat.dispose();
      uniforms.tMakie.value.dispose();
    },
  };
}
/** World height of a point s up the body (the inverse of bodyS). */
export function heightAt(s) {
  let a = -6.86,
    b = -4.86;
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (bodyS(m) < s) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
