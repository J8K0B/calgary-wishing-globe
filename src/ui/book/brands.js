// The brands: what a hot iron can write. Nothing here knows about the page, so the worker, the interface and a test may all use it.
//
// A real brand can be read aloud, and it is read from the left, from the top, and from the outside in: a letter or a sign, and what has happened to it.
// Lazy: it lies down. Rocking: it stands on a rocker. Flying: it has wings. Running, walking, tumbling: just so. A bar, a box, a circle, a rafter.
// The smith bends one bar for as long as he can. Where he would have to weld a second one on he leaves a gap, or the heat gathers there and the brand
// comes out as a blot. That gap, one weight of line and round ends are what makes forty-two brands one family.
//
//   strokesOf(id, letter)          the strokes of a secret's brand, in a box from -50 to 50, y down. letter: for the brick, which has the visitor's initial
//   readsOf(entry, letter)         how it is read
//   ownBrand(style, letter)        a brand for somebody's own initial: { reads, strokes }     STYLES: what it may be
//   initialOf(name)                the letter of a name an iron can write, or ''
//   lay(c, strokes)                puts them on a canvas context as one path, to be stroked with WEIGHT       pathOf(strokes)   the same for an SVG
//   flat(strokes)                  as straight pieces [x0, y0, x1, y1, ...], for whoever needs distances
//
// A stroke is a list: where it begins, [x, y], and then pieces, [x, y] straight or [x1, y1, x2, y2, x, y] bent.
export const WEIGHT = 9.2;
const GAP = 3.4, //                       what stays free between two bars
  STEP = WEIGHT + GAP; //                 and so from the middle of a bar to the end of its neighbour
const { sin, cos, PI, tan, abs, min, max } = Math,
  DEG = PI / 180;

// ---- bending and moving bars -------------------------------------------------------------------------------------------------
const f1 = (v) => Math.round(v * 100) / 100;
/** Every point of every stroke through fn(x, y) -> [x, y]. */
const map = (strokes, fn) =>
  strokes.map((s) => s.map((p) => Array.from({ length: p.length / 2 }, (_, i) => fn(p[2 * i], p[2 * i + 1])).flat()));
const move = (s, x, y, k = 1, q = k) => map(s, (a, b) => [a * k + x, b * q + y]);
const turn = (s, deg, k = 1) => {
  const c = cos(deg * DEG) * k,
    d = sin(deg * DEG) * k;
  return map(s, (x, y) => [x * c - y * d, x * d + y * c]);
};
const mirror = (s) => map(s, (x, y) => [-x, y]);
const slant = (s, by) => map(s, (x, y) => [x - y * by, y]);
/** Part of a circle or an ellipse, from a0 to a1 degrees. 0 is to the right, 90 is down. */
function arc(x, y, rx, ry, a0, a1) {
  const n = max(1, Math.ceil(abs(a1 - a0) / 90)),
    d = ((a1 - a0) / n) * DEG,
    k = (4 / 3) * tan(d / 4),
    out = [[x + rx * cos(a0 * DEG), y + ry * sin(a0 * DEG)]];
  for (let i = 0; i < n; i++) {
    const a = a0 * DEG + i * d,
      b = a + d;
    out.push([
      x + rx * (cos(a) - k * sin(a)),
      y + ry * (sin(a) + k * cos(a)),
      x + rx * (cos(b) + k * sin(b)),
      y + ry * (sin(b) - k * cos(b)),
      x + rx * cos(b),
      y + ry * sin(b),
    ]);
  }
  return out;
}
const ring = (x, y, r, q = r) => arc(x, y, r, q, -90, 270);
const line = (...p) => p.reduce((o, v, i) => (i & 1 ? (o.at(-1).push(v), o) : (o.push([v]), o)), []);
/** One bar after another without a joint: the second goes on where the first ends. */
const on = (a, ...b) => [...a, ...b.flatMap((s) => s.slice(1))];
/** Strokes, moved and scaled so that they fill a box w x h round x, y. The iron keeps its weight. */
function fit(strokes, x, y, w, h) {
  const [x0, y0, x1, y1] = bounds(strokes),
    k = min((w - WEIGHT) / max(1e-3, x1 - x0), (h - WEIGHT) / max(1e-3, y1 - y0));
  return map(strokes, (a, b) => [(a - (x0 + x1) / 2) * k + x, (b - (y0 + y1) / 2) * k + y]);
}
function bounds(strokes) {
  let b = [1e9, 1e9, -1e9, -1e9];
  const q = flat(strokes);
  for (let i = 0; i < q.length; i += 2) b = [min(b[0], q[i]), min(b[1], q[i + 1]), max(b[2], q[i]), max(b[3], q[i + 1])];
  return b;
}
export function flat(strokes, fine = 9) {
  const out = [];
  for (const s of strokes) {
    let [x, y] = s[0];
    for (const p of s.slice(1)) {
      if (p.length === 2) {
        out.push(x, y, p[0], p[1]);
        [x, y] = p;
        continue;
      }
      const [x1, y1, x2, y2, x3, y3] = p;
      let u = x,
        v = y;
      for (let i = 1; i <= fine; i++) {
        const t = i / fine,
          r = 1 - t,
          a = r * r * r,
          b = 3 * r * r * t,
          c = 3 * r * t * t,
          d = t * t * t,
          nx = a * x + b * x1 + c * x2 + d * x3,
          ny = a * y + b * y1 + c * y2 + d * y3;
        out.push(u, v, nx, ny);
        u = nx;
        v = ny;
      }
      [x, y] = [x3, y3];
    }
  }
  return out;
}

