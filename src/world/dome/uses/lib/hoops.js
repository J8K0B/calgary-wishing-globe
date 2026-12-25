// Five people, one ball and one basket. Numbers only, as in kickabout.js: whoever draws it reads p[] and ball.
//
//   const g = new Hoops(random, { n: 5, rim: [0, .36, -.4], w: .8, on: { bounce(ball), swish(p), rim(ball) } })
//   g.step(dt)          the floor: x from -w/2 to w/2, z from the basket to z1
//   p[i]: { x, z, h, k: how fast, t: steps, mode: 0 free, 1 dribbles, 2 both hands, 3 has just let go, joy, hop }        ball: { x, y, z, r, turn }
const { hypot, atan2, sin, cos, min, max, abs, floor, PI } = Math;
const near = (a, b) => ((((b - a) % (PI * 2)) + PI * 3) % (PI * 2)) - PI;

export class Hoops {
  constructor(random, { n = 5, rim = [0, 0.36, -0.4], w = 0.8, z1 = 0.4, r = 0.017, high = 0.16, pace = 0.24, sure = [], on = {} } = {}) {
    Object.assign(this, { r: random, rim, w, z1, high, pace, sure, on });
    this.ball = { x: 0, y: 0.1, z: 0.1, vx: 0, vy: 0, vz: 0, r, turn: 0 };
    this.p = Array.from({ length: n }, (_, i) => {
      const [x, z] = this.place(i, n);
      return {
        x,
        z,
        gx: x,
        gz: z,
        vx: 0,
        vz: 0,
        h: PI,
        k: 0,
        t: random() * 9,
        mode: 0,
        joy: 0,
        hop: 0,
        seed: random(),
        wait: random() * 3,
        let: 0,
      };
    });
    this.score = 0;
    this.take(1 % n);
  }
  /** Somewhere on the arc round the basket. */
  place(i, n) {
    const { r, rim, w, z1 } = this,
      a = ((i + 0.5) / n - 0.5) * 2.5 + (r() - 0.5) * 0.3,
      d = 0.27 + 0.3 * r();
    return [max(-w / 2 + 0.03, min(w / 2 - 0.03, rim[0] + sin(a) * d * 1.1)), min(z1 - 0.03, rim[2] + 0.06 + cos(a) * d)];
  }
  take(i) {
    this.who = i;
    this.state = 'dribble';
    this.beat = 0;
    this.left = 0.8 + 1.3 * this.r();
    const q = this.p[i];
    [q.gx, q.gz] = this.place(floor(this.r() * this.p.length), this.p.length);
    this.passes = (this.passes ?? 0) + 1;
  }
  /** Where the ball is in the hands of somebody. */
  hands(q, up) {
    const s = sin(q.h),
      c = cos(q.h),
      f = 0.034 - 0.012 * up;
    return [q.x + s * f, this.high * (0.72 + 0.75 * up) * (q.tall ?? 1), q.z + c * f];
  }
  fly(from, to, long, arc, next) {
    this.state = 'air';
    this.from = from;
    this.to = to;
    this.long = long;
    this.arc = arc;
    this.u = 0;
    this.next = next;
  }
  step(dt) {
    const { p, ball, rim, r } = this,
      q = p[this.who];
    ball.turn += dt * 6;
    if (this.state === 'dribble') {
      const was = this.beat;
      this.beat += dt * 1.9;
      if (floor(was + 0.5) !== floor(this.beat + 0.5)) this.on.bounce?.(ball);
      const s = sin(q.h),
        c = cos(q.h),
        top = this.high * 0.78 * (q.tall ?? 1);
      // beside the right foot, or before a chair
      const m = min(1, 0.12 + this.beat * 1.6); // from wherever he has caught it
      ball.x += (q.x - c * 0.05 + s * 0.03 - ball.x) * m;
      ball.z += (q.z + s * 0.05 + c * 0.03 - ball.z) * m;
      ball.y += (ball.r + (top - ball.r) * abs(cos(this.beat * PI)) - ball.y) * m;
      q.mode = 1;
      this.left -= dt;
      if (this.left < 0 && abs(cos(this.beat * PI)) > 0.9) {
        const d = hypot(q.x - rim[0], q.z - rim[2]);
        if (this.passes > 1 && (r() < 0.75 || this.passes > 3) && d < 0.62) {
          this.state = 'aim';
          this.left = 0.55;
        } else {
          let j = floor(r() * (p.length - 1));
          if (j >= this.who) j++;
          const g = p[j];
          q.h = atan2(g.x - q.x, g.z - q.z);
          q.let = 1;
          this.who = j;
          this.fly(
            [ball.x, ball.y, ball.z],
            () => this.hands(g, 0.1),
            0.2 + 0.7 * hypot(g.x - q.x, g.z - q.z),
            0.05,
            () => this.take(j),
          );
        }
      }
    } else if (this.state === 'aim') {
      const u = min(1, 1 - this.left / 0.55),
        [x, y, z] = this.hands(q, u);
      ball.x += (x - ball.x) * min(1, dt * 14);
      ball.y += (y - ball.y) * min(1, dt * 14);
      ball.z += (z - ball.z) * min(1, dt * 14);
      q.mode = 2;
      q.gx = q.x;
      q.gz = q.z;
      q.hop = max(0, u - 0.6) * 1.8;
      this.left -= dt;
      if (this.left < 0) {
        const good = r() < (this.sure[this.who] ?? 0.62),
          e = good ? 0 : 0.026,
          a = r() * PI * 2;
        q.let = 1;
        this.shooter = this.who;
        this.passes = 0;
        this.fly([ball.x, ball.y, ball.z], [rim[0] + sin(a) * e, rim[1] + (good ? 0.012 : 0.02), rim[2] + cos(a) * e], 0.72, 0.16, () => {
          this.state = 'loose';
          if (good) {
            this.score++;
            q.joy = 1.5;
            Object.assign(ball, { x: rim[0], z: rim[2], vx: 0.02, vy: -0.42, vz: 0.05 });
            this.on.swish?.(q, this.shooter);
          } else {
            Object.assign(ball, { vx: sin(a) * 0.3, vy: 0.38, vz: abs(cos(a)) * 0.25 + 0.12 });
            this.on.rim?.(ball);
          }
        });
      }
    } else if (this.state === 'air') {
      this.u = min(1, this.u + dt / this.long);
      const { u, from } = this,
        to = typeof this.to === 'function' ? this.to() : this.to;
      ball.x = from[0] + (to[0] - from[0]) * u;
      ball.z = from[2] + (to[2] - from[2]) * u;
      ball.y = from[1] + (to[1] - from[1]) * u + this.arc * 4 * u * (1 - u);
      if (u >= 1) this.next();
    } else {
      ball.vy -= 2.6 * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      if (ball.y < ball.r) {
        ball.y = ball.r;
        if (ball.vy < -0.2) this.on.bounce?.(ball);
        ball.vy = ball.vy < -0.15 ? -0.66 * ball.vy : 0;
        ball.vx *= 0.86;
        ball.vz *= 0.86;
      }
      const e = this.w / 2 - 0.02;
      if (abs(ball.x) > e) ((ball.vx *= -0.7), (ball.x = max(-e, min(e, ball.x))));
      if (ball.z > this.z1 - 0.02 || ball.z < rim[2] - 0.03)
        ((ball.vz *= -0.7), (ball.z = max(rim[2] - 0.03, min(this.z1 - 0.02, ball.z))));
      // whoever is nearest runs for it
      let best = -1,
        d = 9;
      for (let i = 0; i < p.length; i++) {
        const e = hypot(p[i].x - ball.x, p[i].z - ball.z) + (p[i].joy > 0 ? 0.5 : 0);
        if (e < d) ((d = e), (best = i));
      }
      const g = p[best];
      g.gx = ball.x;
      g.gz = ball.z;
      g.wait = 1;
      if (d < 0.05 && ball.y < this.high) {
        this.passes = 0;
        this.take(best);
      }
    }
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      if (i !== this.who || this.state === 'loose') a.mode = 0;
      a.joy = max(0, a.joy - dt);
      a.let = max(0, a.let - dt * 2.2);
      if (a.let > 0 && i !== this.who) a.mode = 3;
      if (this.state !== 'aim' || i !== this.who) a.hop = max(0, a.hop - dt * 3);
      a.wait -= dt;
      if (a.wait < 0 && this.state !== 'aim') {
        a.wait = 2.5 + 3 * r();
        [a.gx, a.gz] = this.place(i, p.length);
      }
      const dx = a.gx - a.x,
        dz = a.gz - a.z,
        d = hypot(dx, dz),
        v = min(1, d / 0.08) * this.pace * (this.state === 'loose' ? 1.25 : 1) * (a.quick ?? 1);
      let ox = 0,
        oz = 0;
      for (let j = 0; j < p.length; j++) {
        if (j === i) continue;
        const ex = a.x - p[j].x,
          ez = a.z - p[j].z,
          e = hypot(ex, ez);
        if (e < 0.1 && e > 1e-5) ((ox += (ex / e) * (0.1 - e) * 2.4), (oz += (ez / e) * (0.1 - e) * 2.4));
      }
      const g = min(1, dt * 6);
      a.vx += ((d > 1e-3 ? (dx / d) * v : 0) + ox - a.vx) * g;
      a.vz += ((d > 1e-3 ? (dz / d) * v : 0) + oz - a.vz) * g;
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      const s = hypot(a.vx, a.vz);
      a.k += (min(1, s / this.pace) - a.k) * min(1, dt * 8);
      a.t += dt * (0.25 + s * 9);
      const face =
        i === this.who && this.state !== 'loose' && this.state !== 'air'
          ? atan2(rim[0] - a.x, rim[2] - a.z)
          : atan2(ball.x - a.x, ball.z - a.z);
      a.h += near(a.h, a.k > 0.5 && this.state === 'loose' ? atan2(a.vx, a.vz) : face) * min(1, dt * 7);
      a.look = near(a.h, atan2(ball.x - a.x, ball.z - a.z));
    }
  }
}
