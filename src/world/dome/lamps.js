// The string of light on the ring beam: 188 bulbs, one for every vote. All of them in one call: each bulb is a square that turns to the camera and is shaded as
// a ball of glass with a coil of wire in it, round from the desk and at the nose.
//
//   setLamps(count, { mine, gold })    so many burn, from the doors to both sides at once. When all of them do, further votes make them brighter.
//                                gold: so many places on the ring are golden, counted from the back of the Dome: the last hour of the year (src/rites/changeover)
//   light({ number })            one more: it stutters, it catches, and a spark runs along the string to both sides
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Sphere, Vector3 } from 'three';
import { DOME, GROUND, RIM_LAMPS } from '../../core/layout.js';
import { LAYER } from '../../core/layers.js';
import { TAU, lampAngle, lampLocal } from './outline.js';
import { toWorld } from './shape.js';

const N = RIM_LAMPS;
export const BULB = 0.027;

const VERT = /* glsl */ `
in vec2 aCorner; in vec4 aLamp;   // the corner of the square; angle on the ring, a number of its own, and that is all that never changes
in vec3 aOn;                      // how bright it burns, since when, and whose it is: 0 anybody's, 1 the visitor's, 2 a friend's, 3 the new year's
uniform float uPixels, uDay; uniform vec4 uSpark; // angle where the spark began, how far it has run, how bright it is
out vec2 vCorner; flat out vec3 vRt, vUp, vTo; flat out vec4 vLit; flat out float vPx;
`;
const WORLD = /* glsl */ `
{
  vec3 c = wp, to = cameraPosition - c; float far = length(to), px = far*2./(projectionMatrix[1][1]*uPixels); to /= far;
  float own = ${BULB.toFixed(4)}*(aOn.z == 1. ? 1.22 : aOn.z == 3. ? 1.12 : 1.), age = uTime - aOn.y;
  // it stutters for a second before it stays: always slower than three times a second
  float wake = age > 1.6 ? 1. : age < 0. ? 0. : age < .22 ? .75*smoothstep(0., .06, age)*smoothstep(.22, .12, age) : age < .62 ? .06 : age < 1. ? .5*smoothstep(.62, .68, age)*smoothstep(1., .84, age) : 1. + .9*exp(-(age - 1.)*5.)*step(1., age);
  float da = abs(mod(aLamp.x - uSpark.x + ${(TAU * 1.5).toFixed(5)}, ${TAU.toFixed(5)}) - ${(TAU / 2).toFixed(5)}), run = uSpark.z*exp(-pow((da - uSpark.y)*9., 2.)) + uSpark.z*.30*smoothstep(uSpark.y, uSpark.y - .5, da)*step(da, uSpark.y);
  // no two breathe alike, and none of them much
  float live = 1. + .05*sin(uTime*(.7 + .6*aLamp.y) + aLamp.y*40.) + .03*sin(uTime*(1.9 + aLamp.y) + aLamp.y*17.) + (aOn.z == 1. ? .14*sin(uTime*1.1) : 0.);
  float lit = aOn.x*wake*live*(.42 + .58*uDay), size = max(own, px*(lit + run > .02 ? 1.2 : .7))*(1. + .30*min(run, 2.4));
  vec3 hue = aOn.z == 1. ? vec3(1., .47, .13) : aOn.z == 2. ? vec3(.50, .76, 1.) : aOn.z == 3. ? vec3(1., .74, .24) : mix(vec3(1., .54, .18), vec3(1., .64, .28), aLamp.y);
  vRt = normalize(cross(vec3(0., 1., 0.), to)); vUp = cross(to, vRt); vTo = to; vCorner = aCorner*1.08; vPx = px/size;
  wp = c + (vRt*vCorner.x + vUp*vCorner.y)*size; wn = to;
  // a bulb that is drawn larger than it is gives no more light than it has
  vLit = vec4(mix(hue, vec3(1., .90, .74), clamp(run, 0., 1.)*.75), (lit*(aOn.z > 0. ? 1.25 : 1.) + run*(aOn.x > 0. ? 1. : .5))*mix(1., .55, smoothstep(own, own*3., size)));
}
`;
const FRAG = /* glsl */ `
in vec2 vCorner; flat in vec3 vRt, vUp, vTo; flat in vec4 vLit; flat in float vPx;
`;
const SURFACE = /* glsl */ `
float r1 = length(vCorner); if (r1 > 1.) discard;
float nz = sqrt(max(1. - r1*r1, 0.)), on = clamp(vLit.a, 0., 1.); n = normalize(vRt*vCorner.x + vUp*vCorner.y + vTo*nz);
s.snowable = 0.; s.rough = .10; s.sss = .3;
// asleep: clear glass, dark in the middle, and the grey thread of the filament
float near = smoothstep(.16, .05, vPx), coil = near*smoothstep(.07, .03, abs(vCorner.y - .08*sin(vCorner.x*26.) + .05))*step(abs(vCorner.x), .42), posts = near*smoothstep(.035, .015, abs(abs(vCorner.x) - .42))*step(vCorner.y, .02)*step(-.62, vCorner.y);
vec3 asleep = mix(vec3(.62,.66,.70), vec3(.20,.22,.25), nz*.85); asleep = mix(asleep, vec3(.33,.30,.27), max(coil, posts)*.8);
s.albedo = mix(asleep, vLit.rgb*.22, on);
// near by one looks through the glass at the glowing coil, from afar the whole bulb is light
vec3 ball = vLit.rgb*(1.1 + 3.*nz*nz) + mix(vLit.rgb, vec3(1.,.86,.62), .35)*pow(nz, 6.)*1.6, wire = vLit.rgb*(.42 + .75*pow(nz, 3.)) + vec3(1.,.80,.50)*(coil*5.5 + posts*.5) + vLit.rgb*exp(-pow(length(vCorner*vec2(1., 1.9) + vec2(0., .09))*2.6, 2.))*1.9;
s.emissive = vLit.a*mix(ball, wire, near);
`;