// ---- letters and figures, 60 high round 0, 0 ---------------------------------------------------------------------------------
const POST = -17; // where the upright of a B, D, E stands
const EIGHT = [[4.5, -2.5], [20, -9, 18, -30, 0, -30], [-18, -30, -20, -9, -4.5, -2.5], [-24, 5, -23, 30, 0, 30], [23, 30, 24, 5, 4.5, -2.5], [1.5, -3.8, -1.5, -3.8, -4.5, -2.5]]; // prettier-ignore
const LETTERS = {
  A: () => [line(-21, 30, 0, -30, 21, 30), line(-3, 13, 3, 13)],
  B: () => [line(POST, -30, POST, 30), [[POST + STEP, -30], [2, -30], [20, -30, 20, -2, 4, -2], [24, -2, 24, 30, 2, 30], [POST + STEP, 30]]], // prettier-ignore
  C: () => [arc(0, 0, 25, 30, -48, -312)],
  D: () => [
    line(POST, -30, POST, 30),
    [
      [POST + STEP, -30],
      [-1, -30],
      [30, -30, 30, 30, -1, 30],
      [POST + STEP, 30],
    ],
  ],
  E: () => [line(17, -30, POST, -30, POST, 30, 17, 30), line(POST + STEP, 0, 12, 0)],
  F: () => [line(18, -30, POST, -30, POST, 30), line(POST + STEP, 0, 12, 0)],
  G: () => [
    [
      [20, -19],
      [13, -33, -25, -37, -25, 0],
      [-25, 37, 24, 36, 24, 4],
      [6, 4],
    ],
  ],
  H: () => [line(-19, -30, -19, 30), line(19, -30, 19, 30), line(-19 + STEP, 0, 19 - STEP, 0)],
  I: () => [line(-14, -30, 14, -30), line(0, -30 + STEP, 0, 30 - STEP), line(-14, 30, 14, 30)],
  J: () => [on(line(14, -30, 14, 11), arc(-2, 11, 16, 19, 0, 168))],
  K: () => [line(POST, -30, POST, 30), line(19, -30, POST + STEP + 1.5, 0, 19, 30)],
  L: () => [line(-16, -30, -16, 30, 18, 30)],
  M: () => [line(-25, 30, -25, -30, 0, 10, 25, -30, 25, 30)],
  N: () => [line(-19, 30, -19, -30, 19, 30, 19, -30)],
  O: () => [ring(0, 0, 26, 30)],
  P: () => [
    line(POST, -30, POST, 30),
    [
      [POST + STEP, -30],
      [2, -30],
      [24, -30, 24, 4, 2, 4],
      [POST + STEP, 4],
    ],
  ],
  Q: () => [arc(0, -2, 25, 28, 74, 384), line(7, 10, 24, 32)],
  R: () => [
    line(POST, -30, POST, 30),
    [
      [POST + STEP, -30],
      [2, -30],
      [23, -30, 23, 2, 2, 2],
      [POST + STEP, 2],
    ],
    line(7.5, 14, 19, 30),
  ],
  S: () => [
    [
      [19, -21],
      [13, -33.5, -19, -34, -19, -15],
      [-19, 2, 20, -4, 20, 15],
      [20, 34, -14, 34, -21, 20],
    ],
  ],
  T: () => [line(-23, -30, 23, -30), line(0, -30 + STEP, 0, 30)],
  U: () => [on(line(-19, -30, -19, 10), arc(0, 10, 19, 20, 180, 0), line(19, 10, 19, -30))],
  V: () => [line(-22, -30, 0, 30, 22, -30)],
  W: () => [line(-30, -30, -16, 30, 0, -16, 16, 30, 30, -30)],
  X: () => [line(-20, -30, 20, 30), line(20, -30, 7.6, -11.4), line(-7.6, 11.4, -20, 30)],
  Y: () => [line(-22, -30, 0, 2, 22, -30), line(0, 2 + STEP + 1, 0, 30)],
  Z: () => [line(-19, -30, 19, -30, -19, 30, 19, 30)],
  0: () => [ring(0, 0, 20, 30)],
  1: () => [line(-11, -19, 2, -30, 2, 30)],
  2: () => [on(arc(0, -13, 18, 17, -165, 20), [[], [12, 6, -19, 18, -19, 30], [20, 30]])],
  3: () => [on(arc(-1, -15, 17, 15, -150, 90)), on(arc(-1, 13.5, 19, 16.5, -62, 150))],
  4: () => [line(9, 30, 9, -30, -22, 13, 9 - STEP, 13), line(9 + STEP, 13, 23, 13)],
  5: () => [on(line(17, -30, -14, -30, -16, -4), [[], [4, -16, 21, -6, 21, 11], [21, 34, -10, 35, -19, 20]])],
  6: () => turn(LETTERS[9](), 180),
  7: () => [line(-19, -30, 20, -30, -5, 30)],
  8: () => [EIGHT],
  9: () => [
    arc(0, -13, 18, 17, 20, 350),
    [
      [18, -13],
      [20, 10, 14, 30, -9, 30],
    ],
  ],
};

