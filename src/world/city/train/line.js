// The line of the CTrain, measured: where the rails are after so many units of the way. Everything that lies, stands or runs along it asks here.
//
//   at(s, out)          the middle of the track: out.x, out.z, and the direction of the way out.tx, out.tz (a unit vector). s may lie beyond both ends: there it goes on straight
//   beside(s, w, out)   the same place, w to the right of whoever drives along
//   sweep(k, section, s0, s1, n, o)   pulls a section [[w, y], ...] along the line. Its outside is to the left of the way the section is written, so left to right gives a top
import { CatmullRomCurve3, Vector3 } from 'three';
import { GROUND, TRACK } from '../../../core/layout.js';

/** Heights above GROUND: the bed of gravel, the top of the rails, the floor of the cars, the wire. */
export const RAIL = { bed: 0.1, top: 0.13, floor: 0.215, wire: 0.575, gauge: 0.062 };

const curve = new CatmullRomCurve3(
    TRACK.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  ),
  STEP = 0.05,
  RAW = curve.getPoints(900),
  runs = [0];
for (let i = 1; i < RAW.length; i++) runs.push(runs[i - 1] + RAW[i].distanceTo(RAW[i - 1]));
export const LENGTH = runs.at(-1);
const N = Math.floor(LENGTH / STEP),
  X = new Float64Array(N + 1),
  Z = new Float64Array(N + 1);
for (let i = 0, j = 0; i <= N; i++) {
  const s = (i / N) * LENGTH;
  while (j < runs.length - 2 && runs[j + 1] < s) j++;
  const u = (s - runs[j]) / (runs[j + 1] - runs[j]);
  X[i] = RAW[j].x + (RAW[j + 1].x - RAW[j].x) * u;
  Z[i] = RAW[j].z + (RAW[j + 1].z - RAW[j].z) * u;
}
export function at(s, out = {}) {
  const f = (s / LENGTH) * N,
    i = Math.min(N - 1, Math.max(0, Math.floor(f))),
    u = f - i,
    tx = X[i + 1] - X[i],
    tz = Z[i + 1] - Z[i];
  out.x = X[i] + tx * u;
  out.z = Z[i] + tz * u;
  // the direction bends smoothly from one piece to the next
  const v = Math.min(1, Math.max(0, u)),
    a = v < 0.5 ? Math.max(0, i - 1) : i,
    b = v < 0.5 ? i : Math.min(N - 1, i + 1),
    w = v < 0.5 ? v + 0.5 : v - 0.5,
    dx = (X[a + 1] - X[a]) * (1 - w) + (X[b + 1] - X[b]) * w,
    dz = (Z[a + 1] - Z[a]) * (1 - w) + (Z[b + 1] - Z[b]) * w,
    l = Math.hypot(dx, dz);
  out.tx = dx / l;
  out.tz = dz / l;
  return out;
}
export function beside(s, w, out = {}) {
  at(s, out);
  out.x -= out.tz * w;
  out.z += out.tx * w;
  return out;
}
/** How far along the way the point of the line nearest to (x, z) lies. */
export function nearest(x, z) {
  let best = 0,
    least = Infinity;
  for (let i = 0; i <= N; i++) {
    const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2;
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return (best / N) * LENGTH;
}

/** Places along the way. */
export const MOUTH = [2.45, 13.55]; //          where the tunnels open: out of the foothills, and into the hill with the ski jump
export const STOP = 3.9; //                     the middle of the train when it stands at the station
export const PLATFORM = [2.8, 4.95]; //         from here to there
export const CROSSING = nearest(1.83, -5.46); // the road to City Hall

const p = {};
export function sweep(k, section, s0, s1, n, o = {}, { y = GROUND, open = true, slope = null } = {}) {
  const m = section.length,
    raw = { p: [], n: [], g: [], i: [] };
  let run = 0;
  for (let j = 0; j < (open ? m - 1 : m); j++) {
    const [w0, y0] = section[j],
      [w1, y1] = section[(j + 1) % m],
      l = Math.hypot(w1 - w0, y1 - y0);
    if (l < 1e-6) continue;
    const nw = -(y1 - y0) / l,
      ny = (w1 - w0) / l,
      base = raw.p.length / 3;
    for (let i = 0; i <= n; i++) {
      const s = s0 + ((s1 - s0) * i) / n,
        up = slope ? slope(s) : 0;
      for (const [w, h, g] of [
        [w0, y0, 0],
        [w1, y1, l],
      ]) {
        beside(s, w, p);
        raw.p.push(p.x, y + h + up, p.z);
        raw.n.push(-p.tz * nw, ny, p.tx * nw);
        raw.g.push(s, run + g);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2;
      raw.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    run += l;
  }
  return k.emit(raw, o);
}
