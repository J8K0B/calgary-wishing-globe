import { Vector3 } from 'three';
import { clamp, smoothstep as ss, lerp, makeRng } from '../../../core/random.js';
import { Flesh, flowField, mix3 } from './flesh.js';
import { lay, eyeAxes, eyeball, lid, mirrored, norm, cross } from './parts.js';
import { limb } from '../lib/sculpt.js';

// A red-tailed hawk, 0.5 from wing tip to wing tip. Beak toward +z, back up, left wing toward +x; at rest it glides.
// Every flight feather is there: ten primaries and twelve secondaries to a wing, rows of coverts over their roots, a thumb of three, and twelve in the tail.
// What a bird watcher looks for: the brick red tail with one thin dark band, a belt of streaks across the pale belly, and a dark bar along the front of the
// wing, seen from below.
const BONES = {
  root: [null, [0, 0, 0]],
  body: ['root', [0, 0, 0]],
  neck: ['body', [0, 0.006, 0.05]],
  head: ['neck', [0, 0.01, 0.066]],
  bill: ['head', [0, 0.003, 0.09]],
  tail: ['body', [0, 0.0025, -0.05]],
  tailL: ['tail', [0.004, 0.0025, -0.054]],
  tailR: ['tail', [-0.004, 0.0025, -0.054]],
};
const EYE_R = 0.0044,
  eyeAt = (s) => [s * 0.0112, 0.0132, 0.0868],
  EYE_OUT = [0.8, 0.08, 0.6];
for (const [s, c] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  BONES[`lid${c}`] = ['head', eyeAt(s)];
  BONES[`w1${c}`] = ['body', [s * 0.02, 0.0125, 0.034]];
  BONES[`w2${c}`] = [`w1${c}`, [s * 0.075, 0.014, 0.018]];
  BONES[`w3${c}`] = [`w2${c}`, [s * 0.14, 0.0155, 0.044]];
  BONES[`w4${c}`] = [`w3${c}`, [s * 0.196, 0.0155, 0.022]];
  BONES[`shut${c}`] = ['body', [s * 0.02, 0.011, 0.034]];
  BONES[`leg${c}`] = ['body', [s * 0.012, -0.013, -0.01]];
  BONES[`foot${c}`] = [`leg${c}`, [s * 0.012, -0.02, -0.052]];
}
export const HAWK_BONES = BONES;
export const HAWK_HINGE = [1, -1].map((s) => new Vector3(...eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [0, -0.25, 0.97]).h));
const B = Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i]));

const C = {
  back: [88, 62, 46],
  edge: [146, 112, 80],
  dark: [60, 43, 36],
  cream: [232, 214, 182],
  rust: [156, 100, 62],
  under: [224, 204, 172],
  beak: [64, 66, 76],
  cere: [226, 176, 58],
  foot: [222, 170, 60],
  tail: [172, 78, 42],
  tailUnder: [226, 172, 140],
  head: [112, 76, 52],
  claw: [36, 32, 36],
};
const bump = (x, a, w) => Math.exp(-(((x - a) / w) ** 2));

