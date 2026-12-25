import { FrontSide, Matrix4, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { R } from '../../core/layout.js';
import { smoothstep } from '../../core/random.js';
import { VERT, FRAG } from '../../world/globe/glass/shader.js';

// The glass of the tiny globe is the glass of the big one, word for word: the same shader, told that somebody else is looking.
// It asks for the camera in three places (cameraPosition, viewMatrix, projectionMatrix) and gets the camera of the little world.
// So whatever befalls the big glass, frost, breath, cracks filled with gold, the lamp and the window it mirrors, befalls the
// little one at the same moment, and when one takes the place of the other nobody can tell.
//
// uEye, uEyeView, uEyeLens belong to the picture, not to the frame: while a picture is one frame old they are one frame old too,
// so it stays painted on the ball instead of swimming in it.
const vertex = /* glsl */ `
uniform vec3 uEye; varying float vFar;
#define cameraPosition uEye
#define viewMatrix modelViewMatrix
#define uPx uPxHere
#define main bigGlass
${VERT}
#undef main
void main(){ bigGlass(); vFar = -(modelViewMatrix*vec4(position, 1.)).z; }`;
const fragment = /* glsl */ `
uniform vec3 uEye; uniform mat4 uEyeView; uniform float uOpen; uniform vec3 uStand; varying float vFar;
#define cameraPosition uEye
#define viewMatrix uEyeView
#define projectionMatrix uEyeLens
#define main bigGlass
${FRAG}
#undef main
void main(){
  bigGlass(); gl_FragColor.a *= uOpen;
  float far = max(vFar, uStand.x); // but for its rim the ball is all at one distance: what is in it is as sharp or as soft as the ball itself
  gl_FragDepth = clamp((uStand.y/far + uStand.z)*.5 + .5, 0., 1.);
}`;

export const BULGE = 0.03; // how far before its middle the ball is said to stand. There the lens is focused, halfway to the front of the base.

/** The little glass: a mesh among the things in the big globe, showing the picture it is given. */
export class Portal {
  constructor(ctx, at, K) {
    const v = (value) => ({ value });
    this.K = K;
    this.own = {
      tInterior: v(null),
      uFrame: v(new Vector4(0, 0, 1, 1)),
      uKeep: v(new Vector4(-9, -9, 9, 9)),
      uDist: v(46),
      uBend: v(1),
      uVeil: v(1),
      uNear: v(0),
      uPx: v(0.001),
      uSoft: v(0.03),
      uDetail: v(0),
      uEye: v(new Vector3(0, 0, 46)),
      uEyeView: v(new Matrix4()),
      uEyeLens: v(new Matrix4()),
      uPxHere: v(0.1),
      uOpen: v(0),
      uStand: v(new Vector3()),
    };
    this.material = new ShaderMaterial({
      name: 'globelet-glass',
      uniforms: { ...ctx.glass.uniforms, ...this.own },
      side: FrontSide,
      transparent: true,
      vertexShader: vertex,
      fragmentShader: fragment,
    });
    const m = (this.mesh = new Mesh(ctx.glass.mesh.geometry, this.material)); // the big ball itself, K times smaller
    m.name = 'globelet-glass';
    m.renderOrder = 7;
    m.frustumCulled = false;
    m.visible = false;
    m.position.set(...at);
    m.scale.setScalar(1 / K);
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    ctx.scene.add(m);
  }
  get open() {
    return this.own.uOpen.value;
  }
  set open(k) {
    this.own.uOpen.value = k;
  }
  /** Take a new picture, and the camera that made it. lens: its projection, as the texture is to be read. */
  show(texture, eye, lens) {
    const o = this.own,
      d = eye.position.length();
    o.tInterior.value = texture;
    o.uEye.value.copy(eye.position);
    o.uEyeView.value.copy(eye.matrixWorldInverse);
    o.uEyeLens.value.copy(lens);
    o.uDist.value = d;
    o.uBend.value = smoothstep(R + 0.15, R + 5.5, d);
    o.uVeil.value = smoothstep(R + 0.1, R + 2, d); // as glass.system.js has it
    o.uSoft.value = 0.03 * smoothstep(12, 40, d);
    o.uDetail.value = 1 - smoothstep(17, 26, d);
  }
  /** Before the ball is drawn. tall: height of the picture it is drawn into; far: how far off its middle is. */
  aim(camera, tall, far) {
    const o = this.own,
      P = camera.projectionMatrix.elements;
    o.uPx.value = 2 / P[5] / tall;
    o.uPxHere.value = o.uPx.value * this.K;
    o.uStand.value.set(Math.max(camera.near * 1.01, far - BULGE), P[14], -P[10]);
  }
  dispose() {
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