export class Lamps {
  constructor(ctx) {
    this.ctx = ctx;
    const pos = new Float32Array(N * 12),
      nor = new Float32Array(N * 12),
      corner = new Float32Array(N * 8),
      lamp = new Float32Array(N * 16),
      index = new Uint16Array(N * 6);
    for (let i = 0; i < N; i++) {
      const at = toWorld(lampLocal(i)),
        s = Math.sin(i * 91.7 + 1.3) * 43758.5453,
        own = s - Math.floor(s);
      for (let j = 0; j < 4; j++) {
        const o = i * 4 + j;
        pos.set(at, o * 3);
        nor.set([0, 1, 0], o * 3);
        corner.set([j === 0 || j === 3 ? -1 : 1, j < 2 ? -1 : 1], o * 2);
        lamp.set([lampAngle(i), own, i, 0], o * 4);
      }
      index.set(
        [0, 1, 2, 0, 2, 3].map((q) => q + i * 4),
        i * 6,
      );
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    g.setAttribute('aCorner', new BufferAttribute(corner, 2));
    g.setAttribute('aLamp', new BufferAttribute(lamp, 4));
    this.on = new BufferAttribute(new Float32Array(N * 12), 3);
    this.on.setUsage(DynamicDrawUsage);
    g.setAttribute('aOn', this.on);
    g.setIndex(new BufferAttribute(index, 1));
    g.boundingSphere = new Sphere(new Vector3(DOME.x, GROUND + DOME.mid + 0.2, DOME.z), DOME.r + 1.2);
    this.U = { uPixels: { value: 900 }, uDay: ctx.u.uLamp, uSpark: { value: { x: 0, y: 0, z: 0, w: 0 } } };
    this.material = ctx.mat.make({
      name: 'rim-lamps',
      vertexPars: VERT,
      vertexWorld: WORLD,
      fragPars: FRAG,
      surface: SURFACE,
      uniforms: this.U,
      depth: false,
    });
    const m = (this.mesh = new Mesh(g, this.material));
    m.name = 'dome:lamps';
    m.matrixAutoUpdate = false;
    m.layers.enable(LAYER.REFLECT);
    // the river draws them into a smaller picture than the eye does, and they must not fall through its grid
    m.onBeforeRender = (r) => {
      const t = r.getRenderTarget();
      this.U.uPixels.value = t ? t.height : r.domElement.height;
    };
    ctx.scene.add(m);
    this.count = 0;
    this.gold = 0;
    this.mine = null;
    this.guest = null;
    this.late = new Map(); // lamps that are just coming on: when they began
    this.spark = null;
  }
  /** Which lamp of the string belongs to ballot n (they are counted from 1). */
  static of(number) {
    return (((Math.round(number) - 1) % N) + N) % N;
  }
  at(number, out = [0, 0, 0]) {
    const p = toWorld(lampLocal(Lamps.of(number)));
    out[0] = p[0];
    out[1] = p[1];
    out[2] = p[2];
    return out;
  }
  #write() {
    const a = this.on.array,
      own = this.mine == null ? -1 : Lamps.of(this.mine),
      // the place next to it on the outer side: they are counted to both sides by turns
      beside = this.guest && own >= 0 ? (own + 2 < N ? own + 2 : own - 2) : -1;
    for (let i = 0; i < N; i++) {
      const rounds = this.count > i ? 1 + Math.floor((this.count - 1 - i) / N) : 0,
        gold = i >= N - this.gold,
        who = i === own ? 1 : i === beside ? 2 : gold ? 3 : 0,
        level = gold ? 1.35 : who ? Math.max(1, rounds) : rounds ? Math.min(2, 1 + 0.28 * (rounds - 1)) : 0;
      for (let j = 0; j < 4; j++) {
        const o = (i * 4 + j) * 3;
        a[o] = level;
        a[o + 1] = this.late.get(i) ?? -99;
        a[o + 2] = who;
      }
    }
    this.on.needsUpdate = true;
  }
  set(count, { mine = null, gold = 0 } = {}) {
    this.count = Math.max(0, Math.floor(count) || 0);
    this.gold = gold;
    if (mine != null) this.mine = mine;
    this.#write();
  }
  friend(name) {
    this.guest = name || null;
    if (this.guest && this.mine != null) {
      const own = Lamps.of(this.mine);
      this.late.set(own + 2 < N ? own + 2 : own - 2, this.ctx.u.uTime.value + 0.3);
    }
    this.#write();
  }
  /** Lamp `number` comes on. Resolves when it burns. */
  light(number) {
    const i = Lamps.of(number),
      { audio, u } = this.ctx,
      at = this.at(number),
      now = u.uTime.value;
    this.late.set(i, now + 0.15);
    this.count = Math.max(this.count, Math.round(number));
    this.#write();
    audio.play('spark', { at, gain: 0.7, delay: 0.15 });
    audio.play('chime', { at, gain: 0.6, delay: 1.15 });
    if (this.spark) this.spark.done(true);
    return new Promise((done) => (this.spark = { t: 0, a: lampAngle(i), done, said: false }));
  }
  /** Only the spark: once round the ring, from this angle on. */
  run(a = 0) {
    this.spark?.done(true);
    this.spark = { t: 1.15, a, done() {}, said: true };
  }
  update(dt, t) {
    const q = this.spark,
      v = this.U.uSpark.value;
    if (q) {
      q.t += dt;
      const run = Math.max(0, q.t - 1.15);
      v.x = q.a;
      v.y = run * (this.ctx.calm ? 1.1 : 1.9); // it has gone round after two seconds
      v.z = run > 0 ? (this.ctx.calm ? 1.5 : 3.2) * Math.min(1, run * 8) * Math.max(0, 1 - (v.y / 3.3) ** 2) : 0;
      if (!q.said && q.t > 1.25) {
        q.said = true;
        q.done(true);
      }
      if (v.y > 3.4) {
        v.z = 0;
        this.spark = null;
      }
    }
    for (const [i, since] of this.late) if (t - since > 4) this.late.delete(i);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
