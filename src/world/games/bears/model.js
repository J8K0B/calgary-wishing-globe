import { clamp, lerp, makeRng, smoothstep, TAU } from '../../../core/random.js';
import { Flesh } from '../../creatures/beasts/flesh.js';
import { grid, strand } from '../../creatures/lib/sculpt.js';
import {
  add,
  claw,
  compact,
  cross,
  dot,
  eyeAxes,
  eyeball,
  lay,
  lid,
  lock,
  mix3,
  norm,
  pad,
  pose,
  scatter,
} from '../../creatures/lib/parts.js';
import {
  BONES,
  C,
  CORNER,
  ER,
  EYE,
  FINGERS,
  HAND,
  NOSE,
  TOES,
  armWeights,
  cheekWeights,
  coatAt,
  flow,
  jawWeights,
  sculpt,
  seam,
} from './anatomy.js';
import { dress } from './clothes.js';
import { ELSEWHERE } from './ink.js';

// Hidy and Howdy, put together: coat, face, ears, paws, and what they wear. One figure for both, so that they move alike; she is a little slimmer.
const S = (p, s) => [p[0] * s, p[1], p[2]];

/** For the workshop (games.models.js). It makes the two coarser shapes before the page has laid out its ink: ink.js. */
export const make = (t, k, who) => build(k.d < 2 ? ELSEWHERE : t, k, Object.fromEntries(Object.keys(BONES).map((n, i) => [n, i])), who);
export function build(ctx, k, B, who) {
  const d = k.d,
    she = who === 'hidy',
    r = makeRng(she ? 17 : 88),
    M = sculpt(B, she),
    bodyAt = (x, y, z) => M.body.bonesAt(x, y, z),
    armAt = armWeights(B),
    faceAt = cheekWeights(B),
    fur = (raw, clay, bones, { rough = 0.42, snow = 0.55, tone = null } = {}) => {
      const open = d ? clay.openness(raw, 0.014, 0.05) : null;
      lay(k, raw, {
        kind: 'fur',
        rough,
        snow,
        bones,
        paint: (x, y, z, i, n) => {
          const c = coatAt(x, y, z, open ? open[i] : 1);
          return tone ? tone(c, x, y, z, n) : c;
        },
        flow: (x, y, z, n) => flow(x, y, z, ...n),
      });
    };

  // ---- the body, and what is never seen of it left out
  const dressed = covered(she),
    trunk = M.body.skin([0.04, 0.0235, 0.0158][d], [-0.19, 0, -0.13], [0.19, 0.35, 0.13], (x, y, z) => {
      if (y > 0.315 && M.head.dist(x, y, z) < -0.008) return false;
      if (y < 0.03) return M.feet[x > 0 ? 0 : 1].dist(x, y, z) > -0.006;
      return dressed(x, y, z) < 0.012;
    });
  fur(trunk, M.body, bodyAt);
  const cell = [0.034, 0.0185, 0.0096][d],
    face = M.head.skin(cell, [-0.115, 0.29, d === 2 ? -0.004 : -0.1], [0.115, 0.48, 0.12], (x, y, z) => M.body.dist(x, y, z) > -0.012 && (d < 2 || z > -0.002)), // prettier-ignore
    [upper, lower] = d ? cutOpen(face, M.head, cell) : [face, null];
  fur(upper, M.head, faceAt, { rough: 0.36, snow: 0.3 });
  if (lower) fur(lower, M.head, jawWeights(B), { rough: 0.36, snow: 0.1 });
  // the back of the head is all one curve, and can be plainer
  const back = d === 2 ? M.head.skin(0.0165, [-0.115, 0.29, -0.1], [0.115, 0.48, 0.02], (x, y, z) => z < 0.004 && M.body.dist(x, y, z) > -0.012) : null; // prettier-ignore
  if (back) fur(back, M.head, faceAt, { rough: 0.36, snow: 0.3 });
  const limbs = [];
  for (const [i, s] of [1, -1].entries()) {
    const box = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)],
      [x0, x1] = box(0.112, 0.19),
      [u0, u1] = box(0.012, 0.108);
    const [a0, a1] = box(0.04, 0.18),
      arm = M.arms[i].skin([0.034, 0.0205, 0.0142][d], [a0, 0.12, -0.05], [a1, 0.31, 0.06], (x, y, z) => M.body.dist(x, y, z) > -0.012 && M.hands[i].dist(x, y, z) > -0.008); // prettier-ignore
    limbs.push([arm, M.arms[i]]);
    fur(arm, M.arms[i], armAt);
    fur(M.hands[i].skin([0.03, 0.0155, 0.0092][d], [x0, 0.085, -0.012], [x1, 0.178, 0.084]), M.hands[i], armAt, { rough: 0.26, snow: 0.3 });
    fur(M.feet[i].skin([0.036, 0.0195, 0.0116][d], [u0, -0.004, -0.045], [u1, 0.075, 0.09]), M.feet[i], B[s > 0 ? 'footL' : 'footR'], {
      rough: 0.3,
      snow: 0.35,
    });
  }

  // ---- the face
  nose(k, d, B);
  mouth(k, d, B, M);
  for (const s of [1, -1]) {
    const L = (n) => B[n + (s > 0 ? 'L' : 'R')];
    eye(k, d, s, L, she);
    ear(k, d, s, L('ear'), B.head, r);
    pads(k, d, s, L, M);
    if (d) brow(k, d, s, L('brow'), M.head, r);
  }
  tufts(k, d, [[trunk, M.body, bodyAt], ...limbs.map((q) => [...q, armAt]), ...(back ? [face, back] : [face]).map((q) => [q, M.head, faceAt])], dressed, r); // prettier-ignore
  dress(ctx, k, B, { she, M, bodyAt, r });
}

