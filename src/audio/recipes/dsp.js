import { makeRng, clamp } from '../../core/random.js';

// Sound as arithmetic. Nothing here knows about Web Audio, so the same code runs in a worker, on the page and in Node.
//
// A Tape is a stretch of silence that things are struck, rubbed, blown and dropped on. A recipe gets an empty Tape and an r()
// that differs from take to take; what must never change (the partials of one particular bell) comes from rng('its name').
//   T.ring(at, hz, t60, level)      one mode of a struck body            T.modes(at, [[hz, t60, level], ...])   the whole body
//   T.drive(x, at, modes)           a body rubbed or shaken by x         T.hiss(at, seconds, { f, q, a })       air, snow, cloth
//   T.voice(at, seconds, {...})     vocal folds and a moving mouth       T.whistle(at, seconds, {...})          a syrinx
//   T.string(at, hz, t60, level)    a plucked string                     T.bubble(at, mm, level)                air in water
//   T.chirp(at, {...})              a blow heard through a sheet of ice  T.scatter(from, to, rate, fn)          many small events
// Levels are linear, times are seconds, pan is -1 left to 1 right. Where a number may move, give a function of (u 0..1, t seconds).
export const TAU = Math.PI * 2,
  dB = (x) => 10 ** (x / 20);
const { PI, sin, cos, exp, tan, min, max, sqrt, abs, round, ceil, floor, log10 } = Math;
const STEP = 32; // moving values are read every 32 samples: often enough for a voice, too rarely to cost anything
const read = (p, u, t) => (typeof p === 'function' ? p(u, t) : p);
const toLeft = (pan) => sqrt(1 - clamp(pan, -1, 1)),
  toRight = (pan) => sqrt(1 + clamp(pan, -1, 1)); // equal power; 1 and 1 in the middle

/** Smooth hill: 0 at both ends, 1 in between; `up` and `down` are the shares of the way spent climbing and falling. */
export const hill = (u, up = 0.5, down = 1 - up) =>
  u <= 0 || u >= 1 ? 0 : (u < up ? 0.5 - 0.5 * cos((PI * u) / up) : 1) * (u > 1 - down ? 0.5 - 0.5 * cos((PI * (1 - u)) / down) : 1);
/** A line through [x, y] points, eased between them. */
export const path =
  (...p) =>
  (x) => {
    let i = 1;
    while (i < p.length - 1 && p[i][0] < x) i++;
    const [x0, y0] = p[i - 1],
      [x1, y1] = p[i],
      f = clamp((x - x0) / (x1 - x0));
    return y0 + (y1 - y0) * f * f * (3 - 2 * f);
  };

/** Fast noise in -1..1; Math.random() would make two renderings differ. */
function white(r) {
  let s = (r() * 4294967296) | 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return s / 2147483648;
  };
}

/** State-variable filter (trapezoidal, so it may be swept without a fuss) over a run of samples, in place. type: lp hp bp (bp peaks at 1). */
export function sift(x, rate, type, f, q = 0.7071) {
  let g = 0,
    k = 0,
    a1 = 0,
    a2 = 0,
    a3 = 0,
    z1 = 0,
    z2 = 0;
  const n = x.length,
    moves = typeof f === 'function' || typeof q === 'function',
    T = type === 'lp' ? 0 : type === 'bp' ? 1 : 2;
  for (let i = 0; i < n; i++) {
    if (i === 0 || (moves && i % STEP === 0)) {
      g = tan((PI * clamp(read(f, i / n, i / rate), 8, rate * 0.46)) / rate);
      k = 1 / read(q, i / n, i / rate);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    }
    const v0 = x[i],
      v3 = v0 - z2,
      v1 = a1 * z1 + a2 * v3,
      v2 = z2 + a2 * z1 + a3 * v3;
    z1 = 2 * v1 - z1;
    z2 = 2 * v2 - z2;
    x[i] = T === 0 ? v2 : T === 1 ? v1 * k : v0 - k * v1 - v2;
  }
  return x;
}
/** Multiply by a level that moves. */
function shape(x, rate, a) {
  const n = x.length;
  let v = read(a, 0, 0),
    to = v,
    d = 0;
  for (let i = 0; i < n; i++) {
    if (i % STEP === 0) {
      v = to;
      to = read(a, min(1, (i + STEP) / n), (i + STEP) / rate);
      d = (to - v) / STEP;
    }
    x[i] *= v;
    v += d;
  }
  return x;
}

