// The two rivers in winter, in numbers: where the current keeps the water open, how the ice broke along it, which plates came off and
// drift away, and two textures that remember every crack.
import {
  BufferGeometry,
  BufferAttribute,
  DataTexture,
  RGBAFormat,
  UnsignedByteType,
  LinearFilter,
  LinearMipmapLinearFilter,
  ClampToEdgeWrapping,
} from 'three';
import { WATER, GROUND_R, ANCHORS } from '../../../core/layout.js';
import { BOW_LINE, ELBOW_LINE, riverField } from '../../../core/heightfield.js';
import { rng, noise3, clamp, lerp, smoothstep } from '../../../core/random.js';
import { delaunay } from '../ground/delaunay.js';

const { sin, cos, hypot, PI, min, max, abs, floor, sqrt } = Math,
  TAU = PI * 2;
export const DRAFT = 0.014; // the ice stands this much above the water
/** The plates that drift are modelled round the middle of the world, this far down, and only the shader (river/water.js) brings them to the river. Whoever reads the mesh as it stands,
 *  the plan from above and the field of the camera, would otherwise find them in the middle of the Dome. */
export const HOLD = 9;
/** Rectangle covered by the crack textures and by the lines of the skates. */
export const BOX = { x: -9.75, z: 2.65, w: 19.5, d: 6.9 };
export const CRACK_RANGE = 0.12; // distance to a crack stored as 1.0
export const WAY = 0.03; // reach of the exact way to it
const WIDE = 2048; // of the texture of the cracks, in texels; that of the plates has half as many
export const TEXEL = BOX.w / WIDE;
/** Where the ice froze without wind and without snow, on the shelf under the bench: one can look through it. */
export const WINDOW = { x: 2.42, z: 7.1, rx: 0.44, rz: 0.27 };
const SHORE = 0.15; // riverField() at the waterline
const RIM = GROUND_R - 0.02; // the river ends at the glass
/** Points along the open water, for whatever drifts with it. */
export const STREAM = 22;

/** The place nearest to (x, z) on a river: s along it, w across (> 0 to the right of the flow, for the Bow the side of the Dome), half its width there, tx, tz the way it flows. */
export function nearest(line, x, z, out = {}) {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i],
      b = line[i + 1],
      vx = b.x - a.x,
      vz = b.z - a.z,
      t = clamp(((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)),
      px = x - a.x - vx * t,
      pz = z - a.z - vz * t,
      d = px * px + pz * pz;
    if (d < best) {
      best = d;
      out.tx = lerp(a.tx, b.tx, t);
      out.tz = lerp(a.tz, b.tz, t);
      out.s = lerp(a.s, b.s, t);
      out.half = lerp(a.half, b.half, t);
      out.w = sqrt(d) * (pz * out.tx - px * out.tz < 0 ? -1 : 1);
    }
  }
  return out;
}

const q = {};
/** Below 0 where the water stays open: all of the meeting of the rivers but a shelf along the banks, the mouth of the Elbow, a tongue up the Bow, and the run out under the bridge. */
function openness(x, z) {
  const f = riverField(x, z),
    r = hypot(x, z);
  if (f > SHORE || r > RIM) return max(f, (r - RIM) * 4 + SHORE, 0.01);
  nearest(BOW_LINE, x, z, q);
  const dome = smoothstep(-0.25, 0.25, q.w),
    n = noise3(x * 0.9 + 3, 6.1, z * 0.9) - 0.5;
  // the shelf is slim on the side of the Dome, which has to fit into the water, and wide where the window is
  let shelf = lerp(0.13, 0.05, dome) + 0.13 * n;
  shelf += 0.62 * smoothstep(2.1, 1.05, hypot((x - WINDOW.x) / WINDOW.rx, (z - WINDOW.z) / WINDOW.rz)) * (1 - dome);
  shelf += 1.3 * smoothstep(3.1, 6.1, x); // the tongue up the Bow
  shelf += 1.0 * smoothstep(-2.7, -4.5, x) * smoothstep(7.4, 6.9, z); // the mouth of the Elbow
  shelf += 0.26 * smoothstep(7.4, 8.4, z); // the run under the bridge
  return max(f + shelf, r - RIM);
}

