import { Vector3 } from 'three';

// Critically damped springs, integrated exactly: the same path at 30 and at 120 frames a second, and never an overshoot from rest.
// `w` is the stiffness in 1/seconds; a spring has all but arrived after about 5 / w.
export class Spring {
  constructor(x = 0, w = 10) {
    this.x = x;
    this.v = 0;
    this.w = w;
  }
  step(goal, dt, w = this.w) {
    const d = this.x - goal,
      k = (this.v + w * d) * dt,
      e = Math.exp(-w * dt);
    this.v = (this.v - w * k) * e;
    return (this.x = goal + (d + k) * e);
  }
  set(x, v = 0) {
    this.x = x;
    this.v = v;
    return this;
  }
}

export class Spring3 {
  constructor(x = new Vector3(), w = 10) {
    this.x = x.clone();
    this.v = new Vector3();
    this.w = w;
  }
  step(goal, dt, w = this.w) {
    const e = Math.exp(-w * dt),
      { x, v } = this;
    for (let i = 0; i < 3; i++) {
      const g = goal.getComponent(i),
        d = x.getComponent(i) - g,
        u = v.getComponent(i),
        k = (u + w * d) * dt;
      v.setComponent(i, (u - w * k) * e);
      x.setComponent(i, g + (d + k) * e);
    }
    return x;
  }
  set(x) {
    this.x.copy(x);
    this.v.set(0, 0, 0);
    return this;
  }
}