export class Tape {
  constructor(seconds, rate, stereo, seed) {
    this.rate = rate;
    this.n = ceil(seconds * rate);
    this.seconds = seconds;
    this.r = makeRng(seed);
    this.noise = white(this.r);
    this.L = new Float32Array(this.n);
    this.R = stereo ? new Float32Array(this.n) : null;
  }
  get channels() {
    return this.R ? [this.L, this.R] : [this.L];
  }

  /** Mix a run of samples in. */
  lay(x, at = 0, a = 1, pan = 0) {
    const { L, R } = this,
      i0 = round(at * this.rate),
      n = min(x.length, this.n - i0),
      l = R ? a * toLeft(pan) : a,
      q = a * toRight(pan);
    for (let i = max(0, -i0); i < n; i++) {
      L[i0 + i] += x[i] * l;
      if (R) R[i0 + i] += x[i] * q;
    }
    return this;
  }

  // ---- struck bodies ---------------------------------------------------------------------------
  /** One mode. `soft` is how long the hammer stays in touch, in seconds: a soft hammer cannot wake what swings faster than it lets go.
   *  bend: the pitch starts this share higher and settles within `sink` seconds (skins and slack strings do that). */
  ring(at, hz, t60, a, { soft = 2e-4, pan = 0, ph = 0, bend = 0, sink = 0.03 } = {}) {
    const { L, R, rate } = this,
      i0 = round(at * rate);
    if (hz > rate * 0.46 || i0 >= this.n || i0 < 0) return this;
    a /= 1 + (1.7 * hz * soft) ** 2;
    if (abs(a) < 1e-6) return this;
    const n = min(this.n - i0, ceil((t60 * rate * max(3, 20 * log10(abs(a)) + 92)) / 60)),
      d = 10 ** (-3 / (t60 * rate)),
      l = R ? toLeft(pan) : 1,
      q = toRight(pan);
    const rise = max(2, soft * rate);
    let w = (TAU * hz * (1 + bend)) / rate,
      c = d * cos(w),
      s = d * sin(w),
      x = a * cos(ph),
      y = a * sin(ph);
    for (let i = 0; i < n; i++) {
      const v = i < rise ? y * (0.5 - 0.5 * cos((PI * i) / rise)) : y;
      L[i0 + i] += v * l;
      if (R) R[i0 + i] += v * q;
      const z = x * c - y * s;
      y = x * s + y * c;
      x = z;
      if (bend && i % STEP === 0) {
        w = (TAU * hz * (1 + bend * exp(-i / (sink * rate)))) / rate;
        c = d * cos(w);
        s = d * sin(w);
      }
    }
    return this;
  }
  /** A body: [[hz, t60, level, pan], ...]. o.rate scales all pitches, o.damp all decays. */
  modes(at, list, a = 1, o = {}) {
    const { rate = 1, damp = 1 } = o;
    for (const [hz, t60, lv, pan = o.pan || 0] of list) this.ring(at, hz * rate, (t60 * damp) / sqrt(rate), a * lv, { ...o, pan });
    return this;
  }
  /** The same body moved by a force x: a bow, a scrape, a pellet that rolls. */
  drive(x, at, list, a = 1, { pan = 0, rate: k = 1 } = {}) {
    const { rate } = this;
    for (const [hz, t60, lv, side = pan] of list) {
      if (hz * k > rate * 0.46) continue;
      const w = (TAU * hz * k) / rate,
        d = 10 ** (-3 / (t60 * rate)),
        b = 2 * d * cos(w),
        c = -d * d,
        g = sin(w),
        y = new Float32Array(min(this.n - round(at * rate), x.length + ceil(t60 * rate)));
      let y1 = 0,
        y2 = 0;
      for (let i = 0; i < y.length; i++) {
        const v = (i < x.length ? g * x[i] : 0) + b * y1 + c * y2;
        y2 = y1;
        y1 = v;
        y[i] = v;
      }
      this.lay(y, at, a * lv, side);
    }
    return this;
  }

  // ---- air ---------------------------------------------------------------------------------------
  /** Noise, filtered and shaped. `then` is a second filter [type, f, q]. */
  hiss(at, seconds, { f = 1000, q = 0.7, a = 1, type = 'bp', then = null, pan = 0 } = {}) {
    const n = min(this.n - round(at * this.rate), ceil(seconds * this.rate));
    if (n < 2) return this;
    const x = new Float32Array(n),
      w = this.noise;
    for (let i = 0; i < n; i++) x[i] = w();
    sift(x, this.rate, type, f, q);
    if (then) sift(x, this.rate, ...then);
    return this.lay(shape(x, this.rate, a), at, 1, pan);
  }

