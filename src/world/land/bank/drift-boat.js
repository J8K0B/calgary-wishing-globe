// A drift boat, as they are rowed on the Bow: flat below, so that it slips over the shallows, flared, and high at both ends. The bow is at +z, y = 0 is the ice, which
// took it in December. Everything is laid between two lines, the edge of the bottom and the upper edge.
import { HAND } from '../../../core/ink.js';
import { mixColor } from '../../../core/kit.js';
import { css } from '../../../core/palette.js';
import { TAU, clamp, lerp, noise3, smoothstep } from '../../../core/random.js';
import { drift, loaf, plate, squircle } from './heap.js';

const { PI, abs, cos, hypot, max, sin } = Math;
const T = 0.008; // how thick the planks are
const HULL = mixColor('verdigris', 'turquoise', 0.62),
  DEEP = mixColor(HULL, 'denim', 0.45),
  CREAM = 'canvas',
  ASH = mixColor('board', 'cedarwood', 0.3),
  CEDAR = mixColor('cedarwood', 'walnut', 0.25),
  IRON = { kind: 'metal', color: 'iron', rough: 0.6, metal: 0.3, snow: 0.2 },
  BRASS = { kind: 'metal', color: 'brass', rough: 0.4, metal: 0.7, snow: 0.1 },
  ROPE = { kind: 'straw', color: mixColor('rawhide', 'canvasDark', 0.4), snow: 0.3 };

/** The edge of the bottom and the upper edge at u, 0 the stern .. 1 the stem: [half width, height, along]. */
const low = (u) => {
  const f = smoothstep(0.48, 1, u),
    a = smoothstep(0.46, 0, u);
  return [lerp(0.12, 0.002, f ** 1.3) * (1 - 0.36 * a), -0.034 + 0.115 * f ** 1.9 + 0.08 * a ** 1.7, lerp(-0.455, 0.475, u)];
};
const high = (u) => {
  const f = smoothstep(0.48, 1, u),
    a = smoothstep(0.46, 0, u);
  return [lerp(0.208, 0.003, f ** 1.7) * (1 - 0.32 * a), 0.122 + 0.15 * f ** 1.5 + 0.085 * a ** 1.4, lerp(-0.53, 0.59, u)];
};
/** On the side: v 0 at the bottom .. 1 at the upper edge, out: before the plank (+) or behind it (-). s: which side */
const side = (u, v, s = 1, out = 0) => {
  const a = low(u),
    b = high(u),
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = hypot(dx, dy) || 1,
    belly = 0.007 * sin(PI * v) * (1 - smoothstep(0.6, 1, u));
  return [s * max(0.001, lerp(a[0], b[0], v) + belly + (dy / l) * out), lerp(a[1], b[1], v) - (dx / l) * out, lerp(a[2], b[2], v)];
};
/** Half the width inside at u and the height y. */
const wide = (u, y) => {
  const a = low(u),
    b = high(u);
  return lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]))) - T;
};
/** Where along the boat a place is, about midway up its side. */
const at = (z) => clamp((z + 0.4925) / 1.025);
/** The boards one stands on. Amidships the bottom lies under the ice outside, and they lie over it. */
const deck = (u) => max(low(u)[1] + 0.012, 0.012);
export const floor = (z) => deck(at(z));
export const BENCH = { z: -0.055, y: 0.084 }; // the rower's seat, and its upper side
/** The oar that is still in its lock: from the hand to the place where the ice holds it. */
export const OAR = { hand: [-0.012, 0.196, -0.012], lock: [-0.2115, 0.156, 0.052], foot: [-0.6, 0.004, 0.176] };
/** The cup of the thermos: steam rises from here. */
export const CUP = [-0.036, BENCH.y + 0.021, BENCH.z + 0.004];

