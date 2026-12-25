// Turns raw pointers into what a hand means. Knows nothing about cameras.
//
//   one finger or the mouse    drag        turn                          (drag(dx, dy, vx, vy), let go with release(vx, vy))
//                              tap         at once, on lifting           (tap), a second one close by: doubletap
//                              tap, press again and slide up or down     (thumb: zoom with one thumb)
//                              press 450 ms without moving               (hold start, move, end); at once where `fogged` says so.
//                                                                        If hold('start') answers 'loose', moving on turns it into a drag
//                              a hard flick, or shaking to and fro       (flick(speed, vx, vy, shaking), says whether it counts)
//                              circles                                   (stir(turns), signed)
//   two fingers                pinch and slide                           (pinch(mid, ratio, dx, dy)), let go at speed: fling(v), as
//                                                                        the logarithm of the ratio per second; a tap with two: twotap
//   mouse                      wheel or trackpad pinch                   (wheel(p, steps)), sideways: sweep(dx); right button or Shift: slide(dx, dy)
//                              moving without a button                   (hover(p))
// All positions are CSS pixels relative to the element.
const HOLD = 450,
  TWICE = 320,
  SLOP = { mouse: 4, pen: 6, touch: 9 },
  FLICK = 3300,
  THUMB = 0.0085; // one thumb: e-folds per pixel