// ---- the body -----------------------------------------------------------------------------------
function clay() {
  const c = new Flesh({ blend: 0.01, color: 'horse', bone: B.body, skinBlend: 0.018 });
  c.chain(
    [
      [0, 0.006, 0.06, 0.015, 0.0155],
      [0, 0.0005, 0.036, 0.023, 0.023],
      [0, -0.0028, 0.006, 0.024, 0.0235],
      [0, -0.001, -0.026, 0.019, 0.0175],
      [0, 0.002, -0.052, 0.0112, 0.008],
      [0, 0.0026, -0.072, 0.006, 0.0028],
    ],
    {
      bones: [
        [0, B.neck],
        [0.9, B.body],
        [3.3, B.body],
        [4, B.tail],
        [5, B.tail],
      ],
      blend: 0.012,
    },
  );
  c.ball([0, 0.0108, 0.08], 0.0165, { scale: [0.9, 0.88, 1.06], bone: B.head, blend: 0.012, skinBlend: 0.012 });
  c.ball([0, 0.0085, 0.0905], 0.0092, { scale: [0.86, 0.92, 1.0], bone: B.head, blend: 0.008 });
  c.both((s) => {
    c.ball([s * 0.0195, 0.0085, 0.036], 0.013, { scale: [0.9, 0.85, 1.5], blend: 0.012 }); // shoulders
    // trousers
    c.ball([s * 0.012, -0.015, -0.02], 0.0115, {
      scale: [0.84, 0.86, 1.75],
      bone: B[`leg${s > 0 ? 'L' : 'R'}`],
      blend: 0.01,
      skinBlend: 0.014,
    });
    c.spindle([s * 0.0118, 0.0176, 0.095], [s * 0.0112, 0.019, 0.078], 0.0034, { bone: B.head, blend: 0.003 }); // the brow that makes a hawk look like one
    c.ball(
      eyeAt(s).map((q, i) => q + [s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]][i] * 0.005),
      0.005,
      { cut: true, blend: 0.0014, bone: B.head },
    );
  });
  return c;
}
/** Brown above, cream below with a belt of dark streaks across the belly; a brown head, a pale throat. */
const plumage = (x, y, z, i, nx, ny) => {
  const ax = Math.abs(x),
    low = ss(0.25, -0.35, ny - 0.15 * ss(0.05, 0.075, z));
  let c = mix3(C.back, C.cream, low);
  const row = z * 210,
    drop = Math.sin(row) * Math.sin(ax * 400 + (Math.floor(row / Math.PI) % 2) * 1.57),
    belt = bump(z, -0.004, 0.021);
  c = mix3(c, C.dark, low * (0.42 * belt + (0.06 + 0.5 * belt) * ss(0, 0.6, drop)));
  if (z > 0.066) {
    c = mix3(c, C.head, 0.85 * ss(0.001, 0.0085, y));
    c = mix3(c, C.dark, 0.5 * ss(0.0165, 0.0205, y));
    c = mix3(c, C.cream, 0.35 * bump(y, 0.0195, 0.0016) * bump(ax, 0.0118, 0.003) * ss(0.072, 0.08, z));
    const e = eyeAt(1),
      d = Math.hypot(ax - e[0], y - e[1], z - e[2]);
    c = mix3(c, C.dark, 0.9 * ss(0.0078, 0.0052, d));
  }
  return c;
};
const FLOW = flowField([
  [0, 0.02, 0.09, 0, 0, -1],
  [0.02, 0.01, 0.03, 0, 0, -1],
  [0.01, -0.02, 0, 0, 0.1, -1],
  [0.01, -0.02, -0.03, 0, -0.2, -1],
]);
let mould = null;
export const dropHawk = () => {
  mould = null;
};

// ---- feathers -----------------------------------------------------------------------------------
/** One feather, seen from both sides. w(u) half width along it; lead: where the shaft runs, -1..1; sag: how far the tip hangs; twist: leading edge up. face[] tells upper from lower. */
function vane(
  root,
  dir,
  up,
  len,
  w,
  { segs = 4, cols = 2, camber = 0.1, sag = 0, twist = 0, lead = 0.25, both = true, thick = 0.0005 } = {},
) {
  const D = norm(dir),
    X = norm(cross(D, up)),
    U = cross(X, D),
    o = { p: [], n: [], g: [], i: [], u: [], face: [] },
    W = cols + 1;
  for (const f of both ? [1, -1] : [1]) {
    const b = o.p.length / 3;
    for (let j = 0; j <= segs; j++)
      for (let i = 0; i <= cols; i++) {
        const u = j / segs,
          e = (i / cols) * 2 - 1,
          h = w(u),
          x = e * h - lead * h * 0.35,
          y = camber * h * (1 - e * e) - sag * len * u * u + twist * x + f * thick * (1 - 0.6 * e * e);
        for (let q = 0; q < 3; q++) o.p.push(root[q] + D[q] * len * u + X[q] * x + U[q] * y);
        const t = [0, 1, 2].map((q) => f * (U[q] + X[q] * (2 * camber * e - twist) + D[q] * 2 * sag * u));
        o.n.push(...norm(t));
        o.g.push(u, e);
        o.u.push(u);
        o.face.push(f);
      }
    for (let j = 0; j < segs; j++)
      for (let i = 0; i < cols; i++) {
        const a = b + j * W + i;
        if (f > 0) o.i.push(a, a + W + 1, a + 1, a, a + W, a + W + 1);
        else o.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
      }
  }
  // winding by the first normal, so that mirrored ones come out right as well
  const P = (v) => [o.p[v * 3], o.p[v * 3 + 1], o.p[v * 3 + 2]];
  for (let f = 0; f < o.i.length; f += 3) {
    const [a, b2, c] = [P(o.i[f]), P(o.i[f + 1]), P(o.i[f + 2])],
      m = cross([b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]),
      v = o.i[f] * 3;
    if (m[0] * o.n[v] + m[1] * o.n[v + 1] + m[2] * o.n[v + 2] < 0) {
      const t = o.i[f + 1];
      o.i[f + 1] = o.i[f + 2];
      o.i[f + 2] = t;
    }
  }
  return o;
}
const round =
  (w, base = 0.55, tip = 0.35, sq = 7) =>
  (u) =>
    w * lerp(base, 1, ss(0, 0.35, u)) * Math.max(tip * 0.5, Math.pow(1 - Math.pow(u, sq), 0.7));
