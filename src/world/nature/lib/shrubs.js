import { Vector3 } from 'three';
import { TAU, lerp, rng } from '../../../core/random.js';
import { mix, needle, put, raw, smooth } from './shape.js';
import { drift } from './small.js';

// What grows low down along the Bow and the Elbow, as it looks in winter: red osier dogwood, whose stems are the reddest thing on the river from November
// to April, wild rose with its hips, and rough fescue, the grass of these foothills, pale as straw over the snow.
//
// b: { x, y, z, sx, sz: slope of the ground, r, h, seed }. Every stem and blade is a sliver that turns to the eye (kind 'needle').
const GA = 2.399963,
  d3 = new Vector3(),
  p = new Vector3(),
  side = new Vector3();
const lie = (b, x, z) => (b.sx ?? 0) * (x - b.x) + (b.sz ?? 0) * (z - b.z);

/** A stem out of n straight parts from p along d3, bent a little toward `pull` at every joint. Leaves p at its tip. each(i, t) is called at the joints. */
function stem(o, r, n, len, half, { c, tip = 0.4, pull = [0, 1, 0], tug = 0.2, kink = 0.1, w0 = 0, w1 = 0.1, s0 = 0.75, s1 = 1.05 }, each) {
  for (let i = 0; i < n; i++) {
    const l = (len / n) * r.range(0.88, 1.12),
      t0 = i / n,
      t1 = (i + 1) / n;
    needle(o, p.x, p.y, p.z, d3.x, d3.y, d3.z, l, half * lerp(1, tip, t0), {
      c,
      tip: lerp(1, tip, t1) / lerp(1, tip, t0),
      w0: lerp(w0, w1, t0),
      w1: lerp(w0, w1, t1),
      s0: lerp(s0, s1, t0),
      s1: lerp(s0, s1, t1),
      g0: 0.4 + 0.4 * t0,
      g1: 0.4 + 0.4 * t1,
    });
    p.addScaledVector(d3, l);
    each?.(i, t1);
    d3.x += pull[0] * tug + r.range(-kink, kink);
    d3.y += pull[1] * tug + r.range(-kink, kink) * 0.6;
    d3.z += pull[2] * tug + r.range(-kink, kink);
    d3.normalize();
  }
}

/** Red osier dogwood: a sheaf of straight red rods, forked in pairs, darker below and brightest where they grew last summer. */
export function osier(k, b) {
  const d = k.d,
    r = rng(`osier${b.seed}`),
    o = raw(),
    phase = b.seed % 1,
    n = Math.round([10, 17, 27][d] * (b.r / 0.2)),
    at = new Vector3(),
    way = new Vector3();
  for (let i = 0; i < n; i++) {
    const a = i * GA + b.seed,
      f = Math.sqrt((i + 0.5) / n),
      x = b.x + Math.sin(a) * b.r * 0.42 * f,
      z = b.z + Math.cos(a) * b.r * 0.42 * f,
      len = b.h * lerp(1.12, 0.74, f) * r.range(0.78, 1.16),
      red = mix('signal', 'crimson', r.range(0.1, 0.9)),
      c = mix(red, 'bark', r.range(0, 0.35)),
      w = 0.12 * (len / 0.3),
      half = [0.0062, 0.0036, 0.0027][d];
    p.set(x, b.y + lie(b, x, z) - 0.02, z);
    d3.set(Math.sin(a) * (0.12 + 0.62 * f), 1, Math.cos(a) * (0.12 + 0.62 * f)).normalize();
    stem(o, r, d ? 3 : 1, len, half, { c, tip: 0.45, tug: 0.1, w1: w, s0: 0.5, s1: 1.15 }, (j, t) => {
      if (d === 0 || t > 0.95 || (d === 1 && j !== 1)) return;
      // side shoots come in pairs
      at.copy(p);
      way.copy(d3);
      const q = r() * TAU;
      for (const s of [-1, 1]) {
        p.copy(at);
        side.set(Math.sin(q) * s, 0.15, Math.cos(q) * s);
        d3.copy(way).addScaledVector(side, 0.62).normalize();
        stem(o, r, d === 2 ? 2 : 1, len * r.range(0.3, 0.46) * (1.2 - t * 0.5), half * 0.66, {
          c: red,
          tip: 0.35,
          tug: 0.24,
          w0: w * t,
          w1: w * 1.25,
          s0: 0.95,
          s1: 1.25,
        });
      }
      p.copy(at);
      d3.copy(way);
    });
  }
  put(k, o, { kind: 'needle', color: 'signal', phase });
  if (k.cast) return;
  drift(k, [b.x, 0, b.z], [b.r * 0.62, 0.03 + b.h * 0.09, b.r * 0.56], {
    aux: 0.1,
    lump: 0.5,
    seg: 12,
    phase,
    ground: (x, z) => b.y + lie(b, x, z) - 0.008,
  });
}

