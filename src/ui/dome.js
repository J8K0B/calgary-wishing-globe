import { s } from './dom.js';
import { cut, disc } from './icons.js';
import { makeRng } from '../core/random.js';

// The Saddledome before the Rockies as a printer's cut, in ink and red: on the note about New Year, and in the place of the globe where nothing can be drawn.
const W = 320,
  H = 176,
  f = (v) => Math.round(v * 10) / 10;

/** A point of the ring beam, u from 0 to 1. near: the edge that faces us; else the far one, seen across the roof. */
const rim = (u, near = true) => {
  const x = 40 + u * 240,
    k = (u - 0.5) * 2;
  return [x, near ? 108 - 56 * Math.abs(k) ** 1.9 - 3 * k : 90 - 38 * Math.abs(k) ** 1.9 - 3 * k];
};
const along = (a, b, n, at) => Array.from({ length: n + 1 }, (_, i) => at(a + ((b - a) * i) / n));
const line = (points) => points.map(([x, y]) => `${f(x)} ${f(y)}`).join('L');

/** A mountain: snow on the side that faces the morning, and the other one in the shadow, with a few furrows of the knife in it. */
function mountain(r, [x, y], left, right, foot = 139) {
  const at = (t, k) => [x + (k < 0 ? (x - left) * k : (right - x) * k) * t, y + (foot - y) * t],
    slope = (to, k) =>
      Array.from({ length: 6 }, (_, i) => at((i + 1) / 6, k)).map(([a, b]) => [a + r.range(-1.5, 1.5) * to, b + r.range(-1.2, 1.2)]),
    west = slope(1, -1),
    east = slope(1, 1);
  // where the light ends: a broken line down from the top
  const edge = [0.13, 0.27, 0.42, 0.6, 0.8, 1].map((t, i) => at(t, i & 1 ? r.range(0.1, 0.22) : r.range(-0.16, 0.02)));
  const furrows = [0.2, 0.4, 0.58].map((t, i) => {
    const k = 0.5 + 0.13 * (i & 1),
      [a, b] = at(t, k * 0.9),
      [c, d] = at(Math.min(0.96, t + r.range(0.26, 0.36)), k * 1.02);
    return cut(f(a), f(b), f(c), f(d), 1.5);
  });
  return [
    s('path', { class: 'bare', d: `M${line([[x, y], ...east, ...west.toReversed()])}Z` }),
    s('path', { class: 'thin', d: `M${line([[x, y], ...west])}` }),
    s('path', { class: 'ink', 'fill-rule': 'evenodd', d: `M${line([[x, y], ...east, ...edge.toReversed()])}Z${furrows.join('')}` }),
  ];
}

