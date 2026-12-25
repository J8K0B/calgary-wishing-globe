import {
  WebGLRenderTarget,
  HalfFloatType,
  RGBAFormat,
  LinearFilter,
  NearestFilter,
  OrthographicCamera,
  ShaderMaterial,
  Mesh,
  PlaneGeometry,
  Scene,
  NoBlending,
  DoubleSide,
  DataUtils,
  ClampToEdgeWrapping,
} from 'three';
import { LAYER } from './layers.js';
import { R_IN } from './layout.js';

// Looking straight down once, we record how high the highest solid thing is at each spot.
// That one picture gives us: snow only where the sky is open, soft contact occlusion,
// a floor for falling flakes, and a floor for the camera.
export const PLAN_HALF = 9.6;
const SIZE = 1024;

export class TopDown {
  constructor(renderer, u) {
    this.renderer = renderer;
    this.u = u;
    const opt = {
      type: HalfFloatType,
      format: RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      generateMipmaps: false,
    };
    this.raw = new WebGLRenderTarget(SIZE, SIZE, { ...opt, minFilter: NearestFilter, magFilter: NearestFilter });
    this.a = new WebGLRenderTarget(SIZE / 4, SIZE / 4, { ...opt, depthBuffer: false });
    this.b = new WebGLRenderTarget(SIZE / 4, SIZE / 4, { ...opt, depthBuffer: false });
    this.c = new WebGLRenderTarget(SIZE / 4, SIZE / 4, { ...opt, depthBuffer: false });
    this.out = new WebGLRenderTarget(SIZE, SIZE, { ...opt, depthBuffer: false });
    // Looking down with top and bottom swapped: image right = +x, image up = +z, so uv = xz / (2*HALF) + .5
    this.camera = new OrthographicCamera(-PLAN_HALF, PLAN_HALF, -PLAN_HALF, PLAN_HALF, 0.1, 22);
    this.camera.position.set(0, 10, 0);
    this.camera.rotation.set(-Math.PI / 2, 0, 0);
    this.camera.updateMatrixWorld(true);
    this.heightMat = new ShaderMaterial({
      side: DoubleSide,
      blending: NoBlending,
      vertexShader: `varying float y; void main(){ vec4 w = vec4(position,1.);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        w = modelMatrix * w; y = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4(y, y, y, 1.); }',
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qs = new Scene();
    this.qs.add(this.quad);
    this.qc = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const pass = (frag, uniforms) =>
      new ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
        vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 u; ${frag}`,
      });
    this.blur = pass(
      `uniform sampler2D t; uniform vec2 d; void main(){ float s=0., w=0.; for(int i=-8;i<=8;i++){ float k=exp(-float(i*i)/24.); s+=textureLod(t,u+d*float(i),0.).r*k; w+=k; } gl_FragColor=vec4(s/w); }`,
      { t: { value: null }, d: { value: null } },
    );
    this.pack = pass(
      'uniform sampler2D r, a, b; void main(){ gl_FragColor = vec4(texture2D(r,u).r, texture2D(a,u).r, texture2D(b,u).r, 1.); }',
      { r: { value: null }, a: { value: null }, b: { value: null } },
    );
    this.cpu = null; // Float32Array SIZE/4 squared, highest solid height
  }
  draw(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qs, this.qc);
  }
  /** Re-record the plan. Call after the static world is complete (or changes for good). heightAt() knows it once `read` has resolved. */
  capture(scene) {
    const { renderer } = this;
    const prev = renderer.getRenderTarget(),
      bg = scene.background,
      env = scene.environment,
      sh = renderer.shadowMap.autoUpdate,
      need = renderer.shadowMap.needsUpdate;
    scene.background = null;
    scene.overrideMaterial = this.heightMat;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    this.camera.layers.set(LAYER.SOLID);
    renderer.setRenderTarget(this.raw);
    renderer.setClearColor(0x000000, 0);
    renderer.clearColor?.();
    // clear to a very low height, not zero
    const gl = renderer.getContext();
    gl.clearColor(-5, -5, -5, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(scene, this.camera);
    scene.overrideMaterial = null;
    scene.background = bg;
    scene.environment = env;
    const px = 1 / SIZE;
    const blur = (src, w) => {
      this.blur.uniforms.t.value = src.texture;
      this.blur.uniforms.d.value = { x: w * px, y: 0 };
      this.draw(this.blur, this.c);
      return (dst) => {
        this.blur.uniforms.t.value = this.c.texture;
        this.blur.uniforms.d.value = { x: 0, y: w * px };
        this.draw(this.blur, dst);
      };
    };
    blur(this.raw, 1.2)(this.a); // ~0.1 units
    blur(this.a, 6)(this.b); //    ~0.5 units
    this.pack.uniforms.r.value = this.raw.texture;
    this.pack.uniforms.a.value = this.a.texture;
    this.pack.uniforms.b.value = this.b.texture;
    this.draw(this.pack, this.out);
    renderer.autoClear = ac;
    this.u.uTopMap.value = this.out.texture;
    this.read = this.readback();
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = sh;
    renderer.shadowMap.needsUpdate = need;
  }
  async readback() {
    const n = SIZE / 4,
      buf = new Uint16Array(n * n * 4);
    try {
      await this.renderer.readRenderTargetPixelsAsync(this.a, 0, 0, n, n, buf); // asked for now, handed over when it is there: the page does not wait
      const cpu = new Float32Array(n * n);
      for (let i = 0; i < n * n; i++) cpu[i] = DataUtils.fromHalfFloat(buf[i * 4]);
      this.cpu = cpu;
      this.n = n;
    } catch (e) {
      console.warn('[topdown] no readback', e);
    }
  }
  /** Height of the highest solid thing near (x, z), slightly blurred; -5 outside the globe. */
  heightAt(x, z) {
    if (!this.cpu) return -5;
    const n = this.n,
      i = Math.floor((x / (2 * PLAN_HALF) + 0.5) * n),
      j = Math.floor((z / (2 * PLAN_HALF) + 0.5) * n);
    if (i < 0 || j < 0 || i >= n || j >= n || Math.hypot(x, z) > R_IN) return -5;
    return this.cpu[j * n + i];
  }
  dispose() {
    for (const t of [this.raw, this.a, this.b, this.c, this.out]) t.dispose();
  }
}
