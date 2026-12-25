// What everything on the floor of the Dome is drawn with: the material of the kit, and four things more.
//
//   the ripple     one set takes the place of another in a ring that runs outward from the middle: before it the old one folds flat, behind it the new one pops up
//   stage light    six lamps of its own for every set. Sun and sky do not reach in here, and a concert in the light of an ice rink is none
//   the floor      ice and pale boards throw the light back from below, onto faces and the fronts of jerseys (`shine` of a set)
//   contact        what stands close together, and close to the floor, is a little darker there (plan.js). No lamp in here throws a shadow
//   gloss          ice and varnished boards mirror the lamps in the rafters
//   the many       a crowd on the floor that dances to the beat (throng.js), and what flies about: ice from a skate, sand, paper (spray.js), instances of the same material
//
// Every set has numbers of its own for these (own()), and all sets share the programs.
import { Color, DoubleSide, Vector4 } from 'three';
import { kitMaterial, makeMaterial } from '../../../../core/material.js';
import { DOME, GROUND } from '../../../../core/layout.js';
import { FLOOR } from '../../shape.js';

export const LAMPS = 6; //   for each set
export const WIDE = 1.86; //  the ring has left the floor when it is this large
export const SLOPE = 0.5; //  so far behind the ring everything has its height
export const PLAN = 1.8; //   half the width of the plan of the floor
const f = (x) => x.toFixed(5),
  Y = f(GROUND + FLOOR.y),
  CENTRE = `vec2(${f(DOME.x)}, ${f(DOME.z)})`,
  c = f(Math.cos(DOME.h)),
  s = f(Math.sin(DOME.h));

/** For any shader that stands on this floor. In the vertex shader `fold(wp)`, in the fragment shader `if (gone(p)) discard;`. */
export const RIPPLE = /* glsl */ `
uniform vec4 uRing; // x: from here on inward a newer set stands. y: so far this one has come. z: 1 while it moves. w: 1 with a bounce, 0 calm
float foldAt(float r){
  float t = clamp((uRing.y - r)/${f(SLOPE)}, 0., 1.), e = t - 1., q = clamp((r - uRing.x)/.34, 0., 1.);
  return mix(t*t*(3. - 2.*t), 1. + e*e*(2.9*e + 1.9), uRing.w) * q*q*(3. - 2.*q);
}
void fold(inout vec3 p){ if (uRing.z > .5) p.y = ${Y} + (p.y - ${Y})*foldAt(length(p.xz - ${CENTRE})); }
bool gone(vec3 p){ float r = length(p.xz - ${CENTRE}); return uRing.z > .5 && (r > uRing.y || r < uRing.x); }
`;