/** What an iron can write of a letter: without its accents, and only from this alphabet. Other alphabets are drawn from a typeface, see burn.js. */
const bare = (ch) => ({ Ø: 'O', Ł: 'L', Đ: 'D', Ð: 'D', Æ: 'A', Œ: 'O', Þ: 'P', ß: 'S', İ: 'I', ı: 'I' })[ch] ?? ch.normalize('NFD')[0];
export function initialOf(name) {
  const t = String(name ?? '').normalize('NFC').trim(), // prettier-ignore
    ch = [...t].find((g) => /[\p{L}\p{N}]/u.test(g)) || '',
    up = bare(ch.toLocaleUpperCase('en'));
  return LETTERS[up] ? up : '';
}
const letter = (ch) => (LETTERS[ch] ?? LETTERS.C)();
export const lettersOf = letter;

// ---- what happens to them ----------------------------------------------------------------------------------------------------
const bar = (y, half = 30) => line(-half, y, half, y);
const rocker = (y, half = 38, deep = 13) => [
  [-half, y - deep],
  [-half * 0.5, y + deep * 0.34, half * 0.5, y + deep * 0.34, half, y - deep],
];
const rafter = (x, y, half, high) => line(x - half, y + high, x, y, x + half, y + high);
const box = (w, h, r = 7) => {
  const k = r * 0.45;
  return [[-w + r, -h], [w - r, -h], [w - k, -h, w, -h + k, w, -h + r], [w, h - r], [w, h - k, w - k, h, w - r, h], [-w + r, h], [-w + k, h, -w, h - k, -w, h - r], [-w, -h + r], [-w, -h + k, -w + k, -h, -w + r, -h]]; // prettier-ignore
};
/** Two feathers on each side, the long one on top. x: how far from the middle they begin, y: how high. */
const wings = (x, y) => {
  const one = [
    [
      [x, y],
      [x + 9, y - 0.5, 42, y - 4, 48, y - 15],
    ],
    [
      [x, y + STEP + 2],
      [x + 7, y + STEP + 1.5, 36, y + STEP - 1, 41, y + STEP - 8],
    ],
  ];
  return [...one, ...mirror(one)];
};
const star = (x, y, R, r = R * 0.42, first = -90) => {
  const p = Array.from({ length: 11 }, (_, i) => {
    const a = (first + i * 36) * DEG,
      q = i & 1 ? r : R;
    return [x + cos(a) * q, y + sin(a) * q];
  });
  return p;
};
const rays = (x, y, r0, r1, list) =>
  list.map((a) => line(x + cos(a * DEG) * r0, y + sin(a * DEG) * r0, x + cos(a * DEG) * r1, y + sin(a * DEG) * r1));
