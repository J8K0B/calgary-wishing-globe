import { Matrix4, Quaternion, Vector3 } from 'three';
import { compose } from '../../../core/kit.js';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../../core/random.js';
import { groundOf, place3, turn3 } from '../../stampede/lib/parts.js';
import { Cast } from '../lib/cast.js';
import { BARS, GOLD, SEATS, bob } from './bob.js';
import { FIRE, deckAt, fence as posts } from './build.js';
import { CREW, CROWD } from './cast.js';
import { climb, dust, fence, fireside, heave, hold, home, proud, seat, shove, vault } from './poses.js';
import { HOME, LINE, OUT, READY, STOP, course, rim, way } from './shape.js';

// Four from Jamaica. In the last days of February 1988 their sled went too high in a bend, tipped over, and slid down the run on its side with all four in it. It
// stopped, they climbed out, and then they walked beside it to the finish. Nobody who saw it has forgotten that walk, so here it takes its time.
//
//   run.go()               somebody has pushed. Resolves at the end of the cheering     run.busy
//   run.on(what)           called on the way: 'off', 'high', 'down', 'walk', 'line', 'home'     run.gone     they are down there and have to come back up
//   run.joy = seconds      the people at the fence are happy
const { sin, cos, PI, min, max, hypot, atan2 } = Math;
const HEAD = 0.36; // where one looks at a person

/** One of the four. A scene moves him: a place in the frame of the piece, or a seat in the sled. */
class Man {
  constructor(run, i) {
    Object.assign(this, {
      run,
      i,
      x: 0,
      y: 0,
      z: 0,
      h: 0,
      sit: 0,
      move: fireside,
      t: 0,
      steps: 0,
      scale: 1,
      o: { seed: (i * 0.618 + 0.2) % 1, side: 0, look: 0 },
    });
  }
  stand(x, y, z, h) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.h = h;
  }
  act(move, t, o) {
    this.move = move;
    this.t = t;
    if (o) Object.assign(this.o, o);
  }
}