export class Gestures {
  constructor(el, on, { fogged = () => false, now = null } = {}) {
    this.el = el;
    this.on = on;
    this.fogged = fogged;
    this.now = now; // a clock of one's own, for tests
    this.pts = new Map();
    this.mode = null;
    this.last = null;
    this.trail = [];
    this.off = [];
    const add = (target, name, fn, o) => {
      target.addEventListener(name, fn, o);
      this.off.push(() => target.removeEventListener(name, fn, o));
    };
    add(el, 'pointerdown', (e) => this.down(e));
    add(el, 'pointermove', (e) => this.move(e));
    add(el, 'pointerup', (e) => this.up(e));
    add(el, 'pointercancel', (e) => this.up(e, true));
    add(el, 'pointerleave', (e) => {
      if (!this.pts.has(e.pointerId)) on.hover(null);
    });
    add(el, 'wheel', (e) => this.wheel(e), { passive: false });
    add(el, 'contextmenu', (e) => e.preventDefault());
    add(globalThis, 'blur', () => this.cancel());
    // Safari reports a trackpad pinch in events of its own, and would zoom the page
    add(el, 'gesturestart', (e) => {
      e.preventDefault();
      this.scale = 1;
    });
    add(el, 'gesturechange', (e) => {
      e.preventDefault();
      if (this.pts.size) return;
      on.wheel(this.at(e), -Math.log(e.scale / this.scale));
      this.scale = e.scale;
    });
    add(el, 'gestureend', (e) => e.preventDefault());
  }
  dispose() {
    for (const f of this.off) f();
    this.off.length = 0;
  }
  /** When it happened, which on a busy machine is not when we hear of it: a burst of late news must not look like a flick, nor a short tap like a long press. */
  #when(e) {
    if (this.now) return this.now();
    const n = performance.now(),
      t = e?.timeStamp;
    return t > n - 9000 && t < n ? t : n;
  }
  at(e) {
    const b = this.el.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top, type: e.pointerType || 'mouse' };
  }
  /** Forget everything in progress, as if nothing had been touched. */
  cancel() {
    if (this.mode === 'hold') this.on.hold('end', this.p);
    if (this.mode) this.on.release(0, 0);
    this.pts.clear();
    this.mode = null;
  }

  down(e) {
    if (e.pointerType === 'mouse' && e.button > 2) return;
    const p = this.at(e),
      t = this.#when(e);
    Object.assign(p, { id: e.pointerId, x0: p.x, y0: p.y, t0: t });
    this.frames = 0;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer that is already gone */
    }
    this.pts.set(e.pointerId, p);
    this.p = p;
    if (this.pts.size === 1) {
      const l = this.last;
      this.second = !!l && t - l.t < TWICE && Math.hypot(p.x - l.x, p.y - l.y) < 44 && l.type === p.type;
      this.mode = e.button === 2 || e.button === 1 || (e.shiftKey && p.type === 'mouse') ? 'slide' : 'press';
      this.trail.length = 0;
      this.trail.push([t, p.x, p.y]);
      this.turns = 0;
      this.heading = null;
      this.jolts = [];
      this.dirX = this.dirY = 0;
      this.run = [t, p.x, p.y];
      this.on.press(p, this.second);
    } else if (this.pts.size === 2) {
      if (this.mode === 'hold') this.on.hold('end', p);
      const [a, b] = [...this.pts.values()];
      this.mode = 'pinch';
      this.span = Math.max(12, Math.hypot(a.x - b.x, a.y - b.y));
      this.mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, type: p.type };
      this.travel = 0;
      this.pinched = t;
      this.trail.length = 0;
      this.on.grasp(this.mid);
    }
    this.last = null;
  }

  move(e) {
    const p = this.pts.get(e.pointerId),
      q = this.at(e);
    if (!p) {
      if (q.type !== 'touch' && !e.buttons) this.on.hover(q);
      return;
    }
    const dx = q.x - p.x,
      dy = q.y - p.y,
      t = this.#when(e);
    if (!dx && !dy) return;
    p.x = q.x;
    p.y = q.y;
    if (this.mode === 'pinch') {
      const [a, b] = [...this.pts.values()];
      if (p !== a && p !== b) return;
      const span = Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)),
        x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2,
        mx = x - this.mid.x,
        my = y - this.mid.y,
        r = span / this.span;
      this.travel += Math.hypot(mx, my) + Math.abs(span - this.span);
      this.span = span;
      this.mid.x = x;
      this.mid.y = y;
      this.trail.push([t, Math.log(span), 0]);
      if (this.trail.length > 24) this.trail.shift();
      this.on.pinch(this.mid, r, mx, my);
      return;
    }
    if (this.mode === 'rest') {
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > SLOP[p.type]) {
        this.mode = 'drag';
        this.trail.length = 0;
        this.run = [t, p.x, p.y];
        this.on.drag(0, 0, p);
      }
      return;
    }
    if (this.pts.size > 1) return;
    this.trail.push([t, p.x, p.y]);
    if (this.trail.length > 24) this.trail.shift();
    if (this.mode === 'press') {
      const far = Math.hypot(p.x - p.x0, p.y - p.y0);
      if (far < SLOP[p.type]) return;
      if (this.fogged(p.x0, p.y0)) {
        this.mode = 'hold';
        this.loose = false;
        this.on.hold('start', { ...p, x: p.x0, y: p.y0 });
      } else if (this.second && Math.abs(p.y - p.y0) > Math.abs(p.x - p.x0)) {
        this.mode = 'thumb';
        this.on.grasp({ ...p, x: p.x0, y: p.y0 });
        return;
      } else {
        this.mode = 'drag';
        this.on.drag(0, 0, p);
        return;
      }
    }
    // held on to nothing in particular: just a slow start
    if (this.mode === 'hold' && this.loose && Math.hypot(p.x - p.x0, p.y - p.y0) > SLOP[p.type] * 1.6) {
      this.on.hold('end', p);
      this.mode = 'drag';
      this.on.press(p);
      this.on.drag(0, 0, p);
      return;
    }
    if (this.mode === 'hold') this.on.hold('move', p);
    else if (this.mode === 'slide') this.on.slide(dx, dy, p);
    else if (this.mode === 'thumb') this.on.pinch({ x: p.x0, y: p.y0, type: p.type }, Math.exp(dy * THUMB), 0, 0);
    else if (this.mode === 'drag') {
      this.on.drag(dx, dy, p);
      this.#circles(p);
      this.#jolt(t, p);
    }
  }

  up(e, lost = false) {
    const p = this.pts.get(e.pointerId);
    if (!p) return;
    this.pts.delete(e.pointerId);
    const t = this.#when(e),
      mode = this.mode;
    if (mode === 'pinch') {
      if (this.pts.size >= 2) {
        const [a, b] = [...this.pts.values()];
        this.span = Math.max(12, Math.hypot(a.x - b.x, a.y - b.y));
        this.mid.x = (a.x + b.x) / 2;
        this.mid.y = (a.y + b.y) / 2;
        return;
      }
      if (!lost && t - this.pinched < 260 && this.travel < 14) {
        this.mode = 'spent';
        this.on.twotap(this.mid);
        return;
      }
      // the finger that stays may go on turning; but two fingers never leave at the same moment, so it has to mean it
      const rest = [...this.pts.values()][0],
        v = lost || mode === 'spent' ? 0 : this.speed(t)[0];
      this.mode = rest ? 'rest' : null;
      this.second = false;
      if (rest) {
        this.p = rest;
        rest.x0 = rest.x;
        rest.y0 = rest.y;
      } else this.on.release(0, 0);
      if (v) this.on.fling(v);
      return;
    }
    if (this.pts.size) return;
    this.mode = null;
    if (mode === 'drag' || mode === 'slide') {
      const [vx, vy] = lost ? [0, 0] : this.speed(t),
        v = Math.hypot(vx, vy),
        [t1, x1, y1] = this.run;
      const hard = mode === 'drag' && v > FLICK && t - t1 < 300 && Math.hypot(p.x - x1, p.y - y1) > 70;
      if (!hard || !this.on.flick(v, vx, vy, false)) this.on.release(vx, vy);
      return;
    }
    this.on.release(0, 0);
    if (mode === 'thumb' && !lost) this.on.fling(this.speed(t)[1] * THUMB);
    if (mode === 'hold') this.on.hold('end', p);
    else if (mode === 'press' && !lost) {
      if (this.second) this.on.doubletap(p);
      else {
        this.last = { x: p.x, y: p.y, t, type: p.type };
        this.on.tap(p);
      }
    }
  }

  /** Pixels a second over the last moments; nothing if the finger had come to rest. */
  speed(t) {
    const tr = this.trail,
      n = tr.length;
    if (n < 2 || t - tr[n - 1][0] > 60) return [0, 0];
    let i = n - 1;
    while (i > 0 && t - tr[i - 1][0] < 90) i--;
    if (i === n - 1) i--;
    const dt = Math.max(8, tr[n - 1][0] - tr[i][0]);
    return [((tr[n - 1][1] - tr[i][1]) / dt) * 1000, ((tr[n - 1][2] - tr[i][2]) / dt) * 1000];
  }
  /** Shaking to and fro: three sharp turns within a second. */
  #jolt(t, p) {
    const tr = this.trail,
      n = tr.length;
    if (n < 4) return;
    const [ta, xa, ya] = tr[n - 4],
      dt = Math.max(1, t - ta) / 1000,
      vx = (p.x - xa) / dt,
      vy = (p.y - ya) / dt,
      horizontal = Math.abs(vx) > Math.abs(vy),
      v = horizontal ? vx : vy;
    if (Math.abs(v) < 1000) return;
    const s = Math.sign(v) * (horizontal ? 1 : 2);
    if (this.way && s === -this.way) {
      this.jolts.push(t);
      this.run = [t, p.x, p.y];
    }
    this.way = s;
    while (this.jolts.length && t - this.jolts[0] > 1000) this.jolts.shift();
    if (this.jolts.length >= 3) {
      this.jolts.length = 0;
      this.on.flick(2600 + Math.abs(v), vx, vy, true);
    }
  }
  /** Circles: add up how far the direction of travel turns; straight lines and sharp corners count for nothing. */
  #circles(p) {
    const h = (this.heading ??= { x: p.x, y: p.y, a: null }),
      dx = p.x - h.x,
      dy = p.y - h.y;
    if (dx * dx + dy * dy < 64) return;
    const a = Math.atan2(-dy, dx);
    if (h.a != null) {
      let d = a - h.a;
      d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
      if (Math.abs(d) < 1.9) this.on.stir(d / (Math.PI * 2));
      else this.on.stir(0);
    }
    h.x = p.x;
    h.y = p.y;
    h.a = a;
  }

  wheel(e) {
    e.preventDefault();
    if (this.pts.size) return;
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 400 : 1,
      x = e.deltaX * unit,
      y = e.deltaY * unit;
    if (Math.abs(x) > Math.abs(y) * 1.4 && !e.ctrlKey) {
      this.on.sweep(-Math.max(-120, Math.min(120, x)));
      return;
    }
    this.on.wheel(this.at(e), Math.max(-150, Math.min(150, y)) * (e.ctrlKey ? 0.0095 : 0.0019));
  }
  /** Once a frame: has a press become a hold? */
  tick() {
    if (this.mode === 'press' && ++this.frames > 3 && this.#when() - this.p.t0 > HOLD) {
      this.mode = 'hold';
      this.loose = this.on.hold('start', this.p) === 'loose';
    }
  }
}
