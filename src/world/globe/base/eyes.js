import { Mesh, BufferGeometry, BufferAttribute, SphereGeometry, ShaderMaterial, Vector3, DynamicDrawUsage } from 'three';
import { GLSL_SHADE, look } from './shade.js';
import { bodyAt, bodyS, LID } from './profile.js';
import { EYE } from './lacquer.js';
import { clamp, smoothstep, lerp } from '../../../core/random.js';

// Tsukumogami: a tool that has served for a hundred years may wake and look around. Two swellings rise in the lacquer beside
// the plaque, split into lids with a red edge, and old, friendly eyes look for whoever is shaking them.
// The lids are real surfaces that carry the maki-e pattern with them; they are only shaped and drawn while awake.
const RX = 1.1,
  RY = 0.84,
  HIGH = 0.33,
  SLIT = 0.74; // half size of the swelling, its height, half width of the opening
const BALL = 1.05,
  SUNK = 0.8,
  TURN = 0.46; // radius of the eyeball, how deep its centre lies, how far it turns
const NU = 34,
  NV = 11,
  LIP = 2,
  ROWS = NV + LIP;
const R0 = bodyAt(EYE.y).r;

const dome = (x, y) => {
  const q = 1 - (x / RX) ** 2 - (y / RY) ** 2;
  return q > 0 ? HIGH * q ** 1.5 : 0;
};
const ball = (x, y) => Math.sqrt(Math.max(0, BALL * BALL - x * x - y * y)) - SUNK;

const BALL_FS = /* glsl */ `
${GLSL_SHADE}
varying vec3 vP, vN, vL; uniform vec4 uLid; // world heights of the lids over this eye, how awake, side
void main(){
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN), l = normalize(vL); float a = atan(l.y, l.x), r = acos(clamp(l.z, -1., 1.));
  float n = vnoise(vec3(l.xy*5., 2.)), fib = vnoise(vec3(a*9., r*5., 4.))*.6 + vnoise(vec3(a*23., r*9., 7.))*.4, px = fwidth(r) + 1e-4;
  // ivory, a little yellow with age, with a few fine veins toward the corners
  vec3 c = mix(vec3(.66,.60,.47), vec3(.50,.33,.20), smoothstep(.40,.95, r + n*.25)*.8);
  float vein = smoothstep(.035, 0., abs(vnoise(vec3(a*4., r*7., 1.)) - .5))*smoothstep(.42,.75,r); c = mix(c, vec3(.42,.10,.06), vein*.35);
  float iris = .335, in_ = smoothstep(iris + px, iris - px, r), pup = .125 + .01*sin(uTime*.9);
  vec3 g = mix(vec3(.62,.33,.075), vec3(1.,.74,.28), fib) * mix(.55, 1.25, smoothstep(pup, iris*.8, r)); g = mix(g, vec3(.16,.065,.018), smoothstep(iris*.80, iris*1.0, r)*.9);
  { vec3 w = worley(vec3(l.xy*26., 3.)); g *= .86 + .34*w.z - .25*smoothstep(.07,.0,w.y-w.x); } // laid in small pieces of leaf
  Coat m = Coat(mix(c, g, in_), in_*.55, .42, N, 1., 1.);
  m.base = mix(m.base, vec3(.003), smoothstep(pup + px, pup - px, r)); m.metal *= smoothstep(pup - px, pup + px, r);
  m.n = normalize(N + (fib - .5)*.12*in_*vec3(cos(a), sin(a), 0.));
  float shade = smoothstep(-.02, .24, uLid.x - vP.y) * smoothstep(-.03, .12, vP.y - uLid.y); // the lids throw a shadow
  m.ao = mix(.16, 1., shade);
  vec3 col = shadeCoat(m, vP, N, V);
  vec3 rt = normalize(cross(vec3(0.,1.,0.), V)), up = cross(V, rt); // the window, seen in a wet eye
  vec2 w = vec2(dot(N, rt) + .20, dot(N, up) - .24); vec2 ws = abs(w) - vec2(.050,.072); float spot = smoothstep(.020, -.012, length(max(ws, 0.)) + min(max(ws.x, ws.y), 0.) - .018)*smoothstep(.002,.010,abs(w.x));
  col += (uWindowCol*1.3 + .12) * spot * mix(.25, 1., shade) + uLampCol*.35*smoothstep(.055,.02,length(vec2(dot(N, rt) - .22, dot(N, up) + .17)))*shade;
  col += GOLD * in_ * uLid.z * (.05 + .09*fib) * smoothstep(pup, pup + .05, r) * shade; // a warm light behind the iris: it is awake
  gl_FragColor = vec4(col, 1.);
}`;