// The many. A crowd: aSoul is phase, energy, arms, and how far it leans; aTone the shirt, and what is on the head (0 hair, 1 a hat, 2 a toque) plus how dark the skin is,
// 0 to .9. aPart says of a vertex what it is, shirt 1, trousers 2, skin 3, hair 4, hat 5, toque 6, a small light 7, a stick that glows 8, and how much of an arm in the air. Things that fly have no place of their own: their matrix is a list of numbers, where they set off and when, how fast, what colour, how large.
const MANY = /* glsl */ `
uniform vec4 uBeat; // how many beats so far, how hard the music plays 0..1, arms in the air 0..1, how many sway instead of jumping 0..1
#ifdef USE_INSTANCING
in vec4 aSoul; in vec4 aTone; in vec2 aPart;
void many(inout vec3 p, inout vec3 n, inout vec4 colour){
  if (aPart.x > 8.5) {
    vec3 from = instanceMatrix[0].xyz, go = instanceMatrix[1].xyz; vec4 how = instanceMatrix[3]; float t = uTime - instanceMatrix[0].w, life = instanceMatrix[1].w, k = t/max(life, 1e-3);
    if (t < 0. || k >= 1.) { p = vec3(from.x, -99., from.z); return; }
    float drag = how.z, s = drag > .01 ? (1. - exp(-t*drag))/drag : t, fall = drag > .01 ? (t - s)/drag : .5*t*t;
    vec3 at = from + go*s; at.y -= how.y*fall;
    float turn = how.w*t + from.x*91. + from.z*57., c = cos(turn), d = sin(turn); vec3 q = position; q.xy = mat2(c, d, -d, c)*q.xy; q.yz = mat2(c, d, -d, c)*q.yz;
    bool lies = at.y < ${Y} + .004; if (lies) { at.y = ${Y} + .004 + .002*fract(turn); q.y *= .15; }
    if (how.w > 6.) at.xz += vec2(sin(t*3.1 + turn*.1), cos(t*2.3 + turn*.13))*.03*min(1., t);
    p = at + q*how.x*smoothstep(0., .04, k)*smoothstep(1., .82, k);
    n = lies ? vec3(0., 1., 0.) : normalize(vec3(d, c + .4, .3)); colour = vec4(instanceMatrix[2].rgb, colour.a); return;
  }
  int what = int(aPart.x + .5); vec3 foot = (modelMatrix*vec4(instanceMatrix[3].xyz, 1.)).xyz;
  if (what > 0) {
    float head = floor(aTone.w), dark = fract(aTone.w); vec3 root = foot + instanceMatrix[1].xyz*.37;
    if (what == 1) colour.rgb = aTone.rgb;
    else if (what == 2) colour.rgb = mix(vec3(.012,.018,.045), aTone.gbr*.12, .3);
    else if (what == 3) colour.rgb = pow(vec3(.88,.60,.43), vec3(1. - dark))*pow(vec3(.075,.030,.015), vec3(dark));
    else if (what == 4) { colour.rgb = mix(vec3(.012,.008,.006), vec3(.36,.20,.08), step(.55, fract(aSoul.x*7.3))*fract(aSoul.x*3.1)*(1. - dark)); if (head > .5) p = root; }
    else if (what == 5) { colour.rgb = fract(aSoul.x*5.7) > .5 ? vec3(.88,.84,.76) : vec3(.16,.07,.03); if (head < .5 || head > 1.5) p = root; }
    else if (what == 6) { float wool = fract(aSoul.x*3.7); colour.rgb = wool < .4 ? vec3(.64,.02,.02) : wool < .6 ? vec3(.88,.84,.76) : wool < .8 ? vec3(.03,.07,.19) : vec3(.95,.43,.08); if (head < 1.5) p = root; }
    else if (what == 8) { colour.rgb = aTone.rgb*1.5 + .04; if (fract(aSoul.x*11.7) > .86) p = root; } // sticks that glow in the colour of the shirt
    else if (fract(aSoul.x*11.7) > .10 + .75*uBeat.w) p = root; // a small light in one hand, when it gets quiet
  }
  if (aSoul.y > .001) {
    vec3 root = foot; float size = length(instanceMatrix[1].xyz), h = (p.y - root.y)/max(size, 1e-4), lag = aSoul.x;
    float beat = uBeat.x + lag*.22, hop = pow(abs(sin(beat*3.14159)), .7)*uBeat.y*aSoul.y, sway = sin(beat*1.5708 + lag*2.)*(.25 + .75*uBeat.w);
    float up = clamp(aSoul.z*uBeat.z*1.6 - .1 + .25*sin(uTime*.31 + lag*40.), 0., 1.);
    if (aPart.y > .01) { float arm = aPart.y*up; p.xz = mix(root.xz + (p.xz - root.xz)*.5, p.xz, up); p.y = mix(root.y + .25*size, p.y, up); p.x += arm*.10*size*sin(beat*3.14159 + lag*6.); }
    p.y += size*.040*hop*step(lag, 1.2 - uBeat.w*.7); p.x += size*(.035*sway*h/.4 + .02*sin(uTime*.7 + lag*30.)*h); p.z += size*aSoul.w*h;
  }
}
#endif
`;
const STAGE = /* glsl */ `
uniform vec4 uSpotAt[${LAMPS}];  // xyz, 1/(reach*reach)
uniform vec4 uSpotTo[${LAMPS}];  // the way it looks, and the cosine of the rim of its cone
uniform vec4 uSpotCol[${LAMPS}]; // rgb, and how hard that rim is
uniform sampler2D uPlanS;        // r: how high things stand here, g: and round here, b: feet
uniform vec4 uBack;              // the colour of what the floor throws back
float gHeld = 1.;
/** How open a place is: 1 in the middle of an empty floor. */
float contact(vec3 p, vec3 n){
  vec2 d = p.xz - ${CENTRE}; vec2 k = vec2(d.x*${c} - d.y*${s}, d.x*${s} + d.y*${c});
  vec4 t = textureLod(uPlanS, (k + n.xz*.02)/${f(PLAN * 2)} + .5, 0.); float h = abs(p.y - ${Y}), up = .45 + .55*clamp(n.y, 0., 1.);
  float near = clamp((t.r*.6 - h)*7., 0., 1.), wide = clamp((t.g*.6 - h)*2.2, 0., 1.), feet = t.b*(1. - smoothstep(.0, .07, h));
  return 1. - clamp(near*.50*up + wide*.34 + feet*.62*up, 0., .84);
}
vec3 rafters(vec3 p, vec3 r, float rough){
  if (r.y < .04) return vec3(0.);
  float t = (${f(GROUND + DOME.mid + 0.2)} - p.y)/r.y; vec2 k = p.xz + r.xz*t - ${CENTRE}; float far = length(k), w = .035 + rough*(.10 + .30*t);
  if (far > 4.) return vec3(0.);
  float a = atan(k.x, k.y)*${f(18 / Math.PI)}, ring = abs(far - 1.25), e = abs(fract(a) - .5)*far*.35, two = abs(far - 2.35), g = abs(fract(a*2.) - .5)*far*.18;
  return uHouse.rgb*(smoothstep(w, 0., ring)*smoothstep(w*1.4 + .02, 0., max(0., .5*.35*far - e - .03)) + .6*smoothstep(w, 0., two)*smoothstep(w*1.2 + .02, 0., max(0., .5*.18*far - g - .02)));
}
void stageLight(vec3 p, vec3 n, vec3 v, Surf s, float held, inout vec3 dif, inout vec3 spec){
  float gloss = 1. - clamp(s.rough, .06, 1.), hard = exp2(1.5 + 8.5*gloss), all = held*.45 + .55; vec3 f0 = mix(vec3(.045), s.albedo, s.metal);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 col = uSpotCol[i].rgb; if (col.r + col.g + col.b < .002) continue;
    vec3 to = uSpotAt[i].xyz - p; float d2 = dot(to, to); to *= inversesqrt(max(d2, 1e-6));
    float cone = clamp((-dot(to, uSpotTo[i].xyz) - uSpotTo[i].w)*uSpotCol[i].w, 0., 1.); if (cone <= 0.) continue;
    float l = dot(n, to); col *= cone*cone*(3. - 2.*cone)*all/(1. + d2*uSpotAt[i].w);
    dif += col*clamp(l*.80 + .20, 0., 1.);
    spec += col*f0*((hard + 8.)*.04*pow(clamp(dot(n, normalize(to + v)), 0., 1.), hard)*clamp(l*4., 0., 1.) + s.metal*.45*clamp(l*.6 + .4, 0., 1.));
  }
  float most = max(dif.r, max(dif.g, dif.b)) - 1.; if (most > 0.) dif *= (1. + most/(1. + .9*most))/(1. + most); // where many lamps meet nothing burns out
}
`;

