import { Vector3 } from 'three';
import { ANCHORS, DOME, DOWNTOWN, GROUND, POPLARS, ROCKIES, SPRUCES, TRACK } from '../../core/layout.js';
import { TAU, clamp, fbm3, lerp, noise3, rng, smoothstep } from '../../core/random.js';
import { nextFrame } from '../../core/context.js';
import { domeDistance } from '../../core/heightfield.js';
import { groveOf } from './lib/grove.js';
import { glassAt, mix, needle, put, raw } from './lib/shape.js';

// The forest at the foot of the Rockies: some 1900 small conifers, no two alike, baked into tiles of the grove's one draw call.
// Dense and dark in the hollows, breaking up into groups and then single wind-bent dwarfs at a ragged treeline; taller along the glass at the
// back, where it closes the edge of the world. Spruces and firs carry snow in steps; the larches between them stand bare and russet.
const MOUNTAIN = 1560,
  EDGE = 360,
  TILE = 1.3;

// What must stay free: buildings, their yards, and the garden trees.
const KEEP = [
  ['barns', 1.3],
  ['station', 1.2],
  ['tower', 0.8],
  ['jump', 1.3],
  ['wheel', 1.6],
  ['midway', 1.3],
  ['sled', 1.1],
];

/** The railway, the blocks of downtown and the road round the Dome stay clear: is this place d away from all of them? */
export function offTrail(x, z, d) {
  for (let i = 1; i < TRACK.length; i++) {
    const [ax, az] = TRACK[i - 1],
      [bx, bz] = TRACK[i],
      t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < d) return false;
  }
  const a = Math.atan2(x - DOME.x, DOME.z - z),
    q = domeDistance(x, z);
  return q > 5.2 && !(a > DOWNTOWN.a0 - 0.05 && a < DOWNTOWN.a1 + 0.05 && q < DOWNTOWN.d1 + 0.25);
}

function plant(ctx) {
  const { terrain } = ctx,
    r = rng('forest'),
    trees = [],
    grid = new Map(),
    cell = 0.13,
    key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  const keep = [
    ...KEEP.filter(([id]) => ANCHORS[id]).map(([id, d]) => [ANCHORS[id].x, ANCHORS[id].z, d]),
    ...[...SPRUCES, ...POPLARS].map((p) => [p.x, p.z, 0.4]),
  ];
  const free = (x, z, gap) => {
    for (const [a, b, d] of keep) if ((a - x) ** 2 + (b - z) ** 2 < d * d) return false;
    const i = Math.floor(x / cell),
      j = Math.floor(z / cell);
    for (let u = -1; u <= 1; u++)
      for (let v = -1; v <= 1; v++)
        for (const t of grid.get(`${i + u},${j + v}`) || []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < gap * gap) return false;
    return true;
  };
  const add = (t) => {
    const id = key(t.x, t.z);
    if (!grid.has(id)) grid.set(id, []);
    grid.get(id).push(t);
    trees.push(t);
  };
  // on the mountain
  for (let n = 0, tries = 0; n < MOUNTAIN && tries < 26000; tries++) {
    const a = r.range(-1.42, 1.42),
      d = r.range(ROCKIES.inner - 0.7, 8.9),
      x = Math.sin(a) * d,
      z = -Math.cos(a) * d,
      y = terrain.heightAt(x, z),
      h = y - GROUND;
    if (h < 0.1 || h > 2 || Math.hypot(x, z) > glassAt(y + 0.3, 0.16)) continue;
    const e = 0.22,
      hollow = clamp(
        ((terrain.heightAt(x + e, z) + terrain.heightAt(x - e, z) + terrain.heightAt(x, z + e) + terrain.heightAt(x, z - e)) / 4 - y) * 14,
        -1,
        1,
      );
    const line = 1.18 + 0.62 * (fbm3(a * 5, 2.2, d * 0.3, 3) - 0.5) * 2 + 0.3 * hollow,
      clump = smoothstep(0.38, 0.54, fbm3(x * 0.95 + 4, 8.1, z * 0.95, 3) + 0.16 * hollow);
    const up = (h - line) / 0.42,
      dens = up < 0 ? (0.05 + 0.95 * clump) * smoothstep(0.1, 0.3, h) : 0.13 * Math.exp(-up * 2.6);
    if (r() > dens || !offTrail(x, z, 0.42)) continue;
    const high = clamp((h - 0.45) / Math.max(0.3, line - 0.45)),
      s = lerp(0.3, 0.15, high) * r.range(0.72, 1.2) * (up > 0 ? 0.72 : 1);
    if (!free(x, z, 0.045 + s * 0.17)) continue; // crowns touch: a wood, not an orchard
    const warm = noise3(x * 0.8 + 9, 1, z * 0.8),
      kind = warm > 0.6 && r() < 0.55 && h > 0.5 ? 'larch' : noise3(x * 1.4, 6, z * 1.4) > 0.52 ? 'hemlock' : 'fir';
    add({ x, y, z, s, kind, bend: high * r.range(0.4, 1), up, seed: r() });
    n++;
  }
  // along the glass, behind and beside the mountain: older and taller
  for (let n = 0, tries = 0; n < EDGE && tries < 9000; tries++) {
    const a = r() * TAU,
      x0 = Math.sin(a),
      z0 = Math.cos(a);
    if (z0 > 0.12) continue;
    const s = r.range(0.34, 0.62),
      y1 = terrain.heightAt(x0 * 8.6, z0 * 8.6),
      R = glassAt(y1 + s, 0.17 + s * 0.1) - 1.05 * Math.pow(r(), 1.7),
      x = x0 * R,
      z = z0 * R,
      y = terrain.heightAt(x, z);
    if (y - GROUND > 1.2 || fbm3(x * 0.7, 3.1, z * 0.7, 2) < 0.4 || !offTrail(x, z, 0.5) || !free(x, z, 0.08 + s * 0.17)) continue;
    add({ x, y, z, s, kind: r() < 0.62 ? 'fir' : 'hemlock', bend: 0.1, up: -1, seed: r() });
    n++;
  }
  return trees;
}

