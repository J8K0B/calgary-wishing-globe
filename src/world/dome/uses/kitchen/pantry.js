// Furniture, food and lights that more than one set needs. Everything is measured in the scale of the street (a grown person is 0.42 tall) and stands on y = 0 of the
// frame it is drawn in: open one with spot() or seat() from craft.js. Only what hangs in the air, festoon() and bunting(), takes points of the building.
import { css } from '../../../../core/palette.js';
import { TAU, rng } from '../../../../core/random.js';
import { lookOf } from '../../../people/looks.js';
import { mix, slab } from './craft.js';
import { eat } from './moves.js';
import { soul } from './people.js';

const { sin, cos, max, min, hypot, floor, PI, ceil } = Math;
export const TABLE = 0.182, // the top of a table
  BENCH = 0.105; //            what one sits on

// ---- surfaces of many colours -----------------------------------------------------------------------
/** A surface at(u, v) -> [x, y, z] in cells, each of one colour, with crisp edges: checked cloth, stripes, a quilt, a dance floor. */
export function cells(k, nu, nv, at, color, o = {}) {
  const raw = { p: [], n: [], g: [], i: [] },
    tones = [];
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = at(i / nu, j / nv),
        b = at((i + 1) / nu, j / nv),
        c = at((i + 1) / nu, (j + 1) / nv),
        d = at(i / nu, (j + 1) / nv),
        x = c[0] - a[0],
        y = c[1] - a[1],
        z = c[2] - a[2],
        X = d[0] - b[0],
        Y = d[1] - b[1],
        Z = d[2] - b[2]; // the diagonals: right even where two corners meet
      let nx = y * Z - z * Y,
        ny = z * X - x * Z,
        nz = x * Y - y * X;
      const l = hypot(nx, ny, nz) || 1,
        e = raw.p.length / 3;
      nx /= l;
      ny /= l;
      nz /= l;
      raw.p.push(...a, ...b, ...c, ...d);
      for (let q = 0; q < 4; q++) raw.n.push(nx, ny, nz);
      raw.g.push(i / 4, j / 4, i / 4 + 0.25, j / 4, i / 4 + 0.25, j / 4 + 0.25, i / 4, j / 4 + 0.25);
      raw.i.push(e, e + 1, e + 2, e, e + 2, e + 3);
      tones.push(color(i, j));
    }
  let v = 0;
  k.emit(raw, { kind: 'cloth', snow: 0, ...o, tint: () => tones[v++ >> 2] });
}
/** Gingham: where two stripes cross it is darkest. */
export const gingham =
  (a = 'signal', b = 'felt') =>
  (i, j) => {
    const n = (i & 1) + (j & 1);
    return n === 2 ? a : n ? mix(a, b, 0.52) : b;
  };
/** A small round thing that shines, or is too small to be looked at: 20 triangles at the nose, else 8. */
const OCTA = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1],
  FACES = [0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5];
export function bead(k, r, o = {}) {
  if (k.d === 2 && !o.plain) return k.ball(r, { sub: 0, ...o });
  return k.emit({ p: OCTA.map((x) => x * r * 1.1), n: OCTA, g: new Array(12).fill(0), i: FACES }, o);
}

/** A flat disc of n corners, and a prism with a lid: for plates and pans seen from a few steps away. */
export function disc(k, r, n, o = {}) {
  const raw = { p: [], n: [], g: [], i: [] };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    raw.p.push(sin(a) * r, 0, cos(a) * r);
    raw.n.push(0, 1, 0);
    raw.g.push(0, 0);
    if (i > 1) raw.i.push(0, i - 1, i);
  }
  k.emit(raw, { snow: 0, ...o });
}
export function prism(k, r, h, n, { side, ...o } = {}) {
  const raw = { p: [], n: [], g: [], i: [] };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      x = sin(a),
      z = cos(a),
      b = i * 2,
      c = ((i + 1) % n) * 2;
    raw.p.push(x * r, 0, z * r, x * r, h, z * r);
    raw.n.push(x, 0, z, x, 0, z);
    raw.g.push(0, 0, 0, 0);
    raw.i.push(b, c, c + 1, b, c + 1, b + 1);
  }
  k.emit(raw, { snow: 0, ...o, color: side ?? o.color });
  k.at([0, h, 0], null, () => disc(k, r, n, o));
}