/** The face is one skin, opened along the smile. Points near the line slide onto it, and both lips get their own: closed, nobody sees that there is a cut. */
function cutOpen(raw, clay, cell) {
  const { p, n, i } = raw,
    parts = [[], []];
  for (let v = 0; v < p.length; v += 3) {
    let [x, , z] = [p[v], p[v + 1], p[v + 2]];
    if (z < 0.05 || Math.abs(x) > CORNER + 0.003 || Math.abs(p[v + 1] - seam(x)) > cell * 0.62) continue;
    for (let q = 0; q < 5; q++) {
      const e = clay.dist(x, seam(x), z),
        o = clay.out(x, seam(x), z),
        l = Math.max(0.3, Math.hypot(o[0], o[2]));
      x -= ((o[0] / l) * e) / l;
      z -= ((o[2] / l) * e) / l;
    }
    p[v] = x;
    p[v + 1] = seam(x);
    p[v + 2] = z;
    [n[v], n[v + 1], n[v + 2]] = clay.out(x, seam(x), z);
  }
  for (let f = 0; f < i.length; f += 3) {
    let up = 0,
      z = 0,
      x = 0;
    for (let c = 0; c < 3; c++) {
      const v = i[f + c] * 3;
      up += p[v + 1] - seam(p[v]);
      z += p[v + 2] / 3;
      x += p[v] / 3;
    }
    parts[up < 0 && z > 0.03 && Math.abs(x) < 0.05 ? 1 : 0].push(i[f], i[f + 1], i[f + 2]);
  }
  return parts.map((tri) => compact({ p, n, i: tri }));
}

