import {
  Mesh,
  InstancedBufferGeometry,
  InstancedBufferAttribute,
  BufferAttribute,
  ShaderMaterial,
  DoubleSide,
  CatmullRomCurve3,
  Vector3,
  DynamicDrawUsage,
} from 'three';
import { rng, TAU, smoothstep, lerp } from '../../core/random.js';
import { col } from '../../core/palette.js';

// Red-crowned cranes (tancho) in flight: neck stretched forward, legs trailing, broad white wings whose inner rear feathers are
// black, a black throat and a red cap. Seven birds, one draw call, only on the wing for the first sunrise.
const FLOCK = 7;

function crane() {
  const pos = [],
    nor = [],
    tint = [],
    wing = [],
    ix = [],
    WHITE = col('snow'),
    BLACK = col('ink'),
    RED = col('signal'),
    HORN = col('stone');
  const v = (x, y, z, n, c, w = 0) => {
    pos.push(x, y, z);
    nor.push(...n);
    tint.push(c.r, c.g, c.b);
    wing.push(w);
    return pos.length / 3 - 1;
  };
  // body, neck and head: rings along a spine from the tail to the beak  [z, y, half width, half height, colour]
  const spine = [
    [-0.155, 0.004, 0.004, 0.003, WHITE],
    [-0.12, 0.004, 0.022, 0.01, WHITE],
    [-0.075, 0, 0.03, 0.026, WHITE],
    [-0.02, -0.004, 0.034, 0.034, WHITE],
    [0.035, -0.003, 0.029, 0.029, WHITE],
    [0.075, 0.006, 0.016, 0.017, WHITE],
    [0.1, 0.012, 0.0105, 0.011, BLACK],
    [0.15, 0.017, 0.0085, 0.0085, BLACK],
    [0.2, 0.021, 0.008, 0.008, BLACK],
    [0.222, 0.024, 0.0095, 0.0098, WHITE],
    [0.24, 0.026, 0.0098, 0.0105, RED],
    [0.254, 0.025, 0.007, 0.0072, BLACK],
    [0.268, 0.022, 0.0034, 0.0034, HORN],
    [0.305, 0.018, 0.0008, 0.0008, HORN],
  ];
  const S = 9;
  let prev = 0;
  spine.forEach(([z, y, w, h, c], i) => {
    const first = pos.length / 3;
    for (let k = 0; k <= S; k++) {
      const a = (k / S) * TAU,
        x = Math.cos(a),
        q = Math.sin(a);
      v(x * w, y + q * h, z, [x, q, 0], c === RED && q < 0.15 ? WHITE : c);
    }
    if (i) for (let k = 0; k < S; k++) ix.push(prev + k, first + k, prev + k + 1, prev + k + 1, first + k, first + k + 1);
    prev = first;
  });
  // legs, straight out behind, toes together
  for (const s of [-1, 1]) {
    const a = [
      v(s * 0.01, -0.014, -0.07, [0, 1, 0], BLACK),
      v(s * 0.0045, -0.014, -0.07, [0, 1, 0], BLACK),
      v(s * 0.01, -0.01, -0.3, [0, 1, 0], BLACK),
      v(s * 0.0055, -0.01, -0.3, [0, 1, 0], BLACK),
    ];
    ix.push(a[0], a[2], a[1], a[1], a[2], a[3]);
  }
  // wings: a cambered sheet from shoulder to wrist, then five separate primaries
  const lead = (u) => 0.052 + 0.03 * Math.sin(u * 2.6) - 0.05 * u * u,
    chord = (u) => 0.118 - 0.03 * u - 0.012 * Math.sin(u * 9) * 0.3;
  for (const s of [-1, 1]) {
    const U = 7,
      V = 3,
      base = pos.length / 3;
    for (let i = 0; i <= U; i++)
      for (let j = 0; j <= V; j++) {
        const u = i / U,
          q = j / V,
          x = 0.022 + u * 0.205,
          c = q > 0.62 && u < 0.86 ? BLACK : WHITE;
        v(s * x, 0.018 + 0.016 * Math.sin(q * 2.4) * (1 - u * 0.4), lead(u) - q * chord(u), [s * 0.1, 1, (0.4 - q) * 0.5], c, s * x);
      }
    for (let i = 0; i < U; i++)
      for (let j = 0; j < V; j++) {
        const a = base + i * (V + 1) + j,
          b = a + V + 1;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
    for (let f = 0; f < 6; f++) {
      // primaries, fanned
      const t = f / 5,
        a = lerp(0.1, -0.92, t),
        len = 0.122 - 0.045 * Math.abs(t - 0.25),
        x0 = 0.222,
        z0 = lead(1) - t * chord(1) * 0.95,
        w = 0.0105,
        dx = Math.cos(a),
        dz = Math.sin(a),
        y = 0.026 - 0.002 * f;
      const p = (l, o) => {
        const x = x0 + dx * l - dz * o,
          z = z0 + dz * l + dx * o;
        return v(s * x, y, z, [0, 1, 0], WHITE, s * x);
      };
      const q = [p(-0.012, -w), p(-0.012, w), p(len * 0.62, -w * 1.15), p(len * 0.62, w * 1.15), p(len, -w * 0.2), p(len, w * 0.2)];
      ix.push(q[0], q[2], q[1], q[1], q[2], q[3], q[2], q[4], q[3], q[3], q[4], q[5]);
    }
  }
  return { pos, nor, tint, wing, ix };
}

export function makeCranes(ctx) {
  const { scene, u } = ctx,
    c = crane(),
    g = new InstancedBufferGeometry(),
    r = rng('cranes'),
    f = (a, n) => new BufferAttribute(new Float32Array(a), n);
  g.setAttribute('position', f(c.pos, 3));
  g.setAttribute('normal', f(c.nor, 3));
  g.setAttribute('aTint', f(c.tint, 3));
  g.setAttribute('aWing', f(c.wing, 1));
  g.setIndex(c.ix);
  const at = new InstancedBufferAttribute(new Float32Array(FLOCK * 4), 4),
    way = new InstancedBufferAttribute(new Float32Array(FLOCK * 4), 4);
  at.setUsage(DynamicDrawUsage);
  way.setUsage(DynamicDrawUsage);
  g.setAttribute('iAt', at);
  g.setAttribute('iWay', way);
  g.instanceCount = FLOCK;
  const mat = new ShaderMaterial({
    name: 'cranes',
    side: DoubleSide,
    uniforms: { uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyColor: u.uSkyColor, uGroundColor: u.uGroundColor },
    vertexShader: /* glsl */ `
      attribute vec3 aTint; attribute float aWing; attribute vec4 iAt, iWay; // place, size | heading, climb, bank, beat
      varying vec3 vN, vC, vW; varying float vThin;
      void main(){
        vec3 p = position, n = normal; float s = sign(aWing), x = abs(aWing);
        if (x > 0.) { // shoulder and wrist, the wrist a little late: the wing bends down as it rises
          float a = .16 + .52*sin(iWay.w), b = .10 - .50*sin(iWay.w + 1.0) , w = .125;
          float in_ = min(x, w) - .02, out_ = max(x - w, 0.); vec2 q = vec2(.02 + in_*cos(a) + out_*cos(a+b), in_*sin(a) + out_*sin(a+b));
          p.x = s*q.x; p.y += q.y; float an = x < w ? a : a + b; n = vec3(-s*sin(an), cos(an), n.z);
        } else p.y -= .010*sin(iWay.w)*smoothstep(.12, .0, abs(p.z));
        float cb = cos(iWay.z), sb = sin(iWay.z), cp = cos(iWay.y), sp = sin(iWay.y), ch = cos(iWay.x), sh = sin(iWay.x);
        mat3 R = mat3(ch,0.,-sh, 0.,1.,0., sh,0.,ch) * mat3(1.,0.,0., 0.,cp,-sp, 0.,sp,cp) * mat3(cb,sb,0., -sb,cb,0., 0.,0.,1.);
        vec3 w = iAt.xyz + R*p*iAt.w; vN = R*n; vC = aTint; vW = w; vThin = step(.0001, x); gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vC, vW; varying float vThin; uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor;
      void main(){
        vec3 e = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, e) < 0.) n = -n;
        float l = max(dot(n, uSunDir), 0.), through = max(dot(-n, uSunDir), 0.)*vThin; // the sun shines through the feathers
        vec3 c = vC*(uSunColor*.318*(l + through*.55) + mix(uGroundColor, uSkyColor, n.y*.5+.5)*.62);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new Mesh(g, mat);
  mesh.name = 'cranes';
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  // up from the shrine woods, past the mountain's face, over the lake and away into the sun, always clear of the glass
  const path = new CatmullRomCurve3(
    [
      [6.9, -0.4, 1.3],
      [3.3, 0.75, 2.7],
      [-0.7, 1.15, 2.1],
      [-3.7, 0.65, -0.4],
      [-5.8, -0.6, -3.9],
      [-6.9, -0.85, -5.9],
    ].map((p) => new Vector3(...p)),
    false,
    'centripetal',
  );
  const birds = Array.from({ length: FLOCK }, (_, i) => {
    const rank = Math.ceil(i / 2),
      side = i % 2 ? 1 : -1;
    return {
      back: rank * 0.036 + r() * 0.012,
      side: side * rank * 0.46 + r.range(-0.06, 0.06),
      up: rank * 0.05 + r.range(-0.12, 0.12),
      size: r.range(0.92, 1.1),
      phase: r() * TAU,
      rate: r.range(0.92, 1.08),
    };
  });
  const p = new Vector3(),
    d = new Vector3(),
    sideways = new Vector3(),
    q = new Vector3();
  let run = 0,
    span = 0,
    t = 0;
  return {
    mesh,
    /** Send the flock across once. */
    fly(seconds) {
      span = seconds;
      run = 0;
      mesh.visible = true;
    },
    update(dt) {
      if (!mesh.visible) return;
      run += dt;
      t += dt;
      const k = run / span;
      if (k > 1.25) {
        mesh.visible = false;
        return;
      }
      for (let i = 0; i < FLOCK; i++) {
        const b = birds[i],
          x = Math.min(0.9995, Math.max(0.0005, k - b.back)),
          j = i * 4;
        path.getPointAt(x, p);
        path.getTangentAt(x, d);
        path.getTangentAt(Math.min(0.9999, x + 0.03), q);
        sideways.set(d.z, 0, -d.x).normalize();
        p.addScaledVector(sideways, b.side);
        p.y += b.up + 0.05 * Math.sin(t * 0.9 + b.phase);
        const turn = d.x * q.z - d.z * q.x,
          glide = smoothstep(-0.2, 0.5, Math.sin(t * 0.43 + b.phase * 2)); // some strokes, then a long glide
        b.beat = (b.beat ?? b.phase) + dt * 4.6 * b.rate * (0.25 + 0.75 * glide);
        const grow = smoothstep(0.001, 0.05, k - b.back) * smoothstep(0.9995, 0.94, k - b.back);
        const P = at.array,
          W = way.array;
        P[j] = p.x;
        P[j + 1] = p.y;
        P[j + 2] = p.z;
        P[j + 3] = 1.12 * b.size * grow;
        W[j] = Math.atan2(d.x, d.z);
        W[j + 1] = Math.asin(d.y);
        W[j + 2] = turn * 5;
        W[j + 3] = b.beat;
      }
      at.needsUpdate = way.needsUpdate = true;
    },
    dispose() {
      g.dispose();
      mat.dispose();
      mesh.removeFromParent();
    },
  };
}
