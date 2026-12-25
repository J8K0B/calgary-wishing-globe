import { STROLL, coyote, dome, figure, massif, range, skyline, tower, wood } from './cuts.js';
import { H, M, W } from './press.js';
import { makeRng } from '../../core/random.js';

// The fronts of the cards that tell a story. The first six show places and live in pictures.js, which prints these as well. Two of them are made for one
// person: they get { name, year }, whose brick it is and which year begins.
const { sin, cos, PI } = Math;
const L = M - 6,
  R = W - M + 6;

/** A white hat from the front, as good hats are: a dent on top, a dimple on either side, and the brim rolled up. (x, y): the middle of the brim, w its width. */
function hat(p, x, y, w, part, { turn = 0 } = {}) {
  p.at(x, y, () => HAT[part](p), { k: w, turn });
}
const CROWN = [[-0.2, 0.02], [-0.205, -0.16], [-0.18, -0.31], [-0.115, -0.375], [-0.05, -0.355], [0.0, -0.325], [0.05, -0.355], [0.115, -0.375], [0.18, -0.31], [0.205, -0.16], [0.2, 0.02]], // prettier-ignore
  BRIM = [[-0.5, -0.17], [-0.455, -0.075], [-0.34, -0.012], [-0.2, 0.0], [0.2, 0.0], [0.34, -0.012], [0.455, -0.075], [0.5, -0.17], [0.462, -0.01], [0.34, 0.085], [0.16, 0.128], [0, 0.138], [-0.16, 0.128], [-0.34, 0.085], [-0.462, -0.01]]; // prettier-ignore
const HAT = {
  all: (p) => p.blob([...CROWN, [0, 0.06]]).blob(BRIM),
  band: (p) => p.ribbon([[-0.206, -0.085], [0, -0.052], [0.206, -0.085]], [[-0.203, -0.006], [0, 0.034], [0.203, -0.006]]), // prettier-ignore
  shade(p) {
    p.blob([[0.115, -0.372], [0.18, -0.31], [0.205, -0.16], [0.202, -0.09], [0.13, -0.07], [0.135, -0.2]]); // prettier-ignore
    p.furrow(-0.11, -0.345, -0.055, -0.2, 0.018, 0.02)
      .furrow(0.0, -0.32, 0.005, -0.235, 0.014)
      .furrow(0.1, -0.345, 0.05, -0.2, 0.018, -0.02);
    p.blob([[-0.44, 0.0], [-0.3, 0.056], [-0.1, 0.086], [0.12, 0.084], [0.32, 0.052], [0.455, -0.016], [0.34, 0.085], [0.16, 0.128], [0, 0.138], [-0.16, 0.128], [-0.34, 0.085]]); // prettier-ignore
  },
};
/** A brown trout, len long, its nose to the right. */
function trout(p, x, y, len, part, { turn = 0, flip = false } = {}) {
  p.at(x, y, () => TROUT[part](p), { k: len, turn, flip });
}
const BACK = [[0.5, -0.005], [0.44, -0.055], [0.33, -0.092], [0.15, -0.12], [-0.02, -0.116], [-0.2, -0.084], [-0.32, -0.052], [-0.4, -0.042]], // prettier-ignore
  BELLY = [[-0.4, 0.04], [-0.3, 0.056], [-0.15, 0.098], [0.05, 0.12], [0.22, 0.11], [0.36, 0.078], [0.46, 0.036]]; // prettier-ignore
const TROUT = {
  all(p) {
    p.blob([...BACK, ...BELLY]);
    p.blob([[-0.38, -0.04], [-0.44, -0.075], [-0.5, -0.115], [-0.482, -0.02], [-0.485, 0.03], [-0.5, 0.11], [-0.44, 0.08], [-0.38, 0.04]]); // prettier-ignore
    p.blob([
      [0.08, -0.11],
      [0.02, -0.185],
      [-0.06, -0.19],
      [-0.085, -0.17],
      [-0.1, -0.1],
    ]);
    p.blob([
      [-0.26, -0.066],
      [-0.315, -0.105],
      [-0.34, -0.092],
      [-0.315, -0.05],
    ]);
    p.blob([[0.0, 0.11], [-0.07, 0.178], [-0.1, 0.165], [-0.08, 0.1]]).blob([[-0.2, 0.078], [-0.265, 0.148], [-0.3, 0.13], [-0.285, 0.055]]); // prettier-ignore
  },
  belly: (p) => p.ribbon([[-0.4, 0.012], [-0.15, 0.04], [0.1, 0.05], [0.3, 0.035], [0.47, 0.012]], [[-0.4, 0.05], [-0.15, 0.11], [0.05, 0.13], [0.3, 0.1], [0.47, 0.03]]), // prettier-ignore
  lines(p) {
    p.furrow(0.47, 0.012, 0.37, 0.038, 0.008, -0.004)
      .furrow(0.31, -0.078, 0.29, 0.07, 0.011, 0.014)
      .furrow(0.335, -0.05, 0.322, 0.04, 0.006, 0.01);
    p.disc(0.398, -0.026, 0.019, 0.018);
    p.furrow(0.27, -0.01, -0.39, -0.004, 0.0055, 0.003);
    for (const u of [0, 1, 2, 3]) p.furrow(0.045 - u * 0.036, -0.12, 0.0 - u * 0.026, -0.175, 0.006);
    for (const u of [-2, -1, 0, 1, 2]) p.furrow(-0.405, u * 0.016, -0.476, u * 0.036, 0.006);
    p.blob([
      [0.255, 0.06],
      [0.15, 0.13],
      [0.125, 0.115],
      [0.2, 0.052],
    ]);
    const r = makeRng('spots');
    for (let i = 0; i < 74; i++) {
      const u = r.range(-0.36, 0.34),
        v = r.range(-0.1, 0.028);
      if (v < -0.108 + 0.5 * u * u + (u < -0.1 ? (-0.1 - u) * 0.12 : 0)) continue;
      p.disc(u, v, r.range(0.0045, 0.0095));
    }
  },
  /** The red spots of the family. */
  red(p) {
    for (const [u, v] of [[0.22, 0.012], [0.13, 0.026], [0.05, 0.004], [-0.03, 0.03], [-0.11, 0.006], [-0.19, 0.022], [-0.27, 0.004]]) p.disc(u, v, 0.012); // prettier-ignore
  },
  halo(p) {
    for (const [u, v] of [[0.22, 0.012], [0.13, 0.026], [0.05, 0.004], [-0.03, 0.03], [-0.11, 0.006], [-0.19, 0.022], [-0.27, 0.004]]) p.disc(u, v, 0.02); // prettier-ignore
  },
};

/** The magpie, h high from the feet to the top of the head, chest out. */
function magpie(p, x, y, h, part, o = {}) {
  p.at(x, y, () => MAGPIE[part](p, o), { k: h });
}
const MAGPIE = {
  all: (p) =>
    p
      .blob([[0.26, -0.935], [0.18, -0.985], [0.08, -0.955], [0.03, -0.86], [-0.06, -0.72], [-0.17, -0.54], [-0.2, -0.36], [-0.12, -0.25], [0.04, -0.215], [0.2, -0.29], [0.3, -0.45], [0.33, -0.62], [0.3, -0.76], [0.3, -0.86]]) // prettier-ignore
      .poly([[-0.12, -0.52], [-0.4, -0.25], [-0.84, 0.13], [-0.885, 0.19], [-0.83, 0.2], [-0.76, 0.155], [-0.3, -0.13], [-0.08, -0.26]], 0) // prettier-ignore
      .poly([[0.27, -0.925], [0.36, -0.925], [0.445, -0.875], [0.37, -0.868], [0.29, -0.845]], 0), // prettier-ignore
  white(p) {
    p.blob([[0.265, -0.5], [0.24, -0.37], [0.14, -0.27], [0.0, -0.235], [-0.115, -0.265], [-0.09, -0.35], [0.05, -0.41], [0.17, -0.5]]); // prettier-ignore
    p.blob([
      [0.075, -0.7],
      [-0.04, -0.655],
      [-0.135, -0.52],
      [-0.05, -0.5],
      [0.06, -0.57],
    ]);
  },
  blue(p) {
    p.blob([
      [0.03, -0.5],
      [-0.1, -0.44],
      [-0.28, -0.3],
      [-0.37, -0.2],
      [-0.24, -0.245],
      [-0.04, -0.345],
      [0.06, -0.43],
    ]);
    p.poly(
      [
        [-0.39, -0.19],
        [-0.79, 0.135],
        [-0.76, 0.14],
        [-0.34, -0.155],
      ],
      0,
    );
  },
  feathers(p) {
    for (let i = 0; i < 4; i++) p.furrow(0.02 - i * 0.03, -0.47 + i * 0.03, -0.31 + i * 0.045, -0.235 + i * 0.002, 0.009, 0.008);
  },
  eye: (p) => p.disc(0.232, -0.892, 0.013),
  legs(p) {
    for (const [a, b] of [[0.075, 0.06], [-0.015, -0.03]]) p.bar(a, -0.25, b, -0.012, 0.022, 0.016).furrow(b - 0.055, 0, b + 0.085, 0.002, 0.026).furrow(b, -0.012, b + 0.075, -0.01, 0.016); // prettier-ignore
  },
};

