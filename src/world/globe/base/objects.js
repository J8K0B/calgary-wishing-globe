import { Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { RoomKit } from './roomkit.js';
import { OF, BRASS, GOLDEN, STEEL, places, madeOf } from './stuff.js';
import { onSheet } from './print.js';
import { DESK, look } from './shade.js';
import { GLSL_NOISE } from '../../../core/glsl.js';
import { TAU, lerp, smoothstep, clamp } from '../../../core/random.js';

// What lies about on a desk by a window in Calgary: somebody has been sitting here with a coffee, looking at the globe and writing down what they saw.
// Each thing stands on y = 0 round its own origin; `phase` is its number in `places`, so that the desk can give each its shadow.
const MUG = 0,
  COIL = 1,
  PUCK = 2,
  BOOK = 3,
  LETTER = 4,
  PINS = 5,
  STUB = 6;
/** The shadows they throw: half width and half depth, rounding of the corners, the hole in the middle; then how dark, and how far it reaches. For desk.js. */
export const SHADOWS = {
  form: [
    [0, 0, 5.0, 0],
    [0, 0, 9.4, 6.6],
    [0, 0, 4.7, 0],
    [6.2, 8.8, 0.2, 0],
    [9.4, 5.9, 0.1, 0],
    [2.6, 0.6, 1.5, 0],
    [3.6, 2, 0.1, 0],
  ],
  cast: [
    [0.88, 2.4],
    [0.8, 1.1],
    [0.86, 1.3],
    [0.72, 0.8],
    [0.5, 0.45],
    [0.55, 0.5],
    [0.5, 0.4],
  ],
};

function mug(k) {
  const o = { kind: OF.enamel, phase: MUG, rough: 0.4 },
    BLUE = 0x23465f,
    RIM = 0x141a22,
    CREAM = 0xe9e4d4;
  const inner = (x, y, z) => y > 1.1 && Math.hypot(x, z) < 5.01 + 0.025 * y;
  const prof = [[0, 0.3], [3.9, 0.3], [4.3, 0.12], [4.6, 0], [4.86, 0.16], [5, 0.6], [5.1, 2], [5.16, 4], [5.22, 6.5], [5.28, 9], [5.36, 9.45], [5.56, 9.72], [5.64, 9.92], [5.56, 10.1], [5.38, 10.12], [5.24, 9.96], [5.16, 9.5], [5.12, 7], [5.02, 2.4], [4.6, 1.4], [0, 1.2]]; // prettier-ignore
  k.lathe(prof, {
    ...o,
    seg: 44,
    crease: 1.4,
    tint: (x, y, z) => (y > 9.55 || y < 0.35 ? RIM : inner(x, y, z) ? CREAM : BLUE),
    // it has been dropped: once on its rim, and now and then on its foot
    g: (x, y, z) => {
      const a = Math.atan2(x, z),
        inside = inner(x, y, z),
        lip = smoothstep(8.6, 9.7, y) * smoothstep(0.75, 0.1, Math.abs(a - 0.5));
      return [inside || y > 9.4 ? 0.25 : 1, inside ? 0 : 0.2 + 0.34 * lip + 0.14 * smoothstep(1.4, 0.2, y)];
    },
    ao: (x, y, z) => (inner(x, y, z) && y < 9.6 ? lerp(0.1, 0.55, smoothstep(6, 9.6, y)) : lerp(0.5, 1, smoothstep(0, 1.8, y))),
  });
  k.tube([[5.05, 8.5, 0], [6.6, 8.8, 0], [8.2, 8.1, 0], [8.75, 6.2, 0], [8.1, 4.2, 0], [6.6, 3.1, 0], [5.05, 2.9, 0]], () => 0.5, { ...o, color: RIM, seg: 10, steps: 22, g: () => [0.3, 0.22] }); // prettier-ignore
  k.sheet((u, v) => [Math.cos(u * TAU) * (1 - v) * 5.13, 7.6, -Math.sin(u * TAU) * (1 - v) * 5.13], 36, 2, { kind: OF.drink, color: RIM, phase: MUG, exact: true, g: (x, y, z) => [x / 5.1, z / 5.1], ao: () => 0.55 }); // prettier-ignore
}

function lariat(k) {
  // four loops of a stiff rope, each laid a little beside the last, the loose end over the wood, the honda on top
  const pts = [],
    R = 0.55,
    loops = 4.35;
  pts.push([15.9, R, -8.2], [16.1, R, -5.0], [15.1, R, -1.6], [13.1, R, 1.9], [10.5, R, 4.9]);
  const N = Math.round(loops * 13);
  for (let i = 0; i <= N; i++) {
    const t = i / 13,
      a = 0.72 - t * TAU,
      n = Math.floor(t + 0.35),
      q = 8.15 + 0.42 * Math.sin(n * 2.4 + 1) + 0.28 * Math.sin(a * 2 + n * 1.7);
    pts.push([
      Math.cos(a) * q + 0.42 * Math.cos(n * 2.2),
      R + smoothstep(0.1, 1, t) * 0.9 * t * 0.82,
      Math.sin(a) * q * 0.95 + 0.42 * Math.sin(n * 2.2),
    ]);
  }
  const [x, y, z] = pts.at(-1);
  pts.push([x * 0.72 + 0.4, y + 0.25, z * 0.7 - 0.2], [x * 0.42 + 0.8, y + 0.1, z * 0.42 - 0.6]);
  const rope = { kind: OF.rope, color: 0xd9bd8c, phase: COIL, rough: 0.8, seg: 9 };
  k.tube(pts, () => R, {
    ...rope,
    steps: 168,
    ao: (px, py, pz) => (0.55 + 0.45 * smoothstep(0, 2.6, py)) * (0.72 + 0.28 * smoothstep(6.4, 8.6, Math.hypot(px, pz))),
  });
  // the honda: the small stiff loop the rope runs through, with a burner of rawhide
  const [ex, ey, ez] = pts.at(-1),
    ring = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * TAU;
    ring.push([ex - 1.0 + Math.cos(a) * 1.25, ey + 0.08, ez - 0.5 + Math.sin(a) * 0.85]);
  }
  k.tube(ring, () => R * 0.98, { ...rope, steps: 24 });
  k.tube(ring.slice(5, 11), () => R * 1.16, { kind: OF.paint, color: 0xc9b083, phase: COIL, rough: 0.6, seg: 10, steps: 8 });
}

