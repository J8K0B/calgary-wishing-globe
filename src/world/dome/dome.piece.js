// The Saddledome from outside: a wall of ribbed concrete that belongs to a sphere, thirty-two columns, and the ring beam with its red band where the saddle
// cuts the sphere off. The roof itself is roof.js, the lit concourse at the foot concourse.piece.js, the entrance doors.piece.js, the bowl bowl.piece.js.
import { DOME, GROUND, RIM_LAMPS } from '../../core/layout.js';
import { smoothstep } from '../../core/random.js';
import {
  COLUMNS,
  DRUM,
  DRUMS,
  EAVE,
  GLASS,
  LAMP,
  PORCH,
  SILL,
  TAU,
  bayAt,
  columnAt,
  lampAngle,
  rimY,
  ringAt,
  wallAt,
  wallR,
} from './outline.js';

const { sin, cos, abs, PI } = Math;
const HALF = PI / COLUMNS;
export const HOME = { x: DOME.x, z: DOME.z, h: DOME.h, y: GROUND };

/** A band round the building. profile: [[out, up], ...] from below to above, outside facing out; o: options of the kit. */
export function hoop(k, n, profile, o, a0 = 0, a1 = TAU) {
  for (let i = 0; i < profile.length - 1; i++) {
    const [p, q] = [profile[i], profile[i + 1]];
    k.sheet((u, v) => ringAt(a0 + (a1 - a0) * u, p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v), n, 1, {
      exact: true,
      ...o,
      ...(p[2] ?? {}),
    });
  }
}
/** The same, level: profile [[r, y], ...]. */
export function ring(k, n, profile, o, a0 = 0, a1 = TAU) {
  for (let i = 0; i < profile.length - 1; i++) {
    const [p, q] = [profile[i], profile[i + 1]];
    k.sheet(
      (u, v) => {
        const a = a0 + (a1 - a0) * u,
          r = p[0] + (q[0] - p[0]) * v;
        return [sin(a) * r, p[1] + (q[1] - p[1]) * v, cos(a) * r];
      },
      n,
      1,
      { exact: true, ...o, ...(p[2] ?? {}) },
    );
  }
}

