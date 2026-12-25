import { mixColor } from '../../../core/kit.js';
import { clamp, lerp } from '../../../core/random.js';

// A torch on its stake, its flame, and the one that is carried. Everything is made of a few lines: there are eighty-eight of them.
const { sin, cos, PI } = Math;
export const HIGH = 0.3; // the edge of the bowl
const WOOD = { kind: 'wood', color: 'board', grain: 'y', snow: 0.1 },
  BRASS = { kind: 'metal', color: 'brass', rough: 0.35, snow: 0.1 },
  IRON = { kind: 'metal', color: 'iron', rough: 0.5, snow: 0.25 };

export function stake(k) {
  const n = [5, 7, 12][k.d];
  k.cyl(0.0085, 0.0065, HIGH + 0.02, { at: [0, HIGH / 2 - 0.05, 0], seg: n, open: true, ...WOOD });
  k.lathe(
    k.d
      ? [[0.0085, HIGH - 0.046], [0.0125, HIGH - 0.04], [0.021, HIGH - 0.014], [0.0232, HIGH], [0.0212, HIGH], [0.0165, HIGH - 0.015], [0, HIGH - 0.018]] // prettier-ignore
      : [[0.0085, HIGH - 0.046], [0.023, HIGH], [0, HIGH - 0.012]], // prettier-ignore
    { seg: n, ...IRON, crease: 0.7 },
  );
  if (k.d) {
    // a blue band, a brass ring, and the snow it was driven into
    k.cyl(0.0088, 0.0082, 0.034, { at: [0, HIGH - 0.086, 0], seg: n, open: true, kind: 'paint', color: 'riverBlue', snow: 0.1 });
    k.lathe([[0.0085, HIGH - 0.056], [0.0115, HIGH - 0.053], [0.0115, HIGH - 0.048], [0.0085, HIGH - 0.045]], { seg: n, ...BRASS }); // prettier-ignore
  }
  k.ball(0.044, { at: [0, -0.004, 0], scale: [1, 0.52, 1], sub: k.d ? 2 : 1, kind: 'snow', color: 'snow', wob: k.d ? 0.004 : 0 });
  if (k.d < 2) return;
  // what one puts in: pitch and rope
  k.ball(0.0145, { at: [0, HIGH - 0.012, 0], scale: [1, 0.55, 1], sub: 1, kind: 'straw', color: 'leatherDark', snow: 0 });
  for (let i = 0; i < 4; i++) k.cyl(0.0016, 0.0016, 0.05, { at: [cos((i * PI) / 2) * 0.0185, HIGH - 0.026, sin((i * PI) / 2) * 0.0185], rot: [sin((i * PI) / 2) * 0.34, 0, -cos((i * PI) / 2) * 0.34], seg: 5, ...BRASS }); // prettier-ignore
}

const HOT = (y) =>
  y < 0.3
    ? mixColor('window', 'lantern', y / 0.3)
    : y < 0.62
      ? mixColor('lantern', 'amber', (y - 0.3) / 0.32)
      : mixColor('amber', 'ember', (y - 0.62) / 0.38);
/** A flame that stands on y = 0, high and round as a drop. */
function tongue(k, high, r, o = {}) {
  const line = [[0.34, 0], [0.86, 0.13], [1, 0.27], [0.86, 0.44], [0.56, 0.64], [0.26, 0.83], [0, 1]], // prettier-ignore
    seg = [5, 8, 13][k.d];
  k.lathe(
    line.filter((_, i) => k.d || i % 2 === 0).map(([a, y]) => [a * r, y * high]),
    {
      seg,
      kind: 'flame',
      color: 'amber',
      snow: 0,
      tint: (x, y) => HOT(clamp(y / high)),
      wind: (x, y) => clamp((y / high) * 0.62),
      crease: 3,
      ...o,
    },
  );
}
export function flame(k) {
  if (!k.d) return void tongue(k, 0.135, 0.028); // from afar only its light counts
  tongue(k, 0.118, 0.0192, { phase: 0.1 });
  tongue(k, 0.086, 0.0135, { at: [0.0075, -0.002, 0.005], rot: [0.12, 0, -0.17], phase: 0.5 });
  tongue(k, 0.064, 0.0115, { at: [-0.0085, -0.002, -0.004], rot: [-0.1, 0, 0.2], phase: 0.8 });
}

/** The one that is carried, in the right hand of somebody whose arm hangs down: it points forward and a little to the ground, so that it stands upright in a bent arm. */
const TILT = PI / 3;
export const TIP = [-0.068, 0.178 - cos(TILT) * 0.128, 0.004 + sin(TILT) * 0.128]; // where its flame has its foot
export function carried(k, b) {
  const at = (u) => [-0.068, 0.178 - cos(TILT) * u, 0.004 + sin(TILT) * u],
    seg = [6, 8, 13][k.d],
    rod = (from, to, r0, r1, o) => k.tube([at(from), at(to)], (t) => lerp(r0, r1, t), { straight: true, steps: 1, seg, snow: 0, ...o, ...b }); // prettier-ignore
  rod(-0.062, 0.086, 0.0062, 0.0092, { kind: 'wood', color: 'board' });
  rod(0.078, 0.092, 0.0125, 0.0125, { kind: 'metal', color: 'brass', rough: 0.3 });
  rod(0.092, 0.13, 0.0105, 0.0198, { kind: 'metal', color: 'silver', rough: 0.3 });
  if (k.d) rod(-0.066, -0.058, 0.0085, 0.0085, { kind: 'metal', color: 'brass', rough: 0.3 });
  k.at(at(0.126), [PI - TILT, 0, 0], () => {
    tongue(k, 0.105, 0.0215, b);
    if (k.d) tongue(k, 0.076, 0.0145, { at: [0.0075, 0, 0.004], rot: [0.1, 0, -0.18], phase: 0.6, ...b });
  });
}

/** What a white suit needs so that one sees it is one: a band across the chest, and a stripe down each leg. */
const band = (k, b) => {
  const round = (y, r, high, color) => k.cyl(r, r, high, { at: [0, y, 0], scale: [1.16, 1, 0.85], seg: [12, 17, 17][k.d], open: true, kind: 'cloth', color, snow: 0, ...b }); // prettier-ignore
  round(0.267, 0.0456, 0.022, 'signal');
  if (k.d) round(0.249, 0.0447, 0.005, 'turquoise');
};
const stripe = (s, y0, y1, r0, r1) => (k, b) =>
  k.tube([[s * (0.0255 + r0), y0, 0.001], [s * (0.0255 + r1), y1, 0.001]], 0.0036, { straight: true, steps: 1, seg: 5, kind: 'cloth', color: 'signal', snow: 0, ...b }); // prettier-ignore
export const SUIT = {
  foreR: carried,
  chest: band,
  legL: stripe(1, 0.188, 0.098, 0.0216, 0.0152),
  legR: stripe(-1, 0.188, 0.098, 0.0216, 0.0152),
  shinL: stripe(1, 0.104, 0.046, 0.0155, 0.0138),
  shinR: stripe(-1, 0.104, 0.046, 0.0155, 0.0138),
};
