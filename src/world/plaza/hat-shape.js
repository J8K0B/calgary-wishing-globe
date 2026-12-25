// The great white hat: a felt hat the size of a paddling pool. It stands on its crown, as every hat does that brings luck, and leans a little toward whoever
// comes along, so that one can see what is in it.
//
// The frame of the hat: the origin in the middle of the top of its crown, which is what it stands on, +y into the open hat, +z the front.
import { Matrix4 } from 'three';
import { compose } from '../../core/kit.js';
import { css } from '../../core/palette.js';
import { SHOW, fitText } from '../../core/ink.js';
import { clamp, noise3, smoothstep, TAU } from '../../core/random.js';

const { sin, cos, abs, PI, max } = Math;
/** high: of the crown. rx, rz: half the opening. brim: how wide. heap: how high the ballots lie. */
export const HAT = { high: 0.392, rx: 0.232, rz: 0.262, brim: 0.21, thick: 0.013, heap: 0.225 };
/** What it stands on (marquee.piece.js builds it): a round red stage, and a coiled rope that holds it. */
export const STAGE = { r: 0.5, high: 0.055 };
export const LEAN = 0.17;
/** From the frame of the hat to that of the piece. */
export const STANDS = compose([0, STAGE.high + 0.041, -0.03], [LEAN, 0, 0], 1, new Matrix4());

/** The crown at angle a, t from the ground (0) to the brim (1): [radius factor, how much of it is pinched]. */
function crown(a, t) {
  const taper = 0.8 + 0.2 * t ** 0.75,
    round = t < 0.17 ? 1 - 0.3 * (1 - t / 0.17) ** 2.2 : 1,
    b = abs(((a + PI) % TAU) - PI),
    pinch = 0.2 * Math.exp(-(((b - 0.6) / 0.27) ** 2)) + 0.05 * Math.exp(-(((b - 2.4) / 0.5) ** 2));
  return taper * round * (1 - pinch * (1 - smoothstep(0.12, 0.9, t)));
}
export function crownAt(a, t, out = 0) {
  const q = crown(a, t),
    sag = 0.004 * sin(a * 3 + 1.2) * (1 - t);
  return [sin(a) * (HAT.rx * q + out), t * HAT.high + sag, cos(a) * (HAT.rz * q + out)];
}
/** The brim, s from the crown (0) to its edge (1). Worn, its sides curl up; upside down they hang. */
export function brimAt(a, s, up = 0) {
  const side = abs(sin(a)) ** 1.7,
    face = abs(cos(a)) ** 1.6,
    turn = 0.028, // the bend between crown and brim
    w = HAT.brim * s,
    bend = Math.min(1, w / turn),
    out = w - 0.052 * side * s ** 2.4,
    y = HAT.high + turn * 0.6 * sin((bend * PI) / 2) - 0.105 * side * s ** 2.1 + 0.052 * face * s ** 1.5 * (cos(a) > 0 ? 1.15 : 0.8);
  const wave = 0.006 * s * sin(a * 5 + 0.7) + 0.004 * s * sin(a * 9 + 2);
  return [sin(a) * (HAT.rx + out), y + wave + up, cos(a) * (HAT.rz + out * 0.93)];
}

const ROWS = [
  [0, 0.14, 0.8, 1],
  [0, 0.06, 0.14, 0.3, 0.55, 0.8, 1],
  [0, 0.02, 0.05, 0.09, 0.13, 0.18, 0.26, 0.36, 0.48, 0.6, 0.72, 0.82, 0.9, 0.96, 1],
];
const BRIM = [
  [0.4, 1],
  [0.13, 0.4, 0.72, 1],
  [0.035, 0.07, 0.11, 0.15, 0.24, 0.36, 0.48, 0.6, 0.72, 0.82, 0.91, 1],
];

/** A sheet through rows of points, each a function of the angle. */
function rows(k, n, list, o) {
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        x = v * (list.length - 1),
        i = Math.min(list.length - 2, Math.floor(x + 1e-6)),
        f = x - i,
        p = list[i](a),
        q = list[i + 1](a);
      return f < 1e-5 ? p : [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
    },
    n,
    list.length - 1,
    { exact: true, ...o },
  );
}

