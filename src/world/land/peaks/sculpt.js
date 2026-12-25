// The Rockies as numbers: slabs of old sea floor, pushed up and tilted, then water, then frost. Pure arithmetic on typed arrays, no three.js. A generator, so
// it can run in a worker (carve.worker.js) or, where workers are not allowed, in slices on the page.
// All of this happens in a flatter country than the one in the glass: there the slopes are such as rock, scree and snow really lie at, and only the finished
// shape is drawn out to its height (TALL). Lengths along the range are world units; s = angle * RUN runs from left to right, r outward from the city.
import { ROCKIES } from '../../../core/layout.js';
import { rng, noise3, fbm3, clamp, lerp, smoothstep } from '../../../core/random.js';
import { NA, NR, R1, rowRadius, colAngle } from './grid.js';

const { abs, hypot, max, min, sqrt, exp } = Math;
export const TALL = 2.5;
export const RUN = ROCKIES.crest;

/** How steep each summit falls to its left and to its right, as seen from the city (rise over run in the glass). Rundle is one long ramp of three teeth; the Three Sisters are cut from one pattern. */
const CUT = [
  [0.5, 2.2],
  [0.5, 2.4],
  [0.5, 3.0], // Mount Rundle
  [1.5, 1.05],
  [1.0, 0.46], // and down into the pass
  [0.5, 1.2],
  [1.35, 2.7], // Hope
  [1.35, 2.7], // Charity
  [1.35, 2.7], // Faith
  [1.2, 0.85],
];
const PEAKS = ROCKIES.peaks.map((p, i) => ({
  s: p.a * RUN,
  r: p.r,
  H: p.h / TALL,
  left: CUT[i][0] / TALL,
  right: CUT[i][1] / TALL,
}));

/** Where the mountains begin, seen from the middle of the globe: farther back where downtown stands before them. */
const foot = (a) => lerp(ROCKIES.inner - 0.04, 7.14, smoothstep(0.02, 0.16, a) * smoothstep(1.02, 0.84, a));

/** The beds dip to the left, along Rundle's ramp; to the right they lie flatter. dip(s) is how high a bed stands there. Also in the shader (surface.js). */
export const DIP = { left: 0.2, right: 0.14, mid: -1.2, soft: 2.6 };
export function dip(s) {
  const { left, right, mid, soft } = DIP,
    u = (s - mid) / soft,
    // the integral of a slope that goes softly from `left` to `right`
    t = soft * 0.5 * (u + Math.log(2 * Math.cosh(clamp(u, -30, 30))));
  return left * (s - mid) + (right - left) * t;
}

/** The grid at one of three sizes: step 1 is full, 2 half, 4 a quarter. */
function level(step) {
  const na = NA / step,
    nr = NR / step,
    W = na + 1,
    r = new Float32Array(nr + 1),
    a = new Float32Array(W);
  for (let j = 0; j <= nr; j++) r[j] = rowRadius(j * step);
  for (let i = 0; i <= na; i++) a[i] = colAngle(i * step);
  return { step, na, nr, W, n: W * (nr + 1), r, a, da: a[1] - a[0], dr: r[1] - r[0] };
}

const smax = (a, b, k) => {
  const m = clamp(0.5 + (0.5 * (b - a)) / k);
  return lerp(a, b, m) + k * m * (1 - m) * 0.5;
};

/** The clean shape: tilted blocks side by side on one long ridge. No gullies yet. */
export function* shape(G) {
  const { nr, na, W, r, a } = G,
    h = new Float32Array(G.n);
  for (let i = 0; i <= na; i++) {
    if ((i & 63) === 63) yield;
    const A = a[i],
      ends = 1 - smoothstep(1.12, 1.44, abs(A));
    if (ends <= 0) continue;
    const s0 = A * RUN,
      F0 = foot(A),
      gap = smoothstep(0.04, 0.3, abs(A - ROCKIES.pass.a)),
      level = lerp(ROCKIES.pass.h - 0.12, 2.6 + 0.8 * (noise3(A * 5.2 + 7, 2.2, 0.4) - 0.4), gap) / TALL,
      spur = fbm3(A * 9.5 + 3, 1.7, 0.6, 3) - 0.5; // spurs come forward, bays go back
    for (let j = 0; j <= nr; j++) {
      const R = r[j],
        // nothing in nature runs along a ruler
        s = s0 + 0.2 * (noise3(s0 * 0.7 + 3, 5.1, R * 1.1) - 0.5) + 0.1 * (noise3(s0 * 1.9, 1.3, R * 2.3 + 6) - 0.5),
        d = R + 0.62 * spur * smoothstep(8.5, 7.6, R) + 0.16 * (noise3(s0 * 1.3 + 9, 3.7, R * 1.3) - 0.5);
      // the range between the summits
      const Rb = 8.62,
        inFront = clamp((d - F0) / (Rb - F0));
      let y = d < Rb ? level * inFront ** 1.32 : level * (1 - 0.42 * ((d - Rb) / (R1 - Rb)) ** 1.2);
      for (const p of PEAKS) {
        const t = s - p.s,
          c = p.H - (t < 0 ? -t * p.left : t * p.right);
        if (c < 0.3) continue;
        const Q = p.r - F0,
          q = p.r - d;
        // in front concave, steep under the summit, and it runs out to nothing at the foot; the rib below the summit stands out. Behind, the back of the slab
        const w = q / Q,
          fall =
            q > 0
              ? p.H * (1 - (1 - min(1, lerp(w * (0.82 + 0.5 * min(1, abs(t) / 0.8)), 1, smoothstep(0.62, 1.02, w)))) ** 1.46)
              : -q * 0.62;
        y = smax(y, c - fall, 0.045);
      }
      h[j * W + i] = max(0, y) * ends * smoothstep(F0 - 0.02, F0 + 0.16, R);
    }
  }
  return h;
}