/** One tree into the tile's raw arrays: F foliage, S snow, W wood. Tiers are ragged skirts with a cap of snow each. */
function tree(F, S, W, t, d) {
  const r = rng(`t${t.seed}`),
    { x, y, z, s } = t,
    dark = mix('cedar', 'pine', r()),
    deep = mix(dark, 'riverBlue', 0.2 * r()),
    bx = -0.16 * t.bend * s,
    bz = -0.1 * t.bend * s,
    y0 = y - 0.02;
  const w = (f) => 0.16 * f * f * clamp(s * 3);
  if (t.kind === 'larch') {
    // bare in winter: a mast and fine arms that sag and turn up again, the colour of rust
    const H = s * 1.12,
      fine = clamp(s / 0.34, 0.42, 1),
      tone = () => mix(mix('bark', 'strawDark', r.range(0.05, 0.45)), 'weathered', r.range(0.1, 0.45));
    needle(W, x, y0, z, bx / H, 1, bz / H, H, d ? 0.0074 * fine : 0.009, { c: mix('bark', 'walnut', 0.3), tip: 0.12, w0: 0, w1: w(1) });
    const n = d === 2 ? 30 : d ? 18 : 7;
    for (let i = 0; i < n; i++) {
      const f = lerp(0.2, 0.96, (i + r.range(-0.35, 0.35)) / n),
        a = i * 2.4 + t.seed * 9 + r.range(-0.4, 0.4),
        len = s * 0.4 * Math.pow(1.05 - f, 0.75) * r.range(0.55, 1.3),
        px = x + bx * f,
        py = y0 + H * f,
        pz = z + bz * f,
        c = tone(),
        q = { c, w0: w(f), w1: w(f) + 0.02, s0: 0.8, s1: 1.15 };
      if (!d) {
        needle(W, px, py, pz, Math.sin(a) * 0.93, 0.3, Math.cos(a) * 0.93, len, 0.0055, { ...q, tip: 0.2 });
        continue;
      }
      const e = r.range(-0.26, 0.1),
        l = len * 0.56,
        sa = Math.sin(a),
        ca = Math.cos(a),
        b = a + r.range(-0.35, 0.35),
        up = r.range(0.25, 0.75),
        ex = px + sa * l,
        ey = py + e * l,
        ez = pz + ca * l;
      needle(W, px, py, pz, sa, e, ca, l, 0.0034 * fine, { ...q, tip: 0.72 });
      needle(W, ex, ey, ez, Math.sin(b) * 0.86, up, Math.cos(b) * 0.86, len * 0.5, 0.0025 * fine, { ...q, tip: 0.2 });
      // a line of snow on every other arm
      if (r() < 0.4)
        needle(W, px + sa * l * 0.15, py + e * l * 0.15 + 0.0026 * fine, pz + ca * l * 0.15, sa, e, ca, l * 0.8, 0.0022 * fine, {
          ...q,
          c: 'snow',
          tip: 0.5,
          s0: 1,
          s1: 1,
        });
      if (d === 2)
        for (const u of [0.45, 0.8, 1]) {
          const g = a + r.sign() * r.range(0.5, 1);
          needle(
            W,
            px + sa * l * u,
            py + e * l * u,
            pz + ca * l * u,
            Math.sin(g) * 0.9,
            r.range(0, 0.5),
            Math.cos(g) * 0.9,
            len * r.range(0.18, 0.36),
            0.0019 * fine,
            { ...q, tip: 0.3 },
          );
        }
    }
    return;
  }
  const fir = t.kind === 'fir',
    near = d === 2,
    R0 = s * (fir ? 0.27 : 0.36) * r.range(0.86, 1.14),
    rot = r() * TAU,
    nod = d && !fir ? 0.05 * s : 0,
    lean = r() * TAU;
  const X = (f) => x + bx * f * f + Math.sin(lean) * nod * smoothstep(0.7, 1, f),
    Z = (f) => z + bz * f * f + Math.cos(lean) * nod * smoothstep(0.7, 1, f);
  /** A vertex of tree `o`: bearing a, R from the mast, f up it; [nx, ny] its normal, outward and up. */
  const at = (o, a, R, f, nx, ny, w0, c, sh) => {
    const sa = Math.sin(a),
      ca = Math.cos(a);
    o.p.push(X(f) + sa * R, y0 + s * f, Z(f) + ca * R);
    o.n.push(sa * nx, ny, ca * nx);
    o.g.push(R, a);
    o.w.push(w0);
    if (c != null) {
      o.c.push(c);
      o.s.push(sh);
    }
    return o.p.length / 3 - 1;
  };
  if (!d) {
    // across the globe: two ragged skirts and a cap
    const n = s > 0.22 ? 5 : 4;
    for (const [lo, hi, R] of [
      [0.12, 0.64, R0],
      [0.4, 1, R0 * 0.72],
    ]) {
      const top = at(F, 0, 0, hi, 0, 1, w(hi), dark, 0.62),
        a0 = rot + lo * 5,
        q = Array.from({ length: n }, () => r.range(0.8, 1.2));
      q.forEach((u, j) => at(F, a0 + (j / n) * TAU, R * u, lo - (u - 1) * 0.1, 0.86, 0.5, w(lo), dark, 0.98));
      for (let j = 0; j < n; j++) F.i.push(top, top + 1 + j, top + 1 + ((j + 1) % n));
      if (lo > 0.2) {
        const c = at(S, 0, 0, hi - 0.02 + 0.012 / s, 0, 1, w(hi));
        q.forEach((u, j) => {
          const e = r.range(0.32, 0.68);
          at(S, a0 + (j / n) * TAU, R * u * e, lerp(hi, lo, e) + 0.014 / s, 0.5, 0.86, w(lo));
        });
        for (let j = 0; j < n; j++) S.i.push(c, c + 1 + j, c + 1 + ((j + 1) % n));
      }
    }
    return;
  }
  // Tiers of fronds: every frond springs from the mast, arches over its own ridge and hangs at the tip; snow lies along the ridge and leaves the flanks green.
  const N = near ? (fir ? 7 : 6) : s < 0.2 ? 3 : 4,
    n = near ? 6 : 5,
    up = 0.011 / s;
  needle(W, x, y0, z, 0, 1, 0, s * 0.4, s * 0.03, { c: mix('bark', 'walnut', 0.4), tip: 0.8, w0: 0, w1: 0 });
  // the leader stands bare above its snow
  needle(W, X(0.88), y0 + s * 0.88, Z(0.88), (X(1) - X(0.88)) * 6, 1, (Z(1) - Z(0.88)) * 6, s * 0.15, 0.0028, {
    c: mix(dark, 'pineLight', 0.3),
    tip: 0.35,
    w0: w(0.9),
    w1: w(1),
    s0: 0.7,
    s1: 1,
  });
  for (let i = 0; i < N; i++) {
    const f = i / N,
      lo = lerp(0.12, near ? 0.86 : 0.76, Math.pow(f, 0.9)) + (r() - 0.5) * 0.03,
      hi = Math.min(0.95, lo + (near ? lerp(0.27, 0.13, f) : lerp(0.46, 0.24, f))),
      R = R0 * lerp(1, near ? 0.2 : 0.34, Math.pow(f, 0.9)) * r.range(0.86, 1.12),
      a0 = rot + i * 1.9,
      sh = lerp(0.74, 1.06, f),
      W0 = w(lo),
      half = Math.PI / n;
    const top = at(F, 0, 0, hi, 0, 1, w(hi), dark, 0.5 * sh),
      arms = Array.from({ length: n }, (_, j) => {
        const a = a0 + ((j + r.range(-0.2, 0.2)) / n) * TAU,
          q = R * r.range(0.8, 1.16),
          sag = lo - (0.02 + 0.035 * r()) * (fir ? 1 : 1.5);
        return {
          a,
          q,
          sag,
          gap: at(F, a - half, q * (near ? 0.36 : 0.44), lerp(hi, lo, 0.56), 0.7, 0.4, W0, deep, 0.36 * sh),
          ridge: at(F, a, q * 0.56, lerp(hi, lo, 0.4), 0.5, 0.86, W0, dark, 0.86 * sh),
          tip: at(F, a, q, sag, 0.9, 0.35, W0, mix(dark, 'pineLight', 0.3), 1.12 * sh),
        };
      });
    arms.forEach((m, j) => {
      const g = arms[(j + 1) % n].gap;
      F.i.push(top, m.gap, m.ridge, top, m.ridge, g, m.gap, m.tip, m.ridge, m.ridge, m.tip, g);
    });
    // the snow: one tongue along each frond, joined round the mast; now and then one has slid off
    const cap = at(S, 0, 0, hi - 0.03 + up, 0, 1, w(hi)),
      tongues = arms.map((m) => {
        const bare = r() < 0.14,
          g = at(S, m.a - half, m.q * r.range(0.12, 0.24), lerp(hi, lo, 0.2) + up, 0.5, 0.86, W0);
        if (!near || bare) {
          const u = bare ? 0.26 : 0.56;
          return { g, t: at(S, m.a, m.q * u, lerp(hi, lo, u * 0.72) + up, 0.5, 0.86, W0) };
        }
        const u = r.range(0.62, 0.92),
          side = (e) => at(S, m.a + e * 0.42 * half, m.q * 0.52, lerp(hi, lo, 0.5) + up * 0.5, 0.6, 0.6, W0);
        return {
          g,
          t: at(S, m.a, m.q * u, lerp(lerp(hi, lo, 0.4), m.sag, (u - 0.56) / 0.44) + up * 0.7, 0.62, 0.78, W0),
          k: at(S, m.a, m.q * 0.5, lerp(hi, lo, 0.36) + up * 1.5, 0.25, 0.97, W0),
          a: side(-1),
          b: side(1),
        };
      });
    tongues.forEach((m, j) => {
      const g = tongues[(j + 1) % n].g;
      if (m.k) S.i.push(cap, m.g, m.k, cap, m.k, g, m.g, m.a, m.k, m.k, m.b, g, m.a, m.t, m.k, m.k, m.t, m.b);
      else S.i.push(cap, m.g, m.t, cap, m.t, g);
    });
    if (near)
      for (const m of arms)
        for (let e = 0; e < 5; e++) {
          // twigs along both edges of a frond
          const u = 0.42 + (0.58 * ((e >> 1) + 0.5)) / 3,
            sd = e & 1 ? 1 : -1,
            sa = Math.sin(m.a),
            ca = Math.cos(m.a),
            wd = m.q * 0.24 * (1 - u) * sd,
            b = m.a + sd * lerp(0.95, 0.25, u);
          needle(
            W,
            X(lo) + sa * m.q * u + ca * wd,
            y0 + s * lerp(lerp(hi, lo, 0.4), m.sag, (u - 0.42) / 0.58) - 0.004,
            Z(lo) + ca * m.q * u - sa * wd,
            Math.sin(b) * 0.92,
            -0.36,
            Math.cos(b) * 0.92,
            m.q * lerp(0.34, 0.24, u) + 0.008,
            0.0036,
            { c: mix(dark, 'pineLight', 0.6 * r()), tip: 0.3, w0: W0, w1: W0 + 0.03, s0: 0.6, s1: 1.12 },
          );
        }
  }
}