const wave = (y, half, high, n) => {
  const w = (2 * half) / n,
    out = [[-half, y]];
  for (let i = 0; i < n; i++) {
    const x = -half + i * w,
      d = i & 1 ? 1 : -1;
    out.push([x + w * 0.37, y + d * high * 1.32, x + w * 0.63, y + d * high * 1.32, x + w, y]);
  }
  return out;
};
const hat = [
  [
    [-20, 5],
    [-24, -14, -21, -31, -12, -31],
    [-5, -31, -5, -24, 0, -24],
    [5, -24, 5, -31, 12, -31],
    [21, -31, 24, -14, 20, 5],
  ],
  [
    [-45, 0],
    [-38, 14, -20, 18.5, 0, 18.5],
    [20, 18.5, 38, 14, 45, 0],
  ],
];
/** The roof line of the Dome from the plaza, walls and all, drawn without lifting the hand. */
const saddle = [
  [
    [-27, 26],
    [-45, -26],
    [-24, 5, 24, 5, 45, -26],
    [27, 26],
  ],
];

// ---- the forty-two -----------------------------------------------------------------------------------------------------------
const pair = (a, b, x = 20, k = 0.82) => [...move(letter(a), -x, 0, k), ...move(letter(b), x, 0, k)];
export const BRANDS = {
  // Stampede
  'white-hat': () => [...move(hat, 0, -5), bar(33, 27)],
  pancakes: () => [bar(-25, 36), bar(0, 36), bar(25, 36)],
  'half-mile': () => [ring(0, 0, 41), ring(0, 0, 7), ...rays(0, 0, 7 + STEP, 40, [0, 45, 90, 135, 180, 225, 270, 315])],
  'eight-seconds': () => turn(move([EIGHT], 0, 0, 1.18, 1.36), 36),
  'midway-wheel': () => [ring(0, 0, 44), star(0, 2, 31, 13.5)],
  'fancy-roper': () => [
    [
      [-2, 14],
      [-24, 14, -36, 0, -27, -17],
      [-18, -34, 16, -46, 33, -33],
      [50, -20, 34, 6, 12, 12],
    ],
    [
      [-1, 14],
      [-8, 26, 6, 34, -6, 41],
      [-17, 47, -30, 39, -42, 30],
    ],
  ],
  'elbow-camp': () => [
    [
      [37, -42],
      [24, -36, 38, -20, 22, -12],
      [6, -4, 0, 2, 6, 14],
      [12, 26, -8, 30, -2, 44],
    ],
    [
      [-40, -36],
      [-28, -36, -33, -19, -21, -16],
      [-13, -14, -14, -5, -8, -1],
    ],
  ],
  'night-herd': () => [...fit(letter('H'), 0, 0, 38, 72), ...wings(27, -14)],
  // The Dome and the Flames
  'under-the-roof': () => [rafter(0, -40, 42, 25), ...move(letter('S'), 0, 16, 0.92)],
  // the mark of the house, as it hangs on the gate: a C with two small hooks on a rocker
  'c-of-red': () => [
    arc(0.7, -11, 23, 23, -44, -316),
    line(18.5, -37, 18.5, -22),
    line(18.5, 0, 18.5, 14.5),
    [
      [-37, 22],
      [-18, 46.5, 18, 46.5, 37, 22],
    ],
  ],
  'red-light': () => turn(letter('G'), 90, 1.36),
  'the-hound': () => [
    [
      [-22, -40],
      [-40, -44, -50, -14, -39, 5],
    ],
    [
      [22, -40],
      [40, -44, 50, -14, 39, 5],
    ],
    line(-6, -15, 6, -15),
    [
      [-23, -4],
      [-19, 8, -3, 8, 0, -2],
      [3, 8, 19, 8, 23, -4],
    ],
    [
      [-12, 19],
      [-12, 32],
      [-12, 49, 12, 49, 12, 32],
      [12, 19],
    ],
  ],
  'spring-of-89': () => [...move(pair('8', '9', 20, 0.9), 0, -11), bar(35, 38)],
  moustache: () => [
    [
      [-36, -12],
      [-33, -24, -50, -25, -47, -8],
      [-43, 15, -12, 25, 0, 7],
      [12, 25, 43, 15, 47, -8],
      [50, -25, 33, -24, 36, -12],
    ],
    [
      [-27, -1],
      [-21, -8, -19, -16, -10, -14],
      [-5, -13, -3, -9.5, 0, -9.5],
      [3, -9.5, 5, -13, 10, -14],
      [19, -16, 21, -8, 27, -1],
    ],
  ],
  'high-water': () => [wave(-24, 40, 9, 4), wave(-2, 40, 9, 4), bar(24, 40)],
  'sun-in-the-saddle': () => [
    ring(0, -10, 14),
    ...rays(0, -10, 14 + STEP, 14 + STEP + 6.5, [-180, -144, -108, -72, -36, 0]),
    rocker(41, 44, 22),
  ],
  'second-life': () => [
    ...move(saddle, 0, 17, 1, 0.82),
    [
      [0, -5],
      [-33, -25, -19, -54, 0, -36],
      [19, -54, 33, -25, 0, -5],
    ],
  ],
  // The Winter of '88
  'hidy-and-howdy': () => [
    ...[-43, -18, 18, 43].map((x) => line(x, -31, x, 31)),
    [
      [-43, -5],
      [-18, -5],
      [-9, -5, -9, 10, 0, 10],
      [9, 10, 9, -5, 18, -5],
      [43, -5],
    ],
  ],
  'tower-flame': () => [
    line(-27, 2, 27, 2),
    line(0, 2 + STEP, 0, 45),
    [
      [-9, -12],
      [-24, -22, -8, -31, 1, -47],
      [3, -36, 22, -26, 10, -12],
    ],
  ],
  'four-from-jamaica': () => [
    ...slant(move(letter('4'), 4, -9, 1), 0.26),
    [
      [-44, 38],
      [28, 38],
      [41, 38, 47, 29, 44, 18],
    ],
  ],
  'the-eagle': () => [...fit(letter('E'), 0, 0, 38, 72), ...wings(27, -14)],
  'figure-eight': () => [...move([EIGHT], -13, 0, 1.24, 1.42), ...move([EIGHT], 13, 0, 1.24, 1.42)],
  'your-brick': (ch) => [box(43, 34), ...fit(letter(ch), 0, 0, 60, 44)],
  'eighty-eight': () => [...move([EIGHT], -20, -13, 0.88), ...move([EIGHT], 20, -13, 0.88), rocker(41, 42, 14)],
  // Calgary
  'snow-with-ears': () => [
    [
      [-7, 13],
      [-6, -14, -10, -43, -20, -43],
      [-33, -43, -31, -10, -20, 13],
    ],
    [
      [7, 13],
      [6, -14, 10, -43, 20, -43],
      [33, -43, 31, -10, 20, 13],
    ],
    [
      [-31, 41],
      [-27, 22, 27, 22, 31, 41],
    ],
  ],
  magpie: () => [line(-16, 36, -32, 36, -32, -30, 0, 14, 26, -30, 26, 36, 42, 36)],
  chinook: () => [arc(0, 24, 58, 58, -135, -45), ...move(letter('W'), 0, 15, 0.94)],
  'three-sisters': () => [line(-47, 37, -29, 5, -11, 37), line(-12.6, 8.5, 0, -15, 28, 37), line(17.4, -9, 26, -41, 47, 37)],
  'glass-floor': () => [box(42, 42), ...move(letter('T'), 0, 0, 0.78)],
  'bow-trout': () => [ring(15, -37, 7), on(line(15, -37 + 7 + STEP, 15, 18), arc(-7, 18, 22, 24, 0, 180), line(-29, 18, -29, -10, -14, 6))],
  'coast-line': () => [
    [
      [0, -45],
      [-3, -30, 3, -14, 0, 1],
    ],
    [
      [-37, -30],
      [-32, -14, -20, -4, -13, 9],
    ],
    [
      [37, -30],
      [32, -14, 20, -4, 13, 9],
    ],
    [
      [-13, 25],
      [-9, 45, 9, 45, 13, 25],
    ],
  ],
  aurora: () =>
    [
      [-30, -14, 38],
      [-1, -30, 41],
      [28, -45, 44],
    ].map(([x, top, low]) => {
      const h = (low - top) / 3;
      return [
        [x + 5, top],
        [x - 10, top + h * 0.6, x - 7, top + h * 1.1, x + 1, top + h * 1.5],
        [x + 10, top + h * 1.95, x + 8, top + h * 2.5, x - 4, low],
      ];
    }),
  'first-sunrise': () => [
    arc(0, 17, 20, 20, -180, 0),
    ...rays(0, 17, 20 + STEP, 20 + STEP + 9, [-180 + 12, -138, -90, -42, -12]),
    bar(33, 44),
  ],
  'ride-the-wind': () => {
    const [l, r] = [[[-46, 42], [-30, 8, 0, 2, 14, -42]], [[26, 42], [28, 14, 38, -8, 40, -42]]]; // prettier-ignore
    const at = (s, u) => {
      const [[x, y], [a, b, c, d, e, f]] = s,
        w = 1 - u;
      return [
        w ** 3 * x + 3 * w * w * u * a + 3 * w * u * u * c + u ** 3 * e,
        w ** 3 * y + 3 * w * w * u * b + 3 * w * u * u * d + u ** 3 * f,
      ];
    };
    const ties = [0.14, 0.4, 0.66].map((u) => {
      const [a, b] = [at(l, u), at(r, u)],
        q = (STEP + 0.6) / Math.hypot(b[0] - a[0], b[1] - a[1]);
      return line(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, b[0] - (b[0] - a[0]) * q, b[1] - (b[1] - a[1]) * q);
    });
    return [l, r, ...ties];
  },
  // The globe and you
  'globe-in-globe': () => [ring(0, 0, 42), ring(0, 0, 20)],
  'makers-mark': () => [
    [
      [-46, -22],
      [38, -22],
      [38, -2],
      [14, 3, 12, 18, 27, 33],
      [-25, 33],
      [-10, 18, -12, 4, -18, 2],
      [-34, 0, -44, -12, -46, -22],
    ],
  ],
  breath: () => [arc(0, 0, 38, 38, -28, 274)],
  // the star a stone from the road leaves in a windshield
  windshield: () => {
    const p = star(0, 3, 47, 21);
    const cut = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    return [0, 2, 4, 6, 8].map((i) => [cut(p[i], p[(i + 9) % 10], 0.72), p[i], cut(p[i], p[i + 1], 0.72)]);
  },
  'say-the-word': () => [
    [
      [-36, -42],
      [-33, -18, -16, -4, 0, 2],
      [16, -4, 33, -18, 36, -42],
    ],
    line(0, 2 + STEP, 0, 42),
  ],
  'bull-on-the-buckle': () => [
    [
      [-46, -36],
      [-47, -8, -28, -11, -11, -14],
      [11, -14],
      [28, -11, 47, -8, 46, -36],
    ],
    [
      [-14, 0],
      [-10, 30],
      [-8, 41, 8, 41, 10, 30],
      [14, 0],
    ],
    line(-31, 5, -26, 6),
    line(31, 5, 26, 6),
  ],
  'one-line': () => saddle,
  'names-in-the-hat': () => [...move(hat, 0, -23, 0.84, 0.7), star(0, 24, 25, 11)],
};

