import { TAU, clamp, smoothstep } from '../../core/random.js';

// Eight seconds, as plain numbers in the frame of the infield. Nothing here is drawn, so all of it can be tried out without a browser (rodeo-ride.test.js).
//
//   start({ auto })      somebody has opened the chute. auto: the rider holds on by himself (the guided walk, ?egg=eight-seconds)
//   step(dt, holding)    holding: whether the visitor holds on just now        on(what)   is told: 'nod' 'gate' 'half' 'slip' 'land' 'made' 'off' 'home' 'leap' 'ready'
//
//   .phase      'wait' | 'set' (he settles and nods) | 'ride' | 'fell' | 'made'         .t   seconds in it         .clock   0..8, what the dial shows
//   .bronc      { x, z, h, v, way: 'in' | 'buck' | 'run' | 'halt' | 'back', k: how hard it bucks, u: which buck, twist, moved }
//   .rider      { is: 'up' | 'air' | 'down' | 'run' | 'by' | 'leap' | 'off' | 'bow', t }, and where: from, to
const { sin, cos, PI, max, min, floor, hypot } = Math;
export const SECONDS = 8,
  SET = 1.5, //      from the touch to the gate
  READ = 2.1, //     so long nobody falls who has not taken hold yet: there is a line to be read
  SLIP = 0.42; //    a hand that lets go may close again
export const HOME = -1.02; // where the horse stands in the chute, looking out over the gate
const RING = { x: 0.29, z: 0, r: 0.33 }, //     it goes round here. Its nose reaches 0.52 from the middle: clear of the barrel, the hay, the roper and the fence
  JOIN = -HOME, //                              and gets there after so long a way, straight from the chute
  ROUND = TAU * RING.r,
  LEFT = RING.x - RING.r;
/** Soft places to fall, out of the way of hooves. */
export const SPOTS = [[-0.07, 0.55], [0.45, 0.57], [-0.23, -0.44], [0.7, -0.22]]; // prettier-ignore
/** Beside the chute, where one climbs up: on whichever side he comes from, so that nobody crosses the way of a horse. */
export const FOOT = { left: [-0.2, -0.66], right: [0.15, -0.6] };
const OFF = [LEFT + 0.19, 0.13]; // one gets off a horse on its left side

/** Where somebody on foot is, k of the way from r.from to r.to: in a gentle bow round the horse. Returns which way he faces. */
export function along(r, k, out) {
  const [ax, az] = r.from,
    [bx, bz] = r.to,
    s = bx < 0 ? -1 : 1,
    mx = s * max(0.22, s * ((ax + bx) / 2)),
    mz = (az + bz) / 2,
    j = 1 - k;
  out[0] = j * j * ax + 2 * j * k * mx + k * k * bx;
  out[1] = j * j * az + 2 * j * k * mz + k * k * bz;
  return Math.atan2(j * (mx - ax) + k * (bx - mx), j * (mz - az) + k * (bz - mz));
}

/** The way of the bronc: q units from where it stands in the chute. */
export function way(q, out) {
  if (q <= JOIN) {
    const f = clamp(q / JOIN),
      g = 1e-3;
    out.x = LEFT * smoothstep(0.42, 1, f);
    out.z = HOME + q;
    out.h = Math.atan2(LEFT * (smoothstep(0.42, 1, f + g) - smoothstep(0.42, 1, f - g)), 2 * g * JOIN);
    return out;
  }
  const a = (q - JOIN) / RING.r;
  out.x = RING.x - RING.r * cos(a);
  out.z = RING.z + RING.r * sin(a);
  out.h = a;
  return out;
}

