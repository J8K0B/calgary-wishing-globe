import {
  WebGLRenderTarget,
  RGBAFormat,
  HalfFloatType,
  LinearFilter,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  Mesh,
  Scene,
  OrthographicCamera,
  Matrix3,
  Vector3,
  Vector4,
  Color,
  NoBlending,
  DoubleSide,
} from 'three';
import { clamp, smoothstep, TAU, rng } from '../../../core/random.js';

// Knocking on the glass, what comes of it, and how it is mended.
//
// A crack is a line that runs until it meets another crack. The star is worked out in JavaScript as a few hundred short pieces,
// then drawn once into a map around the place of the blow; the shader needs one look at it:
//   r distance to the nearest crack   g how far along the crack that is, 0 at the blow .. 1   ba away from the crack
export const CRACK_HALF = 0.74,
  CRACK_WIDE = 0.09,
  CRACK_LONG = 0.8; // half width of the map, and how far from a crack it still knows of it (1 = radius of the ball)
const SIZE = 1024,
  NEAR = 0.36,
  ROW = 6,
  WITHIN = 8; // knocks count when they fall this near (radians), this many in a row, within so many seconds

/** Segments [x0, y0, s0, x1, y1, s1] of a star; s is the way from the middle in units of CRACK_LONG. Glass does not grow like a tree: rays run
 *  almost straight, fork at narrow angles, and stop dead where they meet another crack, so that splinters are closed on all sides. */
