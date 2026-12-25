import { Vector3, Ray } from 'three';

// Touchables: things a visitor can poke. The registry is plain data, so the same list drives
// pointer picking, keyboard Tab order and the screen-reader button list.
//
//   ctx.touch.add({
//     id: 'hat', name: 'The great white hat', meaning: 'Ballots go in here',
//     at: [x, y, z], r: .12,                       // world space; h.touch() converts from piece space
//     act(ctx) {},                                  // tapped or Enter
//     focus: { dist: 1.4, az: .2, el: .15 },        // optional camera pose for double-tap/Tab (az relative to world +z)
//                                                   // and clear: how far in front of `at` things may stand that belong to it (a porch), so the camera need not look over them
//     enabled: () => true, hidden: false,           // hidden: a secret; not announced in the list, still tappable
//     order: 10,                                    // Tab order
//     pull: true,                                   // near by, a drag that begins on it takes hold of it instead of turning the view (hold:start, hold:move, hold:end)
//   });
// Moving things: keep the returned object and write to .at each frame. The camera follows them once it has been sent there.
//
// `hover` is what the pointer is near, `marked` what the keyboard has chosen; both shimmer.
const FINGER = 22; // half a fingertip, in CSS pixels: nothing is harder to hit than a 44 pixel button
const SPECK = 2.6; // what shows smaller than this many pixels cannot be meant
const APART = 400; // milliseconds between two touches by key, or by finger on the same thing. Many things light up when they are touched, and nothing here may flash more than three times a second

export class Touch {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.hover = null;
    this.marked = null;
    this.lit = null;
    this.pressed = -Infinity;
    this._v = new Vector3();
  }
  add(t) {
    // a getter stays one: what a thing is may change
    const o = Object.defineProperties(
      { r: 0.15, order: 100, hidden: false, enabled: () => true, act() {} },
      Object.getOwnPropertyDescriptors(t),
    );
    this.list.push(o);
    this.ctx.bus.emit('touchables');
    return o;
  }
  remove(o) {
    this.list = this.list.filter((x) => x !== o);
    for (const k of ['hover', 'marked', 'lit']) if (this[k] === o) this[k] = null;
    this.ctx.bus.emit('touchables');
  }
  get(id) {
    return this.list.find((t) => t.id === id);
  }
  visible({ hidden = false } = {}) {
    return this.list.filter((t) => t.enabled() && (hidden || !t.hidden)).sort((a, b) => a.order - b.order);
  }
  /** Best touchable for a world ray. pxSize(dist) gives world units per CSS pixel, so targets never shrink below 44 px. maxDist: depth of the visible surface. only(t): an extra condition. clear(t): is there a free line to it? A finger beside a small thing often meets the ground before it. */
  pick(ray, pxSize, maxDist = Infinity, only = null, clear = null) {
    let best = null,
      score = Infinity;
    const { origin: o, direction: d } = ray,
      c = this._v;
    for (const t of this.list) {
      c.set(t.at[0] - o.x, t.at[1] - o.y, t.at[2] - o.z);
      const along = c.dot(d);
      if (along <= 0) continue;
      const px = pxSize(along),
        r = Math.max(t.r, px * FINGER),
        off2 = c.lengthSq() - along * along;
      if (
        off2 > r * r ||
        t.r < px * SPECK ||
        !t.enabled() ||
        (only && !only(t)) ||
        (along - Math.max(t.r, Math.min(r, 0.6)) > maxDist + 0.02 && !clear?.(t))
      )
        continue;
      const s = Math.sqrt(Math.max(0, off2)) / r + along * 0.015 + (t.hidden ? 0.15 : 0);
      if (s < score) {
        score = s;
        best = t;
      }
    }
    return best;
  }
  activate(t, how = 'tap') {
    if (!t || !t.enabled()) return;
    const now = performance.now();
    if (now - this.pressed < APART && (how !== 'tap' || this.last === t)) return;
    this.pressed = now;
    this.last = t;
    this.ctx.bus.emit('touch', { id: t.id, how, target: t });
    try {
      t.act(this.ctx, how);
    } catch (e) {
      console.error(`[touch] ${t.id}`, e);
    }
  }
  /** Drive the shimmer uniform. It fades out on one thing before it wakes on the next, so it never jumps. */
  update(dt) {
    const { uHover, uHoverAmt } = this.ctx.u,
      want = this.hover ?? this.marked,
      a = uHoverAmt.value;
    if (this.lit !== want && (a < 0.03 || !this.lit)) this.lit = want;
    const on = want && this.lit === want,
      h = this.lit;
    if (h) {
      // seen from the desk a small thing needs some snow round it to shimmer too
      const { camera, engine } = this.ctx,
        [x, y, z] = h.at,
        p = camera.position,
        px = (2 * Math.hypot(x - p.x, y - p.y, z - p.z)) / (camera.projectionMatrix.elements[5] * (engine.cssH || 800));
      uHover.value.set(x, y, z, Math.max(h.r * 1.5, 0.08, Math.min(0.42, px * 9)));
    }
    const next = a + ((on ? 1 : 0) - a) * (1 - Math.exp(-dt * (on ? 7 : 11)));
    uHoverAmt.value = next < 0.001 ? 0 : next;
  }
}
export { Ray };