// ---- tables and what stands on them ----------------------------------------------------------------
/** A cloth over a table: checked, or plain with color. drop: how far it hangs down. print: what print() has made of the same cloth. From a few steps away that is all of
 *  it, five sheets instead of hundreds of checks. */
export function cloth(k, w, d, { y = TABLE, drop = 0.045, a = 'signal', b = 'felt', cell = 0.036, plain = false, print = null } = {}) {
  if (print && k.d === 1) return printed(k, w, d, y, drop, print);
  const c = cell * [6, 2, 1][k.d],
    nu = max(2, round2(w / c)),
    nv = max(2, round2(d / c)),
    tone = plain ? () => b : gingham(a, b),
    e = 0.004;
  cells(k, nu, nv, (u, v) => [(u - 0.5) * w, y, (0.5 - v) * d], tone);
  if (!drop || !k.d) return;
  const dn = max(1, Math.round(drop / c)),
    along = k.d === 2 ? nu : nu / 2,
    flare = drop * 0.1;
  for (const s of [1, -1]) {
    cells(k, along, dn, (u, v) => [s * (u - 0.5) * (w + (1 - v) * flare), y - drop * (1 - v), s * (d / 2 + (1 - v) * flare + e * 0)], (i, j) => tone(s > 0 ? i : along - 1 - i, j + 1)); // prettier-ignore
    cells(k, nv, dn, (u, v) => [s * (w / 2 + (1 - v) * flare), y - drop * (1 - v), -s * (u - 0.5) * (d + (1 - v) * flare)], (i, j) => tone(j + 1, s > 0 ? i : nv - 1 - i)); // prettier-ignore
  }
}
const round2 = (x) => 2 * Math.round(x / 2) || 2;
/** For write(): the checks of a cloth of this size, and one row more all round for what hangs down. w and d are those of the table, as in trestle(). */
export function print(ctx, id, w, d, { a = 'signal', b = 'felt', cell = 0.036 } = {}) {
  const nu = round2((w + 0.02) / cell),
    nv = round2((d + 0.024) / cell),
    px = 12,
    tone = gingham(a, b);
  return ctx.ink.region(id, (nu + 2) * px, (nv + 2) * px, (c) => {
    for (let j = 0; j < nv + 2; j++)
      for (let i = 0; i < nu + 2; i++) {
        c.fillStyle = css(mix(tone(i + 1, j + 1), 'ink', 0.08)); // ink is not dimmed with the house light, so it is a little darker from the start
        c.fillRect(i * px, j * px, px, px);
      }
  });
}
function printed(k, w, d, y, drop, ink) {
  const px = 12,
    raw = { p: [], n: [], g: new Array(40).fill(0), t: [], i: [] },
    X = [-w / 2 - drop * 0.1, -w / 2, w / 2, w / 2 + drop * 0.1],
    Z = [d / 2 + drop * 0.1, d / 2, -d / 2, -d / 2 - drop * 0.1],
    U = [0, px / ink.w, 1 - px / ink.w, 1],
    V = [1, 1 - px / ink.h, px / ink.h, 0];
  // prettier-ignore
  for (const [i, j, n] of [[1, 1, [0, 1, 0]], [1, 0, [0, 0.2, 1]], [1, 2, [0, 0.2, -1]], [0, 1, [-1, 0.2, 0]], [2, 1, [1, 0.2, 0]]]) {
    const e = raw.p.length / 3;
    for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
      raw.p.push(X[a], a % 3 && b % 3 ? y : y - drop, Z[b]);
      raw.n.push(...n);
      raw.t.push(U[a], V[b]);
    }
    raw.i.push(e, e + 1, e + 2, e, e + 2, e + 3);
  }
  k.emit(raw, { kind: 'cloth', snow: 0, ink });
}
/** A long table on trestles along x. cloth: options for cloth(), or null for bare boards. */
export function trestle(k, len, { w = 0.17, y = TABLE, color = 'board', over = null } = {}) {
  if (!k.d)
    return void k.box(len, y * 0.5, w, {
      at: [0, y * 0.75, 0],
      kind: 'cloth',
      color: over ? mix(over.a ?? 'signal', 'felt', 0.45) : color,
      snow: 0,
    });
  if (over) cloth(k, len + 0.02, w + 0.024, { y: y + 0.001, ...over });
  else
    for (let i = 0, n = k.d === 2 ? 3 : 1; i < n; i++)
      slab(k, len, 0.012, w / n - 0.002, {
        at: [0, y - 0.006, ((i + 0.5) / n - 0.5) * w],
        kind: 'wood',
        color: mix(color, 'walnut', 0.12 * ((i * 7) % 3)),
        bevel: 0,
        snow: 0,
      });
  const feet = k.d === 2 ? max(2, ceil(len / 0.5)) : 2;
  for (let i = 0; i < feet; i++) {
    const x = (feet < 2 ? 0 : i / (feet - 1) - 0.5) * (len - 0.1);
    for (const s of k.d === 2 ? [1, -1] : [1])
      k.box(0.012, y * 1.06, 0.014, { at: [x, y / 2 - 0.006, k.d === 2 ? s * w * 0.02 : 0], rot: [s * (k.d === 2 ? 0.42 : 0), 0, 0], kind: 'wood', color: 'weathered', bevel: 0, snow: 0 }); // prettier-ignore
  }
}
export function bench(k, len, { y = BENCH, w = 0.05, color = 'board' } = {}) {
  if (!k.d) return;
  slab(k, len, 0.012, w, { at: [0, y - 0.006, 0], kind: 'wood', color, snow: 0 });
  const feet = k.d === 2 ? max(2, ceil(len / 0.55)) : 2;
  for (let i = 0; i < feet; i++) {
    const foot = { at: [(i / (feet - 1) - 0.5) * (len - 0.08), (y - 0.012) / 2, 0], kind: 'wood', color: 'weathered', bevel: 0, snow: 0 };
    if (k.d === 2) k.box(0.012, y - 0.01, w * 0.8, foot);
    else k.quad(w * 0.8, y - 0.01, { ...foot, rot: [0, i ? PI / 2 : -PI / 2, 0] }); // one looks at a bench from its end, or sees no feet at all
  }
}
export function stool(k, { y = BENCH, r = 0.028, color = 'cedarwood' } = {}) {
  if (!k.d) return;
  k.cyl(r, r, 0.01, { at: [0, y - 0.005, 0], seg: 12, kind: 'wood', color, bevel: k.d === 2 ? 0.002 : 0, snow: 0 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    k.tube([[sin(a) * r * 1.1, 0, cos(a) * r * 1.1], [sin(a) * r * 0.55, y - 0.008, cos(a) * r * 0.55]], 0.0035, { straight: true, steps: 1, seg: 5, caps: false, kind: 'wood', color, snow: 0 }); // prettier-ignore
  }
}
/** A bentwood chair; whoever sits on it looks along +z. */
export function chair(k, { y = BENCH, color = 'walnut', seat = 'oxblood' } = {}) {
  if (!k.d) return;
  const wood = { kind: 'wood', color, snow: 0, caps: false };
  if (k.d === 1) {
    k.at([0, y, 0], null, () => disc(k, 0.037, 6, { kind: 'leather', color: seat || color }));
    k.box(0.06, 0.1, 0.006, { at: [0, y + 0.045, -0.038], rot: [-0.14, 0, 0], ...wood, bevel: 0 });
    return;
  }
  k.cyl(0.036, 0.036, 0.009, { at: [0, y - 0.005, 0], seg: 11, kind: seat ? 'leather' : 'wood', color: seat || color, snow: 0 });
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) k.tube([[x * 0.031, 0, z * 0.03], [x * 0.026, y - 0.008, z * 0.025]], 0.0036, { straight: true, steps: 1, seg: 4, ...wood }); // prettier-ignore
  k.tube([[0.03, y - 0.01, -0.026], [0.031, y + 0.07, -0.04], [0, y + 0.105, -0.046], [-0.031, y + 0.07, -0.04], [-0.03, y - 0.01, -0.026]], 0.0044, { steps: 9, seg: 5, ...wood }); // prettier-ignore
  k.tube([[0.016, y, -0.03], [0, y + 0.082, -0.045], [-0.016, y, -0.03]], 0.0026, { steps: 5, seg: 4, ...wood }); // prettier-ignore
}
/** A bale of hay, two strings round it. */
export function bale(k, { w = 0.24, h = 0.115, d = 0.125, color = 'straw' } = {}) {
  k.box(w, h, d, { at: [0, h / 2, 0], kind: 'hay', color, bevel: k.d === 2 ? 0.009 : 0, wob: 0.004, snow: 0 });
  if (k.d === 2)
    for (const s of [-1, 1])
      k.box(0.004, h + 0.003, d + 0.003, { at: [s * w * 0.24, h / 2, 0], kind: 'straw', color: 'strawDark', bevel: 0, snow: 0 });
}
export function barrel(k, { r = 0.052, h = 0.15, color = 'cedarwood', hoop = 'iron' } = {}) {
  k.lathe(k.d < 2 ? [[0, 0], [r * 0.84, 0], [r, h * 0.5], [r * 0.84, h], [0, h * 0.97]] : [[0, 0], [r * 0.84, 0], [r * 0.97, h * 0.28], [r, h * 0.5], [r * 0.97, h * 0.72], [r * 0.84, h], [r * 0.76, h], [r * 0.76, h * 0.95], [0, h * 0.95]], { seg: 14, kind: 'wood', color, snow: 0, crease: 0.7 }); // prettier-ignore
  if (k.d === 2) for (const [y, q] of [[0.1, 0.9], [0.3, 0.985], [0.7, 0.985], [0.9, 0.9]]) k.cyl(r * q + 0.0015, r * q + 0.0015, 0.007, { at: [0, h * y, 0], seg: 14, open: true, kind: 'metal', color: hoop, snow: 0 }); // prettier-ignore
}
export function crate(k, { w = 0.12, h = 0.07, d = 0.08, color = 'pineWood' } = {}) {
  const c = color === 'pineWood' ? mix('board', 'canvasDark', 0.3) : color;
  if (k.d < 2) return void k.box(w, h, d, { at: [0, h / 2, 0], kind: 'wood', color: c, bevel: 0, snow: 0 });
  k.box(w - 0.008, 0.004, d - 0.008, { at: [0, 0.004, 0], kind: 'wood', color: c, bevel: 0, snow: 0 });
  for (const y of [0.18, 0.5, 0.82]) {
    for (const s of [-1, 1]) {
      k.box(w, h * 0.27, 0.004, { at: [0, h * y, (s * d) / 2], kind: 'wood', color: c, bevel: 0, snow: 0 });
      k.box(0.004, h * 0.27, d, { at: [(s * w) / 2, h * y, 0], kind: 'wood', color: c, bevel: 0, snow: 0 });
    }
  }
}