/** Somebody with horns, from about seventy-five million years ago, len long, looking to the right. */
function horned(p, x, y, len, part, { flip = false } = {}) {
  p.at(x, y, () => HORNED[part](p), { k: len, flip });
}
const FRILL = [[0.13, -0.24], [0.075, -0.33], [0.055, -0.42], [0.085, -0.5], [0.15, -0.545], [0.215, -0.53], [0.262, -0.475], [0.285, -0.4], [0.292, -0.33], [0.24, -0.22]]; // prettier-ignore
const HORNED = {
  far(p) {
    p.poly([[-0.1, -0.2], [-0.085, -0.09], [-0.11, 0], [-0.03, 0], [-0.015, -0.1], [0.0, -0.2]], 0); // prettier-ignore
    p.poly(
      [
        [0.13, -0.2],
        [0.17, -0.09],
        [0.165, 0],
        [0.24, 0],
        [0.235, -0.1],
        [0.22, -0.2],
      ],
      0,
    );
  },
  all(p) {
    p.blob([[-0.52, -0.105], [-0.42, -0.19], [-0.32, -0.275], [-0.2, -0.335], [-0.06, -0.35], [0.08, -0.34], [0.19, -0.33], [0.2, -0.19], [0.12, -0.125], [-0.04, -0.105], [-0.17, -0.13], [-0.27, -0.2], [-0.38, -0.155]]); // prettier-ignore
    p.poly([[-0.29, -0.26], [-0.285, -0.17], [-0.235, -0.1], [-0.255, -0.03], [-0.262, 0], [-0.155, 0], [-0.15, -0.06], [-0.11, -0.13], [-0.09, -0.22]], 0); // prettier-ignore
    p.poly([[0.02, -0.24], [0.03, -0.12], [0.022, -0.03], [0.01, 0], [0.115, 0], [0.12, -0.07], [0.165, -0.15], [0.17, -0.24]], 0); // prettier-ignore
    p.blob(FRILL);
    // the edge of the frill, and two hooks that nobody ever explained
    for (const [a, b] of [[0.062, -0.35], [0.05, -0.43], [0.085, -0.507], [0.262, -0.48], [0.29, -0.405]]) p.disc(a, b, 0.021, 0.024); // prettier-ignore
    for (const [a, b, k] of [[0.112, -0.53, 1], [0.196, -0.528, 0.86]]) p.at(a, b, () => p.blob([[-0.02, 0.02], [-0.014, -0.05], [0.022, -0.1], [0.082, -0.112], [0.118, -0.078], [0.12, -0.03], [0.094, -0.062], [0.058, -0.066], [0.032, -0.036], [0.026, 0.02]]), { k }); // prettier-ignore
    // the face
    p.poly([[0.2, -0.36], [0.29, -0.36], [0.345, -0.335], [0.37, -0.365], [0.402, -0.43], [0.455, -0.5], [0.442, -0.4], [0.425, -0.31], [0.465, -0.265], [0.482, -0.205], [0.47, -0.165], [0.43, -0.155], [0.34, -0.15], [0.27, -0.155], [0.2, -0.2]], 0); // prettier-ignore
  },
  shade(p) {
    p.blob([[-0.5, -0.11], [-0.38, -0.175], [-0.28, -0.215], [-0.18, -0.16], [-0.04, -0.14], [0.08, -0.15], [0.02, -0.11], [-0.1, -0.1], [-0.2, -0.13], [-0.28, -0.195], [-0.38, -0.15]]); // prettier-ignore
    p.poly([[-0.255, -0.03], [-0.262, 0], [-0.155, 0], [-0.152, -0.03], [-0.2, -0.018]], 0).poly([[0.022, -0.03], [0.01, 0], [0.115, 0], [0.118, -0.03], [0.07, -0.018]], 0); // prettier-ignore
    p.blob([
      [0.24, -0.2],
      [0.33, -0.175],
      [0.45, -0.175],
      [0.43, -0.155],
      [0.3, -0.148],
    ]);
    p.poly(
      [
        [0.19, -0.23],
        [0.235, -0.3],
        [0.285, -0.36],
        [0.27, -0.27],
        [0.235, -0.19],
      ],
      0,
    );
  },
  lines(p) {
    p.disc(0.325, -0.283, 0.0125).furrow(0.295, -0.312, 0.35, -0.302, 0.007, -0.004);
    p.disc(0.448, -0.252, 0.007).furrow(0.475, -0.2, 0.34, -0.19, 0.007, -0.006);
    // the two windows in the frill, and folds
    p.furrow(0.12, -0.35, 0.125, -0.49, 0.014, -0.008).furrow(0.215, -0.38, 0.195, -0.49, 0.014, 0.008);
    for (const [a, b, c, d, w] of [[-0.24, -0.3, -0.27, -0.19, 0.008], [-0.21, -0.31, -0.225, -0.21, 0.006], [0.0, -0.31, 0.005, -0.21, 0.007], [0.03, -0.3, 0.05, -0.2, 0.006], [-0.46, -0.145, -0.44, -0.125, 0.005], [-0.42, -0.17, -0.395, -0.15, 0.005], [-0.38, -0.205, -0.35, -0.175, 0.005]]) p.furrow(a, b, c, d, w, 0.006); // prettier-ignore
    p.furrow(0.4, -0.42, 0.425, -0.37, 0.005).furrow(0.392, -0.395, 0.42, -0.345, 0.005);
    for (const x of [-0.24, -0.21, -0.18, 0.035, 0.065, 0.095]) p.furrow(x, -0.022, x + 0.002, -0.002, 0.007);
  },
};

/** One of the wind's own mills. (x, y): its foot, h how high the hub is, a: how its blades stand. */
function mill(p, x, y, h, a, { blade = 0.62, w = 1 } = {}) {
  const top = y - h;
  p.poly([[x - 0.021 * h * w, y], [x - 0.011 * h * w, top], [x + 0.011 * h * w, top], [x + 0.021 * h * w, y]], 0); // prettier-ignore
  for (let i = 0; i < 3; i++)
    p.at(x, top, () => p.poly([[-0.013 * w, 0], [-0.024 * w, -0.14 * blade], [-0.011 * w, -0.6 * blade], [-0.002, -blade], [0.006, -blade], [0.014 * w, 0]], 0), { k: h, turn: a + (i * PI * 2) / 3 }); // prettier-ignore
  p.disc(x, top, 0.026 * h * w);
}

/** A rocket at its best moment: r wide, in one ink. */
function burst(p, x, y, r, n, { inner = 0.18, w = 3, seed = 'burst' } = {}) {
  const q = makeRng(`${seed}${x}`);
  for (let i = 0; i < n; i++) {
    const a = ((i + q.range(-0.2, 0.2)) / n) * PI * 2,
      far = r * q.range(0.8, 1.04),
      fall = r * 0.07;
    p.furrow(
      x + cos(a) * r * inner,
      y + sin(a) * r * inner,
      x + cos(a) * far * 0.86,
      y + sin(a) * far * 0.86 + fall * 0.6,
      w,
      cos(a) * 0.05,
    );
    p.disc(x + cos(a) * far, y + sin(a) * far + fall, w * 0.72);
  }
}

// ---- the train, seen from the side: it goes to the left. Units: one is its height.
const CAR = 3.1;
const TRAIN = {
  all: (p, n) => {
    const b = n * CAR;
    p.poly([[0.1, -0.12], [0.02, -0.3], [0.1, -0.62], [0.32, -0.96], [0.5, -1], [b, -1], [b, -0.12]], 0); // prettier-ignore
  },
  windows(p, n) {
    p.poly(
      [
        [0.075, -0.45],
        [0.145, -0.66],
        [0.33, -0.9],
        [0.46, -0.9],
        [0.46, -0.45],
      ],
      0,
    );
    for (let c = 0; c < n; c++)
      for (let i = 0; i < 5; i++) {
        const x = c * CAR + 0.62 + i * 0.47;
        if (i === 1 || i === 3)
          p.poly([[x, -0.86], [x + 0.175, -0.86], [x + 0.175, -0.2], [x, -0.2]], 0).poly([[x + 0.2, -0.86], [x + 0.375, -0.86], [x + 0.375, -0.2], [x + 0.2, -0.2]], 0); // prettier-ignore
        else
          p.poly(
            [
              [x, -0.84],
              [x + 0.39, -0.84],
              [x + 0.39, -0.46],
              [x, -0.46],
            ],
            0,
          );
      }
  },
  red: (p, n) => p.poly([[0.03, -0.34], [0.045, -0.4], [n * CAR, -0.4], [n * CAR, -0.24], [0.045, -0.24]], 0), // prettier-ignore
  under(p, n) {
    for (let c = 0; c < n; c++) {
      p.box(c * CAR + 0.26, -0.14, CAR - 0.5, 0.075);
      for (const x of [0.62, 0.94, 2.28, 2.6]) p.disc(c * CAR + x, -0.05, 0.085);
      if (c) p.box(c * CAR - 0.05, -0.97, 0.07, 0.85);
    }
  },
};
const train = (p, x, y, h, n, part) => p.at(x, y, () => TRAIN[part](p, n), { k: h });

