import { s } from '../ui/dom.js';
import { ink } from '../ui/icons.js';

// Four ink icons for the four ways to share, brushed like those of the interface: [ink strokes, red strokes], [x, y, pressure] in 32 x 32.
const arc = (cx, cy, rx, ry, a0, a1, w0, w1 = w0, w2 = w0, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, t < 0.5 ? w0 + (w1 - w0) * t * 2 : w1 + (w2 - w1) * (t * 2 - 1)];
  });
const ICONS = {
  // two rings that hold each other, and the thread between
  link: [
    [arc(11.4, 16, 7.4, 5.6, 38, 322, 1.3, 2.3, 1.2, 18), arc(20.6, 16, 7.4, 5.6, 218, 502, 1.3, 2.3, 1.2, 18)],
    [
      [
        [11.8, 16.2, 1.4],
        [16, 15.8, 2.3],
        [20.4, 16.1, 1.3],
      ],
    ],
  ],
  // the envelope with its cord
  gift: [
    [
      [
        [8.6, 4.8, 1.7],
        [16, 4.4, 1.6],
        [23.6, 4.8, 1.8],
      ],
      [
        [8.8, 4.8, 1.6],
        [8.6, 16, 1.6],
        [8.9, 28, 1.9],
      ],
      [
        [23.4, 4.8, 1.5],
        [23.6, 16, 1.6],
        [23.3, 28, 1.8],
      ],
      [
        [8.6, 28, 1.8],
        [16, 28.4, 1.6],
        [23.6, 27.9, 1.6],
      ],
      [
        [9, 9.4, 0.9],
        [16, 10.2, 1.3],
        [23.2, 9.4, 0.8],
      ],
    ],
    [
      [
        [5.6, 19, 1],
        [11, 18.7, 1.7],
        [16, 19, 2.2],
        [21, 18.7, 1.7],
        [26.6, 19.1, 0.9],
      ],
      arc(12.9, 16.6, 3.2, 2.2, 40, 330, 1, 1.6, 1, 10),
      arc(19.1, 16.6, 3.2, 2.2, 140, -150, 1, 1.6, 1, 10),
    ],
  ],
  // round and round, in the snow
  film: [
    [
      arc(16, 16, 11.2, 11, -52, 262, 1.2, 2.4, 1.4, 26),
      [
        [13.2, 3.4, 1.2],
        [15.6, 5, 2],
        [13.6, 7.6, 0.9],
      ],
      [
        [11.4, 13, 2.4],
        [12, 13.4, 2.6],
      ],
      [
        [19.6, 11.4, 2],
        [20.1, 11.8, 2.2],
      ],
      [
        [15.6, 21.8, 2.2],
        [16.1, 22.2, 2.4],
      ],
      [
        [21.4, 18, 1.7],
        [21.8, 18.4, 1.8],
      ],
      [
        [10.6, 19.4, 1.6],
        [11, 19.8, 1.7],
      ],
    ],
    [
      [
        [15.2, 15.8, 3],
        [16.4, 16.5, 3.4],
      ],
    ],
  ],
};
export function shareIcon(name, size = 30) {
  const [a, b] = ICONS[name],
    d = (q, k) => q.map((p, i) => ink(p, i + k)).join('');
  return s(
    'svg',
    { class: 'icon', viewBox: '0 0 32 32', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: d(a, 0), fill: 'currentColor' }),
    s('path', { d: d(b, 7), class: 'accent' }),
  );
}
