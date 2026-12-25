import { Vector3 } from 'three';
import { mixColor } from '../../../core/kit.js';
import { TAU, clamp, noise3, rng } from '../../../core/random.js';

// What everything on the Stampede grounds is put together from: drifts of snow, boards, crates, bales, barrels, ropes, price slips.
//
//   place3(x, y, z), turn3(x, y, z)       a place and a turn for compose(), without a new array in every frame
//   groundOf(ctx, h)                      (x, z) => height of the land there, in the frame of the piece
//   block(k, w, h, d, o)                  k.box, but with rounded edges only at the nose: they cost four times as much
//   heap(k, x, z, rx, rz, high, ground)   snow blown together round the foot of something
//   cap(k, [x, y, z], w, d, high)         a cap of snow on something flat
//   icicles(k, a, b, n)                   a row of them under an edge
//   planks(k, { at, rot, w, h, ... })     boards side by side
//   crate, bale, barrel, sack, post, rope, slip
//   hoop(k, R, r, o)                      a ring that stands upright and faces +z: rims, tyres, the edge of a drum
//   wagonWheel(k, r, o)                   spokes, felloes, an iron tyre and a hub. Its axle runs along z
//
// The origin of crate, bale, barrel and sack is the middle of their foot. All of them look at k.d and cost next to nothing at the desk.

const _v = new Vector3(),
  _a = [0, 0, 0],
  _r = [0, 0, 0],
  { sin, cos, max, abs, pow, hypot, PI } = Math;

/** Read them before the next call. */
export const place3 = (x, y, z) => {
    _a[0] = x;
    _a[1] = y;
    _a[2] = z;
    return _a;
  },
  turn3 = (x, y, z) => {
    _r[0] = x;
    _r[1] = y;
    _r[2] = z;
    return _r;
  };

/** k.box whose edges are rounded only at detail 2. */
export const block = (k, w, h, d, o = {}) => k.box(w, h, d, k.d === 2 || !o ? o : { ...o, bevel: 0 });

/** Height of the land under a point of a piece, measured in the piece's own frame. */
export const groundOf = (ctx, h) => (x, z) => {
  h.world([x, 0, z], _v);
  return ctx.terrain.heightAt(_v.x, _v.z) - h.at.y;
};

/** A part of an ink region, in fractions with y down: several small pictures can share one. */
export const part = (r, x, y, w, h) => {
  const U = r.u1 - r.u0,
    V = r.v1 - r.v0;
  return { u0: r.u0 + U * x, u1: r.u0 + U * (x + w), v0: r.v1 - V * (y + h), v1: r.v1 - V * y };
};

/** Snow blown together round the foot of something: an uneven drift that thins out to nothing. It lies on the ground and sinks away evenly when the cover goes. */
export function heap(k, x, z, rx, rz, high, ground = () => 0, o = {}) {
  const { seed = x * 7 + z * 3, turn = 0, hollow = 0, tris = [[6, 1], [12, 3], [18, 6]][k.d] } = o, // prettier-ignore
    c = cos(turn),
    s = sin(turn);
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        r = 1 - v,
        sa = sin(a),
        ca = cos(a),
        q = 1.22 * (1 + (noise3(sa * 1.3 + seed, 0.4, ca * 1.3) - 0.5) * 0.95 * r + (noise3(sa * 3.4, seed, ca * 3.4) - 0.5) * 0.3 * r * r),
        lx = sa * rx * r * q,
        lz = ca * rz * r * q,
        px = x + lx * c + lz * s,
        pz = z + lz * c - lx * s,
        body = pow(1 - r * r, 1.9) * (1 - hollow * pow(1 - r, 2)) * (0.78 + 0.44 * noise3(px * 11 + seed, 2, pz * 11));
      return [px, ground(px, pz) + high * 1.12 * body - 0.0035 * r * r * r, pz];
    },
    ...tris,
    { kind: 'snow', color: 'snow', exact: true, aux: (px, y, pz) => (y - ground(px, pz) + 0.008) / 0.25 },
  );
}

/** A cap of snow on something flat: half sizes w and d, `high` in the middle, soft at the rim. */
export function cap(k, [x, y, z], w, d, high, o = {}) {
  const { seed = x * 11 + z * 5, round = 3, tris = [[3, 2], [6, 4], [13, 8]][k.d], rot } = o; // prettier-ignore
  k.sheet(
    (u, v) => {
      const a = u * 2 - 1,
        b = 1 - v * 2,
        e = pow(max(0, 1 - pow(abs(a), round)) * max(0, 1 - pow(abs(b), round)), 0.42);
      return [a * w, high * e * (0.78 + 0.44 * noise3(a * w * 16 + seed, 1, b * d * 16)) - 0.002, b * d];
    },
    ...tris,
    { kind: 'snow', color: 'snow', exact: true, at: [x, y, z], rot, aux: (px, py) => (py + 0.006) / 0.25 },
  );
}

