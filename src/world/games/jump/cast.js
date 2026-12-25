import { TAU, lerp } from '../../../core/random.js';

// Who jumps, and what they have on. Everybody else on this hill has one suit and a number. The Eagle has a borrowed helmet, thick glasses that fog up, and more
// courage than all of them together.
const { sin, cos, PI } = Math;

const ski = (color, stripe) => (k, b) => {
  for (const s of [-1, 1]) {
    // a long flat board, its tip curls up
    const at = (u) => {
      const z = lerp(-0.165, 0.245, u);
      return [z, 0.004 + (u > 0.84 ? 0.55 * (u - 0.84) ** 1.5 : 0)];
    };
    k.sheet((u, v) => { const [z, y] = at(1 - v); return [s * 0.026 + (u - 0.5) * 0.019 * (v < 0.06 ? 0.5 + v * 8 : 1), y, z]; }, 1, [5, 9, 16][k.d], { two: true, kind: 'skin', color, rough: 0.35, snow: 0, tint: k.d ? (x, y, z) => (z > 0.06 && z < 0.15 ? stripe : null) : undefined, ...b }); // prettier-ignore
    if (k.d) k.box(0.02, 0.008, 0.05, { at: [s * 0.026, 0.009, 0.006], bevel: 0, kind: 'metal', color: 'iron', snow: 0, ...b });
  }
};
const helmet = (color, stripe) => (k, b) => {
  k.lathe([[0.0375, 0.366], [0.0402, 0.384], [0.0378, 0.4045], [0.0268, 0.4175], [0.011, 0.4225], [0, 0.423]], { at: [0, 0, -0.004], seg: 17, kind: 'skin', color, rough: 0.3, snow: 0.2, ...b }); // prettier-ignore
  if (k.d) k.tube(Array.from({ length: 7 }, (_, i) => [0, 0.378 + sin((i / 6) * PI) * 0.0462, -0.004 + cos((i / 6) * PI) * 0.0405]), 0.0032, { seg: 6, steps: 10, kind: 'skin', color: stripe, rough: 0.3, snow: 0, ...b }); // prettier-ignore
};
/** Goggles like everybody has, a dark band. */
const goggles = (k, b) =>
  k.sheet((u, v) => { const a = (u - 0.5) * 2.2; return [sin(a) * 0.036, 0.3705 + 0.0135 * v, 0.002 + cos(a) * 0.0355]; }, k.d ? 9 : 5, 1, { two: true, kind: 'skin', color: 'ink', rough: 0.12, snow: 0, ...b }); // prettier-ignore
/** His: two thick round panes, white with his own breath. */
const thick = (k, b) => {
  for (const s of [-1, 1]) {
    k.ball(0.0152, {
      at: [s * 0.0148, 0.3775, 0.0335],
      scale: [1, 1, 0.46],
      rot: [0, s * 0.3, 0],
      sub: k.d === 2 ? 3 : 2,
      kind: 'skin',
      color: 'snow',
      rough: 0.12,
      snow: 0,
      ...b,
    });
    if (k.d)
      k.tube(Array.from({ length: 12 }, (_, i) => [s * 0.0148 + cos((i / 12) * TAU) * 0.0155, 0.3775 + sin((i / 12) * TAU) * 0.0155, 0.0345 - s * cos((i / 12) * TAU) * 0.0046]), 0.0028, { closed: true, seg: 6, steps: k.d === 2 ? 22 : 12, kind: 'skin', color: 'riverBlue', rough: 0.4, snow: 0, ...b }); // prettier-ignore
    if (k.d === 2) {
      // a wiped corner to look through, and round cheeks under it
      k.ball(0.0036, {
        at: [s * 0.0128, 0.3752, 0.0402],
        scale: [1.1, 1, 0.3],
        sub: 2,
        kind: 'skin',
        color: 'ink',
        rough: 0.1,
        snow: 0,
        ...b,
      });
      k.ball(0.0075, { at: [s * 0.0195, 0.3575, 0.0262], scale: [1, 0.85, 0.5], sub: 2, kind: 'skin', color: 0xe89a86, snow: 0, ...b });
    }
  }
  if (k.d) k.box(0.009, 0.004, 0.004, { at: [0, 0.379, 0.0375], bevel: 0, kind: 'skin', color: 'riverBlue', snow: 0, ...b });
  // the band that keeps them where they are
  k.tube(Array.from({ length: 9 }, (_, i) => { const a = lerp(0.62, TAU - 0.62, i / 8); return [sin(a) * 0.041, 0.379, -0.004 + cos(a) * 0.0425]; }), 0.0042, { seg: 6, steps: k.d ? 14 : 8, kind: 'cloth', color: 'ink', snow: 0, ...b }); // prettier-ignore
};
const suit = (seed, topColor, trim, a, c, own) => ({ seed, as: 'plain', top: 'shirt', topColor, trim, legColor: topColor, feet: 'boots', footColor: 'ink', hands: trim, hat: '', locks: 'short', scarf: '', belt: '', glasses: false, beard: '', wide: 0.9, size: 1, carry: { root: ski(a, c), head: (k, b) => (helmet(trim, topColor)(k, b), goggles(k, b)) }, ...own }); // prettier-ignore

