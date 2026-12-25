import {
  WebGLRenderTarget,
  LinearMipmapLinearFilter,
  LinearFilter,
  SRGBColorSpace,
  CanvasTexture,
  ShaderMaterial,
  Mesh,
  PlaneGeometry,
  Scene,
  OrthographicCamera,
  NoBlending,
} from 'three';

// Run-time writing: names, wishes, signs, numbers. Everything written in the world
// lives in one atlas, so text costs no extra draw calls.
//
//   const r = ctx.ink.region('plaque', 1024, 256, (c, { w, h }) => { c.fillStyle = css('ink'); ... });
//   k.quad(1, .25, { kind: 'metal', color: 'brass', ink: r, engrave: true });
//   ctx.ink.paint('plaque');            // after the name changes
//
// Painters get a cleared CanvasRenderingContext2D of exactly w x h pixels, y down, transparent.
// Paint only the ink; the substance underneath shows through where alpha is 0.
// Fonts: SHOW for signs and titles, READ for print, HAND for what somebody wrote by hand. Use fitText() for anything a visitor typed.
const REST = '"Noto Serif", "Noto Serif CJK JP", "Hiragino Mincho ProN", "Songti SC", Georgia, serif';
export const SHOW = `Sancreek, "Zilla Slab", ${REST}`;
export const READ = `"Zilla Slab", ${REST}`;
export const HAND = `Caveat, "Segoe Print", "Bradley Hand", ${REST}`;

