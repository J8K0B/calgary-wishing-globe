import {
  Mesh,
  NearestFilter,
  Object3D,
  ShaderMaterial,
  WebGLRenderer,
  WebGLRenderTarget,
  HalfFloatType,
  LinearFilter,
  ClampToEdgeWrapping,
  MirroredRepeatWrapping,
  DepthTexture,
  UnsignedIntType,
  PCFShadowMap,
  UnsignedByteType,
  Scene,
  Group,
  PerspectiveCamera,
  DirectionalLight,
  Vector3,
  Vector4,
  NoToneMapping,
} from 'three';
import { Post, fullscreenTriangle } from './post.js';
import { Framing } from './framing.js';
import { LAYER } from './layers.js';
import { R } from './layout.js';
import { flags } from './flags.js';
import { Programs } from './works/programs.js';
import { Rehearsal } from './works/rehearsal.js';

// Frame order:
//   1 updates        clock, wind, creatures, camera, LOD
//   2 prepasses      snow simulation, river reflection, ink atlas, lamp plan
//   3 shadow map     cached; refreshed when the light or the view moves, else on a cadence set by the quality tier and the distance
//   4 interior       everything under the glass, into an HDR target with depth
//   5 room           desk, base and glass; the glass refracts the interior image (camera outside only)
//   6 post           depth of field on whatever the camera sees, bloom, tone, paper: to the screen
//
// Also here: `warm()` (compile and upload everything before the curtain rises), `capture()` (stills), counts per pass in
// `stats.passes`, and what is needed to survive a lost context. Programs that are not ready yet: see works/programs.js.
const SHADOW_RADII = [1.4, 2, 2.9, 4.2, 6.2, 9.6];
const nextFrame = () => new Promise((r) => (document.hidden ? setTimeout(r, 16) : requestAnimationFrame(() => r())));
const pass = () => ({ calls: 0, triangles: 0, last: 0, lastTriangles: 0 });
/** Put everything in its place in the world. three.js does this again for every picture it draws of a scene, and for what is hidden too;
 *  here it happens once a frame (tick), and what is hidden waits until it shows itself. */
