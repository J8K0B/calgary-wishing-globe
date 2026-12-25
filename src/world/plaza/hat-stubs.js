// The ballots: some lie in the hat, some go round in it before the draw, and at New Year all of them rise and wind up over the Dome like a snowfall in
// reverse. One turns to gold, hangs in the air for a breath, and climbs away over the mountains. A thousand pieces of paper in one call; the graphics card
// knows where each of them is.
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  Sphere,
  Vector3,
  Vector4,
} from 'three';
import { LAYER } from '../../core/layers.js';
import { DOME, GROUND } from '../../core/layout.js';
import { col, css } from '../../core/palette.js';
import { HAND, READ, SHOW, fitText } from '../../core/ink.js';
import { clamp, rng, smoothstep } from '../../core/random.js';
import { HAT, PAPERS } from './hat-shape.js';

const ALL = 1400, //   in the air at the draw
  LYING = 130; //      in the hat
const v3 = (c) => `vec3(${[c.r, c.g, c.b].map((x) => x.toFixed(3)).join(',')})`;

const VERT = /* glsl */ `
in vec4 aSeed; in float aOrder;       // four numbers of its own, and when its turn comes, 0..1. Below zero: the two that are written on
uniform mat4 uHat; uniform vec4 uStir; // how wildly they go round, how far they have gone, who may be seen at rest, how fast they tumble
uniform vec4 uToss;                   // seconds since they rose (negative: they have not), over how long they leave, how long each one flies, how far round
uniform vec4 uOne[4];                 // the written ones, [0] a stub that falls: where, size | how it is turned; [2] the golden one: the same
uniform vec4 uTrail;                  // seconds since the golden one rose, how bright its trail is, how golden it is, and since when
uniform vec3 uPath[8]; uniform vec4 uPace;
out vec2 vC; flat out vec4 vLook; flat out float vWho;
const vec3 PAPERS[10] = vec3[10](${PAPERS.map((p) => v3(col(p))).join(',')});
vec3 turned(vec3 p, vec3 ax, float a){ float c = cos(a), s = sin(a); return p*c + cross(ax, p)*s + ax*dot(ax, p)*(1. - c); }
vec3 curve(vec3 a, vec3 b, vec3 c, vec3 d, float t){ float s = 1. - t; return a*s*s*s + 3.*b*s*s*t + 3.*c*s*t*t + d*t*t*t; }
vec3 goldAt(float t){
  if (t < uPace.x) { float e = clamp(t/uPace.x, 0., 1.); return curve(uPath[0], uPath[1], uPath[2], uPath[3], 1. - pow(1. - e, 2.2)); }
  t -= uPace.x; if (t < uPace.y) return uPath[3] + vec3(0., .05*sin(t*2.2)*smoothstep(0., .4, t)*smoothstep(uPace.y, uPace.y - .4, t), 0.);
  float e = clamp((t - uPace.y)/uPace.z, 0., 1.); return curve(uPath[4], uPath[5], uPath[6], uPath[7], e*e*(1.6 - .6*e));
}
`;
const WORLD = /* glsl */ `
{
  vec4 s = aSeed; float i = aOrder; vec2 half2 = vec2(.043, .021); vC = position.xy; vWho = 0.;
  vec3 at, ax = normalize(vec3(s.x - .5, .15, s.y - .5)); float size = 1., turn = .55*(s.w - .5), spin = 6.2832*s.w, bend = .25*(s.z - .4), lit = 0.;
  vec3 paper = PAPERS[int(s.w*9.99)];
  if (i >= 0.) {
    float rest = step(i, uStir.z), a = 6.2832*s.x + uStir.y*(1.2 + 1.1*s.w), r = .185*sqrt(s.y);
    vec3 lies = vec3(sin(a)*r*${(HAT.rx / 0.25).toFixed(3)}, ${(HAT.heap + 0.012).toFixed(4)} + .045*(1. - s.y) + .016*s.z, cos(a)*r*${(HAT.rz / 0.25).toFixed(3)});
    // they go round and climb the wall of the hat, and fall back in the middle
    float up = fract(s.z + uStir.y*(.05 + .05*s.w)), w = uStir.x*smoothstep(0., .35, uStir.x*1.35 - s.z*.35), q = .07 + .19*sqrt(up);
    vec3 whirl = vec3(sin(a)*q, ${HAT.heap.toFixed(3)} + .42*up*(.6 + .4*uStir.x), cos(a)*q);
    vec3 L = mix(lies, whirl, w); turn += w*(uTime*(2.2 + 2.6*s.y)*uStir.w + s.x*20.); size = rest;
    at = (uHat*vec4(L, 1.)).xyz;
    float age = uToss.x - i*uToss.y;
    if (uToss.x >= 0. && age > 0.) {
      float T = uToss.z*(.82 + .36*s.w), e = clamp(age/T, 0., 1.), rise = 1.25*(1. - exp(-e*11.)) + 7.6*pow(e, 1.3) + (s.z - .5)*(.5*smoothstep(.02, .16, e) + 1.2*e);
      vec3 mouth = (uHat*vec4(0., ${(HAT.high + 0.03).toFixed(3)}, 0., 1.)).xyz; vec2 C = vec2(${DOME.x.toFixed(2)}, ${DOME.z.toFixed(2)}), d0 = mouth.xz - C;
      float wide = smoothstep(.02, .16, e), th = atan(d0.x, d0.y) + (s.x - .5)*(.30*wide + 1.7*e) + uToss.w*6.2832*(e*e*(3. - 2.*e)), rho = mix(length(d0) + 1.1*(s.y - .5)*wide, 2.5 + 1.3*s.y, smoothstep(.06, .62, e)) + 2.9*(s.y - .15)*smoothstep(.6, 1., e);
      vec3 round1 = vec3(C.x + sin(th)*rho, mouth.y + rise, C.y + cos(th)*rho);
      float b = s.x*6.2832 + age*4.2; vec3 fountain = mouth + vec3(sin(b)*(.10 + 1.1*e), rise, cos(b)*(.10 + 1.1*e));
      at = mix(fountain, round1, smoothstep(.02, .24, e)) + .17*vec3(sin(uTime*1.1 + s.x*41.), .6*sin(uTime*1.4 + s.y*37.), cos(uTime*.9 + s.z*31.))*smoothstep(.05, .4, e);
      size = (1. + .75*smoothstep(.03, .2, e))*smoothstep(0., .03, e)*smoothstep(1., .80, e); turn = uTime*(1.6 + 2.6*s.y)*uStir.w + s.x*30.; spin += uTime*(.5 + s.z)*uStir.w; lit = .30*smoothstep(0., .1, e);
      paper = mix(paper, vec3(.93,.95,1.), smoothstep(.55, .9, e)*.8); // the higher they are, the more they are snow
    }
    // the last of them are the dust that the golden one leaves behind
    float late = i*8. - 7.;
    if (uTrail.y > 0. && late > 0.) {
      float back = late*1.9, t = uTrail.x - back; size = 0.;
      if (t > uTrail.w) { at = goldAt(t) + (vec3(s.x, s.y, s.z) - .5)*(.10 + .34*back) - vec3(0., .10*back*back, 0.); size = (.13 + .24*s.w)*smoothstep(1.9, .4, back)*smoothstep(0., .08, back)*uTrail.y; paper = vec3(1., .66, .20); lit = 5.*(.55 + .45*sin(uTime*(3. + 5.*s.x) + s.y*40.)); turn = uTime*3. + s.x*20.; vWho = 3.; }
    }
  } else {
    // the written ones
    int o = i < -1.5 ? 2 : 0; at = uOne[o].xyz; size = uOne[o].w; ax = normalize(vec3(1., .22, .12)); turn = uOne[o + 1].x; spin = uOne[o + 1].y; bend = uOne[o + 1].z; lit = uOne[o + 1].w; half2 = vec2(.5, .5*${(112 / 256).toFixed(4)});
    vWho = o == 2 ? 2. + .9*uTrail.z : 1.; paper = mix(vec3(.93,.86,.72), vec3(1., .62, .16), o == 2 ? uTrail.z : 0.);
  }
  vec3 P = vec3(position.xy*2.*half2, 0.); P.z = bend*(position.x*position.x*4. - .4)*half2.x; vec3 N = normalize(vec3(-bend*position.x*4., 0., 1.));
  // lying flat, then turned about itself, then tumbled
  if (i >= 0.) { P = P.xzy; N = N.xzy; P = turned(P, vec3(0.,1.,0.), spin); N = turned(N, vec3(0.,1.,0.), spin); P = turned(P, ax, turn); N = turned(N, ax, turn); }
  else { P = turned(P, vec3(1.,0.,0.), turn); N = turned(N, vec3(1.,0.,0.), turn); P = turned(P, vec3(0.,1.,0.), spin); N = turned(N, vec3(0.,1.,0.), spin); }
  if (i >= 0. && uToss.x < 0. && uTrail.y <= 0.) { P = mat3(uHat)*P; N = mat3(uHat)*N; }
  wp = size > 0. ? at + P*size : vec3(0., -50., 0.); wn = normalize(N);
  vLook = vec4(paper, lit);
}
`;
const FRAG = /* glsl */ `
in vec2 vC; flat in vec4 vLook; flat in float vWho; uniform vec4 uSays[2];
`;
const SURFACE = /* glsl */ `
vec2 c = vC + .5; bool dust = vWho == 3.; float gold = dust ? 0. : clamp((vWho - 2.)/.9, 0., 1.);
if (dust) { if (length(vC) > .5) discard; }
else { // it was torn off here: half a hole after half a hole
  float hole = length(vec2(c.x*(vWho > .5 ? 1. : .9), (fract(c.y*7.) - .5)*(vWho > .5 ? .0625 : .064))); if (hole < .018) discard;
}
s.albedo = vLook.rgb; s.rough = .85; s.sss = .9; s.snowable = 0.;
if (vWho > .5 && !dust) {
  vec4 at = uSays[vWho >= 2. ? 1 : 0]; vec4 ink = texture(uInk, vec2(mix(at.x, at.z, gl_FrontFacing ? c.x : 1. - c.x), mix(at.y, at.w, c.y)));
  s.albedo = s.albedo*(1. - ink.a) + ink.rgb; s.metal = .7*gold*(1. - ink.a); s.rough = mix(.85, .32, gold); s.emissive += s.albedo*vLook.a*(1. - .9*ink.a);
} else if (!dust) {
  // a stripe, and three lines nobody can read
  float px = gPx/.086, near = smoothstep(.10, .02, px); float stripe = smoothstep(.012, .0, abs(c.x - .16) - .035), rows = step(.24, c.x)*step(c.x, .90 - .22*step(.6, c.y))*smoothstep(.16, .10, abs(fract(c.y*3.4) - .5));
  s.albedo *= 1. - near*(.45*stripe + .38*rows);
}
if (vWho < .5 || dust) s.emissive += vLook.rgb*vLook.a*.8;
`;

