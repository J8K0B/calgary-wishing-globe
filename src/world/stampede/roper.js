import { TAU, angleDelta, clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { MOVES } from '../people/moves.js';

// The fancy roper, as plain numbers in a frame of their own: 0.42 tall, facing +z, the left hand at +x. Trick roping was at home at the very first Stampede.
// A rope that spins has a mind of its own, so there is no clip here: a trick only says where the loop would like to be, how large it is and how it is tilted, and the loop
// gets there in its own time.
//
//   roper.update(dt)       .pts   the rope, SEGMENTS + 1 points, x y z after another: from the right hand down the spoke, and once round the loop
//   roper.pose(b, t)       .at, .left   where the hands are        .y   how high both feet are in the air        .turn   which way the roper has turned
//   roper.do(name)         a trick from TRICKS, now. Left alone, one comes after the other
//   roper.power            0..1 how much more than usual: the loop grows with it (roper.system.js, the secret)
//   roper.caught           0..1 the loop lies round something out there, at .sky { x, y, z, r } in the world, and both hands hold on. .lift: it pulls that high
//   roper.base             { x, y, z, h, size } where all this stands in the world
const { sin, cos, max, min, abs, hypot, sqrt, exp, atan2 } = Math;
export const SEGMENTS = 46;
const SPOKE = 12,
  LOOP = SEGMENTS - SPOKE,
  ARM = 0.131, //                      how far a hand reaches
  SHOULDER = [-0.043, 0.311, 0];

// Each trick: seconds, and what it wants at second u: c (middle of the loop), r, n (which way it is flat), h (the hand), w (radians per second), up (a jump)
const flat = (o, u, k) => {
  o.c = [-0.05, 0.075 + 0.015 * sin(u * 1.3), 0.23 + 0.12 * k];
  o.r = 0.13 + 0.17 * k;
  o.n = [0.1 * sin(u * 0.9), 1, -0.16];
  o.h = [-0.1, 0.3 + 0.03 * k, 0.16];
  o.w = 10.5 - 3 * k;
};
const over = (o, u, k) => {
  o.c = [0, 0.515 + 0.07 * k, 0];
  o.r = 0.17 + 0.2 * k;
  o.n = [0.12 * sin(u * 2.1), 1, 0.12 * cos(u * 2.1)];
  o.h = [-0.05, 0.442, 0.012];
  o.w = 10.5 - 3 * k;
};
export const TRICKS = {
  /** The rope hangs from the hand. */
  rest: [4, (o) => { o.c = [-0.085, 0.165, 0.035]; o.r = 0.034; o.n = [1, 0.1, 0.2]; o.h = [-0.078, 0.2, 0.03]; o.w = 0; }], // prettier-ignore
  flat: [6, flat],
  over: [1.6, over],
  /** The wedding ring: down over the hat, once round the boots, and up again. */
  ring: [7, (o, u, k) => { over(o, u, k); o.c[1] = lerp(0.52, 0.085, 0.5 - 0.5 * cos((u / 7) * TAU * 2)); o.r = 0.16 + 0.14 * k; }], // prettier-ignore
  /** The Texas skip: a wheel of rope that stands on its edge, and the roper goes through it, from one side to the other and back. */
  skip: [7.6, (o, u, k) => {
    const a = u * 3.3,
      x = cos(a),
      R = 0.235 + 0.09 * k;
    o.c = [0.21 * x * (1 + 0.3 * k), R + 0.035, 0.03];
    o.r = R;
    o.n = [1, 0, 0.25 * x];
    o.h = [-0.02 + 0.07 * x, 0.335, 0.12];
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
    this.last = 'over';
    this.u = 0;
    this.long = 5;
    this.power = 0;
    this.quiet = false; //     somebody else has the ring just now: the rope is coiled, and there is something to watch
    this.joy = 0;
    this.caught = 0;
    this.sky = { x: 0, y: 1, z: 0, r: 0.4 };
    this.lift = 0;
    this.base = { x: 0, y: 0, z: 0, h: 0, size: 1 };
    this.turn = 0;
    this.y = 0;
    this.land = 0;
    this.phase = 0;
    this.want = {};
    // the loop as it is just now
    this.c = [-0.05, 0.08, 0.23];
    this.r = 0.13;
    this.n = [0, 1, 0];
    this.hand = [-0.1, 0.3, 0.16];
    this.w = 10;
    this.at = [-0.1, 0.3, 0.16];
    this.left = [0.06, 0.2, 0.05];
    this.there = [0, 0, 0];
    this.joint = [0, 0, 0];
    this.lean = 0;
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
      { caught: k } = this;
    o.up = 0;
    o.quick = 6;
    TRICKS[this.trick][1](o, this.u, this.power);
    this.#face(dt);
    if (k > 0) {
      const s = this.#here(this.sky),
        sway = 0.1 * k;
      for (let i = 0; i < 3; i++) o.c[i] = lerp(o.c[i], s[i], k);
      o.r = lerp(o.r, this.sky.r / this.base.size, k);
      o.n = [lerp(o.n[0], sway * sin(this.u * 2.3), k), lerp(o.n[1], 1, k), lerp(o.n[2], sway * cos(this.u * 1.9), k)];
      // the arm points along the rope
      const a = this.#shoulder(),
        long = hypot(s[0] - a[0], s[1] - a[1], s[2] - a[2]) || 1;
      for (let i = 0; i < 3; i++) o.h[i] = lerp(o.h[i], a[i] + ((s[i] - a[i]) / long) * 0.115 - (i === 1 ? 0.03 : 0), k);
      o.w *= 1 - k;
      o.up = lerp(o.up, this.lift, k);
      o.quick = lerp(o.quick, 10, k);
    }
    const q = o.quick;
    for (let i = 0; i < 3; i++) {
      this.c[i] = damp(this.c[i], o.c[i], q, dt);
      this.n[i] = damp(this.n[i], o.n[i], q, dt);
      this.hand[i] = damp(this.hand[i], o.h[i], q * 1.3, dt);
    }
    this.r = damp(this.r, o.r, q * 0.8, dt);
    this.w = damp(this.w, o.w, 4 + 8 * k, dt);
    this.phase += this.w * dt;
    const was = this.y;
    this.y = damp(this.y, o.up, k > 0.5 ? 7 : 22, dt);
    if (was > 0.012 && this.y <= 0.012) this.land = 1;
    this.land = max(0, this.land - dt * 4);
    this.#lay(dt);
  }
  /** Whoever has something on a rope turns to it, and what hangs in the air stays where it is meanwhile. */
  #face(dt) {
    const { base: b, sky, c, n } = this,
      want = this.caught > 0.02 ? clamp(angleDelta(b.h, atan2(sky.x - b.x, sky.z - b.z)), -2.6, 2.6) : 0,
      was = this.turn;
    this.turn = damp(was, want, 5, dt);
    const d = this.turn - was,
      s = sin(d),
      e = cos(d);
    for (const v of [c, n]) {
      const [x, , z] = v;
      v[0] = x * e - z * s;
      v[2] = x * s + z * e;
    }
  }
  /** Where the right shoulder is: it goes back with everything else when the rope pulls. */
  #shoulder() {
    const { caught: k, y, joint } = this,
      hangs = smoothstep(0.02, 0.07, y) * k;
    this.lean = -0.36 * k * (1 - hangs) + 0.3 * hangs;
    joint[0] = SHOULDER[0];
    joint[1] = SHOULDER[1] * cos(this.lean) - 0.018 * k;
    joint[2] = SHOULDER[1] * sin(this.lean);
    return joint;
  }
  /** A place in the world as it looks from the roper's boots. */
  #here(p) {
    const { base: b, there } = this,
      h = b.h + this.turn,
      s = sin(h),
      c = cos(h),
      x = (p.x - b.x) / b.size,
      z = (p.z - b.z) / b.size;
    there[0] = x * c - z * s;
    there[1] = (p.y - b.y) / b.size - this.y;
    there[2] = x * s + z * c;
    return there;
  }
  /** The rope, from what the loop is just now. */
  #lay(dt) {
    const { pts, c, r, caught, y, at } = this;
    let [nx, ny, nz] = this.n;
    const l = hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    // two directions in the plane of the loop: u across, v along
    const lies = abs(ny) > 0.5;
    let ux = lies ? ny : -nz,
      uy = lies ? -nx : 0,
      uz = lies ? 0 : nx;
    const e = sqrt(ux * ux + uy * uy + uz * uz) || 1;
    ux /= e;
    uy /= e;
    uz /= e;
    const vx = ny * uz - nz * uy,
      vy = nz * ux - nx * uz,
      vz = nx * uy - ny * ux;
    // the hand goes round a little, and that is all that keeps the loop open. It cannot be farther away than an arm is long
    const spin = min(1, abs(this.w) / 8);
    const from = this.#shoulder();
    at[0] = this.hand[0] + 0.02 * spin * cos(this.phase) - from[0];
    at[1] = this.hand[1] + 0.01 * spin * sin(this.phase) - from[1];
    at[2] = this.hand[2] + 0.02 * spin * sin(this.phase) - from[2];
    const far = max(1, hypot(at[0], at[1], at[2]) / ARM);
    for (let i = 0; i < 3; i++) at[i] = from[i] + at[i] / far;
    const [hx, hy, hz] = at;
    // a loop that lies round something is tied at the side from which it is held
    if (caught > 0.3) {
      const x = hx - c[0],
        yy = hy - c[1],
        z = hz - c[2],
        tied = atan2(x * vx + yy * vy + z * vz, x * ux + yy * uy + z * uz);
      this.phase += angleDelta(this.phase, tied) * (1 - exp(-9 * dt)) * caught;
    }
    const { phase } = this,
      shiver = caught * 0.03;
    for (let i = 0; i <= LOOP; i++) {
      const a = (i / LOOP) * TAU,
        s = phase + a,
        // it is a rope and not a hoop: two soft waves run round it, and the place where the spoke pulls is a corner
        pull = 0.09 * max(spin, caught) * ((1 + cos(a)) / 2) ** 6,
        rr = r * (1 + pull + 0.035 * sin(2 * a + 0.7) * spin + shiver * sin(3 * a + this.u * 11)),
        off =
          r * (spin * (0.055 * sin(2 * a + 1.1) + 0.03 * sin(3 * a - phase * 0.3)) + shiver * 1.6 * sin(2 * a - this.u * 9)) +
          0.12 * pull * r,
        x = cos(s) * rr,
        z = sin(s) * rr,
        j = (SPOKE + i) * 3;
      pts[j] = c[0] + ux * x + vx * z + nx * off;
      pts[j + 1] = max(0.006 - y, c[1] + uy * x + vy * z + ny * off);
      pts[j + 2] = c[2] + uz * x + vz * z + nz * off;
    }
    // the spoke hangs back behind the turn, and sags a little when it is long and still
    const j = SPOKE * 3,
      lx = pts[j],
      ly = pts[j + 1],
      lz = pts[j + 2],
      tx = -sin(phase),
      tz = cos(phase),
      long = hypot(lx - hx, ly - hy, lz - hz),
      k = 0.2 * long * spin,
      mx = (hx + lx) / 2 - (ux * tx + vx * tz) * k,
      my = (hy + ly) / 2 - (uy * tx + vy * tz) * k - 0.1 * long * (1 - spin * 0.6) * (1 - 0.6 * caught),
      mz = (hz + lz) / 2 - (uz * tx + vz * tz) * k;
    for (let i = 0; i < SPOKE; i++) {
      const q = i / SPOKE,
        a = (1 - q) * (1 - q),
        b = 2 * q * (1 - q),
        d = q * q;
      pts[i * 3] = a * hx + b * mx + d * lx;
      pts[i * 3 + 1] = a * hy + b * my + d * ly;
      pts[i * 3 + 2] = a * hz + b * mz + d * lz;
    }
    // the other hand takes hold behind the first one
    const back = -0.05 / (long || 1);
    this.left[0] = hx + (lx - hx) * back + 0.012;
    this.left[1] = hy + (ly - hy) * back - 0.012;
    this.left[2] = hz + (lz - hz) * back;
  }
  /** How somebody stands who does this. The right hand is where the rope begins: see .at */
  pose(b, t) {
    const { y, land, joy, caught: k } = this,
      air = smoothstep(0.01, 0.05, y) * (1 - k),
      hangs = smoothstep(0.02, 0.07, y) * k,
      bob = 0.5 + 0.5 * sin(this.phase);
    MOVES.stand(b, t, { seed: 0.3 });
    b.root.y = y;
    b.hips.y = -0.006 * bob * (1 - k) - 0.03 * land - 0.018 * k * (1 - hangs);
    // heels in the snow and all the weight against it. Then even that is not enough
    b.root.rx = this.lean;
    for (const [s, c] of [
      [1, 'L'],
      [-1, 'R'],
    ]) {
      // prettier-ignore
      b[`leg${c}`].rx = -0.08 - 0.75 * air - 0.35 * land - k * (1 - hangs) * (0.18 + 0.2 * s) + hangs * 0.55 * s * sin(t * 8.5);
      b[`leg${c}`].rz = s * (0.1 + 0.08 * k);
      b[`shin${c}`].rx = 0.14 + 1.25 * air + 0.7 * land + k * 0.2 + hangs * (0.35 + 0.3 * sin(t * 8.5 + s));
    }
    b.armL.rz = lerp(0.42, 2.5, joy) + 0.3 * air;
    b.armL.rx = lerp(-0.18, 0, joy);
    b.foreL.rx = lerp(-0.7, -0.2, joy);
    b.chest.rx = 0.06 + 0.1 * air - 0.08 * k;
    // the eyes are on the loop
    b.head.rx = lerp(clamp(0.95 * (0.36 - this.c[1]), -0.4, 0.42), -0.3, k);
    b.head.ry = clamp(1.6 * (this.c[0] + 0.02), -0.7, 0.7) * (1 - k);
  }
}
