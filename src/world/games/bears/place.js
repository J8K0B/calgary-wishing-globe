import { mixColor } from '../../../core/kit.js';
import { TAU } from '../../../core/random.js';
import { bale, bar, block, cap, cord, groundOf, heap, icicles, planks, post } from '../../stampede/lib/parts.js';
import { lights } from '../../stampede/lib/lights.js';
import { PINS, ink } from './ink.js';

// Where they stand: a gate such as every ranch in Alberta has at the end of its road, two posts and a beam with the name on it. Beside it a bale of hay
// with a thermos, two mugs, and the board on which one trades pins.
export const GATE = { x: 0.47, z: -0.55, high: 1.02 };
const { sin, cos, PI } = Math;

/** One pin, a small round picture that faces +z. */
function badge(k, picture, i, at, rot, r) {
  const n = k.d === 2 ? 14 : 7,
    raw = { p: [0, 0, 0.0016], n: [0, 0, 1], g: [0, 0], t: [(i + 0.5) / PINS, 0.5], i: [] };
  for (let j = 0; j < n; j++) {
    const a = (j / n) * TAU,
      c = cos(a),
      s = sin(a);
    raw.p.push(c * r, s * r, 0);
    raw.n.push(c * 0.4, s * 0.4, 0.82);
    raw.g.push(0, 0);
    raw.t.push((i + 0.5 + c * 0.48) / PINS, 0.5 + s * 0.48);
    raw.i.push(0, j + 1, ((j + 1) % n) + 1);
  }
  k.at(at, rot, () => k.emit(raw, { kind: 'lacquer', color: 'felt', ink: picture, snow: 0, rough: 0.3 }));
}

export function build(k, ctx, h) {
  const { x, z, high } = GATE,
    ground = groundOf(ctx, h),
    log = { kind: 'wood', color: mixColor('weathered', 'cedarwood', 0.55), round: true, seg: 11 },
    beam = high - 0.055;
  for (const s of [-1, 1]) {
    post(k, s * x, z, ground(s * x, z) - 0.05, high, 0.027, log);
    heap(k, s * x, z + 0.015, 0.12, 0.1, 0.05, ground, { seed: 3 + s });
    cap(k, [s * x, high, z], 0.026, 0.026, 0.024, { seed: s });
  }
  // the beam sags a little, as they all do, and carries snow
  const line = Array.from({ length: 7 }, (_, i) => {
    const t = i / 3 - 1;
    return [t * (x + 0.13), beam + 0.012 * t * t, z + 0.036];
  });
  k.tube(line, 0.022, { kind: 'wood', color: log.color, seg: [9, 11, 11][k.d], grain: 'y' });
  for (let i = 0; i < 6; i += k.d ? 1 : 3)
    cap(k, [(line[i][0] + line[Math.min(6, i + (k.d ? 1 : 3))][0]) / 2, beam + 0.021, z + 0.036], k.d ? 0.105 : 0.3, 0.018, 0.02, {
      seed: i,
    });
  if (k.d)
    for (const s of [-1, 1]) {
      // lashed with rope where they meet
      for (let i = 0; i < 3; i++)
        k.tube(
          Array.from({ length: 9 }, (_, j) => {
            const a = (j / 8) * TAU;
            return [s * x + cos(a) * 0.032, beam - 0.016 + i * 0.013 + sin(a) * 0.008, z + 0.018 + sin(a) * 0.044];
          }),
          0.0045,
          { kind: 'straw', color: 'straw', seg: 8, snow: 0.1, caps: false },
        );
      // a lucky horseshoe
      if (k.d === 2)
        k.tube(
          Array.from({ length: 11 }, (_, j) => [s * x + sin(-2.5 + j * 0.5) * 0.017, 0.62 - cos(-2.5 + j * 0.5) * 0.019, z + 0.031]),
          0.0042,
          { kind: 'metal', color: 'iron', seg: 8, snow: 0.1 },
        );
    }
  // the name, on two chains
  const W = 0.62,
    H = 0.19,
    y = beam - 0.16;
  for (const s of [-1, 1]) bar(k, [s * W * 0.4, beam - 0.02, z + 0.036], [s * W * 0.4, y + H / 2, z + 0.036], 0.0035, { color: 'iron' });
  block(k, W, H, 0.018, {
    at: [0, y, z + 0.036],
    kind: 'paint',
    color: 'riverBlue',
    ink: ink(ctx, 'sign'),
    bevel: 0.004,
    glow: 0.05,
    jingle: 0.04,
  });
  if (k.d) {
    for (const s of [-1, 1])
      block(k, W + 0.024, 0.013, 0.028, {
        at: [0, y + (s * H) / 2, z + 0.036],
        kind: 'wood',
        color: 'cedarwood',
        grain: 'x',
        bevel: 0.003,
      });
    for (const s of [-1, 1])
      block(k, 0.013, H, 0.026, { at: [(s * W) / 2, y, z + 0.036], kind: 'wood', color: 'cedarwood', grain: 'y', bevel: 0.003 });
    planks(k, { at: [0, y, z + 0.024], rot: [0, PI, 0], w: W, h: H, n: 4, t: 0.006, along: 'x', seed: 5 });
    icicles(k, [-W / 2, y - H / 2, z + 0.044], [W / 2, y - H / 2, z + 0.044], 13, 0.032, 8);
  }
  cap(k, [0, y + H / 2 + 0.006, z + 0.036], W / 2, 0.016, 0.016, { seed: 4 });
  lights(k, [-x, beam - 0.03, z + 0.075], [x, beam - 0.03, z + 0.075], { n: 13, sag: 0.03, r: 0.0125 });
  // strap-on skates hang from a nail
  if (k.d)
    k.at([-x - 0.012, 0.44, z + 0.034], [0, 0.1, 0], () => {
      for (const s of [-1, 1]) {
        cord(k, [[0, 0.055, 0], [s * 0.012, 0.02, 0.004], [s * 0.016, 0, 0.004]], 0.0016, 'rawhide'); // prettier-ignore
        block(k, 0.012, 0.064, 0.016, { at: [s * 0.016, -0.032, 0.008], kind: 'wood', color: 'cedarwood', bevel: 0.003 });
        block(k, 0.003, 0.078, 0.013, { at: [s * 0.016, -0.032, 0.022], kind: 'metal', color: 'steel', bevel: 0.001, snow: 0 });
        if (k.d === 2)
          for (const e of [-0.014, -0.05])
            block(k, 0.015, 0.006, 0.02, { at: [s * 0.016, e, 0.006], kind: 'leather', color: 'leatherDark', bevel: 0.0015 });
      }
    });
  corner(k, ctx, ground);
}