function build(k, list) {
  if (k.cast) {
    // three-sided spires are enough to darken the snow
    const o = raw();
    for (const t of list) {
      const R = t.s * (t.kind === 'larch' ? 0.07 : 0.27),
        i = o.p.length / 3;
      o.p.push(t.x - 0.16 * t.bend * t.s, t.y + t.s * 0.97, t.z);
      o.n.push(0, 1, 0);
      o.g.push(0, 0);
      for (let j = 0; j < 3; j++) {
        const a = t.seed * 9 + (j / 3) * TAU;
        o.p.push(t.x + Math.sin(a) * R, t.y + t.s * 0.1, t.z + Math.cos(a) * R);
        o.n.push(0, 1, 0);
        o.g.push(0, 0);
      }
      for (let j = 0; j < 3; j++) o.i.push(i, i + 1 + j, i + 1 + ((j + 1) % 3));
    }
    put(k, o, { kind: 'boughs', color: 'cedar', phase: 0.5 });
    return;
  }
  const F = raw(),
    S = raw(),
    W = raw(),
    phase = list[0].seed;
  for (const t of list) tree(F, S, W, t, k.d);
  put(k, F, { kind: 'boughs', color: 'cedar', phase, snow: k.d ? 0.32 : 0.42 });
  put(k, S, { kind: 'snow', color: 'snow', phase, aux: 0.1 });
  put(k, W, { kind: 'needle', color: 'bark', phase });
}

/** One tile of it, for the workshop (core/works/bench.js). */
export const thicket = (list) => (k) => build(k, list);

export default {
  id: 'forest',
  order: 47,
  async init(ctx) {
    const grove = groveOf(ctx),
      trees = plant(ctx),
      tiles = new Map();
    this.trees = trees;
    for (const t of trees) {
      const id = `${Math.floor(t.x / TILE)},${Math.floor(t.z / TILE)}`;
      if (!tiles.has(id)) tiles.set(id, []);
      tiles.get(id).push(t);
    }
    await nextFrame();
    let n = 0;
    for (const [id, list] of tiles) {
      const centre = list.reduce((v, t) => v.add(t), new Vector3()).divideScalar(list.length),
        radius = Math.max(...list.map((t) => Math.hypot(t.x - centre.x, t.z - centre.z)));
      grove.add({
        id: `forest${id}`,
        centre,
        radius,
        build: (k) => build(k, list),
        recipe: ['forest', list],
        near: 0.75,
        mid: 4.4,
        lazy: true,
      });
      if (++n % 10 === 0) await nextFrame();
    }
    grove.commit();
  },
};