/** One bay of the wall: twelve ribs between two columns. */
function bay(k, b) {
  const { d } = k,
    a = bayAt(b),
    high = rimY(a) - EAVE - SILL,
    RIBS = 12,
    per = [0, 2, 4][d],
    deep = 0.013;
  // flat crests and a groove between them; at the columns, the sill and the ring the panel is plain
  const groove = (u) => {
    if (!d) return 0;
    const f = (((u * RIBS + 0.25) % 1) + 1) % 1,
      g = d === 1 ? 1 - abs(f - 0.5) * 2 : f < 0.5 ? 0 : 1 - abs(f - 0.75) * 4;
    return g;
  };
  const tone = 0.94 + 0.09 * sin(b * 12.9898) * cos(b * 4.1414);
  k.sheet(
    (u, v) => wallAt(a + (u * 2 - 1) * HALF, v, -deep * groove(u) * (d === 2 ? 1 : 0)),
    d ? RIBS * per : 1,
    [2, high > 1.2 ? 4 : 2, high > 1.2 ? 8 : 5][d],
    {
      exact: true,
      kind: 'concrete',
      aux: 1,
      grain: 'v',
      color: 'concrete',
      phase: (b * 0.381) % 1,
      snow: 0.5,
      shade: (x, y, z) => {
        const u = (((Math.atan2(x, z) - a + PI * 5) % TAU) - PI) / HALF / 2 + 0.5,
          under = 1 - 0.34 * smoothstep(0.4, 0, rimY(a) - EAVE - y);
        return tone * under * (d ? 1 - (d === 1 ? 0.3 : 0.36) * groove(u) : 0.87);
      },
    },
  );
  // where the wall is high, belts between the courses of panels and small windows above them
  for (const [y, least] of [
    [1.28, 1.95],
    [2.12, 2.72],
  ]) {
    if (rimY(a) - EAVE < least) continue;
    if (d)
      k.sheet(
        (u, v) => {
          const r = wallR(y) + 0.014,
            q = a + (u * 2 - 1) * HALF * 0.94;
          return [sin(q) * r, y + (v - 0.5) * 0.028, cos(q) * r];
        },
        d === 2 ? 4 : 2,
        1,
        { exact: true, thick: d === 2 ? 0.02 : 0, kind: 'concrete', aux: 1, color: 'concreteDark', snow: 0.8 },
      );
    for (let i = 0; i < 4; i++) {
      const q = a + ((i - 1.5) / 4) * HALF * 1.62,
        on = (b * 7 + i * 3 + (y > 2 ? 5 : 0)) % 5 > 1;
      if (!d && (i === 0 || !on)) continue;
      const w = d ? 0.052 : 0.075,
        h = d ? 0.115 : 0.1,
        r = wallR(y + 0.13) + 0.004;
      k.at([sin(q) * r, y + 0.13, cos(q) * r], [0, q, 0], () => {
        if (d === 2) {
          k.box(w + 0.026, 0.012, 0.03, { at: [0, h / 2 + 0.006, 0.004], kind: 'concrete', aux: 1, color: 'concrete', snow: 0.5 });
          k.box(w + 0.026, 0.012, 0.036, { at: [0, -h / 2 - 0.006, 0.008], kind: 'concrete', aux: 1, color: 'concrete' });
          for (const s of [-1, 1]) k.box(0.011, h, 0.026, { at: [s * (w / 2 + 0.0055), 0, 0.004], kind: 'metal', color: 'iron', snow: 0 });
          k.box(0.005, h, 0.012, { at: [0, 0, 0.004], kind: 'metal', color: 'iron', snow: 0 });
        }
        k.quad(w, h, {
          at: [0, 0, 0.003],
          ...(on ? { kind: 'window', color: 'window' } : { kind: 'skin', color: 'denim', rough: 0.25 }),
          snow: 0,
        });
      });
    }
  }
}

/** A column from the street to the ring: round where people walk by, a fin where it holds the wall. */
function column(k, i) {
  const { d } = k,
    a = columnAt(i),
    top = rimY(a) - EAVE + 0.02,
    s = sin(a),
    c = cos(a),
    rows = [1, top > 1.9 ? 4 : 2, top > 1.9 ? 9 : 5][d],
    w = d ? 0.026 : 0.034,
    out = (v) => 0.105 - 0.035 * v; // a little deeper at the foot
  const at = (side, o, v) => {
    const y = SILL + (top - SILL) * v,
      r = wallR(y) + o;
    return [s * r + c * side, y, c * r - s * side];
  };
  const o = { exact: true, kind: 'concrete', aux: 1, grain: 'v', color: 'concrete', phase: (i * 0.618) % 1, snow: 0.6 };
  if (!d) {
    // two faces that meet in an edge
    k.sheet((u, v) => at(-w * (1 - u), out(v) * u - 0.01, v), 1, rows, { ...o, shade: () => 1.08 });
    k.sheet((u, v) => at(w * u, out(v) * (1 - u) - 0.01, v), 1, rows, { ...o, shade: () => 0.86 });
    return;
  }
  const b = d === 2 ? 0.006 : 0;
  k.sheet((u, v) => at((u * 2 - 1) * (w - b), out(v), v), 1, rows, { ...o, shade: () => 1.12 });
  k.sheet((u, v) => at(-w, -0.02 + (out(v) + 0.02 - b) * u, v), 1, rows, { ...o, shade: () => 0.95 });
  k.sheet((u, v) => at(w, out(v) - b - (out(v) + 0.02 - b) * u, v), 1, rows, { ...o, shade: () => 0.95 });
  if (b)
    for (const q of [-1, 1])
      k.sheet((u, v) => (q < 0 ? at(-w + b * u, out(v) - b * (1 - u), v) : at(w - b * (1 - u), out(v) - b * u, v)), 1, rows, {
        ...o,
        shade: () => 1.05,
      });
  // the foot, under the roof of the concourse
  const r = GLASS.r + 0.115;
  k.cyl(0.026, 0.023, SILL - 0.08, { at: [s * r, 0.04, c * r], base: true, seg: 10, open: true, ...o, exact: undefined });
  if (d === 2)
    k.cyl(0.036, 0.032, 0.03, {
      at: [s * r, 0.045, c * r],
      base: true,
      seg: 12,
      bevel: 0.006,
      ...o,
      exact: undefined,
      color: 'concreteDark',
    });
}