/** The line where openness() is 0, as one closed loop with the water on its left. */
function contour() {
  const S = 0.045,
    X0 = -5.2,
    Z0 = 5.1,
    NX = 262,
    NZ = 92,
    f = new Float32Array((NX + 1) * (NZ + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) f[j * (NX + 1) + i] = openness(X0 + i * S, Z0 + j * S);
  const next = new Map(),
    at = new Map();
  // a crossing on the edge from corner a to corner b
  const cross = (i, j, k, l) => {
    const a = f[j * (NX + 1) + i],
      b = f[l * (NX + 1) + k],
      t = a / (a - b),
      key = `${min(i, k)},${min(j, l)},${i === k ? 1 : 0}`;
    at.set(key, [X0 + lerp(i, k, t) * S, Z0 + lerp(j, l, t) * S]);
    return key;
  };
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const c = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ],
        w = c.map(([u, v]) => f[v * (NX + 1) + u] < 0),
        out = [],
        into = [];
      for (let e = 0; e < 4; e++) {
        const n = (e + 1) % 4;
        if (w[e] === w[n]) continue;
        (w[e] ? out : into).push(cross(...c[e], ...c[n]));
      }
      for (let e = 0; e < out.length; e++) next.set(out[e], into[e]);
    }
  let best = [];
  while (next.size) {
    const loop = [];
    let k = next.keys().next().value;
    while (next.has(k)) {
      loop.push(at.get(k));
      const n = next.get(k);
      next.delete(k);
      k = n;
    }
    if (loop.length > best.length) best = loop;
  }
  return best;
}

/** Ice breaks along straight lines: knots at uneven distances on the contour, a little off it, and chords between them. */
function broken(loop) {
  const r = rng('ice-edge'),
    n = loop.length,
    run = [0];
  for (let i = 0; i < n; i++) run.push(run[i] + hypot(loop[(i + 1) % n][0] - loop[i][0], loop[(i + 1) % n][1] - loop[i][1]));
  const L = run[n],
    knots = [];
  let i = 0;
  for (let s = 0; s < L - 0.09; s += r() < 0.2 ? r.range(0.34, 0.6) : r.range(0.09, 0.34)) {
    while (run[i + 1] < s) i++;
    const a = loop[i],
      b = loop[(i + 1) % n],
      t = (s - run[i]) / (run[i + 1] - run[i] || 1),
      x = lerp(a[0], b[0], t),
      z = lerp(a[1], b[1], t),
      l = run[i + 1] - run[i] || 1,
      off = hypot(x, z) > RIM - 0.12 ? 0 : r.range(-0.035, 0.05);
    knots.push([x + ((b[1] - a[1]) / l) * off, z - ((b[0] - a[0]) / l) * off]);
  }
  const pts = [];
  knots.forEach((a, k) => {
    const b = knots[(k + 1) % knots.length],
      m = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.07);
    for (let j = 0; j < m; j++) pts.push([lerp(a[0], b[0], j / m), lerp(a[1], b[1], j / m)]);
  });
  return pts;
}