export function boat(k, ctx) {
  const d = k.d,
    fine = d === 2,
    n = [7, 14, 32][d],
    W = { kind: 'lacquer', snow: 0.12, rough: 0.5 };
  for (const s of [-1, 1]) {
    const turn = (u) => (s > 0 ? 1 - u : u);
    // outside: enamel, darker below, a cream line under the edge, and frost where the ice has climbed
    k.sheet((u, v) => side(turn(u), v, s, T / 2), n, [3, 5, 12][d], {
      ...W,
      exact: true,
      color: HULL,
      tint: (x, y, z) => {
        const u = at(z),
          v = (y - low(u)[1]) / (high(u)[1] - low(u)[1]),
          ice = smoothstep(0.03, 0.0, y - 0.012 * noise3(z * 24, 1, s));
        return v > 0.8 && v < 0.94 ? CREAM : mixColor(v < 0.36 ? DEEP : HULL, 'snow', 0.55 * ice + 0.08 * noise3(z * 9, y * 20, s));
      },
    });
    k.sheet((u, v) => side(1 - turn(u), v, s, -T / 2), n, [1, 2, 4][d], {
      kind: 'wood',
      grain: 'u',
      exact: true,
      snow: 0.15,
      color: ASH,
      shade: (x, y, z) => lerp(0.5, 1, smoothstep(low(at(z))[1], high(at(z))[1], y)),
    });
    // the rail, a rounded moulding that sweeps up at both ends
    k.sheet(
      (u, v) => {
        const p = high(v),
          [a, b] = squircle(-u * TAU + PI / 4, 3.4);
        return [s * (p[0] + 0.002 + a * 0.0078), p[1] + 0.001 + b * 0.0066, p[2]];
      },
      d ? 8 : 4,
      n,
      { kind: 'wood', grain: 'v', exact: true, color: CEDAR, snow: 0.5 },
    );
    // ribs
    if (d)
      for (const u of [0.15, 0.27, 0.39, 0.51, 0.63, 0.75, 0.86])
        k.tube(
          [0.06, 0.5, 0.97].map((v) => side(u, v, s, -T / 2 - 0.0032)),
          0.0046,
          { kind: 'wood', color: CEDAR, seg: 5, steps: 4, snow: 0.1 },
        );
    // the block with the lock for the oar
    const u = at(OAR.lock[2]) + 0.005,
      [w, y, z] = high(u);
    k.box(0.02, 0.016, 0.07, { kind: 'wood', color: CEDAR, at: [s * (w + 0.0015), y + 0.007, z], bevel: fine ? 0.003 : 0, snow: 0.4 });
    if (d) {
      k.cyl(0.0032, 0.0032, 0.018, { ...BRASS, seg: 8, at: [s * w, y + 0.02, z] });
      k.tube(
        Array.from({ length: 9 }, (_, i) => {
          const a = lerp(-2.35, 2.35, i / 8);
          return [s * w, y + 0.0395 - cos(a) * 0.0125, z + sin(a) * 0.0125];
        }),
        0.0026,
        { ...BRASS, seg: 7, steps: 16 },
      );
    }
  }
  // bottom and boards
  k.sheet(
    (u, v) => {
      const e = 1 - v,
        y = deck(e) - 0.004,
        w = wide(e, y) + T * 0.5;
      return [lerp(-w, w, u), y, low(e)[2]];
    },
    2,
    n,
    { kind: 'wood', grain: 'v', color: CEDAR, exact: true, snow: 0, shade: () => 0.42 },
  );
  if (d) {
    const m = fine ? 6 : 3;
    for (let i = 0; i < m; i++)
      k.sheet(
        (u, v) => {
          const e = lerp(0.8, 0.06, v),
            y = deck(e),
            w = wide(e, y) - 0.002;
          return [lerp((i + 0.05) / m, (i + 0.95) / m, u) * 2 * w - w, y, low(e)[2]];
        },
        1,
        fine ? 16 : 8,
        { kind: 'wood', grain: 'v', color: mixColor(ASH, 'weathered', 0.3 + 0.25 * k.rng()), exact: true, snow: 0.15 },
      );
  }
  // the transom, and the stem
  {
    const a = low(0),
      b = high(0);
    k.sheet((u, v) => [lerp(1, -1, u) * lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)], 2, d ? 4 : 1, {
      ...W,
      color: HULL,
      thick: 0.011,
      exact: true,
      tint: (x, y) => mixColor(y < 0.09 ? DEEP : HULL, 'snow', 0.5 * smoothstep(0.045, 0.02, y)),
    });
    k.box(b[0] * 2 + 0.02, 0.013, 0.016, { kind: 'wood', color: CEDAR, at: [0, b[1] + 0.001, b[2]], bevel: fine ? 0.003 : 0, snow: 0.5 });
    if (d) {
      // painted by hand on the stern: the truck that broke down near Banff in 1925, with 45,000 young trout on board
      const name = ctx.ink.region('drift-boat', 384, 96, (c, { w, h }) => {
        c.fillStyle = css(CREAM);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `700 ${h * 0.86}px ${HAND}`;
        c.fillText('Lucky Breakdown', w / 2, h * 0.52, w * 0.96);
      });
      k.quad(0.152, 0.038, {
        kind: 'lacquer',
        color: HULL,
        ink: name,
        at: [-0.032, lerp(a[1], b[1], 0.63), lerp(a[2], b[2], 0.63) - 0.0074], // beside the rope of the anchor, not behind it
        rot: [-Math.atan2(a[2] - b[2], b[1] - a[1]), PI, 0],
        snow: 0,
      });
    }
  }
  const stem = [low(1), [0, lerp(low(1)[1], high(1)[1], 0.55), lerp(low(1)[2], high(1)[2], 0.52)], high(1)].map(([, y, z]) => [
    0,
    y,
    z + 0.002,
  ]);
  stem[2][1] += 0.012;
  k.tube(stem, 0.0072, { kind: 'wood', color: CEDAR, seg: 7, steps: [2, 4, 8][d], snow: 0.3 });

  // seats: the rower's in the middle, the angler's before it with a brace for the knees, a box for the lunch astern
  const seat = (z, y, l, color = ASH) => {
    const w = wide(at(z), y - 0.006);
    k.box(w * 2 + 0.004, 0.012, l, {
      kind: 'wood',
      color,
      grain: 'x',
      at: [0, y - 0.006, z],
      bevel: fine ? 0.003 : 0,
      wob: 0.0008,
      snow: 0.3,
    });
  };
  seat(BENCH.z, BENCH.y, 0.088);
  seat(-0.345, 0.106, 0.11);
  if (!d) return;
  k.box(wide(at(-0.335), 0.05) * 1.94, 0.1, 0.012, { kind: 'wood', color: CEDAR, at: [0, 0.052, -0.294], bevel: 0.001, snow: 0.1 });
  k.at([0, 0, 0.175], () => {
    const CLOTH = { kind: 'cloth', color: mixColor('denim', 'slate', 0.35), snow: 0.35 };
    k.cyl(0.011, 0.011, 0.075, { ...IRON, seg: 10, at: [0, floor(0.175) + 0.036, 0] });
    k.box(0.108, 0.018, 0.092, { ...CLOTH, at: [0, 0.083, 0], bevel: 0.007 });
    k.box(0.104, 0.085, 0.016, { ...CLOTH, at: [0, 0.134, -0.05], rot: [-0.16, 0, 0], bevel: 0.007 });
    for (const s of [-1, 1])
      k.tube(
        [
          [s * 0.045, 0.078, -0.03],
          [s * 0.045, 0.088, -0.055],
          [s * 0.045, 0.13, -0.062],
        ],
        0.0035,
        { ...IRON, seg: 6, steps: 6 },
      );
  });
  {
    // a plank to lean the knees against when standing up to cast, with a hollow for each
    const w = wide(at(0.325), 0.17) + 0.002,
      edge = [];
    for (let i = 0; i <= 16; i++) {
      const x = lerp(-w, w, i / 16);
      edge.push([x, 0.022 * smoothstep(0, 1, abs(sin((x / w) * PI)) ** 1.4)]);
    }
    k.extrude([...edge, [w, 0.04], [-w, 0.04]], 0.011, {
      kind: 'wood',
      color: CEDAR,
      grain: 'x',
      at: [0, 0.172, 0.31],
      rot: [PI / 2, 0, 0],
      bevel: fine ? 0.002 : 0,
      snow: 0.45,
    });
  }
  spare(k);
  thermos(k);
  anchor(k);
  net(k);
}