// ---- food ----------------------------------------------------------------------------------------------
export const RIM = mix('straw', 'canvas', 0.35);
export const DONE = mix('strawDark', 'leather', 0.62);
/** r: radius. side: 0 golden on top, 1 still pale. Its middle is the origin when `mid`, for those that fly. top: false for one that lies in a pile. */
export function pancake(k, r = 0.055, { side = 0, mid = false, top = true, y = 0, x = 0, z = 0, seg = 11 } = {}) {
  const h = r * 0.2;
  if (k.d < 2 && !mid)
    return void k.at([x, y, z], null, () =>
      prism(k, r, h, k.d ? 7 : 5, { kind: 'paint', color: side ? mix('straw', 'canvas', 0.35) : DONE, side: RIM }),
    );
  const o = mid ? -h / 2 : 0,
    n = mid || k.d === 2 ? seg : k.d ? 9 : 6, // the few that fly are always round
    crown = top ? [[r, o + h * 0.5], [r * 0.8, o + h], [0, o + h]] : [[r, o + h * 0.5], [r * 0.94, o + h]], // prettier-ignore
    foot = [[r * 0.95, o]];
  k.lathe(mid ? [[0, o], [r * 0.8, o], ...crown] : [...foot, ...crown], { at: [x, y, z], seg: n / [0.28, 0.55, 1][k.d], kind: 'paint', rough: 0.72, snow: 0, crease: 1.2, tint: (px, py, pz) => { const q = hypot(px, pz) / r, up = py > o + h * 0.7; return q > 0.9 ? RIM : up === !side ? mix(DONE, 'strawDark', q * 0.55) : mix('straw', 'canvas', 0.3 + 0.2 * q); } }); // prettier-ignore
}
/** One that lies where one looks at it from above: rounder than the others, and without what nobody sees. tone: 0 .. 1, how long it has been there. */
export function cake(k, r, { pale = false, tone = 0.5, n = 12 } = {}) {
  const raw = { p: [], n: [], g: [], i: [] },
    h = r * 0.2,
    brown = pale ? mix('straw', 'canvas', 0.36 + 0.2 * tone) : mix(DONE, 'strawDark', 0.25 + 0.4 * tone);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      [x, z] = [sin(a), cos(a)],
      e = (i + 1) % n;
    raw.p.push(x * r, h * 0.5, z * r, x * r * 0.8, h, z * r * 0.8);
    raw.n.push(x * 0.85, 0.53, z * 0.85, 0, 1, 0);
    raw.g.push(0, 0, 0, 0);
    raw.i.push(i * 2, e * 2, i * 2 + 1, e * 2, e * 2 + 1, i * 2 + 1);
    if (i > 1) raw.i.push(1, i * 2 - 1, i * 2 + 1);
  }
  k.emit(raw, { kind: 'paint', rough: 0.72, snow: 0, tint: (x, y) => (y > h * 0.75 ? brown : RIM) });
}
/** A pile of n, with a pat of butter, and syrup that runs over. Returns its height. */
export function stack(k, n, r = 0.045, { butter = true, seed = 1, lean = 0.1 } = {}) {
  const R = rng(`stack:${seed}`),
    h = r * 0.2,
    y = n * h;
  if (k.d < 2) {
    prism(k, r, y, k.d ? 6 : 5, { kind: 'paint', color: DONE, side: mix('strawDark', 'straw', 0.5) });
    return y;
  }
  let x = 0,
    z = 0;
  for (let i = 0; i < n; i++) {
    k.at([x, i * h, z], [0, R() * TAU, 0], () => pancake(k, r * (0.94 + 0.1 * R()), { top: i === n - 1, seg: 8 }));
    x += (R() - 0.5) * r * lean * 2;
    z += (R() - 0.5) * r * lean * 2;
  }
  if (!butter) return y;
  const m = 12,
    run = Array.from({ length: m + 1 }, () => 0.5 + 0.42 * R());
  run[m] = run[0];
  k.sheet((u, v) => { const j = u * m, q = run[floor(j)] * (1 - (j % 1)) + run[min(m, floor(j) + 1)] * (j % 1), w = (1 - v) * q * r * 1.02; return [x + sin(-u * TAU) * w, y + 0.0012, z + cos(-u * TAU) * w]; }, m, 1, { kind: 'lacquer', color: mix('leather', 'amber', 0.2), rough: 0.12, snow: 0 }); // prettier-ignore
  k.box(r * 0.36, r * 0.16, r * 0.36, { at: [x, y + r * 0.08, z], rot: [0, R() * 3, 0.08], kind: 'paint', color: mix('amber', 'canvas', 0.62), rough: 0.35, bevel: 0, snow: 0 }); // prettier-ignore
  return y;
}
export function plate(k, r = 0.034, { color = 'paper' } = {}) {
  if (!k.d) return;
  if (k.d === 1) return void disc(k, r, 6, { at: [0, 0.002, 0], kind: 'paint', color });
  k.lathe([[r * 0.6, 0], [r, r * 0.14], [r * 0.68, r * 0.05], [0, r * 0.05]], { seg: 10, kind: 'paint', color, rough: 0.5, snow: 0, crease: 0.9 }); // prettier-ignore
}
export function mug(k, { color = 'riverBlue', r = 0.0095, h = 0.021, fill = 'leatherDark' } = {}) {
  if (k.d < 2) return;
  k.lathe([[r, 0], [r, h], [r * 0.86, h * 0.9]], { seg: 8, kind: 'paint', color, rough: 0.35, snow: 0 }); // prettier-ignore
  disc(k, r * 0.88, 8, { at: [0, h * 0.9, 0], kind: 'paint', color: fill, rough: 0.2 });
  k.tube([[r * 0.9, h * 0.8, 0], [r * 1.75, h * 0.62, 0], [r * 0.95, h * 0.22, 0]], 0.0019, { steps: 4, seg: 4, caps: false, kind: 'paint', color, snow: 0 }); // prettier-ignore
}
/** A bottle: of sauce, syrup, wine. */
export function bottle(k, { color = 'crimson', h = 0.05, r = 0.0095, cap = 'felt', rough = 0.2 } = {}) {
  if (!k.d) return;
  if (k.d === 1) return void prism(k, r, h * 0.85, 4, { kind: 'paint', color, rough, side: color });
  k.lathe([[r, 0], [r, h * 0.58], [r * 0.42, h * 0.78], [r * 0.38, h * 0.96]], { seg: 8, kind: 'paint', color, rough, snow: 0, crease: 0.5 }); // prettier-ignore
  k.cyl(r * 0.45, r * 0.4, h * 0.14, { at: [0, h * 0.99, 0], seg: 7, kind: 'paint', color: cap || color, rough: 0.4, snow: 0 });
}
/** Split logs, piled: n layers. */
export function logs(k, { w = 0.3, d = 0.13, n = 5, r = 0.017, seed = 3 } = {}) {
  const R = rng(`logs:${seed}`);
  if (!k.d) return void k.box(w, n * r * 1.75, d, { at: [0, n * r * 0.87, 0], kind: 'wood', color: 'bark', snow: 0 });
  for (let j = 0; j < n; j++) {
    const m = floor(w / (r * 2)) - (j & 1);
    for (let i = 0; i < m; i++)
      billet(k, r * (0.92 + 0.12 * R()), d * (0.92 + 0.1 * R()), k.d === 2 ? 7 : 5, R() * 6, {
        at: [(i - (m - 1) / 2) * r * 2, r + j * r * 1.74, (R() - 0.5) * 0.008],
      });
  }
}
/** A piece of firewood along z: bark all round, and pale where the saw went through. */
function billet(k, r, d, n, turn, o) {
  const bark = { p: [], n: [], g: [], i: [] },
    cut = { p: [], n: [], g: [], i: [] };
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU,
      x = sin(a),
      y = cos(a),
      b = i * 2,
      e = ((i + 1) % n) * 2;
    bark.p.push(x * r, y * r, -d / 2, x * r, y * r, d / 2);
    bark.n.push(x, y, 0, x, y, 0);
    bark.g.push(a * r, -d / 2, a * r, d / 2);
    bark.i.push(b, b + 1, e + 1, b, e + 1, e);
    cut.p.push(x * r, y * r, d / 2, x * r, y * r, -d / 2);
    cut.n.push(0, 0, 1, 0, 0, -1);
    cut.g.push(x * r, y * r, x * r, y * r);
    if (i > 1) cut.i.push(0, b, b - 2, 1, b - 1, b + 1);
  }
  k.emit(bark, { ...o, kind: 'wood', color: mix('bark', 'weathered', 0.3), snow: 0 });
  k.emit(cut, { ...o, kind: 'wood', color: mix('board', 'canvasDark', 0.35), snow: 0 });
}