/** Icicles along the edge from a to b. Only from near by. */
export function icicles(k, a, b, n = 9, long = 0.03, seed = 1) {
  if (!k.d) return;
  const r = rng(`icicles:${seed}`);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.2 + 0.6 * r()) / n,
      l = long * (0.35 + 0.9 * r() * r());
    if (k.d === 1 && i % 2) continue;
    k.cyl(0, 0.0032 + l * 0.05, l, {
      at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - l / 2, a[2] + (b[2] - a[2]) * t],
      seg: k.d === 2 ? 6 : 6,
      open: true,
      kind: 'ice',
      color: 'ice',
    });
  }
}

/** A cord as a plain tube, cheap at every detail. */
export const cord = (k, pts, r, color, o = {}) =>
  k.tube(pts, r, { kind: 'cloth', color, seg: [3, 4, 6][k.d] / [0.28, 0.55, 1][k.d], snow: 0, ...o });

/** A line that hangs between two points: n + 1 places on it. */
export const sagging = (a, b, sag, n = 8) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  });

/** A rope: up close strands laid by hand, from afar a plain cord. */
export function rope(k, pts, r, o = {}) {
  if (k.d < 2) return k.tube(pts, r, { kind: 'straw', color: 'straw', seg: k.d ? 8 : 11, snow: 0.2, caps: false, ...o });
  return k.rope(pts, r, { strands: 2, twist: 1 / (9 * r), snow: 0.2, ...o });
}

/** An upright post or pole from y0 to y1, square or round. */
export const post = (k, x, z, y0, y1, r, o = {}) =>
  o.round
    ? k.cyl(r, r * 0.94, y1 - y0, {
        at: [x, (y0 + y1) / 2, z],
        seg: 12,
        kind: 'wood',
        color: 'weathered',
        bevel: r * 0.2,
        grain: 'y',
        ...o,
      })
    : block(k, r * 2, y1 - y0, r * 2, { at: [x, (y0 + y1) / 2, z], kind: 'wood', color: 'weathered', grain: 'y', bevel: r * 0.18, ...o });

/** A slip of card with a price on it, hanging from its upper edge. */
export function slip(k, ink, at, rot, w = 0.03, h = 0.044) {
  if (!k.d) return;
  k.at(at, rot, () => {
    const wind = (x, y) => clamp(0.02 - (y / h) * 0.05);
    k.quad(w, h, { kind: 'paper', color: 'paper', ink, at: [0, -h / 2, 0.0012], snow: 0, wind, glow: 0.03, phase: 0.4 });
    if (k.d === 2) {
      k.quad(w, h, { kind: 'paper', color: 'canvasDark', at: [0, -h / 2, 0.0004], rot: [0, Math.PI, 0], snow: 0, wind, phase: 0.4 });
      k.ball(0.0019, { kind: 'metal', color: 'brass', sub: 0, at: [0, -0.004, 0.0022], snow: 0 });
    }
  });
}

/** Planks side by side with fine gaps, each a little different. They run along `along` ('x' | 'y') and fill w x h, thickness t. Upright; turn them with rot. */
export function planks(k, o) {
  const { at, rot, w, h, t = 0.012, along = 'y', color = 'board', other = 'weathered', seed = 1, gap = 0.0018, shade, bevel = 0.0022, dull = 0, kind = 'wood' } = o; // prettier-ignore
  let { n = 6 } = o;
  if (k.d === 0) n = 1;
  else if (k.d === 1) n = max(2, Math.round(n * 0.6));
  const wide = along === 'y' ? w : h;
  k.at(at, rot, () => {
    let run = -wide / 2;
    const cut = Array.from({ length: n }, (_, i) => 0.8 + 0.4 * noise3(i * 3.7 + seed, 1.3, 2)),
      sum = cut.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      const s = (cut[i] / sum) * wide,
        c = run + s / 2,
        j = noise3(i * 5.1, seed * 3.3, 7);
      run += s;
      block(k, along === 'y' ? s - gap : w, along === 'y' ? h : s - gap, t, {
        kind,
        color: mixColor(color, other, clamp(j * 0.9 + dull)),
        grain: along,
        at: along === 'y' ? [c, 0, (j - 0.5) * 0.002] : [0, c, (j - 0.5) * 0.002],
        bevel: k.d === 2 ? bevel : 0,
        shade,
        phase: (i * 0.37 + seed * 0.19) % 1,
      });
    }
  });
}