export function makeIce() {
  const edge = broken(contour()),
    n = edge.length;
  // which side is the water on? The way round decides
  let area = 0;
  for (let i = 0; i < n; i++) area += edge[i][0] * edge[(i + 1) % n][1] - edge[(i + 1) % n][0] * edge[i][1];
  if (area < 0) edge.reverse();
  /** Over open water? */
  const isOpen = (x, z) => {
    let yes = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, az] = edge[i],
        [bx, bz] = edge[j];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) yes = !yes;
    }
    return yes;
  };
  /** < 0 over open water, > 0 on the ice: distance to the broken edge. */
  const toEdge = (x, z) => {
    let best = 1e9;
    for (let i = 0; i < n; i++) {
      const [ax, az] = edge[i],
        [bx, bz] = edge[(i + 1) % n],
        vx = bx - ax,
        vz = bz - az,
        t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)),
        d = (x - ax - vx * t) ** 2 + (z - az - vz * t) ** 2;
      if (d < best) best = d;
    }
    return sqrt(best) * (isOpen(x, z) ? -1 : 1);
  };
  const water = { inset: (i) => [-(edge[(i + 1) % n][1] - edge[(i + n - 1) % n][1]), edge[(i + 1) % n][0] - edge[(i + n - 1) % n][0]] };
  const inward = edge.map((_, i) => {
    const [x, z] = water.inset(i),
      l = hypot(x, z) || 1;
    return [x / l, z / l];
  });
  // the stream: the middle of the open water with the room to both sides, from the tip of the tongue to the glass
  const from = BOW_LINE.findIndex((p) => isOpen(p.x, p.z)),
    to = BOW_LINE.findLastIndex((p) => isOpen(p.x, p.z) && hypot(p.x, p.z) < RIM - 0.14),
    stream = [];
  for (let k = 0; k < STREAM; k++) {
    const f = lerp(from - 0.6, to, k / (STREAM - 1)),
      i = clamp(floor(f), 0, BOW_LINE.length - 2),
      a = BOW_LINE[i],
      b = BOW_LINE[i + 1],
      u = clamp(f - i),
      x = lerp(a.x, b.x, u),
      z = lerp(a.z, b.z, u),
      side = (dir) => {
        let w = 0;
        while (w < 1.1 && isOpen(x - a.tz * (w + 0.03) * dir, z + a.tx * (w + 0.03) * dir)) w += 0.03;
        return w;
      },
      l = side(-1),
      r = side(1),
      m = (r - l) / 2;
    stream.push([x - a.tz * m, z + a.tx * m, max(0, (l + r) / 2 - 0.02)]);
  }
  return {
    edge,
    inward,
    isOpen,
    toEdge,
    stream,
    /** > 0 on the river: distance to the waterline, or nearly */
    toShore: (x, z) => SHORE - riverField(x, z),
    /** Around everything that mirrors: the open water and a little ice. */
    outline: edge.map(([x, z], i) => [x - inward[i][0] * 0.16, z - inward[i][1] * 0.16]).filter((_, i) => i % 5 === 0),
  };
}

/**
 * One mesh for ice, water, the broken edge between them, the plates along it and those that drift.
 *   aL: kind (0 water, .5 broken edge, 1 ice), distance to open water, distance to the shore, tone (not .5: a loose plate)
 * bed(x, z): how high the ground lies below the river.
 *   aFlow: on the water the place along and across the river and the way it flows. On a plate that drifts: where in the stream it began, its lane, its turn, 10 or more.
 */
