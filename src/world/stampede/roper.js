import { TAU, clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { MOVES } from '../people/moves.js';

// The fancy roper, as plain numbers in his own frame: he is 0.42 tall, faces +z and has his left hand at +x. Trick roping came north with the Wild West shows, and it was at home
// at the very first Stampede. A rope that spins has a mind of its own, so there is no clip here: a trick only says where the loop would like to be, how large and how it
// is tilted, and the loop gets there in its own time.
//
//   roper.update(dt, t)
//   roper.pts              the rope, SEGMENTS + 1 points, x y z after another: from his hand down the spoke, and once round the loop
//   roper.hand, .y         where his right hand is, and how high he is in the air just now             roper.pose(b, t)   how he stands
//   roper.do(name)         a trick from TRICKS, now. Left alone he goes through them by himself
//   roper.power            0..1 how much more than usual: the loop grows with it (the secret)
//   roper.free             0..1 the rope has left his hand and goes round in the air by itself, at .sky { x, y, z, r }
const { sin, cos, max, min, abs, hypot, sqrt } = Math;
export const SEGMENTS = 34;
const SPOKE = 9,
  LOOP = SEGMENTS - SPOKE;

// Each trick: seconds, and what it wants at second u: c (middle of the loop), r, n (which way it is flat), h (his hand), w (radians per second), up (a jump)
const flat = (o, u, k) => {
  o.c = [-0.05, 0.075 + 0.015 * sin(u * 1.3), 0.23 + 0.12 * k];
  o.r = 0.13 + 0.17 * k;
  o.n = [0.1 * sin(u * 0.9), 1, -0.16];
  o.h = [-0.1, 0.3 + 0.03 * k, 0.16];
  o.w = 10.5 - 3 * k;
};
const over = (o, u, k) => {
  o.c = [0, 0.565 + 0.05 * k, 0];
  o.r = 0.17 + 0.2 * k;
  o.n = [0.14 * sin(u * 2.1), 1, 0.14 * cos(u * 2.1)];
  o.h = [-0.045, 0.485, 0.02];
  o.w = 10.5 - 3 * k;
};
export const TRICKS = {
  /** The rope lies in his hand. */
  rest: [4, (o) => { o.c = [-0.085, 0.165, 0.035]; o.r = 0.034; o.n = [1, 0.1, 0.2]; o.h = [-0.078, 0.2, 0.03]; o.w = 0; }], // prettier-ignore
  flat: [6, flat],
  over: [1.6, over],
  /** The wedding ring: down over the hat, once round the boots, and up again. */
  ring: [7, (o, u, k) => { over(o, u, k); o.c[1] = lerp(0.56, 0.085, 0.5 - 0.5 * cos((u / 7) * TAU * 2)); o.r = 0.16 + 0.14 * k; }], // prettier-ignore
  /** The Texas skip: a wheel of rope that stands on its edge, and he goes through it, from one side to the other and back. */
  skip: [7.6, (o, u, k) => {
    const a = u * 3.3,
      x = cos(a),
      R = 0.235 + 0.07 * k;
    o.c = [0.21 * x * (1 + 0.3 * k), R + 0.035, 0.03];
    o.r = R;
    o.n = [1, 0, 0.25 * x];
    o.h = [-0.02 + 0.07 * x, 0.335, 0.15];
    o.w = 9.9;
    o.up = 0.095 * max(0, 1 - (x / 0.62) ** 2) ** 0.8;
    o.quick = 14;
  }], // prettier-ignore
  /** Small and quick, now left, now right. */
  butterfly: [5, (o, u) => {
    const x = sin(u * 5.2);
    o.c = [0.15 * x, 0.2, 0.17];
    o.r = 0.085;
    o.n = [cos(u * 5.2) * 0.5, 0.15, 1];
    o.h = [0.05 * x - 0.02, 0.29, 0.13];
    o.w = 13;
    o.quick = 12;
  }], // prettier-ignore
};
/** After what comes what. */
const NEXT = {
  rest: ['flat'],
  flat: ['over', 'butterfly', 'over'],
  over: ['ring', 'skip', 'flat'],
  ring: ['over'],
  skip: ['flat'],
  butterfly: ['flat'],
};

export class Roper {
  constructor(dice = Math.random) {
    this.dice = dice;
    this.pts = new Float32Array((SEGMENTS + 1) * 3);
    this.trick = 'flat';
    this.u = 0;
    this.long = 5;
    this.power = 0;
    this.free = 0;
    this.sky = { x: 0, y: 1, z: 0, r: 0.4 };
    this.quiet = false; //     somebody else has the ring just now: he coils his rope and watches
    this.joy = 0;
    this.phase = 0;
    this.y = 0;
    this.land = 0;
    this.want = {};
    this.c = [-0.05, 0.08, 0.23];
    this.r = 0.13;
    this.n = [0, 1, 0];
    this.hand = [-0.1, 0.3, 0.16];
    this.w = 10;
    this.last = 'over';
  }
  do(name, seconds) {
    this.last = this.trick;
    this.trick = name;
    this.u = 0;
    this.long = seconds ?? TRICKS[name][0] * (0.85 + 0.4 * this.dice());
  }
  update(dt) {
    this.u += dt;
    if (this.quiet) {
      if (this.trick !== 'rest') this.do('rest', 99);
    } else if (this.u > this.long) {
      const l = NEXT[this.trick].filter((n) => n !== this.last || NEXT[this.trick].length < 2);
      this.do(l[Math.floor(this.dice() * l.length)] ?? 'flat');
    }
    const o = this.want,
      { free, sky } = this;
    o.up = 0;
    o.quick = 6;
    TRICKS[this.trick][1](o, this.u, this.power);
    if (free > 0) {
      for (let i = 0; i < 3; i++) o.c[i] = lerp(o.c[i], [sky.x, sky.y, sky.z][i], free);
      o.r = lerp(o.r, sky.r, free);
      o.n = [0.12 * sin(this.u * 2), 1, 0.12 * cos(this.u * 2)];
      o.w = lerp(o.w, 8, free);
    }
    const q = o.quick;
    for (let i = 0; i < 3; i++) {
      this.c[i] = damp(this.c[i], o.c[i], q, dt);
      this.n[i] = damp(this.n[i], o.n[i], q, dt);
      this.hand[i] = damp(this.hand[i], o.h[i], q * 1.3, dt);
    }
    this.r = damp(this.r, o.r, q * 0.8, dt);
    this.w = damp(this.w, o.w, 4, dt);
    this.phase += this.w * dt;
    const was = this.y;
    this.y = damp(this.y, o.up, 22, dt);
    if (was > 0.012 && this.y <= 0.012) this.land = 1;
    this.land = max(0, this.land - dt * 4);
    this.#lay();
  }
  /** The rope, from what the loop is just now. */
  #lay() {
    const { pts, c, r, phase, free, y } = this;
    let [nx, ny, nz] = this.n;
    const l = hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    // two directions in the plane of the loop
    let ux = -nz * (abs(ny) > 0.5 ? 1 : 0) + (abs(ny) > 0.5 ? 0 : -nz),
      uy = 0,
      uz = nx;
    if (abs(ny) > 0.5) {
      ux = ny;
      uy = -nx;
      uz = 0;
    }
    const e = sqrt(ux * ux + uy * uy + uz * uz) || 1;
    ux /= e;
    uy /= e;
    uz /= e;
    const vx = ny * uz - nz * uy,
      vy = nz * ux - nx * uz,
      vz = nx * uy - ny * ux;
    // his hand goes round a little, and that is all that keeps the loop open
    const spin = min(1, abs(this.w) / 8),
      hx = this.hand[0] + 0.02 * spin * cos(phase),
      hy = this.hand[1] + 0.01 * spin * sin(phase),
      hz = this.hand[2] + 0.02 * spin * sin(phase);
    this.at = this.at ?? [0, 0, 0];
    this.at[0] = hx;
    this.at[1] = hy;
    this.at[2] = hz;
    for (let i = 0; i <= LOOP; i++) {
      const a = (i / LOOP) * TAU,
        s = phase + a,
        // it is a rope and not a hoop: two soft waves run round it, and the place where the spoke pulls is a corner
        pull = 0.09 * (1 - free) * spin * ((1 + cos(a)) / 2) ** 6,
        rr = r * (1 + pull + 0.035 * sin(2 * a + 0.7) * spin),
        off = r * spin * (0.055 * sin(2 * a + 1.1) + 0.03 * sin(3 * a - phase * 0.3)) + 0.12 * pull * r,
        x = cos(s) * rr,
        z = sin(s) * rr,
        j = (SPOKE + i) * 3;
      pts[j] = c[0] + ux * x + vx * z + nx * off;
      pts[j + 1] = max(0.006 - y, c[1] + uy * x + vy * z + ny * off);
      pts[j + 2] = c[2] + uz * x + vz * z + nz * off;
    }
    // the spoke hangs back behind the turn. Once the rope is free it is only a tail that follows
    const j = SPOKE * 3,
      lx = pts[j],
      ly = pts[j + 1],
      lz = pts[j + 2],
      tx = -sin(phase),
      tz = cos(phase),
      long = hypot(lx - hx, ly - hy, lz - hz),
      k = 0.2 * long * spin,
      mx = (hx + lx) / 2 - (ux * tx + vx * tz) * k,
      my = (hy + ly) / 2 - (uy * tx + vy * tz) * k - 0.1 * long * (1 - spin * 0.6),
      mz = (hz + lz) / 2 - (uz * tx + vz * tz) * k;
    for (let i = 0; i < SPOKE; i++) {
      const q = i / SPOKE,
        a = (1 - q) * (1 - q),
        b = 2 * q * (1 - q),
        d = q * q,
        t = phase - (1 - q) * 1.1,
        f = 1 + 0.12 * (1 - q); // free: the tail trails on the circle, a little outside
      let x = a * hx + b * mx + d * lx,
        yy = a * hy + b * my + d * ly,
        z = a * hz + b * mz + d * lz;
      if (free > 0) {
        const cx = cos(t) * r * f,
          cz = sin(t) * r * f;
        x = lerp(x, c[0] + ux * cx + vx * cz, free);
        yy = lerp(yy, c[1] + uy * cx + vy * cz + 0.02 * (1 - q), free);
        z = lerp(z, c[2] + uz * cx + vz * cz, free);
      }
      pts[i * 3] = x;
      pts[i * 3 + 1] = yy;
      pts[i * 3 + 2] = z;
    }
  }
  /** How he stands. His right hand is where the rope begins: see .at */
  pose(b, t) {
    const { y, land, joy } = this,
      air = smoothstep(0.01, 0.05, y),
      bob = 0.5 + 0.5 * sin(this.phase);
    MOVES.stand(b, t, { seed: 0.3 });
    b.root.y = y;
    b.hips.y = -0.006 * bob - 0.03 * land;
    for (const [s, c] of [
      [1, 'L'],
      [-1, 'R'],
    ]) {
      // prettier-ignore
      b[`leg${c}`].rx = -0.08 - 0.75 * air - 0.35 * land;
      b[`leg${c}`].rz = s * 0.1;
      b[`shin${c}`].rx = 0.14 + 1.25 * air + 0.7 * land;
    }
    b.armL.rz = lerp(0.42, 2.5, joy) + 0.3 * air;
    b.armL.rx = lerp(-0.18, 0, joy);
    b.foreL.rx = lerp(-0.7, -0.2, joy);
    b.chest.rx = 0.06 + 0.1 * air;
    // he keeps an eye on the loop
    b.head.rx = clamp(0.95 * (0.36 - this.c[1]), -0.4, 0.42);
    b.head.ry = clamp(1.6 * (this.c[0] + 0.02), -0.7, 0.7);
  }
}
