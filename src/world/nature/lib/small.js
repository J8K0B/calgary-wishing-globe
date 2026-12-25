import { Vector3 } from 'three';
import { TAU, clamp, lerp, noise3, rng } from '../../../core/random.js';
import { mix, needle, put, raw } from './shape.js';
import { Pad, smooth } from './pad.js';

// Small things that lie about under trees, and the leaves that hang in them.

/** A soft heap of snow: half axes [rx, h, rz]. Far cheaper than a ball, and flat underneath. */
export function drift(
  k,
  at,
  [rx, h, rz],
  { rot, seg = 14, aux = 0.2, lump = 0.35, seed = at[0] * 7 + at[2] * 3, wind = 0, phase = 0, b, into, lite = 0, ground } = {},
) {
  const d = Math.max(0, k.d - lite),
    n = [5, 7, seg][d],
    rows = [[1], [0.62, 1], [0.34, 0.62, 0.85, 1]][d],
    o = into ?? raw(),
    base = o.p.length / 3,
    c = rot ? Math.cos(rot[1] ?? 0) : 1,
    s = rot ? Math.sin(rot[1] ?? 0) : 0;
  const add = (x, y, z) => {
    if (ground) y += ground(at[0] + x, at[2] + z) - at[1];
    o.p.push(into ? at[0] + x : x, into ? at[1] + y : y, into ? at[2] + z : z);
    o.n.push(0, 1, 0);
    o.g.push(x, z);
    if (b) o.b.push(...b);
    if (into) o.w.push(wind);
  };
  add(0, h, 0);
  for (const t of rows)
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU,
        q = 1 + (noise3(Math.sin(a) * 1.3 + seed, t, Math.cos(a) * 1.3) - 0.5) * 2 * lump * t,
        x = Math.sin(a) * rx * t * q,
        z = Math.cos(a) * rz * t * q;
      add(x * c + z * s, h * Math.pow(Math.max(0, 1 - t * t), 0.6) - (t === 1 ? 0.004 : 0), z * c - x * s);
    }
  for (let j = 0; j < n; j++) o.i.push(base, base + 1 + j, base + 1 + ((j + 1) % n));
  for (let r = 0; r < rows.length - 1; r++)
    for (let j = 0; j < n; j++) {
      const a = base + 1 + r * n + j,
        e = base + 1 + r * n + ((j + 1) % n);
      o.i.push(a, a + n, e + n, a, e + n, e);
    }
  if (into) return o;
  smooth(o);
  return put(k, o, { at, rot: rot ? [rot[0] ?? 0, 0, rot[2] ?? 0] : undefined, kind: 'snow', color: 'snow', aux, wind, phase });
}

/** A crossed tie of dark palm cord where two sticks meet (shuro-nawa). dir: bearing it is seen from. */
export function ties(k, list, colour = 'ink') {
  const o = raw();
  for (const {
    at: [x, y, z],
    dir,
    r = 0.012,
  } of list) {
    const sx = Math.cos(dir),
      sz = -Math.sin(dir),
      fx = Math.sin(dir),
      fz = Math.cos(dir);
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const q = o.p.length / 3,
          w = r * 0.17;
        for (const e of [j / 3, (j + 1) / 3])
          for (const u of [-1, 1]) {
            const a = (e - 0.5) * 2,
              bulge = r * 0.95 * Math.sqrt(1 - a * a * 0.8);
            o.p.push(x + sx * (a * r * s) + fx * bulge, y + a * r + u * w, z + sz * (a * r * s) + fz * bulge);
            o.n.push(fx, 0.15, fz);
            o.g.push(e, u);
          }
        o.i.push(q, q + 3, q + 1, q, q + 2, q + 3);
      }
  }
  return put(k, o, { kind: 'straw', color: colour, phase: 0.4 });
}

const dir = new Vector3(),
  side = new Vector3(),
  v = new Vector3();
