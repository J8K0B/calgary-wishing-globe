import {
  BufferAttribute,
  CatmullRomCurve3,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { TAU, clamp, lerp, rng, smoothstep } from '../../core/random.js';
import { col } from '../../core/palette.js';

// Canada geese. Many of them stay for the winter, because the Bow never quite freezes in the city, and they commute: once in a while a V of them comes over the
// mountains, crosses the globe and goes down to the river somewhere outside it. One side of the V is always longer. One draw call, only while they are up.
//
//   ctx.systems.geese.fly(seconds)    send them across now
const FLOCK = 11;

/** One goose, 0.26 from bill to tail, the nose toward +z: a brown body, a black neck, a white cheek, a white moon over a black tail. */
function goose() {
  const pos = [],
    nor = [],
    tint = [],
    wing = [],
    ix = [],
    BLACK = col('ink'),
    WHITE = col('snow'),
    BACK = col('bark'),
    BREAST = col('sand'),
    FLANK = col('weathered'),
    QUILL = col('inkSoft');
  const v = (x, y, z, n, c, w = 0) => {
    pos.push(x, y, z);
    nor.push(...n);
    tint.push(c.r, c.g, c.b);
    wing.push(w);
    return pos.length / 3 - 1;
  };
  // rings along a spine from the tail to the bill: [z, y, half width, half height, colour above, colour below]
  const spine = [
    [-0.142, 0.005, 0.016, 0.003, BLACK, BLACK],
    [-0.118, 0.004, 0.024, 0.009, BLACK, WHITE],
    [-0.106, 0.003, 0.026, 0.013, BLACK, WHITE],
    [-0.104, 0.003, 0.027, 0.0135, WHITE, WHITE],
    [-0.09, 0.001, 0.032, 0.022, WHITE, WHITE],
    [-0.088, 0.001, 0.0325, 0.0225, BACK, WHITE],
    [-0.05, -0.002, 0.043, 0.037, BACK, FLANK],
    [-0.005, -0.005, 0.047, 0.043, BACK, FLANK],
    [0.04, -0.004, 0.039, 0.037, BACK, BREAST],
    [0.07, 0.003, 0.025, 0.024, BACK, BREAST],
    [0.08, 0.006, 0.0175, 0.0175, BLACK, BREAST],
    [0.086, 0.008, 0.0145, 0.0145, BLACK, BLACK],
    [0.125, 0.012, 0.0118, 0.012, BLACK, BLACK],
    [0.158, 0.016, 0.0118, 0.0125, BLACK, BLACK],
    [0.17, 0.018, 0.0145, 0.0155, BLACK, WHITE],
    [0.186, 0.019, 0.015, 0.016, BLACK, WHITE],
    [0.198, 0.0185, 0.0125, 0.0125, BLACK, BLACK],
    [0.21, 0.016, 0.0075, 0.0062, BLACK, BLACK],
    [0.236, 0.0135, 0.0022, 0.0018, BLACK, BLACK],
  ];
  const S = 9;
  let prev = 0;
  spine.forEach(([z, y, w, h, c, d], i) => {
    const first = pos.length / 3;
    for (let k = 0; k <= S; k++) {
      const a = (k / S) * TAU + Math.PI / 2,
        x = Math.cos(a),
        q = Math.sin(a);
      v(x * w, y + q * h, z, [x, q, 0], q < 0.12 ? d : c);
    }
    if (i) for (let k = 0; k < S; k++) ix.push(prev + k, prev + k + 1, first + k, prev + k + 1, first + k + 1, first + k);
    prev = first;
  });
  // wings: a cambered sheet, broad at the shoulder, swept back and pointed. Brown coverts, then the darker quills
  const U = 9,
    V = 3,
    span = 0.29;
  for (const s of [-1, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= U; i++)
      for (let j = 0; j <= V; j++) {
        const u = i / U,
          q = j / V,
          x = 0.026 + u * span,
          lead = 0.05 + 0.026 * Math.sin(u * 2.7) - 0.115 * Math.max(0, u - 0.42) ** 1.5,
          deep = (0.118 - 0.02 * u) * (1 - smoothstep(0.55, 1.02, u) ** 1.7 * 0.93),
          c = q > 0.55 || u > 0.8 ? QUILL : q > 0.3 ? FLANK : BACK;
        v(s * x, 0.016 + 0.015 * Math.sin(q * 2.4) * (1 - u * 0.6), lead - q * deep, [s * 0.1, 1, (0.4 - q) * 0.5], c, s * x);
      }
    for (let i = 0; i < U; i++)
      for (let j = 0; j < V; j++) {
        const a = base + i * (V + 1) + j,
          b = a + V + 1;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  return { pos, nor, tint, wing, ix };
}

export default {
  id: 'geese',
  order: 43,
  init(ctx) {
    const { scene, u } = ctx,
      c = goose(),
      g = new InstancedBufferGeometry(),
      r = rng('geese'),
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
      name: 'geese',
      side: DoubleSide,
      uniforms: {
        uSunDir: u.uSunDir,
        uSunColor: u.uSunColor,
        uSkyColor: u.uSkyColor,
        uGroundColor: u.uGroundColor,
        uHaze: u.uHaze,
      },
      vertexShader: /* glsl */ `
        attribute vec3 aTint; attribute float aWing; attribute vec4 iAt, iWay; // place, size | heading, climb, bank, beat
        varying vec3 vN, vC, vW; varying vec2 vThin;
        void main(){
          vec3 p = position, n = normal; float s = sign(aWing), x = abs(aWing);
          if (x > 0.) { // shoulder and wrist, the wrist a little late: the wing bends down as it rises
            float a = .10 + .50*sin(iWay.w), b = .02 - .42*sin(iWay.w + 1.0), w = .150;
            float in_ = min(x, w) - .02, out_ = max(x - w, 0.); vec2 q = vec2(.02 + in_*cos(a) + out_*cos(a + b), in_*sin(a) + out_*sin(a + b));
            p.x = s*q.x; p.y += q.y; float an = x < w ? a : a + b; n = vec3(-s*sin(an), cos(an), n.z);
          } else p.y -= .007*sin(iWay.w)*smoothstep(.12, .0, abs(p.z));
          float cb = cos(iWay.z), sb = sin(iWay.z), cp = cos(iWay.y), sp = sin(iWay.y), ch = cos(iWay.x), sh = sin(iWay.x);
          mat3 R = mat3(ch,0.,-sh, 0.,1.,0., sh,0.,ch) * mat3(1.,0.,0., 0.,cp,-sp, 0.,sp,cp) * mat3(cb,sb,0., -sb,cb,0., 0.,0.,1.);
          vec3 w = iAt.xyz + R*p*iAt.w; vN = R*n; vC = aTint; vW = w; vThin = vec2(step(.0001, x), smoothstep(.75, .3, iAt.w)); gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN, vC, vW; varying vec2 vThin; uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor; uniform vec4 uHaze;
        void main(){
          vec3 e = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, e) < 0.) n = -n;
          float l = max(dot(n, uSunDir), 0.), through = max(dot(-n, uSunDir), 0.)*vThin.x; // the sun shines through the feathers
          vec3 c = vC*(uSunColor*.318*(l + through*.45) + mix(uGroundColor, uSkyColor, n.y*.5 + .5)*.62);
          gl_FragColor = vec4(mix(c, uHaze.rgb, vThin.y*.6), 1.); // the far ones are painted on the sky
        }`,
    });
    const mesh = new Mesh(g, mat);
    mesh.name = 'geese';
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);

    // over the range behind downtown, across the city, and down to the Bow beyond the Stampede grounds. Sometimes they go home the other way
    const roads = [
      [
        [7.0, -0.4, -5.7],
        [5.9, 1.9, -4.7],
        [3.0, 3.5, -2.4],
        [-0.6, 3.9, -0.2],
        [-4.2, 3.0, 1.6],
        [-7.2, 1.2, 2.9],
        [-8.9, -0.5, 3.3],
      ],
      [
        [-6.9, -0.4, -5.8],
        [-5.6, 2.2, -4.7],
        [-2.6, 3.7, -2.2],
        [1.2, 3.9, 0.4],
        [4.7, 2.8, 2.6],
        [7.3, 1.0, 3.8],
        [8.4, -0.6, 4.2],
      ],
    ].map(
      (road) =>
        new CatmullRomCurve3(
          road.map((p) => new Vector3(...p)),
          false,
          'centripetal',
        ),
    );
    for (const road of roads) road.getLength();
    // the leader, then by turns to the left and to the right. The left side is the longer one
    const birds = Array.from({ length: FLOCK }, (_, i) => {
      const left = i === 0 ? 0 : i < 7 ? 1 : -1,
        rank = i === 0 ? 0 : i < 7 ? i : i - 6;
      return {
        back: rank * 0.031 + r() * 0.004,
        side: left * rank * 0.27 + r.range(-0.03, 0.03),
        up: r.range(-0.05, 0.05) - rank * 0.012,
        size: r.range(0.95, 1.08),
        phase: rank * 0.8 + r.range(-0.4, 0.4),
        rate: r.range(0.97, 1.03),
        beat: 0,
      };
    });
    const p = new Vector3(),
      d = new Vector3(),
      q = new Vector3(),
      lead = [0, 3, 0];
    let run = 0,
      span = 0,
      t = 0,
      road = roads[0],
      next = 100 + 140 * r();
    const touch = ctx.touch.add({
      id: 'geese',
      name: 'Canada geese',
      meaning: 'On their way from one golf course to the next',
      at: lead,
      r: 0.55,
      order: 97,
      hidden: true,
      enabled: () => mesh.visible,
      act() {
        for (const b of birds) b.beat += r.range(0.4, 1.4);
      },
    });
    const live = {
      mesh,
      /** Send them across once. */
      fly(seconds = 26) {
        if (mesh.visible) return;
        span = ctx.calm ? seconds * 1.5 : seconds;
        run = 0;
        road = roads[r() < 0.6 ? 0 : 1];
        mesh.visible = true;
      },
      update(dt) {
        if (!mesh.visible) {
          if ((next -= dt) > 0) return;
          next = 260 + 260 * r();
          const { sky, weather } = ctx;
          if ((sky.sunAlt ?? 10) > -5 && (weather.mix?.gloom ?? 0) < 0.35 && !ctx.ceremony.busy) live.fly();
          return;
        }
        run += dt;
        t += dt;
        const k = run / span;
        if (k > 1.22) {
          mesh.visible = false;
          return;
        }
        const P = at.array,
          W = way.array;
        for (let i = 0; i < FLOCK; i++) {
          const b = birds[i],
            x = clamp(k - b.back, 0.0005, 0.9995),
            j = i * 4;
          road.getPointAt(x, p);
          road.getTangentAt(x, d);
          road.getTangentAt(Math.min(0.9999, x + 0.03), q);
          const l = Math.hypot(d.x, d.z) || 1,
            far = smoothstep(0.7, 1, x),
            wide = b.side * (1 - 0.75 * far); // toward the end they are painted small on the sky
          p.x += (d.z / l) * wide;
          p.z -= (d.x / l) * wide;
          p.y += (b.up + 0.035 * Math.sin(t * 0.8 + b.phase)) * (1 - 0.7 * far);
          b.beat += dt * 7.2 * b.rate * (0.82 + 0.3 * smoothstep(0, 0.3, d.y)) * (ctx.calm ? 0.6 : 1);
          P[j] = p.x;
          P[j + 1] = p.y;
          P[j + 2] = p.z;
          P[j + 3] = 1.05 * b.size * lerp(1, 0.22, far) * smoothstep(0.001, 0.03, k - b.back) * smoothstep(0.9995, 0.985, k - b.back);
          W[j] = Math.atan2(d.x, d.z);
          W[j + 1] = Math.asin(d.y) * 0.8;
          W[j + 2] = (d.x * q.z - d.z * q.x) * 4;
          W[j + 3] = b.beat + b.phase;
          if (!i) {
            lead[0] = p.x;
            lead[1] = p.y;
            lead[2] = p.z;
          }
        }
        at.needsUpdate = way.needsUpdate = true;
      },
      dispose() {
        ctx.touch.remove(touch);
        g.dispose();
        mat.dispose();
        mesh.removeFromParent();
      },
    };
    return live;
  },
};