/** These are printed for one person. */
export const PERSONAL = new Set(['bricks', 'new-year']);
export const STORIES = {
  // ---- a mountain that can be eaten, and the wagon it came from
  pancakes(s) {
    const X = 520,
      FOOT = 508,
      CAKES = [[2, 206], [-10, 214], [12, 204], [-4, 210], [8, 198]], // prettier-ignore
      HIGH = 41,
      top = (i) => FOOT - (i + 1) * HIGH,
      disc = (p, i, k = 1, dy = 0) => p.disc(X + CAKES[i][0], top(i) + dy, CAKES[i][1] * k, 30 * k),
      stack = (p) => {
        CAKES.forEach(([dx, a], i) => {
          p.disc(X + dx, top(i) + HIGH, a, 30).disc(X + dx, top(i), a, 30);
          p.box(X + dx - a - 1.5, top(i) + 5, a * 2 + 3, HIGH - 10);
        });
      },
      butter = (p) => p.poly([[X - 38, top(4) - 34], [X + 30, top(4) - 40], [X + 52, top(4) - 22], [X + 50, top(4) + 2], [X - 16, top(4) + 10], [X - 38, top(4) - 6]], 0), // prettier-ignore
      syrup = (p) => {
        const y = top(4);
        p.blob([[X - 142, y - 2], [X - 96, y - 19], [X, y - 21], [X + 104, y - 18], [X + 150, y - 2], [X + 140, y + 15], [X + 60, y + 24], [X - 40, y + 25], [X - 120, y + 16]]); // prettier-ignore
        for (const [dx, long, w] of [[-112, 74, 15], [-58, 128, 17], [22, 92, 16], [74, 156, 18], [128, 62, 14]]) { // prettier-ignore
          const a = X + dx,
            b = y + 20 - (dx * dx) / 1900;
          p.ribbon([[a - w * 1.25, b - 8], [a - w * 0.62, b + 14], [a - w * 0.5, b + long * 0.7], [a - w * 0.72, b + long]], [[a + w * 1.25, b - 8], [a + w * 0.62, b + 14], [a + w * 0.5, b + long * 0.7], [a + w * 0.72, b + long]]).disc(a, b + long, w * 0.74); // prettier-ignore
        }
      },
      land = [[L, 494], [200, 484], [450, 488], [700, 482], [R, 492]],
      canvas = (p) => p.blob([[70, 452], [62, 418], [74, 384], [104, 372], [150, 379], [198, 370], [230, 382], [242, 416], [236, 452], [150, 458]]); // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, L, R, 490);
      p.away(() => {
        p.rays(X, 330, 40, 900, 30, { share: 0.44 });
        p.type('HOTCAKES', 450, 146, 142, { wide: 800, gap: 6 });
        p.ground(land);
        stack(p);
        butter(p);
        canvas(p);
        // steam
        for (const [dx, k] of [[-70, 1], [0, 1.15], [76, 0.95]]) p.at(X + dx, 262, () => p.ribbon([[-4, 0], [-20, -26], [2, -54], [-10, -84]], [[4, 0], [-8, -26], [14, -54], [-9, -84]]), { k: k * 0.95 }); // prettier-ignore
      });
      butter(p);
    });
    s.print('sand', (p) => {
      stack(p);
      p.away(() => butter(p));
    });
    s.print('pine', (p) => {
      p.ground(land);
      p.away(() => stack(p));
      // the grass comes up in front of the lowest one
      for (let i = 0; i < 90; i++) {
        const x = p.r.range(X - 206, X + 206),
          u = (x - X) / 206,
          y = FOOT + 30 * Math.sqrt(1 - u * u);
        p.furrow(x, y + 5, x + p.r.range(-6, 6), y - p.r.range(5, 14), 3);
      }
      p.ribbon(range(21, (_, u) => [X - 208 + 416 * u, FOOT + 30 * Math.sqrt(1 - (2 * u - 1) ** 2)]), range(21, (_, u) => [X - 208 + 416 * u, 580])); // prettier-ignore
      p.away(() => {
        for (const x of [130, 220, 270, 760, 830]) p.chatter(x - 90, 506, 150, 66, { n: 9, long: [30, 110], thick: [1.4, 3] });
        p.type('1923', X, 571, 40, { gap: 9 })
          .star(X - 88, 557, 5, 12, 5.2)
          .star(X + 88, 557, 5, 12, 5.2);
      });
    });
    s.print('rust', (p) => {
      // each one is brown where it lay on the iron, and pale round the edge
      CAKES.forEach(([dx, a], i) => {
        const rim = (y, k) => range(25, (_, u) => [X + dx - a * k + a * 2 * k * u, y + 30 * k * Math.sqrt(1 - (2 * u - 1) ** 2)]);
        p.ribbon(rim(top(i) + 2, 1), rim(top(i) + 14, 1.0));
        p.ribbon(rim(top(i) + HIGH - 8, 1), rim(top(i) + HIGH, 1));
      });
      p.away(() => disc(p, 4));
      disc(p, 4, 0.93, 0);
      p.away(() => {
        for (let i = 0; i < 26; i++) {
          const a = p.r.range(0, PI * 2),
            k = Math.sqrt(p.r()) * 0.86;
          p.disc(X + 8 + cos(a) * k * 190, top(4) + sin(a) * k * 28, p.r.range(1.5, 4), p.r.range(0.8, 1.8));
        }
        butter(p);
      });
      syrup(p);
    });
    s.print('red', (p) => {
      p.type('HOTCAKES', 450, 146, 142, { wide: 800, gap: 6 });
      p.poly(
        [
          [72, 450],
          [240, 448],
          [236, 480],
          [78, 482],
        ],
        0.5,
      );
      syrup(p);
      p.away(() => {
        p.furrow(X - 98, top(4) - 8, X - 46, top(4) - 13, 5).furrow(X + 78, top(4) + 40, X + 78, top(4) + 130, 4).furrow(X - 54, top(4) + 40, X - 54, top(4) + 108, 3.6).furrow(X + 86, top(4) - 10, X + 122, top(4) - 5, 4); // prettier-ignore
        butter(p);
        p.furrow(84, 462, 226, 460, 3);
      });
    });
    s.print('ink', (p) => {
      // the wagon, its hoops, its stove
      const wheel = (x, y, r) => {
        p.line(
          range(24, (i) => [x + cos((i / 24) * PI * 2) * r, y + sin((i / 24) * PI * 2) * r]),
          5,
          { closed: true },
        );
        for (let i = 0; i < 8; i++) p.bar(x, y, x + cos((i / 8) * PI * 2 + 0.2) * r, y + sin((i / 8) * PI * 2 + 0.2) * r, 2.4);
        p.disc(x, y, 5);
      };
      p.line([[70, 452], [62, 418], [74, 384], [104, 372], [150, 379], [198, 370], [230, 382], [242, 416], [236, 452]], 3); // prettier-ignore
      for (const [a, b, c] of [[104, 372, 112], [150, 379, 152], [198, 370, 192]]) p.line([[a, b], [a - (150 - a) * 0.08, 414], [c, 450]], 1.8); // prettier-ignore
      wheel(104, 488, 27);
      wheel(212, 484, 31);
      p.box(258, 476, 42, 24).bar(264, 498, 260, 516, 4).bar(294, 498, 297, 516, 4).bar(266, 478, 265, 436, 7).poly([[257, 437], [273, 437], [265, 427]], 0); // prettier-ignore
      p.furrow(252, 475, 308, 475, 4);
      // the cook, who has just thrown one
      figure(p, 344, 520, 104, { hand: [-0.26, 0.62], elbow: [-0.14, 0.58], hand2: [-0.02, 0.45], elbow2: [0.13, 0.52], foot: [0.09, 0], foot2: [-0.09, 0] }, { wear: 'hat' }); // prettier-ignore
      p.bar(320, 455, 306, 451, 3.4).disc(296, 449, 14, 4);
      p.at(304, 392, () => p.disc(0, 0, 15, 5), { turn: -0.35 });
      p.furrow(294, 408, 291, 432, 2, 1.4).furrow(312, 402, 305, 430, 2, -1.4);
      // and everybody else
      const queue = [[420, 96, 'skirt', 1], [474, 62, 'toque', 1.15], [528, 104, 'hat', 1.1], [586, 98, '', 1], [640, 92, 'skirt', 1.1], [694, 108, 'hat', 1], [742, 66, '', 1.2], [792, 100, 'coat', 1]]; // prettier-ignore
      for (const [x, h, wear, stout] of queue) {
        figure(p, x, 526, h, { ...STROLL, hand: [0.24, 0.6], elbow: [0.12, 0.56], hand2: [0.2, 0.58], elbow2: [0.02, 0.54] }, { flip: true, wear, stout }); // prettier-ignore
        p.furrow(x - h * 0.38, 526 - h * 0.615, x - h * 0.16, 526 - h * 0.615, 4);
      }
      coyote(p, 838, 528, 56, { side: -1 });
    });
  },

  // ---- a town that takes its hat off to nobody, because then it would have to stand there without one
  'white-hat'(s) {
    const CITY = [74, 440, 226],
      k = CITY[2] / 100,
      // [x, y, width, tilt]: on the houses, on the Tower, on the Dome
      HATS = [[8, 86, 32, -0.1], [25.5, 70, 27, 0.12], [43.5, 50, 24, -0.08], [62, 75, 32, 0.06], [82, 71, 31, -0.12], [131, 62, 42, 0.05], [152.5, 46, 28, -0.1], [172, 84, 36, 0.14], [192, 56, 28, -0.06], [213, 86, 36, 0.05], [236.5, 100, 38, -0.09], [257.5, 44, 26, 0.1], [290, 95, 76, 0.05], [325, 40, 28, -0.12]].map(([x, y, w, t]) => [CITY[0] + x * k, CITY[1] - y * k + 2, w * k, t]), // prettier-ignore
      T = [306, 440, 268],
      D = [450, 506, 330],
      DOMES = [450, 446, 232, -0.07],
      air = [[92, 196, 62, 0.5], [846, 222, 58, -0.45], [440, 192, 54, 0.35], [534, 186, 44, -0.5]], // prettier-ignore
      crowd = [[66, 524, 120, 0.05], [182, 534, 134, -0.06], [300, 522, 114, 0.04], [598, 524, 124, 0.06], [722, 534, 132, -0.05], [838, 522, 118, 0.05]], // prettier-ignore
      wolf = [450, 566],
      hats = (p, part) => {
        for (const [x, y, w, turn] of HATS) hat(p, x, y, w, part, { turn });
        for (const [x, y, w, turn] of air) hat(p, x, y, w, part, { turn });
        hat(p, T[0], T[1] - T[2] * 0.86, 74, part, { turn: 0.08 });
      },
      near = (p, part) => {
        for (const [x, y, w, turn] of crowd) hat(p, x, y, w, part, { turn });
        hat(p, wolf[0], wolf[1] - 72, 92, part, { turn: -0.1 });
      },
      people = (p) => {
        for (const [x, y, w] of crowd) p.blob([[x - w * 0.5, 640], [x - w * 0.45, y + w * 0.4], [x - w * 0.2, y + w * 0.27], [x - w * 0.15, y + w * 0.1], [x + w * 0.15, y + w * 0.1], [x + w * 0.2, y + w * 0.27], [x + w * 0.45, y + w * 0.4], [x + w * 0.5, 640]]); // prettier-ignore
        coyote(p, wolf[0], wolf[1] + 34, 124);
      };
    s.print('gold', (p) => {
      p.box(L, L, R, 450);
      p.away(() => {
        p.rays(450, 420, 60, 900, 40, { share: 0.42 });
        p.type('HATS ON', 450, 142, 142, { gap: 12 });
        skyline(p, ...CITY, 'all');
      });
      skyline(p, ...CITY, 'windows', { lit: 0.7 });
      p.away(() => {
        p.ground([[L, 440], [140, 446], [450, 442], [760, 446], [R, 440]]); // prettier-ignore
        hats(p, 'all');
        tower(p, ...T, 'all');
        dome(p, ...D, 'all');
        hat(p, ...DOMES.slice(0, 3), 'all', { turn: DOMES[3] });
      });
    });
    s.print('sand', (p) => {
      dome(p, ...D, 'wall');
      tower(p, ...T, 'shaft');
      p.away(() => {
        hat(p, ...DOMES.slice(0, 3), 'all', { turn: DOMES[3] });
        near(p, 'all');
      });
    });
    s.print('ice', (p) => {
      hats(p, 'shade');
      p.away(() => {
        dome(p, ...D, 'all');
        hat(p, ...DOMES.slice(0, 3), 'all', { turn: DOMES[3] });
      });
      hat(p, ...DOMES.slice(0, 3), 'shade', { turn: DOMES[3] });
      p.away(() => near(p, 'all'));
      near(p, 'shade');
    });
    s.print('denim', (p) => {
      skyline(p, ...CITY, 'all');
      p.away(() => {
        skyline(p, ...CITY, 'windows', { lit: 0.7 });
        hats(p, 'all');
        tower(p, ...T, 'all');
      });
      tower(p, ...T, 'cup');
      p.away(() => {
        dome(p, ...D, 'all');
        hat(p, ...DOMES.slice(0, 3), 'all', { turn: DOMES[3] });
        near(p, 'all');
      });
      p.ground([[L, 440], [140, 446], [450, 442], [760, 446], [R, 440]]); // prettier-ignore
      p.away(() => {
        dome(p, ...D, 'all');
        hat(p, ...DOMES.slice(0, 3), 'all', { turn: DOMES[3] });
        near(p, 'all');
        people(p);
        p.chatter(L, 452, W, 100, { n: 34, long: [40, 150], thick: [1.4, 3] });
      });
    });
    s.print('red', (p) => {
      p.type('HATS ON', 450, 142, 142, { gap: 12 });
      hats(p, 'band');
      tower(p, ...T, 'panels');
      dome(p, ...D, 'band');
      p.away(() => hat(p, ...DOMES.slice(0, 3), 'all', { turn: DOMES[3] }));
      hat(p, ...DOMES.slice(0, 3), 'band', { turn: DOMES[3] });
      p.away(() => near(p, 'all'));
      near(p, 'band');
    });
    s.print('ink', (p) => {
      dome(p, ...D, 'joints', { w: 1.3 });
      dome(p, ...D, 'windows');
      dome(p, ...D, 'doors');
      p.away(() => hat(p, ...DOMES.slice(0, 3), 'all', { turn: DOMES[3] }));
      people(p);
      p.away(() => near(p, 'all'));
      // their ears did not fit under it
      p.at(wolf[0], wolf[1] + 34, () => p.poly([[-0.125, -0.72], [-0.19, -1.06], [-0.06, -0.83]], 0).poly([[0.125, -0.72], [0.19, -1.06], [0.06, -0.83]], 0), { k: 124 }); // prettier-ignore
    });
  },

  // ---- a truck that stays where it is, and 45,000 who do not
  trout(s) {
    const WATER = 306,
      alps = massif([[70, 176, -60, 210], [214, 142, 90, 360], [380, 188, 270, 500], [486, 206, 400, 600]], 290, { seed: 'trout' }), // prettier-ignore
      bank = [
        [500, 330],
        [520, 292],
        [560, 276],
        [700, 270],
        [R, 262],
        [R, 330],
        [760, 352],
        [600, 350],
      ],
      BIG = [330, 442, 540, { turn: -0.05, flip: true }],
      OTHERS = [[716, 420, 210, { turn: 0.12 }], [690, 512, 250, { turn: -0.04, flip: true }], [120, 356, 128, { turn: 0.1, flip: true }], [420, 344, 92, { turn: 0.5 }], [560, 372, 118, { turn: 0.24, flip: true }], [806, 356, 100, { turn: -0.1 }]], // prettier-ignore
      FALL = [[512, 246, 40, 0.1], [488, 262, 44, 0.75], [466, 288, 46, 1.15], [532, 238, 34, -0.3], [450, 258, 38, 1.5], [476, 236, 32, 0.5]], // prettier-ignore
      roadside = (p) => wood(p, [[812, 276], [R, 266]], 58, { seed: 'by the road' }), // prettier-ignore
      all = (p) => {
        trout(p, ...BIG.slice(0, 3), 'all', BIG[3]);
        for (const q of OTHERS) trout(p, ...q.slice(0, 3), 'all', q[3]);
      };
    s.print('gold', (p) => {
      p.box(L, L, R, WATER - L);
      p.away(() => {
        p.disc(424, 178, 36);
        p.chatter(L, 30, W, 170, { n: 34, long: [100, 300], thick: [2, 5] });
        p.type('LET THEM GO', 450, 118, 104, { gap: 8 });
        alps.all(p);
      });
      p.away(() => {
        p.blob(bank);
        roadside(p);
      });
      all(p);
      p.away(() => {
        trout(p, ...BIG.slice(0, 3), 'belly', BIG[3]);
        for (const q of OTHERS) trout(p, ...q.slice(0, 3), 'belly', q[3]);
      });
    });
    s.print('denim', (p) => {
      alps.shade(p, { line: 2 });
      p.away(() => p.box(L, WATER - 4, R, H));
      p.ground([
        [L, WATER],
        [160, WATER + 3],
        [320, WATER - 2],
        [470, WATER + 4],
        [R, WATER],
      ]);
      p.away(() => {
        all(p);
        p.blob(bank);
        p.chatter(L, 320, W, 260, { n: 86, long: [40, 190], thick: [1.2, 3.2] });
        // where they came in
        for (let i = 0; i < 26; i++) p.disc(470 + p.r.range(-46, 46), WATER + 14 + p.r() * 60, p.r.range(1.4, 4.6));
      });
    });
    s.print('pine', (p) => {
      p.blob(bank);
      roadside(p);
      p.away(() => {
        truck(p, 'cab');
        p.chatter(540, 282, 350, 60, { n: 16, long: [30, 90], thick: [1.4, 3] });
      });
    });
    s.print('rust', (p) => {
      trout(p, ...BIG.slice(0, 3), 'all', BIG[3]);
      p.away(() => {
        p.at(BIG[0], BIG[1], () => p.ribbon([[-0.52, -0.012], [-0.15, 0.0], [0.1, 0.006], [0.3, -0.004], [0.52, 0.0]], [[-0.52, 0.2], [-0.15, 0.24], [0.1, 0.24], [0.3, 0.2], [0.52, 0.16]]), { k: BIG[2], turn: BIG[3].turn, flip: true }); // prettier-ignore
        for (let i = 0; i < 60; i++) p.furrow(...((x) => [x, BIG[1] - 6, x + p.r.range(-5, 5), BIG[1] - p.r.range(12, 30)])(BIG[0] + p.r.range(-222, 210)), 2.4); // prettier-ignore
        trout(p, ...BIG.slice(0, 3), 'halo', BIG[3]);
      });
    }, { thin: 0.3 }); // prettier-ignore
    s.print('red', (p) => {
      p.type('LET THEM GO', 450, 118, 104, { gap: 8 });
      trout(p, ...BIG.slice(0, 3), 'red', BIG[3]);
      for (const q of OTHERS) trout(p, ...q.slice(0, 3), 'red', q[3]);
      // the cab
      truck(p, 'cab');
    });
    s.print('ink', (p) => {
      trout(p, ...BIG.slice(0, 3), 'lines', BIG[3]);
      for (const q of OTHERS) trout(p, ...q.slice(0, 3), 'lines', q[3]);
      truck(p, 'ink');
      figure(p, 566, 278, 92, { hand: [-0.26, 0.56], elbow: [-0.17, 0.66], hand2: [-0.24, 0.42], elbow2: [-0.06, 0.52], chest: [-0.05, 0.75], head: [-0.1, 0.91], foot: [0.12, 0], foot2: [-0.08, 0] }, { wear: 'hat' }); // prettier-ignore
      // the can, and those who are on their way out of it
      p.at(532, 232, () => p.poly([[-13, -20], [13, -20], [13, 16], [8, 24], [8, 30], [-8, 30], [-8, 24], [-13, 16]], 0), { turn: 1.05, k: 0.95 }); // prettier-ignore
      for (const [x, y, w, turn] of FALL) trout(p, x, y, w, 'all', { turn, flip: true });
    });
  },

  // ---- it was a fair election, and one of them is not over it
  'second-bird'(s) {
    const B = [318, 424, 268],
      C = [566, 346, 82],
      steps = [[164, 424, 270], [434, 346, 226], [660, 484, 178]]; // prettier-ignore
    const rosette = [B[0] + 0.19 * B[2], B[1] - 0.5 * B[2]],
      note = (p, grow = 0) => p.at(496, 168, () => p.poly([[-82 - grow, -30 - grow], [82 + grow, -30 - grow], [82 + grow, 30 + grow], [-82 - grow, 30 + grow]], 0.6), { turn: -0.09 }); // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, L, R, H);
      p.away(() => {
        p.rays(B[0] + 40, B[1] - 160, 150, 1000, 34, { share: 0.46 });
        magpie(p, ...B, 'all');
        chick(p, ...C, 'all');
        note(p);
        for (const [x, y, w] of steps) p.box(x, y, w, H);
        p.type('SECOND', 40, 116, 104, { align: 'left', gap: 5 }).type('PLACE', 862, 116, 104, { align: 'right', gap: 5 });
      });
    });
    s.print('ice', (p) => {
      p.box(steps[1][0], steps[1][1], steps[1][2], H);
      p.away(() => {
        chick(p, ...C, 'all');
        p.type('1', 547, 520, 190);
        p.chatter(434, 360, 226, 220, { n: 20, long: [30, 90] });
      });
      chick(p, ...C, 'back');
      p.disc(...rosette, 21);
    });
    s.print('sand', (p) => {
      chick(p, ...C, 'flank');
      p.box(steps[2][0], steps[2][1], steps[2][2], H);
      p.away(() => p.type('3', 749, 566, 88).chatter(660, 490, 178, 90, { n: 9, long: [30, 70] }));
    });
    s.print('denim', (p) => {
      p.box(steps[0][0], steps[0][1], steps[0][2], H);
      p.away(() => {
        p.type('2', 306, 566, 156);
        p.chatter(164, 436, 270, 150, { n: 18, long: [30, 90] });
        magpie(p, ...B, 'all');
      });
      magpie(p, ...B, 'blue');
    });
    s.print('ink', (p) => {
      magpie(p, ...B, 'all');
      p.away(() => {
        magpie(p, ...B, 'white');
        magpie(p, ...B, 'blue');
        magpie(p, ...B, 'eye');
        p.disc(...rosette, 24);
        // the ribbon
        p.line([[B[0] + 0.06 * B[2], B[1] - 0.8 * B[2]], [B[0] + 0.12 * B[2], B[1] - 0.66 * B[2]], rosette], 11, { smooth: false }).line([[B[0] + 0.315 * B[2], B[1] - 0.76 * B[2]], [B[0] + 0.26 * B[2], B[1] - 0.64 * B[2]], rosette], 11, { smooth: false }); // prettier-ignore
      });
      magpie(p, ...B, 'feathers');
      magpie(p, ...B, 'legs');
      p.type('2', rosette[0], rosette[1] + 10, 28);
      p.line(
        range(24, (i) => [rosette[0] + cos((i / 24) * PI * 2) * 21, rosette[1] + sin((i / 24) * PI * 2) * 21]),
        2,
        { closed: true },
      );
      chick(p, ...C, 'ink');
      // what it has to say about it
      note(p, 3);
      p.away(() => note(p, -1.5));
      p.at(496, 168, () => p.type('RECOUNT', 0, 15, 42, { wide: 146 }), { turn: -0.09 });
      p.furrow(B[0] + 0.36 * B[2], B[1] - 0.862 * B[2], 420, 184, 6);
      for (const [x, y, w] of steps) p.furrow(x - 6, y, x + w + 6, y, 7);
    });
    s.print('red', (p) => {
      p.type('SECOND', 40, 116, 104, { align: 'left', gap: 5 }).type('PLACE', 862, 116, 104, { align: 'right', gap: 5 });
      p.line([[B[0] + 0.06 * B[2], B[1] - 0.8 * B[2]], [B[0] + 0.12 * B[2], B[1] - 0.66 * B[2]], [rosette[0] - 4, rosette[1] - 20]], 8, { smooth: false }).line([[B[0] + 0.315 * B[2], B[1] - 0.76 * B[2]], [B[0] + 0.26 * B[2], B[1] - 0.64 * B[2]], [rosette[0] + 4, rosette[1] - 20]], 8, { smooth: false }); // prettier-ignore
    });
  },

  // ---- a beach with nobody on it but the neighbours
  'sea-before'(s) {
    const SEA = 330,
      SUN = [300, SEA - 14, 118],
      shore = [
        [L, 452],
        [120, 436],
        [300, 446],
        [470, 424],
        [640, 402],
        [R, 392],
      ],
      BIG = [532, 500, 470],
      SMALL = [196, 452, 164],
      foreground = [[L, 506], [150, 516], [400, 528], [650, 522], [R, 502]]; // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, L, R, SEA);
      p.away(() => {
        p.type('BEACHFRONT', 450, 128, 116, { wide: 800, gap: 7 });
        p.chatter(L, 150, W, 150, { n: 30, long: [100, 320], thick: [2, 6] });
        p.disc(...SUN);
        horned(p, ...BIG, 'all');
      });
      p.disc(...SUN);
      p.box(L, SEA, R, 60);
      p.away(() => p.box(L, SEA, R, 60));
      for (let i = 0; i < 13; i++) p.furrow(SUN[0] - p.r.range(30, 120), SEA + 10 + i * 9, SUN[0] + p.r.range(30, 120), SEA + 10 + i * 9, p.r.range(3, 7)); // prettier-ignore
    });
    s.print('rose', (p) => {
      p.box(L, 168, R, SEA - 168);
      p.away(() => {
        p.disc(...SUN);
        p.chatter(L, 168, W, 80, { n: 36, long: [120, 360], thick: [3, 9] });
        horned(p, ...BIG, 'all');
      });
    });
    s.print('sky', (p) => {
      p.box(L, SEA, R, 150);
      p.away(() => {
        for (let i = 0; i < 12; i++) p.furrow(SUN[0] - p.r.range(40, 130), SEA + 10 + i * 9, SUN[0] + p.r.range(40, 130), SEA + 10 + i * 9, p.r.range(4, 8)); // prettier-ignore
        p.chatter(L, SEA + 6, W, 100, { n: 44, long: [40, 170], thick: [1.6, 4] });
        p.ground(shore);
        horned(p, ...BIG, 'all');
      });
      // somebody with a long neck, far out
      p.at(420, SEA + 16, () => p.ribbon([[-7, 2], [-9, -26], [-4, -48], [10, -58]], [[7, 2], [3, -24], [8, -42], [16, -50]]).disc(17, -54, 11, 5.6).blob([[-52, 4], [-38, -4], [-22, 4]]), { k: 1.05 }); // prettier-ignore
    });
    s.print('sand', (p) => {
      p.ground(shore);
      p.away(() => {
        horned(p, ...BIG, 'all');
        horned(p, ...BIG, 'far');
        horned(p, ...SMALL, 'all');
        horned(p, ...SMALL, 'far');
        p.chatter(L, 450, W, 90, { n: 40, long: [30, 120], thick: [1.4, 3] });
      });
    });
    s.print('pine', (p) => {
      horned(p, ...BIG, 'far');
      horned(p, ...BIG, 'all');
      horned(p, ...SMALL, 'far');
      horned(p, ...SMALL, 'all');
      p.away(() => {
        p.at(BIG[0], BIG[1], () => {
          for (let i = 0; i < 46; i++) {
            const u = p.r.range(-0.36, 0.16);
            p.disc(u, -0.31 + 0.5 * (u + 0.06) ** 2 + p.r.range(0, 0.09), p.r.range(0.003, 0.0085));
          }
        }, { k: BIG[2] }); // prettier-ignore
      });
    });
    s.print('ink', (p) => {
      horned(p, ...BIG, 'far');
      p.away(() => horned(p, ...BIG, 'all'));
      horned(p, ...BIG, 'shade');
      horned(p, ...BIG, 'lines');
      horned(p, ...SMALL, 'far');
      p.away(() => horned(p, ...SMALL, 'all'));
      horned(p, ...SMALL, 'shade');
      horned(p, ...SMALL, 'lines');
      // the wood they came out of
      treefern(p, 44, 560, 356, 0.04);
      treefern(p, 862, 560, 330, -0.05);
      p.ground(foreground);
      p.away(() => p.type('75 MILLION YEARS AGO', 450, 567, 35, { gap: 5, wide: 620 }));
      // tracks, down to the water
      for (const [x, y, w] of [[392, 482, 10], [366, 474, 9], [342, 480, 8.4], [318, 470, 8]]) p.blob([[x - w, y], [x - w * 0.5, y - w * 0.36], [x + w * 0.7, y - w * 0.3], [x + w, y], [x + w * 0.4, y + w * 0.34], [x - w * 0.6, y + w * 0.3]]); // prettier-ignore
    });
    s.print('red', (p) => p.type('BEACHFRONT', 450, 128, 116, { wide: 800, gap: 7 }));
  },

  // ---- a plaza of names. One of them is yours
  bricks(s, { name = '' } = {}) {
    const WORDS = [
        ['SAM', 'HELLO MUM', 'NOOR & DEV', 'JOSS WAS HERE', 'KOFI', 'MEI'],
        ['OUR DOG BUSTER', 'ANA', 'THE BAKERS', 'HI, GRANDMA', 'TWINS!', 'ROSA'],
        ['MEI & JOSS', 'GO TEAM', 'FEBRUARY 1988', 'KOFI SKATED', 'NOOR', 'DAD'],
        ['DEV', 'MARRY ME, ANA', '', '', 'SHE SAID YES', 'SAM & SAM'],
        ['WE WERE HERE', 'LILA', 'THE WHOLE STREET', 'COLD FEET', 'JOSS', 'ANA'],
        ['UNCLE THEO', 'MITTENS', 'NOOR SINGS', 'KOFI & MEI', 'STILL COLD', 'DEV'],
        ['HELLO', 'FOR GRANDPA', 'SAM', 'BEST WINTER EVER', 'MEI', 'JOSS'],
      ],
      BW = 196,
      BH = 78,
      GAP = 9,
      each = (f) => WORDS.forEach((row, j) => row.forEach((word, i) => word && f(word, (i - 0.32 - (j & 1) * 0.5) * (BW + GAP) + M, M + 4 + j * (BH + GAP), i + j * 7))), // prettier-ignore
      brick = (p, x, y, w = BW, h = BH) => p.poly([[x + 2, y], [x + w - 2, y + 1], [x + w, y + h - 2], [x, y + h]], 1), // prettier-ignore
      Y = M + 4 + 3 * (BH + GAP) - 18,
      own = (p, f) => p.at(462, Y + 58, () => f(p), { turn: -0.055 }),
      slab = (p, k = 0) =>
        p.poly(
          [
            [-206 - k, -56 - k],
            [205 + k, -57 - k],
            [207 + k, 55 + k],
            [-205 - k, 57 + k],
          ],
          1,
        ),
      hole = (p) =>
        p.poly(
          [
            [258, Y + 12],
            [672, Y + 12],
            [672, Y + 104],
            [258, Y + 104],
          ],
          1,
        ),
      tag = (p, k = 0) =>
        p.poly(
          [
            [-64 - k, -29 - k],
            [64 + k, -30 - k],
            [64 + k, 30 + k],
            [-64 - k, 29 + k],
            [-84 - k, 0],
          ],
          0,
        ),
      price = (p, f) => p.at(706, Y + 128, () => f(p), { turn: 0.14 });
    const over = (p) => {
      own(p, slab);
      price(p, tag);
    };
    const wear = makeRng('kiln'),
      tone = range(60, () => wear());
    s.print('rose', (p) => {
      each((_, x, y, i) => tone[i] > 0.3 && brick(p, x, y));
      p.away(() => over(p));
    });
    s.print('rust', (p) => {
      each((_, x, y, i) => tone[i] < 0.72 && brick(p, x, y));
      p.away(() => {
        each((word, x, y) => {
          for (let q = 0; q < 5; q++) p.disc(x + p.r() * BW, y + p.r() * BH, p.r.range(0.8, 2.4));
        });
        over(p);
      });
    });
    s.print('gold', (p) => {
      own(p, slab);
      p.away(() => {
        own(p, () => p.type((name || 'YOU').toUpperCase(), 0, 30, 88, { wide: 356, gap: 3 }));
        price(p, tag);
      });
    }, { thin: 0 }); // prettier-ignore
    s.print('ink', (p) => {
      each((word, x, y) =>
        p.type(word, x + BW / 2, y + BH / 2 + (word.length > 9 ? 11 : 14), word.length > 9 ? 32 : 40, { wide: BW - 26, gap: 1 }),
      );
      p.away(() => over(p));
      // where it lay, and how it sticks out
      hole(p);
      p.away(() => {
        own(p, slab);
        price(p, tag);
      });
      own(p, () => {
        p.poly(
          [
            [-205, 57],
            [207, 55],
            [210, 70],
            [-201, 73],
          ],
          0,
        );
        p.type((name || 'YOU').toUpperCase(), 0, 30, 88, { wide: 356, gap: 3 });
      });
      price(p, () => {
        tag(p, 2.6);
        p.away(() => tag(p, -0.6));
        p.disc(-66, 0, 5);
        p.type('$19.88', 6, 15, 42, { wide: 106 });
      });
      p.line(
        [
          [620, Y + 86],
          [604, Y + 118],
          [642, Y + 120],
        ],
        2.6,
      );
    });
    s.print('red', (p) => {
      own(p, () => {
        p.line(
          [
            [-192, -43],
            [191, -44],
            [193, 41],
            [-191, 43],
          ],
          4,
          { smooth: false, closed: true },
        );
      });
      price(p, () => {});
      paws(
        p,
        [
          [110, 560, 0.5],
          [168, 520, 0.62],
          [214, 470, 0.55],
          [262, 432, 0.7],
        ],
        30,
      );
    });
  },

  // ---- a wind that has a job
  'wind-train'(s) {
    const T = [176, 508, 92, 3],
      hills = [
        [L, 372],
        [150, 344],
        [330, 366],
        [520, 330],
        [700, 352],
        [R, 322],
      ],
      near = [
        [L, 424],
        [220, 402],
        [460, 420],
        [700, 396],
        [R, 410],
      ],
      MILLS = [[188, 366, 236, 0.35, { blade: 0.66 }], [742, 372, 272, -0.2, { blade: 0.66 }], [470, 350, 150, 0.8, { blade: 0.66 }], [600, 348, 104, 0.1, { blade: 0.66 }], [324, 366, 92, 0.6, { blade: 0.66 }], [68, 362, 110, 1.2, { blade: 0.66 }]], // prettier-ignore
      mills = (p) => MILLS.forEach((m) => mill(p, ...m)),
      gusts = (p, w) => {
        // it comes in from the left, goes once round each of them, and lies down along the wire
        p.line([[L, 236], [90, 214], [200, 232], [330, 206], [470, 226], [600, 188], [700, 168], [780, 150], [R, 128]], w); // prettier-ignore
        p.line([[L, 262], [120, 246], [260, 262], [400, 244], [520, 262], [566, 236], [540, 214], [512, 232], [540, 262], [640, 250], [780, 226], [R, 214]], w); // prettier-ignore
        p.line(
          [
            [L, 292],
            [140, 284],
            [270, 296],
            [420, 282],
            [560, 298],
            [700, 282],
            [R, 290],
          ],
          w * 0.8,
        );
      };
    s.print('gold', (p) => {
      p.box(L, L, R, 360);
      p.away(() => {
        gusts(p, 7);
        mills(p);
      });
      p.ground(hills);
      p.away(() => {
        p.ground(near);
        p.chatter(L, 350, W, 60, { n: 26, long: [50, 160], thick: [1.4, 3] });
        mills(p);
      });
    });
    s.print('rose', (p) => {
      p.disc(404, 268, 62);
      p.away(() => {
        p.chatter(330, 230, 150, 90, { n: 9, long: [60, 160], thick: [2, 4] });
        p.ground(hills);
      });
      p.ground(hills);
      p.away(() => {
        p.ground(near);
        mills(p);
      });
    }, { thin: 0.3 }); // prettier-ignore
    s.print('ice', (p) => {
      // the side of a mast that lies in the shade
      for (const [x, y, h] of MILLS) p.poly([[x + 0.002 * h, y], [x + 0.002 * h, y - h], [x + 0.011 * h, y - h], [x + 0.021 * h, y]], 0); // prettier-ignore
      train(p, ...T, 'all');
      p.away(() => {
        train(p, ...T, 'all');
        p.ground(near);
      });
    });
    s.print('denim', (p) => {
      p.ground(near);
      p.away(() => {
        p.chatter(L, 410, W, 60, { n: 30, long: [40, 140], thick: [1.4, 3] });
        train(p, ...T, 'all');
        p.box(L, 508, R, H);
        for (const x of [120, 470, 820]) p.box(x - 1, 380, 2, 1);
      });
      train(p, ...T, 'windows');
    });
    s.print('ink', (p) => {
      // the track, the wire and its masts
      p.box(L, 512, R, H);
      p.away(() => {
        for (let i = 0; i < 26; i++) p.box(L + i * 36, 518, 20, 3.6);
        p.type('RUNS ON WIND', 450, 568, 52, { gap: 12 });
      });
      p.line(
        [
          [L, 398],
          [240, 404],
          [470, 398],
          [700, 404],
          [R, 398],
        ],
        2,
      );
      for (const x of [116, 472, 826])
        p.bar(x, 512, x, 378, 6, 4)
          .bar(x, 388, x + 40, 396, 3)
          .bar(x, 402, x + 40, 398, 2);
      p.line(
        [
          [330, 416],
          [352, 402],
          [374, 416],
        ],
        2.4,
        { smooth: false },
      ).line(
        [
          [640, 416],
          [662, 402],
          [684, 416],
        ],
        2.4,
        { smooth: false },
      );
      p.away(() => train(p, ...T, 'all'));
      train(p, ...T, 'under');
      // who sits in it
      for (const [x, h, w] of [
        [262, 44, ''],
        [298, 40, 'toque'],
        [452, 46, 'hat'],
        [540, 40, ''],
        [576, 44, 'toque'],
        [740, 42, ''],
        [826, 44, 'hat'],
      ]) {
        // prettier-ignore
        p.disc(x, 462 - h * 0.28, 7.2, 8.6).blob([[x - 13, 468], [x - 9, 460], [x, 456], [x + 9, 460], [x + 13, 468]]);
        if (w === 'hat') hat(p, x, 447, 32, 'all');
        if (w === 'toque') p.disc(x, 445, 7.6, 6).disc(x, 437.6, 3);
      }
      // who came to check
      coyote(p, 86, 514, 78, { side: -1 });
      figure(p, 44, 514, 92, STROLL, { wear: 'coat' });
    });
    s.print('red', (p) => {
      train(p, ...T, 'red');
      for (const [x, y, h, a] of MILLS)
        for (let i = 0; i < 3; i++) p.at(x, y - h, () => p.poly([[-0.0075, -0.53], [-0.0035, -0.6], [0.006, -0.6], [0.0065, -0.53]], 0), { k: h, turn: a + (i * PI * 2) / 3 }); // prettier-ignore
    });
  },

  // ---- the first evening of the year, seen from indoors
  'new-year'(s, { year = 2027 } = {}) {
    const [X0, Y0, X1, Y1] = [118, 44, 782, 424], // the window
      glass = (p) => p.box(X0, Y0, X1 - X0, Y1 - Y0),
      D = [450, 396, 372],
      land = [
        [X0 - 8, 392],
        [260, 386],
        [450, 389],
        [640, 386],
        [X1 + 8, 392],
      ],
      bars = (p) => p.box(X0 - 16, Y0 - 16, X1 - X0 + 32, 16).box(X0 - 16, Y1, X1 - X0 + 32, 14).box(X0 - 16, Y0 - 16, 16, Y1 - Y0 + 30).box(X1, Y0 - 16, 16, Y1 - Y0 + 30).box(333, Y0, 11, Y1 - Y0).box(556, Y0, 11, Y1 - Y0), // prettier-ignore
      sill = (p) => p.box(X0 - 44, Y1 + 12, X1 - X0 + 88, 20),
      drape = (p, side) => {
        const x = side < 0 ? X0 - 18 : X1 + 18,
          k = side;
        p.blob([[x + 74 * k, 14], [x - 34 * k, 14], [x - 40 * k, 120], [x - 14 * k, 230], [x + 18 * k, 300], [x + 34 * k, 306], [x + 20 * k, 372], [x + 14 * k, 446], [x + 74 * k, 450]]); // prettier-ignore
      },
      folds = (p, side) => {
        const x = side < 0 ? X0 - 18 : X1 + 18,
          k = side;
        for (const [a, b, c] of [[-24, 4, 22], [-6, 12, 30], [16, 24, 36], [40, 40, 46]]) p.furrow(x + a * k, 24, x + c * k, 294, 5, 0.06 * k).furrow(x + (b + 14) * k, 322, x + b * k, 440, 5, 0.02); // prettier-ignore
      },
      ROCKETS = [[196, 128, 74, 22], [676, 112, 86, 26], [450, 92, 50, 18], [726, 252, 40, 14], [160, 262, 36, 13]], // prettier-ignore
      GLOBE = [664, 436],
      MUG = [232, 436],
      words = (p) => p.type('HAPPY NEW YEAR', 450, 556, 80, { wide: 720, gap: 6 }),
      drapes = (p) => {
        drape(p, -1);
        drape(p, 1);
      };
    const things = (p) => {
      coyote(p, 470, 456, 152);
      // on the sill: a mug, and a globe with a small Dome in it, as there is one in every house
      p.poly(
        [
          [MUG[0] - 22, MUG[1] - 44],
          [MUG[0] + 22, MUG[1] - 44],
          [MUG[0] + 19, MUG[1]],
          [MUG[0] - 19, MUG[1]],
        ],
        0,
      );
      p.line(
        [
          [MUG[0] - 20, MUG[1] - 34],
          [MUG[0] - 38, MUG[1] - 32],
          [MUG[0] - 36, MUG[1] - 14],
          [MUG[0] - 19, MUG[1] - 10],
        ],
        6,
      );
      p.disc(GLOBE[0], GLOBE[1] - 50, 39);
      p.poly(
        [
          [GLOBE[0] - 30, GLOBE[1] - 20],
          [GLOBE[0] + 30, GLOBE[1] - 20],
          [GLOBE[0] + 37, GLOBE[1]],
          [GLOBE[0] - 37, GLOBE[1]],
        ],
        0,
      );
    };
    s.print('gold', (p) => {
      p.box(L, L, R, H);
      p.away(() => {
        glass(p);
        bars(p);
        p.box(X0 - 16, 0, X1 - X0 + 32, Y0);
        sill(p);
        words(p);
        things(p);
        // a paper on the wall, with small stars on it
        for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) p.star(46 + i * 58 + (j & 1) * 29, 470 + j * 22, 4, 5, 1.6);
      });
      p.type(String(year), 450, 306, 176, { gap: 4 });
      ROCKETS.forEach(([x, y, r, n], i) => i % 2 || burst(p, x, y, r, n));
      p.away(() => {
        dome(p, ...D, 'all');
        bars(p);
      });
      dome(p, ...D, 'lamps', { n: 41, r: 2.2 });
      dome(p, ...D, 'windows');
      dome(p, ...D, 'doors');
      p.away(() => {
        things(p);
        drapes(p);
      });
    });
    s.print('rose', (p) => {
      ROCKETS.forEach(([x, y, r, n], i) => i % 2 && burst(p, x, y, r, n, { inner: 0.1 }));
      p.away(() => {
        bars(p);
        drapes(p);
      });
    });
    s.print('night', (p) => {
      glass(p);
      p.away(() => {
        p.type(String(year), 450, 306, 176, { gap: 4 });
        for (const [x, y, r, n] of ROCKETS) burst(p, x, y, r, n, { w: 3.6, inner: 0.1 });
        const r = makeRng('new stars');
        for (let i = 0; i < 40; i++) p.disc(r.range(X0, X1), r.range(Y0, 300), r.range(0.8, 1.9));
        dome(p, ...D, 'all');
        p.ground(land, { foot: Y1 });
        bars(p);
        things(p);
      });
      dome(p, ...D, 'wall');
      p.away(() => {
        dome(p, ...D, 'joints', { w: 1.2 });
        dome(p, ...D, 'windows');
        dome(p, ...D, 'doors');
        things(p);
      });
      // a small one of everything in the small globe
      p.at(GLOBE[0], GLOBE[1] - 50, () => {
        p.disc(0, 0, 36);
        p.away(() => {
          dome(p, 0, 18, 52, 'all');
          p.ground(
            [
              [-40, 17],
              [0, 15],
              [40, 17],
            ],
            { foot: 40 },
          );
          for (let i = 0; i < 16; i++) p.disc(p.r.range(-28, 28), p.r.range(-28, 6), 1.5);
        });
        dome(p, 0, 18, 52, 'wall');
      });
      p.away(() => drapes(p));
    });
    s.print('ice', (p) => {
      p.ground(land, { foot: Y1 });
      p.away(() => {
        p.chatter(X0, 398, X1 - X0, 24, { n: 14, long: [40, 120], thick: [1.4, 3] });
        dome(p, ...D, 'all');
        bars(p);
        things(p);
      });
      // frost in the corners of the panes
      for (const [x, y, a, b] of [[X0, Y1, 1, -1], [X1, Y1, -1, -1], [X0, Y0, 1, 1], [X1, Y0, -1, 1]]) for (let i = 0; i < 9; i++) p.furrow(x, y, x + a * p.r.range(14, 74), y + b * p.r.range(10, 62), 2.6); // prettier-ignore
      p.away(() => {
        bars(p);
        drapes(p);
      });
      for (const dx of [-8, 8]) p.furrow(MUG[0] + dx, MUG[1] - 52, MUG[0] + dx + 4, MUG[1] - 96, 4, 0.2);
    });
    s.print('red', (p) => {
      dome(p, ...D, 'band');
      p.away(() => {
        dome(p, ...D, 'lamps', { n: 41, r: 2.2 });
        bars(p);
        things(p);
      });
      drapes(p);
      p.away(() => {
        folds(p, -1);
        folds(p, 1);
      });
      words(p);
      p.poly(
        [
          [MUG[0] - 22, MUG[1] - 44],
          [MUG[0] + 22, MUG[1] - 44],
          [MUG[0] + 19, MUG[1]],
          [MUG[0] - 19, MUG[1]],
        ],
        0,
      );
      p.line(
        [
          [MUG[0] - 20, MUG[1] - 34],
          [MUG[0] - 38, MUG[1] - 32],
          [MUG[0] - 36, MUG[1] - 14],
          [MUG[0] - 19, MUG[1] - 10],
        ],
        6,
      );
      p.away(() => p.star(MUG[0], MUG[1] - 22, 5, 11, 4.6));
      p.poly(
        [
          [GLOBE[0] - 30, GLOBE[1] - 16],
          [GLOBE[0] + 30, GLOBE[1] - 16],
          [GLOBE[0] + 37, GLOBE[1]],
          [GLOBE[0] - 37, GLOBE[1]],
        ],
        0,
      );
      p.at(GLOBE[0], GLOBE[1] - 50, () => dome(p, 0, 18, 52, 'band'));
    });
    s.print('ink', (p) => {
      p.furrow(X0 - 46, Y1 + 32, X1 + 46, Y1 + 32, 4).furrow(X0 - 14, Y1 + 13, X1 + 14, Y1 + 13, 2.4);
      p.line(
        range(28, (i) => [GLOBE[0] + cos((i / 28) * PI * 2) * 39, GLOBE[1] - 50 + sin((i / 28) * PI * 2) * 39]),
        2.6,
        { closed: true },
      );
      for (const x of [338.5, 561.5]) p.furrow(x + 5, Y0 + 2, x + 5, Y1 - 2, 1.6);
      // somebody has put their paws on the sill
      coyote(p, 470, 456, 152);
      p.away(() => p.box(300, Y1 + 32, 400, 60));
    });
  },
};

