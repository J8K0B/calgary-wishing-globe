// How a set is put on the floor of the Dome: places, floors, and the light of a hall in which no lamp is real.
//
//   spot(k, x, z, turn, fn)      a frame on the floor in the scale of the street (a grown person is 0.42 tall), which is what furniture is measured in
//   boards(k, {...})             a round wooden floor, every board a piece of timber of its own
//   rounds(k, r0, r1, {...})     a round or ring-shaped floor of anything else
//   bake(k, { house, lamps })    the last thing a static() does. Neither sun nor sky shines in here and the house light throws no shadows, so the shade where
//                                things touch, and the warmth round every lamp, are painted into the colours of the finished model
//
// Everything else is in the frame of the building (dome/shape.js), with the floor at Y.
import { DOME, GROUND } from '../../../../core/layout.js';
import { col } from '../../../../core/palette.js';
import { mixColor } from '../../../../core/kit.js';
import { clamp, rng, TAU } from '../../../../core/random.js';
import { FLOOR, INSIDE, toWorld } from '../../shape.js';

export const Y = FLOOR.y,
  S = INSIDE;
const { sin, cos, min, max, abs, ceil, floor, sqrt, round } = Math;

/** A mix of two colours as a plain number: cheap to hand out by the thousand. */
const mixed = new Map();
export function mix(a, b, t) {
  const key = `${a}|${b}|${(t * 64) | 0}`;
  let c = mixed.get(key);
  if (c == null) mixed.set(key, (c = mixColor(a, b, ((t * 64) | 0) / 64).getHex()));
  return c;
}
/** A place on the floor: a grows from the doors (+z) toward +x, as in shape.js. */
export const polar = (a, r) => [sin(a) * r, cos(a) * r];
export const spot = (k, x, z, turn, fn, s = S) => k.at([x, Y, z], [0, turn, 0], fn, s);
/** The same for a place given by its angle; turn 0 looks at the middle. */
export const seat = (k, a, r, turn, fn, s = S) => k.at([sin(a) * r, Y, cos(a) * r], [0, a + Math.PI + turn, 0], fn, s);
/** Boxes have fine edges only where a nose can come. */
export const slab = (k, w, h, d, o = {}) => k.box(w, h, d, { ...o, bevel: k.d === 2 ? (o.bevel ?? min(w, h, d) * 0.1) : 0 });

// ---- floors -------------------------------------------------------------------------------------
/** w: how wide a board is, long: how long about. skip(x, z): true where nobody will see the floor. */
export function boards(
  k,
  { r = FLOOR.r, w = 0.1, long = 0.8, color = 'board', dark = 'walnut', tones = 0.35, y = 0, turn = 0, skip = null, gs = 1.7, rough } = {},
) {
  if (k.d === 0) {
    k.cyl(r, r, 0.03, { at: [0, Y + y - 0.015, 0], seg: 72, kind: 'wood', color, snow: 0 });
    return;
  }
  // board for board the same from near and far, or the floor would change its pattern under everybody's feet when one comes closer
  const wide = w,
    step = k.d === 2 ? 0.1 : 0.45,
    gap = k.d === 2 ? 0.0016 : 0,
    R = rng(`boards:${k.name}`),
    rows = ceil(r / wide);
  k.cyl(r, r, 0.02, { at: [0, Y + y - 0.0125, 0], seg: k.d === 2 ? 64 : 80, kind: 'wood', color: mix(color, dark, 0.8), snow: 0 });
  const reach = (x) => sqrt(max(0, r * r - x * x));
  k.at([0, Y + y, 0], [0, turn, 0], () => {
    for (let i = -rows; i < rows; i++) {
      const x0 = max(-r, i * wide + gap),
        x1 = min(r, (i + 1) * wide - gap),
        far = max(reach(x0), reach(x1));
      let z = -far - R() * long * 0.7;
      while (z < far) {
        const len = long * (0.7 + 0.6 * R()),
          a = max(z, -far),
          b = min(z + len, far) - gap,
          tone = R(),
          phase = R();
        z += len;
        if (b - a < 0.01) continue;
        const n = max(1, ceil((b - a) / step)),
          raw = { p: [], n: [], g: [], i: [] };
        for (let j = 0; j <= n; j++)
          for (const x of [x0, x1]) {
            const e = reach(x),
              q = clamp(a + ((b - a) * j) / n, -e, e);
            raw.p.push(x, 0, q);
            raw.n.push(0, 1, 0);
            raw.g.push(q, x);
          }
        for (let j = 0; j < n; j++) {
          const q = a + ((b - a) * (j + 0.5)) / n;
          if (skip?.((x0 + x1) / 2, q)) continue;
          const o = j * 2;
          raw.i.push(o, o + 2, o + 3, o, o + 3, o + 1);
        }
        if (raw.i.length) k.emit(raw, { kind: 'wood', color: mix(color, dark, tone * tone * tones), phase, gs, rough, snow: 0 });
      }
    }
  });
}