const finger = (w) => (u) =>
  w * lerp(0.6, 1, ss(0, 0.25, u)) * lerp(1, 0.56, ss(0.4, 0.62, u)) * Math.max(0.16, Math.pow(1 - Math.pow(u, 8), 0.6)); // notched, so that light comes through between the tips
const blend = (...list) => list.filter((e) => e[1] > 0.02);

export function buildHawk(k) {
  const D = k.d,
    c = (mould ??= clay()),
    r = makeRng('hawk'),
    pick = (...a) => a[D];
  // the body
  const cell = pick(0.0165, 0.0112, 0.0068),
    bones = (x, y, z) => c.bonesAt(x, y, z),
    near = (x, y, z, m) => z > 0.07 + m,
    skin = (raw, rough) => {
      const open = c.openness(raw, 0.004, 0.012);
      lay(k, raw, {
        kind: 'fur',
        bones,
        paint: plumage,
        shade: (x, y, z, i) => 0.62 + 0.38 * open[i],
        flow: FLOW,
        rough,
        aux: 1,
        wind: 0,
        phase: 0.2,
        snow: 0.4,
      });
    };
  const lo = [-0.04, -0.034, -0.074],
    hi = [0.04, 0.032, 0.104];
  if (D === 2) {
    skin(
      c.skin(cell, lo, hi, (x, y, z) => !near(x, y, z, cell * 0.6)),
      0.3,
    );
    skin(
      c.skin(
        0.0037,
        lo,
        hi,
        Object.assign((x, y, z) => near(x, y, z, 0), { zone: (x, y, z, q) => near(x, y, z, -q) }),
      ),
      0.1,
    );
  } else skin(c.skin(cell, lo, hi), 0.3);
  face(k, D, pick);
  for (const s of [1, -1]) {
    wing(k, D, s, r, pick);
    shut(k, D, s, pick);
    foot(k, D, s, pick);
  }
  tail(k, D, r, pick);
  if (D === 2)
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 7; i++) {
        // breast and flanks: small drops, one over the other
        const a = ((i + (j % 2) * 0.5) / 7 - 0.46) * (j < 2 ? 3.0 : 2.1),
          z = 0.05 - j * 0.015,
          p = c.cast([0, 0, z], [Math.sin(a), -Math.cos(a), 0], 0.0002),
          n = c.out(...p);
        lay(k, vane(p, [n[0] * 0.1, n[1] * 0.1, -1], n, 0.0215, round(0.0064), { segs: 2, cols: 2, both: false, camber: 0.22, lead: 0 }), {
          kind: 'leaf',
          bones: bones(...p),
          paint: () => mix3(C.cream, C.dark, 0.62 * bump(z, 0.008, 0.02)),
          loft: () => 0.45,
          aux: 2.0 / 12,
          rough: 0.7,
          phase: r(),
          snow: 0.2,
        });
      }
}
function face(k, D, pick) {
  const rows = [
      [0, 0.0088, 0.0935, 0.0062, 0.0066],
      [0, 0.0084, 0.099, 0.005, 0.0058],
      [0, 0.0062, 0.1045, 0.0034, 0.0042],
      [0, 0.0016, 0.108, 0.0016, 0.002],
      [0, -0.003, 0.1078, 0.0003, 0.0004],
    ],
    paint = (x, y, z) => mix3(C.cere, C.beak, ss(0.098, 0.1, z + 0.15 * (0.008 - y)));
  lay(k, D ? limb(rows, pick(3, 5, 9), pick(3, 4, 8)) : limb([rows[0], rows[2], rows[4]], 3, 2), {
    kind: 'skin',
    bones: B.head,
    paint,
    rough: 0.3,
    phase: 0.2,
    snow: 0,
  });
  if (D)
    lay(
      k,
      limb(
        [
          [0, 0.0032, 0.0935, 0.0046, 0.0026],
          [0, 0.002, 0.1, 0.0034, 0.002],
          [0, 0.001, 0.104, 0.001, 0.0008],
        ],
        pick(3, 4, 7),
        pick(2, 2, 4),
      ),
      { kind: 'skin', bones: B.bill, paint, rough: 0.35, phase: 0.2, snow: 0 },
    );
  if (D)
    for (const s of [1, -1]) {
      const A = eyeAxes([s * EYE_OUT[0], EYE_OUT[1], EYE_OUT[2]], [0, -0.25, 0.97]),
        at = eyeAt(s),
        n = s > 0 ? 'L' : 'R';
      lay(k, eyeball(at, EYE_R, A, pick(0, 2, 4), pick(0, 6, 12)), {
        kind: 'ice',
        color: 0x7a4a20,
        bones: B.head,
        phase: 0.5,
        rough: 0.06,
        snow: 0,
      });
      lay(k, lid(at, EYE_R * 1.1, A, pick(0, 3, 7), pick(0, 1, 3), { from: 0.52, to: 1.8, half: 1.3 }), {
        kind: 'fur',
        bones: B[`lid${n}`],
        paint: () => C.dark,
        flow: FLOW,
        rough: 0.05,
        aux: 1,
        wind: 0,
        snow: 0,
      });
    }
}

