import { makeRng, clamp } from '../../core/random.js';

// Sound as arithmetic. Nothing here knows about Web Audio, so the same code runs in a worker, on the page and in Node.
//
// A Tape is a stretch of silence that things are struck, rubbed, blown and dropped on. A recipe gets an empty Tape and an r()
// that differs from take to take; what must never change (the partials of one particular bell) comes from rng('its name').
//   T.ring(at, hz, t60, level)      one mode of a struck body            T.modes(at, [[hz, t60, level], ...])   the whole body
//   T.drive(x, at, modes)           a body rubbed or shaken by x         T.hiss(at, seconds, { f, q, a })       air, snow, cloth
//   T.voice(at, seconds, {...})     vocal folds and a moving mouth       T.whistle(at, seconds, {...})          a syrinx
//   T.reed(at, seconds, {...})      a horn, a pipe, a motor: many overtones, steady                              T.throng(at, seconds, {...})  a crowd
//   T.string(at, hz, t60, level)    a plucked string                     T.bubble(at, mm, level)                air in water
//   T.chirp(at, {...})              a blow heard through a sheet of ice  T.scatter(from, to, rate, fn)          many small events
//   T.colour([[hz, q, level]])      what the bell of a horn or a box adds                                       T.hall({ t60, wet, dark })    a large round room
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