/** Papers of every colour, for the heap. */
export const PAPERS = ['canvas', 'amber', 'signal', 'turquoise', 'ice', 'rawhide', 'wine', 'lantern', 'felt', 'sky'];

export function build(k, ctx) {
  const { d } = k,
    n = [18, 44, 112][d],
    T = HAT.thick,
    felt = { kind: 'cloth', color: 'felt', rough: 0.96, snow: 0.85, phase: 0.35 },
    leather = { kind: 'leather', color: 'leather', snow: 0, phase: 0.2 };
  k.matrix(STANDS, () => {
    // outside: from the ground up the crown, and out under the brim
    rows(k, n, [...ROWS[d].map((t) => (a) => crownAt(a, t)), ...BRIM[d].map((s) => (a) => brimAt(a, s))], {
      ...felt,
      snow: 0,
      shade: (x, y) => 0.8 + 0.2 * smoothstep(0.02, 0.3, y),
    });
    // inside: over the brim and down to the papers
    const down = [
      [0.8, 0.55],
      [0.8, 0.68, 0.55],
      [0.8, 0.7, 0.62, 0.55],
    ][d];
    rows(k, n, [...[...BRIM[d]].reverse().map((s) => (a) => brimAt(a, s, T)), (a) => crownAt(a, 1, -T)], felt);
    rows(k, n, [(a) => crownAt(a, 1.0, -T), (a) => crownAt(a, 0.985, -T - 0.002), (a) => crownAt(a, 0.8, -T - 0.002)], {
      ...leather,
      color: 'rawhide',
      shade: () => 0.92,
    });
    rows(k, n, down.map((t) => (a) => crownAt(a, t, -T)), { kind: 'cloth', color: 'crimson', snow: 0, shade: (x, y) => 0.35 + 0.65 * smoothstep(0.16, 0.34, y) }); // prettier-ignore
    // the ballots. Those on top are real pieces of paper (hat-stubs.js), when one is near enough to see them
    const heap = (a, q) => {
      const p = crownAt(a, 0.56, -T - 0.001);
      return [p[0] * q, HAT.heap + 0.045 * (1 - q * q) + (d ? 0.014 * (noise3(p[0] * q * 40, 3, p[2] * q * 40) - 0.5) : 0), p[2] * q];
    };
    k.sheet((u, v) => heap(u * TAU, 1 - v), n, d === 2 ? 9 : d ? 4 : 2, {
      exact: true,
      kind: 'paper',
      color: 'canvas',
      snow: 0,
      flat: d > 0,
      tint: (x, y, z) => PAPERS[Math.floor(clamp(noise3(x * 34, 9, z * 34) * 1.7 - 0.35, 0, 0.999) * PAPERS.length)],
      shade: (x, y, z) => 0.95 - 0.5 * smoothstep(0.1, 0.23, Math.hypot(x, z)),
    });
    // a braid of leather holds the edge
    const turns = [16, 36, 96][d],
      edge = Array.from({ length: turns + 1 }, (_, i) => brimAt((i / turns) * TAU, 1, T / 2));
    k.tube(edge, d ? 0.0098 : 0.013, { closed: true, straight: true, seg: d === 2 ? 9 : d ? 6 : 12, ...leather, snow: 0.4 });

    // the band, and its buckle
    const band = (t, out) => (a) => crownAt(a, t, out);
    rows(
      k,
      n,
      d ? [band(0.755, 0.001), band(0.765, 0.0075), band(0.945, 0.0065), band(0.955, 0.001)] : [band(0.75, 0.006), band(0.96, 0.004)],
      { ...leather, color: 'leather' },
    );
    if (!d) return;
    const ring = (t, out, m) => Array.from({ length: m + 1 }, (_, i) => crownAt((i / m) * TAU, t, out));
    const m = d === 2 ? 96 : 32;
    for (const t of [0.772, 0.938])
      k.tube(ring(t, 0.0085, m), 0.0042, { closed: true, straight: true, seg: d === 2 ? 6 : 4, ...leather, color: 'leatherDark' });
    const a0 = 0.42,
      brass = { kind: 'metal', color: 'gold', snow: 0, rough: 0.28 },
      c = crownAt(a0, 0.855, 0.012);
    k.at(c, [-0.07, a0 * 1.06, 0], () => {
      const w = 0.036,
        h = 0.04;
      k.tube([[-w, -h, 0], [w, -h, 0], [w * 1.12, 0, 0.002], [w, h, 0], [-w, h, 0], [-w * 1.12, 0, 0.002]], 0.0062, { closed: true, steps: d === 2 ? 36 : 12, seg: d === 2 ? 9 : 5, ...brass }); // prettier-ignore
      k.box(0.066, 0.056, 0.004, { at: [0.006, 0, -0.004], ...leather, bevel: 0.001 });
      k.tube([[-w * 1.05, 0, 0.004], [w * 1.1, 0, 0.008]], 0.0042, { straight: true, seg: 7, ...brass }); // prettier-ignore
      // the loop that keeps the end down, and the end with its brass tip
      k.box(0.012, 0.074, 0.007, { at: [0.064, 0, -0.001], ...brass, bevel: 0.002 });
      k.box(0.022, 0.05, 0.005, { at: [0.108, 0, -0.006], rot: [0, 0.16, 0], ...brass, bevel: 0.002 });
      if (d === 2)
        for (let i = 0; i < 3; i++)
          k.cyl(0.0032, 0.0032, 0.001, {
            at: [0.022 + i * 0.013, 0, 0.0005],
            rot: [PI / 2, 0, 0],
            seg: 8,
            ...leather,
            color: 'leatherDark',
          });
    });
    // stamped in gold on the sweatband, where one reads it over the front of the brim
    const r = ctx.ink.region('hat:lining', 320, 40, (c2, { w, h }) => {
      c2.fillStyle = css('leatherDark');
      c2.textAlign = 'center';
      c2.textBaseline = 'middle';
      fitText(c2, 'WELCOME TO CALGARY', w * 0.96, h * 0.86, SHOW);
      c2.fillText('WELCOME TO CALGARY', w / 2, h * 0.55);
    });
    if (d === 2)
      k.sheet((u, v) => crownAt(PI + 0.62 - 1.24 * u, 0.835 + 0.115 * v, -T - 0.0028), 16, 1, {
        exact: true,
        ...leather,
        color: 'rawhide',
        ink: r,
      });
    // stitches along the sweatband
    if (d === 2)
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * TAU;
        k.box(0.0085, 0.0018, 0.0016, {
          at: crownAt(a, 0.975, -T - 0.0026),
          rot: [0, a, 0],
          bevel: 0,
          kind: 'cloth',
          color: 'felt',
          snow: 0,
        });
      }
  });
}

