import { h, s } from './dom.js';
import { ink } from './icons.js';
import { makePaper } from './paper.js';
import { whenText, spokenCountdown } from './when.js';
import { Clock } from '../core/clock.js';
import { flags } from '../core/flags.js';
import { makeRng } from '../core/random.js';
import '../core/fonts.js';
import './fallback.css';

// No WebGL 2: no globe. The visitor still gets Fuji, in ink, and learns when the year turns.
export function noWebGL(root) {
  const clock = new Clock({ time: flags.time, seed: flags.seed }),
    meta = Date.parse(document.querySelector('meta[name=changeover]')?.content);
  if (Number.isFinite(meta)) clock.changeover = meta;
  clock.start();
  document.getElementById('globe')?.remove();
  makePaper();
  const count = h('p', { class: 'count' }),
    note = h('p');
  function tick() {
    if (clock.turned) {
      count.replaceChildren(h('span', { lang: 'ja', text: '謹賀新年' }));
      note.textContent = 'Kinga shinnen, respectful greetings for the New Year. 2027 is the Year of the Sheep.';
      document.title = '謹賀新年 · Fuji Wishing Globe';
      return;
    }
    const left = clock.countdown();
    count.textContent = `The year turns in ${left}`;
    count.setAttribute('aria-label', `The year turns in ${spokenCountdown(clock)}`);
    document.title = `${left} · Fuji Wishing Globe`;
    note.textContent = `${whenText(clock)} the Year of the Horse gives way to the Year of the Sheep.`;
    setTimeout(tick, clock.msToChangeover() > 3.6e6 ? 20000 : 1000);
  }
  tick();
  root.append(
    h(
      'main',
      { class: 'plain' },
      h(
        'article',
        { class: 'plain-sheet paper', 'data-edge': 't r b l' },
        inkFuji(),
        h('h1', { class: 'title', text: 'Fuji Wishing Globe' }),
        h('p', {
          text: 'This snow globe is drawn live, and that needs WebGL 2, which this browser does not offer or has switched off. In another browser, or on a phone, you will find Mount Fuji under glass, falling snow, and a rack for your wish.',
        }),
        count,
        note,
      ),
    ),
  );
}