// ---- light ------------------------------------------------------------------------------------------------
/** A candle. Its flame shines by itself; give bake() a lamp of the same place. */
export function candle(k, { h = 0.036, r = 0.0055, color = 'canvas', dish = 'brass' } = {}) {
  if (dish && k.d === 2) k.lathe([[0, 0], [r * 2.4, 0.001], [r * 2.6, 0.004], [r * 1.1, 0.003]], { seg: 11, kind: 'metal', color: dish, snow: 0 }); // prettier-ignore
  if (k.d) k.cyl(r, r * 0.92, h, { at: [0, h / 2, 0], seg: 8, kind: 'paint', color, glow: 0.05, snow: 0 });
  flame(k, [0, h, 0], r * 0.95);
}
export function flame(k, at, r = 0.006, color = 'amber', more = {}) {
  k.lathe([[0, 0], [r * 0.8, r * 0.7], [r, r * 1.5], [r * 0.5, r * 3], [0, r * 4.4]], { at, seg: k.d === 2 ? 8 : 10, kind: 'flame', color, snow: 0, crease: 3, ...more }); // prettier-ignore
}
/** A string of bulbs from a to b, points of the building. n bulbs. sag: how far it hangs through. */
export function festoon(k, a, b, { n = 9, sag = 0.12, r = 0.0085, color = 'lantern', colors = null, wire = 'ink', ends = false } = {}) {
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  if (k.d)
    k.tube(Array.from({ length: k.d === 2 ? 9 : 5 }, (_, i, l = k.d === 2 ? 8 : 4) => at(i / l)), 0.0016, { straight: true, seg: 3, caps: false, kind: 'paint', color: wire, snow: 0 }); // prettier-ignore
  const every = k.d ? 1 : 2;
  for (let i = 0; i < n; i += every) {
    const t = ends ? i / (n - 1) : (i + 0.5) / n,
      p = at(t);
    p[1] -= r * 1.3;
    bead(k, k.d ? r : r * 1.7, { at: p, scale: [1, 1.25, 1], kind: 'flame', color: colors ? colors[i % colors.length] : color, snow: 0 });
    if (k.d === 2)
      k.tube([[p[0], p[1] + r * 0.9, p[2]], [p[0], p[1] + r * 1.8, p[2]]], r * 0.5, { straight: true, steps: 1, seg: 4, caps: false, kind: 'paint', color: wire, snow: 0 }); // prettier-ignore
  }
}
/** Paper flags on a string, points of the building. */
export function bunting(k, a, b, { n = 12, sag = 0.1, size = 0.045, colors = ['signal', 'felt', 'amber'], turn = 0 } = {}) {
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  if (!k.d) n = Math.ceil(n / 2);
  if (k.d) k.tube(Array.from({ length: 7 }, (_, i) => at(i / 6)), 0.0011, { straight: true, seg: 3, caps: false, kind: 'paint', color: 'felt', snow: 0 }); // prettier-ignore
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.12) / n),
      q = at((i + 0.88) / n),
      s = size * (k.d ? 1 : 1.5),
      m = [(p[0] + q[0]) / 2 + sin(turn) * s * 0.2, (p[1] + q[1]) / 2 - s, (p[2] + q[2]) / 2 + cos(turn) * s * 0.2],
      nx = -(q[2] - p[2]),
      nz = q[0] - p[0],
      l = hypot(nx, nz) || 1,
      c = colors[i % colors.length];
    for (const f of [1, -1])
      k.emit({ p: [...p, ...q, ...m], n: [0, 1, 2].flatMap(() => [(f * nx) / l, 0.35, (f * nz) / l]), g: [0, 0, 0.2, 0, 0.1, 0.2], i: f > 0 ? [0, 2, 1] : [0, 1, 2] }, { kind: 'cloth', color: c, snow: 0 }); // prettier-ignore
  }
}

