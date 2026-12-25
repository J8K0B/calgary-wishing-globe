import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { rimAt } from '../../core/layout.js';
import { LAYER } from '../../core/layers.js';
import { GLSL_NOISE } from '../../core/glsl.js';
import { TAU, clamp, damp } from '../../core/random.js';

// Light on the red band of the Saddledome, from end to end. It begins where the sun lies on the roof and runs along the edge to both sides until its two ends
// meet at the back. One draw call, and one in the river's mirror, only while it shines.
//
//   band.run(from, { seconds, color })   from: the place on the ring where it begins (layout.js, rimAt)
//   band.want                            0..1: how bright it is to be. It follows softly
const N = 176,
  LOW = -0.155,
  TOP = 0.072; //  the edges of the band above and below the axis of the ring (dome.piece.js)

export function makeBand(ctx) {
  const pos = [],
    at = [],
    ix = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU;
    for (const v of [0, 1]) {
      const [x, y, z] = rimAt(a, 0.036 + 0.028 * v);
      pos.push(x, y + LOW + (TOP - LOW) * v, z);
      at.push(a, v);
    }
    if (i < N) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 2));
  g.setIndex(ix);
  const un = {
      uFrom: { value: 0 },
      uRun: { value: 0 },
      uShine: { value: 0 },
      uColor: { value: new Color(1, 0.4, 0.1) },
      uTime: ctx.u.uTime,
    },
    mat = new ShaderMaterial({
      name: 'band-of-light',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: un,
      vertexShader: /* glsl */ `
        attribute vec2 aAt; varying vec2 vAt; void main(){ vAt = aAt; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; uniform float uFrom, uRun, uShine, uTime; uniform vec3 uColor;
        ${GLSL_NOISE}
        void main(){
          float d = abs(mod(vAt.x - uFrom + ${(TAU * 1.5).toFixed(5)}, ${TAU.toFixed(5)}) - ${(TAU / 2).toFixed(5)}), v = vAt.y*2. - 1.;
          float lit = smoothstep(uRun, uRun - .45, d), head = exp(-pow((d - uRun + .16)*5.5, 2.))*step(uRun, 3.5);
          float across = (1. - v*v*v*v)*(.62 + .38*exp(-pow((v - .15)*1.7, 2.))), live = .86 + .14*vnoise(vec2(vAt.x*3. - uTime*.35, 2.));
          vec3 c = uColor*(lit*.62*live + head*1.25) + vec3(1., .82, .55)*head*.35;
          gl_FragColor = vec4(c*across*uShine, 1.);
        }`,
    });
  const mesh = new Mesh(g, mat);
  mesh.name = 'band-of-light';
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  mesh.renderOrder = 12;
  mesh.layers.enable(LAYER.REFLECT);
  ctx.scene.add(mesh);
  let seconds = 3;
  const band = {
    want: 0,
    run(from, { seconds: s = 3, color } = {}) {
      un.uFrom.value = from;
      un.uRun.value = 0;
      seconds = ctx.calm ? s * 1.8 : s;
      if (color) un.uColor.value.setRGB(...color);
    },
    update(dt) {
      const s = un.uShine;
      if (band.want === 0 && s.value === 0) return;
      s.value = damp(s.value, band.want, band.want > s.value ? 3 : 1.1, dt);
      if (band.want === 0 && s.value < 0.004) s.value = 0;
      if (s.value > 0.05) un.uRun.value = clamp(un.uRun.value + (dt / seconds) * 3.7, 0, 3.7);
      mesh.visible = s.value > 0;
    },
    dispose() {
      mesh.removeFromParent();
      g.dispose();
      mat.dispose();
    },
  };
  return band;
}
