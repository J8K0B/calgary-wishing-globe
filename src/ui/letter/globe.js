import { s, h, uid } from '../dom.js';
import { domeCut } from '../dome.js';
import { makeRng } from '../../core/random.js';
import { cut } from '../vote/cuts.js';
import './globe.css';

// The winner's globe, as somebody would sketch it before making it: the Dome under glass, what they voted for in front of it, their words on the plaque, and
// snow that falls. It answers when it is touched, as every snow globe has to.
//
//   const g = ownGlobe({ use, plaque, lamps })     g.el     g.write('Riley')     g.shake()
const W = 240,
  H = 268,
  C = { x: 120, y: 106, r: 98 };
const FLAKES = 34,
  PLAQUE = 108; // the longest line that fits on it

export function ownGlobe({ use, plaque = '', lamps = 0, label = 'Your own snow globe, drawn on the letter' } = {}) {
  const clip = uid('glass'),
    r = makeRng(`own-globe:${use}`),
    flake = (i) => {
      const c = s('circle', {
        class: 'flake',
        cx: (C.x - C.r + 6 + ((i + r()) / FLAKES) * (2 * C.r - 12)).toFixed(1),
        cy: 0,
        r: (0.9 + 1.5 * r() ** 2).toFixed(2),
      });
      // no two of them keep the same time
      c.style.setProperty('--long', `${(8 + 9 * r()).toFixed(2)}s`);
      c.style.setProperty('--since', `${(-17 * r()).toFixed(2)}s`);
      c.style.setProperty('--drift', `${(-9 + 18 * r()).toFixed(1)}px`);
      return c;
    };
  const dome = domeCut({ lamps: Math.max(lamps, 1) });
  for (const [k, v] of Object.entries({ x: C.x - 118, y: 53, width: 236, height: 130 })) dome.setAttribute(k, v);
  const thing = cut(use, 38);
  for (const [k, v] of Object.entries({ x: C.x - 19, y: 158, width: 38, height: 38 })) thing.setAttribute(k, v);

  const words = s('text', { class: 'plaque-words', x: C.x, y: 243.5, 'text-anchor': 'middle' }),
    snow = s(
      'g',
      { class: 'snow' },
      Array.from({ length: FLAKES }, (_, i) => flake(i)),
    );
  const svg = s(
    'svg',
    { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false' },
    s('defs', {}, s('clipPath', { id: clip }, s('circle', { cx: C.x, cy: C.y, r: C.r }))),
    s('ellipse', { class: 'shade', cx: C.x, cy: 260, rx: 92, ry: 6 }),
    s(
      'g',
      { 'clip-path': `url(#${clip})` },
      s('rect', { class: 'sky', x: 0, y: 0, width: W, height: 210 }),
      Array.from({ length: 15 }, () => s('circle', { class: 'star', cx: 30 + 180 * r(), cy: 14 + 66 * r(), r: 0.6 + 0.7 * r() })),
      s('circle', { class: 'star', cx: 176, cy: 42, r: 9 }),
      s('path', { class: 'drift', d: 'M0 150H240V210H0Z' }),
      dome,
      s('ellipse', { class: 'shade', cx: C.x, cy: 196, rx: 24, ry: 2.6 }),
      thing,
      snow,
    ),
    // the base, turned in wood, with a rope round its edge
    s('path', {
      class: 'wood',
      d: 'M54 192C76 206 164 206 186 192L194 212C196 217 203 220 203 227V252C203 257 200 260 195 260H45C40 260 37 257 37 252V227C37 220 44 217 46 212Z',
    }),
    s('path', { class: 'grain', d: 'M46 214C80 224 160 224 194 214M40 225C80 235 160 235 200 225M41 254H199' }),
    s('rect', { class: 'plaque', x: C.x - 60, y: 228, width: 120, height: 22, rx: 3 }),
    s('circle', { class: 'nail', cx: C.x - 55, cy: 239, r: 1.4 }),
    s('circle', { class: 'nail', cx: C.x + 55, cy: 239, r: 1.4 }),
    words,
    s('circle', { class: 'glass', cx: C.x, cy: C.y, r: C.r }),
    s('path', { class: 'shine', d: 'M40 74C50 48 72 28 98 21M34 96C34 92 35 88 36 85M196 146C190 158 181 168 170 176' }),
  );
  const el = h(
    'button',
    { class: 'own-globe', type: 'button', 'aria-label': `${label}. Touch it, and it snows.`, onclick: () => shake() },
    svg,
  );

  function fit() {
    words.style.removeProperty('font-size');
    const long = el.isConnected ? words.getComputedTextLength() : 0;
    if (long > PLAQUE) words.style.setProperty('font-size', `${((17 * PLAQUE) / long).toFixed(2)}px`);
  }
  const calm = () => document.documentElement.classList.contains('calm');
  function shake() {
    if (calm()) return;
    svg.animate(
      [0, -5, 4.5, -3, 2, 0].map((a) => ({ transform: `rotate(${a}deg)` })),
      { duration: 640, easing: 'ease-in-out' },
    );
    for (const c of snow.children) {
      const x = C.x - c.cx.baseVal.value,
        a = r() * 6.28;
      c.animate(
        [
          { translate: '0 0' },
          {
            translate: `${(x * 0.5 + 60 * Math.cos(a)).toFixed(0)}px ${(-20 - 90 * r()).toFixed(0)}px`,
            offset: 0.3,
            easing: 'ease-in-out',
          },
          {
            translate: `${(x * 0.3 + 40 * Math.cos(a + 2)).toFixed(0)}px ${(-10 - 50 * r()).toFixed(0)}px`,
            offset: 0.6,
            easing: 'ease-in-out',
          },
          { translate: '0 0' },
        ],
        { duration: 2600 + 1400 * r(), easing: 'ease-out' },
      );
    }
  }
  function write(text) {
    words.textContent = text;
    fit();
    requestAnimationFrame(fit);
    document.fonts?.ready.then(fit);
  }
  write(plaque);
  return { el, write, shake };
}