/** A wooden box of slats. */
export function crate(k, at, rot, w = 0.12, h = 0.09, d = 0.09, { color = 'board', open = false, seed = 3 } = {}) {
  k.at(at, rot, () => {
    if (k.d < 2) return void block(k, w, h, d, { base: true, kind: 'wood', color, grain: 'x', phase: (seed * 0.37) % 1 });
    block(k, w - 0.008, h - 0.006, d - 0.008, { at: [0, h / 2 - (open ? 0.006 : 0), 0], kind: 'wood', color: 'walnut', bevel: 0 });
    const rows = max(2, Math.round(h / 0.032));
    for (let i = 0; i < rows; i++) {
      const y = ((i + 0.5) / rows) * h,
        s = h / rows - 0.004,
        c = mixColor(color, 'weathered', noise3(i * 3.1 + seed, 2));
      for (const z of [-1, 1]) block(k, w, s, 0.005, { at: [0, y, (z * d) / 2], kind: 'wood', color: c, grain: 'x', bevel: 0.001 });
      for (const x of [-1, 1]) block(k, 0.005, s, d, { at: [(x * w) / 2, y, 0], kind: 'wood', color: c, grain: 'z', bevel: 0.001 });
    }
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        block(k, 0.012, h + 0.002, 0.012, {
          at: [x * (w / 2 - 0.004), h / 2, z * (d / 2 - 0.004)],
          kind: 'wood',
          color,
          grain: 'y',
          bevel: 0.002,
        });
    if (!open) planks(k, { at: [0, h, 0], rot: [-Math.PI / 2, 0, 0], w, h: d, n: 3, t: 0.005, along: 'x', color, seed });
  });
}

/** A bale of hay with its two strings: w along the stalks. */
export function bale(k, at, rot, w = 0.21, h = 0.095, d = 0.115, seed = 1) {
  k.at(at, rot, () => {
    block(k, w, h, d, { base: true, kind: 'hay', color: 'straw', grain: 'x', bevel: 0.011, wob: 0.0035, phase: (seed * 0.31) % 1 });
    if (!k.d) return;
    for (const x of [-0.25, 0.25])
      block(k, 0.004, h + 0.003, d + 0.003, { at: [x * w, h / 2, 0], kind: 'cloth', color: 'barn', bevel: 0.0015, snow: 0 });
    if (k.d < 2) return;
    // stalks that would not lie down
    const r = rng(`bale:${seed}`);
    for (let i = 0; i < 46; i++) {
      const end = r() < 0.45,
        s = r.sign(),
        l = r.range(0.012, 0.034),
        p = end ? [(s * w) / 2, r() * h, r.range(-0.5, 0.5) * d] : [r.range(-0.5, 0.5) * w, r() < 0.6 ? h : r() * h, (s * d) / 2];
      k.cyl(0.0011, 0.0007, l, {
        at: p,
        rot: [r.range(-1.2, 1.2), r() * TAU, end ? 1.57 * -s + r.range(-0.5, 0.5) : r.range(-1.3, 1.3)],
        seg: 3,
        open: true,
        kind: 'straw',
        color: r() < 0.4 ? 'strawDark' : 'straw',
        snow: 0,
      });
    }
  });
}

/** An oak barrel with its hoops. */
export function barrel(k, at, r = 0.062, h = 0.15, { color = 'cedarwood', hoop = 'iron', lid = true, seed = 1 } = {}) {
  k.at(at, [0, seed, 0], () => {
    const row = [0, 0.22, 0.5, 0.78, 1].map((t) => [r * (0.86 + 0.56 * t * (1 - t)), t * h]);
    k.lathe([...row, ...(lid ? [[r * 0.8, h - 0.006], [0, h - 0.006]] : [[r * 0.78, h], [r * 0.76, h - 0.02], [0, h - 0.02]])], { seg: 18, kind: 'wood', color, crease: 0.5 }); // prettier-ignore
    if (k.d)
      for (const t of [0.13, 0.32, 0.68, 0.87])
        k.cyl(r * (0.875 + 0.56 * t * (1 - t)), r * (0.875 + 0.56 * t * (1 - t)), 0.009, { at: [0, t * h, 0], seg: 18, open: true, kind: 'metal', color: hoop, snow: 0.2 }); // prettier-ignore
  });
}