export function star(r) {
  const segs = [],
    n = r.int(7, 9),
    a0 = r() * TAU,
    rays = [];
  let ids = 0;
  const cut = (x0, y0, x1, y1, own) => {
    // how far along the way to (x1, y1) the first crack lies: 0..1, or 2 for none
    let best = 2;
    const rx = x1 - x0,
      ry = y1 - y0;
    for (let i = 0; i < segs.length; i++) {
      const q = segs[i];
      if (q.id === own) continue;
      const sx = q[3] - q[0],
        sy = q[4] - q[1],
        d = rx * sy - ry * sx;
      if (Math.abs(d) < 1e-9) continue;
      const t = ((q[0] - x0) * sy - (q[1] - y0) * sx) / d,
        u = ((q[0] - x0) * ry - (q[1] - y0) * rx) / d;
      if (t > 1e-3 && t < best && u > -0.03 && u < 1.03) best = t;
    }
    return best <= 1 ? best : 2;
  };
  const run = (x, y, a, len, s, { parent = 0, bend = 0, out = 0 } = {}) => {
    const id = ++ids,
      end = s + len,
      way = [];
    let first = true;
    while (s < end) {
      const ds = Math.min(r.range(0.022, 0.06), end - s + 0.002);
      a += bend * ds + (r() < 0.16 ? r.range(-0.36, 0.36) : r.range(-0.09, 0.09));
      // rays keep away from the middle
      if (out && s > 0.05) {
        let d = Math.atan2(y, x) - a;
        d -= Math.round(d / TAU) * TAU;
        a += d * out * ds;
      }
      let nx = x + Math.cos(a) * ds,
        ny = y + Math.sin(a) * ds;
      const c = cut(x, y, nx, ny, first ? parent : id);
      if (c <= 1) {
        nx = x + (nx - x) * c;
        ny = y + (ny - y) * c;
      }
      if (Math.hypot(nx, ny) > CRACK_HALF - 0.05) break;
      const g = [x, y, s, nx, ny, s + ds];
      g.id = id;
      segs.push(g);
      way.push([nx, ny, a, s + ds]);
      x = nx;
      y = ny;
      s += ds;
      first = false;
      if (c <= 1) break;
    }
    return { id, way };
  };
  for (let i = 0; i < n; i++)
    rays.push(run(0, 0, a0 + ((i + r.range(-0.24, 0.24)) * TAU) / n, i % 2 ? r.range(0.16, 0.4) : r.range(0.4, 0.68), 0, { out: 2.2 }));
  const at = (ray, lo, hi) => {
    const w = ray.way.filter((p) => p[3] > lo && p[3] < hi);
    return w.length ? w[r.int(0, w.length - 1)] : null;
  };
  // forks
  for (const ray of rays)
    for (const [lo, hi] of [
      [0.09, 0.24],
      [0.24, 0.5],
    ]) {
      const p = at(ray, lo, hi);
      if (p && r() < 0.62)
        run(p[0], p[1], p[2] + r.sign() * r.range(0.4, 0.75), r.range(0.16, 0.42), p[3], {
          parent: ray.id,
          bend: r.range(-1.2, 1.2),
          out: 1.2,
        });
    }
  // pieces of rings that tie them together
  for (let i = 0; i < 9; i++) {
    const ray = rays[i % n],
      near = i < 5,
      p = near ? at(ray, 0.035, 0.12) : at(ray, 0.17, 0.4),
      side = r.sign();
    if (p)
      run(p[0], p[1], Math.atan2(p[1], p[0]) + side * r.range(1.3, 1.75), near ? 0.2 : 0.34, p[3], {
        parent: ray.id,
        bend: side * (near ? 9 : 2.6),
      });
  }
  for (const q of segs) {
    q[2] /= CRACK_LONG;
    q[5] /= CRACK_LONG;
  }
  return segs;
}
export class Cracks {
  constructor(ctx) {
    this.ctx = ctx;
    this.map = { value: null };
    this.frame = { value: new Matrix3() };
    this.u = { value: new Vector4(0, 0, 1, 0) }; // cracks run to x, gold to y, z how plainly it shows, w flash of the break
    this.rings = { value: [new Vector4(0, 1, 0, -1), new Vector4(0, 1, 0, -1)] };
    this.turn = 0;
    this.knocks = [];
    this.phase = 'whole';
    this.t = 0;
    this.tension = 0;
    this.shown = 1;
    this.last = -99;
    const old = ctx.memory.get('kintsugi');
    if (old && old.day === ctx.clock.dayKey() && Array.isArray(old.dir)) {
      this.kept = old;
      this.#draw(new Vector3().fromArray(old.dir), old.seed);
      this.phase = 'mended';
      this.u.value.set(this.far, this.far + 0.05, 1, 0);
    } else if (old) ctx.memory.remove('kintsugi');
    this.off = [
      // quick knocks reach us in pairs
      ...['tap', 'doubletap'].map((n) =>
        ctx.bus.on(n, (e) => {
          const v = ctx.view;
          if (!v.inside && v.tier === 'desk' && !e.touch && ctx.glass.frost <= 0) this.knock(e.u, e.v);
        }),
      ),
      // a new day, a new glass
      ctx.bus.on('day', () => {
        this.kept = null;
        ctx.memory.remove('kintsugi');
        if (this.phase === 'mended') this.phase = 'fading';
      }),
    ];
  }
  get whole() {
    return this.phase === 'whole';
  }
  /** Somebody is knocking and not just double-tapping: a third knock in a row has fallen. */
  get knocking() {
    return this.phase === 'whole' && this.knocks.length > 2 && this.ctx.engine.time - this.last < 2;
  }
  /** A knock at screen (u, v). */
  knock(u, v) {
    const { ctx } = this,
      p = ctx.glass.point(u, v);
    if (!p) return false;
    const now = ctx.engine.time,
      d = p.clone().normalize();
    const ring = this.rings.value[this.turn++ % 2];
    ring.set(d.x, d.y, d.z, 0);
    this.knocks = this.knocks.filter((k) => now - k.t < WITHIN && k.d.angleTo(d) < NEAR);
    this.knocks.push({ t: now, d });
    this.last = now;
    const n = this.knocks.length,
      can = this.phase === 'whole' && !this.kept;
    ctx.audio.play('glass.tap', { at: p.toArray(), rate: can ? 1 + 0.045 * (n - 1) : 1, gain: 0.9 });
    if (!can) return true;
    if (n >= ROW) {
      this.break();
      return true;
    }
    // the first hairlines: go on?
    if (n >= 3) {
      if (n === 3 || !this.map.value) {
        this.seed = Math.floor(Math.random() * 1e6);
        this.#draw(this.#middle(), this.seed);
      }
      this.tension = 0.026 * (n - 2) + 0.012;
    }
    return true;
  }
  #middle() {
    const m = new Vector3();
    for (const k of this.knocks) m.add(k.d);
    return m.normalize();
  }
  /** It cracks. dir: where, default the middle of the last knocks. Resolves when the gold has run. */
  break(dir) {
    const { ctx } = this;
    if (dir || !this.map.value) {
      this.seed = Math.floor(Math.random() * 1e6);
      this.at = dir || this.#middle();
      this.#draw(this.at, this.seed);
    }
    this.kept = { day: ctx.clock.dayKey(), dir: this.at.toArray(), seed: this.seed };
    ctx.memory.set('kintsugi', this.kept);
    this.knocks.length = 0;
    this.phase = 'cracked';
    this.t = 0;
    this.u.value.set(Math.max(this.u.value.x, 0.03), 0, 1, 1);
    ctx.audio.play('glass.crack', { at: this.at.clone().multiplyScalar(10).toArray() });
    return new Promise((done) => {
      this.done = done;
    });
  }
  #draw(dir, seed) {
    this.at = dir;
    const { renderer } = this.ctx,
      z = dir,
      x = new Vector3(0, 1, 0).cross(z);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    const y = new Vector3().crossVectors(z, x);
    this.frame.value.set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z);
    this.drawn = [dir, seed];
    this.rt ??= new WebGLRenderTarget(SIZE, SIZE, {
      format: RGBAFormat,
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: true,
      generateMipmaps: false,
    });
    this.map.value = this.rt.texture;
    const segs = star(rng(`crack:${seed}`)),
      n = segs.length;
    this.far = segs.reduce((m, q) => Math.max(m, q[5]), 0) + 0.02;
    const pos = new Float32Array(n * 12),
      q = new Float32Array(n * 12),
      dirs = new Float32Array(n * 16),
      index = [];
    segs.forEach(([x0, y0, s0, x1, y1, s1], i) => {
      const len = Math.hypot(x1 - x0, y1 - y0) || 1e-5,
        cx = (x1 - x0) / len,
        cy = (y1 - y0) / len,
        w = CRACK_WIDE;
      [
        [-w, -w],
        [len + w, -w],
        [len + w, w],
        [-w, w],
      ].forEach(([a, b], j) => {
        pos.set([(x0 + cx * a - cy * b) / CRACK_HALF, (y0 + cy * a + cx * b) / CRACK_HALF, 0], (i * 4 + j) * 3);
        q.set([a, b, len], (i * 4 + j) * 3);
        dirs.set([cx, cy, s0, s1], (i * 4 + j) * 4);
      });
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('q', new BufferAttribute(q, 3));
    g.setAttribute('d', new BufferAttribute(dirs, 4));
    g.setIndex(index);
    const m = new ShaderMaterial({
      name: 'crack-map',
      blending: NoBlending,
      side: DoubleSide,
      vertexShader:
        'attribute vec3 q; attribute vec4 d; varying vec3 k; varying vec4 c; void main(){ k = q; c = d; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec3 k; varying vec4 c; void main(){ float s = mix(c.z, c.w, clamp(k.x/k.z, 0., 1.)); /* worked out here: a piece's quad reaches past its ends */ vec2 e = vec2(k.x - clamp(k.x, 0., k.z), k.y); float l = length(e); if (l > ${CRACK_WIDE}) discard; e /= max(l, 1e-6); gl_FragColor = vec4(l/${CRACK_WIDE}, s, vec2(c.x*e.x - c.y*e.y, c.y*e.x + c.x*e.y)*.5+.5); gl_FragDepth = l/${CRACK_WIDE}*.99; }`,
    });
    const s = new Scene(),
      mesh = new Mesh(g, m);
    mesh.frustumCulled = false;
    s.add(mesh);
    const was = renderer.getRenderTarget(),
      auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.rt);
    renderer.state.buffers.color.setClear(1, 1, 0.5, 0.5, false);
    renderer.clear(true, true, false);
    renderer.render(s, new OrthographicCamera(-1, 1, 1, -1, 0, 1));
    renderer.setClearColor(renderer.getClearColor(new Color()), renderer.getClearAlpha());
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
    g.dispose();
    m.dispose();
  }
  #forget() {
    this.rt?.dispose();
    this.rt = null;
    this.map.value = null;
    this.u.value.set(0, 0, 1, 0);
    this.tension = 0;
    this.phase = 'whole';
  }
  /** The graphics context came back: the map is empty, the glass still cracked. */
  // the old target died with its context: nothing to dispose
  restore() {
    if (this.map.value && this.drawn) {
      this.rt = null;
      this.#draw(...this.drawn);
    }
  }
  update(dt) {
    const {
      ctx,
      u: { value: u },
    } = this;
    for (const r of this.rings.value)
      if (r.w >= 0) {
        r.w += dt;
        if (r.w > 1.3) r.w = -1;
      }
    if (this.phase === 'whole') {
      if (!this.map.value) return;
      if (ctx.engine.time - this.last > WITHIN) this.tension = 0; // nobody went on: the hairlines close
      u.x += (this.tension - u.x) * Math.min(1, dt * (this.tension > u.x ? 26 : 1.2));
      u.z = 1;
      if (this.tension === 0 && u.x < 0.004) this.#forget();
      return;
    }
    if (this.phase === 'mended') return;
    if (this.phase === 'fading') {
      u.z -= dt / 5;
      if (u.z <= 0) this.#forget();
      return;
    }
    const t = (this.t += dt);
    u.x = Math.max(u.x, this.far * (1 - (1 - clamp(t / 0.26)) ** 3));
    u.w = Math.exp(-t * 9); // it springs across the glass in a quarter of a second
    if (t > 2.2) {
      if (!this.gold) {
        this.gold = true;
        ctx.audio.play('glass.mend', { at: this.at.clone().multiplyScalar(10).toArray() });
      }
      const g = clamp((t - 2.2) / 3.8);
      u.y = (this.far + 0.05) * (0.35 * g + 0.65 * smoothstep(0, 1, g));
      u.w = 0;
      if (g >= 1) {
        this.gold = false;
        this.phase = 'mended';
        ctx.discover('kintsugi');
        this.done?.();
        this.done = null;
      }
    }
  }
  dispose() {
    for (const f of this.off) f?.();
    this.rt?.dispose();
  }
}
