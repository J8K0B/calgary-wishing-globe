// The macro shape of the land, analytic and cheap. Everything that stands on the ground asks terrain.heightAt(x, z).
// The mountains' own module refines them with erosion (terrain.setPeaks).
import { Vector3 } from 'three';
import { GROUND, DOME, DOWNTOWN, RING, BOW, ELBOW, ROCKIES, ANCHORS, WAY, R_IN } from './layout.js';
import { clamp, smoothstep, fbm3, noise3, lerp } from './random.js';

const { sqrt, max, min, abs, atan2, sin, cos, hypot } = Math;
const dist = (x, z, a) => sqrt((x - a.x) * (x - a.x) + (z - a.z) * (z - a.z));

// ---- the rivers ---------------------------------------------------------------------------------
/** A centre line as a smooth curve: points { x, z, half } evenly set, with the direction of the flow (tx, tz). */
function flow(pts, n = 72) {
  const at = (i) => pts[clamp(i, 0, pts.length - 1)],
    raw = [];
  for (let k = 0; k <= n * 4; k++) {
    const f = (k / (n * 4)) * (pts.length - 1),
      i = min(pts.length - 2, Math.floor(f)),
      t = f - i,
      [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    raw.push(
      [0, 1, 2].map(
        (j) =>
          0.5 *
          (2 * b[j] +
            (c[j] - a[j]) * t +
            (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
            (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t),
      ),
    );
  }
  const run = [0];
  for (let k = 1; k < raw.length; k++) run.push(run[k - 1] + hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1]));
  const out = [];
  for (let k = 0, j = 0; k <= n; k++) {
    const s = (k / n) * run[run.length - 1];
    while (j < run.length - 2 && run[j + 1] < s) j++;
    const u = clamp((s - run[j]) / (run[j + 1] - run[j] || 1));
    out.push({ x: lerp(raw[j][0], raw[j + 1][0], u), z: lerp(raw[j][1], raw[j + 1][1], u), half: lerp(raw[j][2], raw[j + 1][2], u), s });
  }
  out.forEach((p, k) => {
    const a = out[max(0, k - 1)],
      b = out[min(n, k + 1)],
      l = hypot(b.x - a.x, b.z - a.z);
    p.tx = (b.x - a.x) / l;
    p.tz = (b.z - a.z) / l;
  });
  return out;
}
export const BOW_LINE = flow(BOW);
export const ELBOW_LINE = flow(ELBOW, 48);
/** A place in the river, for whatever drifts, swims or skates there: t 0..1 with the flow, w -1..1 from bank to bank (w > 0: to the right of the flow). */
export function alongRiver(t, w = 0, line = BOW_LINE, out = {}) {
  const f = clamp(t) * (line.length - 1),
    i = min(line.length - 2, Math.floor(f)),
    u = f - i,
    a = line[i],
    b = line[i + 1];
  const half = lerp(a.half, b.half, u);
  out.tx = lerp(a.tx, b.tx, u);
  out.tz = lerp(a.tz, b.tz, u);
  out.half = half;
  out.x = lerp(a.x, b.x, u) - out.tz * w * half;
  out.z = lerp(a.z, b.z, u) + out.tx * w * half;
  return out;
}
/** Signed distance to a band whose width changes. */
function band(line, x, z) {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i],
      b = line[i + 1],
      vx = b.x - a.x,
      vz = b.z - a.z,
      t = clamp(((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)),
      px = x - a.x - vx * t,
      pz = z - a.z - vz * t,
      d = sqrt(px * px + pz * pz) - lerp(a.half, b.half, t);
    if (d < best) best = d;
  }
  return best;
}
// The smooth part of the field is worked out once on a grid, for everybody asks for it all the time.
const G = { x: -10, z: 1.6, step: 0.05, w: 401, d: 171, f: null };
function survey() {
  G.f = new Float32Array(G.w * G.d);
  for (let j = 0; j < G.d; j++)
    for (let i = 0; i < G.w; i++) {
      const x = G.x + i * G.step,
        z = G.z + j * G.step,
        a = band(BOW_LINE, x, z),
        b = band(ELBOW_LINE, x, z),
        k = 0.55, // where the two meet the banks give way in a curve
        h = clamp(0.5 + (0.5 * (b - a)) / k);
      G.f[j * G.w + i] = lerp(b, a, h) - k * h * (1 - h) * 0.5;
    }
}
/** Signed distance-ish field of the rivers: < 0 in the water, > 0 on land, about world units near the shore. The waterline lies near +0.15. */
export function riverField(x, z) {
  if (z <= G.z || z >= G.z + (G.d - 1) * G.step - 1e-3 || abs(x) >= 9.99) return z < G.z ? 1.2 + G.z - z : 3;
  if (!G.f) survey();
  const u = (x - G.x) / G.step,
    v = (z - G.z) / G.step,
    i = u | 0,
    j = v | 0,
    s = u - i,
    t = v - j,
    o = j * G.w + i,
    { f, w } = G;
  const d = (f[o] * (1 - s) + f[o + 1] * s) * (1 - t) + (f[o + w] * (1 - s) + f[o + w + 1] * s) * t;
  // small coves and points, so that the waterline is never a smooth curve up close
  return d > -0.5 && d < 0.4
    ? d +
        (0.12 * (noise3(x * 1.55 + 3.1, 5.5, z * 1.55) - 0.5) + 0.05 * (noise3(x * 4.3, 8.5, z * 4.3 + 1.7) - 0.5)) *
          (d < 0 ? 1 + d / 0.5 : 1 - d / 0.4)
    : d;
}