const warned = new Set();
const put = (src, find, by) => {
  if (!src.includes(find) && !warned.has(find)) {
    warned.add(find);
    console.warn(`[uses] core/material.js no longer says "${find.slice(0, 60)}"`);
  }
  return src.replace(find, () => by);
};

/** Teach a material made by makeMaterial() the ways of the floor. o: what own() gave. */
export function atHome(mat, o) {
  if (mat.userData.house) return mat;
  mat.userData.house = o;
  const make = mat.onBeforeCompile,
    key = `floor:${mat.customProgramCacheKey()}`;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh, r) => {
    make.call(mat, sh, r);
    Object.assign(sh.uniforms, o);
    sh.vertexShader = put(
      put(sh.vertexShader, 'void main() {', `${RIPPLE}\n${MANY}\nvoid main() {`),
      'wPos4 = vec4(wp, 1.);',
      `
        #ifdef USE_INSTANCING
          vec4 tone = vec4(1.);
          many(wp, wn, ${sh.vertexShader.includes('out vec4 vCol') ? 'vCol' : 'tone'});
        #endif
        fold(wp); wPos4 = vec4(wp, 1.);`,
    );
    let g = put(sh.fragmentShader, 'void main() {', `${RIPPLE}\n${STAGE}\nvoid main() {`);
    g = put(g, 'vec3 p = vWP, q = vQ;', 'vec3 p = vWP, q = vQ; if (gone(p)) discard;');
    g = put(
      g,
      'totalEmissiveRadiance += s.emissive;',
      /* glsl */ `totalEmissiveRadiance += s.emissive;
      if (uRing.z*uRing.w > .5) { float r = uRing.y - length(p.xz - ${CENTRE}); totalEmissiveRadiance += vec3(1.,.70,.36)*(2.6*exp(-r*r*2600.) + .55*exp(-r*11.))*step(uRing.y, ${f(WIDE)}); }`,
    );
    g = put(
      g,
      'reflectedLight.directDiffuse += material.diffuseContribution * houseLight(p, nB);',
      /* glsl */ `vec3 pL = p, nL = nB; float up = n.y; if (p.y < ${Y} - .004) { pL.y = ${f(2 * (GROUND + FLOOR.y))} - p.y; nL.y = -nL.y; up = -up; } // what stands on its head in the ice has the light of its twin
          float held = contact(pL, vec3(n.x, nL.y < 0. ? -abs(n.y) : abs(n.y), n.z)); vec3 lamp = (houseLight(pL, nL) + uBack.rgb*uHouse.rgb*uHouse.a*(.5 - .5*up)*exp2(-1.6*max(0., pL.y - ${Y})))*held, shine = vec3(0.), stage = vec3(0.);
          stageLight(pL, nL, v, s, held, stage, shine);
          if (s.rough < .5 && n.y > .8) shine += rafters(p, reflect(-v, normalize(mix(n, nB, .35))), s.rough)*uHouse.a*(.10 + .90*pow(1. - clamp(dot(n, v), 0., 1.), 4.))*(1. - s.rough*1.9)*held*2.4;
          reflectedLight.directDiffuse += material.diffuseContribution * (lamp + stage);
          reflectedLight.directSpecular += shine + s.albedo*s.metal*lamp*.55;`,
    );
    sh.fragmentShader = g;
  };
  return mat;
}