export class Run {
  constructor(ctx, h) {
    const ground = groundOf(ctx, h);
    Object.assign(this, {
      ctx,
      h,
      ground,
      track: course(ground),
      joy: 0,
      gasp: 0,
      held: 0,
      first: 0,
      warm: 0,
      idle: 0,
      busy: false,
      gone: false,
    });
    this.men = CREW.map((_, i) => new Man(this, i));
    this.sled = { s: READY, w: 0, yaw: 0, own: 0, flat: 0 };
    const [at, turn] = deckAt(this.track);
    this.deck = compose(at, turn, 1, new Matrix4());
    this.cast = new Cast(ctx, {
      name: 'sled:folk',
      centre: h.world([0.05, 0.1, 0.1]).toArray(),
      radius: 1.35,
      near: 3.2,
      nose: 1.4,
      far: 26,
      people: [...CREW, ...CROWD].map(({ side: _, u: __, off: ___, scale: ____, ...look }) => look),
      things: [(k, b) => bob(k, b, ctx.ink.region('sled:name', 192, 34, this.letters))],
    });
    this.crowd = CROWD.map(({ side, u, off, scale = 1 }, i) => {
      // along the fence, and a little behind it
      const l = posts(side, OUT + 0.12, OUT + 1.2, 20),
        f = u * 20,
        [ax, az] = l[Math.floor(f)],
        [bx, bz] = l[min(20, Math.floor(f) + 1)],
        q = way(lerp(OUT + 0.12, OUT + 1.2, u), {}),
        x = lerp(ax, bx, f % 1) - cos(q.h) * side * off,
        z = lerp(az, bz, f % 1) + sin(q.h) * side * off;
      return {
        i: i + 4,
        x,
        z,
        y: ground(x, z) + 0.012,
        h: q.h + (side * PI) / 2,
        scale,
        late: ((i * 0.618) % 1) * 1.6,
        o: { seed: (i * 0.618) % 1, turn: 0, up: 0, joy: 0, gasp: 0 },
      };
    });
    this.w = new Vector3();
    this.m = new Matrix4();
    this.sm = new Matrix4();
    this.put = { x: 0, y: 0, z: 0, h: 0, lean: 0, move: fence, t: 0, scale: 1, o: null };
    this.rest();
  }
  letters(c, { w, h }) {
    c.fillStyle = '#1f8a4d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = `#${GOLD.toString(16).padStart(6, '0')}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${h * 0.8}px "Zilla Slab", Georgia, serif`;
    c.fillText('JAMAICA', w / 2, h * 0.54, w * 0.94);
  }
  // ---- places --------------------------------------------------------------------------------------
  /** From the deck's frame into that of the piece. */
  from(x, z, out = V) {
    return out.set(x, 0.004, z).applyMatrix4(this.deck);
  }
  /** Beside the sled as it stands or runs: x to its left, z along it. */
  beside(x, z, out = V) {
    const { s } = this.sled,
      q = this.track.on(clamp(s, 0, 9), 0, Q),
      c = cos(q.h),
      d = sin(q.h);
    out.set(q.x + x * c + z * d, 0, q.z - x * d + z * c);
    // on the ice the floor falls with the run
    out.y = this.track.floor(max(0, s + z)) + 0.002;
    return out;
  }
  at(p, up = 0) {
    return this.h.world([p.x, p.y + up, p.z]).toArray();
  }
  /** Where the sled is, in the world. */
  where(up = 0.12) {
    const e = this.sm.elements;
    return this.at(V.set(e[12], e[13], e[14]), up);
  }
  /** Between the four, as high as their faces: what the lens looks at. */
  heart(out) {
    out.set(0, 0, 0);
    for (const m of this.men) out.add(m.sit ? V.set(0, 0.2, SEATS[m.i]).applyMatrix4(this.sm) : V.set(m.x, m.y + 0.33, m.z));
    return this.h.world([out.x / 4, out.y / 4, out.z / 4], out);
  }
  /** Is somebody looking at this place? */
  watched(p) {
    const { rig } = this.ctx;
    return !!rig.project?.(p)?.visible && rig.sees?.(p, 0.3) !== false;
  }
  /** Everything back to how it was before anybody pushed. */
  rest() {
    Object.assign(this.sled, { s: READY, w: 0, yaw: 0, own: 0, flat: 0 });
    this.men.forEach((m, i) => {
      const a = [-2.5, 2.35, 0.95, -0.75][i], // round the fire, leaving the side open from which one comes
        r = 0.128 + 0.012 * (i % 2),
        p = this.from(FIRE.x + sin(a) * r * 1.06, FIRE.z + cos(a) * r);
      m.stand(p.x, p.y, p.z, way(READY, Q).h + PI + a + PI);
      m.sit = 0;
      m.scale = 1;
      m.act(fireside, 0, { side: 0, look: 0 });
    });
    this.gone = false;
  }