/** A flat ring from r0 to r1. tint(x, z, r, a) colours it point by point; cell: how fine it is at detail 2. */
export function rounds(k, r0, r1, { cell = 0.09, y = 0, tint = null, seg = null, ...o } = {}) {
  const c = cell * [5, 2, 1][k.d],
    nr = k.d ? max(1, round((r1 - r0) / c)) : 1,
    na = seg ?? max(k.d ? 40 : 24, round((TAU * r1) / c)),
    raw = { p: [], n: [], g: [], i: [] };
  for (let i = 0; i <= nr; i++) {
    const r = r0 + ((r1 - r0) * i) / nr;
    for (let j = 0; j <= na; j++) {
      const a = (j / na) * TAU;
      raw.p.push(sin(a) * r, Y + y, cos(a) * r);
      raw.n.push(0, 1, 0);
      raw.g.push(sin(a) * r, cos(a) * r);
    }
  }
  for (let i = 0; i < nr; i++)
    for (let j = 0; j < na; j++) {
      const a = i * (na + 1) + j,
        b = a + na + 1;
      if (i || r0 > 1e-4) raw.i.push(a, b, a + 1);
      raw.i.push(a + 1, b, b + 1);
    }
  k.emit(raw, { snow: 0, ...o, tint: tint ? (x, _, z) => tint(x, z, Math.hypot(x, z), Math.atan2(x, z)) : undefined });
}
/** A flat patch of any outline [[x, z], ...] round its middle: rugs, mats, lines on a court. Rings: how many steps from the middle outward. uv(x, z): where a
 *  point lies in the ink, for one that is printed. */
export function patch(k, outline, { y = 0.002, rings = 1, mid = null, uv = null, ...o } = {}) {
  const n = outline.length,
    c = mid ?? [outline.reduce((s, p) => s + p[0], 0) / n, outline.reduce((s, p) => s + p[1], 0) / n],
    m = k.d === 2 ? rings : 1,
    raw = { p: [c[0], Y + y, c[1]], n: [0, 1, 0], g: [c[0], c[1]], i: [] };
  for (let r = 1; r <= m; r++)
    for (const [x, z] of outline) {
      const q = r / m,
        X = c[0] + (x - c[0]) * q,
        Z = c[1] + (z - c[1]) * q;
      raw.p.push(X, Y + y, Z);
      raw.n.push(0, 1, 0);
      raw.g.push(X, Z);
    }
  const area = outline.reduce((s, p, i) => s + (p[1] * outline[(i + 1) % n][0] - p[0] * outline[(i + 1) % n][1]), 0),
    tri = (a, b, d) => (area > 0 ? raw.i.push(a, b, d) : raw.i.push(a, d, b));
  for (let j = 0; j < n; j++) {
    const e = (j + 1) % n;
    tri(0, 1 + j, 1 + e);
    for (let r = 1; r < m; r++) {
      const a = 1 + (r - 1) * n,
        b = a + n;
      tri(a + j, b + j, b + e);
      tri(a + j, b + e, a + e);
    }
  }
  if (uv) {
    raw.t = [];
    for (let i = 0; i < raw.p.length; i += 3) raw.t.push(...uv(raw.p[i], raw.p[i + 2]));
  }
  k.emit(raw, { snow: 0, ...o });
}
/** The outline of a ring segment, a strip, a rounded box: for patch(). */
export const oblong = (x, z, w, d, corner = 0.02, n = 4) => {
  const out = [];
  for (let q = 0; q < 4; q++)
    for (let i = 0; i <= n; i++) {
      const a = ((q + i / n) * Math.PI) / 2,
        sx = q === 0 || q === 3 ? 1 : -1,
        sz = q < 2 ? 1 : -1;
      out.push([x + sx * (w / 2 - corner) + cos(a) * corner, z + sz * (d / 2 - corner) + sin(a) * corner]);
    }
  return out;
};

// ---- shade and lamplight --------------------------------------------------------------------------
const HALF = 1.78;
function blurred(src, n, r) {
  let a = src;
  for (let pass = 0; pass < 2; pass++)
    for (const [du, dv] of [
      [1, n],
      [n, 1],
    ]) {
      const b = new Float32Array(n * n);
      for (let v = 0; v < n; v++) {
        let s = 0;
        const at = (i) => a[v * dv + max(0, min(n - 1, i)) * du];
        for (let i = -r; i <= r; i++) s += at(i);
        for (let i = 0; i < n; i++) {
          b[v * dv + i * du] = s / (2 * r + 1);
          s += at(i + r + 1) - at(i - r);
        }
      }
      a = b;
    }
  return a;
}
const LIT = new Set([15, 23, 28]); // window, flame, neon: they have their own light

/** house: how bright the set wants the hall. lamps: [{ at: [x, y, z] in the building, color, power, radius }], power as in ctx.lights: about 1 for a good lamp.
 *  lid: what hangs higher than this over the floor throws no shade on it. */