/** Fuji as a printmaker would leave it: the snow is bare paper, the slopes fade into mist, a torii stands in the lake. */
function inkFuji() {
  const r = makeRng('ink-fuji'),
    W = 640,
    H = 322,
    top = 60,
    foot = 250,
    cx = 322,
    n = (v) => v.toFixed(1),
    P = (a) => a.map((p) => `${n(p[0])} ${n(p[1])}`).join('L');
  const yAt = (u) => foot - (foot - top) * (0.25 * (1 - u) + 0.75 * (1 - u) ** 2.2),
    half = (y) => {
      let u = 0;
      while (u < 1 && yAt(u) < y) u += 0.005;
      return 34 + u * 268;
    };
  const flank = (side, from = 0, to = 1, k = 16) =>
    Array.from({ length: k + 1 }, (_, i) => {
      const u = from + ((to - from) * i) / k;
      return [cx + side * (34 + u * 268), yAt(u)];
    });
  const uOf = (y) => (half(y) - 34) / 268;
  // where the snow ends: long tongues in the gullies, bare ridges between them
  const edge = Array.from({ length: 23 }, (_, i) => {
    const q = -1 + (2 * i) / 22,
      y = top + 52 + (i % 2 ? r.range(18, 46) : r.range(-9, 5)) * (1 - Math.abs(q) * 0.35);
    return [cx + q * half(y), y];
  });
  const wash = `M${P(edge)}L${P(flank(1, uOf(edge.at(-1)[1])))}L${P(flank(-1, uOf(edge[0][1])).reverse())}Z`;
  const line = (side) =>
    ink(
      flank(side).map(([x, y], i) => [x, y + r.range(-0.8, 0.8), 7.2 - i * 0.34 + Math.sin(i * 1.7) * 1.1]),
      side + 5,
    );
  const rim = ink(
    [
      [288, 61, 3],
      [297, 57, 5],
      [308, 63, 4.4],
      [320, 58, 5],
      [333, 64, 3.6],
      [344, 58, 5],
      [356, 61, 3],
    ],
    9,
  );
  const gully = (i) => {
    const q = -0.92 + (i / 15) * 1.84,
      len = r.range(26, 74),
      y0 = top + r.range(8, 22);
    return ink(
      [0, 0.35, 0.7, 1].map((t) => {
        const y = y0 + len * t;
        return [cx + q * half(y) + r.range(-1.5, 1.5), y, (1.1 - Math.abs(t - 0.35)) * r.range(1.2, 3)];
      }),
      i + 20,
    );
  };
  const rib = (i) => {
    const q = -0.8 + (i / 10) * 1.6,
      y0 = top + r.range(92, 112),
      len = r.range(20, 52);
    return ink(
      [0, 0.5, 1].map((t) => {
        const y = y0 + len * t;
        return [cx + q * half(y) + r.range(-2, 2), y, (1 - t * 0.7) * r.range(1.6, 3.4)];
      }),
      i + 60,
    );
  };
  const mist = [
    [
      [70, 226, 2],
      [190, 222, 15],
      [330, 227, 10],
      [430, 224, 1.5],
    ],
    [
      [250, 243, 2],
      [420, 240, 19],
      [600, 244, 5],
    ],
    [
      [40, 249, 4],
      [180, 249, 17],
      [300, 252, 2],
    ],
  ].map((b, i) => s('path', { d: ink(b, i + 90), fill: '#000' }));
  const torii = [
    [
      [118, 229, 2.4],
      [128, 231, 4.6],
      [150, 233, 4],
      [172, 231, 4.6],
      [182, 229, 2.4],
    ],
    [
      [125, 243, 2.6],
      [150, 243.5, 2.4],
      [175, 243, 2.6],
    ],
    [
      [134, 233, 3.4],
      [132.5, 254, 3.3],
      [131, 275, 4],
    ],
    [
      [166, 233, 3.4],
      [167.5, 254, 3.3],
      [169, 275, 4],
    ],
    [
      [150, 234, 2.4],
      [150, 243, 2.4],
    ],
  ];
  const ripples = [
    [
      [36, 279, 1.2],
      [110, 277, 2.6],
      [122, 278, 1],
    ],
    [
      [178, 278, 1],
      [300, 281, 2.8],
      [452, 278, 1],
    ],
    [
      [92, 291, 1],
      [220, 293, 2.4],
      [330, 291, 0.8],
    ],
    [
      [388, 291, 0.8],
      [500, 288, 2.6],
      [604, 291, 1],
    ],
    [
      [210, 304, 0.8],
      [330, 306, 2],
      [430, 304, 0.7],
    ],
  ];
  const birds = [
    [96, 96, 1],
    [120, 84, 0.8],
    [139, 101, 0.7],
  ].map(([x, y, k]) => [
    [x - 9 * k, y - 3 * k, 0.7],
    [x - 4 * k, y - 4.5 * k, 1.7 * k],
    [x, y, 1.2 * k],
    [x + 4 * k, y - 5 * k, 1.7 * k],
    [x + 10 * k, y - 4 * k, 0.7],
  ]);
  const many = (a, seed) => a.map((p, i) => ink(p, seed + i)).join('');
  return s(
    'svg',
    {
      class: 'fuji',
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': 'Mount Fuji drawn in ink, with a red sun and a torii standing in the lake',
    },
    s(
      'defs',
      {},
      s(
        'linearGradient',
        { id: 'bokashi', x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: 0, 'stop-color': '#123a63' }),
        s('stop', { offset: 0.55, 'stop-color': '#1d4d7c', 'stop-opacity': 0.86 }),
        s('stop', { offset: 1, 'stop-color': '#3a6e98', 'stop-opacity': 0.16 }),
      ),
      s(
        'mask',
        { id: 'mist', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H },
        s('rect', { width: W, height: H, fill: '#fff' }),
        mist,
      ),
    ),
    s(
      'g',
      { mask: 'url(#mist)' },
      s('circle', { class: 'sun', cx: 489, cy: 98, r: 38 }),
      s('path', { d: wash, fill: 'url(#bokashi)' }),
      s('path', { class: 'line', opacity: 0.34, d: Array.from({ length: 16 }, (_, i) => gully(i)).join('') }),
      s('path', { class: 'line', opacity: 0.42, d: Array.from({ length: 11 }, (_, i) => rib(i)).join('') }),
      s('path', { class: 'line', d: line(-1) + line(1) + rim }),
    ),
    s('path', { class: 'line', opacity: 0.62, d: many(ripples, 120) }),
    s('path', { class: 'sun', d: many(torii, 140) }),
    s('path', {
      class: 'sun',
      opacity: 0.45,
      d: many(
        [
          [
            [126, 283, 1],
            [132, 283.5, 2.6],
            [140, 283, 1],
          ],
          [
            [161, 284, 1],
            [168, 283, 2.6],
            [175, 284, 1],
          ],
          [
            [130, 296, 0.8],
            [148, 297, 2],
            [168, 296, 0.8],
          ],
        ],
        150,
      ),
    }),
    s('path', { class: 'line', opacity: 0.8, d: many(birds, 160) }),
  );
}