// ---- small things on the floor ---------------------------------------------------------------------------
/** n thin strips strewn about: straw, shavings, ribbon. where(R) -> [x, z] or null. */
export function strew(
  k,
  n,
  where,
  { y = 0.003, long = 0.03, wide = 0.0022, colors = ['straw', 'strawDark'], kind = 'straw', seed = 1 } = {},
) {
  if (k.d < 2) return;
  const R = rng(`strew:${seed}`);
  for (let i = 0; i < n; i++) {
    const p = where(R);
    if (!p) continue;
    const a = R() * TAU,
      l = long * (0.5 + R()) * 0.5,
      dx = sin(a),
      dz = cos(a),
      [x, z] = p,
      h = y + R() * 0.0015;
    k.emit({ p: [x - dx * l - dz * wide, h, z - dz * l + dx * wide, x + dx * l - dz * wide, h + 0.001, z + dz * l + dx * wide, x + dx * l + dz * wide, h + 0.001, z + dz * l - dx * wide, x - dx * l + dz * wide, h, z - dz * l - dx * wide], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], g: [0, 0, l * 2, 0, l * 2, 0.01, 0, 0.01], i: [0, 1, 2, 0, 2, 3] }, { kind, color: colors[floor(R() * colors.length)], snow: 0 }); // prettier-ignore
  }
}