export const EAGLE = { seed: 88, as: 'plain', skin: 0xf0c4a8, hair: 0x6b4629, top: 'parka', topColor: 'amber', trim: 'riverBlue', legColor: 'riverBlue', feet: 'boots', footColor: 'leatherDark', hands: 'signal', hat: '', locks: 'short', scarf: 'turquoise', belt: '', glasses: false, beard: '', wide: 1.12, size: 1.04, carry: { root: ski('turquoise', 'amber'), head: (k, b) => (helmet('felt', 'riverBlue')(k, b), thick(k, b)) } }; // prettier-ignore
export const JUMPERS = [
  suit(12, 'wine', 'felt', 'amber', 'ink', { name: 'Lena' }),
  suit(29, 'riverBlue', 'amber', 'wine', 'felt', { name: 'Kofi' }),
];

/** A small flag to wave. */
const flag = (color, k0) => (k, b) => {
  k.tube([[-0.068, 0.17, 0.012], [-0.068, 0.17, 0.125]], 0.0024, { straight: true, steps: 1, seg: 7, kind: 'wood', color: 'board', snow: 0, ...b }); // prettier-ignore
  k.sheet((u, v) => [-0.068 + 0.004 * sin(u * 6 + k0), 0.17 - 0.062 * u, 0.064 + 0.058 * v], k.d ? 5 : 2, 1, { two: true, exact: true, kind: 'cloth', color, snow: 0, wind: (x, y) => (0.17 - y) * 7, ...b }); // prettier-ignore
};
/** Everybody at the side of the hill: [x, z] in its frame, and a look. */
export const CROWD = [
  { at: [-0.66, 1.36], seed: 3, as: 'winter', topColor: 'wine', top: 'parka', hat: 'toque', flag: 'amber' },
  { at: [-0.72, 1.54], seed: 14, as: 'western', hatColor: 'felt', top: 'coat', topColor: 'turquoise' },
  { at: [-0.63, 1.7], seed: 25, as: 'winter', topColor: 'amber', top: 'parka', hat: 'hood', scale: 0.68, flag: 'riverBlue' },
  { at: [-0.7, 1.86], seed: 36, as: 'winter', topColor: 'riverBlue', top: 'parka', hat: 'cowboy', hatColor: 'felt' },
  { at: [-0.67, 2.05], seed: 47, as: 'winter', topColor: 'turquoise', top: 'parka', hat: 'toque', flag: 'wine' },
  { at: [-0.76, 2.2], seed: 58, as: 'winter', topColor: 'ember', top: 'coat', hat: 'toque' },
  { at: [-0.62, 2.42], seed: 69, as: 'winter', topColor: 'wine', top: 'parka', hat: 'hood', scale: 0.62 },
  { at: [-0.6, 2.88], seed: 80, as: 'western', hatColor: 'felt', top: 'vest', topColor: 'amber', flag: 'turquoise' },
  { at: [-0.42, 3.13], seed: 91, as: 'winter', topColor: 'riverBlue', top: 'parka', hat: 'toque' },
  { at: [-0.18, 3.2], seed: 102, as: 'winter', topColor: 'amber', top: 'parka', hat: 'toque', scale: 0.7, flag: 'wine' },
  { at: [0.12, 3.2], seed: 113, as: 'winter', topColor: 'turquoise', top: 'coat', hat: 'cowboy', hatColor: 'felt' },
].map(({ flag: f, ...q }, i) => ({ ...q, glasses: false, carry: f ? { foreR: flag(f, i) } : undefined }));