export class Ride {
  constructor(on = () => {}) {
    this.on = on;
    this.phase = 'wait';
    this.t = 0;
    this.clock = 0;
    this.auto = false;
    this.loose = 0;
    this.held = false;
    this.holding = false;
    this.gate = 0; // 0 shut, 1 open: what it wants to be
    this.bronc = { q: 0, x: 0, z: HOME, h: 0, v: 0, way: 'in', k: 0, u: 0, twist: 1, moved: 0, spin: 0, t: 0 };
    this.rider = { is: 'up', t: 0, from: [0, 0], to: [0, 0], long: 1 };
  }
  get ready() {
    return this.phase === 'wait' && this.rider.is === 'up' && this.bronc.way === 'in';
  }
  start({ auto = false } = {}) {
    if (!this.ready) return false;
    this.auto = auto;
    this.#go('set');
    this.on('nod');
    return true;
  }
  #go(phase) {
    this.phase = phase;
    this.t = 0;
  }
  #rider(is, from, to, long = 1) {
    const r = this.rider;
    r.is = is;
    r.t = 0;
    r.long = long;
    if (from) r.from = [...from];
    if (to) r.to = [...to];
  }
  step(dt, holding = false) {
    if (!(dt > 0)) return;
    const { bronc: b } = this;
    this.holding = holding;
    this.t += dt;
    if (this.phase === 'set' && this.t >= SET) {
      this.#go('ride');
      this.clock = this.loose = 0;
      this.held = false;
      this.gate = 1;
      b.way = 'buck';
      b.t = b.u = 0;
      this.on('gate');
    }
    if (this.phase === 'ride') {
      const was = this.clock;
      this.clock = min(SECONDS, this.t);
      const on = this.auto || holding;
      if (on) this.held = true;
      if (on) this.loose = max(0, this.loose - dt * 2);
      else if (this.held ? this.t > 0.7 : this.t > READ) this.loose += dt;
      if (was < SECONDS / 2 && this.clock >= SECONDS / 2) this.on('half');
      if (this.clock >= SECONDS) {
        this.#go('made');
        this.on('made');
      } else if (this.loose > SLIP || (!this.held && this.t > READ + 0.05)) this.#fall();
    }
    this.#horse(dt);
    this.#man(dt);
    if ((this.phase === 'fell' || this.phase === 'made') && b.way === 'in' && this.rider.is === 'up') {
      this.#go('wait');
      this.on('ready');
    }
    if (this.phase !== 'ride' && this.phase !== 'set' && this.phase !== 'made' && this.t > 1.6) this.clock = max(0, this.clock - dt * 9);
    if (this.phase === 'wait') this.clock = 0;
  }
  #fall() {
    const { bronc: b } = this,
      // the way he is thrown, and the soft place that lies nearest to it
      x = b.x + sin(b.h) * 0.3 - cos(b.h) * 0.2,
      z = b.z + cos(b.h) * 0.3 + sin(b.h) * 0.2,
      far = (p) => hypot(p[0] - x, p[1] - z),
      to = SPOTS.reduce((a, p) => (far(p) < far(a) ? p : a));
    this.#go('fell');
    this.#rider('air', [b.x, b.z], to, 0.78 + 0.18 * min(1, hypot(to[0] - b.x, to[1] - b.z)));
    this.on('slip');
  }

  #horse(dt) {
    const { bronc: b } = this;
    b.t += dt;
    let v = 0;
    if (b.way === 'buck') {
      // on the clock it gives what it has; when it is over it wonders for a moment where the man has gone
      const over = this.phase === 'ride' ? 0 : this.t,
        T = b.t;
      b.k =
        smoothstep(0.2, 0.7, T) *
        (0.86 + 0.16 * smoothstep(1.4, 4.5, T) + 0.06 * sin(T * 2.3)) *
        (1 - smoothstep(0.35, this.phase === 'made' ? 1.0 : 1.7, over));
      const f = 1.36 + 0.24 * smoothstep(0, 3, T);
      b.u += f * dt;
      b.twist = sin(floor(b.u) * 2.4 + 0.6) > 0 ? 1 : -1;
      const p = b.u - floor(b.u),
        // it comes forward while it is in the air, and not while two feet stand
        air = sin(PI * clamp((p - 0.26) / 0.3)) + 0.9 * sin(PI * clamp((p - 0.74) / 0.3));
      // the first jump takes it out of the chute
      v =
        (0.08 + 0.72 * air) * (0.42 + 0.58 * b.k) * smoothstep(0, 0.25, T) + 1.5 * smoothstep(0, 0.12, T) * (1 - smoothstep(0.24, 0.55, T));
      // once in the middle of it all it turns on the spot, and what it has begun it finishes
      if (b.spin || this.phase === 'ride') b.spin = -TAU * smoothstep(3.7, 5.1, T);
      if (over > (this.phase === 'made' ? 1.0 : 1.7)) {
        b.way = 'run';
        b.t = 0;
        b.spin = 0;
        // home is where the ring meets the way to the chute, and it does not turn in a hurry
        const round = (b.q - JOIN) / ROUND;
        b.goal = JOIN + ROUND * Math.ceil(round + (this.phase === 'made' ? 0.72 : 0.3));
      }
    } else if (b.way === 'run') {
      const left = b.goal - b.q;
      v = min(this.phase === 'made' ? 0.95 : 0.8, max(0.03, Math.sqrt(1.1 * max(0, left)))) * smoothstep(-0.2, 0.5, b.t);
      v = max(v, 0.03);
      if (left <= 0.004) {
        b.way = 'halt';
        b.t = 0;
        b.q = JOIN; // the same place, and the whole way lies behind it again
        v = 0;
        if (this.phase === 'made') {
          this.#rider('off', [b.x, b.z], OFF, 0.62);
          this.on('off');
        }
      }
    } else if (b.way === 'halt') {
      if (b.t > (this.phase === 'made' ? 1.5 : 0.7)) {
        b.way = 'back';
        b.t = 0;
      }
    } else if (b.way === 'back') {
      // in again, tail first, like somebody who knows his garage
      v = -min(0.34, 0.03 + 0.5 * b.t, 0.05 + 0.9 * b.q);
      if (b.q + v * dt <= 0.003) {
        b.way = 'in';
        b.q = b.t = 0;
        v = 0;
        this.gate = 0;
        this.on('home');
      }
    }
    if (b.way === 'run' || b.way === 'halt' || b.way === 'back' || b.way === 'in') b.k = 0;
    b.moved = v * dt;
    b.q = max(0, b.q + b.moved);
    b.v = v;
    way(b.q, b);
    b.h += b.spin;
  }

  #man(dt) {
    const { rider: r, bronc: b } = this;
    r.t += dt;
    const { t } = r;
    if (r.is === 'air' && t >= r.long) {
      this.#rider('down');
      this.on('land');
    } else if (r.is === 'down' && t >= 3.9) this.#run(r.to);
    else if (r.is === 'off' && t >= r.long) this.#rider('bow');
    else if (r.is === 'bow' && t >= 2.9) this.#run(r.to);
    else if (r.is === 'run' && t >= r.long) this.#rider('by');
    else if (r.is === 'by' && b.way === 'in' && b.t > 0.5 && t > 0.3) {
      this.#rider('leap', r.to, [0, HOME], 0.75);
      this.on('leap');
    } else if (r.is === 'leap' && t >= r.long) this.#rider('up');
  }
  #run(from) {
    const to = from[0] < 0 ? FOOT.left : FOOT.right;
    this.#rider('run', from, to, max(0.4, hypot(to[0] - from[0], to[1] - from[1]) / 0.6));
  }
}
