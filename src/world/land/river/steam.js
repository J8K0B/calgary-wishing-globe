// Steam over the open water, while the air is much colder than the river: slow threads that wind upwards from the surface and are gone at the height of a lamp.
// Soft cards that always turn to the visitor, one draw call. They stand mostly at the two ends of the open water, because the Dome in the middle of it is worth more than any weather,
// and they fade when one looks down on them, for from there nothing stands up.
import { BufferAttribute, BufferGeometry, Mesh, NormalBlending, ShaderMaterial, Sphere, Vector3 } from 'three';
import { GLSL_NOISE, GLSL_SURFACE, GLSL_UNIFORMS } from '../../../core/glsl.js';
import { WATER } from '../../../core/layout.js';
import { lerp, rng, smoothstep } from '../../../core/random.js';

const MANY = 18,
  APART = 0.42;

const COMMON = /* glsl */ `
precision highp float;
${GLSL_UNIFORMS}
${GLSL_NOISE}
`;
const VERT = /* glsl */ `
${COMMON}
in vec4 aCard; in float aMuch; // aCard: -1..1 across, 0..1 up, height, seed
uniform float uSteam, uCalm;
out vec3 vP; out vec2 vU, vS; // vU: across, up. vS: seed, how much of it there is
void main(){
  float sd = aCard.w, h = aCard.z, v = aCard.y;
  // it lives a good minute, goes a little way with the wind, and begins again where it began when nobody can see it
  float age = fract(uTime*uCalm/(64. + 40.*sd) + sd*7.31), live = smoothstep(0., .22, age)*(1. - smoothstep(.74, 1., age));
  vec3 c = position; c.xz += uWind.xz*((age - .5)*.6 + v*v*h*.35);
  vec3 e = cameraPosition - c; float L = length(e); vec2 r = normalize(vec2(e.z, -e.x) + 1e-5);
  c.xz += r*aCard.x*h*.42; c.y += v*h;
  vP = c; vU = vec2(aCard.x, v);
  vS = vec2(sd, uSteam*aMuch*live*(1. - smoothstep(.22, .50, e.y/L))*smoothstep(.35, 1.2, L)*mix(1., .45, smoothstep(13., 30., L)));
  gl_Position = vS.y < .004 ? vec4(0., 0., 9., 1.) : projectionMatrix*viewMatrix*vec4(c, 1.);
}`;
const FRAG = /* glsl */ `
${COMMON}
${GLSL_SURFACE}
uniform vec4 uHaze; uniform float uCalm;
in vec3 vP; in vec2 vU, vS;
void main(){
  float sd = vS.x, y = vU.y, t = uTime*uCalm;
  // a thread of warm air: it winds, and the higher the wider and the thinner
  float way = y*(.34*sin(y*4.1 - t*.31 + sd*40.) + .17*sin(y*8.7 - t*.53 + sd*17.)), d = (vU.x - way)/(.13 + .40*y);
  float n = vnoise(vec3(d*1.2 + sd*30., y*3.1 - t*.29, t*.06 + sd*9.))*.62 + vnoise(vec3(d*2.7 + sd*11., y*6.8 - t*.50, t*.11))*.38;
  float a = exp(-d*d*1.5)*smoothstep(.26, .74, n + .10*(1. - y))*smoothstep(.01, .16, y)*(1. - smoothstep(.38, 1., y));
  // and the breath that lies on the water round its foot
  float o = max(1. - vU.x*vU.x, 0.); a = max(a, .42*o*o*smoothstep(0., .035, y)*(1. - smoothstep(.04, .20 + .10*n, y)));
  a = min(a*vS.y, 1.);
  if (a < .003) discard;
  vec3 eye = cameraPosition - vP; float L = length(eye); vec3 v = eye/L, up = vec3(0., 1., 0.);
  float back = pow(clamp(dot(-v, uSunDir)*.5 + .5, 0., 1.), 4.); // against the light it shines
  vec3 c = uSunColor*.3183*(.45 + 1.3*back) + uSkyColor*1.15 + lanternLight(vP, up)*.9 + glowLight(vP, up)*.9;
  { float b = dot(vP, v), far = clamp(-b + sqrt(max(b*b - dot(vP, vP) + 94.5, 0.)), 0., L); c = mix(c, uHaze.rgb, 1. - exp(-far*uHaze.a)); }
  gl_FragColor = vec4(c*a, a);
}`;

/** isOpen(x, z): is there water? Returns { mesh, set(0..1), dispose }. */
export function makeSteam(ctx, isOpen) {
  const r = rng('steam'),
    at = [];
  for (let tries = 0; at.length < MANY && tries < 4000; tries++) {
    const x = r.range(-3.6, 4.4),
      z = r.range(5.4, 8.3);
    if (isOpen(x, z) && at.every((p) => Math.hypot(p[0] - x, p[1] - z) > APART)) at.push([x, z]);
  }
  const pos = [],
    card = [],
    thick = [],
    idx = [];
  at.forEach(([x, z], i) => {
    const h = r.range(0.42, 0.8),
      sd = r(),
      much = lerp(0.25, 1, smoothstep(0.8, 2.4, Math.abs(x - 0.9)));
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      pos.push(x, WATER + 0.004, z);
      card.push(u, v, h, sd);
      thick.push(much);
    }
    const q = i * 4;
    idx.push(q, q + 1, q + 3, q, q + 3, q + 2);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aCard', new BufferAttribute(new Float32Array(card), 4));
  g.setAttribute('aMuch', new BufferAttribute(new Float32Array(thick), 1));
  g.setIndex(idx);
  g.boundingSphere = new Sphere(new Vector3(0.4, WATER + 0.3, 6.8), 5);
  const u = { uSteam: { value: 0 }, uCalm: { value: 1 } },
    mat = new ShaderMaterial({
      name: 'steam',
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...ctx.u, ...u },
      transparent: true,
      premultipliedAlpha: true,
      blending: NormalBlending,
      depthWrite: false,
    }),
    mesh = new Mesh(g, mat);
  mesh.name = 'steam';
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 11;
  mesh.visible = false;
  return {
    mesh,
    set(k) {
      u.uSteam.value = k;
      u.uCalm.value = ctx.calm ? 0.5 : 1;
      mesh.visible = k > 0.01;
    },
    dispose() {
      g.dispose();
      mat.dispose();
      mesh.removeFromParent();
    },
  };
}
