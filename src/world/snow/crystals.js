import {
  WebGLRenderTarget,
  HalfFloatType,
  UnsignedByteType,
  RGBAFormat,
  NearestFilter,
  LinearFilter,
  LinearMipmapLinearFilter,
  ShaderMaterial,
  NoBlending,
  Mesh,
  Scene,
  OrthographicCamera,
  BufferGeometry,
  BufferAttribute,
  Vector4,
  GLSL3,
} from 'three';

// Sixteen snow crystals (雪華 sekka, "snow flowers"), drawn in a shader from the symmetry of ice.
//
// Ice grows in sixths: every arm is a copy of the first, and each arm mirrors itself. So a picture of half an arm, a
// 30 degree wedge, is the whole crystal at twelve times the sharpness. All straight edges run along the facets of the
// hexagonal lattice, branches leave the arm at exactly 60 degrees, tips are 120 degrees wide. Within those laws the
// table below follows the shapes of the snow crystal chart: dendrites, ferns, twelve-armed twins, stars, plates,
// sectored plates, skeletons, needles, and the capped column that Japanese observers call tsuzumi (鼓) after the hand drum.
//
// The atlas holds, per design: slope of the relief (r, g), distance to the edge (b), bright ribs (a).
const TILE = [512, 256],
  PAD = [0.045, 0.02],
  RANGE = 0.1;

// [plate radius, growth rings, notch between the arms, rib to the corner]  [arm length, half width at the root, at the tip, plate at the tip]
// [branches on each side, first one at, room inside, room outside]        [half width of a branch, side branches per unit, dice, kind]
// kinds: 0 six arms, 1 twelve arms, 2 open skeleton, 3 needles, 4 drum. The first eight may be irregular, arm by arm.
const DESIGNS = [
  // stellar dendrite
  [
    [0.15, 1, 0, 1],
    [1, 0.034, 0.02, 0],
    [6, 0.2, 0.86, 0.86],
    [0.021, 0, 3, 0],
  ],
  // fern
  [
    [0.08, 0, 0, 1],
    [1, 0.022, 0.012, 0],
    [15, 0.1, 0.92, 0.62],
    [0.009, 34, 11, 0],
  ],
  // plates on the tips
  [
    [0.2, 2, 0, 1],
    [1, 0.03, 0.026, 0.13],
    [4, 0.36, 0.7, 0.8],
    [0.026, 0, 5, 0],
  ],
  // lace, filled to a hexagon
  [
    [0.12, 1, 0, 1],
    [1, 0.026, 0.014, 0],
    [11, 0.14, 0.94, 1.0],
    [0.0125, 22, 7, 0],
  ],
  // twelve arms
  [
    [0.1, 0, 0, 1],
    [1, 0.024, 0.014, 0],
    [6, 0.34, 0.42, 0.5],
    [0.013, 0, 13, 1],
  ],
  // simple star
  [
    [0.17, 1, 0, 1],
    [1, 0.062, 0.03, 0],
    [2, 0.3, 0.5, 0.42],
    [0.034, 0, 17, 0],
  ],
  // star with feathered ends
  [
    [0.24, 2, 0, 1],
    [1, 0.036, 0.022, 0],
    [5, 0.42, 0.62, 1.0],
    [0.018, 26, 19, 0],
  ],
  // garden dendrite
  [
    [0.1, 0, 0, 1],
    [1, 0.03, 0.03, 0.09],
    [7, 0.16, 0.6, 0.5],
    [0.016, 0, 23, 0],
  ],
  // hexagonal plate with a star frozen in
  [
    [1, 5, 0, 1],
    [0.62, 0.03, 0.014, 0],
    [3, 0.24, 0.5, 0.5],
    [0.016, 0, 2, 0],
  ],
  // sectored plate
  [
    [1, 3, 0.24, 1.4],
    [0.3, 0.03, 0.02, 0],
    [0, 0, 0, 0],
    [0.02, 0, 4, 0],
  ],
  // star of plates
  [
    [0.46, 3, 0.06, 1],
    [1, 0.105, 0.12, 0.2],
    [0, 0, 0, 0],
    [0.03, 0, 6, 0],
  ],
  // open skeleton
  [
    [1, 1, 0.1, 1],
    [0.3, 0.03, 0.02, 0],
    [2, 0.42, 0.5, 0.62],
    [0.022, 0, 8, 2],
  ],
  // broad branches
  [
    [0.36, 2, 0.05, 1],
    [1, 0.05, 0.03, 0],
    [4, 0.46, 0.7, 0.92],
    [0.04, 0, 10, 0],
  ],
  // plate that began to branch
  [
    [0.74, 4, 0.16, 1],
    [1, 0.045, 0.02, 0],
    [3, 0.7, 0.24, 0.6],
    [0.016, 0, 12, 0],
  ],
  // needles
  [
    [0, 0, 0, 0],
    [1, 0.042, 0.036, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 3],
  ],
  // drum
  [
    [0, 0, 0, 0],
    [0.6, 0.17, 0.17, 0.46],
    [0, 0, 0, 0],
    [0, 0, 0, 4],
  ],
];