function puck(k) {
  const o = { kind: OF.rubber, color: 0x1a1a1c, phase: PUCK, rough: 0.7 },
    P = 3.2;
  k.lathe([[0, 0], [4.45, 0], [4.72, 0.14], [4.78, 0.4], [4.78, 2.75], [4.72, 3.02], [4.45, 3.15], [P, 3.15]], { ...o, seg: 40, crease: 1, g: (x, y, z) => [Math.atan2(x, z) * 4.78, y], ao: (x, y) => lerp(0.4, 1, smoothstep(0, 1.6, y)) }); // prettier-ignore
  k.sheet((u, v) => [Math.cos(u * TAU) * (1 - v) * P, 3.15, -Math.sin(u * TAU) * (1 - v) * P], 40, 3, { ...o, exact: true, g: (x, y, z) => [x, z], t: (x, y, z) => onSheet('puck', 0.5 + (x / P) * 0.5, 0.5 - (z / P) * 0.5) }); // prettier-ignore
}

function book(k) {
  // a spiral notebook with a pencil on it
  const X = 6.25,
    Z = 8.75,
    o = { phase: BOOK };
  k.box(X * 2 + 0.3, 0.16, Z * 2 + 0.3, {
    ...o,
    kind: OF.paint,
    color: 0x6d1f1a,
    rough: 0.55,
    bevel: 0.05,
    at: [0, 0.09, 0],
    ao: () => 0.7,
  });
  k.box(X * 2 - 0.1, 0.62, Z * 2 - 0.1, {
    ...o,
    kind: OF.paper,
    color: 0xe6dcc4,
    rough: 0.95,
    bevel: 0.03,
    at: [0.03, 0.5, 0.05],
    ao: (x, y) => (y > 0.25 ? 0.9 : 0.55),
  });
  const lift = (x, z) => 0.875 + 0.42 * smoothstep(0.55, 1, x / X) * smoothstep(0.35, 1, z / Z) ** 2 + 0.03 * Math.sin(z * 0.5 + x * 0.3);
  k.sheet((u, v) => {
      const x = lerp(-X, X, u),
        z = lerp(Z, -Z, v);
      return [x, lift(x, z), z];
    }, 14, 18, { ...o, exact: true, two: true, kind: OF.paper, color: 0xefe7d3, rough: 0.95, t: (x, y, z) => onSheet('page', 0.5 + (x / X) * 0.496, 0.5 - (z / Z) * 0.496), ao: () => 1 }); // prettier-ignore
  for (let i = 0; i < 15; i++) {
    const x = lerp(-X, X, (18 + (i * 364) / 14) / 400),
      ring = [];
    for (let j = 0; j <= 8; j++) {
      const a = -2.5 + (j / 8) * 5.1;
      ring.push([x + j * 0.02, 0.62 + Math.cos(a) * 0.62, -Z + 0.18 - Math.sin(a) * 0.62]);
    }
    k.tube(ring, () => 0.075, {
      ...o,
      kind: OF.metal,
      color: STEEL,
      rough: 0.28,
      seg: 5,
      steps: 9,
      ao: (px, py) => lerp(0.4, 1, smoothstep(0.1, 0.9, py)),
    });
  }
  // the pencil, bitten at the end, as pencils are
  k.at([X + 2.0, 0.4, -1.6], [0, 1.49, 0], () => {
    const side = [0, 0, Math.PI / 2],
      p = (color, rough = 0.35) => ({ ...o, kind: OF.paint, color, rough, seg: 6, crease: 0.4, rot: side });
    k.lathe([[0.4, -6.2], [0.4, 5.4]], { ...p(0xb0352a), ao: () => 1 });
    k.lathe([[0.4, 5.4], [0.31, 6.0], [0.13, 6.95]], { ...p(0xcfa670, 0.8), seg: 14, crease: 2 });
    k.lathe([[0.13, 6.95], [0, 7.45]], { ...p(0x2b2a2e, 0.5), seg: 10, crease: 2 });
    k.lathe([[0.43, -7.1], [0.45, -6.95], [0.42, -6.8], [0.45, -6.6], [0.43, -6.2]], { ...o, kind: OF.metal, color: BRASS, rough: 0.3, seg: 16, rot: side });
    k.lathe([[0, -7.85], [0.26, -7.8], [0.38, -7.6], [0.4, -7.1]], { ...p(0xb97a72, 0.9), seg: 14, crease: 2 });
  }); // prettier-ignore
}

