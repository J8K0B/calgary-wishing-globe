// A game of hockey, as numbers: who skates where, who has the puck, and what comes of a shot. Nothing in here is drawn (that is uses/hockey.js), and it knows no more
// of the rules than one sees from the rafters. Points are those of the building (shape.js): the rink lies along z, red shoots toward -z, blue toward +z.
//
//   const game = new Shinny(random, { stop(i), hit(x, z, how), whistle(), shot(i), result(kind, team, i, asked), drop(), tale(at) }, { goals, score, hands });
//                             goals: how many of the shots nobody has asked for go in, 0..1. hands: for each of the twelve, 1 his blade is on his left, -1 on his right
//   game.step(dt, drawn)      drawn: there has been a picture since the last step (true if nobody says)
//   game.ask(x, z, kind)      somebody wants to see a shot from there: whoever is nearest gets the puck. kind: 'goal' 'save' 'post' 'wide'
//   game.tell()               the play from June 5, 2004: HERO goes to the net, the puck goes in off his skate, a pad kicks it out again, and for a moment nobody breathes
//                             (tale: 'rush' 'pass' 'skate' 'over' 'pad' 'hush'). Then it counts: result('goal', 0, HERO, true), and game.told until somebody sets it back
//   game.pause() game.resume()      everybody to the bench, and out again. game.again(): at once
//
// people: 0 to 4 red (centre, left and right wing, left and right defence), 5 their goalie, 6 to 10 and 11 blue, 12 the referee, 13 the linesman
import { RINK } from '../../shape.js';

const { sin, cos, atan2, hypot, min, max, abs, sign, PI, exp } = Math,
  TAU = PI * 2;
export const GOAL = 1.2, //  the goal line
  MOUTH = 0.095, //          half a net
  DOTS = [[0, 0], [0.34, 0.93], [-0.34, 0.93], [0.34, -0.93], [-0.34, -0.93]]; // prettier-ignore
/** The left wing of the red ones: number 23. */
export const HERO = 1;
const TOP = 0.66, //         as fast as anybody skates
  PUSH = 1.7, //             and how hard
  REACH = 0.1; //            from the skates to the blade of the stick

const turnTo = (from, to) => {
  const d = (((to - from + PI) % TAU) + TAU) % TAU;
  return d - PI;
};
/** Keep a point inside the boards, m away from them. Returns how it was pushed: [x, z] of the wall's normal, or null. */
const wall = [0, 0];
export function keep(p, m) {
  const a = RINK.x - m,
    b = RINK.z - m,
    c = max(0.02, RINK.corner - m),
    qx = abs(p.x) - (a - c),
    qz = abs(p.z) - (b - c);
  if (qx > 0 && qz > 0) {
    const d = hypot(qx, qz);
    if (d <= c) return null;
    wall[0] = (-sign(p.x) * qx) / d;
    wall[1] = (-sign(p.z) * qz) / d;
    p.x = sign(p.x) * (a - c + (qx / d) * c);
    p.z = sign(p.z) * (b - c + (qz / d) * c);
    return wall;
  }
  if (qx > c) {
    p.x = sign(p.x) * a;
    wall[0] = -sign(p.x);
    wall[1] = 0;
    return wall;
  }
  if (qz > c) {
    p.z = sign(p.z) * b;
    wall[0] = 0;
    wall[1] = -sign(p.z);
    return wall;
  }
  return null;
}

