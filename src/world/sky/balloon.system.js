import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, ShaderMaterial, Vector3 } from 'three';
import { GLSL_NOISE } from '../../core/glsl.js';
import { LAYER } from '../../core/layers.js';
import { TAU, damp, lerp, rng, smoothstep } from '../../core/random.js';
import { col } from '../../core/palette.js';

// On its evenings (the rota says which) a hot-air balloon drifts along behind the Tower, before the mountains. Now and then somebody opens the burner: the
// whole envelope glows like a lantern, and a little later it rises. Between two flames it sinks. One draw call.
const FAR = 7.35, //   its distance from the middle of the globe: between the Tower and the peaks
  CROSSING = 330; //   seconds from one side to the other

/** The envelope hangs over the origin, which is the mouth. part: 0 cloth, 1 basket and lines, 2 flame. */
function balloon() {
  const pos = [],
    nor = [],
    at = [],
    ix = [];
  const v = (x, y, z, n, u, w, part) => {
    pos.push(x, y, z);
    nor.push(...n);
    at.push(u, w, part);
    return pos.length / 3 - 1;
  };
  // the profile of a natural balloon: round above, drawn in to the mouth. 24 gores, each a little full
  const G = 24,
    seg = G * 2,
    rows = 18,
    half = 0.4,
    r = (t) => half * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07 * t * t)) ** 0.82 * (1 - 0.18 * (1 - t) ** 2) + 0.055 * (1 - t) ** 3,
    y = (t) => 0.07 + 0.78 * (1 - (1 - t) ** 1.18);
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= seg; i++) {
      const t = j / rows,
        a = (i / seg) * TAU,
        R = Math.max(0.0005, r(t)) * (1 + (i % 2 ? 0.024 : -0.012) * Math.sin(Math.PI * t)),
        e = 0.01,
        dy = y(Math.min(1, t + e)) - y(Math.max(0, t - e)),
        dr = r(Math.min(1, t + e)) - r(Math.max(0, t - e)),
        l = Math.hypot(dy, dr) || 1;
      v(Math.sin(a) * R, y(t), Math.cos(a) * R, [(Math.sin(a) * dy) / l, -dr / l, (Math.cos(a) * dy) / l], i / seg, t, 0);
      if (j < rows && i < seg) {
        const q = j * (seg + 1) + i;
        ix.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1);
      }
    }
  const box = (x, yy, z, w, h, d, part, c) => {
    for (const [nx, ny, nz] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ]) {
      // prettier-ignore
      const a = [ny, nz, nx],
        b = [nz, nx, ny],
        q = [-1, 1].flatMap((s) => [-1, 1].map((k) => v(x + ((nx + a[0] * s + b[0] * k) * w) / 2, yy + ((ny + a[1] * s + b[1] * k) * h) / 2, z + ((nz + a[2] * s + b[2] * k) * d) / 2, [nx, ny, nz], c, s, part))); // prettier-ignore
      ix.push(q[0], q[2], q[1], q[1], q[2], q[3]);
    }
  };
  box(0, -0.13, 0, 0.105, 0.075, 0.085, 1, 0.2); // the basket, with a leather rim
  box(0, -0.0895, 0, 0.112, 0.012, 0.092, 1, 0.6);
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    // prettier-ignore
    // the lines from the basket up to the mouth
    const a = [sx * 0.05, -0.09, sz * 0.04],
      b = [sx * 0.04, 0.075, sz * 0.036],
      q = [v(a[0] - 0.0022, a[1], a[2], [0, 0, 1], 0.9, 0, 1), v(a[0] + 0.0022, a[1], a[2], [0, 0, 1], 0.9, 0, 1), v(b[0] - 0.0022, b[1], b[2], [0, 0, 1], 0.9, 0, 1), v(b[0] + 0.0022, b[1], b[2], [0, 0, 1], 0.9, 0, 1)]; // prettier-ignore
    ix.push(q[0], q[1], q[2], q[1], q[3], q[2]);
  }
  // two who enjoy the view
  for (const [x, z, c] of [
    [-0.022, 0.012, 0.3],
    [0.024, -0.006, 0.4],
  ]) {
    // prettier-ignore
    box(x, -0.078, z, 0.026, 0.04, 0.02, 1, c);
    box(x, -0.05, z, 0.018, 0.02, 0.018, 1, 0.75);
  }
  // the flame: two crossed leaves
  for (const [x, z] of [
    [1, 0],
    [0, 1],
  ]) {
    // prettier-ignore
    const q = [v(-0.026 * x, -0.028, -0.026 * z, [0, 1, 0], -1, 0, 2), v(0.026 * x, -0.028, 0.026 * z, [0, 1, 0], 1, 0, 2), v(-0.026 * x, 0.15, -0.026 * z, [0, 1, 0], -1, 1, 2), v(0.026 * x, 0.15, 0.026 * z, [0, 1, 0], 1, 1, 2)]; // prettier-ignore
    ix.push(q[0], q[1], q[2], q[1], q[3], q[2]);
  }
  const g = new BufferGeometry(),
    f = (a, n) => new BufferAttribute(new Float32Array(a), n);
  g.setAttribute('position', f(pos, 3));
  g.setAttribute('normal', f(nor, 3));
  g.setAttribute('aAt', f(at, 3));
  g.setIndex(ix);
  return g;
}