function nose(k, d, B) {
  const N = new Flesh({ blend: 0.005, bone: B.head }),
    [, y, z] = NOSE;
  N.ball([0, y, z], 0.0145, { scale: [1.22, 0.8, 0.86] });
  N.ball([0, y - 0.0065, z + 0.0005], 0.0085, { scale: [0.95, 0.9, 0.85], blend: 0.007 });
  if (d === 2) N.both((s) => N.ball([s * 0.0078, y - 0.0022, z + 0.012], 0.0033, { scale: [1.25, 0.8, 1.5], cut: true, blend: 0.002 }));
  lay(k, N.skin([0.0145, 0.0092, 0.0043][d], [-0.021, y - 0.018, z - 0.014], [0.021, y + 0.015, z + 0.016]), {
    kind: 'skin',
    rough: 0.24,
    snow: 0,
    phase: 0.8,
    color: C.nose,
    bones: B.head,
    shade: (x, q, p) => (d === 2 && p > z + 0.006 && Math.hypot(Math.abs(x) - 0.0078, q - y + 0.0022) < 0.0034 ? 0.3 : 1),
  });
}

/** The line of the smile lies on the upper lip and goes up with the cheeks. Behind it: a dark mouth and a tongue. */
function mouth(k, d, B, M) {
  const at = (x) => {
      // out of the middle of the muzzle to the skin
      const a = clamp(x / 0.0405, -1, 1) * 1.3;
      return M.head.cast([x * 0.25, seam(x) + 0.0005, 0.052], [Math.sin(a), 0, Math.cos(a)], 0.0001, 0.12);
    },
    n = [5, 10, 20][d],
    r = [0.0028, 0.002, 0.0018][d],
    faceAt = cheekWeights(B),
    ink = { kind: 'skin', rough: 0.45, snow: 0, phase: 0.2, color: C.line },
    line = Array.from({ length: n + 1 }, (_, i) => at(lerp(-CORNER, CORNER, i / n)));
  lay(
    k,
    strand(line, (t) => r * (1 - 0.5 * Math.abs(t * 2 - 1) ** 3), [3, 4, 5][d]),
    { ...ink, bones: (x, y, z) => faceAt(x, y, z) },
  );
  if (!d) return;
  const top = M.head.cast([0, NOSE[1] - 0.013, 0.06], [0, 0, 1], 0.0001, 0.1);
  lay(k, strand([top, mix3(top, at(0), 0.5), at(0)], r * 0.85, [3, 3, 4][d]), { ...ink, bones: B.head });
  // the corners: a small fold on each side makes it a smile
  for (const s of [1, -1]) {
    const c = at(s * CORNER);
    lay(
      k,
      claw(add(c, [s * -0.001, -0.0034, 0.0006]), add(c, [s * 0.0018, 0.0044, -0.0014]), r * 0.8, [s * 0.0014, 0, 0], [3, 3, 4][d], 3),
      {
        ...ink,
        bones: s > 0 ? B.cheekL : B.cheekR,
      },
    );
  }
  const at0 = [0, 0.3425, 0.0635],
    hollow = grid(
      (u, v) => {
        const a = u * TAU,
          b = (clamp(v) - 0.5) * Math.PI;
        return [at0[0] + Math.sin(a) * Math.cos(b) * 0.0335, at0[1] + Math.sin(b) * 0.0125, at0[2] + Math.cos(a) * Math.cos(b) * 0.0315];
      },
      d === 2 ? 12 : 7,
      d === 2 ? 6 : 4,
      { wrap: true, inside: () => at0 },
    );
  lay(k, hollow, {
    kind: 'skin',
    rough: 0.6,
    snow: 0,
    phase: 0.2,
    paint: () => C.mouth,
    bones: (x, y) => {
      const w = smoothstep(0.35, -0.55, (y - at0[1]) / 0.0125);
      return [[B.head, 1 - w], [B.jaw, w]]; // prettier-ignore
    },
  });
  if (d < 2) return;
  const tongue = pad(
    (u, v) => [
      v * 0.0165 * Math.sqrt(1 - Math.max(0, u - 0.4) ** 2 * 2.6),
      0.3345 - 0.0016 * (1 - v * v) - 0.0015 * u * u,
      0.046 + u * 0.033,
    ],
    5,
    4,
    0.006,
  );
  lay(k, tongue, { kind: 'skin', rough: 0.3, snow: 0, phase: 0.3, paint: () => C.tongue, bones: B.jaw });
}

