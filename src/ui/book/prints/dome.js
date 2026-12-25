import { C, H, L, O, P, R, S, W, Z, all, beams, dome, flame, ground, stars, trout } from '../cuts.js';

const { cos, sin, PI } = Math,
  TAU = PI * 2;

/** The top of the walls seen from the plaza: high at both ends, low in the middle, and the sky right above it. */
const saddle = (b, x, y, s, { wall = 'k', band = 'a', gap = 1.2 } = {}) => {
  const rim = (t) => y - s * (0.33 + 0.3 * t * t),
    run = (d, a, z) => Array.from({ length: 19 }, (_, i) => a + ((z - a) * i) / 18).map((t) => [x + t * s, rim(t) + d * s]);
  b.form(wall, P(...run(0, -1, 1), [x + s * 0.9, y], [x - s * 0.9, y]), gap);
  for (let i = -8; i <= 8; i++) {
    const t = sin((i / 9) * 1.42);
    b.cut(Z([x + t * 0.98 * s, rim(t) + 0.12 * s], [x + t * 0.915 * s, y - 0.09 * s]), s * 0.024);
  }
  b.form(band, P(...run(-0.05, -1.04, 1.04), ...run(0.055, 1.04, -1.04)), gap * 0.6);
};
/** A C on fire, in our own strokes: a round letter like a camp ring, and three flames that stand on it. */
const burningC = (b, p, x, y, s) => {
  b.at(x, y, 0, s / 40, () => {
    const arc = (r, a, z) => Array.from({ length: 25 }, (_, i) => a + ((z - a) * i) / 24).map((t) => [cos(t) * r, 7 + sin(t) * r]),
      ring = P(...arc(15.4, -0.66, -TAU + 0.66), ...arc(7, -TAU + 0.98, -0.98)),
      fire = [flame(-9.4, 0, 14, -2), flame(-1, -4, 18, 0), flame(7.6, -2, 12, 2)];
    b.hole(all(ring, ...fire), 1.6);
    for (const f of [ring, ...fire]) b.ink(p, f);
    for (const [u, v, q] of [
      [-9.2, -1.6, 6],
      [-0.8, -6.4, 8],
    ])
      b.hole(flame(u, v, q, 0));
  });
};

