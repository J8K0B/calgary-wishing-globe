import { IcosahedronGeometry, Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER } from '../../core/layers.js';
import { R, WATER } from '../../core/layout.js';
import { clamp, smoothstep } from '../../core/random.js';
import { Mirror } from '../../world/land/ground/mirror.js';
import { Cast, LIGHT, LITTLE, TINY } from './cast.js';

// The world in the tiny globe, taken with a second camera. There is no second world: where the visitor stands at p before the
// little globe, the second camera stands at (p - at) * K before the big one, looking the same way with the same eyes. What it
// sees is what a globe K times smaller must show, so the Dome turns as one walks round it.
//
// The picture is cut to the ball, in one of two square targets as large as the ball is on the screen. Larger than that, it is
// taken at the size of the screen, in the target that waits for the room and is idle while the camera is under the glass.
const SIZES = [256, 512],
  WIDE = 9.6,
  STALE = 40,
  SOON = 6; //  for shadows: half the width of the land, and how many seconds old they may be, seen from outside and by somebody on the way in
const BUTTON = 90,
  PLATE = 480; // CSS pixels: a ball smaller than a button shows land, houses, snow and sky, but no horses; one as large as a plate shows the mountains as they look from the desk
const THICK = 0.06,
  within = (c) => smoothstep(R + 4, R - 2, c.position.length()); // as snow.system.js has it
const GLINTS = ['tMirror', 'uMirror', 'uMirrorRect', 'uMirrorOn'];

export class Little {
  /** prize: where it stands (place.js). */
  constructor(ctx, prize, K) {
    this.ctx = ctx;
    this.at = prize.at;
    this.K = K;
    this.cast = new Cast(ctx, prize.frame, prize.id);
    const eye = (this.eye = new PerspectiveCamera());
    eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
    this.lens = new Matrix4();
    this.targets = [];
    this.lumps = [];
    this.px = 0;
    this.box = new Vector4();
    this.v = new Vector3();
    this.map = null;
    this.taken = -1e9;
    this.waits = false; // the shadows are new, and no picture has been taken with them yet
    this.light = { matrix: new Matrix4(), bias: 0, normalBias: 0, dir: new Vector3() };
    this.was = {
      matrix: new Matrix4(),
      at: new Vector3(),
      dir: new Vector3(),
      centre: new Vector3(),
      sun: new Vector3(),
      target: new Vector3(),
      river: [],
    };
    this.cost = { calls: 0, triangles: 0 };
  }

  /** Stand before the big globe as `camera` stands before the little one. Returns how many pixels wide the ball is, 0 if it cannot be seen. */
  aim(camera) {
    const { eye, at, K, v, box } = this,
      { W, H } = this.ctx.engine,
      m = eye.matrixWorld.copy(camera.matrixWorld),
      e = m.elements,
      P = camera.projectionMatrix.elements;
    e[12] = (e[12] - at[0]) * K;
    e[13] = (e[13] - at[1]) * K;
    e[14] = (e[14] - at[2]) * K;
    eye.matrixWorldInverse.copy(m).invert();
    eye.position.set(e[12], e[13], e[14]);
    eye.quaternion.copy(camera.quaternion);
    eye.fov = camera.fov;
    eye.aspect = camera.aspect;
    const D = (this.distance = eye.position.length()),
      lim = R * 1.006 + (3 * D) / (P[5] * H);
    v.set(0, 0, 0).applyMatrix4(eye.matrixWorldInverse);
    this.px = 0;
    if (D < lim * 1.02) return 0;
    // the ball's edges, as tangents from the middle of the picture
    const edge = (p, s) => {
      const a = Math.atan2(p, -v.z) + s * Math.asin(Math.min(1, lim / Math.hypot(p, v.z)));
      return Math.abs(a) < 1.5 ? Math.tan(a) : Math.sign(a) * 14;
    };
    if (v.z > 0 && D > lim * 1.5) return 0;
    const x0 = edge(v.x, -1),
      x1 = edge(v.x, 1),
      y0 = edge(v.y, -1),
      y1 = edge(v.y, 1);
    box.set(x0, x1, y0, y1);
    if (x1 * P[0] < -1 || x0 * P[0] > 1 || y1 * P[5] < -1 || y0 * P[5] > 1) return 0;
    return (this.px = (Math.max(x1 - x0, y1 - y0) * P[5] * H) / 2);
  }

