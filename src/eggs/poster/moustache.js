import { BufferAttribute, BufferGeometry, Matrix4, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { R } from '../../core/layout.js';
import { clamp, lerp, rng } from '../../core/random.js';
import { GLSL_SHADE, look } from '../../world/globe/base/shade.js';

// The most famous moustache in hockey, as soon as somebody has drawn it into the fog. It sprouts where the lines are, all over the place. Then a comb comes,
// goes twice through either half, the tips turn up, and a goal horn sounds from far away. It sits on the glass, not under it, and it is ginger.
//
// One mesh: sixty locks to a side, the body under them, and the comb. All of its moves happen in the vertex shader.
// Its own space: x to the right, the tips at -1 and 1, y up, z away from the glass.

// ---- its shape, for one half: everything between two cubic curves that part under the nose (s = 0) and meet again at the tip (s = 1)
const OVER = [
    [-0.012, 0.2],
    [0.27, 0.45],
    [0.74, 0.2],
    [1, -0.38],
  ],
  UNDER = [
    [-0.004, 0.03],
    [0.07, -0.29],
    [0.55, -0.33],
    [0.95, -0.47],
  ];
const cubic = (c, s, i) => {
  const q = 1 - s;
  return q * q * q * c[0][i] + 3 * q * q * s * c[1][i] + 3 * q * s * s * c[2][i] + s * s * s * c[3][i];
};
/** A point of it. v: 1 along the upper curve, -1 along the lower one. Hair runs along s, with v nearly the same from the root to the end. */
function at(s, v, z = 1) {
  const k = (v + 1) / 2,
    e = clamp(s),
    x = lerp(cubic(UNDER, e, 0), cubic(OVER, e, 0), k),
    y = lerp(cubic(UNDER, e, 1), cubic(OVER, e, 1), k),
    over = Math.max(0, s - 1);
  return [x + over * 0.4, y - over * 0.8, z * (0.045 + 0.27 * thick(e) * Math.sqrt(Math.max(0, 1 - v * v * 0.92)))];
}
/** How much it stands out from the glass there, 0..1. */
function thick(s) {
  return Math.sin(Math.PI * clamp(0.16 + 0.8 * s)) ** 0.75;
}
/** The way the comb takes: along the middle. */
function spine(s) {
  const [x, y] = at(s, 0.1),
    [a, b] = at(Math.min(1, s + 0.02), 0.1),
    [c, d] = at(Math.max(0, s - 0.02), 0.1),
    l = Math.hypot(a - c, b - d) || 1;
  return { x, y, dx: (a - c) / l, dy: (b - d) / l };
}

const PER_HALF = 62,
  STEPS = 7,
  ROWS = [-1.75, -0.62, 0.62, 1.75]; // round a lock, in radians from the top. Its back lies on the others and is left out

function build() {
  const r = rng('moustache'),
    pos = [],
    nor = [],
    off = [],
    tan = [],
    hair = [],
    idx = [];
  const put = (p, n, o, t, ao, h) => (pos.push(...p), nor.push(...n), off.push(...o), tan.push(...t, ao), hair.push(...h));
  const quad = (a, b, c, d, flip) => (flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c));

  for (const side of [-1, 1]) {
    // the body: whoever looks between two locks looks into the dark of the third
    const first = pos.length / 3,
      NS = 9,
      NV = 6;
    for (let i = 0; i <= NS; i++)
      for (let j = 0; j <= NV; j++) {
        const s = (i / NS) * 0.78,
          v = ((j / NV) * 2 - 1) * (0.86 - 0.3 * (i / NS)),
          p = at(s, v, 0.6),
          root = at(0, v * 0.6, 0);
        put([side * root[0], root[1], 0], [side * 0.2, 0.7 * v, 1], [side * (p[0] - root[0]), p[1] - root[1], p[2]], [side * 0.8, -0.6, 0], 0.3, [0, 0, side * 0.5, s]); // prettier-ignore
        if (i < NS && j < NV) {
          const a = first + i * (NV + 1) + j;
          quad(a, a + NV + 1, a + 1, a + NV + 2, side < 0);
        }
      }
    // the locks, the undermost first. The lower one lies, the farther out it springs
    for (let i = 0; i < PER_HALF; i++) {
      const layer = i / (PER_HALF - 1),
        seed = 0.04 + 0.95 * r(),
        v0 = clamp((((i * 0.618034 + 0.31) % 1) * 2 - 1) * 0.98 + r.range(-0.05, 0.05), -1, 1),
        s0 = Math.max(0, lerp(0.56, -0.04, layer ** 0.85) + r.range(-0.07, 0.07)),
        s1 = Math.min(1.06, s0 + r.range(0.4, 0.56)),
        fat = r.range(0.034, 0.05),
        drift = r.range(-0.26, 0.14) - 0.12 * v0,
        bow = r.range(-0.1, 0.1),
        hang = r.range(0, 0.075),
        base = pos.length / 3,
        line = Array.from({ length: STEPS + 1 }, (_, k) => {
          const t = k / STEPS,
            p = at(lerp(s0, s1, t), clamp(v0 + drift * t + bow * Math.sin(Math.PI * t), -1.04, 1.04), 0.6 + 0.4 * layer);
          p[1] -= hang * t * t * t;
          p[2] += 0.022 * Math.sin(Math.PI * t);
          return p;
        });
      line.forEach((m, k) => {
        const t = k / STEPS,
          a = line[Math.max(0, k - 1)],
          b = line[Math.min(STEPS, k + 1)],
          T = new Vector3(side * (b[0] - a[0]), b[1] - a[1], b[2] - a[2]).normalize(),
          across = new Vector3(0, 0, 1).cross(T).normalize(),
          up = T.clone().cross(across).normalize(),
          rad = fat * Math.sin(Math.PI * (0.24 + 0.76 * t ** 0.9)) ** 0.7 * (k === STEPS ? 0 : 1);
        ROWS.forEach((q, j) => {
          const sn = Math.sin(q),
            cs = Math.cos(q),
            o = across
              .clone()
              .multiplyScalar(sn)
              .addScaledVector(up, cs * 0.85),
            n = o.clone().multiplyScalar(0.8).add(new Vector3(side * (0.5 * lerp(s0, s1, t) - 0.15), 0.55 * v0, 0.42)).normalize(); // prettier-ignore
          put([side * m[0], m[1], m[2]], n.toArray(), o.multiplyScalar(rad).toArray(), T.toArray(), lerp(0.36, 1, (0.3 + 0.7 * layer) * (0.45 + 0.55 * Math.max(0, cs))), [t, sn, side * seed, lerp(s0, s1, t)]); // prettier-ignore
          if (k < STEPS && j < ROWS.length - 1) {
            const c = base + k * ROWS.length + j;
            quad(c, c + ROWS.length, c + 1, c + ROWS.length + 1, false);
          }
        });
      });
    }
  }
  // the comb, a barber's: x along its spine, y the way its teeth point, z its thickness
  const box = (x0, x1, y0, y1, z, narrow = 1) => {
    const m = (x0 + x1) / 2,
      X = (x, y) => m + (x - m) * (y > y0 ? narrow : 1);
    for (const [n, q] of [
      [[0, 0, 1], [[x0, y0, z], [x1, y0, z], [x0, y1, z * 0.5], [x1, y1, z * 0.5]]],
      [[0, 0, -1], [[x1, y0, -z], [x0, y0, -z], [x1, y1, -z * 0.5], [x0, y1, -z * 0.5]]],
      [[-1, 0, 0], [[x0, y0, -z], [x0, y0, z], [x0, y1, -z * 0.5], [x0, y1, z * 0.5]]],
      [[1, 0, 0], [[x1, y0, z], [x1, y0, -z], [x1, y1, z * 0.5], [x1, y1, -z * 0.5]]],
      [[0, -1, 0], [[x0, y0, -z], [x1, y0, -z], [x0, y0, z], [x1, y0, z]]],
      [[0, 1, 0], [[x0, y1, z * 0.5], [x1, y1, z * 0.5], [x0, y1, -z * 0.5], [x1, y1, -z * 0.5]]],
    ]) {
      const a = pos.length / 3;
      for (const [x, y, w] of q) put([X(x, y), y, w], [n[0] + (x > m ? 0.25 : -0.25), n[1] + (y > y0 ? 0.35 : -0.55), n[2]], [0, 0, 0], [0, 0, 0], y > y0 ? 0.8 : 1, [0, 0, 1, 2]); // prettier-ignore
      quad(a, a + 1, a + 2, a + 3, false);
    }
  }; // prettier-ignore
  box(-0.34, 0.34, -0.1, 0, 0.026);
  const TEETH = 15;
  for (let i = 0; i < TEETH; i++) {
    const x = lerp(-0.32, 0.32, i / (TEETH - 1)),
      w = i === 0 || i === TEETH - 1 ? 0.018 : 0.0115;
    box(x - w, x + w, -0.004, 0.2, 0.02, 0.45);
  }

  const g = new BufferGeometry(),
    set = (name, a, n) => g.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
  set('position', pos, 3);
  set('normal', nor, 3);
  set('aOff', off, 3);
  set('aTan', tan, 4);
  set('aHair', hair, 4);
  g.setIndex(idx);
  return g;
}