function place(o, force) {
  if (o.updateMatrixWorld !== Object3D.prototype.updateMatrixWorld) return o.updateMatrixWorld(force); // skins and cameras keep more than a place
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) {
      if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
      else o.matrixWorld.copy(o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  for (let i = 0, c = o.children; i < c.length; i++)
    if (c[i].visible) place(c[i], force);
    else if (force) c[i].matrixWorldNeedsUpdate = true;
}

export class Engine {
  /** replace: the canvas may be exchanged for another one like it, engine.canvas (see below). */
  constructor(canvas, { u, quality, bus, replace = false }) {
    this.u = u;
    this.quality = quality;
    this.bus = bus;
    const open = (canvas, keep) =>
      new WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        stencil: false,
        depth: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: keep,
      });
    let renderer = open(canvas, flags.still);
    // Drawn by the processor (a virtual machine, a test browser)? Then frames are few whatever we give up, so keep them good.
    const gl = renderer.getContext(),
      info = gl.getExtension('WEBGL_debug_renderer_info');
    const chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(chip);
    quality.know(chip);
    if (this.software) {
      quality.limit = 2;
      if (replace && !flags.still) {
        // its pictures reach the screen between the browser's own beats (unseen); whoever copies one from there, like the card on the Share slip, has to find it at any time
        const own = canvas.cloneNode(false);
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.replaceWith(own);
        renderer = open((canvas = own), true);
      }
    }
    this.canvas = canvas;
    this.renderer = renderer;
    renderer.toneMapping = NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    renderer.debug.checkShaderErrors = !!import.meta.env?.DEV; // asking for errors makes the browser wait for each compiler
    renderer.setClearColor(0x000000, 1);
    this.gated = false; //   the app sets it: what has no program yet is left out of the picture instead of holding up the page
    this.curtain = false; // the app sets it at the start: everything moves, nothing is drawn yet
    this.busy = null; //     a promise while a processor that does the drawing itself still works on the last picture

    this.scene = new Scene();
    this.scene.name = 'interior';
    this.room = new Scene();
    this.room.name = 'room';
    this.programs = new Programs(renderer, [this.scene, this.room], () => !!this.busy);
    this.rehearsal = new Rehearsal(this);
    // Desk, lamp and window hang here. The camera rig turns and tips this group so the globe seems to turn and wobble
    // while everything under the glass stays put in world space.
    this.roomFrame = new Group();
    this.roomFrame.name = 'room-frame';
    this.room.add(this.roomFrame);
    this.camera = new PerspectiveCamera(35, 1, 0.1, 100);
    this.camera.userData.aperture = 1;
    /** Written by the camera rig every frame. */
    this.view = { inside: false, focus: 10, target: new Vector3(), dist: 40, tier: 'desk', shadowCenter: new Vector3(), shadowRadius: 9.6 };

    this.sun = new DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(quality.s.shadow, quality.s.shadow);
    this.sun.shadow.camera.layers.set(LAYER.SHADOW);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target);
    this.fit = { r: 0, at: new Vector3(1e9, 0, 0), dir: new Vector3(), x: new Vector3(), y: new Vector3() };

    this.framing = new Framing();
    this.reach = null; // set by image.system.js: what part of the world inside the glass shows in this window
    this.post = new Post(renderer, u, this.framing);
    this.prepasses = []; // (dt, t) => void, run before the interior is drawn
    this.updaters = []; //  { update(dt, t) }
    this.time = 0;
    this.frame = 0;
    this.running = false;
    this.lost = false;
    this.stats = {
      calls: 0,
      triangles: 0,
      points: 0,
      ms: 0,
      passes: { shadow: pass(), interior: pass(), room: pass(), post: pass() },
      prepasses: [],
    };
    this.times = new Float32Array(120); // the last frame intervals in ms
    this.mark = { calls: 0, triangles: 0 };
    this.shadowDirty = true;
    this.held = 0;
    this.meanwhile = null; // set by image.system.js: builds one more thing in its finest detail, false when none is left
    this.casters = null; // casters.js: which meshes throw the shadows of what stands still
    this.scissor = new Vector4();
    this.centre = new Vector3();
    this.watchShadow();
    this.buildTargets();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      bus.emit('context:lost');
    });
    // three's own listener ran first
    canvas.addEventListener('webglcontextrestored', () => {
      this.watchShadow();
      this.programs.watch();
      this.rehearsal.forget();
      this.lens = false;
      this.lost = false;
      this.shadowDirty = true;
      this.held = 1;
      bus.emit('context:restored');
    });
    this.building = true;
    const built = () => {
      this.building = false;
    };
    bus.on('ready', built);
    bus.on('entered', built);
    bus.on('quality', () => this.requality());
    this.onResize = () => {
      this.resizeAt = performance.now();
    };
    addEventListener('resize', this.onResize);
    addEventListener('orientationchange', this.onResize);
  }

  // ---- targets ---------------------------------------------------------------------------------
  /** A picture with its depth. `mirrored` for the world inside: the glass bends some looks past its edge, and there the picture goes on as its own reflection. */
  target(w, h, samples, mirrored = false) {
    const wrap = mirrored ? MirroredRepeatWrapping : ClampToEdgeWrapping,
      rt = new WebGLRenderTarget(w, h, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: wrap,
        wrapT: wrap,
        samples,
        generateMipmaps: false,
        storeMultisampledDepthBuffer: false,
      });
    rt.depthTexture = new DepthTexture(w, h, UnsignedIntType);
    return rt;
  }
  buildTargets() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight,
      dpr = this.quality.dprFor(w * h),
      samples = this.quality.s.msaa;
    this.cssW = w;
    this.cssH = h;
    this.dpr = dpr;
    this.resizeAt = 0;
    const W = Math.max(2, Math.floor(w * dpr)),
      H = Math.max(2, Math.floor(h * dpr));
    if (W !== this.W || H !== this.H || samples !== this.samples) {
      this.due = { w, h, dpr };
      if (!this.software || this.curtain || !this.pictures) this.stretch();
      this.W = W;
      this.H = H;
      this.samples = samples;
      for (const t of [this.inner, this.main]) {
        t?.depthTexture?.dispose();
        t?.dispose();
      }
      this.inner = this.target(W, H, samples, true);
      this.main = this.target(W, H, samples);
    }
    this.post.unit = dpr;
    this.post.resize(W, H, this.quality.s);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.held = 1; // draw at once
  }
  /** A canvas that changes its size is black until something is drawn on it. Where that takes a while, it keeps its old picture, and its old size, until the new one is ready. */
  stretch() {
    const { due } = this;
    if (!due) return;
    this.due = null;
    this.renderer.setPixelRatio(due.dpr);
    this.renderer.setSize(due.w, due.h, false);
  }
  resize(force) {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    if (!force && w === this.cssW && h === this.cssH && this.quality.dprFor(w * h) === this.dpr) {
      this.resizeAt = 0;
      return;
    }
    this.buildTargets();
    this.bus.emit('resize', { w, h });
  }
  /** The governor or the visitor changed the quality: rebuild only what differs. */
  requality() {
    const s = this.quality.s,
      { shadow } = this.sun;
    if (shadow.mapSize.x !== s.shadow) {
      shadow.map?.depthTexture?.dispose();
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(s.shadow, s.shadow);
      this.fit.r = 0;
      this.shadowDirty = true;
    }
    if (this.quality.dprFor(this.cssW * this.cssH) !== this.dpr || s.msaa !== this.samples) this.resize(true);
    else this.post.resize(this.W, this.H, s);
  }

  /** Screen rectangle covered by the glass, so the interior is only shaded where it shows. */
  glassRect() {
    const c = this.camera,
      s = this.scissor.set(0, 0, this.W, this.H),
      D = c.position.length(),
      lim = R * 1.02;
    if (this.view.inside || D <= lim * 1.05) return s;
    const v = this.centre.set(0, 0, 0).applyMatrix4(c.matrixWorldInverse),
      ty = Math.tan((c.fov * Math.PI) / 360) / (c.zoom || 1),
      tx = ty * c.aspect;
    const side = (p, t, sign) => {
      // where a line of sight grazes the ball, in one slice through it
      const d2 = p * p + v.z * v.z - lim * lim;
      if (d2 <= 0) return sign;
      const a = Math.atan2(p, -v.z) + sign * Math.atan2(lim, Math.sqrt(d2)); // close to the glass and looking past it, this line may run sideways or back
      return a > 1.55 ? 9 : a < -1.55 ? -9 : Math.tan(a) / t;
    };
    const f = (q, n) => Math.max(0, Math.min(n, (q * 0.5 + 0.5) * n));
    const x0 = Math.floor(f(side(v.x, tx, -1), this.W)),
      x1 = Math.ceil(f(side(v.x, tx, 1), this.W)),
      y0 = Math.floor(f(side(v.y, ty, -1), this.H)),
      y1 = Math.ceil(f(side(v.y, ty, 1), this.H));
    return s.set(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  }

  // ---- shadows ---------------------------------------------------------------------------------
  /** Aim the shadow camera at the part of the world being looked at, so close views get crisp shadows.
   *  Size and position move in whole texels and in steps, so edges never crawl and a slow camera does not redraw the map on every frame. */
  fitShadow() {
    const { view, sun, fit } = this,
      dir = this.u.uSunDir.value,
      size = this.quality.s.shadow,
      want = Math.min(9.6, view.shadowRadius),
      // Seen from the desk, a rabbit's shadow moves less than a pixel in several frames. Not in the even frames: those draw the river's mirror (ground/mirror.js).
      every = this.quality.s.shadowEvery * (flags.still || this.u.uShake.value > 0.02 || view.dist < 9 ? 1 : view.dist < 24 ? 2 : 6),
      due = flags.still || this.frame % every === every - 1;
    if (this.shadowRests) {
      // the little globe has been drawn in this frame, or its shadows (eggs/globelet): both are too much for a phone, and ours are good for one more
      this.shadowRests = false;
      this.shadowDirty ||= due;
      return;
    }
    let r = fit.r;
    if (!(want <= r) || want < r * 0.6) r = SHADOW_RADII.find((x) => x >= want - 1e-4) ?? 9.6;
    const texel = (2 * r) / size,
      step = texel * Math.max(1, Math.round((r * 0.14) / texel)),
      c = view.shadowCenter;
    if (r !== fit.r || dir.distanceToSquared(fit.dir) > 6e-7 || c.distanceTo(fit.at) > step) {
      const x = fit.x.set(0, 1, 0).cross(dir);
      if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
      x.normalize();
      const y = fit.y.crossVectors(dir, x),
        a = Math.round(c.dot(x) / texel) * texel,
        b = Math.round(c.dot(y) / texel) * texel,
        d = c.dot(dir);
      this.casters?.choose(r, c);
      fit.r = r;
      fit.dir.copy(dir);
      fit.at.copy(c);
      this.shadowDirty = true;
      const t = sun.target.position.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(dir, d);
      sun.position.copy(t).addScaledVector(dir, 16);
      sun.target.updateMatrixWorld();
      sun.updateMatrixWorld();
      const s = sun.shadow.camera;
      s.left = s.bottom = -r;
      s.right = s.top = r;
      s.near = 0.5;
      s.far = 16 + Math.min(18, r * 2.2 + 1.5);
      s.updateProjectionMatrix(); // what lies far behind the lit spot throws no shadow on it
      sun.shadow.normalBias = 0.35 * texel + 0.004;
      sun.shadow.bias = ((-0.00015 - texel * 0.02) * 33.5) / (s.far - s.near);
    }
    sun.color.copy(this.u.uSunColor.value);
    sun.intensity = 1;
    if (this.shadowDirty || due) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
  }
  /** Count shadow draws apart from the picture they are drawn for. */
  watchShadow() {
    const sm = this.renderer.shadowMap,
      draw = sm.render,
      { renderer } = this;
    sm.render = (lights, scene, camera) => {
      const r = renderer.info.render,
        c = r.calls,
        t = r.triangles;
      draw.call(sm, lights, scene, camera);
      const p = this.stats.passes.shadow;
      p.calls += r.calls - c;
      p.triangles += r.triangles - t;
      this.mark.calls += r.calls - c;
      this.mark.triangles += r.triangles - t;
    };
  }
  lap(p) {
    const r = this.renderer.info.render,
      m = this.mark;
    p.calls += r.calls - m.calls;
    p.triangles += r.triangles - m.triangles;
    m.calls = r.calls;
    m.triangles = r.triangles;
  }

  // ---- the frame -------------------------------------------------------------------------------
  /** One frame: what moves is moved, then drawn, onto the screen or into a target of the same size.
   *  Whoever calls this by hand (the film, a test) gets the whole picture and waits for it; the loop passes gated, and waits for nothing. */
  tick(dt, out = null, gated = false) {
    if (this.lost) return;
    const { renderer, u, stats } = this;
    if (this.resizeAt && performance.now() - this.resizeAt > 80) this.resize(); // once the window has stopped changing
    this.frame++;
    // A machine that draws a few frames a second still keeps the true time: what moves is moved in several small steps.
    const n = Math.max(1, Math.ceil(dt / 0.067)),
      part = dt / n;
    dt = Math.min(dt, 0.067);
    for (let k = 0; k < n; k++) {
      this.time += part;
      u.uTime.value = this.time;
      for (let i = 0; i < this.updaters.length; i++) this.updaters[i].update(part, this.time);
    }
    this.ticks = (this.ticks ?? 0) + 1;
    if (this.curtain) return;
    if (!out) this.stretch();
    // The poster is printed ten times a second. In between the last sheet stays on the screen.
    if (this.post.look.poster >= 1 && !flags.still) {
      this.held += part * n;
      if (this.held < 0.1) return;
      this.held = this.held > 0.2 ? 0 : this.held - 0.1;
    }
    renderer.info.reset();
    this.mark.calls = this.mark.triangles = 0;
    for (const k in stats.passes) {
      const p = stats.passes[k];
      p.calls = p.triangles = 0;
    }
    const { scene, room } = this;
    this.programs.poll();
    place(scene, false);
    place(room, false);
    scene.matrixWorldAutoUpdate = room.matrixWorldAutoUpdate = false;
    this.programs.gate = gated;
    try {
      this.pictured(dt, out);
    } finally {
      scene.matrixWorldAutoUpdate = room.matrixWorldAutoUpdate = true;
      this.programs.gate = false;
    }
    this.pictures = (this.pictures ?? 0) + 1;
    const r = renderer.info.render;
    stats.calls = r.calls;
    stats.triangles = r.triangles;
    stats.points = r.points;
    for (const k in stats.passes) {
      const p = stats.passes[k];
      if (p.calls) {
        p.last = p.calls;
        p.lastTriangles = p.triangles;
      }
    }
  }
  pictured(dt, out) {
    const { stats } = this;
    for (let i = 0; i < this.prepasses.length; i++) {
      const p = (stats.prepasses[i] ??= { ...pass(), fn: this.prepasses[i] });
      p.fn = this.prepasses[i];
      p.calls = p.triangles = 0;
      p.fn(dt, this.time);
      this.lap(p);
      if (p.calls) {
        p.last = p.calls;
        p.lastTriangles = p.triangles;
      }
    }
    this.fitShadow();
    this.draw(out);
  }
  /** Draw the current state. target null is the screen. */
  draw(target) {
    const { renderer, camera, view, inner, main, stats } = this,
      { passes } = stats;
    this.latest = target;
    // Under full frost there is only the frost to see: the world behind it need not be drawn.
    const ice = view.inside ? null : this.glassUniforms?.uFrost?.value;
    this.post.frost = ice?.x ?? 0;
    const { framing } = this,
      framed = framing.set(view.inside ? null : this.reach?.(framing.box) || null, this.W, this.H);
    if (!(ice && ice.x >= 0.97 && ice.z >= 1)) {
      inner.scissorTest = true;
      if (framed) {
        inner.viewport.set(0, 0, framing.w, framing.h);
        inner.scissor.copy(inner.viewport);
        framing.lend(camera);
      } else inner.scissor.copy(this.glassRect());
      try {
        renderer.setRenderTarget(inner);
        renderer.render(this.scene, camera);
      } finally {
        if (framed) {
          framing.giveBack(camera);
          inner.viewport.set(0, 0, this.W, this.H);
        }
      }
      inner.scissorTest = false;
      this.lap(passes.interior);
    }
    if (!view.inside) {
      if (this.glassUniforms) this.glassUniforms.tInterior.value = inner.texture;
      renderer.setRenderTarget(main);
      renderer.render(this.room, camera);
      this.lap(passes.room);
    }
    const o = (this.seen ??= {});
    o.color = (view.inside ? inner : main).texture;
    o.inner = inner;
    o.room = view.inside ? null : main;
    o.camera = camera;
    o.focus = view.focus;
    o.bloom = this.quality.s.bloom;
    o.time = this.time;
    this.post.run(o, target);
    this.lap(passes.post);
  }

  /** Render one still of the current scene at any size. Returns a canvas. Used by the postcard and photo mode.
   *  before(camera) may move the camera, after(camera) puts it back. supersample 1..2 draws larger and shrinks. */
  capture(w, h, { before, after, supersample = 1 } = {}) {
    const { renderer, camera, quality } = this,
      k = Math.max(1, Math.min(2, supersample)),
      pw = Math.round(w * k),
      ph = Math.round(h * k);
    const old = { inner: this.inner, main: this.main, W: this.W, H: this.H },
      aspect = camera.aspect,
      dof = quality.s.dof;
    const samples = pw * ph > 3.2e6 ? 2 : 4; // two such targets at four samples would not fit into a phone
    this.inner = this.target(pw, ph, samples, true);
    this.main = this.target(pw, ph, samples);
    this.W = pw;
    this.H = ph;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    quality.s.dof = Math.max(1, dof);
    this.post.resize(pw, ph, quality.s);
    const out = new WebGLRenderTarget(pw, ph, { type: UnsignedByteType, minFilter: LinearFilter, depthBuffer: false });
    let cv = Object.assign(document.createElement('canvas'), { width: pw, height: ph });
    try {
      before?.(camera);
      this.draw(out);
      const c = cv.getContext('2d'),
        rows = 256,
        px = new Uint8ClampedArray(pw * rows * 4),
        img = new ImageData(px, pw, rows),
        line = pw * 4,
        flip = new Uint8Array(px.length);
      for (let y = 0; y < ph; y += rows) {
        // a strip at a time: memory stays small
        const n = Math.min(rows, ph - y);
        renderer.readRenderTargetPixels(out, 0, ph - y - n, pw, n, flip);
        for (let i = 0; i < n; i++) px.set(flip.subarray((n - 1 - i) * line, (n - i) * line), i * line);
        for (let i = 3; i < n * line; i += 4) px[i] = 255;
        c.putImageData(img, 0, y, 0, 0, pw, n);
      }
      if (k > 1) {
        const small = Object.assign(document.createElement('canvas'), { width: w, height: h }),
          s = small.getContext('2d');
        s.imageSmoothingQuality = 'high';
        s.drawImage(cv, 0, 0, w, h);
        cv = small;
      }
    } finally {
      for (const t of [this.inner, this.main]) {
        t.depthTexture.dispose();
        t.dispose();
      }
      out.dispose();
      Object.assign(this, old);
      quality.s.dof = dof;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      after?.(camera);
      this.post.resize(this.W, this.H, quality.s);
      renderer.setRenderTarget(null);
      this.held = 1;
    }
    return cv;
  }
  /** World position of the interior surface at uv (0..1, y up) of the interior image, or null for sky. Reads the GPU: on taps only. */
  surfaceAt(ux, uy) {
    const d = this.post.readDepth(this.inner, ...this.framing.at(ux, uy));
    if (d <= 0 || d >= 0.99999) return null;
    return new Vector3(ux * 2 - 1, uy * 2 - 1, d * 2 - 1).unproject(this.camera);
  }

  // ---- before the curtain rises ----------------------------------------------------------------
  /** Compile every program and upload every mesh before it is needed, in slices of a few milliseconds and without waiting for any
   *  compiler. Call it behind the frost, again after adding things: what has been prepared once costs nothing.
   *  what: 'first' the room and the lens, for the first picture; 'seen' everything visible now; 'all' what is still hidden too.
   *  pause(): true while someone is using the globe. Only a machine whose processor does the drawing waits for that, for there each new program holds up the picture. */
  async warm(what = 'all', pause = null) {
    if (this.lost) return;
    const t0 = performance.now(),
      hidden = what === 'all';
    if (!this.lens) {
      this.lens = true;
      this.ask(this.post.programs());
    }
    await this.rehearsal.run(this.room, { hidden, pause });
    if (what !== 'first') await this.rehearsal.run(this.scene, { hidden, pause });
    await this.programs.settled();
    this.warmed = performance.now() - t0;
  }
  /** Ask for the programs of full-screen passes, [mesh, render target] pairs. They are ready after programs.settled(). */
  ask(pairs) {
    for (const [mesh, target] of pairs) {
      this.renderer.setRenderTarget(target);
      this.renderer.compile(mesh, this.post.cam);
    }
    this.renderer.setRenderTarget(null);
  }
  async compile(pairs) {
    if (this.lost) return;
    this.ask(pairs);
    await this.programs.settled();
  }
  /** Resolves when the next picture is on the screen. */
  async shown() {
    const n = (this.pictures ?? 0) + 1;
    while ((this.pictures ?? 0) < n && !this.lost) await nextFrame();
    await this.quiet();
    await nextFrame();
  }
  /** Resolves when the graphics processor has finished the last picture. Only a processor that draws by itself keeps anyone waiting. */
  async quiet() {
    while (this.busy) await this.busy;
    if (this.software) await this.programs.drained();
  }
  /** Draw something between two pictures. Where a processor does the drawing, nothing else is asked of it until it has finished: whoever did would wait, and the page with him. */
  async alone(draw) {
    while (this.busy) await this.busy;
    draw();
    if (this.software) await this.occupy();
  }
  occupy(then) {
    return (this.busy = this.programs.drained().then(async () => {
      // whatever happens: a picture that failed must not be the last one
      try {
        if (then) {
          then();
          await nextFrame();
          await new Promise((r) => setTimeout(r, 0));
        }
      } finally {
        // on the screen before anything new is drawn, or showing it would wait for that as well
        this.busy = null;
      }
    }));
  }
  /** Where a processor does the drawing, whoever shows a picture waits until it is finished, and the whole page with him, for up to a second each time.
   *  So there a frame is drawn out of sight; the page stays free, and when the picture is ready it is laid on the screen. */
  unseen(dt) {
    const { W, H } = this;
    if (this.sheet?.width !== W || this.sheet.height !== H) {
      this.sheet?.dispose();
      this.sheet = new WebGLRenderTarget(W, H, {
        type: UnsignedByteType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: false,
      });
    }
    const { sheet } = this;
    this.latest = null;
    this.tick(dt, sheet, this.gated);
    if (this.latest !== sheet) return; // nothing new: the photographer has the camera (share/studio.js), or the print waits for its next sheet
    // unless something newer was drawn by hand meanwhile
    this.occupy(() => {
      if (this.latest === sheet && this.W === W && this.H === H && !this.lost) this.lay(sheet);
    });
  }
  lay(sheet) {
    this.layer ??= Object.assign(
      new Mesh(
        fullscreenTriangle,
        new ShaderMaterial({
          name: 'lay',
          uniforms: { t: { value: null } },
          vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
          fragmentShader: 'uniform sampler2D t; void main(){ gl_FragColor = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }',
          depthTest: false,
          depthWrite: false,
        }),
      ),
      { frustumCulled: false },
    );
    this.stretch();
    this.layer.material.uniforms.t.value = sheet.texture;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.layer, this.post.cam);
  }

  // ---- the loop --------------------------------------------------------------------------------
  start(loop) {
    this.running = true;
    let last = performance.now();
    // Phones with fast screens: sixty frames are plenty, and they keep the phone cool. (90 Hz screens draw every beat.)
    const gap = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900) ? 9.5 : 0;
    let cost = 0,
      drawn = last,
      slow = 0;
    const f = (now) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(f);
      if (document.hidden || this.lost) {
        last = now;
        return;
      }
      if (this.busy) return; // one picture at a time: a queue of them would hold up the page
      const raw = now - last;
      if (raw < gap) return;
      // While the world is still being built behind the frost, a slow machine spends most of its time on building: more so where the same
      // processor has to draw as well. But the first picture never waits.
      if (this.building && !this.curtain) {
        if (drawn === last) cost = this.pictures ? Math.min(1500, raw) : 0;
        if (cost > 50 && now - drawn < cost * (this.software ? 6 : 3)) {
          last = now;
          return;
        }
      }
      slow = raw > 90 ? slow + 1 : 0; // one long frame is a hiccup, and time waits for it; several in a row are the pace of this machine
      const dt = Math.min(slow > 3 ? 1 : 0.066, (now - drawn) / 1000);
      last = drawn = now;
      this.quality.sample(raw);
      this.stats.ms = this.quality.ms;
      this.times[this.frame % this.times.length] = raw;
      if (this.quality.resting > 0) return;
      loop?.(raw);
      if (this.software && !this.curtain) this.unseen(dt);
      else this.tick(dt, null, this.gated);
    };
    this.raf = requestAnimationFrame(f);
    document.addEventListener('visibilitychange', () => {
      last = performance.now();
    });
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
