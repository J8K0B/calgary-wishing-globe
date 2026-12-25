import { mixColor } from '../../core/kit.js';
import { TAU, clamp } from '../../core/random.js';
import { css } from '../../core/palette.js';
import { bar, block, heap, hoop, planks } from './lib/parts.js';
import { bigTop, pennant } from './lib/canvas.js';
import { bead, bulb } from './lib/lights.js';
import { rider } from './lib/bystanders.js';

// The carousel of the midway: seven horses and a magpie. foot() stays, turning() goes round, mount(i) goes up and down as it does.
// Every part is modelled about the middle of the carousel, its foot at y = 0. A mount is modelled about its pole, and looks along +z.
export const CAROUSEL = { r: 0.46, eave: 0.52, deck: 0.066, roof: 0.6, high: 0.25, n: 8, ring: 0.335 };
const { sin, cos, PI, max } = Math,
  GOLD = 'goldLeaf',
  paint = { kind: 'lacquer', rough: 0.32, snow: 0 },
  { r: R, eave: E, deck: D, roof: T } = CAROUSEL;

/** A radius that runs softly through [place 0..1, radius] pairs. */
const soft = (list) => (t) => {
  let i = 0;
  while (i < list.length - 2 && t > list[i + 1][0]) i++;
  const [a, ra] = list[i],
    [b, rb] = list[i + 1],
    q = clamp((t - a) / (b - a));
  return ra + (rb - ra) * q * q * (3 - 2 * q);
};
/** A limb with a given number of sides and steps for each detail. */
const limb = (k, pts, r, sides, steps, o) =>
  k.tube(pts, typeof r === 'number' ? r : soft(r), { seg: sides[k.d] / [0.28, 0.55, 1][k.d], steps: steps[k.d] / [0.28, 0.55, 1][k.d], caps: k.d === 2, ...paint, ...o }); // prettier-ignore

/** Who carries whom. coat, mane, blanket; rider: the seed of a child. */
export const MOUNTS = [
  { coat: 'felt', mane: 'goldLeaf', cloth: 'crimson', rider: { seed: 21, topColor: 'amber' } },
  { coat: 'cedarwood', mane: 'inkSoft', cloth: 'turquoise' },
  { bird: true, cloth: 'signal', rider: { seed: 47, topColor: 'turquoise' } },
  { coat: 'rawhide', mane: 'canvas', cloth: 'riverBlue' },
  { coat: 'inkSoft', mane: 'silver', cloth: 'wine', rider: { seed: 35, topColor: 'wine', move: 'ridewave' } },
  { coat: mixColor('felt', 'sky', 0.45), mane: 'denim', cloth: 'amber' },
  { coat: 'leather', mane: 'straw', cloth: 'pineLight' },
  { coat: mixColor('silver', 'canvas', 0.4), mane: 'crimson', cloth: 'denim', rider: { seed: 58, topColor: 'crimson' } },
];
/** How far each of them is ahead in its up and down, in turns. */
export const PHASE = [0, 0.5, 0.21, 0.72, 0.35, 0.86, 0.13, 0.62];

/** The drum it stands on, two steps, a drift of snow. */
export function foot(k, ground) {
  const n = 20;
  if (!k.d) {
    k.cyl(R + 0.03, R + 0.03, 0.09, { at: [0, D - 0.055, 0], seg: 50, open: true, ...paint, color: 'crimson' });
    return;
  }
  for (let i = 0; i < n; i++)
    k.sheet(
      (u, v) => {
        const a = ((i + u) / n) * TAU;
        return [sin(a) * (R + 0.03), -0.09 + v * (D + 0.078), cos(a) * (R + 0.03)];
      },
      k.d === 2 ? 3 : 1,
      1,
      { exact: true, ...paint, color: i % 2 ? 'canvas' : 'crimson' },
    );
  hoop(k, R + 0.027, [0.009, 0.007], { at: [0, D - 0.01, 0], rot: [PI / 2, 0, 0], around: [20, 24, 80], sides: [3, 4, 6], kind: 'metal', color: GOLD, snow: 0.3 }); // prettier-ignore
  for (const [y, z, w] of [[0.02, 0.545, 0.26], [0.045, 0.51, 0.24]]) planks(k, { at: [0, y, z], rot: [-PI / 2, 0, 0], w, h: 0.05, n: 1, t: 0.02 + y, along: 'x', seed: y * 90 }); // prettier-ignore
  for (const a of [0.9, 2.2, 3.4, 4.6, 5.5])
    heap(k, sin(a) * (R + 0.05), cos(a) * (R + 0.05), 0.2, 0.09, 0.04, ground, { turn: a, hollow: 0 });
}