export class Shinny {
  constructor(random, on = {}, { goals = 0.1, score = [0, 0], hands = null } = {}) {
    this.r = random;
    this.on = on;
    this.goals = goals;
    this.score = [...score];
    this.tale = null; // while the play of that night is on: { at, t, seen, pace, from, x, z }
    this.told = false;
    this.eye = { x: 0, z: 0 }; // what everybody watches from the bench
    this.time = 0; //    of play
    this.phase = 'stop'; // stop: before a face-off   play   goal: arms in the air   break: the ice belongs to the machine
    this.clock = 0; //   how long this phase has lasted
    this.dot = DOTS[0];
    this.long = 3; //    how long the puck lies there and waits
    this.puck = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, who: -1, last: 0, shot: null, wanted: -1, free: 0 };
    this.p = Array.from({ length: 14 }, (_, i) => {
      const team = i < 6 ? 0 : i < 12 ? 1 : 2,
        role = i < 12 ? i % 6 : 6 + (i - 12);
      return {
        i,
        team,
        role,
        dir: team === 0 ? -1 : 1,
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        h: team === 0 ? PI : 0,
        turn: 0, //    how fast he turns, for the lean
        t: random() * 9, // the beat of his legs
        k: 0, //       how hard he works
        stop: 0, //    seconds of a stop in snow that are left
        side: 1, //    of a stop: which shoulder goes first
        hand: hands?.[i] ?? (i % 3 === 1 ? -1 : 1), // the blade is on his left (1) or his right (-1)
        swing: 0, //   -1 the stick is up behind him, 1 it has gone through
        wind: 0, //    seconds until he shoots
        cheer: 0, //   0..1
        sad: 0,
        drop: 0, //    of a goalie: 1 he is down on his pads
        glove: 0,
        kick: 0, //    and a leg: -1 it is behind him, 1 it has gone through
        look: 0,
        tx: 0,
        tz: 0,
        think: random(),
        away: 0, //    he has just lost the puck and leaves it alone for so long
        in: 1, //      1 on the ice .. 0 on the bench
      };
    });
    this.first();
  }
  /** Everybody stands where he belongs, at once. */
  first() {
    for (const p of this.p) {
      this.line(p);
      p.x = p.tx;
      p.z = p.tz;
      p.vx = p.vz = 0;
    }
    this.lay();
  }
  lay() {
    const { puck, dot } = this;
    Object.assign(puck, { x: dot[0], z: dot[1], y: 0, vx: 0, vz: 0, vy: 0, who: -1, shot: null, wanted: -1 });
  }

  // ---- where they want to be -----------------------------------------------------------------------
  /** Round the dot, before the puck drops. */
  line(p) {
    const [x, z] = this.dot,
      back = -p.dir,
      side = p.team === 0 ? -1 : 1; // the left wing of one looks at the right wing of the other
    if (p.role === 0) [p.tx, p.tz] = [x, z + back * 0.115];
    else if (p.role < 3) [p.tx, p.tz] = [x + side * (p.role === 1 ? 0.25 : -0.25), z + back * 0.085];
    else if (p.role < 5) [p.tx, p.tz] = [x + side * (p.role === 3 ? 0.16 : -0.16), z + back * 0.34];
    else if (p.role === 5) [p.tx, p.tz] = [0, back * (GOAL - 0.07)];
    else if (p.role === 6) [p.tx, p.tz] = [x + 0.13, z];
    else [p.tx, p.tz] = [x < 0 ? 0.55 : -0.55, z * 0.6 + 0.3];
    p.tx = max(-0.56, min(0.56, p.tx));
  }
  /** During the game. across and ahead: of the puck, as the man's own team sees it. */
  place(p) {
    const { puck } = this,
      d = p.dir,
      own = this.has === p.team,
      loose = this.has < 0,
      u = puck.x * d,
      w = puck.z * d; // -GOAL his own net, GOAL the other one
    let a = 0,
      f = 0;
    if (own) {
      if (p.role === 0) [a, f] = w > 0.45 ? [-0.32 * sign(u || 1), 0.86] : [-u * 0.45, w + 0.2];
      else if (p.role === 1) [a, f] = [0.5, min(1.02, w + 0.42)];
      else if (p.role === 2) [a, f] = [-0.5, min(0.95, w + 0.36)];
      else if (p.role === 3) [a, f] = [0.33, min(0.5, w - 0.32)];
      else [a, f] = [-0.33, min(0.5, w - 0.42)];
    } else {
      if (p.role === 0) [a, f] = [u * 0.55, max(-0.85, w - (loose ? 0.1 : 0.22))];
      else if (p.role === 1) [a, f] = [0.42, max(-0.62, w - 0.3)];
      else if (p.role === 2) [a, f] = [-0.42, max(-0.62, w - 0.26)];
      else [a, f] = [(p.role === 3 ? 0.17 : -0.17) + u * 0.4, max(-1.0, w - 0.52)];
    }
    // nobody stands like a chessman
    const n = this.time * 0.55 + p.i * 2.4;
    p.tx = a * d + 0.07 * sin(n);
    p.tz = f * d + 0.07 * cos(n * 1.27);
  }
  /** The one of a team who is nearest to a point (goalies stay at home). */
  near(team, x, z, not = -1) {
    let best = -1,
      d = 1e9;
    for (let i = 0; i < 12; i++) {
      const p = this.p[i];
      if (p.role === 5 || i === not || (team >= 0 && p.team !== team)) continue;
      const e = hypot(p.x + p.vx * 0.25 - x, p.z + p.vz * 0.25 - z) + (p.away > 0 ? 0.6 : 0);
      if (e < d) {
        d = e;
        best = i;
      }
    }
    return best;
  }

  // ---- skating -------------------------------------------------------------------------------------
  skate(p, dt, top) {
    let wx = p.tx - p.x,
      wz = p.tz - p.z;
    const d = hypot(wx, wz),
      v = min(top, d * 2.6),
      speed = hypot(p.vx, p.vz);
    if (d > 1e-4) {
      wx *= v / d;
      wz *= v / d;
    }
    for (const q of this.p) {
      if (q === p || q.in < 0.5) continue;
      const x = p.x - q.x,
        z = p.z - q.z,
        e = hypot(x, z),
        room = q.role === 5 || p.role > 5 ? 0.15 : 0.12;
      if (e < room && e > 1e-4) {
        const s = ((room - e) / room) * 0.95;
        wx += (x / e) * s;
        wz += (z / e) * s;
      }
    }
    // round the net, not through it
    if (p.role !== 5 && abs(p.x) < 0.19 && abs(p.z) > GOAL - 0.06 && abs(p.z) < GOAL + 0.17) wx += (sign(p.x) || 1) * 0.5;
    if (p.stop > 0) {
      p.stop -= dt;
      const s = max(0, speed - 2.3 * dt) / max(1e-4, speed);
      p.vx *= s;
      p.vz *= s;
      p.k = 0;
    } else {
      if (speed > 0.38 && p.role < 5 && (wx * p.vx + wz * p.vz) / speed < -0.12 && this.phase === 'play') {
        // the wish points the other way: both skates across, and the snow flies
        p.stop = 0.36;
        p.side = this.r() < 0.5 ? 1 : -1;
        this.on.stop?.(p.i);
      }
      let ax = (wx - p.vx) * 5,
        az = (wz - p.vz) * 5;
      const a = hypot(ax, az),
        most = PUSH * (0.55 + 0.45 * min(1, speed * 3 + 0.4));
      if (a > most) {
        ax *= most / a;
        az *= most / a;
      }
      p.vx += ax * dt;
      p.vz += az * dt;
      const along = speed > 0.03 ? (ax * p.vx + az * p.vz) / speed : a;
      p.k += (max(speed > 0.3 ? 0.35 : 0.1, min(1, along * 0.8)) - p.k) * min(1, dt * 5);
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const n = keep(p, 0.055);
    if (n) {
      const into = p.vx * n[0] + p.vz * n[1];
      if (into < 0) {
        p.vx -= into * n[0];
        p.vz -= into * n[1];
      }
    }
    // the way he faces: where he goes. Whoever is slow, or backs away before the puck, keeps his eyes on it
    const s = hypot(p.vx, p.vz),
      toPuck = atan2(this.puck.x - p.x, this.puck.z - p.z);
    let h = atan2(p.vx, p.vz);
    if (p.stop > 0) h += p.side * 1.45;
    else if (s < 0.14 || (this.has >= 0 && this.has !== p.team && p.role > 2 && cos(h - toPuck) < 0.2)) h = toPuck;
    if (p.role >= 6 && s < 0.2) h = toPuck;
    if (p.wind > 0 || p.swing > 0.05) h = p.aim;
    const q = turnTo(p.h, h),
      step = q * min(1, dt * (p.stop > 0 || p.wind > 0 ? 14 : 6.5));
    p.turn += (step / max(dt, 1e-3) - p.turn) * min(1, dt * 7);
    p.h += step;
    p.t += dt * (0.35 + s * 1.7) * (0.35 + 0.65 * min(1, p.k * 1.4));
    p.speed = s;
    p.look += (max(-1.15, min(1.15, turnTo(p.h, toPuck))) - p.look) * min(1, dt * 7);
    if (p.swing > 0) p.swing = max(0, p.swing - dt * 2.4);
    p.away -= dt;
  }

  // ---- the puck ------------------------------------------------------------------------------------
  /** Where the blade of his stick is. */
  blade(p, out) {
    const f = REACH * (p.stop > 0 ? 0.8 : 1),
      s = p.hand * 0.034 + 0.03 * sin(this.time * 7.5 + p.i) * (this.puck.who === p.i && p.wind <= 0 ? 1 : 0);
    out.x = p.x + sin(p.h) * f + cos(p.h) * s;
    out.z = p.z + cos(p.h) * f - sin(p.h) * s;
    return out;
  }
  give(i) {
    const { puck } = this;
    puck.who = i;
    puck.last = i;
    puck.wanted = -1;
    puck.shot = null;
    puck.vx = puck.vz = puck.vy = puck.y = 0;
    this.p[i].think = 0.35 + 0.4 * this.r();
    this.held = 0;
  }
  send(x, z, speed, i) {
    const { puck } = this,
      d = hypot(x - puck.x, z - puck.z) || 1;
    puck.vx = ((x - puck.x) / d) * speed;
    puck.vz = ((z - puck.z) / d) * speed;
    puck.who = -1;
    puck.free = 0;
    this.p[i].away = 0.5;
    this.on.hit?.(puck.x, puck.z, 'stick');
  }
  /** To the one who stands best. */
  pass(p, must) {
    let best = null,
      most = must ? -9 : 0.12;
    for (const q of this.p) {
      if (q === p || q.team !== p.team || q.role === 5) continue;
      const t = hypot(q.x - p.x, q.z - p.z) / 1.7,
        x = q.x + q.vx * t,
        z = q.z + q.vz * t,
        d = hypot(x - p.x, z - p.z);
      if (d < 0.22 || d > 1.35) continue;
      let open = 0.3;
      for (const o of this.p) {
        if (o.team !== 1 - p.team || o.role === 5) continue;
        const s = max(0, min(1, ((o.x - p.x) * (x - p.x) + (o.z - p.z) * (z - p.z)) / (d * d)));
        open = min(open, hypot(p.x + (x - p.x) * s - o.x, p.z + (z - p.z) * s - o.z) - 0.05);
      }
      const v = open * 2.4 + (z - p.z) * p.dir * 0.8 - abs(d - 0.6) * 0.25 + 0.25 * this.r();
      if (v > most) {
        most = v;
        best = [q.i, x, z];
      }
    }
    if (!best) return false;
    p.swing = 0.45;
    p.aim = p.h;
    this.send(best[1], best[2], 1.55 + 0.35 * this.r(), p.i);
    this.puck.wanted = best[0];
    return true;
  }
  /** He leans into it. */
  aim(p, kind = null) {
    p.wind = 0.3;
    p.kind = kind;
    p.aim = atan2(-p.x * 0.9, p.dir * GOAL - p.z);
  }
  shoot(p) {
    const { r, puck } = this,
      asked = p.kind,
      far = hypot(p.x, p.dir * GOAL - p.z),
      roll = r(),
      kind = asked ?? (roll < this.goals ? 'goal' : roll < this.goals + 0.07 ? 'post' : roll < 0.42 ? 'wide' : 'save'),
      side = r() < 0.5 ? -1 : 1,
      x = { goal: side * MOUTH * 0.72, save: side * MOUTH * r() * 0.8, post: side * MOUTH, wide: side * (MOUTH + 0.05 + 0.12 * r()) }[kind],
      time = far / 2.9;
    p.swing = 1;
    p.wind = 0;
    p.kind = null;
    this.send(x, p.dir * GOAL, 2.9, p.i);
    puck.shot = { kind, x, team: p.team, by: p.i, asked: !!asked, high: kind === 'post' ? 0.04 : 0.015 + 0.06 * r(), t: 0, time };
    this.on.shot?.(p.i);
  }
  /** What the man with the puck does. */
  carry(p, dt) {
    const { puck, r } = this,
      w = p.z * p.dir,
      goal = hypot(p.x, p.dir * GOAL - p.z);
    this.held += dt;
    if (p.wind > 0) {
      p.wind -= dt;
      p.swing = -min(1, (0.3 - p.wind) / 0.2);
      p.tx = p.x + p.vx * 0.3;
      p.tz = p.z + p.vz * 0.3;
      if (p.wind <= 0) this.shoot(p);
      return;
    }
    // where to: down the wing, and in
    const wing = (p.role === 0 ? 0.12 : p.role === 1 || p.role === 3 ? 0.36 : -0.36) * p.dir;
    p.tx = w > 0.35 ? wing * 0.55 : wing;
    p.tz = p.dir * (w > 0.62 ? 0.92 : 1.02);
    let foe = 9;
    for (const q of this.p) {
      if (q.team !== 1 - p.team || q.role === 5) continue;
      const x = q.x - p.x,
        z = q.z - p.z,
        d = hypot(x, z);
      foe = min(foe, d);
      if (d < 0.32 && z * p.dir > -0.04) p.tx += -sign(x || 1) * (0.32 - d) * 1.3; // round him
    }
    if (this.wish) {
      // somebody up there has asked for it
      p.tz = p.dir * 0.8;
      if (goal < 0.78 || this.held > 1.5) {
        this.aim(p, this.wish);
        this.wish = null;
      }
      return;
    }
    p.think -= dt;
    if (p.think > 0) return;
    p.think = 0.22 + 0.3 * r();
    if (goal < 0.82 && w < GOAL - 0.1 && (r() < 0.42 || this.held > 1.6)) this.aim(p);
    else if (foe < 0.2 ? r() < 0.75 : r() < 0.22) this.pass(p, foe < 0.14);
    else if (w > 1.0) this.pass(p, true);
    void puck;
  }
  loose(dt) {
    const { puck } = this,
      drag = exp(-dt * (puck.shot ? 0.05 : 0.42));
    puck.free += dt;
    puck.vx *= drag;
    puck.vz *= drag;
    const z0 = puck.z;
    puck.x += puck.vx * dt;
    puck.z += puck.vz * dt;
    const s = puck.shot;
    if (s) {
      s.t += dt;
      const q = min(1, s.t / s.time);
      puck.y = s.high * sin(min(1, q * 1.1) * PI * 0.6);
      const team = s.team,
        keeper = this.p[team === 0 ? 11 : 5],
        dir = team === 0 ? -1 : 1,
        line = dir * (s.kind === 'save' ? GOAL - 0.075 : GOAL);
      if ((puck.z - line) * dir >= 0 && (z0 - line) * dir < 0) {
        puck.shot = null;
        this.on.result?.(s.kind, team, s.by, s.asked);
        if (s.kind === 'goal') {
          this.goal(s);
          return;
        }
        if (s.kind === 'save') {
          keeper.glove = 1;
          puck.y = 0.05;
          if (this.r() < (s.asked ? 0.35 : 0.5)) {
            // he has it, and keeps it
            puck.who = keeper.i;
            puck.vx = puck.vz = 0;
            this.whistle(DOTS[(dir > 0 ? 1 : 3) + (this.r() < 0.5 ? 0 : 1)]);
            return;
          }
          puck.vz = -dir * (0.5 + 0.5 * this.r());
          puck.vx = (this.r() - 0.5) * 1.6;
        }
        if (s.kind === 'post') {
          puck.vz *= -0.55;
          puck.vx = sign(puck.x) * (0.4 + 0.5 * this.r());
          this.on.hit?.(puck.x, puck.z, 'post');
        }
      }
    } else puck.y = max(0, puck.y - dt * 0.5);
    const n = keep(puck, 0.02);
    if (n) {
      const into = puck.vx * n[0] + puck.vz * n[1];
      if (into < 0) {
        puck.vx -= 1.6 * into * n[0];
        puck.vz -= 1.6 * into * n[1];
        if (into < -0.25) this.on.hit?.(puck.x, puck.z, 'boards');
      }
    }
    if (puck.shot) return;
    // whose is it?
    for (const p of this.p) {
      if (p.team > 1 || p.role === 5 || p.away > 0 || ((this.wish || this.tale) && puck.wanted !== p.i)) continue;
      const b = this.blade(p, _b),
        d = min(hypot(b.x - puck.x, b.z - puck.z), hypot(p.x - puck.x, p.z - puck.z)),
        v = hypot(puck.vx - p.vx, puck.vz - p.vz),
        mine = puck.wanted === p.i;
      if (d < (mine ? 0.085 : 0.055) && (mine || v < 1 || this.r() < dt * 9)) {
        this.give(p.i);
        break;
      }
    }
  }
  whistle(dot, long = 1.5 + 2.5 * this.r()) {
    this.phase = 'stop';
    this.clock = 0;
    this.dot = dot;
    this.long = long;
    this.wish = this.tale = null;
    for (const p of this.p) p.wind = 0;
    this.on.whistle?.();
  }
  goal(s) {
    const { puck } = this;
    this.score[s.team]++;
    this.phase = 'goal';
    this.clock = 0;
    this.by = s.by;
    this.wish = null;
    puck.vx = puck.vz = 0;
    puck.x = s.x;
    puck.z = (s.team === 0 ? -1 : 1) * (GOAL + 0.055);
    puck.who = -1;
  }

  // ---- once a frame --------------------------------------------------------------------------------
  goalie(p, dt) {
    const { puck } = this,
      home = -p.dir * GOAL,
      dx = puck.x,
      dz = puck.z - home,
      d = hypot(dx, dz) || 1,
      s = puck.shot,
      danger = s && s.team !== p.team;
    let x = (dx / d) * 0.075,
      z = home + (dz / d) * 0.085;
    if (abs(puck.z) > GOAL) [x, z] = [sign(puck.x) * 0.06, home - sign(home) * 0.03];
    if (danger) x = s.kind === 'goal' ? -s.x * 0.45 : s.x * 0.85;
    const tale = p.team === 1 && this.tale && this.tale.at !== 'rush' ? this.tale : null;
    if (tale) [x, z] = [0.052, home + 0.05]; // right before the line, his right pad along it, and beside him everybody can see the line
    p.kick += ((tale ? (tale.at === 'pad' || tale.at === 'hush' ? 1 : -1) : 0) - p.kick) * min(1, dt * (tale?.at === 'pad' ? 16 : 5));
    const k = min(1, dt * (danger || tale ? 11 : 5));
    p.vx = ((x - p.x) * k) / max(dt, 1e-3);
    p.vz = 0;
    p.x += (x - p.x) * k;
    p.z += (z - p.z) * k;
    p.h += turnTo(p.h, atan2(puck.x - p.x, abs(puck.z) > GOAL ? -home * 0.4 : puck.z - p.z)) * min(1, dt * 7);
    p.look += (max(-0.9, min(0.9, turnTo(p.h, atan2(puck.x - p.x, puck.z - p.z)))) - p.look) * min(1, dt * 8);
    const down =
      danger ||
      tale ||
      (puck.who === p.i && this.phase === 'stop' && this.clock < 1.4) ||
      (this.phase === 'goal' && this.clock < 2 && this.p[this.by].team !== p.team);
    p.drop += ((down ? 1 : 0) - p.drop) * min(1, dt * (down ? 13 : 4));
    p.glove = max(0, p.glove - dt * 0.8);
    p.speed = 0;
  }
  step(dt, drawn = true) {
    dt = min(dt, 0.05);
    const { puck, p: all } = this;
    if (this.tale) dt *= this.pace(dt);
    this.time += dt;
    this.clock += dt;
    this.has = puck.who >= 0 && puck.who < 12 ? all[puck.who].team : puck.wanted >= 0 ? all[puck.wanted].team : -1;
    for (const p of all) p.cheer = max(0, p.cheer - dt * 1.5);
    if (this.phase === 'play') {
      for (let i = 0; i < 12; i++) if (all[i].role !== 5) this.place(all[i]);
      if (this.tale) this.telling(dt, drawn);
      else if (puck.who < 0) {
        // the two who are nearest go for it, or the one it is meant for
        const w = puck.wanted;
        for (const team of [0, 1]) {
          const i = w >= 0 && all[w].team === team ? w : this.near(team, puck.x + puck.vx * 0.25, puck.z + puck.vz * 0.25);
          if (puck.shot && all[i].team === puck.shot.team) continue;
          all[i].tx = puck.x + puck.vx * 0.22;
          all[i].tz = puck.z + puck.vz * 0.22;
        }
        if (puck.free > 3.2 && puck.wanted >= 0) puck.wanted = -1;
      } else if (all[puck.who].role !== 5) {
        const c = all[puck.who],
          i = this.near(1 - c.team, c.x, c.z),
          q = all[i];
        // one goes at him
        q.tx = c.x + c.vx * 0.3 + c.dir * 0;
        q.tz = c.z + c.vz * 0.3 + c.dir * 0.07;
        if (!this.wish && q.away <= 0 && c.wind <= 0 && hypot(q.x - puck.x, q.z - puck.z) < 0.13 && this.r() < dt * 1.1) {
          c.away = 0.7;
          this.give(i);
          this.on.hit?.(puck.x, puck.z, 'stick');
        } else this.carry(c, dt);
      }
      // the officials: beside the play, and out of its way
      const side = puck.x > 0 ? -1 : 1;
      all[12].tx = side * 0.52;
      all[12].tz = max(-0.95, min(0.95, puck.z * 0.85));
      all[13].tx = -side * 0.56;
      all[13].tz = puck.z > 0 ? 0.36 : -0.36;
    } else if (this.phase === 'stop') {
      for (const p of all) this.line(p);
      if (puck.who >= 0 ? this.clock > 1.7 : true) {
        // the linesman lays it on the dot, and there it waits
        const k = puck.who >= 0 ? 1 : min(1, dt * 4);
        if (puck.who >= 0) puck.who = -1;
        puck.x += (this.dot[0] - puck.x) * k;
        puck.z += (this.dot[1] - puck.z) * k;
        puck.y = max(0, puck.y - dt * 0.6);
      }
      let late = all.some((p) => p.in < 1) ? 9 : 0;
      for (let i = 0; i < 13; i++) if (all[i].role !== 5) late = max(late, hypot(all[i].x - all[i].tx, all[i].z - all[i].tz));
      if (this.clock > 2 && (late < 0.09 || this.clock > 7)) this.long -= dt;
      if (this.long <= 0) this.drop();
    } else if (this.phase === 'goal') {
      const by = all[this.by];
      by.cheer = 1;
      if (this.told) puck.vx = puck.vz = 0;
      if (this.clock > 1.2) by.tz += (by.dir * 0.75 - by.tz) * 0.02;
      for (let i = 0; i < 12; i++) {
        const p = all[i];
        if (p === by || p.role === 5) continue;
        if (p.team === by.team) {
          const a = i * 1.7;
          p.tx = by.x + sin(a) * 0.12;
          p.tz = by.z + cos(a) * 0.12;
          p.cheer = min(1, this.clock * 2);
        } else {
          this.line(p);
          p.tz *= 0.7;
          p.sad = this.told ? 0.45 : 1;
        }
      }
      all[12].tx = 0.24;
      all[12].tz = by.dir * (GOAL - 0.12);
      all[13].tx = -0.4;
      all[13].tz = by.dir * 0.4;
      if (this.clock > (this.told ? 10 : 5.5)) {
        for (const p of all) p.sad = 0;
        this.whistle(DOTS[0], this.told ? 7 : 5);
        this.lay();
      }
    }
    if (this.phase === 'break') this.bench(dt);
    else if (all.some((p) => p.in < 1)) this.back(dt);
    if (this.phase !== 'break')
      for (const p of all) {
        if (p.in < 1) continue;
        if (p.role === 5) this.goalie(p, dt);
        else {
          const chase = this.phase === 'play' && (puck.who === p.i || puck.wanted === p.i),
            now = this.tale && (p.i === HERO || p.i === this.tale.from);
          this.skate(p, dt, this.phase === 'play' ? (now ? TOP * 1.35 : chase ? TOP : TOP * 0.9) : TOP * 0.55);
        }
      }
    if (this.phase === 'play' || (puck.shot && this.phase !== 'break')) {
      if (puck.who < 0 && !(this.tale && this.tale.at !== 'rush')) this.loose(dt);
    }
    if (puck.who >= 0) {
      const c = all[puck.who];
      if (c.role === 5) {
        puck.x = c.x + sin(c.h) * 0.045;
        puck.z = c.z + cos(c.h) * 0.045;
        puck.y = 0.03;
      } else {
        const b = this.blade(c, _b),
          k = min(1, dt * 26);
        puck.x += (b.x - puck.x) * k + c.vx * dt * (1 - k);
        puck.z += (b.z - puck.z) * k + c.vz * dt * (1 - k);
        puck.y = 0;
        keep(puck, 0.02);
      }
    }
  }
  /** The puck is dropped, and one of the two centres has the quicker hands. */
  drop() {
    const win = this.r() < 0.5 ? 0 : 6;
    this.phase = 'play';
    this.clock = 0;
    this.on.drop?.();
    this.lay();
    const back = this.p[win + 3 + (this.r() < 0.5 ? 0 : 1)];
    this.p[win].swing = 0.4;
    this.p[win].aim = this.p[win].h;
    this.p[win].away = 0.6;
    this.p[6 - win].away = 0.5;
    this.send(back.x, back.z, 1.2, win);
    this.puck.wanted = back.i;
  }
  ask(x, z, kind) {
    if (this.phase === 'break') return -1;
    const { puck } = this;
    if (puck.shot?.asked || this.wish || this.tale) return -1;
    for (const p of this.p) p.wind = p.sad = 0;
    const at = { x, z };
    keep(at, 0.08);
    const i = this.near(-1, at.x, at.z),
      p = this.p[i];
    this.phase = 'play';
    this.clock = 0;
    puck.shot = null;
    p.away = 0;
    const t = { x: p.x + p.vx * 0.3, z: p.z + p.vz * 0.3 },
      d = hypot(t.x - puck.x, t.z - puck.z);
    if (puck.who !== i) {
      if (puck.who >= 0) this.p[puck.who].away = 0.8;
      this.send(t.x, t.z, max(1.4, d / 0.45), puck.last);
      p.away = 0;
      puck.wanted = i;
    }
    puck.y = 0;
    this.held = 0;
    this.wish = kind;
    return i;
  }
  // ---- June 5, 2004 --------------------------------------------------------------------------------
  tell() {
    if (this.phase === 'break' || this.phase === 'goal' || this.tale) return false;
    const { puck, p: all } = this;
    for (const p of all) p.wind = p.sad = 0;
    if (this.phase === 'stop') this.lay();
    this.phase = 'play';
    this.clock = 0;
    this.wish = puck.shot = null;
    // whoever of the red ones is nearest to the right side of the net brings it, only not number 23
    const from = this.near(0, PASS[0], PASS[1], HERO);
    this.tale = { at: 'rush', t: 0, seen: 0, pace: 1, from, x: 0, z: 0 };
    if (puck.who !== from) {
      const p = all[from],
        d = hypot(p.x - puck.x, p.z - puck.z);
      if (puck.who >= 0) all[puck.who].away = 0.8;
      this.send(p.x + p.vx * 0.3, p.z + p.vz * 0.3, max(1.5, d / 0.5), puck.last);
      p.away = 0;
      puck.wanted = from;
    }
    puck.y = 0;
    this.on.tale?.('rush');
    return true;
  }
  /** How fast time goes: the nearer to the line, the slower. */
  pace(dt) {
    const { tale } = this,
      want = { rush: 1, pass: 0.75, skate: 0.17, over: 0.17, pad: 0.24, hush: 0.3 }[tale.at];
    tale.t += dt;
    return (tale.pace += (want - tale.pace) * min(1, dt * 10));
  }
  telling(dt, drawn) {
    const { puck, tale, p: all } = this,
      hero = all[HERO],
      from = all[tale.from],
      next = (at) => {
        tale.at = at;
        tale.t = tale.seen = 0;
        this.on.tale?.(at);
      },
      /** The puck goes on in a straight line, to a point, as fast as that. True once it is there. */
      slide = ([x, z], speed) => {
        const dx = x - puck.x,
          dz = z - puck.z,
          d = hypot(dx, dz),
          l = speed * dt;
        if (d <= l) {
          [puck.x, puck.z] = [x, z];
          return true;
        }
        puck.x += (dx / d) * l;
        puck.z += (dz / d) * l;
        return false;
      };
    if (drawn) tale.seen++;
    // the others stay out of the picture
    if (tale.at !== 'hush')
      for (const p of all) if (p !== hero && p !== from && p.role !== 5 && p.tz < -0.45 && abs(p.tx) < 0.36) p.tx = p.x < 0 ? -0.4 : 0.4;
    if (tale.at === 'rush' || tale.at === 'pass') {
      // one of them has him in sight, and is half a step late
      const q = all[this.near(1, hero.x, hero.z)];
      q.tx = hero.x + 0.05;
      q.tz = hero.z + 0.19;
      [from.tx, from.tz] = tale.at === 'rush' && puck.who !== tale.from ? [puck.x + puck.vx * 0.22, puck.z + puck.vz * 0.22] : PASS;
      [hero.tx, hero.tz] = tale.at === 'rush' ? LANE : CREASE;
    }
    if (tale.at === 'rush') {
      const there =
        puck.who === tale.from && hypot(from.x - PASS[0], from.z - PASS[1]) < 0.24 && hypot(hero.x - LANE[0], hero.z - LANE[1]) < 0.16;
      if (!there && tale.t < 4.2) return;
      if (puck.who === tale.from) {
        from.swing = 0.6;
        from.aim = atan2(CREASE[0] - from.x, CREASE[1] - from.z);
      }
      from.away = 9;
      puck.who = puck.wanted = -1;
      this.on.hit?.(puck.x, puck.z, 'stick');
      next('pass');
    } else if (tale.at === 'pass') {
      // to where his skates will be
      if (slide([hero.x + SKATE[0], hero.z + SKATE[1]], 1.75) && hypot(hero.x - CREASE[0], hero.z - CREASE[1]) < 0.09) {
        hero.stop = 0.36;
        hero.side = -1;
        this.on.stop?.(HERO);
        this.on.hit?.(puck.x, puck.z, 'skate');
        tale.z = puck.z;
        next('skate');
      }
    } else if (tale.at === 'skate') {
      // over the pad and over the line
      [hero.tx, hero.tz] = CREASE;
      const there = slide(IN, 1.15),
        q = (tale.z - puck.z) / (tale.z - IN[1]);
      puck.y = 0.036 * sin(PI * min(1, q * 0.94)) + 0.003;
      if (there) next('over');
    } else if (tale.at === 'over') {
      // there it lies, and it waits until everybody has seen it, however few pictures a second there are
      [hero.tx, hero.tz] = CREASE;
      puck.y = max(0.001, puck.y - dt * 0.4);
      if (tale.t > 0.55 && tale.seen > 2) {
        this.on.hit?.(puck.x, puck.z, 'pad');
        next('pad');
      }
    } else if (tale.at === 'pad') {
      const there = slide(OUT, 1.35),
        q = (puck.z - IN[1]) / (OUT[1] - IN[1]);
      puck.y = 0.034 * sin(PI * min(1, max(0, q) * 1.5)) * (q < 0.67 ? 1 : 0);
      if (there) {
        puck.vx = 0.62;
        puck.vz = 0.5;
        next('hush');
      }
    } else {
      // it slides away, and nobody goes after it
      const drag = exp(-dt * 1.1);
      puck.vx *= drag;
      puck.vz *= drag;
      puck.x += puck.vx * dt;
      puck.z += puck.vz * dt;
      puck.y = 0;
      keep(puck, 0.02);
      for (let i = 0; i < 12; i++) if (all[i].role !== 5) [all[i].tx, all[i].tz] = [all[i].x + all[i].vx * 0.2, all[i].z + all[i].vz * 0.2];
      if (tale.t > 1.7) {
        this.tale = null;
        this.told = true;
        this.score[0]++;
        this.phase = 'goal';
        this.clock = 0;
        this.by = HERO;
        [hero.tx, hero.tz] = [hero.x, hero.z];
        this.on.result?.('goal', 0, HERO, true);
      }
    }
  }
  /** The players go over the boards to their bench, the officials to the other side. */
  spot(p) {
    p.sx = p.team > 1 ? 1 : -1;
    p.tz = p.team > 1 ? (p.role - 6.5) * 0.24 : (p.team ? 1 : -1) * (0.09 + p.role * 0.108);
    p.tx = p.sx * (RINK.x - 0.06);
  }
  bench(dt) {
    let out = 0;
    for (const p of this.p) {
      this.spot(p);
      if (p.in >= 1) {
        p.k = 0.5;
        this.skate(p, dt, TOP * 0.8);
        if (hypot(p.x - p.tx, p.z - p.tz) < 0.05 || this.clock > 9) p.in = 0.999;
      } else if (p.in > 0) this.hop(p, max(0, p.in - dt * 1.9), dt);
      else {
        out++;
        this.hop(p, 0, dt);
      }
    }
    this.empty = out === this.p.length;
  }
  back(dt) {
    for (const p of this.p) if (p.in < 1 && this.clock > p.i * 0.09) this.hop(p, min(1, p.in + dt * 1.9), dt);
  }
  hop(p, q, dt) {
    p.in = q;
    p.x = p.sx * (RINK.x + 0.085 - 0.145 * q);
    p.z += (p.tz - p.z) * min(1, dt * 4) * (q < 1 ? 1 : 0);
    p.vx = p.vz = p.speed = p.k = p.turn = 0;
    p.h += turnTo(p.h, p.sx > 0 ? -PI / 2 : PI / 2) * min(1, dt * 8);
    p.drop = max(0, p.drop - dt * 3);
    p.look += (max(-1.15, min(1.15, turnTo(p.h, atan2(this.eye.x - p.x, this.eye.z - p.z)))) - p.look) * min(1, dt * 4);
  }
  pause() {
    this.phase = 'break';
    this.empty = false;
    this.clock = 0;
    this.wish = this.tale = null;
    Object.assign(this.puck, { who: -1, shot: null, vx: 0, vz: 0, wanted: -1 });
  }
  resume() {
    this.whistle(DOTS[0], 6);
    this.lay();
  }
  /** Nobody has looked in for a while: they have found their way back meanwhile, and stand round the dot. */
  again() {
    this.resume();
    for (const p of this.p) {
      p.in = 1;
      p.h = p.team === 0 ? PI : 0;
      p.speed = p.k = p.turn = p.drop = p.cheer = p.sad = 0;
    }
    this.first();
  }
}
const _b = { x: 0, z: 0 };
// that night, seen from the doors: number 23 comes from the left, the puck from the right
const PASS = [0.33, -0.82],
  LANE = [-0.27, -0.8],
  CREASE = [-0.128, -GOAL + 0.17],
  SKATE = [0.026, -0.03], // from the middle of him to the skate it goes off
  IN = [-0.05, -GOAL - 0.036],
  OUT = [0.02, -GOAL + 0.17];