// ---- the paved walk -----------------------------------------------------------------------------
/** Distance from (x, z) to the centreline of Olympic Way, and progress t along it (0 at the glass, 1 at the doors). */
export function wayField(x, z) {
  let best = 1e9,
    bt = 0;
  const n = WAY.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = WAY[i],
      [bx, bz] = WAY[i + 1];
    const vx = bx - ax,
      vz = bz - az;
    const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz));
    const px = x - ax - vx * t,
      pz = z - az - vz * t,
      d = px * px + pz * pz;
    if (d < best) {
      best = d;
      bt = (i + t) / n;
    }
  }
  return { d: sqrt(best), t: bt };
}
/** Distance to the middle of the building. Inside DOME.foot there is no ground: the floor of the arena lies lower. */
export const domeDistance = (x, z) => dist(x, z, DOME);

// ---- the land -----------------------------------------------------------------------------------
const bump = (d, r0, r1) => 1 - smoothstep(r0, r1, d);
/** Level places for what is built on them: [anchor, radius that is flat, radius at which the land takes over, height]. */
const LEVEL = [
  ['wheel', 0.85, 1.5, 0.06],
  ['midway', 0.95, 1.5, 0.07],
  ['rodeo', 1.1, 1.6, 0.05],
  ['camp', 0.7, 1.4, 0.16],
  ['barns', 0.8, 1.25, 0.07],
  ['station', 0.8, 1.3, 0.05],
  ['plaza88', 1.35, 1.9, 0.05],
  ['bears', 0.45, 0.9, 0.05],
  ['tower', 0.5, 1.0, 0.06],
];
const JUMP = { sx: sin(ANCHORS.jump.h), sz: cos(ANCHORS.jump.h), run: 2.9, h: 1.25 };

/** Land height above GROUND, without the mountains and without the bed of the river. */
export function landHeight(x, z) {
  const r = sqrt(x * x + z * z),
    dd = dist(x, z, DOME);
  let h = 0.16 * (fbm3(x * 0.32 + 9.1, 3.3, z * 0.32 + 2.7, 3) - 0.5) + 0.05 * (fbm3(x * 1.3, 7.7, z * 1.3, 3) - 0.5);
  // the foothills swell toward the mountains, and the ground banks up gently where it meets the glass
  h += 0.32 * smoothstep(5.4, 7.4, r) * smoothstep(0.05, 0.6, -z / max(r, 1)) + 0.2 * smoothstep(7.4, 9.2, r);
  // the hill the ski jump stands on falls away along its run
  if (x > 4.5 && z < 2.4) {
    const a = ANCHORS.jump,
      along = (x - a.x) * JUMP.sx + (z - a.z) * JUMP.sz,
      across = abs((x - a.x) * JUMP.sz - (z - a.z) * JUMP.sx);
    h += JUMP.h * (1 - smoothstep(-0.2, JUMP.run, along)) * bump(across, 0.35, 1.7) * smoothstep(-3.4, -0.4, along);
  }
  for (const [name, r0, r1, y] of LEVEL) {
    const d = dist(x, z, ANCHORS[name]);
    if (d < r1) h = lerp(h, y, bump(d, r0, r1));
  }
  // downtown stands on one level
  if (x > 0 && z < -2) {
    const a = atan2(x - DOME.x, DOME.z - z),
      { a0, a1, d0, d1 } = DOWNTOWN,
      out = max((a0 - a) * dd, (a - a1) * dd, d0 - dd, dd - d1);
    if (out < 0.6) h = lerp(h, 0.06, bump(out, 0, 0.6));
  }
  // the Dome, the road round it and the plaza
  let court = bump(dd, RING.r + RING.half + 0.12, RING.r + RING.half + 1.0);
  if (z > 1.5) court = max(court, bump(wayField(x, z).d, 0.6, 1.5), bump(hypot(max(0, abs(x + 1.2) - 3.1), z - 4.6), 0.6, 1.2));
  return court > 0 ? lerp(h, 0.04, court) : h;
}