export async function riverGeometry(ice, breathe, bed) {
  const pos = [],
    nor = [],
    at = [],
    flow = [],
    idx = [],
    r = rng('floes'),
    b = (x) => clamp(x) * 255,
    o = {},
    still = [0, 0, 0, 0];
  const put = (x, y, z, n, k, e, s, t, f = still) => {
    pos.push(x, y, z);
    nor.push(...n);
    at.push(b(k), b(e / 1.5), b(s / 1.5), b(t));
    flow.push(...f);
    return pos.length / 3 - 1;
  };
  const up = [0, 1, 0],
    { edge, inward, isOpen, toEdge, toShore } = ice,
    N = edge.length;

  // the points of the sheet: the broken edge itself, then a loose grid, closer where there is an edge or a bank to follow
  const xs = [],
    zs = [];
  for (const [x, z] of edge) {
    xs.push(x);
    zs.push(z);
  }
  const grid = (c, want) => {
    const w = Math.ceil(BOX.w / c),
      h = Math.ceil((BOX.d + 0.4) / c);
    for (let j = 0; j < h; j++)
      for (let k = 0; k < w; k++) {
        const i = j % 2 ? w - 1 - k : k,
          x = BOX.x + (i + 0.5 + r.range(-0.28, 0.28)) * c,
          z = BOX.z + (j + 0.5 + r.range(-0.28, 0.28)) * c,
          f = riverField(x, z);
        if (f > 0.5 || hypot(x, z) > RIM - 0.02 || !want(f)) continue;
        if (x > -5.4 && x < 7 && abs(toEdge(x, z)) < 0.055) continue;
        xs.push(x);
        zs.push(z);
      }
  };
  grid(0.17, (f) => f > -0.12);
  await breathe();
  grid(0.23, (f) => f <= -0.12);
  // where the river goes under the glass
  for (let a = -PI / 2; a < PI / 2; a += 0.018) {
    const x = sin(a) * RIM,
      z = cos(a) * RIM;
    if (riverField(x, z) < 0.5 && abs(toEdge(x, z)) > 0.04) {
      xs.push(x);
      zs.push(z);
    }
  }
  await breathe();
  const T = delaunay(xs, zs);
  await breathe();
  const onIce = new Int32Array(xs.length).fill(-1),
    onWater = new Int32Array(xs.length).fill(-1),
    field = xs.map((x, i) => riverField(x, zs[i]));
  const iceAt = (i) => {
    if (onIce[i] < 0)
      onIce[i] = put(xs[i], WATER, zs[i], up, 1, i < N ? 0 : max(0, toEdge(xs[i], zs[i])), max(0, toShore(xs[i], zs[i])), 0.5);
    return onIce[i];
  };
  const waterAt = (i) => {
    if (onWater[i] < 0) {
      const [x, z] = i < N ? [xs[i] - inward[i][0] * 0.014, zs[i] - inward[i][1] * 0.014] : [xs[i], zs[i]]; // it reaches a little under the ice
      nearest(BOW_LINE, x, z, o);
      onWater[i] = put(x, WATER - DRAFT, z, up, 0, i < N ? 0 : max(0, -toEdge(x, z)), max(0, toShore(x, z)), 0.5, [o.s, o.w, o.tx, o.tz]);
    }
    return onWater[i];
  };
  for (let t = 0; t < T.length; t += 3) {
    const [A, B, C] = [T[t], T[t + 1], T[t + 2]],
      x = (xs[A] + xs[B] + xs[C]) / 3,
      z = (zs[A] + zs[B] + zs[C]) / 3;
    if (min(field[A], field[B], field[C]) > 0.24 || max(field[A], field[B], field[C]) > 0.62 || riverField(x, z) > 0.42) continue;
    const f = isOpen(x, z) ? waterAt : iceAt;
    idx.push(f(A), f(C), f(B));
    if (t % 900 === 0) await breathe();
  }
  // the broken edge
  let wall = -1;
  for (let i = 0; i <= N; i++) {
    const [x, z] = edge[i % N],
      [nx, nz] = inward[i % N],
      a = put(x, WATER, z, [nx, 0.25, nz], 0.5, 0, 1, 0.5);
    put(x - nx * 0.004, WATER - DRAFT - 0.02, z - nz * 0.004, [nx, 0.25, nz], 0.5, 0, 1, 0.5);
    if (wall >= 0 && hypot(x, z) < RIM - 0.03) idx.push(wall, wall + 1, a + 1, wall, a + 1, a);
    wall = a;
  }

  // where the glass cuts through a river one looks into it: ice above, dim water below, down to the bed
  let cut = -1,
    was = -9;
  for (let a = -PI * 0.75; a < PI * 0.75; a += 0.012) {
    const x = sin(a) * (RIM + 0.012),
      z = cos(a) * (RIM + 0.012);
    if (riverField(x, z) > SHORE + 0.05) continue;
    const n = [sin(a), 0, cos(a)],
      y = isOpen(sin(a) * (RIM - 0.05), cos(a) * (RIM - 0.05)) ? WATER - DRAFT : WATER,
      c = put(x, y, z, n, 0.5, 0, 1, 0.5);
    put(x, WATER - 0.037, z, n, 0.5, 0, 1, 0.5);
    put(x, bed(x, z) - 0.03, z, n, 0.5, 0, 1, 0.5);
    if (a - was < 0.02) for (const k of [0, 1]) idx.push(cut + k, cut + k + 1, c + k + 1, cut + k, c + k + 1, c + k);
    cut = c;
    was = a;
  }

  // plates: puzzle pieces that broke off along the edge and drifted a hand's breadth, then loose shards between them
  /** pts: corners, the water's side counter-clockwise from above or not. drift: { t, lane, turn } for one that goes with the stream; its corners are then given round its own middle. */
  const floe = (pts, tone, lift, drift = null) => {
    let cx = 0,
      cz = 0,
      turn = 0;
    pts.forEach((p, i) => {
      const n = pts[(i + 1) % pts.length];
      cx += p[0] / pts.length;
      cz += p[1] / pts.length;
      turn += p[0] * n[1] - n[0] * p[1];
    });
    if (turn > 0) pts.reverse();
    const tx = r.range(-0.02, 0.02),
      tz = r.range(-0.02, 0.02),
      y0 = drift ? -HOLD : WATER - DRAFT,
      y = (x, z) => y0 + lift + (x - cx) * tx + (z - cz) * tz,
      e = 0.1 + tone * 0.5,
      h = 0.25 + tone * 0.6,
      f = drift ? [drift.t, drift.lane, drift.turn, 10 + tone] : still;
    const mid = put(cx, y(cx, cz), cz, up, 1, e, h, 0.04 + tone * 0.9, f),
      base = pos.length / 3;
    for (const [x, z] of pts) put(x, y(x, z), z, up, 1, e, h, 0.04 + tone * 0.9, f);
    pts.forEach((_, k) => idx.push(mid, base + k, base + ((k + 1) % pts.length)));
    const side = pos.length / 3;
    for (const [x, z] of pts) {
      const l = hypot(x - cx, z - cz) || 1,
        m = [(x - cx) / l, 0.3, (z - cz) / l];
      put(x, y(x, z), z, m, 0.5, 0, 0.6, tone, f);
      put(lerp(x, cx, 0.05), y0 - 0.02, lerp(z, cz, 0.05), m, 0.5, 0, 0.6, tone, f);
    }
    pts.forEach((_, k) => {
      const u = side + k * 2,
        v = side + ((k + 1) % pts.length) * 2;
      idx.push(u, u + 1, v + 1, u, v + 1, v);
    });
  };
  const run = [0];
  for (let i = 0; i < N; i++) run.push(run[i] + hypot(edge[(i + 1) % N][0] - edge[i][0], edge[(i + 1) % N][1] - edge[i][1]));
  const L = run[N];
  /** A point `in_` from the broken edge over the water, s along it. */
  const off = (s, in_) => {
    s = ((s % L) + L) % L;
    let lo = 0,
      hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (run[m] <= s) lo = m;
      else hi = m;
    }
    const t = (s - run[lo]) / (run[lo + 1] - run[lo] || 1),
      a = edge[lo],
      c = edge[(lo + 1) % N],
      n = inward[lo],
      m = inward[(lo + 1) % N];
    return [lerp(a[0], c[0], t) + lerp(n[0], m[0], t) * in_, lerp(a[1], c[1], t) + lerp(n[1], m[1], t) * in_];
  };
  const turned = (pts, turn, dx, dz) => {
    let cx = 0,
      cz = 0;
    for (const p of pts) {
      cx += p[0] / pts.length;
      cz += p[1] / pts.length;
    }
    const c = cos(turn),
      n = sin(turn);
    return pts.map(([x, z]) => [cx + (x - cx) * c - (z - cz) * n + dx, cz + (x - cx) * n + (z - cz) * c + dz]);
  };
  const taken = [];
  for (let s = 0.1; s < L - 0.2;) {
    const big = r(),
      da = 0.1 + 0.3 * big * big + 0.07 * r(),
      dep = 0.06 + 0.24 * big * r.range(0.5, 1),
      gap = 0.012 + 0.045 * r() * r(),
      [mx, mz] = off(s + da / 2, dep),
      dome = nearest(BOW_LINE, mx, mz, o).w > 0 && mx > -2.4 && mx < 2.2; // where the Dome stands in the water it stays clear
    if (r() < (dome ? 0.22 : 0.55) && hypot(mx, mz) < RIM - 0.3) {
      const pts = [],
        P = (t, i) => pts.push(off(t, i)),
        k = 2 + (da > 0.24 ? 1 : 0);
      for (let i = 0; i <= k; i++) P(s + (da * i) / k, gap);
      if (big > 0.35) P(s + da * r.range(0.78, 1.0), gap + dep * r.range(0.35, 0.65));
      P(s + da * r.range(0.45, 0.75), gap + dep * r.range(0.8, 1.05));
      if (big > 0.2) P(s + da * r.range(0.02, 0.25), gap + dep * r.range(0.55, 0.9));
      const away = r() * r() * (dome ? 0.04 : 0.13),
        e = off(s + da / 2, 1),
        g = off(s + da / 2, 0),
        piece = turned(pts, r.range(-0.22, 0.22) * (0.25 + away * 5), (e[0] - g[0]) * away, (e[1] - g[1]) * away);
      if (piece.every(([x, z]) => toEdge(x, z) < 0.004)) {
        floe(piece, r(), 0.003 + r() * 0.008);
        taken.push([s + da / 2, away + gap + dep]);
      }
    }
    s += da + r.range(0.03, 0.16) + (r() < 0.2 ? r.range(0.15, 0.6) : 0);
  }
  for (let i = 0; i < 34; i++) {
    const s = r() * L,
      size = 0.012 + 0.04 * r() ** 2,
      hold = taken.reduce((m, t) => (abs(((t[0] - s + L * 1.5) % L) - L / 2) < 0.3 ? max(m, t[1]) : m), 0),
      [cx, cz] = off(s, hold + size + 0.02 + r() * r() * 0.24),
      n = r.int(3, 5),
      turn = r() * TAU,
      pts = [];
    if (toEdge(cx, cz) > -size - 0.01 || hypot(cx, cz) > RIM - 0.1) continue;
    for (let k = 0; k < n; k++) {
      const a = turn + ((k + r.range(-0.3, 0.3)) / n) * TAU,
        l = size * r.range(0.5, 1.2);
      pts.push([cx + sin(a) * l, cz + cos(a) * l]);
    }
    floe(pts, r(), 0.002 + r() * 0.004);
  }
  // and those that go with the current, in lanes, so that none ever runs into another
  const lanes = [-0.86, 0.72, -0.55, 0.9, -0.92, 0.35, -0.7, 0.84, -0.2, -0.9, 0.6, -0.78, 0.93, -0.45, -0.95, 0.8];
  lanes.forEach((lane, i) => {
    const size = 0.035 + 0.085 * r() ** 1.6 * (abs(lane) > 0.5 ? 1 : 0.7),
      n = r.int(5, 7),
      long = r.range(1, 1.5),
      pts = [];
    for (let k = 0; k < n; k++) {
      const a = ((k + r.range(-0.28, 0.28)) / n) * TAU,
        l = size * r.range(0.8, 1.15);
      pts.push([sin(a) * l * long, cos(a) * l]);
    }
    floe(pts, r(), 0.003 + r() * 0.006, { t: (i + r.range(-0.25, 0.25)) / lanes.length, lane, turn: r() * TAU });
  });

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aL', new BufferAttribute(new Uint8Array(at), 4, true));
  g.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 4));
  g.setIndex(new BufferAttribute(pos.length / 3 < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), 1));
  g.computeBoundingSphere();
  g.name = 'river';
  return g;
}