function eye(k, d, s, L, she) {
  const at = S(EYE, s),
    ax = eyeAxes([s * 0.24, 0.02, 1], [-s, 0, 0]);
  // brown, warm, and nearly all of it iris: that is what makes them look awake
  lay(k, eyeball(at, d ? ER : ER * 1.18, ax, [2, 4, 7][d], [5, 10, 20][d], d ? 1.6 : 1.2), {
    kind: 'ice',
    rough: 0.05,
    snow: 0,
    phase: 0.1,
    color: 0x6a3a18,
    bones: L('eye'),
  });
  if (!d) return;
  const rim = d === 2 ? 12 : 6,
    skin = (bone, o) => ({
      kind: 'fur',
      rough: 0.05,
      snow: 0,
      bones: L(bone),
      // the edge is dark, as if drawn with a soft pencil
      paint: (x, y, z, i) => (Math.floor(i / (rim + 1)) < 2 ? [58, 40, 36] : mix3(C.cream, C.deep, 0.35)),
      flow: (x, y, z, n) => norm(add([s, 0.3, -0.5], n, -0.2)),
      ...o,
    });
  lay(k, lid(at, ER, ax, rim, d === 2 ? 6 : 4, { from: 0.8, to: 2.6, half: 1.46, lip: 0.085 }), skin('lid'));
  lay(k, lid(at, ER, ax, rim, d === 2 ? 5 : 4, { from: -0.86, to: -2.5, half: 1.46, lip: 0.06 }), skin('under'));
  // hers have lashes: three on each lid, at the outer corner
  if (she)
    for (const [i, a] of [0.5, 0.86, 1.2].entries()) {
      const e = 0.78,
        q = [0, 1, 2].map((c) => ax.h[c] * -Math.sin(a) + Math.cos(a) * (ax.a[c] * Math.cos(e) + ax.v[c] * Math.sin(e))),
        root = add(at, q, ER * 1.05),
        tip = add(add(root, q, 0.0052 + i * 0.0016), [s * (0.002 + 0.0022 * i), 0.0046 - 0.0006 * i, 0]);
      lay(k, claw(root, tip, d === 2 ? 0.001 : 0.0014, [0, -0.0011, 0.0006], 3, d === 2 ? 4 : 2), {
        kind: 'skin',
        rough: 0.5,
        snow: 0,
        phase: 0.2,
        color: C.line,
        bones: L('lid'),
      });
    }
}

/** Two short tufts, hardly darker than the coat, say more than a whole face. */
function brow(k, d, s, bone, head, r) {
  const n = d === 2 ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1),
      x = s * lerp(0.0285, 0.051, u),
      y = 0.4175 + 0.0048 * Math.sin(u * Math.PI * 0.9 + 0.2),
      p = head.cast([x * 0.6, y - 0.012, 0.02], [x * 0.4, 0.02, 0.07], -0.0008, 0.12),
      N = head.out(...p),
      dir = norm([s * lerp(0.5, 1, u), lerp(0.75, 0.05, u), 0.1]),
      len = (d === 2 ? 0.0105 : 0.017) * (0.85 + 0.3 * r()),
      pts = [0, 0.4, 0.75, 1].map((t) => [...add(add(p, dir, len * t), N, 0.0036 * Math.sin(t * 2.6)), ...N]),
      L = lock(pts, d === 2 ? 0.0032 : 0.0058, 0.0016, 2, 0.6, 0.5);
    lay(k, L, {
      kind: 'wool',
      rough: 0.7,
      snow: 0,
      phase: r(),
      bones: bone,
      paint: () => mix3(C.deep, C.cream, 0.5),
      aux: (a, b, c, q) => (d === 2 ? L.u[q] : 0),
    });
  }
}