/** Cells from high to low, by buckets: exact enough for water, and much faster than a comparison sort. */
function falling(h, order, count) {
  const B = count.length - 1;
  let top = 0;
  for (let o = 0; o < h.length; o++) if (h[o] > top) top = h[o];
  const k = (B - 1) / (top || 1);
  count.fill(0);
  for (let o = 0; o < h.length; o++) count[B - 1 - ((max(0, h[o]) * k) | 0) + 1]++;
  for (let b = 1; b <= B; b++) count[b] += count[b - 1];
  for (let o = 0; o < h.length; o++) order[count[B - 1 - ((max(0, h[o]) * k) | 0)]++] = o;
}

/**
 * Stream-power erosion. Water goes from every cell to all lower neighbours, most of it to the steepest; then every cell is lowered toward those, from the
 * bottom up (implicit, so it cannot overshoot). The broad shape is put back after each round: water draws gullies and ribs but cannot spoil the skyline.
 */
function* erode(h, goal, G, { times, cut, creep, keep }) {
  const { na, nr, W, r, da, dr, n } = G,
    order = new Uint32Array(n),
    count = new Uint32Array(8193),
    A = new Float32Array(n),
    w = new Float32Array(8),
    tmp = new Float32Array(n),
    off = new Float32Array(n);
  const nb = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1],
    len = Array.from({ length: nr + 1 }, (_, j) => {
      const e = r[j] * da,
        q = hypot(e, dr);
      return [q, dr, q, e, e, q, dr, q];
    });
  for (let it = 0; it < times; it++) {
    falling(h, order, count);
    for (let j = 0; j <= nr; j++) A.fill(r[j] * da * dr, j * W, (j + 1) * W);
    for (let k = 0; k < n; k++) {
      const o = order[k],
        i = o % W,
        j = (o / W) | 0;
      if (i < 1 || j < 1 || i >= na || j >= nr) continue;
      const c = h[o],
        L = len[j];
      let sum = 0;
      for (let e = 0; e < 8; e++) {
        const f = (c - h[o + nb[e]]) / L[e];
        sum += w[e] = f > 0 ? f * f : 0;
      }
      if (sum > 0) for (let e = 0; e < 8; e++) if (w[e] > 0) A[o + nb[e]] += (A[o] * w[e]) / sum;
    }
    if (n > 1e5) yield;
    for (let k = n - 1; k >= 0; k--) {
      const o = order[k],
        i = o % W,
        j = (o / W) | 0;
      if (i < 1 || j < 1 || i >= na || j >= nr) continue;
      const c = h[o],
        L = len[j];
      if (c < 0.02) continue;
      let sum = 0,
        low = 0,
        far = 0;
      for (let e = 0; e < 8; e++) {
        const y = h[o + nb[e]],
          f = (c - y) / L[e];
        if (f > 0) {
          const q = f * f;
          sum += q;
          low += q * y;
          far += q * L[e];
        }
      }
      if (sum > 0) {
        const F = (cut * sqrt(A[o]) * sum) / far;
        h[o] = (c + (F * low) / sum) / (1 + F);
      }
    }
    // creep rounds what water leaves, and the broad shape is put back over a window of about a unit
    tmp.set(h);
    for (let j = 1; j < nr; j++)
      for (let i = 1, o = j * W + 1; i < na; i++, o++) h[o] += creep * (tmp[o - 1] + tmp[o + 1] + tmp[o - W] + tmp[o + W] - 4 * tmp[o]);
    for (let o = 0; o < n; o++) off[o] = goal[o] - h[o];
    blur(off, tmp, G, 0.42);
    for (let o = 0; o < n; o++) h[o] = max(0, h[o] + keep * off[o]);
    yield;
  }
  return A;
}

