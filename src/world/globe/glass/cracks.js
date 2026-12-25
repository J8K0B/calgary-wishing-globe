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

// Knocking on the glass, what comes of it, and how it is mended. Every car in Calgary has one of these: a stone from the gravel truck in front leaves
// a chip with a small star, and one cold morning a long crack sets out from it across the windshield.
//
// The chip is worked out in JavaScript as a few hundred short pieces, then drawn once into a map around the place of the blow; the shader needs one look at it:
//   r distance to the nearest crack   g how far along the crack that is, 0 at the blow .. 1   ba away from the crack
export const CRACK_HALF = 0.74,
  CRACK_WIDE = 0.09,
  CRACK_LONG = 0.8; // half width of the map, and how far from a crack it still knows of it (1 = radius of the ball)
const SIZE = 1024,
  THIN = 0.0042, // by so much a crack narrows until it has run out
  NEAR = 0.36,
  ROW = 6,
  WITHIN = 8; // knocks count when they fall this near (radians), this many in a row, within so many seconds

/** Segments [x0, y0, s0, x1, y1, s1, t0, t1] of a stone chip; s is the way from the middle in units of CRACK_LONG, t how much thinner than elsewhere it is there.
 *  Short legs of all lengths round the pit, a half moon on one side of it where a flake of glass has come loose, and the long one, which runs to the side it is told:
 *  calmly, in one slow bend after the other. Every crack runs out in a point, except where it meets another: there it stops dead. */
export function chip(r, side = 1) {
  const segs = [],
    n = r.int(6, 8);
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
  /** bend(s): how fast it turns there. shake: how unsteady it is. */
  const run = (x, y, a, len, s, { parent = 0, bend = () => 0, shake = 0.12, step = [0.01, 0.02], point = 0.04 } = {}) => {
    const id = ++ids,
      end = s + len,
      way = [];
    let first = true,
      met = false;
    while (s < end - 1e-4) {
      const ds = Math.min(r.range(...step), end - s + 0.001);
      a += bend(s) * ds + r.range(-shake, shake);
      let nx = x + Math.cos(a) * ds,
        ny = y + Math.sin(a) * ds;
      const c = cut(x, y, nx, ny, first ? parent : id);
      if (c <= 1) {
        nx = x + (nx - x) * c;
        ny = y + (ny - y) * c;
      }
      if (Math.hypot(nx, ny) > CRACK_HALF - 0.05) break;
      const g = [x, y, s, nx, ny, s + ds, 0, 0];
      g.id = id;
      segs.push(g);
      way.push([nx, ny, a, s + ds]);
      x = nx;
      y = ny;
      s += ds;
      first = false;
      if ((met = c <= 1)) break;
    }
    if (!met) for (const g of segs) if (g.id === id) [2, 5].forEach((i, j) => (g[6 + j] = THIN * (1 - clamp((s - g[i]) / point)) ** 1.6));
    return { id, way };
  };
  // the long one
  const up = r.sign(),
    aim = (side > 0 ? 0 : Math.PI) + side * up * r.range(0.12, 0.4),
    curve = side * up * r.range(0.9, 1.7),
    long = run(0, 0, aim, 0.68, 0, {
      shake: 0.028,
      step: [0.012, 0.024],
      point: 0.2,
      bend: (s) => (s < 0.06 ? 0 : -curve * Math.cos(s * 7.4)),
    });
  const fork = long.way.filter((p) => p[3] > 0.36 && p[3] < 0.5)[0];
  if (fork)
    run(fork[0], fork[1], fork[2] + r.sign() * r.range(0.42, 0.6), r.range(0.07, 0.13), fork[3], {
      parent: long.id,
      shake: 0.05,
      point: 0.08,
    });
  // the legs of the star: no two alike, crowded on one side
  const lens = [0.112, 0.034, 0.078, 0.026, 0.058, 0.04].slice(0, n - 1),
    legs = lens.map((len, i) => [
      aim + r.sign() * 0.12 + 0.75 + ((TAU - 1.5) * (i + r.range(-0.3, 0.3))) / (lens.length - 1),
      len * r.range(0.85, 1.2),
    ]);
  for (const [a, len] of legs) run(0, 0, a, len, 0, { shake: 0.2, step: [0.007, 0.014], point: len * 0.7 });
  // the half moon: from one leg toward the next but one, a little closer to the pit at one end
  const at = legs[r.int(0, 1)][0],
    wide = r.range(1.5, 2.1),
    m = 9;
  for (let i = 0; i < m; i++) {
    const [p, q] = [i, i + 1].map((j) => {
        const u = j / m,
          rad = 0.027 + 0.009 * u + 0.0012 * Math.sin(u * 9 + at);
        return [Math.cos(at + wide * u) * rad, Math.sin(at + wide * u) * rad, rad, THIN * (0.25 + 0.75 * Math.abs(u * 2 - 1) ** 3)];
      }),
      g = [p[0], p[1], p[2], q[0], q[1], q[2], p[3], q[3]];
    g.id = -1;
    segs.push(g);
  }
  for (const q of segs) {
    q[2] /= CRACK_LONG;
    q[5] /= CRACK_LONG;
  }
  return segs;
}
/** How it goes on once the star has sprung open: the long crack thinks about it, runs, stops, and runs on. [seconds, how far it is then] */
const LEGS = 0.15,
  JERKS = [
    [0.7, 0.36],
    [1.65, 0.66],
    [2.5, 1],
  ],
  MEND = 3.7; //  then somebody comes with silver