  // ---- throats ------------------------------------------------------------------------------------
  /** Pulses of the vocal folds through a mouth that moves.
   *  f0 pitch, a loudness, breath 0..1, rough 0..1 (no two periods alike), open: share of a period the folds stand open, dark: where the folds lose their edge (Hz),
   *  mouth: (u, t) -> [[hz, width], ...], the resonances from the lowest up. The ones above follow by themselves, spaced as in a tube. */
  voice(at, seconds, { f0, a = 1, breath = 0.1, rough = 0, open = 0.62, dark = 5000, mouth, pan = 0 }) {
    const { rate, r, noise } = this,
      n = min(this.n - round(at * rate), ceil(seconds * rate)),
      x = new Float32Array(n);
    let p = 0,
      inc = 0,
      per = 1,
      jit = 0,
      odd = false,
      F = 0,
      A = 0,
      B = 0,
      O = 0,
      G = 0,
      lp = 0,
      k = 0,
      A0 = 0,
      res = null;
    for (let i = 0; i < n; i++) {
      if (i % STEP === 0) {
        const u = i / n,
          t = i / rate;
        F = read(f0, u, t);
        A0 = A;
        A = read(a, u, t);
        if (!i) A0 = A;
        B = read(breath, u, t);
        O = read(open, u, t);
        G = read(rough, u, t);
        k = 1 - exp((-TAU * read(dark, u, t)) / rate);
        const m = mouth(u, t),
          gap = m.length > 1 ? (m[m.length - 1][0] - m[0][0]) / (m.length - 1) : 1000;
        let top = m[m.length - 1][0],
          wide = 220;
        while (top + gap < rate * 0.42 && m.length < 9) {
          top += gap;
          wide += 60;
          m.push([top, wide]);
        }
        res ??= m.map(() => [0, 0, 0, 0, 0]); // A B C y1 y2
        for (let j = 0; j < res.length; j++) {
          const [hz, w] = m[j] || m[m.length - 1],
            q = res[j];
          q[2] = -exp((-TAU * w) / rate);
          q[1] = 2 * exp((-PI * w) / rate) * cos((TAU * min(hz, rate * 0.45)) / rate);
          q[0] = 1 - q[1] - q[2];
        }
      }
      inc = (F * (1 + jit)) / rate;
      p += inc;
      if (p >= 1) {
        p -= 1;
        odd = !odd;
        per = 1 - G * (0.55 * r() + (odd ? 0.3 : 0));
        jit = (r() - 0.5) * 0.16 * G;
      }
      const Tp = O * 0.62,
        K = PI / (2 * (O - Tp));
      // the flow, differentiated: that is what leaves the lips
      let e = p < Tp ? ((O - Tp) / Tp) * sin((PI * p) / Tp) : p < O ? -sin((PI * (p - Tp)) / (2 * (O - Tp))) : 0;
      // the folds clap shut: round that corner off, or it folds back as a whistle
      const d = (p - O) / inc;
      if (d > -1 && d < 0) e += ((d + 1) * (d + 1)) / 2;
      else if (d >= 0 && d < 1) e -= ((1 - d) * (1 - d)) / 2;
      const w = noise() * B * (p < O ? 0.35 + 0.65 * sin((PI * p) / O) : 0.22);
      lp += k * (e * per * (1 - 0.5 * B) + w - lp);
      let y = lp;
      for (let j = 0; j < res.length; j++) {
        const q = res[j],
          v = q[0] * y + q[1] * q[3] + q[2] * q[4];
        q[4] = q[3];
        q[3] = v;
        y = v;
      }
      x[i] = y * (A0 + (A - A0) * ((i % STEP) / STEP)) * (K > 0 ? 1 : 0);
    }
    return this.lay(x, at, 1, pan);
  }
  /** A nearly pure tone, as birds make them. rasp roughens it, breath adds air around the note. */
  whistle(at, seconds, { f, a = 1, h2 = 0.07, h3 = 0.02, rasp = 0, breath = 0.02, pan = 0 }) {
    const { rate, noise } = this,
      n = min(this.n - round(at * rate), ceil(seconds * rate)),
      x = new Float32Array(n),
      g = new Float32Array(n);
    let ph = 0,
      F = read(f, 0, 0),
      A = read(a, 0, 0),
      S = 0,
      slow = 0,
      fast = 0,
      dF = 0,
      dA = 0,
      F1 = F,
      A1 = A;
    for (let i = 0; i < n; i++) {
      // a pure tone gives every step away, so walk between the readings
      if (i % STEP === 0) {
        const u = min(1, (i + STEP) / n),
          t = (i + STEP) / rate;
        F = F1;
        A = A1;
        F1 = read(f, u, t);
        A1 = read(a, u, t);
        dF = (F1 - F) / STEP;
        dA = (A1 - A) / STEP;
        S = read(rasp, u, t);
      }
      F += dF;
      A += dA;
      slow += 0.012 * (noise() - slow);
      fast += 0.09 * (noise() - fast);
      ph += (F * (1 + slow * 0.28 * S)) / rate;
      const q = TAU * ph;
      x[i] = A * (1 + 4.2 * S * fast) * (sin(q) + h2 * sin(2 * q) + h3 * sin(3 * q));
      g[i] = A * breath * noise();
    }
    if (breath) this.lay(sift(g, rate, 'bp', f, 5), at, 3, pan);
    return this.lay(x, at, 1, pan);
  }

