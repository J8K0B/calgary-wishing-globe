import { C, H, L, O, P, R, S, W, Z, all, beams, dome, flakes, hat, person, spruce, star5, stars } from '../cuts.js';

const { cos, sin, PI } = Math,
  TAU = PI * 2;

/** A hand that points to the left, as printers have always had one in the drawer. Its fingertip is at x, y. */
const fist = (b, x, y, s, { turn = 0, cuff = 'a', flip = 1 } = {}) =>
  b.at(x, y, turn, [s / 60, (s / 60) * flip], () => {
    const put = (f, w = 1.9) => { b.form(null, f, 1.6); b.line('k', f, w); }; // prettier-ignore
    b.form('k', P([49, -13], [72, -15], [72, 19], [49, 17]), 1.6);
    if (cuff) b.form(cuff, P([44, -13], [51, -13], [51, 17], [44, 17]), 0.8);
    put(S([46, -11, 1], [36, -14], [26, -12], [22, -5], [22, 8], [28, 15], [38, 17], [46, 15, 1]));
    for (const [v, l] of [[12.6, 24], [7.4, 21.4], [2, 20]]) put(S([36, v - 2.8], [l, v - 3], [l - 3.6, v], [l, v + 3], [36, v + 3], [38, v]), 1.6); // prettier-ignore
    put(S([31, -7.4, 1], [14, -6.4], [3, -4.6], [0, -1.4], [3.4, 1.8], [16, 2.4], [28, 2.6, 1]));
    b.hole(O(32, -2.4, 5, 4));
    put(S([42, -10], [32, -11.6], [25, -8], [20.4, -2], [24, 0.4], [31, -4], [40, -3]), 1.6);
    b.hole(O(41, -6.4, 4, 3.4));
    b.line('k', C([2.6, -3.6], [5.4, -4.2], [6.8, -2]), 0.9);
  });
/** A snow globe, and what happens to be in it. r: its glass, x, y: the middle of the glass. */
const globe = (b, x, y, r, depth, night) => {
  const w = Math.max(0.8, r * 0.045);
  b.form(
    'k',
    S([x - r * 0.82, y + r * 0.74, 1], [x + r * 0.82, y + r * 0.74, 1], [x + r * 1.02, y + r * 1.36, 1], [x - r * 1.02, y + r * 1.36, 1]),
    w,
  );
  b.form(
    'a',
    P([x - r * 0.93, y + r * 0.94], [x + r * 0.93, y + r * 0.94], [x + r * 0.98, y + r * 1.18], [x - r * 0.98, y + r * 1.18]),
    w * 0.5,
  );
  if (r > 20) for (let i = -4; i <= 4; i++) b.hole(star5(x + i * r * 0.205, y + r * 1.06, r * 0.07));
  b.form(night, O(x, y, r), w * 1.4);
  b.line('k', O(x, y, r), w * 1.1);
  const inside = O(x, y, r - w * 1.2);
  b.each((c) => { c.save(); c.beginPath(); inside(c); c.clip(); }); // prettier-ignore
  b.hole(S([x - r, y + r, 1], [x - r, y + r * 0.5, 1], [x - r * 0.4, y + r * 0.42], [x + r * 0.3, y + r * 0.5], [x + r, y + r * 0.42, 1], [x + r, y + r, 1])); // prettier-ignore
  if (depth) {
    flakes(b, null, Array.from({ length: 13 }, (_, i) => [x + cos(i * 2.4) * r * (0.62 + (i % 3) * 0.13), y - r * 0.1 + sin(i * 2.4) * r * (0.6 + (i % 3) * 0.12), r * 0.055]), Math.max(0.5, r * 0.022)); // prettier-ignore
    if (r > 20) for (const [u, h] of [[-0.68, 0.42], [-0.5, 0.3], [0.66, 0.44], [0.5, 0.28]]) spruce(b, 'k', x + u * r, y + r * 0.6, h * r); // prettier-ignore
    globe(b, x, y + r * 0.02, r * 0.43, depth - 1, night === 'b' ? 'b' : 'b');
  } else dome(b, x, y + r * 0.6, r * 0.7, { roof: null, net: false, gap: 0.4 });
  b.each((c) => c.restore());
  b.gouge(null, x - r * 0.8, y - r * 0.1, x - r * 0.38, y - r * 0.74, r * 0.09, r * 0.13);
};