/** What is painted round the drum over its mirrors: eight small pictures between ropes of gold. 512 x 64. */
export function pictures(c, { w, h }) {
  const s = w / 8;
  for (let i = 0; i < 8; i++) {
    c.save();
    c.translate((i + 0.5) * s, h / 2);
    c.fillStyle = css(i % 2 ? 'turquoise' : 'riverBlue');
    c.beginPath();
    c.ellipse(0, 0, s * 0.36, h * 0.4, 0, 0, TAU);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = css('felt');
    c.beginPath();
    if (i % 4 === 0)
      for (const [x, y] of [
        [-30, 26],
        [-14, -8],
        [-6, 4],
        [4, -16],
        [16, 6],
        [22, 0],
        [36, 26],
      ])
        c.lineTo(x, y); // mountains
    else if (i % 4 === 1)
      for (let j = 0; j < 10; j++) c.lineTo(sin((j / 10) * TAU) * (j % 2 ? 7 : 17), -cos((j / 10) * TAU) * (j % 2 ? 7 : 17)); // a star
    else if (i % 4 === 2) {
      c.ellipse(0, 9, 21, 5, 0, 0, TAU); //                                                                                                            a hat
      c.moveTo(-11, 9);
      c.bezierCurveTo(-13, -14, -5, -12, 0, -9);
      c.bezierCurveTo(5, -12, 13, -14, 11, 9);
    } else {
      c.arc(0, -4, 12, PI, 0); //                                                                                                                       a horseshoe
      c.lineTo(9, 15);
      c.lineTo(5, 15);
      c.arc(0, -4, 7, 0, PI, true);
      c.lineTo(-5, 15);
      c.lineTo(-9, 15);
    }
    c.fill();
    c.restore();
    c.strokeStyle = css('goldLeaf');
    c.lineWidth = 4;
    c.beginPath();
    c.ellipse(0, 0, s * 0.36, h * 0.4, 0, 0, TAU);
    c.stroke();
    c.restore();
    c.fillStyle = css('crimson');
    for (const y of [0.2, 0.5, 0.8]) {
      c.beginPath();
      c.arc((i + 1) * s, h * y, y === 0.5 ? 6 : 3.5, 0, TAU);
      c.fill();
    }
  }
}