const rgb = (name) => {
  const c = col(name);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const FS = /* glsl */ `
varying vec3 vN, vW; varying vec3 vAt; uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor; uniform vec4 uHaze; uniform float uFire, uTime, uFade;
${GLSL_NOISE}
void main(){
  vec3 e = normalize(cameraPosition - vW), n = normalize(vN); if (!gl_FrontFacing) n = -n; float d = length(cameraPosition - vW); vec3 c;
  if (vAt.z > 1.5) { // the flame
    float w = .20 + .80*sin(min(vAt.y*2.2 + .35, 3.1)), edge = abs(vAt.x) + .35*(vnoise(vec2(vAt.x*2., vAt.y*4. - uTime*3.)) - .5); if (uFire < .05 || edge > w*(1. - vAt.y*.6) || vAt.y > uFire*1.1) discard;
    gl_FragColor = vec4(mix(vec3(.35,.55,1.6), vec3(3.4,1.7,.45), smoothstep(.05, .35, vAt.y))*uFire, 1.); return;
  }
  vec3 light = uSunColor*.318*max(dot(n, uSunDir), 0.) + mix(uGroundColor, uSkyColor, n.y*.5 + .5)*.62;
  if (vAt.z > .5) { c = vAt.x < .25 ? ${rgb('straw')}*.55*(.8 + .35*step(.5, fract(vAt.y*6.))) : vAt.x < .35 ? ${rgb('signal')}*.8 : vAt.x < .5 ? ${rgb('turquoise')}*.7 : vAt.x < .7 ? ${rgb('leather')}*.8 : vAt.x < .8 ? ${rgb('canvasDark')}*.8 : ${rgb('inkSoft')}; c *= light + vec3(1.,.55,.2)*uFire*.30*max(n.y + .4, 0.); }
  else {
    // cloth: a range of white peaks all round, the evening under it and the night above it
    float a = vAt.x*24., t = vAt.y, g = abs(fract(a) - .5)*2., tooth = abs(fract(vAt.x*8. + .06*sin(vAt.x*50.)) - .5)*2., low = abs(fract(vAt.x*12. + .31) - .5)*2.;
    float peak = .40 + .20*tooth, foot = .33 + .10*low, aa = fwidth(t) + .002;
    c = mix(${rgb('ember')}, ${rgb('amber')}, smoothstep(.12, .30, t)); c = mix(c, ${rgb('signal')}, smoothstep(.13 + aa, .13 - aa, t));
    c = mix(c, ${rgb('turquoise')}*.8, smoothstep(foot - .055 - aa, foot - .055 + aa, t)); c = mix(c, ${rgb('snow')}, smoothstep(foot - aa, foot + aa, t));
    c = mix(c, ${rgb('denim')}*1.15, smoothstep(peak - aa, peak + aa, t));
    float s = step(.80, hash12(floor(vec2(a*1., t*22.)))); vec2 q = vec2(fract(a) - .5, fract(t*22.) - .5); c = mix(c, ${rgb('canvas')}, s*smoothstep(.30, .16, length(q))*smoothstep(peak + .03, peak + .07, t)*step(t, .93)); // stars, sewn on
    c = mix(c, ${rgb('amber')}, smoothstep(.945 - aa, .945 + aa, t)); c *= 1. - .35*smoothstep(.86, 1., g)*(1. - smoothstep(20., 60., d)*.7);
    float through = pow(max(dot(-n, uSunDir), 0.), 1.5)*.5, lamp = uFire*(.30 + 1.1*exp(-t*2.1))*(.75 + .25*max(dot(n, e), 0.));
    c = c*light + c*uSunColor*.318*through + c*vec3(2.1, 1.05, .42)*lamp;
  }
  gl_FragColor = vec4(mix(c, uHaze.rgb, 1. - exp(-uHaze.a*min(d, 20.)*1.2)), 1.); if (uFade < .999 && hash12(gl_FragCoord.xy) > uFade) discard;
}`;

export default {
  id: 'balloon',
  order: 45,
  init(ctx) {
    const { scene, u, bus, sky } = ctx,
      g = balloon(),
      r = rng('balloon'),
      own = { uFire: { value: 0 }, uFade: { value: 1 } };
    const mat = new ShaderMaterial({
      name: 'balloon',
      side: DoubleSide,
      uniforms: {
        ...own,
        uTime: u.uTime,
        uSunDir: u.uSunDir,
        uSunColor: u.uSunColor,
        uSkyColor: u.uSkyColor,
        uGroundColor: u.uGroundColor,
        uHaze: u.uHaze,
      },
      vertexShader: /* glsl */ `
        attribute vec3 aAt; varying vec3 vN, vW, vAt;
        void main(){ vAt = aAt; vN = mat3(modelMatrix)*normal; vec4 w = modelMatrix*vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: FS,
    });
    const mesh = new Mesh(g, mat);
    mesh.name = 'balloon';
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.layers.enable(LAYER.REFLECT);
    scene.add(mesh);

    const at = [0, 2, -FAR],
      m = new Matrix4(),
      tilt = new Matrix4(),
      p = new Vector3();
    let out = false,
      k = 0,
      way = 1, //       to the left, then back to the right
      rise = 0, //      what the last flame has lifted it by
      lift = 0,
      fire = 0,
      burn = 0, //      seconds of flame left
      next = 4,
      rest = 0;
    const touch = ctx.touch.add({
      id: 'balloon',
      name: 'Hot-air balloon',
      meaning: 'Two people, one basket, and no way to steer',
      at,
      r: 0.45,
      order: 96,
      focus: { dist: 3.4, az: 0.1, el: 0.02 },
      enabled: () => mesh.visible,
      act: () => flame(2.2),
    });
    const flame = (seconds) => {
      burn = Math.max(burn, seconds);
      lift = Math.min(1, lift + 0.3 * seconds);
      ctx.audio.play('flame', { at, gain: 0.22, rate: 1.5 });
    };
    /** from: how far along its way it is already, 0..1 */
    function fly(from = 0) {
      out = true;
      if (mesh.visible) return;
      k = from;
      way = r() < 0.7 ? 1 : -1;
      rest = 0;
      mesh.visible = true;
    }
    const off = [
      bus.on('rota:out', ({ id, out: on }) => {
        if (id !== 'balloon') return;
        if (on) fly(0);
        else out = false;
      }),
      bus.on('world:built', () => ctx.rota.is?.('balloon') && (sky.night ?? 0) > 0.5 && fly(0.36)),
    ];
    return {
      fly,
      flame,
      update(dt) {
        if (!mesh.visible) {
          if (out && (rest -= dt) <= 0) fly(0);
          return;
        }
        k += (dt / CROSSING) * (ctx.calm ? 0.6 : 1);
        if (k >= 1) {
          mesh.visible = false;
          rest = 70;
          return;
        }
        if ((next -= dt) < 0) {
          next = r.range(9, 21);
          flame(r.range(1.1, 2.6));
        }
        burn -= dt;
        fire = damp(fire, burn > 0 ? 1 : 0, burn > 0 ? 7 : 4, dt); // it swells and dies away, and never flickers fast
        lift = Math.max(0, lift - dt * 0.035);
        rise = damp(rise, lift, 0.25, dt);
        own.uFire.value = fire * (0.88 + 0.12 * Math.sin(u.uTime.value * 5.3)) * (0.35 + 0.65 * (sky.night ?? 1));
        // from behind downtown, past the Tower, toward Mount Rundle, or the other way; at both ends it stands low before the slopes and fades with the distance
        const s = way > 0 ? k : 1 - k,
          a = lerp(0.92, -0.86, s),
          high = Math.sin(Math.PI * k) ** 0.6;
        at[0] = Math.sin(a) * FAR;
        at[2] = -Math.cos(a) * FAR;
        at[1] = lerp(-0.6, 1.55, high) + 0.55 * rise + 0.06 * Math.sin(k * 41);
        own.uFade.value = smoothstep(0, 0.02, k) * smoothstep(1, 0.98, k);
        m.makeRotationY(k * 5 + 0.3 * Math.sin(k * 23));
        m.multiply(tilt.makeRotationZ(0.03 * Math.sin(u.uTime.value * 0.31)));
        mesh.matrix.copy(m).setPosition(p.set(at[0], at[1] - 0.45, at[2]));
        mesh.matrixWorldNeedsUpdate = true;
      },
      dispose() {
        for (const f of off) f?.();
        ctx.touch.remove(touch);
        mesh.removeFromParent();
        g.dispose();
        mat.dispose();
      },
    };
  },
};
