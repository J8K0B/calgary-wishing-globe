import { MeshBasicMaterial, Vector3, WebGLRenderTarget } from 'three';
import { HOME, dirOf } from '../core/camera/pose.js';
import { clamp, DEG } from '../core/random.js';

// The photographer. For a still or a film the world holds its breath: the ordinary loop draws nothing, the picture gets a
// shape of its own (as if the screen had it, so desk and lamps move to where they look best in it), and the camera stands
// where the photographer wants it. Nothing of this touches the camera rig, so afterwards the visitor looks from where they were.
//
//   const s = new Studio(ctx, 1080, 1350);      s.stand({ view: 'globe' }); s.pass(); const canvas = s.still(); s.close();
//   view   'globe'  the whole globe on its desk, from its best side     'here'  what the visitor sees now
const Y = new Vector3(0, 1, 0),
  dir = new Vector3(),
  P = new Vector3(),
  side = new Vector3(),
  up = new Vector3(),
  ray = new Vector3();
let open = null;

export class Studio {
  /** live: draw on the page's own canvas, which takes this shape meanwhile. */
  constructor(ctx, w, h, { live = false, aperture = 1 } = {}) {
    const { engine, quality, touch, camera } = ctx,
      { pilot } = ctx.rig;
    if (open || engine.lost) throw new Error('The camera is in use.');
    open = this;
    this.ctx = ctx;
    this.live = live;
    this.w = w;
    this.h = h;
    this.aperture = aperture;
    this.near = 0;
    this.was = {
      cssW: engine.cssW,
      cssH: engine.cssH,
      W: engine.W,
      H: engine.H,
      aspect: camera.aspect,
      unit: engine.post.unit,
      paused: quality.paused,
      marked: touch.marked,
    };
    this.seen = {
      T: pilot.T.x.clone(),
      P: pilot.P.clone(),
      tan: pilot.tan,
      lens: { ...pilot.lens },
      az: pilot.az.x,
      air: pilot.air,
      inside: ctx.view.inside,
      focus: ctx.view.focus,
    };
    engine.tick = () => {};
    quality.paused = true;
    ctx.ema.seal(true); // what leaves the globe never shows a wish
    touch.hover = touch.marked = null;
    ctx.u.uHoverAmt.value = 0;
    if (live) {
      // the large targets of the screen are given back until the film is over: a phone has no room for both
      for (const t of [engine.inner, engine.main]) {
        t.depthTexture?.dispose();
        t.dispose();
      }
      engine.due = null;
      engine.renderer.setPixelRatio(1);
      engine.renderer.setSize(w, h, false);
      engine.inner = engine.target(w, h, quality.s.msaa, true);
      engine.main = engine.target(w, h, quality.s.msaa);
      engine.post.unit = 1;
      engine.post.resize(w, h, quality.s);
    }
    Object.assign(engine, { cssW: w, cssH: h, W: w, H: h });
    camera.aspect = w / h;
    ctx.bus.emit('resize', { w, h });
  }

