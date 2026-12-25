import { clamp, lerp } from '../core/random.js';

// The way a sound takes to the ear.
//
//   strip -> near  ------------------------------------------------------------+        what the visitor holds: paper, stamps, a tap on the glass
//   strip -> globe -> the glass (dull, and ringing a little; opens as one goes in) -+-> world -> master -> limiter -> soft edge -> out
//   strip -> room  -> dull when one is inside ---------------------------------+
//                \-> snow: the short echo outdoors       \-> hall: the long bright one under the roof of the Dome       \-> valley: what the mountains send back
//                 \-> study: the room round the desk, also for what leaves the glass
//
// globe, room and near each have a door (`soft`) that closes halfway while the goal horn sounds, and a way round it (`hard`) for the horn.
// A DynamicsCompressor turns everything up by a fixed amount of its own accord (0.6 of what it takes off a full-scale tone, says the standard).
// Measured with the settings below; this undoes it, and quiet sounds pass unchanged.
const GAIN_BACK = 1 / 1.3972;
const FLAT = -3; // the Q of a low-pass is given in decibels: no hump at the edge
/** A straight line up to 0.7, then a bend that never reaches 1. */
function edge() {
  const n = 2049,
    c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1,
      a = Math.abs(x);
    c[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26));
  }
  return c;
}

export class Mixer {
  constructor(ac, out = ac.destination) {
    this.ac = ac;
    this.nodes = [];
    const keep = (n) => {
        this.nodes.push(n);
        return n;
      },
      gain = (v, to) => {
        const n = keep(ac.createGain());
        n.gain.value = v;
        if (to) n.connect(to);
        return n;
      };
    const filter = (type, f, q, to, db = 0) => {
      const n = keep(ac.createBiquadFilter());
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      n.gain.value = db;
      if (to) n.connect(to);
      return n;
    };
    const clip = keep(ac.createWaveShaper());
    clip.curve = edge();
    clip.connect(out);
    const back = gain(GAIN_BACK, clip),
      limit = keep(ac.createDynamicsCompressor());
    limit.connect(back);
    limit.threshold.value = -6;
    limit.knee.value = 3;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.14;
    this.limit = limit;
    this.master = gain(1, limit);
    this.world = gain(0, this.master);

    this.globe = {};
    this.room = {};
    this.near = {};
    this.glassOut = gain(1, this.world);
    this.high = filter('peaking', 880, 4, this.glassOut);
    this.deep = filter('peaking', 293.66, 3, this.high); // the ball itself hums, on D and A: the fifth of the music box and what lies on top of it
    this.lowB = filter('lowpass', 20000, FLAT, this.deep);
    this.lowA = filter('lowpass', 20000, FLAT, this.lowB);
    this.roomOut = gain(1, this.world);
    this.roomLow = filter('lowpass', 20000, FLAT, this.roomOut);
    for (const [bus, to] of [
      [this.globe, this.lowA],
      [this.room, this.roomLow],
      [this.near, this.master],
    ]) {
      bus.hard = gain(1, to);
      bus.soft = gain(1, to);
    }
    const echo = (level, to) => {
      const c = keep(ac.createConvolver());
      c.normalize = false;
      c.connect(gain(level, to));
      const i = gain(1, c);
      i.convolver = c;
      return i;
    };
    this.snow = echo(0.9, this.lowA);
    this.hall = echo(0.8, this.lowA);
    this.valley = echo(1, this.lowA);
    this.study = echo(0.8, this.world);
    this.spill = gain(0, this.study);
    this.glassOut.connect(this.spill);
    this.out = -1;
    this.glass(1, 0);
    this.closed = 0;
  }
  /** The echoes have been computed. */
  echo(name, buffer) {
    this[name].convolver.buffer = buffer;
  }
  /** How much glass and water lies between the ear and the city: 1 from outside, 0 from within. */
  glass(out, now, tau = 0.05) {
    if (Math.abs(out - this.out) < 0.004) return;
    this.out = out;
    const set = (p, v) => (tau && now ? p.setTargetAtTime(v, now, tau) : (p.value = v));
    // half way through, the filter rings: one hears oneself dip through the surface
    const f = 20000 * (1900 / 20000) ** Math.min(1, out * 1.15),
      pass = Math.sin(Math.PI * clamp(out));
    set(this.lowA.frequency, f);
    set(this.lowB.frequency, Math.min(20000, f * 1.25));
    set(this.lowA.Q, FLAT + 9 * pass);
    set(this.deep.gain, 5 * out);
    set(this.high.gain, 4 * out);
    set(this.glassOut.gain, lerp(1, 1.05, out));
    set(this.spill.gain, 0.3 * out);
    set(this.roomLow.frequency, lerp(1500, 20000, out ** 3));
    set(this.roomOut.gain, lerp(0.6, 1, out));
  }
  /** Everything but the horn steps back for a while. */
  duck(seconds, now, depth = 0.36) {
    const until = now + Math.max(0.2, seconds);
    if (until < this.closed) return;
    this.closed = until;
    for (const b of [this.globe, this.room, this.near]) {
      const g = b.soft.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(depth, now, 0.07);
      g.setTargetAtTime(1, until, 0.7);
    }
  }
  dispose() {
    for (const n of this.nodes)
      try {
        n.disconnect();
      } catch {
        /* already loose */
      }
    this.nodes.length = 0;
  }
}