/** @param {() => void} onFound called at the moment they have found the visitor */
export function buildEyes(ctx, lacquer, onFound = () => {}) {
  const per = (NU + 1) * (ROWS + 1),
    count = per * 4,
    pos = new Float32Array(count * 3),
    nor = new Float32Array(count * 3),
    uv = new Float32Array(count * 2),
    part = new Float32Array(count * 4),
    idx = [];
  const eyes = [-1, 1].map((side) => ({ side, a: side * EYE.a }));
  for (let e = 0; e < 2; e++)
    for (let lid = 0; lid < 2; lid++) {
      const o = (e * 2 + lid) * per;
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < NU; i++) {
          const a = o + j * (NU + 1) + i,
            b = a + 1,
            c = a + NU + 1,
            d = c + 1;
          if (lid) idx.push(a, b, d, a, d, c);
          else idx.push(a, c, d, a, d, b);
        }
    }
  const g = new BufferGeometry();
  for (const [k, a, n] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['uv', uv, 2],
    ['aPart', part, 4],
  ]) {
    const b = new BufferAttribute(a, n);
    b.setUsage(DynamicDrawUsage);
    g.setAttribute(k, b);
  }
  g.setIndex(idx);
  const lids = new Mesh(g, lacquer.mat);
  lids.name = 'lids';
  lids.visible = false;
  lids.frustumCulled = false;
  ctx.room.add(lids);

  // the closed line hangs a little: asleep, content
  const slit = (x) => {
    const t = clamp(1 - (x / SLIT) ** 2);
    return -0.1 - 0.075 * t;
  };
  const upper = (x, o) => slit(x) + o * 0.47 * clamp(1 - (x / SLIT) ** 2) ** 0.72;
  const lower = (x, o) => slit(x) - o * 0.15 * clamp(1 - (x / SLIT) ** 2) ** 0.9;
  /** Shape both pairs of lids. rise 0..1, open 0..1 */
  function shape(rise, open) {
    for (let e = 0; e < 2; e++)
      for (let lid = 0; lid < 2; lid++) {
        const { a: a0 } = eyes[e],
          o = (e * 2 + lid) * per,
          top = lid === 0;
        for (let i = 0; i <= NU; i++) {
          const s = (i / NU) * 2 - 1,
            x = Math.sin(s * Math.PI * 0.5) * RX,
            b = RY * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2)),
            edge = top ? upper(x, open) : lower(x, open),
            shut = slit(x),
            out = top ? b : -b,
            lo = Math.min(Math.abs(shut), b) * Math.sign(shut || 1);
          for (let j = 0; j <= ROWS; j++) {
            const v = Math.min(1, j / NV),
              k = o + j * (NU + 1) + i,
              rest = lerp(out, lo, v),
              y = b < 0.02 ? out * (1 - v) : lerp(out, clamp(edge, -b, b), v);
            let h = dome(x, y);
            if (j > NV) h = Math.min(h, j === NV + 1 ? h - 0.022 : Math.max(-0.02, ball(x, y) + 0.004)); // the edge of the lid turns inward to the eye
            const Y = EYE.y + y,
              r = bodyAt(Y).r + 0.003 + Math.max(j > NV ? -0.02 : 0, h * rise),
              th = a0 + x / R0;
            pos[k * 3] = Math.sin(th) * r;
            pos[k * 3 + 1] = Y;
            pos[k * 3 + 2] = Math.cos(th) * r;
            uv[k * 2] = th;
            uv[k * 2 + 1] = bodyS(EYE.y + rest); // the pattern belongs to the lid and folds away with it
            part[k * 4] = LID;
            part[k * 4 + 1] =
              (j >= NV ? (j === NV ? 0.85 : 1.6) * smoothstep(0, 0.4, rise) : j === NV - 1 ? 0.25 * rise : 0) *
              smoothstep(SLIT + 0.14, SLIT + 0.01, Math.abs(x));
            part[k * 4 + 2] = j > NV ? 0.45 : 1;
            part[k * 4 + 3] = 9;
          }
        }
        // normals from the shape itself
        for (let j = 0; j <= ROWS; j++)
          for (let i = 0; i <= NU; i++) {
            const k = o + j * (NU + 1) + i,
              l = o + j * (NU + 1) + Math.max(0, i - 1),
              m = o + j * (NU + 1) + Math.min(NU, i + 1),
              p = o + Math.max(0, j - 1) * (NU + 1) + i,
              q = o + Math.min(j > NV ? ROWS : NV, j + 1) * (NU + 1) + i;
            const ux = pos[m * 3] - pos[l * 3],
              uy = pos[m * 3 + 1] - pos[l * 3 + 1],
              uz = pos[m * 3 + 2] - pos[l * 3 + 2];
            let vx = pos[p * 3] - pos[q * 3],
              vy = pos[p * 3 + 1] - pos[q * 3 + 1],
              vz = pos[p * 3 + 2] - pos[q * 3 + 2];
            if (!top) {
              vx = -vx;
              vy = -vy;
              vz = -vz;
            }
            let nx = uy * vz - uz * vy,
              ny = uz * vx - ux * vz,
              nz = ux * vy - uy * vx;
            const d = Math.hypot(nx, ny, nz),
              th = a0,
              sl = bodyAt(pos[k * 3 + 1]).slope;
            if (d < 1e-9) {
              nx = Math.sin(th);
              ny = -sl;
              nz = Math.cos(th);
            }
            const n = Math.hypot(nx, ny, nz);
            nor[k * 3] = nx / n;
            nor[k * 3 + 1] = ny / n;
            nor[k * 3 + 2] = nz / n;
          }
      }
    for (const k of ['position', 'normal', 'uv', 'aPart']) g.attributes[k].needsUpdate = true;
  }

  const sphere = new SphereGeometry(BALL, 48, 32),
    balls = eyes.map((e) => {
      const lid = { value: null },
        mat = new ShaderMaterial({
          name: 'eye',
          uniforms: {
            ...look,
            uTime: ctx.u.uTime,
            uNight: ctx.u.uNight,
            uLamp: ctx.u.uLamp,
            uHover: ctx.u.uHover,
            uHoverAmt: ctx.u.uHoverAmt,
            uLid: lid,
          },
          fragmentShader: BALL_FS,
          vertexShader:
            'varying vec3 vP, vN, vL; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; vN = mat3(modelMatrix)*normal; gl_Position = projectionMatrix*viewMatrix*w; }',
        });
      lid.value = lacquer.uniforms.uEyeLid.value;
      const m = new Mesh(sphere, mat);
      m.name = 'eye';
      m.visible = false;
      const r = R0 - SUNK;
      m.position.set(Math.sin(e.a) * r, EYE.y - 0.03, Math.cos(e.a) * r);
      ctx.room.add(m);
      return m;
    });

  // ---- waking
  let t = -1,
    done = null,
    job = null;
  const at = new Vector3(),
    aim = new Vector3(),
    out = new Vector3(),
    LENGTH = 10.6;
  const blink = (x, c, w) => 1 - Math.exp(-(((x - c) / w) ** 2) * 1.0); // a lid takes its time
  return {
    lids,
    balls,
    get awake() {
      return t >= 0;
    },
    wake() {
      if (job) return job;
      t = 0;
      lids.visible = true;
      for (const b of balls) b.visible = true;
      ctx.audio.play('creak', { at: [0, EYE.y, 10.4], rate: 0.8 });
      return (job = new Promise((r) => {
        done = r;
      }));
    },
    /** For tests: hold a moment of the scene. */
    pose(x) {
      t = x;
      lids.visible = true;
      for (const b of balls) b.visible = true;
      this.update(0);
    },
    update(dt) {
      if (t < 0) return;
      const before = t;
      t += dt;
      const u = lacquer.uniforms;
      if (before < 4.9 && t >= 4.9) onFound();
      if (before < 8.4 && t >= 8.4) ctx.audio.play('creak', { at: [0, EYE.y, 10.4], rate: 0.66, gain: 0.6 });
      const rise = smoothstep(0, 1.3, t) * smoothstep(LENGTH, LENGTH - 1.3, t),
        sleepy = smoothstep(1.1, 2.6, t) * 0.52 + smoothstep(4.1, 4.7, t) * 0.42; // half open while it searches, wide when it has found you
      const open = clamp(sleepy * blink(t, 5.7, 0.26) * blink(t, 7.3, 0.34) * smoothstep(9.3, 8.1, t), 0, 1);
      u.uWake.value = rise;
      shape(rise, open);
      u.uEyeLid.value.set(EYE.y + upper(0, open), EYE.y + lower(0, open), smoothstep(1.3, 3, t) * smoothstep(9.3, 8.4, t), 0);
      const found = smoothstep(3.7, 4.5, t),
        roam = ctx.calm ? 0 : 1 - found;
      for (let i = 0; i < 2; i++) {
        const b = balls[i],
          a = eyes[i].a;
        b.scale.setScalar(Math.max(0.02, 0.76 + 0.24 * rise));
        out.set(Math.sin(a), 0, Math.cos(a));
        at.copy(ctx.camera.position).sub(b.position).normalize();
        const facing = at.dot(out);
        if (facing < Math.cos(TURN))
          at.addScaledVector(out, -facing).normalize().multiplyScalar(Math.sin(TURN)).addScaledVector(out, Math.cos(TURN)); // no eye turns into its own corner
        const swing = Math.sin(smoothstep(2.2, 2.7, t) * 1.5 - smoothstep(3.1, 3.6, t) * 3) * 0.55;
        aim
          .copy(out)
          .lerp(at, found * 0.94)
          .normalize();
        aim.x += Math.cos(a) * swing * roam;
        aim.z -= Math.sin(a) * swing * roam;
        aim.y += roam * 0.1 * Math.sin(t * 1.7) - 0.1 * (1 - smoothstep(1.2, 2.4, t));
        b.lookAt(aim.add(b.position));
        b.updateMatrixWorld();
      }
      if (t >= LENGTH) {
        t = -1;
        u.uWake.value = 0;
        lids.visible = false;
        for (const b of balls) b.visible = false;
        const r = done;
        job = done = null;
        r?.();
      }
    },
    dispose() {
      g.dispose();
      sphere.dispose();
      lids.removeFromParent();
      for (const b of balls) {
        b.material.dispose();
        b.removeFromParent();
      }
    },
  };
}
