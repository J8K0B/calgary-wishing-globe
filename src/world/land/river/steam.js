// Steam over the open water, while the air is much colder than the river: low wisps that stand up from the surface, lean with the wind and are gone at the height of a lamp.
// Two dozen soft cards that always turn to the visitor, one draw call. Seen from above there is nothing to stand up, so there they fade, and from the desk only a breath of
// them is left: the Dome in the water is worth more than any weather.
import { BufferAttribute, BufferGeometry, Mesh, NormalBlending, ShaderMaterial, Sphere, Vector3 } from 'three';
import { GLSL_NOISE, GLSL_SURFACE, GLSL_UNIFORMS } from '../../../core/glsl.js';
import { WATER } from '../../../core/layout.js';
import { lerp, rng, smoothstep } from '../../../core/random.js';

const MANY = 24,
  APART = 0.4;

const COMMON = /* glsl */ `
precision highp float;
${GLSL_UNIFORMS}
${GLSL_NOISE}
`;
const VERT = /* glsl */ `
${COMMON}
in vec4 aCard; in float aMuch; // aCard: -1..1 across, 0..1 up, width, seed
uniform float uSteam, uCalm;
out vec3 vP; out vec4 vU; out vec2 vS; // vU: across, up, and both in units. vS: seed, how much of it there is
void main(){
  float sd = aCard.w, w = aCard.z, h = .36 + .30*fract(sd*5.7), v = aCard.y;
  // it lives a good minute, wanders a little with the wind, and comes back where it began when nobody can see it
  float age = fract(uTime*uCalm/(64. + 40.*sd) + sd*7.31), live = smoothstep(0., .24, age)*(1. - smoothstep(.72, 1., age));
  vec3 c = position; c.xz += uWind.xz*(age - .5)*.7;
  vec3 e = cameraPosition - c; float L = length(e); vec2 r = normalize(vec2(e.z, -e.x) + 1e-5);
  c.xz += r*aCard.x*w*.5; c.y += v*h;
  vP = c; vU = vec4(aCard.x, v, aCard.x*w*.5, v*h);
  vS = vec2(sd, uSteam*aMuch*live*(1. - smoothstep(.20, .46, e.y/L))*smoothstep(.35, 1.3, L)*mix(1., .30, smoothstep(13., 30., L)));
  gl_Position = vS.y < .004 ? vec4(0., 0., 9., 1.) : projectionMatrix*viewMatrix*vec4(c, 1.);
}`;
const FRAG = /* glsl */ `
${COMMON}
${GLSL_SURFACE}
uniform vec4 uHaze; uniform float uCalm;
in vec3 vP; in vec4 vU; in vec2 vS;
void main(){
  // the eddies belong to the air and not to the card, so that neighbours are one layer. They rise, the finer the faster, lean a little with the wind, and each size bends the next
  float t = uTime*.10*uCalm, y = vU.w; vec3 q = vP; q.xz -= uWind.xz*(y*.45 + t*.6);
  float a1 = vnoise(q*vec3(2.1, 1.9, 2.1) - vec3(0., t*1.3, 0.));
  float a2 = vnoise(q*vec3(4.6, 3.7, 4.6) + vec3(a1*1.4, -t*2.9, a1));
  float a3 = vnoise(q*vec3(11., 7.6, 11.) + vec3(a2*1.7, -t*5.6, a2));
  float n = a1*.52 + a2*.33 + a3*.15, lo = mix(.28, .60, vU.y);
  float a = smoothstep(lo, lo + .34, n)*pow(1. - vU.x*vU.x, 1.5)*smoothstep(0., .06 + .26*a2, vU.y)*(1. - smoothstep(.30, 1., vU.y))*vS.y;
  if (a < .003) discard;
  vec3 eye = cameraPosition - vP; float L = length(eye); vec3 v = eye/L, up = vec3(0., 1., 0.);
  float back = pow(clamp(dot(-v, uSunDir)*.5 + .5, 0., 1.), 4.); // against the light it shines
  vec3 c = uSunColor*.3183*(.34 + .85*back) + uSkyColor*.92 + lanternLight(vP, up)*.75 + glowLight(vP, up)*.8;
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
    much = [],
    idx = [];
  at.forEach(([x, z], i) => {
    const w = r.range(0.62, 1.15),
      sd = r(),
      thick = lerp(0.42, 1, smoothstep(0.9, 2.6, Math.abs(x - 0.9))) * lerp(1, 0.7, smoothstep(6.4, 7.4, z)); // thin in the middle: there the Dome stands in the water
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      pos.push(x, WATER + 0.004, z);
      card.push(u, v, w, sd);
      much.push(thick);
    }
    const q = i * 4;
    idx.push(q, q + 1, q + 3, q, q + 3, q + 2);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aCard', new BufferAttribute(new Float32Array(card), 4));
  g.setAttribute('aMuch', new BufferAttribute(new Float32Array(much), 1));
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