const VS = /* glsl */ `
attribute vec3 aOff; attribute vec4 aTan, aHair; // aHair: along the lock, across it, side times a number of its own, along the moustache (2: the comb)
uniform vec3 uN, uT, uB, uMove, uDone[2]; uniform vec2 uTwitch; uniform float uSize, uGrow, uCurl, uFlap, uFree, uStir; uniform mat4 uComb;
varying vec3 vP, vN, vT; varying vec4 vH; varying float vAo;
void main(){
  vec3 p, n, t; vH = aHair; vAo = aTan.w;
  if (aHair.w > 1.5) { p = (uComb*vec4(position, 1.)).xyz; n = mat3(uComb)*normal; t = vec3(1.,0.,0.); }
  else {
    float along = aHair.x, own = abs(aHair.z), side = sign(aHair.z), s = aHair.w, a = own*173.;
    float g = clamp(uGrow*1.5 - fract(own*7.31)*.5, 0., 1.); g = g*(2.-g)*1.3;
    vec3 d = side < 0. ? uDone[0] : uDone[1]; // how far the comb has come, how wild it is before it, and behind it
    float wild = mix(d.z, d.y, smoothstep(d.x - .02, d.x + .08, s))*along*along, near = exp(-pow((s - d.x)/.09, 2.))*step(.001, d.y - d.z);
    bool body = aHair.x + abs(aHair.y) <= 0.;
    p = position*vec3(1., 1., smoothstep(0., .5, uGrow)) + aOff*(body ? smoothstep(.15, .95, uGrow) : smoothstep(g, g - .3, along));
    p.xy += vec2(cos(a), sin(a))*wild*.20 + vec2(sin(a + uStir*5.), cos(a*1.3 + uStir*4.))*wild*.012; p.z += abs(sin(a*1.7))*wild*.12 + near*.05*along;
    float o = along*along*smoothstep(.45, 1., s); p.y += uCurl*.17*o; p.x += side*uCurl*.05*o; // the ends turn up
    p.y += abs(p.x)*(side < 0. ? uTwitch.x : uTwitch.y);
    n = normal; t = aTan.xyz;
  }
  float w = abs(p.x), f = uFlap*smoothstep(0., .5, w)*(p.x < 0. ? -1. : 1.), c = cos(f), z = sin(f); // the halves as wings
  p = vec3(c*p.x - z*p.y, z*p.x + c*p.y, p.z + w*abs(z)*.35); n.xy = vec2(c*n.x - z*n.y, z*n.x + c*n.y); t.xy = vec2(c*t.x - z*t.y, z*t.x + c*t.y);
  vec3 q = (uT*p.x + uB*p.y)*uSize, up = normalize(uN*${R.toFixed(1)} + q*(1. - uFree)); // it follows the curve of the glass until it leaves it
  float high = ${(R + 0.015).toFixed(3)} + p.z*uSize;
  vP = mix(up*high, uN*high + q, uFree) + uMove;
  vN = uT*n.x + uB*n.y + up*n.z; vT = uT*t.x + uB*t.y + up*t.z;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}`;