/** The resonances of a mouth above those that were named follow by themselves, spaced as in a tube. Without them everybody speaks through a blanket. */
function tube(m, rate, most = 9) {
  const gap = m.length > 1 ? (m[m.length - 1][0] - m[0][0]) / (m.length - 1) : 1000;
  let top = m[m.length - 1][0],
    wide = 220;
  while (top + gap < rate * 0.42 && m.length < most) {
    top += gap;
    wide += 60;
    m.push([top, wide]);
  }
  return m;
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
        const m = tube(mouth(u, t), rate);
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
        // silence costs nothing
        if (!A && !A1) {
          ph += (F * STEP) / rate;
          i += STEP - 1;
          continue;
        }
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

  // ---- pipes and crowds ----------------------------------------------------------------------------
  /** A whole row of overtones at the price of one: each is `g` times as strong as the one below it (0.4 a flue, 0.7 a clarinet, 0.9 a truck's horn).
   *  rough: no two beats of the tongue alike; breath: the air that goes past it. */
  reed(at, seconds, { f, a = 1, g = 0.7, rough = 0, breath = 0, pan = 0, ph = 0 }) {
    const { rate, r, noise } = this,
      n = min(this.n - round(at * rate), ceil(seconds * rate)),
      x = new Float32Array(max(0, n));
    let p = ph,
      F = read(f, 0, 0),
      A = read(a, 0, 0),
      dF = 0,
      dA = 0,
      F1 = F,
      A1 = A,
      G = 0,
      even = 1,
      S = 0,
      B = 0,
      per = 1,
      jit = 0,
      odd = false;
    for (let i = 0; i < n; i++) {
      if (i % STEP === 0) {
        const u = min(1, (i + STEP) / n),
          t = (i + STEP) / rate;
        F = F1;
        A = A1;
        F1 = read(f, u, t);
        A1 = read(a, u, t);
        dF = (F1 - F) / STEP;
        dA = (A1 - A) / STEP;
        G = min(read(g, u, t), 0.004 ** ((2 * F) / rate)); // nothing may fold back from the top
        even = sqrt(2 * (1 - G * G)); // as loud with many overtones as with few
        S = read(rough, u, t);
        B = read(breath, u, t);
        if (!A && !A1) {
          p = (p + (F * STEP) / rate) % 1;
          i += STEP - 1;
          continue;
        }
      }
      F += dF;
      A += dA;
      p += (F * (1 + jit)) / rate;
      if (p >= 1) {
        p -= 1;
        odd = !odd;
        per = 1 - S * (0.5 * r() + (odd ? 0.22 : 0));
        jit = (r() - 0.5) * 0.05 * S;
      }
      const w = TAU * p,
        c = cos(w);
      x[i] = A * even * per * (sin(w) / (1 + G * G - 2 * G * c) + B * noise() * (0.6 + 0.4 * c));
    }
    return this.lay(x, at, 1, pan);
  }
  /** Many throats at once. Everybody sings a line of their own, but they stand in groups that share one mouth: otherwise a thousand people would cost a
   *  thousand times as much as one, and no ear could tell.
   *  groups [{ pan, a, n, ... }], n people in each; pitch(r, group) Hz; line(u, t, who) the way of the pitch; level(u, t, who); mouth(u, t, group) as in voice();
   *  who: { f, r1, r2, r3, group }: three numbers 0..1 that belong to this one person. breath, dark as in voice(); push: above this pitch a voice that
   *  calls out grows harder instead of duller (Hz, 0: they only talk); rough: no two periods alike, as when one has been shouting all evening. */
  throng(
    at,
    seconds,
    { groups, n = 6, a = 1, pitch, line = 1, level, mouth, breath = 0.15, dark = 3200, push = 0, rough = 0, trill = 0.012 },
  ) {
    const { rate, r, noise } = this,
      N = min(this.n - round(at * rate), ceil(seconds * rate));
    for (const group of groups) {
      const x = new Float32Array(N),
        hard = push ? rate / (TAU * push) : 0,
        all = Array.from({ length: group.n ?? n }, () => ({
          f: pitch(r, group),
          r1: r(),
          r2: r(),
          r3: r(),
          group,
          p: r(),
          i: 0,
          a: 0,
          d: 0,
          k: 1,
        })),
        res = [];
      let lp = 0,
        k = 0,
        air = 0,
        rest = 0;
      for (let i = 0; i < N; i++) {
        if (i % STEP === 0) {
          const u = i / N,
            t = i / rate;
          let sum = 0;
          for (const w of all) {
            w.d = (max(0, read(typeof level === 'function' ? level(u, t, w) : level, u, t)) - w.a) / STEP;
            const wob = 1 + trill * sin(TAU * (4.6 + 1.6 * w.r1) * t + TAU * w.r2) + trill * 0.8 * (r() - 0.5);
            w.i = (w.f * (typeof line === 'function' ? line(u, t, w) : line) * wob) / rate;
            sum += w.a;
          }
          // nobody here has anything to say just now, and the last word has died away
          rest = sum < 1e-6 && all.every((w) => w.d * STEP < 1e-6) ? rest + 1 : 0;
          if (rest > 16) {
            i += STEP - 1;
            continue;
          }
          air = (read(breath, u, t) * sum) / sqrt(all.length);
          k = 1 - exp((-TAU * read(dark, u, t)) / rate);
          tube(mouth(u, t, group), rate).forEach(([hz, wide], j) => {
            const q = (res[j] ??= [0, 0, 0, 0, 0]);
            q[2] = -exp((-TAU * wide) / rate);
            q[1] = 2 * exp((-PI * wide) / rate) * cos((TAU * min(hz, rate * 0.45)) / rate);
            q[0] = 1 - q[1] - q[2];
          });
        }
        let y = air * noise();
        for (const w of all) {
          w.a += w.d;
          const d = w.i;
          let p = w.p + d;
          if (p >= 1) {
            p -= 1;
            if (rough) {
              w.k = 1 - rough * r();
              w.i *= 1 + 0.12 * rough * (r() - 0.5);
            }
          }
          w.p = p;
          // a saw with its tooth rounded off: the folds clap shut
          let s = 1 - 2 * p;
          if (p < d) s -= (1 - p / d) ** 2;
          else if (p > 1 - d) s += (1 - (1 - p) / d) ** 2;
          y += s * w.a * w.k;
        }
        const was = lp;
        lp += k * (y - lp);
        y = lp + hard * (lp - was);
        for (const q of res) {
          const v = q[0] * y + q[1] * q[3] + q[2] * q[4];
          q[4] = q[3];
          q[3] = v;
          y = v;
        }
        x[i] = y;
      }
      this.lay(x, at, (a * (group.a ?? 1)) / sqrt(all.length), group.pan ?? 0);
    }
    return this;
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
  /** An empty tape beside this one. */
  spare(seconds = this.seconds, stereo = !!this.R) {
    return new Tape(seconds, this.rate, stereo, this.r() * 1e9);
  }
  /** Resonances laid over all there is so far: [[hz, q, level], ...]. */
  colour(list) {
    return this.each((x) => {
      const dry = x.slice();
      for (const [f, q, a] of list) {
        const y = sift(dry.slice(), this.rate, 'bp', f, q);
        for (let i = 0; i < x.length; i++) x[i] += a * y[i];
      }
    });
  }
  /** What a large round room makes of all there is so far: it comes back from everywhere, for t60 seconds, the high notes for less long.
   *  wet: its share, 1 = as much energy as came straight; dark Hz: above it the seats and the coats swallow; late: seconds until the first wall answers; size in metres. */
  hall({ t60 = 2.2, wet = 0.5, dark = 3200, late = 0.03, size = 46 } = {}) {
    const { rate, n, L, R } = this,
      line = (s) => ({ x: new Float32Array(max(8, round(s * rate))), i: 0 }),
      go = [0.61, 0.73, 0.83, 0.97, 1.09, 1.27, 1.43, 1.61].map((k) => line((k * size) / 343)),
      gain = go.map((l) => 10 ** ((-3 * l.x.length) / rate / t60)),
      low = new Float64Array(8),
      v = new Float64Array(8),
      k = 1 - exp((-TAU * dark) / rate),
      blur = [0.0123, 0.0077, 0.0051].map(line),
      wait = line(late),
      wl = new Float32Array(n),
      wr = new Float32Array(R ? n : 0);
    let dry = 0,
      back = 0;
    for (let i = 0; i < n; i++) {
      const l = L[i],
        q = R ? R[i] : l;
      dry += l * l + q * q;
      let s = wait.x[wait.i];
      wait.x[wait.i] = (l + q) * 0.5;
      wait.i = (wait.i + 1) % wait.x.length;
      // so that a single clap does not come back as eight
      for (const b of blur) {
        const d = b.x[b.i],
          e = s + 0.62 * d;
        b.x[b.i] = e;
        b.i = (b.i + 1) % b.x.length;
        s = d - 0.62 * e;
      }
      for (let j = 0; j < 8; j++) {
        low[j] += k * (go[j].x[go[j].i] - low[j]);
        v[j] = low[j] * gain[j];
      }
      const a = 0.5 * (v[0] + v[2] - v[4] + v[6]),
        b = R ? 0.5 * (v[1] - v[3] + v[5] + v[7]) : 0;
      wl[i] = R ? a : a + 0.5 * (v[1] - v[3]);
      if (R) wr[i] = b;
      back += wl[i] ** 2 + (R ? wr[i] ** 2 : wl[i] ** 2);
      // every wall sends it on to every other one
      for (let w = 1; w < 8; w <<= 1)
        for (let j = 0; j < 8; j++)
          if (!(j & w)) {
            const c = v[j],
              d = v[j | w];
            v[j] = c + d;
            v[j | w] = c - d;
          }
      for (let j = 0; j < 8; j++) {
        go[j].x[go[j].i] = 0.35355339 * v[j] + (j & 1 ? -s : s);
        go[j].i = (go[j].i + 1) % go[j].x.length;
      }
    }
    const g = wet * sqrt(dry / (back + 1e-20));
    for (let i = 0; i < n; i++) {
      L[i] += g * wl[i];
      if (R) R[i] += g * wr[i];
    }
    return this;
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
  /** For a loop: the last m seconds are laid over the first ones and cut off, so that it runs round without a seam. ring: they are what is left of the
   *  last notes, and are added as they are. */
  wrap(m, { ring = false } = {}) {
    const k = round(m * this.rate),
      n = this.n - k;
    for (const s of ['L', 'R']) {
      const x = this[s];
      if (!x) continue;
      for (let i = 0; i < k; i++) {
        const a = (PI * i) / (2 * k);
        x[i] = ring ? x[i] + x[n + i] * min(1, (4 * (k - i)) / k) : x[i] * sin(a) + x[n + i] * cos(a);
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
