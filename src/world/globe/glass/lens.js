import { Vector3, Matrix4 } from 'three';
import { R } from '../../../core/layout.js';

// The globe as a lens. Everything is symmetric about the line from the camera to the centre of the ball, so the whole
// refraction is one curve: a ray that would pass the centre at distance b (1 is the rim) shows what lies at distance lens(b).
//   0 .. .70   a steady 1.27 times enlargement, straight lines stay straight: calm and sharp
//   .70 .. .93 the picture is pressed together, so that nine tenths of the diorama find room
//   .93 .. .95 it stands still and stretches, then turns back:
//   .95 .. 1   the far side slides in, mirrored and thin, until the rim reflects only the room
// The same numbers build the shader and the JavaScript twin, which therefore agree to a fraction of a pixel.
const K = { k: 0.785, c: 0.29, from: 0.93, rim: 0.66 };
export function lens(b) {
  const b2 = b * b,
    b4 = b2 * b2,
    q = b * K.k + K.c * b4 * b4;
  let w = (b - K.from) / (1 - K.from);
  w = w <= 0 ? 0 : w >= 1 ? 1 : w * w * (3 - 2 * w);
  return q + (K.rim - q) * w;
}
/** Where the lens turns back: lens(FOLD) is the furthest point it ever shows. */
export const FOLD = (() => {
  let b = 0.9;
  while (lens(b + 1e-5) > lens(b)) b += 1e-5;
  return b;
})();

export const GLSL_LENS = /* glsl */ `
uniform float uBend; // 1 a full ball of water, 0 plain air: relaxes as the camera comes through the glass
float lensAt(float b){
  float b2 = b*b, b4 = b2*b2, q = b*${K.k} + ${K.c}*b4*b4;
  return mix(b, mix(q, ${K.rim}, smoothstep(${K.from}, 1., b)), uBend);
}
vec2 toScreen(vec3 dir){ vec4 c = projectionMatrix * vec4(mat3(viewMatrix)*dir, 1.); return c.xy/c.w*.5 + .5; }
/** The direction in which a straight ray would pass the centre at distance q (in radii). toHub: unit vector to the centre, side: unit vector across. */
vec3 passing(vec3 toHub, vec3 side, float q, float dist){ float s = min(q*${R.toFixed(1)}/dist, .9999); return toHub*sqrt(1.-s*s) + side*s; }
/** Blown and ground by hand: the picture swims by about a pixel as the globe turns. */
vec2 unevenness(vec3 N){ return uBend*.0011*vec2(sin(N.x*5.1+N.y*3.3+N.z*2.), sin(N.y*4.7-N.z*4.1+1.3)); }
`;

const a = new Vector3(),
  rd = new Vector3(),
  side = new Vector3(),
  o = new Vector3(),
  s4 = new Vector3(),
  X = new Vector3(),
  Y = new Vector3(),
  pv = new Matrix4();
const RINGS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.74, 0.82, 0.88, 0.93, 0.95, 0.97, 0.985, 1];