/** The stage, the rope, a stair for those who are short, a bale for those who are tired. In the frame of the hat's anchor. */
export function buildStage(k) {
  const { d } = k,
    { r, high } = STAGE,
    red = { kind: 'lacquer', color: 'signal', snow: 0 }; // somebody sweeps it every morning
  if (!d) {
    k.cyl(r, r, high, { base: true, seg: 72, ...red });
    k.box(0.32, 0.2, 0.24, { at: [-0.6, 0, -0.03], rot: [0, 0.5, 0], base: true, kind: 'hay', color: 'straw' });
    k.box(0.24, 0.13, 0.22, { at: [0.61, 0, 0.02], base: true, kind: 'wood', color: 'cedarwood' });
    return;
  }
  k.cyl(r, r - 0.008, high, { base: true, seg: d === 2 ? 72 : 80, bevel: 0.006, ...red });
  k.cyl(r + 0.006, r + 0.006, 0.014, { at: [0, high * 0.46, 0], seg: 72, open: true, kind: 'metal', color: 'gold', snow: 0 });
  if (d === 2)
    for (let i = 0; i < 40; i++) {
      const a = ((i + 0.5) / 40) * TAU;
      k.ball(0.0085, {
        at: [sin(a) * (r + 0.006), high * 0.46, cos(a) * (r + 0.006)],
        sub: 1,
        kind: 'neon',
        color: 'amber',
        snow: 0,
        phase: 0.3,
      });
    }
  // three turns of rope, and its end
  const line = [],
    m = d === 2 ? 96 : 40;
  for (let i = 0; i <= m; i++) {
    const t = i / m,
      a = t * TAU * 2.9 + 1,
      q = 0.232 + 0.012 * sin(a * 1.3) - 0.03 * max(0, t - 0.65);
    line.push([sin(a) * q, high + 0.017 + 0.046 * t, cos(a) * q - 0.02]);
  }
  line.push([0.31, high + 0.05, 0.16], [0.37, high + 0.016, 0.21], [0.39, high + 0.012, 0.13]);
  if (d === 2) k.rope(line, 0.0155, { twist: 5.5, kind: 'straw', color: 'rawhide', snow: 0.2 });
  else k.tube(line, 0.0165, { steps: 90, seg: 6, kind: 'straw', color: 'rawhide', snow: 0.2 });

  // the stair, seen from the side: three steps up to the brim
  k.at([0.625, 0, 0.03], [0, -PI / 2 + 0.08, 0], () => {
    const wood = { kind: 'wood', color: 'cedarwood', snow: 0.8 },
      [rise, run] = [0.066, 0.082],
      side = [[-0.13, 0]]; // prettier-ignore
    for (let i = 0; i < 3; i++) {
      const [y, z] = [rise * (i + 1), -0.13 + run * i];
      side.push([z, y - 0.012], [z + run, y - 0.012]);
      k.box(0.27, 0.014, run + 0.014, { at: [0, y - 0.004, z + run / 2 - 0.005], ...wood, phase: 0.2 * i, bevel: d === 2 ? 0.003 : 0 });
      if (d === 2)
        k.box(0.226, rise - 0.02, 0.007, { at: [0, y - rise / 2 - 0.004, z + 0.006], ...wood, snow: 0, phase: 0.3 + 0.2 * i, bevel: 0 });
    }
    side.push([side.at(-1)[0], 0]);
    for (const s of [-1, 1]) k.extrude(side.map(([z, y]) => [-z, y]), 0.012, { at: [s * 0.118, 0, 0], rot: [0, PI / 2, 0], ...wood, snow: 0, phase: 0.7, bevel: 0 }); // prettier-ignore
  });
  // the bale
  k.at([-0.6, 0, -0.03], [0, 0.5, 0], () => {
    k.box(0.34, 0.2, 0.22, { base: true, kind: 'hay', color: 'straw', bevel: 0.014, wob: 0.006 });
    for (const x of [-0.08, 0.08])
      k.box(0.007, 0.204, 0.225, { at: [x, -0.001, 0], base: true, kind: 'straw', color: 'signal', snow: 0, bevel: 0 });
    if (d === 2)
      for (let i = 0; i < 40; i++) {
        // it has been sat on
        const [x, up] = [0.32 * (k.rng() - 0.5), k.rng() < 0.5],
          z = 0.105 * (k.rng() < 0.5 ? -1 : 1),
          y = up ? 0.198 : 0.03 + 0.15 * k.rng();
        k.tube([[x, y, z], [x + 0.05 * (k.rng() - 0.5), y + 0.022 * k.rng(), z * (1.12 + 0.14 * k.rng())]], 0.0015, { straight: true, seg: 3, kind: 'straw', color: 'straw', snow: 0 }); // prettier-ignore
      }
    if (d === 2)
      for (let i = 0; i < 46; i++) {
        const a = k.rng() * TAU,
          q = 0.17 + 0.12 * k.rng();
        k.tube([[sin(a) * q, 0.004, cos(a) * q * 0.8], [sin(a) * q + 0.05 * (k.rng() - 0.5), 0.012, cos(a) * q * 0.8 + 0.05 * (k.rng() - 0.5)]], 0.0014, { straight: true, seg: 3, kind: 'straw', color: 'straw', snow: 0 }); // prettier-ignore
      }
  });
}
