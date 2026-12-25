// A game as children play it: everybody runs after the ball. Numbers only; whoever draws it reads p[] and ball.
//
//   const g = new Kickabout(random, { L: 1, W: .8, goal: .2, each: 4, on: { kick(p, how hard), wall(x, z), goal(team, who, first) } })
//   g.step(dt)            g.first(i)      the smallest one gets a chance, and the whole field knows what this is about
//
// The field: x from -L/2 to L/2, z from -W/2 to W/2. Team 0 plays toward +x. p[i]: { x, z, h, k: how fast 0..1, t: steps, team, keeper, kick, joy, look }
const { hypot, atan2, sin, cos, min, max, abs, exp, sign, PI } = Math;
const near = (a, b) => ((((b - a) % (PI * 2)) + PI * 3) % (PI * 2)) - PI;

export class Kickabout {
  constructor(
    random,
    { L = 1, W = 0.8, goal = 0.2, each = 4, pace = 0.3, turn = 7, grip = 5, roll = 1.1, kick = 0.62, keepers = true, on = {} } = {},
  ) {
    Object.assign(this, { r: random, L, W, goal, pace, turn, grip, roll, power: kick, on });
    this.ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0 };
    this.p = Array.from({ length: each * 2 }, (_, i) => ({ team: i < each ? 0 : 1, keeper: keepers && i % each === 0, n: i % each, x: 0, z: 0, vx: 0, vz: 0, h: 0, k: 0, t: random() * 9, kick: 0, wait: 0, joy: 0, look: 0, seed: random(), quick: 0.85 + 0.3 * random() })); // prettier-ignore
    this.each = each;
    this.score = [0, 0];
    this.phase = 'play';
    this.left = 0;
    this.hero = -1;
    this.start();
    for (const q of this.p) {
      q.x = q.hx;
      q.z = q.hz;
    }
  }
  start() {
    const { L, W, each, r, ball } = this;
    for (const q of this.p) {
      const s = q.team ? 1 : -1,
        m = q.keeper ? 0 : (q.n - (each + 1) / 2 + 0.5) / max(1, each - 1);
      q.hx = s * (q.keeper ? L * 0.46 : L * (0.12 + 0.2 * r()));
      q.hz = q.keeper ? 0 : m * W * 0.8;
      q.h = -s * (PI / 2);
    }
    Object.assign(ball, { x: 0, y: 0, z: 0, vx: (r() - 0.5) * 0.2, vy: 0, vz: (r() - 0.5) * 0.3 });
    this.phase = 'play';
    this.hero = -1;
    this.quiet = 1.2;
  }
  first(i) {
    if (this.phase !== 'play') return false;
    this.phase = 'first';
    this.hero = i;
    this.left = 14;
    const q = this.p[i],
      s = q.team ? -1 : 1,
      { ball } = this;
    // the ball comes to a rest before the goal, all by itself
    ball.tx = s * this.L * 0.2;
    ball.tz = 0.02;
    this.shot = false;
    return true;
  }
  step(dt) {
    const { p, ball, L, W, r } = this;
    this.quiet = max(0, (this.quiet ?? 0) - dt);
    // ---- the ball
    if (ball.tx != null) {
      ball.vx = (ball.tx - ball.x) * 2.2;
      ball.vz = (ball.tz - ball.z) * 2.2;
      if (hypot(ball.tx - ball.x, ball.tz - ball.z) < 0.012) ((ball.tx = null), (ball.vx = ball.vz = 0));
    }
    const f = exp(-dt * (ball.slow ? 0.12 : this.roll));
    ball.vx *= f;
    ball.vz *= f;
    ball.vy -= dt * 3.4;
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    ball.y += ball.vy * dt;
    if (ball.y < 0) {
      ball.y = 0;
      if (ball.vy < -0.35) this.on.bounce?.(ball);
      ball.vy = ball.vy < -0.25 ? -ball.vy * 0.5 : 0;
    }
    const v = hypot(ball.vx, ball.vz);
    ball.spin += (v * dt) / 0.013;
    if (v > 0.01) ball.h = atan2(ball.vx, ball.vz);
    if (abs(ball.z) > W / 2 - 0.02) {
      ball.z = sign(ball.z) * (W / 2 - 0.02);
      ball.vz *= -0.6;
      if (v > 0.2) this.on.wall?.(ball);
    }
    if (abs(ball.x) > L / 2 - 0.02 && this.phase !== 'joy') {
      const s = sign(ball.x),
        inside = abs(ball.z) < this.goal / 2 && ball.y < 0.1;
      if (inside && abs(ball.x) > L / 2 + 0.01) this.scored(s > 0 ? 0 : 1);
      else if (!inside) {
        ball.x = s * (L / 2 - 0.02);
        ball.vx *= -0.6;
        if (v > 0.2) this.on.wall?.(ball);
      }
    }
    if (this.phase === 'joy' && abs(ball.x) > L / 2 + 0.045) {
      ball.x = sign(ball.x) * (L / 2 + 0.045);
      ball.vx = 0;
      ball.vz *= 0.5;
    }
    // ---- who goes for it
    this.left -= dt;
    if (this.phase === 'joy' && this.left < 0) this.start();
    const chase = [[-1, -1], [-1, -1]]; // prettier-ignore
    if (this.phase === 'play')
      for (const t of [0, 1])
        for (let i = 0; i < p.length; i++) {
          const q = p[i];
          if (q.team !== t || q.keeper) continue;
          const d = hypot(q.x - ball.x, q.z - ball.z) / q.quick,
            [a, b] = chase[t];
          if (a < 0 || d < p[a].d) ((chase[t][1] = a), (chase[t][0] = i));
          else if (b < 0 || d < p[b].d) chase[t][1] = i;
          q.d = d;
        }
    for (let i = 0; i < p.length; i++) {
      const q = p[i],
        s = q.team ? -1 : 1; // the way they play
      let x, z, fast, face = null; // prettier-ignore
      q.kick = max(0, q.kick - dt * 3.2);
      q.wait -= dt;
      q.joy += ((this.phase === 'joy' && (q.team === this.by || this.big) ? 1 : 0) - q.joy) * min(1, dt * 4);
      if (this.phase === 'joy') {
        const h = p[this.hero] ?? p[this.last] ?? p[0],
          a = q.seed * 6.28 + (this.big ? this.left * 0.9 : 0);
        if (i === (this.hero >= 0 ? this.hero : this.last)) {
          x = this.big ? sign(ball.x) * L * 0.26 : s * L * 0.2;
          z = this.big ? 0.02 : 0.2 * sin(this.left * 1.7);
          fast = this.big ? 0.4 : 1;
        } else if (this.big || q.team === this.by) {
          x = h.x + sin(a) * (0.1 + 0.05 * q.seed);
          z = h.z + cos(a) * (0.1 + 0.05 * q.seed);
          fast = 1;
          face = atan2(h.x - q.x, h.z - q.z);
        } else {
          x = q.hx;
          z = q.hz;
          fast = 0.5;
        }
      } else if (this.phase === 'first') {
        if (i === this.hero) {
          const back = this.shot ? 0.02 : ball.tx != null || this.left > 11.4 ? 0.16 : 0.018;
          x = this.shot ? q.x : ball.x - s * back;
          z = this.shot ? q.z : ball.z + 0.016;
          fast = this.left > 11.4 ? 0.7 : 0.55;
          face = s * (PI / 2);
          if (!this.shot && this.left < 11 && hypot(q.x - ball.x, q.z - ball.z) < 0.036 && ball.tx == null) {
            // not hard, but it goes where it should
            this.shot = true;
            q.kick = 1;
            ball.slow = true;
            const way = s * (L / 2 + 0.03) - ball.x;
            ball.vx = way / 3.4;
            ball.vz = -ball.z / 3.4 + 0.004;
            this.on.kick?.(q, 0.3);
          }
        } else {
          // everybody else has suddenly something to look at
          const a = q.seed * 6.28;
          x = q.keeper && q.team !== p[this.hero].team ? sign(ball.x || s) * L * 0.47 : ball.x * 0.4 + sin(a) * 0.26 - s * 0.02;
          z = q.keeper && q.team !== p[this.hero].team ? (this.shot ? -0.12 : 0.04) : cos(a) * W * 0.34 + 0.05 * sign(cos(a));
          fast = 0.4;
          face = atan2(ball.x - q.x, ball.z - q.z);
        }
        if (this.left < 0) this.start();
      } else if (q.keeper) {
        x = -s * (L / 2 - 0.045);
        z = max(-this.goal * 0.42, min(this.goal * 0.42, ball.z * 0.8));
        fast = 0.75;
        face = atan2(ball.x - q.x, ball.z - q.z);
        if (abs(ball.x - q.x) < 0.05 && abs(ball.z - q.z) < 0.05 && q.wait < 0) this.hit(q, s, 0.9, (r() - 0.5) * 1.3);
      } else {
        const [a, b] = chase[q.team];
        if (i === a || i === b) {
          const lead = min(0.4, hypot(q.x - ball.x, q.z - ball.z) * 1.2);
          x = ball.x + ball.vx * lead - s * (i === a ? 0.02 : 0.085);
          z = ball.z + ball.vz * lead + (i === b ? (q.seed > 0.5 ? 0.09 : -0.09) : 0);
          fast = i === a ? 1 : 0.8;
          if (i === a && q.wait < 0 && this.quiet <= 0 && hypot(q.x - ball.x, q.z - ball.z) < 0.04 && ball.y < 0.05) {
            const far = s * (L / 2) - ball.x,
              open = abs(far) < L * 0.42,
              aim = open ? atan2((r() - 0.5) * this.goal * 1.5 - ball.z, abs(far)) : (r() - 0.5) * 1.1 - ball.z * 0.8;
            this.hit(q, s, open ? 0.85 + 0.4 * r() : 0.35 + 0.35 * r(), aim, open && r() < 0.4 ? 0.5 : 0);
          }
        } else {
          x = ball.x * 0.45 - s * 0.16 + 0.1 * sin(q.t * 0.2 + q.seed * 9);
          z = q.hz + 0.1 * sin(q.t * 0.13 + q.seed * 20);
          fast = 0.55;
        }
      }
      // nobody runs through anybody
      let ox = 0,
        oz = 0;
      for (let j = 0; j < p.length; j++) {
        if (j === i) continue;
        const dx = q.x - p[j].x,
          dz = q.z - p[j].z,
          d = hypot(dx, dz);
        if (d < 0.075 && d > 1e-5) ((ox += (dx / d) * (0.075 - d) * 14), (oz += (dz / d) * (0.075 - d) * 14));
      }
      const dx = x - q.x,
        dz = z - q.z,
        d = hypot(dx, dz),
        want = min(1, d / 0.09) * fast * this.pace * q.quick,
        g = min(1, dt * this.grip);
      q.vx += ((d > 1e-4 ? (dx / d) * want : 0) + ox * 0.2 - q.vx) * g;
      q.vz += ((d > 1e-4 ? (dz / d) * want : 0) + oz * 0.2 - q.vz) * g;
      q.x = max(-L / 2 + 0.02, min(L / 2 - 0.02, q.x + q.vx * dt));
      q.z = max(-W / 2 + 0.03, min(W / 2 - 0.03, q.z + q.vz * dt));
      const speed = hypot(q.vx, q.vz);
      q.k += (min(1, speed / this.pace) - q.k) * min(1, dt * 8);
      q.t += dt * (0.5 + speed * 9);
      if (speed > 0.05 && face == null) face = atan2(q.vx, q.vz);
      if (face != null) q.h += near(q.h, face) * min(1, dt * this.turn);
      q.look = near(q.h, atan2(ball.x - q.x, ball.z - q.z));
    }
  }
  hit(q, s, hard, aim, up = 0) {
    const { ball } = this,
      v = this.power * hard;
    q.kick = 1;
    q.wait = 0.45 + 0.3 * this.r();
    this.last = this.p.indexOf(q);
    ball.vx = s * cos(aim) * v;
    ball.vz = sin(aim) * v;
    ball.vy = up;
    ball.slow = false;
    this.on.kick?.(q, hard);
  }
  scored(team) {
    this.score[team]++;
    this.by = team;
    this.big = this.phase === 'first';
    if (!this.big) {
      this.hero = -1;
      if (this.p[this.last]?.team !== team) this.last = this.p.findIndex((q) => q.team === team && !q.keeper);
    }
    this.phase = 'joy';
    this.left = this.big ? 8 : 2.8;
    this.ball.slow = false;
    this.on.goal?.(team, this.big ? this.hero : this.last, this.big);
  }
}