/** The bale and what lies on it. */
function corner(k, ctx, ground) {
  const x = 0.66,
    z = -0.2,
    y = ground(x, z) - 0.008,
    turn = -0.42;
  heap(k, x - 0.02, z - 0.02, 0.25, 0.19, 0.045, ground, { seed: 21, hollow: 0.2 });
  bale(k, [x, y, z], [0, turn, 0], 0.29, 0.135, 0.155, 4);
  k.at([x, y + 0.135, z], [0, turn, 0], () => {
    // a blanket, folded once
    const wool = { kind: 'cloth', color: mixColor('amber', 'leather', 0.35), snow: 0.45 };
    block(k, 0.135, 0.014, 0.162, { at: [-0.066, 0.006, 0.002], ...wool, bevel: 0.005, wob: 0.002 });
    if (k.d) {
      block(k, 0.135, 0.07, 0.006, { at: [-0.066, -0.03, 0.081], rot: [0.06, 0, 0], ...wool, bevel: 0.002 });
      for (const s of [-0.036, 0, 0.036])
        block(k, 0.007, 0.0152, 0.1636, { at: [-0.066 + s, 0.0062, 0.002], kind: 'cloth', color: 'riverBlue', bevel: 0.004, snow: 0.45 });
      // cocoa
      k.lathe([[0.0165, 0], [0.018, 0.004], [0.018, 0.056], [0.0125, 0.063], [0.0125, 0.068]], { at: [0.03, 0, -0.03], seg: 14, kind: 'lacquer', color: 'pineLight', snow: 0.2 }); // prettier-ignore
      k.lathe([[0.0135, 0.066], [0.0135, 0.083], [0.011, 0.087], [0, 0.088]], { at: [0.03, 0, -0.03], seg: 14, kind: 'metal', color: 'silver', snow: 0.4 }); // prettier-ignore
      for (const [mx, mz, color, a] of [
        [0.068, 0.004, 'felt', 0.6],
        [0.105, -0.034, 'riverBlue', 2.4],
      ]) {
        // prettier-ignore
        k.lathe([[0.012, 0], [0.0135, 0.002], [0.0142, 0.025], [0.0128, 0.0245], [0.012, 0.018], [0, 0.018]], { at: [mx, 0, mz], seg: 14, kind: 'lacquer', color, snow: 0 }); // prettier-ignore
        k.cyl(0.0118, 0.0118, 0.001, { at: [mx, 0.0186, mz], seg: 10, kind: 'lacquer', color: 'leatherDark', snow: 0 });
        if (k.d === 2)
          k.tube(
            Array.from({ length: 7 }, (_, i) => [
              mx + cos(a) * (0.0135 + 0.009 * sin((i / 6) * PI)),
              0.0055 + i * 0.0026,
              mz + sin(a) * (0.0135 + 0.009 * sin((i / 6) * PI)),
            ]),
            0.0017,
            { kind: 'lacquer', color, seg: 7, snow: 0 },
          );
      }
    }
  });
  // the board for trading pins leans against it
  if (!k.d) return;
  const pictures = ink(ctx, 'pins');
  k.at([x - 0.135, y + 0.082, z + 0.112], [-0.3, turn, 0], () => {
    block(k, 0.17, 0.135, 0.008, { kind: 'wood', color: 'cedarwood', bevel: 0.002 });
    block(k, 0.15, 0.115, 0.004, { at: [0, 0, 0.0036], kind: 'wool', color: 'denim', bevel: 0.001, snow: 0.2 });
    const N = k.d === 2 ? [5, 4] : [4, 3];
    for (let j = 0; j < N[1]; j++)
      for (let i = 0; i < N[0]; i++) {
        const r = k.rng;
        if (r() < 0.12) continue; // somebody has got that one
        badge(k, pictures, Math.floor(r() * PINS), [((i + 0.5 + (r() - 0.5) * 0.25) / N[0] - 0.5) * 0.138, ((j + 0.5 + (r() - 0.5) * 0.25) / N[1] - 0.5) * 0.102, 0.006], [0, 0, (r() - 0.5) * 0.6], 0.0085 + 0.0025 * r()); // prettier-ignore
      }
  });
}

/** What hangs under the sign while they are out. */
export function away(k, ctx) {
  for (const s of [-1, 1]) bar(k, [s * 0.1, 0.045, 0], [s * 0.1, 0, 0], 0.0025, { color: 'iron' });
  block(k, 0.27, 0.068, 0.01, {
    at: [0, -0.034, 0],
    kind: 'paint',
    color: 'canvas',
    ink: ink(ctx, 'away'),
    bevel: 0.003,
    glow: 0.05,
    jingle: 0.12,
  });
}
