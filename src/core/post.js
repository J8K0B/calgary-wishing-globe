import {
  WebGLRenderTarget,
  HalfFloatType,
  LinearFilter,
  ShaderMaterial,
  NoBlending,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  Scene,
  OrthographicCamera,
  Vector2,
  Vector3,
  Vector4,
  Color,
  UnsignedByteType,
  NearestFilter,
  RedFormat,
} from 'three';
import { COC, HALF, REACH, SPREAD, BOKEH, Bend } from './post/optics.js';
import { BLOOM_FIRST, BLOOM_DOWN, BLOOM_UP, FINAL, paperTexture } from './post/grade.js';

// Post-processing: the lens, the light in it, and the paper the picture is printed on.
//
//   coc -> half -> low, reach -> bokeh      depth of field, one chain for whatever the camera sees (see post/optics.js)
//   bloom down and up                       starts from the half-size picture, so it costs little
//   final                                   mixes sharp and soft, then ripple, jewel, filmic curve, vignette, paper grain
//
// Every pass is one full-screen triangle. Outside the glass the chain runs once, on the finished picture of the room with the
// globe in it: blur follows the depth of the room where there is no glass, and that of the world under the glass where there is.
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const tri = new BufferGeometry();
tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));

const TAPS = [14, 24, 44]; // per quality level (settings.dof)
const straight = (u, v) => [u, v];
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Post {
  constructor(renderer, u, frame) {
    this.renderer = renderer;
    this.u = u;
    this.scene = new Scene();
    this.cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene.matrixWorldAutoUpdate = false;
    this.cam.updateMatrixWorld();
    this.quad = new Mesh(tri);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    /** Look controls, written by the sky system and by eggs. */
    this.look = {
      exposure: 1,
      saturation: 1.04,
      contrast: 1.03,
      tint: new Color(1, 1, 1),
      lift: new Color(0, 0, 0),
      vignette: 0.32,
      grain: 0.022,
      bloom: 0.42,
      threshold: 1.05,
      woodblock: 0,
      flash: 0,
      aperture: 1,
      tiltShift: 0,
      roomAperture: 1.15, // how fast the desk melts away before and behind the globe
      flare: { x: 0.5, y: 0.5, amount: 0, size: 1, color: new Color(1, 0.82, 0.5) }, // a jewel of light at a point of the screen (0..1, y up)
      ripple: { x: 0.5, y: 0.5, amount: 0 }, // a ring running over the picture, as when the camera slips through the glass
      fade: 0, // 0..1 to black
    };
    /** Where the glass bends a view ray: ctx.glass.bend, set by image.system.js. */
    this.bend = straight;
    this.table = new Bend();
    this.frost = 0; // how much ice covers the glass, 0..1
    this.mats = [];
    const P = (name, frag, uniforms) => {
      const m = new ShaderMaterial({
        name,
        vertexShader: VS,
        fragmentShader: frag,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
      });
      this.mats.push(m);
      return m;
    };
    this.pass = P;
    const v = (value) => ({ value });
    // shared by every pass that asks what the camera sees
    this.seen = {
      tIn: v(null),
      tRoom: v(null),
      tBend: v(this.table.tex),
      uLens: v(new Vector4()),
      uBall: v(new Vector3()),
      uUp: v(new Vector3()),
      uOut: v(0),
      uFrost: v(0),
      uFrame: frame.u,
      uKeep: frame.keep,
    };
    this.shared = { soft: v(0), ramp: v(new Vector2(0.75, 2.5)), maxR: v(20) }; // maxR here in full-size pixels
    const { soft, ramp, maxR } = this.shared;
    this.coc = P('coc', COC, { ...this.seen, uFocus: v(new Vector4()) });
    this.shrink = P('half', HALF('full'), { t: v(null), tCoc: v(null), px: v(new Vector2()), soft });
    this.shrink2 = P('low', HALF('half'), { t: v(null), px: v(new Vector2()) });
    this.reach = P('reach', REACH, { t: v(null), size: v(8) });
    this.spread = P('spread', SPREAD, { t: v(null) });
    this.bokeh = P('bokeh', BOKEH, {
      t: v(null),
      tLow: v(null),
      tReach: v(null),
      px: v(new Vector2()),
      reachUv: v(new Vector2(1, 1)),
      maxR: v(12),
      unit: v(2),
      punch: v(0.8),
      taps: v(24),
      ramp,
    });
    this.first = P('bloom-first', BLOOM_FIRST, { t: v(null), tSoft: v(null), px: v(new Vector2()), threshold: v(1), soft, ramp, maxR });
    this.down = P('bloom-down', BLOOM_DOWN, { t: v(null), px: v(new Vector2()) });
    this.up = P('bloom-up', BLOOM_UP, { t: v(null), tBase: v(null), px: v(new Vector2()), k: v(0.62) });
    this.final = P('final', FINAL, {
      t: v(null),
      tSoft: v(null),
      tCoc: v(null),
      tBloom: v(null),
      tPaper: v(null),
      px: v(new Vector2()),
      res: v(new Vector2()),
      time: v(0),
      soft,
      ramp,
      maxR,
      exposure: v(1),
      saturation: v(1),
      contrast: v(1),
      vignette: v(0.3),
      grain: v(0.02),
      grainSize: v(1 / 256),
      bloom: v(0),
      flash: v(0),
      fade: v(0),
      tint: v(new Color(1, 1, 1)),
      lift: v(new Color(0, 0, 0)),
      flare: v(new Vector4()),
      flareColor: v(new Color()),
      ripple: v(new Vector4()),
    });
    this.probeMat = P(
      'depth-probe',
      /* glsl */ `
      varying vec2 u; uniform highp sampler2D tDepth; uniform vec2 at;
      void main(){ float d = texture2D(tDepth, at).r; vec4 e = fract(vec4(1.,255.,65025.,16581375.)*min(d,.99999994)); e -= e.yzww*vec4(1./255.,1./255.,1./255.,0.); gl_FragColor = e; }`,
      { tDepth: v(null), at: v(new Vector2()) },
    );
    this.probeRT = new WebGLRenderTarget(1, 1, {
      type: UnsignedByteType,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
    });
    this.probeBytes = new Uint8Array(4);
    this.paper = null; // painted on first use
    this.mips = [];
    this.w = this.h = 0;
    this.level = -1;
    this.focused = 5;
    this.unit = 1; //    canvas pixels per CSS pixel
    this.press = null; // post/print.js, only while the woodblock mode is in use
  }

  rt(w, h, o = {}) {
    return new WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
      ...o,
    });
  }
  resize(w, h, settings) {
    const level = Math.max(0, Math.min(2, settings.dof | 0));
    if (w === this.w && h === this.h && level === this.level) return;
    this.dispose();
    this.w = w;
    this.h = h;
    this.level = level;
    this.settings = settings;
    const byte = { type: UnsignedByteType, format: RedFormat },
      div = (this.div = level ? 2 : 4);
    this.radius = 0.024 * Math.min(h, w * 1.25); // the widest circle of confusion, in pixels: the same angle on a phone held upright
    this.cocRT = this.rt(w, h, byte);
    this.half = this.rt(w / div, h / div);
    this.soft = this.rt(w / div, h / div);
    this.low = level ? this.rt(w / div / 2, h / div / 2) : null;
    const tile = (this.tile = Math.ceil(this.radius / div) + 1),
      tw = Math.ceil(this.half.width / tile),
      th = Math.ceil(this.half.height / tile);
    this.tiles = [this.rt(tw, th, { ...byte, minFilter: NearestFilter, magFilter: NearestFilter }), this.rt(tw, th, byte)];
    let mw = w / div / 2,
      mh = h / div / 2;
    for (let i = 0; i < 5 && Math.min(mw, mh) > 5; i++) {
      this.mips.push({ d: this.rt(mw, mh), u: this.rt(mw, mh) });
      mw /= 2;
      mh /= 2;
    }
    if (this.press) this.press.resize(w, h);
  }

  draw(mat, target, scissor) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    if (target && scissor) {
      target.scissorTest = true;
      target.scissor.copy(scissor);
    }
    this.renderer.render(this.scene, this.cam);
    if (target) target.scissorTest = false;
  }

  /** Tell the passes what the camera is looking at. room is null while the camera is inside the glass. */
  aim(camera, inner, room) {
    const s = this.seen,
      ty = Math.tan((camera.fov * Math.PI) / 360) / (camera.zoom || 1),
      tx = ty * camera.aspect;
    s.tIn.value = inner.depthTexture;
    s.tRoom.value = room ? room.depthTexture : inner.depthTexture;
    s.uOut.value = room ? 1 : 0;
    s.uFrost.value = room ? this.frost : 0;
    s.uLens.value.set(camera.near, camera.far, tx, ty);
    s.uBall.value.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
    s.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    if (room) this.table.update(s.uBall.value, tx, ty, this.bend);
  }

  /** Shrink the picture and, when the lens is open, make its soft twin. */
  lens(color, camera, focus, aperture) {
    const { shared, coc, shrink, shrink2, bokeh, half, soft, low, tiles, div, w, h } = this,
      on = aperture > 0.01;
    shared.soft.value = on ? 1 : 0;
    shared.maxR.value = this.radius;
    shared.ramp.value.set(0.35 * div, 1.25 * div);
    if (on) {
      coc.uniforms.uFocus.value.set(focus, aperture, this.look.roomAperture * this.look.aperture, this.look.tiltShift);
      this.draw(coc, this.cocRT);
    }
    let q = shrink.uniforms;
    q.t.value = color;
    q.tCoc.value = on ? this.cocRT.texture : color;
    q.px.value.set(div / 4 / w, div / 4 / h);
    this.draw(shrink, half);
    if (!on) return;
    if (low) {
      q = shrink2.uniforms;
      q.t.value = half.texture;
      q.px.value.set(0.5 / half.width, 0.5 / half.height);
      this.draw(shrink2, low);
    }
    this.reach.uniforms.t.value = half.texture;
    this.reach.uniforms.size.value = this.tile;
    this.draw(this.reach, tiles[0]);
    this.spread.uniforms.t.value = tiles[0].texture;
    this.draw(this.spread, tiles[1]);
    q = bokeh.uniforms;
    q.t.value = half.texture;
    q.tLow.value = (low || half).texture;
    q.tReach.value = tiles[1].texture;
    q.px.value.set(1 / half.width, 1 / half.height);
    q.reachUv.value.set(half.width / (tiles[1].width * this.tile), half.height / (tiles[1].height * this.tile));
    q.maxR.value = this.radius / div;
    q.unit.value = div;
    q.taps.value = TAPS[this.level];
    this.draw(bokeh, soft);
  }

  /** The glow of bright things, from the shrunken picture. Returns a texture or null. */
  glow() {
    const L = this.look,
      { mips, half } = this;
    if (!(L.bloom > 0) || !mips.length) return null;
    let q = this.first.uniforms;
    q.t.value = half.texture;
    q.tSoft.value = this.soft.texture;
    q.px.value.set(1 / half.width, 1 / half.height);
    q.threshold.value = L.threshold / Math.max(0.05, L.exposure);
    this.draw(this.first, mips[0].d);
    for (let i = 1; i < mips.length; i++) {
      const s = mips[i - 1].d;
      q = this.down.uniforms;
      q.t.value = s.texture;
      q.px.value.set(1 / s.width, 1 / s.height);
      this.draw(this.down, mips[i].d);
    }
    let prev = mips[mips.length - 1].d;
    for (let i = mips.length - 2; i >= 0; i--) {
      q = this.up.uniforms;
      q.t.value = prev.texture;
      q.tBase.value = mips[i].d.texture;
      q.px.value.set(1 / prev.width, 1 / prev.height);
      this.draw(this.up, mips[i].u);
      prev = mips[i].u;
    }
    return prev.texture;
  }

  /** Everything after the scene passes. room is null while the camera is inside. target null is the screen. */
  run({ color, inner, room = null, camera, focus, bloom = true, time = 0 }, target = null) {
    const L = this.look,
      flat = L.woodblock > 0 && this.press?.still ? 1 - smooth(0, 0.25, L.woodblock) : 1; // a print has neither blur nor glow
    this.aim(camera, inner, room);
    this.focused = focus;
    this.lens(color, camera, focus, L.aperture * (camera.userData.aperture ?? 1) * flat);
    const glow = bloom && flat > 0 ? this.glow() : null;
    if (L.woodblock > 0 && this.press?.still) {
      this.compose(color, glow, time, flat, this.press.still);
      this.press.pull(this, time, target);
    } else this.compose(color, glow, time, flat, target);
  }

  compose(color, glow, time, flat, target) {
    const L = this.look,
      f = this.final.uniforms;
    if (!this.paper) f.tPaper.value = this.paper = paperTexture();
    f.t.value = color;
    f.tSoft.value = this.soft.texture;
    f.tCoc.value = this.cocRT.texture;
    f.tBloom.value = glow || this.half.texture;
    f.px.value.set(1 / this.w, 1 / this.h);
    f.res.value.set(this.w, this.h);
    f.time.value = time;
    f.grainSize.value = 1 / (256 * Math.max(1, this.h / 1000));
    f.bloom.value = glow ? L.bloom * 2 * flat : 0;
    f.exposure.value = L.exposure;
    f.saturation.value = L.saturation;
    f.contrast.value = L.contrast;
    f.vignette.value = L.vignette * flat;
    f.grain.value = L.grain * flat;
    f.flash.value = L.flash;
    f.fade.value = L.fade;
    f.tint.value.copy(L.tint);
    f.lift.value.copy(L.lift);
    f.flare.value.set(L.flare.x, L.flare.y, L.flare.amount, Math.max(0.2, L.flare.size));
    f.flareColor.value.copy(L.flare.color);
    f.ripple.value.set(L.ripple.x, L.ripple.y, L.ripple.amount, 0);
    this.draw(this.final, target);
  }

  /** Every program this file may need, as [mesh, target] pairs, for Engine.warm(). */
  programs(mats = this.mats) {
    const mesh = (m) => {
      const q = new Mesh(tri, m);
      q.frustumCulled = false;
      return q;
    };
    // these two draw to the screen and into stills
    return mats.flatMap((m) =>
      m.name === 'final' || m.name === 'print'
        ? [
            [mesh(m), this.probeRT],
            [mesh(m), null],
          ]
        : [[mesh(m), this.probeRT]],
    );
  }

  /** Read the depth-buffer value (0..1) of the interior image at uv. Costs one tiny pass and a readback: use on taps only. */
  readDepth(inner, x, y) {
    const { renderer } = this,
      prev = renderer.getRenderTarget(),
      b = this.probeBytes;
    this.probeMat.uniforms.tDepth.value = inner.depthTexture;
    this.probeMat.uniforms.at.value.set(x, y);
    this.draw(this.probeMat, this.probeRT);
    renderer.readRenderTargetPixels(this.probeRT, 0, 0, 1, 1, b);
    renderer.setRenderTarget(prev);
    return b[0] / 255 + b[1] / 65025 + b[2] / 16581375;
  }
  dispose() {
    for (const t of [this.cocRT, this.half, this.soft, this.low, ...(this.tiles || []), ...this.mips.flatMap((m) => [m.d, m.u])])
      t?.dispose();
    this.mips = [];
    this.tiles = null;
    this.cocRT = this.half = this.soft = this.low = null;
  }
}
export { tri as fullscreenTriangle };