/** Two running means along the range and two across, about `size` world units to each side. In place; tmp is scratch. */
export function blur(f, tmp, G, size) {
  const { na, nr, W } = G,
    p = max(1, Math.round(size / (G.da * RUN))),
    q = max(1, Math.round(size / G.dr));
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j <= nr; j++) {
      const o = j * W;
      let s = 0;
      for (let i = -p; i <= p; i++) s += f[o + clamp(i, 0, na)];
      for (let i = 0; i <= na; i++) {
        tmp[o + i] = s / (2 * p + 1);
        s += f[o + min(na, i + p + 1)] - f[o + max(0, i - p)];
      }
    }
    for (let i = 0; i <= na; i++) {
      let s = 0;
      for (let j = -q; j <= q; j++) s += tmp[clamp(j, 0, nr) * W + i];
      for (let j = 0; j <= nr; j++) {
        f[j * W + i] = s / (2 * q + 1);
        s += tmp[min(nr, j + q + 1) * W + i] - tmp[max(0, j - q) * W + i];
      }
    }
  }
}

/** Relief from a coarser level, twice as fine. */
function finer(d, G, F) {
  const out = new Float32Array(F.n);
  for (let j = 0; j <= F.nr; j++) {
    const a = (j >> 1) * G.W,
      b = ((j + 1) >> 1) * G.W;
    for (let i = 0; i <= F.na; i++) {
      const p = i >> 1,
        q = (i + 1) >> 1;
      out[j * F.W + i] = 0.25 * (d[a + p] + d[a + q] + d[b + p] + d[b + q]);
    }
  }
  return out;
}

/** The pile of beds, from the bottom up: hard ones stand as walls, soft ones crumble back into ledges. `pile` says where in it a height ends up. */
export const BEDS = { from: -5, to: 5, n: 4096 };
const layers = (() => {
  const r = rng('beds'),
    list = [];
  let y = BEDS.from;
  while (y < BEDS.to) {
    const big = r() < 0.34,
      ledge = big ? r.range(0.05, 0.08) : r.range(0.025, 0.045),
      wall = big ? r.range(0.13, 0.21) : r.range(0.045, 0.09);
    list.push({ y, ledge, wall, steep: big ? 3.4 : 2.4, tone: big ? r.range(0.55, 1) : r() });
    y += ledge + wall;
  }
  return list;
})();
const pile = (() => {
  const f = new Float32Array(BEDS.n + 1),
    ins = [BEDS.from],
    outs = [BEDS.from];
  for (const { y, ledge, wall, steep } of layers) {
    const used = wall / steep; // the wall takes this much of what comes in, the ledge below it the rest
    ins.push(y + ledge + wall - used, y + ledge + wall);
    outs.push(y + ledge, y + ledge + wall);
  }
  let k = 0;
  for (let i = 0; i <= BEDS.n; i++) {
    const b = lerp(BEDS.from, BEDS.to, i / BEDS.n);
    while (k < ins.length - 2 && ins[k + 1] < b) k++;
    f[i] = lerp(outs[k], outs[k + 1], clamp((b - ins[k]) / max(1e-6, ins[k + 1] - ins[k])));
  }
  return f;
})();
/** The same pile for the shader, from the bottom to the top: shade of the stone, wall (1) or ledge (0), a dark seam at the foot of each wall, thin beds inside the thick ones. */
export function bedTable(n = 2048) {
  const out = new Uint8Array(n * 4),
    r = rng('thin beds');
  let k = 0,
    thin = 0.5,
    left = 0;
  for (let i = 0; i < n; i++) {
    const step = (BEDS.to - BEDS.from) / n,
      b = BEDS.from + (i + 0.5) * step;
    while (k < layers.length - 1 && layers[k + 1].y <= b) k++;
    if ((left -= step) < 0) {
      left = r.range(0.006, 0.026);
      thin = r();
    }
    const { y, ledge, tone } = layers[k],
      up = b - y - ledge;
    out[i * 4] = 255 * tone;
    out[i * 4 + 1] = 255 * smoothstep(-0.008, 0.006, up);
    out[i * 4 + 2] = 255 * clamp(1 - abs(up - 0.004) / 0.012);
    out[i * 4 + 3] = 255 * thin;
  }
  return out;
}
const bedded = (b) => {
  const x = clamp(((b - BEDS.from) / (BEDS.to - BEDS.from)) * BEDS.n, 0, BEDS.n - 1e-3),
    i = x | 0;
  return lerp(pile[i], pile[i + 1], x - i);
};
/** How far a bed strays from its plane. */
export const stray = (s, r) => 0.16 * (noise3(s * 0.55 + 20, 2.5, r * 0.8) - 0.5) + 0.05 * (noise3(s * 2.1 + 4, 7.5, r * 2.2) - 0.5);