/** A blade-shaped leaf into raw arrays. a: bearing, el: elevation at the stalk, droop: how far it bends down. m: segments. */
export function leaf(o, x, y, z, a, el, L, W, droop, m, c, { tw = 0, w0 = 0.06, w1 = 0.2, s0 = 0.62, s1 = 1.1, floor = -99, b } = {}) {
  const at = o.p.length / 3;
  dir.set(Math.sin(a), 0, Math.cos(a));
  side.set(dir.z, 0, -dir.x);
  for (let j = 0; j <= m; j++) {
    const t = j / m,
      ang = el - droop * t * 0.62,
      w = W * (m === 1 ? [0.8, 0.25][j] : Math.pow(Math.sin(Math.PI * clamp(0.09 + t * 0.89)), 0.75));
    v.set(x, y + L * (Math.sin(el) * t - 0.42 * droop * t * t), z).addScaledVector(dir, L * t * Math.cos(el - droop * t * 0.3));
    v.y = Math.max(v.y, floor);
    for (const q of [-1, 1]) {
      o.p.push(v.x + side.x * q * w, v.y + tw * q * w, v.z + side.z * q * w);
      o.n.push(-dir.x * Math.sin(ang) - side.x * tw * 0.5, Math.cos(ang), -dir.z * Math.sin(ang) - side.z * tw * 0.5);
      o.g.push(t, q);
      o.c.push(c);
      o.s.push(lerp(s0, s1, t));
      o.w.push(lerp(w0, w1, t));
      if (b) o.b.push(...b);
    }
  }
  for (let j = 0; j < m; j++) {
    const q = at + j * 2;
    o.i.push(q, q + 3, q + 1, q, q + 2, q + 3);
  }
}

const n1 = new Vector3(),
  n2 = new Vector3();
/** One small leaf, a folded lozenge, broadest beyond the middle: base at p, tip along d, `up` is the side that sees the sky. */
function lozenge(o, p, d, up, L, W, c, s0, s1, w) {
  side.crossVectors(d, up).normalize();
  n1.crossVectors(side, d).normalize();
  const at = o.p.length / 3,
    q = [
      [0, 0, 0],
      [0.62, W, 0.3],
      [1, 0, -0.1],
      [0.62, -W, 0.3],
    ];
  for (const [t, x, h] of q) {
    o.p.push(
      p.x + d.x * L * t + side.x * x + n1.x * h * W,
      p.y + d.y * L * t + side.y * x + n1.y * h * W,
      p.z + d.z * L * t + side.z * x + n1.z * h * W,
    );
    n2.copy(n1)
      .addScaledVector(side, x > 0 ? -0.35 : x < 0 ? 0.35 : 0)
      .normalize();
    o.n.push(n2.x, n2.y, n2.z);
    o.g.push(t, x);
    o.c.push(c);
    o.s.push(lerp(s0, s1, t));
    o.w.push(w);
  }
  o.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
}

/** Clipped evergreen (azalea): a low mound of round heads, every twig ending in a rosette of small leaves, green and winter bronze, with cushions of snow between them. s: { x, y, z, r, h, k: squash, seed } */
export function dome(k, b) {
  const d = k.d,
    r = rng(`dome${b.seed}`),
    pad = new Pad({
      at: new Vector3(b.x, b.y - 0.012, b.z),
      a: b.r,
      b: b.r * b.k,
      h: b.h,
      yaw: b.seed,
      r,
      sway: 0.03,
      phase: b.seed % 1,
      load: 0.8,
    });
  pad.mass(k, {
    kind: 'needleMass',
    low: mix('pine', 'bark', 0.3),
    high: mix('moss', 'pine', 0.4),
    dark: d === 2 ? 0.8 : 0.95,
    shrink: d === 2 ? 0.008 : d ? 0.009 : 0.02,
    snow: 0.04,
  });
  if (k.cast) return;
  pad.snow(k);
  const o = raw(),
    up = new Vector3(0, 1, 0),
    q = new Vector3(),
    e = new Vector3(),
    n = [3, 5, 8][d],
    size = [2.6, 1.42, 0.82][d];
  for (const t of pad.sites(r, [0.15, 0.065, 0.028][d], 0.7)) {
    const c =
        r() < 0.4
          ? mix(mix('moss', 'bronze', 0.6), 'signal', r.range(0.12, 0.4))
          : mix('moss', r() < 0.5 ? 'reedDark' : 'pineLight', r.range(0.1, 0.8)),
      a0 = r() * TAU;
    side.crossVectors(t.d, Math.abs(t.d.y) < 0.9 ? up : q.set(1, 0, 0)).normalize();
    const u = side.clone(),
      w = new Vector3().crossVectors(t.d, u);
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 2.399963,
        f = i / n,
        open = lerp(1.2, 0.42, f);
      e.copy(t.d)
        .multiplyScalar(Math.cos(open))
        .addScaledVector(u, Math.sin(a) * Math.sin(open))
        .addScaledVector(w, Math.cos(a) * Math.sin(open))
        .normalize();
      q.copy(t.p).addScaledVector(t.d, 0.004 + 0.005 * f);
      const own = t.tone * r.range(0.62, 1.3);
      lozenge(
        o,
        q,
        e,
        t.d,
        r.range(0.015, 0.027) * size,
        r.range(0.0036, 0.0052) * size,
        i === n - 1 ? mix(c, 'reed', 0.35) : c,
        0.55 * own,
        1.3 * own,
        0.05,
      );
    }
  }
  put(k, o, { kind: 'leaf', color: 'pine', phase: b.seed % 1, snow: d === 2 ? 0.05 : 0.25 });
}

