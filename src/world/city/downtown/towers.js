// The towers of downtown, each drawn about its own foot with its front (+z) to the Dome. None of them is a portrait; together they are the skyline one knows.
import { mixColor } from '../../../core/kit.js';
import { bar } from '../lib/bar.js';
import { block, parapet, rect, spire } from '../lib/block.js';

const { sin, cos, PI } = Math;
const glass = (color, o) => ({ kind: 'tower', color, snow: 0, aux: 0.36, phase: 0, ...o }),
  stone = (color, o) => ({ kind: 'concrete', color, aux: 1, ...o }),
  steel = (color = 'canvas', o) => ({ kind: 'lacquer', color, snow: 0.4, ...o });

/** What stands on every flat roof: a hut for the lifts, fans, a mast. */
export function plant(k, w, d, y, seed = 1) {
  if (!k.d) return;
  const r = (n) => (((seed * 0.618 + n * 0.377) % 1) + 1) % 1;
  k.box(w * 0.42, 0.075, d * 0.4, { at: [(r(1) - 0.5) * w * 0.3, y, (r(2) - 0.5) * d * 0.3], base: true, bevel: 0.004, ...stone('concrete') }); // prettier-ignore
  if (k.d < 2) return;
  for (let i = 0; i < 3; i++) {
    const x = (r(i + 3) - 0.5) * w * 0.72,
      z = (i % 2 ? 1 : -1) * d * 0.33;
    k.cyl(0.022, 0.022, 0.026, { at: [x, y, z], base: true, seg: 12, kind: 'metal', color: 'silver', snow: 0.8 });
    k.cyl(0.0165, 0.0165, 0.002, { at: [x, y + 0.0275, z], seg: 12, kind: 'paint', color: 'ink', snow: 0.4 });
  }
  const x = (r(7) - 0.5) * w * 0.6;
  k.cyl(0.0032, 0.0014, 0.17, { at: [x, y, 0], base: true, seg: 6, kind: 'metal', color: 'steel', snow: 0 });
  k.ball(0.0042, { at: [x, y + 0.17, 0], sub: 1, kind: 'neon', color: 'neonRed' });
}

/** Where the platform of the window cleaner hangs before the crescent: its middle, and how far out the ropes are. */
export const LIFT = { x: -0.15, z: 0.135, w: 0.07 };
/** The platform itself, its floor at the origin. */
export function platform(k) {
  const rail = { kind: 'lacquer', color: 'amber', snow: 0.4 };
  k.box(0.17, 0.008, 0.055, { at: [0, -0.004, 0], bevel: 0.002, kind: 'metal', color: 'steel' });
  for (const y of [0.028, 0.055])
    for (const s of [-1, 1]) {
      k.box(0.17, 0.004, 0.004, { at: [0, y, s * 0.027], ...rail });
      k.box(0.004, 0.004, 0.055, { at: [s * 0.084, y, 0], ...rail });
    }
  for (const [x, z] of rect(0.168, 0.054)) k.box(0.004, 0.058, 0.004, { at: [x, 0.029, z], ...rail });
  k.cyl(0.011, 0.013, 0.022, { at: [0.055, 0, 0.004], base: true, seg: 12, open: true, kind: 'metal', color: 'silver', snow: 0 });
  k.ball(0.011, { at: [0.055, 0.021, 0.004], scale: [1, 0.5, 1], sub: 2, kind: 'cloth', color: 'canvas', snow: 0 });
  for (const s of [-1, 1]) k.box(0.012, 0.018, 0.012, { at: [s * LIFT.w, 0.006, 0], kind: 'lacquer', color: 'iron', snow: 0 });
}