/** The top, the ceiling, the middle and the deck: all that goes round. ink: the region painted by pictures(). */
export function turning(k, ink = null) {
  const { d } = k;
  // the deck, its boards laid like slices
  if (d === 2) {
    const n = 32;
    for (let i = 0; i < n; i++)
      k.sheet(
        (u, v) => {
          const a = ((i + (1 - v) * 0.985) / n) * TAU,
            q = 0.1 + u * (R - 0.1);
          return [sin(a) * q, D, cos(a) * q];
        },
        2,
        1,
        { exact: true, kind: 'wood', color: mixColor('board', 'cedarwood', (i * 0.37) % 1), grain: 'u', snow: 0.05 },
      );
    k.cyl(R, R, 0.016, { at: [0, D - 0.01, 0], seg: 64, kind: 'wood', color: 'board', snow: 0 });
  } else k.cyl(R, R, 0.016, { at: [0, D - 0.008, 0], seg: 40, kind: 'wood', color: 'board', snow: 0.05 });

  // the drum in the middle: eight sides, mirrors in gold frames, and it opens like a flower under the roof
  const eight = 8 / [0.28, 0.55, 1][d];
  k.cyl(0.108, 0.108, T - D - 0.07, {
    at: [0, (T + D) / 2 - 0.035, 0],
    seg: eight,
    open: true,
    crease: 0.2,
    ...paint,
    color: 'canvas',
    glow: 0.05,
  });
  k.lathe([[0.108, T - 0.072], [0.13, T - 0.05], [0.235, T - 0.005]], { seg: eight, crease: 0.4, ...paint, color: 'crimson', glow: 0.05 }); // prettier-ignore
  if (d)
    k.cyl(0.1095, 0.1095, 0.105, {
      at: [0, T - 0.142, 0],
      seg: eight,
      open: true,
      crease: 0.2,
      ...paint,
      color: 'canvas',
      ink,
      glow: 0.05,
    });
  if (d)
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU,
        q = 0.108 * cos(PI / 8);
      k.at([sin(a) * q, 0, cos(a) * q], [0, a, 0], () => {
        block(k, 0.06, 0.2, 0.006, { at: [0, D + 0.2, 0.001], kind: 'metal', color: 'silver', rough: 0.07, snow: 0, bevel: 0 });
        if (d === 2) {
          for (const s of [-1, 1])
            block(k, 0.008, 0.22, 0.012, { at: [s * 0.034, D + 0.2, 0.002], kind: 'metal', color: GOLD, snow: 0, bevel: 0.002 });
          for (const s of [-1, 1])
            block(k, 0.076, 0.012, 0.012, { at: [0, D + 0.2 + s * 0.108, 0.002], kind: 'metal', color: GOLD, snow: 0, bevel: 0.002 });
          block(k, 0.062, 0.05, 0.007, { at: [0, D + 0.058, 0.002], ...paint, color: i % 2 ? 'turquoise' : 'crimson', bevel: 0.003 });
          k.ball(0.011, { at: [0, D + 0.328, 0.006], sub: 1, kind: 'metal', color: GOLD, snow: 0 });
        }
        bead(k, [0, T - 0.075, 0.03], 0.0085);
      });
    }

  // rafters with bulbs, seen from below
  if (d)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      bar(k, [sin(a) * 0.18, T - 0.012, cos(a) * 0.18], [sin(a) * E, T - 0.006, cos(a) * E], 0.006, {
        sides: [3, 3, 5],
        ...paint,
        color: 'canvas',
      });
      if (d === 2) for (const q of [0.29, 0.41]) bulb(k, [sin(a) * q, T - 0.03, cos(a) * q], 0.0065);
    }

  // the canvas, and round its edge a crown of painted shields with bulbs between them
  const n = d ? 16 : 10;
  bigTop(k, { at: [0, T + (d ? 0.03 : 0), 0], r: E + 0.012, high: CAROUSEL.high, n, colors: ['canvas', 'crimson'], sag: 0.52, valance: 0, aux: 0.12, flat: 0.015, plain: d < 2 }); // prettier-ignore
  if (!d) {
    k.cyl(E, E, 0.07, { at: [0, T - 0.02, 0], seg: 36, open: true, ...paint, color: GOLD });
    return;
  }
  const w = (E * TAU) / n;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU,
      q = E * cos(PI / n);
    k.at([sin(a) * q, T, cos(a) * q], [0.09, a, 0], () => {
      const color = i % 2 ? 'turquoise' : 'canvas';
      if (d === 1) {
        block(k, w * 0.98, 0.074, 0.01, { ...paint, color, snow: 0.3, bevel: 0 });
        return;
      }
      const line = Array.from({ length: 13 }, (_, j) => {
        const u = (j / 12) * 2 - 1;
        return [u * w * 0.49, -0.03 - 0.021 * Math.sqrt(max(0, 1 - u * u))];
      });
      const top = Array.from({ length: 9 }, (_, j) => {
        const u = 1 - (j / 8) * 2;
        return [u * w * 0.49, 0.036 + 0.014 * cos(u * PI * 0.5)];
      });
      k.extrude([...line, ...top], 0.012, { ...paint, color, snow: 0.4, bevel: 0.0025 });
      hoop(k, 0.026, 0.0038, {
        at: [0, 0.001, 0.008],
        scale: [1.35, 0.9, 1],
        around: [8, 12, 20],
        sides: [3, 3, 4],
        kind: 'metal',
        color: GOLD,
        snow: 0,
      });
      k.ball(0.024, { at: [0, 0.001, 0.0055], scale: [1.35, 0.9, 0.14], sub: 1, ...(i % 2 ? { ...paint, color: 'canvas' } : { kind: 'metal', color: 'silver', rough: 0.08, snow: 0 }) }); // prettier-ignore
    });
    const b = (i / n) * TAU;
    bulb(k, [sin(b) * (E + 0.012), T + 0.004, cos(b) * (E + 0.012)], 0.0115, i % 2 ? 'amber' : 'lantern');
  }
  hoop(k, E + 0.004, 0.0065, { at: [0, T + 0.043, 0], rot: [PI / 2, 0, 0], around: [16, 32, 80], sides: [3, 3, 6], kind: 'metal', color: GOLD, snow: 0.5 }); // prettier-ignore
  // the peak
  const y = T + CAROUSEL.high + 0.02;
  k.lathe([[0.03, y - 0.01], [0.034, y + 0.01], [0.014, y + 0.026], [0.02, y + 0.045], [0.001, y + 0.07]], { seg: 14, kind: 'metal', color: GOLD }); // prettier-ignore
  bar(k, [0, y + 0.05, 0], [0, y + 0.19, 0], 0.004, { kind: 'metal', color: 'silver' });
  pennant(k, [0, y + 0.16, 0], { long: 0.15, h: 0.055, color: 'turquoise' });
}