/** lamps: how many ballots are in the hat. Every one lights a lamp; those that burn are left white on the red band. */
export function domeCut({ lamps = 0, of = 188 } = {}) {
  const r = makeRng('rockies'),
    // the back row first
    peaks = [
      [[118, 54], 70, 172],
      [[200, 52], 158, 246],
      [[20, 44], -40, 74],
      [[72, 28], 16, 136],
      [[228, 36], 190, 276],
      [[260, 29], 218, 306],
      [[298, 20], 250, 372],
    ].map((p) => mountain(r, ...p)),
    near = along(0, 1, 40, (u) => rim(u)),
    far = along(1, 0, 40, (u) => rim(u, false)),
    band = 7.6,
    under = near.map(([x, y]) => [x + (160 - x) * 0.012, y + band]),
    wall = [...under, [264, 139], [56, 140]];
  // seams between the panels, and the lit windows of the concourse under them
  const seams = along(0.05, 0.95, 26, (u) => {
      const [x, y] = rim(u),
        low = x + (160 - x) * 0.075;
      return y < 100 ? cut(x, y + band + 3, low, 124, 0.75) : '';
    }).join(''),
    windows = along(0, 1, 27, (u) => {
      const x = 63 + u * 194;
      return Math.abs(x - 160) < 9 ? '' : `M${f(x - 2.2)} 128.6h4.4v7.6h-4.4Z`;
    }).join('');
  const n = 47,
    burning = Math.min(n, Math.ceil((lamps / of) * n)),
    // the first lamps are the ones in the middle of the low side, over the doors
    order = [...Array(n).keys()].sort((a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2)),
    lit = new Set(order.slice(0, burning)),
    lamp = (i) => {
      const [x, y] = rim(0.012 + (0.976 * i) / (n - 1));
      return disc(f(x), f(y + band / 2), 1.35);
    };
  const all = (test) => [...Array(n).keys()].filter(test).map(lamp).join('');
  const cables = along(0.09, 0.91, 9, (u) => {
    const [x, y] = rim(u, false),
      [x2, y2] = rim(u);
    return `M${f(x)} ${f(y + 1)}L${f(x2)} ${f(y2 - 1)}`;
  }).join('');
  return s(
    'svg',
    { class: 'dome-cut', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false' },
    peaks,
    // the Tower, in the dip of the saddle
    s('path', {
      class: 'ink',
      d: 'M156.6 100L157.6 45H162L163 100ZM159.3 32L159.9 14L160.6 32ZM153.6 34.500L166 34.200L165 38H154.800ZM156 43H164L163 46H157Z',
    }),
    s('path', { class: 'red', d: 'M151.400 38.600H168.400L166.600 42.400H153.200Z' }),
    // the roof lies in the snow and hides what is behind it
    s('path', { class: 'bare', d: `M${line([...near, ...far])}Z` }),
    s('path', { class: 'thin', d: `M${line(far)}` }),
    s('path', { class: 'thin', d: cables }),
    s('path', { class: 'bare', d: `M${line(wall)}Z` }),
    s('path', { class: 'ink', 'fill-rule': 'evenodd', d: `M${line(wall)}Z${seams}${windows}M153.500 126H166.500V139.600H153.500Z` }),
    s('path', { class: 'ink', d: 'M154.800 127.400H159.400V139.600H154.800ZM160.700 127.400H165.300V139.600H160.700Z' }),
    s('path', { class: 'red', d: `M${line([...near, ...under.reverse()])}Z` }),
    s('path', { class: 'ink', d: all((i) => !lit.has(i)) }),
    s('path', { class: 'lit', d: all((i) => lit.has(i)) }),
    // snow, trodden; and the hat that takes the ballots
    s('path', {
      class: 'ink',
      d: `M0 141L56 139.600L264 138.600L320 140.400L320 142L200 141.400L40 142.200L0 143Z${cut(18, 150, 118, 148.6, 1.6)}${cut(196, 152, 306, 150, 1.7)}${cut(60, 160, 150, 158.6, 1.3)}${cut(170, 163, 262, 161.5, 1.4)}${cut(120, 169, 196, 168, 1.1)}`,
    }),
    s('path', {
      class: 'bare edge',
      d: 'M98.5 147.5C101 146 101.5 137 104.5 134.5C106.5 133 108 135.5 109.5 135.5C111 135.5 112.5 132.8 114.5 134.2C117.5 136.5 117.8 145.5 120.5 147C125 146.6 128.5 144.5 131 141.5C131.5 149 123 153.5 109.5 153.5C96 153.5 87.5 149 88 142C90.5 145.2 94 147.2 98.5 147.5Z',
    }),
    s('path', { class: 'red', d: 'M99.8 145.8C106 148.3 113 148.2 119.3 145.4L120.5 147.6C114 150.6 105 150.7 98.8 148Z' }),
    // people, on their way
    s('path', {
      class: 'ink',
      d: [
        [196, 157, 1.05],
        [203.5, 158, 0.8],
        [226, 155.5, 1],
        [233, 156.5, 1.05],
        [62, 156, 1],
        [262, 156, 0.95],
        [174, 161, 1.15],
      ]
        .map(([x, y, k]) => person(x, y, k))
        .join(''),
    }),
  );
}
const person = (x, y, k) => {
  const p = (a, b) => `${f(x + a * k)} ${f(y + b * k)}`;
  return `${disc(f(x), f(y - 12.4 * k), f(1.7 * k))}M${p(-2.4, -9.8)}L${p(2.2, -10)}L${p(2.9, -4)}L${p(2, 0)}L${p(0.4, 0)}L${p(0.1, -3.6)}L${p(-0.5, 0)}L${p(-2.1, 0)}L${p(-2.7, -4)}Z`;
};
