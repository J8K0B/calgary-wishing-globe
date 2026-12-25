import {
  C,
  H,
  L,
  O,
  P,
  R,
  S,
  W,
  Z,
  all,
  beams,
  blocks,
  dome,
  flakes,
  flame,
  ground,
  hat,
  horse,
  person,
  rockies,
  sky,
  spruce,
  star5,
  stars,
} from '../cuts.js';

const { cos, sin, PI } = Math,
  TAU = PI * 2;

export const stampede = {
  // the great white hat with the sun behind it
  'white-hat': {
    inks: ['red', 'brass'],
    draw(b) {
      b.ink('b', R(0, 0, W, H));
      beams(b, 'a', 60, 62, 0, 110, 26, { w: 0.98, from: -PI, to: 0 });
      ground(b, 'k', [[0, 84], [30, 80], [62, 82], [96, 79], [118, 82]]); // prettier-ignore
      for (const x of [14, 40, 78, 104]) b.gouge(null, x - 9, 90, x + 12, 88.6, 1.1);
      hat(b, 60, 66, 96, { turn: -0.04, gap: 1.5 });
      stars(b, null, [[14, 16, 3], [104, 14, 3.4], [92, 30, 2], [26, 34, 2]]); // prettier-ignore
    },
  },
  // one is always in the air
  pancakes: {
    inks: ['brass', 'red'],
    draw(b) {
      b.ink('b', R(0, 0, W, H));
      for (let i = 0; i < 9; i++) (b.cut(Z([i * 15, 0], [i * 15, H]), 1.1), b.cut(Z([0, i * 14 - 4], [W, i * 14 - 4]), 1.1));
      b.form('k', S([14, 89, 1], [26, 95], [60, 97], [94, 95], [106, 89, 1], [60, 86]), 1.6);
      b.form(null, O(60, 88, 45, 5.6), 0);
      b.line('k', O(60, 88, 45, 5.6), 1.1);
      for (let i = 0; i < 6; i++) {
        const y = 84 - i * 7.4,
          x = 60 + [0, 1.6, -1.8, 1, -1.2, 0.6][i],
          r = 33 - i * 0.7;
        b.form('a', S([x - r, y - 2, 1], [x - r + 1, y + 3], [x, y + 6.4], [x + r - 1, y + 3], [x + r, y - 2, 1], [x, y - 7]), 0.8);
        b.line('k', C([x - r, y - 1], [x - r + 2, y + 3.4], [x, y + 6.6], [x + r - 2, y + 3.4], [x + r, y - 1]), 1.5);
      }
      const y = 45;
      b.form('a', O(60, y, 29, 7.4), 0.8);
      b.line('k', O(60, y, 29, 7.4), 1.2);
      b.form(
        'k',
        S(
          [38, 44],
          [44, 40],
          [60, 39.4],
          [76, 40],
          [83, 45],
          [80, 49],
          [80, 62],
          [77.6, 66],
          [75.4, 62],
          [75, 51],
          [62, 52.4],
          [56, 51.6],
          [55, 58],
          [52.6, 60.4],
          [50.6, 57],
          [50, 50],
        ),
        0.7,
      );
      b.gouge(null, 46, 44.6, 70, 43, 1);
      b.form(null, P([54, 37], [66, 35.4], [70, 40], [58, 42]), 0.9);
      b.line('k', P([54, 37], [66, 35.4], [70, 40], [58, 42]), 1.1);
      b.at(66, 17, -0.32, 1, () => {
        b.form('a', O(0, 0, 25, 6), 1.2);
        b.line('k', O(0, 0, 25, 6), 1.4);
        b.gouge('k', -16, 1, 12, 2.4, 1);
      });
      b.gouge(null, 34, 30, 40, 23, 1.2);
      b.gouge(null, 92, 27, 97, 17, 1.2);
    },
  },
};
