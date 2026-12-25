import { Vector3 } from 'three';
import { noise3, clamp, damp } from './random.js';

// One wind field for snow, shide, banners, smoke, branches and wool.
// GLSL twin: windAt() in glsl.js. Keep the two in step.
//
// Water fills the globe, so "wind" is a slow current; a shake adds a violent, decaying swirl.
export class Wind {
  constructor(u) {
    this.u = u;
    this.dir = new Vector3(0.82, 0, 0.57).normalize(); // baseline heading
    this.base = 0.35; // set by weather: calm 0.2, flurry 0.7
    this.boost = 0; // eggs may add gusts: decays by itself
    this.time = 0;
    this.run = u.uWindRun.value; // how far the gusts have travelled: summed up, for heading times total time would make them race after an hour
    this.strength = this.base;
  }
  gust(amount = 1) {
    this.boost = Math.min(3, this.boost + amount);
  }
  update(dt, t) {
    this.time = t;
    this.boost = Math.max(0, this.boost - dt * 0.35 * (0.4 + this.boost));
    // three incommensurate periods, so no loop is visible
    const a = 0.65 + 0.35 * (noise3(t * 0.041, 1.7) * 2 - 1) + 0.25 * (noise3(t * 0.17, 9.2) * 2 - 1);
    const target = this.base * clamp(a, 0.15, 1.4) + this.boost;
    this.strength = damp(this.strength, target, 2.5, dt);
    const yaw = 0.6 * (noise3(t * 0.023, 4.4) * 2 - 1);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const x = this.dir.x * c - this.dir.z * s,
      z = this.dir.x * s + this.dir.z * c;
    this.u.uWind.value.set(x, 0, z, this.strength);
    this.run.x += x * dt * 0.55;
    this.run.y += z * dt * 0.55;
  }
  /** Wind velocity (world units/s, small) at a point, matching the shader. */
  at(x, y, z, out = new Vector3()) {
    const w = this.u.uWind.value,
      t = this.time;
    const travel = noise3(x * 0.35 - this.run.x, y * 0.3, z * 0.35 - this.run.y);
    const g = w.w * (0.45 + 1.1 * travel);
    return out.set(w.x * g, 0.12 * g * (noise3(x * 0.8, t * 0.3, z * 0.8) * 2 - 1), w.z * g);
  }
}