/** For every height in the pile, as it is before the beds are cut: which layer, and how far it is across the ledge at its foot (1: on its wall). */
const inPile = (() => {
  const layer = new Uint16Array(BEDS.n + 1),
    across = new Float32Array(BEDS.n + 1);
  let k = 0;
  for (let i = 0; i <= BEDS.n; i++) {
    const b = lerp(BEDS.from, BEDS.to, i / BEDS.n);
    while (k < layers.length - 1 && layers[k + 1].y <= b) k++;
    const { y, ledge, wall, steep } = layers[k];
    layer[i] = k;
    across[i] = clamp((b - y) / (ledge + wall - wall / steep));
  }
  return { layer, across };
})();
const dice = (i, k) => {
  const q = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return q - Math.floor(q) - 0.5;
};
/** Stone breaks along joints: a row of blocks, each a little forward of its neighbour or behind it. x counts blocks; w is how wide a corner is drawn. */
const blocks = (x, k, w) => {
  x += 1.1 * noise3(x * 0.6, k * 1.7, 2.5);
  const i = Math.floor(x);
  return lerp(dice(i, k), dice(i + 1, k), smoothstep(1 - w, 1, x - i));
};
/** How far layer k stands out at the place s along the range. */
const standsOut = (k, s) => {
  const big = layers[k].steep > 3 ? 1 : 0.6;
  return big * (0.1 * blocks(s * 2.7 + k * 3.1, k, 0.13) + 0.055 * blocks(s * 7.5 + k * 5.3, k + 400, 0.28));
};

/**
 * Walls and ledges. Only where the mountain is steep enough to show its inside, and less where water has a way down. Each bed weathers in its own way: one stands
 * out as a buttress where the one above has fallen back, so no rib runs from the summit to the foot in one piece.
 */
function* strata(h, A, G) {
  const { na, nr, W, r, a, da, dr } = G,
    out = h.slice();
  for (let j = 1; j < nr; j++) {
    if (j % 32 === 31) yield;
    for (let i = 1; i < na; i++) {
      const o = j * W + i;
      let y = h[o];
      if (y < 0.12) continue;
      const s = a[i] * RUN,
        gs = (h[o + 1] - h[o - 1]) / (2 * da * r[j]),
        gr = (h[o + W] - h[o - W]) / (2 * dr),
        slope = hypot(gs - (dip(s + 0.05) - dip(s - 0.05)) / 0.1, gr), // against the beds, not against the horizon
        k = smoothstep(0.12, 0.34, y) * smoothstep(0.35, 0.9, slope);
      if (k < 0.01) continue;
      const z = dip(s) - stray(s, r[j]) - 0.18 * (r[j] - RUN),
        dry = 1 - 0.75 * smoothstep(0.02, 0.12, A[o]),
        at = clamp(((y - z - BEDS.from) / (BEDS.to - BEDS.from)) * BEDS.n, 0, BEDS.n) | 0,
        L = inPile.layer[at],
        t = inPile.across[at];
      y += k * dry * min(slope, 1.6) * lerp(L ? standsOut(L - 1, s) : 0, standsOut(L, s), t * t * (3 - 2 * t));
      out[o] = y + k * dry * (bedded(y - z) + z - y);
    }
  }
  h.set(out);
}