  // ---- strings, water, ice -------------------------------------------------------------------------
  /** A plucked string: a wave running back and forth, losing its edge at every turn. where: the place of the finger, soft 0..1. */
  string(at, hz, t60, a, { where = 0.16, soft = 0.4, slack = 0.004, pan = 0 } = {}) {
    const { rate, noise } = this,
      n = min(this.n - round(at * rate), ceil(t60 * 1.4 * rate)),
      N = ceil(rate / hz) + 4,
      line = new Float32Array(N),
      x = new Float32Array(n);
    if (n < 2) return this;
    const P = rate / hz,
      k = 1 - soft * 0.9;
    let lp = 0,
      w = 0,
      y1 = 0;
    const M = floor(P),
      first = new Float32Array(M);
    // the pluck
    for (let i = 0; i < M; i++) {
      lp += k * (noise() - lp);
      first[i] = lp;
    }
    for (let i = 0; i < M; i++) line[i] = first[i] - first[(i + floor(M * where)) % M]; // a string held at one place cannot sound the partials that rest there
    const g = 10 ** (-3 / (t60 * hz)),
      damp = 0.5 * (0.35 + 0.5 * soft);
    w = M % N;
    for (let i = 0; i < n; i++) {
      const D = P * (1 - slack * exp(-i / (0.05 * rate))) - damp,
        rd = w - D,
        j = floor(rd),
        f = rd - j,
        s0 = line[((j % N) + N) % N],
        s1 = line[(((j + 1) % N) + N) % N],
        v = s0 + (s1 - s0) * f;
      y1 += (1 - damp) * (v - y1);
      line[w] = y1 * g;
      w = (w + 1) % N;
      x[i] = v;
    }
    return this.lay(x, at, a, pan);
  }
  /** A bubble of `mm` millimetres radius closes under water and sings: Minnaert's pitch, 3.26 m/s over its radius; it rises as the bubble nears the surface. */
  bubble(at, mm, a, { pan = 0, rise = 0.1 } = {}) {
    const { L, R, rate } = this,
      m = mm / 1000,
      d = 0.13 / m + 0.0072 * m ** -1.5,
      f0 = 3.26 / m,
      i0 = round(at * rate);
    if (f0 > rate * 0.4 || i0 < 0) return this;
    const n = min(this.n - i0, ceil((7 / d) * rate)),
      l = R ? toLeft(pan) : 1,
      q = toRight(pan);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      ph += (f0 * (1 + rise * d * t)) / rate;
      const v = a * exp(-d * t) * (1 - exp(-t * 4000)) * sin(TAU * ph);
      L[i0 + i] += v * l;
      if (R) R[i0 + i] += v * q;
    }
    return this;
  }
  /** A blow somewhere on a sheet of ice. Short waves run through it faster than long ones, so far away the crack has become a falling whistle:
   *  the pitch goes with the square of (distance / time). late: how long after the blow the first sound arrives (seconds): further away, slower fall. */
  chirp(at, { late = 0.05, top = 6000, low = 90, seconds = 0.8, t60 = 0.8, a = 1, pan = 0 }) {
    const { L, R, rate } = this,
      i0 = round(at * rate),
      n = min(this.n - i0, ceil(seconds * rate)),
      l = R ? toLeft(pan) : 1,
      q = toRight(pan);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate,
        f = low + (top - low) * (late / (late + t)) ** 2;
      ph += f / rate;
      const v =
        a * 10 ** ((-3 * t) / t60) * min(1, t / 0.0015) * min(1, (n - i) / (0.02 * rate)) * sin(TAU * ph) * sqrt(min(1, 900 / f + 0.18));
      L[i0 + i] += v * l;
      if (R) R[i0 + i] += v * q;
    }
    return this;
  }
  /** Chance: calls fn(t, u) at random moments, `rate` times a second on average. */
  scatter(from, to, rate, fn) {
    const { r } = this,
      top = 1.05 * (typeof rate === 'function' ? max(...Array.from({ length: 33 }, (_, i) => rate(i / 32, (i / 32) * (to - from)))) : rate);
    if (!(top > 0)) return this;
    for (let t = from; ;) {
      t += -Math.log(1 - r()) / top;
      if (t >= to) return this;
      const u = (t - from) / (to - from);
      if (r() * top < read(rate, u, t - from)) fn(t, u);
    }
  }

  // ---- finishing -------------------------------------------------------------------------------------
  each(fn) {
    fn(this.L);
    if (this.R) fn(this.R);
    return this;
  }
  sift(type, f, q) {
    return this.each((x) => sift(x, this.rate, type, f, q));
  }
  shape(a) {
    return this.each((x) => shape(x, this.rate, a));
  }
  /** Bend loud peaks over, which adds overtones: a small speaker then lets the ear guess the deep note it cannot play. */
  warm(k = 1) {
    return this.each((x) => {
      for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / k;
    });
  }
  flip() {
    return this.each((x) => x.reverse());
  }
  /** For a loop: the last m seconds are laid over the first ones and cut off, so that it runs round without a seam. */
  wrap(m) {
    const k = round(m * this.rate),
      n = this.n - k;
    for (const s of ['L', 'R']) {
      const x = this[s];
      if (!x) continue;
      for (let i = 0; i < k; i++) {
        const a = (PI * i) / (2 * k);
        x[i] = x[i] * sin(a) + x[n + i] * cos(a);
      }
      this[s] = x.slice(0, n);
    }
    this.n = n;
    return this;
  }
  /** Run the ends out to silence, take out what no speaker can play, and set the loudest eighth of a second to -20 LUFS, so that levels elsewhere mean what they say. */
  done({ fade = 0.02, rise = 0.0005, low = 28 } = {}) {
    if (low) this.sift('hp', low);
    const { rate, n } = this,
      a = ceil(rise * rate),
      b = min(n, ceil(fade * rate));
    this.each((x) => {
      for (let i = 0; i < a; i++) x[i] *= i / a;
      for (let i = 0; i < b; i++) x[n - 1 - i] *= 0.5 - 0.5 * cos((PI * i) / b);
    });
    const k = dB(-20 - loudness(this.channels, rate));
    if (Number.isFinite(k))
      this.each((x) => {
        for (let i = 0; i < n; i++) x[i] *= k;
      });
    return this;
  }
}

