import { mixColor } from '../../../core/kit.js';
import { TAU, noise3, rng } from '../../../core/random.js';
import { bead } from './lights.js';
import { block, hoop } from './parts.js';

// What one can win or eat on the midway. The origin is the middle of the foot, and they look along +z.
//
//   bear(k, at, turn, s, { color, bow })              a plush bear that sits, s high
//   snowGlobe(k, at, r, { foot, scene })              a small one for the shelf: a painted foot and what stands inside. glassOf() says where its glass belongs
//   donut(k, at, rot, r, { icing, sugar })            lies flat, the hole along y
//   bigDonut(k, at, rot, R, { icing })                the one on the roof: stands upright and faces +z
//   bottle(k, at, s, color)                           an old milk bottle
//   paperBag(k, at, turn, s, { donuts })              open, with something good in it
const { sin, cos, PI, max } = Math;

export function bear(k, at, turn, s = 0.1, { color = 'cedarwood', bow = 'signal', belly = 'rawhide', kind = 'wool' } = {}) {
  const fur = { kind, color, snow: 0 },
    pale = { kind, color: belly, snow: 0 };
  k.at(
    at,
    [0, turn, 0],
    () => {
      if (!k.d) return void block(k, 0.62, 1, 0.5, { base: true, ...fur });
      const fine = k.d === 2,
        lump = (at, r, o) => (fine ? k.ball(r, { at, sub: 1, ...fur, ...o }) : bead(k, at, r * 1.15, { ...fur, ...o }));
      k.ball(0.27, { at: [0, 0.29, 0], scale: [1, 1.05, 0.86], sub: fine ? 2 : 1, ...fur });
      k.ball(0.235, { at: [0, 0.69, 0.02], scale: [1.06, 0.94, 0.94], sub: fine ? 2 : 1, ...fur });
      for (const x of [-1, 1]) {
        lump([x * 0.185, 0.88, 0], 0.082, { scale: [1, 1, 0.55] });
        lump([x * 0.27, 0.36, 0.1], 0.1, { scale: [0.78, 1.5, 0.85], rot: [-0.7, 0, x * 0.45] });
        lump([x * 0.17, 0.1, 0.27], 0.115, { scale: [0.85, 0.85, 1.45], rot: [0, x * 0.3, 0] });
      }
      if (!fine) return void bead(k, [0, 0.62, 0.2], 0.1, pale);
      k.ball(0.105, { at: [0, 0.625, 0.205], scale: [1.1, 0.8, 0.72], sub: 1, ...pale });
      k.ball(0.19, { at: [0, 0.27, 0.105], scale: [0.95, 1, 0.76], sub: 1, ...pale });
      const black = { kind: 'lacquer', color: 'ink', rough: 0.1 };
      bead(k, [0, 0.665, 0.29], 0.036, { ...black, scale: [1.3, 0.8, 0.7] });
      for (const x of [-1, 1]) {
        bead(k, [x * 0.088, 0.735, 0.226], 0.03, black);
        k.ball(0.052, { at: [x * 0.188, 0.878, 0.034], scale: [1, 1, 0.5], sub: 0, ...pale });
        k.ball(0.066, { at: [x * 0.222, 0.1, 0.425], scale: [1, 1, 0.35], rot: [0, x * 0.3, 0], sub: 0, ...pale });
        k.ball(0.07, {
          at: [x * 0.075, 0.49, 0.2],
          scale: [1.25, 0.8, 0.5],
          rot: [0, 0, x * 0.35],
          sub: 0,
          kind: 'cloth',
          color: bow,
          snow: 0,
        });
      }
      bead(k, [0, 0.49, 0.23], 0.04, { kind: 'cloth', color: bow });
    },
    s,
  );
}

