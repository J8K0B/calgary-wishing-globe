import { lerp } from '../../../core/random.js';
import { BLACK, GOLD, GREEN } from './bob.js';

// The crew of the sled, and who stands at the fence. Four men from an island where nobody has ever needed a scarf, in green, gold and black.
const { sin, cos, PI } = Math;

/** An open helmet with a stripe over the top, goggles pushed up on it. */
const helmet = (color, stripe) => (k, b) => {
  k.lathe([[0.0372, 0.369], [0.0402, 0.385], [0.0378, 0.405], [0.0268, 0.418], [0.011, 0.423], [0, 0.4235]], { at: [0, 0, -0.005], seg: 17, kind: 'skin', color, rough: 0.28, snow: 0, ...b }); // prettier-ignore
  k.tube(Array.from({ length: 7 }, (_, i) => [0, 0.38 + sin(lerp(0.1, 1, i / 6) * PI) * 0.0447, -0.005 + cos(lerp(0.1, 1, i / 6) * PI) * 0.0408]), 0.0048, { seg: 6, steps: k.d ? 12 : 7, kind: 'skin', color: stripe, rough: 0.3, snow: 0, ...b }); // prettier-ignore
  if (!k.d) return;
  // over the ears, and a strap under the chin
  for (const s of [-1, 1])
    k.ball(0.0145, { at: [s * 0.0345, 0.366, -0.002], scale: [0.5, 1.15, 1], sub: 2, kind: 'skin', color, rough: 0.28, snow: 0, ...b });
  k.tube(Array.from({ length: 7 }, (_, i) => { const a = lerp(-1.45, 1.45, i / 6); return [sin(a) * 0.0335, 0.36 - 0.029 * cos(a) ** 0.6, 0.004 + 0.022 * cos(a)]; }), 0.0018, { seg: 5, steps: 12, kind: 'cloth', color: 'ink', snow: 0, ...b }); // prettier-ignore
  k.sheet((u, v) => { const a = (u - 0.5) * 2; return [sin(a) * 0.0402, 0.3925 + 0.014 * v - 0.004 * v * cos(a), -0.0035 + cos(a) * (0.0405 - 0.004 * v)]; }, 8, 1, { two: true, exact: true, kind: 'skin', color: 'turquoise', rough: 0.1, snow: 0, ...b }); // prettier-ignore
};
const man = (seed, skin, own) => ({ seed, as: 'plain', hero: true, skin, hair: 0x15110f, top: 'jersey', topColor: GREEN, trim: GOLD, legColor: BLACK, feet: 'boots', footColor: 'felt', hands: GOLD, hat: '', locks: 'short', scarf: '', belt: '', glasses: false, beard: '', size: 1, wide: 1, ...own }); // prettier-ignore
const both = (color, stripe) => ({ head: helmet(color, stripe) });
export const CREW = [
  man(7, 0x4d2f1f, { carry: both(GOLD, GREEN), beard: 'moustache', size: 1.02 }),
  man(18, 0x3f261a, { carry: both(GREEN, GOLD), size: 1.05, wide: 1.06 }),
  man(31, 0x5f3b26, { carry: both(GOLD, BLACK), size: 1.03, wide: 1.1 }),
  man(44, 0x4a2c1d, { carry: both(GREEN, GOLD), size: 0.99, scarf: GOLD }),
];

/** Something to wave: a flag in their colours, or a bell. */
const flag = (color, k0) => (k, b) => {
  k.tube([[-0.068, 0.17, 0.012], [-0.068, 0.17, 0.125]], 0.0024, { straight: true, steps: 1, seg: 7, kind: 'wood', color: 'board', snow: 0, ...b }); // prettier-ignore
  k.sheet((u, v) => [-0.068 + 0.004 * sin(u * 6 + k0), 0.17 - 0.062 * u, 0.064 + 0.058 * v], k.d ? 5 : 2, 1, { two: true, exact: true, kind: 'cloth', color, snow: 0, wind: (x, y) => (0.17 - y) * 7, ...b }); // prettier-ignore
};
const bell = (k, b) => k.lathe([[0.017, 0.118], [0.0155, 0.128], [0.011, 0.148], [0.006, 0.156], [0, 0.157]], { at: [-0.068, 0.004, 0.014], seg: 11, kind: 'metal', color: 'brass', snow: 0, ...b }); // prettier-ignore

/** At the fence: side of the finish as the sled runs (-1 left, 1 right), how far along the last straight (0..1), how far behind the fence. */
export const CROWD = [
  { side: 1, u: 0.14, off: 0.1, seed: 201, as: 'winter', topColor: 'wine', top: 'parka', hat: 'toque', thing: GREEN },
  { side: 1, u: 0.27, off: 0.17, seed: 212, as: 'winter', topColor: 'riverBlue', top: 'parka', hat: 'cowboy', hatColor: 'felt' },
  { side: 1, u: 0.38, off: 0.08, seed: 223, as: 'winter', topColor: 'amber', top: 'parka', hat: 'hood', scale: 0.66 },
  { side: 1, u: 0.52, off: 0.13, seed: 234, as: 'winter', topColor: 'turquoise', top: 'coat', hat: 'toque', thing: 'bell' },
  { side: 1, u: 0.66, off: 0.09, seed: 245, as: 'western', topColor: 'canvasDark', top: 'vest', hatColor: 'felt' },
  { side: 1, u: 0.8, off: 0.15, seed: 256, as: 'winter', topColor: 'ember', top: 'parka', hat: 'toque', thing: GOLD },
  { side: 1, u: 0.94, off: 0.09, seed: 267, as: 'winter', topColor: 'riverBlue', top: 'coat', hat: 'toque', scale: 0.7 },
  { side: -1, u: 0.12, off: 0.08, seed: 278, as: 'winter', topColor: 'turquoise', top: 'parka', hat: 'toque' },
  { side: -1, u: 0.27, off: 0.12, seed: 289, as: 'winter', topColor: 'amber', top: 'coat', hat: 'cowboy', hatColor: 'felt', thing: GREEN },
  { side: -1, u: 0.41, off: 0.08, seed: 290, as: 'winter', topColor: 'wine', top: 'parka', hat: 'hood', scale: 0.62 },
  { side: -1, u: 0.55, off: 0.1, seed: 301, as: 'winter', topColor: 'riverBlue', top: 'parka', hat: 'toque', thing: 'bell' },
].map(({ thing, ...q }, i) => ({ ...q, glasses: false, carry: thing ? { foreR: thing === 'bell' ? bell : flag(thing, i) } : undefined }));