  target(n) {
    const { engine, quality } = this.ctx,
      i = n <= SIZES[0] ? 0 : 1;
    let t = this.targets[i];
    if (t && t.samples !== quality.s.msaa) {
      this.#free(t);
      t = null;
    }
    return t || (this.targets[i] = engine.target(SIZES[i], SIZES[i], quality.s.msaa, true));
  }
  #free(t) {
    t.depthTexture.dispose();
    t.dispose();
  }

  /** soon: somebody is on the way in, and will see them from near. */
  #old(now, soon) {
    const { map, waits, light, ctx } = this;
    return !waits && (!map || now - this.taken > (soon ? SOON : STALE) || light.dir.distanceToSquared(ctx.u.uSunDir.value) > 1e-4);
  }
  /** Its shadows anew, if they are too old. They are those of the whole land and have a frame of their own, in which the last picture stays: both at once is too much for a phone.
   *  Returns whether it was done; the picture comes next. */
  renew(now, soon) {
    if (!this.#old(now, soon)) return false;
    const { ctx, eye } = this,
      { renderer, scene } = ctx,
      { shadowMap } = renderer,
      first = !this.map, // on the way to the shelf, when most is to be drawn: the shadows of the animals and the people follow a moment later
      target = renderer.getRenderTarget(),
      need = shadowMap.needsUpdate,
      clear = renderer.autoClear;
    this.cast.gather();
    if (first) this.cast.still();
    this.#shade(true);
    eye.layers.set(LIGHT); // nobody is there but the sun
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    renderer.render(scene, eye);
    renderer.setRenderTarget(target);
    renderer.autoClear = clear;
    this.#unshade(now);
    if (first) this.taken += 1.5 - STALE;
    ctx.engine.shadowRests = true;
    this.cast.strike();
    shadowMap.needsUpdate = need;
    return (this.waits = true);
  }
  /** Take the picture. aim() comes first. */
  take(camera, now, whole = false) {
    const { ctx, eye, box, cast, lens } = this,
      { renderer, scene, engine } = ctx,
      full = whole || this.px > SIZES[1] * 0.94,
      near = clamp(0.3 * (this.distance - R), 0.012, 3),
      far = this.distance + 12;
    const info = renderer.info.render,
      calls = info.calls,
      tris = info.triangles,
      P = camera.projectionMatrix.elements;
    const tiny = !whole && this.px < BUTTON * engine.dpr;
    let rt, tall;
    cast.gather();
    if (full) {
      // the whole screen's worth, of which only the ball is drawn
      rt = engine.main;
      tall = rt.height;
      eye.projectionMatrix.copy(camera.projectionMatrix);
      const e = eye.projectionMatrix.elements;
      e[10] = -(far + near) / (far - near);
      e[14] = (-2 * far * near) / (far - near);
      const { width: w, height: h } = rt,
        a = clamp((box.x * P[0]) / 2 + 0.5),
        b = clamp((box.y * P[0]) / 2 + 0.5),
        c = clamp((box.z * P[5]) / 2 + 0.5),
        d = clamp((box.w * P[5]) / 2 + 0.5);
      rt.scissorTest = true;
      rt.scissor.set(
        Math.floor(a * w),
        Math.floor(c * h),
        Math.max(1, Math.ceil((b - a) * w) + 1),
        Math.max(1, Math.ceil((d - c) * h) + 1),
      );
    } else {
      rt = this.target(this.px * 1.06);
      const s = Math.max(box.y - box.x, box.w - box.z) / 2,
        x = (box.x + box.y) / 2,
        y = (box.z + box.w) / 2;
      tall = rt.height / P[5] / s; // as if it were cut from a picture so tall
      eye.projectionMatrix.makePerspective((x - s) * near, (x + s) * near, (y + s) * near, (y - s) * near, near, far);
    }
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.near = near;
    eye.far = far;
    lens.copy(eye.projectionMatrix);
    eye.layers.set(whole ? LAYER.MAIN : tiny ? TINY : LITTLE);
    if (whole) cast.whole(eye);
    else if (!tiny) cast.small(this.px > PLATE * engine.dpr);
    this.#sky(tall);
    this.#steam(whole ? 1 : 0);
    this.#snow(whole ? 1 : clamp((this.px / 900) ** 1.2 / Math.sqrt(engine.dpr), 0.04, 1));
    const old = renderer.getRenderTarget(),
      need = renderer.shadowMap.needsUpdate;
    this.#shade(this.#old(now, false)); // from here the shadows are those of the whole land. New only for a photograph, otherwise renew() has seen to it
    this.#river(rt, tiny);
    renderer.setRenderTarget(rt);
    renderer.render(scene, eye);
    renderer.setRenderTarget(old);
    this.#river(null);
    this.#unshade(now);
    renderer.shadowMap.needsUpdate = need;
    this.#snow(0);
    this.#steam(-1);
    this.#sky(0);
    cast.strike();
    rt.scissorTest = false;
    this.texture = rt.texture;
    this.cost.calls = info.calls - calls;
    this.cost.triangles = info.triangles - tris;
    this.waits = false;
    if (whole && !this.fresh) cast.reckon(this.cost.triangles);
    return this.texture;
  }

  // ---- what measures itself in pixels or turns to the camera -------------------------------------------------------------
  /** Steam rises next door, where the donuts are, so its lumps are fine ones now. From the desk they are plain (detail 1), in the small picture plainer still (0). -1 puts them back. */
  #steam(detail) {
    const mesh = this.ctx.systems.vapour?.mesh;
    if (!mesh) return;
    if (detail < 0) {
      mesh.geometry = this.was.lump;
      return;
    }
    if (!this.lumps[detail]) {
      const g = new IcosahedronGeometry(1, detail);
      g.deleteAttribute('uv');
      g.deleteAttribute('normal');
      this.lumps[detail] = mergeVertices(g, 1e-4);
      g.dispose();
    }
    this.was.lump = mesh.geometry;
    mesh.geometry = this.lumps[detail];
  }
  #sky(tall) {
    const { scene } = this.ctx,
      { eye, was, v } = this,
      stars = (this.stars ??= scene.getObjectByName('stars')),
      moon = (this.moon ??= scene.getObjectByName('moon'));
    if (!stars) return;
    const px = stars.material.uniforms.uPx,
      un = moon?.material.uniforms;
    if (!tall) {
      px.value = was.px;
      if (un?.uAlpha) {
        un.uAlpha.value.z = was.seen;
        moon.matrix.copy(was.moon);
        moon.matrixWorldNeedsUpdate = true;
      }
      return;
    }
    was.px = px.value;
    px.value = (tall / 900) * (1 + 0.55 * clamp((40 - this.distance) / 30));
    if (!un?.uAlpha) return;
    // the painted dome has only an inside, and the moon is a disc that looks at whoever looks at it
    was.seen = un.uAlpha.value.z;
    (was.moon ??= new Matrix4()).copy(moon.matrix);
    const { at, right, up, F } = (this.disc ??= { at: new Vector3(), right: new Vector3(), up: new Vector3(), F: new Vector3() }),
      size = v.setFromMatrixColumn(moon.matrix, 0).length();
    at.setFromMatrixPosition(moon.matrix);
    F.copy(eye.position).sub(at).normalize();
    right.set(F.z, 0, -F.x).normalize();
    up.crossVectors(F, right);
    un.uAlpha.value.z = was.seen * smoothstep(0.02, 0.24, -F.dot(at) / at.length());
    this.cast.notes.set(moon, un.uAlpha.value.z > 0.004);
    moon.matrix.makeBasis(right, up, F).scale(v.setScalar(size)).setPosition(at);
    moon.matrixWorldNeedsUpdate = true;
  }
  /** share: how many of the flakes, for a small picture fewer. 0 puts everything back. */
  #snow(share) {
    const { ctx, was, eye } = this,
      { snow } = ctx.systems,
      f = snow?.flakes;
    if (!f) return;
    const { look, far } = f,
      haze = ctx.u.uHaze.value;
    if (!share) {
      look.uNear.value = was.near;
      look.uFade.value = f.shown;
      far.geometry.setDrawRange(0, Math.ceil(f.shown));
      haze.w = was.haze;
      return;
    }
    was.haze = haze.w;
    haze.w -= THICK * (snow.weather?.drive || 0) * (within(ctx.camera) - within(eye)); // a storm is thicker for whoever stands in it
    was.near = look.uNear.value;
    look.uNear.value = 0;
    const n = Math.ceil(f.shown * share);
    look.uFade.value = n;
    far.geometry.setDrawRange(0, n);
  }

  // ---- the river ---------------------------------------------------------------------------------------------------------
  /** The river mirrors the Dome for the big camera. For the little one it needs a second mirror, or the first would show the wrong side of things. */
  #river(rt, still) {
    const { ctx, eye, was } = this,
      river = ctx.systems.river,
      u = ctx.river?.uniforms;
    if (!river?.mirror || !u) return;
    if (!rt) {
      for (let i = 0; i < 4; i++) u[GLINTS[i]].value = was.river[i];
      u.uSquash.value.set(was.river[4], was.river[5]);
      if (u.uDeep) u.uDeep.value = was.river[6];
      return;
    }
    for (let i = 0; i < 4; i++) was.river[i] = u[GLINTS[i]].value;
    was.river[4] = u.uSquash.value.x;
    was.river[5] = u.uSquash.value.y;
    was.river[6] = u.uDeep?.value ?? 1;
    if (still) {
      u.uMirrorOn.value = 0;
      return;
    }
    if (!this.mirror) {
      this.stand = Object.create(ctx.engine, { W: { value: 0, writable: true }, H: { value: 0, writable: true } });
      this.mirror = new Mirror(Object.create(ctx, { camera: { value: eye }, engine: { value: this.stand } }), WATER, river.ice.outline);
    }
    const { mirror, stand } = this;
    stand.W = rt.width;
    stand.H = rt.height;
    mirror.render(0.03, this.fresh);
    for (let i = 0; i < 4; i++) u[GLINTS[i]].value = mirror.uniforms[GLINTS[i]].value;
    u.uSquash.value.set(mirror.flat, mirror.narrow);
    if (u.uDeep) u.uDeep.value = mirror.deep;
  }

  // ---- shadows -----------------------------------------------------------------------------------------------------------
  /** The big shadow map is fitted to whatever the visitor looks at, now a shelf in the booth. The little world has one of its own, of the whole land. */
  #shade(fresh) {
    const { ctx, was, light } = this,
      { engine, renderer, view } = ctx,
      { sun, fit, casters } = engine,
      { shadow } = sun,
      c = shadow.camera;
    was.map = shadow.map;
    was.matrix.copy(shadow.matrix);
    was.bias = shadow.bias;
    was.normalBias = shadow.normalBias;
    shadow.map = this.map;
    this.fresh = fresh;
    shadow.matrix.copy(light.matrix);
    if (!this.fresh) {
      shadow.bias = light.bias;
      shadow.normalBias = light.normalBias;
      renderer.shadowMap.needsUpdate = false;
      return;
    }
    was.r = fit.r;
    was.at.copy(fit.at);
    was.dir.copy(fit.dir);
    was.dirty = engine.shadowDirty;
    was.radius = view.shadowRadius;
    was.centre.copy(view.shadowCenter);
    was.casters = casters?.radius;
    was.sun.copy(sun.position);
    was.target.copy(sun.target.position);
    was.half = c.right;
    was.far = c.far;
    was.near = c.near;
    was.drawn = engine.stats.passes.shadow.triangles;
    view.shadowRadius = WIDE;
    view.shadowCenter.set(0, -1, 0);
    fit.r = 0;
    engine.shadowRests = false;
    engine.fitShadow();
    renderer.shadowMap.needsUpdate = true;
  }
  #unshade(now) {
    const { ctx, was, light } = this,
      { engine, view, u } = ctx,
      { sun, fit, casters } = engine,
      { shadow } = sun,
      c = shadow.camera;
    if (this.fresh) {
      this.taken = now;
      this.map = shadow.map;
      light.matrix.copy(shadow.matrix);
      light.bias = shadow.bias;
      light.normalBias = shadow.normalBias;
      light.dir.copy(u.uSunDir.value);
      fit.r = was.r;
      fit.at.copy(was.at);
      fit.dir.copy(was.dir);
      engine.shadowDirty = was.dirty;
      this.cast.dark = engine.stats.passes.shadow.triangles - was.drawn;
      view.shadowRadius = was.radius;
      view.shadowCenter.copy(was.centre);
      if (was.casters) casters.choose(was.casters);
      sun.position.copy(was.sun);
      sun.target.position.copy(was.target);
      sun.target.updateMatrixWorld();
      sun.updateMatrixWorld();
      c.left = c.bottom = -was.half;
      c.right = c.top = was.half;
      c.near = was.near;
      c.far = was.far;
      c.updateProjectionMatrix();
    }
    shadow.map = was.map;
    shadow.matrix.copy(was.matrix);
    shadow.bias = was.bias;
    shadow.normalBias = was.normalBias;
  }
  /** The quality has changed, or the visitor has gone: give the memory back. */
  release() {
    for (const t of this.targets) if (t) this.#free(t);
    this.targets.length = 0;
    this.map?.depthTexture?.dispose();
    this.map?.dispose();
    this.map = null;
    this.waits = false;
    this.mirror?.dispose();
    this.mirror = null;
    this.texture = null;
  }
  dispose() {
    this.release();
    for (const g of this.lumps) g?.dispose();
    this.cast.dispose();
  }
}
