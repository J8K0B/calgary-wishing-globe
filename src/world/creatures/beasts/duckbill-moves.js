import { DUCKBILL_BONES, DUCKBILL_HINGE } from './duckbill.js';
import { spring } from './quad.js';

// The numbers of a very large animal in motion, for quad.js, and the skin that only exists in the river's mirror (see coast-line.system.js).
const { sin, PI } = Math;
const HANG = [-0.02, 0.03, 0.04, 0.05, 0.06],
  SWING = [0.05, 0.07, 0.09, 0.11, 0.13];
export const DUCKBILL = {
  bones: DUCKBILL_BONES,
  tails: 5,
  brush: true,
  mane: 0,
  hinge: DUCKBILL_HINGE,
  close: 1.25,
  lid: 0.12,
  mouth: [0, 0, 1, 9], // coat.js has nothing to draw here
  breath: 0.03,
  feet: { f: [0.052, 0.119, 0.02, -0.014], h: [0.059, -0.1, 0.05, -0.024] },
  walk: { stride: 0.36, speed: 0.17, duty: 0.7, lift: 0.03, bob: 0.004 },
  trot: { stride: 0.44, speed: 0.4, duty: 0.55, lift: 0.036, bob: 0.008 },
  narrow: 0.8,
  corner: 0.12,
  turn: 0.8,
  push: 0.3,
  brake: 0.28,
  slack: 0.03,
  shuffle: 2.4,
  sway: 0.01,
  sink: 0.004,
  press: 0,
  kneel: 0.04,
  neckAt: [0.42, 0.3],
  graze: [0.3, 0.22, -0.25], // it drinks with its neck stretched out before it, not between its feet
  stoop: [0.07, 0.06, -0.03],
  earTurn: 0,
  /** Held out straight behind, a balance to the neck: it swings after every step, late and slowly. */
  tail(q, i, T, last, dt, { A, mv, t }) {
    const up = HANG[i] + 0.02 * mv * sin(4 * PI * q.phase - i) + A.tailX,
      out = SWING[i] * sin(t * 0.42 - i * 0.7) * (1 + 0.5 * mv) - q.w * 0.16;
    spring(T.x, up, 4, 0.8, dt);
    spring(T.z, out, 4, 0.8, dt);
  },
};

/** One material, and only ever on LAYER.REFLECT: it can be faint, and at night a thin light runs along its outline. */
export function duckbillSkin(ctx) {
  const u = { uShow: { value: 0 } };
  const mat = ctx.mat.make({
    name: 'duckbill',
    params: { transparent: true },
    depth: false,
    vertexPars: 'in vec4 aColor; in vec4 aMat; in vec4 aMove; out vec4 vCol; out vec4 vMt; out vec4 vMv;',
    vertexWorld: 'vCol = vec4(pow(aColor.rgb, vec3(2.2)), aColor.a); vMt = aMat; vMv = aMove;',
    fragPars: 'in vec4 vCol; in vec4 vMt; in vec4 vMv; uniform float uShow;',
    surface: /* glsl */ `
s.albedo = vCol.rgb; s.rough = vMt.y; s.metal = 0.; s.snowable = 0.; s.sss = .15;
if (vMv.w > .5) { s.emissive += vCol.rgb*.10; }
else {
  // a hide of small round scales, larger ones scattered among them, and folds wherever it bends
  float a = lodf(.020), b = lodf(.060); vec4 f = vnoised(q*330.), m = vnoised(q*vec3(90., 60., 90.)), w = vnoised(vec3(q.x*30., (q.y + q.z*.4)*105., q.z*30.));
  s.albedo *= (1. + (f.x - .5)*.50*a)*(.84 + .32*m.x*b + .16*(1. - b));
  s.dq += .00012*f.yzw*330.*a + .00045*m.yzw*75.*b + .0009*w.yzw*vec3(30., 105., 30.)*smoothstep(.52, .8, w.x)*b;
}`,
    final: /* glsl */ `
{ // by day it stands in the sun. At night it is a dark shape before the lit windows, with a thin line of light round it
  float k = pow(1. - clamp(dot(n, v), 0., 1.), 3.); outgoingLight = outgoingLight*mix(1.12, .42, uNight) + (uSkyColor*.25*(1. - uNight) + vec3(.60,.52,.34)*.42*uNight)*k; }
diffuseColor.a = uShow;`,
    uniforms: u,
  });
  return { mat, u };
}