/** Frost breaks stones off the walls; they roll down and stay where the slope is gentle enough. Returns how thick they lie. */
function scree(h, G, order, count, { amount, repose }) {
  const { na, nr, W, r, da, dr, n } = G,
    load = new Float32Array(n),
    lie = new Float32Array(n);
  falling(h, order, count);
  for (let k = 0; k < n; k++) {
    const o = order[k],
      i = o % W,
      j = (o / W) | 0;
    if (i < 1 || j < 1 || i >= na || j >= nr) continue;
    const c = h[o] + lie[o],
      e = r[j] * da;
    let best = 0,
      to = -1,
      len = 1;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const l = hypot(di * e, dj * dr),
          q = o + dj * W + di,
          f = (c - h[q] - lie[q]) / l;
        if (f > best) {
          best = f;
          to = q;
          len = l;
        }
      }
    if (best > 1.35) load[o] += amount * (best - 1.35) * e * dr;
    if (to < 0) {
      lie[o] += min(0.02, load[o] / (e * dr));
      continue;
    }
    if (best < repose && load[o] > 0) {
      const d = min(load[o] / (e * dr), (repose - best) * len * 0.75, 0.05);
      lie[o] += d;
      load[o] -= d * e * dr;
    }
    // it spreads a little on its way
    const side = to % W,
      spread = 0.2 * load[o];
    load[to] += load[o] - spread;
    if (side > 1 && side < na - 1) {
      load[to - 1] += spread / 2;
      load[to + 1] += spread / 2;
    }
  }
  for (let o = 0; o < n; o++) h[o] += lie[o];
  return lie;
}

/** In front of it all a fold of foothills, round and wooded, from the left glass to the edge of downtown. */
function foothills(h, G) {
  const { na, nr, W, r, a } = G;
  for (let i = 0; i <= na; i++) {
    const A = a[i],
      there = smoothstep(-1.42, -1.15, A) * smoothstep(0.09, -0.08, A);
    if (there <= 0) continue;
    const s = A * RUN,
      mid = 7.1 + 0.12 * (noise3(s * 0.6 + 31, 1, 2) - 0.5),
      top = (there * (0.2 + 0.34 * smoothstep(0.3, 0.72, noise3(s * 0.62 + 12, 4, 1)) + 0.2 * (noise3(s * 1.5, 9, 3) - 0.5))) / TALL;
    for (let j = 0; j <= nr; j++) {
      const q = (r[j] - mid) / (r[j] < mid ? 0.25 : 0.32);
      if (q * q > 6) continue;
      const o = j * W + i;
      h[o] = smax(h[o], top * exp(-q * q), 0.06);
    }
  }
}

/** Runs the whole job. Yields often. h in world units above GROUND, and what the shader wants to know: how much water runs, how thick the scree lies. */
export function* sculpt() {
  const G1 = level(1),
    full = yield* shape(G1);
  yield;
  const pick = (s) => {
    const L = level(s),
      o = new Float32Array(L.n);
    for (let j = 0; j <= L.nr; j++) for (let i = 0; i <= L.na; i++) o[j * L.W + i] = full[j * s * G1.W + i * s];
    return o;
  };
  const plan = [
    { step: 4, times: 34, cut: 0.026, creep: 0.03, keep: 0.8, seed: [[2.6, 0.075], [5.5, 0.05]] }, // prettier-ignore
    { step: 2, times: 16, cut: 0.02, creep: 0.02, keep: 0.6, seed: [[11, 0.03]] },
    { step: 1, times: 5, cut: 0.01, creep: 0.03, keep: 0.4, seed: [[19, 0.012]] },
  ];
  let relief = null,
    flow = null,
    was = null,
    h = null;
  for (const P of plan) {
    const L = P.step === 1 ? G1 : level(P.step),
      goal = P.step === 1 ? full : pick(P.step);
    relief = relief ? finer(relief, was, L) : new Float32Array(L.n);
    h = new Float32Array(L.n);
    for (let j = 0; j <= L.nr; j++)
      for (let i = 0; i <= L.na; i++) {
        const o = j * L.W + i,
          s = L.a[i] * RUN;
        let y = goal[o] + relief[o];
        if (goal[o] > 0.03)
          for (const [f, amp] of P.seed) y += amp * (noise3(s * f, 3.3 + f, L.r[j] * f * 0.8) - 0.5) * smoothstep(0.03, 0.5, goal[o]);
        h[o] = max(0, y);
      }
    yield;
    flow = yield* erode(h, P.step === 1 ? h.slice() : goal, L, P);
    for (let o = 0; o < L.n; o++) relief[o] = h[o] - goal[o];
    was = L;
    yield;
  }
  // one cell wide is no gully but a comb: a soft pass along the range
  for (let j = 0; j <= NR; j++)
    for (let i = 1, o = j * G1.W + 1, last = h[o - 1]; i < NA; i++, o++) {
      const y = h[o];
      h[o] = 0.5 * y + 0.25 * (last + h[o + 1]);
      last = y;
    }
  yield* strata(h, flow, G1);
  yield;
  const order = new Uint32Array(G1.n),
    count = new Uint32Array(8193);
  const stones = scree(h, G1, order, count, { amount: 3.2, repose: 0.72 });
  yield;
  foothills(h, G1);
  for (let o = 0; o < h.length; o++) h[o] *= TALL;
  return { h, flow, stones, G: G1 };
}