/** Read a crystal of radius 1 at q. t: slope x, slope y, distance to the edge (inside < 0), ribs. back turns the slope into the plane of q. */
export const GLSL_FOLD = /* glsl */ `
void crystalAt(vec2 q, float k, float seed, float lod, out vec4 t, out mat2 back){
  if (k > 13.5) { vec2 s = vec2(q.x < 0. ? -1. : 1., q.y < 0. ? -1. : 1.); q *= s; back = mat2(s.x, 0., 0., s.y); }
  else {
    float arm = floor(atan(q.y, q.x)/1.0471976 + .5), c = cos(arm*1.0471976), n = sin(arm*1.0471976);
    q = vec2(q.x*c + q.y*n, q.y*c - q.x*n); float m = q.y < 0. ? -1. : 1.; q.y *= m;
    if (k < 7.5) q *= 1. + .10*fract(sin((arm + 7.)*12.9898 + seed*78.233)*43758.5453);
    back = mat2(c, n, -n*m, c*m);
  }
  vec2 at = min(q, vec2(1.04, .52)), uv = (at + vec2(${PAD[0]}, ${PAD[1]})) * TILE_PX;
  t = textureLod(tAtlas, (uv + vec2(mod(k, 4.), floor(k*.25))*TILE_PX*vec2(${(TILE[0] / 470).toFixed(5)}, ${(TILE[1] / 470).toFixed(5)})) / (TILE_PX*vec2(${((TILE[0] * 4) / 470).toFixed(5)}, ${((TILE[1] * 4) / 470).toFixed(5)})), lod);
  t.z = (t.z - .5)*${(2 * RANGE).toFixed(2)} + length(q - at);     // beyond the painted tile the distance goes on growing
}
/** The same, averaged over one pixel (dx, dy: its sides): a few units away the ridges are finer than a pixel, and one look would sparkle. */
const vec2 LOOKS[4] = vec2[4](vec2(-.375, .125), vec2(-.125, -.375), vec2(.125, .375), vec2(.375, -.125));
void crystalOver(vec2 q, vec2 dx, vec2 dy, float k, float seed, float lod, out vec4 t, out vec2 bend){
  t = vec4(0.); bend = vec2(0.); vec4 s; mat2 back;
  for (int i = 0; i < 4; i++) { crystalAt(q + dx*LOOKS[i].x + dy*LOOKS[i].y, k, seed, lod, s, back); t += s*.25; bend += back*(s.xy*2. - 1.)*.25; }
}`;