export class Cracks {
  constructor(ctx) {
    this.ctx = ctx;
    this.map = { value: null };
    this.frame = { value: new Matrix3() };
    this.u = { value: new Vector4(0, 0, 1, 0) }; // cracks run to x, silver to y, z how plainly it shows, w flash of the break
    this.rings = { value: [new Vector4(0, 1, 0, -1), new Vector4(0, 1, 0, -1)] };
    this.turn = 0;
    this.knocks = [];
    this.phase = 'whole';
    this.t = 0;
    this.tension = 0;
    this.shown = 1;
    this.last = -99;
    const old = ctx.memory.get('windshield');
    if (old && old.day === ctx.clock.dayKey() && Array.isArray(old.dir)) {
      this.kept = old;
      this.#draw(new Vector3().fromArray(old.dir), old.seed);
      this.phase = 'mended';
      this.u.value.set(this.far, this.far + 0.05, 1, 0);
    } else if (old) ctx.memory.remove('windshield');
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
        ctx.memory.remove('windshield');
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
        const m = this.#middle();
        this.seed = this.#any(m);
        this.#draw(m, this.seed);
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
  /** A number for a new crack. The long one runs toward the middle of the picture: to the left (odd) from the right half, to the right from the left. */
  #any(dir) {
    const { x, z } = this.ctx.camera.position;
    return Math.floor(Math.random() * 5e5) * 2 + (dir.x * z - dir.z * x > 0 ? 1 : 0);
  }
  /** The secret shown by itself: a stone from nowhere, up to the left, and the crack crosses the sky. */
  show() {
    const c = this.ctx.camera.position,
      out = c.clone().normalize(),
      right = new Vector3(c.z, 0, -c.x).normalize(),
      wide = this.ctx.engine.cssW > this.ctx.engine.cssH;
    this.kept = null;
    return this.break(
      out
        .addScaledVector(right, wide ? -0.42 : -0.34)
        .addScaledVector(new Vector3(0, 1, 0), 0.34)
        .normalize(),
    );
  }
  /** It cracks. dir: where, default the middle of the last knocks. Resolves when the silver has run. */
  break(dir) {
    const { ctx } = this;
    if (dir || !this.map.value) {
      this.at = dir || this.#middle();
      this.seed = this.#any(this.at);
      this.#draw(this.at, this.seed);
    }
    this.kept = { day: ctx.clock.dayKey(), dir: this.at.toArray(), seed: this.seed };
    ctx.memory.set('windshield', this.kept);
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
    const segs = chip(rng(`crack:${seed}`), seed % 2 ? -1 : 1),
      n = segs.length;
    this.far = segs.reduce((m, q) => Math.max(m, q[5]), 0) + 0.02;
    const pos = new Float32Array(n * 12),
      q = new Float32Array(n * 12),
      dirs = new Float32Array(n * 16),
      thin = new Float32Array(n * 8),
      index = [];
    segs.forEach(([x0, y0, s0, x1, y1, s1, t0, t1], i) => {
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
        thin.set([t0, t1], (i * 4 + j) * 2);
      });
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('q', new BufferAttribute(q, 3));
    g.setAttribute('d', new BufferAttribute(dirs, 4));
    g.setAttribute('t', new BufferAttribute(thin, 2));
    g.setIndex(index);
    const m = new ShaderMaterial({
      name: 'crack-map',
      blending: NoBlending,
      side: DoubleSide,
      vertexShader:
        'attribute vec3 q; attribute vec4 d; attribute vec2 t; varying vec3 k; varying vec4 c; varying vec2 o; void main(){ k = q; c = d; o = t; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec3 k; varying vec4 c; varying vec2 o; void main(){ float at = clamp(k.x/k.z, 0., 1.), s = mix(c.z, c.w, at); /* worked out here: a piece's quad reaches past its ends */ vec2 e = vec2(k.x - clamp(k.x, 0., k.z), k.y); float l = length(e); if (l > ${CRACK_WIDE}) discard; e /= max(l, 1e-6); l = min(l + mix(o.x, o.y, at), ${CRACK_WIDE}); gl_FragColor = vec4(l/${CRACK_WIDE}, s, vec2(c.x*e.x - c.y*e.y, c.y*e.x + c.x*e.y)*.5+.5); gl_FragDepth = l/${CRACK_WIDE}*.99; }`,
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
    const was = this.t,
      t = (this.t += dt),
      quick = (at, d) => 1 - (1 - clamp((t - at) / d)) ** 3;
    let far = LEGS * quick(0, 0.16),
      from = LEGS;
    u.w = Math.exp(-t * 9); // it springs open in a sixth of a second
    for (const [at, share] of JERKS) {
      const to = LEGS + (this.far - LEGS) * share;
      if (t >= at) {
        far = from + (to - from) * quick(at, 0.34);
        u.w = 0.55 * Math.exp(-(t - at) * 8);
        if (was < at) ctx.audio.play('glass.crack', { at: this.at.clone().multiplyScalar(10).toArray(), gain: 0.35, rate: 1.35 });
      }
      from = to;
    }
    u.x = Math.max(u.x, far);
    if (t > MEND) {
      if (was <= MEND) ctx.audio.play('glass.mend', { at: this.at.clone().multiplyScalar(10).toArray() });
      const g = clamp((t - MEND) / 3.8);
      u.y = (this.far + 0.05) * (0.35 * g + 0.65 * smoothstep(0, 1, g));
      u.w = 0;
      if (g >= 1) {
        this.phase = 'mended';
        ctx.discover('windshield');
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