/** The one with the black cap: small, first, and sorry about it. */
function chick(p, x, y, h, part) {
  p.at(x, y, () => CHICK[part](p), { k: h });
}
const CHICK = {
  all: (p) => p.blob([[-0.38, -0.7], [-0.28, -0.92], [-0.08, -0.98], [0.1, -0.88], [0.26, -0.62], [0.32, -0.36], [0.2, -0.14], [-0.04, -0.07], [-0.26, -0.16], [-0.38, -0.4]]).poly([[0.2, -0.36], [0.72, -0.06], [0.66, 0.02], [0.14, -0.14]], 0), // prettier-ignore
  back: (p) => p.blob([[0.04, -0.72], [0.18, -0.64], [0.29, -0.4], [0.24, -0.22], [0.06, -0.34], [-0.02, -0.54]]).poly([[0.2, -0.36], [0.72, -0.06], [0.66, 0.02], [0.14, -0.18]], 0), // prettier-ignore
  flank: (p) => p.blob([[-0.34, -0.42], [-0.2, -0.3], [0.02, -0.24], [0.14, -0.16], [-0.04, -0.08], [-0.26, -0.17]]), // prettier-ignore
  ink(p) {
    p.blob([[-0.4, -0.73], [-0.28, -0.92], [-0.08, -0.98], [0.1, -0.88], [0.16, -0.72], [0.02, -0.74], [-0.12, -0.79], [-0.26, -0.755]]); // prettier-ignore
    p.blob([
      [-0.37, -0.66],
      [-0.24, -0.655],
      [-0.14, -0.55],
      [-0.24, -0.49],
      [-0.35, -0.55],
    ]);
    p.poly(
      [
        [-0.38, -0.735],
        [-0.5, -0.69],
        [-0.37, -0.665],
      ],
      0,
    );
    p.away(() => p.disc(-0.255, -0.79, 0.022));
    for (const u of [0, 1, 2]) p.furrow(0.08 + u * 0.05, -0.52 + u * 0.05, 0.27, -0.25 + u * 0.03, 0.018, 0.015);
    for (const u of [0, 1]) p.furrow(0.24, -0.27 + u * 0.05, 0.67, -0.03 + u * 0.02, 0.014);
    for (const a of [-0.1, 0.04]) p.bar(a, -0.1, a - 0.01, 0, 0.03).furrow(a - 0.11, 0, a + 0.07, 0, 0.034);
  },
};
/** The truck beside the road, with its bonnet up and no plans. */
function truck(p, part) {
  p.at(
    710,
    268,
    () => {
      if (part === 'cab') {
        p.poly(
          [
            [-24, -14],
            [-24, -62],
            [18, -62],
            [24, -40],
            [24, -14],
          ],
          0,
        );
        p.away(() =>
          p.poly(
            [
              [-14, -38],
              [-14, -55],
              [12, -55],
              [16, -38],
            ],
            0,
          ),
        );
        return;
      }
      p.poly(
        [
          [-104, -20],
          [-28, -20],
          [-28, -14],
          [82, -14],
          [82, -8],
          [-104, -8],
        ],
        0,
      );
      // cans in the back, between stakes
      for (const x of [-94, -78, -62, -46]) p.poly([[x - 6, -20], [x - 6, -38], [x - 3, -43], [x - 3, -48], [x + 3, -48], [x + 3, -43], [x + 6, -38], [x + 6, -20]], 0); // prettier-ignore
      p.bar(-103, -30, -30, -30, 3).bar(-103, -20, -103, -52, 3).bar(-31, -20, -31, -52, 3);
      p.poly(
        [
          [24, -14],
          [24, -34],
          [74, -30],
          [78, -14],
        ],
        0,
      ).poly(
        [
          [24, -36],
          [30, -40],
          [68, -72],
          [72, -68],
        ],
        0,
      );
      for (const [x, r] of [
        [-76, 15],
        [56, 15],
      ]) {
        p.disc(x, -2, r);
        p.away(() => p.line(range(18, (i) => [x + cos((i / 18) * PI * 2) * r * 0.62, -2 + sin((i / 18) * PI * 2) * r * 0.62]), 2.4, { closed: true })); // prettier-ignore
      }
      // steam
      for (const [x, y, r] of [[50, -62, 6], [60, -78, 9], [54, -96, 12], [70, -114, 15]]) p.line(range(14, (i) => [x + cos((i / 14) * PI * 1.7) * r, y + sin((i / 14) * PI * 1.7) * r * 0.8]), 2.4); // prettier-ignore
    },
    { k: 1.02 },
  );
}
/** Ferns were trees then. (x, y): the foot, h: how high the crown is. */
function treefern(p, x, y, h, lean) {
  const a = x + lean * h,
    b = y - h,
    side = (k) => range(6, (_, u) => [x + (a - x) * u + k * 9 * (1 - u * 0.45) + sin(u * 9) * 1.4, y + (b - y) * u]);
  p.ribbon(side(-1), side(1));
  for (let i = 0; i < 8; i++) {
    const t = -PI / 2 + ((i - 3.5) / 3.5) * 1.75,
      l = (h * 0.4 + 20) * p.r.range(0.9, 1.06),
      pts = range(8, (_, u) => [a + cos(t) * l * u, b + sin(t) * l * u * 0.62 + l * 0.46 * u * u]);
    p.line(pts, 3.4);
    for (let j = 1; j < 8; j++) {
      const [c, d] = pts[j],
        [e, f] = pts[j - 1],
        q = Math.atan2(d - f, c - e),
        w = 25 * sin((j / 8.4) * PI) + 5;
      for (const s of [-1, 1]) p.furrow(c, d, c + cos(q + s * 0.95) * w, d + sin(q + s * 0.95) * w, 4.4);
    }
  }
}
/** Somebody walked over it while it was wet. */
function paws(p, list, k) {
  for (const [x, y, turn] of list)
    p.at(x, y, () => {
      p.disc(0, 0.16, 0.26, 0.21);
      for (const [a, b] of [[-0.31, -0.1], [-0.11, -0.3], [0.13, -0.3], [0.32, -0.09]]) p.disc(a, b, 0.1, 0.15); // prettier-ignore
    }, { k, turn }); // prettier-ignore
}