// ---- the mountains ------------------------------------------------------------------------------
const PEAKS = ROCKIES.peaks.map((p) => ({ ...p, sa: sin(p.a), ca: cos(p.a), x: sin(p.a) * p.r, z: -cos(p.a) * p.r }));
/** The Rockies above GROUND before erosion: tilted slabs of rock side by side, lowest in the pass behind the Dome. 0 where there are none. */
export function peaksProfile(x, z) {
  const r = hypot(x, z);
  if (z > 1 || r < ROCKIES.inner - 0.05) return 0;
  const a = atan2(x, -z),
    { inner, crest, pass } = ROCKIES,
    ends = 1 - smoothstep(1.12, 1.46, abs(a));
  if (ends <= 0) return 0;
  const foot = clamp((r - inner) / (crest - inner)),
    behind = 1 - 0.35 * smoothstep(crest, 9.6, r);
  // the range between the peaks, with the pass cut into it
  const n = noise3(a * 5.2 + 7, 2.2, r * 0.9) - 0.5,
    gap = smoothstep(0.05, 0.34, abs(a - pass.a)),
    range = lerp(pass.h, 3.1 + 0.8 * n, gap);
  let h = range * foot ** 1.35 * behind;
  for (const p of PEAKS) {
    const dx = x - p.x,
      dz = z - p.z,
      t = dx * p.ca + dz * p.sa, //       along the range, > 0 to the right
      q = -(dx * p.sa - dz * p.ca), //    toward the city
      steep = 1 + p.lean * Math.sign(t) * 0.62;
    const e = (abs(t) * steep) / p.w + (q > 0 ? q / 1.75 : -q / 1.7) * 0.92,
      y = p.h * (1 - e * (0.8 + 0.2 * e));
    if (y > h - 0.5) {
      const k = 0.3,
        m = clamp(0.5 + (0.5 * (y - h)) / k);
      h = lerp(h, y, m) + k * m * (1 - m) * 0.4;
    }
  }
  // gullies run down from the crest
  const rib = abs(noise3(a * 17, 4.4, r * 0.55) - 0.5) * 2;
  h -= 0.34 * rib * smoothstep(0.2, 2.4, h);
  return max(0, h) * ends * smoothstep(0, 0.12, foot);
}

/** Terrain service. `heightAt` is used everywhere; it must stay fast and deterministic. */
export class Terrain {
  constructor() {
    this.peaks = null; // refined mountains: (x, z) => height above GROUND
    this.version = 0;
  }
  /** The mountains' module calls this once its eroded grid is ready. fn(x, z) returns their height above GROUND, 0 where there are none. */
  setPeaks(fn) {
    this.peaks = fn;
    this.version++;
  }
  /** Mountain contribution before blending with the land. */
  peaksAt(x, z) {
    return this.peaks ? this.peaks(x, z) : peaksProfile(x, z);
  }
  heightAt(x, z) {
    let h = landHeight(x, z);
    const f = z < 1 ? this.peaksAt(x, z) : 0;
    if (f > 0) {
      // smooth max: the mountains rise out of the land without a crease
      const k = 0.3,
        m = clamp(0.5 + (0.5 * (f - h)) / k);
      h = lerp(h, f, m) + k * m * (1 - m) * 0.5;
    }
    // the bed of the river
    const w = riverField(x, z);
    if (w < 0.55) h = lerp(-0.42, h, smoothstep(-0.55, 0.5, w));
    return GROUND + h;
  }
  normalAt(x, z, out = new Vector3(), e = 0.03) {
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }
  /** Is this ground point usable for scattering: inside the glass, off the river, off the paved walk, clear of the Dome and the road round it? */
  clear(x, z, { shore = 0.15, path = 0.4, edge = 0.35, dome = 0.12 } = {}) {
    if (dist(x, z, DOME) < RING.r + RING.half + dome || riverField(x, z) < shore) return false;
    const h = this.heightAt(x, z),
      rMax = Math.sqrt(Math.max(0, R_IN * R_IN - h * h)) - edge;
    return hypot(x, z) < rMax && wayField(x, z).d > path;
  }
}