// ---- a table with everybody round it --------------------------------------------------------------------------
/** A long table along x, benches, plates, and those who sit there. seats: on each side. full: how many of them are taken. dish(k, i, R): what stands before seat i, the
 *  middle of the plate is the origin. spread(k, R): what stands along the middle. Every seat has its own luck: whoever sits there stays the same from near and far. */
export function feast(
  k,
  len,
  {
    seats = 4,
    seed = 1,
    over = {},
    color,
    as = 'winter',
    full = 0.8,
    moves = [eat],
    kids = 0.2,
    look = {},
    dish = null,
    spread = null,
    fine = -1,
    better = 10, // one in so many is a step finer than the rest
  } = {},
) {
  trestle(k, len, { over, color });
  for (const s of [1, -1]) k.at([0, 0, s * 0.152], null, () => bench(k, len - 0.05));
  for (const s of [1, -1])
    for (let i = 0; i < seats; i++) {
      const x = ((i + 0.5) / seats - 0.5) * len * 0.96,
        n = i + (s > 0 ? 0 : seats),
        R = rng(`seat:${seed}:${n}`),
        there = R() < full,
        child = R() < kids,
        t = R() * 60,
        move = moves[floor(R() * moves.length)];
      if (there && (k.d || (n + seed) % 2)) soul(k, { at: [x, 0, s * 0.15], h: s > 0 ? PI : 0, seed: seed * 100 + n, as, scale: child ? 0.78 : 1, rank: n === fine ? 2 : (n * 3 + seed) % better < 1 ? 0.5 : 0, dines: true, move, t, o: { h: child ? BENCH / 0.78 : BENCH, seed: R() }, ...barehanded(seed * 100 + n, as), ...look }); // prettier-ignore
      if (dish && k.d) k.at([x, TABLE + 0.002, s * 0.05], [0, s > 0 ? 0 : PI, 0], () => dish(k, n, rng(`dish:${seed}:${n}`), there));
    }
  if (spread && k.d) k.at([0, TABLE + 0.002, 0], null, () => spread(k, rng(`spread:${seed}`)));
}
/** Nobody eats in mittens. */
export const barehanded = (seed, as) => ({ hands: lookOf(seed, as).skin });