/** An oar along +z with its handle at the origin and its blade at the end, `l` long. The blade stands upright. */
export function oar(k, l = 0.66) {
  const fine = k.d === 2,
    W = { kind: 'wood', color: mixColor(ASH, 'straw', 0.35), snow: 0.25 };
  k.tube(
    [
      [0, 0, 0.05],
      [0, 0, l * 0.5],
      [0, 0, l - 0.14],
    ],
    (t) => lerp(0.0072, 0.0058, t),
    { ...W, seg: 9, steps: 3 },
  );
  k.tube(
    [
      [0, 0, -0.012],
      [0, 0, 0.02],
      [0, 0, 0.055],
    ],
    (t) => 0.0056 + 0.0014 * sin(t * PI),
    { kind: 'leather', color: 'leatherDark', seg: 9, steps: 4, snow: 0.1 },
  );
  // the blade: thickest along its middle, its corners rounded, the end dipped in cream paint
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        t = v,
        w = lerp(0.0062, 0.0235, smoothstep(0, 0.42, t)) * (1 - 0.65 * smoothstep(0.9, 1, t) ** 2),
        h = lerp(0.0062, 0.0026, smoothstep(0, 0.5, t));
      return [cos(a) * h, sin(a) * w, lerp(l - 0.15, l, t)];
    },
    [5, 8, 14][k.d],
    [2, 5, 12][k.d],
    { ...W, grain: 'v', exact: true, tint: (x, y, z) => (z > l - 0.052 ? CREAM : null) },
  );
  if (!k.d) return;
  // where it runs in the lock it is wrapped
  k.cyl(0.0092, 0.0092, 0.05, {
    kind: 'leather',
    color: 'leather',
    seg: 10,
    at: [0, 0, 0.215],
    rot: [PI / 2, 0, 0],
    bevel: fine ? 0.0015 : 0,
    snow: 0.2,
  });
  k.cyl(0.0125, 0.0125, 0.007, {
    kind: 'leather',
    color: 'leatherDark',
    seg: 10,
    at: [0, 0, 0.188],
    rot: [PI / 2, 0, 0],
    bevel: fine ? 0.002 : 0,
  });
}