const DRAW = /* glsl */ `
#define C30 .8660254
uniform vec4 D[${DESIGNS.length * 4}]; uniform vec2 uTile; layout(location = 0) out vec4 o;
float d11(float x){ return fract(sin(x*127.1 + 3.7)*43758.5453); }
struct Ice { float d, h, rib; };
void add(inout Ice i, float d, float h, float rib){ if (d < 0.) { i.h = max(i.h, h); i.rib = max(i.rib, rib); } i.d = min(i.d, d); }
/** A branch: straight sides and a 120 degree tip. x distance, y across 0..1, z along 0..1 */
vec3 rod(vec2 p, vec2 at, vec2 dir, float l, float w0, float w1){
  vec2 q = p - at; float al = dot(q, dir), ac = abs(q.x*dir.y - q.y*dir.x), f = clamp(al/l, 0., 1.), w = mix(w0, w1, f);
  return vec3(max(max(ac - w, (al - l)*C30 + ac*.5), -al - w), ac/w, f);
}
float hexagon(vec2 p, float R){ p = abs(p); return max(p.x*C30 + p.y*.5, p.y) - R*C30; }
float line(float x, float w){ return smoothstep(w, 0., abs(x)); }
void branch(inout Ice i, vec3 r, float w){
  float wide = smoothstep(.018, .05, w), roof = 1. - r.y;                         // thin ones are ridges, broad ones flat with a rib and a rim
  add(i, r.x, mix(.35 + .6*roof, .42 + .30*line(r.y, .30) + .18*smoothstep(.70, .95, r.y), wide), max(line(r.y, mix(.55, .22, wide)), .5*wide*smoothstep(.72, .96, r.y)));
}
void arm(inout Ice i, vec2 p, vec4 A, vec4 B, vec4 E){
  branch(i, rod(p, vec2(0.), vec2(1., 0.), A.x, A.y, A.z), A.y);
  if (A.w > 0.) { vec2 c = p - vec2(A.x - A.w, 0.); float d = hexagon(c, A.w); add(i, d, .45 + .25*line(d + .012, .012) + .2*line(d + A.w*.42, .010) + .15*line(c.y, .012), max(line(d + .010, .014), max(.7*line(d + A.w*.42, .010), .8*line(c.y, .010)))); }
  vec2 dir = vec2(.5, C30);
  for (int k = 0; k < 16; k++) {
    if (float(k) >= B.x) break;
    float g = (float(k) + .15 + .5*d11(E.z + float(k)*3.1))/B.x, x = mix(B.y, A.x*.95, g);
    float l = min(B.z*x, B.w*(A.x - x) + .025) * (.70 + .42*d11(E.z*1.7 + float(k)*5.3));
    vec3 r = rod(p, vec2(x, 0.), dir, l, E.x, E.x*.62); branch(i, r, E.x);
    if (E.y > 0.) {                                                               // side branches of the branch, like the teeth of a comb
      vec2 q = p - vec2(x, 0.); float al = dot(q, dir), ac = abs(q.x*dir.y - q.y*dir.x), u = al - ac*.57735, n = floor(u*E.y);
      float c = abs(fract(u*E.y) - .5)/E.y*C30, reach = min(.34*(l - (n + .5)/E.y), .30/B.x*A.x + .012) * (.7 + .5*d11(n + E.z + float(k)*9.));
      if (n > .5 && reach > .006) add(i, max(max(c - E.x*.52, ac*1.1547 - reach), -u), .32 + .35*(1. - c/(E.x*.52)), .5*line(c, E.x*.4));
    }
  }
}
Ice crystal(int k, vec2 p){
  vec4 P = D[k*4], A = D[k*4+1], B = D[k*4+2], E = D[k*4+3]; Ice i = Ice(1., 0., 0.); int kind = int(E.w + .5);
  if (kind == 3) {                                                                // a sheaf of needles, hollow at the ends
    p = abs(p);
    vec3 r = rod(p, vec2(0.), vec2(1., 0.), .98, A.y, A.z); branch(i, r, .03); i.h -= .35*line(p.y, .012)*smoothstep(.62, .8, p.x);
    r = rod(p - vec2(0., .066), vec2(-.4, 0.), vec2(1., 0.), 1.14, .021, .015); branch(i, r, .02);
    r = rod(p - vec2(0., .112), vec2(-.2, 0.), vec2(1., 0.), .62, .016, .012); branch(i, r, .02);
    return i;
  }
  if (kind == 4) {                                                                // a column between two plates, seen from the side
    p = abs(p); float col = max(p.y - A.y, p.x - A.x), cap = max(p.y - A.w - .02*step(p.x, A.x + .07), abs(p.x - A.x - .035) - .035);
    float waist = abs(p.y - A.y*(.10 + .78*p.x/A.x)), edge = line(col + .012, .014);
    add(i, col, .42 + .20*smoothstep(.12, .0, p.y) + .25*line(waist, .016) + .15*edge, max(line(waist, .014), max(.8*edge, .4*line(p.y - .085, .006))));
    add(i, cap, .75 + .2*line(p.x - A.x - .035, .016), .55 + .45*line(cap + .008, .010)); return i;
  }
  float a = atan(p.y, p.x); a -= floor(a/1.0471976 + .5)*1.0471976; p = length(p)*vec2(cos(a), abs(sin(a)));   // into the wedge
  arm(i, p, A, B, E);
  if (kind == 1) { vec2 q = vec2(p.x*C30 + p.y*.5, abs(p.y*C30 - p.x*.5)); vec4 A2 = A; A2.x *= .90; arm(i, q, A2, B, E + vec4(0., 0., 5., 0.)); }
  if (P.x > 0.) {
    float d = hexagon(p, P.x), side = p.x*.5 - p.y*C30, out_ = p.x*C30 + p.y*.5;  // distance from the line between two arms, and along it
    float cut = (out_ - P.x*C30 + P.z) * .5 - side * C30; if (P.z > 0.) d = max(d, cut);
    if (kind == 2) {                                                              // windows between the ribs
      float bars = min(min(p.y - .035, -hexagon(p, .90) - .02), hexagon(p, .24)); bars = min(bars, abs(hexagon(p, .60)) - .035); bars = min(bars, side - .02); d = max(d, bars);
    }
    float h = .40 + .30*line(d + .014, .014) + .22*P.w*line(p.y, .022) + .14*line(side, .012)*step(.01, P.z), rib = max(line(d + .010, .014), max(P.w*.8*line(p.y, .014), .55*line(side, .008)*step(.01, P.z)));
    for (int n = 1; n <= 5; n++) { if (float(n) > P.y) break; float e = hexagon(p, P.x*(1. - pow(float(n)/(P.y + 1.), 1.25)*.92)); h += (mod(float(n), 2.) < .5 ? .16 : -.12)*line(e, .012); rib = max(rib, (.35 + .3*d11(E.z + float(n)))*line(e, .007)); }
    h += .025*sin(d*190.) * step(.3, P.x);
    add(i, d, h, rib);
  }
  return i;
}
void main(){
  vec2 g = gl_FragCoord.xy, c = floor(g/uTile), p = (g - c*uTile)/(uTile.x*${(470 / TILE[0]).toFixed(6)}) - vec2(${PAD[0]}, ${PAD[1]});
  Ice i = crystal(int(c.y*4. + c.x), p); o = vec4(i.h*smoothstep(.004, -.010, i.d), i.d, i.rib*smoothstep(.004, -.004, i.d), 1.);
}`;
const PACK = /* glsl */ `
uniform sampler2D tIce; uniform vec2 uTile; layout(location = 0) out vec4 o;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(tIce, 0) - 1; vec3 s = texelFetch(tIce, c, 0).rgb; float px = uTile.x*${(470 / TILE[0]).toFixed(6)};
  #define H(x, y) texelFetch(tIce, clamp(c + ivec2(x, y), ivec2(0), m), 0).r
  vec2 g = vec2(H(-1, 0)*2. + H(-1, 1) + H(-1, -1) - H(1, 0)*2. - H(1, 1) - H(1, -1), H(0, -1)*2. + H(1, -1) + H(-1, -1) - H(0, 1)*2. - H(1, 1) - H(-1, 1)) * (px/8.*.028);
  o = vec4(clamp(g, -1., 1.)*.5 + .5, clamp(s.g/${(2 * RANGE).toFixed(2)} + .5, 0., 1.), clamp(s.b, 0., 1.));
}`;

