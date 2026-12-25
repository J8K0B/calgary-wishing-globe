import { coyote, dome, flakes, hat, hatShade, mountains, poplar, range, ripples, skyline, spruce, tower, twinkle, walker } from './cuts.js';
import { H, M, Press, W } from './press.js';
import { makeRng } from '../../core/random.js';

// The fronts of the postcards from Calgary. Each is a few strong shapes in three to five inks, printed when somebody wants to see it:
//   picture('two-rivers', 900)  -> canvas, so many pixels wide
const { sin, cos, PI } = Math;
const L = M - 6,
  R = W - M + 6;
/** A row of points, uneven like the edge of a wood. */
const rough = (name, x0, x1, n, f) => {
  const r = makeRng(name);
  return range(n, (i, u) => [x0 + (x1 - x0) * u, f(u, r, i)]);
};

const PICTURES = {
  // ---- the Bow from the left, the Elbow from the right, and what lies between them
  'two-rivers'(s) {
    const HORIZON = 226;
    const bow = [[L, 268], [120, 262], [250, 286], [330, 330], [372, 388], [396, 452], [380, 530], [330, H]], // the bank between town and water
      bowLow = [[L, 330], [96, 334], [170, 366], [206, 424], [188, 496], [120, 560], [60, H]],
      elbow = [[R, 322], [790, 330], [690, 352], [610, 392], [560, 452], [566, 530], [610, H]],
      elbowTop = [[R, 286], [780, 292], [660, 312], [560, 346], [486, 396], [440, 452], [410, 500], [396, 452]]; // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, L, R, HORIZON + 30);
      p.away(() => p.disc(640, 172, 50).rays(640, 172, 62, 700, 30, { share: 0.46 }));
      p.ground([[L, 246], [200, 236], [450, 240], [700, 236], [R, 244]]);
      p.away(() => p.ribbon(bow, [[L, 330], [60, 331], [96, 334], [170, 366], [206, 424], [188, 496], [120, 560], [60, H]]).ribbon(elbowTop, [[R, 322], [790, 330], [690, 352], [610, 392], [560, 452], [566, 530], [610, H], [640, H]])); // prettier-ignore
    });
    s.print('denim', (p) => {
      mountains(
        p,
        [
          [120, 118, -40, 260],
          [330, 96, 200, 470],
          [520, 120, 420, 640],
          [780, 104, 640, 930],
          [30, 138, -60, 150],
          [224, 132, 110, 330],
          [430, 142, 330, 520],
          [690, 140, 590, 780],
          [868, 136, 780, 980],
        ],
        HORIZON + 16,
        { seed: 'two-rivers', line: 2.2 },
      );
    });
    // the water
    const water = (p) => {
      p.ribbon(bow, bowLow.concat([]));
      p.poly([...bow.slice(4), ...[[330, H], [610, H]], ...[...elbow].slice(4).reverse(), [500, 396], [440, 430]], 0); // prettier-ignore
      p.ribbon(elbowTop.slice(0, 6), elbow.slice(0, 6));
      p.poly([[372, 388], [440, 452], [560, 452], [610, H], [60, H], [188, 496], [206, 424]], 0); // prettier-ignore
    };
    s.print('ice', water);
    s.print('pine', (p) => {
      p.away(() => {});
      p.ground([[L, 250], [160, 238], [330, 244], [520, 236], [700, 244], [R, 236]], { foot: 262 }); // prettier-ignore
    });
    s.print('ink', (p) => {
      skyline(p, 60, 262, 96, 'all');
      p.away(() => skyline(p, 60, 262, 96, 'windows', { lit: 0.8, w: 1.5, h: 2 }));
    });
  },
};

const made = new Map();
/** Prints a front, or finds it among those that lie there already. */
export function picture(id, width = 900) {
  const key = `${id} ${width}`;
  if (made.has(key)) return made.get(key);
  const s = new Press(width, id);
  PICTURES[id]?.(s);
  if (made.size > 5) made.delete(made.keys().next().value);
  made.set(key, s.el);
  return s.el;
}
export const FRONTS = Object.keys(PICTURES);
export { sin, cos, PI, coyote, dome, flakes, hat, hatShade, poplar, ripples, spruce, tower, twinkle, walker };