/** The pole of a mount: brass, wrung like a candy cane. */
function pole(k) {
  const y0 = -0.07,
    y1 = T - D - 0.03,
    z = 0.017,
    r = 0.0056;
  if (k.d < 2) return void (k.d && bar(k, [0, y0, z], [0, y1, z], r, { sides: [3, 3, 6], kind: 'metal', color: GOLD, snow: 0 }));
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        y = y0 + (y1 - y0) * v,
        q = r * (1 + 0.2 * cos(2 * a + y * 130));
      return [sin(a) * q, y, z + cos(a) * q];
    },
    6,
    34,
    { exact: true, kind: 'metal', color: GOLD, rough: 0.2, snow: 0 },
  );
}

function horse(k, { coat, mane, cloth }) {
  const { d } = k,
    hide = { color: coat };
  if (!d) {
    bead(k, [0, 0.12, -0.008], 0.05, { ...paint, ...hide, scale: [0.62, 0.74, 1.85] });
    bead(k, [0, 0.172, 0.09], 0.05, { ...paint, ...hide, scale: [0.38, 1, 0.5], rot: [0.75, 0, 0] });
    for (const s of [-1, 1]) k.tube([[0, 0.11, s * 0.06], [0, 0.03, s * 0.088]], 0.014, { seg: 11, straight: true, caps: false, ...paint, ...hide }); // prettier-ignore
    return;
  }
  k.at(null, null, () => {
    // a barrel, a neck that carries itself, a small proud head
    limb(k, [[0, 0.122, -0.1], [0, 0.129, -0.075], [0, 0.121, -0.02], [0, 0.119, 0.025], [0, 0.127, 0.066], [0, 0.134, 0.086]], [[0, 0.005], [0.12, 0.031], [0.28, 0.0385], [0.52, 0.0345], [0.78, 0.037], [0.93, 0.026], [1, 0.005]], [4, 6, 14], [2, 5, 16], hide); // prettier-ignore
    limb(k, [[0, 0.116, 0.046], [0, 0.15, 0.072], [0, 0.182, 0.086], [0, 0.206, 0.085]], [[0, 0.034], [0.4, 0.0255], [0.8, 0.0175], [1, 0.012]], [3, 6, 12], [1, 2, 9], hide); // prettier-ignore
    limb(k, [[0, 0.206, 0.076], [0, 0.2, 0.094], [0, 0.183, 0.118], [0, 0.169, 0.136]], [[0, 0.006], [0.2, 0.0175], [0.5, 0.0148], [0.82, 0.0112], [1, 0.006]], [3, 5, 12], [1, 2, 10], hide); // prettier-ignore
    for (const s of [-1, 1]) k.cyl(0.0055, 0, 0.022, { at: [s * 0.0095, 0.221, 0.079], rot: [-0.12, 0, -s * 0.2], seg: 7, open: true, ...paint, ...hide });
    // a leap: one foreleg reaches, the hind legs push off
    const legs = [
      [[0.021, 0.112, 0.056], [0.022, 0.093, 0.1], [0.022, 0.07, 0.112], [0.022, 0.048, 0.103]],
      [[-0.021, 0.11, 0.054], [-0.022, 0.08, 0.086], [-0.022, 0.056, 0.066], [-0.022, 0.049, 0.047]],
      [[0.021, 0.118, -0.066], [0.022, 0.086, -0.073], [0.022, 0.066, -0.104], [0.022, 0.036, -0.119]],
      [[-0.021, 0.118, -0.062], [-0.022, 0.084, -0.052], [-0.022, 0.06, -0.079], [-0.022, 0.031, -0.087]],
    ];
    legs.forEach((p, i) => {
      const [a, b] = [p[2], p[3]],
        turn = Math.atan2(b[2] - a[2], a[1] - b[1]);
      limb(k, p, i < 2 ? [[0, 0.018], [0.35, 0.0112], [0.6, 0.0068], [0.8, 0.0058], [1, 0.0072]] : [[0, 0.024], [0.33, 0.0135], [0.58, 0.0078], [0.8, 0.0062], [1, 0.0074]], [3, 4, 7], [1, 3, 10], hide); // prettier-ignore
      k.cyl(0.0108, 0.0078, 0.014, { at: [b[0], b[1] - 0.004 * cos(turn), b[2] + 0.004 * sin(turn)], rot: [-turn, 0, 0], seg: [18, 9, 8][d], kind: 'metal', color: GOLD, snow: 0 }); // prettier-ignore
    });
    // tail and mane fly
    limb(k, [[0, 0.142, -0.096], [0, 0.146, -0.124], [0.004, 0.124, -0.152], [0.007, 0.092, -0.158]], [[0, 0.007], [0.4, 0.014], [0.75, 0.0105], [1, 0.002]], [3, 4, 9], [1, 3, 12], { color: mane }); // prettier-ignore
    if (d === 1)
      limb(k, [[0, 0.222, 0.082], [0, 0.198, 0.062], [0, 0.158, 0.043]], [[0, 0.006], [0.5, 0.013], [1, 0.008]], [3, 4, 6], [1, 2, 8], { color: mane });
    else
      for (let i = 0; i < 8; i++) {
        const t = i / 7,
          y = 0.219 - 0.068 * t,
          z = 0.082 - 0.043 * t ** 1.2,
          s = i % 2 ? 1 : -1;
        limb(k, [[s * 0.002, y, z], [s * 0.011, y - 0.003, z - 0.016], [s * 0.02, y - 0.022, z - 0.021], [s * 0.021, y - 0.04, z - 0.03]], [[0, 0.0055], [0.4, 0.0078], [1, 0.0012]], [3, 4, 5], [1, 2, 5], { color: mane }); // prettier-ignore
      }
    if (d === 2) {
      // eyes, nostrils, a bridle, and a breast strap with stones
      for (const s of [-1, 1]) {
        bead(k, [s * 0.0142, 0.2, 0.1], 0.003, { ...paint, color: 'ink', rough: 0.1 });
        bead(k, [s * 0.0065, 0.1745, 0.1335], 0.0017, { ...paint, color: 'ink' });
        k.tube([[s * 0.0105, 0.177, 0.127], [s * 0.0165, 0.19, 0.111], [s * 0.0165, 0.21, 0.085], [0, 0.2235, 0.082]], 0.0014, { seg: 4, steps: 7, caps: false, ...paint, color: cloth }); // prettier-ignore
        k.tube([[s * 0.012, 0.176, 0.126], [s * 0.026, 0.165, 0.086], [s * 0.02, 0.165, 0.032]], 0.0012, { seg: 4, steps: 6, caps: false, ...paint, color: 'leatherDark' });
      }
      const chest = Array.from({ length: 11 }, (_, i) => {
        const a = (i / 10) * PI - PI / 2;
        return [sin(a) * 0.0375, 0.124 - 0.008 * cos(a), 0.034 + 0.056 * cos(a)];
      });
      k.tube(chest, 0.003, { seg: 5, steps: 12, caps: false, ...paint, color: cloth });
      chest.forEach((p, i) => i % 2 && bead(k, [p[0] * 1.06, p[1], p[2] + 0.0025], 0.0042, { kind: 'metal', color: GOLD }));
    }
  }, [0.88, 1, 1]); // prettier-ignore
  tack(k, cloth);
}

