import {
  Vector2,
  Vector3,
  Vector4,
  Color,
  UnsignedByteType,
  HalfFloatType,
  NearestFilter,
  LinearFilter,
  LinearMipmapLinearFilter,
  CanvasTexture,
} from 'three';
import { GLSL_SEEN } from './optics.js';

// The finished picture, cut into blocks and printed. The show poster has a press of its own (src/eggs/poster/press.js), and nothing loads this one.
//
//   lab     the picture at half size in a perceptual space
//   flat    colour areas: a Kuwahara filter with soft sectors, which keeps edges and shapes them like the cut of a knife
//   geo     nearness of everything, full size
//   key     the key block: lines from bends in nearness, and the small dark and bright things
//   print   one block per ink on poster stock, light inks first and the mark in the corner last
//
// Inks are transparent: a colour is the paper seen through a layer of ink, and a graded wash is that layer
// growing thicker. All numbers in pixels are relative to a sheet 900 high.
const INKS = [
  // [ink on paper, the colour of the scene it stands for, when its block is printed 0..1]. The first is the bare paper: snow.
  ['#efe3c9', '#dde3ea', 0],
  ['#e6cd96', '#dfc48a', 0.02],
  ['#bccfce', '#90aac6', 0.08],
  ['#d3a54a', '#dda22e', 0.24],
  ['#93a470', '#86ab4e', 0.34],
  ['#6f9aae', '#4a78a6', 0.42],
  ['#a39c90', '#969189', 0.5],
  ['#93603f', '#a9602a', 0.56],
  ['#4f6b52', '#33703c', 0.64],
  ['#2c5878', '#304a65', 0.72],
  ['#222f49', '#171f30', 0.82],
  ['#cb4628', '#e0380e', 0.92],
];

const GLSL_LAB = /* glsl */ `
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045, c)); }
vec3 toGam(vec3 c){ c = clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 toLab(vec3 c){ c = toLin(c); vec3 q = pow(max(vec3(dot(c,vec3(.4122215,.5363325,.0514460)), dot(c,vec3(.2119035,.6806995,.1073970)), dot(c,vec3(.0883025,.2817188,.6299787))), 0.), vec3(1./3.));
  return vec3(dot(q,vec3(.2104543,.7936178,-.0040720)), dot(q,vec3(1.9779985,-2.4285922,.4505937)), dot(q,vec3(.0259040,.7827718,-.8086758))); }
/** Day and night are brought to the same key: the exponent that lifts or lowers the mean lightness of the picture. */
float expo(float mean){ return clamp(log(mix(.40,.64, smoothstep(.18,.60,mean)))/log(clamp(mean,.03,.97)), .5, 1.35); }`;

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

const GEO = /* glsl */ `
varying vec2 u; ${GLSL_SEEN}
void main(){ vec3 s = seen(u); gl_FragColor = vec4(s.y/max(s.x, 1e-3), s.y, 1.-s.z, 1.); }`;

const GLSL_NOISE = /* glsl */ `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x), f.y); }`;

/** The key block, uncoloured. r: outlines and folds, g: small dark things, b: small bright things, a: how near the line is. */
const KEY = /* glsl */ `
varying vec2 u; uniform sampler2D tStill, tLab, tFlat, tGeo; uniform vec2 px; uniform float unit, near, seed;
${GLSL_LAB}
${GLSL_NOISE}
vec3 G(vec2 p){ return texture2D(tGeo, p).rgb; }
/** x: how sharply nearness bends across r pixels, 0 on any flat surface   y: the outline of the glass */
vec2 cut(vec2 p, vec3 c, float r, float a){
  vec2 m = vec2(0.);
  for(int i=0;i<4;i++){
    float an = a + float(i)*.7853982; vec2 d = vec2(cos(an), sin(an))*r*px; vec3 g = G(p+d), h = G(p-d);
    m = max(m, vec2(abs(g.r+h.r-2.*c.r)/max(max(max(g.r,h.r),c.r),1e-4), abs(g.b-h.b)));
  }
  return m;
}
void main(){
  vec2 q = u, P = gl_FragCoord.xy/unit; vec3 g0 = G(q);
  // letters, ropes and rabbits' eyes in black, snowflakes and stars as bare paper
  float w1 = 1.1*unit; vec3 L5 = texture2D(tStill,q).rgb*2. + texture2D(tStill,q+px*vec2(w1,0.)).rgb + texture2D(tStill,q-px*vec2(w1,0.)).rgb + texture2D(tStill,q+px*vec2(0.,w1)).rgb + texture2D(tStill,q-px*vec2(0.,w1)).rgb;
  float mean = textureLod(tLab, vec2(.5), 20.).r, ex = expo(mean), s = pow(max(toLab(L5/6.).x,0.), ex), flatL = pow(clamp(texture2D(tFlat,q).r,0.,1.), ex);
  float fine = smoothstep(.10,.20, flatL - s), bare = smoothstep(.12,.24, s - flatL);
  float nearer = clamp(g0.r*near, 0., 1.6), hand = vn(P*.030 + seed*11.), hand2 = vn(P*.09 + 31. + seed*7.);
  float w = unit*(.60 + 1.10*smoothstep(.15,1.1,nearer))*(.55 + .95*hand);
  vec2 e1 = cut(q, g0, max(w*.75,.8), .2), e2 = cut(q, g0, max(w*1.55,1.4), .6);
  float faint = .030 + .05*hand2, line = max(smoothstep(faint, faint*2.2, e1.x), smoothstep(faint*2.4, faint*4.5, e2.x));
  line = max(line, .75*smoothstep(.010,.024, e2.x*(.5+hand2))*smoothstep(.35,.9,nearer)); // folds and corners, thinner
  line = max(line, max(e1.y, e2.y));
  gl_FragColor = vec4(line, fine, bare, smoothstep(.75,.18,nearer)*(1.-g0.b));
}`;

