import { s } from './dom.js';

// Printer's cuts: small solid blocks, as if carved in lino and printed in two colours, all by the same hand. They are drawn in a 32 x 32 box. What is
// dark is a shape, what is light in it was taken out with a V-tool (`cut`), and the red comes from a second block that leaves a hair of paper round itself.
// block(ink, red) makes an <svg> of shapes of one's own; the helpers below are there for everybody who needs another cut.
const f = (v) => Math.round(v * 100) / 100;

/** A furrow of the V-tool: pointed at both ends, w wide in the middle, bent to the side. Inside a shape it takes away (fill-rule evenodd). */
export const cut = (x1, y1, x2, y2, w = 1.2, bend = 0) => {
  const l = Math.hypot(x2 - x1, y2 - y1) || 1,
    nx = -(y2 - y1) / l,
    ny = (x2 - x1) / l,
    mx = (x1 + x2) / 2 + nx * bend * 2,
    my = (y1 + y2) / 2 + ny * bend * 2;
  return `M${x1} ${y1}Q${f(mx + nx * w)} ${f(my + ny * w)} ${x2} ${y2}Q${f(mx - nx * w)} ${f(my - ny * w)} ${x1} ${y1}Z`;
};
/** A blunt bar from one point to another, w1 wide at its beginning and w2 at its end. */
export const bar = (x1, y1, x2, y2, w1 = 2, w2 = w1) => {
  const l = Math.hypot(x2 - x1, y2 - y1) || 1,
    nx = -(y2 - y1) / l / 2,
    ny = (x2 - x1) / l / 2;
  return `M${f(x1 + nx * w1)} ${f(y1 + ny * w1)}L${f(x2 + nx * w2)} ${f(y2 + ny * w2)}L${f(x2 - nx * w2)} ${f(y2 - ny * w2)}L${f(x1 - nx * w1)} ${f(y1 - ny * w1)}Z`;
};
export const disc = (x, y, r, q = r) => `M${f(x - r)} ${y}a${r} ${q} 0 1 0 ${f(2 * r)} 0a${r} ${q} 0 1 0 ${f(-2 * r)} 0Z`;
/** An X of two strokes, r from the middle to its ends, w wide. One outline, so that the strokes do not cut each other. */
export const cross = (x, y, r, w, turn = 0) =>
  `M${[0, 90, 180, 270]
    .flatMap((q) =>
      [
        [w / 2, -w / 2],
        [r, -w / 2 - 0.1],
        [r - 0.2, w / 2 + 0.1],
      ].map(([a, b]) => {
        const t = ((q + 45 + turn) * Math.PI) / 180;
        return `${f(x + a * Math.cos(t) - b * Math.sin(t))} ${f(y + a * Math.sin(t) + b * Math.cos(t))}`;
      }),
    )
    .join('L')}Z`;
/** A star or a rowel: n points, the first one at `turn` degrees. */
export const star = (x, y, n, r1, r2, turn = -90) =>
  `M${Array.from({ length: n * 2 }, (_, i) => {
    const a = ((turn + (i * 180) / n) * Math.PI) / 180,
      r = i & 1 ? r2 : r1;
    return `${f(x + Math.cos(a) * r)} ${f(y + Math.sin(a) * r)}`;
  }).join('L')}Z`;