/** Blanket and saddle, on whatever has a round back at 0.155. */
function tack(k, cloth, y = 0.1205, r = 0.0385, wide = 0.88) {
  const { d } = k;
  k.sheet(
    (u, v) => {
      const a = (u - 0.5) * (d === 2 ? 3.5 : 3.2),
        q = r + 0.0022;
      return [sin(a) * q * wide, y + cos(a) * q, (0.5 - v) * 0.078 - 0.012];
    },
    ...[[2, 1], [4, 1], [14, 4]][d],
    { exact: true, ...paint, color: cloth, tint: d === 2 ? (x, py, z) => (Math.abs(z + 0.012) > 0.037 || py < y - 0.004 ? GOLD : null) : undefined },
  ); // prettier-ignore
  const seat = { kind: 'leather', color: 'leather', snow: 0 };
  k.ball(0.021, { at: [0, y + r + 0.004, -0.013], scale: [0.95, 0.42, 1.3], sub: d === 2 ? 2 : 1, ...seat });
  if (d < 2) return;
  k.ball(0.0165, { at: [0, y + r + 0.013, -0.038], scale: [1.05, 0.72, 0.36], rot: [-0.3, 0, 0], sub: 1, ...seat });
  k.cyl(0.003, 0.004, 0.016, { at: [0, y + r + 0.013, 0.007], rot: [0.2, 0, 0], seg: 8, ...seat });
  bead(k, [0, y + r + 0.0215, 0.0085], 0.0056, { scale: [1, 0.6, 1], kind: 'metal', color: 'brass' });
  for (const s of [-1, 1]) {
    k.tube([[s * 0.031, y + 0.018, -0.006], [s * 0.038, y - 0.012, -0.002], [s * 0.038, y - 0.034, 0.002]], 0.0016, { seg: 4, steps: 4, caps: false, ...seat, color: 'leatherDark' }); // prettier-ignore
    hoop(k, 0.0062, 0.0014, { at: [s * 0.038, y - 0.041, 0.003], rot: [0, 0.2, 0], around: [6, 8, 10], sides: [3, 3, 4], kind: 'metal', color: 'brass', snow: 0 }); // prettier-ignore
  }
}