  /** Where the camera stands. turn, lift: radians from the pose; near: nearer (< 1) or farther (> 1); side: units to the right. */
  stand({ view = 'globe', turn = 0, lift = 0, near = 1, wide = 1, drop = 0 } = {}) {
    const { ctx, seen } = this,
      { camera, roomFrame } = ctx,
      { pilot } = ctx.rig,
      v = ctx.view;
    let T, d, tan, az, el;
    if (view === 'globe') {
      T = P.copy(pilot.home.T);
      T.y += drop;
      az = pilot.home.az;
      el = pilot.home.el;
      d = HOME;
      tan = pilot.lens.open;
    } else {
      T = P.copy(seen.T);
      dir.subVectors(seen.P, seen.T);
      d = dir.length();
      el = Math.asin(clamp(dir.y / d, -1, 1));
      az = Math.hypot(dir.x, dir.z) < 0.05 * d ? seen.az : Math.atan2(dir.x, dir.z);
      const k = seen.inside ? 'near' : 'open';
      tan = (seen.tan * pilot.lens[k]) / seen.lens[k]; // the same view, had the screen this shape
    }
    az += turn;
    el += lift;
    d *= near;
    tan *= wide;
    dirOf(az, el, dir);
    camera.position.copy(T).addScaledVector(dir, d);
    camera.lookAt(T);
    camera.updateMatrixWorld(true);
    camera.fov = (2 * Math.atan(tan)) / DEG;
    const r = camera.position.length(),
      inside = seen.inside && view === 'here',
      f = view === 'globe' ? d - 8.5 : (this.near ||= this.#subject(T, d)) * near;
    camera.near = inside ? clamp(Math.min(0.05 * f, 0.5 * seen.air), 0.012, 0.07) : clamp(0.3 * Math.min(r - 10, d), 0.012, 3);
    camera.far = inside ? 24 : 260;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    if (view === 'globe') {
      roomFrame.quaternion.setFromAxisAngle(Y, az);
      roomFrame.position.set(0, 0, 0);
      roomFrame.updateMatrixWorld(true);
    }
    v.focus = f;
    v.dist = d;
    v.target.copy(T);
    camera.userData.aperture = this.aperture * Math.min(1, 0.9 / Math.max(0.35, Math.sqrt(f)));
    if (inside) {
      v.shadowRadius = clamp(1.2 * f + 0.3, 1.4, 9.6);
      v.shadowCenter.copy(camera.position).addScaledVector(dir, -f * 1.12);
    } else {
      v.shadowRadius = 9.6;
      v.shadowCenter.set(0, -1, 0);
    }
    return this;
  }

  /** How far away the thing is that the picture is about: the nearest one around its middle, as a hand-held camera would choose. */
  #subject(T, d) {
    const { field } = this.ctx.rig,
      { camera } = this.ctx;
    if (!field?.ready || !this.seen.inside) return d;
    let best = Infinity;
    side.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.785,
        k = i ? 0.075 : 0;
      ray
        .copy(dir)
        .negate()
        .addScaledVector(side, Math.cos(a) * k)
        .addScaledVector(up, Math.sin(a) * k)
        .normalize();
      const h = field.march(camera.position, ray, 0.02, d * 3);
      if (h > d * 0.4) best = Math.min(best, h);
    }
    return best < Infinity ? clamp(best, d * 0.45, d * 2.2) : d;
  }

  /** Time passes: everything moves on but the camera and the rocking of a shaken globe. */
  pass(dt = 1 / 60) {
    const { engine, systems, u, wobble } = this.ctx;
    engine.frame++;
    engine.time += dt;
    u.uTime.value = engine.time;
    for (const q of engine.updaters) if (q !== systems.camera) q.update(dt, engine.time);
    wobble.x = wobble.y = wobble.z = 0;
    systems.snow?.prepass();
    return this;
  }
  /** Shadows, the lake's mirror and fresh ink for the view as it is now. */
  #ready() {
    const { engine } = this.ctx;
    for (const f of engine.prepasses) f(0, engine.time);
    engine.fitShadow();
  }

  /** One still as a canvas. supersample 1..2 for finer edges. */
  still(supersample = 1) {
    this.#ready();
    return this.ctx.engine.capture(this.w, this.h, { supersample });
  }
  /** One frame on the page's canvas (live), counted afresh like any other. */
  draw() {
    const { engine, renderer } = this.ctx,
      { passes } = engine.stats;
    this.#ready();
    renderer.info.reset();
    engine.mark.calls = engine.mark.triangles = 0;
    for (const k in passes) passes[k].calls = passes[k].triangles = 0;
    engine.draw(null);
  }

  /** The outline of globe and base, as an opaque shape on nothing. Take it right after the still. */
  outline() {
    const { w, h } = this,
      { engine, renderer, room, roomFrame, camera } = this.ctx,
      rt = new WebGLRenderTarget(w, h, { samples: 4 }),
      white = new MeshBasicMaterial({ color: 0xffffff });
    const { background } = room,
      seen = roomFrame.visible,
      auto = renderer.shadowMap.needsUpdate,
      px = new Uint8ClampedArray(w * h * 4),
      cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    room.background = null;
    roomFrame.visible = false;
    room.overrideMaterial = white;
    renderer.shadowMap.needsUpdate = false;
    try {
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(room, camera);
      renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
    } finally {
      room.background = background;
      roomFrame.visible = seen;
      room.overrideMaterial = null;
      renderer.shadowMap.needsUpdate = auto;
      renderer.setClearColor(0x000000, 1);
      renderer.setRenderTarget(null);
      rt.dispose();
      white.dispose();
      engine.held = 1;
    }
    const c = cv.getContext('2d'),
      up = Object.assign(document.createElement('canvas'), { width: w, height: h });
    up.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
    c.translate(0, h);
    c.scale(1, -1);
    c.drawImage(up, 0, 0);
    up.width = 0;
    return cv;
  }

  close() {
    if (open !== this) return;
    open = null;
    const { ctx, was, live } = this,
      { engine, quality, camera, touch, bus } = ctx;
    delete engine.tick;
    quality.paused = was.paused;
    quality.settle(1200);
    touch.marked = was.marked;
    ctx.ema.seal(false);
    if (engine.lost) return;
    if (live) {
      // measures the page afresh: it may have been turned meanwhile
      engine.W = engine.H = 0;
      engine.resize(true);
    } else {
      Object.assign(engine, { cssW: was.cssW, cssH: was.cssH, W: was.W, H: was.H, held: 1 });
      camera.aspect = was.aspect;
      bus.emit('resize', { w: was.cssW, h: was.cssH });
    }
    engine.shadowDirty = true;
  }
}