/** The tall crescent, held in a net of white steel. Its hollow side catches the sun, and looks at the Dome. */
export function crescent(k, { h: H = 3.9 } = {}) {
  const { d } = k,
    n = [4, 8, 16][d],
    F = 0.74,
    Z = 0.53,
    r0 = 0.46,
    r1 = 0.62,
    at = (f, r) => [sin(f) * r, Z - cos(f) * r],
    foot = [
      ...Array.from({ length: n + 1 }, (_, i) => at(-F + (2 * F * i) / n, r0)),
      ...(d ? [at(F + 0.09, r0 + 0.035), at(F + 0.12, (r0 + r1) / 2), at(F + 0.075, r1 - 0.035)] : []),
      ...Array.from({ length: n + 1 }, (_, i) => at(F - (2 * F * i) / n, r1)),
      ...(d ? [at(-F - 0.075, r1 - 0.035), at(-F - 0.12, (r0 + r1) / 2), at(-F - 0.09, r0 + 0.035)] : []),
    ];
  block(k, foot, -0.03, H - 0.1, glass('riverBlue', { color: mixColor('glass', 'riverBlue', 0.45), lot: 1 }), {}, { soft: true });
  // a screen of glass goes on above the roof
  if (d) block(k, foot, H - 0.1, H, glass('glass', { aux: 1, lot: 2 }), null, { soft: true });
  const ROWS = 7,
    CELLS = 4,
    cell = (2 * F) / CELLS,
    row = (H - 0.02) / ROWS,
    net = steel('canvas', { snow: 0.3 });
  const line = (f0, way, r, out) => {
    // from the street to the roof, as long as it stays on the wall
    const pts = [];
    for (let j = 0; j <= ROWS * 2; j++) {
      const f = f0 + (way * cell * j) / 4;
      if (f < -F - 1e-6 || f > F + 1e-6) continue;
      const [x, z] = at(f, r);
      pts.push({ p: [x, (row * j) / 2, z], n: [-sin(f) * out, 0, cos(f) * out] });
    }
    if (pts.length > 1) bar(k, pts.filter((_, i) => d || i % 2 === 0 || i === pts.length - 1), { w: d ? 0.017 : 0.024, t: d ? 0.012 : 0.006 }, net, false); // prettier-ignore
  };
  for (const [r, out] of d
    ? [
        [r0 - 0.001, 1],
        [r1 + 0.001, -1],
      ]
    : [[r0 - 0.001, 1]])
    // prettier-ignore
    for (const way of [1, -1]) for (let c = -ROWS / 2; c <= CELLS + ROWS / 2; c++) line(-F + cell * c, way, r, out);
  if (d)
    for (let j = 1; j <= ROWS; j++)
      for (const [r, out] of [
        [r0 - 0.001, 1],
        [r1 + 0.001, -1],
      ])
        bar(
          k,
          Array.from({ length: n + 1 }, (_, i) => {
            const f = -F + (2 * F * i) / n,
              [x, z] = at(f, r);
            return { p: [x, row * j, z], n: [-sin(f) * out, 0, cos(f) * out] };
          }),
          { w: 0.011, t: 0.009 },
          net,
          false,
        );
  // two ropes, and the beam they hang from: the window cleaner goes up and down here
  if (d) {
    for (const s of [-1, 1]) {
      k.tube([[LIFT.x + s * LIFT.w, 0, LIFT.z], [LIFT.x + s * LIFT.w, H + 0.03, LIFT.z]], 0.0021, { straight: true, seg: 4, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
      k.box(0.01, 0.012, 0.16, { at: [LIFT.x + s * LIFT.w, H + 0.036, LIFT.z - 0.07], kind: 'metal', color: 'steel', snow: 0.6 });
    }
  }
  if (d < 2) return;
  // gardens behind the glass, far up, where one can have lunch under a tree
  for (const y of [1.66, 3.33]) {
    k.sheet((u, v) => { const [x, z] = at(-F * 0.92 + F * 1.84 * u, r0 - 0.0015); return [x, y + 0.13 * v, z]; }, 14, 1, { exact: true, kind: 'window', color: 'window', snow: 0 }); // prettier-ignore
    for (let i = 0; i < 9; i++) {
      const [x, z] = at(-F * 0.85 + (F * 1.7 * i) / 8, r0 - 0.004);
      k.ball(0.021, { at: [x, y + 0.042 + 0.012 * (i % 2), z], scale: [0.9, 1.5, 0.35], sub: 2, lump: { amp: 0.25, freq: 3, seed: i }, kind: 'leaf', color: 'pineLight', snow: 0 }); // prettier-ignore
    }
  }
}

/** One of the pair with the slanted tops. way: to which side it rises. */
export function slant(k, { h: H = 3, way = 1, color = 'glass' } = {}) {
  const { d } = k,
    w = 0.4,
    t = 0.35,
    foot = rect(w, t, d ? 0.05 : 0),
    top = (x) => H + way * x * 0.95,
    G = glass(color, { lot: way > 0 ? 10 : 11 });
  block(k, foot, 0.28, top, G, { kind: 'metal', color: 'silver', snow: 1 });
  // the hall they stand on
  block(k, rect(0.5, 0.45), -0.03, 0.28, glass('slate', { gs: 0.5, aux: 0, lot: 3 }), {});
  if (!d) return;
  for (const [x, z] of foot)
    k.box(0.012, top(x) - 0.28, 0.012, { at: [x, 0.28 + (top(x) - 0.28) / 2, z], rot: [0, PI / 4, 0], ...steel('canvas') });
  // a line of light along the slant
  for (const z of [t / 2 + 0.004, -t / 2 - 0.004])
    k.tube([[-w / 2 + 0.05, top(-w / 2 + 0.05) + 0.004, z], [w / 2 - 0.05, top(w / 2 - 0.05) + 0.004, z]], 0.008, { straight: true, seg: 6, kind: 'neon', color: way > 0 ? 'amber' : 'moon' }); // prettier-ignore
  parapet(k, rect(0.5, 0.45), 0.28, 0.02, 0.012, stone('concrete'));
  if (d < 2) return;
  // bands of steel every ten storeys
  for (let y = 0.95; y < H - 0.3; y += 0.6)
    for (const s of [-1, 1]) {
      k.box(w - 0.09, 0.012, 0.01, { at: [0, y, s * (t / 2 + 0.003)], ...steel('canvas') });
      k.box(0.01, 0.012, t - 0.09, { at: [s * (w / 2 + 0.003), y, 0], ...steel('canvas') });
    }
}

/** A tower that gets narrower twice on its way up. */
export function steps(k, { h: H = 2.35 } = {}) {
  const { d } = k,
    tiers = [
      [0.5, 0.4, 0, H * 0.52],
      [0.4, 0.3, H * 0.52, H * 0.79],
      [0.25, 0.2, H * 0.79, H],
    ];
  tiers.forEach(([w, t, y0, y1], i) => {
    block(k, rect(w, t), y0 ? y0 : -0.03, y1, glass('sandstone', { color: mixColor('sandstone', 'glass', 0.35), lot: 4, aux: 0.4 }));
    if (!d) return;
    // piers of stone between the windows
    const pier = (x, z, a, b) =>
      k.box(a, y1 - y0 + 0.012, b, { at: [x, y0 + (y1 - y0 + 0.012) / 2, z], bevel: 0.003, ...stone('sandstone') });
    for (let j = 0; j <= Math.round(w / 0.1); j++)
      for (const s of [-1, 1]) pier(-w / 2 + j * 0.1 * (w / 0.1 / Math.round(w / 0.1)), s * (t / 2 + 0.004), 0.018, 0.018);
    if (d === 2) for (let j = 1; j < Math.round(t / 0.1); j++) for (const s of [-1, 1]) pier(s * (w / 2 + 0.004), -t / 2 + j * 0.1, 0.018, 0.018); // prettier-ignore
    if (i < 2 || d === 2) parapet(k, rect(w, t), y1, 0.024, 0.014, stone('sandstone'));
  });
  k.cyl(0.007, 0.002, 0.34, { at: [0, H, 0], base: true, seg: d ? 8 : 18, open: true, kind: 'metal', color: 'silver', snow: 0 });
  if (d) k.ball(0.008, { at: [0, H + 0.345, 0], sub: 2, kind: 'neon', color: 'neonRed' });
}

/** The one with the pyramid on top, which is lit at night like a tent. */
export function pyramid(k, { h: H = 2.9 } = {}) {
  const { d } = k,
    y1 = H - 0.5,
    a = rect(0.45, 0.4, d ? 0.05 : 0),
    b = rect(0.37, 0.33);
  block(k, a, -0.03, y1, glass('turquoise', { color: mixColor('turquoise', 'glass', 0.55), lot: 5 }));
  block(k, b, y1, y1 + 0.1, glass('glass', { aux: 0, lot: 6 }), null);
  spire(k, rect(0.4, 0.36), y1 + 0.1, H, { kind: 'tent', color: 'canvas', snow: 0.35, aux: 0.25 });
  if (!d) return;
  parapet(k, a, y1, 0.024, 0.012, stone('concrete'));
  for (const [x, z] of rect(0.4, 0.36)) k.tube([[x, y1 + 0.1, z], [0, H, 0]], 0.0065, { straight: true, seg: 6, kind: 'metal', color: 'verdigris', snow: 0.5 }); // prettier-ignore
  if (d === 2)
    for (const f of [0.3, 0.6]) {
      const q = 1 - f,
        y = y1 + 0.1 + 0.4 * f;
      for (const s of [-1, 1]) {
        k.box(0.4 * q, 0.006, 0.006, { at: [0, y, s * 0.18 * q], kind: 'metal', color: 'verdigris', snow: 0.4 });
        k.box(0.006, 0.006, 0.36 * q, { at: [s * 0.2 * q, y, 0], kind: 'metal', color: 'verdigris', snow: 0.4 });
      }
    }
  k.ball(0.012, { at: [0, H + 0.008, 0], sub: 2, kind: 'metal', color: 'goldLeaf', snow: 0 });
}

/** The tower that turns as it climbs, and wears the northern lights on its edges after dark. */
export function twist(k, { h: H = 2.6 } = {}) {
  const { d } = k,
    n = 9,
    dy = H / n;
  for (let i = 0; i < n; i++) {
    const s = 0.46 - 0.022 * i,
      y = i * dy;
    k.at([0, y, 0], [0, 0.085 * i, 0], () => {
      block(k, rect(s, s * 0.86), i ? 0 : -0.03, dy, glass('glass', { color: mixColor('glass', 'slate', 0.2 + 0.05 * i), lot: 20 + i, aux: 0.32 })); // prettier-ignore
      if (d)
        for (const q of [-1, 1])
          k.box(0.008, dy * 0.92, 0.008, { at: [(q * s) / 2, dy / 2, s * 0.43], kind: 'neon', color: ['neonGreen', 'turquoise', 'neonBlue'][i % 3], snow: 0 }); // prettier-ignore
      if (d === 2)
        for (let j = 0; j < 3; j++) {
          // boxes that stick out, as if somebody had pulled a few drawers
          const x = (((i * 5 + j * 3) % 7) / 7 - 0.43) * s * 0.9,
            z = (j % 2 ? 1 : -1) * s * 0.43;
          k.box(0.05, 0.075, 0.03, {
            at: [x, 0.0375 + 0.075 * ((i + j) % 3), z],
            bevel: 0.002,
            kind: 'window',
            color: 'window',
            snow: 0.4,
          });
        }
    });
  }
}

/** A slab of the seventies. bands: windows in long rows; else tall ribs of concrete. */
export function slab(k, { h: H = 1.9, w = 0.6, t = 0.25, bands = false, color = 'concrete', seed = 1 } = {}) {
  const { d } = k,
    foot = rect(w, t);
  block(k, foot, -0.03, H, glass(bands ? 'bronze' : 'slate', { lot: 12 + seed, aux: 0.42 }));
  if (bands)
    for (let y = d ? 0.15 : 0.3, s = d ? 0.15 : 0.3; y < H + 0.01; y += s) k.box(w + 0.02, d ? 0.056 : 0.1, t + 0.02, { at: [0, y, 0], bevel: d === 2 ? 0.004 : 0, ...stone(color, { snow: y > H - 0.1 ? 1 : 0.5 }) }); // prettier-ignore
  else {
    const m = d ? Math.round(w / 0.1) : 3;
    for (let i = 0; i <= m; i++)
      for (const s of d ? [-1, 1] : [1])
        k.box(0.026, H + 0.03, 0.03, {
          at: [-w / 2 + (w * i) / m, H / 2, s * (t / 2 + 0.006)],
          bevel: d === 2 ? 0.004 : 0,
          ...stone(color),
        });
    if (d) k.box(w + 0.03, 0.07, t + 0.035, { at: [0, H, 0], bevel: 0.004, ...stone(color) });
  }
  plant(k, w, t, H + 0.03, seed);
}

/** Dark red granite with its corners cut. */
export function granite(k, { h: H = 2 } = {}) {
  const { d } = k,
    foot = rect(0.45, 0.4, 0.1);
  block(k, foot, -0.03, H, glass('oxblood', { color: mixColor('oxblood', 'brick', 0.5), lot: 8 }));
  block(k, rect(0.3, 0.25), H, H + 0.14, glass('oxblood', { aux: 0.8, lot: 9 }));
  if (!d) return;
  parapet(k, foot, H, 0.026, 0.014, stone('brick'));
  for (let i = 0; i < foot.length; i++) k.box(0.02, H + 0.02, 0.02, { at: [foot[i][0], H / 2, foot[i][1]], rot: [0, PI / 8, 0], bevel: 0.003, ...stone('brick') }); // prettier-ignore
  plant(k, 0.28, 0.24, H + 0.14, 5);
}