  // ---- the run -------------------------------------------------------------------------------------
  play(gen) {
    this.done?.(false);
    this.gen = gen;
    return new Promise((done) => (this.done = done));
  }
  *over(seconds, fn) {
    for (let a = 0; a < seconds;) {
      a = min(seconds, a + this.dt);
      fn(a / seconds, this.dt);
      yield;
    }
  }
  go() {
    if (this.busy) return Promise.resolve(false);
    this.busy = true;
    return this.play(this.scene());
  }
  *scene() {
    const { ctx, men, sled } = this,
      { audio, vapour } = ctx;
    // That is us. They come over from the fire
    const from = men.map(({ x, z, h }) => ({ x, z, h })),
      side = [1, -1, 0, 0]; // the pilot at its left, the second at its right, two behind
    // the shortest way to the left handle goes round the tail
    const via = [[-0.02, 0.36], null, [0.14, 0.33], [0.2, 0.3]].map((p) => p && this.from(...p, new Vector3()));
    yield* this.over(0.5, (u) =>
      men.forEach((m) => m.act(fireside, this.t, { look: lerp(0, m.i % 2 ? 0.7 : -0.7, smoothstep(0, 0.6, u)) })),
    );
    yield* this.over(1.35, (u) => {
      men.forEach((m, i) => {
        const [bx, bz] = BARS[i],
          to = this.beside(bx, bz - (side[i] ? 0.05 : 0.045), P),
          q = smoothstep(0, 1, clamp(u * 1.15 - i * 0.05)),
          a = from[i],
          c = via[i] ?? V.set((a.x + to.x) / 2, 0, (a.z + to.z) / 2),
          x = (1 - q) ** 2 * a.x + 2 * q * (1 - q) * c.x + q * q * to.x,
          z = (1 - q) ** 2 * a.z + 2 * q * (1 - q) * c.z + q * q * to.z,
          d = hypot(x - m.x, z - m.z),
          aim = way(READY, Q).h;
        if (d > 1e-4 && q < 0.86) m.h += angleDelta(m.h, atan2(x - m.x, z - m.z)) * (1 - Math.exp(-this.dt * 16));
        else m.h += angleDelta(m.h, aim) * (1 - Math.exp(-this.dt * 14));
        // over the low edge of the run
        m.stand(x, to.y + 0.05 * sin(clamp((q - 0.25) / 0.5) * PI), z, m.h);
        m.steps += d / 0.21;
        if (q < 0.9) m.act('run', m.steps);
        else m.act(hold, 0, { side: side[i], rock: 0 });
      });
    });
    // back, and forward, and back: so they do it in every winter sport they have never tried
    audio.play('clap', { at: this.where(), gain: 0.3 });
    const walk = (move, o) =>
      men.forEach((m, i) => {
        if (m.sit) return;
        const [bx, bz] = BARS[i],
          p = this.beside(bx, bz - (side[i] ? 0.05 : 0.045), P);
        m.stand(p.x, p.y, p.z, way(clamp(sled.s, 0, 9), Q).h);
        m.act(move, o?.t ?? 0, { side: side[i], ...o });
      });
    yield* this.over(1.25, (u) => {
      const r = sin(u * PI * 4) * smoothstep(0, 0.2, u);
      sled.s = READY + 0.035 * r;
      walk(hold, { rock: r });
    });
    // and off
    this.on?.('off');
    audio.play('sled', { at: this.where(), gain: 0.5, caption: 'Runners on ice' });
    let steps = 0;
    yield* this.over(1.75, (u, dt) => {
      const before = sled.s;
      sled.s = READY + 0.92 * u ** 1.9;
      steps += max(dt * 1.6, (sled.s - before) / 0.2);
      walk(shove, { t: steps });
      // one after the other over the side
      men.forEach((m, i) => {
        const a = 0.5 + i * 0.115;
        if (u > a) this.climbIn(m, clamp((u - a) / 0.2));
      });
    });
    men.forEach((m) => this.climbIn(m, 1));
    // down, and into the bend
    const speed = (s0, s1, seconds, w0, w1, extra) =>
      this.over(seconds, (u) => {
        sled.s = lerp(s0, s1, u);
        sled.w = lerp(w0, w1, smoothstep(0, 1, u));
        this.ride(min(1, 0.4 + u), 0.6);
        extra?.(u);
      });
    const s1 = sled.s;
    yield* speed(s1, OUT - 1.36, 0.42, 0, 0.1);
    yield* speed(OUT - 1.36, OUT - 1.0, 0.36, 0.1, 0.33);
    this.on?.('high');
    this.held = 9;
    ctx.say('Too high!', { who: 'crowd', seconds: 1.6, fresh: 1.2 });
    // too high. For a moment they weigh nothing at all
    const high = rim(OUT - 0.8) - 0.07;
    yield* this.over(0.85, (u) => {
      sled.s = lerp(OUT - 1.0, OUT - 0.7, 1 - (1 - u) ** 1.4);
      sled.w = lerp(0.33, high, 1 - (1 - u) ** 2);
      sled.own = 0.32 * smoothstep(0.35, 1, u);
      sled.yaw = 0.16 * smoothstep(0.3, 1, u);
      this.ride(1, 0.4);
    });
    // down it comes, on its side
    yield* this.over(0.42, (u) => {
      sled.s = lerp(OUT - 0.7, OUT - 0.5, u);
      sled.w = high;
      sled.own = 0.32 + 0.5 * sin(u * PI);
      sled.flat = u ** 1.7;
      sled.yaw = lerp(0.16, -0.1, u);
      this.ride(1, 1);
    });
    const hit = this.where(0.03);
    audio.play('sled.tip', { at: hit, gain: 0.7, caption: 'The sled tips over' });
    vapour.puff({ at: hit, count: 12, size: 0.05, spread: 0.26, color: 'snow', seconds: 1.2, opacity: 0.6 });
    this.on?.('down');
    // and out of the bend, slower and slower
    let puffs = 0;
    yield* this.over(2.3, (u, dt) => {
      sled.s = lerp(OUT - 0.5, STOP, 1 - (1 - u) ** 2.2);
      sled.own = 0.12 * sin(u * 14) * (1 - u);
      sled.yaw = lerp(-0.1, 0.22, smoothstep(0, 0.9, u)) + 0.08 * sin(u * 9) * (1 - u);
      this.ride(1, 1 - u);
      if ((puffs += dt) > 0.2 && u < 0.7) {
        puffs = 0;
        vapour.puff({ at: this.where(0.02), count: 3, size: 0.03, spread: 0.1, color: 'snow', seconds: 0.8, opacity: 0.45 });
      }
    });
    // Nobody at the fence breathes
    yield* this.over(1.5, (u) => {
      sled.yaw = 0.22;
      this.ride(1 - 0.35 * smoothstep(0.55, 0.9, u), 0, smoothstep(0.6, 1, u));
    });
    // a head comes up, and another one
    this.held = 0;
    const seats = men.map((m) => this.seatAt(m, new Vector3())),
      stands = [[0.165, 0.2], [0.17, 0.045], [0.175, -0.11], [0.16, -0.27]]; // prettier-ignore
    yield* this.over(2.7, (u) => {
      men.forEach((m, i) => {
        const q = clamp((u * 2.7 - [0, 0.45, 0.3, 0.8][i]) / 1.55),
          a = seats[i],
          p = this.beside(stands[i][0] - 0.05, stands[i][1], P);
        if (q <= 0) return;
        m.sit = 0;
        const e = smoothstep(0, 0.55, q);
        m.stand(lerp(a.x, p.x, e), lerp(a.y, p.y, smoothstep(0, 0.3, q)), lerp(a.z, p.z, e), way(sled.s, Q).h + PI / 2 - 0.4 + i * 0.25);
        m.act(climb, q, { t: this.t });
      });
    });
    // one pair of hands begins to clap
    audio.play('clap', { at: this.at(V.set(this.crowd[1].x, 0.2, this.crowd[1].z)), gain: 0.4 });
    this.first = 3;
    yield* this.over(1.3, (u) => {
      men.forEach((m) => m.act(dust, this.t, { look: 0.6 * sin(u * 5 + m.i * 2.1) }));
    });
    // they set it on its feet again
    const s2 = sled.s;
    yield* this.over(0.5, (u) => {
      men.forEach((m, i) => {
        const p = this.beside(lerp(stands[i][0] - 0.05, 0.13, u), stands[i][1], P);
        m.stand(p.x, p.y, p.z, m.h + angleDelta(m.h, way(s2, Q).h - PI / 2) * smoothstep(0, 1, u) * 0.4);
        m.act('walk', u * 1.2);
      });
    });
    yield* this.over(1.15, (u) => {
      const q = smoothstep(0.15, 0.9, u);
      sled.w = sled.own = 0;
      sled.flat = 1 - q + 0.08 * sin(clamp((u - 0.86) / 0.14) * PI);
      sled.yaw = lerp(0.22, 0, q);
      men.forEach((m) => {
        m.h += angleDelta(m.h, way(s2, Q).h - PI / 2) * 0.2;
        m.act(heave, u, { side: 0 });
      });
    });
    sled.own = sled.yaw = sled.flat = 0;
    audio.play('step.snow', { at: this.where(), gain: 0.4 });
    // each to his handle
    const now = men.map(({ x, z, h }) => ({ x, z, h })),
      round = [null, [-0.02, 0.36], [0.1, -0.3], [0.02, -0.4]]; // the second goes round the nose
    yield* this.over(1.5, (u, dt) => {
      men.forEach((m, i) => {
        const p = this.beside(...this.post(i), P),
          q = smoothstep(0, 1, clamp(u * 1.2 - i * 0.04)),
          a = now[i],
          c = round[i] ? this.beside(...round[i], V) : V.set((a.x + p.x) / 2, 0, (a.z + p.z) / 2),
          x = (1 - q) ** 2 * a.x + 2 * q * (1 - q) * c.x + q * q * p.x,
          z = (1 - q) ** 2 * a.z + 2 * q * (1 - q) * c.z + q * q * p.z,
          d = hypot(x - m.x, z - m.z),
          aim = d > 1e-4 && q < 0.85 ? atan2(x - m.x, z - m.z) : way(sled.s, Q).h;
        m.h += angleDelta(m.h, aim) * (1 - Math.exp(-dt * 9));
        m.stand(x, p.y, z, m.h);
        m.steps += d / 0.17;
        m.act(home, m.steps, {
          side: side[i],
          k: smoothstep(0, 0.1, q) * smoothstep(1, 0.9, q),
          wave: 0,
          look: 0,
          tall: side[i] ? 0.8 : 0.3,
        });
      });
    });
    // THE WALK
    this.on?.('walk');
    ctx.say('So they walk it home.', { who: 'narrator', seconds: 4.5, fresh: 3 });
    const s3 = sled.s,
      long = HOME - s3,
      seconds = long / 0.092;
    let over = false,
      claps = 0;
    this.joy = max(this.joy, 0.2);
    yield* this.over(seconds, (u, dt) => {
      const a = u * seconds,
        ease = smoothstep(0, 1.2, a) * smoothstep(seconds, seconds - 0.8, a),
        v = 0.092 * (0.25 + 0.75 * ease);
      sled.s = min(HOME, sled.s + v * dt * 1.05);
      const step = (v * dt * 1.05) / 0.17;
      this.warm = clamp(a / (seconds * 0.55)); // first a few of them clap, then all of them do
      this.joy = max(this.joy, 0.3);
      men.forEach((m, i) => {
        const p = this.beside(...this.post(i), P),
          // they look at each other, at the people, and it dawns on them
          wave = side[i] ? smoothstep(0.32 + i * 0.12, 0.42 + i * 0.12, u) * smoothstep(0.9, 0.8, u) : 0;
        m.steps += step;
        m.stand(p.x, p.y, p.z, way(sled.s, Q).h);
        m.act(home, m.steps, {
          side: side[i],
          k: 0.35 + 0.65 * ease,
          wave,
          look: 0.75 * sin(a * 0.8 + i * 1.7) * smoothstep(0.08, 0.25, u),
          tall: (side[i] ? 0.86 : 0.3) + 0.12 * smoothstep(0.2, 0.6, u),
        });
      });
      if ((claps -= dt) < 0) {
        claps = 1.5;
        audio.play('applause', { at: this.where(), gain: 0.18 + 0.5 * this.warm });
      }
      if (!over && sled.s > LINE - 0.02) {
        over = true;
        this.joy = 12;
        audio.play('crowd.cheer', { at: this.where(), gain: 0.85, caption: 'Everybody at the finish cheers' });
        this.on?.('line');
      }
    });
    // all of them are over the line. Behind their sled, under the gate, each puts his arm round the next
    this.on?.('home');
    const end = men.map(({ x, z, h }) => ({ x, z, h }));
    yield* this.over(1.1, (u, dt) => {
      men.forEach((m, i) => {
        const p = this.beside([0.129, -0.129, 0.043, -0.043][i], -0.35, P),
          q = smoothstep(0, 1, u),
          a = end[i],
          c = this.beside([0.15, -0.15, 0.045, -0.045][i], [-0.15, -0.15, -0.35, -0.35][i], V),
          x = (1 - q) ** 2 * a.x + 2 * q * (1 - q) * c.x + q * q * p.x,
          z = (1 - q) ** 2 * a.z + 2 * q * (1 - q) * c.z + q * q * p.z,
          d = hypot(x - m.x, z - m.z);
        m.h += angleDelta(m.h, way(HOME, Q).h) * (1 - Math.exp(-dt * 9));
        m.stand(x, p.y, z, m.h);
        m.steps -= d / 0.18; // backwards
        m.act('walk', m.steps, { k: smoothstep(0, 0.2, d / dt / 0.1) });
      });
    });
    this.joy = max(this.joy, 7);
    yield* this.over(6.5, (u) => {
      // as one stands there: 0 is at the left end, 1 at the right one
      men.forEach((m, i) =>
        m.act(proud, u * 6.5, {
          l: i ? 1 : 0,
          r: i === 1 ? 0 : 1,
          k: smoothstep(0, 0.08, u) * (1 - 0.6 * smoothstep(0.75, 0.95, u)),
          look: 0.2 * sin(u * 9 + i),
        }),
      );
    });
    this.busy = false;
    this.warm = 0;
    this.gone = true; // from here on they stand and talk, until nobody looks
    this.idle = 0;
  }
  /** Wind and snow blow over the finish, and when one sees again, nobody is there. And up at the start a sled comes out of the hut. */
  *back() {
    const { ctx, men, sled } = this,
      side = [1, -1, 0, 0],
      at = this.where(0.15);
    ctx.audio.play('gust', { at, gain: 0.3 });
    for (const x of [-0.12, 0, 0.12])
      ctx.vapour.puff({
        at: [at[0] + x, at[1], at[2] + 0.1],
        count: 14,
        size: 0.09,
        spread: 0.4,
        color: 'snow',
        seconds: 1.9,
        opacity: 0.85,
      });
    yield* this.over(0.45, () => {});
    this.rest();
    const fire = men.map(({ x, z, h }) => ({ x, z, h }));
    yield* this.over(3.2, (u) => {
      const before = sled.s;
      sled.s = lerp(-0.32, READY, smoothstep(0, 1, u));
      men.forEach((m, i) => {
        const p = this.beside(...POSTS[i], P);
        m.steps += (sled.s - before) / 0.17;
        m.stand(p.x, p.y, p.z, way(sled.s, Q).h);
        m.act(home, m.steps, { side: side[i], k: smoothstep(1, 0.85, u), wave: 0, look: 0, tall: 0.7 });
      });
    });
    const now = men.map(({ x, z }) => ({ x, z }));
    yield* this.over(1.7, (u, dt) => {
      men.forEach((m, i) => {
        const q = smoothstep(0, 1, clamp(u * 1.3 - [0.3, 0, 0.15, 0.2][i])),
          a = now[i],
          b = fire[i],
          c = i === 0 ? this.from(0, 0.38, V) : V.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2),
          x = (1 - q) ** 2 * a.x + 2 * q * (1 - q) * c.x + q * q * b.x,
          z = (1 - q) ** 2 * a.z + 2 * q * (1 - q) * c.z + q * q * b.z,
          d = hypot(x - m.x, z - m.z);
        m.h += angleDelta(m.h, d > 1e-4 && q < 0.85 ? atan2(x - m.x, z - m.z) : b.h) * (1 - Math.exp(-dt * 9));
        m.stand(x, m.y, z, m.h);
        m.steps += d / 0.18;
        if (q < 0.95) m.act('walk', m.steps);
        else m.act(fireside, this.t, { look: 0 });
      });
    });
    this.busy = false;
    this.rest();
  }
  /** Where he walks beside the sled. */
  post(i) {
    return POSTS[i];
  }
  climbIn(m, u) {
    if (u >= 1) {
      m.sit = 1;
      m.act(seat, 0, { duck: 0.3, shake: 0 });
      return;
    }
    const [bx, bz] = BARS[m.i],
      a = this.beside(bx, bz, new Vector3()),
      b = this.seatAt(m, P),
      q = smoothstep(0, 1, u);
    m.stand(lerp(a.x, b.x, q), lerp(a.y, b.y, q) + 0.07 * sin(u * PI), lerp(a.z, b.z, q), m.h);
    m.act(vault, u);
  }
  seatAt(m, out) {
    return out.set(0, 0.012, SEATS[m.i]).applyMatrix4(this.sm);
  }
  /** All of those who are in it: heads down, and shaken. */
  ride(duck, shake, look = 0) {
    for (const m of this.men) if (m.sit) m.act(seat, this.t, { duck, shake, look: look * [0.5, -0.4, 0.3, -0.5][m.i] });
  }

  // ---- every frame ---------------------------------------------------------------------------------
  update(dt, t) {
    this.dt = dt;
    this.t = t;
    const { ctx, cast, men, h } = this,
      far = ctx.camera.position.distanceTo(cast.centre);
    if (this.gen?.next().done) {
      const { done } = this;
      this.gen = this.done = null;
      done?.(true);
    }
    this.pose();
    if (!this.gen && !this.gone) {
      men.forEach((m) => m.act(fireside, t, { look: 0.45 * sin(t * 0.4 + m.i * 1.9) * smoothstep(0.2, 0.6, sin(t * 0.13 + m.i * 0.7)) }));
    } else if (this.gone && !this.gen) {
      men.forEach((m) => m.act('stand', t + m.i * 9, { look: 0 }));
      this.idle += dt;
      if (this.idle > 40 || (this.idle > 5 && (far > 6 || !this.watched(this.where(0.2))))) {
        this.busy = true;
        this.gone = false;
        void this.play(this.back());
      }
    }
    this.joy = max(0, this.joy - dt);
    this.held = max(0, this.held - dt);
    this.first = max(0, this.first - dt);
    this.gasp = damp(this.gasp, this.held > 0 ? 1 : 0, this.held > 0 ? 9 : 3.5, dt);
    if (far > 18 && cast.on != null && !cast.on) return void cast.update();
    // the four
    for (const m of men) {
      if (m.sit) M.copy(this.sm).multiply(T.makeTranslation(0, 0.012, SEATS[m.i]));
      else compose(place3(m.x, m.y, m.z), turn3(0, m.h, 0), m.scale, M);
      this.m.multiplyMatrices(h.matrix, M);
      cast.set(m.i, this.m, m.move, m.t, m.o);
    }
    this.m.multiplyMatrices(h.matrix, this.sm);
    cast.thing(0, this.m);
    this.people(dt, t);
    cast.update();
  }
  /** The sled on its ice: it lies as the ice lies. And flat 0..1: on its side, with its floor to the wall and everybody looking at the infield. */
  pose() {
    const { sled, track } = this,
      { flat } = sled,
      a = track.on(sled.s, sled.w, Q),
      up = track.on(sled.s + 0.05, sled.w, Q2).y - track.on(max(0, sled.s - 0.05), sled.w, Q3).y;
    V.set(a.x, a.y + 0.0015, a.z);
    if (flat) {
      way(sled.s, Q2);
      const y = track.floor(sled.s) + 0.0675;
      V.lerp(E.set(Q2.x - cos(Q2.h) * 0.118, y, Q2.z + sin(Q2.h) * 0.118), flat);
    }
    q1.setFromAxisAngle(E.set(0, 1, 0), a.h + sled.yaw);
    q2.setFromAxisAngle(E.set(1, 0, 0), -atan2(up, 0.1) * (1 - 0.6 * a.bank));
    q3.setFromAxisAngle(E.set(0, 0, 1), -(lerp(a.tilt, 1.64, flat) + sled.own));
    q1.multiply(q2).multiply(q3);
    this.sm.compose(V, q1, S.setScalar(1));
  }
  /** Those at the fence see what there is to see. */
  people(dt, t) {
    const { cast, crowd, h, put, w } = this,
      e = this.sm.elements,
      on = this.busy;
    for (const c of crowd) {
      const { o } = c,
        dx = on ? e[12] - c.x : 0.3 * sin(t * 0.17 + c.i) - c.x * 0.2,
        dz = on ? e[14] - c.z : 0.3 * cos(t * 0.13 + c.i * 2) - c.z * 0.2;
      o.turn = damp(o.turn, on ? clamp(angleDelta(c.h, atan2(dx, dz)), -1.25, 1.25) : 0.55 * sin(t * 0.21 + o.seed * 40), 5, dt);
      o.up = damp(o.up, on ? atan2(e[13] + 0.08 - (c.y + HEAD * c.scale), hypot(dx, dz) + 0.1) : 0, 5, dt);
      const early = this.warm ? clamp((this.warm * 2.2 - c.late) * 2) : 1,
        clapping = this.joy > 0 ? early : this.first > 0 && c.i === 5 ? 0.6 : 0;
      o.joy = damp(o.joy, clapping, 5, dt);
      o.gasp = this.gasp * (o.seed > 0.25 ? 1 : 0.6);
      h.world([c.x, c.y, c.z], w);
      Object.assign(put, { x: w.x, y: w.y, z: w.z, h: h.at.h + c.h, t, scale: c.scale, o });
      cast.put(c.i, put);
    }
  }
  dispose() {
    this.done?.(false);
    this.cast.dispose();
  }
}
const POSTS = [[0.128, 0.0], [-0.128, 0.0], [0.048, -0.345], [-0.048, -0.345]], // prettier-ignore
  Q = {},
  Q2 = {},
  Q3 = {},
  V = new Vector3(),
  P = new Vector3(),
  E = new Vector3(),
  S = new Vector3(),
  M = new Matrix4(),
  T = new Matrix4(),
  q1 = new Quaternion(),
  q2 = new Quaternion(),
  q3 = new Quaternion();