/** The magpie, as large as a horse and twice as sure of itself. */
function magpie(k, { cloth }) {
  const { d } = k,
    black = { color: mixColor('ink', 'denim', 0.25), rough: 0.22 },
    white = { color: 'felt' };
  if (!d) {
    bead(k, [0, 0.12, 0], 0.056, { ...paint, ...black, scale: [0.7, 0.8, 1.35] });
    bead(k, [0, 0.18, 0.075], 0.036, { ...paint, ...black });
    block(k, 0.022, 0.008, 0.16, { at: [0, 0.15, -0.13], rot: [0.32, 0, 0], ...paint, color: 'riverBlue' });
    return;
  }
  limb(k, [[0, 0.142, -0.085], [0, 0.129, -0.055], [0, 0.118, 0], [0, 0.128, 0.045], [0, 0.16, 0.07], [0, 0.185, 0.078]], [[0, 0.012], [0.2, 0.035], [0.45, 0.048], [0.68, 0.04], [0.88, 0.027], [1, 0.022]], [4, 7, 18], [2, 5, 22], { ...black, tint: d === 2 ? (x, y, z) => (y < 0.108 + z * 0.12 && z < 0.05 ? 'felt' : null) : undefined }); // prettier-ignore
  k.ball(0.03, { at: [0, 0.196, 0.083], sub: d === 2 ? 3 : 2, ...paint, ...black });
  k.cyl(0.0115, 0.0012, 0.044, { at: [0, 0.192, 0.126], rot: [PI / 2 + 0.12, 0, 0], seg: 9, ...paint, color: 'inkSoft' });
  // the long tail that belongs to no other bird here
  for (let i = 0; i < (d === 2 ? 5 : 1); i++) {
    const s = d === 2 ? i - 2 : 0;
    block(k, d === 2 ? 0.013 : 0.032, 0.0045, 0.17 - Math.abs(s) * 0.028, { at: [s * 0.0088, 0.176 - Math.abs(s) * 0.003, -0.158 + Math.abs(s) * 0.013], rot: [0.36, -s * 0.07, 0], ...paint, color: mixColor('turquoise', 'riverBlue', 0.35 + 0.2 * Math.abs(s)), rough: 0.18, bevel: 0.0015 }); // prettier-ignore
  }
  for (const s of [-1, 1]) {
    k.ball(0.04, { at: [s * 0.043, 0.13, -0.012], scale: [0.24, 0.74, 1.45], rot: [0.24, -s * 0.12, 0], sub: d === 2 ? 3 : 1, ...paint, color: 'riverBlue', rough: 0.2 }); // prettier-ignore
    k.ball(0.022, { at: [s * 0.046, 0.142, 0.03], scale: [0.34, 0.85, 1.15], sub: d === 2 ? 2 : 1, ...paint, ...white });
    limb(k, [[s * 0.02, 0.085, 0.0], [s * 0.022, 0.05, 0.012], [s * 0.022, 0.03, 0.004]], [[0, 0.011], [0.5, 0.005], [1, 0.0045]], [3, 3, 7], [1, 1, 6], { color: 'inkSoft' }); // prettier-ignore
    if (d === 2) {
      k.ball(0.0042, { at: [s * 0.0265, 0.204, 0.0945], sub: 1, ...paint, color: 'ink', rough: 0.06 });
      hoop(k, 0.005, 0.0012, {
        at: [s * 0.0262, 0.204, 0.0945],
        rot: [0, s * 1.1, 0],
        around: [6, 8, 14],
        sides: [3, 3, 5],
        kind: 'metal',
        color: GOLD,
        snow: 0,
      });
    }
  }
  k.at([0, 0, 0], null, () => tack(k, cloth, 0.118, 0.0475, 1));
}

export function mount(k, i, riders = true) {
  const m = MOUNTS[i],
    { d } = k;
  pole(k);
  (m.bird ? magpie : horse)(k, m);
  if (!riders || !m.rider || !d) return;
  const s = 0.56,
    saddle = m.bird ? 0.17 : 0.164;
  rider(k, { at: [0, saddle - 0.165 * s, -0.014], scale: s, move: 'ride', as: 'winter', ...m.rider });
}
/** Where mount i is when the carousel stands at angle a: place and heading. They go round against the clock, and look where they go. */
export const seatOf = (i, a) => {
  const q = a + (i / CAROUSEL.n) * TAU;
  return { x: sin(q) * CAROUSEL.ring, z: cos(q) * CAROUSEL.ring, h: q + PI / 2 };
};
/** How high it is, for turns of the carousel's own crank. */
export const rise = (i, c) => 0.018 + 0.024 * sin((c + PHASE[i]) * TAU);
