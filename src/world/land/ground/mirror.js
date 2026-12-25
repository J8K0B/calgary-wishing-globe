// The river's mirror: the world drawn once more, upside down, into a small target. Only LAYER.REFLECT is drawn.
//
// Two liberties:
// - From the desk a true reflection of the Saddledome falls on the near bank, and the pool shows a grey wall. The mirrored world is
//   therefore pressed together: in depth, so that the building stands at the far edge of the pool, in height, so that both ends of the
//   saddle still hang over the water, and in width, so that they find room between the banks.
// - The closer the camera comes to the water, the more honest the mirror gets. Seen from beside the plaza, from the side, from above
//   and from the bank it is exact.
// The picture is cropped to the part of the screen the pool covers, so a small target is enough.
import {
  PerspectiveCamera,
  WebGLRenderTarget,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Vector3,
  Vector4,
  Plane,
  Color,
} from 'three';
import { DOME, GROUND } from '../../../core/layout.js';
import { LAYER } from '../../../core/layers.js';
import { clamp, damp, lerp, smoothstep } from '../../../core/random.js';

const FLIP = new Matrix4().makeScale(-1, 1, 1),
  BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

const BENT = ['flat', 'narrow', 'deep', 'shift', 'aside'];

export class Mirror {
  /** y: height of the water. outline: [[x, z], ...] around the open water. */
  constructor(ctx, y, outline) {
    this.ctx = ctx;
    this.y = y;
    this.outline = outline.map(([x, z]) => new Vector4(x, y, z, 1));
    this.cam = new PerspectiveCamera();
    this.cam.matrixAutoUpdate = false;
    this.cam.matrixWorldAutoUpdate = false;
    this.cam.layers.set(LAYER.REFLECT);
    this.uniforms = {
      tMirror: { value: null },
      uMirror: { value: new Matrix4() },
      uMirrorRect: { value: new Vector4(0, 0, 1, 1) },
      uMirrorOn: { value: 0 },
    };
    this.flat = 1; //    what is left of the height
    this.narrow = 1; //  of the width, seen from the eye
    this.deep = 1; //    of the depth
    this.shift = 0; //   how far the building has come toward the eye
    this.aside = 0; //   and to the right of the picture, off the spit between the rivers
    this.bent = [1, 1, 1, 0, 0];
    this.eye = new Vector3(1e3);
    this.look = new Vector3();
    this.seen = false;
    this.cost = { calls: 0, triangles: 0 };
    this.tmp = {
      v0: new Matrix4(),
      v1: new Matrix4(),
      crop: new Matrix4(),
      proj: new Matrix4(),
      m: new Matrix4(),
      e: new Vector3(),
      d: new Vector3(),
      plane: new Plane(),
      q: new Vector4(),
      pts: Array.from({ length: outline.length * 2 + 8 }, () => new Vector4()),
      col: new Color(),
    };
    ctx.engine.sun.layers.enable(LAYER.REFLECT); // lights obey layers too: without this the mirrored world stays dark
    this.resize();
  }
  resize() {
    const n = this.ctx.quality.s.reflect,
      samples = this.ctx.quality.s.msaa ? 4 : 0;
    if (this.rt && this.size === n && this.rt.samples === samples) return;
    this.rt?.dispose();
    this.size = n;
    this.rt = new WebGLRenderTarget(n, n, {
      type: HalfFloatType,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
      samples,
    });
    this.rt.texture.anisotropy = 4;
    this.rt.texture.name = 'river-mirror';
    this.uniforms.tMirror.value = this.rt.texture;
    this.eye.set(1e3, 0, 0);
  }
  /** How the mirrored world is bent for this eye: [flat, narrow, deep, shift, aside]. */
  shape(e, out = this.bent) {
    const up = Math.max(0.01, e.y - this.y),
      x = e.x - DOME.x,
      z = e.z - DOME.z,
      D = Math.hypot(x, z),
      front = smoothstep(0.35, 0.8, z / (D || 1)) * smoothstep(0.85, 0.5, Math.atan2(up, D)),
      desk = smoothstep(17, 34, D) * front,
      low = GROUND + DOME.low - this.y,
      honest = DOME.r + ((D - DOME.r) * low) / (low + up), // where the low rim falls in an honest mirror; past 8 it lies on the near bank
      w = Math.max(desk, smoothstep(7.4, 9.4, honest) * smoothstep(10, 14, D) * front);
    // Bent all the way, the building has come forward by `near`, and the ends of the saddle fall `fall` from its old middle: on the near side of the pool.
    // From outside the globe that side is hidden by the brass ring, the more the lower one looks. Measured through the glass: 1.3 of open water shows at 11 degrees.
    const near = 5.6,
      ring = clamp(10.3 - (0.84 * Math.max(1, D - 7.6)) / up, 6.9, 7.75),
      fall = lerp(7.75, ring, smoothstep(10, 15, e.length())),
      q = clamp((fall - near) / Math.max(1, D - near), 0, 0.6),
      fit = Math.min(1, (up * q) / (1 - q) / (GROUND + DOME.high - this.y));
    out[0] = lerp(1, fit, w);
    out[1] = lerp(1, 0.86, desk); // nearer by, what is mirrored stays below what is not
    out[2] = lerp(1, 0.15, w);
    out[3] = near * w;
    out[4] = 0.3 * desk;
    return out;
  }
  /** now: draw even if it is not this frame's turn */
  render(dt, now = false) {
    const { ctx, tmp, cam } = this,
      { renderer, scene, camera } = ctx,
      c = camera.matrixWorld.elements;
    tmp.e.set(c[12], c[13], c[14]);
    tmp.d.set(c[8], c[9], c[10]);
    const jump = now || this.eye.distanceTo(tmp.e) > 0.02 * (1 + tmp.e.length()) + dt * 14 || this.look.dot(tmp.d) < 0.985;
    const bent = this.shape(tmp.e);
    for (let i = 0; i < 5; i++) this[BENT[i]] = jump ? bent[i] : damp(this[BENT[i]], bent[i], 2.5, dt);
    if (!jump && ctx.engine.frame % (tmp.e.length() > 24 && this.eye.distanceTo(tmp.e) < 0.05 ? 4 : 2)) return; // seen from the desk at rest a quarter of the frames is enough; shadows take the odd ones (engine.js)
    this.eye.copy(tmp.e);
    this.look.copy(tmp.d);
    this.seen = false;
    this.uniforms.uMirrorOn.value = 0;
    if (tmp.e.y < this.y + 0.004) return;
    // the camera's twin under the water: mirrored in space and again left to right, so triangles keep their winding
    camera.updateMatrixWorld();
    tmp.v0.multiplyMatrices(FLIP, camera.matrixWorldInverse);
    if (!this.frame(camera)) return;
    this.seen = true;
    this.uniforms.uMirrorOn.value = 1;
    this.uniforms.uMirror.value.copy(BIAS).multiply(tmp.proj).multiply(tmp.v0);
    cam.matrixWorldInverse.copy(tmp.v0).multiply(tmp.m.set(1, 0, 0, 0, 0, -1, 0, 2 * this.y, 0, 0, 1, 0, 0, 0, 0, 1));
    cam.matrixWorld.copy(cam.matrixWorldInverse).invert();
    // the bending lives in the projection, so the light still falls on the true shapes. u: from the building toward the eye, p: to the right
    const { flat: k, narrow: w, deep, shift, aside } = this,
      dx = tmp.e.x - DOME.x,
      dz = tmp.e.z - DOME.z,
      l = Math.hypot(dx, dz) || 1,
      ux = dx / l,
      uz = dz / l,
      px = uz,
      pz = -ux,
      xx = deep * ux * ux + w * px * px,
      xz = deep * ux * uz + w * px * pz,
      zz = deep * uz * uz + w * pz * pz;
    // prettier-ignore
    tmp.m.set(
      xx, 0, xz, DOME.x + ux * shift + px * aside - xx * DOME.x - xz * DOME.z,
      0, k, 0, this.y * (1 - k),
      xz, 0, zz, DOME.z + uz * shift + pz * aside - xz * DOME.x - zz * DOME.z,
      0, 0, 0, 1,
    );
    const P = cam.projectionMatrix.copy(tmp.proj).multiply(cam.matrixWorldInverse).multiply(tmp.m).multiply(cam.matrixWorld);
    // clip at the water with an oblique near plane (Lengyel, for any projective matrix)
    tmp.plane.normal.set(0, 1, 0);
    tmp.plane.constant = -this.y;
    tmp.plane.applyMatrix4(cam.matrixWorldInverse);
    const inv = cam.projectionMatrixInverse.copy(P).invert(),
      i = inv.elements,
      n = tmp.plane.normal,
      c0 = n.x,
      c1 = n.y,
      c2 = n.z,
      c3 = tmp.plane.constant,
      e = P.elements;
    const sx = Math.sign(c0 * i[0] + c1 * i[1] + c2 * i[2] + c3 * i[3]),
      sy = Math.sign(c0 * i[4] + c1 * i[5] + c2 * i[6] + c3 * i[7]);
    const Q = tmp.q.set(sx, sy, 1, 1).applyMatrix4(inv),
      f = (2 * (e[3] * Q.x + e[7] * Q.y + e[11] * Q.z + e[15] * Q.w)) / (c0 * Q.x + c1 * Q.y + c2 * Q.z + c3 * Q.w);
    e[2] = f * c0 - e[3];
    e[6] = f * c1 - e[7];
    e[10] = f * c2 - e[11];
    e[14] = f * c3 - e[15];
    inv.copy(P).invert();
    const rt = this.rt,
      vw = this.vw,
      vh = this.vh;
    rt.viewport.set(0, 0, vw, vh);
    rt.scissor.set(0, 0, vw, vh);
    rt.scissorTest = true;
    const old = renderer.getRenderTarget(),
      need = renderer.shadowMap.needsUpdate,
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(tmp.col);
    renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(ctx.u.uSkyColor.value, 1);
    const info = renderer.info.render,
      calls = info.calls,
      tris = info.triangles;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(old);
    this.cost.calls = info.calls - calls;
    this.cost.triangles = info.triangles - tris;
    renderer.setClearColor(tmp.col, alpha);
    renderer.shadowMap.needsUpdate = need;
  }
  /** Fit projection and viewport to the part of the picture the water covers. False when it cannot be seen. */
  frame(camera) {
    const { tmp } = this,
      near = camera.near,
      pts = tmp.pts;
    let n = 0;
    tmp.m.multiplyMatrices(camera.projectionMatrix, tmp.v0);
    const list = this.outline;
    let x0 = 9,
      x1 = -9,
      y0 = 9,
      y1 = -9;
    for (const p of list) pts[n++].copy(p).applyMatrix4(tmp.m);
    const count = n;
    const take = (x, y, w) => {
      x /= w;
      y /= w;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    };
    for (let i = 0; i < count; i++) {
      const p = pts[i],
        q = pts[(i + 1) % count];
      if (p.w > near) take(p.x, p.y, p.w);
      if (p.w > near !== q.w > near) {
        const t = (near - p.w) / (q.w - p.w);
        take(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, near);
      }
    }
    if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1 || x1 <= x0) return false;
    const mx = 0.03 + (x1 - x0) * 0.04,
      my = 0.03 + (y1 - y0) * 0.06;
    x0 = Math.max(-1.04, x0 - mx);
    x1 = Math.min(1.04, x1 + mx);
    y0 = Math.max(-1.04, y0 - my);
    y1 = Math.min(1.04, y1 + my);
    // about one and a half texels to a screen pixel, never more than the target holds
    const { W, H } = this.ctx.engine;
    this.vw = Math.max(48, Math.min(this.size, Math.ceil(((x1 - x0) / 2) * W * 1.5))) | 0;
    this.vh = Math.max(48, Math.min(this.size, Math.ceil(((y1 - y0) / 2) * H * 1.5))) | 0;
    const sx = 2 / (x1 - x0),
      sy = 2 / (y1 - y0);
    tmp.crop.set(sx, 0, 0, -(x1 + x0) / (x1 - x0), 0, sy, 0, -(y1 + y0) / (y1 - y0), 0, 0, 1, 0, 0, 0, 0, 1);
    tmp.proj.multiplyMatrices(tmp.crop, camera.projectionMatrix);
    this.uniforms.uMirrorRect.value.set(this.vw / this.size, this.vh / this.size, 0.75 / this.size, 0);
    return true;
  }
  dispose() {
    this.rt.dispose();
  }
}