export class CrystalAtlas {
  /** scale 1: 2048 x 1024, .5: 1024 x 512 */
  constructor(renderer, scale = 0.5) {
    this.renderer = renderer;
    this.w = TILE[0] * 4 * scale;
    this.h = TILE[1] * 4 * scale;
    /** Texels per unit of radius, and the coarsest level at which a design does not yet run into its neighbour in the atlas. */
    this.density = 470 * scale;
    this.coarsest = Math.log2(this.density) - 4.48;
    this.target = new WebGLRenderTarget(this.w, this.h, {
      type: UnsignedByteType,
      format: RGBAFormat,
      depthBuffer: false,
      magFilter: LinearFilter,
      minFilter: LinearMipmapLinearFilter,
      generateMipmaps: true,
    });
    this.texture = this.target.texture;
    this.paint();
  }
  /** Draw all designs. Also after a lost context. */
  paint() {
    const { renderer, w, h } = this,
      tile = { value: { x: w / 4, y: h / 4 } };
    const ice = new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      format: RGBAFormat,
      depthBuffer: false,
      magFilter: NearestFilter,
      minFilter: NearestFilter,
    });
    const mat = (fragmentShader, uniforms) =>
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
      });
    const draw = mat(DRAW, { D: { value: DESIGNS.flat().map((v) => new Vector4(...v)) }, uTile: tile }),
      pack = mat(PACK, { tIce: { value: ice.texture }, uTile: tile });
    const tri = new BufferGeometry();
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const scene = new Scene(),
      quad = new Mesh(tri, draw),
      cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad.frustumCulled = false;
    scene.add(quad);
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(ice);
    renderer.render(scene, cam);
    quad.material = pack;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(old);
    ice.dispose();
    draw.dispose();
    pack.dispose();
    tri.dispose();
  }
  dispose() {
    this.target.dispose();
  }
}