/** A crack that comes alongside an older one ends in it, as cracks do. (Two of them closer together than `gap` would be more than the texture can hold.) */
function meet(segs, gap) {
  const kept = [];
  for (const q of segs) {
    const [ax, az, bx, bz] = q,
      mx = (ax + bx) / 2,
      mz = (az + bz) / 2,
      l = hypot(bx - ax, bz - az);
    let at = null;
    for (const [cx, cz, dx, dz] of kept) {
      const vx = dx - cx,
        vz = dz - cz,
        k = hypot(vx, vz);
      if (abs(mx - cx) + abs(mz - cz) > k + l + gap) continue;
      if ((dx === ax && dz === az) || (cx === ax && cz === az)) continue; // the piece before it, or the crack it branches from
      if (abs((bx - ax) * vz - (bz - az) * vx) > 0.4 * l * k) continue; // they cross: that is well to see
      const t = clamp(((mx - cx) * vx + (mz - cz) * vz) / (k * k)),
        px = cx + vx * t,
        pz = cz + vz * t;
      if (hypot(px - mx, pz - mz) < gap) {
        at = [px, pz];
        break;
      }
    }
    if (!at) kept.push(q);
    else if (kept.length && kept[kept.length - 1][2] === ax && kept[kept.length - 1][3] === az) kept.push([ax, az, at[0], at[1]]);
  }
  return kept;
}