/** The other oar lies aboard, across the seats. */
function spare(k) {
  k.at([0.082, BENCH.y + 0.0095, -0.3], [-0.058, -0.075, 0], () => k.at([0, 0, 0], [0, 0, PI / 2], () => oar(k, 0.62)));
}

/** Coffee, or soup. The lid is the cup, and it stands beside it. */
function thermos(k) {
  const fine = k.d === 2,
    GREEN = { kind: 'lacquer', color: mixColor('pine', 'pineLight', 0.45), rough: 0.38, snow: 0.1 },
    STEEL = { kind: 'metal', color: 'silver', rough: 0.3, metal: 0.8, snow: 0.05 };
  k.at([-0.078, BENCH.y, BENCH.z - 0.012], [0, 0.7, 0], () => {
    k.lathe(
      [
        [0, 0],
        [0.0148, 0],
        [0.0156, 0.0015],
        [0.0156, 0.006],
      ],
      { ...STEEL, seg: 20 },
    );
    k.lathe(
      [
        [0.0152, 0.006],
        [0.0158, 0.0075],
        [0.0158, 0.058],
        [0.0148, 0.0615],
        [0.0118, 0.066],
      ],
      { ...GREEN, seg: 20 },
    );
    k.lathe(
      [
        [0.0118, 0.066],
        [0.0118, 0.0705],
        [0.0092, 0.0715],
        [0.0092, 0.079],
        [0.0078, 0.0805],
        [0, 0.0805],
      ],
      { ...STEEL, seg: 18 },
    );
    if (fine)
      k.tube(
        [
          [0.0155, 0.05, 0],
          [0.027, 0.048, 0],
          [0.0285, 0.03, 0],
          [0.026, 0.016, 0],
          [0.0155, 0.0135, 0],
        ],
        0.0021,
        { ...GREEN, seg: 7, steps: 14 },
      );
  });
  k.at([CUP[0], BENCH.y, CUP[2]], () => {
    k.lathe(
      [
        [0, 0],
        [0.0098, 0],
        [0.0104, 0.0012],
        [0.0118, 0.019],
        [0.0108, 0.0192],
        [0.0098, 0.0145],
        [0, 0.0145],
      ],
      { ...STEEL, seg: 18, tint: (x, y, z) => (y > 0.014 && y < 0.0146 && hypot(x, z) < 0.0099 ? 'walnut' : null) },
    );
    if (fine)
      k.tube(
        [
          [0.0112, 0.0155, 0],
          [0.0185, 0.0145, 0],
          [0.0175, 0.0062, 0],
          [0.0106, 0.005, 0],
        ],
        0.0016,
        { ...STEEL, seg: 6, steps: 10 },
      );
  });
}