/** The glass of a small globe whose foot stands at `at`: its middle. */
export const glassOf = (at, r) => [at[0], at[1] + r * 1.22, at[2]];
/** scene(k): what stands inside, in units of the radius, the ground at y = -0.42. */
export function snowGlobe(k, at, r, { foot = 'walnut', scene = null, snow = true } = {}) {
  k.at(
    at,
    null,
    () => {
      const wood = { kind: 'lacquer', color: foot, rough: 0.35, snow: 0 };
      if (!k.d) {
        block(k, 1.4, 0.45, 1.4, { base: true, ...wood });
        bead(k, [0, 1.22, 0], 1, { kind: 'lacquer', color: 'glass', rough: 0.1 });
        return;
      }
      k.lathe(k.d === 2 ? [[0.86, 0], [0.9, 0.07], [0.8, 0.17], [0.74, 0.3], [0.8, 0.4], [0.62, 0.5], [0.001, 0.5]] : [[0.9, 0], [0.74, 0.3], [0.72, 0.5], [0.001, 0.5]], { seg: k.d === 2 ? 24 : 11, ...wood, crease: 0.4 }); // prettier-ignore
      if (k.d === 2) hoop(k, 0.79, 0.05, { at: [0, 0.4, 0], rot: [PI / 2, 0, 0], around: [8, 12, 24], sides: [3, 3, 5], kind: 'metal', color: 'goldLeaf', snow: 0 }); // prettier-ignore
      if (snow)
        k.sheet(
          (u, v) => {
            const a = u * TAU,
              q = (1 - v) * 0.86;
            return [sin(a) * q, 0.78 + 0.14 * v + 0.07 * (noise3(sin(a) * q * 2 + r * 90, 1, cos(a) * q * 2) - 0.5), cos(a) * q];
          },
          ...[[6, 1], [8, 1], [18, 4]][k.d],
          { exact: true, kind: 'wool', color: 'snow', snow: 0 },
        ); // prettier-ignore
      if (snow && k.d === 2)
        k.lathe(
          [
            [0.62, 0.5],
            [0.79, 0.65],
            [0.87, 0.8],
          ],
          { seg: 18, kind: 'wool', color: 'snow', snow: 0 },
        );
      if (scene) k.at([0, 1.22, 0], null, () => scene(k));
    },
    r,
  );
}

/** A ring of dough. icing: a colour, and it is dipped in it; sugar: rolled in it. */
export function donut(k, at, rot, r = 0.016, { icing = null, sugar = false, dough = 'strawDark' } = {}) {
  const body = { kind: sugar ? 'wool' : 'leather', color: sugar ? mixColor('strawDark', 'canvas', 0.5) : dough, rough: 0.7, snow: 0 };
  k.at(at, rot, () => {
    hoop(k, r * 0.63, [r * 0.37, r * 0.33], { rot: [PI / 2, 0, 0], around: [6, 8, 18], sides: [3, 4, 9], ...body });
    if (icing && k.d === 2)
      hoop(k, r * 0.63, [r * 0.385, r * 0.27], { at: [0, r * 0.09, 0], rot: [PI / 2, 0, 0], around: [6, 8, 18], sides: [3, 4, 9], kind: 'lacquer', color: icing, rough: 0.2, snow: 0 }); // prettier-ignore
  });
}

