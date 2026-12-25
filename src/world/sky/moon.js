import {
  Mesh,
  ShaderMaterial,
  BufferGeometry,
  BufferAttribute,
  Vector2,
  Vector3,
  Vector4,
  Color,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three';
import { LAYER } from '../../core/layers.js';
import { GLSL_NOISE } from '../../core/glsl.js';
import { clamp, smoothstep, lerp, damp } from '../../core/random.js';
import { AT } from './hours.js';
import { GLSL_CLOUDS } from './clouds.glsl.js';

// The moon: a disc of the true phase, with the seas where they really are and turned with its own north. Whoever comes close sees the craters, brought up
// by a lamp from the side.
export const RADIUS = 0.62,
  ORBIT = 9.03; // size of the moon; its distance from the centre of the globe

// The seas are soft capsules on the disc, in the moon's own axes: [ax, ay, bx, by, ra, rb]
const SEAS = [
  [-0.58, 0.48, -0.8, 0.08, 0.17, 0.2], // Ocean of Storms
  [-0.74, 0.0, -0.48, 0.1, 0.15, 0.16],
  [-0.33, 0.55, -0.13, 0.57, 0.235, 0.215], // Rains
  [0.23, 0.46, 0.3, 0.45, 0.16, 0.16], // Serenity
  [0.41, 0.19, 0.6, 0.1, 0.18, 0.17], // Tranquillity
  [0.06, 0.23, 0.12, 0.21, 0.06, 0.06], // Vapours
  [0.74, -0.03, 0.77, -0.2, 0.12, 0.115], // Fecundity
  [0.55, -0.23, 0.56, -0.28, 0.085, 0.08], // Nectar
  [-0.28, 0.8, 0.22, 0.835, 0.034, 0.034], // Cold
  [-0.36, -0.16, -0.4, -0.2, 0.08, 0.07],
  [-0.46, 0.1, -0.34, 0.07, 0.1, 0.09],
  [-0.3, 0.14, -0.28, 0.13, 0.03, 0.03],
  [-0.14, -0.3, -0.18, -0.34, 0.07, 0.06], // Clouds
  [-0.26, -0.36, -0.2, -0.3, 0.12, 0.11],
  [-0.57, -0.41, -0.56, -0.42, 0.1, 0.1], // Moisture
  [0.82, 0.29, 0.83, 0.29, 0.078, 0.076], // Crises
];
const N = SEAS.length;

/** A square grid pulled onto the disc: even triangles, no pole in the middle of the face. */
function face(n) {
  const p = [],
    ix = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1,
        v = (j / n) * 2 - 1,
        x = u * Math.sqrt(1 - (v * v) / 2),
        y = v * Math.sqrt(1 - (u * u) / 2);
      p.push(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)));
      if (i < n && j < n) {
        const a = j * (n + 1) + i;
        ix.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(ix);
  return g;
}