/** Bamboo grass (kumazasa): thin canes, each with a hand of broad leaves that spread and hang. The margins dry pale in winter, and the snow lies in the hollow of the leaves and presses the middle of the clump down. b: { x, y, z, sx, sz: slope of the ground, r, h, seed } */
export function sasa(k, b) {
  const d = k.d,
    r = rng(`sasa${b.seed}`),
    canes = [5, 8, 11][d],
    leaves = [3, 4, 5][d],
    seg = [1, 2, 4][d],
    o = raw(),
    sn = raw(),
    st = raw(),
    phase = b.seed % 1,
    tops = [],
    lie = (x, z) => (b.sx ?? 0) * (x - b.x) + (b.sz ?? 0) * (z - b.z); // it may stand on a slope
  for (let i = 0; i < canes; i++) {
    const a = i * 2.399963 + b.seed,
      f = Math.sqrt((i + 0.4) / canes),
      x0 = b.x + Math.sin(a) * b.r * 0.5 * f,
      z0 = b.z + Math.cos(a) * b.r * 0.5 * f,
      h = b.h * lerp(1.12, 0.72, f) * r.range(0.82, 1.15),
      lean = 0.1 + 0.42 * f,
      x = x0 + Math.sin(a) * h * lean,
      z = z0 + Math.cos(a) * h * lean,
      y0 = b.y + lie(x0, z0),
      y = y0 + h;
    tops.push([x, y, z, f]);
    if (d)
      needle(st, x0, y0 - 0.02, z0, (x - x0) / (h + 0.02), 1, (z - z0) / (h + 0.02), h + 0.02, 0.0024, {
        c: mix('reedDark', 'straw', 0.4),
        tip: 0.7,
        w0: 0,
        w1: 0.05,
        s0: 0.6,
        s1: 1,
      });
    for (let j = 0; j < leaves; j++) {
      const e = leaves === 1 ? 0 : (j / (leaves - 1)) * 2 - 1,
        az = a + e * r.range(1.1, 1.5) + r.range(-0.15, 0.15),
        el = lerp(0.62, 0.12, Math.abs(e)) - 0.3 * f + r.range(-0.15, 0.15),
        L = b.r * r.range(0.52, 0.74) * (j % 2 ? 0.88 : 1),
        W = L * r.range(0.115, 0.145) * (d === 0 ? 1.4 : 1),
        bend = r.range(0.7, 1.35),
        tw = r.range(-0.3, 0.3),
        c = mix('reedDark', 'pine', r.range(0.15, 0.7)),
        at = [x, y - 0.012 * j * (b.h / 0.13), z],
        low = b.y + lie(x + Math.sin(az) * L * 0.8, z + Math.cos(az) * L * 0.8);
      leaf(o, ...at, az, el, L, W, bend, seg, c, { tw, floor: low + 0.006 + 0.002 * j });
      if (r() < 0.55 && d) load(sn, d, ...at, az, el, L, W, bend, tw, low + 0.012 + 0.002 * j, r);
    }
  }
  put(k, o, { kind: 'blade', color: 'reedDark', aux: d ? 0.85 : 0.6, snow: 0, phase });
  put(k, st, { kind: 'needle', color: 'reedDark', phase });
  if (k.cast) return;
  put(k, sn, { kind: 'snow', color: 'snow', aux: 0.06, phase });
  const low = raw();
  // over the middle they run together into one quilt, with the leaves sticking out all round
  for (const [x, y, z, f] of tops)
    if (f < 0.6 || r() < 0.3) {
      const q = f < 0.6 ? r.range(0.21, 0.3) : r.range(0.09, 0.14);
      clump(
        low,
        d,
        [lerp(x, b.x, 0.2), y - 0.003, lerp(z, b.z, 0.2)],
        [b.r * q, 0.013 + b.r * q * 0.28, b.r * q * r.range(0.75, 1)],
        r() * 90,
      );
    }
  smooth(low);
  put(k, low, { kind: 'snow', color: 'snow', aux: 0.14, phase });
  // and what slid off lies round the foot
  drift(k, [b.x, 0, b.z], [b.r * 0.72, b.h * 0.24, b.r * 0.66], {
    aux: 0.1,
    lump: 0.5,
    seg: 14,
    phase,
    ground: (x, z) => b.y + lie(x, z) - 0.008,
  });
}
/** A pillow of snow held up by leaves: rounded above, sagging a little over the edge, closed all round. */
function clump(o, d, at, [rx, h, rz], seed) {
  const n = [4, 6, 9][d],
    rows =
      d === 2
        ? [
            [0.42, 0.92],
            [0.76, 0.66],
            [0.97, 0.18],
            [0.98, -0.3],
            [0.7, -0.5],
          ]
        : d
          ? [
              [0.62, 0.76],
              [1, 0.02],
              [0.8, -0.45],
            ]
          : [
              [0.72, 0.7],
              [1, -0.25],
            ],
    base = o.p.length / 3,
    add = (x, y, z) => {
      o.p.push(at[0] + x, at[1] + y, at[2] + z);
      o.n.push(0, 1, 0);
      o.g.push(x, z);
      o.w.push(0.06);
    };
  add(0, h, 0);
  for (const [t, y] of rows)
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + seed,
        q = t * (1 + (noise3(Math.sin(a) * 1.4 + seed, y, Math.cos(a) * 1.4) - 0.5) * 0.9);
      add(Math.sin(a) * rx * q, h * y * (1 + (noise3(Math.sin(a) + seed, 5, Math.cos(a)) - 0.5) * 0.7), Math.cos(a) * rz * q);
    }
  if (d) add(0, -h * 0.36, 0);
  const last = base + 1 + rows.length * n;
  for (let j = 0; j < n; j++) {
    const j1 = (j + 1) % n;
    o.i.push(base, base + 1 + j, base + 1 + j1);
    for (let i = 0; i < rows.length - 1; i++) {
      const a = base + 1 + i * n + j,
        e = base + 1 + i * n + j1;
      o.i.push(a, a + n, e + n, a, e + n, e);
    }
    if (d) o.i.push(last - n + j, last, last - n + j1);
  }
}
/** Snow in the hollow of a leaf: a long cushion, thickest where the leaf begins to bend. */
function load(o, d, x, y, z, a, el, L, W, droop, tw, floor, r) {
  const m = [1, 2, 4][d],
    at = o.p.length / 3,
    t0 = r.range(0.02, 0.12),
    t1 = r.range(0.55, 0.86),
    H = r.range(0.005, 0.011);
  dir.set(Math.sin(a), 0, Math.cos(a));
  const sx = dir.z,
    sz = -dir.x;
  for (let j = 0; j <= m; j++) {
    const f = j / m,
      t = lerp(t0, t1, f),
      full = Math.pow(Math.sin(Math.PI * clamp(0.09 + t * 0.89)), 0.75),
      w = W * full * 0.8 * (j === 0 || j === m ? 0.45 : r.range(0.8, 1.05)),
      h = 0.0016 + H * Math.sin(Math.PI * clamp(0.12 + f * 0.76)),
      py = Math.max(floor, y + L * (Math.sin(el) * t - 0.42 * droop * t * t)),
      l = L * t * Math.cos(el - droop * t * 0.3);
    for (const q of [-1, 0, 1]) {
      o.p.push(x + dir.x * l + sx * q * w, py + tw * q * w + (q ? 0.0012 : h), z + dir.z * l + sz * q * w);
      o.n.push(sx * q * 0.7, 0.72, sz * q * 0.7);
      o.g.push(t, q);
      o.w.push(lerp(0.06, 0.2, t));
    }
  }
  for (let j = 0; j < m; j++)
    for (const q of [0, 1]) {
      const e = at + j * 3 + q;
      o.i.push(e, e + 4, e + 1, e, e + 3, e + 4);
    }
}