// ---- a wing -------------------------------------------------------------------------------------
const RAD = Math.PI / 180,
  LEAD = [
    [0.012, 0.049],
    [0.04, 0.05],
    [0.075, 0.0465],
    [0.11, 0.0545],
    [0.142, 0.0605],
    [0.166, 0.053],
    [0.184, 0.043],
  ],
  edge = (x) => {
    let i = 0;
    while (i < LEAD.length - 2 && x > LEAD[i + 1][0]) i++;
    const [a, b] = [LEAD[i], LEAD[i + 1]],
      t = clamp((x - a[0]) / (b[0] - a[0]));
    return lerp(a[1], b[1], t);
  };
const arm = (x, c) => {
  const a = ss(0.012, 0.034, x),
    b = ss(0.061, 0.089, x),
    d = ss(0.128, 0.152, x);
  return blend([B.body, 1 - a], [B[`w1${c}`], a * (1 - b)], [B[`w2${c}`], b * (1 - d)], [B[`w3${c}`], d]);
};
const armY = (x) => lerp(0.0128, 0.0155, ss(0.02, 0.14, x));
function wing(k, D, s, r, pick) {
  const c = s > 0 ? 'L' : 'R',
    put = (raw, o) => lay(k, s > 0 ? raw : { ...mirrored(raw), u: raw.u, face: raw.face }, { kind: 'leaf', rough: 0.66, snow: 0.3, ...o }),
    way = (deg, lift = 0) => [Math.sin(deg * RAD), lift, -Math.cos(deg * RAD)],
    UP = [0, 1, 0];
  // from below they are pale, with a dark hem along the hind edge of the wing
  const dye = (raw, top, low) => (x, y, z, i) => (raw.face[i] > 0 ? top : mix3(low, C.dark, (D ? 0.7 : 0.25) * ss(0.7, 1, raw.u[i])));
  // the arm itself, a thin airfoil covered with the smallest feathers
  {
    const N = pick(3, 4, 7),
      M = pick(2, 2, 4),
      raw = { p: [], n: [], g: [], i: [] },
      W = 2 * M; // round the section: over the top to the back, then below to the front
    for (let j = 0; j <= N; j++) {
      const x = lerp(0.01, 0.186, j / N),
        z0 = edge(x),
        chord = lerp(0.052, 0.02, ss(0.09, 0.186, x)),
        T = lerp(0.0085, 0.003, ss(0.02, 0.186, x)) * (j === N ? 0.4 : 1);
      for (let i = 0; i < W; i++) {
        const over = i <= M,
          t = over ? i / M : 1 - (i - M) / M,
          h = T * Math.sqrt(Math.max(0, t * (1 - t) * 3.2)) * (1 - 0.45 * t);
        raw.p.push(x, armY(x) + (over ? h : -h * 0.55), z0 - chord * t);
        raw.n.push(...norm([0, over ? 1 : -1, t < 0.05 ? 3 : 0.35 - 0.3 * t]));
        raw.g.push(0, 0);
      }
    }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < W; i++) {
        const a = j * W + i,
          b = j * W + ((i + 1) % W);
        raw.i.push(a, b, b + W, a, b + W, a + W);
      }
    const v = (q) => raw.p.slice(q * 3, q * 3 + 3);
    for (let f = 0; f < raw.i.length; f += 3) {
      const [a, b, d] = [v(raw.i[f]), v(raw.i[f + 1]), v(raw.i[f + 2])],
        m = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]),
        q = raw.i[f] * 3;
      if (m[0] * raw.n[q] + m[1] * raw.n[q + 1] + m[2] * raw.n[q + 2] < 0) {
        const t = raw.i[f + 1];
        raw.i[f + 1] = raw.i[f + 2];
        raw.i[f + 2] = t;
      }
    }
    lay(k, s > 0 ? raw : mirrored(raw), {
      kind: 'fur',
      bones: (x) => arm(Math.abs(x), c),
      paint: (x, y, z, i, nx, ny) => {
        const q = Math.sin(z * 520 + Math.sin(x * 190) * 1.5);
        if (ny > 0) return mix3(C.back, C.edge, 0.35 * ss(0.3, 0.9, q));
        const ax = Math.abs(x),
          bar = ss(0.018, 0.008, edge(ax) - z) * ss(0.018, 0.034, ax) * ss(0.148, 0.128, ax);
        return mix3(mix3(C.under, C.rust, 0.4 * ss(0.2, 0.8, q)), C.dark, 0.85 * bar);
      },
      flow: () => [s * 0.1, 0, -1],
      rough: 0.2,
      aux: 1,
      wind: 0,
      phase: 0.2,
      snow: 0.4,
    });
  }
  // primaries: from the hand, spread like fingers
  const P = pick(5, 10, 10),
    len = [0.084, 0.088, 0.092, 0.095, 0.098, 0.1005, 0.1005, 0.0965, 0.0875, 0.0715];
  for (let i = 0; i < P; i++) {
    const f = P === 10 ? i : i * 2 + 1,
      t = f / 9,
      deg = 10 + 74 * Math.pow(t, 1.08),
      root = [lerp(0.141, 0.18, t), 0.015 + 0.0008 * t, lerp(0.0475, 0.04, t)],
      outer = f >= 4,
      wide = (outer ? 0.0118 : 0.0126) * (P === 5 ? 1.45 : 1),
      raw = vane(root, way(deg), UP, len[f] + 0.004, outer ? finger(wide) : round(wide), {
        segs: pick(1, outer ? 3 : 1, outer ? 5 : 3),
        cols: pick(1, 1, 2),
        sag: -0.05 * t,
        twist: -0.16,
        lead: outer ? 0.7 : 0.4,
      });
    put(raw, {
      bones: (x, y, z, v) => {
        const e = ss(0.3, 1, raw.u[v]) * (0.35 + 0.65 * t);
        return blend([B[`w3${c}`], 1 - e], [B[`w4${c}`], e]);
      },
      paint: dye(raw, C.dark, C.under),
      shade: (x, y, z, v) => (raw.face[v] > 0 ? lerp(0.82, 1.05, raw.u[v]) : lerp(0.72, 1, raw.u[v])),
      loft: (v) => (raw.face[v] > 0 ? 0.3 : 0.5),
      aux: 6 / 12,
      phase: (f * 0.137) % 1,
    });
  }
  // secondaries: from the forearm and the elbow, the broad hind edge
  const S = pick(4, 8, 12);
  for (let i = 0; i < S; i++) {
    const t = (i + 0.5) / S,
      x = lerp(0.138, 0.03, t),
      root = [x, 0.014 - 0.0008 * t, edge(x) - 0.016],
      l = 0.0785 + 0.013 * Math.sin(Math.PI * clamp(t * 1.08)) - 0.004 * t,
      raw = vane(root, way(lerp(9, -7, t)), UP, l, round(pick(0.0285, 0.0122, 0.0106), 0.7, 1.3, 12), {
        segs: pick(1, 1, 2),
        cols: pick(1, 1, 2),
        twist: -0.14,
        sag: 0.05,
        lead: 0.2,
      });
    put(raw, {
      bones: arm(x, c),
      paint: dye(raw, C.back, C.under),
      shade: (a, b, d, v) => (raw.face[v] > 0 ? lerp(0.8, 1.05, raw.u[v]) : lerp(0.7, 1, raw.u[v])),
      loft: (v) => (raw.face[v] > 0 ? 0.3 : 0.45),
      aux: 6 / 12,
      phase: (i * 0.171 + 0.4) % 1,
    });
  }
  if (!D) return;
  // coverts: over the roots, above in three rows, below in two
  const row = (n, x0, x1, off, y, l, w, tone, under = false, turn = 0) => {
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, (i + 0.5) / n),
        back = off * lerp(1, 0.62, ss(0.1, 0.19, x)),
        deg = lerp(-4, 9, ss(0.03, 0.14, x)) + 46 * ss(0.14, 0.19, x) + turn,
        raw = vane(
          [x, armY(x) + (under ? -y : y), edge(x) - back],
          way(deg, under ? 0.03 : -0.03),
          under ? [0, -1, 0] : UP,
          l * lerp(1, 0.72, ss(0.13, 0.19, x)),
          round(w),
          {
            segs: under && D === 1 ? 1 : 2,
            cols: under ? 1 : pick(1, 1, 2),
            both: false,
            twist: under ? 0.1 : -0.1,
            camber: 0.16,
            lead: 0,
          },
        );
      put(raw, {
        bones: arm(x, c),
        paint: () => tone,
        shade: (a, b, d, v) => lerp(0.76, 1.06, raw.u[v]),
        loft: () => (under ? 0.85 : 0.4),
        aux: (under ? 2.4 : 1.4) / 12,
        phase: r(),
      });
    }
  };
  row(pick(0, 7, 15), 0.186, 0.022, 0.025, 0.0022, 0.04, pick(0, 0.0135, 0.0078), mix3(C.back, C.dark, 0.35));
  row(pick(0, 0, 13), 0.18, 0.022, 0.015, 0.0046, 0.027, 0.0084, C.back);
  row(pick(0, 0, 11), 0.172, 0.022, 0.006, 0.0062, 0.0205, 0.0084, mix3(C.back, C.edge, 0.3));
  row(pick(0, 5, 13), 0.184, 0.024, 0.021, 0.002, 0.04, pick(0, 0.0185, 0.009), C.under, true);
  row(pick(0, 0, 10), 0.176, 0.024, 0.008, 0.0036, 0.026, 0.0082, mix3(C.under, C.rust, 0.18), true);
  // the thumb
  for (let i = 0; i < pick(0, 1, 3); i++)
    put(
      vane([0.146 + 0.004 * i, 0.0185, 0.0585 - 0.002 * i], way(64 - 6 * i, 0.1), UP, 0.034 - 0.005 * i, finger(0.005), {
        segs: 3,
        cols: 2,
        twist: -0.2,
      }),
      { bones: B[`w3${c}`], paint: () => C.dark, loft: () => 0.2, aux: 0.2, phase: r() },
    );
  // shoulder feathers close the gap to the back
  for (let i = 0; i < pick(0, 2, 5); i++)
    put(
      vane(
        [0.012 + 0.0045 * i, 0.019 - 0.0012 * i, 0.028 - 0.004 * i],
        way(-6 + 3 * i, -0.1),
        norm([0.35, 1, 0]),
        0.044,
        round(pick(0, 0.013, 0.0086)),
        { segs: 2, cols: 2, both: false, camber: 0.2, lead: 0 },
      ),
      { bones: blend([B.body, 0.7], [B[`w1${c}`], 0.3]), paint: () => C.back, loft: () => 0.35, aux: 0.12, phase: r() },
    );
}
/** The same wing closed. It lies along the flank and is shown instead of the open one; while the bird opens or shuts them both are half their size. */
const FOLDED = [
  [0.0165, 0.0062, 0.053, 0.002, 0.003],
  [0.0205, 0.0052, 0.0455, 0.0092, 0.0125],
  [0.0215, 0.003, 0.024, 0.0118, 0.0178],
  [0.0195, 0.0024, -0.008, 0.0108, 0.0165],
  [0.0145, 0.0034, -0.043, 0.007, 0.0105],
  [0.0085, 0.0046, -0.086, 0.0024, 0.0046],
];
const folded = (z) => {
  let i = 0;
  while (i < FOLDED.length - 2 && z < FOLDED[i + 1][2]) i++;
  const [a, b] = [FOLDED[i], FOLDED[i + 1]],
    t = clamp((a[2] - z) / (a[2] - b[2]));
  return a.map((q, j) => lerp(q, b[j], t));
};
function shut(k, D, s, pick) {
  const c = s > 0 ? 'L' : 'R',
    bones = B[`shut${c}`],
    turned = (raw) => (s > 0 ? raw : { ...mirrored(raw), u: raw.u, face: raw.face });
  /** A place on the closed wing: h from -1 (lower edge) to 1 (upper edge), z along it. */
  const on = (h, z, rise) => {
    const [cx, cy, , rx, ry] = folded(z),
      lift = rise + pick(0.0035, 0.0028, 0),
      a = h * 1.35,
      n = norm([Math.cos(a) / rx, Math.sin(a) / ry, 0]);
    return { p: [cx + rx * Math.cos(a) + n[0] * lift, cy + ry * Math.sin(a) + n[1] * lift, z], n };
  };
  const stout = ([x, y, z, rx, ry]) => [x + 0.0022, y, z, rx * 1.12, ry * 1.18]; // few-sided from afar: the corners have to stand further out
  lay(
    k,
    turned(
      limb(
        D === 2 ? FOLDED : (D ? [FOLDED[0], FOLDED[1], FOLDED[3], FOLDED[5]] : [FOLDED[1], FOLDED[3], FOLDED[5]]).map(stout),
        pick(4, 6, 9),
        pick(2, 3, 6),
      ),
    ),
    { kind: 'fur', bones, paint: () => mix3(C.back, C.dark, 0.25), flow: () => [0, 0, -1], rough: 0.2, aux: 1, wind: 0, snow: 0.5 },
  );
  const lie = (n, h0, h1, z0, z1, len, w, lift, tone, bars, both = false) => {
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0.5,
        h = lerp(h0, h1, t),
        z = lerp(z0, z1, t),
        l = len * lerp(1, 0.9, t),
        a = on(h, z, lift),
        e = on(lerp(h, 0.25, 0.35), z - l, lift * 0.6 + 0.001),
        raw = vane(a.p, [e.p[0] - a.p[0], e.p[1] - a.p[1], e.p[2] - a.p[2]], a.n, l, round(w), {
          segs: pick(1, 1, 3),
          cols: pick(1, 1, 2),
          both,
          camber: 0.24,
          lead: 0,
          sag: -0.01,
        });
      lay(k, turned(raw), {
        kind: 'leaf',
        bones,
        rough: 0.66,
        snow: 0.5,
        paint: () => tone,
        shade: (x, y, q, v) => lerp(0.78, 1.05, raw.u[v]),
        loft: () => 0.5,
        aux: bars / 12,
        phase: (i * 0.23 + len * 9) % 1,
      });
    }
  };
  lie(pick(1, 2, 4), -0.25, 0.6, 0.0, -0.012, 0.114, pick(0.011, 0.0085, 0.007), 0.0006, C.dark, 6, true);
  lie(pick(2, 4, 7), -0.92, 0.98, 0.026, 0.01, 0.08, pick(0.0135, 0.0088, 0.0066), 0.0012, C.back, 5);
  if (!D) return;
  lie(pick(0, 4, 7), -0.95, 1, 0.038, 0.024, 0.046, pick(0, 0.0088, 0.0064), 0.0022, mix3(C.back, C.dark, 0.3), 1.6);
  lie(pick(0, 0, 7), -0.95, 1, 0.047, 0.036, 0.029, 0.006, 0.003, mix3(C.back, C.edge, 0.3), 1.4);
}
function tail(k, D, r, pick) {
  const N = pick(4, 8, 12);
  for (let i = 0; i < N; i++) {
    const t = ((i + 0.5) / N) * 2 - 1,
      a = Math.abs(t),
      deg = 17 * t,
      raw = vane(
        [0.0065 * t, 0.003 - 0.0012 * a, -0.05],
        [Math.sin(deg * RAD), 0, -Math.cos(deg * RAD)],
        [0, 1, 0],
        0.0785 - 0.005 * a * a,
        round(pick(0.014, 0.0088, 0.0072), 0.6, 0.8),
        { segs: pick(1, 2, 7), cols: pick(1, 1, 2), twist: 0.1 * (t < 0 ? -1 : 1) * 0.6, camber: 0.1, lead: 0.4 * t },
      );
    // one thin dark band before the tip, and it meets across the fan
    lay(k, raw, {
      kind: 'leaf',
      bones: blend([B.tail, 1 - a], [t > 0 ? B.tailL : B.tailR, a]),
      paint: (x, y, z, v) => mix3(raw.face[v] > 0 ? C.tail : C.tailUnder, C.dark, D === 2 ? 0.8 * bump(raw.u[v], 6 / 7, 0.05) : 0),
      shade: (x, y, z, v) => lerp(0.8, 1.05, raw.u[v]),
      loft: () => 0.1,
      aux: 4 / 12,
      rough: 0.66,
      phase: 0.31,
      snow: 0.3,
    });
  }
  if (D)
    for (const [n, y, len, up, tone] of [
      [pick(0, 3, 6), 0.008, 0.036, 1, mix3(C.back, C.tail, 0.35)],
      [pick(0, 1, 4), -0.004, 0.036, -1, C.under],
    ])
      for (let i = 0; i < n; i++) {
        // coverts lead from the back, and from the belly, over to the quills
        const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0,
          p = [0.0078 * t, y - up * 0.0028 * t * t, -0.043 - 0.004 * (1 - t * t)];
        lay(
          k,
          vane(p, [0.16 * t, -0.1 * up, -1], norm([0.35 * t, up, 0]), len, round(pick(0, up > 0 ? 0.0078 : 0.012, 0.0056)), {
            segs: pick(1, 1, 3),
            cols: pick(1, 1, 2),
            both: false,
            camber: 0.2,
            lead: 0,
          }),
          {
            kind: 'leaf',
            bones: B.tail,
            paint: () => tone,
            loft: () => (up > 0 ? 0.35 : 0.8),
            aux: 2 / 12,
            rough: 0.66,
            phase: r(),
            snow: 0.3,
          },
        );
      }
}
/** Yellow feet that grip. At rest they are drawn up under the tail, toes toward it. */
function foot(k, D, s, pick) {
  const c = s > 0 ? 'L' : 'R',
    x = s * 0.012,
    o = { kind: 'skin', rough: 0.5, phase: 0.2, snow: 0 },
    F = B[`foot${c}`],
    seg = pick(3, 3, 6);
  lay(
    k,
    limb(
      [
        [x, -0.017, -0.028, 0.0036, 0.0036],
        [x, -0.0195, -0.042, 0.0026, 0.0028],
        [x, -0.02, -0.0525, 0.003, 0.003],
      ],
      seg,
      pick(1, 2, 4),
    ),
    { ...o, bones: (a, b, z) => (z < -0.048 ? [[F, 1]] : [[B[`leg${c}`], 1]]), paint: () => C.foot },
  );
  if (!D) return;
  for (const [dx, dy, l] of [
    [-0.55, -1, 1],
    [0, -1.05, 1.12],
    [0.55, -1, 0.95],
    [0.05, 1, 0.8],
  ]) {
    // three toes before, one behind, round a branch that runs crosswise
    const at = (u, r2) => {
      const a = u * 2.1;
      return [
        x + dx * 0.0135 * l * Math.sin(Math.min(1, u * 1.1)),
        -0.02 + dy * 0.008 * l * Math.sin(a) * 1.15,
        -0.0535 - 0.0085 * l * (1 - Math.cos(a)) * 0.95,
        r2,
        r2,
      ];
    };
    lay(k, limb([at(0, 0.0022), at(0.35, 0.0021), at(0.68, 0.0018), at(0.92, 0.0014)], seg, pick(1, 2, 4)), {
      ...o,
      bones: F,
      paint: () => C.foot,
    });
    if (D === 2)
      lay(k, limb([at(0.9, 0.0013), at(1.06, 0.0009), at(1.22, 0.00012)], 4, 3), { ...o, rough: 0.25, bones: F, paint: () => C.claw });
  }
}