function letter(k) {
  const X = 9.6,
    Z = 6,
    o = { kind: OF.paper, color: 0xe2cda3, rough: 0.95, phase: LETTER, exact: true },
    puff = (x, z) => 0.1 + 0.26 * (1 - (x / X) ** 4) * (1 - (z / Z) ** 4) + 0.02 * Math.sin(x * 0.8 + z);
  k.sheet((u, v) => {
      const x = lerp(-X, X, u),
        z = lerp(Z, -Z, v);
      return [x, puff(x, z), z];
    }, 16, 12, { ...o, t: (x, y, z) => onSheet('envelope', 0.5 + (x / X) * 0.498, 0.5 - (z / Z) * 0.498) }); // prettier-ignore
  for (const [a, b] of [[[-X, Z], [X, Z]], [[X, Z], [X, -Z]], [[X, -Z], [-X, -Z]], [[-X, -Z], [-X, Z]]]) // prettier-ignore
    k.sheet((u, v) => {
      const x = lerp(a[0], b[0], u),
        z = lerp(a[1], b[1], u);
      return [x, lerp(0, puff(x, z), v), z];
    }, 8, 1, { ...o, ao: () => 0.6 }); // prettier-ignore
}

function pins(k) {
  for (const [id, x, z, turn, tilt] of [
    ['hat', -2.1, 0.5, 0.35, 0.1],
    ['wheel', 0.95, -0.75, -0.5, -0.12],
    ['magpie', 2.9, 1.5, 0.15, 0.09],
  ])
    k.at([x, 0.3, z], [tilt, turn, tilt * 0.5], () => {
      const R = 1.42;
      k.lathe([[0.1, -0.2], [1.2, -0.12], [R, 0], [R + 0.03, 0.1], [R - 0.03, 0.17], [R - 0.12, 0.17], [R - 0.14, 0.13]], { kind: OF.metal, color: GOLDEN, rough: 0.2, phase: PINS, seg: 30, crease: 0.9, ao: (px, py) => lerp(0.35, 1, smoothstep(-0.1, 0.08, py)) }); // prettier-ignore
      k.sheet((u, v) => {
          const r = (R - 0.13) * (1 - v);
          return [Math.cos(u * TAU) * r, 0.13 + 0.05 * (1 - (r / R) ** 2), -Math.sin(u * TAU) * r];
        }, 26, 3, { kind: OF.enamel, color: 0xffffff, rough: 0.4, phase: PINS, exact: true, g: () => [0, 0], t: (px, py, pz) => onSheet(id, 0.5 + (px / R) * 0.46, 0.5 - (pz / R) * 0.46) }); // prettier-ignore
    });
}

function stub(k) {
  const X = 3.75,
    Z = 2.1,
    curl = (x, z) => 0.05 + 0.34 * smoothstep(0.35, 1, x / X) ** 2 + 0.16 * smoothstep(0.5, 1, -x / X) + 0.02 * Math.sin(z * 2);
  k.sheet((u, v) => {
      const x = lerp(-X, X, u),
        z = lerp(Z, -Z, v),
        tooth = u < 0.01 ? 0.07 * Math.sin(v * 60) : 0; // torn off along the perforation
      return [x + tooth, curl(x, z), z];
    }, 18, 10, { exact: true, two: true, kind: OF.paper, color: 0xf0bd55, rough: 0.3, phase: STUB, t: (x, y, z) => onSheet('ticket', 0.5 + (x / X) * 0.494, 0.5 - (z / Z) * 0.494), ao: () => 1 }); // prettier-ignore
}