/**
 * Two textures over BOX.
 *   crack: rg the way to the nearest crack (so a line stays sharp at any zoom), b distance to it, a 1 where the river stayed open longest and froze last
 *   plate: rg the way to the nearest seam between plates, b distance to it, a tone of the plate
 */
export async function iceTextures(ice, breathe) {
  const W = WIDE,
    H = Math.round((W * BOX.d) / BOX.w),
    px = TEXEL,
    r = rng('cracks'),
    segs = [],
    out = new Uint8Array(W * H * 4).fill(255),
    near = new Float32Array(W * H).fill(9),
    wayX = new Float32Array(W * H),
    wayZ = new Float32Array(W * H);
  const onIce = (x, z) => riverField(x, z) < SHORE + 0.03 && openness(x, z) > -0.02 && hypot(x, z) < RIM + 0.1;
  const crack = (x, z, dir, len, bend, depth) => {
    let turn = r.range(-1, 1) * bend;
    while (len > 0) {
      const l = r.range(0.05, 0.17),
        nx = x + sin(dir) * l,
        nz = z + cos(dir) * l;
      if (!onIce(nx, nz)) return;
      segs.push([x, z, nx, nz]);
      x = nx;
      z = nz;
      len -= l;
      turn = turn * 0.7 + r.range(-1, 1) * bend;
      dir += turn;
      if (depth < 3 && r() < 0.17) crack(x, z, dir + r.sign() * r.range(0.4, 1.0), len * r.range(0.25, 0.7), bend * 1.25, depth + 1);
    }
  };
  for (const [line, many] of [
    [BOW_LINE, 46],
    [ELBOW_LINE, 30],
  ])
    for (let i = 0; i < many; i++) {
      const p = line[r.int(0, line.length - 1)],
        w = r.range(-0.95, 0.95) * p.half,
        along = r() < 0.55; // most run with the river, where the ice hangs on the bank and the water below it falls
      crack(
        p.x - p.tz * w,
        p.z + p.tx * w,
        along ? Math.atan2(p.tx, p.tz) + (r() < 0.5 ? PI : 0) : r() * TAU,
        r.range(0.5, 2.6),
        along ? 0.09 : 0.16,
        0,
      );
    }
  // the hull of the boat holds the ice: it broke around it
  const bt = ANCHORS.boat;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + r.range(-0.2, 0.2);
    crack(bt.x + sin(a) * 0.16, bt.z + cos(a) * 0.16, a, r.range(0.35, 0.95), 0.12, 1);
  }
  await breathe();
  const lines = meet(segs, 3 * px);
  await breathe();
  for (let s = 0; s < lines.length; s++) {
    const [ax, az, bx, bz] = lines[s],
      R = CRACK_RANGE + 0.02,
      vx = bx - ax,
      vz = bz - az,
      l2 = vx * vx + vz * vz;
    const i0 = max(0, floor((min(ax, bx) - R - BOX.x) / px)),
      i1 = min(W - 1, floor((max(ax, bx) + R - BOX.x) / px)),
      j0 = max(0, floor((min(az, bz) - R - BOX.z) / px)),
      j1 = min(H - 1, floor((max(az, bz) + R - BOX.z) / px));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = BOX.x + (i + 0.5) * px - ax,
          z = BOX.z + (j + 0.5) * px - az,
          t = clamp((x * vx + z * vz) / l2),
          ex = vx * t - x,
          ez = vz * t - z,
          e = sqrt(ex * ex + ez * ez),
          k = j * W + i;
        if (e < near[k]) {
          near[k] = e;
          wayX[k] = ex;
          wayZ[k] = ez;
        }
      }
    if ((s & 63) === 63) await breathe();
  }
  // the middle of the river froze last: how far a place is from it, on a coarse net, for the noise is laid over it below
  const C = 0.1,
    cw = Math.ceil(BOX.w / C) + 1,
    ch = Math.ceil(BOX.d / C) + 1,
    mid = new Float32Array(cw * ch).fill(9),
    o = {};
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      const x = BOX.x + i * C,
        z = BOX.z + j * C;
      if (riverField(x, z) > 0.6) continue;
      const bow = nearest(BOW_LINE, x, z, o),
        a = abs(bow.w) + 0.62 * smoothstep(4.2, 9.4, x) + (x < 3.2 ? 9 : 0),
        elbow = nearest(ELBOW_LINE, x, z, o),
        c = abs(elbow.w) + 0.4 * smoothstep(-3.6, -7.4, x) + (x > -2.6 ? 9 : 0);
      mid[j * cw + i] = min(a, c);
    }
    if ((j & 15) === 15) await breathe();
  }
  const sb = (x) => Math.round(clamp(x / WAY, -1, 1) * 127 + 128);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i,
        c = k * 4;
      out[c] = sb(wayX[k]);
      out[c + 1] = sb(wayZ[k]);
      out[c + 2] = clamp(near[k] / CRACK_RANGE) * 255;
      out[c + 3] = 0;
      const u = ((i + 0.5) * px) / C,
        v = ((j + 0.5) * px) / C,
        a = floor(u),
        b = min(ch - 2, floor(v)),
        n = b * cw + a,
        d = lerp(lerp(mid[n], mid[n + 1], u - a), lerp(mid[n + cw], mid[n + cw + 1], u - a), v - b);
      if (d > 0.42) continue;
      const X = (i + 0.5) * px + BOX.x,
        Z = (j + 0.5) * px + BOX.z,
        wide = 0.04 + 0.26 * noise3(X * 1.1, 4, Z * 1.1);
      out[c + 3] =
        (1 -
          smoothstep(wide - 0.014, wide + 0.014, d + 0.035 * (noise3(X * 9, 2, Z * 9) - 0.5) + 0.02 * (noise3(X * 27, 5, Z * 27) - 0.5))) *
        255;
    }
    if ((j & 15) === 15) await breathe();
  }
  // plates: ice that broke in the current while it was thin, and set again
  const M = W >> 1,
    K = H >> 1,
    py = px * 2,
    plates = new Uint8Array(M * K * 4).fill(128),
    G = 0.36,
    gx = Math.ceil(BOX.w / G) + 2,
    gz = Math.ceil(BOX.d / G) + 2,
    sx = [],
    sz = [],
    tone = [];
  for (let i = 0; i < gx * gz; i++) {
    sx.push(((i % gx) - 1 + r.range(0.04, 0.96)) * G);
    sz.push((floor(i / gx) - 1 + r.range(0.04, 0.96)) * G);
    tone.push(r());
  }
  for (let j = 0; j < K; j++) {
    for (let i = 0; i < M; i++) {
      const x = (i + 0.5) * py,
        z = (j + 0.5) * py,
        k = (j * M + i) * 4;
      if (riverField(x + BOX.x, z + BOX.z) > 0.5) continue;
      const wx = x + (noise3(x * 5, 1, z * 5) - 0.5) * 0.06,
        wz = z + (noise3(x * 5, 9, z * 5) - 0.5) * 0.06,
        ci = floor(wx / G) + 1,
        cj = floor(wz / G) + 1;
      let d1 = 9,
        d2 = 9,
        a = 0,
        b2 = 0;
      for (let v = max(0, cj - 1); v <= min(gz - 1, cj + 1); v++)
        for (let u = max(0, ci - 1); u <= min(gx - 1, ci + 1); u++) {
          const e = v * gx + u,
            d = (sx[e] - wx) ** 2 + (sz[e] - wz) ** 2;
          if (d < d1) {
            d2 = d1;
            b2 = a;
            d1 = d;
            a = e;
          } else if (d < d2) {
            d2 = d;
            b2 = e;
          }
        }
      const nx = sx[b2] - sx[a],
        nz = sz[b2] - sz[a],
        l = hypot(nx, nz) + 1e-6,
        gap = (d2 - d1) / (2 * l);
      plates[k] = sb((nx / l) * gap);
      plates[k + 1] = sb((nz / l) * gap);
      plates[k + 2] = clamp(gap / CRACK_RANGE) * 255;
      plates[k + 3] = tone[a] * 255;
    }
    if ((j & 15) === 15) await breathe();
  }
  const tex = (data, w, h, name) => {
    const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    t.name = name;
    return t;
  };
  return { crack: tex(out, W, H, 'ice-cracks'), plate: tex(plates, M, K, 'ice-plates') };
}
