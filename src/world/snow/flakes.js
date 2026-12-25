import {
  WebGLRenderTarget,
  FloatType,
  UnsignedIntType,
  HalfFloatType,
  RGBAFormat,
  RGBAIntegerFormat,
  RedFormat,
  NearestFilter,
  LinearFilter,
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  ShaderMaterial,
  NoBlending,
  NormalBlending,
  DoubleSide,
  GLSL3,
  Mesh,
  Points,
  Scene,
  OrthographicCamera,
  BufferGeometry,
  InstancedBufferGeometry,
  BufferAttribute,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { CrystalAtlas } from './crystals.js';
import {
  COLS,
  NEAR_ROWS,
  FAR_ROWS,
  NEAR,
  BOX,
  BOX_MACRO,
  AHEAD,
  GRID,
  CELL,
  SIM_VS,
  SIM_FS,
  FAR_VS,
  FAR_FS,
  NEAR_VS,
  NEAR_FS,
} from './flakes.glsl.js';
import { GROUND, WATER, R } from '../../core/layout.js';
import { sight } from '../../core/sight.js';
import { PLAN_HALF } from '../../core/topdown.js';
import { clamp, damp, smoothstep } from '../../core/random.js';

const ROWS = NEAR_ROWS + FAR_ROWS,
  SEA = 2700; // about how many cubic units of water lie over the land
const LAND = 128; // samples across the plan of the bare land

/** The flakes: one small simulation pass a frame, then up to three draw calls. Which weather there is, snow.system.js decides. */
export class Flakes {
  constructor(ctx) {
    this.ctx = ctx;
    const { renderer, u } = ctx;
    const gl = renderer.getContext();
    // Positions need full floats. Where those cannot be drawn into, the same bits travel through integer textures, which every WebGL 2 device can write.
    this.int = ctx.flags.params.get('snowint') === '1' || !renderer.extensions.has('EXT_color_buffer_float');
    this.state = [this.target(), this.target()];
    if (!this.int) {
      // some drivers offer the extension but refuse two such buffers at once
      const old = renderer.getRenderTarget();
      renderer.setRenderTarget(this.state[0]);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      renderer.setRenderTarget(old);
      if (!ok) {
        this.state.forEach((t) => t.dispose());
        this.int = true;
        this.state = [this.target(), this.target()];
      }
    }
    this.create();
    const defines = this.int ? { SNOW_INT: 1 } : {};
    this.atlas = new CrystalAtlas(renderer, ctx.quality.tier === 'high' ? 1 : 0.5);
    this.land = new DataTexture(new Uint16Array(LAND * LAND).fill(DataUtils.toHalfFloat(WATER)), LAND, LAND, RedFormat, HalfFloatType);
    this.land.minFilter = this.land.magFilter = LinearFilter;
    this.land.wrapS = this.land.wrapT = ClampToEdgeWrapping;
    this.land.needsUpdate = true;
    this.landRow = 0;

    const shared = {
      // the same objects in every program
      ...u,
      tPos: { value: this.state[0].textures[0] },
      tVel: { value: this.state[0].textures[1] },
      uCam: { value: new Vector3() },
      uBox: { value: BOX },
    };
    this.sim = {
      ...shared,
      tGround: { value: this.land },
      uDt: { value: 0 },
      uErupt: { value: 0 },
      uPhase: { value: 0 },
      uDrive: { value: 0 },
      uLiftNear: { value: 0 },
      uBreeze: { value: 0.72 },
      uSlow: { value: 1 },
      uStay: { value: new Vector3() },
      uFrame: { value: 0 },
      uStart: { value: 1 },
      uGrav: { value: ctx.gravity },
      uSlosh: { value: new Vector3() },
      uStir: { value: new Vector4() },
      uKick: { value: new Vector4() },
      uCall: { value: new Vector2() },
      uWhirl: { value: new Vector4() },
      uWhirlOf: { value: new Vector3(0.45, 3.4, 0) },
      uBurstAt: { value: [0, 1, 2, 3].map(() => new Vector4()) },
      uBurstOf: { value: [0, 1, 2, 3].map(() => new Vector4()) },
    };
    this.look = {
      ...shared,
      tAtlas: { value: this.atlas.texture },
      uView: { value: new Vector2(900, 2) },
      uNear: { value: 0 },
      uThick: { value: 0 },
      uSize: { value: 1 },
      uShutter: { value: 1 / 50 },
      uFade: { value: 0 },
      uFlash: { value: [0, 1, 2].map(() => new Vector4()) },
      uFlashCol: { value: [0, 1, 2].map(() => new Vector3()) },
      uMode: { value: 0 },
      uClear: { value: new Vector2() },
      uLensAt: { value: new Vector3(8, 0, 0.016) },
      uCell: { value: new Vector2() },
      uRest: { value: new Vector4() },
    };
    const make = (name, vertexShader, fragmentShader, uniforms, o) =>
      new ShaderMaterial({
        name,
        glslVersion: GLSL3,
        defines: { ...defines, TILE_PX: this.atlas.density.toFixed(1), COARSEST: this.atlas.coarsest.toFixed(2) },
        vertexShader,
        fragmentShader,
        uniforms,
        ...o,
      });

    // ---- simulation
    const tri = new BufferGeometry();
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.pass = new Mesh(tri, make('snow-water', SIM_VS, SIM_FS, this.sim, { depthTest: false, depthWrite: false, blending: NoBlending }));
    this.pass.frustumCulled = false;
    this.passScene = new Scene();
    this.passScene.add(this.pass);
    this.passCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // ---- far flakes: points, soft from afar, crystals from a few units on
    const ice = { transparent: true, premultipliedAlpha: true, blending: NormalBlending };
    const ids = new Float32Array(COLS * FAR_ROWS);
    for (let i = 0; i < ids.length; i++) ids[i] = i;
    const fg = new BufferGeometry();
    fg.setAttribute('position', new BufferAttribute(ids, 1));
    fg.boundingSphere = new Sphere(new Vector3(), R);
    this.far = new Points(fg, make('snow-far', FAR_VS, FAR_FS, this.look, { ...ice, depthWrite: false }));
    this.far.name = 'snow-far';
    this.far.renderOrder = 20;
    // ---- near crystals, and crystals at rest round a macro camera: the same plates, two draws. They write depth, so the lens treats them as things.
    const quad = (n) => {
      const g = new InstancedBufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
      g.setIndex([0, 1, 2, 2, 1, 3]);
      g.instanceCount = n;
      g.boundingSphere = new Sphere(new Vector3(), R);
      return g;
    };
    const plates = make('snow-crystals', NEAR_VS, NEAR_FS, this.look, { ...ice, depthWrite: true, side: DoubleSide });
    this.near = new Mesh(quad(NEAR), plates);
    this.near.name = 'snow-near';
    this.near.renderOrder = 22;
    this.lying = new Mesh(quad(GRID * GRID), plates);
    this.lying.name = 'snow-lying';
    this.lying.renderOrder = 21;
    this.near.onBeforeRender = (r, s, c, g, m) => {
      this.look.uMode.value = 0;
      m.uniformsNeedUpdate = true;
    };
    this.lying.onBeforeRender = (r, s, c, g, m) => {
      this.look.uMode.value = 1;
      m.uniformsNeedUpdate = true;
    };
    // Flakes measure themselves in the pixels of whatever picture is being drawn: the screen, a postcard, the globe within the globe.
    this.far.onBeforeRender = (r, s, c, g, m) => {
      const rt = r.getRenderTarget(),
        h = rt ? rt.viewport.w : ctx.engine.H;
      this.look.uView.value.set(0.5 * h * c.projectionMatrix.elements[5], clamp(h / 430, 1.4, 4));
      m.uniformsNeedUpdate = true;
    };
    for (const o of [this.far, this.near, this.lying]) {
      o.frustumCulled = false;
      o.matrixAutoUpdate = false;
      ctx.scene.add(o);
    }
    this.near.visible = this.lying.visible = false;

    this.count = ctx.quality.s.flakes;
    this.shown = this.count;
    this.frameNo = 0;
    this.room = this.floor = this.closeUp = 0;
    this.cursor = 0;
    this.cursorNear = 0;
    this.had = 0;
    this.restart = true;
    this.bursts = [];
    this.flashes = [];
    this.restAmount = 0;
    this.look.uFade.value = this.count;
    this.v = new Vector3();
  }
  target() {
    const o = {
      depthBuffer: false,
      count: 2,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      generateMipmaps: false,
      ...(this.int
        ? { type: UnsignedIntType, format: RGBAIntegerFormat, internalFormat: 'RGBA32UI' }
        : { type: FloatType, format: RGBAFormat }),
    };
    return new WebGLRenderTarget(COLS, ROWS, o);
  }
  get rows() {
    return NEAR_ROWS + Math.ceil(this.shown / COLS);
  }
  /** Once for every picture: how many flakes there are, where the near ones live, what lies before the lens. dt: seconds since the last one. */
  frame(dt, w) {
    const { ctx, sim, look } = this,
      { camera } = ctx;
    this.plotLand();
    // The number of flakes follows the quality governor one by one, never all at once.
    const step = Math.max(256, 14000 * dt);
    this.shown += clamp(this.count - this.shown, -step, step);
    look.uFade.value = this.shown;
    this.far.geometry.setDrawRange(0, Math.ceil(this.shown));

    // Near flakes. In the diorama their box surrounds the camera. Close up it is small, dense, stands before the lens, and time
    // runs slower in it: so every few seconds a single crystal drifts through the picture, and slowly enough to be admired.
    const D = camera.position.length(),
      near = Math.min(8, ctx.view.focus ?? 8),
      macro = smoothstep(2.2, 0.6, near) * (D < R ? 1 : 0);
    const box = (this.box = look.uBox.value = damp(look.uBox.value, BOX + (BOX_MACRO - BOX) * macro, 2.5, dt)),
      k = (this.closeUp = (BOX - box) / (BOX - BOX_MACRO)),
      mid = look.uCam.value;
    camera
      .getWorldDirection(mid)
      .multiplyScalar(AHEAD * k)
      .add(camera.position);
    sim.uSlow.value = 1 - 0.6 * k;
    const close = D < R + BOX + 0.4 ? 1 : 0;
    look.uNear.value = close;
    this.near.visible = close > 0;
    look.uClear.value.set(0.05 + (0.15 + 0.135 * macro) * near, 0.1 + (0.26 + 0.16 * macro) * near); // close up a flake halfway to the subject is a small sharp crystal; next to the lens it would be a white blot on the writing
    this.room = close ? this.roomAround(mid) : 0;
    const eye = sight(ctx);
    look.uLensAt.value.set(eye.focus, eye.lens, eye.wide);

    look.uThick.value = w.murk;
    look.uSize.value = this.count < 20000 ? 1.12 : 1;
    this.flash(dt);
    this.lie(dt, w);
  }
  /** One small step of the water. w: what the weather and the shaking do to it. */
  advance(dt, w) {
    const { sim, room, closeUp: k, box } = this,
      { renderer } = this.ctx,
      mid = this.look.uCam.value;
    // How many near flakes: as many for the size of their box as the rest of the water holds, and more of them the closer one looks.
    const inAir = Math.max((w.called * 0.78 + (this.shown - w.called) * w.thick) / SEA, 0.3 + 3.2 * w.falling ** 0.8);
    // Each that lands lies there for eight seconds or so before it falls again, so more must be called than are to be seen in the air.
    const air = room / (room + 3.5 * sim.uSlow.value * this.floor * (1 - Math.min(1, w.thick * 3)) + 0.01);
    const want = Math.min(NEAR, ((3.1 * inAir * (1 - k) + 26 * Math.sqrt(inAir) * k) * room) / (air + 0.01)),
      lift = ((this.shown / SEA) * room * (1.6 + 6 * k)) / NEAR;
    this.had += (want - this.had) * (1 - Math.exp(-0.9 * dt));
    sim.uCall.value.set(want, w.called);
    sim.uLiftNear.value = Math.min(1, lift * w.kickShare);
    sim.uStay.value.set(lift * w.thick, clamp(((want - this.had) / Math.max(want, 12)) * 2.5 - 0.1), air);

    sim.uStart.value = this.restart ? 1 + w.thick : 0;
    this.restart = false;
    sim.uDt.value = Math.min(dt, 0.15);
    sim.uFrame.value = this.frameNo = (this.frameNo + 1) % 800000;
    sim.uErupt.value = w.erupt;
    sim.uPhase.value = w.phase;
    sim.uDrive.value = w.drive;
    sim.uBreeze.value = 0.72 * (1 - 0.85 * Math.min(1, w.thick * 2));
    sim.uSlosh.value.copy(w.slosh);
    sim.uStir.value.copy(w.stir);
    sim.uKick.value.copy(w.kick);
    sim.uWhirl.value.copy(w.whirl);
    sim.uWhirlOf.value.copy(w.whirlOf);
    sim.uWhirlOf.value.z = w.whirlOf.z / Math.max(1000, this.shown - w.called);
    for (let i = 0; i < 4; i++) {
      const b = this.bursts.shift();
      sim.uBurstOf.value[i].z = 0;
      if (!b) continue;
      const free = Math.max(1, this.shown - w.called),
        n = Math.min(b.n, free * 0.5);
      this.cursor = (this.cursor + n * 2) % Math.max(1, free - n * 2);
      const freeN = Math.max(1, NEAR - want);
      this.cursorNear = (this.cursorNear + b.n) % Math.max(1, freeN - b.n);
      const inBox = Math.max(Math.abs(b.at[0] - mid.x), Math.abs(b.at[1] - mid.y), Math.abs(b.at[2] - mid.z)) < box * 0.9;
      sim.uBurstAt.value[i].set(b.at[0], b.at[1], b.at[2], b.radius);
      sim.uBurstOf.value[i].set(w.called + this.cursor, inBox ? want + this.cursorNear : 1e6, n, b.power);
    }
    const from = this.state[0],
      to = this.state[1],
      rt = renderer.getRenderTarget(),
      clear = renderer.autoClear;
    sim.tPos.value = from.textures[0];
    sim.tVel.value = from.textures[1];
    to.viewport.set(0, 0, COLS, this.rows);
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    renderer.render(this.passScene, this.passCam);
    renderer.setRenderTarget(rt);
    renderer.autoClear = clear;
    this.state.reverse();
    sim.tPos.value = to.textures[0];
    sim.tVel.value = to.textures[1];
  }
  /** One soft pulse of light over the flakes nearest to a point. */
  flash(dt) {
    for (let i = 0; i < 3; i++) {
      const s = this.flashes[i],
        p = this.look.uFlash.value[i],
        c = this.look.uFlashCol.value[i];
      if (!s) {
        p.w = 0;
        continue;
      }
      s.t += s.t ? dt : Math.min(dt, s.seconds * 0.35); // seen at least once, however slow the machine
      const x = s.t / s.seconds;
      if (x >= 1) {
        this.flashes.splice(i--, 1);
        continue;
      }
      const k = Math.sin(Math.PI * Math.pow(x, 0.55)) ** 2; // up fast, down slowly, once
      p.set(s.at[0], s.at[1], s.at[2], s.r);
      c.set(s.color.r * k * 4, s.color.g * k * 4, s.color.b * k * 4);
    }
  }
  /** Crystals lying about: only while the lens is close to a surface. */
  lie(dt, w) {
    const { ctx, look, v } = this,
      c = ctx.camera,
      macro = c.position.length() < R;
    let want = 0;
    if (macro) {
      c.getWorldDirection(v);
      const reach = Math.min(0.55, ctx.view.focus ?? 1),
        x = c.position.x + v.x * reach,
        z = c.position.z + v.z * reach;
      const top = ctx.topdown.heightAt(x, z),
        lift = c.position.y - Math.max(top, WATER);
      if (top > -4.9 && lift > -0.1) want = clamp(1.5 - lift * 1.9) * clamp(w.cover * 1.8 - 0.15) * (1 - w.wild);
      look.uCell.value.set(Math.floor(x / CELL), Math.floor(z / CELL));
      look.uRest.value.set(x, Math.max(top, WATER), z, 0);
    }
    this.restAmount = damp(this.restAmount, want, w.wild > 0.1 ? 7 : 1.6, dt);
    if (this.restart) this.restAmount = want;
    look.uRest.value.w = this.restAmount;
    this.lying.visible = this.restAmount > 0.02;
  }
  /** Cubic units of open water in the box round the lens, from 64 samples; and square units of ground in it (floor). */
  roomAround(p) {
    const { ctx, box } = this;
    let n = 0,
      m = 0;
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 4; k++) {
        const x = p.x + (i - 1.5) * box * 0.5,
          z = p.z + (k - 1.5) * box * 0.5,
          h = Math.max(ctx.topdown.heightAt(x, z), GROUND - 0.4);
        if (Math.abs(h - p.y) < box * 1.12 && x * x + z * z < 88) m++;
        for (let j = 0; j < 4; j++) {
          const y = p.y + (j - 1.5) * box * 0.5;
          if (y > h && x * x + y * y + z * z < 90) n++;
        }
      }
    this.floor = m * (box / 2) ** 2;
    return (n / 64) * (2 * box) ** 3;
  }
  /** The bare land on a coarse grid, a few rows a frame: the floor under roofs. */
  plotLand() {
    if (this.landRow >= LAND) return;
    const t0 = performance.now(),
      { terrain } = this.ctx,
      d = this.land.image.data,
      at = (i) => ((i + 0.5) / LAND - 0.5) * 2 * PLAN_HALF;
    do {
      const z = at(this.landRow);
      for (let i = 0; i < LAND; i++) {
        const x = at(i);
        d[this.landRow * LAND + i] = DataUtils.toHalfFloat(x * x + z * z < 92 ? terrain.heightAt(x, z) : GROUND);
      }
    } while (++this.landRow < LAND && performance.now() - t0 < 2);
    if (this.landRow >= LAND) this.land.needsUpdate = true;
  }
  /** An integer sampler may never meet three's empty stand-in texture, so both targets must exist before anything reads them. */
  create() {
    for (const t of this.state) this.ctx.renderer.initRenderTarget(t);
  }
  /** After a lost context everything on the card is gone: paint the atlas and scatter the snow again. */
  restore() {
    this.create();
    this.atlas.paint();
    this.land.needsUpdate = true;
    this.restart = true;
  }
  dispose() {
    for (const t of this.state) t.dispose();
    this.atlas.dispose();
    this.land.dispose();
    this.pass.geometry.dispose();
    this.pass.material.dispose();
    for (const o of [this.far, this.near, this.lying]) {
      o.removeFromParent();
      o.geometry.dispose();
      o.material.dispose();
    }
  }
}