/** The anchor hangs from the stern, half in the ice, and its rope runs to the rower. */
function anchor(k) {
  const fine = k.d === 2,
    b = high(0),
    top = [0.045, b[1] + 0.024, b[2] - 0.06];
  k.tube([[0.045, b[1] + 0.008, b[2] + 0.05], [0.045, b[1] + 0.02, b[2] - 0.02], top], 0.0042, { ...IRON, seg: 7, steps: 6 });
  k.cyl(0.0088, 0.0088, 0.006, {
    ...IRON,
    seg: 12,
    at: [top[0], top[1] - 0.004, top[2] - 0.002],
    rot: [0, 0, PI / 2],
    bevel: fine ? 0.0012 : 0,
  });
  k.cyl(0.026, 0.0075, 0.05, { ...IRON, color: 'slate', seg: 7, at: [top[0], 0.052, top[2] - 0.011], bevel: fine ? 0.003 : 0, snow: 0.4 });
  const rope = [
    [top[0], 0.078, top[2] - 0.011],
    [top[0], top[1] - 0.004, top[2] - 0.0112],
  ];
  const home = [
    [top[0], top[1] + 0.0055, top[2] - 0.001],
    [0.046, b[1] + 0.012, b[2] + 0.02],
    [0.05, 0.125, -0.39],
    [0.03, 0.112, -0.33],
    [0.012, 0.114, -0.31],
  ];
  fine ? k.rope(rope, 0.0026, { ...ROPE, twist: 34 }) : k.tube(rope, 0.0028, { ...ROPE, seg: 6, steps: 1 });
  fine ? k.rope(home, 0.0026, { ...ROPE, twist: 30 }) : k.tube(home, 0.0028, { ...ROPE, seg: 6, steps: 14 });
  // the rest of it, coiled on the lid
  const turns = fine ? 45 : 19,
    coil = Array.from({ length: turns + 1 }, (_, i) => {
      const t = i / turns,
        q = t * TAU * 2.6 + 0.6;
      return [-0.05 + sin(q) * (0.034 - 0.006 * t), 0.1095 + 0.011 * t, -0.34 + cos(q) * (0.028 - 0.005 * t)];
    });
  fine ? k.rope(coil, 0.0034, { ...ROPE, twist: 17 }) : k.tube(coil, 0.0034, { ...ROPE, seg: 5, steps: 24 });
}

/** The landing net lies on the angler's seat, its handle toward the bow. */
function net(k) {
  const fine = k.d === 2,
    W = { kind: 'wood', color: mixColor('walnut', 'cedarwood', 0.5), snow: 0.25 },
    RX = 0.036,
    RZ = 0.047;
  k.at([0.004, 0.0965, 0.172], [0, 0.2, 0], () => {
    k.tube(
      [
        [0, 0.001, RZ],
        [0, 0.003, RZ + 0.03],
        [0, 0.004, RZ + 0.066],
      ],
      (t) => 0.0042 + 0.0016 * t,
      { ...W, seg: 8, steps: 4 },
    );
    k.tube(
      Array.from({ length: 17 }, (_, i) => [sin((i / 16) * TAU) * RX, 0, cos((i / 16) * TAU) * RZ]),
      0.0034,
      { ...W, seg: 7, steps: 26 },
    );
    if (!fine) return;
    // the mesh: knotted cord in squares set on their corners, slack in the middle
    for (const s of [-1, 1])
      for (let i = -5; i <= 5; i++) {
        const c = i * 0.0105,
          p = [];
        for (let j = 0; j <= 24; j++) {
          const q = lerp(-0.062, 0.062, j / 24),
            x = (q + c) * Math.SQRT1_2,
            z = s * (q - c) * Math.SQRT1_2,
            e = (x / RX) ** 2 + (z / RZ) ** 2;
          if (e < 0.98) p.push([x, -0.0022 + 0.0036 * noise3(x * 60, z * 60, 3) * (1 - e), z]);
        }
        if (p.length > 2) k.tube(p, 0.00075, { kind: 'cloth', color: 'canvasDark', snow: 0.1, seg: 4, steps: p.length });
      }
  });
}