/** A sack of flour or oats that has settled. */
export function sack(k, at, rot, s = 0.085, { color = 'canvasDark', ink = null } = {}) {
  k.at(at, rot, () => {
    k.ball(s * 0.62, { at: [0, s * 0.5, 0], scale: [0.92, 0.95, 0.62], sub: 3, lump: { amp: s * 0.05, freq: 26, seed: s * 90 }, kind: 'cloth', color, snow: 0.6 }); // prettier-ignore
    k.cyl(s * 0.13, s * 0.24, s * 0.2, { at: [0, s * 1.1, 0], seg: 9, kind: 'cloth', color, open: true });
    if (k.d) k.cyl(s * 0.15, s * 0.15, s * 0.05, { at: [0, s * 1.03, 0], seg: 9, kind: 'straw', color: 'straw' });
    if (ink && k.d) k.quad(s * 0.7, s * 0.5, { at: [0, s * 0.52, s * 0.392], kind: 'cloth', color, ink, snow: 0 });
  });
}

/** A ring in the plane x, y about the origin: R to the middle of the tube, r its thickness (or [wide, deep] for a flat one). Give the number of sides for each detail. */
export function hoop(k, R, r, o = {}) {
  const { around = [20, 32, 64], sides = [3, 5, 8], arc = TAU, start = 0, ...more } = o,
    n = around[k.d],
    m = sides[k.d],
    [rx, rz] = Array.isArray(r) ? r : [r, r],
    raw = { p: [], n: [], g: [], i: [] };
  for (let i = 0; i <= n; i++) {
    const a = start + (i / n) * arc,
      c = cos(a),
      s = sin(a);
    for (let j = 0; j <= m; j++) {
      const b = (j / m) * TAU + (m === 4 ? TAU / 8 : 0),
        e = cos(b),
        f = sin(b),
        q = R + rx * e;
      raw.p.push(c * q, s * q, rz * f);
      const l = hypot(e / rx, f / rz);
      raw.n.push((c * e) / rx / l, (s * e) / rx / l, f / rz / l);
      raw.g.push(a * R, b * rx);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j,
        b = a + m + 1;
      raw.i.push(a, b, b + 1, a, b + 1, a + 1);
    }
  return k.emit(raw, { kind: 'metal', color: 'iron', ...more });
}

/** A bar from a to b with three, five or eight sides; caps only where they show. */
export const bar = (k, a, b, r, o = {}) => {
  const { sides = [3, 4, 7], ...more } = o;
  return k.tube([a, b], r, {
    straight: true,
    seg: sides[k.d] / [0.28, 0.55, 1][k.d],
    caps: k.d === 2,
    kind: 'metal',
    color: 'iron',
    ...more,
  });
};

export function wagonWheel(k, r = 0.12, o = {}) {
  const { at, rot, n = 12, wide = 0.022, color = 'signal', tyre = 'iron', hub = 'walnut', kind = 'lacquer' } = o;
  k.at(at, rot, () => {
    hoop(k, r * 0.93, [r * 0.07, wide * 0.55], { around: [10, 20, 40], sides: [3, 4, 4], kind, color, flat: k.d < 2 });
    if (k.d) hoop(k, r * 1.0, [r * 0.026, wide * 0.72], { around: [12, 20, 40], sides: [3, 3, 4], kind: 'metal', color: tyre });
    const N = k.d ? n : 5;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * TAU;
      k.tube([[cos(a) * r * 0.14, sin(a) * r * 0.14, 0], [cos(a) * r * 0.9, sin(a) * r * 0.9, 0]], (t) => r * (0.052 - 0.016 * t), { straight: true, caps: false, seg: [11, 7.5, 7][k.d], kind, color }); // prettier-ignore
    }
    if (!k.d) return; // from the desk the spokes meet, and that is all one sees
    k.cyl(r * 0.17, r * 0.12, wide * 2.4, { rot: [PI / 2, 0, 0], at: [0, 0, wide * 0.3], seg: 14, kind: 'wood', color: hub, bevel: r * 0.02 }); // prettier-ignore
    k.cyl(r * 0.075, r * 0.06, wide * 0.8, { rot: [PI / 2, 0, 0], at: [0, 0, wide * 1.75], seg: 10, kind: 'metal', color: 'brass' });
  });
}

/** Distance of a point from a line on the plan: for those who keep off paths. */
export const lineTo = (pts, x, z) => {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i],
      [bx, bz] = pts[i + 1],
      vx = bx - ax,
      vz = bz - az,
      t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz));
    best = Math.min(best, hypot(x - ax - vx * t, z - az - vz * t));
  }
  return best;
};