export function bigDonut(k, at, rot, R = 0.12, { icing = 'wine' } = {}) {
  const r = R * 0.42,
    M = R - r * 0.9,
    d = k.d;
  k.at(at, rot, () => {
    hoop(k, M, r, {
      around: [9, 18, 40],
      sides: [3, 7, 14],
      kind: 'leather',
      color: mixColor('strawDark', 'cedarwood', 0.35),
      rough: 0.62,
      snow: 0.55,
    });
    // the icing lies on the front and runs down a little here and there
    const edge = (a) => 1.62 + 0.24 * sin(a * 5 + 0.7) + 0.2 * sin(a * 8 + 2),
      n = [9, 18, 42][d],
      m = [1, 3, 7][d];
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          e = d ? edge(a) : 1.5,
          b = (v * 2 - 1) * e,
          t = r * (1.045 + 0.05 * max(0, 1 - (b / e) ** 4)),
          q = M + sin(b) * t;
        return [sin(a) * q, cos(a) * q, cos(b) * t];
      },
      n,
      m,
      { exact: true, kind: 'lacquer', color: icing, rough: 0.16, snow: 0.35 },
    );
    if (!d) return;
    const g = rng('sprinkles'),
      colors = ['canvas', 'amber', 'turquoise', 'felt', 'riverBlue', 'goldLeaf'];
    const N = d === 2 ? 64 : 22;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.6 * g()) / N) * TAU * 5,
        b = g.range(-1.15, 1.15),
        t = r * 1.09,
        q = M + sin(b) * t,
        o = {
          at: [sin(a) * q, cos(a) * q, cos(b) * t],
          rot: [0, 0, g() * TAU],
          kind: 'lacquer',
          color: colors[i % 6],
          rough: 0.3,
          snow: 0,
        };
      if (d === 2) k.cyl(R * 0.021, R * 0.021, R * 0.115, { ...o, seg: 5 });
      else bead(k, o.at, R * 0.045, { ...o, at: o.at, scale: [0.6, 1.5, 0.6] });
    }
  });
}

export function bottle(k, at, s = 0.06, color = 'pineLight', o = {}) {
  if (!k.d) return void bead(k, [at[0], at[1] + s * 0.4, at[2]], s * 0.36, { kind: 'lacquer', color, rough: 0.1 });
  k.at(at, null, () => k.lathe([[0.001, 0], [0.2, 0.004], [0.23, 0.05], [0.23, 0.46], [0.19, 0.58], [0.105, 0.72], [0.1, 0.9], [0.13, 0.93], [0.13, 0.985], [0.08, 1], [0.001, 0.985]].slice(0, k.d === 2 ? 11 : 9).map(([r, y]) => [r, y]), { seg: k.d === 2 ? 12 : 9, kind: 'lacquer', color, rough: 0.09, snow: 0, crease: 0.7, ...o }), s); // prettier-ignore
}

export function paperBag(k, at, turn, s = 0.05, { donuts = 3, color = 'canvas', stripe = 'wine' } = {}) {
  k.at(at, [0, turn, 0], () => {
    const w = s * 0.72,
      t = s * 0.44,
      fine = k.d === 2;
    // four walls that open a little toward the top, the edge cut like a zigzag
    const wall = (z0, z1, ry, W0, W1, n) =>
      k.at([0, 0, 0], [0, ry, 0], () =>
        k.sheet(
          (u, v) => {
            const W = W0 + (W1 - W0) * v,
              i = Math.round(u * n);
            return [(u - 0.5) * W, s * v - (v > 0.99 && fine && i % 2 ? s * 0.05 : 0), z0 + (z1 - z0) * v];
          },
          fine ? n : 1,
          1,
          { exact: true, two: true, kind: 'paper', color, snow: 0, tint: fine ? (x) => (Math.abs(((x / s) * 5.5 + 9.25) % 1) < 0.5 ? stripe : null) : undefined },
        ),
      ); // prettier-ignore
    for (const q of [0, PI]) wall(t / 2, t * 0.62, q, w, w * 1.14, 10);
    for (const q of [PI / 2, -PI / 2]) wall(w / 2, w * 0.57, q, t, t * 1.24, 6);
    for (let i = 0; i < (fine ? donuts : Math.min(donuts, 1)); i++)
      donut(k, [(i - (donuts - 1) / 2) * s * 0.24, s * (0.93 + 0.05 * (i % 2)), (i % 2 ? 1 : -1) * s * 0.05], [1.2 + i * 0.5, i * 1.1, 0.3], s * 0.24, { sugar: true }); // prettier-ignore
  });
}
