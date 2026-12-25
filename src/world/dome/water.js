// June 2013: the river came in and stood at least as high as the eighth row. A line of blue light rises to that height round the bowl, stays for a breath, and
// drains. It is a sheet of light and no water: it wets nothing, and what stands on the floor stays dry.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh } from 'three';
import { TAU } from './outline.js';
import { AISLES, BACK, FLOOR, LOWER, ROWS, rowAt } from './shape.js';

/** The row that has a marker, counted from 0, and the stair where it is: on the far side, where one sees it from the river. at: the plate, on the last of
 *  the steps up to that row, beside the rail. */
const stair = AISLES[5],
  step = rowAt(7, stair),
  { sin, cos } = Math;
export const MARK = {
  row: 7,
  a: stair,
  at: [sin(stair) * (step.r - 0.003) + cos(stair) * 0.037, step.y - 0.026, cos(stair) * (step.r - 0.003) - sin(stair) * 0.037],
};
const HIGH = step.y;

const f = (x) => x.toFixed(4),
  low = rowAt(0, 0),
  next = rowAt(1, 0),
  up = rowAt(LOWER, 0);
const PARS = /* glsl */ `
uniform float uRise;
/** The first step that is still dry at this angle: there the water ends. */
float shore(float a, float y){
  float s = sin(a), top = 1. + .75*s*s, r = ${f(BACK)};
  for (int i = ${ROWS - 1}; i >= 0; i--) {
    float k = float(i), h = i < ${LOWER} ? ${f(low.y)} + k*${f(next.y - low.y)} : ${f(up.y)} + (top - ${f(up.y)})*(k - ${f(LOWER)})/${f(ROWS - 1 - LOWER)};
    if (h > y) r = ${f(low.r)} + k*${f(next.r - low.r)} + (i < ${LOWER} ? 0. : ${f(up.r - low.r - LOWER * (next.r - low.r))});
  }
  return r;
}
`;
const SURFACE = `s.albedo = vec3(0.); s.rough = 1.; s.snowable = 0.; s.ao = 0.;`;
const FINAL = /* glsl */ `
float r = length(q.xz), a = atan(q.x, q.z), gap = shore(a, uRise) - r; if (gap < -.004) discard;
float swell = sin(q.x*7. + uTime*.9 + 1.3*sin(q.z*4. + uTime*.5))*sin(q.z*8. - uTime*.7 + 1.1*sin(q.x*5. - uTime*.6)), line = exp(-pow(gap/max(.011, gPx*1.2), 2.)), glow = exp(-max(gap, 0.)/.17);
outgoingLight = vec3(.035,.13,.36)*(1. + .5*swell) + vec3(.10,.30,.70)*glow + vec3(.55,.95,1.9)*line;
diffuseColor.a = uFade*clamp(.17 + .05*swell + .36*glow + line, 0., 1.);
`;

export class Water {
  constructor(ctx, group) {
    const n = 96,
      pos = new Float32Array((n + 2) * 3),
      nor = new Float32Array((n + 2) * 3).map((_, i) => +(i % 3 === 1)),
      index = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      pos.set([sin(a) * BACK, 0, cos(a) * BACK], (i + 1) * 3);
      if (i < n) index.push(0, i + 1, i + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    g.setIndex(index);
    this.U = { uRise: { value: FLOOR.y }, uFade: { value: 0 } };
    this.mesh = new Mesh(
      g,
      ctx.mat.make({
        name: 'high-water',
        params: { transparent: true, depthWrite: false, side: DoubleSide },
        fragPars: `${PARS}\nuniform float uFade;`,
        surface: SURFACE,
        final: FINAL,
        uniforms: this.U,
        depth: false,
      }),
    );
    this.mesh.name = 'dome:high-water';
    this.mesh.renderOrder = 4; // over the ice, under the roof
    this.mesh.visible = false;
    group.add(this.mesh);
  }
  /** level 0: the floor, 1: the marker. fade: how much of it there is to see. */
  set(level, fade) {
    const y = FLOOR.y + 0.012 + (HIGH - 0.02 - FLOOR.y - 0.012) * level;
    this.U.uRise.value = this.mesh.position.y = y;
    this.U.uFade.value = fade;
    this.mesh.visible = fade > 0.002;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
