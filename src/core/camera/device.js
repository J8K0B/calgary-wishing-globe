import { Vector3 } from 'three';
import { clamp, damp } from '../random.js';

// The phone in the hand.
//   Shaking it shakes the globe, where the browser tells us about movement without being asked for permission.
//   Tilting it is a choice: only after rig.tilt(true), called from a button, because some phones ask the visitor first.
const RAD = Math.PI / 180,
  HARD = 13; // m/s2 beyond gravity that count as a blow

export class Device {
  constructor(ctx, { shake }) {
    this.ctx = ctx;
    this.shake = shake;
    this.on = false;
    this.lean = { x: 0, y: 0 }; // -1..1: how far the phone is turned right, and up, from how it was held at first
    this.raw = null;
    this.rest = null;
    this.mean = new Vector3();
    this.blows = [];
    this.way = new Vector3();
    this.off = [];
    this.motion = (e) => this.#motion(e);
    this.turned = (e) => {
      if (e.beta != null) this.raw = { b: e.beta, g: e.gamma };
    };
    if (globalThis.navigator?.maxTouchPoints > 0 && globalThis.DeviceMotionEvent) this.#listen('devicemotion', this.motion); // a browser that wants to be asked first stays silent until tilt(true) has asked
  }
  #listen(name, fn) {
    addEventListener(name, fn);
    this.off.push([name, fn]);
  }
  dispose() {
    for (const [n, f] of this.off) removeEventListener(n, f);
    this.off.length = 0;
  }

  #motion(e) {
    const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity;
    if (a?.x == null) return;
    const v = (this._v ??= new Vector3()).set(a.x, a.y, a.z || 0);
    // gravity changes slowly, a shake does not
    if (a !== e.acceleration) {
      this.mean.lerp(v, 0.1);
      v.sub(this.mean);
    }
    const s = v.length();
    if (s < HARD) return;
    const t = performance.now();
    // an old knock is forgotten
    if (t - this.blows.at(-1) > 900) {
      this.blows.length = 0;
      this.peak = 0;
    }
    // the same swing
    if (this.blows.length && v.dot(this.way) > 0) {
      this.peak = Math.max(this.peak, s);
      return;
    }
    this.way.copy(v);
    this.peak = Math.max(s, this.peak || 0);
    this.blows.push(t);
    while (t - this.blows[0] > 900) this.blows.shift();
    if (this.blows.length >= 3) {
      this.shake(clamp(0.7 + (this.peak - HARD) / 60, 0.7, 1));
      this.blows.length = 0;
      this.peak = 0;
    }
  }

  /** Steer with the phone. Resolves to whether it is on. Call with true from a button press only. */
  async tilt(on) {
    if (!on) {
      this.on = false;
      removeEventListener('deviceorientation', this.turned);
      return false;
    }
    if (!globalThis.DeviceOrientationEvent) return false;
    const ask = async (E) => {
      try {
        return typeof E?.requestPermission === 'function' ? await E.requestPermission() : 'granted';
      } catch {
        return 'denied';
      }
    };
    const [turns] = await Promise.all([ask(globalThis.DeviceOrientationEvent), ask(globalThis.DeviceMotionEvent)]); // both at once, while the press of the button still counts; tilting needs only the first
    if (turns !== 'granted') return false;
    this.raw = this.rest = null;
    this.on = true;
    this.#listen('deviceorientation', this.turned);
    if (!this.off.some(([n]) => n === 'devicemotion')) this.#listen('devicemotion', this.motion);
    for (let i = 0; i < 16 && this.on && !this.raw; i++) await new Promise((r) => setTimeout(r, 100)); // a phone answers at once, or a little later when it is busy; a desktop computer never does
    if (!this.raw) {
      this.on = false;
      removeEventListener('deviceorientation', this.turned);
      return false;
    }
    return this.on; // it may have been switched off again meanwhile
  }
  update(dt) {
    let x = 0,
      y = 0;
    const { raw } = this;
    if (this.on && raw) {
      // which way the phone leans on the screen as it is held now
      const turn = -(globalThis.screen?.orientation?.angle ?? globalThis.orientation ?? 0) * RAD,
        b = raw.b * RAD,
        g = raw.g * RAD,
        sx = Math.sin(g) * Math.cos(b),
        sy = Math.sin(b),
        c = Math.cos(turn),
        s = Math.sin(turn),
        px = sx * c - sy * s,
        py = sx * s + sy * c;
      const r = (this.rest ??= { x: px, y: py });
      r.x = damp(r.x, px, 0.05, dt);
      r.y = damp(r.y, py, 0.12, dt); // however it is held for long becomes level
      x = clamp((px - r.x) / 0.5, -1, 1);
      y = clamp((py - r.y) / 0.5, -1, 1);
    }
    this.lean.x = damp(this.lean.x, x, 9, dt);
    this.lean.y = damp(this.lean.y, y, 9, dt);
  }
}