// prettier-ignore
export const domeGroup = {
  // the roof hangs from its own ring
  'under-the-roof': { inks: ['red', 'denim'], draw(b) {
    // seats all round
    b.ink('a', R(0, 0, W, H));
    for (let k = 0; k < 7; k++) {
      const y = 40 + k * 5.2 + k * k * 0.25;
      b.cut(C([-4, y - 6], [30, y], [60, y + 1.4], [90, y], [124, y - 6]), 1.2);
      for (let x = 2; x < 120; x += 4.2) b.cut(Z([x + (k & 1) * 2, y - 4.4 - Math.abs(x - 60) ** 2 * 0.0018], [x + (k & 1) * 2 + (x - 60) * 0.012, y - 0.8 - Math.abs(x - 60) ** 2 * 0.0018]), 0.8);
    }
    for (const x of [34, 86]) b.cut(Z([x, 36], [x + (x - 60) * 0.35, 78]), 2.4);
    // the ice
    b.form(null, S([-4, 104, 1], [6, 84, 1], [30, 78.6], [60, 77.4], [90, 78.6], [114, 84, 1], [124, 104, 1]), 1.2);
    b.line('k', C([6, 84], [30, 78.6], [60, 77.4], [90, 78.6], [114, 84]), 1.6);
    b.line('a', Z([60, 78], [60, 104]), 1.7);
    b.line('b', Z([38, 79], [27, 104]), 2);
    b.line('b', Z([82, 79], [93, 104]), 2);
    b.line('a', O(60, 90, 13, 4.6), 1.2);
    // the roof: cables both ways, and nothing that holds it up from below
    b.form('k', S([-4, -4, 1], [124, -4, 1], [124, 21, 1], [92, 31], [60, 34.6], [28, 31], [-4, 21, 1]), 1.4);
    for (const k of [0.34, 0.68]) b.cut(C([-4, 21 - 25 * k], [28, 31 - 26 * k], [60, 34.6 - 27 * k], [92, 31 - 26 * k], [124, 21 - 25 * k]), 1);
    for (let i = -5; i <= 5; i++) b.cut(Z([60 + i * 8, -4], [60 + i * 13, 35 - Math.abs(i) ** 2 * 0.44]), 1);
    for (const x of [22, 41, 79, 98]) { b.form('b', O(x, 26.6 + (Math.abs(x - 60) < 25 ? 3 : 0), 2.2), 0.7); beams(b, null, x, 28, 3, 44, 1, { w: 1, from: PI / 2 - 0.09 - (x - 60) * 0.004, to: PI / 2 + 0.09 - (x - 60) * 0.004 }); }
    // the clock
    b.line('k', Z([54, 30], [54, 42]), 0.9);
    b.line('k', Z([66, 30], [66, 42]), 0.9);
    b.form('k', P([48, 41], [72, 41], [70, 56], [50, 56]), 1.2);
    b.hole(R(51.6, 43.4, 16.8, 7));
    b.text('a', '2 : 1', 60, 47.2, 7.4);
    b.hole(R(53, 52, 14, 1.7));
  } },
  // you can hear it from the river
  'c-of-red': { inks: ['red', 'brass'], draw(b) {
    b.ink('k', R(0, 0, W, 70));
    beams(b, 'b', 60, 27, 20, 100, 24, { w: 0.4, odd: 0.25 });
    b.form('k', O(60, 27, 23), 1.2);
    burningC(b, 'a', 60, 25.6, 48);
    // from behind, because everybody looks at the ice
    const fan = (x, y, s, cap, up = 1) => {
      for (const k of [-1, 1]) {
        const h = k * up > 0 ? 1.22 : 1.06;
        b.form('a', L([[x + k * s * 0.36, y + s * 0.1, s * 0.15], [x + k * s * 0.6, y - s * 0.5, s * 0.12], [x + k * s * 0.47, y - s * h, s * 0.1]]), 0.7);
        b.form(null, O(x + k * s * 0.46, y - s * (h + 0.06), s * 0.13), 0.3);
        b.line('k', O(x + k * s * 0.46, y - s * (h + 0.06), s * 0.13), 0.9);
      }
      b.form('a', S([x - s * 0.56, y + s * 1.4, 1], [x - s * 0.54, y + s * 0.1], [x - s * 0.24, y - s * 0.16], [x + s * 0.24, y - s * 0.16], [x + s * 0.54, y + s * 0.1], [x + s * 0.56, y + s * 1.4, 1]), 0.9);
      b.form('k', O(x, y - s * 0.36, s * 0.25, s * 0.27), 0.9);
      if (!cap) return;
      b.form(cap, S([x - s * 0.29, y - s * 0.42, 1], [x - s * 0.25, y - s * 0.74], [x, y - s * 0.86], [x + s * 0.25, y - s * 0.74], [x + s * 0.29, y - s * 0.42, 1], [x, y - s * 0.36]), 0.5);
      b.cut(C([x - s * 0.28, y - s * 0.52], [x, y - s * 0.45], [x + s * 0.28, y - s * 0.52]), s * 0.07);
      b.form(cap, O(x, y - s * 0.93, s * 0.1), 0.4);
    };
    for (let i = 0; i < 9; i++) fan(2 + i * 14.6, 67, 9.6, i % 3 === 1 ? 'b' : null, i & 1 ? 1 : -1);
    for (let i = 0; i < 6; i++) fan(-2 + i * 24.6, 85, 16, i % 2 ? 'b' : i % 4 ? null : 'a', i & 1 ? -1 : 1);
  } },
  // it was in
  'red-light': { inks: ['red', 'brass'], draw(b) {
    b.ink('b', R(0, 0, W, 60));
    beams(b, null, 60, 21, 14, 120, 26, { w: 0.42 });
    // the lamp
    b.form('k', P([49, 32], [71, 32], [73, 38], [47, 38]), 1);
    b.form('a', S([50.6, 31, 1], [50.6, 18], [54, 11], [60, 9], [66, 11], [69.4, 18], [69.4, 31, 1]), 1.2);
    for (const x of [55.4, 60, 64.6]) b.cut(Z([x, 13], [x, 29]), 0.9);
    // boards and ice
    b.form('k', R(-2, 46, 130, 6), 1.2);
    b.form(null, R(-2, 53, 130, 50), 0);
    b.line('a', Z([-2, 88], [122, 88]), 2.2);
    for (let i = 0; i < 9; i++) b.gouge('k', b.rnd(0, 100), b.rnd(91, 96), b.rnd(20, 120), b.rnd(91, 96), 0.5);
    // the net, with a bulge where the puck went in
    const near = [[22, 87], [22, 45], [98, 45], [98, 87]], far = [[32, 80], [35, 53], [85, 53], [88, 80]];
    b.form(null, P(...near), 1);
    for (let i = 0; i <= 12; i++) { const u = i / 12; b.line('k', C([22 + 76 * u, 46], [35 + 50 * u, 53], [32 + 56 * u + (u > 0.6 ? 2.6 : 0), 70], [32 + 56 * u, 80]), 0.8); }
    for (let j = 1; j <= 8; j++) { const v = j / 8, y = 53 + 27 * v; b.line('k', C([22, 45 + 42 * v], [34 - 2 * v, y], [60, y + 0.8], [74, y + (j > 3 ? 2.4 : 0.4)], [86 + 2 * v, y], [98, 45 + 42 * v]), 0.8); }
    b.line('k', Z(...far, far[0]), 1.2);
    b.cut(Z(...near), 5.4);
    b.line('a', Z(...near), 3.6);
    b.form('k', S([68, 73, 1], [69, 70.4], [76, 69], [82.6, 70.6], [83.4, 74], [82, 77.4], [75, 79], [69, 77.2]), 1);
    b.gouge(null, 70.4, 72.8, 81, 72.4, 0.9);
    for (const [x, y, u, v] of [[48, 84, 64, 78], [44, 80, 62, 75.4], [54, 88, 66, 80.6]]) b.gouge('k', x, y, u, v, 0.8);
  } },
  // three steps, and it is still not all of it
  'the-hound': { inks: ['red', 'brass'], draw(b) {
    b.ink('b', R(0, 0, W, H));
    for (let i = 0; i < 9; i++) b.cut(Z([i * 14 + 2, -2], [i * 14 + 2, 66]), 1);
    // stairs
    const step = (i) => [46 + i * 25, 52 + i * 14];
    b.form('k', P([-3, 52], [46, 52], [46, 66], [71, 66], [71, 80], [96, 80], [96, 94], [124, 94], [124, 104], [-3, 104]), 1.4);
    for (let i = 0; i < 4; i++) { const [x, y] = step(i); b.gouge(null, i ? x - 23 : 2, y + 3, x - 2, y + 3, 1.1); b.gouge(null, x - 3, y + 5, x - 3, y + 13, 0.8); }
    // the tongue comes down like a carpet
    const tongue = [[37, 31], [42, 38], [44, 47], [46.6, 51], [51, 56], [52.6, 63], [62, 64], [70, 65.4], [74.4, 71], [76, 77.4], [86, 78.4], [94, 79.6], [99, 85], [100.4, 90], [104, 92]];
    b.form('a', L(tongue.map(([x, y], i) => [x, y, 5 + i * 0.1])), 1.3);
    b.cut(C(...tongue.slice(1, -1)), 0.9);
    // a very good dog
    const put = (s, w = 1.5) => { b.form(null, s, 1.3); b.line('k', s, w); };
    put(L([[7, 50, 2.6], [2, 44, 2.4], [4, 36, 1.8]]));
    put(S([8, 51.4, 1], [5, 40], [10, 28], [20, 23], [32, 27], [37, 38], [35, 51.4, 1]));
    put(L([[29, 34, 4], [31, 43, 3.6], [31, 49.6, 3.8]]));
    put(L([[21, 35, 4], [21, 43, 3.6], [22, 49.6, 3.8]]));
    b.form('a', S([14, 27, 1], [24, 30.4], [36, 27, 1], [35, 30.6, 1], [24, 34], [14, 30.6, 1]), 0.8);
    put(S([14, 18], [17, 8], [27, 4.6], [36, 8], [40, 15], [48, 18.4], [49.6, 24], [45, 29], [34, 30.4], [22, 29], [15, 25]));
    b.form('k', S([13.6, 9, 1], [20, 8], [21, 16], [18.6, 26], [12.6, 29.6], [8, 25], [8.6, 15]), 0.9);
    b.ink('k', O(47.4, 19.4, 3.4, 2.7));
    b.ink('k', O(33.6, 14.4, 1.9, 2.3));
    b.hole(O(34.2, 13.6, 0.7));
    b.line('k', C([30, 9.4], [33.4, 8], [37, 9.6]), 1.5);
    b.line('k', C([46, 24], [40, 27.4], [33, 25], [30, 21.4]), 1.4);
    b.form('a', S([35.4, 26, 1], [42.6, 26, 1], [44.4, 33], [38, 35]), 0);
    for (const [x, y] of [[40, 22.6], [37, 23.4], [42.6, 21.6]]) b.ink('k', O(x, y, 0.5));
  } },
  // brought home to this roof
  'spring-of-89': { inks: ['red', 'brass'], draw(b) {
    b.ink('k', R(0, 0, W, H));
    beams(b, null, 50, 48, 30, 110, 28, { w: 0.2, odd: 0.2 });
    b.form('k', S([-4, -4, 1], [124, -4, 1], [124, 8, 1], [92, 14], [50, 16], [20, 14], [-4, 8, 1]), 1.2);
    b.cut(C([-4, 2], [50, 9], [124, 2]), 1.1);
    for (let i = -6; i <= 8; i++) b.cut(Z([50 + i * 8, -4], [50 + i * 9.4, 18]), 0.9);
    // the banner
    const flag = S([20, 22, 1], [48, 24.4], [76, 22, 1], [75, 54], [76, 82, 1], [62, 77, 1], [48, 86, 1], [34, 77, 1], [20, 82, 1], [21, 54]);
    b.form('a', flag, 1.8);
    b.form('b', R(16, 18.4, 64, 2.6), 0.9);
    b.cut(C([24, 27.4], [48, 29.6], [72, 27.4]), 0.9);
    b.text('b', '89', 48, 51, 45, { gap: 1 });
    stars(b, null, [[48, 74, 4], [36, 71.4, 2.4], [60, 71.4, 2.4]]);
    // a tall cup with room for a lot of names
    const cup = all(S([82, 97, 1], [116, 97, 1], [115, 92, 1], [111, 91, 1], [111, 62, 1], [107, 58, 1], [104, 56], [103, 51], [108, 47], [112, 41], [113, 34, 1], [85, 34, 1], [86, 41], [90, 47], [95, 51], [94, 56], [91, 58, 1], [87, 62, 1], [87, 91, 1], [83, 92, 1]));
    b.form('b', cup, 1.6);
    for (const y of [64, 71, 78, 85]) { b.cut(Z([88, y], [110, y]), 1.2); for (let i = 0; i < 6; i++) b.line('k', Z([89.4 + i * 3.5, y + 2.4], [91.6 + i * 3.5, y + 2.4]), 0.8); for (let i = 0; i < 5; i++) b.line('k', Z([90.6 + i * 3.6, y + 4.6], [92.6 + i * 3.6, y + 4.6]), 0.8); }
    b.cut(Z([84, 92], [114, 92]), 1.1);
    b.cut(C([86.4, 38], [99, 40], [111.6, 38]), 1.1);
    b.gouge('k', 107, 41, 101.6, 49, 1);
    b.hole(S([88.6, 40, 1], [91, 40.4, 1], [94, 47], [92.6, 47]));
    for (const [x, y, t, q] of [[10, 30, 0.4, 'a'], [86, 26, 1, 'b'], [98, 24, 2, 'a'], [110, 27, 0.7, null], [8, 52, 1.2, 'b'], [13, 70, 0.2, null], [8, 88, 0.9, 'a'], [28, 91, 2.2, 'b'], [66, 91, 0.6, 'a'], [80, 50, 1.5, 'a'], [49, 93, 0.1, null], [81, 74, 0.5, 'b']]) b.at(x, y, t, 1, () => b.form(q, R(-2.1, -1, 4.2, 2), 0.6));
  } },
  // it deserves a frame
  moustache: { inks: ['rust', 'brass'], draw(b) {
    b.ink('a', R(0, 0, W, H));
    for (let i = 0; i < 16; i++) b.cut(Z([i * 8, -2], [i * 8, 104]), i & 1 ? 3.4 : 1);
    b.form('b', O(60, 51, 50, 39), 1.6);
    b.line('k', O(60, 51, 50, 39), 1.4);
    b.line('k', O(60, 51, 42.6, 31.8), 1.4);
    for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU; b.line('k', Z([60 + cos(a) * 44.4, 51 + sin(a) * 33.6], [60 + cos(a + 0.05) * 48, 51 + sin(a + 0.05) * 37]), 0.9); }
    b.hole(O(60, 51, 41.6, 30.8));
    b.form('b', S([54, 13, 1], [57, 8], [60, 10.4], [63, 8], [66, 13, 1], [60, 15]), 0.8);
    b.line('k', Z([60, 9.6], [60, 2]), 0.8);
    // it combs itself
    for (const s of [1, -1]) b.at(60, 50, 0, [s, 1], () => {
      const half = S([0.7, -5, 1], [6, -13], [15, -14], [23, -7], [29, 0], [34, 0], [36.4, -5], [34, -9], [30.4, -7.6, 1], [31.6, -13], [38, -11.6], [40, -3], [35, 8], [24, 15], [11, 14.6], [0.7, 6, 1]);
      b.form('a', half, 1);
      b.line('k', half, 1.3);
      for (const l of [[[3, -4], [12, -7], [21, 0], [31, 4], [37, -2]], [[3, 0], [12, -1], [20, 5], [29, 7.6]], [[3, 4], [11, 5], [18, 9.4], [24, 11]], [[7, -10], [15, -10], [22, -4]]]) b.line('k', C(...l), 0.85);
    });
    b.line('k', C([51, 71], [60, 74.4], [69, 71]), 1.4);
  } },
  // the river came to see a game
  'high-water': { inks: ['red', 'denim'], draw(b) {
    const row = (y, s, p) => { for (let x = -6 + (Math.round(y) % 2) * s * 0.5; x < 124; x += s) { b.form(p, S([x + s * 0.08, y, 1], [x + s * 0.1, y - s * 0.62], [x + s * 0.2, y - s * 0.78], [x + s * 0.72, y - s * 0.78], [x + s * 0.82, y - s * 0.62], [x + s * 0.84, y, 1]), 0.35); b.gouge(null, x + s * 0.24, y - s * 0.56, x + s * 0.66, y - s * 0.58, s * 0.05); } b.form('k', R(-2, y + 0.6, 130, s * 0.13), 0.4); };
    row(12, 9, 'a'); row(22.6, 10, 'a'); row(34.6, 11.4, 'a'); row(48, 13, 'a');
    b.form('b', S([-5, 106, 1], [-5, 53, 1], [6, 50.6], [16, 53.6], [27, 50.4], [38, 53.4], [50, 50.6], [61, 53.6], [73, 50.4], [84, 53.4], [96, 50.6], [107, 53.6], [125, 50.6, 1], [125, 106, 1]), 1.2);
    // seats shine through
    for (const [y, s] of [[69, 14.6], [86, 16.4]]) for (let x = -6; x < 124; x += s) b.line('k', C([x + s * 0.1, y], [x + s * 0.12, y - s * 0.6], [x + s * 0.24, y - s * 0.76], [x + s * 0.7, y - s * 0.76], [x + s * 0.8, y - s * 0.6], [x + s * 0.82, y]), 1);
    for (let i = 0; i < 20; i++) { const y = b.rnd(58, 95), x = b.rnd(-6, 104); b.cut(C([x, y], [x + 5, y - 1.8], [x + 10, y + 0.4], [x + 15, y - 1.4]), 0.9); }
    b.at(74, 75, -0.16, [27, -27], () => trout(b, 'k', { gap: 0.045 }));
    for (const [x, y, r] of [[95, 66, 1.8], [98, 60.6, 1.3], [94.6, 57, 0.9]]) { b.hole(O(x, y, r)); b.ink('b', O(x, y, r * 0.5)); }
  } },
  // on a clear evening, on the way home
  'sun-in-the-saddle': { inks: ['red', 'brass'], draw(b) {
    b.ink('b', R(0, 0, W, 80));
    beams(b, null, 60, 45, 17, 130, 36, { w: 0.4, odd: 0.42 });
    b.form('a', O(60, 45, 16), 1.6);
    for (let i = 0; i < 4; i++) b.gouge(null, 48 + i * 2.4, 50 + i * 2.6, 72 - i * 2, 50.4 + i * 2.6, 0.8);
    saddle(b, 60, 82, 52, { band: 'a' });
    ground(b, 'k', [[0, 83], [30, 81.4], [60, 82.4], [90, 81.4], [118, 83]], 1);
    for (let i = 0; i < 9; i++) { const x = b.rnd(-4, 96); b.gouge(null, x, 86 + i * 1.3, x + b.rnd(12, 30), 86.4 + i * 1.3, 0.8); }
    for (const [x, y, s] of [[22, 20, 1], [31, 15, 0.8], [98, 24, 0.9]]) b.line('k', C([x - 5 * s, y - 2 * s], [x - 2 * s, y - 2.6 * s], [x, y], [x + 2 * s, y - 2.6 * s], [x + 5 * s, y - 2 * s]), 1.1);
    // somebody on the way home
    b.form('k', L([[24, 88, 1.2], [24, 82, 1.8], [24.2, 78.6, 1.3]]), 0.7);
    b.form('k', O(24.4, 76.2, 1.7), 0.5);
  } },
  // same roof, same seats, and a reason to come
  'second-life': { inks: ['red', 'brass'], draw(b) {
    b.ink('b', R(0, 0, W, 76));
    beams(b, null, 60, 30, 20, 120, 30, { w: 0.34, odd: 0.4 });
    b.form('a', S([60, 37, 1], [46.6, 25.4], [44, 15.6], [49.4, 9.4], [55.6, 9.8], [60, 15.4, 1], [64.4, 9.8], [70.6, 9.4], [76, 15.6], [73.4, 25.4]), 1.6);
    b.gouge(null, 49, 19, 52, 13, 1.6);
    dome(b, 60, 80, 47, { roof: 'a', wall: 'k', band: 'k', lit: 'b' });
    b.form(null, R(-2, 80, 130, 30), 0);
    // flags
    for (const [x, y, w] of [[14, 60, 1], [32, 53, -1], [88, 53, 1], [106, 60, -1]]) { b.line('k', Z([x, y], [x, y - 17]), 1.3); b.form('a', P([x, y - 17], [x + w * 10, y - 14], [x, y - 10]), 0.6); }
    // everybody who had the same idea
    for (let i = 0; i < 9; i++) {
      const x = 8 + i * 13, y = 96, p = i % 3 === 1 ? 'a' : i % 3 ? 'b' : 'k', tall = [0, 1.4, -1.8, 0.6, -2.4, 1][i % 6];
      if (i < 8) b.line(p === 'b' ? 'k' : p, C([x + 2.4, y - 9 - tall], [x + 6.4, y - 5.4], [x + 10.6, y - 9]), 1.7);
      b.form(p, S([x - 3, y - 9.4 - tall], [x, y - 11.4 - tall], [x + 3, y - 9.4 - tall], [x + 3.6, y + 6, 1], [x - 3.6, y + 6, 1]), 0.7);
      b.form(null, O(x, y - 14.4 - tall, 2.6), 0.5);
      b.line('k', O(x, y - 14.4 - tall, 2.6), 1.1);
    }
    stars(b, null, [[16, 14, 3], [100, 12, 3.4], [28, 30, 2], [94, 30, 2]]);
  } },
};