/** What the winter has put on it and round it. */
export function winter(k) {
  const d = k.d,
    g = k.rng,
    many = [3, 8, 22][d],
    few = [2, 4, 9][d];
  // in the bow, in the stern, and on the angler's side of the middle; the rower's place is free, for that is where the cup stands
  const bed = (z0, z1, deep, y0 = null, x = 0, half = 1) =>
    loaf(
      k,
      (t) => {
        const z = lerp(z0, z1, t),
          u = at(z),
          e = max(0, 1 - (2 * t - 1) ** 4) ** 0.5,
          h = deep * e * (0.75 + 0.5 * noise3(z * 13, deep * 90, 2)),
          y = (y0 ?? floor(z)) - 0.004;
        return { p: [x * wide(u, y), y, z], side: [1, 0, 0], w: 2 * half * wide(u, y + h * 0.7) * (0.75 + 0.25 * e), h: h + 0.001 };
      },
      many,
      few,
    );
  bed(0.34, 0.5, 0.05);
  bed(-0.285, -0.13, 0.03, null, 0.25, 0.7);
  bed(-0.4, -0.3, 0.02, 0.106, 0.42, 0.5);
  if (d) bed(0.0, 0.13, 0.026, null, 0.4, 0.55);
  loaf(
    k,
    (t) => {
      const x = lerp(0.03, wide(at(BENCH.z), BENCH.y) - 0.006, t),
        e = max(0, 1 - (2 * t - 1) ** 6) ** 0.5;
      return {
        p: [x, BENCH.y - 0.002, BENCH.z],
        side: [0, 0, -1],
        w: 0.082 * (0.7 + 0.3 * e),
        h: 0.022 * e * (0.8 + 0.4 * noise3(x * 30, 5, 1)) + 0.001,
      };
    },
    [2, 5, 12][d],
    few,
  );
  // along the rails, where nobody has leaned on them
  for (const [s, a, b] of [
    [-1, 0.02, 0.33],
    [-1, 0.66, 0.97],
    [1, 0.04, 0.42],
    [1, 0.6, 0.98],
  ])
    loaf(
      k,
      (t) => {
        const u = lerp(a, b, t),
          p = high(u),
          e = max(0, 1 - abs(2 * t - 1) ** 5) ** 0.5;
        return {
          p: [s * (p[0] + 0.002), p[1] + 0.005, p[2]],
          side: [1, 0, 0],
          w: 0.02 + 0.007 * noise3(p[2] * 25, s, 1),
          h: (0.01 + 0.013 * noise3(p[2] * 18, s, 4)) * e + 0.001,
        };
      },
      [2, 6, 16][d],
      [2, 3, 7][d],
    );
  // the ice has been pushed up all round, and the wind has laid snow against the far side
  const N = [9, 22, 26][d];
  for (let i = 0; i < N; i++) {
    const s = i % 2 ? 1 : -1,
      u = clamp(0.12 + (0.54 * (i + g())) / N),
      a = low(u),
      r = 0.04 + 0.04 * g(),
      w = lerp(a[0], high(u)[0], clamp((0 - a[1]) / (high(u)[1] - a[1])));
    if (s < 0 && abs(a[2] - 0.06) < 0.07) continue; // the oar lies there
    plate(k, [s * (w + r * 0.95), -0.006, a[2]], r, 0.3 + 0.5 * g(), s > 0 ? -PI / 2 + 0.5 * (g() - 0.5) : PI / 2 + 0.5 * (g() - 0.5));
  }
  for (let i = 0; i < [0, 8, 22][d]; i++) {
    const a = g() * TAU;
    k.ball(0.006 + 0.01 * g(), {
      kind: 'ice',
      color: mixColor('riverBlue', 'snow', 0.72),
      sub: 1,
      lump: { amp: 0.4, freq: 1.4, seed: i },
      at: [cos(a) * (0.19 + 0.08 * g()), 0.002, sin(a) * 0.5],
      flat: true,
      snow: 0.4,
    });
  }
  drift(k, [0.17, -0.004, -0.4], [0.2, -0.004, -0.02], 0.13, 0.05);
  drift(k, [0.19, -0.004, 0.02], [0.1, -0.004, 0.42], 0.11, 0.045);
  drift(k, [-0.13, -0.004, -0.46], [-0.17, -0.004, -0.2], 0.09, 0.03);
  // where the oar has frozen in
  const [x, , z] = OAR.foot;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + 0.4;
    plate(k, [x + sin(a) * 0.045, -0.006, z + cos(a) * 0.045], 0.026 + 0.014 * g(), 0.35 + 0.4 * g(), a + PI);
  }
}
