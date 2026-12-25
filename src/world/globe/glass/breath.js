import { Vector3 } from 'three';
import { R } from '../../../core/layout.js';
import { clamp } from '../../../core/random.js';

// Breath on the cold glass, and the finger that writes in it.
export class Breath {
  constructor(ctx, wet, lens) {
    this.ctx = ctx;
    this.wet = wet;
    this.lens = lens;
    this.hold = null;
    this.drawn = 0;
    this.demo = null;
    const { bus } = ctx,
      may = () => !ctx.view.inside && ctx.glass.frost <= 0;
    this.off = [
      bus.on('hold:start', (e) => {
        if (!may()) return;
        const n = this.#at(e.u, e.v);
        if (!n) return;
        const fogged = this.wet.fogAt(n) > 0.3;
        this.hold = { u: e.u, v: e.v, x: e.x, y: e.y, n, t: 0, draw: fogged, points: [] };
        if (fogged) this.#dot(e.u, e.v);
        else ctx.audio.play('breath', { at: n.clone().multiplyScalar(R).toArray() });
      }),
      bus.on('hold:move', (e) => this.#move(e)),
      bus.on('hold:end', () => this.#end()),
    ];
  }
  #at(u, v) {
    const p = this.lens.point(u, v);
    return p ? p.multiplyScalar(1 / R) : null;
  }
  /** World units per CSS pixel on the near side of the glass. */
  #px() {
    const c = this.ctx.camera;
    return (
      (2 * Math.tan((c.fov * Math.PI) / 360) * Math.max(1, c.position.length() - R * 0.75)) /
      (this.ctx.engine.canvas.clientHeight || innerHeight)
    );
  }
  #ready(n) {
    const w = this.wet;
    if (!w.on || (w.wipe0 && this.ctx.glass.frost <= 0 && w.fogMax <= 0) || w.view(n) < 0.12)
      w.open(this.ctx.camera.position.clone().normalize().lerp(n, 0.35).normalize());
  }

  // ---- the service
  breathe(u, v, amount = 0.6, radius = 3.2) {
    const n = this.#at(u, v);
    if (!n) return;
    this.#ready(n);
    this.wet.breathe(n, radius, clamp(amount));
  }
  wipe(u, v, u2 = u, v2 = v, width = this.#px() * 25) {
    const a = this.#at(u, v),
      b = this.#at(u2, v2);
    if (!a || !b || !this.wet.on) return;
    this.wet.wipe(a, b, width);
    // the water the finger pushed aside gathers along the lower edge of the line, and the heavier drops let go
    const { ctx } = this,
      len = a.distanceTo(b) * R,
      D = new Vector3(),
      n = new Vector3();
    this.owed = (this.owed || 0) + len * (ctx.calm ? 1.2 : 2.6);
    while (this.owed > 1) {
      this.owed--;
      n.copy(a).lerp(b, Math.random()).normalize();
      D.copy(this.wet.down).addScaledVector(n, -n.dot(this.wet.down));
      if (D.lengthSq() < 1e-3) continue;
      D.normalize();
      if (this.wet.fogAt(n) < 0.22) continue;
      const heavy = !ctx.calm && Math.random() < 0.13,
        r = heavy ? 0.1 + 0.06 * Math.random() : 0.03 + 0.055 * Math.random() ** 1.6;
      n.addScaledVector(D, (width * (0.5 + 0.06 * Math.random()) + r * 0.3) / R).normalize();
      this.wet.drop(n, r, { run: heavy, life: 7 + 9 * Math.random(), grown: 0.05 });
    }
  }
  fogAt(u, v) {
    if (!this.wet.on || this.wet.fogMax <= 0 || this.ctx.view.inside) return 0;
    const n = this.#at(u, v);
    return n ? this.wet.fogAt(n) : 0;
  }

  // ---- the hand
  #dot(u, v) {
    const h = this.hold;
    h.points.push([u, v]);
    h.len = 0;
    this.wipe(u, v);
  }
  #move(e) {
    const h = this.hold;
    if (!h) return;
    if (!h.draw) {
      if (Math.hypot(e.x - h.x, e.y - h.y) < 9) return;
      h.draw = true;
      this.#dot(h.u, h.v);
    }
    const last = h.points[h.points.length - 1],
      a = this.ctx.camera.aspect,
      d = Math.hypot((e.u - last[0]) * a, e.v - last[1]);
    if (d < 0.0035 || h.points.length > 900) return;
    this.wipe(last[0], last[1], e.u, e.v);
    h.points.push([e.u, e.v]);
    h.len += d;
  }
  #end() {
    const h = this.hold;
    this.hold = null;
    if (!h || !h.draw || h.points.length < 2 || h.len < 0.02) return;
    this.ctx.bus.emit('glass:stroke', { points: h.points });
    if (h.len > 0.05 && !this.drawn++) this.ctx.discover('breath');
  }
  /** Someone else's breath: the secret shown by itself. A finger writes "hi", with a smile under it. */
  async show() {
    const { ctx } = this,
      // a slow machine takes several of these steps in one frame
      wait = (s) =>
        (this.over ??= 0) >= s
          ? void (this.over -= s)
          : new Promise((done) => {
              this.demo = { t: s - this.over, done };
              this.over = 0;
            }),
      px = this.#px(),
      H = ctx.engine.canvas.clientHeight || innerHeight,
      k = 3.7 / px / H, // as large as the ball allows, on a phone too
      mid = ctx.rig.project([0, 2, 0], {}), // the glass is not always in the middle of the screen, and most of the sky is above it
      X = (x) => clamp(mid.x / (ctx.engine.cssW || 1), 0.3, 0.7) + (x * k) / ctx.camera.aspect,
      Y = (y) => 1 - clamp(mid.y / (ctx.engine.cssH || 1), 0.3, 0.7) + y * k;
    const c = [X(0), Y(0)];
    ctx.audio.play('breath', { at: [0, 0, R] });
    for (let i = 1; i <= 16; i++) {
      this.breathe(...c, i / 16, 3 + i * 0.58);
      await wait(0.06);
    }
    await wait(0.4);
    for (const [x0, y0, x1, y1, x2, y2] of [
      [-0.66, 1.12, -0.7, 0.3, -0.67, -0.38],
      [-0.67, 0.08, -0.08, 0.95, -0.04, -0.38],
      [0.52, 0.48, 0.49, 0.1, 0.54, -0.38],
      [0.52, 0.96, 0.53, 0.94, 0.54, 0.91],
      [-0.72, -0.74, 0.02, -1.5, 0.78, -0.7],
    ]) {
      let u = X(x0),
        v = Y(y0);
      for (let i = 1; i <= 12; i++) {
        const t = i / 12,
          q = 1 - t,
          nu = X(q * q * x0 + 2 * q * t * x1 + t * t * x2),
          nv = Y(q * q * y0 + 2 * q * t * y1 + t * t * y2);
        this.wipe(u, v, nu, nv, 0.8);
        u = nu;
        v = nv;
        await wait(0.028);
      }
      await wait(0.16);
    }
    ctx.discover('breath');
  }
  update(dt) {
    const h = this.hold;
    // it blooms and widens for as long as a breath lasts
    if (h && !h.draw) {
      h.t += dt;
      if (h.t < 2.6) {
        this.#ready(h.n);
        const k = 1 - Math.exp(-h.t * 1.25);
        this.wet.breathe(h.n, 2.6 + 5 * k, 0.98 * Math.min(1, k * 1.35));
      }
    }
    if (this.demo && (this.demo.t -= dt) <= 0) {
      const { done, t } = this.demo;
      this.demo = null;
      this.over = Math.min(0.5, -t);
      done();
    }
  }
  dispose() {
    for (const f of this.off) f?.();
  }
}