/** The JavaScript twin. Screen positions are 0..1 with y up, for the camera as it stands now. */
export class Lens {
  constructor(camera) {
    this.camera = camera;
    this.amount = 1;
  }
  /** Unit direction of the view ray through screen (u, v). */
  ray(u, v, out = rd) {
    const c = this.camera;
    return out
      .set(u * 2 - 1, v * 2 - 1, 0.5)
      .unproject(c)
      .sub(c.position)
      .normalize();
  }
  screen(dir) {
    const c = this.camera;
    pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    s4.copy(c.position).add(dir).applyMatrix4(pv);
    return [s4.x * 0.5 + 0.5, s4.y * 0.5 + 0.5];
  }
  /** Split a ray into its distance from the centre (in radii) and the frame the lens works in. */
  #aim(u, v) {
    const p = this.camera.position,
      dist = p.length();
    this.ray(u, v);
    a.copy(p).multiplyScalar(-1 / dist); // toward the centre
    const along = rd.dot(a);
    side.copy(rd).addScaledVector(a, -along);
    const s = side.length();
    if (s > 1e-9) side.multiplyScalar(1 / s);
    return { dist, b: along > 0 ? (s * dist) / R : 2 };
  }
  #out(q, dist) {
    const s = Math.min((q * R) / dist, 0.9999);
    return o
      .copy(a)
      .multiplyScalar(Math.sqrt(1 - s * s))
      .addScaledVector(side, s);
  }
  #uneven(N) {
    const k = this.amount * 0.0011;
    return [k * Math.sin(N.x * 5.1 + N.y * 3.3 + N.z * 2), k * Math.sin(N.y * 4.7 - N.z * 4.1 + 1.3)];
  }
  /** World point where the view ray meets the glass, or null. */
  point(u, v, out = new Vector3()) {
    const p = this.camera.position;
    this.ray(u, v);
    const along = -p.dot(rd),
      h2 = R * R - (p.lengthSq() - along * along);
    if (h2 < 0) return null;
    const h = Math.sqrt(h2),
      t = p.lengthSq() > R * R ? along - h : along + h;
    return t > 0 ? out.copy(p).addScaledVector(rd, t) : null;
  }
  /** Which point of the interior image the glass shows at screen (u, v). */
  bend(u, v) {
    if (this.amount <= 0) return [u, v];
    const { dist, b } = this.#aim(u, v);
    if (b >= 1 || dist <= R) return [u, v];
    const s = this.screen(this.#out(b + (lens(b) - b) * this.amount, dist)),
      N = this.point(u, v, o);
    if (!N) return s;
    const w = this.#uneven(N.multiplyScalar(1 / R));
    return [s[0] + w[0], s[1] + w[1]];
  }
  /** What part of the picture inside the glass shows in this window: out = [left, bottom, right, top], the window being 0..1.
   *  The lens shows what lies nearer to the middle of the ball than where one looks. With that middle in the window everything shown lies in it as well: then null.
   *  But whoever looks at the base from near by has it above the window, and what the foot of the glass shows, too. */
  reach(out) {
    const c = this.camera,
      dist = c.position.length();
    if (this.amount <= 0 || dist <= R) return null;
    a.copy(c.position).multiplyScalar(-1 / dist);
    const m = this.screen(a),
      ahead = a.dot(c.getWorldDirection(rd)) > 0.02;
    if (ahead && m[0] >= 0 && m[0] <= 1 && m[1] >= 0 && m[1] <= 1) return null;
    out[0] = out[1] = 9;
    out[2] = out[3] = -9;
    const x = X.setFromMatrixColumn(c.matrixWorld, 0),
      y = Y.setFromMatrixColumn(c.matrixWorld, 1);
    x.addScaledVector(a, -x.dot(a)).normalize();
    y.crossVectors(a, x);
    for (let i = 0; i < 128; i++) {
      // round the middle, and outward to the rim
      side
        .copy(x)
        .multiplyScalar(Math.cos((i * Math.PI) / 64))
        .addScaledVector(y, Math.sin((i * Math.PI) / 64));
      for (const b of RINGS) {
        this.#out(b, dist);
        if (o.dot(rd) < 0.05) continue;
        const p = this.screen(o);
        if (p[0] < -0.06 || p[0] > 1.06 || p[1] < -0.06 || p[1] > 1.06) continue; // this look goes past the window
        this.#out(b + (lens(b) - b) * this.amount, dist);
        if (o.dot(rd) < 0.05) continue;
        const q = this.screen(o);
        out[0] = Math.min(out[0], q[0]);
        out[1] = Math.min(out[1], q[1]);
        out[2] = Math.max(out[2], q[0]);
        out[3] = Math.max(out[3], q[1]);
      }
    }
    return out[2] > out[0] && out[3] > out[1] ? out : null;
  }
  /** The inverse: where on the screen the glass shows interior point (u, v). Beyond the edge of what the glass can show, the nearest place that is visible. */
  unbend(u, v) {
    if (this.amount <= 0) return [u, v];
    let x = u,
      y = v,
      out = [u, v];
    for (let i = 0; i < 2; i++) {
      // the second pass takes back the unevenness
      const { dist, b } = this.#aim(x, y);
      if (dist <= R || b > 1.5) return [u, v];
      let lo = 0,
        hi = FOLD;
      for (let n = 0; n < 22; n++) {
        const m = (lo + hi) / 2;
        if (m + (lens(m) - m) * this.amount < b) lo = m;
        else hi = m;
      }
      out = this.screen(this.#out((lo + hi) / 2, dist));
      if (i === 0) {
        const N = this.point(out[0], out[1], o);
        if (!N) return out;
        const w = this.#uneven(N.multiplyScalar(1 / R));
        x = u - w[0];
        y = v - w[1];
      }
    }
    return out;
  }
}