function ear(k, d, s, bone, head, r) {
  const at = [s * 0.081, 0.4185, -0.006],
    Y = norm([s, 0.86, -0.1]),
    Z = norm(add([s * 0.16, -0.05, 1], Y, -dot([s * 0.16, -0.05, 1], Y))),
    X = cross(Y, Z),
    R = 0.0305,
    raw = pad(
      (u, v) => {
        const y = 1.04 * (1 - (1 - u) ** 1.7),
          w = R * Math.sqrt(Math.max(0.004, 1 - ((y - 0.4) / 0.64) ** 2)),
          cup = 0.0105 * (1 - v * v) * Math.sin(Math.PI * clamp(u * 0.9 + 0.1));
        return [v * w, y * R * 1.42 - 0.007, -cup];
      },
      [2, 5, 8][d],
      [3, 5, 8][d],
      (u, v) => 0.0135 * Math.sqrt(1 - Math.min(1, v * v)) * (1 - 0.35 * u) + 0.003,
    ),
    inner = raw.side.map((q, i) => (q < 0 ? 1 - smoothstep(0.5, 0.84, Math.max(Math.abs(raw.g[i * 2 + 1]), raw.g[i * 2] * 0.95)) : 0));
  lay(k, pose(raw, at, X, Y, Z), {
    kind: 'fur',
    rough: 0.3,
    snow: 0.4,
    bones: (x, y, z, i) => (raw.g[i * 2] < 0.2 ? [[head, 0.6], [bone, 0.4]] : [[bone, 1]]), // prettier-ignore
    paint: (x, y, z, i) => mix3(mix3(C.white, C.cream, 0.35), C.inner, inner[i] * 0.72),
    shade: (x, y, z, i) => 1 - 0.3 * inner[i] * (1 - raw.g[i * 2]),
    flow: () => norm(add(Y, X, 0.1 * s)),
  });
  if (d < 2) return;
  for (let i = 0; i < 9; i++) {
    // wool grows out of it
    const v = (i / 8) * 2 - 1,
      b = add(add(at, X, v * 0.011), Z, 0.001),
      up = add(add(add(b, Y, 0.021 + 0.006 * r() - 0.006 * v * v), X, v * 0.008), Z, 0.003 + 0.003 * r()),
      pts = [0, 0.4, 0.75, 1].map((u) => [...add(add(b, add(up, b, -1), u), Z, 0.005 * Math.sin(Math.PI * u)), ...Z]),
      L = lock(pts, 0.0042, 0.0014);
    lay(k, L, {
      kind: 'wool',
      rough: 0.7,
      snow: 0,
      phase: r(),
      bones: bone,
      paint: (x, y, z, q) => mix3(C.cream, C.bright, 0.7 * L.u[q]),
      aux: (x, y, z, q) => L.u[q],
    });
  }
}

/** Pads on palms and soles: one sees them when they wave, and when they lie on their backs in the snow. */
function pads(k, d, s, L, M) {
  if (!d) return;
  const leather = { kind: 'skin', rough: 0.5, snow: 0, phase: 0.8 },
    color = (C.pad[0] << 16) | (C.pad[1] << 8) | C.pad[2],
    hand = M.hands[s > 0 ? 0 : 1],
    [x, y, z] = HAND,
    on = (py, pz) => hand.cast([s * x, py, pz], [-s, 0, 0], 0.0002, 0.06);
  const put = (at, size, bone, sub = 0) => k.ball(1, { at, scale: size, ...leather, sub, color, bone });
  put(on(y - 0.001, z + 0.002), [0.0024, 0.0125, 0.0155], L('hand'), 1);
  for (const [dz, len, q] of FINGERS) put(on(y - 0.0125 - len * 0.72, z + dz * 1.06 + 0.004), [0.002, q * 0.56, q * 0.52], L('hand'));
  if (d < 2) return;
  put([s * 0.0605, 0.0004, 0.008], [0.0225, 0.0042, 0.029], L('foot'), 1);
  for (const [dx, dz] of TOES) put([s * (0.0645 + dx * 0.92), 0.0008, dz - 0.001], [0.0072, 0.0036, 0.0082], L('foot'));
}