export class Ink {
  /** `size` wide and `tall` high, in pixels. */
  constructor(renderer, u, size = 2048, tall = size) {
    this.renderer = renderer;
    this.u = u;
    this.size = size;
    this.tall = tall;
    this.rt = new WebGLRenderTarget(size, tall, {
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
      colorSpace: SRGBColorSpace,
      depthBuffer: false,
    });
    this.rt.texture.anisotropy = 8;
    this.rt.texture.name = 'ink-atlas';
    u.uInk.value = this.rt.texture;
    this.regions = new Map();
    this.dirty = new Set();
    this.sky = [{ x: 0, y: 0, w: size }];
    this.fontsReady = false;
    this.cleared = false; // sky: the upper outline of what is taken
    this.scene = new Scene();
    this.cam = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
    this.mat = new ShaderMaterial({
      uniforms: { t: { value: null } },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy*2., 0., 1.); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 u; void main(){ vec4 c = texture2D(t, u); gl_FragColor = vec4(c.rgb*c.a, c.a); }',
    });
    this.scene.add(new Mesh(new PlaneGeometry(1, 1), this.mat));
  }
  /** Reserve (or fetch) a rectangle of the atlas. Sizes in pixels, up to 1024 wide. */
  region(id, w, h, paint) {
    let r = this.regions.get(id);
    if (r) {
      if (paint) {
        r.paint = paint;
        this.dirty.add(id);
      }
      return r;
    }
    const pad = 4,
      S = this.size,
      T = this.tall;
    let k = 1,
      at = null;
    for (; k > 0.2 && !(at = this.place(Math.ceil(w * k) + pad * 2, Math.ceil(h * k) + pad * 2)); k /= 2); // no room: the painter still gets w x h, the atlas keeps a smaller copy
    if (k < 1) console.warn(`[ink] atlas full, ${at ? `"${id}" ${w}x${h} is kept at ${k}` : `cannot place "${id}" ${w}x${h}`}`);
    const x = (at?.x ?? 0) + pad,
      y = (at?.y ?? 0) + pad,
      pw = Math.ceil(w * k),
      ph = Math.ceil(h * k);
    r = { id, x, y, w, h, pw, ph, u0: x / S, v0: y / T, u1: (x + pw) / S, v1: (y + ph) / T, paint, tex: null };
    this.regions.set(id, r);
    if (paint) this.dirty.add(id);
    return r;
  }
  /** Skyline packing: the lowest place where a W x H rectangle fits. Parts load in any order, and this hardly minds. */
  place(W, H) {
    const { sky, size, tall } = this;
    let best = null;
    for (let i = 0; i < sky.length && sky[i].x + W <= size; i++) {
      let y = 0;
      for (let left = W, j = i; left > 0; left -= sky[j].w, j++) y = Math.max(y, sky[j].y);
      if (y + H <= tall && (!best || y < best.y || (y === best.y && sky[i].w < best.room))) best = { x: sky[i].x, y, room: sky[i].w };
    }
    if (!best) return null;
    const a = best.x,
      b = a + W,
      out = [];
    for (const s of sky) {
      // cut the outline open and lay the new top in between
      const e = s.x + s.w;
      if (s.x < a) out.push({ x: s.x, y: s.y, w: Math.min(e, a) - s.x });
      if (s.x <= a && e > a) out.push({ x: a, y: best.y + H, w: W });
      if (e > b) {
        const from = Math.max(s.x, b);
        out.push({ x: from, y: s.y, w: e - from });
      }
    }
    this.sky = out
      .filter((s, i) => {
        const p = out[i - 1];
        if (p && p.y === s.y) {
          s.x = p.x;
          s.w += p.w;
          p.w = 0;
        }
        return true;
      })
      .filter((s) => s.w > 0);
    return best;
  }
  /** Repaint a region on the next frame, optionally with a new painter. */
  paint(id, painter) {
    const r = this.regions.get(id);
    if (!r) return;
    if (painter) r.paint = painter;
    this.dirty.add(id);
  }
  paintAll() {
    this.cleared = false;
    for (const id of this.regions.keys()) this.dirty.add(id);
  }
  /** Load the glyphs a text needs, then repaint. Call this for any text a visitor typed. Resolves with true if there was something to fetch. */
  async loadGlyphs(text, families) {
    try {
      return await (await import('./fonts.js')).glyphs(text, families);
    } catch {
      return false; /* the system's own face */
    }
  }
  /** Paint all that waits, in portions with a `pause()` between them. What gets dirty again meanwhile is left to the next frames. */
  async settle(pause, portion = 8) {
    for (let n = this.fontsReady ? Math.ceil(this.dirty.size / portion) : 0; n > 0; n--) {
      this.flush(portion);
      await pause();
    }
  }
  /** Paint what changed. Called once per frame by the engine. */
  flush(max = 3) {
    if (this.cleared && (!this.fontsReady || !this.dirty.size)) return;
    const { renderer, rt } = this;
    const prev = renderer.getRenderTarget(),
      auto = renderer.autoClear;
    if (!this.cleared) {
      // at once, before there are fonts: an atlas that does not exist yet reads as solid black
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      this.cleared = true;
      if (!this.fontsReady) {
        renderer.setRenderTarget(prev);
        return;
      }
    }
    renderer.autoClear = false;
    const ids = [...this.dirty].slice(0, max);
    ids.forEach((id, i) => {
      this.dirty.delete(id);
      const r = this.regions.get(id);
      const cv = r.canvas || (r.canvas = Object.assign(document.createElement('canvas'), { width: r.w, height: r.h }));
      const c = cv.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, r.w, r.h);
      c.save();
      try {
        r.paint?.(c, r);
      } catch (e) {
        console.error(`[ink] painter "${id}"`, e);
      }
      c.restore();
      if (!r.tex) {
        r.tex = new CanvasTexture(cv);
        r.tex.colorSpace = SRGBColorSpace;
        r.tex.generateMipmaps = false;
        r.tex.minFilter = LinearFilter;
      }
      r.tex.needsUpdate = true;
      this.mat.uniforms.t.value = r.tex;
      rt.viewport.set(r.x, r.y, r.pw ?? r.w, r.ph ?? r.h);
      rt.texture.generateMipmaps = i === ids.length - 1;
      renderer.setRenderTarget(rt);
      renderer.render(this.scene, this.cam);
      if (!r.live) {
        r.tex.dispose();
        r.tex = null;
        r.canvas = null;
      }
    });
    rt.viewport.set(0, 0, this.size, this.tall);
    renderer.autoClear = auto;
    renderer.setRenderTarget(prev);
  }
}

/** Largest font size (px) at which text fits w x h. Leaves ctx.font set. */
export function fitText(c, text, w, h, family = SHOW, weight = 400) {
  let size = h;
  c.font = `${weight} ${size}px ${family}`;
  const m = c.measureText(text);
  const tw = Math.max(1, m.width);
  size = Math.min(size, (size * w) / tw);
  c.font = `${weight} ${size}px ${family}`;
  return size;
}
/** Break text into lines no wider than w at the current font. Breaks anywhere for scripts without spaces. */
export function wrapText(c, text, w) {
  const out = [];
  for (const para of String(text).split(/\n/)) {
    let line = '';
    const parts = para.match(/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]+\s*|\s+/gu) || [''];
    for (let part of parts) {
      if (line && c.measureText(line + part.trimEnd()).width > w) {
        out.push(line.trimEnd());
        line = '';
        part = part.trimStart();
      }
      while (c.measureText(part).width > w && part.length > 1) {
        // one very long word
        let n = part.length;
        while (n > 1 && c.measureText(part.slice(0, n)).width > w) n--;
        out.push(part.slice(0, n));
        part = part.slice(n);
      }
      line += part;
    }
    out.push(line.trimEnd());
  }
  return out;
}