const FS = /* glsl */ `
${GLSL_SHADE}
varying vec3 vP, vN, vT; varying vec4 vH; varying float vAo;
void main(){
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < -.2) n = -n; vec3 c;
  if (vH.w > 1.5) { // black celluloid
    float f = .05 + .95*pow5(1. - sat(dot(n, v))); c = (vec3(.020,.015,.013)*roomIrradiance(vP, n)*1.6 + roomLight(reflect(-v, n), .16)*f*1.3 + uGlowSky*.05*f)*vAo;
  } else {
    float own = abs(vH.z), hairs = vnoise(vec3(vH.y*7. + own*61., vH.x*2.6, own*17.)), tone = fract(own*13.7)*.75 + hairs*.5;
    vec3 base = mix(vec3(.200,.040,.008), vec3(.560,.150,.028), smoothstep(.1,.65,tone)); base = mix(base, vec3(.860,.360,.095), smoothstep(.72,1.2,tone + .30*vH.x));
    vec3 t = normalize(vT), across = normalize(n - t*dot(n, t)); float ao = vAo*(.80 + .4*hairs);
    // light runs over hair in bands across it: the room, mirrored in many small cylinders, once clear and once in the colour of the hair
    vec3 r1 = reflect(-v, normalize(across + t*(.10 + .16*(hairs - .5)))), r2 = reflect(-v, normalize(across - t*.22));
    c = base*(roomIrradiance(vP, n)*1.75 + globeLook(normalize(vP)*10.)*(.10 + .30*smoothstep(.55, 1., vH.x)))*ao*ao; // the glass shines through the thin tips
    c += (roomLight(r1, .34)*.085 + roomLight(r2, .5)*base*.50)*ao;
  }
  gl_FragColor = vec4(c, 1.);
}`;