export function bake(k, { house = 0.8, lamps = [], ao = 1, lid = 0.42 } = {}) {
  const P = k.pos.a,
    N = k.nor.a,
    C = k.col.a,
    M = k.mat.a,
    I = k.idx.a,
    y0 = GROUND + Y,
    n = k.d === 2 ? 132 : 84,
    cell = (HALF * 2) / n,
    ox = DOME.x - HALF,
    oz = DOME.z - HALF,
    deep = k.d > 0 && ao > 0;
  let near = null,
    wide = null;
  if (deep) {
    // the highest thing over every small square of the floor
    const H = new Float32Array(n * n).fill(y0),
      mark = (x, z, y) => {
        const i = floor((x - ox) / cell),
          j = floor((z - oz) / cell);
        if (i >= 0 && j >= 0 && i < n && j < n && y > H[j * n + i]) H[j * n + i] = y;
      };
    for (let t = 0; t < k.idx.n; t += 3) {
      const a = I[t] * 3,
        b = I[t + 1] * 3,
        c = I[t + 2] * 3,
        ya = P[a + 1],
        yb = P[b + 1],
        yc = P[c + 1],
        top = max(ya, yb, yc);
      if (min(ya, yb, yc) > y0 + lid || top < y0 + 0.004) continue;
      const ax = P[a],
        az = P[a + 2],
        bx = P[b],
        bz = P[b + 2],
        cx = P[c],
        cz = P[c + 2],
        i0 = floor((min(ax, bx, cx) - ox) / cell),
        i1 = floor((max(ax, bx, cx) - ox) / cell),
        j0 = floor((min(az, bz, cz) - oz) / cell),
        j1 = floor((max(az, bz, cz) - oz) / cell);
      mark(ax, az, ya);
      if (i0 === i1 && j0 === j1) continue;
      mark(bx, bz, yb);
      mark(cx, cz, yc);
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (abs(d) < 1e-9) continue;
      for (let j = max(0, j0); j <= min(n - 1, j1); j++)
        for (let i = max(0, i0); i <= min(n - 1, i1); i++) {
          const px = ox + (i + 0.5) * cell,
            pz = oz + (j + 0.5) * cell,
            u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d,
            v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const y = u * ya + v * yb + (1 - u - v) * yc;
          if (y > H[j * n + i]) H[j * n + i] = y;
        }
    }
    near = blurred(H, n, k.d === 2 ? 1 : 1);
    wide = blurred(near, n, k.d === 2 ? 5 : 3);
  }
  const look = (map, x, z) => {
    // between four squares
    const u = clamp((x - ox) / cell - 0.5, 0, n - 1.001),
      v = clamp((z - oz) / cell - 0.5, 0, n - 1.001),
      i = floor(u),
      j = floor(v),
      f = u - i,
      g = v - j,
      o = j * n + i;
    return (map[o] * (1 - f) + map[o + 1] * f) * (1 - g) + (map[o + n] * (1 - f) + map[o + n + 1] * f) * g;
  };
  const L = lamps.map(({ at, color = 'lantern', power = 1, radius = 0.8 }) => {
    const c = col(color),
      top = max(c.r, c.g, c.b);
    return { at: toWorld(at), rr: radius * radius, power, c: [c.r / top, c.g / top, c.b / top] };
  });
  for (let v = 0, e = k.count; v < e; v++) {
    const o = v * 4,
      kind = M[o] & 63;
    M[o + 3] = 0; // no snow falls in here
    if (LIT.has(kind) || C[o + 3] > 0) continue;
    const x = P[v * 3],
      y = P[v * 3 + 1],
      z = P[v * 3 + 2],
      nx = N[o] / 127,
      ny = N[o + 1] / 127,
      nz = N[o + 2] / 127;
    let f = 1;
    if (deep && y < y0 + lid) {
      const a = clamp((look(near, x + nx * 0.025, z + nz * 0.025) - y) / 0.085),
        b = clamp((look(wide, x + nx * 0.06, z + nz * 0.06) - y) / 0.2);
      f = 1 - ao * (0.52 * a + 0.4 * b) * (0.62 + 0.38 * ny);
    }
    let sum = 0,
      r = 0,
      g = 0,
      h = 0;
    for (const q of L) {
      const dx = q.at[0] - x,
        dy = q.at[1] - y,
        dz = q.at[2] - z,
        dd = dx * dx + dy * dy + dz * dz;
      if (dd >= q.rr) continue;
      const s = dd / q.rr,
        w = ((q.power * (1 - s) * (1 - s)) / (1 + s * 6)) * clamp(((nx * dx + ny * dy + nz * dz) / (sqrt(dd) + 1e-4)) * 0.62 + 0.38);
      sum += w;
      r += w * q.c[0];
      g += w * q.c[1];
      h += w * q.c[2];
    }
    const l = sum * f,
      share = l / (l + house * 0.7), // how much of what lights this point is lamplight, and of which colour
      tone = (c) => (f * (sum > 0 ? 1 - share + (share * c) / sum : 1)) ** (1 / 2.2);
    C[o] *= tone(r);
    C[o + 1] *= tone(g);
    C[o + 2] *= tone(h);
    if (l > 0.004) C[o + 3] = min(255, max(1, round((l / 5) * 255)));
  }
}
