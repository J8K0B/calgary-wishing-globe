import { Mesh } from 'three';
import { RoomKit, SUB } from './roomkit.js';
import { places, madeOf } from './things.js';
import { DESK } from './shade.js';
import { ADDRESS } from './under.js';
import { TAU, lerp, smoothstep, clamp } from '../../../core/random.js';

// Quiet things at the edge of the light: someone was writing a letter here. Each stands on y = 0 around its own origin;
// `phase` is its number in `places`, so the desk can also give each its shadow.
const BOWL = 0,
  STONE = 1,
  LETTER = 2,
  REST = 3;

function bowl(k) {
  // a Hagi tea bowl, thrown on a slow wheel: nothing about it is quite round
  const o = { kind: SUB.glaze, color: 'canvas', phase: BOWL };
  const prof = [
    [0, 0.55],
    [2.0, 0.5],
    [2.25, 0.06],
    [2.62, 0.0],
    [2.86, 0.14],
    [2.8, 0.62],
    [3.3, 0.95],
    [4.35, 1.55],
    [5.15, 2.75],
    [5.5, 4.2],
    [5.56, 5.6],
    [5.74, 6.75],
    [5.72, 6.98],
    [5.56, 7.04],
    [5.38, 6.9],
    [5.24, 5.6],
    [5.14, 4.2],
    [4.7, 2.9],
    [3.7, 1.95],
    [2.0, 1.5],
    [0, 1.42],
  ];
  const soft = [];
  for (let i = 0; i < prof.length - 1; i++)
    for (let j = 0; j < 2; j++) {
      const [a, b, c, d] = [prof[Math.max(0, i - 1)], prof[i], prof[i + 1], prof[Math.min(prof.length - 1, i + 2)]],
        t = j / 2,
        f = (p, q, r, s) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      soft.push([Math.max(0, f(a[0], b[0], c[0], d[0])), f(a[1], b[1], c[1], d[1])]);
    }
  soft.push(prof[prof.length - 1]);
  const N = soft.length - 1,
    W = 52;
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        [r, y] = soft[Math.round(v * N)],
        h = clamp(y / 7),
        w = 1 + h * (0.022 * Math.sin(a * 2 + 0.6) + 0.011 * Math.sin(a * 3 + 2) + 0.006 * Math.sin(y * 4.2 + a));
      return [Math.sin(a) * r * w, y + h * h * 0.13 * Math.sin(a * 2 + 1.9), Math.cos(a) * r * w];
    },
    W,
    N,
    {
      ...o,
      exact: true,
      ao: (x, y, z) => {
        const r = Math.hypot(x, z);
        return r < 5.3 && y > 1.3 && y < 6.9 && r < 5.05 + (y - 5) * 0.12
          ? lerp(0.12, 0.5, smoothstep(2.5, 6.9, y))
          : lerp(0.56, 1, smoothstep(0, 2.2, y));
      },
    },
  );
  // what is left of the tea
  k.lathe(
    [
      [0, 2.62],
      [3.0, 2.62],
      [4.5, 2.66],
    ].reverse(),
    { seg: 48, kind: SUB.lacquer, color: 'moss', phase: BOWL, ao: () => 0.6 },
  );
}
function stone(k) {
  // the ink stone: a slope to grind on, a deep end for the ink
  const L = 6,
    B = 3.5,
    H = 1.5,
    o = { kind: SUB.slate, color: 'ink', phase: STONE };
  const rr = (x, z, a, b, r) => {
    const p = Math.abs(x) - a + r,
      q = Math.abs(z) - b + r;
    return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r;
  };
  const height = (x, z) => {
    const well = rr(x + 0.15, z, L - 0.85, B - 0.72, 1.5),
      slope = lerp(1.02, 1.22, smoothstep(-1.5, 4.6, x)),
      deep = smoothstep(-1.2, -3.4, x) * 0.72;
    return lerp(H, slope - deep, smoothstep(0.05, -0.42, well)) - 0.06 * smoothstep(-0.16, 0, rr(x, z, L, B, 0.9)) ** 2 * 3;
  };
  k.sheet(
    (u, v) => {
      const s = u * 2 - 1,
        t = 1 - v * 2,
        x = s * L,
        z = t * B,
        d = rr(x, z, L, B, 0.9),
        q = d > 0 ? 0.9 / (0.9 + d) : 1,
        cx = Math.sign(x) * (L - 0.9),
        cz = Math.sign(z) * (B - 0.9),
        X = d > 0 ? cx + (x - cx) * q : x,
        Z = d > 0 ? cz + (z - cz) * q : z;
      return [X, height(X, Z), Z];
    },
    48,
    32,
    { ...o, exact: true, ao: (x, y) => lerp(0.45, 1, smoothstep(0.4, 1.4, y)) },
  );
  const rim = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * TAU,
      c = Math.cos(a),
      s = Math.sin(a),
      e = 0.36;
    rim.push([Math.sign(c) * Math.abs(c) ** e * L, Math.sign(s) * Math.abs(s) ** e * B]);
  }
  k.sheet(
    (u, v) => {
      const [x, z] = rim[48 - Math.round(u * 48)],
        b = 1 - 0.018 * Math.sin(v * Math.PI) - (v < 0.1 ? 0.02 : 0);
      return [x * b, v * (H - 0.03), z * b];
    },
    48,
    4,
    { ...o, exact: true, ao: (x, y) => lerp(0.35, 1, smoothstep(0, 0.9, y)) },
  );
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        r = 1 - v;
      return [-3.35 + Math.cos(a) * r * 1.62, 0.74, -Math.sin(a) * r * 2.35];
    },
    32,
    2,
    { kind: SUB.ink, color: 'ink', phase: STONE, exact: true },
  );
  k.at([1.7, 1.42, 0.35], [0, 0.35, 0.05], () => k.box(3.3, 0.5, 0.95, { kind: SUB.lacquer, color: 'ink', bevel: 0.06, phase: STONE })); // the stick of ink, worn slanting
}
function brush(k) {
  // a brush on a porcelain rest in the shape of the mountain
  const ridge = (x) => {
    const a = Math.abs(x);
    return a < 0.42 ? 2.0 - 0.16 * smoothstep(0.42, 0, a) : a < 2.9 ? 2.0 * (1 - (a - 0.42) / 2.48) ** 1.7 + 0.12 : 0.12;
  };
  const out = [];
  for (let i = 0; i <= 28; i++) {
    const x = -2.9 + (i / 28) * 5.8;
    out.push([x, ridge(x)]);
  }
  out.push([2.9, 0], [-2.9, 0]);
  out.reverse();
  k.extrude(
    out.map(([x, y]) => [x, y]),
    1.0,
    { kind: SUB.porcelain, color: 'canvas', bevel: 0.13, smooth: true, phase: REST },
  );
  k.at([0.98, 1.62, 0], [0, 0.1, 0], () => {
    // lies in the dip beside the summit, tail on the wood
    const dir = [0, -0.112, 1];
    const at = (t) => [0, dir[1] * (t - 3), t];
    k.tube([at(-5.5), at(0), at(6), at(13.2)], (t) => 0.33 - 0.05 * t, {
      seg: 14,
      steps: 12,
      kind: SUB.bamboo,
      color: 'straw',
      phase: REST,
    });
    k.tube([at(-6.3), at(-5.3)], () => 0.375, { seg: 14, steps: 2, kind: SUB.lacquer, color: 'ink', phase: REST });
    k.tube(
      [at(-10.1), at(-9.3), at(-8.2), at(-7.0), at(-6.2)],
      (t) => 0.44 * Math.sin(Math.min(1, t * 1.25 + 0.02) * Math.PI * 0.5) ** 0.8 * (1 - 0.18 * smoothstep(0.7, 1, t)),
      { seg: 14, steps: 14, kind: SUB.hair, color: 'wood', phase: REST, tint: undefined },
    );
  });
}
function letter(k) {
  // folded three times, ends tucked under, closed with a seal
  const W = 6.2,
    L = 13.4,
    o = { kind: SUB.paper, color: 'canvas', phase: LETTER, exact: true };
  const puff = (x, z) =>
    0.16 + 0.3 * (1 - ((2 * x) / W) ** 4) * (1 - ((2 * z) / L) ** 6) + 0.03 * Math.sin(z * 1.1 + x) * (1 - ((2 * z) / L) ** 2);
  const slab = (x0, x1, z0, z1, lift) => {
    const f = (x, z) => puff(x, z) + lift;
    k.sheet(
      (u, v) => {
        const x = lerp(x0, x1, u),
          z = lerp(z1, z0, v);
        return [x, f(x, z), z];
      },
      14,
      20,
      o,
    );
    for (const s of [0, 1]) {
      k.sheet(
        (u, v) => {
          const z = s ? lerp(z1, z0, u) : lerp(z0, z1, u),
            x = s ? x1 : x0;
          return [x, lerp(lift > 0 ? puff(x, z) - 0.01 : 0.01, f(x, z), v), z];
        },
        16,
        1,
        { ...o, ao: () => 0.55 },
      );
      k.sheet(
        (u, v) => {
          const x = s ? lerp(x0, x1, u) : lerp(x1, x0, u),
            z = s ? z1 : z0;
          return [x, lerp(lift > 0 ? puff(x, z) - 0.01 : 0.01, f(x, z), v), z];
        },
        12,
        1,
        { ...o, ao: () => 0.55 },
      );
    }
  };
  slab(-W / 2, W / 2, -L / 2, L / 2, 0);
  slab(-W / 2 + 0.05, W * 0.18, -L / 2 + 0.05, L / 2 - 0.05, 0.07);
  k.at([W * 0.18, 0, -0.6], [0, 0.09, 0], () => {
    const S = 0.82,
      w = (x, z) => puff(x + W * 0.18, z - 0.6) + 0.09;
    k.sheet(
      (u, v) => {
        const x = lerp(-S, S, u),
          z = lerp(S, -S, v),
          e = Math.max(Math.abs(x), Math.abs(z)) / S;
        return [x, w(x, z) + 0.05 * (1 - e ** 8), z];
      },
      14,
      14,
      { ...o, kind: SUB.seal, color: 'brand' },
    );
  });
  // the address
  k.sheet(
    (u, v) => {
      const x = lerp(-2.35, -0.65, u),
        z = lerp(2.3, -4.5, v);
      return [x, puff(x, z) + 0.083, z];
    },
    6,
    20,
    { ...o, t: (x, y, z) => [((z + 4.5) / 6.8) * ADDRESS.u, ((x + 2.35) / 1.7) * ADDRESS.v] },
  );
}

export function buildObjects(ctx, material) {
  const k = new RoomKit({ detail: 2, name: 'desk-things' });
  bowl(k);
  stone(k);
  brush(k);
  letter(k);
  const mesh = new Mesh(k.build(), material);
  mesh.name = 'desk-things';
  mesh.position.y = DESK;
  mesh.frustumCulled = false;
  ctx.roomFrame.add(mesh);
  madeOf(material, mesh);
  const set = (i, x, z, turn, s = 1) => places.value[i].set(x, z, turn, s);
  return {
    mesh,
    /** Wide screens show the sides of the desk, tall ones its front. */
    fit(aspect) {
      const w = smoothstep(0.62, 1.45, aspect);
      set(BOWL, lerp(12.8, 23.6, w), lerp(-17, -13, w), -1.5);
      set(STONE, lerp(-14.5, -22.4, w), lerp(-14, -8.5, w), lerp(0.5, 0.3, w));
      set(REST, lerp(-20, -20.6, w), lerp(-22, 1.2, w), lerp(0.2, 4.0, w));
      set(LETTER, lerp(-8.2, -17.2, w), lerp(22, 9.6, w), lerp(0.5, 0.42, w));
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.removeFromParent();
    },
  };
}