// ---- the steam of the coffee: one sheet that always faces the reader, because the room turns with the camera -----------------------
const STEAM_FS = /* glsl */ `
${GLSL_NOISE}
varying vec2 vU; uniform float uTime, uSteam; uniform vec3 uTone;
void main(){
  float y = vU.y, t = uTime*.16, wide = mix(.16, .44, y); vec2 q = vec2((vU.x - .5 + (vnoise(vec2(y*2.1 - t*1.3, 4.)) - .5)*.42*y)/wide, y);
  float a = vnoise(vec3(q.x*1.9 + sin(y*4. - t*2.)*.7, y*3.1 - t*3.4, t*.7)), b = vnoise(vec3(q.x*4.3, y*6.5 - t*5.2, t*1.1 + 7.)), w = smoothstep(.40, .82, a*.72 + b*.34);
  gl_FragColor = vec4(uTone, w*smoothstep(1., .25, abs(q.x))*smoothstep(0., .10, y)*pow(1. - y, 1.5)*.55*uSteam);
}`;

export function buildObjects(ctx, material) {
  const k = new RoomKit({ detail: 2, name: 'desk-things' });
  for (const thing of [mug, lariat, puck, book, letter, pins, stub]) thing(k);
  const mesh = new Mesh(k.build(), material);
  mesh.name = 'desk-things';
  mesh.position.y = DESK;
  mesh.frustumCulled = false;
  ctx.roomFrame.add(mesh);
  madeOf(material, mesh);
  const u = { uTime: ctx.u.uTime, uSteam: { value: 1 }, uTone: { value: new Vector4(0.1, 0.1, 0.1, 0) } },
    steam = new Mesh(
      new PlaneGeometry(11, 15).translate(0, 7.5, 0),
      new ShaderMaterial({
        name: 'steam',
        uniforms: u,
        transparent: true,
        depthWrite: false,
        fragmentShader: STEAM_FS.replace('uniform vec3 uTone', 'uniform vec4 uTone').replace('vec4(uTone,', 'vec4(uTone.rgb,'),
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      }),
    );
  steam.name = 'steam';
  steam.renderOrder = 7;
  ctx.roomFrame.add(steam);
  const set = (i, x, z, turn, s = 1) => places.value[i].set(x, z, turn, s);
  let given = false,
    wide = 1;
  const lay = () => set(STUB, lerp(5.2, -3.4, wide), lerp(22.4, 19.6, wide), lerp(-0.25, 0.3, wide), given ? 1 : 0);
  return {
    mesh,
    steam,
    /** Wide screens show the sides of the desk, tall ones its front. */
    fit(aspect) {
      const w = (wide = smoothstep(0.62, 1.45, aspect));
      set(MUG, lerp(13.2, 23.6, w), lerp(-18, -13, w), lerp(-0.5, -0.62, w));
      set(COIL, lerp(-15.5, -25.5, w), lerp(-19, -10.5, w), lerp(0.2, -0.35, w));
      set(PUCK, lerp(16.8, 20.8, w), lerp(-3.5, 11.6, w), lerp(0.35, -0.28, w));
      set(BOOK, lerp(-10.6, -20.5, w), lerp(22.5, 8.6, w), lerp(0.24, 0.42, w));
      set(LETTER, lerp(-22, -31, w), lerp(6, 15, w), lerp(0.9, 0.95, w), clamp(w * 4));
      set(PINS, lerp(4.6, -7.4, w), lerp(16.8, 14.6, w), lerp(-0.2, 0.25, w));
      lay();
      const m = places.value[MUG];
      steam.position.set(m.x, DESK + 7.8, m.y);
    },
    /** From straight below, the desk is out of the way. */
    show(on) {
      mesh.visible = steam.visible = on;
    },
    /** The golden stub that a week of visits brings. */
    ticket(on) {
      given = on;
      lay();
    },
    update() {
      const a = look.uWindowCol.value,
        b = look.uLampCol.value,
        l = look.uLampK.value;
      u.uTone.value.set(0.02 + a.r * 0.3 + b.r * l * 0.16, 0.02 + a.g * 0.3 + b.g * l * 0.16, 0.022 + a.b * 0.3 + b.b * l * 0.16, 0);
      u.uSteam.value = ctx.calm ? 0.5 : 1;
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.removeFromParent();
      steam.geometry.dispose();
      steam.material.dispose();
      steam.removeFromParent();
    },
  };
}