const bezier = (a, b, c, d, t, out) => {
  const s = 1 - t;
  return out
    .set(0, 0, 0)
    .addScaledVector(a, s * s * s)
    .addScaledVector(b, 3 * s * s * t)
    .addScaledVector(c, 3 * s * t * t)
    .addScaledVector(d, t * t * t);
};

export class Stubs {
  constructor(ctx) {
    this.ctx = ctx;
    const plane = new BufferGeometry(),
      pos = [],
      idx = [];
    for (let i = 0; i <= 4; i++) for (const y of [-0.5, 0.5]) pos.push(i / 4 - 0.5, y, 0);
    for (let i = 0; i < 4; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    const g = new InstancedBufferGeometry(),
      seed = new Float32Array((ALL + 2) * 4),
      order = new Float32Array(ALL + 2),
      r = rng('hat:stubs');
    plane.dispose();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute(
      'normal',
      new BufferAttribute(
        new Float32Array(pos.length).fill(0).map((_, i) => +(i % 3 === 2)),
        3,
      ),
    );
    g.setIndex(idx);
    for (let i = 0; i < ALL + 2; i++) {
      seed.set([r(), r(), r(), r()], i * 4);
      order[i] = i < 2 ? -1 - i : (i - 2) / ALL;
    }
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.setAttribute('aOrder', new InstancedBufferAttribute(order, 1));
    g.boundingSphere = new Sphere(new Vector3(0, 1, 0), 12);
    const vec = () => new Vector3();
    this.U = {
      uHat: { value: new Matrix4() },
      uStir: { value: new Vector4(0, 0, LYING / ALL, 0) },
      uToss: { value: new Vector4(-1, 3.6, 8, 1.15) },
      uOne: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
      uTrail: { value: new Vector4() },
      uPath: { value: Array.from({ length: 8 }, vec) },
      uPace: { value: new Vector4(3, 2.4, 4.5, 0) },
      uSays: { value: [new Vector4(), new Vector4()] },
    };
    this.material = ctx.mat.make({
      name: 'ballots',
      params: { side: DoubleSide },
      vertexPars: VERT,
      vertexWorld: WORLD,
      fragPars: FRAG,
      surface: SURFACE,
      uniforms: this.U,
      depth: false,
    });
    const m = (this.mesh = new Mesh(g, this.material));
    m.name = 'hat:ballots';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.visible = false;
    ctx.scene.add(m);
    this.say = { stub: '', gold: '' };
    this.regions = ['stub', 'gold'].map((which, i) => {
      const q = ctx.ink.region(`hat:${which}`, 256, 112, (c, { w, h }) => this.#print(c, w, h, which));
      this.U.uSays.value[i].set(q.u0, q.v0, q.u1, q.v1);
      return q;
    });
    this.stirs = 0; //   how wildly it should go round
    this.fall = null;
    this.draw = null;
    this.gold = { at: [0, 0, 0], visible: false, warm: 0 };
    this.p = vec();
    this.q = vec();
    this.hold = null;
  }
  #print(c, w, h, which) {
    const dark = css(which === 'gold' ? 'oxblood' : 'signal'),
      name = this.say[which];
    c.strokeStyle = c.fillStyle = dark;
    c.lineWidth = 3;
    c.strokeRect(22, 9, w - 34, h - 18);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.save();
    c.translate(41, h / 2);
    c.rotate(-Math.PI / 2);
    fitText(c, 'ADMIT ONE', h * 0.72, 17, READ, 700);
    c.fillText('ADMIT ONE', 0, 1);
    c.restore();
    c.fillRect(56, 12, 2.5, h - 24);
    fitText(c, 'SADDLEDOME', w * 0.6, 23, SHOW);
    c.fillText('SADDLEDOME', w * 0.6, 30);
    c.fillStyle = css('ink');
    if (name) {
      fitText(c, name, w * 0.62, 42, HAND, 700);
      c.fillText(name, w * 0.6, 67);
    } else for (let i = 0; i < 3; i++) c.fillRect(w * 0.36, 52 + i * 14, w * (0.48 - 0.1 * (i === 2)), 3);
  }
  write(which, name) {
    this.say[which] = name ?? '';
    this.ctx.ink.paint(`hat:${which}`);
    if (name) this.ctx.ink.loadGlyphs(name, ['Caveat']).then((late) => late && this.ctx.ink.paint(`hat:${which}`));
  }
  /** A stub falls from a place in the world into the hat. mouth: where it has to go. */
  drop(from, mouth, name, seconds) {
    this.fall?.done();
    this.write('stub', name);
    return new Promise((done) => (this.fall = { t: 0, long: seconds, from: new Vector3(...from), mouth, done }));
  }
  /** All of them rise. o: see hat.piece.js. */
  toss(mouth, o) {
    this.draw?.done();
    const P = this.U.uPath.value,
      [G, A] = [new Vector3(...o.hang), new Vector3(...o.away)],
      M = mouth.clone();
    P[0].copy(M);
    P[1].copy(M).add(this.p.set(-0.9, 3.4, 0.4));
    P[2].copy(G).add(this.p.set(-2.6, 0.9, 1.4));
    P[3].copy(G);
    P[4].copy(G);
    P[5].copy(G).add(this.p.set(1.1, 1.5, 0.9));
    P[6].copy(A).add(this.p.set(1.4, 0.2, 3.6));
    P[7].copy(A);
    this.write('gold', o.name);
    this.mesh.layers.enable(LAYER.REFLECT);
    this.U.uStir.value.z = LYING / ALL;
    this.U.uToss.value.set(0, o.stream, o.fly, o.turns);
    this.U.uPace.value.set(o.rise, o.hold, o.leave, 0);
    return new Promise((done) => (this.draw = { t: 0, o, done, said: 0 }));
  }
  /** Where the golden one is t seconds after it rose. The twin of goldAt in the shader. */
  goldAt(t, out) {
    const P = this.U.uPath.value,
      { x: rise, y: hold, z: leave } = this.U.uPace.value;
    if (t < rise) return bezier(P[0], P[1], P[2], P[3], 1 - (1 - clamp(t / rise)) ** 2.2, out);
    t -= rise;
    if (t < hold) {
      out.copy(P[3]);
      out.y += 0.05 * Math.sin(t * 2.2) * smoothstep(0, 0.4, t) * smoothstep(hold, hold - 0.4, t);
      return out;
    }
    const e = clamp((t - hold) / leave);
    return bezier(P[4], P[5], P[6], P[7], e * e * (1.6 - 0.6 * e), out);
  }
  update(dt, t, hat, near) {
    const { U, fall, draw, ctx } = this,
      stir = U.uStir.value,
      slow = ctx.calm ? 0.45 : 1;
    stir.w = slow;
    U.uHat.value.copy(hat);
    stir.x += (this.stirs - stir.x) * Math.min(1, dt * (this.stirs > stir.x ? 1.6 : 1.1));
    if (stir.x < 0.002 && !this.stirs) stir.x = 0;
    stir.y += dt * stir.x * 3.1 * slow;
    if (!draw && stir.z < LYING / ALL) stir.z = Math.min(LYING / ALL, stir.z + (dt * LYING) / ALL / 25);
    const one = U.uOne.value;
    one[0].w = 0;
    if (fall) {
      fall.t += dt;
      const k = clamp(fall.t / fall.long),
        { p, q } = this,
        mouth = fall.mouth(q),
        high = Math.max(fall.from.y, mouth.y + 0.55);
      // first across, then down, from side to side as paper does
      const across = smoothstep(0, 0.62, k),
        down = k < 0.5 ? 0 : ((k - 0.5) / 0.5) ** 1.35,
        sway = Math.sin(k * 15) * 0.16 * smoothstep(0.1, 0.45, k) * smoothstep(1, 0.72, k);
      p.set(
        fall.from.x + (mouth.x - fall.from.x) * across + sway,
        fall.from.y + (high + 0.12 - fall.from.y) * Math.sin(Math.min(1, k / 0.5) * Math.PI * 0.5) + (mouth.y - 0.2 - high - 0.12) * down,
        fall.from.z + (mouth.z - fall.from.z) * across + sway * 0.3,
      );
      one[0].set(p.x, p.y, p.z, 0.29 - 0.13 * smoothstep(0.35, 1, k));
      one[1].set(-0.5 + Math.sin(k * 15 + 1.4) * 0.75 * smoothstep(0.05, 0.4, k), sway * 3.2, 0.3 * Math.sin(k * 15 + 0.6), 0.12);
      if (k >= 1) {
        this.fall = null;
        fall.done();
      }
    }
    one[2].w = 0;
    U.uTrail.value.y = 0;
    this.gold.visible = false;
    if (draw) {
      draw.t += dt;
      const { o } = draw,
        g = draw.t - o.gold,
        end = o.rise + o.hold + o.leave;
      U.uToss.value.x = draw.t;
      if (g > 0 && g < end) {
        const turned = smoothstep(o.turn - 0.25, o.turn + 0.35, g),
          p = this.goldAt(g, this.p),
          still = smoothstep(o.rise * 0.6, o.rise, g) * smoothstep(o.rise + o.hold + 0.8, o.rise + o.hold, g),
          grown =
            o.size * (0.35 + 0.65 * smoothstep(o.rise * 0.35, o.rise, g)) * smoothstep(0, 0.4, g) * smoothstep(end, end - o.leave * 0.3, g);
        one[2].set(p.x, p.y, p.z, grown);
        // it turns like a coin while it hangs there, and shows its face
        const off = Math.max(0, g - o.rise - o.hold);
        one[3].set(
          -0.1 + (1 - still) * Math.sin(g * 2.6) * 1.1,
          0.35 * Math.sin(g * 1.2) + (1 - smoothstep(0, o.rise, g)) * 7 + off * off * 0.8,
          0.22,
          0.05 + (0.6 - 0.1 * still) * turned,
        );
        U.uTrail.value.set(g, 1, turned, o.turn);
        this.gold.visible = turned > 0;
        this.gold.warm = turned;
        this.gold.at[0] = p.x;
        this.gold.at[1] = p.y;
        this.gold.at[2] = p.z;
      } else if (g >= end && g < end + 2) U.uTrail.value.set(g, smoothstep(end + 2, end, g), 1, o.turn);
      const phase = g < o.turn ? 1 : g < o.rise ? 2 : g < o.rise + o.hold ? 3 : g < end ? 4 : 5;
      if (phase !== draw.said) {
        draw.said = phase;
        o.on?.([, 'rise', 'gold', 'hang', 'leave', 'gone'][phase]);
        if (phase === 5) draw.done(true);
      }
      if (draw.t > Math.max(o.stream + o.fly * 1.2, o.gold + end + 2)) {
        this.draw = null;
        this.mesh.layers.disable(LAYER.REFLECT);
        U.uToss.value.x = -1;
        stir.z = 0; // the hat is empty now, and fills again one by one
      }
    }
    const busy = !!(this.draw || this.fall || stir.x > 0);
    this.mesh.visible = busy || near;
    this.mesh.geometry.instanceCount = this.draw ? ALL + 2 : LYING + 2;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
/** Where the mountains are, for whoever wants the golden one to go another way. */
export const OVER = [-2.9, GROUND + 8.4, -7.7];