/** Wild rose, the flower of Alberta, as it stands in the snow: a tangle of arching brown canes hung with red hips, each with a cap of snow. */
export function briar(k, b) {
  const d = k.d,
    r = rng(`briar${b.seed}`),
    o = raw(),
    sn = raw(),
    phase = b.seed % 1,
    n = [9, 15, 24][d],
    hips = [];
  for (let i = 0; i < n; i++) {
    const a = i * GA + b.seed,
      f = Math.sqrt((i + 0.5) / n),
      x = b.x + Math.sin(a) * b.r * 0.4 * f,
      z = b.z + Math.cos(a) * b.r * 0.4 * f,
      len = (b.h + b.r * 0.55) * r.range(0.8, 1.2),
      c = mix('rust', 'bark', r.range(0.25, 0.85)),
      b0 = a + r.range(-0.7, 0.7);
    p.set(x, b.y + lie(b, x, z) - 0.02, z);
    d3.set(Math.sin(b0) * (0.2 + 0.5 * f), 1, Math.cos(b0) * (0.2 + 0.5 * f)).normalize();
    // it climbs, leans over and comes down again
    stem(
      o,
      r,
      [2, 4, 6][d],
      len,
      [0.0052, 0.003, 0.0022][d],
      {
        c,
        tip: 0.4,
        pull: [Math.sin(b0) * 0.5, -0.75, Math.cos(b0) * 0.5],
        tug: [0.55, 0.34, 0.24][d],
        kink: 0.14,
        w1: 0.07,
        s0: 0.6,
        s1: 1.1,
      },
      (j, t) => {
        if (t > 0.35 && r() < [0.9, 0.55, 0.5][d]) hips.push([p.x + r.range(-0.006, 0.006), p.y + 0.006, p.z + r.range(-0.006, 0.006)]);
      },
    );
  }
  put(k, o, { kind: 'needle', color: 'rust', phase });
  if (k.cast) return;
  for (const at of hips) {
    const R = r.range(0.0062, 0.0088) * [1.5, 1.15, 1][d];
    k.ball(R, { at, scale: [1, 1.22, 1], sub: 1, kind: 'leaf', color: mix('signal', 'crimson', r()), phase, snow: 0, wind: 0.05 });
    if (d && r() < 0.6) drift(k, [at[0], at[1] + R * 0.8, at[2]], [R * 0.95, R * 0.8, R * 0.95], { into: sn, seg: 7, lite: 1, wind: 0.05 });
  }
  smooth(sn);
  put(k, sn, { kind: 'snow', color: 'snow', aux: 0.12, phase });
  for (let i = 0; i < 2; i++)
    drift(k, [b.x + r.range(-0.4, 0.4) * b.r, 0, b.z + r.range(-0.4, 0.4) * b.r], [b.r * 0.6, 0.02 + b.h * 0.16, b.r * 0.5], {
      aux: 0.1,
      lump: 0.5,
      seg: 12,
      phase,
      ground: (x, z) => b.y + lie(b, x, z) - 0.008,
    });
}

/** Rough fescue: a tussock as round as a cushion. The old blades stand and hang over all round, and the snow lies in the middle. */
export function fescue(k, b) {
  const d = k.d,
    r = rng(`fescue${b.seed}`),
    o = raw(),
    phase = b.seed % 1,
    n = [14, 34, 76][d];
  for (let i = 0; i < n; i++) {
    const a = i * GA + b.seed,
      f = Math.sqrt((i + 0.5) / n),
      x = b.x + Math.sin(a) * b.r * 0.3 * f,
      z = b.z + Math.cos(a) * b.r * 0.3 * f,
      len = (b.h * 1.25 + b.r * 0.3 * f) * r.range(0.7, 1.15),
      c = mix(mix('straw', 'hay', r.range(0, 0.7)), 'canvasDark', r.range(0, 0.55));
    p.set(x, b.y + lie(b, x, z) - 0.012, z);
    d3.set(Math.sin(a) * (0.1 + 0.85 * f), 1, Math.cos(a) * (0.1 + 0.85 * f)).normalize();
    stem(o, r, [1, 2, 4][d], len, [0.0056, 0.0026, 0.0017][d], {
      c,
      tip: 0.16,
      pull: [Math.sin(a) * 0.5, -1, Math.cos(a) * 0.5],
      tug: [0, 0.3, 0.2][d] * f,
      kink: 0.06,
      w1: 0.16,
      s0: 0.55,
      s1: 1.15,
    });
  }
  // a few stalks have kept their ears
  if (d)
    for (let i = 0; i < (d === 2 ? 7 : 4); i++) {
      const a = i * GA * 2 + b.seed;
      p.set(b.x + Math.sin(a) * b.r * 0.12, b.y - 0.01, b.z + Math.cos(a) * b.r * 0.12);
      d3.set(Math.sin(a) * 0.26, 1, Math.cos(a) * 0.26).normalize();
      stem(o, r, 2, b.h * r.range(1.5, 1.9), 0.0014, { c: mix('straw', 'canvasDark', 0.4), tip: 0.7, w1: 0.26, tug: 0.05, kink: 0.05 });
      for (let j = 0; j < (d === 2 ? 6 : 2); j++)
        needle(
          o,
          p.x,
          p.y - j * 0.008,
          p.z,
          Math.sin(a + j * 2) * 0.35,
          0.93,
          Math.cos(a + j * 2) * 0.35,
          0.02,
          d === 2 ? 0.0022 : 0.0036,
          { c: mix('straw', 'hay', 0.5), tip: 0.3, w0: 0.26, w1: 0.3 },
        );
    }
  put(k, o, { kind: 'needle', color: 'straw', phase });
  if (k.cast) return;
  drift(k, [b.x, 0, b.z], [b.r * 0.34, b.h * 0.5, b.r * 0.3], {
    aux: 0.12,
    lump: 0.6,
    seg: 10,
    phase,
    ground: (x, z) => b.y + lie(b, x, z) - 0.006,
  });
}
