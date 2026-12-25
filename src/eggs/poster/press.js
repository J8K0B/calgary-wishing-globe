import { CanvasTexture, Color, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three'; // prettier-ignore
import { GLSL_SEEN } from '../../core/post/optics.js';
import { WORDS, set } from './type.js';

// The press of the show poster. The finished picture is taken apart into four plates, and those print it again, ten times a second:
//
//   lab     the picture at half size in a perceptual space
//   flat    calm areas of colour with firm edges, as a knife leaves them (a Kuwahara filter with soft sectors)
//   geo     how near everything is, and what of it belongs on the poster: the globe on its foot is cut out, desk and room stay away
//   key     the lines of the black plate, from bends in nearness, and the small dark and bright things
//   print   yellow, red, blue and black on poster stock: tints made of dots, wood type, and no plate lying quite on the other
//
// The inks are thin, so that where two of them lie on each other a third colour comes of it. Everything that has a size is measured in units:
// a sheet is about nine hundred of them high, lying down. What stands on the sheet besides the picture is set in type.js.
//
//   const p = new Press(post); await engine.compile(post.programs(p.mats));
//   p.job({ name, below }); p.open(); look.woodblock = 0 .. 1 while it is printed, 1 as long as it stands; p.leaving = true, 1 .. 0; p.close()
const INKS = { stock: '#efe2c6', gold: '#e9b04a', red: '#c4301f', blue: '#24557f', black: '#1f1714' };
const RIM = 10, //  radius of the glass
  FOOT = 11.24, //  and of the foot it stands on, the bottom of which is at
  FLOOR = -8.09;
const RAYS = 22;

const GLSL_LAB = /* glsl */ `
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045, c)); }
vec3 toGam(vec3 c){ c = clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 toLab(vec3 c){ c = toLin(c); vec3 q = pow(max(vec3(dot(c,vec3(.4122215,.5363325,.0514460)), dot(c,vec3(.2119035,.6806995,.1073970)), dot(c,vec3(.0883025,.2817188,.6299787))), 0.), vec3(1./3.));
  return vec3(dot(q,vec3(.2104543,.7936178,-.0040720)), dot(q,vec3(1.9779985,-2.4285922,.4505937)), dot(q,vec3(.0259040,.7827718,-.8086758))); }
/** Day and night are brought to the same key: the exponent that lifts or lowers the mean lightness of what is printed. */
float expo(float mean){ return clamp(log(mix(.50,.66, smoothstep(.18,.60,mean)))/log(clamp(mean,.03,.97)), .42, 1.3); }`;

const LAB = /* glsl */ `
varying vec2 u; uniform sampler2D t; uniform vec2 px; ${GLSL_LAB}
void main(){
  vec3 c = (texture2D(t,u+px*vec2(-.5)).rgb + texture2D(t,u+px*vec2(.5,-.5)).rgb + texture2D(t,u+px*vec2(-.5,.5)).rgb + texture2D(t,u+px*vec2(.5)).rgb)*.25;
  c = toLab(c); gl_FragColor = vec4(c.x, c.yz*1.4+.5, 1.);
}`;

const FLAT = /* glsl */ `
varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float reach;
void main(){
  const float zeta = .5, eta = (zeta + .8365)/(.548*.548);
  vec4 m[8]; vec3 s[8]; for(int k=0;k<8;k++){ m[k] = vec4(0.); s[k] = vec3(0.); }
  for(int j=-4;j<=4;j++) for(int i=-4;i<=4;i++){
    vec2 v = vec2(i,j)*.25; float r2 = dot(v,v); if (r2 > 1.05) continue;
    vec3 c = texture2D(t, u + vec2(i,j)*px*reach).rgb; float w[8]; float z, sum = 0.;
    float a = zeta - eta*v.x*v.x, b = zeta - eta*v.y*v.y;
    z = max(0., v.y+a); sum += w[0] = z*z; z = max(0.,-v.x+b); sum += w[2] = z*z; z = max(0.,-v.y+a); sum += w[4] = z*z; z = max(0., v.x+b); sum += w[6] = z*z;
    v = .7071068*vec2(v.x-v.y, v.x+v.y); a = zeta - eta*v.x*v.x; b = zeta - eta*v.y*v.y;
    z = max(0., v.y+a); sum += w[1] = z*z; z = max(0.,-v.x+b); sum += w[3] = z*z; z = max(0.,-v.y+a); sum += w[5] = z*z; z = max(0., v.x+b); sum += w[7] = z*z;
    float g = exp(-3.125*r2)/max(sum,1e-5);
    for(int k=0;k<8;k++){ float q = w[k]*g; m[k] += vec4(c*q, q); s[k] += c*c*q; }
  }
  vec4 o = vec4(0.);
  for(int k=0;k<8;k++){ vec3 a = m[k].rgb/max(m[k].w,1e-5), v = abs(s[k]/max(m[k].w,1e-5) - a*a); float d = 5000.*(v.x + v.y + v.z), w = 1./(1. + d*d*d*d); o += vec4(a*w, w); }
  gl_FragColor = vec4(o.rgb/o.w, 1.);
}`;

/** r: nearness, 0 in the sky   g: 1 a thing, 0 the sky   b: 0 under the glass, .5 the foot of the globe, 1 what is not on the poster */
const GEO = /* glsl */ `
varying vec2 u; ${GLSL_SEEN}
void main(){
  vec3 s = seen(u); float out_ = 0.;
  if (s.z < .5) {
    vec3 p = vec3((u*2.-1.)*uLens.zw, -1.)*s.x - uBall; float h = dot(p, uUp), r = length(p - uUp*h);
    if (dot(p,p) > 121. || h < -3.7) out_ = r < 11.7 && h > ${(FLOOR + 0.05).toFixed(2)} && h < -3.2 ? .5 : 1.; // what sits on the glass itself belongs to it
  }
  gl_FragColor = vec4(s.y/max(s.x, 1e-3), s.y, out_, 1.);
}`;

const GLSL_NOISE = /* glsl */ `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x), f.y); }`;

/** The black plate before it is inked. r: outlines and folds, g: small dark things, b: small bright things, a: how near the line is. */
const KEY = /* glsl */ `
varying vec2 u; uniform sampler2D tStill, tLab, tFlat, tGeo; uniform vec2 px; uniform vec3 mid; uniform float unit, near, seed;
${GLSL_LAB}
${GLSL_NOISE}
vec3 G(vec2 p){ return texture2D(tGeo, p).rgb; }
/** x: how sharply nearness bends across r pixels, 0 on any flat surface   y: an edge of the glass, or of what is cut out */
vec2 bent(vec2 p, vec3 c, float r, float a){
  vec2 m = vec2(0.);
  for(int i=0;i<4;i++){
    float an = a + float(i)*.7853982; vec2 d = vec2(cos(an), sin(an))*r*px; vec3 g = G(p+d), h = G(p-d);
    m = max(m, vec2(abs(g.r+h.r-2.*c.r)/max(max(max(g.r,h.r),c.r),1e-4), min(abs(g.b-h.b)*2., 1.)));
  }
  return m;
}
void main(){
  vec2 q = u, P = gl_FragCoord.xy/unit; vec3 g0 = G(q); float away = step(.75, g0.b);
  float w1 = 1.1*unit; vec3 L5 = texture2D(tStill,q).rgb*2. + texture2D(tStill,q+px*vec2(w1,0.)).rgb + texture2D(tStill,q-px*vec2(w1,0.)).rgb + texture2D(tStill,q+px*vec2(0.,w1)).rgb + texture2D(tStill,q-px*vec2(0.,w1)).rgb;
  float ex = expo(textureLod(tLab, mid.xy, mid.z).r), s = pow(max(toLab(L5/6.).x,0.), ex), flatL = pow(clamp(texture2D(tFlat,q).r,0.,1.), ex);
  float fine = smoothstep(.10,.20, flatL - s)*(1.-away), bare = smoothstep(.12,.24, s - flatL)*(1.-away);
  float nearer = clamp(g0.r*near, 0., 1.6), hand = vn(P*.030 + seed*11.), hand2 = vn(P*.09 + 31. + seed*7.);
  float w = unit*(.75 + 1.25*smoothstep(.15,1.1,nearer))*(.6 + .9*hand);
  vec2 e1 = bent(q, g0, max(w*.75,.8), .2), e2 = bent(q, g0, max(w*1.55,1.4), .6), e3 = bent(q, g0, max(unit*2.6,1.6), 0.);
  float faint = .034 + .05*hand2, line = max(smoothstep(faint, faint*2.2, e1.x), smoothstep(faint*2.4, faint*4.5, e2.x));
  line = max(line, .75*smoothstep(.012,.026, e2.x*(.5+hand2))*smoothstep(.35,.9,nearer))*(1.-away); // folds and corners, thinner
  line = max(line, max(max(e1.y, e2.y), e3.y*(1.-away)));
  gl_FragColor = vec4(line, fine, bare, smoothstep(.75,.18,nearer)*(1.-min(g0.b*2.,1.)));
}`;

const PRINT = /* glsl */ `
varying vec2 u; uniform sampler2D tStill, tLab, tFlat, tGeo, tKey, tPaper, tType;
uniform vec2 px, res, hub; uniform vec4 pic, clip, bed, slip, rolls; uniform vec3 mid, stock, gold, red, blue, black;
uniform float unit, lift, seed, fade, mixed, foot, fine;
${GLSL_LAB}
${GLSL_NOISE}
float inside(vec2 p, vec4 b){ vec2 q = step(b.xy, p)*step(p, b.xy + b.zw); return q.x*q.y; }
/** Ink in the tint c, laid down as round dots that run together as it grows. */
float dots(float c, vec2 P, float turn, float cell){
  float a = cos(turn), b = sin(turn), soft = min(1.25/(cell*unit), .32); vec2 q = vec2(a*P.x + b*P.y, a*P.y - b*P.x)*6.2832/cell;
  float s = .5 + .25*(cos(q.x) + cos(q.y));
  return mix(smoothstep(1.-c-soft, 1.-c+soft, s)*smoothstep(.03,.09,c), 1., smoothstep(.86,.97,c));
}
/** A few flat tints instead of a slope. */
float tints(float x){ float n = x*5., i = floor(n); return (i + smoothstep(.30,.70,n-i))/5.; }
/** What colour the picture has there. x: lightness, brought to the key of the poster   y: toward red   z: toward yellow, below 0 toward blue */
vec3 seenAt(vec2 s, float ex){
  vec3 f = texture2D(tFlat, s).rgb, wide = textureLod(tFlat, s, log2(unit*20.*pic.z)-1.).rgb;
  f = mix(wide, f, smoothstep(.018,.070, length((f-wide)*vec3(1.,1.3,1.3)))); // faint mottling becomes one calm area
  return vec3(pow(clamp(f.x,0.,1.), ex), (f.yz-.5)/1.4*(1.25 + .9*(1.-ex)));
}
float redness(vec3 c){ return smoothstep(.022,.085, c.y)*smoothstep(-.10,-.01, c.z); }
/** How far the cylinder has come over the sheet with plate i, and whether the ink lies here already. */
float laid(float t, float y, float way){ return t <= 0. ? 0. : t >= 1. ? 1. : way > 0. ? step(1.1 - 1.2*t, y) : step(y, -.1 + 1.2*t); }

void main(){
  vec3 live = texture2D(tStill, u).rgb;
  vec2 q = u - vec2(0., lift); float slope = (vn(vec2(u.x*2.3, 4.)) - .5)*.010*step(.0005, abs(lift)); q.y += slope;
  if (q.y < 0. || q.y > 1.) { // the sheet is on its way: beside it the world goes on, in its shadow
    float d = q.y < 0. ? -q.y : q.y - 1.; gl_FragColor = vec4(live*(1. - .5*exp(-d*16.))*(1.-fade), 1.); return;
  }
  vec2 P = q*res/unit, side = P - vec2(0., foot), all_ = res/unit;
  vec4 pap = texture2D(tPaper, P/256.*.92), pap2 = texture2D(tPaper, P.yx/256.*.31 + .37);
  vec3 paper = stock*(1. + (pap.g-.5)*.08 + (pap.r-.5)*.05 + (pap2.b-.5)*.06) - pap.a*vec3(.10,.13,.16)*.30;

  // ---- what the wood of the letters and the roller do to the ink
  float blot = vn(P*.013 + 3.), press_ = (pap2.b-.5)*.9 + (blot-.5)*.7;
  float salt = smoothstep(.63,.76, pap.r + (pap2.r-.5)*.30 + (blot-.5)*.16); // specks where the paper lies lower than the ink reaches
  float worn = smoothstep(.70,.83, vn(P*vec2(.030,.022)+11.)*.62 + vn(P*.21+5.)*.24 + (pap.r-.5)*.5 + .06); // where many posters have been pulled before
  float hair = smoothstep(.80,.93, vn(P*vec2(1.1,.018)+vec2(0.,9.))*.72 + vn(P*vec2(.35,.05)+70.)*.34); // scratches along the grain

  // ---- letters, rules and stars
  vec2 off1 = slip.xy*unit*px, off2 = slip.zw*unit*px;
  vec3 T = vec3(texture2D(tType, q - off1).r, texture2D(tType, q - off2).g, texture2D(tType, q).b); T = smoothstep(.2,.8,T);
  vec3 S = vec3(textureLod(tType, q - off1, fine).r, textureLod(tType, q - off2, fine).g, textureLod(tType, q, fine).b);
  vec3 rim = 1. - smoothstep(vec3(.55), vec3(1.), S); // the ink is squeezed to the edge of a letter and lies thicker there
  vec3 body = 1. - salt*.62*(1.-rim*.6) - worn*.55*(1.-rim*.4) - hair*.40;
  vec3 letters = T*clamp(body,0.,1.), heavy = 1. + rim*.22 + press_*.28;
  float dent = textureLod(tType, q + vec2(-1.,1.)*1.3*unit*px, max(fine-1.2,0.)).r + textureLod(tType, q + vec2(-1.,1.)*1.3*unit*px, max(fine-1.2,0.)).g
             - textureLod(tType, q - vec2(-1.,1.)*1.3*unit*px, max(fine-1.2,0.)).r - textureLod(tType, q - vec2(-1.,1.)*1.3*unit*px, max(fine-1.2,0.)).g;

  // ---- the picture
  vec2 s = (q - pic.xy)*pic.z, ps = px*pic.z; // a place in it, and one pixel of the sheet
  float in_ = inside(s, vec4(0.,0.,1.,1.))*inside(q, clip), kept = in_*(1.-smoothstep(.6,.9, texture2D(tGeo, s).b)), about = kept;
  for (int i=0;i<8;i++) { float a = float(i)*.7853982; vec2 p = s + vec2(cos(a),sin(a))*7.*unit*ps; about = max(about, inside(p, vec4(0.,0.,1.,1.))*inside(q, clip)*step(texture2D(tGeo, p).b, .75)); }
  float plateG = 0., plateR = 0., plateB = 0., plateK = 0., bare = 0.;
  if (kept > .004) {
    float ex = expo(textureLod(tLab, mid.xy, mid.z).r), cell = max(5.4, 4.3/unit);
    vec2 knife = ((vec2(vn(P*.052+17.), vn(P*.052+71.))-.5)*4.5 + (vec2(vn(P*.19+5.), vn(P*.19+27.))-.5)*2.)*unit*ps;
    vec3 cr = seenAt(s + knife - slip.xy*unit*ps, ex), cb = seenAt(s + knife - slip.zw*unit*ps, ex), ck = seenAt(s + knife, ex);
    float sky = 1. - texture2D(tGeo, s).g;
    // red: what is red, brick and leather. Blue: everything cool, and the shade of everything else. Yellow: what is lit. Black: the depth
    float dr = 1.-cr.x, db = 1.-cb.x, dk = 1.-ck.x, rr = redness(cr), rb = redness(cb), rk = redness(ck);
    float warmB = smoothstep(.012,.07, cb.z), coldB = smoothstep(.012,-.045, cb.z);
    plateR = rr*(.42 + 1.15*dr) + (1.-rr)*smoothstep(.004,.045, cr.y)*(.16 + .5*dr);
    plateB = (1.-rb)*(coldB*(.06 + 1.25*db) + (1.-coldB)*db*mix(1.05,.72,warmB)) + rb*smoothstep(.42,.86,db)*.72;
    plateG = smoothstep(.012,.060, ck.z)*(1. - .35*smoothstep(.45,.9,dk));
    plateK = smoothstep(.60,.98, dk)*.95*(1.-sky*.7);
    plateR = dots(tints(clamp(plateR,0.,1.)), P + slip.xy, 1.309, cell); plateB = dots(tints(clamp(plateB,0.,1.)), P + slip.zw, .262, cell); plateK = dots(tints(clamp(plateK,0.,1.)), P, .785, cell);
    plateG = smoothstep(.35,.65, plateG);
    // the lines: no line is quite straight, and it breaks here and there
    vec2 wob = s + (vec2(vn(P*.043+3.7), vn(P*.043+55.))-.5)*2.4*unit*ps, o = ps*.42;
    vec4 key = (texture2D(tKey, wob+o) + texture2D(tKey, wob-o) + texture2D(tKey, wob+vec2(o.x,-o.y)) + texture2D(tKey, wob+vec2(-o.x,o.y)))*.25;
    vec2 cr2 = ps*unit*9.; float lod = log2(unit*18.*pic.z), many = (textureLod(tKey, s+cr2*vec2(1.,.4), lod).r + textureLod(tKey, s-cr2*vec2(1.,.4), lod).r + textureLod(tKey, s+cr2*vec2(.4,-1.), lod).r + textureLod(tKey, s-cr2*vec2(.4,-1.), lod).r)*.25;
    float crowd = smoothstep(.34, .62, many), rest = smoothstep(.70,.84, vn(P*.031 + 53. + seed*5.)*.75 + pap.r*.42); // where lines crowd together the cutter leaves some out
    float line = max(smoothstep(.24,.46,key.r)*(1. - .75*rest)*(1.-.62*crowd), smoothstep(.20,.55,key.g)*.95);
    bare = key.b*.94*(1.-line); plateK = max(plateK*(1.-bare), line);
    float ink = (1.-bare)*kept; plateR *= ink; plateB *= ink; plateG *= ink; plateK *= kept;
  }

  // ---- rays behind it, in yellow. Neither the picture nor a letter stands on them
  vec2 c = P - hub; float rad = length(c), turn = atan(c.x, c.y)*${(RAYS / (Math.PI * 2)).toFixed(5)} + .25, saw = abs(fract(turn)-.5)*2.;
  float haze = ${(RAYS / Math.PI).toFixed(5)}/max(rad*unit,1.), ray = smoothstep(.5-haze, .5+haze, saw + (vn(P*.05)-.5)*.02);
  vec2 k = min(P, all_ - P); k.y = min(P.y - foot, all_.y - P.y);
  ray *= inside(q, bed)*smoothstep(29.,30.5, length(max(k - 32., 0.) + min(k - 32., 0.)))*(1.-about);
  float yellow = max(ray*(1.-smoothstep(.02,.30, max(max(S.r,S.g),S.b))), plateG*(1.-T.g));

  // ---- four times the cylinder goes over the sheet
  vec4 on = vec4(laid(rolls.x, q.y, 1.), laid(rolls.y, q.y, -1.), laid(rolls.z, q.y, 1.), laid(rolls.w, q.y, -1.));
  float thin = 1. + press_*.34 - salt*.45 - worn*.22; vec3 col = paper;
  col *= mix(vec3(1.), pow(gold/stock, vec3(max(thin,.3))), clamp(yellow,0.,1.)*on.x);
  col *= mix(vec3(1.), pow(red/stock, vec3(max(mix(thin, heavy.r, T.r),.3))), clamp(max(plateR*(1.-salt*.5), letters.r),0.,1.)*on.y);
  col *= mix(vec3(1.), pow(blue/stock, vec3(max(mix(thin, heavy.g, T.g),.3))), clamp(max(plateB*(1.-salt*.5), letters.g),0.,1.)*on.z);
  col = mix(col, col*.022 + black*(.85+.5*pap.r), clamp(max(plateK*(1.-salt*.4), letters.b),0.,1.)*on.w);
  col *= 1. + clamp(dent,-1.,1.)*.055; // the letters are pressed into the paper

  // the cylinder itself, wet with the ink of its plate
  for (int i=0;i<4;i++) {
    float t = rolls[i]; if (t <= 0. || t >= 1.) continue;
    float way = i == 0 || i == 2 ? 1. : -1., at = way > 0. ? 1.1 - 1.2*t : -.1 + 1.2*t, d = (q.y - at)*all_.y/46.;
    col *= 1. - .45*exp(-max(abs(d)-1.,0.)*2.6);
    if (abs(d) < 1.) { vec3 ink = i == 0 ? gold : i == 1 ? red : i == 2 ? blue : black*1.6; float z = sqrt(1.-d*d), l = max(d*.45 + z*.89, 0.); col = ink*(.16 + .95*l) + vec3(.9,.93,1.)*(pow(l,38.)*.55 + .05*vn(vec2(P.x*.02, d*6.))*l); }
  }
  col *= mix(1.03, .90, smoothstep(.35,1.05, length((u-.5)*vec2(.92,1.)*1.3 + vec2(.10,-.10)))); // the light of the window falls on it from the upper left
  col *= 1. - .30*smoothstep(.05,0.,q.y)*step(.0005,lift); // its lower edge curls as it is pulled away
  gl_FragColor = vec4(mix(live, toGam(col), mixed)*(1.-fade), 1.);
}`;

const ramp = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const v = (value) => ({ value }),
  ink = (hex) => {
    const c = new Color(hex); // linear
    return new Vector3(c.r, c.g, c.b);
  };

export class Press {
  constructor(post) {
    this.post = post;
    this.mats = [];
    const P = (...a) => {
      const m = post.pass(...a);
      this.mats.push(m);
      return m;
    };
    const still = v(null),
      lab = v(null),
      flat = v(null),
      geo = v(null);
    this.maps = { still, lab, flat, geo };
    this.mid = v(new Vector3(0.5, 0.5, 20));
    this.lab = P('poster-lab', LAB, { t: still, px: v(new Vector2()) });
    this.flat = P('poster-flat', FLAT, { t: lab, px: v(new Vector2()), reach: v(1) });
    this.geo = P('poster-geo', GEO, { ...post.seen });
    this.key = P('poster-key', KEY, { tStill: still, tLab: lab, tFlat: flat, tGeo: geo, mid: this.mid, px: v(new Vector2()), unit: v(1), near: v(5), seed: v(0) }); // prettier-ignore
    this.print = P('print', PRINT, {
      tStill: still,
      tLab: lab,
      tFlat: flat,
      tGeo: geo,
      tKey: v(null),
      tPaper: v(null),
      tType: v(null),
      mid: this.mid,
      px: v(new Vector2()),
      res: v(new Vector2()),
      hub: v(new Vector2()),
      pic: v(new Vector4(0, 0, 1, 1)), //  x, y: where the lower left corner of the picture lies on the sheet, z: how much of the picture one sheet would hold
      clip: v(new Vector4(0, 0, 1, 1)),
      bed: v(new Vector4(0, 0, 1, 1)),
      slip: v(new Vector4()), //           how far the red and the blue plate lie beside the black one
      rolls: v(new Vector4()),
      stock: v(ink(INKS.stock)),
      gold: v(ink(INKS.gold)),
      red: v(ink(INKS.red)),
      blue: v(ink(INKS.blue)),
      black: v(ink(INKS.black)),
      unit: v(1),
      lift: v(0),
      seed: v(0),
      fade: v(0),
      mixed: v(1),
      foot: v(0),
      fine: v(2),
    });
    this.count = 0;
    this.leaving = false;
    this.steady = false; // every sheet like the one before, and it fades in and out
    this.words = WORDS; // the letters it needs, before anything can be set
    this.name = '';
    this.below = 0;
    this.sheet = null;
    this.type = null;
    this.p = new Vector3();
    this.a = new Vector3();
    this.b = new Vector3();
    this.box = [0, 0, 1, 1];
    post.press = this;
  }

  /** What is printed next. below: how much of the foot of the window is covered by something else, as a part of its height. */
  job({ name, below = 0 }) {
    this.name = name;
    this.below = below;
    this.sheet = null;
  }
  /** The plates take room, about 18 bytes a pixel, so they are only there while something is printed. */
  open() {
    this.post.press = this;
    if (!this.still) this.resize(this.post.w, this.post.h, true);
  }
  close() {
    this.drop();
    this.type?.dispose();
    this.type = this.sheet = null;
  }
  resize(w, h, open = !!this.still) {
    if (!open) return;
    this.drop();
    this.w = w;
    this.h = h;
    const { post, maps } = this,
      byte = { type: UnsignedByteType },
      small = { ...byte, generateMipmaps: true, minFilter: LinearMipmapLinearFilter };
    this.still = post.rt(w, h, byte);
    this.labRT = post.rt(w / 2, h / 2, small);
    this.flatRT = post.rt(w / 2, h / 2, small);
    this.geoRT = post.rt(w, h, { type: HalfFloatType, minFilter: NearestFilter, magFilter: LinearFilter });
    this.keyRT = post.rt(w, h, small);
    maps.still.value = this.still.texture;
    maps.lab.value = this.labRT.texture;
    maps.flat.value = this.flatRT.texture;
    maps.geo.value = this.geoRT.texture;
    this.print.uniforms.tKey.value = this.keyRT.texture;
  }
  /** The type for a sheet of this size, set anew when the size changes. */
  #set() {
    const { w, h } = this,
      key = `${w} ${h}`;
    if (this.sheet?.key === key) return this.sheet;
    this.type?.dispose();
    const s = set(w, h, { name: this.name, below: this.below * h });
    this.type = new CanvasTexture(s.canvas);
    this.type.generateMipmaps = true;
    this.type.minFilter = LinearMipmapLinearFilter;
    this.type.anisotropy = 4;
    this.print.uniforms.tType.value = this.type;
    this.print.uniforms.fine.value = Math.max(1, Math.log2((9 * s.unit * s.canvas.width) / w));
    return (this.sheet = { ...s, key, canvas: null });
  }
  /** The box round the globe and its foot in the picture, 0..1, y up. Null when some of it lies behind the camera. */
  #globe() {
    const { uOut, uBall, uUp, uLens } = this.post.seen,
      c = uBall.value,
      up = uUp.value,
      { p, a, b, box } = this,
      D = c.length();
    if (!uOut.value || D < RIM * 1.02) return null;
    box[0] = box[1] = Infinity;
    box[2] = box[3] = -Infinity;
    let whole = true;
    const put = () => {
      if (p.z > -0.05) {
        whole = false;
        return;
      }
      const x = (p.x / -p.z / uLens.value.z) * 0.5 + 0.5,
        y = (p.y / -p.z / uLens.value.w) * 0.5 + 0.5;
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    };
    const ring = (axis, middle, r, n) => {
      a.set(axis.y, axis.z, axis.x).cross(axis).normalize();
      b.crossVectors(axis, a).normalize();
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        p.copy(middle)
          .addScaledVector(a, Math.cos(t) * r)
          .addScaledVector(b, Math.sin(t) * r);
        put();
      }
    };
    const far = 1 - (RIM * RIM) / (D * D);
    ring((this.axis ??= new Vector3()).copy(c).divideScalar(D), (this.mid0 ??= new Vector3()).copy(c).multiplyScalar(far), RIM * Math.sqrt(far), 24);
    ring(up, this.mid0.copy(c).addScaledVector(up, FLOOR), FOOT, 24);
    return whole ? box : null;
  }
  /** Lays the picture on the sheet: the whole globe as large as the place allows, or what one sees from near by, as a picture that fills it. */
  #lay(sheet) {
    const { w, h } = this,
      { pic, clip, bed, hub } = this.print.uniforms,
      [wx, wy, ww, wh] = sheet.win,
      box = this.#globe(),
      cover = Math.max(ww, wh);
    let k = cover,
      cx = 0.5,
      cy = 0.5;
    if (box) {
      const fit = Math.min(ww / (box[2] - box[0]), wh / (box[3] - box[1]));
      cx = (box[0] + box[2]) / 2;
      cy = (box[1] + box[3]) / 2;
      k = Math.min(1.7, Math.max(fit, cover));
    }
    const whole = box && box[0] > -0.01 && box[1] > -0.01 && box[2] < 1.01 && box[3] < 1.01;
    let x = wx + ww / 2 - k * cx,
      y = wy + wh / 2 - k * cy;
    if (!whole) {
      x = Math.min(wx, Math.max(wx + ww - k, x));
      y = Math.min(wy, Math.max(wy + wh - k, y));
    }
    pic.value.set(x, y, 1 / k, 0);
    bed.value.set(...sheet.bed);
    if (whole) clip.value.set(0, 0, 1, 1);
    else clip.value.set(...sheet.win);
    // rays start behind the middle of the glass
    hub.value.set(((whole ? x + k * cx : wx + ww / 2) * w) / sheet.unit, ((whole ? y + k * (cy + (box[3] - box[1]) * 0.1) : wy + wh / 2) * h) / sheet.unit);
    this.mid.value.set(cx, whole ? cy + (box[3] - box[1]) * 0.12 : cy, whole ? Math.log2(Math.max(2, (box[2] - box[0]) * w * 0.3)) : 20);
    return k;
  }

  /** Print what lies in `still`. */
  pull(post, time, target) {
    const { w, h, lab, flat, geo, key, print, labRT, flatRT, geoRT, keyRT } = this,
      W = post.look.woodblock,
      p = print.uniforms,
      sheet = this.#set(),
      { unit } = sheet,
      k = this.#lay(sheet);
    lab.uniforms.px.value.set(1 / w, 1 / h);
    post.draw(lab, labRT);
    flat.uniforms.px.value.set(2 / w, 2 / h);
    flat.uniforms.reach.value = Math.max(0.75, (unit * 0.9) / k);
    post.draw(flat, flatRT);
    post.draw(geo, geoRT);
    const n = this.steady ? 0 : this.count++ % 3, // no two sheets are alike
      q = key.uniforms;
    q.px.value.set(1 / w, 1 / h);
    q.unit.value = unit / k; // so that a line is as wide as it should be once the picture lies on the sheet
    q.near.value = post.focused;
    q.seed.value = n;
    post.draw(key, keyRT);
    p.tPaper.value = post.paper;
    p.px.value.set(1 / w, 1 / h);
    p.res.value.set(w, h);
    p.unit.value = unit;
    p.fade.value = post.look.fade;
    p.seed.value = n;
    p.foot.value = (this.below * h) / unit;
    p.slip.value.set(1.9 + n * 0.25, -1.3 + n * 0.3, -1.5 + n * 0.2, 1.2 - n * 0.35);
    // One number drives the whole performance: the sheet, then the cylinder with one ink after the other
    const { leaving, steady } = this;
    p.mixed.value = steady ? ramp(0, 1, W) : 1;
    p.lift.value = steady ? 0 : leaving ? 1.12 * (1 - ramp(0, 1, W)) : -1.05 * (1 - ramp(0, 0.24, W));
    const roll = (i) => (steady || leaving || W >= 1 ? 1 : Math.max(0, Math.min(1, (W - (0.24 + i * 0.185)) / 0.175)));
    p.rolls.value.set(roll(0), roll(1), roll(2), roll(3));
    post.draw(print, target);
  }
  drop() {
    for (const t of [this.still, this.labRT, this.flatRT, this.geoRT, this.keyRT]) t?.dispose();
    this.still = this.labRT = this.flatRT = this.geoRT = this.keyRT = null;
  }
  dispose() {
    this.close();
    for (const m of this.mats) {
      m.dispose();
      const i = this.post.mats.indexOf(m);
      if (i >= 0) this.post.mats.splice(i, 1);
    }
    if (this.post.press === this) this.post.press = null;
  }
}