// ---- what it does, and when (seconds)
const SPROUT = 1.35;
/** The comb: which half, when it starts, how long it takes, and how wild the hair is behind it. */
const PASSES = [
  [0, 1.75, 0.62, 0.4],
  [0, 2.66, 0.5, 0.2],
  [1, 3.5, 0.62, 0.4],
  [1, 4.41, 0.5, 0.2],
];
const COMBED = 5.05,
  HORN = 5.35,
  STAY = 60;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Runs past its goal, comes back, and stands. */
const spring = (x) => (x <= 0 ? 0 : 1 - Math.exp(-x * 5) * Math.cos(x * 11));

export class Moustache {
  constructor(ctx) {
    this.ctx = ctx;
    const v = (value) => ({ value }),
      { u } = ctx;
    this.u = {
      ...look,
      uTime: u.uTime,
      uNight: u.uNight,
      uLamp: u.uLamp,
      uHover: u.uHover,
      uHoverAmt: u.uHoverAmt,
      uN: v(new Vector3(0, 0, 1)),
      uT: v(new Vector3(1, 0, 0)),
      uB: v(new Vector3(0, 1, 0)),
      uMove: v(new Vector3()),
      uDone: v([new Vector3(), new Vector3()]),
      uTwitch: v(new Vector2()),
      uSize: v(3),
      uGrow: v(0),
      uCurl: v(0),
      uFlap: v(0),
      uFree: v(0),
      uStir: v(0),
      uComb: v(new Matrix4()),
    };
    this.mesh = new Mesh(build(), new ShaderMaterial({ name: 'moustache', uniforms: this.u, vertexShader: VS, fragmentShader: FS }));
    this.mesh.name = 'moustache';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    ctx.room.add(this.mesh);
    this.t = -1; // seconds since it was drawn, below 0: there is none
    this.gone = -1; // and since it left
    this.done = 0;
    this.twitch = 0;
    this.next = 0;
    this.x = new Vector3();
    this.y = new Vector3();
    this.z = new Vector3();
    this.p = new Vector3();
  }
  get on() {
    return this.t >= 0;
  }
  /** Where it was drawn, on the glass, in the world: the middle, and its left and right end. False when that is no place for a moustache. */
  grow(middle, a, b) {
    if (!middle || !a || !b) return false;
    const { u, ctx } = this,
      N = u.uN.value.copy(middle).normalize(),
      T = u.uT.value.copy(b).sub(a),
      up = u.uB.value.set(0, 1, 0);
    u.uSize.value = clamp(T.length() / 2, 1.15, 3.6);
    up.addScaledVector(N, -up.dot(N)).normalize();
    this.x.crossVectors(up, N); // to the right, as one stands before it
    // however crooked the line was, a moustache sits nearly level
    const slope = clamp(Math.atan2(T.dot(up), T.dot(this.x)), -0.22, 0.22);
    T.copy(this.x).multiplyScalar(Math.cos(slope)).addScaledVector(up, Math.sin(slope));
    up.crossVectors(N, T);
    this.t = 0;
    this.dressed = false;
    this.gone = -1;
    this.done = this.beat = 0;
    this.next = HORN + 5;
    this.twitch = 0;
    this.mesh.visible = true;
    if (ctx.flags.still) this.t = HORN + 2;
    this.#pose();
    ctx.audio.play('pop', { at: this.where(), gain: 0.6, rate: 0.7, caption: ' ' });
    return true;
  }
  /** The secret shown by itself: somebody breathes on the glass, draws it, and is gone. wait(seconds) resolves false when it is called off. */
  async show(wait) {
    const { ctx } = this,
      { rig, glass, engine } = ctx;
    if (ctx.view.inside) {
      rig.home();
      if (!(await wait(3.2))) return;
    }
    // high in the sky over the Dome, where the glass is empty, and as wide as a hand draws
    const mid = rig.project([0, 3.4, 0], {}),
      dist = Math.max(6, ctx.camera.position.length() - R * 0.75),
      wide = 3.1 / (2 * Math.tan((ctx.camera.fov * Math.PI) / 360) * dist), // half of it, in heights of the window
      X = (x) => clamp(mid.x / (engine.cssW || 1), 0.3, 0.7) + (x * wide) / ctx.camera.aspect,
      Y = (y) => 1 - clamp(mid.y / (engine.cssH || 1), 0.3, 0.7) + y * wide;
    if (glass.frost <= 0 && !ctx.flags.still) {
      ctx.audio.play('breath', { at: [0, 0, R] });
      for (let i = 1; i <= 16; i++) {
        glass.breathe(X(0), Y(0), i / 16, 2.6 + i * 0.3);
        if (!(await wait(0.06))) return;
      }
      if (!(await wait(0.4))) return;
      let last = null;
      for (let i = 0; i <= 44; i++) {
        const t = i / 44,
          q = [X(2 * t - 1), Y(0.62 * Math.abs(Math.sin(2 * Math.PI * t)) ** 0.75 - 0.36)];
        if (last) glass.wipe(...last, ...q, 0.8);
        last = q;
        if (!(await wait(0.026))) return;
      }
      if (!(await wait(0.35))) return;
    }
    this.grow(glass.point(X(0), Y(0)), glass.point(X(-1), Y(0)), glass.point(X(1), Y(0)));
  }
  where() {
    return this.p.copy(this.u.uN.value).multiplyScalar(R).toArray();
  }
  /** Is this point of the glass under it? */
  covers(q) {
    const { uN, uT, uB, uSize } = this.u,
      s = uSize.value,
      x = q.dot(uT.value) / s,
      y = q.dot(uB.value) / s;
    return this.on && this.gone < 0 && q.dot(uN.value) > 0 && Math.abs(x) < 1.1 && Math.abs(y) < 0.5;
  }
  leave() {
    if (!this.on || this.gone >= 0) return;
    if (!this.done) this.onhorn?.(); // sent away before the horn: found all the same
    this.done = 1;
    this.gone = 0;
    this.flaps = 0;
    if (!this.ctx.calm) this.ctx.audio.play('swish', { at: this.where(), gain: 0.8, caption: ' ' });
  }
  /** Where the comb is and which way it points: s along the half, lift away from the hair, size. */
  #comb(half, s, lift, size) {
    const side = half ? 1 : -1,
      c = spine(clamp(s, 0, 1)),
      over = s > 1 ? s - 1 : s < 0 ? s : 0,
      tilt = 0.95 - 0.5 * lift; // its teeth go into the hair and trail a little
    // along: across the flow. teeth: against the flow and down into the hair
    this.x.set(side * -c.dy, c.dx, 0);
    this.y.set(side * -c.dx * Math.cos(tilt), -c.dy * Math.cos(tilt), -Math.sin(tilt));
    if (side < 0) this.x.negate();
    this.z.crossVectors(this.x, this.y);
    const h = 0.045 + 0.27 * thick(s),
      k = 0.2 * size * (1 - lift * 0.4); // the tips of the teeth are where the hair is
    this.p.set(side * (c.x + c.dx * over), c.y + c.dy * over - 0.03, h * 0.45 + 0.05 + lift * 0.5).addScaledVector(this.y, -k * 0.72);
    this.p.y += lift * 0.3;
    this.u.uComb.value
      .makeBasis(this.x, this.y, this.z)
      .scale(this.z.setScalar(Math.max(1e-4, size)))
      .setPosition(this.p);
  }
  /** It grows, and the comb goes through it. */
  #dress() {
    const { u, t } = this,
      done = u.uDone.value;
    u.uGrow.value = clamp(t / SPROUT);
    u.uStir.value = Math.min(t, HORN);
    u.uCurl.value = 0.9 * spring(t - COMBED - 0.1);
    // hair: as wild as it came, until the comb has been there
    done[0].set(-0.2, 1, 1);
    done[1].set(-0.2, 1, 1);
    let half = 0,
      s = -0.15,
      lift = 1;
    for (let i = 0; i < PASSES.length; i++) {
      const [side, from, long, wild] = PASSES[i];
      if (t < from - 0.4) break;
      const k = clamp((t - from) / long);
      half = side;
      if (t < from) {
        // back to the middle in an arc, and over to the other half
        const w = smooth(from - 0.4, from, t),
          last = i ? PASSES[i - 1][0] : side;
        if (last !== side) half = w < 0.5 ? last : side;
        s = last !== side ? (w < 0.5 ? lerp(1.12, 0, w * 2) : lerp(0, 0.04, w * 2 - 1)) : lerp(i ? 1.12 : -0.15, 0.04, w);
        lift = i ? Math.max(Math.sin(w * Math.PI) ** 0.7, 1 - w) * (1 - smooth(0.8, 1, w)) : 1 - w;
      } else {
        s = lerp(0.04, 1.12, smooth(0, 1, k));
        lift = smooth(0.93, 1, k);
        if (k < 1) done[side].set(s, done[side].z, wild);
        else done[side].set(-0.2, wild, wild);
      }
    }
    const size = smooth(SPROUT - 0.05, SPROUT + 0.35, t) * (1 - smooth(COMBED - 0.05, COMBED + 0.35, t));
    if (size > 0) this.#comb(half, s, lift, size);
    else u.uComb.value.makeScale(0, 0, 0);
  }
  #pose() {
    const { u } = this;
    if (!this.dressed) this.#dress();
    this.dressed = this.t > HORN + 1.5;
    // it twitches now and then, as over a nose that itches
    const w = this.twitch > 0 ? Math.sin(this.twitch * 22) * 0.16 * this.twitch : 0;
    u.uTwitch.value.set(w, this.both ? w : -w * 0.35);
    // and off it goes
    const { gone } = this,
      { calm } = this.ctx,
      m = u.uMove.value.set(0, 0, 0);
    u.uFlap.value = u.uFree.value = 0;
    if (gone < 0) return;
    if (calm) {
      u.uGrow.value = 1 - smooth(0, 0.9, gone);
      return;
    }
    u.uFree.value = smooth(0, 0.3, gone);
    u.uFlap.value = (0.58 * Math.sin(gone * 17) + 0.3) * smooth(0, 0.12, gone);
    const f = Math.max(0, gone - 0.25);
    m.copy(u.uN.value)
      .multiplyScalar(1.2 * smooth(0, 0.5, gone) + f * 0.8)
      .addScaledVector(u.uB.value, 5.2 * f * f + 1.4 * f - 0.3 * Math.sin(gone * 17 + 0.5) * smooth(0, 0.3, gone))
      .addScaledVector(u.uT.value, 3 * f * f * (u.uN.value.x > 0 ? -0.6 : 1));
  }
  /** held: nothing passes while somebody takes its picture. */
  update(dt, held = false) {
    if (!this.on) return;
    const { ctx } = this;
    this.t += dt;
    const { t } = this;
    // what one hears of it
    if (this.gone < 0) {
      while (this.beat < PASSES.length && t > PASSES[this.beat][1]) {
        ctx.audio.play('brush', { at: this.where(), gain: 0.7, rate: 1.1 + 0.12 * (this.beat & 1), caption: this.beat ? ' ' : 'a comb goes through a moustache' }); // prettier-ignore
        this.beat++;
      }
      if (this.done < 1 && t > HORN) {
        this.done = 1;
        ctx.audio.play('goal.horn', { at: [0, -2, -70], gain: 0.34, rate: 0.98, caption: 'far away, a goal horn' });
        this.onhorn?.();
      }
      if (this.twitch > 0) this.twitch = Math.max(0, this.twitch - dt * 1.4);
      else if (t > this.next && !ctx.calm) {
        this.twitch = 1;
        this.both = Math.random() < 0.4;
        this.next = t + 4 + 6 * Math.random();
      }
      if (held) this.t = Math.min(this.t, HORN + STAY - 4);
      if (t > HORN + STAY) this.leave();
    } else {
      this.gone += dt;
      if (!ctx.calm && this.flaps < 5 && this.gone > this.flaps * 0.37) {
        this.flaps++;
        ctx.audio.play('swish', { at: this.where(), gain: 0.5 - this.flaps * 0.07, rate: 0.8, caption: ' ' });
      }
      if (this.gone > (ctx.calm ? 1 : 2.3)) return this.off();
    }
    this.#pose();
  }
  off() {
    this.t = this.gone = -1;
    this.mesh.visible = false;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