/** A stroke through the points [x, y, width], as a gouge leaves it standing: blunt ends, and never quite even. For icons elsewhere that are drawn in lines. */
export function ink(points, seed = 0) {
  const p = [],
    n = points.length,
    spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t),
    uneven = (i, k) => 1 + 0.07 * Math.sin(i * 1.7 + k * 2.3) + 0.05 * Math.sin(i * 0.61 + k * 5.1);
  for (let i = 0; i < n - 1; i++) {
    const q = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)]],
      steps = Math.max(2, Math.ceil(Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) / 2));
    for (let j = 0; j < steps; j++) p.push([0, 1, 2].map((a) => spline(q[0][a], q[1][a], q[2][a], q[3][a], j / steps)));
  }
  p.push(points[n - 1]);
  const left = [],
    right = [];
  p.forEach((c, i) => {
    const a = p[Math.max(0, i - 1)],
      b = p[Math.min(p.length - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      w = Math.max(1.1, 0.55 + c[2] * 0.72) / 2,
      nx = (-(b[1] - a[1]) / l) * w,
      ny = ((b[0] - a[0]) / l) * w;
    left.push(`${f(c[0] + nx * uneven(i, seed))} ${f(c[1] + ny * uneven(i, seed))}`);
    right.push(`${f(c[0] - nx * uneven(i, seed + 9))} ${f(c[1] - ny * uneven(i, seed + 9))}`);
  });
  return `M${[...left, ...right.reverse()].join('L')}Z`;
}

/** The brand of this globe, the Rocking C: a C on a rocker, bent like the roof of the Saddledome. A line to be stroked about 6.4 wide, in a 64 x 64 box. */
export const ROCKING_C = 'M42.5 17A14 14 0 1 0 42.5 36.5M43.5 11.5V20.5M43.5 33V41.5M10 46Q32 62 54 46';

// the globe with the saddle in it: the mark of the whole house
const GLOBE = [
  `${disc(16, 13, 9.8)}${disc(16, 13, 8.2)}`,
  `M7.5 10Q16.2 21.6 24.6 9.2C26.2 15.2 22.4 21.9 16 21.9C9.6 21.9 5.8 15.4 7.5 10Z${cut(8.4, 13, 23.8, 12.2, 1.1, 5.2)}`,
  `${disc(12, 9, 0.9)}${disc(16.6, 12, 0.9)}${disc(17.6, 7.4, 0.9)}`,
];
const FOOT = 'M8.8 23.4L23.4 23.2L25.6 28.2L6.6 28.4ZM13.2 24.9L13 26.8L19 26.7L18.8 24.8Z';
const TICKET =
  'M6 8.2L26 7.8A2.8 2.8 0 0 0 29 10.6L29.2 21.2A2.8 2.8 0 0 0 26.3 24.2L5.8 24.4A2.8 2.8 0 0 0 2.9 21.6L2.8 11A2.8 2.8 0 0 0 6 8.2Z';
const BELL = [
  'M10.8 8.6L19.4 8.3C20.4 13.2 21.6 17.6 23.8 22.6C18.4 24.6 11.6 24.8 6 23.2C8.4 18.4 9.9 13.6 10.8 8.6Z' +
    cut(7.8, 20.8, 22.2, 20.3, 1.1, -0.9) +
    cut(12.6, 11, 10.6, 17.6, 0.9),
  'M11.6 8.2L11.4 5.6Q11.5 3.2 14 3.1L16.2 3Q18.6 3 18.7 5.4L18.8 8L16.8 8.1L16.7 5.9Q16.7 5 15.8 5L14.2 5.1Q13.4 5.1 13.4 6L13.5 8.2Z',
];
const SOUNDING = [cut(25.4, 10.8, 27, 20.4, 1.5, -1.1), cut(28.4, 8, 30.6, 21.6, 1.6, -1.3)];

// name: [ink, red]. Each may be one path or several; within one path a shape inside a shape is a hole.
const ICONS = {
  // ---- the toolbar
  vote: [
    TICKET + disc(12.4, 16.1, 5.6) + [10.4, 13.6, 16.8, 20].map((y) => `M21.8 ${y}h1.3v1.9h-1.3Z`).join(''),
    cross(12.4, 16.1, 5, 2.1, 3),
    -9,
  ],
  shake: [[...GLOBE, cut(3.9, 7, 3.4, 18.6, 1.7, 1), cut(28.2, 7, 28.6, 18.6, 1.7, -1)], FOOT],
  book: [
    [
      `M6.2 3.6L25.6 3.2L26.2 23.4L6.6 23.8Z${cut(9.4, 4.8, 9.8, 22.6, 0.9)}${disc(17.6, 13.4, 5.4)}`,
      'M6.6 24.9L25 24.6L25 25.6L7.6 26L25 25.9ZM6.4 25.4Q4.8 27 6.8 28.6L26.4 28.2L26.4 26.4L8 26.8Q7.2 26.2 7.6 25Z',
    ],
    'M20.4 9.6L20.6 12L19 12C18.4 10.9 16.8 10.8 16.1 11.9C15.5 13 16 14.6 17.4 14.6C18.2 14.6 18.8 14.2 19.1 13.5L20.8 13.6C20.4 15.2 19 16.2 17.4 16.2C15 16.2 13.6 14.4 13.8 12.4C14 10.2 16 8.9 18.2 9.5L18.9 10Z',
  ],
  fortune: [
    'M7.4 4L12.6 5.2C9.8 10.6 9.6 15 11.4 18.6C12.4 20.7 14.1 21.8 16.1 21.8C18.1 21.8 19.8 20.6 20.8 18.4C22.4 14.8 22 10.4 19.4 5L24.6 3.6C28.4 10.2 28.6 16.6 25.8 22C23.6 26.2 20.2 28.4 16.2 28.4C12 28.4 8.6 26.4 6.4 22.4C3.4 17 3.8 10.6 7.4 4Z' +
      [
        [7.6, 9.6],
        [6.9, 14],
        [8.2, 18.6],
        [24.5, 9.2],
        [25.2, 13.8],
        [24, 18.4],
      ]
        .map(([x, y]) => `M${x} ${y}l1.5-.1l.1 1.9l-1.5 .1Z`)
        .join('') +
      cut(11.6, 24, 20.6, 23.8, 1.1, 1),
    star(16, 11.4, 5, 4.4, 1.9),
  ],
  share: [['M29.4 3.6L2.6 14.4L10.4 18Z', 'M29.6 5L15.6 20.9L22.4 27.4Z'], 'M27 6.9L11.4 19.2L12.2 27.6L15 22.4Z'],
  sound: [[...BELL, ...SOUNDING], disc(14.9, 26.6, 2.1, 2)],
  muted: [BELL, [disc(14.9, 26.6, 2.1, 2), bar(4.4, 5.4, 28, 26.4, 1.6, 2.6)]],
  more: [[star(7, 16.2, 4, 4, 2.5, -88), star(16, 15.9, 4, 4, 2.5, -92)], star(25, 16.1, 4, 4, 2.5, -90)],
  // ---- the list
  home: [
    [
      'M25.8 20.6C28.4 15.6 27.4 9.8 23 6.6C18.4 3.2 12 4.2 8.8 8.8L5.8 6.8L4.6 16.6L13.8 13.2L10.8 11.1C13.2 7.8 17.6 7.2 20.8 9.5C24 11.8 24.8 16 22.8 19.6Z',
    ],
    FOOT,
  ],
  lens: [`${disc(13.2, 13, 10.1)}${disc(13.2, 13, 7.2)}`, 'M19.4 21.2L21.6 19L28.8 26Q29.4 28.6 26.6 29Z'],
  photo: [
    [
      `M3 10L9.4 9.8L11.6 6L20.4 5.8L22.6 9.6L29 9.4L29.2 26L3.2 26.4Z${disc(16.1, 17.4, 6.6)}M24.6 11.8l2.4-.1v1.6l-2.4 .1Z`,
      `${disc(16.1, 17.4, 5.3)}${disc(16.1, 17.4, 3.7)}`,
    ],
    disc(16.1, 17.4, 2.4),
  ],
  calm: [
    'M19.4 3.6C12.2 2.6 5 8 4.6 15.8C4.2 23 9.8 28.8 16.8 28.8C21.6 28.8 25.6 26.4 27.8 22.4C21.8 23.8 15.8 20.6 14.4 14.8C13.4 10.6 15.4 6.2 19.4 3.6Z',
    '',
  ],
  settings: [star(16, 16, 8, 13.4, 8.2, -86) + disc(16, 16, 4.6), disc(16, 16, 2.6)],
  about: [
    `${disc(16, 16, 12.6)}M12.6 13.6L18 13.3L18 21.4L20 21.6L19.9 23.6L12.4 23.7L12.4 21.7L14.6 21.5L14.6 15.6L12.6 15.6Z${disc(16.2, 9.6, 2.1)}`,
    '',
  ],
  touch: [
    'M9.2 12.2C11 9.2 13.4 7.4 16.4 7.2C18.2 7.1 18.8 9 17.4 10L15.4 11.4L27.6 11.3Q30 11.4 29.9 13.4Q29.8 15.3 27.4 15.3L20.8 15.4Q22.4 16 22 17.6Q21.7 18.7 20.4 18.8Q21.4 19.6 21 20.9Q20.5 22 19.2 22Q19.8 23.2 19 24.2Q18.4 24.9 16.8 24.9L12.6 24.8Q10.6 24.6 9.2 23.2Z' +
      cut(14.6, 15.2, 20, 15.4, 1) +
      cut(14.8, 18.6, 19.8, 18.7, 0.9) +
      cut(14.6, 21.8, 18.8, 21.9, 0.9),
    `M2.4 10.8L7.6 10.6L7.9 24.4L2.6 24.8Z${disc(5.2, 21.4, 0.9)}`,
  ],
  describe: [
    `M5.6 3.4L26 3L26.6 28.6L5.8 29Z${cut(17.4, 8, 24, 7.8, 1.3)}${cut(17.4, 12.2, 23.4, 12.1, 1.3)}${cut(8.4, 17.2, 24, 17, 1.4)}${cut(8.4, 21.2, 23.6, 21, 1.4)}${cut(8.6, 25.2, 18.6, 25.1, 1.4)}M8.2 6.2L15.4 6L15.5 13.8L8.4 14Z`,
    'M9.6 7.4L14.2 7.3L14.3 12.6L9.7 12.7Z',
  ],
  tilt: [
    'M10.4 6.2L18.6 4.1Q20.6 3.8 21.2 5.8L25.2 21.4Q25.6 23.4 23.6 24L15.2 26.2Q13.2 26.6 12.6 24.6L8.6 9Q8.2 6.8 10.4 6.2ZM11.4 9.6L18.8 7.7L21.2 17C19 19.2 16.6 16.8 13.6 18.4Z',
    [
      'M3.6 19.4L6.2 18.8C6.4 22 8 24.4 10.4 26L9 28.6C5.8 26.6 3.8 23.4 3.6 19.4Z',
      'M28.6 12.6L26 13C25.6 9.8 24 7.4 21.4 5.8L22.8 3.2C26 5.4 28.2 8.6 28.6 12.6Z',
    ],
  ],
  play: ['', 'M8.6 5L27.4 16L8.8 27.2Z'],
  pause: ['M7.6 6L13.4 5.8L13.6 26.2L7.8 26.4ZM18.6 5.8L24.4 5.6L24.4 26L18.8 26.4Z', ''],
  close: [[bar(6.6, 6.8, 25.2, 25.4, 3, 2.6), bar(25.4, 6.6, 6.8, 25.4, 2.6, 3)], ''],
  next: ['M3.8 14L17.2 13.8L16.4 7L28.6 16L16.6 25.2L17.2 18.2L3.8 18.2Z', ''],
  remind: [
    `M3.8 6.4L28 6L28.4 28L4 28.4ZM6.4 12.6L25.8 12.4L25.9 25.6L6.5 25.9Z${disc(10.4, 9.4, 1.1)}${disc(21.6, 9.2, 1.1)}`,
    'M13.4 15.2L17.8 14.4L17.8 21.8L19.6 22L19.6 23.9L13 24L13 22.1L15 21.9L15 17L13.4 17Z',
  ],
  check: ['', 'M4.6 17.2L8.6 14L13 18.8C16.4 13.2 20.6 8.6 26.8 4.6L28.6 7.2C22.8 12.4 18.2 18.6 14 26.6Z'],
  copy: [
    'M4 10.6L19.4 10.2L19.8 28.4L4.4 28.8ZM12 3.6L28 3.2L28.4 21.6L21.6 21.8L21.4 8.4L12.2 8.6Z' +
      cut(7, 15.4, 16.6, 15.2, 1.2) +
      cut(7, 19.4, 16.8, 19.2, 1.2) +
      cut(7, 23.4, 13.6, 23.3, 1.2),
    '',
  ],
  save: [
    'M13.8 3.6L18.4 3.4L18.4 12.4L24.6 12L16 21.8L7.4 12.6L13.8 12.6Z',
    'M4.4 22.2L7.6 22L7.8 25L24.4 24.8L24.4 21.8L27.6 21.6L27.8 28.2L4.6 28.6Z',
  ],
  tag: [
    `M3.4 16.2L10.6 7.6L28.8 7.2L29.2 24.8L10.8 25.2Z${disc(11, 16.2, 2.1)}${cut(16, 12.4, 26, 12.2, 1.3)}${cut(16, 16.4, 25.4, 16.2, 1.3)}${cut(16, 20.4, 26, 20.2, 1.3)}`,
    'M11.6 17C8.6 20.6 5.6 20.4 3.2 22.4L4.4 24.2C7 22 10.4 22 13 18Z',
  ],
  hat: [
    'M10.4 18.4C10.8 13.6 11 8.8 13.2 6.4C14.6 5 15.6 7.2 16.6 7.2C17.8 7.2 18.6 4.8 20.2 6C22.6 8 22.8 13.4 23.4 18C26 17.4 28.4 15.8 29.8 13.6C30.6 18.6 26.2 24.4 16.4 24.6C7 24.8 1.6 19.4 2.2 14.2C4.2 16.8 7 18.2 10.4 18.4Z',
    'M10.7 15.2C14.4 17 19 16.8 22.8 14.9L23.3 18C19 20 14 20.2 10.4 18.4Z',
  ],
  // ---- those who speak
  // with a letter in his mouth, as nearly always
  coyote: [
    'M12.6 2.2L16 8.8L19.4 4.2L20 11.2C22.4 12.6 24.2 14.2 25.6 15.6L30.2 17.2C30.6 18.6 30 19.8 28.6 20L21.4 20.6C20.2 22.8 18.6 24 17.4 24.8L18.6 29.4L3.6 29.6C3.4 24.6 4.4 20 7.2 16.4C8.6 14.6 9.2 13 9.4 11.4C9.8 8 10.8 5 12.6 2.2Z' +
      cut(12.8, 5.6, 13.6, 11.8, 1.1) +
      cut(19, 14.4, 21.8, 15.8, 1) +
      cut(14.6, 17.4, 12.4, 23.6, 1.2, 0.6) +
      cut(11.2, 16.2, 8.4, 21.8, 1.1, 0.6) +
      cut(9.6, 23, 7.2, 28.2, 1.1, 0.5) +
      cut(14.2, 24, 12.4, 28.6, 1.1, 0.4),
    'M20.6 20.2L29.4 19.4L30 26.6L21.4 27.4Z',
  ],
  horse: [
    'M12.8 2.4L15.4 6L17.6 3.6L18.6 7.8C21.2 11.4 23.6 15.4 27.4 20.2C29 22.6 27.8 25.8 25 26.2C22.8 26.6 21.2 25.2 19.4 23.4C18.2 22.4 17 22 15.8 21.8C16 24.6 17 27 18.6 29.4L2.8 29.6C2.6 22.6 3.6 15.6 7.4 9.8C8.8 7.4 10.6 4.6 12.8 2.4Z' +
      cut(17, 11.4, 19.4, 12.8, 1.1) +
      disc(25, 22.6, 0.75) +
      cut(9.8, 8.4, 6.4, 14.8, 1.1, 0.5) +
      cut(10.4, 12.2, 5.6, 20.6, 1.2, 0.6) +
      cut(10.8, 17, 6, 25.6, 1.2, 0.6) +
      cut(12.6, 21.6, 9.4, 28.2, 1.2, 0.5),
    ['M19.7 21.9L24.2 16.6L25.7 18.4L21.3 23.8Z', 'M12.7 8.6L14.3 8L18.4 17.6L20.4 20.2L19.2 21.4L16.8 18.4Z'],
  ],
  // white, in a hat that is too small: Hidy or Howdy
  bear: [
    [
      'M16.2 10C22.8 9.8 27.8 13.8 28 19.8C28.2 26 22.8 29.8 16.2 29.8C9.4 29.8 4 26.2 4 20C4 14 9.2 10 16.2 10ZM16.2 12.2C10.6 12.2 6.4 15.2 6.4 20C6.4 24.8 10.6 27.6 16.2 27.6C21.6 27.6 25.8 24.6 25.6 19.8C25.4 15 21.6 12 16.2 12.2Z',
      'M9 9.9C6.8 7.8 3.6 9.2 3.5 12C3.4 13.8 4.4 15.2 5.8 15.6L8.4 12.9ZM23.4 9.6C25.6 7.6 28.6 9 28.8 11.6C28.9 13.4 27.8 14.8 26.4 15.2L23.8 12.6Z',
      `${disc(11, 18.4, 1.25)}${disc(21.2, 18.2, 1.25)}`,
      `M12.9 20.4L19.4 20.3Q19.6 23.2 17 23.5L16.9 24.6L15.4 24.6L15.3 23.5Q12.8 23.2 12.9 20.4Z${cut(12, 24.2, 20.4, 24, 0.9, 1.6)}`,
      'M11 8.2C11.2 5.4 11.4 3 12.8 1.9C14 1.1 15 2.4 16 2.4C17.2 2.4 18.2 .9 19.4 1.7C21 2.8 21.2 5.2 21.4 7.9C23 7.8 24.6 7.2 25.8 6C25.8 10.4 22 12.2 16.2 12.4C10.2 12.5 6.6 10.8 6.4 6.6C7.8 7.8 9.4 8.3 11 8.2Z',
    ],
    'M11.1 5.6C14.2 6.9 18.2 6.8 21.2 5.4L21.4 7.9C18.4 9.3 14.2 9.4 11 8.2Z',
  ],
  hound: [
    'M9.4 7.6C12 4.6 16.4 4.2 19.2 6.6C20.4 7.8 21 9 22.4 9.8L28 11.6C30 12.4 30.2 15.6 28.4 16.8C26.2 18.2 22.8 18.2 20.2 18.2C19.2 21 18.6 24.8 19.4 29.4L6.8 29.6C7.4 26.4 7.6 24.4 7.2 22.4C4.4 23 2.4 20.4 3.2 16.6C3.8 13 6.4 10.2 9.4 7.6Z' +
      cut(9.8, 9.4, 8.2, 20.8, 1.3, -1.6) +
      cut(16.6, 9.6, 18.8, 10.6, 1.1) +
      cut(12.6, 21.4, 11.2, 28, 1.2, 0.5) +
      cut(16, 21.6, 15.4, 28.2, 1.2, 0.4),
    'M20.8 17.2L26.2 16.6C27.4 19.4 28.6 22 28.2 25.2C27.8 28.2 23.8 28.4 23.2 25.4C22.6 22.4 22 19.8 20.8 17.2Z',
  ],
  // with something shiny
  magpie: [
    'M24.4 9.6C22.6 5.4 17.2 5.4 15.2 9.2C14.2 11.2 12.6 12.4 10.8 13.8C8.4 15.8 7 18.4 5 21.6L1.4 29.4L4.8 27.6L10 23.4C14.4 24.4 18.8 22.6 20.8 18.6C21.8 16.6 22 14.4 22.8 12.6L29.4 11.4ZM13.4 23.6L12.8 28.2L10.6 29.6L15.4 29.6L15.2 23.4ZM17 22.6L17.4 28L15.8 29.4L20.6 29.4L18.8 21.6Z' +
      'M19.4 13C20.4 15.6 19.4 19.2 16.4 20.8C14.2 21.8 13.8 20.4 15 19C16.8 17 18 15.2 19.4 13Z' +
      cut(8.4, 20.4, 14.2, 14, 1.3, -0.5) +
      disc(20.9, 8.7, 0.8),
    star(29, 13.6, 5, 3, 1.3, -100),
  ],
};
const SAME = { hidy: 'bear', howdy: 'bear', bears: 'bear' }; // both of them wear it

/** An <svg> of one's own shapes: paths in the current colour, and paths of the red block. Within one path a shape inside a shape is a hole.
 *  Purely decorative: the control around it carries the label. */
export function block(inked, red = '', { size = 28, turn = 0 } = {}) {
  const all = (list, o) =>
    [list]
      .flat()
      .filter(Boolean)
      .map((d) => s('path', { d, ...o }));
  return s(
    'svg',
    { class: 'icon', viewBox: '0 0 32 32', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' },
    s(
      'g',
      { transform: turn ? `rotate(${turn} 16 16)` : null, 'fill-rule': 'evenodd' },
      all(inked, { fill: 'currentColor' }),
      all(red, { class: 'accent' }),
    ),
  );
}
export function icon(name, size = 28) {
  const [inked, red, turn] = ICONS[SAME[name] ?? name] || ICONS.more;
  return block(inked, red, { size, turn });
}
export const hasIcon = (name) => (SAME[name] ?? name) in ICONS;