function drum(k, a) {
  const { d } = k,
    { at, r, h } = DRUM,
    n = [8, 20, 72][d],
    red = { kind: 'paint', color: 'signal', rough: 0.55, snow: 0.6, phase: 0.4 };
  k.at([sin(a) * at, 0, cos(a) * at], [0, a, 0], () => {
    if (d) k.cyl(r + 0.02, r + 0.02, 0.09, { base: true, seg: 28, kind: 'concrete', aux: 1, color: 'concreteDark' });
    k.sheet(
      (u, v) => {
        const q = u * TAU,
          e = d === 2 ? r - 0.007 * (0.5 + 0.5 * cos(q * 36)) ** 3 : r;
        return [sin(q) * e, 0.09 + v * (h - 0.09), cos(q) * e];
      },
      d === 2 ? 144 : n,
      1,
      { exact: true, ...red, grain: 'v', shade: (x, y) => 0.82 + 0.18 * smoothstep(0.05, 0.5, y) },
    );
    k.cyl(r + 0.022, r + 0.022, 0.05, {
      at: [0, h, 0],
      base: true,
      seg: 28,
      bevel: d ? 0.01 : 0,
      kind: 'concrete',
      aux: 1,
      color: 'concrete',
    });
    if (!d) return;
    // a stair winds up behind these slits
    for (let i = 0; i < 5; i++) {
      const q = -0.95 + i * 0.475,
        y = 0.36 + i * 0.165;
      k.at([sin(q) * (r + 0.002), y, cos(q) * (r + 0.002)], [0, q, 0], () => {
        k.quad(0.034, 0.15, { kind: 'window', color: 'window', snow: 0 });
        if (d === 2) for (const s of [-1, 1]) k.box(0.008, 0.166, 0.014, { at: [s * 0.021, 0, 0], kind: 'metal', color: 'iron', snow: 0 });
      });
    }
    if (d === 2) {
      // on its roof: a hatch, a pipe, a rail
      k.box(0.16, 0.03, 0.12, { at: [0.06, h + 0.06, -0.04], kind: 'metal', color: 'steel', bevel: 0.006 });
      k.cyl(0.014, 0.014, 0.11, { at: [-0.12, h + 0.05, 0.04], base: true, seg: 10, kind: 'metal', color: 'silver' });
      k.cyl(0.024, 0.024, 0.012, { at: [-0.12, h + 0.165, 0.04], seg: 10, kind: 'metal', color: 'silver' });
    }
  });
}

/** Seen from the plaza, half of the ring lies behind the saddle: what stands on it there is left out where nobody comes near. */
const RING_N = [40, 96, 256];