const PRINT = /* glsl */ `
varying vec2 u; uniform sampler2D tStill, tLab, tFlat, tGeo, tKey, tPaper, tTitle;
uniform vec2 px, res, slip; uniform float unit, sheet, inks, stamp, seed, fade; uniform vec4 title; uniform vec3 seal;
uniform vec3 ink[${INKS.length}], lab[${INKS.length}]; uniform float turn[${INKS.length}];
${GLSL_LAB}
${GLSL_NOISE}

// ---- the blocks of colour
// for strong colours the hue counts and light and shade matter less: a red gate is red all round
float dist(vec3 a, vec3 b, float vivid){ vec3 d = (a-b)*vec3(1.-.5*vivid,1.55,1.55); return dot(d,d); }

void main(){
  vec2 P = gl_FragCoord.xy/unit; // sheet coordinates
  // The sheet comes down from the right; its leading edge still curls up.
  float edge = mix(1.16, -.20, sheet) + .035*sin(u.y*2.6+.5), curl = smoothstep(edge+.13, edge, u.x), over = step(edge, u.x);
  vec3 live = texture2D(tStill, u).rgb;
  if (over < .5) { live *= 1.-.55*exp(-(edge-u.x)*15.)*step(.001,sheet)*step(sheet,.999); gl_FragColor = vec4(live*(1.-fade), 1.); return; }
  vec2 q = u; q.x += curl*curl*.045;

  vec4 pap = texture2D(tPaper, P/256.*.92), pap2 = texture2D(tPaper, P.yx/256.*.31 + .37);
  vec3 washi = ink[0]*(1. + (pap.g-.5)*.10 + (pap.r-.5)*.045 + (pap2.b-.5)*.055) - pap.a*vec3(.10,.13,.16)*.5;

  // ---- frame: a margin of bare paper, a thin line cut by hand
  float m = min(res.x,res.y)/unit*.024 + 3.; vec2 half_ = res/unit*.5 - m, c0 = P - res/unit*.5;
  c0 += (vec2(vn(P*.021+3.), vn(P*.021+9.))-.5)*1.5;
  vec2 k = abs(c0) - half_ + 5.; float sd = length(max(k,0.)) + min(max(k.x,k.y),0.) - 5.;
  vec2 ks = abs(c0 + slip) - half_ + 5.; float sc = length(max(ks,0.)) + min(max(ks.x,ks.y),0.) - 5.;
  float inside = smoothstep(.6,-.6,sc);

  // ---- colour, printed a hair off the key block
  vec2 knife = (vec2(vn(P*.052+17.), vn(P*.052+71.))-.5)*6. + (vec2(vn(P*.19+5.), vn(P*.19+27.))-.5)*2.6; // edges as a blade leaves them
  vec2 qc = q + (slip + knife)*unit*px; vec3 f = texture2D(tFlat, qc).rgb, wide = textureLod(tFlat, qc, log2(unit*24.)-1.).rgb;
  f = mix(wide, f, smoothstep(.025, .085, length((f-wide)*vec3(1.,1.2,1.2)))); // faint mottling becomes one calm area
  f.yz = (f.yz-.5)/1.4;
  float ex = expo(textureLod(tLab, vec2(.5), 20.).r);
  // Lacquer is told from wood, rosy mist and evening slopes by how red it is for its lightness and by its hue. Red it stays, in blue moonlight too.
  float red = smoothstep(.115, .160, f.y/max(f.x,.10))*smoothstep(.85, .60, f.z/max(f.y,.002));
  vec3 c = vec3(pow(clamp(f.x,0.,1.), ex), f.yz*(1.45 + (1.-ex)*vec2(mix(.8, 2.4, red), .8)));
  float sky = 1. - texture2D(tGeo, q + slip*unit*px).g;
  // wood grain of the blocks: long rings, seen where a lot of ink lies
  float ring = P.y*.060 + 6.*vn(P*vec2(.0019,.0085)+2.) + .9*vn(P*vec2(.006,.05)); ring = abs(fract(ring)-.5)*2.;
  float grain = (smoothstep(.10,.95,ring)-.5)*smoothstep(.25,.85,vn(P*vec2(.0035,.016)+40.)) + (vn(P*vec2(.03,.9)+7.)-.5)*.6;
  float rub = (pap2.b-.5)*1.1 + (vn(P*.012 + seed*3.1) - .5)*.5; // the printer's pad presses unevenly
  float dry = smoothstep(.66,.80, pap.r + (pap2.r-.5)*.25); // specks where the ink did not take

  vec3 a = c; float d1 = 9., d2 = 9., deep = smoothstep(.78,.66,c.x), vivid = smoothstep(.07,.16,length(c.yz))*deep; int i1 = 0, i2 = 0; // deep: a cloud flushed by the dawn stays paper
  for(int i=0;i<${INKS.length};i++){ float d = dist(a, lab[i], vivid)*(i == ${INKS.length - 1} ? 1.-.78*red : 1.); if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d < d2) { d2 = d; i2 = i; } }
  float gap = sqrt(d2)-sqrt(d1), t = .5 + .5*smoothstep(0.,.022,gap);
  float p1 = smoothstep(turn[i1], turn[i1]+.10, inks), p2 = smoothstep(turn[i2], turn[i2]+.10, inks);
  float depth1 = clamp(1.15 - lab[i1].x, 0., 1.), thick = 1. + (grain*.34*depth1 + rub*.22 - dry*.30*depth1) + .22*(1.-smoothstep(0.,.05,gap));
  vec3 T = mix(mix(vec3(1.), ink[i2]/ink[0], p2), mix(vec3(1.), ink[i1]/ink[0], p1), t);
  vec3 col = washi*pow(max(T,1e-3), vec3(max(thick,0.)));
  if (sky > .02) { // the sky is wiped onto one block: blue thins out toward the horizon, warmth is laid over it
    float warm = clamp((c.y*1.1 + c.z)*7., 0., 1.)*smoothstep(.2,.5,c.x), blue = clamp((.975-c.x)*1.75, 0., 1.35)*(1.-warm*.75);
    float top = smoothstep(.62,1.02, q.y + (vn(vec2(P.x*.008,2.))-.5)*.05); blue += top*(.42 + .30*(1.-warm));
    blue *= smoothstep(turn[9]-.35, turn[9], inks)*(1. + grain*.20 + rub*.16 - dry*.20);
    vec3 s = washi*pow(ink[9]/ink[0], vec3(max(blue,0.)))*pow(vec3(.83,.42,.27)/ink[0], vec3(warm*.95*smoothstep(turn[3], turn[11], inks)*(1.+rub*.2)));
    col = mix(col, s, sky);
  }

  // ---- the key block, printed last of the large ones: bare specks first, then the lines
  vec2 wob = q + (vec2(vn(P*.043+3.7), vn(P*.043+55.))-.5)*2.6*unit*px, o = px*.42; // no line is quite straight
  vec4 key = (texture2D(tKey, wob+o) + texture2D(tKey, wob-o) + texture2D(tKey, wob+vec2(o.x,-o.y)) + texture2D(tKey, wob+vec2(-o.x,o.y)))*.25;
  col = mix(col, washi, key.b*.92*inks);
  vec2 cr = px*unit*9.; float lod = log2(unit*18.), many = (textureLod(tKey, q+cr*vec2(1.,.4), lod).r + textureLod(tKey, q-cr*vec2(1.,.4), lod).r + textureLod(tKey, q+cr*vec2(.4,-1.), lod).r + textureLod(tKey, q-cr*vec2(.4,-1.), lod).r)*.25;
  float crowd = smoothstep(.36, .62, many); // twigs and needles: where lines crowd together the carver leaves some out
  float worn = smoothstep(.70,.84, vn(P*.031 + 53. + seed*5.)*.75 + pap.r*.42), line = max(smoothstep(.16,.62,key.r)*(1. - .7*worn)*(1.-.30*key.a)*(1.-.62*crowd), smoothstep(.12,.7,key.g)*.92); // lines break here and there
  vec3 sumi = mix(vec3(.020,.017,.018), ink[10]*.75, key.a*.85); // far lines are cut finer and printed in blue
  col = mix(col, col*.04 + sumi*(.9 + .5*pap.r), clamp(line,0.,1.)*(1.-dry*.25));

  col = mix(washi, col, inside);
  col = mix(col, vec3(.022,.018,.018), smoothstep(1.35,.55, abs(sd))*(.8+.2*vn(P*.03)));

  // ---- title, signature and the mark in the corner
  vec2 tuv = (gl_FragCoord.xy - title.xy)/title.zw;
  if (all(greaterThan(tuv, vec2(0.))) && all(lessThan(tuv, vec2(1.)))) {
    vec3 tt = texture2D(tTitle, tuv).rgb; col = mix(col, washi*pow(ink[1]/ink[0], vec3(.55 + rub*.2)), tt.g*(.25+.75*smoothstep(0.,.3,inks)));
    col = mix(col, vec3(.024,.019,.019), tt.r*(1.-dry*.35));
  }
  if (stamp > 0.) {
    float big = 1. + .35*(1.-smoothstep(0.,.55,stamp)); vec2 suv = (tuv - seal.xy)/big + seal.xy;
    if (all(greaterThan(suv, vec2(0.))) && all(lessThan(suv, vec2(1.)))) { float r = texture2D(tTitle, suv).b*smoothstep(0.,.5,stamp); col = mix(col, washi*pow(ink[11]/ink[0], vec3(1.12+rub*.4)), r*(1.-dry*.45)); }
  }
  col *= 1. - .30*curl*curl + .22*smoothstep(.0,.5,curl)*(1.-smoothstep(.5,1.,curl)); // light on the curl
  col *= mix(1., .94, smoothstep(.55,.95, length((u-.5)*vec2(.95,1.)*1.25)));
  gl_FragColor = vec4(toGam(col)*(1.-fade), 1.);
}`;