/** How deep under cloth a place of the body lies, about: below 0 it is bare. */
function covered(she) {
  return (x, y, z) => {
    const ax = Math.abs(x),
      a = Math.abs(Math.atan2(x, z));
    if (ax > 0.112 && y < 0.25) return -1; // the arms
    if (she) return Math.max(Math.min(y - 0.104, 0.206 - y), Math.min(y - 0.2, 0.268 - y, (a - 0.42) * 0.07, 0.088 - ax));
    return Math.max(Math.min(y - 0.186, 0.27 - y, (a - 0.72) * 0.07, 0.09 - ax), 0.011 - Math.abs(y - 0.134));
  };
}

/** Locks that stand out from the coat: they break the outline, or the bears would look like bath toys. */
function tufts(k, d, skins, dressed, r) {
  if (!d) return;
  const size = (x, y, z) => {
    const ax = Math.abs(x);
    if (y > 0.312) {
      if (z > 0.046 || y > 0.44) return y > 0.456 ? 0.014 : 0;
      return ax > 0.056 && y > 0.326 && y < 0.368 ? 0.022 : z < 0 && y > 0.326 && y < 0.35 ? 0.024 : 0; // the ruff of the cheeks, the nape
    }
    if (ax > 0.104 && y > 0.15) return y > 0.172 && z < 0.02 && ax > 0.12 ? 0.019 : 0; // the elbows
    if (dressed(x, y, z) > -0.016 || (y > 0.25 && ax < 0.09)) return 0;
    if (y < 0.1) return z < 0.03 && y > 0.04 && ax > 0.06 ? 0.016 : 0;
    if (z < -0.085 && y < 0.15) return 0.018; // the tail
    return ax > 0.085 && z < 0.02 ? 0.018 : 0;
  };
  const grow = (raw, clay, bones, gap) => {
    for (const { p, n } of scatter(raw, (x, y, z) => size(x, y, z) * gap, 77, d === 2 ? 5000 : 1200)) {
      const up = p[1] > 0.312,
        cheek = up && Math.abs(p[0]) > 0.056 && p[1] < 0.368;
      if (n[1] < -0.45 && !cheek) continue;
      const len = size(...p) * (0.8 + 0.45 * r()),
        f = flow(...p, ...n),
        jit = [r() - 0.5, r() - 0.5, r() - 0.5],
        m = d === 2 ? 3 : 2,
        out = [];
      let q = add(p, n, -0.003),
        dir = norm(add(add(f, n, cheek ? 0.3 : 0.2), jit, 0.3));
      for (let j = 0; j <= m; j++) {
        const o = j ? clay.out(...q) : n;
        out.push([...q, ...o]);
        dir = norm(add(add(dir, f, 0.24), [0, -1, 0], cheek ? 0.22 : 0.1));
        q = add(q, dir, len / m);
        const e = clay.dist(...q),
          u = (j + 1) / m,
          lift = 0.0024 + (cheek ? 0.0075 : 0.0044) * u * u;
        if (e < lift) q = add(q, clay.out(...q), lift - e);
      }
      const L = lock(out, len * (d === 2 ? 0.19 : 0.3) * (0.8 + 0.4 * r()), len * 0.08, 2, 0.5, d === 2 ? 0.45 : 0.7),
        c = coatAt(...p),
        w = bones(...p);
      lay(k, L, {
        kind: 'wool',
        rough: 0.7,
        snow: 0.5,
        phase: r(),
        bones: w,
        paint: (x, y, z, i) => mix3(c, C.bright, 0.3 * smoothstep(0.3, 1, L.u[i])),
        swing: (x, y, z, i) => L.u[i] * L.u[i] * 0.06,
        aux: (x, y, z, i) => (d === 2 ? L.u[i] : 0),
      });
    }
  };
  for (const [raw, clay, bones] of skins) grow(raw, clay, bones, d === 2 ? 1 : 2);
}