export default {
  id: 'dome',
  anchor: HOME,
  lod: [3, 12.5],
  static(k) {
    const { d } = k,
      n = RING_N[d];
    for (let b = 0; b < COLUMNS; b++) bay(k, b);
    for (let i = 0; i < COLUMNS; i++) column(k, i);
    for (const a of DRUMS) drum(k, a);

    // the ring beam: concrete below, the red band, a thin pale lip on which the lamps stand, and behind it the gutter where the roof begins
    const red = { kind: 'paint', color: 'signal', rough: 0.5, snow: 0, glow: 0.035, phase: 0.2 },
      pale = { kind: 'concrete', aux: 1, color: 'concrete', phase: 0.7, glow: 0, rough: 0.92, snow: 0.6 };
    if (!d) {
      hoop(
        k,
        n,
        [
          [-0.03, -0.2, pale],
          [0.02, -0.155],
          [0.05, 0.1, pale],
          [-0.06, 0.082],
        ],
        red,
      );
    } else {
      hoop(
        k,
        n,
        [
          [-0.17, -0.165, { ...pale, color: 'concreteDark' }],
          [-0.02, -0.2, { ...pale }],
          [0.0, -0.165, { ...pale, color: 'concreteDark' }],
          [0.022, -0.16],
          [0.034, -0.15],
          ...(d === 2
            ? [
                [0.041, -0.045, { ...red, color: 'crimson' }],
                [0.036, -0.041, { ...red, color: 'crimson' }],
                [0.036, -0.035, { ...red, color: 'crimson' }],
                [0.042, -0.031],
              ]
            : []),
          [0.05, 0.074],
          [0.044, 0.084, { ...pale, color: 'plaster', snow: 0.2 }],
          [0.05, 0.088, { ...pale, color: 'plaster', snow: 0.2 }],
          [0.05, 0.1, { ...pale, color: 'plaster', snow: 0.2 }],
          // it leans inward: from the plaza one sees the top of the far side, not a hair of light along its edge
          [0.042, 0.108, { ...pale, color: 'plaster', snow: 0.4 }],
          [-0.056, 0.086, { ...pale }],
          [-0.06, -0.06],
        ],
        red,
      );
      // seams of the metal
      if (d === 2)
        for (let i = 0; i < 128; i++) {
          const a = (i / 128) * TAU,
            [x, y, z] = ringAt(a, 0.0415, -0.03),
            up = Math.atan2(rimY(a + 0.01) - rimY(a - 0.01), 0.02 * (DOME.r + 0.04));
          k.box(0.004, 0.222, 0.008, { at: [x, y - 0.006, z], rot: [0, a, up], ...red, color: 'crimson', bevel: 0 });
        }
    }

    // a socket for every lamp (lamps.js)
    if (d)
      for (let i = 0; i < RIM_LAMPS; i++) {
        const a = lampAngle(i),
          [x, y, z] = ringAt(a, LAMP.out, 0.1);
        k.cyl(0.0145, 0.0125, 0.024, {
          at: [x, y, z],
          rot: [0, a, Math.atan2(rimY(a + 0.01) - rimY(a - 0.01), 0.02 * DOME.r)],
          base: true,
          seg: d === 2 ? 10 : 5,
          open: true,
          kind: 'metal',
          color: 'bronze',
          snow: 0,
        });
      }

    // the roof of the concourse goes round like a brim
    ring(
      k,
      [32, 64, 128][d],
      d
        ? [
            [GLASS.r - 0.09, GLASS.y1, { color: 'plaster', glow: 0.02, snow: 0 }],
            [PORCH - 0.02, GLASS.y1 + 0.008],
            [PORCH, GLASS.y1 + 0.018, { color: 'signal', kind: 'paint' }],
            [PORCH, SILL - 0.012],
            [PORCH - 0.012, SILL, { snow: 1 }],
          ].concat([[wallR(SILL) - 0.02, SILL + 0.02]])
        : [
            [PORCH, GLASS.y1, { color: 'signal', kind: 'paint' }],
            [PORCH, SILL, { snow: 1 }],
            [wallR(SILL) - 0.02, SILL + 0.02],
          ],
      pale,
    );
    // the step round the foot
    if (d)
      ring(
        k,
        [32, 64, 128][d],
        [
          [PORCH + 0.05, 0.0],
          [PORCH + 0.05, 0.045],
          [PORCH + 0.043, 0.053],
          [GLASS.r - 0.02, 0.058],
        ],
        {
          ...pale,
          color: 'concreteDark',
          snow: 0.8,
        },
      );
  },
  setup(ctx, h) {
    // the string of light round the foot, on the snow and up the wall
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU;
      h.lamp({ at: [sin(a) * 3.98, 0.42, cos(a) * 3.98], color: 'lantern', power: 0.62, radius: 1.25 });
    }
  },
};