export function makeMoon(ctx, S) {
  const { scene, u } = ctx,
    A = Array.from({ length: N }, () => new Vector4()),
    v = (value) => ({ value });
  const un = {
    uTime: u.uTime,
    uA: v(A),
    uB: v(SEAS.map((s) => new Vector4(s[4], s[5], 0, 0))),
    uL: v(new Vector3(0, 0, 1)),
    uNorth: v(new Vector2(0, 1)),
    uLit: v(new Color(1, 1, 1)),
    uAsh: v(new Color(0, 0, 0)),
    uVeil: v(new Color(0, 0, 0)),
    uAlpha: v(new Vector3(1, 1, 1)),
    uNear: v(0),
    uPulse: v(0),
    uCloud: S.uCloud,
    uCloudRun: S.uCloudRun,
    uLens: S.uLens,
    uRoof: S.uRoof,
  };
  const mat = new ShaderMaterial({
    name: 'moon',
    uniforms: un,
    transparent: true,
    depthWrite: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec3 vN, vV, vW;
      void main(){
        vec4 w = modelMatrix*vec4(position, 1.); vN = position; vW = w.xyz; // the matrix is a rotation and one scale: its transpose turns directions back
        vV = transpose(mat3(modelMatrix))*(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vV, vW; uniform vec2 uNorth; uniform vec4 uA[${N}], uB[${N}]; uniform vec3 uL, uLit, uAsh, uVeil, uAlpha; uniform float uNear, uPulse;
      const vec3 LAMP = vec3(-.600,.640,.480);
      ${GLSL_NOISE}
      ${GLSL_CLOUDS}
      vec2 sel(float x, float y){ return vec2(x*uNorth.y + y*uNorth.x, -x*uNorth.x + y*uNorth.y); } // moon's own axes -> face
      /** Sunlight on a dusty ball: as bright at the rim as in the middle when the sun stands behind you. */
      float sunlit(vec3 n, vec3 n0, float nv){ float nl = dot(n,uL), a = max(nl,0.); return mix(clamp(2.*a/(a+nv+1e-4),0.,1.35)*smoothstep(-.02,.10,dot(n0,uL)), a*1.12, .35); }
      /** A bowl with a raised rim; negative inside. */
      float bowl(float k){ return k < 1. ? -.9*(1.-k*k) + .55*smoothstep(.72,1.,k) : .55*exp(-(k-1.)*4.5); }
      float craters(vec2 p, float n, float seed){ // one crater in most cells of a grid
        vec2 g = floor(p*n), f = fract(p*n); float h = 0.;
        for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) { vec2 c = vec2(i,j), r = hash22(g + c + seed); float s = r.x*r.x*r.x*.40 + .065, l = length(f - c - .5 - (r - .5)*.7); if (r.y < .55) h += bowl(l/s)*s*step(l, s*2.2); }
        return h/n;
      }
      float ground(vec2 p){
        float h = 0.; vec2 c;
        c = p - sel(-.14,-.685); h += .050*bowl(length(c)/.044)*.55; c = p - sel(-.337,.165); h += .055*bowl(length(c)/.046)*.55; c = p - sel(-.61,.14); h += .03*bowl(length(c)/.024)*.5;
        c = p - sel(-.70,.40); h += .03*bowl(length(c)/.024)*.5; c = p - sel(.43,-.20); h += .05*bowl(length(c)/.045)*.5; c = p - sel(.86,-.15); h += .05*bowl(length(c)/.05)*.4;
        float crowd = .25 + .75*smoothstep(.35, .72, vnoise(p*2.1 + 8.)); // the highlands are pitted in some places and worn smooth in others
        return h*.55 + (craters(p + .37, 5.2, 3.)*.085 + craters(p - 1.3, 13., 17.)*.080)*crowd + .010*vnoise(p*4.1 + 9.);
      }
      void main(){
        vec2 p = vN.xy; float r2 = dot(p,p), mu = sqrt(max(1.-r2, 0.)); vec3 n0 = vec3(p, mu), n = n0, V = normalize(vV);
        vec2 q = p + vec2(vnoise(p*7.+3.)-.5 + .5*(vnoise(p*17.)-.5), vnoise(p*7.+31.)-.5 + .5*(vnoise(p*17.+9.)-.5))*.10; // shores are never smooth
        float sea = -1.;
        for (int i = 0; i < ${N}; i++) {
          vec4 a = uA[i], b = uB[i]; vec2 d = a.zw - a.xy, w = q - a.xy; float t = clamp(dot(w,d)/max(dot(d,d),1e-6), 0., 1.), r = mix(b.x, b.y, t);
          sea = max(sea, 1. - length(w - d*t)/max(r,1e-3));
        }
        float mare = smoothstep(-.10, .30, sea)*(.72 + .5*vnoise(p*5.+2.));
        // rays of Tycho and the bright young craters
        vec2 ty = p - sel(-.14,-.685); float a = atan(ty.y, ty.x), l = length(ty);
        float ray = exp(-l*2.4)*pow(.5+.5*sin(a*5. + 2.*vnoise(vec2(a*2.,3.))), 3.)*smoothstep(.03,.09,l) + exp(-l*l*700.);
        float young = exp(-dot(p-sel(-.337,.165), p-sel(-.337,.165))*420.) + .8*exp(-dot(p-sel(-.61,.14), p-sel(-.61,.14))*900.) + 1.1*exp(-dot(p-sel(-.70,.40), p-sel(-.70,.40))*1500.);
        float mottle = fbm(p*6.+5.)*.62 + vnoise(mat2(.8,.6,-.6,.8)*p*27.)*.26 + vnoise(mat2(.6,.8,-.8,.6)*p*61.)*.12;
        vec3 stone = vec3(1.,.94,.81)*(.86 + .20*mottle), basalt = vec3(.47,.535,.64)*(.92 + .2*mottle);
        basalt = mix(basalt, vec3(.215,.270,.400)*(.86 + .28*mottle), uNear*.35); stone = mix(stone, vec3(.86,.785,.655)*(.80 + .32*mottle), uNear*.85); // near by everything is deeper
        vec3 alb = mix(stone, basalt, clamp(mare*.92 - ray*.25, 0., 1.)) + ray*.12 + young*.18;
        float k = .8;
        if (uNear > .01) {
          float e = .005, g0 = ground(p); vec2 dg = vec2(ground(p + vec2(e,0.)) - g0, ground(p + vec2(0.,e)) - g0)/e + vec2(vnoise(mat2(.8,.6,-.6,.8)*p*39.) - .5, vnoise(mat2(.6,.8,-.8,.6)*p*43. + 20.) - .5)*.10;
          dg /= 1. + .40*dot(dg,dg); // no wall is steeper than dust can lie
          vec3 G = vec3(dg*1.7, 0.)*uNear; G -= n0*dot(G, n0); n = normalize(n0 - G);
          vec3 m = normalize(vec3(p*.74, sqrt(1. - .5476*r2)) - G); k = max(dot(m, LAMP), 0.)*1.10 + .06; // for the lamp the ball is a flatter one
        }
        float lit = sunlit(n, n0, max(dot(n, V), .05)), side = mix(1., .20 + .98*k, uNear);
        vec3 c = (alb*uLit*lit*side*mix(1., .92, uNear) + alb*uAsh + uVeil*(1. - .6*min(lit,1.)))*(1. + .35*uPulse); // the air of the night lies before the dark side too
        float shown = clamp(uAlpha.x + (1.-uAlpha.x)*smoothstep(0., .35, lit)*uAlpha.y, 0., 1.)*smoothstep(1., .975, sqrt(r2))*uAlpha.z; // by day only the lit part shows
        float veil = cloudCover(vW); shown *= 1. - .40*veil - .60*smoothstep(.72, 1., veil); // thin clouds pass before it like gauze; under the roof of a chinook it is gone
        gl_FragColor = vec4(c*shown, shown); if (shown < .004) discard;
      }`,
  });
  const mesh = new Mesh(face(26), mat);
  mesh.name = 'moon';
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = -25;
  mesh.layers.enable(LAYER.REFLECT);
  scene.add(mesh);

  const at = new Vector3(),
    n = new Vector3(),
    F = new Vector3(0, 0, 1),
    want = new Vector3(),
    right = new Vector3(),
    up = new Vector3(),
    Y = new Vector3(0, 1, 0);
  const north = [0, 1],
    lit = [1, 0];
  let sep = Math.PI,
    mAlt = 0,
    seen = 0,
    pulse = 0;

  /** The seas, turned with the moon's own north. */
  function turn() {
    const [s, c] = north;
    for (let i = 0; i < N; i++) {
      const a = SEAS[i];
      A[i].set(a[0] * c + a[1] * s, -a[0] * s + a[1] * c, a[2] * c + a[3] * s, -a[2] * s + a[3] * c);
    }
  }

  const touch = ctx.touch.add({
    id: 'moon',
    name: 'Moon',
    meaning: 'Tonight it has the shape it really has over Calgary.',
    at: [0, 0, 0],
    r: RADIUS,
    order: 90,
    // the whole face with some sky around it, in a tall picture or a wide one (the lens of core/camera/pose.js)
    focus: {
      get dist() {
        const a = ctx.camera.aspect || 1;
        return Math.min(2.3, RADIUS / (clamp(0.3 / a, 0.364, 0.56) * Math.min(0.9 * a, 0.84)) - RADIUS * 0.96);
      },
      az: 0,
      el: -0.5,
      front: 0.02,
    },
    enabled: () => mAlt > 1.5 && seen > 0.3,
    act() {
      pulse = 1;
      ctx.audio.play('musicbox.note', { at: touch.at, gain: 0.5, rate: 0.5 });
      if (ctx.camera.position.distanceTo(at) > 3.4) ctx.rig.flyTo({ at: [...touch.at], ...touch.focus, seconds: 3.2 });
    },
  });

  turn();
  return {
    orbit: ORBIT,
    mesh,
    touch,
    material: mat,
    set(st, V, dark, gloom, ov = 0) {
      mAlt = st.moon.alt * 57.29578;
      sep = lerp(st.moon.separation, Math.PI, smoothstep(0.965, 0.992, st.moon.illuminated));
      lit[0] = st.moon.lit[0];
      lit[1] = st.moon.lit[1];
      north[0] = st.moon.north[0];
      north[1] = st.moon.north[1];
      turn();
      n.copy(S.uMoonAt.value);
      at.copy(n).multiplyScalar(ORBIT);
      const f = ORBIT - RADIUS * 0.96;
      touch.at[0] = n.x * f;
      touch.at[1] = n.y * f;
      touch.at[2] = n.z * f; // its face: there the lens is focused
      touch.focus.az = Math.atan2(-n.x, -n.z);
      touch.focus.el = Math.max(-1.02, Math.asin(clamp(-n.y, -1, 1)));
      // moonlight by night; by day a pale piece of paper with the sky showing through
      const low = smoothstep(14, 1, mAlt),
        day = 1 - dark,
        clear = 1 - 0.8 * gloom;
      un.uLit.value
        .setRGB(lerp(0.86, 0.72, day), lerp(0.8, 0.735, day) * (1 - 0.22 * low * dark), lerp(0.7, 0.74, day) * (1 - 0.48 * low * dark))
        .multiplyScalar(lerp(1.0, 1.22, day) * (1 - 0.42 * ov)); // behind snow clouds a lamp behind paper
      // earthshine: brightest beside a thin crescent, when the earth is full in the moon's sky
      const ash = 0.014 + 0.05 * (0.5 + 0.5 * Math.cos(sep));
      un.uAsh.value.setRGB(0.5 * ash, 0.66 * ash, 1.0 * ash);
      const a = 0.62 * dark + 0.55 * day;
      un.uVeil.value.setRGB(V[AT.sky + 6] * a, V[AT.sky + 7] * a, V[AT.sky + 8] * a).add(S.uHalo.value);
      un.uAlpha.value.set(dark * (1 - 0.35 * gloom), lerp(1, 0.62, day) * clear, 0);
    },
    update(dt) {
      const { camera } = ctx,
        d = want.copy(camera.position).sub(at).length();
      want.divideScalar(d);
      // the painted dome has only an inside: seen from behind it the moon is gone, and it sinks behind the land
      seen = smoothstep(0.02, 0.24, -n.dot(want)) * smoothstep(-3.5, 0.8, mAlt);
      un.uAlpha.value.z = seen;
      mesh.visible = seen > 0.004;
      if (d > 5) F.copy(want);
      else F.lerp(want, 1 - Math.exp(-dt * 1.1)).normalize(); // near by it turns lazily, so that the relief shows its depth
      right.crossVectors(F, Y).negate();
      if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
      right.normalize();
      up.crossVectors(F, right).normalize();
      mesh.matrix.makeBasis(right, up, F).scale(want.setScalar(RADIUS)).setPosition(at);
      mesh.matrixWorldNeedsUpdate = true;
      un.uL.value.set(Math.sin(sep) * lit[0], Math.sin(sep) * lit[1], -Math.cos(sep));
      un.uNorth.value.set(north[0], north[1]);
      un.uNear.value = smoothstep(7, 3.2, d);
      pulse = damp(pulse, 0, 2.2, dt);
      un.uPulse.value = pulse;
    },
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
      ctx.touch.remove(touch);
    },
  };
}