/** Loudness after ITU-R BS.1770 (its two weighting filters), but over the loudest window of an eighth of a second, which is about how long an ear adds things up. In LUFS. */
export function loudness(channels, rate, window = 0.125) {
  const w = round(window * rate),
    hop = max(1, w >> 2),
    n = channels[0].length,
    sums = new Float64Array(ceil(n / hop) + 1);
  const biquad = (b0, b1, b2, a0, a1, a2) => {
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0;
    b0 /= a0;
    b1 /= a0;
    b2 /= a0;
    a1 /= a0;
    a2 /= a0;
    return (x) => {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    };
  };
  for (const x of channels) {
    const A = 10 ** (4 / 40),
      w1 = (TAU * min(1682, rate * 0.3)) / rate,
      c1 = cos(w1),
      s1 = sin(w1) / (2 * 0.7071),
      q = 2 * sqrt(A) * s1,
      w2 = (TAU * 38) / rate,
      c2 = cos(w2),
      s2 = sin(w2) / (2 * 0.5);
    const shelf = biquad(
      A * (A + 1 + (A - 1) * c1 + q),
      -2 * A * (A - 1 + (A + 1) * c1),
      A * (A + 1 + (A - 1) * c1 - q),
      A + 1 - (A - 1) * c1 + q,
      2 * (A - 1 - (A + 1) * c1),
      A + 1 - (A - 1) * c1 - q,
    );
    const high = biquad((1 + c2) / 2, -(1 + c2), (1 + c2) / 2, 1 + s2, -2 * c2, 1 - s2);
    for (let i = 0; i < n; i++) {
      const y = high(shelf(x[i]));
      sums[floor(i / hop)] += y * y;
    }
  }
  let best = 0;
  for (let i = 0; i < sums.length; i++) {
    let s = 0;
    for (let j = 0; j < 4 && i + j < sums.length; j++) s += sums[i + j];
    best = max(best, s / (4 * hop));
  }
  return -0.691 + 10 * log10(best + 1e-20);
}