export const strokesOf = (id, ch = 'C') => BRANDS[id]?.(ch) ?? [];
export const readsOf = (e, ch) => (e.id === 'your-brick' && ch ? `Box ${ch}` : e.reads);

// ---- a brand of one's own ----------------------------------------------------------------------------------------------------
// what goes round the letter, and the seat for a letter this alphabet has not got: its middle, its height, how it is turned and how it leans
const inside = (ch, x, y, w, h) => (LETTERS[ch] ? fit(letter(ch), x, y, w, h) : []);
const OWN = {
  rocking: ['Rocking {}', (ch) => [...inside(ch, 0, -12, 62, 60), rocker(41, 40, 14)], [0, -12, 58]],
  flying: ['Flying {}', (ch) => [...inside(ch, 0, 0, 38, 72), ...wings(27, -14)], [0, 0, 44]],
  lazy: ['Lazy {}', (ch) => turn(inside(ch, 0, 0, 72, 84), -90), [0, 0, 72, -90]],
  bar: ['{} Bar', (ch) => [...inside(ch, 0, -12, 74, 62), bar(36, 32)], [0, -12, 58]],
  circle: ['Circle {}', (ch) => [ring(0, 0, 43), ...inside(ch, 0, 0, 50, 48)], [0, 0, 46]],
  diamond: [
    'Diamond {}',
    (ch) => [
      [
        [0, -45],
        [45, 0],
        [0, 45],
        [-45, 0],
        [0, -45],
      ],
      ...inside(ch, 0, 0, 38, 38),
    ],
    [0, 0, 36],
  ],
  rafter: ['Rafter {}', (ch) => [rafter(0, -40, 42, 25), ...inside(ch, 0, 15, 62, 60)], [0, 15, 56]],
  running: ['Running {}', (ch) => slant(inside(ch, 0, 0, 72, 82), 0.3), [0, 0, 76, 0, 0.3]],
  tumbling: ['Tumbling {}', (ch) => turn(inside(ch, 0, 0, 66, 76), 32), [0, 0, 70, 32]],
};
export const STYLES = Object.keys(OWN);
/** ch: a letter. One that is not in the alphabet of the iron comes back as `glyph`, { ch, seat }, to be set from a typeface: burn.js. */
export function ownBrand(style, ch) {
  const [reads, make, seat] = OWN[style] ?? OWN.rocking,
    known = initialOf(ch);
  return { style, reads: reads.replace('{}', ch), strokes: make(known), glyph: known ? null : { ch, seat } };
}

// ---- for others --------------------------------------------------------------------------------------------------------------
export function lay(c, strokes) {
  for (const [a, ...rest] of strokes) {
    c.moveTo(a[0], a[1]);
    for (const p of rest) p.length === 2 ? c.lineTo(p[0], p[1]) : c.bezierCurveTo(...p);
  }
}
export const pathOf = (strokes, x = 0, y = 0, k = 1) =>
  strokes
    .map(([a, ...rest]) => {
      const q = (p) => p.map((v, i) => f1(v * k + (i & 1 ? y : x))).join(' ');
      return `M${q(a)}${rest.map((p) => (p.length === 2 ? 'L' : 'C') + q(p)).join('')}`;
    })
    .join('');
