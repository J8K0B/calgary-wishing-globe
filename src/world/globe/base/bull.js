import { BufferAttribute, BufferGeometry, Euler, Matrix4, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { Clay } from '../../../core/clay.js';
import { rng, clamp, smoothstep, lerp } from '../../../core/random.js';
import { GLSL_NOISE } from '../../../core/glsl.js';
import { OF, BRASS, GOLDEN, parts, work } from './stuff.js';
import { LEAN, dome, onBuckle } from './buckle.js';
import { look } from './shade.js';

// The bull on the buckle. He is brass and asleep. When the globe has been shaken a hundred times he opens his eyes, looks about, finds whoever it was, snorts twice,
// shakes his head and goes back to being brass. All of it takes ten seconds.
//
// He is one piece with the buckle; what moves of him are numbered parts of that mesh (`parts` in stuff.js).
export const PART = { still: 0, head: 1, lids: [2, 3], ears: [4, 5], pin: 6, small: 7 };
const AT = 0.72, //                      where on the buckle his neck comes out
  SIZE = 1.16;
const NECK = [0, 0.08, 0.02],
  EYE = [0.184, 0.074, 0.338],
  EAR = [0.215, 0.215, 0.15],
  NOSE = [0.095, -0.262, 0.58],
  BALL = 0.058, //                        his eyes are almonds: BALL high, ALMOND times as long, turned outward, their outer corners lower
  ALMOND = 1.5,
  OUT = 0.5,
  SLANT = -0.16;

const HOME = new Matrix4()
    .makeTranslation(...onBuckle(0, AT, dome(0, AT) - 0.02))
    .multiply(new Matrix4().makeRotationX(LEAN))
    .multiply(new Matrix4().makeScale(SIZE, SIZE, SIZE)),
  AWAY = HOME.clone().invert();

function skull() {
  const c = new Clay({ blend: 0.06 }),
    both = (fn) => [-1, 1].forEach(fn);
  c.ball([0, 0.04, 0.02], 0.29, { scale: [1.06, 1, 0.7] })
    .ball([0, 0.215, 0.185], 0.245, { scale: [1.1, 0.84, 0.82] })
    .limb([
      [0, 0.15, 0.26, 0.215],
      [0, -0.06, 0.335, 0.176],
      [0, -0.21, 0.385, 0.158],
    ]) // prettier-ignore
    .ball([0, -0.272, 0.425], 0.18, { scale: [1.2, 0.74, 0.82], blend: 0.05 })
    .ball([0, -0.38, 0.365], 0.1, { scale: [1.3, 0.64, 1], blend: 0.035 });
  both((s) => {
    c.ball([s * 0.165, -0.02, 0.185], 0.125, { blend: 0.1 });
    c.limb([[s * 0.08, 0.15, 0.435, 0.03], [s * 0.17, 0.168, 0.4, 0.05], [s * 0.262, 0.112, 0.275, 0.042]], { blend: 0.035 }); // prettier-ignore
    c.limb([[s * 0.105, 0.0, 0.405, 0.03], [s * 0.185, -0.016, 0.365, 0.04], [s * 0.255, 0.025, 0.262, 0.034]], { blend: 0.045 }); // prettier-ignore
    c.ball([s * EYE[0], EYE[1], EYE[2]], BALL * 1.24, {
      scale: [ALMOND * 0.96, 1, 1],
      rot: [0, s * OUT, s * SLANT],
      cut: true,
      blend: 0.034,
    });
    c.limb([[s * 0.036, -0.222, 0.555, 0.024], [s * 0.1, -0.2, 0.555, 0.03], [s * 0.162, -0.242, 0.515, 0.03], [s * 0.155, -0.292, 0.525, 0.022]], { blend: 0.026 }); // prettier-ignore
    c.ball([s * NOSE[0], NOSE[1], NOSE[2]], 0.045, { scale: [1.12, 0.78, 1.2], rot: [0, 0, s * 0.5], cut: true, blend: 0.02 });
    c.limb([[0, -0.34, 0.6, 0.02], [s * 0.09, -0.345, 0.572, 0.02], [s * 0.17, -0.318, 0.505, 0.016]], { cut: true, blend: 0.016 }); // prettier-ignore
  });
  // A mop of short curls between the horns, laid on like shingles, the lowest first
  const bald = c.list.slice(),
    lie = (x, y, w) => {
      let z = 0.7;
      const all = c.list;
      c.list = bald;
      while (z > 0 && c.dist(x, y, z) > 0) z -= 0.008;
      c.list = all;
      return [x, y, z + w * 0.12, w];
    };
  for (const [y, n, wide, drop] of [
    [0.265, 4, 0.115, 0.075],
    [0.325, 5, 0.155, 0.08],
    [0.385, 4, 0.125, 0.07],
  ])
    // prettier-ignore
    for (let i = 0; i < n; i++) {
      const x = ((i / (n - 1)) * 2 - 1) * wide,
        way = x < 0 || (x === 0 && y > 0.3) ? -1 : 1,
        w = 0.036;
      c.limb([lie(x * 0.92, y, w), lie(x + way * 0.012, y - drop * 0.6, w * 1.08), lie(x - way * 0.014, y - drop, w * 0.86)], { blend: 0.008 });
    }
  return c;
}
const SHUT = 0.72, // how far below the middle a sleeping lid reaches, radians
  SET = [-1, 1].map((s) => new Matrix4().makeRotationFromEuler(new Euler(0, s * OUT, s * SLANT))),
  UNSET = SET.map((m) => m.clone().invert());
const ear = () => {
  const c = new Clay({ blend: 0.03 });
  c.limb([
    [-0.02, 0, 0, 0.038],
    [0.06, 0, 0, 0.034],
  ]) // prettier-ignore
    .ball([0.15, -0.012, 0], 0.15, { scale: [1, 0.44, 0.34], rot: [0, 0, -0.12] })
    .ball([0.155, -0.012, 0.062], 0.118, { scale: [1, 0.36, 0.42], rot: [0, 0, -0.12], cut: true, blend: 0.015 });
  return c;
};
/** How much light a place gets, asked of the sculpture itself: how soon one leaves its neighbourhood going straight out. */
function sculpt(k, clay, cell, o, near = () => 1) {
  const { raw } = clay.mesh(cell),
    ao = [];
  for (let i = 0; i < raw.p.length; i += 3) {
    const [x, y, z, a, b, c] = [raw.p[i], raw.p[i + 1], raw.p[i + 2], raw.n[i], raw.n[i + 1], raw.n[i + 2]];
    let s = 0;
    for (const [d, w] of [[0.03, 0.25], [0.08, 0.35], [0.16, 0.4]]) s += w * clamp(clay.dist(x + a * d, y + b * d, z + c * d) / d); // prettier-ignore
    ao.push(smoothstep(0.2, 0.98, s) ** 1.9 * near(x, y, z));
  }
  const z = (i) => raw.p[i * 3 + 2],
    seen = [];
  for (let i = 0; i < raw.i.length; i += 3)
    if (Math.max(z(raw.i[i]), z(raw.i[i + 1]), z(raw.i[i + 2])) > 0) seen.push(raw.i[i], raw.i[i + 1], raw.i[i + 2]); // the back of his neck is inside the buckle
  let n = 0;
  k.emit({ ...raw, i: seen }, { kind: OF.metal, color: BRASS, rough: 0.27, ...o, ao: () => ao[n++] });
}

/** He is built into the buckle's own mesh. */
export function buildBull(k) {
  k.matrix(HOME, () => {
    sculpt(k, skull(), 0.027, { phase: PART.head }, (x, y, z) => 0.2 + 0.8 * smoothstep(0, 0.16, z));
    const horn = { kind: OF.metal, color: GOLDEN, rough: 0.19, phase: PART.head, seg: 9, steps: 16 },
      width = [0.07, 0.081, 0.071, 0.058, 0.041, 0.022, 0.006];
    for (const s of [-1, 1]) {
      const e = s < 0 ? 0 : 1;
      k.tube([[0.1, 0.315, 0.16], [0.35, 0.37, 0.15], [0.6, 0.365, 0.165], [0.83, 0.385, 0.2], [1.0, 0.475, 0.235], [1.09, 0.6, 0.255], [1.12, 0.69, 0.26]].map(([x, y, z]) => [s * x, y, z]), (t) => { // prettier-ignore
          const q = clamp(t) * 6,
            i = Math.min(5, Math.floor(q));
          return width[i] + (width[i + 1] - width[i]) * (q - i);
        },
        { ...horn, ao: (x) => 0.35 + 0.65 * smoothstep(0.12, 0.34, Math.abs(x)) },
      ); // prettier-ignore
      k.at([s * EAR[0], EAR[1], EAR[2]], [0.15, s * -0.35, 0], () =>
        k.at(
          [0, 0, 0],
          null,
          () => sculpt(k, ear(), 0.03, { phase: PART.ears[e], rough: 0.3 }, (x) => 0.4 + 0.6 * smoothstep(0, 0.09, x)),
          [s, 1, 1],
        ),
      );
      // The eye, and the lid that lies over it. Both are turned on the lathe round the long axis, so the lid slides over the eye like the shutter of a roll-top desk.
      k.at([s * EYE[0], EYE[1], EYE[2]], [0, s * OUT, s * SLANT], () => {
        const spindle = (u, a, R) => {
          const x = Math.sin((u - 0.5) * Math.PI);
          return [x * BALL * ALMOND, Math.sin(a) * R * (1 - x * x) ** 0.7, Math.cos(a) * R * (1 - x * x) ** 0.7];
        };
        k.sheet((u, v) => spindle(u, lerp(-1.7, 1.7, v), BALL), 14, 9, {
          exact: true,
          kind: OF.eye,
          phase: PART.head,
          g: () => [s, 0],
          t: (x, y) => [x / BALL, y / BALL],
        });
        k.sheet(
          (u, v) => {
            const lip = v < 0.02 ? 0.002 : v < 0.2 ? 0.0165 : 0.0105; // its edge is a little thicker: there are lashes in it
            return spindle(u, lerp(-SHUT, 1.5, v < 0.2 ? v * 0.55 : lerp(0.11, 1, (v - 0.2) / 0.8)), BALL + lip);
          },
          14,
          10,
          { exact: true, kind: OF.metal, color: BRASS, rough: 0.25, phase: PART.lids[e], ao: (x, y) => 0.5 + 0.5 * smoothstep(-BALL * 0.7, -BALL * 0.3, y) }, // prettier-ignore
        );
      });
    }
  });
}

// ---- breath -----------------------------------------------------------------------------------------------------------------------
const PUFF_VS = /* glsl */ `
attribute vec4 aWho; attribute vec3 aGo; uniform vec4 uFrom[2]; uniform vec3 uOut; uniform vec2 uAge; varying vec2 vU; varying vec2 vF;
void main(){
  float age = (aWho.y < .5 ? uAge.x : uAge.y) - aWho.z*.34, f = age/(1.25 + aWho.w*.7); vU = uv*2. - 1.; vF = vec2(f, aWho.w);
  vec3 from = uFrom[aWho.x < .5 ? 0 : 1].xyz, go = normalize(uOut + aGo*.42 + vec3(aWho.x < .5 ? -.30 : .30, -.05, 0.));
  vec4 v = viewMatrix*vec4(from + go*(1. - exp(-max(age, 0.)*3.4))*(.55 + .75*aWho.w) + vec3(0., age*age*.07, 0.), 1.);
  v.xy += vU*mix(.035, .30, 1. - exp(-max(age, 0.)*2.2))*(.7 + .6*aWho.w);
  gl_Position = f <= 0. || f >= 1. ? vec4(2., 2., 2., 1.) : projectionMatrix*v;
}`;
const PUFF_FS = /* glsl */ `
${GLSL_NOISE}
varying vec2 vU; varying vec2 vF; uniform vec3 uTone;
void main(){ float r = length(vU), n = vnoise(vec3(vU*1.7 + vF.y*31., vF.x*2.6)); float a = smoothstep(1., .15, r + (n - .5)*.9)*smoothstep(0., .07, vF.x)*pow(1. - vF.x, 1.6); gl_FragColor = vec4(uTone, a*.34); }`;

function buildPuffs(ctx) {
  const N = 9,
    r = rng('puffs'),
    pos = [],
    uv = [],
    who = [],
    go = [],
    idx = [];
  for (let s = 0; s < 2; s++)
    for (let e = 0; e < 2; e++)
      for (let i = 0; i < N; i++) {
        const o = pos.length / 3,
          w = [e, s, i / N, r()],
          g = [r.range(-1, 1), r.range(-1, 0.6), r.range(-1, 1)];
        for (const [x, y] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          // prettier-ignore
          pos.push(0, 0, 0);
          uv.push(x, y);
          who.push(...w);
          go.push(...g);
        }
        idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
  const g = new BufferGeometry(),
    put = (name, a, n) => g.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
  put('position', pos, 3);
  put('uv', uv, 2);
  put('aWho', who, 4);
  put('aGo', go, 3);
  g.setIndex(idx);
  const u = { uFrom: { value: [new Vector4(), new Vector4()] }, uOut: { value: new Vector3() }, uAge: { value: [-1, -1] }, uTone: { value: new Vector3() } },
    m = new Mesh(g, new ShaderMaterial({ name: 'snort', uniforms: u, vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false })); // prettier-ignore
  m.name = 'snort';
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 6; // before the glass, which he breathes against
  ctx.room.add(m);
  return { mesh: m, u };
}

/** @param {() => void} onFound called at the moment he has found the visitor */
export function wakingBull(ctx, onFound = () => {}) {
  const LENGTH = 10.4,
    puffs = buildPuffs(ctx),
    gaze = work.uGaze.value,
    head = new Matrix4(),
    m = new Matrix4(),
    q = new Matrix4(),
    toHead = new Matrix4(),
    eye = new Vector3(),
    nose = new Vector3(),
    at = onBuckle(0, AT, 0.6);
  let t = -1,
    done = null,
    job = null,
    flick = -1,
    which = 0,
    yaw = 0,
    pitch = 0;
  const bump = (x, a, b) => smoothstep(a, a + (b - a) * 0.35, x) * smoothstep(b, a + (b - a) * 0.45, x),
    blink = (x, c) => 1 - Math.exp(-(((x - c) / 0.13) ** 2));

  /** Set all his parts. Angles in his own frame: turn left and right, nod (down is positive), tilt; lids 0 closed .. 1 wide; ears: how far each hangs. */
  function pose(turn, nod, tilt, lids, earL, earR) {
    head
      .makeTranslation(NECK[0], NECK[1], NECK[2])
      .multiply(m.makeRotationY(turn))
      .multiply(m.makeRotationX(nod))
      .multiply(m.makeRotationZ(tilt))
      .multiply(m.makeTranslation(-NECK[0], -NECK[1], -NECK[2]));
    parts.value[PART.head].multiplyMatrices(HOME, head).multiply(AWAY);
    for (let e = 0; e < 2; e++) {
      const s = e ? 1 : -1,
        ang = -lids * 1.55; // open, it has slipped back under the brow
      q.copy(head)
        .multiply(m.makeTranslation(s * EYE[0], EYE[1], EYE[2]))
        .multiply(SET[e])
        .multiply(m.makeRotationX(ang))
        .multiply(UNSET[e])
        .multiply(m.makeTranslation(-s * EYE[0], -EYE[1], -EYE[2]));
      parts.value[PART.lids[e]].multiplyMatrices(HOME, q).multiply(AWAY);
      q.copy(head)
        .multiply(m.makeTranslation(s * EAR[0], EAR[1], EAR[2]))
        .multiply(m.makeRotationZ(-s * (e ? earR : earL)))
        .multiply(m.makeTranslation(-s * EAR[0], -EAR[1], -EAR[2]));
      parts.value[PART.ears[e]].multiplyMatrices(HOME, q).multiply(AWAY);
    }
  }
  const REST = [0, 0.05, 0, 0, 0.24, 0.24];
  pose(...REST);

  function act(dt) {
    const calm = ctx.calm ? 0.35 : 1,
      awake = smoothstep(0.4, 1.4, t) * smoothstep(LENGTH - 0.5, LENGTH - 1.7, t),
      found = smoothstep(2.7, 3.3, t);
    // where he looks: first left, then right, then at you
    toHead.multiplyMatrices(HOME, head).invert();
    eye.copy(ctx.camera.position).applyMatrix4(toHead);
    const l = eye.length() || 1,
      gx = clamp((eye.x / l) * 1.15, -0.3, 0.3),
      gy = clamp((eye.y / l) * 1.1, -0.2, 0.24),
      roam = -0.3 * bump(t, 1.2, 2.2) + 0.32 * bump(t, 1.95, 2.95);
    gaze.x += (roam * (1 - found) + gx * found - gaze.x) * (1 - Math.exp(-dt * 14));
    gaze.y += (gy * found - gaze.y) * (1 - Math.exp(-dt * 14));
    // the camera in the frame of the buckle: he turns his head after his eyes
    eye.copy(ctx.camera.position).applyMatrix4(AWAY);
    const toYou = clamp(Math.atan2(eye.x, Math.max(1, eye.z)), -0.34, 0.34) * 0.8,
      up = clamp(Math.atan2(eye.y, Math.max(1, Math.hypot(eye.x, eye.z))), -0.2, 0.22) * 0.7,
      back = smoothstep(LENGTH - 0.6, LENGTH - 2, t),
      wantYaw = (roam * 0.55 * (1 - found) + toYou * found) * back * calm,
      wantPitch = (REST[1] * (1 - found) - up * found) * back + REST[1] * (1 - back);
    yaw += (wantYaw - yaw) * (1 - Math.exp(-dt * 5));
    pitch += (wantPitch - pitch) * (1 - Math.exp(-dt * 5));
    // two snorts: he draws breath, his head goes up; he lets it go, and down it comes
    let nod = 0;
    for (const s of SNORTS) nod += -0.13 * bump(t, s - 0.55, s + 0.1) + 0.17 * bump(t, s - 0.03, s + 0.6);
    // and he shakes it off
    const w = t - 6.7,
      shake = w > 0 && w < 1.7 ? Math.sin(w * 15.5) * Math.sin((w / 1.7) * Math.PI) ** 1.2 : 0,
      lag = w > 0.06 && w < 1.8 ? Math.sin((w - 0.1) * 15.5) * Math.sin(clamp((w - 0.06) / 1.74) * Math.PI) ** 1.2 : 0;
    const lids = clamp(
      (smoothstep(0.35, 1.3, t) * 0.5 + smoothstep(2.75, 3.1, t) * 0.44) * blink(t, 3.75) * blink(t, 5.7) * (1 - 0.75 * bump(t, 6.6, 8.5)) * smoothstep(LENGTH - 0.7, LENGTH - 2, t),
    ); // prettier-ignore
    const prick = -0.34 * smoothstep(2.7, 3, t) * smoothstep(9, 8, t);
    pose(
      yaw + shake * 0.12 * calm,
      pitch + nod * calm,
      shake * 0.34 * calm,
      lids,
      0.24 + prick + lag * 0.6 * calm,
      0.24 + prick - lag * 0.6 * calm,
    );
    gaze.z = lids;
    gaze.w = awake;
    // his breath
    const { u, mesh } = puffs;
    for (let e = 0; e < 2; e++) {
      nose.set((e ? 1 : -1) * NOSE[0], NOSE[1], NOSE[2] + 0.02).applyMatrix4(q.multiplyMatrices(HOME, head));
      if (t < SNORTS[1] + 0.1) u.uFrom.value[e].set(nose.x, nose.y, nose.z, 0);
    }
    u.uOut.value.set(yaw * 0.8, -0.34, 1).normalize();
    u.uAge.value[0] = t - SNORTS[0];
    u.uAge.value[1] = t - SNORTS[1];
    const a = look.uWindowCol.value,
      b = look.uLampCol.value,
      k = look.uLampK.value;
    u.uTone.value.set(0.05 + a.r * 0.3 + b.r * k * 0.2, 0.05 + a.g * 0.3 + b.g * k * 0.2, 0.055 + a.b * 0.3 + b.b * k * 0.2);
    mesh.visible = t > SNORTS[0] && t < SNORTS[1] + 2.4;
  }
  const SNORTS = [4.45, 5.35];
  const past = (when, before) => before < when && t >= when;
  return {
    get awake() {
      return t >= 0;
    },
    wake() {
      if (job) return job;
      t = 0;
      flick = -1;
      ctx.audio.play('creak', { at, rate: 1.15, gain: 0.7 });
      return (job = new Promise((r) => {
        done = r;
      }));
    },
    /** An ear, when somebody touches him in his sleep. */
    twitch() {
      if (t >= 0 || flick >= 0) return;
      flick = 0;
      which = 1 - which;
    },
    /** For tests: hold a moment of the scene. */
    pose(x) {
      t = Math.max(0, x - 0.5);
      for (let i = 0; i < 25; i++) {
        t += 0.02;
        act(0.02);
      }
      t = -1;
    },
    update(dt) {
      if (t < 0) {
        if (flick < 0) return;
        flick += dt;
        const e = Math.sin(Math.min(1, flick / 0.55) * Math.PI * 3) * Math.max(0, 1 - flick / 0.55) * (ctx.calm ? 0.2 : 0.55);
        pose(REST[0], REST[1], REST[2], 0, REST[4] + (which ? 0 : e), REST[5] + (which ? e : 0));
        if (flick > 0.55) {
          flick = -1;
          pose(...REST);
        }
        return;
      }
      const before = t;
      t += dt;
      if (past(3.35, before)) onFound();
      for (const s of SNORTS) if (past(s - 0.08, before)) ctx.audio.play('bull.snort', { at, rate: s === SNORTS[0] ? 1 : 0.93 });
      if (past(LENGTH - 1.2, before)) ctx.audio.play('creak', { at, rate: 0.9, gain: 0.4 });
      if (t < LENGTH) return act(dt);
      t = -1;
      yaw = pitch = 0;
      gaze.set(0, 0, 0, 0);
      pose(...REST);
      puffs.mesh.visible = false;
      const r = done;
      job = done = null;
      r?.();
    },
    dispose() {
      puffs.mesh.geometry.dispose();
      puffs.mesh.material.dispose();
      puffs.mesh.removeFromParent();
    },
  };
}