// The globe itself.
// prettier-ignore
export const globes = {
  // and in that one there is a booth, too
  'globe-in-globe': { inks: ['red', 'denim'], draw(b) {
    beams(b, 'a', 60, 44, 44, 110, 34, { w: 0.34 });
    globe(b, 60, 41, 38.6, 2, 'b');
  } },
  // made for you
  'makers-mark': { inks: ['red', 'brass'], draw(b) {
    b.ink('b', R(0, 0, W, 80));
    beams(b, null, 52, 46, 16, 120, 26, { w: 0.36, odd: 0.3 });
    b.form('k', R(-2, 86, 130, 20), 1.2);
    // the stump and the anvil
    b.form(null, P([36, 78], [84, 78], [88, 100], [32, 100]), 1.4);
    b.line('k', P([36, 78], [84, 78], [88, 100], [32, 100]), 1.7);
    for (const x of [42, 51, 60, 69, 78]) b.gouge('k', x, 81, x + (x - 60) * 0.08, 96, 0.9);
    b.form('k', S([10, 50, 1], [30, 48.6, 1], [94, 48.6, 1], [97, 50, 1], [97, 57, 1], [80, 60], [74, 66], [78, 74, 1], [86, 79, 1], [34, 79, 1], [42, 74, 1], [46, 66], [40, 60], [24, 57]), 1.6);
    b.cut(Z([34, 53], [92, 53]), 1.1);
    b.hole(star5(60, 65.6, 5.4));
    b.gouge(null, 16, 52, 30, 54.6, 0.9);
    // the hammer, on its way down
    b.at(54, 29, -0.42, 1, () => {
      b.form('a', L([[6, 0, 2.6], [30, 1, 2.9], [60, -1, 3.6]]), 1.3);
      b.form('k', S([-9, -13, 1], [7, -13, 1], [8, -5, 1], [7, 6, 1], [9, 14, 1], [-11, 14, 1], [-8, 6, 1], [-8, -5, 1]), 1.6);
      b.gouge(null, -5, -9, -5, 4, 1);
    });
    for (const [a, r] of [[-3.0, 26], [-2.72, 19], [-2.42, 25], [-0.62, 15], [-0.3, 21], [-0.06, 14]]) b.form('a', L([[56 + cos(a) * 10, 47 + sin(a) * 8, 0.5], [56 + cos(a) * r, 47 + sin(a) * r, 1.5]]), 0.8);
  } },
  // it fades, as it should
  breath: { inks: ['red', 'ice'], draw(b) {
    b.ink('k', R(0, 0, W, H));
    b.hole(R(7, 7, 106, 86));
    b.ink('b', R(8.4, 8.4, 103.2, 83.2));
    // cold corners that were never breathed on
    for (const [x, y, k, q] of [[8, 8, 1, 1], [112, 8, -1, 1], [8, 92, 1, -1], [112, 92, -1, -1]]) for (let i = 0; i < 7; i++) { const a = (i / 6) * PI * 0.5; b.gouge(null, x, y, x + cos(a) * k * (17 - (i % 2) * 5), y + sin(a) * q * (17 - (i % 2) * 5), 0.9); }
    const w = 5.4;
    b.cut(O(50, 44, 27), w);
    for (const x of [41, 59]) b.cut(Z([x, 33], [x, 41]), w * 1.06);
    b.cut(C([35, 50], [42, 59], [52, 61], [61, 57.4]), w);
    // where the glass was too wet
    for (const [x, y, l] of [[41, 41, 17], [30, 63, 14], [72, 60, 9]]) { b.cut(Z([x, y], [x, y + l]), 1.7); b.hole(O(x, y + l, 1.6)); }
    b.line('k', C([72.4, 29], [77.6, 40], [76.6, 50]), 0.8);
    b.line('k', C([37, 55.4], [44, 62.4], [53, 63.8]), 0.8);
    fist(b, 62.4, 58, 56, { turn: 0.42 });
  } },
  // the best one in town
  windshield: { inks: ['brass', 'denim'], draw(b) {
    b.ink('k', R(0, 0, W, H));
    const glass = S([14, 10, 1], [60, 6], [106, 10, 1], [115, 66, 1], [60, 71], [5, 66, 1]);
    b.form('b', glass, 1.4);
    b.each((c) => { c.save(); c.beginPath(); glass(c); c.clip(); });
    for (const [x, y, l] of [[12, 16, 34], [66, 13, 30], [20, 24, 22], [84, 24, 24]]) b.gouge(null, x, y, x + l, y, 1.2);
    b.form('a', P([-4, 44], [124, 44], [124, 76], [-4, 76]), 1);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.cut(Z([60 + s * (6 + i * 7), 44], [60 + s * (20 + i * 22), 78]), 0.9);
    b.form('k', P([56, 43.6], [64, 43.6], [96, 80], [24, 80]), 1);
    for (const [y, h, w] of [[47, 3, 0.9], [53, 4, 1.4], [61, 6, 2.2]]) b.hole(P([60 - w * 0.4, y], [60 + w * 0.4, y], [60 + w * 0.6, y + h], [60 - w * 0.6, y + h]));
    // the truck, a good way ahead
    b.form('k', P([53, 34], [67, 34], [66, 42.4], [54, 42.4]), 0.8);
    b.form('a', S([52.6, 34, 1], [56, 31], [60, 29.4], [65, 31.4], [67.4, 34, 1]), 0.4);
    for (const [x, y] of [[69, 38], [72, 35], [50, 39]]) b.form('k', O(x, y, 0.8), 0.4);
    // and the star, filled with silver
    const x = 87, y = 27;
    for (const [i, l] of [[0, 21], [1, 12], [2, 24], [3, 13], [4, 19], [5, 27], [6, 12], [7, 18], [8, 11], [9, 23]].map((q) => q)) { const a = i * 0.63 + 0.2; b.cut(Z([x, y], [x + cos(a + 0.05) * l * 0.5, y + sin(a + 0.05) * l * 0.5], [x + cos(a - 0.03) * l, y + sin(a - 0.03) * l]), 1.5); b.line('k', Z([x + cos(a) * 5, y + sin(a) * 5 + 0.9], [x + cos(a + 0.03) * l * 0.7, y + sin(a + 0.03) * l * 0.7 + 0.9]), 0.5); }
    b.cut(P(...Array.from({ length: 10 }, (_, i) => [x + cos(i * 0.63 + 0.2) * (i & 1 ? 6 : 8), y + sin(i * 0.63 + 0.2) * (i & 1 ? 6 : 8)])), 1.2);
    b.form(null, O(x, y, 3.4), 0.6);
    b.line('k', O(x, y, 3.4), 1);
    b.each((c) => c.restore());
    // the mirror, the dash, the wheel
    b.form('k', R(47, 6, 26, 9, 3), 1.1);
    b.hole(R(49.4, 8, 21.2, 5, 2));
    b.ink('b', R(50.4, 8.8, 19.2, 3.4, 1.4));
    b.cut(C([4, 77], [60, 81], [116, 77]), 1.2);
    b.cut(O(37, 100, 24, 20), 2.6);
    b.cut(O(37, 100, 18.6, 15), 1);
    b.cut(Z([37, 96], [37, 82]), 1.6);
    for (const u of [78, 92, 104]) b.cut(O(u, 89, 4), 1.1);
  } },
  // five letters
  'say-the-word': { inks: ['red', 'brass'], draw(b) {
    b.ink('b', R(0, 0, W, H));
    beams(b, null, 60, 62, 16, 130, 34, { w: 0.4 });
    b.text('a', 'YAHOO!', 60, 21, 34, { gap: 1.7, wide: 0.98 });
    const put = (s, w = 1.7) => { b.form(null, s, 1.3); b.line('k', s, w); };
    for (const k of [1, -1]) b.at(60, 0, 0, [k, 1], () => {
      b.form('k', L([[13, 88, 6.4], [27, 74, 5.2], [31, 53, 4.4]]), 1.3);
      put(O(31.6, 46.6, 5.4, 5.8));
      b.line('k', C([26.6, 45], [27.4, 41.6], [29.6, 41]), 1.4);
      for (const x of [31, 34]) b.line('k', Z([x, 41.6], [x, 44.6]), 0.9);
    });
    b.form('k', S([42, 106, 1], [43, 88], [51, 80], [60, 78.6], [69, 80], [77, 88], [78, 106, 1]), 1.3);
    b.cut(Z([60, 88], [60, 100]), 0.9);
    put(S([49.4, 58], [49.8, 70], [55, 78], [60, 79.4], [65, 78], [70.2, 70], [70.6, 58]));
    b.form('a', S([48, 77, 1], [60, 81.6], [72, 77, 1], [68, 85], [60, 92, 1], [52, 85]), 0.8);
    // eyes shut, mouth open
    for (const s of [-1, 1]) b.line('k', C([60 + s * 7.6, 65], [60 + s * 4.8, 62.8], [60 + s * 2.4, 65]), 1.5);
    b.ink('k', S([54.4, 68, 1], [60, 69], [65.6, 68, 1], [64, 74], [60, 76], [56, 74]));
    b.form('a', O(60, 74, 2.4, 1.3), 0);
    hat(b, 60, 59, 44, { gap: 1.2 });
  } },
  // a hundred, and he has had enough
  'bull-on-the-buckle': { inks: ['brass', 'red'], draw(b) {
    b.ink('b', R(0, 0, W, H));
    b.form('k', R(-2, 22, 130, 56), 1.4);
    for (const y of [26.4, 73.6]) for (let x = 0; x < 120; x += 6) b.cut(Z([x, y], [x + 3.6, y]), 1.1);
    for (const x of [6, 14.4, 105.6, 114]) b.form(null, O(x, 50, 2), 0.3);
    b.form('a', O(60, 50, 47, 37), 1.6);
    b.line('k', O(60, 50, 47, 37), 1.7);
    for (let i = 0; i < 56; i++) { const a = (i / 56) * TAU; b.line('k', Z([60 + cos(a) * 42, 50 + sin(a) * 32.6], [60 + cos(a + 0.07) * 45.4, 50 + sin(a + 0.07) * 35.6]), 1); }
    b.line('k', O(60, 50, 41, 31.6), 1.3);
    // the bull
    b.form('k', S([45, 38, 1], [34, 38], [25, 31], [23, 21.4, 1], [28.6, 27], [37, 30.4], [47, 31, 1]), 0.8);
    b.form('k', S([75, 38, 1], [86, 38], [95, 31], [97, 21.4, 1], [91.4, 27], [83, 30.4], [73, 31, 1]), 0.8);
    for (const s of [-1, 1]) b.form('k', S([60 + s * 15, 38, 1], [60 + s * 24, 41], [60 + s * 29, 47, 1], [60 + s * 20, 47], [60 + s * 14, 44, 1]), 0.7);
    b.form('k', S([46, 30], [53, 26.6], [60, 28], [67, 26.6], [74, 30], [76, 42], [71, 54], [71, 62], [67, 69], [60, 71], [53, 69], [49, 62], [49, 54], [44, 42]), 0.8);
    for (let i = 0; i < 7; i++) b.gouge(null, 52 + i * 2.6, 28 + (i % 2), 53.4 + i * 2.2, 37 + (i % 3) * 1.4, 0.8);
    for (const s of [-1, 1]) { b.hole(O(60 + s * 8.4, 44, 3, 2.3, s * 0.4)); b.ink('b', O(60 + s * 8, 44.2, 1.3)); b.cut(C([60 + s * 4, 41.6], [60 + s * 9, 39.6], [60 + s * 13, 42]), 1); b.hole(O(60 + s * 4.8, 62, 2.1, 1.6, -s * 0.5)); }
    b.cut(C([53, 56.6], [60, 58.4], [67, 56.6]), 1);
    b.cut(O(60, 68.6, 3.8, 3.4), 1.3);
    for (const s of [-1, 1]) for (const [u, v, r] of [[17, 65, 3.4], [23.4, 62.6, 4.4], [30.6, 58, 4]]) { b.form(null, O(60 + s * u, v, r), 0); b.line('k', C([60 + s * (u - r * 0.6), v + r * 0.5], [60 + s * u, v + r * 0.94], [60 + s * (u + r * 0.8), v + r * 0.5], [60 + s * (u + r * 0.94), v - r * 0.3]), 0.9); }
  } },
  // everybody in Calgary knows this one
  'one-line': { inks: ['red', 'ice'], draw(b) {
    b.ink('a', R(0, 0, W, H));
    for (let i = 0; i < 18; i++) { const x = b.rnd(-4, 104), y = b.rnd(6, 60); b.gouge(null, x, y, x + b.rnd(6, 16), y - b.rnd(1, 3), 0.5); }
    // the house waits for its roof
    const edge = (u) => 58 - 25 * u * u, run = (d, a, z) => Array.from({ length: 21 }, (_, i) => a + ((z - a) * i) / 20).map((u) => [51 + u * 42, edge(u) + d]);
    b.form('k', P(...run(3, -0.96, 0.96), [88, 88], [14, 88]), 1);
    for (let i = -8; i <= 8; i++) { const u = sin((i / 9) * 1.42); b.cut(Z([51 + u * 40.6, edge(u) + 9], [51 + u * 38, 82]), 1.2); }
    b.form('k', R(-2, 89, 130, 20), 1);
    b.gouge(null, 8, 94, 60, 93.4, 1);
    // one line, once round
    const line = [[91, 27, 1], [74, 31], [51, 33], [28, 31], [10, 25.6], [8, 31], [15, 41.4], [30, 52.6], [51, 58], [70, 53.6], [84, 43.6], [91.4, 33]];
    b.line('k', C(...line.map(([x, y, q]) => [x + 1, y + 1.8, q])), 6.4);
    b.cut(C(...line), 6.4);
    b.line('b', C(...line.slice(1).map(([x, y]) => [x, y + 1.5])), 1.1);
    fist(b, 90.4, 33.6, 50, { turn: 0.72, cuff: 'b' });
  } },
  // and one name comes up
  'names-in-the-hat': { inks: ['red', 'brass'], draw(b) {
    b.ink('a', R(0, 0, W, H));
    beams(b, null, 60, 60, 20, 130, 30, { w: 0.24, from: -PI, to: 0 });
    // midnight
    b.form('b', O(60, 23, 18), 1.6);
    b.form(null, O(60, 23, 15.2), 0);
    b.line('k', O(60, 23, 18), 1.6);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.line('k', Z([60 + cos(a) * 12.4, 23 + sin(a) * 12.4], [60 + cos(a) * 14.4, 23 + sin(a) * 14.4]), i % 3 ? 0.9 : 1.7); }
    b.line('k', Z([60, 24], [60, 14.4]), 2.4);
    b.line('k', Z([60.8, 24], [60.8, 11]), 1.1);
    b.ink('k', O(60, 23.4, 1.7));
    // the hat, open side up
    const crown = S([33, 66, 1], [33.4, 80], [37, 92], [46, 97], [54, 93.4], [60, 91.6], [66, 93.4], [74, 97], [83, 92], [86.6, 80], [87, 66, 1]);
    b.form(null, crown, 1.6);
    b.line('k', crown, 2);
    b.form('k', S([80, 68, 1], [87, 66, 1], [86.4, 80], [82.6, 92], [75, 96, 1], [79, 84]), 0);
    b.form('b', S([33, 67, 1], [60, 74], [87, 67, 1], [87, 74, 1], [60, 81], [33.4, 74, 1]), 0.9);
    b.form(null, S([10, 58, 1], [30, 55], [60, 54], [90, 55], [110, 58, 1], [94, 69], [60, 73], [26, 69]), 1.6);
    b.line('k', S([10, 58, 1], [30, 55], [60, 54], [90, 55], [110, 58, 1], [94, 69], [60, 73], [26, 69]), 2);
    b.form('k', O(60, 61.4, 27, 6), 0.4);
    // one of these is yours
    for (const [x, y, t, p] of [[22, 40, -0.5, null], [40, 48.6, 0.3, 'b'], [60, 51.4, -0.16, null], [81, 47.4, -0.4, 'b'], [98, 40, 0.5, null], [16, 20, 0.3, 'b'], [104, 18, -0.3, null], [35, 28, -0.9, null], [87, 29.6, 0.9, 'b']]) b.at(x, y, t, 1, () => {
      b.form(p, R(-6, -3.4, 12, 6.8), 0.9);
      b.line('k', R(-6, -3.4, 12, 6.8), 1.1);
      b.line('k', Z([-3.4, -0.6], [3.4, -0.6]), 0.8);
      b.line('k', Z([-3.4, 1.4], [1.4, 1.4]), 0.8);
    });
  } },
  // what the globe has to say about the year
  fortune: { inks: ['denim', 'brass'], draw(b) {
    b.ink('a', R(0, 0, W, H));
    stars(b, null, [[12, 14, 3], [28, 28, 2], [104, 12, 3], [96, 32, 2], [10, 50, 2], [112, 54, 2.4], [60, 7, 2]]);
    beams(b, null, 60, 44, 35, 60, 28, { w: 0.2, odd: 0.16 });
    b.form('k', S([34, 76, 1], [86, 76, 1], [90, 84], [98, 97, 1], [22, 97, 1], [30, 84]), 1.4);
    for (const x of [44, 60, 76]) b.cut(C([x, 79], [x + (x - 60) * 0.14, 87], [x + (x - 60) * 0.3, 96]), 1);
    b.form(null, O(60, 45, 33), 1.4);
    b.line('k', O(60, 45, 33), 2);
    b.form('b', star5(60, 45, 20, 8.6), 0.8);
    b.line('k', star5(60, 45, 20, 8.6), 1.1);
    for (const [x, y, u, v] of [[36, 58, 52, 70], [74, 24, 84, 36], [31, 46, 36, 62]]) b.gouge('a', x, y, u, v, 1.6, 2);
    b.form('b', R(33, 73, 54, 5.4, 2), 0.9);
  } },
};
