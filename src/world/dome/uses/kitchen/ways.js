// Where people walk: a closed way through a set, round at every corner, on which all keep the same pace and a fixed distance in time. So whoever walks there never meets
// the others, today or in an hour, and one look at the plan tells whether the way keeps clear of the furniture.
//
//   const tour = new Way([[x, z], [x, z, 4, [x, z]], ...], { pace: 0.15 })     points of the building. A third number: here one stops for so many seconds and turns to that place
//   const p = tour.at(t, side, stride) -> { x, z, h, k, step, stands, stop }     the same object every time. side: so far to the left of it, for somebody at somebody's hand.
//                                                                                stride: how long the steps are, 1 = MOVES.walk of a grown person, .7 for a child
//   put(cast, i, p.x, p.z, p.h, 'walk', p.step, o)
//
// k: 0 stands .. 1 walks. step: the time for MOVES.walk, so that no foot slides. stands: 0 .. 1 while one stops, else -1. stop: at which of the stops.
// tour.long: how many seconds once round takes.
import { TAU, clamp } from '../../../../core/random.js';
import { S } from './craft.js';

const { hypot, atan2, floor, round, min, abs, sin, cos } = Math,
  FINE = 0.015, // how far the points are apart that are kept
  STRIDE = 0.36 * S, // left and right once
  ease = (u) => ((u = clamp(u)), u * u * (3 - 2 * u)),
  near = (a) => a - round(a / TAU) * TAU;

/** The points of a way round the middle. r: how far out, a number or r(angle); stops: [[angle, seconds, 1 looks outward or -1 to the middle], ...]; way: 1 | -1. */
export function ring(r, stops = [], way = 1) {
  const n = 24,
    out = typeof r === 'function' ? r : () => r,
    free = Array.from({ length: n }, (_, i) => [(i / n) * TAU]).filter(([a]) => !stops.some(([b]) => abs(near(a - b)) < (0.7 * TAU) / n));
  return [...free, ...stops.map(([a, ...rest]) => [a - floor(a / TAU) * TAU, ...rest])]
    .sort((a, b) => way * (a[0] - b[0]))
    .map(([a, stay, to]) =>
      stay
        ? [sin(a) * out(a), cos(a) * out(a), stay, [sin(a) * (out(a) + to * 0.3), cos(a) * (out(a) + to * 0.3)]]
        : [sin(a) * out(a), cos(a) * out(a)],
    );
}

export class Way {
  constructor(points, { pace = 0.15, ramp = 0.7, turn = 0.8 } = {}) {
    const n = points.length,
      part = 24,
      all = [];
    // a curve through all of them, calm also where a long piece meets a short one
    const wide = points.map((p, i) => hypot(points[(i + 1) % n][0] - p[0], points[(i + 1) % n][1] - p[1])),
      lead = points.map((p, i) => {
        const a = points[(i - 1 + n) % n],
          c = points[(i + 1) % n],
          [d0, d1] = [wide[(i - 1 + n) % n], wide[i]];
        return [0, 1].map((q) => (((p[q] - a[q]) / d0) * d1 + ((c[q] - p[q]) / d1) * d0) / (d0 + d1));
      });
    for (let i = 0; i < n; i++) {
      const e = (i + 1) % n,
        d = wide[i];
      for (let j = 0; j < part; j++) {
        const u = j / part,
          v = 1 - u;
        all.push([0, 1].map((q) => v * v * (1 + 2 * u) * points[i][q] + u * u * (1 + 2 * v) * points[e][q] + d * u * v * (v * lead[i][q] - u * lead[e][q]))); // prettier-ignore
      }
    }
    all.push(all[0]);
    const far = [0];
    for (let i = 1; i < all.length; i++) far.push(far[i - 1] + hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
    const whole = far[far.length - 1],
      m = (this.m = round(whole / FINE)),
      line = (this.line = new Float32Array((m + 1) * 3)); // x, z, and where one looks
    this.each = whole / m;
    for (let i = 0, j = 0; i <= m; i++) {
      const s = i * this.each;
      while (j < far.length - 2 && far[j + 1] < s) j++;
      const u = clamp((s - far[j]) / (far[j + 1] - far[j] || 1));
      for (const q of [0, 1]) line[i * 3 + q] = all[j][q] + (all[j + 1][q] - all[j][q]) * u;
    }
    for (let i = 0; i <= m; i++) {
      const a = ((i - 1 + m) % m) * 3,
        b = ((i + 1) % m) * 3,
        h = atan2(line[b] - line[a], line[b + 1] - line[a + 1]);
      line[i * 3 + 2] = i ? line[i * 3 - 1] + near(h - line[i * 3 - 1]) : h;
    }
    // from stop to stop
    const stops = points.map((p, i) => [p, far[i * part]]).filter(([p]) => p[2]);
    this.legs = stops.map(([[x, z, stay, [tx, tz]], s], i) => {
      const d = i + 1 < stops.length ? stops[i + 1][1] - s : whole - s + stops[0][1];
      return { s, stay, turn: near(atan2(tx - x, tz - z) - line[min(m, round(s / this.each)) * 3 + 2]), time: stay + d / pace + ramp };
    });
    if (!stops.length) this.legs.push({ s: 0, stay: 0, turn: 0, time: whole / pace });
    Object.assign(this, { whole, pace, turn, ramp: stops.length ? ramp : 0, long: this.legs.reduce((s, g) => s + g.time, 0) });
    this.out = { x: 0, z: 0, h: 0, k: 0, step: 0, stands: -1, stop: 0 };
  }
  at(t, side = 0, stride = 1) {
    const { legs, long, line, out, pace, ramp } = this;
    let q = t - floor(t / long) * long,
      i = 0;
    while (i < legs.length - 1 && q >= legs[i].time) q -= legs[i++].time;
    const g = legs[i],
      w = q - g.stay, // for so long one has been walking
      rest = g.time - q, // and so long is left of it
      whole = pace * (g.time - g.stay - ramp);
    let { s } = g,
      look = 0;
    out.k = min(1, w / (ramp || 1e-6), rest / (ramp || 1e-6));
    out.stands = -1;
    if (w < 0) {
      out.k = 0;
      out.stands = q / g.stay;
      look = g.turn * ease(min(q, -w) / this.turn);
    } else if (w < ramp) s += (pace * w * w) / (2 * ramp);
    else if (rest < ramp) s += whole - (pace * rest * rest) / (2 * ramp);
    else s += pace * (w - ramp / 2);
    const u = (s - floor(s / this.whole) * this.whole) / this.each,
      a = min(this.m - 1, floor(u)) * 3,
      f = u - a / 3,
      h = line[a + 2] + (line[a + 5] - line[a + 2]) * f;
    out.x = line[a] + (line[a + 3] - line[a]) * f + cos(h) * side;
    out.z = line[a + 1] + (line[a + 4] - line[a + 1]) * f - sin(h) * side;
    out.h = h + look;
    out.step = (s / this.whole) * round(this.whole / (STRIDE * stride)); // whole steps, so nobody changes feet where the way closes
    out.stop = i;
    return out;
  }
}