const ramp = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const labOf = (c) => {
  const l = Math.cbrt(0.4122215 * c.r + 0.5363325 * c.g + 0.051446 * c.b),
    m = Math.cbrt(0.2119035 * c.r + 0.6806995 * c.g + 0.107397 * c.b),
    s = Math.cbrt(0.0883025 * c.r + 0.2817188 * c.g + 0.6299787 * c.b);
  return new Vector3(
    0.2104543 * l + 0.7936178 * m - 0.004072 * s,
    1.9779985 * l - 2.4285922 * m + 0.4505937 * s,
    0.025904 * l + 0.7827718 * m - 0.8086758 * s,
  );
};

export class Press {
  constructor(post) {
    this.post = post;
    const v = (value) => ({ value }),
      P = (...a) => {
        const m = post.pass(...a);
        this.mats.push(m);
        return m;
      };
    this.mats = [];
    const colours = INKS.map(([hex]) => new Color(hex)); // linear
    this.lab = P('print-lab', LAB, { t: v(null), px: v(new Vector2()) });
    this.flat = P('print-flat', FLAT, { t: v(null), px: v(new Vector2()), reach: v(1) });
    this.geo = P('print-geo', GEO, { ...post.seen });
    this.key = P('print-key', KEY, {
      tStill: v(null),
      tLab: v(null),
      tFlat: v(null),
      tGeo: v(null),
      px: v(new Vector2()),
      unit: v(1),
      near: v(5),
      seed: v(0),
    });
    this.print = P('print', PRINT, {
      tStill: v(null),
      tLab: v(null),
      tFlat: v(null),
      tGeo: v(null),
      tKey: v(null),
      tPaper: v(null),
      tTitle: v(null),
      px: v(new Vector2()),
      res: v(new Vector2()),
      slip: v(new Vector2()),
      unit: v(1),
      sheet: v(0),
      inks: v(0),
      stamp: v(0),
      seed: v(0),
      fade: v(0),
      title: v(new Vector4(-9, -9, 1, 1)),
      seal: v(new Vector3(0.5, 0.2, 1)),
      ink: v(colours.map((c) => new Vector3(c.r, c.g, c.b))),
      lab: v(INKS.map((i) => labOf(new Color(i[1])))),
      turn: v(INKS.map((i) => i[2] * 0.9)),
    });
    this.count = 0;
    this.leaving = false;
    this.steady = false;
    this.aspect = 0.4;
    this.texture = null;
    post.press = this;
  }
  /** Paper and blocks take room, about 18 bytes a pixel, so they are only there while something is printed. */
  open() {
    if (!this.still) this.resize(this.post.w, this.post.h, true);
  }
  close() {
    this.drop();
  }
  resize(w, h, open = !!this.still) {
    if (!open) return;
    this.drop();
    this.w = w;
    this.h = h;
    const { post } = this,
      byte = { type: UnsignedByteType };
    this.still = post.rt(w, h, byte);
    this.labRT = post.rt(w / 2, h / 2, { ...byte, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    this.flatRT = post.rt(w / 2, h / 2, { ...byte, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    this.geoRT = post.rt(w, h, { type: HalfFloatType, minFilter: NearestFilter, magFilter: LinearFilter });
    this.keyRT = post.rt(w, h, { ...byte, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  }
  /** The title piece: a canvas whose red channel is black ink, green the ground of the cartouche, blue the seal. seal: its centre in the canvas, 0..1, y down. */
  setTitle(canvas, seal) {
    this.texture?.dispose();
    this.texture = new CanvasTexture(canvas);
    this.texture.generateMipmaps = true;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.anisotropy = 4;
    this.aspect = canvas.width / canvas.height;
    this.print.uniforms.tTitle.value = this.texture;
    this.print.uniforms.seal.value.set(seal[0], 1 - seal[1], 1);
  }
  /** Print what lies in `still`. */
  pull(post, time, target) {
    const { w, h, lab, flat, geo, key, print, still, labRT, flatRT, geoRT, keyRT } = this,
      W = post.look.woodblock,
      p = print.uniforms,
      unit = Math.min(h, w * 1.35) / 900;
    lab.uniforms.t.value = still.texture;
    lab.uniforms.px.value.set(1 / w, 1 / h);
    post.draw(lab, labRT);
    flat.uniforms.t.value = labRT.texture;
    flat.uniforms.px.value.set(2 / w, 2 / h);
    flat.uniforms.reach.value = Math.max(0.75, unit * 0.9);
    post.draw(flat, flatRT);
    post.draw(geo, geoRT);
    p.tStill.value = still.texture;
    p.tLab.value = labRT.texture;
    p.tFlat.value = flatRT.texture;
    p.tGeo.value = geoRT.texture;
    p.tPaper.value = post.paper;
    p.px.value.set(1 / w, 1 / h);
    p.res.value.set(w, h);
    p.unit.value = unit;
    p.tKey.value = keyRT.texture;
    p.fade.value = post.look.fade;
    // The parts of the performance, all driven by one number: the sheet, the inks one after another, the seal.
    p.sheet.value = this.leaving ? ramp(0, 1, W) : ramp(0, 0.4, W);
    p.inks.value = this.leaving ? 1 : ramp(0.3, 0.9, W) * 1.0;
    p.stamp.value = this.leaving ? 1 : Math.max(0, (W - 0.9) / 0.1);
    // Each impression sits a little differently on the paper.
    const n = this.steady ? 0 : this.count++ % 3,
      k = key.uniforms;
    k.tStill.value = still.texture;
    k.tLab.value = labRT.texture;
    k.tFlat.value = flatRT.texture;
    k.tGeo.value = geoRT.texture;
    k.px.value.set(1 / w, 1 / h);
    k.unit.value = unit;
    k.near.value = post.focused;
    k.seed.value = n;
    post.draw(key, keyRT);
    const a = 2.2 + n * 2.4,
      r = 1.05 + n * 0.22;
    p.seed.value = n;
    p.slip.value.set(Math.cos(a) * r, Math.sin(a) * r);
    if (this.texture) {
      const tall = w < h,
        th = Math.min(h * (tall ? 0.235 : 0.34), 330 * unit),
        tw = th * this.aspect,
        m = Math.min(w, h) * 0.024 + 3 * unit;
      p.title.value.set(
        w - Math.max(m + 14 * unit, tall ? 0 : 74 * post.unit) - tw,
        h - (tall ? Math.max(m + 14 * unit, 74 * post.unit) : m + 16 * unit) - th,
        tw,
        th,
      );
    }
    post.draw(print, target);
  }
  drop() {
    for (const t of [this.still, this.labRT, this.flatRT, this.geoRT, this.keyRT]) t?.dispose();
    this.still = this.labRT = this.flatRT = this.geoRT = this.keyRT = null;
  }
  dispose() {
    this.drop();
    this.texture?.dispose();
    for (const m of this.mats) {
      m.dispose();
      const i = this.post.mats.indexOf(m);
      if (i >= 0) this.post.mats.splice(i, 1);
    }
    if (this.post.press === this) this.post.press = null;
  }
}
