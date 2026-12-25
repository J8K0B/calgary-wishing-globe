import { TAU } from '../../../core/random.js';
import { SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { block, sagging } from './parts.js';

// Warm bulbs, and what they hang from. By day they are milky glass, and as it gets dark they burn (kind 'neon', core/material.js).
//
//   bulb(k, at, r, color)                                  one of them, with a brass socket when one looks closely
//   bulbs(k, points, { gap, r, colors, closed })           a row along a line: the edge of a sign, an eave
//   lights(k, a, b, { n, sag, r, colors })                 a string of them from a to b, hanging from its cable
//   sign(k, { at, rot, w, h, ink, color, frame, lit })     a painted board with a frame, with bulbs round it if lit
//   lantern(k, at, s)                                      a storm lantern, s high
//   written('PRIZES', { color })                           the painter for the ink region of a sign: one line, as large as it fits
//
// They cost 8 triangles each from afar and near by, 90 at the nose, so count them. For the light that they throw on snow and people call h.lamp(...) in setup().
const { sin, cos, max, hypot, ceil, round } = Math;
const OCTA = {
  p: [0, 1, 0, 0, -1, 0, 0, 0, 1, 1, 0, 0, 0, 0, -1, -1, 0, 0],
  i: [0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 2, 1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 2, 5],
};
/** Eight triangles with the normals of a ball: enough for anything as small as a bulb, a berry or a button. */
export const bead = (k, at, r, o = {}) =>
  k.emit(
    { p: OCTA.p.map((q) => q * r), n: [...OCTA.p], g: new Array(12).fill(0), i: [...OCTA.i] },
    { at, kind: 'neon', color: 'lantern', snow: 0, ...o },
  );

export function bulb(k, at, r = 0.011, color = 'lantern', o = {}) {
  if (k.d < 2) return void bead(k, at, r * (k.d ? 1.12 : 1.5), { color, ...o });
  k.ball(r, { at, sub: r < 0.0085 ? 0 : 1, scale: [1, 1.14, 1], kind: 'neon', color, snow: 0, ...o });
  if (r < 0.0085) return;
  k.cyl(r * 0.52, r * 0.6, r * 0.8, { at: [at[0], at[1] + r * 1.35, at[2]], seg: 7, open: true, kind: 'metal', color: 'brass', snow: 0 }); // prettier-ignore
}

/** A painter for ctx.ink.region(): one line of sign writing in the middle, as large as it fits. ground: a colour behind it. y, h: only that part of the region, in fractions. */
export const written =
  (text, { color = 'crimson', family = SHOW, weight = 400, fill = 0.94, ground = null, y = 0, h = 1, clear = true } = {}) =>
  (c, s) => {
    const top = s.h * y,
      high = s.h * h;
    if (ground && clear) {
      c.fillStyle = css(ground);
      c.fillRect(0, top, s.w, high);
    }
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const size = fitText(c, text, s.w * fill, high * 1.22 * fill, family, weight),
      m = c.measureText(text),
      up = m.actualBoundingBoxAscent || size * 0.7,
      down = m.actualBoundingBoxDescent || 0;
    c.fillStyle = css(color);
    c.fillText(text, s.w / 2, top + (high + up - down) / 2);
  };

/** Places along a line of corners, the same distance apart. */
export function along(points, gap, closed = false) {
  const pts = closed ? [...points, points[0]] : points,
    run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + hypot(...pts[i].map((q, j) => q - pts[i - 1][j])));
  const len = run.at(-1),
    n = max(1, round(len / gap)),
    out = [];
  for (let i = 0, j = 0; i < (closed ? n : n + 1); i++) {
    const s = (i / n) * len;
    while (j < run.length - 2 && run[j + 1] < s) j++;
    const t = (s - run[j]) / (run[j + 1] - run[j] || 1);
    out.push(pts[j].map((q, a) => q + (pts[j + 1][a] - q) * t));
  }
  return out;
}

export function bulbs(k, points, o = {}) {
  const { gap = 0.045, r = 0.009, colors = ['lantern'], closed = false, ...more } = o;
  along(points, k.d ? gap : gap * 2, closed).forEach((at, i) =>
    bulb(k, at, r, colors[i % colors.length], { phase: (i * 0.37) % 1, ...more }),
  );
}

export function lights(k, a, b, o = {}) {
  const { n = 9, sag = 0.06, r = 0.012, colors = ['lantern'], wire = 'ink', aux = 0 } = o,
    N = k.d ? n : ceil(n / 2),
    pts = sagging(a, b, sag, N * 2);
  if (k.d) k.tube(pts, 0.0022, { straight: true, seg: k.d === 2 ? 5 : 5.5, kind: 'cloth', color: wire, snow: 0.2, caps: false });
  for (let i = 0; i < N; i++) {
    const [x, y, z] = pts[i * 2 + 1];
    bulb(k, [x, y - r * (k.d === 2 ? 1.7 : 1), z], r, colors[i % colors.length], { phase: (i * 0.37) % 1, aux });
  }
}

/** A painted board that faces +z, its middle at the origin. lit: the gap between the bulbs round it, 0 for none. */
export function sign(k, o = {}) {
  const { at, rot, w = 0.4, h = 0.1, t = 0.014, ink, color = 'canvas', frame = 'turquoise', kind = 'lacquer', lit = 0, bulbR = 0.0075, colors, glow = 0.03 } = o; // prettier-ignore
  k.at(at, rot, () => {
    block(k, w, h, t, { kind, color, ink, bevel: 0.002, snow: 0.6, glow });
    if (frame) {
      const f = 0.011;
      for (const s of [-1, 1]) {
        block(k, w + f * 2, f, t + 0.008, { at: [0, s * (h / 2 + f / 2), 0], kind, color: frame, bevel: 0.0025 });
        if (k.d) block(k, f, h, t + 0.008, { at: [s * (w / 2 + f / 2), 0, 0], kind, color: frame, bevel: 0.0025 });
      }
    }
    if (lit) {
      const x = w / 2 + 0.0055,
        y = h / 2 + 0.0055,
        z = t / 2 + 0.008;
      bulbs(k, [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], { gap: lit, r: bulbR, closed: true, colors }); // prettier-ignore
    }
  });
}

export function lantern(k, at, s = 0.075, o = {}) {
  const metal = { kind: 'metal', color: o.color ?? 'iron', snow: 0.3 };
  k.at(at, null, () => {
    k.cyl(s * 0.3, s * 0.26, s * 0.2, { at: [0, s * 0.1, 0], seg: 14, ...metal });
    k.lathe([[s * 0.17, s * 0.2], [s * 0.27, s * 0.38], [s * 0.24, s * 0.55], [s * 0.15, s * 0.66]], { seg: 14, kind: 'window', color: 'window' }); // prettier-ignore
    k.cyl(s * 0.2, s * 0.1, s * 0.12, { at: [0, s * 0.71, 0], seg: 14, ...metal });
    if (!k.d) return;
    for (const x of [-1, 1]) k.tube([[x * s * 0.27, s * 0.12, 0], [x * s * 0.33, s * 0.4, 0], [x * s * 0.2, s * 0.72, 0]], s * 0.022, { seg: 6, steps: 6, ...metal }); // prettier-ignore
    k.tube(
      Array.from({ length: 7 }, (_, i) => [cos((i / 6) * TAU * 0.5) * s * 0.26, s * 0.62 + sin((i / 6) * TAU * 0.5) * s * 0.4, 0]),
      s * 0.014,
      { seg: 5, steps: 10, ...metal },
    );
  });
}