/** The numbers of one set. */
export function own(plan) {
  const many = () => ({ value: Array.from({ length: LAMPS }, () => new Vector4()) });
  return {
    uRing: { value: new Vector4(0, 9, 0, 0) },
    uBeat: { value: new Vector4() },
    uSpotAt: many(),
    uSpotTo: many(),
    uSpotCol: many(),
    uPlanS: { value: plan },
    uBack: { value: new Vector4() },
  };
}

/** The materials of one set, in place of ctx.mat. u: the shared uniforms, as this set sees them. */
export function materials(u, o) {
  const all = [],
    keep = (m) => {
      all.push(m);
      return atHome(m, o);
    };
  return {
    kit: keep(kitMaterial(u)),
    kitTwo: keep(kitMaterial(u, { side: DoubleSide })),
    make: (def) => keep(makeMaterial(u, def)),
    keep,
    dispose() {
      for (const m of all) {
        m.dispose();
        m.depthMaterial?.dispose();
      }
    },
  };
}

const tone = new Color();
/** The lamps of a set. add({ at, to, color, power, angle, soft, reach }): points of the building; without `to` it shines all round. Gives { set(o), off() }, and
 *  that costs nothing to call in every frame. More than six: the last ones stay dark. */
export class Lamps {
  constructor(o, world, dir, colour) {
    Object.assign(this, { o, world, dir, colour, n: 0, level: 1 });
  }
  add(first) {
    const i = this.n++,
      { o } = this,
      now = { at: [0, 1, 0], to: null, color: 'window', power: 1, angle: 0.4, soft: 0.5, reach: 2.4, on: 1 };
    if (i >= LAMPS) {
      console.warn('[uses] a set has six lamps');
      return { set() {}, off() {}, now };
    }
    const A = o.uSpotAt.value[i],
      T = o.uSpotTo.value[i],
      C = o.uSpotCol.value[i],
      set = (p) => {
        Object.assign(now, p);
        const { at, to, power, angle, soft, reach, on } = now;
        this.world(at, A);
        A.w = 1 / (reach * reach);
        if (to) {
          const x = to[0] - at[0],
            y = to[1] - at[1],
            z = to[2] - at[2],
            l = Math.hypot(x, y, z) || 1;
          this.dir(x / l, y / l, z / l, T);
          T.w = Math.cos(angle);
          C.w = 1 / Math.max(1e-3, Math.cos(angle * (1 - soft)) - T.w);
        } else {
          T.set(0, -1, 0, -3);
          C.w = 1;
        }
        tone.copy(this.colour(now.color)).multiplyScalar(power * on);
        C.x = tone.r;
        C.y = tone.g;
        C.z = tone.b;
      };
    set(first);
    return { set, off: () => set({ power: 0 }), now };
  }
}
